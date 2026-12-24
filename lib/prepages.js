/* Real rows written into the public list pages before they're sent (2026-12-24, AdSense "low value content"):
   /top500, /owners, /movers, /leaders and /golf2016 filled their lists from /api/ after loading, which robots.txt
   keeps crawlers out of, so Google saw empty pages. Built here from the saved copies those same answers come from
   (KV, plus what app.mjs already keeps for the sports pages) - nothing is worked out per page view. Only the finished
   HTML is kept, not the data. The page's own script then loads the live list on top; if that fails, this stays.
   Pass owners' usernames and links to one member's pass are left out on purpose. */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SP = { nfl: 'NFL', ncaaf: 'CFB', nba: 'NBA', ncaam: 'CBB', nhl: 'NHL', mlb: 'MLB', wnba: 'WNBA', golf: 'Golf', soccer: 'FC' };
const LONG = { nfl: 'NFL', ncaaf: 'college football', nba: 'NBA', ncaam: 'college basketball', nhl: 'NHL', mlb: 'MLB', wnba: 'WNBA', golf: 'golf', soccer: 'FC' };
const BACK = new Set(['nba', 'ncaam']), FWD = new Set(['nfl', 'ncaaf', 'nhl', 'soccer']);
const season = (s, se) => { se = Number(se); return BACK.has(s) ? `${se - 1}-${String(se).slice(2)}` : FWD.has(s) ? `${se}-${String(se + 1).slice(2)}` : String(se); };
const n0 = v => Math.round(Number(v) || 0).toLocaleString('en-US');
const n1 = v => (Math.round((Number(v) || 0) * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 });
const f1 = v => (Number(v) || 0).toFixed(1);
const pct = (a, b) => b ? (a / b * 100).toFixed(a / b < 0.01 ? 2 : 1) + '%' : '-';
const dayOf = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const akDay = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Anchorage' });
const akTime = t => new Date(t).toLocaleString('en-US', { timeZone: 'America/Anchorage', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const list = a => a.length < 2 ? a.join('') : a.length === 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const face = n => `<span class="hs"><span>${esc(String(n || '?').split(' ').map(w => w[0]).join('').slice(0, 2))}</span></span>`;
const row = (rank, n, sub, right) => `<div class="row"><span class="rk${rank <= 3 ? ' t' + rank : ''}">${rank}</span>${face(n)}<span class="nm"><b>${esc(n)}</b>${sub}</span>${right}</div>`;
const countBy = (a, f) => { const m = {}; for (const x of a) { const k = f(x); m[k] = (m[k] || 0) + 1; } return Object.entries(m).sort((x, y) => y[1] - x[1]); };

function top500(c, team) {
  const L = c.items; if (!L || L.length < 50) return null;
  const last = L[L.length - 1], full = L.filter(x => x.lv === 'Iconic 20').length, rich = L.reduce((a, x) => (x.e || 0) > (a.e || 0) ? x : a, L[0]), poor = L.filter(x => x.e != null).reduce((a, x) => !a || x.e < a.e ? x : a, null);
  const bySp = countBy(L, x => x.s), bySe = countBy(L, x => x.s + '|' + x.se)[0], names = countBy(L, x => x.n).filter(x => x[1] > 1).slice(0, 3), [s1, se1] = bySe[0].split('|');
  const p = [];
  p.push(`<p>The bar to get on this list is a rating of ${n1(last.r)}, the pass in place ${L.length}. For scale, a pack of three 5-rated plays adds about 15, so that is roughly ${n0(last.r / 15)} packs' worth of cards in one pass. ${esc(L[0].n)}'s ${esc(SP[L[0].s] || L[0].s)} ${esc(L[0].sd || season(L[0].s, L[0].se))} pass is the highest-rated of all at ${n1(L[0].r)}${full ? `, and ${n0(full)} of the ${L.length} have reached Iconic 20, the top level, which takes 40,000` : ''}.</p>`);
  p.push(`<p>By sport, ${list(bySp.slice(0, 3).map(([s, n]) => `${esc(LONG[s] || s)} has ${n}`))}. The most common single season is ${esc(LONG[s1] || s1)} ${esc(season(s1, se1))} with ${bySe[1]} passes.${names.length ? ` The same player often shows up more than once, for different seasons or because several collectors built their own: ${list(names.map(([n, k]) => `${esc(n)} has ${k} here`))}.` : ''}</p>`);
  p.push(`<p>Rating and rax are separate things. Rating is the cards that went into a pass; rax is what the pass has paid its holder. The biggest earner on this list is the pass ranked ${L.indexOf(rich) + 1}, ${esc(rich.n)} (${esc(SP[rich.s] || rich.s)} ${esc(rich.sd || season(rich.s, rich.se))}), at ${n0(rich.e)} rax${rich === L[0] ? '' : `, against ${n0(L[0].e)} for the pass in first`}.${poor && poor !== rich ? ` At the other end, a ${esc(poor.n)} pass (${esc(SP[poor.s] || poor.s)} ${esc(poor.sd || season(poor.s, poor.se))}) rated ${n1(poor.r)} has earned ${Math.round(poor.e) ? 'only ' + n0(poor.e) : 'nothing yet'}.` : ''}</p>`);
  const t = team && team.items && team.items[0];
  if (t) p.push(`<p>Team passes are ranked on their own, under Teams at the top of the page, and run higher. The best one right now is the ${esc(t.n)} (${esc(SP[t.s] || t.s)} ${esc(t.sd || season(t.s, t.se))}) at ${n1(t.r)}.</p>`);
  return { at: c.at, sub: `The 500 highest-rated player passes on Real, every collectible sport and season. Updated ${akDay(c.at)}.`, text: p.join(''),
    rows: L.slice(0, 100).map((x, i) => row(i + 1, x.n, `<small>${esc(x.lv || '')} · ${esc(SP[x.s] || x.s)} ${esc(x.sd || season(x.s, x.se))}${x.sn != null ? ' · #' + n0(x.sn).replace(/,/g, '') : ''}</small>`, `<span class="rt">${n1(x.r)}<small>${x.e != null ? n0(x.e) + ' rax' : 'rating'}</small></span>`)).join('') };
}

function owners(c) {
  const L = c.items; if (!L || L.length < 50) return null;
  const bySp = countBy(L, x => x.s), over = k => L.filter(x => x.o >= k).length, top20 = new Set(L.slice(0, 20)), rich = L.filter(x => x.r != null).sort((a, b) => b.r - a.r).slice(0, 20), both = rich.filter(x => top20.has(x)).length;
  const reg = L.filter(x => x.g >= 10), eff = reg.reduce((a, x) => !a || x.r / x.g > a.r / a.g ? x : a, null), hid = reg.filter(x => x.o < 2000).reduce((a, x) => !a || x.r / x.g > a.r / a.g ? x : a, null);
  const tag = x => `${esc(x.n)} (${esc(SP[x.s] || x.s)} ${esc(season(x.s, x.se))})`, p = [];
  p.push(`<p>An owner count is how many people on Real hold a pass of that player for that season. Most passes on this list are nowhere near the top: of ${n0(L.length)} with at least 1,000 owners, ${n0(over(10000))} have 10,000 or more and only ${n0(over(50000))} have 50,000. ${tag(L[0])} leads with ${n0(L[0].o)}.</p>`);
  p.push(`<p>${list(bySp.slice(0, 3).map(([s, n]) => `${esc(LONG[s] || s)} (${n0(n)})`)).replace(/^./, x => x.toUpperCase())} fill the most places. Each season is its own pass, so one player can be here several times.</p>`);
  p.push(`<p>Popular is not the same as productive. ${both ? `Only ${both} of the 20 most-owned passes ${both === 1 ? 'is' : 'are'}` : 'None of the 20 most-owned passes is'} also among the 20 that earned the most rax.${eff ? ` Per game, the best on the list (10 or more games) is ${tag(eff)} at ${f1(eff.r / eff.g)} rax with ${n0(eff.o)} owners.` : ''}${hid && hid !== eff ? ` The best earner per game with under 2,000 owners is ${tag(hid)} at ${f1(hid.r / hid.g)}.` : ''} Rax here is the base amount, before a pass's rarity multiplies it, and sports pay on different scales, so compare players within one sport.</p>`);
  return { at: c.at, text: p.join(''), sub: `Every player pass on Real owned by 1,000 or more people - ${n0(L.length)} across every sport and season. Owner counts as of ${c.day ? dayOf(c.day) : 'today'}.`,
    rows: `<p class="note" style="margin:0 0 6px">${n0(L.length)} passes</p>` + L.slice(0, 100).map((x, i) => row(i + 1, x.n, `<small>${esc(SP[x.s] || x.s)} ${esc(season(x.s, x.se))}${x.t ? ' · ' + esc(x.t) : ''}</small><small>${x.r != null ? `${n0(x.r)} rax · ${n0(x.g)} games` : 'No games logged'}</small>`, `<span class="rt">${n0(x.o)}<small>owners</small></span>`)).join('') };
}

function movers(c) {
  const L = (c.items || []).filter(x => x.ch > 0).sort((a, b) => b.ch - a.ch); if (L.length < 20) return null;
  const tag = x => `${esc(x.n)} (${esc(SP[x.s] || x.s)})`, two = c.items.filter(x => x.pch != null), up = two.filter(x => x.ch > x.pch).length, down = two.filter(x => x.ch < x.pch).length;
  const hot = two.reduce((a, x) => !a || x.ch - x.pch > a.ch - a.pch ? x : a, null), cold = two.reduce((a, x) => !a || x.pch - x.ch > a.pch - a.ch ? x : a, null);
  const grow = L.filter(x => x.o >= 300 && x.o - x.ch >= 100).reduce((a, x) => !a || x.ch / (x.o - x.ch) > a.ch / (a.o - a.ch) ? x : a, null);
  const sum = {}; for (const x of L) sum[x.s] = (sum[x.s] || 0) + x.ch; const sp = Object.entries(sum).sort((a, b) => b[1] - a[1]);
  const lost = c.items.some(x => x.ch < 0), p = [];
  p.push(`<p>The site saves Real's owner counts and compares each current-season pass with where it stood about a week earlier, scaled to seven days. Only passes with 100 or more owners are counted. In the week to ${dayOf(c.to)}, ${tag(L[0])} added the most, ${n0(L[0].ch)} new owners on the way to ${n0(L[0].o)}.${grow ? ` The fastest growth for a pass with 300 or more owners was ${tag(grow)}, up ${f1(grow.ch / (grow.o - grow.ch) * 100)}% to ${n0(grow.o)}.` : ''}</p>`);
  if (hot && cold && hot.ch > hot.pch && cold.pch > cold.ch) p.push(`<p>Heating up and Cooling off compare this week with the one before. ${tag(hot)} sped up the most (${n0(hot.ch)} new owners after ${n0(hot.pch)}), while ${tag(cold)} slowed the most (${n0(cold.ch)} after ${n0(cold.pch)}). Across the whole list, ${n0(up)} passes gained owners faster than last week and ${n0(down)} gained slower.${lost ? '' : ' No pass on the list lost owners, so cooling off means growing more slowly, not being dropped.'}</p>`);
  p.push(`<p>By sport, ${list(sp.slice(0, 3).map(([s, v]) => `${esc(LONG[s] || s)} passes added ${n0(v)} owners`))}. More owners means more people collecting that player. It does not say what the pass will earn: check <a href="/leaders">rax leaders</a> for what a player has paid so far and <a href="/projections">projections</a> for what is left to play before you buy.</p>`);
  const miss = Object.keys(SP).filter(s => !c.items.some(x => x.s === s)); if (miss.length) p.push(`<p class="note">Not on the list this week, for lack of two recent counts to compare: ${list(miss.map(s => esc(SP[s])))}.</p>`);
  return { at: c.at, text: p.join(''), sub: `Current-season player passes gaining the most owners, week to ${dayOf(c.to)}.`,
    rows: L.slice(0, 100).map((x, i) => row(i + 1, x.n, `<small>${esc(SP[x.s] || x.s)} ${esc(season(x.s, x.se))} · ${n0(x.o)} owners</small>`, `<span class="rt" style="color:#4fc26f">+${n0(x.ch)}<small>${x.pct != null ? '+' + f1(x.pct) + '%' : 'this week'}</small></span>`)).join('') };
}

// Leaders: names and season labels as the page's own buttons have them.
const LEAD = [['nfl', 'NFL', '2026-27'], ['cfb', 'CFB', '2026'], ['nba', 'NBA', '2026-27'], ['cbb', 'CBB', '2026-27'], ['nhl', 'NHL', '2026-27'], ['soccer', 'Soccer', '2026-27'], ['mlb', 'MLB', '2026'], ['wnba', 'WNBA', '2026'], ['golf', 'Golf', '2026']];
function leaders(R) {
  const nfl = (R.nfl || []).filter(x => x.games >= 5); if (nfl.length < 10) return null;
  const parts = [], same = [];
  for (const [k, n, se] of LEAD) { const r = R[k]; if (!r || r.length < 10) continue; const u = k === 'golf' ? 'event' : 'game';
    const reg = r.filter(x => x.games >= 5), pg = [...reg].sort((a, b) => b.raxPerGame - a.raxPerGame).slice(0, 10), t10 = new Set(r.slice(0, 10)); if (pg.length === 10) same.push(`${n} ${pg.filter(x => t10.has(x)).length}`);
    parts.push(`<div><h3 style="font-size:16px;margin:12px 0 4px"><a href="/sports/${k}">${n} ${se}</a></h3><ol style="margin:0;padding-left:22px">${r.slice(0, 5).map(x => `<li><b>${esc(x.player)}</b>${x.team ? ' ' + esc(x.team) : ''} - ${n0(x.rax)} rax in ${n0(x.games)} ${u}${x.games === 1 ? '' : 's'} (${f1(x.raxPerGame)} each)</li>`).join('')}</ol></div>`); }
  return { head: 'NFL 2026-27 · top 50 players with 5+ games',
    rows: nfl.slice(0, 50).map((x, i) => `<tr><td class="r">${i + 1}</td><td><b>${esc(x.player)}</b><span class="tm">${esc(x.team || '')}</span></td><td class="n">${n0(x.games)}</td><td class="n">${n0(x.rax)}</td><td class="n">${f1(x.raxPerGame)}</td><td class="n">${n0(x.bestRax)}</td></tr>`).join(''),
    text: `<h2>Top five in every sport</h2><p class="note">By total rax this season. Tap a sport for its own page, with its top 25 and what to know before boosting.</p><div class="l5">${parts.join('')}</div>`
      + (same.length > 2 ? `<p>How much total rax and rax per game agree depends on the sport. Of each sport's ten biggest earners by total rax, this is how many are also in its top ten per game (5 or more played): ${same.join(', ')}. A low number means the players who earn most each time out play less often, as starting pitchers do in MLB.</p>` : '') };
}

const RN = { 0: 'General', 1: 'Common', 2: 'Uncommon', 3: 'Rare', 4: 'Epic', 5: 'Legendary', 6: 'Mystic', 7: 'Iconic' };
const rb = r => `<span class="rb r${Number(r) || 0}">${esc(RN[r] || 'R' + r)}</span>`;
// The same tables golf2016.html draws, from the same answer (op=g16), shorter where the list is long.
function golf(d, top, offers) {
  const out = {}; if (!d || !d.cnt || !(d.best || []).length) return null;
  const RS = [7, 6, 5, 4, 3, 2, 1, 0], bb = {}, by = {}, bm = {}; let bn = 0, all = 0, bsum = 0;
  const BM = r => r >= 7 ? 100 : r === 6 ? 50 : r === 5 ? 25 : r === 4 ? 15 : 10;
  for (const x of d.best) { bb[x.r] = (bb[x.r] || 0) + x.n; bn += x.n; const m = BM(x.r); bm[m] = (bm[m] || 0) + x.n; bsum += m * x.n; }
  for (const x of d.rar || []) { by[x.r] = (by[x.r] || 0) + x.n; all += x.n; }
  const gen = (d.kinds || []).find(k => k.kind === 'general'), avgB = bsum / bn, hs = ((d.hist && d.hist.seasons) || []).filter(x => x.g150 > 0);
  const S = (f) => hs.reduce((t, x) => t + (Number(f(x)) || 0), 0), G = S(x => x.g150), rpg = G ? S(x => x.r150) / G : 0;
  const kpi = (b, s) => `<div class="kpi"><b>${b}</b><span>${s}</span></div>`;
  out.kpis = kpi(n0(d.cnt.packs), 'packs logged') + (gen ? kpi(n1(gen.avgTotal), 'avg pack value') : '');
  out.lane = `Opened ${akTime(d.cnt.first)} to ${akTime(d.cnt.last)} (Alaska time).`;
  out.best = `<table><tr><th>Best card in the pack</th><th>Packs</th><th>Rate</th><th>About 1 in</th></tr>${RS.filter(r => bb[r]).map(r => `<tr><td>${rb(r)}</td><td>${n0(bb[r])}</td><td>${pct(bb[r], bn)}</td><td>${n0(bn / bb[r])}</td></tr>`).join('')}</table><p class="note">Out of ${n0(bn)} packs read.</p>`;
  out.boost = `<div class="kpis" style="margin-bottom:10px">${kpi(n1(avgB) + 'x', 'average booster a pack')}</div><table><tr><th>Booster</th><th>Packs</th><th>Rate</th><th>About 1 in</th></tr>${[100, 50, 25, 15, 10].filter(m => bm[m]).map(m => `<tr><td>${m}x <span class="note">${m === 10 ? 'Rare or lower' : m === 15 ? 'Epic' : m === 25 ? 'Legendary' : m === 50 ? 'Mystic' : 'Iconic'}</span></td><td>${n0(bm[m])}</td><td>${pct(bm[m], bn)}</td><td>${n0(bn / bm[m])}</td></tr>`).join('')}</table>`;
  if (hs.length) out.bval = `<p class="note">Each season's top 150 golfers by rax (standing in for the world ranking), ${hs[0].season}-${hs[hs.length - 1].season}: <b>${n1(rpg)} rax an event</b>, missed cuts counted as 0 (${pct(S(x => x.c150), G)} of their events).</p><table><tr><th>Booster</th><th>Extra rax an event</th></tr>${[10, 15, 25, 50, 100].map(m => `<tr><td>${m}x</td><td>${n0(rpg * m)}</td></tr>`).join('')}<tr><td>Average pack (${n1(avgB)}x)</td><td>${n0(rpg * avgB)}</td></tr></table>`
    + `<h2 style="margin-top:14px">Boosting the top 100 in 2027</h2><p class="note">The top 100 played about <b>${n1(S(x => x.n100 ? x.g100 / x.n100 : 0) / hs.length)} events each</b> a season, so boosting every one of them every week they play takes about <b>${n0(S(x => x.g100) / hs.length)} boosters</b>.</p><div class="tw"><table><tr><th>Season</th><th>Rax an event (top 150)</th><th>Cut</th><th>Starts (top 100)</th></tr>${hs.slice().reverse().map(x => `<tr><td>${Number(x.season)}</td><td>${n1(x.r150 / x.g150)}</td><td>${pct(x.c150, x.g150)}</td><td>${n0(x.g100)}</td></tr>`).join('')}</table></div>`;
  out.rar = `<table><tr><th>Rarity</th><th>Cards</th><th>Share</th></tr>${RS.filter(r => by[r]).map(r => `<tr><td>${rb(r)}</td><td>${n0(by[r])}</td><td>${pct(by[r], all)}</td></tr>`).join('')}</table>`;
  const play = x => x.et === 'play' ? esc([x.label, x.tour, x.round ? 'R' + x.round : '', x.hole ? 'H' + x.hole : ''].filter(Boolean).join(' · ')) : 'Performance · ' + esc(x.tour || x.day || '');
  out.top = `<table><tr><th>Card</th><th>Player</th><th>Play</th><th>Value</th><th>Mint</th><th>Pulled</th></tr>${(d.top || []).slice(0, 20).map(x => `<tr><td>${rb(x.r)}</td><td class="l">${esc(x.name || '#' + x.pid)}</td><td class="l">${play(x)}</td><td>${n1(x.v)}</td><td>${n0(x.mint)}</td><td>${akTime(x.openedAt)}</td></tr>`).join('')}</table>`;
  out.recent = `<table><tr><th>Opened</th><th>Pack</th><th>Cards</th><th>Best</th><th>Value</th></tr>${(d.recent || []).slice(0, 15).map(p => `<tr><td>${akTime(p.openedAt)}</td><td>${esc(p.label || p.kind)}${p.cost ? ' · ' + n0(p.cost) : ''}</td><td>${n0(p.cards)}</td><td>${p.best != null ? rb(p.best) : '-'}</td><td>${n1(p.total)}</td></tr>`).join('')}</table>`;
  // What the numbers mean, from the same counts.
  const ic = (bb[7] || 0) / bn, big = ((bb[5] || 0) + (bb[6] || 0) + (bb[7] || 0)) / bn, t = [];
  if (ic > 0 && big > 0) t.push(`<p>Expect a Legendary or better in about 1 pack in ${n1(1 / big)}. Iconics are another matter: 1 pack in ${n0(1 / ic)} on average, and averages hide the bad runs. At this rate you would need about ${n0(Math.log(0.5) / Math.log(1 - ic))} packs for an even chance of one, and about ${n0(Math.log(0.1) / Math.log(1 - ic))} for a 90% chance.</p>`);
  if (ic > 0 && rpg) t.push(`<p>Every pack also comes with a booster set by its best card. Most packs give the 10x, 15x or 25x: only ${pct((bb[6] || 0) + (bb[7] || 0), bn)} of packs gave 50x or 100x, yet those few supply ${pct(((bb[6] || 0) * 50 + (bb[7] || 0) * 100), bsum)} of all the booster strength that came out. At ${n1(rpg)} rax an event for a top-150 golfer, a 25x booster is worth about ${n0(rpg * 25)} extra rax in an average event, with missed cuts counted as nothing.</p>`);
  if (top && top.length > 20) { const nn = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''), buy = new Map();
    for (const o of offers || []) if (o.sport === 'GOLF' && String(o.season || '') === '2016') { const k = nn(o.player), b = buy.get(k) || buy.set(k, { u: new Set(), top: 0 }).get(k); b.u.add(o.user); b.top = Math.max(b.top, Number(o.rate) || 0); }
    out.toplist = `<table><tr><th>#</th><th>Player</th><th>Rax</th><th>Events</th><th>Buyers</th></tr>${top.map((r, i) => { const b = buy.get(nn(r.player)); return `<tr><td>${i + 1}</td><td class="l">${esc(r.player)}</td><td>${n0(r.rax)}</td><td>${n0(r.games)}</td><td>${b ? `<b>${b.u.size}</b> <span class="note">top ${n0(b.top)}/1</span>` : '<span class="note">0</span>'}</td></tr>`; }).join('')}</table>`;
    const eff = top.filter(r => r.games >= 10).sort((a, b) => b.rax / b.games - a.rax / a.games)[0];
    t.push(`<p>${esc(top[0].player)} leads the 2016 season with ${n0(top[0].rax)} rax in ${n0(top[0].games)} events, ahead of ${esc(top[1].player)} (${n0(top[1].rax)}) and ${esc(top[2].player)} (${n0(top[2].rax)}).${eff ? ` Per event, among golfers in the top ${top.length} with 10 or more starts, ${eff === top[0] ? 'he is first too' : esc(eff.player) + ' is first'} at ${n1(eff.rax / eff.games)}.` : ''} The Top players tab has the full list.</p>`); }
  t.push('<p class="note">These are counts from packs already opened, not odds published by Real. More on golf: <a href="/learn/golf-best-seasons">the best golf seasons</a> and <a href="/learn/pack-odds-explained">how pack odds work</a>.</p>');
  out.text = t.join('');
  return out;
}

// Price history: the week's most sold players (op=pricehist with no search). Sales counts only, no buyer or seller.
function sales(c) {
  const L = c && c.players; if (!L || L.length < 10) return null;
  const tag = x => `${esc(x.n)} (${esc(SP[x.s] || x.s)} ${esc(season(x.s, x.se))})`, by = countBy(L, x => x.s), nm = (s, n) => `${n} from ${esc(LONG[s] || (s === 'ufc' ? 'UFC' : s))}`;
  return { rows: '<p class="note" style="margin:8px 0 2px">Most sold this week</p>' + L.map(p => `<button class="pl" data-k="${esc(p.k)}"><span><b>${esc(p.n)}</b> <small>${esc(SP[p.s] || (p.s === 'ufc' ? 'UFC' : p.s))} ${esc(season(p.s, p.se))}</small></span><small>${n0(p.sales)} sale${p.sales === 1 ? '' : 's'}</small></button>`).join(''),
    text: `<p>In the last seven days the busiest name was ${tag(L[0])} with ${n0(L[0].sales)} recorded sales, then ${tag(L[1])} with ${n0(L[1].sales)} and ${tag(L[2])} with ${n0(L[2].sales)}. The ${L.length} most-sold players include ${list(by.slice(0, 3).map(([s, n]) => nm(s, n)))}. A player with this many sales has a line you can lean on; one with a handful does not.</p>` };
}
// Tag finder as it opens: the NFL's Iconic tags, closed, the games inside each.
function tags(c) {
  const T = (c.tags || []).filter(t => t.rarity === 'iconic').sort((a, b) => b.hits.length - a.hits.length || a.tag.localeCompare(b.tag)); if (!T.length) return null;
  const n = T.reduce((a, t) => a + t.hits.length, 0), day = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
  const hit = h => `<div class="hit"><span><b>${esc(h.p)}</b>${h.po ? '<span class="po">PLAYOFFS</span>' : ''}<span class="w"> · ${esc(h.pos || '')} ${esc(h.tm || '')}${h.op ? ' vs ' + esc(h.op) : ''} · ${esc(day(h.d))}</span></span><span class="l">${esc(h.line)}</span></div>`;
  return { at: c.at, head: `${n0(n)} game${n === 1 ? '' : 's'} with Iconic performance tags · checked ${akDay(c.at)}`,
    rows: T.map(t => `<details class="tag r-iconic${t.hits.length ? ' has' : ''}"><summary><span class="rar">iconic</span><span><span class="h">${esc(t.tag)}</span><br><span class="d">${esc(t.desc)}</span></span><span class="n">${t.hits.length}</span></summary><div class="hits">${t.hits.length ? t.hits.slice(0, 20).map(hit).join('') : '<div class="none">No game has earned this one yet.</div>'}</div></details>`).join('') };
}

export function makePrePages(kv) {
  const P = {}, seen = {};
  // Read and parsed only when the saved copy is a new one: its time is the first thing in it.
  const load = async (key, build) => { try { const s = await kv().get(key); if (!s) return; const m = /^\{"at":(\d+)/.exec(s); if (m && seen[key] === m[1]) return; build(JSON.parse(s)); if (m) seen[key] = m[1]; } catch (e) {} await new Promise(r => setTimeout(r, 50)); };
  const set = (k, v) => { if (v) P[k] = v; };
  const put = (html, from, to) => html.replace(from, () => to);
  const LISTS = { '/top500': 'top500', '/owners': 'owners', '/movers': 'movers' };
  return {
    async refresh() {
      let team = null;
      await load('passlb_team_v1', c => { team = { items: (c.items || []).slice(0, 1) }; P.team = team; });
      await load('passlb_v1', c => set('top500', top500(c, P.team)));
      await load('ownerlist_v1', c => set('owners', owners(c)));
      await load('movers_v3', c => set('movers', movers(c)));
      await load('tagview_v1_nfl', c => set('tags', tags(c)));
    },
    setLeaders(rows, at) { try { const v = leaders(rows); if (v) P.leaders = { ...v, at }; } catch (e) {} },
    setGolf(d, top, offers) { try { const v = golf(d, top, offers); if (v) P.golf = { ...v, at: d.at }; } catch (e) {} },
    setSales(c) { try { const v = sales(c); if (v) P.sales = { ...v, at: c.at }; } catch (e) {} },
    fill(path, html) {
      if (path === '/pricehist' && P.sales) return put(put(html, '<div id="plist"><p class="empty">Loading…</p></div>', `<div id="plist">${P.sales.rows}</div>`), '<!--PRE_TEXT-->', P.sales.text);
      if (path === '/tags' && P.tags) return put(put(html, '<p class="note" id="head"></p>', `<p class="note" id="head">${P.tags.head}</p>`), '<!--PRE_TAGS-->', P.tags.rows);
      const L = LISTS[path] && P[LISTS[path]];
      if (L) { html = html.replace(/(<p class="note" id="sub">)[^<]*(<\/p>)/, (m, a, b) => a + L.sub + b); html = put(html, '<div id="list"><p class="empty">Loading…</p></div>', `<div id="list">${L.rows}</div>`); return put(html, '<!--PRE_TEXT-->', L.text); }
      if (path === '/leaders' && P.leaders) { const l = P.leaders; html = put(html, '<p class="note" id="head">Loading…</p>', `<p class="note" id="head">${l.head}</p>`); html = put(html, '<tbody id="rows"></tbody>', `<tbody id="rows">${l.rows}</tbody>`); return put(html, '<!--PRE_TEXT-->', l.text); }
      if (path === '/golf2016' && P.golf) { const g = P.golf;
        for (const k of ['kpis', 'lane', 'best', 'boost', 'bval', 'rar', 'top', 'recent', 'toplist']) if (g[k]) html = html.replace(new RegExp(`(<(div|p) class="[^"]*" id="${k}">)(</\\2>)`), (m, a, t, b) => a + g[k] + b);
        return put(html, '<!--PRE_TEXT-->', g.text); }
      return html;
    },
    // When each page's data was last saved, for sitemap.xml.
    dates: () => ({ '/pricehist': P.sales && P.sales.at, '/tags': P.tags && P.tags.at, '/top500': P.top500 && P.top500.at, '/owners': P.owners && P.owners.at, '/movers': P.movers && P.movers.at, '/leaders': P.leaders && P.leaders.at, '/golf2016': P.golf && P.golf.at }),
  };
}
// sitemap.xml's dates: pages whose data refreshes on its own carry that date when it's later than the one in the file.
export function sitemapDates(xml, dates) {
  return xml.replace(/<loc>https:\/\/raxacademy\.app(\/[^<]*)<\/loc><lastmod>([\d-]+)<\/lastmod>/g, (m, p, d) => { const t = dates[p], n = t ? new Date(t).toISOString().slice(0, 10) : ''; return n > d ? m.replace(d + '</lastmod>', n + '</lastmod>') : m; });
}
