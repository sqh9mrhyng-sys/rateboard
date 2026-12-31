/* Polls, from open to closed to settled (2026-12-22). Run from the repo root:  node server/tests/polls-lifecycle.mjs
   Real and The Odds API are faked (fetch is replaced), the database is a temporary one, and the clock is moved by hand,
   so nothing here touches the site or Real. With the pre-2026-12-22 polls.js given as an argument it also compares
   every price and every pick with that version on the same input. */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
import { D1, KV, caches, HTMLRewriter } from '../shims.mjs';
globalThis.caches = caches; globalThis.HTMLRewriter = HTMLRewriter;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'polls-'));
let ok = 0, bad = 0; const is = (what, got, want = true) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) ok++; else { bad++; console.log('FAIL', what, '\n   got ', g, '\n   want', w); } };

// Clock: starts Tue Dec 22 2026, 6:00pm ET.
const T = Date.parse('2026-12-22T23:00:00Z'), MIN = 60000; let clock = T; Date.now = () => clock; const at = m => new Date(T + m * MIN).toISOString();
const env = { RATEBOARD_DB: new D1(path.join(DIR, 'rateboard.db')), RATEBOARD_KV: new KV(path.join(DIR, 'kv.db')), RS_AUTH_TOKEN: 'fake', ODDS_API_KEY: 'fake', POLLS_PACE_MS: 0 }, kv = env.RATEBOARD_KV, db = env.RATEBOARD_DB;

/* ---------- fake Real and fake sportsbooks ---------- */
const R = { polls: {}, posts: {}, mode: 'ok', reads: [], calls: 0 };
const poll = (id, gid, sp, H, A, o = {}) => { R.polls[id] = { id, sport: sp, day: '2026-12-22', locksAt: at(60), homeTeamKey: H, awayTeamKey: A, homeTeamId: gid * 10 + 1, awayTeamId: gid * 10 + 2, isOnThisDayEligible: true, winningPollOptionId: null, isPush: false, showSpread: false, pointSpread: null, additionalInfo: { type: 'gamewinner' },
    options: [{ id: id * 10 + 1, label: A, count: 5, odds: null, isLocked: false, additionalInfo: { teamId: gid * 10 + 2 } }, { id: id * 10 + 2, label: H, count: 9, odds: null, isLocked: false, additionalInfo: { teamId: gid * 10 + 1 } }], userSecret: 'no', ...o };
  (R.posts[gid] = R.posts[gid] || []).push({ id: 900000 + id, header: o.header || null, pollsLockAt: R.polls[id].locksAt, additionalInfo: { pollId: id, type: R.polls[id].additionalInfo.type, isMidgame: !!R.polls[id].additionalInfo.isMidgame, isAnytimePlay: !!R.polls[id].additionalInfo.isAnytimePlay } }); return R.polls[id]; };
const total = (line, extra) => ({ additionalInfo: { type: 'totaloverunder', overUnderAmount: line, ...extra } });
const ou = (id, a = {}) => [{ id: id * 10 + 1, label: 'Over', count: 1, odds: null, additionalInfo: { over: true }, ...a }, { id: id * 10 + 2, label: 'Under', count: 1, odds: null, additionalInfo: { over: false }, ...a }];
const EV = [['nba', 1, 'Boston Celtics', 'New York Knicks', 60, 1.6, 2.5, -4.5, 224.5], ['nba', 2, 'Denver Nuggets', 'Los Angeles Lakers', -60, 1.5, 2.8, -6.5, 230.5], ['nba', 3, 'Miami Heat', 'Chicago Bulls', 90, 1.9, 1.95, -1.5, 215.5], ['nba', 4, 'Phoenix Suns', 'Utah Jazz', 330, 1.4, 3.1, -7.5, 228.5]];
let price = 0;   // moves the books' prices, to prove a frozen prediction doesn't follow
const odds = () => EV.map(([, n, h, a, m, dh, da, sp, tot]) => ({ id: 'ev' + n, home_team: h, away_team: a, commence_time: at(m), bookmakers: ['pinnacle', 'draftkings'].map((k, i) => ({ key: k, markets: [
  { key: 'h2h', outcomes: [{ name: h, price: dh + price + i * 0.02 }, { name: a, price: da }] }, { key: 'spreads', outcomes: [{ name: h, price: 1.91, point: sp }, { name: a, price: 1.95, point: -sp }] }, { key: 'totals', outcomes: [{ name: 'Over', price: 1.87, point: tot }, { name: 'Under', price: 1.98, point: tot }] }] })) }));
