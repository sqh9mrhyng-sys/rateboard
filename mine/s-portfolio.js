/* My Analytics: portfolio. What you hold, what it's worth, and whether it's paying off. Always all time: what you hold was
   built up over all of it, so a week of dates would say nothing true here. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, h, fig, line, bars, donut } from './charts.js';
import { c1, c2, T, D, F, money, h1, amt, PASS, NF, rateOf } from './kit.js';
const {
  S,
  ctx,
  set,
  facts,
  tiles,
  lead,
  fold,
  parts,
  table,
  seg,
  row,
  box,
  goPass,
  page,
  records,
  sg,
  tone,
  pc,
  d1,
  dt,
  rar,
  passface,
  sc,
  spn,
  RC,
  LS,
} = A;
const LOT = { buy_auction: 1, sell_auction: 1, buy_offer: 1, sell_offer: 1 };
/* A lot of several cards is on file with one rating for the whole lot, and that rating was put on every card in it. This
   shares it out again, so a lot counts once. bad: the passes it touched, whose level-up dates were worked out from it. */
let fixed = null;
function lots() {
  if (fixed && fixed.F === F()) return fixed;
  const X = D(),
    { k: K, i: I, r } = F().fl,
    out = Float64Array.from(r),
    bad = new Set(),
    by = new Map();
  for (let q = 0; q < r.length; q++) if (r[q] && LOT[X.TY[X.ty[I[q]]]]) (by.get(I[q]) || by.set(I[q], []).get(I[q])).push(q);
  for (const [i, l] of by) {
    const all = Math.abs(X.r[i] || 0),
      same = l.filter(q => Math.abs(Math.abs(r[q]) - all) < 0.06);
    if (l.length < 2 || !all || !same.length) continue;
    const known = l.reduce((a, q) => a + (same.includes(q) ? 0 : Math.abs(r[q])), 0),
      each = Math.max(0, all - known) / same.length;
    for (const q of same) {
      out[q] = Math.sign(r[q]) * each;
      bad.add(K[q]);
    }
  }
  return (fixed = { F: F(), r: out, bad });
}
/* The rating each way of getting cards put on each pass, from the figures above. */
function ways(M) {
  const { k: K, f } = F().fl,
    { r } = lots(),
    to = { pack: 'rPack', buy: 'rBuy', swapIn: 'rSwap', in160: 'r160' };
  for (const o of M.values()) o.rPack = o.rBuy = o.rSwap = o.r160 = o.rIn = 0;
  for (let q = 0; q < r.length; q++) {
    const w = to[F().fk[f[q]]],
      o = r[q] > 0 && w && M.get(K[q]);
    if (!o) continue;
    o[w] += r[q];
    o.rIn += r[q];
  }
}
/* All-time totals, the same sums Overview shows for All time. */
function life() {
  const x = ctx(),
    ix = x.all ? x.ix : C.pick(D(), S, D().first, D().today);
  if (x.all) return { ix, t: x.T };
  const t = C.totals(D(), ix),
    nw = C.narrow(S);
  t.pass = D().passes.reduce((a, p) => a + (C.passOk(p, S) ? p.earned || 0 : 0), 0);
  t.other = nw ? 0 : t.earn - t.game - t.otd;
  if (D().led || nw) t.earn = t.pass + t.other;
  t.net = t.earn + t.sales - t.spend;
  return { ix, t };
}
/* Earnings in each of the chart's steps: from the ledger, or from the passes when a sport, player, team or season is picked. */
function earned(ix, bk) {
  if (!C.narrow(S)) return C.series(D(), ix, bk, i => (D().role[i] === C.EARN ? amt(i) : 0));
  const out = new Float64Array(bk.length);
  for (const p of D().passes) {
    const l = C.passOk(p, S) && F().d[p.k];
    if (!l) continue;
    let q = 0;
    for (const [d, v] of l) {
      if (d < bk[0][0]) continue;
      if (d > bk[bk.length - 1][1]) break;
      while (d > bk[q][1]) q++;
      out[q] += v;
    }
  }
  return out;
}
page(
  'portfolio',
  () => {
    const x = ctx(),
      { ix, t } = life(),
      M = C.perPass(D(), F(), S, D().first - 1, D().today, true);
    ways(M);
    const L = [...M.values()],
      s = C.sumPass(L),
      val = x.val(),
      held = L.filter(o => o.p.own && o.p.rating > 0),
      byV = held.filter(o => o.val).sort((a, b) => b.val - a.val),
      teamV = byV.reduce((a, o) => a + (o.p.team ? o.val : 0), 0),
      conc = n => (val ? (byV.slice(0, n).reduce((a, o) => a + o.val, 0) / val) * 100 : null),
      led = D().led,
      end = t.net + val,
      top1 = h1(
        'Portfolio',
        x.all ? '' : 'This page is always all time, because what you hold was built up over all of it. Your other filters still apply.',
      );
    if (!x.all) top1.querySelector('.when').textContent = `All time, since ${dt(D().first)}`;
    const say = lead(
        !held.length
          ? "You don't hold any passes with rating here."
          : !byV.length
            ? `You hold ${N(held.length)} ${held.length === 1 ? 'pass' : 'passes'} with rating here, but none has a price yet.`
            : `What you hold is worth about <b>${N(val)} rax</b>.${led ? ` Sell it all today and you'd finish <b class="${tone(end)}">${N(Math.abs(end))} ${end < 0 ? 'behind' : 'ahead'}</b>.` : ''}`,
      ),
      key = tiles([
        [
          'Worth now',
          held.length && !byV.length ? '–' : N(val),
          {
            k: 'e',
            ex: 'value',
            s: held.length && !byV.length ? 'no price yet' : teamV ? `${N(teamV)} of it is team passes, maybe counted twice` : "after Real's 10%",
            more: teamV
              ? `<p>${N(teamV)} of this is team passes and ${N(val - teamV)} is player passes. A team pass's rating looks to be the same cards your player passes already count, so selling it all may bring in less than this.</p>`
              : '',
          },
        ],
        ['If you sold it all', led ? sg(end) : '–', { k: 'e', c: led ? tone(end) : '', ex: 'ret', s: led ? 'after everything you spent' : NF }],
        [
          'Got back',
          led && t.spend ? pc(((t.earn + t.sales) / t.spend) * 100) : '–',
          { ex: 'back', s: !led ? NF : t.spend ? `of ${N(t.spend)} spent` : 'nothing spent' },
        ],
        ['Passes with rating', N(held.length), { s: `of ${N(L.filter(o => o.p.own).length)} you own`, go: () => A.go('players') }],
      ]);
    return [
      top1,
      say,
      key,
      row(spread(byV, conc), paying(ix)),
      box('folds', cheapest(L, ix), upgrades(), D().full ? whatIf(L, ix) : null, numbers(s, byV, held, val, conc)),
    ];
  },
  { need: 'F' },
);
/* How spread out is it? One chart, three ways to cut it. */
function spread(byV, conc) {
  const grp = (k, nm, c, g) => C.gather(byV, k, o => o.val).map(o => ({ n: nm(o.k), v: o.v, c: c(o.k), go: g(o.k) })),
    cut = {
      pass: () =>
        bars(
          byV.slice(0, 6).map(o => ({
            n: o.p.name,
            s: `${o.p.sn2} ${C.SPN[o.p.sport] || o.p.sport}${o.p.team ? ' team' : ''}`,
            v: o.val,
            pre: passface(o.p, 26),
            go: () => goPass(o.p),
          })),
          { vn: 'Estimated value' },
        ),
      sport: () =>
        donut(
          grp(
            o => o.p.sp,
            spn,
            sc,
            k => () => set({ sp: [k] }),
          ),
          { unit: 'value', label: 'Value by sport' },
        ),
      rarity: () =>
        donut(
          grp(
            o => o.p.rar || 0,
            k => C.RAR[k] || 'General',
            k => RC[k] || RC[0],
            k => (k ? () => set({ ra: k }) : null),
          ),
          { unit: 'value', label: 'Value by rarity' },
        ),
    },
    say = byV.length > 5 ? `Your 5 biggest passes are ${pc(conc(5))} of the value.` : '';
  if (!byV.length) return fig('How spread out is it?', '', '<p class="nil">Nothing you hold here has a price yet.</p>');
  let mode = LS.get('pfcut', 'pass'),
    ch = null;
  if (!cut[mode]) mode = 'pass';
  const holder = h('<div></div>'),
    wrap = h('<div class="pfs"></div>'),
    draw = () => holder.replaceChildren((ch = cut[mode]()));
  draw();
  wrap.append(
    seg(
      [
        ['pass', 'By pass'],
        ['sport', 'By sport'],
        ['rarity', 'By rarity'],
      ],
      mode,
      v => {
        mode = v;
        LS.set('pfcut', v);
        draw();
      },
      'Split the value',
    ),
    holder,
  );
  wrap._table = () => ch._table();
  return fig('How spread out is it?', say, wrap);
}
/* Money in against money back. There's no chart of value over time: past ratings can't be rebuilt well enough. For
   many passes the cards on file don't add up to today's rating, so any such line would miss today's real value. */
