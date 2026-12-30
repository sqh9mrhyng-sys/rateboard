/* My Analytics: swaps. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h, fig, cols, bars, week } from './charts.js';
import { c1, c3, T, D, money, h1, nb, lab, full, bySeg, amt, rateOf, notice, P1, H2, btn, label, nameOfTx } from './kit.js';
import { txList, txSheet } from './s-tx.js';
import { rebuilt } from './s-tx.js';
const {
  S,
  ctx,
  set,
  facts,
  table,
  seg,
  row,
  box,
  sheet,
  records,
  go,
  page,
  sg,
  tone,
  d1,
  dt,
  when,
  clock,
  span,
  pname,
  person,
  rar,
  pface,
  tag,
  sc,
  spn,
  api,
  toast,
  LS,
  $,
  $$,
} = A;
/* ---------- Swaps and 160s ---------- */
const sideL = (g, l) => {
    const X = D(),
      m = C.gather(l, i => P1(i));
    return m.length ? m.map(q => pname(q.k)).join(', ') : l.length ? `${l.length} card${l.length > 1 ? 's' : ''}` : 'nothing';
  },
  gTitle = g =>
    g.kind === '160'
      ? g.side === 'sold'
        ? `${sideL(g, g.gave)} for a 160`
        : `${sideL(g, g.got)} with a 160 back`
      : `${sideL(g, g.gave)} for ${sideL(g, g.got)}`;
function groupBox(g) {
  const X = D(),
    side = (t, l) =>
      `<div><h4>${t}</h4>${l.map(i => `<button type="button" class="rl" data-t="${i}">${pface(P1(i), 24)}<span>${esc(nameOfTx(i))}<small>${rar(X.ra[i])} ${X.r[i] != null ? d1(X.r[i]) : ''}, ${clock(X.at[i])}</small></span><b class="${tone(amt(i))}">${sg(amt(i))}</b></button>`).join('')}<p class="sm2"><span>${d1(l.reduce((a, i) => a + (X.r[i] || 0), 0))} rating</span><b>${sg(l.reduce((a, i) => a + amt(i), 0))}</b></p></div>`,
    s160 = g.kind === '160' && g.side === 'sold';
  return h(
    `<section class="gb"><h3>${g.kind === '160' ? '160' : 'Swap'} with ${esc(person(g.w))} ${tag(C.CONF[g.conf], 'cf' + g.conf)}</h3><div class="gbs">${side('You gave', g.gave)}${side('You got', g.got)}</div><table class="tb mini">${s160 ? `<tr><td class="l">Received for the pack's cards</td><td>${N(g.recv)}</td></tr><tr><td class="l">160 sent back</td><td>−${N(g.paid)}</td></tr><tr><td class="l">What those cards cost you</td><td>−${N(g.out)}</td></tr><tr class="tot"><td class="l">Result</td><td>${g.pr == null ? 'Cost not known' : money(g.pr)}</td></tr>` : `<tr><td class="l">Cost of the cards you gave</td><td>${N(g.out)}</td></tr><tr><td class="l">Rax you paid</td><td>+${N(g.paid)}</td></tr><tr><td class="l">Rax you were paid</td><td>−${N(g.recv)}</td></tr><tr class="tot"><td class="l">Cost carried to the cards you got</td><td>${N(g.cost)}</td></tr>`}</table><p class="mu">${g.st === g.at ? '' : `Finished in ${span(g.at - g.st)}. `}${g.site ? 'Rax Academy arranged this one. ' : ''}${{ 4: 'You set this yourself.', 3: 'Whole packs both ways, opened just before, close together.', 2: 'Fresh pack cards or a very close match, but not everything lines up.', 1: 'Only the person and the timing match.' }[g.conf] || ''}</p></section>`,
  );
}
function groupSheet(g) {
  const b = groupBox(g),
    no = btn(g.kind === '160' ? 'Not a 160' : 'Not a swap', () => say('no')),
    yes = btn('Confirm', () => say('yes'), 'pri'),
    say = v =>
      api('say', { k: g.k, v }).then(
        () => {
          d.close();
          g.said = v;
          toast(v === 'yes' ? 'Confirmed' : 'Taken apart. These count as separate trades now.');
          rebuilt();
        },
        e => toast(e.message, 1),
      ),
    d = sheet(esc(gTitle(g)), b, { foot: A.RO ? null : g.conf === 4 ? [no] : [no, yes] });
  b.addEventListener('click', e => {
    const t = e.target.closest('[data-t]');
    if (t) {
      d.close();
      txSheet(+t.dataset.t);
    }
  });
}
const gCols = k => [
  {
    k: 'n',
    n: k === '160' ? '160' : 'Swap',
    l: 1,
    f: g =>
      `<span class="pn">${pface(P1((g.side === 'sold' || !g.got.length ? g.gave : g.got)[0]), 28)}<span><b>${esc(gTitle(g))}</b><small>${esc(person(g.w))}<span class="ponly">, ${dt(D().dayOf(g.at), 0)}</span></small></span></span>`,
    v: g => gTitle(g),
  },
  { k: 'd', n: 'When', f: g => dt(D().dayOf(g.at)), v: g => g.at, hide: 1 },
  { k: 'o', n: 'Gave', f: g => d1(g.rOut), v: g => g.rOut, hide: 1, t: 'Rating you gave' },
  { k: 'i', n: 'Got', f: g => d1(g.rIn), v: g => g.rIn, hide: 1, t: 'Rating you got' },
  k === '160'
    ? { k: 'c', n: 'Net rax', f: g => sg(g.recv - g.paid), v: g => g.recv - g.paid }
    : {
        k: 'r',
        n: 'Rating +/−',
        f: g => `<span class="${tone(g.rIn - g.rOut)}">${g.rIn - g.rOut > 0 ? '+' : g.rIn < g.rOut ? '−' : ''}${d1(Math.abs(g.rIn - g.rOut))}</span>`,
        v: g => g.rIn - g.rOut,
      },
  { k: 't', n: 'Took', f: g => span(g.at - g.st), v: g => g.at - g.st, hide: 1 },
  { k: 'q', n: 'Match', f: g => tag(C.CONF[g.conf], 'cf' + g.conf), v: g => g.conf },
];
const gIn = k => C.groupsIn(D(), ctx().ix, k),
  streak = days => {
    const l = [...new Set(days)].sort((a, b) => a - b);
    let b = 0,
      c = 0,
      e = null,
      p = null;
    for (const d of l) {
      c = d === p + 1 ? c + 1 : 1;
      if (c > b) {
        b = c;
        e = d;
      }
      p = d;
    }
    return [b, e];
  };
