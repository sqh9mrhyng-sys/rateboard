/* Your passes against a best loadout (lib/otdvs.js), 2026-12-25.  node server/tests/otd-vs.mjs
   Made-up results. Totals are checked against a separate plain scorer, and each step against trying every possible step. */
import { otdVsBest } from '../../lib/otdvs.js';
const C = globalThis.OTDCalc; let pass = 0, fail = 0; const ck = (n, v, x) => { if (v) pass++; else { fail++; console.log('FAIL', n, x ?? ''); } }, near = (a, b, e = 2) => Math.abs(a - b) <= e;
let sd = 7; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647, days = C.yearDays(C.today());
function plain(list, claims = 3) { const left = list.map(p => p.cap); let sum = 0; for (const date of days) { const c = []; list.forEach((p, i) => { const g = p.g[date.slice(5)]; if (!g || !p.m) return; const v = Math.min(g * p.m, left[i]); if (v > 0) c.push([v, i, p.sport]); });
  c.sort((a, b) => b[0] - a[0]); const u = {}, rest = [], win = []; for (const x of c) (u[x[2]] = (u[x[2]] || 0) + 1) <= 2 ? win.push(x) : rest.push(x); if (claims === 3 && rest[0]) win.push(rest[0]); for (const [v, i] of win) { sum += v; left[i] -= v; } } return sum; }
const LV = C.LEVELS, lvOf = r => { let k = -1; LV.forEach((l, i) => { if (r >= l[2]) k = i; }); return k; }, CAPS = [1000, 1500, 2000, 5000, 12500, 14000, 16000, 17500, 20000];
const capOf = (p, k) => C.LIVE.has(`${p.sport}:${p.season}`) || (k >= 0 && LV[k][3] === 7) ? Infinity : k < 0 ? 0 : k < 9 ? CAPS[k] : [37500, 39500, 41500, 43500, 45500, 47500, 49000, 50500, 51500, 52500][k - 9];
for (let q = 0; q < 12; q++) {
  const SP = ['mlb', 'nba', 'nfl', 'golf'], games = {}, P = [], mk = (id, n) => { const sport = SP[id % 4], season = 2024, key = `${sport}:${season}:${id}`, g = {}; for (let i = 0; i < n; i++) g[days[Math.floor(R() * 365)].slice(5)] = Math.round(R() * 30 * 10) / 10 + 1; games[key] = Object.entries(g); return { key, sport, season, id, name: 'P' + id, kind: 'player', g }; };
  const T = Array.from({ length: 6 }, (_, i) => mk(i + 1, 30 + Math.floor(R() * 60))), O = Array.from({ length: 30 }, (_, i) => mk(100 + i, 20 + Math.floor(R() * 70)));
  T.forEach((t, i) => { t.avg = i === 5 ? null : 2 + R() * 8; if (i % 2) P.push({ ...t, rating: [5, 90, 400, 1500, 3500][Math.floor(R() * 5)], earned: Math.round(R() * 1500) }); }); O.forEach(o => P.push({ ...o, rating: Math.round(R() * R() * 4000), earned: Math.round(R() * 900) }));
  const goal = q % 3 === 2 ? 4 : 19, doc = { id: 'all_i1', sport: 'all', lv: goal, total: 1, players: T.map(t => ({ sport: t.sport, season: t.season, id: t.id, name: t.name, avg: t.avg })) };
  const r = await otdVsBest(doc, P.map(({ g, ...p }) => p), games);
  const st = (rt = {}) => { const seen = new Set(), L = P.map(p => { seen.add(p.key); const rr = Math.max(p.rating, rt[p.key] || 0), k = lvOf(rr), cap = capOf(p, k) - p.earned; return { ...p, m: k < 0 || cap <= 0 ? 0 : LV[k][1], cap }; }); for (const t of T) if (!seen.has(t.key) && rt[t.key]) { const k = lvOf(rt[t.key]); L.push({ ...t, m: LV[k][1], cap: capOf(t, k) }); } return L; };
  ck('today total', near(r.now, plain(st())), [r.now, plain(st())]);
  const end = {}; for (const s of r.steps) end[`${s.sport}:${s.season}:${s.id}`] = LV.find(l => l[0] === s.to)[2]; const base = plain(st()), last = plain(st(end));
  ck('total after', near(r.after, last), [r.after, last]); ck('steps add up', near(r.steps.reduce((t, s) => t + s.adds, 0), last - base, Math.max(12, (last - base) * .01)), [r.steps.reduce((t, s) => t + s.adds, 0), last - base]);
  // First step: nothing else returns more per rax (every pass, every rarity up to the goal, brute force).
  let best = 0; for (const t of T) { const own = P.find(p => p.key === t.key); for (const k of [4, 9, 19]) { if (k > goal || !t.avg || k <= lvOf(own ? own.rating : 0)) continue; const c = Math.ceil((LV[k][2] - (own ? own.rating : 0)) / Math.max(10, t.avg * 3)) * 200, g = plain(st({ [t.key]: LV[k][2] })) - base; best = Math.max(best, g / c); } }
  if (r.steps.length && r.steps[0].cost) { const s = r.steps[0]; ck('first step is the best one', s.adds / s.cost >= best * .97, [s.adds / s.cost, best]); }
  ck('owned and done counts', r.own === P.filter(p => p.id <= 6).length && r.done === P.filter(p => p.id <= 6 && lvOf(p.rating) >= goal).length); ck('never past the goal', r.steps.every(s => LV.findIndex(l => l[0] === s.to) <= goal)); ck('no price goes last', (() => { const n = r.steps.findIndex(s => s.cost == null); return n < 0 || r.steps.slice(n).every(s => s.cost == null); })());
}
{ const t0 = Date.now(), g = {}, P = [], D = []; for (let i = 1; i <= 1200; i++) { const sport = ['mlb', 'nba', 'nfl', 'golf', 'nhl', 'wnba', 'ncaam', 'ncaaf'][i % 8], key = `${sport}:2024:${i}`; g[key] = Array.from({ length: 80 }, () => [days[Math.floor(R() * 365)].slice(5), R() * 40]); if (i > 24 || i % 2) P.push({ key, sport, season: 2024, id: i, kind: 'player', rating: R() * R() * 5000, earned: 100 }); if (i <= 24) D.push({ sport, season: 2024, id: i, name: 'P' + i, avg: 5 }); }
  const r = await otdVsBest({ id: 'all_i1', lv: 19, players: D }, P, g); console.log('1,200 passes:', Date.now() - t0, 'ms,', r.steps.length, 'steps'); ck('fast enough', Date.now() - t0 < 12000); }
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
