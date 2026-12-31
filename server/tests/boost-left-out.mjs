/* Boosts: every pass is either on the list or named with the reason it isn't (2026-12-30, a member: "it'll show me I have 4
   players when I really have 30"). Runs the real op signed out, on a temporary database; Real and ESPN are stand-ins.
   node server/tests/boost-left-out.mjs */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { D1, KV, caches, HTMLRewriter } from '../shims.mjs';
globalThis.caches = caches; globalThis.HTMLRewriter = HTMLRewriter;
let ok = 0, bad = 0; const is = (what, got, want = true) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) ok++; else { bad++; console.log('FAIL', what, '\n   got ', g, '\n   want', w); } };
const NOW = Date.parse('2026-12-31T01:00:00Z'), DAY = '2026-12-30', H = 3600000; Date.now = () => NOW;   // 8pm ET
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'left-')), db = new D1(dir + '/a.db'), kv = new KV(dir + '/k.db'), env = { RATEBOARD_DB: db, RATEBOARD_KV: kv, RS_AUTH_TOKEN: 'test-token-not-real-0123456789abcdef' };
globalThis.fetch = async () => new Response('{}', { status: 503 });
const src = fs.readFileSync(new URL('../../functions/api/rax.js', import.meta.url), 'utf8'), ddl = /const GAMELOG_DDL = `([\s\S]*?)`/.exec(src)[1]; db.raw.exec(ddl);
const cols = db.raw.prepare('PRAGMA table_info(gamelog)').all().map(c => c.name), add = (id, team, season, day, rax) => { const r = { sport: 'nhl', season, playerId: id, gameId: id * 1000 + Number(day.slice(8)), player: 'P' + id, team, position: 'C', day, seasonType: 'regularseason', rax }; const k = Object.keys(r).filter(c => cols.includes(c)); db.raw.prepare(`INSERT INTO gamelog (${k.join()}) VALUES (${k.map(() => '?').join()})`).run(...k.map(c => r[c])); };
// 1-20 BOS at 7pm (on now), 21-30 COL at 10pm, 31-60 TOR (no game), 61 never played, 62-63 "UTM", a code the schedule doesn't have but Real's own does.
const team = i => i <= 20 ? 'BOS' : i <= 30 ? 'COL' : i <= 60 ? 'TOR' : 'UTM';
for (let i = 1; i <= 63; i++) if (i !== 61) for (let d = 10; d < 20; d++) add(i, team(i), 2026, '2026-12-' + d, 2 + i % 7);
const at = h => new Date(NOW + h * H).toISOString();
await kv.put('boostsched_v2_nhl_' + DAY, JSON.stringify({ at: NOW, games: 2, teams: { BOS: { id: '1', opp: 'Rangers', oppAb: 'NYR', home: true, at: at(-1) }, COL: { id: '2', opp: 'Kings', oppAb: 'LA', home: false, at: at(2) } } }));
const SW = await import('../../functions/api/swaps.js');
{ const t = {}; for (const [id, k, opp] of [[1, 'BOS', 'NYR'], [3, 'TOR', null], [4, 'UTM', 'VAN']]) { t[id] = { id, k }; await kv.put('real_sched_v1_nhl_' + id, JSON.stringify({ at: NOW, k, season: 2026, g: opp ? [[at(3), opp, 0, 'home', id, 0]] : [] })); }
  const s = fs.readFileSync(new URL('../../functions/api/swaps.js', import.meta.url), 'utf8'), key = /async function realTeamsFor\(env, sp, step\) \{[\s\S]{0,200}?key = ([^,;]+)/.exec(s); await kv.put(new Function('sp', 'return ' + key[1])('nhl'), JSON.stringify({ at: NOW, t, done: [], complete: true })); }
await kv.put('guest_hid_tess', 'h1'); await kv.put('guest_pass_v1_tess_nhl', JSON.stringify({ at: NOW, passes: Array.from({ length: 63 }, (_, i) => ({ sport: 'nhl', season: 2026, id: i + 1, name: 'Player ' + (i + 1), kind: 'player', rating: 50 })) }));
const ask = async q => (await SW.onRequest({ request: new Request(`https://raxacademy.app/api/swaps?op=boostplan&page=boosts&guest=tess&sport=nhl&date=${DAY}&mode=balanced${q}`, { headers: { 'cf-connecting-ip': '9.9.9.9' } }), env, waitUntil: () => {} })).json();
const all = await ask('&away=1'), later = await ask('&away=1&upcoming=1'), plain = await ask('');
is('no error', [all.error || null, later.error || null], [null, null]);
is('everyone playing is a row, whatever the booster', [all.rows.length, all.players], [32, 63]); is('a team spelled another way still has its game', all.rows.filter(r => r.team === 'UTM').map(r => r.opp), ['VAN', 'VAN']);
is('rows + named = every pass', all.rows.length + all.away.length, 63); is('why: no game, and team not known', [all.away.filter(x => x[2] === 0).length, all.away.filter(x => x[2] === 1)], [30, [['Player 61', null, 1]]]); is('their team is told', all.away.find(x => x[2] === 0)[1], 'TOR');
is('started games hidden: named too', [later.rows.length, later.started, later.startedRows.length, later.rows.length + later.startedRows.length + later.away.length], [12, 20, 20, 63]);
is('not asked for: nothing extra sent', ['away' in plain, 'startedRows' in plain, plain.rows.length], [false, false, 32]);
console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