const swapPacks = G => {
  const s = new Set();
  let c = 0;
  for (const g of G)
    for (const i of g.gave) {
      const pk = D().fr && A.CD ? A.CD.c.at.get(D().c[i]) : null;
      if (pk != null) {
        const q = A.CD.c.pk[pk];
        if (q >= 0 && !s.has(q)) {
          s.add(q);
          c -= amt(A.CD.packs.tx[q]);
        }
      }
    }
  return [s.size, c];
};
page(
  'swaps',
  id => {
    if (id) return partner(+id);
    const X = D(),
      x = ctx(),
      G = gIn('swap'),
      L = G.filter(g => g.conf >= 2),
      may = G.filter(g => g.conf === 1),
      t = L.map(g => g.at - g.st),
      rIn = L.reduce((a, g) => a + g.rIn, 0),
      rOut = L.reduce((a, g) => a + g.rOut, 0),
      op = X.open.filter(o => X.dayOf(o.at) >= x.R.a && X.dayOf(o.at) <= x.R.b),
      [np, cp] = swapPacks(L),
      bk = nb(),
      n = new Float64Array(bk.length);
    for (const g of L) {
      const d = X.dayOf(g.at);
      const q = bk.findIndex(b => d >= b[0] && d <= b[1]);
      if (q >= 0) n[q]++;
    }
    const hw = Array.from({ length: 7 }, () => Array(24).fill(0));
    for (const g of L) hw[C.wday(X.dayOf(g.at))][X.hourOf(g.at)]++;
    const fast = C.top(
        L.filter(g => g.at > g.st),
        g => -(g.at - g.st),
        1,
      )[0],
      slow = C.top(L, g => g.at - g.st, 1)[0],
      big = C.top(L, g => g.rIn + g.rOut, 1)[0],
      sd = streak(L.map(g => X.dayOf(g.at))),
      pv = L.filter(g => g.known),
      valOf = g => {
        let v = 0,
          ok = 1;
        for (const [l, m] of [
          [g.got, 1],
          [g.gave, -1],
        ])
          for (const i of l) {
            const r = rateOf(X.sp[i], X.se[i], P1(i));
            if (!r) ok = 0;
            else v += m * r * (X.r[i] || 0);
          }
        return ok ? v : null;
      },
      vals = L.map(g => [g, valOf(g)]).filter(v => v[1] != null),
      ex = vals.reduce((a, [g]) => a + g.got.reduce((s, i) => s + (rateOf(X.sp[i], X.se[i], P1(i)) || 0) * (X.r[i] || 0), 0), 0),
      bv = C.top(vals, v => v[1], 1)[0];
    void pv;
    let f = LS.get('swf', 'all');
    const holder = h('<div></div>'),
      dr = () => {
        const l =
          f === 'review'
            ? may
            : f === 'mine'
              ? G.filter(g => g.conf === 4)
              : f === 'sure'
                ? G.filter(g => g.conf >= 3)
                : f === 'likely'
                  ? G.filter(g => g.conf === 2)
                  : G;
        holder.replaceChildren(
          table('sw', gCols(), l, {
            sort: 'd',
            n: 20,
            go: groupSheet,
            nil: f === 'review' ? 'Nothing needs a look.' : 'No swaps for these filters.',
          }),
        );
      };
    dr();
    const by = side =>
        C.gather(
          L.flatMap(g => [...new Set(g[side].map(P1))].filter(p => p >= 0).map(p => ({ p, g }))),
          o => o.p,
        )
          .sort((a, b) => b.n - a.n)
          .slice(0, 10)
          .map(o => ({
            n: pname(o.k),
            v: o.n,
            pre: pface(o.k, 26),
            go: () => {
              set({ pl: o.k });
            },
          })),
      combo = C.gather(
        L.filter(g => g.got.length && g.gave.length),
        g => {
          const a = P1(g.gave[0]),
            b = P1(g.got[0]);
          return a >= 0 && b >= 0 ? a + '>' + b : null;
        },
      )
        .sort((a, b) => b.n - a.n)
        .slice(0, 8),
      prt = partners(L, gIn('160')),
      sp1 = C.gather(
        L.flatMap(g => [...new Set(g.got.map(i => X.sp[i]))].map(s => ({ s, g }))),
        o => o.s,
      ),
      ses = C.gather(
        L.flatMap(g => [...new Set(g.got.map(i => X.sp[i] + ':' + X.se[i]))].map(s => ({ s }))),
        o => o.s,
      )
        .sort((a, b) => b.n - a.n)
        .slice(0, 8),
      rp = C.gather(
        L.flatMap(g => g.got.map(i => ({ p: P1(i), r: X.r[i] || 0 }))),
        o => o.p,
        o => o.r,
      )
        .sort((a, b) => b.v - a.v)
        .slice(0, 10);
    return [
      h1('Swaps', `Your offers and theirs, matched within ${X.rules.window} minutes`, btn('How matching works', how)),
      notice(),
      row(
        box(
          'col',
          facts([
            ['Completed', N(L.length), {}],
            [
              'Need a look',
              N(may.length),
              {
                go: () => {
                  f = 'review';
                  LS.set('swf', f);
                  dr();
                  holder.scrollIntoView({ block: 'center' });
                },
              },
            ],
            ['Cards given with nothing back', N(op.filter(o => o.dir === 'out').length), { go: () => openSheet(op) }],
            ['Partners', N(new Set(L.map(g => g.w)).size), {}],
            ['Rating given', d1(rOut), {}],
            ['Rating received', d1(rIn), {}],
            ['Net rating', (rIn >= rOut ? '+' : '−') + d1(Math.abs(rIn - rOut)), { c: tone(rIn - rOut) }],
          ]),
        ),
        box(
          'col',
          facts([
            ['Rating a swap', L.length ? d1(rIn / L.length) : '–', {}],
            ['Average time', span(C.avg(t)), {}],
            ['Median time', span(C.med(t)), {}],
            ['Fastest', fast ? span(fast.at - fast.st) : '–', { go: fast ? () => groupSheet(fast) : null }],
            ['Slowest', slow ? span(slow.at - slow.st) : '–', { go: slow ? () => groupSheet(slow) : null }],
            ['Packs you opened for swaps', N(np), {}],
            ['Rax on those packs', N(cp), {}],
          ]),
        ),
        box(
          'col',
          facts([
            ['Value received', N(ex), { k: 'e', ex: 'value' }],
            ['Best value swap', bv ? sg(bv[1]) : '–', { k: 'e', s: bv ? esc(gTitle(bv[0])) : '', go: bv ? () => groupSheet(bv[0]) : null }],
            [
              'Biggest swap',
              big ? d1(big.rIn + big.rOut) + ' rating' : '–',
              { s: big ? esc(gTitle(big)) : '', go: big ? () => groupSheet(big) : null },
            ],
            [
              'Most in a day',
              (() => {
                const m = C.top(
                  C.gather(L, g => X.dayOf(g.at)),
                  o => o.n,
                  1,
                )[0];
                return m ? N(m.n) : '–';
              })(),
              {},
            ],
            ['Longest daily streak', sd[0] ? N(sd[0]) + ' days' : '–', { s: sd[1] ? 'to ' + dt(sd[1]) : '' }],
          ]),
        ),
      ),
      fig('Swaps over time', '', cols(lab(), [{ n: 'Swaps', c: c1, v: n }], { xt: full(), h: 200 }), { tools: [bySeg()] }),
      fig(
        'Every swap',
        '',
        box(
          '',
          box(
            'tl',
            seg(
              [
                ['all', 'All'],
                ['sure', 'Confirmed'],
                ['likely', 'Likely'],
                ['review', `Needs a look${may.length ? ' (' + may.length + ')' : ''}`],
                ['mine', 'Set by you'],
              ],
              f,
              v => {
                f = v;
                LS.set('swf', v);
                dr();
              },
              'Show',
            ),
          ),
          holder,
        ),
      ),
      row(
        fig('Most received', 'Swaps that brought you this player', bars(by('got'), { vn: 'Swaps' })),
        fig('Most given', '', bars(by('gave'), { vn: 'Swaps' })),
      ),
      fig('Partners', 'Tap someone for your history together', prtTable(prt)),
      row(
        fig(
          'Rating gained by player',
          '',
          bars(
            rp.map(o => ({ n: pname(o.k), v: o.v, pre: pface(o.k, 26), go: () => set({ pl: o.k }) })),
            { fmt: d1, vn: 'Rating' },
          ),
        ),
        fig(
          'Most repeated pairs',
          'Given for received',
          bars(
            combo.map(o => ({
              n: o.k
                .split('>')
                .map(p => pname(+p))
                .join(' for '),
              v: o.n,
            })),
            { vn: 'Swaps' },
          ),
        ),
      ),
      row(
        fig(
          'By sport',
          '',
          bars(
            sp1.sort((a, b) => b.n - a.n).map(o => ({ n: spn(o.k), v: o.n, c: sc(o.k), go: () => set({ sp: [o.k] }) })),
            { vn: 'Swaps' },
          ),
        ),
        fig(
          'By season',
          '',
          bars(
            ses.map(o => {
              const [s, y] = o.k.split(':').map(Number);
              return { n: `${C.seasonName(X.sports[s], y)} ${spn(s)}`, v: o.n, c: sc(s) };
            }),
            { vn: 'Swaps' },
          ),
        ),
      ),
      fig('When you swap', `${A.TZ.find(z => z[0] === S.tz)[1]} time`, week(hw, { unit: 'Swaps' })),
    ];
  },
  { need: 'FC' },
);
function openSheet(op) {
  const X = D(),
    l = [...op].sort((a, b) => b.at - a.at).slice(0, 200),
    d = sheet(
      'Without a match',
      h(
        `<div><p>Several cards from one pack went one way and nothing matching came back inside the window. They could be plain sales or buys, or a swap that never finished.</p>${l.map((o, k) => `<button type="button" class="rl" data-k="${k}">${pface(P1(o.t[0]), 26)}<span>${o.dir === 'out' ? 'Gave' : 'Got'} ${o.t.length} ${esc(pname(P1(o.t[0])))}<small>${esc(person(o.w))}, ${when(o.at)}</small></span><b>${sg(o.t.reduce((a, i) => a + amt(i), 0))}</b></button>`).join('')}</div>`,
      ),
    );
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-k]');
    if (b && !A.RO) {
      d.close();
      pair(l[b.dataset.k]);
    }
  });
  void X;
}
/* Pairing by hand: his trades with that person within two days of these. */
function pair(o) {
  const X = D(),
    near = [];
  for (let i = 0; i < X.n; i++)
    if (X.w[i] === o.w && X.g[i] < 0 && !o.t.includes(i) && Math.abs(X.at[i] - o.at) < 2 * C.DAY && /^(buy|sell)_offer$/.test(X.TY[X.ty[i]]))
      near.push(i);
  const body = h(
      `<div><p>${o.dir === 'out' ? 'You gave' : 'You got'} ${o.t.length} card${o.t.length > 1 ? 's' : ''} of ${esc(pname(P1(o.t[0])))} ${o.dir === 'out' ? 'to' : 'from'} ${esc(person(o.w))} on ${when(o.at)}.</p><h3>What came the other way?</h3>${near.length ? near.map(i => `<label class="rl ckl"><input type="checkbox" value="${i}">${pface(P1(i), 24)}<span>${esc(nameOfTx(i))}<small>${esc(label(i))}, ${when(X.at[i])}</small></span><b>${sg(amt(i))}</b></label>`).join('') : '<p class="nil">No other trades with them within two days.</p>'}</div>`,
    ),
    mk = k =>
      btn(
        k === 'swap' ? 'Match as a swap' : 'Match as a 160',
        async () => {
          const l = $$('input:checked', body).map(e => +e.value);
          if (!l.length) return toast('Tick what came back.', 1);
          const key = `${k}-${Math.floor(o.at / 1000).toString(36)}${o.t[0].toString(36)}x`.slice(0, 24);
          try {
            await api('fix', { tx: [...o.t, ...l].map(i => X.id[i]), grp: key });
            d.close();
            toast('Matched');
            rebuilt();
          } catch (e) {
            toast(e.message, 1);
          }
        },
        k === 'swap' ? 'pri' : '',
      ),
    d = sheet('Match by hand', body, { foot: near.length ? [mk('160'), mk('swap')] : null });
}
function how() {
  const W = D().windows,
    w0 = D().rules.window,
    b = h(
      `<div><p>A <b>leg</b> is one or more accepted offers in a row with one person, going the same way, for cards from one pack. When a leg going out and a leg coming back with the same person are within the window, they're a swap. The closest pairs are matched first, and no trade is ever used twice.</p><p>A <b>160</b> is a pack's cards going one way and a single offer of exactly 160 rax coming back the other. It never counts as a swap too.</p><ul class="cfl"><li>${tag('Confirmed', 'cf3')} Whole packs both ways, opened within a day of the trade and finished within 5 minutes, or arranged by Rax Academy.</li><li>${tag('Highly likely', 'cf2')} Whole or fresh packs, but slower.</li><li>${tag('Possible', 'cf1')} Only the person and the time match. Worth a look.</li></ul><h3>Your history at each window</h3><div class="tw"><table class="tb"><thead><tr><th class="l">Window</th><th>Swaps</th><th>160s</th><th>Confirmed</th><th>Likely</th><th>Possible</th></tr></thead><tbody>${W.map(w => `<tr${w.w === w0 ? ' class="on"' : ''}><td class="l">${w.w === 60 ? '1 hour' : w.w + ' min'}</td><td>${N(w.swaps)}</td><td>${N(w.s160)}</td><td>${N(w.sure)}</td><td>${N(w.likely)}</td><td>${N(w.maybe)}</td></tr>`).join('')}</tbody></table></div><p class="mu">When a longer window mostly adds "possible" matches, it's catching unrelated trades.</p><h3>Window</h3><div class="opts">${[1, 5, 10, 15, 30, 60].map(m => `<button type="button" data-m="${m}" aria-pressed="${m === w0}">${m === 60 ? '1 hour' : m + ' min'}</button>`).join('')}</div><label class="fl">Custom, in minutes<input type="number" min="1" max="1440" value="${w0}" inputmode="numeric"></label></div>`,
    ),
    use = async m => {
      toast('Matching everything again…');
      try {
        await api('rules', { window: m });
        await A.reload();
        d.close();
        toast(`Matched at ${m} minutes`);
      } catch (e) {
        toast(e.message, 1);
      }
    },
    d = sheet('How matching works', b, { wide: 1, foot: A.RO ? null : btn('Use this window', () => use(+$('input', b).value), 'pri') });
  b.onclick = e => {
    const m = e.target.closest('[data-m]');
    if (m) {
      $('input', b).value = m.dataset.m;
      $$('[data-m]', b).forEach(q => q.setAttribute('aria-pressed', q === m));
    }
  };
}
function partners(L, G6) {
  const m = new Map(),
    get = w => m.get(w) || m.set(w, { w, s: [], t: [] }).get(w);
  for (const g of L) get(g.w).s.push(g);
  for (const g of G6) get(g.w).t.push(g);
  return [...m.values()].map(o => ({
    ...o,
    n: o.s.length,
    n6: o.t.length,
    rIn: o.s.reduce((a, g) => a + g.rIn, 0),
    rOut: o.s.reduce((a, g) => a + g.rOut, 0),
    last: Math.max(...o.s.concat(o.t).map(g => g.at)),
    first: Math.min(...o.s.concat(o.t).map(g => g.at)),
    tm: C.avg(o.s.map(g => g.at - g.st)),
  }));
}
const prtTable = l =>
  table(
    'prt',
    [
      { k: 'n', n: 'Person', l: 1, f: o => `<b>${esc(person(o.w))}</b>`, v: o => person(o.w) },
      { k: 's', n: 'Swaps', f: o => N(o.n), v: o => o.n },
      { k: 't', n: '160s', f: o => N(o.n6), v: o => o.n6 },
      { k: 'i', n: 'Rating got', f: o => d1(o.rIn), v: o => o.rIn, hide: 1 },
      { k: 'o', n: 'Rating gave', f: o => d1(o.rOut), v: o => o.rOut, hide: 1 },
      { k: 'm', n: 'Average time', f: o => span(o.tm), v: o => o.tm, hide: 1 },
      { k: 'l', n: 'Last', f: o => dt(D().dayOf(o.last)), v: o => o.last },
    ],
    l,
    { sort: 's', n: 12, go: o => go('swaps/' + o.w) },
  );
