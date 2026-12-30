/* My Analytics: tx. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h } from './charts.js';
import { realUrl, saleUrl, saleKind } from './links.js';
import { D, money, h1, amt, cls, P1, btn, label, nameOfTx, packName, passAt, season } from './kit.js';
import { groupBox, groupSheet } from './s-swaps.js';
import { packCards, packTitle } from './s-packs.js';
import { onReal } from './kit.js';
const { S, ctx, set, box, lead, sheet, go, goPass, page, sg, tone, d1, dt, when, clock, span, person, rar, pface, tag, spn, api, toast, LS, $, $$ } =
  A;
/* ---------- Any list of records: only the rows on screen are drawn, so 100,000 scroll as easily as 100 ---------- */
/* Row heights must match s-tx.css. A list this wide or wider gets one line of columns. */
const WIDE = 820,
  RH = 58,
  RHN = 86,
  DH = 36;
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : ''),
  /* A pack with no one player or team in it says which pack it was. */
  title = i => cap(/^pack/.test(D().TY[D().ty[i]]) && P1(i) < 0 && D().t[i] < 0 ? packTitle(i) : nameOfTx(i) || label(i)),
  dayName = d => new Date(C.iso(d) + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }),
  whole = v => Math.round(v) || 0 /* profits carry fractions, and −0.3 must not print as −0 */,
  count = n => `${N(n)} ${n === 1 ? 'record' : 'records'}`;
