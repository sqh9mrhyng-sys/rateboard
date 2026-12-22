/* Account check-up on Your account (Dennis, 2026-12-21: survey request, 5 members asked for "personal account advice -
   what to buy, weakest sport, rank my account"). Read-only and for the signed-in member only: it runs the Ask bot's own
   lookups (lib/aitools.js) and the OTD breakdown (lib/otdplan.js) on their last scan and boils them down to a few lines.
   No new math here beyond picking and sorting what those already return. Kept 10 minutes per member (and per scan). */
import { runAiTool, LEVELS, seasonName } from './aitools.js';
import { otdBreakdown } from './otdplan.js';

const STALE_H = 72;            // a scan older than 3 days gets the "Scan my account" prompt instead
const TTL_MS = 10 * 60000;     // cached per member for 10 minutes (and dropped when a new scan lands)
const SCORE_DAYS = 30, SCORE_MIN = 10;   // the percentile needs 10+ members who ran a check-up in the last 30 days
const SP_NAME = { nba: 'NBA', ncaam: 'CBB', nfl: 'NFL', ncaaf: 'CFB', nhl: 'NHL', mlb: 'MLB', wnba: 'WNBA', golf: 'Golf', soccer: 'FC', ufc: 'UFC' };
const SP_CODE = Object.fromEntries(Object.entries(SP_NAME).map(([k, v]) => [v, k]));
const NO_PACKS = new Set(['soccer', 'ufc']);
// Where each rarity starts (the first level of each tier in the bot's ladder): Common 10 ... Iconic 3,380.
const TIERS = []; for (const l of LEVELS) if (!TIERS.some(t => t.tier === l[3])) TIERS.push({ tier: l[3], name: l[0].replace(/ \d+$/, ''), at: l[2] });
const INFLIGHT = new Map();
const J = s => { try { return JSON.parse(s); } catch (e) { return null; } };
const parse = s => { try { return JSON.parse(s) || []; } catch (e) { return []; } };

export async function accountCheckup(ctx, opt = {}) {
  const { env, db, who } = ctx, me = String(who || '').toLowerCase();
  if (!me) return { error: 'Sign in first.' };
  const u = await db.prepare('SELECT passes, scannedAt FROM swap_users WHERE key=?').bind(who).first().catch(() => null);
  const scannedAt = u && Number(u.scannedAt) || null;
  if (!u || !u.passes || !scannedAt) return { scan: 'missing' };
  const ageH = (Date.now() - scannedAt) / 3600000;
  if (ageH > STALE_H) return { scan: 'stale', scannedAt };
  const K = 'checkup_v1_' + me;
  if (!opt.fresh) { const c = J(await env.RATEBOARD_KV.get(K)); if (c && c.scannedAt === scannedAt && Date.now() - c.at < TTL_MS) return { ...c, cached: true }; }
  // One build at a time per member (a double tap shares it).
  if (INFLIGHT.has(me)) return INFLIGHT.get(me);
  const run = build(ctx, u, scannedAt).then(async out => { try { await env.RATEBOARD_KV.put(K, JSON.stringify(out), { expirationTtl: 3600 }); } catch (e) {} return out; })
    .finally(() => INFLIGHT.delete(me));
  INFLIGHT.set(me, run);
  return run;
}

