// A saved OTD copy opens at once even when it's hours old; a page opened many times shares one build; new passes still build.
import fs from 'node:fs'; import { D1, KV } from '../shims.mjs'; import { otdToday } from '../../functions/api/swaps.js';
let bad = 0; const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) { bad++; console.log('  ', x); } };
const f = `/tmp/osc-${process.pid}.db`, g = f + 'k', db = new D1(f), kv0 = new KV(g); let puts = 0; const kv = new Proxy(kv0, { get: (t, k) => k === 'put' ? async (a, ...r) => { if (String(a).startsWith('otd_games_u2_')) puts++; return t.put(a, ...r); } : typeof t[k] === 'function' ? t[k].bind(t) : t[k] });
const env = { RATEBOARD_DB: db, RATEBOARD_KV: kv }, md = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', month: '2-digit', day: '2-digit' }).format(new Date());
db.raw.exec('CREATE TABLE swap_users (key TEXT PRIMARY KEY, passes TEXT); CREATE TABLE gamelog (sport TEXT, season INTEGER, playerId INTEGER, gameId INTEGER, day TEXT, rax REAL, player TEXT)');
const pass = id => ({ key: `nba:2023:${id}`, sport: 'nba', season: 2023, id, name: 'P' + id, rating: 400, earned: 0 }), set = ids => db.raw.prepare('INSERT OR REPLACE INTO swap_users VALUES (?,?)').run('ann', JSON.stringify(ids.map(pass)));
for (const id of [1, 2, 3]) db.raw.prepare('INSERT INTO gamelog VALUES (?,?,?,?,?,?,?)').run('nba', 2023, id, id, `2023-${md}`, 10 * id, 'P' + id);
set([1, 2]); const r = await Promise.all(Array.from({ length: 7 }, () => otdToday(env, db, 'ann')));
ok('seven opens at once: one build, same answer', puts === 1 && new Set(r.map(x => JSON.stringify(x))).size === 1 && r[0], [puts, r[0]]);
const age = async h => { const c = JSON.parse(await kv0.get('otd_games_u2_ann')); c.at = Date.now() - h * 3600000; await kv0.put('otd_games_u2_ann', JSON.stringify(c)); };
await age(20); const a = await otdToday(env, db, 'ann'); ok('20 hours old: opens from the saved copy', puts === 1 && JSON.stringify(a) === JSON.stringify(r[0]), puts);
await age(40); await otdToday(env, db, 'ann'); ok('over 36 hours old: built again', puts === 2, puts);
set([1, 2, 3]); const b = await otdToday(env, db, 'ann'); ok('a new pass: built again, and it is in there', puts === 3 && JSON.stringify(b) !== JSON.stringify(a), puts);
for (const x of [f, g]) for (const y of ['', '-wal', '-shm']) fs.rmSync(x + y, { force: true }); console.log(bad ? bad + ' failed' : 'otd-saved-copy: all passed'); process.exit(bad ? 1 : 0);