/* A list in date order gets a heading for each day with what that day came to. e[k] is a record, or -1 - the day's number. */
function layout(ix, group) {
  if (!group) return { e: ix, days: null };
  const X = D();
  let up = true,
    down = true;
  for (let k = 1; k < ix.length && (up || down); k++) {
    const a = X.day[ix[k - 1]],
      b = X.day[ix[k]];
    if (b > a) down = false;
    if (b < a) up = false;
  }
  if (!up && !down) return { e: ix, days: null };
  const e = [],
    days = [];
  let cur = null;
  for (const i of ix) {
    if (!cur || cur.d !== X.day[i]) {
      cur = { d: X.day[i], n: 0, sum: 0, at: e.length };
      e.push(-days.push(cur));
    }
    cur.n++;
    if (X.role[i]) cur.sum += amt(i);
    e.push(i);
  }
  return { e, days };
}
const dayHtml = o => `<b>${dayName(o.d)}</b><span>${count(o.n)}</span><strong class="${tone(o.sum)}">${sg(o.sum)}</strong>`;
function txList(ix, o = {}) {
  if (!ix.length) return h('<p class="nil">No records for these filters.</p>');
  /* Days are headed only in the full list: a section may hand over just a few records, and a day's total would then be short. */
  const { e, days } = layout(ix, o.full),
    el = h(
      `<div class="txv${o.full ? ' full' : ''}" tabindex="0" role="list" aria-label="Records" style="${o.h ? `--mh:${o.h}px` : ''}">${days ? '<div class="txd txstick" aria-hidden="true"></div>' : ''}<div class="txsp"><div class="txw"></div></div></div>`,
    ),
    vs = $('.txsp', el),
    vw = $('.txw', el),
    stick = $('.txstick', el),
    top = new Float64Array(e.length + 1);
  let wide = null,
    last = '',
    was = 0;
  /* The entry at a height. */
  const find = y => {
    let lo = 0,
      hi = e.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (top[m] <= y) lo = m;
      else hi = m - 1;
    }
    return lo;
  };
  const measure = () => {
    const w = el.clientWidth >= WIDE;
    if (w === wide) return;
    wide = w;
    el.classList.toggle('wide', w);
    for (let k = 0; k < e.length; k++) top[k + 1] = top[k] + (days && e[k] < 0 ? DH : w ? RH : RHN);
    vs.style.height = top[e.length] + 'px';
    if (!o.full) el.style.height = Math.min(o.h || 520, top[e.length] + 1) + 'px';
    last = '';
  };
  const draw = () => {
    if (!el.clientWidth) return;
    measure();
    const y = el.scrollTop,
      first = find(y),
      a = Math.max(0, first - 8),
      b = Math.min(e.length, find(y + (el.clientHeight || 500)) + 9);
    if (stick) {
      let k = first;
      while (e[k] >= 0) k--;
      const d = days[-1 - e[k]];
      if (stick._d !== d) stick.innerHTML = dayHtml((stick._d = d));
    }
    const key = a + ':' + b;
    if (key === last) return;
    last = key;
    vw.style.transform = `translateY(${top[a]}px)`;
    let out = '';
    for (let k = a; k < b; k++)
      out +=
        days && e[k] < 0
          ? `<div class="txd" role="listitem" data-k="${k}">${dayHtml(days[-1 - e[k]])}</div>`
          : `<div role="listitem" data-k="${k}">${txRow(e[k], wide, !!days)}</div>`;
    vw.innerHTML = out;
  };
  el.addEventListener(
    'scroll',
    () => {
      /* On a phone, the first swipe in the full list brings it up to fill the screen. */
      if (o.full && was < 4 && el.scrollTop >= 4 && A.PH.matches && el.getBoundingClientRect().top > 90)
        el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      was = el.scrollTop;
      draw();
    },
    { passive: true },
  );
  el.onclick = ev => {
    const r = ev.target.closest('[data-i]');
    if (r) txSheet(+r.dataset.i);
  };
  el.onkeydown = ev => {
    const d = ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowUp' ? -1 : 0,
      f = d && document.activeElement.closest('[data-k]');
    if (!f) return;
    ev.preventDefault();
    let k = +f.dataset.k + d;
    if (days && e[k] < 0) k += d;
    if (k < 0 || k >= e.length || (days && e[k] < 0)) return;
    const head = days ? DH : 0;
    if (top[k] < el.scrollTop + head) el.scrollTop = top[k] - head;
    else if (top[k + 1] > el.scrollTop + el.clientHeight) el.scrollTop = top[k + 1] - el.clientHeight;
    draw();
    $(`[data-k="${k}"] button`, vw)?.focus({ preventScroll: true });
  };
  new ResizeObserver(() => {
    last = '';
    draw();
  }).observe(el);
  el._ix = ix;
  return el;
}
function txRow(i, wide, byDay) {
  const X = D(),
    z = X.role[i] === 0,
    g = X.g[i] >= 0 ? X.groups[X.g[i]] : null,
    nt = X.notes[X.id[i]],
    name = title(i),
    kind = label(i) === name ? '' : esc(label(i)),
    face = `<span class="txf">${P1(i) >= 0 ? pface(P1(i), 32) : `<i class="txk k${X.role[i]}"></i>`}</span>`,
    tags = `${g ? tag(g.kind === '160' ? '160' : 'Swap', cls(i)) : ''}${nt && nt[1] ? tag('Bookmarked') : ''}${nt && nt[0] ? tag('Note') : ''}`,
    profit = X.pr[i] != null ? `<span class="${tone(whole(X.pr[i]))}">${sg(whole(X.pr[i]))} profit</span>` : '',
    bid = z && X.x[i] ? `bid ${N(X.x[i])}` : '',
    money = z
      ? `<span class="txa mu">0${wide && bid ? `<small>${bid}</small>` : ''}</span>`
      : `<span class="txa ${tone(amt(i))}">${sg(amt(i))}${wide ? `<small>${profit}</small>` : ''}</span>`,
    when1 = byDay ? clock(X.at[i]) : dt(X.day[i]);
  const inner = wide
    ? `${face}<span class="txn"><b>${esc(name)}</b><small>${[kind, esc(season(i))].filter(Boolean).join(', ')}</small></span><span class="txc">${X.ra[i] ? rar(X.ra[i]) : ''}${X.r[i] ? `<small>rated ${d1(X.r[i])}</small>` : ''}</span><span class="txp">${esc(X.w[i] >= 0 ? person(X.w[i]) : '')}</span><span class="txt">${tags}</span><time>${when1}${byDay ? '' : `<small>${clock(X.at[i])}</small>`}</time>${money}`
    : `${face}<span class="txn"><b>${esc(name)}</b></span>${money}<span class="txm">${[kind, when1, X.r[i] ? `rated ${d1(X.r[i])}` : ''].filter(Boolean).join(', ')}</span><span class="txx">${[season(i) ? `<span>${esc(season(i))}</span>` : '', X.ra[i] ? rar(X.ra[i]) : '', bid ? `<span>${bid}</span>` : '', profit, tags].join('')}</span>`;
  return `<button type="button" class="txr" data-i="${i}">${inner}</button>`;
}

