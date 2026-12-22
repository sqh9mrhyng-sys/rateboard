/* Prebuilt OTD loadouts (2026-12-22, AdSense work: "a collection of prebuilt optimized OTD loadouts covering all eight
   sports that support packs"). For each pack sport the best 8 passes found, and the best 24 across all eight, at two
   rarities. Best means the most rax that can really be CLAIMED in a year: two claims a sport a day plus one spare for any
   sport (shared by every sport in the combined one), days matched by month and day across seasons, all-time caps used up as
   a pass claims. The same rules as /otd (scoreDay, scanYear) - keep in step.

   Where it runs: the jobs process, once a day, in slices of about 10ms with a pause between them, so nothing waits on it.
   What visitors get is the saved answer (KV); nothing here is ever worked out on a visit. The last good copy stays until a
   new one is finished.

   How the search works:
   - Each day is "two best per sport, then the best left over". That is a matroid, so without caps the yearly total is
     submodular: a player adds the most to an empty loadout and less as it fills. Two things follow, both used below:
       * a player can never add more than his whole year on his own, so walking the players from the highest year down can
         stop as soon as that year is no bigger than the best gain seen. Nobody who could win is skipped.
       * for any loadout S, (S's total) + (the size-many biggest gains on top of S) is a ceiling no loadout can beat. The
         lowest one seen is kept, and the gap to it is published.
   - Greedy start, then swaps of one and of two players until none helps, then seeded restarts from a shaken copy.
   - With a cap (Legendary 1) the total depends on the order days come in, so every candidate loadout is run through the
     whole year. There the ceiling is the smaller of the no-cap ceiling and the sum of the biggest capped years.
   It is a search, not a proof: results are called "best found" unless they reach the ceiling. */
import { LEVELS, OTD_CAP, OTD_LIVE, OTD_SEAS } from './aitools.js';

export const RULES_V = 1;   // raise this when the rules or the search change: everything is worked out again
export const PACK_SPORTS = ['nfl', 'ncaaf', 'nba', 'ncaam', 'nhl', 'mlb', 'wnba', 'golf'];   // packs.html's BP_SP - keep in step
export const SPORT_LBL = { nfl: 'NFL', ncaaf: 'CFB', nba: 'NBA', ncaam: 'CBB', nhl: 'NHL', mlb: 'MLB', wnba: 'WNBA', golf: 'Golf' };
// Golf goes back to 2014, as in /otd's player lists.
export const BEST_SEAS = Object.fromEntries(PACK_SPORTS.map(sp => [sp, sp === 'golf' ? Array.from({ length: 13 }, (_, i) => 2026 - i) : OTD_SEAS[sp]]));
export const SIZE = 8, SIZE_ALL = 24, KEEP = 300, PACK_PRICE = 200, MIN_PLAYS = 10;
const lvl = n => LEVELS.find(l => l[0] === n);
export const RARITIES = [{ key: 'i1', level: 'Iconic 1', live: true }, { key: 'l1', level: 'Legendary 1', live: false }]
  .map(r => ({ ...r, lv: LEVELS.indexOf(lvl(r.level)), mult: lvl(r.level)[1], rating: lvl(r.level)[2], cap: lvl(r.level)[3] === 7 ? Infinity : OTD_CAP[r.level] }));

/* ---------- Days ---------- */
const DIM = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], CUM = DIM.map((_, i) => DIM.slice(0, i).reduce((a, b) => a + b, 0));
export const dayIx = md => { const m = Number(md.slice(0, 2)), d = Number(md.slice(3, 5)); return m >= 1 && m <= 12 && d >= 1 && d <= DIM[m - 1] ? CUM[m - 1] + d - 1 : -1; };
export const ixDay = i => { let m = 11; while (CUM[m] > i) m--; return String(m + 1).padStart(2, '0') + '-' + String(i - CUM[m] + 1).padStart(2, '0'); };
/* The 365 days from the start date: pos[day of a leap year] = how many days from the start, -1 when it doesn't come
   round (February 29 in most years). */
export function yearFrom(from) {
  const pos = new Int16Array(366).fill(-1), days = [], t = new Date(from + 'T12:00:00Z');
  for (let n = 0; n < 365; n++, t.setUTCDate(t.getUTCDate() + 1)) { const s = t.toISOString().slice(0, 10); pos[dayIx(s.slice(5))] = n; days.push(s); }
  return { from, pos, days };
}

/* ---------- Pausing ---------- */
// Work goes on for `slice` ms, then everything else gets a turn. The longest stretch is kept for the tests.
export function pacer(slice = 10, rest = 4) {
  let t = performance.now(); const p = { max: 0, busy: 0 };
  p.tick = () => { const d = performance.now() - t; if (d < slice) return null; p.max = Math.max(p.max, d); p.busy += d;
    return new Promise(r => setTimeout(r, rest)).then(() => { t = performance.now(); }); };
  p.start = () => { t = performance.now(); };
  return p;
}
export const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/* ---------- A pool ready to search ----------
   players: [{ sport, season, id, d: Uint16Array (day), v: Float64Array (base rax) }] -> games moved onto the year (n = days
   from the start), in date order, with each player's whole year added up. */
