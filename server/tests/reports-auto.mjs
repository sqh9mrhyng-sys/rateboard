/* Reports that used to wait for ever (2026-12-30): Board reports about a comment, Swaps reports sent before the 20 minutes. node server/tests/reports-auto.mjs */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { D1, KV, caches } from '../shims.mjs';
globalThis.caches = globalThis.caches || caches; let CM = {}; const seen = [];
globalThis.fetch = async u => { seen.push(String(u)); const m = /replies\/(\d+)/.exec(String(u)); if (!m) return new Response('{}', { status: 503 }); const s = CM[m[1]] || 'ok'; if (s === 'missing') return new Response('{}', { status: 404 }); if (s === 'busy') return new Response('', { status: 429 });
  return new Response(JSON.stringify({ parentComment: { user: { userName: 'seller' }, plainText: 'buying', deletedAt: s === 'deleted' ? 'x' : null, repliesClosed: s === 'closed' } })); };
const st0 = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => st0(f, ms === 1500 ? 1 : ms, ...a);
const S = await import('../../functions/api/swaps.js'); let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; if (!c) console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x).slice(0, 400)); };
// A link the site can read: an id whose decoded numbers start with a news comment.
const { routeId } = await import('../../mine/links.js'), LINK = routeId([15, 0, 0, 12345]);
const board = async (state, reason, link = true) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rep-')), db = new D1(d + '/a.db'), kv = new KV(d + '/k.db'), env = { RATEBOARD_DB: db, RATEBOARD_KV: kv, RS_MARKET_TOKEN: 'x'.repeat(30) };
  db.raw.exec(`CREATE TABLE offers (id TEXT PRIMARY KEY, user TEXT, sport TEXT, player TEXT, player_key TEXT, rate REAL, link TEXT, ts INTEGER, season TEXT, goal INTEGER, goal_name TEXT); CREATE TABLE users (key TEXT PRIMARY KEY, rsName TEXT); CREATE TABLE swap_users (key TEXT PRIMARY KEY, rsUser TEXT, hashId TEXT);`);
  CM = { 1234567: state }; if (link) db.raw.prepare('INSERT INTO offers (id, user, sport, player, rate, link, ts) VALUES (?,?,?,?,?,?,?)').run('o1', 'seller', 'NFL', 'A Player', 8, LINK ? `https://www.realapp.com/${LINK}/1234567` : '', Date.now());
  await kv.put('ratebrd_market_v1', JSON.stringify({ reports: [{ id: 'r1', by: 'me', target: 'Seller', reason, ts: Date.now(), status: 'open' }] })); await S.HELPER_KIT.boardRecheck(env, 'r1', '@Seller'); await S.amCheckForTest(env);
  const m = JSON.parse(await kv.get('ratebrd_market_v1')).reports[0], notes = (() => { try { return db.raw.prepare('SELECT key, text FROM user_notes').all(); } catch (e) { return []; } })(); return { m, up: db.raw.prepare('SELECT COUNT(*) AS n FROM offers').get().n, notes, q: JSON.parse(await kv.get('automod_q')).length }; };
let r;
if (LINK) { r = await board('deleted', 'Deleted comment'); ok('deleted: down, closed, both told', r.up === 0 && r.m.status === 'closed' && r.notes.length === 2, r); r = await board('closed', 'Comments closes'); ok('replies off and reported: down', r.up === 0 && r.m.status === 'closed' && r.notes.some(n => /replies are turned off/.test(n.text)), r);
  r = await board('missing', 'comment deleted'); ok('gone and reported: down', r.up === 0 && r.m.status === 'closed', r); r = await board('ok', 'comment deleted'); ok('comment is up: closed quietly, listing stays', r.up === 1 && r.m.status === 'closed' && !r.notes.length, r); r = await board('ok', 'not buying anymore'); ok('another reason stays open', r.m.status === 'open' && r.up === 1, r);
  r = await board('busy', 'comment deleted'); ok('Real is busy: tried again later, nothing closed', r.m.status === 'open' && r.q === 1 && r.up === 1, r); } else console.log('no readable link found');
r = await board('ok', 'Comment has been deleted', false); ok('no listings left: closed quietly', r.m.status === 'closed' && !r.notes.length, r);
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
