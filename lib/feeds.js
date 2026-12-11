/* Provider-independent sports data (2026-12-09). ESPN refuses this server, so each kind of data the site needs
   has its own provider here, picked per sport. Callers get one shape whatever the source:
     { src, at, stale, ...data }
   - src: which provider answered ('espn', 'odds', 'nhl', 'nflverse', ...)
   - at: when that provider's data was read (ms)
   - stale: true when it's a saved copy because the provider couldn't be reached right now; pages label it
   Every provider call goes through cached() (one read per key per ttl, shared by every process through KV)
   and a per-provider pace limit. Nothing here retries a refusal: a 403/429 parks that provider for 30 minutes.
   ESPN calls still go through the ESPN gate in server/app.mjs; this file doesn't touch it. */

const UA = { 'user-agent': 'RaxAcademy/1.0 (+https://raxacademy.app)', accept: 'application/json' };
const PACE = { odds: [30, 600000], nhl: [60, 600000], nflverse: [10, 600000], cfbd: [20, 3600000], apifootball: [8, 600000] };
const paceLog = {};
const parked = {};

async function call(prov, url, opt = {}) {
  const now = Date.now();
  if (parked[prov] > now) throw new Error(prov + ' paused');
  const [max, win] = PACE[prov] || [30, 600000];
  const l = (paceLog[prov] = (paceLog[prov] || []).filter(t => t > now - win));
  if (l.length >= max) throw new Error(prov + ' pace limit');
  l.push(now);
  const r = await fetch(url, { headers: { ...UA, ...(opt.headers || {}) }, redirect: 'follow', signal: AbortSignal.timeout(opt.timeout || 20000) });
  if (r.status === 403 || r.status === 429) { parked[prov] = now + 30 * 60000; throw new Error(`${prov} ${r.status}`); }
  if (!r.ok) throw new Error(`${prov} ${r.status}`);
  // Usage (2026-12-09): calls per provider per day, and what the provider says is left, kept for health.
  usage[prov] = usage[prov] || { day: '', n: 0, left: null };
  const d = new Date().toISOString().slice(0, 10); if (usage[prov].day !== d) { usage[prov].day = d; usage[prov].n = 0; }
  usage[prov].n++; const left = r.headers.get('x-requests-remaining') || r.headers.get('x-ratelimit-requests-remaining') || r.headers.get('x-calllimit-remaining'); if (left != null) usage[prov].left = Number(left);
  usage[prov].at = now;
  return opt.raw ? r : r.json();
}
const usage = {};
/* Each process's provider usage, merged into KV once a minute by flushUsage (health shows it as feeds). */
export async function flushUsage(env, role) {
  try { await env.RATEBOARD_KV.put('feed_usage_' + role, JSON.stringify({ at: Date.now(), usage, parked }), { expirationTtl: 3 * 86400 }); } catch (e) {}
}

/* One read per key per ttl across every process. On a failed read the last good copy comes back marked stale
   (kept up to keepDays), never passed off as current. */
async function cached(env, key, ttlMs, read, keepDays = 14) {
  const K = 'feed_v1_' + key;
  let c = null; try { c = JSON.parse((await env.RATEBOARD_KV.get(K)) || 'null'); } catch (e) {}
  if (c && Date.now() - c.at < ttlMs) return c;
  // Another process is already reading this key: use the old copy (or wait for it briefly).
  const lockK = K + '_lock';
  try { if (await env.RATEBOARD_KV.get(lockK)) { if (c) return { ...c, stale: Date.now() - c.at > ttlMs * 3 }; } else await env.RATEBOARD_KV.put(lockK, '1', { expirationTtl: 60 }); } catch (e) {}
  try {
    const v = await read();
    if (v == null) throw new Error('empty');
    const out = { ...v, at: Date.now(), stale: false };
    try { await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: keepDays * 86400 }); } catch (e) {}
    return out;
  } catch (e) {
    if (c) return { ...c, stale: true, err: String(e.message || e).slice(0, 80) };
    return null;
  } finally { try { await env.RATEBOARD_KV.delete(lockK); } catch (e) {} }
}