export async function makePool(players, year, pc) {
  const sports = [...new Set(players.map(p => p.sport))], out = [];
  for (const p of players) { const w = pc && pc.tick(); if (w) await w;
    const g = []; for (let i = 0; i < p.d.length; i++) { const n = year.pos[p.d[i]]; if (n >= 0 && p.v[i] > 0) g.push([n, p.v[i]]); }
    if (!g.length) continue;
    g.sort((a, b) => a[0] - b[0]);
    let solo = 0, dup = false; g.forEach((x, i) => { solo += x[1]; if (i && g[i - 1][0] === x[0]) dup = true; });
    out.push({ ref: p, s: sports.indexOf(p.sport), d: Uint16Array.from(g, x => x[0]), v: Float64Array.from(g, x => x[1]), solo, dup, cost: p.cost ?? Infinity });
  }
  out.sort((a, b) => b.solo - a.solo || a.cost - b.cost || a.ref.id - b.ref.id);
  return { P: out, ns: sports.length };
}

/* ---------- Without caps ----------
   What a loadout looks like day by day: each sport's best three and the day's spare. */
function DayState(ns) {
  const N = ns * 365, a1 = new Float64Array(N), a2 = new Float64Array(N), a3 = new Float64Array(N), sp = new Float64Array(365);
  const add = p => { for (let i = 0; i < p.d.length; i++) { const n = p.d[i], k = p.s * 365 + n, v = p.v[i];
    if (v > a1[k]) { a3[k] = a2[k]; a2[k] = a1[k]; a1[k] = v; } else if (v > a2[k]) { a3[k] = a2[k]; a2[k] = v; } else if (v > a3[k]) a3[k] = v;
    if (a3[k] > sp[n]) sp[n] = a3[k]; } };
  const total = () => { let t = 0; for (let k = 0; k < N; k++) t += a1[k] + a2[k]; for (let n = 0; n < 365; n++) t += sp[n]; return t; };
  /* What p would add. Over the sport's second best: the difference, and the one pushed out may take the spare. Otherwise only
     the spare can be his. */
  const gain = p => { let g = 0; const d = p.d, v = p.v, o = p.s * 365;
    if (p.dup) return gainDup(p);
    for (let i = 0; i < d.length; i++) { const n = d[i], x = v[i], b = a2[o + n], s = sp[n]; if (x > b) { g += x - b; if (b > s) g += b - s; } else if (x > s) g += x - s; }
    return g; };
  // Two results on one month and day (a season that ran longer than a year): counted one after the other.
  const gainDup = p => { let g = 0; const o = p.s * 365; for (let i = 0; i < p.d.length;) { const n = p.d[i], k = o + n; let x1 = a1[k], x2 = a2[k], x3 = a3[k], s = sp[n]; const was = x1 + x2 + s;
      for (; i < p.d.length && p.d[i] === n; i++) { const v = p.v[i]; if (v > x1) { x3 = x2; x2 = x1; x1 = v; } else if (v > x2) { x3 = x2; x2 = v; } else if (v > x3) x3 = v; if (x3 > s) s = x3; }
      g += x1 + x2 + s - was; } return g; };
  const reset = () => { a1.fill(0); a2.fill(0); a3.fill(0); sp.fill(0); };
  return { add, total, gain, reset, load: L => { reset(); for (const p of L) add(p); } };
}

const EPS = 1e-6;
/* The best `k` found. floor: the biggest year among players left out of the pool - used so the ceiling and the "nobody
   could swap in" check hold for them as well. */