function paying(ix) {
  const X = D(),
    bk = C.buckets(X.first, X.today, C.bucketOf(X.today - X.first + 1)),
    by = C.bucketOf(X.today - X.first + 1),
    net = C.cum(C.series(X, ix, bk, i => (X.role[i] === C.SPEND || X.role[i] === C.SALE ? -amt(i) : 0))),
    ear = C.cum(earned(ix, bk));
  if (!net.some(v => v) && !ear.some(v => v))
    return fig('Are earnings covering it?', '', '<p class="nil">No spending or earnings for these filters.</p>');
  return fig(
    'Are earnings covering it?',
    'When earnings are on top, your cards have paid for themselves.',
    line(
      bk.map(b => A.xlab(b, by)),
      [
        { n: 'Spending after sales', c: c1, v: net },
        { n: 'Earnings', c: c2, v: ear, area: 1 },
      ],
      { xt: bk.map(b => A.xfull(b, by)), h: 260, onPick: i => records({}, bk[i]), label: 'Spending after sales against earnings, added up' },
    ),
  );
}
/* What's the cheapest way to get rating? Same sums as the line in Insights. */
function cheapest(L, ix) {
  const X = D(),
    pk = ix.filter(i => X.ty[i] === T('pack') && X.nc[i]),
    bu = ix.filter(i => (X.ty[i] === T('buy_auction') || X.ty[i] === T('buy_offer')) && X.g[i] < 0 && X.r[i] > 0 && X.p[i] >= 0),
    allS = C.groupsIn(X, ix, 'swap'),
    /* The swaps the Swaps and 160s pages count, with a known cost. Earnings from swapped cards are cut down to match. */
    sw = allS.filter(g => g.conf >= 2 && g.known),
    s1 = C.groupsIn(X, ix, '160').filter(g => g.side === 'bought'),
    sum = (l, f) => l.reduce((a, v) => a + f(v), 0),
    part = sum(sw, g => g.rIn) / (sum(allS, g => g.rIn) || 1),
    rows = [
      ['Opening packs', 'rPack', sum(pk, i => -amt(i)), sum(pk, i => X.r[i] || 0)],
      ['Auctions and offers', 'rBuy', sum(bu, i => -amt(i)), sum(bu, i => X.r[i])],
      ['Swaps', 'rSwap', sum(sw, g => g.cost), sum(sw, g => g.rIn)],
      ['160s', 'r160', sum(s1, g => g.paid - g.recv), sum(s1, g => g.rIn)],
    ]
      .map(([n, k, c, r]) => {
        const e = sum(L, o => (o.rIn > 0 ? (o.earn * o[k]) / o.rIn : 0)) * (k === 'rSwap' ? part : 1);
        return { n, c, r, e, per: r > 0 && c > 0 ? c / r : null, back: c > 0 ? (e / c) * 100 : null };
      })
      .filter(o => o.c > 0),
    b = C.top(
      rows.filter(o => o.r > 50),
      o => -o.per,
      1,
    )[0];
  return fold(
    'pf_way',
    "What's the cheapest way to get rating?",
    () => [
      h(
        '<p class="mu">Earned is what your passes have paid, shared out by how much of their rating came each way. Money from cards you sold again is not counted here.</p>',
      ),
      table(
        'eff',
        [
          { k: 'n', n: 'Way', l: 1, f: o => `<b>${o.n}</b>` },
          { k: 'p', n: 'Rax per rating point', f: o => d1(o.per), v: o => o.per, m: 1 },
          { k: 'c', n: 'Cost', f: o => N(o.c), v: o => o.c },
          { k: 'r', n: 'Rating', f: o => N(o.r), v: o => o.r },
          { k: 'e', n: 'Earned', f: o => N(o.e), v: o => o.e },
          { k: 'x', n: 'Earned back', f: o => pc(o.back), v: o => o.back, hide: 1 },
        ],
        rows,
        { sort: 'p', dir: 1 },
      ),
    ],
    { note: b ? `${b.n}, at ${d1(b.per)} rax a rating point` : 'Not enough here to say' },
  );
}
/* Level-ups on the passes still held. A pass that was sold got its money back in the sale, so it can't count as not paid off. */
const steps = () => {
    const { bad } = lots();
    return D()
      .passes.filter(p => p.up && p.own && p.rating > 0 && C.passOk(p, S) && !bad.has(p.i))
      .flatMap(p => p.up.map((u, i) => ({ p, lv: u[0], at: u[1], cost: u[2], add: u[3], back: u[4], i })))
      .filter(u => u.add != null);
  },
  lvl = u => (F().lv[u.p.sport] || [])[u.lv],
  tier = u => (lvl(u) ? lvl(u)[3] : 0),
  lvN = u => (lvl(u) ? lvl(u)[0] : 'Level ' + (u.lv + 1));
