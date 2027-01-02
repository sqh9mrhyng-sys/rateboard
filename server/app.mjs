/* Rax Academy on its own server (2026-11-12, moving off Cloudflare Pages).
   Serves the site's pages and runs the same /api functions, with the
   Cloudflare pieces swapped for local ones (shims.mjs). Every minute it does
   what the old cron Worker did. Settings come from the environment
   (/opt/rax/.env, loaded by systemd): RS_AUTH_TOKEN, RS_MARKET_TOKEN,
   RS_SWAP_TOKEN, PORT, DATA_DIR. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { D1, KV, caches, HTMLRewriter } from './shims.mjs';
import { heavyLine } from './heavyline.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/* Roles (2026-11-12: one process meant a long database job froze every page
   for up to 25 seconds): 'web' processes answer members on PORT; one 'jobs'
   process runs the bot and the collectors on JOBS_PORT, so its heavy work
   never holds up a page. */
const ROLE = process.env.ROLE || 'all';
const JOBS_PORT = Number(process.env.JOBS_PORT || 8788), HEAVY_PORT = Number(process.env.HEAVY_PORT || 8789);
const PORT = ROLE === 'jobs' ? JOBS_PORT : ROLE === 'heavy' ? HEAVY_PORT : Number(process.env.PORT || 8787);
/* Big database reads (game log, plays, pack data, OTD, projections, boost
   plans) go to a 'heavy' process (2026-11-13): each runs for seconds and holds
   its process, so on the web processes they froze every page behind them. */
const HEAVY_RAX = /[?&](gamelog|plays|tags|tagview|golf|market)=/;
const HEAVY_OPS = new Set(['g16', 'otdpool', 'games', 'boosttop', 'boostplan', 'boostdays', 'projections', 'tagview', 'packstoday', 'legboosts', 'search', 'passcounts', 'wantcounts', 'census', 'checkup', 'whynot', 'late', 'bestpack']);   // checkup and whynot (2026-12-29): 8-13 seconds of reading that stopped a web process; late (2027-01-01): a whole matching run, 14-27 seconds, its lock is in the database
/* The projections list is only a saved copy read from memory, so every web process answers it itself (2026-12-22: it
   queued behind the heavy process's big reads and the page sat blank). One player's breakdown and the rebuild stay heavy. */
const isHeavy = u => { if (/[?&]op=projections(&|$)/.test(u) && !/[?&](pid|refresh|kick)=/.test(u)) return false; if (u.startsWith('/api/rax')) return HEAVY_RAX.test(u) && !/[?&]market=(me|post|offer)/.test(u);
  if (u.startsWith('/api/swaps')) { const m = /[?&]op=([a-z0-9]+)/.exec(u); return !!(m && HEAVY_OPS.has(m[1])); } return false; };
const DATA = process.env.DATA_DIR || '/opt/rax/data';
fs.mkdirSync(DATA, { recursive: true });

globalThis.caches = caches;
globalThis.HTMLRewriter = HTMLRewriter;

const env = {
  RATEBOARD_DB: new D1(path.join(DATA, 'rateboard.db')),
  RATEBOARD_KV: new KV(path.join(DATA, 'kv.db')),
  MINE_DB: new D1(path.join(DATA, 'mine.db')),   // My Analytics (2026-12-22): Dennis's own history, in a file of its own
  VISITS_DB: new D1(path.join(DATA, 'visits.db')),   // visitor numbers (2026-12-30), lib/visits.js: read only by Dennis on /numbers
  CENSUS_DB: new D1(path.join(DATA, 'census.db')),   // Pass counts (2026-12-27): who holds each pass, rebuilt by every count, read only by Dennis
  RS_AUTH_TOKEN: process.env.RS_AUTH_TOKEN,
  /* Accounts. .env: RS_SWAP_TOKEN = @raxacademy.app (the first bot), RS_MARKET_TOKEN = @rax.academy.
     Dennis, 2026-12-28: swap DMs are back on @raxacademy.app, and that is all it does (RS_DM_TOKEN, lib/swapdm.js), so no
     read ever slows a DM. @rax.academy keeps the reads it took over on 2026-11-27 (scans, bios, lookups) and has Bulk,
     Predictions reads and market pulls back (about 27 a minute). RS_SWAP_TOKEN keeps its value here on purpose: swap page links are signed with it. */
  RS_DM_TOKEN: process.env.RS_SWAP_TOKEN,
  RS_MARKET_TOKEN: process.env.RS_MARKET_TOKEN,
  RS_SWAP_TOKEN: process.env.RS_MARKET_TOKEN,
  ODDS_API_KEY: process.env.ODDS_API_KEY,
  // Free data keys (2026-12-11): CollegeFootballData, API-Football, BALLDONTLIE. Dennis adds them to /opt/rax/.env.
  CFBD_KEY: process.env.CFBD_KEY, API_FOOTBALL_KEY: process.env.API_FOOTBALL_KEY, BALLDONTLIE_KEY: process.env.BALLDONTLIE_KEY,
  /* Members' own Real tokens for their Predictions portfolio sync (2026-11-18): Dennis types
     RS_AUTH_TOKEN_<SITEUSERNAME>=... into /opt/rax/.env. Read-only use (open positions, their trades). */
  RS_USER_TOKENS: Object.fromEntries(Object.entries(process.env).filter(([k, v]) => /^RS_AUTH_TOKEN_./.test(k) && v).map(([k, v]) => [k.slice(14).toLowerCase(), v])),   // The Odds API (Dennis, 2026-11-16) - typed into /opt/rax/.env, never in the code
};
/* ESPN gate (2026-12-04). ESPN has refused this server (403) since Dec 2 - most likely for how often we were asking:
   schedules for several days per sport, team pages, scoreboards, a dozen pages at a time on every prewarm. Every
   ESPN call from any process goes through here:
   - a 403 or 429 pauses all ESPN calls from every process (30 minutes, doubling up to 6 hours while it keeps
     refusing); paused calls get a 503 back at once and the callers fall back to their saved copies
   - each process may make at most 40 ESPN calls per 10 minutes; past that it's a 503 too
   - after a pause, one call goes through to see whether we're let back in
   Counts and the pause are on health (espnGate). */
