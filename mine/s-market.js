/* My Analytics: marketplace. Auctions and direct offers, in four parts: summary, buying, selling, profit. Trades that were one side
   of a swap or a 160 have their own pages and are left out of every figure here. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h, fig, line, cols, bars } from './charts.js';
import { c1, c2, T, D, F, money, h1, nb, lab, full, bySeg, amt, pick, P1, H2, nameOfTx, season } from './kit.js';
import { txSheet } from './s-tx.js';
const { S, ctx, set, facts, tiles, lead, fold, parts, table, row, box, records, go, page, sg, tone, pc, d1, dt, span, LS, $ } = A;
const { pname, person, rar, pface, sc, spn } = A;
const BUY = ['buy_auction', 'buy_offer'],
  SELL = ['sell_auction', 'sell_offer'],
  WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  hour = i => `${i % 12 || 12} ${i < 12 ? 'am' : 'pm'}`,
  HR = Array.from({ length: 24 }, (_, i) => `${i % 12 || 12}${i < 12 ? 'a' : 'p'}`),
  WHY = {
    pack: 'Pulled from packs',
    'free pack': 'Pulled from free packs',
    auction: 'Won at auction',
    offer: 'Bought by offer',
    swap: 'Came in a swap',
    160: 'Came in a 160',
  },
  POINT = "<p>The price divided by the card's rating. A card rated 8 that costs 80 rax is 10 rax a rating point.</p>",
  say = t => h(`<p class="gap">${t}</p>`),
  many = (n, w) => `${N(n)} ${w}${n === 1 ? '' : 's'}`,
  sum = (l, f) => l.reduce((a, i) => a + f(i), 0),
  dash = (l, v) => (l.length ? v() : '–');
/* A small menu: [[value, name]]. */
const menu = (name, opts, cur, on, cls = '') => {
  const e = h(
    `<label class="sel ${cls}"><span class="vh">${name}</span><select>${opts.map(([v, n]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`,
  );
  $('select', e).onchange = ev => on(ev.target.value);
  return e;
};
/* The cards inside each buy and sale. One offer or auction can hold several, and the record itself only carries the first one's rating.
   n: how many, r: their ratings added up, w: what they'd sell for on Bulk now (null when one has no price). */
const DEAL = new WeakMap();
function deals() {
  const q = F();
  if (!q) return new Map();
  if (DEAL.has(q)) return DEAL.get(q);
  const m = new Map(),
    X = D(),
    { k, i, f, r } = q.fl,
    fb = q.fk.indexOf('buy'),
    fs = q.fk.indexOf('sale');
  for (let j = 0; j < i.length; j++) {
    if (f[j] !== fb && f[j] !== fs) continue;
    let o = m.get(i[j]);
    if (!o) m.set(i[j], (o = { n: 0, r: 0, w: 0 }));
    const v = Math.abs(r[j]),
      p = X.passes[k[j]];
    o.n++;
    o.r += v;
    o.w = o.w != null && v > 0 && p && p.rate ? o.w + v * p.rate : null;
  }
  DEAL.set(q, m);
  return m;
}
/* Every trade in play, sorted into bought, sold, and sold with a known cost. */
function trades() {
  const X = D(),
    x = ctx(),
    split = ix => {
      const kind = l => ix.filter(i => X.g[i] < 0 && l.some(k => X.ty[i] === T(k)));
      return { ob: kind(BUY), os: kind(SELL) };
    },
    m = split(x.ix),
    was = x.R.prev && S.cmp ? split(C.pick(X, S, x.R.pa, x.R.pb)) : null,
    paid = l => sum(l, i => -amt(i)),
    got = l => sum(l, amt);
  m.vb = paid(m.ob);
  m.vs = got(m.os);
  m.fl = x.ix.filter(i => X.pr[i] != null);
  m.re = m.fl.filter(i => ['auction', 'offer'].includes(X.str[X.v[i]]));
  /* What each card went for against its rating. The price before Real's cut on both sides, so they compare. */
  const dl = deals();
  m.deal = i => dl.get(i) || { n: 1, r: X.r[i] || 0, w: null };
  m.bi = i => (m.deal(i).r > 0 ? X.x[i] / m.deal(i).r : null);
  m.cards = l => sum(l, i => m.deal(i).n);
  m.was = was && { vb: paid(was.ob), vs: got(was.os), nb: m.cards(was.ob), ns: m.cards(was.os) };
  m.pb = m.ob.map(m.bi).filter(v => v);
  m.ps = m.os.map(m.bi).filter(v => v);
  return m;
}