function upgrades() {
  const ups = steps(),
    paid = ups.filter(u => u.cost > 0),
    ok = paid.filter(u => u.add >= u.cost).length,
    out = D().passes.filter(p => p.up && p.own && p.rating > 0 && C.passOk(p, S) && lots().bad.has(p.i)).length,
    byT = C.gather(ups, tier)
      .sort((a, b) => a.k - b.k)
      .map(g => {
        const q = g.l.filter(u => u.cost > 0),
          b = q.filter(u => u.back != null);
        return {
          t: g.k,
          n: g.n,
          c: g.l.reduce((a, u) => a + u.cost, 0),
          e: g.l.reduce((a, u) => a + u.add, 0),
          of: q.length,
          paid: q.filter(u => u.add >= u.cost).length,
          days: C.med(b.map(u => u.back - D().dayOf(u.at))),
        };
      }),
    one = (id, l) =>
      table(
        id,
        [
          { k: 'p', n: 'Pass', l: 1, f: u => PASS(u.p) },
          { k: 'l', n: '', l: 1, f: u => `<span class="rt" style="--c:${RC[tier(u)]}">${lvN(u)}</span>` },
          { k: 'c', n: 'Cost', f: u => N(u.cost) },
          { k: 'e', n: 'Added', f: u => N(u.add) },
          { k: 'd', n: 'Net', f: u => money(u.add - u.cost), m: 1 },
        ],
        l,
        { go: u => goPass(u.p), nil: 'None here.' },
      );
  return fold(
    'pf_up',
    'Are rarity upgrades worth it?',
    () => [
      h(
        `<p class="mu">What each step up cost, and the extra rax its higher multiplier has earned since. Only passes you still hold.${out ? ` ${N(out)} more ${out === 1 ? 'is' : 'are'} left out: some of ${out === 1 ? 'its' : 'their'} cards were traded as a lot, so the dates of the steps aren't certain.` : ''}</p>`,
      ),
      parts(
        'pfup',
        [
          [
            'all',
            'By rarity',
            () =>
              table(
                'ups',
                [
                  { k: 't', n: 'Reached', l: 1, f: o => rar(o.t) || 'General', v: o => o.t },
                  { k: 'n', n: 'Times', f: o => N(o.n), v: o => o.n },
                  { k: 'c', n: 'Cost', f: o => N(o.c), v: o => o.c },
                  { k: 'e', n: 'Added', f: o => N(o.e), v: o => o.e },
                  { k: 'd', n: 'Net', f: o => money(o.e - o.c), v: o => o.e - o.c, m: 1 },
                  { k: 'b', n: 'Paid off', f: o => `${N(o.paid)} of ${N(o.of)}`, v: o => (o.of ? o.paid / o.of : null), hide: 1 },
                  { k: 'q', n: 'Typical time', f: o => (o.days == null ? '–' : N(o.days) + ' days'), v: o => o.days, hide: 1 },
                ],
                byT,
              ),
          ],
          [
            'best',
            'Best',
            () =>
              one(
                'upb',
                C.top(
                  ups.filter(u => u.add > u.cost),
                  u => u.add - u.cost,
                  8,
                ),
              ),
          ],
          [
            'not',
            'Not paid off',
            () =>
              one(
                'upw',
                C.top(
                  ups.filter(u => u.add < u.cost),
                  u => u.cost - u.add,
                  8,
                ),
              ),
          ],
        ],
        'Upgrades',
      ),
    ],
    { note: paid.length ? `${N(ok)} of ${N(paid.length)} have paid for themselves so far` : 'None to look at here' },
  );
}
function numbers(s, byV, held, val, conc) {
  const rec = s.earn + s.sale,
    full = D().full;
  return fold(
    'pf_all',
    'All the numbers',
    () =>
      row(
        box(
          'col',
          h('<h2 class="h3">Money on passes</h2>'),
          facts([
            ['Invested', N(s.inv), { ex: 'alloc' }],
            ['Earned', N(s.earn), { ex: 'life' }],
            ['Sold for', N(s.sale), { ex: 'sales' }],
            [
              'Still to get back',
              full ? N(Math.max(0, s.inv - rec)) : '–',
              { s: !full ? NF : s.inv ? pc((rec / s.inv) * 100) + ' has come back' : '' },
            ],
            [
              'If you sold them',
              full ? sg(rec + val - s.inv) : '–',
              {
                k: 'e',
                c: full ? tone(rec + val - s.inv) : '',
                s: full ? 'leaves out fees, rewards and packs with no card list' : NF,
              },
            ],
          ]),
        ),
        box(
          'col',
          h('<h2 class="h3">What you hold</h2>'),
          facts([
            ['Passes with a price', `${N(byV.length)} of ${N(held.length)}`, {}],
            ['Top 5 passes', pc(conc(5)), { s: 'of the value' }],
            ['Top 10 passes', pc(conc(10)), { s: 'of the value' }],
            ['Top 25 passes', pc(conc(25)), { s: 'of the value' }],
          ]),
        ),
      ),
    { note: 'Money on passes and your biggest ones' },
  );
}
/* Five things done differently, priced from his own history. + means it would have left more rax. */
function whatIf(L, ix) {
  const X = D(),
    o = [],
    by = new Map();
  for (let i = 0; i < X.n; i++) {
    if (X.g[i] >= 0 || !(X.r[i] > 0) || (X.ty[i] !== T('buy_auction') && X.ty[i] !== T('buy_offer'))) continue;
    const k = X.sp[i] + ':' + C.ym(X.day[i]);
    (by.get(k) || by.set(k, []).get(k)).push(X.x[i] / X.r[i]);
  }
  let pc0 = 0,
    bc = 0,
    np = 0;
  // Only months with 25 or more buys in that sport: a couple of dear cards isn't a price.
  const price = new Map([...by].filter(([, l]) => l.length >= 25).map(([k, l]) => [k, C.med(l)]));
  for (const i of ix) {
    const m = X.ty[i] === T('pack') && X.nc[i] && price.get(X.sp[i] + ':' + C.ym(X.day[i]));
    if (!m) continue;
    pc0 -= X.a[i];
    bc += (X.r[i] || 0) * m;
    np++;
  }
  if (np > 4)
    o.push([
      'What if I bought cards instead of opening packs?',
      pc0 - bc,
      `${N(np)} packs cost ${N(pc0)}. The same rating at the usual price you paid that month would have cost about ${N(bc)}. Only months where you bought 25 or more cards in that sport are counted.`,
    ]);
  const hi = steps().filter(u => tier(u) >= 6),
    c = hi.reduce((a, u) => a + u.cost, 0),
    e = hi.reduce((a, u) => a + u.add, 0);
  if (hi.length)
    o.push([
      'What if I stopped at Legendary?',
      c - e,
      `Going past Legendary cost ${N(c)} on ${N(new Set(hi.map(u => u.p)).size)} passes you hold and has added ${N(e)} so far. What that rating would sell for isn't counted.`,
    ]);
  let got = 0,
    now = 0,
    n = 0;
  for (const i of ix)
    if ((X.ty[i] === T('sell_offer') || X.ty[i] === T('sell_auction')) && X.g[i] < 0 && X.r[i] > 0) {
      const r = rateOf(X.sp[i], X.se[i], X.p[i]);
      if (r) {
        got += X.a[i];
        now += X.r[i] * r * 0.9;
        n++;
      }
    }
  if (n > 4)
    o.push([
      'What if I kept the cards I sold?',
      now - got,
      `${N(n)} sales brought in ${N(got)}. At today's prices those cards would sell for about ${N(now)}.`,
    ]);
  let pv = 0,
    pe = 0,
    ps = 0;
  for (const q of L)
    if (q.p.own && q.p.rating > 0 && q.p.rate && q.rPack > 0) {
      ps++;
      pv += Math.min(q.rPack, q.p.rating) * q.p.rate * 0.9;
      pe += (q.earn * q.rPack) / q.rIn;
    }
  if (ps > 4)
    o.push([
      'What if I sold my pulls instead of keeping them?',
      pv - pe,
      `On passes you still hold, the rating you pulled is worth about ${N(pv)} today. Keeping it has earned about ${N(pe)}, and you can still sell it.`,
    ]);
  let mine = 0,
    alt = 0,
    na = 0;
  for (const p of X.passes)
    if (p.alt && C.passOk(p, S) && p.earned > 0) {
      mine += p.earned;
      alt += (p.earned * p.alt[1]) / p.alt[2];
      na++;
    }
  if (na > 4)
    o.push([
      "What if I'd picked the season's top earner each time?",
      alt - mine,
      `On ${N(na)} passes, this swaps your player for whoever led that season in rax on the day you started, at the same rating. You could have known it then.`,
    ]);
  return fold(
    'pf_if',
    "What if I'd done it differently?",
    () =>
      o.length
        ? [
            h('<p class="mu">None of this happened. It uses prices and results from your own history.</p>'),
            h(
              `<ul class="wif">${o.map(r => `<li><h3>${r[0]}</h3><span class="${tone(r[1])}">${N(Math.abs(r[1]))} ${r[1] < 0 ? 'worse off' : 'better off'}</span><p>${r[2]}</p></li>`).join('')}</ul>`,
            ),
          ]
        : h('<p class="nil">Not enough history here to say.</p>'),
    { note: o.length ? 'Other ways it could have gone' : 'Not enough history here to say' },
  );
}