globalThis.fetch = async u => { u = String(u); const J = (j, s = 200) => new Response(JSON.stringify(j), { status: s });
  if (u.includes('api.the-odds-api.com')) { if (u.includes('/events/')) return J({ bookmakers: [{ key: 'pinnacle', markets: [{ key: 'player_points', outcomes: [['Jayson Tatum', 27.5, 1.8, 2.0], ['Jaylen Brown', 22.5, 1.9, 1.9]].flatMap(([d, p, o, un]) => [{ name: 'Over', description: d, point: p, price: o }, { name: 'Under', description: d, point: p, price: un }]) }] }] }); return J(u.includes('basketball_nba') ? odds() : []); }
  R.calls++; if (R.mode === 'net') throw new Error('fetch failed'); if (R.mode === '429') return J({}, 429); if (R.mode === '500') return J({}, 500); if (R.mode === 'null') return new Response('null'); if (R.mode === 'junk') return new Response('<html>');
  let m; if ((m = /polls\/(\d+)$/.exec(u))) { R.reads.push(Number(m[1])); const p = R.polls[m[1]]; return p ? J({ poll: p }) : J({}, 404); } if ((m = /games\/(\d+)\/sport/.exec(u))) return J({ posts: R.posts[m[1]] || [] }); return J({}, 404); };

const P = await import(pathToFileURL(path.join(ROOT, 'functions/api/polls.js')).href), A = await import(pathToFileURL(path.join(ROOT, 'lib/pollsarc.js')).href), SW = await import(pathToFileURL(path.join(ROOT, 'functions/api/swaps.js')).href);
const rq = (q, h = {}) => SW.onRequest({ request: new Request('https://raxacademy.app/api/swaps?' + q, { headers: { 'cf-connecting-ip': '9.9.9.' + (rq.n = (rq.n || 0) % 250 + 1), ...h } }), env, waitUntil: () => {} });
// The page's answers go through the real op, signed out. The shared copy is let expire first.
const view = async q => { clock += 5001; const r = await rq(q); if (r.status !== 200) throw new Error(q + ' ' + r.status); return r.json(); };
const live = () => view('op=polls&view=live'), day = () => view('op=polls'), closed = (q = '') => view('op=pollsclosed' + q);
const ids = L => L.map(r => r.id).sort((a, b) => a - b), one = (L, id) => L.find(r => r.id === id);
const tick = async (min = 1) => { clock += min * MIN; await kv.delete('polls_lock'); return P.pollsTick(env); };