/* ---- Ranked lists ---- */
function rankRows(kind, src, mode) {
  const X = D(),
    f = i => (mode === 'v' ? Math.abs(amt(i)) : 1),
    rk = k =>
      C.gather(src, k, f)
        .sort((a, b) => b.v - a.v)
        .slice(0, 8);
  return {
    player: () =>
      rk(i => (P1(i) >= 0 ? P1(i) : null)).map(o => ({
        n: pname(o.k),
        v: o.v,
        pre: pface(o.k, 26),
        go: () => records({ pl: o.k, ty: [...new Set(o.l.map(i => X.ty[i]))] }),
      })),
    who: () => rk(i => X.w[i]).map(o => ({ n: person(o.k), v: o.v, go: () => go('swaps/' + o.k) })),
    sport: () => rk(i => X.sp[i]).map(o => ({ n: spn(o.k), v: o.v, c: sc(o.k), go: () => set({ sp: [o.k] }) })),
    season: () =>
      rk(i => (X.sp[i] >= 0 ? X.sp[i] + ':' + X.se[i] : null)).map(o => {
        const [s, y] = o.k.split(':').map(Number);
        return { n: `${C.seasonName(X.sports[s], y)} ${spn(s)}`.trim(), v: o.v, c: sc(s) };
      }),
    day: () => rk(i => X.day[i]).map(o => ({ n: dt(o.k), v: o.v, go: () => records({}, [o.k, o.k]) })),
    hour: () => rk(i => X.hr[i]).map(o => ({ n: hour(o.k), v: o.v })),
    card: () =>
      rk(i => X.c[i] || null)
        .filter(o => o.n > 1 || mode === 'v')
        .map(o => ({ n: nameOfTx(o.l[0]) || 'Card', s: '#' + o.k, v: o.v, go: () => txSheet(o.l[0]) })),
  }[kind]();
}
/* lists: [[kind, 'Title']]. All side by side on a computer, one at a time on a phone. */
function ranks(src, lists) {
  const X = D();
  let mode = LS.get('mkm', 'v'),
    scope = LS.get('mks', 'all'),
    one = LS.get('mk1', lists[0][0]);
  if (!lists.some(l => l[0] === one)) one = lists[0][0];
  const host = h('<div class="g3 mkr"></div>'),
    draw = () => {
      const l = scope === 'auc' ? src.filter(i => X.ty[i] === T('buy_auction') || X.ty[i] === T('sell_auction')) : src;
      host.replaceChildren(
        ...lists.map(([k, n]) =>
          box(k === one ? 'on' : '', lists.length > 1 ? H2(n) : null, bars(rankRows(k, l, mode), { vn: mode === 'v' ? 'Rax' : 'Trades' })),
        ),
      );
    };
  draw();
  return box(
    '',
    box(
      'tl mkt',
      lists.length > 1 &&
        menu(
          'List',
          lists,
          one,
          v => {
            LS.set('mk1', (one = v));
            draw();
          },
          'mk1',
        ),
      menu(
        'Count',
        [
          ['v', 'By rax'],
          ['n', 'By count'],
        ],
        mode,
        v => {
          LS.set('mkm', (mode = v));
          draw();
        },
      ),
      menu(
        'Which trades',
        [
          ['all', 'All trades'],
          ['auc', 'Auctions only'],
        ],
        scope,
        v => {
          LS.set('mks', (scope = v));
          draw();
        },
      ),
    ),
    host,
  );
}

