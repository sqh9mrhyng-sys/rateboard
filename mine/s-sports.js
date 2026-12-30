/* My Analytics: sports. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h, fig, line, cols, bars, donut } from './charts.js';
import { c1, c2, T, D, money, h1, nb, lab, full, bySeg, amt, pick, passSport, notice } from './kit.js';
import { txList, txSheet } from './s-tx.js';
import { packSheet } from './s-packs.js';
import { pcols } from './s-players.js';
const { ctx, set, facts, table, row, box, records, go, goPass, page, sg, tone, pc, d1, dt, pname, tag, sc, spn } = A;
/* ---------- Sports ---------- */
page(
  'sports',
  id => {
    const x = ctx(),
      X = D();
    if (id) return sport(+id);
    const M = [...x.pass().values()],
      sps = [...new Set([...x.ix.map(i => X.sp[i]), ...M.map(o => o.p.sp)])].filter(s => s >= 0),
      R1 = sps
        .map(s => sportRow(s, x, M))
        .filter(r => r.spend || r.earn || r.inv)
        .sort((a, b) => b.spend - a.spend),
      tot = R1.reduce((a, r) => a + r.spend, 0),
      bk = nb(),
      top5 = R1.slice(0, 5),
      pS = passSport(bk),
      stack = (r, f) => {
        const l = top5.map(q => ({
          n: spn(q.s),
          c: sc(q.s),
          v: r === 3 ? pS.get(q.s) || new Float64Array(bk.length) : C.series(X, x.ix, bk, i => (X.sp[i] === q.s && X.role[i] === r ? f * amt(i) : 0)),
        }));
        if (R1.length > 5) {
          const st = new Set(top5.map(q => q.s));
          l.push({
            n: 'Others',
            c: 'var(--fld)',
            v:
              r === 3
                ? bk.map((_, i) => [...pS].reduce((a, [k, v]) => a + (st.has(k) ? 0 : v[i]), 0))
                : C.series(X, x.ix, bk, i => (!st.has(X.sp[i]) && X.role[i] === r ? f * amt(i) : 0)),
          });
        }
        return l;
      };
    const T1 = C.gather(M, o => o.p.sp + ':' + o.p.se)
        .map(g => {
          const s = C.sumPass(g.l),
            p = g.l[0].p;
          return { ...s, sp: p.sp, se: p.se, nm: `${spn(p.sp)} ${p.sn2}`, live: p.live };
        })
        .filter(r => r.inv || r.earn),
      S1 = r => `<span class="pn"><i class="sw big" style="--c:${sc(r)}"></i><b>${spn(r)}</b></span>`;
    return [
      h1('Sports', 'Tap a sport to open it.', bySeg()),
      notice(),
      fig(
        'All sports',
        '',
        table(
          'sp',
          [
            { k: 'n', n: 'Sport', l: 1, f: r => S1(r.s), v: r => spn(r.s) },
            { k: 'sp', n: 'Spent', f: r => N(r.spend), v: r => r.spend },
            { k: 'pc', n: 'Share', f: r => pc(tot ? (r.spend / tot) * 100 : null), v: r => r.spend, hide: 1 },
            { k: 'sa', n: 'Sales', f: r => N(r.sales), v: r => r.sales, hide: 1 },
            { k: 'e', n: 'Earned', f: r => N(r.earn), v: r => r.earn },
            { k: 'd', n: 'Net', f: r => money(r.net), v: r => r.net },
            {
              k: 'b',
              n: 'Got back',
              f: r => pc(r.spend && X.led ? ((r.earn + r.sales) / r.spend) * 100 : null),
              v: r => (r.spend ? (r.earn + r.sales) / r.spend : null),
              hide: 1,
            },
            { k: 'pk', n: 'Packs', f: r => N(r.packs), v: r => r.packs, hide: 1 },
            { k: 'pr', n: 'Rating a pack', f: r => d1(r.rpp), v: r => r.rpp, hide: 1 },
            { k: 'cr', n: 'Rax per rating', f: r => d1(r.cpr), v: r => r.cpr, hide: 1 },
            { k: 'ps', n: 'Passes', f: r => N(r.passes), v: r => r.passes, hide: 1 },
            { k: 'v', n: 'Value est.', f: r => N(r.val), v: r => r.val, hide: 1 },
          ],
          R1,
          { sort: 'sp', go: r => go('sports/' + r.s) },
        ),
      ),
      row(
        fig(
          'Spending',
          '',
          donut(
            R1.map(r => ({ n: spn(r.s), v: r.spend, c: sc(r.s), go: () => go('sports/' + r.s) })),
            { unit: 'spent' },
          ),
        ),
        fig(
          'Net cash flow',
          'Earnings and sales, less spending',
          bars(
            [...R1].sort((a, b) => b.net - a.net).map(r => ({ n: spn(r.s), v: r.net, c: 'var(--up)', go: () => go('sports/' + r.s) })),
            { fmt: sg },
          ),
        ),
      ),
      fig('Spending over time', '', cols(lab(), stack(1, -1), { xt: full(), h: 260, onPick: i => pick({}, i) })),
      fig(
        'Share of spending',
        'How your interests moved between sports',
        cols(
          lab(),
          (() => {
            const l = stack(1, -1),
              s = bk.map((_, i) => l.reduce((a, r) => a + r.v[i], 0));
            return l.map(r => ({ ...r, v: r.v.map((v, i) => (s[i] ? (v / s[i]) * 100 : 0)) }));
          })(),
          { xt: full(), h: 220, fmt: v => pc(v, 0), axis: v => v + '%', max: 100 },
        ),
      ),
      fig('Earnings over time', '', cols(lab(), stack(3, 1), { xt: full(), h: 240 })),
      row(
        fig(
          'Rax per rating',
          'What a rating point has cost in packs. Lower is better.',
          bars(
            R1.filter(r => r.cpr)
              .sort((a, b) => a.cpr - b.cpr)
              .map(r => ({ n: spn(r.s), v: r.cpr, c: sc(r.s) })),
            { fmt: d1, vn: 'Rax per rating' },
          ),
        ),
        fig(
          'Got back, over time',
          'Earnings and sales as a share of spending, added up',
          line(
            lab(),
            R1.slice(0, 4).map(r => {
              const sp = C.cum(C.series(X, x.ix, bk, i => (X.sp[i] === r.s && X.role[i] === 1 ? -amt(i) : 0))),
                e1 = pS.get(r.s),
                bk2 = C.cum(C.series(X, x.ix, bk, i => (X.sp[i] === r.s && X.role[i] === 2 ? amt(i) : 0)).map((v, i) => v + (e1 ? e1[i] : 0)));
              return { n: spn(r.s), c: sc(r.s), v: sp.map((v, i) => (v ? (bk2[i] / v) * 100 : 0)) };
            }),
            { xt: full(), h: 260, fmt: v => pc(v), axis: v => v + '%' },
          ),
        ),
      ),
      fig(
        'Season by season',
        'Compare seasons of the same sport, and running seasons with finished ones',
        table(
          'ss',
          [
            {
              k: 'n',
              n: 'Season',
              l: 1,
              f: r =>
                `<span class="pn"><i class="sw big" style="--c:${sc(r.sp)}"></i><b>${esc(r.nm)}</b>${r.live ? tag('Running', 'on') : ''}</span>`,
              v: r => r.nm,
            },
            { k: 'p', n: 'Passes', f: r => N(r.n), v: r => r.n, hide: 1 },
            { k: 'i', n: 'Invested', f: r => N(r.inv), v: r => r.inv },
            { k: 'e', n: 'Earned', f: r => N(r.earn), v: r => r.earn },
            { k: 'd', n: 'Profit', f: r => money(r.profit), v: r => r.profit },
            { k: 'x', n: 'ROI', f: r => pc(r.roi), v: r => r.roi, hide: 1 },
            { k: 'v', n: 'Value est.', f: r => N(r.val), v: r => r.val, hide: 1 },
          ],
          T1,
          {
            sort: 'i',
            go: r => {
              set({ sp: [r.sp], se: r.se }, 1);
              A.bar();
              go('players');
            },
          },
        ),
      ),
    ];
  },
  { need: 'F' },
);
function sportRow(s, x, M) {
  const X = D(),
    ix = x.ix.filter(i => X.sp[i] === s),
    t = C.totals(X, ix),
    l = M.filter(o => o.p.sp === s),
    p = C.sumPass(l);
  let r = 0,
    c = 0,
    n = 0;
  for (const i of ix)
    if (X.ty[i] === T('pack') && X.nc[i]) {
      r += X.r[i] || 0;
      c -= X.a[i];
      n++;
    }
  t.earn = p.earn;
  t.net = t.earn + t.sales - t.spend;
  if (!X.led && x.all) t.net = NaN;
  return {
    s,
    ix,
    t,
    l,
    ...p,
    spend: t.spend,
    sales: t.sales,
    earn: t.earn,
    net: t.net,
    packs: t.packs,
    rpp: n ? r / n : null,
    cpr: r > 0 ? c / r : null,
    rp: r,
    passes: l.filter(o => o.p.own).length,
  };
}
function sport(s) {
  const x = ctx(),
    X = D(),
    r = sportRow(s, x, [...x.pass().values()]),
    inv = r.l.filter(o => o.inv > 0),
    pg = r.ix.filter(i => X.pr[i] != null),
    bp = r.ix.filter(i => (X.ty[i] === T('pack') || X.ty[i] === T('pack_free')) && X.nc[i]),
    top1 = (l, f) => C.top(l, f, 1)[0],
    P1 = (o, v) => (o ? [`${esc(o.p.name)}`, { s: `${v}, ${esc(o.p.sn2)}`, go: () => goPass(o.p) }] : ['–', {}]),
    he = top1(r.l, o => o.earn || null),
    mp = top1(inv, o => o.profit),
    lp = top1(inv, o => -o.profit),
    me = top1(inv, o => o.inv),
    bf = top1(pg, i => X.pr[i]),
    bk = top1(bp, i => X.r[i]),
    ups = r.l.flatMap(o => (o.p.up || []).filter(u => u[4] != null).map(u => u[4] - X.dayOf(u[1])));
  return [
    h('<a class="bk" href="#sports">Sports</a>'),
    h1(
      `<i class="sw big" style="--c:${sc(s)}"></i>${spn(s)}`,
      `${N(r.t.n)} records`,
      (() => {
        const b = h('<button type="button" class="bt">All its records</button>');
        b.onclick = () => records({ sp: [s] });
        return b;
      })(),
    ),
    row(
      box(
        'col',
        facts([
          ['Spent', N(r.spend), { ex: 'spend' }],
          ['Share of all spending', pc(x.T.spend ? (r.spend / x.T.spend) * 100 : null, 1), {}],
          ['Sales', N(r.sales), { ex: 'sales' }],
          ['Earned', N(r.earn), { ex: 'earn' }],
          ['Net', sg(r.net), { c: tone(r.net), ex: 'net' }],
          ['Got back', r.spend && X.led ? pc(((r.earn + r.sales) / r.spend) * 100, 1) : '–', { ex: 'back' }],
          ['Value now', N(r.val), { k: 'e', ex: 'value' }],
        ]),
      ),
      box(
        'col',
        facts([
          [
            'Packs opened',
            N(r.packs),
            { s: r.t.freePacks ? N(r.t.freePacks) + ' free' : '', go: () => records({ sp: [s], ty: [T('pack'), T('pack_free')] }) },
          ],
          ['Rating from packs', N(r.rp), {}],
          ['Rating a pack', d1(r.rpp), {}],
          ['Rax per rating', d1(r.cpr), {}],
          ['Bought from others', N(r.t.buyN), {}],
          ['Sold to others', N(r.t.sellN), {}],
          ['Swaps', N(C.groupsIn(X, r.ix, 'swap').length), {}],
          ['160s', N(C.groupsIn(X, r.ix, '160').length), {}],
          ['Passes held', N(r.passes), {}],
        ]),
      ),
      box(
        'col',
        facts([
          ['Top earner', ...P1(he, he && N(he.earn))],
          ['Most profitable', ...P1(mp, mp && sg(mp.profit))],
          ['Least profitable', ...P1(lp, lp && sg(lp.profit))],
          ['Most invested in', ...P1(me, me && N(me.inv))],
          ['Best flip', bf != null ? esc(pname(X.p[bf])) : '–', { s: bf != null ? sg(X.pr[bf]) : '', go: bf != null ? () => txSheet(bf) : null }],
          [
            'Best pack',
            bk != null ? d1(X.r[bk]) + ' rating' : '–',
            { s: bk != null ? dt(X.day[bk]) : '', go: bk != null ? () => packSheet(bk) : null },
          ],
          ['Typical payback of an upgrade', ups.length ? N(C.med(ups)) + ' days' : '–', { ex: 'est' }],
        ]),
      ),
    ),
    fig(
      'Spending against what came back',
      '',
      line(
        lab(),
        [
          { n: 'Spent', c: c1, v: C.cum(C.series(X, r.ix, nb(), i => (X.role[i] === 1 ? -amt(i) : 0))) },
          {
            n: 'Got back',
            c: c2,
            v: C.cum(
              (e1 => C.series(X, r.ix, nb(), i => (X.role[i] === 2 ? amt(i) : 0)).map((v, i) => v + (e1 ? e1[i] : 0)))(passSport(nb()).get(s)),
            ),
            area: 1,
          },
        ],
        { xt: full(), h: 280, onPick: i => pick({ sp: [s] }, i) },
      ),
    ),
    fig('Passes', '', table('spp', pcols(), r.l, { sort: 'i', go: o => goPass(o.p) })),
    fig('Records', '', txList(r.ix.slice().reverse(), { h: 460 })),
  ];
}

export { sport };
