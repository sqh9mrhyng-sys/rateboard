/* Predictions' live prices (2026-12-31, member report: "does not refresh live odds fast enough"). Runs the real loops against
   made-up Odds API, Real and ESPN answers on a mocked clock: how old the prices a page can read are, how often each sport
   is asked for, what it costs in credits, and that a stuck answer, a refusal or a busy minute never leaves a hole.
   node server/tests/pred-live.mjs            (PRED_SRC=/path/rax.js measures another copy, numbers only) */
import { mock } from 'node:test'; import { pathToFileURL } from 'node:url';
const SRC = process.env.PRED_SRC, src = SRC ? pathToFileURL(SRC).href : new URL('../../functions/api/rax.js', import.meta.url).href;
const T0 = Date.parse('2026-12-31T01:00:02Z'), MIN = 60000, H = 3600000; let bad = 0;
const ok = (n, c, x = '') => { if (SRC) return; if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== '' ? '  [' + x + ']' : '')); };
mock.timers.enable({ apis: ['setTimeout', 'Date'], now: T0 });
const flush = async () => { for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r)); };
const wait = ms => new Promise(r => setTimeout(r, ms));
{ const m = new Map(); globalThis.caches = { default: { match: async r => (m.has(r.url) ? new Response(m.get(r.url)) : undefined), put: async (r, x) => { m.set(r.url, await x.text()); } } }; }

const W = { calls: [], real: [], hang: null, locked: false, status: null, realStatus: null, espnOk: false, used: 1000, latency: 700 };
const iso = t => new Date(t).toISOString();
const GAMES = { // sport: [Real codes, Odds API names, start after T0 in ms, on Real?]
  basketball_nba: [['BOS', 'CHI', 'Boston Celtics', 'Chicago Bulls', -1 * H, true], ['PHI', 'PHX', 'Philadelphia 76ers', 'Phoenix Suns', -0.5 * H, true]],
  icehockey_nhl: [['EDM', 'BOS', 'Edmonton Oilers', 'Boston Bruins', 1 * H, true]],
  basketball_ncaab: [['DUKE', 'UNC', 'Duke Blue Devils', 'North Carolina Tar Heels', 6 * H, true], ['', '', 'Elon Phoenix', 'Drexel Dragons', -0.5 * H, false]] };
