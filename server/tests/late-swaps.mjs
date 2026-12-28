/* Late swaps, 160s only for buyers, live demand and the Wrapped sums (Dennis, 2026-12-25).
   Run from the repo root: node server/tests/late-swaps.mjs   (nothing leaves the machine: web push is stubbed) */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { D1, KV, caches } from '../shims.mjs';
globalThis.caches = globalThis.caches || caches;
const DUE = Date.UTC(2026, 11, 26, 20);   // 3pm ET
let T = DUE - 17 * 60000; const RD = Date;   // 2:43pm
globalThis.Date = class extends RD { constructor(...a) { super(...(a.length ? a : [T])); } static now() { return T; } };
let got = [];
globalThis.fetch = async (u, o) => { if (String(u).startsWith('https://push.test/')) { got.push(String(u).split('/').pop()); return new Response(null, { status: 201 }); } return new Response('{}', { status: 503 }); };
const S = await import('../../functions/api/swaps.js'), G = await import('../../lib/gifts.js');
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; if (!c) console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x)); };
const b64u = b => Buffer.from(b).toString('base64url'), ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
const P = n => `nfl:2025:${n}`, DAY = '2026-12-26', H = new RD(DUE).getUTCHours();
let SCHEMA = null;   // the columns are only added once a process, so later sites copy the first one's tables
async function site(users) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'late-')), db = new D1(dir + '/a.db'), env = { RATEBOARD_DB: db, RATEBOARD_KV: new KV(dir + '/k.db'), RS_SWAP_TOKEN: 'test-token-not-real-0123456789abcdef' };
  if (SCHEMA) for (const q of SCHEMA) db.raw.exec(q); else db.raw.exec(`CREATE TABLE swap_users (key TEXT PRIMARY KEY, rsUser TEXT, hashId TEXT, wants TEXT, keep TEXT, slots TEXT, passes TEXT, scannedAt INTEGER, updatedAt INTEGER, active INTEGER DEFAULT 1);
    CREATE TABLE swap_matches (id INTEGER PRIMARY KEY AUTOINCREMENT, a TEXT, b TEXT, aGets TEXT, bGets TEXT, slot INTEGER, createdAt INTEGER, sentAt INTEGER, status TEXT, note TEXT);
    CREATE TABLE swap_runs (hour TEXT PRIMARY KEY, at INTEGER); CREATE TABLE push_subs (endpoint TEXT, key TEXT, p256dh TEXT, auth TEXT, at INTEGER, ua TEXT, fails INTEGER DEFAULT 0, PRIMARY KEY (endpoint, key))`);
  db.raw.prepare('INSERT INTO swap_runs VALUES (?, ?)').run(new RD(T).toISOString().slice(0, 13) + ':done', T);
  if (!SCHEMA) { await S.lateSwaps(env, db, 'nobody'); await S.swapDemand(env, db, T); SCHEMA = db.raw.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(x => x.sql); await env.RATEBOARD_KV.delete('swap_demand_v1'); }
  got = [];
  for (const [k, u] of Object.entries(users)) {
    const owns = u.owns || [];
    db.raw.prepare(`INSERT INTO swap_users (key, rsUser, wants, keep, slots, passes, scannedAt, active, confirmDay, lateOn, b160, s160, only160, buyOnly, sell160m, sell160h, blist, untouch) VALUES (${Array(18).fill('?').join(',')})`.replace(', untouch', '').replace(/,\?\)$/, ')'))
      .run(k, k, JSON.stringify((u.wants || []).map(P)), JSON.stringify((u.keep || []).map(P)), JSON.stringify(u.slots || [H]), JSON.stringify(owns.map(n => ({ key: P(n), sport: 'nfl', season: 2025, id: n, name: 'P' + n, kind: 'player', rating: 50 }))), T, 1, u.conf === false ? null : DAY, u.late === false ? 0 : 1, u.b160 ? 1 : 0, u.s160 ? 1 : 0, u.only160 ? 1 : 0, u.buyOnly ? 1 : 0, u.s160 ? (u.m || 'swaps') : null, u.sh ? JSON.stringify(u.sh) : null, JSON.stringify(u.bl || []));
    db.raw.prepare('INSERT INTO push_subs (endpoint, key, p256dh, auth, at) VALUES (?,?,?,?,?)').run('https://push.test/' + k, k, b64u(ecdh.getPublicKey()), b64u(crypto.randomBytes(16)), T);
  }
  return { db, env, sw: () => db.raw.prepare('SELECT * FROM swap_matches').all(), s1: () => db.raw.prepare('SELECT * FROM swap_160').all() };
}
const me = { wants: [1], owns: [1, 2] }, other = { wants: [2], owns: [1, 2, 3] };