function partner(w) {
  const X = D(),
    G = X.groups.filter(g => g.w === w),
    s = G.filter(g => g.kind === 'swap'),
    t = G.filter(g => g.kind === '160'),
    ix = [];
  for (let i = 0; i < X.n; i++) if (X.w[i] === w) ix.push(i);
  const T0 = C.totals(X, ix),
    P = C.gather(
      [...s, ...t].flatMap(g => [...new Set([...g.got, ...g.gave].map(P1))].filter(p => p >= 0)),
      p => p,
    )
      .sort((a, b) => b.n - a.n)
      .slice(0, 8),
    mo = C.buckets(ix.length ? X.day[ix[0]] : X.today, X.today, 'month'),
    v = new Float64Array(mo.length);
  for (const i of ix) {
    const q = mo.findIndex(b => X.day[i] >= b[0] && X.day[i] <= b[1]);
    if (q >= 0) v[q]++;
  }
  const at = G.map(g => g.at);
  return [
    h('<a class="bk" href="#swaps">Swaps</a>'),
    h1(
      esc(person(w)),
      `${N(ix.length)} trades together`,
      btn('All records', () => records({ w, pre: 'all' })),
    ),
    row(
      box(
        'col',
        facts([
          ['Swaps', N(s.length), {}],
          ['160s', N(t.length), {}],
          ['First', at.length ? dt(X.dayOf(Math.min(...at))) : '–', {}],
          ['Most recent', at.length ? dt(X.dayOf(Math.max(...at))) : '–', {}],
          ['Average time', span(C.avg(s.map(g => g.at - g.st))), {}],
        ]),
      ),
      box(
        'col',
        facts([
          ['Rating you got', d1(s.reduce((a, g) => a + g.rIn, 0)), {}],
          ['Rating you gave', d1(s.reduce((a, g) => a + g.rOut, 0)), {}],
          ['Rax paid to them', N(T0.spend), {}],
          ['Rax from them', N(T0.sales), {}],
          ['Outside swaps', N(ix.filter(i => X.g[i] < 0).length) + ' trades', {}],
        ]),
      ),
      box(
        'col',
        H2('Players you trade'),
        bars(
          P.map(o => ({ n: pname(o.k), v: o.n, pre: pface(o.k, 26) })),
          { vn: 'Times' },
        ),
      ),
    ),
    fig(
      'Trades by month',
      '',
      cols(
        mo.map(b => A.xlab(b, 'month')),
        [{ n: 'Trades', c: c1, v }],
        { h: 180, xt: mo.map(b => A.xfull(b, 'month')) },
      ),
    ),
    fig('Swaps and 160s', '', table('pt', gCols(), G, { sort: 'd', go: groupSheet })),
    fig('Every trade', '', txList(ix.reverse(), { h: 420 })),
  ];
}
page(
  '160s',
  () => {
    const X = D(),
      x = ctx(),
      G = gIn('160'),
      bo = G.filter(g => g.side === 'bought'),
      so = G.filter(g => g.side === 'sold'),
      sum = (l, f) => l.reduce((a, g) => a + (f(g) || 0), 0),
      rB = sum(bo, g => g.rIn),
      cB = sum(bo, g => g.paid - g.recv),
      net = sum(so, g => g.recv - g.paid),
      t = G.map(g => g.at - g.st),
      bk = nb(),
      a = new Float64Array(bk.length),
      b = new Float64Array(bk.length);
    for (const g of G) {
      const d = X.dayOf(g.at),
        q = bk.findIndex(z => d >= z[0] && d <= z[1]);
      if (q >= 0) (g.side === 'bought' ? a : b)[q]++;
    }
    const sw = gIn('swap').filter(g => g.conf >= 2),
      sr = sum(sw, g => g.rIn),
      sc0 = sum(sw, g => g.cost),
      pk = x.ix.filter(i => X.ty[i] === T('pack') && X.nc[i]),
      pr = sum(pk, i => X.r[i]),
      pc0 = sum(pk, i => -amt(i)),
      us = x.ix.filter(i => (X.ty[i] === T('buy_offer') || X.ty[i] === T('buy_auction')) && X.g[i] < 0 && X.r[i] > 0),
      ur = sum(us, i => X.r[i]),
      uc = sum(us, i => -amt(i)),
      eff = [
        ['160s', cB, rB, bo.length],
        ['Swaps', sc0, sr, sw.length],
        ['Your own packs', pc0, pr, pk.length],
        ['Auctions and offers', uc, ur, us.length],
      ]
        .filter(r => r[2] > 0)
        .map(r => ({ n: r[0], c: r[1], r: r[2], q: r[3], p: r[1] / r[2] })),
      e6 = eff.find(e => e.n === '160s'),
      ep = eff.find(e => e.n === 'Your own packs'),
      pl = side =>
        C.gather(
          G.flatMap(g => [...new Set((g.side === 'bought' ? g.got : g.gave).map(P1))].filter(p => p >= 0).map(p => ({ p, s: g.side }))).filter(
            o => o.s === side,
          ),
          o => o.p,
        )
          .sort((m, n) => n.n - m.n)
          .slice(0, 10)
          .map(o => ({ n: pname(o.k), v: o.n, pre: pface(o.k, 26), go: () => set({ pl: o.k }) })),
      prt = partners([], G);
    return [
      h1('160s', "A whole pack's cards one way, 160 rax back the other. Kept apart from swaps.", btn("How they're spotted", how)),
      notice(),
      row(
        box(
          'col',
          H2('Bought'),
          facts([
            ['160s bought', N(bo.length), {}],
            ['Paid for the cards', N(sum(bo, g => g.paid)), {}],
            ['160s you got back, after the cut', N(sum(bo, g => g.recv)), {}],
            ['What they really cost', N(cB), {}],
            ['Rating gained', d1(rB), {}],
            ['Rax per rating', rB ? d1(cB / rB) : '–', {}],
          ]),
        ),
        box(
          'col',
          H2('Sold'),
          facts([
            ['160s sold', N(so.length), {}],
            ['Received for the cards', N(sum(so, g => g.recv)), {}],
            ['160s you sent back', N(sum(so, g => g.paid)), {}],
            ['Kept', N(net), {}],
            ['Rax on those packs', N(sum(so, g => g.out)), { ex: 'alloc' }],
            ['Result', sg(sum(so, g => g.pr)), { c: tone(sum(so, g => g.pr)), s: 'against the cost of the packs' }],
          ]),
        ),
        box(
          'col',
          H2('Both'),
          facts([
            ['Completed', N(G.length), {}],
            ['Rax exchanged', N(sum(G, g => g.paid + g.recv)), {}],
            ['Partners', N(prt.length), {}],
            ['Average time', span(C.avg(t)), {}],
            [
              'Saved against your own packs',
              e6 && ep ? sg((ep.p - e6.p) * rB) : '–',
              { k: 'e', c: e6 && ep ? tone(ep.p - e6.p) : '', s: e6 && ep ? `${d1(ep.p)} rax a rating from packs` : '' },
            ],
            ['Need a look', N(G.filter(g => g.conf === 1).length), {}],
          ]),
        ),
      ),
      row(
        fig(
          '160s over time',
          '',
          cols(
            lab(),
            [
              { n: 'Bought', c: c1, v: a },
              { n: 'Sold', c: c3, v: b },
            ],
            { xt: full(), h: 220 },
          ),
          { tools: [bySeg()] },
        ),
        fig(
          'Against other ways',
          'What a rating point has cost you. Lower is better.',
          bars(
            eff.sort((m, n) => m.p - n.p).map(e => ({ n: e.n, s: `${N(e.q)} of them`, v: e.p, c: e.n === '160s' ? c1 : 'var(--fld)' })),
            { fmt: d1, vn: 'Rax per rating' },
          ),
        ),
      ),
      fig('Every 160', '', table('g6', gCols('160'), G, { sort: 'd', go: groupSheet, nil: 'No 160s for these filters.' })),
      row(fig('Most bought', '', bars(pl('bought'), { vn: '160s' })), fig('Most sold', '', bars(pl('sold'), { vn: '160s' }))),
      row(
        fig(
          'By sport',
          '',
          bars(
            C.gather(
              G.flatMap(g => [...new Set((g.side === 'bought' ? g.got : g.gave).map(i => X.sp[i]))].map(s => ({ s }))),
              o => o.s,
            )
              .sort((m, n) => n.n - m.n)
              .map(o => ({ n: spn(o.k), v: o.n, c: sc(o.k) })),
            { vn: '160s' },
          ),
        ),
        fig('Partners', '', prtTable(prt)),
      ),
    ];
  },
  { need: 'F' },
);

export { streak, groupBox, groupSheet, how, openSheet, partner, partners };
