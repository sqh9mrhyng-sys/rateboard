/* OTD upgrade plan for the AI helper (Dennis, 2026-12-18: "If I want to upgrade my OTD the most it should assume my
   current collection, not a specific pass"). The same planner as the OTD breakdown page's "Make my plan"
   (otd-breakdown.html: scoreDay, scanAll, passOptions, plan - keep in step): with a budget, buy the level-up that
   returns the most per rax spent, put it on the calendar, look again, until the money runs out.
   The page re-scores every date for every option; on the server that's too slow for a 1,000-pass collection, so each
   date keeps its sports' top claims and an option only swaps one pass's value in - the same answer, far fewer steps. */

const LEVELS = [['Common', 2, 10, 1], ['Uncommon', 3, 30, 2], ['Rare', 4, 80, 3], ['Epic', 10, 180, 4], ['Legendary 1', 25, 380, 5], ['Legendary 2', 28, 520, 5], ['Legendary 3', 32, 720, 5], ['Legendary 4', 35, 1000, 5], ['Legendary 5', 40, 1180, 5],
  ['Mystic 1', 75, 1380, 6], ['Mystic 2', 79, 1560, 6], ['Mystic 3', 83, 1760, 6], ['Mystic 4', 87, 1980, 6], ['Mystic 5', 91, 2220, 6], ['Mystic 6', 95, 2480, 6], ['Mystic 7', 98, 2760, 6], ['Mystic 8', 101, 3000, 6], ['Mystic 9', 103, 3180, 6], ['Mystic 10', 105, 3250, 6],
  ['Iconic 1', 150, 3380, 7], ['Iconic 2', 153, 3820, 7], ['Iconic 3', 156, 4320, 7], ['Iconic 4', 159, 4920, 7], ['Iconic 5', 163, 5620, 7], ['Iconic 6', 167, 6420, 7], ['Iconic 7', 171, 7320, 7], ['Iconic 8', 175, 8320, 7], ['Iconic 9', 180, 9420, 7], ['Iconic 10', 185, 10620, 7],
  ['Iconic 11', 190, 12000, 7], ['Iconic 12', 196, 13600, 7], ['Iconic 13', 202, 15400, 7], ['Iconic 14', 208, 17500, 7], ['Iconic 15', 214, 19900, 7], ['Iconic 16', 220, 22700, 7], ['Iconic 17', 226, 26000, 7], ['Iconic 18', 233, 29000, 7], ['Iconic 19', 240, 34500, 7], ['Iconic 20', 250, 40000, 7]];
const TEAM_LEVELS = [['Common', 1.2, 30, 1], ['Uncommon', 1.4, 90, 2], ['Rare', 1.6, 240, 3], ['Epic', 2, 540, 4], ['Legendary', 2.5, 1140, 5], ['Mystic', 4, 4140, 6], ['Iconic', 6, 10140, 7]];
const CAP = { 'General': 0, 'Common': 1000, 'Uncommon': 1500, 'Rare': 2000, 'Epic': 5000, 'Legendary 1': 12500, 'Legendary 2': 14000, 'Legendary 3': 16000, 'Legendary 4': 17500, 'Legendary 5': 20000,
  'Mystic 1': 37500, 'Mystic 2': 39500, 'Mystic 3': 41500, 'Mystic 4': 43500, 'Mystic 5': 45500, 'Mystic 6': 47500, 'Mystic 7': 49000, 'Mystic 8': 50500, 'Mystic 9': 51500, 'Mystic 10': 52500 };
