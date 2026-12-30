/* My Analytics: packs. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h, fig, line, cols, bars, calendar } from './charts.js';
import { realUrl, saleUrl, saleKind } from './links.js';
import { c2, T, D, h1, nb, lab, full, amt, pick, rateOf, notice, covered, P1, H2, btn, packName, passAt, season } from './kit.js';
import { txSheet } from './s-tx.js';
import { streak } from './s-swaps.js';
import { onReal } from './kit.js';
const { ctx, set, facts, tiles, lead, fold, parts, table, sheet, row, box, records, page, pc, d1, dt, pname, rar, pface, spn, RC } = A;
/* ---------- Packs ---------- */
/* Real signs some ratings (a pitcher's strikeout is negative). The card's rating is the size of the number, as the pools count it. */
const rating = k => Math.abs(A.CD.c.v[k]);
/* What one card is worth now, after Real's 10%. */
const cardVal = k => {
  const c = A.CD.c,
    r = rateOf(c.sp[k], c.se[k], c.p[k]);
  return r && rating(k) > 0 ? r * rating(k) * 0.9 : null;
};
const cardsOf = i => {
  const q = A.CD.packs.byTx.get(i);
  return q == null ? [] : A.CD.packs.cards[q];
};
/* Still his as far as anyone can tell: never sold or traded, and on a pass he holds now, which is what "What you hold is worth"
   counts everywhere. Real doesn't say which cards were quick sold, so a card on no pass he holds may be long gone. */
