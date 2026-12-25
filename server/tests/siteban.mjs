/* Site bans, on a made-up database. Run: node server/tests/siteban.mjs */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { D1, KV, caches } from '../shims.mjs'; globalThis.caches = caches;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-')), db = new D1(path.join(dir, 't.db')), kv = new KV(path.join(dir, 'k.db')), env = { RATEBOARD_DB: db, RATEBOARD_KV: kv };
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; if (!c) console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x)); };
await db.prepare('CREATE TABLE users (key TEXT PRIMARY KEY, name TEXT, banned INTEGER DEFAULT 0)').run(); await db.prepare('CREATE TABLE sessions (token TEXT PRIMARY KEY, key TEXT, created INTEGER, expires INTEGER)').run();
await db.prepare('CREATE TABLE user_net (key TEXT, ip TEXT)').run(); await db.prepare("INSERT INTO user_net VALUES ('friend', '203.0.113.5')").run();
const tok = {}; let n = 0; const mk = async (k, view) => { const t = (view ? 'feedface0b5e' : '') + (++n).toString(16).padStart(view ? 52 : 64, '0'); await db.prepare('INSERT INTO sessions VALUES (?,?,0,?)').bind(t, k, Date.now() + 1e9).run(); return t; };
for (const k of ['dennis', 'Monk', 'alt', 'friend']) { await db.prepare('INSERT INTO users (key, name) VALUES (?,?)').bind(k, k).run(); tok[k] = await mk(k); }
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
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
