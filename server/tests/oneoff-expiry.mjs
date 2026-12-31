/* One-time steps never run twice, and today's repair (2026-12-26). Run from the repo root: node server/tests/oneoff-expiry.mjs */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { D1, KV, caches } from '../shims.mjs';
globalThis.caches = globalThis.caches || caches;
let T = Date.UTC(2026, 11, 27, 0, 24); const RD = Date;   // 3:24pm AK, held since 2:50
globalThis.Date = class extends RD { constructor(...a) { super(...(a.length ? a : [T])); } static now() { return T; } };
let posts = []; globalThis.fetch = async (u, o) => { if (o && o.method === 'POST') posts.push(String(u)); return new Response('{}', { status: 503 }); };
const S = await import('../../functions/api/swaps.js');
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; if (!c) console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x)); };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'once-')), db = new D1(dir + '/a.db'), kv = new KV(dir + '/k.db'), env = { RATEBOARD_DB: db, RATEBOARD_KV: kv, RS_SWAP_TOKEN: 'test-token-not-real-0123456789abcdef' };
db.raw.exec(`CREATE TABLE swap_users (key TEXT PRIMARY KEY, rsUser TEXT, hashId TEXT, wants TEXT, keep TEXT, slots TEXT, passes TEXT, scannedAt INTEGER, updatedAt INTEGER, active INTEGER DEFAULT 1);
  CREATE TABLE swap_matches (id INTEGER PRIMARY KEY AUTOINCREMENT, a TEXT, b TEXT, aGets TEXT, bGets TEXT, slot INTEGER, createdAt INTEGER, sentAt INTEGER, status TEXT, note TEXT);`);