const TEAM_CAP = { 0: 0, 1: 1500, 2: 2500, 3: 4000, 4: 6000, 5: 12000, 6: 24000, 7: 128000 };
const LIVE = new Set(['nba:2027', 'ncaam:2027', 'nfl:2026', 'ncaaf:2026', 'nhl:2026']);
const NO_PACKS = new Set(['soccer', 'ufc']);
const isTeam = p => p && p.kind === 'team' && p.sport !== 'ufc';
const ladderOf = p => isTeam(p) ? TEAM_LEVELS : LEVELS;
function capOf(p, k) {
  if (LIVE.has(`${p.sport}:${p.season}`)) return Infinity;
  const L = ladderOf(p), name = k < 0 ? 'General' : L[k][0], tier = k < 0 ? 0 : L[k][3];
  if (isTeam(p)) return TEAM_CAP[tier] ?? 0;
  if (tier === 7) return Infinity;
  return CAP[name] ?? 0;
}
const levelIdx = (r, p) => { let k = -1; ladderOf(p).forEach((l, i) => { if (Number(r) >= l[2]) k = i; }); return k; };
const lvName = (p, k) => k < 0 ? 'General' : ladderOf(p)[k][0];

// Pack data per sport-season (average play rating and plays per player), kept 12 hours in memory.
const PACKMEM = new Map();
async function packData(ctx, pair) {
  const c = PACKMEM.get(pair); if (c && Date.now() - c.at < 12 * 3600e3) return c.rows;
  const [sp, se] = pair.split(':');
  const d = await ctx.rax({ plays: 'board', seasons: pair, min: 0, sport: sp, season: se });
  const rows = {}; for (const r of (d && d.rows) || []) if (r.avgRating != null) rows[r.playerId] = [Number(r.avgRating), Number(r.plays ?? r.allPlays) || 0];
  if (d && !d.error) PACKMEM.set(pair, { at: Date.now(), rows });
  return rows;
}

