/* Pass counts (Dennis, 2026-12-27: "a scan that only I can access, that goes off everyone on the site who has had a scan in
   last week, and creates me a leaderboard ... how many passes a player has per rarity for different years, like I wanna see
   how many people have rare Chris Sale").
   It counts from the scans already saved on the site - nothing is asked of Real - and keeps only totals, never who holds what.
   Runs in the heavy process, one member at a time with a breath between, so nothing else waits on it. */
export const RARS = ['General', 'Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mystic', 'Iconic'];
const PLAYER_AT = [10, 30, 80, 180, 380, 1380, 3380], TEAM_AT = [30, 90, 240, 540, 1140, 4140, 10140];
const KV_DATA = 'pass_census_v1', KV_JOB = 'pass_census_job_v1', WEEK = 7 * 86400000, STALE = 45000;
const rest = ms => new Promise(r => setTimeout(r, ms));
// Real's own rarity for the pass; when a pass came without one, its rating says it.
export function rarOf(p) { const r = Number(p.rarity); if (p.rarity != null && Number.isInteger(r) && r >= 0 && r <= 7) return r;
  const v = Number(p.rating) || 0, at = p.kind === 'team' && p.sport !== 'ufc' ? TEAM_AT : PLAYER_AT; let n = 0; for (const a of at) if (v >= a) n++; return n; }
// The year a season starts in: NBA and CBB's 2027 is 2026-27.
export const startYear = (sp, se) => sp === 'nba' || sp === 'ncaam' ? se - 1 : se;
export const plain = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* One member's passes into the totals. s = people per season and rarity; x = people with that rarity in any year;
   m = people whose BEST one (any year) is that rarity, for "or better" with years together. */
export function addMember(P, passes) {
  const seen = new Map(), mine = new Map(); let n = 0;
  for (const p of passes) { if (!p || !p.sport || p.id == null) continue; const se = Number(p.season); if (!Number.isFinite(se)) continue;
    const pk = `${p.sport}:${p.kind === 'team' && p.sport !== 'ufc' ? 't' : 'p'}:${p.id}`, r = rarOf(p), k = pk + '|' + se, had = seen.get(k);
    if (had == null) n++; if (had == null || r > had) seen.set(k, r);   // someone counts once per player and year
    let o = P[pk]; if (!o) o = P[pk] = { n: '', s: {}, x: [0, 0, 0, 0, 0, 0, 0, 0], m: [0, 0, 0, 0, 0, 0, 0, 0] };
    const nm = p.kind === 'team' && p.tnm ? p.tnm : p.name; if (nm && !o.n) o.n = String(nm).slice(0, 60); if (p.tm || p.tk) o.t = String(p.tm || p.tk).slice(0, 8); }
  for (const [k, r] of seen) { const i = k.lastIndexOf('|'), pk = k.slice(0, i), se = k.slice(i + 1), o = P[pk]; (o.s[se] = o.s[se] || [0, 0, 0, 0, 0, 0, 0, 0])[r]++; mine.set(pk, (mine.get(pk) || 0) | (1 << r)); }
  for (const [pk, bits] of mine) { const o = P[pk]; let top = 0; for (let r = 0; r < 8; r++) if (bits & (1 << r)) { o.x[r]++; top = r; } o.m[top]++; }
  return n;
}

let MEM = null, RUN = null;
const read = async env => { if (!MEM) { try { MEM = JSON.parse((await env.RATEBOARD_KV.get(KV_DATA)) || 'null'); } catch (e) {} } return MEM; };
export async function censusJob(env) { if (RUN) return { ...RUN, running: true }; let j = null; try { j = JSON.parse((await env.RATEBOARD_KV.get(KV_JOB)) || 'null'); } catch (e) {}
  return j && j.running && Date.now() - j.beat > STALE ? { ...j, running: false, stopped: true } : j; }

