/* Polls (Dennis, 2026-12-17): Real's game polls for today and tomorrow, priced with The Odds API.
   - Which polls: every game on Real's schedules (NBA, CBB, NFL, CFB, NHL and FC) has a post list,
     games/<id>/sport/<sp>/posts, and each poll post names its poll; polls/<id> gives the poll itself
     (type, line, options with Real's own odds if any, how many members picked each, OTD eligible).
   - Pricing: The Odds API's moneyline, spread and total for the game, the bookmaker margin taken out and the
     sharp books weighted most. A poll at a different line than the books is moved with the usual model
     (normal margin/total for basketball and football, Poisson goals for hockey and soccer).
   - EV per 1 staked: chance x payout - (1 - chance). No odds on a poll = even money (payout 1).
   Kept in KV polls_v1_<ET day>; the page reads op=polls (swaps.js). Real is read gently (one call every
   ~0.8 s, a few dozen a minute at most, never while Real is busy for the swap bot or scans).
   - 2026-12-22: open to everyone, four tabs. Each poll is open, paused, closed or settled by what Real itself says
     (lifeOf below); closed ones move to the archive in lib/pollsarc.js with the last prediction made while open. */
import { rsHeaders, scanTok, realDays, fcrTeams, fcrSchedule, routeId, realBusy } from './swaps.js';
import { ODDS_TEAMS, ODDS_SPORT } from '../../lib/teams.js';
import { arcReady, snapWrite, snapGet, closeWrite, closeTime, reopenWrite, settleWrite, dueList, dueLater, closedArgs, closedPage, closedHits } from '../../lib/pollsarc.js';
import { renderPolls } from '../../lib/pollshtml.js';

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
  // 2026-12-22: a server error throws, so the tick can tell "Real is down" from "no such poll". Neither closes a poll.
  if (r.status === 429) throw new Error('429'); if (r.status >= 500) throw new Error('http ' + r.status); if (!r.ok) return null; return r.json().catch(() => null);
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
    if (c) for (const e of c.ev) { e.pulled = c.at; out.push(e); }   // when these lines were pulled (2026-12-22, kept with the prediction)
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

/* ---------- What state a poll is in (2026-12-22) ----------
   Only what Real sends decides it: its answer (winningPollOptionId, isPush), a closed or paused marker if it sends one,
   and the poll's own lock time. A game starting or ending never closes a poll, and neither does a read that failed.
   Known for sure (seen on live polls, 2026-12-22): locksAt, winningPollOptionId(s), isPush, deletedAt (Real took the poll down), options[].isLocked. The other names are guarded guesses; which
   of them Real really sends shows up in polls_stat.shape. */
const CLOSEISH = /lock|clos|status|state|open|suspend|pause|settl|resolv|win|push|cancel|void|final|ends?at/i, PRIVATE = /user|avatar|email|token|hash/i;
const msOf = v => { if (v == null || v === '' || typeof v === 'boolean') return null; const n = typeof v === 'number' ? (v < 1e12 ? v * 1000 : v) : Date.parse(v); return Number.isFinite(n) && n > 1.5e12 ? n : null; };
export function readState(p, now) {
  const yes = l => l.some(k => p[k] === true), word = String([p.status, p.state, p.pollStatus].find(v => typeof v === 'string') || ''), opts = Array.isArray(p.options) ? p.options : [];
  const list = Array.isArray(p.winningPollOptionIds) && p.winningPollOptionIds.length ? p.winningPollOptionIds : null;
  const win = p.winningPollOptionId != null ? [p.winningPollOptionId] : list || opts.filter(o => o && (o.isWinner === true || o.isCorrect === true)).map(o => o.id);
  const at = /^(open|active|live)$/i.test(word) ? null : [p.closedAt, p.lockedAt, p.deletedAt].map(msOf).find(t => t && t <= now) || null;
  if (p.isPush === true || win.length) return { state: 'settled', win, push: p.isPush === true, at };
  if (at || yes(['isClosed', 'closed', 'isLocked', 'locked']) || /^(closed|locked|final|finished|completed?|ended|expired|resolved|settled|graded|cancell?ed|void(ed)?)$/i.test(word)) return { state: 'closed', win, push: false, at };
  // Every answer locked before the poll's own lock time: can't be picked now, may open again.
  if (yes(['isSuspended', 'suspended', 'isPaused', 'paused']) || /^(suspend|pause)/i.test(word) || (opts.length && opts.every(o => o && o.isLocked === true))) return { state: 'suspended', win, push: false, at: null };
  return { state: 'open', win, push: false, at: null };
}
export const lifeOf = (x, now) => x.done ? 'settled' : x.shut ? 'closed' : x.lockAt && Date.parse(x.lockAt) <= now ? 'closed' : x.susp ? 'suspended' : 'open';
// When it closed and how that's known: Real's own field, its lock time, or the first read that showed it closed.
function closeOf(x, now) {
  const lock = msOf(x.lockAt), locked = lock && lock <= now;
  if (x.realClosed) return { at: x.realClosed, src: 'real' };
  if (locked && (!x.goneAt || lock <= x.goneAt)) return { at: lock, src: 'lock time' };
  return x.goneAt && x.openAt ? { at: x.goneAt, src: 'seen' } : { at: x.goneAt || x.readAt || now, src: 'unknown' };   // never seen open: the real time isn't known
}
/* Pregame or in-game at time t: Real's in-game mark, else the poll still being open after its game's start. An
   "anytime touchdown" poll is not in-game by its name (its lock time decides). Null = the start time isn't known. */