/* ---- When prices were best, from your own trades ---- */
function timing(l, bi, buy) {
  const X = D(),
    c = buy ? c1 : c2,
    w = buy ? 'buy' : 'sale',
    split = (n, f) => {
      const m = Array.from({ length: n }, () => []);
      for (const i of l) {
        const v = bi(i);
        if (v) m[f(i)].push(v);
      }
      return m;
    },
    hrs = split(24, i => X.hr[i]),
    wks = split(7, i => C.wday(X.day[i])),
    best = m =>
      m
        .map((v, i) => [i, C.med(v), v.length])
        .filter(r => r[2] >= 10)
        .sort((a, b) => (buy ? a[1] - b[1] : b[1] - a[1]))[0],
    line1 = (t, r, nm) => [
      t,
      r ? nm(r[0]) : '–',
      { s: r ? `${d1(r[1])} rax a rating point, ${many(r[2], w)}` : `Fewer than 10 ${w}s at any one time, so nothing to say yet` },
    ],
    chart = (x, m, xn) =>
      cols(x, [{ n: buy ? 'Buying' : 'Selling', c, v: m.map(v => (v.length >= 3 ? C.med(v) : 0)) }], {
        h: 180,
        fmt: d1,
        lw: 34,
        xn,
        note: i => many(m[i].length, w),
        label: `Rax a rating point by ${xn.toLowerCase()}`,
      });
  return [
    facts([
      line1(buy ? 'Cheapest hour to buy' : 'Best hour to sell', best(hrs), hour),
      line1(buy ? 'Cheapest day to buy' : 'Best day to sell', best(wks), i => WD[i]),
    ]),
    row(
      fig('By hour', `Usual rax a rating point, ${(A.TZ.find(z => z[0] === S.tz) || [0, 'local'])[1]} time`, chart(HR, hrs, 'Hour')),
      fig(
        'By day of the week',
        'Usual rax a rating point',
        chart(
          WD.map(d => d.slice(0, 3)),
          wks,
          'Day',
        ),
      ),
    ),
    say('This is only your own trades. A time with fewer than 3 is left blank.'),
  ];
}

/* ---- Your prices against what the same player's cards sell for now ---- */
function against(l, deal, buy) {
  const X = D();
  let n = 0,
    under = 0,
    over = 0,
    d = 0;
  for (const i of l) {
    const { w } = deal(i);
    if (!w) continue;
    n++;
    if (X.x[i] < w) under++;
    else if (X.x[i] > w) over++;
    d += X.x[i] - w;
  }
  const k = buy ? under : over,
    more = d >= 0 ? 'more' : 'less';
  return [
    say("Your price next to what that player's cards sell for on Bulk now. Older trades also show how prices have moved since."),
    n
      ? facts([
          [
            buy ? "Bought below today's price" : "Sold above today's price",
            pc((k / n) * 100),
            { k: 'e', s: `${N(k)} of ${many(n, buy ? 'buy' : 'sale')}` },
          ],
          [
            buy ? `Paid ${more} than today's prices` : `Sold for ${more} than today's prices`,
            N(Math.abs(d)),
            { k: 'e', c: tone(buy ? -d : d), s: 'rax, all of them together' },
          ],
        ])
      : h('<p class="nil">No card here has both a rating and a price today.</p>'),
  ];
}

