/* My Analytics: records. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h } from './charts.js';
import { T, D, h1, amt, P1, nameOfTx, packName, season, rateOf } from './kit.js';
import { txSheet } from './s-tx.js';
import { minBox } from './s-market.js';
import { dayPasses, dayEarn, bestSpan } from './s-earnings.js';
import { sportRow } from './s-sports.js';
const { ctx, set, records, go, goPass, page, lead, fold, parts, box, sg, pc, d1, dt, pname, person, rar, pface, est, spn, LS, PH, S } = A;
/* ---------- Records ---------- */
const GROUPS = [
    ['days', 'Days'],
    ['passes', 'Passes'],
    ['trades', 'Trades'],
    ['packs', 'Packs'],
  ],
  WAYS = ['Opening packs', 'Buying cards', 'Swaps', '160s'];
A.PH.addEventListener('change', () => {
  if (location.hash === '#records') A.show(1);
});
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
      if (X.role[i] === C.SPEND) dS.set(X.day[i], (dS.get(X.day[i]) || 0) - amt(i));
      if (X.role[i] === C.SPEND || X.role[i] === C.SALE) dN.set(X.day[i], (dN.get(X.day[i]) || 0) + 1);
    }
    /* The biggest by f, among those f gives a number for, with how many others tie it. */
    const best = (l, f) => {
        let o = null,
          v = -Infinity,
          n = 0;
        for (const e of l) {
          const w = f(e);
          if (w == null || Number.isNaN(w)) continue;
          if (w > v) {
            o = e;
            v = w;
            n = 0;
          } else if (w === v) n++;
        }
        return o == null ? null : { o, v, tie: n };
      },
      pos = v => (v > 0 ? v : null),
      neg = v => (v < 0 ? -v : null),
      /* One record: title, figure, who or when, what a tap does. */
      rec = (b, title, show, who, go, face) =>
        b
          ? {
              title,
              fig: show(b),
              who: who(b.o) + (b.tie ? `, tied with ${N(b.tie)} more` : ''),
              go: go && (() => go(b.o)),
              face: face ? face(b.o) : '',
            }
          : null,
      by = (l, k) => C.gather(l, k).map(g => ({ k: g.k, ...C.sumPass(g.l) })),
      pl = by(
        M.filter(o => o.p.p >= 0),
        o => o.p.p,
      ),
      /* The same sums as the Sports section, so the two agree. */
      sp = [...new Set([...x.ix.map(i => X.sp[i]), ...M.map(o => o.p.sp)])]
        .filter(s => s >= 0)
        .map(s => sportRow(s, x, M))
        .map(r => ({ k: r.s, inv: r.spend, earn: r.earn, profit: r.net })),
      se = by(M, o => o.p.sp + ':' + o.p.se),
      seOf = k => String(k).split(':').map(Number),
      seN = k => {
        const [s, y] = seOf(k);
        return `${C.seasonName(X.sports[s], y)} ${spn(s)}`;
      },
      mon = k => new Date(k + '-15').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      monDays = k => {
        const [y, m] = k.split('-').map(Number);
        return [C.dnum(k + '-01'), C.dnum(new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10))];
      },
      types = (...roles) => X.TY.map((t, i) => i).filter(i => x.ix.some(j => X.ty[j] === i && roles.includes(X.role[j]))),
      clip = (a, b) => [Math.max(a, x.R.a), Math.min(b, x.R.b)],
      recs = (roles, a, b) => records({ ty: types(...roles) }, clip(a, b)),
      passWho = o => `${o.p.name}, ${o.p.sn2} ${C.SPN[o.p.sport]}`,
      passRec = (title, l, f, show) =>
        rec(
          best(l, f),
          title,
          b => show(b.o),
          o => esc(passWho(o)),
          o => goPass(o.p),
          o => A.passface(o.p, 36),
        ),
      plRec = (title, l, f, show, extra = '') =>
        rec(
          best(l, f),
          title,
          b => show(b.o),
          o => esc(pname(o.k)) + extra,
          o => set({ pl: o.k }),
          o => pface(o.k, 36),
        ),
      spRec = (title, l, f, show) =>
        rec(
          best(l, f),
          title,
          b => show(b.o),
          o => spn(o.k),
          o => go('sports/' + o.k),
        ),
      txRec = (title, l, f, show, note = '') =>
        rec(
          best(l, f),
          title,
          b => show(b.o),
          i => `${esc(nameOfTx(i))}, ${dt(X.day[i])}${note}`,
          i => txSheet(i),
          i => pface(P1(i), 36),
        );

    /* Days */
    const dE = dayEarn(),
      dayBest = (title, m, show, tap) =>
        rec(
          best([...m], o => o[1]),
          title,
          b => show(b.v),
          o => dt(o[0]),
          o => tap(o[0]),
        ),
      spanBest = (title, m, k, roles, show) => {
        const o = bestSpan(m, k);
        if (!o) return null;
        const [a, b] = k === 'week' ? [o.k, o.k + 6] : monDays(o.k);
        return { title, fig: show(o.v), who: k === 'week' ? 'Week of ' + dt(o.k) : mon(o.k), go: () => recs(roles, a, b) };
      };
    let gd = null;
    for (const p of X.passes)
      if (C.passOk(p, S)) for (const r of A.F.d[p.k] || []) if (r[0] >= x.R.a && r[0] <= x.R.b && (!gd || r[1] > gd[1])) gd = [p, r[1], r[0], r[2]];

    /* Passes */
    const be = big
        .map(o => {
          const u = beDate(o.p);
          return u && u.at >= x.R.a && u.at <= x.R.b ? { o, d: u.d } : null;
        })
        .filter(Boolean),
      beRec = (title, sign) =>
        rec(
          best(be, o => sign * o.d),
          title,
          b => (b.o.d ? N(b.o.d) + (b.o.d === 1 ? ' day' : ' days') : 'Same day'),
          o => `${esc(passWho(o.o))}, worked out`,
          o => goPass(o.o.p),
          o => A.passface(o.o.p, 36),
        );

    /* Lowest return: many passes can have had nothing back, so say how many and show the dearest. */
    const lowest = passRec(
        'Lowest return',
        big,
        o => (o.roi < 0 ? -o.roi * 1e9 + o.inv : null),
        o => pc(o.roi),
      ),
      nothing = big.filter(o => o.roi === -100).length;
    if (lowest && nothing > 1) lowest.who += `, the most spent of ${N(nothing)} with nothing back`;

    /* Trades. A flip is one sale of a card whose cost is known. */
    const fl = x.ix.filter(i => X.pr[i] != null),
      swaps = C.groupsIn(X, x.ix, 'swap').filter(g => g.conf >= 2),
      w = C.gather(
        x.ix.filter(i => X.w[i] >= 0),
        i => X.w[i],
      ).filter(o => o.n >= mt),
      sw = C.gather(
        swaps.flatMap(g => [...new Set(g.got.map(P1))].filter(p => p >= 0)),
        p => p,
      ),
      meth = (X.full ? ['pack', 'buy', 'swapIn', 'in160'] : [])
        .map((k, z) => {
          const rk = ['rPack', 'rBuy', 'rSwap', 'r160'][z],
            c = M.reduce((a, o) => a + o[k], 0),
            e = M.reduce((a, o) => a + (o.rIn > 0 ? (o.earn * o[rk]) / o.rIn : 0), 0);
          return { n: WAYS[z], c, e, r: c > 0 ? (e / c) * 100 : null };
        })
        .filter(o => o.c >= Math.max(1, mi));

    /* Packs */
    const pk = x.ix.filter(i => (X.ty[i] === T('pack') || X.ty[i] === T('pack_free')) && X.nc[i]),
      pkD = C.gather(
        pk,
        i => X.day[i],
        i => X.r[i] || 0,
      ),
      pulls = A.CD ? pk.flatMap(i => (A.CD.packs.byTx.has(i) ? A.CD.packs.cards[A.CD.packs.byTx.get(i)].map(k => [k, i]) : [])) : [],
      /* Real signs some ratings (a strikeout is negative); a card counts for the size of the number. */
      size = k => Math.abs(A.CD.c.v[k]),
      /* Rating x price x 0.9, the same as the value of anything you hold. */
      worth = k => {
        const c = A.CD.c,
          r = rateOf(c.sp[k], c.se[k], c.p[k]);
        return r && size(k) > 0 ? r * size(k) * 0.9 : null;
      },
      pull = (title, f, show, note) =>
        rec(
          best(pulls, f),
          title,
          b => show(b.o[0]),
          r => `${esc(pname(A.CD.c.p[r[0]]))}, ${dt(X.day[r[1]])}${note(r[0])}`,
          r => txSheet(r[1]),
          r => pface(A.CD.c.p[r[0]], 36),
        ),
      packRec = (title, sign) =>
        rec(
          best(pk, i => (X.r[i] == null ? null : sign * X.r[i])),
          title,
          b => d1(X.r[b.o]) + ' rating',
          i => {
            const n = P1(i) >= 0 || X.t[i] >= 0 ? nameOfTx(i) : packName(i);
            return [n === 'Pack' ? '' : esc(n), esc(season(i)), dt(X.day[i])].filter(Boolean).join(', ');
          },
          i => txSheet(i),
          i => pface(P1(i), 36),
        );
    let run = 0,
      dry = 0,
      end = null;
    for (const i of pk) {
      if (X.ra[i] >= 5) run = 0;
      else if (++run > dry) {
        dry = run;
        end = i;
      }
    }

    const rax = v => N(v),
      lists = {
        days: [
          [
            'Best',
            [
              dayBest('Best earnings day', dE, rax, dayPasses),
              spanBest('Best earnings week', dE, 'week', [C.EARN], rax),
              spanBest('Best earnings month', dE, 'month', [C.EARN], rax),
              gd && {
                title: 'Best game by one pass',
                fig: N(gd[1]),
                who: `${esc(gd[0].name)}, ${dt(gd[2])}${gd[3] ? '' : ', worked out'}`,
                go: () => goPass(gd[0]),
                face: A.passface(gd[0], 36),
              },
            ],
          ],
          [
            'Biggest spending',
            [
              dayBest('Most spent in a day', dS, rax, d => recs([C.SPEND], d, d)),
              spanBest('Most spent in a week', dS, 'week', [C.SPEND], rax),
              spanBest('Most spent in a month', dS, 'month', [C.SPEND], rax),
              dayBest('Most buys and sales in a day', dN, rax, d => recs([C.SPEND, C.SALE], d, d)),
            ],
          ],
        ],
        passes: [
          [
            'Best',
            [
              passRec(
                'Most profitable pass',
                M,
                o => pos(o.profit),
                o => sg(o.profit),
              ),
              passRec(
                'Top earning pass',
                M,
                o => pos(o.earn),
                o => N(o.earn),
              ),
              passRec(
                'Top pass from a finished season',
                M.filter(o => !o.p.live),
                o => pos(o.earn),
                o => N(o.earn),
              ),
              passRec(
                'Highest return',
                big,
                o => pos(o.roi),
                o => pc(o.roi),
              ),
              passRec(
                'Most profit on under 1,000 rax',
                M.filter(o => o.inv > 0 && o.inv < 1000),
                o => pos(o.profit),
                o => sg(o.profit),
              ),
              beRec('Fastest to pay for itself', -1),
              plRec(
                'Most profitable player',
                pl,
                o => pos(o.profit),
                o => sg(o.profit),
              ),
              rec(
                best(se, o => pos(o.profit)),
                'Most profitable season',
                b => sg(b.o.profit),
                o => seN(o.k),
                o => {
                  const [s, y] = seOf(o.k);
                  A.visit({ sp: [s], se: y }, 'players');
                },
              ),
              spRec(
                'Most profitable sport',
                sp,
                o => pos(o.profit),
                o => sg(o.profit),
              ),
              spRec(
                'Top earning sport',
                sp,
                o => pos(o.earn),
                o => N(o.earn),
              ),
            ],
          ],
          [
            'Biggest spending',
            [
              passRec(
                'Most spent on one pass',
                M,
                o => pos(o.inv),
                o => N(o.inv),
              ),
              plRec(
                'Most spent on one player',
                pl,
                o => pos(o.inv),
                o => N(o.inv),
              ),
              spRec(
                'Most spent on one sport',
                sp,
                o => pos(o.inv),
                o => N(o.inv),
              ),
              beRec('Slowest to pay for itself', 1),
            ],
          ],
          [
            'Worst',
            [
              passRec(
                'Biggest loss on a pass',
                M,
                o => neg(o.profit),
                o => sg(o.profit),
              ),
              lowest,
            ],
          ],
        ],
        trades: [
          [
            'Best',
            [
              txRec(
                'Best flip',
                fl,
                i => pos(X.pr[i]),
                i => sg(X.pr[i]),
              ),
              txRec(
                'Biggest single sale or buy',
                x.ix.filter(i => X.role[i] === C.SPEND || X.role[i] === C.SALE),
                i => Math.abs(amt(i)),
                i => sg(amt(i)),
              ),
              rec(
                best(w, o => o.n),
                'Most active partner',
                b => N(b.o.n),
                o => `${esc(person(o.k))}, buys and sales together`,
                o => go('swaps/' + o.k),
              ),
              plRec(
                'Player you got in the most swaps',
                sw,
                o => o.n,
                o => N(o.n),
              ),
              rec(
                best(meth, o => o.r),
                'Best way to get cards, on earnings',
                b => pc(b.o.r) + ' back',
                o => `${o.n}: ${N(o.e)} earned on ${N(o.c)} spent, sales not counted`,
                () => go('portfolio'),
              ),
            ],
          ],
          [
            'Biggest spending',
            [
              txRec(
                'Priciest auction won',
                x.ix.filter(i => X.ty[i] === T('buy_auction')),
                i => -amt(i),
                i => N(-amt(i)),
              ),
            ],
          ],
          [
            'Worst',
            [
              txRec(
                'Worst flip',
                fl,
                i => neg(X.pr[i]),
                i => sg(X.pr[i]),
              ),
            ],
          ],
        ],
        packs: [
          [
            'Best',
            [
              packRec('Best pack', 1),
              pull(
                'Most valuable pull ' + est,
                r => worth(r[0]),
                k => N(worth(k)),
                () => ", at today's price",
              ),
              pull(
                'Rarest pull',
                r => A.CD.c.r[r[0]] * 1000 + size(r[0]),
                k => d1(size(k)) + ' rating',
                k => ` ${rar(A.CD.c.r[k])}`,
              ),
              rec(
                best(pkD, o => o.v),
                'Most rating from packs in a day',
                b => d1(b.o.v) + ' rating',
                o => `${dt(o.k)}, ${N(o.n)} packs with a card list`,
                o => records({ ty: [T('pack'), T('pack_free')] }, [o.k, o.k]),
              ),
              plRec(
                'Most packs of one player',
                C.gather(
                  x.ix.filter(i => (X.ty[i] === T('pack') || X.ty[i] === T('pack_free')) && P1(i) >= 0),
                  i => P1(i),
                ),
                o => (o.n > 1 ? o.n : null),
                o => N(o.n),
              ),
            ],
          ],
          [
            'Worst',
            [
              packRec('Worst pack', -1),
              end != null && {
                title: 'Longest wait for a Legendary or better',
                fig: N(dry) + (dry === 1 ? ' pack' : ' packs'),
                who: end === pk[pk.length - 1] ? 'Still going' : 'Ended ' + dt(X.day[end]),
                go: () => txSheet(end),
              },
            ],
          ],
        ],
      };

    const group = k => {
        const subs = lists[k].map(([n, l]) => [n, l.filter(Boolean)]).filter(s => s[1].length),
          e = h(
            `<div class="rgp">${k ? `<h2${PH.matches ? ' class="vh"' : ''}>${GROUPS.find(g => g[0] === k)[1]}</h2>` : ''}${
              subs
                .map(
                  ([n, l], s) =>
                    `<h3${n === 'Worst' ? ' class="bad"' : ''}>${n === 'Worst' ? '<span aria-hidden="true">▼</span> ' : ''}${n}</h3><ul class="rls${n === 'Worst' ? ' bad' : ''}">${l
                      .map(
                        (r, i) =>
                          `<li><button type="button" data-s="${s}" data-i="${i}" class="${r.face ? '' : 'nf'}${r.go ? '' : ' st'}">${r.face ? `<span class="rfc">${r.face}</span>` : ''}<span class="rtx"><b>${r.title}</b><small>${r.who}</small></span><strong>${r.fig}</strong></button></li>`,
                      )
                      .join('')}</ul>`,
                )
                .join('') || '<p class="nil">Nothing in these dates.</p>'
            }</div>`,
          );
        e.onclick = ev => {
          const b = ev.target.closest('button');
          if (b && subs[b.dataset.s][1][b.dataset.i].go) subs[b.dataset.s][1][b.dataset.i].go();
        };
        return e;
      },
      topDay = best([...dE], o => o[1]),
      topFlip = best(fl, i => pos(X.pr[i])),
      say = lead(
        topDay || topFlip
          ? [
              topDay ? `Your best day paid <b>${N(topDay.v)} rax</b> (${dt(topDay.o[0])}).` : '',
              topFlip ? `Your best flip made <b class="up">${N(topFlip.v)}</b> on ${esc(nameOfTx(topFlip.o))}.` : '',
            ].join(' ')
          : 'No earnings or flips to rank in these dates.',
      ),
      up = () => A.show(1),
      mins = fold(
        'r_min',
        'Minimums',
        () => [
          h('<p class="mu">A pass needs this much invested to count for return and paying for itself. A partner needs this many buys and sales.</p>'),
          box('rmins', minBox('rmin', 500, up, 'Invested at least'), minBox('rmt', 5, up, 'Trades at least')),
        ],
        { open: 0, note: `${N(mi)} rax and ${N(mt)} trades` },
      );
    return [
      h1('Records'),
      say,
      PH.matches
        ? parts(
            'rec',
            GROUPS.map(([k, n]) => [k, n, () => group(k)]),
            'Kinds of record',
          )
        : box('recs', box('', group('days'), group('trades')), box('', group('passes'), group('packs'))),
      box('folds', mins),
    ];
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
  const r = at != null && s >= 0 ? { at, d: at - st } : null;
  X._be.set(p.i, r);
  return r;
}