export async function searchOpen(pool, k, opt = {}) {
  const { P, ns } = pool, st = DayState(ns), st2 = DayState(ns), pc = opt.pace || pacer(), rnd = rng(opt.seed || 1), floor = opt.floor || 0;
  k = Math.min(k, P.length); let ceiling = Infinity;
  const pause = async () => { const t = pc.tick(); if (t) await t; };
  // The player adding the most to `state`, walking down from the biggest year. pickN > 1: one of the best few (restarts).
  const bestAdd = (state, inS, bar = 0) => { let b = null, bg = bar; for (const p of P) { if (p.solo <= bg + EPS) break; if (inS.has(p)) continue; const g = state.gain(p); if (g > bg + EPS) { bg = g; b = p; } } return b ? { p: b, g: bg } : null; };
  const fill = async (S, wild) => { const inS = new Set(S); st.load(S);
    while (S.length < k) { let pick = null;
      if (wild) { const top = []; for (const p of P) { if (top.length === 4 && p.solo <= top[3].g) break; if (inS.has(p)) continue; const g = st.gain(p); if (top.length < 4 || g > top[3].g) { top.push({ p, g }); top.sort((a, b) => b.g - a.g); if (top.length > 4) top.pop(); } } pick = top[Math.floor(rnd() * top.length)]; }
      else pick = bestAdd(st, inS, -1);
      if (!pick) break; S.push(pick.p); inS.add(pick.p); st.add(pick.p); await pause(); }
    return S; };
  // (S's total) + the k biggest gains on top of it: no loadout of k can beat this.
  const bound = S => { st.load(S); const inS = new Set(S), top = Array(k).fill(floor); let t = st.total();
    for (const p of P) { if (p.solo <= top[k - 1]) break; if (inS.has(p)) continue; const g = st.gain(p); if (g > top[k - 1]) { let i = k - 1; while (i > 0 && top[i - 1] < g) { top[i] = top[i - 1]; i--; } top[i] = g; } }
    for (const g of top) t += g; if (t < ceiling) ceiling = t; };
  const climb = async S => { let total; st.load(S); total = st.total();
    for (let again = true; again;) { again = false;
      for (let i = 0; i < S.length; i++) {   // one out, one in
        const rest = S.filter((_, j) => j !== i); st.load(rest); const loss = total - st.total(), b = bestAdd(st, new Set(rest), loss);
        if (b && b.p !== S[i]) { S[i] = b.p; total += b.g - loss; again = true; }
        await pause(); }
      if (again) continue;
      for (let i = 0; i < S.length && !again; i++) for (let j = i + 1; j < S.length && !again; j++) {   // two out, two in
        const rest = S.filter((_, x) => x !== i && x !== j); st2.load(rest); const inS = new Set(rest), had = st2.total();
        // Tried from a few different first players, then the best partner for each.
        const first = []; for (const p of P) { if (first.length === 6 && p.solo <= first[5].g) break; if (inS.has(p)) continue; const g = st2.gain(p); if (first.length < 6 || g > first[5].g) { first.push({ p, g }); first.sort((a, b) => b.g - a.g); if (first.length > 6) first.pop(); } }
        for (const f of first) { st.load(rest); st.add(f.p); const b = bestAdd(st, new Set([...rest, f.p]), total - had - f.g); if (b && had + f.g + b.g > total + EPS) { S[i] = f.p; S[j] = b.p; st.load(S); total = st.total(); again = true; break; } }
        await pause(); }
    }
    return { S, total }; };
  const g0 = []; bound(g0); await pause(); await fill(g0); for (let n = 1; n <= k; n += Math.max(1, k >> 3)) { bound(g0.slice(0, n)); await pause(); }
  let best = await climb(g0.slice()); bound(best.S); let same = 0;
  const runs = opt.restarts ?? 12;
  for (let r = 0; r < runs; r++) { const keep = best.S.filter(() => rnd() > (r % 3 === 2 ? 0.7 : 0.4)), c = await climb(await fill(keep, true));
    if (c.total > best.total + EPS) best = { S: c.S.slice(), total: c.total }; else if (Math.abs(c.total - best.total) <= EPS) same++;
    bound(c.S); await pause(); }
  // Could anyone left out of the pool swap in? Not if his whole year is no more than the least any pick adds.
  let least = Infinity; for (let i = 0; i < best.S.length; i++) { st.load(best.S.filter((_, j) => j !== i)); least = Math.min(least, best.total - st.total()); }
  await pause();
  return { S: best.S, total: best.total, ceiling: Math.max(ceiling, best.total), runs: runs + 1, same: same + 1, coversLeftOut: floor <= least + EPS };
}

/* ---------- With caps ----------
   The whole year day by day, each pass's cap used up as it claims. Ties go to the pass listed first, as on /otd. */
