/* A pack goes out once a swap day, whatever runs at the same time (2026-12-30, two members given the same card twice).
   Run from the repo root: node server/tests/give-once.mjs   (nothing leaves the machine) */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { D1, KV, caches } from '../shims.mjs';
globalThis.caches = globalThis.caches || caches;
const RD = Date, DUE = Date.UTC(2026, 11, 30, 15);   // 10am ET, Dec 30
let T = DUE - 40 * 60000;                            // 9:20am ET, when the hour's run starts
globalThis.Date = class extends RD { constructor(...a) { super(...(a.length ? a : [T])); } static now() { return T; } };
globalThis.fetch = async () => new Response('{}', { status: 503 });
const S = await import('../../functions/api/swaps.js');
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; if (!c) console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x)); };
const P = n => `nhl:2026:${n}`, H = h => (new RD(DUE).getUTCHours() + h) % 24, HOUR = 3600000, DAY = '2026-12-30';
let SCHEMA = null;   // the columns are only added once a process, so later sites copy the first one's tables
async function site(users = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'give-')), mk = () => new D1(dir + '/a.db'), db = mk(), env = { RATEBOARD_DB: db, RATEBOARD_KV: new KV(dir + '/k.db'), RS_SWAP_TOKEN: 'test-token-not-real-0123456789abcdef' };
  if (SCHEMA) for (const q of SCHEMA) db.raw.exec(q); else db.raw.exec(`CREATE TABLE swap_users (key TEXT PRIMARY KEY, rsUser TEXT, hashId TEXT, wants TEXT, keep TEXT, slots TEXT, passes TEXT, scannedAt INTEGER, updatedAt INTEGER, active INTEGER DEFAULT 1);
    CREATE TABLE swap_matches (id INTEGER PRIMARY KEY AUTOINCREMENT, a TEXT, b TEXT, aGets TEXT, bGets TEXT, slot INTEGER, createdAt INTEGER, sentAt INTEGER, status TEXT, note TEXT);
    CREATE TABLE push_subs (endpoint TEXT, key TEXT, p256dh TEXT, auth TEXT, at INTEGER, ua TEXT, fails INTEGER DEFAULT 0, PRIMARY KEY (endpoint, key))`);
  if (!SCHEMA) { await S.prepForTest(db); await S.matchForTest(db, env); SCHEMA = db.raw.prepare("SELECT sql FROM sqlite_master WHERE type IN ('table','index') AND sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY type DESC").all().map(x => x.sql); }
  for (const [k, u] of Object.entries(users)) { db.raw.prepare(`INSERT INTO swap_users (key, rsUser, wants, keep, slots, passes, scannedAt, active, confirmDay, s160, b160) VALUES (?,?,?,?,?,?,?,1,?,?,?)`)
      .run(k, k, JSON.stringify(u.wants.map(P)), '[]', JSON.stringify(u.slots || [H(0), H(1)]), JSON.stringify(u.owns.map(n => ({ key: P(n), sport: 'nhl', season: 2026, id: n, name: 'P' + n, kind: 'player', rating: 50 }))), T, DAY, u.s160 || 0, u.b160 || 0);
    db.raw.prepare('INSERT INTO push_subs (endpoint, key, p256dh, auth, at) VALUES (?,?,?,?,?)').run('https://push.test/' + k, k, 'x', 'y', T); }
  const add = (a, b, ag, bg, due, o = {}) => db.raw.prepare('INSERT INTO swap_matches (a,b,aGets,bGets,slot,createdAt,status,dueAt,warnA,warnB,note) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(a, b, P(ag), P(bg), new RD(due).getUTCHours(), o.at || T, o.status || 'pending', due, o.warnA || null, o.warnB || null, o.note || null);
  const add160 = (buyer, seller, p, due, o = {}) => db.raw.prepare('INSERT INTO swap_160 (buyer,seller,pass,slot,dueAt,createdAt,status,warnS) VALUES (?,?,?,?,?,?,?,?)').run(buyer, seller, P(p), new RD(due).getUTCHours(), due, T, o.status || 'pending', o.warnS || null);
  return { db, env, mk, add, add160, sw: () => db.raw.prepare('SELECT * FROM swap_matches ORDER BY id').all(), s1: () => db.raw.prepare('SELECT * FROM swap_160 ORDER BY id').all() };
}
const twice = s => { const n = new Map(); for (const m of s.sw()) if (m.status !== 'cancelled') for (const g of [m.b + m.aGets, m.a + m.bGets]) n.set(g, (n.get(g) || 0) + 1); for (const r of s.s1()) if (r.status !== 'cancelled') n.set(r.seller + r.pass, (n.get(r.seller + r.pass) || 0) + 1); return [...n].filter(x => x[1] > 1); };

/* ---- the lock ---- */
{ const s = await site(), other = s.mk(), A = await S.matchLock(s.db); ok('first run gets the lock', !!A);
  ok('a second run is turned away', (await S.matchLock(other)) === null);
  T += 50000; ok('the first renews it', await A.renew()); T += 50000; ok('still turned away 100 seconds in (it was open after 90)', (await S.matchLock(other)) === null);
  T += 70000; const B = await S.matchLock(other); ok('a run that stopped renewing loses it within a minute', !!B);
  ok('...and is told so', (await A.renew()) === false); await A.free(); ok('its ending does not open the new run\'s lock (it did)', (await S.matchLock(s.db)) === null);
  await B.free(); const C = await S.matchLock(s.db); ok('open again once that one ends', !!C); await C.free(); T = DUE - 40 * 60000; }

