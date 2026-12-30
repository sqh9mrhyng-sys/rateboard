/* My Analytics: records. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h } from './charts.js';
import { T, D, h1, amt, P1, nameOfTx, season } from './kit.js';
import { txSheet } from './s-tx.js';
import { cardVal } from './s-packs.js';
import { minBox } from './s-market.js';
import { dayPasses, dayEarn } from './s-earnings.js';
import { bestSpan } from './s-earnings.js';
const { S, ctx, set, records, go, goPass, page, sg, pc, d1, dt, pname, person, rar, pface, est, sc, spn, LS } = A;
/* ---------- Records ---------- */
page(
  'records',
  () => {
    const X = D(),
      x = ctx(),
      M = [...x.pass().values()],
      mi = LS.get('rmin', 500),
      mt = LS.get('rmt', 5),
      big = M.filter(o => o.inv >= mi),
      dS = new Map(),
      dN = new Map();
    for (const i of x.ix) {
      if (X.role[i] === 1) dS.set(X.day[i], (dS.get(X.day[i]) || 0) - amt(i));
      if (X.role[i] === 1 || X.role[i] === 2) dN.set(X.day[i], (dN.get(X.day[i]) || 0) + 1);
    }
    const dE = dayEarn(),
      t1 = (l, f) => C.top(l, f, 1)[0],
      by = (l, k) => C.gather(l, k).map(g => ({ k: g.k, ...C.sumPass(g.l) })),
      pl = by(
        M.filter(o => o.p.p >= 0),
        o => o.p.p,
      ),
      sp = by(M, o => o.p.sp),
      se = by(M, o => o.p.sp + ':' + o.p.se),
      seN = k => {
        const [s, y] = String(k).split(':').map(Number);
        return `${C.seasonName(X.sports[s], y)} ${spn(s)}`;
      },
      mon = k => new Date(k + '-15').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      be = big
        .map(o => {
          const u = beDate(o.p);
          return u == null ? null : { o, d: u };
        })
        .filter(Boolean),
      aw = t1(
        x.ix.filter(i => X.ty[i] === T('buy_auction')),
        i => -amt(i),
      ),
      fl = x.ix.filter(i => X.pr[i] != null && X.b[i] >= Math.min(mi, 100)),
      G = C.groupsIn(X, x.ix, 'swap').filter(g => g.conf >= 2),
      pk = x.ix.filter(i => (X.ty[i] === T('pack') || X.ty[i] === T('pack_free')) && X.nc[i]),
      pkD = C.gather(
        pk,
        i => X.day[i],
        i => X.r[i] || 0,
      ),
      w = C.gather(
        x.ix.filter(i => X.w[i] >= 0),
        i => X.w[i],
      ).filter(o => o.n >= mt),
      sw = C.gather(
        G.flatMap(g => [...new Set(g.got.map(P1))].filter(p => p >= 0)),
        p => p,
      ),
      vp = A.CD
        ? t1(
            pk.flatMap(i => (A.CD.packs.byTx.has(i) ? A.CD.packs.cards[A.CD.packs.byTx.get(i)].map(k => [k, i]) : [])),
            r => cardVal(r[0]),
          )
        : null,
      rp = A.CD
        ? t1(
            pk.flatMap(i => (A.CD.packs.byTx.has(i) ? A.CD.packs.cards[A.CD.packs.byTx.get(i)].map(k => [k, i]) : [])),
            r => A.CD.c.r[r[0]] * 1000 + A.CD.c.v[r[0]],
          )
        : null,
      dr = (() => {
        let r = 0,
          b = 0,
          e = null;
        for (const i of pk) {
          if (X.ra[i] >= 5) r = 0;
          else if (++r > b) {
            b = r;
            e = i;
          }
        }
        return [b, e];
      })(),
      big1 = t1(
        x.ix.filter(i => X.role[i] === 1 || X.role[i] === 2),
        i => Math.abs(amt(i)),
      ),
      meth = (X.full ? ['pack', 'buy', 'swapIn', 'in160'] : [])
        .map((k, z) => {
          const rk = ['rPack', 'rBuy', 'rSwap', 'r160'][z],
            c = M.reduce((a, o) => a + o[k], 0),
            e = M.reduce((a, o) => a + (o.rIn > 0 ? (o.earn * o[rk]) / o.rIn : 0), 0);
          return { n: ['Opening packs', 'Buying cards', 'Swaps', '160s'][z], c, r: c > 0 ? ((e - c) / c) * 100 : null };
        })
        .filter(o => o.c >= mi);
    const P = (o, v) => (o ? [esc(o.p.name), `${esc(o.p.sn2)} ${C.SPN[o.p.sport]}`, v(o), () => goPass(o.p), A.passface(o.p, 34)] : null),
      Q = (o, n, v, g, f) => (o ? [n(o), '', v(o), g ? () => g(o) : null, f ? f(o) : ''] : null),
      pf = o => pface(o.k, 34),
      sec = (t, l) => {
        const e = h(
          `<section class="rec"><h2>${t}</h2><ol>${l.map(([n, r], i) => `<li><button type="button" data-i="${i}"${r && r[3] ? '' : ' class="st"'}><small>${n}</small>${r ? `<span class="rf">${r[4] || ''}</span><span class="rn"><b>${r[0]}</b>${r[1] ? `<small>${r[1]}</small>` : ''}</span><strong>${r[2]}</strong>` : '<span class="rn mu">Nothing yet</span>'}</button></li>`).join('')}</ol></section>`,
        );
        e.onclick = ev => {
          const b = ev.target.closest('button');
          if (b && l[b.dataset.i][1] && l[b.dataset.i][1][3]) l[b.dataset.i][1][3]();
        };
        return e;
      },
      up = () => A.show(1),
      sc1 = o => `<i class="sw big" style="--c:${sc(o.k)}"></i>`,
      dayR = (o, f) => (o ? [dt(o[0]), '', f(o[1]), () => records({}, [o[0], o[0]])] : null),
      sR = (o, f) => (o ? [typeof o.k === 'number' ? 'Week of ' + dt(o.k) : mon(o.k), '', f(o.v), null] : null),
      fR = (i, v) => (i != null ? [esc(nameOfTx(i)), `${esc(season(i))}, ${dt(X.day[i])}`, v, () => txSheet(i), pface(P1(i), 34)] : null),
      sm = f => v => f(v);
    return [
      h1(
        'Records',
        'Use the dates above for a year, a month or a season.',
        minBox('rmin', 500, up, 'Invested at least'),
        minBox('rmt', 5, up, 'Trades at least'),
      ),
      h('<div class="recs"></div>'),
    ].map((e, i, a) => {
      if (i)
        e.append(
          sec('Spending', [
            [
              'Biggest investment in one pass',
              P(
                t1(M, o => o.inv),
                o => N(o.inv),
              ),
            ],
            [
              'Most on one player',
              Q(
                t1(pl, o => o.inv),
                o => esc(pname(o.k)),
                o => N(o.inv),
                o => set({ pl: o.k }),
                pf,
              ),
            ],
            [
              'Most on one sport',
              Q(
                t1(sp, o => o.inv),
                o => spn(o.k),
                o => N(o.inv),
                o => go('sports/' + o.k),
                sc1,
              ),
            ],
            [
              'Biggest day',
              dayR(
                t1([...dS], o => o[1]),
                N,
              ),
            ],
            ['Biggest week', sR(bestSpan(dS, 'week'), N)],
            ['Biggest month', sR(bestSpan(dS, 'month'), N)],
            ['Priciest auction won', fR(aw, aw != null ? N(-amt(aw)) : '')],
          ]),
          sec('Earnings', [
            [
              'Top earning pass',
              P(
                t1(M, o => o.earn),
                o => N(o.earn),
              ),
            ],
            [
              'Best game day',
              (() => {
                let b = null;
                for (const p of X.passes)
                  if (C.passOk(p, S))
                    for (const r of A.F.d[p.k] || []) if (r[0] >= x.R.a && r[0] <= x.R.b && (!b || r[1] > b[1])) b = [p, r[1], r[0]];
                return b ? [esc(b[0].name), dt(b[2]), N(b[1]), () => goPass(b[0]), A.passface(b[0], 34)] : null;
              })(),
            ],
            ['Best day', (o => (o ? [dt(o[0]), '', N(o[1]), () => dayPasses(o[0])] : null))(t1([...dE], o => o[1]))],
            ['Best week', sR(bestSpan(dE, 'week'), N)],
            ['Best month', sR(bestSpan(dE, 'month'), N)],
            [
              'Top earning sport',
              Q(
                t1(sp, o => o.earn),
                o => spn(o.k),
                o => N(o.earn),
                o => go('sports/' + o.k),
                sc1,
              ),
            ],
            [
              'Top pass from a finished season',
              P(
                t1(
                  M.filter(o => !o.p.live),
                  o => o.earn || null,
                ),
                o => N(o.earn),
              ),
            ],
          ]),
          sec('Profit', [
            [
              'Most profitable player',
              Q(
                t1(
                  pl.filter(o => o.inv >= mi),
                  o => o.profit,
                ),
                o => esc(pname(o.k)),
                o => sg(o.profit),
                o => set({ pl: o.k }),
                pf,
              ),
            ],
            [
              'Most profitable season',
              Q(
                t1(
                  se.filter(o => o.inv >= mi),
                  o => o.profit,
                ),
                o => seN(o.k),
                o => sg(o.profit),
              ),
            ],
            [
              'Most profitable sport',
              Q(
                t1(
                  sp.filter(o => o.inv >= mi),
                  o => o.profit,
                ),
                o => spn(o.k),
                o => sg(o.profit),
                null,
                sc1,
              ),
            ],
            [
              'Highest ROI',
              P(
                t1(big, o => o.roi),
                o => pc(o.roi),
              ),
            ],
            [
              'Lowest ROI',
              P(
                t1(big, o => -o.roi),
                o => pc(o.roi),
              ),
            ],
            [
              'Biggest loss',
              P(
                t1(big, o => -o.profit),
                o => sg(o.profit),
              ),
            ],
            [
              'Fastest to break even',
              (o => (o ? [esc(o.o.p.name), esc(o.o.p.sn2), N(o.d) + ' days', () => goPass(o.o.p), A.passface(o.o.p, 34)] : null))(t1(be, o => -o.d)),
            ],
            [
              'Slowest to break even',
              (o => (o ? [esc(o.o.p.name), esc(o.o.p.sn2), N(o.d) + ' days', () => goPass(o.o.p), A.passface(o.o.p, 34)] : null))(t1(be, o => o.d)),
            ],
            [
              'Most profit from a small stake',
              P(
                t1(
                  M.filter(o => o.inv > 0 && o.inv < Math.max(1000, mi * 2)),
                  o => o.profit,
                ),
                o => sg(o.profit),
              ),
            ],
          ]),
          sec('Packs', [
            [
              'Best pack',
              fR(
                t1(pk, i => X.r[i]),
                d1(X.r[t1(pk, i => X.r[i])]) + ' rating',
              ),
            ],
            [
              'Worst pack',
              fR(
                t1(pk, i => -X.r[i]),
                d1(X.r[t1(pk, i => -X.r[i])]) + ' rating',
              ),
            ],
            [
              'Most valuable pull ' + est,
              vp && cardVal(vp[0])
                ? [esc(pname(A.CD.c.p[vp[0]])), dt(X.day[vp[1]]), N(cardVal(vp[0])), () => txSheet(vp[1]), pface(A.CD.c.p[vp[0]], 34)]
                : null,
            ],
            [
              'Rarest pull',
              rp
                ? [
                    esc(pname(A.CD.c.p[rp[0]])),
                    `${rar(A.CD.c.r[rp[0]])} ${dt(X.day[rp[1]])}`,
                    d1(A.CD.c.v[rp[0]]),
                    () => txSheet(rp[1]),
                    pface(A.CD.c.p[rp[0]], 34),
                  ]
                : null,
            ],
            [
              'Most packs of one player',
              Q(
                t1(
                  C.gather(
                    pk.filter(i => P1(i) >= 0),
                    i => P1(i),
                  ),
                  o => o.n,
                ),
                o => esc(pname(o.k)),
                o => N(o.n),
                o => set({ pl: o.k }),
                pf,
              ),
            ],
            [
              'Best day of packs',
              (o => (o ? [dt(o.k), N(o.n) + ' packs', d1(o.v) + ' rating', () => records({ ty: [T('pack'), T('pack_free')] }, [o.k, o.k])] : null))(
                t1(pkD, o => o.v),
              ),
            ],
            ['Longest wait for a Legendary or better', dr[1] != null ? [N(dr[0]) + ' packs', 'ended ' + dt(X.day[dr[1]]), '', null] : null],
          ]),
          sec('Trading', [
            ['Best flip', (i => fR(i, i != null ? sg(X.pr[i]) : ''))(t1(fl, i => X.pr[i]))],
            ['Worst flip', (i => fR(i, i != null ? sg(X.pr[i]) : ''))(t1(fl, i => -X.pr[i]))],
            [
              'Most active partner',
              Q(
                t1(w, o => o.n),
                o => esc(person(o.k)),
                o => N(o.n) + ' trades',
                o => go('swaps/' + o.k),
              ),
            ],
            [
              'Most swaps for one player',
              Q(
                t1(sw, o => o.n),
                o => esc(pname(o.k)),
                o => N(o.n),
                o => set({ pl: o.k }),
                pf,
              ),
            ],
            [
              'Most profitable way to get cards',
              (o => (o ? [o.n, `on ${N(o.c)} rax`, pc(o.r) + ' return', () => go('portfolio')] : null))(t1(meth, o => o.r)),
            ],
            ['Biggest single transaction', (i => fR(i, i != null ? sg(amt(i)) : ''))(big1)],
            [
              'Most transactions in a day',
              dayR(
                t1([...dN], o => o[1]),
                N,
              ),
            ],
          ]),
        );
      void a;
      void sm;
      return e;
    });
  },
  { need: 'FC' },
);
function beDate(p) {
  if (!D().full) return null;
  const F = A.F,
    X = D();
  X._be = X._be || new Map();
  if (X._be.has(p.i)) return X._be.get(p.i);
  if (!X._fx) {
    X._fx = X.passes.map(() => []);
    const f = F.fl;
    for (let q = 0; q < f.k.length; q++) {
      const n = F.fk[f.f[q]],
        v = f.v[q];
      if (n === 'direct' || n === 'real' || !v) continue;
      X._fx[f.k[q]].push([X.day[f.i[q]], n === 'sale' || n === 'swapOut' ? v : -v]);
    }
  }
  const l = [...X._fx[p.i], ...(F.d[p.k] || []).map(d => [d[0], d[1]])].sort((a, b) => a[0] - b[0]);
  let s = 0,
    at = null,
    st = l.length ? l[0][0] : 0,
    neg = 0;
  for (const [d, v] of l) {
    s += v;
    if (s < 0) {
      neg = 1;
      at = null;
    } else if (neg && at == null) at = d;
  }
  const r = at != null && s >= 0 ? at - st : null;
  X._be.set(p.i, r);
  return r;
}