function CapRun(ns) {
  const by = Array.from({ length: 365 }, () => []), t1 = new Float64Array(ns), t2 = new Float64Array(ns), t3 = new Float64Array(ns), i1 = new Int16Array(ns), i2 = new Int16Array(ns), i3 = new Int16Array(ns);
  return (S, mult, cap) => {
    for (let n = 0; n < 365; n++) by[n].length = 0;
    const rem = new Float64Array(S.length).fill(cap); let total = 0;
    for (let i = 0; i < S.length; i++) { const p = S[i]; for (let g = 0; g < p.d.length; g++) by[p.d[g]].push(i, p.s, p.v[g] * mult); }
    for (let n = 0; n < 365; n++) { const L = by[n]; if (!L.length) continue;
      const order = []; for (let x = 0; x < L.length; x += 3) { const i = L[x], s = L[x + 1], v = Math.min(L[x + 2], rem[i]); if (!(v > 0)) continue;
        if (!order.includes(s)) { order.push(s); t1[s] = t2[s] = t3[s] = 0; }
        if (v > t1[s]) { t3[s] = t2[s]; i3[s] = i2[s]; t2[s] = t1[s]; i2[s] = i1[s]; t1[s] = v; i1[s] = i; } else if (v > t2[s]) { t3[s] = t2[s]; i3[s] = i2[s]; t2[s] = v; i2[s] = i; } else if (v > t3[s]) { t3[s] = v; i3[s] = i; } }
      let sv = 0, si = 0; for (const s of order) { total += t1[s]; rem[i1[s]] -= t1[s]; if (t2[s] > 0) { total += t2[s]; rem[i2[s]] -= t2[s]; } if (t3[s] > sv) { sv = t3[s]; si = i3[s]; } }
      if (sv > 0) { total += sv; rem[si] -= sv; } }
    return total; };
}
/* Ties (several loadouts where everyone reaches the cap) go to the cheaper one to build. */
export async function searchCapped(pool, k, mult, cap, opt = {}) {
  const pc = opt.pace || pacer(), rnd = rng(opt.seed || 1), run = CapRun(pool.ns), top = p => Math.min(cap, p.solo * mult);
  // The no-cap answer first: its ceiling holds here too (a cap only ever takes away), and it's a good starting point.
  const open = await searchOpen(pool, k, { ...opt, restarts: 2, pace: pc });
  const by = pool.P.slice().sort((a, b) => top(b) - top(a) || a.cost - b.cost || b.solo - a.solo);
  const C = by.slice(0, opt.width || 160); for (const p of open.S) if (!C.includes(p)) C.push(p);
  k = Math.min(k, pool.P.length);
  const floor = Math.min(cap, (opt.floor || 0) * mult), capSum = Array.from({ length: k }, (_, i) => Math.max(floor, by[i] ? top(by[i]) : 0)).reduce((a, b) => a + b, 0);
  const ceiling = Math.min(capSum, open.ceiling * mult), costOf = S => S.reduce((t, p) => t + (p.cost < Infinity ? p.cost : 1e7), 0);
  const pause = async () => { const t = pc.tick(); if (t) await t; };
  const climb = async S => { let total = run(S, mult, cap), cost = costOf(S);
    for (let again = true; again;) { again = false;
      for (let i = 0; i < S.length; i++) { let b = null, bt = total, bc = cost; const inS = new Set(S), T = S.slice();
        for (const p of C) { if (inS.has(p)) continue; const c = cost - costOf([S[i]]) + costOf([p]);
          T[i] = p; const t = run(T, mult, cap); if (t > bt + 0.01 || (t > bt - 0.01 && c < bc)) { b = p; bt = t; bc = c; } await pause(); }
        if (b) { S[i] = b; total = bt; cost = bc; again = true; } } }
    return { S, total, cost }; };
  const greedy = []; while (greedy.length < k) { let b = null, bt = -1; for (const p of C) { if (greedy.includes(p)) continue; const t = run([...greedy, p], mult, cap); if (t > bt + 0.01) { bt = t; b = p; } await pause(); } if (!b) break; greedy.push(b); }
  let best = await climb(greedy); const alt = await climb(open.S.slice()); const better = (a, b) => a.total > b.total + 0.01 || (a.total > b.total - 0.01 && a.cost < b.cost);
  if (better(alt, best)) best = alt; let same = 1; const runs = opt.restarts ?? 4;
  for (let r = 0; r < runs; r++) { const S = best.S.filter(() => rnd() > 0.4); while (S.length < k) { const p = C[Math.floor(rnd() * Math.min(C.length, 60))]; if (!S.includes(p)) S.push(p); }
    const c = await climb(S); if (better(c, best)) { same = Math.abs(c.total - best.total) <= 0.01 ? same + 1 : 1; best = { S: c.S.slice(), total: c.total, cost: c.cost }; } else if (Math.abs(c.total - best.total) <= 0.01) same++; }
  await pause();
  return { S: best.S, total: best.total, ceiling: Math.max(ceiling, best.total), runs: runs + 2, same, width: C.length };
}

/* ---------- The full account of one loadout ----------
   The page's own scoring (scoreDay + scanYear in otd.html), pass by pass and day by day - what's published comes from here,
   not from the search. L: [{ sport, games: [[MM-DD, base]] }]. */
export function scoreYear(L, mult, cap, year) {
  const rem = L.map(() => cap), per = L.map(() => ({ won: 0, lost: 0, days: 0, capHit: null })), byDay = new Map(), days = [];
  L.forEach((p, i) => { for (const [d, base] of p.games) { if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push({ i, sport: p.sport, base }); } });
  for (const date of year.days) {
    const lst = (byDay.get(date.slice(5)) || []).map(r => ({ i: r.i, sport: r.sport, rax: Math.min(r.base * mult, rem[r.i]) })).filter(r => r.rax > 0);
    const by = new Map(), won = [], spare = []; let total = 0, earned = 0;
    for (const r of lst) { total += r.rax; if (!by.has(r.sport)) by.set(r.sport, []); by.get(r.sport).push(r); }
    for (const a of by.values()) { a.sort((x, y) => y.rax - x.rax); a.forEach((r, n) => { if (n < 2) { earned += r.rax; won.push(r); } else spare.push(r); }); }
    if (spare.length) { spare.sort((x, y) => y.rax - x.rax); spare[0].extra = true; earned += spare[0].rax; won.push(spare[0]); }
    const W = new Set(won);
    for (const r of lst) { const p = per[r.i]; if (W.has(r)) { p.won += r.rax; p.days++; if (rem[r.i] !== Infinity) { rem[r.i] -= r.rax; if (rem[r.i] <= 0.0001 && !p.capHit) p.capHit = date; } } else p.lost += r.rax; }
    if (lst.length) days.push({ date, earned, lost: total - earned, won: won.map(r => [r.i, r.rax, r.extra ? 1 : 0]) });
  }
  return { total: days.reduce((t, d) => t + d.earned, 0), lost: days.reduce((t, d) => t + d.lost, 0), per, days };
}

