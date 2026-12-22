/* Prebuilt OTD loadouts (lib/otdbest.js), 2026-12-22.   Run from the repo root:   node server/tests/otd-prebuilt.mjs
   Made-up results only, in a throwaway folder. Every total is checked against a scorer written separately here (plain sums,
   no shared code) and the search against every possible loadout on small pools. */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { D1, KV } from '../shims.mjs';
import * as B from '../../lib/otdbest.js';
let ok = 0, bad = 0; const ck = (n, c, x = '') => { c ? ok++ : bad++; console.log(c ? 'PASS' : 'FAIL', n, x); };
const near = (a, b, e = 0.5) => Math.abs(a - b) <= e, R = B.rng(42), FROM = '2026-12-22', year = B.yearFrom(FROM);

/* The separate scorer: for each date, try every way of choosing the claims (at most 2 a sport, plus 1) by brute sums. */
function plain(L, mult, cap) {   // L: [{ sport, g: { 'MM-DD': rax } }]
  const left = L.map(() => cap); let sum = 0, lost = 0, days = 0;
  for (let t = Date.UTC(2026, 11, 22), n = 0; n < 365; n++, t += 86400000) { const md = new Date(t).toISOString().slice(5, 10);
    const c = []; for (let i = 0; i < L.length; i++) { const v = Math.min((L[i].g[md] || 0) * mult, left[i]); if (v > 0) c.push([v, i]); }
    if (!c.length) continue; days++; c.sort((a, b) => b[0] - a[0]); const used = {}, rest = [], win = [];
    for (const x of c) { const s = L[x[1]].sport; if ((used[s] = (used[s] || 0) + 1) <= 2) win.push(x); else rest.push(x); }
    if (rest.length) win.push(rest.shift()); for (const [v, i] of win) { sum += v; left[i] -= v; } for (const [v] of rest) lost += v; }
  return { sum, lost, days };
}
const mk = (sport, season, id, start, len, games, avg, r = R) => { const g = {}; while (Object.keys(g).length < games) { const d = new Date(Date.UTC(2025, 0, 1 + start + Math.floor(r() * len))).toISOString().slice(5, 10); g[d] = Math.max(1, Math.round(avg * -Math.log(1 - r() * 0.98))); }
  const ks = Object.keys(g).sort(); return { sport, season, id, g, d: Uint16Array.from(ks, B.dayIx), v: Float64Array.from(ks, k => g[k]) }; };
const combos = (n, k, f) => { const c = Array.from({ length: k }, (_, i) => i); for (;;) { f(c); let i = k - 1; while (i >= 0 && c[i] === n - k + i) i--; if (i < 0) return; c[i]++; for (let j = i + 1; j < k; j++) c[j] = c[j - 1] + 1; } };

// 1. Small pools: the true best of all 1,001 loadouts of 4 out of 14.
let hitO = 0, hitC = 0, capOk = 0, bndO = 0; const N = 25;
for (let q = 0; q < N; q++) { const sp = [['mlb'], ['nba', 'nhl'], ['nfl', 'nba', 'mlb', 'golf']][q % 3], P = Array.from({ length: 14 }, (_, i) => mk(sp[i % sp.length], 2024, i + 1, 90, 40, 12 + Math.floor(R() * 14), 12));
  const pool = await B.makePool(P, year), pick = f => f.S.map(p => p.ref); let bo = 0, bc = 0; const cap = 1500;
  combos(14, 4, c => { const L = c.map(i => P[i]); bo = Math.max(bo, plain(L, 1, Infinity).sum); bc = Math.max(bc, plain(L, 25, cap * 2).sum); });
  const o = await B.searchOpen(pool, 4, { seed: q }), c = await B.searchCapped(pool, 4, 25, cap * 2, { seed: q });
  if (near(o.total, bo)) hitO++; if (near(c.total, bc, 1)) hitC++; if (o.ceiling >= bo - 0.01) bndO++; if (c.ceiling >= bc - 0.01) capOk++;
  if (!near(plain(pick(o), 1, Infinity).sum, o.total)) ck('search total = plain sums', false, q); }
ck('no cap: true best found in every small case', hitO === N, `${hitO}/${N}`); ck('with a cap: true best found in every small case', hitC === N, `${hitC}/${N}`);
ck('the ceiling is never under the true best', bndO === N && capOk === N, `${bndO}/${N}, ${capOk}/${N}`);

