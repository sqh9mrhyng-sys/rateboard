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
  return cached(env, 'nfl_depth', 12 * 3600000, async () => {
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
        const nm = normName ? normName(name) : name, cur = m[nm];
        if (!cur || (starter && !cur.starter) || (!cur.starter && slot < cur.slot)) m[nm] = { pos, slot, starter, team: tm }; } }
    if (Object.keys(rows).length < 30) throw new Error('nflverse: only ' + Object.keys(rows).length + ' teams');
    return { src: 'nflverse', asOf, m };
  }, 7);
}