/* Packs and rax to take a new pass to a rating, one pack of the player a day (200 each): Ask bot's level_cost, with /otd's
   "never under 10 rating a pack". avg = the player's average play rating (null: no pack data, no price). */
export const buildCost = (rating, avg) => { if (!(avg > 0)) return null; const packs = Math.ceil(rating / Math.max(10, avg * 3)); return { packs, cost: packs * PACK_PRICE }; };

/* ---------- Reading the game log ----------
   A season's rax for every player, a few players at a time (the size follows how long the last read took), the same as
   otdSeason in swaps.js: one result a day per player. */
export async function readSeason(db, sp, se, pc) {
  const pause = async () => { const t = pc.tick(); if (t) await t; };
  const out = new Map(); let after = -1, n = 12;
  for (;;) {
    const ids = ((await db.prepare('SELECT DISTINCT playerId AS id FROM gamelog WHERE sport=? AND season=? AND playerId>? ORDER BY playerId LIMIT ?').bind(sp, se, after, n).all()).results || []).map(r => Number(r.id));
    if (!ids.length) break;
    const t0 = performance.now();
    const rows = (await db.prepare('SELECT playerId, substr(day, 6, 5) AS d, MAX(rax) AS rax FROM gamelog WHERE sport=? AND season=? AND playerId>=? AND playerId<=? AND rax > 0 GROUP BY playerId, day').bind(sp, se, ids[0], ids[ids.length - 1]).all()).results || [];
    for (const r of rows) { const id = Number(r.playerId); if (!r.d) continue; if (!out.has(id)) out.set(id, []); out.get(id).push([r.d, r.rax]); }
    const ms = performance.now() - t0; n = Math.max(2, Math.min(400, Math.round(n * Math.min(2, 8 / Math.max(0.5, ms))))); after = ids[ids.length - 1];
    await pause();
  }
  return out;
}
/* The saved copy of a finished season that /otd reads (otdSeason in swaps.js, kept for good) is written again when the log
   has changed since - results fixed later, or a season saved before its last games - so a loadout copied into the
   builder adds up to the same total. Never swapped for a noticeably smaller one. */
async function freshSeason(env, sp, se, G) {
  const kv = env.RATEBOARD_KV, key = `otdseason_v2_${sp}:${se}`, size = g => { let n = 0, t = 0; for (const a of g) for (const x of a) { n++; t += x[1]; } return [n, t]; };
  try { const c = JSON.parse((await kv.get(key)) || 'null'); if (!c || !c.games) return;   // not saved yet: otdSeason makes it when asked
    const a = size(Object.values(c.games)), b = size(G.values()); if ((a[0] === b[0] && Math.abs(a[1] - b[1]) < 0.01) || b[0] < a[0] * 0.98) return;
    await kv.put(key, JSON.stringify({ at: Date.now(), games: Object.fromEntries(G) })); } catch (e) {}
}
/* One sport, ready to search: every season's top earners (KEEP a season), pack averages, and a fingerprint of all of it.
   Players with fewer than 10 plays aren't in packs (/otd's rule), so they're left out - but only when that season's pack
   data is really there. */
