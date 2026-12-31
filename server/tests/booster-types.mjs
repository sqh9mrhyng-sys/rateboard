/* Boosts > Top players: the Attribute menu has every booster type, not just the ones the owner holds. node server/tests/booster-types.mjs */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { KV } from '../shims.mjs';
import { boosterTypesTick, boostAttrs } from '../../functions/api/swaps.js';
const kv = new KV(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bt-')), 'k.db')), env = { RATEBOARD_KV: kv }; let bad = 0; const eq = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n, ok ? '' : JSON.stringify(a)); };
const B = (rarity, stat, boost) => ({ rarity, attrs: [{ stat, boost }] }), names = o => o[5].map(a => a.stat);
eq('nothing saved yet', (await boosterTypesTick(env)).read, 0); eq('and nothing stored', await kv.get('booster_types_v1'), null);
await kv.put('boostinv_v8_a', JSON.stringify({ sports: { ncaam: [B(3, 'PTS', 0.6), B(5, 'REB', 2.5)], nba: [B(5, 'STL', 10), B(5, 'AST', 2.5)] } }));
await kv.put('boostinv_v8_b', JSON.stringify({ sports: { ncaam: [B(4, 'REB', 2), B(5, 'AST', 2.5)], ncaaf: [B(5, 'TD', 20), B(5, 'TKL', 3.5)] } })); await kv.put('boostinv_v8_c', 'broken');
const t = await boosterTypesTick(env); eq('types from everyone', t.sports.ncaam, { PTS: 1, REB: 2.5, AST: 2.5 }); eq('once a day', (await boosterTypesTick(env)).at, t.at);
const sports = { ncaam: [{ st: { PTS: 20, REB: 3, AST: 5, STL: 2, BLK: 0.1, '3PM': 2 } }], ncaaf: [{ st: { TD: 1 } }] }, mine = { ncaam: [B(3, 'BLK', 4.5), B(5, '3PM', 5)] }, a = boostAttrs(mine, t.sports, sports);
eq('all six for CBB', names(a.ncaam), ['PTS', 'REB', 'AST', 'STL', 'BLK', '3PM']); eq('values by heart', [a.ncaam[3][1].boost, a.ncaam[4][1].boost, a.ncaam[5][1].boost, a.ncaam[4][4].boost], [1.5, 2, 2.5, 6]);
eq('no tackles when no one listed makes any', names(a.ncaaf), ['TD']); eq('with no saved types, his own', names(boostAttrs(mine, {}, sports).ncaam), ['BLK', '3PM']); eq('holding none still works', names(boostAttrs({}, t.sports, sports).ncaam).length, 4);
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
