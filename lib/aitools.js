/* Lookups the AI helper can make mid-answer (Dennis, 2026-12-18: "Add everything to the bot, including
   OTD info, prediction info, pack data, board info" + Bulk market). Every one reads what the site has
   already saved - its database and caches - so a question never adds a call to Real. Each answer is
   trimmed small, because what a tool returns is read again on the next step and costs tokens.
   Nothing here is anyone's account: no passes, portfolios, swaps or ratings. */

const SPORTS = ['nba', 'ncaam', 'nfl', 'ncaaf', 'nhl', 'mlb', 'wnba', 'golf', 'soccer', 'ufc'];
const SP_NAME = { nba: 'NBA', ncaam: 'CBB', nfl: 'NFL', ncaaf: 'CFB', nhl: 'NHL', mlb: 'MLB', wnba: 'WNBA', golf: 'Golf', soccer: 'FC', ufc: 'UFC' };
const BOARD_SP = { ncaaf: 'CFB', soccer: 'FC', nfl: 'NFL', ufc: 'UFC', nhl: 'NHL', nba: 'NBA', ncaam: 'CBB' };
const sportProp = { type: 'string', enum: SPORTS, description: 'nba, ncaam (college basketball/CBB), nfl, ncaaf (college football/CFB), nhl, mlb, wnba, golf, soccer (FC), ufc' };
const idProps = { name: { type: 'string', description: 'Player name - you can give this instead of season and playerId' }, sport: sportProp, season: { type: 'integer', description: 'Season year as find_player gives it' }, playerId: { type: 'integer' } };

