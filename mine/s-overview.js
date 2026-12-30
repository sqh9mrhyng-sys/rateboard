/* My Analytics: overview. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, h, fig, line, cols, donut, calendar } from './charts.js';
import { c1, c2, c3, T, D, money, h1, lab, full, bySeg, ser, amt, earnSer, pick, PASS, sportRows, NF, notice, beven } from './kit.js';
import { insightList } from './s-insights.js';
const { ctx, facts, tiles, lead, fold, table, seg, row, box, records, go, goPass, page, sg, tone, pc, dt, sc, spn, LS, PH } = A;
page(
  'overview',
  () => {
    const x = ctx(),
      t = x.T,
      p = x.prev || {},
      val = x.val(),
      be = beven(),
      spend = ser(i => (D().role[i] === C.SPEND ? -amt(i) : 0)),
      sale = ser(i => (D().role[i] === C.SALE ? amt(i) : 0)),
      earn = earnSer(),
      back = spend.map((_, i) => earn[i] + sale[i]),
      sure = k => C.groupsIn(D(), x.ix, k).filter(g => g.conf >= 2).length,
      sw = sure('swap'),
      s16 = sure('160'),
      cardsN = x.ix.reduce((a, i) => a + (D().nc[i] || 0), 0);
    let mode = LS.get('ovm', 'cum');
    const holder = h('<div></div>'),
      draw = () => {
        const l = lab(),
          f = full();
        holder.replaceChildren(
          mode === 'cum'
            ? line(
                l,
                [
                  { n: 'Spent', c: c1, v: C.cum(spend) },
                  { n: 'Got back', c: c2, v: C.cum(back), area: 1 },
                ],
                { xt: f, h: 300, onPick: i => pick({}, i), label: 'Spending against earnings and sales, added up' },
              )
            : mode === 'net'
              ? line(l, [{ n: 'Net cash flow', c: c1, v: C.cum(back.map((v, i) => v - spend[i])), area: 1 }], {
                  xt: f,
                  h: 300,
                  onPick: i => pick({}, i),
                  label: 'Net cash flow, added up',
                })
              : cols(
                  l,
                  [
                    { n: 'Earnings', c: c2, v: earn },
                    { n: 'Sales', c: c3, v: sale },
                    { n: 'Spending', c: c1, v: spend.map(v => -v) },
                  ],
                  { xt: f, h: 300, onPick: i => pick({}, i), label: 'Cash flow' },
                ),
        );
      };
    draw();
    const up = t.net >= 0,
      per = x.all ? '' : ' in these dates',
      parts1 = `<table class="tb mini"><tr><td class="l">Earnings</td><td>${N(t.earn)}</td></tr><tr><td class="l">Sales</td><td>+${N(t.sales)}</td></tr><tr><td class="l">Spending</td><td>−${N(t.spend)}</td></tr><tr class="tot"><td class="l">Net</td><td>${sg(t.net)}</td></tr></table>`,
      say = lead(
        !t.spend && !t.earn && !t.sales
          ? 'Nothing happened in these dates.'
          : `You're <b class="${tone(t.net)}">${N(Math.abs(t.net))} rax ${up ? 'ahead' : 'behind'}</b>${per}. ${t.spend ? `Of the ${N(t.spend)} you put in, <b>${pc(((t.earn + t.sales) / t.spend) * 100)}</b> has come back.` : 'You spent nothing.'}`,
      ),
      key = tiles([
        ['Net cash flow', sg(t.net), { ex: 'net', more: parts1, c: tone(t.net), now: t.net, p: p.net }],
        ['Pass earnings', N(t.pass), { ex: t.life ? 'life' : 'passes', now: t.pass, p: p.pass }],
        ['Worth now', N(val), { k: 'e', ex: 'value', s: 'the cards you hold' }],
        x.all && D().led
          ? ['If you sold it all', sg(t.net + val), { k: 'e', c: tone(t.net + val), ex: 'ret' }]
          : ['Spent', N(t.spend), { ex: 'spend', now: t.spend, p: p.spend, good: 0 }],
      ]),
      chart = fig('Rax in and rax back', '', holder, {
        cls: 'hero',
        nofull: 1,
        tools: [bySeg()],
        table: () => holder.firstElementChild._table(),
      });
    holder.before(
      seg(
        [
          ['cum', 'In and out'],
          ['net', 'Net'],
          ['flow', 'By period'],
        ],
        mode,
        v => {
          mode = v;
          LS.set('ovm', v);
          draw();
        },
        'Chart',
      ),
    );
    const G = (ty, extra) => () => records({ ty: ty.map(T), ...extra });
    const money1 = facts([
      ['Spent', N(t.spend), { ex: 'spend', now: t.spend, p: p.spend, good: 0 }],
      ['Received from sales', N(t.sales), { ex: 'sales', now: t.sales, p: p.sales }],
      ['Net spending', N(t.spend - t.sales), { ex: 'cost', now: t.spend - t.sales, p: p.spend - p.sales, good: 0 }],
      ['Pass earnings', N(t.pass), { ex: t.life ? 'life' : 'passes', now: t.pass, p: p.pass, s: t.life ? 'lifetime, from your passes' : '' }],
      ['Prestige and rewards', N(t.other), { ex: 'earn', now: t.other, p: p.other }],
      [
        'Profit on sales',
        sg(t.profit),
        { c: tone(t.profit), ex: 'realized', now: t.profit, p: p.profit, s: `${N(t.flips)} sales with a known cost` },
      ],
      ['Worth now', N(val), { k: 'e', ex: 'value', s: 'the cards you hold' }],
      /* All time only: what you hold wasn't built up in one short period, so set against that period's spending these mislead. */
      x.all && [
        'If you sold it all',
        D().led ? sg(t.net + val) : '–',
        { k: 'e', c: D().led ? tone(t.net + val) : '', ex: 'ret', s: D().led ? '' : NF },
      ],
      x.all && [
        'Return',
        D().led && t.spend ? pc(((t.net + val) / t.spend) * 100, 1) : '–',
        { k: 'e', c: D().led ? tone(t.net + val) : '', ex: 'roi' },
      ],
      [
        'Break-even',
        !D().led ? '–' : be.days == null ? 'Not at this pace' : be.days === 0 ? 'Already there' : dt(D().today + Math.ceil(be.days)),
        { k: be.days ? 'p' : '', ex: 'beven', s: be.days ? `${N(be.left)} rax left at ${N(be.day)} a day` : '' },
      ],
    ]);
    const act = facts([
      ['Packs opened', N(t.packs), { go: () => go('packs'), now: t.packs, p: p.packs, s: t.freePacks ? `${N(t.freePacks)} free` : '' }],
      ['Cards pulled', N(cardsN), { go: () => go('packs') }],
      ['Swaps', N(sw), { go: () => go('swaps') }],
      ['160s', N(s16), { go: () => go('160s') }],
      ['Auctions won', N(t.won), { go: G(['buy_auction']), now: t.won, p: p.won }],
      ['Auctions sold', N(t.sold), { go: G(['sell_auction']), now: t.sold, p: p.sold }],
      ['Accepted offers', N(t.offers), { go: G(['buy_offer', 'sell_offer']), now: t.offers, p: p.offers }],
      ['Players collected', N(t.players), { go: () => go('players') }],
      ['Trading partners', N(t.people), { go: () => go('swaps') }],
    ]);
    const avg = facts([
      ['Spent a day', N(t.spend / x.R.len), { now: t.spend / x.R.len, p: p.spend / (x.R.pb - x.R.pa + 1), good: 0 }],
      ['Earned a day', N(t.earn / x.R.len), { now: t.earn / x.R.len, p: p.earn / (x.R.pb - x.R.pa + 1) }],
      ['Average pack cost', t.paidPacks ? N(t.packCost / t.paidPacks) : '–', {}],
      ['Days you collected', N(t.days), { s: `of ${N(x.R.len)}` }],
      [
        'Busiest day',
        t.busy ? dt(t.busy) : '–',
        { s: t.busy ? `${N(t.busyN)} buys, packs and sales` : '', go: t.busy ? () => records({}, [t.busy, t.busy]) : null },
      ],
    ]);
    const M = [...x.pass().values()].filter(o => o.inv > 0 || o.earn > 0 || o.sale > 0),
      traced = M.reduce((a, o) => a + o.earn, 0),
      day = new Map();
    for (const i of x.ix) if (D().role[i] === 1) day.set(D().day[i], (day.get(D().day[i]) || 0) - amt(i));
    const few = PH.matches ? 3 : 5,
      best = C.top(M, o => o.profit, few),
      worst = C.top(M, o => -o.profit, few),
      ls = (l, t1) =>
        fig(
          t1,
          '',
          table(
            'ov' + t1[0],
            [
              { k: 'p', n: 'Pass', l: 1, f: o => PASS(o.p) },
              { k: 'i', n: 'Invested', f: o => N(o.inv) },
              { k: 'e', n: 'Earned', f: o => N(o.earn) },
              { k: 's', n: 'Sold for', f: o => (o.sale ? N(o.sale) : '–') },
              { k: 'r', n: 'Profit', f: o => money(o.profit), m: 1 },
            ],
            l,
            { go: o => goPass(o.p) },
          ),
        );
    return [
      h1('Overview'),
      say,
      key,
      chart,
      insightList(3),
      row(ls(best, 'Best passes'), ls(worst, 'Costliest passes')),
      box(
        'folds',
        fold(
          'ov_all',
          'All the numbers',
          () => [
            row(
              box('col', h('<h2 class="h3">Money</h2>'), money1),
              box('col', h('<h2 class="h3">Activity</h2>'), act),
              box('col', h('<h2 class="h3">Averages</h2>'), avg),
            ),
          ],
          { note: 'Money, activity and daily averages' },
        ),
        fold(
          'ov_sp',
          'By sport',
          () =>
            row(
              fig(
                'Where the rax went',
                'Spending by sport',
                donut(
                  sportRows(i => (D().role[i] === 1 ? -amt(i) : 0), x.ix),
                  { unit: 'spent', label: 'Spending by sport' },
                ),
              ),
              fig(
                'Where it came from',
                traced < t.pass * 0.98 ? `Only the ${N(traced)} of ${N(t.pass)} that can be traced to a pass` : 'What passes earned, by sport',
                donut(
                  C.gather(
                    [...x.pass().values()],
                    o => o.p.sp,
                    o => o.earn,
                  ).map(o => ({ n: spn(o.k), v: o.v, c: sc(o.k), go: () => go('sports/' + o.k) })),
                  { unit: 'earned', label: 'Pass earnings by sport' },
                ),
              ),
            ),
          { note: 'Spending and pass earnings' },
        ),
        fold(
          'ov_cal',
          'Every day',
          () =>
            fig(
              'Spending by day',
              'Brighter means more rax spent. Tap a day for its records.',
              calendar(x.R.a, x.R.b, day, { wday: C.wday, iso: C.iso, unit: 'Spent', go: d => records({}, [d, d]), label: 'Spending by day' }),
            ),
          { note: 'A calendar of what you spent' },
        ),
      ),
      notice(),
    ];
  },
  { need: 'F' },
);
