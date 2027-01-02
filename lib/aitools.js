import '../otdcalc.js';
import { PLAYED_SQL } from './played.js';
/* Lookups the AI helper can make mid-answer (Dennis, 2026-12-18: "Add everything to the bot, including
   OTD info, prediction info, pack data, board info" + Bulk market). Every one reads what the site has
   already saved - its database and caches - so a question never adds a call to Real. Each answer is
   trimmed small, because what a tool returns is read again on the next step and costs tokens.
   Nothing here is anyone's account: no passes, portfolios, swaps or ratings. */

const SPORTS = ['nba', 'ncaam', 'nfl', 'ncaaf', 'nhl', 'mlb', 'wnba', 'golf', 'soccer', 'ufc'];
export const SP_NAME = { nba: 'NBA', ncaam: 'CBB', nfl: 'NFL', ncaaf: 'CFB', nhl: 'NHL', mlb: 'MLB', wnba: 'WNBA', golf: 'Golf', soccer: 'FC', ufc: 'UFC' };
// The OTD breakdown page's ladders and caps (otd-breakdown.html - keep in step): [name, multiplier, rating, tier].
export const LEVELS = [['Common', 2, 10, 1], ['Uncommon', 3, 30, 2], ['Rare', 4, 80, 3], ['Epic', 10, 180, 4], ['Legendary 1', 25, 380, 5], ['Legendary 2', 28, 520, 5], ['Legendary 3', 32, 720, 5], ['Legendary 4', 35, 1000, 5], ['Legendary 5', 40, 1180, 5],
  ['Mystic 1', 75, 1380, 6], ['Mystic 2', 79, 1560, 6], ['Mystic 3', 83, 1760, 6], ['Mystic 4', 87, 1980, 6], ['Mystic 5', 91, 2220, 6], ['Mystic 6', 95, 2480, 6], ['Mystic 7', 98, 2760, 6], ['Mystic 8', 101, 3000, 6], ['Mystic 9', 103, 3180, 6], ['Mystic 10', 105, 3250, 6],
  ['Iconic 1', 150, 3380, 7], ['Iconic 2', 153, 3820, 7], ['Iconic 3', 156, 4320, 7], ['Iconic 4', 159, 4920, 7], ['Iconic 5', 163, 5620, 7], ['Iconic 6', 167, 6420, 7], ['Iconic 7', 171, 7320, 7], ['Iconic 8', 175, 8320, 7], ['Iconic 9', 180, 9420, 7], ['Iconic 10', 185, 10620, 7],
  ['Iconic 11', 190, 12000, 7], ['Iconic 12', 196, 13600, 7], ['Iconic 13', 202, 15400, 7], ['Iconic 14', 208, 17500, 7], ['Iconic 15', 214, 19900, 7], ['Iconic 16', 220, 22700, 7], ['Iconic 17', 226, 26000, 7], ['Iconic 18', 233, 29000, 7], ['Iconic 19', 240, 34500, 7], ['Iconic 20', 250, 40000, 7]];
export const TEAM_LEVELS = [['Common', 1.2, 30, 1], ['Uncommon', 1.4, 90, 2], ['Rare', 1.6, 240, 3], ['Epic', 2, 540, 4], ['Legendary', 2.5, 1140, 5], ['Mystic', 4, 4140, 6], ['Iconic', 6, 10140, 7]];
export const OTD_CAP = { 'General': 0, 'Common': 1000, 'Uncommon': 1500, 'Rare': 2000, 'Epic': 5000, 'Legendary 1': 12500, 'Legendary 2': 14000, 'Legendary 3': 16000, 'Legendary 4': 17500, 'Legendary 5': 20000,
  'Mystic 1': 37500, 'Mystic 2': 39500, 'Mystic 3': 41500, 'Mystic 4': 43500, 'Mystic 5': 45500, 'Mystic 6': 47500, 'Mystic 7': 49000, 'Mystic 8': 50500, 'Mystic 9': 51500, 'Mystic 10': 52500 };
export const TEAM_CAP = { 0: 0, 1: 1500, 2: 2500, 3: 4000, 4: 6000, 5: 12000, 6: 24000, 7: 128000 };
export const OTD_LIVE = new Set(['nba:2027', 'ncaam:2027', 'nfl:2026', 'ncaaf:2026', 'nhl:2026']);
export const OTD_SEAS = { mlb: [2026, 2025, 2024, 2023, 2022], nfl: [2026, 2025, 2024, 2023, 2022], ncaaf: [2026, 2025, 2024, 2023, 2022], nba: [2027, 2026, 2025, 2024, 2023], ncaam: [2027, 2026, 2025, 2024, 2023], nhl: [2026, 2025, 2024, 2023, 2022], wnba: [2026, 2025, 2024, 2023], soccer: [2026, 2025, 2024],
  golf: [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015, 2014] };   // golf (2026-12-22): left out, so "3 iconic 2016 golfers" was answered with every other sport
const CUR_SEASON = { nba: 2027, ncaam: 2027, nfl: 2026, ncaaf: 2026, nhl: 2026, mlb: 2026, wnba: 2026, soccer: 2026, golf: 2026, ufc: 2026 };
// One day's OTD claims, as the page counts them: two per sport, then (with 3 claims) the best one left over.
/* Pack prices (Dennis, 2026-12-21): the same player's packs double through the day - 1st 200, 2nd 400, 3rd 800, 4th 1,600,
   5th 3,200 (all five 6,200) - and start over the next day. Each player counts on his own: one pack of five players is 200
   each. packs.html's bpDayCost / bpCost - keep in step. Swaps stay flat (each partner opens his own first pack). */
export const PACK_TIERS = [200, 400, 800, 1600, 3200];
export const packDayCost = n => PACK_TIERS.slice(0, Math.max(0, Math.min(5, n))).reduce((a, v) => a + v, 0);
export const packCost = (packs, ppd = 1) => packs == null ? null : Math.floor(packs / ppd) * packDayCost(ppd) + packDayCost(packs % ppd);
/* To Legendary 1 from the rating a pass has (0 = a new pass): packs at his average, their cost, and the rest-of-season rax at 25x minus
   that cost. One place for Best to pack, My passes and the pass comparison, so the three always agree (2026-12-31). */
export const LEG_RATING = 380;
export const legPlan = (perGame, gamesLeft, avgCard, from = 0, ppd = 1) => { const leg = (Number(perGame) || 0) * 25 * (Number(gamesLeft) || 0);
  const packs = avgCard ? Math.ceil(Math.max(0, LEG_RATING - from) / (avgCard * 3)) : null, cost = packCost(packs, ppd);
  return { leg, packs, cost, profit: cost != null ? Math.round(leg - cost) : null }; };
const ppdOf = v => Math.max(1, Math.min(5, Math.round(Number(v) || 1)));
const PPD_NOTE = "Pack prices double for the SAME player on the same day: 200, 400, 800, 1,600, 3,200 (5 in one day = 6,200) and reset the next day; different players are 200 each.";
const ppdProp = { type: 'integer', minimum: 1, maximum: 5, description: 'Packs of the SAME player opened a day (default 1 - only change it when the member says so). More a day costs more: 200, 400, 800, 1,600, 3,200' };
const otdDay = (list, claims) => globalThis.OTDCalc.scoreDay(list, claims);   // the site's one OTD calculator (otdcalc.js)
// Which of a day's claims win, by the same rules (indexes into the list).
function otdWins(list, claims) { const by = new Map(), won = new Set(), spare = []; list.forEach((r, k) => { if (!by.has(r.sport)) by.set(r.sport, []); by.get(r.sport).push(k); });
  for (const a of by.values()) { a.sort((x, y) => list[y].rax - list[x].rax); a.forEach((k, n) => { if (n < 2) won.add(k); else spare.push(k); }); }
  if (claims >= 3 && spare.length) won.add(spare.reduce((b, k) => list[k].rax > list[b].rax ? k : b)); return won; }
/* A member's OTD calendar now: each pass at its own multiplier, nothing once a past season's all-time cap is reached. */
function otdCalendar(g) {
  const passes = (g.passes || []).filter(p => p.sport !== 'ufc'), G = g.games || {}, byDay = new Map(), have = new Set();
  for (const p of passes) {
    const key = p.key || `${p.sport}:${p.season}:${p.id}`; have.add(key);
    const team = p.kind === 'team', L = team ? TEAM_LEVELS : LEVELS; let k = -1; L.forEach((l, n) => { if (Number(p.rating) >= l[2]) k = n; });
    const live = OTD_LIVE.has(`${p.sport}:${p.season}`), cap = live ? Infinity : team ? (TEAM_CAP[k < 0 ? 0 : L[k][3]] ?? 0) : k >= 0 && L[k][3] === 7 ? Infinity : (OTD_CAP[k < 0 ? 'General' : L[k][0]] ?? 0);
    if (cap - (Number(p.earned) || 0) <= 0) continue;
    const mult = Number(p.mult) || (k >= 0 ? L[k][1] : 1);
    for (const [d, r] of (G[key] || [])) { if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push({ sport: p.sport, rax: r * mult, key }); }
  }
  return { passes, byDay, have };
}
/* A named player's games for OTD: name (accents and Jr. optional) + season + level -> { h, lv, games } or { player, error }. */
async function otdFind(ctx, x, seasonOf) {
  const norm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f'\u2018\u2019.]/g, '').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    const lvN = String(x.level || 'Legendary 1').trim().toLowerCase(), lv = LEVELS.find(l => l[0].toLowerCase() === lvN) || LEVELS.find(l => l[0].toLowerCase().startsWith(lvN));
    if (!lv) return { player: x.name, error: `No level called "${x.level}".` };
    const look = async q => ((await ctx.swaps('search', { q })).rows || []).filter(r => (!SPORTS.includes(x.sport) || r.sport === x.sport) && OTD_SEAS[r.sport]);
    let hits = await look(String(x.name).trim().slice(0, 40)); const full = norm(x.name);
    if (!hits.some(r => norm(r.player) === full)) { const last = String(x.name).trim().split(/\s+/).filter(w => !/^(jr|sr|ii|iii|iv)\.?$/i.test(w)).pop() || ''; hits = hits.concat((await look(last)).filter(r => full.split(' ').every(w => norm(r.player).includes(w)))); }
    const exact = hits.filter(r => norm(r.player) === full); if (exact.length) hits = exact;
    let tookAs; if (!hits.length) { const j = await ctx.swaps('search', { q: String(x.name).trim().slice(0, 40), fuzzy: '1', ...(SPORTS.includes(x.sport) ? { sport: x.sport } : {}) }); hits = (j.rows || []).filter(r => OTD_SEAS[r.sport]); if (hits.length) tookAs = j.assumed; }
    if (!hits.length) return { player: x.name, error: 'No player by that name found - check the spelling or give the last name.' };
    const want = x.season != null && String(x.season).trim() !== '', bySe = want ? hits.filter(r => seasonOf(r.sport, x.season) === Number(r.season)) : hits;
    if (!bySe.length) return { player: hits[0].player, error: 'No games saved for him in that season.', seasonsWithGames: [...new Set(hits.map(r => `${SP_NAME[r.sport]} ${seasonName(r.sport, r.season) || r.season}`))].slice(0, 12) };
    const h = want ? bySe[0] : bySe.slice().sort((a, b) => (CUR_SEASON[b.sport] === b.season) - (CUR_SEASON[a.sport] === a.season) || b.season - a.season || b.rax - a.rax)[0];
    const j = await ctx.swaps('otdpool', { sport: h.sport, season: h.season, ids: String(h.playerId) }), games = (j.games || {})[h.playerId] || [];
    if (j.error || !games.length) return { player: h.player, error: j.error || 'No games saved for him in that season yet.' };
    return { h, lv, games, tookAs };
}
/* A set of players on their own, day by day: what they'd earn with no overlaps, and what each claim limit costs them.
   L: [{ key, h: { sport, season, player }, lv, games: [[MM-DD, rax]] }] */
function groupScore(L) {
  const byDay = new Map(); for (const f of L) for (const [d, v] of f.games) { if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push({ sport: f.h.sport, rax: v * f.lv[1], key: f.key, name: f.h.player }); }
  const allRax = [...byDay.values()].flat().reduce((t, v) => t + v.rax, 0);
  const at = claims => { let claimed = 0, days = 0; const lost = new Map(), worst = [];
    for (const [d, l] of byDay) { const w = otdWins(l, claims), x = l.filter((v, k) => !w.has(k)); claimed += l.filter((v, k) => w.has(k)).reduce((t, v) => t + v.rax, 0);
      if (x.length) { days++; const n = x.reduce((t, v) => t + v.rax, 0); worst.push([d, n, x]); for (const v of x) { const o = lost.get(v.key) || { days: 0, rax: 0 }; o.days++; o.rax += v.rax; lost.set(v.key, o); } } }
    worst.sort((p, q) => q[1] - p[1]);
    return { lostToOverlapsAYear: Math.round(allRax - claimed), lostPct: allRax ? Math.round((allRax - claimed) / allRax * 1000) / 10 : 0, claimedAYear: Math.round(claimed), datesLosingAClaim: days,
      lostByPlayer: L.map(f => ({ player: f.h.player, season: seasonName(f.h.sport, f.h.season) || f.h.season, lostDays: (lost.get(f.key) || {}).days || 0, lostRax: Math.round((lost.get(f.key) || {}).rax || 0) })),
      worstDates: worst.slice(0, 5).map(([d, n, x]) => ({ date: d, lostRax: Math.round(n), whoLoses: x.map(v => v.name).join(', ') })) }; };
  return { byDay, allRax, at };
}
/* The n players that claim the most together (2026-12-22). A set can never claim more than its players' years added up, so
   walking down from the biggest earners a branch stops once that sum can't beat the best found: every set that could win
   is tried. Past the step limit it stops and says so. P: [{ solo, sport, games }], biggest solo first. */
export function bestSet(P, n, claims, maxSteps = 20000) {
  const day = new Map(); for (const p of P) { p.d = []; for (const [d, v] of p.games) { if (!day.has(d)) day.set(d, day.size); p.d.push([day.get(d), v]); } }
  const total = S => { const by = new Map(); for (const p of S) for (const [d, v] of p.d) { if (!by.has(d)) by.set(d, []); by.get(d).push({ sport: p.sport, rax: v }); } let t = 0; for (const l of by.values()) t += l.length < 3 && claims >= l.length ? l.reduce((a, x) => a + x.rax, 0) : otdDay(l, claims).earned; return t; };
  n = Math.min(n, P.length); let best = null, bt = -1, steps = 0;
  const start = []; while (start.length < n) { let b = null, g = -1; for (const p of P) { if (g >= 0 && p.solo + (start.length ? total(start) : 0) <= g) break; if (start.includes(p)) continue; const t = total([...start, p]); if (t > g) { g = t; b = p; } } start.push(b); }
  best = start.slice(); bt = total(best);
  for (let again = true; again;) { again = false; for (let i = 0; i < n; i++) for (const p of P.slice(0, 60)) { if (best.includes(p)) continue; const T = best.slice(); T[i] = p; const t = total(T); if (t > bt + 1e-6) { best = T; bt = t; again = true; } } }
  const pre = [0]; for (const p of P) pre.push(pre[pre.length - 1] + p.solo);
  const go = (from, S, sum) => { if (steps > maxSteps) return; const need = n - S.length; if (!need) { steps++; const t = total(S); if (t > bt + 1e-6) { bt = t; best = S.slice(); } return; }
    for (let k = from; k + need <= P.length; k++) { if (sum + pre[k + need] - pre[k] <= bt + 1e-6) break; S.push(P[k]); go(k + 1, S, sum + P[k].solo); S.pop(); if (steps > maxSteps) return; } };
  go(0, [], 0);
  return { set: best.sort((a, b) => b.solo - a.solo), total: bt, proven: steps <= maxSteps };
}
const BOARD_SP = { ncaaf: 'CFB', soccer: 'FC', nfl: 'NFL', ufc: 'UFC', nhl: 'NHL', nba: 'NBA', ncaam: 'CBB', mlb: 'MLB', wnba: 'WNBA', golf: 'GOLF' };
// The Board's season label for a season number ("2026-27", "2016"), and "" for UFC.
const boardSeason = (sp, se) => sp === 'ufc' ? '' : ['nba', 'ncaam'].includes(sp) ? `${se - 1}-${String(se).slice(2)}` : ['nhl', 'soccer'].includes(sp) ? `${se}-${String(se + 1).slice(2)}` : String(se);
/* Who has a buy offer up for each player of a season (same count as the 2016 golf page's Buyers): name -> { buyers, top }.
   Names are typed by members, so one that matches nobody goes to the closest player. */