export const AI_TOOLS = [
  { name: 'find_player', description: 'Look up a player (or UFC fighter) by name, last name, initials (JSN, CMC, SGA) or nickname. Returns sport, season and playerId for the other tools, plus team, season rax, games and owners. Other tools also take a name directly, so you often do not need this - use it when you need to see the options (several players or seasons). Call it once per player. For a nickname that is not initials (e.g. "Wemby", "King Henry"), pass your best guess of the real name.',
    input_schema: { type: 'object', properties: { name: { type: 'string' }, sport: sportProp }, required: ['name'] } },
  { name: 'bulk_market', description: "A player's Bulk ratings market on Real right now: live listings (cheapest rax per rating point by rarity) and the last 30 days of sales (median rax per rating point by rarity, counts, latest sales). Use for prices, what something is worth, whether a listing is a good deal.",
    input_schema: { type: 'object', properties: idProps, required: [] } },
  { name: 'price_history', description: "A player's Bulk sale price per rating point over the last 90 days, by rarity, with the most recent sales. Use for trends (going up or down).",
    input_schema: { type: 'object', properties: idProps, required: [] } },
  { name: 'market_listings', description: "A player's cards listed on Real's marketplace right now: cheapest buy-now by rarity and how many are listed.",
    input_schema: { type: 'object', properties: idProps, required: [] } },
  { name: 'pack_odds', description: "A player's pack data for a season (what the Pack data page shows): plays in his pack pool, how many of each rarity, average and best rating - the odds of pulling big cards from his packs.",
    input_schema: { type: 'object', properties: idProps, required: [] } },
  { name: 'projections', description: 'Rest-of-season rax projections (the Projections page): a player\'s projected total, rax so far, games played and left, per-game rate. Give a name for one player, or leave it out for the top of the sport.',
    input_schema: { type: 'object', properties: { sport: { type: 'string', enum: ['ncaaf', 'nfl', 'nba', 'ncaam', 'nhl'] }, name: { type: 'string' } }, required: ['sport'] } },
  { name: 'otd', description: 'On This Day (OTD) data: rax players earned on each calendar date (MM-DD) of a season. With playerId: that player\'s total, best dates, and the given date. Without: the players who earned the most on the date (defaults to today).',
    input_schema: { type: 'object', properties: { sport: sportProp, season: { type: 'integer' }, playerId: { type: 'integer' }, date: { type: 'string', description: 'MM-DD, defaults to today' } }, required: ['sport', 'season'] } },
  { name: 'top_boosts', description: "The Boosts/Buys page's top players for a day: the highest projected rax for today's (or a coming day's) games, by sport.",
    input_schema: { type: 'object', properties: { sport: sportProp, day: { type: 'string', description: 'YYYY-MM-DD (ET), today if left out' } } } },
  { name: 'predictions', description: "Today's games on the Predictions page with the site's expected-value read on each pick.",
    input_schema: { type: 'object', properties: { sport: sportProp } } },
  { name: 'polls', description: "Today's or tomorrow's polls on the Polls page (3rd OTD and karma picks).",
    input_schema: { type: 'object', properties: { day: { type: 'string', enum: ['today', 'tomorrow'] } } } },
  { name: 'board_offers', description: 'Standing buy offers on the Rax Academy Board (what members will pay, in rax per rating point) for a player or a sport. Board sports: ncaaf, soccer, nfl, ufc, nhl, nba, ncaam.',
    input_schema: { type: 'object', properties: { sport: sportProp, player: { type: 'string' } } } },
  { name: 'level_cost', description: "What it takes to build a player's pass from a starting rating to a target rarity, worked out exactly: rating needed, packs needed at his average, rax by opening packs or by swaps (~241 rax a swap), days at Real's 5 packs a player a day, and the price of buying a finished pass at that rarity on Bulk. Use this for any 'how much / how many packs / swap vs buy' question - never do this math yourself.",
    input_schema: { type: 'object', properties: { ...idProps, fromRating: { type: 'number', description: 'Current pass rating, 0 if starting from nothing' }, target: { type: 'string', description: 'Common, Uncommon, Rare, Epic, Legendary, Legendary 5, Mystic, Mystic 10, Iconic, Iconic 10, Iconic 20 - or a rating number' } }, required: ['target'] } },
  { name: 'my_passes', description: "The asker's own passes from their last Rax Academy scan: rating, rarity level and progress. Use for anything about 'my' passes, cards or account. It also says how old the scan is - if it's stale, tell them the numbers may be out of date and to tap Scan my account at the top.",
    input_schema: { type: 'object', properties: { sport: sportProp, player: { type: 'string' } } } },
  { name: 'read_site_page', description: "Open a Rax Academy page's full text and help lines, by its path from the page index (e.g. /swaps, /hour, /boosts, /guide). Open the page before answering how something on the site works, unless the glossary already answers it. You can open several in one step.",
    input_schema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } },
  { name: 'player_report', description: "Everything about one player in one step: Bulk market now (cheapest listings and recent sale prices by rarity), the price trend, pack odds and, where the site projects his sport, his rest-of-season projection. Use this for 'tell me about X', 'is X worth buying/grinding', or any question that needs more than one of those.",
    input_schema: { type: 'object', properties: { name: { type: 'string' }, sport: sportProp, season: { type: 'integer' } }, required: ['name'] } },
  { name: 'read_real_docs', description: "Open a page of Real's own help docs (docs.realapp.link) from the index you were given, for details the index doesn't have. Pass its path, e.g. collect/card-packs or basics/karma.",
    input_schema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } },
];

// Trim any answer to something small: short lists, short strings, no links or internal ids.
function trim(v, d = 0) {
  if (v == null) return v;
  if (Array.isArray(v)) return v.slice(0, d > 1 ? 8 : 15).map(x => trim(x, d + 1));
  if (typeof v === 'string') return v.length > 160 ? v.slice(0, 160) + '…' : v;
  if (typeof v !== 'object') return typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v;
  if (d > 6) return undefined;
  const o = {}; for (const [k, x] of Object.entries(v)) { if (/^(u|url|link|href|hashId|img|pic|photo|x)$/i.test(k)) continue; const t = trim(x, d + 1); if (t !== undefined) o[k] = t; }
  return o;
}
const out = (v, cap = 7000) => { let s = JSON.stringify(trim(v)); if (s.length > cap) s = s.slice(0, cap) + '…(cut)'; return s; };
const med = a => { const x = a.slice().sort((p, q) => p - q), m = x.length >> 1; return x.length ? (x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2) : null; };
const r2 = n => n == null ? null : Math.round(n * 100) / 100;
const tier = r => String(r || '').trim().split(/\s+/)[0] || 'Other';
const etDay = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

