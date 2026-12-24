/* Rated games with no rax, and games a player sat out (2026-12-24). Run: node server/tests/rax-gaps.mjs [folder of public CSVs]
   Made-up rows by default; a folder of the site's own public game-log CSVs (nba-2026.csv ...) adds a check on real numbers. */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { D1, KV, caches } from '../shims.mjs';
globalThis.caches = globalThis.caches || caches;
const R = await import('../../functions/api/rax.js'), { PLAYED_SQL } = await import('../../lib/played.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rg-')); const { DatabaseSync } = await import('node:sqlite').catch(() => ({}));
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; if (!c) console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x)); };
const mk = f => { try { return new D1(path.join(dir, f)); } catch (e) { return null; } };
export { dir, mk };
const db = mk('t.db'); if (!db) { console.log('no database'); process.exit(1); }
await db.prepare(`CREATE TABLE gamelog (sport TEXT, season INTEGER, playerId INTEGER, gameId INTEGER, player TEXT, day TEXT, seasonType TEXT, rating REAL, rax INTEGER, min INTEGER, PRIMARY KEY (sport, season, playerId, gameId))`).run();
await db.prepare(`CREATE TABLE rax_gap (sport TEXT NOT NULL, season INTEGER NOT NULL, playerId INTEGER NOT NULL, day TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, next INTEGER NOT NULL DEFAULT 0, state INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (sport, season, playerId, day))`).run();
let gid = 1; const add = (sp, se, id, day, rating, rax, min = 30, t = 'regularseason') => db.prepare('INSERT INTO gamelog VALUES (?,?,?,?,?,?,?,?,?,?)').bind(sp, se, id, gid++, 'P' + id, day, t, rating, rax, min).run();
const now = Date.parse('2026-12-24T20:00:00Z'), q = async (s, ...a) => (await db.prepare(s).bind(...a).all()).results;
// Player 1: one late zero, one old zero Real never pays, one recent blank, a real low-rated 0, a paid game, a day too new to ask about.
await add('nba', 2027, 1, '2026-12-20', 4.1, 0); await add('nba', 2027, 1, '2026-11-10', 1.2, 0); await add('nba', 2027, 1, '2026-12-18', 3, null);
await add('nba', 2027, 1, '2026-12-16', 0.3, 0); await add('nba', 2027, 1, '2026-12-14', 3, 3); await add('nba', 2027, 1, '2026-12-23', 5, 0);
await add('nba', 2027, 1, '2026-10-10', 4, 0, 30, 'preseason'); await add('nba', 2027, 1, '2026-07-10', 4, 0, 30, 'offseason'); await add('nba', 2027, 1, '2026-12-12', 0, 0, 0);
// Player 2: a doubleheader with the day's rax on one game, and one showing nothing at all.
await add('nba', 2027, 2, '2026-12-01', 2, 6); await add('nba', 2027, 2, '2026-12-01', 2, 0); await add('nba', 2027, 2, '2026-12-05', 2, 0); await add('nba', 2027, 2, '2026-12-05', 3, 0);
for (let i = 3; i < 30; i++) await add('nba', 2027, i, '2026-12-02', 2, 4);
let r = await R.raxGapScan(db, 'nba', 2027, null, now), g = await q('SELECT playerId, day FROM rax_gap ORDER BY playerId, day');
ok('finds only the rated games with nothing', JSON.stringify(g.map(x => x.playerId + x.day)) === JSON.stringify(['12026-11-10', '12026-12-18', '12026-12-20', '22026-12-05']), g);
await R.raxGapScan(db, 'nba', 2027, null, now); ok('searching twice adds nothing', (await q('SELECT COUNT(*) AS n FROM rax_gap'))[0].n === 4);
let a = await R.raxGapApply(db, 'nba', 2027, 1, [{ day: '2026-12-20', earnings: 9 }, { day: '2026-12-14', earnings: 99 }, { day: '2026-12-16', earnings: 1 }, { day: 'x', earnings: 5 }, { day: '2026-12-01', earnings: null }], now);
const rx = async d => (await q('SELECT rax FROM gamelog WHERE playerId = 1 AND day = ?', d))[0].rax;
ok('late game filled', await rx('2026-12-20') === 9); ok('a paid game is not touched', await rx('2026-12-14') === 3); ok('a low-rated game that did pay is filled too', await rx('2026-12-16') === 1);
ok('recent blank stays blank', await rx('2026-12-18') === null); ok('old one settles as 0', await rx('2026-11-10') === 0 && a.zeros === 1);
ok('recent one is asked again tomorrow', (await q("SELECT state, next FROM rax_gap WHERE playerId=1 AND day='2026-12-18'"))[0].next > now); ok('filled count', a.filled === 2 && a.rax === 10, a);
await R.raxGapApply(db, 'nba', 2027, 2, [{ day: '2026-12-05', earnings: 12 }, { day: '2026-12-01', earnings: 6 }], now);
ok('doubleheader pays once', JSON.stringify((await q("SELECT rax FROM gamelog WHERE playerId=2 AND day='2026-12-05' ORDER BY gameId")).map(x => x.rax)) === '[12,0]'); ok('paid doubleheader unchanged', (await q("SELECT SUM(rax) AS s FROM gamelog WHERE playerId=2 AND day='2026-12-01'"))[0].s === 6);
await R.raxGapApply(db, 'nba', 2027, 1, [], now); ok('an empty answer changes no rax', await rx('2026-12-20') === 9 && await rx('2026-12-14') === 3);
for (let i = 1; i < 20; i++) await add('nfl', 2019, i, '2019-10-01', 2, 0); r = await R.raxGapScan(db, 'nfl', 2019, null, now); ok('a season Real never paid is left alone', r.skipped && (await q("SELECT COUNT(*) AS n FROM rax_gap WHERE sport='nfl'"))[0].n === 0, r);
const pl = (await q(`SELECT SUM(${PLAYED_SQL}) AS n FROM gamelog WHERE playerId = 1 AND sport = 'nba'`))[0].n; ok('sat out, preseason and summer league are not games', pl === 6, pl);
await add('nfl', 2026, 50, '2026-10-01', 0, 0, 0); ok('football has no minutes: a 0 still counts', (await q(`SELECT ${PLAYED_SQL} AS n FROM gamelog WHERE playerId = 50`))[0].n === 1);
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
