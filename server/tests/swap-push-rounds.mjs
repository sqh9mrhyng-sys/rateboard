/* Swap notifications across several swap rounds in one day (Dennis, 2026-12-21: survey bug "swap notifications only
   come for the first swap of the day").

   Run from the repo root:   node server/tests/swap-push-rounds.mjs

   One member (@tm) has a swap at 11am, 12pm and 1pm ET on the same swap day, alongside a busy site (FILLER other swaps
   each hour, members swapping hour after hour like the real thing). The clock is faked and the minute run (runDms) is
   called every few minutes from 11:25 to 1:30. The web push itself is stubbed: fetch() to the member's push endpoint
   is caught and counted - nothing leaves the machine. Each round should give @tm a "buy your packs" (warn) and a
   "swap time" (contact) notification.

   It runs twice: with the old read of the swaps (oldest first, LIMIT 800 - the bug) and with dueSwapRows (the fix). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { D1, KV } from '../shims.mjs';

const FILLER = Number(process.env.FILLER || 450);   // other swaps per hour
const H = [Date.UTC(2026, 11, 22, 16), Date.UTC(2026, 11, 22, 17), Date.UTC(2026, 11, 22, 18)];   // 11am, 12pm, 1pm ET

// Fake clock: Date.now() and new Date() follow T.
let T = H[0] - 3 * 3600000;
const RealDate = Date;
class FakeDate extends RealDate { constructor(...a) { super(...(a.length ? a : [T])); } static now() { return T; } }
globalThis.Date = FakeDate;

// Web push stubbed: count what reaches each endpoint.
const got = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => {
  if (String(u).startsWith('https://push.test/')) { got.push({ at: T, who: String(u).split('/').pop(), urgent: o && o.headers && o.headers.Urgency }); return new Response(null, { status: 201 }); }
  throw new Error('no network in this test: ' + u);
};

const { dueSwapRows, runDmsForTest } = await import('../../functions/api/swaps.js');

const OLD_READ = async (db, now) => ((await db.prepare(`SELECT * FROM swap_matches WHERE status IN ('pending','warned','cancelling') AND createdAt > ? AND (status='cancelling' OR (dueAt <= ? AND dueAt > ?)) ORDER BY COALESCE(dueAt, createdAt), id LIMIT 800`)
  .bind(now - 2 * 86400000, now + 45 * 60000, now - 3 * 3600000).all()).results) || [];

async function run(label, readRows) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swpush-'));
  const env = { RATEBOARD_DB: new D1(path.join(dir, 'rateboard.db')), RATEBOARD_KV: new KV(path.join(dir, 'kv.db')), RS_SWAP_TOKEN: 'test-token-not-real-0123456789abcdef' };
  const db = env.RATEBOARD_DB;
  T = H[0] - 3 * 3600000; got.length = 0;
  db.raw.exec(`CREATE TABLE swap_users (key TEXT PRIMARY KEY, rsUser TEXT, hashId TEXT, wants TEXT, keep TEXT, slots TEXT, passes TEXT, scannedAt INTEGER, updatedAt INTEGER, active INTEGER DEFAULT 1, comment TEXT);
    CREATE TABLE swap_matches (id INTEGER PRIMARY KEY AUTOINCREMENT, a TEXT, b TEXT, aGets TEXT, bGets TEXT, slot INTEGER, createdAt INTEGER, sentAt INTEGER, status TEXT, note TEXT,
      warnA INTEGER, warnB INTEGER, doneA INTEGER, doneB INTEGER, followA INTEGER, followB INTEGER, dueAt INTEGER, mDoneAt INTEGER, mDoneBy TEXT, mDoneA INTEGER, mDoneB INTEGER, refundA INTEGER, refundB INTEGER);`);
  const pass = (k, i) => ({ key: k, name: 'Player ' + i, kind: 'player' });
  const addUser = db.raw.prepare('INSERT INTO swap_users (key, rsUser, passes, wants, keep, comment) VALUES (?, ?, ?, ?, ?, ?)');
  const addMatch = db.raw.prepare("INSERT INTO swap_matches (a, b, aGets, bGets, slot, createdAt, status, dueAt) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)");
  db.raw.transaction(() => {
    for (let i = 0; i < FILLER * 2; i++) addUser.run('f' + i, 'f' + i, JSON.stringify([pass(`nba:2026:${i}`, i)]), '[]', '[]', null);
    addUser.run('tm', 'tm', JSON.stringify([1, 2, 3].map(i => pass(`nfl:2026:${100 + i}`, i))), '[]', '[]', null);
    addUser.run('tp', 'tp', JSON.stringify([1, 2, 3].map(i => pass(`nfl:2026:${200 + i}`, i))), '[]', '[]', null);
    H.forEach((due, r) => {
      // Filler swaps first (lower ids), then @tm's - where the member is in the list is luck of the draw on the real site.
      for (let i = 0; i < FILLER; i++) addMatch.run('f' + (2 * i), 'f' + (2 * i + 1), `nba:2026:${2 * i + 1}`, `nba:2026:${2 * i}`, new RealDate(due).getUTCHours(), H[0] - 3 * 3600000, due);
      addMatch.run('tm', 'tp', `nfl:2026:${201 + r}`, `nfl:2026:${101 + r}`, new RealDate(due).getUTCHours(), H[0] - 3 * 3600000, due);
    });
  })();
  // @tm's phone: a real-shaped push subscription (keys made here) pointed at the stub.
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  const b64u = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  db.raw.exec('CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT, key TEXT, p256dh TEXT, auth TEXT, at INTEGER, ua TEXT, fails INTEGER DEFAULT 0, PRIMARY KEY (endpoint, key))');
  db.raw.prepare('INSERT INTO push_subs (endpoint, key, p256dh, auth, at) VALUES (?, ?, ?, ?, ?)').run('https://push.test/tm', 'tm', b64u(ecdh.getPublicKey()), b64u(crypto.randomBytes(16)), T);

  // Every 5 minutes from 11:25 to 1:30 ET (the real run is every minute; 5 keeps the test quick and still lands in each window).
  for (T = H[0] - 35 * 60000; T <= H[2] + 30 * 60000; T += 5 * 60000) {
    const rows = await readRows(db, T);
    if (rows.length) await runDmsForTest(env, db, rows);
  }
  const et = ms => new RealDate(ms).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
  const rounds = H.map(due => ({ round: et(due), warn: got.filter(g => g.at >= due - 30 * 60000 && g.at < due).map(g => et(g.at)), contact: got.filter(g => g.at >= due && g.at < due + 30 * 60000).map(g => et(g.at)) }));
  console.log(`\n${label}  (${FILLER} other swaps an hour)`);
  for (const r of rounds) console.log(`  ${r.round} round: buy-packs notification ${r.warn.length ? 'at ' + r.warn.join(', ') : 'NONE'} | swap-time notification ${r.contact.length ? 'at ' + r.contact.join(', ') : 'NONE'}`);
  fs.rmSync(dir, { recursive: true, force: true });
  return rounds.every(r => r.warn.length === 1 && r.contact.length === 1);
}

const before = await run('OLD read (oldest first, LIMIT 800)', OLD_READ);
const after = await run('NEW read (dueSwapRows)', dueSwapRows);
globalThis.fetch = realFetch; globalThis.Date = RealDate;
console.log(`\nold read: ${before ? 'every round notified' : 'rounds missed'}   new read: ${after ? 'PASS - one buy-packs and one swap-time notification each round' : 'FAIL'}`);
process.exit(after ? 0 : 1);
