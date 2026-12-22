// The level, multiplier and cap tables on /otd are the same as the shared ones in otdcalc.js (2026-12-22).
import fs from 'node:fs'; import '../../otdcalc.js'; import { LEVELS } from '../../lib/aitools.js';
const h = fs.readFileSync(new URL('../../otd.html', import.meta.url), 'utf8'), a = h.indexOf('const LEVELS = ['), b = h.indexOf('/* Each pass links to it on Real'); if (a < 0 || b < 0) { console.error('FAIL otd.html tables not found'); process.exit(1); }
const O = new Function(h.slice(a, b).replace(/const tag = [\s\S]*$/, '') + ';return{LEVELS,TEAM_LEVELS,UFC_LEVELS,LIVE,capOf,levelIdx}')(), C = globalThis.OTDCalc, eq = (n, x, y) => { const ok = JSON.stringify(x) === JSON.stringify(y); console.log(ok ? 'PASS' : 'FAIL', n); if (!ok) process.exitCode = 1; };
eq('levels', O.LEVELS, C.LEVELS); eq('Ask bot levels', LEVELS, C.LEVELS); eq('team levels', O.TEAM_LEVELS, C.TEAM_LEVELS); eq('ufc levels', O.UFC_LEVELS, C.UFC_LEVELS); eq('live seasons', [...O.LIVE], [...C.LIVE]);
const P = []; for (const [sport, season, kind] of [['nba', 2024, 'player'], ['nba', 2027, 'player'], ['ufc', 2023, 'team'], ['mlb', 2025, 'team']]) for (let r = 0; r < 41000; r += 97) P.push({ sport, season, kind, rating: r });
eq('caps', P.map(p => String(O.capOf(p, O.levelIdx(p.rating, p)))), P.map(p => String(C.capOf(p, C.levelOf(p)))));
