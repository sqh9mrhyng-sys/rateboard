/* Site bans, on a made-up database. Run: node server/tests/siteban.mjs */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { D1, KV, caches } from '../shims.mjs'; globalThis.caches = caches;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-')), db = new D1(path.join(dir, 't.db')), kv = new KV(path.join(dir, 'k.db')), env = { RATEBOARD_DB: db, RATEBOARD_KV: kv };
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; if (!c) console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x)); };
await db.prepare('CREATE TABLE users (key TEXT PRIMARY KEY, name TEXT, banned INTEGER DEFAULT 0, rsName TEXT)').run(); await db.prepare('CREATE TABLE sessions (token TEXT PRIMARY KEY, key TEXT, created INTEGER, expires INTEGER)').run();
await db.prepare('CREATE TABLE user_net (key TEXT, ip TEXT)').run(); await db.prepare("INSERT INTO user_net VALUES ('friend', '203.0.113.5')").run();
const tok = {}; let n = 0; const mk = async (k, view) => { const t = (view ? 'feedface0b5e' : '') + (++n).toString(16).padStart(view ? 52 : 64, '0'); await db.prepare('INSERT INTO sessions VALUES (?,?,0,?)').bind(t, k, Date.now() + 1e9).run(); return t; };
for (const k of ['dennis', 'Monk', 'alt', 'friend', 'Zan', 'zan2', 'suzan']) { await db.prepare('INSERT INTO users (key, name) VALUES (?,?)').bind(k, k).run(); tok[k] = await mk(k); }
// What is saved on the live site today: a ban from before entries said whose they were.
const D = x => x.repeat(32), MD = D('a'), HOME = '203.0.113.5'; await kv.put('siteban_v1', JSON.stringify({ users: { monk: 1 }, ips: { [HOME]: { at: 1, via: 'account' } }, devices: { [MD]: { at: 1, via: 'account' } }, blocked: {} }));
const A = await import('../../lib/siteban.js?a'), B = await import('../../lib/siteban.js?b');
const go = (M, { who, ip, dv, path: p = '/api/x', t } = {}) => M.siteBan(new Request('https://x.test' + p, { headers: { ...(ip ? { 'cf-connecting-ip': ip } : {}), ...(dv ? { cookie: 'rb_dv=' + dv } : {}), ...(t || who ? { 'x-rb-token': t || tok[who] } : {}) } }), env);
const saved = async () => JSON.parse(await kv.get('siteban_v1'));
ok('the saved ban still holds: account', !!(await go(A, { who: 'Monk', ip: '192.0.2.8' })).block); ok('network', !!(await go(A, { ip: HOME, path: '/' })).block); ok('device', !!(await go(A, { ip: '192.0.2.9', dv: MD, path: '/' })).block);
ok('his new network was added', !!(await saved()).ips['192.0.2.8']);
ok('members open the site as normal', !(await go(A, { who: 'friend', ip: '198.51.100.1', dv: D('f') })).block && !(await go(A, { ip: '198.51.100.2' })).block); ok('the owner always does', !(await go(A, { who: 'dennis', ip: HOME })).block);
ok('no networks are kept for members', (await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'user_net'").first()).n === 0);
const vt = await mk('Monk', true); ok('View as on him does not block the owner', !(await go(A, { t: vt, ip: '192.0.2.44', dv: D('d') })).block); ok('or ban his network', !(await saved()).ips['192.0.2.44']);
await go(A, { who: 'alt', ip: '192.0.2.50', dv: MD }); ok('another account on his device is banned', (await db.prepare("SELECT banned FROM users WHERE key='alt'").first()).banned === 1);
await go(A, { who: 'friend', ip: HOME, dv: D('f') }); ok('blocked only by network: not banned', (await db.prepare("SELECT banned FROM users WHERE key='friend'").first()).banned === 0);
await go(B, { ip: '198.51.100.2' }); const s = await saved(); delete s.ips[HOME]; await kv.put('siteban_v1', JSON.stringify(s)); await go(B, { ip: HOME, path: '/' }); ok("an old copy can't bring back what was taken off", !(await saved()).ips[HOME]);
// zan, added by name on top of what was already saved
const ZD = D('z'), b1 = async k => (await db.prepare('SELECT banned FROM users WHERE key=?').bind(k).first()).banned;
ok('zan closed, by exact name only', await b1('Zan') === 1 && await b1('zan2') === 0 && await b1('suzan') === 0);
ok('zan blocked', !!(await go(A, { who: 'Zan', ip: '203.0.113.90', dv: ZD })).block); ok('his network and device too', !!(await go(A, { ip: '203.0.113.90', path: '/' })).block && !!(await go(A, { ip: '192.0.2.61', dv: ZD, path: '/' })).block);
ok('similar names open the site', !(await go(A, { who: 'zan2', ip: '192.0.2.71' })).block && !(await go(A, { who: 'suzan', ip: '192.0.2.72' })).block); const st = await A.siteBanStats(env); ok('counts', st.accounts === 3 && st.found === 3, st);
const s2 = await saved(); delete s2.users.zan; await kv.put('siteban_v1', JSON.stringify(s2)); const C = await import('../../lib/siteban.js?c'); await go(C, { ip: '198.51.100.7' }); await go(C, { ip: MD && '192.0.2.8', path: '/' }); ok('taken off the saved list, he stays off', !(await saved()).users.zan);
// the same name, but shown on an account called something else, while the account called zan belongs to someone else
const db2 = new D1(path.join(dir, 't2.db')), kv2 = new KV(path.join(dir, 'k2.db')), env2 = { RATEBOARD_DB: db2, RATEBOARD_KV: kv2 };
await db2.prepare('CREATE TABLE users (key TEXT PRIMARY KEY, name TEXT, banned INTEGER DEFAULT 0, rsName TEXT)').run(); await db2.prepare("INSERT INTO users (key, name, rsName) VALUES ('zan', 'zan', 'somebody'), ('oldname', 'oldname', 'Zan')").run();
const E2 = await import('../../lib/siteban.js?e'); await E2.siteBan(new Request('https://x.test/', { headers: { 'cf-connecting-ip': '192.0.2.1' } }), env2);
const r2 = (await db2.prepare('SELECT key, banned FROM users ORDER BY key').all()).results; ok('goes by the shown name', r2[0].banned === 1 && r2[1].banned === 0, r2); ok('and is saved', JSON.parse(await kv2.get('siteban_v1')).seeded.includes('zan'));
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
