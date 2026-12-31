/* The OTD background job (2026-12-31): same copies as before, never holding the process.   node server/tests/otd-background.mjs [old swaps.js] */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { D1, KV, caches } from '../shims.mjs'; globalThis.caches = caches;
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : (fail++, console.log('FAIL', n, JSON.stringify(x ?? '').slice(0, 300))); };
globalThis.fetch = async () => new Response('{}', { status: 500 });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'otdbg-')), N = 300, now = Date.now(), DAY = 86400000; let seed = 5; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const base = new D1(dir + '/base.db'); base.raw.exec(/const GAMELOG_DDL = `([\s\S]*?)`/.exec(fs.readFileSync(new URL('../../functions/api/rax.js', import.meta.url), 'utf8'))[1]);
base.raw.exec('CREATE TABLE swap_users (key TEXT PRIMARY KEY, passes TEXT); CREATE TABLE swap_teamrax (sport TEXT, season INTEGER, teamId INTEGER, days TEXT, at INTEGER, PRIMARY KEY (sport, season, teamId))');
const SE = [['nba', 2025, 400, 70], ['nba', 2027, 400, 30], ['mlb', 2025, 500, 120], ['nfl', 2026, 400, 16], ['nhl', 2025, 400, 70], ['golf', 2025, 200, 30]];
base.raw.transaction(() => { const g = base.raw.prepare('INSERT INTO gamelog (sport,season,playerId,gameId,player,team,day,seasonType,rax) VALUES (?,?,?,?,?,?,?,?,?)'); let id = 1;
  for (const [sp, se, n, gm] of SE) for (let p = 1; p <= n; p++) for (let k = 0; k < gm; k++) g.run(sp, se, p, id++, 'P' + p, 'T', new Date(Date.UTC(se, 0, 1 + Math.floor(R() * 360))).toISOString().slice(0, 10), 'r', Math.round(R() * 400) / 10);
  for (let t = 1; t <= 60; t++) base.raw.prepare('INSERT INTO swap_teamrax VALUES (?,?,?,?,?)').run('nba', 2025, t, JSON.stringify([['01-0' + (t % 9 + 1), t]]), now);
  for (let u = 0; u < N; u++) { const P = []; for (let k = 0; k < 60; k++) { const [sp, se, n] = SE[Math.floor(R() * SE.length)], id = 1 + Math.floor(R() * (n + 20)); P.push({ sport: sp, season: se, id, key: `${sp}:${se}:${id}`, name: 'x'.repeat(200) }); }
    for (let k = 0; k < 3; k++) { const id = 1 + Math.floor(R() * 70); P.push({ kind: 'team', sport: 'nba', season: 2025, id, key: `team:nba:2025:${id}` }); } base.raw.prepare('INSERT INTO swap_users VALUES (?,?)').run('User' + u, JSON.stringify(P)); } })();
base.raw.pragma('wal_checkpoint(TRUNCATE)'); base.raw.close();
const users = Object.fromEntries(Array.from({ length: N }, (_, u) => ['user' + u, now - u * 60000])); users.dennis = now; users.user7 = now - 10 * DAY; users.ghost = now;
async function trial(file, runs, tag) { fs.copyFileSync(dir + '/base.db', `${dir}/${tag}.db`); const env = { RATEBOARD_DB: new D1(`${dir}/${tag}.db`), RATEBOARD_KV: new KV(`${dir}/${tag}kv.db`) }, kv = env.RATEBOARD_KV; await kv.put('otd_users_v1', JSON.stringify(users));
  const M = await import(file); let mx = 0, l = performance.now(); const iv = setInterval(() => { const n = performance.now(); mx = Math.max(mx, n - l); l = n; }, 2), st = [];
  for (let i = 0; i < runs; i++) { await kv.delete('otd_bg_lock'); l = performance.now(); await M.otdBackground(env); st.push(JSON.parse(await kv.get('otd_bg_last'))); } clearInterval(iv);
  const got = {}; for (const u in users) { const c = JSON.parse((await kv.get('otd_games_u2_' + u)) || 'null'); if (c) got[u] = { sig: c.sig, pending: c.pending, games: c.games }; } return { env, M, mx: Math.round(mx), st, got }; }
const A = await trial(new URL('../../functions/api/swaps.js', import.meta.url).href, 12, 'new');
console.log('new: longest stop', A.mx, 'ms, copies', Object.keys(A.got).length, 'per run', A.st.map(s => s.users).join(','));
ok('everyone who came by in three days has a copy', Object.keys(A.got).length === N - 1, Object.keys(A.got).length); ok('not the one from ten days ago', !A.got.user7); ok('never more than 30 a minute', A.st.every(s => s.users <= 30), A.st);
ok('one live season a minute at most', A.st.every(s => s.seasons <= 1)); ok('the last run has nothing left', A.st.at(-1).users === 0, A.st.at(-1)); ok('games really there', Object.keys(A.got.user3.games).length > 30 && A.got.user3.games[Object.keys(A.got.user3.games)[0]][0].length === 2);
{ const kv = A.env.RATEBOARD_KV, db = A.env.RATEBOARD_DB; await db.prepare('UPDATE otd_built SET at=? WHERE who=?').bind(now - 6 * 3600000, 'user5').run(); await db.prepare('UPDATE otd_built SET at=?, pending=1 WHERE who IN (?, ?)').bind(Date.now() - 4 * 60000, 'user6', 'user200').run(); await kv.delete('otd_bg_lock'); await A.M.otdBackground(A.env);
  const s = JSON.parse(await kv.get('otd_bg_last')); ok('six hours old, and waiting for numbers with the member around: rebuilt; waiting but away: not', s.users === 2, s); }
if (process.argv[2]) { const B = await trial(path.resolve(process.argv[2]), 3, 'old'); console.log('old: longest stop', B.mx, 'ms, copies', Object.keys(B.got).length, 'per run', B.st.map(s => s.users).join(','));
  const same = Object.keys(B.got).filter(u => A.got[u]), diff = same.filter(u => JSON.stringify(A.got[u]) !== JSON.stringify(B.got[u])); ok('every copy is the same as the old one made', same.length > 200 && !diff.length, { same: same.length, diff: diff.slice(0, 3), a: JSON.stringify(A.got[diff[0]] || '').slice(0, 120), b: JSON.stringify(B.got[diff[0]] || '').slice(0, 120) }); }
fs.rmSync(dir, { recursive: true, force: true }); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
