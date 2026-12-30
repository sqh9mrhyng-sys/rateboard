/* My Analytics: players. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h, fig, line, cols, donut, scatter } from './charts.js';
import { c1, c2, c3, c4, T, D, F, money, h1, lab, full, earnSer, bySeg, PASS, NF, btn } from './kit.js';
import { txList } from './s-tx.js';
const {
  S,
  ctx,
  facts,
  tiles,
  lead,
  fold,
  table,
  seg,
  row,
  box,
  sheet,
  go,
  page,
  sg,
  tone,
  pc,
  d1,
  dt,
  rar,
  passface,
  RC,
  xlab,
  xfull,
  LS,
  PH,
  toast,
  $,
} = A;
/* ---------- The list ---------- */
const cmpS = new Set(); /* passes picked to compare, by key */
const NAMES = o => `${o.p.name} ${o.p.tn || ''}`.toLowerCase();
const pcols = () => [
  { k: 'p', n: 'Pass', l: 1, f: o => PASS(o.p), v: o => o.p.name },
  {
    k: 'r',
    n: 'Rarity',
    l: 1,
    f: o => (o.p.own ? rar(o.p.rar) || '<span class="mu">General</span>' : '<span class="mu">Not held</span>'),
    v: o => (o.p.own ? (o.p.rar || 0) * 1e6 + (o.p.rating || 0) : -1),
    hide: 1,
  },
  /* Real only gives a rating for passes you hold; for the rest it would be left-over sums. */
  { k: 'rt', n: 'Rating', f: o => (o.p.own ? d1(o.p.rating) : '–'), v: o => (o.p.own ? o.p.rating : null), hide: 1 },
  { k: 'i', n: 'Invested', f: o => N(o.inv), v: o => o.inv, t: 'What the pass cost you, after swaps moved costs' },
  { k: 'e', n: 'Earned', f: o => N(o.earn), v: o => o.earn },
  { k: 's', n: 'Sold for', f: o => N(o.sale), v: o => o.sale, hide: 1 },
  { k: 'd', n: 'Profit', f: o => money(o.profit), v: o => o.profit },
  { k: 'x', n: 'Return', f: o => `<span class="${tone(o.roi)}">${pc(o.roi)}</span>`, v: o => o.roi, hide: 1 },
  { k: 'v', n: 'Worth now, est.', f: o => (o.val ? N(o.val) : '–'), v: o => o.val, hide: 1 },
];
const open = (p, all) => go('players/' + encodeURIComponent(p.k) + (all ? '/all' : ''));
let kept = null /* the list as you left it, for Back */,
  fromList = 0;
