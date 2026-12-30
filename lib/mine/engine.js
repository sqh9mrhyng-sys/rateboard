/* My Analytics: the rules. Pure: rows in, results out, no database and no clock, so the tests can run it on made-up
   records and a second, separately written version can check it.

   MONEY       Real's rax ledger is the only source of amounts. Offers, auctions and packs add detail (who, which card,
               what was in the pack) to a ledger row; they never add money of their own.
   PACKS       A pack's cost is the exact amount on the ledger, shared between its cards by rating (whole amount, never more).
   CARDS       Followed by Real's card id only. Same player and rating is never taken to be the same card.
   SWAPS       Cards given and cards received with one person inside the window. The cost moves across:
               cost of what came in = cost of what went out + rax paid - rax received. A swap makes no profit or loss.
   160s        One 160-rax offer going one way against a pack's cards going the other. Never also counted as a swap.
   PROFIT      A sale's profit = rax received after Real's fee - that exact card's cost. No cost known = no profit claimed. */
export const RULES = { v: 5, window: 10, backAmounts: [160], legGap: 4, fresh: 24 };
export const TYPES = {
  pack: 'Pack opened', pack_free: 'Free pack', pass_buy: 'Pass bought', buy_auction: 'Auction won', buy_offer: 'Bought by offer', sell_auction: 'Auction sold', sell_offer: 'Sold by offer', quick: 'Quick sale', fee: 'Listing fee',
  earn_game: 'Pass earnings', earn_otd: 'On This Day claim', earn_prestige: 'Prestige reward', earn_reward: 'Reward', refund: 'Refund', deposit: 'Rax bought', pred_out: 'Prediction bought', pred_in: 'Prediction paid', other_in: 'Other rax in', other_out: 'Other rax out', lost: 'Lost bid', unsold: 'Unsold listing', gift: 'Gift', transfer: 'Transfer' };
// What each type is, for totals. spend and sale are collecting; earn is what passes and rewards paid.
export const ROLE = { pack: 'spend', pack_free: 'spend', pass_buy: 'spend', buy_auction: 'spend', buy_offer: 'spend', fee: 'spend', other_out: 'spend', sell_auction: 'sale', sell_offer: 'sale', quick: 'sale', refund: 'sale', earn_game: 'earn', earn_otd: 'earn', earn_prestige: 'earn', earn_reward: 'earn', other_in: 'earn', deposit: 'bank', pred_out: 'pred', pred_in: 'pred', lost: 'none', unsold: 'none', gift: 'none', transfer: 'none' };

export function classify(r) { const k = String(r.kind || '').toLowerCase(), d = String(r.disp || '').toLowerCase(), v = Number(r.val) || 0;
  if (k === 'cardpack' || /pack$/.test(k)) return v < 0 ? 'pack' : v === 0 ? 'pack_free' : 'refund';
  if (/refund/.test(k) || /refund/.test(d)) return 'refund';
  if (k === 'cardmarketplaceauctionwin') return v > 0 ? 'refund' : r.off ? 'buy_offer' : 'buy_auction';
  if (k === 'cardmarketplaceauctionsale') return r.off ? 'sell_offer' : 'sell_auction';
  if (k === 'cardmarketplaceauctionlisting' || /listing/.test(k)) return v > 0 ? 'refund' : 'fee';
  if (/quicksell|quicksale/.test(k)) return 'quick';
  if (k === 'userpasshistorical' || /on this day/.test(d)) return 'earn_otd';
  if (k === 'userpassearnings') return 'earn_game';
  if (/prestige/.test(k)) return v >= 0 ? 'earn_prestige' : 'other_out';
  if (/^userpass$|userpasspurchase|passpurchase|^pass$/.test(k)) return v < 0 ? 'pass_buy' : /resell|resold|sold/.test(d) ? 'quick' : 'other_in';
  if (/resell/.test(k)) return v < 0 ? 'other_out' : 'quick';
  if (/^redeemed for .*\bpack$/.test(d)) return 'pack';
  if (/predict|market/.test(k) && !/card/.test(k)) return v < 0 ? 'pred_out' : 'pred_in';
  if (/gift/.test(k + d)) return v < 0 ? 'other_out' : 'gift';
  if (r.usd || /deposit|iap|purchase(d)? rax/.test(k) || /^purchased/.test(d)) return 'deposit';
  if (/reward|karma|referral|bonus|streak|achievement|raffle|contest|bracket|poll|wrapped|earned for/.test(k + ' ' + d)) return v >= 0 ? 'earn_reward' : 'other_out';
  return v < 0 ? 'other_out' : 'other_in'; }