const midFlag = x => { const ai = (x.raw && x.raw.additionalInfo) || {}; return !!(ai.isMidgame || ai.type === 'midgame' || x.type === 'midgame' || (x.midF ?? (x.mid && !ai.isAnytimePlay))); };
export function clsOf(S, x, t) {
  if (midFlag(x)) return 'ingame'; const start = msOf((S.games[x.gid] || {}).at), lock = msOf(x.lockAt);
  if (!start) return null; const late = 5 * 60000;   // a lock a few minutes after the listed start is still the start
  return t >= start && (lock ? lock > start + late : t >= start + late) ? 'ingame' : 'pregame';
}
// One good read of polls/<id> into the saved poll.
function applyPoll(x, p, now) {
  const s = readState(p, now), was = x.readAt ? lifeOf(x, now) : null;
  Object.assign(x, { readAt: now, failAt: 0, fails: 0, day: p.day, otd: !!p.isOnThisDayEligible, lockAt: p.locksAt || x.lockAt, kind: (p.additionalInfo || {}).type || x.type, line: (p.additionalInfo || {}).overUnderAmount ?? null,
    spread: p.showSpread ? p.pointSpread : null, spreadTxt: p.spreadDisplay || null, home: p.homeTeamKey, away: p.awayTeamKey, homeId: p.homeTeamId, awayId: p.awayTeamId, ml: [p.homeMoneyline, p.awayMoneyline, p.drawMoneyline],
    done: s.state === 'settled', shut: s.state === 'closed', susp: s.state === 'suspended', win: s.win, push: s.push, realClosed: s.at,
    raw: { sport: p.sport, locksAt: p.locksAt, additionalInfo: p.additionalInfo, showSpread: p.showSpread, pointSpread: p.pointSpread, homeTeamKey: p.homeTeamKey, awayTeamKey: p.awayTeamKey, homeTeamId: p.homeTeamId, awayTeamId: p.awayTeamId },
    // Close-related values exactly as Real sent them, to check the reading above against.
    mark: Object.fromEntries(Object.entries(p).filter(([k, v]) => CLOSEISH.test(k) && !PRIVATE.test(k) && (v === null || typeof v !== 'object')).slice(0, 25)) });
  // A read without options keeps the ones we have.
  if (Array.isArray(p.options) && (p.options.length || !x.opts)) x.opts = p.options.map(o => ({ id: o.id, label: o.label, n: Number(o.count) || 0, odds: o.odds ?? null, mult: o.multiplier != null ? Number(o.multiplier) : amerToMult(o.odds), ai: o.additionalInfo ? { teamId: o.additionalInfo.teamId ?? null, over: o.additionalInfo.over ?? null } : null }));
  const life = lifeOf(x, now);
  if (life === 'open' || life === 'suspended') { x.openAt = now; x.goneAt = null; } else if (was !== 'closed' && was !== 'settled') x.goneAt = now;
}
// Field names Real sends (names and kinds only, nothing about people), for the health page.
function noteShape(st, p, ps) {
  const sh = st.shape = st.shape || {}, add = (k, o) => { if (!o || typeof o !== 'object') return; sh[k] = [...new Set([...(sh[k] || []), ...Object.keys(o).filter(n => !PRIVATE.test(n))])].slice(0, 90); };
  if (p) { add('poll', p); add('info', p.additionalInfo); for (const o of (p.options || []).slice(0, 4)) add('option', o); const c = sh.close = sh.close || {};
    for (const [k, v] of Object.entries(p)) if (CLOSEISH.test(k) && !PRIVATE.test(k)) { const t = v === null ? 'null' : typeof v; c[k] = [...new Set([...(c[k] || []), t])].slice(0, 5); } }
  if (ps) { add('post', ps); add('postInfo', ps.additionalInfo); }
}

/* Everything that needs no call to Real: polls that closed go to the archive with their frozen prediction, results Real
   gave are written, and a poll Real opened again comes back (its closed record is kept, out of the list). */