const ESPN_RE = /^https?:\/\/[^/]*espn\.com\//i, ESPN_MAX = 40, ESPN_WIN = 10 * 60000;
const espnLog = [], espnSt = { ok: 0, refused: 0, held: 0, capped: 0, err: 0, last: null };
let espnHold = { until: 0, step: 0 }, espnHoldRead = 0, espnProbe = false;
const espnKV = () => env.RATEBOARD_KV;
async function espnHoldNow() {
  if (Date.now() - espnHoldRead > 15000) { espnHoldRead = Date.now(); try { const v = JSON.parse((await espnKV().get('espn_gate_v1')) || 'null'); if (v) espnHold = v; } catch (e) {} }
  return espnHold;
}
// One process clears expired saved values (server/shims.mjs, startCleaner).
if (ROLE === 'jobs' || ROLE === 'all') env.RATEBOARD_KV.startCleaner(m => { try { fs.appendFileSync(path.join(DATA, 'server-events.log'), `${new Date().toISOString()} ${ROLE} ${m}\n`); } catch (e) {} });
const fetch0 = globalThis.fetch;
globalThis.fetch = async function (input, init) {
  const u = typeof input === 'string' ? input : (input && input.url) || String(input);
  /* No call to another site may wait for ever (2026-12-30: an answer from Real that stopped half way held a swaps run for 19
     minutes, and stuck odds reads left old prices up). 2 minutes for the whole answer, unless the caller set its own limit. */
  if (!ESPN_RE.test(u)) return fetch0(input, /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])[:/]/i.test(u) || (init && init.signal) || (input && typeof input === 'object' && input.signal && !(input instanceof URL)) ? init : { ...init, signal: AbortSignal.timeout(/anthropic\.com/.test(u) ? 300000 : 120000) });
  const h = await espnHoldNow(), now = Date.now();
  if (h.until > now) { espnSt.held++; return new Response('ESPN paused', { status: 503 }); }
  if (h.until && h.until <= now) {
    // One test call for the whole server after a pause, not one per process (2026-12-09).
    if (espnProbe) { espnSt.held++; return new Response('ESPN paused', { status: 503 }); }
    try { if (await espnKV().get('espn_probe_' + h.until)) { espnSt.held++; return new Response('ESPN paused', { status: 503 }); } await espnKV().put('espn_probe_' + h.until, String(process.pid), { expirationTtl: 3600 }); } catch (e) {}
    espnProbe = true;
  }
  while (espnLog.length && espnLog[0] < now - ESPN_WIN) espnLog.shift();
  // For 2 hours after ESPN lets us back in, a quarter of the usual pace, so the backlog doesn't rush them.
  const cap = h.backAt && now - h.backAt < 2 * 3600000 ? Math.ceil(ESPN_MAX / 4) : ESPN_MAX;
  if (espnLog.length >= cap) { espnSt.capped++; return new Response('ESPN cap', { status: 503 }); }
  espnLog.push(now);
  let r;
  try { r = await fetch0(input, init && init.signal ? init : { ...init, signal: AbortSignal.timeout(30000) }); } catch (e) { espnSt.err++; espnProbe = false; throw e; }
  espnSt.last = { at: now, st: r.status };
  if (r.status === 403 || r.status === 429) {
    espnSt.refused++;
    const step = Math.min((h.step || 0) + 1, 6), mins = 30 * Math.pow(2, step - 1);   // 30 min, 1h, 2h, 4h, 8h, then 12h
    espnHold = { until: now + Math.min(mins, 720) * 60000, step, at: now, st: r.status }; espnHoldRead = now;
    try { await espnKV().put('espn_gate_v1', JSON.stringify(espnHold)); } catch (e) {}
  } else if (r.ok) {
    espnSt.ok++;
    if (h.until) { espnHold = { until: 0, step: 0, backAt: now }; espnHoldRead = now; try { await espnKV().put('espn_gate_v1', JSON.stringify(espnHold)); } catch (e) {} }
  }
  espnProbe = false;
  return r;
};
import('../lib/feeds.js').then(F => setInterval(() => { F.flushUsage(env, ROLE + '_' + process.pid).catch(() => {}); }, 60000).unref()).catch(() => {});
setInterval(() => { try { espnKV().put('espn_stats_' + ROLE + '_' + process.pid, JSON.stringify({ at: Date.now(), inWin: espnLog.length, ...espnSt }), { expirationTtl: 3600 }); } catch (e) {} }, 60000).unref();


const mod = async f => import(pathToFileURL(path.join(ROOT, 'functions', f)).href);
const ROUTES = {};
for (const f of fs.readdirSync(path.join(ROOT, 'functions', 'api'))) if (f.endsWith('.js')) ROUTES['/api/' + f.slice(0, -3)] = await mod('api/' + f);
const VISITS = await import(pathToFileURL(path.join(ROOT, 'lib', 'visits.js')).href);
if (ROLE === 'jobs' || ROLE === 'all') setInterval(() => { if (new Date().getUTCHours() === 10) try { VISITS.tidy(env.VISITS_DB); } catch (e) {} }, 3600000).unref();   // 1am Alaska: rows past their time
const HOUR = await mod('h/[code].js');
const MIDDLE = await mod('_middleware.js');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.webp': 'image/webp', '.gif': 'image/gif', '.txt': 'text/plain; charset=utf-8', '.sh': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json' };
const HIDDEN = /^\/(server|functions|lib|worker|node_modules)(\/|$)|\/\.|package(-lock)?\.json$|\.md$/;

function fileFor(p) {
  /* Read the way the file system will before the hidden folders are checked (2026-12-24: //server/app.mjs and %73erver got
     past the check). A malformed address is "not found", not an error. */
  try { p = path.posix.normalize(decodeURIComponent(p)); } catch (e) { return null; }
  if (HIDDEN.test(p) || p.includes('\0')) return null;
  const tries = p.endsWith('/') ? [p + 'index.html'] : [p, p + '.html', p + '/index.html'];
  for (const t of tries) {
    const f = path.join(ROOT, path.normalize(t));
    if (!f.startsWith(ROOT)) return null;
    try { if (fs.statSync(f).isFile()) return f; } catch (e) {}
  }
  return null;
}
const TAKEDOWN_UNTIL = 0;   // joke over (2026-11-17 21:36 AK): off
const TAKEDOWN_HTML = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Site unavailable</title>'
  + '<style>html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#0f1218;color:#e8ecf3;font:16px/1.5 system-ui,-apple-system,sans-serif;text-align:center;padding:24px}h1{font-size:26px;margin:0 0 8px}p{color:#8b93a6;margin:0}</style>'
  + '</head><body><div><h1>This website has been taken down.</h1><p>raxacademy.app</p></div></body></html>';
/* Data written into the public pages (2026-12-02, AdSense "low value content"): the sports pages and Leaders
   filled their lists with JavaScript after loading, so a crawler saw only "Loading…". Each web process keeps the
   season's top players per sport (read from the game log every 30 minutes) and writes them into the page it
   serves. The page's own script still loads the live list on top. Public game stats only. */
const PRE = { at: 0, rows: {} };
/* The list pages - Top 500, 1,000+ owners, Market movers, Leaders, 2016 golf (2026-12-24): finished HTML from the saved copies. */
const PP = await import(pathToFileURL(path.join(ROOT, 'lib', 'prepages.js')).href);
const PAGES = PP.makePrePages(() => env.RATEBOARD_KV);
/* What the last refresh read is saved, trimmed to what the pages use (2026-12-24): after a restart every process sent
   empty pages for a minute or more while it asked the heavy process for all of it again. Now it starts from the copy,
   and only asks again when the copy is older than 25 minutes. */