const MIN = 60000, R = v => Math.round(v * 100) / 100;
/* Real writes a card for a strikeout or a bogey with a minus sign, but it adds its size to the pass like any other card (checked
   against every pass with such cards, 2026-12-29). */
const size = v => v == null ? v : Math.abs(Number(v) || 0);
/* A whole amount shared by weight, in hundredths, adding back up exactly. */
export function share(total, weights) { const n = weights.length; if (!n) return []; const t = Math.round(total * 100), sum = weights.reduce((a, w) => a + w, 0); const w = sum > 0 ? weights.map(x => x / sum) : weights.map(() => 1 / n);
  const raw = w.map(x => x * t), out = raw.map(Math.floor); let left = t - out.reduce((a, b) => a + b, 0); const ord = raw.map((x, i) => [x - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]); for (let i = 0; left > 0; i = (i + 1) % n, left--) out[ord[i][1]]++; return out.map(x => x / 100); }
const weight = c => Math.max(0.1, Math.abs(Number(c && c.value) || 0));   // a card that lost rating (a strikeout, say) still took its place in the pack
export const passKey = (sport, season, etype, id) => sport && season && id ? `${sport}:${season}:${etype === 'team' ? 't' : ''}${id}` : null;

/* ---- Swaps and 160s ----
   trades: [{ i, at, dir: 'in' (I got cards) | 'out' (I gave cards), who, amt (what was paid, before the fee), pack, fresh, pk }]
   1. A leg: trades in a row, same person, same direction, cards from one pack (or, with no pack known, one player), each
      within legGap minutes of the last.
   2. Every pair of opposite legs with one person inside the window is a candidate, scored by how close in time they are
      (and whether the site matched the two of them then). Best pairs first; a leg is used once.
   3. A single trade at exactly 160 against a leg of a pack's cards is a 160, not a swap. */
export function legsOf(trades, rules) { const by = new Map(); for (const t of trades) if (t.who) { if (!by.has(t.who)) by.set(t.who, []); by.get(t.who).push(t); }
  const legs = []; for (const [who, l] of by) { l.sort((a, b) => a.at - b.at || a.i - b.i); const open = new Map();
    for (const t of l) { // a card that simply cost 160 inside a pack's run is one of the pack's cards, not a 160 coming back
      const back = rules.backAmounts.includes(t.amt) && !(t.pack && l.some(u => u !== t && u.dir === t.dir && u.pack === t.pack && Math.abs(u.at - t.at) <= rules.window * MIN)), key = t.dir + '|' + (back ? 'b' + t.i : t.pack ? 'p' + t.pack : 'k' + (t.pk || '?')); let g = open.get(key);
      if (!g || t.at - g.end > rules.legGap * MIN) { g = { who, dir: t.dir, start: t.at, end: t.at, t: [], back, pack: t.pack || null }; open.set(key, g); legs.push(g); }
      g.t.push(t); g.end = Math.max(g.end, t.at); } }
  return legs; }