async function archive(db, S, now, st) {
  let n = 0; const m = refs(S);
  for (const x of Object.values(S.polls)) { if (!x.opts) continue; const life = lifeOf(x, now), round = x.round || 1;
    try {
      if (life === 'open' || life === 'suspended') { if (!x.arc) continue; await reopenWrite(db, x.id, round, now); x.round = round + 1; x.arc = 0; x.setl = 0; x.snapH = null; x.snapP = 0; x.reopened = now; st.reopened = (st.reopened || 0) + 1; n++; continue; }
      const c = closeOf(x, now);
      if (!x.arc) {
        const row = buildRow(S, x, c.at, m), g = S.games[x.gid] || {};
        // A poll saved before the archive existed: its last price was recorded while it was open, so it counts as recorded.
        if (x.price && x.price.at < c.at && !(await snapGet(db, x.id, round))) await snapWrite(db, { ...snapOf(S, x, row, x.price.at), round, imported: 1 });
        await closeWrite(db, { pid: x.id, round, day: S.day, sp: x.sp, cls: clsOf(S, x, c.at), gid: x.gid, teams: row.teams, q: row.what, header: x.header || null, kind: x.kind || null, opts: x.opts.map(o => ({ id: o.id, label: o.label, mult: o.mult })).slice(0, 40), url: row.url,
          gameAt: msOf(g.at), lockAt: msOf(x.lockAt), closedAt: c.at, closedSrc: c.src, seenAt: now, lastOpenAt: x.openAt || null, words: wordsOf(x, row) });
        x.arc = 1; x.arcAt = c.at; x.setl = 0; n++; }
      else if (x.arcAt !== c.at && c.src !== 'unknown') { await closeTime(db, x.id, round, c.at, c.src, clsOf(S, x, c.at)); x.arcAt = c.at; n++; }
      if (life === 'settled' && !x.setl && (x.push || (x.win || []).length)) { await settleWrite(db, x.id, round, x, now); x.setl = 1; n++; }
    } catch (e) { st.arcErr = String(e.message).slice(0, 120); } }
  return n;
}
const wordsOf = (x, row) => { const T = ODDS_TEAMS[x.sp] || {}; return [row.teams, T[row.home], T[row.away], row.what, x.header, ...(x.opts || []).slice(0, 40).map(o => o.label), ...((x.props && x.props.list) || []).map(p => p[0])].filter(Boolean).join(' '); };
/* The prediction as shown on the page right now (the Karma pick, chances and EV; a player poll's top list). */
function snapOf(S, x, row, at) {
  const priced = row.sides.some(s => s.p != null), b = x.kind === 'player' ? null : row.best;
  return { pid: x.id, round: x.round || 1, takenAt: at, cls: clsOf(S, x, at), gameAt: msOf((S.games[x.gid] || {}).at), lockAt: msOf(x.lockAt), pick: b ? b.id : null, pickTxt: b ? sideTxt(row, b) : null, pickP: b ? b.p : null, pickEv: b ? b.ev : null,
    opts: row.sides.map(s => ({ id: s.id, label: s.label, p: s.p, ev: s.ev, mult: s.mult })).slice(0, 40), props: x.kind === 'player' ? row.props : null, how: priced ? row.how : null, books: priced ? row.books : null, oddsAt: (priced && x.price && x.price.oddsAt) || null, none: whyNone(row) };
}
const PRICED = ['gamewinner', 'moneyline', 'totaloverunder'];
const whyNone = r => r.kind === 'player' ? ((r.props || []).length ? null : r.noMatch ? 'nomatch' : 'props') : r.best ? null : r.noEdge ? 'noedge' : r.partial ? 'partial' : r.noMatch ? 'nomatch' : PRICED.includes(r.kind) ? 'noprice' : 'market';
async function snapshots(db, S, st) {
  const m = refs(S);
  for (const x of Object.values(S.polls)) { const now = Date.now(); if (!x.opts || x.arc || lifeOf(x, now) !== 'open') continue;
    const row = buildRow(S, x, now, m), s = snapOf(S, x, row, now), { takenAt, oddsAt, ...rest } = s, h = hash(JSON.stringify(rest)); if (h === x.snapH) continue;
    // The books' feed dropping a game keeps the last real prediction; a price the model took back doesn't.
    if (x.snapP && !row.sides.some(v => v.p != null) && !(row.props || []).length && (s.none === 'nomatch' || s.none === 'props')) continue;
    try { await snapWrite(db, s); x.snapH = h; x.snapP = row.sides.some(v => v.p != null) || !!(row.props || []).length; } catch (e) { st.snapErr = String(e.message).slice(0, 120); } }
}
const hash = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };

/* Final only when Real's own saved schedule (or a game record we already read) says so - no extra calls. */
async function markFinals(env, S, now) {
  for (const g of Object.values(S.games)) { const start = msOf(g.at); if (g.fin || !start || now < start + 90 * 60000 || now - (g.finAt || 0) < 10 * 60000) continue; g.finAt = now;
    const x = Object.values(S.polls).find(y => y.gid === g.gid && y.homeId); if (!x) continue;
    const c = await kvj(env, g.sp === 'soccer' ? 'fc_real_sched_v1_' + x.homeId : `real_sched_v1_${g.sp}_${x.homeId}`);
    if (((c && c.g) || []).some(r => Array.isArray(r) ? Number(r[4]) === g.gid && r[2] === 1 : r && Number(r.id) === g.gid && r.st === 'final')) g.fin = 1; }
}

/* Every minute (collector tick), at most 40 calls to Real, 0.8 s apart, in this order (2026-12-22):
   1. open in-game polls and polls within 5 minutes of locking, about once a minute, and paused ones every 3 (up to 20 calls, longest wait first),
      and one read right after a lock time to confirm it wasn't moved
   2. post lists of games being played, about once a minute (longest wait first), each new poll read at once; then the
      other games' lists every 40 minutes (10 near a start), polls never read, team names
      (2026-12-30: Real's in-game polls are only open a few minutes. Read every 10, 121 of 160 had closed before we saw them.)
   3. closed polls still waiting on a result (10 min, 30 min, 1h, 3h, then every 6h, up to 7 days), past midnight too
   4. every other open poll each 15 minutes (their pick counts move). Odds every 20.
   A 429 stops the calls and waits 2 minutes, doubling to 30 while it lasts. */