// 2. The rules one at a time.
{ const day = (sport, v, id) => ({ sport, games: [['05-03', v]], id }), s = L => B.scoreYear(L, 10, Infinity, year);
  ck('two a sport + one spare', s([day('mlb', 5), day('mlb', 4), day('mlb', 3), day('mlb', 2)]).total === 120 && s([day('mlb', 5), day('mlb', 4), day('mlb', 3), day('mlb', 2)]).lost === 20);
  const two = s([day('mlb', 5), day('mlb', 4), day('mlb', 3), day('nba', 9), day('nba', 8), day('nba', 7)]);
  ck('one spare shared by every sport', two.total === 330 && two.lost === 30, two.total);
  const c = B.scoreYear([{ sport: 'mlb', games: [['01-05', 60], ['02-05', 60], ['03-05', 60]] }], 1, 100, year);
  ck('the cap stops a pass partway', c.total === 100 && c.per[0].capHit === '2027-02-05', JSON.stringify(c.per[0]));
  ck('February 29 only in a leap year', s([{ sport: 'nba', games: [['02-29', 5]] }]).total === 0 && B.scoreYear([{ sport: 'nba', games: [['02-29', 5]] }], 1, Infinity, B.yearFrom('2027-12-22')).total === 5);
  // Highest totals aren't the answer when they share dates.
  const same = ['04-01', '04-02', '04-03', '04-04'], P = [10, 10, 10, 10].map((v, i) => ({ sport: 'mlb', season: 2024, id: i + 1, d: Uint16Array.from(same, B.dayIx), v: Float64Array.from(same, () => v) })).concat({ sport: 'mlb', season: 2024, id: 9, d: Uint16Array.from(['06-01'], B.dayIx), v: Float64Array.from([15]) });
  const f = await B.searchOpen(await B.makePool(P, year), 4); ck('overlap beats raw totals', f.total === 135 && f.S.some(p => p.ref.id === 9), f.total);
  const dup = { sport: 'golf', season: 2021, id: 5, d: Uint16Array.from([100, 100, 100, 100]), v: Float64Array.from([4, 3, 2, 1]) }, fd = await B.searchOpen(await B.makePool([dup], year), 1); ck('several results on one date still follow the limit', fd.total === 9, fd.total); }

// 3. The whole job on a made-up log: all eight sports, two seasons each.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'otdpre-')), db = new D1(dir + '/a.db'), env = { RATEBOARD_DB: db, RATEBOARD_KV: new KV(dir + '/k.db') }, kv = env.RATEBOARD_KV;
db.raw.exec(/const GAMELOG_DDL = `([\s\S]*?)`/.exec(fs.readFileSync(new URL('../../functions/api/rax.js', import.meta.url), 'utf8'))[1]); db.raw.exec('CREATE TABLE pack_snap (sport TEXT, season INTEGER, body TEXT, at INTEGER, building INTEGER)');
const ins = db.raw.prepare("INSERT OR REPLACE INTO gamelog (sport,season,playerId,gameId,player,team,day,seasonType,rax) VALUES (?,?,?,?,?,?,?,?,?)"), LOG = {}; let gid = 1;
const W = { nfl: [245, 110, 17], ncaaf: [240, 100, 13], nba: [295, 170, 70], ncaam: [305, 130, 34], nhl: [280, 180, 80], mlb: [85, 185, 130], wnba: [135, 130, 40], golf: [5, 300, 40] };
const put = (sp, se, id, g) => { LOG[`${sp}:${se}:${id}`] = { ...(LOG[`${sp}:${se}:${id}`] || {}), ...g }; for (const [md, r] of Object.entries(g)) ins.run(sp, se, id, gid++, `${sp} P${id}`, 'T', `${se}-${md}`, 'regularseason', r); };
db.raw.transaction(() => { for (const [sp, [a, l, n]] of Object.entries(W)) for (const se of B.BEST_SEAS[sp].slice(0, 2)) { for (let id = 1; id <= 40; id++) put(sp, se, id, mk(sp, se, id, a, l, Math.round(n * (0.6 + 0.4 * R())), 600 / n * (0.5 + 0.5 * R())).g);
  if (sp !== 'nhl') db.raw.prepare('INSERT INTO pack_snap VALUES (?,?,?,1,NULL)').run(sp, se, JSON.stringify(Array.from({ length: 40 }, (_, i) => ({ playerId: i + 1, plays: i === 0 ? 4 : 200, avgRating: 3 + i / 20 })))); } })();
// A doubleheader counts once, and a player with under 10 plays isn't in packs (id 1), however much he made.
{ const md = Object.keys(LOG['mlb:2025:2'])[0]; ins.run('mlb', 2025, 2, gid++, 'mlb P2', 'T', '2025-' + md, 'regularseason', 1); }
put('mlb', 2025, 1, Object.fromEntries(Object.keys(LOG['mlb:2025:1']).map(k => [k, 40])));
const T0 = Date.parse('2026-12-22T12:00:00Z'), DAY = 86400000, r1 = await B.otdPrebuiltTick(env, { now: T0 }), doc = async id => JSON.parse(await kv.get('otdpre_v1_' + id));
ck('first run builds all 18', r1.built.length === 18 && !r1.errors.length, `${r1.ms}ms, longest stretch ${r1.maxBlockMs}ms`);
let all = true, notes = [];
for (const id of B.LOADOUT_IDS) { const d = await doc(id), L = d.players.map(p => ({ sport: p.sport, g: LOG[`${p.sport}:${p.season}:${p.id}`] })), x = plain(L, d.mult, d.cap || Infinity);
  const calSum = d.cal.reduce((t, c) => t + c[1], 0), moSum = d.months.reduce((t, m) => t + m.rax, 0), who = d.cal.every(c => near(c[3].reduce((t, w) => t + w[1], 0), c[1], 3) && c[3].filter(w => w[2]).length <= 1);
  const lim = d.cal.every(c => { const n = {}; for (const w of c[3]) if (!w[2]) n[d.players[w[0]].sport] = (n[d.players[w[0]].sport] || 0) + 1; return Object.values(n).every(v => v <= 2); });
  const cost = d.players.reduce((t, p) => t + (p.sport === 'nhl' ? 0 : Math.ceil((d.rarity === 'i1' ? 3380 : 380) / Math.max(10, 3 * (3 + (p.id - 1) / 20))) * 200), 0);
  const good = near(x.sum, d.total, 1) && near(x.lost, d.lost, 1) && x.days === d.days && near(calSum, d.total, 1) && near(moSum, d.total, 1) && who && lim && new Set(d.players.map(p => p.sport + p.season + p.id)).size === d.size && d.size === (d.sport === 'all' ? 24 : 8)
    && d.method.ceiling >= d.total && !d.players.some(p => p.id === 1 && p.sport !== 'nhl') && (d.cost.total ?? 0) === cost && (d.cap ? d.players.every(p => p.won <= d.cap) && !d.players.some(p => p.live) : true);
  if (!good) { all = false; notes.push([id, x, d.total, d.lost, d.days, cost, d.cost.total]); } }
