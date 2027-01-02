import { isAdminRequest, allow, clientIp, forbidden, sessionKey, ADMINS, touchSeen, userStats, sessionState } from '../../lib/auth.js';
import { probe as mineProbe } from '../../lib/mine/core.js';
import { syncTick as mineSync } from '../../lib/mine/sync.js';
import { boosterTypesTick, aiSplitCheck1229, aiProCheck1218, pollardDiag1218, aiSalesCheck1218, aiScopeCheck1218, aiGrindCheck1218, aiCap1218, aiOpen1218, aiCostDiag1218b, fcBayernDiag1218, aiEarnCheck1218, aiOtdCheck1218, aiTosCheck1218, boostDiag1218, aiTokDiag1218, aiCostDiag1218, leakDiag1218, aiCheck1218n, aiCheck1218m, aiCheck1218l, aiCheck1218k, aiCheck1218j, aiInvite1218, aiCheck1218i, aiCheck1218h, aiCheck1218g, aiCheck1218f, aiCheck1218e, aiCheck1218c, aiProbe1218, aiCheck1218, reporterRateCount1218, retalRestore1218, retalClear1218, budgetDo1218, budgetCheck1218, supSkip1218, supLogCheck1218, supNudgeCheck1218, activeDiag1218, injCheck1217, injProbe1217, haliDiag1217, pollProbe1217f, pollProbe1217e, pollProbe1217d, pollProbe1217c, pollProbe1217b, pollProbe1217, requestReplies1217d, requestReplies1218, requestReplies1217c, cfbFaceCheck, requestReplies1217b, fcLineupPushTick, avFillTick, pastDayNudge, requestReplies1217, feedWatch, boostOutTick, ownerListWarm, fcrSchedWarm, ufcFighterTick, passLbBuild, fcRealCheck, realSchedTick, realSchedStatus, boostTopBuild, boardAutoMod, swapCommentSweep, bulkWatchTick, bulkWatchFresh, bulkGoneNote, nicheNudge, otdReminders, grpDmTick, grpDmStatus, draftScan, draftCheck, draftGap, swapTick, dmTickKey, boostRefresh, swapAccess, fcKeysOf, fcLineupTick, fcSchedule, whyNotFull, TAG_DEFS, scanProbe, boostProbe, wiltProbe, multProbe, untouchProbe, keepProbe, dennisProbe, pfpProbe, dmOwner, testPredPushOnce, tzProbe, cfbPassProbe, routeId, realWait, realBusy } from './swaps.js';
import { watchEnv, readSlow, readUse, jobOverBudget, addJobUse, jobUse, jobHistory, capNow } from '../../lib/dbwatch.js';
import { packAllowed } from './kv.js';
import { testerPagesFor } from '../../lib/testers.js';
import { pollsTick } from './polls.js';
import { ODDS_TEAMS, ODDS_SPORT, ODDS_ALT } from '../../lib/teams.js';
import { pushTo } from '../../lib/webpush.js';
import { PLAYED_SQL, PAID_RATING } from '../../lib/played.js';

// One shared ET-day formatter: building one per call was slow and memory-hungry (2026-11-14).
const ET_DAY_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
/* Adding a column that already exists just errors (and is ignored). Each
   ALTER is tried once per server instance, not on every request. */
const ALTERED = new Set();
async function alterOnce(db, sql) {
  if (ALTERED.has(sql)) return;
  ALTERED.add(sql);
  await db.prepare(sql).run();
}


// GET /api/rax?sport=ncaam&season=2026
//
// Season earnings ("rax") straight from RS's own leaderboard endpoint —
// the same one the app's "Earnings (Total)" screen uses:
//   /userpassshop/<sport>/season/<year>/entity/player/section/earningstotal?before=N
//
//   ?probe=1        -> the raw first page, so the payload shape can be read
//   (no args)       -> walks every page and returns JSON
//   ?format=csv     -> the same, as a CSV download
//
// Read-only, and the sport/section are whitelisted: this is not a general
// proxy for the account token sitting in RS_AUTH_TOKEN.

const PAGE = 20;
const CHUNK_PAGES = 8;               // pages per request, so one call stays quick
const ALL_MAX_PAGES = 250;           // ?all=1 ceiling: 250 x 20 = 5,000 players
const LIST_MAX_PAGES = 700;          // player-list ceiling: 700 x 20 = 14,000
const LIST_CHUNK_PAGES = 60;         // pages per call, so a scheduled run finishes in time
const OWNERS_CHUNK_PAGES = 45;
// The leaderboard walk misses anyone too lightly owned to make it onto the
// shop list, so the leftovers are asked for one at a time. This is the size of
// one tick's worth of those.
const OWNERTOP_CHUNK = 45;
// Players per pass of the tournament-name and finishing-position walk.
const GOLFMETA_CHUNK = 25;
// While the queue is resting between seasons, the backfill keeps going but at
// a slower drip - the rest exists so the account doesn't look like a crawler,
// and 45 player lookups a minute for two hours would undo that.
const OWNERTOP_REST_CHUNK = 12;
const CONF_CHUNK = 60;               // teams per conference-backfill pass
const GAP_MS = 350;                  // breathing room between pages
const RETRIES = 3;                   // RS answers 429 under load
const SPORTS = new Set(['ncaam', 'ncaaf', 'nfl', 'soccer', 'nba', 'mlb', 'nhl', 'ufc', 'wnba',
                        'golf', 'tennis']);
const SECTIONS = new Set(['earningstotal', 'hotseason']);   // earnings | purchases

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj, null, 2), {
    status, headers: { 'content-type': 'application/json' }
  });
}

function hashidsEncode(number) {
  const saltChars = Array.from('realwebapp');
  const minLen = 16;
  const keepUnique = c => [...new Set(c)];
  const without = (c, x) => c.filter(ch => !x.includes(ch));
  const only = (c, k) => c.filter(ch => k.includes(ch));
  function shuffle(alpha, salt) {
    if (!salt.length) return alpha;
    let int, t = [...alpha];
    for (let i = t.length - 1, v = 0, p = 0; i > 0; i--, v++) {
      v %= salt.length; p += int = salt[v].codePointAt(0);
      const j = (int + v + p) % i; [t[i], t[j]] = [t[j], t[i]];
    }
    return t;
  }
  function toAlpha(n, alpha) {
    const id = []; let v = n;
    do { id.unshift(alpha[v % alpha.length]); v = Math.floor(v / alpha.length); } while (v > 0);
    return id;
  }
  let alpha = Array.from('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890');
  let seps  = Array.from('cfhistuCFHISTU');
  const uniq = keepUnique(alpha);
  alpha = without(uniq, seps);
  seps  = shuffle(only(seps, uniq), saltChars);
  if (!seps.length || alpha.length / seps.length > 3.5) {
    const sl = Math.ceil(alpha.length / 3.5);
    if (sl > seps.length) { seps.push(...alpha.slice(0, sl - seps.length)); alpha = alpha.slice(sl - seps.length); }
  }
  alpha = shuffle(alpha, saltChars);
  const gc = Math.ceil(alpha.length / 12);
  let guards;
  if (alpha.length < 3) { guards = seps.slice(0, gc); seps = seps.slice(gc); }
  else { guards = alpha.slice(0, gc); alpha = alpha.slice(gc); }
  const numId = number % 100;
  let ret = [alpha[numId % alpha.length]];
  const lottery = [...ret];
  alpha = shuffle(alpha, lottery.concat(saltChars, alpha));
  ret.push(...toAlpha(number, alpha));
  if (ret.length < minLen) ret.unshift(guards[(numId + ret[0].codePointAt(0)) % guards.length]);
  if (ret.length < minLen) ret.push(guards[(numId + ret[2].codePointAt(0)) % guards.length]);
  const half = Math.floor(alpha.length / 2);
  while (ret.length < minLen) {
    alpha = shuffle(alpha, alpha);
    ret.unshift(...alpha.slice(half)); ret.push(...alpha.slice(0, half));
    const ex = ret.length - minLen;
    if (ex > 0) ret = ret.slice(ex / 2, ex / 2 + minLen);
  }
  return ret.join('');
}


// ---------------------------------------------------------------------------
// Game-by-game logs
//
// Every game a player appeared in comes back on their season feed, each with
// the rax that game earned plus the full box line. One player per call, so the
// season is gathered a slice at a time into D1 and exported from there.

const GAMELOG_DDL = `CREATE TABLE IF NOT EXISTS gamelog (
  sport TEXT NOT NULL,
  season INTEGER NOT NULL,
  playerId INTEGER NOT NULL,
  gameId INTEGER NOT NULL,
  player TEXT, team TEXT, conference TEXT, jersey INTEGER, position TEXT,
  day TEXT, seasonType TEXT, opponent TEXT, homeAway TEXT,
  teamScore INTEGER, oppScore INTEGER, result TEXT,
  rating REAL,
  rax INTEGER,
  played INTEGER, min INTEGER, pts INTEGER, reb INTEGER, oreb INTEGER, dreb INTEGER,
  ast INTEGER, stl INTEGER, blk INTEGER, tov INTEGER, pf INTEGER, plusMinus INTEGER,
  fg TEXT, fgPct REAL, fg3 TEXT, fg3Pct REAL, ft TEXT, ftPct REAL, tsPct REAL,
  fantasyPts REAL, comments INTEGER,
  /* Each sport's own box line, as Real labels it. The columns above are
     basketball's, which is what the log was first built for, so a hockey
     row's time on ice or a receiver's targets had nowhere to go and were
     thrown away. This holds whatever the sport actually reports. */
  stats TEXT,
  PRIMARY KEY (sport, season, playerId, gameId)
)`;

// One row per event. Golf's game rows carry a gameId but nothing that names
// the tournament, and the name is the only thing that ties the same event
// together across years.
const TOURNAMENT_DDL = `CREATE TABLE IF NOT EXISTS tournament (
  sport TEXT NOT NULL, season INTEGER NOT NULL, gameId INTEGER NOT NULL,
  name TEXT, course TEXT, day TEXT,
  PRIMARY KEY (sport, season, gameId)
)`;

const OWNERS_DDL = `CREATE TABLE IF NOT EXISTS owners (
  sport TEXT NOT NULL,
  season INTEGER NOT NULL,
  playerId INTEGER NOT NULL,
  day TEXT NOT NULL,
  owners INTEGER,
  player TEXT,
  PRIMARY KEY (sport, season, playerId, day)
)`;

const GAMELOG_COLS = ['sport','season','playerId','gameId','player','team','conference','jersey','position',
  'day','seasonType','opponent','homeAway','teamScore','oppScore','result','rax','rating',
  'played','min','pts','reb','oreb','dreb','ast','stl','blk','tov','pf','plusMinus',
  'fg','fgPct','fg3','fg3Pct','ft','ftPct','tsPct','fantasyPts','comments','stats'];

// rax is filled by its own pass from the earnings screen, so the box-score
// insert leaves that column alone rather than blanking it.
const GAMELOG_FEED_COLS = GAMELOG_COLS.filter(c => c !== 'rax');
/* An upsert only writes when something actually changed. Re-walking a season
   used to rewrite every game row (and its indexes) even when nothing was new,
   and D1 bills every row written. */
const glChanged = keyCols => GAMELOG_FEED_COLS.filter(c => !keyCols.includes(c))
  .map(c => `gamelog.${c} IS NOT excluded.${c}`).join(' OR ');

// Earlier versions stored the game rating in a column called rax. Both
// statements are no-ops once they have run.
async function migrateGamelog(db) {
  await db.prepare(GAMELOG_DDL).run();
  try { await alterOnce(db, 'ALTER TABLE gamelog RENAME COLUMN rax TO rating'); } catch (e) {}
  try { await alterOnce(db, 'ALTER TABLE gamelog ADD COLUMN rax INTEGER'); } catch (e) {}
  try { await alterOnce(db, 'ALTER TABLE gamelog ADD COLUMN conference TEXT'); } catch (e) {}
  try { await alterOnce(db, 'ALTER TABLE gamelog ADD COLUMN stats TEXT'); } catch (e) {}
  // Without these the per-player owner lookup rescans the snapshot table for
  // every row, which turns a season view into a half-minute wait.
  try { await db.prepare(
    'CREATE INDEX IF NOT EXISTS owners_lookup ON owners (sport, season, playerId, day)').run(); } catch (e) {}
  try { await db.prepare(
    'CREATE INDEX IF NOT EXISTS owners_latest ON owners (sport, season, day)').run(); } catch (e) {}
  try { await db.prepare(
    'CREATE INDEX IF NOT EXISTS gamelog_scope ON gamelog (sport, season, playerId)').run(); } catch (e) {}
  try { await alterOnce(db, 'ALTER TABLE gamelog ADD COLUMN position TEXT'); } catch (e) {}
  try { await db.prepare(TOURNAMENT_DDL).run(); } catch (e) {}
  try { await db.prepare(
    'CREATE INDEX IF NOT EXISTS gamelog_event ON gamelog (sport, season, gameId)').run(); } catch (e) {}
  try { await db.prepare(
    'CREATE INDEX IF NOT EXISTS tournament_name ON tournament (sport, name)').run(); } catch (e) {}
}

// Turns one box score from the season feed into a flat row.
/* The box line as the sport itself reports it, kept small. Anything that
   amounts to nothing - a zero, a blank, an empty clock - is left out and
   read back as nothing, which roughly halves what a hockey row costs to
   store across a million and a half of them. */
const STAT_EMPTY = new Set(['', '0', '0.0', '00:00', '0:00', '0/0', '-', '--']);
function statBlob(b) {
  const out = {};
  for (const x of (b.statValues || [])) {
    if (!x || !x.label) continue;
    const key = String(x.label).trim();
    let v = x.value;
    if (v == null) continue;
    if (x.secondaryValue != null && String(x.secondaryValue) !== '') {
      v = `${v}/${x.secondaryValue}`;
    }
    const str = String(v).trim();
    if (STAT_EMPTY.has(str)) continue;
    const n = Number(str);
    out[key] = Number.isFinite(n) && String(n) === str ? n : str;
  }
  return Object.keys(out).length ? JSON.stringify(out) : null;
}

/* Performances from a player's season feed (2026-11-09): the game-log walk reads
   the same feed, so on every sweep it now keeps performances (box score id,
   Real's tags) up to date too - no separate pull for the season being played.
   Only rows that changed are written. */
const PERF_UPSERT = `INSERT INTO performances (id, sport, season, playerId, player, gameId, day,
         seasonType, teamId, oppTeamId, team, opponent, value, rarity, tags, stats,
         played, started, seenAt)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET value=excluded.value, tags=excluded.tags,
         stats=excluded.stats, day=excluded.day, seenAt=excluded.seenAt
       WHERE performances.value IS NOT excluded.value OR performances.tags IS NOT excluded.tags
         OR performances.stats IS NOT excluded.stats OR performances.day IS NOT excluded.day`;
function perfStatements(db, sport, season, boxScores) {
  const stmt = db.prepare(PERF_UPSERT), out = [];
  for (const r of (boxScores || [])) {
    if (!r || r.id == null) continue;
    if (!keepsPlays(sport, r.seasonType)) continue;
    const tg = [].concat(r.performanceTags || [], r.performanceTagsManual || [])
      .map(x => (x && x.id != null) ? Number(x.id) : Number(x)).filter(n => Number.isFinite(n));
    out.push(stmt.bind(
      Number(r.id), sport, Number(r.season || season),
      r.playerId == null ? null : Number(r.playerId), playName(r.player),
      r.gameId == null ? null : Number(r.gameId), r.day || null, r.seasonType || null,
      r.teamId == null ? null : Number(r.teamId),
      r.opponentTeamId == null ? null : Number(r.opponentTeamId),
      (r.team && r.team.key) || null, (r.awayTeam && r.awayTeam.key) || null,
      r.value == null ? null : Math.abs(Number(r.value)),
      null, tg.length ? tg.join(',') : null,
      r.topStats ? JSON.stringify(r.topStats).slice(0, 900) : null,
      r.played ? 1 : 0, r.started ? 1 : 0, Date.now()));
  }
  return out;
}

/* A doubleheader day: the day's earnings on its first game (lowest game id), 0 on the rest. */
function dhStatements(db, sport, season, pid, day, earned) {
  return [
    db.prepare(`UPDATE gamelog SET rax = ? WHERE sport = ? AND season = ? AND playerId = ? AND day = ? AND rax IS NOT ?
      AND gameId = (SELECT MIN(gameId) FROM gamelog WHERE sport = ? AND season = ? AND playerId = ? AND day = ?)`)
      .bind(earned, sport, Number(season), Number(pid), day, earned, sport, Number(season), Number(pid), day),
    db.prepare(`UPDATE gamelog SET rax = 0 WHERE sport = ? AND season = ? AND playerId = ? AND day = ? AND (rax IS NULL OR rax <> 0)
      AND gameId > (SELECT MIN(gameId) FROM gamelog WHERE sport = ? AND season = ? AND playerId = ? AND day = ?)`)
      .bind(sport, Number(season), Number(pid), day, sport, Number(season), Number(pid), day)
  ];
}
/* One-off (2026-11-09): every doubleheader day already in the game log was left
   at 0 (the rax pass skipped two-game days). For each sport-season, the players
   with a two-game day are asked for their earnings again, 30 a minute, and those
   days filled; then the season's saved pack and game-data copies are rebuilt.
   Progress in health (dhFix). */
const DH_SEASONS = [['mlb', 2026], ['mlb', 2025], ['mlb', 2024], ['mlb', 2023], ['mlb', 2022], ['wnba', 2026], ['wnba', 2025], ['wnba', 2024]];
const DH_KEY = 'dhfix_v1';
async function dhFixTick(env) {
  const db = env.RATEBOARD_DB, auth = env.RS_AUTH_TOKEN;
  if (!db || !auth) return;
  let st = null; try { st = JSON.parse((await env.RATEBOARD_KV.get(DH_KEY)) || 'null'); } catch (e) {}
  st = st || { i: 0, ids: null, pos: 0, fixed: 0, log: [] };
  if (st.i >= DH_SEASONS.length) return;
  const [sp, se] = DH_SEASONS[st.i];
  if (!st.ids) {
    const r = await db.prepare(`SELECT DISTINCT playerId AS p FROM (SELECT playerId, day FROM gamelog WHERE sport = ? AND season = ? GROUP BY playerId, day HAVING COUNT(*) > 1)`).bind(sp, se).all();
    st.ids = (r.results || []).map(x => Number(x.p)); st.pos = 0;
  }
  const part = st.ids.slice(st.pos, st.pos + 30);
  for (const id of part) {
    try {
      const d = await rsGet(`https://web.realapp.com/userpassearnings/${sp}/season/${se}/entity/player/${id}`, auth);
      const stmts = [];
      for (const e of ((d && d.earnings) || [])) if (e && e.day && e.earnings != null && Array.isArray(e.playerBoxScoreIds) && e.playerBoxScoreIds.length > 1) stmts.push(...dhStatements(db, sp, se, id, e.day, Number(e.earnings)));
      for (let i = 0; i < stmts.length; i += 40) await db.batch(stmts.slice(i, i + 40));
      st.fixed += stmts.length / 2;
    } catch (e) {}
    await sleep(80);
  }
  st.pos += part.length;
  if (st.pos >= st.ids.length) {
    // Season done: its saved copies are rebuilt with the new figures.
    try { await db.prepare(PACKSNAP_DDL).run(); await db.prepare('UPDATE pack_snap SET at = 0 WHERE sport = ? AND season = ?').bind(sp, se).run(); } catch (e) {}
    try { await env.RATEBOARD_KV.delete(`glsnap_v1_${sp}:${se}`); } catch (e) {}
    try { await env.RATEBOARD_KV.delete(`otdseason_v2_${sp}:${se}`); } catch (e) {}
    st.log.push(`${sp}:${se} ${st.ids.length} players`); st.i++; st.ids = null; st.pos = 0;
  }
  st.at = Date.now();
  try { await env.RATEBOARD_KV.put(DH_KEY, JSON.stringify(st)); } catch (e) {}
}

/* Doubleheader days, second pass (2026-11-25: Trea Turner's Jul 15 2023 doubleheader read 0 + 0 - Real lists it as
   one day of 9 rax over two box scores, but the first fix's read of him had failed (Real was answering 429s) and the
   failure was skipped, so the day stayed 0. Same for many others, in every sport - SGA's 2025 All-Star games too).
   Every player with a two-game day where every game is still at 0 is read again, as fast as Real answers (Dennis,
   06:58 AK: "run it as fast as you can"), ~50 s of reads each minute; a 429 waits a moment and tries the same player
   again instead of skipping him. Old seasons that earn no rax on Real are left out.
   Progress in health (dhFix2). */
const DH2_KEY = 'dhfix_v2';
/* Two accounts (Dennis, 07:46 AK: "don't use the swaps account but use the other account"): the board account and
   account 2 take turns; one that gets a 429 rests 2 minutes while the other carries on. */
const DH2_COOL = new Map();
async function dhFix2Tick(env) {
  const db = env.RATEBOARD_DB, toks = [env.RS_AUTH_TOKEN, env.RS_MARKET_TOKEN].filter(t => typeof t === 'string' && t.length > 20); if (!db || !toks.length) return;
  const tokNow = () => toks.find(t => !(DH2_COOL.get(t) > Date.now()));
  let st = null; try { st = JSON.parse((await env.RATEBOARD_KV.get(DH2_KEY)) || 'null'); } catch (e) {}
  if (st && st.done) return;
  if (st && st.lock > Date.now()) return;
  st = st || { q: null, pos: 0, fixed: 0, days: 0, errs: 0, seasons: [] };
  st.lock = Date.now() + 120000; await env.RATEBOARD_KV.put(DH2_KEY, JSON.stringify(st));
  if (!st.q) {
    const r = ((await db.prepare(`SELECT sport, season, playerId, GROUP_CONCAT(day) AS days FROM (SELECT sport, season, playerId, day FROM gamelog
      WHERE playerId IS NOT NULL GROUP BY sport, season, playerId, day HAVING COUNT(*) > 1 AND MAX(COALESCE(rax, 0)) = 0) GROUP BY sport, season, playerId`).all()).results) || [];
    const OLD = { nba: 2025, nfl: 2024, nhl: 2023 };   // before these, the seasons hold no rax on Real
    st.q = r.filter(x => !(OLD[x.sport] && Number(x.season) < OLD[x.sport])).map(x => [x.sport, Number(x.season), Number(x.playerId), String(x.days || '')]); st.pos = 0; st.days = r.reduce((t, x) => t + String(x.days || '').split(',').length, 0);
    await env.RATEBOARD_KV.put(DH2_KEY, JSON.stringify(st));   // kept at once, so a slow minute can't start the list over
  }
  const touched = new Set(st.seasons);
  const t0 = Date.now(); let r429 = 0;
  while (Date.now() - t0 < 48000 && st.pos < st.q.length) {
    const [sp, se, id, days] = st.q[st.pos], want = new Set(days.split(',')), auth = tokNow();
    if (!auth) break;   // both accounts resting
    try {
      const d = await rsGet(`https://web.realapp.com/userpassearnings/${sp}/season/${se}/entity/player/${id}`, auth);
      const stmts = [];
      for (const e of ((d && d.earnings) || [])) if (e && want.has(String(e.day)) && e.earnings != null && Number(e.earnings) > 0) { stmts.push(...dhStatements(db, sp, se, id, String(e.day), Number(e.earnings))); st.fixed++; }
      for (let i = 0; i < stmts.length; i += 40) await db.batch(stmts.slice(i, i + 40));
      if (stmts.length) touched.add(`${sp}:${se}`);
      st.pos++; r429 = 0;
    } catch (e) {
      // 429: Real wants a breather - the minute ends and the same player is tried first next minute (2026-11-25: retrying at once kept the account blocked).
      if (/\b429\b/.test(String(e.message || e))) { st.r429 = (st.r429 || 0) + 1; DH2_COOL.set(auth, Date.now() + 120000); continue; }
      st.errs++; st.pos++;   // anything else: move on
    }
    await sleep(350);   // ~100 a minute: the first try at full speed (186 in a minute) got the account blocked
    if (st.pos % 25 === 0) { st.seasons = [...touched]; st.at = Date.now(); try { await env.RATEBOARD_KV.put(DH2_KEY, JSON.stringify(st)); } catch (e) {} }
  }
  st.seasons = [...touched];
  if (st.pos >= st.q.length) {
    // Done: the saved copies of every season that changed are rebuilt with the new figures.
    for (const k of st.seasons) { const [sp, se] = k.split(':');
      try { await db.prepare(PACKSNAP_DDL).run(); await db.prepare('UPDATE pack_snap SET at = 0 WHERE sport = ? AND season = ?').bind(sp, Number(se)).run(); } catch (e) {}
      try { await env.RATEBOARD_KV.delete(`glsnap_v1_${sp}:${se}`); } catch (e) {}
      try { await env.RATEBOARD_KV.delete(`otdseason_v2_${sp}:${se}`); } catch (e) {} }
    st.done = Date.now(); st.q = null;
  }
  st.at = Date.now(); st.lock = 0;
  try { await env.RATEBOARD_KV.put(DH2_KEY, JSON.stringify(st)); } catch (e) {}
}

/* Alternate jersey codes (2026-11-25, gnad: Real lists Heat City Edition games as "VICE", and since a player's latest
   game sets his team, Giannis and Bam had no NBA boost game). Stored under the real team code. */
const TEAM_ALT = { nba: { VICE: 'MIA' } };
const teamAlt = (sp, t) => (t && TEAM_ALT[sp] && TEAM_ALT[sp][t]) || t || null;
function gamelogRow(sport, season, b) {
  const sv = {};
  for (const x of (b.statValues || [])) if (x && x.label) sv[x.label] = x;
  const val = k => { const x = sv[k]; return x && x.value != null ? x.value : null; };
  const numv = k => { const v = val(k); const n = Number(v); return Number.isFinite(n) ? n : null; };
  const pct = k => { const x = sv[k]; if (!x) return null;
    const n = Number(String(x.secondaryValue == null ? '' : x.secondaryValue).replace('%', ''));
    return Number.isFinite(n) ? n : null; };

  const isHome = b.homeTeamId != null && b.teamId != null && b.homeTeamId === b.teamId;
  const oppTeam = isHome ? (b.awayTeam || {}) : (b.homeTeam || {});
  const p = b.player || {};
  const t = b.team || {};
  const rating = Number(b.value);

  return {
    sport, season: Number(season), playerId: b.playerId, gameId: b.gameId,
    player: [p.firstName, p.lastName].filter(Boolean).join(' ').trim() || null,
    team: teamAlt(sport, t.key), conference: t.conference || null,
    jersey: p.jersey == null ? null : Number(p.jersey), position: b.position || null,
    day: b.day || null, seasonType: b.seasonType || null,
    opponent: oppTeam.key || null, homeAway: isHome ? 'home' : 'away',
    teamScore: isHome ? b.homeTeamScore : b.awayTeamScore,
    oppScore: isHome ? b.awayTeamScore : b.homeTeamScore,
    result: b.gameResultLabel || null,
    rating: Number.isFinite(rating) ? rating : null,
    played: b.played ? 1 : 0,
    min: numv('min'), pts: numv('pts'), reb: numv('reb'), oreb: numv('oreb'), dreb: numv('dreb'),
    ast: numv('ast'), stl: numv('stl'), blk: numv('blk'), tov: numv('to'), pf: numv('pf'),
    plusMinus: numv('+/-'),
    fg: val('fg') == null ? null : String(val('fg')), fgPct: pct('fg') != null ? pct('fg') : numv('fg%'),
    fg3: val('3fg') == null ? null : String(val('3fg')), fg3Pct: pct('3fg'),
    ft: val('fts') == null ? null : String(val('fts')), ftPct: pct('fts'),
    tsPct: numv('ts%'),
    fantasyPts: b.fantasyStats && b.fantasyStats.default != null ? Number(b.fantasyStats.default) : null,
    comments: b.commentCount == null ? null : Number(b.commentCount),
    stats: statBlob(b)
  };
}

// A page that keeps calling a collector until it reports nothing left, so a
// whole season can be gathered from one click.
function runnerHtml(opts) {
  const esc = t => String(t).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
  return '<!doctype html><meta charset="utf-8">'
    + '<title>' + esc(opts.title) + '</title>'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<style>'
    + ':root{color-scheme:light dark}'
    + 'body{font:15px/1.5 system-ui,sans-serif;margin:0;padding:20px;max-width:760px}'
    + 'h1{font-size:18px;margin:0 0 4px}p{margin:0 0 14px;opacity:.75}'
    + '#bar{height:10px;border-radius:5px;background:#8883;overflow:hidden;margin:14px 0}'
    + '#fill{height:100%;width:0;background:#2b8a3e;transition:width .4s}'
    + '#log{white-space:pre-wrap;font:12px/1.45 ui-monospace,monospace;background:#8881;'
    + 'border-radius:8px;padding:10px;max-height:50vh;overflow:auto}'
    + 'a.btn{display:inline-block;margin-top:14px;padding:9px 14px;border-radius:8px;'
    + 'background:#2b8a3e;color:#fff;text-decoration:none;font-weight:600}a.btn[hidden]{display:none}'
    + '</style>'
    + '<h1>' + esc(opts.title) + '</h1>'
    + '<p id="sub">Starting&hellip; leave this tab open.</p>'
    + '<div id="bar"><div id="fill"></div></div><div id="log"></div>'
    + '<a class="btn" id="dl" hidden href="' + esc(opts.dlUrl) + '">' + esc(opts.dlLabel || 'Download the CSV') + '</a>'
    + '<script>\n'
    + 'var PASS=' + JSON.stringify(opts.passUrl) + ';\n'
    + 'var sub=document.getElementById("sub"),fill=document.getElementById("fill"),'
    + 'log=document.getElementById("log"),dl=document.getElementById("dl"),stalled=-1;\n'
    + 'function say(t){log.textContent+=t;log.scrollTop=log.scrollHeight}\n'
    + 'async function pass(){\n'
    + '  var r=await fetch(PASS,{cache:"no-store"});\n'
    + '  var rd=r.body.getReader(),dec=new TextDecoder(),buf="",state=null;\n'
    + '  for(;;){var c=await rd.read();if(c.done)break;var t=dec.decode(c.value,{stream:true});\n'
    + '    buf+=t;say(t);var m=buf.match(/##STATE (\\d+) (\\d+) (\\d+)/);\n'
    + '    if(m)state={have:+m[1],total:+m[2],left:+m[3]};}\n'
    + '  return state;}\n'
    + '(async function(){\n'
    + '  for(var i=0;i<60;i++){var s=null;\n'
    + '    try{s=await pass()}catch(e){say("\\nnetwork hiccup: "+e+"\\nretrying...\\n");await new Promise(r=>setTimeout(r,4000));continue}\n'
    + '    if(!s){say("\\n(setting up - continuing)\\n");await new Promise(r=>setTimeout(r,1500));continue}\n'
    + '    fill.style.width=(100*s.have/Math.max(1,s.total)).toFixed(1)+"%";\n'
    + '    sub.textContent=s.have.toLocaleString()+" of "+s.total.toLocaleString()+" players done";\n'
    + '    if(s.left<=0){sub.textContent="Done - "+s.total.toLocaleString()+" players.";dl.hidden=false;return}\n'
    + '    if(s.left===stalled){say("\\nno progress on that pass - stopping.\\n");dl.hidden=false;return}\n'
    + '    stalled=s.left;say("\\n--- next pass ---\\n");}\n'
    + '  sub.textContent="Stopped after 60 passes - reopen this page to carry on.";dl.hidden=false;})();\n'
    + '</' + 'script>';
}

function rsHeaders(auth) {
  return {
    'Accept': 'application/json',
    'Origin': 'https://realsports.io',
    'Referer': 'https://realsports.io/',
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Safari/605.1.15',
    'real-auth-info':     auth,
    'real-device-type':   'desktop_web',
    'real-device-uuid':   '310a20be-9ef8-4ee0-802f-5b1cffb5dd5e',
    'real-version':       '36',
    'real-request-token': hashidsEncode(Date.now()),
  };
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// RS throttles hard when pages are pulled back to back, so each page is spaced
// out and a 429 is waited on rather than thrown straight at the caller.

/* One-off (2026-11-12): where Real keeps its prediction markets. Reads a few
   recent/upcoming games and some likely list endpoints with the game-data
   token and keeps only key paths that look like markets/odds/predictions. */
async function predProbe(env) {
  const K = 'diag_pred_1112';
  try { if (await env.RATEBOARD_KV.get(K)) return; await env.RATEBOARD_KV.put(K, JSON.stringify({ running: 1 }), { expirationTtl: 86400 }); } catch (e) { return; }
  const auth = env.RS_AUTH_TOKEN, out = { at: Date.now(), games: [], lists: [] };
  const RX = /predict|market|odds|prob|wager|pick|forecast|line|spread|moneyline|price/i;
  const walk = (o, path, acc, d) => { if (!o || typeof o !== 'object' || d > 5 || acc.length > 60) return;
    for (const [k, v] of Object.entries(o)) { const p = path + '.' + k;
      if (RX.test(k)) acc.push([p, typeof v === 'object' ? JSON.stringify(v).slice(0, 300) : String(v).slice(0, 80)]);
      if (v && typeof v === 'object') walk(Array.isArray(v) ? v.slice(0, 2) : v, p, acc, d + 1); } };
  try {
    for (const sp of ['nba', 'nhl', 'nfl', 'ncaaf']) {
      const r = await env.RATEBOARD_DB.prepare('SELECT MAX(gameId) AS g FROM gamelog WHERE sport=?').bind(sp).first();
      const g0 = Number(r && r.g) || 0; if (!g0) continue;
      for (const gid of [g0, g0 + 1, g0 + 3, g0 + 8]) {
        try { const d = await rsGet(`https://web.realapp.com/games/${gid}/sport/${sp}`, auth); const acc = []; walk(d, '', acc, 0);
          out.games.push({ sp, gid, keys: Object.keys(d || {}).slice(0, 40), hits: acc, status: d && (d.status || (d.game && d.game.status)) || null }); }
        catch (e) { out.games.push({ sp, gid, err: String(e.message || e).slice(0, 120) }); }
        await sleep(1200);
      }
    }
    const day = new Date(Date.now() - 9 * 3600000).toISOString().slice(0, 10);
    for (const u of ['predictions', 'predictionmarkets', 'markets', 'predictions?sport=nba', 'markets?sport=nba', 'sports/nba/games', `games?sport=nba&date=${day}`, 'games/sport/nba', 'home', 'home/sport/nba', 'sport/nba/home', 'explore', 'picks', 'predictions/sport/nba']) {
      try { const res = await fetch('https://web.realapp.com/' + u, { headers: rsHeaders(auth) }); const t = await res.text(); let d = null; try { d = JSON.parse(t); } catch (e) {}
        const acc = []; if (d) walk(d, '', acc, 0);
        out.lists.push({ u, st: res.status, keys: d && typeof d === 'object' ? Object.keys(d).slice(0, 30) : t.slice(0, 80), hits: acc.slice(0, 25) }); }
      catch (e) { out.lists.push({ u, err: String(e.message || e).slice(0, 100) }); }
      await sleep(1200);
    }
    out.done = 1;
  } catch (e) { out.err = String(e.message || e).slice(0, 200); }
  try { await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 86400 }); } catch (e) {}
}


/* Bulk rating listings (Dennis, 2026-11-15, second design - kind to account 2):
   1. One full scan of the list, once (Real gives 10 a page, soonest ending first;
      the next page is beforeEndsAt = the last one's end time), 6 pages a minute.
   2. Then every BULK_EVERY minutes, a short watch:
      - the listings ending in the next 10 minutes (their last bids), and
      - only new listings: a new one ends 12/24/48/72 hours after it's listed,
        so just the slice of the list ending that far past the last watch.
   3. Ended listings: their final result read once each (the listing's own page,
      if Real gives it), else the last price seen - saved in bulk_results.
   One request every 10 seconds always; a refusal (401/403/429) pauses it 30 minutes. */
const BULK_DDL = `CREATE TABLE IF NOT EXISTS bulk_listings (id INTEGER PRIMARY KEY, endsAt INTEGER, sport TEXT, season INTEGER, playerId INTEGER, name TEXT,
  rarity TEXT, rating REAL, mult TEXT, buyNow REAL, minBid REAL, curBid REAL, bids INTEGER, value REAL, cards INTEGER, serial TEXT, seller TEXT, seenAt INTEGER)`;
const BULK_RES_DDL = `CREATE TABLE IF NOT EXISTS bulk_results (id INTEGER PRIMARY KEY, endsAt INTEGER, sport TEXT, season INTEGER, playerId INTEGER, name TEXT,
  rarity TEXT, rating REAL, mult TEXT, buyNow REAL, minBid REAL, price REAL, bids INTEGER, how TEXT, lastSeenBid REAL, lastSeenAt INTEGER, savedAt INTEGER)`;
/* One-off diag (2026-12-18, Dennis: the 500,000 Kirk Cousins "sale" was a listing taken down, 0 bids): how it was saved,
   and what Real's own read of that listing says now. Booleans and amounts only (no user ids). */
export async function cousinsDiag1218(env) {
  const kv = env.RATEBOARD_KV, db = env.RATEBOARD_DB, tok = env.RS_MARKET_TOKEN; try { if (await kv.get('cousins_diag_1218')) return; await kv.put('cousins_diag_1218', JSON.stringify({ pending: true }), { expirationTtl: 3 * 86400 }); } catch (e) { return; }
  const o = { at: Date.now() };
  try { const x = await db.prepare("SELECT * FROM bulk_results WHERE name LIKE '%Cousins%' AND price >= 400000 ORDER BY price DESC LIMIT 1").first();
    if (x) { o.saved = { how: x.how, bids: x.bids, price: x.price, buyNow: x.buyNow, minBid: x.minBid, lastSeenBid: x.lastSeenBid, savedMinusEndsMin: Math.round(((x.savedAt || 0) - (x.endsAt || 0)) / 60000), endedEarly: x.lastSeenAt && x.endsAt ? x.endsAt - x.lastSeenAt : null };
      if (tok) { const res = await fetch(`https://web.realapp.com/cardmarketplacelistings/${x.id}`, { headers: rsHeaders(tok) }); o.liveStatus = res.status;
        if (res.ok) { const d = await res.json().catch(() => null), L = d ? (d.listing || d) : null;
          if (L) o.live = { status: L.status ?? null, hasPurchaser: L.purchasedUserId != null, finalPurchaseAmount: L.finalPurchaseAmount ?? null, buyNowPrice: L.buyNowPrice ?? null, numBids: L.numBids ?? null, keys: Object.keys(L).slice(0, 40) }; } } }
    const bn = ((await db.prepare("SELECT how, COUNT(*) AS n FROM bulk_results WHERE price IS NOT NULL GROUP BY how").all()).results) || []; o.byHow = bn;
    o.buyNowZeroBidsAtBuyNow = (await db.prepare("SELECT COUNT(*) AS n FROM bulk_results WHERE how='buy now' AND (bids IS NULL OR bids=0) AND price = buyNow").first()).n;
  } catch (e) { o.err = String(e.message || e).slice(0, 160); }
  await kv.put('cousins_diag_1218', JSON.stringify(o), { expirationTtl: 3 * 86400 });
}
const BULK_GAP = 10000, BULK_FULL_PER_MIN = 6, BULK_EVERY = 5, BULK_ON = true;
const BULK_HOURS = [12, 24, 48, 72];
/* Bulk alerts (2026-11-19, Dennis: "I wanna know what 300-400 rax auctions go up"): a new listing whose price is in
   the member's range sends a push - buy now, current/min bid, or either. Set on Notifications (Dennis only for now).
   Up to 4 single alerts per batch, more become one summary; at most 30 an hour. */
const BULK_SPN = { nba: 'NBA', ncaam: 'CBB', nfl: 'NFL', ncaaf: 'CFB', nhl: 'NHL', mlb: 'MLB', wnba: 'WNBA', golf: 'Golf', soccer: 'FC', ufc: 'UFC' };
/* Bulk deal alerts (2026-11-20, Dennis: "notifications for brand new listings that are really cheap ... not listings
   about to end because there's a bid on it"). Only listings just put up (their end time is 12/24/48/72 hours out,
   give or take the 5-minute watch), with a buy now at least his % under the usual price: the median rax per rating
   point of that player and season's sales in the last 30 days (3+ sales), else the same rarity's (8+), times the
   listing's rating. Optional rax range, sports and rarities. Push only (bot DMs stay off); at most 30 an hour.
   (The first version, 2026-11-19, also caught old listings seen for the first time near their end - turned off.) */
const BULK_ALERTS_ON = true;
async function bulkAlerts(env, db, L) {
  if (!BULK_ALERTS_ON) return;
  const now = Date.now(), isNew = x => x.endsAt && BULK_HOURS.some(h => { const d = h * 3600000 - (x.endsAt - now); return d >= -2 * 60000 && d <= (BULK_EVERY + 5) * 60000; });
  L = L.filter(x => isNew(x) && x.buyNow > 0 && x.rating > 0); if (!L.length) return;
  let users = []; try { users = JSON.parse((await env.RATEBOARD_KV.get('push_bulk_users_v1')) || '[]') || []; } catch (e) {}
  if (!users.length) return;
  // The usual price of each listing.
  const med = a => { const x = a.slice().sort((p, q) => p - q), m = x.length >> 1; return x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2; };
  for (const x of L) {
    /* Per rarity (2026-12-21: survey request "cheap Iconics"): a rating point is worth far more at Mystic and Iconic, so
       the usual price comes from the player's sales at the same rarity (3+), as Deals does since 2026-12-03 - mixing all
       his rarities made every Iconic look cheap. */
    const fam = String(x.rarity || '').trim().split(/\s+/)[0];
    try { const a = ((await db.prepare("SELECT price, rating FROM bulk_results WHERE sport=? AND season=? AND playerId=? AND rarity LIKE ? AND price IS NOT NULL AND rating > 0 AND endsAt > ? LIMIT 400").bind(x.sport, x.season, x.playerId, fam + '%', now - 30 * 86400000).all()).results || []).map(r => r.price / r.rating);
      if (a.length >= 3) { x.usual = med(a) * x.rating; x.basis = a.length + ' sales'; continue; }
      const b = ((await db.prepare("SELECT price, rating FROM bulk_results WHERE sport=? AND season=? AND rarity LIKE ? AND price IS NOT NULL AND rating > 0 AND endsAt > ? LIMIT 400").bind(x.sport, x.season, fam + '%', now - 30 * 86400000).all()).results || []).map(r => r.price / r.rating);
      if (b.length >= 8) { x.usual = med(b) * x.rating; x.basis = 'same rarity'; } } catch (e) {} }
  for (const who of users) {
    let p = {}; try { p = (JSON.parse((await env.RATEBOARD_KV.get('push_prefs_v1_' + who)) || '{}') || {}).bulk || {}; } catch (e) {}
    if (!p.on) continue;
    const cut = Math.max(5, Math.min(80, Number(p.cut) || 25)) / 100, lo = Number(p.min) || 0, hi = Number(p.max) || 1e9;
    const sps = Array.isArray(p.sports) && p.sports.length ? new Set(p.sports) : null, rars = Array.isArray(p.rarities) && p.rarities.length ? p.rarities.map(r => r.toLowerCase()) : null;
    const hit = L.filter(x => x.usual > 0 && x.buyNow <= x.usual * (1 - cut) && x.buyNow >= lo && x.buyNow <= hi
      && (!sps || sps.has(x.sport)) && (!rars || rars.some(f => String(x.rarity || '').toLowerCase().startsWith(f)))).sort((a, b) => b.usual - b.buyNow - (a.usual - a.buyNow));
    if (!hit.length) continue;
    const HK = 'bulkpush_n_' + who + '_' + Math.floor(now / 3600000); let used = Number(await env.RATEBOARD_KV.get(HK)) || 0;
    for (const x of hit) { if (used >= 30) break;
      const off = Math.round((1 - x.buyNow / x.usual) * 100), nm = `${x.name || 'Auction'}${x.rarity ? ' ' + x.rarity : ''}${x.rating ? ' ' + Math.round(x.rating) : ''}`;
      const q = new URLSearchParams({ deal: x.id, n: nm, p: Math.round(x.buyNow), v: Math.round(x.usual), s: `${BULK_SPN[x.sport] || x.sport || ''} ${x.season || ''}`.trim(), e: x.endsAt });
      await pushTo(env, db, who, { title: `Cheap bulk · ${nm} · ${off}% under`, body: `Buy now ${Math.round(x.buyNow).toLocaleString()} rax (usually ~${Math.round(x.usual).toLocaleString()}, ${x.basis}) · ${BULK_SPN[x.sport] || x.sport || ''} ${x.season || ''} · just listed`,
        url: '/bulk#' + q.toString(), tag: 'bulk-' + x.id }); used++; }
    await env.RATEBOARD_KV.put(HK, String(used), { expirationTtl: 7200 }).catch(() => {});
  }
}



async function bulkTick(env) {
  const tok = env.RS_MARKET_TOKEN, db = env.RATEBOARD_DB; if (!BULK_ON || !tok || !db) return;
  if (await realWait(env, 'bulk')) return;   // scans first (2026-11-17), at most 15 minutes
  /* CBB market sweep first (2026-11-19): both run on account 2, so bulk waits while a sweep is mid-way
     (state touched in the last 2 minutes), and carries on between sweeps. */
  // (Off again the same day: a CBB sweep runs for hours - Real hands back 10 listings a page - so bulk shares the account instead of waiting.)
  const SK = 'bulk_state_v2';
  let st = {}; try { st = JSON.parse((await env.RATEBOARD_KV.get(SK)) || '{}') || {}; } catch (e) {}
  if (st.pauseUntil && Date.now() < st.pauseUntil) return;
  try { if (await env.RATEBOARD_KV.get('bulk_pause_live')) return; } catch (e) {}   // a live read (alerts, Refresh) got a 429 (2026-12-21)
  /* A run still going (runs take ~8 min). It saves a heartbeat every few requests (2026-12-17: every deploy restarts the
     server and kills the run mid-way, and its lock then held the next one off for 12 minutes - with deploys every few
     minutes, nothing finished for 90 minutes). No heartbeat for 2 minutes = that run is dead. */
  if (st.lock && (st.beat && st.beat > st.lock ? Date.now() - st.beat < 2 * 60000 : Date.now() - st.lock < 12 * 60000)) return;
  const full = !st.fullDone, watchDue = !full && Date.now() >= (st.nextWatch || 0);
  if (!full && !watchDue) return;
  st.lock = Date.now(); st.beat = 0; await env.RATEBOARD_KV.put(SK, JSON.stringify(st));
  await db.prepare(BULK_DDL).run(); await db.prepare(BULK_RES_DDL).run();
  try { await alterOnce(db, 'ALTER TABLE bulk_listings ADD COLUMN missAt INTEGER'); } catch (e) {}
  try { await alterOnce(db, 'ALTER TABLE bulk_listings ADD COLUMN firstAt INTEGER'); } catch (e) {}
  const base = 'cohort=all&listingType=userpassfull&prestige=all&rarity=all';
  const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
  let n = 0, stop = false;
  // One request, spaced BULK_GAP from the last; false once Real refuses.
  const get = async path => {
    if (stop) return null;
    if (n++) await sleep(BULK_GAP);
    let res, d = null;
    try { res = await fetch('https://web.realapp.com/' + path, { headers: rsHeaders(tok) }); d = await res.json().catch(() => null); } catch (e) { st.err = String(e.message || e).slice(0, 120); return null; }
    st.reqs = (st.reqs || 0) + 1; st.lastAt = Date.now();
    if (n % 3 === 1) { st.beat = Date.now(); env.RATEBOARD_KV.put(SK, JSON.stringify(st)).catch(() => {}); }   // heartbeat + progress
    if (!res.ok) { st.err = `Real said ${res.status}`; st.errAt = Date.now(); if ([401, 403, 429].includes(res.status)) { st.pauseUntil = Date.now() + 30 * 60000; stop = true; } return { status: res.status, d }; }
    st.err = null; return { status: 200, d };
  };
  const save = async L => {
    const now = Date.now(), stmts = [];
    // New listings (not seen before), for bulk alerts - only once the first full scan is done, so it doesn't fire for everything.
    let known = null;
    if (st.fullDone && L.length) { try { const ids = L.map(x => Number(x.id)).filter(Boolean), q = ids.map(() => '?').join(',');
      known = new Set(((await db.prepare(`SELECT id FROM bulk_listings WHERE id IN (${q}) UNION SELECT id FROM bulk_results WHERE id IN (${q})`).bind(...ids, ...ids).all()).results || []).map(r => Number(r.id))); } catch (e) { known = null; } }
    // Saving replaces the row, so the time it went up is carried over.
    const firstOf = new Map(); if (L.length) { try { const ids = L.map(x => Number(x.id)).filter(Boolean); for (const r of ((await db.prepare(`SELECT id, firstAt FROM bulk_listings WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all()).results || [])) firstOf.set(Number(r.id), r.firstAt); } catch (e) {} }
    const upAt = ends => { const h = BULK_HOURS.find(h => { const d = h * 3600000 - (ends - now); return d >= -2 * 60000 && d <= (BULK_EVERY + 5) * 60000; }); return h ? Math.min(now, ends - h * 3600000) : null; };
    const fresh = [];
    for (const x of L) { const c = x.card || {}, e = c.entity || {}, b = c.boostInfo || {};
      stmts.push(db.prepare(`INSERT OR REPLACE INTO bulk_listings (id, endsAt, sport, season, playerId, name, rarity, rating, mult, buyNow, minBid, curBid, bids, value, cards, serial, seller, seenAt, firstAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .bind(Number(x.id), Date.parse(x.endsAt) || null, x.sport || c.sport || null, Number(x.season || c.season) || null, Number(x.playerId || x.entityId) || null,
          String((e.firstName && e.lastName ? e.firstName + ' ' + e.lastName : '') || c.label || e.displayName || '').slice(0, 80),
          b.rarityLabel || x.rarity || null, num(c.boostValue), b.multiplier != null ? String(b.multiplier) : null, num(x.buyNowPrice), num(x.minBidPrice), num(x.currentBidAmount),
          Number(x.numBids) || 0, num(x.value), Array.isArray(x.linkedCardIds) ? x.linkedCardIds.length : null, c.serialNumber != null ? String(c.serialNumber) : null, x.userId != null ? String(x.userId) : null, now,
          // When it went up, as close as the site knows: only for one seen new that started in the last minutes.
          firstOf.has(Number(x.id)) ? firstOf.get(Number(x.id)) : known && !known.has(Number(x.id)) ? upAt(Date.parse(x.endsAt)) : null));
      if (known && !known.has(Number(x.id))) fresh.push({ id: Number(x.id), endsAt: Date.parse(x.endsAt) || null, sport: x.sport || c.sport || null, season: Number(x.season || c.season) || null, playerId: Number(x.playerId || x.entityId) || null,
        name: String((e.firstName && e.lastName ? e.firstName + ' ' + e.lastName : '') || c.label || e.displayName || '').slice(0, 80), rarity: b.rarityLabel || x.rarity || null, rating: num(c.boostValue),
        buyNow: num(x.buyNowPrice), bid: num(x.currentBidAmount) ?? num(x.minBidPrice) }); }
    if (stmts.length) await db.batch(stmts);
    if (fresh.length) await bulkAlerts(env, db, fresh).catch(() => {});
    // Player alerts on these players right away, not on the next 5-minute check (2026-12-21: survey request "faster").
    if (fresh.length) await bulkWatchFresh(env, fresh).catch(() => {});
  };
  const page = async cursor => { const r = await get(`cardmarketplacelistings?${cursor ? 'beforeEndsAt=' + encodeURIComponent(cursor) + '&' : ''}${base}`);
    if (!r || r.status !== 200) return null; const L = (r.d && r.d.listings) || []; if (r.d && r.d.listingCount != null) st.count = r.d.listingCount; await save(L); return L; };
  // Walk pages from a start time until past an end time (or out of pages).
  /* Each walk notes the stretch of end times it read in full (2026-11-26, members: listings bought out early or
     re-bid still showed hours left at the old price). A listing in that stretch that didn't come back is gone. */
  const runStart = Date.now(), spans = [];
  const walk = async (from, until, maxPages) => { let cur = from, pages = 0; const a = from ? Date.parse(from) : Date.now();
    const done = (c, end) => { if (end > a) spans.push([a, end]); return { done: true, cur: c }; };
    while (pages < maxPages && !stop) { const L = await page(cur); pages++; if (!L) return { done: false, cur }; if (!L.length) return done(cur, Infinity);
      const last = L[L.length - 1], le = Date.parse(last.endsAt); const nx = last.endsAt === cur ? new Date(le + 1).toISOString() : last.endsAt;
      if (L.length < 10) return done(nx, Infinity);
      if (until && le >= until) return done(nx, le - 1);
      cur = nx; }
    if (cur && Date.parse(cur) > a) spans.push([a, Date.parse(cur) - 1]);
    return { done: false, cur }; };
  // One listing read on its own: gone (bought, ended, pulled) goes to the results, else its bid and time are updated.
  const checkOne = async x => {
    await sleep(BULK_GAP); let r = null;
    try { const res = await fetch(`https://web.realapp.com/cardmarketplacelistings/${x.id}`, { headers: rsHeaders(tok) }); st.reqs = (st.reqs || 0) + 1; r = { status: res.status, d: res.ok ? await res.json().catch(() => null) : null }; } catch (e) { return; }
    if (r.status === 429) { st.pauseUntil = Date.now() + 30 * 60000; stop = true; return; }
    const L = r.status === 200 && r.d ? (r.d.listing || r.d) : null;
    const gone = r.status === 403 || r.status === 404 || r.status === 410 || (L && (L.purchasedUserId != null || L.finalPurchaseAmount != null || /sold|complete|purchas|cancel|expire|closed/i.test(String(L.status || ''))));
    /* Sold only with a buyer (2026-12-18: Real fills finalPurchaseAmount on a listing the seller took down too - a 500,000
       Kirk Cousins with 0 bids and no buyer was saved as a buy-now). */
    if (gone) { const price = L ? (num(L.finalPurchaseAmount) ?? null) : null, sold = !!(L && L.purchasedUserId != null);
      const how = sold ? (num(L.buyNowPrice) != null && price === num(L.buyNowPrice) ? 'buy now' : 'sold') : 'unsold';
      await db.prepare(`INSERT OR REPLACE INTO bulk_results (id, endsAt, sport, season, playerId, name, rarity, rating, mult, buyNow, minBid, price, bids, how, lastSeenBid, lastSeenAt, savedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .bind(x.id, Math.min(Date.now(), x.missAt || x.endsAt || Date.now()), x.sport, x.season, x.playerId, x.name, x.rarity, x.rating, x.mult, x.buyNow, x.minBid, sold ? (price ?? x.buyNow) : null, x.bids, how, x.curBid, x.seenAt, Date.now()).run();   // dated when it went missing (2026-12-21)
      await db.prepare('DELETE FROM bulk_listings WHERE id=?').bind(x.id).run(); st.goneN = (st.goneN || 0) + 1; await bulkGoneNote(env, [x.id]); }
    else if (L) await db.prepare('UPDATE bulk_listings SET curBid=?, bids=?, endsAt=?, seenAt=? WHERE id=?').bind(num(L.currentBidAmount), Number(L.numBids) || 0, Date.parse(L.endsAt) || x.endsAt, Date.now(), x.id).run();
  };
  try {
    if (full) {
      // 1. The one full scan, a minute's worth at a time.
      const r = await walk(st.fullCursor || null, null, BULK_FULL_PER_MIN);
      st.fullCursor = r.cur;
      if (r.done && !stop) { st.fullDone = Date.now(); st.lastWatch = Date.now(); st.nextWatch = Date.now() + BULK_EVERY * 60000; }
    } else {
      // 2a. Ending in the next hour (their bids and times, read every run - was the next 10 minutes).
      const now = Date.now();
      await walk(null, now + 60 * 60000, 6);
      // 2b. New listings only: the slice ending 12/24/48/72h after the last watch up to now.
      const since = st.lastWatch || now - BULK_EVERY * 60000;
      for (const h of BULK_HOURS) { if (stop) break; await walk(new Date(since + h * 3600000 - 60000).toISOString(), now + h * 3600000, 3); }
      /* 2c. The listings Best deals would show (2026-11-16: many were already bought - a buy-now
         goes before it ends and the watch only reads ending ones). The top 8 by profit are read
         one by one; one that's gone is moved to the results as sold at buy now. */
      if (!stop) { try {
        // Per rarity (2026-12-03, same as the page: a rating point is worth far more at higher rarities).
        const tierOf = x => String(x.rarity || '').trim().split(/\s+/)[0].toLowerCase();
        const hist = ((await db.prepare("SELECT sport, season, playerId, rarity, price, rating FROM bulk_results WHERE price IS NOT NULL AND rating > 0 AND endsAt > ?").bind(Date.now() - 7 * 86400000).all()).results) || [];
        const by = new Map(); for (const h of hist) { const k = `${h.sport}:${h.season}:${h.playerId}:${tierOf(h)}`; (by.get(k) || by.set(k, []).get(k)).push(h.price / h.rating); }
        const med = a => { const x = a.slice().sort((p, q) => p - q), m = x.length >> 1; return x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2; };
        const live = ((await db.prepare("SELECT * FROM bulk_listings WHERE endsAt > ? AND rating > 0 AND missAt IS NULL").bind(Date.now()).all()).results) || [];
        const cand = live.filter(x => !/mystic|iconic/i.test(x.rarity || '')).map(x => { const a = by.get(`${x.sport}:${x.season}:${x.playerId}:${tierOf(x)}`), p = x.buyNow ?? x.curBid ?? x.minBid;
          return a && a.length >= 5 && p != null ? { x, gain: med(a) * x.rating * 0.9 - p } : null; }).filter(c => c && c.gain >= 100)
          /* Oldest-checked first (2026-11-17: a Messi bought 7 hours earlier still showed - the same top 8 by
             profit were re-read every time, so deals further down were never checked). A bought listing drops
             out of the page walks, so its seenAt goes stale and it comes up first. */
          .sort((a, b) => (a.x.seenAt || 0) - (b.x.seenAt || 0)).slice(0, 6);
        for (const { x } of cand) { if (stop) break;
          // Read on its own (a 403/404 here means the listing is gone, not that account 2 is refused).
          await sleep(BULK_GAP); let r = null;
          try { const res = await fetch(`https://web.realapp.com/cardmarketplacelistings/${x.id}`, { headers: rsHeaders(tok) }); st.reqs = (st.reqs || 0) + 1; r = { status: res.status, d: res.ok ? await res.json().catch(() => null) : null }; if (res.status === 429) { st.pauseUntil = Date.now() + 30 * 60000; stop = true; } } catch (e) { continue; }
          const L = r.status === 200 && r.d ? (r.d.listing || r.d) : null;
          const gone = r.status === 403 || r.status === 404 || r.status === 410 || (L && (L.purchasedUserId != null || L.finalPurchaseAmount != null || /sold|complete|purchas|cancel|expire|closed/i.test(String(L.status || ''))));
          if (gone) { const price = L ? (num(L.finalPurchaseAmount) ?? num(L.buyNowPrice) ?? x.buyNow) : null, sold = !!(L && L.purchasedUserId != null);   // a buyer, not just an amount (2026-12-18)
            await db.prepare(`INSERT OR REPLACE INTO bulk_results (id, endsAt, sport, season, playerId, name, rarity, rating, mult, buyNow, minBid, price, bids, how, lastSeenBid, lastSeenAt, savedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
              .bind(x.id, Date.now(), x.sport, x.season, x.playerId, x.name, x.rarity, x.rating, x.mult, x.buyNow, x.minBid, sold ? price : null, x.bids, sold ? 'buy now' : 'unsold', x.curBid, x.seenAt, Date.now()).run();
            await db.prepare('DELETE FROM bulk_listings WHERE id=?').bind(x.id).run(); st.dealsGone = (st.dealsGone || 0) + 1; await bulkGoneNote(env, [x.id]); }
          else if (L) await db.prepare('UPDATE bulk_listings SET curBid=?, bids=?, seenAt=? WHERE id=?').bind(num(L.currentBidAmount), Number(L.numBids) || 0, Date.now(), x.id).run();
        }
      } catch (e) {} }
      /* 2d. The rest of the list, a few pages a run from where the last run stopped, so every listing is read
         again every few hours (bids, extended times, early buy-outs). */
      if (!stop) { if (!st.sweepCur || Date.parse(st.sweepCur) < now + 60 * 60000) st.sweepCur = new Date(now + 60 * 60000).toISOString();
        const r = await walk(st.sweepCur, null, 4); st.sweepCur = r.done ? null : r.cur; if (r.done) st.sweeps = (st.sweeps || 0) + 1; }
      // 2e. Listings in a stretch read in full that didn't come back: read each on its own (6 a run).
      if (!stop) { try {
        /* Hidden right away (2026-11-30, geauxcajuns: "bulk's serving a lot of expired auctions again"): the one-by-one
           check below only gets through 6 a run and its queue sat full at ~300, so gone listings stayed up for hours.
           A listing missing from a stretch read in full is marked missing and the page stops showing it; if a later
           walk sees it again it's re-saved and shows again. */
        try { await alterOnce(db, 'ALTER TABLE bulk_listings ADD COLUMN missAt INTEGER'); } catch (e) {}
        for (const [a, b] of spans) await db.prepare('UPDATE bulk_listings SET missAt=? WHERE endsAt >= ? AND endsAt <= ? AND seenAt < ? AND missAt IS NULL').bind(Date.now(), a, Number.isFinite(b) ? b : 9e15, runStart).run();
        const q = new Set(st.goneQ || []);
        for (const [a, b] of spans) for (const r of (((await db.prepare('SELECT id FROM bulk_listings WHERE endsAt >= ? AND endsAt <= ? AND seenAt < ?').bind(a, Number.isFinite(b) ? b : 9e15, runStart).all()).results) || [])) q.add(Number(r.id));
        /* Open pages drop the missing ones within a minute (2026-12-21); and once the one-off re-check of old buy-now
           sales (step 4) is done, its 4 reads a run go to this queue instead, so a sale is dated and priced sooner. */
        { const was = new Set(st.goneQ || []); await bulkGoneNote(env, [...q].filter(id => !was.has(id))); }
        const per = st.verify && st.verify.done ? 16 : 12;
        const ids = [...q]; st.goneQ = ids.slice(per, 600);
        for (const id of ids.slice(0, per)) { if (stop) break; const x = await db.prepare('SELECT * FROM bulk_listings WHERE id=?').bind(id).first(); if (x) await checkOne(x); }
      } catch (e) {} }
      st.lastWatch = now; st.nextWatch = now + BULK_EVERY * 60000; st.watches = (st.watches || 0) + 1;
    }
    // 3. Ended listings: final result, one read each (at most 6 a run), else the last price seen.
    if (!stop) {
      const ended = ((await db.prepare('SELECT * FROM bulk_listings WHERE endsAt < ? ORDER BY endsAt LIMIT 40').bind(Date.now() - 60000).all()).results) || [];
      /* The few detail reads go to listings that went missing before their end first (2026-12-21): most are buy-now
         sales, which without a read went down as "no bids seen" and were lost from the sales; ones that ran to the end
         are well covered by their last seen bid. */
      ended.sort((a, b) => (b.missAt ? 1 : 0) - (a.missAt ? 1 : 0));
      let reads = 0;
      for (const x of ended) {
        let price = null, how = null;
        if (!full && st.detailOk !== false && reads < 6 && !stop) {
          reads++; const r = await get(`cardmarketplacelistings/${x.id}`);
          const L = r && r.status === 200 && r.d ? (r.d.listing || r.d) : null;
          if (st.detailOk == null) st.detailOk = !!(L && (L.id || L.status));   // learned once: does Real give a single listing?
          if (L && (L.id || L.status)) { st.detailShape = st.detailShape || Object.keys(L).slice(0, 40);
            // A buyer or bids decide it, not finalPurchaseAmount (filled on a pulled listing too - 2026-12-18).
            const fin = num(L.finalPurchaseAmount), cur = num(L.currentBidAmount), sold = L.purchasedUserId != null || /sold|purchas|won/i.test(String(L.status || ''));
            price = sold ? (fin ?? cur) : null; how = sold ? (num(L.buyNowPrice) != null && fin === num(L.buyNowPrice) ? 'buy now' : 'sold') : (Number(L.numBids) ? 'sold' : 'unsold');
            if (how === 'sold' && price == null) price = cur; }
        }
        if (!how) { how = x.bids ? 'last seen bid' : 'no bids seen'; price = x.bids ? x.curBid : null; }
        await db.prepare(`INSERT OR REPLACE INTO bulk_results (id, endsAt, sport, season, playerId, name, rarity, rating, mult, buyNow, minBid, price, bids, how, lastSeenBid, lastSeenAt, savedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
          .bind(x.id, x.missAt && x.missAt < x.endsAt ? x.missAt : x.endsAt, x.sport, x.season, x.playerId, x.name, x.rarity, x.rating, x.mult, x.buyNow, x.minBid, price, x.bids, how, x.curBid, x.seenAt, Date.now()).run();   // gone early: dated when it went missing (2026-12-21)
        await db.prepare('DELETE FROM bulk_listings WHERE id=?').bind(x.id).run();
      }
    }
    /* 4. Re-check saved buy-now sales (2026-12-18): before the fix above, a listing the seller took down was saved as bought at
       its buy-now price. A few a run, priciest first (they skew prices most); no buyer on Real = 'pulled', dropped from prices. */
    if (!stop && !full) {
      const vc = st.verify || { p: 1e12, id: 1e15, checked: 0, pulled: 0 };
      if (!vc.done) {
        // Taken 400 at a time and kept with the run's notes: finding the next 4 read and sorted every sale, 4 to 7 seconds each run (2027-01-01).
        if (!(vc.next && vc.next.length)) vc.next = ((await db.prepare("SELECT id, price FROM bulk_results WHERE how IN ('buy now', 'sold') AND price IS NOT NULL AND (bids IS NULL OR bids = 0) AND (price < ? OR (price = ? AND id < ?)) ORDER BY price DESC, id DESC LIMIT 400").bind(vc.p, vc.p, vc.id).all()).results || []).map(x => [x.id, x.price]);
        const rows = vc.next.slice(0, 4).map(([id, price]) => ({ id, price }));
        if (!rows.length) vc.done = Date.now();
        for (const x of rows) { if (stop) break;
          await sleep(BULK_GAP); let res = null, L = null;
          try { res = await fetch(`https://web.realapp.com/cardmarketplacelistings/${x.id}`, { headers: rsHeaders(tok) }); st.reqs = (st.reqs || 0) + 1; if (res.ok) { const d = await res.json().catch(() => null); L = d ? (d.listing || d) : null; } } catch (e) {}
          if (res && res.status === 429) { st.pauseUntil = Date.now() + 30 * 60000; stop = true; break; }
          if (L && L.purchasedUserId == null && !Number(L.numBids) && /closed|cancel|expire/i.test(String(L.status || ''))) {
            await db.prepare("UPDATE bulk_results SET price = NULL, how = 'pulled' WHERE id=?").bind(x.id).run(); vc.pulled++; }
          vc.checked++; vc.p = x.price; vc.id = x.id; vc.lastPrice = x.price; vc.next.shift(); }
      }
      st.verify = vc;
    }
  } catch (e) { st.err = String(e.message || e).slice(0, 120); }
  st.lock = 0;
  try { await env.RATEBOARD_KV.put(SK, JSON.stringify(st)); } catch (e) {}
}

/* One-off (2026-11-13): how Real serves the Auctions "Bulk rating" view, read
   with account 2. Keeps only shapes, statuses and a few listing fields. */
async function bulkProbe(env) {
  const K = 'diag_bulk_1115c';
  try { if (await env.RATEBOARD_KV.get(K)) return; await env.RATEBOARD_KV.put(K, JSON.stringify({ running: 1 }), { expirationTtl: 86400 }); } catch (e) { return; }
  const tok = env.RS_MARKET_TOKEN, out = { at: Date.now(), tries: [] };
  const base = 'cohort=all&offset=0&limit=8&prestige=all&rarity=all&beforeEndsAt=' + encodeURIComponent(new Date(Date.now() + 30 * 86400000).toISOString());
  const brief = r => { const c = r.card || r; const e = c.entity || c.player || c.primaryPlayer || {};
    return { id: r.id, type: r.listingType, rar: c.rarity || c.rarityLabel || (c.boostInfo || {}).rarityLabel, rating: c.boostValue ?? c.rating ?? null, name: e.lastName || e.name || c.label || null,
      minBid: r.minimumBid ?? r.minBid ?? null, cur: r.currentBid ?? r.highestBid ?? null, buy: r.buyNowPrice ?? r.buyNow ?? null, ends: r.endsAt, bulk: Object.keys(r).filter(k => /bulk/i.test(k)).map(k => k + '=' + JSON.stringify(r[k]).slice(0, 40)) }; };
  // Round 10 (2026-11-15): Real's own next page is beforeEndsAt + offset (Dennis captured it).
  const b6 = 'cohort=all&listingType=userpassfull&prestige=all&rarity=all';
  let p1 = null; try { p1 = await (await fetch('https://web.realapp.com/cardmarketplacelistings?' + b6, { headers: rsHeaders(tok) })).json(); } catch (e) {}
  const L = (p1 && p1.listings) || [], last = L[L.length - 1] || {};
  out.count = p1 && p1.listingCount; out.p1 = L.map(x => x.id); out.lastEnds = last.endsAt; out.p1ends = L.map(x => x.endsAt);
  await sleep(6000);
  const far = encodeURIComponent(new Date(Date.now() + 40 * 86400000).toISOString()), E = encodeURIComponent(last.endsAt || '');
  const urls = [['far off10', `cardmarketplacelistings?beforeEndsAt=${far}&${b6}&offset=10`], ['far off2750', `cardmarketplacelistings?beforeEndsAt=${far}&${b6}&offset=2750`],
    ['last off10', `cardmarketplacelistings?beforeEndsAt=${E}&${b6}&offset=10`]];
  try {
    for (const [lab, u] of urls) {
      try { const res = await fetch('https://web.realapp.com/' + u, { headers: rsHeaders(tok) }); const t = await res.text(); let d = null; try { d = JSON.parse(t); } catch (e) {}
        const rows = d ? rowsOf(d) : [];
        out.tries.push({ lab, st: res.status, top: d && typeof d === 'object' && !Array.isArray(d) ? Object.keys(d).slice(0, 15) : null, n: rows.length,
          keys: rows[0] ? Object.keys(rows[0]).slice(0, 40) : null,
          mix: rows.length ? { cohort: [...new Set(rows.map(r => r.cohort))].slice(0, 8), ent: [...new Set(rows.map(r => r.entityType))].slice(0, 8), disp: [...new Set(rows.map(r => JSON.stringify(r.listingTypeDisplay)))].slice(0, 5),
            linked: rows.filter(r => Array.isArray(r.linkedCardIds) && r.linkedCardIds.length).length, linkedEx: (rows.find(r => Array.isArray(r.linkedCardIds) && r.linkedCardIds.length) || {}).id || null,
            detail: [...new Set(rows.map(r => JSON.stringify(r.detailDisplay).slice(0, 120)))].slice(0, 3), quick: rows.filter(r => r.isQuickList).length } : null, cardKeys: rows[0] && rows[0].card ? Object.keys(rows[0].card).slice(0, 40) : null, ids: rows.map(r => r.id), ends: rows.map(r => r.endsAt), cnt: d && d.listingCount, first: rows.slice(0, 2).map(brief), raw: rows.length ? undefined : t.slice(0, 200) }); }
      catch (e) { out.tries.push({ lab, err: String(e.message || e).slice(0, 100) }); }
      if (out.tries[out.tries.length - 1].st === 403) break;   // refused: stop at once
      await sleep(6000);
    }
    out.done = 1;
  } catch (e) { out.err = String(e.message || e).slice(0, 150); }
  try { await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 86400 }); } catch (e) {}
}


/* One-off (2026-11-15): Real's daily draft ("player rating contest") - the shape of
   the player pool (draftinfo) and the contest view, read once on account 1. Keys and
   a few rows only (public player data; nothing about any member). */
async function draftProbe(env) {
  const K = 'diag_draft_1116a';
  try { if (await env.RATEBOARD_KV.get(K)) return; await env.RATEBOARD_KV.put(K, JSON.stringify({ running: 1 }), { expirationTtl: 86400 }); } catch (e) { return; }
  const tok = env.RS_AUTH_TOKEN, out = { at: Date.now(), tries: [] };
  const shape = (v, d = 0) => { if (d > 3 || v == null) return typeof v; if (Array.isArray(v)) return v.length ? [`len ${v.length}`, shape(v[0], d + 1)] : []; if (typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v).slice(0, 40)) o[k] = shape(x, d + 1); return o; } return typeof v === 'string' ? 's:' + v.slice(0, 40) : v; };
  for (const [lab, u] of [['plain', 'players/sport/nhl/search?contestId=2466&includeNoOneOption=false&searchType=ratingLineup'], ['query Hughes', 'players/sport/nhl/search?contestId=2466&includeNoOneOption=false&searchType=ratingLineup&query=Hughes'], ['search Hughes', 'players/sport/nhl/search?contestId=2466&includeNoOneOption=false&searchType=ratingLineup&search=Hughes'], ['query VAN', 'players/sport/nhl/search?contestId=2466&includeNoOneOption=false&searchType=ratingLineup&query=VAN'], ['query a', 'players/sport/nhl/search?contestId=2466&includeNoOneOption=false&searchType=ratingLineup&query=a']]) {
    try { const r = await fetch('https://web.realapp.com/' + u, { headers: rsHeaders(tok) }); const t = await r.text(); let d = null; try { d = JSON.parse(t); } catch (e) {}
      const arr = d && (Array.isArray(d) ? d : Object.values(d).find(Array.isArray));
      out.tries.push({ lab, st: r.status, shape: d ? shape(d) : t.slice(0, 200), n: arr ? arr.length : null, rows: arr ? arr.map(x => `${x.lastName}/${x.team && x.team.key}/${x.multiplierBonus}`).slice(0, 60) : null }); } catch (e) { out.tries.push({ lab, err: String(e.message || e).slice(0, 100) }); }
    await sleep(5000);
  }
  try { await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 86400 }); } catch (e) {}
}

/* Prediction markets EV (Dennis, 2026-11-16). Every 2 minutes, for each sport with open
   game-winner markets on Real: Real's price for each side (account 1), against the fair chance
   from The Odds API's sportsbooks (the bookmakers' prices with their margin taken out; Pinnacle
   alone when it's there, else the average of all). EV = fair chance / Real's price - 1 (what a
   rax returns on average). Saved in KV for the page. The API key lives only in the server's
   settings (ODDS_API_KEY). */
const PRED_SPORTS = ['nhl', 'nba', 'nfl', 'ncaaf', 'ncaam', 'ufc', 'soccer'];   // CBB added 2026-11-17
/* The books (Dennis, 2026-11-16): Pinnacle, BetMGM, Novig, DraftKings, FanDuel, Kalshi and Caesars,
   Pinnacle counting double. Polymarket comes along as a comparison only. 8 books = 1 credit a call. */
const PRED_BOOKS = ['pinnacle', 'betmgm', 'novig', 'draftkings', 'fanduel', 'kalshi', 'williamhill_us', 'polymarket'];
/* More books, per sport (Dennis, 2026-11-21: "We have so much unused usage... if that means using more sports
   books to be more accurate, do it"; live FC felt late on US books alone). Sharp prices count more: Pinnacle,
   the exchanges (Betfair, Matchbook, Smarkets, ProphetX) and the low-margin offshore books. Every 10 books is
   1 credit a pull, so these are 2 credits. FC leans on Betfair and the UK/EU books, the sharpest soccer markets. */
const PRED_BOOKS_US = ['pinnacle', 'betfair_ex_uk', 'matchbook', 'smarkets', 'prophetx', 'novig', 'kalshi', 'lowvig', 'betonlineag',
  'draftkings', 'fanduel', 'betmgm', 'williamhill_us', 'espnbet', 'betrivers', 'fanatics', 'hardrockbet', 'bovada', 'polymarket'];
const PRED_BOOKS_SOC = ['pinnacle', 'betfair_ex_uk', 'matchbook', 'smarkets', 'williamhill', 'marathonbet', 'sport888', 'betway', 'unibet_uk', 'paddypower',
  'onexbet', 'novig', 'kalshi', 'draftkings', 'fanduel', 'betmgm', 'williamhill_us', 'lowvig', 'polymarket'];
const predBooks = k => (/^soccer_/.test(k) ? PRED_BOOKS_SOC : PRED_BOOKS_US);
const PRED_W = { pinnacle: 2 };
const PRED_W_SOC = { betfair_ex_uk: 3, pinnacle: 2, matchbook: 1.5, smarkets: 1.5 };
const PRED_W_US = { pinnacle: 2, betfair_ex_uk: 1.5, prophetx: 1.25, lowvig: 1.25, betonlineag: 1.25 };
const predW = (k, bk) => ((/^soccer_/.test(k) ? PRED_W_SOC : PRED_W_US)[bk] || 1);
const PRED_REF = { polymarket: 1 };
/* Each name is worked out once (2027-01-02: every price check cleaned the same few hundred names again for every game, 11 of the jobs process's 92 seconds). */
const NORM_MEMO = new Map();
export const normTeam = t => { const k = String(t || ''); let v = NORM_MEMO.get(k); if (v === undefined) { v = normTeamRaw(k); if (NORM_MEMO.size > 20000) NORM_MEMO.clear(); NORM_MEMO.set(k, v); } return v; };
export const normTeamRaw = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const ESPN_PATH_PRED = { nhl: 'hockey/nhl', nba: 'basketball/nba', nfl: 'football/nfl', ncaaf: 'football/college-football', ncaam: 'basketball/mens-college-basketball' };
const decOf = ml => { const m = Number(String(ml == null ? '' : ml).replace(/^EVEN$/i, '100')); return !Number.isFinite(m) || m === 0 ? null : m > 0 ? 1 + m / 100 : 1 + 100 / -m; };
// How long a game runs, for knowing when it's live (hours).
const PRED_LEN = { icehockey_nhl: 3, basketball_nba: 2.75, americanfootball_nfl: 3.75, americanfootball_ncaaf: 4, basketball_ncaab: 2.25, mma_mixed_martial_arts: 6 };
const predLen = k => PRED_LEN[k] || (/^soccer/.test(k) ? 2.25 : 3);
// A side's price with the margin taken out: {name: chance}.
const devig = pairs => { const t = pairs.reduce((a, [, d]) => a + 1 / d, 0); const o = {}; for (const [n, d] of pairs) o[n] = (1 / d) / t; return o; };
/* Does a Real side (its code, label and known full names) mean this sportsbook name? */
export function sideHits(aliases, name) {
  const n = normTeam(name); if (!n) return false;
  for (const a0 of aliases) { const a = normTeam(a0); if (!a) continue;
    if (a === n || n.endsWith(' ' + a) || a.endsWith(' ' + n) || (a.length >= 5 && (n.includes(a) || a.includes(n)))) return true; }
  return false;
}
/* Spread markets (Dennis, 2026-11-23). Real's sides read "SAS -10.5" / "SAC +10.5". A book at the same line gives the
   fair % directly (its two prices with the margin taken out). A book at a nearby line is moved to Real's line with
   the usual model - the final margin is roughly normal around the book's implied margin, with the sport's spread
   (NBA 12 points, college basketball 10.5, NFL 13.3, college football 15.5) - but only pregame, only within 2.5
   points, and it counts half as much. Hockey and soccer lines (1.5 goals) only ever use the exact line. */
const SPREAD_SD = { nba: 12, ncaam: 10.5, nfl: 13.3, ncaaf: 15.5 };
const spLine = lbl => { const m = String(lbl || '').match(/([+-])\s?(\d+(?:\.\d+)?)\s*$/); return m ? Number(m[1] + m[2]) : (/\b(pk|pick|even)\b\s*$/i.test(String(lbl || '')) ? 0 : null); };
const isTotalMk = m => (m.outcomes || []).some(x => /\b(over|under)\b/i.test(String(x.label || '') + ' ' + String(x.key || '')));
const isSpreadMk = m => !isTotalMk(m) && (m.outcomes || []).length === 2 && m.outcomes.every(x => spLine(x.label) != null);
const normCdf = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
const normInv = p => { p = Math.min(0.999, Math.max(0.001, p)); let lo = -4, hi = 4; for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (normCdf(mid) < p) lo = mid; else hi = mid; } return (lo + hi) / 2; };
// A book's fair chance for a side at its own line, moved to Real's line; null when it can't be used.
const spAt = (sp, p0, bookPt, realPt, live) => { if (Math.abs(bookPt - realPt) < 0.01) return { p: p0, exact: true };
  const sd = SPREAD_SD[sp]; if (!sd || live || Math.abs(bookPt - realPt) > 2.5) return null;
  return { p: normCdf(normInv(p0) + (realPt - bookPt) / sd), exact: false }; };
/* Club codes Real uses that no list knows (Dennis, 2026-11-24: "why is there no fair odds" on BVB @ ARS, AVL @ GS,
   POR @ FEY...). A soccer market can also be matched when one side is recognised and the other side's code fits the
   opponent's name in that game - its letters appear in order ("GS" in Galatasaray, "POR" in FC Porto, "BOD" in
   Bodo/Glimt) - as long as that points at one opponent only. */
const socPlain = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/gi, 'o').replace(/æ/gi, 'ae').replace(/ß/g, 'ss').toLowerCase();
/* Fix 2026-11-24 (Dennis: "ITS READING THIS VERY WRONG" - VFB @ INT was matched to Stuttgart v Eintracht Frankfurt,
   because "INT" sits inside "eINTracht"): the code's first letter must also start the club's name (club prefixes like
   FC, AC, SC, 1. are skipped), and the code may only skip ahead within that name's words. */
const SOC_PFX = new Set(['fc', 'ac', 'as', 'sc', 'sv', 'cf', 'cd', 'ud', 'rc', 'rcd', 'ss', 'us', 'vfb', 'vfl', 'tsg', 'fk', 'nk', 'sk', 'ks', 'if', 'bk', 'afc', 'ssc', 'ogc', 'losc', 'psv', 'real', 'club', 'sporting', 'olympique', 'athletic', 'atletico', 'borussia', 'the', '1', 'de', 'cp', 'sl', 'gnk', 'hnk', 'pfc', 'aek', 'paok', 'kaa', 'krc', 'rsc', 'royal', 'stade', 'racing', 'deportivo', 'sport', 'esporte']);
const socCompat = (code, name) => { const c = socPlain(code).replace(/[^a-z0-9]/g, ''); if (c.length < 2) return false;
  const words = socPlain(name).split(/[^a-z0-9]+/).filter(Boolean), core = words.filter(w => !SOC_PFX.has(w)); const lead = (core[0] || words[0] || '')[0];
  if (!lead || c[0] !== lead) return false;
  const n = (core.length ? core : words).join(''); let i = 0; for (const ch of n) { if (ch === c[i]) i++; if (i === c.length) return true; } return false; };
/* A side's crest (2026-12-31, member report x2: "Manchester United logo is Bayern Munich's logo", MUN @ LIV). Club codes
   mean different clubs in different leagues and the crest store kept one per code, the last league read: MUN was
   Bayern's. Now a crest follows the club the books matched, by name. With no match, a soccer code gives a crest only
   when every league's list and our own agree on the club. When it isn't certain there's no crest (the page shows the
   code on the team's colour), never another club's. */
const SOC_LG = { soccer_epl: 'eng.1', soccer_efl_champ: 'eng.2', soccer_spain_la_liga: 'esp.1', soccer_italy_serie_a: 'ita.1', soccer_germany_bundesliga: 'ger.1', soccer_france_ligue_one: 'fra.1', soccer_usa_mls: 'usa.1', soccer_mexico_ligamx: 'mex.1', soccer_netherlands_eredivisie: 'ned.1', soccer_portugal_primeira_liga: 'por.1', soccer_uefa_champs_league: 'uefa.champions', soccer_uefa_europa_league: 'uefa.europa' };
function predCrest(odds, sp, key, name, other, gk) {
  const L = odds.logo || {}, own = (ODDS_TEAMS[sp] || {})[key], by = n => (n && L[`${sp}:${normTeam(n)}`]) || null;
  if (sp !== 'soccer') { const n = name || own, c = L[`${sp}:${key}`], al = (odds.abbr || {})[`${sp}:${key}`]; return by(n) || (c && !(n && al && !sideHits(al, n)) ? c : null); }
  const A = odds.abbrL || {}, clubs = Object.keys(A).filter(lg => A[lg][key]).map(lg => A[lg][key]);
  if (name) { const w = normTeam(name).split(' ').filter(x => x.length > 3), l = (A[SOC_LG[gk]] || {})[key];
    if (by(name)) return by(name); if (l && w.some(x => normTeam(l.join(' ')).split(' ').includes(x))) return by(l[0]);
    const hit = new Set(clubs.filter(c => sideHits(c, name)).map(c => c[0])); return hit.size === 1 ? by([...hit][0]) : null; }
  const uniq = new Set(clubs.map(c => normTeam(c[0]))); if (own) return clubs.every(c => sideHits(c, own)) ? by(own) || (uniq.size === 1 ? by([...uniq][0]) : null) : null;
  return uniq.size === 1 && Object.keys(A).some(lg => A[lg][key] && A[lg][other]) ? by([...uniq][0]) : null;
}
/* The same two teams on consecutive days (2026-12-31): the books list both games, and with two starts for one market it
   used to get no odds at all. The market keeps the game it was first matched to; a new one gets the next to start, but
   only while that hasn't started and Real has one market for the pair. Anything else stays without odds. */
function predSameGame(found, sp, start, pair, now) {
  const at = f => Date.parse(f.start || ''), ts = found.map(at).filter(Number.isFinite); if (sp === 'soccer' || ts.length < 2 || Math.max(...ts) - Math.min(...ts) <= 3 * 3600000) return found;
  const w = Date.parse(start || ''), near = t => found.filter(f => Math.abs(at(f) - t) <= 3 * 3600000);
  if (Number.isFinite(w) && near(w).length) return near(w); const t0 = Math.min(...ts); return pair === 1 && t0 > now ? near(t0) : [];
}
const isDraw = s => /^(draw|tie|x)$/i.test(String(s || '').trim());
/* UFC and FC (Dennis, 2026-11-21: "Add UFC and FC to predictions"). Real's UFC sides are the fighters'
   initials ("KV"), so a book's fighter name counts when its first and last initials match. Real's FC
   markets are two-way: "NFO Win or Draw" vs "BOU Win", so that side's chance is its win plus the draw. */
const ufcIni = n => { const w = normTeam(n).split(' ').filter(Boolean); return w.length ? (w[0][0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase() : ''; };
const orDraw = l => /\bor draw\b/i.test(String(l || ''));
const ESPN_SOCCER = ['eng.1', 'eng.2', 'esp.1', 'ita.1', 'ger.1', 'fra.1', 'usa.1', 'mex.1', 'ned.1', 'por.1', 'uefa.champions', 'uefa.europa'];
/* Live prices without the holes (2026-12-31, member report: "does not refresh live odds fast enough"). Until now each
   minute's tick started its own odds loop and its own Real loop, held off by a lock in the KV. An odds loop ran past its
   minute (ESPN first, then 54 s), so the next tick found the lock and left: odds were pulled for one minute and then not
   for most of the next. Nothing had a time limit either, so one answer that never came held everything, and when that
   loop woke up it saved its old copy over the newer one (games ended with odds 9 to 17 minutes old on Dec 30).
   Now everything lives in this process's memory (PS), shared by every tick, and each step runs on its own clock:
   - the newest tick takes over from the last one with no gap; anything already being read is finished once, by one owner
   - each Odds API key and each Real list is read on its own (live first, a few at a time), with a time limit
   - prices are worked out again as soon as either side has news, not at the next 10-second round
   - ESPN, the league search and housekeeping run beside it, once a minute, and never hold prices up
   - the big odds store (about 670KB) is saved every 30 s, only to survive a restart. It was saved every 5-6 s. */
const PS = { gen: 0, o: null, open: {}, sp: {}, pulls: new Set(), reads: new Set(), gk: new WeakMap(), lk: null, unk: {}, errO: {}, bytes: {}, ti: 0, hold: 0, hold429: 0, SL: null, slSave: false, slAt: 0, slipRows: [],
  recent: null, recentAt: 0, dirty: false, pubAt: 0, anyOpen: true, live: false, v: '', evAt: 0, openTxt: '', openAt: 0, oSave: false, oAt: 0, chores: 0, alerting: 0, alertAt: 0, pauseAt: 0 };
// f(signal), given up on (and its request dropped) after ms. The limit covers the whole answer, not just its start.
const predTimed = (ms, f) => { const c = new AbortController(); let t; return Promise.race([f(c.signal), new Promise((_, no) => { t = setTimeout(() => { no(new Error('timed out')); c.abort(); }, ms); })]).finally(() => clearTimeout(t)); };
const predJson = (u, ms = 8000) => predTimed(ms, async signal => { const r = await fetch(u, { signal }); return r.ok ? r.json() : null; });
const oddsUrl = (env, path, q = '') => `https://api.the-odds-api.com/v4/${path}?apiKey=${encodeURIComponent(env.ODDS_API_KEY)}${q}`;
async function predLoad(env) {
  if (PS.o) return; const kv = async k => { try { return JSON.parse((await env.RATEBOARD_KV.get(k)) || '{}') || {}; } catch (e) { return {}; } };
  const [o, open, SL, recent] = [await kv('pred_odds_v2'), await kv('pred_real_open'), await kv('pred_slip_v1'), await kv('pred_recent_v1')];
  if (PS.o) return; o.lock = 0; o.espn = o.espn || {}; o.api = o.api || {}; o.ev = o.ev || {}; o.due = o.due || {}; o.abbr = o.abbr || {}; o.errs = [];
  for (const [k, a] of Object.entries(o.api)) for (const g of [...((a || {}).games || []), ...((a || {}).spreads || [])]) PS.gk.set(g, k);
  PS.open = open; PS.SL = SL; PS.recent = recent; PS.o = o;
}
/* The things that don't carry prices, once a minute: ESPN (live clocks, team codes and logos, free), FC leagues, tidying. */
async function predChores(env) {
  if (PS.chores && Date.now() - PS.chores < 5 * 60000) return; const me = PS.chores = Date.now(), o = PS.o, real = PS.open;
  try {
    // ESPN, every minute: moneylines, and team codes -> names (college has no fixed list).
    o.abbr = o.abbr || {}; const LC = {};   // live game clocks for long-shot in-game alerts (2026-11-23)
    for (const sp of Object.keys(ESPN_PATH_PRED)) { if (!(real[sp] || []).length) continue;
      try { /* ESPN's plain scoreboard can still be on yesterday early in the morning (no games = no logos,
           2026-11-17), so ask for today and tomorrow by Eastern date. */
        const ymd = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).replace(/-/g, '');
        const evs = [], seenEv = new Set();
        for (const dt of [ymd(Date.now()), ymd(Date.now() + 86400000)]) { try { const d = await predJson(`https://site.api.espn.com/apis/site/v2/sports/${ESPN_PATH_PRED[sp]}/scoreboard?dates=${dt}${sp === 'ncaaf' ? '&groups=80&limit=300' : sp === 'ncaam' ? '&groups=50&limit=400' : ''}`);
          for (const ev of ((d && d.events) || [])) if (!seenEv.has(ev.id)) { seenEv.add(ev.id); evs.push(ev); } } catch (e) {} }
        const games = [], LIVE = [];
        for (const ev of evs) { const c = (ev.competitions || [])[0] || {}, od = (c.odds || [])[0], h = (c.competitors || []).find(x => x.homeAway === 'home'), w = (c.competitors || []).find(x => x.homeAway === 'away');
          if (!h || !w) continue;
          for (const t of [h, w]) if (t.team && t.team.abbreviation) o.abbr[`${sp}:${t.team.abbreviation}`] = [t.team.displayName, t.team.shortDisplayName, t.team.location].filter(Boolean);
          o.logo = o.logo || {}; for (const t of [h, w]) if (t.team && t.team.logo) { o.logo[`${sp}:${t.team.abbreviation}`] = t.team.logo; o.logo[`${sp}:${normTeam(t.team.displayName)}`] = t.team.logo; }
          { const stt = ev.status || {}; if (stt.type && stt.type.state === 'in') LIVE.push({ n: [normTeam(h.team.displayName), normTeam(w.team.displayName)], ab: [h.team.abbreviation, w.team.abbreviation], per: Number(stt.period) || 0, clk: Number(stt.clock) || 0 }); }
          if (!od) continue; const ml = od.moneyline || {}, mlOf = x => x && ((x.close && x.close.odds) || (x.open && x.open.odds));
          const dh = decOf(mlOf(ml.home) || (od.homeTeamOdds && od.homeTeamOdds.moneyLine)), dw = decOf(mlOf(ml.away) || (od.awayTeamOdds && od.awayTeamOdds.moneyLine)); if (!dh || !dw) continue;
          games.push({ names: [h.team.displayName, w.team.displayName], p: devig([[h.team.displayName, dh], [w.team.displayName, dw]]), src: `${(od.provider && od.provider.name) || 'ESPN'} (ESPN)`, start: ev.date }); }
        o.espn[sp] = { at: Date.now(), games }; LC[sp] = { at: Date.now(), live: LIVE }; } catch (e) {}
    }
    // NHL (2026-12-09): live clocks and logos from the league's own API when ESPN couldn't be read.
    if ((real.nhl || []).length && !(o.espn.nhl && o.espn.nhl.games && o.espn.nhl.games.length)) { try { const F = await import('../../lib/feeds.js'); const d = await F.nhlNow(env);
      if (d && !d.stale) { LC.nhl = { at: d.at, live: d.games.filter(g => g.live && !g.intermission).map(g => ({ n: g.t.map(t => normTeam(t.n[0])), ab: g.t.map(t => t.ab), per: g.per, clk: g.clk })), src: 'nhl' };
        o.logo = o.logo || {}; for (const g of d.games) for (const t of g.t) if (t.logo) { o.logo[`nhl:${t.ab}`] = t.logo; o.logo[`nhl:${normTeam(t.n[0])}`] = t.logo; } } } catch (e) {} }
    try { await env.RATEBOARD_KV.put('pred_liveclock_v1', JSON.stringify(LC), { expirationTtl: 3600 }); } catch (e) {}
    // FC club codes -> names (ESPN's team lists, every 6 hours, only while Real has an FC market open).
    if ((real.soccer || []).length && (!o.socAbbrAt || !o.abbrL || Date.now() - o.socAbbrAt > 6 * 3600000)) { o.socAbbrAt = Date.now();
      for (const lg of ESPN_SOCCER) { try { const d = await predJson(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lg}/teams`);
          for (const t of ((((d || {}).sports || [])[0] || {}).leagues || [])[0] ? d.sports[0].leagues[0].teams || [] : []) { const tm = t.team || {}; if (!tm.abbreviation) continue;
            const k = `soccer:${tm.abbreviation}`, l = new Set(o.abbr[k] || []); for (const n of [tm.displayName, tm.shortDisplayName, tm.name, tm.location]) if (n) l.add(n); o.abbr[k] = [...l].slice(0, 12);
            // Also kept per league (2026-11-25): a code like MUN is Man United in England and Bayern in Germany.
            o.abbrL = o.abbrL || {}; (o.abbrL[lg] = o.abbrL[lg] || {})[tm.abbreviation] = [tm.displayName, tm.shortDisplayName, tm.name, tm.location].filter(Boolean);
            if (tm.logos && tm.logos[0] && tm.logos[0].href) { o.logo = o.logo || {}; o.logo[k] = tm.logos[0].href; o.logo[`soccer:${normTeam(tm.displayName)}`] = tm.logos[0].href; } } } catch (e) {} }
      o.soccerAt = 0; }
    if (env.ODDS_API_KEY) await predSoccerKeys(env); PS.oSave = true;
  } catch (e) {} finally { if (PS.chores === me) PS.chores = 0; }
}
// The soccer leagues whose events match an open Real soccer market (looked up free, every 30 min).
async function predSoccerKeys(env) {
  const o = PS.o, real = PS.open, api = path => predJson(oddsUrl(env, path)); if (!(real.soccer || []).length) return;
  if (!o.soccerAt || Date.now() - o.soccerAt > 30 * 60000) { o.soccerAt = Date.now(); const found = [];
    try { const all = await api('sports'); const sk = (Array.isArray(all) ? all : []).filter(x => /^soccer_/.test(x.key) && x.active && !x.has_outrights).map(x => x.key);
      for (const k of sk) { try { const ev = await api(`sports/${k}/events`);
          if ((Array.isArray(ev) ? ev : []).some(e => (real.soccer || []).some(m => { const sd = m.sides.filter(s => !isDraw(s.label)), tm = [e.home_team, e.away_team];
            const hitOf = s => { const cd = String(s.label || '').split(' ')[0], al = [...(s.al || []), ...(o.abbr[`soccer:${cd}`] || []), ODDS_TEAMS.soccer[cd]].filter(Boolean); return tm.find(n => sideHits(al, n)) || null; };
            const h = sd.map(hitOf); if (h.every(Boolean)) return true;
            return sd.length === 2 && h.filter(Boolean).length === 1 && (() => { const j = h[0] ? 1 : 0, other = tm.find(n => n !== h[1 - j]); return !!other && socCompat(String(sd[j].label || '').split(' ')[0], other); })(); }))) found.push(k);
          if (Array.isArray(ev)) o.ev[k] = { at: Date.now(), list: ev.map(e => ({ s: e.commence_time })) }; } catch (e) {} await sleep(250); } if (Array.isArray(all)) o.soccerKeys = found; } catch (e) { o.soccerAt = Date.now() - 25 * 60000; } }
}
// Which Odds API sports to watch: the fixed ones with an open Real market, plus the soccer leagues found above.
function predKeys() { const real = PS.open || {}, keys = new Set(); for (const sp of Object.keys(ODDS_SPORT)) if ((real[sp] || []).length) keys.add(ODDS_SPORT[sp]);
  if ((real.soccer || []).length) for (const k of (PS.o.soccerKeys || [])) keys.add(k); return [...keys]; }
/* How often each sport is pulled. The Odds API refreshes about every 40 s live and 60 s before a game, but each book on its
   own clock, so asking more often shows a new line sooner. Every pull costs the same (2 credits, 4 with spreads).
   Live counts games open on Real, not any game in the league: a college game Real doesn't have used to put the whole
   sport on the live pace, and a Real game in overtime dropped to the pregame pace once its usual length had passed.
   Pace: live every 10 s until 60% of the day's budget is used, then every 13 s as before; over the budget, the old
   slow pace (20 s / 60 s / 5 min). */
const PRED_DAY_BUDGET = 60000;   // 2026-11-21: was 15k; the plan is ~165k a day, ~15k was used
function predPace(k, now) {
  const o = PS.o, len = predLen(k) * 3600000, sp = /^soccer_/.test(k) ? 'soccer' : Object.keys(ODDS_SPORT).find(s => ODDS_SPORT[s] === k);
  const evs = ((o.ev[k] || {}).list || []).map(e => Date.parse(e.s)).filter(Number.isFinite), mine = (PS.lk || {})[k] || [], any = !PS.lk || PS.unk[sp];   // any: an open Real market with no known start
  const live = mine.some(s => s <= now && now < s + 2 * len) || (any && evs.some(s => s <= now && now < s + len));
  const soon = mine.concat(any ? evs : []).some(s => s > now && s - now < 2 * 3600000);
  const used = (Number(o.used) || 0) - ((o.clog || {})[ET_DAY_FMT.format(new Date(now))] ?? (Number(o.used) || 0)), over = used >= PRED_DAY_BUDGET;
  return { live, soon, every: over ? (live ? 20000 : soon ? 60000 : 300000) : live ? (used < PRED_DAY_BUDGET * 0.6 ? 10000 : 13000) : soon ? 30000 : 60000 };
}
async function predEvents(env, k) { const ev = await predJson(oddsUrl(env, `sports/${k}/events`)); if (Array.isArray(ev)) PS.o.ev[k] = { at: Date.now(), list: ev.map(e => ({ s: e.commence_time })) }; }
async function predPull(env, k, pace) {
  const o = PS.o, t0 = Date.now(); o.due[k] = t0; PS.pulls.add(k);
  try {
    /* Spreads (Dennis, 2026-11-23: Real added spread markets): asked for only while Real has a spread market open
       in that sport (it doubles the credits for the pull). Each book's own line and prices are kept. */
    const wantSp = Object.entries(PS.open._spread || {}).some(([sp, on]) => on && (ODDS_SPORT[sp] === k || (sp === 'soccer' && /^soccer_/.test(k))));
    const { st, list, left, used } = await predTimed(12000, async signal => { const r = await fetch(oddsUrl(env, `sports/${k}/odds`, `&bookmakers=${predBooks(k).join(',')}&markets=h2h${wantSp ? ',spreads' : ''}&oddsFormat=decimal`), { signal });
      return { st: r.status, left: r.headers.get('x-requests-remaining'), used: r.headers.get('x-requests-used'), list: r.ok ? await r.json() : null }; });
    o.credits = left || o.credits; o.used = used || o.used;
    { const d = ET_DAY_FMT.format(new Date()); o.clog = o.clog || {}; if (!o.clog[d]) { o.clog[d] = Number(o.used) || 0; const ks = Object.keys(o.clog).sort(); while (ks.length > 40) delete o.clog[ks.shift()]; } }   // credits used at each day's first pull, for the pace
    if (!list) { if (st === 429) o.due[k] = Date.now() + 20000; throw new Error(String(st)); }
    const games = [], spreads = [];
    for (const e of list) { const books = [], refs = [], isLive = Date.parse(e.commence_time) <= Date.now();
      { const sb = [];
        for (const bk of (e.bookmakers || [])) { const ms = (bk.markets || []).find(x => x.key === 'spreads'), ou = (ms && ms.outcomes) || [];
          if (ou.length !== 2 || !ou.every(x => x.price > 1 && Number.isFinite(Number(x.point)))) continue;
          const upd = Date.parse(ms.last_update || bk.last_update || 0); if (!Number.isFinite(upd) || Date.now() - upd > (isLive ? 2 : 90) * 60000) continue;
          if (isLive && bk.key === 'pinnacle' && !/^soccer_/.test(k)) continue;
          if (PRED_REF[bk.key]) continue;
          sb.push({ t: bk.title, w: predW(k, bk.key), u: upd, pt: Object.fromEntries(ou.map(x => [x.name, Number(x.point)])), d: Object.fromEntries(ou.map(x => [x.name, x.price])), p: devig(ou.map(x => [x.name, x.price])) }); }
        if (sb.length) spreads.push({ names: [e.home_team, e.away_team].filter(Boolean), start: e.commence_time, live: isLive, bk: sb }); }
      for (const bk of (e.bookmakers || [])) { const mk0 = (bk.markets || []).find(x => x.key === 'h2h') || {}, ou = mk0.outcomes || [];
        // A line that hasn't moved in a while is stale: 3 min while live, 90 min before.
        const upd = Date.parse(mk0.last_update || bk.last_update || 0); if (!Number.isFinite(upd) || Date.now() - upd > (isLive ? 2 : 90) * 60000) continue;
        if (isLive && bk.key === 'pinnacle' && !/^soccer_/.test(k)) continue;   // pregame only on US sports: its live line lags there (Dennis, 2026-11-16); its soccer line is the sharpest
        if (ou.length >= 2 && ou.every(x => x.price > 1)) (PRED_REF[bk.key] ? refs : books).push({ key: bk.key, title: bk.title, u: upd, raw: Object.fromEntries(ou.map(x => [x.name, x.price])), p: devig(ou.map(x => [x.name, x.price])) }); }
      if (!books.length && !refs.length) continue;
      const names = Object.keys((books[0] || refs[0]).p);
      if (books.length) { const fair = {}; let wt = 0; for (const b of books) wt += predW(k, b.key);
        for (const n of names) fair[n] = books.reduce((a, b) => a + predW(k, b.key) * (b.p[n] || 0), 0) / wt;
        games.push({ names, p: fair, src: books.length === 1 ? books[0].title : `${books.length} books`, start: e.commence_time, live: isLive, books: books.map(b => b.title), bk: books.map(b => ({ t: b.title, w: predW(k, b.key), u: b.u, p: b.p, d: b.raw })) }); }
      for (const b of refs) games.push({ names, p: b.p, src: b.title, ref: true, start: e.commence_time, live: isLive }); }
    for (const g of games) PS.gk.set(g, k); for (const g of spreads) PS.gk.set(g, k);
    // `at` is when the answer was asked for, so the age shown is never flattering.
    o.api[k] = { at: t0, games, spreads, live: pace.live, every: pace.every }; delete PS.errO[k]; PS.dirty = true;
  } catch (e) { PS.errO[k] = `${k} odds ${String(e.message || e).slice(0, 60)}`; }
  PS.pulls.delete(k); PS.oSave = true; __bc('predOdds', `${k} ${pace.live ? 'live ' : ''}${Date.now() - t0}ms${PS.errO[k] ? ' failed' : ''}`);
}
async function predOddsLoop(env, on) {
  const o = PS.o;
  while (on()) {
    const now = Date.now(), keys = o.keys = predKeys();
    if (env.ODDS_API_KEY) {
      const due = keys.map(k => ({ k, p: predPace(k, now) }));
      for (const { k, p } of due.sort((a, b) => b.p.live - a.p.live || (o.due[a.k] || 0) - (o.due[b.k] || 0))) {
        if (PS.pulls.size >= 4) break; if (PS.pulls.has(k) || (o.due[k] && now - o.due[k] < p.every)) continue;
        // The free events list, every 10 min, gives the start times. Read beside the odds, never before them.
        if (!o.ev[k] || now - o.ev[k].at > 10 * 60000) { o.ev[k] = { list: [], ...o.ev[k], at: now }; predEvents(env, k).catch(() => { o.ev[k].at = now - 9 * 60000; }); }
        predPull(env, k, p); }
    }
    for (const k of Object.keys(PS.errO)) if (!keys.includes(k)) delete PS.errO[k];
    if (PS.oSave && now - PS.oAt >= 30000) { PS.oSave = false; PS.oAt = now; o.errs = Object.values(PS.errO); await env.RATEBOARD_KV.put('pred_odds_v2', JSON.stringify(o)); }
    await sleep(keys.length ? 250 : 1000);
  }
}
/* Real's markets every 10 seconds a sport, taking turns between account 1 and account 2 (the bot's account
   stays out so swap DMs never get slowed). Sports with nothing open are checked once a minute. */
let predSlipTbl = false;
/* Real's markets list, read with a size cap (2026-12-20: from 14:59 UTC Real's NHL list was so big that parsing it
   ran the jobs process out of its 900MB heap within seconds, every minute, so predictions, polls, the bot and Bulk
   all stopped). Up to 8MB it's parsed as before. Bigger, each market's price history is cut to its last 24 points
   first (only the last 24 are used). Over 150MB, or still over 40MB after the cut, that sport is skipped this round
   and the reason noted. Sizes go to out.realBytes for the health page. */
async function realMarketsJson(r, sp, out) {
  const CAP = 150 * 1048576, reader = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length;
    if (n > CAP) { try { await reader.cancel(); } catch (e) {} (out.realBytes = out.realBytes || {})[sp] = '>' + Math.round(CAP / 1048576) + 'MB'; out.errs.push(`${sp} real list too big (over ${Math.round(CAP / 1048576)}MB) - skipped`); return null; }
    parts.push(value); }
  (out.realBytes = out.realBytes || {})[sp] = Math.round(n / 104857.6) / 10 + 'MB'; __bc('predReal', sp + ' got ' + out.realBytes[sp]);
  let txt = Buffer.concat(parts, n).toString('utf8'); parts.length = 0;
  if (n > 8 * 1048576) {
    txt = txt.replace(/"probabilityHistory":(\[[^\]]*\])/g, (all, arr) => { try { return '"probabilityHistory":' + JSON.stringify(JSON.parse(arr).slice(-24)); } catch (e) { return '"probabilityHistory":[]'; } });
    out.realBytes[sp] += ' -> ' + Math.round(txt.length / 104857.6) / 10 + 'MB';
    if (txt.length > 40 * 1048576) { out.errs.push(`${sp} real list too big (${out.realBytes[sp]}) - skipped`); return null; } }
  __bc('predReal', sp + ' parse ' + out.realBytes[sp]); const j = JSON.parse(txt); __bc('predReal', sp + ' parsed ' + ((j && j.gameMarkets) || []).length + ' markets'); return j;
}
/* Breadcrumbs (2026-12-20, finding the step that runs the jobs process out of memory): the latest step of each
   prediction job is kept in the job trace (server/app.mjs), written as it happens. */
const __bc = (job, step) => { try { const R = globalThis.__jobBc || (globalThis.__jobBc = {}); R[job] = step + ' @' + new Date().toISOString().slice(14, 23); if (globalThis.__jobRunChanged) globalThis.__jobRunChanged(); } catch (e) {} };
async function predReadReal(env, sp, tok) {
  const x = PS.sp[sp], t0 = Date.now(); x.try = t0; PS.reads.add(sp);
  try {
    const got = { errs: [], realBytes: PS.bytes };
    const { status, j, wait } = await predTimed(25000, async signal => { const r = await fetch(`https://web.realapp.com/predictions/gamemarkets/${sp}`, { headers: rsHeaders(tok), signal });
      return { status: r.status, wait: Number(r.headers.get('retry-after')) || 0, j: r.ok ? await realMarketsJson(r, sp, got) : null }; });
    /* Asked to slow down: no Real list at all for 20 s, doubling to 2 minutes while it lasts. */
    if (status === 429) { PS.hold429 = Math.min(PS.hold429 + 1, 4); PS.hold = Date.now() + Math.min(300000, Math.max(wait * 1000, Math.min(120000, 10000 * 2 ** PS.hold429))); }
    if (status !== 200) throw new Error(String(status)); if (!j) throw new Error((got.errs[0] || 'no list').replace(`${sp} real `, ''));
    PS.hold429 = 0; let mk = j.gameMarkets || [];
    // Results for placed bets (2026-11-16): which side won each settled market, kept a week.
    const st = mk.filter(m => m.isSettled && Array.isArray(m.outcomes) && m.outcomes.some(o => o.isWinner));
    if (st.length) { try { const S = JSON.parse((await env.RATEBOARD_KV.get('pred_settled_v1')) || '{}') || {}; let ch = false;
      // One winner only, kept with every side's label so a bet is matched to its side by name, not position (2026-12-31).
      for (const m of st) { if (m.outcomes.filter(o => o.isWinner).length !== 1) continue; const w = m.outcomes.findIndex(o => o.isWinner), l = m.outcomes.map(o => String(o.label || '').slice(0, 120)), was = S[m.id];
        if (!was || was.w !== w || JSON.stringify(was.l) !== JSON.stringify(l)) { S[m.id] = { w, l, at: was && was.w === w ? was.at : Date.now() }; ch = true; } }
      if (ch) { for (const k of Object.keys(S)) if (Date.now() - S[k].at > 90 * 86400000) delete S[k]; await env.RATEBOARD_KV.put('pred_settled_v1', JSON.stringify(S)); } } catch (e) {} }
    // Totals (over/under) aren't priced yet, so they're skipped; spreads get their own fair below (2026-11-23).
    mk = mk.filter(m => !m.isSettled && Array.isArray(m.outcomes) && m.outcomes.length >= 2 && !isTotalMk(m) && !(m.outcomes.some(x => spLine(x.label) != null) && !isSpreadMk(m))); 
    /* Slippage study (Dennis, 2026-11-17): how far Real's price moves per rax bet. Every read keeps each
       open market's volume and price when either changed (2 hours a market), so the move per rax can be
       measured from real bets instead of guessed. Field names are kept once to find Real's raw volume. */
    try { if (mk.length && !(await env.RATEBOARD_KV.get('pred_mkeys_v1'))) { const m0 = mk[0]; await env.RATEBOARD_KV.put('pred_mkeys_v1', JSON.stringify({ px: mk.slice(0, 8).flatMap(m => (m.outcomes || []).map(o => [o.label, o.probability, o.priceLabel])),  m: Object.keys(m0), o: Object.keys((m0.outcomes || [])[0] || {}), num: Object.fromEntries(Object.entries(m0).filter(([, v]) => typeof v === 'number' || (typeof v === 'string' && /^[\d.,]+[kKmM]?$/.test(v)))) }), { expirationTtl: 86400 }); }
      const SL = PS.SL; let ch = false;
      const volOf = m => { for (const k of ['volume', 'totalVolume', 'volumeAmount', 'totalAmount']) if (Number.isFinite(Number(m[k])) && m[k] !== null && m[k] !== '') return Number(m[k]);
        const d = String(m.volumeDisplay || '').replace(/,/g, '').match(/([\d.]+)\s*([kKmM]?)/); return d ? Number(d[1]) * (/k/i.test(d[2]) ? 1e3 : /m/i.test(d[2]) ? 1e6 : 1) : null; };
      for (const m of mk) { if (m.isLocked) continue; const v = volOf(m), p0 = Number((m.outcomes[0] || {}).probability); if (!(v >= 0) || !(p0 > 0)) continue;
        const L = SL[m.id] = SL[m.id] || { sp, s: [] }, last = L.s[L.s.length - 1];
        if (!last || last[1] !== v || Math.abs(last[2] - p0) > 1e-6) { L.s.push([Date.now(), v, Math.round(p0 * 1e5) / 1e5]); ch = true;
          if (last) PS.slipRows.push({ at: Date.now(), sp, mid: Number(m.id), vol: v, p: p0, dv: v - last[1], dp: Math.round((p0 - last[2]) * 1e5) / 1e5, gap: Date.now() - last[0], vd: String(m.volumeDisplay || '').slice(0, 16) }); }
        L.s = L.s.filter(x => Date.now() - x[0] < 12 * 3600000).slice(-1500); }
      for (const k of Object.keys(SL)) if (!SL[k].s.length || Date.now() - SL[k].s[SL[k].s.length - 1][0] > 14 * 3600000) { delete SL[k]; ch = true; }
      if (ch) PS.slSave = true; } catch (e) {}
    // Only the last 24 points of each market's price history are ever used, so only those are kept in memory.
    x.mk = mk.map(m => ((m.probabilityHistory || []).length > 24 ? { ...m, probabilityHistory: m.probabilityHistory.slice(-24) } : m)); x.at = t0; x.err = null; x.fails = 0;
  } catch (e) { x.err = `${sp} real ${String(e.message || e).slice(0, 80)}`; x.fails++;
    // One failed read doesn't empty the page: the last prices stay up to 3 minutes, and show their age.
    if (Date.now() - x.at > 3 * 60000) x.mk = []; }
  x.done = true; PS.reads.delete(sp); PS.dirty = true; __bc('predReal', `${sp} ${x.mk.length} markets ${Date.now() - t0}ms${x.err ? ' failed' : ''}`);
}
// Every 10 s while anything is open, else once a minute. A read that failed waits longer each time (a refused login a full minute).
const predRealEvery = x => (x.fails ? (/ 40[13]$/.test(x.err || '') ? 60000 : Math.min(60000, 10000 * 2 ** (x.fails - 1))) : x.mk.length && PS.anyOpen ? 10000 : 60000);
async function predRealLoop(env, on) {
  const toks = [env.RS_AUTH_TOKEN, env.RS_MARKET_TOKEN].filter(t => typeof t === 'string' && t.length > 20); if (!toks.length) return;
  for (const sp of PRED_SPORTS) PS.sp[sp] = PS.sp[sp] || { mk: [], at: 0, try: 0, err: null, fails: 0, done: false, live: false };
  while (on()) {
    const now = Date.now();
    if (now >= PS.hold) for (const sp of PRED_SPORTS.slice().sort((a, b) => PS.sp[b].live - PS.sp[a].live || PS.sp[a].try - PS.sp[b].try)) {
      const x = PS.sp[sp]; if (PS.reads.has(sp) || (x.try && now - x.try < predRealEvery(x))) continue;
      // Two lists at a time (one an account); a very big one (2026-12-20) is read alone.
      if (PS.reads.size >= 2 || (PS.reads.size && [sp, ...PS.reads].some(s => parseFloat(PS.bytes[s]) > 8))) break;
      predReadReal(env, sp, toks[PS.ti++ % toks.length]); }
    // Not before every sport has been read once: after a restart half a list would mark the other games ended.
    if (PS.dirty && now - PS.pubAt >= (PS.live ? 3000 : 6000) && PRED_SPORTS.every(sp => PS.sp[sp].done)) { PS.dirty = false; PS.pubAt = now; try { await predPublish(env); } catch (e) { __bc('predSave', 'failed ' + String(e.message || e).slice(0, 80)); } }
    if (PS.slSave && now - PS.slAt >= 30000) { PS.slSave = false; PS.slAt = now; await env.RATEBOARD_KV.put('pred_slip_v1', JSON.stringify(PS.SL), { expirationTtl: 86400 }); }
    await sleep(PS.anyOpen ? 250 : 1000);
  }
}
// The same text gives the same version, so a page that has it is told "same" instead of being sent it again.
const predVer = t => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
/* Works out every market from what's in memory (Real's lists and the books' odds) and saves it for the pages: at most
   every 3 s while a game is live, 6 s otherwise. pred_ev_v1 is written when something in it changed (else every 20 s);
   pred_live_v1 is a few hundred bytes with its version and how old each sport's prices are, for the page to ask often. */
async function predPublish(env) {
  const now = Date.now(), odds = PS.o, slipRows = PS.slipRows; PS.slipRows = [];
  const withMk = PRED_SPORTS.filter(sp => PS.sp[sp].mk.length), newest = l => Math.max(0, ...l.map(sp => PS.sp[sp].at));
  const out = { at: newest(withMk) || newest(PRED_SPORTS) || now, games: [], credits: odds.credits || null, used: odds.used || null, keys: odds.keys || [], realBytes: { ...PS.bytes },
    errs: [...Object.values(PS.errO), ...PRED_SPORTS.map(sp => PS.sp[sp].err).filter(Boolean)], ra: {}, oa: {} }, open = {}, lk = {}, unk = {};
  // Which odds key each open market's game came from and when it starts, for how often to pull that key.
  const seenAt = (m, sp, gs) => { if (m.isLocked) return; let hit = false; for (const g of gs) { const k = PS.gk.get(g), t = Date.parse(g.start || ''); if (k && Number.isFinite(t)) { (lk[k] = lk[k] || []).push(t); hit = true; } } if (!hit) unk[sp] = 1; };
  for (const sp of PRED_SPORTS) {
    const mk = PS.sp[sp].mk; if (mk.length) out.ra[sp] = PS.sp[sp].at;
    out.oa[sp] = sp === 'soccer' ? Math.max(0, ...(odds.keys || []).filter(k => /^soccer_/.test(k)).map(k => ((odds.api || {})[k] || {}).at || 0)) : (((odds.api || {})[ODDS_SPORT[sp]] || {}).at || null);
    const names = ODDS_TEAMS[sp] || {}, abbr = odds.abbr || {};
    const AL = new Map(), aliasOf = oc => { let a = AL.get(oc); if (!a) AL.set(oc, a = [oc.key, oc.label, names[oc.key], ...((ODDS_ALT[sp] || {})[names[oc.key]] || []), ...(abbr[`${sp}:${oc.key}`] || [])].filter(Boolean)); return a; };   // one list a side per run
    open[sp] = (mk || []).filter(m => !m.isLocked && !isSpreadMk(m)).map(m => ({ id: m.id, sides: m.outcomes.map(oc => ({ label: oc.label, al: aliasOf(oc) })) }));
    open._spread = open._spread || {}; open._spread[sp] = (mk || []).some(m => !m.isLocked && isSpreadMk(m));
    const ssrcs = sp === 'soccer' ? (odds.keys || []).filter(k => /^soccer_/.test(k)).flatMap(k => ((odds.api || {})[k] || {}).spreads || []) : (((odds.api || {})[ODDS_SPORT[sp]] || {}).spreads || []);
    const srcs = [];
    if (sp === 'soccer') { for (const k of (odds.keys || []).filter(k => /^soccer_/.test(k))) srcs.push(...(((odds.api || {})[k] || {}).games || [])); }
    else srcs.push(...(((odds.api || {})[ODDS_SPORT[sp]] || {}).games || []));
    // How many open markets Real has for the same two teams, and the start this market was matched to before.
    const pk = m => (isSpreadMk(m) ? 's' : 'm') + m.outcomes.map(x => x.key).sort().join('|'), pairs = {}; for (const m of (mk || [])) if (!m.isLocked) pairs[pk(m)] = (pairs[pk(m)] || 0) + 1;
    const same = (l, m) => predSameGame(l, sp, (PS.recent[m.id] || {}).start, pairs[pk(m)] || 1, now);
    for (const m of (mk || [])) {
      if (isSpreadMk(m)) {
        const oc = m.outcomes, L = oc.map(x => spLine(x.label)), hit = (x, n) => sideHits(aliasOf(x), n);
        const evs = []; for (const g of ssrcs) { const mp = oc.map(x => g.names.find(n => hit(x, n))); if (mp.some(x => !x) || mp[0] === mp[1]) continue; evs.push({ g, mp, start: g.start }); if (sp === 'soccer') break; }
        const e0 = same(evs, m)[0], ev = e0 ? e0.g : null, map = e0 ? e0.mp : null;
        seenAt(m, sp, ev ? [ev] : []);
        const bk = [];
        if (ev) for (const b of ev.bk) { const a = spAt(sp, b.p[map[0]], b.pt[map[0]], L[0], ev.live); if (!a || !(a.p > 0 && a.p < 1)) continue;
          bk.push({ t: b.t, ln: a.exact ? null : b.pt[map[0]], w: (b.w || 1) * (a.exact ? 1 : 0.5), u: b.u, p: [Math.round(a.p * 1000) / 1000, Math.round((1 - a.p) * 1000) / 1000], d: a.exact ? [b.d[map[0]], b.d[map[1]]] : [null, null], x: a.exact ? 1 : 0 }); }
        // Needs a real anchor: at least one book at Real's exact line, or three nearby ones.
        const okBk = bk.some(b => b.x) || bk.length >= 3 ? bk : [];
        const wt = okBk.reduce((a, b) => a + b.w, 0), fair = wt ? [0, 1].map(i => okBk.reduce((a, b) => a + b.w * b.p[i], 0) / wt) : [null, null];
        if (wt && !(ev && ev.live) && oc.some((x, i) => x.probability > 0 && Math.abs(fair[i] - x.probability) > 0.25)) { okBk.length = 0; fair[0] = fair[1] = null; out.mismatch = (out.mismatch || 0) + 1; }   // wrong-game guard, as below
        const oddsAt = out.oa[sp];
        const hist = (m.probabilityHistory || []).slice(-24).map(h => Math.round(h.pA * 1000) / 1000), tn = i => (map && map[i]) || names[oc[i].key] || ((odds.abbr || {})[`${sp}:${oc[i].key}`] || [])[0] || oc[i].key || '';
        const fmtL = v => (v > 0 ? '+' : '') + v;
        out.games.push({ sport: sp, id: m.id, kind: 'spread', line: L[0], game: ((m.gameDisplay || {}).display || oc.map(x => x.key).join(' vs ')) + ' · Spread', path: (m.gameDisplay || {}).path || null,
          link: `https://www.realapp.com/${routeId([36, 0, 0, Number(m.id)])}`, locked: !!m.isLocked, volume: m.volumeDisplay || null, vn: (() => { for (const k of ['volume', 'totalVolume', 'volumeAmount', 'totalAmount']) if (m[k] !== null && m[k] !== '' && Number.isFinite(Number(m[k]))) return Number(m[k]); return null; })(), start: ev ? ev.start : null, oddsAt, live: !!(ev && ev.live), hist,
          sources: okBk.length ? [{ src: okBk.length === 1 ? okBk[0].t : `${okBk.length} books`, p: fair.map(v => Math.round(v * 1000) / 1000), books: okBk.map(b => b.t), bk: okBk }] : [], refs: [],
          sides: oc.map((x, i) => ({ oid: x.id, key: x.key, label: x.label, logo: predCrest(odds, sp, x.key, map && map[i], oc[1 - i].key, ev && PS.gk.get(ev)), name: `${fmtL(L[i])} ${tn(i)}`, color: x.backgroundColor || null, price: x.probability, fair: fair[i], ev: fair[i] != null && x.probability > 0 ? fair[i] / x.probability - 1 : null })) });
        continue;
      }
      m._inf = 0; const oc = m.outcomes, found = [], inferred = new Set();
      for (const g of srcs) {
        const hit = (x, n) => sideHits(aliasOf(x), n) || (sp === 'ufc' && /^[A-Z]{2,3}$/.test(String(x.key || '')) && ufcIni(n) === String(x.key).toUpperCase());
        const map = oc.map(x => isDraw(x.label) || isDraw(x.key) ? g.names.find(isDraw) : g.names.find(n => !isDraw(n) && hit(x, n)));
        if (sp === 'soccer' && map.some(x => !x)) {   // one side recognised, the other side's code fits the opponent
          const nd = oc.map((x, i) => i).filter(i => !(isDraw(oc[i].label) || isDraw(oc[i].key))), tm = g.names.filter(n => !isDraw(n));
          if (nd.length === 2 && tm.length === 2) { const j = !map[nd[0]] && map[nd[1]] ? nd[0] : !map[nd[1]] && map[nd[0]] ? nd[1] : -1, k = j === nd[0] ? nd[1] : nd[0];
            // ...and only when the known club has just this one game on the books' lists, so a league game can't stand in for a cup game.
            if (j >= 0 && srcs.filter(x => x.names.includes(map[k])).length === 1) { const other = tm.find(n => n !== map[k]); if (other && socCompat(String(oc[j].key || oc[j].label || '').split(' ')[0], other)) { map[j] = other; inferred.add(other); m._inf = 1; } } } }
        if (map.some(x => !x) || new Set(map).size !== map.length) continue;
        // "X Win or Draw": X's chance plus the draw's (and the price for both together).
        const dn = g.names.find(isDraw), pOf = (P, n, i) => (P[n] || 0) + (orDraw(oc[i].label) && dn ? (P[dn] || 0) : 0);
        const dOf = (D, n, i) => orDraw(oc[i].label) && dn && D[n] > 1 && D[dn] > 1 ? Math.round(1 / (1 / D[n] + 1 / D[dn]) * 1000) / 1000 : D[n];
        found.push({ g0: g, names: map, src: g.src, p: map.map((n, i) => pOf(g.p, n, i)), start: g.start, live: g.live, books: g.books, ref: g.ref, bk: (g.bk || []).map(b => ({ t: b.t, w: b.w, u: b.u, p: map.map((n, i) => Math.round(pOf(b.p, n, i) * 1000) / 1000), d: map.map((n, i) => dOf(b.d, n, i)) })) });
      }
      if (inferred.size > 1) found.length = 0;   // the code fits more than one opponent: don't guess
      /* Two different games matched one Real market (2026-11-25: MUN @ SCP got Bayern Munich v SC Paderborn and another
         game averaged together - club codes like MUN mean different clubs in different leagues): sources more than
         3 hours apart are different games, so nothing is priced rather than a blend. */
      if (sp !== 'soccer') { const k = same(found, m); if (k.length !== found.length) found.splice(0, found.length, ...k); }
      { const ts = found.map(f => Date.parse(f.start || '')).filter(Number.isFinite);
        if (ts.length > 1 && Math.max(...ts) - Math.min(...ts) > 3 * 3600000) found.length = 0; }   // same-league pick removed: it chose Bayern v Paderborn for Real's MUN @ SCP, which isn't that game
      if (m._inf && found.length) out.inferred = (out.inferred || 0) + 1;   // a count only, for health
      seenAt(m, sp, found.map(f => f.g0));
      // Fair chance: Pinnacle counts double when it's there, every other source once.
      const refs = found.filter(f => f.ref), fnd = found.filter(f => !f.ref);
      let wt = 0; const sum = oc.map(() => 0); for (const f of fnd) { const w0 = 1; wt += w0; f.p.forEach((v, i) => { sum[i] += w0 * v; }); }
      const fair = wt ? sum.map(v => v / wt) : oc.map(() => null), st = (found.find(f => f.start) || {}).start || null;
      /* Wrong-game guard (2026-11-25: VFB @ INT and MUN @ SCP were matched to other games and showed +126% / +138%).
         Before a game, Real's price never sits 25+ points from the books' fair for the same game, so a gap that big
         means the match is wrong: that market gets no fair at all rather than a fake edge. */
      if (wt && !found.some(f => f.live) && oc.some((x, i) => x.probability > 0 && Math.abs(fair[i] - x.probability) > 0.25)) { fnd.length = 0; refs.length = 0; for (let i = 0; i < fair.length; i++) fair[i] = null; out.mismatch = (out.mismatch || 0) + 1; }
      const oddsAt = out.oa[sp];
      const hist = (m.probabilityHistory || []).slice(-24).map(h => Math.round(h.pA * 1000) / 1000);
      out.games.push({ sport: sp, id: m.id, game: (m.gameDisplay || {}).display || oc.map(x => x.label).join(' vs '), path: (m.gameDisplay || {}).path || null,
        link: `https://www.realapp.com/${routeId([36, 0, 0, Number(m.id)])}`, locked: !!m.isLocked, volume: m.volumeDisplay || null, vn: (() => { for (const k of ['volume', 'totalVolume', 'volumeAmount', 'totalAmount']) if (m[k] !== null && m[k] !== '' && Number.isFinite(Number(m[k]))) return Number(m[k]); return null; })(), start: st, oddsAt, live: !!(found.find(f => f.live)), hist,
        sources: fnd.map(f => ({ src: f.src, p: f.p.map(v => Math.round(v * 1000) / 1000), books: f.books, bk: f.bk })), refs: refs.map(f => ({ src: f.src, p: f.p.map(v => Math.round(v * 1000) / 1000) })),
        sides: oc.map((x, i) => ({ oid: x.id, key: x.key, label: x.label, logo: isDraw(x.label) || isDraw(x.key) ? null : predCrest(odds, sp, x.key, found[0] && found[0].names[i], (oc.find(y => y !== x && !isDraw(y.label) && !isDraw(y.key)) || {}).key, found[0] && PS.gk.get(found[0].g0)), name: (((found[0] && found[0].names[i]) || names[x.key] || ((odds.abbr || {})[`${sp}:${x.key}`] || [])[0] || '') + (orDraw(x.label) ? ' or Draw' : '')) || names[x.key] || ((odds.abbr || {})[`${sp}:${x.key}`] || [])[0] || x.label, color: x.backgroundColor || null, price: x.probability, fair: fair[i], ev: fair[i] != null && x.probability > 0 ? fair[i] / x.probability - 1 : null })) });
    }
  }
  PS.open = open; PS.lk = lk; PS.unk = unk; PS.anyOpen = out.games.some(g => !g.locked); for (const sp of PRED_SPORTS) PS.sp[sp].live = out.games.some(g => g.sport === sp && g.live && !g.locked); PS.live = PRED_SPORTS.some(sp => PS.sp[sp].live);
  /* Ended games stay listed for 24 hours (members, 2026-11-16: "markets available after the game" so a
     bet can still be logged): Real drops a market once it settles, so the last copy we saw is kept,
     marked ended, prices frozen. */
  const mine = out.games.slice();
  { const R = PS.recent, ids = new Set(mine.map(g => g.id)); for (const g of mine) R[g.id] = { ...g, seen: now };
    for (const k of Object.keys(R)) { const g = R[k]; if (now - g.seen > 24 * 3600000) { delete R[k]; continue; }
      if (!ids.has(g.id) && now - g.seen > 30000) out.games.push({ ...g, ended: true, locked: true, live: false, sides: g.sides.map(x => ({ ...x, ev: null })) }); } }
  // Prices first, then everything that can wait.
  out.v = predVer(JSON.stringify(out.games, (k, v) => (k === 'oddsAt' || k === 'seen' ? undefined : v)));
  if (out.v !== PS.v || now - PS.evAt >= 20000) { PS.v = out.v; PS.evAt = now; await env.RATEBOARD_KV.put('pred_ev_v1', JSON.stringify(out), { expirationTtl: 3600 }); }
  await env.RATEBOARD_KV.put('pred_live_v1', JSON.stringify({ v: out.v, at: out.at, ra: out.ra, oa: out.oa, rej: out.errs.some(e => / real 40[13]/.test(e)) || undefined }), { expirationTtl: 3600 });
  __bc('predSave', out.games.length + ' games saved ' + (Date.now() - now) + 'ms');
  { const t = JSON.stringify(open); if (t !== PS.openTxt || now - PS.openAt > 20 * 60000) { PS.openTxt = t; PS.openAt = now; await env.RATEBOARD_KV.put('pred_real_open', t, { expirationTtl: 3600 }); } }
  if (now - PS.recentAt >= 30000) { PS.recentAt = now; await env.RATEBOARD_KV.put('pred_recent_v1', JSON.stringify(PS.recent), { expirationTtl: 86400 }); }
  /* Whole-day slippage log (Dennis, 2026-11-21: "Start tracking how slippage moves over the entire day today and
     we'll start to include it in recommended rax to place"). Every step in a market's volume or price, kept in the
     database (not the 12-hour window above) with the sport, the market's volume, live or not, minutes to the start
     and the fair % then, so the move per rax can be fitted by sport, volume and time of day. */
  if (slipRows.length) { try { const db = env.RATEBOARD_DB, gm = new Map(out.games.map(g => [Number(g.id), g]));
    if (!predSlipTbl) { await db.prepare('CREATE TABLE IF NOT EXISTS pred_slip_log (at INTEGER, day TEXT, sport TEXT, mid INTEGER, vol REAL, vd TEXT, p REAL, dv REAL, dp REAL, gap INTEGER, live INTEGER, mins INTEGER, fair REAL)').run();
      await db.prepare('CREATE INDEX IF NOT EXISTS pred_slip_log_day ON pred_slip_log(day, sport)').run(); predSlipTbl = true; }
    const day = ET_DAY_FMT.format(new Date());
    for (const r of slipRows) { const g = gm.get(r.mid) || {}, st = Date.parse(g.start || ''), f0 = ((g.sides || [])[0] || {}).fair;
      await db.prepare('INSERT INTO pred_slip_log (at, day, sport, mid, vol, vd, p, dv, dp, gap, live, mins, fair) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .bind(r.at, day, r.sp, r.mid, r.vol, r.vd, r.p, r.dv, r.dp, r.gap, g.live ? 1 : 0, Number.isFinite(st) ? Math.round((r.at - st) / 60000) : null, f0 != null ? Math.round(f0 * 1e4) / 1e4 : null).run(); }
  } catch (e) { out.errs.push('slip log ' + String(e.message || e).slice(0, 80)); } }
  /* Overnight pause (Dennis, 2026-11-16): once every market that was open this trading day has closed
     (none open and none merely locked), stop reading odds and Real until 7:15am ET. A trading day
     runs 7:15am ET to 7:15am ET. */
  if (now - PS.pauseAt >= 55000) { PS.pauseAt = now; try { const P = JSON.parse((await env.RATEBOARD_KV.get('pred_pause_v1')) || '{}') || {}, td = predTradingDay(Date.now()), nOpen = mine.filter(g => !g.locked).length, nAny = mine.length;
    /* Fix 2026-11-20 (Dennis: "Predictions has been down all day"): the pause armed at 8:31am ET from games in
       the ended-games list (their last-seen time is today) and from last night's markets still listed locked, so
       it paused until tomorrow before today's markets opened. Now only a market open for betting this trading
       day arms it. Pauses from before this fix (no v: 2) are ignored. */
    /* Fix 2026-11-23: Real rejected the site's logins for a while (401), every market read came back empty, and
       that looked like "everything has closed" - so it paused until tomorrow morning in the middle of the day.
       A round where any Real read failed never arms the pause. Pauses from before this fix (no v: 3) are ignored. */
    if (P.v !== 3) { delete P.until; P.v = 3; }
    if (nOpen) P.seen = td;
    const realFail = PRED_SPORTS.some(sp => PS.sp[sp].err || now - PS.sp[sp].at > 130000);
    if (!nAny && P.seen === td && !realFail) { P.until = predNext715(Date.now()); P.at = Date.now(); P.v = 3; PS.gen++; }   // the loops stop here too
    await env.RATEBOARD_KV.put('pred_pause_v1', JSON.stringify(P)); } catch (e) {} }
  /* Alerts at the pace they always had (every 10 s, one alert a member a run), on their own so sending never holds prices
     up, and only from Real prices read in the last 45 s. */
  if (now - PS.alertAt >= 10000 && !(PS.alerting && now - PS.alerting < 180000)) { PS.alertAt = PS.alerting = now; const A = { ...out, games: mine.filter(g => now - (out.ra[g.sport] || 0) < 45000) };
    (async () => { try { await predBuildTick(env, A); } catch (e) {} try { await predMemberAlerts(env, A); } catch (e) {} })().finally(() => { if (PS.alerting === now) PS.alerting = 0; }); }
}
// Tidying that used to ride every 10-second round; once a minute now.
async function predTidy(env) {
  // planDiag and recDiag (one-offs from 2026-11-18/19) no longer run: each read every member's whole pass list, which no longer fits in the jobs process (2026-12-20).
  try { await env.RATEBOARD_KV.delete('diag_nbarare2_1202'); } catch (e) {}   // NBA rare read done
  try { await diskTidy(env); } catch (e) {}
  try { backupCheck(env).catch(() => {}); } catch (e) {}   // restore test, once a day after the backup (not awaited)
  try { await env.RATEBOARD_KV.delete('diag_jt_1130'); } catch (e) {}   // jt read done
  try { await env.RATEBOARD_KV.delete('diag_bioprobe_1129'); await env.RATEBOARD_KV.delete('diag_bioprobe_1129b'); await env.RATEBOARD_KV.delete('diag_bioprobe_1129c'); } catch (e) {}   // bio probe done (2026-11-29)
  try { await env.RATEBOARD_KV.delete('diag_bulkwk2_1125'); } catch (e) {}
  try { await env.RATEBOARD_KV.delete('diag_bulkwk3_1125'); } catch (e) {}
  try { await env.RATEBOARD_KV.delete('diag_bulkwk4_1125'); } catch (e) {}
  try { await env.RATEBOARD_KV.delete('diag_bulkwk_1125'); } catch (e) {}   // bulk week one-off read and removed (2026-11-25)
  try { await env.RATEBOARD_KV.delete('diag_teamalt_1125'); } catch (e) {}   // VICE->MIA one-off done (2026-11-25)
  try { await env.RATEBOARD_KV.delete('diag_lax_1125'); } catch (e) {}   // lax one-off read and removed (2026-11-25)
  try { await env.RATEBOARD_KV.delete('diag_dhprobe_1125'); } catch (e) {}
  try { await env.RATEBOARD_KV.delete('diag_dhcount_1125'); } catch (e) {}
  try { await env.RATEBOARD_KV.delete('diag_drai_1125'); await env.RATEBOARD_KV.delete('diag_drai2_1125'); } catch (e) {}
  try { await env.RATEBOARD_KV.delete('diag_exo_1125'); } catch (e) {}
  try { await predSlipFit(env); } catch (e) {}
}
// 7:15am ET boundaries for the overnight pause.
function predEtWall(t) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute }; }
function predEtToUtc(y, m, d, h, mi) { const guess = Date.UTC(y, m - 1, d, h, mi), w = predEtWall(guess), off = Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi) - guess; return guess - off; }
function predTradingDay(t) { const w = predEtWall(t - (7 * 60 + 15) * 60000); return `${w.y}-${w.m}-${w.d}`; }
function predNext715(t) { const w = predEtWall(t); let u = predEtToUtc(w.y, w.m, w.d, 7, 15); if (u <= t) { const n = predEtWall(t + 86400000); u = predEtToUtc(n.y, n.m, n.d, 7, 15); } return u; }
/* One-off (Dennis, 2026-11-16): the old market data is retired - its sales, seasons, favourites and
   access grants are deleted for everyone. MARKET_ON stays false so nothing refills it. */
async function marketWipe(env) {
  const K = 'oneoff_market_wipe_1116'; if (await env.RATEBOARD_KV.get(K)) return;
  await env.RATEBOARD_KV.put(K, JSON.stringify({ at: Date.now(), running: true }));
  const db = env.RATEBOARD_DB, out = { at: Date.now() };
  for (const t of ['market_v2', 'market_seasons', 'market_favs', 'market_access']) {
    try { const r = await db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first(); out[t] = r ? r.n : 0;
      // In chunks so the database isn't locked for long.
      for (let i = 0; i < 400; i++) { const d = await db.prepare(`DELETE FROM ${t} WHERE rowid IN (SELECT rowid FROM ${t} LIMIT 5000)`).run(); if (!d.meta || !d.meta.changes) break; await sleep(50); }
    } catch (e) { out[t] = 'err ' + e.message; } }
  await env.RATEBOARD_KV.put(K, JSON.stringify(out));
}
/* Build to full size (Dennis, 2026-11-17, only him while testing). Same fair % as the page: weighted books,
   Pinnacle pregame only, a book 8+ points off the others left out. Same sizing: a tenth Kelly in half units,
   capped for long shots, 2% minimum edge. Each piece is sized to move Real about 1 point (from the measured
   slippage), spaced so the full size is in about 10 minutes before the start, and a push says when. */
const PB_SLIP0 = { nba: 1.0, ncaam: 1.0, nhl: 2.0, soccer: 1.8, ufc: 1.9 }, PB_DEF = 2.5, PB_MIN_EV = 0.02, PB_PIECE_PTS = 1.0;
/* Slippage, fitted from the log (Dennis, 2026-11-22: "Apply the slippage to recommended bets so people are getting
   the absolute most EV possible and continue tracking"). Every hour: the median price move per 1,000 rax of each
   sport's pregame bets over the last 7 days of pred_slip_log (single steps of up to 20k rax, under 2 minutes apart),
   once a sport has 100+ of them and they are not too spread out (p75 over 3x the median, like CFB on Nov 21, keeps the default); until then the full-day study's numbers above (Nov 21: NBA/CBB ~1, NHL ~2, FC ~1.8,
   UFC ~1.9; CFB and NFL not enough yet, so 2.5). The page and the alerts both read pred_slipfit_v1. */
let PB_SLIP = { ...PB_SLIP0 }, PB_SLIP_AT = 0, PB_FIT = null;
// A safety margin on every slippage estimate used for advice (Dennis, 2026-11-27: "a little bit more than you actually think").
const SLIP_SAFE = 1.15;   // EV below is priced at the end of the move (/ 100), not the average fill (Dennis, 2026-11-28: conservative)
async function loadSlipFit(env) { if (Date.now() - PB_SLIP_AT < 5 * 60000) return PB_SLIP; PB_SLIP_AT = Date.now();
  try { const f = JSON.parse((await env.RATEBOARD_KV.get('pred_slipfit_v1')) || 'null'); PB_FIT = f; if (f && f.s) { PB_SLIP = { ...PB_SLIP0 }; for (const [k, v] of Object.entries(f.s)) if (v && v.n >= 100 && v.m > 0.2 && v.m < 6 && !(v.p75 > 3 * v.m)) PB_SLIP[k] = v.m; } } catch (e) {}
  return PB_SLIP; }
/* Slippage by market (Dennis, 2026-11-27: "keep watching the line movements to get it 100% accurate"): besides each
   sport's one number, the move per 1,000 rax is fitted by live or pregame, the market's volume (under 100k, 100-500k,
   500k-2M, over 2M rax), falling back to the sport when a market group has too few bets. Every hour it is tested: fitted on everything before the last 24 hours, then asked to predict
   the last 24 hours' moves; the by-market fit is used only while it predicts better than the one number. */
const SLIP_VB = v => !(v > 0) ? 'x' : v < 100000 ? 0 : v < 500000 ? 1 : v < 2000000 ? 2 : 3;
const SLIP_SB = s => !(s > 0) || s <= 1000 ? 0 : s <= 5000 ? 1 : 2;
export function slipRateOf(f, sp, live, vol, stake) {
  if (!f || f.use !== 'bucket' || !f.b) return null; const L = live ? 1 : 0, vb = SLIP_VB(vol), sb = SLIP_SB(stake);
  for (const k of [`${sp}|${L}|${vb}`, `${sp}|${L}`]) if (f.b[k] != null) return f.b[k];
  return null;
}
/* The last days of the slippage log, oldest first. Rows are only ever added, in time order, so the first one wanted is found by halving and
   the rest read in steps. One plain read went over the whole log: 43 seconds with every job stopped, each hour (2027-01-01). */
export async function slipLogSince(R, from, step = 8000) {
  const at = R.prepare('SELECT rowid AS r, at FROM pred_slip_log WHERE rowid >= ? ORDER BY rowid LIMIT 1'), end = R.prepare('SELECT MAX(rowid) AS m FROM pred_slip_log').get().m;
  if (end == null) return [];
  let lo = R.prepare('SELECT MIN(rowid) AS m FROM pred_slip_log').get().m, hi = end + 1;
  while (lo < hi) { const mid = Math.floor((lo + hi) / 2), x = at.get(mid); if (!x || x.at > from - 600000) hi = mid; else lo = x.r + 1; }   // 10 minutes early: a round's rows can be slightly out of order
  const q = R.prepare('SELECT sport, live, vol, dv, ABS(dp) * 100 AS m, at FROM pred_slip_log WHERE rowid >= ? AND rowid < ? AND at > ? AND dv > 0 AND dv <= 20000 AND gap <= 120000 AND dp <> 0 ORDER BY rowid'), out = [];
  for (let r = lo; r <= end; r += step) { for (const x of q.all(r, r + step, from)) out.push(x); await new Promise(f => setTimeout(f, 15)); }
  return out;
}
async function predSlipFit(env) {
  const K = 'pred_slipfit_v1'; let f = null; try { f = JSON.parse((await env.RATEBOARD_KV.get(K)) || 'null'); } catch (e) {}
  if (f && f.v === 2 && Date.now() - f.at < 3600000) return;
  const now = Date.now(), rows = await slipLogSince(env.RATEBOARD_DB.raw, now - 7 * 86400000);
  for (const x of rows) x.r = x.m / (x.dv / 1000);
  const med = l => { if (!l.length) return null; const a = l.slice().sort((p, q2) => p - q2); return a[Math.floor(a.length / 2)]; };
  const q = (l, t0) => { const a = l.slice().sort((p, q2) => p - q2); return a[Math.min(a.length - 1, Math.floor(t0 * a.length))]; };
  // The single number per sport (pregame), still read by anything that hasn't moved on.
  const by = {}; for (const x of rows) if (!x.live) (by[x.sport] = by[x.sport] || []).push(x.r);
  const out = { at: now, v: 2, s: {}, b: {}, n: rows.length };
  for (const [sp, l] of Object.entries(by)) out.s[sp] = { m: Math.round(q(l, 0.5) * 100) / 100, p25: Math.round(q(l, 0.25) * 100) / 100, p75: Math.round(q(l, 0.75) * 100) / 100, n: l.length };
  const fitB = rs => { const g = new Map(), add = (k, r) => (g.get(k) || g.set(k, []).get(k)).push(r);
    /* Only steps of up to 5,000 rax (2026-11-27): a bigger step in 10 seconds is usually several bets on both
       sides netting out, so it moves less per rax than one bet of that size would - it understated big bets. */
    for (const x of rs) { if (x.dv > 5000) continue; const L = x.live ? 1 : 0, vb = SLIP_VB(x.vol); add(`${x.sport}|${L}|${vb}`, x.r); add(`${x.sport}|${L}`, x.r); }
    const o = {}; for (const [k, l] of g) if (l.length >= 100) o[k] = Math.round(med(l) * 100) / 100; return o; };
  // The test: fit on what came before the last 24 hours, predict the last 24 hours.
  const cut = now - 86400000, train = rows.filter(x => x.at < cut), test = rows.filter(x => x.at >= cut && x.dv <= 5000);
  const flat = {}; for (const [sp, l] of Object.entries(train.filter(x => !x.live && x.dv <= 5000).reduce((a, x) => ((a[x.sport] = a[x.sport] || []).push(x.r), a), {}))) flat[sp] = med(l);
  const fb = { use: 'bucket', b: fitB(train) }, err = { flat: [], bucket: [] }, bias = { flat: 0, bucket: 0 }; let nT = 0;
  for (const x of test) { const rf = flat[x.sport], rb = slipRateOf(fb, x.sport, x.live, x.vol, x.dv); if (rf == null || rb == null) continue; nT++;
    const pf = rf * x.dv / 1000, pb = rb * x.dv / 1000; err.flat.push(Math.abs(pf - x.m)); err.bucket.push(Math.abs(pb - x.m)); bias.flat += pf - x.m; bias.bucket += pb - x.m; }
  const r3 = v => v == null ? null : Math.round(v * 1000) / 1000;
  out.test = { n: nT, flatMedErr: r3(med(err.flat)), bucketMedErr: r3(med(err.bucket)), flatMeanErr: r3(err.flat.reduce((a, v) => a + v, 0) / (nT || 1)), bucketMeanErr: r3(err.bucket.reduce((a, v) => a + v, 0) / (nT || 1)),
    flatBias: r3(bias.flat / (nT || 1)), bucketBias: r3(bias.bucket / (nT || 1)) };
  out.use = nT >= 500 && out.test.bucketMeanErr <= out.test.flatMeanErr ? 'bucket' : 'flat';
  out.b = fitB(rows);   // what's used from now on: every bet of the last 7 days
  // A running record of the hourly tests, so it shows whether it keeps getting better.
  out.hist = [...((f && f.hist) || []).slice(-47), [now, nT, out.test.flatMeanErr, out.test.bucketMeanErr, out.use === 'bucket' ? 1 : 0]];
  await env.RATEBOARD_KV.put(K, JSON.stringify(out)); PB_SLIP_AT = 0;
}
function pbDerive(g) {
  const all = (g.sources || []).flatMap(x => x.bk || []).filter(b => !(g.live && b.t === 'Pinnacle')).map(b => ({ ...b, out: false }));
  if (all.length >= 3) for (const b of all) { const o = all.filter(x => x !== b).map(x => x.p[0]).sort((a, c) => a - c);
    const med = o.length % 2 ? o[(o.length - 1) / 2] : (o[o.length / 2 - 1] + o[o.length / 2]) / 2; b.out = Math.abs(b.p[0] - med) > 0.08; }
  let bk = all.filter(b => !b.out);
  if (g.live) { const now = Date.now(), fr = bk.filter(b => b.u && now - b.u <= 45000); if (fr.length >= 2) bk = fr; bk = bk.map(b => ({ ...b, w: 1 / (1 + Math.max(0, now - (b.u || now)) / 30000) })); }
  const wt = bk.reduce((a, b) => a + (b.w || 1), 0);
  return { n: bk.length, fair: i => wt ? bk.reduce((a, b) => a + (b.w || 1) * (b.p[i] || 0), 0) / wt : null };
}
// The betting ladder (same as the alert page): for each size, the highest Real price that still earns it.
const pbLadder = fair => { const out = new Map(); for (let q = Math.floor(fair * 1000) / 1000; q > 0.005; q -= 0.001) { const qq = Math.round(q * 1000) / 1000, u = pbUnits(fair, qq); if (u && !out.has(u)) out.set(u, qq); }
  return [...out.entries()].sort((a, b) => a[0] - b[0]).filter(([, mq]) => Math.floor(mq * 100) >= 1); };
const akTime = t => new Date(t).toLocaleString('en-US', { timeZone: 'America/Sitka', weekday: 'short', hour: 'numeric', minute: '2-digit' }) + ' AK';
const amerOdds = p => p > 0 && p < 1 ? (p >= 0.5 ? '-' + Math.round(p / (1 - p) * 100) : '+' + Math.round((1 - p) / p * 100)) : '';
/* Long shots by fair % (Dennis, 2026-11-23): fair under 14% at most 0.25u, under 10% at most 0.1u. */
const pbUnits = (fair, q) => { if (!(q > 0 && q < 1) || fair / q - 1 < PB_MIN_EV) return 0; const f = (fair - q) / (1 - q), cap = q < 0.2 ? 0.5 : q < 0.35 ? 1 : q < 0.5 ? 1.5 : 2;
  const u = Math.max(0.5, Math.min(cap, Math.floor(f * 10 * 2) / 2)); return fair < 0.10 ? Math.min(u, 0.1) : fair < 0.14 ? Math.min(u, 0.25) : u; };
/* Already holding a side (Dennis, 2026-11-23: "only recommend more if the site means it - they have massive units
   so they're buying more now, or the odds are so good they should add more units"). What you hold counts at what
   it would cost to buy the same payout at today's price (payout x Real now), so a position bought cheaper already
   covers more. For each total size the price earns (most first), the extra rax is checked on its own after its
   slippage: still at least minEv, and the price you'd fill at still earns that size. The size with the most EV in
   rax wins; nothing unless the extra is at least half a unit. Same rule as the Predictions page. */
const pbHeld = (bets, port, gid, si) => { const p = ((port && port.pos) || []).find(x => x.marketId === gid && x.si === si && x.cost > 0);
  const lb = (bets || []).filter(b => b.gid === gid && b.side === si && !b.res && (b.amt || 0) > 0);
  const lc = lb.reduce((t, b) => t + b.amt, 0), lp = lb.reduce((t, b) => t + (b.pay || (b.price > 0 ? b.amt / (b.fill || b.price) : 0)), 0);
  const fe = lb.filter(b => b.fair > 0 && b.price > 0), evL = fe.length ? fe.reduce((t, b) => t + (b.fair / b.price - 1) * b.amt, 0) / fe.reduce((t, b) => t + b.amt, 0) : null;
  const use = p && p.cost >= lc ? { cost: p.cost, pays: p.pays, evIn: p.evIn != null ? p.evIn : evL } : { cost: lc, pays: lp, evIn: evL };
  return use.cost > 0 ? { ...use, avg: use.pays > 0 ? use.cost / use.pays : null } : null; };
const pbAddNeed = (fair, q, unit, rate, heldPays, minEv) => { if (!(unit > 0) || !(q > 0 && q < 1)) return null;
  const u0 = pbUnits(fair, q); if (!u0) return null; const have = (heldPays || 0) * q; let best = null;
  for (let x = u0; x >= 0.5; x -= 0.5) { const add = x * unit - have; if (add < unit / 2) break;
    const qf = Math.min(0.99, q + rate * add / 1000 / 100), ev = fair / qf - 1; if (ev < Math.max(PB_MIN_EV, minEv || 0) || pbUnits(fair, qf) < x) continue;
    if (!best || add * ev > best.add * best.ev) best = { add, ev, units: x }; }
  return best ? { more: Math.round(best.add / 50) * 50, ev: best.ev, units: best.units, have } : null; };
const pbHoldLines = (h, nm, q, fair, more, ev) => ({ title: `Buy ${more.toLocaleString()} more • ${nm} +${(ev * 100).toFixed(1)}%`,
  body: `You hold ${Math.round(h.cost).toLocaleString()}${h.avg ? ` at ${Math.round(h.avg * 100)}%` : ''}${h.evIn != null ? `/${h.evIn >= 0 ? '+' : ''}${(h.evIn * 100).toFixed(1)}% EV` : ''}\nReal ${Math.round(q * 100)}% now | fair ${(fair * 100).toFixed(1)}% now\nYou should buy ${more.toLocaleString()} more rn` });
/* Value alerts (Dennis, 2026-11-17: "not on a timer - when there's really good value I should take, with the
   limits in place"). Every 10 seconds, for every open side with solid odds: the full size is the usual sizing
   (tenth Kelly, half units, long-shot caps) x his unit; minus what he already holds (his last Real sync or the
   bets he logged, whichever is more). If what's left is worth buying now - a piece that moves Real about 1
   point, still at least his "good value" EV after that move - he gets a push. A side isn't pushed again
   unless the price gets at least a point better, the EV jumps 3 points, or 20 minutes pass and it's still there. */
async function predBuildTick(env, out) {
  await loadSlipFit(env);
  const who = 'dennis';
  let cfg = {}; try { cfg = JSON.parse((await env.RATEBOARD_KV.get('pred_owner_cfg')) || '{}') || {}; } catch (e) {}
  if (!cfg.alerts || !(cfg.unit > 0)) return;
  const GOOD = cfg.minEv || 0.06;
  // One-time (2026-11-17): forget the sides flagged during the live flood so real pregame value alerts again.
  let bets = [], port = {}, st = {};
  try { bets = JSON.parse((await env.RATEBOARD_KV.get('pred_bets_v1_' + who)) || '[]') || []; port = JSON.parse((await env.RATEBOARD_KV.get('pred_port_v1')) || '{}') || {}; st = JSON.parse((await env.RATEBOARD_KV.get('pred_alert_state_v1')) || '{}') || {}; } catch (e) {}
  const now = Date.now(), db = env.RATEBOARD_DB; let ch = false;
  for (const g of (out.games || [])) {
    // Pregame only (2026-11-17: live lines lag and sent a flood of 'value' that wasn't there).
    if (g.locked || g.live) continue; const d = pbDerive(g); if (d.n < 2) continue;
    if (g.kind === 'spread' && (g.sources || []).flatMap(x => x.bk || []).filter(b => b.x).length < 2) continue;
    const start = Date.parse(g.start || 0); if (start && now >= start) continue;
    // Holding one side of a game, never suggest another side of it (Dennis, 2026-11-17).
    const heldSides = new Set([...bets.filter(b => b.gid === g.id && !b.res && (b.amt || 0) > 0).map(b => b.side), ...(port.pos || []).filter(x => x.marketId === g.id && x.cost > 0).map(x => x.si)]);
    for (let si = 0; si < g.sides.length; si++) {
      if (heldSides.size && (!heldSides.has(si) || heldSides.size > 1)) continue;   // both sides held: more of either undoes the other
      const sd = g.sides[si], fair = d.fair(si), q = Number(sd.price); if (!(fair > 0.07) || !(q > 0 && q < 1)) continue;
      const u = pbUnits(fair, q); if (!u || Math.round(q * 100) > Math.floor(fair / (1 + PB_MIN_EV) * 100)) continue;
      const H = pbHeld(bets, port, g.id, si), held = H ? H.cost : 0, rate = (slipRateOf(PB_FIT, g.sport, g.live, g.vn, cfg.unit) ?? PB_SLIP[g.sport] ?? PB_DEF) * SLIP_SAFE;
      let left = u * cfg.unit - held;
      if (H) { const N = pbAddNeed(fair, q, cfg.unit, rate, H.pays, GOOD); if (!N) continue; left = N.more; }
      if (left < 100) continue;
      let piece = Math.min(left, PB_PIECE_PTS / rate * 1000);
      while (piece >= 100 && fair / (q + rate * piece / 1000 / 100) - 1 < GOOD) piece = Math.floor(piece / 2);
      if (piece < 100) continue;
      piece = Math.round(piece / 50) * 50; const evp = fair / (q + rate * piece / 1000 / 100) - 1;
      const k = g.id + ':' + si, s0 = st[k];
      // Quieter (2026-11-17, "it's sending a lot"): a side again only if the price is 2+ points better or 45 min
      // passed; and never more than 3 alerts in any 15 minutes overall.
      if (s0 && !(q <= s0.q - 0.02 || now - s0.at > 45 * 60000)) continue;
      const recent = Object.values(st).filter(x => now - x.at < 15 * 60000).length; if (recent >= 3) continue;
      st[k] = { at: now, q, ev: evp }; ch = true;
      const nm = sd.name || sd.label;
      await pushTo(env, db, who, H ? { ...pbHoldLines(H, nm, q, fair, piece, evp), url: `/predictions#g=${g.id}&s=${si}&a=${piece}&q=${Math.round(q * 100)}`, tag: 'pv-' + k, urgent: true } : { title: `Value · ${nm} +${(evp * 100).toFixed(1)}%`, body: `Buy ${piece.toLocaleString()} rax at ${Math.round(q * 100)}% or less (fair ${(fair * 100).toFixed(1)}%). ${held > 0 ? `${Math.round(held).toLocaleString()} of ${Math.round(u * cfg.unit).toLocaleString()} in.` : `Full size ${Math.round(u * cfg.unit).toLocaleString()} (${u}u).`}${g.live ? ' Live.' : ''}`, url: `/predictions#g=${g.id}&s=${si}&a=${piece}&q=${Math.round(q * 100)}`, tag: 'pv-' + k, urgent: true });
      try { await env.RATEBOARD_KV.put('pred_lastalert_' + who, JSON.stringify({ url: `/predictions#g=${g.id}&s=${si}&a=${piece}&q=${Math.round(q * 100)}`, at: now, title: `${nm} +${(evp * 100).toFixed(1)}%` }), { expirationTtl: 3600 }); } catch (e) {}
      // The same alert as a bot DM, in the alert-page format (2026-11-19): team | fair, bet link, betting ladder.
      const lad = pbLadder(fair).map(([uu, mq]) => `${uu}u | max ${Math.floor(mq * 100)}% | ${Math.round(uu * cfg.unit).toLocaleString()} rax`).join('\n');
      dmOwner(env, 'ev', `${nm} | fair ${(fair * 100).toFixed(1)}% (${amerOdds(fair)})\n${g.game || ''}${start ? ' · ' + akTime(start) : ''}\nReal now ${Math.round(q * 100)}% · EV +${(evp * 100).toFixed(1)}%${held > 0 ? ` · ${Math.round(held).toLocaleString()} of ${Math.round(u * cfg.unit).toLocaleString()} in` : ''}\n${g.link ? 'Bet: ' + g.link + '\n' : ''}\nBetting ladder\n${lad || 'No size is +EV right now.'}`).catch(() => {});
    }
  }
  for (const k of Object.keys(st)) if (now - st[k].at > 6 * 3600000) { delete st[k]; ch = true; }
  if (ch) await env.RATEBOARD_KV.put('pred_alert_state_v1', JSON.stringify(st), { expirationTtl: 86400 });
}
/* Members' own Predictions alerts (2026-11-18, for linked members; settings on their Notifications tab).
   Kinds, each on/off with its own numbers:
     ev   - big value: a side at or above their EV (after slippage on 1 unit) and fair %
     add  - add more: a side they already hold is back at or above their EV
     sell - over fair: Real's price on a side they hold is N+ points above fair (and above what they paid)
     start- starting soon: a side they hold still +EV 15 min before the game (one per game)
   Pregame only (live lines lag). A side repeats only when EV is 2+ points better or 45 min passed; at most
   `cap` alerts per hour each. Positions come from their last Real sync and the bets they logged. */
/* One-off (Dennis, 2026-11-18: "check swaps data for other users ... and make the plan"): how swaps really run,
   counts only - no usernames. Per member-day volumes, how many packs of one player a member gets in a day, the
   most-received players and how many active swappers own (and will give) them. Kept 3 days, shown on health. */
/* One-off (2026-11-19, member question: are people ignoring "Recommended buys"?): for the most-wanted players,
   how many Swaps members own them, keep them, want them, and don't own them (the ones shown the buy). Counts only. */
async function recDiag(env) {
  const K = 'diag_rec_1119'; try { if (await env.RATEBOARD_KV.get(K)) return; } catch (e) { return; }
  await env.RATEBOARD_KV.put(K, JSON.stringify({ running: Date.now() }), { expirationTtl: 3600 });
  const db = env.RATEBOARD_DB, out = { at: Date.now() };
  try {
    const since = Date.now() - 7 * 86400000;
    const M = ((await db.prepare("SELECT a, b FROM swap_matches WHERE COALESCE(dueAt, createdAt) > ? AND status <> 'cancelled'").bind(since).all()).results) || [];
    const active = new Set(M.flatMap(m => [m.a, m.b]));
    const U = ((await db.prepare('SELECT key, passes, keep, wants, active FROM swap_users').all()).results) || [];
    const want = new Map(), own = new Map(), keep = new Map(), ownAct = new Map(), keepAct = new Map(); let withPasses = 0, swapOn = 0;
    const P = []; for (const u of U) { let ps = [], kp = [], ws = []; try { ps = JSON.parse(u.passes || '[]') || []; } catch (e) {} try { kp = JSON.parse(u.keep || '[]') || []; } catch (e) {} try { ws = JSON.parse(u.wants || '[]') || []; } catch (e) {}
      if (ps.length) withPasses++; if (u.active) swapOn++;
      const act = active.has(u.key), ks = new Set(kp);
      for (const w of ws) want.set(w, (want.get(w) || 0) + 1);
      P.push({ act, own: new Set(ps.map(p => p && p.key)), ks }); }
    const top = [...want.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(x => x[0]);
    out.users = { total: U.length, withPasses, swapsOn: swapOn, active7d: active.size };
    out.top = top.map(k => { let o = 0, kp = 0, oa = 0, ka = 0, na = 0, nw = 0;
      for (const u of P) { const h = u.own.has(k); if (h) { o++; if (u.ks.has(k)) kp++; } if (u.act) { if (h) { oa++; if (u.ks.has(k)) ka++; } else na++; } }
      return { k, wanting: want.get(k), owners: o, keepers: kp, activeOwners: oa, activeKeepers: ka, activeGivers: oa - ka, activeNonOwners: na }; });
  } catch (e) { out.err = String(e.message || e).slice(0, 200); }
  await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 2 * 86400 });
}
/* Disk upkeep (Dennis, 2026-11-21: "delete the old migration file, make sure 100% nothing will break, only save
   the backups for 7 days opposed to 14"). Once a day: removes /opt/rax/data/d1.sql (the Cloudflare export the
   Nov 13 move loaded from; only server/migrate.sh used it, and that script remakes it) and backups over 7 days old.
   The 7 newest of each kind (site database, settings store) are always kept, whatever their age. */
/* Backup restore test (Dennis, 2026-12-17): once a day, after the 4:10am Alaska backup, the newest backup of each
   database is unpacked to a scratch file, checked by SQLite (quick_check) and its main tables counted against the
   live database - proof the backup would restore. Nothing live is touched; the scratch file is deleted after. */
async function backupCheck(env) {
  const K = 'backup_check_day', day = ET_DAY_FMT.format(new Date()); const h = new Date().getUTCHours();
  if (h < 14 || h > 20) return; if ((await env.RATEBOARD_KV.get(K)) === day) return; await env.RATEBOARD_KV.put(K, day);
  const fs = await import('node:fs'), cp = await import('node:child_process'), D = '/opt/rax/backups', out = { at: Date.now(), files: {} };
  const run = cmd => new Promise(res => cp.execFile('bash', ['-c', cmd], { timeout: 20 * 60000, maxBuffer: 1 << 20 }, (err, so, se) => res({ err: err ? String(err.message).slice(0, 160) : null, out: String(so || '').trim(), se: String(se || '').trim().slice(0, 160) })));
  const TBL = { rateboard: ['swap_users', 'offers', 'gamelog', 'owners', 'bulk_results'], kv: ['kv'] };
  try {
    for (const kind of ['rateboard', 'kv']) {
      const l = fs.readdirSync(D).filter(n => new RegExp('^' + kind + '-\\d{8}\\.db\\.gz$').test(n)).map(n => ({ n, t: fs.statSync(`${D}/${n}`).mtimeMs, b: fs.statSync(`${D}/${n}`).size })).sort((a, b) => b.t - a.t);
      const f = l[0]; if (!f) { out.files[kind] = { err: 'no backup file' }; continue; }
      const tmp = `/tmp/rax-restore-test-${kind}.db`, q = ['PRAGMA quick_check;'].concat((TBL[kind] || []).map(t => `SELECT '${t}', COUNT(*) FROM ${t};`)).join(' ');
      const r = await run(`gzip -dc ${D}/${f.n} > ${tmp} && sqlite3 -readonly -separator ' ' ${tmp} "${q}"; rc=$?; rm -f ${tmp}; exit $rc`);
      const lines = r.out.split('\n'), counts = {}; for (const ln of lines.slice(1)) { const [t, n] = ln.split(' '); if (t) counts[t] = Number(n); }
      const o = { file: f.n, ageH: Math.round((Date.now() - f.t) / 360000) / 10, mb: Math.round(f.b / 1e5) / 10, check: lines[0] || null, counts, err: r.err || (r.se || null), count: l.length };
      // Live counts to compare (the settings store is a separate file; its size is enough).
      if (kind === 'rateboard') { o.live = {}; for (const t of TBL.rateboard) { try { const x = await env.RATEBOARD_DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first(); o.live[t] = x ? Number(x.n) : null; } catch (e) {} } }
      o.ok = o.check === 'ok' && !o.err && Object.keys(counts).length === (TBL[kind] || []).length && o.ageH < 30;
      out.files[kind] = o;
    }
  } catch (e) { out.err = String(e.message).slice(0, 160); }
  out.ok = !!(out.files.rateboard && out.files.rateboard.ok && out.files.kv && out.files.kv.ok);
  await env.RATEBOARD_KV.put('backup_check', JSON.stringify(out), { expirationTtl: 8 * 86400 });
}
async function diskTidy(env) {
  const K = 'disk_tidy_day', day = ET_DAY_FMT.format(new Date()); if ((await env.RATEBOARD_KV.get(K)) === day) return; await env.RATEBOARD_KV.put(K, day);
  const fs = await import('node:fs'), out = { at: Date.now(), freed: 0, removed: [] };
  try { const f = '/opt/rax/data/d1.sql'; if (fs.existsSync(f)) { const n = fs.statSync(f).size; fs.unlinkSync(f); out.freed += n; out.removed.push('d1.sql'); } } catch (e) { out.err = 'd1 ' + String(e.message).slice(0, 80); }
  try { const D = '/opt/rax/backups', cut = Date.now() - 7 * 86400000;
    const all = fs.readdirSync(D).filter(n => /^(rateboard|kv)-\d{8}\.db\.gz$/.test(n)).map(n => ({ n, kind: n.split('-')[0], t: fs.statSync(`${D}/${n}`).mtimeMs, b: fs.statSync(`${D}/${n}`).size }));
    for (const kind of ['rateboard', 'kv']) { const l = all.filter(x => x.kind === kind).sort((a, b) => b.t - a.t);
      for (const x of l.slice(7)) if (x.t < cut) { fs.unlinkSync(`${D}/${x.n}`); out.freed += x.b; out.removed.push(x.n); } }
    out.kept = fs.readdirSync(D).filter(n => /\.gz$/.test(n)).length; } catch (e) { out.err = (out.err ? out.err + '; ' : '') + 'backups ' + String(e.message).slice(0, 80); }
  try { const st = fs.statfsSync('/'); out.diskPct = Math.round((1 - st.bavail / st.blocks) * 1000) / 10; out.freeGB = Math.round(st.bavail * st.bsize / 1e8) / 10; } catch (e) {}
  await env.RATEBOARD_KV.put('disk_tidy_last', JSON.stringify(out), { expirationTtl: 8 * 86400 });
}




/* Thanksgiving catch-up (2026-11-25): the NFL game log pass was set aside (Real throttling) with most players' games
   missing, so their projections read those games as sat out (Caleb Williams, Barkley, Burden, Emmett Johnson far too
   low). This pulls the six Thanksgiving teams' players first, a few a minute on the collector's account, with rax.
   On a 429 it rests 3 minutes. When done, projections are told to rebuild. Remove once done. */
const TG_TEAMS = ['DET', 'CHI', 'DAL', 'PHI', 'KC', 'BUF'];
async function tgFeedTick(env) {
  /* Dennis, 2026-11-25 10:24pm AK: "use any of the accounts" - the board and market accounts take turns, the swap bot
     only when both are resting (its DMs matter most). A 429 rests that account 3 minutes. */
  const db = env.RATEBOARD_DB, K = 'tgfeed_v1';
  const TOK = [['board', env.RS_AUTH_TOKEN], ['market', env.RS_MARKET_TOKEN], ['bot', env.RS_SWAP_TOKEN]].filter(([, t], i, L) => typeof t === 'string' && t.length > 20 && L.findIndex(x => x[1] === t) === i);   // market and bot are one account since 2026-12-28
  if (!db || !TOK.length) return;
  let st = null; try { st = JSON.parse((await env.RATEBOARD_KV.get(K)) || 'null'); } catch (e) {}
  if (st && st.done) return;
  if (st) { st.restBy = st.restBy || {}; delete st.rest; }
  const pickTok = () => { const now = Date.now(), ok = TOK.filter(([n]) => !(Number((st.restBy || {})[n] || 0) > now)); return ok[0] || null; };
  if (!st) {
    const r = await db.prepare(`SELECT playerId AS p, SUM(COALESCE(rax, 0)) AS t FROM gamelog WHERE sport='nfl' AND season=2026 AND team IN (${TG_TEAMS.map(() => '?').join(',')}) GROUP BY playerId ORDER BY t DESC`).bind(...TG_TEAMS).all();
    st = { q: (r.results || []).map(x => Number(x.p)), n: 0, rows: 0, rax: 0, fails: 0, at: Date.now() }; st.total = st.q.length;
  }
  const place = '(' + GAMELOG_FEED_COLS.map(() => '?').join(',') + ')', keyCols = ['sport', 'season', 'playerId', 'gameId'];
  const sets = GAMELOG_FEED_COLS.filter(c => !keyCols.includes(c)).map(c => `${c}=excluded.${c}`).join(', ');
  const sql = `INSERT INTO gamelog (${GAMELOG_FEED_COLS.join(',')}) VALUES ${place} ON CONFLICT(${keyCols.join(',')}) DO UPDATE SET ${sets} WHERE ${glChanged(keyCols)}`;
  st.restBy = st.restBy || {}; st.by = st.by || {};
  const take = st.q.splice(0, 10);
  for (let i = 0; i < take.length; i++) { const id = take[i];
    const tk = pickTok(); if (!tk) { st.q.unshift(...take.slice(i)); break; }
    const [tn, auth] = tk;
    try {
      const d = await rsGet(`https://web.realapp.com/players/${id}/sport/nfl/seasonfeed?limit=25&season=2026&view=recent&viewFrame=default`, auth);
      const rows = ((d && d.playerBoxScores) || []).filter(b => b && b.gameId != null).map(b => gamelogRow('nfl', 2026, b));
      if (rows.length) await db.batch(rows.map(r => db.prepare(sql).bind(...GAMELOG_FEED_COLS.map(c => r[c] === undefined ? null : r[c]))));
      st.rows += rows.length;
      const e = await rsGet(`https://web.realapp.com/userpassearnings/nfl/season/2026/entity/player/${id}`, auth);
      const list = ((e && e.earnings) || []).filter(x => x && x.day && x.earnings != null);
      const stmts = list.map(x => db.prepare('UPDATE gamelog SET rax = ? WHERE sport = ? AND season = ? AND playerId = ? AND day = ? AND rax IS NOT ?').bind(Number(x.earnings), 'nfl', 2026, id, x.day, Number(x.earnings)));
      for (let j = 0; j < stmts.length; j += 50) await db.batch(stmts.slice(j, j + 50));
      st.rax += list.length; st.n++; st.by[tn] = (st.by[tn] || 0) + 1;
    } catch (err) {
      st.fails++; st.lastErr = tn + ': ' + String((err && err.message) || err).slice(0, 90);
      if (/RS 429/.test(st.lastErr)) { st.restBy[tn] = Date.now() + 180000; take.splice(i + 1, 0, id); }   // that account rests; he's tried again on the next one
    }
  }
  if (!st.q.length) { st.done = Date.now(); try { await env.RATEBOARD_KV.put('proj_force_v1_nfl', String(Date.now())); } catch (e) {} }
  await env.RATEBOARD_KV.put(K, JSON.stringify(st), { expirationTtl: 3 * 86400 });
}
async function planDiag(env) {
  const K = 'diag_plan_1118'; try { if (await env.RATEBOARD_KV.get(K)) return; } catch (e) { return; }
  await env.RATEBOARD_KV.put(K, JSON.stringify({ running: Date.now() }), { expirationTtl: 3600 });
  const db = env.RATEBOARD_DB, out = { at: Date.now() }, since = Date.now() - 7 * 86400000, q = (a, p) => { a = a.slice().sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : null; };
  const day = t => ET_DAY_FMT.format(new Date(t || 0));
  try {
    const M = ((await db.prepare("SELECT a, b, aGets, bGets, dueAt, createdAt, status, note FROM swap_matches WHERE COALESCE(dueAt, createdAt) > ?").bind(since).all()).results) || [];
    const byDay = {}, md = new Map(), mdp = new Map(), recv = new Map(), recvWho = new Map();
    for (const m of M) { const d = day(m.dueAt || m.createdAt), off = m.status === 'cancelled' || m.status === 'cancelling';
      const o = byDay[d] = byDay[d] || { made: 0, off: 0, offNoConfirm: 0, offOther: 0 }; o.made++; if (off) { o.off++; if (/confirm/.test(m.note || '')) o.offNoConfirm++; else o.offOther++; }
      if (off) continue;
      for (const [who, got] of [[m.a, m.aGets], [m.b, m.bGets]]) { const k = d + '|' + who; md.set(k, (md.get(k) || 0) + 1);
        const k2 = k + '|' + got; mdp.set(k2, (mdp.get(k2) || 0) + 1); recv.set(got, (recv.get(got) || 0) + 1);
        (recvWho.get(got) || recvWho.set(got, new Set()).get(got)).add(who); } }
    out.byDay = byDay;
    const per = [...md.values()]; out.perMemberDay = { memberDays: per.length, p50: q(per, .5), p75: q(per, .75), p90: q(per, .9), p99: q(per, .99), max: Math.max(0, ...per), n50plus: per.filter(x => x >= 50).length, n70plus: per.filter(x => x >= 70).length };
    const pp = [...mdp.values()]; out.onePlayerDay = { p50: q(pp, .5), p90: q(pp, .9), p99: q(pp, .99), max: Math.max(0, ...pp), n40plus: pp.filter(x => x >= 40).length, n60plus: pp.filter(x => x >= 60).length };
    // Biggest single-player days: which player, how many packs (no member named).
    out.topPlayerDays = [...mdp.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => [k.split('|')[0], k.split('|')[2], n]);
    const top = [...recv.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60);
    // Who owns them: active swappers (in a swap in the last 7 days) holding the pass, and how many of those keep it.
    const active = new Set(M.map(m => m.a).concat(M.map(m => m.b)));
    const U = ((await db.prepare('SELECT key, passes, keep, wants, active FROM swap_users').all()).results) || [];
    const own = new Map(), keepN = new Map(), wantN = new Map(); let nUsers = 0, nActive = 0, passCt = [];
    const tk = new Set(top.map(t => t[0]));
    for (const u of U) { nUsers++; const act = active.has(u.key); if (act) nActive++;
      let ps = []; try { ps = JSON.parse(u.passes || '[]') || []; } catch (e) {} if (act) passCt.push(ps.length);
      let kp = []; try { kp = JSON.parse(u.keep || '[]') || []; } catch (e) {} const ks = new Set(kp);
      let ws = []; try { ws = JSON.parse(u.wants || '[]') || []; } catch (e) {} for (const w of ws) if (tk.has(w)) wantN.set(w, (wantN.get(w) || 0) + 1);
      if (!act) continue;
      for (const p of ps) if (p && tk.has(p.key)) { own.set(p.key, (own.get(p.key) || 0) + 1); if (ks.has(p.key)) keepN.set(p.key, (keepN.get(p.key) || 0) + 1); } }
    out.users = { total: nUsers, active7d: nActive, passesP50: q(passCt, .5), passesP90: q(passCt, .9) };
    out.topReceived = top.map(([k, n]) => ({ k, packs7d: n, receivers: recvWho.get(k).size, activeOwners: own.get(k) || 0, keep: keepN.get(k) || 0, wanting: wantN.get(k) || 0 }));
    // 160s
    try { const S = ((await db.prepare("SELECT dueAt, status FROM swap_160 WHERE dueAt > ?").bind(since).all()).results) || []; const b = {}; for (const r of S) { const d = day(Number(r.dueAt)); b[d] = b[d] || { n: 0, off: 0 }; b[d].n++; if (r.status === 'cancelled') b[d].off++; } out.s160 = b; } catch (e) {}
  } catch (e) { out.err = String(e.message || e).slice(0, 200); }
  await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 3 * 86400 });
}
export const PU_DEF = { ev: { on: true, minEv: 0.10, minFair: 0.30 }, add: { on: true, minEv: 0.05 }, sell: { on: false, pts: 5 }, start: { on: false }, steady: { on: true, minEv: 0.06 }, cap: 10 };
/* Simple alerts (Dennis, 2026-11-23: "Simple just activates notifications, they don't gotta do all the weird stuff").
   Big value scaled to the odds - long shots need a much bigger edge, since they lose most of the time and their
   fair % is the least certain: fair 60%+ needs 6% EV, 50-60% 8%, 40-50% 10%, 30-40% 14%, 20-30% 25%, 14-20% 60%,
   nothing under 14%. Plus Add more (5%, only when they should buy more), Steady value (6%) and Starting soon; Over
   fair off. Their own most-per-hour stays. Settings saved before Simple existed (no mode) stay Custom. */
/* Under 14% (Dennis, 2026-11-23): still alerted, but only at 90%+ EV, 7%+ fair and with at least an hour before
   the game - so a game that's basically decided or stale can't look like value. */
export const PU_SIMPLE_TIERS = [[0.60, 0.06], [0.50, 0.08], [0.40, 0.10], [0.30, 0.14], [0.20, 0.25], [0.14, 0.60], [0.07, 0.90]];
/* In-game long shots (Dennis, 2026-11-23: "in game, like at least 10 mins left in a basketball game"): a side at 7-14%
   fair can alert during the game at 90%+ EV, only with enough game clock left - so a game that's all but over can't
   look like value - and only when 3+ books have a line from the last minute. Clock from ESPN's scoreboard (every
   minute), so only NBA, college basketball, NHL, NFL and college football. Game minutes left at least: */
const PU_LIVE_LEFT = { nba: 10, ncaam: 8, nhl: 10, nfl: 10, ncaaf: 10 };
const PU_REG = { nba: [4, 12], ncaam: [2, 20], nhl: [3, 20], nfl: [4, 15], ncaaf: [4, 15] };
const puLeftMin = (sp, per, clkSec) => { const r = PU_REG[sp]; if (!r || !per) return null; return per > r[0] ? clkSec / 60 : (r[0] - per) * r[1] + clkSec / 60; };
export const puSimpleMinEv = f => { for (const [lo, ev] of PU_SIMPLE_TIERS) if (f >= lo) return ev; return null; };
async function predMemberAlerts(env, out) {
  await loadSlipFit(env);
  let A = {}; try { A = JSON.parse((await env.RATEBOARD_KV.get('pred_ualert_v1')) || '{}') || {}; } catch (e) {}
  const users = Object.keys(A).filter(w => A[w] && A[w].enabled); if (!users.length) return;
  const LK = 'pred_ualert_lock'; const lk = Number(await env.RATEBOARD_KV.get(LK)) || 0; if (Date.now() - lk < 8000) return; await env.RATEBOARD_KV.put(LK, String(Date.now()));
  let ST = {}; try { ST = JSON.parse((await env.RATEBOARD_KV.get('pred_ualert_state_v1')) || '{}') || {}; } catch (e) {}
  const now = Date.now(), db = env.RATEBOARD_DB, D = new Map();
  const der = g => { if (!D.has(g.id)) D.set(g.id, pbDerive(g)); return D.get(g.id); };
  const games = (out.games || []).filter(g => !g.locked && !g.live && !g.ended && !(Date.parse(g.start || 0) && now >= Date.parse(g.start)));
  { let LC = {}; try { LC = JSON.parse((await env.RATEBOARD_KV.get('pred_liveclock_v1')) || '{}') || {}; } catch (e) {}
    for (const g of (out.games || [])) { if (!g.live || g.locked || g.ended) continue; const L = LC[g.sport]; if (!L || now - L.at > 3 * 60000 || !PU_LIVE_LEFT[g.sport]) continue;
      const bk = (g.sources || []).flatMap(x => x.bk || []).filter(b => !b.out), newest = bk.length ? Math.max(...bk.map(b => b.u || 0)) : 0; if (bk.length < 3 || now - newest > 60000) continue;
      const nn = g.sides.map(x => normTeam(x.name || '')), lb = g.sides.map(x => String(x.label || '').toUpperCase());
      const m = (L.live || []).find(x => x.n.some(t => nn.includes(t)) || x.ab.some(a => lb.includes(String(a || '').toUpperCase()))); if (!m) continue;
      const left = puLeftMin(g.sport, m.per, m.clk); if (left == null) continue; const adj = left - (now - L.at) / 60000;   // the clock has run since ESPN was read
      if (adj >= PU_LIVE_LEFT[g.sport]) games.push({ ...g, _left: adj }); } }
  const pct = v => (v * 100).toFixed(1) + '%';
  /* Waves (Dennis, 2026-11-23: "only send 3 people the same notification... you can send the same game to other
     users after 90 seconds... NEVER LIMIT MY NOTIFICATIONS"): a buy alert (Big value, Add more, Starting soon) for
     one side goes to at most 3 members per 90 seconds, so the first ones in don't push the price to -EV for
     everyone after them. 90 s later, if it's still good, the next 3 - members not yet told about it. Dennis is
     never limited or counted. Who goes first is shuffled each run. Over fair (selling) alerts aren't limited. */
  let GX = {}; try { GX = JSON.parse((await env.RATEBOARD_KV.get('pred_gamextra_v1')) || '{}') || {}; } catch (e) {}
  const WAVE_N = 3, WAVE_MS = 90000;
  const W = ST._wave = (ST._wave && typeof ST._wave === 'object') ? ST._wave : {};
  for (const k of Object.keys(W)) { W[k] = (W[k] || []).filter(t => now - t < WAVE_MS); if (!W[k].length) delete W[k]; }
  for (let i = users.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [users[i], users[j]] = [users[j], users[i]]; }
  /* Fair shares (Dennis, 2026-11-23: "try to get each user roughly the same amount of notifications a day and the
     reach of each user to as many games as possible"): members with the fewest alerts today (Alaska day) go first,
     ties shuffled, and each member gets at most one alert per run (every ~10 s), so a burst of good games is
     spread across members instead of the first few getting all of them. A member is told about a game once; the
     only repeat is Add more when the size the price earns really calls for more (see fire). Dennis: never limited. */
  let OWNER_ALERTS_ON = false; try { const oc = JSON.parse((await env.RATEBOARD_KV.get('pred_owner_cfg')) || '{}') || {}; OWNER_ALERTS_ON = !!(oc.alerts && oc.unit > 0); } catch (e) {}
  const akDay = new Date(now - 9 * 3600000).toISOString().slice(0, 10);
  const today = w => { const x = ST[w] && ST[w]._day; return x && x.d === akDay ? x.n : 0; };
  users.sort((a, b) => today(a) - today(b));
  for (const who of users) {
    const c = { ...PU_DEF, ...A[who], ev: { ...PU_DEF.ev, ...(A[who].ev || {}) }, add: { ...PU_DEF.add, ...(A[who].add || {}) }, sell: { ...PU_DEF.sell, ...(A[who].sell || {}) }, start: { ...PU_DEF.start, ...(A[who].start || {}) }, steady: { ...PU_DEF.steady, ...(A[who].steady || {}) } };
    if (A[who].mode === 'simple') Object.assign(c, { ev: { on: true, tier: true, minEv: 0.06, minFair: 0.30 }, add: { on: true, minEv: 0.05 }, steady: { on: true, minEv: 0.06 }, start: { on: true }, sell: { on: false, pts: 5 } });
    /* Dennis's own Value alerts (predBuildTick) already cover pregame value and adding more, sized to his portfolio, so
       the member versions of those are off for him while his are on (2026-12-01: "why am I getting double notifications"). */
    if (who === 'dennis' && OWNER_ALERTS_ON) { c.ev = { ...c.ev, on: false, liveOk: c.ev.on }; c.add = { ...c.add, on: false }; c.start = { ...c.start, on: false }; c.steady = { ...c.steady, on: false }; }
    let me = {}, bets = [], port = {};
    try { me = JSON.parse((await env.RATEBOARD_KV.get('pred_me_v1_' + who)) || '{}') || {}; bets = JSON.parse((await env.RATEBOARD_KV.get('pred_bets_v1_' + who)) || '[]') || []; port = JSON.parse((await env.RATEBOARD_KV.get('pred_port_v1_' + who)) || '{}') || {}; } catch (e) {}
    const unit = (Number(me.bank) || 0) * (Number(me.upct) || 1) / 100;
    const st = ST[who] = ST[who] || {};
    /* Per-hour cap counts every alert sent (2026-11-19: it counted alerted sides, so a side alerted twice in an hour
       counted once and members went past their cap). */
    st._log = (Array.isArray(st._log) ? st._log : []).filter(t => now - t < 3600000);
    const sent = () => st._log.length;
    const held = (gid, si) => pbHeld(bets, port, gid, si);
    st._g = (st._g && typeof st._g === 'object') ? st._g : {};
    if (!st._day || st._day.d !== akDay) st._day = { d: akDay, n: 0 };
    const C = [], boss = who === 'dennis';
    const fire = async (k, ev, msg, meta = {}) => {
      const kind = k.split(':')[0], gid = k.split(':')[1], s0 = st[k];
      if (kind === 'add' || kind === 'start') {
        /* Add more again only when the need really grew: half a unit more than last time, or they bought since and
           the price still calls for more - and not within 20 minutes either way. */
        if (s0 && !(now - s0.at > 20 * 60000 && ((meta.more || 0) >= (s0.more || 0) + (meta.unit || 0) / 2 || (meta.cost || 0) > (s0.cost || 0) + 1))) return;
      } else if (kind === 'sell' ? s0 : (st._g[gid] || s0)) return;   // one alert per game (Big value / Steady); Over fair once per side
      const side = /^(ev|add|start|steady):/.test(k) ? k.replace(/^(ev|add|start|steady):/, '').split(':').slice(0, 2).join(':') : null;
      if (side && !boss && (W[side] || []).length >= WAVE_N) return;   // this wave is full: maybe the next one
      C.push({ k, ev, msg, meta, gid, side });
    };
    // Sends the best one (most EV) this run - all of them for Dennis.
    const flush = async () => {
      C.sort((a, b) => b.ev - a.ev);
      for (const x of C) {
        if (sent() >= (c.cap || 6)) break;
        if (x.side && !boss) { if ((W[x.side] || []).length >= WAVE_N) continue; (W[x.side] = W[x.side] || []).push(now); }
        st[x.k] = { at: now, ev: x.ev, more: x.meta.more || 0, cost: x.meta.cost || 0 }; st._g[x.gid] = now; st._log.push(now); st._day.n++;
        await pushTo(env, db, who, { ...x.msg, urgent: true });
        try { await env.RATEBOARD_KV.put('pred_lastalert_' + who, JSON.stringify({ url: x.msg.url, at: now, title: x.msg.title }), { expirationTtl: 3600 }); } catch (e) {}
        if (!boss) break;
      }
    };
    for (const g of games) {
      const d = der(g); if (d.n < 2) continue;
      if (g.kind === 'spread' && (g.sources || []).flatMap(x => x.bk || []).filter(b => b.x).length < 2) continue;
      const hs = g.sides.map((_, si) => held(g.id, si)), holdAny = hs.some(Boolean), holdTwo = hs.filter(Boolean).length > 1;   // both sides held: no buy more on either
      for (let si = 0; si < g.sides.length; si++) {
        const sd = g.sides[si], fair = d.fair(si), q = Number(sd.price); if (!(fair > 0.05) || !(q > 0 && q < 1)) continue;
        const stk = unit > 0 ? unit : 1000, rate = (slipRateOf(PB_FIT, g.sport, g.live, g.vn, stk) ?? PB_SLIP[g.sport] ?? PB_DEF) * SLIP_SAFE, evp = fair / (q + rate * stk / 1000 / 100) - 1, nm = sd.name || sd.label, h = hs[si];
        const U = (k, a) => `/predictions#g=${g.id}&s=${si}&k=${k}${a > 0 ? '&a=' + Math.round(a / 50) * 50 : ''}&q=${Math.round(q * 100)}`, tag = k => 'pu-' + k + '-' + g.id + '-' + si;
        // Holding one side of a game: never pushed toward another side of it.
        if (g._left != null) {   // in game: Simple long shots only
          if (c.ev.tier && (c.ev.on || c.ev.liveOk) && !holdAny && fair >= 0.07 && fair < 0.14 && evp >= 0.90)
            await fire('ev:' + g.id + ':' + si, evp, { title: `Live long shot · ${nm} +${(evp * 100).toFixed(0)}%`, body: `${g.game}: about ${Math.floor(g._left)} min left. Real ${Math.round(q * 100)}%, fair ${pct(fair)}.\nSmall only: ${fair < 0.10 ? '0.1u' : '0.25u'} at most${unit > 0 ? ` (${Math.round((fair < 0.10 ? 0.1 : 0.25) * unit).toLocaleString()} rax)` : ''}.`, url: U('ev', (fair < 0.10 ? 0.1 : 0.25) * unit), tag: tag('ev') });
          continue; }
        const evNeed = c.ev.tier ? puSimpleMinEv(fair) : c.ev.minEv;
        if (c.ev.on && !holdAny && evNeed != null && evp >= evNeed && (c.ev.tier || fair >= c.ev.minFair))
          await fire('ev:' + g.id + ':' + si, evp, { title: `Big value · ${nm} +${(evp * 100).toFixed(1)}%`, body: `${g.game}: Real ${Math.round(q * 100)}%, fair ${pct(fair)}.${unit > 0 ? ` 1u = ${Math.round(unit).toLocaleString()} rax.` : ''}`, url: U('ev', unit), tag: tag('ev') });
        if (c.add.on && h && !holdTwo) { const N = pbAddNeed(fair, q, unit, rate, h.pays, c.add.minEv);
          if (N) await fire('add:' + g.id + ':' + si, N.ev, { ...pbHoldLines(h, nm, q, fair, N.more, N.ev), url: U('add', N.more), tag: tag('add') }, { more: N.more, cost: h.cost, unit }); }
        if (c.sell.on && h && q - fair >= c.sell.pts / 100 && (!h.avg || q > h.avg))
          await fire('sell:' + g.id + ':' + si, q - fair, { title: `Over fair · ${nm}`, body: `Real ${Math.round(q * 100)}% is ${Math.round((q - fair) * 100)} pts over fair ${pct(fair)}${h.avg ? ` (you paid ${Math.round(h.avg * 100)}%)` : ''}. Selling may be worth it.`, url: U('sell', 0), tag: tag('sell') });
        /* Steady value (quas23's idea, 2026-11-23): Real's 3-hour average sits under the 3-hour average fair by the
           member's number, and the side is still +EV now - not a one-time spike. Once per side every 3 hours. */
        const a3 = ((GX[g.id] || {}).a3 || [])[si], sk = 'steady:' + g.id + ':' + si;
        if (c.steady.on && !holdAny && a3 && a3[2] >= 150 && a3[1] / a3[0] - 1 >= c.steady.minEv && evp >= 0.02 && fair >= c.ev.minFair && !(st[sk] && now - st[sk].at < A3_MS))
          await fire(sk, a3[1] / a3[0] - 1, { title: `Steady value · ${nm} +${((a3[1] / a3[0] - 1) * 100).toFixed(1)}% for ${Math.round(a3[2] / 60 * 10) / 10}h`, body: `${g.game}: over the last ${Math.round(a3[2] / 60 * 10) / 10} hours Real averaged ${pct(a3[0])}, fair ${pct(a3[1])}. Now Real ${Math.round(q * 100)}%, EV +${(evp * 100).toFixed(1)}%.`, url: U('ev', unit), tag: tag('steady') });
        const t0 = Date.parse(g.start || 0);
        if (c.start.on && h && !holdTwo && t0 && t0 - now < 15 * 60000 && !st['start:' + g.id + ':' + si]) { const N = pbAddNeed(fair, q, unit, rate, h.pays, 0.02);
          if (N) await fire('start:' + g.id + ':' + si, N.ev, { title: `Starting soon · buy ${N.more.toLocaleString()} more • ${nm} +${(N.ev * 100).toFixed(1)}%`, body: `${g.game} starts in ${Math.max(1, Math.round((t0 - now) / 60000))} min.\n${pbHoldLines(h, nm, q, fair, N.more, N.ev).body}`, url: U('add', N.more), tag: tag('start') }, { more: N.more, cost: h.cost, unit }); }
      }
    }
    await flush();
    for (const k of Object.keys(st)) if (!k.startsWith('_') && now - st[k].at > 24 * 3600000) delete st[k];
    for (const k of Object.keys(st._g)) if (now - st._g[k] > 24 * 3600000) delete st._g[k];
  }
  for (const w of Object.keys(ST)) if (w !== '_wave' && !users.includes(w)) delete ST[w];
  await env.RATEBOARD_KV.put('pred_ualert_state_v1', JSON.stringify(ST), { expirationTtl: 86400 });
}
/* One-off (Dennis, 2026-11-17, his OK to read his own prediction pages): which server account is his, and
   what Real's open positions and portfolio performance answers look like. Shapes and counts only; usernames
   are only compared with 'dennis', never kept. */
/* One-off (2026-11-17): how Real's web app asks for a prediction position's trades (for when each buy
   happened). Paths and short snippets from its public JS only. */
async function predTradeProbe(env) {
  const K = 'diag_predtrade_v1'; try { if (await env.RATEBOARD_KV.get(K)) return; } catch (e) { return; }
  await env.RATEBOARD_KV.put(K, JSON.stringify({ running: 1 }), { expirationTtl: 900 });
  const tok = env.RS_AUTH_TOKEN, mask = v => String(v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : v).replace(/\d/g, '9').slice(0, 200);
  const shape = (v, d = 0) => d > 3 ? typeof v : Array.isArray(v) ? [v.length, v.length ? shape(v[0], d + 1) : null] : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).slice(0, 30).map(([k, x]) => [k, /user|name|handle/i.test(k) && typeof x === 'string' ? 'str' : shape(x, d + 1)])) : typeof v === 'number' ? 'num' : typeof v;
  const out = { at: Date.now(), tries: {} };
  try { const d = await (await fetch('https://web.realapp.com/predictions/openpositions', { headers: rsHeaders(tok) })).json(); const p = (d.positions || [])[0];
    if (p) { out.path = mask(p.marketDisplay && p.marketDisplay.path); out.left = mask(p.leftFooterText); out.hasShared = !!p.sharedPositionId;
      const c = [`predictions/positions/${p.sharedPositionId}`, `predictions/sharedpositions/${p.sharedPositionId}`, `predictions/markets/${p.marketId}/position`, `predictions/markets/${p.marketId}/trades`,
        `predictions/markets/${p.marketId}/ledger`, `predictions/positionhistory?marketId=${p.marketId}&outcomeId=${p.outcomeId}`, `predictions/ledger?marketId=${p.marketId}`, `predictions/trades?marketId=${p.marketId}`,
        `predictions/activity`, `predictions/closedpositions`, `predictions/markets/${p.marketId}`, `predictions/position?marketId=${p.marketId}&outcomeId=${p.outcomeId}`];
      for (const u of c) { try { const r = await fetch('https://web.realapp.com/' + u, { headers: rsHeaders(tok) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {}
          out.tries[u.replace(/\d{3,}/g, 'N').replace(/[A-Za-z0-9_-]{16,}/g, 'S')] = { st: r.status, shape: j && r.ok ? shape(j) : mask(t).slice(0, 80) }; } catch (e) {}
        await new Promise(r => setTimeout(r, 1500)); } } } catch (e) { out.err = String(e.message || e).slice(0, 100); }
  await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 7 * 86400 });
}
async function predTradeProbe2(env) {
  const K = 'diag_predtrade_v2'; try { if (await env.RATEBOARD_KV.get(K)) return; } catch (e) { return; }
  await env.RATEBOARD_KV.put(K, JSON.stringify({ running: 1 }), { expirationTtl: 900 });
  const tok = env.RS_AUTH_TOKEN, mask = v => String(v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : v).replace(/\d/g, '9').slice(0, 200);
  const shape = (v, d = 0) => d > 4 ? typeof v : Array.isArray(v) ? [v.length, v.length ? shape(v[0], d + 1) : null] : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).slice(0, 40).map(([k, x]) => [k, /user|name|handle/i.test(k) && typeof x === 'string' ? 'str' : shape(x, d + 1)])) : typeof v === 'number' ? 'num' : typeof v;
  const out = { at: Date.now(), tries: {} };
  try { const d = await (await fetch('https://web.realapp.com/predictions/openpositions', { headers: rsHeaders(tok) })).json();
    out.ids = (d.positions || []).map(p => ({ sp: mask(p.sharedPositionId), isLink: String(p.sharedPositionId) === '31051053' }));
    const id = 31051053;
    for (const u of [`predictions/sharedpositions/${id}`, `predictions/positions/${id}`, `predictions/sharedposition/${id}`, `sharedpositions/${id}`, `predictions/sharedpositions/${id}/trades`, `predictions/positions/${id}/trades`, `predictionpositions/${id}`, `predictions/position/${id}`]) {
      try { const r = await fetch('https://web.realapp.com/' + u, { headers: rsHeaders(tok) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {}
        out.tries[u.replace(/\d{6,}/g, 'ID')] = { st: r.status, shape: j && r.ok ? shape(j) : mask(t).slice(0, 80), eg: j && r.ok ? mask(t).slice(0, 1500) : undefined }; if (r.ok) break; } catch (e) {}
      await new Promise(r => setTimeout(r, 1500)); }
  } catch (e) { out.err = String(e.message || e).slice(0, 100); }
  await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 7 * 86400 });
}
async function predJsProbe(env) {
  const K = 'diag_predjs_1117b';
  try { if (await env.RATEBOARD_KV.get(K)) return; await env.RATEBOARD_KV.put(K, JSON.stringify({ running: 1 }), { expirationTtl: 86400 }); } catch (e) { return; }
  const out = { at: Date.now(), n: 0, hits: [] };
  try { const seen = new Set(), queue = [];
    for (const u of ['https://realsports.io/', 'https://www.realsports.io/', 'https://realsports.io/predictions', 'https://www.realapp.com/', 'https://www.realapp.com/predictions']) { try { const t = await (await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0' } })).text();
      for (const m of t.matchAll(/(?:src|href)="([^"]+\.js[^"]*)"/g)) { const v = new URL(m[1], u).href; if (!seen.has(v)) { seen.add(v); queue.push(v); } } } catch (e) {} }
    while (queue.length && out.n < 80) { const u = queue.shift(); out.n++;
      try { const t = await (await fetch(u)).text();
        for (const m of t.matchAll(/["'`]([a-zA-Z0-9_./${}:-]*predictions?\/[a-zA-Z0-9_./${}:?=&-]*)["'`]/g)) { const i = m.index;
          if (out.hits.length < 150 && !out.hits.some(h => h.s === m[1])) out.hits.push({ s: m[1].slice(0, 120), ctx: t.slice(Math.max(0, i - 90), i + 140).replace(/\s+/g, ' ') }); }
        for (const m of t.matchAll(/["'`]([^"'`]*\.js)["'`]/g)) { if (/chunk|static|assets|_next/.test(m[1])) { try { const v = new URL(m[1], u).href; if (!seen.has(v) && seen.size < 500) { seen.add(v); queue.push(v); } } catch (e) {} } } } catch (e) {} }
    out.done = 1; } catch (e) { out.err = String(e.message || e).slice(0, 120); }
  await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 86400 });
}
/* Dennis's Real portfolio (2026-11-17, his OK: read his own account's open predictions - account 1 is his).
   Once a minute: every open position (cost, payout, current value, trades) is kept in KV, private - never on
   the health page. Each time a position's cost goes up, the fair % at that moment is noted against the new
   rax, so "EV when bought" is known even though Real only gives the average price. Weekly P&L every 10 min. */
/* Fair % history (2026-11-17): Real has no per-trade history for predictions, only each position's latest
   trade time. So every minute the fair % of each side of each open market is kept (24 hours), and a buy is
   matched to the fair % at the minute Real says it happened. */
async function predFairHist(env) {
  const LK = 'pred_fh_lock'; const lk = Number(await env.RATEBOARD_KV.get(LK)) || 0; if (Date.now() - lk < 55000) return; await env.RATEBOARD_KV.put(LK, String(Date.now()));
  __bc('predFairHist', 'read'); let ev = {}, H = {}; try { ev = JSON.parse((await env.RATEBOARD_KV.get('pred_ev_v1')) || '{}') || {}; H = JSON.parse((await env.RATEBOARD_KV.get('pred_fairhist_v1')) || '{}') || {}; } catch (e) {}
  const now = Date.now();
  for (const g of (ev.games || [])) { if (g.locked) continue; const d = pbDerive(g); if (d.n < 2) continue;
    const f = g.sides.map((_, i) => Math.round((d.fair(i) || 0) * 1e4) / 1e4), p = g.sides.map(x => Math.round((Number(x.price) || 0) * 1e4) / 1e4);
    (H[g.id] = H[g.id] || []).push([now, f, p]); }
  for (const k of Object.keys(H)) { H[k] = H[k].filter(x => now - x[0] < 24 * 3600000); if (!H[k].length) delete H[k]; }
  __bc('predFairHist', 'save ' + Object.keys(H).length + ' games'); await env.RATEBOARD_KV.put('pred_fairhist_v1', JSON.stringify(H), { expirationTtl: 2 * 86400 });
  __bc('predFairHist', 'teamTrack'); try { await predTeamTrack(env, ev, H, now); } catch (e) {} __bc('predFairHist', 'done');
}
/* quas23's ideas (Dennis, 2026-11-23):
   1. Rolling average: each open side's average Real price and fair over the last 3 hours, from the per-minute
      history above - so a good price that has held for hours shows apart from a one-time spike ("Steady value").
   2. Last 10 games: when a game starts, each team's last pregame Real price and fair are kept; a team Real keeps
      pricing under (or over) fair shows on its card. Builds up from 2026-11-23 on.
   Saved small for the page and the alerts: pred_gamextra_v1 { id: { a3: [[price, fair, minutes]], th: [[pts, n]] } }. */
const TEAM_KEEP = 20, A3_MS = 3 * 3600000;
/* How good is our fair % (Dennis, 2026-11-27: "who's numbers are more accurate")? Every game-winner market since
   2026-11-23 with our last pregame fair and Real's last pregame price (pred_teamhist_v1), its result from ESPN's
   scoreboard, and the scores: Brier and log loss for our fair vs Real's price, calibration, and flat 1-unit bets
   wherever our fair said +EV. Per book too once closing book prices are kept. Aggregates only. */
/* ONE-OFF (2026-11-28): does Real's own player record say who is injured, in every league? Olise (Bayern) is out
   and FPL only covers the Premier League. Reads a few soccer players' records and keeps every field whose name
   mentions injury/status/availability - field names and values only, public player info. */
export async function injProbe(env) {
  const K = 'oneoff_injprobe_1128'; if (await env.RATEBOARD_KV.get(K)) return; await env.RATEBOARD_KV.put(K, JSON.stringify({ running: 1 }), { expirationTtl: 7 * 86400 });
  const out = { at: Date.now(), players: [] };
  try {
    const db = env.RATEBOARD_DB, names = ['Olise', 'Musiala', 'Harry Kane', 'Bukayo Saka'];
    for (const n of names) {
      const r = await db.prepare("SELECT playerId, player, team FROM gamelog WHERE sport='soccer' AND player LIKE ? ORDER BY day DESC LIMIT 1").bind('%' + n + '%').first().catch(() => null);
      if (!r) { out.players.push({ n, none: 1 }); continue; }
      const rec = { n: r.player, team: r.team, id: r.playerId, hits: {} };
      for (const [lbl, u] of [['player', `https://web.realapp.com/players/${r.playerId}/sport/soccer`]]) {
        try { const d = await rsGet(u, env.RS_AUTH_TOKEN);
          const walk = (o, p, dep) => { if (!o || typeof o !== 'object' || dep > 6) return; for (const k of Object.keys(o)) { const v = o[k], pp = p + '.' + k;
              if (/inj|status|avail|out|suspen|doubt|health|news/i.test(k) && (v == null || typeof v !== 'object')) rec.hits[lbl + pp] = v == null ? null : String(v).slice(0, 140);
              if (v && typeof v === 'object') walk(Array.isArray(v) ? v.slice(0, 3) : v, pp, dep + 1); } };
          walk(d, '', 0); rec[lbl + 'Keys'] = Object.keys(d || {}).slice(0, 40);
          if (d && d.player) rec.playerKeys = Object.keys(d.player).slice(0, 80);
        } catch (e) { rec[lbl + 'Err'] = String(e.message || e).slice(0, 120); } }
      out.players.push(rec);
    }
  } catch (e) { out.err = String(e.message || e).slice(0, 160); }
  await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 7 * 86400 });
}
// ONE-OFF (2026-11-28): FC game log by day - FC boosts said "No game since Nov 1" for most of a member's passes.
export async function fcLogProbe(env) {
  const K = 'oneoff_fclog_1128b'; if (await env.RATEBOARD_KV.get(K)) return; await env.RATEBOARD_KV.put(K, JSON.stringify({ running: 1 }), { expirationTtl: 3 * 86400 });
  const out = { at: Date.now() };
  try { const db = env.RATEBOARD_DB;
    out.byDay = ((await db.prepare("SELECT day, COUNT(*) AS n, COUNT(DISTINCT conference) AS lg FROM gamelog WHERE sport='soccer' AND season=2026 AND day >= '2026-10-20' GROUP BY day ORDER BY day").all()).results || []).map(r => [r.day, r.n, r.lg]);
    out.byLeague = ((await db.prepare("SELECT conference AS c, MAX(day) AS last, COUNT(*) AS n FROM gamelog WHERE sport='soccer' AND season=2026 GROUP BY conference ORDER BY n DESC LIMIT 30").all()).results || []).map(r => [r.c, r.last, r.n]);
    // Regulars (10+ games) whose last logged game is before Nov 5 while their club has games logged since Nov 20.
    const rs = (await db.prepare(`SELECT g.playerId AS id, MAX(g.player) AS p, MAX(g.team) AS t, MAX(g.day) AS last, COUNT(*) AS n,
        (SELECT MAX(day) FROM gamelog h WHERE h.sport='soccer' AND h.season=2026 AND h.team = MAX(g.team)) AS teamLast
      FROM gamelog g WHERE g.sport='soccer' AND g.season=2026 GROUP BY g.playerId HAVING n >= 10 AND last < '2026-11-05'`).all()).results || [];
    const stale = rs.filter(r => r.teamLast >= '2026-11-20');
    out.stale = stale.length; out.sample = stale.slice(0, 40).map(r => [r.p, r.t, r.last, r.n, r.teamLast]);
    const known = ((await db.prepare("SELECT player, team, MAX(day) AS last, COUNT(*) AS n FROM gamelog WHERE sport='soccer' AND season=2026 AND player IN ('Harry Kane','Pedri','Raphinha','Jude Bellingham','Bruno Fernandes','Erling Haaland','Vitinha','Arda Guler','Joshua Kimmich','Lamine Yamal') GROUP BY player").all()).results || []);
    out.known = known.map(r => [r.player, r.team, r.last, r.n]);
  } catch (e) { out.err = String(e.message || e).slice(0, 160); }
  await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 3 * 86400 });
}
// ONE-OFF (2026-11-28): MLS clubs in the game log - last day per club and how many players played it.
export async function mlsLogProbe(env) {
  const K = 'oneoff_mlslog_1128'; if (await env.RATEBOARD_KV.get(K)) return; await env.RATEBOARD_KV.put(K, JSON.stringify({ running: 1 }), { expirationTtl: 3 * 86400 });
  const out = { at: Date.now() };
  try { const db = env.RATEBOARD_DB;
    out.seasons = ((await db.prepare("SELECT season, COUNT(*) AS n, MAX(day) AS last FROM gamelog WHERE sport='soccer' AND conference='MLS' GROUP BY season").all()).results || []).map(r => [r.season, r.n, r.last]);
    out.teams = ((await db.prepare("SELECT season, team, MAX(day) AS last, COUNT(*) AS n FROM gamelog WHERE sport='soccer' AND (conference='MLS' OR team IN ('NSH','LAFC','CLT','CHI','STL','NE','PHI','CIN','SJ','POR','HOU','DAL')) AND day >= '2026-10-01' GROUP BY season, team ORDER BY last DESC").all()).results || []).map(r => [r.season, r.team, r.last, r.n]);
    out.recent = ((await db.prepare("SELECT season, team, day, conference, COUNT(*) AS n FROM gamelog WHERE sport='soccer' AND team IN ('NSH','LAFC','CLT','CHI','STL','NE','PHI','CIN','SJ','POR','HOU','DAL') AND day >= '2026-10-30' GROUP BY season, team, day, conference ORDER BY day").all()).results || []).map(r => [r.season, r.team, r.day, r.conference, r.n]);
  } catch (e) { out.err = String(e.message || e).slice(0, 160); }
  await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 3 * 86400 });
}
export async function mlsLogProbe2(env) {
  const K = 'oneoff_mlslog2_1128'; if (await env.RATEBOARD_KV.get(K)) return; await env.RATEBOARD_KV.put(K, JSON.stringify({ running: 1 }), { expirationTtl: 86400 });
  const out = { at: Date.now() };
  try { out.teams = ((await env.RATEBOARD_DB.prepare("SELECT team, MAX(day) AS last FROM gamelog WHERE sport='soccer' AND season=2025 AND day < '2026-11-28' AND rax IS NOT NULL AND (min > 0 OR rax <> 0) AND team IN ('NSH','LAF','CLT','CHI','STL','NE','PHI','CIN','SJ','POR','HOU','DAL') GROUP BY team").all()).results || []).map(r => [r.team, r.last]);
    out.nov7 = ((await env.RATEBOARD_DB.prepare("SELECT rax, min, COUNT(*) AS n FROM gamelog WHERE sport='soccer' AND season=2025 AND day='2026-11-07' GROUP BY rax IS NULL, min IS NULL, rax = 0 LIMIT 10").all()).results || []);
  } catch (e) { out.err = String(e.message || e).slice(0, 160); }
  await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 86400 });
}
export async function predFairAcc(env) {
  const K = 'oneoff_fairacc_1127c'; if (await env.RATEBOARD_KV.get(K)) return; await env.RATEBOARD_KV.put(K, JSON.stringify({ running: 1, at: Date.now() }), { expirationTtl: 30 * 86400 });
  const out = { at: Date.now(), games: 0, unmatched: 0, bySport: {} };
  try {
    let T = {}; try { T = JSON.parse((await env.RATEBOARD_KV.get('pred_teamhist_v1')) || '{}') || {}; } catch (e) {}
    const G = new Map();
    for (const [k, l] of Object.entries(T)) { const [sp, nm] = k.split('|'); for (const x of l) { const g = G.get(x.id) || G.set(x.id, { sp, at: x.at, s: [] }).get(x.id); g.s.push({ nm, p: x.p, f: x.f, bk: x.bk }); } }
    const etd = ms => ET_DAY_FMT.format(new Date(ms)).replace(/-/g, ''), board = new Map();
    const sb = async (sp, d) => { const key = sp + d; if (board.has(key)) return board.get(key); let ev = [];
      try { const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${ESPN_PATH_PRED[sp]}/scoreboard?dates=${d}${sp === 'ncaam' ? '&groups=50&limit=500' : sp === 'ncaaf' ? '&groups=80&limit=400' : '&limit=200'}`); if (r.ok) ev = (await r.json()).events || []; } catch (e) {}
      board.set(key, ev); return ev; };
    const names = c => { const t = c.team || {}; return [t.displayName, t.shortDisplayName, t.location, [t.location, t.name].filter(Boolean).join(' '), t.abbreviation].filter(Boolean).map(normTeam); };
    const same = (a, l) => l.some(b => b && (a === b || (b.length > 3 && (a.startsWith(b + ' ') || b.startsWith(a + ' ')))));
    const rows = [];
    for (const [id, g] of G) { if (g.s.length !== 2 || !ESPN_PATH_PRED[g.sp]) continue;
      let hit = null;
      for (const d of [etd(g.at), etd(g.at - 86400000), etd(g.at + 86400000)]) { for (const e of await sb(g.sp, d)) { const c = ((e.competitions || [])[0] || {}).competitors || []; if (c.length !== 2) continue;
          const a = g.s.map(s => c.findIndex(x => same(normTeam(s.nm), names(x)))); if (a[0] < 0 || a[1] < 0 || a[0] === a[1]) continue;
          if (!(e.status && e.status.type && e.status.type.completed)) { hit = 'open'; break; }
          const w = c.findIndex(x => x.winner === true); if (w < 0) break; hit = a.map(i => i === w ? 1 : 0); break; }
        if (hit) break; }
      if (!Array.isArray(hit)) { out.unmatched++; continue; }
      rows.push({ sp: g.sp, s: g.s, y: hit }); }
    const agg = (rs, name) => { const o = { n: rs.length }; if (!rs.length) return o;
      const pr = (r, how) => { const a = how(r.s[0]), b = how(r.s[1]); return a > 0 && b > 0 ? a / (a + b) : null; };
      const score = how => { let n = 0, br = 0, ll = 0; for (const r of rs) { const q = pr(r, how); if (q == null) continue; const y = r.y[0]; n++; br += (q - y) ** 2; ll += -Math.log(Math.max(1e-6, y ? q : 1 - q)); } return n ? { n, brier: Math.round(br / n * 1e4) / 1e4, logloss: Math.round(ll / n * 1e4) / 1e4 } : null; };
      o.ours = score(s => s.f); o.real = score(s => s.p);
      const books = new Set(); rs.forEach(r => r.s.forEach(s => Object.keys(s.bk || {}).forEach(b => books.add(b))));
      o.books = Object.fromEntries([...books].map(b => [b, score(s => (s.bk || {})[b])]).filter(([, v]) => v && v.n >= 5));
      // calibration on every side, by our fair
      const cal = {}; for (const r of rs) r.s.forEach((s, i) => { if (!(s.f > 0)) return; const b = Math.min(9, Math.floor(s.f * 10)); const c = cal[b] = cal[b] || { n: 0, f: 0, won: 0 }; c.n++; c.f += s.f; c.won += r.y[i]; });
      o.cal = Object.fromEntries(Object.entries(cal).map(([b, c]) => [`${b * 10}-${b * 10 + 10}%`, { n: c.n, avgFair: Math.round(c.f / c.n * 1000) / 10, won: Math.round(c.won / c.n * 1000) / 10 }]));
      // flat 1-unit bets at Real's price wherever our fair beat it
      for (const [lbl, min] of [['ev0', 0], ['ev5', 0.05], ['ev10', 0.10]]) { let n = 0, pl = 0, w = 0, evs = 0;
        for (const r of rs) r.s.forEach((s, i) => { if (!(s.p > 0 && s.f > 0)) return; const ev0 = s.f / s.p - 1; if (ev0 <= min) return; n++; evs += ev0; if (r.y[i]) { w++; pl += 1 / s.p - 1; } else pl -= 1; });
        o[lbl] = { bets: n, won: w, roi: n ? Math.round(pl / n * 1000) / 10 : null, expected: n ? Math.round(evs / n * 1000) / 10 : null }; }
      return o; };
    out.games = rows.length; out.all = agg(rows);
    for (const sp of [...new Set(rows.map(r => r.sp))]) out.bySport[sp] = agg(rows.filter(r => r.sp === sp));
    out.first = Math.min(...[...G.values()].map(g => g.at)) || null;
  } catch (e) { out.err = String(e.message || e).slice(0, 160); }
  await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 30 * 86400 });
}
async function predTeamTrack(env, ev, H, now) {
  let S = {}, T = {}; try { S = JSON.parse((await env.RATEBOARD_KV.get('pred_seen_v1')) || '{}') || {}; T = JSON.parse((await env.RATEBOARD_KV.get('pred_teamhist_v1')) || '{}') || {}; } catch (e) {}
  const tk = (sp, n) => `${sp}|${String(n || '').toLowerCase().trim()}`, draw = n => /^(draw|tie|x)$/i.test(String(n || '').trim());
  for (const g of (ev.games || [])) { if (!g.start || g.kind) continue; const o = S[g.id] || {};
    // Each book's price on its own while the game hasn't started (2026-11-27: to score one book against the blend).
    const bk = !g.live && !g.locked ? Object.fromEntries((g.sources || []).flatMap(x => x.bk || []).filter(b => b.t && Array.isArray(b.p)).map(b => [b.t, b.p.map(v => Math.round(v * 1e4) / 1e4)])) : null;
    S[g.id] = { sp: g.sport, n: g.sides.map(x => x.name || x.label), st: g.start, rec: o.rec || 0, bk: bk && Object.keys(bk).length && now < Date.parse(g.start) ? bk : o.bk }; }
  // Started games: their last pregame minute, once.
  for (const [id, o] of Object.entries(S)) { const st = Date.parse(o.st || 0); if (o.rec || !st || now < st) continue; o.rec = 1;
    const h = (H[id] || []).filter(x => x[0] < st && st - x[0] < 30 * 60000); const last = h[h.length - 1]; if (!last) continue;
    (o.n || []).forEach((nm, i) => { if (draw(nm)) return; const p = last[2] && last[2][i], f = last[1] && last[1][i]; if (!(p > 0 && f > 0)) return;
      const bki = o.bk ? Object.fromEntries(Object.entries(o.bk).map(([t0, pv]) => [t0, pv[i]]).filter(([, v]) => v > 0)) : null;
      const k = tk(o.sp, nm); T[k] = [...(T[k] || []).filter(x => x.id !== Number(id)), { id: Number(id), at: st, p, f, ...(bki ? { bk: bki } : {}) }].slice(-TEAM_KEEP); }); }
  for (const id of Object.keys(S)) if (now - Date.parse(S[id].st || 0) > 7 * 86400000) delete S[id];
  // What the page and the alerts read.
  const X = {};
  for (const g of (ev.games || [])) { const h = (H[g.id] || []).filter(x => now - x[0] < A3_MS); const e = {};
    if (h.length >= 30) e.a3 = g.sides.map((_, i) => { const r = h.filter(x => x[1][i] > 0 && x[2] && x[2][i] > 0); if (r.length < 30) return null;
      return [Math.round(r.reduce((t, x) => t + x[2][i], 0) / r.length * 1e4) / 1e4, Math.round(r.reduce((t, x) => t + x[1][i], 0) / r.length * 1e4) / 1e4, Math.round((now - r[0][0]) / 60000)]; });
    e.th = g.sides.map(x => { const l = (T[tk(g.sport, x.name || x.label)] || []).filter(y => y.id !== g.id).slice(-10); if (l.length < 3) return null;
      return [Math.round(l.reduce((t, y) => t + (y.f - y.p), 0) / l.length * 1000) / 10, l.length]; });
    if (e.a3 || e.th.some(Boolean)) X[g.id] = e; }
  await env.RATEBOARD_KV.put('pred_seen_v1', JSON.stringify(S), { expirationTtl: 8 * 86400 });
  await env.RATEBOARD_KV.put('pred_teamhist_v1', JSON.stringify(T));
  await env.RATEBOARD_KV.put('pred_gamextra_v1', JSON.stringify(X), { expirationTtl: 3600 });
}
const fairAt = (H, mid, si, t) => { const h = H[mid]; if (!h || !h.length || !Number.isFinite(t)) return null; let best = null; for (const x of h) { if (x[0] <= t + 30000) best = x; else break; }
  if (!best) best = h[0]; return Math.abs(best[0] - t) < 20 * 60000 ? { fair: best[1][si], price: best[2] ? best[2][si] : null, at: best[0] } : null; };
export const predPortTok = (env, who) => who === 'dennis' ? env.RS_AUTH_TOKEN : ((env.RS_USER_TOKENS || {})[String(who || '').toLowerCase().replace(/[^a-z0-9]/g, '_')] || null);
export async function predPortSync(env, who = 'dennis') {
  await loadSlipFit(env);
  const tok = predPortTok(env, who); if (!tok) return;
  const sfx = who === 'dennis' ? '' : '_' + who, K = 'pred_port_v1' + sfx, LK = 'pred_port_lock' + sfx; const lk = Number(await env.RATEBOARD_KV.get(LK)) || 0; if (Date.now() - lk < 15000) return; await env.RATEBOARD_KV.put(LK, String(Date.now()));
  let prev = {}; try { prev = JSON.parse((await env.RATEBOARD_KV.get(K)) || '{}') || {}; } catch (e) {}
  const num = v => { const n = Number(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? n : 0; };
  let d = null; try { const r = await fetch('https://web.realapp.com/predictions/openpositions', { headers: rsHeaders(tok) }); if (!r.ok) throw new Error('Real ' + r.status); d = await r.json(); }
  catch (e) { prev.err = String(e.message || e).slice(0, 80); await env.RATEBOARD_KV.put(K, JSON.stringify(prev)); return; }
  let ev = {}, FH = {}, bets = [], SL = {};
  try { SL = JSON.parse((await env.RATEBOARD_KV.get('pred_slip_v1')) || '{}') || {}; } catch (e) {}
  try { ev = JSON.parse((await env.RATEBOARD_KV.get('pred_ev_v1')) || '{}') || {}; FH = JSON.parse((await env.RATEBOARD_KV.get('pred_fairhist_v1')) || '{}') || {}; bets = JSON.parse((await env.RATEBOARD_KV.get('pred_bets_v1_' + who)) || '[]') || []; } catch (e) {}
  const tcache = prev.tcache || {}, pos = [];
  for (const p of (d.positions || [])) {
    const det = Object.fromEntries((p.details || []).map(x => [String(x.label || '').toLowerCase(), num(x.display)]));
    const cost = det.cost || 0, pays = det.pays || 0, k = p.marketId + ':' + p.outcomeId, nTr = num(p.rightFooterText);
    const g = (ev.games || []).find(x => x.id === p.marketId), si = g ? g.sides.findIndex(x => x.oid === p.outcomeId || x.label === p.outcomeLabel) : -1;
    let fair = null; if (g && si >= 0) { const dd = pbDerive(g); if (dd.n >= 2) fair = dd.fair(si); }
    /* Each trade (Dennis, 2026-11-17: Real's position page lists them): when, rax, price you got (rax / shares),
       and the fair % at that minute from the site's fair history, so EV is per trade. Re-read only when the
       position changed. Trades from before the fair history started use the fair % from the bet you logged. */
    let tr = tcache[k];
    if (p.sharedPositionId && (!tr || tr.cost !== cost || tr.n !== nTr)) {
      try { const r = await fetch('https://web.realapp.com/predictions/position/' + encodeURIComponent(p.sharedPositionId), { headers: rsHeaders(tok) });
        if (r.ok) { const j = await r.json(); tr = { cost, n: nTr, items: (j.items || []).map(x => ({ type: String(x.type || ''), amt: num(x.amount), shares: num(x.shares), at: Date.parse(x.transactedAt || x.createdAt || '') || null })) }; tcache[k] = tr; } } catch (e) {}
      await new Promise(r => setTimeout(r, 400)); }
    const logged = bets.find(b => b.gid === p.marketId && b.side === si && !b.res);
    /* Price of each trade (2026-11-17: Real's "shares" on a trade row isn't in a unit we can use - it gave
       prices over 100%). Instead: Real's own price for that side at that minute (from the 10-second reads the
       site keeps) plus half of the trade's measured slippage, then all buys scaled together so they pay out
       exactly what Real says the position pays. */
    const SLs = (SL[p.marketId] || {}).s || [], rate = (PB_SLIP[p.sport] ?? PB_DEF) * SLIP_SAFE;
    const realAt = t => { if (!SLs.length || !t) return null; let b = null; for (const x of SLs) { if (x[0] <= t + 15000) b = x; else break; } b = b || SLs[0]; if (Math.abs(b[0] - t) > 30 * 60000) return null; return si === 0 ? b[2] : si === 1 && g && g.sides.length === 2 ? 1 - b[2] : null; };
    const raw = ((tr && tr.items) || []).map(x => { const r0 = realAt(x.at); return r0 ? Math.min(0.99, r0 + rate * x.amt / 1000 / 200) : null; });
    const buysAll = ((tr && tr.items) || []).every(x => !/sell|cash/i.test(x.type)), est = raw.every(v => v) && buysAll && pays > 0;
    const scale = est ? ((tr.items.reduce((t, x, i) => t + x.amt / raw[i], 0)) / pays) : 1;
    const trades = ((tr && tr.items) || []).map((x, i) => { const buy = !/sell|cash/i.test(x.type), price = est ? Math.min(0.99, raw[i] * scale) : (buysAll && tr.items.length === 1 && pays > 0 ? cost / pays : null);
      const fa = si >= 0 && x.at ? fairAt(FH, p.marketId, si, x.at) : null, f = fa && fa.fair > 0 ? fa.fair : (logged && logged.fair > 0 ? logged.fair : null);
      return { ...x, buy, est: !!est && tr.items.length > 1, price: price ? Math.round(price * 1e4) / 1e4 : null, fair: f != null ? Math.round(f * 1e4) / 1e4 : null, fairSrc: fa ? 'history' : f != null ? 'logged' : null, ev: f != null && price ? Math.round((f / price - 1) * 1e4) / 1e4 : null }; })
      .sort((a, b) => (a.at || 0) - (b.at || 0));
    const bt = trades.filter(x => x.buy && x.ev != null), bAmt = bt.reduce((t, x) => t + x.amt, 0);
    pos.push({ k, marketId: p.marketId, outcomeId: p.outcomeId, gameId: p.gameId, sport: p.sport, team: p.outcomeLabel, game: (p.marketDisplay || {}).display || p.headerLabel || '', si,
      cost, pays, value: num(p.sharesValue), price: num(p.currentPriceDisplay) / 100, nTrades: nTr, settled: !!p.isSettled, lastTrade: p.latestLedgerTimestamp || null,
      link: p.sharedPositionId && /^\d+$/.test(String(p.sharedPositionId)) ? 'https://www.realapp.com/' + routeId([34, 0, 0, Number(p.sharedPositionId)]) : null,
      trades, evIn: bAmt > 0 ? bt.reduce((t, x) => t + x.ev * x.amt, 0) / bAmt : null, fairNow: fair });
  }
  for (const k of Object.keys(tcache)) if (!pos.some(p => p.k === k)) delete tcache[k];
  const out = { at: Date.now(), pos, tcache, perf: prev.perf || null };
  if (!prev.perfAt || Date.now() - prev.perfAt > 10 * 60000) {
    out.perf = {}; for (const tf of ['1d', '1w']) { try { const r = await fetch('https://web.realapp.com/predictions/portfolioperformance?timeframe=' + tf, { headers: rsHeaders(tok) }); const j = await r.json(); out.perf[tf] = j.summary || null; } catch (e) {} }
    out.perfAt = Date.now(); } else out.perfAt = prev.perfAt;
  await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 7 * 86400 });
}
async function predPortProbe2(env) {
  const K = 'diag_predport_v2'; try { if (await env.RATEBOARD_KV.get(K)) return; } catch (e) { return; }
  await env.RATEBOARD_KV.put(K, JSON.stringify({ running: 1 }), { expirationTtl: 600 });
  const mask = v => String(v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : v).replace(/\d/g, '9').slice(0, 160);
  let out = { at: Date.now() };
  try { const r = await fetch('https://web.realapp.com/predictions/openpositions', { headers: rsHeaders(env.RS_AUTH_TOKEN) }); const d = await r.json();
    const p0 = (d.positions || []).slice(0, 2);
    out.eg = p0.map(p => ({ marketType: p.marketType, sharesValueDisplay: mask(p.sharesValueDisplay), currentPriceDisplay: mask(p.currentPriceDisplay), details: (p.details || []).map(x => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, /label|title|name/i.test(k) && typeof v === 'string' ? v : mask(v)]))),
      left: mask(p.leftFooterText), right: mask(p.rightFooterText), header: typeof p.headerLabel, outcomeLabel: typeof p.outcomeLabel, path: mask(p.marketDisplay && p.marketDisplay.path) }));
  } catch (e) { out.err = String(e.message || e).slice(0, 100); }
  await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 7 * 86400 });
}
async function predPortProbe(env) {
  const K = 'diag_predport_v1'; try { if (await env.RATEBOARD_KV.get(K)) return; } catch (e) { return; }
  await env.RATEBOARD_KV.put(K, JSON.stringify({ running: 1 }), { expirationTtl: 600 });
  const shape = (v, d = 0) => d > 3 ? typeof v : Array.isArray(v) ? [v.length, v.length ? shape(v[0], d + 1) : null] : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).slice(0, 40).map(([k, x]) => [k, /user|name|handle/i.test(k) && typeof x === 'string' ? (x.toLowerCase() === 'dennis' ? 'IS_DENNIS' : 'str') : shape(x, d + 1)])) : typeof v === 'number' ? 'num' : typeof v;
  const out = { at: Date.now(), acc: {} };
  for (const [nm, tok] of [['account1', env.RS_AUTH_TOKEN], ['account2', env.RS_MARKET_TOKEN]]) { if (!tok) continue; const o = out.acc[nm] = {};
    for (const u of ['predictions/openpositions', 'predictions/portfolioperformance?timeframe=1w', 'predictions/portfolio', 'users/me', 'user']) {
      try { const r = await fetch('https://web.realapp.com/' + u, { headers: rsHeaders(tok) }); const t = await r.text(); let d = null; try { d = JSON.parse(t); } catch (e) {}
        o[u] = { st: r.status, len: t.length, dennis: /"(user)?name"\s*:\s*"dennis"/i.test(t), shape: d ? shape(d) : t.slice(0, 60).replace(/[a-z0-9_.]{3,}@/gi, '') }; } catch (e) { o[u] = { err: String(e.message || e).slice(0, 80) }; }
      await new Promise(r => setTimeout(r, 1500)); } }
  await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 7 * 86400 });
}
/* Fantasy optimizer (2026-11-18, Dennis only): NBA player props from The Odds API - the sharp books for the
   fair line, Underdog and Kalshi (where he plays) for the lines to beat. The 10 books below cost the same as one
   region, so a game costs about one credit per market it returns. Budget cap: 30k credits a day. */
export const DFS_BOOKS = ['pinnacle', 'fanduel', 'draftkings', 'betmgm', 'williamhill_us', 'betonlineag', 'lowvig', 'novig', 'underdog', 'kalshi'];
const DFS_MARKETS = ['player_points', 'player_rebounds', 'player_assists', 'player_threes', 'player_points_rebounds_assists', 'player_points_rebounds', 'player_points_assists', 'player_rebounds_assists', 'player_blocks', 'player_steals', 'player_blocks_steals', 'player_turnovers'];
const DFS_MARKETS_NFL = ['player_pass_yds', 'player_pass_tds', 'player_pass_completions', 'player_pass_attempts', 'player_pass_interceptions', 'player_rush_yds', 'player_rush_attempts', 'player_receptions', 'player_reception_yds', 'player_rush_reception_yds', 'player_kicking_points'];
// Sports pulled (NFL added 2026-11-26, Dennis: "add NFL"). Each game: about one credit per stat it returns.
const DFS_SPORTS = [['basketball_nba', 'NBA', DFS_MARKETS], ['americanfootball_nfl', 'NFL', DFS_MARKETS_NFL]];
const DFS_DAY_BUDGET = 30000;
// Kalshi NBA prop series -> our stat keys (series that don't exist just come back empty).
const KALSHI_NBA = { KXNBAPTS: 'player_points', KXNBAREB: 'player_rebounds', KXNBAAST: 'player_assists', KXNBA3PT: 'player_threes', KXNBA3PM: 'player_threes',
  KXNBAPRA: 'player_points_rebounds_assists', KXNBABLK: 'player_blocks', KXNBASTL: 'player_steals' };
// Kalshi NFL prop series (2026-11-26) - same shape: "Name: 200+ passing yards", strike 199.5.
const KALSHI_NFL = { KXNFLPASSYDS: 'player_pass_yds', KXNFLPASSTDS: 'player_pass_tds', KXNFLPASSCOMP: 'player_pass_completions', KXNFLPASSATT: 'player_pass_attempts',
  KXNFLPASSINT: 'player_pass_interceptions', KXNFLRSHYDS: 'player_rush_yds', KXNFLRSHATT: 'player_rush_attempts', KXNFLREC: 'player_receptions',
  KXNFLRECYDS: 'player_reception_yds', KXNFLRRYDS: 'player_rush_reception_yds' };
/* Pulls only when Dennis taps Pull on the page (2026-11-18: "only pull when I click the pull button"). One pull =
   every NBA game still to start, about one credit per stat returned per game. */
export async function dfsPull(env) {
  if (!env.ODDS_API_KEY) return { error: 'No odds key on the server.' };
  const K = 'dfs_props_v1'; let o = {}; try { o = JSON.parse((await env.RATEBOARD_KV.get(K)) || '{}') || {}; } catch (e) {}
  if (o.lock && Date.now() - o.lock < 60000) return { error: 'A pull is already running.' };
  o.lock = Date.now(); await env.RATEBOARD_KV.put(K, JSON.stringify(o));
  const key = env.ODDS_API_KEY, api = (path, q = '') => fetch(`https://api.the-odds-api.com/v4/${path}?apiKey=${encodeURIComponent(key)}${q}`);
  const day = ET_DAY_FMT.format(new Date()); o.used = o.used || {}; o.used[day] = o.used[day] || 0; for (const d of Object.keys(o.used).sort().slice(0, -10)) delete o.used[d];
  o.errs = []; o.ev = o.ev || {}; let cost = 0;
  try {
    o.events = [];
    for (const [sk, lg, mks] of DFS_SPORTS) { const r = await api(`sports/${sk}/events`); const l = await r.json();   // free
      if (Array.isArray(l)) o.events.push(...l.map(e => ({ id: e.id, home: e.home_team, away: e.away_team, start: e.commence_time, sk, lg })).filter(e => Date.parse(e.start) > Date.now() && Date.parse(e.start) < Date.now() + 30 * 3600000));
      else o.errs.push(`${lg} events ${r.status}`); }
    for (const id of Object.keys(o.ev)) if (!(o.events || []).some(e => e.id === id)) delete o.ev[id];
    for (const e of (o.events || [])) {
      if (o.used[day] >= DFS_DAY_BUDGET) { o.errs.push('Daily credit budget reached'); break; }
      const mks = (DFS_SPORTS.find(x => x[0] === e.sk) || DFS_SPORTS[0])[2];
      try { const r = await api(`sports/${e.sk || 'basketball_nba'}/events/${e.id}/odds`, `&bookmakers=${DFS_BOOKS.join(',')}&markets=${mks.join(',')}&oddsFormat=decimal&includeLinks=true`);
        const c = Number(r.headers.get('x-requests-last')) || 0; o.used[day] += c; cost += c; o.credits = Number(r.headers.get('x-requests-remaining')) || o.credits;
        if (!r.ok) { o.errs.push(`${e.away} @ ${e.home}: ${r.status}`); continue; }
        const d = await r.json(), P = {};
        for (const bk of (d.bookmakers || [])) for (const mk of (bk.markets || [])) for (const oc of (mk.outcomes || [])) {
          const pl = oc.description, side = /^(over|yes)/i.test(oc.name) ? 'o' : /^(under|no)/i.test(oc.name) ? 'u' : null; if (!pl || !side || !(oc.price > 1)) continue;
          const m = (P[mk.key] = P[mk.key] || {}), x = (m[pl] = m[pl] || {}), b = (x[bk.key] = x[bk.key] || {});
          if (b.L != null && oc.point != null && b.L !== oc.point) { (b.alt = b.alt || []).push([oc.point, side, oc.price]); continue; }
          b.L = oc.point ?? b.L; b[side] = oc.price; b.t = Date.parse(mk.last_update || bk.last_update || 0) || null; if (oc.link || mk.link || bk.link) b.link = oc.link || mk.link || bk.link; }
        o.ev[e.id] = { at: Date.now(), cost: c, props: P };
      } catch (err) { o.errs.push(String(err.message || err).slice(0, 80)); } }
  } catch (err) { o.errs.push(String(err.message || err).slice(0, 80)); }
  /* Kalshi's own player props (2026-11-18: The Odds API returns none for Kalshi). Kalshi's public market data is
     free and needs no account. Each strike ("15+ points") is its own line; yes = over, no = under, at the ask. */
  try {
    const norm = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/[^a-z]/g, '');
    const idx = {}; for (const [eid, v] of Object.entries(o.ev)) for (const [mk, pls] of Object.entries(v.props || {})) for (const pl of Object.keys(pls)) { idx[mk + '|' + norm(pl)] = [eid, pl]; delete pls[pl].kalshi_lines; }
    o.kalshi = {};
    const lgs = new Set((o.events || []).map(e => e.lg || 'NBA'));
    for (const [ser, mk] of Object.entries({ ...(lgs.has('NBA') ? KALSHI_NBA : {}), ...(lgs.has('NFL') ? KALSHI_NFL : {}) })) { let cur = '', n = 0, hit = 0;
      for (let pg = 0; pg < 6; pg++) {
        const r = await fetch(`https://api.elections.kalshi.com/trade-api/v2/markets?series_ticker=${ser}&status=open&limit=1000${cur ? '&cursor=' + encodeURIComponent(cur) : ''}`);
        if (!r.ok) { if (r.status !== 404) o.errs.push(`Kalshi ${ser} ${r.status}`); break; }
        const d = await r.json();
        for (const m of (d.markets || [])) { n++;
          const nm = String(m.title || '').split(':')[0].trim(), L = Number(m.floor_strike); if (!nm || !Number.isFinite(L) || m.strike_type !== 'greater') continue;
          const at = idx[mk + '|' + norm(nm)]; if (!at) continue; hit++;
          const yA = Number(m.yes_ask_dollars), nA = Number(m.no_ask_dollars), yB = Number(m.yes_bid_dollars), nB = Number(m.no_bid_dollars);
          (o.ev[at[0]].props[mk][at[1]].kalshi_lines = o.ev[at[0]].props[mk][at[1]].kalshi_lines || []).push({ L, yA, nA, yB, nB, tk: m.ticker }); }
        cur = d.cursor; if (!cur || !(d.markets || []).length) break; }
      o.kalshi[ser] = { markets: n, matched: hit }; }
  } catch (err) { o.errs.push('Kalshi ' + String(err.message || err).slice(0, 60)); }
  o.lastPull = { at: Date.now(), cost }; delete o.lock; await env.RATEBOARD_KV.put(K, JSON.stringify(o));
  return { ok: true, cost };
}
async function predTick(env) {
  try { const P = JSON.parse((await env.RATEBOARD_KV.get('pred_pause_v1')) || '{}') || {}; if (P.v === 3 && P.until && Date.now() < P.until) return; } catch (e) {}
  // This tick's loops run until the next one takes over (or 2.5 minutes, should it come late).
  await predLoad(env); const gen = ++PS.gen, t0 = Date.now(), on = () => PS.gen === gen && Date.now() - t0 < 150000;
  predChores(env); predTidy(env).catch(() => {});
  await Promise.all([predOddsLoop(env, on).catch(() => {}), predRealLoop(env, on).catch(() => {}), predFairHist(env).catch(() => {})]); }
/* Prices for the Predictions page, asked every few seconds while a game is live. The page sends the version it has: the
   same one gets a few hundred bytes with the prices' ages, a new one gets the games (kept ready per process, so many
   viewers cost one read). The same games signed-out visitors already get, with nothing about any account. */
const PRED_PAGE = { v: '', text: '' };
async function predLiveRes(env, request, url) {
  const out = (t, s = 200) => new Response(t, { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  if (!(await allow(url.origin, 'pub:predlive:' + clientIp(request), 240, 60))) return out('{"error":"Too many loads - wait a minute."}', 429);
  let m = null; try { m = JSON.parse((await env.RATEBOARD_KV.get('pred_live_v1')) || 'null'); } catch (e) {}
  if (!m) return out('{"none":true}'); const head = { ...m, now: Date.now() };
  if (url.searchParams.get('v') === m.v) return out(JSON.stringify({ same: true, ...head }));
  if (PRED_PAGE.v !== m.v) { let x = null; try { x = JSON.parse((await env.RATEBOARD_KV.get('pred_ev_v1')) || 'null'); } catch (e) {}
    if (!x) return out('{"none":true}'); PRED_PAGE.v = x.v || ''; PRED_PAGE.text = JSON.stringify(x.games || []); }
  return out(JSON.stringify({ ...head, v: PRED_PAGE.v }).slice(0, -1) + ',"games":' + PRED_PAGE.text + '}');
}
export const predLive = { PS, memberAlerts: predMemberAlerts, ownerAlerts: predBuildTick, publish: predPublish, crest: predCrest, tick: predTick, pace: predPace, budget: PRED_DAY_BUDGET };   // for server/tests/pred-live.mjs

/* One-off (2026-11-13): Real's own web app code, searched for how its
   Auctions "Bulk rating" view asks for listings. Only short snippets kept. */
async function bulkJsProbe(env) {
  const K = 'diag_bulkjs_1113';
  try { if (await env.RATEBOARD_KV.get(K)) return; await env.RATEBOARD_KV.put(K, JSON.stringify({ running: 1 }), { expirationTtl: 86400 }); } catch (e) { return; }
  const out = { at: Date.now(), pages: [], hits: [] };
  try {
    const seen = new Set(), queue = [];
    for (const u of ['https://www.realapp.com/', 'https://web.realapp.com/', 'https://realapp.com/']) {
      try { const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0' } }); const t = await r.text(); out.pages.push({ u, st: r.status, len: t.length });
        for (const m of t.matchAll(/(?:src|href)="([^"]+\.js[^"]*)"/g)) { const v = new URL(m[1], u).href; if (!seen.has(v)) { seen.add(v); queue.push(v); } } } catch (e) { out.pages.push({ u, err: String(e.message).slice(0, 80) }); }
    }
    let n = 0;
    while (queue.length && n < 60) { const u = queue.shift(); n++;
      try { const t = await (await fetch(u)).text(); out.pages.push({ u: u.slice(0, 120), len: t.length });
        for (const m of t.matchAll(/["'`\/]([a-zA-Z0-9_./-]*(?:[Mm]arketplace|[Aa]uction|[Bb]ulk)[a-zA-Z0-9_./-]*)/g)) { const i = m.index; const sn = t.slice(Math.max(0, i - 120), i + 160);
          if (out.hits.length < 120 && !out.hits.some(h => h.s === m[1])) out.hits.push({ s: m[1], ctx: sn.replace(/\s+/g, ' ') }); }
        for (const m of t.matchAll(/["'`]([^"'`]*\.js)["'`]/g)) { if (/chunk|static|assets|_next/.test(m[1])) { try { const v = new URL(m[1], u).href; if (!seen.has(v) && seen.size < 400) { seen.add(v); queue.push(v); } } catch (e) {} } }
      } catch (e) {}
    }
    out.done = 1;
  } catch (e) { out.err = String(e.message || e).slice(0, 150); }
  try { await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 86400 }); } catch (e) {}
}

async function rsGet(url, auth) {
  for (let attempt = 0; ; attempt++) {
    // 2026-11-29: one Real call that never answered froze the game-log walk for hours - none waits past 20s now.
    const res = await fetch(url, { headers: rsHeaders(auth), signal: AbortSignal.timeout(20000) });
    if (res.ok) return res.json();
    const body = await res.text().catch(() => '');
    if (res.status === 429 && attempt < RETRIES) {
      await sleep(1500 * (attempt + 1));
      continue;
    }
    throw new Error(`RS ${res.status}: ${body.slice(0, 200)}`);
  }
}

// The list rows come back under a few possible keys depending on the section,
// so take whichever array is actually there rather than assuming one shape.
function rowsOf(data) {
  for (const k of ['entities', 'items', 'results', 'players', 'data', 'listings']) {
    if (Array.isArray(data && data[k])) return data[k];
  }
  return [];
}

// Owner counts for the players the shop leaderboard never lists. That list is
// ordered by ownership and stops well short of the full field, so anyone held
// by a handful of people is absent from it and renders blank rather than as
// the small number they actually are. The player endpoint answers per season -
// players/{id}/sport/{sport}?season=2024 gives that season's card - so the
// leftovers are filled in one at a time from there.
// Whether the per-player owner backfill still has anyone left for this season.
async function ownerTopOutstanding(env, sport, season){
  try {
    const o = JSON.parse((await env.RATEBOARD_KV.get(`ownertop_${sport}_${season}`)) || 'null');
    if (!o || !o.doneDay) return true;
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    return o.doneDay < weekAgo;
  } catch (e) { return true; }
}

async function ownerTopSlice(env, sport, season, auth, statusOnly) {
  {
    const which = statusOnly ? 'status' : '1';
    const db = env.RATEBOARD_DB;
    const KEY = `ownertop_${sport}_${season}`;
    const today = new Date().toISOString().slice(0, 10);

    // Walks by player id rather than by "who is still missing". Plenty of
    // players have no card for a given season at all - the endpoint answers
    // for a different year and the answer is thrown away - and those would
    // otherwise come back as missing on every single pass, so the walk would
    // never get past them.
    let chunk = OWNERTOP_CHUNK;
    try {
      const pace = JSON.parse((await env.RATEBOARD_KV.get('queue_pace_v1')) || '{}') || {};
      if (pace.holdUntil && pace.holdUntil > Date.now()) chunk = OWNERTOP_REST_CHUNK;
    } catch (e) {}

    const MISSING = `SELECT g.playerId AS id, MAX(g.player) AS player
                       FROM gamelog g
                      WHERE g.sport = ? AND g.season = ? AND g.playerId > ?
                        AND NOT EXISTS (SELECT 1 FROM owners o
                                         WHERE o.sport = g.sport AND o.season = g.season
                                           AND o.playerId = g.playerId)
                      GROUP BY g.playerId
                      ORDER BY g.playerId LIMIT ?`;

    const readTop = async () => {
      try {
        const o = JSON.parse((await env.RATEBOARD_KV.get(KEY)) || 'null');
        return { doneDay: (o && o.doneDay) || '', filled: (o && o.filled) || 0,
                 afterId: (o && o.afterId) || 0 };
      } catch (e) { return { doneDay: '', filled: 0, afterId: 0 }; }
    };

    if (which === 'status') {
      const st = await readTop();
      let missing = null, left = null;
      try {
        const r = await db.prepare(
          `SELECT COUNT(*) AS n FROM (${MISSING.replace('LIMIT ?', 'LIMIT 100000')})`)
          .bind(sport, Number(season), 0).first();
        missing = r ? r.n : null;
        const l = await db.prepare(
          `SELECT COUNT(*) AS n FROM (${MISSING.replace('LIMIT ?', 'LIMIT 100000')})`)
          .bind(sport, Number(season), st.afterId).first();
        left = l ? l.n : null;
      } catch (e) {}
      return json({ missing, stillToTry: left, filledSoFar: st.filled,
                    afterId: st.afterId, lastFinished: st.doneDay || null });
    }


    const { readable, writable } = new TransformStream();
    const w = writable.getWriter();
    const enc = new TextEncoder();
    const send = t => w.write(enc.encode(t));

    (async () => {
      try {
        await db.prepare(OWNERS_DDL).run();
        const st = await readTop();

        const res = await db.prepare(MISSING)
          .bind(sport, Number(season), st.afterId, chunk + 1).all();
        const rows = (res && res.results) || [];
        if (!rows.length) {
          st.doneDay = today;
          st.afterId = 0;
          await env.RATEBOARD_KV.put(KEY, JSON.stringify(st));
          await send(`every player already has an owner count.\n`);
          await send(`##STATE ${st.filled} ${st.filled} 0\n`);
          await w.close();
          return;
        }

        const batch = rows.slice(0, chunk);
        await send(`filling owner counts one player at a time for ${sport} ${season}` +
                   ` (${rows.length > chunk ? 'more than ' : ''}${batch.length} left,` +
                   ` from player ${batch[0].id})...\n`);

        const sql = `INSERT OR REPLACE INTO owners (sport, season, playerId, day, owners, player)
                     VALUES (?, ?, ?, ?, ?, ?)`;
        const stmts = [];
        let asked = 0;
        for (const r of batch) {
          if (asked) await sleep(GAP_MS);
          asked++;
          let count = null, name = r.player || null;
          try {
            const d = await rsGet(
              `https://web.realapp.com/players/${r.id}/sport/${sport}?season=${season}`, auth);
            const pl = d && d.player;
            // Only trust the number when the card really is this season's -
            // without a season the endpoint answers with the current one, and
            // storing that against 2024 would be worse than leaving it blank.
            const info = d && d.userPassInfo;
            const ok = !info || info.season == null || Number(info.season) === Number(season);
            // A null count on the right season's card means nobody owns one,
            // which is a real answer worth storing - a blank would just send
            // the same player back round on every future pass.
            if (pl && ok) count = pl.passCount == null ? 0 : (Number(pl.passCount) || 0);
            if (pl && (pl.firstName || pl.lastName)) {
              name = `${pl.firstName || ''} ${pl.lastName || ''}`.trim() || name;
            }
          } catch (e) {}
          if (count == null) continue;
          stmts.push(db.prepare(sql).bind(
            sport, Number(season), Number(r.id), today, count, name));
        }

        for (let j = 0; j < stmts.length; j += 40) {
          const slice = stmts.slice(j, j + 40);
          if (slice.length) await db.batch(slice);
        }
        st.filled += stmts.length;
        st.afterId = Number(batch[batch.length - 1].id) || st.afterId;

        const finished = rows.length <= chunk;
        if (finished) { st.doneDay = today; st.afterId = 0; }
        await env.RATEBOARD_KV.put(KEY, JSON.stringify(st));
        await send(finished
          ? `\nfilled ${stmts.length} of ${batch.length} - that is the last of them.\n`
          : `\nfilled ${stmts.length} of ${batch.length} - continuing on the next pass.\n`);
        await send(`##STATE ${st.filled} ${st.filled} ${finished ? 0 : 1}\n`);
      } catch (e) {
        await send(`\nstopped: ${String((e && e.message) || e).replace(/\n/g, ' ')}\n`);
      }
      await w.close();
    })();

    return new Response(readable, {
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }
    });
  }
}


/* ---- the marketplace pull ------------------------------------------------
   Every listing up on Real's card marketplace. Real pages it ten at a time,
   ordered by when each listing ends, with beforeEndsAt as the cursor - it
   moves forward from now, despite the name. Each sport-season is its own
   cursor, and several run side by side in the first part of each collector
   tick, about as many calls a tick as the play collector already makes.
   ------------------------------------------------------------------------- */
const MARKET_DDL = `CREATE TABLE IF NOT EXISTS market_v2 (
  id TEXT PRIMARY KEY, sport TEXT, season INTEGER, playerId INTEGER, entityType TEXT,
  entityId INTEGER, label TEXT, rarity INTEGER, prestige INTEGER, value REAL, mint INTEGER,
  listingType TEXT, status TEXT, minBid REAL, buyNow REAL, curBid REAL, bids INTEGER,
  seller TEXT, cardId TEXT, createdAt TEXT, endsAt TEXT, seenAt INTEGER)`;
const MARKET_KEY = 'market_pull_v8';   // v8 2026-11-19: fresh state for the CBB-only restart
/* Whose card a listing is. UFC cards are filed as plays: entityId is the
   fight moment and playerId is empty, and the fighter is the card's teamId
   (Jon Jones is team 549, which is also what his Real link carries). So UFC
   groups by teamId; every other sport by its player. */
const MKEY = `(CASE WHEN sport='ufc' THEN teamId ELSE COALESCE(playerId, entityId) END)`;
// The teamId column, added once per worker.
let marketTeamCol = false;
async function marketTeamReady(db) {
  if (marketTeamCol) return;
  try { await alterOnce(db, 'ALTER TABLE market_v2 ADD COLUMN teamId INTEGER'); } catch (e) {}
  marketTeamCol = true;
}
const MARKET_SEASONS = [2027, 2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015, 2014];
const MARKET_SPORTS = ['nfl', 'ncaaf', 'mlb', 'nba', 'ncaam', 'nhl', 'soccer', 'wnba', 'ufc', 'golf'];
/* One at a time. Eight side by side drew "We are experiencing high volume"
   from Real, and this runs on the board owner's account, so it backs right
   off: one lane, a pause between pages, and ten quiet minutes whenever Real
   says it is busy. */
/* On, now on its own key. RS_MARKET_TOKEN is a separate Real account kept
   just for this, so throttling or a ban lands there and never on the key the
   rest of the board runs on. Without that secret the pull does nothing - it
   never falls back to the main key. */
const MARKET_ON = false;   // off 2026-11-19 8pm AK (Dennis: "Stop CBB market pull"); was on for CBB only earlier that day
// was: const MARKET_ON = false;          // off 2026-11-13: account 2 is for bulk-rating auctions only now (Dennis)           // back on 2026-11-02 after Cloudflare replied; held to the daily job budget (lib/dbwatch.js)
/* Manual only (Dennis, 2026-11-02): nothing is pulled on its own. A season
   runs only when it's queued (the queue button on /market, market=front) and
   a single player only through "Pull this player now" (market=pullplayer).
   Set false to go back to the automatic rounds. */
const MARKET_MANUAL = false;   // 2026-11-19: CBB sweeps on its own, resting MARKET_REST_MS between sweeps
const MRECENT_KEY = 'mrecent_v1';
// Members (besides admins) who can queue market seasons and pull single players.
const MARKET_PULLERS = new Set(['quas23']);
/* Members Dennis has let queue seasons or pull players, sport by sport or one
   player at a time. Kept in KV:
   { "<member key>": { queue: ['ncaam'], pull: ['nfl'], players: [{ sport, id, name }] } }
   Anyone on MARKET_PULLERS can do everything. */
const MPULL_KEY = 'mpull_grants_v1';
async function pullGrants(env) {
  try { const o = JSON.parse((await env.RATEBOARD_KV.get(MPULL_KEY)) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
}
async function pullGrantFor(env, who) {
  const k = String(who || '').toLowerCase();
  if (!k) return null;
  if (MARKET_PULLERS.has(k)) return { all: true, queue: [], pull: [], players: [] };
  const g = (await pullGrants(env))[k];
  if (!g || !((g.queue || []).length || (g.pull || []).length || (g.players || []).length)) return null;
  return { all: false, queue: g.queue || [], pull: g.pull || [], players: g.players || [] };
}
function pullAllowed(g, mk, sport, pid) {
  if (!g) return false;
  if (g.all || mk === 'recents') return true;
  if (mk === 'front') return g.queue.includes(sport);
  if (mk === 'pullplayer') return g.pull.includes(sport) || g.players.some(p => p.sport === sport && Number(p.id) === Number(pid));
  return false;
}
/* Real answers "high volume" to two requests at once, even on the separate
   account, so there is one lane. Speed comes from shorter gaps between pages
   and more pages a tick instead. A sport-season is still cut into windows by
   end time, which keeps each cursor's walk short and resumable. If Real says
   it is busy anyway, everything stops for ten minutes. */
const MARKET_LANES = 1;
const MARKET_WINDOW_HOURS = 12;
const MARKET_WINDOWS = 7;           // 12h x 7 = past the 3 days a listing can run
const MARKET_PAGES_PER_LANE = 90;   // 2026-11-19: Real caps a page at 10 listings, so CBB needs ~6,500 pages a sweep; the 55 s tick is the real limit now   // slowed 2026-11-02 (was 40)
/* The gap between pages. No gap at all drew "high volume" from Real, so it
   starts at 150ms (what ran for hours without one) and doubles, up to 2s,
   each time Real says it is busy; every season finished without that eases
   it back down a little. */
const MARKET_PAUSE_MS = 200;   // 2026-11-19 (was 600); Real saying busy still doubles it, up to MARKET_PAUSE_MAX   // slowed 2026-11-02 (was 150)
const MARKET_PAUSE_MAX = 2000;
let marketPause = MARKET_PAUSE_MS;
const MARKET_COOLDOWN_MS = 10 * 60000;
const MARKET_TICK_MS = 55000;       // longest a slice runs in one collector call

/* Each sport-season is pulled whole and then replaces that season's last
   snapshot, so what /market shows for a season is exactly what was up when
   it was last pulled. The order seasons come round in is marketNext's. */
const MARKET_ONLY = ['ncaam:2027'];   // CBB 2026-27 only (2026-11-19)
const MARKET_REST_MS = 30 * 60000;   // a finished sweep waits 2 h before the next
const MSEAS_DDL = `CREATE TABLE IF NOT EXISTS market_seasons (job TEXT PRIMARY KEY,
  startedAt INTEGER, doneAt INTEGER, listings INTEGER, minutes REAL, front INTEGER)`;
/* Only seasons Real actually has, in Real's own numbering: NBA and CBB go by
   the year a season ends (2027 is 2026-27), NFL, CFB, NHL and FC by the year
   it starts (2026 is 2026-27), the rest by calendar year. Next season goes on
   this list once Real opens it. */
const MARKET_LIST = {
  nba: [2027, 2026, 2025, 2024, 2023],
  ncaam: [2027, 2026, 2025, 2024],
  nfl: [2026, 2025, 2024, 2023],
  ncaaf: [2026, 2025, 2024, 2023],
  nhl: [2026, 2025, 2024, 2023],
  mlb: [2026, 2025, 2024, 2023, 2022],
  wnba: [2026, 2025, 2024],
  soccer: [2026, 2025],
  golf: [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015, 2014],
  ufc: [2023]                       // one season for good - Real has kept UFC on 2023
};
// A season that came back empty is looked at again once a day rather than
// every refresh, so it costs a few seconds a day at most.
const MARKET_EMPTY_HOURS = 24;
function marketSeasons() {
  if (MARKET_ONLY.length) return MARKET_ONLY.slice();
  const out = [], depth = Math.max(...Object.values(MARKET_LIST).map(a => a.length));
  for (let i = 0; i < depth; i++)                  // every sport's current season first
    for (const [sp, list] of Object.entries(MARKET_LIST)) if (list[i]) out.push(`${sp}:${list[i]}`);
  return out;
}
/* What gets pulled, in rounds. Every season once first. After that, each
   round is every sport's current season, in this order, then the two older
   seasons whose snapshots are oldest - so the old seasons come round in turn,
   two a round. An older season that came back empty is only looked at again
   once a day. Anything put at the front of the queue jumps all of it. */
const MARKET_CURRENT = ['nba:2027', 'nfl:2026', 'soccer:2026', 'ncaaf:2026', 'ufc:2023',
                        'ncaam:2027', 'mlb:2026', 'wnba:2026', 'golf:2026', 'nhl:2026'];
const MARKET_OLD_PER_ROUND = 2;
async function marketNext(db, st) {
  const rows = (await db.prepare('SELECT job, doneAt, front, listings FROM market_seasons').all()).results || [];
  const valid = new Set(marketSeasons());
  const front = rows.filter(r => r.front && valid.has(r.job)).sort((a, b) => a.front - b.front)[0];
  if (front) { st.curManual = true; return front.job; }
  if (MARKET_MANUAL) return null;
  st.curManual = false;
  const m = new Map(rows.map(r => [r.job, r]));
  const first = marketSeasons().find(j => !(m.get(j) && m.get(j).doneAt));     // the first sweep
  if (first) return first;
  st.roundQ = (st.roundQ || []).filter(j => valid.has(j));
  if (!st.roundQ.length) {
    const cur = MARKET_CURRENT.filter(j => valid.has(j));
    const old = marketSeasons().filter(j => !cur.includes(j)).map(j => m.get(j));
    // Old seasons barely move, so each is pulled at most once a day; the
    // current seasons - what Pro members watch - go round every lap.
    const withCards = old.filter(r => r.listings && Date.now() - (r.doneAt || 0) > 24 * 3600000).sort((a, b) => a.doneAt - b.doneAt)
      .slice(0, MARKET_OLD_PER_ROUND).map(r => r.job);
    const emptyDue = old.filter(r => !r.listings && Date.now() - r.doneAt > MARKET_EMPTY_HOURS * 3600000).map(r => r.job);
    st.roundQ = [...cur, ...withCards, ...emptyDue];
    st.round = (st.round || 0) + 1;
    st.roundOld = withCards;
  }
  /* Rest between sweeps (2026-11-19): a season pulled less than MARKET_REST_MS ago waits. */
  const nx = st.roundQ[0], mr = nx && m.get(nx);
  if (mr && mr.doneAt && Date.now() - mr.doneAt < MARKET_REST_MS) return null;
  return st.roundQ.shift();
}

const numOr = v => { const n = Number(v); return v != null && v !== '' && Number.isFinite(n) ? n : null; };

async function marketLane(env, auth, job, lane, ins, deadline) {
  const [sp, se, wTxt] = job.split(':');
  const w = Number(wTxt || 0), lastWin = w === MARKET_WINDOWS - 1;
  const t0 = Date.parse(lane.start);
  const winStart = new Date(t0 + w * MARKET_WINDOW_HOURS * 3600000).toISOString();
  const winEnd = new Date(t0 + (w + 1) * MARKET_WINDOW_HOURS * 3600000).toISOString();
  let pages = 0, stored = 0;
  const writes = [];
  const live = () => Date.now() < (typeof deadline === 'object' ? deadline.at : deadline);
  const urlFor = (before, off, rarity) => `https://web.realapp.com/cardmarketplacelistings`
      + `?beforeEndsAt=${encodeURIComponent(before)}&cohort=all&listingType=card`
      + `&offset=${off || 0}&limit=100&prestige=all&rarity=${rarity || 'all'}&season=${se}&sport=${sp}`;
  const fetchPage = async u => {
    try { const d = await rsGet(u, auth); pages++; lane.err = null; return d; }
    catch (e) {
      lane.err = String((e && e.message) || e).slice(0, 160);
      if (/high volume|429/i.test(lane.err)) lane.busy = true;
      return null;
    }
  };
  // Saves listings, never more than one write waiting at a time - letting
  // them pile up is what overloaded the database and took sign-in with it.
  const save = async list => {
    const now = Date.now();
    const mine = list.filter(r => !r.endsAt || lastWin || r.endsAt < winEnd);
    /* Only what is new or has changed is written. Every listing seen is noted
       (seenIds), and at the end of the season's pass the ones not seen are
       the sold or pulled ones - so an unchanged listing costs a read, not a
       write. Rewriting every listing on every lap is what ran up the bill. */
    const job0 = `${sp}:${Number(se)}`;
    const seen = marketSeen.get(job0) || marketSeen.set(job0, new Set()).get(job0);
    for (const r of mine) seen.add(String(r.id));
    const have = new Map();
    const ids = mine.map(r => String(r.id));
    for (let k = 0; k < ids.length; k += 90) {
      const part = ids.slice(k, k + 90);
      try {
        const q = await env.RATEBOARD_DB.prepare(`SELECT id, status, minBid, buyNow, curBid, bids, endsAt, teamId, player FROM market_v2
          WHERE id IN (${part.map(() => '?').join(',')})`).bind(...part).all();
        for (const x of (q.results || [])) have.set(String(x.id), x);
      } catch (e) {}
    }
    const same = (a, b) => (a == null ? null : Number(a)) === (b == null ? null : Number(b));
    const changed = mine.filter(r => {
      const h = have.get(String(r.id));
      if (!h) return true;
      const c = r.card || {};
      return h.status !== (r.status || null) || !same(h.minBid, numOr(r.minBidPrice)) || !same(h.buyNow, numOr(r.buyNowPrice))
        || !same(h.curBid, numOr(r.currentBidAmount)) || !same(h.bids, numOr(r.numBids)) || h.endsAt !== (r.endsAt || null)
        || (h.teamId == null && numOr(r.teamId ?? c.teamId) != null) || (h.player == null && (c.primaryPlayer || c.team));
    });
    lane.unchanged = (lane.unchanged || 0) + (mine.length - changed.length);
    const stmts = changed.map(r => {
      const c = r.card || {};
      const pp = c.primaryPlayer || {};
      const full = pp.firstName && pp.lastName ? `${pp.firstName} ${pp.lastName}` : '';
      const tm = c.team || {};
      const who = String(full || pp.fullName || pp.displayName || pp.name
        || (sp === 'ufc' ? (tm.displayName || tm.name) : '') || '').slice(0, 80) || null;
      return ins.bind(String(r.id), sp, Number(se), numOr(r.playerId ?? c.playerId),
        r.entityType || c.entityType || null, numOr(r.entityId ?? c.entityId),
        String(c.entityLabel || c.viewLabel || '').slice(0, 80) || null,
        numOr(r.rarity ?? c.rarity), numOr(r.prestige ?? c.prestige), numOr(r.value ?? c.value),
        numOr(r.mintNumber ?? c.mintNumber), r.listingType || null, r.status || null,
        numOr(r.minBidPrice), numOr(r.buyNowPrice), numOr(r.currentBidAmount), numOr(r.numBids),
        r.userId != null ? String(r.userId) : null, r.cardId != null ? String(r.cardId) : null,
        r.createdAt || null, r.endsAt || null, now, who, numOr(r.teamId ?? c.teamId));
    });
    await Promise.all(writes.splice(0));
    // A failed save is tried once more after a pause (the database resets
    // itself when something else overloads it); it never counts against the
    // season the way a failure from Real does.
    for (let k = 0; k < stmts.length; k += 50) {
      const part = stmts.slice(k, k + 50);
      writes.push(env.RATEBOARD_DB.batch(part)
        .catch(async () => { await sleep(1500); return env.RATEBOARD_DB.batch(part); })
        .catch(e => { lane.storeErr = String(e.message || e).slice(0, 160); lane.storeFails = (lane.storeFails || 0) + 1; }));
    }
    stored += mine.length;
    lane.written = (lane.written || 0) + stmts.length;
  };
  /* More than a page of listings ending at the very same moment. Real's
     cursor can't page through those, and it ignores the offset there, so the
     same ten come back for ever (the loop that ran Golf 2026 to four times
     its size) - and stepping past the moment loses the rest (what then left
     Golf at a tenth). So the moment is asked for again one rarity at a
     time, which splits the pile into pages Real can hand over. If Real
     won't filter by rarity (the rows come back mixed) that is remembered
     and the moment is stepped past as before. */
  const splitTie = async at => {
    if (lane.noSplit) return;
    for (let r = 1; r <= 7 && live() && !lane.busy; r++) {
      const d = await fetchPage(urlFor(at, 0, r));
      if (!d) return;
      const rows = rowsOf(d);
      if (rows.some(x => numOr(x.rarity ?? (x.card || {}).rarity) !== r)) { lane.noSplit = true; return; }
      const tied = rows.filter(x => x.endsAt === at);
      await save(tied);
      if (tied.length >= 10) lane.lostTies = (lane.lostTies || 0) + 1;   // still more than a page in one rarity
      if (marketPause) await sleep(marketPause);
    }
    lane.splits = (lane.splits || 0) + 1;
  };
  while (pages < MARKET_PAGES_PER_LANE * 3 && live() && !lane.done) {
    const before = lane.before || winStart;
    const data = await fetchPage(urlFor(before, lane.off));
    if (!data) break;
    const rows = rowsOf(data);
    if (lane.total == null && data && data.listingCount != null) lane.total = Number(data.listingCount);
    if (!rows.length) { lane.done = true; lane.why = 'empty page'; break; }
    lane.pageSize = rows.length;
    // A short page doesn't end the window: Real sends them mid-market too.
    if (rows.length < 10) lane.short = (lane.short || 0) + 1;
    const seen = new Set(lane.lastIds || []);
    const fresh = rows.filter(r => !seen.has(String(r.id)));
    lane.lastIds = rows.map(r => String(r.id));
    if (!fresh.length) {
      // Nothing new: a whole page ending at one moment. Split it by rarity,
      // then carry on from just past it.
      const lastAt = rows[rows.length - 1].endsAt || before;
      if (!lane.triedOff) {      // first see whether the offset pages through it
        lane.off = (lastAt === before ? (lane.off || 0) : 0) + rows.length;
        lane.before = lastAt; lane.triedOff = true;
        if (marketPause) await sleep(marketPause);
        continue;
      }
      lane.triedOff = false;
      await splitTie(lastAt);
      if (lane.busy || (lane.err && !/^store/.test(lane.err))) break;
      const at = Date.parse(lastAt);
      lane.before = new Date((Number.isFinite(at) ? at : Date.parse(before)) + 1).toISOString();
      lane.off = 0; lane.skips = (lane.skips || 0) + 1;
      if (marketPause) await sleep(marketPause);
      continue;
    }
    lane.triedOff = false;
    await save(fresh);
    const last = rows[rows.length - 1].endsAt;
    if (!last || last === before) lane.off = (lane.off || 0) + rows.length;
    else { lane.before = last; lane.off = 0; }
    if (!lastWin && rows.some(r => r.endsAt && r.endsAt >= winEnd)) { lane.done = true; lane.why = 'reached next window'; break; }
    // The last window runs to the end of the market; anything ending more
    // than three days after the pull began was listed after it began.
    if (lastWin && last && Date.parse(last) > t0 + 73 * 3600000) { lane.done = true; lane.why = 'past three days'; break; }
    if (marketPause) await sleep(marketPause);
  }
  await Promise.all(writes);
  lane.rows = (lane.rows || 0) + stored;
  lane.pages = (lane.pages || 0) + pages;
  return stored;
}

/* Only one slice talks to Real at a time, whichever tick it rides on. The
   lease is a single D1 row, and taking it is one atomic statement, so two
   overlapping calls can never both hold it. */
const LOCK_DDL = 'CREATE TABLE IF NOT EXISTS market_lock (name TEXT PRIMARY KEY, until INTEGER, owner TEXT)';
async function marketLease(env, ms) {
  const db = env.RATEBOARD_DB, me = crypto.randomUUID(), now = Date.now();
  try {
    await db.prepare(LOCK_DDL).run();
    const r = await db.prepare(
      `INSERT INTO market_lock (name, until, owner) VALUES ('m', ?, ?)
       ON CONFLICT(name) DO UPDATE SET until=excluded.until, owner=excluded.owner WHERE market_lock.until < ?`)
      .bind(now + ms, me, now).run();
    return r && r.meta && r.meta.changes ? me : null;
  } catch (e) { return null; }
}
async function marketRelease(env, me) {
  try { await env.RATEBOARD_DB.prepare("UPDATE market_lock SET until=0 WHERE name='m' AND owner=?").bind(me).run(); } catch (e) {}
}

// `stop` is an object whose `at` the caller can pull in while the slice runs.
async function marketSlice(env, auth, budgetMs, stop) {
  const deadline = stop || { at: Date.now() + budgetMs };
  const me = await marketLease(env, Math.max(0, deadline.at - Date.now()) + 20000);
  if (!me) return null;
  try { return await marketSliceHeld(env, auth, deadline); }
  finally { await marketRelease(env, me); }
}
// A finished season's old rows, deleted a little at a time: at most three
// chunks of 500 a call, with a pause between, oldest season first.
// Listing ids seen on the current pass of each season, kept in KV so a
// pass that spans many calls still knows everything it has seen.
const marketSeen = new Map();
async function marketSeenFlush(env, job, start) {
  const add = marketSeen.get(job);
  const key = 'mseen_v1_' + job;
  let cur = null;
  try { cur = JSON.parse((await env.RATEBOARD_KV.get(key)) || 'null'); } catch (e) {}
  if (!cur || cur.start !== start) cur = { start, ids: [] };
  if (add && add.size) {
    const set = new Set(cur.ids); for (const i of add) set.add(i);
    cur.ids = [...set]; marketSeen.delete(job);
    try { await env.RATEBOARD_KV.put(key, JSON.stringify(cur)); } catch (e) {}
  }
  return cur;
}
async function marketClear(db, st, env) {
  // Only the seen-list clear-outs are safe now: the old kind deleted
  // whatever hadn't been rewritten, and unchanged listings no longer are.
  st.clear = (st.clear || []).filter(j => j.gone);
  for (let k = 0; k < 3 && st.clear.length; k++) {
    const job = st.clear[0], key = `mgone_v1_${job.sp}:${job.se}`;
    let list = [];
    try { list = JSON.parse((await env.RATEBOARD_KV.get(key)) || '[]') || []; } catch (e) {}
    const part = list.slice(0, 90);
    if (part.length) {
      try { await db.prepare(`DELETE FROM market_v2 WHERE id IN (${part.map(() => '?').join(',')})`).bind(...part).run(); } catch (e) { return; }
    }
    const rest = list.slice(90);
    if (rest.length) { try { await env.RATEBOARD_KV.put(key, JSON.stringify(rest)); } catch (e) {} }
    else { try { await env.RATEBOARD_KV.delete(key); } catch (e) {} st.clear.shift(); }
    await sleep(200);
  }
}
async function marketClearOld(db, st) {
  for (let k = 0; k < 3 && (st.clear || []).length; k++) {
    const job = st.clear[0];
    let c = 0;
    try {
      const r = await db.prepare(`DELETE FROM market_v2 WHERE rowid IN (SELECT rowid FROM market_v2
        WHERE sport=? AND season=? AND seenAt < ? LIMIT 500)`).bind(job.sp, job.se, job.before).run();
      c = (r.meta && r.meta.changes) || 0;
    } catch (e) { return; }
    if (c < 500) st.clear.shift();
    await sleep(300);
  }
}

/* One-off (2026-11-19, CBB market too slow at 10 listings a page): does Real hand back more per page with a
   different size parameter? ~10 reads on account 2, counts only, shown on health. */
async function marketPageProbe(env, auth) {
  const K = 'market_page_probe_1119b'; if (await env.RATEBOARD_KV.get(K)) return; await env.RATEBOARD_KV.put(K, JSON.stringify({ running: Date.now() }), { expirationTtl: 3600 });
  const before = encodeURIComponent(new Date(Date.now() + 60000).toISOString()), out = {};
  const base = `https://web.realapp.com/cardmarketplacelistings?beforeEndsAt=${before}&cohort=all&listingType=card&offset=0&prestige=all&rarity=all&season=2027&sport=ncaam`;
  for (const [k, q] of [['limit10', '&limit=10'], ['limit50', '&limit=50'], ['limit100', '&limit=100'], ['limit500', '&limit=500'], ['pageSize100', '&limit=100&pageSize=100'], ['take100', '&limit=100&take=100'], ['count100', '&limit=100&count=100'], ['noLimit', ''], ['offset10', '&limit=100&offset=10']]) {
    try { const d = await rsGet(q.includes('offset=10') ? base.replace('&offset=0', '') + q : base + q, auth); const rows = rowsOf(d);
      out[k] = { n: rows.length, count: d && d.listingCount, first: rows[0] ? String(rows[0].id) : null, ends: rows.length ? [rows[0].endsAt, rows[rows.length - 1].endsAt] : null }; }
    catch (e) { out[k] = { err: String(e.message || e).slice(0, 80) }; }
    await sleep(800); }
  await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 3 * 86400 });
}
async function marketSliceHeld(env, auth, deadline) {
  try { await marketPageProbe(env, auth); } catch (e) {}
  let st = {};
  try { st = JSON.parse((await env.RATEBOARD_KV.get(MARKET_KEY)) || '{}') || {}; } catch (e) {}
  if (st.coolUntil && Date.now() < st.coolUntil) return null;
  st.lanes = st.lanes || {};
  const db = env.RATEBOARD_DB;
  await db.prepare(MARKET_DDL).run();
  await db.prepare(MSEAS_DDL).run();
  try { await alterOnce(db, 'ALTER TABLE market_v2 ADD COLUMN player TEXT'); } catch (e) {}
  /* Every market read and the end-of-season clear-out pick a season first;
     without these each one read the whole table. Building them on a big
     table holds the database for a while, so it is tried at most every six
     hours, and the try is recorded before it starts: a call that dies part
     way through no longer means trying again on the very next one, which is
     what kept the database overloaded. */
  if (!st.indexed1 && Date.now() - (st.indexTry || 0) > 6 * 3600000) {
    st.indexTry = Date.now();
    try { await env.RATEBOARD_KV.put(MARKET_KEY, JSON.stringify(st)); } catch (e) {}
    try {
      await db.prepare('CREATE INDEX IF NOT EXISTS market_season_ends ON market_v2 (sport, season, endsAt)').run();
      await db.prepare('CREATE INDEX IF NOT EXISTS market_season_player ON market_v2 (sport, season, playerId)').run();
      st.indexed1 = true;
    } catch (e) {}
  }
  await marketTeamReady(db);
  /* UFC was stored without its fighter (teamId), so every listing sat under
     its own fight moment. Those rows are dropped once and UFC goes to the
     front of the queue to be pulled again with the fighter on each. */
  if (!st.ufcTeam1) {
    try {
      await db.prepare("DELETE FROM market_v2 WHERE sport='ufc' AND teamId IS NULL").run();
      await db.prepare(`INSERT INTO market_seasons (job, front) VALUES ('ufc:2023', ?)
        ON CONFLICT(job) DO UPDATE SET front=excluded.front`).bind(1).run();
      st.ufcTeam1 = true;
      try { await env.RATEBOARD_KV.put(MARKET_KEY, JSON.stringify(st)); } catch (e) {}
    } catch (e) {}
  }
  const ins = db.prepare(
    `INSERT INTO market_v2 (id, sport, season, playerId, entityType, entityId, label, rarity, prestige,
       value, mint, listingType, status, minBid, buyNow, curBid, bids, seller, cardId, createdAt, endsAt, seenAt, player, teamId)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET status=excluded.status, minBid=excluded.minBid,
       buyNow=excluded.buyNow, curBid=excluded.curBid, bids=excluded.bids,
       endsAt=excluded.endsAt, seenAt=excluded.seenAt, player=COALESCE(excluded.player, market_v2.player),
       teamId=COALESCE(excluded.teamId, market_v2.teamId)`);
  await marketClear(db, st, env);
  /* One window after another, and one season after another, for as long as
     the call lasts. */
  let total = 0, busy = false;
  st.idle = false;
  if (st.pauseV !== 2) { st.pause = MARKET_PAUSE_MS; st.pauseV = 2; }   // 2026-11-19: start again from the new, shorter gap
  marketPause = Math.min(MARKET_PAUSE_MAX, Math.max(MARKET_PAUSE_MS, Number(st.pause) || MARKET_PAUSE_MS));
  if (!st.seedShort1) {          // the two seasons the short-page stop cut short go again first
    for (const j of ['nfl:2026', 'ncaaf:2026']) {
      try { await db.prepare(`INSERT INTO market_seasons (job, front) VALUES (?, ?)
        ON CONFLICT(job) DO UPDATE SET front=excluded.front`).bind(j, Date.now() + (j === 'nfl:2026' ? 0 : 1)).run(); } catch (e) {}
    }
    st.seedShort1 = true;
  }
  // A season left half-pulled from the automatic rounds isn't finished off
  // in manual mode; only what was queued by hand runs.
  if (MARKET_MANUAL && st.cur && !st.curManual) { st.cur = null; st.lanes = {}; st.roundQ = []; }
  while (Date.now() < deadline.at) {
    if (!st.cur) {
      const next = await marketNext(db, st);
      if (!next) { st.idle = true; break; }
      st.cur = next; st.curStart = Date.now(); st.lanes = {};
      await db.prepare(`INSERT INTO market_seasons (job, startedAt, front) VALUES (?, ?, NULL)
        ON CONFLICT(job) DO UPDATE SET startedAt=excluded.startedAt, front=NULL`).bind(next, st.curStart).run();
    }
    let w = 0;
    while (w < MARKET_WINDOWS && st.lanes[w] && st.lanes[w].done) w++;
    if (w === MARKET_WINDOWS) {
      // Season finished: anything of it not seen on this pull is gone - unless
      // part of the walk failed, when the old rows stay rather than vanish.
      const [sp, se] = st.cur.split(':');
      // The clear-out itself is spread over the calls that follow, a few
      // small chunks at a time (marketClear), so it never holds the database.
      const seenNow = await marketSeenFlush(env, st.cur, st.curStart);
      const seenSet = new Set(seenNow.ids);
      if (!st.partial && seenSet.size) {
        // Whatever the table holds for the season that this pass never saw
        // has sold, been pulled or ended.
        try {
          const all = (await db.prepare('SELECT id FROM market_v2 WHERE sport=? AND season=?').bind(sp, Number(se)).all()).results || [];
          const gone = all.map(x => String(x.id)).filter(i => !seenSet.has(i));
          if (gone.length) {
            await env.RATEBOARD_KV.put(`mgone_v1_${sp}:${Number(se)}`, JSON.stringify(gone));
            (st.clear = st.clear || []).push({ sp, se: Number(se), gone: true });
          }
        } catch (e) {}
      }
      st.partial = false;
      let n = seenSet.size || Object.values(st.lanes).reduce((a, l) => a + (l.rows || 0), 0);
      try { await env.RATEBOARD_KV.delete('mseen_v1_' + st.cur); } catch (e) {}
      const pages = Object.values(st.lanes).reduce((a, l) => a + (l.pages || 0), 0);
      const minutes = Math.round((Date.now() - st.curStart) / 6000) / 10;
      await db.prepare('UPDATE market_seasons SET doneAt=?, listings=?, minutes=? WHERE job=?')
        .bind(Date.now(), n, minutes, st.cur).run();
      st.last = { job: st.cur, listings: n, pages, minutes, at: new Date().toISOString(),
        short: Object.values(st.lanes).reduce((a, l) => a + (l.short || 0), 0),
        windows: Object.values(st.lanes).map(l => ({ rows: l.rows || 0, pages: l.pages || 0, short: l.short || 0, why: l.why || null })) };
      if (!st.log) st.log = [];
      st.log.unshift(`${st.cur} ${n} listings ${minutes}m${Object.values(st.lanes).some(l => /^gave up/.test(l.why || '')) ? ' (part failed)' : ''}`);
      st.log = st.log.slice(0, 40);
      st.cur = null; st.lanes = {};
      marketPause = Math.max(MARKET_PAUSE_MS, Math.round(marketPause * 0.8));
      continue;
    }
    const lane = st.lanes[w] || (st.lanes[w] = { start: new Date(st.curStart).toISOString() });
    total += await marketLane(env, auth, `${st.cur}:${w}`, lane, ins, deadline)
      .catch(e => { lane.err = 'crash: ' + String((e && e.message) || e).slice(0, 160); return 0; });
    if (lane.busy) { busy = true; delete lane.busy; break; }
    if (lane.err && !lane.done) {           // something failed: try again next call,
      lane.fails = (lane.fails || 0) + 1;   // but not for ever - after five, move on
      if (lane.fails >= 5) { lane.done = true; lane.why = 'gave up: ' + lane.err; st.partial = true; }
      break;
    }
    if (!lane.done) break;                  // hit this call's page cap
  }
  if (busy) {
    st.coolUntil = Date.now() + MARKET_COOLDOWN_MS;
    st.cooldowns = (st.cooldowns || 0) + 1;
    marketPause = Math.min(MARKET_PAUSE_MAX, marketPause * 2);
  }
  if (st.cur) { try { await marketSeenFlush(env, st.cur, st.curStart); } catch (e) {} }
  marketSeen.clear();
  st.pause = marketPause;
  st.at = new Date().toISOString();
  try { await env.RATEBOARD_KV.put(MARKET_KEY, JSON.stringify(st)); } catch (e) {}
  return total;
}

/* One row per player for a sport-season (or just the given players): counts,
   prices and rating listed, overall and by rarity. Used by the season view
   and by favourites. */
async function marketAgg(db, sport, season, nowIso, pids) {
  /* A card's player is its playerId, or for UFC - whose cards are filed
     under the fighter as the card's entity, with no playerId - its entityId.
     Without that every UFC listing grouped into one nameless row. */
  const only = pids ? ` AND ${MKEY} IN (${pids.map(Number).filter(Number.isFinite).join(',') || 0})` : '';
  const rows = (await db.prepare(
    `SELECT ${MKEY} AS playerId, MAX(COALESCE(player, label)) AS player, rarity, COUNT(*) AS n, MIN(buyNow) AS minBuy,
            AVG(buyNow) AS avgBuy, AVG(ABS(value)) AS avgValue, MAX(ABS(value)) AS maxValue,
            -- price per point of rating, leaving out anything over 1,000 a point;
            -- a negative rating counts as its size, so -8.2 is 8.2
            SUM(CASE WHEN value <> 0 AND buyNow / ABS(value) <= 1000 THEN buyNow / ABS(value) END) AS pprSum,
            COUNT(CASE WHEN value <> 0 AND buyNow / ABS(value) <= 1000 THEN 1 END) AS pprN,
            SUM(bids) AS bids, MIN(endsAt) AS nextEnds, SUM(ABS(value)) AS valueSum
       FROM market_v2 WHERE sport=? AND season=? AND endsAt > ?${only}
      GROUP BY ${MKEY}, rarity`).bind(sport, season, nowIso).all()).results || [];
  const by = new Map();
  for (const r of rows) {
    const p = by.get(r.playerId) || { sport, season, playerId: r.playerId, player: r.player, n: 0, bids: 0, rating: 0,
                                      minBuy: null, maxValue: null, rar: {}, pprSum: 0, pprN: 0 };
    p.pprSum += r.pprSum || 0; p.pprN += r.pprN || 0;
    if (!p.player && r.player) p.player = r.player;
    p.n += r.n; p.bids += r.bids || 0; p.rating += r.valueSum || 0;
    if (r.minBuy != null && (p.minBuy == null || r.minBuy < p.minBuy)) p.minBuy = r.minBuy;
    if (r.maxValue != null && (p.maxValue == null || r.maxValue > p.maxValue)) p.maxValue = r.maxValue;
    p.rar[r.rarity] = { n: r.n, minBuy: r.minBuy, avgBuy: Math.round(r.avgBuy || 0),
                        ppr: r.pprN ? Math.round(r.pprSum / r.pprN * 1000) / 1000 : null,
                        avgValue: Math.round((r.avgValue || 0) * 10) / 10,
                        rating: Math.round((r.valueSum || 0) * 10) / 10 };
    by.set(r.playerId, p);
  }
  // Names the cards did not carry, from the game log of any season.
  const short = n => !n || /^[A-Z][a-z]?\.\s/.test(n);       // "N. Alexander-Walker"
  const missing = [...by.values()].filter(p => short(p.player)).map(p => Number(p.playerId)).filter(Number.isFinite);
  for (let i = 0; i < missing.length; i += 90) {
    const slice = missing.slice(i, i + 90);
    try {
      const n = await db.prepare(
        `SELECT playerId, MAX(player) AS player FROM gamelog WHERE sport=?
            AND season IN (${MARKET_SEASONS.join(',')}) AND playerId IN (${slice.join(',')})
          GROUP BY playerId`).bind(sport).all();
      for (const r of (n.results || [])) { const p = by.get(r.playerId); if (p && short(p.player) && r.player) p.player = r.player; }
    } catch (e) {}
  }
  // Rax each player earned that season, straight from the game log. Real
  // numbers its seasons the same way here as in the market.
  const ids = [...by.keys()].map(Number).filter(Number.isFinite);
  for (let i = 0; i < ids.length; i += 90) {
    try {
      const g = await db.prepare(
        `SELECT playerId, SUM(rax) AS rax FROM gamelog WHERE sport=? AND season=? AND playerId IN (${ids.slice(i, i + 90).join(',')})
          AND rax IS NOT NULL GROUP BY playerId`).bind(sport, season).all();
      for (const r of (g.results || [])) { const p = by.get(r.playerId); if (p) p.raxEarned = r.rax; }
    } catch (e) {}
  }
  for (const p of by.values()) p.rating = Math.round(p.rating * 10) / 10;
  return { rows, by };
}

// Forgetting what has been walked is all a requeue is: the rows stay, and the
// game-log insert updates in place, so the collector tops a season up rather
// than building it again.
/* A sweep's window: from the day after the last finished sweep, up to
   yesterday (Eastern). Passes only write games inside it, so a sweep never
   re-writes what was already collected and never picks up a game that is
   still being played, or whose rax Real hasn't posted yet. */
const etYesterday = () => { const d = new Date(Date.now() - 86400000);
  return ET_DAY_FMT.format(d); };
const nextDay = day => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
async function sweepWindow(env, sport, season) {
  try { return JSON.parse((await env.RATEBOARD_KV.get(`gl_window_${sport}_${season}`)) || 'null'); } catch (e) { return null; }
}
const inWindow = (w, day) => !w || !day || ((!w.from || String(day) >= w.from) && (!w.to || String(day) <= w.to));

async function forgetWalk(env, sport, season) {
  // A run already in flight must not write its old "done" list back over this reset.
  try { await env.RATEBOARD_KV.put(`gl_gen_${sport}_${season}`, String(Date.now())); } catch (e) {}
  try {
    const through = await env.RATEBOARD_KV.get(`gl_through_${sport}_${season}`);
    const to = etYesterday();
    let from = through ? nextDay(through) : null;
    // Games still without rax (posted late) are taken again, from the earliest of the last 3 weeks.
    try { if (from && env.RATEBOARD_DB) { const r = await env.RATEBOARD_DB.prepare(`SELECT MIN(day) AS d FROM gamelog WHERE sport=? AND season=? AND rax IS NULL AND day >= ?`).bind(sport, Number(season), new Date(Date.parse(from + 'T12:00:00Z') - 21 * 86400000).toISOString().slice(0, 10)).first();
      if (r && r.d && r.d < from) from = r.d; } } catch (e) {}
    await env.RATEBOARD_KV.put(`gl_window_${sport}_${season}`, JSON.stringify({ from, to, at: Date.now() }));
  } catch (e) {}
  const keys = [`games_${sport}_${season}`,
                `gamelog_done_${sport}_${season}`,
                `gamelog_rax_${sport}_${season}`,
                `golfmeta_${sport}_${season}`];
  const gone = [];
  for (const k of keys) {
    try { await env.RATEBOARD_KV.delete(k); gone.push(k); } catch (e) {}
  }
  try {
    const today = new Date().toISOString().slice(0, 10);
    const clear = JSON.parse((await env.RATEBOARD_KV.get('queue_clear_v1')) || '{}') || {};
    delete clear[`${sport}:${season}`];
    await env.RATEBOARD_KV.put('queue_clear_v1', JSON.stringify(clear));
    const st = JSON.parse((await env.RATEBOARD_KV.get('queue_stuck_v1')) || '{}') || {};
    if (st.skip) {
      for (const k of Object.keys(st.skip)) if (k.startsWith(`${sport}:${season}:`)) delete st.skip[k];
    }
    st.tag = ''; st.n = 0; st.progress = null;
    await env.RATEBOARD_KV.put('queue_stuck_v1', JSON.stringify(st));
  } catch (e) {}
  return gone;
}

// A running season keeps gaining players and fixtures, so each one gets picked
// up again once a week on its own day - spread out so two big sports never
// land together. Days are Sunday 0 .. Saturday 6, read in Alaska time, and the
// slot opens in the morning there.
/* ---- plays ------------------------------------------------------------
   One row per play, from two feeds that each show part of the picture: a
   player's top plays for a season, and the last stretch of each game. Neither
   is complete - Real serves no full play list - so this is the high end of
   the rating range rather than every snap, which is also where the cards
   worth anything live. `cat` is Real's own collectingCategoryId and is null
   on a play that mints nothing, so it doubles as the card filter.
   ---------------------------------------------------------------------- */
const PLAYS_DDL = `CREATE TABLE IF NOT EXISTS plays (
  id INTEGER PRIMARY KEY, sport TEXT NOT NULL, season INTEGER NOT NULL,
  seasonType TEXT, gameId INTEGER, day TEXT,
  label TEXT, type TEXT, subType TEXT, cat INTEGER, value REAL,
  playerId INTEGER, player TEXT, player2Id INTEGER, player2 TEXT,
  teamId INTEGER, oppTeamId INTEGER,
  period INTEGER, clock TEXT, down INTEGER, togo INTEGER, yards INTEGER,
  epa REAL, tags TEXT, seenAt INTEGER NOT NULL)`;
const TAGS_DDL = `CREATE TABLE IF NOT EXISTS tags (
  id INTEGER NOT NULL, sport TEXT NOT NULL, label TEXT, rarity INTEGER,
  seenAt INTEGER NOT NULL, PRIMARY KEY (id, sport))`;
/* ---- rarity --------------------------------------------------------
   A tag's rarity depends on the play it sits on, not on the tag alone:
   "1st down" is the commonest tag in football and Legendary on a field
   goal. The marketplace only ever shows a tag in one context, so the
   harvested number is a base, and these rules override it per family.
   Levels: 1 common, 2 uncommon, 3 rare, 4 epic, 5 legendary, 6 mystic,
   7 iconic. Supplied by Dennis, who plays the game.
   ------------------------------------------------------------------ */
const normTag = x => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
/* Where Real's hashtag and the name the rules use are not the same word.
   The two strikeout tags end in a K that their printed label does not, and
   keying off the hashtag - which is what the scorer now does - missed them,
   so no pitcher was getting the legendary for either. */
const TAG_ALIASES = {
  twominutedrill: '2minutedrill',
  '2ptconversion': '2pt',
  immaculateinningk: 'immaculateinning',
  '4kinningk': '4kinning'
};
const tagKey = label => {
  const n = normTag(label);
  return TAG_ALIASES[n] || n;
};
/* family: football -> rush | pass | td | fg | def
          baseball -> single | double | triple | homer | strikeout
   Real's own collecting category is the reliable signal in both codes.
   Baseball: 101 single, 102 double, 103 triple, 104 home run, 105 strikeout. */
const MLB_FAMILY = { 101: 'single', 102: 'double', 103: 'triple',
                     104: 'homer', 105: 'strikeout' };
/* Basketball. Real's own category already says what counts: a made shot or a
   trip to the line. A block, a rebound, an assist, a steal, a missed field
   goal - none of them carry a category, so none of them is a play. A missed
   free throw does, which is right: 0/2 is still a card. */
const NBA_FAMILY = { 1: 'dunk', 2: 'layup', 3: 'mid', 4: 'three', 5: 'ft' };
// The women's game files its plays the same way, down to the category ids.
/* College basketball files its plays the same way too. Without it here a
   college play had no shot family, so no rule could reach it, and the only
   legendaries left were the few tags the marketplace happened to show at 5 -
   all of them new in 2025-26. Game-winner, Game-icing and Walk-off carry no
   marketplace reading at all, so the two earlier seasons scored none. */
const HOOPS = new Set(['nba', 'wnba', 'ncaam']);
/* Hockey. One row, two or three earners, and a different thing to each of
   them: a shot on goal is a shot for the man who took it and a save for the
   man who stopped it; a goal is a goal for the scorer and an assist for the
   one or two who set it up. */
const NHL_FAMILY = {
  301: { 1: 'goal', 2: 'assist', 3: 'assist' },
  303: { 1: 'shot', 2: 'save' }
};
/* A fumble recovery is a rare card at best. Only carrying it in lifts it, and
   that play is a touchdown in its own right. Without this, a tag that is
   legendary somewhere else - Beast mode on a run, Imposter on a throw - keeps
   its harvested number when it turns up on the recovery, because the rules
   have nothing to say about that context and the marketplace base is the only
   number left. */
const FUMBLE_CAP = 3;
function fumbleCap(cat, type, subType) {
  if (Number(cat) !== 206) return null;
  const t = String(type || ''), st = String(subType || '');
  if (t === 'Touchdown') return null;
  return (/fumble/i.test(t) || /fumble/i.test(st)) ? FUMBLE_CAP : null;
}

function playFamily(cat, type, subType, sportOf, slot) {
  const t = String(type || ''), st = String(subType || '');
  if (sportOf === 'nhl') {
    const m = cat == null ? null : NHL_FAMILY[cat];
    return (m && m[slot || 1]) || 'other';
  }
  if (HOOPS.has(sportOf) && cat != null && NBA_FAMILY[cat]) return NBA_FAMILY[cat];
  if (cat != null && MLB_FAMILY[cat]) return MLB_FAMILY[cat];
  if (cat === 206) return 'def';
  if (cat === 205) return 'fg';
  if (t === 'Touchdown') return 'td';
  if (cat === 201) return 'rush';
  if (cat === 202) return 'pass';
  if (st === 'Rush') return 'rush';
  if (st === 'PassCompleted') return 'pass';
  return 'other';
}
// tag -> { family: level }, '*' meaning any family. Kept per sport: the same
// tag is not worth the same in both codes - a self-pass touchdown is Iconic
// in the NFL and merely Legendary in college.
const RULES_NFL = {
  // legendary and above
  selfpasstd:     { '*': 7 },
  octopus:        { '*': 5 },
  beastmode:      { rush: 5, td: 5 },
  marathon:       { rush: 5, td: 5 },
  imposter:       { pass: 5, td: 5 },
  haymaker:       { pass: 5, td: 5 },
  thiccsix:       { td: 5 },
  rip:            { td: 5 },
  gamewinner:     { td: 5, fg: 5, def: 5 },
  walkoff:        { td: 5, fg: 5, def: 5 },
  '1stdown':      { fg: 5 },
  deadeye:        { fg: 5 },
  fumble6:        { def: 5 },
  kickreturn:     { def: 5 },
  puntreturn:     { def: 5 },
  // tags that climb a tier on a touchdown
  lateral:        { rush: 4, pass: 4, td: 6 },
  '2minutedrill': { rush: 4, fg: 4, td: 5 },
  flash:          { rush: 4, td: 5 },
  // epic
  '2pt':          { rush: 4, pass: 4 },
  bomb:           { pass: 4, td: 4 },
  '4thdown':      { td: 4, def: 4 },
  gametying:      { td: 4, fg: 4 },
  directsnap:     { td: 4 },
  reverse:        { td: 4 },
  backfield:      { td: 4 },
  openfield:      { td: 4 },
  gains:          { td: 4 },
  dot:            { td: 4 },
  burst:          { td: 4 },
  '2nddown':      { fg: 4 },
  pick6:          { def: 4 },
  // rare, pinned because a single listing can misread them
  snipe:          { '*': 3 },
  lob:            { '*': 3 }
};

const RULES_NCAAF = {
  // legendary
  octopus:        { td: 5, pass: 5, rush: 5 },
  imposter:       { td: 5, pass: 5 },
  haymaker:       { td: 5, pass: 5 },
  beastmode:      { td: 5, rush: 5 },
  marathon:       { td: 5, rush: 5 },
  selfpasstd:     { td: 5 },
  thiccsix:       { td: 5 },
  rip:            { td: 5 },
  gamewinner:     { td: 5, fg: 5, def: 5 },
  walkoff:        { td: 5, fg: 5, def: 5 },
  '1stdown':      { fg: 5 },
  deadeye:        { fg: 5 },
  fumble6:        { def: 5 },
  kickreturn:     { def: 5 },
  puntreturn:     { def: 5 },
  '2minutedrill': { td: 5, fg: 4, rush: 4 },
  flash:          { td: 5, rush: 4 },
  // epic
  '4thdown':      { td: 4, def: 4 },
  gametying:      { td: 4, fg: 4 },
  pick6:          { def: 4 },
  directsnap:     { td: 4 },
  reverse:        { td: 4 },
  backfield:      { td: 4 },
  openfield:      { td: 4 },
  gains:          { td: 4 },
  dot:            { td: 4 },
  burst:          { td: 4 },
  bomb:           { td: 4, pass: 4 },
  '2nddown':      { fg: 4 },
  '2pt':          { pass: 4, rush: 4 },
  // Epic on the play itself, mystic when it is the touchdown.
  lateral:        { pass: 4, rush: 4, td: 6 },
  // rare
  snipe:          { '*': 3 },
  lob:            { '*': 3 }
};

/* Baseball. Only four hit types and the strikeout mint anything, and the
   same tag swings three tiers across them - a Missile is Legendary on a
   single and Mystic on a triple. */
/* Baseball, transcribed from Dennis's table and complete: every context worth
   more than rare is written here. Anything not listed is not elevated - see
   CLOSED_RULES below, which is what stops a marketplace reading standing in
   for a rule that does not exist. */
const RULES_MLB = {
  // iconic / mystic
  ultimateslam:     { homer: 7 },
  '500club':        { homer: 6 },
  missile:          { single: 5, double: 5, triple: 6, homer: 6 },
  // legendary, and the epic contexts of the same tags
  battle:           { single: 4, double: 5, homer: 5 },
  fullcount:        { triple: 5 },
  gametying:        { triple: 5 },
  gamewinner:       { double: 4, triple: 5 },
  gas:              { double: 4, triple: 5, homer: 4 },
  greenlight:       { single: 4, double: 5, homer: 5 },
  grounder:         { triple: 5 },
  immaculateinning: { strikeout: 5 },
  '4kinning':       { strikeout: 5 },
  insidethepark:    { homer: 5 },
  pinchhitter:      { single: 4, double: 4, triple: 4, homer: 5 },
  popup:            { single: 4, double: 5 },
  rocket:           { single: 4, double: 4, triple: 5, homer: 4 },
  rope:             { triple: 5, homer: 4 },
  scorched:         { double: 5 },
  twostrikes:       { triple: 5 },
  walkoff:          { single: 4, double: 5, homer: 5 },
  workingit:        { single: 4, double: 5, homer: 5, strikeout: 4 },
  // epic only
  curves:           { strikeout: 4 },
  firstpitch:       { triple: 4 },
  goahead:          { triple: 4 },
  grandslam:        { homer: 4 },
  laser:            { homer: 4 },
  leadoff:          { triple: 4 },
  lucky:            { triple: 4, homer: 4 },
  moonshot:         { homer: 4 },
  towering:         { homer: 4 }
};

/* Basketball, from Dennis's table. Families are the five kinds of shot.
   walkoff is legendary on any made shot; the Finals version carries a tag of
   its own and is iconic. */
const RULES_NBA = {
  // iconic: a walk-off in the Finals, and nothing else in the game
  finalswalkoff: { '*': 7 },
  // legendary on a made shot, and their epic contexts
  blazing:     { layup: 5, dunk: 5, mid: 5, three: 5, ft: 4 },
  crunchtime:  { layup: 5, dunk: 5, mid: 5, three: 5, ft: 5 },
  equalizing:  { layup: 5, dunk: 5, mid: 5, three: 5, ft: 5 },
  dagger:      { layup: 5, dunk: 5, mid: 5, three: 5, ft: 4 },
  gameicing:   { layup: 5, dunk: 5, mid: 5, three: 5, ft: 5 },
  gamewinner:  { layup: 5, dunk: 5, mid: 5, three: 5, ft: 5 },
  walkoff:     { layup: 5, dunk: 5, mid: 5, three: 5 },
  over:        { dunk: 5, mid: 5, layup: 4, three: 4, ft: 4 },
  fadeaway:    { three: 5 },
  floater:     { three: 5 },
  halfcourter: { three: 5 },
  kingnugget:  { ft: 5 },
  // epic
  clutchtime:  { layup: 4, dunk: 4, mid: 4, three: 4, ft: 4 },
  overtime:    { dunk: 4, mid: 4 },
  firstpoints: { dunk: 4, ft: 4 },
  reverse:     { dunk: 4 },
  streaking:   { dunk: 4, mid: 4, three: 4 },
  offsteal:    { mid: 4 },
  maestro:     { mid: 4 },
  snipe:       { three: 4 },
  bank:        { three: 4 }
};

/* The women's game, from Dennis's table. The same shape as the men's, with no
   dunk column - a dunk is rare enough there that he has no rule for one - and
   no iconic: Real's Finals walk-off tag does not exist in this sport's
   dictionary at all. */
const RULES_WNBA = {
  blazing:     { layup: 5, mid: 5, three: 5, ft: 4 },
  crunchtime:  { layup: 5, mid: 5, three: 5, ft: 5 },
  equalizing:  { layup: 5, mid: 5, three: 5, ft: 5 },
  dagger:      { layup: 5, mid: 5, three: 5, ft: 4 },
  gameicing:   { layup: 5, mid: 5, three: 5, ft: 5 },
  gamewinner:  { layup: 5, mid: 5, three: 5, ft: 5 },
  walkoff:     { layup: 5, mid: 5, three: 5 },
  over:        { mid: 5, layup: 4, three: 4, ft: 4 },
  fadeaway:    { three: 5 },
  floater:     { three: 5 },
  halfcourter: { three: 5 },
  kingnugget:  { ft: 5 },
  // epic
  clutchtime:  { layup: 4, mid: 4, three: 4, ft: 4 },
  overtime:    { mid: 4 },
  firstpoints: { ft: 4 },
  streaking:   { mid: 4, three: 4 },
  offsteal:    { mid: 4 },
  maestro:     { mid: 4 },
  snipe:       { three: 4 },
  bank:        { three: 4 }
};

/* Hockey, from Dennis's table. Families are what the play is to the man
   being credited, not what kind of play it was. */
const RULES_NHL = {
  // iconic / mystic
  ovechkin:      { goal: 7, assist: 6 },
  goaliegoal:    { goal: 6 },
  // legendary
  deflection:    { goal: 5 },
  wraparound:    { goal: 5 },
  centericer:    { goal: 5 },
  lacrosse:      { goal: 5, shot: 5, save: 5 },
  batted:        { goal: 5, shot: 5, save: 5 },
  hattie:        { goal: 5, assist: 5 },
  dagger:        { goal: 5, assist: 5 },
  lateregwinner: { goal: 5, assist: 5 },
  skateoff:      { goal: 5, assist: 5 },
  // epic
  overtime:      { goal: 4, assist: 4 },
  shorthand:     { goal: 4, assist: 4 },
  emptynet:      { goal: 4, assist: 4 },
  gamewinner:    { goal: 4, assist: 4 },
  shootout:      { goal: 4 },
  slapshot:      { goal: 4 },
  tipin:         { goal: 4 },
  backhand:      { goal: 4 },
  bomb:          { goal: 4 },
  snipe:         { goal: 4 }
};

const RULES_BY_SPORT = { nfl: RULES_NFL, ncaaf: RULES_NCAAF, mlb: RULES_MLB,
                         nba: RULES_NBA, wnba: RULES_WNBA, nhl: RULES_NHL,
                         // The men's pro table, until a college one exists. It
                         // is left out of CLOSED_RULES, so a harvested reading
                         // with no rule behind it still counts as it did before.
                         ncaam: RULES_NBA };

/* The marketplace only ever shows a tag on one card, so the rarity harvested
   from it is whatever that card happened to be - Moonshot reads 4 because the
   listing was a home run, and that 4 then followed Moonshot onto a single.
   Where the rule table is complete, every context above rare is written down,
   so a harvested reading above rare that no rule backs is not believed.
   All three are complete: every football play tag reading epic or better
   already has a rule, and the ones that did not turned out to be performance
   tags, which no longer reach a play at all. */
const CLOSED_RULES = { mlb: true, nfl: true, ncaaf: true, nba: true, wnba: true,
                       nhl: true };
const BASE_CEILING = 3;
const baseCeiling = sp => CLOSED_RULES[String(sp || '').toLowerCase()] ? BASE_CEILING : 7;

/* Every id Real's own tag dictionary gives for the tags the rules name, read
   off /tagsearch rather than waited for in the marketplace. A tag that only
   ever sits on a card nobody lists - selfpasstd, ultimateslam, 500club -
   would otherwise never be learnt at all. 1217 and 1218 are the plain
   markers Real puts on every touchdown and every field goal; they carry no
   rarity of their own and are here only so they stop counting as unknown.
   `tags=seed` keeps the whole table in step with this; the map stays as the
   floor for the handful the rules depend on. */
const TAG_ID_PINS = {
  nfl:   { 2202: 'selfpasstd', 1222: 'thiccsix', 1159: 'deadeye', 1226: 'octopus',
           1271: 'kickreturn', 1272: 'puntreturn', 1270: 'pick6',
           1217: 'touchdown', 1218: 'fieldgoal' },
  ncaaf: { 2202: 'selfpasstd', 1222: 'thiccsix', 1159: 'deadeye', 1226: 'octopus',
           2105: 'directsnap', 2106: 'reverse', 1210: '2minutedrill',
           1271: 'kickreturn', 1272: 'puntreturn', 1270: 'pick6',
           1120: 'beastmode', 1215: 'gamewinner', 1216: 'walkoff',
           2200: 'lateral', 1074: '2pt',
           1217: 'touchdown', 1218: 'fieldgoal' },
  /* 2020 is Real's own marker for a walk-off in the Finals, and it is not in
     the tag dictionary that /tagsearch returns - the only way to find it was
     from the two plays that carry it. It sits on exactly one play in each
     Finals game and on nothing in a regular-season or earlier-round game, so
     the Finals never has to be worked out from the schedule. */
  nba:   { 2020: 'finalswalkoff' },
  mlb:   { 6053: 'ultimateslam', 6291: 'immaculateinning', 6172: '500club',
           6093: 'missile', 6165: 'insidethepark', 6163: 'popup',
           5911: 'greenlight', 6051: 'grandslam', 6216: 'curves',
           6701: '4kinning' }
};
const pinsFor = sp => TAG_ID_PINS[String(sp || '').toLowerCase()] || {};
// An unlisted sport gets no overrides at all rather than another code's.
const rulesFor = sp => RULES_BY_SPORT[String(sp || '').toLowerCase()] || {};

/* Real files every field goal attempt under its made-FG category, misses
   included, so they are excluded here. COALESCE throughout: subType and label
   are null on an ordinary kick, and a null inside NOT(...) makes the whole
   test null, which silently drops the row. */
const CARD_SQL = `cat IS NOT NULL AND NOT (cat = 205 AND (
  COALESCE(subType,'') = 'BlockedKick'
  OR COALESCE(label,'') LIKE '%miss%'
  OR COALESCE(label,'') LIKE '%no good%'
  OR COALESCE(label,'') LIKE '%blocked%'
  OR COALESCE(label,'') LIKE '%wide%'
  OR COALESCE(label,'') LIKE '%doink%'))`;

/* A completed pass mints a card for the receiver AND the quarterback. Real
   files the receiver as the primary player and the passer as the secondary,
   so a player's plays are their primary rows plus the completions they threw.
   No other play type credits its secondary: the second name on a sack or an
   interception is the victim, who gets nothing. */
const PASS_CREDIT = `(type='PassCompleted'
  OR (type='Touchdown' AND subType='PassCompleted')
  OR (type='TwoPointConversion' AND subType='PassCompleted'))`;
/* A strikeout is filed from the batter's side - the batter is the primary
   name and the pitcher the secondary - but the card belongs to the pitcher
   and to no one else. So the batter's own rows stop short of a strikeout,
   and the pitcher is credited off the secondary name instead. Category 105
   is baseball's alone, so football is untouched by it. */
const STRIKEOUT = `COALESCE(cat, 0) = 105`;
/* Every hockey play has a second man who earns from it - the goalie on a shot,
   the assist on a goal - rather than the handful of play types that credit a
   second name in the other codes. */
/* A shootout goal has no assist, and Real puts the beaten goalie in the slot
   an assist would normally occupy - so crediting the second name there would
   hand the goalie an assist for being scored on. Tag 3184 is the shootout.
   Every other goal leaves the slot empty when nobody assisted. */
const NHL_SHOOTOUT_TAG = 3184;
const HOCKEY_SECOND = `(COALESCE(cat, 0) = 303
  OR (COALESCE(cat, 0) = 301
      AND instr(',' || COALESCE(tags, '') || ',', ',${NHL_SHOOTOUT_TAG},') = 0))`;
// Every card play, once per player who earns a card from it.
const CREDITED = `
  SELECT playerId AS pid, player AS pname, season, gameId, rarity, value, cat,
         type, subType, id, day, tags
    FROM plays WHERE sport=?1 AND season=?2 AND ${CARD_SQL}
     AND NOT ${STRIKEOUT}
  UNION ALL
  SELECT player2Id AS pid, player2 AS pname, season, gameId,
         COALESCE(rarity2, rarity) AS rarity, value, cat,
         type, subType, id, day, tags
    FROM plays WHERE sport=?1 AND season=?2 AND ${CARD_SQL}
     AND player2Id IS NOT NULL AND player2Id <> COALESCE(playerId, -1)
     AND (${PASS_CREDIT} OR ${STRIKEOUT} OR ${HOCKEY_SECOND})
  UNION ALL
  /* Hockey's second assist. No other sport files a third earner. */
  SELECT player3Id AS pid, player3 AS pname, season, gameId,
         COALESCE(rarity3, rarity) AS rarity, value, cat,
         type, subType, id, day, tags
    FROM plays WHERE sport=?1 AND season=?2 AND ${CARD_SQL}
     AND player3Id IS NOT NULL AND player3Id <> COALESCE(playerId, -1)
     AND player3Id <> COALESCE(player2Id, -1) AND cat = 301
     AND instr(',' || COALESCE(tags, '') || ',', ',${NHL_SHOOTOUT_TAG},') = 0`;

/* ---- performances ---------------------------------------------------
   A performance is the player's whole game line: its own card, its own
   rating, and its own tags - Hundo, Carrier, Air-Hundo and the rest, which
   describe the game rather than a snap. They come from the player
   seasonfeed, the same call the game log is built from, in a
   `performanceTags` field distinct from the play tags on the same row.
   Held only; nothing reads this yet.
   -------------------------------------------------------------------- */
const PERF_DDL = `CREATE TABLE IF NOT EXISTS performances (
  id INTEGER PRIMARY KEY, sport TEXT NOT NULL, season INTEGER NOT NULL,
  playerId INTEGER, player TEXT, gameId INTEGER, day TEXT, seasonType TEXT,
  teamId INTEGER, oppTeamId INTEGER, team TEXT, opponent TEXT,
  value REAL, rarity INTEGER, tags TEXT, stats TEXT,
  played INTEGER, started INTEGER, seenAt INTEGER NOT NULL)`;
const PERF_CURSOR = 'perf_cursor_v1';
const PERF_PER_TICK = 60;     // players per call; one call covers their season

/* Performance rarity from the stat line too, the way the Tag finder finds
   tags (Dennis, 2026-11-11: Tag finder had 5 NFL Iconic performances, team
   packs 1 - Real's own tags on the performance aren't all collected yet).
   Returns playerId|gameId -> level (7 Iconic, 6 Mystic, 5 Legendary). */
async function statTagLevels(db, sport, se) {
  const defs = (TAG_DEFS[sport] || []).filter(d => d.sql && d.test && { iconic: 1, mystic: 1, legendary: 1 }[d.rarity]);
  const out = new Map(); if (!defs.length) return out;
  const rows = ((await db.prepare(`SELECT playerId, gameId, position, stats FROM gamelog
      WHERE sport=? AND season=? AND stats IS NOT NULL AND COALESCE(seasonType, 'regularseason') <> 'preseason' AND (${defs.map(d => `(${d.sql})`).join(' OR ')})
      LIMIT 3000`).bind(sport, se).all()).results) || [];
  for (const r of rows) {
    let o = {}; try { o = JSON.parse(r.stats || '{}') || {}; } catch (e) {}
    const pos = String(r.position || '').toUpperCase();
    let lv = 0; for (const d of defs) { try { if (d.test(o, pos)) lv = Math.max(lv, { iconic: 7, mystic: 6, legendary: 5 }[d.rarity]); } catch (e) {} }
    if (lv) out.set(`${r.playerId}|${r.gameId}`, lv);
  }
  return out;
}
async function perfReady(db) {
  await db.prepare(PERF_DDL).run();
  for (const ix of [
    'CREATE INDEX IF NOT EXISTS perf_sp ON performances (sport, season, playerId)',
    'CREATE INDEX IF NOT EXISTS perf_game ON performances (sport, season, gameId)',
    'CREATE INDEX IF NOT EXISTS perf_rar ON performances (sport, season, rarity)'
  ]) { try { await db.prepare(ix).run(); } catch (e) {} }
}

const PLAYS_CURSOR = 'plays_cursor_v1';
// Which seasons the tick walks. Add a line here and the cron picks it up; the
// worker itself holds nothing and never needs redeploying.
const OTD_LIVE_SEASONS = new Set(['nba:2027', 'ncaam:2027', 'nfl:2026', 'ncaaf:2026', 'nhl:2026', 'soccer:2026', 'golf:2026']);   // seasons still being played
const PLAYS_SPORTS = [
  // Lowest pri collects first. The whole backlog is worked in this order and
  // nothing below a tier gets a game tick while anything in it is unfinished.
  { sport: 'mlb',   season: 2026, pri: 1 },     // season over, no longer rolling
  { sport: 'mlb',   season: 2025, pri: 2 },
  { sport: 'mlb',   season: 2024, pri: 3 },
  { sport: 'mlb',   season: 2023, pri: 4 },
  { sport: 'mlb',   season: 2022, pri: 5 },
  // Current seasons next - a weekend's games land here and are picked up as
  // soon as the MLB backfill is through.
  { sport: 'nfl',   season: 2026, rolling: true, pri: 6 },
  { sport: 'ncaaf', season: 2026, rolling: true, pri: 6 },
  // Anything still owed from the finished seasons.
  { sport: 'nfl',   season: 2025, pri: 7 },
  { sport: 'nfl',   season: 2024, pri: 7 },
  { sport: 'nfl',   season: 2023, pri: 7 },
  { sport: 'ncaaf', season: 2025, pri: 7 },
  { sport: 'ncaaf', season: 2024, pri: 7 },
  { sport: 'ncaaf', season: 2023, pri: 7 },
  /* Basketball, newest first. The NBA labels a season by the year it ENDS,
     so 2027 is the one being played now and 2026 is last year's, finished.
     Hockey and football label by the year a season STARTS, which is why
     nhl 2026 below is current while nba 2026 is not. */
  { sport: 'nba',   season: 2027, rolling: true, pri: 1 },   // started Oct 2026: first in line
  { sport: 'nba',   season: 2026, pri: 9 },
  { sport: 'nba',   season: 2025, pri: 9 },
  { sport: 'nba',   season: 2024, pri: 10 },
  { sport: 'nba',   season: 2023, pri: 11 },
  // The women's game. Three seasons is all Real holds.
  { sport: 'wnba',  season: 2026, pri: 12 },   // season over, no longer rolling
  { sport: 'wnba',  season: 2025, pri: 13 },
  { sport: 'wnba',  season: 2024, pri: 14 },
  /* College basketball - pack data needs it, the other two views already
     have the game log. Same ending-year labelling as the NBA. */
  { sport: 'ncaam', season: 2027, rolling: true, pri: 15 },
  { sport: 'ncaam', season: 2026, pri: 16 },
  { sport: 'ncaam', season: 2025, pri: 17 },
  { sport: 'ncaam', season: 2024, pri: 18 },
  // Hockey last.
  { sport: 'nhl',   season: 2026, rolling: true, pri: 19 },
  { sport: 'nhl',   season: 2025, pri: 20 },
  { sport: 'nhl',   season: 2024, pri: 21 },
  { sport: 'nhl',   season: 2023, pri: 22 }
];
// Performance box scores are collected only once every play queue above has
// lapped, so they never compete with the sweep for a tick.
const PERF_QUEUE = [
  { sport: 'nfl',   season: 2026 },
  { sport: 'nfl',   season: 2025 },
  { sport: 'nfl',   season: 2024 },
  { sport: 'nfl',   season: 2023 },
  { sport: 'ncaaf', season: 2026 },
  { sport: 'ncaaf', season: 2025 },
  { sport: 'ncaaf', season: 2024 },
  { sport: 'ncaaf', season: 2023 },
  { sport: 'mlb',   season: 2026 },
  { sport: 'mlb',   season: 2025 },
  { sport: 'mlb',   season: 2024 },
  { sport: 'mlb',   season: 2023 },
  { sport: 'mlb',   season: 2022 },
  { sport: 'nba',   season: 2026 },
  { sport: 'nba',   season: 2025 },
  { sport: 'nba',   season: 2024 },
  { sport: 'nba',   season: 2023 },
  { sport: 'wnba',  season: 2026 },
  { sport: 'wnba',  season: 2025 },
  { sport: 'wnba',  season: 2024 },
  { sport: 'nhl',   season: 2026 },
  { sport: 'nhl',   season: 2025 },
  { sport: 'nhl',   season: 2024 },
  { sport: 'nhl',   season: 2023 }
];
const perfDoneKey = (sp, se) => `perf_done_${sp}_${se}`;
const sweptKey = (sp, se) => `plays_swept_${sp}_${se}`;
const SCORE_BATCH = 80000;       // plays rescored per call
// A game's feed comes back whole - every snap, around 175 rows for an NFL
// game - so games are taken a few at a time. Players are a thin top-plays
// list and can be walked in bigger strides.
const PLAYS_PER_TICK = 10;        // players per call (slowed 2026-11-02, was 24)
const GAMES_PER_TICK = 10;        // games per call, each one a full game
/* A baseball game's feed is around eighty plays where a football game's is
   nearer a hundred and seventy-five, so more of them fit in a tick without
   the call running any longer than a football one already does. */
/* Measured at about a sixth of a second a game with five in the air, so a
   hundred and fifty of them is twenty-five seconds - comfortably inside the
   minute between ticks, and no faster a burst than before, just a longer one. */
/* Measured: a basketball game is 267 rows and the database takes about three
   tenths of a second a game to swallow them - the writing is the wall, not
   the asking, so fetching more at once buys nothing. 150 fills about
   forty-five seconds of the minute between ticks, which is as much as can be
   taken without a call still running when the next one starts. */
const GAMES_PER_TICK_BY_SPORT = { mlb: 60, ncaaf: 80, nfl: 80, nba: 80, wnba: 60, nhl: 60, ncaam: 150 };   // nfl/nba/ncaam back up 2026-11-03 so CBB and NFL keep up

/* ----- historical seasons ---------------------------------------------------
   Real serves game logs with a real per-game rating all the way back to the
   2000 season - Brady's one appearance that November is there - but it only
   publishes a player list from 2021 on, so an older season cannot simply be
   walked. It is crawled instead.

   Each season is seeded with the players already known from the season after
   it, which is most of a roster since few retire in one year. Their season
   feeds give the games they played, and each game's feed names everyone who
   was in it, which picks up the players who had already retired by the season
   we seeded from. Those in turn get their own season feeds, and the thing
   closes on itself in a few passes. Both feeds are ones the collector already
   calls; nothing new is reached for.

   Nothing older than 2000 is asked for: 1999 comes back empty, which is the
   real edge of the data rather than a failure. */
/* Football labels a season by the year it starts, basketball by the year it
   ends, so these ranges do not line up the way they look. NFL 2000 is the
   2000-01 season; NBA 2004 is 2003-04, LeBron's first, which is as far back
   as Real serves a rating. */
const HIST_RANGE = {
  nfl: [2000, 2022],
  nba: [2004, 2022]
};
const HIST_SPORTS = Object.keys(HIST_RANGE);
const HIST_SPORT = 'nfl';                       // the first one, for the seed
const HIST_PLAYERS_PER_TICK = 150;
const HIST_GAMES_PER_TICK = 60;
const histHolds = (sp, se) => {
  const r = HIST_RANGE[String(sp || '').toLowerCase()];
  return !!r && Number(se) >= r[0] && Number(se) <= r[1];
};
const HIST_QUEUE = (() => {
  const out = [];
  for (const sp of HIST_SPORTS) {
    const [lo, hi] = HIST_RANGE[sp];
    for (let y = hi; y >= lo; y--) out.push({ sport: sp, season: y });
  }
  return out;
})();
/* ----- re-reading the box scores -------------------------------------------
   The game log was built around basketball's column names, so every sport
   that files its numbers under different labels - hockey's time on ice,
   football's carries and targets - had them dropped on the way in. The
   stats column holds the sport's own line now, and this walks back through
   what has already been collected to fill it.

   No discovery needed: the players are already in the log. It is simply
   every player-season, asked for again and written back over itself.
   Hockey first, then the pro sports, then the rest. This takes the
   collecting ticks ahead of the historical crawl, which waits. */
const RESTAT_QUEUE = [
  { sport: 'nhl',    seasons: [2026, 2025, 2024, 2023] },
  { sport: 'nfl',    seasons: [2026, 2025, 2024, 2023] },
  { sport: 'nba',    seasons: [2026, 2025, 2024, 2023] },
  { sport: 'mlb',    seasons: [2026, 2025, 2024, 2023, 2022] },
  { sport: 'wnba',   seasons: [2026, 2025, 2024] },
  { sport: 'soccer', seasons: [2026, 2025] },
  { sport: 'ncaaf',  seasons: [2026, 2025, 2024, 2023] },
  { sport: 'ncaam',  seasons: [2026, 2025, 2024] },
  { sport: 'golf',   seasons: [2026, 2025, 2024, 2023, 2022, 2021, 2020,
                               2019, 2018, 2017, 2016, 2015, 2014] }
].flatMap(x => x.seasons.map(se => ({ sport: x.sport, season: se })));
const RESTAT_PER_TICK = 150;
const restatKey = (sp, se) => `restat_${sp}_${se}`;
const restatDoneKey = (sp, se) => `restat_done_${sp}_${se}`;

const histKey = (sp, se) => `hist_${sp}_${se}`;
const histDoneKey = (sp, se) => `hist_done_${sp}_${se}`;
/* How many of those feeds are in the air at once. Five keeps the call well
   inside its minute while asking Real for no more per second than a person
   clicking through games quickly would. */
const FETCH_AT_ONCE = 3;   // slowed 2026-11-02 (was 8)
/* Seasons already swept still need looking at now and then for games that
   have since been played. One tick in thirty is enough to keep a weekend's
   football from going unnoticed, and leaves the rest for the backlog. */
const REFRESH_EVERY = 30;
// Performance box scores: off while there is a sweep to finish.
const PERF_ON = false;
/* The box-score re-read and the historical crawl rewrite old seasons. Old
   seasons stay as they are now (Dennis, 2026-11-02), so both are off. */
const BACKFILL_ON = false;
const gamesPerTick = sp => GAMES_PER_TICK_BY_SPORT[String(sp || '').toLowerCase()]
  || GAMES_PER_TICK;

// The tables, columns and indexes only need making once per worker, not on
// every request (that was nine schema statements per pack data click).
let playsReadyDone = false;
async function playsReady(db) {
  if (playsReadyDone) return;
  await playsReadyOnce(db);
  playsReadyDone = true;
}
async function playsReadyOnce(db) {
  await db.prepare(PLAYS_DDL).run();
  await db.prepare(TAGS_DDL).run();
  try { await alterOnce(db, 'ALTER TABLE plays ADD COLUMN rarity INTEGER'); } catch (e) {}
  /* Real's display label and its hashtag are not the same word - tag 2202
     reads "Self-pass-touchdown" but hashes to "selfpasstd", and the rules are
     written from the hashtags. Keying off the label silently dropped the
     rule. */
  try { await alterOnce(db, 'ALTER TABLE tags ADD COLUMN hash TEXT'); } catch (e) {}
  /* Real sorts its own tags into kinds: 'play' for the ones that sit on a
     snap, 'playerboxscore' for the performance tags - Hundo, Air-force,
     Marksman - and team and game ones above those. The marketplace harvest
     cannot tell them apart and had been letting a performance tag's rarity
     land on a play. */
  try { await alterOnce(db, 'ALTER TABLE tags ADD COLUMN kind TEXT'); } catch (e) {}
  /* Hockey puts up to three earners on one play - a goal carries its scorer
     and both assists - and what the play is worth depends on which of them
     you are asking about: the same row is a goal for the scorer and an assist
     for the man who fed him. So the third name gets a column, and so does the
     rarity of each side. */
  for (const c of ['player3Id INTEGER', 'player3 TEXT',
                   'rarity2 INTEGER', 'rarity3 INTEGER']) {
    try { await alterOnce(db, `ALTER TABLE plays ADD COLUMN ${c}`); } catch (e) {}
  }
  try { await alterOnce(db, 'ALTER TABLE tags ADD COLUMN altRarity TEXT'); } catch (e) {}
  for (const ix of [
    'CREATE INDEX IF NOT EXISTS plays_sp ON plays (sport, season, playerId)',
    'CREATE INDEX IF NOT EXISTS plays_game ON plays (gameId)',
    'CREATE INDEX IF NOT EXISTS plays_cat ON plays (sport, season, cat)',
    // The quarterback side of a completed pass is looked up by this.
    'CREATE INDEX IF NOT EXISTS plays_p2 ON plays (sport, season, player2Id)',
    'CREATE INDEX IF NOT EXISTS plays_score ON plays (sport, season, rarity)'
  ]) { try { await db.prepare(ix).run(); } catch (e) {} }
}

const playName = o => o ? [o.firstName, o.lastName].filter(Boolean).join(' ') || null : null;

function playStmt(db) {
  return db.prepare(
    `INSERT INTO plays (id, sport, season, seasonType, gameId, day, label, type, subType,
                        cat, value, playerId, player, player2Id, player2,
                        player3Id, player3, teamId, oppTeamId,
                        period, clock, down, togo, yards, epa, tags, seenAt)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
     /* The key is (id, sport) now: a college play and a pro one can carry the
        same id, and naming only the id here matches no constraint at all, so
        every insert fails. The conflict target has to be the whole key. */
     ON CONFLICT(id, sport) DO UPDATE SET value=excluded.value, cat=excluded.cat,
       season=excluded.season, gameId=excluded.gameId, day=excluded.day,
       label=excluded.label, type=excluded.type, subType=excluded.subType,
       playerId=excluded.playerId, player=excluded.player,
       player2Id=excluded.player2Id, player2=excluded.player2,
       player3Id=excluded.player3Id, player3=excluded.player3,
       tags=excluded.tags, seenAt=excluded.seenAt
     WHERE plays.value IS NOT excluded.value OR plays.cat IS NOT excluded.cat OR plays.season IS NOT excluded.season
       OR plays.gameId IS NOT excluded.gameId OR plays.day IS NOT excluded.day OR plays.label IS NOT excluded.label
       OR plays.type IS NOT excluded.type OR plays.subType IS NOT excluded.subType OR plays.playerId IS NOT excluded.playerId
       OR plays.player IS NOT excluded.player OR plays.player2Id IS NOT excluded.player2Id OR plays.player2 IS NOT excluded.player2
       OR plays.player3Id IS NOT excluded.player3Id OR plays.player3 IS NOT excluded.player3 OR plays.tags IS NOT excluded.tags`);
}

function playBind(stmt, r, sport, season) {
  const ai = r.additionalInfo || {};
  const cl = (r.display && r.display.clock) || {};
  return stmt.bind(
    Number(r.id), sport, Number(r.season || season), r.seasonType || null,
    r.gameId == null ? null : Number(r.gameId), r.day || null,
    r.label || r.metricLabel || null, r.type || null, r.subType || null,
    r.collectingCategoryId == null ? null : Number(r.collectingCategoryId),
    // Baseball scores a strikeout negative from the batter's side; the card
    // is worth the size of it, so -7.8 is a 7.8.
    r.value == null ? null
      : ((sport === 'mlb' && r.collectingCategoryId != null) || sport === 'golf'   // golf: a bogey's -1.8 is a 1.8 card (Dennis, 2026-12-04)
          ? Math.abs(Number(r.value)) : Number(r.value)),
    r.primaryPlayerId == null ? null : Number(r.primaryPlayerId), playName(r.primaryPlayer),
    r.secondaryPlayerId == null ? null : Number(r.secondaryPlayerId), playName(r.secondaryPlayer),
    // Hockey's second assist. The fourth name on a goal is the goalie it went
    // past, who earns nothing for it, so it is not kept.
    r.tertiaryPlayerId == null ? null : Number(r.tertiaryPlayerId), playName(r.tertiaryPlayer),
    r.teamId == null ? null : Number(r.teamId),
    r.opponentTeamId == null ? null : Number(r.opponentTeamId),
    r.period == null ? null : Number(r.period),
    cl.time || null,
    ai.down == null ? null : Number(ai.down),
    ai.distanceToGo == null ? null : Number(ai.distanceToGo),
    ai.totalYardsGained == null ? null : Number(ai.totalYardsGained),
    ai.epa == null ? null : Number(ai.epa),
    Array.isArray(r.tags) ? r.tags.join(',') : null,
    Date.now());
}

/* Which kinds of game mint cards. Baseball adds 'allstar', which is what
   Real files the World Baseball Classic under - the international games, and
   the tune-ups a national side plays against a club. Every hit and strikeout
   in those counts, and the filter had been throwing all of them away. The
   MLB All-Star Game itself sits in the same bucket and now counts too. */
const SEASON_TYPES = {
  mlb: ['regularseason', 'postseason', 'allstar']
};
const SEASON_TYPES_DEFAULT = ['regularseason', 'postseason'];
const seasonTypesFor = sp =>
  SEASON_TYPES[String(sp || '').toLowerCase()] || SEASON_TYPES_DEFAULT;
const keepsPlays = (sp, st) => !st || seasonTypesFor(sp).includes(String(st));
// For putting the same list into SQL. The values are ours, not anyone's input.
const seasonTypeSql = sp => seasonTypesFor(sp).map(x => `'${x}'`).join(',');

// Collecting paused until this time (database overloaded, 2026-10-31).
const COLLECT_PAUSE_UNTIL = 0;   // back on 2026-11-02: change-only writes, held to the daily job budget (lib/dbwatch.js). Set a future Date.parse(...) to pause again.

// NBA 2026-27 has started: its game log is built ahead of everything else.
// NFL 2026 first: a week of NFL is small, and behind CBB's daily sweep (a
// whole Division I season) it was never reached - Sunday's games were missed
// and NFL Boosts had nothing to go on (2026-11-03).
const EXTRA_JOBS = [['nfl', 2026], ['nba', 2027], ['ncaaf', 2026], ['ncaam', 2027], ['nhl', 2026], ['ufc', 2023]];   // NHL (2026-11-09): Boosts use it now - its log stopped at Nov 4 at the back of the line   // CFB first (2026-11-04): stuck at Oct 24   // CBB second (2026-11-03): it was never reached at the back

/* Game-data sweeps, on a set schedule at 9am Eastern. On a sweep day the
   season's walk is forgotten, so the queue re-walks it and picks up every game
   Real has added since. days: 0 = Sunday ... 6 = Saturday. */
const SWEEP_HOUR_ET = 9;
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const SWEEPS = [
  { sport: 'nba',    season: 2027, days: ALL_DAYS },
  { sport: 'nhl',    season: 2026, days: ALL_DAYS },    // daily again (Dennis, 2026-11-09): re-walks only read each player's newest games
  { sport: 'soccer', season: 2026, days: ALL_DAYS },    // daily (Dennis, 2026-11-09; was Monday)
  { sport: 'ncaaf',  season: 2026, days: [0] },          // Sunday
  { sport: 'nfl',    season: 2026, days: [5, 1, 2] },    // Friday, Monday, Tuesday
  { sport: 'golf',   season: 2026, days: [1] },          // Monday
  { sport: 'ufc',    season: 2023, days: [0] },          // Sunday - Real keeps UFC on 2023
  // College basketball every day once the 2026-27 season tips off.
  { sport: 'ncaam',  season: 2027, days: ALL_DAYS, from: '2026-11-02' }
];
// Kept for the schedule readout.
const RESCAN_SEASON = Object.fromEntries(SWEEPS.map(x => [x.sport, x.season]));
const ONE_OFF_RESCANS = [
  { id: 'mlb2026-final', sport: 'mlb', season: 2026, at: Date.parse('2026-10-30T14:00:00Z'), walk: true },
  // Two hours later, once the re-walk has put any new games in the log: the
  // play sweep is reopened and fills plays for the games it has not seen.
  { id: 'mlb2026-final-plays', sport: 'mlb', season: 2026, at: Date.parse('2026-10-30T16:00:00Z'), plays: true },
  // WNBA 2026's last sweep: 9am Eastern on Sunday 1 November (EST by then).
  { id: 'wnba2026-final', sport: 'wnba', season: 2026, at: Date.parse('2026-11-01T14:00:00Z'), walk: true },
  { id: 'wnba2026-final-plays', sport: 'wnba', season: 2026, at: Date.parse('2026-11-01T16:00:00Z'), plays: true },
  // NFL 2026 catch-up: Sunday 1 November was never pulled. Re-walk now, plays two hours later.
  { id: 'nfl2026-catchup-1103', sport: 'nfl', season: 2026, at: Date.parse('2026-11-04T05:30:00Z'), walk: true },
  { id: 'nfl2026-catchup-1103-plays', sport: 'nfl', season: 2026, at: Date.parse('2026-11-04T07:30:00Z'), plays: true },
  // CFB 2026 catch-up: Saturday 31 October's games, behind the daily sweeps.
  { id: 'cfb2026-catchup-1103', sport: 'ncaaf', season: 2026, at: Date.parse('2026-11-04T07:20:00Z'), walk: true },
  { id: 'cfb2026-catchup-1103-plays', sport: 'ncaaf', season: 2026, at: Date.parse('2026-11-04T09:20:00Z'), plays: true },
  // CFB 2026 stopped at Oct 24: re-walk now with the whole season in the window (no "since last sweep" cut), plays after.
  { id: 'cfb2026-full-1104', sport: 'ncaaf', season: 2026, at: Date.parse('2026-11-04T10:40:00Z'), walk: true, full: true },
  // The by-player tables were built before the catch-ups landed: drop them so they're built again.
  { id: 'glsnap-drop-1104', sport: 'ncaaf', season: 2026, at: Date.parse('2026-11-04T12:50:00Z'), snaps: ['ncaaf:2026', 'nfl:2026', 'ncaam:2027', 'nba:2027'] },
  // Scans borrowed the collector's account for a while and got it rate-limited, so today's game-log walks were set aside: take them back.
  { id: 'unstick-1104', sport: 'ncaam', season: 2027, at: Date.parse('2026-11-04T17:25:00Z'), unstick: true },
  { id: 'unstick-1104b', sport: 'ncaam', season: 2027, at: Date.parse('2026-11-04T17:30:00Z'), unstick: true },
  { id: 'cfb2026-full-1104-plays', sport: 'ncaaf', season: 2026, at: Date.parse('2026-11-04T14:40:00Z'), plays: true }
];
const ONE_OFF_KEY = 'queue_oneoff_v1';
const PACE_CLEAR_ONCE = 'queue_pace_clear_1103';
const PLAYS_DUE_KEY = 'plays_due_v1';
const PLAYS_AFTER_SWEEP_MS = 2 * 3600000;
const RESCAN_KEY = 'queue_rescan_v1';

// The time in New York, which keeps the sweeps at 9am Eastern across the
// clock change.
function easternNow() {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', weekday: 'short' });
  const o = Object.fromEntries(f.formatToParts(new Date()).map(x => [x.type, x.value]));
  const days = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return { day: days[o.weekday], hour: Number(o.hour) % 24, stamp: `${o.year}-${o.month}-${o.day}` };
}

async function weeklyRescan(env) {
  // One-off: rebuild the game-data season list at 1am and 6am Alaska (2026-11-04) so CBB 2026-27 shows up once collected.
  for (const [id, at] of [['gl_list_rebuild_1', Date.parse('2026-11-04T10:00:00Z')], ['gl_list_rebuild_2', Date.parse('2026-11-04T15:00:00Z')]]) {
    try { if (Date.now() >= at && !(await env.RATEBOARD_KV.get(id))) { await env.RATEBOARD_KV.put(id, '1'); await env.RATEBOARD_KV.delete('list_glseasons_v1'); } } catch (e) {}
  }
  // One-off (2026-11-03): drop whatever rest the queue was holding so CBB/NFL start now.
  try { if (!(await env.RATEBOARD_KV.get(PACE_CLEAR_ONCE))) { await env.RATEBOARD_KV.put(PACE_CLEAR_ONCE, '1'); await env.RATEBOARD_KV.put('queue_pace_v1', JSON.stringify({ lastJob: 'nfl:2026', holdUntil: 0 })); } } catch (e) {}
  // Pack data for a swept season: its plays reopen once the sweep has had
  // time to put the new games in the log.
  {
    let due = {};
    try { due = JSON.parse((await env.RATEBOARD_KV.get(PLAYS_DUE_KEY)) || '{}') || {}; } catch (e) {}
    const ready = Object.keys(due).filter(k => Date.now() >= due[k]);
    if (ready.length) {
      for (const k of ready) {
        const [sp, se] = k.split(':');
        try { await env.RATEBOARD_KV.delete(sweptKey(sp, Number(se))); } catch (e) {}
        delete due[k];
      }
      try { await env.RATEBOARD_KV.put(PLAYS_DUE_KEY, JSON.stringify(due)); } catch (e) {}
    }
  }
  let ran = {};
  try { ran = JSON.parse((await env.RATEBOARD_KV.get(ONE_OFF_KEY)) || '{}') || {}; } catch (e) {}
  for (const job of ONE_OFF_RESCANS) {
    if (Date.now() < job.at || ran[job.id]) continue;
    if (job.walk) await forgetWalk(env, job.sport, job.season);
    for (const j of (job.snaps || [])) { try { await env.RATEBOARD_KV.delete(`glsnap_v1_${j}`); } catch (e) {} }
    if (job.unstick) { try { const st = JSON.parse((await env.RATEBOARD_KV.get('queue_stuck_v1')) || '{}') || {}; st.skip = {}; st.tag = ''; st.n = 0; st.progress = null; await env.RATEBOARD_KV.put('queue_stuck_v1', JSON.stringify(st)); } catch (e) {} }
    if (job.full) {
      try { await env.RATEBOARD_KV.delete(`gl_through_${job.sport}_${job.season}`); } catch (e) {}
      try { await env.RATEBOARD_KV.put(`gl_window_${job.sport}_${job.season}`, JSON.stringify({ from: null, to: etYesterday(), at: Date.now() })); } catch (e) {}
    }
    if (job.plays) {
      try { await env.RATEBOARD_KV.delete(sweptKey(job.sport, job.season)); } catch (e) {}
    }
    ran[job.id] = new Date().toISOString();
    try { await env.RATEBOARD_KV.put(ONE_OFF_KEY, JSON.stringify(ran)); } catch (e) {}
    return `${job.sport} ${job.season} (${job.id})`;
  }
  const now = easternNow();
  if (now.hour < SWEEP_HOUR_ET) return null;
  let seen = {};
  try { seen = JSON.parse((await env.RATEBOARD_KV.get(RESCAN_KEY)) || '{}') || {}; } catch (e) {}
  for (const x of SWEEPS) {
    if (!x.days.includes(now.day)) continue;
    if (x.from && now.stamp < x.from) continue;
    const k = `${x.sport}:${x.season}`;
    if (seen[k] === now.stamp) continue;    // already swept today
    await forgetWalk(env, x.sport, x.season);
    if (PLAYS_SPORTS.some(p => p.sport === x.sport && p.season === x.season)) {
      let due = {};
      try { due = JSON.parse((await env.RATEBOARD_KV.get(PLAYS_DUE_KEY)) || '{}') || {}; } catch (e) {}
      due[k] = Date.now() + PLAYS_AFTER_SWEEP_MS;
      try { await env.RATEBOARD_KV.put(PLAYS_DUE_KEY, JSON.stringify(due)); } catch (e) {}
    }
    seen[k] = now.stamp;
    try { await env.RATEBOARD_KV.put(RESCAN_KEY, JSON.stringify(seen)); } catch (e) {}
    return `${x.sport} ${x.season}`;
  }
  return null;
}

/* Season lists (which sport-seasons hold data) are grouped over whole tables,
   and they were asked for on every board load - the single most expensive
   read on the bill. They change only when collection adds a season, so each
   is kept in KV and rebuilt at most every few hours by one request in the
   background while everyone else gets the saved copy. */
async function savedList(env, waitUntil, key, maxAgeMs, build) {
  let c = null;
  try { c = JSON.parse((await env.RATEBOARD_KV.get(key)) || 'null'); } catch (e) {}
  const fresh = c && c.at && Date.now() - c.at < maxAgeMs;
  if (c && c.body && fresh) return c.body;
  const lock = key + '_lock';
  let locked = null;
  try { locked = await env.RATEBOARD_KV.get(lock); } catch (e) {}
  const rebuild = async () => {
    try { await env.RATEBOARD_KV.put(lock, '1', { expirationTtl: 600 }); } catch (e) {}
    const body = await build();
    if (body) { try { await env.RATEBOARD_KV.put(key, JSON.stringify({ at: Date.now(), body })); } catch (e) {} }
    return body;
  };
  if (c && c.body) {
    if (!locked && waitUntil) { try { waitUntil(rebuild().catch(() => {})); } catch (e) {} }
    return c.body;
  }
  if (locked) return null;
  return rebuild();
}

async function handleGet({ request, env, waitUntil }) {
  // Admin: the slow and failing database calls the recorder caught.
  if (new URL(request.url).searchParams.get('dbslow') === '1') return json({ calls: await readSlow(env) });
  // Admin: member counts - active now/today/week/month, new, total.
  if (new URL(request.url).searchParams.get('userstats') != null) return json(await userStats(env));
  // Admin: the background jobs' database use against their daily budget.
  if (new URL(request.url).searchParams.get('jobuse') != null) return json({ cap: capNow(), today: await jobUse(env), days: await jobHistory(env, 14) });
  // Admin: rows read and written today, by request type and statement.
  if (new URL(request.url).searchParams.get('dbuse') != null) return json({ day: new URL(request.url).searchParams.get('dbuse') || new Date().toISOString().slice(0, 10), use: await readUse(env, new URL(request.url).searchParams.get('dbuse') || undefined) });
  const auth = env.RS_AUTH_TOKEN;
  if (!auth) return json({ error: 'RS_AUTH_TOKEN is not set on this deployment' }, 500);

  const url    = new URL(request.url);
  const sport  = (url.searchParams.get('sport') || 'ncaam').toLowerCase();
  const season = (url.searchParams.get('season') || '2026').replace(/[^0-9]/g, '');
  const section = (url.searchParams.get('section') || 'earningstotal').toLowerCase();
  if (!SPORTS.has(sport))     return json({ error: `sport not allowed: ${sport}` }, 400);
  if (!SECTIONS.has(section)) return json({ error: `section not allowed: ${section}` }, 400);
  if (!season)                return json({ error: 'bad season' }, 400);

  const page = before =>
    `https://web.realapp.com/userpassshop/${sport}/season/${season}/entity/player/section/${section}?before=${before}`;

  // Walk the marketplace a slice at a time, keeping the place in KV so the
  // next tick carries on. Same shape as the game log collector.
  // Collect plays. Two sources, same table, deduped on the play id: each
  // player's top plays for the season, and the tail of each game.
  /* Golf plays from the hole view (Dennis, 2026-12-04: "add golf pack data and tags"). A golf game's feed only has
     about 45 highlights, but /playgroup?playGroupId=1xx gives every player's play on hole xx in every round - the
     whole pool a pack draws from. One tournament (18 calls) a call, seasons newest first from 2026 back to 2014; once
     all are done the two newest 2026 tournaments are read again every 6 hours. Runs on the bot account (golfHoleLane). */
  if (url.searchParams.get('plays') === 'golfholes') {
  // A tournament is over 5 days after its first day (Thursday start, Sunday finish, a day for a Monday playoff).
  const golfDone = d => !!d && Date.parse(String(d).slice(0, 10) + 'T00:00:00Z') + 5 * 86400000 < Date.now();

    const db = env.RATEBOARD_DB; if (!db) return json({ error: 'no database binding' }, 503);
    await playsReady(db);
    const SEAS = [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015, 2014], K = 'golfholes_v1';
    let st = {}; try { st = JSON.parse((await env.RATEBOARD_KV.get(K)) || '{}') || {}; } catch (e) {}
    st.si = st.si || 0; st.after = st.after || 0;
    let season, gameId = null, day = null;
    if (st.si < SEAS.length) {
      season = SEAS[st.si];
      const r = await db.prepare("SELECT gameId AS g, MIN(day) AS d FROM gamelog WHERE sport='golf' AND season=? AND gameId > ? GROUP BY gameId ORDER BY gameId LIMIT 1").bind(season, st.after).first().catch(() => null);
      if (!r) { try { await db.prepare('UPDATE pack_snap SET at = 0 WHERE sport=? AND season=? AND body IS NOT NULL').bind('golf', season).run(); } catch (e) {}
        st.si++; st.after = 0; await env.RATEBOARD_KV.put(K, JSON.stringify(st)); return json({ season, seasonDone: true }); }
      gameId = Number(r.g); day = r.d;
      // No live tournaments (Dennis, 2026-12-04): one still being played is passed over and read once it's finished.
      if (!golfDone(day)) { st.after = gameId; await env.RATEBOARD_KV.put(K, JSON.stringify(st)); return json({ season, gameId, skipped: 'still being played' }); }
    } else {
      // All done: every 6 hours, any finished tournament with no plays yet (the week's event once it's over).
      if (Date.now() - (st.re || 0) < 6 * 3600000 && !(st.reQ || []).length) return json({ idle: true });
      if (!(st.reQ || []).length) { st.re = Date.now();
        const rs = (await db.prepare("SELECT g.gameId AS g, MIN(g.day) AS d FROM gamelog g WHERE g.sport='golf' AND g.season=2026 AND NOT EXISTS (SELECT 1 FROM plays p WHERE p.sport='golf' AND p.season=2026 AND p.gameId=g.gameId) GROUP BY g.gameId").all().catch(() => ({ results: [] }))).results || [];
        st.reQ = rs.filter(x => golfDone(x.d)).map(x => Number(x.g)); }
      gameId = st.reQ.shift(); season = 2026;
      if (!gameId) { await env.RATEBOARD_KV.put(K, JSON.stringify(st)); return json({ idle: true }); }
      const r = await db.prepare("SELECT MIN(day) AS d FROM gamelog WHERE sport='golf' AND gameId=?").bind(gameId).first().catch(() => null); day = r && r.d;
    }
    const names = new Map(((await db.prepare("SELECT playerId AS i, MAX(player) AS n FROM gamelog WHERE sport='golf' AND gameId=? GROUP BY playerId").bind(gameId).all().catch(() => ({ results: [] }))).results || []).map(x => [Number(x.i), x.n]));
    const stmt = playStmt(db); let stored = 0, got = 0, fails = 0;
    for (let h = 1; h <= 18; h += 3) {
      const res = await Promise.all([h, h + 1, h + 2].map(hole => rsGet(`https://web.realapp.com/playgroup?gameId=${gameId}&playGroupId=${100 + hole}&sortBy=sequence&sport=golf`, auth).then(d => d, e => { fails++; return null; })));
      const batch = [];
      for (const d of res) for (const r of ((d && d.plays) || [])) {
        if (!r || !r.id) continue; got++;
        const nm = names.get(Number(r.primaryPlayerId));
        batch.push(playBind(stmt, { ...r, season, day: r.day || (day ? String(day).slice(0, 10) : null), seasonType: r.seasonType || 'regularseason', label: r.type, primaryPlayer: r.primaryPlayer || (nm ? { firstName: nm } : null) }, 'golf', season));
      }
      for (let i = 0; i < batch.length; i += 250) { try { await db.batch(batch.slice(i, i + 250)); stored += Math.min(250, batch.length - i); } catch (e) {} }
      await sleep(400);
    }
    if (fails >= 6) return json({ season, gameId, fails, note: 'Real refused - this game is tried again next time' });
    if (st.si < SEAS.length) st.after = gameId;
    // Pack data's saved copy of the season is rebuilt on its next view.
    if (stored) { try { await db.prepare('UPDATE pack_snap SET at = 0 WHERE sport=? AND season=?').bind('golf', season).run(); } catch (e) {} }
    st.last = { at: Date.now(), season, gameId, got, stored }; st.n = (st.n || 0) + 1;
    await env.RATEBOARD_KV.put(K, JSON.stringify(st));
    return json({ season, gameId, got, stored });
  }

  if (url.searchParams.get('plays') === 'collect') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    const from = url.searchParams.get('from') === 'games' ? 'games' : 'players';
    await playsReady(db);
    const key = `${PLAYS_CURSOR}:${from}:${sport}:${season}`;
    let after = 0;
    try { after = Number(await env.RATEBOARD_KV.get(key)) || 0; } catch (e) {}
    // reset=1 sends the walk back to the start, for when the feed behind it
    // changes and everything collected before is worth re-reading.
    if (url.searchParams.get('reset') === '1') {
      after = 0;
      try { await env.RATEBOARD_KV.put(key, '0'); } catch (e) {}
    }
    // Jump the walk to a point, for picking up only the newest games.
    const afterArg = url.searchParams.get('after');
    if (afterArg != null && /^\d+$/.test(afterArg)) {
      after = Number(afterArg);
      try { await env.RATEBOARD_KV.put(key, String(after)); } catch (e) {}
    }

    // Both lists come from the game log, which already knows every player and
    // every game of a season.
    const q = from === 'games'
      ? `SELECT DISTINCT gameId AS n FROM gamelog WHERE sport=? AND season=? AND gameId > ?
           ORDER BY gameId LIMIT ?`
      : `SELECT DISTINCT playerId AS n FROM gamelog WHERE sport=? AND season=? AND playerId > ?
           ORDER BY playerId LIMIT ?`;
    let ids = [];
    try {
      const r = await db.prepare(q).bind(sport, Number(season), after,
                     from === 'games' ? gamesPerTick(sport) : PLAYS_PER_TICK).all();
      ids = (r.results || []).map(x => Number(x.n)).filter(Boolean);
    } catch (e) { return json({ error: 'could not read the game log', detail: String((e && e.message) || e) }, 503); }

    if (!ids.length) {
      try { await env.RATEBOARD_KV.put(key, '0'); } catch (e) {}
      /* The walk only ever goes forward, so a game that reached the log after
         the cursor passed its id was never collected - and a finished season
         is never walked again, so it would stay missing for good. Before
         calling a season done, look for those and take them. */
      let left = 0;
      if (from === 'games') {
        try {
          const r = await db.prepare(
            `SELECT COUNT(*) AS n FROM (
               SELECT DISTINCT g.gameId AS id FROM gamelog g
                WHERE g.sport=?1 AND g.season=?2
                  AND g.seasonType IN (${seasonTypeSql(sport)})
                  AND NOT EXISTS (SELECT 1 FROM plays p
                                   WHERE p.sport=?1 AND p.season=?2 AND p.gameId=g.gameId)
                LIMIT 500)`).bind(sport, Number(season)).first();
          left = Number((r && r.n) || 0);
        } catch (e) {}
      }
      /* Take the games the cursor walked past, once, and then call the season
         done either way. Some games can never be filled - an exhibition whose
         plays Real files under a season type this sport does not collect -
         and trying again means lapping, resetting the cursor and re-walking
         the whole season to arrive back at the same gap. That is not slow
         collecting, it is no collecting at all, with everything queued behind
         it waiting. Whatever is still missing afterwards is reported by
         ?plays=gaps and can be filled on demand. */
      if (left) {
        const u = new URL(url);
        u.search = `?plays=gaps&sport=${sport}&season=${season}&fill=1&n=40`;
        try { await handleGet({ request: new Request(u.toString(), request), env }); } catch (e) {}
      }
      // A completed season needs one pass, not endless ones.
      // Mark it lapped whether or not it is a rolling season: a rolling one
      // still needs revisiting for new games, just far less often than a
      // season being filled for the first time.
      try { await env.RATEBOARD_KV.put(sweptKey(sport, season), '1'); } catch (e) {}
      // New plays landed: the saved pack copy is rebuilt once, on its next view.
      try { await db.prepare('UPDATE pack_snap SET at = 0 WHERE sport=? AND season=? AND body IS NOT NULL').bind(sport, Number(season)).run(); } catch (e) {}
      return json({ sport, season, from, lap: true, done: 0, stored: 0, gapsLeft: left });
    }

    const stmt = playStmt(db);
    let stored = 0, asked = 0;
    /* Fetched a few at a time rather than one after another. A game's feed is
       most of the wait - about four tenths of a second of it - and nothing in
       one game depends on another, so they are asked for together and the
       rows written as each group comes back. */
    const urlFor = id => from === 'games'
      ? `https://web.realapp.com/games/${id}/sport/${sport}/feed?version=2&view=all&viewFrame=default`
      : `https://web.realapp.com/players/${id}/sport/${sport}/plays/top?limit=50&viewFrame=season`;
    const groups = [];
    for (let i = 0; i < ids.length; i += FETCH_AT_ONCE) {
      groups.push(ids.slice(i, i + FETCH_AT_ONCE));
    }
    for (const group of groups) {
      const got = await Promise.all(group.map(id =>
        rsGet(urlFor(id), auth).then(d => d, () => null)));
      const batch = [];
      for (const d of got) {
        if (!d) continue;
        asked++;
        const rows = Array.isArray(d && d.plays) ? d.plays : rowsOf(d);
        for (const r of rows) {
          if (!r || !r.id || !Number.isFinite(Number(r.id))) continue;
          if (!keepsPlays(sport, r.seasonType)) continue;
          batch.push(playBind(stmt, r, sport, season));
        }
      }
      /* Chunked, and the count is what actually landed. An unchunked batch
         meant a single row D1 would not take threw the whole game away, and
         the empty catch then reported it as stored. */
      for (let i = 0; i < batch.length; i += 250) {
        const part = batch.slice(i, i + 250);
        try { await db.batch(part); stored += part.length; } catch (e) {}
      }
      await sleep(15);
    }
    after = ids[ids.length - 1];
    try { await env.RATEBOARD_KV.put(key, String(after)); } catch (e) {}
    let held = 0;
    try {
      const h = await db.prepare('SELECT COUNT(*) AS n FROM plays WHERE sport=? AND season=?')
        .bind(sport, Number(season)).first();
      held = Number((h && h.n) || 0);
    } catch (e) {}
    return json({ sport, season, from, asked, stored, held, nextAfter: after, lap: false });
  }

  // The tag dictionary. Plays carry tag ids but nothing that says what a tag
  // is or what rarity it carries - cards do, in traits[], so a handful of
  // marketplace cards fills the table in.
  /* Read Real's own tag dictionary and write every id and name into the tag
     table. The marketplace harvest only ever meets a tag that someone has
     listed, which is why the top-end ones stayed nameless for so long; this
     asks for the whole list instead. Rarities already learnt are left alone -
     this fills in names, not numbers. */
  if (url.searchParams.get('plays') === 'tagseed' || url.searchParams.get('tags') === 'seed') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    await playsReady(db);
    let tags = [];
    try {
      const d = await rsGet(`https://web.realapp.com/tagsearch/${sport}?type=tags`, auth);
      tags = Array.isArray(d && d.tags) ? d.tags : rowsOf(d);
    } catch (e) {
      return json({ error: 'tagsearch failed', detail: String((e && e.message) || e) }, 502);
    }
    const stmt = db.prepare(
      `INSERT INTO tags (id, sport, label, hash, kind, rarity, seenAt) VALUES (?,?,?,?,?,NULL,?)
       ON CONFLICT(id, sport) DO UPDATE SET label=excluded.label,
         hash=excluded.hash, kind=excluded.kind, seenAt=excluded.seenAt`);
    const batch = [];
    const kinds = {};
    for (const t of tags) {
      if (!t || t.id == null) continue;
      kinds[t.type || 'unknown'] = (kinds[t.type || 'unknown'] || 0) + 1;
      batch.push(stmt.bind(Number(t.id), sport, t.label || t.name || null,
                           t.hashTag || null, t.type || null, Date.now()));
    }
    for (let i = 0; i < batch.length; i += 200) {
      try { await db.batch(batch.slice(i, i + 200)); } catch (e) {}
    }
    return json({ sport, named: batch.length, kinds });
  }

  if (url.searchParams.get('plays') === 'tags') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    await playsReady(db);
    // The top-end tags only sit on top-end cards, so the harvest can be
    // pointed straight at them instead of waiting for one to drift past.
    const rarityFilter = String(url.searchParams.get('rarity') || 'all')
      .replace(/[^a-z0-9]/gi, '').slice(0, 20) || 'all';
    const baseSweep = () => rarityFilter === 'all';
    const stmt = db.prepare(baseSweep()
      // The base is the tag's floor: a play's context only ever raises it, so
      // the lowest reading ever seen is the one that is not context-inflated.
      ? `INSERT INTO tags (id, sport, label, rarity, seenAt) VALUES (?,?,?,?,?)
         ON CONFLICT(id, sport) DO UPDATE SET label=excluded.label,
           rarity=MIN(COALESCE(tags.rarity, 99), COALESCE(excluded.rarity, 99)),
           altRarity = CASE WHEN tags.rarity = excluded.rarity THEN tags.altRarity
             ELSE TRIM(COALESCE(tags.altRarity, '') || ',' || CAST(excluded.rarity AS TEXT), ',') END,
           seenAt=excluded.seenAt`
      // Targeted sweeps exist to learn a rare tag's id and name. Their rarity
      // reading is that card's context, not the tag's base, so it is not kept.
      : `INSERT INTO tags (id, sport, label, rarity, seenAt) VALUES (?,?,?,NULL,?)
         ON CONFLICT(id, sport) DO UPDATE SET label=excluded.label,
           seenAt=excluded.seenAt`);
    if (url.searchParams.get('clear') === '1') {
      try { await db.prepare('UPDATE tags SET rarity=NULL WHERE sport=?').bind(sport).run(); }
      catch (e) {}
      return json({ sport, clearedTagRarities: true });
    }
    let cursor = new Date().toISOString(), found = 0, pages = 0;
    for (let i = 0; i < 12; i++) {
      const u = `https://web.realapp.com/cardmarketplacelistings`
        + `?beforeEndsAt=${encodeURIComponent(cursor)}&cohort=all&listingType=card`
        + `&offset=0&prestige=all&rarity=${encodeURIComponent(rarityFilter)}`
        + `&season=${season}&sport=${sport}`;
      let rows;
      try { rows = rowsOf(await rsGet(u, auth)); } catch (e) { break; }
      pages++;
      if (!rows.length) break;
      const batch = [], seen = new Set();
      for (const r of rows) {
        for (const t of ((r.card && r.card.traits) || [])) {
          if (!t || t.id == null || seen.has(t.id)) continue;
          seen.add(t.id);
          batch.push(baseSweep()
            ? stmt.bind(Number(t.id), sport, t.label || null,
                        t.rarity == null ? null : Number(t.rarity), Date.now())
            : stmt.bind(Number(t.id), sport, t.label || null, Date.now()));
        }
      }
      if (batch.length) { try { await db.batch(batch); found += batch.length; } catch (e) {} }
      const last = rows[rows.length - 1];
      if (!last || !last.endsAt || last.endsAt === cursor) break;
      cursor = last.endsAt;
      await sleep(40);
    }
    let held = 0, byRarity = {};
    try {
      const h = await db.prepare('SELECT rarity, COUNT(*) AS n FROM tags WHERE sport=? GROUP BY rarity')
        .bind(sport).all();
      for (const row of (h.results || [])) { byRarity[row.rarity] = Number(row.n); held += Number(row.n); }
    } catch (e) {}
    const haveK = new Set();
    try {
      const t2 = await db.prepare('SELECT label FROM tags WHERE sport=?').bind(sport).all();
      for (const r of (t2.results || [])) haveK.add(tagKey(r.label));
    } catch (e) {}
    return json({ sport, season, rarity: rarityFilter, pages, written: found,
      tagsHeld: held, byRarity,
      missingRuleTags: Object.keys(rulesFor(sport)).filter(k => !haveK.has(k)) });
  }

  // Find a game id from the log by day, to check one game by hand.
  /* Find a play by day and name and spell out its tags, naming any whose id
     the tag table does not know. This is how a tag that never shows up in a
     listing gets identified: from one play that carries it. */
  if (url.searchParams.get('plays') === 'findplay') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    await playsReady(db);
    const day = String(url.searchParams.get('day') || '').slice(0, 10);
    const gid = String(url.searchParams.get('gameId') || '').replace(/[^0-9]/g, '');
    const q = String(url.searchParams.get('q') || '').slice(0, 60);
    // Back seasons were collected before the day column was filled, so a game
    // id has to work as well as a date.
    if (!gid && !/^\d{4}-\d{2}-\d{2}$/.test(day))
      return json({ error: 'need a gameId, or a day as YYYY-MM-DD' }, 400);
    const known = new Map();
    try {
      const t = await db.prepare('SELECT id, label, rarity FROM tags WHERE sport=?').bind(sport).all();
      for (const r of (t.results || [])) known.set(Number(r.id), { label: r.label, rarity: r.rarity });
    } catch (e) {}
    let rows = [];
    try {
      const r = await db.prepare(
        `SELECT id, day, clock, period, label, type, subType, cat, value, rarity,
                player, player2, tags
           FROM plays WHERE sport=?1 AND tags IS NOT NULL
            AND (?5 = '' OR gameId = CAST(?5 AS INTEGER))
            AND (?5 <> '' OR day = ?2)
            AND (?3 = '' OR COALESCE(player,'') LIKE ?4 OR COALESCE(player2,'') LIKE ?4)
          ORDER BY id LIMIT 300`).bind(sport, day, q, `%${q}%`, gid).all();
      rows = r.results || [];
    } catch (e) { return json({ error: 'could not read plays', detail: String((e && e.message) || e) }, 503); }
    const unknownIds = new Set();
    const out = rows.map(r => {
      const tags = String(r.tags || '').split(',').filter(Boolean).map(x => {
        const id = Number(x), k = known.get(id);
        if (!k) unknownIds.add(id);
        return { id, label: k ? k.label : null, rarity: k ? k.rarity : null };
      });
      return { id: r.id, period: r.period, clock: r.clock, label: r.label,
               type: r.type, subType: r.subType, cat: r.cat, value: r.value,
               scored: r.rarity, player: r.player, player2: r.player2, tags };
    });
    return json({ sport, season, day, gameId: gid || null, q, plays: out, unknownTagIds: [...unknownIds] });
  }

  if (url.searchParams.get('plays') === 'findgame') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    const day = String(url.searchParams.get('day') || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return json({ error: 'day must be YYYY-MM-DD' }, 400);
    try {
      const r = await db.prepare(
        `SELECT DISTINCT gameId, day, team, opponent, seasonType FROM gamelog
          WHERE sport=? AND season=? AND day=? ORDER BY gameId`)
        .bind(sport, Number(season), day).all();
      return json({ day, games: r.results || [] });
    } catch (e) { return json({ error: 'could not read the game log' }, 503); }
  }

  // Collect named games directly, regardless of whether the game log has
  // caught up to them. The sweep walks the log; this does not.
  if (url.searchParams.get('plays') === 'game') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    await playsReady(db);
    const ids = String(url.searchParams.get('gameId') || '')
      .split(',').map(x => x.trim()).filter(x => /^\d+$/.test(x)).slice(0, 12);
    if (!ids.length) return json({ error: 'gameId required' }, 400);
    // Clearing first means a game collected from the old, thinner endpoint is
    // replaced rather than merged with its own stale rows.
    if (url.searchParams.get('fresh') === '1') {
      for (const g of ids) {
        try { await db.prepare('DELETE FROM plays WHERE sport=? AND gameId=?')
          .bind(sport, Number(g)).run(); } catch (e) {}
      }
    }
    const stmt = playStmt(db);
    const out = [];
    for (const id of ids) {
      let d;
      try {
        d = await rsGet(`https://web.realapp.com/games/${id}/sport/${sport}`
          + `/feed?version=2&view=all&viewFrame=default`, auth);
      } catch (e) { out.push({ gameId: id, error: 'could not fetch' }); continue; }
      const rows = Array.isArray(d && d.plays) ? d.plays : rowsOf(d);
      const batch = [];
      for (const r of rows) {
        if (!r || !r.id || !Number.isFinite(Number(r.id))) continue;
        if (!keepsPlays(sport, r.seasonType)) continue;
        batch.push(playBind(stmt, r, sport, season));
      }
      let wrote = 0;
      for (let i = 0; i < batch.length; i += 100) {
        const part = batch.slice(i, i + 100);
        try { await db.batch(part); wrote += part.length; } catch (e) {}
      }
      out.push({ gameId: id, returned: rows.length, stored: wrote });
      await sleep(40);
    }
    return json({ sport, season, games: out });
  }

  // Only the seasons that actually hold plays, so the tab can offer those
  // and nothing else.
  /* The whole tag dictionary, with what each tag is worth on each kind of
     play. A tag's rarity is not one number: the harvested base is what the
     marketplace showed, and the rules override it per family. Both are
     reported so a wrong-looking card can be traced to whichever one set it. */
  if (url.searchParams.get('plays') === 'tagboard') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    await playsReady(db);
    const FAMS = ['rush', 'pass', 'td', 'fg', 'def'];
    try {
      const r = await db.prepare(
        `SELECT id, sport, label, rarity, altRarity FROM tags ORDER BY sport, label`).all();
      const rows = (r.results || []).map(t => {
        const key = tagKey(t.label);
        const rule = rulesFor(t.sport)[key] || null;
        const base = t.rarity == null ? null : Number(t.rarity);
        const out = {
          id: t.id, sport: t.sport, label: t.label, key,
          base, ruled: !!rule,
          // Every reading ever seen for this tag, which is how a contextual
          // tag gives itself away.
          seen: t.altRarity ? [...new Set(String(t.altRarity).split(',')
            .map(x => Number(x)).filter(Boolean))].sort() : []
        };
        let top = base || 0;
        for (const f of FAMS) {
          const v = rule ? (rule[f] != null ? rule[f] : rule['*']) : null;
          out[f] = v != null ? v : base;
          if (out[f] != null) top = Math.max(top, out[f]);
        }
        out.top = top || null;
        return out;
      });
      const bySport = {};
      for (const x of rows) bySport[x.sport] = (bySport[x.sport] || 0) + 1;
      // Rules naming a tag whose id has never been seen cannot fire at all.
      const have = new Set(rows.map(x => x.key));
      return json({ rows, bySport, families: FAMS,
        unresolvedRules: [...new Set(Object.keys(RULES_NFL)
          .concat(Object.keys(RULES_NCAAF), Object.keys(RULES_MLB)))]
          .filter(k => !have.has(k)) });
    } catch (e) {
      return json({ error: 'could not read the tags', detail: String((e && e.message) || e) }, 503);
    }
  }

  /* Walk players out of the game log and keep every box score they have for
     the season. One request per player covers their whole season, so this is
     far cheaper per row than the play sweep. */
  if (url.searchParams.get('perf') === 'collect') {
    /* (see perfStatements below - the game-log walk now writes these too) */
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    await perfReady(db);
    const key = `${PERF_CURSOR}:${sport}:${season}`;
    let after = 0;
    try { after = Number(await env.RATEBOARD_KV.get(key)) || 0; } catch (e) {}
    if (url.searchParams.get('reset') === '1') {
      after = 0;
      try { await env.RATEBOARD_KV.put(key, '0'); } catch (e) {}
    }
    let ids = [];
    try {
      const r = await db.prepare(
        `SELECT DISTINCT playerId AS n FROM gamelog WHERE sport=? AND season=? AND playerId > ?
           ORDER BY playerId LIMIT ?`).bind(sport, Number(season), after, Math.min(PERF_PER_TICK, Number(url.searchParams.get('limit')) || PERF_PER_TICK)).all();
      ids = (r.results || []).map(x => Number(x.n)).filter(Boolean);
    } catch (e) { return json({ error: 'could not read the game log' }, 503); }
    if (!ids.length) {
      try { await env.RATEBOARD_KV.put(key, '0'); } catch (e) {}
      // Lapped: every player in the game log has been asked for this season.
      // The flag retires it from the cron so the next season gets the ticks.
      try { await env.RATEBOARD_KV.put(perfDoneKey(sport, season), '1'); } catch (e) {}
      try { const pk = `perf_prog_v1_${sport}_${season}`, pg = JSON.parse((await env.RATEBOARD_KV.get(pk)) || 'null') || {}; pg.done = pg.total || pg.done; pg.at = Date.now(); await env.RATEBOARD_KV.put(pk, JSON.stringify(pg)); } catch (e) {}
      return json({ sport, season, lap: true, stored: 0 });
    }
    const stmt = db.prepare(
      `INSERT INTO performances (id, sport, season, playerId, player, gameId, day,
         seasonType, teamId, oppTeamId, team, opponent, value, rarity, tags, stats,
         played, started, seenAt)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET value=excluded.value, tags=excluded.tags,
         stats=excluded.stats, day=excluded.day, seenAt=excluded.seenAt
       WHERE performances.value IS NOT excluded.value OR performances.tags IS NOT excluded.tags
         OR performances.stats IS NOT excluded.stats OR performances.day IS NOT excluded.day`);
    let stored = 0, asked = 0, withTags = 0;
    for (const id of ids) {
      let d;
      try {
        d = await rsGet(`https://web.realapp.com/players/${id}/sport/${sport}`
          + `/seasonfeed?limit=80&season=${season}&view=recent&viewFrame=default`, auth);
      } catch (e) { continue; }
      asked++;
      const batch = [];
      for (const r of ((d && d.playerBoxScores) || [])) {
        if (!r || r.id == null) continue;
        if (!keepsPlays(sport, r.seasonType)) continue;
        const tg = [].concat(r.performanceTags || [], r.performanceTagsManual || [])
          .map(x => (x && x.id != null) ? Number(x.id) : Number(x))
          .filter(n => Number.isFinite(n));
        if (tg.length) withTags++;
        batch.push(stmt.bind(
          Number(r.id), sport, Number(r.season || season),
          r.playerId == null ? null : Number(r.playerId), playName(r.player),
          r.gameId == null ? null : Number(r.gameId), r.day || null, r.seasonType || null,
          r.teamId == null ? null : Number(r.teamId),
          r.opponentTeamId == null ? null : Number(r.opponentTeamId),
          (r.team && r.team.key) || null, (r.awayTeam && r.awayTeam.key) || null,
          r.value == null ? null : Math.abs(Number(r.value)),
          null,
          tg.length ? tg.join(',') : null,
          r.topStats ? JSON.stringify(r.topStats).slice(0, 900) : null,
          r.played ? 1 : 0, r.started ? 1 : 0, Date.now()));
      }
      for (let i = 0; i < batch.length; i += 200) {
        try { await db.batch(batch.slice(i, i + 200)); stored += batch.slice(i, i + 200).length; }
        catch (e) {}
      }
      await sleep(30);
    }
    after = ids[ids.length - 1];
    try { await env.RATEBOARD_KV.put(key, String(after)); } catch (e) {}
    // Progress for the admin page (2026-11-09): players asked so far, and the season's total.
    try { const pk = `perf_prog_v1_${sport}_${season}`; let pg = JSON.parse((await env.RATEBOARD_KV.get(pk)) || 'null');
      if (!pg) { const t = await db.prepare('SELECT COUNT(DISTINCT playerId) AS n FROM gamelog WHERE sport=? AND season=?').bind(sport, Number(season)).first();
        const d = await db.prepare('SELECT COUNT(DISTINCT playerId) AS n FROM gamelog WHERE sport=? AND season=? AND playerId <= ?').bind(sport, Number(season), after).first();
        pg = { total: Number(t && t.n) || 0, done: Number(d && d.n) || 0 }; }
      else pg.done += ids.length;
      pg.at = Date.now(); await env.RATEBOARD_KV.put(pk, JSON.stringify(pg)); } catch (e) {}
    let held = 0;
    try {
      const h = await db.prepare('SELECT COUNT(*) AS n FROM performances WHERE sport=? AND season=?')
        .bind(sport, Number(season)).first();
      held = Number((h && h.n) || 0);
    } catch (e) {}
    return json({ sport, season, asked, stored, rowsWithTags: withTags, held,
                  nextAfter: after, lap: false });
  }

  // What is held, so the fill can be watched without a page for it.
  if (url.searchParams.get('perf') === 'seasons') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    await perfReady(db);
    try {
      const r = await db.prepare(
        `SELECT sport, season, COUNT(*) AS rows_, COUNT(DISTINCT playerId) AS players,
                COUNT(DISTINCT gameId) AS games,
                SUM(CASE WHEN tags IS NOT NULL THEN 1 ELSE 0 END) AS withTags
           FROM performances GROUP BY sport, season ORDER BY sport, season DESC`).all();
      return json({ seasons: r.results || [] });
    } catch (e) { return json({ error: 'could not read performances' }, 503); }
  }

  /* What the cron is actually doing, for the admin bar on the board. Two
     grouped reads rather than one per season, so a glance at it costs the
     database about as much as loading one season of the table. */
  /* Games the log knows about that have no plays. The walk is a one-way
     cursor, so a game that lands in the log after the cursor has gone past
     its id is never picked up until the whole season is walked again - and a
     finished season never is. This finds them, and fill=1 collects them. */
  /* ---- the play table's key -------------------------------------------
     plays was keyed on the play id alone, but Real reuses id ranges across
     sports: a college play can carry the same id as a pro one. The insert
     then took the ON CONFLICT path and quietly rewrote the other sport's row
     instead of adding this one, and reported it as stored. This rebuilds the
     table keyed on (id, sport).

     It is done in steps, and nothing is thrown away: the rows are copied into
     a new table, the counts are checked season by season, and only then is
     the old table renamed aside - renamed, not dropped, so it is still there
     if anything looks wrong afterwards.
       ?plays=migrate&step=init    build the new table and its indexes
       ?plays=migrate&step=copy    copy a slice; repeat until done
       ?plays=migrate&step=verify  compare both tables, season by season
       ?plays=migrate&step=swap    rename old aside, new into place
       ?plays=migrate&step=status  where it is up to
     -------------------------------------------------------------------- */
  if (url.searchParams.get('plays') === 'migrate') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    const step = String(url.searchParams.get('step') || 'status');
    const COLS = `id, sport, season, seasonType, gameId, day, label, type, subType,
                  cat, value, playerId, player, player2Id, player2, teamId, oppTeamId,
                  period, clock, down, togo, yards, epa, tags, seenAt`;
    const CURSOR = 'plays_migrate_v2';
    const V2_DDL = `CREATE TABLE IF NOT EXISTS plays_v2 (
      id INTEGER NOT NULL, sport TEXT NOT NULL, season INTEGER NOT NULL,
      seasonType TEXT, gameId INTEGER, day TEXT,
      label TEXT, type TEXT, subType TEXT, cat INTEGER, value REAL,
      playerId INTEGER, player TEXT, player2Id INTEGER, player2 TEXT,
      teamId INTEGER, oppTeamId INTEGER,
      period INTEGER, clock TEXT, down INTEGER, togo INTEGER, yards INTEGER,
      epa REAL, tags TEXT, rarity INTEGER, seenAt INTEGER NOT NULL,
      PRIMARY KEY (id, sport))`;

    if (step === 'init') {
      try { await db.prepare(V2_DDL).run(); } catch (e) {
        return json({ error: 'could not create the new table', detail: String((e && e.message) || e) }, 503);
      }
      for (const ix of [
        'CREATE INDEX IF NOT EXISTS p2_sp ON plays_v2 (sport, season, playerId)',
        'CREATE INDEX IF NOT EXISTS p2_game ON plays_v2 (sport, season, gameId)',
        'CREATE INDEX IF NOT EXISTS p2_cat ON plays_v2 (sport, season, cat)',
        'CREATE INDEX IF NOT EXISTS p2_p2 ON plays_v2 (sport, season, player2Id)',
        'CREATE INDEX IF NOT EXISTS p2_score ON plays_v2 (sport, season, rarity)'
      ]) { try { await db.prepare(ix).run(); } catch (e) {} }
      try { await env.RATEBOARD_KV.put(CURSOR, '0'); } catch (e) {}
      return json({ step, ready: true });
    }

    if (step === 'copy') {
      let after = 0;
      try { after = Number(await env.RATEBOARD_KV.get(CURSOR)) || 0; } catch (e) {}
      const n = Math.max(1000, Math.min(60000,
        parseInt(url.searchParams.get('n') || '40000', 10) || 40000));
      // The slice is chosen by id and copied inside the database - no row
      // travels through here, so a big slice costs little.
      let top = null;
      try {
        const r = await db.prepare(
          `SELECT MAX(id) AS hi FROM (SELECT id FROM plays WHERE id > ? ORDER BY id LIMIT ?)`)
          .bind(after, n).first();
        top = r && r.hi == null ? null : Number(r.hi);
      } catch (e) {
        return json({ error: 'could not read the next slice', detail: String((e && e.message) || e) }, 503);
      }
      if (top == null) return json({ step, done: true, after });
      try {
        await db.prepare(
          `INSERT OR IGNORE INTO plays_v2 (${COLS}, rarity)
             SELECT ${COLS}, rarity FROM plays WHERE id > ? AND id <= ?`)
          .bind(after, top).run();
      } catch (e) {
        return json({ error: 'copy failed', after, top, detail: String((e && e.message) || e) }, 503);
      }
      try { await env.RATEBOARD_KV.put(CURSOR, String(top)); } catch (e) {}
      let held = 0;
      try {
        const h = await db.prepare('SELECT COUNT(*) AS n FROM plays_v2').first();
        held = Number((h && h.n) || 0);
      } catch (e) {}
      return json({ step, from: after, to: top, heldInNew: held, done: false });
    }

    if (step === 'verify' || step === 'status') {
      const out = { step };
      try {
        const a = await db.prepare(
          'SELECT sport, season, COUNT(*) AS n FROM plays GROUP BY sport, season').all();
        out.old = a.results || [];
      } catch (e) { out.old = 'unreadable'; }
      try {
        const b = await db.prepare(
          'SELECT sport, season, COUNT(*) AS n FROM plays_v2 GROUP BY sport, season').all();
        out.new = b.results || [];
      } catch (e) { out.new = 'no new table yet'; }
      try { out.cursor = await env.RATEBOARD_KV.get(CURSOR); } catch (e) {}
      if (Array.isArray(out.old) && Array.isArray(out.new)) {
        const m = new Map(out.new.map(x => [`${x.sport}|${x.season}`, Number(x.n)]));
        out.shortfall = out.old.map(x => ({ sport: x.sport, season: x.season,
          old: Number(x.n), new: m.get(`${x.sport}|${x.season}`) || 0,
          missing: Number(x.n) - (m.get(`${x.sport}|${x.season}`) || 0) }))
          .filter(x => x.missing !== 0);
        out.safeToSwap = out.shortfall.length === 0
          && out.new.reduce((t, x) => t + Number(x.n), 0) > 0;
      }
      return json(out);
    }

    if (step === 'swap') {
      // Refuse unless every season is accounted for. The old table is kept.
      let oldRows = [], newRows = [];
      try {
        oldRows = ((await db.prepare(
          'SELECT sport, season, COUNT(*) AS n FROM plays GROUP BY sport, season').all()).results) || [];
        newRows = ((await db.prepare(
          'SELECT sport, season, COUNT(*) AS n FROM plays_v2 GROUP BY sport, season').all()).results) || [];
      } catch (e) { return json({ error: 'could not compare the tables' }, 503); }
      const m = new Map(newRows.map(x => [`${x.sport}|${x.season}`, Number(x.n)]));
      const short = oldRows.filter(x => (m.get(`${x.sport}|${x.season}`) || 0) < Number(x.n));
      if (short.length) {
        return json({ error: 'not every row has been copied yet, so nothing was changed',
                      shortfall: short }, 409);
      }
      try {
        await db.prepare('ALTER TABLE plays RENAME TO plays_pre_v2').run();
        await db.prepare('ALTER TABLE plays_v2 RENAME TO plays').run();
      } catch (e) {
        return json({ error: 'rename failed', detail: String((e && e.message) || e) }, 503);
      }
      return json({ step, swapped: true,
                    note: 'the old table is kept as plays_pre_v2' });
    }
    return json({ error: 'step must be init, copy, verify, status or swap' }, 400);
  }

  if (url.searchParams.get('plays') === 'gaps') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    await playsReady(db);
    let miss = [];
    try {
      const r = await db.prepare(
        `SELECT DISTINCT g.gameId AS id FROM gamelog g
          WHERE g.sport=?1 AND g.season=?2
            AND g.seasonType IN (${seasonTypeSql(sport)})
            AND NOT EXISTS (SELECT 1 FROM plays p
                             WHERE p.sport=?1 AND p.season=?2 AND p.gameId=g.gameId)
          ORDER BY g.gameId LIMIT 400`).bind(sport, Number(season)).all();
      miss = (r.results || []).map(x => Number(x.id)).filter(Boolean);
    } catch (e) {
      return json({ error: 'could not look for gaps', detail: String((e && e.message) || e) }, 503);
    }
    if (url.searchParams.get('fill') !== '1') {
      return json({ sport, season, missing: miss.length, gameIds: miss.slice(0, 60) });
    }
    const take = miss.slice(0, Math.max(1, Math.min(40,
      parseInt(url.searchParams.get('n') || '20', 10) || 20)));
    const stmt = playStmt(db);
    let stored = 0, asked = 0;
    for (const id of take) {
      let d;
      try {
        d = await rsGet(`https://web.realapp.com/games/${id}/sport/${sport}`
          + `/feed?version=2&view=all&viewFrame=default`, auth);
      } catch (e) { continue; }
      asked++;
      const rows = Array.isArray(d && d.plays) ? d.plays : rowsOf(d);
      const batch = [];
      for (const r of rows) {
        if (!r || !r.id || !Number.isFinite(Number(r.id))) continue;
        if (!keepsPlays(sport, r.seasonType)) continue;
        batch.push(playBind(stmt, r, sport, season));
      }
      /* Chunked, and the count is what actually landed. An unchunked batch
         meant a single row D1 would not take threw the whole game away, and
         the empty catch then reported it as stored. */
      for (let i = 0; i < batch.length; i += 100) {
        const part = batch.slice(i, i + 100);
        try { await db.batch(part); stored += part.length; } catch (e) {}
      }
      await sleep(40);
    }
    return json({ sport, season, stillMissing: miss.length - asked, asked, stored });
  }

  /* ----- Hypothetical earnings -------------------------------------------
     NBA and NHL are changing what a game rating pays. The game log already
     holds every player's rating and the rax it actually earned, so the new
     rules can be run over the same games and the two set side by side.

     The old curves, read off the log rather than assumed (see ?earn=curve):
       NBA  rax = round(rating)          - a 5 paid 5, a 10 paid 10
       NHL  rax = round(rating * 1.2)    - a 5 paid 6, a 10 paid 12
     Both double in the playoffs, and the all-star games pay double too.
     Pre-season and off-season rows pay nothing at all and are left out.

     The new curves are tables on the rounded rating. Above a 10 - which does
     happen, a handful of times a season - the top step carries on at four a
     point rather than falling off a cliff. */
  const NEW_CURVE = {
    nba: [0, 1, 2, 3, 4, 6, 9, 12, 16, 20, 24],
    nhl: [0, 1, 2, 4, 5, 7, 9, 12, 16, 19, 23]
  };
  const EARN_SPORTS = ['nba', 'nhl'];
  // Season types that pay. The last two are in the log but earn nothing.
  const EARN_TYPES = ['regularseason', 'postseason', 'allstar'];
  const curveSql = sp => {
    const c = NEW_CURVE[sp];
    const r = 'CAST(ROUND(rating) AS INTEGER)';
    let out = `CASE WHEN ${r} <= 0 THEN 0 `;
    for (let i = 1; i < c.length; i++) out += `WHEN ${r} = ${i} THEN ${c[i]} `;
    return out + `ELSE ${c[c.length - 1]} + (${r} - 10) * 4 END`;
  };
  const hypoSql = sp =>
    `(CASE WHEN seasonType IN ('postseason','allstar') THEN 2 ELSE 1 END) * (${curveSql(sp)})`;

  /* One pass of the box-score re-read. The players come straight from the
     log, so there is nothing to discover - every player-season is simply
     asked for again and written back with its own stat line attached. */
  /* Per-game averages of a sport's own box line, for a named set of players.
     The stat blob is text, so the averaging happens here rather than in SQL -
     a few hundred rows, which is nothing. This is what turns "what does he
     average" into one call instead of one call per player. */
  if (url.searchParams.get('statavg') === '1') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    const sp = String(url.searchParams.get('sport') || 'nfl').toLowerCase();
    const se = Number(url.searchParams.get('season')) || 2026;
    const ids = String(url.searchParams.get('players') || '')
      .split(',').map(x => Number(String(x).trim())).filter(Number.isFinite).slice(0, 300);
    if (!ids.length) return json({ error: 'players needed, comma separated ids' }, 400);
    const types = url.searchParams.get('all') === '1'
      ? seasonTypeSql(sp) : `'regularseason'`;
    const out = {};
    try {
      // Ids are numbers we coerced ourselves; D1 caps bound values at 100.
      for (let i = 0; i < ids.length; i += 200) {
        const list = ids.slice(i, i + 200).join(',');
        const r = await db.prepare(
          `SELECT playerId, player, team, position, stats, rax, rating
             FROM gamelog
            WHERE sport = ?1 AND season = ?2 AND seasonType IN (${types})
              AND playerId IN (${list})`).bind(sp, se).all();
        for (const row of (r.results || [])) {
          const id = Number(row.playerId);
          const o = out[id] || (out[id] = { playerId: id, player: row.player, team: row.team,
                                            position: row.position, games: 0, rax: 0,
                                            rating: 0, sum: {} });
          o.games++;
          o.rax += Number(row.rax) || 0;
          o.rating += Number(row.rating) || 0;
          if (row.team) o.team = row.team;
          if (row.position) o.position = row.position;
          let st = null;
          try { st = row.stats ? JSON.parse(row.stats) : null; } catch (e) {}
          if (!st) continue;
          for (const k in st) {
            const v = st[k];
            // A clock or a made/attempted pair is not something to average.
            const n = typeof v === 'number' ? v
              : (/^\d+(\.\d+)?$/.test(String(v)) ? Number(v) : null);
            if (n == null) continue;
            o.sum[k] = (o.sum[k] || 0) + n;
          }
        }
      }
    } catch (e) {
      return json({ error: String((e && e.message) || e) }, 503);
    }
    const rows = Object.values(out).map(o => {
      const avg = {};
      for (const k in o.sum) avg[k] = Math.round((o.sum[k] / o.games) * 1000) / 1000;
      return { playerId: o.playerId, player: o.player, team: o.team, position: o.position,
               games: o.games, raxPerGame: Math.round((o.rax / o.games) * 100) / 100,
               ratingPerGame: Math.round((o.rating / o.games) * 100) / 100,
               total: o.sum, perGame: avg };
    }).sort((a, b) => b.raxPerGame - a.raxPerGame);
    return json({ sport: sp, season: se, asked: ids.length, found: rows.length, rows });
  }

  if (url.searchParams.get('restat') === 'collect') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    const sp = String(url.searchParams.get('sport') || '').toLowerCase();
    const se = Number(url.searchParams.get('season'));
    if (!RESTAT_QUEUE.some(x => x.sport === sp && x.season === se)) {
      return json({ error: 'not a season this re-reads' }, 400);
    }
    await migrateGamelog(db);
    const KEY = restatKey(sp, se);
    let st = null;
    try { st = JSON.parse((await env.RATEBOARD_KV.get(KEY)) || 'null'); } catch (e) {}
    if (!st || !Array.isArray(st.players)) st = { players: [], pc: 0 };
    if (url.searchParams.get('again') === '1') {
      st.pc = 0;
      try { await env.RATEBOARD_KV.delete(restatDoneKey(sp, se)); } catch (e) {}
    }

    if (!st.players.length) {
      try {
        const r = await db.prepare(
          `SELECT DISTINCT playerId FROM gamelog WHERE sport = ?1 AND season = ?2`)
          .bind(sp, se).all();
        st.players = (r.results || []).map(x => Number(x.playerId)).filter(Number.isFinite);
      } catch (e) {
        return json({ error: 'could not read the player list', detail: String((e && e.message) || e) }, 503);
      }
      if (!st.players.length) {
        try { await env.RATEBOARD_KV.put(restatDoneKey(sp, se), '1'); } catch (e) {}
        return json({ sport: sp, season: se, finished: true, players: 0,
                      note: 'nothing collected for this season' });
      }
      try { await env.RATEBOARD_KV.put(KEY, JSON.stringify(st)); } catch (e) {}
      return json({ sport: sp, season: se, listed: st.players.length });
    }

    if (st.pc >= st.players.length) {
      try { await env.RATEBOARD_KV.put(restatDoneKey(sp, se), '1'); } catch (e) {}
      let withStats = 0;
      try {
        const r = await db.prepare(
          `SELECT COUNT(*) AS n FROM gamelog
            WHERE sport = ?1 AND season = ?2 AND stats IS NOT NULL`).bind(sp, se).first();
        withStats = Number((r && r.n) || 0);
      } catch (e) {}
      return json({ sport: sp, season: se, finished: true,
                    players: st.players.length, rowsWithStats: withStats });
    }

    const feedUrl = id =>
      `https://web.realapp.com/players/${id}/sport/${sp}/seasonfeed?limit=200&season=${se}&view=recent&viewFrame=default`;
    const slice = st.players.slice(st.pc, st.pc + RESTAT_PER_TICK);
    const place = '(' + GAMELOG_FEED_COLS.map(() => '?').join(',') + ')';
    const keyCols = ['sport', 'season', 'playerId', 'gameId'];
    const sets = GAMELOG_FEED_COLS.filter(c => !keyCols.includes(c))
                                  .map(c => `${c}=excluded.${c}`).join(', ');
    const sql = `INSERT INTO gamelog (${GAMELOG_FEED_COLS.join(',')}) VALUES ${place} `
              + `ON CONFLICT(${keyCols.join(',')}) DO UPDATE SET ${sets} WHERE ${glChanged(keyCols)}`;
    let asked = 0, wrote = 0, withLine = 0;
    for (let i = 0; i < slice.length; i += FETCH_AT_ONCE) {
      const group = slice.slice(i, i + FETCH_AT_ONCE);
      const got = await Promise.all(group.map(id =>
        rsGet(feedUrl(id), auth).then(d => d, () => null)));
      const rows = [];
      for (const d of got) {
        if (!d) continue;
        asked++;
        for (const b of ((d && d.playerBoxScores) || [])) {
          if (!b || b.gameId == null) continue;
          const row = gamelogRow(sp, se, b);
          if (row.stats) withLine++;
          rows.push(row);
        }
      }
      for (let k = 0; k < rows.length; k += 40) {
        const batch = rows.slice(k, k + 40).map(r =>
          db.prepare(sql).bind(...GAMELOG_FEED_COLS.map(c => r[c] === undefined ? null : r[c])));
        try { await db.batch(batch); wrote += batch.length; } catch (e) {}
      }
      await sleep(15);
    }
    st.pc += slice.length;
    try { await env.RATEBOARD_KV.put(KEY, JSON.stringify(st)); } catch (e) {}
    return json({ sport: sp, season: se, asked, wrote, withLine,
                  done: st.pc, players: st.players.length });
  }

  /* How far the box-score re-read has got. */
  if (url.searchParams.get('restat') === 'progress') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    const out = [];
    for (const q of RESTAT_QUEUE) {
      let st = null, fin = null;
      try { st = JSON.parse((await env.RATEBOARD_KV.get(restatKey(q.sport, q.season))) || 'null'); } catch (e) {}
      try { fin = await env.RATEBOARD_KV.get(restatDoneKey(q.sport, q.season)); } catch (e) {}
      out.push({ sport: q.sport, season: q.season, finished: !!fin,
                 players: st ? st.players.length : 0, done: st ? st.pc : 0 });
    }
    let rows = 0, withStats = 0;
    try {
      const r = await db.prepare(
        `SELECT COUNT(*) AS n, SUM(CASE WHEN stats IS NOT NULL THEN 1 ELSE 0 END) AS s
           FROM gamelog WHERE sport = 'nhl'`).first();
      rows = Number((r && r.n) || 0); withStats = Number((r && r.s) || 0);
    } catch (e) {}
    return json({ at: new Date().toISOString(), nhlRows: rows, nhlWithStats: withStats,
                  seasons: out });
  }

  /* One pass of the historical crawl. Players first - their season feeds are
     where the ratings actually come from - and only when every known player
     has been asked does it spend a tick on game feeds, which exist solely to
     turn up players the seed missed. */
  if (url.searchParams.get('hist') === 'collect') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    const sp = String(url.searchParams.get('sport') || HIST_SPORT).toLowerCase();
    const se = Number(url.searchParams.get('season'));
    if (!histHolds(sp, se)) {
      return json({ error: 'not a historical season this collects' }, 400);
    }
    await migrateGamelog(db);
    const KEY = histKey(sp, se);
    let st = null;
    try { st = JSON.parse((await env.RATEBOARD_KV.get(KEY)) || 'null'); } catch (e) {}
    /* Walk a finished season again, keeping the players already found and
       sending both passes back to the start. For when the crawl itself was
       at fault rather than the season. */
    if (url.searchParams.get('recrawl') === '1' && st) {
      st.pc = 0; st.gc = 0;
      try { await env.RATEBOARD_KV.delete(histDoneKey(sp, se)); } catch (e) {}
      try { await env.RATEBOARD_KV.put(KEY, JSON.stringify(st)); } catch (e) {}
      return json({ sport: sp, season: se, recrawl: true,
                    players: st.players.length, games: st.games.length });
    }
    if (!st || !Array.isArray(st.players)) st = { players: [], pc: 0, games: [], gc: 0 };
    const save = async () => {
      try { await env.RATEBOARD_KV.put(KEY, JSON.stringify(st)); } catch (e) {}
    };

    /* The seed: everyone the log already knows from the two seasons after
       this one. Two rather than one so a player who missed a whole year with
       an injury is not dropped from the chain. */
    if (!st.players.length) {
      try {
        const r = await db.prepare(
          `SELECT DISTINCT playerId FROM gamelog
            WHERE sport = ?1 AND season IN (?2, ?3, ?4)`)
          .bind(sp, se, se + 1, se + 2).all();
        st.players = (r.results || []).map(x => Number(x.playerId)).filter(Number.isFinite);
      } catch (e) {
        return json({ error: 'could not read the seed', detail: String((e && e.message) || e) }, 503);
      }
      if (!st.players.length) {
        return json({ sport: sp, season: se, seeded: 0,
                      note: 'nothing to seed from - collect the season after this one first' });
      }
      await save();
      return json({ sport: sp, season: se, seeded: st.players.length });
    }

    const feedUrl = id =>
      `https://web.realapp.com/players/${id}/sport/${sp}/seasonfeed?limit=200&season=${se}&view=recent&viewFrame=default`;
    const gameUrl = id =>
      `https://web.realapp.com/games/${id}/sport/${sp}/feed?version=2&view=all&viewFrame=default`;

    const knownGames = new Set(st.games.map(Number));
    const knownPlayers = new Set(st.players.map(Number));

    // ---- players: the pass that actually writes rows
    if (st.pc < st.players.length) {
      const slice = st.players.slice(st.pc, st.pc + HIST_PLAYERS_PER_TICK);
      const place = '(' + GAMELOG_FEED_COLS.map(() => '?').join(',') + ')';
      const keyCols = ['sport', 'season', 'playerId', 'gameId'];
      const sets = GAMELOG_FEED_COLS.filter(c => !keyCols.includes(c))
                                    .map(c => `${c}=excluded.${c}`).join(', ');
      const sql = `INSERT INTO gamelog (${GAMELOG_FEED_COLS.join(',')}) VALUES ${place} `
                + `ON CONFLICT(${keyCols.join(',')}) DO UPDATE SET ${sets} WHERE ${glChanged(keyCols)}`;
      let asked = 0, wrote = 0, played = 0;
      for (let i = 0; i < slice.length; i += FETCH_AT_ONCE) {
        const group = slice.slice(i, i + FETCH_AT_ONCE);
        const got = await Promise.all(group.map(id =>
          rsGet(feedUrl(id), auth).then(d => d, () => null)));
        const rows = [];
        for (const d of got) {
          if (!d) continue;
          asked++;
          const bs = (d && d.playerBoxScores) || [];
          if (bs.length) played++;
          for (const b of bs) {
            if (!b || b.gameId == null) continue;
            if (!knownGames.has(Number(b.gameId))) {
              knownGames.add(Number(b.gameId));
              st.games.push(Number(b.gameId));
            }
            rows.push(gamelogRow(sp, se, b));
          }
        }
        for (let k = 0; k < rows.length; k += 40) {
          const batch = rows.slice(k, k + 40).map(r =>
            db.prepare(sql).bind(...GAMELOG_FEED_COLS.map(c => r[c] === undefined ? null : r[c])));
          try { await db.batch(batch); wrote += batch.length; } catch (e) {}
        }
        await sleep(15);
      }
      st.pc += slice.length;
      await save();
      return json({ sport: sp, season: se, step: 'players', asked, played, wrote,
                    playersDone: st.pc, players: st.players.length,
                    games: st.games.length });
    }

    // ---- games: only to turn up players the seed never had
    if (st.gc < st.games.length) {
      const slice = st.games.slice(st.gc, st.gc + HIST_GAMES_PER_TICK);
      let found = 0, asked = 0;
      for (let i = 0; i < slice.length; i += FETCH_AT_ONCE) {
        const group = slice.slice(i, i + FETCH_AT_ONCE);
        const got = await Promise.all(group.map(id =>
          rsGet(gameUrl(id), auth).then(d => d, () => null)));
        for (const d of got) {
          if (!d) continue;
          asked++;
          const seen = [];
          const dig = v => {
            if (!v) return;
            if (Array.isArray(v)) { for (const x of v) dig(x); return; }
            if (typeof v !== 'object') return;
            for (const k of ['playerId', 'id']) {
              if (v[k] != null && Number.isFinite(Number(v[k]))) seen.push(Number(v[k]));
            }
            for (const k of ['boxScores', 'players', 'rows', 'items', 'home', 'away']) {
              if (v[k]) dig(v[k]);
            }
          };
          dig(d.matchPlayerBoxScores);
          dig(d.players);
          /* Plays name their people with primaryPlayerId and the ordinals
             after it, not playerId and player2Id - that is the play
             collector's own shape, and reading for it here quietly found
             nobody, which is how 2021 came to be called finished with four
             hundred of its players missing. */
          for (const r of (Array.isArray(d.plays) ? d.plays : [])) {
            if (!r) continue;
            for (const k of ['primaryPlayerId', 'secondaryPlayerId', 'tertiaryPlayerId',
                             'quaternaryPlayerId', 'quinaryPlayerId',
                             'homePlayerId', 'awayPlayerId',
                             'playerId', 'player2Id', 'player3Id', 'player4Id']) {
              if (r[k] != null) seen.push(Number(r[k]));
            }
          }
          for (const id of seen) {
            if (Number.isFinite(id) && !knownPlayers.has(id)) {
              knownPlayers.add(id);
              st.players.push(id);
              found++;
            }
          }
        }
        await sleep(15);
      }
      st.gc += slice.length;
      await save();
      return json({ sport: sp, season: se, step: 'games', asked, newPlayers: found,
                    gamesDone: st.gc, games: st.games.length,
                    players: st.players.length, playersDone: st.pc });
    }

    // Both passes caught up and the game feeds turned up nobody new.
    try { await env.RATEBOARD_KV.put(histDoneKey(sp, se), '1'); } catch (e) {}
    let rows = 0;
    try {
      const r = await db.prepare('SELECT COUNT(*) AS n FROM gamelog WHERE sport=?1 AND season=?2')
        .bind(sp, se).first();
      rows = Number((r && r.n) || 0);
    } catch (e) {}
    return json({ sport: sp, season: se, finished: true,
                  players: st.players.length, games: st.games.length, rows });
  }

  /* ----- the historical board ---------------------------------------------
     These seasons have a real per-game rating and no rax at all, so the
     earnings are worked out rather than read.

     Est rax is today's rate card run over old games: five times the rating
     for the offence and the kickers, seven for the defence and the punters,
     doubled in the playoffs, nothing at all for pre-season.

     Worth knowing what that is and is not. It is NOT what those seasons
     paid - every season from 2021 to 2024 paid a flat five to everyone,
     defenders included, which is measured rather than assumed, and a flat
     five reproduces Real's published 2021 earnings for 903 of 905 players.
     The seven-times defensive rate only arrived for 2025. So this column
     is what these games would be worth under the rules as they stand, not
     a reconstruction of what was actually banked. */
  const HIST_DEF_POS = ['DB','LB','DL','DT','DE','CB','S','EDGE','NT','P','OLB','ILB','MLB','FS','SS'];
  const HIST_PAYS = `seasonType IN ('regularseason','postseason')`;
  const histDouble = `(CASE WHEN seasonType = 'postseason' THEN 2 ELSE 1 END)`;
  /* Football pays a multiple of the rating by position. Basketball pays the
     rating itself, doubled in the playoffs and only then rounded - and
     rounded at .6 rather than .5, so a 3.3 in a playoff game is 6.6 and pays
     7 while a 6.5 pays 6. Adding 0.4 and truncating is exactly that rule;
     the MAX keeps a negative rating from paying out. */
  const histRaxSql = sp => sp === 'nba'
    ? `MAX(0, CAST(rating * ${histDouble} + 0.4 AS INTEGER))`
    : `CAST(ROUND(rating * (CASE WHEN position IN (${HIST_DEF_POS.map(x => `'${x}'`).join(',')})`
      + ` THEN 7 ELSE 5 END) * ${histDouble}) AS INTEGER)`;

  if (url.searchParams.get('hist') === 'board') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    const P = k => String(url.searchParams.get(k) || '').trim();
    const sp = HIST_SPORTS.includes(P('sport')) ? P('sport') : HIST_SPORT;
    const want = P('seasons').split(',').map(x => x.trim()).filter(Boolean)
      .map(x => Number(String(x).split(/[:|]/).pop()))
      .filter(y => histHolds(sp, y));
    const term = P('q').toLowerCase();
    const pid = /^\d+$/.test(P('playerId')) ? Number(P('playerId')) : 0;
    const SORTS = ['estRax', 'rating', 'games', 'ratingPerGame',
                   'raxPerGame', 'player', 'season', 'day'];
    const sort = SORTS.includes(P('sort')) ? P('sort') : 'estRax';
    const dir = P('dir') === 'asc' ? 1 : -1;
    const limit = P('format') === 'csv' ? 20000
      : Math.min(500, Math.max(1, parseInt(P('limit') || '100', 10) || 100));
    const offset = P('format') === 'csv' ? 0 : Math.max(0, parseInt(P('offset') || '0', 10) || 0);
    /* Only the seasons that actually hold rows. The crawl is still running,
       so the picker grows as they land rather than showing a row of empties. */
    let have = [];
    try {
      const r = await db.prepare(
        `SELECT season, COUNT(*) AS n FROM gamelog
          WHERE sport = ?1 AND season >= ?2 AND season <= ?3
          GROUP BY season HAVING n > 0 ORDER BY season DESC`)
        .bind(sp, HIST_RANGE[sp][0], HIST_RANGE[sp][1]).all();
      have = (r.results || []).map(x => Number(x.season));
    } catch (e) {}
    const seasons = have.filter(y => !want.length || want.includes(y));

    // ---- game by game
    if (P('view') === 'games') {
      const need = Math.min(2000, offset + limit);
      const out = [];
      for (const y of seasons) {
        const w = ['sport = ?', 'season = ?', HIST_PAYS, 'rating IS NOT NULL'];
        const binds = [sp, y];
        if (pid) { w.push('playerId = ?'); binds.push(pid); }
        else if (term) { w.push('LOWER(player) LIKE ?'); binds.push('%' + term + '%'); }
        const col = sort === 'rating' ? 'rating' : sort === 'day' ? 'day'
          : sort === 'player' ? 'player' : 'estRax';
        try {
          const r = await db.prepare(
            `SELECT playerId, player, team, position, day, seasonType, opponent, result,
                    teamScore, oppScore, rating, (${histRaxSql(sp)}) AS estRax
               FROM gamelog WHERE ${w.join(' AND ')}
              ORDER BY ${col} ${dir < 0 ? 'DESC' : 'ASC'} LIMIT ${need}`).bind(...binds).all();
          for (const x of (r.results || [])) {
            out.push({ playerId: Number(x.playerId), player: x.player || '', team: x.team || '',
                       position: x.position || '', season: y, day: x.day || '',
                       seasonType: x.seasonType || '', opponent: x.opponent || '',
                       result: x.result || '',
                       teamScore: x.teamScore == null ? null : Number(x.teamScore),
                       oppScore: x.oppScore == null ? null : Number(x.oppScore),
                       rating: Math.round(Number(x.rating) * 100) / 100,
                       estRax: Number(x.estRax) || 0 });
          }
        } catch (e) {}
      }
      const txt = sort === 'player' || sort === 'day';
      out.sort((a, b) => {
        const k = sort === 'games' ? 'estRax' : sort;
        const av = a[k], bv = b[k];
        if (txt) return dir * String(av || '').localeCompare(String(bv || ''));
        return dir * ((Number(av) || 0) - (Number(bv) || 0));
      });
      const pageG = out.slice(offset, offset + limit).map((x, i) =>
        Object.assign({ rank: offset + i + 1 }, x));
      return json({ sport: sp, view: 'games', total: out.length, capped: out.length >= need,
                    offset, limit, sort, dir: dir < 0 ? 'desc' : 'asc',
                    sports: HIST_SPORTS, seasons: have, rows: pageG });
    }

    /* ---- by player. Built a season at a time and kept, because the boost
       column needs every player in the season ranked before any one row can
       be worked out. */
    const CACHE = `histboard_${sp}_v2`;
    let cache = null;
    try { cache = JSON.parse((await env.RATEBOARD_KV.get(CACHE)) || 'null'); } catch (e) {}
    if (!cache || !cache.seasons || P('rebuild') === '1') cache = { seasons: {} };
    const FRESH_FOR = 30 * 60 * 1000;
    let built = 0, building = 0;
    for (const y of seasons) {
      const held = cache.seasons[String(y)];
      const fresh = held && Array.isArray(held.rows)
        && (Date.now() - Number(held.at || 0)) < FRESH_FOR;
      if (fresh) continue;
      if (built >= 3) { building++; continue; }
      try {
        const r = await db.prepare(
          `SELECT playerId, MAX(player) AS player, MAX(CASE WHEN seasonType = 'allstar' THEN NULL ELSE team END) AS team, MAX(position) AS position,
                  COUNT(*) AS games, ROUND(SUM(rating), 2) AS rating,
                  SUM(${histRaxSql(sp)}) AS estRax
             FROM gamelog
            WHERE sport = ?1 AND season = ?2 AND ${HIST_PAYS} AND rating IS NOT NULL
            GROUP BY playerId`).bind(sp, y).all();
        const rows = (r.results || []).map(x => ({
          playerId: Number(x.playerId), player: x.player || '', team: x.team || '',
          position: x.position || '', season: y,
          games: Number(x.games) || 0,
          rating: Number(x.rating) || 0,
          estRax: Number(x.estRax) || 0
        }));
        rows.forEach(row => {
          row.raxPerGame = row.games ? Math.round((row.estRax / row.games) * 100) / 100 : 0;
          row.ratingPerGame = row.games ? Math.round((row.rating / row.games) * 100) / 100 : 0;
        });
        cache.seasons[String(y)] = { at: Date.now(), rows };
        // An empty season costs nothing to work out, so it does not use up
        // one of this call's slots.
        if (rows.length) built++;
      } catch (e) { /* a season that will not read is left out, not fatal */ }
    }
    if (built) { try { await env.RATEBOARD_KV.put(CACHE, JSON.stringify(cache)); } catch (e) {} }

    let view = [];
    for (const y of seasons) {
      const held = cache.seasons[String(y)];
      if (held && Array.isArray(held.rows)) for (const x of held.rows) view.push(x);
    }
    if (term) view = view.filter(x => String(x.player || '').toLowerCase().includes(term));
    const minGames = Math.max(0, parseInt(P('minGames') || '0', 10) || 0);
    if (minGames) view = view.filter(x => x.games >= minGames);
    const txt = sort === 'player';
    view = view.slice().sort((a, b) => {
      const av = a[sort], bv = b[sort];
      if (txt) return dir * String(av || '').localeCompare(String(bv || ''));
      const an = Number(av) || 0, bn = Number(bv) || 0;
      return an === bn ? (Number(b.estRax) - Number(a.estRax)) : dir * (an - bn);
    });
    const total = view.length;
    const page = view.slice(offset, offset + limit).map((x, i) =>
      Object.assign({ rank: offset + i + 1 }, x));
    if (P('format') === 'csv') {
      const cols = ['rank', 'player', 'team', 'position', 'season', 'games', 'rating',
                    'ratingPerGame', 'estRax', 'raxPerGame'];
      const escC = v => v == null ? '' : /[",\n]/.test(String(v))
        ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
      const body = [cols.join(',')]
        .concat(page.map(r => cols.map(c => escC(r[c])).join(','))).join('\n');
      return new Response(body, { headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': 'attachment; filename="nfl-historical.csv"',
        'access-control-allow-origin': '*' } });
    }
    return json({ sport: sp, total, offset, limit, sort, dir: dir < 0 ? 'desc' : 'asc',
                  building, sports: HIST_SPORTS, seasons: have, rows: page });
  }

  /* How far the historical crawl has got, season by season. */
  if (url.searchParams.get('hist') === 'progress') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    const out = [];
    for (const q of HIST_QUEUE) {
      let st = null, fin = null;
      try { st = JSON.parse((await env.RATEBOARD_KV.get(histKey(q.sport, q.season))) || 'null'); } catch (e) {}
      try { fin = await env.RATEBOARD_KV.get(histDoneKey(q.sport, q.season)); } catch (e) {}
      let rows = 0;
      try {
        const r = await db.prepare('SELECT COUNT(*) AS n FROM gamelog WHERE sport=?1 AND season=?2')
          .bind(q.sport, q.season).first();
        rows = Number((r && r.n) || 0);
      } catch (e) {}
      out.push({ sport: q.sport, season: q.season, finished: !!fin, rows,
                 players: st ? st.players.length : 0, playersDone: st ? st.pc : 0,
                 games: st ? st.games.length : 0, gamesDone: st ? st.gc : 0 });
    }
    return json({ at: new Date().toISOString(), seasons: out });
  }

  if (url.searchParams.get('earn') === 'shift') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    const P = k => String(url.searchParams.get(k) || '').trim();
    const wantSport = EARN_SPORTS.includes(P('sport')) ? P('sport') : '';
    const wantSeason = /^\d{4}$/.test(P('season')) ? Number(P('season')) : 0;
    /* Several seasons at once, the same shape the rest of the game-data
       views take them in: sport:season, comma separated. An empty list
       means every season there is. */
    const wantPairs = P('seasons').split(',').map(x => x.trim()).filter(Boolean)
      .map(x => x.replace(':', '|'))
      .filter(x => EARN_SPORTS.includes(x.split('|')[0]) && /^\d{4}$/.test(x.split('|')[1]));
    const inPick = (sp, se) => (!wantPairs.length || wantPairs.includes(`${sp}|${se}`))
      && (!wantSport || sp === wantSport) && (!wantSeason || Number(se) === wantSeason);
    const minGames = Math.max(0, parseInt(P('minGames') || '0', 10) || 0);
    const term = P('q').toLowerCase();
    const SORTS = ['diff', 'hypo', 'rax', 'raxPerGame', 'hypoPerGame', 'games',
                   'bestRax', 'owners', 'rating', 'ratingPerGame', 'player', 'pct', 'day'];
    const sort = SORTS.includes(P('sort')) ? P('sort') : 'diff';
    const dir = P('dir') === 'asc' ? 1 : -1;
    const limit = P('format') === 'csv' ? 20000
      : Math.min(500, Math.max(1, parseInt(P('limit') || '100', 10) || 100));
    const offset = P('format') === 'csv' ? 0 : Math.max(0, parseInt(P('offset') || '0', 10) || 0);

    /* Every season is read on its own. The key on gamelog starts
       (sport, season), so one season at a time is a range of the index
       rather than a scan of the table, which is what kept the whole-table
       version inside D1's CPU budget. The merged list is a few thousand
       rows, so ranking and paging happen here. */
    const CACHE = 'earnshift_v3';
    const FRESH_FOR = 6 * 60 * 60 * 1000;
    const PER_CALL = 3;   // seasons built per request, see below
    let cache = null;
    try { cache = JSON.parse((await env.RATEBOARD_KV.get(CACHE)) || 'null'); } catch (e) {}
    if (!cache || !cache.seasons || url.searchParams.get('rebuild') === '1') {
      cache = { at: 0, seasons: {} };
    }

    let pairs = [];
    try {
      const r = await db.prepare(
        `SELECT DISTINCT sport, season FROM gamelog
          WHERE sport IN ('nba','nhl') ORDER BY sport, season`).all();
      /* The historical seasons stay out of this. They carry a rating and no
         rax at all, so a shift comparison would be against zero. */
      pairs = (r.results || []).map(x => ({ sport: String(x.sport), season: Number(x.season) }))
        .filter(x => EARN_SPORTS.includes(x.sport) && !histHolds(x.sport, x.season));
    } catch (e) {
      return json({ error: 'could not read the game log', detail: String((e && e.message) || e) }, 503);
    }

    /* ----- game by game ----------------------------------------------------
       The same comparison one row per game rather than one per season. This
       one is not cached: the log holds hundreds of thousands of these and
       the only views anyone asks for are the top of a sort or a single
       player, both of which a LIMIT answers cheaply.

       Each season is still read on its own and the pieces merged here.
       Ordering the whole of NBA and NHL in one statement would mean sorting
       four hundred thousand rows on a computed column, which is the shape
       that has run past D1's CPU budget before; a season at a time is a
       range of the index and sorts fifty thousand at the outside. Taking
       the first (offset + limit) of each season and ranking those together
       gives exactly the same page as sorting the lot would. */
    if (P('view') === 'games') {
      const G_SORTS = { diff: 'diff', hypo: 'hypo', rax: 'rax', rating: 'rating',
                        day: 'day', player: 'player' };
      const sortCol = G_SORTS[sort] || 'diff';
      const dirSql = dir < 0 ? 'DESC' : 'ASC';
      const need = Math.min(2000, offset + limit);
      const pid = /^\d+$/.test(P('playerId')) ? Number(P('playerId')) : 0;
      const out = [];
      for (const pr of pairs) {
        if (!inPick(pr.sport, pr.season)) continue;
        const w = ["sport = ?", "season = ?",
                   "seasonType IN ('regularseason','postseason','allstar')",
                   'rating IS NOT NULL', 'rax IS NOT NULL'];
        const binds = [pr.sport, pr.season];
        if (pid) { w.push('playerId = ?'); binds.push(pid); }
        else if (term) { w.push('LOWER(player) LIKE ?'); binds.push('%' + term + '%'); }
        const hyp = hypoSql(pr.sport);
        try {
          const r = await db.prepare(
            `SELECT playerId, player, team, opponent, day, seasonType, result,
                    teamScore, oppScore, rating, rax,
                    (${hyp}) AS hypo, (${hyp}) - rax AS diff
               FROM gamelog WHERE ${w.join(' AND ')}
              ORDER BY ${sortCol} ${dirSql} LIMIT ${need}`).bind(...binds).all();
          for (const x of (r.results || [])) {
            out.push({
              playerId: Number(x.playerId), player: x.player || '', team: x.team || '',
              sport: pr.sport, season: pr.season,
              day: x.day || '', opponent: x.opponent || '',
              seasonType: x.seasonType || '', result: x.result || '',
              teamScore: x.teamScore == null ? null : Number(x.teamScore),
              oppScore: x.oppScore == null ? null : Number(x.oppScore),
              rating: Math.round(Number(x.rating) * 100) / 100,
              rax: Number(x.rax) || 0,
              hypo: Number(x.hypo) || 0,
              diff: Number(x.diff) || 0
            });
          }
        } catch (e) { /* a season that will not read is left out, not fatal */ }
      }
      const txtG = sortCol === 'player' || sortCol === 'day';
      out.sort((a, b) => {
        const av = a[sortCol], bv = b[sortCol];
        if (txtG) return dir * String(av || '').localeCompare(String(bv || ''));
        const an = Number(av), bn = Number(bv);
        return an === bn ? (Number(b.diff) - Number(a.diff)) : dir * (an - bn);
      });
      const pageG = out.slice(offset, offset + limit).map((x, i) =>
        Object.assign({ rank: offset + i + 1 }, x));
      if (P('format') === 'csv') {
        const colsG = ['rank', 'player', 'team', 'sport', 'season', 'day', 'opponent',
                       'seasonType', 'result', 'rating', 'rax', 'hypo', 'diff'];
        const escG = v => v == null ? '' : /[",\n]/.test(String(v))
          ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
        const body = [colsG.join(',')]
          .concat(pageG.map(r => colsG.map(c => escG(r[c])).join(','))).join('\n');
        return new Response(body, { headers: {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': 'attachment; filename="rax-shift-games.csv"',
          'access-control-allow-origin': '*' } });
      }
      /* out is capped per season, so the count is "at least this many" once
         it fills up rather than a true total. The page says so. */
      return json({ view: 'games', offset, limit, sort, dir: dir < 0 ? 'desc' : 'asc',
                    total: out.length, capped: out.length >= need,
                    curve: NEW_CURVE,
                    seasons: pairs.map(x => `${x.sport}|${x.season}`), rows: pageG });
    }

    /* Built a few seasons per request rather than all of them at once. Eight
       seasons is the better part of four hundred thousand game rows, and
       grouping that many in one request is exactly the shape that has run
       past D1's CPU budget before. Each season is kept on its own and the
       whole set is stale after six hours, so a request only ever rebuilds
       what has actually aged out. */
    const stale = pr => {
      const c = cache.seasons[`${pr.sport}|${pr.season}`];
      return !c || !Array.isArray(c.rows) || (Date.now() - Number(c.at || 0)) > FRESH_FOR;
    };
    const todo = pairs.filter(stale);
    let built = 0;
    {
      for (const pr of todo.slice(0, PER_CALL)) {
        try {
          const r = await db.prepare(
            `SELECT playerId, MAX(player) AS player,
                    /* The team is read off the regular season alone. Taking
                       the highest team string over the whole season handed
                       stars their all-star side - Jokic filed under LEB
                       rather than DEN - because those codes sort last. */
                    MAX(CASE WHEN seasonType = 'regularseason' THEN team END) AS team,
                    COUNT(*) AS games,
                    SUM(rax) AS rax,
                    SUM(${hypoSql(pr.sport)}) AS hypo,
                    MAX(rax) AS bestRax,
                    ROUND(SUM(rating), 1) AS rating,
                    ROUND(AVG(rating), 2) AS ratingPerGame
               FROM gamelog
              WHERE sport = ?1 AND season = ?2
                AND seasonType IN ('regularseason','postseason','allstar')
                AND rating IS NOT NULL AND rax IS NOT NULL
              GROUP BY playerId`).bind(pr.sport, pr.season).all();
          const out = [];
          for (const x of (r.results || [])) {
            const games = Number(x.games) || 0;
            const rax = Number(x.rax) || 0;
            const hypo = Number(x.hypo) || 0;
            out.push({
              playerId: Number(x.playerId), player: x.player || '', team: x.team || '',
              sport: pr.sport, season: pr.season, games, rax, hypo,
              diff: hypo - rax,
              pct: rax > 0 ? Math.round((hypo / rax) * 1000) / 10 : null,
              raxPerGame: games ? Math.round((rax / games) * 100) / 100 : 0,
              hypoPerGame: games ? Math.round((hypo / games) * 100) / 100 : 0,
              bestRax: Number(x.bestRax) || 0,
              rating: Number(x.rating) || 0,
              ratingPerGame: Number(x.ratingPerGame) || 0
            });
          }
          cache.seasons[`${pr.sport}|${pr.season}`] = { at: Date.now(), rows: out };
          built++;
        } catch (e) { /* a season that will not read is left out, not fatal */ }
      }
      if (built) {
        cache.at = Date.now();
        try { await env.RATEBOARD_KV.put(CACHE, JSON.stringify(cache)); } catch (e) {}
      }
    }

    const rows = [];
    for (const pr of pairs) {
      const c = cache.seasons[`${pr.sport}|${pr.season}`];
      if (c && Array.isArray(c.rows)) for (const r of c.rows) rows.push(r);
    }
    const building = Math.max(0, todo.length - built);

    let view = rows.filter(x => inPick(x.sport, x.season));
    if (minGames) view = view.filter(x => x.games >= minGames);
    if (term) view = view.filter(x => String(x.player || '').toLowerCase().includes(term));

    const txt = sort === 'player';
    view = view.slice().sort((a, b) => {
      const av = a[sort], bv = b[sort];
      if (txt) return dir * String(av || '').localeCompare(String(bv || ''));
      const an = av == null ? -Infinity : Number(av);
      const bn = bv == null ? -Infinity : Number(bv);
      return an === bn ? (Number(b.diff) - Number(a.diff)) : dir * (an - bn);
    });
    const total = view.length;
    const page = view.slice(offset, offset + limit).map((x, i) =>
      Object.assign({ rank: offset + i + 1 }, x));

    /* Owners are a daily snapshot in their own table. Reading them for the
       page's players only keeps this to a handful of seeks instead of one
       per row of the whole log. */
    if (page.length) {
      const byKey = new Map();
      for (const x of page) byKey.set(`${x.sport}|${x.season}|${x.playerId}`, x);
      for (const sp of EARN_SPORTS) {
        for (const se of [...new Set(page.filter(x => x.sport === sp).map(x => x.season))]) {
          const ids = page.filter(x => x.sport === sp && x.season === se)
            .map(x => Number(x.playerId)).filter(Number.isFinite);
          if (!ids.length) continue;
          // Ids are inlined and coerced: D1 takes at most 100 bound values.
          for (let i = 0; i < ids.length; i += 400) {
            const list = ids.slice(i, i + 400).join(',');
            try {
              const r = await db.prepare(
                `SELECT playerId, owners FROM owners
                  WHERE sport = ?1 AND season = ?2 AND playerId IN (${list})
                    AND day = (SELECT MAX(d.day) FROM owners d
                                WHERE d.sport = ?1 AND d.season = ?2)`).bind(sp, se).all();
              for (const o of (r.results || [])) {
                const hitRow = byKey.get(`${sp}|${se}|${Number(o.playerId)}`);
                if (hitRow) hitRow.owners = Number(o.owners);
              }
            } catch (e) {}
          }
        }
      }
    }

    if (P('format') === 'csv') {
      const cols = ['rank', 'player', 'sport', 'season', 'games', 'rax', 'hypo', 'diff', 'pct',
                    'raxPerGame', 'hypoPerGame', 'bestRax', 'owners', 'rating', 'ratingPerGame'];
      const esc = v => v == null ? '' : /[",\n]/.test(String(v))
        ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
      const body = [cols.join(',')]
        .concat(page.map(r => cols.map(c => esc(r[c])).join(','))).join('\n');
      return new Response(body, { headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': 'attachment; filename="rax-shift.csv"',
        'access-control-allow-origin': '*' } });
    }
    return json({ total, offset, limit, sort, dir: dir < 0 ? 'desc' : 'asc',
                  curve: NEW_CURVE, building,
                  seasons: pairs.map(p => `${p.sport}|${p.season}`), rows: page });
  }

  /* What a game rating actually pays, read off the game log rather than
     assumed. One row per (rating, seasonType) with the rax values seen, so a
     hypothetical curve can be built on the real one. */
  if (url.searchParams.get('earn') === 'curve') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    const sp = String(url.searchParams.get('sport') || 'nba').toLowerCase();
    const P2 = k => String(url.searchParams.get(k) || '').trim();
    /* Which whole-number rating pays what, counted. The curve is read off the
       log rather than assumed, so a hypothetical one can be built beside it. */
    /* The raw stat labels a sport's box score carries. The game log was
       shaped around basketball, so anything a sport files under a different
       name was never stored - this is what says which names to add. */
    if (url.searchParams.get('mode') === 'stats') {
      const pidS = String(url.searchParams.get('playerId') || '').replace(/\D+/g, '');
      const seS = /^\d{4}$/.test(P2('season')) ? P2('season') : '2025';
      if (!pidS) return json({ error: 'playerId needed' }, 400);
      try {
        const d = await rsGet(
          `https://web.realapp.com/players/${pidS}/sport/${sp}/seasonfeed?limit=5&season=${seS}&view=recent&viewFrame=default`,
          auth);
        const bs = (d && d.playerBoxScores) || [];
        const b = bs[0] || null;
        return json({ sport: sp, season: seS, playerId: pidS, games: bs.length,
                      rowKeys: b ? Object.keys(b) : [],
                      statValues: b ? (b.statValues || []) : [],
                      fantasyStats: b ? b.fantasyStats : null,
                      position: b ? b.position : null });
      } catch (e) {
        return json({ error: String((e && e.message) || e) }, 502);
      }
    }

    /* One old game's feed, straight from Real, to see whether a season with
       no earnings leaderboard can still be enumerated from its games. Same
       URL the play collector already uses; nothing new is reachable. */
    if (url.searchParams.get('mode') === 'game') {
      const gid = String(url.searchParams.get('gameId') || '').replace(/\D+/g, '');
      if (!gid) return json({ error: 'gameId needed' }, 400);
      try {
        const d = await rsGet(
          `https://web.realapp.com/games/${gid}/sport/${sp}/feed?version=2&view=all&viewFrame=default`,
          auth);
        const rows = Array.isArray(d && d.plays) ? d.plays : rowsOf(d);
        const ids = new Set();
        for (const r of (rows || [])) {
          for (const k of ['playerId', 'player2Id', 'player3Id', 'player4Id']) {
            if (r && r[k] != null) ids.add(Number(r[k]));
          }
        }
        const mb = d && d.matchPlayerBoxScores;
        return json({ gameId: gid, topKeys: Object.keys(d || {}),
                      rows: (rows || []).length, distinctPlayers: ids.size,
                      someIds: [...ids].slice(0, 12),
                      boxType: Array.isArray(mb) ? 'array' : typeof mb,
                      boxLen: Array.isArray(mb) ? mb.length : (mb ? Object.keys(mb).length : 0),
                      boxKeys: Array.isArray(mb)
                        ? (mb[0] ? Object.keys(mb[0]) : [])
                        : (mb ? Object.keys(mb) : []),
                      playersType: Array.isArray(d && d.players) ? 'array' : typeof (d && d.players),
                      playersLen: Array.isArray(d && d.players) ? d.players.length : 0,
                      playersKeys: (d && Array.isArray(d.players) && d.players[0])
                        ? Object.keys(d.players[0]) : [],
                      firstRow: (rows || [])[0] || null });
      } catch (e) {
        return json({ error: String((e && e.message) || e) }, 502);
      }
    }

    /* The payout multiplier split either side of a date, per player, with
       the position and the owner count beside it - for working out what the
       extra boost some players get is actually keyed on. */
    if (url.searchParams.get('mode') === 'boost') {
      const se = /^\d{4}$/.test(P2('season')) ? Number(P2('season')) : 2025;
      const cut = /^\d{4}-\d{2}-\d{2}$/.test(P2('cut')) ? P2('cut') : '2025-12-16';
      try {
        const r = await db.prepare(
          `SELECT g.playerId AS playerId, MAX(g.player) AS player, MAX(g.position) AS pos,
                  MAX(g.team) AS team,
                  SUM(CASE WHEN g.day <  ?4 THEN 1 ELSE 0 END) AS nPre,
                  SUM(CASE WHEN g.day >= ?4 THEN 1 ELSE 0 END) AS nPost,
                  ROUND(SUM(CASE WHEN g.day <  ?4 THEN g.rax ELSE 0 END) * 1.0
                      / NULLIF(SUM(CASE WHEN g.day <  ?4 THEN g.rating ELSE 0 END), 0), 2) AS mPre,
                  ROUND(SUM(CASE WHEN g.day >= ?4 THEN g.rax ELSE 0 END) * 1.0
                      / NULLIF(SUM(CASE WHEN g.day >= ?4 THEN g.rating ELSE 0 END), 0), 2) AS mPost,
                  (SELECT ow.owners FROM owners ow
                    WHERE ow.sport = ?1 AND ow.season = ?2 AND ow.playerId = g.playerId
                    ORDER BY ow.day DESC LIMIT 1) AS owners
             FROM gamelog g
            WHERE g.sport = ?1 AND g.season = ?2 AND g.seasonType = ?3
              AND g.rating > 0.3 AND g.rax > 0
            GROUP BY g.playerId
           HAVING nPre >= 3 AND nPost >= 2
            ORDER BY mPost DESC`).bind(sp, se, 'regularseason', cut).all();
        return json({ sport: sp, season: se, cut, rows: r.results || [] });
      } catch (e) {
        return json({ error: String((e && e.message) || e) }, 503);
      }
    }

    /* What multiplier each player's season actually came out at. NFL pays a
       multiple of the game rating rather than the rating itself, and the
       multiple is not the same for everyone - this is what shows the tiers. */
    if (url.searchParams.get('mode') === 'mult') {
      const se = /^\d{4}$/.test(P2('season')) ? Number(P2('season')) : 2025;
      const stype = String(url.searchParams.get('seasonType') || 'regularseason');
      try {
        const r = await db.prepare(
          `SELECT playerId, MAX(player) AS player, MAX(position) AS pos, MAX(CASE WHEN seasonType = 'allstar' THEN NULL ELSE team END) AS team,
                  COUNT(*) AS n, SUM(rax) AS rax, ROUND(SUM(rating), 2) AS rating,
                  ROUND(CAST(SUM(rax) AS REAL) / SUM(rating), 3) AS mult
             FROM gamelog
            WHERE sport = ?1 AND season = ?2 AND seasonType = ?3
              AND rating IS NOT NULL AND rax IS NOT NULL
            GROUP BY playerId
           HAVING SUM(rating) > 8 AND SUM(rax) > 0
            ORDER BY mult DESC`).bind(sp, se, stype).all();
        return json({ sport: sp, season: se, seasonType: stype, rows: r.results || [] });
      } catch (e) {
        return json({ error: String((e && e.message) || e) }, 503);
      }
    }

    if (url.searchParams.get('mode') === 'bucket') {
      const stype = String(url.searchParams.get('seasonType') || 'regularseason');
      const seasonArg = url.searchParams.get('season');
      const binds = [sp, stype];
      let extra = '';
      if (seasonArg && /^\d+$/.test(seasonArg)) { extra = ' AND season = ?'; binds.push(Number(seasonArg)); }
      try {
        const r = await db.prepare(
          `SELECT CAST(ROUND(rating) AS INTEGER) AS r, rax, COUNT(*) AS n
             FROM gamelog
            WHERE sport = ? AND seasonType = ? AND rating IS NOT NULL AND rax IS NOT NULL${extra}
            GROUP BY r, rax HAVING n > 20 ORDER BY r, n DESC`).bind(...binds).all();
        return json({ sport: sp, seasonType: stype, season: seasonArg || 'all', rows: r.results || [] });
      } catch (e) {
        return json({ error: String((e && e.message) || e) }, 503);
      }
    }
    try {
      const r = await db.prepare(
        `SELECT season, seasonType, COUNT(*) AS n,
                SUM(rax) AS raxSum,
                SUM(CAST(ROUND(rating) AS INTEGER)) AS roundSum,
                SUM(CASE WHEN rax = CAST(ROUND(rating) AS INTEGER) THEN 1 ELSE 0 END) AS eqRound,
                SUM(CASE WHEN rax = 2 * CAST(ROUND(rating) AS INTEGER) THEN 1 ELSE 0 END) AS eqDouble,
                SUM(CASE WHEN rax = CAST(rating AS INTEGER) THEN 1 ELSE 0 END) AS eqFloor
           FROM gamelog
          WHERE sport = ? AND rating IS NOT NULL AND rax IS NOT NULL
          GROUP BY season, seasonType
          ORDER BY season, seasonType`).bind(sp).all();
      return json({ sport: sp, rows: r.results || [] });
    } catch (e) {
      return json({ error: String((e && e.message) || e) }, 503);
    }
  }

  if (url.searchParams.get('plays') === 'progress') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    /* Counting every play in the table in one go stopped fitting inside D1's
       CPU budget once basketball arrived - a million and a half rows, grouped
       and counted distinct. So it is counted one sport at a time, which keeps
       each query to a range of an index, and the answer is kept for a few
       minutes: the bar refreshes every thirty seconds and nothing it shows
       moves faster than that. */
    /* Rebuilding this scans the whole plays and performances tables, and with
       a three-minute cache every open board rebuilt it at once - a repeating
       pile-up that kept the database overloaded. Now the answer is kept for an
       hour, a stale copy is served while one request rebuilds it in the
       background, and nobody can force a rebuild from outside. */
    const CACHE = 'progress_cache_v1', FRESH_MS = 24 * 3600000, LOCK = 'progress_lock_v1';
    let c = null;
    try { c = JSON.parse((await env.RATEBOARD_KV.get(CACHE)) || 'null'); } catch (e) {}
    const age = c && c.at ? Date.now() - c.at : Infinity;
    if (c && c.body) {
      if (age >= FRESH_MS && waitUntil) {
        let locked = null;
        try { locked = await env.RATEBOARD_KV.get(LOCK); } catch (e) {}
        if (!locked) {
          try { await env.RATEBOARD_KV.put(LOCK, '1', { expirationTtl: 600 }); } catch (e) {}
          waitUntil(buildProgress(env).catch(() => {}));
        }
      }
      return json(Object.assign({}, c.body, { cached: true, ageSeconds: Math.round(age / 1000) }));
    }
    {
      let locked = null;
      try { locked = await env.RATEBOARD_KV.get(LOCK); } catch (e) {}
      if (locked) return json({ at: null, queue: [], perf: [], perfQueue: [], working: null, preparing: true });
      try { await env.RATEBOARD_KV.put(LOCK, '1', { expirationTtl: 600 }); } catch (e) {}
      return json(await buildProgress(env));
    }
  }

  async function buildProgress(env) {
    const db = env.RATEBOARD_DB;
    const CACHE = 'progress_cache_v1';
    await playsReady(db);
    const SPORTS = ['nfl', 'ncaaf', 'mlb', 'nba', 'wnba', 'nhl', 'ncaam'];
    const logged = new Map(), got = new Map();
    for (const sp of SPORTS) {
      try {
        const r = await db.prepare(
          `SELECT season, COUNT(DISTINCT gameId) AS games FROM gamelog
            WHERE sport=? AND seasonType IN (${seasonTypeSql(sp)})
            GROUP BY season`).bind(sp).all();
        for (const x of (r.results || [])) logged.set(`${sp}|${x.season}`, Number(x.games) || 0);
      } catch (e) {}
      try {
        const r = await db.prepare(
          `SELECT season, COUNT(DISTINCT gameId) AS games,
                  SUM(CASE WHEN tags IS NULL THEN 0 ELSE 1 END) AS plays,
                  SUM(CASE WHEN tags IS NOT NULL AND rarity IS NOT NULL THEN 1 ELSE 0 END) AS scored,
                  COUNT(*) AS allPlays
             FROM plays WHERE sport=? GROUP BY season`).bind(sp).all();
        for (const x of (r.results || [])) got.set(`${sp}|${x.season}`,
          { games: Number(x.games) || 0, plays: Number(x.plays) || 0,
            scored: Number(x.scored) || 0, allPlays: Number(x.allPlays) || 0 });
      } catch (e) {}
    }
    let tick = 0;
    try { tick = Number((JSON.parse((await env.RATEBOARD_KV.get('plays_tick_v1')) || '{}') || {}).n) || 0; } catch (e) {}
    const queue = [];
    for (const x of PLAYS_SPORTS) {
      const k = `${x.sport}|${x.season}`;
      let lapped = null;
      try { lapped = await env.RATEBOARD_KV.get(sweptKey(x.sport, x.season)); } catch (e) {}
      const g = got.get(k) || { games: 0, plays: 0, scored: 0, allPlays: 0 };
      queue.push({ sport: x.sport, season: x.season, pri: x.pri || 99,
                   rolling: !!x.rolling, lapped: !!lapped,
                   gamesLogged: logged.get(k) || 0, gamesCollected: g.games,
                   plays: g.plays, scored: g.scored, allPlays: g.allPlays });
    }
    const fresh = queue.filter(x => !x.lapped);
    let working = null;
    if (fresh.length) {
      const top = Math.min(...fresh.map(x => x.pri));
      working = fresh.filter(x => x.pri === top).map(x => `${x.sport} ${x.season}`);
    }
    const perf = [];
    try {
      await perfReady(db);
      const r = await db.prepare(
        `SELECT sport, season, COUNT(*) AS rows_, COUNT(DISTINCT playerId) AS players
           FROM performances GROUP BY sport, season`).all();
      for (const x of (r.results || [])) perf.push(x);
    } catch (e) {}
    const perfQueue = [];
    for (const x of PERF_QUEUE) {
      let fin = null;
      try { fin = await env.RATEBOARD_KV.get(perfDoneKey(x.sport, x.season)); } catch (e) {}
      perfQueue.push({ sport: x.sport, season: x.season, done: !!fin });
    }
    const body = { at: new Date().toISOString(), tick, working, queue, perf, perfQueue };
    try { await env.RATEBOARD_KV.put(CACHE, JSON.stringify({ at: Date.now(), body })); } catch (e) {}
    return body;
  }



  if (url.searchParams.get('plays') === 'seasons') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    // The table set-up only runs when the list is actually rebuilt.
    const body = await savedList(env, waitUntil, 'list_playsseasons_v2', 6 * 3600000, async () => {
      await playsReady(db);
      try {
        const r = await db.prepare(
          `SELECT sport, season, COUNT(*) AS plays, COUNT(DISTINCT gameId) AS games,
                  COUNT(DISTINCT playerId) AS players
             FROM plays GROUP BY sport, season
            HAVING COUNT(*) > 0 ORDER BY sport, season DESC`).all();
        return { seasons: r.results || [] };
      } catch (e) { return null; }
    });
    return body ? json(body) : json({ error: 'the season list is being prepared, try again in a minute' }, 503);
  }

  if (url.searchParams.get('plays') === 'orphans') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    await playsReady(db);
    try {
      const r = await db.prepare(
        `SELECT p.gameId, COUNT(*) AS plays, MIN(p.seasonType) AS seasonType,
                MIN(p.season) AS playSeason,
                (SELECT MIN(g.day) FROM gamelog g WHERE g.sport=p.sport AND g.gameId=p.gameId) AS day,
                (SELECT MIN(g.season) FROM gamelog g WHERE g.sport=p.sport AND g.gameId=p.gameId) AS logSeason
           FROM plays p
          WHERE p.sport=?1 AND p.season=?2
            AND p.gameId NOT IN (SELECT DISTINCT gameId FROM gamelog
                                  WHERE sport=?1 AND season=?2 AND gameId IS NOT NULL)
          GROUP BY p.gameId ORDER BY p.gameId`).bind(sport, Number(season)).all();
      return json({ sport, season, orphanGames: r.results || [] });
    } catch (e) {
      return json({ error: 'could not look for orphans', detail: String((e && e.message) || e) }, 503);
    }
  }

  // Remove every play of one game. Used when a game turns out to belong to
  // another season, or needs collecting again from scratch.
  if (url.searchParams.get('plays') === 'drop') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    const ids = String(url.searchParams.get('gameId') || '')
      .split(',').map(x => x.trim()).filter(x => /^\d+$/.test(x)).slice(0, 50);
    if (!ids.length) return json({ error: 'gameId required' }, 400);
    let removed = 0;
    for (const g of ids) {
      try {
        const r = await db.prepare('DELETE FROM plays WHERE sport=? AND gameId=?')
          .bind(sport, Number(g)).run();
        removed += (r && r.meta && r.meta.changes) || 0;
      } catch (e) {}
    }
    return json({ sport, dropped: ids, rowsRemoved: removed });
  }

  if (url.searchParams.get('plays') === 'diag') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    await playsReady(db);
    const out = {};
    try {
      const t = await db.prepare(
        `SELECT id, label, rarity, altRarity FROM tags WHERE sport=? ORDER BY rarity DESC, label`)
        .bind(sport).all();
      out.tags = (t.results || []);
      out.conflicting = out.tags.filter(x => x.altRarity).map(x => x.label);
    } catch (e) {}
    try {
      const c = await db.prepare(
        `SELECT cat, type, subType, COUNT(*) AS n FROM plays WHERE sport=? AND season=?
         GROUP BY cat, type, subType ORDER BY cat, n DESC`).bind(sport, Number(season)).all();
      out.categories = (c.results || []);
    } catch (e) {}
    try {
      const k = await db.prepare(
        `SELECT label, subType, COUNT(*) AS n, ROUND(AVG(value),2) AS avgRating
           FROM plays WHERE sport=? AND season=? AND cat=205
             AND label NOT LIKE '%-yd FG'
          GROUP BY label, subType ORDER BY n DESC LIMIT 40`)
        .bind(sport, Number(season)).all();
      out.fieldGoalLabels = k.results || [];
    } catch (e) {}
    try {
      const u = await db.prepare(
        `SELECT COUNT(*) AS plays, COUNT(DISTINCT gameId) AS games,
                COUNT(DISTINCT playerId) AS players FROM plays WHERE sport=? AND season=?`)
        .bind(sport, Number(season)).first();
      out.held = u || {};
    } catch (e) {}
    return json(out);
  }

  if (url.searchParams.get('plays') === 'player') {
    /* One player's pack data detail. This used to build the whole season's
       credited plays four times over (for the totals, the rarities, the kinds
       and the top plays) and then keep one player - about 17 seconds of
       database time each for an NBA season, which is what kept overloading
       the database while people clicked through players. Now only this
       player's plays are read, once, through the player indexes, and the
       rest is worked out here. */
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    await playsReady(db);
    const pid = parseInt(url.searchParams.get('playerId') || '0', 10);
    if (!pid) return json({ error: 'playerId required' }, 400);
    /* Kept in KV per player (2026-11-09, Pack data's "Best plays"): a crowd
       opening the same players reads the database once. A finished season's
       copy is kept a week, the season being played half a day. */
    const PKP = `pkp_v1_${sport}_${season}_${pid}`;
    const pkpLive = OTD_LIVE_SEASONS.has(`${sport}:${season}`);
    try { const c = JSON.parse((await env.RATEBOARD_KV.get(PKP)) || 'null'); if (c && c.out && Date.now() - c.at < (pkpLive ? 12 : 168) * 3600000) return json(c.out); } catch (e) {}
    // Only a player nobody has opened lately reads the database: at most 40 of those per person every 10 minutes.
    if (!(await allow(url.origin, 'pkp:' + clientIp(request), 40, 600))) return json({ error: 'Too many players opened - wait a few minutes.' }, 429);
    const out = { sport, season, playerId: pid };
    let n = 0;
    const CREDITED_P = CREDITED.replace(/FROM plays WHERE sport=\?1 AND season=\?2 AND/g,
      () => `FROM plays WHERE sport=?1 AND season=?2 AND ${['playerId', 'player2Id', 'player3Id'][n++]} = ?3 AND`);
    try {
      const rows = (await db.prepare(
        `SELECT pid, pname, gameId, rarity, value, cat, type, subType, id, day, tags FROM (${CREDITED_P}) WHERE pid = ?3`)
        .bind(sport, Number(season), pid).all()).results || [];
      const r2 = x => Math.round(x * 100) / 100, r1 = x => Math.round(x * 10) / 10;
      const vals = rows.map(r => Number(r.value) || 0);
      out.player = rows.reduce((a, r) => (r.pname && (!a || r.pname > a)) ? r.pname : a, null);
      out.plays = rows.length; out.allPlays = rows.length;
      out.games = new Set(rows.map(r => r.gameId)).size;
      out.avgRating = rows.length ? r2(vals.reduce((a, v) => a + v, 0) / rows.length) : null;
      out.bestRating = rows.length ? r1(Math.max(...vals)) : null;
      out.byRarity = {};
      for (const r of rows) { const k = Number(r.rarity) || 0; out.byRarity[k] = (out.byRarity[k] || 0) + 1; }
      const fam = new Map();
      for (const r of rows) {
        const k = `${r.cat}|${r.type}|${r.subType}`;
        const f = fam.get(k) || { cat: r.cat, type: r.type, subType: r.subType, n: 0, sum: 0, max: -Infinity };
        f.n++; f.sum += Number(r.value) || 0; f.max = Math.max(f.max, Number(r.value) || 0);
        fam.set(k, f);
      }
      out.kinds = [...fam.values()].sort((a, b) => b.n - a.n).map(f => ({ cat: f.cat, type: f.type, subType: f.subType, n: f.n,
        avgRating: r2(f.sum / f.n), bestRating: r1(f.max),
        family: playFamily(f.cat == null ? null : Number(f.cat), f.type, f.subType) }));
      const top = rows.slice().sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0)).slice(0, 600);   // 600 (was 250): enough to check a player's rarities
      // Labels for the top plays, and a date from the game log where the
      // feed carried none.
      const ids = top.map(r => Number(r.id)).filter(Number.isFinite);
      const label = new Map(), dayOf = new Map();
      for (let i = 0; i < ids.length; i += 90) {
        const q = await db.prepare(`SELECT id, label FROM plays WHERE id IN (${ids.slice(i, i + 90).join(',')})`).all();
        for (const x of (q.results || [])) label.set(Number(x.id), x.label);
      }
      const noDay = [...new Set(top.filter(r => !r.day).map(r => Number(r.gameId)).filter(Number.isFinite))];
      for (let i = 0; i < noDay.length; i += 90) {
        const q = await db.prepare(`SELECT gameId, MIN(day) AS day FROM gamelog WHERE sport=? AND season IN (${Array.from({ length: new Date().getUTCFullYear() - 2012 }, (_, i) => 2014 + i).join(',')}) AND gameId IN (${noDay.slice(i, i + 90).join(',')}) GROUP BY gameId`)
          .bind(sport).all();
        for (const x of (q.results || [])) dayOf.set(Number(x.gameId), x.day);
      }
      out.top = top.map(r => ({ id: r.id, day: r.day || dayOf.get(Number(r.gameId)) || null, gameId: r.gameId,
        label: label.get(Number(r.id)) || null, value: r.value, rarity: Number(r.rarity) || 0, cat: r.cat, tags: r.tags }));
      // Coverage: the player's games from the game log, and how many of
      // them have plays collected - checked game by game, not by reading
      // the whole season's plays.
      const g = (await db.prepare(
        `SELECT MAX(CASE WHEN seasonType = 'allstar' THEN NULL ELSE team END) AS team, gameId FROM gamelog WHERE sport=?1 AND season=?2 AND playerId=?3
           AND seasonType IN (${seasonTypeSql(sport)}) GROUP BY gameId`).bind(sport, Number(season), pid).all()).results || [];
      out.team = g.reduce((a, x) => a || x.team, null);
      out.gamesPlayed = g.length || null;
      const gids = g.map(x => Number(x.gameId)).filter(Number.isFinite);
      /* Games with plays, from the player's own plays already loaded above.
         The old per-game count over the plays table couldn't use an index and
         read all 6 million rows every time a player was opened - 16 billion
         rows on 2 November. */
      const have = new Set(rows.map(r => Number(r.gameId)).filter(Number.isFinite));
      const swept = gids.filter(x => have.has(x)).length;
      out.gamesCollected = swept || null;
    } catch (e) {
      return json({ error: 'could not read the player', detail: String((e && e.message) || e) }, 503);
    }
    // Tag names for whatever showed up, so the detail can print them.
    try {
      const ids = new Set();
      for (const r of out.top) for (const b of String(r.tags || '').split(',')) {
        const n = Number(b); if (n) ids.add(n);
      }
      out.tagNames = {};
      if (ids.size) {
        const t = await db.prepare(
          `SELECT id, label FROM tags WHERE sport=? AND id IN (${[...ids].join(',')})`)
          .bind(sport).all();
        for (const x of (t.results || [])) out.tagNames[x.id] = x.label;
      }
    } catch (e) {}
    try { await env.RATEBOARD_KV.put(PKP, JSON.stringify({ at: Date.now(), out }), { expirationTtl: (pkpLive ? 12 : 168) * 3600 }); } catch (e) {}
    return json(out);
  }

  // A play's rarity is the highest rarity among its tags, which is how the
  // game decides it. Worked out here rather than at write time, because the
  // tag table is still filling in while plays are being collected.
  if (url.searchParams.get('plays') === 'score') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    await playsReady(db);
    let tagRar = new Map(), tagKeyById = new Map();
    const notPlay = new Set();
    try {
      const t = await db.prepare('SELECT id, rarity, label, hash, kind FROM tags WHERE sport=?')
        .bind(sport).all();
      for (const r of (t.results || [])) {
        // A performance tag belongs to a whole game, never to a snap. An
        // unseeded tag has no kind yet and is left alone.
        if (r.kind && r.kind !== 'play') { notPlay.add(Number(r.id)); continue; }
        tagRar.set(Number(r.id), Number(r.rarity) || 0);
        // The hashtag is what the rules are named after; the label is only
        // what the app prints.
        tagKeyById.set(Number(r.id), tagKey(r.hash || r.label));
      }
    } catch (e) {}
    if (!tagRar.size) return json({ error: 'no tags collected yet for this sport' }, 400);
    // Clear every score so the ordinary forward walk redoes the season. Used
    // when the rules or the tag table have changed under it.
    if (url.searchParams.get('reset') === '1') {
      try {
        await db.prepare('UPDATE plays SET rarity=NULL WHERE sport=? AND season=?')
          .bind(sport, Number(season)).run();
      } catch (e) { return json({ error: 'could not clear scores' }, 503); }
      return json({ sport, season, cleared: true });
    }
    let rows = [];
    try {
      const r = await db.prepare(
        `SELECT id, tags, cat, type, subType FROM plays WHERE sport=? AND season=? AND tags IS NOT NULL
         ${url.searchParams.get('all') === '1' ? '' : 'AND rarity IS NULL'}
         ORDER BY id LIMIT ${SCORE_BATCH}`).bind(sport, Number(season)).all();
      rows = r.results || [];
    } catch (e) { return json({ error: 'could not read plays' }, 503); }
    /* The ids are grouped by the rarity they came out at and written a few
       hundred at a time, so eight thousand plays cost about twenty statements
       rather than eight thousand. The sport has to be named: an id alone no
       longer points at one row. */
    const byLevel = new Map();
    let unknown = 0;
    const RULES = rulesFor(sport);
    const PINS = pinsFor(sport);
    const CEIL = baseCeiling(sport);
    const fam = {};
    for (const r of rows) {
      const spl = String(sport || '').toLowerCase();
      const cat = r.cat == null ? null : Number(r.cat);
      const f = playFamily(cat, r.type, r.subType, spl, 1);
      let best = 0, miss = false;
      for (const bit of String(r.tags).split(',')) {
        const id = Number(bit);
        if (!id || notPlay.has(id)) continue;
        // A pinned id has a name even when the tag table has never seen it.
        const key = tagKeyById.get(id) || PINS[id] || null;
        // The harvested number is the floor; a rule for this family wins.
        const rule = key ? RULES[key] : null;
        const ruled = rule ? (rule[f] != null ? rule[f] : rule['*']) : null;
        if (ruled == null && !tagRar.has(id)) { miss = true; continue; }
        const lvl = ruled != null ? ruled : Math.min(tagRar.get(id), CEIL);
        best = Math.max(best, lvl);
      }
      if (miss) unknown++;
      const cap = fumbleCap(cat, r.type, r.subType);
      if (cap != null && best > cap) best = cap;
      fam[f] = (fam[f] || 0) + 1;
      /* The second and third names on the play are worth working out again:
         in hockey the same row is a goal to one man and an assist to another.
         Everywhere else the family is the same for all of them, so this costs
         one comparison and the answer is reused. */
      const slots = { 1: best || 0 };
      for (const slot of [2, 3]) {
        const f2 = playFamily(cat, r.type, r.subType, spl, slot);
        if (f2 === f) { slots[slot] = slots[1]; continue; }
        let b2 = 0;
        for (const bit of String(r.tags).split(',')) {
          const id = Number(bit);
          if (!id || notPlay.has(id)) continue;
          const key = tagKeyById.get(id) || PINS[id] || null;
          const rule = key ? RULES[key] : null;
          const ruled = rule ? (rule[f2] != null ? rule[f2] : rule['*']) : null;
          if (ruled == null && !tagRar.has(id)) continue;
          b2 = Math.max(b2, ruled != null ? ruled : Math.min(tagRar.get(id), CEIL));
        }
        slots[slot] = b2;
      }
      for (const slot of [1, 2, 3]) {
        const col = slot === 1 ? 'rarity' : `rarity${slot}`;
        const k = `${col}|${slots[slot]}`;
        if (!byLevel.has(k)) byLevel.set(k, []);
        byLevel.get(k).push(Number(r.id));
      }
    }
    /* The ids go into the statement as numbers rather than as bound values:
       D1 allows only a hundred bound parameters per statement, and binding
       them silently matched nothing, so the same rows were read and rewritten
       for ever. They come from this database as integers and are coerced
       again here, so nothing but a number can reach the text. */
    const writes = [];
    for (const [k, ids] of byLevel) {
      const [col, lvlText] = String(k).split('|');
      const lvl = Number(lvlText);
      // The column name is one of three literals chosen above, never input.
      const COL = col === 'rarity2' ? 'rarity2' : col === 'rarity3' ? 'rarity3' : 'rarity';
      for (let i = 0; i < ids.length; i += 800) {
        const list = ids.slice(i, i + 800).map(x => Number(x))
          .filter(Number.isFinite).join(',');
        if (!list) continue;
        writes.push(db.prepare(
          `UPDATE plays SET ${COL}=? WHERE sport=? AND id IN (${list})`).bind(lvl, sport));
      }
    }
    for (let i = 0; i < writes.length; i += 10) {
      try { await db.batch(writes.slice(i, i + 10)); } catch (e) {}
    }
    // Which of the named top-end tags we still have no id for: until one
    // turns up in a listing, a play carrying it cannot be recognised.
    const haveKeys = new Set([...tagKeyById.values(), ...Object.values(PINS)]);
    const missingRuleTags = Object.keys(RULES).filter(k => !haveKeys.has(k));
    return json({ sport, season, scored: rows.length, tagsKnown: tagRar.size,
                  playsWithAnUnknownTag: unknown, families: fam, missingRuleTags });
  }

  /* Team packs (Dennis, 2026-11-09): MLB, NBA, NFL and CFB team packs are 1
     performance card and 3 play cards, drawn only from cards made while the
     player was on that team (Ohtani's WBC cards are Japan's, not the
     Dodgers'). Per team: its play cards and how many of each top rarity. A
     card is the team of the player it's credited to - a strikeout is the
     pitcher's, so it goes to the fielding team. Built once per season (a full
     read of the season's plays), saved in KV - finished seasons for 30 days,
     the season being played for a day - and built in the background. */
  /* One team's pack, opened (Dennis, 2026-11-11): its best performances (games
     rated .5+), its best plays, and the tag rarities to split them by. */
  if (url.searchParams.get('plays') === 'teamtop') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    if (!['mlb', 'nba', 'nfl', 'ncaaf'].includes(sport)) return json({ error: 'Team packs are MLB, NBA, NFL and CFB.' }, 400);
    const se = Number(season), tid = parseInt(url.searchParams.get('teamId') || '0', 10);
    if (!tid) return json({ error: 'teamId required' }, 400);
    const K = `pkteamtop_v2_${sport}_${se}_${tid}`;
    try { const c = JSON.parse((await env.RATEBOARD_KV.get(K)) || 'null'); if (c) return json(c); } catch (e) {}
    try {
      await playsReady(db); await perfReady(db);
      const pl = await db.prepare(`
        WITH c AS (
          SELECT id, playerId AS pid, player AS pname, gameId, day, value, rarity, tags FROM plays
           WHERE sport=?1 AND season=?2 AND teamId=?3 AND ${CARD_SQL} AND NOT ${STRIKEOUT}
          UNION ALL
          SELECT id, player2Id AS pid, player2 AS pname, gameId, day, value, COALESCE(rarity2, rarity) AS rarity, tags FROM plays
           WHERE sport=?1 AND season=?2 AND ${CARD_SQL}
             AND player2Id IS NOT NULL AND player2Id <> COALESCE(playerId, -1)
             AND (${PASS_CREDIT} OR ${STRIKEOUT} OR ${HOCKEY_SECOND})
             AND (CASE WHEN ${STRIKEOUT} THEN oppTeamId ELSE teamId END) = ?3)
        SELECT c.id, c.pid, c.pname, c.day, c.value, COALESCE(c.rarity, 0) AS rarity, c.tags, p.label
          FROM c JOIN plays p ON p.id = c.id ORDER BY c.value DESC LIMIT 150`).bind(sport, se, tid).all();
      const pf = await db.prepare(`SELECT id, playerId AS pid, player AS pname, gameId, day, opponent, value, tags FROM performances
          WHERE sport=? AND season=? AND teamId=? AND played=1 AND value >= 0.5 ORDER BY value DESC LIMIT 150`).bind(sport, se, tid).all();
      // Tag rarities: Dennis's tag lists first, Real's tag table for the rest (as the team build does).
      const mine = new Map(), tr = new Map(), names = {};
      for (const d of (TAG_DEFS[sport] || [])) { const lv = { iconic: 7, mystic: 6, legendary: 5 }[d.rarity]; if (!lv) continue;
        for (const h of [d.tag].concat(d.alias || [])) mine.set(String(h).replace(/^#/, '').toLowerCase(), lv); }
      const norm = v => String(v || '').replace(/^#/, '').replace(/[\s-]+/g, '').toLowerCase();
      for (const t of ((await db.prepare('SELECT id, rarity, hash, label FROM tags WHERE sport=?').bind(sport).all()).results || [])) {
        tr.set(Number(t.id), mine.get(norm(t.hash)) || mine.get(norm(t.label)) || Number(t.rarity) || 0); names[t.id] = t.label; }
      const tagList = v => String(v || '').split(',').map(Number).filter(Boolean);
      let lvs = new Map(); try { lvs = await statTagLevels(db, sport, se); } catch (e) {}
      const perfs = (pf.results || []).map(x => { const ids = tagList(x.tags);
        return { id: x.id, pid: x.pid, player: x.pname, day: x.day, opponent: x.opponent, value: x.value,
          rarity: Math.max(ids.reduce((m, i) => Math.max(m, tr.get(i) || 0), 0), lvs.get(`${x.pid}|${x.gameId}`) || 0), tags: ids.map(i => names[i]).filter(Boolean) }; });
      // The pack's rare performances first, then the best-rated.
      perfs.sort((a, b) => (b.rarity >= 5 ? b.rarity : 0) - (a.rarity >= 5 ? a.rarity : 0) || (Number(b.value) || 0) - (Number(a.value) || 0));
      const plays = (pl.results || []).map(x => ({ id: x.id, pid: x.pid, player: x.pname, day: x.day, value: x.value, rarity: Number(x.rarity) || 0,
        label: x.label, tags: tagList(x.tags).map(i => names[i]).filter(Boolean) }));
      const out = { sport, season: se, teamId: tid, at: Date.now(), perfs, plays };
      try { await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 12 * 3600 }); } catch (e) {}
      return json(out);
    } catch (e) { return json({ error: 'Team data is busy right now - try again shortly.' }, 503); }
  }
  if (url.searchParams.get('plays') === 'teams') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    if (!['mlb', 'nba', 'nfl', 'ncaaf'].includes(sport)) return json({ error: 'Team packs are MLB, NBA, NFL and CFB.' }, 400);
    const se = Number(season), K = `pkteams_v11_${sport}_${se}`, L = `pkteams_lock_${sport}_${se}`;
    const live = OTD_LIVE_SEASONS.has(`${sport}:${se}`);
    let c = null; try { c = JSON.parse((await env.RATEBOARD_KV.get(K)) || 'null'); } catch (e) {}
    const fresh = c && Date.now() - c.at < (live ? 86400000 : 30 * 86400000);
    // Never a wait (Dennis, 2026-11-11): while a new build runs, the last version's numbers are shown.
    let old = null;
    if (!c) for (const v of [10, 9]) { try { old = JSON.parse((await env.RATEBOARD_KV.get(`pkteams_v${v}_${sport}_${se}`)) || 'null'); } catch (e) {} if (old && (old.rows || []).length) break; old = null; }
    if (c && fresh) return json({ sport, season: se, at: c.at, rows: c.rows, ...(c.sides != null ? { sides: c.sides } : {}) });
    let locked = null; try { locked = await env.RATEBOARD_KV.get(L); } catch (e) {}
    if (!locked) {
      try { await env.RATEBOARD_KV.put(L, '1', { expirationTtl: 300 }); } catch (e) {}
      const build = (async () => {
        await playsReady(db);
        const r = await db.prepare(`
          WITH c AS (
            SELECT teamId AS t, rarity FROM plays WHERE sport=?1 AND season=?2 AND ${CARD_SQL} AND NOT ${STRIKEOUT}
            UNION ALL
            SELECT CASE WHEN ${STRIKEOUT} THEN oppTeamId ELSE teamId END AS t, COALESCE(rarity2, rarity) AS rarity
              FROM plays WHERE sport=?1 AND season=?2 AND ${CARD_SQL}
               AND player2Id IS NOT NULL AND player2Id <> COALESCE(playerId, -1)
               AND (${PASS_CREDIT} OR ${STRIKEOUT} OR ${HOCKEY_SECOND}))
          SELECT t AS teamId, COUNT(*) AS plays,
                 SUM(CASE WHEN rarity = 7 THEN 1 ELSE 0 END) AS iconic,
                 SUM(CASE WHEN rarity = 6 THEN 1 ELSE 0 END) AS mystic,
                 SUM(CASE WHEN rarity = 5 THEN 1 ELSE 0 END) AS legendary,
                 SUM(CASE WHEN rarity = 4 THEN 1 ELSE 0 END) AS epic
            FROM c WHERE t IS NOT NULL GROUP BY t`).bind(sport, se).all();
        let rows = r.results || [];
        const sides = rows.length;
        /* Each team's code: a sample of its plays, matched to those players'
           games in the game log, most common code wins (one play could miss -
           a player with no game log row, a trade). A side with no code at all
           is a WBC, All-Star or exhibition side: not a team pack, left out. */
        /* Real's own team ids and codes, from the performances table: one
           read for the whole season. The per-team lookups above only fill the
           few it doesn't name (they cost a query each, and a build has a cap
           on queries - the last teams came back nameless before). */
        try {
          await perfReady(db);
          const pr = await db.prepare(`SELECT teamId, team, COUNT(*) AS n FROM performances
              WHERE sport=? AND season=? AND teamId IS NOT NULL AND team IS NOT NULL AND team <> ''
              GROUP BY teamId, team`).bind(sport, se).all();
          const best = new Map();
          for (const q of pr.results || []) { const o = best.get(q.teamId); if (!o || q.n > o.n) best.set(q.teamId, q); }
          for (const x of rows) { const q = best.get(x.teamId); if (q) x.team = q.team; }
        } catch (e) {}
        // MLB's clubs are ids 108-158; the WBC nations and All-Star sides aren't team packs.
        if (sport === 'mlb') rows = rows.filter(x => x.teamId >= 108 && x.teamId <= 158);
        /* Any it doesn't name: one query over the season's plays, each side's
           players matched to their game log rows (then the same from the
           other side - plays made against it). One query, not one a team: a
           build may only make so many, and per-team lookups ran out of them
           part way (CFB came back with 30 teams, then none). */
        const fill = async (sql) => {
          const miss = new Set(rows.filter(x => !x.team).map(x => x.teamId));
          if (!miss.size) return;
          try {
            const q = await db.prepare(sql).bind(sport, se).all();
            const best = new Map();
            for (const z of q.results || []) { if (!miss.has(z.t) || !z.c) continue; const o = best.get(z.t); if (!o || z.n > o.n) best.set(z.t, z); }
            for (const x of rows) if (!x.team && best.has(x.teamId)) x.team = String(best.get(x.teamId).c);
          } catch (e) {}
        };
        // One look-up per player and side (his first game for it), not per play.
        await fill(`WITH tp AS (SELECT teamId AS t, playerId, MIN(gameId) AS gid FROM plays
              WHERE sport=?1 AND season=?2 AND playerId IS NOT NULL AND teamId IS NOT NULL GROUP BY teamId, playerId)
            SELECT tp.t AS t, g.team AS c, COUNT(*) AS n FROM tp
              JOIN gamelog g ON g.sport=?1 AND g.season=?2 AND g.playerId=tp.playerId AND g.gameId=tp.gid
             WHERE g.team IS NOT NULL AND g.team <> '' GROUP BY tp.t, g.team`);
        await fill(`WITH tp AS (SELECT oppTeamId AS t, playerId, MIN(gameId) AS gid FROM plays
              WHERE sport=?1 AND season=?2 AND playerId IS NOT NULL AND oppTeamId IS NOT NULL GROUP BY oppTeamId, playerId)
            SELECT tp.t AS t, g.opponent AS c, COUNT(*) AS n FROM tp
              JOIN gamelog g ON g.sport=?1 AND g.season=?2 AND g.playerId=tp.playerId AND g.gameId=tp.gid
             WHERE g.opponent IS NOT NULL AND g.opponent <> '' GROUP BY tp.t, g.opponent`);
        /* Only real teams: MLB's are ids 108-158 (the WBC nations, the
           All-Star sides and exhibition opponents are not team packs), and a
           side nobody can name isn't one either. */
        rows = rows.filter(x => x.team && (sport !== 'mlb' || (x.teamId >= 108 && x.teamId <= 158)));
        /* The pack's one performance card: each team's performances (games
           played, rated .5 or higher - lower ones aren't in team packs), and how many carry an Iconic, Mystic, Legendary or Epic
           tag - a performance's rarity is its highest tag's. Grouped by tag
           set in the query, so it reads the season once and returns little. */
        try {
          const tr = new Map();
          // Dennis's own tag lists say which performance tags are Iconic, Mystic and Legendary; Real's tag table fills in the rest.
          const mine = new Map();
          for (const d of (TAG_DEFS[sport] || [])) { const lv = { iconic: 7, mystic: 6, legendary: 5 }[d.rarity]; if (!lv) continue;
            for (const h of [d.tag].concat(d.alias || [])) mine.set(String(h).replace(/^#/, '').toLowerCase(), lv); }
          const norm = v => String(v || '').replace(/^#/, '').replace(/[\s-]+/g, '').toLowerCase();
          for (const t of ((await db.prepare('SELECT id, rarity, hash, label FROM tags WHERE sport=?').bind(sport).all()).results || []))
            tr.set(Number(t.id), mine.get(norm(t.hash)) || mine.get(norm(t.label)) || Number(t.rarity) || 0);
          const pf = await db.prepare(`SELECT teamId AS t, tags, COUNT(*) AS n FROM performances
              WHERE sport=? AND season=? AND played=1 AND value >= 0.5 AND teamId IS NOT NULL GROUP BY teamId, tags`).bind(sport, se).all();
          const by = new Map();
          for (const z of pf.results || []) {
            const o = by.get(z.t) || by.set(z.t, { perfs: 0, pIconic: 0, pMystic: 0, pLegendary: 0, pEpic: 0 }).get(z.t);
            let top = 0; for (const id of String(z.tags || '').split(',')) top = Math.max(top, tr.get(Number(id)) || 0);
            o.perfs += z.n; if (top === 7) o.pIconic += z.n; else if (top === 6) o.pMystic += z.n; else if (top === 5) o.pLegendary += z.n; else if (top === 4) o.pEpic += z.n;
          }
          // Stat-line tags lift a performance's rarity where Real's tags haven't come in.
          try {
            const lv = await statTagLevels(db, sport, se);
            const pids = [...new Set([...lv.keys()].map(k => Number(k.split('|')[0])))];
            for (let i = 0; i < pids.length; i += 80) {
              const part = pids.slice(i, i + 80);
              const rs = ((await db.prepare(`SELECT playerId, gameId, teamId, tags FROM performances WHERE sport=? AND season=? AND played=1 AND value >= 0.5
                  AND teamId IS NOT NULL AND playerId IN (${part.map(() => '?').join(',')})`).bind(sport, se, ...part).all()).results) || [];
              for (const z of rs) { const l = lv.get(`${z.playerId}|${z.gameId}`); if (!l) continue;
                let top = 0; for (const id of String(z.tags || '').split(',')) top = Math.max(top, tr.get(Number(id)) || 0);
                if (l <= top) continue;
                const o = by.get(z.teamId); if (!o) continue;
                const B = { 7: 'pIconic', 6: 'pMystic', 5: 'pLegendary', 4: 'pEpic' };
                if (B[top] && o[B[top]] > 0) o[B[top]]--;
                o[B[l]] = (o[B[l]] || 0) + 1; }
            }
          } catch (e) {}
          for (const x of rows) Object.assign(x, by.get(x.teamId) || { perfs: 0 });
        } catch (e) {}
        // Nothing named: keep the empty answer an hour, not a month.
        await env.RATEBOARD_KV.put(K, JSON.stringify({ at: Date.now(), rows, ...(rows.length ? {} : { sides }) }), { expirationTtl: rows.length ? 60 * 86400 : 3600 });
      })().catch(() => {}).finally(() => env.RATEBOARD_KV.delete(L).catch(() => {}));
      try { waitUntil(build); } catch (e) {}
    }
    if (c) return json({ sport, season: se, at: c.at, rows: c.rows, stale: true });
    if (old) return json({ sport, season: se, at: old.at, rows: old.rows, stale: true, updating: true });
    return json({ building: true });
  }

  // One row per player: how many card plays they have and how many are the
  // top tier. Everything else is in the table behind it.
  if (url.searchParams.get('plays') === 'board') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    await playsReady(db);
    const q = String(url.searchParams.get('q') || '').slice(0, 60);
    // Odds off a handful of plays say nothing, so the board starts at ten.
    const minPlays = Math.max(0, Math.min(500,
      parseInt(url.searchParams.get('min') || '10', 10) || 0));

    /* One or many seasons. Each is queried on its own and the results are
       concatenated, so a player who appears in three seasons gets three rows
       rather than one blended one - their 2023 odds and their 2026 odds are
       different questions. */
    const pairs = [];
    for (const bit of String(url.searchParams.get('seasons') || '').split(',').slice(0, 12)) {
      const [sp, se] = String(bit).split(':');
      if (sp && /^\d{4}$/.test(String(se || ''))) pairs.push({ sport: sp, season: Number(se) });
    }
    if (!pairs.length) pairs.push({ sport, season: Number(season) });

    const rows = [], errors = [];
    for (const pr of pairs) {
      try {
        // From the saved copy, filtered here: no heavy read per visit.
        const all = await packSeasonRows(db, pr.sport, pr.season, waitUntil);
        const ql = q.toLowerCase();
        for (const x of all) {
          if (Number(x.plays) < minPlays) continue;
          if (ql && !String(x.player || '').toLowerCase().includes(ql)) continue;
          rows.push(x);
        }
      } catch (e) {
        // One bad season must not take the rest down, but swallowing the
        // reason turns a broken query into an empty table, which is worse.
        errors.push({ sport: pr.sport, season: pr.season,
                      error: String((e && e.message) || e).slice(0, 300) });
      }
    }
    rows.sort((a, b) => b.plays - a.plays);
    return json(Object.assign({ seasons: pairs, q, minPlays, rows },
      errors.length ? { errors } : {}));
  }

  if (url.searchParams.get('plays') === 'player') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    await playsReady(db);
    const pid = parseInt(url.searchParams.get('playerId') || '0', 10);
    if (!pid) return json({ error: 'playerId required' }, 400);
    const out = { sport, season, playerId: pid };
    try {
      const head = await db.prepare(
        `WITH credited AS (${CREDITED})
         SELECT MAX(pname) AS player, COUNT(*) AS plays, COUNT(*) AS allPlays,
                COUNT(DISTINCT gameId) AS games,
                ROUND(AVG(value), 2) AS avgRating, ROUND(MAX(value), 1) AS bestRating
           FROM credited WHERE pid = ?3`)
        .bind(sport, Number(season), pid).first();
      Object.assign(out, head || {});
      const cov = await db.prepare(
        `SELECT MAX(CASE WHEN seasonType = 'allstar' THEN NULL ELSE team END) AS team, COUNT(DISTINCT gameId) AS played,
                COUNT(DISTINCT CASE WHEN gameId IN
                  (SELECT DISTINCT gameId FROM plays WHERE sport=?1 AND season=?2)
                  THEN gameId END) AS swept
           FROM gamelog WHERE sport=?1 AND season=?2 AND playerId=?3
             AND seasonType IN (${seasonTypeSql(sport)})`)
        .bind(sport, Number(season), pid).first();
      if (cov) {
        out.team = cov.team || null;
        out.gamesPlayed = Number(cov.played) || null;
        out.gamesCollected = Number(cov.swept) || null;
      }
      const rar = await db.prepare(
        `WITH credited AS (${CREDITED})
         SELECT COALESCE(rarity,0) AS r, COUNT(*) AS n FROM credited
          WHERE pid = ?3 GROUP BY r ORDER BY r`)
        .bind(sport, Number(season), pid).all();
      out.byRarity = {};
      for (const x of (rar.results || [])) out.byRarity[x.r] = Number(x.n);
      const fam = await db.prepare(
        `WITH credited AS (${CREDITED})
         SELECT cat, type, subType, COUNT(*) AS n,
                ROUND(AVG(value),2) AS avgRating, ROUND(MAX(value),1) AS bestRating
           FROM credited WHERE pid = ?3
          GROUP BY cat, type, subType ORDER BY n DESC`)
        .bind(sport, Number(season), pid).all();
      out.kinds = (fam.results || []).map(x => Object.assign({}, x,
        { family: playFamily(x.cat == null ? null : Number(x.cat), x.type, x.subType) }));
      // The game feed rarely carries a date, but the game log always knows
      // when the game was, so the day comes from there.
      const top = await db.prepare(
        `WITH credited AS (${CREDITED})
         SELECT c.id, COALESCE(c.day, (SELECT g.day FROM gamelog g
             WHERE g.sport=?1 AND g.gameId=c.gameId LIMIT 1)) AS day,
                c.gameId, p.label, c.value, COALESCE(c.rarity,0) AS rarity, c.cat, c.tags
           FROM credited c JOIN plays p ON p.id = c.id
          WHERE c.pid = ?3 ORDER BY c.value DESC LIMIT 250`)
        .bind(sport, Number(season), pid).all();
      out.top = top.results || [];
    } catch (e) {
      return json({ error: 'could not read the player', detail: String((e && e.message) || e) }, 503);
    }
    // Tag names for whatever showed up, so the detail can print them.
    try {
      const ids = new Set();
      for (const r of out.top) for (const b of String(r.tags || '').split(',')) {
        const n = Number(b); if (n) ids.add(n);
      }
      out.tagNames = {};
      if (ids.size) {
        const t = await db.prepare(
          `SELECT id, label FROM tags WHERE sport=? AND id IN (${[...ids].join(',')})`)
          .bind(sport).all();
        for (const x of (t.results || [])) out.tagNames[x.id] = x.label;
      }
    } catch (e) {}
    return json(out);
  }

  // A play's rarity is the highest rarity among its tags, which is how the
  // game decides it. Worked out here rather than at write time, because the
  // tag table is still filling in while plays are being collected.
  if (url.searchParams.get('plays') === 'score') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    await playsReady(db);
    let tagRar = new Map(), tagKeyById = new Map();
    const notPlay = new Set();
    try {
      const t = await db.prepare('SELECT id, rarity, label, hash, kind FROM tags WHERE sport=?')
        .bind(sport).all();
      for (const r of (t.results || [])) {
        // A performance tag belongs to a whole game, never to a snap. An
        // unseeded tag has no kind yet and is left alone.
        if (r.kind && r.kind !== 'play') { notPlay.add(Number(r.id)); continue; }
        tagRar.set(Number(r.id), Number(r.rarity) || 0);
        // The hashtag is what the rules are named after; the label is only
        // what the app prints.
        tagKeyById.set(Number(r.id), tagKey(r.hash || r.label));
      }
    } catch (e) {}
    if (!tagRar.size) return json({ error: 'no tags collected yet for this sport' }, 400);
    // Clear every score so the ordinary forward walk redoes the season. Used
    // when the rules or the tag table have changed under it.
    if (url.searchParams.get('reset') === '1') {
      try {
        await db.prepare('UPDATE plays SET rarity=NULL WHERE sport=? AND season=?')
          .bind(sport, Number(season)).run();
      } catch (e) { return json({ error: 'could not clear scores' }, 503); }
      return json({ sport, season, cleared: true });
    }
    let rows = [];
    try {
      const r = await db.prepare(
        `SELECT id, tags, cat, type, subType FROM plays WHERE sport=? AND season=? AND tags IS NOT NULL
         ${url.searchParams.get('all') === '1' ? '' : 'AND rarity IS NULL'}
         ORDER BY id LIMIT ${SCORE_BATCH}`).bind(sport, Number(season)).all();
      rows = r.results || [];
    } catch (e) { return json({ error: 'could not read plays' }, 503); }
    /* The ids are grouped by the rarity they came out at and written a few
       hundred at a time, so eight thousand plays cost about twenty statements
       rather than eight thousand. The sport has to be named: an id alone no
       longer points at one row. */
    const byLevel = new Map();
    let unknown = 0;
    const RULES = rulesFor(sport);
    const PINS = pinsFor(sport);
    const CEIL = baseCeiling(sport);
    const fam = {};
    for (const r of rows) {
      const spl = String(sport || '').toLowerCase();
      const cat = r.cat == null ? null : Number(r.cat);
      const f = playFamily(cat, r.type, r.subType, spl, 1);
      let best = 0, miss = false;
      for (const bit of String(r.tags).split(',')) {
        const id = Number(bit);
        if (!id || notPlay.has(id)) continue;
        // A pinned id has a name even when the tag table has never seen it.
        const key = tagKeyById.get(id) || PINS[id] || null;
        // The harvested number is the floor; a rule for this family wins.
        const rule = key ? RULES[key] : null;
        const ruled = rule ? (rule[f] != null ? rule[f] : rule['*']) : null;
        if (ruled == null && !tagRar.has(id)) { miss = true; continue; }
        const lvl = ruled != null ? ruled : Math.min(tagRar.get(id), CEIL);
        best = Math.max(best, lvl);
      }
      if (miss) unknown++;
      const cap = fumbleCap(cat, r.type, r.subType);
      if (cap != null && best > cap) best = cap;
      fam[f] = (fam[f] || 0) + 1;
      /* The second and third names on the play are worth working out again:
         in hockey the same row is a goal to one man and an assist to another.
         Everywhere else the family is the same for all of them, so this costs
         one comparison and the answer is reused. */
      const slots = { 1: best || 0 };
      for (const slot of [2, 3]) {
        const f2 = playFamily(cat, r.type, r.subType, spl, slot);
        if (f2 === f) { slots[slot] = slots[1]; continue; }
        let b2 = 0;
        for (const bit of String(r.tags).split(',')) {
          const id = Number(bit);
          if (!id || notPlay.has(id)) continue;
          const key = tagKeyById.get(id) || PINS[id] || null;
          const rule = key ? RULES[key] : null;
          const ruled = rule ? (rule[f2] != null ? rule[f2] : rule['*']) : null;
          if (ruled == null && !tagRar.has(id)) continue;
          b2 = Math.max(b2, ruled != null ? ruled : Math.min(tagRar.get(id), CEIL));
        }
        slots[slot] = b2;
      }
      for (const slot of [1, 2, 3]) {
        const col = slot === 1 ? 'rarity' : `rarity${slot}`;
        const k = `${col}|${slots[slot]}`;
        if (!byLevel.has(k)) byLevel.set(k, []);
        byLevel.get(k).push(Number(r.id));
      }
    }
    /* The ids go into the statement as numbers rather than as bound values:
       D1 allows only a hundred bound parameters per statement, and binding
       them silently matched nothing, so the same rows were read and rewritten
       for ever. They come from this database as integers and are coerced
       again here, so nothing but a number can reach the text. */
    const writes = [];
    for (const [k, ids] of byLevel) {
      const [col, lvlText] = String(k).split('|');
      const lvl = Number(lvlText);
      // The column name is one of three literals chosen above, never input.
      const COL = col === 'rarity2' ? 'rarity2' : col === 'rarity3' ? 'rarity3' : 'rarity';
      for (let i = 0; i < ids.length; i += 800) {
        const list = ids.slice(i, i + 800).map(x => Number(x))
          .filter(Number.isFinite).join(',');
        if (!list) continue;
        writes.push(db.prepare(
          `UPDATE plays SET ${COL}=? WHERE sport=? AND id IN (${list})`).bind(lvl, sport));
      }
    }
    for (let i = 0; i < writes.length; i += 10) {
      try { await db.batch(writes.slice(i, i + 10)); } catch (e) {}
    }
    // Which of the named top-end tags we still have no id for: until one
    // turns up in a listing, a play carrying it cannot be recognised.
    const haveKeys = new Set([...tagKeyById.values(), ...Object.values(PINS)]);
    const missingRuleTags = Object.keys(RULES).filter(k => !haveKeys.has(k));
    return json({ sport, season, scored: rows.length, tagsKnown: tagRar.size,
                  playsWithAnUnknownTag: unknown, families: fam, missingRuleTags });
  }

  // One row per player: how many card plays they have and how many are the
  // top tier. Everything else is in the table behind it.
  if (url.searchParams.get('plays') === 'board') {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);
    await playsReady(db);
    const q = String(url.searchParams.get('q') || '').slice(0, 60);
    // Odds off a handful of plays say nothing, so the board starts at ten.
    const minPlays = Math.max(0, Math.min(500,
      parseInt(url.searchParams.get('min') || '10', 10) || 0));
    try {
      const rowsQ = await db.prepare(
        `WITH credited AS (${CREDITED})
         SELECT pid AS playerId, MAX(pname) AS player,
                COUNT(*) AS plays,
                SUM(CASE WHEN rarity = 7 THEN 1 ELSE 0 END) AS iconic,
                SUM(CASE WHEN rarity = 6 THEN 1 ELSE 0 END) AS mystic,
                SUM(CASE WHEN rarity = 5 THEN 1 ELSE 0 END) AS legendary,
                SUM(CASE WHEN rarity = 4 THEN 1 ELSE 0 END) AS epic,
                COUNT(DISTINCT gameId) AS gamesSeen,
                ROUND(AVG(value), 2) AS avgRating, ROUND(MAX(value), 1) AS bestRating
           FROM credited
          WHERE pname IS NOT NULL AND (?3 = '' OR pname LIKE ?4)
          GROUP BY pid HAVING COUNT(*) >= ?5
          ORDER BY plays DESC, legendary DESC LIMIT 4000`)
        .bind(sport, Number(season), q, `%${q}%`, minPlays).all();
      const tot = await db.prepare(
        `SELECT COUNT(*) AS all_, SUM(CASE WHEN ${CARD_SQL} THEN 1 ELSE 0 END) AS cards,
                SUM(CASE WHEN rarity IS NULL THEN 1 ELSE 0 END) AS unscored, MAX(seenAt) AS seenAt
           FROM plays WHERE sport=? AND season=?`).bind(sport, Number(season)).first();
      /* How much of each player's season we hold. The player's own game log
         rows are NOT a safe denominator: the log has gaps, so a player can
         look complete only because the log never heard about the games we
         are missing. A team's games are the union over all its players, so
         they are far closer to the real schedule. */
      const rows = rowsQ.results || [];
      /* Coverage is about whether we have swept the games a player appeared
         in, not whether they happened to mint a card in them. A quiet game
         with no collectible play is still a collected game. */
      try {
        const g = await db.prepare(
          `SELECT playerId, MAX(CASE WHEN seasonType = 'allstar' THEN NULL ELSE team END) AS team,
                  COUNT(DISTINCT gameId) AS played,
                  COUNT(DISTINCT CASE WHEN gameId IN
                    (SELECT DISTINCT gameId FROM plays WHERE sport=?1 AND season=?2)
                    THEN gameId END) AS swept
             FROM gamelog
            WHERE sport=?1 AND season=?2 AND seasonType IN (${seasonTypeSql(sport)})
            GROUP BY playerId`).bind(sport, Number(season)).all();
        const own = new Map();
        for (const r of (g.results || [])) own.set(Number(r.playerId), r);
        for (const r of rows) {
          const o = own.get(Number(r.playerId));
          r.gamesPlayed = o ? Number(o.played) : null;
          r.gamesCollected = o ? Number(o.swept) : null;
          r.team = o ? o.team : null;
        }
      } catch (e) {}
      // Season-wide progress, so the page can say how far along the sweep is.
      /* Two separate gaps, reported separately because they have different
         causes: the game log may be behind the real schedule, and the play
         sweep may be behind the game log. */
      let progress = {};
      try {
        const p1 = await db.prepare(
          `SELECT COUNT(DISTINCT gameId) AS n, MAX(day) AS newest FROM gamelog
            WHERE sport=? AND season=? AND seasonType IN (${seasonTypeSql(sport)})`)
          .bind(sport, Number(season)).first();
        const p2 = await db.prepare(
          `SELECT COUNT(DISTINCT gameId) AS n FROM plays WHERE sport=? AND season=?`)
          .bind(sport, Number(season)).first();
        const p3 = await db.prepare(
          `SELECT MAX(n) AS mx, MIN(n) AS mn, COUNT(*) AS teams, SUM(n) AS total FROM (
             SELECT team, COUNT(DISTINCT gameId) AS n FROM gamelog
              WHERE sport=? AND season=? AND seasonType IN (${seasonTypeSql(sport)})
              GROUP BY team)`).bind(sport, Number(season)).first();
        const mx = Number((p3 || {}).mx) || 0, teams = Number((p3 || {}).teams) || 0;
        // Teams on a bye have played fewer, so the expected total is the sum
        // of what each team has actually played, halved - not max x teams,
        // which reads as a shortfall every bye week.
        const totalTeamGames = Number((p3 || {}).total) || 0;
        progress = {
          logGames: Number((p1 || {}).n) || 0,
          logNewestDay: (p1 || {}).newest || null,
          collectedGames: Number((p2 || {}).n) || 0,
          teams, teamGamesMax: mx, teamGamesMin: Number((p3 || {}).mn) || 0,
          // If the log were complete every team would show the same count, and
          // teams x games / 2 would equal the games held.
          expectedIfComplete: totalTeamGames ? Math.round(totalTeamGames / 2) : 0
        };
      } catch (e) {}
      return json({ sport, season, q, minPlays, rows, progress, totals: tot || {} });
    } catch (e) {
      return json({ error: 'could not read the play board', detail: String((e && e.message) || e) }, 503);
    }
  }

  // Game level reads. The team tab on a game page calls .../stats, and the
  // player endpoint spells its play feed /plays, so those are the two fixed
  // shapes here. gameId is digits, sport is validated above.
  /* A performance is the player's whole game line, a separate card type from
     the plays. The game feed carries an empty box-score array, but the player
     seasonfeed is what the game log already reads, so look there. */
  if (url.searchParams.get('perfProbe') != null) {
    const pid = String(url.searchParams.get('perfProbe') || '').replace(/[^0-9]/g, '');
    if (!pid) return json({ error: 'perfProbe needs a playerId' }, 400);
    try {
      const d = await rsGet(`https://web.realapp.com/players/${pid}/sport/${sport}`
        + `/seasonfeed?limit=5&season=${season}&view=recent&viewFrame=default`, auth);
      const bs = (d && d.playerBoxScores) || [];
      const first = bs[0] || null;
      const tagsOf = r => [].concat(r.tags || [], r.traitIds || [], r.traits || [],
                                    r.crowdTags || []);
      return json({
        playerId: pid, topKeys: Object.keys(d || {}),
        boxScores: bs.length,
        rowKeys: first ? Object.keys(first) : [],
        // performanceTags is the one that matters: `tags` is every play tag
        // from the game concatenated, not the performance card's own.
        sample: bs.slice(0, 4).map(r => ({
          gameId: r.gameId, day: r.day, value: r.value, seasonType: r.seasonType,
          performanceTags: r.performanceTags,
          performanceTagsManual: r.performanceTagsManual,
          playTagCount: (r.tags || []).length,
          topStats: r.topStats, label: r.label
        })),
        perfData: d && d.perfData ? (Array.isArray(d.perfData)
          ? { count: d.perfData.length, first: d.perfData[0] }
          : Object.keys(d.perfData)) : null
      });
    } catch (e) { return json({ error: String((e && e.message) || e).slice(0, 200) }, 502); }
  }

  if (url.searchParams.get('probeGame') != null) {
    const gid = String(url.searchParams.get('probeGame') || '').replace(/[^0-9]/g, '');
    if (!gid) return json({ error: 'bad gameId' }, 400);
    const lim = Math.max(1, Math.min(1000, parseInt(url.searchParams.get('limit') || '25', 10) || 25));
    // limit is ignored by this one, so the cursor has to be found by name.
    // Only the handful the rest of this API already uses are allowed through.
    const PG = ['start', 'offset', 'page', 'before', 'after', 'sequence', 'cursor'];
    const pgName = PG.includes(String(url.searchParams.get('pg') || '')) ? url.searchParams.get('pg') : null;
    const pgVal = String(url.searchParams.get('pgv') || '0').replace(/[^0-9]/g, '') || '0';
    const q = new URLSearchParams({ limit: String(lim) });
    if (pgName) q.set(pgName, pgVal);
    const SUBS_G = { stats: 'stats', plays: `plays?${q.toString()}`, plain: 'plays',
                     feed: 'feed?version=2&view=all&viewFrame=default' };
    const which = String(url.searchParams.get('sub') || 'plays').toLowerCase();
    const tail = SUBS_G[which];
    if (!tail) return json({ error: 'sub must be stats, plays or playstop' }, 400);
    try {
      const d = await rsGet(`https://web.realapp.com/games/${gid}/sport/${sport}/${tail}`, auth);
      // What the feed holds besides plays: the per-game performance entries,
      // which are their own card type with their own tags.
      if (url.searchParams.get('perf') === '1') {
        const bs = (d && d.matchPlayerBoxScores) || [];
        const first = bs[0] || null;
        const tagIds = [...new Set(bs.flatMap(r =>
          [].concat(r.tags || [], r.traitIds || [], r.crowdTags || [])
            .map(x => (x && x.id != null) ? Number(x.id) : Number(x))
            .filter(n => Number.isFinite(n))))];
        return json({
          gameId: gid, boxScores: bs.length,
          keys: first ? Object.keys(first) : [],
          distinctTagIds: tagIds.length, sampleTagIds: tagIds.slice(0, 40),
          sample: bs.slice(0, 3).map(r => ({
            playerId: r.playerId, player: playName(r.player) || r.playerName || null,
            value: r.value, performanceValue: r.performanceValue,
            rating: r.rating, label: r.label, metricLabel: r.metricLabel,
            cat: r.collectingCategoryId, tags: r.tags, traitIds: r.traitIds,
            crowdTags: r.crowdTags, seasonType: r.seasonType
          }))
        });
      }
      const rows = rowsOf(d);
      const arr = Array.isArray(d && d.plays) ? d.plays
                : Array.isArray(d && d.feed) ? d.feed
                : Array.isArray(d && d.items) ? d.items : rows;
      // Which plays mint a card is the question, so report how the category
      // field lines up with play type rather than a sample of rows.
      const withCat = arr.filter(r => r.collectingCategoryId != null);
      const byCat = {};
      for (const r of arr) {
        const k = r.collectingCategoryId == null ? 'none' : String(r.collectingCategoryId);
        (byCat[k] = byCat[k] || []).push(`${r.type}/${r.subType}`);
      }
      return json({ gameId: gid, sub: which, paged: pgName ? `${pgName}=${pgVal}` : 'none',
        firstId: arr[0] ? arr[0].id : null, lastId: arr.length ? arr[arr.length - 1].id : null,
        keys: Object.keys(d || {}), count: arr.length,
        firstRowKeys: arr[0] ? Object.keys(arr[0]) : [],
        withCategory: withCat.length,
        categories: Object.fromEntries(Object.entries(byCat).map(([k, v]) =>
          [k, { n: v.length, kinds: [...new Set(v)].slice(0, 8) }])),
        tagsSeen: [...new Set(arr.flatMap(r => Array.isArray(r.tags) ? r.tags : []))].length,
        sample: arr.slice(0, 4).map(r => ({ label: r.label, value: r.value,
          cat: r.collectingCategoryId, type: r.type, subType: r.subType, tags: r.tags })),
        // Who a play is filed under. Baseball files a strikeout from the
        // batter's side, so this is how to see which name sits in which slot
        // before deciding who the card belongs to.
        who: arr.filter(r => r.collectingCategoryId != null)
          .slice(0, 10).map(r => ({ type: r.type, subType: r.subType,
            cat: r.collectingCategoryId, value: r.value, label: r.label,
            tags: r.tags,
            primary: playName(r.primaryPlayer), primaryId: r.primaryPlayerId,
            secondary: playName(r.secondaryPlayer), secondaryId: r.secondaryPlayerId,
            tertiary: playName(r.tertiaryPlayer), tertiaryId: r.tertiaryPlayerId,
            quaternary: playName(r.quaternaryPlayer), quaternaryId: r.quaternaryPlayerId })) });
    } catch (e) {
      return json({ gameId: gid, sub: which, error: String((e && e.message) || e).slice(0, 160) }, 502);
    }
  }

  // The tag list. Rarity is not on a play - it comes from the tags on it, and
  // this is what the tag picker calls. Fixed shape: sport is validated, type
  // is a short word, and the play id is digits only.
  /* Is there such a thing as a player link? Walk whole payloads and report
     every key that sounds like one and every value that looks like a URL or a
     slug, so the answer is what the API actually carries rather than a guess
     at a URL shape. */
  if (url.searchParams.get('linkhunt') != null) {
    const pid = String(url.searchParams.get('playerId') || '').replace(/[^0-9]/g, '');
    const gid = String(url.searchParams.get('gameId') || '').replace(/[^0-9]/g, '');
    const LINKY = /(url|link|slug|share|deep|permalink|handle|username|web|uri|path|href)/i;
    const hits = {}, urls = new Set(), playerKeys = {};
    function walk(node, path, depth) {
      if (node == null || depth > 7) return;
      if (typeof node === 'string') {
        if (/^https?:\/\//i.test(node)) urls.add(node.slice(0, 160));
        return;
      }
      if (Array.isArray(node)) { node.slice(0, 4).forEach((x, i) => walk(x, `${path}[${i}]`, depth + 1)); return; }
      if (typeof node !== 'object') return;
      for (const k of Object.keys(node)) {
        const v = node[k];
        if (LINKY.test(k) && (typeof v === 'string' || typeof v === 'number')) {
          hits[`${path}.${k}`] = String(v).slice(0, 160);
        }
        walk(v, `${path}.${k}`, depth + 1);
      }
    }
    const out = { sport, asked: [] };
    const tries = [];
    if (pid) {
      tries.push(['player', `https://web.realapp.com/players/${pid}/sport/${sport}`]);
      tries.push(['seasonfeed', `https://web.realapp.com/players/${pid}/sport/${sport}`
        + `/seasonfeed?limit=5&season=${season}&view=recent&viewFrame=default`]);
      tries.push(['playercard', `https://web.realapp.com/players/${pid}/sport/${sport}/card`]);
    }
    if (gid) tries.push(['gamefeed',
      `https://web.realapp.com/games/${gid}/sport/${sport}/feed?version=2&view=all&viewFrame=default`]);
    for (const [name, u] of tries) {
      try {
        const d = await rsGet(u, auth);
        out.asked.push({ name, ok: true, keys: Object.keys(d || {}).slice(0, 30) });
        walk(d, name, 0);
        // The shape of one player object, whole, is the thing worth seeing.
        const pl = (d && (d.player || (Array.isArray(d.players) && d.players[0]))) || null;
        if (pl && !playerKeys[name]) playerKeys[name] = Object.keys(pl);
      } catch (e) {
        out.asked.push({ name, ok: false, why: String((e && e.message) || e).slice(0, 120) });
      }
    }
    // The shape of perfData, which is where the only paths turned up.
    if (url.searchParams.get('dump') === 'perf' && pid) {
      try {
        const d = await rsGet(`https://web.realapp.com/players/${pid}/sport/${sport}`
          + `/seasonfeed?limit=8&season=${season}&view=recent&viewFrame=default`, auth);
        out.perfData = JSON.parse(JSON.stringify(d && d.perfData || null)).slice ? null : (d && d.perfData);
        out.perfDataRaw = JSON.stringify(d && d.perfData || null).slice(0, 4000);
        const bs = (d && d.playerBoxScores) || [];
        out.boxScoreKeys = bs[0] ? Object.keys(bs[0]) : [];
        out.boxScoreSample = bs.slice(0, 3).map(r => ({
          id: r.id, gameId: r.gameId, day: r.day, value: r.value,
          path: r.path, url: r.url, slug: r.slug, shareUrl: r.shareUrl }));
      } catch (e) { out.perfErr = String((e && e.message) || e).slice(0, 160); }
    }
    out.linkishKeys = hits;
    out.playerObjectKeys = playerKeys;
    out.urlsSeen = [...urls].slice(0, 40);
    return json(out);
  }

  if (url.searchParams.get('probeTags') != null) {
    const type = String(url.searchParams.get('type') || 'tags').toLowerCase();
    if (!/^[a-z]{1,16}$/.test(type)) return json({ error: 'bad type' }, 400);
    const playId = String(url.searchParams.get('playId') || '').replace(/[^0-9]/g, '');
    const q = new URLSearchParams({ type });
    if (playId) q.set('playId', playId);
    const term = String(url.searchParams.get('q') || '');
    if (term && /^[a-zA-Z0-9 ]{1,24}$/.test(term)) q.set('search', term);
    try {
      const d = await rsGet(`https://web.realapp.com/tagsearch/${sport}?${q.toString()}`, auth);
      // The reply keys this under tags / categorizedTags rather than the rows
      // shape the rest of the API uses, so take it as it comes.
      const tags = Array.isArray(d && d.tags) ? d.tags : rowsOf(d);
      return json({ type, keys: Object.keys(d || {}), count: tags.length,
                    firstRowKeys: tags[0] ? Object.keys(tags[0]) : [],
                    categories: Array.isArray(d && d.categorizedTags)
                      ? d.categorizedTags.map(c => ({ keys: Object.keys(c || {}),
                          label: c.label || c.name || null,
                          n: Array.isArray(c.tags) ? c.tags.length : null })) : null,
                    tags: tags.slice(0, 150) });
    } catch (e) {
      return json({ error: 'tagsearch failed', detail: String((e && e.message) || e) }, 502);
    }
  }

  // Probes for the two other RS screens, so their payloads can be read before
  // anything is built on them. Both are fixed shapes, not a free-form proxy.
  const probePlayer = url.searchParams.get('probePlayer');
  if (probePlayer && /^\d+$/.test(probePlayer) && !url.searchParams.get('probeSub') && !url.searchParams.get('gamelog')) {
    try {
      // With a season, to find out whether the pass count can be asked for per
      // season rather than only for the current card.
      const d = await rsGet(
        `https://web.realapp.com/players/${probePlayer}/sport/${sport}?season=${season}`, auth);
      const shape = (o, depth = 0) => {
        if (Array.isArray(o)) return [`array(${o.length})`, o.length && depth < 2 ? shape(o[0], depth + 1) : null];
        if (o && typeof o === 'object') {
          const out = {};
          for (const [k, v] of Object.entries(o)) {
            out[k] = (v && typeof v === 'object')
              ? (depth < 2 ? shape(v, depth + 1) : Array.isArray(v) ? `array(${v.length})` : 'object')
              : v;
          }
          return out;
        }
        return o;
      };
      return json({ keys: Object.keys(d || {}), shape: shape(d) });
    } catch (e) { return json({ error: String((e && e.message) || e) }, 502); }
  }

  // Probe a fixed sub-screen of a player page (the feed / stats / owners
  // panels). The suffix is whitelisted, so this stays a set of named screens
  // rather than an open path.
  const SUBS = {
    seasonfeed: 'seasonfeed?limit=10&season=SEASON&view=recent&viewFrame=default',
    stats:      'stats?season=SEASON',
    seasonstats:'seasonstats?season=SEASON',
    owners:     'owners?season=SEASON',
    holders:    'holders?season=SEASON',
    // The play by play, found by watching the Plays tab on a player profile
    // call it. Every play carries its own rating, and its rarity comes from
    // the tags on it rather than from the rating. limit and viewFrame are
    // settable so the ceiling on "top" can be measured.
    playstop:   'plays/top?limit=LIMIT&viewFrame=FRAME'
  };
  const probeSub = url.searchParams.get('probeSub');
  if (probeSub && probePlayer && /^\d+$/.test(probePlayer)) {
    const suffix = SUBS[probeSub.toLowerCase()];
    if (!suffix) return json({ error: 'sub not allowed', allowed: Object.keys(SUBS) }, 400);
    const lim = Math.max(1, Math.min(2000, parseInt(url.searchParams.get('probeLimit') || '10', 10) || 10));
    const frame = /^[a-z]{1,12}$/.test(String(url.searchParams.get('probeFrame') || 'season').toLowerCase())
      ? String(url.searchParams.get('probeFrame') || 'season').toLowerCase() : 'season';
    const u = `https://web.realapp.com/players/${probePlayer}/sport/${sport}/`
      + suffix.replace('SEASON', season).replace('LIMIT', String(lim)).replace('FRAME', frame);
    try {
      const d = await rsGet(u, auth);
      return json({ sub: probeSub, raw: d });
    } catch (e) { return json({ sub: probeSub, error: String((e && e.message) || e) }, 502); }
  }

  // Try a fixed list of candidate URL shapes and report which ones answer.
  // Used once, to find the screens behind "games played" and the owners count.
  if (url.searchParams.get('probeMany')) {
    const which = url.searchParams.get('probeMany').toLowerCase();
    const pid = /^\d+$/.test(probePlayer || '') ? probePlayer : '5041935';
    const B = 'https://web.realapp.com';
    const LISTS = {
      leaders: [
        `${B}/playerstatleaders/${sport}/season/${season}?mode=totals&statType=50&before=0`,
        `${B}/playerstatleaders/${sport}/season/${season}/stat/50?mode=totals&before=0`,
        `${B}/playerstatleaders/${sport}/season/${season}/statType/50?mode=totals&before=0`,
        `${B}/playerstatleaders/${sport}/seasons/${season}?mode=totals&statType=50`,
        `${B}/playerstatleaders/${sport}?season=${season}&statType=50&mode=totals&before=0`,
        `${B}/playerstatleaders/${sport}/${season}/50?mode=totals&before=0`
      ],
      owners: [
        `${B}/players/${pid}/sport/${sport}/owners?season=${season}`,
        `${B}/players/${pid}/sport/${sport}/holders?season=${season}`,
        `${B}/players/${pid}/sport/${sport}/collectors?season=${season}`,
        `${B}/players/${pid}/sport/${sport}/passholders?season=${season}`,
        `${B}/userpassshop/${sport}/season/${season}/entity/player/${pid}`,
        `${B}/userpassshop/${sport}/season/${season}/entity/player/${pid}/owners`,
        `${B}/collection/${sport}/season/${season}/entity/player/${pid}/owners`
      ]
    };
    const list = LISTS[which];
    if (!list) return json({ error: 'probeMany must be leaders or owners' }, 400);
    const out = [];
    for (const u of list) {
      const tail = u.replace(B, '');
      try {
        const d = await rsGet(u, auth);
        const rows = rowsOf(d);
        out.push({ path: tail, ok: true, keys: Object.keys(d || {}).slice(0, 25),
                   rowCount: rows.length, firstRowKeys: rows[0] ? Object.keys(rows[0]).slice(0, 30) : [],
                   sample: JSON.stringify(d).slice(0, 600) });
      } catch (e) {
        out.push({ path: tail, ok: false, why: String((e && e.message) || e).slice(0, 160) });
      }
      await sleep(250);
    }
    return json({ probeMany: which, results: out });
  }

  if (url.searchParams.get('probeLeaders')) {
    const mode = (url.searchParams.get('mode') || 'averages').replace(/[^a-z]/g, '');
    try {
      const d = await rsGet(`https://web.realapp.com/playerstatleaders/${sport}/seasons?mode=${mode}`, auth);
      const firstArray = o => {
        if (Array.isArray(o)) return o;
        if (o && typeof o === 'object') for (const v of Object.values(o)) { const r = firstArray(v); if (r) return r; }
        return null;
      };
      const rows = firstArray(d) || [];
      return json({ topLevelKeys: Object.keys(d || {}), rowCount: rows.length,
                    firstRowKeys: rows[0] ? Object.keys(rows[0]) : [], firstRow: rows[0] || null });
    } catch (e) { return json({ error: String((e && e.message) || e) }, 502); }
  }

  // Probe: hand back the first page untouched, plus the keys on one row, so
  // the payload can be inspected before anything is built on top of it.
  if (url.searchParams.get('probe')) {
    try {
      const data = await rsGet(page(0), auth);
      const rows = rowsOf(data);
      return json({
        topLevelKeys: Object.keys(data || {}),
        rowCount: rows.length,
        firstRowKeys: rows[0] ? Object.keys(rows[0]) : [],
        firstRow: rows[0] || null,
        secondRow: rows[1] || null
      });
    } catch (e) {
      return json({ error: String((e && e.message) || e) }, 502);
    }
  }

  // Games played is only on a player's own season screen, one player at a
  // time, and RS has no bulk version of it. A Worker can only make so many
  // outbound calls in one request, so the figures are collected a slice at a
  // time into KV and the CSV reads them from there. Re-opening the collector
  // picks up where it left off; it is finished when it says every player has
  // a figure.
  //
  //   ?games=1            -> collect the next slice (default 800 players)
  //   ?games=1&rebuild=1  -> rebuild the player list first
  //   ?games=status       -> how far along it is, without fetching anything
  const GAMES_KEY = `games_${sport}_${season}`;
  const readGames = async () => {
    try {
      const raw = await env.RATEBOARD_KV.get(GAMES_KEY);
      const o = raw ? JSON.parse(raw) : null;
      return (o && typeof o === 'object')
        ? { ids: o.ids || [], games: o.games || {}, updated: o.updated || 0, building: o.building || null }
        : { ids: [], games: {}, updated: 0, building: null };
    } catch (e) { return { ids: [], games: {}, updated: 0, building: null }; }
  };

  if (url.searchParams.get('scan') === 'sports') {
    const CANDIDATES = ['ncaam', 'ncaaf', 'nfl', 'nba', 'mlb', 'nhl', 'soccer', 'wnba', 'ufc',
                        'golf', 'pga', 'pgatour', 'tennis', 'mma'];
    const YEARS = [2026, 2025];
    const out = [];
    for (const sp of CANDIDATES) {
      const entry = { sport: sp, seasons: {} };
      for (const y of YEARS) {
        try {
          const d = await rsGet(
            `https://web.realapp.com/userpassshop/${sp}/season/${y}/entity/player/section/earningstotal?before=0`, auth);
          const rows = rowsOf(d);
          entry.seasons[y] = { ok: true, rows: rows.length,
                               top: rows[0] ? `${rows[0].label} (${rows[0].value})` : null };
        } catch (e) {
          entry.seasons[y] = { ok: false, why: String((e && e.message) || e).slice(0, 90) };
        }
        await sleep(200);
      }
      try {
        const sd = await rsGet(`https://web.realapp.com/playerstatleaders/${sp}/seasons?mode=averages`, auth);
        entry.seasonsPayload = JSON.stringify(sd).slice(0, 700);
      } catch (e) { entry.seasonsPayload = 'n/a'; }
      await sleep(200);
      out.push(entry);
    }
    return json({ scanned: out.length, results: out });
  }

  // What a card actually earned for one game. "userpass" in the path is a
  // warning that this may be scoped to the signed-in account's own card rather
  // than to the player, which is the first thing to check here.
  if (url.searchParams.get('probeEarnings')) {
    const box = String(url.searchParams.get('probeEarnings')).replace(/[^0-9]/g, '');
    const pid = /^\d+$/.test(probePlayer || '') ? probePlayer : '5041935';
    const u = `https://web.realapp.com/userpassearnings/${sport}/season/${season}/entity/player/${pid}`
            + (box ? `?playerBoxScoreId=${box}` : '');
    try {
      return json({ playerId: pid, playerBoxScoreId: box, raw: await rsGet(u, auth) });
    } catch (e) { return json({ error: String((e && e.message) || e) }, 502); }
  }

  // One call that answers "what needs doing next?" across the whole queue.
  //
  // Without this the driver has to ask every season about every phase on every
  // firing, which at forty-odd seasons is hundreds of requests a minute for
  // nothing. Here the checks are internal reads, and a season with nothing left
  // today is remembered in a single marker so it is skipped until tomorrow.
  // A short pause on all collecting, to take load off the database while
  // it's overloaded. The cron keeps firing; it is simply told to rest.
  if (url.searchParams.get('queue') === 'next' && Date.now() < COLLECT_PAUSE_UNTIL) {
    return json({ phase: null, resting: true, minutesLeft: Math.ceil((COLLECT_PAUSE_UNTIL - Date.now()) / 60000), after: 'database pause' });
  }
  if (['next', 'resume', 'stuck', 'rescan'].includes(url.searchParams.get('queue'))) {
    const db = env.RATEBOARD_DB;
    // Plays ride the same tick as the game log, on their own clock so the two
    // never ask Real for things at the same moment.
    if (url.searchParams.get('queue') === 'next' && db) {
      // A few marketplace pages first, inside a fixed time budget, so the
      // rest of the tick carries on as it always has.
      /* The bulk marketplace pull is off. Real throttled it after about fifteen
         pages even one at a time, on the same key every other collector uses,
         and listings only last a day, so a full copy could never keep up.
         Flip MARKET_ON to run it again. */
      // The marketplace pull now runs alongside each collector call instead,
      // in onRequestGet, on its own account.
      const PK = 'plays_tick_v1';
      let st = {};
      try { st = JSON.parse((await env.RATEBOARD_KV.get(PK)) || '{}') || {}; } catch (e) {}
      const n = Number(st.n || 0) + 1;
      st.n = n;
      try { await env.RATEBOARD_KV.put(PK, JSON.stringify(st)); } catch (e) {}
      /* One job per tick, never two calls to Real at once. Scoring has to
         keep pace with collection now that whole back seasons are coming in,
         so it runs every fifth tick rather than twice an hour. */
      /* Collecting used to take every other tick and idle on the rest. The
         idle half is now spent collecting too, which is most of the speed-up;
         scoring and the tag sweep keep the ticks they had. */
      /* Rating a season now takes seconds rather than hours, so it is back to
         an occasional tick and collecting gets nearly all of them. */
      /* Scoring was one tick in ten and, worse, picked its season from the
         whole queue on a stride that only ever landed on even positions, so
         half the queue - NBA 2026 among them - could never be scored by this
         step at all and only ever got the rating that collection does inline.
         It now takes one tick in three and works the same season the games
         step is on, so a season is rated as it fills instead of long after. */
      const step = n % 30 === 0 ? 'tags' : n % 3 === 2 ? 'score' : 'games';
      if (step) {
        /* Strict order. Every queue line carries a pri; the lowest pri with
           anything left takes the tick, so the backlog is worked in the order
           it is written rather than all at once. A rolling season that has
           already lapped still gets every twelfth game tick, which is enough
           to pick up a weekend's new games without stalling the backfill. */
        const fresh = [], done = [];
        for (const x of PLAYS_SPORTS) {
          let lapped = null;
          try { lapped = await env.RATEBOARD_KV.get(sweptKey(x.sport, x.season)); } catch (e) {}
          (lapped ? done : fresh).push(x);
        }
        /* Pack data follows the game-data sweeps (Dennis, 2026-11-02): a
           current season's plays are reopened two hours after its sweep (see
           PLAYS_AFTER_SWEEP_MS) and otherwise left alone; finished seasons
           are never touched again. So no periodic re-reads here. */
        const rolling = [];
        let pool = [];
        if (fresh.length && !(n % REFRESH_EVERY === 0 && rolling.length)) {
          const top = Math.min(...fresh.map(x => Number(x.pri) || 99));
          pool = fresh.filter(x => (Number(x.pri) || 99) === top);
        } else if (rolling.length) {
          pool = rolling;
        }
        /* Performances are off. They used to take the spare ticks once every
           season had been swept, but the play sweep is the thing that matters
           now and nothing should be competing with it. Turn PERF_ON back on
           to have them pick up the slack again; what is already collected is
           untouched either way. */
        const perfJob = PERF_ON && !fresh.length && !(n % REFRESH_EVERY === 0 && rolling.length)
          ? await (async () => {
              for (const x of PERF_QUEUE) {
                let fin = null;
                try { fin = await env.RATEBOARD_KV.get(perfDoneKey(x.sport, x.season)); } catch (e) {}
                if (!fin) return x;
              }
              return null;
            })()
          : null;
        /* With every play season swept, the collecting ticks would otherwise
           all go to re-reading the rolling seasons, which only need a look
           now and then. They go to the historical crawl instead, newest
           season first, and the rolling ones keep their every-thirtieth
           tick. */
        const spare = BACKFILL_ON && !perfJob && !fresh.length
          && !(n % REFRESH_EVERY === 0 && rolling.length);
        /* The box-score re-read comes first: it is filling in a column that
           every sport's game view depends on, and it is hours rather than
           days. The historical crawl waits for it. */
        const restatJob = spare
          ? await (async () => {
              for (const x of RESTAT_QUEUE) {
                let fin = null;
                try { fin = await env.RATEBOARD_KV.get(restatDoneKey(x.sport, x.season)); } catch (e) {}
                if (!fin) return x;
              }
              return null;
            })()
          : null;
        const histJob = spare && !restatJob
          ? await (async () => {
              for (const x of HIST_QUEUE) {
                let fin = null;
                try { fin = await env.RATEBOARD_KV.get(histDoneKey(x.sport, x.season)); } catch (e) {}
                if (!fin) return x;
              }
              return null;
            })()
          : null;
        if (perfJob || restatJob || histJob) pool = [];
        if (perfJob && step === 'games') {
          const u = new URL(url);
          u.search = `?perf=collect&sport=${perfJob.sport}&season=${perfJob.season}`;
          try { await handleGet({ request: new Request(u.toString(), request), env }); } catch (e) {}
        } else if (restatJob && step === 'games') {
          const u = new URL(url);
          u.search = `?restat=collect&sport=${restatJob.sport}&season=${restatJob.season}`;
          try { await handleGet({ request: new Request(u.toString(), request), env }); } catch (e) {}
        } else if (histJob && step === 'games') {
          const u = new URL(url);
          u.search = `?hist=collect&sport=${histJob.sport}&season=${histJob.season}`;
          try { await handleGet({ request: new Request(u.toString(), request), env }); } catch (e) {}
        } else if (pool.length || step !== 'games') {
          const base = pool.length ? pool : PLAYS_SPORTS;
          /* Scoring now splits its ticks: every other one rates the season
             the games step is filling, so a season is rated as it arrives,
             and the ones in between walk the whole queue a single step at a
             time. The old stride of two over a 24-line queue could only ever
             land on even positions, which is why half the queue - NBA 2026
             among them - was never rated by this step at all. */
          const scoreTick = Math.floor((n - 2) / 3);
          const sp = step === 'tags'
            ? PLAYS_SPORTS[Math.floor(n / 30) % PLAYS_SPORTS.length]
            : step === 'score'
              ? (pool.length && scoreTick % 2 === 0
                  ? pool[n % pool.length]
                  : PLAYS_SPORTS[((scoreTick % PLAYS_SPORTS.length) + PLAYS_SPORTS.length)
                                 % PLAYS_SPORTS.length])
              : base[n % base.length];
          const u = new URL(url);
          // The tag sweep rotates through the rarity tiers: the top-end tags
          // sit only on top-end cards, which are seldom listed, so a plain
          // sweep would almost never see one.
          const tiers = ['all', '7', '6', '5', '4'];
          const tier = tiers[Math.floor(n / 30) % tiers.length];
          u.search = step === 'games'
            ? `?plays=collect&from=games&sport=${sp.sport}&season=${sp.season}`
            : `?plays=${step}&sport=${sp.sport}&season=${sp.season}`
              + (step === 'tags' ? `&rarity=${tier}` : '');
          try { await handleGet({ request: new Request(u.toString(), request), env }); } catch (e) {}
        }
      }
    }
    const CLEAR_KEY = 'queue_clear_v1';
    const today = new Date().toISOString().slice(0, 10);

    // Cancels the current rest. For when a hold was set by something that was
    // not really a season's worth of collecting - the clock then says the
    // account has been working hard when it has been idle. Clearing lastJob
    // too, so the next job doesn't immediately start another rest for being a
    // different sport from whatever set this one.
    if (url.searchParams.get('queue') === 'rescan') {
      let seen = {};
      try { seen = JSON.parse((await env.RATEBOARD_KV.get(RESCAN_KEY)) || '{}') || {}; } catch (e) {}
      const names = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
      const at = easternNow();
      return json({
        easternNow: `${names[at.day]} ${String(at.hour).padStart(2, '0')}:00`,
        sweepHourEastern: SWEEP_HOUR_ET,
        schedule: SWEEPS.map(x => ({ sport: x.sport, season: x.season,
          days: x.days.length === 7 ? 'every day' : x.days.map(d => names[d]).join(', '),
          from: x.from || null, lastRun: seen[`${x.sport}:${x.season}`] || null })),
        oneOff: ONE_OFF_RESCANS.map(j => ({ id: j.id, at: new Date(j.at).toISOString() }))
      });
    }

    if (url.searchParams.get('queue') === 'stuck') {
      let st = {};
      try { st = JSON.parse((await env.RATEBOARD_KV.get('queue_stuck_v1')) || '{}') || {}; } catch (e) {}
      const skip = st.skip || {};
      if (url.searchParams.get('clear') === '1') {
        await env.RATEBOARD_KV.put('queue_stuck_v1', JSON.stringify({ skip: {} }));
        return json({ cleared: Object.keys(skip) });
      }
      return json({ setAsideToday: Object.entries(skip).filter(([, d]) => d === today).map(([k]) => k),
                    watching: st.tag || null, passes: st.n || 0 });
    }

    if (url.searchParams.get('queue') === 'resume') {
      let was = {};
      try { was = JSON.parse((await env.RATEBOARD_KV.get('queue_pace_v1')) || '{}') || {}; } catch (e) {}
      await env.RATEBOARD_KV.put('queue_pace_v1', JSON.stringify({ lastJob: '', holdUntil: 0 }));
      return json({ resumed: true,
                    wasRestingUntil: was.holdUntil ? new Date(was.holdUntil).toISOString() : null,
                    wasAfter: was.reason || null });
    }
    // A finished top-up is rechecked weekly rather than never, so players who
    // join a season later still pick up a count. With nothing missing the
    // recheck is one database query and no requests to Real at all.
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);

    const jobs = [];
    for (const bit of (url.searchParams.get('jobs') || '').split(',').slice(0, 120)) {
      const [sp, se] = String(bit).split(':');
      if (SPORTS.has(String(sp).toLowerCase()) && /^\d{4}$/.test(se)) {
        jobs.push([String(sp).toLowerCase(), Number(se)]);
      }
    }
    /* Seasons the cron Worker's own list doesn't have yet, collected first.
       The Worker isn't redeployed for a new season; it's added here. */
    /* And moved to the front when the Worker's list has them: they used to
       stay wherever the Worker put them (behind FC and the rest), so the
       order here never took effect. */
    for (const [sp, se] of EXTRA_JOBS.slice().reverse()) {
      const at = jobs.findIndex(([a, b]) => a === sp && b === se);
      if (at >= 0) jobs.splice(at, 1);
      jobs.unshift([sp, se]);
    }
    if (!jobs.length) return json({ phase: null, why: 'no jobs given' });

    let clear = {};
    try { clear = JSON.parse((await env.RATEBOARD_KV.get(CLEAR_KEY)) || '{}') || {}; } catch (e) {}

    const kv = async k => { try { return JSON.parse((await env.RATEBOARD_KV.get(k)) || 'null'); } catch (e) { return null; } };
    let changed = false;

    // Pacing. Collecting flat out for two days straight is the kind of pattern
    // that gets an account looked at, so the queue rests between seasons and
    // longer between sports. The rests are randomised rather than exact,
    // because a gap of precisely 45 minutes every time is itself a signature.
    const PACE_KEY = 'queue_pace_v1';
    const rest = (base, jitter) => base - jitter / 2 + Math.floor(Math.random() * jitter);
    const SEASON_REST = () => rest(45 * 60 * 1000, 20 * 60 * 1000);   // about 35-55 min
    const SPORT_REST  = () => rest(2 * 60 * 60 * 1000, 40 * 60 * 1000); // about 1h40-2h20
    let pace = {};
    try { pace = JSON.parse((await env.RATEBOARD_KV.get(PACE_KEY)) || '{}') || {}; } catch (e) {}

    // A phase that keeps being handed out while its own progress number stays
    // put is not working, and asking for it again every minute wedges the whole
    // queue behind it. After a few fruitless passes the phase is set aside for
    // the day and the queue moves on to work it can actually do.
    const STUCK_KEY = 'queue_stuck_v1';
    const STUCK_PASSES = 6;
    let stuck = {};
    try { stuck = JSON.parse((await env.RATEBOARD_KV.get(STUCK_KEY)) || '{}') || {}; } catch (e) {}

    // Once a week, on that sport's day, the running season goes back in the
    // queue. This only forgets what has been walked, so the next pass tops the
    // season up with whatever Real has added since.
    const rescanned = await weeklyRescan(env);
    // A one-off may have just cleared the set-aside list: read it again so this tick doesn't write the old one back.
    try { stuck = JSON.parse((await env.RATEBOARD_KV.get(STUCK_KEY)) || '{}') || {}; } catch (e) {}
    if (!stuck.skip || typeof stuck.skip !== 'object') stuck.skip = {};

    /* 2026-11-28: Real's "high volume" morning made every game-log phase look stuck, and they sat out the whole day
       (projections stopped counting new games). A game log is now only set aside for 2 hours, and today's are let back. */
    if (!(await env.RATEBOARD_KV.get('unstick_gamelog_1128'))) {
      for (const k of Object.keys(stuck.skip)) if (/:gamelog$/.test(k)) delete stuck.skip[k];
      try { await env.RATEBOARD_KV.put(STUCK_KEY, JSON.stringify(stuck)); await env.RATEBOARD_KV.put('unstick_gamelog_1128', '1', { expirationTtl: 7 * 86400 }); } catch (e) {}
    }
    // One-off (2026-12-18): today's whole-day rax / blank-fill / owner set-asides let back now.
    if (!(await env.RATEBOARD_KV.get('unstick_rax_1218'))) {
      for (const k of Object.keys(stuck.skip)) if (/:(rax|zerofill|owners)$/.test(k) && stuck.skip[k] === today) delete stuck.skip[k];
      try { await env.RATEBOARD_KV.put(STUCK_KEY, JSON.stringify(stuck)); await env.RATEBOARD_KV.put('unstick_rax_1218', '1', { expirationTtl: 7 * 86400 }); } catch (e) {}
    }
    const setAside = (sp, se, phase) => { const v = stuck.skip[`${sp}:${se}:${phase}`]; if (v === today) return true;
      if (typeof v === 'string' && v.startsWith(today + '|')) return Date.now() - Number(v.split('|')[1]) < 2 * 3600000; return false; };

    // Records this hand-out and says whether the phase has stopped moving.
    const wedged = async (sp, se, phase, progress) => {
      const tag = `${sp}:${se}:${phase}`;
      if (stuck.tag === tag && stuck.progress === progress) stuck.n = (stuck.n || 0) + 1;
      else { stuck.tag = tag; stuck.progress = progress; stuck.n = 1; }
      let out = false;
      if (stuck.n > STUCK_PASSES) {
        /* 2026-12-18: rax, blank-fill and owner counts too sit out 2 hours, not the rest of the UTC day - a night of
           Real's "high volume" errors set NBA, NHL and FC rax aside at 9pm Alaska and the Dec 17 games waited till 3pm. */
        stuck.skip[tag] = ['gamelog', 'rax', 'zerofill', 'owners'].includes(phase) ? `${today}|${Date.now()}` : today;
        stuck.tag = ''; stuck.n = 0; stuck.progress = null;
        out = true;
      }
      try { await env.RATEBOARD_KV.put(STUCK_KEY, JSON.stringify(stuck)); } catch (e) {}
      return out;
    };
    const now = Date.now();
    // The bot account's lane (2026-12-02) works while the main account rests on a Real 429, so it ignores that rest.
    const BOTL = url.searchParams.get('lane') === 'bot';
    const holding = pace.holdUntil && pace.holdUntil > now && !BOTL;

    // While resting, the heavy collection waits, but a season that is already
    // finished still takes its daily owner snapshot - that is one leaderboard
    // walk, not a crawl, and skipping it would leave gaps in the history.
    if (holding) {
      for (const [sp, se] of jobs) {
        const key = `${sp}:${se}`;
        if (!clear[key] || clear[key] === today) continue;
        const own = await kv(`owners_${sp}_${se}`);
        if (!own || own.day !== today || !own.done) {
          return json({ sport: sp, season: se, phase: 'owners' });
        }
        // A rest is dead time for collection, so the per-player backfill uses
        // it - at the slower chunk the helper picks while a hold is on. The
        // season is not marked finished for the day while that is outstanding.
        const top = await kv(`ownertop_${sp}_${se}`);
        if (!top || !top.doneDay || top.doneDay < weekAgo) {
          if (changed) { try { await env.RATEBOARD_KV.put(CLEAR_KEY, JSON.stringify(clear)); } catch (e) {} }
          return json({ sport: sp, season: se, phase: 'owners' });
        }
        clear[key] = today;
        changed = true;
      }
      if (changed) { try { await env.RATEBOARD_KV.put(CLEAR_KEY, JSON.stringify(clear)); } catch (e) {} }
      return json({ phase: null, resting: true, until: new Date(pace.holdUntil).toISOString(),
                    minutesLeft: Math.ceil((pace.holdUntil - now) / 60000), after: pace.reason || null });
    }

    // Hands back the work, unless this is a different season from the one last
    // worked on - in which case that one just finished, and a rest starts.
    const heavy = async (sp, se, phase) => {
      if (BOTL) return json({ sport: sp, season: se, phase });   // no rests or pacing writes for the bot lane
      const key = `${sp}:${se}`;
      /* Sports being rescanned flat out, with no rest going into, between or
         out of their seasons. Empty this set again once the rescan is done. */
      const NO_REST = new Set(['nhl', 'nfl', 'ncaaf', 'ncaam', 'nba']);   // the seasons Boosts and the board need fresh: no 2-hour rests around them
      const prevSp = String(pace.lastJob || '').split(':')[0];
      if (pace.lastJob && pace.lastJob !== key && (NO_REST.has(sp) || NO_REST.has(prevSp))) {
        try { await env.RATEBOARD_KV.put(PACE_KEY, JSON.stringify({ lastJob: key, holdUntil: 0 })); } catch (e) {}
        return json({ sport: sp, season: se, phase });
      }
      if (pace.lastJob && pace.lastJob !== key) {
        const prevSport = String(pace.lastJob).split(':')[0];
        const movedOn = prevSport !== sp;
        const wait = movedOn ? SPORT_REST() : SEASON_REST();
        const next = { lastJob: key, holdUntil: Date.now() + wait,
                       reason: movedOn ? `finished ${prevSport}` : `finished ${pace.lastJob}` };
        try { await env.RATEBOARD_KV.put(PACE_KEY, JSON.stringify(next)); } catch (e) {}
        return json({ phase: null, resting: true, until: new Date(next.holdUntil).toISOString(),
                      minutesLeft: Math.ceil(wait / 60000), after: next.reason });
      }
      if (!pace.lastJob) {
        try { await env.RATEBOARD_KV.put(PACE_KEY, JSON.stringify({ lastJob: key, holdUntil: 0 })); } catch (e) {}
      }
      return json({ sport: sp, season: se, phase });
    };

    let ownersJob = null, topJob = null, golfJob = null;
    for (const [sp, se] of jobs) {
      const key = `${sp}:${se}`;
      if (clear[key] === today) continue;

      // Each phase reports a number that must move for it to count as working.
      const pick = async (phase, progress) => {
        if (setAside(sp, se, phase)) return null;
        if (await wedged(sp, se, phase, progress)) return null;
        return await heavy(sp, se, phase);
      };

      const games = await kv(`games_${sp}_${se}`);
      const ids = (games && games.ids) || [];
      if (!ids.length) {
        // Progress is the players paged in so far: a list takes many passes, and a fixed 0 got it set aside for the day.
        const r = await pick('list', (games && games.building && games.building.ids && games.building.ids.length) || 0);
        if (r) return r;
        continue;                       // without a player list nothing else can run
      }

      let served = null;

      const glDone = (await kv(`gamelog_done_${sp}_${se}`)) || {};
      const doneMap = glDone.done || {};
      const doneN = ids.filter(id => doneMap[id]).length;
      if (doneN < ids.length) served = await pick('gamelog', doneN);

      const rxDone = (await kv(`gamelog_rax_${sp}_${se}`)) || {};
      const raxMap = rxDone.done || {};
      const raxN = ids.filter(id => raxMap[id]).length;
      if (!served && raxN < ids.length) served = await pick('rax', raxN);

      try {
        if (!served) {
          const blanks = await db.prepare(
            `SELECT COUNT(*) AS n FROM gamelog WHERE sport = ? AND season = ? AND rax IS NULL`)
            .bind(sp, se).first();
          if (blanks && blanks.n > 0) served = await pick('zerofill', blanks.n);
        }
        if (!served) {
          const noConf = await db.prepare(
            `SELECT COUNT(*) AS n FROM (SELECT DISTINCT team FROM gamelog
               WHERE sport = ? AND season = ? AND team IS NOT NULL AND conference IS NULL)`)
            .bind(sp, se).first();
          if (noConf && noConf.n > 0) served = await pick('conf', noConf.n);
        }
      } catch (e) {}
      if (served) return served;

      // Owner work is remembered rather than done here: a season still waiting
      // to be collected at all matters more than topping up one that is
      // finished, so the loop runs to the end first and these only happen if
      // nothing is left to collect.
      /* Owner counts: daily for seasons still being played, weekly for
         finished ones - their counts barely move, and a daily row for every
         player of every old season was a steady stream of writes. */
      const own = await kv(`owners_${sp}_${se}`);
      const ownFresh = own && own.done && (own.day === today
        || (!GL_LIVE.has(`${sp}:${se}`) && String(own.day || '') >= weekAgo));
      if (!ownFresh) {
        if (!ownersJob && !setAside(sp, se, 'owners')) ownersJob = [sp, se, (own && own.seen) || 0];
        continue;
      }

      const top = await kv(`ownertop_${sp}_${se}`);
      if (!top || !top.doneDay || top.doneDay < weekAgo) {
        if (!topJob && !setAside(sp, se, 'owners')) topJob = [sp, se, (top && top.filled) || 0];
        continue;
      }

      if (sp === 'golf') {
        const gm = await kv(`golfmeta_${sp}_${se}`);
        if (!gm || !gm.doneDay) {
          if (!golfJob && !setAside(sp, se, 'owners')) golfJob = [sp, se, (gm && gm.at) || 0];
          continue;
        }
      }

      clear[key] = today;
      changed = true;
    }

    if (changed) { try { await env.RATEBOARD_KV.put(CLEAR_KEY, JSON.stringify(clear)); } catch (e) {} }
    for (const job of [ownersJob, topJob, golfJob]) {
      if (!job) continue;
      const [sp, se, progress] = job;
      if (await wedged(sp, se, 'owners', progress)) continue;
      return json({ sport: sp, season: se, phase: 'owners' });
    }
    return json({ phase: null });
  }

  // Conference, for rows gathered before the column existed. Teams are filled
  // one at a time: pick a player from a team that has none, read the
  // conference off their feed, then stamp every row for that team and season.
  if (url.searchParams.get('conf')) {
    const which = url.searchParams.get('conf');
    const db = env.RATEBOARD_DB;

    if (which === 'status') {
      try {
        const r = await db.prepare(
          `SELECT COUNT(DISTINCT team) AS teams,
                  SUM(CASE WHEN conference IS NULL THEN 1 ELSE 0 END) AS rowsMissing
             FROM gamelog WHERE sport = ? AND season = ?`).bind(sport, Number(season)).first();
        const m = await db.prepare(
          `SELECT COUNT(*) AS n FROM (SELECT DISTINCT team FROM gamelog
             WHERE sport = ? AND season = ? AND team IS NOT NULL AND conference IS NULL)`)
          .bind(sport, Number(season)).first();
        return json({ teams: r ? r.teams : null, rowsMissing: r ? r.rowsMissing : null,
                      teamsMissing: m ? m.n : null });
      } catch (e) { return json({ error: String((e && e.message) || e) }, 500); }
    }
    if (which !== '1') return json({ error: 'conf must be 1 or status' }, 400);


    const { readable, writable } = new TransformStream();
    const w = writable.getWriter();
    const enc = new TextEncoder();
    const send = t => w.write(enc.encode(t));

    (async () => {
      try {
        await migrateGamelog(db);
        const todo = await db.prepare(
          `SELECT team, MIN(playerId) AS pid FROM gamelog
            WHERE sport = ? AND season = ? AND team IS NOT NULL AND conference IS NULL
            GROUP BY team LIMIT ?`).bind(sport, Number(season), CONF_CHUNK).all();
        const rows = (todo && todo.results) || [];
        if (!rows.length) {
          await send(`every team already has a conference for ${sport} ${season}.\n`);
          await send(`##STATE 1 1 0\n`);
          await w.close();
          return;
        }
        await send(`filling conferences for ${rows.length} teams...\n`);

        let done = 0, blank = 0;
        for (const r of rows) {
          let conf = null;
          try {
            const d = await rsGet(
              `https://web.realapp.com/players/${r.pid}/sport/${sport}/seasonfeed?limit=1&season=${season}&view=recent&viewFrame=default`, auth);
            const bs = (d && d.playerBoxScores) || [];
            for (const b of bs) {
              for (const t of [b.team, b.homeTeam, b.awayTeam]) {
                if (t && t.key === r.team && t.conference) { conf = t.conference; break; }
              }
              if (conf) break;
            }
          } catch (e) {}
          // A blank is recorded too, so a team with no conference is not
          // retried forever.
          await db.prepare(
            `UPDATE gamelog SET conference = ? WHERE sport = ? AND season = ? AND team = ? AND conference IS NOT ?`)
            .bind(conf || '-', sport, Number(season), r.team, conf || '-').run();
          if (!conf) blank++;
          done++;
          await sleep(80);
        }
        await send(`\n${done} teams filled${blank ? `, ${blank} with no conference listed` : ''}.\n`);
        await send(`##STATE ${done} ${done} 1\n`);
      } catch (e) {
        await send(`\nstopped: ${String((e && e.message) || e).replace(/\n/g, ' ')}\n`);
      }
      await w.close();
    })();

    return new Response(readable, {
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }
    });
  }

  // How many people hold each player's card, snapshotted once a day.
  //
  // This is a season-level figure, not a per-game one, so it lives in its own
  // table keyed by the day it was taken. One leaderboard walk covers a whole
  // sport-season - no per-player calls - but the walk is longer than a
  // scheduled run gets, so it is done in chunks with the cursor parked in KV.
  //
  //   ?owners=1       -> collect the next chunk of today's snapshot
  //   ?owners=status  -> how far along today's snapshot is

  // Tournament names, courses and finishing positions. Golf's stored rows have
  // the event's id and each player's score to par, but nothing that names the
  // event or says who missed the cut - both of those live in the same feed the
  // game logs come from, so this walks it again and fills them in.
  // Puts a season back in the queue. Real keeps adding players and fixtures to
  // a running season, and the collectors skip anyone already walked, so the
  // only way to pick those up is to forget what was walked. The rows already
  // in the database are kept - the game-log insert updates in place - so this
  // tops a season up rather than rebuilding it.
  /* ---- marketplace probe -------------------------------------------------
     One page of Real's card marketplace, handed back raw so we can see every
     field a listing carries before deciding what to keep. Admin only, like
     everything else that reaches Real on the board's key. */
  if (url.searchParams.get('market') === 'status') {
    let st = {};
    try { st = JSON.parse((await env.RATEBOARD_KV.get(MARKET_KEY)) || '{}') || {}; } catch (e) {}
    const lanes = st.lanes || {};
    const out = { marketKeySet: !!env.RS_MARKET_TOKEN, at: st.at || null,
      pulling: st.cur || null, pullingSince: st.curStart ? new Date(st.curStart).toISOString() : null,
      windowsDone: Object.values(lanes).filter(l => l.done).length, windows: MARKET_WINDOWS,
      pulledSoFar: Object.values(lanes).reduce((a, l) => a + (l.rows || 0), 0),
      requests: Object.values(lanes).reduce((a, l) => a + (l.pages || 0), 0),
      idle: !!st.idle, last: st.last || null, round: st.round || 0, roundLeft: st.roundQ || [], roundOld: st.roundOld || [],
      coolingUntil: st.coolUntil && st.coolUntil > Date.now() ? new Date(st.coolUntil).toISOString() : null,
      cooldowns: st.cooldowns || 0, pause: st.pause || MARKET_PAUSE_MS,
      errors: Object.entries(lanes).filter(([, l]) => l.err).map(([k, l]) => `part ${Number(k) + 1}: ${l.err}`),
      log: st.log || [] };
    try {
      const db = env.RATEBOARD_DB;
      await db.prepare(MSEAS_DDL).run();
      const rows = (await db.prepare('SELECT * FROM market_seasons').all()).results || [];
      const m = new Map(rows.map(r => [r.job, r]));
      out.front = rows.filter(r => r.front).sort((x, y) => x.front - y.front).map(r => r.job);
      // What is up right now per season, so a season part-way through its
      // first pull still shows in the picker.
      // Counts come from the pull's own records, not a count over the whole
      // table, which every open /market page asked for once a minute.
      const live = new Map([[st.cur, out.pulledSoFar]]);
      out.seasons = marketSeasons().map(j => { const r = m.get(j) || {};
        return { job: j, pulledAt: r.doneAt ? new Date(r.doneAt).toISOString() : null,
                 listings: r.listings ?? null, live: live.get(j) || 0, minutes: r.minutes ?? null }; });
    } catch (e) { out.dbError = String((e && e.message) || e).slice(0, 200); }
    return json(out);
  }

  /* Admin: who can queue seasons or pull players, and for what. Giving
     someone either also gives them market data, so they can see the page. */
  if (['pullgrants', 'pullgrant', 'pullgrantplayer'].includes(url.searchParams.get('market'))) {
    const db = env.RATEBOARD_DB, mk = url.searchParams.get('market');
    const all = await pullGrants(env);
    if (mk !== 'pullgrants') {
      const key = String(url.searchParams.get('key') || '').trim().toLowerCase();
      const u = key ? await db.prepare('SELECT key FROM users WHERE LOWER(key)=?').bind(key).first() : null;
      if (!u) return json({ error: 'No member with that username on the board.' }, 404);
      const k = String(u.key).toLowerCase();
      const g = all[k] || { queue: [], pull: [], players: [] };
      const okSport = x => Object.prototype.hasOwnProperty.call(MARKET_LIST, x);
      if (mk === 'pullgrant') {
        const list = n => [...new Set(String(url.searchParams.get(n) || '').split(',').map(x => x.trim()).filter(okSport))];
        g.queue = list('queue'); g.pull = list('pull');
        if (url.searchParams.get('clear') === '1') { g.queue = []; g.pull = []; g.players = []; }
      } else {
        const sp = String(url.searchParams.get('sport') || ''), id = Number(url.searchParams.get('playerId'));
        if (!okSport(sp) || !Number.isFinite(id)) return json({ error: 'pick a player' }, 400);
        g.players = (g.players || []).filter(p => !(p.sport === sp && Number(p.id) === id));
        if (url.searchParams.get('on') !== '0') g.players.push({ sport: sp, id, name: String(url.searchParams.get('player') || '').slice(0, 60) || null });
      }
      if ((g.queue || []).length || (g.pull || []).length || (g.players || []).length) {
        all[k] = g;
        try { await db.prepare(MACCESS_DDL).run();
          await db.prepare('INSERT INTO market_access (key, grantedAt, grantedBy) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(u.key, Date.now(), 'admin').run(); } catch (e) {}
      } else delete all[k];
      await env.RATEBOARD_KV.put(MPULL_KEY, JSON.stringify(all));
    }
    return json({ grants: Object.entries(all).map(([key, g]) => ({ key, ...g })), full: [...MARKET_PULLERS], sports: Object.keys(MARKET_LIST) });
  }

  // Who has market data, and a user search to give it to more. Admin only.
  if (['access', 'grant', 'revoke'].includes(url.searchParams.get('market'))) {
    const db = env.RATEBOARD_DB, mk = url.searchParams.get('market');
    await db.prepare(MACCESS_DDL).run();
    const key = String(url.searchParams.get('key') || '');
    if (mk === 'grant' || mk === 'revoke') {
      const u = await db.prepare('SELECT key FROM users WHERE key=?').bind(key).first();
      if (!u) return json({ error: 'no such account' }, 404);
      if (mk === 'grant') await db.prepare('INSERT INTO market_access (key, grantedAt, grantedBy) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
        .bind(key, Date.now(), 'admin').run();
      else await db.prepare('DELETE FROM market_access WHERE key=?').bind(key).run();
    }
    const granted = (await db.prepare(
      `SELECT a.key, u.name, a.grantedAt FROM market_access a LEFT JOIN users u ON u.key = a.key ORDER BY a.grantedAt DESC`).all()).results || [];
    const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
    const found = q ? ((await db.prepare(
      `SELECT key, name FROM users WHERE COALESCE(banned, 0) = 0 AND (key LIKE ? OR LOWER(name) LIKE ?) ORDER BY LENGTH(key) LIMIT 20`)
      .bind(`%${q}%`, `%${q}%`).all()).results || []) : [];
    const has = new Set(granted.map(g => g.key));
    return json({ granted, found: found.map(f => ({ ...f, access: has.has(f.key) || ADMINS.includes(String(f.key).toLowerCase()) })) });
  }

  // Puts a sport-season at the front of the queue: it is pulled as soon as
  // the season being pulled now is done. Admin only, like every write.
  if (url.searchParams.get('market') === 'front') {
    const job = `${sport}:${Number(season)}`;
    if (!marketSeasons().includes(job)) return json({ error: 'not a season the pull covers' }, 400);
    const db = env.RATEBOARD_DB;
    await db.prepare(MSEAS_DDL).run();
    await db.prepare(`INSERT INTO market_seasons (job, front) VALUES (?, ?)
      ON CONFLICT(job) DO UPDATE SET front=COALESCE(market_seasons.front, excluded.front)`).bind(job, Date.now()).run();
    return json({ queued: job });
  }

  /* ---- the market view ---------------------------------------------------
     What the /market page reads: one row per player for a sport-season, with
     counts by rarity and the cheapest buy-now at each, and one player's
     listings when they are opened. Only what is still up is counted. Names
     come from the card, or failing that from the game log. */
  if (url.searchParams.get('market') === 'view') {
    try { return json(await marketView(env, waitUntil, sport, Number(season))); }
    catch (e) { return json({ error: String((e && e.message) || e).slice(0, 200) }, 500); }
  }
  if (url.searchParams.get('market') === 'listings') {
    const db = env.RATEBOARD_DB;
    try {
      await marketTeamReady(db);
      await db.prepare(MARKET_DDL).run();
      try { await alterOnce(db, 'ALTER TABLE market_v2 ADD COLUMN player TEXT'); } catch (e) {}
      const nowIso = new Date().toISOString();
      if (url.searchParams.get('market') === 'listings') {
        const pid = Number(url.searchParams.get('playerId'));
        if (!Number.isFinite(pid)) return json({ error: 'playerId required' }, 400);
        const r = await db.prepare(
          `SELECT id, rarity, prestige, value, mint, buyNow, minBid, curBid, bids, endsAt, createdAt, label
             FROM market_v2 WHERE sport=? AND season=? AND ${MKEY}=? AND endsAt > ?
            ORDER BY rarity DESC, buyNow ASC LIMIT 400`).bind(sport, Number(season), pid, nowIso).all();
        return json({ sport, season, playerId: pid, listings: r.results || [] });
      }
      return json({ error: 'unknown' }, 400);
    } catch (e) { return json({ error: String((e && e.message) || e).slice(0, 200) }, 500); }
  }

  if (url.searchParams.get('market') === 'reset') {
    try { await env.RATEBOARD_KV.delete(MARKET_KEY); } catch (e) {}
    return json({ reset: true });
  }

  /* Admin: pull one player's live listings now, on the bot account (the
     Swaps account, which is otherwise used for a few calls a day). Real's
     marketplace filter for one player isn't documented, so the likely
     parameter names are tried in turn and the first one whose rows all
     belong to that player is kept. Capped at ten pulls per ten minutes. */
  // Admin: the players pulled one at a time, newest first.
  if (url.searchParams.get('market') === 'recents') {
    let list = [];
    try { list = JSON.parse((await env.RATEBOARD_KV.get(MRECENT_KEY)) || '[]') || []; } catch (e) {}
    return json({ rows: list, listings: list.reduce((a, r) => a + (r.n || 0), 0), players: list.length });
  }
  if (url.searchParams.get('market') === 'pullplayer') {
    const db = env.RATEBOARD_DB;
    const bot = env.RS_SWAP_TOKEN || (() => { const k = Object.keys(env).find(k => /token/i.test(k)
      && !['RS_AUTH_TOKEN', 'RS_MARKET_TOKEN', 'RS_DM_TOKEN'].includes(k) && typeof env[k] === 'string' && env[k].length > 20); return k ? env[k] : null; })();
    if (!bot) return json({ error: 'No bot token found.' }, 503);
    const pid = Number(url.searchParams.get('playerId'));
    if (!Number.isFinite(pid) || !MARKET_LIST[sport] || !MARKET_LIST[sport].includes(Number(season)))
      return json({ error: 'pick a player from a market season' }, 400);
    if (!(await allow(url.origin, 'market-pullplayer', 5, 600))) return json({ error: 'Five player pulls per ten minutes.' }, 429);
    const base = before => `https://web.realapp.com/cardmarketplacelistings?beforeEndsAt=${encodeURIComponent(before)}`
      + `&cohort=all&listingType=card&offset=0&limit=100&prestige=all&rarity=all&season=${Number(season)}&sport=${sport}`;
    const owner = x => sport === 'ufc' ? numOr(x.teamId ?? (x.card || {}).teamId)
      : (numOr(x.playerId ?? (x.card || {}).playerId) ?? numOr(x.entityId ?? (x.card || {}).entityId));
    const startAt = new Date(Date.now() - 60000).toISOString();
    const PK = 'market_player_param_v3_' + (sport === 'ufc' ? 'ufc' : 'p');
    let param = null; try { param = await env.RATEBOARD_KV.get(PK); } catch (e) {}
    // The player's name, for the filters that search by name.
    let pname = String(url.searchParams.get('player') || '').trim();
    if (!pname) {
      try { await marketTeamReady(db);
        const r = await db.prepare(`SELECT MAX(COALESCE(player, label)) AS n FROM market_v2 WHERE sport=? AND season=? AND ${MKEY}=?`)
          .bind(sport, Number(season), pid).first();
        pname = String((r && r.n) || '').trim(); } catch (e) {}
    }
    // Real's own marketplace filter: filterEntityType + filterEntityId.
    const ID = sport === 'ufc' ? ['filterEntityType=team&filterEntityId={id}', 'teamId={id}'] : ['filterEntityType=player&filterEntityId={id}'];
    const tries = [param, ...ID, 'entityType=player&entityId={id}', 'playerId={id}', 'playerIds={id}',
      ...(pname ? ['query={name}', 'search={name}', 'q={name}', 'searchQuery={name}', 'playerName={name}'] : [])]
      .filter((v, i, a) => v && a.indexOf(v) === i);
    const fill = t => t.replace('{id}', pid).replace('{name}', encodeURIComponent(pname));
    let first = null, tried = [];
    for (const p of tries) {
      let d;
      try { d = await rsGet(base(startAt) + '&' + fill(p), bot); } catch (e) { tried.push(`${p.split('=')[0]}: ${String(e.message).slice(0, 60)}`); continue; }
      const rows = rowsOf(d);
      const mine = rows.filter(x => owner(x) === pid);
      if (!rows.length) { tried.push(`${p.split('=')[0]}: no rows`); continue; }
      // An id filter has to give only this player; a name search may bring a
      // namesake or two, so most of the page being this player is enough.
      const ok = /\{name\}/.test(p) ? mine.length && mine.length >= rows.length / 2 : mine.length === rows.length;
      if (ok) { param = p; first = mine; break; }
      tried.push(`${p.split('&')[0].split('=')[0]}: ignored by Real`);
      await sleep(600);
    }
    if (!first) return json({ error: 'Real gave no listings for that player with any filter tried.', tried, name: pname || null });
    try { await env.RATEBOARD_KV.put(PK, param); } catch (e) {}
    const all = new Map(first.map(r => [String(r.id), r]));
    let cursor = first[first.length - 1].endsAt, pages = 1;
    while (pages < 40 && cursor) {
      await sleep(800);
      let d; try { d = await rsGet(base(cursor) + '&' + fill(param), bot); } catch (e) { break; }
      pages++;
      const rows = rowsOf(d).filter(x => owner(x) === pid);
      const fresh = rows.filter(r => !all.has(String(r.id)));
      if (!rows.length) break;
      for (const r of rows) all.set(String(r.id), r);
      const last = rows[rows.length - 1].endsAt;
      cursor = fresh.length ? last : new Date(Date.parse(last) + 1).toISOString();
      if (!fresh.length && rows.length < 10) break;
    }
    // Swap this player's copy for the fresh one: listings that sold or were
    // pulled since the last season pull drop out.
    await db.prepare(MARKET_DDL).run();
    await marketTeamReady(db);
    const ins = db.prepare(
      `INSERT INTO market_v2 (id, sport, season, playerId, entityType, entityId, label, rarity, prestige,
         value, mint, listingType, status, minBid, buyNow, curBid, bids, seller, cardId, createdAt, endsAt, seenAt, player, teamId)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET status=excluded.status, minBid=excluded.minBid,
         buyNow=excluded.buyNow, curBid=excluded.curBid, bids=excluded.bids,
         endsAt=excluded.endsAt, seenAt=excluded.seenAt, player=COALESCE(excluded.player, market_v2.player),
         teamId=COALESCE(excluded.teamId, market_v2.teamId)`);
    const now = Date.now(), nowIso = new Date().toISOString();
    // Only listings still up: Real's filtered list also carries ones that
    // have ended or sold, which the page (rightly) doesn't show.
    const seen = all.size;
    for (const [k, r] of all) if (!(r.endsAt && r.endsAt > nowIso) || (r.status && r.status !== 'open')) all.delete(k);
    /* Only what changed is written: listings that are gone are deleted, new
       or changed ones saved, and unchanged ones left alone. */
    const prev = (await db.prepare(`SELECT id, status, minBid, buyNow, curBid, bids, endsAt FROM market_v2
      WHERE sport=? AND season=? AND ${MKEY}=? AND endsAt > ?`).bind(sport, Number(season), pid, nowIso).all()).results || [];
    const prevBy = new Map(prev.map(x => [String(x.id), x]));
    const gone = prev.map(x => String(x.id)).filter(i => !all.has(i));
    const stmts = [];
    for (let k = 0; k < gone.length; k += 90) {
      const part = gone.slice(k, k + 90);
      stmts.push(db.prepare(`DELETE FROM market_v2 WHERE id IN (${part.map(() => '?').join(',')})`).bind(...part));
    }
    const eq = (a, b) => (a == null ? null : Number(a)) === (b == null ? null : Number(b));
    let name = null, kept = 0;
    for (const r of all.values()) {
      const h = prevBy.get(String(r.id));
      if (h && h.status === (r.status || null) && eq(h.minBid, numOr(r.minBidPrice)) && eq(h.buyNow, numOr(r.buyNowPrice))
          && eq(h.curBid, numOr(r.currentBidAmount)) && eq(h.bids, numOr(r.numBids)) && h.endsAt === (r.endsAt || null)) { kept++; continue; }
      const c = r.card || {}, pp = c.primaryPlayer || {};
      const tm = c.team || {};
      const who = String((pp.firstName && pp.lastName ? `${pp.firstName} ${pp.lastName}` : '') || pp.fullName || pp.displayName || pp.name
        || (sport === 'ufc' ? (tm.displayName || tm.name) : '') || '').slice(0, 80) || null;
      name = name || who || c.entityLabel || null;
      stmts.push(ins.bind(String(r.id), sport, Number(season), numOr(r.playerId ?? c.playerId),
        r.entityType || c.entityType || null, numOr(r.entityId ?? c.entityId),
        String(c.entityLabel || c.viewLabel || '').slice(0, 80) || null,
        numOr(r.rarity ?? c.rarity), numOr(r.prestige ?? c.prestige), numOr(r.value ?? c.value),
        numOr(r.mintNumber ?? c.mintNumber), r.listingType || null, r.status || null,
        numOr(r.minBidPrice), numOr(r.buyNowPrice), numOr(r.currentBidAmount), numOr(r.numBids),
        r.userId != null ? String(r.userId) : null, r.cardId != null ? String(r.cardId) : null,
        r.createdAt || null, r.endsAt || null, now, who, numOr(r.teamId ?? c.teamId)));
    }
    name = name || pname || null;
    for (let k = 0; k < stmts.length; k += 50) await db.batch(stmts.slice(k, k + 50));
    try { await env.RATEBOARD_KV.delete((sport === 'ufc' ? 'msnap_v2_' : 'msnap_v3_') + `${sport}:${Number(season)}`); } catch (e) {}
    /* Recents: what this pull found, kept so it's still there after leaving
       the page. Worked out from the listings just fetched (no regrouping),
       plus the player's rax for the season from the game log. */
    try {
      let rating = 0, pprSum = 0, pprN = 0;
      for (const r of all.values()) {
        const v = Math.abs(Number(r.value ?? (r.card || {}).value) || 0), b = numOr(r.buyNowPrice);
        rating += v;
        if (v > 0 && b != null && b / v <= 1000) { pprSum += b / v; pprN++; }
      }
      let raxEarned = null;
      if (sport !== 'ufc') {
        try { const g = await db.prepare('SELECT SUM(rax) AS rax FROM gamelog WHERE sport=? AND season=? AND playerId=?')
          .bind(sport, Number(season), pid).first(); raxEarned = g && g.rax != null ? Number(g.rax) : null; } catch (e) {}
      }
      let list = [];
      try { list = JSON.parse((await env.RATEBOARD_KV.get(MRECENT_KEY)) || '[]') || []; } catch (e) {}
      const k = `${sport}:${Number(season)}:${pid}`;
      list = [{ k, sport, season: Number(season), playerId: pid, player: name, n: all.size,
                rating: Math.round(rating * 10) / 10, raxEarned,
                ppr: pprN ? Math.round(pprSum / pprN * 1000) / 1000 : null, at: Date.now() },
              ...list.filter(x => x.k !== k)].slice(0, 100);
      await env.RATEBOARD_KV.put(MRECENT_KEY, JSON.stringify(list));
    } catch (e) {}
    return json({ ok: true, player: name, listings: all.size, ended: seen - all.size, unchanged: kept, removed: gone.length, pages, filter: param, tried });
  }

  /* Admin: why UFC comes up short. Asks Real, on the bot account, how many
     UFC listings it holds under each season (and none), with a sample row,
     and compares that with what the pull has stored. */
  if (url.searchParams.get('market') === 'ufcdiag') {
    const bot = env.RS_SWAP_TOKEN || (() => { const k = Object.keys(env).find(k => /token/i.test(k)
      && !['RS_AUTH_TOKEN', 'RS_MARKET_TOKEN', 'RS_DM_TOKEN'].includes(k) && typeof env[k] === 'string' && env[k].length > 20); return k ? env[k] : null; })();
    if (!bot) return json({ error: 'No bot token found.' }, 503);
    const out = { real: {}, stored: [] };
    const at = new Date().toISOString();
    for (const se of ['none', 2023, 2024, 2025, 2026]) {
      const u = `https://web.realapp.com/cardmarketplacelistings?beforeEndsAt=${encodeURIComponent(at)}&cohort=all&listingType=card`
        + `&offset=0&limit=100&prestige=all&rarity=all&sport=ufc` + (se === 'none' ? '' : `&season=${se}`);
      try {
        const d = await rsGet(u, bot);
        const rows = rowsOf(d);
        out.real[se] = { listingCount: d && d.listingCount != null ? d.listingCount : null, pageRows: rows.length,
          seasonsOnPage: [...new Set(rows.map(r => (r.card || {}).season ?? r.season))],
          keys: rows[0] ? Object.keys(rows[0]) : [], cardKeys: rows[0] && rows[0].card ? Object.keys(rows[0].card) : [],
          sample: rows[0] ? JSON.stringify(rows[0]).slice(0, 1500) : null };
      } catch (e) { out.real[se] = { error: String(e.message).slice(0, 160) }; }
      await sleep(400);
    }
    try {
      out.stored = (await env.RATEBOARD_DB.prepare(`SELECT season, entityType, COUNT(*) AS n, COUNT(DISTINCT teamId) AS fighters,
          SUM(CASE WHEN endsAt > ? THEN 1 ELSE 0 END) AS live FROM market_v2 WHERE sport='ufc' GROUP BY season, entityType`).bind(at).all()).results || [];
      out.withFighter = (await env.RATEBOARD_DB.prepare(`SELECT COUNT(*) AS n FROM market_v2 WHERE sport='ufc' AND teamId IS NOT NULL AND endsAt > ?`).bind(at).first() || {}).n;
      out.topFighters = (await env.RATEBOARD_DB.prepare(`SELECT teamId, MAX(player) AS player, COUNT(*) AS n FROM market_v2
          WHERE sport='ufc' AND endsAt > ? GROUP BY teamId ORDER BY n DESC LIMIT 8`).bind(at).all()).results || [];
      let ms = null; try { ms = JSON.parse((await env.RATEBOARD_KV.get(MARKET_KEY)) || 'null'); } catch (e) {}
      out.pull = ms ? { ufcTeam1: !!ms.ufcTeam1, cur: ms.cur || null } : null;
    } catch (e) { out.storedErr = String(e.message).slice(0, 160); }
    return json(out);
  }

  if (url.searchParams.get('market') === 'probe') {
    const p = new URLSearchParams();
    p.set('beforeEndsAt', url.searchParams.get('before') || new Date().toISOString());
    p.set('cohort', url.searchParams.get('cohort') || 'all');
    p.set('listingType', url.searchParams.get('listingType') || 'card');
    p.set('offset', url.searchParams.get('offset') || '0');
    p.set('prestige', url.searchParams.get('prestige') || 'all');
    p.set('rarity', url.searchParams.get('rarity') || 'all');
    if (url.searchParams.get('season') !== 'none') p.set('season', season);
    if (url.searchParams.get('sport') !== 'none') p.set('sport', sport);
    for (const [k, v] of url.searchParams.entries()) {
      if (k.startsWith('x_')) p.set(k.slice(2), v);      // any extra Real parameter, for testing
    }
    const target = `https://web.realapp.com/cardmarketplacelistings?${p.toString()}`;
    const t0 = Date.now();
    let res, text;
    try {
      if (!env.RS_MARKET_TOKEN) return json({ error: 'RS_MARKET_TOKEN is not set' }, 503);
      res = await fetch(target, { headers: rsHeaders(env.RS_MARKET_TOKEN) });
      text = await res.text();
    } catch (e) {
      return json({ error: 'could not reach Real', detail: String((e && e.message) || e) }, 502);
    }
    let data = null;
    try { data = JSON.parse(text); } catch (e) {}
    const rows = data ? rowsOf(data) : [];
    const top = data && typeof data === 'object' && !Array.isArray(data)
      ? Object.fromEntries(Object.entries(data).map(([k, v]) =>
          [k, Array.isArray(v) ? `array(${v.length})` : (v && typeof v === 'object') ? 'object' : v]))
      : null;
    const keysOf = o => o && typeof o === 'object' ? Object.keys(o) : [];
    return json({
      status: res.status, ms: Date.now() - t0, bytes: text.length,
      topLevel: top, rows: rows.length,
      rowKeys: keysOf(rows[0]),
      cardKeys: keysOf(rows[0] && rows[0].card),
      firstEndsAt: rows[0] && rows[0].endsAt, lastEndsAt: rows.length ? rows[rows.length - 1].endsAt : null,
      sample: rows.slice(0, Math.min(3, Math.max(1, parseInt(url.searchParams.get('n') || '2', 10) || 2))),
      raw: rows.length ? undefined : text.slice(0, 2000)
    });
  }

  if (url.searchParams.get('requeue') === '1') {
    if (!SPORTS.has(sport) || !/^\d{4}$/.test(season)) {
      return json({ error: 'requeue needs a known sport and a four digit season' }, 400);
    }
    const gone = await forgetWalk(env, sport, season);

    let rows = null;
    try {
      const r = await env.RATEBOARD_DB.prepare(
        'SELECT COUNT(*) AS n FROM gamelog WHERE sport = ? AND season = ?')
        .bind(sport, Number(season)).first();
      rows = r ? r.n : null;
    } catch (e) {}
    return json({ requeued: `${sport} ${season}`, forgot: gone, rowsKept: rows,
                  note: 'the queue will rebuild the player list and walk everyone again' });
  }

  if (url.searchParams.get('golfmeta')) {
    const which = url.searchParams.get('golfmeta');
    const db = env.RATEBOARD_DB;
    const KEY = `golfmeta_${sport}_${season}`;
    const today = new Date().toISOString().slice(0, 10);

    const readMeta = async () => {
      try {
        const o = JSON.parse((await env.RATEBOARD_KV.get(KEY)) || 'null');
        return { at: (o && o.at) || 0, doneDay: (o && o.doneDay) || '' };
      } catch (e) { return { at: 0, doneDay: '' }; }
    };

    // Finishing positions already come down with the game logs, so this walk
    // exists only to learn each event's name - and every event shows up in the
    // feed of any player who entered it. A sample off the top of the earnings
    // list covers the whole calendar without walking the entire field.
    const GOLFMETA_SAMPLE = 60;
    let ids = [];
    try {
      const g = JSON.parse((await env.RATEBOARD_KV.get(`games_${sport}_${season}`)) || 'null');
      ids = ((g && g.ids) || []).slice(0, GOLFMETA_SAMPLE);
    } catch (e) {}

    if (which === 'status') {
      const st = await readMeta();
      let events = null, placed = null;
      try {
        const t = await db.prepare(
          'SELECT COUNT(*) AS n FROM tournament WHERE sport = ? AND season = ?')
          .bind(sport, Number(season)).first();
        events = t ? t.n : null;
        const p = await db.prepare(
          'SELECT COUNT(*) AS n FROM gamelog WHERE sport = ? AND season = ? AND position IS NOT NULL')
          .bind(sport, Number(season)).first();
        placed = p ? p.n : null;
      } catch (e) {}
      return json({ players: ids.length, walked: st.at, events, rowsWithPosition: placed,
                    lastFinished: st.doneDay || null });
    }

    if (which !== '1') return json({ error: 'golfmeta must be 1 or status' }, 400);

    const { readable, writable } = new TransformStream();
    const w = writable.getWriter();
    const enc = new TextEncoder();
    const send = t => w.write(enc.encode(t));

    (async () => {
      try {
        await migrateGamelog(db);
        const st = await readMeta();
        if (!ids.length) {
          st.doneDay = today; st.at = 0;
          await env.RATEBOARD_KV.put(KEY, JSON.stringify(st));
          await send(`no player list for ${sport} ${season}, nothing to walk.\n`);
          await send('##STATE 0 0 0\n');
          await w.close();
          return;
        }
        if (st.at >= ids.length) {
          st.doneDay = today; st.at = 0;
          await env.RATEBOARD_KV.put(KEY, JSON.stringify(st));
          await send('every player already walked.\n');
          await send('##STATE 0 0 0\n');
          await w.close();
          return;
        }

        const batch = ids.slice(st.at, st.at + GOLFMETA_CHUNK);
        await send(`tournament names and finishes for ${sport} ${season},` +
                   ` players ${st.at + 1}-${st.at + batch.length} of ${ids.length}...\n`);

        const events = new Map();
        const places = [];
        for (let i = 0; i < batch.length; i++) {
          if (i) await sleep(GAP_MS);
          try {
            const d = await rsGet(
              `https://web.realapp.com/players/${batch[i]}/sport/${sport}` +
              `/seasonfeed?limit=80&season=${season}&view=recent&viewFrame=default`, auth);
            for (const b of ((d && d.playerBoxScores) || [])) {
              if (!b || b.gameId == null) continue;
              const name = b.tournamentName || null;
              const course = (b.scoreCard && b.scoreCard.additionalInfo &&
                              b.scoreCard.additionalInfo.courseLabel) || null;
              if (name && !events.has(b.gameId)) {
                events.set(b.gameId, { name, course, day: b.day || null });
              }
              const pos = b.positionDisplay || b.position || null;
              if (pos) places.push([Number(b.gameId), Number(b.playerId), String(pos)]);
            }
          } catch (e) {}
        }

        const stmts = [];
        for (const [gid, e] of events) {
          stmts.push(db.prepare(
            `INSERT INTO tournament (sport, season, gameId, name, course, day)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(sport, season, gameId) DO UPDATE SET
               name = excluded.name, course = excluded.course, day = excluded.day`)
            .bind(sport, Number(season), Number(gid), e.name, e.course, e.day));
        }
        for (const [gid, pid, pos] of places) {
          stmts.push(db.prepare(
            'UPDATE gamelog SET position = ? WHERE sport = ? AND season = ? AND playerId = ? AND gameId = ? AND position IS NOT ?')
            .bind(pos, sport, Number(season), pid, gid, pos));
        }
        for (let j = 0; j < stmts.length; j += 40) {
          const slice = stmts.slice(j, j + 40);
          if (slice.length) await db.batch(slice);
        }

        st.at += batch.length;
        const finished = st.at >= ids.length;
        if (finished) { st.doneDay = today; st.at = 0; }
        await env.RATEBOARD_KV.put(KEY, JSON.stringify(st));
        await send(`\n${events.size} events named, ${places.length} finishes recorded` +
                   (finished ? ' - that is the whole field.\n' : ' - continuing next pass.\n'));
        await send(`##STATE ${st.at} ${ids.length} ${finished ? 0 : 1}\n`);
      } catch (e) {
        await send(`\nstopped: ${String((e && e.message) || e).replace(/\n/g, ' ')}\n`);
      }
      await w.close();
    })();

    return new Response(readable, {
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }
    });
  }

  // Reading side of the golf screen.
  //   ?golf=seasons                       -> which golf seasons have events
  //   ?golf=tournaments&season=2024       -> every event that season
  //   ?golf=history&name=The%20Open...    -> that event across every year
  //   ?golf=board&season=2024&gameId=...  -> one event's rax leaderboard
  if (url.searchParams.get('golf')) {
    const which = url.searchParams.get('golf');
    const db = env.RATEBOARD_DB;
    const sp = SPORTS.has(sport) ? sport : 'golf';

    // The reading side can be hit before any collector has run, and the
    // tournament table and position column are created by the collectors, so
    // make sure they exist rather than answering with a database error.
    try { await db.prepare(TOURNAMENT_DDL).run(); } catch (e) {}
    try { await alterOnce(db, 'ALTER TABLE gamelog ADD COLUMN position TEXT'); } catch (e) {}

    // Players who miss the cut stop after two rounds, so their score to par is
    // a 36 hole number while everyone else's is a 72 hole one. That makes the
    // best score among the players who missed the only honest read on where
    // the cut fell - you needed to beat it to play the weekend.
    const EVENT_COLS = `
      COUNT(*) AS players,
      SUM(g.rax) AS totalRax,
      ROUND(AVG(g.rax), 2) AS avgRax,
      MAX(g.rax) AS bestRax,
      SUM(CASE WHEN g.position IS NOT NULL AND g.position <> 'CUT' THEN 1 ELSE 0 END) AS madeCut,
      SUM(CASE WHEN g.position = 'CUT' THEN 1 ELSE 0 END) AS missedCut,
      MIN(CASE WHEN g.position = 'CUT' THEN g.plusMinus END) AS cutLine`;

    try {
      if (which === 'seasons') {
        const body = await savedList(env, waitUntil, 'list_golfseasons_v1_' + sp, 12 * 3600000, async () => {
          const r = await db.prepare(
            `SELECT season, COUNT(DISTINCT gameId) AS events FROM gamelog
              WHERE sport = ? AND gameId IS NOT NULL GROUP BY season ORDER BY season DESC`)
            .bind(sp).all();
          return { sport: sp, seasons: (r && r.results) || [] };
        });
        return body ? json(body) : json({ error: 'the season list is being prepared, try again in a minute' }, 503);
      }

      if (which === 'tournaments') {
        const r = await db.prepare(
          `SELECT g.gameId, MIN(g.day) AS day, t.name, t.course, ${EVENT_COLS}
             FROM gamelog g LEFT JOIN tournament t
               ON t.sport = g.sport AND t.season = g.season AND t.gameId = g.gameId
            WHERE g.sport = ? AND g.season = ? AND g.gameId IS NOT NULL
            GROUP BY g.gameId ORDER BY day ASC`)
          .bind(sp, Number(season)).all();
        return json({ sport: sp, season: Number(season), rows: (r && r.results) || [] });
      }

      // Every event in every collected season, in one go. The naming and the
      // all-time grouping happen on the page, because the names are a hand
      // written list there rather than anything stored here.
      if (which === 'allevents') {
        // With the stored tournament names (2026-12-02, Dennis: "all time - 544 tournaments aren't named, but each season they are").
        const body = await savedList(env, waitUntil, 'list_golfevents_v2_' + sp, 12 * 3600000, async () => {
          const r = await db.prepare(
            `SELECT g.season, g.gameId, MIN(g.day) AS day, MAX(t.name) AS name, MAX(t.course) AS course, ${EVENT_COLS}
               FROM gamelog g LEFT JOIN tournament t
                 ON t.sport = g.sport AND t.season = g.season AND t.gameId = g.gameId
              WHERE g.sport = ? AND g.gameId IS NOT NULL
              GROUP BY g.season, g.gameId ORDER BY day ASC`).bind(sp).all();
          return { sport: sp, rows: (r && r.results) || [] };
        });
        return body ? json(body) : json({ error: 'the event list is being prepared, try again in a minute' }, 503);
      }

      if (which === 'history') {
        const name = (url.searchParams.get('name') || '').trim();
        if (!name) return json({ error: 'name is required' }, 400);
        const r = await db.prepare(
          `SELECT g.season, g.gameId, MIN(g.day) AS day, t.course, ${EVENT_COLS}
             FROM gamelog g JOIN tournament t
               ON t.sport = g.sport AND t.season = g.season AND t.gameId = g.gameId
            WHERE g.sport = ? AND t.name = ?
            GROUP BY g.season, g.gameId ORDER BY g.season DESC`)
          .bind(sp, name).all();
        return json({ sport: sp, name, rows: (r && r.results) || [] });
      }

      if (which === 'board') {
        const gid = parseInt(url.searchParams.get('gameId') || '', 10);
        if (!gid) return json({ error: 'gameId is required' }, 400);
        const lim = Math.min(400, Math.max(1, parseInt(url.searchParams.get('limit') || '200', 10) || 200));
        const head = await db.prepare(
          `SELECT g.gameId, MIN(g.day) AS day, t.name, t.course, ${EVENT_COLS}
             FROM gamelog g LEFT JOIN tournament t
               ON t.sport = g.sport AND t.season = g.season AND t.gameId = g.gameId
            WHERE g.sport = ? AND g.season = ? AND g.gameId = ?`)
          .bind(sp, Number(season), gid).first();
        const r = await db.prepare(
          `SELECT player, team, rax, rating, plusMinus AS toPar, position
             FROM gamelog WHERE sport = ? AND season = ? AND gameId = ?
            ORDER BY rax DESC LIMIT ?`)
          .bind(sp, Number(season), gid, lim).all();
        return json({ event: head || null, rows: (r && r.results) || [] });
      }

      return json({ error: 'golf must be seasons, tournaments, history or board' }, 400);
    } catch (e) { return json({ error: String((e && e.message) || e) }, 500); }
  }

  if (url.searchParams.get('ownertop')) {
    const which = url.searchParams.get('ownertop');
    if (which !== '1' && which !== 'status') {
      return json({ error: 'ownertop must be 1 or status' }, 400);
    }
    return await ownerTopSlice(env, sport, Number(season), auth, which === 'status');
  }

  if (url.searchParams.get('owners')) {
    const which = url.searchParams.get('owners');
    const db = env.RATEBOARD_DB;
    const OWN_KEY = `owners_${sport}_${season}`;
    const today = new Date().toISOString().slice(0, 10);

    const readOwn = async () => {
      try {
        const raw = await env.RATEBOARD_KV.get(OWN_KEY);
        const o = raw ? JSON.parse(raw) : null;
        if (!o || o.day !== today) return { day: today, before: 0, seen: 0, done: false };
        return { day: o.day, before: o.before || 0, seen: o.seen || 0, done: !!o.done };
      } catch (e) { return { day: today, before: 0, seen: 0, done: false }; }
    };

    if (which === 'status') {
      const st = await readOwn();
      let rows = null, days = null;
      try {
        const r = await db.prepare(
          `SELECT COUNT(*) AS n, COUNT(DISTINCT day) AS d FROM owners WHERE sport = ? AND season = ?`)
          .bind(sport, Number(season)).first();
        rows = r ? r.n : null; days = r ? r.d : null;
      } catch (e) {}
      return json({ day: st.day, done: st.done, collectedToday: st.seen,
                    totalRows: rows, snapshotDays: days });
    }

    if (which !== '1') return json({ error: 'owners must be 1 or status' }, 400);

    // Once the day's leaderboard walk is finished there is nothing left for
    // this phase to do, so the slice goes to filling in the players that walk
    // never reaches. Keeping it under the same phase name means the deployed
    // cron driver needs no new phase to know about.
    const already = await readOwn();
    if (already.done) {
      const topLeft = await ownerTopOutstanding(env, sport, Number(season));
      if (topLeft) return await ownerTopSlice(env, sport, Number(season), auth, false);
      if (sport === 'golf') {
        const u = new URL(url.toString());
        u.searchParams.delete('owners');
        u.searchParams.set('golfmeta', '1');
        return await handleGet({ request: new Request(u.toString(), request), env });
      }
      return await ownerTopSlice(env, sport, Number(season), auth, false);
    }

    const { readable, writable } = new TransformStream();
    const w = writable.getWriter();
    const enc = new TextEncoder();
    const send = t => w.write(enc.encode(t));

    (async () => {
      try {
        await db.prepare(OWNERS_DDL).run();
        const st = await readOwn();
        if (st.done) {
          await send(`today's snapshot is already complete (${st.seen} players).\n`);
          await send(`##STATE ${st.seen} ${st.seen} 0\n`);
          await w.close();
          return;
        }
        await send(`owner counts for ${sport} ${season}, ${today} (${st.seen} so far)...\n`);

        const sql = `INSERT OR REPLACE INTO owners (sport, season, playerId, day, owners, player)
                     VALUES (?, ?, ?, ?, ?, ?)`;
        let finished = false;
        for (let i = 0; i < OWNERS_CHUNK_PAGES; i++) {
          if (i) await sleep(GAP_MS);
          const rows = rowsOf(await rsGet(
            `https://web.realapp.com/userpassshop/${sport}/season/${season}/entity/player/section/hotseason?before=${st.before}`, auth));
          const stmts = [];
          for (const r of rows) {
            if (!r || r.id == null) continue;
            stmts.push(db.prepare(sql).bind(
              sport, Number(season), Number(r.id), today,
              Number(r.value) || 0, r.label || null));
          }
          for (let j = 0; j < stmts.length; j += 40) {
            const batch = stmts.slice(j, j + 40);
            if (batch.length) await db.batch(batch);
          }
          st.seen += stmts.length;
          st.before += PAGE;
          await send(`  ${st.seen} players\n`);
          if (rows.length < PAGE) { finished = true; break; }
          if (st.before >= LIST_MAX_PAGES * PAGE) { finished = true; break; }
        }

        st.done = finished;
        await env.RATEBOARD_KV.put(OWN_KEY, JSON.stringify(st));
        await send(finished
          ? `\nsnapshot complete: ${st.seen} players.\n`
          : `\n${st.seen} so far - continuing on the next pass.\n`);
        await send(`##STATE ${st.seen} ${st.seen} ${finished ? 0 : 1}\n`);
      } catch (e) {
        await send(`\nstopped: ${String((e && e.message) || e).replace(/\n/g, ' ')}\n`);
      }
      await w.close();
    })();

    return new Response(readable, {
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }
    });
  }

  // ---- game-by-game -------------------------------------------------------
  //   ?gamelog=probe    -> one player's feed at a high limit, to see how many
  //                        games come back in a single call
  //   ?gamelog=go       -> collect the whole season, hands-off
  //   ?gamelog=1        -> collect one slice
  //   ?gamelog=status   -> progress
  //   ?gamelog=csv      -> the export
  const glArg = url.searchParams.get('gamelog');
  if (glArg) {
    const db = env.RATEBOARD_DB;
    const DONE_KEY = `gamelog_done_${sport}_${season}`;
    const feedUrl = (id, limit) =>
      `https://web.realapp.com/players/${id}/sport/${sport}/seasonfeed?limit=${limit}&season=${season}&view=recent&viewFrame=default`;

    const readDone = async () => {
      try {
        const raw = await env.RATEBOARD_KV.get(DONE_KEY);
        const o = raw ? JSON.parse(raw) : null;
        return (o && o.done) ? o.done : {};
      } catch (e) { return {}; }
    };

    if (glArg === 'probe') {
      const pid = /^\d+$/.test(probePlayer || '') ? probePlayer : '5041935';
      const lim = Math.min(400, Math.max(1, parseInt(url.searchParams.get('limit') || '200', 10) || 200));
      try {
        const d = await rsGet(feedUrl(pid, lim), auth);
        const bs = (d && d.playerBoxScores) || [];
        return json({
          playerId: pid, askedFor: lim, gamesReturned: bs.length,
          gamesInStatsLine: d && d.statsInfo ? d.statsInfo.games : null,
          complete: !!(d && d.statsInfo && bs.length >= d.statsInfo.games),
          sampleRow: bs.length ? gamelogRow(sport, season, bs[0]) : null
        });
      } catch (e) { return json({ error: String((e && e.message) || e) }, 502); }
    }

    if (glArg === 'status') {
      const store = await readGames();
      const done = await readDone();
      const have = store.ids.filter(id => done[id]).length;
      let rows = null, withRax = null, sharedDays = null;
      try {
        const r = await db.prepare(
          `SELECT COUNT(*) AS n, SUM(CASE WHEN rax IS NOT NULL THEN 1 ELSE 0 END) AS r
             FROM gamelog WHERE sport = ? AND season = ?`).bind(sport, Number(season)).first();
        rows = r ? r.n : null; withRax = r ? r.r : null;
        // Two games on one day would make the day an ambiguous key for rax.
        const d = await db.prepare(
          `SELECT COUNT(*) AS n FROM (SELECT playerId, day FROM gamelog
             WHERE sport = ? AND season = ? GROUP BY playerId, day HAVING COUNT(*) > 1)`)
          .bind(sport, Number(season)).first();
        sharedDays = d ? d.n : null;
      } catch (e) {}
      return json({ players: store.ids.length, playersDone: have,
                    remaining: Math.max(0, store.ids.length - have),
                    gameRows: rows, rowsWithRax: withRax, playerDaysWithTwoGames: sharedDays });
    }

    // The pass marks each player done and never returns to them, so a season
    // that is still being played goes stale the moment the pass finishes.
    // This clears the done map; the writes are upserts, so a repeat pass is
    // safe and simply picks up whatever games are new.
    if (glArg === 'redo') {
      try { await env.RATEBOARD_KV.delete(DONE_KEY); } catch (e) {}
      return json({ sport, season, reset: true,
        note: 'run gamelog=1 passes to refresh, or gamelog=go for the runner' });
    }

    if (glArg === 'go') {
      const q = `sport=${encodeURIComponent(sport)}&season=${encodeURIComponent(season)}`;
      return new Response(runnerHtml({
        title: `Game logs - ${sport} ${season}`,
        passUrl: `/api/rax?${q}&gamelog=1&limit=700`,
        dlUrl: `/api/rax?${q}&gamelog=csv`,
        dlLabel: 'Download the game-by-game CSV'
      }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }

    // Filtered, sorted views over the game log, for the explorer on the board.
    // Everything the loadout optimiser needs, in one request: the biggest
    // earners in a scope and every dated game they scored in. Fetching this
    // player by player from the browser would be a hundred round trips.
    if (glArg === 'top') {
      const db = env.RATEBOARD_DB;
      const pairs = [];
      for (const bit of ((url.searchParams.get('seasons') || '').split(',')).slice(0, 30)) {
        const [sp, se] = String(bit).split(':');
        if (SPORTS.has(String(sp).toLowerCase()) && /^\d{4}$/.test(se)) {
          pairs.push([String(sp).toLowerCase(), Number(se)]);
        }
      }
      if (!pairs.length) pairs.push([sport, Number(season)]);
      const scope = '(' + pairs.map(() => '(sport = ? AND season = ?)').join(' OR ') + ')';
      const binds = [];
      for (const [sp, se] of pairs) binds.push(sp, se);

      const n = Math.min(200, Math.max(5, parseInt(url.searchParams.get('limit') || '90', 10) || 90));
      // pos=pitchers keeps a baseball pool to the men on the mound. The values
      // are ours, never the caller's, so they can sit in the SQL as text.
      const posSql = url.searchParams.get('pos') === 'pitchers'
        ? " AND position IN ('P','SP','RP')" : '';

      try {
        const top = await db.prepare(
          `SELECT playerId, sport, season, MAX(player) AS player, MAX(CASE WHEN seasonType = 'allstar' THEN NULL ELSE team END) AS team,
                  SUM(rax) AS rax, COUNT(*) AS games
             FROM gamelog WHERE ${scope} AND rax IS NOT NULL${posSql}
            GROUP BY playerId, sport, season
            ORDER BY SUM(rax) DESC LIMIT ?`).bind(...binds, n).all();
        const rows = (top && top.results) || [];
        if (!rows.length) return json({ players: [] });

        // One IN-list per sport-season keeps the bind count sane; D1 allows
        // around a hundred parameters a statement.
        const out = [];
        for (const [sp, se] of pairs) {
          const ids = rows.filter(r => r.sport === sp && r.season === se).map(r => r.playerId);
          for (let i = 0; i < ids.length; i += 60) {
            const slice = ids.slice(i, i + 60);
            if (!slice.length) continue;
            const g = await db.prepare(
              `SELECT playerId, day, rax FROM gamelog
                WHERE sport = ? AND season = ? AND rax > 0 AND day IS NOT NULL${posSql}
                  AND playerId IN (${slice.map(() => '?').join(',')})`).bind(sp, se, ...slice).all();
            for (const r of (g && g.results) || []) {
              out.push({ sport: sp, season: se, playerId: r.playerId, day: r.day, rax: r.rax });
            }
          }
        }

        const byKey = new Map();
        for (const r of rows) byKey.set(`${r.sport}|${r.season}|${r.playerId}`, { ...r, games: [] });
        for (const g of out) {
          const e = byKey.get(`${g.sport}|${g.season}|${g.playerId}`);
          if (e) e.games.push([String(g.day).slice(5, 10), g.rax]);
        }
        return json({ players: [...byKey.values()].filter(p => p.games.length) });
      } catch (e) { return json({ error: String((e && e.message) || e) }, 500); }
    }

    // Every filter is bound and every sort key is checked against a list, so
    // nothing from the query string reaches the SQL as text.
    if (glArg === 'query') {
      const mode = url.searchParams.get('mode') === 'games' ? 'games' : 'players';
      const P = k => (url.searchParams.get(k) || '').trim();

      // One or more sport-seasons, given as "ncaam:2026,ncaam:2025". Falls back
      // to the single sport/season params so older links keep working.
      const pairs = [];
      for (const bit of (P('seasons') ? P('seasons').split(',') : []).slice(0, 60)) {   // 60 (was 30, 2026-11-25: 44 picked, 14 dropped)
        const [sp, se] = String(bit).split(':');
        if (SPORTS.has(String(sp).toLowerCase()) && /^\d{4}$/.test(se)
            // A historical season asked for by hand is refused here too, not
            // only hidden from the picker: these views total up rax, and
            // those seasons have none.
            && !histHolds(String(sp).toLowerCase(), Number(se))) {
          pairs.push([String(sp).toLowerCase(), Number(se)]);
        }
      }
      if (!pairs.length) pairs.push([sport, Number(season)]);

      const scope = '(' + pairs.map(() => '(sport = ? AND season = ?)').join(' OR ') + ')';
      const scopeBinds = [];
      for (const [sp, se] of pairs) scopeBinds.push(sp, se);

      const where = [scope];
      // Preseason games earn no rax and aren't OTD games (2026-11-25): left out unless asked for by type.
      if (!P('seasonType')) where.push("COALESCE(seasonType, 'regularseason') <> 'preseason'");
      const binds = scopeBinds.slice();
      const eq = (param, col, ok) => {
        const v = P(param);
        if (!v) return;
        if (ok && !ok.includes(v)) return;
        where.push(`${col} = ?`); binds.push(v);
      };
      if (P('q')) { where.push('player LIKE ?'); binds.push('%' + P('q').replace(/[%_]/g, '') + '%'); }
      eq('team', 'team');
      eq('conference', 'conference');
      // Position, game by game (a pitcher is SP only on the days he starts); several can be given, comma-separated.
      { const ps = P('position').split(',').map(x => x.trim().toUpperCase()).filter(x => /^[A-Z0-9]{1,4}$/.test(x)).slice(0, 12);
        if (ps.length) { where.push(`position IN (${ps.map(() => '?').join(',')})`); binds.push(...ps); } }
      eq('opponent', 'opponent');
      eq('seasonType', 'seasonType', ['regularseason', 'postseason']);
      eq('homeAway', 'homeAway', ['home', 'away']);
      eq('result', 'result', ['W', 'L']);
      if (/^\d{4}-\d{2}-\d{2}$/.test(P('from'))) { where.push('day >= ?'); binds.push(P('from')); }
      if (/^\d{4}-\d{2}-\d{2}$/.test(P('to')))   { where.push('day <= ?'); binds.push(P('to')); }
      // A month-day window applies to every season at once. When the start is
      // later in the year than the end the range wraps over new year, which is
      // the normal case for a winter season.
      const md = k => /^\d{2}-\d{2}$/.test(P(k)) ? P(k) : '';
      if (md('fromMD') && md('toMD')) {
        if (md('fromMD') <= md('toMD')) {
          where.push('substr(day, 6) BETWEEN ? AND ?'); binds.push(md('fromMD'), md('toMD'));
        } else {
          where.push('(substr(day, 6) >= ? OR substr(day, 6) <= ?)'); binds.push(md('fromMD'), md('toMD'));
        }
      } else if (md('fromMD')) { where.push('substr(day, 6) >= ?'); binds.push(md('fromMD')); }
      else if (md('toMD'))     { where.push('substr(day, 6) <= ?'); binds.push(md('toMD')); }
      if (P('playedOnly') === '1') where.push('played = 1');
      const W = where.join(' AND ');

      const PLAYER_SORTS = ['sport','rax','raxPerGame','rating','ratingPerGame','games','player','team',
                            'min','pts','reb','ast','stl','blk','tov','fantasyPts','bestRax',
                            'owners','ownersChange','season','conference'];
      const GAME_SORTS = ['day','sport','player','team','opponent','rax','rating','min','pts','reb','ast',
                          'stl','blk','tov','pf','plusMinus','tsPct','fantasyPts','comments'];
      const allowed = mode === 'players' ? PLAYER_SORTS : GAME_SORTS;
      let sort = P('sort');
      if (!allowed.includes(sort)) sort = mode === 'players' ? 'rax' : 'rax';
      const dir = P('dir') === 'asc' ? 'ASC' : 'DESC';

      const asCsv = P('format') === 'csv';
      const limit = asCsv ? 50000
        : Math.min(500, Math.max(1, parseInt(P('limit') || '100', 10) || 100));
      const offset = asCsv ? 0 : Math.max(0, parseInt(P('offset') || '0', 10) || 0);
      const minGames = Math.max(0, parseInt(P('minGames') || '0', 10) || 0);

      const PLAYER_COLS = ['playerId','sport','player','team','conference','season','games','rax','raxPerGame',
                           'bestRax','owners','ownersChange','rating','ratingPerGame','min','pts','reb',
                           'ast','stl','blk','tov','fantasyPts'];
      const GAME_COLS = ['day','season','sport','player','position','team','conference','opponent','homeAway','result','teamScore','oppScore',
                         'seasonType','rax','rating','min','pts','reb','ast','stl','blk','tov','pf',
                         'plusMinus','fg','fg3','ft','tsPct','fantasyPts','comments','stats','playerId','gameId'];

      /* Saved views. The common "by player" question - any seasons, a name,
         team or conference, minimum games, owner and rax ranges, any sort -
         is answered from each season's saved player table (glSnap) instead of
         grouping the game log again. Only filters that work game by game
         (dates, opponent, home/away, result, regular/post) still read the
         game log, and those are cached like before. */
      const gameLevel = ['opponent', 'seasonType', 'homeAway', 'result', 'from', 'to', 'fromMD', 'toMD', 'position']
        .some(k => P(k)) || P('playedOnly') === '1';
      if (mode === 'players' && !asCsv && !gameLevel) {
        try {
          let all = [];
          for (const [sp, se] of pairs) all = all.concat(await glSnap(env, db, sp, se, waitUntil));
          const q = P('q').toLowerCase(), team = P('team'), conf = P('conference');
          const num = k => /^\d+$/.test(P(k)) ? Number(P(k)) : null;
          const minO = num('minOwners'), maxO = num('maxOwners'), minR = num('minRax'), maxR = num('maxRax');
          let rows = all.filter(r => (!q || String(r.player || '').toLowerCase().includes(q))
            && (!team || r.team === team) && (!conf || r.conference === conf)
            && (Number(r.games) || 0) >= minGames
            && (minO == null || (r.owners != null && r.owners >= minO)) && (maxO == null || (r.owners != null && r.owners <= maxO))
            && (minR == null || (r.rax != null && r.rax >= minR)) && (maxR == null || (r.rax != null && r.rax <= maxR)));
          const txt = ['player', 'team', 'sport', 'conference'].includes(sort);
          const sgn = dir === 'ASC' ? 1 : -1;
          rows.sort((a, b) => {
            const av = a[sort], bv = b[sort];
            if (txt) return sgn * String(av == null ? '' : av).localeCompare(String(bv == null ? '' : bv));
            const an = av == null ? -Infinity : Number(av), bn = bv == null ? -Infinity : Number(bv);
            return an === bn ? 0 : sgn * (an - bn);
          });
          return json({ mode, sort, dir: dir.toLowerCase(), limit, offset,
                        pairs: pairs.map(([x, y]) => `${x}:${y}`), total: rows.length, saved: true,
                        columns: PLAYER_COLS, rows: rows.slice(offset, offset + limit) });
        } catch (e) { /* fall through to the live query */ }
      }

      // One row per player per season - a player in three seasons is three
      // rows, each with that season's own figures. Owners come from the newest
      // daily snapshot for that same sport and season.
      /* The owner figure used to be a correlated subquery whose own WHERE
         held another correlated aggregate - the latest snapshot day, worked
         out again for every player in the result. With one season selected
         that is merely wasteful; with every season selected it is tens of
         thousands of nested scans in a single statement, which is what has
         been overloading this view.

         The snapshot days are read once, up front, in a single grouped
         query, and pasted in as literals. What is left is one seek per
         player on the (sport, season, playerId, day) index. */
      let latestDay = {}, weekAgoDay = {};
      {
        const dScope = '(' + pairs.map(() => '(sport = ? AND season = ?)').join(' OR ') + ')';
        const dBinds = [];
        for (const [sp, se] of pairs) dBinds.push(sp, se);
        try {
          const a = await db.prepare(
            `SELECT sport, season, MAX(day) AS d FROM owners
              WHERE ${dScope} GROUP BY sport, season`).bind(...dBinds).all();
          for (const r of (a.results || [])) latestDay[`${r.sport}|${r.season}`] = String(r.d || '');
          const b = await db.prepare(
            `SELECT sport, season, MAX(day) AS d FROM owners
              WHERE ${dScope} AND day <= date('now', '-7 day')
              GROUP BY sport, season`).bind(...dBinds).all();
          for (const r of (b.results || [])) weekAgoDay[`${r.sport}|${r.season}`] = String(r.d || '');
        } catch (e) { latestDay = {}; weekAgoDay = {}; }
      }
      // Days are ours, read out of our own table, not anything a caller sent.
      const dayCase = (map) => {
        const arms = pairs
          .filter(([sp, se]) => /^\d{4}-\d{2}-\d{2}$/.test(map[`${sp}|${se}`] || ''))
          .map(([sp, se]) => `WHEN gamelog.sport = '${sp}' AND gamelog.season = ${Number(se)}`
                           + ` THEN '${map[`${sp}|${se}`]}'`);
        return arms.length ? `CASE ${arms.join(' ')} END` : `NULL`;
      };
      const ownerPick = (which) => `
        (SELECT ow.owners FROM owners ow
          WHERE ow.sport = gamelog.sport AND ow.season = gamelog.season
            AND ow.playerId = gamelog.playerId
            AND ow.day = ${dayCase(which === 'week' ? weekAgoDay : latestDay)})`;

      // Ranges on the aggregates are applied outside the grouping, where the
      // totals actually exist.
      const outer = [];
      const outerBinds = [];
      const range = (param, col) => {
        const v = P(param);
        if (!/^\d+$/.test(v)) return;
        outer.push(`${col} ?`); outerBinds.push(Number(v));
      };
      const rangeGe = (param, col) => { const v = P(param); if (/^\d+$/.test(v)) { outer.push(`${col} >= ?`); outerBinds.push(Number(v)); } };
      const rangeLe = (param, col) => { const v = P(param); if (/^\d+$/.test(v)) { outer.push(`${col} <= ?`); outerBinds.push(Number(v)); } };
      rangeGe('minOwners', 'owners'); rangeLe('maxOwners', 'owners');
      rangeGe('minRax', 'rax');       rangeLe('maxRax', 'rax');
      const OUTER = outer.length ? ' WHERE ' + outer.join(' AND ') : '';

      const playerInner = `
        SELECT playerId, sport, season, MAX(player) AS player, MAX(CASE WHEN seasonType = 'allstar' THEN NULL ELSE team END) AS team,
               MAX(conference) AS conference, COUNT(DISTINCT CASE WHEN pl = 1 THEN day END) AS games,
               ${ownerPick('now')} AS owners,
               ${ownerPick('week')} AS ownersWeekAgo,
               ${ownerPick('now')} - ${ownerPick('week')} AS ownersChange,
               SUM(raxd) AS rax, COALESCE(ROUND(SUM(raxd) * 1.0 / NULLIF(COUNT(DISTINCT CASE WHEN pl = 1 THEN day END), 0), 2), 0) AS raxPerGame, MAX(raxd) AS bestRax,
               ROUND(SUM(rating), 2) AS rating, COALESCE(ROUND(SUM(rating) / NULLIF(COUNT(DISTINCT CASE WHEN pl = 1 THEN day END), 0), 2), 0) AS ratingPerGame,
               ROUND(AVG(CASE WHEN pl = 1 THEN min END), 1) AS min, ROUND(AVG(CASE WHEN pl = 1 THEN pts END), 1) AS pts, ROUND(AVG(CASE WHEN pl = 1 THEN reb END), 1) AS reb,
               ROUND(AVG(CASE WHEN pl = 1 THEN ast END), 1) AS ast, ROUND(AVG(CASE WHEN pl = 1 THEN stl END), 1) AS stl, ROUND(AVG(CASE WHEN pl = 1 THEN blk END), 1) AS blk,
               ROUND(AVG(CASE WHEN pl = 1 THEN tov END), 1) AS tov, ROUND(AVG(CASE WHEN pl = 1 THEN fantasyPts END), 1) AS fantasyPts
          FROM (SELECT gamelog.*, ${PLAYED_SQL} AS pl, CASE WHEN ROW_NUMBER() OVER (PARTITION BY sport, season, playerId, day ORDER BY COALESCE(rax, 0) DESC, gameId) = 1 THEN rax ELSE 0 END AS raxd
                  FROM gamelog WHERE ${W}) AS gamelog
         GROUP BY playerId, sport, season HAVING COUNT(DISTINCT CASE WHEN pl = 1 THEN day END) >= ?`;
      /* A doubleheader (or an All-Star day of two games) is one claim on Real (Dennis, 2026-11-25): its games are
         one row here - the day's rax once, the ratings added together, "dh" saying how many games it was. */
      const DHP = 'PARTITION BY sport, season, playerId, day';
      const gameFrom = w => `(SELECT gamelog.*, ROW_NUMBER() OVER (${DHP} ORDER BY COALESCE(rax, 0) DESC, gameId) AS dhn, COUNT(*) OVER (${DHP}) AS dhc,
          SUM(rating) OVER (${DHP}) AS dhr, MAX(rax) OVER (${DHP}) AS dhx FROM gamelog WHERE ${w}) AS gamelog`;
      /* Every game reads plain rows again and joins a doubleheader's games afterwards (2026-11-25 08:25: the window-function
         version took 45 s over several seasons, filled the heavy queue, and Boosts answered "Busy"). Only the page's own
         rows are looked up for a second game the same day. */
      const dhMerge = async rows => {
        const keys = [...new Map(rows.filter(r => r.playerId != null && r.day).map(r => [`${r.sport}|${r.season}|${r.playerId}|${r.day}`, r])).values()];
        const sib = new Map();
        for (let i = 0; i < keys.length; i += 80) { const part = keys.slice(i, i + 80);
          try { const q = await db.prepare(`SELECT sport, season, playerId, day, COUNT(*) AS n, SUM(rating) AS r, MAX(rax) AS x FROM gamelog WHERE ${part.map(() => '(sport = ? AND season = ? AND playerId = ? AND day = ?)').join(' OR ')} GROUP BY sport, season, playerId, day HAVING COUNT(*) > 1`)
              .bind(...part.flatMap(r => [r.sport, r.season, r.playerId, r.day])).all();
            for (const x of (q.results || [])) sib.set(`${x.sport}|${x.season}|${x.playerId}|${x.day}`, x); } catch (e) {} }
        const seen = new Set(), out = [];
        for (const r of rows) { const k = `${r.sport}|${r.season}|${r.playerId}|${r.day}`, d = sib.get(k);
          if (d) { if (seen.has(k)) continue; seen.add(k); r.rating = d.r == null ? r.rating : Math.round(d.r * 100) / 100; r.rax = d.x; r.dh = d.n; }
          out.push(r); }
        return out;
      };

      const playerSql = (order, lim) =>
        `SELECT * FROM (${playerInner})${OUTER} ORDER BY ${order} ${dir} ${lim}`;
      const gameSql = (order, lim) => `
        SELECT ${GAME_COLS.join(', ')} FROM gamelog WHERE ${W}
         ORDER BY ${order} ${dir} ${lim}`;

      try {
        if (asCsv) {
          const cols = mode === 'players' ? PLAYER_COLS : GAME_COLS;
          const sql = mode === 'players'
            ? playerSql(sort, `LIMIT ${limit}`)
            : gameSql(sort, `LIMIT ${limit}`);
          const args = mode === 'players'
            ? binds.concat([minGames]).concat(outerBinds)
            : binds;
          const r = await db.prepare(sql).bind(...args).all();
          const cell = v => {
            const t = v == null ? '' : String(v);
            return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
          };
          let out = cols.join(',') + '\n';
          for (const row of ((r && r.results) || [])) out += cols.map(c => cell(row[c])).join(',') + '\n';
          return new Response(out, {
            headers: {
              'content-type': 'text/csv; charset=utf-8',
              'content-disposition': `attachment; filename="${sport}-${season}-${mode}.csv"`,
              'cache-control': 'no-store'
            }
          });
        }

        /* Several seasons at once are read one season at a time and the
           pieces ranked here. Grouping a million and a half rows in one
           statement - and then doing it a second time just to count them -
           is what fell over when every season was picked. One season is a
           range of the key, and taking the first (offset + limit) of each
           and ranking those together gives the same page as ranking the lot
           would. */
        if (mode === 'players' && pairs.length > 1) {
          const need = Math.min(2000, offset + limit);
          const rest = where.slice(1);          // every filter except the scope
          const restBinds = binds.slice(scopeBinds.length);
          const merged = [];
          let capped = false;
          for (const [sp, se] of pairs) {
            const w1 = ['(sport = ? AND season = ?)'].concat(rest).join(' AND ');
            const inner1 = playerInner.replace(`WHERE ${W}`, `WHERE ${w1}`);
            const sql1 = `SELECT * FROM (${inner1})${OUTER} ORDER BY ${sort} ${dir} LIMIT ${need}`;
            try {
              const r1 = await db.prepare(sql1)
                .bind(sp, se, ...restBinds, minGames, ...outerBinds).all();
              const got = (r1 && r1.results) || [];
              if (got.length >= need) capped = true;
              for (const row of got) merged.push(row);
            } catch (e) { /* a season that will not read is left out, not fatal */ }
          }
          const txt = ['player', 'team', 'sport', 'conference'].includes(sort);
          const sgn = dir === 'ASC' ? 1 : -1;
          merged.sort((a, b) => {
            const av = a[sort], bv = b[sort];
            if (txt) return sgn * String(av == null ? '' : av).localeCompare(String(bv == null ? '' : bv));
            const an = av == null ? -Infinity : Number(av);
            const bn = bv == null ? -Infinity : Number(bv);
            return an === bn ? 0 : sgn * (an - bn);
          });
          return json({ mode, sort, dir: dir.toLowerCase(), limit, offset,
                        pairs: pairs.map(([x, y]) => `${x}:${y}`),
                        total: merged.length, capped,
                        columns: PLAYER_COLS,
                        rows: merged.slice(offset, offset + limit) });
        }

        /* Every game across several seasons (2026-11-10: every season picked,
           sorted by rax, overloaded the database - one statement sorting two
           million rows, then counting them all again). Read one season at a
           time, the top (offset + limit) of each, ranked here; the total is
           left out; and the answer is kept 30 minutes, since game data
           changes once a day. */
        if (mode === 'games' && pairs.length > 1) {
          const ck = 'glg_v4_' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(url.search.replace(/[?&](x|_)=[^&]*/g, ''))))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
          try { const c0 = await env.RATEBOARD_KV.get(ck); if (c0) return new Response(c0, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }); } catch (e) {}
          const need = Math.min(1000, offset + limit);
          const rest = where.slice(1), restBinds = binds.slice(scopeBinds.length), merged = [];
          let capped = false, failed = 0, lastErr = '';
          for (const [sp, se] of pairs) {
            const w1 = ['(sport = ? AND season = ?)'].concat(rest).join(' AND ');
            try {
              const r1 = await db.prepare(`SELECT ${GAME_COLS.join(', ')} FROM gamelog WHERE ${w1} ORDER BY ${sort} ${dir} LIMIT ${need}`).bind(sp, se, ...restBinds).all();
              const got = (r1 && r1.results) || []; if (got.length >= need) capped = true;
              for (const row of got) merged.push(row);
            } catch (e) { failed++; lastErr = String((e && e.message) || e); }
          }
          // Nothing read at all is an error, not "no games" - and nothing short of a clean read is kept (2026-11-10: an overloaded moment was saved as an empty page).
          if (failed && !merged.length) return json({ error: 'Game data is busy right now - try again in a minute. (' + lastErr.slice(0, 80) + ')' }, 503);
          const txt = ['player', 'team', 'sport', 'opponent', 'day', 'position', 'conference', 'result', 'homeAway', 'seasonType'].includes(sort), sgn = dir === 'ASC' ? 1 : -1;
          merged.sort((a, b) => { const av = a[sort], bv = b[sort];
            if (txt) return sgn * String(av == null ? '' : av).localeCompare(String(bv == null ? '' : bv));
            const an = av == null ? -Infinity : Number(av), bn = bv == null ? -Infinity : Number(bv); return an === bn ? 0 : sgn * (an - bn); });
          const pageRows = await dhMerge(merged.slice(offset, offset + limit));
          const body = JSON.stringify({ mode, sort, dir: dir.toLowerCase(), limit, offset, pairs: pairs.map(([x, y]) => `${x}:${y}`),
            total: capped ? null : merged.length, capped, columns: GAME_COLS, rows: pageRows });
          if (!failed) { try { await env.RATEBOARD_KV.put(ck, body, { expirationTtl: 1800 }); } catch (e) {} }
          return new Response(body, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
        }

        const sql = mode === 'players'
          ? playerSql(sort, `LIMIT ? OFFSET ?`)
          : gameSql(sort, `LIMIT ? OFFSET ?`);
        const args = (mode === 'players'
          ? binds.concat([minGames]).concat(outerBinds)
          : binds).concat([limit, offset]);
        const r = await db.prepare(sql).bind(...args).all();
        if (mode === 'games' && r && r.results) r.results = await dhMerge(r.results);

        const countSql = mode === 'players'
          ? `SELECT COUNT(*) AS n FROM (${playerInner})${OUTER}`
          : `SELECT COUNT(*) AS n FROM gamelog WHERE ${W}`;
        const c = await db.prepare(countSql)
          .bind(...(mode === 'players' ? binds.concat([minGames]).concat(outerBinds) : binds)).first();
        /* Each game's performance card on Real (its box-score id), where the
           performance pull has it (2026-11-09) - only for the page shown. */
        if (mode === 'games' && !asCsv && r && r.results && r.results.length) {
          const groups = new Map();
          for (const x of r.results) { const k = `${x.sport}|${x.season}`; (groups.get(k) || groups.set(k, new Set()).get(k)).add(Number(x.gameId)); }
          const box = new Map();
          for (const [k, set] of groups) { const [sp0, se0] = k.split('|'), g = [...set];
            for (let i = 0; i < g.length; i += 90) { const part = g.slice(i, i + 90);
              try { for (const y of (((await db.prepare(`SELECT id, playerId, gameId FROM performances WHERE sport=? AND season=? AND gameId IN (${part.map(() => '?').join(',')})`).bind(sp0, Number(se0), ...part).all()).results) || []))
                box.set(`${sp0}|${y.playerId}|${y.gameId}`, Number(y.id)); } catch (e) {} } }
          for (const x of r.results) { const b = box.get(`${x.sport}|${x.playerId}|${x.gameId}`); if (b) x.boxId = b; }
        }

        return json({ mode, sort, dir: dir.toLowerCase(), limit, offset,
                      pairs: pairs.map(([sp, se]) => `${sp}:${se}`),
                      total: c ? c.n : null,
                      columns: mode === 'players' ? PLAYER_COLS : GAME_COLS,
                      rows: (r && r.results) || [] });
      } catch (e) {
        return json({ error: String((e && e.message) || e) }, 500);
      }
    }

    // Which sport-seasons actually hold data, so the explorer can offer them
    // rather than assuming one season exists.
    if (glArg === 'seasons') {
      try {
        /* The historical seasons are deliberately left off this list. They
           carry a rating but no rax and no owners, so every earnings column
           in the ordinary game-data views would read as a blank for them and
           any multi-season total would quietly go wrong. They have their own
           tab, which knows what it is looking at. */
        const hide = HIST_SPORTS
          .map(sp => `(sport = '${sp}' AND season <= ${HIST_RANGE[sp][1]})`).join(' OR ');
        const body = await savedList(env, waitUntil, 'list_glseasons_v1', 6 * 3600000, async () => {
          const r = await db.prepare(
            `SELECT sport, season, COUNT(*) AS rows, COUNT(DISTINCT playerId) AS players
               FROM gamelog
              WHERE NOT (${hide})
              GROUP BY sport, season ORDER BY sport, season DESC`).all();
          return { seasons: (r && r.results) || [] };
        });
        return body ? json(body) : json({ error: 'the season list is being prepared, try again in a minute' }, 503);
      } catch (e) { return json({ error: String((e && e.message) || e) }, 500); }
    }

    // The distinct teams and opponents present, to fill the filter dropdowns.
    if (glArg === 'facets') {
      try {
        const fp = [];
        for (const bit of ((url.searchParams.get('seasons') || '').split(',')).slice(0, 60)) {
          const [sp, se] = String(bit).split(':');
          if (SPORTS.has(String(sp).toLowerCase()) && /^\d{4}$/.test(se)) fp.push([String(sp).toLowerCase(), Number(se)]);
        }
        if (!fp.length) fp.push([sport, Number(season)]);
        /* Each season's lists are worked out once and kept in KV (12 hours
           for a season being played, a week otherwise), then joined here.
           2026-11-10: these were four scans of the whole game log across every
           picked season, again for each change of selection - with 44 seasons
           picked that overloaded the database for everyone. */
        const one = async (sp, se) => {
          const K = `glfacet_v1_${sp}_${se}`;
          try { const c = JSON.parse((await env.RATEBOARD_KV.get(K)) || 'null'); if (c) return c; } catch (e) {}
          const t = await db.prepare(`SELECT DISTINCT team AS k FROM gamelog WHERE sport = ? AND season = ? AND team IS NOT NULL`).bind(sp, se).all();
          const cf = await db.prepare(`SELECT DISTINCT conference AS k FROM gamelog WHERE sport = ? AND season = ? AND conference IS NOT NULL AND conference <> '-'`).bind(sp, se).all();
          const d = await db.prepare(`SELECT MIN(day) AS first, MAX(day) AS last FROM gamelog WHERE sport = ? AND season = ?`).bind(sp, se).first();
          let pos = [];
          try { pos = ((await db.prepare(`SELECT position AS k, COUNT(*) AS n FROM gamelog WHERE sport = ? AND season = ? AND position IS NOT NULL AND position <> '' GROUP BY position`).bind(sp, se).all()).results || []).map(x => [x.k, x.n]); } catch (e) {}
          const c = { teams: ((t && t.results) || []).map(x => x.k), conferences: ((cf && cf.results) || []).map(x => x.k), positions: pos, dates: d || null };
          const live = Number(se) >= (({ ncaaf: 2026, ncaam: 2027, nfl: 2026, nba: 2027, nhl: 2026, soccer: 2026, mlb: 2026, wnba: 2026 })[sp] || 9999);
          try { await env.RATEBOARD_KV.put(K, JSON.stringify(c), { expirationTtl: live ? 12 * 3600 : 7 * 86400 }); } catch (e) {}
          return c;
        };
        const teams = new Set(), confs = new Set(), posN = new Map(); let first = null, last = null;
        // Kept copies read side by side; any missing are worked out one at a time.
        const kept = await Promise.all(fp.map(([sp, se]) => env.RATEBOARD_KV.get(`glfacet_v1_${sp}_${se}`).then(v => { try { return JSON.parse(v || 'null'); } catch (e) { return null; } }).catch(() => null)));
        for (let i = 0; i < fp.length; i++) {
          const [sp, se] = fp[i], c = kept[i] || await one(sp, se);
          c.teams.forEach(x => teams.add(x)); c.conferences.forEach(x => confs.add(x));
          for (const [k, n] of c.positions) posN.set(k, (posN.get(k) || 0) + n);
          if (c.dates) { if (c.dates.first && (!first || c.dates.first < first)) first = c.dates.first; if (c.dates.last && (!last || c.dates.last > last)) last = c.dates.last; }
        }
        return json({ teams: [...teams].sort(), conferences: [...confs].sort(),
                      positions: [...posN.entries()].sort((x, y) => y[1] - x[1]).map(x => x[0]), dates: { first, last } });
      } catch (e) { return json({ error: String((e && e.message) || e) }, 500); }
    }

    // Reconciliation: the per-game rax summed per player should reproduce the
    // season leaderboard exactly. Anything else means the join is wrong.
    if (glArg === 'check') {
      try {
        const totals = await db.prepare(
          `SELECT playerId, player, COUNT(*) AS games,
                  SUM(rax) AS raxTotal, ROUND(SUM(rating), 2) AS ratingTotal,
                  SUM(CASE WHEN rax IS NULL THEN 1 ELSE 0 END) AS gamesWithoutRax
             FROM gamelog WHERE sport = ? AND season = ?
            GROUP BY playerId ORDER BY raxTotal DESC LIMIT 10`)
          .bind(sport, Number(season)).all();
        const tally = await db.prepare(
          `SELECT COUNT(*) AS rows, COUNT(DISTINCT playerId) AS players,
                  SUM(CASE WHEN rax IS NULL THEN 1 ELSE 0 END) AS rowsWithoutRax
             FROM gamelog WHERE sport = ? AND season = ?`).bind(sport, Number(season)).first();
        return json({ tally, topByRaxTotal: (totals && totals.results) || [] });
      } catch (e) { return json({ error: String((e && e.message) || e) }, 500); }
    }

    // A game a player earned nothing for simply has no entry on the earnings
    // screen, so a blank here means zero, not unknown - the per-player totals
    // reconcile exactly with those games counted as 0. Only run once every
    // player has been through the rax pass.
    if (glArg === 'zerofill') {
      try {
        const store = await readGames();
        const raw = await env.RATEBOARD_KV.get(`gamelog_rax_${sport}_${season}`);
        const done = raw ? (JSON.parse(raw).done || {}) : {};
        const left = store.ids.filter(id => !done[id]).length;
        if (left) return json({ error: `${left} players have not been through the rax pass yet - not safe to fill blanks`, remaining: left }, 409);
        const r = await db.prepare(
          'UPDATE gamelog SET rax = 0 WHERE sport = ? AND season = ? AND rax IS NULL')
          .bind(sport, Number(season)).run();
        return json({ ok: true, filled: (r && r.meta && r.meta.changes) || null });
      } catch (e) { return json({ error: String((e && e.message) || e) }, 500); }
    }

    // One player's game log, for spot checks.
    if (glArg === 'player') {
      const pid = String(url.searchParams.get('pid') || '').replace(/[^0-9]/g, '');
      if (!pid) return json({ error: 'pass &pid=<playerId>' }, 400);
      try {
        const r = await db.prepare(
          `SELECT day, seasonType, opponent, homeAway, teamScore, oppScore, result,
                  rax, rating, min, pts, reb, ast, fg, fg3, ft, tsPct, fantasyPts
             FROM gamelog WHERE sport = ? AND season = ? AND playerId = ?
            ORDER BY day DESC`).bind(sport, Number(season), Number(pid)).all();
        const rows = (r && r.results) || [];
        return json({ playerId: Number(pid), games: rows.length,
                      raxTotal: rows.reduce((a, x) => a + (x.rax || 0), 0),
                      ratingTotal: Math.round(rows.reduce((a, x) => a + (x.rating || 0), 0) * 100) / 100,
                      rows });
      } catch (e) { return json({ error: String((e && e.message) || e) }, 500); }
    }

    if (glArg === 'csv') {
      const { readable, writable } = new TransformStream();
      const w = writable.getWriter();
      const enc = new TextEncoder();
      const cell = v => {
        const t = v == null ? '' : String(v);
        return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
      };
      (async () => {
        try {
          await w.write(enc.encode(GAMELOG_COLS.join(',') + '\n'));
          const CHUNK = 4000;
          let offset = 0;
          for (;;) {
            const r = await db.prepare(
              `SELECT ${GAMELOG_COLS.join(', ')} FROM gamelog WHERE sport = ? AND season = ?
               ORDER BY playerId, day, gameId LIMIT ? OFFSET ?`)
              .bind(sport, Number(season), CHUNK, offset).all();
            const rows = (r && r.results) || [];
            if (!rows.length) break;
            let out = '';
            for (const row of rows) out += GAMELOG_COLS.map(c => cell(row[c])).join(',') + '\n';
            await w.write(enc.encode(out));
            offset += rows.length;
            if (rows.length < CHUNK) break;
          }
          await w.write(enc.encode(`# ${offset} game rows\n`));
        } catch (e) {
          await w.write(enc.encode(`# stopped: ${String((e && e.message) || e).replace(/\n/g, ' ')}\n`));
        }
        await w.close();
      })();
      return new Response(readable, {
        headers: {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': `attachment; filename="${sport}-${season}-game-by-game.csv"`,
          'cache-control': 'no-store'
        }
      });
    }

    // Whole-number rax per game, from the earnings screen. One call covers a
    // player's whole season, and the rows are matched back to the game log by
    // date. A day carrying two games is left alone rather than guessed at.
    if (glArg === 'rax' || glArg === 'raxgo' || glArg === 'raxstatus') {
      const RAX_DONE_KEY = `gamelog_rax_${sport}_${season}`;
      const readRaxDone = async () => {
        try {
          const raw = await env.RATEBOARD_KV.get(RAX_DONE_KEY);
          const o = raw ? JSON.parse(raw) : null;
          return (o && o.done) ? o.done : {};
        } catch (e) { return {}; }
      };
      const earningsUrl = id =>
        `https://web.realapp.com/userpassearnings/${sport}/season/${season}/entity/player/${id}`;

      if (glArg === 'raxstatus') {
        const store = await readGames();
        const done = await readRaxDone();
        const have = store.ids.filter(id => done[id]).length;
        return json({ players: store.ids.length, playersDone: have,
                      remaining: Math.max(0, store.ids.length - have) });
      }

      if (glArg === 'raxgo') {
        const q = `sport=${encodeURIComponent(sport)}&season=${encodeURIComponent(season)}`;
        return new Response(runnerHtml({
          title: `Rax per game - ${sport} ${season}`,
          passUrl: `/api/rax?${q}&gamelog=rax&limit=700`,
          dlUrl: `/api/rax?${q}&gamelog=csv`,
          dlLabel: 'Download the game-by-game CSV'
        }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
      }

      const LIMIT = Math.min(800, Math.max(25, parseInt(url.searchParams.get('limit') || '700', 10) || 700));
      const { readable, writable } = new TransformStream();
      const w = writable.getWriter();
      const enc = new TextEncoder();
      const send = t => w.write(enc.encode(t));

      (async () => {
        try {
          await migrateGamelog(db);
          const store = await readGames();
          if (!store.ids.length) {
            await send('no player list yet - run the games collector first.\n');
            await w.close();
            return;
          }
          const gen0 = await env.RATEBOARD_KV.get(`gl_gen_${sport}_${season}`);
          const reset = async () => (await env.RATEBOARD_KV.get(`gl_gen_${sport}_${season}`)) !== gen0;
          const done = await readRaxDone();
          const raxWin = (await sweepWindow(env, sport, season)) || { from: null, to: etYesterday() };
          /* Only players with a game still waiting for its rax are asked about.
             Everyone else (no new games since the last pass - most of a big
             roster) is ticked off without a call to Real. */
          let waiting = null;
          try { const r = await db.prepare('SELECT DISTINCT playerId AS p FROM gamelog WHERE sport = ? AND season = ? AND rax IS NULL').bind(sport, Number(season)).all();
            waiting = new Set((r.results || []).map(x => String(x.p))); } catch (e) {}
          if (waiting) { let ticked = 0; for (const id of store.ids) if (!done[id] && !waiting.has(String(id))) { done[id] = 1; ticked++; }
            if (ticked) { Object.assign(done, await readRaxDone()); await env.RATEBOARD_KV.put(RAX_DONE_KEY, JSON.stringify({ done, updated: Date.now() })); } }
          const todo = (url.searchParams.get('tail') === '1' ? store.ids.filter(id => !done[id]).reverse() : store.ids.filter(id => !done[id])).slice(0, LIMIT);   // tail: the second account works from the far end
          if (!todo.length) {
            // Both passes done for this sweep: next sweep starts the day after this window.
            try { if (raxWin && raxWin.to) await env.RATEBOARD_KV.put(`gl_through_${sport}_${season}`, raxWin.to); } catch (e) {}
            try { if (!(await env.RATEBOARD_KV.get(`glsnap_fresh_${sport}_${season}_${raxWin && raxWin.to}`))) {
              await env.RATEBOARD_KV.put(`glsnap_fresh_${sport}_${season}_${raxWin && raxWin.to}`, '1', { expirationTtl: 3 * 86400 });
              await env.RATEBOARD_KV.delete(`glsnap_v1_${sport}:${season}`); } } catch (e) {}
            await send(`nothing left - all ${store.ids.length} players have their rax.\n`);
            await send(`##STATE ${store.ids.length} ${store.ids.length} 0\n`);
            await w.close();
            return;
          }
          await send(`pulling rax per game for ${todo.length} of ${store.ids.length} players...\n`);

          const sql = `UPDATE gamelog SET rax = ? WHERE sport = ? AND season = ? AND playerId = ? AND day = ? AND rax IS NOT ?`;
          let n = 0, updates = 0, skipped = 0, firstError = '';
          for (const id of todo) {
            try {
              const d = await rsGet(earningsUrl(id), auth);
              const list = (d && d.earnings) || [];
              /* A game missing from the earnings screen earned nothing, so the
                 player's rax is zeroed first and the screen's figures written
                 over it, in one batch. Without this, a re-walk after Real
                 changes its values leaves any game that dropped to nothing
                 holding the old number. */
              /* Only rows whose rax actually changes are written: games no
                 longer on the screen go to 0 if they aren't already, and the
                 rest only where the figure differs. Zeroing everything and
                 writing it all back cost two writes per game per walk. */
              // Only the sweep's window: older games keep what they have, today's wait.
              const win = raxWin;
              const listed = list.filter(e => e && e.day && e.earnings != null && inWindow(win, e.day)).map(e => String(e.day).replace(/'/g, ''));
              /* A game is only zeroed once Real has posted later ones, or it's
                 4+ days old (2026-11-09: every NHL star's last three games read 0
                 - their earnings weren't up yet - and stayed 0). Until then it
                 stays blank and is asked about again. */
              const lastListed = list.reduce((m, e) => e && e.day && String(e.day) > m ? String(e.day) : m, '');
              const old4 = ET_DAY_FMT.format(new Date(Date.now() - 4 * 86400000));
              const zeroTo = (lastListed > old4 ? lastListed : old4).replace(/'/g, '');
              const winSql = (win && win.from ? ` AND day >= '${win.from}'` : '') + (win && win.to ? ` AND day <= '${win.to}'` : '') + ` AND day <= '${zeroTo}'`
                + ` AND NOT (COALESCE(rax, 0) = 0 AND COALESCE(rating, 0) >= ${PAID_RATING} AND COALESCE(seasonType, '') NOT IN ('preseason', 'offseason'))`;   // a rated game with no earnings yet stays blank: raxGapTick asks again (2026-12-24)
              const stmts = [db.prepare(
                `UPDATE gamelog SET rax = 0 WHERE sport = ? AND season = ? AND playerId = ? AND (rax IS NULL OR rax <> 0)${winSql}`
                + (listed.length ? ` AND day NOT IN (${listed.map(d => `'${d}'`).join(',')})` : ''))
                .bind(sport, Number(season), Number(id))];
              for (const e of list) {
                if (!e || !e.day || e.earnings == null || !inWindow(win, e.day)) continue;
                /* Two games on one day (a doubleheader): Real gives one figure for
                   the day. It goes on the day's first game and the other gets 0, so
                   the season adds up (2026-11-09: Ohtani was 6 short - his Jul 19
                   doubleheader sat at 0 + 0). */
                if (Array.isArray(e.playerBoxScoreIds) && e.playerBoxScoreIds.length > 1) { stmts.push(...dhStatements(db, sport, season, id, e.day, Number(e.earnings))); skipped++; continue; }
                stmts.push(db.prepare(sql).bind(Number(e.earnings), sport, Number(season), Number(id), e.day, Number(e.earnings)));
              }
              for (let i = 0; i < stmts.length; i += 40) {
                const batch = stmts.slice(i, i + 40);
                if (batch.length) await db.batch(batch);
              }
              updates += stmts.length - 1;
              done[id] = 1;
            } catch (e) {
              if (!firstError) {
                firstError = String((e && e.message) || e).slice(0, 300);
                await send(`  ! ${firstError.replace(/\n/g, ' ')}\n`);
              }
            }
            n++;
            if (n % 10 === 0) {
              if (await reset()) { await send('season was reset - stopping\n'); break; }
              Object.assign(done, await readRaxDone()); await env.RATEBOARD_KV.put(RAX_DONE_KEY, JSON.stringify({ done, updated: Date.now() }));
              await send(`  ${n} / ${todo.length}  (${updates} game rows given a rax figure)\n`);
            }
            await sleep(80);
          }
          if (await reset()) { await send('season was reset - nothing written\n'); await w.close(); return; }
          Object.assign(done, await readRaxDone()); await env.RATEBOARD_KV.put(RAX_DONE_KEY, JSON.stringify({ done, updated: Date.now() }));

          const have = store.ids.filter(id => done[id]).length;
          const left = store.ids.length - have;
          if (!left) { try { if (raxWin && raxWin.to) await env.RATEBOARD_KV.put(`gl_through_${sport}_${season}`, raxWin.to); } catch (e) {}
            // A finished pass: the by-player table is built again on its next view.
            try { await env.RATEBOARD_KV.delete(`glsnap_v1_${sport}:${season}`); } catch (e) {} }
          await send(`\n${n} players this run, ${updates} game rows updated`
                     + (skipped ? `, ${skipped} skipped for sharing a date with another game` : '') + '.\n');
          await send(left > 0 ? `${have} of ${store.ids.length} players done - ${left} to go.\n`
                              : `all ${store.ids.length} players done.\n`);
          await send(`##STATE ${have} ${store.ids.length} ${left}\n`);
        } catch (e) {
          await send(`\nstopped: ${String((e && e.message) || e).replace(/\n/g, ' ')}\n`);
        }
        await w.close();
      })();

      return new Response(readable, {
        headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }
      });
    }

    if (glArg === '1') {
      const LIMIT = Math.min(800, Math.max(25, parseInt(url.searchParams.get('limit') || '700', 10) || 700));
      const { readable, writable } = new TransformStream();
      const w = writable.getWriter();
      const enc = new TextEncoder();
      const send = t => w.write(enc.encode(t));

      (async () => {
        try {
          await migrateGamelog(db);
          const store = await readGames();
          if (!store.ids.length) {
            await send('no player list yet - open the same link with &games=1&rebuild=1 first.\n');
            await w.close();
            return;
          }
          const gen0 = await env.RATEBOARD_KV.get(`gl_gen_${sport}_${season}`);
          const reset = async () => (await env.RATEBOARD_KV.get(`gl_gen_${sport}_${season}`)) !== gen0;
          const done = await readDone();
          const todo = (url.searchParams.get('tail') === '1' ? store.ids.filter(id => !done[id]).reverse() : store.ids.filter(id => !done[id])).slice(0, LIMIT);
          if (!todo.length) {
            await send(`nothing left - all ${store.ids.length} players have their game log.\n`);
            await send(`##STATE ${store.ids.length} ${store.ids.length} 0\n`);
            await w.close();
            return;
          }
          await send(`collecting game logs for ${todo.length} of ${store.ids.length} players...\n`);

          const place = '(' + GAMELOG_FEED_COLS.map(() => '?').join(',') + ')';
          let n = 0, rowsWritten = 0, firstError = '';
          /* A season walked in full once only needs its newest games on the
             scheduled re-walks: each player's last dozen instead of all 200.
             The first walk of a season still reads everything. */
          const WALKED_KEY = `gamelog_walked_${sport}_${season}`;
          let walked = null; try { walked = await env.RATEBOARD_KV.get(WALKED_KEY); } catch (e) {}
          const feedN = walked ? 12 : 200;
          const glWin = walked ? await sweepWindow(env, sport, season) : { from: null, to: etYesterday() };
          /* The rax pass can finish while this one is set aside, and that moves the window past days whose games were
             never written (2026-12-25: NBA Nov 14-27). A game from the last 3 weeks that is already in hand is written
             too; one that hasn't changed costs no write. */
          if (glWin && glWin.from) { const back = rgDay(Date.now() - 21 * 86400000); if (back < glWin.from) glWin.from = back; }
          let perfOk = false; try { await perfReady(db); perfOk = true; } catch (e) {}
          /* A player Real keeps failing on (gone, or a feed that errors) no longer holds the walk up: after 3 failed
             tries he is marked done and the walk moves on (2026-11-29: CFB sat at 2,675 of 8,339 for hours). */
          const FAIL_KEY = `gl_fail_${sport}_${season}`;
          let fails = {}; try { fails = JSON.parse((await env.RATEBOARD_KV.get(FAIL_KEY)) || '{}') || {}; } catch (e) {}
          let failsChanged = false;
          for (const id of todo) {
            try {
              const d = await rsGet(feedUrl(id, feedN), auth);
              const bs = (d && d.playerBoxScores) || [];
              const rows = bs.filter(b => b && b.gameId != null).map(b => gamelogRow(sport, season, b))
                .filter(r => inWindow(glWin, r.day));
              // One statement per row: D1 caps how many values a single query
              // may bind, so rows go in as a batch of small statements instead
              // of one wide insert.
              // Upsert rather than replace: a plain REPLACE would drop the
              // rax figure written by the other pass.
              const keyCols = ['sport', 'season', 'playerId', 'gameId'];
              const sets = GAMELOG_FEED_COLS.filter(c => !keyCols.includes(c))
                                            .map(c => `${c}=excluded.${c}`).join(', ');
              const sql = `INSERT INTO gamelog (${GAMELOG_FEED_COLS.join(',')}) VALUES ${place} `
                        + `ON CONFLICT(${keyCols.join(',')}) DO UPDATE SET ${sets} WHERE ${glChanged(keyCols)}`;
              for (let i = 0; i < rows.length; i += 40) {
                const batch = rows.slice(i, i + 40).map(r =>
                  db.prepare(sql).bind(...GAMELOG_FEED_COLS.map(c => r[c] === undefined ? null : r[c])));
                if (batch.length) await db.batch(batch);
              }
              rowsWritten += rows.length;
              // The same box scores as performances (Tag finder, box-score links), in the same window.
              if (perfOk) { try { const ps = perfStatements(db, sport, season, bs.filter(b => inWindow(glWin, b.day)));
                for (let i = 0; i < ps.length; i += 100) await db.batch(ps.slice(i, i + 100)); } catch (e) {} }
              done[id] = 1;
            } catch (e) {
              const msg = String((e && e.message) || e);
              if (/RS 429/.test(msg)) { if (!firstError) await send(`  ! Real is limiting (429) - stopping this run\n`); firstError = firstError || msg.slice(0, 300); n++;
                // Back off for 20 minutes rather than asking again every minute while Real is limiting us (2026-11-29).
                // The bot account's catch-up lane rests on its own, without holding the main collector (2026-11-30).
                if (url.searchParams.get('lane') === 'bot') { try { await env.RATEBOARD_KV.put('botlane_hold', String(Date.now() + 20 * 60000), { expirationTtl: 3600 }); } catch (e2) {} }
                else try { const pc = JSON.parse((await env.RATEBOARD_KV.get('queue_pace_v1')) || '{}') || {};
                  await env.RATEBOARD_KV.put('queue_pace_v1', JSON.stringify({ ...pc, holdUntil: Date.now() + 20 * 60000, reason: 'Real 429 (high volume)' })); } catch (e2) {}
                break; }
              fails[id] = (fails[id] || 0) + 1; failsChanged = true;
              if (fails[id] >= 3) done[id] = 1;
              if (!firstError) {
                firstError = String((e && e.message) || e).slice(0, 300);
                await send(`  ! ${firstError.replace(/\n/g, ' ')}\n`);
              }
            }
            n++;
            if (n % 10 === 0) {
              if (await reset()) { await send('season was reset - stopping\n'); break; }
              if (failsChanged) { try { await env.RATEBOARD_KV.put(FAIL_KEY, JSON.stringify(fails), { expirationTtl: 3 * 86400 }); } catch (e) {} failsChanged = false; }
              Object.assign(done, await readDone()); await env.RATEBOARD_KV.put(DONE_KEY, JSON.stringify({ done, updated: Date.now() }));
              await send(`  ${n} / ${todo.length}  (${rowsWritten} game rows)\n`);
            }
            await sleep(80);
          }
          if (await reset()) { await send('season was reset - nothing written\n'); await w.close(); return; }
          if (failsChanged) { try { await env.RATEBOARD_KV.put(FAIL_KEY, JSON.stringify(fails), { expirationTtl: 3 * 86400 }); } catch (e) {} }
          Object.assign(done, await readDone()); await env.RATEBOARD_KV.put(DONE_KEY, JSON.stringify({ done, updated: Date.now() }));

          const have = store.ids.filter(id => done[id]).length;
          const left = store.ids.length - have;
          if (!left) { try { await env.RATEBOARD_KV.put(WALKED_KEY, new Date().toISOString()); } catch (e) {} }
          // Last run's outcome for the health check: counts and Real's error status only (2026-11-29).
          try { await env.RATEBOARD_KV.put('gl_lastrun', JSON.stringify({ at: Date.now(), job: `${sport}:${season}`, tried: n, rows: rowsWritten, err: firstError ? firstError.replace(/https?:\S+/g, '').slice(0, 90) : null }), { expirationTtl: 86400 }); } catch (e) {}
          await send(`\ncollected ${n} players this run, ${rowsWritten} game rows.\n`);
          await send(left > 0 ? `${have} of ${store.ids.length} players done - ${left} to go.\n`
                              : `all ${store.ids.length} players done.\n`);
          await send(`##STATE ${have} ${store.ids.length} ${left}\n`);
        } catch (e) {
          await send(`\nstopped: ${String((e && e.message) || e).replace(/\n/g, ' ')}\n`);
        }
        await w.close();
      })();

      return new Response(readable, {
        headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }
      });
    }

    return json({ error: 'gamelog must be one of: probe, go, 1, status, rax, raxgo, raxstatus, check, zerofill, player, query, seasons, facets, csv' }, 400);
  }

  // A page that drives the collector to the end on its own, so the whole
  // season can be gathered from one click instead of a dozen reloads.
  if (url.searchParams.get('games') === 'go') {
    const q = `sport=${encodeURIComponent(sport)}&season=${encodeURIComponent(season)}`;
    const html = `<!doctype html><meta charset="utf-8">
<title>Games played - ${sport} ${season}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  :root{color-scheme:light dark}
  body{font:15px/1.5 system-ui,sans-serif;margin:0;padding:20px;max-width:760px}
  h1{font-size:18px;margin:0 0 4px}
  p{margin:0 0 14px;opacity:.75}
  #bar{height:10px;border-radius:5px;background:#8883;overflow:hidden;margin:14px 0}
  #fill{height:100%;width:0;background:#2b8a3e;transition:width .4s}
  #log{white-space:pre-wrap;font:12px/1.45 ui-monospace,monospace;background:#8881;
       border-radius:8px;padding:10px;max-height:50vh;overflow:auto}
  a.btn{display:inline-block;margin-top:14px;padding:9px 14px;border-radius:8px;
        background:#2b8a3e;color:#fff;text-decoration:none;font-weight:600}
  a.btn[hidden]{display:none}
</style>
<h1>Games played &mdash; ${sport} ${season}</h1>
<p id="sub">Starting&hellip; leave this tab open.</p>
<div id="bar"><div id="fill"></div></div>
<div id="log"></div>
<a class="btn" id="dl" hidden href="/api/rax?${q}&combined=1&format=csv">Download the CSV</a>
<script>
const sub=document.getElementById('sub'),fill=document.getElementById('fill'),
      log=document.getElementById('log'),dl=document.getElementById('dl');
let stalled=0;
function say(t){log.textContent+=t;log.scrollTop=log.scrollHeight}
async function pass(){
  const r=await fetch('/api/rax?${q}&games=1&limit=800',{cache:'no-store'});
  const rd=r.body.getReader(),dec=new TextDecoder();let buf='',state=null;
  for(;;){const{done,value}=await rd.read();if(done)break;
    const t=dec.decode(value,{stream:true});buf+=t;say(t);
    const m=buf.match(/##STATE (\\d+) (\\d+) (\\d+)/);
    if(m)state={have:+m[1],total:+m[2],left:+m[3]};}
  return state;
}
(async()=>{
  for(let i=0;i<40;i++){
    let s=null;
    try{s=await pass()}catch(e){say('\\nnetwork hiccup: '+e+'\\nretrying...\\n');await new Promise(r=>setTimeout(r,4000));continue}
    if(!s){say('\\n(building the player list - continuing)\\n');await new Promise(r=>setTimeout(r,1500));continue}
    fill.style.width=(100*s.have/Math.max(1,s.total)).toFixed(1)+'%';
    sub.textContent=s.have.toLocaleString()+' of '+s.total.toLocaleString()+' players done';
    if(s.left<=0){sub.textContent='Done - '+s.total.toLocaleString()+' players.';dl.hidden=false;return}
    if(s.left===stalled){say('\\nno progress on that pass - stopping.\\n');dl.hidden=false;return}
    stalled=s.left;
    say('\\n--- next pass ---\\n');
  }
  sub.textContent='Stopped after 40 passes - reopen this page to carry on.';dl.hidden=false;
})();
</script>`;
    return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  }

  const gamesArg = url.searchParams.get('games');
  if (gamesArg === 'status') {
    const st = await readGames();
    const have = st.ids.filter(id => st.games[id] != null).length;
    return json({ players: st.ids.length, withGames: have,
                  remaining: Math.max(0, st.ids.length - have),
                  listBuilding: st.building ? st.building.ids.length : null,
                  updated: st.updated ? new Date(st.updated).toISOString() : null });
  }

  if (gamesArg === '1') {
    const LIMIT = Math.min(850, Math.max(25, parseInt(url.searchParams.get('limit') || '800', 10) || 800));
    const { readable, writable } = new TransformStream();
    const w = writable.getWriter();
    const enc = new TextEncoder();
    const send = t => w.write(enc.encode(t));

    (async () => {
      try {
        const store = await readGames();

        if (!store.ids.length || url.searchParams.get('rebuild') === '1') {
          // Built a chunk at a time and parked in KV between calls. A full
          // list is a couple of minutes of paging, which is longer than a
          // scheduled run gets, so it has to survive being stopped part way.
          if (url.searchParams.get('rebuild') === '1') store.building = null;
          const part = store.building || { ids: [], before: 0 };
          await send(`building the ${sport} ${season} player list (${part.ids.length} so far)...\n`);

          let finished = false;
          for (let i = 0; i < LIST_CHUNK_PAGES; i++) {
            if (i) await sleep(GAP_MS);
            const rows = rowsOf(await rsGet(
              `https://web.realapp.com/userpassshop/${sport}/season/${season}/entity/player/section/earningstotal?before=${part.before}`, auth));
            for (const r of rows) if (r && r.id != null) part.ids.push(String(r.id));
            part.before += PAGE;
            await send(`  ${part.ids.length} players\n`);
            if (rows.length < PAGE) { finished = true; break; }
            if (part.before >= LIST_MAX_PAGES * PAGE) { finished = true; break; }
          }

          if (finished) {
            store.ids = part.ids;
            store.building = null;
            if (url.searchParams.get('rebuild') === '1') store.games = {};
            await env.RATEBOARD_KV.put(GAMES_KEY, JSON.stringify(store));
            await send(`player list: ${part.ids.length}\n`);
            await send(`list saved - collecting starts on the next pass.\n`);
          } else {
            store.building = part;
            await env.RATEBOARD_KV.put(GAMES_KEY, JSON.stringify(store));
            await send(`${part.ids.length} players so far - continuing on the next pass.\n`);
          }
          await w.close();
          return;
        }

        const missing = store.ids.filter(id => store.games[id] == null).slice(0, LIMIT);
        if (!missing.length) {
          await send(`nothing left to collect - all ${store.ids.length} players have a games figure.\n`);
          await send(`##STATE ${store.ids.length} ${store.ids.length} 0\n`);
          await w.close();
          return;
        }
        await send(`collecting games played for ${missing.length} of ${store.ids.length} players...\n`);

        let done = 0, blank = 0;
        for (const id of missing) {
          try {
            const d = await rsGet(
              `https://web.realapp.com/players/${id}/sport/${sport}/seasonfeed?limit=1&season=${season}&view=recent&viewFrame=default`, auth);
            const g = d && d.statsInfo && d.statsInfo.games;
            store.games[id] = (g == null ? 0 : Number(g) || 0);
            if (g == null) blank++;
          } catch (e) {
            // Leave this one unset so the next run retries it.
          }
          done++;
          if (done % 10 === 0) {
            store.updated = Date.now();
            await env.RATEBOARD_KV.put(GAMES_KEY, JSON.stringify(store));
            await send(`  ${done} / ${missing.length}\n`);
          }
          await sleep(80);
        }
        store.updated = Date.now();
        await env.RATEBOARD_KV.put(GAMES_KEY, JSON.stringify(store));

        const have = store.ids.filter(id => store.games[id] != null).length;
        const left = store.ids.length - have;
        await send(`\ncollected ${done} this run${blank ? ` (${blank} had no stats line)` : ''}.\n`);
        await send(left > 0
          ? `${have} of ${store.ids.length} players done - ${left} to go.\n`
          : `all ${store.ids.length} players have a games figure. The CSV will include it now.\n`);
        await send(`##STATE ${have} ${store.ids.length} ${left}\n`);
      } catch (e) {
        await send(`\nstopped: ${String((e && e.message) || e).replace(/\n/g, ' ')}\n`);
      }
      await w.close();
    })();

    return new Response(readable, {
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }
    });
  }

  // ?preview=1 — the top 20 by rax, rendered in the browser rather than
  // downloaded, as a quick check that the columns line up before pulling the
  // whole season. Owners/followers here come from each player's own screen,
  // which is also a cross-check on the purchases figure in the big list.
  if (url.searchParams.get('preview') === '1') {
    try {
      const store = await readGames();
      const rows = rowsOf(await rsGet(page(0), auth)).slice(0, 20);
      const out = [];
      for (const r of rows) {
        let owners = '', followers = '';
        try {
          const d = await rsGet(`https://web.realapp.com/players/${r.id}/sport/${sport}`, auth);
          owners = (d && d.player && d.player.passCount) || '';
          followers = (d && d.player && d.player.followCount) || '';
        } catch (e) {}
        out.push({ player: r.label || '', rax: r.value, owners, followers,
                   gamesPlayed: store.games[String(r.id)] == null ? null : store.games[String(r.id)],
                   playerId: r.id });
        await sleep(80);
      }
      return json({ sport, season, topByRax: out,
                    gamesCollected: store.ids.filter(id => store.games[id] != null).length,
                    playersKnown: store.ids.length });
    } catch (e) { return json({ error: String((e && e.message) || e) }, 502); }
  }

  // ?combined=1&format=csv — one row per player with BOTH numbers.
  // Purchases are collected first into a lookup, then the earnings walk streams
  // rows as it goes, joined on player id. The purchases pass writes a progress
  // line per page so the connection never sits silent long enough to be cut.
  if (url.searchParams.get('combined') === '1') {
    const { readable, writable } = new TransformStream();
    const w = writable.getWriter();
    const enc = new TextEncoder();
    const send = t => w.write(enc.encode(t));
    const cell = v => {
      const t = v == null ? '' : String(v);
      return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    const walk = async (sec, onPage) => {
      let before = 0;
      for (let i = 0; i < ALL_MAX_PAGES; i++) {
        if (i) await sleep(GAP_MS);
        const rows = rowsOf(await rsGet(
          `https://web.realapp.com/userpassshop/${sport}/season/${season}/entity/player/section/${sec}?before=${before}`, auth));
        await onPage(rows);
        before += PAGE;
        if (rows.length < PAGE) break;
      }
    };

    (async () => {
      const purchases = new Map();
      try {
        await send(`# building ${sport} ${season}: purchases first, then earnings\n`);
        let seen = 0;
        await walk('hotseason', async rows => {
          for (const r of rows) purchases.set(r.id, r.value);
          seen += rows.length;
          await send(`# purchases collected: ${seen}\n`);
        });

        const gs = (await readGames()).games || {};
        await send(['rank', 'player', 'rax', 'purchases', 'gamesPlayed', 'playerId', 'teamId',
                    'jersey', 'firstName', 'lastName', 'sport', 'season'].join(',') + '\n');
        let n = 0;
        await walk('earningstotal', async rows => {
          for (const r of rows) {
            n++;
            const e = r.entity || {};
            await send([n, r.label || '', r.value, purchases.has(r.id) ? purchases.get(r.id) : '',
                        gs[String(r.id)] == null ? '' : gs[String(r.id)],
                        r.id, e.teamId, e.jersey, e.firstName, e.lastName, r.sport, season]
                       .map(cell).join(',') + '\n');
          }
        });
        await send(`# done: ${n} players, ${purchases.size} with a purchases figure\n`);
      } catch (e) {
        await send(`# stopped: ${String((e && e.message) || e).replace(/\n/g, ' ')}\n`);
      }
      await w.close();
    })();

    return new Response(readable, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="${sport}-${season}-rax-and-purchases.csv"`,
        'cache-control': 'no-store'
      }
    });
  }

  // ?all=1&format=csv streams: a season runs to thousands of players and the
  // pages have to be spaced out, so waiting for the whole walk before replying
  // would time out. Instead the response opens immediately and each page is
  // written as it arrives, and the browser saves it as it goes.
  if (url.searchParams.get('all') === '1' && url.searchParams.get('format') === 'csv') {
    const { readable, writable } = new TransformStream();
    const w = writable.getWriter();
    const enc = new TextEncoder();
    const cell = v => {
      const t = v == null ? '' : String(v);
      return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    const COLS = ['rank', 'player', 'rax', 'playerId', 'teamId', 'jersey', 'firstName', 'lastName', 'sport', 'season'];

    (async () => {
      let n = 0, before = 0;
      try {
        await w.write(enc.encode(COLS.join(',') + '\n'));
        for (let i = 0; i < ALL_MAX_PAGES; i++) {
          if (i) await sleep(GAP_MS);
          const rows = rowsOf(await rsGet(page(before), auth));
          for (const r of rows) {
            n++;
            const e = r.entity || {};
            await w.write(enc.encode([
              n, r.label || '', r.value, r.id, e.teamId, e.jersey,
              e.firstName, e.lastName, r.sport, season
            ].map(cell).join(',') + '\n'));
          }
          before += PAGE;
          if (rows.length < PAGE) break;
        }
      } catch (e) {
        // Partial file beats no file — say where it stopped, in the file.
        await w.write(enc.encode(`# stopped after ${n} players: ${String((e && e.message) || e).replace(/\n/g, ' ')}\n`));
      }
      await w.close();
    })();

    return new Response(readable, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="${sport}-${season}-rax.csv"`,
        'cache-control': 'no-store'
      }
    });
  }

  // ?all=1 without csv still walks in one go, for a quick look in the browser.
  const start = Math.max(0, parseInt(url.searchParams.get('start') || '0', 10));
  const wantsAll = url.searchParams.get('all') === '1';
  const out = [];
  let next = start, done = false;
  const limit = wantsAll ? ALL_MAX_PAGES : CHUNK_PAGES;
  try {
    for (let i = 0; i < limit; i++) {
      if (i) await sleep(GAP_MS);
      const rows = rowsOf(await rsGet(page(next), auth));
      out.push(...rows);
      next += PAGE;
      if (rows.length < PAGE) { done = true; break; }
    }
  } catch (e) {
    return json({ error: String((e && e.message) || e), got: out.length, nextStart: next }, 502);
  }

  if (url.searchParams.get('format') === 'csv') {
    const cell = v => {
      const s = v == null ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    // Flatten the useful bits of each row: the leaderboard nests the player
    // under `entity`, and everything else on the row is chrome.
    const rows = out.map(r => ({
      player:    r.label || '',
      rax:       r.value,
      playerId:  r.id,
      teamId:    r.entity && r.entity.teamId,
      jersey:    r.entity && r.entity.jersey,
      firstName: r.entity && r.entity.firstName,
      lastName:  r.entity && r.entity.lastName,
      sport:     r.sport,
      season
    }));
    const cols = Object.keys(rows[0] || { player: '', rax: '' });
    const csv = [cols.join(',')]
      .concat(rows.map(r => cols.map(c => cell(r[c])).join(',')))
      .join('\n');
    return new Response(csv, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="${sport}-${season}-${section}.csv"`
      }
    });
  }

  return json({ sport, season, section, count: out.length, done, nextStart: done ? null : next, players: out });
}


/* ---- the front door ------------------------------------------------------
   Three kinds of request, sorted before anything touches the database:

   Reads the page makes for members - game logs, pack data, golf, the rax
   shift and historical tabs. Answered from the edge cache when a copy is
   fresh, so a few thousand people opening Pack data at once cost one database
   query per location instead of one each. Misses are rate limited per address.

   The collector's calls. The cron Worker holds no credentials by design, so
   these stay open, but they are capped at a pace a little above the one-a-
   minute it actually runs at - nobody can use them to hammer Real's API.

   Everything else - rescoring, requeueing, wiping, crawling, probes - needs an
   admin session. These used to be open to anyone who knew the address. */
const READS = {
  gamelog: { query: 1800, top: 1800, seasons: 1800, facets: 1800 },   // 30 min, shared copies (OTD opened to every member, 2026-11-12)   // facets: the team, conference and position lists (members with game data were getting none)
  plays:   { board: 3600, player: 1800, seasons: 1800, tagboard: 3600, progress: 120 },   // pack data: rebuilt at most hourly
  golf:    { seasons: 1800, tournaments: 1800, allevents: 1800, board: 1800 },
  earn:    { shift: 900 },
  hist:    { board: 1800, progress: 300 },
  restat:  { progress: 300 },
  statavg: { '1': 900 },
  market:  { status: 60, view: 120, listings: 120 }
};
// Flags that turn a read into a rebuild or a wipe.
const WRITE_FLAGS = ['reset', 'rebuild', 'clear', 'fresh', 'again', 'recrawl', 'fill', 'all'];
// What the cron Worker calls: queue=next, then one of these for the phase it
// was handed.
const COLLECTOR = [['queue', 'next'], ['games', '1'], ['gamelog', '1'], ['gamelog', 'rax'],
                   ['gamelog', 'zerofill'], ['conf', '1'], ['owners', '1'], ['ownertop', '1']];

const RESP_DDL = `CREATE TABLE IF NOT EXISTS resp_cache (
  k TEXT PRIMARY KEY, body TEXT NOT NULL, ts INTEGER NOT NULL, ctype TEXT)`;

function readTtl(url) {
  if (WRITE_FLAGS.some(f => url.searchParams.get(f))) return 0;
  for (const [k, vals] of Object.entries(READS)) {
    const v = url.searchParams.get(k);
    if (v != null && vals[v]) return vals[v];
  }
  return 0;
}

function isCollector(url) {
  return COLLECTOR.some(([k, v]) => url.searchParams.get(k) === v);
}

/* ---- who may see market data -------------------------------------------
   Market data is private: the admin, plus accounts the admin has granted it
   to on /market. Everything market a member can do - read a season, read
   one player's listings, star players - checks this first, before the edge
   cache, so a cached copy is only ever handed to someone allowed it. */
const MACCESS_DDL = `CREATE TABLE IF NOT EXISTS market_access (key TEXT PRIMARY KEY, grantedAt INTEGER, grantedBy TEXT)`;
const MFAVS_DDL = `CREATE TABLE IF NOT EXISTS market_favs (key TEXT NOT NULL, sport TEXT NOT NULL,
  season INTEGER NOT NULL, playerId INTEGER NOT NULL, player TEXT, at INTEGER,
  PRIMARY KEY (key, sport, season, playerId))`;
const MARKET_MEMBER = ['view', 'listings', 'status', 'me', 'fav', 'favs'];
async function marketWho(env, request) {
  const who = await sessionKey(env, request);
  if (!who) return { who: null, admin: false, ok: false };
  const admin = ADMINS.includes(who.toLowerCase());
  let ok = admin;
  if (!ok) {
    try {
      await env.RATEBOARD_DB.prepare(MACCESS_DDL).run();
      ok = !!(await env.RATEBOARD_DB.prepare('SELECT 1 AS x FROM market_access WHERE key=?').bind(who).first());
    } catch (e) {}
  }
  return { who, admin, ok };
}
async function marketMember(env, url, who, waitUntil) {
  const db = env.RATEBOARD_DB, mk = url.searchParams.get('market');
  await db.prepare(MFAVS_DDL).run();
  if (mk === 'fav') {
    const sp = String(url.searchParams.get('sport') || ''), se = Number(url.searchParams.get('season'));
    const pid = Number(url.searchParams.get('playerId'));
    if (!MARKET_LIST[sp] || !Number.isFinite(se) || !Number.isFinite(pid)) return json({ error: 'bad player' }, 400);
    if (url.searchParams.get('on') === '0') {
      await db.prepare('DELETE FROM market_favs WHERE key=? AND sport=? AND season=? AND playerId=?').bind(who, sp, se, pid).run();
    } else {
      const n = await db.prepare('SELECT COUNT(*) AS n FROM market_favs WHERE key=?').bind(who).first();
      if (n && n.n >= 500) return json({ error: 'favourites are full (500)' }, 400);
      await db.prepare(`INSERT INTO market_favs (key, sport, season, playerId, player, at) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT DO NOTHING`).bind(who, sp, se, pid, String(url.searchParams.get('player') || '').slice(0, 80) || null, Date.now()).run();
    }
    return json({ ok: true });
  }
  // favs: the starred players with their market rows, across every sport.
  const favs = (await db.prepare('SELECT sport, season, playerId, player FROM market_favs WHERE key=? ORDER BY at')
    .bind(who).all()).results || [];
  const groups = new Map();
  for (const f of favs) { const k = `${f.sport}:${f.season}`; (groups.get(k) || groups.set(k, []).get(k)).push(f.playerId); }
  // Read from each season's saved view rather than regrouping the listings.
  const out = [], rarity = {};
  for (const [k, pids] of groups) {
    const [sp, se] = k.split(':');
    let v = null;
    try { v = await marketView(env, waitUntil, sp, Number(se)); } catch (e) { v = null; }
    const by = new Map(((v && v.rows) || []).map(r => [Number(r.playerId), r]));
    for (const pid of pids) {
      const p = by.get(Number(pid)) || { sport: sp, season: Number(se), playerId: pid, n: 0, bids: 0, rating: 0, rar: {}, ppr: null,
        player: (favs.find(f => f.sport === sp && Number(f.season) === Number(se) && f.playerId === pid) || {}).player || null };
      for (const [rk, x] of Object.entries(p.rar || {})) {
        const t = rarity[rk] || (rarity[rk] = { n: 0, minBuy: null });
        t.n += x.n || 0; if (x.minBuy != null && (t.minBuy == null || x.minBuy < t.minBuy)) t.minBuy = x.minBuy;
      }
      out.push(p);
    }
  }
  return json({ favs: favs.map(f => `${f.sport}:${f.season}:${f.playerId}`), rows: out, rarity,
                listings: out.reduce((a, r) => a + r.n, 0), players: out.length });
}


/* ---- game data: saved player tables ---------------------------------------
   One row per player for a sport-season - games, rax, rating, averages and
   owners - built from the game log once and kept in KV. A season still being
   played is rebuilt every 12 hours (after the morning sweep), a finished one
   once a week (only its owner counts still move). A stale copy is served while
   one request rebuilds it in the background. */
const GL_LIVE = new Set(['nba:2027', 'ncaam:2027', 'nfl:2026', 'ncaaf:2026', 'nhl:2026', 'soccer:2026', 'golf:2026', 'wnba:2026', 'ufc:2023']);
async function glSnapBuild(env, db, sp, se) {
  const day = async (extra) => {
    try { const r = await db.prepare(`SELECT MAX(day) AS d FROM owners WHERE sport=? AND season=?${extra}`).bind(sp, se).first();
      return r && /^\d{4}-\d{2}-\d{2}$/.test(String(r.d || '')) ? String(r.d) : null; } catch (e) { return null; }
  };
  const now = await day(''), wk = await day(" AND day <= date('now', '-7 day')");
  const own = d => d ? `(SELECT ow.owners FROM owners ow WHERE ow.sport = gamelog.sport AND ow.season = gamelog.season
      AND ow.playerId = gamelog.playerId AND ow.day = '${d}')` : 'NULL';
  const r = await db.prepare(`
    SELECT playerId, sport, season, MAX(player) AS player, MAX(CASE WHEN seasonType = 'allstar' THEN NULL ELSE team END) AS team, MAX(CASE WHEN seasonType = 'allstar' THEN NULL ELSE conference END) AS conference, COUNT(DISTINCT CASE WHEN pl = 1 THEN day END) AS games,
           ${own(now)} AS owners, ${own(wk)} AS ownersWeekAgo, ${own(now)} - ${own(wk)} AS ownersChange,
           SUM(raxd) AS rax, COALESCE(ROUND(SUM(raxd) * 1.0 / NULLIF(COUNT(DISTINCT CASE WHEN pl = 1 THEN day END), 0), 2), 0) AS raxPerGame, MAX(raxd) AS bestRax,
           ROUND(SUM(rating), 2) AS rating, COALESCE(ROUND(SUM(rating) / NULLIF(COUNT(DISTINCT CASE WHEN pl = 1 THEN day END), 0), 2), 0) AS ratingPerGame,
           ROUND(AVG(CASE WHEN pl = 1 THEN min END), 1) AS min, ROUND(AVG(CASE WHEN pl = 1 THEN pts END), 1) AS pts, ROUND(AVG(CASE WHEN pl = 1 THEN reb END), 1) AS reb,
           ROUND(AVG(CASE WHEN pl = 1 THEN ast END), 1) AS ast, ROUND(AVG(CASE WHEN pl = 1 THEN stl END), 1) AS stl, ROUND(AVG(CASE WHEN pl = 1 THEN blk END), 1) AS blk,
           ROUND(AVG(CASE WHEN pl = 1 THEN tov END), 1) AS tov, ROUND(AVG(CASE WHEN pl = 1 THEN fantasyPts END), 1) AS fantasyPts
      FROM (SELECT gamelog.*, ${PLAYED_SQL} AS pl, CASE WHEN ROW_NUMBER() OVER (PARTITION BY playerId, day ORDER BY COALESCE(rax, 0) DESC, gameId) = 1 THEN rax ELSE 0 END AS raxd
              FROM gamelog WHERE sport = ? AND season = ? AND COALESCE(seasonType, 'regularseason') <> 'preseason') AS gamelog
     GROUP BY playerId, sport, season`).bind(sp, se).all();   // a doubleheader day is one claim: its rax once (2026-11-25)
  return (r && r.results) || [];
}
/* Each season's player table kept in memory (2026-11-13): every "by player"
   OTD search read and parsed every season's saved table again - dozens of
   big tables per search - which is what kept running the server out of
   memory. Now parsed once and re-read at most once a minute. */
const GLSNAP_MEM = new Map(), GLSNAP_BUSY = { n: 0 };
async function glSnap(env, db, sp, se, waitUntil) {
  const job = `${sp}:${se}`, KEY = 'glsnap_v1_' + job, LOCK = 'glsnap_lock_' + job;
  let c = null;
  const mem = GLSNAP_MEM.get(job);
  if (mem && Date.now() - mem.read < 60000) c = mem.c;
  else { try { c = JSON.parse((await env.RATEBOARD_KV.get(KEY)) || 'null'); } catch (e) {} if (c) GLSNAP_MEM.set(job, { c, read: Date.now() }); }
  const save = async () => {
    const rows = await glSnapBuild(env, db, sp, se);
    try { await env.RATEBOARD_KV.put(KEY, JSON.stringify({ at: Date.now(), rows })); } catch (e) {}
    try { await env.RATEBOARD_KV.delete(LOCK); } catch (e) {}
    return rows;
  };
  if (c && c.rows) {
    /* Spring training and other preseason games left out (2026-11-25: Semien's 2023 read 200 games - 162 + 17
       postseason + 21 spring training, which earn no rax). Tables saved before that are rebuilt in the background.
       2026-12-24: and games a basketball player sat out (lib/played.js). */
    const age = c.at < 1798143472292 ? Infinity : Date.now() - c.at, ttl = GL_LIVE.has(job) ? 3 * 3600000 : 7 * 86400000;   // live seasons: 3 hours (was 12), and dropped when a rax pass finishes
    if (age > ttl && waitUntil && GLSNAP_BUSY.n < 2) {   // two rebuilds at a time per process, so a wave of stale seasons doesn't swamp the database
      let locked = null; try { locked = await env.RATEBOARD_KV.get(LOCK); } catch (e) {}
      if (!locked) {
        try { await env.RATEBOARD_KV.put(LOCK, '1', { expirationTtl: 600 }); } catch (e) {}
        GLSNAP_BUSY.n++; waitUntil(save().catch(() => {}).finally(() => { GLSNAP_BUSY.n--; }));
      }
    }
    return c.rows;
  }
  return await save();
}

/* ---- market view snapshots ------------------------------------------------
   Grouping a season's listings and adding each player's rax is dozens of
   queries for the big seasons, and every /market visit (favourites included)
   was running them while the pull was writing to the same table. Each season's
   view is now built once and kept in KV; a copy is served straight away and
   rebuilt in the background, by one request, once it is 20 minutes old or the
   season has been pulled again since. */
const MSNAP_FRESH_MS = 20 * 60000;
async function buildMarketView(env, sport, season) {
  const db = env.RATEBOARD_DB;
  await db.prepare(MARKET_DDL).run();
  await marketTeamReady(db);
  const nowIso = new Date().toISOString();
      const seasons = [];
      const { rows, by } = await marketAgg(db, sport, Number(season), nowIso, null);
      const tot = rows.reduce((a, r) => a + r.n, 0);
      const rarity = {};
      for (const r of rows) {
        const x = rarity[r.rarity] || (rarity[r.rarity] = { n: 0, minBuy: null });
        x.n += r.n;
        if (r.minBuy != null && (x.minBuy == null || r.minBuy < x.minBuy)) x.minBuy = r.minBuy;
      }
      let snap = null;
      try { await db.prepare(MSEAS_DDL).run();
        snap = await db.prepare('SELECT doneAt FROM market_seasons WHERE job=?').bind(`${sport}:${Number(season)}`).first(); } catch (e) {}
      const meta = snap && snap.doneAt ? { seen: snap.doneAt }
        : seasons.find(x => x.sport === sport && Number(x.season) === Number(season));
      return { sport, season, listings: tot, players: by.size, rarity,
                    pulledAt: meta && meta.seen ? new Date(meta.seen).toISOString() : null,
                    seasons, rows: [...by.values()].map(p => {
                      p.ppr = p.pprN ? Math.round(p.pprSum / p.pprN * 1000) / 1000 : null;
                      delete p.pprSum; delete p.pprN; return p;
                    }).sort((a, b) => b.n - a.n) };
}
async function marketView(env, waitUntil, sport, season) {
  const db = env.RATEBOARD_DB, job = `${sport}:${Number(season)}`, KEY = (sport === 'ufc' ? 'msnap_v2_' : 'msnap_v3_') + job, LOCK = 'msnap_lock_' + job;
  let c = null;
  try { c = JSON.parse((await env.RATEBOARD_KV.get(KEY)) || 'null'); } catch (e) {}
  let doneAt = 0;
  try { await db.prepare(MSEAS_DDL).run();
    const r = await db.prepare('SELECT doneAt FROM market_seasons WHERE job=?').bind(job).first();
    doneAt = Number(r && r.doneAt) || 0; } catch (e) {}
  const save = async () => {
    const body = await buildMarketView(env, sport, Number(season));
    try { await env.RATEBOARD_KV.put(KEY, JSON.stringify({ at: Date.now(), body })); } catch (e) {}
    try { await env.RATEBOARD_KV.delete(LOCK); } catch (e) {}
    return body;
  };
  if (c && c.body) {
    const stale = Date.now() - c.at > MSNAP_FRESH_MS || (doneAt && doneAt > c.at);
    if (stale && waitUntil) {
      let locked = null; try { locked = await env.RATEBOARD_KV.get(LOCK); } catch (e) {}
      if (!locked) {
        try { await env.RATEBOARD_KV.put(LOCK, '1', { expirationTtl: 300 }); } catch (e) {}
        waitUntil(save().catch(() => {}));
      }
    }
    return Object.assign({}, c.body, { snapshotAt: new Date(c.at).toISOString() });
  }
  return await save();
}

/* ---- pack data snapshots -------------------------------------------------
   Building one season's pack data board is a heavy read (5 to 50 seconds of
   database time). With pack data open to everyone, every visit was building
   it again, which is what kept overloading the database. Now each season is
   built once, saved here, and everyone is handed the saved copy, filtered on
   the spot. A copy older than six hours is rebuilt in the background by one
   request while everyone else keeps getting the old one. */
const PACKSNAP_DDL = `CREATE TABLE IF NOT EXISTS pack_snap (sport TEXT, season INTEGER, body TEXT,
  at INTEGER, building INTEGER, PRIMARY KEY (sport, season))`;
const PACKSNAP_FRESH_MS = 6 * 3600000;
async function buildPackSeason(db, sport, season) {
  const pr = { sport, season: Number(season) };
  const q = '', minPlays = 1, rows = [];
    const r = await db.prepare(
      `WITH credited AS (${CREDITED})
       SELECT pid AS playerId, MAX(pname) AS player, MAX(season) AS season,
              COUNT(*) AS plays,
              SUM(CASE WHEN rarity = 7 THEN 1 ELSE 0 END) AS iconic,
              SUM(CASE WHEN rarity = 6 THEN 1 ELSE 0 END) AS mystic,
              SUM(CASE WHEN rarity = 5 THEN 1 ELSE 0 END) AS legendary,
              SUM(CASE WHEN rarity = 4 THEN 1 ELSE 0 END) AS epic,
              ROUND(AVG(value), 2) AS avgRating, ROUND(MAX(value), 1) AS bestRating
         FROM credited
        WHERE pname IS NOT NULL AND (?3 = '' OR pname LIKE ?4)
        GROUP BY pid HAVING COUNT(*) >= ?5
        ORDER BY plays DESC LIMIT 4000`)
      .bind(pr.sport, pr.season, q, `%${q}%`, minPlays).all();
    const got = r.results || [];

    // Season earnings and the latest owner count, both from the game log
    // side of the house rather than the play feed.
    const extra = new Map();
    try {
      const e = await db.prepare(
        /* The owner count used to be a correlated subquery, which meant
           one index seek per player - seven thousand of them for a CFB
           season, and the reason loading several seasons at once blew
           through D1's CPU limit. One windowed pass does the same job. */
        /* Owners from the latest daily snapshot only: one indexed lookup of
           the newest day, rather than ranking every day of every player. */
        `WITH latest AS (
           SELECT playerId, owners FROM owners
            WHERE sport=?1 AND season=?2
              AND day = (SELECT MAX(day) FROM owners WHERE sport=?1 AND season=?2))
         SELECT g.playerId AS playerId, SUM(g.rax) AS earnings,
                MAX(g.team) AS team, l.owners AS owners
           FROM gamelog g LEFT JOIN latest l ON l.playerId = g.playerId
          WHERE g.sport=?1 AND g.season=?2
            AND g.seasonType IN (${seasonTypeSql(pr.sport)})
          GROUP BY g.playerId`).bind(pr.sport, pr.season).all();
      for (const x of (e.results || [])) extra.set(Number(x.playerId), x);
    } catch (err) {}
    for (const x of got) {
      const ex = extra.get(Number(x.playerId));
      x.sport = pr.sport;
      x.season = pr.season;
      x.earnings = ex ? Number(ex.earnings) || 0 : null;
      x.owners = ex && ex.owners != null ? Number(ex.owners) : null;
      x.team = ex ? ex.team : null;
      rows.push(x);
    }

  return rows;
}
/* Kept in memory per worker for 2 minutes (2026-11-09, Pack data opened to
   everyone): a crowd loading the same season reads its saved copy once. */
const PACK_MEM = new Map();
async function packSeasonRows(db, sport, season, waitUntil) {
  const mk = `${sport}:${season}`, m = PACK_MEM.get(mk);
  if (m && Date.now() - m.at < 120000) return m.rows;
  const rows = await packSeasonRows0(db, sport, season, waitUntil);
  if (Array.isArray(rows) && rows.length) { PACK_MEM.set(mk, { at: Date.now(), rows }); if (PACK_MEM.size > 40) PACK_MEM.delete(PACK_MEM.keys().next().value); }
  return rows;
}
async function packSeasonRows0(db, sport, season, waitUntil) {
  await db.prepare(PACKSNAP_DDL).run();
  const row = await db.prepare('SELECT body, at, building FROM pack_snap WHERE sport=? AND season=?').bind(sport, Number(season)).first();
  const now = Date.now();
  // Claim the (re)build: whoever moves `building` first does it; a claim
  // older than five minutes counts as abandoned.
  const claim = async () => {
    const c = await db.prepare(`INSERT INTO pack_snap (sport, season, body, at, building) VALUES (?, ?, NULL, 0, ?)
      ON CONFLICT(sport, season) DO UPDATE SET building=excluded.building
      WHERE pack_snap.building IS NULL OR pack_snap.building < ?`).bind(sport, Number(season), now, now - 300000).run();
    return !!(c.meta && c.meta.changes);
  };
  const build = async () => {
    try {
      const rows = await buildPackSeason(db, sport, season);
      await db.prepare('UPDATE pack_snap SET body=?, at=?, building=NULL WHERE sport=? AND season=?')
        .bind(JSON.stringify(rows), Date.now(), sport, Number(season)).run();
      return rows;
    } catch (e) {
      /* A build that fails (usually the database's CPU limit, which resets
         the whole database) is not retried for six hours. Retrying on the
         next visit is what kept the database overloaded. */
      try { await db.prepare('UPDATE pack_snap SET building=? WHERE sport=? AND season=?')
        .bind(Date.now() + 6 * 3600000, sport, Number(season)).run(); } catch (e2) {}
      throw e;
    }
  };
  if (row && row.body) {
    // Rebuilt only when a plays lap marked it stale (at = 0); finished seasons stay as saved.
    if (Number(row.at) === 0 && await claim()) {
      const job = build().catch(() => null);
      try { waitUntil ? waitUntil(job) : await job; } catch (e) { await job; }
    }
    return JSON.parse(row.body);
  }
  // No copy yet: one request builds it, the rest are asked to come back.
  if (await claim()) return await build();
  const err = new Error(row && Number(row.building) > now
    ? 'Pack data for this season is too heavy to build right now - it will be tried again later.'
    : 'Pack data for this season is being prepared - try again in a minute.');
  err.building = true;
  throw err;
}

/* The market account's spare time (Dennis, 2026-11-04): it pulls the market
   only when someone queues a season or a player. The rest of the time, every
   tick, it helps the collector with game data - the first of the queue's
   front seasons (EXTRA_JOBS) still missing game logs or rax - working that
   season's player list from the far end, so it never asks for the same
   player as the main account. */
const GAP_PER_TICK = 30;
async function marketBusy(env) {
  try { const st = JSON.parse((await env.RATEBOARD_KV.get(MARKET_KEY)) || '{}') || {}; if (st.cur) return true; } catch (e) {}
  try { const r = await env.RATEBOARD_DB.prepare('SELECT 1 AS x FROM market_seasons WHERE front IS NOT NULL LIMIT 1').first(); if (r) return true; } catch (e) {}
  return false;
}
/* The market account on performances only (Dennis, 2026-11-09): every season in
   PERF_QUEUE (NFL first, for the Tag finder), 40 players a call, twice a
   minute. No marketplace pulls and no game-log help until it's all in; then
   perf_all_done_v1 is set and the account goes back to its usual work. */
async function perfOnly(env) { try { return !(await env.RATEBOARD_KV.get('perf_all_done_v1')); } catch (e) { return true; } }
async function perfMarketTick(ctx) {
  // On the board account since 2026-11-13 (Dennis): account 2 does bulk-rating auctions only.
  const env0 = ctx.env, alt = env0.RS_AUTH_TOKEN;
  if (!alt || !(await perfOnly(env0)) || await jobOverBudget(env0)) return;
  const env = new Proxy(env0, { get: (t, k) => k === 'RS_AUTH_TOKEN' ? alt : t[k] });
  const origin = new URL(ctx.request.url).origin;
  for (let round = 0; round < 2; round++) {
    let job = null;
    for (const x of PERF_QUEUE) { let fin = null; try { fin = await env0.RATEBOARD_KV.get(perfDoneKey(x.sport, x.season)); } catch (e) {} if (!fin) { job = x; break; } }
    if (!job) { try { await env0.RATEBOARD_KV.put('perf_all_done_v1', String(Date.now())); } catch (e) {} return; }
    try { await handleGet({ request: new Request(`${origin}/api/rax?perf=collect&sport=${job.sport}&season=${job.season}&limit=40`), env, waitUntil: ctx.waitUntil }); } catch (e) {}
    if (round === 0) await new Promise(r => setTimeout(r, 2000));
  }
}
/* Main collection on the bot account while the game-data account is held off by Real (Dennis, 2026-12-02: "switch some
   stuff pulled from the game data account to other accounts to get stuff moving"). Only while the main queue is resting
   on a 429; one bounded slice a minute, current seasons only, and it rests on its own 429 (botlane_hold) without
   touching the main account's pacing. */
const BOT_MAIN_JOBS = 'nba:2027,ncaam:2027,nhl:2026,nfl:2026,ncaaf:2026,golf:2026,soccer:2026,ufc:2023';
/* 2016 golf packs (Dennis, 2026-12-04: "pull the data of the last 2-3k 2016 packs and store the contents for all
   the cards and their rarities ... keep the iconic and mystic ones"). Real's pack feed for golf 2016 (newest first,
   25 a page, paged by offset) gives each opened pack; /collectingpacks/{id}/cards gives its cards. Stored: the
   pack (id, kind, price, when) and every card (rarity, value, play or performance, player, tags, mint, tournament,
   round, hole). Nothing about who opened it. Bot account, every minute: 2 feed pages until 3,000 packs are listed,
   then the newest 2 pages every 30 minutes; and the cards of up to 12 packs. */
const G16_DDL = [
  `CREATE TABLE IF NOT EXISTS g16_packs (packId INTEGER PRIMARY KEY, sport TEXT, season INTEGER, kind TEXT, label TEXT, cost INTEGER, openedAt TEXT, cards INTEGER, best INTEGER, total REAL, readAt INTEGER, fails INTEGER DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS g16_cards (id INTEGER PRIMARY KEY, packId INTEGER, sport TEXT, season INTEGER, entityType TEXT, entityId INTEGER, rarity INTEGER, value REAL, playerId INTEGER, teamId INTEGER,
     tags TEXT, mint INTEGER, gameId INTEGER, label TEXT, day TEXT, tour TEXT, round INTEGER, hole INTEGER, cat INTEGER, line TEXT, createdAt TEXT)`,
  'CREATE INDEX IF NOT EXISTS g16_cards_pack ON g16_cards (packId)',
  'CREATE INDEX IF NOT EXISTS g16_cards_rar ON g16_cards (rarity)'];
async function g16Lane(ctx) {
  const env = ctx.env, tok = env.RS_SWAP_TOKEN, db = env.RATEBOARD_DB; if (!tok || tok.length < 20 || !db) return;
  const K = 'g16_v1';
  let st = {}; try { st = JSON.parse((await env.RATEBOARD_KV.get(K)) || '{}') || {}; } catch (e) {}
  if (Date.now() - (st.at || 0) < 55000 || (st.hold || 0) > Date.now()) return;
  st.at = Date.now(); await env.RATEBOARD_KV.put(K, JSON.stringify(st));
  for (const d of G16_DDL) { try { await db.prepare(d).run(); } catch (e) {} }
  const TARGET = 3000, out = {};
  try {
    // 1. The feed.
    const have = Number(((await db.prepare('SELECT COUNT(*) AS n FROM g16_packs').first()) || {}).n) || 0;
    let pages = [];
    if (!st.listed && have < TARGET) pages = [st.off || 0, (st.off || 0) + 25];
    else if (Date.now() - (st.newAt || 0) > 30 * 60000) { pages = [0, 25]; st.newAt = Date.now(); }
    let added = 0;
    for (const off of pages) {
      const d = await rsGet(`https://web.realapp.com/collectingpacks/golf/season/2016/shopfeed?before=${off}&type=all`, tok);
      const l = (d && d.feedItems) || [];
      for (const it of l) { if (!it || !it.packId) continue;
        const r = await db.prepare('INSERT OR IGNORE INTO g16_packs (packId, sport, season, kind, label, cost, openedAt) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(Number(it.packId), 'golf', 2016, it.packIdentifer || it.type || null, it.packLabel || null, it.cost == null ? null : Number(it.cost), it.createdAt || null).run();
        added += (r.meta && r.meta.changes) || 0; }
      if (!st.listed && pages[0] === (st.off || 0)) { /* paging the backlog */ }
      if (!d || !d.hasMore || !l.length) { if (!st.listed) st.listed = true; break; }
    }
    if (!st.listed && pages.length && pages[0] === (st.off || 0)) { st.off = (st.off || 0) + 50; if (have + added >= TARGET) st.listed = true; }
    out.added = added;
    // 2. Cards for packs not read yet, newest first.
    const todo = ((await db.prepare('SELECT packId FROM g16_packs WHERE readAt IS NULL AND COALESCE(fails, 0) < 3 ORDER BY packId DESC LIMIT 12').all()).results) || [];
    let read = 0, fails = 0;
    for (const t of todo) {
      let d = null; try { d = await rsGet(`https://web.realapp.com/collectingpacks/${t.packId}/cards`, tok); } catch (e) { fails++; if (/429/.test(String(e && e.message))) { st.hold = Date.now() + 20 * 60000; break; }
        await db.prepare('UPDATE g16_packs SET fails = COALESCE(fails, 0) + 1 WHERE packId=?').bind(t.packId).run(); continue; }
      const cards = (d && d.cards) || [], b = [];
      for (const c of cards) { const ai = c.attributionInfo || {}, lab = String(ai.collectingDisplayLabelOverride || '');
        const rd = /Round (\d+)/.exec(lab), ho = /Hole (\d+)/.exec(lab);
        const line = Array.isArray(ai.statValues) ? ai.statValues.map(v => `${v.label}:${v.value}`).join(' ').slice(0, 300) : null;
        b.push(db.prepare(`INSERT OR REPLACE INTO g16_cards (id, packId, sport, season, entityType, entityId, rarity, value, playerId, teamId, tags, mint, gameId, label, day, tour, round, hole, cat, line, createdAt)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(Number(c.id), Number(t.packId), c.sport || 'golf', Number(c.season) || 2016, c.entityType || null, c.entityId == null ? null : Number(c.entityId),
          c.rarity == null ? null : Number(c.rarity), c.value == null ? null : Math.abs(Number(c.value)), Number(c.playerId || ai.primaryPlayerId || ai.playerId) || null, Number(c.teamId || ai.teamId) || null,
          Array.isArray(c.tagIds) ? c.tagIds.join(',') : null, c.mintNumber == null ? null : Number(c.mintNumber), ai.gameId == null ? null : Number(ai.gameId),
          ai.label || ai.metricLabel || null, ai.day ? String(ai.day).slice(0, 10) : null, ai.tournamentName || null, rd ? Number(rd[1]) : (ai.period == null ? null : Number(ai.period)), ho ? Number(ho[1]) : null,
          c.collectingCategoryId == null ? null : Number(c.collectingCategoryId), line, c.createdAt || null)); }
      const best = cards.reduce((m, c) => Math.max(m, Number(c.rarity) || 0), 0), tot = cards.reduce((m, c) => m + Math.abs(Number(c.value) || 0), 0);
      b.push(db.prepare('UPDATE g16_packs SET cards=?, best=?, total=?, readAt=? WHERE packId=?').bind(cards.length, best, Math.round(tot * 100) / 100, Date.now(), t.packId));
      try { await db.batch(b); read++; } catch (e) { fails++; }
      await sleep(300);
    }
    out.read = read; out.fails = fails;
    const c = (await db.prepare('SELECT COUNT(*) AS n, SUM(CASE WHEN readAt IS NOT NULL THEN 1 ELSE 0 END) AS r FROM g16_packs').first()) || {};
    out.packs = Number(c.n) || 0; out.readPacks = Number(c.r) || 0;
  } catch (e) { out.err = String(e.message || e).slice(0, 200); if (/429/.test(out.err)) st.hold = Date.now() + 20 * 60000; }
  st.last = { at: Date.now(), ...out };
  try { await env.RATEBOARD_KV.put(K, JSON.stringify(st)); } catch (e) {}
}
/* Golf plays lane (2026-12-04): the bot account reads one golf tournament's holes a minute (plays=golfholes), keeps
   the golf tag names and rarities (tagseed once a day, a tag sweep every 30th run) and rates the new plays. */
async function golfHoleLane(ctx) {
  const env0 = ctx.env, alt = env0.RS_SWAP_TOKEN; if (!alt || alt.length < 20) return;
  try { const last = Number(await env0.RATEBOARD_KV.get('golflane_at')) || 0; if (Date.now() - last < 55000) return;
    if (Number(await env0.RATEBOARD_KV.get('golflane_hold')) > Date.now()) return;
    await env0.RATEBOARD_KV.put('golflane_at', String(Date.now()), { expirationTtl: 3600 }); } catch (e) { return; }
  const env = new Proxy(env0, { get: (t, k) => k === 'RS_AUTH_TOKEN' ? alt : t[k] }), o = new URL(ctx.request.url).origin;
  const call = async q => { const r = await handleGet({ request: new Request(`${o}/api/rax?${q}`), env, waitUntil: ctx.waitUntil }); const t = await r.text(); try { return JSON.parse(t); } catch (e) { return null; } };
  const out = {};
  try { if (!(await env0.RATEBOARD_KV.get('golflane_seed'))) { out.seed = await call('plays=tagseed&sport=golf'); await env0.RATEBOARD_KV.put('golflane_seed', '1', { expirationTtl: 86400 }); } } catch (e) {}
  const n = (Number(await env0.RATEBOARD_KV.get('golflane_n').catch(() => 0)) || 0) + 1;
  try { await env0.RATEBOARD_KV.put('golflane_n', String(n)); } catch (e) {}
  if (n % 30 === 0 || n <= 5) { const tiers = ['all', '7', '6', '5', '4']; out.tags = await call(`plays=tags&sport=golf&season=2026&rarity=${tiers[(n <= 5 ? n - 1 : Math.floor(n / 30)) % tiers.length]}`); }
  else {
    const g = out.holes = await call('plays=golfholes');
    if (g && g.fails >= 6) { try { await env0.RATEBOARD_KV.put('golflane_hold', String(Date.now() + 20 * 60000), { expirationTtl: 3600 }); } catch (e) {} }
    if (g && g.season && (g.stored || g.seasonDone)) out.score = await call(`plays=score&sport=golf&season=${g.season}`);
  }
  try { await env0.RATEBOARD_KV.put('golflane_last', JSON.stringify({ at: Date.now(), ...Object.fromEntries(Object.entries(out).map(([k, v]) => [k, JSON.stringify(v).slice(0, 600)])) }), { expirationTtl: 86400 }); } catch (e) {}
}
/* Diag (2026-12-18 3am, Dennis: "Game data collector last finished a job 6 hours ago"). Read-only, once. */
async function collectorDiag1218(env) {
  const kv = env.RATEBOARD_KV; try { if (await kv.get('coll_diag_1218')) return; await kv.put('coll_diag_1218', JSON.stringify({ running: 1 }), { expirationTtl: 3 * 86400 }); } catch (e) { return; }
  const g = async k => { try { return JSON.parse((await kv.get(k)) || 'null'); } catch (e) { return null; } };
  const out = { at: Date.now() };
  out.pace = await g('queue_pace_v1'); const st = await g('queue_stuck_v1') || {}; out.stuck = { tag: st.tag, n: st.n, skip: st.skip };
  out.gl = await g('gl_lastrun'); out.botmain = await g('botmain_last'); out.botAt = await kv.get('botmain_at'); out.botHold = await kv.get('botlane_hold');
  try { const u = await jobUse(env); out.use = { n: u.n, by: Object.fromEntries(Object.entries(u.by || {}).map(([k, v]) => [k, v.n])) }; } catch (e) {}
  try { const r = await env.RATEBOARD_DB.prepare("SELECT sport, season, MAX(day) AS d, COUNT(*) AS n FROM gamelog WHERE (sport='nba' AND season=2027) OR (sport='nhl' AND season=2026) OR (sport='ncaam' AND season=2027) OR (sport='soccer' AND season=2026) GROUP BY sport, season").all(); out.lastDays = r.results; } catch (e) {}
  for (const [sp, se] of [['nba', 2027], ['nhl', 2026], ['ncaam', 2027]]) { try { out['prog_' + sp] = await g(`gl_prog_v1_${sp}_${se}`) || await g(`gamelog_prog_${sp}_${se}`); } catch (e) {} }
  try { await kv.put('coll_diag_1218', JSON.stringify(out), { expirationTtl: 3 * 86400 }); } catch (e) {}
}
async function botMainLane(ctx) {
  const env0 = ctx.env, alt = env0.RS_SWAP_TOKEN; if (!alt || alt.length < 20) return;
  try { const pc = JSON.parse((await env0.RATEBOARD_KV.get('queue_pace_v1')) || '{}') || {};
    if (!(pc.holdUntil > Date.now() && /429/.test(String(pc.reason || '')))) return;
    if (Number(await env0.RATEBOARD_KV.get('botlane_hold')) > Date.now()) return;
    const last = Number(await env0.RATEBOARD_KV.get('botmain_at')) || 0; if (Date.now() - last < 55000) return;
    await env0.RATEBOARD_KV.put('botmain_at', String(Date.now()), { expirationTtl: 3600 }); } catch (e) { return; }
  const env = new Proxy(env0, { get: (t, k) => k === 'RS_AUTH_TOKEN' ? alt : t[k] }), o = new URL(ctx.request.url).origin;
  const call = async q => { const r = await handleGet({ request: new Request(`${o}/api/rax?${q}`), env, waitUntil: ctx.waitUntil }); const t = await r.text(); try { return JSON.parse(t); } catch (e) { return null; } };
  const n = await call(`queue=next&lane=bot&jobs=${encodeURIComponent(BOT_MAIN_JOBS)}`);
  let did = n && n.phase ? `${n.sport}:${n.season} ${n.phase}` : (n && n.resting ? 'resting' : 'nothing');
  if (n && n.phase) { const q = `sport=${n.sport}&season=${n.season}&lane=bot`;
    const P = { list: '&games=1&limit=25', gamelog: '&gamelog=1&limit=60', rax: '&gamelog=rax&limit=60', zerofill: '&gamelog=zerofill', conf: '&conf=1', owners: '&owners=1', ownertop: '&ownertop=1' }[n.phase];
    if (P) await call(q + P); else did += ' (unknown phase)'; }
  try { await env0.RATEBOARD_KV.put('botmain_last', JSON.stringify({ at: Date.now(), did }), { expirationTtl: 86400 }); } catch (e) {}
}
async function gapPush(ctx) {
  /* Off 2026-11-13 (it was account 2's extra lane). Back on 2026-11-30 on the bot account (Dennis: "put some game
     data on the bot account until it's caught up" - it sits idle since swaps stopped DMing). It works the game logs
     from the far end of each list, 15 players a minute; a 429 rests it 20 minutes on its own. Once every list is
     done it stops for good (botlane_done_1130). */
  const env0 = ctx.env, alt = env0.RS_SWAP_TOKEN || null;
  if (!alt) return;
  try { if (await env0.RATEBOARD_KV.get('botlane_done_1130')) return; if (Number(await env0.RATEBOARD_KV.get('botlane_hold')) > Date.now()) return; } catch (e) { return; }
  const kvj = async k => { try { return JSON.parse((await env0.RATEBOARD_KV.get(k)) || 'null'); } catch (e) { return null; } };
  let job = null, phase = null;
  for (const [sp, se] of EXTRA_JOBS) {
    const ids = ((await kvj(`games_${sp}_${se}`)) || {}).ids || [];
    if (!ids.length) continue;                         // the main account builds the list
    const gd = ((await kvj(`gamelog_done_${sp}_${se}`)) || {}).done || {};
    if (ids.some(i => !gd[i])) { job = [sp, se]; phase = 'gamelog=1'; break; }
    const rd = ((await kvj(`gamelog_rax_${sp}_${se}`)) || {}).done || {};
    if (ids.some(i => !rd[i])) { job = [sp, se]; phase = 'gamelog=rax'; break; }
  }
  if (!job) { try { await env0.RATEBOARD_KV.put('botlane_done_1130', String(Date.now()), { expirationTtl: 30 * 86400 }); } catch (e) {} return; }
  const env = new Proxy(env0, { get: (t, k) => k === 'RS_AUTH_TOKEN' ? alt : t[k] });
  const u = `${new URL(ctx.request.url).origin}/api/rax?sport=${job[0]}&season=${job[1]}&${phase}&limit=15&tail=1&lane=bot`;
  const r = await handleGet({ request: new Request(u), env, waitUntil: ctx.waitUntil });
  await r.text();
  let lr = null; try { lr = JSON.parse((await env0.RATEBOARD_KV.get('gl_lastrun')) || 'null'); } catch (e) {}
  try { await env0.RATEBOARD_KV.put('gap_push_last', JSON.stringify({ at: Date.now(), job: job.join(':'), phase, lane: 'bot', last: lr && lr.job === job.join(':') ? { rows: lr.rows, tried: lr.tried, err: lr.err } : null })); } catch (e) {}
}

/* ---- FC game data, kept up to date for Boosts (2026-11-07) -----------------
   The FC season's full sweep is weekly (Monday) - too big to walk daily. So
   after every FC game on the Boosts slate (ESPN, saved by swaps.js), the
   players of both teams are read again straight from Real: their season feed
   (the box score) and their earnings (the rax), 8 players a minute. Each game
   is done twice - 2.5 hours after kickoff, and again 6 hours later for any
   rax Real posted late. A game no earnings line ever shows up for (an unused
   sub) goes to 0 after 30 hours, like the sweep does. */
const FC_GL_KEY = 'fc_glrefresh_v1';
const fcEtDay = ms => ET_DAY_FMT.format(new Date(ms));
export async function fcGameRefresh(env) {
  const db = env.RATEBOARD_DB, auth = env.RS_AUTH_TOKEN;
  if (!db || !auth) return null;
  if (await realWait(env, 'fcgl')) return null;   // scans first (2026-11-17), at most 15 minutes
  const now = Date.now();
  let st = null;
  try { st = JSON.parse((await env.RATEBOARD_KV.get(FC_GL_KEY)) || 'null'); } catch (e) {}
  if (!st) st = { q: [], done: {}, built: 0, runs: 0, players: 0, rows: 0, raxSet: 0, last: null, snapAt: 0, day: null, today: 0 };
  if (st.day !== fcEtDay(now)) { st.day = fcEtDay(now); st.today = 0; }
  /* One-off (2026-11-07, FC Boosts' first day): the game log stopped at Nov 3
     (Monday sweep), so Nov 4-6's games (Champions League, Europa League) are
     read now - players whose team plays this weekend first. */
  if (!st.backfill1) {
    st.backfill1 = now;
    const soon = new Set();
    for (const d of ['2026-11-07', '2026-11-08']) { try { const sc = await fcSchedule(env, d); for (const id of Object.keys((sc && sc.teams) || {})) soon.add(id); } catch (e) {} }
    const first = [], rest = [], have = new Set(st.q.map(Number));
    for (const d of ['2026-11-04', '2026-11-05', '2026-11-06']) {
      let sc = null; try { sc = await fcSchedule(env, d); } catch (e) {}
      for (const e of ((sc && sc.events) || [])) for (const t of [e.h, e.a]) {
        const keys = fcKeysOf(t.id); if (!keys.length) continue;
        const club = keys.filter(x => !x.nat).map(x => x.key); if (!club.length) continue;
        try { const r = await db.prepare(`SELECT DISTINCT playerId AS p FROM gamelog WHERE sport='soccer' AND season=2026 AND day >= '2026-09-15' AND team IN (${club.map(() => '?').join(',')}) AND COALESCE(conference, '') NOT IN ('WC', 'UNL')`).bind(...club).all();
          for (const x of (r.results || [])) { const id = Number(x.p); if (!Number.isFinite(id) || have.has(id)) continue; have.add(id); (soon.has(t.id) ? first : rest).push(id); } } catch (err) {}
      }
    }
    st.q = first.concat(rest, st.q);
  }
  /* One-off (2026-11-07): MLS (FC 2025 cards) wasn't being read at all after
     Oct 21, and its rax from Sep 30 on reads 0. Every MLS player is read again
     (box scores since Sep 20 and his earnings), ahead of the rest. */
  if (!st.backfillMls) {
    st.backfillMls = now;
    try { const r = await db.prepare(`SELECT DISTINCT playerId AS p FROM gamelog WHERE sport='soccer' AND season=2025 AND conference='MLS' AND day >= '2026-08-01'`).all();
      const ids = (r.results || []).map(x => `${Number(x.p)}@2025@bf`).filter(x => !/^NaN/.test(x));
      st.q = ids.concat(st.q); } catch (e) {}
  }
  // Which games have finished since the last look, and who played in them.
  if (now - st.built > 15 * 60000) {
    st.built = now;
    const have = new Set(st.q.map(String));
    for (const day of [fcEtDay(now - 2 * 86400000), fcEtDay(now - 86400000), fcEtDay(now)]) {
      let sc = null; try { sc = JSON.parse((await env.RATEBOARD_KV.get(`boostsched_v2_soccer_${day}`)) || 'null'); } catch (e) {}
      for (const e of ((sc && sc.events) || [])) {
        const end = Date.parse(e.at) + 150 * 60000;
        for (const pass of [1, 2]) {
          const k = `${e.id}:${pass}`;
          if (st.done[k] || now < end + (pass === 2 ? 6 * 3600000 : 0)) continue;
          st.done[k] = now;
          if (now > end + 48 * 3600000) continue;
          const keys = [...fcKeysOf(e.h.id), ...fcKeysOf(e.a.id)];
          if (!keys.length) continue;
          if (e.lg === 'usa.1') {   // MLS: FC 2025 cards
            const mk = keys.filter(x => x.mls).map(x => x.key); if (!mk.length) continue;
            try { const r = await db.prepare(`SELECT DISTINCT playerId AS p FROM gamelog WHERE sport='soccer' AND season=2025 AND conference='MLS' AND day >= ? AND team IN (${mk.map(() => '?').join(',')})`).bind(fcEtDay(now - 90 * 86400000), ...mk).all();
              for (const x of (r.results || [])) { const id = `${Number(x.p)}@2025`; if (!have.has(id)) { have.add(id); st.q.push(id); } } } catch (err) { delete st.done[k]; }
            continue;
          }
          const club = keys.filter(x => !x.nat && !x.mls).map(x => x.key), nat = keys.filter(x => x.nat).map(x => x.key);
          if (!club.length && !nat.length) continue;
          const cond = [], args = [];
          if (club.length) { cond.push(`(team IN (${club.map(() => '?').join(',')}) AND COALESCE(conference, '') NOT IN ('WC', 'UNL'))`); args.push(...club); }
          if (nat.length) { cond.push(`(team IN (${nat.map(() => '?').join(',')}) AND conference IN ('WC', 'UNL'))`); args.push(...nat); }
          try {
            const r = await db.prepare(`SELECT DISTINCT playerId AS p FROM gamelog WHERE sport='soccer' AND season=2026 AND day >= ? AND (${cond.join(' OR ')})`)
              .bind(fcEtDay(now - (nat.length && !club.length ? 400 : 60) * 86400000), ...args).all();
            for (const x of (r.results || [])) { const id = Number(x.p); if (Number.isFinite(id) && !have.has(String(id))) { have.add(String(id)); st.q.push(id); } }
          } catch (err) { delete st.done[k]; }
        }
      }
    }
    for (const k of Object.keys(st.done)) if (now - st.done[k] > 5 * 86400000) delete st.done[k];
  }
  // A few players a minute, straight from Real.
  const take = st.q.splice(0, st.q.length > 200 ? 14 : 8);   // a long line (the catch-up) goes a little faster
  if (take.length) {
    const place = '(' + GAMELOG_FEED_COLS.map(() => '?').join(',') + ')';
    const keyCols = ['sport', 'season', 'playerId', 'gameId'];
    const sets = GAMELOG_FEED_COLS.filter(c => !keyCols.includes(c)).map(c => `${c}=excluded.${c}`).join(', ');
    const sql = `INSERT INTO gamelog (${GAMELOG_FEED_COLS.join(',')}) VALUES ${place} ON CONFLICT(${keyCols.join(',')}) DO UPDATE SET ${sets} WHERE ${glChanged(keyCols)}`;
    const zeroBefore = fcEtDay(now - 30 * 3600000);
    for (const ent of take) {
      // An entry is a player id (FC 2026), "id@2025" (an MLS card) or "id@2025@bf" (the MLS catch-up, from Sep 20).
      const [idS, seS, bf] = String(ent).split('@'), id = Number(idS), se = Number(seS) || 2026;
      const since = bf ? '2026-09-20' : fcEtDay(now - 10 * 86400000);
      try {
        const d = await rsGet(`https://web.realapp.com/players/${id}/sport/soccer/seasonfeed?limit=${bf ? 20 : 8}&season=${se}&view=recent&viewFrame=default`, auth);
        const rows = ((d && d.playerBoxScores) || []).filter(b => b && b.gameId != null).map(b => gamelogRow('soccer', se, b));
        if (rows.length) await db.batch(rows.map(r => db.prepare(sql).bind(...GAMELOG_FEED_COLS.map(c => r[c] === undefined ? null : r[c]))));
        st.rows += rows.length;
        const days = [...new Set(rows.map(r => r.day).filter(x => x && x >= since))];
        if (days.length) {
          const e = await rsGet(`https://web.realapp.com/userpassearnings/soccer/season/${se}/entity/player/${id}`, auth);
          const list = ((e && e.earnings) || []).filter(x => x && x.day && x.earnings != null && days.includes(x.day));
          const stmts = [];
          for (const x of list) {
            if (Array.isArray(x.playerBoxScoreIds) && x.playerBoxScoreIds.length > 1) continue;   // two games one day: left to the sweep
            stmts.push(db.prepare('UPDATE gamelog SET rax = ? WHERE sport = ? AND season = ? AND playerId = ? AND day = ? AND rax IS NOT ?').bind(Number(x.earnings), 'soccer', se, id, x.day, Number(x.earnings)));
          }
          const listed = new Set(list.map(x => x.day));
          for (const dd of days) if (!listed.has(dd) && dd <= zeroBefore) stmts.push(db.prepare('UPDATE gamelog SET rax = 0 WHERE sport = ? AND season = ? AND playerId = ? AND day = ? AND rax IS NULL AND COALESCE(rating, 0) < ' + PAID_RATING).bind('soccer', se, id, dd));
          st.mlsFixed = (st.mlsFixed || 0) + (se === 2025 ? list.filter(x => Number(x.earnings) > 0).length : 0);
          if (stmts.length) await db.batch(stmts);
          st.raxSet += list.length;
        }
        st.players++; st.today++;
      } catch (err) {
        // Throttled or down: back on the end of the line, up to a day of tries.
        st.fails = (st.fails || 0) + 1; st.lastErr = String((err && err.message) || err).slice(0, 120);
        if (!/404/.test(st.lastErr)) st.q.push(ent);
        break;
      }
    }
    st.runs++; st.last = now;
    // The saved by-player table (Game data page) is rebuilt once the line is empty, at most hourly.
    if (!st.q.length && now - (st.snapAt || 0) > 3600000) { st.snapAt = now; try { await env.RATEBOARD_KV.delete('glsnap_v1_soccer:2026'); await env.RATEBOARD_KV.delete('glsnap_v1_soccer:2025'); } catch (e) {} }
  }
  if (st.q.length > 6000) st.q = st.q.slice(-6000);
  try { await env.RATEBOARD_KV.put(FC_GL_KEY, JSON.stringify(st), { expirationTtl: 7 * 86400 }); } catch (e) {}
  return take.length ? `fc gamelog ${take.length}` : null;
}

/* ---- rated games with no rax (2026-12-24, Dennis: "fix all data problems") ---------------------------------------
   A game rated 0.5 or better always pays, so one showing 0 or nothing is one whose earnings weren't up when the site
   asked - the old rule wrote 0 as soon as a later game was listed, and a 0 was never asked about again. 3,000+ games
   were short: CFB Nov 21, CBB Dec 21-22, NBA Dec 22, golf Nov 1, the last four WNBA Finals games and others.
   Once a day each season is searched and its gaps go in rax_gap; each player's earnings are then read again, about
   25 players a minute on the board's own account, resting whenever the collector rests. A game Real still doesn't list
   is asked about daily until it is three weeks old, then kept as a real 0. Progress on health (raxGap). */
const RG_KEY = 'raxgap_v1';
const RG_DDL = `CREATE TABLE IF NOT EXISTS rax_gap (sport TEXT NOT NULL, season INTEGER NOT NULL, playerId INTEGER NOT NULL, day TEXT NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0, next INTEGER NOT NULL DEFAULT 0, state INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (sport, season, playerId, day))`;   // state: 0 waiting, 1 filled, 2 a real 0
const rgDay = ms => ET_DAY_FMT.format(new Date(ms));
/* One season's gaps. `since` limits it to recent days. A season that Real has no earnings for (over 40% of its rated
   games blank) is left alone when it is searched whole. */
export async function raxGapScan(db, sp, se, since, now) {
  const to = rgDay(now - 2 * 86400000), scope = `sport = ? AND season = ? AND day <= ?${since ? ' AND day >= ?' : ''} AND playerId IS NOT NULL AND COALESCE(seasonType, '') NOT IN ('preseason', 'offseason')`;
  const args = since ? [sp, Number(se), to, since] : [sp, Number(se), to];
  const by = `SELECT playerId, day, MAX(COALESCE(rax, 0)) AS x, MAX(COALESCE(rating, 0)) AS q FROM gamelog WHERE ${scope} GROUP BY playerId, day`;
  const c = await db.prepare(`SELECT COUNT(*) AS n, SUM(CASE WHEN x = 0 THEN 1 ELSE 0 END) AS z FROM (${by}) WHERE q >= ${PAID_RATING}`).bind(...args).first();
  const n = Number(c && c.n) || 0, z = Number(c && c.z) || 0;
  if (!z) return { n, z, added: 0 };
  if (!since && z > n * 0.4) return { n, z, added: 0, skipped: true };
  await db.prepare(`INSERT OR IGNORE INTO rax_gap (sport, season, playerId, day) SELECT ?, ?, playerId, day FROM (${by}) WHERE x = 0 AND q >= ${PAID_RATING}`).bind(sp, Number(se), ...args).run();
  return { n, z };
}
/* One player's answer from Real, written in. Only days that show nothing are touched. */
export async function raxGapApply(db, sp, se, id, earnings, now) {
  const paid = new Map(); for (const e of (earnings || [])) if (e && /^\d{4}-\d{2}-\d{2}$/.test(String(e.day)) && Number(e.earnings) > 0) paid.set(String(e.day), Number(e.earnings));
  const zero = ((await db.prepare(`SELECT day FROM gamelog WHERE sport = ? AND season = ? AND playerId = ? GROUP BY day HAVING MAX(COALESCE(rax, 0)) = 0`).bind(sp, Number(se), Number(id)).all()).results || []).map(r => String(r.day));
  const stmts = []; let filled = 0, rax = 0;
  for (const d of zero) if (paid.has(d)) { stmts.push(...dhStatements(db, sp, se, id, d, paid.get(d))); filled++; rax += paid.get(d); }
  const gaps = ((await db.prepare('SELECT day, tries FROM rax_gap WHERE sport = ? AND season = ? AND playerId = ? AND state = 0').bind(sp, Number(se), Number(id)).all()).results || []);
  const old = rgDay(now - 21 * 86400000); let zeros = 0;
  for (const g of gaps) {
    const k = [sp, Number(se), Number(id), g.day];
    if (paid.has(g.day)) stmts.push(db.prepare('UPDATE rax_gap SET state = 1, tries = tries + 1 WHERE sport = ? AND season = ? AND playerId = ? AND day = ?').bind(...k));
    else if (g.day < old) { zeros++; stmts.push(db.prepare('UPDATE rax_gap SET state = 2, tries = tries + 1 WHERE sport = ? AND season = ? AND playerId = ? AND day = ?').bind(...k),
      db.prepare('UPDATE gamelog SET rax = 0 WHERE sport = ? AND season = ? AND playerId = ? AND day = ? AND rax IS NULL').bind(...k)); }
    else stmts.push(db.prepare('UPDATE rax_gap SET tries = tries + 1, next = ? WHERE sport = ? AND season = ? AND playerId = ? AND day = ?').bind(now + 20 * 3600000, ...k));
  }
  for (let i = 0; i < stmts.length; i += 40) await db.batch(stmts.slice(i, i + 40));
  return { filled, rax, zeros };
}
async function raxGapTick(env) {
  const db = env.RATEBOARD_DB, auth = env.RS_AUTH_TOKEN, kv = env.RATEBOARD_KV; if (!db || !auth) return;
  const now = Date.now(); let st = null; try { st = JSON.parse((await kv.get(RG_KEY)) || 'null'); } catch (e) {}
  if (st && st.lock > now) return;
  st = st || { scan: null, scanned: 0, full: 0, filled: 0, rax: 0, zeros: 0, asked: 0, errs: 0, touched: {}, skipped: [] };
  st.lock = now + 150000; await kv.put(RG_KEY, JSON.stringify(st));
  const save = async () => { st.at = Date.now(); await kv.put(RG_KEY, JSON.stringify(st)); };
  await db.prepare(RG_DDL).run();
  // Searching: one season a minute. Every season the first time, then the last six weeks of each once a day.
  if (!st.scan && now - st.scanned > 20 * 3600000) {
    const L = ((await db.prepare('SELECT sport, season, MAX(day) AS d FROM gamelog GROUP BY sport, season').all()).results || []).filter(r => r.sport !== 'ufc');
    const since = st.full ? rgDay(now - 42 * 86400000) : null;
    st.scan = L.filter(r => !since || String(r.d) >= since).sort((a, b) => String(b.d).localeCompare(String(a.d))).map(r => [r.sport, Number(r.season), since]);
    if (!since) st.skipped = [];
  }
  if (st.scan && st.scan.length) {
    const [sp, se, since] = st.scan.shift(), r = await raxGapScan(db, sp, se, since, now);
    if (r.skipped) st.skipped.push(`${sp}:${se} ${r.z}/${r.n}`);
    if (!st.scan.length) { if (!since) st.full = now; st.scan = null; st.scanned = now; }
  }
  // Asking, unless the collector is resting after a 429.
  let hold = 0; try { hold = Number((JSON.parse((await kv.get('queue_pace_v1')) || '{}') || {}).holdUntil) || 0; } catch (e) {}
  if (hold <= now) {
    const todo = ((await db.prepare('SELECT sport, season, playerId, MAX(day) AS d FROM rax_gap WHERE state = 0 AND next <= ? GROUP BY sport, season, playerId ORDER BY d DESC LIMIT 25').bind(now).all()).results || []);
    for (const t of todo) {
      if (Date.now() - now > 48000) break;
      try {
        const d = await rsGet(`https://web.realapp.com/userpassearnings/${t.sport}/season/${t.season}/entity/player/${t.playerId}`, auth);
        const r = await raxGapApply(db, t.sport, t.season, t.playerId, d && d.earnings, Date.now());
        st.asked++; st.filled += r.filled; st.rax += r.rax; st.zeros += r.zeros; if (r.filled) st.touched[`${t.sport}:${t.season}`] = Date.now();
      } catch (e) {
        const m = String((e && e.message) || e); st.errs++; st.lastErr = m.replace(/\d{4,}/g, '#').slice(0, 100);
        if (/\b429\b/.test(m)) { try { const pc = JSON.parse((await kv.get('queue_pace_v1')) || '{}') || {}; await kv.put('queue_pace_v1', JSON.stringify({ ...pc, holdUntil: Date.now() + 20 * 60000, reason: 'Real 429 (rax gaps)' })); } catch (e2) {} break; }
        await db.prepare('UPDATE rax_gap SET tries = tries + 1, next = ? WHERE sport = ? AND season = ? AND playerId = ? AND state = 0').bind(Date.now() + 6 * 3600000, t.sport, t.season, t.playerId).run();
      }
      await sleep(1100);
    }
    st.asking = todo.length;
    // The saved tables of a season that changed are built again once its line is empty, or every half hour on the way.
    const left = new Set(((await db.prepare('SELECT DISTINCT sport, season FROM rax_gap WHERE state = 0 AND next <= ?').bind(Date.now()).all()).results || []).map(x => `${x.sport}:${x.season}`));
    st.built = st.built || {};
    for (const k of Object.keys(st.touched)) { if (left.has(k) && Date.now() - (st.built[k] || 0) < 30 * 60000) continue;
      await savedTablesStale(env, k);
      st.built[k] = Date.now(); delete st.touched[k]; }
  }
  st.lock = 0; await save();
}
// The saved tables of one season ("nba:2027") are built again on their next view.
async function savedTablesStale(env, k) {
  const [sp, se] = k.split(':'), db = env.RATEBOARD_DB;
  try { await db.prepare(PACKSNAP_DDL).run(); await db.prepare('UPDATE pack_snap SET at = 0 WHERE sport = ? AND season = ?').bind(sp, Number(se)).run(); } catch (e) {}
  for (const x of ['glsnap_v1_', 'otdseason_v2_']) try { await env.RATEBOARD_KV.delete(x + k); } catch (e) {}
}
async function raxGapStatus(env) {
  const st = JSON.parse((await env.RATEBOARD_KV.get(RG_KEY)) || 'null'); if (!st) return null;
  const q = ((await env.RATEBOARD_DB.prepare('SELECT sport, season, state, COUNT(*) AS n FROM rax_gap GROUP BY sport, season, state').all()).results || []), by = {};
  for (const r of q) { const o = by[`${r.sport}:${r.season}`] = by[`${r.sport}:${r.season}`] || { waiting: 0, filled: 0, zero: 0 }; o[['waiting', 'filled', 'zero'][r.state] || 'waiting'] += r.n; }
  return { at: st.at, searching: st.scan ? st.scan.length : 0, asked: st.asked, filled: st.filled, rax: st.rax, realZeros: st.zeros, errs: st.errs, lastErr: st.lastErr, skipped: st.skipped, seasons: by, err: await env.RATEBOARD_KV.get('raxgap_err') };
}

/* ---- games missing from the log (2026-12-25, a member: every NBA player showed "8 games played but not in the rax yet") ----
   The collector stalled in the second half of November and then carried on from the newest games, so most players have no
   row at all for those days: NBA Nov 14-27, CBB Nov 12-27, CFB Nov 10-21, NHL Nov 14-15. Once a day each running season
   is searched for team games with well under the team's usual number of players, and every player of that team without a
   row that day goes in gl_hole. Each one's whole season is then read again, box scores and earnings, about 12 players a
   minute on the board's own account, resting whenever the collector rests. A player is asked once per missing day: one
   who sat out stays without a row. Progress on health (glHoles). */
const GH_KEY = 'glhole_v1', GH_SPORTS = ['nba', 'nhl', 'ncaaf', 'ncaam', 'nfl', 'wnba'];   // in the order they're read
const GH_DDL = `CREATE TABLE IF NOT EXISTS gl_hole (sport TEXT NOT NULL, season INTEGER NOT NULL, playerId INTEGER NOT NULL, day TEXT NOT NULL, pri REAL NOT NULL DEFAULT 0,
  tries INTEGER NOT NULL DEFAULT 0, next INTEGER NOT NULL DEFAULT 0, state INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (sport, season, playerId, day))`;   // state: 0 waiting, 1 read, 2 given up
/* The team games with too few players, among rows of { playerId, team, day, rax }. */
export function glHoles(rows, from, to) {
  const n = new Map(), by = new Map(), has = new Set(), tot = new Map();
  for (const x of rows) { if (!x.team || !x.day) continue; const id = Number(x.playerId), d = String(x.day);
    const t = n.get(x.team) || n.set(x.team, new Map()).get(x.team); t.set(d, (t.get(d) || 0) + 1);
    (by.get(x.team) || by.set(x.team, new Set()).get(x.team)).add(id); has.add(id + '|' + d); tot.set(id, (tot.get(id) || 0) + (Number(x.rax) || 0)); }
  const out = []; let games = 0;
  for (const [team, days] of n) { if (days.size < 5) continue;
    const usual = [...days.values()].sort((a, b) => a - b)[Math.floor(days.size * 0.6)];
    for (const [d, c] of days) if (d >= from && d <= to && c < usual * 0.6) { games++; for (const id of by.get(team)) if (!has.has(id + '|' + d)) out.push([id, d, tot.get(id) || 0]); } }
  return { games, out };
}
export async function glHoleScan(db, sp, se, now) {
  const rows = ((await db.prepare(`SELECT playerId, team, day, rax FROM gamelog WHERE sport = ? AND season = ? AND playerId IS NOT NULL AND COALESCE(seasonType, '') NOT IN ('preseason', 'offseason')`).bind(sp, Number(se)).all()).results || []);
  const h = glHoles(rows, rgDay(now - 60 * 86400000), rgDay(now - 2 * 86400000)), base = (GH_SPORTS.length - GH_SPORTS.indexOf(sp)) * 1e6;
  const ins = h.out.map(([id, d, r]) => db.prepare('INSERT OR IGNORE INTO gl_hole (sport, season, playerId, day, pri) VALUES (?, ?, ?, ?, ?)').bind(sp, Number(se), id, d, base + r));
  for (let i = 0; i < ins.length; i += 200) await db.batch(ins.slice(i, i + 200));
  return { games: h.games, players: h.out.length };
}
/* One player's season from Real, written in: rows he's missing, then the rax of days that show none. `earnings` can be a
   function, asked only when a rated game was added, so a player who missed nothing costs one call to Real, not two. */
export async function glHoleApply(db, sp, se, id, boxScores, earnings, now) {
  const yest = rgDay(now - 86400000), bs = (boxScores || []).filter(b => b && b.gameId != null && (!b.day || String(b.day) <= yest));
  const had = new Set(((await db.prepare('SELECT gameId FROM gamelog WHERE sport = ? AND season = ? AND playerId = ?').bind(sp, Number(se), Number(id)).all()).results || []).map(x => String(Number(x.gameId))));
  const keys = ['sport', 'season', 'playerId', 'gameId'], sets = GAMELOG_FEED_COLS.filter(c => !keys.includes(c)).map(c => `${c}=excluded.${c}`).join(', ');
  const sql = `INSERT INTO gamelog (${GAMELOG_FEED_COLS.join(',')}) VALUES (${GAMELOG_FEED_COLS.map(() => '?').join(',')}) ON CONFLICT(${keys.join(',')}) DO UPDATE SET ${sets} WHERE ${glChanged(keys)}`;
  const rowsIn = bs.map(b => gamelogRow(sp, se, b)), fresh = rowsIn.filter(r => !had.has(String(Number(r.gameId))));
  const st = rowsIn.map(r => db.prepare(sql).bind(...GAMELOG_FEED_COLS.map(c => r[c] === undefined ? null : r[c])));
  for (let i = 0; i < st.length; i += 40) await db.batch(st.slice(i, i + 40));
  let rax = 0; const list = typeof earnings === 'function' ? (fresh.some(r => Number(r.rating) > 0) ? await earnings() : null) : earnings;
  if (Array.isArray(list)) rax = (await raxGapApply(db, sp, se, id, list, now)).rax;
  // Real lists only paid days: a low-rated game it doesn't list is a real 0 (a rated one is left to the rax search above).
  if (Array.isArray(list) || fresh.length) { const max = Array.isArray(list) ? PAID_RATING : 0.0001;
    await db.prepare(`UPDATE gamelog SET rax = 0 WHERE sport = ? AND season = ? AND playerId = ? AND day <= ? AND rax IS NULL AND COALESCE(rating, 0) < ${max}`).bind(sp, Number(se), Number(id), rgDay(now - 3 * 86400000)).run(); }
  await db.prepare('UPDATE gl_hole SET state = 1, tries = tries + 1 WHERE sport = ? AND season = ? AND playerId = ? AND state = 0').bind(sp, Number(se), Number(id)).run();
  return { added: fresh.length, rax, box: bs };
}
async function glHoleTick(env) {
  const db = env.RATEBOARD_DB, auth = env.RS_AUTH_TOKEN, kv = env.RATEBOARD_KV; if (!db || !auth) return;
  const now = Date.now(); let st = null; try { st = JSON.parse((await kv.get(GH_KEY)) || 'null'); } catch (e) {}
  if (st && st.lock > now) return;
  st = st || { scan: null, scanned: 0, found: {}, asked: 0, added: 0, rax: 0, errs: 0, touched: {}, built: {} };
  st.lock = now + 150000; await kv.put(GH_KEY, JSON.stringify(st));
  await db.prepare(GH_DDL).run();
  if (!st.scan && now - st.scanned > 20 * 3600000) {
    st.scan = ((await db.prepare('SELECT sport, season, MAX(day) AS d FROM gamelog GROUP BY sport, season').all()).results || [])
      .filter(r => GH_SPORTS.includes(r.sport) && String(r.d) >= rgDay(now - 42 * 86400000)).sort((a, b) => GH_SPORTS.indexOf(a.sport) - GH_SPORTS.indexOf(b.sport)).map(r => [r.sport, Number(r.season)]);
    if (!st.scan.length) { st.scan = null; st.scanned = now; }
  }
  if (st.scan && st.scan.length) { const [sp, se] = st.scan.shift(); st.found[`${sp}:${se}`] = await glHoleScan(db, sp, se, now); if (!st.scan.length) { st.scan = null; st.scanned = now; } }
  let hold = 0, rg = 0; try { hold = Number((JSON.parse((await kv.get('queue_pace_v1')) || '{}') || {}).holdUntil) || 0; } catch (e) {}
  try { rg = Number((JSON.parse((await kv.get(RG_KEY)) || '{}') || {}).asking) || 0; } catch (e) {}
  if (hold <= now && !(st.rest > now) && rg < 10) {   // the rax search above goes first
    const todo = ((await db.prepare('SELECT sport, season, playerId, MAX(pri) AS p FROM gl_hole WHERE state = 0 AND next <= ? GROUP BY sport, season, playerId ORDER BY p DESC LIMIT 12').bind(now).all()).results || []);
    let perfOk = false; if (todo.length) try { await perfReady(db); perfOk = true; } catch (e) {}
    for (const t of todo) {
      if (Date.now() - now > 45000) break;
      try {
        const d = await rsGet(`https://web.realapp.com/players/${t.playerId}/sport/${t.sport}/seasonfeed?limit=200&season=${t.season}&view=recent&viewFrame=default`, auth);
        const r = await glHoleApply(db, t.sport, t.season, t.playerId, d && d.playerBoxScores, async () => { await sleep(900);
          const e = await rsGet(`https://web.realapp.com/userpassearnings/${t.sport}/season/${t.season}/entity/player/${t.playerId}`, auth); return (e && e.earnings) || null; }, Date.now());
        if (perfOk && r.added) try { const ps = perfStatements(db, t.sport, t.season, r.box); for (let i = 0; i < ps.length; i += 100) await db.batch(ps.slice(i, i + 100)); } catch (e2) {}
        st.asked++; st.added += r.added; st.rax += r.rax; if (r.added || r.rax) st.touched[`${t.sport}:${t.season}`] = Date.now();
      } catch (e) {
        const m = String((e && e.message) || e); st.errs++; st.lastErr = m.replace(/\d{4,}/g, '#').slice(0, 100);
        if (/\b429\b/.test(m)) { try { const pc = JSON.parse((await kv.get('queue_pace_v1')) || '{}') || {}; await kv.put('queue_pace_v1', JSON.stringify({ ...pc, holdUntil: Date.now() + 20 * 60000, reason: 'Real 429 (missing games)' })); } catch (e2) {}
          st.rest = Date.now() + 60 * 60000; break; }   // an hour here against the collector's 20 minutes, so the day's own games come first
        await db.prepare('UPDATE gl_hole SET tries = tries + 1, next = ?, state = CASE WHEN tries >= 4 THEN 2 ELSE 0 END WHERE sport = ? AND season = ? AND playerId = ? AND state = 0').bind(Date.now() + 6 * 3600000, t.sport, t.season, t.playerId).run();
      }
      await sleep(900);
    }
    // Saved tables again every half hour while a season fills in; projections once it is done.
    const left = new Set(((await db.prepare('SELECT DISTINCT sport, season FROM gl_hole WHERE state = 0 AND next <= ?').bind(Date.now()).all()).results || []).map(x => `${x.sport}:${x.season}`));
    for (const k of Object.keys(st.touched)) { const more = left.has(k); if (more && now - (st.built[k] || 0) < 30 * 60000) continue;
      await savedTablesStale(env, k); st.built[k] = Date.now();
      if (!more) { delete st.touched[k]; try { await kv.put(`proj_force_v1_${k.split(':')[0]}`, String(Date.now()), { expirationTtl: 7 * 86400 }); } catch (e) {} } }
  }
  st.lock = 0; st.at = Date.now(); await kv.put(GH_KEY, JSON.stringify(st));
}
async function glHoleStatus(env) {
  const st = JSON.parse((await env.RATEBOARD_KV.get(GH_KEY)) || 'null'); if (!st) return null;
  const by = {}; for (const r of ((await env.RATEBOARD_DB.prepare('SELECT sport, season, state, COUNT(DISTINCT playerId) AS n FROM gl_hole GROUP BY sport, season, state').all()).results || [])) {
    const o = by[`${r.sport}:${r.season}`] = by[`${r.sport}:${r.season}`] || { waiting: 0, read: 0, gaveUp: 0 }; o[['waiting', 'read', 'gaveUp'][r.state] || 'waiting'] += r.n; }
  return { at: st.at, searching: st.scan ? st.scan.length : 0, found: st.found, asked: st.asked, added: st.added, rax: st.rax, errs: st.errs, lastErr: st.lastErr, rest: st.rest > Date.now() ? st.rest : null, players: by, err: await env.RATEBOARD_KV.get('glhole_err') };
}

/* One-off (2026-11-09): NHL games from Oct 29 on that were zeroed before
   Real posted their earnings go back to blank, and the season's rax pass
   starts over, so they're asked about again (real zeros come back as 0). */
async function nhlZeroFix(env) {
  const k = 'fix_nhl_zero_1109';
  try { if (await env.RATEBOARD_KV.get(k)) return; await env.RATEBOARD_KV.put(k, '1', { expirationTtl: 30 * 86400 }); } catch (e) { return; }
  try { await env.RATEBOARD_DB.prepare(`UPDATE gamelog SET rax = NULL WHERE sport='nhl' AND season=2026 AND rax = 0 AND day >= '2026-10-29' AND COALESCE(seasonType,'regularseason') <> 'preseason'`).run();
    await env.RATEBOARD_KV.delete('gamelog_rax_nhl_2026'); } catch (e) {}
}
/* One-off (2026-11-09, McDavid projected 224): NHL's game log stopped at
   Nov 4 - the season was marked finished for the day and its rax walk only
   reached back to Nov 5, so the blank games (Oct 29 on) were never asked
   about again. Walk it again now (the window reaches back to the earliest
   blank), take it off the finished/set-aside lists and end any rest. */
async function nhlCatchup(env) {
  const k = 'fix_nhl_catchup_1109b';
  try { if (await env.RATEBOARD_KV.get(k)) return; await env.RATEBOARD_KV.put(k, '1', { expirationTtl: 30 * 86400 }); } catch (e) { return; }
  try { await forgetWalk(env, 'nhl', 2026); } catch (e) {}
  try { const c = JSON.parse((await env.RATEBOARD_KV.get('queue_clear_v1')) || '{}') || {}; delete c['nhl:2026']; await env.RATEBOARD_KV.put('queue_clear_v1', JSON.stringify(c)); } catch (e) {}
  try { const st = JSON.parse((await env.RATEBOARD_KV.get('queue_stuck_v1')) || '{}') || {}; st.skip = st.skip || {};
    for (const t of Object.keys(st.skip)) if (t.startsWith('nhl:2026:')) delete st.skip[t];
    if (String(st.tag || '').startsWith('nhl:2026:')) { st.tag = ''; st.n = 0; st.progress = null; }
    await env.RATEBOARD_KV.put('queue_stuck_v1', JSON.stringify(st)); } catch (e) {}
  try { await env.RATEBOARD_KV.put('queue_pace_v1', JSON.stringify({ lastJob: 'nhl:2026', holdUntil: 0 })); } catch (e) {}
  try { await env.RATEBOARD_KV.put('proj_force_v1_nhl', String(Date.now()), { expirationTtl: 7 * 86400 }); } catch (e) {}
}
/* One-off (2026-11-09): a member said he got no swap warnings with "59
   matches" showing. The matcher's own check for him, counts only (no names
   in health), kept for a day. Remove once looked at. */
async function swapDiag(env) {
  const k = 'diag_swap_1109b';
  try { if (await env.RATEBOARD_KV.get(k)) return; await env.RATEBOARD_KV.put(k, JSON.stringify({ at: Date.now(), running: true }), { expirationTtl: 86400 }); } catch (e) { return; }
  const db = env.RATEBOARD_DB;
  try {
    const r = await db.prepare("SELECT key FROM swap_users WHERE lower(key)='lbj'").first();
    const w = r ? await whyNotFull(db, env, r.key) : { why: ['no swap row'] };
    let ms = null;
    if (r) { try { ms = ((await db.prepare(`SELECT status, COUNT(*) AS n, MAX(createdAt) AS last FROM swap_matches WHERE (a=? OR b=?) AND createdAt > ? GROUP BY status`).bind(r.key, r.key, Date.now() - 7 * 86400000).all()).results) || []; } catch (e) { ms = String(e).slice(0, 120); } }
    let u = null;
    if (r) { try { const x = await db.prepare('SELECT active, slots, sched, wants, dayCap, only160, s160, b160, scannedAt, updatedAt FROM swap_users WHERE key=?').bind(r.key).first();
      u = { active: x.active, slots: x.slots, sched: String(x.sched || '').slice(0, 200), wantsN: (JSON.parse(x.wants || '[]') || []).length, wants: String(x.wants || '').slice(0, 300), dayCap: x.dayCap, only160: x.only160, s160: x.s160, b160: x.b160, scannedAt: x.scannedAt }; } catch (e) { u = String(e).slice(0, 120); } }
    // Everyone stuck the same way: a one-day schedule whose day has gone.
    let pastDay = null;
    try { const today = new Date(Date.now() - 9 * 3600000).toISOString().slice(0, 10);
      const rows = ((await db.prepare("SELECT sched FROM swap_users WHERE active=1 AND sched LIKE '%\"date\"%' AND wants IS NOT NULL AND wants <> '[]'").all()).results) || [];
      pastDay = rows.filter(x => { try { const sc = JSON.parse(x.sched); return sc.mode === 'date' && sc.date && sc.date < today; } catch (e) { return false; } }).length; } catch (e) { pastDay = String(e).slice(0, 100); }
    await env.RATEBOARD_KV.put(k, JSON.stringify({ at: Date.now(), w, swaps7d: ms, u, pastDay }), { expirationTtl: 86400 });
  } catch (e) { try { await env.RATEBOARD_KV.put(k, JSON.stringify({ at: Date.now(), err: String(e && e.message || e).slice(0, 200) }), { expirationTtl: 86400 }); } catch (e2) {} }
}
async function collectorHealth(env, url) {
  const ck = new Request(url.origin + '/__cache/collector-health');
  try { const hit = await caches.default.match(ck); if (hit) return hit; } catch (e) {}
  const kvj = async k => { try { return JSON.parse((await env.RATEBOARD_KV.get(k)) || 'null'); } catch (e) { return null; } };
  const db = env.RATEBOARD_DB, seasons = [];
  for (const [sp, se] of EXTRA_JOBS.filter(([sp]) => sp !== 'ufc')) {
    const games = await kvj(`games_${sp}_${se}`), ids = (games && games.ids) || [];
    const gd = ((await kvj(`gamelog_done_${sp}_${se}`)) || {}).done || {}, rd = ((await kvj(`gamelog_rax_${sp}_${se}`)) || {}).done || {};
    let last = null;
    try { last = await db.prepare(`SELECT MAX(day) AS day, MAX(CASE WHEN rax IS NOT NULL THEN day END) AS raxDay, COUNT(*) AS rows FROM gamelog WHERE sport=? AND season=?`).bind(sp, se).first(); } catch (e) {}
    seasons.push({ season: `${sp}:${se}`, players: ids.length, listBuilding: (games && games.building && games.building.ids && games.building.ids.length) || null, gamelogDone: ids.filter(i => gd[i]).length, raxDone: ids.filter(i => rd[i]).length,
      lastGameDay: last && last.day, lastRaxDay: last && last.raxDay, rows: last && last.rows,
      window: await kvj(`gl_window_${sp}_${se}`), through: await env.RATEBOARD_KV.get(`gl_through_${sp}_${se}`) });
  }
  // Seasons the main queue keeps (NHL): how far the game log and its rax reach (2026-11-09).
  for (const [sp, se] of [['nhl', 2026], ['nba', 2027]]) {
    try { const last = await db.prepare(`SELECT MAX(day) AS day, MAX(CASE WHEN rax IS NOT NULL THEN day END) AS raxDay, COUNT(*) AS rows, SUM(CASE WHEN rax IS NULL THEN 1 ELSE 0 END) AS noRax FROM gamelog WHERE sport=? AND season=?`).bind(sp, se).first();
      const top = ((await db.prepare(`SELECT player, COUNT(*) AS g, ROUND(AVG(rax), 2) AS a, MAX(day) AS last, GROUP_CONCAT(substr(day,6) || '=' || rax || COALESCE(substr(seasonType,1,3),'')) AS rs FROM (SELECT player, playerId, rax, day, seasonType FROM gamelog WHERE sport=? AND season=? AND rax IS NOT NULL ORDER BY day) GROUP BY playerId HAVING g >= 5 ORDER BY a DESC LIMIT 8`).bind(sp, se).all()).results) || [];
      seasons.push({ season: `${sp}:${se}`, queue: true, lastGameDay: last && last.day, lastRaxDay: last && last.raxDay, rows: last && last.rows, noRax: last && last.noRax, top }); } catch (e) {}
  }
  // The market account's performance pull: each season's place (last player id asked) and whether it's done.
  const perfPull = { allDone: !!(await env.RATEBOARD_KV.get('perf_all_done_v1')), seasons: [] };
  for (const x of PERF_QUEUE) { const pg = await kvj(`perf_prog_v1_${x.sport}_${x.season}`) || {};
    perfPull.seasons.push({ s: `${x.sport}:${x.season}`, done: !!(await env.RATEBOARD_KV.get(perfDoneKey(x.sport, x.season))), players: pg.done || 0, total: pg.total || null, at: pg.at || null }); }
  seasons.push({ season: 'perfPull', perfPull });
  const pace = await kvj('queue_pace_v1'), stuck = await kvj('queue_stuck_v1');
  const body = JSON.stringify({ at: new Date().toISOString(), seasons,
    queue: { lastJob: pace && pace.lastJob, restingUntil: pace && pace.holdUntil > Date.now() ? new Date(pace.holdUntil).toISOString() : null,
      stuckOn: stuck && stuck.tag, stuckPasses: stuck && stuck.n, setAsideToday: stuck && stuck.skip ? Object.keys(stuck.skip).filter(k => String(stuck.skip[k]).startsWith(new Date().toISOString().slice(0, 10))) : [], lastGamelogRun: await kvj('gl_lastrun') },
    scans: await (async () => { try {
      // Pass scans today (Eastern): counts, the line, and the last few failures with no usernames in them.
      const day = ET_DAY_FMT.format(new Date());
      const st = ((await db.prepare("SELECT k, n FROM bot_stats WHERE day=? AND (k LIKE 'scan%' OR k LIKE 'rescan%')").bind(day).all()).results) || [];
      const yday = ET_DAY_FMT.format(new Date(Date.now() - 86400000));
      const dmsY = ((await db.prepare("SELECT k, n FROM bot_stats WHERE day=? AND k LIKE 'dm_%'").bind(yday).all()).results) || [];
      const q = await db.prepare('SELECT SUM(CASE WHEN startedAt IS NOT NULL THEN 1 ELSE 0 END) AS running, SUM(CASE WHEN startedAt IS NULL THEN 1 ELSE 0 END) AS waiting FROM scan_queue').first();
      const fails = ((await db.prepare("SELECT at, msg FROM bot_log WHERE kind IN ('scan','rescan','scan_bg') ORDER BY at DESC LIMIT 8").all()).results) || [];
      const dmFails = ((await db.prepare("SELECT at, kind, msg FROM bot_log WHERE kind LIKE 'dm_%' ORDER BY at DESC LIMIT 8").all()).results) || [];
      // The last day's DM failures, grouped by what went wrong (no names).
      let dmFailKinds = {}; try { for (const f of (((await db.prepare("SELECT kind, msg FROM bot_log WHERE kind LIKE 'dm_%' AND at > ?").bind(Date.now() - 86400000).all()).results) || [])) {
        const k = f.kind + ': ' + String(f.msg || '').replace(/^[^:]{1,60}:\s*(?=(send|part|try|gave)\b)/i, '').replace(/^(contact|warn|resend|reset) @\S+/i, '$1').replace(/@\S+/g, '@…').replace(/\d{4,}/g, '#').replace(/try \d+/g, 'try n').replace(/part \d+\/\d+/g, m => m.replace(/\d+\//, 'n/')).slice(0, 140);
        dmFailKinds[k] = (dmFailKinds[k] || 0) + 1; } } catch (e) {}
      let dmq = null; try { dmq = await db.prepare('SELECT COUNT(*) AS n, MAX(tries) AS t FROM dm_retry').first(); } catch (e) {}
      // Same pass given (or received) twice on one swap day, among swaps still on.
      let dupes = null; try {
        const ms = ((await db.prepare("SELECT a, b, aGets, bGets, dueAt FROM swap_matches WHERE status IN ('pending','sending','warned','sent') AND dueAt > ?").bind(Date.now() - 30 * 3600000).all()).results) || [];
        const sd = ms2 => ET_DAY_FMT.format(new Date(ms2 - 7 * 3600000));
        const g = new Map(), r = new Map(), bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
        for (const m of ms) { const d = sd(Number(m.dueAt)); bump(g, `${m.b}|${m.aGets}|${d}`); bump(g, `${m.a}|${m.bGets}|${d}`); bump(r, `${m.a}|${m.aGets}|${d}`); bump(r, `${m.b}|${m.bGets}|${d}`); }
        // Plus called-off swaps on the side that had been told to buy (they may have bought it).
        const off = ((await db.prepare("SELECT a, b, aGets, bGets, dueAt, warnA, warnB, doneA, doneB FROM swap_matches WHERE status IN ('cancelled','cancelling') AND dueAt > ?").bind(Date.now() - 30 * 3600000).all()).results) || [];
        const g2 = new Map(g);
        for (const m of off) { const d = sd(Number(m.dueAt)); if (m.warnB || m.doneB) bump(g2, `${m.b}|${m.aGets}|${d}`); if (m.warnA || m.doneA) bump(g2, `${m.a}|${m.bGets}|${d}`); }
        dupes = { givenTwice: [...g.values()].filter(n => n > 1).length, givenTwiceCountingCalledOff: [...g2.values()].filter(n => n > 1).length, receivedTwice: [...r.values()].filter(n => n > 1).length, swaps: ms.length };
      } catch (e) { dupes = { error: String(e.message || e).slice(0, 80) }; }
      // Swaps by hour around now (no names): how many matches, how many sides warned / contacted.
      let hours = []; try { hours = ((await db.prepare(`SELECT dueAt, COUNT(*) AS matches, SUM(CASE WHEN warnA IS NOT NULL THEN 1 ELSE 0 END) + SUM(CASE WHEN warnB IS NOT NULL THEN 1 ELSE 0 END) AS warnedSides,
          SUM(CASE WHEN doneA IS NOT NULL THEN 1 ELSE 0 END) + SUM(CASE WHEN doneB IS NOT NULL THEN 1 ELSE 0 END) AS contactedSides, COUNT(DISTINCT a) + COUNT(DISTINCT b) AS people,
          SUM(CASE WHEN status IN ('cancelled','cancelling') THEN 1 ELSE 0 END) AS calledOff,
          ROUND(MAX(dueAt - createdAt) / 60000.0) AS madeMinutesAheadMax, MIN(createdAt) AS firstMade
          FROM swap_matches WHERE dueAt BETWEEN ? AND ? GROUP BY dueAt ORDER BY dueAt`).bind(Date.now() - 12 * 3600000, Date.now() + 6 * 3600000).all()).results || [])
          .map(h => ({ ...h, dueAt: new Date(h.dueAt).toISOString().slice(0, 16), firstMade: h.firstMade ? new Date(h.firstMade).toISOString().slice(0, 16) : null })); } catch (e) {}
      const dms = ((await db.prepare("SELECT k, n FROM bot_stats WHERE day=? AND (k LIKE 'dm_%' OR k LIKE 'confirm_%' OR k = 'dupe_calledoff' OR k = 'fail')").bind(day).all()).results) || [];
      return { today: Object.fromEntries(st.map(x => [x.k, x.n])), running: q && q.running, waiting: q && q.waiting, recent: await kvj('scan_perf_v1'), dmsToday: Object.fromEntries(dms.map(x => [x.k, x.n])), dmsYesterday: Object.fromEntries(dmsY.map(x => [x.k, x.n])), dmRetryQueue: dmq, dmAudit: await (async () => { try { const a = JSON.parse((await env.RATEBOARD_KV.get('dm_audit_' + Date.UTC(2026, 10, 5, 17))) || 'null'); return a && { checked: a.done.length, ok: a.ok.length, resent: a.resent.length, held: (a.pending || []).length, couldntCheck: a.failed.length, finished: !!a.finished, stopped: a.aborted || null }; } catch (e) { return null; } })(), swapHours: hours, dupes, fc: await (async () => { try { const g = await kvj(FC_GL_KEY) || {}; const d = fcEtDay(Date.now()), sc = await kvj(`boostsched_v2_soccer_${d}`);
        let lineups = 0; for (const e of ((sc && sc.events) || [])) { const l = await kvj(`fclineup_v1_${e.id}`); if (l && l.out) lineups++; }
        return { gamelog: { queue: (g.q || []).length, mlsQueue: (g.q || []).filter(x => /@2025/.test(String(x))).length, mlsRaxFixed: g.mlsFixed || 0, playersToday: g.today || 0, playersAll: g.players || 0, rows: g.rows || 0, raxSet: g.raxSet || 0, lastRun: g.last ? new Date(g.last).toISOString() : null, fails: g.fails || 0, lastErr: g.lastErr || null },
          today: { day: d, games: sc ? sc.games : null, scheduleAt: sc ? new Date(sc.at).toISOString() : null, lineupsOut: lineups },
          boosterLabels: await kvj('fc_booster_labels') }; } catch (e) { return { error: String(e.message || e).slice(0, 120) }; } })(), confirmRun: await (async () => { try { const d = new Date(Date.now() + 30 * 60000 - 7 * 3600000); const day = ET_DAY_FMT.format(d); return { day, ...(JSON.parse((await env.RATEBOARD_KV.get('confirm_run_' + day)) || 'null') || {}) }; } catch (e) { return null; } })(), matchLog: await (async () => { try {
        const f = ((await db.prepare("SELECT at, kind, msg FROM bot_log WHERE kind IN ('matching','swap_tick','match') ORDER BY at DESC LIMIT 10").all()).results) || [];
        const runs = ((await db.prepare('SELECT hour, at FROM swap_runs ORDER BY hour DESC LIMIT 12').all()).results) || [];
        const st2 = ((await db.prepare("SELECT day, k, n FROM bot_stats WHERE k IN ('matches','match_runs','match_refresh') ORDER BY day DESC LIMIT 12").all()).results) || [];
        return { fails: f.map(x => ({ at: new Date(x.at).toISOString().slice(5, 19), kind: x.kind, msg: String(x.msg || '').replace(/@[A-Za-z0-9._-]+/g, '@…').slice(0, 300) })), runs: runs.map(r => r.hour + ' ' + new Date(r.at).toISOString().slice(11, 19)), stats: st2 };
      } catch (e) { return { error: String(e.message || e).slice(0, 200) }; } })(), dmFailures: dmFails.map(f => ({ at: new Date(f.at).toISOString().slice(11, 19), kind: f.kind, msg: String(f.msg || '').replace(/@[A-Za-z0-9._-]+/g, '@…').replace(/^[A-Za-z0-9._-]{1,40}:/, '…:').slice(0, 160) })),
        dmFailKinds, lastFailures: fails.map(f => ({ at: new Date(f.at).toISOString(), msg: String(f.msg || '').replace(/^[^:]{1,60}:\s*/, '') })) };
    } catch (e) { return { error: String(e.message || e).slice(0, 100) }; } })(),
    // Slow database calls and slow page opens (path only - no query values, no names).
    slowCalls: (await readSlow(env)).slice(0, 30).map(c => ({ at: c.at, ms: c.ms, sql: String(c.sql || '').replace(/'[^']*'/g, "'?'").slice(0, 110),
      where: String(c.where || '').replace(/([?&](op|collector|queue|page)=[a-z0-9_]+)|[?&][^&]*/gi, '$1').slice(0, 60), err: c.err ? String(c.err).slice(0, 80) : undefined })),
    fcReal: await fcRealCheck(env).catch(e => String(e && e.message)),
    realSched: await realSchedStatus(env).catch(e => String(e && e.message)),
    navDiag: await kvj('navdiag'), aiResell: await kvj('ai_resell_check_0101b'), boosterTypes: await kvj('booster_types_v1'), giveSweep: await kvj('give_sweep_v1'),
    raxGap: await raxGapStatus(env).catch(e => String(e && e.message)),
    glHoles: await glHoleStatus(env).catch(e => String(e && e.message)),
    oneOffsRun: await kvj(ONE_OFF_KEY), dhFix2: await (async () => { const x = await kvj(DH2_KEY); if (x && x.q) { x.of = x.q.length; delete x.q; } return x; })(), outgive: await kvj('outgive_clear_1119_n'), staleUndo: await kvj('stale_undo_1119_n'), repeatClear: await kvj('repeat_clear_1119_n'), mktProbe: await kvj('market_page_probe_1119b'), cbbMarket: await (async () => { const st = await kvj(MARKET_KEY); if (!st) return null; const l = st.lanes || {}; return { cur: st.cur || null, at: st.at || null, windowsDone: Object.values(l).filter(x => x.done).length, rows: Object.values(l).reduce((a, x) => a + (x.rows || 0), 0), pages: Object.values(l).reduce((a, x) => a + (x.pages || 0), 0), errs: Object.values(l).map(x => x.err).filter(Boolean).slice(0, 3), last: st.last || null, cool: st.coolUntil || null, pause: st.pause || null, idle: !!st.idle }; })(), pushStats: await kvj('push_stats'), staleClear: await kvj('stale_clear_1119_n'), modVoid1119: await kvj('mod_void_1119_n'), swapsHold: await (async () => { const h = await kvj('swaps_hold'); return h ? { at: h.at, off: h.off || 0, off160: h.off160 || 0, last: h.last || null, probe: h.probe || null } : { lifted: Number(await env.RATEBOARD_KV.get('swaps_hold_lifted')) || null }; })(), dfs: await (async () => { const o = await kvj('dfs_props_v1'); if (!o) return null; const evs = Object.values(o.ev || {}); const bks = {}; let props = 0;
      for (const v of evs) for (const m of Object.values(v.props || {})) for (const pl of Object.values(m)) { props++; for (const b of Object.keys(pl)) bks[b] = (bks[b] || 0) + 1; }
      return { events: (o.events || []).length, pulled: evs.length, props, books: bks, kalshi: o.kalshi, lastPull: o.lastPull, used: o.used, credits: o.credits, errs: o.errs }; })(), tgErr: await env.RATEBOARD_KV.get('tgfeed_err'), tgFeed: await (async () => { try { const v = JSON.parse((await env.RATEBOARD_KV.get('tgfeed_v1')) || 'null'); return v ? { left: (v.q || []).length, total: v.total, n: v.n, rows: v.rows, rax: v.rax, fails: v.fails, lastErr: v.lastErr, restBy: v.restBy, by: v.by, done: v.done } : null; } catch (e) { return null; } })(), grpDm: await grpDmStatus(env), botSwitch: await kvj('bot_switch_1127'), swapDm: await (await import('../../lib/swapdm.js')).dmStatus(env, env.RATEBOARD_DB).catch(e => String(e.message).slice(0, 80)), automodUnsure: await kvj('automod_unsure'), automod: await (async () => { try { const l = JSON.parse((await env.RATEBOARD_KV.get('board_automod_log_v1')) || '[]'); return { actions: l.length, removed: l.filter(x => x.act === 'removed').length, deleted: l.filter(x => x.why === 'deleted').length, closed: l.filter(x => x.why === 'closed').length, notyours: l.filter(x => x.why === 'notyours').length, flagged: l.filter(x => x.act === 'flag').length, last: l[0] && l[0].at, err: await env.RATEBOARD_KV.get('automod_err'), swapSweep: await kvj('swcm_sweep'), swapErr: await env.RATEBOARD_KV.get('swcm_err'), resting: !!(await env.RATEBOARD_KV.get('automod_rest')) }; } catch (e) { return null; } })(), verified: await (async () => { try { const db = env.RATEBOARD_DB; const a = await db.prepare('SELECT COUNT(*) AS n, MIN(openedAt) AS first, MAX(openedAt) AS last FROM swap_dm WHERE channelId IS NOT NULL').first(); const b = await db.prepare('SELECT COUNT(*) AS n FROM swap_ver').first().catch(() => null); return { chats: a && a.n, verified: b && b.n }; } catch (e) { return String(e.message); } })(), oddsCredits: await (async () => { const o = await kvj('pred_odds_v2'); if (!o) return null; const d = ET_DAY_FMT.format(new Date()), today = o.clog && o.clog[d] != null ? (Number(o.used) || 0) - o.clog[d] : null; return { remaining: Number(o.credits) || null, used: Number(o.used) || null, today, budget: PRED_DAY_BUDGET, fast: today == null || today < PRED_DAY_BUDGET, log: o.clog || null }; })(), swapDiag: await kvj('diag_swap_1109b'), scanProbe: await kvj('diag_scanprobe_1110'), swapsBack: await kvj('swaps_back_1129'), noAccessOps: await kvj('noaccess_ops_v1'), accessErr: await kvj('access_err_v1'), botLane: { last: await kvj('gap_push_last'), restingUntil: await (async () => { try { const h = Number(await env.RATEBOARD_KV.get('botlane_hold')); return h > Date.now() ? new Date(h).toISOString() : null; } catch (e) { return null; } })(), done: !!(await (async () => { try { return await env.RATEBOARD_KV.get('botlane_done_1130'); } catch (e) { return null; } })()) }, fcPlanTimes: await kvj('fcplan_times'), nflRestale: await kvj('nfl_restale_1130_n'), nbaRestale: await kvj('nba_restale_1130_n'), botMain: await kvj('botmain_last'), boostOut: await kvj('boostout_diag'), replies1217: await kvj('rr1217'), replies1217b: await kvj('rr1217b'), replies1217c: await kvj('rr1217c'), replies1217d: await kvj('rr1217d'), replies1218: await kvj('rr1218'), pastDayNudge: await kvj('pdn_stat'), jsErrors: await (async () => { try { const day = new Date(Date.now() - 9 * 3600000 - 2 * 86400000).toISOString().slice(0, 10);
        const r = await db.prepare("SELECT day, page, msg, src, n FROM js_errors WHERE day >= ? AND (fixed IS NULL OR fixed = '') ORDER BY n DESC LIMIT 25").bind(day).all(); return (r && r.results) || []; } catch (e) { return null; } })(), avFill: await kvj('avfill_stat'), backupCheck: await kvj('backup_check'), haliDiag: await kvj('hali_diag_1217'), injProbe: await kvj('inj_probe_1217'), injCheck: await kvj('inj_check_1217c'), activeDiag: await kvj('active_diag_1218'), supNudge: await kvj('supnudge_check_1218'), supLog: await kvj('suplog_check_1218'), supSkip: await kvj('supskip_1218'), budgetCheck: await kvj('budget_check_1218b'), collDiag: await kvj('coll_diag_1218'), retalClear: await kvj('retal_clear_1218'), retalRestore: await kvj('retal_restore_1218'), reporterRates: await kvj('rrc_1218'), aiCheck: await kvj('ai_check_1218b'), aiProbe: await kvj('ai_probe_1218'), aiCheckC: await kvj('ai_check_1218d'), aiCheckE: await kvj('ai_check_1218e'), aiCheckF: await kvj('ai_check_1218f'), aiCheckG: await kvj('ai_check_1218g'), aiCheckH: await kvj('ai_check_1218h'), aiCheckI: await kvj('ai_check_1218i'), aiInvite: await kvj('ai_invite_1218'), aiCheckJ: await kvj('ai_check_1218j'), aiCheckK: await kvj('ai_check_1218k'), aiCheckL: await kvj('ai_check_1218l'), aiCheckM: await kvj('ai_check_1218m'), aiCheckN: await kvj('ai_check_1218n3'), aiCost: await kvj('ai_cost_diag_1218b'), aiOpen: await kvj('ai_open_1218'), aiCap: await kvj('ai_cap_1218'), aiGrind: await kvj('ai_grind_check_1218'), aiScope: await kvj('ai_scope_check_1218'), aiSales: await kvj('ai_sales_check_1218'), pollard: await kvj('pollard_diag_1218'), aiPro: await kvj('ai_pro_check_1218'), cousins: await kvj('cousins_diag_1218'), bulkVerify: await (async () => { try { const v = (JSON.parse((await env.RATEBOARD_KV.get('bulk_state_v2')) || '{}') || {}).verify; return v ? { checked: v.checked, pulled: v.pulled, downTo: v.lastPrice, done: !!v.done } : null; } catch (e) { return null; } })(), aiTok: await kvj('ai_tok_diag_1218b'), boostDiag: await kvj('boost_diag_1218'), aiTos: await kvj('ai_tos_check_1218'), aiOtd: await kvj('ai_otd_check_1218b'), aiEarn: await kvj('ai_earn_check_1218c'), fcBayern: await kvj('fc_bayern_diag_1218e'), leakDiag: await kvj('leak_diag_1218c'), realDocs: await (async () => { try { const v = JSON.parse((await env.RATEBOARD_KV.get('real_docs_v1')) || 'null'); return { at: v && v.at, pages: v && v.pages, chars: v && v.chars, terms: !!(v && v.list && v.list[0] && v.list[0].terms !== undefined), lastTry: JSON.parse((await env.RATEBOARD_KV.get('real_docs_last_try')) || 'null'), locked: !!(await env.RATEBOARD_KV.get('real_docs_lock2')) }; } catch (e) { return null; } })(), polls: await kvj('polls_stat'), pollsSample: await (async () => { try { const { pollsView } = await import('./polls.js'); const v = await pollsView(env, new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }));
        return { counts: v.counts, otd: v.otd.slice(0, 10), karma: v.karma.slice(0, 12), iowa: v.karma.filter(r => /IOWA|ORST/.test(r.teams || '')), players: (v.players || []).slice(0, 8), noLines: (v.noLines || []).slice(0, 6) }; } catch (e) { return String(e.message).slice(0, 80); } })(), pollProbe: await kvj('pollprobe_1217'), pollProbe2: await kvj('pollprobe_1217b'), pollProbe3: await kvj('pollprobe_1217c'), pollProbe4: await kvj('pollprobe_1217d'), pollProbe5: await kvj('pollprobe_1217e'), pollProbe6: await kvj('pollprobe_1217f'), cfbFaces: await kvj('cfbface_stat'), fcLineupPush: await kvj('fclu_push_stat'), quietHeld: await (async () => { const a = await kvj('qheld_idx'); return Array.isArray(a) ? a.length : 0; })(), boostFirstGame: await (async () => { const f = await kvj('push_firstgame_v1'); if (!f) return null; return { at: f.at, src: f.src || 'espn', ok: f.ok || null, m: Object.fromEntries(Object.entries(f.m || {}).map(([k, t]) => [k, new Date(t).toISOString()])) }; })(), boostRemUsers: await (async () => { const a = await kvj('push_boost_users_v1'); return Array.isArray(a) ? a.length : null; })(), boostRebuild: await kvj('push_boost_rebuild'), feedWatch: await kvj('feedwatch_state'), fcLu: await (async () => { try { const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      const sc = await kvj('boostsched_v2_soccer_' + f); if (!sc) return 'no sched ' + f; const poll = (await kvj('fclineup_poll_v1')) || {};
      return { day: f, schedAt: sc.at, n: (sc.events || []).length, ev: await Promise.all((sc.events || []).slice(0, 14).map(async e => { const c = await kvj('fclineup_v1_' + e.id); return [e.id, e.lg, e.at.slice(11, 16), c ? (c.out ? 'out' : 'none') : 'nocache', c ? Math.round((Date.now() - c.at) / 60000) : null, poll[e.id] ? Math.round((Date.now() - poll[e.id]) / 60000) : null]; })) }; } catch (e) { return String(e.message); } })(), footMatch: await (async () => { const m = await kvj('boostmatch_v2_ncaaf'); if (!m) return null; const pick = ['UTAH', 'TTU', 'BSU', 'SDSU', 'UGA', 'TEX', 'IU', 'UCLA']; return { at: m.at, avgPts: m.avgPts, players: Object.keys(m.sos || {}).length, f: Object.fromEntries(Object.entries(m.f).map(([g, o]) => [g, Object.fromEntries(pick.map(t => [t, o[t]]))])) }; })(), predUse: await (async () => { try { const A = (await kvj('pred_ualert_v1')) || {}; const al = Object.values(A);
      let keys = [], cur; do { const r = await env.RATEBOARD_KV.list({ prefix: 'pred_bets_v1_', cursor: cur }); keys.push(...r.keys.map(k => k.name)); cur = r.list_complete ? null : r.cursor; } while (cur);
      let bets = 0, open = 0, wk = 0, now = Date.now(); const ppl = []; for (const k of keys) { const l = (await kvj(k)) || []; if (!l.length) continue; ppl.push(l.length); bets += l.length;
        open += l.filter(b => !b.result && !b.settled && !b.won && b.status !== 'settled').length; if (l.some(b => now - (Number(b.at || b.ts) || 0) < 7 * 86400000)) wk++; }
      let ports = 0; cur = null; do { const r = await env.RATEBOARD_KV.list({ prefix: 'pred_port_v1', cursor: cur }); ports += r.keys.length; cur = r.list_complete ? null : r.cursor; } while (cur);
      return { alertsSetUp: al.length, alertsOn: al.filter(x => x && x.enabled).length, membersWithBets: ppl.length, betsLogged: bets, membersBetThisWeek: wk, linkedPortfolios: ports, sample: (keys.length ? Object.keys(((await kvj(keys[0])) || [])[0] || {}) : []) }; } catch (e) { return String(e.message || e); } })(), pushTbl: await (async () => { try { const db = env.RATEBOARD_DB, t = await db.prepare("SELECT sql FROM sqlite_master WHERE name='push_subs'").first(), n = await db.prepare('SELECT COUNT(*) AS r, COUNT(DISTINCT key) AS a, COUNT(DISTINCT endpoint) AS d FROM push_subs').first();
      return { perAccount: /endpoint, key\)/.test((t && t.sql) || ''), rows: n.r, accounts: n.a, devices: n.d }; } catch (e) { return { err: String(e.message).slice(0, 80) }; } })(), modPreview: await kvj('mod_preview_v1'), tzCounts: await kvj('diag_tz_1112'), untouch: await kvj('diag_untouch_1112'), keepProbe: await kvj('diag_keep_1112'), top15: await kvj('oneoff_top15_1112'), fairAcc: await kvj('oneoff_fairacc_1127c'),  dmPurge: await kvj('dm_purge_1112_n'), dennisProbe: await kvj('diag_dennis_1112b'), bulkState: await kvj('bulk_state_v2'), oddsKeySet: !!env.ODDS_API_KEY, predPause: await kvj('pred_pause_v1'), predLiveClock: await (async () => { const x = await kvj('pred_liveclock_v1') || {}; return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, { live: (v.live || []).length, ago: Math.round((Date.now() - (v.at || 0)) / 1000) }])); })(), predGx: await (async () => { const x = await kvj('pred_gamextra_v1') || {}; const v = Object.values(x); return { games: v.length, a3: v.filter(e => (e.a3 || []).some(Boolean)).length, teamHist: v.filter(e => (e.th || []).some(Boolean)).length }; })(), predSlipFit: await kvj('pred_slipfit_v1'), diskTidy: await kvj('disk_tidy_last'), marketWipe: await kvj('oneoff_market_wipe_1116'), predStore: await (async () => { const o = {}; for (const k of ['pred_ev_v1', 'pred_recent_v1', 'pred_odds_v2', 'pred_real_open', 'bulk_state_v2']) { const v = await env.RATEBOARD_KV.get(k); o[k] = v ? v.length : 0; }
      try { for (const t of ['bulk_listings', 'bulk_results']) { const r = await env.RATEBOARD_DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first().catch(() => null); o[t] = r ? r.n : null; } } catch (e) {} return o; })(), realBusy: await realBusy(env), dmPredAsk: await (async () => { const x = await kvj('dm_predask_v1'); return x ? { sent: (x.sent || []).length, noChat: (x.noChat || []).length, notFound: (x.notFound || []).length, failed: (x.failed || []).length } : null; })(), dmPromo: await (async () => { const x = await kvj('dm_promo_' + Date.UTC(2026, 10, 17, 21, 0, 0)); return x ? { total: x.total, sent: x.sent, skipped: x.skipped, failed: x.failed, startedAt: x.startedAt } : null; })(), predSlipDay: await (async () => { try { const day = ET_DAY_FMT.format(new Date()), db = env.RATEBOARD_DB;
        const r = (await db.prepare("SELECT sport, live, COUNT(*) AS n, COUNT(DISTINCT mid) AS m, SUM(CASE WHEN dv > 0 THEN dv ELSE 0 END) AS vol, MIN(at) AS t0, MAX(at) AS t1 FROM pred_slip_log WHERE day=? GROUP BY sport, live").bind(day).all()).results || [];
        return { day, rows: r }; } catch (e) { return { err: String(e.message || e).slice(0, 80) }; } })(), predSlip: await (async () => { try { if (!((await kvj('pred_mkeys_v1')) || {}).px) await env.RATEBOARD_KV.delete('pred_mkeys_v1'); } catch (e) {} const S = (await kvj('pred_slip_v1')) || {}; const fit = {}; const med = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };
      for (const L of Object.values(S)) for (let i = 1; i < L.s.length; i++) { const [t0, v0, p0] = L.s[i - 1], [t1, v1, p1] = L.s[i], dv = v1 - v0;
        if (dv < 300 || t1 - t0 > 25000 || !(v0 > 0)) continue; const dp = Math.abs(p1 - p0) * 100, bin = v0 < 10000 ? '<10k' : v0 < 30000 ? '10-30k' : v0 < 100000 ? '30-100k' : '100k+';
        const F = fit[L.sp] = fit[L.sp] || { per1k: [], k: [], bins: {} }; F.per1k.push(dp / dv * 1000); F.k.push(dp * v0 / dv); (F.bins[bin] = F.bins[bin] || []).push(dp / dv * 1000); }
      const fitOut = Object.fromEntries(Object.entries(fit).map(([sp, F]) => [sp, { n: F.per1k.length, per1kMed: med(F.per1k), kMed: med(F.k), bins: Object.fromEntries(Object.entries(F.bins).map(([b, a]) => [b, { n: a.length, per1kMed: med(a) }])) }]));
      return { fit: fitOut, keys: await kvj('pred_mkeys_v1'), markets: Object.keys(S).length, samples: Object.values(S).reduce((a, x) => a + x.s.length, 0), eg: Object.values(S).slice(0, 2).map(x => x.s.slice(-6)) }; })(), predLinked: await (async () => {   // linked members' Real sync - no names (2026-11-23)
        const T = env.RS_USER_TOKENS || {}, keys = Object.keys(T).sort(); let users = {}; try { for (const r of ((await env.RATEBOARD_DB.prepare('SELECT key FROM users').all()).results || [])) users[r.key] = 1; } catch (e) {}
        const ul = new Set(Object.keys(users).map(k => k.toLowerCase().replace(/[^a-z0-9]/g, '_')));
        let A = {}; try { A = (await kvj('pred_ualert_v1')) || {}; } catch (e) {}
        const out = []; for (const k of keys) { const site = [...Object.keys(users)].find(u => u.toLowerCase().replace(/[^a-z0-9]/g, '_') === k); const x = await kvj('pred_port_v1_' + k) || (site ? await kvj('pred_port_v1_' + site.toLowerCase()) : null);
          out.push({ siteAccount: ul.has(k), synced: !!(x && x.at), minsAgo: x && x.at ? Math.round((Date.now() - x.at) / 60000) : null, positions: x && x.pos ? x.pos.length : null, err: (x && x.err) || null, alerts: !!(site && A[site.toLowerCase()] && A[site.toLowerCase()].enabled), tokenLen: String(T[k] || '').length }); }
        return { n: keys.length, siteUsers: Object.keys(users).length, list: out }; })(), predPort: await (async () => { const x = await kvj('pred_port_v1'); return x ? { at: x.at, n: (x.pos || []).length, err: x.err || null } : null; })(), predLiveBooks: await (async () => { const x = await kvj('pred_ev_v1'); return ((x && x.games) || []).filter(g => g.live).slice(0, 6).map(g => ({ game: g.game, real: g.sides.map(sd => sd.price), at: x.at, books: (g.sources || []).flatMap(z => z.bk || []).map(b => ({ t: b.t, p: b.p, ageS: b.u ? Math.round((x.at - b.u) / 1000) : null })) })); })(), jokeRestore: await kvj('joke_restore_1117'), otdBg: await kvj('otd_bg_last'), predSoccer: await (async () => { const x = await kvj('pred_ev_v1'), g = ((x && x.games) || []).filter(v => v.sport === 'soccer' && !v.locked && !v.kind), o = await kvj('pred_odds_v2') || {}; return { open: g.length, priced: g.filter(v => v.sides[0].fair != null).length, byCode: (x && x.inferred) || 0, blocked: (x && x.mismatch) || 0, leagues: (o.soccerKeys || []), checkedMinAgo: o.soccerAt ? Math.round((Date.now() - o.soccerAt) / 60000) : null }; })(), predSpread: await (async () => { const x = await kvj('pred_ev_v1'), g = ((x && x.games) || []).filter(v => v.kind === 'spread' && !v.locked), bk = v => (v.sources || []).flatMap(q => q.bk || []);   // counts only (2026-11-23)
        const pr = g.filter(v => v.sides[0].fair != null), evs = pr.flatMap(v => v.sides.map(q => q.ev)).filter(v => v != null);
        return { open: g.length, priced: pr.length, alertable: g.filter(v => bk(v).filter(b => b.x).length >= 2).length, books: pr.map(v => bk(v).length).sort((a, b) => a - b)[Math.floor(pr.length / 2)] ?? null, exact: pr.map(v => bk(v).filter(b => b.x).length).sort((a, b) => a - b)[Math.floor(pr.length / 2)] ?? null,
          evMax: evs.length ? Math.round(Math.max(...evs) * 1000) / 10 : null, evOver10: evs.filter(v => v > 0.10).length, bySport: g.reduce((a, v) => (a[v.sport] = (a[v.sport] || 0) + 1, a), {}) }; })(), predGames: await (async () => { const x = await kvj('pred_ev_v1'); const o = {}; for (const g of ((x && x.games) || [])) { const k = g.sport + (g.locked ? ':locked' : ':open'); o[k] = (o[k] || 0) + 1; } return o; })(), predLogo: await (async () => { const x = await kvj('pred_ev_v1'), od = await kvj('pred_odds_v2'); const sides = ((x && x.games) || []).flatMap(g => g.sides.map(sd => ({ sp: g.sport, k: sd.key, l: !!sd.logo }))); return { map: Object.keys((od && od.logo) || {}).length, mapKeys: Object.keys((od && od.logo) || {}).slice(0, 12), espn: Object.fromEntries(Object.entries((od && od.espn) || {}).map(([k, v]) => [k, (v.games || []).length + '@' + v.at])), withLogo: sides.filter(z => z.l).length, sides: sides.slice(0, 12) }; })(), passUpgrade: await kvj('pass_p2_stat'), siteBan: await (async () => { try { return await (await import('../../lib/siteban.js')).siteBanStats(env); } catch (e) { return null; } })(), boostRefresh: await (async () => { const x = await kvj('boostrefresh_v2'); return x ? { run: x.run, at: x.i, of: (x.steps || []).length, done: !!x.done, trying: x.tryI != null ? (x.steps[x.tryI] || []).join(' ') : null, crashed: x.crashed || [] } : null; })(), predEv: await (async () => { const x = await kvj('pred_ev_v1'); return x ? { settledSeen: Object.keys((await kvj('pred_settled_v1')) || {}).length, books: (() => { const c = {}; for (const g of (x.games || [])) for (const f of (g.sources || [])) for (const b of (f.books || [])) c[b] = (c[b] || 0) + 1; return c; })(), keys: x.keys, used: x.used, live: (x.games || []).filter(g => g.live).length, srcs: (x.games || []).map(g => (g.sources || []).length).join(','), at: x.at, n: (x.games || []).length,  errs: x.errs, realBytes: x.realBytes || null, credits: x.credits } : null; })(), draftTest: await (async () => { let l = []; try { l = JSON.parse((await env.RATEBOARD_KV.get('draft_contests_v1')) || '[]'); } catch (e) {}
      const out = []; for (const c of l.filter(c => c.type === 'sport').slice(-30)) { const x = await kvj(`draft_v1_sport_${c.id}`);
        out.push({ id: c.id, sport: c.sport, day: c.day, n: x && x.players && x.players.length, teams: x && x.players ? [...new Set(x.players.map(p => p.team))].join(' ') : null }); }
      return { n: l.length, games: l.filter(c => c.type === 'game').length, gameDays: l.filter(c => c.type === 'game').map(c => `${c.id}:${c.sport}:${c.day}`).join(' '), sport: out }; })(), modVoid: await kvj('mod_void_1115_n'), botFails6h: await (async () => { try { const rows = ((await env.RATEBOARD_DB.prepare('SELECT at, kind, msg FROM bot_log WHERE at > ? ORDER BY at').bind(Date.now() - 6 * 3600000).all()).results) || [];
      const o = {}; for (const r of rows) { const k = new Date(Number(r.at)).toISOString().slice(11, 14) + '00 ' + r.kind + ' | ' + String(r.msg || '').replace(/@[\w.\-]+/g, '@x').replace(/^[\w.\-]+:/, 'u:').replace(/(dropped|late)\s.*$/, '$1').replace(/(send)\s+(\d{3})?.*?"message":"([^"]{0,40}).*$/, '$1 $2 $3').replace(/(send)\s+(?!\d{3})(.{0,40}).*$/, '$1 $2').slice(0, 140); o[k] = (o[k] || 0) + 1; } return o; } catch (e) { return String(e.message); } })(), multDist: await (async () => {
      /* One-off (2026-11-15): card multiplier by rarity/label/rating band across members' passes - counts only. */
      try { const c = {}; let n = 0;
        for (const r of (((await env.RATEBOARD_DB.prepare("SELECT passes FROM swap_users WHERE passes IS NOT NULL AND active=1 LIMIT 120").all()).results) || [])) {
          let ps = []; try { ps = JSON.parse(r.passes) || []; } catch (e) {}
          for (const p of ps) { if (p.kind === 'team') continue; n++; const band = p.rating == null ? 'na' : p.rating >= 380 ? '380+' : String(Math.floor(p.rating / 50) * 50);
            const k = `${p.rarity}|${p.levelLabel}|${band}|${p.mult}`; c[k] = (c[k] || 0) + 1; } }
        return { n, c: Object.fromEntries(Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 80)) }; } catch (e) { return String(e.message); } })(), dmWin: await (async () => {
      /* One-off (2026-11-15): what the bot did 16:30-19:00 UTC - claims per minute and its log, names hidden. */
      try { const t0 = Date.UTC(2026, 10, 15, 16, 30), t1 = Date.UTC(2026, 10, 15, 19, 0), db = env.RATEBOARD_DB;
        const per = {}, add = (t, k) => { if (t >= t0 && t <= t1) { const m = new Date(t).toISOString().slice(11, 16); (per[m] || (per[m] = {}))[k] = ((per[m] || {})[k] || 0) + 1; } };
        for (const r of (((await db.prepare('SELECT dueAt, warnA, warnB, doneA, doneB FROM swap_matches WHERE dueAt >= ? AND dueAt <= ?').bind(t0, t1 + 3600000).all()).results) || []))
          for (const sd of ['A', 'B']) { if (r['warn' + sd]) add(Number(r['warn' + sd]), 'w' + new Date(Number(r.dueAt)).getUTCHours()); if (r['done' + sd]) add(Number(r['done' + sd]), 'd' + new Date(Number(r.dueAt)).getUTCHours()); }
        const log = (((await db.prepare('SELECT at, kind, msg FROM bot_log WHERE at >= ? AND at <= ? ORDER BY at LIMIT 400').bind(t0, t1).all()).results) || [])
          .map(r => new Date(Number(r.at)).toISOString().slice(11, 19) + ' ' + r.kind + ' ' + String(r.msg || '').replace(/@[\w.\-]+/g, '@x').replace(/^[\w.\-]+:/, 'u:').slice(0, 120));
        let runs = null; try { runs = (((await db.prepare('SELECT minute FROM dm_runs WHERE at >= ? AND at <= ? ORDER BY minute').bind(t0, t1).all()).results) || []).map(r => r.minute.slice(11)); } catch (e) {}
        return { per, log, runs }; } catch (e) { return String(e.message); } })(), dmTiming: await (async () => {
      /* How late swap DMs go out (2026-11-13): per swap hour in the last 12h,
         minutes from the hour to each side's warning and swap DM (counts only). */
      try { const rows = ((await env.RATEBOARD_DB.prepare("SELECT dueAt, createdAt, warnA, warnB, doneA, doneB FROM swap_matches WHERE dueAt > ? AND dueAt < ? AND status NOT IN ('cancelled','cleared')").bind(Date.now() - 12 * 3600000, Date.now() + 3600000).all()).results) || [];
        const by = {}; const q = (a, p) => a.length ? Math.round(a.sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] / 60000 * 10) / 10 : null;
        for (const r of rows) { const h = new Date(Number(r.dueAt)).toISOString().slice(5, 13), o = by[h] || (by[h] = { done: [], warn: [], lag: [], none: 0 });
          for (const s of ['A', 'B']) { if (r['done' + s]) o.done.push(Number(r['done' + s]) - Number(r.dueAt)); else o.none++; if (r['warn' + s]) { o.warn.push(Number(r['warn' + s]) - Number(r.dueAt)); o.lag.push(Number(r['warn' + s]) - Math.max(Number(r.dueAt) - 30 * 60000, Number(r.createdAt) || 0)); } } }   // lag: from when it could first go out (a swap found at :48 can't be warned at :30)
        return Object.fromEntries(Object.entries(by).map(([h, o]) => [h, { sides: o.done.length + o.none, noDm: o.none, dmMedianMin: q(o.done, .5), dm90Min: q(o.done, .9), dmMaxMin: q(o.done, 1), warnMedianMin: q(o.warn, .5), warnMaxMin: q(o.warn, 1), warnLag90Min: q(o.lag, .9), warnLagMaxMin: q(o.lag, 1), noWarn: o.done.length + o.none - o.warn.length }])); } catch (e) { return String(e.message); } })(), modSummary: await kvj('mod_summary_v1'), modReopen: await kvj('mod_reopen_1130_n'), golfLane: await kvj('golflane_last'), g16: await (async () => { const v = await kvj('g16_v1'); return v ? { listed: v.listed, off: v.off, hold: v.hold, last: v.last } : null; })(), golfHoles: await kvj('golfholes_v1'), espnGate: await (async () => { const o = { hold: await kvj('espn_gate_v1'), procs: [] }; try { const l = await env.RATEBOARD_KV.list({ prefix: 'espn_stats_' }); for (const k of (l.keys || [])) o.procs.push([k.name.slice(11), await kvj(k.name)]); } catch (e) {} return o; })().catch(() => null), ufcFighters: await (async () => { const c = await kvj('ufc_fighters_v1'); return c ? { done: !!c.done, n: (c.list || (c.part && c.part.list) || []).length, have: c.have ?? null, missing: c.missing ?? null } : null; })(), keys: { cfbd: !!(env.CFBD_KEY || await env.RATEBOARD_KV.get('datakey_cfbd').catch(() => null)), cfbHeads: await (async () => { try { const c = JSON.parse((await env.RATEBOARD_KV.get('cfb_espn_v2')) || 'null'); return c ? { n: c.n, at: c.at } : null; } catch (e) { return null; } })(), apiFootball: !!(env.API_FOOTBALL_KEY || await env.RATEBOARD_KV.get('datakey_af').catch(() => null)), afCallsToday: Number(await env.RATEBOARD_KV.get('af_used_' + new Date().toISOString().slice(0, 10)).catch(() => 0)) || 0, balldontlie: !!env.BALLDONTLIE_KEY }, feeds: await (async () => { const o = {}; try { const l = await env.RATEBOARD_KV.list({ prefix: 'feed_usage_' }); for (const k of (l.keys || [])) { const v = await kvj(k.name); if (v && Date.now() - v.at < 3 * 3600000) o[k.name.slice(11)] = v.usage; } } catch (e) {} return o; })().catch(() => null), topNow: await (async () => { const d = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }); const c = await kvj('boosttop_v20_' + d); return c ? { at: Math.round((Date.now() - c.at) / 60000), n: Object.fromEntries(Object.entries(c.sports || {}).map(([k, v]) => [k, (v || []).length])) } : null; })().catch(() => null), usSched: await (async () => { const o = {}; for (const sp of ['ncaaf', 'nfl', 'nba', 'ncaam', 'nhl']) for (let i = 0; i < 3; i++) { const d = new Date(Date.now() + i * 86400000).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }); const c = await kvj(`boostsched_v2_${sp}_${d}`); o[sp + ' ' + d] = c ? [c.src || 'espn', c.games, c.miss || [], Math.round((Date.now() - c.at) / 60000)] : null; } return o; })().catch(() => null), fcSched: await (async () => { const o = {}; for (let i = 0; i < 5; i++) { const d = new Date(Date.now() + i * 86400000).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }); const c = await kvj('boostsched_v2_soccer_' + d); o[d] = c ? [c.src || 'espn', c.games, c.miss || [], Math.round((Date.now() - c.at) / 60000)] : null; } return o; })().catch(() => null), modBannedNow: await env.RATEBOARD_DB.prepare('SELECT COUNT(*) AS n FROM mod_state WHERE banned=1').first().then(r => r.n).catch(e => String(e.message)), modError: await kvj('mod_error_v1'), rateRecheck: await kvj('rate_recheck_v1'), modLast: await env.RATEBOARD_KV.get('mod_last_v1'), boostProbe: await kvj('diag_boostprobe_1110d'), wilt: null, multProbe: await kvj('diag_multprobe_1111'), nicheCounts: await (async () => { const x = await kvj('swap_ownercounts_v4'); if (!x) return null; const v = Object.values(x.n || {}); return { at: new Date(x.at).toISOString().slice(11, 19), active: x.active, read: x.read, players: v.length, under20: v.filter(c => c < 20).length, max: Math.max(0, ...v) }; })(), dhFix: await (async () => { const x = await kvj('dhfix_v1'); return x ? { season: (DH_SEASONS[x.i] || ['done']).join(':'), pos: x.pos, of: x.ids ? x.ids.length : null, fixed: x.fixed, done: x.log, at: x.at } : null; })(), marketAccount: { busyWithMarket: await marketBusy(env), lastGapHelp: await kvj('gap_push_last') }, budget: await jobOverBudget(env) ? 'over' : 'ok' }, null, 1);
  const res = new Response(body, { headers: { 'content-type': 'application/json', 'cache-control': 'max-age=60' } });
  try { await caches.default.put(ck, res.clone()); } catch (e) {}
  return res;
}

export async function onRequestGet(ctx) {
  ctx = Object.assign({}, ctx, { env: watchEnv(ctx.env, ctx.request, ctx.waitUntil) });
  const { request, env } = ctx;
  const url = new URL(request.url);
  const origin = url.origin;
  const ttl = readTtl(url);

  /* Swap DMs ride the once-a-minute collector tick, on their own account.
     On the droplet they have their own minute timer (ticks=1) instead
     (2026-11-15: a slow game-log slice held the collector for up to 20
     minutes, so the swap DMs and matching only ran every few minutes and the
     1pm ET swaps went out 14+ minutes late or not at all). */
  const onDroplet = !!(globalThis.process && globalThis.process.env && globalThis.process.env.ROLE);
  if (((url.searchParams.get('queue') === 'next' && !onDroplet) || (url.searchParams.get('ticks') === '1' && onDroplet && url.searchParams.get('k') && url.searchParams.get('k') === await dmTickKey(env))) && ctx.waitUntil) {
    /* Which minute job is running (2026-12-20: the jobs process ran out of memory every minute and nothing said which job). Read by server/app.mjs. */
    const __JR = globalThis.__jobRun || (globalThis.__jobRun = new Map());
    const __wu = (name, p) => { const key = name + '#' + Math.random().toString(36).slice(2, 6); __JR.set(key, Date.now()); if (globalThis.__jobRunChanged) globalThis.__jobRunChanged(); ctx.waitUntil(Promise.resolve(p).finally(() => { __JR.delete(key); if (globalThis.__jobRunChanged) globalThis.__jobRunChanged(); })); };
    __wu('swapTick', swapTick(env).catch(() => {}));
    // The swaps' warnings and contacts in a run of their own (its own 30 seconds).
    /* Two DM runs a minute (2026-11-06): one now and one 27s later, each with its own
       ~26s of sending, so a big hour's warnings go out about twice as fast (still 3s apart). */
    __wu('job@10405', (async () => { const k = await dmTickKey(env); if (!k) return;
      await fetch(`${origin}/api/swaps?op=dmtick&k=${k}`, { cf: { cacheTtl: 0 } }).catch(() => {});
      // On the droplet one run uses the whole minute (no 30-second cutoff), so no second run.
      if (globalThis.process && globalThis.process.env && globalThis.process.env.ROLE) return;
      await new Promise(r => setTimeout(r, 27000));
      await fetch(`${origin}/api/swaps?op=dmtick&k=${k}&half=2`, { cf: { cacheTtl: 0 } }).catch(() => {}); })().catch(() => {}));
    // Pass scans whose page went away, carried on by the server in a run of their own (2026-11-08).
    __wu('job@10412', (async () => { const k = await dmTickKey(env); if (!k) return;
      await fetch(`${origin}/api/swaps?op=scantick&k=${k}`, { cf: { cacheTtl: 0 } }).catch(() => {}); })().catch(() => {}));
    __wu('boostRefresh', boostRefresh(env).catch(() => {}));
    __wu('boardAutoMod', boardAutoMod(env).catch(() => {}));
    __wu('swapCommentSweep', swapCommentSweep(env).catch(() => {}));
    __wu('bulkWatchTick', bulkWatchTick(env).catch(() => {}));
    __wu('nicheNudge', nicheNudge(env).catch(() => {}));
    __wu('otdReminders', otdReminders(env).catch(() => {}));   // OTD claim reminders (2026-11-27)
    __wu('predFairAcc', predFairAcc(env).catch(() => {}));   // ONE-OFF: how accurate our fair % is (2026-11-27)
    __wu('grpDmTick', grpDmTick(env).catch(() => {}));   // group giveaway DM (2026-11-26, ends Saturday)
    ctx.waitUntil(env.RATEBOARD_KV.delete('diag_bulkalone2_1126').catch(() => {}));
    ctx.waitUntil(env.RATEBOARD_KV.delete('diag_bulktimes_1126').catch(() => {}));
    __wu('tgFeedTick', tgFeedTick(env).catch(e => env.RATEBOARD_KV.put('tgfeed_err', String(e && e.stack || e).slice(0, 300), { expirationTtl: 86400 }).catch(() => {})));
    __wu('nhlZeroFix', nhlZeroFix(env).catch(() => {}));
    __wu('nhlCatchup', nhlCatchup(env).catch(() => {}));
    __wu('swapDiag', swapDiag(env).catch(() => {}));
    __wu('dhFixTick', dhFixTick(env).catch(() => {}));
    __wu('dhFix2Tick', dhFix2Tick(env).catch(() => {}));
    __wu('raxGapTick', raxGapTick(env).catch(e => env.RATEBOARD_KV.put('raxgap_err', String(e && e.message || e).slice(0, 200), { expirationTtl: 86400 }).catch(() => {})));   // rated games with no rax, asked for again (2026-12-24)
    __wu('glHoleTick', glHoleTick(env).catch(e => env.RATEBOARD_KV.put('glhole_err', String(e && e.message || e).slice(0, 200), { expirationTtl: 86400 }).catch(() => {})));   // games missing from the log, read again (2026-12-25)
    __wu('perfMarketTick', perfMarketTick(ctx).catch(() => {}));
    // FC Boosts: lineups near kickoff, and the game log after each game.
    __wu('fcLineupTick', fcLineupTick(env).catch(() => {}));
    __wu('realSchedTick', realSchedTick(env).catch(() => {}));
    __wu('ufcFighterTick', ufcFighterTick(env).catch(() => {}));   // UFC fighters for OTD loadouts
    __wu('fcrSchedWarm', fcrSchedWarm(env).catch(() => {}));
    __wu('ownerListWarm', ownerListWarm(env).catch(() => {}));
    __wu('boostOutTick', boostOutTick(env).catch(() => {}));
    __wu('feedWatch', feedWatch(env).catch(() => {}));
    __wu('requestReplies1217', requestReplies1217(env).catch(() => {}));
    __wu('requestReplies1217b', requestReplies1217b(env).catch(() => {}));
    __wu('requestReplies1217c', requestReplies1217c(env).catch(() => {}));
    __wu('requestReplies1217d', requestReplies1217d(env).catch(() => {}));
    __wu('requestReplies1218', requestReplies1218(env).catch(() => {}));
    __wu('reporterRateCount1218', reporterRateCount1218(env).catch(() => {}));
    __wu('aiCheck1218', aiCheck1218(env).catch(() => {}));
    __wu('aiProbe1218', aiProbe1218(env).catch(() => {}));
    __wu('aiCheck1218c', aiCheck1218c(env).catch(() => {}));
    __wu('aiCheck1218f', aiCheck1218f(env).catch(() => {}));
    __wu('aiCheck1218g', aiCheck1218g(env).catch(() => {}));
    __wu('aiCheck1218h', aiCheck1218h(env).catch(() => {}));
    __wu('aiCheck1218i', aiCheck1218i(env).catch(() => {}));
    __wu('aiInvite1218', aiInvite1218(env).catch(() => {}));
    __wu('aiCheck1218j', aiCheck1218j(env).catch(() => {}));
    __wu('aiCheck1218k', aiCheck1218k(env).catch(() => {}));
    __wu('aiCheck1218l', aiCheck1218l(env).catch(() => {}));
    __wu('aiCheck1218m', aiCheck1218m(env).catch(() => {}));
    __wu('dropBlank1231', (async () => (await import('./helper.js')).dropBlank1231(env))().catch(() => {}));
    __wu('aiSplitCheck1229', aiSplitCheck1229(env).catch(() => {}));
    __wu('aiCheck1218n', aiCheck1218n(env).catch(() => {}));
    __wu('aiCostDiag1218', aiCostDiag1218(env).catch(() => {}));
    __wu('aiTokDiag1218', aiTokDiag1218(env).catch(() => {}));
    __wu('aiCostDiag1218b', aiCostDiag1218b(env).catch(() => {}));
    __wu('aiOpen1218', aiOpen1218(env).catch(() => {}));
    __wu('aiCap1218', aiCap1218(env).catch(() => {}));
    __wu('aiGrindCheck1218', aiGrindCheck1218(env).catch(() => {}));
    __wu('aiScopeCheck1218', aiScopeCheck1218(env).catch(() => {}));
    __wu('aiSalesCheck1218', aiSalesCheck1218(env).catch(() => {}));
    __wu('pollardDiag1218', pollardDiag1218(env).catch(() => {}));
    __wu('aiProCheck1218', aiProCheck1218(env).catch(() => {}));
    __wu('cousinsDiag1218', cousinsDiag1218(env).catch(() => {}));
    __wu('boostDiag1218', boostDiag1218(env).catch(() => {}));
    __wu('aiTosCheck1218', aiTosCheck1218(env).catch(() => {}));
    __wu('aiOtdCheck1218', aiOtdCheck1218(env).catch(() => {}));
    __wu('aiEarnCheck1218', aiEarnCheck1218(env).catch(() => {}));
    __wu('fcBayernDiag1218', fcBayernDiag1218(env).catch(() => {}));
    __wu('leakDiag1218', leakDiag1218(env).catch(() => {}));
    __wu('job@10476', (async () => { try { const v = JSON.parse((await env.RATEBOARD_KV.get('real_docs_v1')) || 'null'); if (v && v.list) await aiCheck1218e(env); } catch (e) {} })());
    __wu('import', import('../../lib/realdocs.js').then(m => m.realDocsTick(env)).catch(() => {}));   // Real's help docs for the AI helper, once a day
    __wu('retalClear1218', retalClear1218(env).then(() => retalRestore1218(env)).catch(() => {}));
    __wu('pollProbe1217', pollProbe1217(env).catch(() => {}));
    __wu('pollProbe1217b', pollProbe1217b(env).catch(() => {}));
    __wu('pollProbe1217c', pollProbe1217c(env).catch(() => {}));
    __wu('pollProbe1217d', pollProbe1217d(env).catch(() => {}));
    __wu('pollProbe1217e', pollProbe1217e(env).catch(() => {}));
    __wu('pollProbe1217f', pollProbe1217f(env).catch(() => {}));
    __wu('haliDiag1217', haliDiag1217(env).catch(() => {}));
    __wu('injProbe1217', injProbe1217(env).catch(() => {}));
    __wu('injCheck1217', injCheck1217(env).catch(() => {}));
    __wu('activeDiag1218', activeDiag1218(env).catch(() => {}));
    __wu('supNudgeCheck1218', supNudgeCheck1218(env).catch(() => {}));
    __wu('supLogCheck1218', supLogCheck1218(env).catch(() => {}));
    __wu('supSkip1218', supSkip1218(env).catch(() => {}));
    __wu('budgetCheck1218', budgetCheck1218(env).catch(() => {}));
    __wu('budgetDo1218', budgetDo1218(env).catch(() => {}));
    __wu('collectorDiag1218', collectorDiag1218(env).catch(() => {}));
    __wu('pastDayNudge', pastDayNudge(env).catch(() => {}));
    __wu('avFillTick', avFillTick(env).catch(() => {}));
    __wu('fcLineupPushTick', fcLineupPushTick(env).catch(() => {}));
    __wu('cfbFaceCheck', cfbFaceCheck(env).catch(() => {}));
    __wu('mineTick', mineSync(env).then(() => mineProbe(env)).catch(() => {}));   // My Analytics (owner only)
    __wu('pollsTick', pollsTick(env).catch(() => {}));   // Real's game polls for /polls   // FC lineup notifications (opt-in)
    __wu('otdPrebuilt', import('../../lib/otdbest.js').then(m => m.otdPrebuiltTick(env)).catch(() => {}));   // prebuilt OTD loadouts, checked once a day (2026-12-22)
    __wu('passLbBuild', passLbBuild(env).then(() => passLbBuild(env, false, 'team')).catch(() => {}));   // top 500 player and team passes, once a day
    __wu('job@10501', (async () => { if (await env.RATEBOARD_KV.get('projforce_nba_1209')) return; await env.RATEBOARD_KV.put('proj_force_v1_nba', String(Date.now())); await env.RATEBOARD_KV.put('projforce_nba_1209', '1', { expirationTtl: 7 * 86400 }); })().catch(() => {}));
    __wu('job@10502', (async () => { if (await env.RATEBOARD_KV.get('projforce_nfl_1209')) return; await env.RATEBOARD_KV.delete('projsched_v2_nfl'); await env.RATEBOARD_KV.put('proj_force_v1_nfl', String(Date.now())); await env.RATEBOARD_KV.put('projforce_nfl_1209', '1', { expirationTtl: 7 * 86400 }); })().catch(() => {}));
    __wu('job@10503', (async () => { if (await env.RATEBOARD_KV.get('projforce_nhl_1209')) return; await env.RATEBOARD_KV.delete('projsched_v2_nhl'); await env.RATEBOARD_KV.put('proj_force_v1_nhl', String(Date.now())); await env.RATEBOARD_KV.put('projforce_nhl_1209', '1', { expirationTtl: 7 * 86400 }); })().catch(() => {}));
    __wu('fcGameRefresh', fcGameRefresh(env).catch(() => {}));
    __wu('gapPush', gapPush(ctx).catch(() => {}));
    __wu('botMainLane', botMainLane(ctx).catch(() => {}));
    __wu('golfHoleLane', golfHoleLane(ctx).catch(() => {}));
    __wu('g16Lane', g16Lane(ctx).catch(() => {}));
    __wu('bulkTick', bulkTick(env).catch(() => {}));
    // Top players on Boosts kept built for today and tomorrow (2026-12-01: a build on the tap took ~10s).
    __wu('job@10511', (async () => { const k = 'boosttop_warm_at2'; const last = Number(await env.RATEBOARD_KV.get(k)) || 0; if (Date.now() - last < 20 * 60000) return;   // every 20 min (2026-12-02: ESPN started refusing the server - fewer calls)
      await env.RATEBOARD_KV.put(k, String(Date.now()), { expirationTtl: 3600 });
      const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
      try { await boosterTypesTick(env); } catch (e) {}
      for (let i = 0; i < 2; i++) await boostTopBuild(env, f.format(new Date(Date.now() + i * 86400000)), p => ctx.waitUntil(p));   // 4 days (a cold Friday timed out, 2026-12-01)
    })().catch(() => {}));
    __wu('draftScan', draftScan(env).catch(() => {}));
    __wu('predTick', predTick(env).catch(() => {}));
    __wu('passUpgrade', import('../../lib/auth.js').then(m => m.passUpgrade(env)).catch(() => {}));   // stored passwords to slow hashes (2026-12-20)
    // CBB market on its own minute (2026-11-19): riding the collector calls left it ~1 page a minute between their phases.
    if (MARKET_ON && env.RS_MARKET_TOKEN) __wu('marketSlice', marketSlice(env, env.RS_MARKET_TOKEN, 50000).catch(() => {}));
    __wu('marketWipe', marketWipe(env).catch(() => {}));
    if (url.searchParams.get('ticks') === '1') return new Response('{"ok":true}', { headers: { 'content-type': 'application/json' } });
  }
  if (url.searchParams.get('predlive') === '1') return predLiveRes(env, request, url);   // Predictions prices, the same for everyone
  // Read-only collector progress, no sign-in: counts and dates only, nothing from the market or any account.
  if (url.searchParams.get('collector') === 'health') { return collectorHealth(env, url); }
  const mk = url.searchParams.get('market');
  if (MARKET_MEMBER.includes(mk)) {
    const a = await marketWho(env, request);
    if (mk === 'me' && url.searchParams.get('session') === '1') {
      // The board asks this once on open: is this browser's sign-in still live?
      return json({ session: a.who ? 'ok' : await sessionState(env, request) });
    }
    if (mk === 'me') {
      // Every board and market load asks this once: it's the activity count.
      if (a.who) touchSeen(env, a.who, ctx.waitUntil);
      let swaps = false, otd = false;
      try { if (a.who) { const sa = await swapAccess(env, request); swaps = sa.swaps; otd = sa.otd; } } catch (e) {}
      let pack = !!a.admin; try { if (!pack && a.who) pack = await packAllowed(env, a.who); } catch (e) {}
      // Predictions box on Home (2026-11-16): Dennis and the members he gave access.
      let pred = !!a.who;   // open to every signed-in member (Dennis, 2026-11-17)
      try { if (!pred && a.who) pred = (JSON.parse((await env.RATEBOARD_KV.get('pred_access_v1')) || '[]') || []).includes(String(a.who).toLowerCase()); } catch (e) {}
      let tests = []; try { tests = await testerPagesFor(env, a.who); } catch (e) {}
      // Ask Rax Academy (2026-12-18): Dennis and the early-access list.
      let ai = String(a.who || '').toLowerCase() === 'dennis'; try { if (!ai && a.who) { const k = String(a.who).toLowerCase(); ai = (JSON.parse((await env.RATEBOARD_KV.get('ai_access_v1')) || '[]') || []).includes(k)
        || (!!(JSON.parse((await env.RATEBOARD_KV.get('ai_cfg_v1')) || '{}') || {}).open && !(JSON.parse((await env.RATEBOARD_KV.get('ai_banned_v1')) || '{}') || {})[k]); } } catch (e) {}   // or open to everyone (2026-12-18)
      let shownName = null; try { if (a.who) { const r0 = await env.RATEBOARD_DB.prepare('SELECT name, rsName FROM users WHERE key=?').bind(a.who).first(); shownName = r0 ? (r0.rsName || r0.name || a.who) : null; } } catch (e) {}
      return json({ signedIn: !!a.who, name: shownName, access: a.ok, admin: a.admin, owner: String(a.who || '').toLowerCase() === 'dennis', tests, swaps, otd, pack, pred, ai,
        ...(await (async () => { if (a.admin) return { puller: true, grant: { all: true, queue: [], pull: [], players: [] } };
          const g = a.who ? await pullGrantFor(env, a.who) : null; return { puller: !!g, grant: g }; })()) });
    }
    if (!a.ok) return json({ error: a.who ? 'Your account does not have market data.' : 'Sign in first (raxacademy.app).' }, 403);
    if (mk === 'fav' || mk === 'favs') return marketMember(env, url, a.who, ctx.waitUntil);
  }

  if (ttl > 0) {
    const csv = url.searchParams.get('format') === 'csv';
    // One cache entry per distinct question, whatever order its parameters
    // came in.
    // v2 (2026-11-06): every edge copy from before is dropped - some were error answers.
    const keyUrl = new URL(origin + '/__cache/rax/v2');
    /* An answer that is an error - {"error": ...} or a board whose seasons
       failed ({"errors": [{...}]}) - is never kept or handed out as a saved copy. */
    const isErr = b => /^\s*\{\s*"error"/.test(b) || /"errors"\s*:\s*\[\s*\{/.test(b);
    [...url.searchParams.entries()].sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)
      .forEach(([k, v]) => keyUrl.searchParams.append(k, v));
    const keyReq = new Request(keyUrl.toString(), { method: 'GET' });
    if (!csv) {
      try {
        const hit = await caches.default.match(keyReq);
        if (hit) {
          const h = new Headers(hit.headers);
          h.set('x-cache', 'HIT');
          return new Response(hit.body, { status: hit.status, headers: h });
        }
      } catch (e) {}
    }
    // Second tier, shared by every location: the last answer kept in D1.
    // Without it each Cloudflare location rebuilds a pack data board on its
    // own first visit, and a crowd arriving at once means dozens of the same
    // 3-10 second query at the same moment. With it, a question is built at
    // most once per TTL worldwide; while one request rebuilds a stale copy,
    // everyone else is handed the previous one instead of waiting.
    const shared = !csv && ttl >= 900 && env.RATEBOARD_DB;
    const k = keyUrl.search;
    /* Third copy in KV (2026-11-05): when D1 is overloaded the D1 copy can't
       be read and the rebuild fails too, so pack data showed nothing. KV
       doesn't share D1's limits, so the last good answer is handed out instead. */
    const kvKey = shared ? 'rc2:' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(k)))].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('') : null;
    const kvServe = async () => { if (!kvKey || !env.RATEBOARD_KV) return null;
      try { const v = await env.RATEBOARD_KV.get(kvKey); if (!v) return null; const o = JSON.parse(v);
        if (!o || !o.body || isErr(o.body)) return null;
        return new Response(o.body, { headers: { 'content-type': o.ctype || 'application/json', 'x-cache': 'KV' } }); } catch (e) { return null; } };
    let row = null, d1Down = false;
    /* KV first (2026-11-06): a fresh KV copy is served without touching D1 at
       all - D1 overloads for a few seconds around the busy minutes and then
       even the cached copy couldn't be read, so pack data failed to load. */
    if (shared && env.RATEBOARD_KV) {
      try { const v = await env.RATEBOARD_KV.get(kvKey); if (v) { const o = JSON.parse(v);
        if (o && o.body && !isErr(o.body) && Date.now() - Number(o.at) < ttl * 1000) {
          const left = Math.max(60, Math.round(ttl - (Date.now() - Number(o.at)) / 1000));
          try { await caches.default.put(keyReq, new Response(o.body, { headers: { 'content-type': o.ctype || 'application/json', 'cache-control': `max-age=${left}` } })); } catch (e) {}
          return new Response(o.body, { headers: { 'content-type': o.ctype || 'application/json', 'x-cache': 'KV' } }); } } } catch (e) {}
    }
    if (shared) {
      try {
        await env.RATEBOARD_DB.prepare(RESP_DDL).run();
        row = await env.RATEBOARD_DB.prepare('SELECT body, ts, ctype FROM resp_cache WHERE k=?').bind(k).first();
      } catch (e) { row = null; d1Down = true; }
      if (d1Down) { const kv = await kvServe(); if (kv) return kv; }
      if (row && isErr(String(row.body || ''))) row = null;   // an error saved by an older version: rebuild
      if (row) {
        const age = (Date.now() - Number(row.ts)) / 1000;
        let serveOld = age < ttl;
        if (!serveOld) {
          // Claim the rebuild. Whoever moves the timestamp first does it.
          try {
            const c = await env.RATEBOARD_DB.prepare('UPDATE resp_cache SET ts=? WHERE k=? AND ts=?')
              .bind(Date.now(), k, Number(row.ts)).run();
            serveOld = !(c.meta && c.meta.changes);
          } catch (e) { serveOld = true; }
        }
        if (serveOld) {
          const left = Math.max(60, Math.round(ttl - Math.max(0, age)));
          const resp = new Response(row.body, { headers: {
            'content-type': row.ctype || 'application/json', 'x-cache': age < ttl ? 'SHARED' : 'STALE' } });
          try {
            await caches.default.put(keyReq, new Response(row.body, { headers: {
              'content-type': row.ctype || 'application/json', 'cache-control': `max-age=${age < ttl ? left : 60}` } }));
          } catch (e) {}
          if (age < ttl && env.RATEBOARD_KV && row.body.length < 20000000) {
            const put = env.RATEBOARD_KV.put(kvKey, JSON.stringify({ body: row.body, ctype: row.ctype, at: Number(row.ts) }), { expirationTtl: 3 * 86400 }).catch(() => {});
            if (ctx.waitUntil) ctx.waitUntil(put);
          }
          return resp;
        }
      }
    }
    // OTD searches that aren't saved yet each run a big query: 20 a minute per person (2026-11-12).
    if (url.searchParams.get('gamelog') === 'query' && !(await allow(origin, 'otd-miss:' + clientIp(request), 20, 60))) {
      return new Response(JSON.stringify({ error: 'Too many new searches at once - wait a minute and try again.' }),
        { status: 429, headers: { 'content-type': 'application/json', 'retry-after': '60' } });
    }
    if (!(await allow(origin, 'rax-miss:' + clientIp(request), 60, 60))) {
      return new Response(JSON.stringify({ error: 'Too many requests at once - try again in a minute.' }),
        { status: 429, headers: { 'content-type': 'application/json', 'retry-after': '60' } });
    }
    let res;
    try { res = await handleGet(ctx); } catch (e) { const kv = await kvServe(); if (kv) return kv; throw e; }
    const ctype = res.headers.get('content-type') || '';
    if (shared && res.status !== 200) { const kv = await kvServe(); if (kv) return kv; }
    if (!csv && res.status === 200 && ctype.includes('json')) {
      const body = await res.text();
      // A body that is an error message isn't kept as the good copy.
      if (isErr(body)) { const kv = shared ? await kvServe() : null; if (kv) return kv; return new Response(body, { status: 200, headers: { 'content-type': ctype, 'x-cache': 'NONE' } }); }
      if (kvKey && env.RATEBOARD_KV && body.length < 20000000) {
        const put = env.RATEBOARD_KV.put(kvKey, JSON.stringify({ body, ctype, at: Date.now() }), { expirationTtl: 3 * 86400 }).catch(() => {});
        if (ctx.waitUntil) ctx.waitUntil(put); else await put;
      }
      try {
        await caches.default.put(keyReq, new Response(body, {
          headers: { 'content-type': ctype, 'cache-control': `max-age=${ttl}` }
        }));
      } catch (e) {}
      if (shared && body.length < 1800000) {
        try {
          await env.RATEBOARD_DB.prepare(
            `INSERT INTO resp_cache (k, body, ts, ctype) VALUES (?, ?, ?, ?)
             ON CONFLICT(k) DO UPDATE SET body=excluded.body, ts=excluded.ts, ctype=excluded.ctype`)
            .bind(k, body, Date.now(), ctype).run();
        } catch (e) {}
      }
      return new Response(body, { status: 200, headers: { 'content-type': ctype, 'x-cache': 'MISS' } });
    }
    return res;
  }

  if (isCollector(url)) {
    // The Worker makes two calls a minute; leave room for a retry or two.
    if (!(await allow(origin, 'collector', 6, 60))) {
      return new Response(JSON.stringify({ phase: null, resting: true, minutesLeft: 1, after: 'rate limit' }),
        { status: 429, headers: { 'content-type': 'application/json' } });
    }
    // The daily database budget: past it, every job rests until midnight UTC.
    const over = await jobOverBudget(env);
    if (over) return json({ phase: null, resting: true, after: 'daily database budget', used: over, cap: capNow() });
    const tally = env.RATEBOARD_DB && env.RATEBOARD_DB.__tally;
    const label = url.searchParams.get('queue') === 'next' ? 'tick' : ([...url.searchParams.entries()].find(([k]) => !['sport', 'season', 'jobs', 't'].includes(k)) || ['other'])[0];
    const record = () => { try { ctx.waitUntil(addJobUse(env, tally, label).catch(() => {})); } catch (e) {} };
    if (!(MARKET_ON && env.RS_MARKET_TOKEN) || await perfOnly(env)) { const r0 = await handleGet(ctx); record(); return r0; }   // market account on performances only for now
    /* The marketplace pull rides alongside the collector call rather than
       ahead of it: it is a different Real account, one request at a time,
       and it stops when the collector's own work is done, so the tick is no
       longer than it was without it. A queue=next with nothing to hand out
       (no second call coming) lets it run on for the rest of the window. */
    const stop = { at: Date.now() + MARKET_TICK_MS };
    const pull = marketSlice(env, env.RS_MARKET_TOKEN, 0, stop).catch(() => null);
    let res;
    try { res = await handleGet(ctx); }
    catch (e) { stop.at = 0; await pull; throw e; }
    let more = false;
    if (url.searchParams.get('queue') === 'next') {
      try { const j = await res.clone().json(); more = !!(j && j.phase && !j.resting); } catch (e) {}
      if (more) stop.at = 0;          // the phase call that follows carries it on
    } else stop.at = 0;
    await pull;
    record();
    return res;
  }

  /* Market pullers who aren't admins: queueing a season and pulling one
     player (and the Recents list those pulls fill). Nothing else. */
  if (['front', 'pullplayer', 'recents'].includes(mk) && !(await isAdminRequest(env, request))) {
    const who = await sessionKey(env, request);
    const g = who ? await pullGrantFor(env, who) : null;
    if (pullAllowed(g, mk, url.searchParams.get('sport'), url.searchParams.get('playerId'))) return handleGet(ctx);
    if (g) return json({ error: mk === 'front' ? 'You can only queue the sports Dennis gave you.' : 'You can only pull the players or sports Dennis gave you.' }, 403);
  }
  /* Team packs on /packs: public. The endpoint keeps its own KV copy (and a
     build lock), and answers {building:true} while one builds - so it is
     routed here rather than through the edge cache, which would keep that. */
  // Private again for now (Dennis, 2026-11-09: the numbers aren't right yet) - admins only until it is.
  if (['teams', 'teamtop'].includes(url.searchParams.get('plays')) && !WRITE_FLAGS.some(f => url.searchParams.get(f)) && await isAdminRequest(env, request)) {
    if (!(await allow(origin, 'pkteams:' + clientIp(request), 60, 600))) return json({ error: 'Too many requests - try again in a few minutes.' }, 429);
    return handleGet(ctx);
  }
  if (!(await isAdminRequest(env, request))) return forbidden();
  return handleGet(ctx);
}
