/* My Analytics: sports. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h, fig, line, cols, bars, donut } from './charts.js';
import { c1, c2, T, D, money, h1, nb, lab, full, bySeg, amt, pick, passSport, PASS } from './kit.js';
import { txFew, txSheet } from './s-tx.js';
import { packSheet, haul, rarityBars, pullTable, seasonList, one } from './s-packs.js';
import { pcols } from './s-players.js';
const { S, ctx, facts, tiles, lead, fold, table, row, box, records, go, goPass, page, sg, tone, pc, d1, dt, pname, tag, sc, spn } = A;
/* ---------- Sports ---------- */
const sum = a => a.reduce((x, y) => x + y, 0),
  dot = s => `<span class="pn"><i class="sw big" style="--c:${sc(s)}"></i><b>${spn(s)}</b></span>`,
  num = (v, cls = tone(v)) => `<b class="${cls}">${sg(v)}</b>`,
  openSport = r => go('sports/' + r.s),
  /* No price for any pass held is unknown, not nothing. */
  worth = (val, n) => (val ? N(val) : n ? '–' : '0'),
  /* What the passes you hold in a sport are worth, whether or not anything happened to them in these dates. */
  held = (s, se) =>
    sum(
      D()
        .passes.filter(p => p.sp === s && (!se || p.se === se) && C.passOk(p, S))
        .map(p => p.val || 0),
    ),
  owned = (s, se) => D().passes.filter(p => p.sp === s && (!se || p.se === se) && p.own && C.passOk(p, S)).length,
  /* Lifetime pass pay has no dates for much of it. A chart over time is only fair when the dated days add up to the total. */
  dated = (pS, rows) => {
    const got = sum(rows.map(r => sum([...(pS.get(r.s) || [])]))),
      all = sum(rows.map(r => r.earn));
    return { got, all, ok: got >= all * 0.98, say: `Only ${N(got)} of ${N(all)} rax of pass earnings has a date` };
  };