/* ---------- Scores and results ---------- */
export const ODDS_SPORT = { ncaaf: 'americanfootball_ncaaf', nfl: 'americanfootball_nfl', nba: 'basketball_nba', ncaam: 'basketball_ncaab', nhl: 'icehockey_nhl' };
const etDayOf = ms => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

/* Finished and live games for one sport from The Odds API (last 3 days plus upcoming), one read per 20 minutes.
   Shape: games: [{ id, start, day (ET), done, t: [{ n: [name], s: score, w: won }] }] */
export async function oddsScores(env, sp) {
  const sk = ODDS_SPORT[sp]; if (!sk || !env.ODDS_API_KEY) return null;
  return cached(env, 'scores_odds_' + sp, 20 * 60000, async () => {
    const d = await call('odds', `https://api.the-odds-api.com/v4/sports/${sk}/scores?daysFrom=3&apiKey=${encodeURIComponent(env.ODDS_API_KEY)}`);
    const games = (Array.isArray(d) ? d : []).map(g => {
      const sc = new Map((g.scores || []).map(x => [x.name, Number(x.score)]));
      const hs = sc.get(g.home_team), as = sc.get(g.away_team), done = !!g.completed && Number.isFinite(hs) && Number.isFinite(as);
      return { id: g.id, start: g.commence_time, day: etDayOf(Date.parse(g.commence_time)), done,
        t: [{ n: [g.home_team], s: hs, w: done && hs > as, home: true }, { n: [g.away_team], s: as, w: done && as > hs }] };
    });
    return { src: 'odds', games };
  }, 7);
}

/* ---------- MMA cards ---------- */
/* Every MMA bout The Odds API lists (all promotions), one read per 6 hours; free (events cost no credits).
   Shape: bouts: [{ id, start, day, a, b }] */
export async function mmaBouts(env) {
  if (!env.ODDS_API_KEY) return null;
  return cached(env, 'mma_odds', 6 * 3600000, async () => {
    const d = await call('odds', `https://api.the-odds-api.com/v4/sports/mma_mixed_martial_arts/events?apiKey=${encodeURIComponent(env.ODDS_API_KEY)}`);
    const bouts = (Array.isArray(d) ? d : []).map(e => ({ id: e.id, start: e.commence_time, day: etDayOf(Date.parse(e.commence_time)), a: e.home_team, b: e.away_team }));
    // Bouts leave the list once they're fought; the last week's are kept so Sunday can still see who fought.
    try { const old = JSON.parse((await env.RATEBOARD_KV.get('feed_v1_mma_odds')) || 'null'); const have = new Set(bouts.map(x => x.id));
      for (const x of ((old && old.bouts) || [])) if (!have.has(x.id) && Date.parse(x.start) > Date.now() - 7 * 86400000) bouts.push(x); } catch (e) {}
    return { src: 'odds', bouts };
  }, 7);
}