/* What happened, in one sentence. */
function story(i) {
  const X = D(),
    ty = X.TY[X.ty[i]],
    v = `<b>${N(Math.abs(amt(i)))} rax</b>`,
    bid = X.x[i] ? `${N(X.x[i])} rax` : '',
    who = X.w[i] >= 0 ? esc(person(X.w[i])) : '',
    card = P1(i) >= 0 || X.t[i] >= 0 ? `the ${esc(nameOfTx(i))} card` : 'a card',
    from = who ? ` from ${who}` : '',
    to = who ? ` to ${who}` : '',
    pack = () => {
      const n = packName(i);
      return /^(general|starter|game) pack$/i.test(n) ? n.toLowerCase() : n === 'Pack' ? 'pack' : `pack (${esc(n)})`;
    };
  if (X.role[i] && !amt(i) && ty !== 'pack_free') return `${X.d[i] >= 0 ? esc(X.str[X.d[i]]) : esc(label(i))}. No rax changed hands.`;
  return (
    {
      pack: `You opened a ${pack()} for ${v}.`,
      pack_free: `You opened a free ${pack()}.`,
      pass_buy: `You bought ${P1(i) >= 0 ? `the ${esc(nameOfTx(i))} pass` : 'a pass'} for ${v}.`,
      buy_auction: `You won ${card} at auction${from} and paid ${v}.`,
      buy_offer: `You bought ${card}${from} by offer for ${v}.`,
      fee: `You paid a ${v} fee${P1(i) >= 0 ? ` on ${card}` : ''}.`,
      other_out: `You paid ${v}.`,
      sell_auction: `You sold ${card} at auction${to} and received ${v}.`,
      sell_offer: `You sold ${card}${to} by offer and received ${v}.`,
      quick: `You quick sold ${card} and received ${v}.`,
      refund: `A refund put ${v} back in your balance.`,
      earn_game: `Your passes earned you ${v}.`,
      earn_otd: `On This Day paid you ${v}.`,
      earn_prestige: `A prestige reward paid you ${v}.`,
      earn_reward: `A reward paid you ${v}.`,
      other_in: `You received ${v}.`,
      lost: `You ${bid ? `bid ${bid}` : 'bid'} on ${card} and someone else won it, so no rax changed hands.`,
      unsold: `You listed ${card}${bid ? ` at ${bid}` : ''} and it ended without a buyer, so no rax changed hands.`,
    }[ty] || `${esc(label(i))}.`
  );
}

