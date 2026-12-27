/* Rax Wrapped's scan and its lighter OTD games (2026-12-25): the same games as the OTD page's read, one call to Real per
   person, the last scan kept when Real says no, and the line spaced out. In-memory database, no network. */
import { createRequire } from 'node:module';
import { D1, KV } from '../shims.mjs'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wrap-')); const db = new D1(path.join(dir, 'a.db')), env = { RATEBOARD_DB: db, RATEBOARD_KV: new KV(path.join(dir, 'k.db')), RS_AUTH_TOKEN: 'fake-auth-token-0123456789', RS_SWAP_TOKEN: 'fake-swap-token-0123456789' };
let pass = 0, fail = 0; const ck = (n, v, x) => { if (v) pass++; else { fail++; console.log('FAIL', n, x ?? ''); } };
let mode = 'ok', calls = []; globalThis.fetch = async u => { calls.push(String(u)); if (mode === '429') return new Response('{"message":"high volume"}', { status: 429 });
  return new Response(JSON.stringify({ passes: Array.from({ length: 30 }, (_, i) => ({ id: 500 + i, sport: 'nba', season: 2026, entityType: 'player', entityId: i + 1, entity: { firstName: 'A', lastName: 'B' + i }, boostValue: '400', boostInfo: { baseRarity: 5, multiplier: '25x' }, earned: 100 + i })) }), { status: 200 }); };
const S = await import('../../functions/api/swaps.js'), { otdBreakdown } = await import('../../lib/otdplan.js');
await db.prepare('CREATE TABLE users (key TEXT PRIMARY KEY, name TEXT, rsName TEXT)').run();
await db.prepare('CREATE TABLE swap_users (key TEXT PRIMARY KEY, rsUser TEXT, hashId TEXT, wants TEXT, keep TEXT, slots TEXT, passes TEXT, scannedAt INTEGER, updatedAt INTEGER, fullPart INTEGER, boostScanAt INTEGER)').run();
await db.prepare('CREATE TABLE gamelog (sport TEXT, season INTEGER, playerId INTEGER, gameId INTEGER, player TEXT, day TEXT, rax REAL)').run();
for (const [sp, se] of [['nba', 2026], ['mlb', 2025], ['nba', 2027]]) for (let p = 1; p <= 40; p++) for (let i = 0; i < 25; i++) await db.prepare('INSERT INTO gamelog VALUES (?,?,?,?,?,?,?)').bind(sp, se, p, i, 'P' + p, i === 24 ? '2024-02-29' : new Date(Date.UTC(2025, 0, 1 + (i * 13 + p * 7) % 365)).toISOString().slice(0, 10), Math.round((p * 1.37 + i * .73) * 100) / 100).run();
const P = []; for (let p = 1; p <= 40; p++) for (const [sp, se] of [['nba', 2026], ['mlb', 2025], ['nba', 2027]]) if ((p + se) % 3) P.push({ key: `${sp}:${se}:${p}`, sport: sp, season: se, id: p, name: 'P' + p, kind: 'player', rating: p * 40, earned: p * 50 });
const G = {}; for (const p of P) { const g = await S.otdSeason(env, db, p.sport, p.season); if (g[p.id]) G[p.key] = g[p.id]; }
const L = await S.otdGamesLite(env, db, P); ck('same games', JSON.stringify(Object.entries(L).sort()) === JSON.stringify(Object.entries(G).sort()));
const A = await otdBreakdown({ swaps: async () => ({ passes: P, games: G }) }, { byDay: true }), B = await otdBreakdown({ swaps: async () => ({ passes: P, games: L }) }, { byDay: true }); ck('same OTD total and days', JSON.stringify(A) === JSON.stringify(B) && A.otdRaxAYear > 0, [A.otdRaxAYear, B.otdRaxAYear]);
const add = (k, at, n) => db.prepare('INSERT INTO swap_users (key, rsUser, hashId, passes, scannedAt) VALUES (?,?,?,?,?)').bind(k, k, 'h' + k, JSON.stringify(P.slice(0, n)), at).run(), row = k => db.prepare('SELECT passes, scannedAt FROM swap_users WHERE key=?').bind(k).first();
const now = Date.now(); await add('new', 0, 0); await add('old', now - 9e7, 10); await add('recent', now - 60000, 10); await add('late', now - 9e7, 10); await add('lots', now - 9e7, 80);
let r = await S.wrapScan(env, db, 'recent', false); ck('scanned within the hour: no call', r.recent && !calls.length, r);
{ const et = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(ms)); let t = now; while (et(t - 60000) === et(now)) t -= 60000; await add('today', t + 1000, 10); r = await S.wrapScan(env, db, 'today', true); ck('scanned earlier today: no call, admin too', r.recent && !calls.length, r); }
r = await S.wrapScan(env, db, 'new', false); ck('first scan', r.done && r.passes === 30 && calls.length === 1, [r, calls.length]); ck('saved', JSON.parse((await row('new')).passes).length === 30);
r = await S.wrapScan(env, db, 'old', false); ck('next one waits its turn', r.wait > 0 && r.wait <= 500 && calls.length === 1, r); await new Promise(x => setTimeout(x, r.wait + 20)); r = await S.wrapScan(env, db, 'old', false); ck('then goes', r.done && r.passes === 30 && calls.length === 2, r);
await new Promise(x => setTimeout(x, 600)); r = await S.wrapScan(env, db, 'lots', false); ck('far fewer passes than before: keeps the last scan, one call', r.kept && calls.length === 3 && JSON.parse((await row('lots')).passes).length === 80, [r, calls.length]);
mode = '429'; await new Promise(x => setTimeout(x, 600)); r = await S.wrapScan(env, db, 'late', false); ck('Real says no: one call, last scan kept', r.kept === 'busy' && calls.length === 4 && (await row('late')).scannedAt === now - 9e7, [r, calls.length]);
await add('new2', 0, 0); r = await S.wrapScan(env, db, 'new2', false); ck('nobody asks again while Real rests', r.busy && r.wait > 0 && calls.length === 4, r);
await env.RATEBOARD_KV.delete('wrapscan_rest'); mode = 'ok'; await db.prepare('INSERT INTO wrap_line VALUES (?,?)').bind('zz', Date.now() + 60000).run(); await add('late2', now - 9e7, 10); r = await S.wrapScan(env, db, 'late2', false); ck('long line: last scan now', r.kept === 'line' && calls.length === 4, r);
r = await S.wrapScan(env, db, 'new2', false); ck('long line, never scanned: a place in line', r.wait > 60000 && r.position > 100, r);
// Dennis scanning someone else: their passes are read, their Board offers stay up (self is off).
await db.prepare('DELETE FROM wrap_line').run(); await add('quiet', now - 9e7, 10); { const n0 = calls.length; let self = null; const P0 = db.prepare.bind(db); db.prepare = q => { const st = P0(q); if (/INSERT INTO scan_jobs/.test(q)) { const b = st.bind.bind(st); st.bind = (...v) => { self = JSON.parse(v[1]).self; return b(...v); }; } return st; };
  r = await S.wrapScan(env, db, 'quiet', true, true); db.prepare = P0; ck('quiet scan', r.done && r.passes === 30 && calls.length === n0 + 1 && self === false, [r, self]); }
console.log(`${pass} passed, ${fail} failed`); fs.rmSync(dir, { recursive: true, force: true }); process.exit(fail ? 1 : 0);