const isKept = k => {
  const X = D(),
    c = A.CD.c,
    p = c.h[k] && c.p[k] >= 0 && X.passes[X.pi.get(`${X.sports[c.sp[k]]}:${c.se[k]}:${X.players[c.p[k]][1]}`)];
  return !!p && !!p.own && p.rating > 0;
};
/* What a pack's cards have done since: sold for rax, still held, traded, or on no pass he holds now (lost). */
function outcome(i) {
  const X = D(),
    c = A.CD.c,
    o = { i, c: -amt(i), r: 0, top: 0, rar: 0, sold: 0, ns: 0, kept: 0, nk: 0, traded: 0, lost: 0 };
  for (const k of cardsOf(i)) {
    o.r += rating(k);
    o.top = Math.max(o.top, rating(k));
    o.rar = Math.max(o.rar, c.r[k]);
    const t = c.out[k];
    if (t >= 0) {
      if (X.g[t] < 0) {
        o.sold += amt(t);
        o.ns++;
      } else o.traded++;
    } else if (isKept(k)) {
      o.kept += cardVal(k) || 0;
      o.nk++;
    } else o.lost++;
  }
  o.back = o.sold + o.kept;
  o.net = o.back - o.c;
  return o;
}
/* The pack's full name, so two packs never both read "Pack". */
function packTitle(i) {
  const X = D(),
    sp = X.sp[i] >= 0 ? spn(X.sp[i]) : '';
  if (P1(i) >= 0) return `${pname(P1(i))} pack`;
  if (X.t[i] >= 0) return `${(X.teams[X.t[i]] || [])[2] || sp} team pack`;
  const said = X.d[i] >= 0 && /^(?:redeemed for|opened)\s+(?:an? )?(.+?)\s*pack$/i.exec(X.str[X.d[i]]);
  if (said) return `${said[1]} pack`;
  const kind = { general: 'general', sport: 'general', starter: 'starter', postseason: 'playoffs', yesterday: 'Yesterday', game: 'game' }[
    X.pt[i] >= 0 ? X.str[X.pt[i]] : ''
  ];
  return kind || sp ? [sp, kind, 'pack'].filter(Boolean).join(' ') : packName(i);
}
const who = k => pname(A.CD.c.p[k]) || (D().teams[A.CD.c.t[k]] || [])[2] || 'Card';
function packCards(q) {
  const c = A.CD.c,
    X = D(),
    l = [...A.CD.packs.cards[q]].sort((a, b) => c.r[b] - c.r[a] || rating(b) - rating(a));
  if (!l.length) return h("<p>Real sent no card list for this pack, so there's nothing to show.</p>");
  /* The card itself on Real, and where it was sold. Not on the view-only page: they show who has it now. */
  const seen = (k, t) =>
    A.RO
      ? ''
      : `<span class="rlk">${onReal(realUrl('card', c.id[k]), 'See card', who(k))}${t >= 0 ? onReal(saleUrl(X.u[t]), 'See ' + saleKind(X.u[t]), who(k)) : ''}</span>`;
  const fate = k => {
    const t = c.out[k];
    if (t >= 0)
      return `<button type="button" class="lk" data-t="${t}">${X.g[t] >= 0 ? 'Traded away' : `Sold for ${N(amt(t))} rax`}</button>${seen(k, t)}`;
    if (!isKept(k)) return `<small>Not on a pass you hold, maybe quick sold</small>${seen(k)}`;
    const v = cardVal(k);
    return `<small>Still yours${v ? `, worth about ${N(v)} rax` : ''}.${c.b[k] >= 0.5 ? ` Cost ${N(c.b[k])}.` : ''}</small>${seen(k)}`;
  };
  return h(
    `<ul class="pcl">${l
      .map(
        k =>
          `<li style="--c:${RC[c.r[k]]}">${pface(c.p[k], 34)}<span><b>${esc(who(k))}</b><small>${esc(c.lb[k] >= 0 ? X.str[c.lb[k]] : '')}</small></span><span class="pcr">${rar(c.r[k]) || '<small>General</small>'}<b>${d1(rating(k))}</b></span><span class="pco">${fate(k)}</span></li>`,
      )
      .join('')}</ul>`,
  );
}
/* One pack: what it cost, what came of it, and its cards. The full record is one tap further. */
function packSheet(i) {
  const X = D();
  A.loadC().then(() => {
    const o = outcome(i),
      q = A.CD.packs.byTx.get(i),
      has = cardsOf(i).length,
      body = h('<div class="txs pks"></div>'),
      more = h('<button type="button" class="bt">Full record</button>');
    body.append(
      h(`<p class="mu">${esc([season(i), dt(X.day[i])].filter(Boolean).join(', '))}</p>`),
      facts(
        [
          ['Cost', o.c ? `${N(o.c)} rax` : 'Free'],
          has && ['Total rating', d1(o.r)],
          o.ns && ['Cards sold for', `${N(o.sold)} rax`],
          o.nk && ['Cards you kept', `${N(o.kept)} rax`, { k: 'e', ex: 'value' }],
          o.traded && ['Cards traded away', N(o.traded)],
        ].filter(Boolean),
      ),
      h('<h3>Cards</h3>'),
      q == null || A.CD.packs.n[q] < 0 ? h("<p>Its cards haven't been read from Real.</p>") : packCards(q),
    );
    const d = sheet(esc(packTitle(i)), body, { foot: more });
    more.onclick = () => {
      d.close();
      txSheet(i);
    };
    body.addEventListener('click', e => {
      const t = e.target.closest('[data-t]');
      if (!t) return;
      d.close();
      txSheet(+t.dataset.t);
    });
  });
}
const packCell = i =>
  `<span class="pn">${P1(i) >= 0 ? pface(P1(i), 28) : ''}<span><b>${esc(packTitle(i))}</b><small>${esc([season(i), dt(D().day[i])].filter(Boolean).join(', '))}</small></span></span>`;
const signed = (v, f) => (Math.abs(v) < 0.05 ? '' : v > 0 ? '+' : '−') + f(Math.abs(v));

/* What each player pack should have held, from the share of each rarity in that player's pool. Worked out a card at a time,
   against the cards actually on file. Real's own card count is often short, so it only sets the rates. */
function expected() {
  const X = D(),
    PK = A.CD.packs,
    key = i => `${X.sp[i]}:${X.se[i]}:${P1(i)}`,
    m = new Map();
  PK.id.forEach((_, q) => {
    if (PK.e[q] && PK.n[q] > 0 && PK.er[q] > 0)
      m.set(
        key(PK.tx[q]),
        [...PK.e[q], PK.er[q]].map(v => v / PK.n[q]),
      );
  });
  return i => (PK.e[PK.byTx.get(i)] && cardsOf(i).length ? m.get(key(i)) : null);
}

const isPack = i => D().ty[i] === T('pack') || D().ty[i] === T('pack_free'),
  one = (n, of) => (!n || !of ? '' : of / n >= 1.5 ? `1 in ${N(of / n)} packs` : `${d1(n / of)} a pack`);