function list() {
  const x = ctx();
  if (kept && kept.x === x) return kept.els;
  let mode = LS.get('plm', 'pass'),
    q = '',
    picking = 0,
    tb = null;
  const L = [...x.pass().values()].filter(o => o.inv || o.earn || o.sale || o.p.own),
    career = () =>
      C.gather(L, o => (o.p.p >= 0 ? o.p.p : o.p.t >= 0 ? 't' + o.p.t : 'x' + o.p.i)).map(g => {
        const s = C.sumPass(g.l),
          a = g.l.sort((m, n) => n.p.se - m.p.se);
        return { ...s, p: { ...a[0].p, sn2: g.n > 1 ? `${g.n} seasons` : a[0].p.sn2 }, k: a[0].p, many: g.n > 1 };
      }),
    holder = h('<div class="plist"></div>'),
    cb = btn('Compare', () => (PH.matches && !picking ? pick(1) : compare())),
    foot = h('<div class="cmpb" role="status" hidden><span></span></div>'),
    yes = btn('Compare', compare, 'pri'),
    no = btn('Cancel', () => pick(0));
  foot.append(no, yes);
  const up = () => {
      const ph = PH.matches;
      cb.hidden = mode !== 'pass' || (ph ? !!picking || L.length < 2 : cmpS.size < 2);
      cb.textContent = ph ? 'Compare players' : `Compare ${cmpS.size}`;
      foot.hidden = !ph || !picking;
      $('span', foot).textContent = cmpS.size ? `${cmpS.size} of 4 picked` : 'Tap 2 to 4 players';
      yes.disabled = cmpS.size < 2;
    },
    flip = p => {
      if (cmpS.has(p.k)) cmpS.delete(p.k);
      else if (cmpS.size >= 4) return toast('Four at most. Take one off first.', 1);
      else cmpS.add(p.k);
      up();
    },
    draw = () => {
      const one = mode === 'pass',
        l = (one ? L : career()).filter(o => !q || NAMES(o).includes(q));
      let c = pcols();
      if (!one) c = c.filter(z => z.k !== 'r' && z.k !== 'rt'); // these belong to one season
      if (picking)
        c[0].f = o =>
          `<span class="pkd"><i class="tick${cmpS.has(o.p.k) ? ' on' : ''}" aria-hidden="true"></i>${cmpS.has(o.p.k) ? '<span class="vh">Picked: </span>' : ''}${PASS(o.p)}</span>`;
      else if (one && !PH.matches)
        c.push({
          k: 'c',
          n: 'Compare',
          f: o =>
            `<input type="checkbox" data-k="${esc(o.p.k)}" aria-label="Compare ${esc(o.p.name)} ${esc(o.p.sn2)}"${cmpS.has(o.p.k) ? ' checked' : ''}>`,
        });
      tb = table('pl', c, l, {
        sort: 'i',
        n: 40,
        nil: q ? 'No player matches that search.' : 'No passes for these filters.',
        go: o => {
          if (picking) {
            const at = document.activeElement.closest('[data-r]');
            flip(o.p);
            tb._redraw();
            const b = at && $(`[data-r="${at.dataset.r}"] .cdt`, holder);
            if (b) b.focus({ preventScroll: true });
          } else {
            fromList = 1;
            open(o.k || o.p, o.many);
          }
        },
      });
      holder.replaceChildren(tb);
    },
    pick = v => {
      picking = v;
      cmpS.clear();
      draw();
      up();
    };
  draw();
  up();
  PH.addEventListener('change', () => {
    if (kept && kept.x === x) {
      picking = 0;
      draw();
      up();
    }
  });
  holder.addEventListener('change', e => {
    const k = e.target.dataset.k;
    if (!k) return;
    flip({ k });
    e.target.checked = cmpS.has(k);
  });
  const se = h('<input type="search" class="inp" placeholder="Search players" aria-label="Search players" autocomplete="off" spellcheck="false">');
  se.oninput = () => {
    q = se.value.trim().toLowerCase();
    draw();
  };
  const s = C.sumPass(L),
    paid = L.filter(o => o.inv > 0),
    w = paid.filter(o => o.profit > 0).length,
    n = paid.length,
    none = paid.filter(o => !(o.earn + o.sale > 0)).length,
    per = x.all ? '' : ' in these dates',
    ok = D().full;
  const els = [
    h1('Players'),
    lead(
      !L.length
        ? 'No passes for these filters.'
        : !n
          ? `You put nothing into passes${per}.${s.earn > 0 ? ` They earned <b>${N(s.earn)} rax</b>.` : ''}`
          : ok
            ? `<b>${N(w)} of ${N(n)}</b> passes you put rax into ${w === 1 ? 'has' : 'have'} paid for ${w === 1 ? 'itself' : 'themselves'}${per}, or ${pc((w / n) * 100)}.`
            : `You put rax into <b>${N(n)}</b> passes${per}.`,
    ),
    L.length
      ? tiles([
          ['Invested', N(s.inv), { ex: 'alloc' }],
          ['Profit', sg(s.profit), { c: tone(s.profit), go: () => sums('Profit', s) }],
        ])
      : null,
    L.length
      ? box(
          'pltl',
          se,
          seg(
            [
              ['pass', 'Each season'],
              ['player', 'Whole career'],
            ],
            mode,
            v => {
              mode = v;
              LS.set('plm', v);
              if (picking) return pick(0);
              draw();
              up();
            },
            'Group by',
          ),
          cb,
        )
      : null,
    L.length ? holder : null,
    foot,
    L.length
      ? box(
          'folds',
          fold(
            'pl_dots',
            'Which ones paid off',
            () =>
              fig(
                'Rax in against rax back',
                `One dot a pass. Green dots above the line have paid for themselves. Each step on the scale is ten times the last.${none ? ` ${N(none)} with nothing back yet ${none === 1 ? "isn't" : "aren't"} shown.` : ''}`,
                scatter(
                  paid.map(o => ({ n: `${o.p.name}, ${o.p.sn2} ${C.SPN[o.p.sport]}`, x: o.inv, y: o.earn + Math.max(0, o.sale), o })),
                  { yn: 'Earned and sold', label: 'What each pass cost against what it brought back', go: p => open(p.o.p) },
                ),
              ),
            { note: 'Every pass on one chart' },
          ),
          fold(
            'pl_sum',
            'All passes added up',
            () =>
              facts([
                ['Invested', N(s.inv), { ex: 'alloc' }],
                ['Earned', N(s.earn), { ex: x.all ? 'life' : 'est' }],
                ['Sold for', N(s.sale), { go: () => sums('Sold for', s) }],
                ['Profit', sg(s.profit), { c: tone(s.profit) }],
                ['Paid off', n && ok ? pc((w / n) * 100) : '–', { s: ok ? `${N(w)} of ${N(n)}` : NF }],
                ['Worth now', N(s.val), { k: 'e', ex: 'value' }],
              ]),
            { note: 'Invested, earned, sales and value' },
          ),
        )
      : null,
  ].filter(Boolean);
  kept = { x, els };
  return els;
}
/* How a profit adds up. */
const sums = (t, s) =>
  sheet(
    t,
    `<p>What the pass earned and what sales brought in, less what it cost. Swaps move a card's cost to the player you got for it.</p><table class="tb mini"><tr><td class="l">Earned</td><td>${N(s.earn)}</td></tr><tr><td class="l">Sold for</td><td>${sg(s.sale)}</td></tr><tr><td class="l">Invested</td><td>−${N(s.inv)}</td></tr><tr class="tot"><td class="l">Profit</td><td>${sg(s.profit)}</td></tr></table>`,
  );
