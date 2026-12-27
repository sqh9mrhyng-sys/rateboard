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
/* Rax Wrapped, second version (Dennis, 2026-12-25: "just passes from the current season that can actually be calculated ...
   total OTD evaluation, total swaps on site, total amount of days on site"). Real only gives each pass one running total, so
   a pass from an older season can't be split by year. A current-season pass has only ever earned this season, so its total
   IS the season's. UFC is left out: Real keeps every UFC year under one season. */
export const WRAP_SEASON = { mlb: 2026, nfl: 2026, ncaaf: 2026, golf: 2026, wnba: 2026, nhl: 2026, nba: 2027, ncaam: 2027, soccer: 2026 };
const num = v => Number(v) || 0;
export function wrapUp(all, ctx = {}) {
  const P = (all || []).filter(p => p && p.name && Number(p.season) === WRAP_SEASON[p.sport]), by = {};
  const card = p => ({ name: p.name, sport: SP_NAME[p.sport] || p.sport, team: p.kind === 'team' || undefined, earned: Math.round(num(p.earned)), rating: Math.round(num(p.rating) * 10) / 10, tier: tierOf(num(p.rating)),
    // What the picture needs: Real's photo key, its tint, the rarity's own color.
    id: num(p.id), sp: p.sport, av: p.kind === 'team' ? undefined : p.av || undefined, tint: p.tcol || undefined, col: /^#[0-9a-f]{3,8}$/i.test(String(p.color || '')) ? p.color : undefined, tm: p.tm || undefined,
    // The card itself, as Your account draws it: Real's background, rarity, level, season, position, serial, age, and the pass's page (its graphic).
    bg: p.bg || undefined, ra: p.rarity != null ? num(p.rarity) : undefined, lv: p.levelLabel || undefined, sd: p.sd || undefined, pos: p.pos || undefined, sn: p.sn ?? undefined, cr: p.cr || undefined,
    h: p.passId && ctx.routeId ? ctx.routeId([18, 0, 0, Number(p.passId)]) : undefined, logo: p.kind === 'team' && ctx.logo ? ctx.logo(p) || undefined : undefined });
  let total = 0; for (const p of P) { const e = Math.max(0, num(p.earned)); total += e; const s = by[p.sport] = by[p.sport] || { sport: SP_NAME[p.sport], rax: 0, passes: 0, best: null }; s.rax += e; s.passes++; if (e > 0 && (!s.best || e > num(s.best.earned))) s.best = p; }
  const sports = Object.values(by).filter(s => s.rax > 0).map(s => ({ ...s, rax: Math.round(s.rax), share: Math.round(s.rax / total * 100), best: card(s.best) })).sort((a, b) => b.rax - a.rax);
  return { passes: P.length, held: (all || []).length, total: Math.round(total), sports, top: P.filter(p => num(p.earned) > 0).sort((a, b) => num(b.earned) - num(a.earned)).slice(0, 5).map(card),
    more: P.filter(p => num(p.earned) > 0 && p.kind !== 'team').sort((a, b) => num(b.earned) - num(a.earned)).slice(5, 13).map(card) };
}
/* Days on the site: how many, the longest run in a row, and which ones (their own days only). */
export function daysUp(list, since, today) {
  const D = [...new Set(list)].sort(), nx = d => new Date(Date.parse(d + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);
  let run = 0, best = 0, prev = null; for (const d of D) { run = prev && nx(prev) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  return { n: D.length, streak: best, since, today, on: D };
}
let SITE = { at: 0, n: 0, first: null };
export async function wrapped(ctx, opt = {}) {
  const m = await mine(ctx); if (!m.scannedAt || !m.passes.length) return { scan: 'missing' };
  return kept(ctx, 'wrapped_v6', m.scannedAt, 24 * 3600000, opt, async () => {
    const o = { name: m.name, ...wrapUp(m.passes, ctx) }, db = ctx.db;
    // Photos for passes scanned before the scan kept Real's photo key: the site's own list of them.
    { const L = [...o.top, ...o.more, ...o.sports.map(s => s.best)].filter(c => !c.team && !c.av && c.id);
      for (const c of L) { try { const r = await db.prepare('SELECT av FROM player_av WHERE sport=? AND id=?').bind(c.sp, c.id).first(); if (r && r.av) c.av = r.av; } catch (e) { break; } } }
    // College players Real has no photo for: ESPN's.
    { const L = [...o.top, ...o.more, ...o.sports.map(s => s.best)].filter(c => !c.team && !c.av && c.sp === 'ncaaf' && c.id); if (L.length && ctx.heads) try { const F = await ctx.heads(L.map(c => ({ id: c.id, name: c.name }))); for (const c of L) if (F.get(c.id)) c.eh = F.get(c.id); } catch (e) {} }
    const now = Date.now(), one = async (sql, ...b) => { try { return await db.prepare(sql).bind(...b).first(); } catch (e) { return null; } };
    try { const b = await otdBreakdown(ctx, { byDay: true });
      if (b && !b.error && b.otdRaxAYear > 0) { const S = Object.entries(b.bySport || {}).map(([sport, v]) => ({ sport, rax: v.raxAYear })).filter(x => x.rax > 0).sort((x, y) => y.rax - x.rax);
        o.otd = { year: Math.round(b.otdRaxAYear), months: b.byMonth, sports: S.slice(0, 4), top: (b.topEarners || [])[0] || null, emptyDays: b.emptyDaysAYear, passes: b.passesCounted, days: b.byDay }; }
      else if (b && b.error) o.partial = true; } catch (e) { o.partial = true; }
    // Swaps: the same count as the Swap leaderboard (told to both sides, not called off, already due).
    const LIVE = "dueAt < ?1 AND status NOT IN ('cancelled','cancelling')";
    const sw = await one(`SELECT COUNT(*) AS n FROM swap_matches WHERE ${LIVE} AND ((a=?2 AND (warnA IS NOT NULL OR doneA IS NOT NULL)) OR (b=?2 AND (warnB IS NOT NULL OR doneB IS NOT NULL)))`, now, ctx.who);
    const s1 = await one(`SELECT COUNT(*) AS n FROM swap_160 WHERE dueAt < ?1 AND status <> 'cancelled' AND kind IS NULL AND ((buyer=?2 AND warnB IS NOT NULL) OR (seller=?2 AND warnS IS NOT NULL))`, now, ctx.who);
    // The same for everyone, so counted once every 10 minutes.
    if (Date.now() - SITE.at > 600000) { const a = await one(`SELECT COUNT(*) AS n FROM swap_matches WHERE ${LIVE} AND (warnA IS NOT NULL OR doneA IS NOT NULL OR warnB IS NOT NULL OR doneB IS NOT NULL)`, now), f = await one('SELECT MIN(day) AS d FROM user_days'); if (a) SITE = { at: Date.now(), n: num(a.n), first: (f && f.d) || null }; }
    const all = { n: SITE.n };
    o.swaps = { n: num(sw && sw.n), s160: num(s1 && s1.n), site: num(all && all.n) };
    try { const first = { d: SITE.first }, l = ((await db.prepare('SELECT DISTINCT day FROM user_days WHERE LOWER(key)=?').bind(String(ctx.who).toLowerCase()).all()).results) || [];
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date()); if (l.length) o.days = daysUp(l.map(r => String(r.day)), first && first.d, today);
      const u = await one('SELECT created FROM users WHERE LOWER(key)=?', String(ctx.who).toLowerCase()); if (u && num(u.created) > 0) o.joined = num(u.created); } catch (e) {}
    return o;
  });
}
