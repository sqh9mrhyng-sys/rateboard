/* Polls (Dennis, 2026-12-17): Real's game polls for today and tomorrow, priced with The Odds API.
   - Which polls: every game on Real's schedules (NBA, CBB, NFL, CFB, NHL and FC) has a post list,
     games/<id>/sport/<sp>/posts, and each poll post names its poll; polls/<id> gives the poll itself
     (type, line, options with Real's own odds if any, how many members picked each, OTD eligible).
   - Pricing: The Odds API's moneyline, spread and total for the game, the bookmaker margin taken out and the
     sharp books weighted most. A poll at a different line than the books is moved with the usual model
     (normal margin/total for basketball and football, Poisson goals for hockey and soccer).
   - EV per 1 staked: chance x payout - (1 - chance). No odds on a poll = even money (payout 1).
   Kept in KV polls_v1_<ET day>; the page reads op=polls (swaps.js). Real is read gently (one call every
   ~0.8 s, a few dozen a minute at most, never while Real is busy for the swap bot or scans). */
import { rsHeaders, scanTok, realDays, fcrTeams, fcrSchedule, routeId, realBusy } from './swaps.js';
import { ODDS_TEAMS, ODDS_SPORT } from '../../lib/teams.js';

const SPORTS = ['nba', 'ncaam', 'nfl', 'ncaaf', 'nhl', 'soccer'];
const SPCODE = { nba: 1, nfl: 2, ncaam: 3, mlb: 4, nhl: 7, ufc: 10, ncaaf: 11, wnba: 12, soccer: 14, golf: 15 };
const SOCCER_KEYS = ['soccer_epl', 'soccer_efl_champ', 'soccer_spain_la_liga', 'soccer_italy_serie_a', 'soccer_germany_bundesliga', 'soccer_france_ligue_one',
  'soccer_usa_mls', 'soccer_mexico_ligamx', 'soccer_uefa_champs_league', 'soccer_uefa_europa_league', 'soccer_netherlands_eredivisie', 'soccer_portugal_primeira_liga'];
const BOOKS_US = ['pinnacle', 'draftkings', 'fanduel', 'betmgm', 'williamhill_us', 'betonlineag', 'lowvig', 'betrivers'];
const BOOKS_SOC = ['pinnacle', 'betfair_ex_uk', 'matchbook', 'smarkets', 'williamhill', 'unibet_eu', 'draftkings', 'fanduel'];
const W = { pinnacle: 3, betfair_ex_uk: 3, matchbook: 1.5, smarkets: 1.5, lowvig: 1.5, betonlineag: 1.2 };
const SPREAD_SD = { nba: 12, ncaam: 10.5, nfl: 13.3, ncaaf: 15.5 };
const TOTAL_SD = { nba: 18, ncaam: 15, nfl: 13.5, ncaaf: 16 };

const sleep = ms => new Promise(r => setTimeout(r, ms));
const etDay = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const normTeam = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const hits = (aliases, name) => { const n = normTeam(name); if (!n) return false;
  for (const a0 of aliases) { const a = normTeam(a0); if (!a) continue; if (a === n || n.endsWith(' ' + a) || a.endsWith(' ' + n) || (a.length >= 5 && (n.includes(a) || a.includes(n)))) return true; }
  return false; };
const devig = pairs => { const t = pairs.reduce((a, [, d]) => a + 1 / d, 0); const o = {}; for (const [n, d] of pairs) o[n] = (1 / d) / t; return o; };
const amerToMult = v => { const m = Number(String(v == null ? '' : v).replace(/^\+/, '')); return !Number.isFinite(m) || m === 0 ? null : m > 0 ? m / 100 : 100 / -m; };
// Normal CDF (Abramowitz-Stegun) and its inverse (Acklam), for moving a book's line to the poll's.
const Phi = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
const PhiInv = p => { p = Math.min(1 - 1e-9, Math.max(1e-9, p)); const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239],
  b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572], c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783],
  d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416], pl = 0.02425;
  if (p < pl) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  const q = p - 0.5, r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); };
const poisCdf = (k, lam) => { let s = 0, t = Math.exp(-lam); for (let i = 0; i <= k; i++) { s += t; t *= lam / (i + 1); } return s; };   // P(X <= k)
// Poisson rate whose P(total > line) is p (bisection).
const poisLam = (line, pOver) => { let lo = 0.01, hi = 30; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2, po = 1 - poisCdf(Math.floor(line), m); if (po < pOver) lo = m; else hi = m; } return (lo + hi) / 2; };

async function kvj(env, k) { try { return JSON.parse((await env.RATEBOARD_KV.get(k)) || 'null'); } catch (e) { return null; } }
async function rget(env, tok, path) {
  const r = await fetch('https://web.realapp.com/' + path, { headers: rsHeaders(tok), signal: AbortSignal.timeout(15000) });
  if (r.status === 429) throw new Error('429'); if (!r.ok) return null; return r.json().catch(() => null);
}

