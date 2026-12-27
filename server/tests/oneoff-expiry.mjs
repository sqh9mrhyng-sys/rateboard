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
const add = (st, note, due, w) => Number(db.raw.prepare('INSERT INTO swap_matches (a,b,aGets,bGets,slot,createdAt,status,note,dueAt,warnA,warnB) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run('x', 'y', 'nfl:2025:1', 'nfl:2025:2', 1, due - h, st, note, due, w || null, w || null).lastInsertRowid);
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
/* The rule itself: no "already done" marker with a date or version in its name may expire. */
const bad = []; for (const f of fs.readdirSync('functions/api').filter(x => x.endsWith('.js'))) { const s = fs.readFileSync('functions/api/' + f, 'utf8'); for (const m of s.matchAll(/KV\.put\('([a-z0-9_]+_1[012][0-9]{2}[a-z]?)',[^;]{0,120}expirationTtl/g)) if (new RegExp(`!\\(await env0?\\.RATEBOARD_KV\\.get\\('${m[1]}'\\)\\)`).test(s)) bad.push(f + ':' + m[1]); }
console.log('markers that still expire:', bad.join(', ') || 'none'); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