export async function loadSport(env, sp, pc) {
  const db = env.RATEBOARD_DB, players = [], seasons = [], packs = {}; let floor = 0, entries = 0, sig = 2166136261, sig2 = 5381, doneSig = [], sigs = []; const pause = async () => { const t = pc.tick(); if (t) await t; };
  const mix = x => { sig = Math.imul(sig ^ x, 16777619); sig2 = (Math.imul(sig2, 33) + x) | 0; };
  for (const se of BEST_SEAS[sp]) {
    const G = await readSeason(db, sp, se, pc); if (!G.size) continue;
    let snap = null; try { const r = await db.prepare('SELECT body FROM pack_snap WHERE sport=? AND season=?').bind(sp, se).first(); await pause(); const a = r && r.body ? JSON.parse(r.body) : null; if (Array.isArray(a) && a.length) snap = new Map(a.map(x => [Number(x.playerId), [Number(x.plays) || 0, Number(x.avgRating) || null]])); } catch (e) {}
    await pause();
    const L = []; for (const [id, g] of G) { let t = 0; for (const x of g) t += x[1]; L.push({ id, g, t }); entries += g.length; } L.sort((a, b) => b.t - a.t || a.id - b.id); await pause();
    const top = L.slice(0, 40), plays = id => (snap && snap.get(id) || [0])[0], known = !!snap && top.filter(x => plays(x.id) >= MIN_PLAYS).length >= top.length / 2;
    const ok = known ? L.filter(x => plays(x.id) >= MIN_PLAYS) : L, live = OTD_LIVE.has(`${sp}:${se}`);
    if (ok.length > KEEP) floor = Math.max(floor, ok[KEEP].t);
    for (const x of ok.slice(0, KEEP)) { const d = [], v = []; mix(se); mix(x.id); for (const [md, r] of x.g) { const i = dayIx(md); if (i < 0) continue; d.push(i); v.push(r); mix(i); mix(Math.round(r * 10)); }
      const avg = snap && snap.get(x.id) ? snap.get(x.id)[1] : null; packs[`${sp}:${se}:${x.id}`] = avg;
      players.push({ sport: sp, season: se, id: x.id, d: Uint16Array.from(d), v: Float64Array.from(v), live, avg }); }
    // Finished seasons get a fingerprint of their own: the capped loadouts only use those, so a new game last night doesn't redo them.
    const own = `${se}:${sig >>> 0}.${sig2 >>> 0}`; sigs.push(own); if (!live) doneSig.push(own); sig = 2166136261; sig2 = 5381;
    seasons.push({ season: se, players: G.size, packData: known, live }); await pause();
    if (!live) { await freshSeason(env, sp, se, G); await pause(); }
  }
  return { sp, players, seasons, packs, floor, entries, sig: String(hashStr(sigs.join())), doneSig: String(hashStr(doneSig.join())) };
}

const gamesOf = p => Array.from(p.d, (d, i) => [ixDay(d), p.v[i]]);
const r0 = Math.round;
/* One published loadout: the search, then the full account of it. */
export async function buildOne(id, src, R, k, year, pc, opt = {}) {
  const pls = src.players.filter(p => R.live || !p.live).map(p => ({ ...p, cost: (buildCost(R.rating, p.avg) || {}).cost }));
  const pool = await makePool(pls, year, pc); if (pool.P.length < k) return null; await pc.tick();
  const seed = hashStr(id), base = { seed, pace: pc, floor: src.floor, restarts: opt.restarts };
  const f = R.cap === Infinity ? await searchOpen(pool, k, base) : await searchCapped(pool, k, R.mult, R.cap, base), m = R.cap === Infinity ? R.mult : 1;
  const S = f.S.map(p => p.ref);
  // Biggest earner first, then scored in that order (the order only settles exact ties, as on /otd, so a few rounds settle it).
  let L = S, Y; for (let n = 0; n < 6; n++) { Y = scoreYear(L.map(p => ({ sport: p.sport, games: gamesOf(p) })), R.mult, R.cap, year);
    if (Y.per.every((p, i) => !i || r0(Y.per[i - 1].won) >= r0(p.won)) || n === 5) break; const ord = L.map((_, i) => i).sort((a, b) => Y.per[b].won - Y.per[a].won); L = ord.map(i => L[i]); }
  const total = r0(Y.total), ceil = Math.max(total, Math.floor(f.ceiling * m + 0.5));
  const months = []; for (const d of year.days) { const ym = d.slice(0, 7); if (!months.length || months[months.length - 1].ym !== ym) months.push({ ym, rax: 0, days: 0 }); }
  const mo = new Map(months.map(x => [x.ym, x])); for (const d of Y.days) { const x = mo.get(d.date.slice(0, 7)); x.rax += r0(d.earned); x.days++; }
  return { id, sport: id.split('_')[0], rarity: R.key, level: R.level, lv: R.lv, mult: R.mult, cap: R.cap === Infinity ? null : R.cap, size: L.length, from: year.from, to: year.days[364],
    total, perDay: r0(Y.total / 365), days: Y.days.length, coverage: Math.round(Y.days.length / 365 * 1000) / 10, lost: r0(Y.lost),
    capLeft: R.cap === Infinity ? null : r0(Y.per.reduce((t, p) => t + Math.max(0, R.cap - p.won), 0)),
    players: L.map((p, i) => ({ sport: p.sport, season: p.season, id: p.id, name: 'Player ' + p.id, team: '', games: p.d.length, base: Math.round(p.v.reduce((a, b) => a + b, 0) * 10) / 10, won: r0(Y.per[i].won), lost: r0(Y.per[i].lost), days: Y.per[i].days, capHit: Y.per[i].capHit, live: p.live || undefined })),
    months, best: Y.days.slice().sort((a, b) => b.earned - a.earned || (a.date < b.date ? -1 : 1)).slice(0, 10).map(d => ({ date: d.date, rax: r0(d.earned), claims: d.won.length })),
    cal: Y.days.map(d => [d.date, r0(d.earned), r0(d.lost), d.won.map(w => [w[0], r0(w[1]), w[2]])]),
    method: { ceiling: ceil, gapPct: Math.round((ceil - total) / Math.max(1, ceil) * 1000) / 10, proven: ceil - total <= 1, runs: f.runs, same: f.same, pool: pool.P.length, coversLeftOut: f.coversLeftOut, width: f.width } };
}
function addCosts(doc, packs) {
  const R = RARITIES.find(r => r.key === doc.rarity); let total = 0, priced = 0, maxPacks = 0, nPacks = 0;
  for (const p of doc.players) { const avg = packs[`${p.sport}:${p.season}:${p.id}`] ?? null, c = buildCost(R.rating, avg); p.avg = avg; p.packs = c ? c.packs : null; p.cost = c ? c.cost : null; if (c) { total += c.cost; nPacks += c.packs; priced++; maxPacks = Math.max(maxPacks, c.packs); } }
  doc.cost = { total: priced ? total : null, priced, missing: doc.players.length - priced, packs: nPacks, longest: maxPacks };
  return doc;
}
async function addNames(db, doc, pc) {
  for (const p of doc.players) { await pc.tick(); try { const r = await db.prepare("SELECT MAX(player) AS n, MAX(CASE WHEN seasonType = 'allstar' THEN NULL ELSE team END) AS t FROM gamelog WHERE sport=? AND season=? AND playerId=?").bind(p.sport, p.season, p.id).first(); if (r && r.n) { p.name = r.n; p.team = r.t || ''; } } catch (e) {} }
}