page('players', (id, all) => (id ? player(id, all === 'all') : list()), { need: 'F' });

/* ---------- Rating on record ----------
   A lot of several cards whose cards were never read carries the whole lot's rating on every one of them. Here a lot counts once.
   Some cards leave with no record, so the running figure is only used where it ends at the rating Real shows. */
const fixed = new WeakMap();
function clean() {
  const f = F();
  if (fixed.has(f)) return fixed.get(f);
  const X = D(),
    fl = f.fl,
    n = fl.k.length,
    r = Float64Array.from(fl.r, v => v || 0),
    tr = new Set(['buy_auction', 'buy_offer', 'sell_auction', 'sell_offer'].map(T)),
    c = new Map(),
    tied = new Set(),
    whole = q => r[q] && tr.has(X.ty[fl.i[q]]) && Math.abs(Math.abs(r[q]) - Math.abs(X.r[fl.i[q]])) < 0.011,
    key = q => `${fl.k[q]}|${fl.i[q]}|${r[q] > 0}`,
    hit = [];
  for (let q = 0; q < n; q++) {
    tied.add(fl.i[q]);
    if (!whole(q)) continue;
    hit.push(q);
    c.set(key(q), (c.get(key(q)) || 0) + 1);
  }
  const by = hit.map(q => c.get(key(q)));
  hit.forEach((q, i) => (r[q] /= by[i]));
  const o = { r, tied };
  fixed.set(f, o);
  return o;
}
/* Rating gained on some passes between two days, by how the cards came. */
function gained(ks, a, b) {
  const X = D(),
    { fl, fk } = F(),
    { r } = clean(),
    o = { pack: 0, buy: 0, swapIn: 0, in160: 0, all: 0 };
  for (let q = 0; q < fl.k.length; q++) {
    if (!(r[q] > 0) || !ks.has(fl.k[q])) continue;
    const d = X.day[fl.i[q]],
      n = fk[fl.f[q]];
    if (d < a || d > b || !(n in o)) continue;
    o[n] += r[q];
    o.all += r[q];
  }
  return o;
}
/* The rating day by day, or null where the records don't add up to it. */
function ratingRun(P) {
  const X = D(),
    { fl } = F(),
    { r } = clean(),
    at = new Map(P.map(p => [p.i, 0])),
    out = [];
  let s = 0,
    top = 0;
  for (let q = 0; q < fl.k.length; q++) {
    if (!r[q] || !at.has(fl.k[q])) continue;
    at.set(fl.k[q], at.get(fl.k[q]) + r[q]);
    s += r[q];
    top = Math.max(top, s);
    out.push([X.day[fl.i[q]], s]);
  }
  const ok = out.length && P.every(p => Math.abs(at.get(p.i) - (p.own ? p.rating || 0 : 0)) <= Math.max(2, (p.own ? p.rating || 0 : 0) * 0.02));
  return ok ? { out, top: Math.max(top, P.length === 1 ? P[0].rating * +!!P[0].own || 0 : 0) } : null;
}
const inCost = o => o.pack + o.buy + o.swapIn + o.in160;