async function buyersOf(db, sp, se, names, me) {
  const { closeName } = await import('../functions/api/swaps.js'), nn = v => String(v || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const lbl = boardSeason(sp, se), cur = CUR_SEASON[sp] === se ? 1 : 0;
  const rows = ((await db.prepare(`SELECT o.user, o.player, o.rate FROM offers o LEFT JOIN users u ON u.key = o.user WHERE o.sport=? AND (o.season=? OR (?=1 AND (o.season IS NULL OR o.season=''))) AND COALESCE(u.banned, 0)=0`).bind(BOARD_SP[sp], lbl, cur).all()).results) || [];
  const known = new Map(names.map(n => [nn(n), n])), list = names.map(n => ({ sport: sp, player: n, rax: 0 })), by = new Map(), unmatched = [];
  for (const r of rows) { if (me && String(r.user).toLowerCase() === me) continue; let n = known.get(nn(r.player)); if (!n) { const c = closeName(r.player, list); n = c && !c.others.length ? c.player : null; } if (!n) { unmatched.push(r.player); continue; }
    const o = by.get(n) || by.set(n, { u: new Set(), top: 0 }).get(n); o.u.add(r.user); o.top = Math.max(o.top, Number(r.rate) || 0); }
  return { of: n => { const o = by.get(n); return { buyers: o ? o.u.size : 0, topRate: o ? o.top : null }; }, offers: rows.length, unmatched };
}
const sportProp = { type: 'string', enum: SPORTS };   // ncaam = CBB, ncaaf = CFB, soccer = FC (said once in the rules)
const idProps = { name: { type: 'string', description: 'Player name - you can give this instead of season and playerId' }, sport: sportProp, season: { type: 'string', description: 'Season year as find_player gives it Season as the member says it - "2026-2027", "26-27", "current" - or the season number find_player gives; a year alone only for one-year sports (MLB, WNBA, Golf, UFC, FC). Converted for you.' }, playerId: { type: 'integer' } };

export const AI_TOOLS = [
  { name: 'find_player', description: "Look up a player (or UFC fighter) by name, initials (JSN, CMC, SGA) or nickname: sport, season, playerId, team, season rax, games, owners. Other tools take a name directly - use this only to see options. For a nickname that is not initials, pass your best guess of the real name.",
    input_schema: { type: 'object', properties: { name: { type: 'string' }, sport: sportProp }, required: ['name'] } },
  { name: 'bulk_market', description: "A player's Bulk market now: live listings and cheapest per rarity (rax per rating point), and 30 days of sales. Use for 'how many X are up', prices, worth, whether a listing is a good deal.",
    input_schema: { type: 'object', properties: idProps, required: [] } },
  { name: 'price_history', description: "A player's Bulk sales. With days (e.g. 7 for 'the last week'): every sale in that window counted - how many, average, median, lowest and highest price, overall and by rarity (use this for any average or median sale price over a period). Always: rax per rating point by week for 90 days, and the 10 latest sales. Say which season the numbers are for.",
    input_schema: { type: 'object', properties: idProps, required: [] } },
  { name: 'top_sales', description: "The highest Bulk sales across every player (or one sport, season or rarity): price, rating, rax per rating, date and a link to the auction on Real. Single sales, often someone overpaying - not what a pass usually sells for. ONLY for 'most a pass has sold for', 'biggest sales', 'priciest Legendary this week'. Not for 'top/best resells', 'what resells well' or 'what to sell': those are bulk_grind.",
    input_schema: { type: 'object', properties: { days: { type: 'integer', description: 'Count every sale in the last N days (1-90), e.g. 7 for the last week.' }, rarity: { type: 'string', description: 'Only this rarity, e.g. Rare' }, sport: sportProp, season: { type: 'string', description: 'Season as the member says it - "2026-2027", "26-27", "current" - or the season number find_player gives; a year alone only for one-year sports (MLB, WNBA, Golf, UFC, FC). Converted for you.' }, rarity: { type: 'string', description: 'e.g. Legendary, Iconic' }, days: { type: 'integer', description: 'Only the last N days; leave out for every recorded sale' }, sortBy: { type: 'string', enum: ['price', 'perRating'] }, top: { type: 'integer', description: 'default 10, max 15' } } } },
  { name: 'market_listings', description: "A player's cards listed on Real's card marketplace (not Bulk) right now: cheapest buy-now by rarity and how many are listed. For Bulk listings use bulk_market.",
    input_schema: { type: 'object', properties: idProps, required: [] } },
  { name: 'pack_odds', description: "A player's pack pool for a season: plays, count of each rarity, average and best rating.",
    input_schema: { type: 'object', properties: idProps, required: [] } },
  { name: 'projections', description: "Rest-of-season rax projections (CFB, NFL, NBA, CBB, NHL and FC only - nothing for golf, MLB, WNBA or UFC, so never call it for those): one player's projected total, rax so far, games played/left, per-game rate - or, with no name, the top N players of the sport (top up to 300). Each player also gets the extra rax a Rare, Epic or Legendary booster adds per game and over his games left (his per-game rate times the multiplier: Rare 10x, Epic 15x, Legendary 25x), so do not work those out yourself.",
    input_schema: { type: 'object', properties: { sport: { type: 'string', enum: ['ncaaf', 'nfl', 'nba', 'ncaam', 'nhl', 'soccer'] }, name: { type: 'string' }, top: { type: 'integer', description: 'How many players to list when no name is given (default 15, max 300). For a top-30 or top-300 question use that number in one call.' } }, required: ['sport'] } },
  { name: 'keep_ranking', description: "Ranks a sport's players for KEEPING, UPGRADING and PACKING passes (not selling): rest-of-season rax from projections at Rare, Epic and Legendary boosters (rate per game times the multiplier), booster rax per game, the packs to build a Legendary pass and their cost (200 rax a pack at 1 a day), profit with a Legendary booster (ranked by it), and the Real player link. Use for any which-passes-to-pack, keep or upgrade, or booster-value question. Uses no Bulk sale data. Up to 300 players.",
    input_schema: { type: 'object', properties: { sport: { type: 'string', enum: ['ncaaf', 'nfl', 'nba', 'ncaam', 'nhl'] }, top: { type: 'integer', description: 'How many players to list (default 30, max 300).' }, packsPerDay: ppdProp }, required: ['sport'] } },
  { name: 'otd', description: "OTD data: rax earned on each date (MM-DD). Without season: the top earners on that date across EVERY season of the sport, each tagged with its season name (use this for any 'best OTD on <date>' question). With season: that season only. With playerId: his total, best dates and the date asked. Default date is today.",
    input_schema: { type: 'object', properties: { sport: sportProp, season: { type: 'string', description: 'Only when the member names a season Season as the member says it - "2026-2027", "26-27", "current" - or the season number find_player gives; a year alone only for one-year sports (MLB, WNBA, Golf, UFC, FC). Converted for you.' }, playerId: { type: 'integer' }, date: { type: 'string', description: 'MM-DD, defaults to today' } }, required: ['sport'] } },
  { name: 'top_boosts', description: "The Boosts/Buys page's top players for a day: the highest projected rax for today's (or a coming day's) games, by sport.",
    input_schema: { type: 'object', properties: { sport: sportProp, day: { type: 'string', description: 'YYYY-MM-DD (ET), today if left out' } } } },
  { name: 'predictions', description: "Today's games on the Predictions page with the site's expected-value read on each pick.",
    input_schema: { type: 'object', properties: { sport: sportProp } } },
  { name: 'polls', description: "Today's or tomorrow's polls on the Polls page (3rd OTD and karma picks).",
    input_schema: { type: 'object', properties: { day: { type: 'string', enum: ['today', 'tomorrow'] } } } },
  { name: 'board_offers', description: "Standing buy offers on the Board (rax per rating point) for a player or sport, every sport, 2016 golf included (give season for an older one). For which players have no buyers, use otd_best_set.",
    input_schema: { type: 'object', properties: { sport: sportProp, player: { type: 'string' }, season: { type: 'string', description: 'Only offers for this season' } } } },
  { name: 'level_cost', description: "Exact cost to build a player's pass from a rating (or rarity) to a target rarity: rating needed, packs at his average, rax by packs or swaps (~241 a swap), the days and total rax at 1, 2, 3, 4 and 5 packs a day (more a day costs more), and the Bulk price of buying it finished. Use for any how much / how many packs / swap vs buy question.",
    input_schema: { type: 'object', properties: { ...idProps, packsPerDay: ppdProp, fromRating: { type: 'number', description: 'Current pass rating, 0 if starting from nothing' }, from: { type: 'string', description: 'Or the rarity they are at now (Rare, Epic, Legendary 2...) if they did not give a rating' }, target: { type: 'string', description: 'Common, Uncommon, Rare, Epic, Legendary, Legendary 5, Mystic, Mystic 10, Iconic, Iconic 10, Iconic 20 - or a rating number' } }, required: ['target'] } },
  { name: 'my_passes', description: "The asker's own passes from their last scan: rating, level, progress, rax each pass has earned (Real's own total for that pass), and the scan's age (if stale, say so and to tap Scan my account). sortBy earned for 'which of my passes have earned the most'.",
    input_schema: { type: 'object', properties: { sport: sportProp, season: { type: 'string', description: 'Season as the member says it - "2026-2027", "26-27", "current" - or the season number find_player gives; a year alone only for one-year sports (MLB, WNBA, Golf, UFC, FC). Converted for you.' }, player: { type: 'string' }, sortBy: { type: 'string', enum: ['rating', 'earned'], description: 'rating (default) or earned' }, top: { type: 'integer', description: 'How many to list (default 25, max 60)' } } } },
  { name: 'read_site_page', description: "Open a Rax Academy page's full text by its path from the page index (/swaps, /hour, /guide...). Several in one step is fine.",
    input_schema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } },
  { name: 'player_report', description: "Everything about one player in one step: Bulk market, price trend, pack odds and projection. Use for 'tell me about X', 'is X worth buying/grinding'.",
    input_schema: { type: 'object', properties: { name: { type: 'string' }, sport: sportProp, season: { type: 'string', description: 'Season as the member says it - "2026-2027", "26-27", "current" - or the season number find_player gives; a year alone only for one-year sports (MLB, WNBA, Golf, UFC, FC). Converted for you.' } }, required: ['name'] } },
  { name: 'season_by_month', description: 'How rax earnings change through past seasons: regular season vs postseason (March Madness, playoffs, bowls - each player compared with his own regular season), and month by month. Use for "do players make more in March Madness / the playoffs", "which month pays most", or one player.',
    input_schema: { type: 'object', properties: { sport: sportProp, season: { type: 'string', description: 'One season; leave out for the last few finished seasons together Season as the member says it - "2026-2027", "26-27", "current" - or the season number find_player gives; a year alone only for one-year sports (MLB, WNBA, Golf, UFC, FC). Converted for you.' }, name: { type: 'string', description: 'Optional: one player' }, minRegularRax: { type: 'integer', description: 'Only players who made at least this much rax in that regular season (e.g. 200)' }, minPostGames: { type: 'integer', description: 'Same-player comparison: players with at least this many postseason games (default 2; 1 allowed)' } }, required: ['sport'] } },
  { name: 'season_split', description: "Splits a season's rax at an event or a date: the %, the average rax each player made outright, and rax per game that a sport's top N earners - or one player - made before it, at it, from it onward and after it, for each season and all together. Use for 'how much do golfers make before the Masters vs after', 'what share comes after the All-Star break / Christmas / the playoffs start', 'how much of a golfer's rax is from majors'. Golf takes any tournament by name.",
    input_schema: { type: 'object', properties: { sport: sportProp, event: { type: 'string', description: "Golf: a tournament's name (Masters, U.S. Open, THE PLAYERS) or 'majors' for the share each of the four majors pays. Any sport: 'postseason' for the day the playoffs start" }, date: { type: 'string', description: 'MM-DD, instead of an event (e.g. 12-25)' }, top: { type: 'integer', description: "How many of the season's top earners to count (default 100, max 300)" }, season: { type: 'string', description: 'One season as the member says it; leave out for the last few finished seasons together' }, since: { type: 'string', description: 'Every season from this one on, for "since 2014" (golf goes back to 2014, most sports to about 2022)' }, exclude: { type: 'array', items: { type: 'string' }, description: 'Seasons to leave out, with since' }, name: { type: 'string', description: 'Optional: one player' } }, required: ['sport'] } },
  { name: 'otd_best_adds', description: "Best players to add or level up for OTD for the asker (a ranking - for a player they NAME use otd_add_player), given their scanned passes, claim limits (2 a sport a day, +1 spare with 3 claims) and overlaps. Players they hold BELOW the asked level are in it too (youHaveHim), counted as the gain over their current pass. Use for 'what should my next Iconic be' (level Iconic 1). With count (about 8) it builds a 'best OTD loadout'. Give a team abbreviation (SEA) for one team. Never ask for their passes.",
    input_schema: { type: 'object', properties: { sport: { type: 'string', enum: Object.keys(OTD_SEAS), description: 'Leave out to rank every sport with packs together (one call). FC only comes back when you pass soccer - only when they ask about FC' }, season: { type: 'string', description: 'Leave out for every season Season as the member says it - "2026-2027", "26-27", "current" - or the season number find_player gives; a year alone only for one-year sports (MLB, WNBA, Golf, UFC, FC). Converted for you.' }, team: { type: 'string', description: 'Team abbreviation, e.g. SEA' }, count: { type: 'integer', description: 'Loadout size (about 8 for best loadout); default 1 = ranked single adds' }, top: { type: 'integer', description: 'How many ranked single adds to list (default 12, max 100)' }, level: { type: 'string', description: 'Level the new pass would be at, e.g. Legendary 1 (default), Epic, Mystic 1, Iconic 1' }, claims: { type: 'integer', enum: [2, 3], description: '3 if they have the spare claim (default 3)' }, newOnly: { type: 'boolean', description: 'true only when they say players they do NOT have at all' }, packsOnly: { type: 'boolean', description: 'true when they want players to PACK / open / grind / build with packs - leaves out FC and UFC, which have no player packs' } } } },
  { name: 'otd_add_player', description: "What ONE named player (or up to 8) would add to the ASKER'S OWN OTD (their scanned account - for a set of players on their own use otd_group) a year at a level: any player of any season, whether they own him or not. Counts their scanned passes, claim limits, overlaps, his claims that would lose and the claims he pushes off their other passes; if they already own him it is the gain over their current pass. Use for 'how much would my OTD increase with an Iconic X', 'X or Y for OTD', 'what if I upgraded X to Mystic'.",
    input_schema: { type: 'object', properties: { players: { type: 'array', maxItems: 8, items: { type: 'object', properties: { name: { type: 'string' }, sport: sportProp, season: { type: 'string', description: 'Season as the member says it - "2026", "2026-2027", "current"; leave out for his latest' }, level: { type: 'string', description: 'Level his pass would be at, e.g. Epic, Legendary 1 (default), Mystic 1, Iconic, Iconic 5' } }, required: ['name'] } }, claims: { type: 'integer', enum: [2, 3], description: '3 if they have the spare claim (default 3)' } }, required: ['players'] } },
  { name: 'otd_group', description: "OTD overlaps of a set of named players ON THEIR OWN - nobody's account or scanned passes involved. What the set earns a year, and how much is lost to overlaps, at BOTH 2 claims a day and 3 (all in one call), with each player's lost claims and the worst dates. Use for 'how much would you lose to overlaps if you had A, B, C and D', 'do X and Y overlap', 'just those players / standalone / not my account', or comparing two sets (one call each).",
    input_schema: { type: 'object', properties: { players: { type: 'array', maxItems: 15, items: { type: 'object', properties: { name: { type: 'string' }, sport: sportProp, season: { type: 'string', description: 'Season as the member says it - "2025", "2025-2026", "current"; leave out for the latest' }, level: { type: 'string', description: 'Only if this one differs from the shared level' } }, required: ['name'] } }, level: { type: 'string', description: 'Level of all of them, e.g. Iconic, Mystic 1, Legendary 1 (default)' } }, required: ['players'] } },
  { name: 'otd_best_set', description: "PICKS the best few players to own together for OTD, on their own (not counting the asker's passes): the set of N that claims the most rax a year after overlaps, from one sport and season (or every season), with the filter 'no other buyers on the Board' when asked. Gives each one's OTD a year, his buyers, packs and rax to build him, what the set loses to each other at 2 claims a day AND at 3, and the next best. One call answers 'best 3 iconic 2016 golfers nobody else is buying and what they lose to each other'.",
    input_schema: { type: 'object', properties: { sport: { type: 'string', enum: Object.keys(OTD_SEAS) }, season: { type: 'string', description: 'e.g. "2016"; leave out for every season of the sport' }, count: { type: 'integer', minimum: 1, maximum: 10, description: 'How many players (default 3)' }, level: { type: 'string', description: 'e.g. Iconic 1, Legendary 1 (default)' }, claims: { type: 'integer', enum: [2, 3], description: 'Claims a day to pick for (default 3; 2 if they say they only have 2)' }, maxBuyers: { type: 'integer', minimum: 0, description: "Only players with at most this many OTHER buyers on the Board; 0 = nobody else buying (also for 'not taken', 'not already chosen')" }, exclude: { type: 'array', items: { type: 'string' }, description: 'Names to leave out' } }, required: ['sport'] } },
  { name: 'otd_breakdown', description: "The asker's whole OTD calendar from their last scan, as the OTD breakdown page scores it: rax a year, each sport's share and unused claim slots, the weakest months, top and weakest earning passes, passes that never win a claim, passes at their all-time cap. Use for 'where is my OTD weakest', 'how is my OTD doing', 'what's dead weight'.",
    input_schema: { type: 'object', properties: { claims: { type: 'integer', enum: [2, 3], description: '3 with the spare claim (default)' } } } },
  { name: 'otd_best_loadout', description: "The best OTD loadout on the site's OTD page (Prebuilt tab: 24 players across all sports at Iconic, about 2.4m rax a year, or 8 of one sport) set against the ASKER'S passes at their levels now: which they have, how close each is, and THE ORDER to level them (each step's packs, cost and extra rax a year). Use for 'the top 24', 'best loadout', 'compare mine to it', 'what order should I level / upgrade for OTD'.",
    input_schema: { type: 'object', properties: { sport: { type: 'string', enum: ['all', 'nfl', 'ncaaf', 'nba', 'ncaam', 'nhl', 'mlb', 'wnba', 'golf'], description: 'all (default) = the 24 across every sport' }, level: { type: 'string', enum: ['Iconic', 'Legendary'], description: 'Iconic (default) or Legendary' } } } },
  { name: 'otd_upgrade_plan', description: "Best passes the asker ALREADY OWNS to level up for OTD, in order, with or without a rax budget (claim limits, overlaps, caps, pack costs). For 'I have X rax, improve my OTD' and 'which of my passes should I level first'. FC and UFC are left out unless sport says so. Takes several seconds.",
    input_schema: { type: 'object', properties: { budget: { type: 'integer', description: 'Rax to spend. Leave out when they give none: the best 12 moves in order' }, sport: { type: 'string', enum: Object.keys(OTD_SEAS), description: 'Only when they name a sport in their latest question' }, claims: { type: 'integer', enum: [2, 3], description: '3 with the spare claim (default)' }, packPrice: { type: 'integer', enum: [200, 241, 271, 415], description: 'Rax a pack: 200 opening yourself (default), 241 swapping, 271 160s, 415 full price' }, months: { type: 'integer', enum: [1, 3, 6, 12, 24], description: 'Window the profit is counted over (default 12)' }, minTier: { type: 'string', enum: ['Legendary', 'Mystic', 'Iconic'] } } } },
  { name: 'bulk_grind', description: "For SELLING questions: 'top rare resells', 'best resells', 'what resells well', what to build and sell, sale profit on Bulk ('rare resells' = rarity Rare). Bulk Grind tab, ranked across all players: most profitable passes to build from packs to Rare/Epic/Legendary and sell on Bulk after Real's 10% cut (packs, cost, sale price, profit). Defaults: 75+ sales in the window, 30+ plays; a rarity with under 5 sales is priced from his average rax per rating over all sales.",
    input_schema: { type: 'object', properties: { packsPerDay: ppdProp, sortBy: { type: 'string', enum: ['profit', 'sales'], description: 'profit (default) or sales - most sales in the window first' }, sport: sportProp, rarity: { type: 'string', enum: ['best', 'Rare', 'Epic', 'Legendary', 'Mystic', 'Iconic'], description: 'Profit at this rarity; best = best of Rare, Epic, Legendary (default)' }, way: { type: 'string', enum: ['self', 'swap', 'b160', 'full'], description: 'How the packs are got: self 200 rax a pack at 1 a day (default), swap 241, b160 271, full 420' }, days: { type: 'integer', enum: [1, 3, 7, 30], description: 'Sales window (default 7)' }, seasons: { type: 'string', description: "'past' = past seasons only (OTD passes, previous seasons), 'current' = this season only, or a season year; default all" }, top: { type: 'integer', description: 'How many to list (default 10, max 50)' }, minSales: { type: 'integer', description: 'Only players with at least this many sales in the window (default 75 - fewer is too little data). Only lower it when the member asks for a lower minimum.' }, minAtRarity: { type: 'integer', description: 'Sales at the rarity needed to price it from those sales; fewer = priced from all his sales (default 5)' }, minPlays: { type: 'integer', description: 'Only players with at least this many plays in their pack pool (default 30)' } } } },
  { name: 'my_pass_values', description: "What each of the asker's passes is worth on Bulk, all at once: value, quick-sale price, rax per point, sales behind it. Filter by sport/season, sort by per point or total. Never price their passes one at a time.",
    input_schema: { type: 'object', properties: { sport: sportProp, season: { type: 'string', description: 'Season as the member says it - "2026-2027", "26-27", "current" - or the season number find_player gives; a year alone only for one-year sports (MLB, WNBA, Golf, UFC, FC). Converted for you.' }, rarity: { type: 'string', description: 'Only this rarity, e.g. Legendary' }, sortBy: { type: 'string', enum: ['perPoint', 'total'], description: 'perPoint (default) or total value' }, days: { type: 'integer', enum: [7, 30], description: 'Sales window (default 30)' }, top: { type: 'integer', description: 'How many to list (default 20, max 50)' } } } },
  { name: 'read_real_docs', description: "Open a page of Real's help docs from the index, by path (e.g. collect/card-packs).",
    input_schema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } },
];

