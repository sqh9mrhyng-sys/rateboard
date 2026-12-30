/* My Analytics: tx. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h } from './charts.js';
import { T, D, money, h1, amt, notice, cls, P1, btn, label, nameOfTx, passAt, season } from './kit.js';
import { groupBox, groupSheet } from './s-swaps.js';
import { packCards } from './s-packs.js';
const { S, ctx, set, box, sheet, go, goPass, page, sg, tone, d1, dt, when, clock, span, person, rar, pface, tag, spn, api, toast, LS, $, $$ } = A;
/* ---------- Any list of records: only the rows on screen are drawn, so 100,000 scroll as easily as 100 ---------- */
function txList(ix, o = {}) {
  if (!ix.length) return h('<p class="nil">No records for these filters.</p>');
  const el = h(
      `<div class="vl${o.full ? ' vf' : ''}" tabindex="0" role="list" aria-label="Records" style="${o.h ? `--mh:${o.h}px` : ''}"><div class="vs"><div class="vw"></div></div></div>`,
    ),
    vs = $('.vs', el),
    vw = $('.vw', el),
    rh = () => (innerWidth < 700 ? 62 : 46);
  let last = '';
  const draw = () => {
    const H = rh(),
      top = el.scrollTop,
      vh = el.clientHeight || 500,
      a = Math.max(0, Math.floor(top / H) - 6),
      b = Math.min(ix.length, Math.ceil((top + vh) / H) + 6),
      k = a + ':' + b + ':' + H;
    if (k === last) return;
    last = k;
    vs.style.height = ix.length * H + 'px';
    vw.style.transform = `translateY(${a * H}px)`;
    vw.innerHTML = ix
      .slice(a, b)
      .map(i => txRow(i))
      .join('');
  };
  el.addEventListener('scroll', draw, { passive: true });
  el.onclick = e => {
    const r = e.target.closest('[data-i]');
    if (r) txSheet(+r.dataset.i);
  };
  el.onkeydown = e => {
    const H = rh();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const f = document.activeElement.closest('[data-i]'),
        n = f && (e.key === 'ArrowDown' ? f.nextElementSibling : f.previousElementSibling);
      if (n) {
        e.preventDefault();
        n.focus({ preventScroll: true });
        if (n.offsetTop * 1 + (parseFloat(vw.style.transform.slice(11)) || 0) > el.scrollTop + el.clientHeight - H * 2) el.scrollTop += H;
        else if (n.offsetTop + (parseFloat(vw.style.transform.slice(11)) || 0) < el.scrollTop + H) el.scrollTop -= H;
      }
    }
  };
  new ResizeObserver(() => {
    last = '';
    draw();
  }).observe(el);
  el._ix = ix;
  return el;
}
function txRow(i) {
  const X = D(),
    z = X.role[i] === 0,
    g = X.g[i] >= 0 ? X.groups[X.g[i]] : null,
    nt = X.notes[X.id[i]],
    a = z ? X.x[i] : amt(i);
  return `<button type="button" class="tr" role="listitem" data-i="${i}"><span class="tf">${P1(i) >= 0 ? pface(P1(i), 28) : `<i class="tk t${X.role[i]}"></i>`}</span><span class="tn"><b>${esc(nameOfTx(i) || label(i))}</b><small>${esc([label(i), season(i)].filter(Boolean).join(', '))}</small></span><span class="tw1">${X.r[i] ? d1(X.r[i]) : ''}</span><span class="tw2">${X.ra[i] ? rar(X.ra[i]) : ''}</span><span class="tw3">${esc(X.w[i] >= 0 ? person(X.w[i]) : '')}</span><span class="tg1">${g ? tag(g.kind === '160' ? '160' : 'Swap', cls(i)) : ''}${nt && nt[1] ? '<i class="bmk" title="Bookmarked"></i>' : ''}${nt && nt[0] ? '<i class="nte" title="Has a note"></i>' : ''}</span><time>${dt(X.day[i], X.day[i] < X.today - 300)}<small>${clock(X.at[i])}</small></time><span class="ta ${z ? 'mu' : tone(amt(i))}">${z ? (a ? `(${N(a)})` : '–') : sg(amt(i))}${X.pr[i] != null ? `<small class="${tone(X.pr[i])}">${sg(X.pr[i])} profit</small>` : ''}</span></button>`;
}

