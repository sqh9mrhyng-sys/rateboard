/* Pass counts (Dennis, 2026-12-27: "a scan that only I can access, that goes off everyone on the site who has had a scan in
   last week, and creates me a leaderboard ... how many passes a player has per rarity for different years, like I wanna see
   how many people have rare Chris Sale").
   It counts from the scans already saved on the site - nothing is asked of Real. The totals are kept in KV; who holds each
   pass ("when I click on a player it shows me the list of users that have it", same day) is kept in a file of its own
   (census.db, left out of the backups), replaced by every count, and only ever read by Dennis.
   Runs in the heavy process, one member at a time with a breath between, so nothing else waits on it. */
import { LEVELS, TEAM_LEVELS, OTD_CAP, TEAM_CAP, OTD_LIVE } from './aitools.js';
export const RARS = ['General', 'Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mystic', 'Iconic'];
const PLAYER_AT = [10, 30, 80, 180, 380, 1380, 3380], TEAM_AT = [30, 90, 240, 540, 1140, 4140, 10140];
const KV_DATA = 'pass_census_v2', KV_JOB = 'pass_census_job_v1', WEEK = 7 * 86400000, STALE = 45000;
const rest = ms => new Promise(r => setTimeout(r, ms));
// Real's own rarity for the pass; when a pass came without one, its rating says it.
export function rarOf(p) { const r = Number(p.rarity); if (p.rarity != null && Number.isInteger(r) && r >= 0 && r <= 7) return r;
  const v = Number(p.rating) || 0, at = p.kind === 'team' && p.sport !== 'ufc' ? TEAM_AT : PLAYER_AT; let n = 0; for (const a of at) if (v >= a) n++; return n; }
/* A pass's level name and Real's all-time On This Day cap for it (the OTD tools' tables): null = no cap - a season still
   being played, or an Iconic player. General pays no OTD at all, so it has no cap to be over. */
export function capOf(p) { const team = p.kind === 'team' && p.sport !== 'ufc', L = team ? TEAM_LEVELS : LEVELS, r = rarOf(p); let k = -1;
  if (p.rating != null) L.forEach((l, n) => { if (Number(p.rating) >= l[2]) k = n; });
  if ((k < 0 ? 0 : L[k][3]) !== r) k = r ? L.findIndex(l => l[3] === r) + (team ? 0 : Math.max(0, (Number(p.level) || 1) - 1)) : -1;   // Real's own rarity wins over the rating
  if (k >= L.length || k >= 0 && L[k][3] !== r) k = L.findIndex(l => l[3] === r);
  const lv = k < 0 ? 'General' : L[k][0]; if (!r || p.sport === 'ufc' || OTD_LIVE.has(`${p.sport}:${p.season}`)) return { lv, cap: null };
  return { lv, cap: team ? TEAM_CAP[r] || null : r === 7 ? null : OTD_CAP[lv] || null }; }
// The year a season starts in: NBA and CBB's 2027 is 2026-27.
export const startYear = (sp, se) => sp === 'nba' || sp === 'ncaam' ? se - 1 : se;
export const plain = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* One member's passes into the totals. s = people per season and rarity; x = people with that rarity in any year;
   m = people whose BEST one (any year) is that rarity, for "or better" with years together. c, cx and cm are the same three
   counting only passes over the cap. hold(pk, season, rarity, over, pass) hears each one that counted. */