/* One record: what happened, the figures, where to go from it, how its cost was worked out, and your own notes and corrections. */
function txSheet(i) {
  const X = D(),
    id = X.id[i],
    g = X.g[i] >= 0 ? X.groups[X.g[i]] : null,
    nt = X.notes[id] || ['', 0],
    ps = passAt(i),
    rowf = (a, b) => (b == null || b === '' ? '' : `<div><dt>${a}</dt><dd>${b}</dd></div>`),
    body = h('<div class="txs"></div>'),
    src = { L: 'Rax history', P: 'Pack history', B: 'Closed bids', U: 'Closed listings' }[id[0]],
    pack = X.pk[i] ? h('<section tabindex="-1"><h3>The pack</h3><div class="wait sm"><i></i></div></section>') : null,
    link = (k, t) =>
      `<button type="button" class="txl" ${k}><span>${t}</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m8 5 5 5-5 5"/></svg></button>`,
    links = [
      ps != null
        ? link('data-pass', `${esc(nameOfTx(i))}, ${esc(season(i))} pass`)
        : P1(i) >= 0
          ? link('data-pl', `All records for ${esc(nameOfTx(i))}`)
          : '',
      X.w[i] >= 0 ? link(`data-w="${X.w[i]}"`, `Your trades with ${esc(person(X.w[i]))}`) : '',
      pack ? link('data-pk', 'Cards in this pack') : X.fr[i] >= 0 ? link(`data-t="${X.fr[i]}"`, 'Where this card came from') : '',
      g ? link(`data-g="${X.g[i]}"`, g.kind === '160' ? 'The whole 160' : 'The whole swap') : '',
    ].join('');
  body.innerHTML = `<div class="txh">${P1(i) >= 0 ? pface(P1(i), 52) : ''}<div><b>${esc(title(i))}</b><span>${esc(season(i))}</span></div>${X.role[i] ? `<strong class="${tone(amt(i))}">${X.TY[X.ty[i]] === 'pack_free' ? 'Free' : sg(amt(i))}</strong>` : ''}</div><p class="txq">${story(i)}</p><dl class="dl2">${X.ov[i] ? rowf('Kind', `${esc(label(i))} ${tag('Changed by you')}`) : ''}${rowf('When', when(X.at[i]))}${rowf('With', X.w[i] >= 0 ? esc(person(X.w[i])) : '')}${rowf('Card', X.c[i] ? `${rar(X.ra[i])} ${X.r[i] != null ? d1(X.r[i]) + ' rating' : ''}<small>#${X.c[i]} on Real</small>` : '')}${rowf('Price', X.x[i] != null && X.role[i] ? N(X.x[i]) : '')}${rowf("Real's cut", X.f[i] ? N(X.f[i]) : '')}${rowf('Bids', X.bd[i])}${rowf('Cards in the pack', X.nc[i] ? `${X.nc[i]}, ${d1(X.r[i])} rating in all` : '')}${rowf('Real says', X.d[i] >= 0 ? esc(X.str[X.d[i]]) : '')}${rowf('Source', src)}${rowf('Record', `<code>${id}</code>`)}</dl>${links ? `<nav class="txls" aria-label="Go to">${links}</nav>` : ''}`;
  if (X.b[i] != null || X.pr[i] != null)
    body.append(
      h(
        `<section><h3>Cost and profit</h3><p>This exact card came from ${X.v[i] >= 0 ? { pack: 'a pack', 'free pack': 'a free pack', auction: 'an auction', offer: 'an offer', swap: 'a swap', 160: 'a 160' }[X.str[X.v[i]]] || X.str[X.v[i]] : 'an earlier trade'}${X.h[i] != null ? ` and was held for ${span(X.h[i])}` : ''}.</p><table class="tb mini"><tr><td class="l">Received after fees</td><td>${N(amt(i))}</td></tr><tr><td class="l">Its cost</td><td>${X.b[i] >= 0.5 ? '−' : ''}${N(X.b[i])}</td></tr><tr class="tot"><td class="l">Profit</td><td>${money(whole(X.pr[i]))}</td></tr></table></section>`,
      ),
    );
  else if (/^sell_/.test(X.TY[X.ty[i]]) && !g)
    body.append(h("<section><h3>Cost and profit</h3><p>Where this card came from isn't on record, so no profit is claimed.</p></section>"));
  if (g) body.append(groupBox(g));
  if (pack) {
    body.append(pack);
    A.loadC().then(() => {
      const q = A.CD.packs.byTx.get(i);
      pack.lastElementChild.remove();
      pack.append(q == null || A.CD.packs.n[q] < 0 ? h('<p>There is no card list for this pack.</p>') : packCards(q));
    });
  }
  const nx = X.id.length,
    sold = [];
  if (X.c[i]) for (let j = 0; j < nx; j++) if (j !== i && X.c[j] === X.c[i]) sold.push(j);
  if (sold.length)
    body.append(
      h(
        `<section><h3>Same card</h3>${sold.map(j => `<button type="button" class="rl" data-t="${j}"><span>${esc(label(j))}</span><time>${dt(X.day[j])}</time><b class="${tone(amt(j))}">${X.role[j] ? sg(amt(j)) : '0'}</b></button>`).join('')}</section>`,
      ),
    );
  const f = h(
      `<section class="own"><h3>Yours</h3><textarea rows="2" maxlength="2000" placeholder="Add a note" aria-label="Note"${A.RO ? ' disabled' : ''}>${esc(nt[0])}</textarea><div class="ownr"><label class="tgl"><input type="checkbox"${nt[1] ? ' checked' : ''}${A.RO ? ' disabled' : ''}> Bookmark</label></div>${!A.RO && (X.role[i] || id[0] === 'L') ? `<label class="fl">Kind of record<select>${X.TY.map((t, k) => `<option value="${t}"${k === X.ty[i] ? ' selected' : ''}>${esc(X.types[t])}</option>`).join('')}</select></label>` : ''}<p class="mu">Your changes are kept apart from Real's records, and are listed under Your data.</p></section>`,
    ),
    ta = $('textarea', f),
    ck = $('input', f),
    se = $('select', f);
  body.append(f);
  const keep = () => {
    X.notes[id] = [ta.value.trim(), ck.checked ? 1 : 0];
  };
  ta.onchange = () =>
    api('fix', { tx: id, note: ta.value.trim() || null }).then(
      () => {
        keep();
        toast('Note saved');
      },
      e => toast(e.message, 1),
    );
  ck.onchange = () =>
    api('fix', { tx: id, mark: ck.checked ? 1 : 0 }).then(
      () => {
        keep();
        toast(ck.checked ? 'Bookmarked' : 'Bookmark removed');
      },
      e => toast(e.message, 1),
    );
  if (se)
    se.onchange = () =>
      api('fix', { tx: id, type: se.value }).then(
        () => {
          toast('Changed. Figures are being worked out again.');
          rebuilt();
        },
        e => toast(e.message, 1),
      );
  /* His card and its sale on Real. Not on the view-only page: they show who has the card now. */
  const foot = A.RO
      ? []
      : [
          [realUrl('card', X.c[i]), 'See the card'],
          [saleUrl(X.u[i]), 'See the ' + saleKind(X.u[i])],
        ]
          .filter(x => x[0])
          .map(([u, t]) => h(onReal(u, t, '', 'bt'))),
    d = sheet(label(i), body, { foot: foot.length ? foot : null });
  body.addEventListener('click', ev => {
    const b = ev.target.closest('[data-t],[data-w],[data-g],[data-pass],[data-pl],[data-pk]');
    if (!b) return;
    const q = b.dataset;
    if ('pk' in q) {
      pack.scrollIntoView({ block: 'start' });
      pack.focus({ preventScroll: true });
      return;
    }
    d.close();
    if (q.t) txSheet(+q.t);
    else if (q.w) go('swaps/' + q.w);
    else if (q.g) groupSheet(X.groups[+q.g]);
    else if ('pass' in q) goPass(X.passes[ps]);
    else A.records({ pl: P1(i) });
  });
}
/* After a correction the server works everything out again; the page picks up the new files when they're ready. */
let rb;
export function rebuilt() {
  clearTimeout(rb);
  let n = 0;
  const v = D().v0,
    poll = async () => {
      n++;
      try {
        const s = await api('status');
        if (s.built && s.built.at > v) {
          await A.reload();
          toast('Figures updated');
          return;
        }
      } catch (e) {}
      if (n < 40) rb = setTimeout(poll, 3000);
    };
  rb = setTimeout(poll, 3500);
}

