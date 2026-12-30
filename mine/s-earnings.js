/* My Analytics: earnings. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, fig, line, cols, bars, donut, calendar } from './charts.js';
import { c1, c2, c3, c4, T, D, h1, nb, lab, full, bySeg, amt, earnSer, pick, PASS, passSport, notice } from './kit.js';
const { S, ctx, facts, table, row, box, sheet, records, goPass, page, dt, tag, sc, spn, $$ } = A;
/* ---------- Earnings ---------- */
const dayEarn = () => {
    const X = D(),
      x = ctx(),
      m = new Map();
    if (C.narrow(S)) {
      for (const p of X.passes)
        if (C.passOk(p, S)) for (const [d, v] of A.F.d[p.k] || []) if (d >= x.R.a && d <= x.R.b) m.set(d, (m.get(d) || 0) + v);
    } else
      for (const i of x.ix)
        if (X.role[i] === C.EARN) {
          const d = X.dy[i] || X.day[i];
          m.set(d, (m.get(d) || 0) + amt(i));
        }
    return m;
  },
  bestSpan = (m, k) =>
    C.top(
      C.gather(
        [...m],
        o => (k === 'week' ? o[0] - ((C.wday(o[0]) + 6) % 7) : C.ym(o[0])),
        o => o[1],
      ),
      o => o.v,
      1,
    )[0];
