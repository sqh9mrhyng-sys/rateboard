/* Games missing from the log, and preseason games in projections (2026-12-25). Run: node server/tests/gl-holes.mjs [a public game-log CSV: nba.csv] */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { D1, caches } from '../shims.mjs';
globalThis.caches = globalThis.caches || caches;
const R = await import('../../functions/api/rax.js'), S = await import('../../functions/api/swaps.js');
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; if (!c) console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x)); };
const db = new D1(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gh-')), 't.db'));
const src = fs.readFileSync(new URL('../../functions/api/rax.js', import.meta.url), 'utf8'), ddl = n => src.match(new RegExp(`const ${n} = \`([^\`]+)\``))[1];
const feed = b => ({ team: { key: b.t }, ...b });
// The log's own columns, whatever they are now.
const COLS = eval(src.match(/const GAMELOG_COLS = (\[[\s\S]*?\]);/)[1]);
await db.prepare(`CREATE TABLE gamelog (${COLS.map(c => `${c} ${['season', 'playerId', 'gameId', 'rax', 'rating', 'min'].includes(c) ? 'REAL' : 'TEXT'}`).join(', ')}, PRIMARY KEY (sport, season, playerId, gameId))`).run();
await db.prepare(ddl('RG_DDL')).run(); await db.prepare(ddl('GH_DDL')).run();
const now = Date.parse('2026-12-25T20:00:00Z'), q = async (s, ...a) => (await db.prepare(s).bind(...a).all()).results;
const add = (id, day, g, rax = 5, team = 'SAS', st = 'regularseason') => db.prepare('INSERT INTO gamelog (sport, season, playerId, gameId, player, team, day, seasonType, rating, rax, min) VALUES (?,?,?,?,?,?,?,?,?,?,?)').bind('nba', 2027, id, g, 'P' + id, team, day, st, 3, rax, 30).run();
const days = ['11-10', '11-12', '11-21', '11-27', '12-01', '12-03', '12-05', '12-23'].map(d => '2026-' + d);
for (let i = 1; i <= 15; i++) for (const [g, d] of days.entries()) if (!(d === '2026-11-21' && i > 1) && d !== '2026-11-27' || (d === '2026-11-27' && i <= 3)) await add(i, d, 100 + g, i);
await add(1, '2026-10-05', 90, 0, 'SAS', 'preseason');
let r = await R.glHoleScan(db, 'nba', 2027, now); ok('two short games found', r.games === 2 && r.players === 14 + 12, r);
ok('best player first', (await q('SELECT playerId AS p FROM gl_hole ORDER BY pri DESC LIMIT 1'))[0].p === 15);
await R.glHoleScan(db, 'nba', 2027, now); ok('searching twice adds nothing', (await q('SELECT COUNT(*) AS n FROM gl_hole'))[0].n === 26);
const box = (g, day, rating) => ({ gameId: g, playerId: 15, day, value: rating, seasonType: 'regularseason' });
let a = await R.glHoleApply(db, 'nba', 2027, 15, [box(102, days[2], 4), box(103, days[3], 0.2), box(107, days[7], 3), box(200, '2026-12-25', 6)], [{ day: days[2], earnings: 11 }, { day: days[7], earnings: 99 }], now);
const g15 = Object.fromEntries((await q('SELECT gameId, rax FROM gamelog WHERE playerId = 15')).map(x => [x.gameId, x.rax]));
ok('missing games added', a.added === 2 && g15[102] === 11, [a, g15]); ok('unpaid low game is 0', g15[103] === 0); ok('a paid game keeps its rax', g15[107] === 15); ok("today's game is left alone", !(200 in g15));
ok('asked once', (await q('SELECT COUNT(*) AS n FROM gl_hole WHERE playerId = 15 AND state = 0'))[0].n === 0);
await R.glHoleApply(db, 'nba', 2027, 14, [], [], now); await R.glHoleScan(db, 'nba', 2027, now); ok('an empty answer changes nothing and is not asked again', (await q('SELECT COUNT(*) AS n FROM gamelog WHERE playerId = 14'))[0].n === 6 && (await q('SELECT COUNT(*) AS n FROM gl_hole WHERE playerId = 14 AND state = 0'))[0].n === 0);
await R.glHoleApply(db, 'nba', 2027, 13, [{ ...box(102, days[2], 4), playerId: 13 }], null, now); ok('no earnings answer leaves rax blank, not 0', (await q('SELECT rax FROM gamelog WHERE playerId = 13 AND gameId = 102'))[0].rax === null);
let asks = 0; const ask = async () => { asks++; return [{ day: days[2], earnings: 7 }]; };
await R.glHoleApply(db, 'nba', 2027, 12, [{ ...box(100, days[0], 3), playerId: 12 }], ask, now); ok('nothing missing: earnings not asked for', asks === 0 && (await q('SELECT COUNT(*) AS n FROM gl_hole WHERE playerId = 12 AND state = 0'))[0].n === 0);
await R.glHoleApply(db, 'nba', 2027, 11, [{ ...box(103, days[3], 0), playerId: 11 }], ask, now); ok('only a game he sat out: not asked, rax 0', asks === 0 && (await q('SELECT rax FROM gamelog WHERE playerId = 11 AND gameId = 103'))[0].rax === 0);
a = await R.glHoleApply(db, 'nba', 2027, 10, [{ ...box(102, days[2], 2), playerId: 10 }], ask, now); ok('a rated game added: asked and paid', asks === 1 && a.rax === 7 && a.added === 1, a);
try { await R.glHoleApply(db, 'nba', 2027, 9, [{ ...box(102, days[2], 2), playerId: 9 }], async () => { throw new Error('RS 429'); }, now); ok('throws', false); } catch (e) { ok('a refused earnings call leaves him in line', (await q('SELECT COUNT(*) AS n FROM gl_hole WHERE playerId = 9 AND state = 0'))[0].n > 0); }
const sc = S.projNoPreseason({ pages: 30, teams: { SAS: [['2026-10-05T23:00:00Z', 'X', 1, 'home'], [null, 'Y', 1, 'home'], ['2026-10-21T02:00:00Z', 'OKC', 1, 'home'], ['2027-01-02T01:00:00Z', 'LAL', 0, 'away']] } }, [{ day: '2026-10-20' }, { day: '2026-11-01' }]);
ok('preseason dropped, a late opener kept', sc.teams.SAS.length === 2 && sc.pages === 30, sc); ok('no log yet: schedule unchanged', S.projNoPreseason({ teams: { A: [1] } }, []).teams.A.length === 1);
if (process.argv[2]) { const L = fs.readFileSync(process.argv[2], 'utf8').split('\n'), H = L[0].split(','), ix = n => H.indexOf(n); const rows = L.slice(1).filter(Boolean).map(l => { const c = l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map(x => x.replace(/,$/, '')); return { playerId: c[c.length - 2], team: c[ix('team')], day: c[0], rax: c[ix('rax')], st: c[ix('seasonType')] }; }).filter(x => x.st === 'regularseason');
  const h = R.glHoles(rows, '2026-10-20', '2026-12-23'); console.log('real log:', h.games, 'short team games,', new Set(h.out.map(x => x[0])).size, 'players'); }
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
