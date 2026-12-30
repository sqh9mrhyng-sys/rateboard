/* My Analytics: portfolio. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, h, fig, line, bars, donut } from './charts.js';
import { c1, c2, T, D, F, money, h1, nb, lab, full, ser, amt, earnSer, pick, PASS, NF, rateOf, notice } from './kit.js';
const { S, ctx, set, facts, table, row, box, goPass, page, sg, tone, pc, d1, rar, passface, sc, spn, RC } = A;
/* ---------- Portfolio ---------- */
page(
  'portfolio',
  () => {
    const x = ctx(),
      all = C.perPass(D(), F(), S, D().first - 1, D().today, true),
      L = [...all.values()],
      P = L.filter(o => o.p.own),
      s = C.sumPass(L),
      val = P.reduce((a, o) => a + (o.val || 0), 0),
      priced = P.filter(o => o.val).length,
      rec = s.earn + s.sale,
      left = s.inv - rec,
      held = P.filter(o => o.p.rating > 0),
      byV = [...held].filter(o => o.val).sort((a, b) => b.val - a.val),
      conc = n => (val ? (byV.slice(0, n).reduce((a, o) => a + o.val, 0) / val) * 100 : null),
      grp = (k, nm, c, g) => C.gather(byV, k, o => o.val).map(o => ({ n: nm(o.k), v: o.v, c: c(o.k), go: g(o.k) }));
    // Value over time: the rating held on each day at today's prices.
    const bk = nb(),
      r = new Float64Array(bk.length),
      fl = F().fl,
      base = new Map();
    let pre = 0;
    for (let q = 0; q < fl.k.length; q++) {
      const p = D().passes[fl.k[q]];
      if (!fl.r[q] || !p.rate || !C.passOk(p, S)) continue;
      const d = D().day[fl.i[q]],
        v = fl.r[q] * p.rate * 0.9;
      if (d < bk[0][0]) {
        pre += v;
        continue;
      }
      let lo = 0,
        hi = bk.length - 1;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        bk[m][1] < d ? (lo = m + 1) : (hi = m);
      }
      if (d <= bk[hi][1]) r[lo] += v;
    }
    r[0] += pre;
    const vt = C.cum(r).map(v => Math.max(0, v));
    void base;
    const spend = ser(i => (D().role[i] === 1 ? -amt(i) : D().role[i] === 2 ? -amt(i) : 0)),
      earn = earnSer(),
      cs = C.cum(spend),
      ce = C.cum(earn);
    const eff = Object.entries({ packs: ['rPack', 'pack'], bought: ['rBuy', 'buy'], swap: ['rSwap', 'swapIn'], s160: ['r160', 'in160'] })
      .map(([k, [rk, ck]]) => {
        const rr = L.reduce((a, o) => a + o[rk], 0),
          c = L.reduce((a, o) => a + o[ck], 0);
        let share = 0;
        for (const o of L) if (o.rIn > 0) share += (o.earn * o[rk]) / o.rIn;
        return {
          n: { packs: 'Opening packs', bought: 'Auctions and direct offers', swap: 'Swaps', s160: '160s' }[k],
          r: rr,
          c,
          per: rr > 0 ? c / rr : null,
          e: share,
          roi: c > 0 ? ((share - c) / c) * 100 : null,
        };
      })
      .filter(o => o.r > 0);
    const ups = D()
        .passes.filter(p => p.up && C.passOk(p, S))
        .flatMap(p => p.up.map((u, i) => ({ p, lv: u[0], at: u[1], cost: u[2], add: u[3], back: u[4], i })))
        .filter(u => u.add != null),
      lvN = u => {
        const l = F().lv[u.p.sport];
        return l && l[u.lv] ? l[u.lv][0] : 'Level ' + (u.lv + 1);
      },
      tier = u => {
        const l = F().lv[u.p.sport];
        return l && l[u.lv] ? l[u.lv][3] : 0;
      },
      byT = C.gather(ups, tier)
        .sort((a, b) => a.k - b.k)
        .map(g => {
          const c = g.l.reduce((a, u) => a + u.cost, 0),
            e = g.l.reduce((a, u) => a + u.add, 0),
            b = g.l.filter(u => u.back != null);
          return { t: g.k, n: g.n, c, e, paid: b.length, days: C.med(b.map(u => u.back - D().dayOf(u.at))) };
        });
    return [
      h1('Portfolio', "What you put in, what came back and what's left. Lifetime figures; the sport, season, player and rarity filters apply."),
      notice(),
      row(
        box(
          'col',
          facts([
            ['Invested in passes', N(s.inv), { ex: 'alloc' }],
            ['Earned back', N(s.earn), { ex: 'life' }],
            ['Net from sales', N(s.sale), { ex: 'sales' }],
            [
              'Not yet recovered',
              D().full ? N(Math.max(0, left)) : '–',
              { s: !D().full ? NF : s.inv ? pc((rec / s.inv) * 100, 1) + ' recovered' : '' },
            ],
            ['Value now', N(val / 0.9), { k: 'e', ex: 'value', s: `${N(priced)} of ${N(held.length)} passes with rating have a price` }],
            ['If you sold it all', N(val), { k: 'e', ex: 'value', s: "after Real's 10%" }],
            [
              'Return with value',
              D().full ? sg(rec + val - s.inv) : '–',
              { k: 'e', c: D().full ? tone(rec + val - s.inv) : '', ex: 'ret', s: D().full ? '' : NF },
            ],
          ]),
        ),
        box(
          'col2',
          fig(
            'Portfolio value over time',
            "Rating you held each day at <b>today's</b> prices, so this shows growth in what you hold, not price swings.",
            line(lab(), [{ n: 'Estimated value', c: c1, v: vt, area: 1 }], { xt: full(), h: 280, label: 'Estimated portfolio value' }),
          ),
        ),
      ),
      row(
        fig(
          'By sport',
          'Share of estimated value',
          donut(
            grp(
              o => o.p.sp,
              spn,
              sc,
              k => () => set({ sp: [k] }),
            ),
            { unit: 'value' },
          ),
        ),
        fig(
          'By rarity',
          'Share of estimated value',
          donut(
            grp(
              o => o.p.rar || 0,
              k => C.RAR[k] || 'General',
              k => RC[k] || RC[0],
              k => (k ? () => set({ ra: k }) : null),
            ),
            { unit: 'value' },
          ),
        ),
      ),
      row(
        fig(
          'Biggest holdings',
          `Your top 5 passes hold ${pc(conc(5))} of the value, top 10 ${pc(conc(10))}, top 25 ${pc(conc(25))}.`,
          bars(
            byV.slice(0, 9).map(o => ({ n: o.p.name, s: `${o.p.sn2} ${C.SPN[o.p.sport]}`, v: o.val, pre: passface(o.p, 26), go: () => goPass(o.p) })),
            { vn: 'Estimated value' },
          ),
        ),
        fig(
          'Break-even progress',
          "Net spending against earnings, added up. Where they meet, you're even.",
          line(
            lab(),
            [
              { n: 'Net spending', c: c1, v: cs },
              { n: 'Earnings', c: c2, v: ce },
            ],
            { xt: full(), h: 300, onPick: i => pick({}, i) },
          ),
        ),
      ),
      fig(
        'Which way of getting cards works best',
        "Cost is what each way really cost after swaps moved it around. Earnings are shared by how much of each pass's rating came that way.",
        table(
          'eff',
          [
            { k: 'n', n: 'Method', l: 1, f: o => `<b>${o.n}</b>` },
            { k: 'r', n: 'Rating gained', f: o => N(o.r), v: o => o.r },
            { k: 'c', n: 'Cost', f: o => N(o.c), v: o => o.c },
            { k: 'p', n: 'Rax per rating', f: o => d1(o.per), v: o => o.per },
            { k: 'e', n: 'Earnings share', f: o => N(o.e), v: o => o.e },
            { k: 'x', n: 'Return', f: o => `<span class="${tone(o.roi)}">${pc(o.roi)}</span>`, v: o => o.roi },
          ],
          eff,
          { sort: 'p', dir: 1 },
        ),
      ),
      fig(
        'Rarity upgrades',
        'What each step up cost, and the extra rax the higher multiplier has earned since. Worked out from your rating on each day.',
        table(
          'ups',
          [
            { k: 't', n: 'Reached', l: 1, f: o => rar(o.t), v: o => o.t },
            { k: 'n', n: 'Times', f: o => N(o.n), v: o => o.n },
            { k: 'c', n: 'Cost', f: o => N(o.c), v: o => o.c },
            { k: 'e', n: 'Extra earned', f: o => N(o.e), v: o => o.e },
            { k: 'd', n: 'Net', f: o => money(o.e - o.c), v: o => o.e - o.c },
            { k: 'b', n: 'Paid off', f: o => `${N(o.paid)} of ${N(o.n)}`, v: o => o.paid / o.n, hide: 1 },
            { k: 'q', n: 'Typical time', f: o => (o.days == null ? '–' : N(o.days) + ' days'), v: o => o.days, hide: 1 },
          ],
          byT,
        ),
      ),
      row(
        fig(
          'Upgrades most worth it',
          '',
          table(
            'upb',
            [
              { k: 'p', n: 'Pass', l: 1, f: u => PASS(u.p) },
              { k: 'l', n: 'Step', l: 1, f: u => `<span class="rt" style="--c:${RC[tier(u)]}">${lvN(u)}</span>` },
              { k: 'c', n: 'Cost', f: u => N(u.cost) },
              { k: 'e', n: 'Extra', f: u => N(u.add) },
              { k: 'd', n: 'Net', f: u => money(u.add - u.cost) },
            ],
            C.top(ups, u => u.add - u.cost, 8),
            { go: u => goPass(u.p) },
          ),
        ),
        fig(
          'Upgrades not paid off yet',
          '',
          table(
            'upw',
            [
              { k: 'p', n: 'Pass', l: 1, f: u => PASS(u.p) },
              { k: 'l', n: 'Step', l: 1, f: u => `<span class="rt" style="--c:${RC[tier(u)]}">${lvN(u)}</span>` },
              { k: 'c', n: 'Cost', f: u => N(u.cost) },
              { k: 'e', n: 'Extra', f: u => N(u.add) },
              { k: 'd', n: 'Net', f: u => money(u.add - u.cost) },
            ],
            C.top(
              ups.filter(u => u.add < u.cost),
              u => u.cost - u.add,
              8,
            ),
            { go: u => goPass(u.p) },
          ),
        ),
      ),
      D().full ? whatIf(L, ups, tier) : null,
    ];
  },
  { need: 'F' },
);
function whatIf(L, ups, tier) {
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
  for (const i of ctx().ix)
    if (X.ty[i] === T('pack') && X.r[i] > 0) {
      const m = C.med(by.get(X.sp[i] + ':' + C.ym(X.day[i])) || []);
      if (m) {
        pc0 -= X.a[i];
        bc += X.r[i] * m;
        np++;
      }
    }
  if (np > 4)
    o.push([
      "If you'd bought the same rating instead of opening packs",
      pc0 - bc,
      `${N(np)} packs cost ${N(pc0)}. The same rating at what you paid other collectors that month would have cost about ${N(bc)}.`,
    ]);
  const hi = ups.filter(u => tier(u) >= 6),
    c = hi.reduce((a, u) => a + u.cost, 0),
    e = hi.reduce((a, u) => a + u.add, 0);
  if (hi.length)
    o.push([
      "If you'd stopped at Legendary",
      c - e,
      `Going past Legendary cost ${N(c)} on ${N(new Set(hi.map(u => u.p)).size)} passes and has added ${N(e)} so far. The value of that rating isn't counted.`,
    ]);
  let got = 0,
    now = 0,
    n = 0;
  for (const i of ctx().ix)
    if ((X.ty[i] === T('sell_offer') || X.ty[i] === T('sell_auction')) && X.g[i] < 0 && X.r[i] > 0) {
      const r = rateOf(X.sp[i], X.se[i], X.p[i]);
      if (r) {
        got += X.a[i];
        now += X.r[i] * r * 0.9;
        n++;
      }
    }
  if (n > 4)
    o.push(["If you'd kept the cards you sold", now - got, `${N(n)} cards brought in ${N(got)}. At today's prices they'd sell for about ${N(now)}.`]);
  let pv = 0,
    pe = 0,
    ps = 0;
  for (const q of L)
    if (q.pack > 0 && q.rIn > 0 && q.p.rate) {
      ps++;
      pv += q.rPack * q.p.rate * 0.9;
      pe += (q.earn * q.rPack) / q.rIn;
    }
  if (ps > 4)
    o.push([
      "If you'd sold your pulls instead of keeping them",
      pv - pe,
      `The rating you pulled is worth about ${N(pv)} at today's prices. Keeping it has earned about ${N(pe)}, and you still have the cards.`,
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
      "If you'd picked the season's top earner each time",
      alt - mine,
      `For ${N(na)} passes: whoever led that season in rax <i>on the day you started</i>, at your same rating. It uses nothing you couldn't have known then.`,
    ]);
  return fig(
    'What if',
    'Hypothetical. These use prices and results from your own history, not anything that happened.',
    o.length
      ? h(`<ul class="wif">${o.map(r => `<li><b>${r[0]}</b><span class="${tone(r[1])}">${sg(r[1])}</span><p>${r[2]}</p></li>`).join('')}</ul>`)
      : '<p class="nil">Not enough history in these dates to say.</p>',
  );
}