const BUDGET = 40;
// How long a game can still post in-game polls when nothing has said it's final (hours from its listed start).
const PLAY_H = { nba: 3, ncaam: 2.75, nhl: 3.25, nfl: 3.75, ncaaf: 4, soccer: 2.25 };
const playing = (g, t) => { const s = Date.parse(g.at); return !g.fin && Number.isFinite(s) && t >= s && t < s + (PLAY_H[g.sp] || 3) * 3600000; };
export async function pollsTick(env) {
  const kv = env.RATEBOARD_KV, db = env.RATEBOARD_DB; if (!db) return null;
  try { if (await kv.get('polls_lock')) return null; await kv.put('polls_lock', '1', { expirationTtl: 90 }); } catch (e) { return null; }
  const PACE = env.POLLS_PACE_MS ?? 800, tok = scanTok(env), now = Date.now(), t0 = now, st = (await kvj(env, 'polls_stat')) || {};
  for (const k of Object.keys(st)) if (k.startsWith('dbg_')) delete st[k];
  const D = new Map(), today = etDay(now), K = d => 'polls_v1_' + d;
  const load = async d => { if (!D.has(d)) D.set(d, (await kvj(env, K(d))) || { day: d, games: {}, polls: {} }); return D.get(d); };
  // Kept 8 days (was 3), as long as results are looked for.
  const save = async S => { if (Object.keys(S.games).length || Object.keys(S.polls).length || S.gamesAt) await kv.put(K(S.day), JSON.stringify(S), { expirationTtl: 8 * 86400 }); };
  let calls = 0, stop = false, bad = 0, threw = false; const can = cap => !stop && calls < cap && Date.now() - t0 < 45000;
  const real = async path => { calls++; threw = false; let j = null;
    try { j = await rget(env, tok, path); bad = 0; } catch (e) { threw = true;
      if (e.message === '429') { st.r429 = Date.now(); stop = true; const n = Math.min(((st.back && st.back.n) || 0) + 1, 5); st.back = { n, until: Date.now() + Math.min(30, 2 ** n) * 60000 }; return null; }
      st.readErr = { at: Date.now(), msg: String(e.message).slice(0, 80) }; if (++bad >= 5) stop = true; }   // Real is down: leave it alone until next minute
    await sleep(PACE); return j; };
  const readPoll = async x => { const j = await real('polls/' + x.id), p = j && j.poll, t = Date.now();
    if (!p || typeof p !== 'object' || (p.id != null && Number(p.id) !== Number(x.id))) { if (!threw) { x.failAt = t; x.fails = (x.fails || 0) + 1; } return false; }   // changes nothing about the poll itself; Real being down isn't held against one poll
    applyPoll(x, p, t); noteShape(st, p); return true; };
  const waiting = x => x.failAt && Date.now() - x.failAt < Math.min(x.opts ? 5 : 15, 2 ** ((x.fails || 1) - 1)) * 60000 - 20000;   // empty answers: again after 1, 2, 4, then 5 minutes (15 for a poll never read)
  try {
    await arcReady(db);
    // Days still in play besides today and tomorrow: last night's games after midnight ET, and the days saved before the archive began.
    const extra = new Set(st.extraDays || []), back = n => etDay(now - n * 86400000);
    if (st.prevSeen !== back(1)) { extra.add(back(1)); st.prevSeen = back(1); }
    if (!(await kv.get('polls_since_v1'))) { await kv.put('polls_since_v1', String(now)); for (const n of [2, 3]) extra.add(back(n)); }
    const order = [today, ...[...extra].filter(d => d < today).sort().reverse(), etDay(now + 86400000)];
    for (const day of order) { const S = await load(day);
      if (day >= today && (!S.gamesAt || now - S.gamesAt > 30 * 60000)) { for (const g of await gamesFor(env, day)) { const o = S.games[g.gid] || {}; S.games[g.gid] = { ...o, ...g }; } S.gamesAt = now; }
      if (await archive(db, S, Date.now(), st)) await save(S); }
    try { if (await realBusy(env)) { st.extraDays = [...extra]; await kv.put('polls_stat', JSON.stringify(st), { expirationTtl: 7 * 86400 }); await kv.delete('polls_lock'); return null; } } catch (e) {}
    if (st.back && st.back.until > now) stop = true;
    const all = () => order.flatMap(d => Object.values(D.get(d).polls).map(x => [D.get(d), x]));
    // 1. Polls that can close any minute. Score above 1 = due; the longest overdue first.
    const due = ([S, x]) => { const t = Date.now(), lock = msOf(x.lockAt), age = t - (x.readAt || 0), life = lifeOf(x, t); if (waiting(x) || life === 'settled') return 0;
      if (x.shut) return (lock ? lock > t : t - (x.goneAt || 0) < 30 * 60000) ? age / 170000 : 0;   // closed before its lock time (or with none given: for half an hour): it may open again
      if (life === 'closed') return lock && (x.readAt || 0) < lock && t - lock < 30 * 60000 ? 1 + (t - lock) / 60000 : 0;
      if (life === 'suspended') return age / 170000;
      return clsOf(S, x, t) === 'ingame' || (lock && lock - t <= 5 * 60000) ? age / 40000 : 0; };
    const hot = all().map(a => [due(a), a[1]]).filter(a => a[0] >= 1).sort((a, b) => b[0] - a[0]); st.hot = hot.length;
    // Games being played whose list is due, longest wait first. They keep at least 26 of the 40 calls.
    const on = order.flatMap(d => Object.values(D.get(d).games).map(g => [D.get(d), g])).filter(([, g]) => playing(g, now)), onDue = on.filter(([, g]) => now - (g.postsAt || 0) >= 50000 && !(g.failAt && now - g.failAt < 2 * 60000)).sort((a, b) => (a[1].postsAt || 0) - (b[1].postsAt || 0));
    st.playing = on.length; st.playWait = onDue.length ? Math.round((now - Math.max(onDue[0][1].postsAt || 0, Date.parse(onDue[0][1].at))) / 1000) : 0;
    for (const [, x] of hot) { if (!can(onDue.length > 6 ? 14 : 20)) break; await readPoll(x); }
    // 2. Post lists.
    const readPosts = async (S, g) => { const fresh = [];
      const j = await real(`games/${g.gid}/sport/${g.sp}/posts`); if (!j) { if (!stop) g.failAt = Date.now(); return fresh; } g.postsAt = Date.now(); g.failAt = 0; if (j.game && j.game.status === 'final') g.fin = 1;
      for (const ps of (j.posts || [])) { const ai = ps.additionalInfo || {}; if (!ai.pollId) continue; noteShape(st, null, ps);
        const pid = Number(ai.pollId), o = S.polls[pid] || {}, moved = o.postLock !== undefined && ps.pollsLockAt && ps.pollsLockAt !== o.postLock;
        // The poll's own lock time wins once it has been read; a changed one on the post means read the poll again now.
        S.polls[pid] = { ...o, id: pid, post: ps.id, gid: g.gid, sp: g.sp, header: ps.header || null, type: ai.type || null, mid: !!ai.isMidgame || ai.type === 'midgame' || !!ai.isAnytimePlay, midF: !!ai.isMidgame || ai.type === 'midgame', stat: ai.stat || null, lockAt: (o.opts && o.lockAt) || ps.pollsLockAt || o.lockAt || null, postLock: ps.pollsLockAt || null, ...(moved ? { again: 1 } : {}) };
        const x = S.polls[pid], lock = msOf(x.lockAt); if ((!x.readAt || x.again) && !waiting(x) && (!lock || lock > Date.now())) fresh.push(x); }
      return fresh; };
    for (const [S, g] of onDue) { if (!can(BUDGET - 4)) break; let got = 0;
      for (const x of await readPosts(S, g)) { if (!can(BUDGET - 2)) break; if (await readPoll(x)) { x.again = 0; got++; } }
      if (got) await save(S); }   // on the page now, not after the rest of this minute's calls
    for (const day of order) for (const g of Object.values(D.get(day).games)) { const S = D.get(day); if (!can(BUDGET - 4)) break; const t = Date.now();
      const start = Date.parse(g.at); if (Number.isFinite(start) && t > start + 4 * 3600000 && g.postsAt) continue;   // finished
      if (g.postsAt && t - g.postsAt < (t > start - 30 * 60000 ? 10 : 40) * 60000) continue; if (g.failAt && t - g.failAt < 5 * 60000) continue; await readPosts(S, g); }
    // Polls never read, and ones whose lock time just changed. Ones that can still be answered first, closing soonest first.
    const ends = x => { const l = msOf(x.lockAt), t = Date.now(); return !l ? t : l > t ? l : l + 1e13; };
    for (const [, x] of all().filter(a => !a[1].readAt || a[1].again).sort((a, b) => ends(a[1]) - ends(b[1]))) { if (!can(BUDGET - 4)) break; if ((x.readAt && !x.again) || waiting(x)) continue; if (await readPoll(x)) x.again = 0; }
    // Team names for college and FC games (the odds feed spells names out; polls only carry codes): once a game.
    for (const [S, x] of all()) { if (!can(BUDGET - 4)) break; const g = S.games[x.gid];
      if (!g || g.nm || !x.post || !x.homeId || !['ncaam', 'ncaaf', 'soccer'].includes(x.sp)) continue;
      const j = await real('posts/' + x.post); if (stop) break; g.nm = j && j.game ? teamNames(j.game, [Number(x.homeId), Number(x.awayId)]) : {}; if (j && j.game && j.game.status === 'final') g.fin = 1; }
    // 3. Results for closed polls, whatever day they're from. A day no longer saved is settled from its archive row alone.
    const owed = can(BUDGET) ? await dueList(db, now, BUDGET) : [], settle = async r => { const S = await load(r.day), y = S.polls[r.pid]; let x = y && y.opts && (y.round || 1) === r.round ? y : null;
      if (!x) x = { id: r.pid, gid: r.gid, sp: r.sp, type: r.kind, round: r.round, arc: 1, arcAt: r.closedAt, lockAt: r.lockAt ? new Date(r.lockAt).toISOString() : null, opts: JSON.parse(r.opts || '[]') };
      const ok = await readPoll(x); if (!ok && stop) return; const life = lifeOf(x, Date.now());
      if (life === 'open' || life === 'suspended') { S.polls[r.pid] = x; if (r.day < today) extra.add(r.day); if (!order.includes(r.day)) order.push(r.day); return; }   // open again: archive() below brings it back
      if (life === 'settled') { await settleWrite(db, r.pid, r.round, x, Date.now()); x.setl = 1; } else await dueLater(db, r, Date.now(), ok);
      if (y && !order.includes(r.day)) await save(S); };
    for (const r of owed.slice(0, 4)) if (can(BUDGET)) await settle(r);
    // 4. The other open polls, oldest read first.
    for (const [, x] of all().sort((a, b) => (a[1].readAt || 0) - (b[1].readAt || 0))) { if (!can(BUDGET)) break; const t = Date.now(), life = lifeOf(x, t);
      if (!x.readAt || t - x.readAt < 15 * 60000 || waiting(x) || (life !== 'open' && life !== 'suspended')) continue; await readPoll(x); }
    for (const r of owed.slice(4)) if (can(BUDGET)) await settle(r);
    if (calls && !stop) st.back = null;
    // Closings and results show at once, before the slower pricing below.
    for (const day of order) { const S = D.get(day); await markFinals(env, S, Date.now()); await archive(db, S, Date.now(), st); await save(S); }
    try { await kv.put('polls_lock', '1', { expirationTtl: 90 }); } catch (e) {}
    for (const day of order) { const S = D.get(day); await priceDay(env, S, st, t0); await archive(db, S, Date.now(), st); await snapshots(db, S, st); await save(S);
      { const kinds = {}; for (const x of Object.values(S.polls)) { if (!x.opts) continue; const k = (x.kind || '?') + (x.spreadTxt ? '+spread' : '') + '/' + x.sp; const a = kinds[k] = kinds[k] || [0, 0, 0, 0]; a[0]++; if (x.price) a[1]++; if (x.noMatch) a[2]++; if (x.otd && x.opts.every(o => o.odds == null)) a[3]++; }
        for (const k of Object.keys(st)) if (/^(kinds_|player_)?\d{4}-\d\d-\d\d$/.test(k) && !order.includes(k.slice(-10))) delete st[k];
        st['kinds_' + day] = kinds;
        const pl = Object.values(S.polls).filter(x => x.opts && x.kind === 'player').slice(0, 4);
        st['player_' + day] = pl.map(x => ({ h: x.header, ai: x.raw && x.raw.additionalInfo, opts: x.opts.slice(0, 6).map(o => o.label), n: x.opts.length, otd: x.otd, lock: x.lockAt, sp: x.sp })); }
      const L = Object.values(S.polls), life = {}; for (const x of L) if (x.opts) { const l = lifeOf(x, Date.now()); life[l] = (life[l] || 0) + 1; }
      st[day] = { games: Object.keys(S.games).length, polls: L.length, read: L.filter(x => x.opts).length, priced: L.filter(x => x.price).length, otd: L.filter(x => x.otd).length, life, inGame: (I => ({ seen: I.length, openNow: I.filter(x => lifeOf(x, Date.now()) === 'open').length, lastOpen: Math.max(0, ...I.map(x => x.openAt || 0)) || null }))(L.filter(x => clsOf(S, x, Date.now()) === 'ingame')) };   // in-game polls today, for the health page
      // An older day is done once nothing in it is open and its games can't post more polls.
      if (day < today) { const t = Date.now(); if (!L.some(x => ['open', 'suspended'].includes(lifeOf(x, t))) && !Object.values(S.games).some(g => t < Date.parse(g.at) + 4 * 3600000)) extra.delete(day); else extra.add(day); if (t - Date.parse(day) > 9 * 86400000) extra.delete(day); } }
    st.extraDays = [...extra]; st.err = null;
  } catch (e) { st.err = String(e.message).slice(0, 120); }
  st.at = Date.now(); st.calls = calls;
  try { await kv.put('polls_stat', JSON.stringify(st), { expirationTtl: 7 * 86400 }); await kv.delete('polls_lock'); } catch (e) {}
  return calls ? `polls ${calls}` : null;
}

