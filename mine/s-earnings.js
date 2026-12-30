/* My Analytics: earnings. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, h, fig, line, cols, bars, donut, calendar } from './charts.js';
import { c1, c2, c3, c4, T, D, h1, nb, lab, full, bySeg, earnSer, pick, PASS, passSport } from './kit.js';
const { S, ctx, facts, tiles, lead, fold, table, box, sheet, records, goPass, page, dt, tag, sc, spn, delta, $$ } = A;
/* ---------- Earnings ---------- */
const KINDS = [
    ['earn_game', 'Game earnings', c2],
    ['earn_otd', 'On This Day', c1],
    ['earn_prestige', 'Prestige', c3],
    ['earn_reward', 'Rewards', c4],
  ],
  PAY = ['earn_game', 'earn_otd'];
/* Rax by game day between a and b: Real's ledger, or the passes when a sport, player, team or season is picked. */
const byDay = (kinds, a, b) => {
    const X = D(),
      m = new Map(),
      add = (d, v) => d >= a && d <= b && m.set(d, (m.get(d) || 0) + v);
    if (C.narrow(S)) {
      for (const p of X.passes) if (C.passOk(p, S)) for (const [d, v] of A.F.d[p.k] || []) add(d, v);
    } else {
      const want = new Set(kinds.map(T));
      for (const i of C.pick(X, S, X.first, X.today)) if (X.role[i] === C.EARN && want.has(X.ty[i])) add(X.dy[i] || X.day[i], X.a[i]);
    }
    return m;
  },
  dayEarn = () => {
    const R = ctx().R;
    return byDay(
      KINDS.map(k => k[0]),
      R.a,
      R.b,
    );
  },
  total = m => [...m.values()].reduce((a, v) => a + v, 0),
  bestSpan = (m, k) =>
    C.top(
      C.gather(
        [...m],
        o => (k === 'week' ? o[0] - ((C.wday(o[0]) + 6) % 7) : C.ym(o[0])),
        o => o[1],
      ),
      o => o.v,
      1,
    )[0],
  monthName = k => new Date(k + '-15').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

/* The last full days (up to 30) against the same number before them. */
const lately = () => {
  const X = D(),
    R = ctx().R,
    e = Math.min(R.b, X.today - 1),
    n = Math.min(30, R.len);
  if (e < R.a) return null;
  const cur = total(byDay(PAY, e - n + 1, e)),
    prev = e - 2 * n + 1 >= X.first ? total(byDay(PAY, e - 2 * n + 1, e - n)) : null,
    ch = prev > 0 ? ((cur - prev) / prev) * 100 : null;
  return { n, cur, prev, ch, now: e === X.today - 1 };
};