export async function otdUpgradePlan(ctx, opt = {}) {
  /* No budget said = the best 12 moves in order (2026-12-25: "what's the best order to level" had no budget to give). FC and
     UFC stay out unless that sport is asked for, as on the OTD page: they have no packs, and their Board prices are so low
     they took every spot ("it's stuck on FC"). */
  const open = !(Number(opt.budget) > 0), only = opt.sport ? String(opt.sport) : '', maxSteps = open ? 12 : 40;
  const budget = open ? 1e12 : Number(opt.budget), claims = Number(opt.claims) === 2 ? 2 : 3, price = [200, 241, 271, 415].includes(Number(opt.packPrice)) ? Number(opt.packPrice) : 200;
  const months = [1, 3, 6, 12, 24].includes(Number(opt.months)) ? Number(opt.months) : 12, minTier = opt.minTier ? String(opt.minTier) : '';
  const g = await ctx.swaps('games', {}); if (g.error) return { error: g.error };
  const P = (g.passes || []).filter(p => p.sport !== 'ufc').map(p => ({ ...p, key: p.key || `${p.sport}:${p.season}:${p.id}` })), G = g.games || {};
  if (!P.length) return { error: 'No scanned passes - tap Scan my account first.' };
  // Pack data for the seasons that can be upgraded (past seasons with packs).
  const PACK = {}, PLAYS = {};
  const pairs = [...new Set(P.filter(p => !LIVE.has(`${p.sport}:${p.season}`) && !NO_PACKS.has(p.sport) && !isTeam(p)).map(p => `${p.sport}:${p.season}`))];
  for (const pr of pairs) { const rows = await packData(ctx, pr); const [sp, se] = pr.split(':'); for (const [id, v] of Object.entries(rows)) { PACK[`${sp}:${se}:${id}`] = v[0]; PLAYS[`${sp}:${se}:${id}`] = v[1]; } }
  // FC: priced from the Board's offers, as on the page.
  const MKT = {}; try { const fc = (((await ctx.db.prepare("SELECT player, rate FROM offers WHERE UPPER(sport)='FC' AND rate > 0").all()).results) || []);
    const nn = n => String(n || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
    for (const o of fc) { const k = nn(o.player); MKT[k] = Math.max(MKT[k] || 0, Number(o.rate)); } const all = fc.map(o => Number(o.rate)).sort((a, b) => a - b); if (all.length) MKT['*fc'] = all[Math.floor(all.length / 2)];
    P.forEach(p => { if (p.sport === 'soccer') p.ppr = MKT[nn(p.name)] ?? MKT['*fc'] ?? null; }); } catch (e) {}
  // The window: how many times each MM-DD falls in the next N months.
  const counts = new Map(); { const from = new Date(), to = new Date(from); to.setMonth(to.getMonth() + months);
    for (const t = new Date(from.getFullYear(), from.getMonth(), from.getDate()); t < to; t.setDate(t.getDate() + 1)) { const k = String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); counts.set(k, (counts.get(k) || 0) + 1); } }
  // Each pass's level, multiplier, cap room and games.
  P.forEach(p => { p.lv = levelIdx(p.rating, p); p.capLeft = capOf(p, p.lv) - (Number(p.earned) || 0); p.mult = p.capLeft <= 0 ? 0 : (Number(p.mult) || (p.lv >= 0 ? ladderOf(p)[p.lv][1] : 1)); p.games = G[p.key] || []; });
  const byDay = new Map(); P.forEach((p, i) => { for (const [d, rax] of p.games) { if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push({ i, sport: p.sport, base: rax }); } });
  const passDays = P.map(p => [...new Set(p.games.map(x => x[0]))]);
  const passDayBase = P.map(p => { const m = new Map(); for (const [d, rax] of p.games) { if (!m.has(d)) m.set(d, []); m.get(d).push(rax); } return m; });

  // One day, as the page scores it: two per sport, then (3 claims) the best leftover.
  function dayState(d) {
    const by = new Map(); for (const r of byDay.get(d) || []) { const v = r.base * P[r.i].mult; if (!by.has(r.sport)) by.set(r.sport, []); by.get(r.sport).push({ i: r.i, v }); }
    const S = new Map(); let top2 = 0, thirds = [];
    for (const [s, a] of by) { a.sort((x, y) => y.v - x.v); const t2 = (a[0] ? a[0].v : 0) + (a[1] ? a[1].v : 0), th = a[2] || null; S.set(s, { a, t2, th }); top2 += t2; if (th) thirds.push({ s, v: th.v, i: th.i }); }
    thirds.sort((x, y) => y.v - x.v);
    const spare = claims >= 3 && thirds[0] ? thirds[0] : null;
    const won = new Map();   // pass -> rax claimed that day
    for (const { a } of S.values()) for (const e of a.slice(0, 2)) won.set(e.i, (won.get(e.i) || 0) + e.v);
    if (spare) won.set(spare.i, (won.get(spare.i) || 0) + spare.v);
    return { S, top2, thirds, earned: top2 + (spare ? spare.v : 0), won };
  }
  // The same day with pass i at multiplier m: { earned, own }.
  function dayWith(st, d, i, m) {
    const p = P[i], s = p.sport, cur = st.S.get(s), mine = passDayBase[i].get(d).map(b => ({ i, v: b * m }));
    const rest = []; if (cur) for (const e of cur.a) { if (e.i !== i) { rest.push(e); if (rest.length === 3) break; } }
    const a = rest.concat(mine).sort((x, y) => y.v - x.v);
    const t2 = (a[0] ? a[0].v : 0) + (a[1] ? a[1].v : 0), th = a[2] || null;
    let own = 0; for (const e of a.slice(0, 2)) if (e.i === i) own += e.v;
    let spareV = 0;
    if (claims >= 3) { const other = st.thirds.find(x => x.s !== s); const best = th && (!other || th.v >= other.v) ? th : other; if (best) { spareV = best.v; if (best === th && th.i === i) own += th.v; } }
    return { earned: st.top2 - (cur ? cur.t2 : 0) + t2 + spareV, own };
  }
  function scan() { const states = new Map(), per = P.map(() => 0); let total = 0; for (const d of byDay.keys()) { const st = dayState(d); states.set(d, st); total += st.earned; for (const [i, v] of st.won) per[i] += v; } return { states, per, total }; }
  const tierOk = (p, k) => { if (!minTier) return true; const L = ladderOf(p), first = L.findIndex(x => String(x[0]).startsWith(minTier)); return first >= 0 && k >= first; };
  function options(i, sc) {
    const p = P[i]; if (only ? p.sport !== only : NO_PACKS.has(p.sport)) return [];
    if (!p.games.length || LIVE.has(`${p.sport}:${p.season}`) || p.earned == null || !Number.isFinite(Number(p.earned))) return [];
    if (!isTeam(p) && !NO_PACKS.has(p.sport) && (PLAYS[p.key] || 0) < 10) return [];
    const avg = PACK[p.key], perPack = Math.max(10, (Number(avg) || 0) * 3);   // as on the page: no pack data -> 10 rating a pack
    const rating = Number(p.rating) || 0, earned = Number(p.earned) || 0, left0 = Math.max(0, capOf(p, p.lv) - earned), own0 = sc.per[i];
    const days = passDays[i], base = days.reduce((a, d) => a + sc.states.get(d).earned, 0), L = ladderOf(p), out = [];
    for (let k = Math.max(0, p.lv + 1); k < L.length; k++) {
      // The next 8 levels, and the first level of every higher rarity (2026-12-21: a target of Iconic skipped every pass under Mystic 3).
      if (k >= p.lv + 9 && L[k][3] === L[k - 1][3]) continue;
      const m = L[k][1]; let own1 = 0, whole = 0, raw = 0, wsum = 0;
      for (const d of days) { const st = sc.states.get(d), r = dayWith(st, d, i, m); whole += r.earned; own1 += r.own; const dd = r.earned - st.earned; raw += dd; wsum += dd * (counts.get(d) || 0); }
      const left1 = Math.max(0, capOf(p, k) - earned); if (left1 <= 0) continue;
      const others = (whole - base) - (own1 - own0), gain = Math.min(own1, left1) - Math.min(own0, left0) + others;
      const life = left1 === Infinity ? Infinity : left1 - left0, need = Math.max(0, L[k][2] - rating);
      const packs = NO_PACKS.has(p.sport) ? null : Math.ceil(need / perPack), cost = NO_PACKS.has(p.sport) ? (p.ppr != null ? Math.round(need * p.ppr) : null) : packs * price;
      const wx = Math.min(raw > 0 ? gain * wsum / raw : 0, life), profit = cost == null ? null : wx - cost;
      if (gain > 0) out.push({ i, k, gain, need, packs, cost, profit, noPack: !NO_PACKS.has(p.sport) && avg == null });
    }
    return out;
  }
  const start = scan().total, picks = []; let left = budget;
  for (let step = 0; step < maxSteps; step++) {
    const sc = scan(); let best = null;
    // A short pause every few dozen passes: a big collection takes seconds, and the site keeps serving everyone meanwhile.
    for (let i = 0; i < P.length; i++) { if (i % 40 === 39) await new Promise(r => setImmediate(r)); const p = P[i];
      for (const o of options(i, sc)) { if (o.cost == null || o.cost <= 0 || o.cost > left || !(o.profit > 0) || !tierOk(p, o.k)) continue; const v = o.profit / o.cost; if (!best || v > best.v) best = { ...o, v }; } }
    if (!best) break;
    const p = P[best.i];
    picks.push({ pass: `${p.name}${isTeam(p) ? ' (team)' : ''}`, sport: p.sport, season: p.season, from: lvName(p, p.lv), to: lvName(p, best.k), ratingNeeded: Math.round(best.need), packs: best.packs, cost: Math.round(best.cost), packCountIsRough: best.noPack || undefined, extraOtdRaxAYear: Math.round(best.gain), profitInWindow: Math.round(best.profit) });
    left -= best.cost; p.lv = best.k; p.rating = Math.max(Number(p.rating) || 0, ladderOf(p)[best.k][2]); p.capLeft = capOf(p, best.k) - (Number(p.earned) || 0); p.mult = p.capLeft <= 0 ? 0 : ladderOf(p)[best.k][1];
  }
  const after = scan().total, noEarn = P.filter(p => !LIVE.has(`${p.sport}:${p.season}`) && (p.earned == null || !Number.isFinite(Number(p.earned)))).length;
  const fcOut = !only && P.some(p => NO_PACKS.has(p.sport));
  return { budget: open ? 'none given: the best 12 moves in order' : budget, spent: Math.round(budget - left), leftOver: open ? undefined : Math.round(left), ...(fcOut ? { leftOut: 'FC and UFC passes: no packs, only bought. Still counted in the totals. Pass sport soccer to plan those.' } : {}), claimsPerDay: claims, packPrice: price, windowMonths: months, otdRaxAYear: { now: Math.round(start), after: Math.round(after) }, picks,
    passesCounted: P.length, passesWithoutEarned: noEarn || undefined,
    note: 'Bought in this order - each pick already counts the ones before it. Costs are packs at their average rating x the pack price (FC from Board offers). Profit = extra OTD rax in the window minus cost. Live seasons get no advice. Same planner as the OTD breakdown page.' + (noEarn ? ' Some passes have no earned figure and get no advice - a new scan fixes that.' : '') };
}

