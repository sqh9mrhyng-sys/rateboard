/* My Analytics: packs. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h, fig, line, cols, bars, calendar } from './charts.js';
import { c2, T, D, money, h1, nb, lab, full, amt, pick, rateOf, notice, P1, btn, nameOfTx, passAt, season } from './kit.js';
import { txSheet } from './s-tx.js';
import { streak } from './s-swaps.js';
const { ctx, set, facts, table, seg, row, box, records, page, tone, pc, d1, dt, pname, rar, pface, spn, RC, LS } = A;
/* ---------- Packs ---------- */
const cardVal = k => {
  const c = A.CD.c,
    r = rateOf(c.sp[k], c.se[k], c.p[k]);
  return r && c.v[k] > 0 ? r * c.v[k] : null;
};
function packCards(q) {
  const c = A.CD.c,
    X = D(),
    l = [...A.CD.packs.cards[q]].sort((a, b) => c.r[b] - c.r[a] || c.v[b] - c.v[a]);
  return h(
    `<ul class="pcl">${l.map(k => `<li style="--c:${RC[c.r[k]]}">${pface(c.p[k], 34)}<span><b>${esc(pname(c.p[k]) || (X.teams[c.t[k]] || [])[2] || 'Card')}</b><small>${esc(c.lb[k] >= 0 ? X.str[c.lb[k]] : '')}</small></span><span class="pcr">${rar(c.r[k])}<b>${d1(c.v[k])}</b></span><small class="pco">${c.out[k] >= 0 ? `<button type="button" class="lk" data-t="${c.out[k]}">${X.g[c.out[k]] >= 0 ? 'Traded' : 'Sold for ' + N(amt(c.out[k]))}</button>` : c.h[k] ? `Kept, cost ${N(c.b[k])}` : ''}</small></li>`).join('')}</ul>`,
  );
}
function packSheet(i) {
  txSheet(i);
}
page(
  'packs',
  () => {
    const X = D(),
      x = ctx(),
      PK = A.CD.packs,
      c = A.CD.c,
      isP = i => X.ty[i] === T('pack') || X.ty[i] === T('pack_free'),
      ix = x.ix.filter(isP),
      read = ix.filter(i => PK.byTx.has(i) && PK.n[PK.byTx.get(i)] >= 0),
      paid = ix.filter(i => X.ty[i] === T('pack')),
      cost = paid.reduce((a, i) => a - amt(i), 0),
      rs = read.map(i => X.r[i] || 0),
      tr = rs.reduce((a, v) => a + v, 0),
      cp = read.filter(i => X.ty[i] === T('pack')).reduce((a, i) => a - amt(i), 0),
      day = new Map();
    for (const i of ix) day.set(X.day[i], (day.get(X.day[i]) || 0) + 1);
    const bd = C.top([...day], d => d[1], 1)[0],
      st = streak([...day.keys()]),
      bp = C.top(read, i => X.r[i], 1)[0],
      wp = C.top(read, i => -X.r[i], 1)[0],
      G = (k, f) => C.top(C.gather(ix, k), o => o.n, 1)[0],
      mp = G(i => P1(i)),
      ms = G(i => X.sp[i]),
      me = G(i => X.sp[i] + ':' + X.se[i]);
    // Rarities, in the order they were opened.
    const tot = Array(8).fill(0),
      inP = Array(8).fill(0),
      last = Array(8).fill(null),
      first = Array(8).fill(null),
      best = Array(8).fill(null),
      dry = Array(8).fill(0),
      run = Array(8).fill(0),
      spent = Array(8).fill(0),
      sr = Array(8).fill(0),
      worst = Array(8).fill(0),
      val = Array(8).fill(0);
    let nc = 0;
    for (const i of read) {
      const seen = new Set();
      for (const k of PK.cards[PK.byTx.get(i)]) {
        const r = c.r[k];
        tot[r]++;
        nc++;
        seen.add(r);
        const v = cardVal(k);
        if (v) val[r] += v;
        if (best[r] == null || c.v[k] > c.v[best[r]]) best[r] = k;
      }
      for (let r = 1; r < 8; r++)
        if (seen.has(r)) {
          inP[r]++;
          last[r] = i;
          first[r] = first[r] ?? i;
          dry[r] = Math.max(dry[r], run[r]);
          run[r] = 0;
          worst[r] = Math.max(worst[r], spent[r]);
          spent[r] = 0;
        } else {
          run[r]++;
          spent[r] -= amt(i);
        }
    }
    for (let r = 1; r < 8; r++) {
      dry[r] = Math.max(dry[r], run[r]);
      worst[r] = Math.max(worst[r], spent[r]);
    }
    void sr;
    const rr = [1, 2, 3, 4, 5, 6, 7]
      .filter(r => tot[r])
      .map(r => ({
        r,
        n: tot[r],
        p: (tot[r] / nc) * 100,
        q: (inP[r] / read.length) * 100,
        a: read.length / inP[r],
        d: dry[r],
        now: run[r],
        l: last[r],
        f: first[r],
        b: best[r],
        v: val[r],
        w: worst[r],
      }));
    // Luck: packs of one player, against that player's pool.
    const ep = read.map(i => PK.byTx.get(i)).filter(q => PK.e[q]),
      L3 = [5, 6, 7].map((r, z) => {
        const ps = [],
          n = ep.reduce((a, q) => a + PK.cards[q].filter(k => c.r[k] === r).length, 0);
        for (const q of ep) {
          const m = PK.n[q];
          for (let j = 0; j < m; j++) ps.push(Math.min(1, PK.e[q][z] / m));
        }
        return { r, n, k: C.luck(ps, n) };
      }),
      eR = ep.reduce((a, q) => a + PK.er[q], 0),
      aR = ep.reduce((a, q) => a + X.r[PK.tx[q]], 0),
      hiE = ep.map(q => Math.min(1, PK.e[q][0] + PK.e[q][1] + PK.e[q][2])),
      hi = ep.reduce((a, q) => a + (PK.cards[q].some(k => c.r[k] >= 5) ? 1 : 0), 0),
      all = C.luck(hiE, hi),
      pls = C.gather(ep, q => P1(PK.tx[q]))
        .filter(o => o.n >= 5)
        .map(o => ({ p: o.k, n: o.n, g: o.l.reduce((a, q) => a + X.r[PK.tx[q]], 0), e: o.l.reduce((a, q) => a + PK.er[q], 0) }))
        .map(o => ({ ...o, x: (o.g / o.e - 1) * 100 }))
        .filter(o => isFinite(o.x)),
      srt = [...pls].sort((a, b) => b.x - a.x),
      liveN = ep.filter(q => {
        const i = passAt(PK.tx[q]);
        return i != null && X.passes[i].live;
      }).length;
    const bk = nb(),
      H = [5, 6, 7].map(r => C.series(X, read, bk, i => PK.cards[PK.byTx.get(i)].filter(k => c.r[k] === r).length)),
      EL = C.series(
        X,
        ep.map(q => PK.tx[q]).sort((a, b) => a - b),
        bk,
        i => {
          const e = PK.e[PK.byTx.get(i)];
          return e[0] + e[1] + e[2];
        },
      ),
      GL = C.series(
        X,
        ep.map(q => PK.tx[q]).sort((a, b) => a - b),
        bk,
        i => PK.cards[PK.byTx.get(i)].filter(k => c.r[k] >= 5).length,
      ),
      mix = [1, 2, 3, 4, 5, 6, 7].map(r => ({
        n: C.RAR[r],
        c: RC[r],
        v: C.series(X, read, bk, i => PK.cards[PK.byTx.get(i)].filter(k => c.r[k] === r).length),
      })),
      mt = bk.map((_, i) => mix.reduce((a, m) => a + m.v[i], 0));
    const pv = i => {
      const q = PK.byTx.get(i);
      let v = 0,
        s = 0,
        sold = 0,
        hist = 0;
      for (const k of PK.cards[q]) {
        v += cardVal(k) || 0;
        const o = c.out[k];
        if (o >= 0 && X.g[o] < 0) {
          sold += amt(o);
          s++;
        }
      }
      void hist;
      return { i, q, r: X.r[i], top: Math.max(...PK.cards[q].map(k => c.v[k]), 0), rar: X.ra[i], v, sold, s, c: -amt(i), pr: v * 0.9 + 0 - -amt(i) };
    };
    let bl = null;
    const lb = h('<div></div>'),
      ok = LS.get('bpk', 'r'),
      OPT = [
        ['r', 'Total rating'],
        ['top', 'Best card'],
        ['rar', 'Rarest'],
        ['v', 'Value now'],
        ['sold', 'Sales since'],
        ['pr', 'Profit'],
        ['per', 'Value per rax'],
      ],
      dl = k => {
        bl = bl || read.map(pv);
        const f = o =>
          k === 'rar'
            ? o.rar * 1000 + o.top
            : k === 'per'
              ? o.c > 0
                ? o.v / o.c
                : null
              : k === 'sold' && !o.s
                ? null
                : k === 'pr' && !o.v
                  ? null
                  : o[k];
        lb.replaceChildren(
          table(
            'bp',
            [
              {
                k: 'p',
                n: 'Pack',
                l: 1,
                f: o =>
                  `<span class="pn">${P1(o.i) >= 0 ? pface(P1(o.i), 28) : ''}<span><b>${esc(nameOfTx(o.i))}</b><small>${esc(season(o.i))}, ${dt(X.day[o.i])}</small></span></span>`,
              },
              { k: 'r', n: 'Rating', f: o => d1(o.r) },
              { k: 't', n: 'Best card', f: o => `${rar(o.rar)} ${d1(o.top)}` },
              { k: 'c', n: 'Cost', f: o => N(o.c), hide: 1 },
              { k: 'v', n: 'Value est.', f: o => (o.v ? N(o.v) : '–'), hide: k !== 'v' && k !== 'per' },
              { k: 's', n: 'Sold since', f: o => (o.s ? N(o.sold) : '–'), hide: k !== 'sold' },
              { k: 'd', n: 'Profit est.', f: o => (o.v ? money(o.pr) : '–'), hide: k !== 'pr' },
            ],
            C.top(bl, f, 60),
            { n: 12, go: o => txSheet(o.i) },
          ),
        );
      };
    dl(ok);
    const oth = ix.filter(i => P1(i) < 0 && X.t[i] < 0).length,
      team = ix.filter(i => X.t[i] >= 0 && P1(i) < 0).length;
    return [
      h1(
        'Packs',
        `${N(ix.length)} opened${read.length < ix.length ? `, ${N(read.length)} with their cards read` : ''}`,
        btn('Every pack', () => records({ ty: [T('pack'), T('pack_free')] })),
      ),
      notice(),
      row(
        box(
          'col',
          facts([
            ['Opened', N(ix.length), {}],
            ['Paid', N(paid.length), {}],
            ['Free', N(ix.length - paid.length), { go: () => records({ ty: [T('pack_free')] }) }],
            ['Rax spent', N(cost), { ex: 'spend' }],
            ['Average cost', paid.length ? N(cost / paid.length) : '–', {}],
            ['Player packs', N(ix.length - oth - team), { s: `${N(team)} team, ${N(oth)} other` }],
          ]),
        ),
        box(
          'col',
          facts([
            ['Cards', N(nc), {}],
            ['Total rating', d1(tr), {}],
            ['Average rating a pack', d1(C.avg(rs)), {}],
            ['Median rating a pack', d1(C.med(rs)), {}],
            ['Rax per rating', tr > 0 ? d1(cp / tr) : '–', {}],
            [
              'Most in a day',
              bd ? N(bd[1]) : '–',
              { s: bd ? dt(bd[0]) : '', go: bd ? () => records({ ty: [T('pack'), T('pack_free')] }, [bd[0], bd[0]]) : null },
            ],
          ]),
        ),
        box(
          'col',
          facts([
            [
              'Best pack',
              bp != null ? d1(X.r[bp]) + ' rating' : '–',
              { s: bp != null ? esc(nameOfTx(bp)) : '', go: bp != null ? () => txSheet(bp) : null },
            ],
            [
              'Worst pack',
              wp != null ? d1(X.r[wp]) + ' rating' : '–',
              { s: wp != null ? esc(nameOfTx(wp)) : '', go: wp != null ? () => txSheet(wp) : null },
            ],
            ['Most opened player', mp ? esc(pname(mp.k)) : '–', { s: mp ? N(mp.n) + ' packs' : '', go: mp ? () => set({ pl: mp.k }) : null }],
            ['Most opened sport', ms ? spn(ms.k) : '–', { s: ms ? N(ms.n) + ' packs' : '' }],
            [
              'Most opened season',
              me ? (([s, y]) => `${C.seasonName(X.sports[s], +y)} ${spn(+s)}`)(me.k.split(':')) : '–',
              { s: me ? N(me.n) + ' packs' : '' },
            ],
            ['Longest daily streak', st[0] ? N(st[0]) + ' days' : '–', { s: st[1] ? 'to ' + dt(st[1]) : '' }],
          ]),
        ),
      ),
      fig(
        'Pack calendar',
        'Tap a day to see its packs',
        calendar(x.R.a, x.R.b, day, { wday: C.wday, iso: C.iso, unit: 'Packs', go: d => records({ ty: [T('pack'), T('pack_free')] }, [d, d]) }),
      ),
      fig(
        'Rarities',
        '',
        table(
          'rr',
          [
            { k: 'r', n: 'Rarity', l: 1, f: o => rar(o.r), v: o => o.r },
            { k: 'n', n: 'Pulled', f: o => N(o.n), v: o => o.n },
            { k: 'p', n: 'Of all cards', f: o => pc(o.p, o.p < 10 ? 2 : 1), v: o => o.p },
            { k: 'q', n: 'Packs with one', f: o => pc(o.q, 1), v: o => o.q, hide: 1 },
            { k: 'a', n: 'Packs between', f: o => d1(o.a), v: o => o.a, hide: 1 },
            { k: 'd', n: 'Longest wait', f: o => N(o.d) + ' packs', v: o => o.d, hide: 1 },
            { k: 'w', n: 'Most rax between', f: o => N(o.w), v: o => o.w, hide: 1 },
            { k: 'u', n: 'Waiting now', f: o => N(o.now), v: o => o.now, hide: 1 },
            { k: 'f', n: 'First', f: o => dt(X.day[o.f]), v: o => X.day[o.f], hide: 1 },
            { k: 'l', n: 'Latest', f: o => dt(X.day[o.l]), v: o => X.day[o.l], hide: 1 },
            { k: 'b', n: 'Best rating', f: o => `${d1(c.v[o.b])}<small>${esc(pname(c.p[o.b]))}</small>`, v: o => c.v[o.b] },
            { k: 'v', n: 'Value est.', f: o => N(o.v), v: o => o.v, hide: 1 },
          ],
          rr.reverse(),
          {},
        ),
      ),
      fig(
        'Luck',
        ep.length
          ? `${N(ep.length)} player packs against each player's own pool of plays.${liveN ? ` ${N(liveN)} are from seasons still running, where the pool has grown since you opened them, so treat those as an estimate.` : ''} General and team packs aren't included: their pools aren't known.`
          : 'Needs player packs with their cards read.',
        ep.length
          ? row(
              h(
                `<div class="lk1"><p class="lkb">On Legendary or better, luckier than <b>${all ? pc(all.pct, 0) : '–'}</b> of collectors opening these same packs would be.</p><table class="tb"><thead><tr><th class="l">Pulls</th><th>Expected</th><th>Got</th><th>Luck</th><th class="phx">Chance of this many or more</th></tr></thead><tbody>${L3.map(o => `<tr><td class="l">${rar(o.r)}</td><td>${o.k ? d1(o.k.mean) : '–'}</td><td>${N(o.n)}</td><td>${o.k ? pc(o.k.pct) : '–'}</td><td class="phx">${o.k ? pc(o.k.atLeast * 100, o.k.atLeast < 0.1 ? 1 : 0) : '–'}</td></tr>`).join('')}<tr class="tot"><td class="l">Rating</td><td>${d1(eR)}</td><td>${d1(aR)}</td><td class="${tone(aR - eR)}">${eR ? (aR >= eR ? '+' : '−') + Math.abs((aR / eR - 1) * 100).toFixed(1) + '%' : '–'}</td><td class="phx"></td></tr></tbody></table><p class="mu">Luck is the share of equally active collectors you'd have beaten. 50% is average.</p></div>`,
              ),
              line(
                lab(),
                [
                  { n: 'Expected', c: 'var(--fld)', v: C.cum(EL), dash: 1 },
                  { n: 'Got', c: c2, v: C.cum(GL) },
                ],
                { xt: full(), h: 250, fmt: d1, label: 'Legendary or better, expected and actual' },
              ),
            )
          : '',
      ),
      srt.length > 3
        ? row(
            fig(
              'Luckiest players',
              "Rating pulled against his pool's average, 5 packs or more",
              bars(
                srt
                  .slice(0, 6)
                  .map(o => ({ n: pname(o.p), s: N(o.n) + ' packs', v: o.x, c: 'var(--up)', pre: pface(o.p, 26), go: () => set({ pl: o.p }) })),
                { fmt: v => (v > 0 ? '+' : '−') + pc(Math.abs(v)) },
              ),
            ),
            fig(
              'Unluckiest players',
              '',
              bars(
                srt
                  .slice(-6)
                  .reverse()
                  .map(o => ({ n: pname(o.p), s: N(o.n) + ' packs', v: o.x, pre: pface(o.p, 26), go: () => set({ pl: o.p }) })),
                { fmt: v => (v > 0 ? '+' : '−') + pc(Math.abs(v)) },
              ),
            ),
          )
        : null,
      row(
        fig(
          'Big pulls over time',
          'Legendary, Mystic and Iconic',
          cols(
            lab(),
            [5, 6, 7].map((r, z) => ({ n: C.RAR[r], c: RC[r], v: H[z] })),
            { xt: full(), h: 230, onPick: i => pick({ ty: [T('pack'), T('pack_free')] }, i) },
          ),
        ),
        fig(
          'Rarity mix',
          'Share of the cards pulled in each period',
          cols(
            lab(),
            mix.map(m => ({ ...m, v: m.v.map((v, i) => (mt[i] ? (v / mt[i]) * 100 : 0)) })),
            { xt: full(), h: 230, fmt: v => pc(v, 1), axis: v => v + '%', max: 100 },
          ),
        ),
      ),
      fig(
        'Best packs',
        '',
        box(
          '',
          box(
            'tl',
            seg(
              OPT,
              ok,
              v => {
                LS.set('bpk', v);
                dl(v);
              },
              'Rank by',
            ),
          ),
          lb,
        ),
      ),
    ];
  },
  { need: 'FC' },
);

export { cardVal, packCards, packSheet };