const SPK = { basketball_nba: 'nba', icehockey_nhl: 'nhl', basketball_ncaab: 'ncaam' };
W.closed = new Set();
// Every book moves its line every 40 s, each at its own second.
const book = (k, i, now) => { const u = now - ((now + i * 7000) % 40000), p = 0.5 + 0.05 * Math.sin(u / 90000 + i / 9); return { u, d: [1.05 / p, 1.05 / (1 - p)] }; };
const json = (o, st = 200, h = {}) => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status: st, headers: h });
globalThis.fetch = async (u, init = {}) => {
  u = String(u); const now = Date.now(), url = new URL(u);
  if (/espn\.com/.test(u)) { await wait(W.espnOk ? 400 : 5); return W.espnOk ? json({ events: [] }) : json('ESPN paused', 503); }
  if (/the-odds-api/.test(u)) { const m = /sports\/([a-z_]+)\/(odds|events)/.exec(u); if (!m) return json([]);
    const k = m[1], L = (GAMES[k] || []);
    if (m[2] === 'events') { await wait(200); return json(L.map(g => ({ commence_time: iso(T0 + g[4]), home_team: g[3], away_team: g[2] }))); }
    const bks = url.searchParams.get('bookmakers').split(','), mk = url.searchParams.get('markets').split(','), cost = Math.ceil(bks.length / 10) * mk.length;
    W.calls.push({ k, at: now, cost });
    if (W.hang && W.hang(k, now)) return new Promise((_, no) => { if (init.signal) init.signal.addEventListener('abort', () => no(new Error('aborted'))); else setTimeout(() => no(new Error('5 minute limit')), 300000); });
    await wait(W.latency); if (W.status) return json('{}', W.status); W.used += cost;
    const t = Date.now(), list = L.map(g => ({ home_team: g[3], away_team: g[2], commence_time: iso(T0 + g[4]), bookmakers: bks.map((b, i) => { const x = book(k, i, t), q = { key: b, title: b, last_update: iso(x.u) };
      return { ...q, markets: mk.map(z => ({ key: z, last_update: iso(x.u), outcomes: [g[2], g[3]].map((name, j) => ({ name, price: x.d[j], ...(z === 'spreads' ? { point: j ? 3.5 : -3.5 } : {}) })) })) }; }) }));
    return json(list, 200, { 'x-requests-used': String(W.used), 'x-requests-remaining': String(5000000 - W.used) }); }
  if (/realapp\.com\/predictions\/gamemarkets\//.test(u)) { const sp = u.split('/').pop(); W.real.push({ sp, at: now, tok: init.headers['real-auth-info'] }); await wait(900); if (W.realStatus) return json('{}', W.realStatus);
    const k = Object.keys(SPK).find(x => SPK[x] === sp), out = []; let id = 100 * (1 + Object.keys(SPK).indexOf(k));
    for (const g of (GAMES[k] || [])) { if (!g[5]) continue; id++; if (W.closed.has(sp)) continue; const p = 0.5 + 0.02 * Math.sin(now / 60000 + id), mk = (i, lab) => ({ id: i, isLocked: !!W.locked, isSettled: false, volumeDisplay: Math.round(now / 1000) + ' rax', probabilityHistory: [], gameDisplay: { display: g[0] + ' @ ' + g[1] }, outcomes: [0, 1].map(j => ({ id: i * 10 + j, key: g[j], label: lab[j], probability: j ? 1 - p : p })) });
      out.push(mk(id, [g[0], g[1]])); if (sp === 'nba') out.push(mk(id + 50, [g[0] + ' -3.5', g[1] + ' +3.5'])); }
    return json({ gameMarkets: out }); }
  throw new Error('unexpected ' + u);
};
const st = { bind: () => st, run: async () => ({}), first: async () => null, all: async () => ({ results: [] }) };
const KV = { m: new Map(), n: 0, bytes: 0, async get(k) { return this.m.has(k) ? this.m.get(k) : null; }, async put(k, v) { this.m.set(k, String(v)); this.n++; this.bytes += String(v).length; }, async delete(k) { this.m.delete(k); } };
const env = { RATEBOARD_KV: KV, RATEBOARD_DB: { prepare: () => st, raw: { prepare: () => ({ all: () => [] }) } }, ODDS_API_KEY: 'x', RS_AUTH_TOKEN: 'a'.repeat(30), RS_MARKET_TOKEN: 'b'.repeat(30) };
KV.m.set('pred_slipfit_v1', JSON.stringify({ v: 2, at: T0 + 9e9, s: {} })); KV.m.set('disk_tidy_day', '2026-12-30'); KV.m.set('backup_check_day', '2026-12-30');
// The odds store is 671KB live (mostly logos): the same weight here, for the disk figure.
KV.m.set('pred_odds_v2', JSON.stringify({ logo: { pad: 'x'.repeat(640000) }, abbr: { 'ncaam:DUKE': ['Duke Blue Devils'], 'ncaam:UNC': ['North Carolina Tar Heels'] } }));
const { predLive } = await import(src + '?t=' + 1);

// Runs the clock for `ms`: a tick each minute, and each second how old the NBA prices a page could read are.
let clock = 0;
async function run(ms, { skipTicks } = {}) {
  const S = { odds: [], real: [], c0: W.calls.length, r0: W.real.length, n0: KV.n, b0: KV.bytes, t0: Date.now() };
  for (let t = 0; t < ms; t += 50) {
    if (clock % MIN === 0 && !(skipTicks && skipTicks(clock))) predLive.tick(env);
    await flush(); mock.timers.tick(50); clock += 50;
    if (clock % 1000 === 0) { await flush(); let x = null; try { x = JSON.parse(KV.m.get('pred_ev_v1')); } catch (e) {}
      const live = KV.m.get('pred_live_v1') ? JSON.parse(KV.m.get('pred_live_v1')) : null, g = x && x.games.find(z => z.sport === 'nba' && !z.ended);
      if (g) { S.odds.push(Date.now() - (live ? live.oa.nba : g.oddsAt)); S.real.push(Date.now() - (live ? live.ra.nba : x.at)); S.game = g; } } }
  await flush(); const h = ms / H; S.calls = W.calls.slice(S.c0); S.reads = W.real.slice(S.r0);
  const by = (l, f) => l.reduce((a, x) => { a[f(x)] = (a[f(x)] || 0) + 1; return a; }, {});
  S.pullsH = by(S.calls, x => x.k); for (const k in S.pullsH) S.pullsH[k] = Math.round(S.pullsH[k] / h); S.credH = k => Math.round(S.calls.filter(x => !k || x.k === k).reduce((a, x) => a + x.cost, 0) / h);
  S.gap = (l, f) => { const t = l.filter(f).map(x => x.at); return Math.max(...t.slice(1).map((v, i) => v - t[i])); }; S.readsMin = by(S.reads, x => x.sp); for (const k in S.readsMin) S.readsMin[k] = +(S.readsMin[k] / ms * MIN).toFixed(1);
  S.kvMB = +((KV.bytes - S.b0) / 1048576 / ms * MIN).toFixed(2); S.kvN = Math.round((KV.n - S.n0) / ms * MIN); return S; }