/* What a set of packs held: how many, how many have their cards on file, and the cards by rarity. */
function haul(ix) {
  const X = D(),
    c = A.CD.c,
    o = { packs: 0, free: 0, read: 0, cost: 0, n: 0, tot: Array(8).fill(0), cards: [] };
  for (const i of ix) {
    if (!isPack(i)) continue;
    o.packs++;
    o.cost -= amt(i);
    if (X.ty[i] === T('pack_free')) o.free++;
    const l = cardsOf(i);
    if (l.length) o.read++;
    for (const k of l) {
      o.n++;
      o.tot[c.r[k]]++;
      o.cards.push({ k, i });
    }
  }
  o.ic = o.tot[7];
  return o;
}
/* Pulls as a list, rarest first. Each opens its pack. */
const pullTable = (id, cards, o = {}) => {
  const X = D(),
    c = A.CD.c;
  return table(
    id,
    [
      {
        k: 'p',
        n: 'Card',
        l: 1,
        f: o =>
          `<span class="pn">${pface(c.p[o.k], 28)}<span><b>${esc(who(o.k))}</b><small>${esc(c.lb[o.k] >= 0 ? X.str[c.lb[o.k]] : '')}</small></span></span>`,
      },
      { k: 'y', n: 'Rarity', f: o => rar(c.r[o.k]) || 'General' },
      { k: 'r', n: 'Rating', f: o => d1(rating(o.k)), m: 1 },
      { k: 'd', n: 'Pulled', f: o => dt(X.day[o.i]) },
    ],
    C.top(cards, o => c.r[o.k] * 1000 + rating(o.k), o.top || 50),
    { n: 6, pn: 6, go: o => packSheet(o.i), ...o },
  );
};
/* How many of each rarity came out, and how many packs each took. Tap one to see the cards. */
function rarityBars(hl) {
  const c = A.CD.c;
  return bars(
    [7, 6, 5, 4, 3, 2, 1, 0]
      .filter(r => hl.tot[r])
      .map(r => ({
        n: C.RAR[r] || 'General',
        s: one(hl.tot[r], hl.read),
        v: hl.tot[r],
        c: RC[r],
        go: () =>
          sheet(
            `${N(hl.tot[r])} ${C.RAR[r] || 'General'} ${hl.tot[r] === 1 ? 'card' : 'cards'}`,
            pullTable(
              'hr',
              hl.cards.filter(o => c.r[o.k] === r),
              { top: 1e5, n: 25, pn: 25 },
            ),
          ),
      })),
    { xn: 'Rarity', vn: 'Cards', all: 1 },
  );
}
/* Packs and Iconics for each season of each sport. */
function seasonList(ix, id, o = {}) {
  const X = D(),
    m = new Map();
  let none = 0;
  for (const i of ix) {
    if (!isPack(i)) continue;
    if (X.sp[i] < 0 || !X.se[i]) {
      none++;
      continue;
    }
    const k = X.sp[i] + ':' + X.se[i];
    (m.get(k) || m.set(k, []).get(k)).push(i);
  }
  const rows = [...m]
      .map(([k, l]) => {
        const [sp, se] = k.split(':').map(Number);
        return { sp, se, ...haul(l) };
      })
      .sort((a, b) => b.se - a.se),
    t = table(
      id,
      [
        {
          k: 'n',
          n: 'Season',
          l: 1,
          f: r => `<span class="pn"><i class="sw big" style="--c:${A.sc(r.sp)}"></i><b>${esc(A.seasonOf(r.sp, r.se))}</b></span>`,
          v: r => A.seasonOf(r.sp, r.se),
        },
        { k: 'k', n: 'Packs', f: r => N(r.packs), v: r => r.packs },
        { k: 'c', n: 'Pack cost', f: r => N(r.cost), v: r => r.cost },
        { k: 'o', n: 'One every', f: r => (r.ic ? `${N(r.read / r.ic)} packs` : '–'), v: r => (r.ic ? r.read / r.ic : null) },
        { k: 'i', n: 'Iconics', f: r => N(r.ic), v: r => r.ic, m: 1 },
      ],
      rows,
      { sort: 'k', go: r => A.go(`sports/${r.sp}/${r.se}`), ...o },
    );
  return none ? [t, h(`<p class="gap">${N(none)} older packs have no season on record, so they aren't in this list.</p>`)] : [t];
}
function bestPacks(read) {
  const all = read.map(outcome),
    holder = h('<div></div>'),
    OPT = [
      ['r', 'Total rating', o => o.r],
      ['top', 'Best card', o => o.top],
      ['rar', 'Rarest card', o => o.rar * 1000 + o.top],
      ['net', 'Most rax ahead', o => (o.back ? o.net : null)],
      ['sold', 'Most sold', o => (o.ns ? o.sold : null)],
      ['kept', 'Kept cards worth most', o => (o.kept ? o.kept : null)],
      ['per', 'Back per rax spent', o => (o.c > 0 && o.back ? o.back / o.c : null)],
    ];
  let cur = A.LS.get('bpk', 'r');
  if (!OPT.some(x => x[0] === cur)) cur = 'r';
  const draw = () => {
    const f = OPT.find(x => x[0] === cur)[2],
      lead1 = { rar: 'top', per: 'per' }[cur] || cur,
      col = (k, n, fn, o = {}) => ({ k, n, f: fn, m: k === lead1 ? 1 : 0, ...o });
    holder.replaceChildren(
      table(
        'bp_' + cur,
        [
          { k: 'p', n: 'Pack', l: 1, f: o => packCell(o.i) },
          col('r', 'Rating', o => d1(o.r)),
          col('top', 'Best card', o => `${rar(o.rar)} ${d1(o.top)}`),
          col('c', 'Cost', o => (o.c ? N(o.c) : 'Free'), { hide: lead1 !== 'net' && lead1 !== 'per' }),
          col('sold', 'Sold for', o => (o.ns ? N(o.sold) : '–'), { hide: lead1 !== 'sold' && lead1 !== 'net' }),
          col('kept', 'Kept, est.', o => (o.kept ? N(o.kept) : '–'), { hide: lead1 !== 'kept' && lead1 !== 'net' }),
          col('net', 'Ahead, est.', o => (o.back ? `<span class="${A.tone(o.net)}">${A.sg(Math.round(o.net))}</span>` : '–'), {
            hide: lead1 !== 'net',
          }),
          col('per', 'Back per rax', o => (o.c > 0 && o.back ? d1(o.back / o.c) : '–'), { hide: lead1 !== 'per' }),
        ],
        C.top(all, f, 60),
        { n: 8, pn: 5, go: o => packSheet(o.i) },
      ),
    );
  };
  const pickBy = h(
    `<label class="sel by"><span class="vh">Rank packs by</span><select>${OPT.map(([v, n]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`,
  );
  pickBy.onchange = e => {
    cur = e.target.value;
    A.LS.set('bpk', cur);
    draw();
  };
  draw();
  return fig('Best packs', '', holder, { tools: [pickBy] });
}

