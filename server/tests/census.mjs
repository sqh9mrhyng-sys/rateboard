/* Pass counts (2026-12-27): who is counted, how, the order, and that only Dennis can open it. In-memory data, no network. */
import { D1, KV } from '../shims.mjs'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cen-')), db = new D1(path.join(dir, 'a.db')), env = { RATEBOARD_DB: db, RATEBOARD_KV: new KV(path.join(dir, 'k.db')) };
let pass = 0, fail = 0, net = 0; const ck = (n, v, x) => { if (v) pass++; else { fail++; console.log('FAIL', n, JSON.stringify(x) ?? ''); } }; globalThis.fetch = async () => { net++; throw new Error('no network'); };
const C = await import('../../lib/census.js'), now = Date.now(), D = 86400000;
await db.prepare('CREATE TABLE swap_users (key TEXT PRIMARY KEY, rsUser TEXT, hashId TEXT, passes TEXT, scannedAt INTEGER, autoAt INTEGER)').run();
const p = (sport, season, id, name, rarity, o = {}) => ({ key: `${sport}:${season}:${id}`, sport, season, id, name, kind: 'player', rarity, rating: 100, tm: 'ATL', ...o });
const add = (k, h, l, s, a) => db.prepare('INSERT INTO swap_users VALUES (?,?,?,?,?,?)').bind(k, k, h, typeof l === 'string' ? l : JSON.stringify(l), s, a).run();
const S25 = r => p('mlb', 2025, 7, 'Chris Sale', r), S24 = r => p('mlb', 2024, 7, 'Chris Sale', r);
await add('a', 'h1', [S25(3), S24(5)], now - D, null);
await add('b', 'h2', [S25(3)], now - 6.9 * D, null);
await add('c', 'h3', [S25(4), S24(3), p('nba', 2027, 9, 'Nikola Jokić', 2)], now - 30 * D, now - D);   // only the daily refresh is recent
await add('d', 'h4', [S25(3)], now - 8 * D, now - 7.1 * D);                                            // too old
await add('e', 'h1', [S25(3)], now - 2 * D, null);                                                     // same Real account as a, older scan
await add('f', 'h6', [S25(3), S25(3), { ...S25(null), id: 8, name: 'Tyler Chris', rarity: null, rating: 85 }, p('mlb', 2025, 't7', 'Atlanta Braves', null, { kind: 'team', rating: 85, id: 7, tnm: 'Atlanta Braves' })], now, null);
await add('g', 'h7', '{broken', now, null); await add('h', 'h8', [], now, null); await add('i', 'h9', null, now, null);
const one = C.censusStart(env, db, { gap: 1, wait: true }), two = await C.censusStart(env, db, { gap: 1 }); ck('a second press joins the first', two.running, two); await one;
const url = q => new URL('https://x/api/swaps?op=census' + q), ask = q => C.censusOp(env, db, url(q), 'GET'); let r = await ask('');
ck('people counted once each', r.people === 4 && r.twice === 1 && r.bad === 1, [r.people, r.twice, r.bad]); ck('no Real calls', net === 0, net);
r = await ask('&q=chris+sale&r=3&y=2025'); ck('rare Chris Sale 2025 = 3 people', r.total === 1 && r.rows[0].v === 3 && r.rows[0].se === 2025, r.rows);
r = await ask('&q=chris+sale&r=3'); ck('rare, each year apart, most first', r.rows.map(x => x.se + ':' + x.v).join() === '2025:3,2024:1', r.rows);
r = await ask('&q=chris+sale&r=3&by=all'); ck('rare, years together', r.rows[0].v === 4, r.rows); r = await ask('&q=chris+sale&r=3&by=all&plus=1'); ck('rare or better: people, not passes', r.rows[0].v === 4, r.rows);
r = await ask('&q=chris+sale&r=4&by=all&plus=1'); ck('epic or better', r.rows[0].v === 2, r.rows); r = await ask('&q=chris+sale&r=3&y=2025&plus=1'); ck('rare or better in 2025', r.rows[0].v === 4, r.rows);
r = await ask('&q=sale'); ck('last name', r.total === 2); r = await ask('&q=jokic&y=2026'); ck('accents and split seasons', r.total === 1 && r.rows[0].se === 2027, r.rows);
r = await ask('&q=tyler'); ck('no rarity saved: the rating says Rare', r.rows[0].c[3] === 1, r.rows); r = await ask('&k=t'); ck('teams apart, team steps', r.total === 1 && r.rows[0].c[1] === 1 && r.rows[0].n === 'Atlanta Braves', r.rows);
r = await ask(''); ck('sorted by most', r.rows.every((x, i) => !i || r.rows[i - 1].v >= x.v), r.rows); r = await ask('&pk=mlb:p:7'); ck('one player', r.one.s[2025][3] === 3 && r.one.s[2024][5] === 1, r.one); ck('unknown player', !!(await ask('&pk=__proto__')).error);
ck('no names kept', !/"(a|b|h1|h2)"/.test(await env.RATEBOARD_KV.get('pass_census_v1')));
const src = fs.readFileSync(new URL('../../functions/api/swaps.js', import.meta.url), 'utf8'); ck('Dennis only', /op === 'census'\) \{ if \(String\(acc\.who \|\| ''\)\.toLowerCase\(\) !== 'dennis'\) return forbidden/.test(src));
ck('page is private', /pass-counts/.test(fs.readFileSync(new URL('../../functions/_middleware.js', import.meta.url), 'utf8').match(/const PRIVATE = .*/)[0]));
console.log(`census: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