// Trim any answer to something small: short lists, short strings, no links or internal ids.
function trim(v, d = 0, lim = 15) {
  if (v == null) return v;
  if (Array.isArray(v)) return v.slice(0, d > 1 ? 8 : lim).map(x => trim(x, d + 1, lim));
  if (typeof v === 'string') return v.length > 160 ? v.slice(0, 160) + '…' : v;
  if (typeof v !== 'object') return typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v;
  if (d > 6) return undefined;
  const o = {}; for (const [k, x] of Object.entries(v)) { if (/^(u|url|link|href|hashId|img|pic|photo|x)$/i.test(k)) continue; const t = trim(x, d + 1, lim); if (t !== undefined) o[k] = t; }
  return o;
}
/* Full season names (Dennis, 2026-12-18: "2027 pass" read as a different season - say 2026-2027). Basketball is keyed by
   the year it ends, football and hockey by the year it starts; MLB, WNBA, golf, UFC and FC stay a single year. */
const SP_CODE = Object.fromEntries(Object.entries(SP_NAME).map(([k, v]) => [v.toLowerCase(), k]));
export function seasonName(sport, season) {
  const sp = SP_NAME[sport] ? sport : SP_CODE[String(sport || '').toLowerCase()], y = Number(season);
  if (!sp || !Number.isInteger(y) || y < 1900) return null;
  if (sp === 'nba' || sp === 'ncaam') return `${y - 1}-${y}`;
  if (sp === 'nfl' || sp === 'ncaaf' || sp === 'nhl') return `${y}-${y + 1}`;
  return String(y);
}
function nameSeasons(v, sp) {
  if (Array.isArray(v)) return v.map(x => nameSeasons(x, sp));
  if (!v || typeof v !== 'object') return v;
  const s0 = v.sport || sp, o = {};
  for (const [k, x] of Object.entries(v)) { o[k] = nameSeasons(x, s0); if (k === 'season' && x != null) { const n = seasonName(s0, x); if (n) o.seasonName = n; } }
  return o;
}
const out = (v, cap = 7000, lim = 15) => { let s = JSON.stringify(nameSeasons(trim(v, 0, lim))); if (s.length > cap) s = s.slice(0, cap) + '…(cut)'; return s; };
// Lists the tool already sized itself (their own passes): no 15-item trim (2026-12-18: it hid most of a member's passes).
const outAll = (v, cap = 12000) => { let s = JSON.stringify(nameSeasons(v)); if (s.length > cap) s = s.slice(0, cap) + '…(cut)'; return s; };
const med = a => { const x = a.slice().sort((p, q) => p - q), m = x.length >> 1; return x.length ? (x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2) : null; };
const r2 = n => n == null ? null : Math.round(n * 100) / 100;
const tier = r => String(r || '').trim().split(/\s+/)[0] || 'Other';
const etDay = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

/* A season split at an event or a date (Dennis, 2026-12-29: "how much in a % do golfers (top 100 earners) make before masters
   vs including masters and after it" - the bot had nothing for it and read out football projections).
   Golf seasons up to 2022-23 opened the fall before, and those events are saved under the season's own year, so a fall 2022
   event reads as fall 2023: golfDay puts them back. After 2023 a season is one calendar year. */
export function golfDay(season, day) {
  const d = String(day || '').slice(0, 10), md = d.slice(5); if (season > 2023 || md < '09-08') return d;
  if (season === 2023 && new Date(d + 'T12:00:00Z').getUTCDay() === 0) return d;   // 2023 holds both falls; its own events end on a Sunday
  return `${Number(d.slice(0, 4)) - 1}-${md}`;
}
const MAJORS = [['Masters', /^(the )?masters( tournament)?$/], ['PGA Championship', /^(the )?pga championship$/], ['U.S. Open', /^(the )?us open( championship)?$/], ['The Open', /^(the )?(open championship|british open)$/]];
export async function seasonSplit(db, { sport, seasons, since, exclude, event, date, top, playerId, player }) {
  const golf = sport === 'golf', N = Math.max(1, Math.min(300, Number(top) || 100)), ev = String(event || '').trim();
  const flat = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f.'\u2019]/g, '').toLowerCase().replace(/\(\d{4}\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  const md = (String(date || '').match(/(\d{1,2})-(\d{1,2})$/) || []).slice(1).map(x => x.padStart(2, '0')).join('-'), majors = golf && /^(the )?(four )?majors?$/.test(flat(ev)), post = /^(post ?season|playoffs?|march madness|bowls?)$/.test(flat(ev));
  if (!ev && !/^(0[1-9]|1[0-2])-\d\d$/.test(md)) return { error: "Give an event (golf: a tournament's name or 'majors'; any sport: 'postseason') or a date as MM-DD." };
  if (ev && !golf && !post && !md) return { error: `Only golf has events by name. For ${SP_NAME[sport]}, call this again with that event's date as MM-DD, or event 'postseason'.` };
  // The last finished seasons: the running one counts once nothing has been played for two weeks.
  let list = seasons; if (!list) { list = []; for (const y of OTD_SEAS[sport]) { if (since ? y < since : list.length >= (golf ? 4 : 3)) break; if ((exclude || []).includes(y)) continue;
    if (y === CUR_SEASON[sport]) { const m = await db.prepare('SELECT MAX(day) AS d FROM gamelog WHERE sport=? AND season=? AND rax > 0').bind(sport, y).first(); if (!m || !m.d || Date.now() - Date.parse(String(m.d).slice(0, 10)) < 14 * 86400000) continue; } list.push(y); } }
  const names = golf ? new Map(((await db.prepare(`SELECT season, gameId, name FROM tournament WHERE sport='golf' AND season IN (${list.map(() => '?').join(',')})`).bind(...list).all().catch(() => ({ results: [] }))).results || []).map(t => [t.season + ':' + t.gameId, t.name])) : new Map();
  const want = flat(ev), known = MAJORS.find(m => m[1].test(want)), like = n => { const f = flat(n); return known ? known[1].test(f) : f === want ? true : f.includes(want); };
  const p1 = (x, t) => t ? Math.round(x / t * 1000) / 10 : null, per = (x, n) => n ? r2(x / n) : null, rows = [], miss = [], all = {}, short = since && since < Math.min(...OTD_SEAS[sport]) ? `The site's ${SP_NAME[sport]} results start in ${seasonName(sport, Math.min(...OTD_SEAS[sport])) || Math.min(...OTD_SEAS[sport])}.` : undefined, mk = () => ({ rax: 0, n: 0 });
  const add = (o, k, rax, n) => { const c = o[k] || (o[k] = mk()); c.rax += rax; c.n += n; };
  const keys = majors ? [...MAJORS.map(m => m[0]), 'every other event'] : ['before', 'at', 'after'];
  for (const y of list) {
    const res = await db.prepare(`SELECT playerId AS p, gameId AS g, substr(day, 1, 10) AS d, rax, seasonType AS t FROM gamelog WHERE sport=? AND season=? AND rax IS NOT NULL AND ${PLAYED_SQL} = 1${playerId ? ' AND playerId=?' : ''}`).bind(sport, y, ...(playerId ? [playerId] : [])).all();
    let G = (res.results || []).filter(x => x.d); if (!G.length) { miss.push(`${seasonName(sport, y) || y}: no games saved`); continue; }
    if (golf) for (const x of G) x.d = golfDay(y, x.d);
    const tot = new Map(); for (const x of G) tot.set(x.p, (tot.get(x.p) || 0) + x.rax);
    const best = new Set([...tot].sort((a, b) => b[1] - a[1]).slice(0, playerId ? 1 : N).map(x => x[0])); G = G.filter(x => best.has(x.p));
    let at = null, label = null, is = null;
    if (majors) is = x => { const f = flat(names.get(y + ':' + x.g)), m = MAJORS.find(q => q[1].test(f)); return m ? m[0] : keys[4]; };
    else {
      if (golf && ev) { const E = new Map(); for (const [k, n] of names) { const [s0, g] = k.split(':').map(Number); if (s0 === y && like(n)) { const x = (res.results || []).find(q => q.g === g); if (x) E.set(g, { n, d: x.d }); } }
        const exact = [...E].filter(([, e]) => flat(e.n) === want), hit = (exact.length ? exact : [...E]).sort((a, b) => a[1].d < b[1].d ? 1 : -1)[0]; if (!hit) { miss.push(`${y}: no event called "${ev}"${/masters/.test(want) && y === 2020 ? ' (played in November, it counts in the 2021 season)' : ''}`); continue; }
        at = hit[1].d; label = hit[1].n; is = x => x.g === hit[0] ? 'at' : x.d < at ? 'before' : 'after'; }   // another event ending the same day counts as after
      else {
        if (post && !md) { const P = (await db.prepare("SELECT MIN(substr(day, 1, 10)) AS d FROM gamelog WHERE sport=? AND season=? AND seasonType='postseason' AND rax > 0").bind(sport, y).first()) || {}; at = P.d; label = 'the day the postseason starts'; if (!at) { miss.push(`${seasonName(sport, y) || y}: no postseason games saved`); continue; } }
        else { const D = G.map(x => x.d).sort(), lo = D[0], hi = D[D.length - 1]; at = [y - 1, y, y + 1].map(v => `${v}-${md}`).find(v => v >= lo && v <= hi); label = md; if (!at) { miss.push(`${seasonName(sport, y) || y}: ${md} is outside the season`); continue; } }
        is = x => x.d === at ? 'at' : x.d < at ? 'before' : 'after'; } }
    const o = {}; for (const x of G) { const k = is(x); add(o, k, x.rax, 1); add(all, k, x.rax, 1); } rows.push({ y, at, label, players: best.size, o });
  }
  if (!rows.length) { const ex = golf ? [...new Set([...names.values()])].slice(0, 60) : undefined; return { error: 'Nothing to split.', why: miss, eventNames: ex }; }
  const heads = rows.reduce((a, r) => a + r.players, 0), show = (o, P) => { const av = k => P ? Math.round((o[k] || mk()).rax / P * 10) / 10 : null, T = keys.reduce((a, k) => a + (o[k] || mk()).rax, 0), c = k => o[k] || mk();
    if (majors) return { totalRax: T, share: Object.fromEntries(keys.map(k => [k, `${p1(c(k).rax, T)}% (${per(c(k).rax, c(k).n) ?? 0} rax a start)`])), allFourMajors: `${p1(T - c(keys[4]).rax, T)}%` };
    const b = p1(c('before').rax, T), e = p1(c('at').rax, T); return { totalRax: T, before: `${b}%`, atIt: `${e}%`, fromItOnward: `${r2(100 - b)}%`, afterIt: `${r2(100 - b - e)}%`, averageRaxPerPlayer: { wholeSeason: P ? Math.round(T / P * 10) / 10 : null, before: av('before'), atIt: av('at'), fromItOnward: P ? Math.round((T - (o.before || mk()).rax) / P * 10) / 10 : null, afterIt: av('after') }, raxPerGame: { before: per(c('before').rax, c('before').n), atIt: per(c('at').rax, c('at').n), afterIt: per(c('after').rax, c('after').n) }, gamesPlayed: { before: c('before').n, atIt: c('at').n, afterIt: c('after').n } }; };
  return { sport: SP_NAME[sport], counted: playerId ? (player || 'one player') : `each season's top ${N} earners by total season rax`, splitAt: majors ? 'the four majors' : rows[0].label, allSeasonsTogether: { seasons: rows.map(r => seasonName(sport, r.y) || String(r.y)), ...show(all, heads) },
    bySeason: rows.map(r => ({ season: seasonName(sport, r.y) || String(r.y), date: r.at || undefined, ...show(r.o, r.players) })), dataStarts: short, leftOut: miss.length ? miss : undefined,
    note: `Base rax, no booster or rarity multiplier.${golf ? ' A golf game is one tournament. Golf seasons up to 2023 began the fall before; those events count as before.' : ''} averageRaxPerPlayer = rax one of those players made in one season. ${golf && rows.some(x => x.y <= 2023) && rows.some(x => x.y > 2023) ? 'Seasons up to 2023 had 7 to 11 fall events before the new year, so their before share is higher; since 2024 a season runs January to December - say so when comparing. ' : ''}Lead with before vs fromItOnward.` };
}