/* ---------- Every record ---------- */
const BLANK = { r0: '', r1: '', a0: '', a1: '', p0: '', p1: '', src: '', mk: 0 };
/* The kind picked here stays while the dates and filters change, and is dropped on leaving the page. */
let kindNow = '';
addEventListener('hashchange', () => {
  if (!location.hash.startsWith('#transactions')) kindNow = '';
});
page(
  'transactions',
  () => {
    const X = D(),
      x = ctx();
    let f = { q: '', kind: '', ...BLANK, sort: 'new', ...LS.get('txf', {}), ...(A.RO ? { mk: 0 } : {}) };
    f.q = '';
    const kinds = new Map();
    for (const i of x.ix) kinds.set(X.ty[i], (kinds.get(X.ty[i]) || 0) + 1);
    f.kind = f.kind !== '' ? f.kind : kindNow;
    if (!kinds.has(+f.kind)) f.kind = '';
    const holder = h('<div></div>'),
      sum = h('<div role="status"></div>'),
      n = v => (v === '' ? null : +v),
      ranged = () => Object.keys(BLANK).filter(k => f[k] !== BLANK[k]).length;
    let cur = [];
    const run = () => {
      kindNow = f.kind;
      LS.set('txf', { ...f, q: '', kind: '' });
      const q = f.q.toLowerCase(),
        kd = f.kind === '' ? null : +f.kind,
        r0 = n(f.r0),
        r1 = n(f.r1),
        a0 = n(f.a0),
        a1 = n(f.a1),
        p0 = n(f.p0),
        p1 = n(f.p1);
      cur = x.ix.filter(i => {
        if (kd != null && X.ty[i] !== kd) return false;
        if (r0 != null && !(X.r[i] >= r0)) return false;
        if (r1 != null && !(X.r[i] <= r1)) return false;
        const a = Math.abs(X.role[i] ? amt(i) : X.x[i] || 0);
        if ((a0 != null && a < a0) || (a1 != null && a > a1)) return false;
        if ((p0 != null || p1 != null) && X.pr[i] == null) return false;
        if ((p0 != null && X.pr[i] < p0) || (p1 != null && X.pr[i] > p1)) return false;
        if (f.src && X.id[i][0] !== f.src) return false;
        if (f.mk && !(X.notes[X.id[i]] || [])[f.mk === 1 ? 1 : 0]) return false;
        if (
          q &&
          !`${nameOfTx(i)} ${label(i)} ${person(X.w[i])} ${season(i)} ${X.id[i]} ${X.c[i]} ${(X.notes[X.id[i]] || [''])[0]}`.toLowerCase().includes(q)
        )
          return false;
        return true;
      });
      const k = {
        new: null,
        old: i => i,
        big: i => -Math.abs(amt(i)),
        profit: i => -(X.pr[i] ?? -1e12),
        loss: i => X.pr[i] ?? 1e12,
        rating: i => -(X.r[i] || 0),
      }[f.sort];
      if (!k) cur.reverse();
      else if (f.sort !== 'old') cur.sort((a, b) => k(a) - k(b));
      let o = 0,
        s = 0;
      for (const i of cur) {
        if (X.role[i]) amt(i) < 0 ? (o -= amt(i)) : (s += amt(i));
      }
      const net = s - o,
        nar = ranged(),
        all = !q && kd == null && !nar;
      more.textContent = nar ? `More (${nar} on)` : 'More';
      rg.textContent = nar ? `More filters (${nar} on)` : 'More filters';
      sum.replaceChildren(
        lead(
          cur.length
            ? `<b>${count(cur.length)}</b>. <b>${N(o)} rax</b> went out and <b>${N(s)} rax</b> came in, ${net ? `which is <b class="${tone(net)}">${sg(net)}</b> overall` : 'which comes out even'}.`
            : 'No records match these filters.',
        ),
      );
      /* Overview takes pass earnings from each pass, so its figure can differ from the records added up. */
      if (all && cur.length && x.T.net !== net)
        sum.append(h(`<p class="txnote">Overview says ${sg(x.T.net)} because it counts pass earnings as Real shows them on each pass.</p>`));
      if (!cur.length && !all)
        sum.append(
          btn('Clear search and filters', () => {
            Object.assign(f, BLANK, { q: '', kind: '' });
            se.value = '';
            ks.value = '';
            run();
          }),
        );
      holder.replaceChildren(...(cur.length ? [txList(cur, { full: 1 })] : []));
    };
    const se = h(`<input type="search" class="inp" placeholder="Name, person or ${A.RO ? 'ID' : 'note'}" aria-label="Search records">`);
    let tm;
    se.oninput = () => {
      clearTimeout(tm);
      tm = setTimeout(() => {
        f.q = se.value.trim();
        run();
      }, 160);
    };
    const pick = (label1, cls1, opts, val, on) => {
      const e = h(
        `<label class="sel ${cls1}"><select aria-label="${label1}">${opts.map(([v, l]) => `<option value="${v}"${String(val) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`,
      );
      e.onchange = ev => {
        on(ev.target.value);
        run();
      };
      return e;
    };
    const kf = pick(
        'Kind of record',
        'txkind',
        [['', 'All kinds'], ...[...kinds].sort((a, b) => b[1] - a[1]).map(([k, c]) => [k, X.types[X.TY[k]] + (A.PH.matches ? '' : ` (${N(c)})`)])],
        f.kind,
        v => (f.kind = v),
      ),
      ks = $('select', kf);
    const so = pick(
      'Sort',
      'txsort',
      [
        ['new', 'Newest'],
        ['old', 'Oldest'],
        ['big', 'Biggest'],
        ['profit', 'Most profit'],
        ['loss', 'Most loss'],
        ['rating', 'Highest rating'],
      ],
      f.sort,
      v => (f.sort = v),
    );
    const ranges = () => {
      const b = h(
        `<div class="flt">${[
          ['r', 'Rating'],
          ['a', 'Rax amount'],
          ['p', 'Profit'],
        ]
          .map(
            ([k, l]) =>
              `<h3>${l}</h3><div class="two2"><label>From<input type="number" data-k="${k}0" value="${f[k + '0']}" inputmode="decimal"></label><label>To<input type="number" data-k="${k}1" value="${f[k + '1']}" inputmode="decimal"></label></div>`,
          )
          .join('')}<h3>Came from</h3><div class="opts">${[
          ['', 'Anywhere'],
          ['L', 'Rax history'],
          ['P', 'Pack history'],
          ['B', 'Closed bids'],
          ['U', 'Closed listings'],
        ]
          .map(([v, l]) => `<button type="button" data-src="${v}" aria-pressed="${f.src === v}">${l}</button>`)
          .join('')}</div><h3 class="own">Yours</h3><div class="opts own">${[
          [0, 'All'],
          [1, 'Bookmarked'],
          [2, 'With a note'],
        ]
          .map(([v, l]) => `<button type="button" data-mk="${v}" aria-pressed="${f.mk === v}">${l}</button>`)
          .join('')}</div></div>`,
      );
      const d = sheet('More filters', b, {
        foot: [
          btn('Reset', () => {
            Object.assign(f, BLANK);
            d.close();
            run();
          }),
          btn(
            'Show results',
            () => {
              d.close();
              run();
            },
            'pri',
          ),
        ],
      });
      b.oninput = e => {
        if (e.target.dataset.k) f[e.target.dataset.k] = e.target.value;
      };
      b.onclick = e => {
        const q = e.target.closest('button');
        if (!q) return;
        if ('src' in q.dataset) f.src = q.dataset.src;
        else f.mk = +q.dataset.mk;
        $$('button', q.parentElement).forEach(z => z.setAttribute('aria-pressed', z === q));
      };
    };
    const saved = () => {
      const l = LS.get('saved', []),
        b = h(
          `<div><label class="fl">Save these filters as<input type="text" maxlength="40" placeholder="Name"></label><div class="svl">${l.map((s, i) => `<div class="rl"><button type="button" class="lk" data-o="${i}">${esc(s.n)}</button><button type="button" class="ib" data-x1="${i}" aria-label="Delete ${esc(s.n)}"><svg viewBox="0 0 20 20"><path d="m6 6 8 8M14 6l-8 8"/></svg></button></div>`).join('') || '<p class="nil">Nothing saved yet.</p>'}</div></div>`,
        ),
        d = sheet('Saved filters', b, {
          foot: btn(
            'Save',
            () => {
              const nm = $('input', b).value.trim();
              if (!nm) return toast('Give it a name.', 1);
              LS.set('saved', [...l.filter(s => s.n !== nm), { n: nm, S: { ...S }, f }]);
              d.close();
              toast('Saved');
            },
            'pri',
          ),
        });
      b.onclick = e => {
        const o = e.target.closest('[data-o]'),
          z = e.target.closest('[data-x1]');
        if (o) {
          const s = l[o.dataset.o];
          LS.set('txf', s.f);
          kindNow = s.f.kind || '';
          d.close();
          set(s.S);
        } else if (z) {
          l.splice(z.dataset.x1, 1);
          LS.set('saved', l);
          d.close();
          toast('Deleted');
        }
      };
    };
    const out = () => {
      const d = sheet('Export', h(`<div><p>${count(cur.length)}, just as they're filtered now.</p></div>`), {
        foot: [
          btn('Print', () => {
            d.close();
            printTx(cur);
          }),
          btn('JSON', () => {
            save('json', cur);
            d.close();
          }),
          btn(
            'CSV',
            () => {
              save('csv', cur);
              d.close();
            },
            'pri',
          ),
        ],
      });
    };
    /* A computer has room for all three; a phone puts them behind More. */
    const rg = btn('More filters', ranges, 'txwide'),
      sv = btn('Saved', saved, 'txwide'),
      ex = btn('Export', out, 'txwide'),
      more = btn(
        'More',
        () => {
          const b = h('<div class="txls"></div>'),
            d = sheet('More', b);
          b.append(
            ...[
              [ranged() ? `More filters (${ranged()} on)` : 'More filters', ranges],
              ['Saved filters', saved],
              ['Export or print', out],
            ].map(([t, fn]) =>
              btn(
                `<span>${t}</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m8 5 5 5-5 5"/></svg>`,
                () => {
                  d.close();
                  fn();
                },
                'txl',
              ),
            ),
          );
          $$('.bt', b).forEach(z => z.classList.remove('bt'));
        },
        'txmore',
      );
    run();
    return [h1('Transactions'), sum, box('txtools', se, more, kf, so, rg, sv, ex), holder];
  },
  {},
);
const rowOf = i => {
  const X = D();
  return {
    id: X.id[i],
    when: new Date(X.at[i]).toISOString(),
    local: when(X.at[i]),
    kind: label(i),
    name: nameOfTx(i),
    sport: X.sp[i] >= 0 ? spn(X.sp[i]) : '',
    season: X.se[i] || '',
    team: X.t[i] >= 0 ? X.teams[X.t[i]][2] : '',
    partner: person(X.w[i]),
    rax: X.role[i] ? amt(i) : 0,
    price: X.x[i] ?? '',
    fee: X.f[i] || '',
    rating: X.r[i] ?? '',
    rarity: X.ra[i] ? C.RAR[X.ra[i]] : '',
    card: X.c[i] || '',
    pack: X.pk[i] || '',
    cost: X.b[i] ?? '',
    profit: X.pr[i] ?? '',
    part_of: X.g[i] >= 0 ? (X.groups[X.g[i]].kind === '160' ? '160 ' : 'Swap ') + X.groups[X.g[i]].k : '',
    match: X.g[i] >= 0 ? C.CONF[X.cf[i]] : '',
    source: { L: 'ledger', P: 'packs', B: 'bids', U: 'listings' }[X.id[i][0]],
    ...(A.RO ? {} : { bookmarked: (X.notes[X.id[i]] || [])[1] ? 'yes' : '', note: (X.notes[X.id[i]] || [''])[0] }),
  };
};
function save(kind, ix) {
  const l = ix.map(rowOf);
  let t;
  if (kind === 'json') t = JSON.stringify({ exported: new Date().toISOString(), records: l }, null, 1);
  else {
    const k = Object.keys(rowOf(ix[0] ?? 0)),
      q = v => {
        let s = String(v);
        if (/^[=+@\t\r]/.test(s) || /^-[^\d]/.test(s)) s = "'" + s;
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
    t = '\ufeff' + [k.join(','), ...l.map(r => k.map(c => q(r[c])).join(','))].join('\n');
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([t], { type: kind === 'json' ? 'application/json' : 'text/csv' }));
  a.download = `my-analytics-${C.iso(D().today)}.${kind}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function printTx(ix) {
  const x = ctx(),
    t = C.totals(D(), ix),
    l = ix.slice(0, 2000).map(rowOf),
    e = h(
      `<div id="print"><h1>My Analytics</h1><p>${dt(x.R.a)} to ${dt(x.R.b)}. ${A.chips()
        .map(c => esc(c[0]))
        .join(
          ', ',
        )}</p><p>${N(ix.length)} records. Spent ${N(t.spend)}, sales ${N(t.sales)}, earned ${N(t.earn)}, net ${sg(t.net)}.${ix.length > 2000 ? ' First 2,000 shown.' : ''}</p><table><thead><tr><th>When</th><th>Kind</th><th>Name</th><th>With</th><th>Rating</th><th>Rax</th><th>Profit</th></tr></thead><tbody>${l.map(r => `<tr><td>${esc(r.local)}</td><td>${esc(r.kind)}</td><td>${esc(r.name)}</td><td>${esc(r.partner)}</td><td>${r.rating}</td><td>${N(r.rax)}</td><td>${r.profit === '' ? '' : N(r.profit)}</td></tr>`).join('')}</tbody></table></div>`,
    );
  document.body.append(e);
  document.body.classList.add('pr');
  print();
  document.body.classList.remove('pr');
  e.remove();
}

/* Records inside a section. A phone gets the newest few and a way to the rest, never a list that scrolls inside the page. */
const txFew = (ix, height, all) =>
  A.PH.matches && ix.length > 6 ? box('', txList(ix.slice(0, 5), { h: 900 }), btn(`See all ${N(ix.length)}`, all, 'wd')) : txList(ix, { h: height });

export { txList, txFew, txSheet };