const gapOf = (a, b) => Math.max(0, Math.max(a.start, b.start) - Math.min(a.end, b.end));
export function matchTrades(trades, rules, site = []) {
  const legs = legsOf(trades, rules), W = rules.window * MIN, by = new Map(); legs.forEach((g, i) => { g.i = i; if (!by.has(g.who)) by.set(g.who, []); by.get(g.who).push(g); });
  const sm = new Map(); for (const s of site) { if (!sm.has(s.who)) sm.set(s.who, []); sm.get(s.who).push(s); }
  const near = (who, at, kind) => (sm.get(who) || []).find(s => s.kind === kind && !s.used && Math.abs(s.at - at) < 75 * MIN);
  const cand = []; for (const [who, l] of by) { l.sort((a, b) => a.start - b.start); for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i], b = l[j]; if (b.start - a.end > W) { if (b.start - a.start > W + 3600000) break; continue; } if (a.dir === b.dir) continue; if (gapOf(a, b) > W) continue;
      let kind = 'swap', back = null; if (a.back !== b.back) { back = a.back ? a : b; const o = back === a ? b : a; kind = o.pack && o.t.every(t => t.packLeg) ? '160' : 'swap'; }
      const s = near(who, a.start, kind); const packs = (a.pack ? 1 : 0) + (b.pack ? 1 : 0);
      // Closest in time first; a site match and two whole packs settle ties between neighbours.
      cand.push({ a, b, kind, back, gap: gapOf(a, b), site: s, score: gapOf(a, b) / MIN - (s ? 3 : 0) - packs - (kind === '160' ? 1 : 0) - Math.min(a.t.length, b.t.length) * 0.1 }); } }
  cand.sort((x, y) => x.score - y.score || x.a.start - y.a.start || x.a.i - y.a.i); const used = new Set(), out = [];
  for (const c of cand) { if (used.has(c.a) || used.has(c.b)) continue; used.add(c.a); used.add(c.b); const { a, b } = c, got = a.dir === 'in' ? a : b, gave = a.dir === 'in' ? b : a, s = near(a.who, a.start, c.kind); if (s) s.used = 1;
    const main = c.kind === '160' ? [c.back === a ? b : a] : [a, b], fresh = main.every(g => g.t.every(t => t.fresh)), whole = main.every(g => g.pack && (g.t.length > 1 || g.t[0].packLeg));
    const conf = s && whole ? 3 : fresh && whole ? (s || c.gap <= 5 * MIN ? 3 : 2) : whole || s || (fresh && c.gap <= 3 * MIN) ? 2 : 1;
    out.push({ kind: c.kind, who: a.who, got: got.t.map(t => t.i), gave: gave.t.map(t => t.i), start: Math.min(a.start, b.start), end: Math.max(a.end, b.end), gap: c.gap, conf, site: s ? s.id : null, side: c.kind === '160' ? (c.back.dir === 'in' ? 'sold' : 'bought') : null }); }
  return { groups: out, legs, open: legs.filter(g => !used.has(g)) }; }
export const CONF = { 4: 'Set by you', 3: 'Confirmed', 2: 'Highly likely', 1: 'Possible', 0: 'Unmatched' };

/* ---- The build ----
   raw: { led, off, lst, pack, card, pass, person, pred, site, over } -> transactions, groups, per-pass money, the check. */
