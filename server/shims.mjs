/* Stand-ins for the Cloudflare pieces the site's functions use, so the same
   code runs on a plain Node server (2026-11-12, moving off Cloudflare):
   - D1 (env.RATEBOARD_DB)  -> a SQLite file (better-sqlite3), same calls
   - KV (env.RATEBOARD_KV)  -> a table in a second SQLite file
   - caches.default         -> an in-memory cache honouring max-age
   - HTMLRewriter           -> enough to add tags at the end of <head> */
import Database from 'better-sqlite3';

const norm = v => v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v;

class Stmt {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
  bind(...args) {
    const a = args.map(norm);
    // D1 takes ?1 ?2 ... as positions; better-sqlite3 wants those as {1: .., 2: ..}.
    if (/\?\d/.test(this.sql)) { const o = {}; a.forEach((v, i) => { o[i + 1] = v; }); return new Stmt(this.db, this.sql, [o]); }
    return new Stmt(this.db, this.sql, a);
  }
  _st() {
    let st = this.db._cache.get(this.sql);
    if (!st) { st = this.db.raw.prepare(this.sql); this.db._cache.set(this.sql, st); if (this.db._cache.size > 2000) this.db._cache.clear(); }
    return st;
  }
  // Time each query takes, added up by its text (values left out), for the server's two-minute line.
  _t(f) { const t = performance.now(); try { return f(); } finally { const d = performance.now() - t; if (d > 2) { const T = this.db._time, c = T.get(this.sql); if (c) { c[0] += d; c[1]++; } else if (T.size < 500) T.set(this.sql, [d, 1]); } } }
  _all() { return this._t(() => this._all0()); }
  _all0() {
    const st = this._st();
    if (st.reader) return { results: st.all(...this.args), meta: { changes: 0 } };
    const r = st.run(...this.args);
    return { results: [], meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } };
  }
  async first(col) {
    const st = this._st();
    if (!st.reader) { this._all(); return null; }
    const row = this._t(() => st.get(...this.args));
    if (row == null) return null;
    return col ? row[col] : row;
  }
  async all() { const r = this._all(); return { success: true, ...r }; }
  async run() { const r = this._all(); return { success: true, ...r }; }
  async raw() { const st = this._st(); return st.reader ? st.raw(true).all(...this.args) : (st.run(...this.args), []); }
}

export class D1 {
  constructor(file) {
    this.raw = new Database(file);
    this.raw.pragma('journal_mode = WAL');
    this.raw.pragma('synchronous = NORMAL');
    this.raw.pragma('busy_timeout = 5000');
    this._cache = new Map(); this._time = new Map();
  }
  top(n) { const L = [...this._time].sort((a, b) => b[1][0] - a[1][0]).slice(0, n); this._time.clear(); return L.map(([q, [ms, k]]) => `${Math.round(ms)}ms/${k} ${q.replace(/'[^']*'/g, "'-'").replace(/\s+/g, ' ').replace(/SELECT .*? FROM/, 'SELECT FROM').slice(0, 70)}`).join(' ; ') || 'quiet'; }
  prepare(sql) { return new Stmt(this, sql); }
  async batch(stmts) {
    const out = [];
    this.raw.transaction(() => { for (const s of stmts) out.push({ success: true, ...s._all() }); })();
    return out;
  }
  async exec(sql) { this.raw.exec(sql); return { count: 1 }; }
}