// Prices for a day's open polls the books carry (same steps and numbers as before 2026-12-22, in a function of its own).
export async function priceDay(env, S, st, t0) {
  const day = S.day, now = Date.now(), open = x => x.opts && !x.done && !x.shut && (!x.lockAt || Date.parse(x.lockAt) > now);
  const bySp = {}; for (const x of Object.values(S.polls)) if (open(x) && PRICED.includes(x.kind)) (bySp[x.sp] = bySp[x.sp] || []).push(x);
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
      x.price = pr ? { P: pr.P, books: pr.books, how: pr.how, at: now, oddsAt: e.pulled || null } : null; }
  }
  // Player polls: the game's props (one pull an hour per game, only markets these polls need).
  const byG = {}; for (const x of Object.values(S.polls)) if (open(x) && x.kind === 'player' && propMarket(x)) (byG[x.gid] = byG[x.gid] || []).push(x);
  for (const [gid, L] of Object.entries(byG)) { if (Date.now() - t0 > 50000) break; const sp = L[0].sp;
    // The game's teams: this poll's own, else another poll of the same game.
    const ref = Object.values(S.polls).find(y => String(y.gid) === String(gid) && y.raw && y.raw.homeTeamKey) || L[0]; if (!ref.raw || !ref.raw.homeTeamKey) continue;
    const evs = await oddsFor(env, sp, st); if (!evs) continue; const g = S.games[gid] || {}, names = id => ((g.nm && g.nm[id]) || []);
    const e = matchEvent(evs, { ...ref.raw, sport: sp }, names); if (!e) { for (const x of L) { x.props = null; x.noLine = true; } continue; }
    for (const x of L) x.noLine = false;
    const props = await propsFor(env, e, [...new Set(L.map(x => propMarket(x).mk))], st); if (!props) continue;
    for (const x of L) { const pm = propMarket(x), ch = propChances(props, pm.mk, pm.k);
      x.props = { at: now, label: pm.label, list: Object.entries(ch).filter(([, p]) => p >= 0.5).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([n, p]) => [n, Math.round(p * 1000) / 1000]), n: Object.keys(ch).length }; } }
}