/* Which sport is ahead and which is behind, in one sentence. */
function verdict(rows) {
  if (!rows.length) return lead('Nothing happened in these dates.');
  const l = rows.filter(r => isFinite(r.net)).sort((a, b) => b.net - a.net),
    per = ctx().all ? '' : ' in these dates';
  if (!l.length) return lead('Profit by sport needs your full rax history.');
  const a = l[0],
    z = l[l.length - 1],
    nm = r => `<b>${spn(r.s)}</b>`;
  if (l.length === 1) return lead(`${nm(a)} is <b class="${tone(a.net)}">${N(Math.abs(a.net))} rax ${a.net >= 0 ? 'ahead' : 'behind'}</b>${per}.`);
  if (a.net > 0 && z.net < 0)
    return lead(`${nm(a)} is making you the most (${num(a.net)}) and ${nm(z)} is losing you the most (${num(z.net)})${per}.`);
  if (z.net >= 0) return lead(`No sport is behind${per}. ${nm(a)} is furthest ahead (${num(a.net)}) and ${nm(z)} least (${num(z.net)}).`);
  return lead(`No sport is ahead${per}. ${nm(z)} is losing you the most (${num(z.net)}) and ${nm(a)} the least (${num(a.net)}).`);
}
function sports() {
  const x = ctx(),
    X = D(),
    M = [...x.pass().values()],
    R1 = [...new Set([...x.ix.map(i => X.sp[i]), ...M.map(o => o.p.sp)])]
      .filter(s => s >= 0)
      .map(s => sportRow(s, x, M))
      .filter(r => r.spend || r.earn || r.sales),
    bySpend = [...R1].sort((a, b) => b.spend - a.spend),
    tot = sum(R1.map(r => r.spend)),
    /* What Overview counts that belongs to no sport: the difference, so the two pages always add up. */
    un = { spend: x.T.spend - tot, sales: x.T.sales - sum(R1.map(r => r.sales)), earn: x.T.earn - sum(R1.map(r => r.earn)) },
    narrow = C.narrow(S);
  un.net = isFinite(x.T.net) ? un.earn + un.sales - un.spend : NaN;
  const sportNet = x.T.net - un.net,
    untraced = !x.all && !narrow ? x.T.pass - sum(R1.map(r => r.earn)) : 0,
    unTable = `<p>Listing fees, quick sales, rewards, prestige and other things Real doesn't put under a sport.</p><table class="tb mini"><tr><td class="l">Earnings</td><td>${sg(un.earn)}</td></tr><tr><td class="l">Sales</td><td>${sg(un.sales)}</td></tr><tr><td class="l">Spending</td><td>${sg(-un.spend)}</td></tr><tr class="tot"><td class="l">Net</td><td>${sg(un.net)}</td></tr></table>`,
    key = !R1.length
      ? null
      : narrow
        ? tiles([
            ['Profit', sg(x.T.net), { ex: 'net', c: tone(x.T.net) }],
            ['Spent', N(x.T.spend), { ex: 'spend' }],
            ['Earned', N(x.T.earn), { ex: 'earn' }],
            ['Sold for', N(x.T.sales), { ex: 'sales' }],
          ])
        : tiles([
            ['Net cash flow', sg(x.T.net), { ex: 'net', c: tone(x.T.net) }],
            ['From the sports', sg(sportNet), { ex: 'net', c: tone(sportNet) }],
            ['Not tied to a sport', sg(un.net), { ex: 'net', c: tone(un.net), more: unTable }],
          ]),
    list = fig(
      'Profit by sport',
      'Earnings plus sales, less spending. Cards you still hold are not counted. Tap a sport to open it.',
      table(
        'sp2',
        [
          { k: 'n', n: 'Sport', l: 1, f: r => dot(r.s), v: r => spn(r.s) },
          { k: 'sp', n: 'Spent', f: r => N(r.spend), v: r => r.spend },
          { k: 'e', n: 'Earned', f: r => N(r.earn), v: r => r.earn },
          { k: 'sa', n: 'Sold for', f: r => N(r.sales), v: r => r.sales },
          { k: 'd', n: 'Profit', f: r => money(r.net), v: r => (isFinite(r.net) ? r.net : null), m: 1 },
        ],
        R1,
        { sort: 'd', go: openSport },
      ),
    );
  if (untraced > x.T.pass * 0.05)
    list.append(
      h(
        `<p class="gap">In these dates ${N(untraced)} of ${N(x.T.pass)} rax of pass earnings can't be traced to a sport, so it counts under "Not tied to a sport". Sports may have done better than shown.</p>`,
      ),
    );
  if (!R1.length) return [h1('Sports'), verdict(R1)];
  const bk = nb(),
    pS = passSport(bk),
    cov = dated(pS, R1),
    top5 = bySpend.slice(0, 5),
    st = new Set(top5.map(q => q.s)),
    stack = (role, f) => {
      const of = keep =>
          role === 3
            ? bk.map((_, i) => sum([...pS].map(([k, v]) => (keep(k) ? v[i] : 0))))
            : C.series(X, x.ix, bk, i => (X.sp[i] >= 0 && keep(X.sp[i]) && X.role[i] === role ? f * amt(i) : 0)),
        l = top5.map(q => ({ n: spn(q.s), c: sc(q.s), v: of(k => k === q.s) }));
      if (R1.length > 5) l.push({ n: 'Others', c: 'var(--fld)', v: of(k => !st.has(k)) });
      return l;
    },
    trend = fig('Spending over time', '', cols(lab(), stack(1, -1), { xt: full(), h: 240, onPick: i => pick({}, i), label: 'Spending by sport' }), {
      tools: [bySeg()],
    });
  const more = () => [
    fig(
      'Sport by sport',
      '',
      table(
        'spx',
        [
          { k: 'n', n: 'Sport', l: 1, f: r => dot(r.s), v: r => spn(r.s) },
          { k: 'pc', n: 'Share of spending', f: r => pc(x.T.spend ? (r.spend / x.T.spend) * 100 : null), v: r => r.spend },
          {
            k: 'b',
            n: 'Got back',
            f: r => pc(r.spend && X.led ? ((r.earn + r.sales) / r.spend) * 100 : null),
            v: r => (r.spend ? (r.earn + r.sales) / r.spend : null),
          },
          { k: 'pk', n: 'Packs', f: r => N(r.packs), v: r => r.packs, hide: 1 },
          { k: 'pr', n: 'Rating a pack', f: r => d1(r.rpp), v: r => r.rpp, hide: 1 },
          { k: 'cr', n: 'Rax per rating point', f: r => d1(r.cpr), v: r => r.cpr, hide: 1 },
          { k: 'ps', n: 'Passes held', f: r => N(r.passes), v: r => r.passes, hide: 1 },
          { k: 'v', n: 'Worth now, est.', f: r => worth(r.val, r.passes), v: r => r.val, m: 1 },
        ],
        R1,
        { sort: 'v', go: openSport },
      ),
    ),
    fig(
      'Rax per rating point',
      'What rating has cost you in packs. Lower is better.',
      bars(
        R1.filter(r => r.cpr)
          .sort((a, b) => a.cpr - b.cpr)
          .map(r => ({ n: spn(r.s), v: r.cpr, c: sc(r.s) })),
        { fmt: d1, vn: 'Rax per rating point' },
      ),
    ),
  ];
  const charts = () => {
    const share = stack(1, -1),
      s = bk.map((_, i) => sum(share.map(r => r.v[i])));
    return [
      row(
        fig(
          'Where the spending went',
          '',
          donut(
            [
              ...bySpend.map(r => ({ n: spn(r.s), v: r.spend, c: sc(r.s), go: () => openSport(r) })),
              ...(un.spend > 0 ? [{ n: spn(-1), v: un.spend, c: sc(-1) }] : []),
            ],
            { unit: 'spent' },
          ),
        ),
        /* On a phone the list at the top already says this. */
        !A.PH.matches &&
          fig(
            'Profit side by side',
            '',
            bars(
              R1.filter(r => isFinite(r.net))
                .sort((a, b) => b.net - a.net)
                .map(r => ({ n: spn(r.s), v: r.net, c: 'var(--up)', go: () => openSport(r) })),
              { fmt: sg },
            ),
          ),
      ),
      fig(
        'Share of spending over time',
        '',
        cols(
          lab(),
          share.map(r => ({ ...r, v: r.v.map((v, i) => (s[i] ? (v / s[i]) * 100 : 0)) })),
          { xt: full(), h: 220, fmt: v => pc(v, 0), axis: v => v + '%', max: 100 },
        ),
      ),
      fig('Pass earnings over time', cov.ok ? '' : cov.say + ', so this is only that part.', cols(lab(), stack(3, 1), { xt: full(), h: 240 })),
      cov.ok
        ? fig(
            'Got back over time',
            'Earnings and sales as a share of spending, added up',
            line(
              lab(),
              bySpend.slice(0, 4).map(r => {
                const sp = C.cum(C.series(X, x.ix, bk, i => (X.sp[i] === r.s && X.role[i] === 1 ? -amt(i) : 0))),
                  e1 = pS.get(r.s),
                  back = C.cum(C.series(X, x.ix, bk, i => (X.sp[i] === r.s && X.role[i] === 2 ? amt(i) : 0)).map((v, i) => v + (e1 ? e1[i] : 0)));
                return { n: spn(r.s), c: sc(r.s), v: sp.map((v, i) => (v ? (back[i] / v) * 100 : null)) };
              }),
              { xt: full(), h: 260, fmt: v => pc(v), axis: v => v + '%' },
            ),
          )
        : null,
    ];
  };
  const seasons = () => {
    const pk = new Map(C.gather(x.ix, i => X.sp[i] + ':' + X.se[i]).map(g => [g.k, haul(g.l)]));
    const rows = C.gather(M, o => o.p.sp + ':' + o.p.se)
      .map(g => {
        const s = C.sumPass(g.l),
          p = g.l[0].p;
        return { ...s, l: g.l, val: held(p.sp, p.se), sp: p.sp, se: p.se, nm: A.seasonOf(p.sp, p.se), live: p.live, pk: pk.get(p.sp + ':' + p.se) };
      })
      .filter(r => r.inv || r.earn || r.sale);
    return [
      h('<p class="mu">Added up from each pass, so these can differ from the sport totals above. Tap a season for its packs, pulls and players.</p>'),
      table(
        'ss2',
        [
          {
            k: 'n',
            n: 'Season',
            l: 1,
            f: r => `<span class="pn"><i class="sw big" style="--c:${sc(r.sp)}"></i><b>${esc(r.nm)}</b>${r.live ? tag('Running', 'on') : ''}</span>`,
            v: r => r.nm,
          },
          { k: 'p', n: 'Passes', f: r => N(r.n), v: r => r.n, hide: 1 },
          { k: 'pk', n: 'Packs', f: r => N(r.pk ? r.pk.packs : 0), v: r => (r.pk ? r.pk.packs : 0) },
          { k: 'ic', n: 'Iconics', f: r => N(r.pk ? r.pk.ic : 0), v: r => (r.pk ? r.pk.ic : 0) },
          { k: 'i', n: 'Invested', f: r => N(r.inv), v: r => r.inv },
          { k: 'e', n: 'Earned', f: r => N(r.earn), v: r => r.earn, hide: 1 },
          { k: 's', n: 'Sold for', f: r => N(r.sale), v: r => r.sale, hide: 1 },
          { k: 'd', n: 'Profit', f: r => money(r.profit), v: r => (isFinite(r.profit) ? r.profit : null), m: 1 },
          { k: 'x', n: 'Return', f: r => pc(r.roi), v: r => r.roi, hide: 1 },
          { k: 'v', n: 'Worth now, est.', f: r => worth(r.val, r.l.filter(o => o.p.own && o.p.rating > 0).length), v: r => r.val, hide: 1 },
        ],
        rows,
        {
          sort: 'i',
          go: r => go(`sports/${r.sp}/${r.se}`),
        },
      ),
    ];
  };
  return [
    h1('Sports'),
    verdict(R1),
    key,
    list,
    trend,
    box(
      'folds',
      fold('sp_se', 'By season', seasons, { note: 'Packs, Iconics and profit for each season' }),
      fold('sp_more', 'Worth and cost', more, { note: 'What each sport is worth now, and what rating cost' }),
      fold('sp_ch', 'More charts', charts, { note: 'Shares of spending, and earnings over time' }),
    ),
  ];
}
page('sports', (id, se) => (id ? sport(+id, +se || 0) : sports()), { need: 'FC' });
function sportRow(s, x, M, se) {
  const X = D(),
    ix = x.ix.filter(i => X.sp[i] === s && (!se || X.se[i] === se)),
    t = C.totals(X, ix),
    l = M.filter(o => o.p.sp === s && (!se || o.p.se === se)),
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
    val: held(s, se),
    packs: t.packs,
    rpp: n ? r / n : null,
    cpr: r > 0 ? c / r : null,
    rp: r,
    passes: owned(s, se),
  };
}
/* One sport, or one season of it. */
function sport(s, se = 0) {
  const x = ctx(),
    X = D(),
    r = sportRow(s, x, [...x.pass().values()], se),
    nm = se ? A.seasonOf(s, se) : spn(s),
    F1 = { sp: [s], ...(se ? { se } : {}) }, // the same records, as filters
    hl = haul(r.ix),
    inv = r.l.filter(o => o.inv > 0),
    pg = r.ix.filter(i => X.pr[i] != null),
    bp = r.ix.filter(i => (X.ty[i] === T('pack') || X.ty[i] === T('pack_free')) && X.nc[i]),
    top1 = (l, f) => C.top(l, f, 1)[0],
    P1 = (o, v) => (o ? [`${esc(o.p.name)}`, { c: 'w', s: `${v}, ${esc(o.p.sn2)}`, go: () => goPass(o.p) }] : ['–', {}]),
    he = top1(r.l, o => o.earn || null),
    M = r.l.filter(o => o.inv > 0 || o.earn > 0 || o.sale > 0),
    mp = top1(M, o => o.profit),
    lp = top1(M, o => -o.profit),
    me = top1(inv, o => o.inv),
    bf = top1(pg, i => X.pr[i]),
    bk = top1(bp, i => X.r[i]),
    ups = r.l.flatMap(o => (o.p.up || []).filter(u => u[4] != null).map(u => u[4] - X.dayOf(u[1]))),
    any = r.spend || r.earn || r.sales,
    per = x.all ? '' : ' in these dates',
    came = r.earn + r.sales,
    say = !any
      ? `Nothing happened in ${nm}${per || ' yet'}.`
      : !isFinite(r.net)
        ? 'Profit needs your full rax history.'
        : `${hl.packs ? `You opened <b>${N(hl.packs)} ${hl.packs === 1 ? 'pack' : 'packs'}</b> of ${nm}${per} and pulled <b>${hl.ic ? N(hl.ic) : 'no'} ${hl.ic === 1 ? 'Iconic' : 'Iconics'}</b>${hl.ic ? `, about ${one(hl.ic, hl.read)}` : ''}. ` : ''}${nm} is <b class="${tone(r.net)}">${N(Math.abs(r.net))} rax ${r.net >= 0 ? 'ahead' : 'behind'}</b>${per}: you spent ${N(r.spend)} and got ${N(came)} back.${r.val ? ` The passes you still hold are worth about <b>${N(r.val)}</b>.` : ''}`,
    back = h(se ? `<a class="bk" href="#sports/${s}">All ${spn(s)}</a>` : '<a class="bk" href="#sports">All sports</a>'),
    head = h1(`<i class="sw big" style="--c:${sc(s)}"></i> ${esc(nm)}`);
  if (!any && !r.val) return [back, head, lead(say)];
  const passes = (title, l, id) =>
      l.length
        ? fig(
            title,
            '',
            table(
              id,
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
          )
        : null,
    best = C.top(M, o => o.profit, 3).filter(o => o.profit > 0),
    worst = C.top(M, o => -o.profit, 3).filter(o => o.profit < 0),
    pS = passSport(nb()),
    cov = se ? { ok: 0, say: 'Much of what passes earned has no date' } : dated(pS, [r]),
    cash = role => C.series(X, r.ix, nb(), i => (X.role[i] === role ? (role === 1 ? -amt(i) : amt(i)) : 0)),
    e1 = pS.get(s),
    chart = fig(
      cov.ok ? 'Spending against what came back' : 'Spending against sales',
      cov.ok ? '' : cov.say + ', so earnings are left off.',
      line(
        lab(),
        [
          { n: 'Spent', c: c1, v: C.cum(cash(1)) },
          { n: cov.ok ? 'Got back' : 'Sales', c: c2, v: C.cum(cov.ok && e1 ? cash(2).map((v, i) => v + e1[i]) : cash(2)), area: 1 },
        ],
        { xt: full(), h: 240, onPick: i => pick(F1, i) },
      ),
      { tools: [bySeg()] },
    );
  const iconics = () =>
    A.sheet(
      `${N(hl.ic)} ${hl.ic === 1 ? 'Iconic' : 'Iconics'}, ${esc(nm)}`,
      pullTable(
        'spi',
        hl.cards.filter(o => A.CD.c.r[o.k] === 7),
        { top: 1e4, n: 25, pn: 25 },
      ),
    );
  /* Which players the packs were for. */
  const byPack = () => {
    const l = C.gather(
      r.ix.filter(i => X.p[i] >= 0 && (X.ty[i] === T('pack') || X.ty[i] === T('pack_free'))),
      i => X.p[i],
    ).map(g => ({ p: g.k, ...haul(g.l), l: g.l }));
    return table(
      'spk',
      [
        { k: 'n', n: 'Player', l: 1, f: o => `<span class="pn">${A.pface(o.p, 28)}<b>${esc(pname(o.p))}</b></span>`, v: o => pname(o.p) },
        { k: 'c', n: 'Spent', f: o => N(o.cost), v: o => o.cost },
        { k: 'i', n: 'Iconics', f: o => N(o.ic), v: o => o.ic },
        { k: 'r', n: 'Cards', f: o => N(o.n), v: o => o.n, hide: 1 },
        { k: 'k', n: 'Packs', f: o => N(o.packs), v: o => o.packs, m: 1 },
      ],
      l,
      { sort: 'k', nil: 'None of these packs were for one player.', go: o => records({ ...F1, pl: o.p, ty: [T('pack'), T('pack_free')] }) },
    );
  };
  const all = () => [
    row(
      box(
        'col',
        h('<h2 class="h3">Money</h2>'),
        facts([
          ['Profit', sg(r.net), { c: tone(r.net), ex: 'net' }],
          /* With a filter on, "all spending" would only be this sport's own. */
          !C.narrow(S) && ['Share of all spending', pc(x.T.spend ? (r.spend / x.T.spend) * 100 : null, 1), {}],
          ['Got back', r.spend && X.led ? pc((came / r.spend) * 100, 1) : '–', { ex: 'back' }],
          ['Sold for', N(r.sales), { ex: 'sales' }],
          ['Worth now', worth(r.val, r.passes), { k: 'e', ex: 'value' }],
          ['Passes held', N(r.passes), {}],
        ]),
      ),
      box(
        'col',
        h('<h2 class="h3">Packs and trading</h2>'),
        facts([
          [
            'Packs opened',
            N(r.packs),
            { s: r.t.freePacks ? N(r.t.freePacks) + ' free' : '', go: () => records({ ...F1, ty: [T('pack'), T('pack_free')] }) },
          ],
          ['Rating from paid packs', N(r.rp), {}],
          ['Rating a pack', d1(r.rpp), {}],
          ['Rax per rating point', d1(r.cpr), {}],
          ['Bought from others', N(r.t.buyN), {}],
          ['Sold to others', N(r.t.sellN), {}],
          ['Swaps', N(C.groupsIn(X, r.ix, 'swap').filter(g => g.conf >= 2).length), {}],
          ['160s', N(C.groupsIn(X, r.ix, '160').length), {}],
        ]),
      ),
      box(
        'col',
        h('<h2 class="h3">Highlights</h2>'),
        facts([
          ['Top earner', ...P1(he, he && N(he.earn))],
          ['Most profitable', ...P1(mp, mp && sg(mp.profit))],
          ['Least profitable', ...P1(lp, lp && sg(lp.profit))],
          ['Most invested in', ...P1(me, me && N(me.inv))],
          [
            'Best flip',
            bf != null ? esc(pname(X.p[bf])) : '–',
            { c: 'w', s: bf != null ? sg(X.pr[bf]) : '', go: bf != null ? () => txSheet(bf) : null },
          ],
          [
            'Best pack',
            bk != null ? d1(X.r[bk]) + ' rating' : '–',
            { s: bk != null ? dt(X.day[bk]) : '', go: bk != null ? () => packSheet(bk) : null },
          ],
          ['Typical payback of an upgrade', ups.length ? N(C.med(ups)) + ' days' : '–', { ex: 'est' }],
        ]),
      ),
    ),
  ];
  const recs = () => {
    const b = h('<button type="button" class="bt">Open in Transactions</button>');
    b.onclick = () => records(F1);
    return [A.PH.matches ? null : b, txFew(r.ix.slice().reverse(), 460, () => records(F1))];
  };
  return [
    back,
    head,
    lead(say),
    tiles([
      hl.packs && [
        'Packs opened',
        N(hl.packs),
        { s: hl.free ? N(hl.free) + ' free' : '', go: () => records({ ...F1, ty: [T('pack'), T('pack_free')] }) },
      ],
      hl.packs && ['Iconics pulled', N(hl.ic), { s: one(hl.ic, hl.read) || 'none yet', go: hl.ic ? () => iconics() : null }],
      ['Spent', N(r.spend), { ex: 'spend' }],
      ['Earned', N(r.earn), { ex: 'earn' }],
    ]),
    se || !hl.packs
      ? null
      : fig('Seasons', 'Packs opened and Iconics pulled. Tap one to open it.', box('', ...seasonList(r.ix, 'sps', { sort: null, pn: 6 }))),
    hl.n
      ? row(
          fig('What you pulled', `${N(hl.n)} cards from ${N(hl.read)} packs. Tap a rarity to see them.`, rarityBars(hl)),
          fig('Biggest pulls', 'Rarest first, then highest rating', pullTable('spc', hl.cards, { top: 30 })),
        )
      : null,
    hl.read < hl.packs
      ? h(`<p class="gap">${N(hl.packs - hl.read)} of these packs have no card list from Real, so their cards aren't counted.</p>`)
      : null,
    best.length || worst.length ? row(passes('Best passes', best, 'spb'), passes('Costliest passes', worst, 'spw')) : null,
    chart,
    box(
      'folds',
      fold('spo_all', 'All the numbers', all, { note: 'Money, packs, trading and highlights' }),
      hl.packs ? fold('spo_k', 'Packs by player', byPack, { note: 'Who the packs were for, and the Iconics in them' }) : null,
      fold('spo_p', `All ${N(r.l.length)} passes`, () => table('spp', pcols(), r.l, { sort: 'i', go: o => goPass(o.p) }), {
        note: 'Invested, earned and profit for each',
      }),
      fold('spo_r', `All ${N(r.t.n)} records`, recs, { note: `Every rax movement in ${esc(nm)}` }),
    ),
  ];
}

export { sport, sportRow };