/* Games for a day (ET) per sport: Real game id, start, team keys. */
async function gamesFor(env, day) {
  const out = [];
  for (const sp of ['nba', 'ncaam', 'nfl', 'ncaaf', 'nhl']) {
    let m = null; try { m = await realDays(env, sp); } catch (e) {} const T = (m && m.byDay && m.byDay[day]) || {}, seen = new Set();
    for (const [k, x] of Object.entries(T)) if (x && x.gid && !seen.has(x.gid)) { seen.add(x.gid); out.push({ sp, gid: Number(x.gid), at: x.at, home: x.home ? k : x.opp, away: x.home ? x.opp : k }); }
  }
  // FC: every known club's Real schedule (already kept for 12 hours by the lineups job).
  try { const T = Object.values(((await fcrTeams(env, 0)) || {}).t || {}), seen = new Set();
    for (const t of T) { const c = await kvj(env, 'fc_real_sched_v1_' + t.id); for (const g of ((c && c.g) || [])) if (g && g.id && g.at && etDay(g.at) === day && !seen.has(g.id)) { seen.add(g.id); out.push({ sp: 'soccer', gid: Number(g.id), at: g.at }); } } } catch (e) {}
  return out;
}

/* Odds: one pull per sport (or soccer league) every 20 minutes while there are open polls in it. */
async function oddsFor(env, sp, st) {
  const key = env.ODDS_API_KEY; if (!key) return null;
  const keys = sp === 'soccer' ? SOCCER_KEYS : [ODDS_SPORT[sp]].filter(Boolean);
  const out = [];
  for (const k of keys) {
    const ck = 'pollodds_v1_' + k; let c = await kvj(env, ck);
    if (!c || Date.now() - c.at > 20 * 60000) {
      try { const books = (/^soccer_/.test(k) ? BOOKS_SOC : BOOKS_US).join(',');
        const r = await fetch(`https://api.the-odds-api.com/v4/sports/${k}/odds?apiKey=${encodeURIComponent(key)}&bookmakers=${books}&markets=h2h,spreads,totals&oddsFormat=decimal`, { signal: AbortSignal.timeout(20000) });
        st.credits = r.headers.get('x-requests-remaining') || st.credits; st.oddsCalls = (st.oddsCalls || 0) + 1;
        const j = r.ok ? await r.json() : []; c = { at: Date.now(), ev: (Array.isArray(j) ? j : []).map(e => ({ id: e.id, k, h: e.home_team, a: e.away_team, t: e.commence_time, bk: (e.bookmakers || []).map(b => ({ k: b.key, m: Object.fromEntries((b.markets || []).map(mk => [mk.key, mk.outcomes || []])) })) })) };
        await env.RATEBOARD_KV.put(ck, JSON.stringify(c), { expirationTtl: 3 * 3600 }); } catch (e) { st.oddsErr = String(e.message).slice(0, 80); }
    }
    if (c) for (const e of c.ev) out.push(e);
  }
  return out;
}

// Team names from Real's own game record (posts/<id> carries the game): every name-like field of each team object.
function teamNames(game, ids) {
  const out = {}; const walk = (o, d) => { if (!o || typeof o !== 'object' || d > 5) return; if (Array.isArray(o)) { for (const x of o) walk(x, d + 1); return; }
    if (o.id != null && ids.includes(Number(o.id))) { const l = out[o.id] = out[o.id] || [], loc = [], nick = [];
      for (const [k, v] of Object.entries(o)) { if (typeof v !== 'string' || v.length < 2 || v.length > 60) continue;
        if (/location|market|school|city|region/i.test(k)) loc.push(v); else if (/nickname|mascot|teamName$|^name$/i.test(k)) nick.push(v); else if (/name/i.test(k)) l.push(v); }
      for (const v of [...loc, ...nick]) if (!l.includes(v)) l.push(v);
      for (const a of loc) for (const b of nick) if (!b.includes(a)) l.push(a + ' ' + b); }   // "Duke" + "Blue Devils" -> "Duke Blue Devils"
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v, d + 1); };
  walk(game, 0); return out;
}
/* Player polls (Dennis, 2026-12-17): "Stat: 17+ points", "Anytime TD" - members pick any player. Priced from the
   books' player props: each player's chance to reach the number (an alternate line at it when there is one, else his
   main line moved: counts with a Poisson, points and yards with a normal spread). */
const PROP = { points: 'player_points', rebounds: 'player_rebounds', assists: 'player_assists', threePointersMade: 'player_threes', steals: 'player_steals', blocks: 'player_blocks',
  receptions: 'player_receptions', passingYards: 'player_pass_yds', rushingYards: 'player_rush_yds', receivingYards: 'player_reception_yds', offensiveYards: 'player_rush_reception_yds',
  passingTouchdowns: 'player_pass_tds', shots: 'player_shots_on_goal', shotsOnGoal: 'player_shots_on_goal', goals: 'player_goal_scorer_anytime', shotsOnTarget: 'player_shots_on_target' };