/* ---------- Two to four side by side ---------- */
function compare() {
  const x = ctx(),
    l = [...cmpS].map(k => D().passes[D().pi.get(k)]).filter(Boolean);
  if (l.length < 2) return;
  const M = x.pass(),
    o = l.map(p => M.get(p.i) || { inv: 0, pack: 0, buy: 0, swapIn: 0, in160: 0, earn: 0, sale: 0, profit: 0, roi: null, p }),
    g = l.map(p => gained(new Set([p.i]), x.R.a, x.R.b)),
    cs = [c1, c2, c3, c4],
    nm = p => p.name + (l.filter(z => z.name === p.name).length > 1 ? ' ' + p.sn2 : ''),
    best = C.top(
      o.filter(q => isFinite(q.profit)),
      q => q.profit,
      1,
    )[0],
    ser = l.map(p => C.cum(earnSer(p))),
    R1 = (n, f) => `<tr role="row"><th role="rowheader" scope="row">${n}</th>${o.map((q, i) => `<td role="cell">${f(q, i)}</td>`).join('')}</tr>`;
  sheet(
    'Compare',
    box(
      'cmpw',
      lead(
        best && D().full
          ? best.profit > 0
            ? `<b>${esc(nm(best.p))}</b> has done best, <b class="up">${N(best.profit)} rax ahead</b>.`
            : `None has paid off${x.all ? ' yet' : ' in these dates'}. <b>${esc(nm(best.p))}</b> is closest, <b class="dn">${N(-best.profit)} rax behind</b>.`
          : 'Side by side.',
      ),
      h(
        `<table class="cmp2" role="table" style="--n:${l.length}"><thead role="rowgroup"><tr role="row"><td role="cell"></td>${l.map((p, i) => `<th role="columnheader" scope="col">${passface(p, 44)}<b>${esc(p.name)}</b><small><i class="sw" style="--c:${cs[i]}"></i>${esc(p.sn2)} ${C.SPN[p.sport]}</small></th>`).join('')}</tr></thead><tbody role="rowgroup">${R1('Profit', q => money(q.profit))}${R1('Invested', q => N(q.inv))}${R1('Earned', q => N(q.earn))}${R1('Sold for', q => N(q.sale))}${R1('Return', q => pc(q.roi))}${R1('Worth now, est.', q => (q.p.val ? N(q.p.val) : '–'))}${R1('Rarity', q => (q.p.own ? rar(q.p.rar) || 'General' : 'Not held'))}${R1('Rating', q => (q.p.own ? d1(q.p.rating) : '–'))}${R1('Rax per rating point', (q, i) => (g[i].all > 0 ? d1(inCost(q) / g[i].all) : '–'))}</tbody></table>`,
      ),
      ser.some(v => v[v.length - 1] > 0)
        ? fig(
            'Earned, added up',
            '',
            line(
              lab(),
              l.map((p, i) => ({ n: nm(p), c: cs[i], v: ser[i] })),
              { xt: full(), h: 240 },
            ),
            { nofull: 1 },
          )
        : null,
    ),
    { wide: 1 },
  );
}

/* ---------- One player ---------- */
const WORDS = p =>
  p.team
    ? ['it', 'its', 'it']
    : ['wnba', 'ncaaw'].includes(p.sport)
      ? ['she', 'her', 'her']
      : ['ufc', 'tennis'].includes(p.sport)
        ? ['they', 'their', 'them']
        : ['he', 'his', 'him'];