/* ---- two runs side by side: 'me' owns one pack of 1 that both x and y want ---- */
const U = { me: { wants: [2], owns: [1, 2] }, x: { wants: [1], owns: [1, 2], slots: [H(0)] }, y: { wants: [1], owns: [1, 2], slots: [H(1)] } };
{ const s = await site(U), m = await S.matchForTest(s.db, s.env); ok('one run: the pack goes out once', m.length === 1 && !twice(s).length, s.sw()); 
  await S.matchForTest(s.db, s.env); ok('the next hour\'s run leaves it alone', !twice(s).length && s.sw().length === 1); }
{ // Another run saves a swap with that pack while this one is pairing: this one must not save its own.
  const s = await site(U), o = s.mk(), p0 = s.db.prepare.bind(s.db); let hit = false;
  s.db.prepare = q => { if (!hit && /SELECT id|SELECT a, b, aGets, bGets, slot, createdAt, dueAt, status, note, warnA/.test(q) && /createdAt > \?/.test(q)) { hit = true; o.raw.prepare('INSERT INTO swap_matches (a,b,aGets,bGets,slot,createdAt,status,dueAt) VALUES (?,?,?,?,?,?,?,?)').run('z', 'me', P(1), P(9), H(1), T, 'pending', DUE + HOUR); } return p0(q); };
  const m = await S.matchForTest(s.db, s.env); ok('a swap saved by another run meanwhile is seen', hit); ok('the same pack is not given again to someone else', !twice(s).length && m.length === 0, s.sw()); }
{ // Same for a 160 sold meanwhile.
  const s = await site(U), o = s.mk(), p0 = s.db.prepare.bind(s.db); let hit = false;
  s.db.prepare = q => { if (!hit && /SELECT a, b, aGets, bGets, slot, createdAt, dueAt, status, note, warnA/.test(q)) { hit = true; o.raw.prepare('INSERT INTO swap_160 (buyer,seller,pass,slot,dueAt,createdAt,status) VALUES (?,?,?,?,?,?,?)').run('z', 'me', P(1), H(1), DUE + HOUR, T, 'pending'); } return p0(q); };
  await S.matchForTest(s.db, s.env); ok('a pack sold as a 160 meanwhile is not swapped too', hit && !twice(s).length, [s.sw(), s.s1()]); }
{ // The lock taken over mid-run: nothing is saved.
  const s = await site(U), o = s.mk(), p0 = s.db.prepare.bind(s.db); let hit = false;
  s.db.prepare = q => { if (!hit && /FROM swap_160 WHERE kind='niche'|step|bot_log/.test(q)) { hit = true; o.raw.prepare("UPDATE run_lock SET until=? WHERE k='match'").run(T + 999999); } return p0(q); };
  let err = ''; try { await S.matchForTest(s.db, s.env); } catch (e) { err = e.message; } ok('a run that lost the lock saves nothing', /took over/.test(err) && !s.sw().length, [err, s.sw()]); }

/* ---- the sweep ---- */
{ const s = await site(); s.add('x', 'me', 1, 2, DUE); s.add('y', 'me', 1, 3, DUE + HOUR); s.add('q', 'me', 4, 5, DUE + HOUR); const r = await S.giveSweep(s.db), m = s.sw();
  ok('later copy called off, earlier hour and other packs stay', r.swaps === 1 && m[0].status === 'pending' && m[1].status === 'cancelled' && m[2].status === 'pending', m); ok('note names nobody', m[1].note === 'called off: that pack is already going out today');
  ok('running it again changes nothing', (await S.giveSweep(s.db)).swaps === 0); }
{ const s = await site(); s.add('x', 'me', 1, 2, DUE - HOUR, { status: 'warned', warnA: 1, warnB: 1 }); s.add('y', 'me', 1, 3, DUE); ok('the member\'s report: given an hour ago, matched again', (await S.giveSweep(s.db)).swaps === 1 && s.sw()[1].status === 'cancelled'); }
{ const s = await site(); s.add('x', 'me', 1, 2, DUE, { status: 'cancelled', note: 'called off: @x didn\'t confirm today' }); s.add('y', 'me', 1, 3, DUE + HOUR); ok('called off before anyone was told: the pack is free', (await S.giveSweep(s.db)).swaps === 0); }
{ const s = await site(); s.add('x', 'me', 1, 2, DUE, { status: 'cancelled', warnB: 5 }); s.add('y', 'me', 1, 3, DUE + HOUR); ok('called off after they were told to buy: used up', (await S.giveSweep(s.db)).swaps === 1); }
{ const s = await site(); s.add('x', 'me', 1, 2, DUE, { status: 'warned', warnA: 1, warnB: 1 }); s.add('y', 'me', 1, 3, DUE + HOUR, { status: 'warned', warnA: 1, warnB: 1 }); const r = await S.giveSweep(s.db); ok('people already told keep their swap (counted only)', r.swaps === 0 && r.was.length === 1 && s.sw()[1].status === 'warned', r); }
{ const s = await site(); s.add('x', 'me', 1, 2, DUE + 24 * HOUR); s.add('y', 'me', 1, 3, DUE); ok('the next swap day is a new pack', (await S.giveSweep(s.db)).swaps === 0); }
{ const s = await site(); s.add('x', 'me', 1, 2, DUE + HOUR); s.add160('y', 'me', 1, DUE); const r = await S.giveSweep(s.db); ok('swap and 160 for one pack: the swap stays', r.s160 === 1 && r.swaps === 0 && s.s1()[0].status === 'cancelled', r); }
{ const s = await site(); s.add('me', 'x', 1, 2, DUE); s.add('me', 'y', 1, 3, DUE); ok('receiving the same player twice is fine', (await S.giveSweep(s.db)).swaps === 0); }
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
