/* "Who should I grind next?" (Home and the OTD page) and Rax Wrapped (/wrapped) - Dennis, 2026-12-25: the most asked for
   survey request (20 members) and his Christmas extra. Read-only, for the signed-in member, from their own last scan.
   The ranking is the Ask bot's own lookup (otd_best_adds) and the OTD total is the OTD breakdown's, so the numbers match
   those pages. Kept per member and per scan. */
import { runAiTool, LEVELS, seasonName } from './aitools.js';
import { otdBreakdown } from './otdplan.js';

const SP_NAME = { nba: 'NBA', ncaam: 'CBB', nfl: 'NFL', ncaaf: 'CFB', nhl: 'NHL', mlb: 'MLB', wnba: 'WNBA', golf: 'Golf', soccer: 'FC', ufc: 'UFC' };
const SP_CODE = Object.fromEntries(Object.entries(SP_NAME).map(([k, v]) => [v, k]));
const TIERS = []; for (const l of LEVELS) if (!TIERS.some(t => t.tier === l[3])) TIERS.push({ tier: l[3], name: l[0].replace(/ \d+$/, ''), at: l[2] });
const J = s => { try { return JSON.parse(s); } catch (e) { return null; } };
const INFLIGHT = new Map();
async function mine(ctx) {
  const u = await ctx.db.prepare('SELECT passes, scannedAt, rsUser FROM swap_users WHERE key=?').bind(ctx.who).first().catch(() => null);
  const passes = (u && J(u.passes)) || [];
  return { passes, scannedAt: (u && Number(u.scannedAt)) || null, name: (u && u.rsUser) || ctx.who };
}
async function kept(ctx, kind, scannedAt, ttl, opt, build) {
  const fresh = opt && opt.fresh;
  const K = `${kind}_${String(ctx.who).toLowerCase()}`;
  if (!fresh) { const c = J(await ctx.env.RATEBOARD_KV.get(K)); if (c && c.scannedAt === scannedAt && Date.now() - c.at < ttl) return c; }
  if (opt && opt.peek) return { need: true };   // Home asks this first, so nothing heavy runs until the member taps
  if (INFLIGHT.has(K)) return INFLIGHT.get(K);
  const run = (async () => { const o = { scannedAt, at: Date.now(), ...(await build()) }; if (!o.error && !o.partial) try { await ctx.env.RATEBOARD_KV.put(K, JSON.stringify(o), { expirationTtl: Math.round(ttl / 1000) + 600 }); } catch (e) {} return o; })().finally(() => INFLIGHT.delete(K));
  INFLIGHT.set(K, run); return run;
}

/* The 5 players who add the most OTD rax a year to this account at Legendary, each counted on top of the ones above him,
   with what it takes to get there by opening his packs. A price that didn't load leaves the player in (packs: null), and that
   answer isn't kept, so the next look asks again. */
export async function grindNext(ctx, opt = {}) {
  const m = await mine(ctx); if (!m.scannedAt || !m.passes.length) return { scan: 'missing' };
  return kept(ctx, 'grindnext_v1', m.scannedAt, 6 * 3600000, opt, async () => {
    const a = J(await runAiTool('otd_best_adds', { packsOnly: true, count: 9 }, ctx)) || {};
    if (a.error || !a.loadout) return { error: a.error || 'Could not rank players just now.' };
    const rows = [];
    for (let i = 0; i < a.loadout.length && rows.length < 5; i += 3) {
      const part = await Promise.all(a.loadout.slice(i, i + 3).map(async r => { const sp = SP_CODE[r.sport] || r.sport;
        const lc = J(await runAiTool('level_cost', { sport: sp, season: String(r.season), playerId: Number(r.playerId), fromRating: Number(r.ownRating) || 0, target: 'Legendary' }, ctx)) || {};
        return { id: Number(r.playerId), sp, name: r.player, sport: r.sport, team: r.team || null, season: r.season, seasonName: r.seasonName || seasonName(sp, r.season) || String(r.season), adds: r.addsPerYear, overlap: r.overlapDays,
          own: r.youHaveHim ? Math.round((Number(r.ownRating) || 0) * 10) / 10 : null, packs: Number.isFinite(lc.packsNeeded) ? lc.packsNeeded : null, rax: Number.isFinite(lc.raxOpeningPacks) ? lc.raxOpeningPacks : null }; }));
      for (const x of part) if (x.adds > 0 && x.packs !== 0 && rows.length < 5) rows.push(x);
    }
    return { level: 'Legendary', rows, ...(rows.some(x => x.packs == null) ? { partial: true } : {}) };
  });
}