/* ---- The four parts ---- */
function summary(m) {
  const X = D(),
    x = ctx(),
    t = x.T,
    p = m.was || {},
    { ob, os, fl, re, vb, vs } = m,
    bk = nb(),
    rp = sum(re, i => X.pr[i]),
    rw = re.filter(i => X.pr[i] > 0).length,
    per = x.all ? '' : ' in this period',
    kept = x.all && re.length < ob.length / 2,
    cut = sum(os, i => X.x[i] - amt(i)),
    list = sum(x.ix, i => (X.ty[i] === T('fee') ? -amt(i) : 0)),
    has = k => X.ty.includes(T(k)),
    /* Only a full record of the misses makes a rate mean anything. */
    lost = has('lost'),
    uns = has('unsold'),
    ty = l => ({ go: () => records({ ty: l.map(T) }) }),
    least = x.by === 'day' ? 5 : 10,
    mm = l => {
      const v = bk.map(() => []);
      let b = 0;
      for (const i of l) {
        while (b < bk.length - 1 && X.day[i] > bk[b][1]) b++;
        const y = m.bi(i);
        if (y) v[b].push(y);
      }
      return v.map(a => (a.length >= least ? C.med(a) : null));
    },
    miss = [!lost && 'Lost bids', !uns && 'unsold listings'].filter(Boolean).join(' and ');
  return [
    lead(
      re.length
        ? `Cards you bought and sold on have <b class="${tone(rp)}">${Math.round(rp) ? `${rp > 0 ? 'made' : 'lost'} you ${N(Math.abs(rp))} rax` : 'broken even'}</b>${per}, after Real's cut. That's ${many(re.length, 'sale')}${re.length === 1 ? '' : `, ${rw === re.length ? 'all' : rw ? N(rw) : 'none'} at a profit`}.`
        : fl.length
          ? `None of the cards you sold${per} were ones you bought, so buying and selling has neither made nor lost rax.`
          : `You ${ob.length ? `bought ${many(m.cards(ob), 'card')} for ${N(vb)} rax` : 'bought nothing'} and ${os.length ? `sold ${many(m.cards(os), 'card')} for ${N(vs)}` : 'sold nothing'}${per}.`,
    ),
    tiles([
      ['Spent on cards', N(vb), { s: many(m.cards(ob), 'card'), now: vb, p: p.vb, good: 0 }],
      ['Received from sales', N(vs), { s: many(m.cards(os), 'card'), now: vs, p: p.vs }],
      ['Sales minus spending', sg(vs - vb), { c: tone(vs - vb), s: kept && vs < vb ? 'You kept most of what you bought' : '' }],
      [
        'Profit on all sales',
        dash(fl, () => sg(t.profit)),
        {
          c: tone(t.profit),
          ex: 'realized',
          more: '<p>This has cards you pulled from packs in it too. Listing fees are not taken off.</p>',
          s: fl.length ? 'pack cards included' : 'no sale with a known cost',
        },
      ],
    ]),
    fig(
      'Bought and sold',
      '',
      cols(
        lab(),
        [
          { n: 'Sold', c: c2, v: C.series(X, os, bk, amt) },
          { n: 'Bought', c: c1, v: C.series(X, ob, bk, amt) },
        ],
        { xt: full(), h: 210, onPick: i => pick({ ty: [...BUY, ...SELL].map(T) }, i), label: 'Rax bought and sold' },
      ),
      { tools: [bySeg()] },
    ),
    say(`${miss ? `${miss} aren't in your history, so there's no win rate here. ` : ''}Swaps and 160s aren't counted on this page.`),
    box(
      'folds',
      fold(
        'mk_all',
        'All the numbers',
        () =>
          row(
            box(
              'col',
              H2('Auctions and offers'),
              facts([
                lost && ['Auctions you bid on', N(t.won + t.lost), {}],
                ['Auctions won', N(t.won), ty(['buy_auction'])],
                lost && ['Auctions lost', N(t.lost), ty(['lost'])],
                lost && ['Auctions won, of those you bid on', t.won + t.lost ? pc((t.won / (t.won + t.lost)) * 100) : '–', {}],
                uns && ['Auctions listed', N(t.sold + t.unsold), {}],
                ['Auctions sold', N(t.sold), ty(['sell_auction'])],
                uns && ['Listings that did not sell', N(t.unsold), ty(['unsold'])],
                uns && ['Listings that sold', t.sold + t.unsold ? pc((t.sold / (t.sold + t.unsold)) * 100) : '–', {}],
                ['Bought by offer', N(ob.length - t.won), {}],
                ['Sold by offer', N(os.length - t.sold), {}],
              ]),
            ),
            box(
              'col',
              H2('Rax'),
              facts([
                ['Bought and sold together', N(vb + vs), {}],
                ['Average price paid', dash(ob, () => N(vb / ob.length)), {}],
                ['Average received for a sale', dash(os, () => N(vs / os.length)), {}],
                [
                  "Real's cut",
                  N(cut),
                  {
                    ex: 'mk',
                    more: '<p>What buyers paid, less what reached you. Any listing fee Real gave back when a card sold is already in it.</p>',
                  },
                ],
                list > 0 && ['Listing fees', N(list), ty(['fee'])],
              ]),
            ),
          ),
        { note: 'Counts, averages and what Real kept' },
      ),
      fold(
        'mk_per',
        'Prices for a rating point',
        () => [
          say('The price divided by the rating, so big and small cards compare. A card rated 8 that costs 80 rax is 10 rax a rating point.'),
          facts([
            ['You usually pay', d1(C.med(m.pb)), { s: 'rax a rating point' }],
            ['You usually sell for', d1(C.med(m.ps)), { s: "rax a rating point, before Real's cut" }],
          ]),
          fig(
            'Over time',
            `A gap means fewer than ${least} trades`,
            line(
              lab(),
              [
                { n: 'Bought at', c: c1, v: mm(ob) },
                { n: 'Sold at', c: c2, v: mm(os) },
              ],
              { xt: full(), h: 210, fmt: d1, label: 'Usual rax a rating point' },
            ),
          ),
        ],
        { note: 'What you usually pay and get' },
      ),
      fold(
        'mk_rk',
        'Where the rax went',
        () =>
          ranks(
            [...ob, ...os],
            [
              ['player', 'Players'],
              ['who', 'Trading partners'],
              ['sport', 'Sports'],
              ['season', 'Seasons'],
              ['card', 'Single cards'],
              ['day', 'Biggest days'],
              ['hour', 'Busiest hours'],
            ],
          ),
        { note: 'Players, partners, sports, seasons, cards, days and hours' },
      ),
    ),
  ];
}
function side(m, buy) {
  const x = ctx(),
    t = x.T,
    p = m.was || {},
    l = buy ? m.ob : m.os,
    v = buy ? m.vb : m.vs,
    pt = C.med(buy ? m.pb : m.ps),
    wonN = buy ? t.won : t.sold,
    was = buy ? p.vb : p.vs,
    key = buy ? 'mb' : 'ms';
  if (!l.length) return [lead(`You ${buy ? 'bought' : 'sold'} no cards here${x.all ? '' : ' in this period'}.`)];
  return [
    lead(
      pt == null
        ? `You ${buy ? 'bought' : 'sold'} ${many(m.cards(l), 'card')} for ${N(v)} rax.`
        : `You usually ${buy ? 'pay' : 'sell for'} about <b>${d1(pt)} rax for each rating point</b>${buy ? '' : " before Real's cut"}, so a card rated 8 ${buy ? 'costs you' : 'goes for'} around ${N(pt * 8)}.`,
    ),
    tiles([
      [buy ? 'Spent on cards' : 'Received from sales', N(v), { now: v, p: was, good: buy ? 0 : 1, s: buy ? '' : "after Real's cut" }],
      [
        buy ? 'Cards bought' : 'Cards sold',
        N(m.cards(l)),
        { now: m.cards(l), p: buy ? p.nb : p.ns, s: m.cards(l) > l.length ? `in ${many(l.length, buy ? 'buy' : 'sale')}` : '' },
      ],
      [
        buy ? 'Auctions won' : 'Auctions sold',
        N(wonN),
        {
          go: () => records({ ty: [T(buy ? 'buy_auction' : 'sell_auction')] }),
          s: l.length > wonN ? `the other ${N(l.length - wonN)} by offer` : '',
        },
      ],
      [
        'For each rating point',
        d1(pt),
        {
          ex: 'mk',
          more: `${POINT}<p>Half your ${buy ? 'buys' : 'sales'} were under this and half over, out of ${N((buy ? m.pb : m.ps).length)} with a known rating.</p>`,
          s: `average ${buy ? 'buy' : 'sale'} ${N(v / l.length)} rax`,
        },
      ],
    ]),
    fig(buy ? 'Most bought players' : 'Most sold players', '', ranks(l, [['player', 'Players']])),
    box(
      'folds',
      fold(key + '_now', "Against today's prices", () => against(l, m.deal, buy), { note: buy ? 'Did you buy low?' : 'Did you sell high?' }),
      fold(key + '_when', buy ? 'Best times to buy' : 'Best times to sell', () => timing(l, m.bi, buy), { note: 'By hour and day of the week' }),
    ),
  ];
}
const FO = [
  ['pr', 'Most profit'],
  ['roi', 'Best return'],
  ['loss', 'Biggest loss'],
  ['worst', 'Worst return'],
  ['fast', 'Fastest profit'],
  ['long', 'Longest held'],
  ['same', 'Sold the same day'],
  ['pd', 'Most profit a day'],
];
/* Every sale with a known cost, ranked. */
function flips(fl, deal) {
  const X = D(),
    host = h('<div></div>'),
    tools = h('<div class="tl mkt"></div>'),
    src = i => X.str[X.v[i]] || '',
    roi = i => (X.b[i] > 0 ? (X.pr[i] / X.b[i]) * 100 : null);
  let by = LS.get('flk', 'pr'),
    from = LS.get('flf', 'all');
  if (!FO.some(f => f[0] === by)) by = 'pr';
  /* A return on a card that cost next to nothing says little, so those two lists start at 100 rax. */
  const pct = () => by === 'roi' || by === 'worst',
    mk = () => (pct() ? ['flmin', 100] : ['flmin0', 0]),
    draw = () => {
      const least = LS.get(...mk()),
        l = fl.filter(i => X.b[i] >= least && (from === 'all' || /pack/.test(src(i)) === (from === 'pack'))),
        w = l.filter(i => X.pr[i] > 0),
        bad = l.filter(i => X.pr[i] < 0),
        [a, f] = {
          pr: [w, i => X.pr[i]],
          roi: [w, roi],
          loss: [bad, i => -X.pr[i]],
          worst: [bad, i => -roi(i)],
          fast: [w, i => -X.h[i]],
          long: [w, i => X.h[i]],
          same: [w.filter(i => X.h[i] < C.DAY), i => X.pr[i]],
          pd: [w.filter(i => X.h[i] > 0), i => X.pr[i] / Math.max(X.h[i] / C.DAY, 1 / 24)],
        }[by];
      host.replaceChildren(
        table(
          'fl2' + (pct() ? 'r' : ['pr', 'loss'].includes(by) ? 'p' : 'h'),
          [
            {
              k: 'p',
              n: 'Card',
              l: 1,
              f: i =>
                `<span class="pn">${pface(P1(i), 28)}<span><b>${esc(nameOfTx(i))}</b><small>${esc(season(i))}${X.ra[i] ? `, ${rar(X.ra[i])}` : ''}${deal(i).n > 1 ? ` and ${N(deal(i).n - 1)} more` : X.r[i] > 0 ? ` ${d1(X.r[i])}` : ''}</small></span></span>`,
            },
            { k: 'b', n: 'Cost', f: i => N(X.b[i]) },
            { k: 'a', n: 'Sold for', f: i => N(X.x[i]) },
            { k: 'f', n: "Real's cut", f: i => N(X.f[i]), hide: 1 },
            { k: 'r', n: 'Profit', f: i => money(X.pr[i]), m: 1 },
            { k: 'x', n: 'Return', f: i => `<span class="${tone(roi(i))}">${pc(roi(i))}</span>`, hide: !pct() },
            { k: 'h', n: 'Held', f: i => span(X.h[i]), hide: pct() || ['pr', 'loss'].includes(by) },
            { k: 'v', n: 'How you got it', l: 1, f: i => WHY[src(i)] || '', hide: 1 },
            { k: 'd', n: 'Sold on', f: i => dt(X.day[i]), hide: 1 },
          ],
          C.top(a, f, 100),
          { n: 15, pn: 6, go: txSheet, nil: 'No sales like that here.' },
        ),
      );
    },
    bar = () => {
      tools.replaceChildren(
        menu('Rank by', FO, by, v => {
          LS.set('flk', (by = v));
          bar();
          draw();
          $('select', tools).focus();
        }),
        menu(
          'Which cards',
          [
            ['all', 'Every card'],
            ['buy', 'Not from packs'],
            ['pack', 'From packs'],
          ],
          from,
          v => {
            LS.set('flf', (from = v));
            draw();
          },
        ),
        minBox(...mk(), draw, 'Cost at least'),
      );
    };
  bar();
  draw();
  return box('', tools, host);
}
function profit(m) {
  const X = D(),
    x = ctx(),
    t = x.T,
    { fl } = m;
  if (!fl.length) return [lead(`No sale here has a known cost${x.all ? '' : ' in this period'}, so there's no profit to show.`)];
  const hold = fl.map(i => X.h[i]).filter(v => v != null),
    won = l => l.filter(i => X.pr[i] > 0).length,
    fp = C.gather(
      fl.filter(i => P1(i) >= 0),
      P1,
      i => X.pr[i],
    ),
    bf = C.top(fp, o => o.v, 1)[0],
    cons = C.top(
      fp.filter(o => o.n >= 5),
      o => won(o.l) / o.n + o.n / 1e4,
      1,
    )[0],
    from = C.gather(
      fl,
      i => X.str[X.v[i]] || 'other',
      i => X.pr[i],
    ).sort((a, b) => b.v - a.v);
  return [
    lead(
      `<b>${N(t.wins)} of ${many(fl.length, 'sale')}</b> made a profit. Together they ${t.profit >= 0 ? 'made' : 'lost'} <b class="${tone(t.profit)}">${N(Math.abs(t.profit))} rax</b> after Real's cut.`,
    ),
    tiles([
      ['Sold at a profit', pc((t.wins / fl.length) * 100), {}],
      ["Before Real's cut", sg(sum(fl, i => X.x[i] - X.b[i])), { c: tone(sum(fl, i => X.x[i] - X.b[i])), s: 'price less what it cost' }],
      ['Usual time held', span(C.med(hold)), { s: `average ${span(C.avg(hold))}` }],
      bf
        ? [
            'Most profit from',
            esc(pname(bf.k)),
            { c: 'w', s: `${sg(bf.v)}, ${many(bf.n, 'sale')}`, go: () => records({ pl: bf.k, ty: SELL.map(T) }) },
          ]
        : null,
    ]),
    fig('Your sales, ranked', '', flips(fl, m.deal)),
    box(
      'folds',
      fold(
        'mp_from',
        'Where the profit came from',
        () => [
          facts([
            ...from.map(o => [
              WHY[o.k] || 'Other cards',
              sg(o.v),
              { c: tone(o.v), s: `${many(o.n, 'sale')}, ${pc((won(o.l) / o.n) * 100)} at a profit` },
            ]),
            [
              'Most reliable player',
              cons ? esc(pname(cons.k)) : '–',
              { s: cons ? `${N(won(cons.l))} of ${N(cons.n)} sales at a profit` : 'needs 5 sales of one player' },
            ],
          ]),
          say('Each sale is matched to the exact card you got. A card pulled from a pack costs its share of the pack.'),
        ],
        { note: 'Packs, auctions, offers and swaps' },
      ),
    ),
  ];
}
page(
  'market',
  () => {
    const m = trades();
    return [
      h1('Marketplace'),
      m.ob.length || m.os.length || m.fl.length
        ? parts('mk', [
            ['sum', 'Summary', () => summary(m)],
            ['buy', 'Buying', () => side(m, 1)],
            ['sell', 'Selling', () => side(m, 0)],
            ['pr', 'Profit', () => profit(m)],
          ])
        : lead(`No cards bought or sold${ctx().all ? ' for these filters' : ' in these dates'}.`),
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