/* ---------- Kept up to date ----------
   KV: otdpre_v1_<id> one loadout, otdpre_v1_index the short list, otdpre_state what each was built from, otdpre_next when
   to look again. The log is read once a day; a loadout is only searched again when its players' results changed, when the
   rules did, or (with a cap, where the start day matters) in a new month. */
const K = 'otdpre_v1_', DAY = 86400000;
const kvj = async (kv, k) => { try { return JSON.parse((await kv.get(k)) || 'null'); } catch (e) { return null; } };
export const LOADOUT_IDS = [...PACK_SPORTS, 'all'].flatMap(s => RARITIES.map(r => `${s}_${r.key}`));
const brief = d => ({ id: d.id, sport: d.sport, rarity: d.rarity, level: d.level, mult: d.mult, cap: d.cap, size: d.size, total: d.total, perDay: d.perDay, days: d.days, coverage: d.coverage, lost: d.lost, cost: d.cost, best: d.best[0] || null, gapPct: d.method.gapPct, proven: d.method.proven, at: d.at, from: d.from, to: d.to, players: d.players.map(p => [p.sport, p.season, p.id, p.name]) });
export async function otdPrebuiltTick(env, opt = {}) {
  const kv = env.RATEBOARD_KV, now = opt.now || Date.now(); if (!env.RATEBOARD_DB || !kv) return null;
  if (!opt.force && Number(await kv.get('otdpre_next')) > now) return null;
  if (await kv.get('otdpre_lock')) return null; await kv.put('otdpre_lock', String(now), { expirationTtl: 1200 });
  const pc = pacer(opt.slice || 10, opt.rest ?? 4), st = (await kvj(kv, 'otdpre_state')) || {}, log = { at: now, built: [], kept: [], held: [], errors: [], ms: 0 }, t0 = performance.now();
  st.src = st.src || {}; st.sig = st.sig || {};
  const load = opt.load || loadSport, build = opt.build || buildOne, from = new Date(now - 9 * 3600000).toISOString().slice(0, 10), year = yearFrom(from);   // from today, Alaska time
  const leap = year.pos[59] >= 0 ? 'L' : '', all = { players: [], packs: {}, floor: 0 }, sigs = [], done = []; let whole = true;
  const one = async (id, src, sig, R, k) => {
    const old = await kvj(kv, K + id), want = `${RULES_V}|${sig}|${leap}${R.cap === Infinity ? '' : from.slice(0, 7)}`;
    try {
      let d = old;
      if (!old || st.sig[id] !== want) { d = await build(id, src, R, k, year, pc, opt); if (!d) { log.held.push(id); return; } await pc.tick(); await addNames(env.RATEBOARD_DB, d, pc); d.at = now; d.seasons = src.seasons; log.built.push(id); } else log.kept.push(id);
      addCosts(d, src.packs); d.checked = now; await kv.put(K + id, JSON.stringify(d)); st.sig[id] = want; await kv.put('otdpre_state', JSON.stringify(st)); await pc.tick();
    } catch (e) { log.errors.push(`${id}: ${String(e && e.message || e).slice(0, 120)}`); }
  };
  try {
    for (const sp of PACK_SPORTS) { pc.start();
      try {
        const src = await load(env, sp, pc), was = st.src[sp];
        /* A season half gone (a re-read in progress, a failed one) would make a worse loadout: if a sport lost over a tenth
           of its results since last time, the old copy stays, for up to three days running. */
        if (!src.players.length || (was && src.entries < was.entries * 0.9 && (was.low || 0) < 3)) { if (was) was.low = (was.low || 0) + 1; log.held.push(sp); whole = false; continue; }
        st.src[sp] = { entries: src.entries, seasons: src.seasons.map(x => x.season) };
        for (const R of RARITIES) await one(`${sp}_${R.key}`, src, R.live ? src.sig : src.doneSig, R, SIZE);
        for (const p of src.players) all.players.push(p); Object.assign(all.packs, src.packs); all.floor = Math.max(all.floor, src.floor); sigs.push(sp + src.sig); done.push(sp + src.doneSig);
      } catch (e) { log.errors.push(`${sp}: ${String(e && e.message || e).slice(0, 120)}`); whole = false; }
      await kv.put('otdpre_lock', String(now), { expirationTtl: 1200 });
    }
    // The combined one needs every sport: with one missing, the last good copy stays.
    if (whole) { all.seasons = Object.entries(st.src).map(([sport, x]) => ({ sport, seasons: x.seasons })); for (const R of RARITIES) await one('all_' + R.key, all, String(hashStr((R.live ? sigs : done).join('|'))), R, SIZE_ALL); }
    const list = []; for (const id of LOADOUT_IDS) { const d = await kvj(kv, K + id); if (d) list.push(brief(d)); }
    if (list.length) await kv.put(K + 'index', JSON.stringify({ at: now, list }));
  } finally {
    log.ms = r0(performance.now() - t0); log.busyMs = r0(pc.busy); log.maxBlockMs = r0(pc.max * 10) / 10;
    await kv.put('otdpre_state', JSON.stringify(st)); await kv.put('otdpre_last', JSON.stringify(log), { expirationTtl: 30 * 86400 });
    // Something failed or was held back: again in an hour. Otherwise tomorrow.
    await kv.put('otdpre_next', String(now + (log.errors.length || log.held.length ? 3600000 : DAY))); await kv.delete('otdpre_lock');
  }
  return log;
}
/* What visitors read: saved text only. Kept a minute in memory. */
const MEMO = new Map();
export async function otdPrebuiltRead(env, id) {
  const k = !id ? 'index' : LOADOUT_IDS.includes(id) ? id : null; if (!k) return null;
  const c = MEMO.get(k); if (c && Date.now() - c.at < 60000) return c.text;
  const text = (await env.RATEBOARD_KV.get(K + k)) || null; if (text) MEMO.set(k, { at: Date.now(), text }); return text;
}

