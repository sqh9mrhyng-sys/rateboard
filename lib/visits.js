/* Visitor numbers (Dennis, 2026-12-30: unique visitors, time on site, who comes back, countries, what gets used, ad spots).
   Each page sends /api/here a line when it opens, once a minute while someone is using it, and when it's left. Kept in a file of
   its own (visits.db), so the big database isn't touched.
   Who is who: a signed-in member, or the browser's device cookie, scrambled with a secret that never leaves the server. No names, no
   IP addresses; the country is the device's time zone. Signing in joins a device's earlier visits to the member, so nobody is counted twice.
   Lines are held in memory and saved every 20 seconds in one go. Per-person rows older than 13 months are dropped. */
import crypto from 'node:crypto';
import { countryOf } from './tzcountry.js';
import { etDay } from './auth.js';
const DDL = ['CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)',
  'CREATE TABLE IF NOT EXISTS who (id INTEGER PRIMARY KEY, k TEXT UNIQUE, member INTEGER, first TEXT, last TEXT, cc TEXT)',
  'CREATE TABLE IF NOT EXISTS dev (k TEXT PRIMARY KEY, id INTEGER) WITHOUT ROWID',
  'CREATE TABLE IF NOT EXISTS day (d TEXT, id INTEGER, member INTEGER, views INTEGER, secs INTEGER, PRIMARY KEY (d, id)) WITHOUT ROWID',
  'CREATE TABLE IF NOT EXISTS sess (n INTEGER PRIMARY KEY, id INTEGER, d TEXT, at INTEGER, last INTEGER, views INTEGER, secs INTEGER, member INTEGER)',
  'CREATE INDEX IF NOT EXISTS sess_id ON sess (id, last)', 'CREATE INDEX IF NOT EXISTS sess_d ON sess (d)',
  'CREATE TABLE IF NOT EXISTS page (d TEXT, p TEXT, member INTEGER, views INTEGER, mid INTEGER, low INTEGER, secs INTEGER, PRIMARY KEY (d, p, member)) WITHOUT ROWID',
  'CREATE TABLE IF NOT EXISTS pagewho (d TEXT, p TEXT, id INTEGER, PRIMARY KEY (d, p, id)) WITHOUT ROWID'];
const GAP = 30 * 60000;   // half an hour with nothing = a new visit
let up = false, SECRET = null, Q = [], timer = null, DB = null;
export function visitsReady(db) {
  if (up) return db; for (const q of DDL) db.raw.exec(q);
  db.raw.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES ('secret', ?), ('since', ?)").run(crypto.randomBytes(24).toString('hex'), String(Date.now()));
  SECRET = db.raw.prepare("SELECT v FROM meta WHERE k='secret'").get().v; up = true; return db;
}
export const visitsReset = () => { up = false; Q = []; clearTimeout(timer); timer = null; };   // tests
const scramble = (t, x) => t + crypto.createHmac('sha256', SECRET).update(t + x).digest('base64url').slice(0, 18);

