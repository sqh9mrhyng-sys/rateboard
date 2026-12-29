/* My Analytics never asks Real for a sport or season that isn't on the account. node server/tests/mine-packs.mjs (Real is stubbed) */
process.env.MINE_NO_BUILD = '1';
import { D1, KV } from '../shims.mjs'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const st0 = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => st0(f, ms > 1000 && ms < 5000 ? 0 : ms, ...a);
const asked = []; let bad = 0, reply = () => ({}); const ck = (n, ok, x) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n, ok ? '' : JSON.stringify(x)); };
globalThis.fetch = async u => { const p = String(u).replace('https://web.realapp.com/', ''); if (p.startsWith('collectingpacks/')) asked.push(p); const r = reply(p); return new Response(JSON.stringify(r.body || r), { status: r.st || 200 }); };
const S = await import('../../lib/mine/sync.js'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mine-')), db = new D1(dir + '/m.db'), env = { MINE_DB: db, RATEBOARD_KV: new KV(dir + '/k.db'), RS_AUTH_TOKEN: 'test-token-not-real-0123456789' };
await S.sdb(env); const lists = () => [...new Set(asked.filter(p => /packhistory/.test(p)).map(p => p.split('/packhistory')[0].replace('collectingpacks/', '').replace('/season/', ' ')))].sort();
await S.syncTick(env, 20000); ck('nothing on the account: asks for no pack history at all', !lists().length, lists());
const led = (id, sp, se, pack, at = 1000) => db.prepare('INSERT INTO led (id, at, val, sport, season, pack) VALUES (?,?,?,?,?,?)').bind(id, at, -5, sp, se, pack).run();
await led(1, 'nfl', 2026, 11); await led(2, 'golf', 2016, 12); await led(3, 'nfl', null, 13); await db.prepare("INSERT INTO pass (id, sport, season) VALUES (1,'soccer',2026),(2,'nfl',2026)").run();
await db.prepare("INSERT INTO src (name, done, seen, fails, err) VALUES ('packs:f1:2026',0,0,3,'Real 500: x'),('packs:nfl:2003',0,0,1,'Real 400: x')").run();
await db.prepare("INSERT OR REPLACE INTO meta (k, v, at) VALUES ('pack_plan', ?, 1)").bind(JSON.stringify({ day: new Date().toISOString().slice(0, 10), list: ['packs:f1:2026', 'packs:tennis:2020'], dead: { 'packs:nascar:2026': 1 } })).run();
await S.syncTick(env, 20000); ck('only the three on the account', lists().join() === 'golf 2016,nfl 2026,soccer 2026', lists()); ck('no guessed sports, with the old saved plan still there', !asked.some(p => /\/(f1|nascar|tennis|ncaaw)\//.test(p)), asked);
ck('old guesses no longer count as unfinished', Number((await db.prepare("SELECT COUNT(*) AS n FROM src WHERE done=0 AND name LIKE 'packs:%'").first()).n) === 0);
asked.length = 0; await S.syncTick(env, 20000); ck('empty ones are not asked again', !lists().length, lists());
await led(4, 'soccer', 2026, 14, Date.now() + 60000); await led(5, 'nba', 2027, 15, Date.now()); await S.syncTick(env, 20000); ck('a pack opened since: asked again, and a new season too', lists().join() === 'nba 2027,soccer 2026', lists());
reply = p => /ufc/.test(p) ? { st: 400, body: { error: 'Invalid sport' } } : {}; asked.length = 0; await led(6, 'ufc', 2019, 16, Date.now()); await S.syncTick(env, 20000); await S.syncTick(env, 20000); ck('one refusal as invalid and it is never asked again', asked.filter(p => /ufc/.test(p)).length === 1, asked);
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