/* The same loadouts as plain tables, written into /otd before any script runs (server/app.mjs) - the same for everyone. */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), num = n => n == null ? '-' : Math.round(n).toLocaleString('en-US');
export const seasonLbl = (sp, se) => ['nfl', 'ncaaf', 'nhl'].includes(sp) ? `${se}-${String(se + 1).slice(2)}` : ['nba', 'ncaam'].includes(sp) ? `${se - 1}-${String(se).slice(2)}` : String(se);
export function otdPreHtml(ix, all) {
  if (!ix || !Array.isArray(ix.list) || !ix.list.length) return '';
  const by = Object.fromEntries(ix.list.map(x => [x.id, x])), date = t => new Date(t).toLocaleDateString('en-US', { timeZone: 'America/Anchorage', month: 'long', day: 'numeric', year: 'numeric' });
  const rows = PACK_SPORTS.filter(sp => by[sp + '_i1']).map(sp => { const a = by[sp + '_i1'], b = by[sp + '_l1'];
    return `<tr><td><b>${SPORT_LBL[sp]}</b><div class="note">${a.players.map(p => `${esc(p[3])} ${seasonLbl(p[0], p[1])}`).join(', ')}</div></td><td>${num(a.total)}</td><td>${num(a.days)}</td><td>${b ? num(b.total) : '-'}</td></tr>`; }).join('');
  let h = '';
  if (all && all.players) h += `<section><h2>Best combined loadout found: 24 players, Iconic 1</h2><p>These 24 passes can claim about <b>${num(all.total)}</b> rax a year together, about ${num(all.perDay)} a day, with something to claim on ${num(all.days)} of 365 days. ${num(all.lost)} rax a year is lost to the daily claim limit.</p>
    <div class="ptw"><table class="pt"><thead><tr><th>Player</th><th>Season</th><th>Days claimed</th><th>Rax a year</th></tr></thead><tbody>${all.players.map(p => `<tr><td>${esc(p.name)}</td><td>${SPORT_LBL[p.sport]} ${seasonLbl(p.sport, p.season)}</td><td>${num(p.days)}</td><td>${num(p.won)}</td></tr>`).join('')}</tbody></table></div></section>`;
  if (rows) h += `<section><h2>Best 8 found for each sport</h2><div class="ptw"><table class="pt"><thead><tr><th>Sport and players (Iconic 1)</th><th>Rax a year</th><th>Days</th><th>Legendary 1, first year</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="note">The Legendary 1 column is that sport's best Legendary 1 loadout, which can be different players. Checked ${date(ix.at)}, from real game results.</p></section>`;
  return h;
}