/* The Bulk grind's working: every player with enough sales, what a build costs and sells for, most profit first. sp null = every sport.
   step (optional) is awaited now and then, so a long list never holds the page server (2026-12-31). */
export async function grindRows(j, i, sp, rpuG, step) {
  let seen = 0;
  const WAYS = { self: ['opening packs yourself', 200], swap: ['swaps', 241], b160: ['160 back', 271], full: ['full price', 420] }, way = WAYS[i.way] ? i.way : 'self', pc = WAYS[way][1];
  const ppd = ppdOf(i.packsPerDay);
  const days = [1, 3, 7, 30].includes(Number(i.days)) ? Number(i.days) : 7, a = Date.now() - days * 86400000, TAX = 0.9;
  const minSales = Math.max(1, Number(i.minSales) || 75)   // 75+ unless they say otherwise (Dennis, 2026-12-20: a 4-sale player is likely inaccurate)
  , minAt = Math.max(1, Number(i.minAtRarity) || 5), minPlays = Math.max(0, Number(i.minPlays ?? 30));
  const SOLD = r => r.price != null && /sold|buy now|last seen bid/.test(r.how || ''), kOf = r => `${r.sport}:${r.season}:${r.playerId}`;
  const by = new Map();
  for (const r of j.ended || []) { if (++seen % 4000 === 0 && step) await step(); if (r.endsAt < a) continue; const k = kOf(r); const o = by.get(k) || by.set(k, { k, name: r.name, sport: r.sport, season: r.season, sold: [], ended: 0 }).get(k); o.ended++; if (SOLD(r)) o.sold.push(r); }
  for (const [k, t] of j.unsold || []) { if (t < a) continue; const o = by.get(k); if (o) o.ended++; }
  if (step) await step(); seen = 0;
  for (const o of by.values()) { if (++seen % 1000 === 0 && step) await step(); const r0 = o.sold.filter(x => x.rating).map(x => x.price / x.rating), m0 = med(r0);
    o.clean = o.sold.filter(x => !(r0.length >= 5 && m0 && x.rating && (x.price / x.rating > 2 * m0 || x.price / x.rating < 0.5 * m0)));
    const pr = o.clean.filter(x => x.rating).map(x => x.price / x.rating); o.rpr = pr.length ? pr.reduce((t, v) => t + v, 0) / pr.length : null; }
  if (step) await step();
  const allR = (j.rows || []).concat(j.ended || []), lo = lab => { const v = allR.filter(r => r.rarity === lab && r.rating).map(r => r.rating).sort((x, y) => x - y); return v.length >= 10 ? v[Math.floor(v.length * 0.02)] : null; };
  const rarT = [['Rare', lo('Rare') || 50], ['Epic', lo('Epic') || 150], ['Legendary', 380], ['Mystic', 1380], ['Iconic', 3380]].map(([n, at]) => ({ name: n, at: Math.round(at) }));
  const want = ['Rare', 'Epic', 'Legendary', 'Mystic', 'Iconic'].includes(i.rarity) ? i.rarity : 'best';
  // UFC and FC have no packs. The 2026-27 NBA and CBB seasons were left off the page's Grind tab early in the season; here the
  // sales and plays rules already keep out thin players, so they're in (Dennis, 2026-12-18: "why is there no NBA players").
  const SKIP = o => ['ufc', 'soccer'].includes(o.sport);
  /* Which seasons (Dennis, 2026-12-18: "include OTD passes" / "previous season pass bulk sales" - past-season passes are
     the OTD passes): current, past, or one season year. Default: all. */
  const seasonsWant = /^\d{4}$/.test(String(i.seasons || '')) ? Number(i.seasons) : ['current', 'past'].includes(i.seasons) ? i.seasons : 'all';
  const seasonOk = o => seasonsWant === 'all' ? true : seasonsWant === 'current' ? Number(o.season) === CUR_SEASON[o.sport] : seasonsWant === 'past' ? Number(o.season) !== CUR_SEASON[o.sport] : Number(o.season) === seasonsWant;
  const rowsOut = [];
  if (step) await step(); seen = 0;
  for (const o of by.values()) {
    if (++seen % 1000 === 0 && step) await step();
    // Resale rules (Dennis, 2026-12-18): enough sales to trust the price, priced from real sales at that rarity, and a real pack pool.
    if (!o.sold.length || !o.rpr || SKIP(o) || (sp && o.sport !== sp) || !seasonOk(o) || o.clean.length < minSales) continue;
    const pi = (j.plays || {})[o.k], plays = Array.isArray(pi) ? pi[0] : pi ?? null, avgCard = Array.isArray(pi) ? pi[1] : null, pack = avgCard ? Math.max(10, avgCard * 3) : null;
    if (plays == null || plays < minPlays) continue;
    const rars = rarT.map(r => { const act = o.clean.filter(x => String(x.rarity || '').toLowerCase().startsWith(r.name.toLowerCase())).map(x => x.price);
      /* Too few sales at this rarity (Dennis, 2026-12-18: "if it has none of that rarity it should go off of all sales of any
         rarity's and average rax/rating"): his average rax per rating over all his sales x the rating the rarity starts at. */
      const thin = act.length < minAt, sell = !thin ? act.reduce((t, v) => t + v, 0) / act.length : o.rpr * r.at, packs = pack ? Math.ceil(r.at / pack) : null, cost = packs == null ? null : way === 'self' ? packCost(packs, ppd) : packs * pc;
      return { rarity: r.name, rating: r.at, packs, cost, sellsFor: Math.round(sell), afterTax: Math.round(sell * TAX), profit: cost != null ? Math.round(sell * TAX - cost) : null, priceFrom: thin ? `all his sales (${r2(o.rpr)} rax per rating x ${r.at})` : `${act.length} sales at ${r.name}`, salesAtRarity: act.length }; });
    const okR = r => r.profit != null;
    const best = want === 'best' ? rars.filter(r => okR(r) && ['Rare', 'Epic', 'Legendary'].includes(r.rarity)).sort((x, y) => y.profit - x.profit)[0] : rars.find(r => r.rarity === want && okR(r));
    if (!best) continue;
    rowsOut.push({ player: o.name, realPlayerLink: rpuG(o.sport, o.k.split(':')[2], o.season), playerId: Number(o.k.split(':')[2]) || undefined, sport: SP_NAME[o.sport] || o.sport, season: o.season, salesInWindow: o.clean.length, soldOfEnded: `${o.sold.length}/${o.ended}`, raxPerRating: r2(o.rpr), plays, avgPack: pack ? r2(pack) : null, ...(avgCard && avgCard * 3 < 10 ? { avgPackNote: `floor 10 (his cards average ${r2(avgCard)}, x3 = ${r2(avgCard * 3)}; packs are counted at the site's floor of 10)` } : {}), best });
  }
  if (i.sortBy === 'sales') rowsOut.sort((x, y) => y.salesInWindow - x.salesInWindow); else rowsOut.sort((x, y) => y.best.profit - x.best.profit);
  return { rowsOut, way, WAYS, pc, ppd, days, want, rarT, seasonsWant, minSales, minAt, minPlays };
}