const ALT_OK = new Set(['player_points', 'player_rebounds', 'player_assists', 'player_threes', 'player_receptions', 'player_pass_yds', 'player_rush_yds', 'player_reception_yds', 'player_rush_reception_yds']);
const COUNT = new Set(['player_rebounds', 'player_assists', 'player_threes', 'player_steals', 'player_blocks', 'player_receptions', 'player_pass_tds', 'player_shots_on_goal', 'player_shots_on_target']);
const ANY = { Touchdown: 'player_anytime_td', Goal: 'player_goal_scorer_anytime' };
function propMarket(x) { const ai = (x.raw && x.raw.additionalInfo) || {};
  if (ai.isAnytimePlay && ANY[ai.playType]) return { mk: ANY[ai.playType], k: 1, label: ai.playType === 'Goal' ? 'Anytime goal' : 'Anytime TD' };
  if (ai.isMostStat && PROP[ai.stat] && Number(ai.threshold) > 0) return { mk: PROP[ai.stat], k: Number(ai.threshold), label: `${ai.threshold}+ ${String(ai.stat).replace(/([A-Z])/g, ' $1').toLowerCase()}` };
  return null; }
// Each player's chance of at least k, from one event's props { market: { player: { book: { L, o, u, alt } } } }.
function propChances(props, mk, k) {
  const out = {}, M = props[mk] || {}, Ma = props[mk + '_alternate'] || {};
  for (const pl of new Set([...Object.keys(M), ...Object.keys(Ma)])) { const ests = [];
    for (const [bk, b] of Object.entries({ ...(Ma[pl] || {}), ...(M[pl] || {}) })) { const w = W[bk] || 1;
      const lines = [[b.L, b.o, b.u], ...((b.alt || []))]; let done = false;
      for (const [L, o, u] of lines) if (L === k - 0.5 && o > 1) { ests.push([u > 1 ? devig([['o', o], ['u', u]]).o : (1 / o) / 1.07, w]); done = true; break; }   // exact "k+" line
      if (done || !(b.o > 1)) continue;
      const po = b.u > 1 ? devig([['o', b.o], ['u', b.u]]).o : (1 / b.o) / 1.07, L = Number(b.L);
      if (mk === 'player_anytime_td' || mk === 'player_goal_scorer_anytime') { if (k === 1) ests.push([po, w]); continue; }   // yes/no markets have no line
      if (b.L == null || !Number.isFinite(L)) continue;
      if (COUNT.has(mk)) { const lam = poisLam(L, po); ests.push([1 - poisCdf(k - 1, lam), w * 0.7]); }
      else { const sd = /yds/.test(mk) ? 0.45 * L + 8 : 0.33 * L + 1.5, mu = L + sd * PhiInv(po); ests.push([1 - Phi((k - 0.5 - mu) / sd), w * 0.7]); } }
    if (ests.length) out[pl] = ests.reduce((a, [v, ww]) => a + v * ww, 0) / ests.reduce((a, [, ww]) => a + ww, 0); }
  return out;
}
async function propsFor(env, ev, mks, st) {
  const key = env.ODDS_API_KEY; if (!key || !ev.id) return null;
  const ck = 'pollprops_v1_' + ev.id; let c = await kvj(env, ck); const want = [...new Set(mks.flatMap(m => ALT_OK.has(m) ? [m, m + '_alternate'] : [m]))].sort();
  if (c && Date.now() - c.at < 60 * 60000 && want.every(m => c.mks.includes(m))) return c.props;
  try { const books = (/^soccer_/.test(ev.k) ? BOOKS_SOC : BOOKS_US).join(',');
    const r = await fetch(`https://api.the-odds-api.com/v4/sports/${ev.k}/events/${ev.id}/odds?apiKey=${encodeURIComponent(key)}&bookmakers=${books}&markets=${want.join(',')}&oddsFormat=decimal`, { signal: AbortSignal.timeout(20000) });
    st.propCalls = (st.propCalls || 0) + 1; st.propCredits = (st.propCredits || 0) + (Number(r.headers.get('x-requests-last')) || 0);
    if (!r.ok) return c ? c.props : null; const d = await r.json(), P = {};
    for (const bk of (d.bookmakers || [])) for (const mk of (bk.markets || [])) for (const oc of (mk.outcomes || [])) {
      const pl = oc.description, side = /^(over|yes)/i.test(oc.name) ? 'o' : /^(under|no)/i.test(oc.name) ? 'u' : null; if (!pl || !side || !(oc.price > 1)) continue;
      const base = mk.key.replace(/_alternate$/, ''), m = (P[mk.key] = P[mk.key] || {}), x = (m[pl] = m[pl] || {}), b = (x[bk.key] = x[bk.key] || {});
      if (b.L != null && oc.point != null && b.L !== oc.point) { const a = (b.alt = b.alt || []); let r0 = a.find(q => q[0] === oc.point); if (!r0) { r0 = [oc.point, null, null]; a.push(r0); } r0[side === 'o' ? 1 : 2] = oc.price; continue; }
      b.L = oc.point ?? b.L; b[side] = oc.price; void base; }
    c = { at: Date.now(), mks: want, props: P }; await env.RATEBOARD_KV.put(ck, JSON.stringify(c), { expirationTtl: 6 * 3600 }); return P;
  } catch (e) { st.propErr = String(e.message).slice(0, 80); return c ? c.props : null; }
}
// Team names to match a poll's teams against the odds feed.
function aliases(sp, key, names) { const l = [ODDS_TEAMS[sp] && ODDS_TEAMS[sp][key], ...(names || [])].filter(Boolean); return l; }
function matchEvent(evs, p, nameOf) {
  const t = Date.parse(p.locksAt), H = aliases(p.sport, p.homeTeamKey, nameOf(p.homeTeamId)), A = aliases(p.sport, p.awayTeamKey, nameOf(p.awayTeamId));
  const near = evs.filter(e => Math.abs(Date.parse(e.t) - t) < 3 * 3600000);
  const both = near.find(e => hits(H, e.h) && hits(A, e.a)) || near.find(e => hits(H, e.a) && hits(A, e.h) && (e.swap = true));
  if (both) return both;
  // One team named the same and the same kickoff (within 20 min), with only one such game: Real's short names ("MSM",
  // "FC Bayern") don't always match the books' ("Mount St. Mary's Mountaineers", "Bayern Munich").
  // Short names ("Iowa" for "Iowa Hawkeyes", 2026-12-17: Dennis saw no line for BCU @ IOWA while DraftKings had one):
  // the books' name starting with Real's counts here, where the kickoff has to match and only one game can fit.
  // Codes too: "CLEV" -> "Cleveland St Vikings", "ORST" -> "Oregon St" (first letters of each word).
  const loose = (al, n) => hits(al, n) || al.some(a0 => { const a = normTeam(a0), nn = normTeam(n); if (a.length < 3) return false;
    if (nn.startsWith(a + ' ') || (!/\s/.test(a) && nn.startsWith(a))) return true;
    const w = nn.split(' '); for (let k = 1; k <= 3; k++) { if (w.slice(0, 3).map(x => x.slice(0, k)).join('').slice(0, a.length) === a && a.length >= 3 && w.length >= 2) return true; } return false; });
  const one = near.filter(e => Math.abs(Date.parse(e.t) - t) <= 20 * 60000 && (loose(H, e.h) || loose(A, e.a) || loose(H, e.a) || loose(A, e.h)));
  if (one.length === 1) { const e = one[0]; e.swap = loose(H, e.a) || loose(A, e.h); return e; }
  return null;
}
// Fair chances from the books, weighted; fn(book) returns { name: decimalPrice } or null.
function fair(bks, fn) {
  let wt = 0, used = 0; const acc = {};
  for (const b of bks) { const pr = fn(b); if (!pr) continue; used++; const p = devig(Object.entries(pr)); const w = W[b.k] || 1; wt += w; for (const [n, v] of Object.entries(p)) acc[n] = (acc[n] || 0) + w * v; }
  if (!wt) return null; for (const n of Object.keys(acc)) acc[n] /= wt; return { p: acc, n: used };
}