// Real's saved schedules, in the shape realDays reads them.
{ const games = { 1: ['BOS', 'NY', 60], 2: ['DEN', 'LAL', -60], 3: ['MIA', 'CHI', 90], 4: ['PHX', 'UTAH', 330] }, t = {};
  for (const [g, [h, a, m]] of Object.entries(games)) for (const [k, o, side, n] of [[h, a, 'home', 1], [a, h, 'away', 2]]) { t[g * 10 + n] = { id: g * 10 + n, k }; await kv.put(`real_sched_v1_nba_${g * 10 + n}`, JSON.stringify({ at: clock, k, season: 2026, g: [[at(m), o, 0, side, Number(g), 0]] })); }
  const src = fs.readFileSync(path.join(ROOT, 'functions/api/swaps.js'), 'utf8'), key = /async function realTeamsFor\(env, sp, step\) \{[\s\S]{0,200}?key = ([^,;]+)/.exec(src);
  await kv.put(new Function('sp', 'return ' + key[1])('nba'), JSON.stringify({ at: clock, t, done: [], complete: true })); }

/* ---------- the polls ---------- */
poll(101, 1, 'nba', 'BOS', 'NY');                                                                  // closes at tip-off, the ordinary way
poll(102, 1, 'nba', 'BOS', 'NY', { showSpread: true, pointSpread: -5.5, spreadDisplay: 'BOS -5.5' });   // ends as a push
poll(103, 1, 'nba', 'BOS', 'NY', { ...total(224.5), options: ou(103) });                           // closed early by Real
poll(104, 1, 'nba', 'BOS', 'NY', { header: 'Will there be overtime?', additionalInfo: { type: 'other' }, options: [{ id: 1041, label: 'Yes', count: 1 }, { id: 1042, label: 'No', count: 1 }] });
poll(105, 1, 'nba', 'BOS', 'NY', { header: '25+ points', additionalInfo: { type: 'player', isMostStat: true, stat: 'points', threshold: 25 }, options: [{ id: 1051, label: 'Jayson Tatum', count: 3 }, { id: 1052, label: 'Jaylen Brown', count: 3 }] });
poll(201, 2, 'nba', 'DEN', 'LAL', { ...total(230.5, { isMidgame: true }), options: ou(201), locksAt: at(12) });   // in-game, its own lock time
poll(202, 2, 'nba', 'DEN', 'LAL', { header: 'Who wins the 4th?', additionalInfo: { type: 'other', isMidgame: true }, locksAt: null });   // in-game, no lock time given
poll(301, 3, 'nba', 'MIA', 'CHI', { locksAt: at(90) });                                            // paused, then moved later
poll(401, 4, 'nba', 'PHX', 'UTAH', { locksAt: at(330) });                                          // 11:30pm ET game, settled after midnight

await tick(0); await tick(1);
{ const l = await live(), d = await day(); is('all open polls listed for a signed-out visitor', ids(l.live), [101, 102, 103, 104, 105, 201, 202, 301, 401]);
  is('classes', l.live.filter(r => r.cls === 'ingame').map(r => r.id).sort(), [201, 202]); is('server order is closing soonest, unknown last', [l.live[0].id, l.live.at(-1).id], [201, 202]);
  const g = one(l.live, 201); is('in-game poll: no price, said plainly', [g.none, g.best, g.sides.every(s => s.p == null), g.game.k], ['live', null, true, 'started']);
  is('pregame status and price', [one(l.live, 101).game.k, !!one(l.live, 101).best, one(l.live, 104).none], ['before', true, 'market']);
  is('3rd OTD and Karma for a guest', [d.otd.length > 0, d.karma.length, d.players.length, !!d.error], [true, 8, 1, false]); is('no per-member data', /user|token|secret/i.test(JSON.stringify([l, d])), false);
  const again = await rq('op=polls&view=live&v=' + l.v), j = await again.json(); is('unchanged answer is tiny', [j.same, JSON.stringify(j).length < 80], [true, true]);
  R.polls[104].options[0].count = 999; is('writes are refused', (await SW.onRequest({ request: new Request('https://raxacademy.app/api/swaps?op=polls', { method: 'POST', body: '{}' }), env, waitUntil: () => {} })).status !== 200); }
{ const n0 = R.calls; await Promise.all(Array.from({ length: 50 }, () => rq('op=polls&view=live'))); is('visitors never cause a call to Real', R.calls, n0); }

// Watch pace: in-game about every minute, a far-off pregame poll not again for 15.
{ R.reads = []; for (let i = 0; i < 5; i++) await tick(1); const n = id => R.reads.filter(x => x === id).length; is('in-game read every minute, pregame left alone', [n(201), n(202), n(101), n(401)], [5, 5, 0, 0]); }

// Failures of every kind change nothing.
clock = T + 7 * MIN;
for (const m of ['net', '500', 'null', 'junk']) { R.mode = m; await tick(0.5); R.mode = 'ok'; const l = await live(); is(`${m}: nothing closes`, l.live.length, 9); is(`${m}: nothing archived`, (await closed()).items.length, 0); }
{ R.mode = '429'; const n0 = R.calls; await tick(1.9); is('429: one call, then stop', R.calls - n0, 1); await tick(0.1); is('429: waits before trying again', R.calls - n0, 1); R.mode = 'ok'; is('429: nothing closes', (await live()).live.length, 9); }

// In-game poll passes its own lock time (6:12pm): off the active list at once, before any tick.
clock = T + 12 * MIN + 1000; { const l = await (await rq('op=polls&view=live&_=1')).json(); is('in-game poll gone the moment it locks', ids(l.live).includes(201), false); is('game going on does not close the other one', ids(l.live).includes(202)); is('gone from Karma too', ids((await day()).karma).includes(201), false); }
await tick(1); { const c = (await closed()).items; is('in-game poll in Closed', [c.length, c[0].id, c[0].cls, c[0].closedSrc, c[0].closedAt === T + 12 * MIN, c[0].result], [1, 201, 'ingame', 'lock time', true, 'pending']); }

// Closed early by Real, before its lock time; and one paused.
const before = await A.snapGet(db, 103, 1); is('prediction kept while open', [before.frozen, before.pick != null], [0, true]);
R.polls[103].isClosed = true; for (const o of R.polls[301].options) o.isLocked = true; clock = T + 30 * MIN; await tick(1); price = 0.3; clock += 21 * MIN; await tick(0);
{ const l = await live(), c = (await closed()).items; is('early close leaves the active list', ids(l.live).includes(103), false); is('early close: seen, not guessed', [one(c, 103).closedSrc, one(c, 103).closedAt < T + 60 * MIN, one(c, 103).cls], ['seen', true, 'pregame']);
  is('paused is not closed', [one(l.live, 301).life, one(c, 301) || null], ['suspended', null]); is('paused is not in Karma or OTD', (d => [...d.otd, ...d.karma].some(r => r.id === 301))(await day()), false);
  const s = await A.snapGet(db, 103, 1), now101 = await A.snapGet(db, 101, 1); is('the books moved: open poll follows, closed one is frozen', [s.pickP === before.pickP, s.frozen, s.takenAt === before.takenAt, now101.pickP !== null && now101.frozen], [true, 1, true, 0]);
  is('late write ignored', [await A.snapWrite(db, { pid: 103, round: 1, takenAt: clock, pick: 'x', pickP: 0.99, opts: [] }), (await A.snapGet(db, 103, 1)).pickP], [0, before.pickP]);
  for (const q of ["UPDATE poll_snap SET pickP=0.99 WHERE pid=103", "DELETE FROM poll_snap WHERE pid=103"]) { let e = null; try { await db.prepare(q).run(); } catch (x) { e = x.message; } is('database refuses: ' + q.slice(0, 6), /frozen/.test(e || '')); } }

// Tip-off at 7:00pm: the pregame ones lock together. The paused one opens again later with a later lock time.
clock = T + 60 * MIN + 500; { const l = await live(); is('pregame polls close at their lock time', ids(l.live), [202, 301, 401]); }
for (const o of R.polls[301].options) o.isLocked = false; R.polls[301].locksAt = at(95); await tick(1);
{ const c = await closed(), l = await live(); is('same closing time: a steady order', c.items.slice(0, 4).map(r => r.id).sort(), [101, 102, 104, 105]); is('open again after a pause, new lock time', [one(l.live, 301).life, one(l.live, 301).lockAt], ['open', at(95)]); is('delayed start: still a pregame poll', one(l.live, 301).cls, 'pregame'); }

// Reopened: closed at its lock time, then Real moves the time later.
const p101 = R.polls[101]; p101.locksAt = at(80); clock = T + 71 * MIN; await tick(1);
{ const l = await live(), c = await closed(); is('reopened poll is active again', [ids(l.live).includes(101), !!one(c.items, 101)], [true, false]); const h = await db.prepare('SELECT round, reopenedAt FROM poll_closed WHERE pid=101').all(); is('its first closing stays on record', [h.results.length, !!h.results[0].reopenedAt], [1, true]); }
clock = T + 81 * MIN; await tick(1); is('and closes again as round 2', (await closed()).items.find(r => r.id === 101).round, 2);

// Results. Failures while waiting don't settle anything either.
R.mode = '500'; await tick(15); R.mode = 'ok'; is('still pending after a failed read', one((await closed()).items, 102).result, 'pending');
R.polls[102].isPush = true; p101.winningPollOptionId = 1012; R.polls[103].winningPollOptionId = 1031; R.polls[104].winningPollOptionId = 1042; R.polls[105].winningPollOptionId = 1051; R.polls[201].winningPollOptionId = 2012; R.polls[202].winningPollOptionId = 2021;
for (let i = 0; i < 12; i++) await tick(16);
{ const c = await closed('&n=50'), g = id => one(c.items, id), s101 = await A.snapGet(db, 101, 2); is('push', [g(102).result, g(102).correct], ['push', null]); is('settled, scored from the frozen pick', [g(101).result, g(101).winner, g(101).correct], ['settled', 'BOS', s101.pick === '1012']);
  is('no pick, no score', [g(104).result, g(104).pred.pick, g(104).correct], ['settled', null, null]); is('player poll: list kept, not scored', [g(105).winner, (g(105).pred.props || [])[0] && g(105).pred.props[0][0], g(105).correct], ['Jayson Tatum', 'Jayson Tatum', null]);
  is('settled early with no lock time: closing time is when it was seen', [g(202).closedSrc, g(202).result], ['seen', 'settled']); const h = await db.prepare('SELECT COUNT(*) AS n FROM poll_closed WHERE correct IS NOT NULL AND reopenedAt IS NULL').first(); is('hit rate counts settled picks only', c.hits.reduce((a, x) => a + x.n, 0), h.n); is('start date given', c.since, T);
  console.log('scored:', c.items.filter(r => r.correct != null).map(r => `${r.id} ${r.pred.pick} -> ${r.winner} ${r.correct}`).join(', ')); }

// Midnight ET (T + 6h): last night's late game closes at 11:30pm and settles the next day.
{ const d0 = new Date(clock).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }); is('before midnight', d0, '2026-12-22'); poll(402, 4, 'nba', 'PHX', 'UTAH', { header: 'Next to score 10?', additionalInfo: { type: 'other', isMidgame: true }, locksAt: at(400) }); clock = T + 331 * MIN; await tick(1); await tick(15);
  clock = T + 372 * MIN; await tick(1); is('after midnight: last night\'s in-game poll still open', ids((await live()).live), [402]); R.polls[401].winningPollOptionId = 4012; clock = T + 401 * MIN; await tick(1); R.polls[402].winningPollOptionId = 4021; for (let i = 0; i < 6; i++) await tick(45);
  clock += 24 * 60 * MIN; await tick(1); const c = (await closed('&n=50')).items; is('settled after midnight', [one(c, 401).result, one(c, 402).result, one(c, 402).cls], ['settled', 'settled', 'ingame']); }