/* ctx: { env, db, swaps(op, params) -> json, rax(params) -> json } */
export async function runAiTool(name, input, ctx) {
  const { env, db } = ctx, i = input || {};
  let sp = SPORTS.includes(i.sport) ? i.sport : null, se = Number(i.season) || null, id = Number(i.playerId) || null;
  // A name instead of ids (saves a whole round of find_player): the best match, his latest season unless one was given.
  if (!id && i.name && !['find_player', 'my_passes', 'projections', 'board_offers', 'read_site_page', 'read_real_docs'].includes(name)) {
    try { const f = JSON.parse(await runAiTool('find_player', { name: i.name, sport: sp || undefined }, ctx)); let ps = f.players || [];
      // The best match is the first one (most rax); then that same player's asked-for season, or his latest.
      const top = ps[0];
      if (top) { const same = ps.filter(p => p.sport === top.sport && p.playerId === top.playerId);
        const p0 = (se && same.find(p => p.season === se)) || same.sort((a, b) => b.season - a.season)[0];
        sp = p0.sport; id = p0.playerId; se = se || p0.season; } } catch (e) {} }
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
      if (sp) rows = rows.filter(r => r.sport === sp);
      rows = rows.slice(0, 8).map(r => ({ sport: r.sport, sportName: SP_NAME[r.sport], season: r.season, playerId: r.playerId, player: r.player, team: r.team, seasonRax: r.rax, games: r.games, owners: r.owners, matchedInitials: r.byInitials || undefined }));
      return out(rows.length ? { players: rows, note: 'Several seasons can show for one player - use the one the question means (usually the latest).' } : { players: [], note: 'No match - try the last name only.' });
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
      return out({ name: j.name, sales90d: j.sales, byRarity: series, recent: (j.recent || []).slice(0, 8).map(r => ({ rarity: r.rarity, rating: r2(r.rating), price: Math.round(r.price), daysAgo: r2((Date.now() - r.at) / 86400000) })) });
    }
    if (name === 'market_listings') {
      if (!sp || !se || !id) return out({ error: 'Need sport, season and playerId (use find_player).' });
      const j = await ctx.rax({ market: 'listings', sport: sp, season: se, playerId: id });
      if (j.error) return out(j);
      const B = {}; for (const l of j.listings || []) { const k = String(l.rarity); const b = (B[k] = B[k] || { listed: 0, cheapestBuyNow: null, label: l.label || undefined }); b.listed++; if (l.buyNow && (!b.cheapestBuyNow || l.buyNow < b.cheapestBuyNow)) b.cheapestBuyNow = l.buyNow; }
      return out({ total: (j.listings || []).length, byRarity: B, note: 'rarity numbers: 1 Common ... 4 Epic, 5 Legendary, 6 Mystic, 7 Iconic' });
    }
    if (name === 'pack_odds') {
      if (!sp || !se || !id) return out({ error: 'Need sport, season and playerId (use find_player).' });
      const j = await ctx.rax({ plays: 'player', sport: sp, season: se, playerId: id });
      return out(j);
    }
    if (name === 'projections') {
      const j = await ctx.swaps('projections', { sport: i.sport });
      if (j.error) return out(j);
      const rows = j.rows || j.players || [];
      const pick = i.name ? rows.filter(r => String(r.n || '').toLowerCase().includes(String(i.name).toLowerCase())).slice(0, 5) : rows.slice(0, 15);
      return out({ updated: j.at ? new Date(j.at).toISOString() : null, players: pick.map(r => ({ player: r.n, team: r.t, pos: r.p, raxSoFar: r.r, games: r.gp, perGame: r.a, gamesLeft: r.l, projectedSeasonRax: r.pr, onPace: r.pc, notes: r.f })) });
    }
    if (name === 'otd') {
      if (!sp || !se) return out({ error: 'Need sport and season.' });
      const date = /^\d{2}-\d{2}$/.test(i.date || '') ? i.date : etDay().slice(5);
      const j = await ctx.swaps('otdpool', { sport: sp, season: se, ids: id ? String(id) : '' });
      if (j.error) return out(j);
      const G = j.games || {}, N = j.names || {};
      if (id) { const g = G[id] || []; const tot = g.reduce((a, x) => a + x[1], 0);
        return out({ player: (N[id] || [])[0], team: (N[id] || [])[1], season: se, games: g.length, seasonRax: Math.round(tot), onDate: { date, rax: g.filter(x => x[0] === date).reduce((a, x) => a + x[1], 0) },
          bestDates: g.slice().sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => ({ date: x[0], rax: Math.round(x[1]) })) }); }
      const top = Object.entries(G).map(([pid, g]) => [pid, g.filter(x => x[0] === date).reduce((a, x) => a + x[1], 0)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 15);
      return out({ date, season: se, top: top.map(([pid, r]) => ({ player: (N[pid] || [])[0] || 'Player ' + pid, team: (N[pid] || [])[1], playerId: Number(pid), rax: Math.round(r) })), note: 'Only the season\'s top ~300 earners are counted here.' });
    }
    if (name === 'top_boosts') {
      const j = await ctx.swaps('boosttop', i.day ? { day: i.day } : {});
      if (j.error) return out(j);
      const S = j.sports || {}, keys = sp ? [sp] : Object.keys(S);
      const lists = Object.fromEntries(keys.filter(k => S[k]).map(k => [SP_NAME[k] || k, (S[k] || []).slice(0, sp ? 15 : 6)]));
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
      const bsp = sp ? BOARD_SP[sp] : null; if (sp && !bsp) return out({ error: 'The Board covers CFB, FC, NFL, UFC, NHL, NBA and CBB.' });
      const q = String(i.player || '').toLowerCase().trim();
      const rows = ((await db.prepare(`SELECT user, sport, player, rate, season, goal, goal_name, ts FROM offers WHERE 1=1${bsp ? ' AND sport=?' : ''}${q ? ' AND LOWER(player) LIKE ?' : ''} ORDER BY rate DESC LIMIT 15`)
        .bind(...[bsp, q ? '%' + q + '%' : null].filter(x => x != null)).all()).results) || [];
      return out({ offers: rows.map(r => ({ by: r.user, sport: r.sport, player: r.player || '(any player)', raxPerRating: r.rate, season: r.season || undefined, goal: r.goal_name || r.goal || undefined, postedDaysAgo: r.ts ? r2((Date.now() - Number(r.ts)) / 86400000) : undefined })),
        note: 'Highest offers first. The Board is public on /board.' });
    }
    if (name === 'level_cost') {
      if (!sp || !se || !id) return out({ error: 'Need sport, season and playerId (use find_player).' });
      const T = { common: 10, uncommon: 30, rare: 80, epic: 180, legendary: 380, 'legendary 1': 380, 'legendary 5': 1180, mystic: 1380, 'mystic 1': 1380, 'mystic 10': 3250, iconic: 3380, 'iconic 1': 3380, 'iconic 10': 10620, 'iconic 20': 40000 };
      const tKey = String(i.target || '').toLowerCase().trim(), target = Number(tKey) > 0 ? Number(tKey) : T[tKey];
      if (!target) return out({ error: 'Target must be a rarity (Rare, Epic, Legendary, Mystic, Iconic...) or a rating.' });
      const from = Math.max(0, Number(i.fromRating) || 0), need = Math.max(0, target - from);
      const pk = await ctx.rax({ plays: 'player', sport: sp, season: se, playerId: id });
      const avg = Number(pk && pk.avgRating) || null, perPack = avg ? avg * 3 : null, packs = perPack ? Math.ceil(need / perPack) : null;
      const SWAP = 241, PACK = 241;
      const tierName = Object.entries(T).filter(([k, v]) => v <= target && !/\d/.test(k)).sort((a, b) => b[1] - a[1])[0];
      const tierWord = tierName ? tierName[0][0].toUpperCase() + tierName[0].slice(1) : null, now = Date.now();
      let buy = null;
      if (tierWord) {
        const sold = ((await db.prepare("SELECT rarity, rating, price FROM bulk_results WHERE sport=? AND season=? AND playerId=? AND price IS NOT NULL AND rating >= ? AND endsAt > ? ORDER BY endsAt DESC LIMIT 60").bind(sp, se, id, target * 0.9, now - 30 * 86400000).all()).results) || [];
        const live = ((await db.prepare("SELECT rarity, rating, buyNow, curBid, minBid FROM bulk_listings WHERE sport=? AND season=? AND playerId=? AND rating >= ? AND endsAt > ? AND missAt IS NULL").bind(sp, se, id, target * 0.9, now).all()).results) || [];
        const lp = live.map(r => ({ price: Number(r.buyNow) || Number(r.curBid) || Number(r.minBid), rating: Number(r.rating), rarity: r.rarity })).filter(x => x.price > 0).sort((a, b) => a.price - b.price);
        buy = { recentSales30d: sold.length, medianSalePrice: sold.length ? Math.round(med(sold.map(r => Number(r.price)))) : null, cheapestLiveListing: lp[0] ? { price: Math.round(lp[0].price), rating: r2(lp[0].rating), rarity: lp[0].rarity, buyNow: true } : null };
      }
      const viaPacks = packs != null ? packs * PACK : null, viaSwaps = packs != null ? packs * SWAP : null;
      const buyPrice = buy && (buy.cheapestLiveListing ? buy.cheapestLiveListing.price : buy.medianSalePrice);
      const options = [['opening his packs yourself', viaPacks], ['swaps', viaSwaps], ['buying a finished pass on Bulk', buyPrice]].filter(x => x[1] != null).sort((a, b) => a[1] - b[1]);
      return out({ player: pk && pk.player, from, target, ratingNeeded: Math.round(need), avgPlayRating: r2(avg), ratingPerPack: r2(perPack), packsNeeded: packs, poolPlays: pk && pk.plays,
        raxOpeningPacks: viaPacks, daysAt5PacksADay: packs != null ? Math.ceil(packs / 5) : null, raxBySwaps: viaSwaps, bulkBuy: buy,
        cheapestFirst: options.map(([how, rax]) => ({ how, rax })),
        notes: ['Packs are random - this is the average; real results vary a lot.', 'Pack and swap cost use the site\'s ~241 rax each; player pack prices vary (200+ rax).', 'Real limits player packs to 5 per player a day per account; swaps get past that because partners open your player.', 'Buying a pass gives a whole pass at that rarity - the rating you already have is not added to it.'] });
    }
    if (name === 'my_passes') {
      if (!ctx.who) return out({ error: 'Not signed in.' });
      const u = await db.prepare('SELECT passes, scannedAt FROM swap_users WHERE LOWER(key)=?').bind(String(ctx.who).toLowerCase()).first();
      if (!u || !u.passes) return out({ scanned: false, note: 'No scan yet - they can tap Scan my account at the top.' });
      let ps = []; try { ps = JSON.parse(u.passes) || []; } catch (e) {}
      if (sp) ps = ps.filter(p => p.sport === sp);
      if (i.player) { const q = String(i.player).toLowerCase(); ps = ps.filter(p => String(p.name || '').toLowerCase().includes(q)); }
      const ageH = u.scannedAt ? (Date.now() - Number(u.scannedAt)) / 3600000 : null;
      ps.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
      return out({ scannedHoursAgo: ageH == null ? null : r2(ageH), stale: ageH == null || ageH > 24, totalPasses: ps.length,
        passes: ps.slice(0, 15).map(p => ({ player: p.name, sport: SP_NAME[p.sport] || p.sport, season: p.season, team: p.kind === 'team' || undefined, rating: r2(Number(p.rating)), level: p.levelLabel, progress: p.progress })),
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
    if (name === 'read_real_docs') {
      const { realDocPage } = await import('./realdocs.js');
      const p = await realDocPage(env, i.path); if (!p) return out({ error: 'No such page - pick one from the index.' });
      return JSON.stringify({ title: p.title, url: p.url, text: p.text });
    }
    return out({ error: 'Unknown tool.' });
  } catch (e) { return out({ error: 'That lookup failed: ' + String(e.message || e).slice(0, 120) }); }
}