/* A poll about part of a game (1st half, a quarter, a period, an inning): the books' lines are for the whole game, so
   it isn't priced against them (Dennis, 2026-12-19: a 1st-half total was priced as total goals). */
const partialOf = x => { const ai = (x.raw && x.raw.additionalInfo) || {};
  const s = [x.header, x.kind, ...Object.values(ai).filter(v => typeof v === 'string')].filter(Boolean).join(' ');
  return /\b(1st|first|2nd|second)\s*half\b|\bhalf\b|\b[12]h\b|\bquarter\b|\bperiod\b|\binning\b|\bq[1-4]\b/i.test(s); };

/* Each option's fair chance for one poll, or null when the poll isn't a market the books carry. */
function price(p, e) {
  const ai = p.additionalInfo || {}, type = ai.type, sp = p.sport, opts = p.options || [];
  const homeName = e.swap ? e.a : e.h, awayName = e.swap ? e.h : e.a;
  const teamOf = o => { const id = o.additionalInfo && o.additionalInfo.teamId; return id === p.homeTeamId || o.label === p.homeTeamKey ? 'home' : id === p.awayTeamId || o.label === p.awayTeamKey ? 'away' : /draw|tie/i.test(o.label) ? 'draw' : null; };
  if (type === 'gamewinner' || type === 'moneyline') {
    const spread = p.showSpread && p.pointSpread != null && Number(p.pointSpread) !== 0 ? Number(p.pointSpread) : null;   // the home team's line
    if (spread == null) {   // straight winner (draw included for soccer)
      const f = fair(e.bk, b => { const o = b.m.h2h; if (!o || o.length < 2) return null; return Object.fromEntries(o.map(x => [x.name, x.price])); }); if (!f) return null;
      const P = {}; for (const o of opts) { const s = teamOf(o); P[o.id] = s === 'home' ? f.p[homeName] : s === 'away' ? f.p[awayName] : s === 'draw' ? f.p.Draw : null; }
      return { P, books: f.n, how: 'moneyline' };
    }
    // Against the spread: exact book line when there is one, else the margin model (basketball and football only).
    const exact = fair(e.bk, b => { const o = b.m.spreads; if (!o || o.length !== 2) return null; const h = o.find(x => x.name === homeName); return h && Number(h.point) === spread ? Object.fromEntries(o.map(x => [x.name, x.price])) : null; });
    let pHome = exact ? exact.p[homeName] : null, nB = exact ? exact.n : 0, how = 'spread';
    if (pHome == null && SPREAD_SD[sp]) { const mus = []; for (const b of e.bk) { const o = b.m.spreads; if (!o || o.length !== 2) continue; const h = o.find(x => x.name === homeName); if (!h) continue;
        const pc = devig(o.map(x => [x.name, x.price]))[homeName]; const x0 = -Number(h.point); mus.push([x0 + SPREAD_SD[sp] * PhiInv(pc), W[b.k] || 1]); }   // home margin mean
      if (mus.length) { const mu = mus.reduce((a, [m, w]) => a + m * w, 0) / mus.reduce((a, [, w]) => a + w, 0); pHome = 1 - Phi((-spread - mu) / SPREAD_SD[sp]); nB = mus.length; how = 'spread (moved)'; } }
    /* A line that belongs to the other side or another game gets no price (Dennis, 2026-12-19: a 6.5-point favourite
       priced at 10%). Two checks: Real's line and the books' moneyline agree on the favourite, and the chance to cover
       is not extreme (a spread is set near 50%; under 12% or over 88% means the line isn't this game's). The chance to
       cover is NOT compared with the chance to win: a favourite at 48% to cover is normal (fixed 2026-12-20). */
    const mlF = fair(e.bk, b => { const o = b.m.h2h; if (!o || o.length < 2) return null; return Object.fromEntries(o.map(x => [x.name, x.price])); });
    const pML = mlF ? mlF.p[homeName] : null;
    if (pML != null && Math.abs(pML - 0.5) > 0.05 && (spread < 0) !== (pML > 0.5)) return null;
    if (pHome != null && (pHome < 0.12 || pHome > 0.88)) return null;
    if (pHome == null) return null;
    const P = {}; for (const o of opts) { const s = teamOf(o); P[o.id] = s === 'home' ? pHome : s === 'away' ? 1 - pHome : null; }
    return { P, books: nB, how, line: spread };
  }
  if (type === 'totaloverunder') {
    const line = Number(ai.overUnderAmount); if (!Number.isFinite(line)) return null;
    const exact = fair(e.bk, b => { const o = b.m.totals; if (!o || o.length !== 2 || Number(o[0].point) !== line) return null; return Object.fromEntries(o.map(x => [x.name, x.price])); });
    let pOver = exact ? exact.p.Over : null, nB = exact ? exact.n : 0, how = 'total';
    if (pOver == null) { const ests = [];
      for (const b of e.bk) { const o = b.m.totals; if (!o || o.length !== 2) continue; const L = Number(o[0].point); if (!Number.isFinite(L)) continue; const po = devig(o.map(x => [x.name, x.price])).Over; if (po == null) continue;
        if (sp === 'nhl' || sp === 'soccer') { const lam = poisLam(L, po); ests.push([1 - poisCdf(Math.floor(line), lam), W[b.k] || 1]); }
        else if (TOTAL_SD[sp]) { const mu = L + TOTAL_SD[sp] * PhiInv(po); ests.push([1 - Phi((line - mu) / TOTAL_SD[sp]), W[b.k] || 1]); } }
      if (ests.length) { pOver = ests.reduce((a, [v, w]) => a + v * w, 0) / ests.reduce((a, [, w]) => a + w, 0); nB = ests.length; how = 'total (moved)'; } }
    if (pOver == null) return null;
    const P = {}; for (const o of opts) { const ov = o.additionalInfo && o.additionalInfo.over != null ? !!o.additionalInfo.over : /over/i.test(o.label); P[o.id] = ov ? pOver : 1 - pOver; }
    return { P, books: nB, how, line };
  }
  return null;
}

