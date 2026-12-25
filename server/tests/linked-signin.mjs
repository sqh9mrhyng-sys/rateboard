/* Signing in and resetting a password with a linked Real username (2026-12-24), on made-up accounts and a stand-in for Real.
   Run: node server/tests/linked-signin.mjs */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { D1, KV, caches } from '../shims.mjs'; globalThis.caches = caches;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-')), db = new D1(path.join(dir, 't.db')), kv = new KV(path.join(dir, 'k.db')), env = { RATEBOARD_DB: db, RATEBOARD_KV: kv, RS_AUTH_TOKEN: 'fake', RS_SWAP_TOKEN: 'fake', RS_BOT_TOKEN: 'fake' };
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; if (!c) console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x)); };
const bios = {}, asked = []; globalThis.fetch = async u => { const m = /web\.realapp\.com\/user\/([^/?]+)$/.exec(String(u)); if (!m) throw new Error('blocked ' + u); const k = decodeURIComponent(m[1]); asked.push(k); return k in bios ? Response.json({ user: { userName: k, additionalInfo: { bio: { nodes: [bios[k]] } } } }) : new Response('', { status: 404 }); };
await db.prepare('CREATE TABLE users (key TEXT PRIMARY KEY, name TEXT, hash TEXT, created INTEGER, banned INTEGER DEFAULT 0, rsName TEXT)').run(); await db.prepare('CREATE TABLE sessions (token TEXT PRIMARY KEY, key TEXT, created INTEGER, expires INTEGER)').run();
await db.prepare('CREATE TABLE offers (id TEXT PRIMARY KEY, user TEXT, sport TEXT, player TEXT, player_key TEXT, rate REAL, link TEXT, ts INTEGER, season TEXT, goal INTEGER, goal_name TEXT)').run();
const { passStore, passCheck } = await import('../../lib/auth.js'), K = await import('../../functions/api/kv.js'), S = await import('../../functions/api/swaps.js');
const add = async (k, pw, rs, banned = 0) => db.prepare('INSERT INTO users VALUES (?,?,?,1,?,?)').bind(k, k, pw ? await passStore('s:' + pw) : '', banned, rs || null).run();
await add('oldname', 'right', 'Szn_'); await add('plain', 'pp'); await add('taken', 'theirs'); await add('mover', 'mine', 'taken'); await add('gone', 'x', 'banme', 1);
const wu = p => { p && p.catch && p.catch(() => {}); }; let ip = 0;
const post = K.onRequestPost || K.onRequest, get = S.onRequestGet || S.onRequest;
const sign = async (u, pw) => { const r = await post({ request: new Request('https://x.test/api/kv', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '192.0.2.' + (++ip) }, body: JSON.stringify({ op: 'auth', key: u.toLowerCase(), name: u, hash: 's:' + pw }) }), env, waitUntil: wu }); return { s: r.status, ...(await r.json()) }; };
const rst = async (op, u) => { const r = await get({ request: new Request(`https://x.test/api/swaps?op=${op}&user=${u}`, { headers: { 'cf-connecting-ip': '192.0.2.200' } }), env, waitUntil: wu }); return { s: r.status, ...(await r.json()) }; };
const n = async () => (await db.prepare('SELECT COUNT(*) AS n FROM users').first()).n, before = await n(); let r;
r = await sign('szn_', 'right'); ok('the linked name signs in to his account', r.s === 200 && r.key === 'oldname' && r.name === 'Szn_' && !r.created, r);
ok('the session is his', (await db.prepare('SELECT key FROM sessions WHERE token=?').bind(r.token).first())?.key === 'oldname');
r = await sign('oldname', 'right'); ok('the old name still works', r.s === 200 && r.key === 'oldname', r); r = await sign('SZN_', 'wrong'); ok('a wrong password is refused', r.s === 401, r); ok('and makes no account', await n() === before);
r = await sign('plain', 'pp'); ok('everyone else as before', r.s === 200 && r.key === 'plain'); r = await sign('plain', 'no'); ok('and refused as before', r.s === 401);
r = await sign('taken', 'theirs'); ok("two accounts, one name: the account's own password", r.key === 'taken', r); r = await sign('taken', 'mine'); ok('two accounts, one name: the linked one', r.key === 'mover', r); r = await sign('taken', 'neither'); ok('two accounts, one name: neither', r.s === 401, r);
r = await sign('banme', 'x'); ok('a banned account stays shut under its linked name', r.s === 403, r); r = await sign('brandnew', 'abcd'); ok('new names still sign up', r.s === 200 && r.created && r.key === 'brandnew', r);
r = await rst('resetstart', 'szn_'); ok('reset finds him by the linked name', /^RB-/.test(r.code || '') && r.bio === 'szn_', r); const code = r.code;
bios.oldname = 'someone else now: ' + code; let c = await rst('resetcheck', 'szn_'); ok("another person holding his old name can't reset him", !c.reset, c); ok('only the linked bio is read', asked.every(x => x === 'szn_'), asked);
bios['szn_'] = 'hi ' + code; c = await rst('resetcheck', 'szn_'); ok('the code in his bio resets it', c.reset === true, c); ok('only his password is cleared', (await db.prepare("SELECT GROUP_CONCAT(key) AS k FROM users WHERE hash = ''").first()).k === 'oldname');
r = await sign('szn_', 'fresh'); ok('and the new password is saved on his account', r.s === 200 && r.key === 'oldname' && r.reset === true, r); r = await sign('szn_', 'fresh'); ok('and works', r.key === 'oldname');
r = await rst('resetstart', 'nobodyhere'); ok('an unknown name still says so', r.s === 404); r = await rst('resetstart', 'plain'); ok('an unlinked account resets with its own bio', r.bio === 'plain', r);
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