export class KV {
  constructor(file) {
    this.db = new Database(file);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');
    this.db.pragma('busy_timeout = 5000');
    this.db.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v BLOB, exp INTEGER)');
    this.g = this.db.prepare('SELECT v, exp FROM kv WHERE k=?');
    this.p = this.db.prepare('INSERT OR REPLACE INTO kv (k, v, exp) VALUES (?, ?, ?)');
    this.d = this.db.prepare('DELETE FROM kv WHERE k=?');
  }
  /* Expired entries. Until 2026-12-29 every process ran one DELETE over the whole table every 10 minutes; exp sits after the
     value, so that read the entire file (about 1GB) from disk while holding the write lock, and each save waited 5 seconds
     with its whole process stopped: the site froze about 50 seconds in every 10 minutes, far longer when the disk was slow.
     Now one process does it (startCleaner, jobs only), through an index, a few at a time. get() never returns an expired
     entry, so nothing depends on when this runs. The index is built once, away from the swap DMs (:20, :30, :55-:00). */
  clean(max = 40) { let n = 0; const st = this._cl || (this._cl = this.db.prepare('DELETE FROM kv WHERE rowid IN (SELECT rowid FROM kv INDEXED BY kv_exp WHERE exp IS NOT NULL AND exp < ? LIMIT ' + Number(max) + ')')); n = st.run(Date.now()).changes; return n; }
  hasIndex() { return !!this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name='kv_exp'").get(); }
  buildIndex() { this.db.exec('CREATE INDEX IF NOT EXISTS kv_exp ON kv (exp) WHERE exp IS NOT NULL'); }
  startCleaner(log = () => {}) {
    const quiet = () => { const m = new Date().getMinutes(); return (m >= 3 && m <= 14) || (m >= 35 && m <= 48); };
    const pass = () => { try {
        if (!this.hasIndex()) { if (!quiet()) return; const t = Date.now(); this.buildIndex(); log(`kv index built in ${Date.now() - t}ms`); return; }
        const n = this.clean(); if (n >= 40) setTimeout(pass, 250).unref();
      } catch (e) { if (!/SQLITE_BUSY|locked/i.test(`${e && e.code} ${e && e.message}`)) log('kv cleaning failed: ' + String(e && e.message).slice(0, 120)); } };
    setInterval(pass, 60000).unref();
  }
  async get(k, opt) {
    const r = this.g.get(String(k));
    if (!r) return null;
    if (r.exp && r.exp < Date.now()) { this.d.run(String(k)); return null; }
    const v = Buffer.isBuffer(r.v) ? r.v.toString('utf8') : String(r.v);
    const type = typeof opt === 'string' ? opt : opt && opt.type;
    if (type === 'json') { try { return JSON.parse(v); } catch (e) { return null; } }
    return v;
  }
  async put(k, v, opt = {}) {
    let val = v;
    if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) val = Buffer.from(v.buffer ? v.buffer : v).toString('utf8');
    else if (typeof v !== 'string') val = String(v);
    const exp = opt.expirationTtl ? Date.now() + Number(opt.expirationTtl) * 1000 : opt.expiration ? Number(opt.expiration) * 1000 : null;
    this.p.run(String(k), val, exp);
  }
  async delete(k) { this.d.run(String(k)); }
  async list({ prefix = '', limit = 1000, cursor } = {}) {
    const off = Number(cursor || 0);
    const rows = this.db.prepare('SELECT k FROM kv WHERE k >= ? AND k < ? ORDER BY k LIMIT ? OFFSET ?').all(prefix, prefix + '￿', limit + 1, off);
    const more = rows.length > limit;
    return { keys: rows.slice(0, limit).map(r => ({ name: r.k })), list_complete: !more, cursor: more ? String(off + limit) : undefined };
  }
}

// caches.default: kept in memory, by URL, for as long as the response's max-age says.
class MemCache {
  constructor() { this.m = new Map(); this.bytes = 0; }
  key(r) { return typeof r === 'string' ? r : r.url; }
  async match(r) {
    const e = this.m.get(this.key(r));
    if (!e) return undefined;
    if (e.until < Date.now()) { this.bytes -= e.body.byteLength; this.m.delete(this.key(r)); return undefined; }
    return new Response(e.body, { status: e.status, headers: e.headers });
  }
  async put(r, res) {
    const cc = res.headers.get('cache-control') || '';
    const m = cc.match(/s-maxage=(\d+)/) || cc.match(/max-age=(\d+)/);
    const ttl = m ? Number(m[1]) : 0;
    if (!ttl || /no-store|private/.test(cc)) return;
    const body = await res.arrayBuffer();
    /* Kept to 200MB a process, nothing over 8MB (2026-11-13: big game-log
       answers piled up to 3GB in one process and the droplet ran out of memory). */
    if (body.byteLength > 8 * 1048576) return;
    const k = this.key(r), old = this.m.get(k); if (old) { this.bytes -= old.body.byteLength; this.m.delete(k); }
    while (this.m.size && (this.bytes + body.byteLength > 200 * 1048576 || this.m.size > 3000)) { const [k0, e0] = this.m.entries().next().value; this.bytes -= e0.body.byteLength; this.m.delete(k0); }
    this.m.set(k, { body, status: res.status, headers: [...res.headers.entries()], until: Date.now() + ttl * 1000 }); this.bytes += body.byteLength;
  }
  async delete(r) { const e = this.m.get(this.key(r)); if (e) this.bytes -= e.body.byteLength; return this.m.delete(this.key(r)); }
}
export const caches = { default: new MemCache() };

// HTMLRewriter: only what the site uses - appending HTML inside an element (here <head>).
export class HTMLRewriter {
  constructor() { this.h = []; }
  on(sel, handler) { this.h.push([sel, handler]); return this; }
  transform(res) {
    const hs = this.h;
    const p = (async () => {
      let html = await res.text();
      for (const [sel, handler] of hs) {
        const add = [];
        const el = { append: (c) => add.push(c), prepend: (c) => add.unshift(c), setAttribute() {}, getAttribute() { return null; } };
        if (handler.element) handler.element(el);
        if (!add.length) continue;
        const close = html.toLowerCase().indexOf(`</${sel}>`);
        if (close >= 0) html = html.slice(0, close) + add.join('') + html.slice(close);
      }
      return html;
    })();
    const headers = new Headers(res.headers); headers.delete('content-length');
    const stream = new ReadableStream({ async start(c) { c.enqueue(new TextEncoder().encode(await p)); c.close(); } });
    return new Response(stream, { status: res.status, statusText: res.statusText, headers });
  }
}