const avg = l => +(l.reduce((a, b) => a + b, 0) / l.length / 1000).toFixed(1), p95 = l => +(l.slice().sort((a, b) => a - b)[Math.floor(l.length * 0.95)] / 1000).toFixed(1), max = l => +(Math.max(...l) / 1000).toFixed(1);
const show = (n, S) => console.log(`     ${n}: books' odds avg ${avg(S.odds)}s, 95% under ${p95(S.odds)}s, worst ${max(S.odds)}s | Real avg ${avg(S.real)}s, worst ${max(S.real)}s | NBA pulls/h ${S.pullsH.basketball_nba}, credits/h NBA ${S.credH('basketball_nba')} all ${S.credH()} | Real reads/min ${JSON.stringify(S.readsMin)} | saved ${S.kvMB}MB/min in ${S.kvN} writes`);

await run(2 * MIN);   // warm up
{ const S = await run(20 * MIN); show('20 minutes, ESPN paused', S);
  ok('odds on the page: average under 10 s', avg(S.odds) < 10, avg(S.odds)); ok('never older than 20 s, across every minute tick', max(S.odds) < 20, max(S.odds));
  ok('NBA asked about every 10 s, no hole', S.gap(S.calls, x => x.k === 'basketball_nba') <= 11000, S.gap(S.calls, x => x.k === 'basketball_nba')); ok('and never faster', S.pullsH.basketball_nba <= 360, S.pullsH.basketball_nba);
  ok('live NBA costs at most 1,440 credits an hour with spreads', S.credH('basketball_nba') <= 1440, S.credH('basketball_nba'));
  ok('CBB on the slow pace: its only live game is not on Real', S.pullsH.basketball_ncaab <= 60, S.pullsH.basketball_ncaab); ok('NHL within 2 hours: every 30 s', S.pullsH.icehockey_nhl <= 120 && S.pullsH.icehockey_nhl >= 110, S.pullsH.icehockey_nhl);
  ok('Real: one list a sport per 10 s at most', S.readsMin.nba <= 6 && S.gap(S.reads, x => x.sp === 'nba') <= 11000 && S.reads.filter(x => x.sp === 'nba').every((x, i, l) => !i || x.at - l[i - 1].at >= 10000), S.readsMin.nba); ok('Real: closed sports once a minute', S.readsMin.nfl <= 1.05, S.readsMin.nfl);
  ok('Real: both accounts take turns', Math.abs(S.reads.filter(x => x.tok[0] === 'a').length - S.reads.length / 2) <= 1); ok('under 5MB a minute saved', S.kvMB < 5, S.kvMB); }
{ W.espnOk = true; const S = await run(10 * MIN); show('10 minutes, ESPN answering', S); ok('ESPN answering slowly holds nothing up', SRC || max(S.odds) < 20, max(S.odds)); W.espnOk = false; }
{ let one = false; W.hang = k => k === 'basketball_nba' && !one && (one = true); const S = await run(8 * MIN); W.hang = null; show('one odds answer never comes', S); ok('one stuck odds answer costs one pull', max(S.odds) < 35, max(S.odds)); }
if (!SRC) {
  const { PS } = predLive;
  { const S = await run(3 * MIN, { skipTicks: c => (c / MIN) % 2 === 1 }); ok('a tick that never comes leaves no hole', max(S.odds) < 20, max(S.odds)); }
  { const g0 = JSON.parse(KV.m.get('pred_ev_v1')).games.length; W.realStatus = 429; const S = await run(1 * MIN), n = S.reads.length; ok('Real says slow down: reading stops, then tries less and less', n <= 8, n + ' reads in a minute'); ok('the games stay up meanwhile', JSON.parse(KV.m.get('pred_ev_v1')).games.filter(g => !g.ended).length === g0, g0);
    W.realStatus = null; const S2 = await run(4 * MIN); ok('and it comes back', S2.real.at(-1) < 15000, S2.real.at(-1)); }
  { const o = PS.o, day = Object.keys(o.clog).sort().pop(), was = o.clog[day]; o.clog[day] = W.used - 40000; const a = await run(3 * MIN); ok('past 60% of the day\'s credits: 13 s, as before', a.gap(a.calls, x => x.k === 'basketball_nba') >= 13000 && a.gap(a.calls, x => x.k === 'basketball_nba') < 14000, a.gap(a.calls, x => x.k === 'basketball_nba'));
    o.clog[day] = W.used - predLive.budget; const b = await run(4 * MIN); ok('past the budget: the old slow pace', b.gap(b.calls, x => x.k === 'basketball_nba') >= 20000 && b.pullsH.icehockey_nhl <= 75, JSON.stringify(b.pullsH)); o.clog[day] = was; }
  { const len = GAMES.basketball_nba.map(g => g[4]); GAMES.basketball_nba.forEach(g => { g[4] = -4 * H; }); const S = await run(3 * MIN); ok('overtime past the usual length keeps the live pace', S.gap(S.calls.slice(2), x => x.k === 'basketball_nba') <= 11000); GAMES.basketball_nba.forEach((g, i) => { g[4] = len[i]; }); await run(MIN); }

  // What the page is told.
  const { onRequestGet } = await import(src + '?t=1');
  const ask = async q => { const url = 'https://x.test/api/rax?predlive=1' + q, r = await onRequestGet({ request: new Request(url, { headers: { 'cf-connecting-ip': '1.2.3.4' } }), env, waitUntil() {} }); const t = await r.text(); return { r, t, j: JSON.parse(t) }; };
  const a = await ask(''), g = a.j.games.find(x => x.sport === 'nba'); ok('first ask: the games', a.r.status === 200 && a.j.games.length >= 6 && g.sides[0].fair > 0.3 && g.live === true, a.t.length + ' bytes'); ok('nothing about credits, errors or accounts', !/credits|"used"|errs|owner|"me"/.test(a.t)); ok('never cached on the way', a.r.headers.get('cache-control') === 'no-store');
  const b = await ask('&v=' + a.j.v); ok('same version: told "same", no games', b.j.same === true && !b.j.games && b.t.length < 400, b.t.length + ' bytes'); ok('with fresh ages and the server\'s clock', b.j.oa.nba > 0 && b.j.ra.nba > 0 && b.j.now === Date.now());
  await run(20000); const c = await ask('&v=' + a.j.v); ok('new prices: the games again', !c.j.same && c.j.v !== a.j.v && c.j.games.length > 0); let n = 0; for (let i = 0; i < 260; i++) if ((await ask('&v=x')).r.status === 429) n++; ok('one address is held to 240 a minute', n >= 20, n);
  // EV itself is untouched: fair is still the books' weighted average with the margin taken out.
  { const s = S0(c.j.games.find(x => x.sport === 'nba' && !x.kind)); ok('fair and EV worked out as before', Math.abs(s.f - s.want) < 0.002 && Math.abs(s.ev - (s.f / s.price - 1)) < 1e-9, s.f.toFixed(4)); }
  { W.locked = true; await run(20000); const S = await run(4 * MIN); ok('only locked markets left: one Real read a minute, no odds bought', S.readsMin.nba <= 1.1 && S.calls.length === 0, JSON.stringify([S.readsMin.nba, S.calls.length])); W.locked = false; }
  { for (const sp of ['nba', 'nhl', 'ncaam']) W.closed.add(sp); await run(3 * MIN); ok('everything closed: pauses until 7:15am ET', JSON.parse(KV.m.get('pred_pause_v1')).until > Date.now()); const S = await run(3 * MIN); ok('and then nothing is asked for or saved', S.reads.length === 0 && S.calls.length === 0 && S.kvN === 0, JSON.stringify([S.reads.length, S.calls.length, S.kvN])); }
}
function S0(g) { const bk = g.sources[0].bk, wt = bk.reduce((a, b) => a + b.w, 0); return { f: g.sides[0].fair, ev: g.sides[0].ev, price: g.sides[0].price, want: bk.reduce((a, b) => a + b.w * b.p[0], 0) / wt }; }
if (!SRC) console.log(bad ? bad + ' FAILED' : 'all good'); process.exit(bad ? 1 : 0);
