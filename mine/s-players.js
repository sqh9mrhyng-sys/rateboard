/* My Analytics: players. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h, fig, line, cols, donut, scatter } from './charts.js';
import { c1, c2, c3, c4, T, D, F, money, h1, lab, full, earnSer, PASS, NF, notice } from './kit.js';
import { txList } from './s-tx.js';
const { S, ctx, set, facts, table, seg, row, box, sheet, go, goPass, page, sg, tone, pc, d1, dt, rar, passface, RC, xlab, xfull, LS } = A;
/* ---------- Players ---------- */
let cmpS = new Set();
const pcols = () => [
  { k: 'p', n: 'Pass', l: 1, f: o => PASS(o.p), v: o => o.p.name },
  {
    k: 'r',
    n: 'Rarity',
    l: 1,
    f: o => (o.p.own ? rar(o.p.rar) || '<span class="mu">General</span>' : '<span class="mu">Not held</span>'),
    v: o => o.p.rating || 0,
    hide: 1,
  },
  { k: 'rt', n: 'Rating', f: o => d1(o.p.rating), v: o => o.p.rating, hide: 1 },
  { k: 'i', n: 'Invested', f: o => N(o.inv), v: o => o.inv, t: 'What the pass cost you, after swaps moved costs' },
  { k: 'e', n: 'Earned', f: o => N(o.earn), v: o => o.earn },
  { k: 's', n: 'Sales', f: o => N(o.sale), v: o => o.sale, hide: 1 },
  { k: 'd', n: 'Profit', f: o => money(o.profit), v: o => o.profit },
  { k: 'x', n: 'ROI', f: o => `<span class="${tone(o.roi)}">${pc(o.roi)}</span>`, v: o => o.roi, hide: 1 },
  { k: 'v', n: 'Value est.', f: o => (o.val ? N(o.val) : '–'), v: o => o.val, hide: 1 },
];
page(
  'players',
  id => {
    if (id) return player(id);
    const x = ctx();
    let mode = LS.get('plm', 'pass'),
      q = '';
    const L = [...x.pass().values()].filter(o => o.inv || o.earn || o.sale || o.p.own),
      grp = () =>
        C.gather(L, o => (o.p.p >= 0 ? o.p.p : 'x' + o.p.i)).map(g => {
          const s = C.sumPass(g.l),
            a = g.l.sort((m, n) => n.p.se - m.p.se);
          return { ...s, p: { ...a[0].p, sn2: g.n > 1 ? `${g.n} seasons` : a[0].p.sn2 }, val: s.val, k: a[0].p };
        }),
      holder = h('<div></div>'),
      cb = h('<button type="button" class="bt" hidden></button>');
    const draw = () => {
        const l = (mode === 'pass' ? L : grp()).filter(o => !q || o.p.name.toLowerCase().includes(q)),
          c = pcols();
        if (mode === 'pass')
          c.push({
            k: 'c',
            n: 'Compare',
            f: o => `<input type="checkbox" data-k="${o.p.i}" aria-label="Compare ${esc(o.p.name)}"${cmpS.has(o.p.i) ? ' checked' : ''}>`,
            hide: 1,
          });
        holder.replaceChildren(table('pl', c, l, { sort: 'i', n: 40, go: o => goPass(o.k || o.p), nil: 'No passes match.' }));
      },
      up = () => {
        cb.hidden = cmpS.size < 2;
        cb.textContent = `Compare ${cmpS.size}`;
      };
    draw();
    up();
    holder.addEventListener('change', e => {
      const i = +e.target.dataset.k;
      e.target.checked ? cmpS.add(i) : cmpS.delete(i);
      if (cmpS.size > 4) {
        cmpS.delete([...cmpS][0]);
        draw();
      }
      up();
    });
    cb.onclick = compare;
    const se = h('<input type="search" class="inp" placeholder="Search players" aria-label="Search players">');
    se.oninput = () => {
      q = se.value.trim().toLowerCase();
      draw();
    };
    const s = C.sumPass(L),
      w = L.filter(o => o.inv > 0 && o.profit > 0).length,
      n = L.filter(o => o.inv > 0).length;
    return [
      h1(
        'Players',
        `${N(n)} passes with money in them. ${D().full ? `${N(w)} have paid for themselves${x.all ? '' : ' in this period'}.` : 'Profit appears once every cost is imported.'}`,
      ),
      notice(),
      row(
        box(
          'col',
          facts([
            ['Invested', N(s.inv), { ex: 'alloc' }],
            ['Earned', N(s.earn), { ex: x.all ? 'life' : 'est' }],
            ['Net from sales', N(s.sale), {}],
            ['Profit', sg(s.profit), { c: tone(s.profit) }],
            ['Paid off', n && D().full ? pc((w / n) * 100) : '–', { s: D().full ? `${N(w)} of ${N(n)}` : NF }],
          ]),
        ),
        box(
          'col2',
          fig(
            'Money in against money earned',
            'One dot a pass, on a scale that multiplies by ten. Above the line, it has earned back what it cost.',
            scatter(
              L.filter(o => o.inv > 0).map(o => ({
                n: `${o.p.name}, ${o.p.sn2} ${C.SPN[o.p.sport]}`,
                x: o.inv,
                y: Math.max(1, o.earn + Math.max(0, o.sale)),
                o,
              })),
              { yn: 'Earned and sold', go: p => goPass(p.o.p) },
            ),
          ),
        ),
      ),
      box(
        'tl',
        seg(
          [
            ['pass', 'Each season'],
            ['player', 'Whole career'],
          ],
          mode,
          v => {
            mode = v;
            LS.set('plm', v);
            draw();
          },
          'Group by',
        ),
        se,
        cb,
      ),
      holder,
    ];
  },
  { need: 'F' },
);
function compare() {
  const x = ctx(),
    l = [...cmpS].map(i => D().passes[i]),
    M = x.pass(),
    o = l.map(p => M.get(p.i) || { inv: 0, earn: 0, sale: 0, profit: 0, roi: null, rIn: 0, direct: 0, p }),
    cs = [c1, c2, c3, c4],
    R1 = (n, f) =>
      `<tr><th class="l">${n}</th>${o
        .map(f)
        .map(v => `<td>${v}</td>`)
        .join('')}</tr>`;
  sheet(
    'Compare',
    box(
      '',
      h(
        `<div class="tw"><table class="tb cmp"><thead><tr><th></th>${l.map((p, i) => `<th>${passface(p, 40)}<b>${esc(p.name)}</b><small><i class="sw" style="--c:${cs[i]}"></i>${esc(p.sn2)} ${C.SPN[p.sport]}</small></th>`).join('')}</tr></thead><tbody>${R1('Invested', q => N(q.inv))}${R1('Earned', q => N(q.earn))}${R1('Net from sales', q => N(q.sale))}${R1('Profit', q => money(q.profit))}${R1('ROI', q => pc(q.roi))}${R1('Rarity', q => rar(q.p.rar) || '–')}${R1('Rating', q => d1(q.p.rating))}${R1('Rax per rating', q => (q.rIn > 0 ? d1(q.inv / q.rIn) : '–'))}${R1('Value est.', q => (q.p.val ? N(q.p.val) : '–'))}</tbody></table></div>`,
      ),
      fig(
        'Earned, added up',
        '',
        line(
          lab(),
          l.map((p, i) => ({ n: p.name + (l.filter(z => z.name === p.name).length > 1 ? ' ' + p.sn2 : ''), c: cs[i], v: C.cum(earnSer(p)) })),
          { xt: full(), h: 240 },
        ),
        { nofull: 1 },
      ),
    ),
    { wide: 1 },
  );
}
function player(id) {
  const p0 = D().passes[D().pi.get(id)];
  if (!p0) return [h1('Player not found', '<a href="#players">Back to Players</a>')];
  const sibs =
    p0.p >= 0
      ? D()
          .passes.filter(q => q.p === p0.p)
          .sort((a, b) => b.se - a.se)
      : [p0];
  let sel = LS.get('pall', 0) && sibs.length > 1 ? 'all' : id;
  const root = h('<div class="stack"></div>');
  const draw = () => {
    const P = sel === 'all' ? sibs : [D().passes[D().pi.get(sel)]],
      X = D(),
      x = ctx(),
      ks = new Set(P.map(p => p.i)),
      pst = { ...S, sp: [], se: 0, pl: -1, tm: -1, ra: 0 },
      M = C.perPass(X, F(), pst, x.R.a, x.R.b, x.all),
      L = P.map(p => M.get(p.i)).filter(Boolean),
      s = C.sumPass(L),
      g = k => L.reduce((a, o) => a + (o[k] || 0), 0),
      p = P[0],
      one = P.length === 1,
      rel = [],
      fl = F().fl,
      seen = new Set();
    for (let q = 0; q < fl.k.length; q++)
      if (ks.has(fl.k[q]) && !seen.has(fl.i[q])) {
        seen.add(fl.i[q]);
        const d = X.day[fl.i[q]];
        if (d >= x.R.a && d <= x.R.b) rel.push(fl.i[q]);
      }
    const team = p.team;
    for (let i = 0; i < X.n; i++)
      if (
        !seen.has(i) &&
        P.some(q => q.sp === X.sp[i] && q.se === X.se[i] && (team ? X.t[i] === q.t && X.p[i] < 0 : X.p[i] === q.p)) &&
        X.day[i] >= x.R.a &&
        X.day[i] <= x.R.b
      )
        rel.push(i);
    rel.sort((a, b) => a - b);
    const e = P.map(q => C.passEarn(F(), q.k, x.R.a, x.R.b)).filter(Boolean),
      tot = e.reduce(
        (a, q) => ({
          s: a.s + q.s,
          v: a.v + q.v,
          po: a.po + q.po,
          n: a.n + q.n,
          best: q.best > a.best ? q.best : a.best,
          bd: q.best > a.best ? q.bd : a.bd,
        }),
        { s: 0, v: 0, po: 0, n: 0, best: 0, bd: 0 },
      ),
      made = Math.min(...P.map(q => q.made || q.first || Infinity)),
      heldD = isFinite(made) ? Math.max(1, X.today - X.dayOf(made)) : null,
      life = P.reduce((a, q) => a + (q.earned || 0), 0),
      sw = new Set(rel.filter(i => X.g[i] >= 0 && X.groups[X.g[i]].kind === 'swap').map(i => X.g[i])).size,
      s16 = new Set(rel.filter(i => X.g[i] >= 0 && X.groups[X.g[i]].kind === '160').map(i => X.g[i])).size,
      packs = rel.filter(i => X.ty[i] === T('pack') && (team ? 1 : X.p[i] >= 0)),
      aucs = rel.filter(i => X.ty[i] === T('buy_auction')),
      days = P.flatMap(q => F().d[q.k] || []).sort((a, b) => a[0] - b[0]),
      rec30 = days.filter(d => d[0] > X.today - 30).reduce((a, d) => a + d[1], 0) / 30,
      left = D().full ? s.inv - s.earn - s.sale : NaN,
      dl = left > 0 && rec30 > 0 ? left / rec30 : null,
      maxR = Math.max(0, ...P.flatMap(q => (q.cv || []).map(c => c[1])), ...P.map(q => q.rating || 0));
    // Timeline: what's gone in, what's come out, and when his rating stepped up.
    const a0 = Math.max(x.R.a, Math.min(rel.length ? X.day[rel[0]] : x.R.a, days.length ? days[0][0] : x.R.b)),
      by = S.by || (x.R.b - a0 > 200 ? 'week' : 'day'),
      bk = C.buckets(a0, x.R.b, by),
      iv = new Float64Array(bk.length),
      bak = new Float64Array(bk.length),
      rt = new Float64Array(bk.length),
      at = d => {
        let lo = 0,
          hi = bk.length - 1;
        while (lo < hi) {
          const m = (lo + hi) >> 1;
          bk[m][1] < d ? (lo = m + 1) : (hi = m);
        }
        return lo;
      };
    for (let q = 0; q < fl.k.length; q++)
      if (ks.has(fl.k[q])) {
        const d = X.day[fl.i[q]];
        if (d > x.R.b) continue;
        const b = d < a0 ? 0 : at(d),
          f = F().fk[fl.f[q]],
          v = fl.v[q];
        if (fl.r[q]) rt[b] += fl.r[q];
        if (d < a0) continue;
        if (f === 'swapOut') iv[b] -= v;
        else if (f === 'sale') bak[b] += v;
        else if (f !== 'direct' && f !== 'real') iv[b] += v;
      }
    for (const d of days) if (d[0] >= a0 && d[0] <= x.R.b) bak[at(d[0])] += d[1];
    const ci = C.cum(iv),
      cb = C.cum(bak),
      be = ci.findIndex(
        (v, i) =>
          v > 0 &&
          cb[i] >= v &&
          Array.from(cb)
            .slice(i)
            .every((w, j) => w >= ci[i + j]),
      ),
      marks = P.flatMap(q =>
        (q.up || [])
          .map(u => {
            const l = F().lv[q.sport][u[0]],
              d = X.dayOf(u[1]);
            return d >= a0 && d <= x.R.b ? { i: at(d), t: `Reached ${l[0]}`, c: RC[l[3]] } : null;
          })
          .filter(Boolean),
      ),
      xl = bk.map(b => xlab(b, by)),
      xf = bk.map(b => xfull(b, by)),
      pk = i => {
        set({ pre: 'custom', a: C.iso(bk[i][0]), b: C.iso(bk[i][1]), pl: p.p, tm: team ? p.t : -1, se: one ? p.se : 0, sp: [p.sp] }, 1);
        A.bar();
        go('transactions');
      };
    const src = [
        ['Packs of his own', packs.reduce((a, i) => a - X.a[i], 0)],
        ['Auctions', aucs.reduce((a, i) => a - X.a[i], 0)],
        ['Offers outside swaps', rel.filter(i => X.ty[i] === T('buy_offer') && X.g[i] < 0).reduce((a, i) => a - X.a[i], 0)],
        ['The pass itself', g('pass')],
      ],
      rr = [
        ['Packs', g('rPack'), c1],
        ['Bought', g('rBuy'), c3],
        ['Swaps', g('rSwap'), c2],
        ['160s', g('r160'), c4],
      ].filter(r => r[1] > 0),
      verdict = !D().full
        ? ['wr', "What he cost you is still being imported, so there's no verdict yet."]
        : s.inv <= 0
          ? ['', 'Nothing invested in this period.']
          : s.profit >= 0
            ? ['up', `Worth it. You've made ${N(s.profit)} more than you put in${be >= 0 ? `, and broke even around ${xf[be]}` : ''}.`]
            : p.val && s.profit + P.reduce((a, q) => a + (q.val || 0), 0) >= 0
              ? [
                  'wr',
                  `Not paid off yet, but ahead if you count the ${N(P.reduce((a, q) => a + (q.val || 0), 0))} his cards could sell for (estimated).`,
                ]
              : [
                  'dn',
                  `Not worth it yet. ${N(-s.profit)} still to recover${dl ? `, around ${dt(X.today + Math.ceil(dl))} at his pace of the last 30 days` : p.live ? '' : ''}.`,
                ];
    root.replaceChildren(
      ...[
        h(
          `<section class="pf">${passface(p, 88)}<div><h1>${esc(p.name)}</h1><p>${[p.tn, sel === 'all' ? 'Every season' : p.sn2, C.SPN[p.sport]].filter(Boolean).map(esc).join(', ')}</p><p class="ver ${verdict[0]}">${verdict[1]}</p></div><dl><div><dt>Rarity</dt><dd>${one ? rar(p.rar) || 'General' : '–'}${one && p.mult ? `<small>${p.mult}x</small>` : ''}</dd></div><div><dt>Rating</dt><dd>${one ? d1(p.rating) : d1(P.reduce((a, q) => a + (q.rating || 0), 0))}${one && p.need ? `<small>${d1(p.need[1] - p.rating)} to ${p.need[0]}</small>` : ''}</dd></div><div><dt>Highest rating</dt><dd>${d1(maxR)}</dd></div><div><dt>Status</dt><dd>${P.some(q => q.own) ? 'You hold it' : 'Not held'}${one && p.sn ? `<small>#${N(p.sn)}</small>` : ''}</dd></div></dl></section>`,
        ),
        sibs.length > 1
          ? seg(
              [...sibs.map(q => [q.k, q.sn2 + ' ' + C.SPN[q.sport]]), ['all', 'All seasons']],
              sel,
              v => {
                sel = v;
                LS.set('pall', v === 'all' ? 1 : 0);
                draw();
              },
              'Season',
            )
          : null,
        fig(
          'Since you started',
          'Tap a point for those records. Dots along the top are rarity steps.',
          line(
            xl,
            [
              { n: 'Put in', c: c1, v: ci },
              { n: 'Got back', c: c2, v: cb, area: 1 },
            ],
            { xt: xf, h: 300, marks, onPick: pk },
          ),
        ),
        row(
          box(
            'col',
            h('<h2 class="h3">Profitability</h2>'),
            facts([
              ['Invested', N(s.inv), { ex: 'alloc' }],
              ['Earned', N(s.earn), { ex: x.all ? 'life' : 'est' }],
              ['Net from sales', N(s.sale), {}],
              ['Profit', sg(s.profit), { c: tone(s.profit) }],
              ['Realized on sales', sg(s.real), { c: tone(s.real), ex: 'realized' }],
              [
                'Value now',
                p.val || !one ? N(P.reduce((a, q) => a + (q.val || 0), 0)) : '–',
                {
                  k: 'e',
                  ex: 'value',
                  s:
                    one && p.rn
                      ? `${d1(p.rate)} rax per rating, ${p.rs === 'p' ? 'his' : p.rs === 's' ? "season's" : 'your own'} last ${N(p.rn)} sales`
                      : '',
                },
              ],
              ['ROI', pc(s.roi, 1), { c: tone(s.roi) }],
              ['Recovered', s.inv > 0 && D().full ? pc(((s.earn + s.sale) / s.inv) * 100, 1) : '–', { ex: 'back' }],
              [
                !(left <= 0) ? 'Break-even around' : 'Broke even',
                !(left <= 0) ? (dl ? dt(X.today + Math.ceil(dl)) : '–') : be >= 0 ? xf[be] : 'Yes',
                { k: left > 0 ? 'p' : '', s: left > 0 ? `${N(left)} rax to go` : '' },
              ],
              ['Profit a day held', heldD ? sg(s.profit / heldD) : '–', {}],
              ['Profit per 1,000 invested', s.inv > 0 ? sg((s.profit / s.inv) * 1000) : '–', {}],
            ]),
          ),
          box(
            'col',
            h('<h2 class="h3">Investment</h2>'),
            facts([
              ...src.map(([n, v]) => [n, N(v), {}]),
              ['Paid for him directly', N(s.direct), { ex: 'direct' }],
              ['Moved in by swaps and 160s', N(g('swapIn') + g('in160')), { ex: 'alloc' }],
              ['Moved out by swaps', N(g('swapOut')), { ex: 'alloc' }],
              ['His packs opened', N(packs.length), {}],
              ['Swaps', N(sw), {}],
              ['160s', N(s16), {}],
              ['Rax per rating gained', s.rIn > 0 ? d1(g('inv') / s.rIn) : '–', {}],
            ]),
          ),
          box(
            'col',
            h('<h2 class="h3">Earnings</h2>'),
            facts([
              ['Lifetime, from Real', N(life), { ex: 'life' }],
              ['Regular season', N(tot.s - tot.po), { ex: 'est' }],
              ['Postseason', N(tot.po), { ex: 'est' }],
              ['Best game day', N(tot.best), { s: tot.bd ? dt(tot.bd) : '' }],
              ['Average a game', tot.n ? N(tot.s / tot.n) : '–', { s: `${N(tot.n)} game days` }],
              ['Average a day held', heldD ? d1(tot.s / Math.min(heldD, x.R.len)) : '–', {}],
              ['Days seen on Real', tot.s ? pc((tot.v / tot.s) * 100) : '–', { ex: 'est', s: 'the rest worked out' }],
              ['Next 30 days', p.live && rec30 ? N(rec30 * 30) : '–', { k: 'p' }],
              ['First bought', isFinite(made) ? dt(X.dayOf(made)) : '–', {}],
              ['Last activity', rel.length ? dt(X.day[rel[rel.length - 1]]) : '–', {}],
              ['Days held', N(heldD), {}],
            ]),
          ),
        ),
        row(
          fig(
            'Rating over time',
            'From the cards you got and gave up',
            line(xl, [{ n: 'Rating', c: c3, v: C.cum(rt).map(v => Math.max(0, v)), step: 1 }], { xt: xf, h: 220, marks, fmt: d1 }),
          ),
          fig(
            'Where his rating came from',
            '',
            rr.length
              ? donut(
                  rr.map(r => ({ n: r[0], v: r[1], c: r[2] })),
                  { unit: 'rating' },
                )
              : '<p class="nil">No cards of his on record yet.</p>',
          ),
        ),
        days.length
          ? fig(
              'Earnings',
              'Each bar is a period; filled from Real where it was seen',
              cols(
                xl,
                [
                  {
                    n: 'Earned',
                    c: c2,
                    v: (() => {
                      const v = new Float64Array(bk.length);
                      for (const d of days) if (d[0] >= a0 && d[0] <= x.R.b) v[at(d[0])] += d[1];
                      return v;
                    })(),
                  },
                ],
                { xt: xf, h: 200 },
              ),
            )
          : null,
        fig('Every record', `${N(rel.length)} records`, txList(rel.slice().reverse(), { h: 460 })),
      ].filter(Boolean),
    );
  };
  draw();
  return [h('<a class="bk" href="#players">Players</a>'), root];
}

export { player, pcols };