let s = await site({ me, other }), r = await S.lateSwaps(s.env, s.db, 'me'), m = s.sw();
ok('both opted in: matched on the spot for 3pm', r.n === 1 && m.length === 1 && Number(m[0].dueAt) === DUE, r);
ok('marked late and already told', m[0].late === 1 && m[0].status === 'warned' && m[0].warnA && m[0].warnB && !m[0].doneA);
ok('only the other side is notified', got.join() === 'other', got); ok('member gets a link to the hour', /^\/hour\?u=me&d=/.test(r.url || ''));
r = await S.lateSwaps(s.env, s.db, 'me'); ok('asking again makes no repeat', r.why === 'none' && s.sw().length === 1, r);
{ got = []; T = DUE - 10 * 60000; await S.runDmsForTest(s.env, s.db, await S.dueSwapRows(s.db, T)); ok('no second "buy your packs" notification', got.length === 0, got);
  T = DUE + 60000; await S.runDmsForTest(s.env, s.db, await S.dueSwapRows(s.db, T)); ok('swap-time notification at the hour for both', got.sort().join() === 'me,other', got); T = DUE - 17 * 60000; }
for (const [n, u] of [['other side has not opted in', { me, other: { ...other, late: false } }], ['other side did not pick 3pm', { me, other: { ...other, slots: [H + 1] } }], ['other side has not confirmed', { me, other: { ...other, conf: false } }],
  ['blacklisted', { me, other: { ...other, bl: ['me'] } }], ['they keep that pass', { me, other: { ...other, keep: [1] } }], ['member has not opted in', { me: { ...me, late: false }, other }], ['member has not picked 3pm', { me: { ...me, slots: [H + 2] }, other }]]) {
  s = await site(u); r = await S.lateSwaps(s.env, s.db, 'me'); ok('no match when: ' + n, r.n === 0 && !s.sw().length && !got.length, r); }
s = await site({ me: { ...me, wants: [9], owns: [9] }, a: { wants: [2], owns: [1, 2, 3] }, b: { wants: [1], owns: [1, 2] } }); r = await S.lateSwaps(s.env, s.db, 'me');
ok('never matches two other members with each other', !s.sw().length, s.sw());
// Limits: 5 late adds a person, and the day's own rules.
const many = Object.fromEntries(Array.from({ length: 9 }, (_, i) => ['o' + i, { wants: [20 + i], owns: [1, 20 + i] }]));
s = await site({ me: { wants: [1], owns: [1, ...Array.from({ length: 9 }, (_, i) => 20 + i)] }, ...many }); r = await S.lateSwaps(s.env, s.db, 'me'); ok('at most 5 late adds an hour', r.n === 5 && s.sw().length === 5, r);
s = await site({ me, other }); s.db.raw.prepare(`INSERT INTO swap_matches (a,b,aGets,bGets,slot,createdAt,status,dueAt) VALUES ('other','x',?,?,?,?,'warned',?)`).run(P(7), P(1), H, T, DUE);
r = await S.lateSwaps(s.env, s.db, 'me'); ok('a pass already given today is not given twice', r.n === 0, r);
// 160s, both ways round.
s = await site({ me: { wants: [1], owns: [1], b160: 1 }, seller: { owns: [1], s160: 1, only160: 1, m: 'one', sh: [H], slots: [] } }); r = await S.lateSwaps(s.env, s.db, 'me');
ok('late 160 bought', r.buy160 === 1 && s.s1()[0].late === 1 && s.s1()[0].warnS && got.join() === 'seller', r);
s = await site({ me: { owns: [1], s160: 1, only160: 1, m: 'multi', sh: [H], slots: [] }, buyer: { wants: [1], owns: [1], b160: 1 } }); r = await S.lateSwaps(s.env, s.db, 'me'); ok('late 160 sold', r.sell160 === 1 && got.join() === 'buyer', r);
// Only buying 160s.
s = await site({ me: { ...me, buyOnly: 1 }, other: { ...other, s160: 1 } }); r = await S.lateSwaps(s.env, s.db, 'me'); ok('160s only: gets the 160, never a swap', r.n === 0 && r.buy160 === 1 && !s.sw().length, r);
s = await site({ me, other: { ...other, buyOnly: 1 } }); r = await S.lateSwaps(s.env, s.db, 'me'); ok('nobody else is put in a swap with a 160s-only buyer', r.n === 0 && r.buy160 === 0, r);
// The window.
const at = async (t, done) => { T = t; const x = await site({ me, other }); if (!done) x.db.raw.exec('DELETE FROM swap_runs'); const q = await S.lateSwaps(x.env, x.db, 'me'); return q; };
ok('2:10 is before the lock: the normal run handles it', (await at(DUE - 50 * 60000, true)).why === 'early'); ok('2:22, main run not done yet: waits', (await at(DUE - 38 * 60000, false)).why === 'matching');
{ T = DUE - 38 * 60000; const x = await site({ me, other }); got.length = 0; const q = await S.lateSwaps(x.env, x.db, 'me'), l = x.sw()[0];
  ok('2:22: no message on its own, the 2:30 heads-up is still to come for both', q.n === 1 && q.early && !got.length && l.late === 1 && !l.warnA && !l.warnB, [q, got, l]);
  T = DUE - 29 * 60000; const y = await site({ me, other }); got.length = 0; await S.lateSwaps(y.env, y.db, 'me'); ok('2:31: told right away, no heads-up on top', got.join() === 'other' && !!y.sw()[0].warnA, got); }