/* ---------- NHL (the league's own public API) ---------- */
export const NHL_TEAMS = ['ANA', 'BOS', 'BUF', 'CAR', 'CBJ', 'CGY', 'CHI', 'COL', 'DAL', 'DET', 'EDM', 'FLA', 'LAK', 'MIN', 'MTL', 'NJD', 'NSH', 'NYI', 'NYR', 'OTT', 'PHI', 'PIT', 'SEA', 'SJS', 'STL', 'TBL', 'TOR', 'UTA', 'VAN', 'VGK', 'WPG', 'WSH'];
/* One team's season: games: [{ id, day, start, home, away, done }] (regular season only), one read per 12 hours. */
export async function nhlTeamSeason(env, ab) {
  return cached(env, 'nhl_sched_' + ab, 12 * 3600000, async () => {
    const d = await call('nhl', `https://api-web.nhle.com/v1/club-schedule-season/${ab}/now`);
    const games = (d.games || []).filter(g => g.gameType === 2).map(g => ({ id: g.id, day: g.gameDate, start: g.startTimeUTC,
      home: g.homeTeam && g.homeTeam.abbrev, away: g.awayTeam && g.awayTeam.abbrev, done: /^(OFF|FINAL)$/.test(g.gameState) }));
    return { src: 'nhl', games };
  }, 30);
}
/* One team's current roster: players: [{ id, name, pos }], one read per 12 hours. */
export async function nhlRoster(env, ab) {
  return cached(env, 'nhl_roster_' + ab, 12 * 3600000, async () => {
    const d = await call('nhl', `https://api-web.nhle.com/v1/roster/${ab}/current`);
    const players = [...(d.forwards || []), ...(d.defensemen || []), ...(d.goalies || [])].map(p => ({ id: p.id,
      name: [p.firstName && p.firstName.default, p.lastName && p.lastName.default].filter(Boolean).join(' '), pos: p.positionCode }));
    return { src: 'nhl', players };
  }, 30);
}

export { cached as feedCached, call as feedCall };

/* ---------- NFL depth charts (nflverse, daily) ---------- */
/* nflverse publishes every team's depth chart once a day (CC-BY; their 2025+ charts are snapshots of ESPN's).
   One download per 12 hours (about 17 MB gzipped, the whole season's snapshots); only each team's newest
   snapshot is kept. Shape: m: { [player name]: { pos, slot, starter, team } }, asOf: the snapshot's time. */
export async function nflDepth(env, normName) {
  // The saved copy keeps nflverse's own names; each caller's name rule is applied on the way out (2026-12-10: a
  // test read had saved lower-cased names, so every NFL player looked off-roster to Boosts' rule).
  const c = await nflDepthRaw(env); if (!c || !c.m || !normName) return c;
  // Two players can share a name (Justin Jefferson the Vikings WR and the Browns LB): all are kept in `all`; `m`
  // holds one per name, an offensive player first since those are the passes Boosts reads.
  const OFF = /^(qb|rb|fb|wr|te|pk|k)$/;
  const m = {}, all = {};
  for (const [n, list] of Object.entries(c.m)) for (const v of (Array.isArray(list) ? list : [list])) { const k = normName(n); (all[k] = all[k] || []).push(v);
    const cur = m[k], better = !cur || (OFF.test(v.pos) && !OFF.test(cur.pos)) || (OFF.test(v.pos) === OFF.test(cur.pos) && ((v.starter && !cur.starter) || (v.starter === cur.starter && v.slot < cur.slot)));
    if (better) m[k] = v; }
  return { ...c, m, all };
}
async function nflDepthRaw(env) {
  const normName = null;
  return cached(env, 'nfl_depth_raw2', 12 * 3600000, async () => {
    const r = await call('nflverse', 'https://github.com/nflverse/nflverse-data/releases/download/depth_charts/depth_charts_2026.csv.gz', { raw: true, timeout: 120000 });
    const lines = r.body.pipeThrough(new DecompressionStream('gzip')).pipeThrough(new TextDecoderStream());
    let buf = '', head = null; const latest = {}, rows = {};
    const take = line => {
      if (!line) return; const f = line.split(',');
      if (!head) { head = Object.fromEntries(f.map((k, i) => [k, i])); return; }
      if (f.length < 12) return;   // a name with a comma (none so far) is skipped rather than misread
      const dt = f[head.dt], tm = f[head.team];
      if (!latest[tm] || dt > latest[tm]) { latest[tm] = dt; rows[tm] = []; }
      if (dt === latest[tm]) rows[tm].push([f[head.player_name], f[head.pos_abb], Number(f[head.pos_rank])]);
    };
    for await (const chunk of lines) { buf += chunk; let i; while ((i = buf.indexOf('\n')) >= 0) { take(buf.slice(0, i).replace(/\r$/, '')); buf = buf.slice(i + 1); } }
    take(buf);
    const m = {}; let asOf = '';
    for (const [tm, l] of Object.entries(rows)) { if (latest[tm] > asOf) asOf = latest[tm];
      for (const [name, abb, rank] of l) { const pos = String(abb || '').toLowerCase(), slot = rank || 99, starter = slot === 1 || (pos === 'rb' && slot <= 2) || (pos === 'wr' && slot <= 3);   // three WRs start
        const list = m[name] = m[name] || [], same = list.find(x => x.team === tm);
        if (!same) list.push({ pos, slot, starter, team: tm }); else if ((starter && !same.starter) || (!same.starter && slot < same.slot)) Object.assign(same, { pos, slot, starter }); } }
    if (Object.keys(rows).length < 30) throw new Error('nflverse: only ' + Object.keys(rows).length + ' teams');
    return { src: 'nflverse', asOf, m };
  }, 7);
}

