/* IP bans and their undo (2026-12-24), on a made-up database. Run: node server/tests/siteban.mjs */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { D1, KV, caches } from '../shims.mjs'; globalThis.caches = caches;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-')), db = new D1(path.join(dir, 't.db')), kv = new KV(path.join(dir, 'k.db')), env = { RATEBOARD_DB: db, RATEBOARD_KV: kv };
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; if (!c) console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x)); };
await db.prepare('CREATE TABLE users (key TEXT PRIMARY KEY, name TEXT, banned INTEGER DEFAULT 0)').run(); await db.prepare('CREATE TABLE offers (id TEXT, user TEXT)').run();
await db.prepare('CREATE TABLE sessions (token TEXT PRIMARY KEY, key TEXT, created INTEGER, expires INTEGER)').run();
const tok = {}; let n = 0; const mk = async (k, view) => { const t = (view ? 'feedface0b5e' : '') + (++n).toString(16).padStart(view ? 52 : 64, '0'); await db.prepare('INSERT INTO sessions VALUES (?,?,0,?)').bind(t, k, Date.now() + 1e9).run(); return t; };
for (const k of ['dennis', 'Monk', 'Bad', 'alt', 'friend', 'other']) { await db.prepare('INSERT INTO users (key, name) VALUES (?,?)').bind(k, k).run(); tok[k] = await mk(k); } await db.prepare("INSERT INTO offers VALUES ('1','Bad'), ('2','friend')").run();
const fresh = async tag => import('../../lib/siteban.js?' + tag);   // a second copy stands for a second process
const A = await fresh('a'), B = await fresh('b');
const go = async (M, { who, ip, dv, path: p = '/api/x', t } = {}) => M.siteBan(new Request('https://x.test' + p, { headers: { ...(ip ? { 'cf-connecting-ip': ip } : {}), ...(dv ? { cookie: 'rb_dv=' + dv } : {}), ...(t || who ? { 'x-rb-token': t || tok[who] } : {}) } }), env);
const D = x => x.repeat(32).slice(0, 32), dv = { bad: D('b'), fr: D('f'), den: D('d'), ot: D('e') };
const HOME = '203.0.113.5', CELL = '198.51.100.9', DEN = '192.0.2.44';
ok('a new visitor gets a device cookie', /rb_dv=/.test((await go(A, { ip: '192.0.2.200' })).cookie || ''));
await go(A, { who: 'dennis', ip: DEN, dv: dv.den }); await go(A, { who: 'Bad', ip: HOME, dv: dv.bad }); await go(A, { who: 'friend', ip: HOME, dv: dv.fr }); await go(A, { who: 'other', ip: CELL, dv: dv.ot }); await go(A, { who: 'Bad', ip: DEN, dv: dv.bad });
let I = await A.banInfo(env, ['Bad', 'friend', 'dennis']); ok('shows networks, newest first', I.info.bad && I.info.bad.nets.length === 2 && I.info.bad.nets.some(x => x.ip === HOME), I.info.bad);
ok('counts who shares it', I.info.bad.nets.find(x => x.ip === HOME).others === 1 && I.info.bad.nets.find(x => x.ip === HOME).names[0] === 'friend');
ok("can't ban yourself", !!(await A.ipBan(env, 'Dennis')).error); ok('unknown name refused', !!(await A.ipBan(env, 'nobody')).error);
// The owner uses View as on him: his own network must not become the member's.
const vt = await mk('Bad', true); await go(A, { t: vt, ip: '192.0.2.77', dv: D('9') }); I = await A.banInfo(env, ['Bad']); ok('View as records nothing', !I.info.bad.nets.some(x => x.ip === '192.0.2.77'));
let r = await A.ipBan(env, 'Bad'); ok('ban works', r.ok && r.ips === 1 && r.devices === 1, r); ok("the owner's network is left out", r.ownSkipped === 1);
const q = async (s, ...a) => (await db.prepare(s).bind(...a).first()); ok('account closed', (await q("SELECT banned FROM users WHERE key='Bad'")).banned === 1); ok('only his offers go', (await q('SELECT COUNT(*) n, MAX(user) u FROM offers')).u === 'friend');
ok('blocked by account', (await go(A, { who: 'Bad', ip: CELL + '1', dv: dv.bad })).block?.status === 403); ok('blocked by device, signed out', !!(await go(A, { ip: '192.0.2.99', dv: dv.bad, path: '/' })).block); ok('blocked by network', !!(await go(A, { ip: HOME, path: '/' })).block);
ok('a page gets a page', /Access to Rax Academy/.test(await (await go(A, { ip: HOME, path: '/' })).block.text())); ok('terms still open', !(await go(A, { ip: HOME, path: '/terms' })).block);
ok('owner fine on a banned network', !(await go(A, { who: 'dennis', ip: HOME, dv: dv.den })).block); ok("owner's signed-out pages open", !(await go(A, { ip: DEN, path: '/' })).block); ok('View as on a banned member does not block the owner', !(await go(A, { t: vt, ip: DEN, dv: dv.den })).block);
ok('others unaffected', !(await go(A, { who: 'other', ip: CELL, dv: dv.ot })).block);
await go(A, { who: 'friend', ip: HOME, dv: dv.fr }); ok('someone blocked only by network is not banned', (await q("SELECT banned FROM users WHERE key='friend'")).banned === 0 && !(await go(A, { who: 'friend', ip: CELL, dv: dv.fr })).block);
await go(A, { who: 'alt', ip: '192.0.2.150', dv: dv.bad }); ok('another account on his device is banned', (await q("SELECT banned FROM users WHERE key='alt'")).banned === 1);
I = await A.banInfo(env, ['Bad', 'alt']); ok('and shown as his', I.banned.alt.root === 'bad', I.banned);
await go(B, { ip: HOME, path: '/' });   // the second process now holds a copy with the ban in it
r = await A.ipUnban(env, 'Bad'); ok('undo clears both accounts', r.ok && r.accounts.length === 2 && r.ips >= 1, r); ok('accounts open again', (await q("SELECT SUM(banned) s FROM users WHERE key IN ('Bad','alt')")).s === 0);
await go(B, { ip: HOME, dv: dv.bad, who: 'Bad', path: '/' }); const s = JSON.parse(await kv.get('siteban_v1')); ok("an old copy can't bring the ban back", !s.users.bad && !Object.keys(s.ips).includes(HOME) && !s.devices[dv.bad], s);
ok('monk stays banned', !!s.users.monk && !!(await go(A, { who: 'Monk', ip: '192.0.2.180' })).block); r = await A.ipUnban(env, 'Monk'); ok('monk can be undone too', r.ok); const C = await fresh('c'); ok('and is not banned again by itself', !(await go(C, { who: 'Monk', ip: '192.0.2.181' })).block);
ok("the server's own calls are never a network", A.ipKey('127.0.0.1') === '' && A.ipKey('::ffff:127.0.0.1') === '' && A.ipKey('::1') === ''); ok('IPv6 is kept as the network', A.ipKey('2001:DB8:0:12:1:2:3:4') === '2001:db8:0:12::/64');
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