const back = end => {
  const a = h(
    `<a class="pbk${end ? ' end' : ''}" href="#players"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12 5-5 5 5 5"/></svg>${end ? 'Back to all players' : 'All players'}</a>`,
  );
  // Straight from the list: go back to the same spot in it.
  a.onclick = e => {
    if (!fromList || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    e.stopPropagation();
    fromList = 0;
    history.back();
  };
  return a;
};
function player(id, every) {
  const p0 = D().passes[D().pi.get(id)];
  if (!p0) return [back(), h1('Player not found')];
  const sibs = D()
    .passes.filter(q => q === p0 || (p0.p >= 0 ? q.p === p0.p : p0.t >= 0 && q.team && q.t === p0.t))
    .sort((a, b) => b.se - a.se);
  let sel = every && sibs.length > 1 ? 'all' : id;
  const root = h('<div class="stack plr"></div>');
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
      own = P.some(q => q.own),
      [, his, him] = WORDS(p),
      His = his[0].toUpperCase() + his.slice(1),
      per = x.all ? '' : ' in these dates',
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
      heldD = own && isFinite(made) ? Math.max(1, X.today - X.dayOf(made)) : null,
      inD = heldD ? Math.min(heldD, x.R.len) : null,
      life = P.reduce((a, q) => a + (q.earned || 0), 0),
      val = P.reduce((a, q) => a + (q.val || 0), 0),
      kinds = k => new Set(rel.filter(i => X.g[i] >= 0 && X.groups[X.g[i]].kind === k && X.cf[i] >= 2).map(i => X.g[i])).size,
      packs = rel.filter(i => X.ty[i] === T('pack') && (team ? 1 : X.p[i] >= 0)),
      days = P.flatMap(q => F().d[q.k] || []).sort((a, b) => a[0] - b[0]),
      // Real gives some earnings only as a total for the pass, with no day.
      dated = days.reduce((a, d) => a + d[1], 0),
      loose = Math.max(0, life - dated),
      most = life <= 0 || dated >= life * 0.9,
      rec30 = days.filter(d => d[0] > X.today - 30).reduce((a, d) => a + d[1], 0) / 30,
      left = X.full ? s.inv - s.earn - s.sale : NaN,
      dl = x.all && most && left > 0 && rec30 > 0 ? left / rec30 : null,
      // Won at auction, but the card itself isn't on record, so its cost is on no pass.
      off = rel.filter(i => X.role[i] === C.SPEND && X.g[i] < 0 && !clean().tied.has(i)).reduce((a, i) => a - X.a[i], 0),
      gn = gained(ks, x.R.a, x.R.b),
      run = ratingRun(P);
    // Timeline: what's gone in, what's come out, and when the rarity stepped up.
    const st0 = [rel.length ? X.day[rel[0]] : null, days.length ? days[0][0] : null].filter(d => d != null && d <= x.R.b),
      a0 = Math.max(x.R.a, st0.length ? Math.min(...st0) : x.R.a),
      by = S.by || C.bucketOf(x.R.b - a0 + 1),
      bk = C.buckets(a0, x.R.b, by),
      iv = new Float64Array(bk.length),
      bak = new Float64Array(bk.length),
      ern = new Float64Array(bk.length),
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
        if (d > x.R.b || d < a0) continue;
        const b = at(d),
          f = F().fk[fl.f[q]],
          v = fl.v[q];
        if (f === 'swapOut') iv[b] -= v;
        else if (f === 'sale') bak[b] += v;
        else if (f !== 'direct' && f !== 'real') iv[b] += v;
      }
    for (const d of days)
      if (d[0] >= a0 && d[0] <= x.R.b) {
        ern[at(d[0])] += d[1];
        bak[at(d[0])] += d[1];
      }
    const ci = C.cum(iv),
      cb = C.cum(bak);
    let be = -1;
    if (most) for (let i = ci.length - 1; i >= 0 && ci[i] > 0 && cb[i] >= ci[i]; i--) be = i;
    const marks = [];
    if (run && one && !p.team) {
      const lv = F().lv[p.sport] || [],
        of = r => lv.reduce((a, l, i) => (r >= l[2] ? i : a), -1),
        m = new Map();
      let hi = -1;
      for (const [d, r] of run.out) {
        const n = of(r);
        if (n > hi) {
          hi = n;
          if (d >= a0 && d <= x.R.b) m.set(at(d), n);
        }
      }
      for (const [i, n] of m) marks.push({ i, t: `Reached ${lv[n][0]}`, c: RC[lv[n][3]] });
    }
    const xl = bk.map(b => xlab(b, by)),
      xf = bk.map(b => xfull(b, by)),
      pk = i => {
        A.records({ pl: p.p, tm: team ? p.t : -1, se: one ? p.se : 0, sp: [p.sp] }, bk[i]);
      };
    const buys = { auc: 0, off: 0 };
    for (let q = 0; q < fl.k.length; q++)
      if (ks.has(fl.k[q]) && F().fk[fl.f[q]] === 'buy' && X.day[fl.i[q]] >= x.R.a && X.day[fl.i[q]] <= x.R.b)
        buys[X.ty[fl.i[q]] === T('buy_auction') ? 'auc' : 'off'] += fl.v[q];
    const rr = [
        ['Packs', gn.pack, c1],
        ['Bought', gn.buy, c3],
        ['Swaps', gn.swapIn, c2],
        ['160s', gn.in160, c4],
      ].filter(r => r[1] > 0),
      // With dates picked: how those dates went, then whether the pass has paid off overall.
      ev = x.all ? s : C.sumPass([...C.perPass(X, F(), pst, X.first, X.today, true).values()].filter(o => ks.has(o.p.i))),
      say = !X.full
        ? ['wr', "The full cost isn't on record, so there's no verdict."]
        : !x.all
          ? [
              tone(s.profit),
              `${
                s.inv || s.earn || s.sale
                  ? `<b class="${tone(s.profit)}">${N(Math.abs(s.profit))} rax ${s.profit < 0 ? 'behind' : 'ahead'}</b> in these dates.`
                  : 'Nothing in or out in these dates.'
              } ${ev.profit >= 0 ? `Paid off overall, ${N(ev.profit)} rax ahead` : `Not paid off overall, ${N(-ev.profit)} rax behind`}.`,
            ]
          : s.inv <= 0
            ? s.earn + s.sale > 0
              ? ['up', `<b class="up">All profit.</b> ${N(s.earn + s.sale)} rax back and nothing put in.`]
              : ['', 'Nothing put in and nothing back.']
            : s.profit >= 0 && off > s.profit
              ? ['wr', `<b>Too close to call.</b> ${N(s.profit)} rax ahead, but ${N(off)} more was paid at auction and isn't counted here.`]
              : s.profit >= 0
                ? [
                    'up',
                    `<b class="up">Paid off.</b> You've made ${N(s.profit)} rax more than you put in${be > 0 ? `, and have been ahead since ${dt(bk[be][0])}` : ''}.`,
                  ]
                : val && s.profit + val >= 0
                  ? ['wr', `<b>Not paid off yet.</b> ${N(-s.profit)} rax to go, but the cards could sell for about ${N(val)}, which would cover it.`]
                  : [
                      'dn',
                      `<b class="dn">Not paid off yet.</b> ${N(-s.profit)} rax still to get back${dl && dl < 730 ? `, around ${dt(X.today + Math.ceil(dl))} at the pace of the last 30 days` : ''}.`,
                    ];
    /* Who it is */
    const hd = h1(
      esc(p.name),
      `${[p.team ? '' : p.tn, `${one ? p.sn2 : 'Every season'} ${C.SPN[p.sport] || ''}`.trim()].filter(Boolean).map(esc).join(', ')}<span class="plq">${
        own
          ? one
            ? `${rar(p.rar) || 'General'}<span>, ${p.mult ? `pays ${p.mult}x, ` : ''}rating ${d1(p.rating)}</span>`
            : `You hold ${N(P.filter(q => q.own).length)} of ${N(P.length)} seasons`
          : "You don't hold this one now"
      }</span>`,
    );
    hd.classList.add('plh');
    hd.prepend(h(passface(p, 64)));
    /* Earnings, or in against out */
    let mode = LS.get('plc', 'earn');
    const undated = loose > 1 && x.all && !most,
      noDay =
        dated > 0
          ? `Real gives no day for ${N(loose)} of ${his} ${N(life)} rax, so the chart leaves that part out.`
          : `Real gives no day for ${his} ${N(life)} rax, so the earnings can't be charted by date.`,
      ch = h('<div></div>'),
      drawC = () =>
        ch.replaceChildren(
          mode === 'earn'
            ? ern.some(v => v > 0)
              ? cols(xl, [{ n: 'Earned', c: c2, v: ern }], { xt: xf, h: 220, label: 'Earnings' })
              : h(`<p class="nil">${undated ? noDay : `No earnings${per || ' yet'}.`}</p>`)
            : rel.length
              ? line(
                  xl,
                  [
                    { n: 'Invested', c: c1, v: ci },
                    { n: undated ? (dated > 0 ? 'Got back, where dated' : 'Got back from sales') : 'Got back', c: c2, v: cb, area: 1 },
                  ],
                  { xt: xf, h: 260, marks, onPick: pk, label: 'What went in and what came back, added up' },
                )
              : h('<p class="nil">No records in these dates.</p>'),
          ...(undated && (mode !== 'earn' || dated > 0) ? [h(`<p class="gap">${noDay}</p>`)] : []),
          ...(mode !== 'earn' && marks.length ? [h('<p class="gap">Dots along the top are when the rarity went up.</p>')] : []),
        );
    drawC();
    const chart = fig('What came back', '', ch, {
      nofull: 1,
      cls: 'hero',
      tools: [bySeg()],
      table: () => ch.firstElementChild?._table?.() || { cols: [], rows: [] },
    });
    ch.before(
      seg(
        [
          ['earn', 'Earnings'],
          ['in', 'In and out'],
        ],
        mode,
        v => {
          mode = v;
          LS.set('plc', v);
          drawC();
        },
        'Chart',
      ),
    );
    /* Records */
    const rv = rel.slice().reverse(),
      few = PH.matches && rv.length > 6,
      rec = fig(
        p.team ? 'Cards and trades' : `${His} cards and trades`,
        rv.length ? `${N(rv.length)} record${rv.length === 1 ? '' : 's'}, newest first` : '',
        box(
          '',
          txList(few ? rv.slice(0, 4) : rv, { h: few ? 900 : 460 }),
          few ? btn(`See all ${N(rv.length)}`, () => sheet(esc(p.name), txList(rv, { h: Math.round(innerHeight * 0.7) })), 'wd') : null,
        ),
      );
    const sales = ['Sold for', N(s.sale), { go: () => sums('Sold for', s) }],
      /* A row with nothing to say isn't shown. */
      some = l => facts(l.filter(r => r && r[1] !== '–' && r[1] !== '0'));
    root.replaceChildren(
      ...[
        hd,
        sibs.length > 1 ? seasons() : null,
        lead(say[1], say[0]),
        tiles([
          ['Profit', sg(s.profit), { c: tone(s.profit), go: () => sums('Profit', s) }],
          ['Invested', N(s.inv), { ex: 'alloc' }],
          ['Earned', N(s.earn), { ex: x.all ? 'life' : 'est' }],
          val ? ['Worth now', N(val), { k: 'e', ex: 'value' }] : sales,
        ]),
        off > 0
          ? h(
              `<p class="gap">Another ${N(off)} rax was paid for ${him} at auction. Those cards aren't on record, so it isn't in Invested or Profit.</p>`,
            )
          : null,
        chart,
        rec,
        box(
          'folds',
          fold(
            'plr_money',
            'Cost and profit',
            () =>
              row(
                box(
                  'col',
                  h('<h2 class="h3">Profit</h2>'),
                  some([
                    sales,
                    ['Profit on sales', sg(s.real), { c: tone(s.real), ex: 'realized' }],
                    [
                      'Worth now',
                      val ? N(val) : '–',
                      {
                        k: 'e',
                        ex: 'value',
                        s:
                          one && val
                            ? `${d1(p.rate)} rax a rating point, from ${p.rs === 'p' ? `${his} last ${N(p.rn)} sales` : p.rs === 's' ? `${N(p.rn)} sales this season` : `your last ${N(p.rn)} sales`}`
                            : '',
                      },
                    ],
                    ['Return', pc(s.roi, 1), { c: tone(s.roi) }],
                    ['Got back', s.inv > 0 && X.full ? pc(((s.earn + s.sale) / s.inv) * 100, 1) : '–', { ex: 'back' }],
                    x.all && s.inv > 0
                      ? left > 0
                        ? ['Breaks even around', dl ? dt(X.today + Math.ceil(dl)) : '–', { k: 'p', s: `${N(left)} rax to go` }]
                        : ['Broke even', be > 0 ? xf[be] : 'Yes', {}]
                      : null,
                    ['Profit a day held', inD ? sg(s.profit / inD) : '–', {}],
                    ['Profit per 1,000 invested', s.inv > 0 ? sg((s.profit / s.inv) * 1000) : '–', {}],
                  ]),
                ),
                box(
                  'col',
                  h('<h2 class="h3">What it cost</h2>'),
                  some([
                    ['Packs', N(g('pack')), { ex: 'alloc' }],
                    ['Auctions', N(buys.auc), {}],
                    ['Offers outside swaps', N(buys.off), {}],
                    ['The pass itself', N(g('pass')), {}],
                    ['Moved in by swaps and 160s', N(g('swapIn') + g('in160')), { ex: 'alloc' }],
                    ['Moved out by swaps', g('swapOut') ? sg(-g('swapOut')) : '0', { ex: 'alloc' }],
                    ['Invested', N(s.inv), { ex: 'alloc' }],
                    [`Paid for ${him} directly`, N(s.direct), { ex: 'direct' }],
                    [`${His} packs opened`, N(packs.length), {}],
                    ['Swaps', N(kinds('swap')), {}],
                    ['160s', N(kinds('160')), {}],
                  ]),
                ),
              ),
            { note: 'Where the rax went and what sales made' },
          ),
          fold(
            'plr_earn',
            'Earnings in detail',
            () => [
              undated ? h(`<p class="gap">${N(loose)} rax has no day on Real, so the season, best day and average figures leave it out.</p>`) : null,
              row(
                some([
                  ['Lifetime, from Real', N(life), { ex: 'life' }],
                  ['Regular season', tot.n ? N(tot.s - tot.po) : '–', { ex: 'est' }],
                  ['Postseason', tot.n ? N(tot.po) : '–', { ex: 'est' }],
                  ['Best game day', tot.best ? N(tot.best) : '–', { s: tot.bd ? dt(tot.bd) : '' }],
                  ['Average a game', tot.n ? N(tot.s / tot.n) : '–', { s: tot.n ? `${N(tot.n)} game days` : '' }],
                  ['Average a day held', inD ? d1((x.all ? life : tot.s) / inD) : '–', {}],
                  ['Seen day by day on Real', tot.s ? pc((tot.v / tot.s) * 100) : '–', { ex: 'est', s: tot.s ? 'the rest worked out' : '' }],
                  ['Next 30 days', P.some(q => q.live) && rec30 ? N(rec30 * 30) : '–', { k: 'p' }],
                ]),
                some([
                  ['First bought', isFinite(made) ? dt(X.dayOf(made)) : '–', {}],
                  ['Last activity', rel.length ? dt(X.day[rel[rel.length - 1]]) : '–', {}],
                  ['Days held', heldD ? N(heldD) : '–', {}],
                ]),
              ),
            ],
            { note: 'Best day, averages and dates' },
          ),
          fold(
            'plr_rate',
            'Rating and rarity',
            () => [
              facts([
                one ? ['Rarity', own ? rar(p.rar) || 'General' : 'Not held', { s: own && p.mult ? `pays ${p.mult}x` : '' }] : null,
                [
                  one ? 'Rating' : 'Rating, all seasons added',
                  own ? d1(P.reduce((a, q) => a + (q.own ? q.rating || 0 : 0), 0)) : '–',
                  { s: one && own && p.need ? `${d1(p.need[1] - p.rating)} more to ${p.need[0]}` : '' },
                ],
                run && one ? ['Highest rating', d1(run.top), {}] : null,
                one && own && p.sn ? ['Pass number', '#' + N(p.sn), {}] : null,
                [
                  'Rax per rating point',
                  gn.all > 0 ? d1(inCost({ pack: g('pack'), buy: g('buy'), swapIn: g('swapIn'), in160: g('in160') }) / gn.all) : '–',
                  {},
                ],
              ]),
              row(
                run
                  ? fig(
                      'Rating over time',
                      'From the cards you got and gave up',
                      line(
                        xl,
                        [
                          {
                            n: 'Rating',
                            c: c3,
                            v: bk.map(b => {
                              let v = 0;
                              for (const [d, r] of run.out) if (d <= b[1]) v = r;
                              return Math.max(0, v);
                            }),
                            step: 1,
                          },
                        ],
                        { xt: xf, h: 220, marks, fmt: d1 },
                      ),
                    )
                  : h('<p class="gap">Some cards came or went with no record, so the highest rating and the rating over time can\'t be shown.</p>'),
                rr.length
                  ? fig(
                      'Where the rating came from',
                      'Cards on record',
                      donut(
                        rr.map(r => ({ n: r[0], v: r[1], c: r[2] })),
                        { unit: 'rating' },
                      ),
                    )
                  : null,
              ),
            ],
            { note: 'How it grew and where it came from' },
          ),
        ),
      ].filter(Boolean),
    );
  };
  /* Season buttons: they wrap, so every one is on screen. */
  const seasons = () => {
    const el = h(
      `<div class="psn" role="group" aria-label="Season">${[...sibs.map(q => [q.k, q.sn2 || String(q.se)]), ['all', 'All seasons']].map(([v, n]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${v === sel}">${esc(n)}</button>`).join('')}</div>`,
    );
    el.onclick = e => {
      const b = e.target.closest('button');
      if (!b || b.dataset.v === sel) return;
      sel = b.dataset.v;
      history.replaceState(history.state, '', '#players/' + encodeURIComponent(sel === 'all' ? id : sel) + (sel === 'all' ? '/all' : ''));
      if (sel !== 'all') id = sel;
      draw();
      $('.psn [aria-pressed="true"]', root).focus({ preventScroll: true });
    };
    return el;
  };
  draw();
  return [back(), root, back(1)];
}

export { player, pcols };