ck('every published loadout matches the separate scorer, calendar, limits, caps and costs', all, JSON.stringify(notes).slice(0, 400));
{ const d = await doc('nhl_i1'); ck('no pack data: cost says so', d.cost.total === null && d.cost.missing === 8); }
{ const a = await doc('all_i1'); let naive = 0; const S = Object.entries(LOG).filter(([k]) => !(k.endsWith(':1') && !k.startsWith('nhl'))).map(([k, g]) => ({ sport: k.split(':')[0], g, t: Object.values(g).reduce((p, v) => p + v, 0) })).sort((p, q) => q.t - p.t).slice(0, 24); naive = plain(S, 150, Infinity).sum; ck('combined is at least the 24 biggest earners', a.total >= naive - 1, `${a.total} vs ${Math.round(naive)}`); }
ck('names filled in', (await doc('nba_i1')).players.every(p => /^nba P/.test(p.name)));
const before = await kv.get('otdpre_v1_mlb_i1');
ck('not looked at again the same day', (await B.otdPrebuiltTick(env, { now: T0 + 3600000 })) === null);
const r2 = await B.otdPrebuiltTick(env, { now: T0 + DAY + 1000 }); ck('nothing new: nothing worked out again', r2.built.length === 0 && r2.kept.length === 18, `${r2.ms}ms`);
ck('and the answer is the same', JSON.parse(before).total === (await doc('mlb_i1')).total && (await doc('mlb_i1')).at === T0);
put('nba', 2027, 3, { '03-01': 90, '03-02': 95 }); const r3 = await B.otdPrebuiltTick(env, { now: T0 + 2 * DAY + 2000 });
ck('new results in a live season: only what uses them', r3.built.sort().join() === 'all_i1,nba_i1', r3.built.join());
const r4 = await B.otdPrebuiltTick(env, { now: T0 + 3 * DAY + 3000, force: true, build: async () => { throw new Error('boom'); } }); ck('unchanged data never reaches the search', !r4.errors.length);
put('golf', 2025, 7, { '07-04': 80 }); const g0 = await kv.get('otdpre_v1_golf_i1'), r5 = await B.otdPrebuiltTick(env, { now: T0 + 4 * DAY + 4000, build: async () => { throw new Error('boom'); } });
ck('a failed build keeps the last good copy', r5.errors.length > 0 && (await kv.get('otdpre_v1_golf_i1')) === g0 && Number(await kv.get('otdpre_next')) === T0 + 4 * DAY + 4000 + 3600000);
const r6 = await B.otdPrebuiltTick(env, { now: T0 + 4 * DAY + 4000 + 3700000 }); ck('and it is tried again an hour later', r6.built.includes('golf_i1') && r6.built.includes('all_l1'), r6.built.join());
{ const w0 = await kv.get('otdpre_v1_wnba_i1'), a0 = (await doc('all_i1')).at; db.raw.exec("DELETE FROM gamelog WHERE sport='wnba' AND season=2025"); const r = await B.otdPrebuiltTick(env, { now: T0 + 6 * DAY }); ck('half a sport gone: old copies stay', r.held.includes('wnba') && (await kv.get('otdpre_v1_wnba_i1')) === w0 && (await doc('all_i1')).at === a0); }
await kv.put('otdpre_lock', '1'); ck('one run at a time', (await B.otdPrebuiltTick(env, { force: true })) === null); await kv.delete('otdpre_lock');
{ const ix = JSON.parse(await B.otdPrebuiltRead(env)), h = B.otdPreHtml(ix, await doc('all_i1')); ck('list and page text', ix.list.length === 18 && (h.match(/<tr>/g) || []).length === 34 && !/undefined|NaN/.test(h)); ck('unknown names read nothing', (await B.otdPrebuiltRead(env, '../x')) === null); }
fs.rmSync(dir, { recursive: true, force: true }); console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