export function build(raw, opt = {}) {
  const rules = { ...RULES, ...(opt.rules || {}) }, cards = new Map(), packs = new Map(), offs = new Map(), hidOf = new Map(), nameOf = new Map(), issues = {};
  for (const c of raw.card || []) cards.set(c.id, c); for (const p of raw.pack || []) packs.set(p.id, p); for (const o of raw.off || []) offs.set(o.id, o);
  const lstS = new Map(), lstB = new Map(); for (const l of raw.lst || []) (l.side === 'list' ? lstS : lstB).set(l.id, l);
  for (const p of raw.person || []) { nameOf.set(p.hid, p.name); if (p.num) hidOf.set(p.num, p.hid); }
  for (const r of raw.led || []) if (r.off && r.cp && offs.has(r.off) && offs.get(r.off).cp && !hidOf.has(r.cp)) hidOf.set(r.cp, offs.get(r.off).cp);
  const over = new Map(); for (const o of raw.over || []) over.set(o.tx, { ...(over.get(o.tx) || {}), ...o });
  const byPack = new Map(); for (const c of raw.card || []) if (c.pack) { if (!byPack.has(c.pack)) byPack.set(c.pack, []); byPack.get(c.pack).push(c); }
  /* Whose pack it was. Real's pack list says player, team or general; its ledger calls every pack "sport" and only gives an
     id, so until that pack's list is in, the id counts as a player or team only when his name is in Real's own words. */
  const norm = v => String(v || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, ''), packOf = (r, p) => { const k = String((p && p.kind) || '').toLowerCase(); if (k === 'player' || r.etype === 'player') return 'player'; if (k === 'team' || r.etype === 'team') return 'team'; if (k) return k; const d = norm(r.disp); for (const [z, w] of [['p', 'player'], ['t', 'team']]) { const n = raw.nm && raw.nm.get(`${z}:${r.sport}:${r.ent}`); if (n && n.name && d.includes(norm(n.name))) return w; } return r.etype === 'sport' || !r.etype ? 'general' : r.etype; };
  const tx = [], myPacks = new Map();
  for (const r of raw.led || []) { let type = classify(r); const ov = over.get('L' + r.id); if (ov && ov.type && TYPES[ov.type]) type = ov.type;
    const t = { id: 'L' + r.id, at: r.at, type, amt: Number(r.val) || 0, sport: r.sport || null, season: r.season || null, player: null, team: null, card: r.card || null, pack: r.pack || null, pass: null, cp: null, rating: null, rarity: null, fee: 0, disp: r.disp || '', src: 'ledger', conf: type === 'other_in' || type === 'other_out' ? 0 : 3, day: r.day || null, over: ov ? 1 : 0, ref: r.off ? -r.off : r.lst || 0 };
    if (r.pack) { const p = packs.get(r.pack); if (p) { t.season = t.season || p.season; t.sport = t.sport || p.sport; } myPacks.set(r.pack, t); const w = packOf(r, p); if (w === 'player') t.player = r.ent; else if (w === 'team') t.team = r.ent; t.pt = w; }
    const role = ROLE[type];
    if (type === 'buy_offer' || type === 'buy_auction' || type === 'sell_offer' || type === 'sell_auction') { const o = r.off ? offs.get(r.off) : null, sell = type[0] === 's', l = r.lst ? (sell ? lstS : lstB).get(r.lst) : null, d = o || l, c = cards.get(r.card);
      t.card = r.card || (d && d.card) || null; if (d) { t.sport = t.sport || d.sport; t.season = t.season || d.season; t.player = d.player; t.team = d.team; t.rating = size(d.value); t.rarity = d.rarity; t.pass = d.pass || null; t.et = d.etype; t.linked = d.linked ? String(d.linked).split(',').map(Number) : null; }
      if (c) { t.sport = t.sport || c.sport; t.season = t.season || c.season; t.player = t.player ?? c.player; t.team = t.team ?? c.team; t.rating = t.rating ?? size(c.value); t.rarity = c.rarity || t.rarity; t.cpack = c.pack; } if (!t.cpack && d && d.pack) t.cpack = d.pack;
      t.cp = (o && o.cp) || hidOf.get(r.cp) || (r.cp ? '#' + r.cp : null); const gross = o && o.amt != null ? o.amt : l && l.fin != null ? l.fin : null;
      if (sell && gross != null && gross >= t.amt) t.fee = R(gross - t.amt); t.gross = gross ?? Math.abs(t.amt); if (l) { t.bids = l.bids; t.ask = l.minb; } if (!d && !c) t.thin = 1; }
    if (role === 'earn' || type === 'pass_buy') { if (r.etype === 'team') t.team = r.ent; else if (r.ent) t.player = r.ent; }
    tx.push(t); }
  // Real's own list of free packs and packs whose ledger row isn't in yet.
  for (const p of raw.pack || []) if (!myPacks.has(p.id)) { const free = raw.ledFrom != null && p.at >= raw.ledFrom; const t = { id: 'P' + p.id, at: p.at, type: 'pack_free', amt: 0, sport: p.sport, season: p.season, player: null, team: null, card: null, pack: p.id, pass: null, cp: null, rating: null, rarity: null, fee: 0, disp: p.disp || '', src: 'packs', conf: free ? 3 : 0, day: null, over: 0, pt: p.kind, thin: free ? 0 : 1 }; myPacks.set(p.id, t); tx.push(t); }
  const wonL = new Set(tx.filter(t => t.type === 'buy_auction').map(t => t.id));
  for (const l of raw.lst || []) { if (l.side === 'bid' ? l.won : l.fin != null) continue; tx.push({ id: (l.side === 'bid' ? 'B' : 'U') + l.id, at: l.ends, type: l.side === 'bid' ? 'lost' : 'unsold', amt: 0, sport: l.sport, season: l.season, player: l.player, team: l.team, card: l.card, pack: null, pass: l.pass, cp: null, rating: size(l.value), rarity: l.rarity, fee: 0, disp: '', src: l.side === 'bid' ? 'bids' : 'listings', conf: 3, day: null, over: 0, ref: l.id, gross: l.side === 'bid' ? l.fin ?? l.cur : l.minb, bids: l.bids, cpack: l.pack }); }
  void wonL; tx.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)); tx.forEach((t, i) => { t.i = i; });

  // Swaps and 160s, then your own corrections on top.
  const isTrade = t => /^(buy|sell)_(offer|auction)$/.test(t.type), mine = new Set(myPacks.keys());
  const trades = tx.filter(t => (t.type === 'buy_offer' || t.type === 'sell_offer' || (t.type === 'sell_auction' && false)) && t.cp && !(over.get(t.id) && over.get(t.id).grp)).map(t => { const c = cards.get(t.card), born = c && c.made; return { i: t.i, at: t.at, dir: t.amt < 0 || t.type[0] === 'b' ? 'in' : 'out', who: t.cp, amt: t.gross, pack: t.cpack || null, pk: passKey(t.sport, t.season, null, t.player), fresh: !!(born && t.at - born >= -MIN && t.at - born < rules.fresh * 3600000), packLeg: !!(born && t.at - born < rules.fresh * 3600000 && t.cpack) }; });
  const M = matchTrades(trades, rules, (raw.site || []).map(s => ({ ...s }))); let groups = M.groups;
  const man = new Map(); for (const o of over.values()) if (o.grp && o.grp !== 'none') { const t = tx.find(x => x.id === o.tx); if (!t) continue; if (!man.has(o.grp)) man.set(o.grp, { kind: o.grp.startsWith('160') ? '160' : 'swap', who: t.cp, got: [], gave: [], conf: 4, site: null, key: o.grp }); (t.type[0] === 'b' ? man.get(o.grp).got : man.get(o.grp).gave).push(t.i); }
  for (const g of man.values()) { const all = [...g.got, ...g.gave].map(i => tx[i]); g.start = Math.min(...all.map(t => t.at)); g.end = Math.max(...all.map(t => t.at)); const a = g.got.map(i => tx[i].at), b = g.gave.map(i => tx[i].at); g.gap = a.length && b.length ? Math.max(0, Math.max(Math.min(...a), Math.min(...b)) - Math.min(Math.max(...a), Math.max(...b))) : 0; if (g.kind === '160') g.side = g.got.length === 1 && rules.backAmounts.includes(tx[g.got[0]].gross) ? 'sold' : 'bought'; groups.push(g); }
  groups.sort((a, b) => a.end - b.end || a.start - b.start); const say = raw.say || {};
  groups.forEach((g, n) => { g.key = g.key || (g.kind === '160' ? 'T' : 'S') + tx[Math.min(...g.got, ...g.gave)].id; if (say[g.key] === 'yes') g.conf = 4; });
  groups = groups.filter(g => say[g.key] !== 'no'); groups.forEach((g, n) => { g.n = n; for (const i of [...g.got, ...g.gave]) { tx[i].g = n; tx[i].gk = g.kind; tx[i].conf = g.conf; } });

  /* Costs, in time order. own: card id -> { b: cost, via, at, i, known }. */
  const own = new Map(), inv = new Map(), key = (sp, se, et, p, tm) => passKey(sp, se, p ? null : 'team', p || tm);
  const K = k => { if (!inv.has(k)) inv.set(k, { k, pass: 0, pack: 0, buy: 0, swapIn: 0, in160: 0, swapOut: 0, sale: 0, direct: 0, real: 0, cards: 0, packs: 0, first: null, last: null, nSwap: 0, n160: 0, nBuy: 0, nSale: 0 }); return inv.get(k); };
  const un = { packUnread: 0, fee: 0, noPlayer: 0, other: 0 };
  /* Every movement of cost, money or rating on a player's pass, dated. The page adds these up for any dates.
     pass, pack, buy, swapIn, in160 put cost on; swapOut and sale take it off; direct and real are for information. */
  const flows = [], add = (k, f, v, t, r = 0) => { const o = K(k); o[f] += v; if (o.first == null || t.at < o.first) o.first = t.at; if (o.last == null || t.at > o.last) o.last = t.at; if (v || r) flows.push([k, t.at, t.i, f, v, r]); };
  const ck = (id, t) => { const c = cards.get(id); return c ? key(c.sport, c.season, c.etype, c.player, c.team) : t ? key(t.sport, t.season, t.et, t.player, t.team) : null; }, lots = new Map();
  /* A trade of several cards has one rating for them all. A card whose own rating isn't on file gets an even share of what the
     others leave, so the trade adds up to its rating and no more. */
  const rOf = (id, t) => { const c = cards.get(id); if (c && c.value != null) return size(c.value); const l = t.linked && t.linked.length > 1 ? t.linked : null; if (!l) return t.rating || 0;
    if (!lots.has(t.i)) { let known = 0, un = 0; for (const x of l) { const y = cards.get(x); y && y.value != null ? known += size(y.value) : un++; } lots.set(t.i, un ? Math.max(0, (t.rating || 0) - known) / un : 0); } return lots.get(t.i); };
  let realized = 0, realKnown = 0, saleUnknown = 0; const flips = [], done = new Set();
  const cardsOf = t => t.linked && t.linked.length ? t.linked : t.card ? [t.card] : [];
  const take = (id, b, via, t, field, known = true) => { const k = ck(id, t); own.set(id, { b, via, at: t.at, i: t.i, known }); if (!k) { un.noPlayer += b; return; } add(k, field, b, t, rOf(id, t)); K(k).cards++; };
  const packIn = t => { const l = byPack.get(t.pack) || [], read = packs.get(t.pack) && packs.get(t.pack).readAt, cost = Math.max(0, -t.amt), dk = t.player ? passKey(t.sport, t.season, null, t.player) : t.team ? passKey(t.sport, t.season, 'team', t.team) : null; if (dk) { add(dk, 'direct', cost, t); K(dk).packs++; }
    if (!read || !l.length) { un.packUnread += cost; t.unread = 1; return; } const s = share(cost, l.map(weight)); t.rating = R(l.reduce((a, c) => a + size(c.value || 0), 0)); t.rarity = l.reduce((a, c) => Math.max(a, c.rarity || 0), 0); t.n = l.length; l.forEach((c, i) => take(c.id, s[i], cost ? 'pack' : 'free pack', t, 'pack')); };
  const buyIn = t => { const ids = cardsOf(t), cost = Math.max(0, -t.amt); if (!ids.length) { const k = t.pass || t.player ? key(t.sport, t.season, t.et, t.player, t.team) : null; if (k) { add(k, t.pass ? 'pass' : 'buy', cost, t, t.pass ? 0 : t.rating || 0); add(k, 'direct', cost, t); } else un.noPlayer += cost; return; }
    const s = share(cost, ids.map(i => weight(cards.get(i)))); ids.forEach((id, i) => take(id, s[i], t.type === 'buy_auction' ? 'auction' : 'offer', t, 'buy')); const k = ck(ids[0], t); if (k) { K(k).nBuy++; add(k, 'direct', cost, t); } };
  const sellOut = t => { const ids = cardsOf(t); let b = 0, known = ids.length > 0, o0 = null; const k0 = (ids.length ? ck(ids[0], t) : null) || key(t.sport, t.season, t.et, t.player, t.team); if (k0) { add(k0, 'sale', t.amt, t, ids.length ? -rOf(ids[0], t) : 0); K(k0).nSale++; } else un.other -= t.amt;
    ids.forEach((id, i) => { const o = own.get(id); if (!o || !o.known) known = false; else { b += o.b; o0 = o0 || o; } own.delete(id); const k = ck(id, t); if (i && k) add(k, 'sale', 0, t, -rOf(id, t)); });
    if (known) { t.basis = R(b); t.profit = R(t.amt - b); t.held = t.at - o0.at; t.via = o0.via; t.from = o0.i; realized += t.profit; realKnown++; if (k0) add(k0, 'real', t.profit, t); flips.push(t.i); } else { saleUnknown += t.amt; t.basis = null; } };
  const runGroup = g => { const got = g.got.map(i => tx[i]), gave = g.gave.map(i => tx[i]); let B = 0, known = true; const out = [];
    for (const t of gave) for (const id of cardsOf(t)) { const o = own.get(id); if (!o || !o.known) known = false; const b = o ? o.b : 0; B += b; out.push([id, t, b]); own.delete(id); }
    const paid = got.reduce((a, t) => a - t.amt, 0), recv = gave.reduce((a, t) => a + t.amt, 0), rs = l => R(l.reduce((a, t) => a + (Number(t.rating) || 0), 0)); g.paid = R(paid); g.recv = R(recv); g.basisOut = R(B); g.known = known ? 1 : 0; g.rIn = rs(got); g.rOut = rs(gave);
    const ids = got.flatMap(t => cardsOf(t).map(id => [id, t])), field = g.kind === '160' ? 'in160' : 'swapIn', seen = new Set(); for (const t of [...got, ...gave]) { const k = cardsOf(t).length ? ck(cardsOf(t)[0], t) : null; if (k && !seen.has(k)) { seen.add(k); K(k)[g.kind === '160' ? 'n160' : 'nSwap']++; } }
    if (g.kind === '160' && g.side === 'sold') { // the pack's cards were sold for what came in less the 160 sent back; the card that carried the 160 counts as costing nothing
      const net = recv - paid; ids.forEach(([id, t]) => take(id, 0, '160', t, field, true)); const ws = share(Math.abs(net), out.map(([id]) => weight(cards.get(id)))); out.forEach(([id, t, b], i) => { const k = ck(id, t), s = net < 0 ? -ws[i] : ws[i]; if (k) { add(k, 'sale', s, t, -rOf(id, t)); if (known) add(k, 'real', s - b, t); } else un.other -= s; }); if (!out.length) un.other -= net; g.cost = R(paid); g.profit = known ? R(net - B) : null; if (known) { realized += net - B; realKnown++; } else saleUnknown += net; return; }
    let C = B + paid - recv, gain = 0; if (C < 0) { gain = -C; C = 0; } g.cost = R(C); g.gain = R(gain); g.profit = known ? R(gain) : null; if (gain && known) { realized += gain; realKnown++; }
    // Cost leaves the players given, at what their cards cost, and lands on the players received.
    out.forEach(([id, t, b]) => { const k = ck(id, t); if (k) add(k, 'swapOut', b, t, -rOf(id, t)); else un.noPlayer -= b; });
    const s = share(C, ids.map(([id]) => weight(cards.get(id)))); ids.forEach(([id, t], i) => take(id, s[i], g.kind, t, field, known)); if (!ids.length) un.other += C; if (gain) { const k = out.length ? ck(out[0][0], out[0][1]) : null; if (k) { add(k, 'sale', gain, gave[0]); if (known) add(k, 'real', gain, gave[0]); } else un.other -= gain; } };
  for (const t of tx) { if (t.g != null) { const g = groups[t.g], li = Math.max(...g.got, ...g.gave); if (t.i === li && !done.has(t.g)) { done.add(t.g); runGroup(g); } continue; }
    if (t.type === 'pack' || (t.type === 'pack_free' && t.pack)) packIn(t); else if (t.type === 'buy_offer' || t.type === 'buy_auction') buyIn(t); else if (t.type === 'sell_offer' || t.type === 'sell_auction' || (t.type === 'quick' && t.card)) sellOut(t);
    else if (t.type === 'pass_buy') { const k = key(t.sport, t.season, null, t.player, t.team); if (k) { add(k, 'pass', -t.amt, t); add(k, 'direct', -t.amt, t); } else un.noPlayer -= t.amt; } else if (t.type === 'fee') un.fee -= t.amt; else if (ROLE[t.type] === 'spend' || ROLE[t.type] === 'sale') un.other -= t.amt; }

  /* The check: every rax spent, less every rax from sales, must equal what's sitting on players plus what isn't on any. */
  let spend = 0, sale = 0; for (const t of tx) { const r = ROLE[t.type]; if (r === 'spend') spend -= t.amt; else if (r === 'sale') sale += t.amt; }
  let onP = 0; for (const o of inv.values()) onP += o.pass + o.pack + o.buy + o.swapIn + o.in160 - o.swapOut - o.sale; const off = un.packUnread + un.fee + un.noPlayer + un.other;
  const recon = { spend: R(spend), sales: R(sale), net: R(spend - sale), onPlayers: R(onP), off: Object.fromEntries(Object.entries(un).map(([k, v]) => [k, R(v)])), diff: R(spend - sale - onP - off) };
  for (const t of tx) if (isTrade(t) && t.thin) issues.thin = (issues.thin || 0) + 1;
  const held = []; for (const [id, o] of own) { const c = cards.get(id); held.push([id, R(o.b), o.via, o.at, o.i, o.known ? 1 : 0]); void c; }
  void mine; return { rules, tx, groups, inv: [...inv.values()].map(o => { for (const f in o) if (typeof o[f] === 'number' && f !== 'first' && f !== 'last') o[f] = R(o[f]); return o; }), recon, realized: R(realized), realKnown, saleUnknown: R(saleUnknown), flips, held, flows, openLegs: M.open.map(g => ({ who: g.who, dir: g.dir, at: g.start, t: g.t.map(t => t.i), pack: g.pack })), names: nameOf, issues }; }