/* One record: what Real sent, what it belongs to, how its cost was worked out, and your own notes and corrections. */
function txSheet(i) {
  const X = D(),
    id = X.id[i],
    g = X.g[i] >= 0 ? X.groups[X.g[i]] : null,
    nt = X.notes[id] || ['', 0],
    ps = passAt(i),
    rowf = (a, b) => (b == null || b === '' ? '' : `<div><dt>${a}</dt><dd>${b}</dd></div>`),
    body = h('<div class="txs"></div>'),
    src = { L: 'Rax ledger', P: 'Pack history', B: 'Closed bids', U: 'Closed listings' }[id[0]];
  body.innerHTML = `<div class="txh">${P1(i) >= 0 ? pface(P1(i), 52) : ''}<div><b>${esc(nameOfTx(i) || label(i))}</b><span>${esc(season(i))}</span></div><strong class="${tone(amt(i))}">${X.role[i] ? sg(amt(i)) : X.x[i] ? `(${N(X.x[i])})` : '0'}</strong></div>${X.role[i] ? '' : `<p class="kd kr">No rax changed hands. ${X.ty[i] === T('lost') ? 'Someone else won this auction.' : X.ty[i] === T('unsold') ? 'It ended without a buyer.' : ''}</p>`}<dl class="dl2">${rowf('Kind', esc(label(i)) + (X.ov[i] ? ' ' + tag('Changed by you') : ''))}${rowf('When', when(X.at[i]))}${rowf('With', X.w[i] >= 0 ? `<button type="button" class="lk" data-w="${X.w[i]}">${esc(person(X.w[i]))}</button>` : '')}${rowf('Card', X.c[i] ? `${rar(X.ra[i])} ${X.r[i] != null ? d1(X.r[i]) + ' rating' : ''}<small>#${X.c[i]} on Real</small>` : '')}${rowf('Price', X.x[i] != null && X.role[i] ? N(X.x[i]) : '')}${rowf("Real's cut", X.f[i] ? N(X.f[i]) : '')}${rowf('Bids', X.bd[i])}${rowf('Cards in the pack', X.nc[i] ? `${X.nc[i]}, ${d1(X.r[i])} rating in all` : '')}${rowf('Real says', X.d[i] >= 0 ? esc(X.str[X.d[i]]) : '')}${rowf('From', src)}${rowf('Record', `<code>${id}</code>`)}</dl>`;
  if (X.b[i] != null || X.pr[i] != null)
    body.append(
      h(
        `<section><h3>Cost and profit</h3><p>This exact card came from ${X.v[i] >= 0 ? { pack: 'a pack', 'free pack': 'a free pack', auction: 'an auction', offer: 'an offer', swap: 'a swap', 160: 'a 160' }[X.str[X.v[i]]] || X.str[X.v[i]] : 'an earlier trade'}${X.h[i] != null ? ` and was held for ${span(X.h[i])}` : ''}.</p><table class="tb mini"><tr><td class="l">Received after fees</td><td>${N(amt(i))}</td></tr><tr><td class="l">Its cost</td><td>−${N(X.b[i])}</td></tr><tr class="tot"><td class="l">Profit</td><td>${money(X.pr[i])}</td></tr></table>${X.fr[i] >= 0 ? `<button type="button" class="lk" data-t="${X.fr[i]}">Where it came from</button>` : ''}</section>`,
      ),
    );
  else if (/^sell_/.test(X.TY[X.ty[i]]) && !g)
    body.append(h("<section><h3>Cost and profit</h3><p>Where this card came from isn't on record, so no profit is claimed.</p></section>"));
  if (g) body.append(groupBox(g));
  if (X.pk[i]) {
    const s = h('<section><h3>The pack</h3><div class="wait sm"><i></i></div></section>');
    body.append(s);
    A.loadC().then(() => {
      const q = A.CD.packs.byTx.get(i);
      s.lastElementChild.remove();
      s.append(q == null || A.CD.packs.n[q] < 0 ? h("<p>Its cards haven't been read from Real yet.</p>") : packCards(q));
    });
  }
  const nx = X.id.length,
    sold = [];
  if (X.c[i]) for (let j = 0; j < nx; j++) if (j !== i && X.c[j] === X.c[i]) sold.push(j);
  if (sold.length)
    body.append(
      h(
        `<section><h3>Same card</h3>${sold.map(j => `<button type="button" class="rl" data-t="${j}"><span>${esc(label(j))}</span><time>${dt(X.day[j])}</time><b class="${tone(amt(j))}">${X.role[j] ? sg(amt(j)) : '–'}</b></button>`).join('')}</section>`,
      ),
    );
  const f = h(
      `<section class="own"><h3>Yours</h3><textarea rows="2" maxlength="2000" placeholder="Add a note" aria-label="Note"${A.RO ? ' disabled' : ''}>${esc(nt[0])}</textarea><div class="ownr"><label class="tgl"><input type="checkbox"${nt[1] ? ' checked' : ''}> Bookmark</label></div>${X.role[i] || id[0] === 'L' ? `<label class="fl">Kind of record<select>${X.TY.map((t, k) => `<option value="${t}"${k === X.ty[i] ? ' selected' : ''}>${esc(X.types[t])}</option>`).join('')}</select></label>` : ''}<p class="mu">Your changes are kept apart from Real's records, survive every sync, and are listed under Data &amp; Sync.</p></section>`,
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
  const foot = [];
  if (ps != null)
    foot.push(
      btn('Open pass', () => {
        d.close();
        goPass(X.passes[ps]);
      }),
    );
  if (X.u[i])
    foot.push(
      h(`<a class="bt" target="_blank" rel="noopener noreferrer" href="https://www.realapp.com/${encodeURIComponent(X.u[i])}">See it on Real</a>`),
    );
  const d = sheet(label(i), body, { foot: foot.length ? foot : null });
  body.addEventListener('click', e => {
    const t = e.target.closest('[data-t]'),
      w = e.target.closest('[data-w]'),
      gg = e.target.closest('[data-g]');
    if (t) {
      d.close();
      txSheet(+t.dataset.t);
    } else if (w) {
      d.close();
      go('swaps/' + w.dataset.w);
    } else if (gg) {
      d.close();
      groupSheet(X.groups[+gg.dataset.g]);
    }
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
page(
  'transactions',
  () => {
    const X = D(),
      x = ctx();
    let f = { q: '', r0: '', r1: '', a0: '', a1: '', p0: '', p1: '', src: '', mk: 0, sort: 'new', ...LS.get('txf', {}) };
    f.q = '';
    const holder = h('<div></div>'),
      sum = h('<p class="tsum" role="status"></p>'),
      n = v => (v === '' ? null : +v);
    let cur = [];
    const run = () => {
      LS.set('txf', { ...f, q: '' });
      const q = f.q.toLowerCase(),
        r0 = n(f.r0),
        r1 = n(f.r1),
        a0 = n(f.a0),
        a1 = n(f.a1),
        p0 = n(f.p0),
        p1 = n(f.p1);
      cur = x.ix.filter(i => {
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
      sum.innerHTML = `<b>${N(cur.length)}</b> records <span>${N(o)} out</span><span>${N(s)} in</span><span class="${tone(s - o)}">${sg(s - o)}</span>`;
      holder.replaceChildren(txList(cur, { full: 1 }));
    };
    const se = h('<input type="search" class="inp" placeholder="Search names, people, notes, IDs" aria-label="Search records">');
    let tm;
    se.oninput = () => {
      clearTimeout(tm);
      tm = setTimeout(() => {
        f.q = se.value.trim();
        run();
      }, 160);
    };
    const so = h(
      `<label class="sel"><select aria-label="Sort">${[
        ['new', 'Newest'],
        ['old', 'Oldest'],
        ['big', 'Biggest'],
        ['profit', 'Most profit'],
        ['loss', 'Most loss'],
        ['rating', 'Highest rating'],
      ]
        .map(([v, l]) => `<option value="${v}"${f.sort === v ? ' selected' : ''}>${l}</option>`)
        .join('')}</select></label>`,
    );
    so.onchange = e => {
      f.sort = e.target.value;
      run();
    };
    const more = btn('Ranges', () => {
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
          ['L', 'Rax ledger'],
          ['P', 'Pack history'],
          ['B', 'Closed bids'],
          ['U', 'Closed listings'],
        ]
          .map(([v, l]) => `<button type="button" data-src="${v}" aria-pressed="${f.src === v}">${l}</button>`)
          .join('')}</div><h3>Yours</h3><div class="opts">${[
          [0, 'All'],
          [1, 'Bookmarked'],
          [2, 'With a note'],
        ]
          .map(([v, l]) => `<button type="button" data-mk="${v}" aria-pressed="${f.mk === v}">${l}</button>`)
          .join('')}</div></div>`,
      );
      const d = sheet('Ranges', b, {
        foot: [
          btn('Reset', () => {
            Object.assign(f, { r0: '', r1: '', a0: '', a1: '', p0: '', p1: '', src: '', mk: 0 });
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
    });
    const sv = btn('Saved', () => {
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
          d.close();
          set(s.S);
        } else if (z) {
          l.splice(z.dataset.x1, 1);
          LS.set('saved', l);
          d.close();
          toast('Deleted');
        }
      };
    });
    const ex = btn('Export', () => {
      const d = sheet('Export', h(`<div><p>${N(cur.length)} records, just as they're filtered now.</p></div>`), {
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
    });
    run();
    return [h1('Transactions', ''), notice(), box('tl', se, so, more, sv, ex), sum, holder];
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
    bookmarked: (X.notes[X.id[i]] || [])[1] ? 'yes' : '',
    note: (X.notes[X.id[i]] || [''])[0],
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

export { txList, txSheet };