// The first poll of each game that names both teams (a player poll doesn't).
const refs = S => { const m = {}; for (const y of Object.values(S.polls)) if (y.away && y.home && !m[y.gid]) m[y.gid] = y; return m; };
// One poll as the page shows it.
function buildRow(S, x, now, ref) {
  const even = x.opts.every(o => o.odds == null), P = x.price && !partialOf(x) ? x.price.P : null;   // a part-of-game poll is never priced from full-game lines
  const sides = x.opts.map(o => { const p = P && P[o.id] != null ? P[o.id] : null, mult = o.mult != null ? o.mult : 1;
    return { id: o.id, label: o.label, n: o.n, odds: o.odds, mult: Math.round(mult * 1000) / 1000, p: p == null ? null : Math.round(p * 1000) / 1000, ev: p == null ? null : Math.round((p * mult - (1 - p)) * 1000) / 1000 }; });
  // A side is only shown when every side is priced and they add up to 100% (one side alone isn't a read), and only if it's +EV.
  const complete = sides.length > 1 && sides.every(s => s.p != null) && Math.abs(sides.reduce((a, s) => a + s.p, 0) - 1) < 0.02;
  let best = complete ? sides.slice().sort((a, b) => b.ev - a.ev)[0] : null; const noEdge = !!(best && best.ev < 0); if (noEdge) best = null;
  const tot = x.opts.reduce((a, o) => a + o.n, 0), part = partialOf(x);
  const tref = x.away && x.home ? x : ref[x.gid], teams = tref ? `${tref.away} @ ${tref.home}` : null;
  let what = x.kind === 'totaloverunder' ? `Total ${x.line}` : x.kind === 'gamewinner' ? (x.spreadTxt ? `Spread: ${x.spreadTxt}` : 'Winner') : x.header || x.kind || 'Poll';
  if (part) what = x.header ? x.header : `Part of the game · ${what}`;
  const pm = x.kind === 'player' ? propMarket(x) : null;
  return { id: x.id, sp: x.sp, teams, home: x.home || (tref && tref.home) || null, away: x.away || (tref && tref.away) || null, spread: x.spread != null ? Number(x.spread) : null, line: x.line != null ? Number(x.line) : null, what: pm ? pm.label : what, props: x.props ? x.props.list : null, propsN: x.props ? x.props.n : null, header: x.header, kind: x.kind, mid: !!x.mid, otd: !!x.otd, even, lockAt: x.lockAt, locked: !!(x.lockAt && Date.parse(x.lockAt) < now), done: !!x.done, life: lifeOf(x, now),
    url: x.post && SPCODE[x.sp] ? 'https://www.realapp.com/' + routeId([7, SPCODE[x.sp], 0, Number(x.post)]) : null, total: tot, sides, best, noEdge, partial: part, how: x.price ? x.price.how : null, books: x.price ? x.price.books : 0, noMatch: !!(x.noMatch || x.noLine) };
}
const rowsOf = (S, now) => { const m = refs(S); return Object.values(S.polls).filter(x => x.opts && !(x.kind === 'player' && !propMarket(x))).map(x => buildRow(S, x, now, m)); };
// The side to pick, written the way it's bet: "PHI -7.5", "Over 224.5", "CBJ" (same as the page's own).
const ln = v => (v > 0 ? '+' : '') + v;
function sideTxt(r, s) {
  if (r.kind === 'gamewinner' && r.spread != null && r.spread !== 0 && r.home) return `${s.label} ${ln(s.label === r.home ? r.spread : -r.spread)}`;
  if (r.kind === 'totaloverunder' && r.line != null) return `${s.label} ${r.line}`; return s.label; }