page(
  'packs',
  () => {
    const X = D(),
      x = ctx(),
      c = A.CD.c,
      ix = x.ix.filter(isPack),
      read = ix.filter(i => cardsOf(i).length),
      P = { ty: [T('pack'), T('pack_free')] };
    if (!ix.length) return [h1('Packs'), lead('No packs were opened here. Try longer dates or fewer filters.')];
    const paid = ix.filter(i => X.ty[i] === T('pack')),
      cost = paid.reduce((a, i) => a - amt(i), 0),
      outs = read.map(outcome),
      sum = k => outs.reduce((a, o) => a + o[k], 0),
      readCost = sum('c'),
      sold = sum('sold'),
      kept = sum('kept'),
      back = sold + kept,
      nTraded = sum('traded'),
      nLost = sum('lost'),
      tr = sum('r'),
      missing = ix.length - read.length;
    // Luck: player packs with cards on file, against that player's own pool.
    const exp = expected(),
      lk = read
        .filter(i => exp(i))
        .sort((a, b) => a - b)
        .map(i => {
          const e = exp(i),
            l = cardsOf(i),
            golf = X.sports[X.sp[i]] === 'golf';
          return {
            i,
            golf,
            e,
            n: l.length,
            got: l.reduce((a, k) => a + rating(k), 0),
            exp: e[3] * l.length,
            hi: golf ? 0 : l.filter(k => c.r[k] >= 5).length,
            ehi: golf ? 0 : (e[0] + e[1] + e[2]) * l.length,
          };
        }),
      ranked = lk.filter(o => !o.golf),
      nGolf = lk.length - ranked.length,
      ps = ranked.flatMap(o => Array(o.n).fill(Math.min(1, o.e[0] + o.e[1] + o.e[2]))),
      all = C.luck(
        ps,
        ranked.reduce((a, o) => a + o.hi, 0),
      ),
      beat = all ? (all.pct > 99 ? 'more than 99' : all.pct < 1 ? 'fewer than 1' : String(Math.round(all.pct))) : null,
      eR = lk.reduce((a, o) => a + o.exp, 0),
      aR = lk.reduce((a, o) => a + o.got, 0),
      dR = eR ? (aR / eR - 1) * 100 : 0,
      liveN = lk.filter(o => {
        const p = passAt(o.i);
        return p != null && X.passes[p].live;
      }).length;

    let tabs = null;
    const hl = haul(ix);
    const nAll = outs.reduce((a, o) => a + cardsOf(o.i).length, 0),
      untold = nLost > nAll * 0.1, // too many cards with no known end to call it a loss
      share = readCost > 0 ? (back / readCost) * 100 : null,
      say = !read.length
        ? lead(`You opened <b>${N(ix.length)} packs</b>, but Real sent no card lists for them, so there are no results to show.`)
        : !readCost
          ? lead(`Your free packs have brought <b>${N(back)} rax</b> in cards sold or on passes you hold.`)
          : lead(
              back >= readCost
                ? `Your packs paid off. For every 100 rax spent, their cards have <b class="up">${N(share)} rax</b> in sales and estimated value, before anything your passes earned.`
                : untold
                  ? `For every 100 rax spent on packs, <b>at least ${N(share)} rax</b> came back in card sales and cards you hold. Real doesn't say what happened to ${N(nLost)} other cards, so it could be more.`
                  : `Your packs haven't paid off. For every 100 rax spent, their cards have <b class="dn">${N(share)} rax</b> in sales and estimated value, before anything your passes earned.`,
            ),
      key = read.length
        ? tiles([
            ['Packs opened', N(ix.length), { go: () => records(P), s: `${N(cost)} rax spent` }],
            ['Iconics pulled', N(hl.ic), { go: () => tabs._to(hl.ic ? 'pulls' : 'seasons'), s: one(hl.ic, hl.read) || 'none yet' }],
            ['Their cards sold for', N(sold), { s: `${N(sum('ns'))} cards` }],
            ['Cards you kept', N(kept), { k: 'e', ex: 'value', s: `${N(sum('nk'))} cards` }],
          ])
        : tiles([
            ['Packs opened', N(ix.length), { go: () => records(P) }],
            ['Rax spent', N(cost), { ex: 'spend' }],
          ]);

    /* ---- Results ---- */
    const numbers = () => {
      const rs = outs.map(o => o.r),
        day = new Map();
      for (const i of ix) day.set(X.day[i], (day.get(X.day[i]) || 0) + 1);
      const bd = C.top([...day], d => d[1], 1)[0],
        st = streak([...day.keys()]),
        bp = C.top(outs, o => o.r, 1)[0],
        wp = C.top(outs, o => -o.r, 1)[0],
        G = k => C.top(C.gather(ix, k), o => o.n, 1)[0],
        mp = G(i => P1(i)),
        ms = G(i => X.sp[i]),
        me = G(i => (X.sp[i] >= 0 ? X.sp[i] + ':' + X.se[i] : -1)),
        oth = ix.filter(i => P1(i) < 0 && X.t[i] < 0).length,
        team = ix.filter(i => X.t[i] >= 0 && P1(i) < 0).length,
        cp = read.filter(i => X.ty[i] === T('pack')).reduce((a, i) => a - amt(i), 0),
        link = o => (o ? { s: esc(packTitle(o.i)), go: () => packSheet(o.i) } : {});
      return row(
        box(
          'col',
          H2('Packs'),
          facts([
            ['Packs opened', N(ix.length), { go: () => records(P) }],
            ['Paid packs', N(paid.length)],
            ['Free packs', N(ix.length - paid.length), { go: () => records({ ty: [T('pack_free')] }) }],
            ['Rax spent', N(cost), { ex: 'spend' }],
            ['Average cost', paid.length ? N(cost / paid.length) : '–'],
            ['Player packs', N(ix.length - oth - team), { s: `${N(team)} team, ${N(oth)} other` }],
          ]),
        ),
        box(
          'col',
          H2('Cards'),
          facts([
            ['Cards pulled', N(read.reduce((a, i) => a + cardsOf(i).length, 0))],
            ['Total rating', d1(tr)],
            ['Average rating a pack', d1(C.avg(rs))],
            ['Middle rating a pack', d1(C.med(rs))],
            ['Rax per rating point', tr > 0 ? d1(cp / tr) : '–'],
            ['Cards traded away', N(nTraded)],
            ['Cards not tracked further', N(nLost), { s: 'on no pass you hold, maybe quick sold' }],
          ]),
        ),
        box(
          'col',
          H2('Best and busiest'),
          facts([
            ['Best pack', bp ? d1(bp.r) + ' rating' : '–', link(bp)],
            ['Weakest pack', wp ? d1(wp.r) + ' rating' : '–', link(wp)],
            ['Most opened player', mp ? esc(pname(mp.k)) : '–', mp ? { s: N(mp.n) + ' packs', go: () => set({ pl: mp.k }) } : {}],
            ['Most opened sport', ms ? spn(ms.k) : '–', { s: ms ? N(ms.n) + ' packs' : '' }],
            [
              'Most opened season',
              me ? (([s, y]) => `${C.seasonName(X.sports[s], +y)} ${spn(+s)}`)(me.k.split(':')) : '–',
              { s: me ? N(me.n) + ' packs' : '' },
            ],
            ['Most in a day', bd ? N(bd[1]) : '–', bd ? { s: dt(bd[0]), go: () => records(P, [bd[0], bd[0]]) } : {}],
            ['Longest daily streak', st[0] ? N(st[0]) + (st[0] === 1 ? ' day' : ' days') : '–', { s: st[1] ? 'to ' + dt(st[1]) : '' }],
          ]),
        ),
      );
    };
    const results = () => [
      read.length ? bestPacks(read) : null,
      box(
        'folds',
        fold('pk_all', 'All the numbers', numbers, { note: 'Counts, averages, best and busiest' }),
        fold(
          'pk_cal',
          'Every day',
          () => {
            const day = new Map();
            for (const i of ix) day.set(X.day[i], (day.get(X.day[i]) || 0) + 1);
            return fig(
              'Packs by day',
              'Brighter means more packs. Tap a day to see them.',
              calendar(x.R.a, x.R.b, day, { wday: C.wday, iso: C.iso, unit: 'Packs', go: d => records(P, [d, d]), label: 'Packs by day' }),
            );
          },
          { note: 'A calendar of the packs you opened' },
        ),
      ),
      box(
        '',
        btn(`See all ${N(ix.length)} packs`, () => records(P), A.PH.matches ? 'wd' : ''),
      ),
    ];

    /* ---- Luck ---- */
    const luckPart = () => {
      if (!lk.length) return h('<p class="nil">Luck needs player packs with their cards on file.</p>');
      const L = [5, 6, 7].map((r, z) => ({
        r,
        got: ranked.reduce((a, o) => a + cardsOf(o.i).filter(k => c.r[k] === r).length, 0),
        exp: ranked.reduce((a, o) => a + o.e[z] * o.n, 0),
      }));
      const byP = C.gather(lk, o => P1(o.i))
          .filter(o => o.n >= 5)
          .map(o => ({ p: o.k, n: o.n, x: o.l.reduce((a, q) => a + q.got - q.exp, 0) / o.n })),
        list = (title, sub, l) =>
          l.length
            ? fig(
                title,
                sub,
                bars(
                  l.map(o => ({
                    n: pname(o.p),
                    s: N(o.n) + ' packs',
                    v: o.x,
                    c: 'var(--up)',
                    pre: pface(o.p, 26),
                    go: () => set({ pl: o.p }),
                  })),
                  { fmt: v => signed(v, d1), vn: 'Rating a pack' },
                ),
              )
            : null;
      return [
        h(
          `<div class="pks-lk">${beat ? `<p class="lkb">On Legendary or better cards you were luckier than about <b>${beat} in 100</b> people opening the same packs.</p>` : '<p class="lkb">These are all golf packs, so there is no Legendary comparison.</p>'}<table class="tb"><thead><tr><th scope="col" class="l">Pulled</th><th scope="col">Expected</th><th scope="col">You got</th></tr></thead><tbody>${L.map(o => `<tr><td class="l">${rar(o.r)}</td><td>${d1(o.exp)}</td><td>${N(o.got)}</td></tr>`).join('')}<tr class="tot"><td class="l">All three</td><td>${d1(L.reduce((a, o) => a + o.exp, 0))}</td><td>${N(L.reduce((a, o) => a + o.got, 0))}</td></tr><tr class="tot"><td class="l">Total rating</td><td>${N(eR)}</td><td>${N(aR)}</td></tr></tbody></table><p>Your total rating is <b>${Math.abs(dR).toFixed(1)}% ${dR >= 0 ? 'above' : 'below'}</b> what these packs hold on average.</p><p class="mu">This is an estimate from ${N(lk.length)} player packs, using each player's pool as it is now${liveN ? ` (${N(liveN)} packs are from seasons still running)` : ''}. General and team packs aren't counted.${nGolf ? ' Golf is left out of the rarity count because its pools lack reliable rarities.' : ''}</p></div>`,
        ),
        box(
          'folds',
          byP.length
            ? fold(
                'pk_lpl',
                'Luckiest and unluckiest players',
                () =>
                  row(
                    list(
                      'Luckiest players',
                      "Rating a pack above his pool's average, 5 packs or more",
                      C.top(
                        byP.filter(o => o.x > 0),
                        o => o.x,
                        5,
                      ),
                    ),
                    list(
                      'Unluckiest players',
                      'Rating a pack below average',
                      C.top(
                        byP.filter(o => o.x < 0),
                        o => -o.x,
                        5,
                      ),
                    ),
                  ),
                { note: 'Which players treated you best and worst' },
              )
            : null,
          ranked.length
            ? fold(
                'pk_lch',
                'Luck over time',
                () => {
                  const at = new Map(ranked.map(o => [o.i, o])),
                    s = k =>
                      C.cum(
                        C.series(
                          X,
                          ranked.map(o => o.i),
                          nb(),
                          i => at.get(i)[k],
                        ),
                      );
                  return fig(
                    'Legendary or better',
                    'Added up, expected against what you got',
                    line(
                      lab(),
                      [
                        { n: 'Expected', c: 'var(--fld)', v: s('ehi'), dash: 1 },
                        { n: 'Got', c: c2, v: s('hi') },
                      ],
                      { xt: full(), h: 250, fmt: d1, label: 'Legendary or better, expected and actual' },
                    ),
                  );
                },
                { note: 'Expected against what you got' },
              )
            : null,
        ),
      ];
    };

    /* ---- Pulls ---- */
    const pulls = () => {
      if (!read.length) return h('<p class="nil">No card lists for these packs.</p>');
      const zero = () => Array(8).fill(0),
        tot = zero(),
        inP = zero(),
        dry = zero(),
        run = zero(),
        spent = zero(),
        worst = zero(),
        val = zero(),
        first = Array(8).fill(null),
        last = Array(8).fill(null),
        best = Array(8).fill(null),
        cards = [];
      // In the order they were opened.
      for (const i of [...read].sort((a, b) => X.at[a] - X.at[b])) {
        const seen = new Set();
        for (const k of cardsOf(i)) {
          const r = c.r[k];
          cards.push({ k, i });
          tot[r]++;
          seen.add(r);
          val[r] += cardVal(k) || 0;
          if (best[r] == null || rating(k) > rating(best[r])) best[r] = k;
        }
        for (let r = 1; r < 8; r++)
          if (seen.has(r)) {
            inP[r]++;
            last[r] = i;
            first[r] = first[r] ?? i;
            dry[r] = Math.max(dry[r], run[r]);
            worst[r] = Math.max(worst[r], spent[r]);
            run[r] = spent[r] = 0;
          } else {
            run[r]++;
            spent[r] -= amt(i);
          }
      }
      const nc = cards.length,
        rr = [7, 6, 5, 4, 3, 2, 1, 0]
          .filter(r => tot[r])
          .map(r => ({
            r,
            n: tot[r],
            p: (tot[r] / nc) * 100,
            q: (inP[r] / read.length) * 100,
            a: inP[r] ? read.length / inP[r] : null,
            d: Math.max(dry[r], run[r]),
            now: run[r],
            l: last[r],
            f: first[r],
            b: best[r],
            v: val[r],
            w: Math.max(worst[r], spent[r]),
          })),
        share = p => pc(p, p < 1 ? 2 : 1),
        day = i => (i == null ? '–' : dt(X.day[i])),
        bk = nb(),
        per = r => C.series(X, read, bk, i => cardsOf(i).filter(k => c.r[k] === r).length),
        mix = [1, 2, 3, 4, 5, 6, 7].map(r => ({ n: C.RAR[r], c: RC[r], v: per(r) })),
        mt = bk.map((_, i) => mix.reduce((a, m) => a + m.v[i], 0));
      return [
        fig(
          'How rare your cards were',
          `Share of ${N(nc)} cards pulled`,
          bars(
            rr.map(o => ({ n: C.RAR[o.r], s: `${N(o.n)} pulled, ${one(o.n, read.length)}`, v: o.p, c: RC[o.r] })),
            { fmt: share, xn: 'Rarity', vn: 'Share %', all: 1 },
          ),
        ),
        fig('Your biggest pulls', 'Rarest first, then highest rating. Tap one to see its pack.', pullTable('bc', cards)),
        box(
          'folds',
          fold(
            'pk_rar',
            'Waits for each rarity',
            () =>
              table(
                'rr',
                [
                  { k: 'r', n: 'Rarity', l: 1, f: o => rar(o.r) || 'General', v: o => o.r },
                  { k: 'now', n: 'Packs since last', f: o => N(o.now), v: o => o.now, m: 1 },
                  { k: 'n', n: 'Pulled', f: o => N(o.n), v: o => o.n, hide: 1 },
                  { k: 'p', n: 'Of all cards', f: o => share(o.p), v: o => o.p, hide: 1 },
                  { k: 'q', n: 'Packs with one', f: o => pc(o.q, 1), v: o => o.q, hide: 1 },
                  { k: 'a', n: 'Usual wait in packs', f: o => d1(o.a), v: o => o.a },
                  { k: 'd', n: 'Longest wait', f: o => N(o.d), v: o => o.d },
                  { k: 'w', n: 'Most rax without one', f: o => N(o.w), v: o => o.w, hide: 1 },
                  { k: 'l', n: 'Latest', f: o => day(o.l), v: o => (o.l == null ? null : X.day[o.l]) },
                  { k: 'f', n: 'First', f: o => day(o.f), v: o => (o.f == null ? null : X.day[o.f]), hide: 1 },
                  { k: 'b', n: 'Best rating', f: o => `${d1(rating(o.b))} <small>${esc(who(o.b))}</small>`, v: o => rating(o.b), hide: 1 },
                  { k: 'v', n: 'Worth now, est.', f: o => N(o.v), v: o => o.v, hide: 1 },
                ],
                rr.filter(o => o.r),
                {},
              ),
            { note: 'How long between them, and the best of each' },
          ),
          fold(
            'pk_time',
            'Rarity over time',
            () =>
              row(
                fig(
                  'Big pulls over time',
                  'Legendary, Mystic and Iconic',
                  cols(
                    lab(),
                    [5, 6, 7].map(r => mix[r - 1]),
                    { xt: full(), h: 230, onPick: i => pick(P, i) },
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
            { note: 'Big pulls and the mix, by period' },
          ),
        ),
      ];
    };

    tabs = parts(
      'packs',
      [
        ['results', 'Results', results],
        ['seasons', 'By season', () => [h('<p class="mu">Tap a season for its cards, players and profit.</p>'), ...seasonList(ix, 'pks')]],
        ['luck', 'Luck', luckPart],
        ['pulls', 'Pulls', pulls],
      ],
      'Parts of Packs',
    );
    const gap = [
      missing && read.length ? `${N(missing)} of ${N(ix.length)} packs have no card list from Real, so results, luck and pulls leave them out.` : '',
      nTraded ? `Cards you traded away (${N(nTraded)}) aren't counted as money back.` : '',
      nLost
        ? `Another ${N(nLost)} cards are on no pass you hold now. Many were quick sold, but Real doesn't say which, so they count as nothing back.`
        : '',
    ]
      .filter(Boolean)
      .join(' ');
    return [h1('Packs'), say, key, tabs, gap ? h(`<p class="gap">${gap}</p>`) : null, covered().done ? null : notice()];
  },
  { need: 'FC' },
);

export { cardVal, packCards, packSheet, packTitle, haul, rarityBars, pullTable, seasonList, isPack, one };
