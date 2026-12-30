/* My Analytics: insights. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h, fig } from './charts.js';
import { T, D, h1, amt, rateOf, beven, P1, PASS, money } from './kit.js';
import { dayEarn } from './s-earnings.js';
const { S, ctx, records, go, goPass, page, sg, pc, d1, dt, pname, person, spn, lead, table, sheet, explain } = A;
/* ---------- Insights: rules over your own figures, nothing guessed ----------
   Each one is { w: weight, k: 'up' going well | 'dn' costing you | '' worth knowing, t: the finding, p: why it matters,
   a: what tapping does, f: the tap }. */
const list = l => (l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0]);
/* A pass list in a sheet, for the findings that are about more than one pass. */
const passSheet = (title, note, id, rows, label, fig1) => {
  const d = sheet(title, `<p>${note}</p>`);
  A.$('.shb', d).append(
    table(
      id,
      [
        { k: 'p', n: 'Pass', l: 1, f: m => PASS(m.p) },
        { k: 's', n: label, f: fig1, m: 1 },
        { k: 'i', n: 'Invested', f: m => N(m.inv) },
        { k: 'b', n: 'Got back', f: m => N(m.earn + m.sale) },
      ],
      rows,
      {
        go: m => {
          d.close();
          goPass(m.p);
        },
      },
    ),
  );
};
function insights() {
  const X = D(),
    x = ctx(),
    o = [],
    add = (w, k, t, p, a, f) => o.push({ w, k, t, p, a, f }),
    M = [...x.pass().values()],
    inv = X.full ? M.filter(m => m.inv > 0) : [],
    prof = inv.filter(m => m.profit > 0).sort((a, b) => b.profit - a.profit),
    tp = prof.reduce((a, m) => a + m.profit, 0),
    when = x.all ? '' : ' in these dates';
  /* Net by sport, worked out the way the Sports section does it (earnings + sales - spending), so the two agree. */
  if ((X.led || !x.all) && x.R.len > 6 && S.sp.length !== 1) {
    const sp = new Map(),
      add1 = (s, v) => s >= 0 && sp.set(s, (sp.get(s) || 0) + v);
    for (const i of x.ix) if (X.role[i] === C.SPEND || X.role[i] === C.SALE) add1(X.sp[i], amt(i));
    for (const m of M) add1(m.p.sp, m.earn);
    const loss = [...sp].filter(e => e[1] <= -1).sort((a, b) => a[1] - b[1]),
      total = loss.reduce((a, e) => a + e[1], 0);
    if (loss.length) {
      const [s, v] = loss[0];
      add(
        9,
        'dn',
        loss.length === 1 ? `${spn(s)} is the only sport losing rax` : `${spn(s)} is losing you the most rax`,
        `${N(-v)} rax more spent than sales and pass earnings brought back${when}. ${
          loss.length === 1
            ? 'Every other sport has at least broken even.'
            : `That is ${pc((v / total) * 100)} of the losses across your ${N(loss.length)} losing sports.`
        } Cards you still hold aren't counted.`,
        `Open ${spn(s)}`,
        () => go('sports/' + s),
      );
    }
  }
  if (prof.length > 10)
    add(
      7,
      'up',
      `Your best 10 passes made ${pc((prof.slice(0, 10).reduce((a, m) => a + m.profit, 0) / tp) * 100)} of your winnings`,
      `${N(prof.length)} of ${N(inv.length)} passes you put rax into are ahead${when}. The best of them is ${esc(prof[0].p.name)} at ${sg(prof[0].profit)}.`,
      `Open ${esc(prof[0].p.name)}`,
      () => goPass(prof[0].p),
    );
  if (prof.length && prof.length <= 10)
    add(
      6,
      'up',
      `${N(prof.length)} of ${N(inv.length)} passes you put rax into ${prof.length === 1 ? 'is' : 'are'} ahead`,
      `The best of them is${esc(prof[0].p.name)} at ${sg(prof[0].profit)}${when}.`,
      `Open ${esc(prof[0].p.name)}`,
      () => goPass(prof[0].p),
    );
  /* Breaking even and barely returning are about a pass's whole life, so only for all time. */
  const near = x.all ? inv.filter(m => m.p.own && m.back >= 80 && m.back < 100).sort((a, b) => b.back - a.back) : [];
  if (near.length) {
    const short = m => m.inv - m.earn - m.sale,
      one = near.length === 1;
    add(
      8,
      'up',
      one ? `${esc(near[0].p.name)} is close to breaking even` : `${N(near.length)} passes are close to breaking even`,
      `${one ? 'It has' : 'Each has'} brought back at least 80% of what you put in. ${N(near.reduce((a, m) => a + short(m), 0))} more rax ${one ? 'does it' : 'covers all of them'}.`,
      one ? `Open ${esc(near[0].p.name)}` : `See all ${N(near.length)}`,
      () =>
        one ? goPass(near[0].p) : passSheet('Close to breaking even', 'Closest first.', 'insnear', near, 'Still short', m => N(Math.ceil(short(m)))),
    );
  }
  const dead = x.all ? inv.filter(m => m.p.own && m.inv >= 1000 && m.earn + m.sale < m.inv * 0.05).sort((a, b) => b.inv - a.inv) : [];
  if (dead.length) {
    const one = dead.length === 1;
    add(
      6,
      'dn',
      one ? `${esc(dead[0].p.name)} has brought back under 5%` : `${N(dead.length)} big passes have brought back under 5%`,
      `You put ${N(dead.reduce((a, m) => a + m.inv, 0))} rax into ${one ? 'him' : 'them'}, 1,000 or more ${one ? 'on one pass' : 'each'}, and ${N(dead.reduce((a, m) => a + m.earn + m.sale, 0))} has come back from earnings and sales.`,
      one ? `Open ${esc(dead[0].p.name)}` : `See all ${N(dead.length)}`,
      () => (one ? goPass(dead[0].p) : passSheet('Brought back under 5%', 'Most rax put in first.', 'insdead', dead, 'Behind', m => money(m.profit))),
    );
  }
  const BUY = () => [T('buy_offer'), T('buy_auction')],
    buys = x.ix.filter(i => (X.ty[i] === T('buy_offer') || X.ty[i] === T('buy_auction')) && X.g[i] < 0 && X.r[i] > 0 && P1(i) >= 0),
    pr = C.gather(buys, i => P1(i))
      .map(g => {
        let n = 0,
          over = 0,
          d = 0,
          now = 0;
        for (const i of g.l) {
          const r = rateOf(X.sp[i], X.se[i], P1(i));
          if (!r) continue;
          n++;
          const v = -amt(i) - r * X.r[i];
          d += v;
          now += r * X.r[i];
          if (v > 0) over++;
        }
        return { p: g.k, n, over, d, now };
      })
      .filter(g => g.n >= 4),
    hi = pr.filter(g => g.over / g.n >= 0.75).sort((a, b) => b.d - a.d)[0],
    lo = pr.filter(g => g.over / g.n <= 0.25).sort((a, b) => a.d - b.d)[0];
  if (hi && hi.d > 100)
    add(
      7,
      'dn',
      `You paid ${N(hi.d)} rax over today's price for ${esc(pname(hi.p))}`,
      `${N(hi.over)} of ${N(hi.n)} buys cost more than his cards go for on Bulk today (${N(hi.now + hi.d)} paid, ${N(hi.now)} at today's price). His price may have fallen since you bought.`,
      'See your buys of him',
      () => records({ pl: hi.p, ty: BUY() }),
    );
  if (lo && lo.d < -100)
    add(
      6,
      'up',
      `You paid ${N(-lo.d)} rax under today's price for ${esc(pname(lo.p))}`,
      `${N(lo.n - lo.over)} of ${N(lo.n)} buys cost no more than his cards go for on Bulk today (${N(lo.now + lo.d)} paid, ${N(lo.now)} at today's price). His price may have risen since you bought.`,
      'See your buys of him',
      () => records({ pl: lo.p, ty: BUY() }),
    );
  const pk = x.ix.filter(i => X.ty[i] === T('pack') && X.nc[i]),
    cr = l => {
      const r = l.reduce((a, i) => a + (X.r[i] || 0), 0),
        c = l.reduce((a, i) => a - amt(i), 0);
      return r > 0 ? c / r : null;
    };
  if (pk.length >= 60) {
    const h2 = pk.length >> 1,
      a = cr(pk.slice(0, h2)),
      b = cr(pk.slice(h2));
    if (a && b && Math.abs(b / a - 1) > 0.1)
      add(
        7,
        b > a ? 'dn' : 'up',
        `Your newer packs give rating for ${pc(Math.abs(b / a - 1) * 100)} ${b > a ? 'more' : 'less'} rax`,
        `Your latest ${N(pk.length - h2)} packs cost ${d1(b)} rax a rating point. The ${N(h2)} before them cost ${d1(a)}.`,
        'Open Packs',
        () => go('packs'),
      );
    const dear = pk.filter(i => -amt(i) >= 800),
      rest = pk.filter(i => -amt(i) < 800),
      cd = dear.reduce((s, i) => s - amt(i), 0),
      c0 = pk.reduce((s, i) => s - amt(i), 0),
      dr = cr(dear),
      rr = cr(rest);
    if (dear.length > 5 && dr && rr)
      add(
        8,
        dr > rr ? 'dn' : '',
        `Packs of 800 rax or more took ${pc((cd / c0) * 100)} of your pack spending`,
        `In those ${N(dear.length)} packs a rating point cost ${d1(dr)} rax, against ${d1(rr)} in your cheaper ones.`,
        'Open Packs',
        () => go('packs'),
      );
  }
  /* Swaps are left out: they give up rating to get rating, so a price per point beside packs and buys would mislead. */
  const s16 = C.groupsIn(X, x.ix, '160').filter(g => g.side === 'bought'),
    eff = [
      ['Opening packs', 'from packs', pk.reduce((a, i) => a - amt(i), 0), pk.reduce((a, i) => a + (X.r[i] || 0), 0)],
      ['Buying cards', 'buying single cards', buys.reduce((a, i) => a - amt(i), 0), buys.reduce((a, i) => a + X.r[i], 0)],
      ['160s', 'from 160s', s16.reduce((a, g) => a + g.paid - g.recv, 0), s16.reduce((a, g) => a + g.rIn, 0)],
    ]
      .filter(e => e[3] > 50 && e[2] > 0)
      .map(e => [e[0], e[1], e[2] / e[3]])
      .sort((a, b) => a[2] - b[2]);
  if (eff.length > 1)
    add(
      8,
      '',
      `${eff[0][0]} ${eff[0][0] === '160s' ? 'are' : 'is'} your cheapest way to get rating`,
      `A rating point${when} cost you ${list(eff.map(e => `${d1(e[2])} rax ${e[1]}`))}.`,
      'Open Portfolio',
      () => go('portfolio'),
    );
  /* Real's ledger pays all sports as one daily sum, so a month can't be split by sport or player. */
  const mon = C.narrow(S)
    ? []
    : C.gather(
        [...dayEarn()] /* by game day, the same as Earnings and Records */,
        e => C.ym(e[0]),
        e => e[1],
      ).sort((a, b) => b.v - a.v);
  if (mon.length > 2) {
    const m = new Date(mon[0].k + '-15').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      all = mon.reduce((a, g) => a + g.v, 0);
    add(
      5,
      'up',
      `${m} was your best month for earnings`,
      `${N(mon[0].v)} rax by game day, ${pc((mon[0].v / all) * 100)} of the earnings in your rax history${when}.`,
      "See that month's earnings",
      () => {
        const a = C.dnum(mon[0].k + '-01'),
          [y, mo] = mon[0].k.split('-').map(Number);
        records({ ty: ['earn_game', 'earn_otd', 'earn_prestige', 'earn_reward'].map(T) }, [a, Math.round((Date.UTC(y, mo, 1) - C.DAY0) / C.DAY) - 1]);
      },
    );
  }
  const pp = C.gather(
    x.ix.filter(i => X.w[i] >= 0),
    i => X.w[i],
  ).sort((a, b) => b.n - a.n)[0];
  if (pp && pp.n > 20)
    add(3, '', `You trade with ${esc(person(pp.k))} more than anyone`, `${N(pp.n)} trades between you${when}.`, 'See your trades together', () =>
      go('swaps/' + pp.k),
    );
  const b = C.narrow(S) ? {} : beven();
  if (b.days && b.days < 3650)
    add(
      5,
      '',
      `You could be even around ${dt(X.today + Math.ceil(b.days))}`,
      `${N(b.left)} rax to go at ${N(b.day)} a day, your pace over the last 30 days, if you stop spending.`,
      'How this is worked out',
      () => explain('Break-even', 'beven'),
    );
  return o.sort((a, b2) => b2.w - a.w);
}
const KINDS = [
  ['up', 'Going well', '▲'],
  ['dn', 'Costing you', '▼'],
  ['', 'Worth knowing', '●'],
];
/* One list of findings. tag: say on each row which kind it is (when they aren't under a heading that says so). */
function rowsOf(l, tag) {
  const e = h(
    `<ol class="ins inx">${l
      .map((i, k) => {
        const [, name, mark] = KINDS.find(z => z[0] === i.k);
        return `<li><button type="button" data-k="${k}"><span class="ik ${i.k}" aria-hidden="true">${mark}</span><span>${tag ? `<span class="iw ${i.k}">${name}</span>` : ''}<b>${i.t}</b><small>${i.p}</small><span class="ia">${i.a} <span aria-hidden="true">›</span></span></span></button></li>`;
      })
      .join('')}</ol>`,
  );
  e.addEventListener('click', ev => {
    const b = ev.target.closest('[data-k]');
    if (b) l[b.dataset.k].f();
  });
  return e;
}
const none = () => (A.chips().length ? 'Nothing stands out for these filters.' : 'Not enough happened in these dates to say anything yet.');
/* The top few, for Overview. */
function insightList(n) {
  const l = insights().slice(0, n || 99);
  return fig('Insights', '', l.length ? rowsOf(l, 1) : `<p class="nil">${none()}</p>`, {
    tools: [h('<a class="lk" href="#insights">All insights</a>')],
  });
}
page(
  'insights',
  () => {
    const l = insights(),
      by = KINDS.map(([k, n, mark]) => [k, n, mark, l.filter(i => i.k === k)]).sort(
        (a, b) => ['dn', 'up', ''].indexOf(a[0]) - ['dn', 'up', ''].indexOf(b[0]),
      ),
      n = k => l.filter(i => i.k === k).length,
      bits = [
        n('dn') && `<b class="dn">${n('dn')}</b> ${n('dn') === 1 ? 'thing is' : 'things are'} costing you`,
        n('up') && `<b class="up">${n('up')}</b> ${n('up') === 1 ? 'is' : 'are'} going well`,
        n('') && `<b>${n('')}</b> ${n('') === 1 ? 'is' : 'are'} worth knowing`,
      ].filter(Boolean);
    return [
      h1('Insights'),
      lead(l.length ? list(bits) + '.' : none()),
      ...by.filter(g => g[3].length).map(g => fig(g[1], '', rowsOf(g[3]))),
      l.length ? h('<p class="infine">All worked out from your own records.</p>') : null,
    ];
  },
  { need: 'F' },
);

export { insightList };