/* What the page shows for a day: 3rd OTD (OTD eligible, no odds on the poll = even money, top 10 by chance) and
   Karma (every open poll, the side with the best EV per 1 staked at the poll's own payout). Closed and paused polls are
   in neither (2026-12-22: closed ones have their own tab; Karma used to keep them as "locked"). */
export async function pollsView(env, day) {
  const S = (await kvj(env, 'polls_v1_' + day)) || { games: {}, polls: {} }, now = Date.now(), rows = rowsOf(S, now);
  const open = rows.filter(r => r.life === 'open');
  const otd = open.filter(r => r.otd && r.even && r.best).sort((a, b) => b.best.p - a.best.p).slice(0, 10);
  // Games the books don't carry at all (Dennis, 2026-12-17): listed on their own, one per game, under the player polls.
  const nl = {}; for (const r of open) if (r.noMatch) { const g = nl[r.teams + '|' + r.sp] = nl[r.teams + '|' + r.sp] || { sp: r.sp, teams: r.teams, lockAt: r.lockAt, url: r.url, id: 'g' + r.id, what: [] }; if (!g.what.includes(r.what)) g.what.push(r.what); }
  const noLines = Object.values(nl).sort((a, b) => Date.parse(a.lockAt) - Date.parse(b.lockAt));
  // Game polls; ones with no line (no sportsbook line, or not a market the books carry) go last (Dennis, 2026-12-17).
  const karma = open.filter(r => r.kind !== 'player').sort((a, b) => (!!a.best === !!b.best ? 0 : a.best ? -1 : 1) || ((b.best ? b.best.ev : -9) - (a.best ? a.best.ev : -9)) || (Date.parse(a.lockAt) - Date.parse(b.lockAt)));
  // Most players first (Dennis, 2026-12-17), then by lock time.
  const players = open.filter(r => r.kind === 'player').sort((a, b) => ((b.props || []).length - (a.props || []).length) || (Date.parse(a.lockAt) - Date.parse(b.lockAt)));
  return { day, at: S.gamesAt || null, otd, karma, players, noLines, counts: { polls: rows.length, open: open.length, priced: open.filter(r => r.best).length } };
}