ok('2:22, main run done: open', (await at(DUE - 38 * 60000, true)).n === 1); ok('2:54: still open', (await at(DUE - 6 * 60000, true)).n === 1); ok('2:57: too late to buy packs', (await at(DUE - 3 * 60000, true)).why === 'closed');
{ T = Date.UTC(2026, 11, 26, 11, 45); ok('the packs-reset hour (7am ET) has none', (await S.lateWindow((await site({})).db, T)).open === false); T = DUE - 17 * 60000; }
s = await site({ me, other }); await s.env.RATEBOARD_KV.put('swaps_hold', '1'); ok('nothing while swaps are on hold', (await S.lateSwaps(s.env, s.db, 'me')).why === 'down');
// Demand: counts only.
s = await site({ me, other: { ...other, s160: 1, late: false }, b: { wants: [2], owns: [2], buyOnly: 1 }, off: { ...me, conf: false } }); const d = await S.swapDemand(s.env, s.db, T), h = d.hours[0];
ok('demand counts', h.due === DUE && h.swap === 2 && h.buy === 1 && h.sell === 1 && h.late === 2, h); ok('demand has no usernames', !/"(me|other|off)"/.test(JSON.stringify(d)));
// Wrapped: only current-season passes, since only their running total is this season's.
const w = G.wrapUp([{ name: 'A', sport: 'nfl', season: 2026, earned: 300, rating: 400, kind: 'player' }, { name: 'B', sport: 'golf', season: 2026, earned: 100.4, rating: 3500, kind: 'player' }, { name: 'Old', sport: 'nfl', season: 2025, earned: 9000, rating: 50 },
  { name: 'NBA last year', sport: 'nba', season: 2026, earned: 5000 }, { name: 'U', sport: 'ufc', season: 2023, earned: 700 }, { name: 'T', sport: 'mlb', season: 2026, earned: 0, kind: 'team' }]);
ok('wrapped: this season only', w.total === 400 && w.passes === 3 && w.held === 6 && w.sports.map(x => x.sport).join() === 'NFL,Golf' && w.sports[0].share === 75 && w.sports[0].best.name === 'A' && w.top.length === 2, w);
ok('wrapped: nothing this season', G.wrapUp([{ name: 'Old', sport: 'nfl', season: 2024, earned: 5 }]).total === 0);
const dd = G.daysUp(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-05', '2026-12-05'], '2026-11-11', '2026-12-25'); ok('days and longest run, across a month end', dd.n === 4 && dd.streak === 3, dd);
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