async function build(ctx, u, scannedAt) {
  const { db, who } = ctx, me = String(who).toLowerCase(), t0 = Date.now();
  // The same lookup asked twice in one check-up ('games' by the breakdown and the best adds) is read once.
  const memo = new Map(), c2 = { ...ctx, swaps: (op, p) => { const k = op + JSON.stringify(p || {}); if (!memo.has(k)) memo.set(k, ctx.swaps(op, p)); return memo.get(k); } };
  const passes = parse(u.passes), keyOf = p => p.key || `${p.sport}:${p.season}:${p.id}`;
  const out = { scan: 'ok', scannedAt, at: Date.now() };
  let pro = null; try { const pr = await db.prepare('SELECT pro FROM swap_pro WHERE key=?').bind(who).first(); if (pr) pro = !!pr.pro; } catch (e) {}
  out.pro = pro;

  // 1. Weakest and strongest OTD sport (the OTD breakdown's rax a year by sport, after claim limits and caps).
  let bd = null;
  try { bd = await otdBreakdown(c2, { perPass: true });
    if (bd.error) out.otd = { error: bd.error };
    else { const S = Object.entries(bd.bySport || {}).map(([sport, v]) => ({ sport, raxAYear: v.raxAYear, share: v.share, daysNoneUsed: v.daysNoneUsed, daysOneUsed: v.daysOneUsed }));
      // bySport comes sorted lowest first.
      out.otd = { raxAYear: bd.otdRaxAYear, sports: S.length, weakest: S.length > 1 ? S[0] : null, strongest: S.length ? S[S.length - 1] : null, weakestMonths: bd.weakestMonths }; } }
  catch (e) { out.otd = { error: 'Could not work out your OTD just now.' }; }

  // 2. Passes closest to their next rarity: the nearest by share of the tier left, then priced with level_cost (packs at his average).
  try { const cand = [];
    for (const p of passes) { if (p.kind === 'team' || NO_PACKS.has(p.sport) || p.id == null) continue; const r = Number(p.rating) || 0;
      const nx = TIERS.find(t => t.at > r); if (!nx) continue; const cur = [...TIERS].reverse().find(t => t.at <= r);
      const from = cur ? cur.at : 0, need = nx.at - r; cand.push({ p, r, now: cur ? cur.name : 'General', next: nx.name, target: nx.at, need, left: need / (nx.at - from) }); }
    cand.sort((a, b) => a.left - b.left || a.need - b.need);
    const short = cand.slice(0, 10);
    for (let i = 0; i < short.length; i += 5) await Promise.all(short.slice(i, i + 5).map(async x => {
      const lc = J(await runAiTool('level_cost', { sport: x.p.sport, season: String(x.p.season), playerId: Number(x.p.id), fromRating: x.r, target: String(x.target) }, c2)) || {};
      x.packs = Number.isFinite(lc.packsNeeded) ? lc.packsNeeded : null; x.rax = Number.isFinite(lc.raxOpeningPacks) ? lc.raxOpeningPacks : null; }));
    short.sort((a, b) => (a.packs ?? 1e9) - (b.packs ?? 1e9) || a.need - b.need);
    out.next = short.slice(0, 5).map(x => ({ name: x.p.name, sport: SP_NAME[x.p.sport] || x.p.sport, season: x.p.season, seasonName: seasonName(x.p.sport, x.p.season) || String(x.p.season),
      rating: Math.round(x.r * 10) / 10, now: x.now, next: x.next, need: Math.round(x.need * 10) / 10, packs: x.packs, rax: x.rax })); }
  catch (e) { out.next = { error: 'Could not price your next rarities just now.' }; }

  /* 3. Low earners worth thinking about selling: past-season passes (OTD passes) whose OTD claims a year are small next to
     their Bulk value (my_pass_values, the Bulk page's valuation). Only passes valued from his own sales; the current season
     is left out (those earn from games, not OTD). Shown as "consider selling", never "sell now". */
  try { const v = J(await runAiTool('my_pass_values', { sortBy: 'total', top: 50 }, c2)) || J(await runAiTool('my_pass_values', { sortBy: 'total', top: 25 }, c2));
    if (!v || v.error) out.sell = { error: (v && v.error) || 'Bulk values are not available just now.' };
    else if (!bd || bd.error || !bd.perPass) out.sell = { error: 'Needs your OTD breakdown, which did not load.' };
    else { const byName = new Map(); for (const p of passes) if (p.kind !== 'team') byName.set(`${SP_NAME[p.sport] || p.sport}|${p.season}|${String(p.name || '').toLowerCase()}`, p);
      const rows = [];
      for (const x of v.passes || []) { if (/^rough/.test(String(x.basis || ''))) continue;
        const p = byName.get(`${x.sport}|${x.season}|${String(x.player || '').toLowerCase()}`); if (!p) continue;
        const pp = bd.perPass[keyOf(p)]; if (!pp || pp.live || !pp.games) continue;
        const claimed = Number(pp.claimed) || 0, qs = Number(x.quickSale) || 0;
        // Ten years or more of OTD claims to make what a quick sale brings, and at least 300 rax at stake.
        if (qs < 300 || claimed * 10 >= qs) continue;
        rows.push({ name: x.player, sport: x.sport, season: x.season, seasonName: x.seasonName || String(x.season), level: x.level, rating: x.rating, claimed, worth: x.worth, quickSale: qs, sales: x.sales,
          thin: !/^his sales at this rarity$/.test(String(x.basis || '')) || undefined, why: pp.capped ? 'cap' : claimed <= 0 ? 'never' : 'low' }); }
      rows.sort((a, b) => (b.quickSale - b.claimed * 10) - (a.quickSale - a.claimed * 10));
      out.sell = { rows: rows.slice(0, 5), checked: v.passesChecked, valued: v.valued }; } }
  catch (e) { out.sell = { error: 'Bulk values are not available just now.' }; }

  // 4. Top 3 next adds for OTD that can be packed (packsOnly leaves out FC and UFC), built to work together, priced to Legendary.
  try { const a = J(await runAiTool('otd_best_adds', { packsOnly: true, count: 3 }, c2)) || {};
    if (a.error) out.adds = { error: a.error };
    else { const L = (a.loadout || []).slice(0, 3);
      out.adds = { level: a.level, rows: await Promise.all(L.map(async r => { const sp = SP_CODE[r.sport] || r.sport;
        const lc = J(await runAiTool('level_cost', { sport: sp, season: String(r.season), playerId: Number(r.playerId), fromRating: Number(r.ownRating) || 0, target: 'Legendary' }, c2)) || {};
        return { name: r.player, sport: r.sport, team: r.team || null, season: r.season, seasonName: r.seasonName || seasonName(sp, r.season) || String(r.season), addsPerYear: r.addsPerYear, upgrade: r.youHaveHim ? true : undefined,
          packs: Number.isFinite(lc.packsNeeded) ? lc.packsNeeded : null, rax: Number.isFinite(lc.raxOpeningPacks) ? lc.raxOpeningPacks : null }; })) }; } }
  catch (e) { out.adds = { error: 'Could not rank new players just now.' }; }

  /* 5. Account score: where their OTD rax a year sits among members who ran a check-up in the last 30 days (counts only,
     no names). Each check-up saves just that one number for its member; nothing here reads anyone else's passes. */
  try { if (out.otd && Number.isFinite(out.otd.raxAYear)) {
      await db.prepare('CREATE TABLE IF NOT EXISTS checkup_scores (key TEXT PRIMARY KEY, otd INTEGER, at INTEGER)').run();
      await db.prepare('INSERT INTO checkup_scores (key, otd, at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET otd=excluded.otd, at=excluded.at').bind(me, Math.round(out.otd.raxAYear), Date.now()).run();
      const r = await db.prepare('SELECT COUNT(*) AS n, SUM(CASE WHEN otd < ? THEN 1 ELSE 0 END) AS below FROM checkup_scores WHERE at > ? AND key <> ?').bind(Math.round(out.otd.raxAYear), Date.now() - SCORE_DAYS * 86400000, me).first();
      const n = Number(r && r.n) || 0, below = Number(r && r.below) || 0;
      out.score = n >= SCORE_MIN ? { pct: Math.round(below / n * 100), ahead: below, others: n, days: SCORE_DAYS } : { others: n, need: SCORE_MIN, days: SCORE_DAYS }; } }
  catch (e) {}
  out.ms = Date.now() - t0;
  return out;
}