/* Every minute (collector tick): a slice of the work. Game post lists every 40 minutes until the game is over;
   open polls re-read every 15 minutes (their pick counts move); odds every 20. */
export async function pollsTick(env) {
  const kv = env.RATEBOARD_KV; if (!env.RATEBOARD_DB) return null;
  try { if (await kv.get('polls_lock')) return null; await kv.put('polls_lock', '1', { expirationTtl: 90 }); } catch (e) { return null; }
  try { if (await realBusy(env)) { await kv.delete('polls_lock'); return null; } } catch (e) {}
  const tok = scanTok(env), now = Date.now(), t0 = now, st = (await kvj(env, 'polls_stat')) || {};
  for (const k of Object.keys(st)) if (k.startsWith('dbg_')) delete st[k];
  let calls = 0; const budget = 40;
  try {
    for (const day of [etDay(now), etDay(now + 86400000)]) {
      const K = 'polls_v1_' + day; const S = (await kvj(env, K)) || { day, games: {}, polls: {} };
      if (!S.gamesAt || now - S.gamesAt > 30 * 60000) { for (const g of await gamesFor(env, day)) { const o = S.games[g.gid] || {}; S.games[g.gid] = { ...o, ...g }; } S.gamesAt = now; }
      // 1. Post lists.
      for (const g of Object.values(S.games)) { if (calls >= budget || Date.now() - t0 > 45000) break;
        const start = Date.parse(g.at); if (Number.isFinite(start) && now > start + 4 * 3600000 && g.postsAt) continue;   // finished
        if (g.postsAt && now - g.postsAt < (now > start - 30 * 60000 ? 10 : 40) * 60000) continue;
        let j = null; try { j = await rget(env, tok, `games/${g.gid}/sport/${g.sp}/posts`); } catch (e) { if (e.message === '429') { st.r429 = now; calls = budget; break; } } calls++; await sleep(800);
        g.postsAt = now;
        for (const ps of ((j && j.posts) || [])) { const ai = ps.additionalInfo || {}; if (!ai.pollId) continue;
          const pid = Number(ai.pollId), o = S.polls[pid] || {}; S.polls[pid] = { ...o, id: pid, post: ps.id, gid: g.gid, sp: g.sp, header: ps.header || null, type: ai.type || null, mid: !!ai.isMidgame || ai.type === 'midgame' || !!ai.isAnytimePlay, stat: ai.stat || null, lockAt: ps.pollsLockAt || o.lockAt || null }; } }
      // 2. Polls.
      const P = Object.values(S.polls).sort((a, b) => (a.readAt || 0) - (b.readAt || 0));
      for (const x of P) { if (calls >= budget || Date.now() - t0 > 45000) break;
        const locked = x.lockAt && Date.parse(x.lockAt) < now; if (x.readAt && (locked ? x.readAt > Date.parse(x.lockAt) : now - x.readAt < 15 * 60000)) continue;
        let j = null; try { j = await rget(env, tok, 'polls/' + x.id); } catch (e) { if (e.message === '429') { st.r429 = now; calls = budget; break; } } calls++; await sleep(800);
        const p = j && j.poll; x.readAt = now; if (!p) continue;
        Object.assign(x, { day: p.day, otd: !!p.isOnThisDayEligible, lockAt: p.locksAt || x.lockAt, kind: (p.additionalInfo || {}).type || x.type, line: (p.additionalInfo || {}).overUnderAmount ?? null,
          spread: p.showSpread ? p.pointSpread : null, spreadTxt: p.spreadDisplay || null, home: p.homeTeamKey, away: p.awayTeamKey, homeId: p.homeTeamId, awayId: p.awayTeamId, ml: [p.homeMoneyline, p.awayMoneyline, p.drawMoneyline],
          done: p.winningPollOptionId != null || !!p.isPush, raw: { sport: p.sport, locksAt: p.locksAt, additionalInfo: p.additionalInfo, showSpread: p.showSpread, pointSpread: p.pointSpread, homeTeamKey: p.homeTeamKey, awayTeamKey: p.awayTeamKey, homeTeamId: p.homeTeamId, awayTeamId: p.awayTeamId },
          opts: (p.options || []).map(o => ({ id: o.id, label: o.label, n: Number(o.count) || 0, odds: o.odds ?? null, mult: o.multiplier != null ? Number(o.multiplier) : amerToMult(o.odds), ai: o.additionalInfo ? { teamId: o.additionalInfo.teamId ?? null, over: o.additionalInfo.over ?? null } : null })) }); }
      // 2b. Team names for college and FC games (the odds feed spells names out; polls only carry codes): once a game.
      for (const x of Object.values(S.polls)) { if (calls >= budget || Date.now() - t0 > 45000) break; const g = S.games[x.gid];
        if (!g || g.nm || !x.post || !x.homeId || !['ncaam', 'ncaaf', 'soccer'].includes(x.sp)) continue;
        let j = null; try { j = await rget(env, tok, 'posts/' + x.post); } catch (e) { if (e.message === '429') { st.r429 = now; calls = budget; break; } } calls++; await sleep(800);
        g.nm = j && j.game ? teamNames(j.game, [Number(x.homeId), Number(x.awayId)]) : {}; }
      // 3. Prices for open polls the books carry.
      const bySp = {}; for (const x of Object.values(S.polls)) if (x.opts && !x.done && (!x.lockAt || Date.parse(x.lockAt) > now) && ['gamewinner', 'moneyline', 'totaloverunder'].includes(x.kind)) (bySp[x.sp] = bySp[x.sp] || []).push(x);
      for (const [sp, L] of Object.entries(bySp)) {
        const evs = await oddsFor(env, sp, st); if (!evs || !evs.length) continue;
        let FT = {}; if (sp === 'soccer') FT = ((await fcrTeams(env, 0)) || {}).t || {};
        for (const x of L) { const g = S.games[x.gid] || {}, names = id => [...((g.nm && g.nm[id]) || []), ...(FT[id] ? [FT[id].n, FT[id].sn] : [])].filter(Boolean);
          x.partial = partialOf(x); if (x.partial) { x.price = null; x.noMatch = false; continue; }   // 1st half etc.: no full-game line to price it from
          const e = matchEvent(evs, { ...x.raw, sport: sp }, names);
          if (!e) { x.price = null; x.noMatch = true; const dk = 'dbg_' + day + '_' + sp; if (!st[dk]) { const t = Date.parse(x.raw.locksAt);
              st[dk] = { home: x.raw.homeTeamKey, away: x.raw.awayTeamKey, lock: x.raw.locksAt, names: [names(x.raw.homeTeamId), names(x.raw.awayTeamId)], evs: evs.length,
                near: evs.map(v => [v.h, v.a, v.t, Math.round((Date.parse(v.t) - t) / 60000)]).sort((a, b) => Math.abs(a[3]) - Math.abs(b[3])).slice(0, 3) }; } continue; }
          x.noMatch = false;
          const pr = price({ ...x.raw, sport: sp, options: x.opts.map(o => ({ id: o.id, label: o.label, additionalInfo: o.ai })) }, e);
          x.price = pr ? { P: pr.P, books: pr.books, how: pr.how, at: now } : null; }
      }
      // 3b. Player polls: the game's props (one pull an hour per game, only markets these polls need).
      { const byG = {}; for (const x of Object.values(S.polls)) if (x.opts && x.kind === 'player' && !x.done && (!x.lockAt || Date.parse(x.lockAt) > now) && propMarket(x)) (byG[x.gid] = byG[x.gid] || []).push(x);
        for (const [gid, L] of Object.entries(byG)) { if (Date.now() - t0 > 50000) break; const sp = L[0].sp;
          // The game's teams: this poll's own, else another poll of the same game.
          const ref = Object.values(S.polls).find(y => String(y.gid) === String(gid) && y.raw && y.raw.homeTeamKey) || L[0]; if (!ref.raw || !ref.raw.homeTeamKey) continue;
          const evs = await oddsFor(env, sp, st); if (!evs) continue; const g = S.games[gid] || {}, names = id => ((g.nm && g.nm[id]) || []);
          const e = matchEvent(evs, { ...ref.raw, sport: sp }, names); if (!e) { for (const x of L) { x.props = null; x.noLine = true; } continue; }
          for (const x of L) x.noLine = false;
          const props = await propsFor(env, e, [...new Set(L.map(x => propMarket(x).mk))], st); if (!props) continue;
          for (const x of L) { const pm = propMarket(x), ch = propChances(props, pm.mk, pm.k);
            x.props = { at: now, label: pm.label, list: Object.entries(ch).filter(([, p]) => p >= 0.5).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([n, p]) => [n, Math.round(p * 1000) / 1000]), n: Object.keys(ch).length }; } } }
      // Drop games and polls from finished days' leftovers; save.
      await kv.put(K, JSON.stringify(S), { expirationTtl: 3 * 86400 });
      { const kinds = {}; for (const x of Object.values(S.polls)) { if (!x.opts) continue; const k = (x.kind || '?') + (x.spreadTxt ? '+spread' : '') + '/' + x.sp; const a = kinds[k] = kinds[k] || [0, 0, 0, 0]; a[0]++; if (x.price) a[1]++; if (x.noMatch) a[2]++; if (x.otd && x.opts.every(o => o.odds == null)) a[3]++; }
        st['kinds_' + day] = kinds;
        const pl = Object.values(S.polls).filter(x => x.opts && x.kind === 'player').slice(0, 4);
        st['player_' + day] = pl.map(x => ({ h: x.header, ai: x.raw && x.raw.additionalInfo, opts: x.opts.slice(0, 6).map(o => o.label), n: x.opts.length, otd: x.otd, lock: x.lockAt, sp: x.sp })); }
      st[day] = { games: Object.keys(S.games).length, polls: Object.keys(S.polls).length, read: Object.values(S.polls).filter(x => x.opts).length, priced: Object.values(S.polls).filter(x => x.price).length, otd: Object.values(S.polls).filter(x => x.otd).length };
    }
  } catch (e) { st.err = String(e.message).slice(0, 120); }
  st.at = Date.now(); st.calls = calls;
  try { await kv.put('polls_stat', JSON.stringify(st), { expirationTtl: 7 * 86400 }); await kv.delete('polls_lock'); } catch (e) {}
  return calls ? `polls ${calls}` : null;
}