/* ---------- NFL season (nflverse's nfldata games file, with scores) ---------- */
/* Every 2026 game: games: [{ id, week, type, day, start, away, home, as, hs, done }], one read per 3 hours.
   Codes are nflverse's except LA -> LAR (the Rams' code everywhere else on the site). start is the ET kickoff. */
const NFLV = { LA: 'LAR' };
const etToIso = (day, hm) => { // "2026-12-07", "20:15" Eastern -> ISO (EST/EDT by date)
  const guess = Date.parse(`${day}T${hm || '13:00'}:00Z`);
  const off = new Date(guess).toLocaleString('en-US', { timeZone: 'America/New_York', timeZoneName: 'shortOffset' }).match(/GMT([+-]\d+)/);
  return new Date(guess - (off ? Number(off[1]) : -5) * 3600000).toISOString(); };
export async function nflGames(env, season = 2026) {
  return cached(env, 'nfl_games_' + season, 3 * 3600000, async () => {
    const r = await call('nflverse', 'https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv', { raw: true, timeout: 60000 });
    const L = (await r.text()).split('\n'); const h = Object.fromEntries(L[0].split(',').map((k, i) => [k, i]));
    const games = [];
    for (const l of L) { if (!l.startsWith(season + '_')) continue; const f = l.split(',');
      const as = f[h.away_score] === '' ? null : Number(f[h.away_score]), hs = f[h.home_score] === '' ? null : Number(f[h.home_score]);
      games.push({ id: f[h.game_id], week: Number(f[h.week]), type: f[h.game_type], day: f[h.gameday], start: etToIso(f[h.gameday], f[h.gametime]),
        away: NFLV[f[h.away_team]] || f[h.away_team], home: NFLV[f[h.home_team]] || f[h.home_team], as, hs, done: Number.isFinite(as) && Number.isFinite(hs) && as !== null && hs !== null }); }
    if (games.length < 250) throw new Error('nfldata: ' + games.length + ' games');
    return { src: 'nflverse', games };
  }, 30);
}

