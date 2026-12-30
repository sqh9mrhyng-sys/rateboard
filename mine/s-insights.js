/* My Analytics: insights. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h, fig } from './charts.js';
import { T, D, h1, amt, rateOf, notice, beven, P1 } from './kit.js';
const { ctx, records, go, goPass, page, sg, pc, d1, dt, pname, person, spn } = A;
/* ---------- Insights: rules over your own figures, nothing guessed ---------- */
function insights() {
  const X = D(),
    x = ctx(),
    o = [],
    add = (w, t, p, f, k = '') => o.push({ w, t, p, f, k }),
    t = x.T,
    M = [...x.pass().values()],
    inv = X.full ? M.filter(m => m.inv > 0) : [],
    prof = inv.filter(m => m.profit > 0).sort((a, b) => b.profit - a.profit),
    tp = prof.reduce((a, m) => a + m.profit, 0),
    bsp = C.gather(
      inv,
      m => m.p.sp,
      m => m.profit,
    ).sort((a, b) => a.v - b.v),
    loss = bsp.filter(b => b.v < 0),
    tl = loss.reduce((a, b) => a + b.v, 0);
  if (loss.length && x.R.len > 6)
    add(
      9,
      `${spn(loss[0].k)} is ${pc((loss[0].v / tl) * 100)} of what you're down`,
      `${N(-loss[0].v)} rax over ${N(loss[0].n)} passes, before counting what those cards could sell for.`,
      () => go('sports/' + loss[0].k),
      'dn',
    );
  if (prof.length > 10)
    add(
      7,
      `Your top 10 passes made ${pc((prof.slice(0, 10).reduce((a, m) => a + m.profit, 0) / tp) * 100)} of your profit`,
      `${N(prof.length)} of ${N(inv.length)} passes are ahead. The best is ${esc(prof[0].p.name)} at ${sg(prof[0].profit)}.`,
      () => goPass(prof[0].p),
      'up',
    );
  if (prof.length && prof.length <= 10)
    add(
      6,
      `${N(prof.length)} of ${N(inv.length)} passes have paid for themselves`,
      `The best is ${esc(prof[0].p.name)} at ${sg(prof[0].profit)}.`,
      () => goPass(prof[0].p),
      'up',
    );
  const near = inv.filter(m => m.p.own && m.back >= 80 && m.back < 100).sort((a, b) => b.back - a.back);
  if (near.length)
    add(
      8,
      `${near.length === 1 ? '1 pass is' : N(near.length) + ' passes are'} close to breaking even`,
      near
        .slice(0, 4)
        .map(m => `${esc(m.p.name)} (${pc(m.back)})`)
        .join(', ') + '.',
      () => goPass(near[0].p),
      'up',
    );
  const buys = x.ix.filter(i => (X.ty[i] === T('buy_offer') || X.ty[i] === T('buy_auction')) && X.g[i] < 0 && X.r[i] > 0 && P1(i) >= 0),
    pr = C.gather(buys, i => P1(i))
      .map(g => {
        let n = 0,
          over = 0,
          d = 0;
        for (const i of g.l) {
          const r = rateOf(X.sp[i], X.se[i], P1(i));
          if (!r) continue;
          n++;
          const v = -amt(i) - r * X.r[i];
          d += v;
          if (v > 0) over++;
        }
        return { p: g.k, n, over, d };
      })
      .filter(g => g.n >= 4),
    hi = pr.filter(g => g.over / g.n >= 0.75).sort((a, b) => b.d - a.d)[0],
    lo = pr.filter(g => g.over / g.n <= 0.25).sort((a, b) => a.d - b.d)[0];
  if (hi && hi.d > 100)
    add(
      7,
      `You often pay over the odds for ${esc(pname(hi.p))}`,
      `${hi.over} of ${hi.n} buys were above his price on Bulk now, ${N(hi.d)} rax in all.`,
      () => records({ pl: hi.p, ty: [T('buy_offer'), T('buy_auction')] }),
      'dn',
    );
  if (lo && lo.d < -100)
    add(
      6,
      `You buy ${esc(pname(lo.p))} well`,
      `${lo.n - lo.over} of ${lo.n} buys were below his price on Bulk now, ${N(-lo.d)} rax under in all.`,
      () => records({ pl: lo.p, ty: [T('buy_offer'), T('buy_auction')] }),
      'up',
    );
  const pk = x.ix.filter(i => X.ty[i] === T('pack') && X.nc[i]);
  if (pk.length >= 60) {
    const h2 = pk.length >> 1,
      cr = l => {
        const r = l.reduce((a, i) => a + (X.r[i] || 0), 0),
          c = l.reduce((a, i) => a - amt(i), 0);
        return r > 0 ? c / r : null;
      },
      a = cr(pk.slice(0, h2)),
      b = cr(pk.slice(h2));
    if (a && b && Math.abs(b / a - 1) > 0.1)
      add(
        7,
        b > a ? `Packs have been getting you less` : 'Packs have been getting you more',
        `${d1(b)} rax a rating point in your latest ${N(pk.length - h2)} packs, against ${d1(a)} before.`,
        () => go('packs'),
        b > a ? 'dn' : 'up',
      );
    const dear = pk.filter(i => -amt(i) >= 800),
      cd = dear.reduce((a, i) => a - amt(i), 0),
      c0 = pk.reduce((a, i) => a - amt(i), 0);
    if (dear.length > 5)
      add(
        8,
        `Packs costing 800 or more took ${pc((cd / c0) * 100)} of your pack spending`,
        `${N(dear.length)} of ${N(pk.length)} packs. They hold the same number of cards as a 200 rax pack.`,
        () => go('packs'),
        'dn',
      );
  }
  const eff = [
    ['Opening packs', pk.reduce((a, i) => a - amt(i), 0), pk.reduce((a, i) => a + (X.r[i] || 0), 0)],
    ['Buying cards', buys.reduce((a, i) => a - amt(i), 0), buys.reduce((a, i) => a + X.r[i], 0)],
    ['Swaps', C.groupsIn(X, x.ix, 'swap').reduce((a, g) => a + g.cost, 0), C.groupsIn(X, x.ix, 'swap').reduce((a, g) => a + g.rIn, 0)],
    [
      '160s',
      C.groupsIn(X, x.ix, '160')
        .filter(g => g.side === 'bought')
        .reduce((a, g) => a + g.paid - g.recv, 0),
      C.groupsIn(X, x.ix, '160')
        .filter(g => g.side === 'bought')
        .reduce((a, g) => a + g.rIn, 0),
    ],
  ]
    .filter(e => e[2] > 50)
    .map(e => [e[0], e[1] / e[2]])
    .sort((a, b) => a[1] - b[1]);
  if (eff.length > 1)
    add(
      8,
      `${eff[0][0]} ${/s$/.test(eff[0][0]) && eff[0][0] !== 'Opening packs' ? 'have' : 'has'} been your cheapest way to gain rating`,
      eff.map(e => `${e[0]} ${d1(e[1])}`).join(', ') + ' rax a point.',
      () => go('portfolio'),
    );
  const mon = C.gather(
    x.ix.filter(i => X.role[i] === 3),
    i => C.ym(X.day[i]),
    i => amt(i),
  ).sort((a, b) => b.v - a.v);
  if (mon.length > 2)
    add(
      5,
      `${new Date(mon[0].k + '-15').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })} was your best month for earnings`,
      `${N(mon[0].v)} rax, ${pc((mon[0].v / t.earn) * 100)} of everything earned here.`,
      () => {
        const a = C.dnum(mon[0].k + '-01'),
          [y, m] = mon[0].k.split('-').map(Number);
        records({ ty: ['earn_game', 'earn_otd', 'earn_prestige', 'earn_reward'].map(T) }, [a, Math.round((Date.UTC(y, m, 1) - C.DAY0) / C.DAY) - 1]);
      },
      'up',
    );
  const dead = inv.filter(m => m.p.own && m.inv >= 1000 && m.earn < m.inv * 0.05);
  if (dead.length)
    add(
      6,
      `${N(dead.length)} passes with 1,000 or more in them have earned back under 5%`,
      `Together they hold ${N(dead.reduce((a, m) => a + m.inv, 0))} rax: ${dead
        .sort((a, b) => b.inv - a.inv)
        .slice(0, 4)
        .map(m => esc(m.p.name))
        .join(', ')}${dead.length > 4 ? ' and others' : ''}.`,
      () => go('players'),
      'dn',
    );
  const pp = C.gather(
    x.ix.filter(i => X.w[i] >= 0),
    i => X.w[i],
  ).sort((a, b) => b.n - a.n)[0];
  if (pp && pp.n > 20) add(3, `${esc(person(pp.k))} is your most active partner`, `${N(pp.n)} trades together.`, () => go('swaps/' + pp.k));
  const b = beven();
  if (b.days && b.days < 3650)
    add(
      5,
      `At your current pace you'd be even around ${dt(X.today + Math.ceil(b.days))}`,
      `${N(b.left)} rax to go at ${N(b.day)} a day, if you stopped spending.`,
      null,
    );
  return o.sort((a, b2) => b2.w - a.w);
}
function insightList(n) {
  const l = insights().slice(0, n || 99),
    e = fig(
      n ? 'Insights' : 'Worked out from your own records by fixed rules',
      '',
      l.length
        ? h(
            `<ol class="ins">${l.map((i, k) => `<li><button type="button" data-k="${k}"${i.f ? '' : ' class="st"'}><i class="${i.k}"></i><span><b>${i.t}</b><small>${i.p}</small></span></button></li>`).join('')}</ol>`,
          )
        : '<p class="nil">Needs a little more history.</p>',
      n ? { tools: [h('<a class="lk" href="#insights">All insights</a>')] } : {},
    );
  e.addEventListener('click', ev => {
    const b = ev.target.closest('[data-k]');
    if (b && l[b.dataset.k].f) l[b.dataset.k].f();
  });
  return e;
}
page('insights', () => [h1('Insights', "What stands out for the dates and filters you've picked"), notice(), insightList()], { need: 'F' });

export { insightList };