export async function censusStart(env, db, opt = {}) {
  const j = await censusJob(env); if (j && j.running) return j;
  const now = Date.now(), since = now - WEEK, kv = env.RATEBOARD_KV; RUN = { at: now, beat: now, done: 0, total: 0, running: true };
  const work = (async () => { try {
    // A scan they ran, or the daily refresh Swaps does for active swappers. Newest first, so a Real account used on two site accounts counts once.
    let L; const q = a => db.prepare(`SELECT key, hashId, MAX(COALESCE(scannedAt, 0), ${a}) AS last FROM swap_users WHERE passes IS NOT NULL AND MAX(COALESCE(scannedAt, 0), ${a}) >= ? ORDER BY last DESC`).bind(since).all();
    try { L = (await q('COALESCE(autoAt, 0)')).results || []; } catch (e) { L = (await q('0')).results || []; }
    const real = new Set(), P = {}; let people = 0, passes = 0, twice = 0, bad = 0, put = Date.now(); RUN.total = L.length; await kv.put(KV_JOB, JSON.stringify(RUN));
    for (const u of L) { RUN.done++; const id = String(u.hashId || u.key).trim(); if (real.has(id)) { twice++; continue; }
      try { const r = await db.prepare('SELECT passes FROM swap_users WHERE key=?').bind(u.key).first(), l = JSON.parse((r && r.passes) || '[]');
        if (Array.isArray(l) && l.length) { real.add(id); people++; passes += addMember(P, l); } } catch (e) { bad++; }
      RUN.beat = Date.now(); if (RUN.beat - put > 2000) { put = RUN.beat; await kv.put(KV_JOB, JSON.stringify(RUN)); }
      await rest(opt.gap == null ? 8 : opt.gap); }
    const D = { at: Date.now(), since, people, passes, twice, bad, P }; await kv.put(KV_DATA, JSON.stringify(D)); MEM = D;
    await kv.put(KV_JOB, JSON.stringify({ at: now, beat: Date.now(), done: L.length, total: L.length, running: false, secs: Math.round((Date.now() - now) / 1000) }));
  } catch (e) { try { await kv.put(KV_JOB, JSON.stringify({ at: now, beat: Date.now(), running: false, stopped: true, err: String(e.message || e).slice(0, 120) })); } catch (x) {} } finally { RUN = null; } })();
  if (opt.wait) await work; return { ...(RUN || {}), running: !!RUN };
}

/* The leaderboard. r = rarity 0-7 or null for any; plus = that rarity or better; by = 'season' (one row a year) or 'all'
   (years together, each person once); y = the year the season starts; k = 'p' players or 't' teams. Most people first. */
export function censusRows(D, f) {
  const r = f.r == null ? null : f.r, words = plain(f.q).split(' ').filter(Boolean), out = [], S = new Set(), Y = new Set();
  const val = (a, ex) => { if (r == null) { let s = 0; for (const v of a) s += v; return s; } if (!f.plus) return (ex || a)[r]; let s = 0; for (let i = r; i < 8; i++) s += a[i]; return s; };
  for (const pk in D.P) { const [sp, kd, id] = pk.split(':'); if (kd !== f.k) continue; S.add(sp); if (f.sp && sp !== f.sp) continue; const o = D.P[pk], seas = Object.keys(o.s);
    for (const se of seas) if (sp !== 'ufc') Y.add(startYear(sp, Number(se)));
    if (words.length) { const h = plain(o.n + ' ' + (o.t || '')).split(' '); if (!words.every(w => h.some(x => x.startsWith(w)))) continue; }
    if (f.by === 'all' && !f.y) { const v = val(o.m, o.x); if (v > 0) out.push({ pk, sp, id: Number(id), n: o.n, t: o.t, v, c: o.x, yrs: seas.length }); continue; }
    for (const se of seas) { if (f.y && startYear(sp, Number(se)) !== f.y) continue; const v = val(o.s[se]); if (v > 0) out.push({ pk, sp, id: Number(id), n: o.n, t: o.t, se: Number(se), v, c: o.s[se] }); } }
  out.sort((a, b) => b.v - a.v || (a.n < b.n ? -1 : a.n > b.n ? 1 : 0) || (b.se || 0) - (a.se || 0));
  return { rows: out, sports: [...S], years: [...Y].sort((a, b) => b - a) };
}

export async function censusOp(env, db, url, method) {
  if (method === 'POST') return { job: await censusStart(env, db) };
  const D = await read(env), job = await censusJob(env), g = k => String(url.searchParams.get(k) || '');
  if (g('status')) return { job, at: D && D.at };
  if (!D) return { job, none: true };
  const meta = { at: D.at, people: D.people, passes: D.passes, twice: D.twice, bad: D.bad };
  if (g('pk')) { const o = Object.hasOwn(D.P, g('pk')) && D.P[g('pk')]; return o ? { job, ...meta, one: { pk: g('pk'), ...o } } : { error: 'Not in the last count.' }; }
  const rn = g('r') === '' ? null : Number(g('r')), off = Math.max(0, Number(g('off')) || 0), f = { q: g('q').slice(0, 60), sp: g('sp'), y: Number(g('y')) || 0, k: g('k') === 't' ? 't' : 'p', by: g('by') === 'all' ? 'all' : 'season', plus: g('plus') === '1', r: Number.isInteger(rn) && rn >= 0 && rn <= 7 ? rn : null };
  const X = censusRows(D, f), rows = X.rows.slice(off, off + 50);
  // Headshots for the rows on screen: the site's own list of Real's photo keys.
  if (f.k === 'p') for (const x of rows) { try { const a = await db.prepare('SELECT av FROM player_av WHERE sport=? AND id=?').bind(x.sp, x.id).first(); if (a && /^[0-9a-f]{8,64}$/i.test(String(a.av || ''))) x.av = a.av; } catch (e) { break; } }
  return { job, ...meta, total: X.rows.length, off, rows, sports: X.sports, years: X.years };
}