/* Pregame / In-Game tab (2026-12-22): every poll that can be answered now, from last night's games still going to
   tomorrow's. The sportsbook lines behind the model are for the whole game and pulled every 20 minutes, so a poll on a
   game that has started gets no price here rather than one made for before the game. */
export async function pollsLive(env) {
  const now = Date.now(), st = (await kvj(env, 'polls_stat')) || {}, days = [...new Set([...(st.extraDays || []), etDay(now - 86400000), etDay(now), etDay(now + 86400000)])].sort(), rows = [];
  let read = 0, games = 0;
  for (const d of days) { const S = await kvj(env, 'polls_v1_' + d); if (!S) continue; games += Object.values(S.games).filter(g => playing(g, now)).length; if (S.gamesAt) read = Math.max(read, S.gamesAt); const m = refs(S);
    for (const x of Object.values(S.polls)) { if (!x.opts) continue; const r = buildRow(S, x, now, m); if (r.life !== 'open' && r.life !== 'suspended') continue;
      const cls = clsOf(S, x, now), g = S.games[x.gid] || {}, start = msOf(g.at), on = !!(start && now >= start), live = cls === 'ingame' && (on || !start), player = r.kind === 'player';
      const none = live ? 'live' : whyNone(r);
      rows.push({ id: r.id, sp: r.sp, teams: r.teams, home: r.home, kind: r.kind, spread: r.spread, line: r.line, what: r.what, header: r.header, url: r.url, lockAt: r.lockAt, life: r.life, cls, game: { k: g.fin ? 'final' : !start ? 'unknown' : on ? 'started' : 'before', at: start }, readAt: x.readAt || null,
        sides: r.sides.slice(0, 12).map(s => live ? { ...s, p: null, ev: null } : s), nSides: r.sides.length, best: live || player || r.life !== 'open' ? null : r.best, none, props: live || !player ? null : (r.props || []).slice(0, 10), nProps: live || !r.props ? 0 : r.props.length, how: live ? null : r.how, books: live ? 0 : r.books }); } }
  rows.sort((a, b) => (Date.parse(a.lockAt || '9999') - Date.parse(b.lockAt || '9999')) || a.id - b.id);
  return { at: read || null, live: rows, counts: { open: rows.length, pregame: rows.filter(r => r.cls === 'pregame').length, ingame: rows.filter(r => r.cls === 'ingame').length, playing: games } };
}

/* One answer for everybody (2026-12-22): worked out once per process and shared for 4 seconds, or until the next lock
   time if that's sooner. `v` names the content (pick counts and read times left out); a page that already has it gets a
   few bytes back. */
const MEMO = new Map(), TTL = 4000;
async function shared(key, ttl, make) {
  const now = Date.now(), c = MEMO.get(key); if (c && (c.p || c.until > now)) return c.p || c.val;
  if (MEMO.size > 300) for (const [k, e] of MEMO) if (!e.p && e.until <= now) MEMO.delete(k); if (MEMO.size > 300) MEMO.clear();
  const e = { until: 0, p: null, val: null }; e.p = (async () => { try { const d = await make(), j = JSON.stringify(d), t = Date.now(); let lock = Infinity;
      for (const r of [...(d.karma || []), ...(d.players || []), ...(d.live || [])]) { const l = Date.parse(r.lockAt); if (l > t && l < lock) lock = l; }
      e.val = { d, j, v: hash(JSON.stringify(d, (k, v) => k === 'n' || k === 'total' || k === 'at' && typeof v === 'number' && d.at === v || k === 'readAt' ? undefined : v)) }; e.until = Math.min(t + ttl, lock); return e.val; }
    catch (x) { MEMO.delete(key); throw x; } finally { e.p = null; } })();
  MEMO.set(key, e); return e.p;
}
const dayOf = q => etDay(Date.now() + (q === 'tomorrow' ? 86400000 : 0));
const viewOf = (env, tab, q) => tab === 'live' ? shared('live', TTL, () => pollsLive(env)) : shared('day|' + dayOf(q), TTL, () => pollsView(env, dayOf(q)));
const closedOf = (env, sp) => { const a = closedArgs(sp); return shared('closed|' + JSON.stringify(a), 5000, async () => {
  const [page, hits, since] = [await closedPage(env.RATEBOARD_DB, a), (await shared('hits', 60000, async () => ({ hits: await closedHits(env.RATEBOARD_DB) }))).d.hits, Number(await env.RATEBOARD_KV.get('polls_since_v1')) || null];
  return { ...page, hits, since }; }); };
// op=polls (3rd OTD and Karma; view=live for Pregame / In-Game) and op=pollsclosed, in swaps.js.
export async function pollsAnswer(env, sp, closed) {
  const r = closed ? await closedOf(env, sp) : await viewOf(env, sp.get('view') === 'live' ? 'live' : 'day', sp.get('day')), now = Date.now();
  const body = sp.get('v') && sp.get('v') === r.v ? `{"same":true,"v":"${r.v}","now":${now}}` : `{"v":"${r.v}","now":${now},${r.j.slice(1)}`;
  return new Response(body, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
/* The page itself, with today's real polls already in it (server/app.mjs). The same for every visitor. */
export async function pollsPage(env, html, tab) {
  try { const t = ['karma', 'live', 'closed'].includes(tab) ? tab : 'otd', r = t === 'closed' ? await closedOf(env, new URLSearchParams()) : await viewOf(env, t, 'today');
    return renderPolls(html, t, r.d, Date.now()); } catch (e) { return html; }
}