/* What the page shows for a day: 3rd OTD (OTD eligible, no odds on the poll = even money, top 10 by chance) and
   Karma (every poll, the side with the best EV per 1 staked at the poll's own payout). */
export async function pollsView(env, day) {
  const S = (await kvj(env, 'polls_v1_' + day)) || { polls: {} }, now = Date.now();
  const rows = [];
  for (const x of Object.values(S.polls)) { if (!x.opts) continue; if (x.kind === 'player' && !propMarket(x)) continue;
    const even = x.opts.every(o => o.odds == null), P = x.price && !partialOf(x) ? x.price.P : null;   // a part-of-game poll is never priced from full-game lines
    const sides = x.opts.map(o => { const p = P && P[o.id] != null ? P[o.id] : null, mult = o.mult != null ? o.mult : 1;
      return { label: o.label, n: o.n, odds: o.odds, mult: Math.round(mult * 1000) / 1000, p: p == null ? null : Math.round(p * 1000) / 1000, ev: p == null ? null : Math.round((p * mult - (1 - p)) * 1000) / 1000 }; });
    // A side is only shown when every side is priced and they add up to 100% (one side alone isn't a read), and only if it's +EV.
    const complete = sides.length > 1 && sides.every(s => s.p != null) && Math.abs(sides.reduce((a, s) => a + s.p, 0) - 1) < 0.02;
    let best = complete ? sides.slice().sort((a, b) => b.ev - a.ev)[0] : null; const noEdge = !!(best && best.ev < 0); if (noEdge) best = null;
    const tot = x.opts.reduce((a, o) => a + o.n, 0), part = partialOf(x);
    const tref = x.away && x.home ? x : Object.values(S.polls).find(y => y.gid === x.gid && y.away && y.home), teams = tref ? `${tref.away} @ ${tref.home}` : null;
    let what = x.kind === 'totaloverunder' ? `Total ${x.line}` : x.kind === 'gamewinner' ? (x.spreadTxt ? `Spread: ${x.spreadTxt}` : 'Winner') : x.header || x.kind || 'Poll';
    if (part) what = x.header ? x.header : `Part of the game · ${what}`;
    const pm = x.kind === 'player' ? propMarket(x) : null;
    rows.push({ id: x.id, sp: x.sp, teams, home: x.home || (tref && tref.home) || null, spread: x.spread != null ? Number(x.spread) : null, line: x.line != null ? Number(x.line) : null, what: pm ? pm.label : what, props: x.props ? x.props.list : null, propsN: x.props ? x.props.n : null, header: x.header, kind: x.kind, mid: !!x.mid, otd: !!x.otd, even, lockAt: x.lockAt, locked: !!(x.lockAt && Date.parse(x.lockAt) < now), done: !!x.done,
      url: x.post && SPCODE[x.sp] ? 'https://www.realapp.com/' + routeId([7, SPCODE[x.sp], 0, Number(x.post)]) : null, total: tot, sides, best, noEdge, partial: part, how: x.price ? x.price.how : null, books: x.price ? x.price.books : 0, noMatch: !!(x.noMatch || x.noLine) });
  }
  const open = rows.filter(r => !r.locked && !r.done);
  const otd = open.filter(r => r.otd && r.even && r.best).sort((a, b) => b.best.p - a.best.p).slice(0, 10);
  // Games the books don't carry at all (Dennis, 2026-12-17): listed on their own, one per game, under the player polls.
  const nl = {}; for (const r of rows) if (r.noMatch && !r.locked) { const g = nl[r.teams + '|' + r.sp] = nl[r.teams + '|' + r.sp] || { sp: r.sp, teams: r.teams, lockAt: r.lockAt, url: r.url, id: 'g' + r.id, what: [] }; if (!g.what.includes(r.what)) g.what.push(r.what); }
  const noLines = Object.values(nl).sort((a, b) => Date.parse(a.lockAt) - Date.parse(b.lockAt));
  // Game polls; ones with no line (no sportsbook line, or not a market the books carry) go last (Dennis, 2026-12-17).
  const karma = rows.filter(r => r.kind !== 'player').sort((a, b) => (a.locked - b.locked) || (!!a.best === !!b.best ? 0 : a.best ? -1 : 1) || ((b.best ? b.best.ev : -9) - (a.best ? a.best.ev : -9)) || (Date.parse(a.lockAt) - Date.parse(b.lockAt)));
  // Most players first (Dennis, 2026-12-17), then by lock time.
  const players = rows.filter(r => r.kind === 'player' && !r.locked).sort((a, b) => ((b.props || []).length - (a.props || []).length) || (Date.parse(a.lockAt) - Date.parse(b.lockAt)));
  return { day, at: S.gamesAt || null, otd, karma, players, noLines, counts: { polls: rows.length, open: open.length, priced: rows.filter(r => r.best).length } };
}

