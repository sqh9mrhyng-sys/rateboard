/* My Analytics: swaps. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h, fig, cols, bars, week } from './charts.js';
import { c1, c3, T, D, money, h1, nb, lab, full, bySeg, amt, rateOf, P1, H2, btn, label, nameOfTx } from './kit.js';
import { txFew, txSheet, rebuilt } from './s-tx.js';
const {
  S,
  ctx,
  set,
  facts,
  tiles,
  lead,
  fold,
  table,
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
  PH,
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
/* A play that went against the player (a strikeout, say) has a minus on its card, but it counts for its size, so signs are dropped. */
const rt = l => l.reduce((a, i) => a + Math.abs(D().r[i] || 0), 0),
  rIn = g => rt(g.got),
  rOut = g => rt(g.gave),
  sum = (l, f) => l.reduce((a, g) => a + (f(g) || 0), 0),
  names = l => [...new Set(l.map(nameOfTx))].join(', ') || 'nothing',
  /* Real rax and dates decide what a swap is; "possible" ones are shown but never counted. */
  sure = g => g.conf >= 2,
  less = v => (v ? '−' + N(v) : '0'),
  many = (n, w) => `${N(n)} ${w}${n === 1 ? '' : 's'}`,
  gap = v => (Math.abs(v) < 0.05 ? 'Even' : `<span class="${tone(v)}">${v > 0 ? '+' : '−'}${d1(Math.abs(v))}</span>`),
  moreLess = v => (Math.abs(v) < 0.05 ? 'the same as you gave' : `${d1(Math.abs(v))} ${v > 0 ? 'more' : 'less'} than you gave`),
  day = at => {
    const d = D().dayOf(at);
    return dt(d, d < D().today - 300);
  },
  /* The very same card went out and came back: true, but not a swap worth a record. */
  same = g => g.got.some(i => D().c[i] && g.gave.some(j => D().c[j] === D().c[i])),
  gTitle = g =>
    g.kind === '160'
      ? g.side === 'sold'
        ? `${names(g.gave)} sold, 160 sent back`
        : `${names(g.got)} bought, 160 back`
      : `${names(g.gave)} for ${names(g.got)}`;
