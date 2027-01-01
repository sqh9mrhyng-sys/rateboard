// The lighter reads of 2027-01-01 give what the old ones gave.
import { D1 } from '../shims.mjs'; import fs from 'node:fs'; import { slipLogSince } from '../../functions/api/rax.js';
const f = `/tmp/light-${process.pid}.db`, d = new D1(f), R = d.raw; let bad = 0, s = 7; const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) { bad++; if (x !== undefined) console.log('  ', JSON.stringify(x).slice(0, 300)); } }, r = () => (s = (s * 16807) % 2147483647) / 2147483647, now = Date.now(), D = 864e5;
ok('no rows yet', (R.exec('CREATE TABLE pred_slip_log (at INTEGER, sport TEXT, vol REAL, dv REAL, dp REAL, gap INTEGER, live INTEGER)'), (await slipLogSince(R, now - 7 * D)).length === 0));
R.transaction(() => { const i = R.prepare('INSERT INTO pred_slip_log VALUES (?,?,?,?,?,?,?)'); let t = now - 40 * D; for (let n = 0; n < 120000; n++) { t += r() * 2 * 40 * D / 120000; if (t > now) break; i.run(Math.round(t - r() * 30000), ['nba', 'nfl'][n % 2], r() * 1e6, r() * 30000 - 3000, r() < .2 ? 0 : r() - .5, r() * 200000, n % 3 ? 0 : 1); } })();
R.prepare('DELETE FROM pred_slip_log WHERE rowid BETWEEN 300 AND 900').run();
const Q = "SELECT sport, live, vol, dv, ABS(dp) * 100 AS m, at FROM pred_slip_log WHERE at > ? AND dv > 0 AND dv <= 20000 AND gap <= 120000 AND dp <> 0 ORDER BY rowid";
for (const days of [7, 1, 100]) { const a = R.prepare(Q).all(now - days * D), b = await slipLogSince(R, now - days * D); ok(`slippage log, last ${days} days: the same ${a.length} rows`, a.length > 0 && JSON.stringify(a) === JSON.stringify(b), [a.length, b.length]); }
/* My swaps: same list */
R.exec('CREATE TABLE swap_matches (id INTEGER PRIMARY KEY, a TEXT, b TEXT, createdAt INTEGER, dueAt INTEGER, status TEXT)');
R.transaction(() => { const i = R.prepare('INSERT INTO swap_matches (a, b, createdAt, dueAt, status) VALUES (?,?,?,?,?)'); for (let n = 0; n < 40000; n++) { const c = Math.round(now - r() * 40 * D), x = Math.floor(r() * 60), y = (x + 1 + Math.floor(r() * 58)) % 60; i.run('u' + x, 'u' + y, c, r() < .03 ? null : Math.round(c + r() * D), r() < .1 ? 'cleared' : r() < .3 ? 'cancelled' : 'sent'); } })();
R.exec('CREATE INDEX swap_matches_a ON swap_matches (a, dueAt); CREATE INDEX swap_matches_b ON swap_matches (b, dueAt)');
const src = fs.readFileSync(new URL('../../functions/api/swaps.js', import.meta.url), 'utf8'), NW = /WHERE \(\(a=\?1 AND dueAt > \?2\)[^`]*/.exec(src)[0], T = now - 14 * D; let same = 0;
const o = R.prepare("SELECT * FROM swap_matches WHERE (a=? OR b=?) AND createdAt > ? AND status <> 'cleared' ORDER BY COALESCE(dueAt, createdAt) DESC LIMIT 150"), nq = 'SELECT * FROM swap_matches ' + NW, n = { all: async (...a) => (await d.prepare(nq).bind(...a).all()).results };
for (let u = 0; u < 60; u++) if (JSON.stringify(o.all('u' + u, 'u' + u, T)) === JSON.stringify(await n.all('u' + u, T))) same++; ok('My swaps: same list for every member', same === 60, same);
const pl = (await d.prepare('EXPLAIN QUERY PLAN ' + nq).bind('a', 1).all()).results.map(x => x.detail).join(' | '); ok('only the recent ones read: ' + pl, /a=\? AND dueAt>\?/.test(pl) && /b=\? AND dueAt>\?/.test(pl) && !/SCAN/.test(pl));
for (const x of ['', '-wal', '-shm']) fs.rmSync(f + x, { force: true }); console.log(bad ? `${bad} failed` : 'light-reads: all passed'); process.exit(bad ? 1 : 0);