page(
  'earnings',
  () => {
    const X = D(),
      x = ctx(),
      t = x.T,
      q = x.prev || {},
      m = dayEarn(),
      bd = C.top([...m], o => o[1], 1)[0],
      bw = bestSpan(m, 'week'),
      bm = bestSpan(m, 'month'),
      PP = [...x.pass().values()].filter(o => o.earn > 0),
      nar = C.narrow(S),
      bk = nb(),
      pS = passSport(bk),
      sT = [...pS].map(([s, v]) => ({ s, v: v.reduce((a, z) => a + z, 0), l: v })).sort((a, b) => b.v - a.v),
      top = sT.slice(0, 5),
      kinds = [
        ['earn_game', 'Game earnings', c2],
        ['earn_otd', 'On This Day', c1],
        ['earn_prestige', 'Prestige', c3],
        ['earn_reward', 'Rewards', c4],
      ],
      ver = PP.reduce((a, o) => a + o.earn - o.est, 0),
      tot = PP.reduce((a, o) => a + o.earn, 0),
      games = [];
    for (const p of X.passes) if (C.passOk(p, S)) for (const [d, v, w] of A.F.d[p.k] || []) if (d >= x.R.a && d <= x.R.b) games.push([v, d, p, w]);
    games.sort((a, b) => b[0] - a[0]);
    const ap = X.q.otdCal,
      nx = Object.entries(ap)
        .filter(([d]) => d >= C.iso(X.today))
        .sort()
        .slice(0, 14),
      old = PP.filter(o => !o.p.live),
      OC = nx.reduce((a, r) => a + r[1], 0),
      v30 = [...m].filter(o => o[0] > X.today - 30).reduce((a, o) => a + o[1], 0) / 30;
    return [
      h1(
        'Earnings',
        nar
          ? "From what each pass earned. Real's ledger pays all players as one daily sum."
          : t.life
            ? 'Lifetime earnings are the numbers Real shows on your passes'
            : 'What Real credited to you',
        bySeg(),
      ),
      notice(),
      row(
        box(
          'col',
          facts([
            [
              'Pass earnings',
              N(t.pass),
              { ex: t.life ? 'life' : 'passes', now: t.pass, p: q.pass, s: t.life ? `${N(PP.length)} passes, lifetime` : '' },
            ],
            ['Prestige and rewards', N(t.other), { ex: 'earn', now: t.other, p: q.other }],
            ['Credited a day', N(t.earn / x.R.len), {}],
            ['Best day', bd ? N(bd[1]) : '–', { s: bd ? dt(bd[0]) : '', go: bd ? () => dayPasses(bd[0]) : null }],
            ['Best week', bw ? N(bw.v) : '–', { s: bw ? 'from ' + dt(bw.k) : '' }],
            [
              'Best month',
              bm ? N(bm.v) : '–',
              { s: bm ? new Date(bm.k + '-15').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : '' },
            ],
            ['Next 30 days', N(v30 * 30), { k: 'p', s: "at your last 30 days' pace" }],
          ]),
        ),
        box(
          'col',
          facts([
            ...kinds.map(([k, n]) => [n, N(t[k.slice(5)]), { go: () => records({ ty: [T(k)] }) }]),
            [
              'Highest single day by a pass',
              games[0] ? N(games[0][0]) : '–',
              { s: games[0] ? esc(games[0][2].name) + ', ' + dt(games[0][1]) : '', go: games[0] ? () => goPass(games[0][2]) : null },
            ],
          ]),
        ),
        box(
          'col',
          fig(
            'Which days are exact',
            "Each pass's total is Real's own number. This is only about which game days it came from.",
            donut(
              [
                { n: 'Exact days from Real', v: ver, c: c2 },
                { n: 'Days worked out', v: Math.max(0, tot - ver), c: 'var(--fld)' },
              ],
              { unit: 'lifetime' },
            ),
          ),
        ),
      ),
      fig(
        'Earnings over time',
        nar ? '' : 'By game day. The sports are worked out from your passes; the last group comes straight from the ledger.',
        nar
          ? cols(lab(), [{ n: 'Earned', c: c2, v: earnSer() }], { xt: full(), h: 260 })
          : cols(
              lab(),
              [
                ...top.map(r => ({ n: spn(r.s), c: sc(r.s), v: r.l })),
                ...(sT.length > 5 ? [{ n: 'Other sports', c: 'var(--fld)', v: bk.map((_, i) => sT.slice(5).reduce((a, r) => a + r.l[i], 0)) }] : []),
                {
                  n: 'On This Day, prestige and rewards',
                  c: '#d5dfec',
                  v: C.series(X, x.ix, bk, i => (X.role[i] === C.EARN && X.ty[i] !== T('earn_game') ? amt(i) : 0)),
                },
              ],
              { xt: full(), h: 260, onPick: i => pick({ ty: kinds.map(k => T(k[0])) }, i) },
            ),
      ),
      row(
        fig(
          'Added up',
          D().led ? '' : 'From the ledger, as far back as it has imported',
          line(lab(), [{ n: 'Earned', c: c2, v: C.cum(earnSer()), area: 1 }], { xt: full(), h: 220 }),
        ),
        fig(
          'By kind',
          D().led ? '' : 'From the ledger, as far back as it has imported',
          donut(
            kinds.map(([k, n, c]) => ({ n, v: t[k.slice(5)], c, go: () => records({ ty: [T(k)] }) })),
            { unit: 'earned' },
          ),
        ),
      ),
      fig(
        'Earnings calendar',
        'By game day. Tap a day to see which passes earned.',
        calendar(x.R.a, x.R.b, m, { wday: C.wday, iso: C.iso, unit: 'Earned', go: dayPasses }),
      ),
      row(
        fig(
          'Top passes',
          '',
          bars(
            C.top(PP, o => o.earn, 12).map(o => ({
              n: o.p.name,
              s: `${o.p.sn2} ${C.SPN[o.p.sport]}`,
              v: o.earn,
              pre: A.passface(o.p, 26),
              go: () => goPass(o.p),
            })),
            { vn: 'Earned' },
          ),
        ),
        fig(
          'Best game days',
          'One pass, one day',
          table(
            'gd',
            [
              { k: 'p', n: 'Pass', l: 1, f: r => PASS(r[2]) },
              { k: 'd', n: 'Day', f: r => dt(r[1]) },
              { k: 'v', n: 'Earned', f: r => `${N(r[0])}${r[3] ? '' : `<small>worked out</small>`}` },
            ],
            games.slice(0, 40),
            { n: 10, go: r => goPass(r[2]) },
          ),
        ),
      ),
      row(
        fig(
          'Finished seasons',
          'Passes from past seasons earn through On This Day',
          table(
            'otd',
            [
              { k: 'p', n: 'Pass', l: 1, f: o => PASS(o.p) },
              { k: 'e', n: 'Earned', f: o => N(o.earn), v: o => o.earn },
              { k: 'i', n: 'Invested', f: o => N(o.inv), v: o => o.inv },
            ],
            old,
            { sort: 'e', n: 8, go: o => goPass(o.p), nil: 'No earnings from finished seasons yet.' },
          ),
        ),
        fig(
          'Next On This Day rax',
          `Real's own calendar for what you hold. ${N(OC)} over the next ${nx.length} days with something to claim. Not counted anywhere until you claim it.`,
          nx.length
            ? cols(
                nx.map(r => dt(C.dnum(r[0]), 0)),
                [{ n: 'Available', c: 'var(--fld)', v: nx.map(r => r[1]) }],
                { h: 200 },
              )
            : '<p class="nil">Real hasn\'t sent the calendar yet.</p>',
        ),
      ),
    ];
  },
  { need: 'F' },
);
function dayPasses(d) {
  const l = [];
  for (const p of D().passes) if (C.passOk(p, S)) for (const r of A.F.d[p.k] || []) if (r[0] === d) l.push([p, r[1], r[2]]);
  l.sort((a, b) => b[1] - a[1]);
  sheet(
    dt(d),
    table(
      'dp',
      [
        { k: 'p', n: 'Pass', l: 1, f: r => PASS(r[0]) },
        { k: 'v', n: 'Earned', f: r => N(r[1]) },
        { k: 'w', n: '', f: r => (r[2] ? tag('Real', 'on') : tag('Worked out')) },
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
}

export { dayEarn, dayPasses, bestSpan };
