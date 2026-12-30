/* My Analytics: market. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h, fig, line, cols, bars } from './charts.js';
import { c1, c2, T, D, money, h1, nb, lab, full, bySeg, amt, pick, rateOf, notice, P1, perR, H2, nameOfTx, season } from './kit.js';
import { txSheet } from './s-tx.js';
const { S, ctx, set, facts, table, seg, row, box, records, go, page, sg, tone, pc, d1, dt, span, pname, person, rar, pface, est, sc, spn, LS, $ } = A;
/* ---------- Marketplace ---------- */
page(
  'market',
  () => {
    const X = D(),
      x = ctx(),
      t = x.T,
      q = x.prev || {},
      buy = x.ix.filter(i => X.ty[i] === T('buy_auction') || X.ty[i] === T('buy_offer')),
      sell = x.ix.filter(i => X.ty[i] === T('sell_auction') || X.ty[i] === T('sell_offer')),
      ob = buy.filter(i => X.g[i] < 0),
      os = sell.filter(i => X.g[i] < 0),
      pb = ob.map(i => perR(i, -amt(i))).filter(v => v),
      ps = os.map(i => perR(i, X.x[i])).filter(v => v),
      fl = x.ix.filter(i => X.pr[i] != null),
      hold = fl.map(i => X.h[i]),
      vb = ob.reduce((a, i) => a - amt(i), 0),
      vs = os.reduce((a, i) => a + amt(i), 0),
      gf = fl.reduce((a, i) => a + X.pr[i] + X.f[i], 0),
      au = [...x.ix.filter(i => X.ty[i] === T('buy_auction') || X.ty[i] === T('sell_auction'))];
    let mode = LS.get('mkm', 'v'),
      scope = LS.get('mks', 'auc');
    const hold2 = h('<div></div>'),
      drawV = () => {
        const src = scope === 'auc' ? au : [...ob, ...os],
          f = i => (mode === 'v' ? Math.abs(amt(i)) : 1),
          rk = (k, l, n = 8) =>
            C.gather(l, k, f)
              .sort((a, b) => b.v - a.v)
              .slice(0, n),
          P = l =>
            l.map(o => ({
              n: pname(o.k),
              v: o.v,
              pre: pface(o.k, 26),
              go: () => records({ pl: o.k, ty: ['buy_auction', 'sell_auction', ...(scope === 'auc' ? [] : ['buy_offer', 'sell_offer'])].map(T) }),
            })),
          pk = i => (P1(i) >= 0 ? P1(i) : null),
          vn = mode === 'v' ? 'Rax' : 'Trades',
          isB = i => amt(i) < 0,
          hr = rk(i => X.hr[i], src),
          dd = rk(i => X.day[i], src),
          sp = rk(i => X.sp[i], src),
          se = rk(i => X.sp[i] + ':' + X.se[i], src),
          cd = rk(i => X.c[i] || null, src).filter(o => o.n > 1 || mode === 'v'),
          pp = rk(i => X.w[i], [...ob, ...os]);
        hold2.replaceChildren(h('<div class="g3"></div>'));
        hold2.firstChild.append(
          ...[
            ['Most bought', P(rk(pk, src.filter(isB)))],
            [
              'Most sold',
              P(
                rk(
                  pk,
                  src.filter(i => !isB(i)),
                ),
              ),
            ],
            ['Bought and sold', P(rk(pk, src))],
            ['Trading partners', pp.map(o => ({ n: person(o.k), v: o.v, go: () => go('swaps/' + o.k) }))],
            ['Sports', sp.map(o => ({ n: spn(o.k), v: o.v, c: sc(o.k), go: () => set({ sp: [o.k] }) }))],
            [
              'Seasons',
              se.map(o => {
                const [s, y] = o.k.split(':').map(Number);
                return { n: `${C.seasonName(X.sports[s], y)} ${spn(s)}`, v: o.v, c: sc(s) };
              }),
            ],
            ['Days', dd.map(o => ({ n: dt(o.k), v: o.v, go: () => records({}, [o.k, o.k]) }))],
            ['Hours', hr.map(o => ({ n: `${o.k % 12 || 12}${o.k < 12 ? 'am' : 'pm'}`, v: o.v }))],
            ['Single cards', cd.map(o => ({ n: pname(P1(o.l[0])) || 'Card', s: '#' + o.k, v: o.v, go: () => txSheet(o.l[0]) }))],
          ]
            .filter(r => r[1].length)
            .map(([n, l]) => box('', H2(n), bars(l, { vn }))),
        );
      };
    drawV();
    let fk = LS.get('flk', 'pr');
    const FO = [
        ['pr', 'Profit'],
        ['roi', 'Return'],
        ['loss', 'Biggest loss'],
        ['worst', 'Worst return'],
        ['fast', 'Fastest'],
        ['long', 'Longest hold'],
        ['same', 'Same day'],
        ['pd', 'Profit a day'],
      ],
      fh = h('<div></div>'),
      roi = i => (X.b[i] > 0 ? (X.pr[i] / X.b[i]) * 100 : null),
      min = () => LS.get('flmin', 100),
      drawF = () => {
        const m = min(),
          l = fl.filter(i => X.b[i] >= m),
          w = l.filter(i => X.pr[i] > 0),
          S1 = {
            pr: [w, i => X.pr[i]],
            roi: [w, roi],
            loss: [l.filter(i => X.pr[i] < 0), i => -X.pr[i]],
            worst: [l.filter(i => X.pr[i] < 0), i => -roi(i)],
            fast: [w, i => -X.h[i]],
            long: [w, i => X.h[i]],
            same: [w.filter(i => X.h[i] < C.DAY), i => X.pr[i]],
            pd: [w.filter(i => X.h[i] > 0), i => X.pr[i] / Math.max(X.h[i] / C.DAY, 1 / 24)],
          }[fk];
        fh.replaceChildren(
          table(
            'fl',
            [
              {
                k: 'p',
                n: 'Card',
                l: 1,
                f: i =>
                  `<span class="pn">${pface(P1(i), 28)}<span><b>${esc(nameOfTx(i))}</b><small>${esc(season(i))}, ${rar(X.ra[i])} ${d1(X.r[i])}</small></span></span>`,
              },
              { k: 'b', n: 'Cost', f: i => N(X.b[i]), hide: fk !== 'pr' && fk !== 'loss' },
              { k: 'a', n: 'Sold for', f: i => `${N(X.x[i])}<small>−${N(X.f[i])} cut</small>`, hide: 1 },
              { k: 'r', n: 'Profit', f: i => money(X.pr[i]) },
              { k: 'x', n: 'Return', f: i => `<span class="${tone(roi(i))}">${pc(roi(i))}</span>`, hide: fk !== 'roi' && fk !== 'worst' },
              { k: 'h', n: 'Held', f: i => span(X.h[i]), hide: !['fast', 'long', 'pd', 'same'].includes(fk) },
              {
                k: 'v',
                n: 'Got from',
                l: 1,
                f: i =>
                  esc({ pack: 'Pack', 'free pack': 'Free pack', auction: 'Auction', offer: 'Offer', swap: 'Swap', 160: '160' }[X.str[X.v[i]]] || ''),
                hide: 1,
              },
              { k: 'd', n: 'Sold', f: i => dt(X.day[i]), hide: 1 },
            ],
            C.top(S1[0], S1[1], 100),
            { n: 15, go: txSheet, nil: 'No flips like that here.' },
          ),
        );
      };
    drawF();
    const fp = C.gather(
        fl.filter(i => P1(i) >= 0),
        i => P1(i),
        i => X.pr[i],
      ),
      bf = C.top(fp, o => o.v, 1)[0],
      cons = C.top(
        fp.filter(o => o.n >= 5),
        o => o.l.filter(i => X.pr[i] > 0).length / o.n + o.n / 1e4,
        1,
      )[0],
      hrs = (l, f) => {
        const m = Array.from({ length: 24 }, () => []);
        for (const i of l) {
          const v = f(i);
          if (v) m[X.hr[i]].push(v);
        }
        return m;
      },
      wks = (l, f) => {
        const m = Array.from({ length: 7 }, () => []);
        for (const i of l) {
          const v = f(i);
          if (v) m[C.wday(X.day[i])].push(v);
        }
        return m;
      },
      bi = i => perR(i, -amt(i)),
      si = i => perR(i, X.x[i]),
      hb = hrs(ob, bi),
      hs = hrs(os, si),
      wb = wks(ob, bi),
      ws = wks(os, si),
      WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      HR = Array.from({ length: 24 }, (_, i) => `${i % 12 || 12}${i < 12 ? 'a' : 'p'}`),
      bestH = (m, low) => {
        const l = m.map((v, i) => [i, C.med(v), v.length]).filter(r => r[2] >= 10);
        return l.sort((a, b) => (low ? a[1] - b[1] : b[1] - a[1]))[0];
      },
      tH = bestH(hb, 1),
      tS = bestH(hs),
      tW = bestH(ws),
      small = '<span class="mu">Fewer than 10 trades at any one time, so nothing to say yet.</span>',
      bk = nb(),
      cmpM = l => {
        let a = 0,
          n = 0,
          d = 0;
        for (const i of l) {
          const r = rateOf(X.sp[i], X.se[i], P1(i));
          if (!r || !(X.r[i] > 0)) continue;
          n++;
          const v = Math.abs(X.x[i]) / X.r[i];
          if (v < r) a++;
          d += Math.abs(X.x[i]) - r * X.r[i];
        }
        return { n, a, d };
      },
      mb = cmpM(ob),
      msell = cmpM(os),
      mm = (l, f) => {
        const v = bk.map(() => []);
        let b = 0;
        for (const i of l) {
          while (b < bk.length - 1 && X.day[i] > bk[b][1]) b++;
          const y = f(i);
          if (y) v[b].push(y);
        }
        return v.map(a => (a.length >= 3 ? C.med(a) : null));
      };
    return [
      h1('Marketplace', 'Auctions and offers. Trades that were part of a swap or 160 are left out of prices and profits.', bySeg()),
      notice(),
      row(
        box(
          'col',
          H2('Auctions'),
          facts([
            ['Auctions you bid on', N(t.won + t.lost), {}],
            ['Won', N(t.won), { go: () => records({ ty: [T('buy_auction')] }), now: t.won, p: q.won }],
            ['Lost', N(t.lost), { go: () => records({ ty: [T('lost')] }) }],
            ['Win rate', t.won + t.lost ? pc((t.won / (t.won + t.lost)) * 100) : '–', {}],
            ['Listed', N(t.sold + t.unsold), {}],
            ['Sold', N(t.sold), { go: () => records({ ty: [T('sell_auction')] }), now: t.sold, p: q.sold }],
            ['Unsold', N(t.unsold), { go: () => records({ ty: [T('unsold')] }) }],
            ['Sell-through', t.sold + t.unsold ? pc((t.sold / (t.sold + t.unsold)) * 100) : '–', {}],
          ]),
        ),
        box(
          'col',
          H2('Volume'),
          facts([
            ['Bought', N(vb), { s: N(ob.length) + ' cards' }],
            ['Sold', N(vs), { s: N(os.length) + ' cards' }],
            ['Total volume', N(vb + vs), {}],
            ['Net', sg(vs - vb), { c: tone(vs - vb) }],
            ["Real's cut", N(t.fees), { s: 'swaps included' }],
            ['Average price paid', ob.length ? N(vb / ob.length) : '–', {}],
            ['Average sale', os.length ? N(vs / os.length) : '–', {}],
          ]),
        ),
        box(
          'col',
          H2('Flips'),
          facts([
            ['Rax per rating bought', d1(C.med(pb)), { s: 'median of ' + N(pb.length) }],
            ['Rax per rating sold', d1(C.med(ps)), { s: 'median of ' + N(ps.length) }],
            ['Profit before fees', sg(gf), { c: tone(gf) }],
            ['Profit after fees', sg(t.profit), { c: tone(t.profit), ex: 'realized' }],
            ['Sales in profit', fl.length ? pc((t.wins / fl.length) * 100) : '–', { s: `${N(t.wins)} of ${N(fl.length)}` }],
            ['Average time held', span(C.avg(hold)), { s: 'median ' + span(C.med(hold)) }],
            ['Best player to flip', bf ? esc(pname(bf.k)) : '–', { s: bf ? sg(bf.v) : '', go: bf ? () => records({ pl: bf.k }) : null }],
            [
              'Most consistent',
              cons ? esc(pname(cons.k)) : '–',
              { s: cons ? `${cons.l.filter(i => X.pr[i] > 0).length} of ${cons.n} in profit` : 'needs 5 sales' },
            ],
          ]),
        ),
      ),
      fig(
        'Bought and sold',
        '',
        cols(
          lab(),
          [
            { n: 'Sold', c: c2, v: C.series(X, os, bk, i => amt(i)) },
            { n: 'Bought', c: c1, v: C.series(X, ob, bk, i => amt(i)) },
          ],
          { xt: full(), h: 230, onPick: i => pick({ ty: ['buy_auction', 'buy_offer', 'sell_auction', 'sell_offer'].map(T) }, i) },
        ),
      ),
      fig(
        'Flips',
        'Followed by the exact card, never by look-alikes',
        box(
          '',
          box(
            'tl',
            seg(
              FO,
              fk,
              v => {
                fk = v;
                LS.set('flk', v);
                drawF();
              },
              'Rank by',
            ),
            minBox('flmin', 100, drawF, 'Cost at least'),
          ),
          fh,
        ),
      ),
      fig(
        'Volume rankings',
        '',
        box(
          '',
          box(
            'tl',
            seg(
              [
                ['auc', 'Auctions'],
                ['all', 'Auctions and offers'],
              ],
              scope,
              v => {
                scope = v;
                LS.set('mks', v);
                drawV();
              },
            ),
            seg(
              [
                ['v', 'By rax'],
                ['n', 'By count'],
              ],
              mode,
              v => {
                mode = v;
                LS.set('mkm', v);
                drawV();
              },
            ),
          ),
          hold2,
        ),
      ),
      fig(
        'Timing',
        `Median rax per rating by time of day, ${A.TZ.find(z => z[0] === S.tz)[1]}. Based only on your own trades: an hour needs 3 to show and 10 to be called best.`,
        box(
          '',
          h(
            `<ul class="tml"><li><b>Cheapest time to buy</b>${tH ? `${HR[tH[0]].replace('a', 'am').replace('p', 'pm')}, ${d1(tH[1])} a rating<small>${N(tH[2])} trades</small>` : small}</li><li><b>Best time to sell</b>${tS ? `${HR[tS[0]].replace('a', 'am').replace('p', 'pm')}, ${d1(tS[1])} a rating<small>${N(tS[2])} trades</small>` : small}</li><li><b>Best day to sell</b>${tW ? `${WD[tW[0]]}, ${d1(tW[1])} a rating<small>${N(tW[2])} trades</small>` : small}</li></ul>`,
          ),
          row(
            cols(
              HR,
              [
                { n: 'Buying', c: c1, v: hb.map(v => (v.length >= 3 ? C.med(v) : 0)) },
                { n: 'Selling', c: c2, v: hs.map(v => (v.length >= 3 ? C.med(v) : 0)) },
              ],
              { group: 1, h: 200, fmt: d1, lw: 30, xn: 'Hour', note: i => `${N(hb[i].length)} buys, ${N(hs[i].length)} sales` },
            ),
            cols(
              WD,
              [
                { n: 'Buying', c: c1, v: wb.map(v => (v.length >= 3 ? C.med(v) : 0)) },
                { n: 'Selling', c: c2, v: ws.map(v => (v.length >= 3 ? C.med(v) : 0)) },
              ],
              { group: 1, h: 200, fmt: d1, xn: 'Day', note: i => `${N(wb[i].length)} buys, ${N(ws[i].length)} sales` },
            ),
          ),
        ),
      ),
      row(
        fig(
          'Your prices over time',
          'Median rax per rating; gaps have fewer than 3 trades',
          line(
            lab(),
            [
              { n: 'Bought at', c: c1, v: mm(ob, bi) },
              { n: 'Sold at', c: c2, v: mm(os, si) },
            ],
            { xt: full(), h: 230, fmt: d1 },
          ),
        ),
        fig(
          "Against today's market",
          `${est} Your price against that player's Bulk price now, so older trades also show how the market has moved.`,
          facts([
            ['Bought below market', mb.n ? pc((mb.a / mb.n) * 100) : '–', { s: `${N(mb.a)} of ${N(mb.n)}` }],
            ['Sold above market', msell.n ? pc(((msell.n - msell.a) / msell.n) * 100) : '–', { s: `${N(msell.n - msell.a)} of ${N(msell.n)}` }],
            ['Paid against market', mb.n ? sg(mb.d) : '–', { c: tone(-mb.d) }],
            ['Received against market', msell.n ? sg(msell.d) : '–', { c: tone(msell.d) }],
          ]),
        ),
      ),
    ];
  },
  { need: 'F' },
);
const minBox = (k, def, on, l) => {
  const e = h(`<label class="mnb">${l}<input type="number" min="0" step="50" inputmode="numeric" value="${LS.get(k, def)}"></label>`);
  $('input', e).onchange = ev => {
    LS.set(k, Math.max(0, +ev.target.value || 0));
    on();
  };
  return e;
};

export { minBox };