/* Where an OTD calendar is weakest (Dennis, 2026-12-18: "It should have ability to check my breakdown to see where it's
   weakest"). Same claim rules as the planner and the OTD breakdown page: two claims a sport a day, then the best leftover. */
export async function otdBreakdown(ctx, opt = {}) {
  const claims = Number(opt.claims) === 2 ? 2 : 3;
  const g = await ctx.swaps('games', {}); if (g.error) return { error: g.error };
  const P = (g.passes || []).filter(p => p.sport !== 'ufc').map(p => ({ ...p, key: p.key || `${p.sport}:${p.season}:${p.id}` })), G = g.games || {};
  if (!P.length) return { error: 'No scanned passes - tap Scan my account first.' };
  P.forEach(p => { p.lv = levelIdx(p.rating, p); p.capLeft = capOf(p, p.lv) - (Number(p.earned) || 0); p.mult = p.capLeft <= 0 ? 0 : (Number(p.mult) || (p.lv >= 0 ? ladderOf(p)[p.lv][1] : 1)); p.games = G[p.key] || []; });
  const byDay = new Map(); P.forEach((p, i) => { for (const [d, rax] of p.games) { if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push({ i, sport: p.sport, v: rax * p.mult }); } });
  const sports = [...new Set(P.map(p => p.sport))], per = P.map(() => 0), bySport = {}, byMonth = Array(12).fill(0), slots = {};
  sports.forEach(s => { bySport[s] = 0; slots[s] = { daysBothClaimsUsed: 0, daysOneUsed: 0, daysNoneUsed: 0 }; });
  let total = 0, emptyDays = 0; const days = [];
  for (let m = 1; m <= 12; m++) for (let d = 1; d <= new Date(2024, m, 0).getDate(); d++) {
    const k = String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'), list = (byDay.get(k) || []).filter(r => r.v > 0);
    const by = new Map(); for (const r of list) { if (!by.has(r.sport)) by.set(r.sport, []); by.get(r.sport).push(r); }
    let earned = 0; const thirds = [];
    for (const s of sports) { const a = (by.get(s) || []).sort((x, y) => y.v - x.v); const n = Math.min(2, a.length);
      slots[s][n === 2 ? 'daysBothClaimsUsed' : n === 1 ? 'daysOneUsed' : 'daysNoneUsed']++;
      for (const e of a.slice(0, 2)) { earned += e.v; per[e.i] += e.v; bySport[s] += e.v; } if (a[2]) thirds.push(a[2]); }
    if (claims >= 3 && thirds.length) { thirds.sort((x, y) => y.v - x.v); const t = thirds[0]; earned += t.v; per[t.i] += t.v; bySport[t.sport] += t.v; }
    total += earned; byMonth[m - 1] += earned; if (!earned) emptyDays++; days.push(Math.round(earned));
  }
  const SPN = { nba: 'NBA', ncaam: 'CBB', nfl: 'NFL', ncaaf: 'CFB', nhl: 'NHL', mlb: 'MLB', wnba: 'WNBA', golf: 'Golf', soccer: 'FC' };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const nm = p => `${p.name}${isTeam(p) ? ' (team)' : ''}`;
  const withGames = P.map((p, i) => ({ p, i, raw: p.games.reduce((a, x) => a + x[1] * (p.mult || 0), 0) })).filter(x => x.p.games.length);
  const contributes = withGames.filter(x => per[x.i] > 0).sort((a, b) => per[b.i] - per[a.i]);
  const neverWin = withGames.filter(x => per[x.i] <= 0 && x.p.mult > 0).sort((a, b) => b.raw - a.raw);
  const capped = P.filter(p => p.capLeft <= 0 && p.games.length);
  const r0 = n => Math.round(n);
  return {
    otdRaxAYear: r0(total), claimsPerDay: claims, passesCounted: P.length, emptyDaysAYear: emptyDays,
    bySport: Object.fromEntries(sports.map(s => [SPN[s] || s, { raxAYear: r0(bySport[s]), share: total ? Math.round(bySport[s] / total * 100) + '%' : '0%', ...slots[s] }]).sort((a, b) => a[1].raxAYear - b[1].raxAYear)),
    byMonth: MON.map((m, k) => ({ month: m, rax: r0(byMonth[k]) })),
    weakestMonths: MON.map((m, k) => [m, byMonth[k]]).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([m, v]) => `${m} (${r0(v).toLocaleString('en-US')})`),
    topEarners: contributes.slice(0, 8).map(x => ({ pass: nm(x.p), sport: SPN[x.p.sport], season: x.p.season, level: lvName(x.p, x.p.lv), claimedAYear: r0(per[x.i]) })),
    weakestEarners: contributes.slice(-6).reverse().map(x => ({ pass: nm(x.p), sport: SPN[x.p.sport], season: x.p.season, level: lvName(x.p, x.p.lv), claimedAYear: r0(per[x.i]) })),
    neverWinAClaim: { count: neverWin.length, biggest: neverWin.slice(0, 6).map(x => ({ pass: nm(x.p), sport: SPN[x.p.sport], season: x.p.season, level: lvName(x.p, x.p.lv), wouldEarnAlone: r0(x.raw) })) },
    capReached: { count: capped.length, examples: capped.slice(0, 6).map(p => ({ pass: nm(p), sport: SPN[p.sport], season: p.season, level: lvName(p, p.lv) })) },
    // Every pass's claimed rax a year, by pass key - only when asked (the Your account check-up; Dennis, 2026-12-21: survey request).
    perPass: opt.perPass ? Object.fromEntries(P.map((p, i) => [p.key, { claimed: r0(per[i]), capped: p.capLeft <= 0, live: LIVE.has(`${p.sport}:${p.season}`), games: p.games.length }])) : undefined,
    byDay: opt.byDay ? days : undefined,   // Jan 1 to Dec 31, Feb 29 included (Rax Wrapped, 2026-12-25)
    howToRead: 'Weak spots: sports with a small share or many days with claims unused (daysOneUsed / daysNoneUsed = room to add players there), the weakest months, passes that never win a claim (beaten every day by better passes in the same sport - dead weight for OTD), and passes at their all-time cap (earn nothing more until leveled up). Point them to /otd-breakdown for the full calendar, otd_best_adds to fill gaps, otd_upgrade_plan to level up.'
  };
}