const tierOf = r => { let t = null; for (const x of TIERS) if (r >= x.at) t = x; return t ? t.name : 'General'; };
/* What the passes say on their own (no lookups), exported for the test. `earned` is the rax Real shows on each pass: all it
   has made since the member got it, not one year's. */
export function wrapUp(passes) {
  const P = passes.filter(p => p && p.name), num = v => Number(v) || 0, bySp = {}, tiers = {};
  let total = 0; for (const p of P) { const e = Math.max(0, num(p.earned)); total += e; const s = bySp[p.sport] = bySp[p.sport] || { sport: SP_NAME[p.sport] || p.sport, rax: 0, passes: 0 }; s.rax += e; s.passes++; const t = tierOf(num(p.rating)); tiers[t] = (tiers[t] || 0) + 1; }
  const card = p => ({ name: p.name, sport: SP_NAME[p.sport] || p.sport, season: p.sd || seasonName(p.sport, p.season) || String(p.season), team: p.kind === 'team' || undefined, earned: Math.round(num(p.earned)), rating: Math.round(num(p.rating) * 10) / 10, tier: tierOf(num(p.rating)) });
  const sports = Object.values(bySp).map(s => ({ ...s, rax: Math.round(s.rax), share: total > 0 ? Math.round(s.rax / total * 100) : 0 })).sort((a, b) => b.rax - a.rax || b.passes - a.passes);
  const rated = P.filter(p => num(p.rating) > 0).sort((a, b) => num(b.rating) - num(a.rating));
  const old = P.filter(p => num(p.cr) > 0).sort((a, b) => p2(a) - p2(b)); function p2(p) { return num(p.cr); }
  return { passes: P.length, players: P.filter(p => p.kind !== 'team').length, teams: P.filter(p => p.kind === 'team').length, total: Math.round(total), sports,
    top: P.filter(p => num(p.earned) > 0).sort((a, b) => num(b.earned) - num(a.earned)).slice(0, 5).map(card), best: rated[0] ? card(rated[0]) : null,
    tiers: [...TIERS].reverse().filter(t => tiers[t.name]).map(t => ({ name: t.name, n: tiers[t.name] })), oldest: old[0] ? { ...card(old[0]), at: num(old[0].cr) } : null };
}
export async function wrapped(ctx, opt = {}) {
  const m = await mine(ctx); if (!m.scannedAt || !m.passes.length) return { scan: 'missing' };
  return kept(ctx, 'wrapped_v1', m.scannedAt, 6 * 3600000, opt, async () => {
    const o = { name: m.name, ...wrapUp(m.passes) };
    try { const b = await otdBreakdown(ctx, {}); if (b && !b.error && Number.isFinite(b.otdRaxAYear)) o.otd = Math.round(b.otdRaxAYear); } catch (e) {}
    try { const r = await ctx.db.prepare(`SELECT COUNT(*) AS n FROM swap_matches WHERE (a=?1 OR b=?1) AND dueAt < ?2 AND status IN ('warned','sent')`).bind(ctx.who, Date.now()).first(); if (r && r.n) o.swaps = Number(r.n); } catch (e) {}
    return o;
  });
}