const Z = () => [0, 0, 0, 0, 0, 0, 0, 0];
export function addMember(P, passes, hold) {
  const seen = new Map(), mine = new Map(); let n = 0;
  for (const p of passes) { if (!p || !p.sport || p.id == null) continue; const se = Number(p.season); if (!Number.isFinite(se)) continue;
    const pk = `${p.sport}:${p.kind === 'team' && p.sport !== 'ufc' ? 't' : 'p'}:${p.id}`, r = rarOf(p), k = pk + '|' + se, had = seen.get(k);
    if (had == null) n++; if (had == null || r > had.r) seen.set(k, { r, p });   // someone counts once per player and year
    let o = P[pk]; if (!o) o = P[pk] = { n: '', s: {}, x: Z(), m: Z(), c: {}, cx: Z(), cm: Z() };
    const nm = p.kind === 'team' && p.tnm ? p.tnm : p.name; if (nm && !o.n) o.n = String(nm).slice(0, 60); if (p.tm || p.tk) o.t = String(p.tm || p.tk).slice(0, 8); }
  for (const [k, { r, p }] of seen) { const i = k.lastIndexOf('|'), pk = k.slice(0, i), se = k.slice(i + 1), o = P[pk], { cap } = capOf(p), over = cap != null && Number(p.earned) >= cap;
    (o.s[se] = o.s[se] || Z())[r]++; if (over) (o.c[se] = o.c[se] || Z())[r]++; const b = mine.get(pk) || [0, 0]; b[0] |= 1 << r; if (over) b[1] |= 1 << r; mine.set(pk, b); if (hold) hold(pk, Number(se), r, over, p); }
  for (const [pk, b] of mine) { const o = P[pk]; b.forEach((bits, w) => { if (!bits) return; let top = 0; for (let r = 0; r < 8; r++) if (bits & (1 << r)) { (w ? o.cx : o.x)[r]++; top = r; } (w ? o.cm : o.m)[top]++; }); }
  return n;
}

/* Who holds what: one table per count, named by its time, so the last list keeps working until the new one is done.
   A row holds one player's passes from up to 100 members: [member number, season, rarity, over the cap, pass id, rating, earned, level]. */