// Never answered: looked up less and less, and given up after 7 days.
{ await db.prepare("UPDATE poll_closed SET result='pending', nextAt=? WHERE pid=104").bind(clock).run(); R.polls[104].winningPollOptionId = null; const n0 = R.reads.length; for (let i = 0; i < 40; i++) await tick(360); const w = one((await closed('&n=50')).items, 104); is('given up after 7 days, said so', [w.result, w.waiting], ['pending', false]); is('few reads while waiting', R.reads.slice(n0).filter(x => x === 104).length < 32); }

// Field names only on the health page.
{ const st = JSON.parse(await kv.get('polls_stat')); is('shape has the close fields, no values, nothing about people', [st.shape.poll.includes('locksAt'), st.shape.option.includes('isLocked'), st.shape.close.isPush, /secret/i.test(JSON.stringify(st.shape))], [true, true, ['boolean'], false]); is('no errors in the ticks', [st.err || null, st.arcErr || null, st.snapErr || null], [null, null, null]); }

/* ---------- paging, filters, ties ---------- */
{ await A.arcReady(db); const base = Date.parse('2027-02-01T12:00:00Z'); clock = base + 86400000 * 3;
  for (let i = 0; i < 137; i++) await A.closeWrite(db, { pid: 5000 + i, round: 1, day: '2027-02-01', sp: i % 3 ? 'nba' : 'nhl', cls: i % 2 ? 'ingame' : 'pregame', gid: 1, teams: 'A @ B', q: 'Winner', kind: 'gamewinner', opts: [], closedAt: base + Math.floor(i / 10) * MIN, closedSrc: 'lock time', seenAt: base, words: i === 77 ? 'Vegas Golden Knights Zürich' : 'Other' });
  const seen = []; let cur = null, pages = 0; do { const j = await closed('&n=20&from=2027-02-01' + (cur ? '&cur=' + cur : '')); seen.push(...j.items); cur = j.next; pages++; if (pages === 2) await A.closeWrite(db, { pid: 9000, round: 1, day: 'x', sp: 'nba', cls: 'pregame', opts: [], closedAt: base + 86400000, seenAt: base, words: 'new' }); } while (cur);
  is('paging: all, once each, newest first, a new closing in between disturbs nothing', [seen.length, new Set(seen.map(r => r.k)).size, seen.every((r, i) => !i || r.closedAt < seen[i - 1].closedAt || (r.closedAt === seen[i - 1].closedAt && r.k < seen[i - 1].k))], [137, 137, true]);
  is('page size capped', (await closed('&n=5000')).items.length, 50); is('sport and class', (await closed('&n=50&sport=nhl&cls=ingame')).items.every(r => r.sp === 'nhl' && r.cls === 'ingame'));
  is('search', [(await closed('&q=golden+kni')).items.map(r => r.id), (await closed('&q=zurich')).items.length, (await closed('&q=%22%27)%20OR%20*')).items.length], [[5077], 1, 0]); is('dates are Eastern days', [(await closed('&from=2027-02-01&to=2027-02-01&n=50')).items.length, (await closed('&from=2027-02-02&to=2027-02-02')).items.length, (await closed('&from=2027-02-03')).items.length], [50, 1, 0]);
  const plan = db.raw.prepare('EXPLAIN QUERY PLAN SELECT * FROM poll_closed c WHERE c.reopenedAt IS NULL AND c.sp=? AND (c.closedAt, c.id) < (?, ?) ORDER BY c.closedAt DESC, c.id DESC LIMIT 21').all('nba', 1, 1).map(r => r.detail).join(' | '); is('uses an index, no sort', [/USING INDEX/.test(plan), /TEMP B-TREE/.test(plan)], [true, false]); }