await S.lateSwaps(env, db, 'nobody').catch(() => {}); await S.swapTick({ ...env, RS_SWAP_TOKEN: env.RS_SWAP_TOKEN }).catch(e => console.log('first tick', e.message)); await kv.delete('oneoff_undo_1226');
const hand = 'called off: swaps are down while an issue is fixed', old = 'called off: the swap bot was down - not sent late', h = 3600000;
const add = (st, note, due, w) => Number(db.raw.prepare('INSERT INTO swap_matches (a,b,aGets,bGets,slot,createdAt,status,note,dueAt,warnA,warnB) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run('x', 'y', 'nfl:2025:1' + (add.n = (add.n || 0) + 1), 'nfl:2025:2' + add.n, 1, due - h, st, note, due, w || null, w || null).lastInsertRowid);
const add1 = (st, note, due, w) => Number(db.raw.prepare('INSERT INTO swap_160 (buyer,seller,pass,createdAt,status,note,dueAt,warnS,warnB) VALUES (?,?,?,?,?,?,?,?,?)').run('x', 'y', 'nfl:2025:1', due - h, st, note, due, w || null, w || null).lastInsertRowid);
const st = id => db.raw.prepare('SELECT status, note FROM swap_matches WHERE id=?').get(id), s1 = id => db.raw.prepare('SELECT status, note FROM swap_160 WHERE id=?').get(id);
const far = T + 5 * h, A = add('cancelled', hand, far), B = add('cancelled', hand, T + 6 * 60000, T - 24 * 60000), C = add('cancelled', hand, T - 24 * 60000, T - 54 * 60000), D = add('cancelled', 'called off by @x', far), N = add('cancelled', hand, Date.UTC(2026, 10, 28, 5), 1), F = add('cancelled', old, Date.UTC(2026, 11, 5), 1), G = add('cancelled', old, Date.UTC(2026, 11, 5)), O = add('cancelled', old, Date.UTC(2026, 10, 19, 15), 1), X = add1('cancelled', hand, far), Y = add1('cancelled', old, Date.UTC(2026, 11, 5), 1);
await kv.put('swaps_hold', JSON.stringify({ at: T - 34 * 60000, manual: true, off: 3 })); await kv.put('swaps_down', JSON.stringify({ msg: 'Feature is down' }));
await S.swapTick(env).catch(e => console.log('tick', e.message));
ok('hold off', !(await kv.get('swaps_hold'))); ok('notice off', !(await kv.get('swaps_down')));
ok('ahead goes back on', st(A).status === 'pending' && !st(A).note, st(A)); ok('told already, still ahead', ['warned', 'sending', 'sent'].includes(st(B).status), st(B)); ok('already past stays off', st(C).status === 'cancelled'); ok('called off by a member stays off', st(D).status === 'cancelled'); ok('November hold stays off', st(N).status === 'cancelled');
ok('finished swap counts again', st(F).status === 'sent', st(F)); ok('never messaged stays off', st(G).status === 'cancelled'); ok('bot-down hours stay off', st(O).status === 'cancelled'); ok('160 ahead back', s1(X).status === 'pending', s1(X)); ok('160 counts again', s1(Y).status === 'sent', s1(Y));
const out = JSON.parse(await kv.get('oneoff_undo_1226')); ok('sums', out.back === 2 && out.back160 === 1 && out.counted === 1 && out.counted160 === 1, out);
// Two more months of ticks: nothing shuts down, clears or comes back by itself.
for (const d of [1, 3, 8, 31, 62]) { T = Date.UTC(2026, 11, 27, 0, 40) + d * 86400000; const Z = add('pending', null, T + 5 * h), Z1 = add1('pending', null, T + 5 * h), P = add('warned', null, T - 30 * h, 1); posts = []; await S.swapTick(env).catch(() => {}); ok('day ' + d + ' no hold', !(await kv.get('swaps_hold')) && !(await kv.get('swaps_down'))); ok('day ' + d + ' swaps kept', st(Z).status === 'pending' && s1(Z1).status === 'pending' && st(P).status === 'warned', [st(Z), s1(Z1), st(P)]); }
ok('a real hold still holds', await (async () => { await kv.put('swaps_hold', JSON.stringify({ at: T, manual: true })); const Z = add('pending', null, T + 5 * h); await S.swapTick(env); return st(Z).status === 'cancelled' && !!(await kv.get('swaps_hold')); })());
/* The sorry note: each person once, only in its window, only those swaps, never again. */
{ const crypto = await import('node:crypto'), b64u = b => Buffer.from(b).toString('base64url'), ec = crypto.createECDH('prime256v1'); ec.generateKeys(); await kv.delete('swaps_hold'); await kv.delete('swap_sorry_1226');
  await (await import('../../lib/webpush.js')).pushTo(env, db, 'nobody', { title: 't', body: 'b', tag: 'swap-x' }); db.raw.exec('CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT, key TEXT, p256dh TEXT, auth TEXT, at INTEGER, ua TEXT, fails INTEGER DEFAULT 0, PRIMARY KEY (endpoint, key))');
  const DUE = Date.UTC(2026, 11, 27), row = (a, b, due, note) => db.raw.prepare("INSERT INTO swap_matches (a,b,aGets,bGets,slot,createdAt,status,note,dueAt) VALUES (?,?,'nfl:2025:1','nfl:2025:2',1,?,'cancelled',?,?)").run(a, b, due - h, note, due);
  db.raw.exec('DELETE FROM swap_matches');
  row('p1', 'p2', DUE, hand); row('p2', 'p3', DUE, hand); row('p4', 'p5', DUE, 'called off by @p4'); row('p6', 'p7', DUE - h, hand);
  for (const k of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']) db.raw.prepare('INSERT INTO push_subs (endpoint,key,p256dh,auth,at) VALUES (?,?,?,?,?)').run('https://push.test/' + k, k, b64u(ec.getPublicKey()), b64u(crypto.randomBytes(16)), T);
  const f0 = globalThis.fetch; let got = []; globalThis.fetch = async (u, o) => { if (String(u).startsWith('https://push.test/')) { got.push(String(u).split('/').pop()); return new Response(null, { status: 201 }); } return f0(u, o); };
  T = Date.UTC(2026, 11, 27, 1, 35); await S.swapTick(env).catch(() => {}); ok('not before :41', !got.length, got);
  T = Date.UTC(2026, 11, 27, 1, 42); await S.swapTick(env).catch(() => {}); ok('each of the three once', got.sort().join() === 'p1,p2,p3', got); ok('counted', JSON.parse(await kv.get('swap_sorry_1226')).people === 3);
  got = []; for (const t of [Date.UTC(2026, 11, 27, 1, 43), Date.UTC(2026, 11, 27, 2, 42), Date.UTC(2027, 1, 27, 2, 42)]) { T = t; await S.swapTick(env).catch(() => {}); } ok('never again', !got.filter(k => /^p[1-7]$/.test(k)).length, got);
  await kv.delete('swap_sorry_1226'); T = Date.UTC(2026, 11, 27, 5, 42); got = []; await S.swapTick(env).catch(() => {}); ok('not late at night', !got.length, got); globalThis.fetch = f0; }
/* The rule itself: no "already done" marker with a date or version in its name may expire. */
const bad = []; for (const f of fs.readdirSync('functions/api').filter(x => x.endsWith('.js'))) { const s = fs.readFileSync('functions/api/' + f, 'utf8'); for (const m of s.matchAll(/KV\.put\('([a-z0-9_]+_1[012][0-9]{2}[a-z]?)',[^;]{0,120}expirationTtl/g)) if (new RegExp(`!\\(await env0?\\.RATEBOARD_KV\\.get\\('${m[1]}'\\)\\)`).test(s)) bad.push(f + ':' + m[1]); }
console.log('markers that still expire:', bad.join(', ') || 'none'); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
