// The remembered team names give exactly the same answers, much faster.
import { normTeam, normTeamRaw, sideHits } from '../../functions/api/rax.js'; let bad = 0; const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) bad++; };
const T = ['São Paulo FC', "Hawai'i", 'Texas A&M Aggies', 'Miami (FL) Hurricanes', '1. FC Köln', 'St. Louis Blues', '', null, undefined, 0, 'GS', 'LA', 'LAL', 'Los Angeles Lakers', 'NORTH CAROLINA ST.', 'Atlético Madrid', '  x  y ', 76, 'Philadelphia 76ers'];
ok('same names, asked twice', T.every(t => normTeam(t) === normTeamRaw(t) && normTeam(t) === normTeamRaw(t)));
const raw = (al, name) => { const n = normTeamRaw(name); if (!n) return false; for (const a0 of al) { const a = normTeamRaw(a0); if (!a) continue; if (a === n || n.endsWith(' ' + a) || a.endsWith(' ' + n) || (a.length >= 5 && (n.includes(a) || a.includes(n)))) return true; } return false; };
let same = true; for (const a of T) for (const b of T) for (const c of T) if (sideHits([a, b].filter(Boolean), c) !== raw([a, b].filter(Boolean), c)) same = false; ok('same matches', same);
const big = Array.from({ length: 300 }, (_, i) => 'Team Número ' + i), t = f => { const t0 = performance.now(); let n = 0; for (const a of big) for (const b of big) if (f([a, 'x' + a], b)) n++; return [n, performance.now() - t0]; }, x = t(raw), y = t(sideHits);
ok(`300 x 300 names: ${Math.round(x[1])} ms before, ${Math.round(y[1])} ms now`, x[0] === y[0] && y[1] < x[1]); process.exit(bad ? 1 : 0);
