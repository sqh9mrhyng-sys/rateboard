// The Bulk player search answers the same from the kept list as from reading every sale, and the list is made from the index alone.
import { D1 } from '../shims.mjs'; import fs from 'node:fs'; import { bulkSoldList, ownersLastDay } from '../../functions/api/swaps.js';
const f = `/tmp/bulk-sold-${process.pid}.db`, d = new D1(f), R = d.raw; let bad = 0, s = 5; const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) bad++; }, r = () => (s = (s * 16807) % 2147483647) / 2147483647;
R.exec('CREATE TABLE bulk_results (id INTEGER PRIMARY KEY, endsAt INTEGER, sport TEXT, season INTEGER, playerId INTEGER, name TEXT, rarity TEXT, rating REAL, mult TEXT, price REAL)');
const now = Date.now(), SP = ['nba', 'nfl', 'mlb', 'golf', null], ins = R.prepare('INSERT INTO bulk_results (endsAt, sport, season, playerId, name, rating, price) VALUES (?,?,?,?,?,?,?)');
R.transaction(() => { for (let i = 0; i < 60000; i++) { const p = Math.floor(r() * 900); ins.run(now - Math.floor(r() * 90 * 864e5), SP[p % 5], 2024 + p % 3, p, p % 97 ? `Player ${p.toString(36)} Smith${p % 7}` : null, r() < .05 ? 0 : 1 + r() * 90, r() < .2 ? null : r() * 9000); } })();
R.exec('CREATE INDEX bulk_results_sold ON bulk_results (sport, season, playerId, endsAt, price, rating, name)');
const list = await bulkSoldList(d, now); let same = 0; const qs = ['smith1', 'player a', 'er 1', 'zz', 'SMITH3'.toLowerCase(), 'player'];
for (const q of qs) { const old = R.prepare("SELECT sport, season, playerId, MAX(name) AS name, COUNT(*) AS n, AVG(price / rating) AS rate FROM bulk_results WHERE sport IS NOT NULL AND LOWER(name) LIKE ? AND endsAt > ? AND price IS NOT NULL AND rating > 0 GROUP BY sport, season, playerId").all('%' + q + '%', now - 60 * 864e5);
  const key = x => `${x.sport}:${x.season}:${x.playerId}:${x.n}:${x.rate.toFixed(6)}`, nw = list.filter(x => x.name && x.name.toLowerCase().includes(q)); if (JSON.stringify(old.map(key).sort()) === JSON.stringify(nw.map(key).sort())) same++; }
ok('same players, counts and rates for every search', same === qs.length);
ok('most sold first', list.every((x, i) => !i || list[i - 1].n >= x.n));
const pl = R.prepare('EXPLAIN QUERY PLAN SELECT sport, season, playerId, MAX(name) AS name, COUNT(*) AS n, AVG(price / rating) AS rate FROM bulk_results WHERE sport = ? AND endsAt > ? AND price IS NOT NULL AND rating > 0 GROUP BY season, playerId').all('nba', 1).map(x => x.detail).join(' ');
ok('read from the index alone: ' + pl, /COVERING INDEX bulk_results_sold/.test(pl) && !/TEMP/.test(pl));
ok('kept, not read again', (await bulkSoldList(d, now + 60000)) === list);
const Q1 = "SELECT id, endsAt, sport, season, playerId, name, rating, price FROM bulk_results WHERE endsAt > ? AND price IS NOT NULL ORDER BY endsAt DESC, id DESC LIMIT 20000", Q2 = "SELECT sport, season, playerId, endsAt FROM bulk_results WHERE endsAt > ? AND price IS NULL LIMIT 30000", t60 = now - 60 * 864e5, j = (q, so) => { const r = R.prepare(q).all(t60).map(x => JSON.stringify(x)); return (so ? r.sort() : r).join(); }, b1 = j(Q1), b2 = j(Q2, 1);
R.exec('CREATE INDEX bulk_results_ends ON bulk_results (endsAt); CREATE INDEX bulk_results_unsold ON bulk_results (endsAt, sport, season, playerId, price) WHERE price IS NULL');
const plan = q => R.prepare('EXPLAIN QUERY PLAN ' + q).all(1).map(x => x.detail).join(' ');
ok('Bulk page lists: same rows with the indexes', j(Q1) === b1 && j(Q2, 1) === b2); ok('and read from them: ' + plan(Q1) + ' | ' + plan(Q2), /bulk_results_ends/.test(plan(Q1)) && /COVERING INDEX bulk_results_unsold/.test(plan(Q2)));
R.exec('CREATE TABLE owners (sport TEXT, season INTEGER, playerId INTEGER, day TEXT, owners INTEGER); CREATE INDEX owners_latest ON owners (sport, season, day)'); ok('no owner counts yet', (await ownersLastDay(d)) === null);
R.transaction(() => { const o = R.prepare('INSERT INTO owners VALUES (?,?,?,?,1)'); for (let i = 0; i < 20000; i++) o.run(['nba', 'nfl', 'golf'][i % 3], 2014 + i % 13, i, `2026-${String(1 + Math.floor(r() * 12)).padStart(2, '0')}-${String(1 + Math.floor(r() * 28)).padStart(2, '0')}`); })();
ok('newest owner day is the same', (await ownersLastDay(d)) === R.prepare('SELECT MAX(day) AS d FROM owners').get().d);
for (const x of ['', '-wal', '-shm']) fs.rmSync(f + x, { force: true }); console.log(bad ? `${bad} failed` : 'bulk-sold: all passed'); process.exit(bad ? 1 : 0);