const PRE_KEY = 'pre_pages_v1';
const preTake = d => { for (const k of ['rows', 'packs', 'boost']) if (d[k]) PRE[k] = d[k]; PRE.at = d.at; if (PRE.rows) PAGES.setLeaders(PRE.rows, d.at); if (d.g16) PRE.g16 = d.g16; if (d.golfTop) PRE.golfTop = d.golfTop; if (d.sales) { PRE.sales = d.sales; PAGES.setSales(d.sales); } preGolf(); };
const preGolf = () => { if (PRE.g16) PAGES.setGolf(PRE.g16, PRE.golfTop, PRE.board && PRE.board.offers.filter(o => !(PRE.board.users[o.user] || {}).banned)); };
async function preSaved(maxAge) { try { const s = await env.RATEBOARD_KV.get(PRE_KEY), m = s && /^\{"at":(\d+)/.exec(s); if (!m || Date.now() - m[1] > maxAge) return false; if (Number(m[1]) !== PRE.at) preTake(JSON.parse(s)); return true; } catch (e) { return false; } }
const preEsc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PRE_SPORTS = {};
try { for (const f of fs.readdirSync(path.join(ROOT, 'sports'))) { if (!f.endsWith('.html')) continue;
  const m = /gamelog=query&mode=players&sport=([a-z]+)&season=(\d+)/.exec(fs.readFileSync(path.join(ROOT, 'sports', f), 'utf8'));
  if (m) PRE_SPORTS[f.slice(0, -5)] = { sport: m[1], season: m[2] }; } } catch (e) {}
// Projections straight from the saved copies, so a fresh process has them in a second or two (2026-12-22).
async function preProj() {
  PRE.proj = PRE.proj || {};
  for (const sp of ['nfl', 'ncaaf', 'ncaam', 'nba', 'nhl', 'soccer']) {
    try { const c = JSON.parse((await env.RATEBOARD_KV.get('proj_v3_' + sp)) || 'null'); if (c && Array.isArray(c.rows) && c.rows.length && (!PRE.proj[sp] || PRE.proj[sp].at !== c.at)) {
      PRE.proj[sp] = { at: c.at, gd: c.gd || (await env.RATEBOARD_KV.get('proj_gd_v1_' + sp)) || null, sport: sp, season: c.season, players: c.players || c.rows.length, rows: c.rows.map(({ x, ...r }) => r) }; } } catch (e) {}
    await new Promise(r => setTimeout(r, 50));
  }
}
/* The public Board for its page's HTML (2026-12-22): the same trimmed copy a visitor's browser gets. */
async function preBoard() { try { const r = await fetch(`http://127.0.0.1:${PORT}/api/kv?key=ratebrd_market_v1`, { signal: AbortSignal.timeout(20000) }); if (r.ok) { const v = JSON.parse((await r.json()).value); if (v && Array.isArray(v.offers)) { PRE.board = { at: Date.now(), offers: v.offers, users: v.users || {} }; preGolf(); } } } catch (e) {} }
async function preRefresh() {
  if (await preSaved(25 * 60000)) return preProj();
  const port = ROLE === 'web' ? HEAVY_PORT : PORT;
  for (const [k, { sport, season }] of Object.entries(PRE_SPORTS)) {
    try { const r = await fetch(`http://127.0.0.1:${port}/api/rax?gamelog=query&mode=players&sport=${sport}&season=${season}&seasons=${sport}:${season}&limit=400&sort=rax&dir=desc`, { signal: AbortSignal.timeout(60000) });
      if (r.ok) { const d = await r.json(); if (Array.isArray(d.rows) && d.rows.length) PRE.rows[k] = d.rows.map(x => ({ player: x.player, team: x.team, games: x.games, rax: x.rax, raxPerGame: x.raxPerGame, bestRax: x.bestRax })); } } catch (e) {}
    await new Promise(r => setTimeout(r, 3000));
  }
  await preProj();   // for the sports pages and the Projections page (2026-12-10)
  // 2016 golf packs summary (2026-12-10).
  try { const r = await fetch(`http://127.0.0.1:${port}/api/swaps?op=g16`, { signal: AbortSignal.timeout(60000) }); if (r.ok) { const d = await r.json(); if (d && d.cnt) PRE.g16 = { ...d, top: (d.top || []).slice(0, 20), recent: (d.recent || []).slice(0, 15) }; } } catch (e) {}
  // The 2016 season is over, so its golfers are read once (2026-12-24).
  if (!PRE.golfTop) try { const r = await fetch(`http://127.0.0.1:${port}/api/rax?gamelog=query&mode=players&sport=golf&season=2016&seasons=golf:2016&limit=150&sort=rax&dir=desc`, { signal: AbortSignal.timeout(60000) }); if (r.ok) { const d = await r.json(); if (Array.isArray(d.rows) && d.rows.length) PRE.golfTop = d.rows.map(x => ({ player: x.player, rax: x.rax, games: x.games })); } } catch (e) {}
  // Price history's most sold list (2026-12-24).
  try { const r = await fetch(`http://127.0.0.1:${port}/api/swaps?op=pricehist`, { signal: AbortSignal.timeout(60000) }); if (r.ok) { const d = await r.json(); if (d && (d.players || []).length) { PRE.sales = d; PAGES.setSales(d); } } } catch (e) {}
  // Pack data's worked example (2026-12-10): NFL players with the best Legendary-or-better odds per pack.
  try { const r = await fetch(`http://127.0.0.1:${port}/api/rax?plays=board&seasons=nfl:2026&min=0`, { signal: AbortSignal.timeout(60000) }); if (r.ok) { const d = await r.json(); if (d && Array.isArray(d.rows)) PRE.packs = d.rows.filter(x => x.plays >= 150).map(({ player, team, plays, legendary, mystic, iconic, avgRating }) => ({ player, team, plays, legendary, mystic, iconic, avgRating })); } } catch (e) {}
  // Boosts' signed-out snapshot (2026-12-10): today's top players, so the page has its content before any script runs.
  try { const r = await fetch(`http://127.0.0.1:${port}/api/swaps?op=boosttop`, { signal: AbortSignal.timeout(60000) }); if (r.ok) { const d = await r.json(); if (d && d.sports) PRE.boost = d; } } catch (e) {}
  PRE.at = Date.now(); PAGES.setLeaders(PRE.rows, PRE.at); preGolf();
  if (Object.keys(PRE.rows).length) try { await env.RATEBOARD_KV.put(PRE_KEY, JSON.stringify({ at: PRE.at, rows: PRE.rows, packs: PRE.packs, boost: PRE.boost, sales: PRE.sales, g16: PRE.g16, golfTop: PRE.golfTop }), { expirationTtl: 3 * 86400 }); } catch (e) {}
}
if (ROLE === 'web' || ROLE === 'all') { await preSaved(3 * 86400000); await PAGES.refresh(); setInterval(() => PAGES.refresh().catch(() => {}), 10 * 60000).unref(); }
/* Market movers' saved copy lasts 3 hours and nothing refreshed it, so whoever came next waited 5 seconds or more on
   "Loading…" (2026-12-24: Google's reviewer could be that person). The jobs process now asks for a new one as it runs out. */
if ((ROLE === 'jobs' || ROLE === 'all') && process.env.NO_CRON !== '1') { let at = 0, busy = false; setInterval(async () => { if (busy || Date.now() - at < 3 * 3600000) return; busy = true;
  try { const m = /^\{"at":(\d+)/.exec((await env.RATEBOARD_KV.get('movers_v3')) || ''); at = m ? Number(m[1]) : 0;
    if (Date.now() - at >= 3 * 3600000) { await fetch(`http://127.0.0.1:${ROLE === 'all' ? PORT : HEAVY_PORT}/api/swaps?op=movers`, { signal: AbortSignal.timeout(120000) }).then(r => r.arrayBuffer()); at = Date.now() - 3 * 3600000 + 5 * 60000; } } catch (e) {} busy = false; }, 30000).unref(); }
if (ROLE === 'web' || ROLE === 'all') { setTimeout(() => preRefresh().catch(() => {}), 20000 + Math.random() * 20000); setInterval(() => preRefresh().catch(() => {}), 30 * 60000);
  setTimeout(() => { preProj().catch(() => {}); preBoard(); }, 1500); setInterval(() => { preProj().catch(() => {}); preBoard(); }, 5 * 60000); }
/* /otd's prebuilt loadouts (2026-12-22): read from the saved copies (KV), never worked out here. */
const OTDB = await import(pathToFileURL(path.join(ROOT, 'lib', 'otdbest.js')).href);
async function preOtd() { try { PRE.otd = OTDB.otdPreHtml(JSON.parse((await OTDB.otdPrebuiltRead(env)) || 'null'), JSON.parse((await OTDB.otdPrebuiltRead(env, 'all_i1')) || 'null')) || PRE.otd; } catch (e) {} }
if (ROLE === 'web' || ROLE === 'all') { await preOtd(); setInterval(preOtd, 5 * 60000).unref(); }
const PRE_NAME = { nfl: 'NFL', cfb: 'college football', nba: 'NBA', cbb: 'college basketball', nhl: 'NHL', soccer: 'soccer', mlb: 'MLB', wnba: 'WNBA', golf: 'golf' };
const preN = v => Math.round(v).toLocaleString('en-US'), pre1 = v => (Math.round(v * 10) / 10).toFixed(1);
/* One or two sentences of real numbers and the top 25 (2026-12-24: the same three paragraphs on all nine sports pages
   read as one template; each page has its own hand-written part now). */
function preStory(k, r) {
  const L = PRE_NAME[k] || k.toUpperCase(), rows = r.filter(x => x.games > 0);
  if (rows.length < 10) return '';
  const top = rows[0], second = rows[1], reg = rows.filter(x => x.games >= 5).sort((a, b) => b.raxPerGame - a.raxPerGame), best = reg[0];
  // A finished season isn't "so far" (golf's last event was Dec 13).
  const done = k === 'mlb' || k === 'wnba' || k === 'golf', u = k === 'golf' ? 'event' : 'game', who = x => `${preEsc(x.player)}${x.team && k !== 'golf' && k !== 'soccer' ? ` (${preEsc(x.team)})` : ''}`;
  const lead = `${who(top)} ${done ? 'finished first' : 'leads'} with ${preN(top.rax)} rax in ${top.games} ${u}s, ${preN(top.rax - second.rax)} ahead of ${who(second)}.`;
  const p = [`<p>${lead}${best ? best === top ? ` ${preEsc(top.player)} also ${done ? 'had' : 'has'} the best average of anyone with 5 or more ${u}s, ${pre1(best.raxPerGame)}.` : ` The best average among players with 5 or more ${u}s ${done ? 'was' : 'is'} ${pre1(best.raxPerGame)}, by ${who(best)}.` : ''}</p>`];
  const t25 = rows.slice(0, 25).map((x, i) => `<tr><td>${i + 1}</td><td>${preEsc(x.player)}</td><td>${preEsc(x.team || '')}</td><td>${x.games}</td><td>${preN(x.rax)}</td><td>${pre1(x.raxPerGame)}</td></tr>`).join('');
  return `<h2>${preEsc(L.replace(/^./, c => c.toUpperCase()))} season ${done ? '' : 'so far, '}in numbers</h2>${p.join('')}
<h3>Top 25 by total rax</h3><div style="overflow-x:auto"><table class="pre25" style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr><th>#</th><th>Player</th><th>Team</th><th>Games</th><th>Rax</th><th>Per game</th></tr></thead><tbody>${t25}</tbody></table></div>
<p class="note">Updated every 30 minutes from Real's own results. Rax figures are base values before boosters.</p>`;
}
const preLi = (n, t, v) => `<li><b>${preEsc(n)}</b> <span>${preEsc(t || '')}</span> - ${v}</li>`;
function prerender(pathname, html) {
  try {
    if (pathname === '/otd') return PRE.otd ? html.replace('<!--PRE_OTD-->', () => PRE.otd) : html;
    let m = /^\/sports\/([a-z]+)$/.exec(pathname);
    if (m && PRE.rows[m[1]]) {
      const r = PRE.rows[m[1]];
      const tot = r.slice(0, 10).map(x => preLi(x.player, x.team, Math.round(x.rax).toLocaleString('en-US') + ' rax in ' + x.games)).join('');
      const pg = r.filter(x => x.games >= 5).sort((a, b) => b.raxPerGame - a.raxPerGame).slice(0, 10).map(x => preLi(x.player, x.team, x.raxPerGame.toFixed(1) + ' a game')).join('');
      if (tot) html = html.replace('<ol id="tot"><li class="note">Loading…</li></ol>', `<ol id="tot">${tot}</ol>`);
      if (pg) html = html.replace('<ol id="pg"><li class="note">Loading…</li></ol>', `<ol id="pg">${pg}</ol>`);
      { const SPJ = { nfl: 'nfl', cfb: 'ncaaf', nba: 'nba', cbb: 'ncaam', nhl: 'nhl', soccer: 'soccer' }[m[1]], P = SPJ && PRE.proj && PRE.proj[SPJ];
        const pj = P ? P.rows.slice().sort((a, b) => b.pr - a.pr).slice(0, 10).map(x => preLi(x.n, [x.t, x.p].filter(Boolean).join(' '), preN(x.pr) + ' projected final')).join('') : '';
        html = html.replace('<ol id="pj"><li class="note">Loading…</li></ol>', `<ol id="pj">${pj || '<li class="note">No projections right now - see the season leaders above.</li>'}</ol>`); }
      // A written summary and a top-25 table from the same numbers (2026-12-10, for AdSense's "low value content").
      try { html = html.replace('<p class="note">Live from every logged game', preStory(m[1], r) + '<p class="note">Live from every logged game'); } catch (e) {}
      return html;
    }
    if (pathname === '/boosts' && PRE.boost) {
      const B = PRE.boost, L = { ncaam: 'College basketball', ncaaf: 'College football', nfl: 'NFL', nba: 'NBA', nhl: 'NHL', golf: 'Golf', soccer: 'Soccer' };
      const sps = Object.keys(L).filter(k => (B.sports[k] || []).length);
      const day = B.day ? new Date(B.day + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' }) : 'today';
      const part = sps.slice(0, 4).map(k => `<h3 style="font-size:16px;margin:16px 0 6px">${L[k]}</h3><ol style="margin:0;padding-left:22px">` + B.sports[k].slice(0, 10).map(x => `<li><b>${preEsc(x.n)}</b> <span class="note">${preEsc([x.t, x.p].filter(Boolean).join(' '))}${x.opp ? ' vs ' + preEsc(x.opp) : ''}</span> - ${pre1(Number(x.v) || 0)} projected rax (averages ${pre1(Number(x.a) || 0)})</li>`).join('') + '</ol>').join('');
      if (part) html = html.replace('<!--PRE_BOOSTTOP-->', `<section id="preboost" style="text-align:left"><h2 style="font-size:18px;margin:20px 0 4px">Top players to boost, ${preEsc(day)}</h2><p class="note" style="margin:0">The highest projected rax in each sport's games, before boosters. Projections are estimates, not guarantees.</p>${part}</section>`);
      return html;
    }
    if (pathname === '/projections' && PRE.proj && PRE.proj.nfl) {
      const P = PRE.proj.nfl, rows = P.rows.slice().sort((a, b) => b.pr - a.pr).slice(0, 40);
      html = html.replace('<!--PRE_PROJ-->', () => `<div id="preproj"><p class="note" style="margin:0 0 4px">NFL ${P.season}-${String(P.season + 1).slice(2)} · ${preN(P.players || P.rows.length)} players projected</p><table class="pre"><thead><tr><th>#</th><th>Player</th><th>Rax so far</th><th>Games left</th><th>Proj. final</th></tr></thead><tbody>`
        + rows.map((x, i) => `<tr><td>${i + 1}</td><td><b>${preEsc(x.n)}</b> <span class="note">${preEsc([x.t, x.p].filter(Boolean).join(' '))}</span></td><td>${preN(x.r)}</td><td>${x.l}</td><td><b>${preN(x.pr)}</b></td></tr>`).join('') + '</tbody></table></div>');
      // The first 40 of every sport travel with the page, so the list draws before any request is answered.
      const top = {}; for (const [sp, p] of Object.entries(PRE.proj)) top[sp] = { at: p.at, gd: p.gd, sport: sp, season: p.season, players: p.players, total: p.rows.length, rows: p.rows.slice().sort((a, b) => b.pr - a.pr).slice(0, 40) };
      return html.replace('<!--PRE_PROJTOP-->', () => `<script type="application/json" id="projtop">${JSON.stringify(top).replace(/</g, '\\u003c')}</script>`);
    }
    if (pathname === '/board' && PRE.board) {
      const B = PRE.board, L = { CFB: 'College football', NFL: 'NFL', NBA: 'NBA', CBB: 'College basketball', NHL: 'NHL', FC: 'FC (soccer)', MLB: 'MLB', WNBA: 'WNBA', GOLF: 'Golf', UFC: 'UFC' };
      const live = B.offers.filter(o => !(o.sport === 'GOLF' && String(o.season || '') === '2016')), by = {}; for (const o of live) (by[o.sport] = by[o.sport] || []).push(o);
      const sps = Object.keys(L).filter(k => by[k]);
      if (sps.length) html = html.replace('<!--PRE_BOARD-->', () => `<p>${preN(live.length)} buy offers are up right now for Real Sports cards, from ${preN(new Set(live.map(o => o.user)).size)} buyers. The number is the rate: rax paid per 1 rating of card, so 20/1 on a 5-rating card is 100 rax.</p>`
        + sps.map(k => { const l = by[k].slice().sort((a, b) => b.rate - a.rate); return `<h2>${L[k]} <span class="note">${preN(l.length)} offer${l.length === 1 ? '' : 's'}</span></h2><ul>${l.slice(0, 8).map(o => `<li><b>${preN(o.rate)}/1</b> ${preEsc(o.player)}${o.season ? ` <span class="note">${preEsc(o.season)}</span>` : ''}</li>`).join('')}</ul>`; }).join(''));
      return html;
    }
    if (pathname === '/packs' && PRE.packs) {
      const rows = PRE.packs.filter(x => x.plays >= 150).map(x => { const big = (x.legendary || 0) + (x.mystic || 0) + (x.iconic || 0), n = x.plays, m = n - big; return { ...x, big, pk: 1 - (m * (m - 1) * (m - 2)) / (n * (n - 1) * (n - 2)), toRare: x.avgRating > 0 ? 80 / Math.max(10, 3 * x.avgRating) : null }; })
        .filter(x => x.big > 0).sort((a, b) => b.pk - a.pk).slice(0, 12);
      if (rows.length) html = html.replace('<!--PRE_PACKS-->', `<h3 style="font-size:17px;margin:18px 0 8px">Example: best NFL packs for a Legendary-or-better card</h3><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr><th style="text-align:left">Player</th><th>Plays</th><th>Legendary+</th><th>Chance per pack</th><th>Packs to Rare</th></tr></thead><tbody>`
        + rows.map(x => `<tr><td>${preEsc(x.player)} <span class="note">${preEsc(x.team || '')}</span></td><td style="text-align:center">${x.plays}</td><td style="text-align:center">${x.big}</td><td style="text-align:center">${(x.pk * 100).toFixed(1)}%</td><td style="text-align:center">${x.toRare ? pre1(x.toRare) : '-'}</td></tr>`).join('')
        + `</tbody></table></div><p class="note">NFL 2026-27 season, players with at least 150 plays. Packs to Rare is from a new pass at the player's average play rating, counting every pack as at least 10. Updated every 30 minutes from the game log.</p>`);
      return html;
    }
    return PAGES.fill(pathname, html);
  } catch (e) {}
  return html;
}
// When each page's data last changed, for sitemap.xml (2026-12-24).
const preDates = () => { const o = PAGES.dates(), pj = Math.max(0, ...Object.values(PRE.proj || {}).map(p => Number(p.at) || 0)); for (const k of Object.keys(PRE.rows)) o['/sports/' + k] = PRE.at;
  if (pj) o['/projections'] = pj; if (PRE.packs) o['/packs'] = PRE.at; if (PRE.boost) o['/boosts'] = PRE.at; if (PRE.board) o['/board'] = PRE.board.at; return o; };
function serveStatic(req) {
  const u = new URL(req.url);
  if (u.pathname.endsWith('.html') && !/^\/google[0-9a-f]+\.html$/.test(u.pathname)) {   // Cloudflare Pages drops .html from addresses (not Google's verification file)
    // Leading slashes collapsed (2026-12-20: //example.com/x.html redirected to //example.com/x - another site).
    const to = u.pathname === '/index.html' ? '/' : '/' + u.pathname.slice(0, -5).replace(/^[\/\\]+/, '');
    return new Response(null, { status: 308, headers: { location: to + u.search } });
  }
  /* An address with no page gets a small "page not found" page with links, status 404 and so no ad code (2026-12-24;
     it used to be the whole front page, which looked like a copy of it at every wrong address). */
  const own = u.pathname === '/404' ? null : fileFor(u.pathname), f = own || path.join(ROOT, '404.html'), notFound = !own;
  const ext = path.extname(f).toLowerCase();
  /* Joke (Dennis, 2026-11-17): every page shows "taken down" until 5:00am Alaska (14:00 UTC Nov 18). Nothing
     else changes and the site's data and API keep running. Dennis gets in with /?peek=rax (remembered). */
  if (ext === '.html' && Date.now() < TAKEDOWN_UNTIL) {
    const ck = String(req.headers.get('cookie') || '');
    if (u.searchParams.get('peek') === 'rax') return new Response(null, { status: 302, headers: { location: u.pathname, 'set-cookie': 'rb_peek=1; Path=/; Max-Age=43200; SameSite=Lax; Secure' } });
    if (!/(?:^|;\s*)rb_peek=1/.test(ck)) return new Response(req.method === 'HEAD' ? null : TAKEDOWN_HTML, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  }
  let body = fs.readFileSync(f);
  if (ext === '.html' && !notFound && (/^\/sports\/[a-z]+$/.test(u.pathname) || u.pathname === '/leaders' || u.pathname === '/boosts' || u.pathname === '/packs' || u.pathname === '/projections' || u.pathname === '/golf2016' || u.pathname === '/board' || u.pathname === '/otd' || u.pathname === '/top500' || u.pathname === '/owners' || u.pathname === '/movers' || u.pathname === '/pricehist' || u.pathname === '/tags')) body = prerender(u.pathname, body.toString('utf8'));
  if (u.pathname === '/sitemap.xml') body = PP.sitemapDates(body.toString('utf8'), preDates());
  return new Response(req.method === 'HEAD' ? null : body, { status: notFound ? 404 : 200, headers: {
    'content-type': TYPES[ext] || 'application/octet-stream',
    'cache-control': ext === '.html' || u.pathname === '/sw.js' || u.pathname.startsWith('/mine/') || (ext === '.js' && /^\/[^/]+$/.test(u.pathname)) ? 'no-cache' : /^\/(img|data)\//.test(u.pathname) ? 'public, max-age=3600' : 'public, max-age=300' } });
}

/* The separate preview interface (2026-12-22): /preview only. Reads the site's own answers over loopback. */
const PREVIEW = await (await import(pathToFileURL(path.join(ROOT, 'lib', 'previewpage.js')).href)).makePreview(ROOT, { web: () => process.env.PREVIEW_SRC || `http://127.0.0.1:${PORT}`, heavy: () => process.env.PREVIEW_SRC || `http://127.0.0.1:${ROLE === 'web' ? HEAVY_PORT : PORT}`, projFor: sp => PRE.proj && PRE.proj[sp] });
async function route(ctx) {
  const u = new URL(ctx.request.url), m = ctx.request.method.toUpperCase();
  let h = null, params = {};
  if (ROUTES[u.pathname]) h = ROUTES[u.pathname];
  else if (/^\/h\/[^/]+$/.test(u.pathname)) { h = HOUR; params = { code: decodeURIComponent(u.pathname.slice(3)) }; }
  if (!h && (m === 'GET' || m === 'HEAD') && /^\/preview(\/|$)/.test(u.pathname)) { const res = await PREVIEW(ctx.request); if (res) return res; }
  if (!h) { const res = serveStatic(ctx.request);
    // The Polls page goes out with the current polls already in it (2026-12-22), from the same shared answer the page reads.
    if (u.pathname === '/polls' && m === 'GET' && res.status === 200) { const html = await res.text(); return new Response(await ROUTES['/api/polls'].pollsPage(env, html, u.searchParams.get('tab')), { status: 200, headers: res.headers }); }
    return res; }
  const fn = h['onRequest' + m[0] + m.slice(1).toLowerCase()] || h.onRequest;
  if (!fn) return new Response('Method not allowed', { status: 405 });
  return fn({ ...ctx, params });
}

/* Polite restarts (2026-11-12): updates can land any minute. On a restart the
   server stops taking new requests, lets every request and background job in
   flight finish (a DM tick included), then exits - nothing is cut off midway. */
/* Security headers on every answer (2026-12-20): other sites can't show the site in a frame (clickjacking), browsers
   stay on HTTPS, don't guess file types, and don't send full addresses to other sites. */
const SEC_HEADERS = { 'x-frame-options': 'SAMEORIGIN', 'content-security-policy': "frame-ancestors 'self'", 'strict-transport-security': 'max-age=15552000',
  'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' };
let inflight = 0;
// Over 10 minutes old, the heavy process is asked once (not waited for) to build a new one; over an hour old or missing, the visitor waits for heavy.
let topPoke = 0;
const topReady = async u => { try { const age = await (await import('../functions/api/swaps.js')).boostTopAge(env, u); if (age == null || age > 3600000) return false;
  if (age > 600000 && Date.now() - topPoke > 60000) { topPoke = Date.now(); const q = http.get({ host: '127.0.0.1', port: HEAVY_PORT, path: u, timeout: 60000 }, r => r.resume()); q.on('error', () => {}); q.on('timeout', () => q.destroy()); }
  return true; } catch (e) { return false; } };
const { heavyTurn, heavyDone } = heavyLine(4, 24, 25000);
/* OTD pass lists are built in minutes when nothing is saved yet: two at a time at most, so they never hold every place (2027-01-02). */
const otdLine = heavyLine(2, 12, 60000), isOtdGames = u => /^\/api\/swaps\b.*[?&]op=games(&|$)/.test(u);
/* A process that died left no reason in the log (2026-12-26: jobs, heavy and web ended with code 1 within minutes of each
   other while the disk was busy). The reason is written now - the message and where in our code, never member details.
   "database is locked" from a write nobody was waiting for used to end the whole process and every request in it; that one
   write is lost and logged instead. Anything else still ends the process, as before. */
const died = kind => e => { const busy = /SQLITE_BUSY|database is locked/i.test(`${e && e.code} ${e && e.message}`), at = String((e && e.stack) || '').split('\n').filter(l => /\/(functions|lib|server)\//.test(l)).slice(0, 3).map(l => l.trim().replace(/^at /, '').replace(/file:\/\/\S*\/(functions|lib|server)\//, '$1/')).join(' < ');
  try { fs.appendFileSync(path.join(DATA, 'server-events.log'), `${new Date().toISOString()} ${ROLE} ${kind}${busy ? ' (kept running)' : ' - ending'}: ${String((e && (e.code || e.name)) || 'error')} ${busy ? 'database is locked' : String((e && e.message) || e).replace(/\s+/g, ' ').slice(0, 120)} | ${at.slice(0, 300)}\n`); } catch (x) {}
  if (!busy) { console.error(kind, e); process.exit(1); } };
process.on('unhandledRejection', died('unhandled rejection')); process.on('uncaughtException', died('uncaught error'));
/* Out-of-memory trail (2026-12-20: the jobs process hit its heap limit every minute and died with no record of
   what was running). Requests in flight and the minute jobs still running (globalThis.__jobRun, set in rax.js)
   are written to server-events.log once the heap passes 600MB, at most every 20 seconds. Paths and job names only. */
const liveReq = new Map(); let oomLogAt = 0;
/* Jobs still running, rewritten on every start and end (the job that fills memory blocks the process, so a timer
   never gets to report it). After a crash the file names what hadn't finished. Shown at /__status. */
const TRACE = path.join(DATA, 'jobs-trace.json');
// The last trace of the process before this one (the one that crashed) is kept as jobs-trace-prev.json.
if (ROLE === 'jobs' || ROLE === 'all') { try { const t = JSON.parse(fs.readFileSync(TRACE, 'utf8')); if (t && t.pid !== process.pid) fs.renameSync(TRACE, path.join(DATA, 'jobs-trace-prev.json')); } catch (e) {} }
globalThis.__jobRunChanged = () => { if (ROLE !== 'jobs' && ROLE !== 'all') return; const now = Date.now();
  try { fs.writeFileSync(TRACE, JSON.stringify({ pid: process.pid, at: new Date(now).toISOString(), up: Math.round(process.uptime()), heapMB: Math.round(process.memoryUsage().heapUsed / 1048576),
    jobs: [...((globalThis.__jobRun && globalThis.__jobRun.entries()) || [])].map(([k, t]) => k.split('#')[0] + ' ' + Math.round((now - t) / 1000) + 's'),
    requests: [...liveReq.values()].map(([u, t]) => u + ' ' + Math.round((now - t) / 1000) + 's'), steps: globalThis.__jobBc || {} })); } catch (e) {} };
setInterval(() => globalThis.__jobRunChanged(), 1000).unref();
if (ROLE === 'jobs' || ROLE === 'all') { const P = await import('./prof.mjs'), S = P.stops(), F = path.join(DATA, 'jobs-prof.json'); let last = null;
  const save = () => { try { fs.writeFileSync(F, JSON.stringify({ stops: { since: new Date(S.since).toISOString(), totalSecs: Math.round(S.total / 1000), list: S.list }, prof: last })); } catch (e) {} };
  const run = async () => { try { last = await P.profile(Number(process.env.PROF_MS) || 90000); } catch (e) { last = { err: String(e.message).slice(0, 100) }; } save(); };
  setTimeout(run, Number(process.env.PROF_AT) || 150000).unref(); setInterval(run, 3600000).unref(); setInterval(save, 30000).unref(); }
setInterval(() => { const mb = process.memoryUsage().heapUsed / 1048576; if (mb < 600 || Date.now() - oomLogAt < 20000) return; oomLogAt = Date.now();
  const now = Date.now(), jobs = [...((globalThis.__jobRun && globalThis.__jobRun.entries()) || [])].map(([k, t]) => k.split('#')[0] + ' ' + Math.round((now - t) / 1000) + 's');
  const reqs = [...liveReq.values()].map(([u, t]) => u + ' ' + Math.round((now - t) / 1000) + 's');
  try { fs.appendFileSync(path.join(DATA, 'server-events.log'), `${new Date().toISOString()} ${ROLE} heap ${Math.round(mb)}MB | jobs: ${jobs.join(', ').slice(0, 900)} | requests: ${reqs.join(', ').slice(0, 400)}\n`); } catch (e) {}
}, 500).unref();
const pending = new Set();
async function handle(request) {
  const waits = [];
  const waitUntil = p => { const q = Promise.resolve(p).catch(e => console.error('waitUntil:', e && e.message)).finally(() => pending.delete(q)); pending.add(q); waits.push(q); };
  const ctx = { request, env, waitUntil, data: {}, passThroughOnException() {} };
  ctx.next = async () => route(ctx);
  let res;
  try { res = MIDDLE.onRequest ? await MIDDLE.onRequest(ctx) : await route(ctx); }
  catch (e) { console.error(request.method, request.url, e); res = new Response(JSON.stringify({ error: 'Server error: ' + (e && e.message) }), { status: 500, headers: { 'content-type': 'application/json' } }); }
  return res;
}

const server = http.createServer(async (req, res) => {
  inflight++;
  // Health of the server itself - no member data (2026-11-13).
  if (req.url === '/__status') {
    let ev = ''; try { ev = fs.readFileSync(path.join(DATA, 'server-events.log'), 'utf8').split('\n').slice(-40).join('\n'); } catch (e) {}
    const os = await import('node:os');
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ role: ROLE, pid: process.pid, up: Math.round(process.uptime()), rssMB: Math.round(process.memoryUsage().rss / 1048576),
      filesMB: Object.fromEntries(['kv.db', 'kv.db-wal', 'rateboard.db', 'rateboard.db-wal'].map(f => { try { return [f, Math.round(fs.statSync(path.join(DATA, f)).size / 1048576)]; } catch (e) { return [f, null]; } })), kvIndex: (() => { try { return env.RATEBOARD_KV.hasIndex(); } catch (e) { return null; } })(),
      heapMB: Math.round(process.memoryUsage().heapUsed / 1048576), inflight, freeMB: Math.round(os.freemem() / 1048576), totalMB: Math.round(os.totalmem() / 1048576),
      load: os.loadavg().map(x => +x.toFixed(2)), events: ev, jobsTrace: (() => { try { return JSON.parse(fs.readFileSync(path.join(DATA, 'jobs-trace.json'), 'utf8')); } catch (e) { return null; } })(), jobsProf: (() => { try { return JSON.parse(fs.readFileSync(path.join(DATA, 'jobs-prof.json'), 'utf8')); } catch (e) { return null; } })(), jobsTracePrev: (() => { try { return JSON.parse(fs.readFileSync(path.join(DATA, 'jobs-trace-prev.json'), 'utf8')); } catch (e) { return null; } })() }, null, 1));
    inflight--; return;
  }
  /* At most 4 big reads at once per web process (2026-11-13): a pile-up of them is what filled the droplet's memory. The next ones wait in line
     up to 25 seconds (2027-01-02: they were turned away with "Busy" at once, a page that needed one got nothing). */
  const toHeavy = ROLE === 'web' && isHeavy(req.url) && !(/[?&]op=boosttop(&|$)/.test(req.url) && await topReady(req.url));
  const otdTurn = toHeavy && isOtdGames(req.url); let got = !otdTurn || await otdLine.heavyTurn(res);
  if (got && toHeavy && !(await heavyTurn(res))) { if (otdTurn) otdLine.heavyDone(); got = false; }
  if (!got) { if (!res.writableEnded && !res.destroyed) { res.writeHead(503, { 'content-type': 'application/json', 'retry-after': '5' }); res.end('{"error":"Busy - try again in a few seconds."}'); } inflight--; return; }
  if (toHeavy) {
    let doneH = false; const endH = () => { if (!doneH) { doneH = true; heavyDone(); if (otdTurn) otdLine.heavyDone(); } };
    res.on('close', endH);
    if (res.destroyed) { endH(); inflight--; return; }
    // Passed through as-is; the heavy process answers with this request's own host.
    const hdr = { ...req.headers, 'x-forwarded-host': req.headers['x-forwarded-host'] || req.headers.host || '' };
    const up = http.request({ host: '127.0.0.1', port: HEAVY_PORT, method: req.method, path: req.url, headers: hdr }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); r.on('end', () => { inflight--; }); });
    up.on('error', () => { try { res.writeHead(503, { 'content-type': 'application/json' }); res.end('{"error":"Busy - try again in a moment."}'); } catch (e) {} inflight--; });
    up.setTimeout(120000, () => up.destroy());
    req.pipe(up); return;
  }
  try {
    const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0];
    const host = req.headers['x-forwarded-host'] || req.headers.host || `127.0.0.1:${PORT}`;
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (v != null) headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
    headers.set('cf-connecting-ip', ip);
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const request = new Request(`${proto}://${host}${req.url}`, { method: req.method, headers, body: hasBody ? req : undefined, duplex: hasBody ? 'half' : undefined });
    const t0r = Date.now(), m0 = process.memoryUsage().rss;
    const lk = Symbol(); { const u0 = new URL(request.url); liveReq.set(lk, [u0.pathname + (u0.searchParams.get('op') ? '?op=' + u0.searchParams.get('op') : u0.searchParams.get('ticks') ? '?ticks' : ''), t0r]); }
    globalThis.__jobRunChanged();
    let out; try { out = await handle(request); } finally { liveReq.delete(lk); globalThis.__jobRunChanged(); }
    /* Slow answers are logged by path (and op), never with member details (2026-11-13), to find what loads the server. */
    { const ms = Date.now() - t0r, grew = Math.round((process.memoryUsage().rss - m0) / 1048576); if (ms > 3000 || grew > 200) { const u = new URL(request.url), op = u.searchParams.get('op') || [...u.searchParams.keys()].slice(0, 2).join(',');
      try { fs.appendFileSync(path.join(DATA, 'server-events.log'), `${new Date().toISOString()} ${ROLE} slow ${ms}ms +${grew}MB ${req.method} ${u.pathname}${op ? ' ' + op : ''} ${[...u.searchParams.entries()].filter(([k]) => /^(mode|format|seasons|sport|season|limit|gamelog|plays|market|sort)$/.test(k)).map(([k, v]) => k + '=' + String(v).slice(0, 40)).join('&')}\n`); } catch (e) {} } }
    const h = { ...SEC_HEADERS }; out.headers.forEach((v, k) => { if (k === 'set-cookie') return; h[k] = v; });
    const cookies = out.headers.getSetCookie ? out.headers.getSetCookie() : [];
    if (cookies.length) h['set-cookie'] = cookies;
    res.writeHead(out.status, h);
    if (out.body && req.method !== 'HEAD') { for await (const chunk of out.body) res.write(chunk); }
    res.end();
    if (ROLE === 'heavy' && process.memoryUsage().rss > 1500 * 1048576 && inflight <= 1) { try { fs.appendFileSync(path.join(DATA, 'server-events.log'), `${new Date().toISOString()} heavy pid ${process.pid}: ${Math.round(process.memoryUsage().rss / 1048576)}MB after a request - restarting itself\n`); } catch (e) {} setTimeout(() => process.exit(0), 50); }
  } catch (e) {
    console.error('request failed', e);
    try { res.writeHead(500, { 'content-type': 'text/plain' }); res.end('Server error'); } catch (x) {}
  } finally { inflight--; }
});
/* What the disk is doing, for the two-minute line (2026-12-26): this process's reads and writes, how long everything waited on
   the disk (Linux's own measure), the size of the database's unmerged writes, and the queries that took the most time. */
let io0 = null; const diskUse = () => { const mb = v => Math.round(v / 1048576), out = [];
  try { const o = Object.fromEntries(fs.readFileSync('/proc/self/io', 'utf8').trim().split('\n').map(l => l.split(': ')).map(([k, v]) => [k, Number(v)])); if (io0) out.push(`disk read ${mb(o.read_bytes - io0.read_bytes)}MB wrote ${mb(o.write_bytes - io0.write_bytes)}MB`); io0 = o; } catch (e) {}
  try { out.push('disk wait ' + (/some avg10=\S+ avg60=(\S+)/.exec(fs.readFileSync('/proc/pressure/io', 'utf8')) || [])[1] + '%'); } catch (e) {}
  try { out.push(`wal ${mb(fs.statSync(path.join(DATA, 'rateboard.db-wal')).size)}+${mb(fs.statSync(path.join(DATA, 'kv.db-wal')).size)}MB`); } catch (e) {}
  try { out.push('db ' + env.RATEBOARD_DB.top(3)); } catch (e) {} return out.join(', '); };
/* The members table keeps each member's whole pass list (hundreds of KB) in the middle of the row, so asking everyone's hours or
   settings read every list: 328MB a time in a test the size of ours, several times a minute. This index holds the small columns, so those questions
   read 0.1MB. Made once, by the jobs process. */
if (ROLE === 'jobs' || ROLE === 'all') setTimeout(() => { try { const has = new Set(env.RATEBOARD_DB.raw.prepare('PRAGMA table_info(swap_users)').all().map(c => c.name)), cols = ['active', 'confirmDay', 'key', 'scannedAt', 'wants', 'slots', 'sched', 'skipDay', 'b160', 's160', 'only160', 'buyOnly', 'sell160m', 'sell160h', 'lateOn', 'hashId', 'rsUser']; if (!cols.every(c => has.has(c))) return;
  if (env.RATEBOARD_DB.raw.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name='swap_users_light'").get()) return; const t = Date.now(); env.RATEBOARD_DB.raw.exec(`CREATE INDEX IF NOT EXISTS swap_users_light ON swap_users (${cols.join(', ')})`);
  fs.appendFileSync(path.join(DATA, 'server-events.log'), `${new Date().toISOString()} ${ROLE} made swap_users_light in ${Date.now() - t}ms\n`); } catch (e) { try { fs.appendFileSync(path.join(DATA, 'server-events.log'), `${new Date().toISOString()} ${ROLE} swap_users_light not made: ${String(e.message).slice(0, 80)}\n`); } catch (x) {} } }, 6000).unref();
// Members are looked up by name in lower case all over the site, and without this each lookup read the whole table (about 0.17 s, 2026-12-31).
if (ROLE === 'jobs' || ROLE === 'all') setTimeout(() => { const say = t => { try { fs.appendFileSync(path.join(DATA, 'server-events.log'), `${new Date().toISOString()} ${ROLE} ${t}\n`); } catch (e) {} };
  try { const R = env.RATEBOARD_DB.raw; if (!R.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='swap_users'").get() || R.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name='swap_users_lkey'").get()) return;
    const t = Date.now(); R.exec('CREATE INDEX IF NOT EXISTS swap_users_lkey ON swap_users (LOWER(key))'); say(`made swap_users_lkey in ${Date.now() - t}ms`); } catch (e) { say('swap_users_lkey not made: ' + String(e.message).slice(0, 80)); } }, 9000).unref();
/* The swap tables had no index at all: every warning, DM and Swaps page read all 95,000+ swaps to find a few (2026-12-31). One at a
   time with pauses, so nobody waits on all of them. */
if (ROLE === 'jobs' || ROLE === 'all') { const IX = [['swap_matches', 'swap_matches_due', 'dueAt'], ['swap_matches', 'swap_matches_a', 'a, dueAt'], ['swap_matches', 'swap_matches_b', 'b, dueAt'], ['swap_160', 'swap_160_due', 'dueAt'], ['bulk_results', 'bulk_results_sold', 'sport, season, playerId, endsAt, price, rating, name'], ['bulk_results', 'bulk_results_ends', 'endsAt'], ['bulk_results', 'bulk_results_unsold', 'endsAt, sport, season, playerId, price', 'price IS NULL'],
    ['swap_users', 'swap_users_rescan', 'active, autoAt, scannedAt, key, hashId, wants'], ['swap_users', 'swap_users_full', 'fullPart, key', 'fullPart IS NOT NULL'], ['swap_matches', 'swap_matches_made', 'createdAt']];
  // Ones that read every member's whole row: nobody can save anything for about 20 s, so only between 11pm and 2am Alaska, a few minutes past the hour.
  const NIGHT = [['swap_users', 'swap_users_who', 'key, rsUser, hashId, comment']];
  const say = t => { try { fs.appendFileSync(path.join(DATA, 'server-events.log'), `${new Date().toISOString()} ${ROLE} ${t}\n`); } catch (e) {} };
  const make = ([t, n, c, w]) => { try { const R = env.RATEBOARD_DB.raw, has = (k, x) => R.prepare('SELECT 1 FROM sqlite_master WHERE type=? AND name=?').get(k, x); if (!has('table', t) || has('index', n)) return;
    const t0 = Date.now(); R.exec(`CREATE INDEX IF NOT EXISTS ${n} ON ${t} (${c})${w ? ` WHERE ${w}` : ''}`); say(`made ${n} in ${Date.now() - t0}ms`); } catch (e) { say(`${n} not made: ` + String(e.message).slice(0, 80)); } };
  IX.forEach((x, i) => setTimeout(() => make(x), Number(process.env.IX_AT) || 12000 + i * 4000).unref());
  setInterval(() => { const d = new Date(), h = d.getUTCHours(), m = d.getUTCMinutes(); if (h >= 8 && h < 11 && m >= 4 && m <= 12) NIGHT.forEach(make); }, 240000).unref(); }
server.listen(PORT, '127.0.0.1', () => console.log(`Rax Academy (${ROLE}) on http://127.0.0.1:${PORT}`));
/* The heavy process restarts itself once it holds over 1.5GB (2026-11-13: it
   grew to 3GB of the droplet's 4GB). It waits for a quiet moment, up to 2GB. */
if (ROLE === 'heavy') setInterval(() => { const mb = process.memoryUsage().rss / 1048576;
  if (mb > 2000 || (mb > 1500 && inflight === 0)) { try { fs.appendFileSync(path.join(DATA, 'server-events.log'), `${new Date().toISOString()} heavy pid ${process.pid}: ${Math.round(mb)}MB - restarting itself\n`); } catch (e) {} process.exit(0); } }, 15000).unref();
// Every 5 minutes each process notes its memory and load (2026-11-13), so a crash leaves a trail.
let cpu0 = process.cpuUsage(), cpuT = Date.now();
setInterval(async () => { try { const os = await import('node:os'); const c = process.cpuUsage(cpu0), pct = Math.round((c.user + c.system) / 1000 / (Date.now() - cpuT) * 100); cpu0 = process.cpuUsage(); cpuT = Date.now();
  fs.appendFileSync(path.join(DATA, 'server-events.log'), `${new Date().toISOString()} ${ROLE} pid ${process.pid}: cpu ${pct}%, rss ${Math.round(process.memoryUsage().rss / 1048576)}MB, free ${Math.round(os.freemem() / 1048576)}MB, load ${os.loadavg()[0].toFixed(2)}, in flight ${inflight}, ${diskUse()}\n`); } catch (e) {} }, Number(process.env.HEALTH_MS) || 120000).unref();

/* The old cron Worker, every minute: it pokes the collectors on /api/rax
   (which also starts the swap DM and scan ticks). Its address is pointed here. */
const OLD = 'https://rateboard-cgi.pages.dev';
const realFetch = globalThis.fetch;
globalThis.fetch = (u, init) => {
  if (typeof u === 'string' && u.startsWith(OLD)) u = `http://127.0.0.1:${ROLE === 'all' ? PORT : JOBS_PORT}` + u.slice(OLD.length);
  return realFetch(u, init);
};
let stopping = false, cronBusy = () => false;
if (process.env.NO_CRON !== '1' && ROLE !== 'web') {
  const cron = (await import(pathToFileURL(path.join(ROOT, 'worker', 'rateboard-cron.js')).href)).default;
  let busy = false;
  const tick = async () => { if (busy || stopping) return; busy = true;
    try { await cron.scheduled({ scheduledTime: Date.now(), cron: '* * * * *' }, env, { waitUntil() {} }); } catch (e) { console.error('cron', e && e.message); }
    busy = false; };
  setTimeout(() => { tick(); setInterval(tick, 60000); }, (60 - new Date().getSeconds()) * 1000);
  cronBusy = () => busy;
}
/* Swap matching, swap DMs and the other minute jobs on a timer of their own
   (2026-11-15): riding the collector tick, they waited whenever a game-log
   slice ran long, and the 1pm ET swap DMs went out 14+ minutes late. */
if (process.env.NO_CRON !== '1' && ROLE !== 'web' && ROLE !== 'heavy') {
  const { dmTickKey } = await import(pathToFileURL(path.join(ROOT, 'functions', 'api', 'swaps.js')).href);
  const port = ROLE === 'all' ? PORT : JOBS_PORT;
  const ticks = async () => { if (stopping) return;
    try { const k = await dmTickKey(env); if (k) await realFetch(`http://127.0.0.1:${port}/api/rax?ticks=1&k=${k}`).then(r => r.text()).catch(() => {}); } catch (e) { console.error('ticks', e && e.message); } };
  setTimeout(() => { ticks(); setInterval(ticks, 60000); }, ((62 - new Date().getSeconds()) % 60) * 1000);
}
const stop = async () => {
  if (stopping) return; stopping = true; try { VISITS.flush(); } catch (e) {}
  console.log('stopping: letting work in flight finish');
  // Our own server keeps answering the bot's self-calls until the work is done; only then closes.
  const t0 = Date.now();
  // The bot gets up to 45s to finish a DM run; long background jobs are left to pick up next start.
  const lim = ROLE === 'jobs' ? 45000 : 15000;
  while ((cronBusy() || inflight > 0 || (pending.size > 0 && Date.now() - t0 < 10000)) && Date.now() - t0 < lim) await new Promise(r => setTimeout(r, 250));
  try { VISITS.flush(); } catch (e) {}
  server.close(); process.exit(0);
};
// Under the cluster, the main process says when to stop (in order); a stray signal is ignored.
if (process.send) { process.on('message', m => { if (m === 'stop') stop(); }); process.on('SIGTERM', () => {}); process.on('SIGINT', () => {}); }
else { process.on('SIGTERM', stop); process.on('SIGINT', stop); }