/* Which page an address is, in the words the numbers page uses. Anything else that's a page counts under 'other'. */
const SAME = { '': 'home', index: 'home', h: 'hour', market: 'bulk', 'my-analytics': null, admin: null, 'admin-tools': null, numbers: null, requests: null, send: null, supportbar: null, 'pass-counts': null, preview: null, 'learn-preview': null, 'ai-export': null, swapalerts: null };
const KNOWN = new Set(['home', 'board', 'swaps', 'hour', 'otd', 'boosts', 'projections', 'tags', 'packs', 'predictions', 'bulk', 'notifications', 'graphics', 'my', 'misc', 'golf2016', 'polls', 'pricehist', 'movers', 'owners', 'top500', 'support', 'leaders', 'reports', 'report', 'feature', 'ai', 'fantasy', 'wrapped', 'guide', 'learn', 'sports', 'about', 'terms', 'privacy', 'contact', 'new', 'background', 'username', 'look', 'otd-breakdown']);
export function pageKey(p) { const a = String(p || '').split(/[?#]/)[0].replace(/^\/+|\/+$/g, '').replace(/\.html$/, '').toLowerCase().split('/')[0]; const k = a in SAME ? SAME[a] : a; return k == null ? null : KNOWN.has(k) ? k : 'other'; }

// One line from a page. m: the member's site name or null. dev: the device cookie or null.
export function here(db, { m, dev, page, open, secs, mid, low, tz }, now = Date.now()) {
  if (!m && !dev) return false; visitsReady(db); DB = db;
  Q.push({ m: m ? scramble('m', String(m).toLowerCase()) : null, v: dev ? scramble('d', dev) : null, p: page, o: open ? 1 : 0, s: Math.max(0, Math.min(90, Math.round(Number(secs) || 0))), mid: mid ? 1 : 0, low: low ? 1 : 0, cc: countryOf(tz), at: now, d: etDay(now) });
  if (Q.length >= 1500) flush(); else if (!timer) { timer = setTimeout(flush, 20000); if (timer.unref) timer.unref(); }
  return true;
}
export function flush() {
  clearTimeout(timer); timer = null; const l = Q, db = DB; Q = []; if (!l.length || !db) return 0; const P = q => (db._v = db._v || new Map(), db._v.get(q) || db._v.set(q, db.raw.prepare(q)).get(q));
  try { db.raw.transaction(() => {
    for (const x of l) {
      const id0 = k => (P('SELECT id FROM who WHERE k=?').get(k) || {}).id, make = (k, mem) => { P('INSERT OR IGNORE INTO who (k, member, first, last, cc) VALUES (?,?,?,?,?)').run(k, mem, x.d, x.d, x.cc); return id0(k); };
      let id;
      if (x.m) { id = id0(x.m) || make(x.m, 1);
        if (x.v) { const was = (P('SELECT id FROM dev WHERE k=?').get(x.v) || {}).id; if (was !== id) { P('INSERT OR REPLACE INTO dev (k, id) VALUES (?,?)').run(x.v, id);
          const g = id0(x.v); if (g) join(P, g, id); } } }   // this device's visits before signing in are the member's
      else { id = (P('SELECT id FROM dev WHERE k=?').get(x.v) || {}).id || id0(x.v) || make(x.v, 0); }
      const mem = x.m || P('SELECT member FROM who WHERE id=?').get(id).member ? 1 : 0;
      P('UPDATE who SET last=MAX(last, ?), cc=COALESCE(?, cc) WHERE id=?').run(x.d, x.cc, id);
      P('INSERT INTO day (d, id, member, views, secs) VALUES (?,?,?,?,?) ON CONFLICT(d, id) DO UPDATE SET views=views+excluded.views, secs=secs+excluded.secs, member=MAX(member, excluded.member)').run(x.d, id, mem, x.o, x.s);
      const s = P('SELECT n FROM sess WHERE id=? AND last >= ? ORDER BY last DESC LIMIT 1').get(id, x.at - GAP);
      if (s) P('UPDATE sess SET last=MAX(last, ?), views=views+?, secs=secs+? WHERE n=?').run(x.at, x.o, x.s, s.n); else P('INSERT INTO sess (id, d, at, last, views, secs, member) VALUES (?,?,?,?,?,?,?)').run(id, x.d, x.at, x.at, x.o, x.s, mem);
      P('INSERT INTO page (d, p, member, views, mid, low, secs) VALUES (?,?,?,?,?,?,?) ON CONFLICT(d, p, member) DO UPDATE SET views=views+excluded.views, mid=mid+excluded.mid, low=low+excluded.low, secs=secs+excluded.secs').run(x.d, x.p, mem, x.o, x.mid, x.low, x.s);
      P('INSERT OR IGNORE INTO pagewho (d, p, id) VALUES (?,?,?)').run(x.d, x.p, id);
    } })(); } catch (e) { if (/locked|busy/i.test(String(e && e.message)) && Q.length < 20000) Q = l.concat(Q); else console.error('visits', e && e.message); }
  if (Q.length && !timer) { timer = setTimeout(flush, 20000); if (timer.unref) timer.unref(); }
  return l.length;
}
function join(P, from, to) {
  P('INSERT INTO day (d, id, member, views, secs) SELECT d, ?, 1, views, secs FROM day WHERE id=? ON CONFLICT(d, id) DO UPDATE SET views=views+excluded.views, secs=secs+excluded.secs, member=1').run(to, from); P('DELETE FROM day WHERE id=?').run(from);
  P('UPDATE sess SET id=?, member=1 WHERE id=?').run(to, from); P('INSERT OR IGNORE INTO pagewho (d, p, id) SELECT d, p, ? FROM pagewho WHERE id=?').run(to, from); P('DELETE FROM pagewho WHERE id=?').run(from);
  P('UPDATE who SET first=MIN(first, (SELECT first FROM who WHERE id=?)) WHERE id=?').run(from, to); P('DELETE FROM who WHERE id=?').run(from);
}
export function tidy(db, now = Date.now()) { visitsReady(db); const old = etDay(now - 396 * 86400000), pw = etDay(now - 62 * 86400000);
  for (const q of ['DELETE FROM day WHERE d < ?', 'DELETE FROM sess WHERE d < ?', 'DELETE FROM who WHERE last < ?']) db.raw.prepare(q).run(old); db.raw.prepare('DELETE FROM pagewho WHERE d < ?').run(pw); db.raw.exec('DELETE FROM dev WHERE id NOT IN (SELECT id FROM who)'); }