// The page as the server sends it, for each tab.
{ const html = fs.readFileSync(path.join(ROOT, 'polls.html'), 'utf8'); clock += 5001; const c = await P.pollsPage(env, html, 'closed'); is('closed polls written into the page', [/Loading…<\/p><\/div><button/.test(c), (c.split('id="more"')[0].match(/class="pc"/g) || []).length], [false, 20]); is('tab marked', /data-t="closed" aria-pressed="true"/.test(c) && /data-t="otd" aria-pressed="false"/.test(c)); }

/* ---------- in-game polls that are only open a few minutes (2026-12-30) ----------
   24 games on at once; each posts one poll at a random minute, open for 3 minutes. Every one has to be on the page while it can still be
   answered, within 40 calls a minute. Read every 10 minutes, as before, most had closed before they were seen. */
{ const N0 = Date.parse('2026-12-29T00:30:00Z'), day2 = '2026-12-28', G = {}, KEYS = Object.keys((await import(pathToFileURL(path.join(ROOT, 'lib/teams.js')).href)).ODDS_TEAMS.nba);
  clock = N0; for (const k in R.polls) delete R.polls[k]; for (const k in R.posts) delete R.posts[k];
  for (let i = 0; i < 24; i++) { G[500 + i] = { sp: 'nba', gid: 500 + i, at: new Date(N0 - 60 * MIN).toISOString(), home: KEYS[0], away: KEYS[1], postsAt: N0 - 60 * MIN }; R.posts[500 + i] = []; }
  G[600] = { sp: 'nba', gid: 600, at: new Date(N0 - 100 * MIN).toISOString(), fin: 1, postsAt: N0 - 5 * MIN };
  await kv.put('polls_v1_' + day2, JSON.stringify({ day: day2, games: G, polls: {}, gamesAt: N0 })); await kv.put('polls_v1_2026-12-29', JSON.stringify({ day: '2026-12-29', games: {}, polls: {}, gamesAt: N0 }));
  const open = {}, shown = new Set(); let most = 0; const seenAt = {}; let s600 = 0; const f0 = globalThis.fetch; globalThis.fetch = async (u, o) => { if (String(u).includes('games/600/')) s600++; return f0(u, o); };
  for (let m = 0; m < 20; m++) { clock = N0 + m * MIN; for (let i = 0; i < 24; i++) if ((i * 7) % 16 === m) { const id = 8000 + i; poll(id, 500 + i, 'nba', 'BOS', 'NY', { day: day2, header: 'Next basket', additionalInfo: { type: 'midgame', isMidgame: true }, locksAt: new Date(clock + 3 * MIN).toISOString() }); open[id] = m; }
    const n0 = R.calls; await tick(0); most = Math.max(most, R.calls - n0); const l = await live(); for (const r of l.live) if (r.cls === 'ingame') { shown.add(r.id); seenAt[r.id] ??= m - open[r.id]; } if (m === 3) is('says how many games are on', l.counts.playing, 24); }
  globalThis.fetch = f0; is('every short in-game poll shows while it is open', [Object.keys(open).length, shown.size], [24, 24]); is('at the latest 2 minutes after Real posts it', Math.max(...Object.values(seenAt)) <= 2); is('never more than 40 calls a minute', most <= 40); is('a finished game is not read every minute', s600 <= 2); console.log('in-game: most calls in a minute', most, 'latest shown', Math.max(...Object.values(seenAt)), 'min'); }