/* ctx: { env, db, swaps(op, params) -> json, rax(params) -> json } */
export async function runAiTool(name, input, ctx) {
  const { env, db } = ctx, i = input || {};
  /* Seasons by name (2026-12-20: "2026-2027 NBA" was passed as 2026, which is 2025-26, so members were told they had no
     2026-2027 passes): "2026-2027", "26-27", "current" or a number, turned into the sport's season number. */
  const seasonOf = (s0, v) => { if (v == null || v === '') return null; const t = String(v).trim().toLowerCase();
    if (/^(current|this season|now|latest)$/.test(t)) return s0 ? CUR_SEASON[s0] || null : null;
    const m = t.match(/(\d{2,4})\s*[-\/]\s*(\d{2,4})/);
    if (m) { if (!s0) return null; const a = Number(m[1]) % 100, b = Number(m[2]) % 100;
      for (let y = 2015; y <= 2032; y++) { const mm = String(seasonName(s0, y) || '').match(/(\d{4})-(\d{4})/); if (mm && Number(mm[1]) % 100 === a && Number(mm[2]) % 100 === b) return y; }
      return null; }
    return Number(t) || null; };
  let sp = SPORTS.includes(i.sport) ? i.sport : null, se = seasonOf(sp, i.season), id = Number(i.playerId) || null;
  // A name instead of ids (saves a whole round of find_player): the best match, his latest season unless one was given.
  if (!id && i.name && !['find_player', 'my_passes', 'projections', 'board_offers', 'read_site_page', 'read_real_docs', 'otd_best_loadout', 'otd_upgrade_plan', 'otd_best_adds', 'otd_add_player', 'otd_group'].includes(name)) {
    try { const f = JSON.parse(await runAiTool('find_player', { name: i.name, sport: sp || undefined }, ctx)); let ps = f.players || [];
      // The best match is the first one (most rax); then that same player's asked-for season, or his latest.
      // The best match: a player in his sport's current season first (Cooper Flagg is NBA now, not Duke), then the most rax.
      const top = ps.find(p => CUR_SEASON[p.sport] === p.season) || ps[0];
      if (top) { const same = ps.filter(p => p.sport === top.sport && p.playerId === top.playerId);
        const p0 = (se && same.find(p => p.season === se)) || same.sort((a, b) => b.season - a.season)[0];
        sp = p0.sport; id = p0.playerId; se = se || p0.season; } } catch (e) {} }
  if (!se && i.season != null && sp) se = seasonOf(sp, i.season);
  try {
    if (name === 'find_player') {
      const q0 = String(i.name || '').trim().slice(0, 40);
      const j = await ctx.swaps('search', { q: q0 });
      let rows = (j.rows || []);
      /* Initials (Dennis, 2026-12-18: "find actual options for shortened names" - JSN): players whose name parts
         (hyphens split too) start with those letters, best season rax first. */
      const ini = q0.toLowerCase().replace(/[^a-z]/g, '');
      if (/^[a-z.\s]{2,6}$/i.test(q0) && ini.length >= 2 && ini.length <= 4) {
        try { const cand = ((await db.prepare(`SELECT sport, season, playerId, player, lname, team, rax, games FROM swap_index WHERE lname LIKE ?${sp ? ' AND sport=?' : ''} ORDER BY rax DESC LIMIT 4000`).bind(...[ini[0] + '%', sp].filter(Boolean)).all()).results) || [];
          const hit = cand.filter(r => String(r.lname || '').split(/[\s-]+/).filter(Boolean).map(w => w[0]).join('') === ini);
          const seen = new Set(rows.map(r => `${r.sport}:${r.season}:${r.playerId}`));
          for (const r of hit) { const k = `${r.sport}:${r.season}:${r.playerId}`; if (!seen.has(k)) { seen.add(k); rows.push({ ...r, byInitials: true }); } } } catch (e) {} }
      let assumed; if (!rows.length) { const f = await ctx.swaps('search', { q: q0, fuzzy: '1', ...(sp ? { sport: sp } : {}) }); rows = f.rows || []; assumed = f.assumed; }   // the closest name (2026-12-21)
      if (sp) rows = rows.filter(r => r.sport === sp);
      // A player's current season first (2026-12-20: JSN's 2025-26 season came first by rax and was used for 'last week').
      rows = rows.map((r, k) => [r, k]).sort((a, b) => (CUR_SEASON[b[0].sport] === b[0].season) - (CUR_SEASON[a[0].sport] === a[0].season) || a[1] - b[1]).map(x => x[0]);
      rows = rows.slice(0, 8).map(r => ({ sport: r.sport, sportName: SP_NAME[r.sport], season: r.season, playerId: r.playerId, player: r.player, team: r.team, seasonRax: r.rax, games: r.games, owners: r.owners, matchedInitials: r.byInitials || undefined }));
      return out(rows.length ? { ...(assumed ? { assumed } : {}), players: rows, note: 'Several seasons can show for one player - use the one the question means (usually the latest).' } : { players: [], note: 'No match - try the last name only.' });
    }
    if (name === 'bulk_market') {
      if (!sp || !se || !id) return out({ error: 'Need sport, season and playerId (use find_player).' });
      const now = Date.now();
      const live = ((await db.prepare('SELECT rarity, rating, buyNow, minBid, curBid, bids, endsAt FROM bulk_listings WHERE sport=? AND season=? AND playerId=? AND endsAt > ? AND missAt IS NULL LIMIT 400').bind(sp, se, id, now).all()).results) || [];
      const sold = ((await db.prepare('SELECT rarity, rating, price, endsAt, how FROM bulk_results WHERE sport=? AND season=? AND playerId=? AND price IS NOT NULL AND rating > 0 AND endsAt > ? ORDER BY endsAt DESC LIMIT 600').bind(sp, se, id, now - 30 * 86400000).all()).results) || [];
      const L = {}; for (const r of live) { const p = Number(r.buyNow) || Number(r.curBid) || Number(r.minBid); if (!p || !(r.rating > 0)) continue; const t = tier(r.rarity), x = (L[t] = L[t] || { listed: 0, cheapest: null });
        x.listed++; const rpr = p / r.rating; if (!x.cheapest || rpr < x.cheapest.raxPerRating) x.cheapest = { raxPerRating: r2(rpr), price: Math.round(p), rating: r2(r.rating), buyNow: !!r.buyNow, endsInHours: r2((r.endsAt - now) / 3600000) }; }
      const S = {}; for (const r of sold) (S[tier(r.rarity)] = S[tier(r.rarity)] || []).push(r);
      const sales = Object.fromEntries(Object.entries(S).map(([t, a]) => [t, { sales30d: a.length, medianRaxPerRating: r2(med(a.map(r => r.price / r.rating))), last7dMedian: r2(med(a.filter(r => r.endsAt > now - 7 * 86400000).map(r => r.price / r.rating))),
        latest: a.slice(0, 3).map(r => ({ price: Math.round(r.price), rating: r2(r.rating), raxPerRating: r2(r.price / r.rating), daysAgo: r2((now - r.endsAt) / 86400000) })) }]));
      return out({ sport: sp, season: se, playerId: id, liveListings: L, recentSales: sales, note: 'Rax per rating point = price / card rating. Live data from the site\'s Bulk scan.' });
    }
    if (name === 'price_history') {
      if (!sp || !se || !id) return out({ error: 'Need sport, season and playerId (use find_player).' });
      const j = await ctx.swaps('pricehist', { k: `${sp}:${se}:${id}` });
      if (j.error) return out(j);
      // Weekly medians keep it short.
      const series = (j.series || []).map(s => { const W = {}; for (const p of s.pts || []) { const wk = p.d.slice(0, 8) + String(Math.min(4, Math.floor((Number(p.d.slice(8)) - 1) / 7) + 1)); (W[wk] = W[wk] || []).push(p.v); }
        return { rarity: s.tier, weeks: Object.entries(W).slice(-10).map(([w, a]) => ({ week: w.replace(/-(\d)$/, ' wk$1'), median: r2(med(a)) })) }; });
      let recent = []; try { const { routeId } = await import('../functions/api/swaps.js');
        recent = (((await db.prepare('SELECT id, endsAt, rarity, rating, price FROM bulk_results WHERE sport=? AND season=? AND playerId=? AND price IS NOT NULL AND rating > 0 ORDER BY endsAt DESC LIMIT 10').bind(sp, se, id).all()).results) || [])
          .map(r => ({ rarity: r.rarity, rating: r2(r.rating), price: Math.round(r.price), daysAgo: r2((Date.now() - r.endsAt) / 86400000), auction: r.id ? 'https://www.realapp.com/' + routeId([30, 0, 0, Number(r.id)]) : null })); } catch (e) {}
      if (!recent.length) recent = (j.recent || []).slice(0, 8).map(r => ({ rarity: r.rarity, rating: r2(r.rating), price: Math.round(r.price), daysAgo: r2((Date.now() - r.at) / 86400000) }));
      /* A window of days (2026-12-20: 'average sale price of a rare JSN in the last week' was answered from the 10 latest
         sales, called a week): every sale in the window, counted. */
      let win = null; const days = Math.max(0, Math.min(90, Number(i.days) || 0));
      if (days) { try { const W = (((await db.prepare("SELECT rarity, price FROM bulk_results WHERE sport=? AND season=? AND playerId=? AND price IS NOT NULL AND (how IS NULL OR how <> 'pulled') AND endsAt > ?").bind(sp, se, id, Date.now() - days * 86400000).all()).results) || [])
          .filter(r => !i.rarity || String(r.rarity || '').toLowerCase().startsWith(String(i.rarity).toLowerCase()));
        const sum = a => { const v = a.map(r => Number(r.price)).filter(x => x > 0); return v.length ? { sales: v.length, avgPrice: Math.round(v.reduce((t, x) => t + x, 0) / v.length), medianPrice: Math.round(med(v)), lowest: Math.round(Math.min(...v)), highest: Math.round(Math.max(...v)) } : { sales: 0 }; };
        const by = {}; for (const r of W) { const t = tier(r.rarity); (by[t] = by[t] || []).push(r); }
        win = { lastDays: days, rarity: i.rarity || 'all', ...sum(W), byRarity: Object.fromEntries(Object.entries(by).map(([t, a]) => [t, sum(a)])) }; } catch (e) { win = { lastDays: days, error: 'Could not count that window.' }; } }
      return out({ name: j.name, sport: SP_NAME[sp] || sp, season: se, seasonName: seasonName(sp, se) || undefined, window: win || undefined, sales90d: j.sales, byRarity: series, recent, note: 'recent = the 10 latest sales only, not a period. auction = the sale\'s page on Real - give it when they ask for a link.' });
    }
    if (name === 'top_sales') {
      // Highest Bulk sales across every player (Dennis, 2026-12-18: "What's the most a player pass has sold for" - "Can it have all players?").
      const days = Number(i.days) > 0 ? Math.min(3650, Number(i.days)) : null, byRate = i.sortBy === 'perRating', W = [], B = [];
      if (sp) { W.push('sport=?'); B.push(sp); } if (se) { W.push('season=?'); B.push(se); } if (i.rarity) { W.push('LOWER(rarity) LIKE ?'); B.push(String(i.rarity).toLowerCase() + '%'); }
      if (days) { W.push('endsAt > ?'); B.push(Date.now() - days * 86400000); }
      const rows = (((await db.prepare(`SELECT id, endsAt, sport, season, name, rarity, rating, price FROM bulk_results WHERE price IS NOT NULL AND rating > 0${W.length ? ' AND ' + W.join(' AND ') : ''} ORDER BY ${byRate ? 'price / rating' : 'price'} DESC LIMIT ?`).bind(...B, Math.max(1, Math.min(50, Number(i.top) || 10))).all()).results) || []);
      const first = await db.prepare('SELECT MIN(endsAt) AS t FROM bulk_results WHERE price IS NOT NULL').first().catch(() => null);
      const { routeId } = await import('../functions/api/swaps.js');
      return out({ sortedBy: byRate ? 'rax per rating point' : 'price', window: days ? `last ${days} days` : 'every sale the site has recorded', recordsSince: first && first.t ? new Date(first.t).toISOString().slice(0, 10) : null,
        sales: rows.map(r => ({ player: r.name, sport: SP_NAME[r.sport] || r.sport, season: r.season, rarity: r.rarity, rating: r2(r.rating), price: Math.round(r.price), raxPerRating: r2(r.price / r.rating), date: new Date(r.endsAt).toISOString().slice(0, 10), auction: r.id ? 'https://www.realapp.com/' + routeId([30, 0, 0, Number(r.id)]) : null })),
        note: 'Bulk sales the site recorded (not Real\'s marketplace). auction = the sale\'s page on Real.' }, 40000, 50);
    }
    if (name === 'market_listings') {
      if (!sp || !se || !id) return out({ error: 'Need sport, season and playerId (use find_player).' });
      // Straight from the table (2026-12-18: through /api/rax this needs a member's sign-in, so it failed for the bot).
      let j = { listings: [] }; try { j.listings = ((await db.prepare(`SELECT rarity, prestige, value, buyNow, minBid, curBid, bids, endsAt, label FROM market_v2 WHERE sport=? AND season=? AND (CASE WHEN sport='ufc' THEN teamId ELSE COALESCE(playerId, entityId) END)=? AND endsAt > ? ORDER BY rarity DESC, buyNow ASC LIMIT 400`).bind(sp, se, id, new Date().toISOString()).all()).results) || []; } catch (e) { return out({ error: 'Could not read the marketplace listings just now.' }); }
      const B = {}; for (const l of j.listings || []) { const k = String(l.rarity); const b = (B[k] = B[k] || { listed: 0, cheapestBuyNow: null, label: l.label || undefined }); b.listed++; if (l.buyNow && (!b.cheapestBuyNow || l.buyNow < b.cheapestBuyNow)) b.cheapestBuyNow = l.buyNow; }
      return out({ total: (j.listings || []).length, byRarity: B, note: 'rarity numbers: 1 Common ... 4 Epic, 5 Legendary, 6 Mystic, 7 Iconic' });
    }
    if (name === 'pack_odds') {
      if (!sp || !se || !id) return out({ error: 'Need sport, season and playerId (use find_player).' });
      const j = await ctx.rax({ plays: 'player', sport: sp, season: se, playerId: id });
      // A player pack (his own packs on Real) needs 10+ plays in that season's pool (Dennis, 2026-12-18).
      if (j && !j.error && j.plays != null) j.playerPack = j.plays >= 10 ? 'yes - he has a player pack (10+ plays)' : `no - only ${j.plays} plays; Real gives a player pack at 10+ plays`;
      return out(j);
    }
    if (name === 'projections') {
      const { realPlayerUrl: rpu, PROJ_SEASON: PSE } = await import('../functions/api/swaps.js'), pse = (PSE[i.sport] || [])[0];
      const j = await ctx.swaps('projections', { sport: i.sport });
      if (j.error) return out(j);
      const rows = j.rows || j.players || [];
      const topN = Math.max(1, Math.min(300, Number(i.top) || 15));
      const pick = i.name ? rows.filter(r => String(r.n || '').toLowerCase().includes(String(i.name).toLowerCase())).slice(0, 5) : rows.slice(0, topN);
      const rate = r => Math.round((Number(r.pg ?? r.a) || 0) * 10) / 10;
      return out({ updated: j.at ? new Date(j.at).toISOString() : null, listed: pick.length, of: rows.length, players: pick.map((r, k) => { const pg = rate(r), L = Number(r.l) || 0;
        return { rank: k + 1, player: r.n, realPlayerLink: rpu(i.sport, r.i, pse), team: r.t, pos: r.p, raxSoFar: r.r, games: r.gp, perGame: pg, gamesLeft: L, projectedSeasonRax: r.pr, onPace: r.pc, notes: r.f,
          ...(i.sport === 'soccer' ? { boosters: 'FC boosters add per-stat bonuses (goal, assist, save, duel), not a multiplier - see /boosts' } : {
          boosterRaxPerGame: { rare: Math.round(pg * 10 * 10) / 10, epic: Math.round(pg * 15 * 10) / 10, legendary: Math.round(pg * 25 * 10) / 10 },
          boosterRaxOverGamesLeft: { rare: Math.round(pg * 10 * L), epic: Math.round(pg * 15 * L), legendary: Math.round(pg * 25 * L) } }) }; }) }, topN > 15 ? 120000 : 7000, topN > 15 ? 300 : 15);
    }
    if (name === 'keep_ranking') {
      // Keep / upgrade / pack ranking (Dennis, 2026-12-19): rax per game x booster multiplier, packs to Legendary.
      // No Bulk sale data and no swap price: a pack's rax price is not used here.
      const KS = ['ncaaf', 'nfl', 'ncaam', 'nba', 'nhl'];
      const kp = KS.includes(i.sport) ? i.sport : null;
      if (!kp) return out({ error: 'Need a sport: ncaaf, nfl, ncaam, nba or nhl.' });
      const { realPlayerUrl, PROJ_SEASON: PS } = await import('../functions/api/swaps.js');
      const kse = (PS[kp] || [])[0];
      const j = await ctx.swaps('projections', { sport: kp });
      if (j.error) return out(j);
      const rows = j.rows || j.players || [];
      const N = Math.max(1, Math.min(300, Number(i.top) || 30));
      const kPpd = ppdOf(i.packsPerDay);   // a player pack 200 rax, as on the Grind page (241 is a swap - Dennis, 2026-12-19)
      const cand = rows.map(r => { const pg = Number(r.pg ?? r.a) || 0, L = Number(r.l) || 0;
          return { r, pg, L, ros: pg * L, rare: pg * 10 * L, epic: pg * 15 * L, leg: pg * 25 * L }; })
        .filter(x => x.L > 0 && x.pg > 0)
        .sort((a, b) => b.leg - a.leg).slice(0, 300);
      for (let s = 0; s < cand.length; s += 50) {
        await Promise.all(cand.slice(s, s + 50).map(async x => { try { const pk = await ctx.rax({ plays: 'player', sport: kp, season: kse, playerId: Number(x.r.i) }); x.avg = Number(pk && pk.avgRating) || null; } catch (e) { x.avg = null; } }));
      }
      const r1 = v => Math.round(v * 10) / 10;
      const ranked = cand.map(x => { const { packs, cost, profit } = legPlan(x.pg, x.L, x.avg, 0, kPpd);
          return { ...x, packs, cost, profit, perPack: packs ? Math.round(x.leg / packs) : null }; })
        .sort((a, b) => (b.profit ?? -1e15) - (a.profit ?? -1e15));
      return out({ updated: j.at ? new Date(j.at).toISOString() : null, season: kse ? (seasonName(kp, kse) || kse) : null, listed: Math.min(N, ranked.length),
        players: ranked.slice(0, N).map((x, k) => ({ rank: k + 1, player: x.r.n, team: x.r.t, pos: x.r.p, realPlayerLink: realPlayerUrl(kp, x.r.i, kse), playerId: Number(x.r.i) || undefined, perGame: r1(x.pg), gamesLeft: x.L,
          boosterRaxPerGame: { rare: r1(x.pg * 10), epic: r1(x.pg * 15), legendary: r1(x.pg * 25) },
          restOfSeasonRax: { base: Math.round(x.ros), rare: Math.round(x.rare), epic: Math.round(x.epic), legendary: Math.round(x.leg) },
          packsToLegendary: x.packs, packCostRax: x.cost, profitWithLegendaryBooster: x.profit, legendaryRaxPerPack: x.perPack, ...(i._avg ? { avgCard: x.avg } : {}) })),
        notes: ['Rest-of-season rax is rate per game times games left, from projections, times the booster multiplier (Rare 10, Epic 15, Legendary 25).',
          'Packs to Legendary: packs needed at his average pack rating (380 rating points, 3 cards a pack). Pack cost at ' + kPpd + ' pack' + (kPpd > 1 ? 's' : '') + ' of him a day. ' + PPD_NOTE,
          'Profit with Legendary booster = Legendary rest-of-season rax minus the pack cost. Ranked by that.',
          'Pack results are random, so these use his average.',
          'The 300 players with the most Legendary rest-of-season rax are checked. Players with no pack history have no packs figure and sort last.'] }, 150000, 300);
    }
    if (name === 'otd') {
      if (!sp) return out({ error: 'Need a sport.' });
      const date = /^\d{2}-\d{2}$/.test(i.date || '') ? i.date : etDay().slice(5);
      // No season named: look at every season at once (Dennis, 2026-12-19: "best NFL OTD on January 1st" was answered
      // from the 2026 season alone). Each row carries its season name, so the answer says which season.
      if (!se) { const { realPlayerUrl: rpuO } = await import('../functions/api/swaps.js'); const seas = OTD_SEAS[sp] || [], rows = [], per = [];
        for (const y of seas) { const j = await ctx.swaps('otdpool', { sport: sp, season: y, ids: id ? String(id) : '', ...(id ? {} : { date }) }); if (j.error) continue;
          const G = j.games || {}, N = j.names || {};
          if (id) { const g = G[id] || []; if (g.length) per.push({ season: y, seasonRax: Math.round(g.reduce((a, x) => a + x[1], 0)), onDate: Math.round(g.filter(x => x[0] === date).reduce((a, x) => a + x[1], 0)) }); continue; }
          for (const [pid, g] of Object.entries(G)) { const r = g.filter(x => x[0] === date).reduce((a, x) => a + x[1], 0); if (r > 0) rows.push({ player: (N[pid] || [])[0] || 'Player ' + pid, realPlayerLink: rpuO(sp, pid, y), team: (N[pid] || [])[1], playerId: Number(pid), season: y, rax: Math.round(r) }); } }
        if (id) return out({ playerId: id, date, bySeason: per });
        rows.sort((a, b) => b.rax - a.rax);
        return out({ date, seasons: seas.map(y => seasonName(sp, y) || y), top: rows.slice(0, 15), note: 'Every player of each season is counted.' }); }
      const j = await ctx.swaps('otdpool', { sport: sp, season: se, ids: id ? String(id) : '', ...(id ? {} : { date }) });
      if (j.error) return out(j);
      const G = j.games || {}, N = j.names || {};
      if (id) { const g = G[id] || []; const tot = g.reduce((a, x) => a + x[1], 0);
        return out({ player: (N[id] || [])[0], team: (N[id] || [])[1], season: se, games: g.length, seasonRax: Math.round(tot), onDate: { date, rax: g.filter(x => x[0] === date).reduce((a, x) => a + x[1], 0) },
          bestDates: g.slice().sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => ({ date: x[0], rax: Math.round(x[1]) })) }); }
      const top = Object.entries(G).map(([pid, g]) => [pid, g.filter(x => x[0] === date).reduce((a, x) => a + x[1], 0)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 15);
      return out({ date, season: se, top: top.map(([pid, r]) => ({ player: (N[pid] || [])[0] || 'Player ' + pid, team: (N[pid] || [])[1], playerId: Number(pid), rax: Math.round(r) })), note: 'Every player of the season is counted.' });
    }
    if (name === 'season_by_month') {
      const sport = sp || (SPORTS.includes(i.sport) ? i.sport : null); if (!sport || !OTD_SEAS[sport]) return out({ error: 'No game-by-game data for that sport.' });
      const seas = se ? [se] : OTD_SEAS[sport].filter(y => y !== CUR_SEASON[sport]).slice(0, 3);
      const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const M = {}, ratios = {}; let players = 0;
      for (const y of seas) {
        const j = await ctx.swaps('otdpool', { sport, season: y, ids: id ? String(id) : '' }); if (j.error) continue;
        for (const g of Object.values(j.games || {})) { if (!g || !g.length) continue; players++;
          const per = {}; for (const [d, r] of g) { const m = Number(String(d).slice(0, 2)) - 1; if (!(m >= 0 && m < 12)) continue; (per[m] = per[m] || []).push(Number(r) || 0); }
          const all = g.reduce((a, x) => a + (Number(x[1]) || 0), 0);
          for (const [m, L] of Object.entries(per)) { const o = M[m] || (M[m] = { games: 0, rax: 0 }); o.games += L.length; o.rax += L.reduce((a, x) => a + x, 0);
            const restN = g.length - L.length; if (L.length >= 2 && restN >= 5) { const here = L.reduce((a, x) => a + x, 0) / L.length, rest = (all - L.reduce((a, x) => a + x, 0)) / restN; if (rest > 0) (ratios[m] = ratios[m] || []).push(here / rest); } } }
      }
      if (!players) return out({ error: 'No game data found for that.' });
      // Regular season vs postseason, straight from the game log (every player, not just the top earners).
      let phases;
      try { const rows = ((await db.prepare(`SELECT playerId, season, seasonType AS t, COUNT(*) AS n, SUM(rax) AS s FROM gamelog WHERE sport=? AND season IN (${seas.map(() => '?').join(',')}) AND rax IS NOT NULL AND ${PLAYED_SQL} = 1 AND seasonType IN ('regularseason', 'postseason')${id ? ' AND playerId=?' : ''} GROUP BY playerId, season, seasonType`).bind(sport, ...seas, ...(id ? [id] : [])).all()).results) || [];
        const P = new Map(), T = { regularseason: [0, 0], postseason: [0, 0] };
        for (const r of rows) { T[r.t][0] += r.n; T[r.t][1] += r.s || 0; const k = r.playerId + ':' + r.season; const o = P.get(k) || P.set(k, {}).get(k); o[r.t] = [r.n, r.s || 0]; }
        const minR = Math.max(0, Number(i.minRegularRax) || 0), PG = Math.max(1, Number(i.minPostGames) || 2);
        if (minR) { for (const [k, o] of P) if (!o.regularseason || o.regularseason[1] < minR) P.delete(k); T.regularseason = [0, 0]; T.postseason = [0, 0]; for (const o of P.values()) for (const t of ['regularseason', 'postseason']) if (o[t]) { T[t][0] += o[t][0]; T[t][1] += o[t][1]; } }
        const ratio = []; for (const o of P.values()) { const R = o.regularseason, Q = o.postseason; if (R && Q && R[0] >= 10 && Q[0] >= PG && R[1] > 0) ratio.push((Q[1] / Q[0]) / (R[1] / R[0])); }
        if (T.postseason[0]) phases = { onlyPlayersWithRegularRax: minR ? `${minR}+ (${P.size} player-seasons)` : undefined, regularSeason: { games: T.regularseason[0], raxPerGame: r2(T.regularseason[1] / T.regularseason[0]) }, postseason: { games: T.postseason[0], raxPerGame: r2(T.postseason[1] / T.postseason[0]) },
          samePlayerPostseasonVsRegular: ratio.length >= 3 ? `${Math.round((med(ratio) - 1) * 100) >= 0 ? '+' : ''}${Math.round((med(ratio) - 1) * 100)}% (median of ${ratio.length} players with ${PG}+ postseason games)` : undefined,
          postseasonHigherFor: ratio.length ? `${Math.round(ratio.filter(x => x > 1).length / ratio.length * 100)}% of those players` : undefined };
      } catch (e) {}
      const order = Object.keys(M).map(Number).sort((a, b) => ((a + 12 - 7) % 12) - ((b + 12 - 7) % 12));   // season order, starting in August
      return out({ sport: SP_NAME[sport], seasons: seas.map(y => seasonName(sport, y) || y), player: id ? (i.name || id) : undefined, phases, playersCounted: players,
        months: order.map(m => ({ month: MON[m], games: M[m].games, raxPerGame: r2(M[m].rax / M[m].games), samePlayerVsOtherMonths: ratios[m] && ratios[m].length >= 5 ? `${Math.round((med(ratios[m]) - 1) * 100)}% (median of ${ratios[m].length} players)` : undefined })),
        note: 'March Madness / playoffs = phases.postseason, not the March month. Same-player comparisons are the fairer answer.', counted: 'Each season\'s top ~300 earners only.' }, 5000);
    }
    if (name === 'season_split') {
      const sport = sp || (SPORTS.includes(i.sport) ? i.sport : null); if (!sport || !OTD_SEAS[sport]) return out({ error: 'No game-by-game data for that sport.' });
      return out(await seasonSplit(db, { sport, seasons: se ? [se] : null, since: seasonOf(sport, i.since), exclude: (Array.isArray(i.exclude) ? i.exclude : i.exclude ? String(i.exclude).split(/[,\s]+/) : []).map(v => seasonOf(sport, v)).filter(Boolean), event: i.event, date: i.date, top: i.top, playerId: id, player: i.name }), 14000, 40);
    }
    if (name === 'top_boosts') {
      const j = await ctx.swaps('boosttop', i.day ? { day: i.day } : {});
      if (j.error) return out(j);
      const S = j.sports || {}, keys = sp ? [sp] : Object.keys(S);
      const lists = Object.fromEntries(keys.filter(k => S[k]).map(k => [SP_NAME[k] || k, (S[k] || []).slice(0, sp ? 15 : 6).map(r => r && r.u ? { ...r, realPlayerLink: r.u } : r)]));
      return out({ day: j.day || i.day || etDay(), lists, note: sp && !S[sp] ? 'No list for that sport that day.' : undefined });
    }
    if (name === 'predictions') {
      const j = await ctx.swaps('predev', {});
      if (j.error) return out(j);
      let g = j.games || []; if (sp) g = g.filter(x => !x.sport || x.sport === sp || x.sp === sp);
      return out({ updated: j.at ? new Date(j.at).toISOString() : null, games: g.slice(0, 12) });
    }
    if (name === 'polls') {
      const j = await ctx.swaps('polls', i.day === 'tomorrow' ? { day: 'tomorrow' } : {});
      return out(j);
    }
    if (name === 'board_offers') {
      const bsp = sp ? BOARD_SP[sp] : null;       const q = String(i.player || '').toLowerCase().trim();
      const rows = ((await db.prepare(`SELECT user, sport, player, rate, season, goal, goal_name, ts FROM offers WHERE 1=1${bsp ? ' AND sport=?' : ''}${q ? ' AND LOWER(player) LIKE ?' : ''}${bsp && se ? (CUR_SEASON[sp] === se ? " AND (season=? OR season IS NULL OR season='')" : ' AND season=?') : ''} ORDER BY rate DESC LIMIT 15`)
        .bind(...[bsp, q ? '%' + q + '%' : null, bsp && se ? boardSeason(sp, se) : null].filter(x => x != null)).all()).results) || [];
      return out({ offers: rows.map(r => ({ by: r.user, sport: r.sport, player: r.player || '(any player)', raxPerRating: r.rate, season: r.season || undefined, goal: r.goal_name || r.goal || undefined, postedDaysAgo: r.ts ? r2((Date.now() - Number(r.ts)) / 86400000) : undefined })),
        note: 'Highest offers first. The Board is public on /board.' });
    }
    if (name === 'level_cost') {
      if (!sp || !se || !id) return out({ error: 'Need sport, season and playerId (use find_player).' });
      const T = { common: 10, uncommon: 30, rare: 80, epic: 180, legendary: 380, 'legendary 1': 380, 'legendary 5': 1180, mystic: 1380, 'mystic 1': 1380, 'mystic 10': 3250, iconic: 3380, 'iconic 1': 3380, 'iconic 10': 10620, 'iconic 20': 40000 };
      const tKey = String(i.target || '').toLowerCase().trim(), target = Number(tKey) > 0 ? Number(tKey) : T[tKey] || (LEVELS.find(l => l[0].toLowerCase() === tKey) || [])[2];
      if (!target) return out({ error: 'Target must be a rarity (Rare, Epic, Legendary, Mystic, Iconic...) or a rating.' });
      const noPacks = sp === 'soccer' || sp === 'ufc';   // FC and UFC have no player packs (Dennis, 2026-12-18)
      const LV = { ...T, ...Object.fromEntries(LEVELS.map(l => [l[0].toLowerCase(), l[2]])) };
      const from = Math.max(0, Number(i.fromRating) || LV[String(i.from || '').toLowerCase().trim()] || 0), need = Math.max(0, target - from);
      const pk = await ctx.rax({ plays: 'player', sport: sp, season: se, playerId: id });
      const avg = Number(pk && pk.avgRating) || null, perPack = avg ? avg * 3 : null, packs = perPack ? Math.ceil(need / perPack) : null;
      const SWAP = 241, lPpd = ppdOf(i.packsPerDay);   // a player pack 200 (the Grind page's 'opening packs yourself'); 241 is a swap (Dennis, 2026-12-19)
      const tierName = Object.entries(T).filter(([k, v]) => v <= target && !/\d/.test(k)).sort((a, b) => b[1] - a[1])[0];
      const tierWord = tierName ? tierName[0][0].toUpperCase() + tierName[0].slice(1) : null, now = Date.now();
      let buy = null;
      if (tierWord) {
        const sold = ((await db.prepare("SELECT rarity, rating, price FROM bulk_results WHERE sport=? AND season=? AND playerId=? AND price IS NOT NULL AND rating >= ? AND endsAt > ? ORDER BY endsAt DESC LIMIT 60").bind(sp, se, id, target * 0.9, now - 30 * 86400000).all()).results) || [];
        const live = ((await db.prepare("SELECT rarity, rating, buyNow, curBid, minBid FROM bulk_listings WHERE sport=? AND season=? AND playerId=? AND rating >= ? AND endsAt > ? AND missAt IS NULL").bind(sp, se, id, target * 0.9, now).all()).results) || [];
        const lp = live.map(r => ({ price: Number(r.buyNow) || Number(r.curBid) || Number(r.minBid), rating: Number(r.rating), rarity: r.rarity })).filter(x => x.price > 0).sort((a, b) => a.price - b.price);
        buy = { recentSales30d: sold.length, medianSalePrice: sold.length ? Math.round(med(sold.map(r => Number(r.price)))) : null, cheapestLiveListing: lp[0] ? { price: Math.round(lp[0].price), rating: r2(lp[0].rating), rarity: lp[0].rarity, buyNow: true } : null };
      }
      const viaPacks = packCost(packs, lPpd), viaSwaps = packs != null ? packs * SWAP : null;
      const buyPrice = buy && (buy.cheapestLiveListing ? buy.cheapestLiveListing.price : buy.medianSalePrice);
      const options = [['opening his packs yourself', viaPacks], ['swaps', viaSwaps], ['buying a finished pass on Bulk', buyPrice]].filter(x => x[1] != null).sort((a, b) => a[1] - b[1]);
      if (noPacks) return out({ player: (pk && pk.player) || i.name, from, target, ratingNeeded: Math.round(need), packs: 'none - FC and UFC players have no player packs on Real, so the pass can only be built by buying cards (Bulk and the marketplace need Real Pro)', buyFinishedOnBulk: typeof buy !== 'undefined' ? buy : undefined });
      return out({ player: pk && pk.player, from, target, ratingNeeded: Math.round(need), avgPlayRating: r2(avg), ratingPerPack: r2(perPack), packsNeeded: packs, poolPlays: pk && pk.plays,
        packsPerDay: lPpd, raxOpeningPacks: viaPacks, costByPacksADay: packs ? [1, 2, 3, 4, 5].map(n => ({ packsADay: n, days: Math.ceil(packs / n), totalRax: packCost(packs, n), raxOnAFullDay: packDayCost(n) })) : undefined, raxBySwaps: viaSwaps, bulkBuy: buy,
        cheapestFirst: options.map(([how, rax]) => ({ how, rax })),
        notes: ['Packs are random - this is the average; real results vary a lot.', PPD_NOTE + ' raxOpeningPacks is at packsPerDay; costByPacksADay has every pace. Swaps ~241 rax each at any pace.', 'Real limits player packs to 5 per player a day per account; swaps get past that because partners open your player.', 'Buying a pass gives a whole pass at that rarity - the rating you already have is not added to it.'] });
    }
    if (name === 'my_passes') {
      if (!ctx.who) return out({ error: 'Not signed in.' });
      const u = await db.prepare('SELECT passes, scannedAt FROM swap_users WHERE LOWER(key)=?').bind(String(ctx.who).toLowerCase()).first();
      if (!u || !u.passes) return out({ scanned: false, note: 'No scan yet - they can tap Scan my account at the top.' });
      let ps = []; try { ps = JSON.parse(u.passes) || []; } catch (e) {}
      if (sp) ps = ps.filter(p => p.sport === sp);
      if (se) ps = ps.filter(p => Number(p.season) === se);
      if (i.player) { const q = String(i.player).toLowerCase(); ps = ps.filter(p => String(p.name || '').toLowerCase().includes(q)); }
      const ageH = u.scannedAt ? (Date.now() - Number(u.scannedAt)) / 3600000 : null;
      const byE = i.sortBy === 'earned', E = p => Number(p.earned);
      ps.sort(byE ? (a, b) => (Number.isFinite(E(b)) ? E(b) : -1) - (Number.isFinite(E(a)) ? E(a) : -1) : (a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
      const totE = ps.reduce((t, p) => t + (Number.isFinite(E(p)) ? E(p) : 0), 0);
      return outAll({ scannedHoursAgo: ageH == null ? null : r2(ageH), stale: ageH == null || ageH > 24, totalPasses: ps.length, sortedBy: byE ? 'rax earned' : 'rating', raxEarnedAllListed: Math.round(totE),
        page: 'Members can sort all their passes by rax earned themselves: /my (Your account) > passes > Sort by > Rax earned.',
        passes: ps.slice(0, Math.max(1, Math.min(60, Number(i.top) || 25))).map(p => ({ player: p.name, sport: SP_NAME[p.sport] || p.sport, season: p.season, team: p.kind === 'team' || undefined, rating: r2(Number(p.rating)), level: p.levelLabel, progress: p.progress, raxEarned: Number.isFinite(E(p)) ? Math.round(E(p)) : null })),
        note: ageH != null && ageH > 24 ? `Their scan is ${Math.round(ageH / 24)} day(s) old - say the numbers may be out of date and to tap Scan my account at the top.` : undefined });
    }
    if (name === 'read_site_page') {
      const { sitePage } = await import('./aikb.js');
      const p = sitePage(i.path); if (!p) return out({ error: 'No such page - pick one from the page index.' });
      return JSON.stringify({ url: p.url, title: p.title, text: p.text });
    }
    if (name === 'player_report') {
      if (!sp || !se || !id) return out({ error: 'No player found by that name - try find_player.' });
      const base = { sport: sp, season: se, playerId: id };
      const [bm, ph, po] = await Promise.all([runAiTool('bulk_market', base, ctx), runAiTool('price_history', base, ctx), runAiTool('pack_odds', base, ctx)]);
      let pj = null; if (['ncaaf', 'nfl', 'nba', 'ncaam', 'nhl'].includes(sp)) { try { const a = JSON.parse(po); pj = await runAiTool('projections', { sport: sp, name: a.player || i.name }, ctx); } catch (e) {} }
      const J = x => { try { return JSON.parse(x); } catch (e) { return x; } };
      return out({ player: (J(po) || {}).player || i.name, sport: SP_NAME[sp], season: se, bulkMarket: J(bm), priceTrend: J(ph), packOdds: J(po), projection: pj ? J(pj) : undefined }, 10000);
    }
    if (name === 'otd_best_adds') {
      if (!ctx.who) return out({ error: 'Not signed in.' });
      /* No sport = every OTD sport in one ranking (Dennis, 2026-12-18: the same question got a different answer each time when
         the bot asked sport by sport and arranged them itself). */
      // packsOnly (Dennis, 2026-12-20): "what players should I start packing daily for OTD" got FC players, who have no packs.
      const osps = (OTD_SEAS[i.sport] ? [i.sport] : Object.keys(OTD_SEAS)).filter(x => OTD_SEAS[i.sport] ? !(i.packsOnly && ['soccer', 'ufc'].includes(x)) : !['soccer', 'ufc'].includes(x)), osp = osps.length === 1 ? osps[0] : null;
      const claims = Number(i.claims) === 2 ? 2 : 3, lvName = String(i.level || 'Legendary 1').trim().toLowerCase();
      const lv = LEVELS.find(l => l[0].toLowerCase() === lvName) || LEVELS.find(l => l[0].toLowerCase().startsWith(lvName)) || LEVELS[4], m = lv[1];
      const g = await ctx.swaps('games', {});
      if (g.error) return out({ error: g.error });
      const { passes, byDay, have } = otdCalendar(g);
      const base = new Map(); for (const [d, l] of byDay) base.set(d, otdDay(l, claims).earned);
      /* Players held below the asked level count as upgrades (2026-12-21: a member with two Iconics was told Drew Rasmussen -
         everyone better was left out because he held them at a low rarity). The gain is over what his pass earns now. */
      const held = new Map(passes.filter(p => p.kind !== 'team').map(p => [p.key || `${p.sport}:${p.season}:${p.id}`, p]));
      const without = (l, key) => l.some(r => r.key === key) ? l.filter(r => r.key !== key) : l;
      const rows = [], cand = new Map(), seasonsChecked = []; let leftOut = 0;
      for (const sp1 of osps) for (const s0 of (se && osp ? [se] : OTD_SEAS[sp1])) {
        // One season, or one team: everyone, not just the top 300 (2026-12-21).
        const j = await ctx.swaps('otdpool', { sport: sp1, season: s0, ...(i.team ? { team: String(i.team) } : {}), ...(se && osp ? { n: 1000 } : {}) }); if (j.error) continue; leftOut = Math.max(leftOut, (Number(j.floor) || 0) * m); seasonsChecked.push(`${SP_NAME[sp1]} ${seasonName(sp1, s0) || s0}`);
        for (const [pid, games] of Object.entries(j.games || {})) {
          const key = `${sp1}:${s0}:${pid}`, own = held.get(key); let ownLv = null;
          if (have.has(key)) { if (i.newOnly || !own || Number(own.rating) >= lv[2]) continue;
            const cap = OTD_LIVE.has(`${sp1}:${s0}`) || lv[3] === 7 ? Infinity : (OTD_CAP[lv[0]] ?? 0); if (cap - (Number(own.earned) || 0) <= 0) continue;
            ownLv = ([...LEVELS].reverse().find(l => Number(own.rating) >= l[2]) || ['General'])[0]; }
          const nm = (j.names || {})[pid] || [], team = nm[1] || '';
          if (i.team && String(team).toUpperCase() !== String(i.team).toUpperCase()) continue;
          const dates = new Map(); for (const [d, r] of games) dates.set(d, (dates.get(d) || []).concat(r));
          let add = 0, ov = 0;
          for (const [d, rs] of dates) { const cur = without(byDay.get(d) || [], key), before = base.get(d) || 0, after = otdDay(cur.concat(rs.map(r => ({ sport: sp1, rax: r * m }))), claims); add += after.earned - before; if (after.total > after.earned) ov++; }
          if (own && add <= 0) continue;
          cand.set(`${sp1}:${s0}:${pid}`, dates);
          rows.push({ player: nm[0] || 'Player ' + pid, sport: SP_NAME[sp1], sp: sp1, team, season: s0, playerId: Number(pid), ...(own ? { youHaveHim: `${ownLv} (${r2(Number(own.rating))} rating) - this is an upgrade`, ownRating: Number(own.rating) || 0 } : {}), addsPerYear: Math.round(add), overlapDays: ov, ownRaxPerYearIgnoringYourPasses: Math.round(games.reduce((a, x) => a + x[1], 0) * m) });
        }
      }
      rows.sort((a, b) => b.addsPerYear - a.addsPerYear); rows.forEach((r, k) => { r.rank = k + 1; });
      // A loadout (Dennis, 2026-12-18): pick the best, put him on the calendar, then look again - so the set works together.
      const want = Math.max(1, Math.min(15, Number(i.count) || 1));
      if (want > 1 && rows.length) {
        const pool = rows.slice(0, 160).map(r => ({ r, dates: cand.get(`${r.sp}:${r.season}:${r.playerId}`) })), picked = [];
        for (let n = 0; n < want && pool.length; n++) {
          let bestK = -1, bestAdd = 0;
          pool.forEach((c, k) => { let add = 0; for (const [d, rs] of c.dates) { const cur = without(byDay.get(d) || [], `${c.r.sp}:${c.r.season}:${c.r.playerId}`), before = base.get(d) || 0; add += otdDay(cur.concat(rs.map(v => ({ sport: c.r.sp, rax: v * m }))), claims).earned - before; } if (add > bestAdd) { bestAdd = add; bestK = k; } });
          if (bestK < 0) break;
          const c = pool.splice(bestK, 1)[0];
          const ck = `${c.r.sp}:${c.r.season}:${c.r.playerId}`;
          for (const [d, rs] of c.dates) { byDay.set(d, without(byDay.get(d) || [], ck).slice()); for (const v of rs) byDay.get(d).push({ sport: c.r.sp, rax: v * m }); base.set(d, otdDay(byDay.get(d), claims).earned); }
          picked.push({ ...c.r, rank: picked.length + 1, addsPerYear: Math.round(bestAdd), aloneWouldAdd: c.r.addsPerYear });
        }
        return out({ sport: osp ? SP_NAME[osp] : 'every OTD sport', level: lv[0] + ' (' + m + 'x)', claimsPerDay: claims, yourPassesCounted: passes.length, loadout: picked.map(({ sp, ...r }) => r), loadoutAddsAYear: picked.reduce((a, x) => a + x.addsPerYear, 0),
          note: 'A loadout built one player at a time on top of the passes from their last scan: each player\'s addsPerYear counts the passes they hold and the players picked before him (aloneWouldAdd = on his own). Same claim rules as the OTD breakdown. Their saved OTD loadouts are not included.' }, 9000);
      }
      const topN = Math.max(1, Math.min(100, Number(i.top) || 12)), lastAdd = (rows[Math.min(topN, rows.length) - 1] || {}).addsPerYear || 0;
      const bestBySport = osp ? undefined : Object.fromEntries(osps.map(x => [SP_NAME[x], (rows.find(r => r.sp === x) || {}).player]).filter(x => x[1]));
      return out({ sport: osp ? SP_NAME[osp] : 'every OTD sport', level: lv[0] + ' (' + m + 'x)', claimsPerDay: claims, yourPassesCounted: passes.length, best: rows.slice(0, topN).map(({ sp, ...r }) => r), bestBySport,
        howToRead: 'Already ranked by addsPerYear = OTD rax a year he would add after claim limits and overlaps with their passes - keep this order and quote this number. youHaveHim = they already hold him lower: say upgrade your X, addsPerYear is the gain over that pass, and price it with level_cost fromRating = ownRating. ownRaxPerYearIgnoringYourPasses is what he earns alone; never call it what he adds. A higher level can change the order: a bigger pass wins claims on days it shares with their passes, so overlaps cost it less.', note: `This is the top ${Math.min(topN, rows.length)} of ${rows.length} players checked, NOT everyone: a player missing here still has a number - get it with otd_add_player.` + (leftOut > lastAdd && !i.team ? ' Low earners past each season\'s top 300 were not ranked.' : '') + ' Saved OTD loadouts not included.' + (passes.length ? '' : ' They have no scanned passes - tell them to tap Scan my account.') }, topN > 12 ? 30000 : 7000, Math.max(15, topN));
    }
    /* A set of players on their own, no account (Dennis, 2026-12-21: "Please do not apply it to my account ... just those 4
       standalone"). Both claim limits every time. */
    if (name === 'otd_group') {
      const ask = (Array.isArray(i.players) ? i.players : []).filter(x => x && x.name).slice(0, 15); if (!ask.length) return out({ error: 'Need the player names.' });
      const { realPlayerUrl: rpuG } = await import('../functions/api/swaps.js'), L = [], missing = [], seenK = new Set();
      for (const x of ask) { const F = await otdFind(ctx, { ...x, level: x.level || i.level }, seasonOf); if (F.error) { missing.push(F); continue; }
        const key = `${F.h.sport}:${F.h.season}:${F.h.playerId}`; if (seenK.has(key)) continue; seenK.add(key); L.push({ ...F, key }); }
      if (!L.length) return out({ error: 'None of those players were found.', notFound: missing });
      const { byDay, allRax, at } = groupScore(L);
      const cnt = {}; for (const l of byDay.values()) cnt[l.length] = (cnt[l.length] || 0) + 1;
      return out({ standalone: "These players only - nothing from anyone's account is counted.", players: L.map(f => ({ player: f.h.player, ...(f.tookAs ? { tookAs: f.tookAs } : {}), realPlayerLink: rpuG(f.h.sport, f.h.playerId, f.h.season), sport: SP_NAME[f.h.sport], season: seasonName(f.h.sport, f.h.season) || f.h.season, level: `${f.lv[0]} (${f.lv[1]}x)`, earnsAloneAYear: Math.round(f.games.reduce((t, v) => t + v[1], 0) * f.lv[1]), dates: f.games.length })),
        ifNothingOverlappedAYear: Math.round(allRax), at2ClaimsADay: at(2), at3ClaimsADay: at(3), datesByHowManyEarn: cnt, ...(missing.length ? { notFound: missing } : {}),
        howToRead: 'Claims: 2 a sport a day; 3 a day = plus one spare claim (any sport). lostToOverlapsAYear is the answer - give both limits.' }, 9000, 20);
    }
    /* The best few to own together, by buyers on the Board (Dennis, 2026-12-22: "the best 3 to grind to iconic that have 0
       other buyers ... how much those 3 would lose because of each other if I only have 2 claims"). */
    if (name === 'otd_best_set') {
      const s1 = sp || i.sport; if (!OTD_SEAS[s1]) return out({ error: 'Pick a sport: ' + Object.keys(OTD_SEAS).join(', ') });
      const lvName = String(i.level || 'Legendary 1').trim().toLowerCase(), lv = LEVELS.find(l => l[0].toLowerCase() === lvName) || LEVELS.find(l => l[0].toLowerCase().startsWith(lvName)); if (!lv) return out({ error: `No level called "${i.level}".` });
      const claims = Number(i.claims) === 2 ? 2 : 3, n = Math.max(1, Math.min(10, Number(i.count) || 3)), filt = i.maxBuyers != null && Number.isFinite(Number(i.maxBuyers)), maxB = Math.max(0, Number(i.maxBuyers) || 0), me = ctx.who ? String(ctx.who).toLowerCase() : '';
      const plain = v => String(v || '').normalize('NFD').replace(/[^a-z0-9]/gi, '').toLowerCase(), skip = new Set((Array.isArray(i.exclude) ? i.exclude : []).map(plain));
      const all = [], unmatched = []; let checked = 0;
      for (const s0 of se ? [se] : OTD_SEAS[s1]) { const j = await ctx.swaps('otdpool', { sport: s1, season: s0 }); if (j.error || !j.games) continue;
        const L = Object.entries(j.games).map(([pid, games]) => ({ pid: Number(pid), nm: (j.names || {})[pid] || [], games })).filter(x => x.nm[0] && x.games.length), B = await buyersOf(db, s1, s0, L.map(x => x.nm[0]), me); unmatched.push(...B.unmatched); checked += L.length;
        for (const x of L) all.push({ key: `${s1}:${s0}:${x.pid}`, sport: s1, h: { sport: s1, season: s0, player: x.nm[0], playerId: x.pid, team: x.nm[1] || '' }, lv, games: x.games, solo: x.games.reduce((t, v) => t + v[1], 0), ...B.of(x.nm[0]) }); }
      if (!all.length) return out({ error: 'No game data saved for that sport and season.' });
      all.sort((a, b) => b.solo - a.solo); all.forEach((x, k) => { x.rk = k + 1; });
      const P = all.filter(x => (!filt || x.buyers <= maxB) && !skip.has(plain(x.h.player)));
      if (P.length < n) return out({ error: `Only ${P.length} players match.`, matching: P.map(x => x.h.player) });
      const R = bestSet(P, n, claims), { allRax, at } = groupScore(R.set), { realPlayerUrl: rpuB } = await import('../functions/api/swaps.js');
      let mine = []; try { const u = me && await db.prepare('SELECT passes FROM swap_users WHERE LOWER(key)=?').bind(me).first(); mine = JSON.parse((u && u.passes) || '[]') || []; } catch (e) {}
      const line = async (x, full) => { const own = mine.find(p => p.kind !== 'team' && p.sport === x.h.sport && Number(p.season) === x.h.season && Number(p.id) === x.h.playerId), o = { player: x.h.player, realPlayerLink: rpuB(x.h.sport, x.h.playerId, x.h.season), season: seasonName(x.h.sport, x.h.season) || x.h.season, otdAYear: Math.round(x.solo * lv[1]), datesHeEarnsOn: x.games.length, placeInSeasonOrPool: x.rk, otherBuyers: x.buyers, ...(x.topRate ? { topOfferRate: x.topRate } : {}), ...(own ? { youHaveHimAt: `${r2(Number(own.rating) || 0)} rating` } : {}) };
        if (full && !['soccer', 'ufc'].includes(x.h.sport)) { let avg = null; try { const pk = await ctx.rax({ plays: 'player', sport: x.h.sport, season: x.h.season, playerId: x.h.playerId }); avg = Number(pk && pk.avgRating) || null; } catch (e) {} const packs = avg ? Math.ceil(Math.max(0, lv[2] - (own ? Number(own.rating) || 0 : 0)) / Math.max(10, avg * 3)) : null; o.packsToBuild = packs; o.raxToBuildAt1PackADay = packCost(packs, 1); if (packs == null) o.packNote = 'No pack history for him, so no cost.'; } return o; };
      const inSet = new Set(R.set.map(x => x.key)), capped = lv[3] !== 7 && !R.set.every(x => OTD_LIVE.has(`${x.h.sport}:${x.h.season}`));
      return out({ picks: await Promise.all(R.set.map(x => line(x, true))), pickedFor: `${claims} claims a day`, level: `${lv[0]} (${lv[1]}x)`, togetherIfNothingOverlappedAYear: Math.round(allRax), at2ClaimsADay: at(2), at3ClaimsADay: at(3),
        nextBest: await Promise.all(P.filter(x => !inSet.has(x.key)).slice(0, 5).map(x => line(x, false))), ...(filt ? { skippedForBuyers: all.filter(x => x.buyers > maxB && x.solo >= R.set[R.set.length - 1].solo).slice(0, 15).map(x => `${x.h.player} (${x.buyers})`) } : {}), playersChecked: checked, playersMatching: P.length,
        ...(unmatched.length ? { offersWithNamesThatMatchNobody: [...new Set(unmatched)].slice(0, 6) } : {}), ...(capped ? { capNote: `Below Iconic a past-season pass stops at ${OTD_CAP[lv[0]]} OTD rax all time; these yearly figures don't stop there.` } : {}),
        howToRead: `${R.proven ? 'Best set: every set that could beat it was checked.' : 'Best set found.'} otdAYear = each alone. lostToOverlapsAYear = lost to each other. claimedAYear = what the set earns.`,
        note: 'otherBuyers leaves out the asker\'s own offers. The asker\'s other passes are not counted.' }, 12000, 20);
    }
    /* One named player's OTD value for this member (Dennis, 2026-12-21: "Iconic Bryan Woo 2026" got "he isn't in the ranking" -
       "all players should be available"). Same calendar and claim rules as otd_best_adds. */
    if (name === 'otd_add_player') {
      if (!ctx.who) return out({ error: 'Not signed in.' });
      const claims = Number(i.claims) === 2 ? 2 : 3, ask = (Array.isArray(i.players) ? i.players : []).filter(x => x && x.name).slice(0, 8);
      if (!ask.length) return out({ error: 'Need at least one player name.' });
      const g = await ctx.swaps('games', {}); if (g.error) return out({ error: g.error });
      const { passes, byDay } = otdCalendar(g), { realPlayerUrl: rpuA } = await import('../functions/api/swaps.js');
      const sum = cal => { let t = 0; for (const l of cal.values()) t += otdDay(l, claims).earned; return t; };
      const now = sum(byDay), rows = [], found = [];
      // The calendar with one player put on it at a level (his own current pass taken off first).
      const put = (cal, f) => { const c = new Map([...cal].map(([d, l]) => [d, l.filter(r => r.key !== f.key)])); for (const [d, r] of f.games) { if (!c.has(d)) c.set(d, []); c.get(d).push({ sport: f.sport, rax: r * f.m, key: f.key }); } return c; };
      for (const x of ask) {
        const F = await otdFind(ctx, x, seasonOf); if (F.error) { rows.push(F); continue; } const { h, lv, games, tookAs } = F;
        const key = `${h.sport}:${h.season}:${h.playerId}`, own = passes.find(p => p.kind !== 'team' && (p.key || `${p.sport}:${p.season}:${p.id}`) === key), f = { key, sport: h.sport, games, m: lv[1] };
        const cal = put(byDay, f); let claimed = 0, lostRax = 0, lostDays = 0, sharedDays = 0;
        for (const l of cal.values()) { const w = otdWins(l, claims); l.forEach((r, k) => { if (r.key !== key) return; if (l.length > 1) sharedDays++; if (w.has(k)) claimed += r.rax; else { lostRax += r.rax; lostDays++; } }); }
        const total = sum(cal), without = sum(new Map([...byDay].map(([d, l]) => [d, l.filter(r => r.key !== key)])));
        const live = OTD_LIVE.has(`${h.sport}:${h.season}`), cap = live || lv[3] === 7 ? null : OTD_CAP[lv[0]];
        found.push(f);
        rows.push({ player: h.player, ...(tookAs ? { tookAs } : {}), realPlayerLink: rpuA(h.sport, h.playerId, h.season), sport: SP_NAME[h.sport], team: h.team, season: seasonName(h.sport, h.season) || h.season, level: `${lv[0]} (${lv[1]}x)`,
          increaseAYear: Math.round(total - now), otdNowAYear: Math.round(now), newOtdAYear: Math.round(total), increasePct: now > 0 ? Math.round((total - now) / now * 1000) / 10 : null,
          breakdown: { heEarnsAloneAYear: Math.round(claimed + lostRax), datesHeEarnsOn: games.length, datesSharedWithYourPasses: sharedDays, hisClaimsLost: { days: lostDays, rax: Math.round(lostRax) }, pushedOffYourOtherPasses: Math.max(0, Math.round(claimed - (total - without))) },
          ...(own ? { youAlreadyOwnHim: { rating: own.rating, givesNowAYear: Math.round(now - without), note: 'increaseAYear is the gain over the pass they have now.' } } : {}),
          ...(cap != null ? { allTimeOtdCapAtThisLevel: cap, capNote: `Finished season: a ${lv[0]} pass stops earning OTD after ${cap} rax in total${own && Number(own.earned) ? ` (theirs has earned ${Math.round(Number(own.earned))})` : ''}.` } : {}),
          ...(live ? { seasonNote: 'Season still going: only the dates played so far count, so this grows.' } : {}) });
      }
      let together; if (found.length > 1) { let c = byDay; for (const f of found) c = put(c, f); together = Math.round(sum(c) - now); }
      return out({ claimsPerDay: claims, yourPassesCounted: passes.length, players: rows, ...(together != null ? { allTogetherIncreaseAYear: together } : {}), ...(g.pending ? { stillLoading: `${g.pending} of their seasons are still being read - the numbers can move a little; ask again in a minute.` } : {}),
        howToRead: 'increaseAYear is the answer: what their yearly OTD goes up by after claim limits, overlaps and lost claims = heEarnsAlone - hisClaimsLost - pushedOffYourOtherPasses' + ' (- what their own pass of him gives now).' + (passes.length ? '' : ' They have no scanned passes - tell them to tap Scan my account; until then this is him alone.') }, 9000);
    }
    if (name === 'otd_breakdown') {
      if (!ctx.who) return out({ error: 'Not signed in.' });
      const { otdBreakdown } = await import('./otdplan.js');
      return outAll(await otdBreakdown(ctx, i), 9000);
    }
    if (name === 'otd_best_loadout') {
      if (!ctx.who) return out({ error: 'Not signed in.' });
      const j = await ctx.swaps('otdvsbest', { id: `${i.sport && i.sport !== 'soccer' ? i.sport : 'all'}_${i.level === 'Legendary' ? 'l1' : 'i1'}` });
      if (j.scan === 'missing') return out({ error: 'No scanned passes yet - tap Scan my account first.' }); if (j.error) return out(j);
      const nm = p => ({ player: p.name, sport: SP_NAME[p.sport] || p.sport, seasonName: seasonName(p.sport, p.season) || String(p.season) });
      return out({ loadout: `${i.sport && i.sport !== 'all' ? SP_NAME[i.sport] || i.sport : 'Combined'}, ${j.level}, ${j.size} players`, loadoutAloneAYear: j.bestTotal, yourOtdNowAYear: j.now, yourOtdWithAllOfThemAYear: j.after, youHave: `${j.own} of ${j.size}`, alreadyThere: j.done, costToFinish: j.cost, packsToFinish: j.packs,
        order: j.steps.slice(0, 16).map((s, n) => ({ n: n + 1, ...nm(s), from: s.from || 'not owned', to: s.to, packs: s.packs, cost: s.cost, addsAYear: s.adds })), moreSteps: Math.max(0, j.steps.length - 16) || undefined,
        yours: j.players.filter(p => p.own).map(p => ({ ...nm(p), level: p.level, rating: p.rating, ratingNeeded: p.need })), notOwned: j.players.filter(p => !p.own).map(p => `${p.name} (${SP_NAME[p.sport] || p.sport} ${seasonName(p.sport, p.season) || p.season})`),
        howToRead: 'order is already the best order: most extra OTD rax a year per rax of packs first, each step counting the ones before it and every pass they hold. Keep it. Costs are packs at 200, one a day. The same table is on /otd under Prebuilt.' }, 12000);
    }
    if (name === 'otd_upgrade_plan') {
      if (!ctx.who) return out({ error: 'Not signed in.' });
      const { otdUpgradePlan } = await import('./otdplan.js');
      const r = await otdUpgradePlan(ctx, i);
      if (r.picks) r.picks = r.picks.slice(0, 20).map(x => ({ ...x, sport: SP_NAME[x.sport] || x.sport }));
      return out(r, 9000);
    }
    if (name === 'bulk_grind') {
      // bulk.html's salesBook / rarThresholds / grindRow - keep in step with the page.
      const j = await ctx.swaps('bulklist', {}); if (j.error) return out(j);
      const { realPlayerUrl: rpuG } = await import('../functions/api/swaps.js');
      let G = await grindRows(j, i, sp, rpuG), widened = null;
      /* Nobody with enough sales in the week (2027-01-01: "best epic resells in CFB" came back empty): a month, then fewer sales, and the answer says so. */
      if (!G.rowsOut.length && !i._all && i.minSales == null) for (const w of [{ days: 30 }, { days: 30, minSales: 25 }, { days: 30, minSales: 10 }]) { G = await grindRows(j, { ...i, ...w }, sp, rpuG);
        if (G.rowsOut.length) { widened = `Nobody had 75+ sales in the last week, so this is the last 30 days with ${w.minSales || 75}+ sales - say so in one short line.`; break; } }
      const { rowsOut, way, WAYS, pc, ppd, days, want, rarT, seasonsWant, minSales, minAt, minPlays } = G;
      const top = Math.max(1, Math.min(i._all ? 300 : 50, Number(i.top) || 10));   // _all: the Best to pack page re-ranks by packs a day itself
      /* Per day and per week (Dennis, 2026-12-20: it assumed a whole Rare built for every player every day): packsPerDay
         packs of each player a day (default 1, Real allows 5), so one build takes packs / packsPerDay whole days; its cost follows the doubling pack prices (2026-12-21), so per day is an average. Worked out
         here, totals too, so the answer never does the arithmetic. */
      const shown = rowsOut.slice(0, top).map(r => { const b = r.best; if (!b || !b.packs) return r; const days = Math.ceil(b.packs / ppd);
        return { ...r, pace: { packsPerDay: ppd, daysPerBuild: days, costPerDay: Math.round(b.cost / days), costPerWeek: Math.round(b.cost / days * 7),
          profitPerDay: Math.round(b.profit / days), profitPerWeek: Math.round(b.profit / days * 7), buildsPerWeek: Math.round(7 / days * 10) / 10 } }; });
      const T = shown.reduce((a, r) => { const p = r.pace; if (p) { a.costPerDay += p.costPerDay; a.costPerWeek += p.costPerWeek; a.profitPerDay += p.profitPerDay; a.profitPerWeek += p.profitPerWeek; } return a; }, { costPerDay: 0, costPerWeek: 0, profitPerDay: 0, profitPerWeek: 0 });
      return out({ ranked: rowsOut.length, ...(widened ? { widened } : {}), pace: `${ppd} pack${ppd > 1 ? 's' : ''} of each player a day - each row's pace and the totals below assume that`, totalsForListed: { players: shown.length, ...T }, seasons: seasonsWant === 'past' ? 'past seasons only (OTD passes)' : seasonsWant === 'current' ? 'current seasons only' : seasonsWant, packs: way === 'self' ? `${WAYS[way][0]}. ${PPD_NOTE}` : `${WAYS[way][0]}, ${pc} rax a pack`, salesWindowDays: days, profitAt: want === 'best' ? 'best of Rare, Epic, Legendary' : want, rarityStartsAt: rarT, top: shown,
        rules: { minSalesInWindow: minSales, minSalesAtRarity: minAt, minPlays }, note: "Only players with enough sales to trust the price. A rarity with 5+ sales of its own is priced from those sales; otherwise from his average rax per rating over all his sales (priceFrom says which). Profit = sale price x 0.9 for Real's cut, minus pack cost." }, i._all ? 400000 : top > 15 ? 60000 : 9000, i._all ? 300 : top > 15 ? 50 : 15);
    }
    if (name === 'my_pass_values') {
      if (!ctx.who) return out({ error: 'Not signed in.' });
      // bulk.html's salesBook + worth(book, r, loose) - keep in step with the page's "Your passes" tab.
      const j = await ctx.swaps('bulklist', {}); if (j.error) return out(j);
      const days = Number(i.days) === 7 ? 7 : 30, a = Date.now() - days * 86400000;
      const SOLD = r => r.price != null && /sold|buy now|last seen bid/.test(r.how || ''), kOf = r => `${r.sport}:${r.season}:${r.playerId}`, tierOf = r => String(r.rarity || r.label || '').trim().split(/\s+/)[0].toLowerCase();
      const pct = (arr, q) => { if (!arr.length) return null; const x = arr.slice().sort((p, q2) => p - q2); return x[Math.min(x.length - 1, Math.floor(x.length * q))]; };
      const by = new Map(), byRar = new Map();
      for (const r of j.ended || []) { if (r.endsAt < a) continue; const k = kOf(r), o = by.get(k) || by.set(k, { k, sport: r.sport, season: r.season, sold: [] }).get(k);
        if (SOLD(r)) { o.sold.push(r); if (r.rating) { const rk = `${r.sport}:${r.season}:${r.rarity}`; (byRar.get(rk) || byRar.set(rk, []).get(rk)).push(r.price / r.rating); } } }
      for (const o of by.values()) { const r0 = o.sold.filter(x => x.rating).map(x => x.price / x.rating), m0 = med(r0); o.clean = o.sold.filter(x => !(r0.length >= 5 && m0 && x.rating && (x.price / x.rating > 2 * m0 || x.price / x.rating < 0.5 * m0))); }
      const byTier = new Map(), mkTier = new Map();
      for (const o of by.values()) for (const x of o.clean) if (x.rating) { const tk = o.k + '|' + tierOf(x); (byTier.get(tk) || byTier.set(tk, []).get(tk)).push(x.price / x.rating); const mk = `${o.sport}:${o.season}|${tierOf(x)}`; (mkTier.get(mk) || mkTier.set(mk, []).get(mk)).push(x.price / x.rating); }
      const worth = r => {
        const t = byTier.get(kOf(r) + '|' + tierOf(r));
        if (t && t.length >= 5 && r.rating) return { v: med(t) * r.rating, lo: pct(t, .25) * r.rating, n: t.length, basis: 'his sales at this rarity' };
        const own = t && t.length && r.rating ? { v: med(t) * r.rating, lo: Math.min(...t) * r.rating, n: t.length, basis: 'his sales at this rarity, few' } : null;
        const alt = (() => {
        if (r.rating) { const tr = tierOf(r), mkT = mkTier.get(`${r.sport}:${r.season}|${tr}`), ests = [];
          if (mkT && mkT.length >= 5) for (const [k, L] of byTier) { const [pk, ot] = k.split('|'); if (pk !== kOf(r) || ot === tr || L.length < 3) continue; const mkO = mkTier.get(`${r.sport}:${r.season}|${ot}`); if (!mkO || mkO.length < 5) continue; const f = med(mkT) / med(mkO); ests.push([med(L) * f, pct(L, .25) * f, L.length]); }
          if (ests.length) { const n = ests.reduce((x, e) => x + e[2], 0); return { v: ests.reduce((x, e) => x + e[0] * e[2], 0) / n * r.rating, lo: ests.reduce((x, e) => x + e[1] * e[2], 0) / n * r.rating, n, basis: 'estimated from his other rarities' }; } }
        const rr = byRar.get(`${r.sport}:${r.season}:${r.rarity || r.label}`);
        if (rr && rr.length >= 8 && r.rating) return { v: med(rr) * r.rating, lo: pct(rr, .25) * r.rating, n: rr.length, basis: 'rough: no sales of him, rarity average' };
          return null; })();
        // One odd sale (2026-12-18, Pollard Iconic 1 at 184k from one sale at 5x the market): same rule as the page.
        if (own && alt && own.n < 2 && (own.v > 2.5 * alt.v || own.v * 2.5 < alt.v)) return { ...alt, basis: alt.basis + ' (his one sale at this rarity looked out of line)' };
        if (own) return own; if (alt) return alt;
        return null; };
      let mine = (j.mine || []).map(r => ({ ...r, rarity: r.label }));
      if (!mine.length) return out({ error: 'No scanned passes at Rare or above - tap Scan my account first.' });
      if (sp) mine = mine.filter(r => r.sport === sp); if (se) mine = mine.filter(r => Number(r.season) === se);
      if (i.rarity) mine = mine.filter(r => String(r.label || '').toLowerCase().startsWith(String(i.rarity).toLowerCase()));
      const valued = [], noValue = [];
      for (const r of mine) { const w = worth(r); if (w) valued.push({ player: r.name, sport: SP_NAME[r.sport] || r.sport, season: r.season, level: r.label, rating: r2(Number(r.rating)), worth: Math.round(w.v), quickSale: Math.round(w.lo), raxPerPoint: r2(w.v / r.rating), sales: w.n, basis: w.basis }); else noValue.push(`${r.name} ${seasonName(r.sport, r.season) || r.season}`); }
      const byPoint = i.sortBy !== 'total'; valued.sort((x, y) => byPoint ? y.raxPerPoint - x.raxPerPoint : y.worth - x.worth);
      const top = Math.max(1, Math.min(50, Number(i.top) || 20));
      return outAll({ passesChecked: mine.length, valued: valued.length, salesWindowDays: days, sortedBy: byPoint ? 'rax per point' : 'total value', passes: valued.slice(0, top), totalWorth: valued.reduce((x, y) => x + y.worth, 0), noSalesToValue: noValue.slice(0, 12), noSalesCount: noValue.length,
        note: "Value = median Bulk sale per rating point for that player, season and rarity x the pass's rating (quickSale = a lower-quarter price). 'his sales at this rarity' (5+) is solid; 'few', 'estimated' and 'rough' are less sure - say so. Rax per point is usually higher at higher rarities, so compare passes of the same rarity when it matters. NBA/CBB seasons are named by the year they end (2026 = 2025-26). Same valuation as the Bulk page's Your passes tab." });
    }
    if (name === 'read_real_docs') {
      const { realDocPage } = await import('./realdocs.js');
      const p = await realDocPage(env, i.path); if (!p) return out({ error: 'No such page - pick one from the index.' });
      return JSON.stringify({ title: p.title, url: p.url, text: p.text });
    }
    return out({ error: 'Unknown tool.' });
  } catch (e) { return out({ error: 'That lookup failed: ' + String(e.message || e).slice(0, 120) }); }
}