function groupBox(g) {
  const X = D(),
    cost = v => (g.known ? N(v) : 'Not known'),
    side = (t, l) =>
      `<div><h4>${t}</h4>${l.map(i => `<button type="button" class="rl" data-t="${i}">${pface(P1(i), 24)}<span>${esc(nameOfTx(i))}<small>${rar(X.ra[i])} ${X.r[i] != null ? d1(Math.abs(X.r[i])) + ' rating' : ''}, ${clock(X.at[i])}</small></span><b class="${tone(amt(i))}">${sg(amt(i))}</b></button>`).join('')}<p class="sm2"><span>${d1(rt(l))} rating</span><b>${sg(l.reduce((a, i) => a + amt(i), 0))} rax</b></p></div>`,
    line = (a, b, c = '') => `<tr${c}><td class="l">${a}</td><td>${b}</td></tr>`,
    s160 = g.kind === '160' && g.side === 'sold';
  return h(
    `<section class="gb"><h3>${g.kind === '160' ? '160' : 'Swap'} with ${esc(person(g.w))} ${tag(C.CONF[g.conf], 'cf' + g.conf)}</h3><div class="gbs">${side('You gave', g.gave)}${side('You got', g.got)}</div><table class="tb mini">${
      s160
        ? line("You were paid for the pack's cards", N(g.recv)) +
          line('160 you sent back', '−' + N(g.paid)) +
          line('What those cards cost you', g.known ? '−' + N(g.out) : 'Not known') +
          line('Result', g.pr == null ? 'Not known' : money(g.pr), ' class="tot"')
        : line('What the cards you gave cost', cost(g.out)) +
          line('Rax you paid', '+' + N(g.paid)) +
          line('Rax you were paid', '−' + N(g.recv)) +
          line('What the cards you got cost you', cost(g.cost), ' class="tot"')
    }</table><p class="mu">${g.st === g.at ? '' : `Finished in ${span(g.at - g.st)}. `}${same(g) ? 'The very same card went out and came back. ' : ''}${g.site ? 'Rax Academy arranged this one. ' : ''}${
      {
        4: 'You set this yourself.',
        3: 'Whole packs on both sides, just opened, traded close together.',
        2: 'Fresh pack cards or very close together, but not everything lines up.',
        1: 'Only the person and the timing match, so it is not counted.',
      }[g.conf] || ''
    }</p></section>`,
  );
}
function groupSheet(g) {
  const b = groupBox(g),
    no = btn(g.kind === '160' ? 'Not a 160' : 'Not a swap', () => say('no')),
    yes = btn(g.kind === '160' ? "Yes, it's a 160" : "Yes, it's a swap", () => say('yes'), 'pri'),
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
    d = sheet(esc(gTitle(g)).replace(/&#39;/g, "'"), b, { foot: A.RO ? null : g.conf === 4 ? [no] : [no, yes] });
  b.addEventListener('click', e => {
    const t = e.target.closest('[data-t]');
    if (t) {
      d.close();
      txSheet(+t.dataset.t);
    }
  });
}
/* One swap or 160 in a list. A phone gets both sides, one above the other, each with its full name and rating. */
const cell = l => `<span class="pn">${pface(P1(l[0]), 28)}<b>${esc(names(l))}</b></span>`,
  main = g => (g.kind !== '160' || g.side === 'sold' ? g.gave : g.got),
  other = g => (main(g) === g.gave ? g.got : g.gave),
  word = g => (g.kind !== '160' ? 'Gave' : g.side === 'sold' ? 'Sold' : 'Bought'),
  duo = (g, mix) => {
    const ln = (w, l) => `<span class="sxl"><i>${w}</i>${pface(P1(l[0]), 28)}<b>${esc(names(l))}</b><em>${d1(rt(l))} rating</em></span>`;
    return `<span class="sx${mix || g.kind === '160' ? ' six' : ''}">${ln(word(g), main(g))}${ln(g.kind === '160' ? '160 for' : 'Got', other(g))}<span class="sxf"><small>${mix ? '' : esc(person(g.w)) + ', '}${day(g.at)}</small>${g.conf === 3 ? '' : tag(C.CONF[g.conf], 'cf' + g.conf)}<em>${g.kind === '160' ? `<span class="${tone(g.recv - g.paid)}">${sg(g.recv - g.paid)}</span> rax` : gap(rIn(g) - rOut(g))}</em></span></span>`;
  },
  gCols = k => {
    const six = k === '160',
      mix = k === 'mix';
    return [
      {
        k: 'n',
        n: six ? 'Cards' : 'You gave',
        l: 1,
        f: g =>
          PH.matches
            ? duo(g, mix)
            : six || (mix && g.kind === '160')
              ? `<span class="pn">${pface(P1(main(g)[0]), 28)}<span><b>${esc(names(main(g)))}</b><small>${word(g)}</small></span></span>`
              : cell(main(g)),
        v: g => names(main(g)),
      },
      { k: 'o', n: six ? 'The 160 was for' : 'You got', l: 1, f: g => cell(other(g)), v: g => names(other(g)), hide: 1 },
      ...(mix ? [] : [{ k: 'w', n: 'With', l: 1, f: g => esc(person(g.w)), v: g => person(g.w), hide: 1 }]),
      { k: 'd', n: 'When', f: g => dt(D().dayOf(g.at)), v: g => g.at, hide: 1 },
      ...(six
        ? [{ k: 'r', n: 'Rating', f: g => d1(rt(main(g))), v: g => rt(main(g)), hide: 1 }]
        : [
            { k: 'ro', n: 'Rating given', f: g => d1(rOut(g)), v: rOut, hide: 1 },
            { k: 'ri', n: 'Rating got', f: g => d1(rIn(g)), v: rIn, hide: 1 },
            { k: 'r', n: 'Difference', f: g => gap(rIn(g) - rOut(g)), v: g => rIn(g) - rOut(g), hide: 1 },
          ]),
      ...(six ? [{ k: 'c', n: 'Net rax', f: g => sg(g.recv - g.paid), v: g => g.recv - g.paid, hide: 1 }] : []),
      { k: 't', n: 'Took', f: g => span(g.at - g.st), v: g => g.at - g.st, hide: 1 },
      { k: 'q', n: 'Match', f: g => tag(C.CONF[g.conf], 'cf' + g.conf), v: g => g.conf, hide: 1 },
    ];
  },
  gTable = (id, k, l, o = {}) => table(id, gCols(k), l, { sort: 'd', n: 20, pn: 6, go: groupSheet, ...o });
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
const pBars = (l, n = 10) =>
  l
    .sort((a, b) => b.n - a.n)
    .slice(0, n)
    .map(o => ({ n: pname(o.k), v: o.n, pre: pface(o.k, 26), go: () => set({ pl: o.k }) }));
/* Players in these swaps or 160s: once each, however many of his cards moved. */
const perPl = (G, side) =>
  C.gather(
    G.flatMap(g => [...new Set(side(g).map(P1))].filter(p => p >= 0)),
    p => p,
  );
page(
  'swaps',
  id => {
    if (id) return partner(+id);
    const X = D(),
      x = ctx(),
      G = gIn('swap'),
      L = G.filter(sure),
      may = G.filter(g => !sure(g));
    if (!G.length) return [h1('Swaps', '', btn('How it works', how)), lead('No swaps for these dates and filters.')];
    const t = L.map(g => g.at - g.st),
      got = sum(L, rIn),
      gave = sum(L, rOut),
      dif = got - gave,
      ppl = new Set(L.map(g => g.w)).size,
      bk = nb(),
      n = new Float64Array(bk.length);
    for (const g of L) {
      const d = X.dayOf(g.at),
        q = bk.findIndex(b => d >= b[0] && d <= b[1]);
      if (q >= 0) n[q]++;
    }
    let f = LS.get('swf', 'all');
    const opts = [
      ['all', 'All counted'],
      ['sure', 'Confirmed'],
      ['likely', 'Highly likely'],
      ['review', `Possible (${N(may.length)})`],
      ['mine', 'Set by you'],
    ].filter(o => !(o[0] === 'mine' && A.RO));
    if (!opts.some(o => o[0] === f)) f = 'all';
    const holder = h('<div></div>'),
      pickF = h(
        `<label class="sel by"><span class="vh">Which swaps to show</span><select>${opts.map(([v, w]) => `<option value="${v}">${w}</option>`).join('')}</select></label>`,
      ),
      dr = () => {
        $('select', pickF).value = f;
        const l =
          f === 'review'
            ? may
            : f === 'mine'
              ? G.filter(g => g.conf === 4)
              : f === 'sure'
                ? G.filter(g => g.conf >= 3)
                : f === 'likely'
                  ? G.filter(g => g.conf === 2)
                  : L;
        holder.replaceChildren(
          ...[
            f === 'review' && may.length
              ? h(
                  `<p class="mu sxn">Same person, close together, but it could just be two separate trades. Not counted${A.RO ? '.' : ' until you say yes.'}</p>`,
                )
              : null,
            gTable('sw2', 'swap', l, { nil: f === 'all' && may.length ? 'Only possible swaps here.' : 'None of these.' }),
          ].filter(Boolean),
        );
      },
      show = v => {
        f = v;
        LS.set('swf', v);
        dr();
      },
      review = () => {
        show('review');
        list.scrollIntoView({ block: 'start' });
        $('select', pickF).focus({ preventScroll: true });
      };
    $('select', pickF).onchange = e => show(e.target.value);
    dr();
    const list = fig('Every swap', '', holder, { tools: [pickF] }),
      count = () => {
        const d = sheet(
          'What counts as a swap',
          h(
            `<div><p><b>${N(L.length)}</b> ${L.length === 1 ? 'swap has' : 'swaps have'} two sides that clearly belong together. Every figure here uses those.</p><p><b>${N(may.length)}</b> more ${may.length === 1 ? 'is' : 'are'} only possible: the same person, close together, but it could be two separate trades. Count those too and it comes to <b>${N(G.length)}</b>.</p></div>`,
          ),
          {
            foot: may.length
              ? btn(
                  'Show the possible ones',
                  () => {
                    d.close();
                    review();
                  },
                  'pri',
                )
              : null,
          },
        );
      };
    const numbers = () => {
      const fast = C.top(
          L.filter(g => g.at > g.st),
          g => g.st - g.at,
          1,
        )[0],
        slow = C.top(L, g => g.at - g.st, 1)[0],
        real = L.filter(g => !same(g)),
        big = C.top(real, g => rIn(g) + rOut(g), 1)[0],
        sd = streak(L.map(g => X.dayOf(g.at))),
        [np, cp] = swapPacks(L),
        top = C.top(
          C.gather(L, g => X.dayOf(g.at)),
          o => o.n,
          1,
        )[0],
        /* rating x price x 0.9, the same as everywhere else. No price for a player = the swap is left out. */
        worth = l => {
          let v = 0;
          for (const i of l) {
            const r = rateOf(X.sp[i], X.se[i], P1(i));
            if (!r) return null;
            v += r * Math.abs(X.r[i] || 0) * 0.9;
          }
          return v;
        },
        vals = L.map(g => [g, worth(g.got), worth(g.gave)]).filter(v => v[1] != null && v[2] != null),
        bv = C.top(
          vals.filter(v => !same(v[0])),
          v => v[1] - v[2],
          1,
        )[0],
        to = g => (g ? () => groupSheet(g) : null);
      return row(
        box(
          'col',
          H2('Rating'),
          facts([
            ['Rating you got', d1(got), {}],
            ['Rating you gave', d1(gave), {}],
            ['Difference', gap(dif), {}],
            ['Rating a swap', L.length ? d1(got / L.length) : '–', {}],
            [
              'Biggest swap',
              big ? d1(rIn(big) + rOut(big)) + ' rating' : '–',
              { s: big ? esc(gTitle(big)) + ', both sides added' : '', go: to(big) },
            ],
          ]),
        ),
        box(
          'col',
          H2('Rax'),
          facts([
            [
              'Cards you got',
              vals.length ? N(sum(vals, v => v[1])) : '–',
              { k: 'e', ex: 'value', s: vals.length < L.length ? `${N(L.length - vals.length)} swaps have no price and are left out` : '' },
            ],
            ['Cards you gave', vals.length ? N(sum(vals, v => v[2])) : '–', { k: 'e', ex: 'value' }],
            ['Best value swap', bv ? sg(bv[1] - bv[2]) : '–', { k: 'e', s: bv ? esc(gTitle(bv[0])) : '', go: to(bv && bv[0]) }],
            ['Packs the cards you gave came from', N(np), {}],
            ['What those packs cost', N(cp), {}],
          ]),
        ),
        box(
          'col',
          H2('Time and people'),
          facts([
            ['Average time', span(C.avg(t)), {}],
            ['Fastest', fast ? span(fast.at - fast.st) : '–', { go: to(fast) }],
            ['Slowest', slow ? span(slow.at - slow.st) : '–', { s: `Only trades within ${X.rules.window} minutes are matched`, go: to(slow) }],
            ['Most in a day', top ? N(top.n) : '–', { s: top ? dt(top.k) : '' }],
            ['Longest daily streak', sd[0] ? many(sd[0], 'day') : '–', { s: sd[1] ? 'to ' + dt(sd[1]) : '' }],
            may.length ? ['Possible swaps, not counted', N(may.length), { go: count }] : null,
          ]),
        ),
      );
    };
    const players = () => {
      const combo = C.gather(
          L.filter(g => g.got.length && g.gave.length),
          g => {
            const a = P1(g.gave[0]),
              b = P1(g.got[0]);
            return a >= 0 && b >= 0 ? a + '>' + b : null;
          },
        )
          .sort((a, b) => b.n - a.n)
          .slice(0, 8),
        rp = C.gather(
          L.flatMap(g => g.got),
          P1,
          i => Math.abs(X.r[i] || 0),
        )
          .sort((a, b) => b.v - a.v)
          .slice(0, 10);
      return [
        row(
          fig('You got most often', '', bars(pBars(perPl(L, g => g.got)), { vn: 'Swaps' })),
          fig('You gave most often', '', bars(pBars(perPl(L, g => g.gave)), { vn: 'Swaps' })),
        ),
        row(
          fig(
            'Most rating from swaps',
            '',
            bars(
              rp.map(o => ({ n: pname(o.k), v: o.v, pre: pface(o.k, 26), go: () => set({ pl: o.k }) })),
              { fmt: d1, vn: 'Rating' },
            ),
          ),
          fig(
            'Swaps you repeat',
            'The player you gave, for the player you got',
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
      ];
    };
    const split = () => {
      const hw = Array.from({ length: 7 }, () => Array(24).fill(0)),
        once = k =>
          C.gather(
            L.flatMap(g => [...new Set(g.got.map(k))]),
            o => o,
          ).sort((a, b) => b.n - a.n);
      for (const g of L) hw[C.wday(X.dayOf(g.at))][X.hourOf(g.at)]++;
      const dd = hw.map(r => r.reduce((a, v) => a + v, 0)),
        hh = hw[0].map((_, i) => hw.reduce((a, r) => a + r[i], 0)),
        hr = hh.indexOf(Math.max(...hh)),
        wd = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'][dd.indexOf(Math.max(...dd))];
      return [
        fig(
          'When you swap',
          `${L.length > 9 ? `Mostly on ${wd}, and around ${hr % 12 || 12} ${hr < 12 ? 'am' : 'pm'}. ` : ''}Brighter means more swaps, in ${A.TZ.find(z => z[0] === S.tz)[1]} time.`,
          week(hw, { unit: 'Swaps' }),
        ),
        row(
          fig(
            'By sport',
            '',
            bars(
              once(i => X.sp[i]).map(o => ({ n: spn(o.k), v: o.n, c: sc(o.k), go: o.k >= 0 ? () => set({ sp: [o.k] }) : null })),
              { vn: 'Swaps' },
            ),
          ),
          fig(
            'By season',
            '',
            bars(
              once(i => X.sp[i] + ':' + X.se[i])
                .slice(0, 8)
                .map(o => {
                  const [s, y] = o.k.split(':').map(Number);
                  return { n: `${C.seasonName(X.sports[s], y)} ${spn(s)}`, v: o.n, c: sc(s) };
                }),
              { vn: 'Swaps' },
            ),
          ),
        ),
      ];
    };
    const fix = () => {
      const on = new Set(x.ix),
        op = X.open.filter(o => o.dir === 'out' && o.t.some(i => on.has(i))),
        set1 = op.filter(o => o.t.length > 1),
        one = op.filter(o => o.t.length === 1);
      return [
        h('<p class="mu sxn">Only needed if a swap is missing or wrong. Open one to say yes, take it apart, or pick what came back.</p>'),
        facts([
          ['Possible swaps to say yes or no to', N(may.length), { go: may.length ? review : null }],
          [
            'Several cards given, nothing back',
            N(set1.length),
            { s: 'May be half of a swap that was missed', go: set1.length ? () => openSheet(set1) : null },
          ],
          ['Single cards sold by offer', N(one.length), { s: 'Nearly always plain sales', go: one.length ? () => openSheet(one) : null }],
        ]),
      ];
    };
    return [
      h1('Swaps', '', btn('How it works', how)),
      lead(
        L.length
          ? `You've finished <b>${many(L.length, 'swap')}</b> with ${ppl === 1 ? 'one person' : N(ppl) + ' people'}${
              Math.abs(dif) < 0.05
                ? ', and came out even on rating.'
                : `, and came out <b class="${tone(dif)}">${d1(Math.abs(dif))} rating ${dif > 0 ? 'ahead' : 'behind'}</b>.`
            }`
          : `No clear swaps here, only ${many(may.length, 'possible one')}.`,
      ),
      tiles([
        ['Swaps completed', N(L.length), { s: may.length ? `${N(may.length)} more possible, not counted` : '', go: may.length ? count : null }],
        ['Rating you got', d1(got), { s: L.length ? moreLess(dif) : '' }],
        ['People you swapped with', N(ppl), {}],
        ['Typical time to finish', span(C.med(t)), { s: L.length ? 'Half were quicker' : '' }],
      ]),
      fig('Over time', '', cols(lab(), [{ n: 'Swaps', c: c1, v: n }], { xt: full(), h: PH.matches ? 170 : 200 }), { tools: [bySeg()] }),
      list,
      box(
        'folds',
        L.length ? fold('sw_all', 'All the numbers', numbers, { note: 'Rating, value, times and streaks' }) : null,
        L.length ? fold('sw_pl', 'Players', players, { note: 'Who you get, who you give, and swaps you repeat' }) : null,
        L.length
          ? fold('sw_ppl', 'People you swap with', () => prtTable(partners(L, gIn('160')).filter(o => o.n)), {
              note: 'Tap someone for your history together',
            })
          : null,
        L.length ? fold('sw_by', 'Times, sports and seasons', split, { note: 'When you swap and what for' }) : null,
        A.RO ? null : fold('sw_fix', 'Fix a match', fix, { note: 'Missing or wrong swaps', open: 0 }),
      ),
    ];
  },
  { need: 'FC' },
);
/* Offers that never found their other half. On his own page each one can be paired by hand. */
function openSheet(op) {
  const l = [...op].sort((a, b) => b.at - a.at),
    dir = l.length && l.every(o => o.dir === l[0].dir) ? l[0].dir : '',
    body = h(
      `<div><p>${dir === 'in' ? 'Cards you got by offer, with nothing matching going back to that person in time.' : dir === 'out' ? 'Cards you gave by offer, with nothing matching coming back from that person in time.' : 'Offers with nothing matching the other way in time.'} Most are plain trades.${A.RO ? '' : ' Tap one if it was really part of a swap.'}</p><div class="opl"></div><button type="button" class="more"></button></div>`,
    ),
    host = $('.opl', body),
    more = $('.more', body);
  let n = 0;
  const add = () => {
    const el = A.RO ? 'div' : 'button type="button"';
    host.insertAdjacentHTML(
      'beforeend',
      l
        .slice(n, n + 40)
        .map(
          (o, k) =>
            `<${el} class="rl" data-k="${n + k}">${pface(P1(o.t[0]), 26)}<span>${o.dir === 'out' ? 'Gave' : 'Got'} ${o.t.length > 1 ? o.t.length + ' cards, ' : ''}${esc(names(o.t))}<small>${esc(person(o.w))}, ${when(o.at)}</small></span><b class="${tone(o.dir === 'out' ? 1 : -1)}">${sg(o.t.reduce((a, i) => a + amt(i), 0))}</b></${A.RO ? 'div' : 'button'}>`,
        )
        .join(''),
    );
    const was = n;
    n = Math.min(l.length, n + 40);
    more.hidden = n >= l.length;
    more.textContent = `Show ${N(Math.min(40, l.length - n))} more of ${N(l.length)}`;
    return was;
  };
  add();
  more.onclick = () => {
    const e = $(`[data-k="${add()}"]`, host);
    if (e) e.focus({ preventScroll: true });
  };
  const d = sheet(dir === 'out' ? 'Given, nothing back' : dir === 'in' ? 'Received, nothing given' : 'Without a match', body);
  host.addEventListener('click', e => {
    const b = e.target.closest('[data-k]');
    if (b && !A.RO) {
      d.close();
      pair(l[b.dataset.k]);
    }
  });
}
/* Pairing by hand: his trades with that person within two days of these. */
function pair(o) {
  const X = D(),
    near = [];
  for (let i = 0; i < X.n; i++)
    if (X.w[i] === o.w && X.g[i] < 0 && !o.t.includes(i) && Math.abs(X.at[i] - o.at) < 2 * C.DAY && /^(buy|sell)_offer$/.test(X.TY[X.ty[i]]))
      near.push(i);
  const body = h(
      `<div><p>${o.dir === 'out' ? 'You gave' : 'You got'} ${many(o.t.length, 'card')} of ${esc(names(o.t))} ${o.dir === 'out' ? 'to' : 'from'} ${esc(person(o.w))} on ${when(o.at)}.</p><h3>${o.dir === 'out' ? 'What did you get back?' : 'What did you give for it?'}</h3>${near.length ? near.map(i => `<label class="rl ckl"><input type="checkbox" value="${i}">${pface(P1(i), 24)}<span>${esc(nameOfTx(i))}<small>${esc(label(i))}, ${when(X.at[i])}</small></span><b>${sg(amt(i))}</b></label>`).join('') : '<p class="nil">No other trades with them within two days.</p>'}</div>`,
    ),
    mk = k =>
      btn(
        k === 'swap' ? 'Match as a swap' : 'Match as a 160',
        async () => {
          const l = $$('input:checked', body).map(e => +e.value);
          if (!l.length) return toast(o.dir === 'out' ? 'Tick what you got back.' : 'Tick what you gave.', 1);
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
      `<div><p>A <b>swap</b> is you giving someone cards by offer, and that same person giving you cards by offer within ${w0} minutes. The closest pairs are matched first, and no trade is used twice.</p><p>A <b>160</b> is a pack's cards going one way and a single offer of exactly 160 rax going the other. It never counts as a swap too.</p><h3>How sure each match is</h3><ul class="cfl"><li>${tag('Confirmed', 'cf3')} Whole packs on both sides, opened within a day and traded within 5 minutes, or arranged by Rax Academy.</li><li>${tag('Highly likely', 'cf2')} Whole or fresh packs, but slower.</li><li>${tag('Possible', 'cf1')} Only the person and the time match. Shown, but never counted on the Swaps page.</li></ul><h3>If the time limit were different</h3><p>How many matches each limit finds, possible ones included.</p><table class="tb mini wnd"><thead><tr><th class="l">Limit</th><th>Swaps</th><th>160s</th><th>Only possible</th></tr></thead><tbody>${W.map(w => `<tr${w.w === w0 ? ' class="on"' : ''}><td class="l">${w.w === 60 ? '1 hour' : w.w + ' min'}${w.w === w0 ? ' (now)' : ''}</td><td>${N(w.swaps)}</td><td>${N(w.s160)}</td><td>${N(w.maybe)}</td></tr>`).join('')}</tbody></table><p class="mu">When a longer limit mostly adds possible ones, it's catching trades that have nothing to do with each other.</p>${A.RO ? '' : `<h3>Time limit</h3><div class="opts">${[1, 5, 10, 15, 30, 60].map(m => `<button type="button" data-m="${m}" aria-pressed="${m === w0}">${m === 60 ? '1 hour' : m + ' min'}</button>`).join('')}</div><label class="fl">Or your own, in minutes<input type="number" min="1" max="1440" value="${w0}" inputmode="numeric"></label>`}</div>`,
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
    d = sheet('How matching works', b, { wide: 1, foot: A.RO ? null : btn('Use this limit', () => use(+$('input', b).value), 'pri') });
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
    rIn: sum(o.s, rIn),
    rOut: sum(o.s, rOut),
    last: Math.max(...o.s.concat(o.t).map(g => g.at)),
    first: Math.min(...o.s.concat(o.t).map(g => g.at)),
    tm: C.avg(o.s.map(g => g.at - g.st)),
  }));
}
const prtTable = (l, six) =>
  table(
    six ? 'pr6' : 'prt2',
    [
      { k: 'n', n: 'Person', l: 1, f: o => `<b>${esc(person(o.w))}</b>`, v: o => person(o.w) },
      ...(six ? [] : [{ k: 's', n: 'Swaps', f: o => N(o.n), v: o => o.n, m: 1 }]),
      { k: 't', n: '160s', f: o => (o.n6 ? N(o.n6) : '–'), v: o => o.n6, m: six ? 1 : 0 },
      ...(six
        ? []
        : [
            { k: 'i', n: 'Rating got', f: o => d1(o.rIn), v: o => o.rIn, hide: 1 },
            { k: 'o', n: 'Rating given', f: o => d1(o.rOut), v: o => o.rOut, hide: 1 },
            { k: 'g', n: 'Rating difference', f: o => gap(o.rIn - o.rOut), v: o => o.rIn - o.rOut },
            { k: 'm', n: 'Average time', f: o => span(o.tm), v: o => o.tm, hide: 1 },
          ]),
      { k: 'l', n: 'Last', f: o => dt(D().dayOf(o.last)), v: o => o.last },
    ],
    l,
    { sort: six ? 't' : 's', n: 12, pn: 8, go: o => go('swaps/' + o.w) },
  );
/* One person: everything you two have done, whatever dates and filters are picked. */
function partner(w) {
  const X = D(),
    back = h('<a class="bk" href="#swaps">Swaps</a>'),
    ix = [];
  for (let i = 0; i < X.n; i++) if (X.w[i] === w) ix.push(i);
  if (!ix.length) return [back, h1('Not found'), lead('No trades with this person.')];
  const G = X.groups.filter(g => g.w === w),
    s = G.filter(g => g.kind === 'swap' && sure(g)),
    t = G.filter(g => g.kind === '160'),
    may = G.length - s.length - t.length,
    T0 = C.totals(X, ix),
    got = sum(s, rIn),
    gave = sum(s, rOut),
    who = esc(person(w)),
    P = perPl([...s, ...t], g => [...g.got, ...g.gave]),
    mo = C.buckets(X.day[ix[0]], X.today, 'month'),
    v = new Float64Array(mo.length);
  for (const i of ix) {
    const q = mo.findIndex(b => X.day[i] >= b[0] && X.day[i] <= b[1]);
    if (q >= 0) v[q]++;
  }
  const top = h1(
      who,
      '',
      btn('All records', () => records({ w, pre: 'all' })),
    ),
    wh = $('.when', top);
  if (wh) wh.textContent = `Everything since ${dt(X.day[ix[0]])}`;
  return [
    back,
    top,
    lead(
      s.length
        ? `You and ${who} have finished <b>${many(s.length, 'swap')}</b>${t.length ? ` and ${many(t.length, '160')}` : ''}. ${
            Math.abs(got - gave) < 0.05
              ? 'Rating came out even.'
              : `You got <b class="${tone(got - gave)}">${d1(Math.abs(got - gave))} ${got > gave ? 'more' : 'less'} rating</b> than you gave.`
          }`
        : t.length
          ? `You and ${who} have done <b>${many(t.length, '160')}</b>, and no swaps.`
          : `You've traded with ${who} <b>${ix.length === 1 ? 'once' : N(ix.length) + ' times'}</b>, but never clearly swapped.`,
    ),
    tiles([
      ['Swaps', N(s.length), { s: may ? `${N(may)} more possible, not counted` : '' }],
      ['160s', N(t.length), {}],
      ['Rating you got in swaps', d1(got), { s: s.length ? moreLess(got - gave) : '' }],
      ['Last trade', dt(X.day[ix[ix.length - 1]]), { c: 'w' }],
    ]),
    G.length ? fig('Swaps and 160s', '', gTable('pt2', 'mix', G)) : null,
    mo.length > 1
      ? fig(
          'Trades by month',
          '',
          cols(
            mo.map(b => A.xlab(b, 'month')),
            [{ n: 'Trades', c: c1, v }],
            { h: PH.matches ? 160 : 180, xt: mo.map(b => A.xfull(b, 'month')) },
          ),
        )
      : null,
    box(
      'folds',
      fold(
        'pt_all',
        'All the numbers',
        () =>
          row(
            box(
              'col',
              facts([
                [
                  'Trades together',
                  N(ix.length),
                  { s: `${N(ix.filter(i => X.g[i] < 0).length)} outside swaps and 160s`, go: () => records({ w, pre: 'all' }) },
                ],
                ['First trade', dt(X.day[ix[0]]), {}],
                ['Average time to finish a swap', span(C.avg(s.map(g => g.at - g.st))), {}],
              ]),
            ),
            box(
              'col',
              facts([
                ['Rating you gave in swaps', d1(gave), {}],
                ['Rax you paid them', N(T0.spend), {}],
                ['Rax they paid you', N(T0.sales), { s: "After Real's cut" }],
              ]),
            ),
          ),
        { note: 'Rax both ways, first trade, time taken' },
      ),
      P.length
        ? fold(
            'pt_pl',
            'Players you trade',
            () =>
              bars(
                pBars(P, 8).map(o => ({ ...o, go: null })),
                { vn: 'Times' },
              ),
            { note: 'In swaps and 160s' },
          )
        : null,
      fold('pt_tx', 'Every trade', () => txFew([...ix].reverse(), 420, () => records({ w, pre: 'all' })), {
        note: many(ix.length, 'record') + ', newest first',
      }),
    ),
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
      top = h1('160s', '', btn('How it works', how));
    if (!G.length) return [top, lead('No 160s for these dates and filters.')];
    const rB = sum(bo, rIn),
      cB = sum(bo, g => g.paid - g.recv),
      t = G.map(g => g.at - g.st),
      bk = nb(),
      a = new Float64Array(bk.length),
      b = new Float64Array(bk.length);
    for (const g of G) {
      const d = X.dayOf(g.at),
        q = bk.findIndex(z => d >= z[0] && d <= z[1]);
      if (q >= 0) (g.side === 'bought' ? a : b)[q]++;
    }
    const PK = A.CD.packs,
      cv = A.CD.c.v,
      sw = gIn('swap').filter(g => sure(g) && g.known),
      pk = x.ix.filter(i => X.ty[i] === T('pack') && X.nc[i] && PK.byTx.has(i)),
      us = x.ix.filter(i => (X.ty[i] === T('buy_offer') || X.ty[i] === T('buy_auction')) && X.g[i] < 0 && X.r[i] > 0 && P1(i) >= 0),
      eff = [
        ['160s', cB, rB, bo.length],
        ['Swaps', sum(sw, g => g.cost), sum(sw, rIn), sw.length],
        ['Your own packs', sum(pk, i => -amt(i)), sum(pk, i => PK.cards[PK.byTx.get(i)].reduce((s, k) => s + Math.abs(cv[k] || 0), 0)), pk.length],
        ['Auctions and offers', sum(us, i => -amt(i)), rt(us), us.length],
      ]
        .filter(r => r[2] > 0)
        .map(r => ({ n: r[0], q: r[3], p: r[1] / r[2] }))
        .sort((m, n) => m.p - n.p),
      e6 = eff.find(e => e.n === '160s'),
      ep = eff.find(e => e.n === 'Your own packs'),
      sv = e6 && ep ? (ep.p - e6.p) * rB : null,
      prt = partners([], G),
      of = g => (g.side === 'bought' ? g.got : g.gave),
      res = sum(so, g => g.pr);
    const numbers = () =>
      row(
        box(
          'col',
          H2('Bought'),
          facts([
            ['160s bought', N(bo.length), {}],
            ['Paid for the cards', N(sum(bo, g => g.paid)), {}],
            ["Your 160s back, after Real's cut", less(sum(bo, g => g.recv)), {}],
            ['Net rax paid', N(cB), { s: bo.length ? `The cards you gave for the 160s had cost you ${N(sum(bo, g => g.out))} more` : '' }],
            ['Rating you got', d1(rB), {}],
          ]),
        ),
        so.length > 0 &&
          box(
            'col',
            H2('Sold'),
            facts([
              ['160s sold', N(so.length), {}],
              ['Paid to you for the cards', N(sum(so, g => g.recv)), {}],
              ['160s you sent back', less(sum(so, g => g.paid)), {}],
              ['Rax you kept', N(sum(so, g => g.recv - g.paid)), {}],
              ['What those cards cost you', N(sum(so, g => g.out)), { ex: 'alloc' }],
              ['Profit', sg(res), { c: tone(res) }],
            ]),
          ),
        box(
          'col',
          H2('Both'),
          facts([
            ['160s completed', N(G.length), {}],
            ['Rax that changed hands', N(sum(G, g => g.paid + g.recv)), {}],
            ['People', N(prt.length), {}],
            ['Average time to finish', span(C.avg(t)), {}],
            G.some(g => !sure(g)) ? ['Only possible', N(G.filter(g => !sure(g)).length), {}] : null,
          ]),
        ),
      );
    return [
      top,
      lead(
        `You've ${bo.length ? `bought <b>${N(bo.length)}</b> and sold <b>${so.length ? N(so.length) : 'none'}</b>` : `sold <b>${N(so.length)}</b> and bought <b>none</b>`}.${
          e6 ? ` The ones you bought cost <b>${d1(e6.p)} rax a rating point</b>${ep ? `, against ${d1(ep.p)} from opening your own packs` : ''}.` : ''
        }`,
      ),
      tiles([
        ['160s bought', N(bo.length), { s: bo.length ? `${N(cB)} rax, net` : '' }],
        ['160s sold', N(so.length), { s: so.length ? `${sg(res)} rax profit` : '' }],
        ['Rax per rating point', e6 ? d1(e6.p) : '–', { s: 'On the ones you bought' }],
        [
          sv != null && sv < 0 ? 'Extra paid against packs' : 'Saved against packs',
          sv == null ? '–' : N(Math.abs(sv)),
          { k: 'e', c: sv == null ? '' : tone(sv), s: 'For the same rating from your own packs' },
        ],
      ]),
      row(
        fig(
          'Over time',
          '',
          cols(
            lab(),
            [
              { n: 'Bought', c: c1, v: a },
              { n: 'Sold', c: c3, v: b },
            ],
            { xt: full(), h: PH.matches ? 170 : 220 },
          ),
          { tools: [bySeg()] },
        ),
        fig(
          'Rax per rating point',
          'What each way of getting cards has cost you. Lower is better.',
          bars(
            eff.map(e => ({ n: e.n, s: N(e.q), v: e.p, c: e.n === '160s' ? c1 : 'var(--fld)' })),
            { fmt: d1, vn: 'Rax per rating point' },
          ),
        ),
      ),
      fig('Every 160', '', gTable('g62', '160', G)),
      box(
        'folds',
        fold('s6_all', 'All the numbers', numbers, { note: 'Rax paid, rax back, rating and profit' }),
        fold(
          's6_pl',
          'Players and sports',
          () => [
            row(
              bo.length > 0 && fig('Bought most often', '', bars(pBars(perPl(bo, of)), { vn: '160s' })),
              so.length > 0 && fig('Sold most often', '', bars(pBars(perPl(so, of)), { vn: '160s' })),
              fig(
                'By sport',
                '',
                bars(
                  C.gather(
                    G.flatMap(g => [...new Set(of(g).map(i => X.sp[i]))]),
                    o => o,
                  )
                    .sort((m, n) => n.n - m.n)
                    .map(o => ({ n: spn(o.k), v: o.n, c: sc(o.k), go: o.k >= 0 ? () => set({ sp: [o.k] }) : null })),
                  { vn: '160s' },
                ),
              ),
            ),
          ],
          { note: 'Whose cards you bought and sold' },
        ),
        fold('s6_ppl', 'People you do 160s with', () => prtTable(prt, 1), { note: 'Tap someone for your history together' }),
      ),
    ];
  },
  { need: 'FC' },
);

export { streak, groupBox, groupSheet, how, openSheet, partner, partners };