/* ---------- same prices as before ---------- */
if (process.argv[2]) { const O = await import(pathToFileURL(path.resolve(process.argv[2])).href), mk = d => ({ ...env, RATEBOARD_DB: new D1(path.join(DIR, d + '.db')), RATEBOARD_KV: new KV(path.join(DIR, d + '-kv.db')) }), e1 = mk('old'), e2 = mk('new');
  const real0 = globalThis.setTimeout; price = 0; clock = T; for (const k in R.polls) delete R.polls[k]; for (const k in R.posts) delete R.posts[k];
  let n = 0; for (const [, g, , , m, , , sp, tot] of EV) { if (m < 0) continue; const [H, W] = { 1: ['BOS', 'NY'], 3: ['MIA', 'CHI'], 4: ['PHX', 'UTAH'] }[g];
    const mult = o => o.map((x, i) => ({ ...x, odds: i ? '-125' : '+140' })); const id = () => 700 + ++n, lk = { locksAt: at(m) };
    poll(id(), g, 'nba', H, W, lk); for (const s of [sp, sp - 1, sp + 2, -sp, 11.5]) poll(id(), g, 'nba', H, W, { ...lk, showSpread: true, pointSpread: s, spreadDisplay: `${H} ${s}` }); for (const l of [tot, tot + 3, tot - 6.5]) { const i = id(); poll(i, g, 'nba', H, W, { ...lk, ...total(l), options: ou(i) }); const k = id(); poll(k, g, 'nba', H, W, { ...lk, ...total(l), options: mult(ou(k)) }); }
    poll(id(), g, 'nba', H, W, { ...lk, header: '1st half total', ...total(110.5) }); for (const t of [20, 25, 30]) poll(id(), g, 'nba', H, W, { ...lk, additionalInfo: { type: 'player', isMostStat: true, stat: 'points', threshold: t }, options: [{ id: 1, label: 'Jayson Tatum', count: 1 }] }); }
  for (const e of [e1, e2]) for (const k of (await kv.list({ prefix: 'real' })).keys) await e.RATEBOARD_KV.put(k.name, await kv.get(k.name));
  globalThis.setTimeout = (f, ms, ...a) => real0(f, Math.min(ms || 0, 1), ...a);   // the old one's 0.8 s waits
  for (let i = 0; i < 4; i++) for (const [M, e] of [[O, e1], [P, e2]]) { clock = T + i * MIN; await e.RATEBOARD_KV.delete('polls_lock'); await M.pollsTick(e); }
  globalThis.setTimeout = real0; const strip = v => JSON.parse(JSON.stringify(v, (k, x) => ['away', 'life', 'at'].includes(k) ? undefined : x && typeof x === 'object' && 'mult' in x && 'id' in x ? { ...x, id: undefined } : x));
  const a = strip(await O.pollsView(e1, '2026-12-22')), b = strip(await P.pollsView(e2, '2026-12-22')), S1 = JSON.parse(await e1.RATEBOARD_KV.get('polls_v1_2026-12-22')), S2 = JSON.parse(await e2.RATEBOARD_KV.get('polls_v1_2026-12-22'));
  is('same polls read', Object.keys(S1.polls).length === n && Object.values(S2.polls).filter(x => x.opts).length === n); const pr = S => Object.values(S.polls).map(x => [x.id, x.price && { P: x.price.P, b: x.price.books, h: x.price.how }, x.props && x.props.list, !!x.noMatch, !!x.partial]);
  is('parity: every raw price, to the last digit', pr(S2), pr(S1)); for (const k of ['otd', 'karma', 'players', 'noLines', 'counts']) is('parity: ' + k, b[k], a[k]);
  console.log(`parity: ${n} polls, ${Object.values(S1.polls).filter(x => x.price).length} priced, ${a.karma.filter(r => r.best).length} picks, ${a.players.length} player lists compared`); }

console.log(`${ok} passed, ${bad} failed`); fs.rmSync(DIR, { recursive: true, force: true }); process.exit(bad ? 1 : 0);