page(
  'earnings',
  () => {
    const X = D(),
      x = ctx(),
      t = x.T,
      R = x.R,
      nar = C.narrow(S),
      pay = byDay(PAY, R.a, R.b),
      all = dayEarn(),
      l = lately(),
      bd = C.top([...all], o => o[1], 1)[0],
      PP = [...x.pass().values()].filter(o => o.earn > 0),
      placed = [],
      games = [];
    for (const p of X.passes)
      if (C.passOk(p, S))
        for (const [d, v, w] of A.F.d[p.k] || [])
          if (d >= R.a && d <= R.b) {
            placed.push([v, w]);
            games.push([v, d, p, w]);
          }
    games.sort((a, b) => b[0] - a[0]);
    const onDay = placed.reduce((a, r) => a + r[0], 0),
      exact = placed.reduce((a, r) => a + (r[1] ? r[0] : 0), 0),
      unplaced = Math.max(0, t.pass - onDay);

    const span = l ? (l.n === 1 ? 'day' : `${l.n} days`) : '',
      trend =
        !l || l.ch == null
          ? ''
          : Math.abs(l.ch) < 3
            ? ` Lately it's holding steady: ${N(l.cur)} in the ${l.now ? 'last' : 'final'} ${span}.`
            : ` Lately it's <b class="${l.ch > 0 ? 'up' : 'dn'}">${l.ch > 0 ? 'rising' : 'falling'}</b>: the ${l.now ? 'last' : 'final'} ${span} paid ${N(Math.abs(l.ch))}% ${l.ch > 0 ? 'more' : 'less'} than the ${l.n === 1 ? 'day' : l.n} before.`,
      say = lead(
        t.pass || t.other
          ? `Your passes ${x.all ? 'have paid' : 'paid'} <b>${N(t.pass)} rax</b>${x.all ? '' : ' in these dates'}.${trend}`
          : 'Your passes paid nothing in these dates.',
      );

    const key = tiles([
      [
        'Pass earnings',
        N(t.pass),
        {
          ex: t.life ? 'life' : 'passes',
          s: t.life ? `from ${N(PP.length)} passes` : nar ? 'from days worked out' : '',
        },
      ],
      l && [
        `${l.now ? 'Last' : 'Final'} ${l.n === 1 ? 'full day' : `${l.n} full days`}`,
        N(l.cur),
        {
          ex: 'passes',
          more: `<p>Full days only, so today is left out. ${nar ? 'Added up from the game days that can be tied to a pass, which are mostly worked out.' : 'Game earnings and On This Day, counted on the day of the game.'}</p>`,
          s: l.prev == null ? '' : `${delta(l.cur, l.prev)} on the ${l.n === 1 ? 'day' : l.n} before`,
        },
      ],
      ['Prestige and rewards', N(t.other), { ex: 'earn', s: nar ? "can't be split this way" : '' }],
      ['Best day', bd ? N(bd[1]) : '–', { s: bd ? dt(bd[0]) : '', go: bd ? () => dayPasses(bd[0]) : null }],
    ]);

    const bk = nb(),
      inB = m => bk.map(([a, b]) => [...m].reduce((s, [d, v]) => (d >= a && d <= b ? s + v : s), 0)),
      pv = inB(pay),
      main = fig(
        'Over time',
        '',
        box(
          '',
          cols(
            lab(),
            [
              { n: nar ? 'Earned' : 'Passes', c: c2, v: pv },
              ...(nar ? [] : [{ n: 'Prestige and rewards', c: c3, v: inB(all).map((v, i) => Math.max(0, v - pv[i])) }]),
            ],
            { xt: full(), h: 240, onPick: i => pick({ ty: KINDS.map(k => T(k[0])) }, i), label: 'Earnings over time' },
          ),
          h(
            `<p class="mu">${nar ? 'Only the earnings that can be tied to a game day, mostly worked out.' : 'Each game counts on the day it was played.'}${R.b === X.today && x.by !== 'day' ? ' The last bar is still filling.' : ''}</p>`,
          ),
        ),
        { tools: [bySeg()], table: () => main.querySelector('.ch')._table() },
      );

    const top = fig(
      'Top earning passes',
      t.life ? 'Lifetime totals, as Real shows them.' : 'Worked out day by day for these dates.',
      table(
        'etop',
        [
          { k: 'p', n: 'Pass', l: 1, f: o => PASS(o.p), v: o => o.p.name },
          { k: 'e', n: 'Earned', m: 1, f: o => N(o.earn), v: o => o.earn },
          { k: 'i', n: 'Invested', f: o => N(o.inv), v: o => o.inv },
        ],
        PP,
        { sort: 'e', n: 10, pn: 5, go: o => goPass(o.p), nil: 'No pass earned anything in these dates.' },
      ),
    );

    const bySport = () => {
      const sums = new Map();
      for (const o of PP) sums.set(o.p.sp, (sums.get(o.p.sp) || 0) + o.earn);
      const S1 = [...passSport(bk)].map(([s, v]) => ({ s, v: v.reduce((a, z) => a + z, 0), l: v })).sort((a, b) => b.v - a.v),
        first = S1.slice(0, 5);
      return [
        fig(
          'Total by sport',
          t.life ? "Real's pass totals, added up." : '',
          bars(
            [...sums].sort((a, b) => b[1] - a[1]).map(([s, v]) => ({ n: spn(s), v, c: sc(s), go: () => A.go('sports/' + s) })),
            { vn: 'Earned', xn: 'Sport' },
          ),
        ),
        fig(
          'Sports over time',
          onDay < t.pass ? `Worked out, and only the ${N(onDay)} that can be tied to a game day.` : 'Worked out from your passes.',
          cols(
            lab(),
            [
              ...first.map(r => ({ n: spn(r.s), c: sc(r.s), v: r.l })),
              ...(S1.length > 5 ? [{ n: 'Other sports', c: 'var(--fld)', v: bk.map((_, i) => S1.slice(5).reduce((a, r) => a + r.l[i], 0)) }] : []),
            ],
            { xt: full(), h: 240 },
          ),
        ),
      ];
    };

    const byKind = () => [
      ...(nar
        ? []
        : [
            fig(
              'By kind',
              'What Real paid out day by day, which can differ from the pass totals.',
              donut(
                KINDS.map(([k, n, c]) => ({ n, v: t[k.slice(5)], c, go: () => records({ ty: [T(k)] }) })),
                { unit: 'earned' },
              ),
            ),
          ]),
      fig('Added up', '', line(lab(), [{ n: 'Earned', c: c2, v: C.cum(earnSer()), area: 1 }], { xt: full(), h: 220 })),
    ];

    const byWeekday = () => {
      const sum = Array(7).fill(0),
        n = Array(7).fill(0),
        end = Math.min(R.b, X.today - 1);
      for (let d = Math.max(R.a, X.first); d <= end; d++) {
        n[C.wday(d)]++;
        sum[C.wday(d)] += pay.get(d) || 0;
      }
      return [
        fig(
          'Average pass earnings by day',
          `By the day the game was played.${nar ? ' Mostly worked out.' : ''}`,
          bars(
            [1, 2, 3, 4, 5, 6, 0].map(d => ({
              n: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d],
              v: n[d] ? sum[d] / n[d] : 0,
              c: c2,
            })),
            { vn: 'Average', xn: 'Day' },
          ),
        ),
      ];
    };

    const bests = () => {
      const bw = bestSpan(all, 'week'),
        bm = bestSpan(all, 'month');
      return [
        facts([
          ['Average a day', N(t.earn / R.len), {}],
          ['Best week', bw ? N(bw.v) : '–', { s: bw ? 'from ' + dt(bw.k) : '' }],
          ['Best month', bm ? N(bm.v) : '–', { s: bm ? monthName(bm.k) : '' }],
        ]),
        fig(
          'Best game days by one pass',
          'Rows marked worked out are not figures Real showed.',
          table(
            'gd',
            [
              { k: 'p', n: 'Pass', l: 1, f: r => PASS(r[2]) },
              { k: 'd', n: 'Day', f: r => dt(r[1]) },
              { k: 'v', n: 'Earned', m: 1, f: r => N(r[0]) },
              { k: 'w', n: '', f: r => (r[3] ? tag('Shown by Real', 'on') : tag('Worked out')) },
            ],
            games.slice(0, 40),
            { n: 10, pn: 5, go: r => goPass(r[2]) },
          ),
        ),
      ];
    };

    const finished = () => [
      table(
        'otd',
        [
          { k: 'p', n: 'Pass', l: 1, f: o => PASS(o.p) },
          { k: 'e', n: 'Earned', m: 1, f: o => N(o.earn), v: o => o.earn },
          { k: 'i', n: 'Invested', f: o => N(o.inv), v: o => o.inv },
        ],
        PP.filter(o => !o.p.live),
        { sort: 'e', n: 8, pn: 5, go: o => goPass(o.p), nil: 'No earnings from finished seasons in these dates.' },
      ),
    ];

    const coming = () => {
      const nx = Object.entries(X.q.otdCal || {})
          .filter(([d]) => d >= C.iso(X.today))
          .sort()
          .slice(0, 14),
        sum = nx.reduce((a, r) => a + r[1], 0),
        pace = total(
          byDay(
            KINDS.map(k => k[0]),
            X.today - 30,
            X.today - 1,
          ),
        );
      return [
        facts([
          [
            'Next 30 days',
            N(pace),
            {
              k: 'p',
              s: 'if the last 30 days repeat',
              ex: 'earn',
              more: '<p>This is simply what was earned in the last 30 full days, carried forward.</p>',
            },
          ],
        ]),
        fig(
          'On This Day rax to claim',
          nx.length ? `${N(sum)} over the next ${nx.length} days that have something, from Real's calendar for what you hold.` : '',
          nx.length
            ? cols(
                nx.map(r => dt(C.dnum(r[0]), 0)),
                [{ n: 'Available', c: c1, v: nx.map(r => r[1]) }],
                { h: 200 },
              )
            : '<p class="nil">Real hasn\'t sent the calendar.</p>',
        ),
      ];
    };

    const sure = () => [
      h(
        `<p>${x.all ? "The total on each pass is Real's own number. " : ''}Real shows the exact game day for only some of it. The rest is worked out from each player's games, or can't be tied to a day at all, so day, sport over time and single game figures can fall short of the totals.</p>`,
      ),
      donut(
        [
          { n: 'Day shown by Real', v: exact, c: c2 },
          { n: 'Day worked out', v: onDay - exact, c: c1 },
          { n: 'No day known', v: unplaced, c: 'var(--fld)' },
        ],
        { unit: 'pass rax' },
      ),
    ];

    return [
      h1('Earnings'),
      say,
      key,
      main,
      top,
      box(
        'folds',
        fold('e_sport', 'By sport', bySport, { note: 'Totals and over time' }),
        fold('e_kind', 'By kind and added up', byKind, { note: 'Games, On This Day, prestige, rewards' }),
        fold('e_wday', 'By day of the week', byWeekday, { note: 'Which days pay most' }),
        fold(
          'e_cal',
          'Every day',
          () =>
            fig(
              'Earnings by day',
              'Brighter means more rax earned. Tap a day to see which passes earned it.',
              calendar(R.a, R.b, all, { wday: C.wday, iso: C.iso, unit: 'Earned', go: dayPasses }),
            ),
          { note: 'A calendar of what you earned' },
        ),
        fold('e_best', 'Best days', bests, { note: 'Best week, month and single games' }),
        fold('e_done', 'Finished seasons', finished, { note: 'Passes now earning through On This Day' }),
        fold('e_next', "What's coming", coming, { note: 'Next 30 days and On This Day' }),
        fold('e_sure', 'How exact these figures are', sure, { note: "What Real shows and what's worked out" }),
      ),
    ];
  },
  { need: 'F' },
);
function dayPasses(d) {
  const l = [];
  for (const p of D().passes) if (C.passOk(p, S)) for (const r of A.F.d[p.k] || []) if (r[0] === d) l.push([p, r[1], r[2]]);
  l.sort((a, b) => b[1] - a[1]);
  const paid = byDay(
      KINDS.map(k => k[0]),
      d,
      d,
    ).get(d),
    sum = l.reduce((a, r) => a + r[1], 0),
    body = box(
      '',
      h(
        `<p class="mu">${C.narrow(S) || !paid ? '' : `Real credited ${N(paid)} for this day. `}The passes below add up to ${N(sum)}. The two can differ, because many pass figures are worked out and some can't be tied to a day.</p>`,
      ),
      table(
        'dp',
        [
          { k: 'p', n: 'Pass', l: 1, f: r => PASS(r[0]) },
          { k: 'v', n: 'Earned', m: 1, f: r => N(r[1]) },
          { k: 'w', n: '', f: r => (r[2] ? tag('Shown by Real', 'on') : tag('Worked out')) },
        ],
        l,
        {
          n: 60,
          go: r => {
            $$('dialog[open]').forEach(x => x.close());
            goPass(r[0]);
          },
          nil: 'No pass by pass figures for this day.',
        },
      ),
    );
  sheet(dt(d), body);
}

export { dayEarn, dayPasses, bestSpan };