/* ---------- NHL scores by day and live clocks ---------- */
export const NHL_FULL = { ANA: 'Anaheim Ducks', BOS: 'Boston Bruins', BUF: 'Buffalo Sabres', CAR: 'Carolina Hurricanes', CBJ: 'Columbus Blue Jackets', CGY: 'Calgary Flames', CHI: 'Chicago Blackhawks', COL: 'Colorado Avalanche', DAL: 'Dallas Stars', DET: 'Detroit Red Wings', EDM: 'Edmonton Oilers', FLA: 'Florida Panthers', LAK: 'Los Angeles Kings', MIN: 'Minnesota Wild', MTL: 'Montreal Canadiens', NJD: 'New Jersey Devils', NSH: 'Nashville Predators', NYI: 'New York Islanders', NYR: 'New York Rangers', OTT: 'Ottawa Senators', PHI: 'Philadelphia Flyers', PIT: 'Pittsburgh Penguins', SEA: 'Seattle Kraken', SJS: 'San Jose Sharks', STL: 'St. Louis Blues', TBL: 'Tampa Bay Lightning', TOR: 'Toronto Maple Leafs', UTA: 'Utah Mammoth', VAN: 'Vancouver Canucks', VGK: 'Vegas Golden Knights', WPG: 'Winnipeg Jets', WSH: 'Washington Capitals' };
const nhlGame = g => { const a = g.awayTeam || {}, h = g.homeTeam || {}, done = /^(OFF|FINAL)$/.test(g.gameState) && Number.isFinite(a.score) && Number.isFinite(h.score);
  return { id: g.id, start: g.startTimeUTC, day: g.gameDate, done, live: /^(LIVE|CRIT)$/.test(g.gameState), per: (g.periodDescriptor && g.periodDescriptor.number) || g.period || 0,
    clk: g.clock ? Number(g.clock.secondsRemaining) || 0 : 0, intermission: !!(g.clock && g.clock.inIntermission),
    t: [{ n: [NHL_FULL[h.abbrev] || h.abbrev], ab: h.abbrev, s: h.score, w: done && h.score > a.score, home: true, logo: h.logo }, { n: [NHL_FULL[a.abbrev] || a.abbrev], ab: a.abbrev, s: a.score, w: done && a.score > h.score, logo: a.logo }] }; };
/* One day's NHL games with scores (any past date). Finished days are kept 30 days; today refreshes every 5 minutes. */
export async function nhlDay(env, day) {
  const today = etDayOf(Date.now());
  return cached(env, 'nhl_day_' + day, day < today ? 24 * 3600000 : 5 * 60000, async () => {
    const d = await call('nhl', `https://api-web.nhle.com/v1/score/${day}`);
    return { src: 'nhl', games: (d.games || []).map(nhlGame) };
  }, 30);
}
/* Live NHL games right now (clock, period), at most one read a minute. */
export async function nhlNow(env) {
  return cached(env, 'nhl_now', 60000, async () => {
    const d = await call('nhl', 'https://api-web.nhle.com/v1/score/now');
    return { src: 'nhl', games: (d.games || []).map(nhlGame) };
  }, 1);
}
/* NFL games in the same board shape the settling code reads. */
export async function nflDay(env, day) {
  const g = await nflGames(env); if (!g) return null;
  return { src: g.src, stale: g.stale, at: g.at, games: g.games.filter(x => x.day === day).map(x => ({ id: x.id, start: x.start, day: x.day, done: x.done,
    t: [{ n: [NFL_FULL[x.home] || x.home], ab: x.home, s: x.hs, w: x.done && x.hs > x.as, home: true }, { n: [NFL_FULL[x.away] || x.away], ab: x.away, s: x.as, w: x.done && x.as > x.hs }] })) };
}
export const NFL_FULL = { ARI: 'Arizona Cardinals', ATL: 'Atlanta Falcons', BAL: 'Baltimore Ravens', BUF: 'Buffalo Bills', CAR: 'Carolina Panthers', CHI: 'Chicago Bears', CIN: 'Cincinnati Bengals', CLE: 'Cleveland Browns', DAL: 'Dallas Cowboys', DEN: 'Denver Broncos', DET: 'Detroit Lions', GB: 'Green Bay Packers', HOU: 'Houston Texans', IND: 'Indianapolis Colts', JAX: 'Jacksonville Jaguars', KC: 'Kansas City Chiefs', LAC: 'Los Angeles Chargers', LAR: 'Los Angeles Rams', LV: 'Las Vegas Raiders', MIA: 'Miami Dolphins', MIN: 'Minnesota Vikings', NE: 'New England Patriots', NO: 'New Orleans Saints', NYG: 'New York Giants', NYJ: 'New York Jets', PHI: 'Philadelphia Eagles', PIT: 'Pittsburgh Steelers', SEA: 'Seattle Seahawks', SF: 'San Francisco 49ers', TB: 'Tampa Bay Buccaneers', TEN: 'Tennessee Titans', WAS: 'Washington Commanders' };
