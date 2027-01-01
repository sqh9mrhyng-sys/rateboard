/* Pass comparison (Projections) and My passes (Best to pack), 2026-12-31. Members asked for both: which pass to buy, and which of
   their own to pack to Legendary. Every figure comes from the saved projections, pack data and game log; nothing here calls Real. */
import { legPlan, LEG_RATING } from './aitools.js';
export const LEG_SPORTS = ['nfl', 'ncaaf', 'nba', 'ncaam', 'nhl'];   // projections and player packs
export const PACK_MIN = 10;   // Real gives a player his own pack at 10 plays
const r1 = v => Math.round(v * 10) / 10;

/* His regular-season games as rax, counted the way the projections count them (projBuild in swaps.js): a blank on a game Real has
   paid his teammates for is a 0, a game he didn't play is left out, CFB games from December at their base rate. */
export async function playedRax(db, sp, se, pid) {
  const rows = ((await db.prepare(`SELECT gameId, team, day, rax, min, (stats IS NULL) AS ns FROM gamelog WHERE sport=? AND season=? AND playerId=? AND (seasonType IS NULL OR seasonType='regularseason')`).bind(sp, Number(se), Number(pid)).all()).results) || [];
  const out = [];
  for (const x of rows) {
    if (x.rax == null) { const p = await db.prepare('SELECT 1 AS y FROM gamelog WHERE sport=? AND season=? AND gameId=? AND team=? AND rax IS NOT NULL LIMIT 1').bind(sp, Number(se), x.gameId, x.team).first(); if (!p) continue; x.rax = 0; }
    if ((sp === 'nba' || sp === 'ncaam') && x.min != null && !(Number(x.min) > 0)) continue;
    if ((sp === 'nfl' || sp === 'ncaaf') && Number(x.ns) === 1 && !(Number(x.rax) > 0)) continue;
    out.push(sp === 'ncaaf' && String(x.day) >= '2026-12-01' ? Number(x.rax) / 2 : Number(x.rax));
  }
  return out;
}
/* Good and bad case: the average of his best quarter and his worst quarter of games this season. Under 8 games a quarter is one game,
   which says nothing, so there is none. */
export const CASE_MIN = 8;
export function goodBad(games) {
  if (!games || games.length < CASE_MIN) return null;
  const g = games.slice().sort((a, b) => a - b), q = Math.max(2, Math.round(g.length / 4)), avg = a => a.reduce((t, v) => t + v, 0) / a.length, all = avg(g);
  return { n: g.length, q, low: r1(avg(g.slice(0, q))), high: r1(avg(g.slice(-q))), all: r1(all), lowX: all > 0 ? avg(g.slice(0, q)) / all : 0, highX: all > 0 ? avg(g.slice(-q)) / all : 0 };
}
// Safer: even the bad case earns the packs back, and nothing says he'll miss games. Otherwise riskier, with the first reason that applies.
export function riskOf({ left, packs, profit, bad, flags }) {
  if (packs == null) return null;
  if (!(left > 0)) return { risky: true, why: 'No regular-season games left to earn the packs back.' };
  if (!(profit > 0)) return { risky: true, why: 'The packs cost more than he is projected to earn.' };
  const f = (flags || []).find(x => /injured|^out|suspen|doubtful|questionable|day-to-day|^missed/i.test(x));
  if (f) return { risky: true, why: `He may miss games: ${String(f).split(' - ')[0].replace(/^./, c => c.toLowerCase())}.` };
  if (bad == null) return { risky: true, why: 'Too few games this season to judge.' };
  if (!(bad > 0)) return { risky: true, why: 'Games like his worst ones wouldn\'t earn the packs back.' };
  return { risky: false, why: 'Even games like his worst ones earn the packs back.' };
}
/* One pass. row = his line on Projections, games = his games left (projDetail), card = [plays, average card], rating = what the member's own pass has. */
export function compareOne({ row, games, card, past, rating }) {
  const left = Number(row.l) || 0, avg = card && card[0] >= PACK_MIN ? card[1] : null, at = (pg, from = 0) => legPlan(pg, left, avg, from);
  const now = at(row.pg), c = goodBad(past), won = (games || []).filter(g => g.counted !== false), f = won.length ? won.reduce((t, g) => t + g.f, 0) / won.length : null;
  const good = c && now.cost != null ? Math.round(now.leg * c.highX - now.cost) : null, bad = c && now.cost != null ? Math.round(now.leg * c.lowX - now.cost) : null;
  const out = { n: row.n, t: row.t, p: row.p, f: row.f, r: row.r, gp: row.gp, a: row.a, pg: row.pg, l: left, pr: row.pr,
    sched: f == null ? null : { pct: Math.round((f - 1) * 100), home: won.filter(g => g.h === 'home').length, n: won.length }, plays: card ? card[0] : 0,
    packs: now.packs, cost: now.cost, leg: Math.round(now.leg), profit: now.profit, good, bad, past: c && { n: c.n, q: c.q, low: c.low, high: c.high } };
  if (rating != null) { const m = at(row.pg, rating); out.mine = { rating, done: rating >= LEG_RATING, packs: m.packs, cost: m.cost, profit: m.profit }; }
  out.risk = riskOf({ left, packs: now.packs, profit: now.profit, bad, flags: row.f });
  return out;
}
/* My passes: a member's current-season passes under Legendary, by the profit of packing each one on from the rating it has. byId = the
   projections by player, info = pack data by player, avgOf = the average card Season profit used, where it has one. */
export function myPasses({ passes, sp, se, byId, info, avgOf }) {
  const rows = [], skip = { done: 0, over: 0, noProj: 0, noPack: 0 }; let have = 0;
  for (const p of passes || []) {
    if (!p || p.sport !== sp || Number(p.season) !== Number(se) || p.kind === 'team' || p.id == null) continue;
    have++; const rating = Math.max(0, Number(p.rating) || 0), r = byId.get(Number(p.id)), c = (info || {})[p.id];
    if (rating >= LEG_RATING) { skip.done++; continue; }
    if (!r) { skip.noProj++; continue; }
    if (!(r.l > 0)) { skip.over++; continue; }
    const avg = c && c[0] >= PACK_MIN ? (avgOf && avgOf(Number(p.id))) || c[1] : null; if (!avg) { skip.noPack++; continue; }
    const m = legPlan(r.pg, r.l, avg, rating);
    rows.push({ player: r.n, team: r.t || '', playerId: Number(p.id), rating, level: p.levelLabel || 'General', target: 'Legendary', upgrade: true, packs: m.packs, cost: m.cost, profit: m.profit, perGame: r.pg, gamesLeft: r.l, value: Math.round(m.leg), avgCard: avg });
  }
  rows.sort((a, b) => b.profit - a.profit);
  return { rows, have, skip };
}