const tbl = at => 'hold_' + Math.floor(Number(at) || 0);
async function holdStore(H, at, keep) {
  if (!H) return null; for (const t of (await H.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'hold_%'").all()).results || []) if (/^hold_\d+$/.test(t.name) && t.name !== tbl(keep)) await H.prepare(`DROP TABLE ${t.name}`).run();
  await H.prepare(`CREATE TABLE ${tbl(at)} (pk TEXT, part INTEGER, v TEXT, PRIMARY KEY (pk, part)) WITHOUT ROWID`).run(); let buf = new Map(), part = 0, who = 0; const people = [];
  const flush = async () => { const L = [...buf]; buf = new Map(); part++; for (let i = 0; i < L.length; i += 400) { await H.batch(L.slice(i, i + 400).map(([pk, a]) => H.prepare(`INSERT INTO ${tbl(at)} VALUES (?,?,?)`).bind(pk, part, JSON.stringify(a)))); await rest(2); } };
  return { person: (key, last) => people.push([key, last]) - 1, add(u, pk, se, r, over, p) { const a = buf.get(pk), v = [u, se, r, over ? 1 : 0, p.passId || 0, Math.round(Number(p.rating) || 0), Math.round(Number(p.earned) || 0), capOf(p).lv]; if (a) a.push(v); else buf.set(pk, [v]); },
    async next() { if (++who % 100 === 0) await flush(); }, async end() { await flush(); await H.prepare(`INSERT INTO ${tbl(at)} VALUES ('people', 0, ?)`).bind(JSON.stringify(people)).run(); } };
}

let MEM = null, RUN = null;
const read = async env => { if (!MEM) { try { MEM = JSON.parse((await env.RATEBOARD_KV.get(KV_DATA)) || 'null'); } catch (e) {} } return MEM; };
export async function censusJob(env) { if (RUN) return { ...RUN, running: true }; let j = null; try { j = JSON.parse((await env.RATEBOARD_KV.get(KV_JOB)) || 'null'); } catch (e) {}
  return j && j.running && Date.now() - j.beat > STALE ? { ...j, running: false, stopped: true } : j; }

export async function censusStart(env, db, opt = {}) {
  if (RUN) return { ...RUN, running: true };   // taken before the first wait, so two presses at once can't both start
  const now = Date.now(), since = now - WEEK, kv = env.RATEBOARD_KV, mine = RUN = { at: now, beat: now, done: 0, total: 0, running: true };
  let j = null; try { j = JSON.parse((await kv.get(KV_JOB)) || 'null'); } catch (e) {} if (j && j.running && now - j.beat <= STALE) { if (RUN === mine) RUN = null; return j; }
  const work = (async () => { try {
    // A scan they ran, or the daily refresh Swaps does for active swappers. Newest first, so a Real account used on two site accounts counts once.
    let L; const q = a => db.prepare(`SELECT key, hashId, MAX(COALESCE(scannedAt, 0), ${a}) AS last FROM swap_users WHERE passes IS NOT NULL AND MAX(COALESCE(scannedAt, 0), ${a}) >= ? ORDER BY last DESC`).bind(since).all();
    try { L = (await q('COALESCE(autoAt, 0)')).results || []; } catch (e) { L = (await q('0')).results || []; }
    const H = await holdStore(env.CENSUS_DB, now, ((await read(env)) || {}).hold), real = new Set(), P = {}; let people = 0, passes = 0, twice = 0, bad = 0, put = Date.now(); RUN.total = L.length; await kv.put(KV_JOB, JSON.stringify(RUN));
    for (const u of L) { RUN.done++; const id = String(u.hashId || u.key).trim(); if (real.has(id)) { twice++; continue; }
      try { const r = await db.prepare('SELECT passes FROM swap_users WHERE key=?').bind(u.key).first(), l = JSON.parse((r && r.passes) || '[]');
        if (Array.isArray(l) && l.length) { real.add(id); people++; const w = H && H.person(u.key, u.last); passes += addMember(P, l, H && ((...a) => H.add(w, ...a))); if (H) await H.next(); } } catch (e) { bad++; }
      RUN.beat = Date.now(); if (RUN.beat - put > 2000) { put = RUN.beat; await kv.put(KV_JOB, JSON.stringify(RUN)); }
      await rest(opt.gap == null ? 8 : opt.gap); }
    if (H) await H.end(); const D = { at: Date.now(), hold: H ? now : 0, since, people, passes, twice, bad, P }; await kv.put(KV_DATA, JSON.stringify(D)); MEM = D; await kv.delete('pass_census_v1');
    await kv.put(KV_JOB, JSON.stringify({ at: now, beat: Date.now(), done: L.length, total: L.length, running: false, secs: Math.round((Date.now() - now) / 1000) }));
  } catch (e) { try { await kv.put(KV_JOB, JSON.stringify({ at: now, beat: Date.now(), running: false, stopped: true, err: String(e.message || e).slice(0, 120) })); } catch (x) {} } finally { RUN = null; } })();
  if (opt.wait) await work; return { ...(RUN || {}), running: !!RUN };
}

/* The leaderboard. cap = only passes over the cap; r = rarity 0-7 or null for any; plus = that rarity or better; by = 'season' (one row a year) or 'all'
   (years together, each person once); y = the year the season starts; k = 'p' players or 't' teams. Most people first. */
export function censusRows(D, f) {
  const r = f.r == null ? null : f.r, words = plain(f.q).split(' ').filter(Boolean), out = [], S = new Set(), Y = new Set();
  const val = (a, ex) => { if (r == null) { let s = 0; for (const v of a) s += v; return s; } if (!f.plus) return (ex || a)[r]; let s = 0; for (let i = r; i < 8; i++) s += a[i]; return s; };
  for (const pk in D.P) { const [sp, kd, id] = pk.split(':'); if (kd !== f.k) continue; S.add(sp); if (f.sp && sp !== f.sp) continue; const o0 = D.P[pk], o = f.cap ? { n: o0.n, t: o0.t, s: o0.c || {}, x: o0.cx, m: o0.cm } : o0, seas = Object.keys(o.s);
    for (const se of seas) if (sp !== 'ufc') Y.add(startYear(sp, Number(se)));
    if (words.length) { const h = plain(o.n + ' ' + (o.t || '')).split(' '); if (!words.every(w => h.some(x => x.startsWith(w)))) continue; }
    if (f.by === 'all' && !f.y) { const v = val(o.m, o.x); if (v > 0) out.push({ pk, sp, id: Number(id), n: o.n, t: o.t, v, c: o.x, yrs: seas.length }); continue; }
    for (const se of seas) { if (f.y && startYear(sp, Number(se)) !== f.y) continue; const v = val(o.s[se]); if (v > 0) out.push({ pk, sp, id: Number(id), n: o.n, t: o.t, se: Number(se), v, c: o.s[se] }); } }
  out.sort((a, b) => b.v - a.v || (a.n < b.n ? -1 : a.n > b.n ? 1 : 0) || (b.se || 0) - (a.se || 0));
  return { rows: out, sports: [...S], years: [...Y].sort((a, b) => b - a) };
}

/* Everyone behind one row of the leaderboard, with the same settings: se = that year's pass, or 0 for any year (then a
   member shows once with each of their passes that fits). Highest rating first. */
export async function censusHolders(env, db, D, pk, f) {
  const H = env.CENSUS_DB, T = tbl(D.hold); if (!H || !D.hold) return null;
  const rows = (await H.prepare(`SELECT v FROM ${T} WHERE pk=? ORDER BY part`).bind(pk).all()).results || [], people = JSON.parse(await H.prepare(`SELECT v FROM ${T} WHERE pk='people'`).first('v') || '[]'), by = new Map();
  for (const { v } of rows) for (const [u, se, r, over, id, rating, earned, lv] of JSON.parse(v)) { if (f.se && se !== f.se || f.cap && !over || f.r != null && (f.plus ? r < f.r : r !== f.r)) continue;
    const a = by.get(u) || []; a.push({ se, r, lv, id, rating, earned, over: !!over }); by.set(u, a); }
  const L = [...by].map(([u, a]) => { a.sort((x, y) => y.rating - x.rating || y.se - x.se); return { u, a }; }).sort((x, y) => y.a[0].rating - x.a[0].rating || x.u - y.u), out = [];
  for (const { u, a } of L.slice(f.off, f.off + 50)) { const [key, at] = people[u] || [], m = key != null && await db.prepare('SELECT rsUser FROM swap_users WHERE key=?').bind(key).first(); out.push({ name: m ? String(m.rsUser || key) : null, at, passes: a }); }
  return { total: L.length, people: out };
}

export async function censusOp(env, db, url, method, link) {
  if (method === 'POST') return { job: await censusStart(env, db) };
  const D = await read(env), job = await censusJob(env), g = k => String(url.searchParams.get(k) || '');
  if (g('status')) return { job, at: D && D.at };
  if (!D) return { job, none: true };
  const meta = { at: D.at, people: D.people, passes: D.passes, twice: D.twice, bad: D.bad };
  const rn = g('r') === '' ? null : Number(g('r')), off = Math.max(0, Number(g('off')) || 0), fr = { plus: g('plus') === '1', cap: g('cap') === '1', r: Number.isInteger(rn) && rn >= 0 && rn <= 7 ? rn : null };
  if (g('who')) { if (!Object.hasOwn(D.P, g('who'))) return { error: 'Not in the last count.' }; const w = await censusHolders(env, db, D, g('who'), { ...fr, off, se: Number(g('se')) || 0 }); if (!w) return { error: 'Count again to see who has it.' };
    const sp = g('who').split(':')[0]; for (const m of w.people) for (const p of m.passes) { const c = p.r && !OTD_LIVE.has(`${sp}:${p.se}`) ? capOf({ sport: sp, season: p.se, kind: g('who').split(':')[1] === 't' ? 'team' : 'player', rarity: p.r, rating: p.rating }).cap : null; if (c) p.cap = c; p.url = p.id && link ? link(p.id) : null; delete p.id; } return w; }
  if (g('pk')) { const o = Object.hasOwn(D.P, g('pk')) && D.P[g('pk')]; return o ? { job, ...meta, one: { pk: g('pk'), ...o } } : { error: 'Not in the last count.' }; }
  const f = { ...fr, q: g('q').slice(0, 60), sp: g('sp'), y: Number(g('y')) || 0, k: g('k') === 't' ? 't' : 'p', by: g('by') === 'all' ? 'all' : 'season' };
  const X = censusRows(D, f), rows = X.rows.slice(off, off + 50);
  // Headshots for the rows on screen: the site's own list of Real's photo keys.
  if (f.k === 'p') for (const x of rows) { try { const a = await db.prepare('SELECT av FROM player_av WHERE sport=? AND id=?').bind(x.sp, x.id).first(); if (a && /^[0-9a-f]{8,64}$/i.test(String(a.av || ''))) x.av = a.av; } catch (e) { break; } }
  return { job, ...meta, total: X.rows.length, off, rows, sports: X.sports, years: X.years };
}
