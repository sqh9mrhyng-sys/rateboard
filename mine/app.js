/* My Analytics: the shell - sign-in check, loading, filters, moving between sections, and the pieces every section uses. */
import * as C from './calc.js';
import { N, K, esc, h, hideTip } from './charts.js';
export let D = null,
  F = null,
  CD = null;
export const $ = (s, r = document) => r.querySelector(s),
  $$ = (s, r = document) => [...r.querySelectorAll(s)];
const LS = {
  get: (k, d) => {
    try {
      const v = localStorage.getItem('mine_' + k);
      return v == null ? d : JSON.parse(v);
    } catch (e) {
      return d;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem('mine_' + k, JSON.stringify(v));
    } catch (e) {}
  },
};
export { LS };
let tok = '';
try {
  tok = localStorage.getItem('ratebrd_token_v1') || '';
} catch (e) {}
/* Opened from the view-only link (#s=…): kept for this tab only and taken out of the address. */
let sh = '';
{
  const m = /^#s=([\w-]{24,80})$/.exec(location.hash);
  try {
    if (m) sessionStorage.setItem('mine_share', m[1]);
    sh = sessionStorage.getItem('mine_share') || '';
  } catch (e) {
    sh = m ? m[1] : '';
  }
  if (m) {
    sh = m[1];
    history.replaceState(null, '', location.pathname);
  }
}
export const RO = !!sh;
const AUTH = () => (RO ? { 'x-mine-share': sh } : { 'x-rb-token': tok });
const flying = new Map();
export function api(op, body) {
  const k = op + (body === undefined ? '' : JSON.stringify(body));
  if (RO) return Promise.reject(new Error('This is a view-only page.'));
  if (flying.has(k)) return flying.get(k);
  const p = (async () => {
    const r = await fetch('/api/mine?op=' + op, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'x-rb-token': tok, ...(body !== undefined && !(body instanceof Blob) ? { 'content-type': 'application/json' } : {}) },
      body: body === undefined ? undefined : body instanceof Blob ? body : JSON.stringify(body),
      cache: 'no-store',
    });
    const j = await r.json().catch(() => ({ error: 'No answer (' + r.status + ').' }));
    if (!r.ok) {
      const e = new Error(j.error || 'Something went wrong.');
      e.st = r.status;
      e.j = j;
      throw e;
    }
    return j;
  })().finally(() => flying.delete(k));
  flying.set(k, p);
  return p;
}
export const S = {
  pre: 'all',
  a: '',
  b: '',
  sp: [],
  se: 0,
  pl: -1,
  tm: -1,
  ra: 0,
  ty: [],
  w: -1,
  me: '',
  cf: -1,
  cmp: 1,
  by: '',
  tz: 'America/Anchorage',
  ...LS.get('f', {}),
};
export const TZ = [
  ['America/Anchorage', 'Alaska'],
  ['America/Los_Angeles', 'Pacific'],
  ['America/Denver', 'Mountain'],
  ['America/Chicago', 'Central'],
  ['America/New_York', 'Eastern'],
  ['UTC', 'UTC'],
];

/* ---- Words and numbers ---- */
export const SC = {
    nfl: '#4f86e8',
    ncaaf: '#d9803f',
    nba: '#db566f',
    ncaam: '#9a7ae6',
    nhl: '#35a5cc',
    mlb: '#2ea37a',
    wnba: '#c99a2e',
    golf: '#7f9f3a',
    soccer: '#8d9bb0',
    ufc: '#b9604c',
  },
  sc = i => SC[D.sports[i]] || '#6b7f9e',
  spn = i => C.SPN[D.sports[i]] || String(D.sports[i] || 'Not tied to a sport').toUpperCase();
export const RC = ['#8594ab', '#4f9ee8', '#5fbf7a', '#f0913a', '#e5595d', '#a77bf0', '#f2c14e', '#e0559c'];
export const sg = v => (v == null ? '–' : (Math.abs(v) < 0.5 ? '' : v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v))),
  sk = v => (v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + K(Math.abs(v))),
  tone = v => (v > 0 ? 'up' : v < 0 ? 'dn' : ''),
  pc = (v, d = 0) => (v == null || !isFinite(v) ? '–' : (v < 0 ? '−' : '') + Math.abs(v).toFixed(d) + '%'),
  d1 = v => (v == null || !isFinite(v) ? '–' : (Math.round(v * 10) / 10 || 0).toLocaleString('en-US').replace('-', '−'));
export const dt = (d, y = 1) =>
    new Date(C.iso(d) + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(y ? { year: 'numeric' } : {}) }),
  when = at => zoned(at, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }, 'w'),
  clock = at => zoned(at, { hour: 'numeric', minute: '2-digit' }, 'c');
/* One formatter for each kind and zone, kept: building one for every record made an export of the whole history take half a minute. */
const FMT = new Map(),
  zoned = (at, o, k) => {
    let f = FMT.get(k + S.tz);
    if (!f) FMT.set(k + S.tz, (f = new Intl.DateTimeFormat('en-US', { timeZone: S.tz, ...o })));
    return f.format(at);
  };
export const span = ms => {
  if (ms == null) return '–';
  const s = Math.round(ms / 1000),
    m = s / 60,
    hh = m / 60,
    d = hh / 24;
  return s < 60
    ? s + ' sec'
    : m < 60
      ? Math.round(m) + ' min'
      : hh < 36
        ? Math.round(hh) + ' hr'
        : d < 60
          ? Math.round(d) + ' days'
          : Math.round(d / 30.4) + ' months';
};
export const pname = i => (i >= 0 ? D.players[i][2] || 'Player ' + D.players[i][1] : ''),
  person = w => (w >= 0 ? D.people[w] || 'Unnamed collector' : ''),
  rar = r => (r ? `<span class="rt" style="--c:${RC[r]}">${C.RAR[r]}</span>` : '');
const mono = n =>
  String(n || '?')
    .split(/\s+/)
    .map(x => x[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
export const face = (av, name, z = 28, team) =>
  av
    ? `<img class="fc" src="https://media.realapp.com/assets/${team ? 'teams' : 'players'}/default/small/${esc(av)}.webp" alt="" width="${z}" height="${z}" loading="lazy" decoding="async" data-m="${esc(mono(name))}">`
    : `<span class="fc" style="width:${z}px;height:${z}px" aria-hidden="true">${esc(mono(name))}</span>`;
export const pface = (i, z) => (i >= 0 ? face(D.players[i][3], pname(i), z) : ''),
  passface = (p, z) => face(p.av, p.name, z, p.team);
document.addEventListener(
  'error',
  e => {
    const i = e.target;
    if (i.tagName === 'IMG' && i.classList.contains('fc')) {
      const s = h(`<span class="fc" style="width:${i.width}px;height:${i.height}px" aria-hidden="true">${esc(i.dataset.m)}</span>`);
      i.replaceWith(s);
    }
  },
  true,
);
export const tag = (t, c) => `<span class="tg${c ? ' ' + c : ''}">${t}</span>`,
  est = '<span class="est" title="Estimated"><span aria-hidden="true">est.</span><span class="vh">estimated</span></span>';
const proj = '<span class="est" title="Projected"><span aria-hidden="true">proj.</span><span class="vh">projected</span></span>';

/* Every headline figure explains itself: what kind of number it is and how it's worked out. */
export const KIND = {
  v: ['Actual', "From Real's own records."],
  r: ['Worked out', "Rebuilt from real records, then fitted to Real's totals."],
  e: ['Estimated', 'Based on market prices, not on a sale you made.'],
  p: ['Projected', 'Assumes your recent pace carries on.'],
};
export const EX = {
  spend: [
    'v',
    "Every rax you paid: packs, passes, auctions won, accepted offers and listing fees. Lost bids and listings that didn't sell are never counted. Both halves of a swap are here because you do pay for the cards you receive; the sales side has what you were paid for the cards you gave.",
  ],
  sales: ['v', "What reached your balance from cards you sold, after Real's cut."],
  earn: [
    'v',
    'Rax credited to you: pass earnings, On This Day claims, prestige and other rewards. With a sport, player, team or season picked, it comes from what each pass earned instead.',
  ],
  net: ['v', 'Earnings + sales − spending.'],
  cost: ['v', 'Spending − sales. Swaps cancel out here, so this is what collecting has really cost before earnings.'],
  realized: [
    'v',
    "Sales where the exact card was followed from the day you got it: what you received after fees, less what that card cost. Cards whose cost isn't known claim no profit.",
  ],
  value: [
    'e',
    "The rating of each pass you hold, times what a rating point of that player usually sold for on Bulk in the last 45 days, less Real's 10%. With fewer than 3 sales, his season's usual price is used. Passes with no price are left out, and so are team passes, because they count the same player cards again.",
  ],
  ret: ['e', 'Net cash flow + estimated value of what you still hold.'],
  roi: ['e', '(Earnings + sales + estimated value − spending) ÷ spending.'],
  back: ['v', '(Earnings + sales) ÷ spending. No estimates in it.'],
  beven: ['p', "What's still not recovered ÷ your average daily earnings and sales profit over the last 30 days. It assumes you stop spending."],
  alloc: [
    'r',
    "What this pass cost you. A pack's exact price is shared between its cards by rating. Cards you trade take their cost with them to the player you receive, so one 200 rax pack is only ever 200 rax.",
  ],
  direct: ['v', "Rax paid for this player's own packs, cards and pass, before anything moved in swaps."],
  life: [
    'v',
    "The number Real shows on each pass, added up. It already includes On This Day claims. Passes you no longer had when the import began aren't in it.",
  ],
  passes: ['v', "What Real paid you for your passes in these dates. For All time it's the number shown on each pass instead."],
  est: [
    'r',
    "His games from the day you got the pass, each at the multiplier your rating gave you that day, fitted so the days add up to Real's total for the pass.",
  ],
  luck: [
    'r',
    "Each player pack is compared with the plays in that player's pool. The pool on file is today's, so packs from a season still being played are an estimate.",
  ],
};
export function explain(title, k, extra) {
  const e = EX[k] || ['v', ''];
  sheet(title, `<p class="kd k${e[0]}"><b>${KIND[e[0]][0]}</b> ${KIND[e[0]][1]}</p><p>${e[1]}</p>${extra || ''}`);
}

/* ---- Sheets: a drawer on a computer, a bottom sheet on a phone ---- */
let sheets = 0;
export function sheet(title, body, o = {}) {
  hideTip();
  const d = h(
      `<dialog class="sh${o.wide ? ' wide' : ''}" aria-labelledby="shh${++sheets}"><div class="shi"><header><h2 tabindex="-1" id="shh${sheets}">${title}</h2><button type="button" class="ib" aria-label="Close" data-x><svg viewBox="0 0 20 20"><path d="m5 5 10 10M15 5 5 15"/></svg></button></header><div class="shb"></div>${o.foot ? '<footer></footer>' : ''}</div></dialog>`,
    ),
    b = $('.shb', d);
  typeof body === 'string' ? (b.innerHTML = body) : b.append(body);
  if (o.foot) $('footer', d).append(...[].concat(o.foot));
  d.addEventListener('click', e => {
    if (e.target === d || e.target.closest('[data-x]')) d.close();
  });
  d.addEventListener('close', () => {
    d.remove();
    if (o.done) o.done();
  });
  document.body.append(d);
  d.showModal();
  /* Start at the title: a phone would otherwise ring the close button as if it had been picked. */
  $('h2', d).focus({ preventScroll: true });
  return d;
}
let tt;
export function toast(t, bad) {
  let e = $('#toast');
  if (!e) {
    e = h('<div id="toast" role="status"></div>');
  }
  ($$('dialog[open]').pop() || document.body).append(e);
  e.textContent = t;
  e.className = bad ? 'bad on' : 'on';
  clearTimeout(tt);
  tt = setTimeout(() => {
    e.className = '';
  }, 3600);
}

/* ---- Lists of figures: label, number, change on the period before ---- */
export function facts(rows, o = {}) {
  const el = h(
    `<ul class="fx${o.cls ? ' ' + o.cls : ''}">${rows
      .filter(Boolean)
      .map((r, i) => {
        const [l, v, x = {}] = r,
          ch = x.p != null && ctx().R.prev && S.cmp && isFinite(x.now) ? delta(x.now, x.p, x.good) : '';
        const on = x.go || x.ex;
        return `<li><${on ? `button type="button" data-i="${i}"` : 'div'} class="fxr${on ? '' : ' st'}"><span class="fxl">${esc(l)}${x.k === 'p' ? ' ' + proj : x.k === 'e' ? ' ' + est : ''}</span> <span class="fxv ${x.c || ''}">${v}${x.s ? `<small>${x.s}</small>` : ''}${ch}</span></${on ? 'button' : 'div'}></li>`;
      })
      .join('')}</ul>`,
  );
  const l = rows.filter(Boolean);
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const [t, , x = {}] = l[b.dataset.i];
    if (x.go) x.go();
    else if (x.ex) explain(t, x.ex, x.more);
  };
  return el;
}
export function delta(a, b, good = 1) {
  if (!b && !a) return '';
  if (!b) return '<small class="dl">new</small>';
  const p = ((a - b) / Math.abs(b)) * 100,
    c = Math.abs(p) < 0.5 ? '' : p > 0 === good > 0 ? 'up' : 'dn';
  return `<small class="dl ${good ? c : ''}">${p > 0 ? '<span aria-hidden="true">▲</span><span class="vh">up </span>' : p < 0 ? '<span aria-hidden="true">▼</span><span class="vh">down </span>' : ''} ${Math.abs(p) > 999 ? '999%+' : Math.abs(p).toFixed(0) + '%'}</small>`;
}

/* The 2 to 4 figures a section is about. Same rows as facts(); each one opens its records or explains itself. */
export function tiles(rows, o = {}) {
  const l = rows.filter(Boolean),
    el = h(
      `<div class="tls n${l.length}${o.cls ? ' ' + o.cls : ''}" role="list">${l
        .map((r, i) => {
          const [t, v, x = {}] = r,
            ch = x.p != null && ctx().R.prev && S.cmp && isFinite(x.now) ? delta(x.now, x.p, x.good) : '',
            on = x.go || x.ex;
          return `<div role="listitem"><${on ? `button type="button" data-i="${i}"` : 'div'} class="tle"><span class="tll">${esc(t)}${x.k === 'e' ? ' ' + est : x.k === 'p' ? ' ' + proj : ''}</span><b class="${x.c || ''}">${v}</b>${ch || x.s ? `<span class="tls2">${ch}${x.s || ''}</span>` : ''}</${on ? 'button' : 'div'}></div>`;
        })
        .join('')}</div>`,
    );
  el.onclick = e => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    const [t, , x = {}] = l[b.dataset.i];
    if (x.go) x.go();
    else explain(t, x.ex, x.more);
  };
  return el;
}
/* The answer in one plain sentence, above the figures. tone: up, dn or wr. */
export const lead = (html, tone) => h(`<p class="lead${tone ? ' ' + tone : ''}">${html}</p>`);
/* Detail that isn't needed to get the point: folded on a phone, open on a computer (open: 1 always, 0 never). make() runs the first
   time it opens. Remembers what you did. */
export function fold(id, title, make, o = {}) {
  const k = 'fold_' + id,
    was = LS.get(k, null),
    open = was != null ? was : o.open != null ? o.open : !PH.matches,
    el = h(
      `<details class="fold"${open ? ' open' : ''}><summary><span><b>${title}</b>${o.note ? `<small>${o.note}</small>` : ''}</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 8 4 4 4-4"/></svg></summary><div class="fob"></div></details>`,
    ),
    b = $('.fob', el);
  let done = 0;
  const fill = () => {
    if (done || !el.open) return;
    done = 1;
    const c = typeof make === 'function' ? make() : make;
    b.append(...[].concat(c).filter(Boolean));
  };
  fill();
  $('summary', el).addEventListener('click', () => setTimeout(() => LS.set(k, el.open ? 1 : 0)));
  el.addEventListener('toggle', fill);
  return el;
}
/* Parts of one section, one at a time: [[key, 'Name', () => elements]]. The part you were on is remembered. */
export function parts(id, list, label) {
  const l = list.filter(Boolean),
    k = 'part_' + id,
    el = h(
      `<section class="pts"><div class="ptb" role="tablist" aria-label="${esc(label || 'Parts of this section')}"></div><div class="ptc" role="tabpanel"></div></section>`,
    ),
    tb = $('.ptb', el),
    c = $('.ptc', el);
  let cur = LS.get(k, l[0][0]);
  if (!l.some(x => x[0] === cur)) cur = l[0][0];
  tb.innerHTML = l.map(([v, n]) => `<button type="button" role="tab" id="pt_${id}_${v}" data-v="${v}">${n}</button>`).join('');
  c.id = 'ptc_' + id;
  const draw = () => {
    $$('button', tb).forEach(b => {
      const on = b.dataset.v === cur;
      b.setAttribute('aria-selected', on);
      b.setAttribute('aria-controls', c.id);
      b.tabIndex = on ? 0 : -1;
    });
    c.setAttribute('aria-labelledby', `pt_${id}_${cur}`);
    c.replaceChildren(...[].concat(l.find(x => x[0] === cur)[2]()).filter(Boolean));
  };
  const to = v => {
    if (v === cur) return;
    cur = v;
    LS.set(k, v);
    draw();
    const b = $(`[data-v="${v}"]`, tb);
    b.scrollIntoView({ block: 'nearest', inline: 'center' });
  };
  tb.onclick = e => {
    const b = e.target.closest('button');
    if (b) to(b.dataset.v);
  };
  tb.onkeydown = e => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const i = (l.findIndex(x => x[0] === cur) + d + l.length) % l.length;
    to(l[i][0]);
    $(`[data-v="${l[i][0]}"]`, tb).focus();
  };
  draw();
  el._to = to;
  return el;
}

/* ---- Tables. cols: [{ k, n, f (html), v (sort value), l (left), hide: 1 (left out on a phone unless picked), t (hint),
   m: 1 (the figure a phone card leads with; without it, the column it's sorted by, else the last one),
   pl (its label on a phone card, '' for none) }]
   On a phone each row is a card: the first column is its name, the m column its figure, the rest go on a second line. ---- */
export const PH = matchMedia('(max-width: 699px)');
const drawn = new Set();
PH.addEventListener('change', () => {
  for (const r of drawn) {
    const el = r.deref();
    if (el && el.isConnected) el._redraw();
    else drawn.delete(r);
  }
});
export function table(id, cols, rows, o = {}) {
  let sort = o.sort || null,
    dir = o.dir || -1,
    shown = PH.matches ? o.pn || Math.min(o.n || 25, 12) : o.n || 25,
    phone = LS.get('cols_' + id, null);
  const el = h('<div class="tbw"></div>');
  if (!rows.length) {
    el.innerHTML = `<p class="nil">${o.nil || 'Nothing here for these filters.'}</p>`;
    el._redraw = r => {
      if (r && r.length) el.replaceWith(table(id, cols, r, o));
    };
    return el;
  }
  const top = h('<div class="tbt"><span class="mu"></span><button type="button" class="bt sm">Sort and figures</button></div>'),
    host = h('<div class="tw"></div>'),
    more = h('<button type="button" class="more"></button>'),
    vis = c => c === cols[0] || (phone ? phone.includes(c.k) : !c.hide),
    lead1 = () => cols.find(c => c.m && vis(c)) || cols.find(c => c.k === sort && c !== cols[0] && vis(c)) || cols.slice(1).filter(vis).pop();
  let l = rows;
  const by = k => {
    if (sort === k) dir = -dir;
    else {
      sort = k;
      const c = cols.find(x => x.k === k),
        w = rows.find(r => c.v(r) != null);
      dir = w && typeof c.v(w) === 'string' ? 1 : -1;
    }
  };
  const draw = () => {
    l = rows;
    if (sort) {
      const v = cols.find(x => x.k === sort).v;
      l = [...rows].sort((a, b) => {
        const x = v(a),
          y = v(b);
        if (x == null) return y == null ? 0 : 1;
        if (y == null) return -1;
        return (typeof x === 'string' ? x.localeCompare(y) : x - y) * dir;
      });
    }
    const part = l.slice(0, shown);
    if (PH.matches) {
      const L = lead1(),
        rest = cols.slice(1).filter(c => vis(c) && c !== L);
      host.innerHTML = `<ul class="cds">${part
        .map((r, i) => {
          const li = rest.map(c => [c, c.f(r, i)]).filter(x => String(x[1]).trim() !== '' && x[1] !== '–');
          return `<li class="cd${o.go ? ' go' : ''}" data-r="${i}"><div class="cd1">${o.go ? `<button type="button" class="cdt">${cols[0].f(r, i)}</button>` : `<div class="cdt">${cols[0].f(r, i)}</div>`}${L ? `<div class="cdv ${L.c ? L.c(r) : ''}"><b>${L.f(r, i)}</b>${(L.pl ?? L.n) ? `<small>${L.pl ?? L.n}</small>` : ''}</div>` : ''}</div>${li.length ? `<div class="cd2">${li.map(([c, v]) => `<span class="${c.c ? c.c(r) : ''}">${(c.pl ?? c.n) ? `<small>${c.pl ?? c.n}</small> ` : ''}${v}</span>`).join('')}</div>` : ''}</li>`;
        })
        .join('')}</ul>`;
    } else
      host.innerHTML = `<table class="tb"><thead><tr>${cols.map(c => `<th scope="col" class="${c.l ? 'l' : ''}"${sort === c.k ? ` aria-sort="${dir < 0 ? 'descending' : 'ascending'}"` : ''}${c.t ? ` title="${esc(c.t)}"` : ''}>${c.v ? `<button type="button" data-s="${c.k}">${c.n}</button>` : c.n}</th>`).join('')}</tr></thead><tbody>${part
        .map(
          (r, i) =>
            `<tr${o.go ? ` tabindex="0"` : ''} data-r="${i}">${cols.map(c => `<td class="${c.l ? 'l ' : ''}${c.c ? c.c(r) : ''}">${c.f(r, i)}</td>`).join('')}</tr>`,
        )
        .join('')}</tbody></table>`;
    const sc = cols.find(c => c.k === sort);
    $('span', top).textContent = `${l.length > shown ? `${N(shown)} of ${N(l.length)}` : N(l.length)}${
      sc
        ? `, by ${String(sc.n)
            .replace(/<[^>]+>/g, '')
            .replace(/,? est\.$/, '')
            .toLowerCase()}`
        : ''
    }`;
    top.hidden = !PH.matches || rows.length < 8 || (cols.filter(c => c.v).length < 2 && cols.length < 4);
    more.hidden = l.length <= shown;
    more.textContent = `Show ${N(Math.min(PH.matches ? 25 : 50, l.length - shown))} more`;
  };
  host.onclick = e => {
    const s = e.target.closest('[data-s]');
    if (s) {
      by(s.dataset.s);
      draw();
      $(`[data-s="${sort}"]`, host).focus();
      return;
    }
    const r = e.target.closest('[data-r]');
    if (r && o.go && (!e.target.closest('a,button,input,select') || e.target.closest('.cdt'))) o.go(l[r.dataset.r]);
  };
  host.onkeydown = e => {
    const r = e.target.closest('tr[data-r]');
    if (!r || !o.go || e.target !== r) return;
    if (e.key === 'Enter') o.go(l[r.dataset.r]);
    else if (e.key === 'ArrowDown' && r.nextElementSibling) {
      e.preventDefault();
      r.nextElementSibling.focus();
    } else if (e.key === 'ArrowUp' && r.previousElementSibling) {
      e.preventDefault();
      r.previousElementSibling.focus();
    }
  };
  more.onclick = () => {
    const was = shown;
    shown += PH.matches ? 25 : 50;
    draw();
    const n = $(`[data-r="${was}"]`, host);
    if (n) ($('.cdt', n) || n).focus({ preventScroll: true });
  };
  $('button', top).onclick = () => {
    const sb = cols.filter(c => c.v),
      now = () => cols.slice(1).filter(vis),
      body = h('<div></div>'),
      paint = () => {
        body.innerHTML = `${sb.length > 1 ? `<h3>Sort by</h3><div class="opts">${sb.map(c => `<button type="button" data-by="${c.k}" aria-pressed="${sort === c.k}">${c.n}${sort === c.k ? `<span aria-hidden="true">${dir < 0 ? ' ↓' : ' ↑'}</span><span class="vh">, ${dir < 0 ? 'descending' : 'ascending'}</span>` : ''}</button>`).join('')}</div><p class="mu">Tap the same one again to turn the order round.</p>` : ''}${
          cols.length > 3
            ? `<h3>Figures to show</h3><div class="ck1">${cols
                .slice(1)
                .map(c => `<label><input type="checkbox" value="${c.k}"${now().includes(c) ? ' checked' : ''}> ${c.n}</label>`)
                .join('')}</div>`
            : ''
        }`;
      },
      done = h('<button type="button" class="bt pri">Done</button>'),
      d = sheet('Sort and figures', body, { foot: done });
    paint();
    done.onclick = () => d.close();
    body.onclick = e => {
      const b = e.target.closest('[data-by]');
      if (!b) return;
      by(b.dataset.by);
      if (phone && !phone.includes(sort)) LS.set('cols_' + id, (phone = [...phone, sort]));
      paint();
      draw();
      $(`[data-by="${sort}"]`, body).focus();
    };
    body.onchange = () => {
      phone = $$('input:checked', body).map(i => i.value);
      LS.set('cols_' + id, phone);
      draw();
    };
  };
  el.append(top, host, more);
  draw();
  el._redraw = r => {
    if (r) rows = r;
    draw();
  };
  drawn.add(new WeakRef(el));
  return el;
}
export const seg = (opts, cur, on, label) => {
  const el = h(
    `<div class="seg" role="group" aria-label="${esc(label || '')}">${opts.map(([v, n]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${n}</button>`).join('')}</div>`,
  );
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b || b.getAttribute('aria-pressed') === 'true') return;
    $$('button', el).forEach(x => x.setAttribute('aria-pressed', x === b));
    on(b.dataset.v);
  };
  return el;
};
export const row = (...c) => {
    const e = h('<div class="rw"></div>');
    e.append(...c.filter(Boolean));
    return e;
  },
  box = (cls, ...c) => {
    const e = h(`<div class="${cls}"></div>`);
    e.append(...c.filter(Boolean));
    return e;
  };

/* Redrawing a part of the page must not drop keyboard focus: the same control (or the nearest thing) gets it back. */
function hold(root, sel) {
  const a = document.activeElement;
  if (!a || a === root || !root.contains(a)) return () => {};
  const key = ['data-p', 'data-more', 'data-f', 'data-find', 'data-v', 'data-s', 'data-i'].find(k => a.hasAttribute(k)),
    q = key ? `${a.tagName}[${key}="${CSS.escape(a.getAttribute(key))}"]` : a.tagName,
    i = [...root.querySelectorAll(q)].indexOf(a);
  return () => {
    const l = root.querySelectorAll(q);
    (l[i] || root.querySelector(sel) || root).focus({ preventScroll: true });
  };
}

/* ---- What's picked right now ---- */
let CX = null;
export function ctx() {
  if (CX) return CX;
  const R = C.range(S, D),
    ix = C.pick(D, S, R.a, R.b),
    all = S.pre === 'all',
    T = C.totals(D, ix),
    prev = R.prev && S.cmp ? C.totals(D, C.pick(D, S, R.pa, R.pb)) : null;
  CX = { R, ix, T, prev, all, by: C.bucketOf(R.len, S.by) };
  CX.pass = () => CX._p || (CX._p = F ? C.perPass(D, F, S, R.a, R.b, all) : new Map());
  CX.passPrev = () => (F && R.prev && S.cmp ? CX._q || (CX._q = C.perPass(D, F, S, R.pa, R.pb, false)) : null);
  if (F && C.narrow(S)) {
    const fix = (t, m) => {
      t.earn = 0;
      for (const x of m.values()) t.earn += x.earn;
      t.game = t.earn;
      t.net = t.earn + t.sales - t.spend;
      t.fromPasses = 1;
    };
    fix(T, CX.pass());
    if (prev) fix(prev, CX.passPrev());
  } /* Pass earnings are the number Real shows on each pass, added up (Dennis, 2026-12-22). That number already holds On This Day
     claims. A shorter period uses the ledger, because a pass's number has no dates. Until the ledger is complete the cash
     flow stays with the ledger's own dates, so a lifetime of earnings is never set against a few weeks of spending. */
  const pe = t => t.game + t.otd;
  T.pass = pe(T);
  T.other = T.earn - pe(T);
  if (prev) {
    prev.pass = pe(prev);
    prev.other = prev.earn - pe(prev);
  }
  if (all) {
    T.pass = D.passes.reduce((a, p) => a + (C.passOk(p, S) ? p.earned || 0 : 0), 0);
    T.life = 1;
    if (C.narrow(S)) T.other = 0;
    if (D.led || C.narrow(S)) {
      T.earn = T.pass + T.other;
      T.net = T.earn + T.sales - T.spend;
    }
  } else if (C.narrow(S)) {
    T.pass = T.earn;
    T.other = 0;
    if (prev) {
      prev.pass = prev.earn;
      prev.other = 0;
    }
  }
  CX.val = () => D.passes.filter(p => C.passOk(p, S)).reduce((a, p) => a + (p.val || 0), 0);
  return CX;
}
export function set(p, quiet) {
  Object.assign(S, p);
  CX = null;
  LS.set('f', { ...S });
  if (!quiet) {
    bar();
    show(1);
  }
}
const NONE = { sp: [], se: 0, pl: -1, tm: -1, ra: 0, ty: [], w: -1, me: '', cf: -1 };
export const clear = () => set({ ...NONE });
export const xlab = (b, by) => {
    const d = new Date(C.iso(b[0]) + 'T12:00');
    return by === 'month'
      ? d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }).replace(' ', " '")
      : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  },
  xfull = (b, by) =>
    by === 'day'
      ? dt(b[0])
      : by === 'month'
        ? new Date(C.iso(b[0]) + 'T12:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
        : `${dt(b[0], 0)} – ${dt(b[1])}`;
/* The records behind a figure or a bar. */
export const records = (p = {}, days) => {
  const q = { ...p };
  if (days) {
    q.pre = 'custom';
    q.a = C.iso(days[0]);
    q.b = C.iso(days[1]);
  }
  visit(q, 'transactions');
};
/* Open a section with filters that are only for that visit: coming back to where you were brings your own ones back, unless you
   changed them in between. */
let trip = null;
export const visit = (q, to) => {
  const from = location.hash,
    old = { ...S };
  set(q, 1);
  bar();
  trip = from === '#' + to ? null : { from, old, now: JSON.stringify(S) };
  go(to);
};
const home = () => {
  if (!trip || location.hash !== trip.from) return;
  if (JSON.stringify(S) === trip.now) {
    set(trip.old, 1);
    bar();
  }
  trip = null;
};

/* ---- Moving around ---- */
export const NAV = [
  ['overview', 'Overview', 'M3 3h6v8H3zM11 3h6v5h-6zM11 10h6v7h-6zM3 13h6v4H3z'],
  ['portfolio', 'Portfolio', 'M3 16.5h14M4.5 13l3.5-4 3 2.5L16 5M12.5 5H16v3.5'],
  ['players', 'Players', 'M10 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 17c.4-3.2 2.7-5 6-5s5.600 1.800 6 5'],
  ['sports', 'Sports', 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM3 10h14M10 3c2.500 2 2.500 12 0 14M10 3c-2.500 2-2.500 12 0 14'],
  ['packs', 'Packs', 'M5 3.500h10v13H5zM5 6.500h10M8.500 11.500l1.500-2 1.500 2-1.500 2z'],
  ['market', 'Market', 'M3.500 7 5 3.500h10L16.500 7M4 7v9.500h12V7M3.500 7h13M8 16.500V11h4v5.500'],
  ['swaps', 'Swaps', 'M4 7.500h11l-3-3M16 12.500H5l3 3'],
  ['160s', '160s', 'M4 6h8M4 10h12M4 14h6M14.500 12.500v4M12.500 14.500h4'],
  [
    'earnings',
    'Earnings',
    'M10 3v14M13.500 6.200C12.800 5.200 11.500 4.800 10 4.800c-2 0-3.500.9-3.500 2.500 0 3.500 7.200 1.700 7.200 5.300 0 1.700-1.600 2.700-3.700 2.700-1.800 0-3.200-.6-3.900-1.800',
  ],
  [
    'records',
    'Records',
    'M6 3.500h8v4a4 4 0 0 1-8 0zM6 5H3.500c0 2.500 1 3.500 2.700 3.700M14 5h2.500c0 2.500-1 3.500-2.700 3.700M10 11.500v3M7 16.500h6',
  ],
  ['transactions', 'Transactions', 'M4 5h12M4 8.500h12M4 12h12M4 15.500h7'],
  ['insights', 'Insights', 'M7 13.500c-1.700-1-2.500-2.500-2.500-4.300a5.500 5.500 0 0 1 11 0c0 1.800-.8 3.300-2.500 4.300v1.500H7zM8 17.500h4'],
  ['data', 'Your data', 'M16 8.500A6.300 6.300 0 0 0 4.600 7M4 3.500V7h3.500M4 11.500A6.300 6.300 0 0 0 15.400 13M16 16.500V13h-3.500'],
];
/* On a phone: five tabs at the bottom, and the sections that belong together side by side at the top of the page. */
const GRP = [
  ['Overview', 'overview', ['overview', 'earnings', 'records', 'insights']],
  ['Collection', 'players', ['players', 'portfolio', 'sports']],
  ['Packs', 'packs', ['packs']],
  ['Trading', 'market', ['market', 'swaps', '160s', 'transactions']],
];
const ABOUT = {
  overview: 'What went in, what came back',
  portfolio: 'What you hold and what it is worth',
  players: 'Every pass, best to worst',
  sports: 'Each sport on its own',
  packs: 'Every pack and what was in it',
  market: 'Auctions and offers',
  swaps: 'Both sides of every swap',
  '160s': 'Cards bought and sold at 160',
  earnings: 'What your passes paid, day by day',
  records: 'Your bests and worsts',
  transactions: 'Every single rax movement',
  insights: 'What the numbers say',
  data: 'Checks, backups and the view-only link',
};
const ico = p => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${p}"/></svg>`;
const PG = {};
export const page = (k, f, o = {}) => {
  PG[k] = { f, ...o };
};
export const go = (p, rep) => {
  const u = '#' + p;
  if (location.hash === u) show();
  else if (rep) {
    history.replaceState(null, '', u);
    show();
  } else {
    tapped = 1;
    location.hash = u;
  }
};
export const goPass = p => go('players/' + encodeURIComponent(p.k));
const cur0 = () => (location.hash.slice(1) || 'overview').split('/')[0],
  NV = k => NAV.find(x => x[0] === k),
  mine = () => NAV.filter(x => !(RO && x[0] === 'data'));
function nav() {
  const cur = cur0(),
    g = GRP.find(x => x[2].includes(cur));
  $('#nav').innerHTML = mine()
    .map(([k, n, p]) => `<a href="#${k}"${k === cur ? ' aria-current="page"' : ''} title="${n}">${ico(p)}<span>${n}</span></a>`)
    .join('');
  $('#tabs').innerHTML =
    GRP.map(([n, k]) => `<a href="#${k}"${g && g[1] === k ? ' aria-current="true"' : ''}>${ico(NV(k)[2])}<span>${n}</span></a>`).join('') +
    `<button type="button"${g ? '' : ' aria-current="true"'} aria-haspopup="dialog">${ico('M4 5.500h12M4 10h12M4 14.500h12')}<span>More</span></button>`;
  $('#tabs button').onclick = all;
}
/* The other sections of the same tab. */
const sibs = k => {
  const g = GRP.find(x => x[2].includes(k));
  return g && g[2].length > 1
    ? h(
        `<nav class="sib" aria-label="${g[0]} sections">${g[2].map(x => `<a href="#${x}"${x === k ? ' aria-current="page"' : ''}>${NV(x)[1]}</a>`).join('')}</nav>`,
      )
    : null;
};
function all() {
  const d = sheet(
    'All sections',
    `<nav class="alls" aria-label="All sections">${mine()
      .map(
        ([k, n, p]) => `<a href="#${k}"${k === cur0() ? ' aria-current="page"' : ''}>${ico(p)}<span><b>${n}</b><small>${ABOUT[k]}</small></span></a>`,
      )
      .join('')}<a href="/">${ico('M12 5l-5 5 5 5')}<span><b>Back to Rax Academy</b></span></a></nav>`,
  );
  d.addEventListener('click', e => {
    if (e.target.closest('a')) d.close();
  });
}
let seq = 0,
  here = '',
  tapped = 0;
const spots = new Map(); /* where you were on each page, for Back */
addEventListener('click', e => {
  if (e.target.closest && e.target.closest('a[href^="#"]')) tapped = 1;
});
/* Nothing to show because of what's picked: one tap back to everything. */
function wayOut(v) {
  const dates = S.pre !== 'all',
    picked = chips().length > 0,
    at = $('.lead', v);
  if (!at || !(dates || picked) || (ctx().ix.length && $('.tls, .tbw, .txtools, .pts', v))) return;
  const b = h(`<button type="button" class="bt">${picked ? (dates ? 'Clear dates and filters' : 'Clear filters') : 'Show all time'}</button>`);
  b.onclick = () => set({ ...NONE, pre: 'all' });
  at.after(box('', b));
}
export async function show(keep) {
  if (!D) return;
  const [k0, ...rest] = decodeURIComponent(location.hash.slice(1) || 'overview').split('/'),
    k = PG[k0] && !(RO && k0 === 'data') ? k0 : 'overview',
    P = PG[k],
    v = $('#view'),
    me = ++seq,
    y = scrollY;
  nav();
  document.title = (NAV.find(x => x[0] === k) || [])[1] + (RO ? " – Dennis's stats" : ' – My Analytics');
  hideTip();
  $('#fb').hidden = false;
  $('#fb').classList.toggle('few', !!P.nobar);
  if (P.need && !F && P.need.includes('F')) {
    v.innerHTML = wait();
    await loadF();
    if (me !== seq) return;
  }
  if (P.need && P.need.includes('C') && !CD) {
    v.innerHTML = wait();
    await loadC();
    if (me !== seq) return;
  }
  try {
    const back = keep ? hold(v, 'h1') : null,
      l = [].concat(P.f(...rest)).filter(Boolean);
    v.replaceChildren(...[P.f && !rest.length ? sibs(k) : null, ...l].filter(Boolean));
    v.dataset.p = k;
    if (!P.nobar && k !== 'portfolio') wayOut(v);
    v.setAttribute('aria-label', $('h1', v)?.textContent || (NAV.find(x => x[0] === k) || [])[1]); /* read out when the page changes */
    if (back) back();
  } catch (e) {
    console.error(e);
    v.innerHTML = `<div class="nil"><b>This section didn't load.</b><p>${esc(e.message)}</p></div>`;
  }
  if (keep) scrollTo(0, y);
  else {
    const at = tapped ? 0 : spots.get(location.hash) || 0;
    tapped = 0;
    here = location.hash;
    scrollTo(0, at);
    if (document.body.classList.contains('in') && !$('dialog[open]')) v.focus({ preventScroll: true });
  }
}
const wait = () => '<div class="wait" role="status"><i></i>Loading your history</div>';
async function file(f) {
  const r = await fetch('/api/mine?op=data&f=' + f, { headers: AUTH(), cache: 'no-store' });
  if (!r.ok) {
    const e = new Error('st' + r.status);
    e.st = r.status;
    throw e;
  }
  return r.json();
}
let pF, pC;
export const loadF = () =>
    pF ||
    (pF = file('daily').then(x => {
      F = x;
      CX = null;
    })),
  loadC = () =>
    pC ||
    (pC = file('cards').then(x => {
      const c = x.c,
        P = x.packs;
      P.cards = P.id.map(() => []);
      for (let i = 0; i < c.id.length; i++) if (c.pk[i] >= 0) P.cards[c.pk[i]].push(i);
      P.byTx = new Map(P.tx.map((t, i) => [t, i]));
      c.at = new Map(c.id.map((id, i) => [id, i]));
      CD = x;
    }));
export async function reload(quiet) {
  const early = file('daily'); /* asked for alongside, so it isn't a second wait */
  early.catch(() => {});
  const x = await file('core');
  D = C.prep(x, S.tz);
  CX = null;
  F = CD = pF = pC = null;
  for (const k of ['pl', 'tm', 'w']) if (S[k] >= 0 && LS.get('v') !== D.passes.length + ':' + D.players.length) S[k] = -1;
  LS.set('v', D.passes.length + ':' + D.players.length);
  pF = early.then(y => {
    F = y;
    CX = null;
  });
  await pF;
  bar();
  if (!quiet) show(1);
}

/* ---- Filters ---- */
const years = () => {
  const a = +C.iso(D.first).slice(0, 4),
    b = +C.iso(D.today).slice(0, 4),
    l = [];
  for (let y = b; y >= a; y--) l.push('y' + y);
  return l;
};
export const preName = p => C.PRE[p] || String(p).slice(1);
export function chips() {
  const l = [];
  for (const s of S.sp) l.push([spn(s), () => set({ sp: S.sp.filter(x => x !== s) })]);
  if (S.se) l.push(['Season ' + (S.sp.length === 1 ? C.seasonName(D.sports[S.sp[0]], S.se) : S.se), () => set({ se: 0 })]);
  if (S.pl >= 0) l.push([pname(S.pl), () => set({ pl: -1 })]);
  if (S.tm >= 0) l.push([(D.teams[S.tm] || [])[2] || 'Team', () => set({ tm: -1 })]);
  if (S.ra) l.push([C.RAR[S.ra], () => set({ ra: 0 })]);
  for (const t of S.ty) l.push([D.types[D.TY[t]], () => set({ ty: S.ty.filter(x => x !== t) })]);
  if (S.w >= 0) l.push([person(S.w), () => set({ w: -1 })]);
  if (S.me) l.push([C.METHOD[S.me], () => set({ me: '' })]);
  if (S.cf >= 0) l.push([C.CONF[S.cf], () => set({ cf: -1 })]);
  return l;
}
export function bar() {
  const b = $('#fb'),
    l = chips(),
    R = ctx().R;
  const P5 = {
      d7: ['7D', 'Last 7 days'],
      d30: ['30D', 'Last 30 days'],
      d90: ['90D', 'Last 90 days'],
      ytd: ['YTD', 'This year'],
      all: ['All', 'All time'],
    },
    own = !P5[S.pre],
    back = hold(b, '[data-f]');
  b.innerHTML = `<div class="fbi"><div class="pre" role="group" aria-label="Dates">${Object.entries(P5)
    .map(([p, [n, t]]) => `<button type="button" data-p="${p}" aria-pressed="${S.pre === p}" aria-label="${n}, ${t.toLowerCase()}">${n}</button>`)
    .join(
      '',
    )}<button type="button" data-more class="dm" aria-haspopup="dialog" aria-pressed="${own}" aria-label="${own ? 'Dates: ' + esc(preName(S.pre)) : 'More dates'}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.500 5h13v11.500h-13zM3.500 8.500h13M7 3v3.500M13 3v3.500"/></svg><span>${own ? esc(preName(S.pre)) : 'Dates'}</span></button></div><span class="rng">${dt(R.a)} – ${dt(R.b)}</span><div class="cps">${l.map((c, i) => `<button type="button" data-c="${i}" aria-label="Remove ${esc(c[0])}">${esc(c[0])}<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 6 8 8M14 6l-8 8"/></svg></button>`).join('')}${l.length > 1 ? '<button type="button" data-clear class="cl">Clear</button>' : ''}</div><button type="button" class="bt" data-f aria-haspopup="dialog" aria-label="Filters${l.length ? `, ${l.length} on` : ''}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5h14M6 10h8M8.500 15h3"/></svg><span>Filters</span>${l.length ? ` <b>${l.length}</b>` : ''}</button><button type="button" class="bt pf1" data-find aria-haspopup="dialog" aria-label="Find a player or season"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.800" cy="8.800" r="5.300"/><path d="m13 13 4 4"/></svg></button></div>`;
  back();
  b.onclick = e => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.p) set({ pre: t.dataset.p });
    else if (t.dataset.c) l[t.dataset.c][1]();
    else if ('clear' in t.dataset) clear();
    else if ('more' in t.dataset) dates();
    else if ('find' in t.dataset) $('#find').click();
    else filters();
  };
}
function dates() {
  const d = sheet(
    'Dates',
    `<div class="opts">${['today', 'yday', 'd7', 'd30', 'd90', 'mtd', 'lm', 'ytd', ...years(), 'all'].map(p => `<button type="button" data-p="${p}" aria-pressed="${S.pre === p}">${preName(p)}</button>`).join('')}</div><h3>Custom</h3><div class="two2"><label>From<input type="date" id="da" value="${S.a || C.iso(ctx().R.a)}" max="${C.iso(D.today)}"></label><label>To<input type="date" id="db" value="${S.b || C.iso(ctx().R.b)}" max="${C.iso(D.today)}"></label></div><button type="button" class="bt pri wd" id="dg">Use these dates</button><h3>Time zone</h3><div class="opts">${TZ.map(([z, n]) => `<button type="button" data-z="${z}" aria-pressed="${S.tz === z}">${n}</button>`).join('')}</div><label class="tgl"><input type="checkbox" id="dc"${S.cmp ? ' checked' : ''}> Compare with the period before</label>`,
  );
  d.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.p) {
      d.close();
      set({ pre: b.dataset.p });
    } else if (b.dataset.z) {
      d.close();
      C.setTz(D, b.dataset.z);
      set({ tz: b.dataset.z });
    } else if (b.id === 'dg') {
      const a = $('#da', d).value,
        z = $('#db', d).value;
      if (!a || !z) return toast('Pick both dates.', 1);
      d.close();
      set({ pre: 'custom', a, b: z });
    }
  });
  $('#dc', d).onchange = e => set({ cmp: e.target.checked ? 1 : 0 });
}
export function finder(ph, list, on, o = {}) {
  const el = h(
      `<div class="fnd"><input type="search" placeholder="${esc(ph)}" aria-label="${esc(ph)}" autocomplete="off" autocapitalize="off" spellcheck="false"><ul></ul></div>`,
    ),
    i = $('input', el),
    u = $('ul', el);
  const dr = () => {
    const q = i.value.trim().toLowerCase();
    if (!q && !o.open) {
      u.innerHTML = '';
      return;
    }
    const l = list()
      .filter(x => {
        if (!q) return !x.q;
        const n = `${x.n} ${x.also || ''}`.toLowerCase();
        return n.includes(q) || q.split(/\s+/).every(w => n.includes(w)); /* "golf 2023" finds 2023 Golf */
      })
      .sort((a, b) => b.n.toLowerCase().startsWith(q) - a.n.toLowerCase().startsWith(q) || (b.w || 0) - (a.w || 0))
      .slice(0, o.max || 8);
    u._l = l;
    u.innerHTML =
      l
        .map(
          (x, k) =>
            `<li><button type="button" data-k="${k}">${x.pre || ''}<span><b>${esc(x.n)}</b>${x.s ? `<small>${esc(x.s)}</small>` : ''}</span></button></li>`,
        )
        .join('') || (q ? '<li class="nil">No match</li>' : '');
  };
  i.oninput = dr;
  i.onkeydown = e => {
    if (e.key === 'Enter' && u._l && u._l[0]) {
      e.preventDefault();
      on(u._l[0]);
      i.value = '';
      dr();
    } else if (e.key === 'ArrowDown') {
      const b = $('button', u);
      if (b) {
        e.preventDefault();
        b.focus();
      }
    }
  };
  u.onclick = e => {
    const b = e.target.closest('[data-k]');
    if (b) {
      on(u._l[b.dataset.k]);
      i.value = '';
      dr();
    }
  };
  if (o.open) dr();
  return el;
}
const act = () =>
  D._act ||
  (D._act = (() => {
    const m = new Map(),
      t = new Map(),
      w = new Map();
    for (let i = 0; i < D.n; i++) {
      if (D.p[i] >= 0) m.set(D.p[i], (m.get(D.p[i]) || 0) + 1);
      if (D.w[i] >= 0) w.set(D.w[i], (w.get(D.w[i]) || 0) + 1);
    }
    for (const p of D.passes) if (p.t >= 0) t.set(p.t, (t.get(p.t) || 0) + 1);
    return { m, t, w };
  })());
/* "2023 Golf", "2025-26 NBA". UFC has a single season, so it goes by its sport alone. */
export const seasonOf = (sp, se) => (D.sports[sp] === 'ufc' ? spn(sp) : `${C.seasonName(D.sports[sp], se)} ${spn(sp)}`);
/* Every season with a pass or a record in it. */
const seasonsIn = sps => {
  const m = new Map(),
    ok = s => s >= 0 && (!sps || !sps.length || sps.includes(s));
  for (let i = 0; i < D.n; i++) if (D.se[i] && ok(D.sp[i])) m.set(D.sp[i] * 1e4 + D.se[i], (m.get(D.sp[i] * 1e4 + D.se[i]) || 0) + 1);
  for (const p of D.passes) if (p.se && ok(p.sp) && !m.has(p.sp * 1e4 + p.se)) m.set(p.sp * 1e4 + p.se, 0);
  return [...m].map(([k, n]) => ({ sp: Math.floor(k / 1e4), se: k % 1e4, n }));
};
/* Seasons and sports for the search box. They only show once something is typed. */
const seasonList = () => {
  const l = seasonsIn(),
    dot = s => `<i class="sw big" style="--c:${sc(s)}"></i>`,
    sp = [...new Set(l.map(x => x.sp))];
  return [
    ...sp.map(s => ({ go: 'sports/' + s, n: spn(s), s: 'All seasons', w: 2e9, q: 1, pre: dot(s) })),
    ...l
      .filter(x => D.sports[x.sp] !== 'ufc')
      .map(x => ({ go: `sports/${x.sp}/${x.se}`, n: seasonOf(x.sp, x.se), s: 'Season', also: `${x.se}`, w: 1e9 + x.se, q: 1, pre: dot(x.sp) })),
  ];
};
export const playerList = () => {
  const a = act().m,
    s = new Set(D.passes.map(p => p.p));
  return D.players
    .map((p, i) => ({ i, n: p[2] || '', s: spn(p[0]), w: a.get(i) || 0, pre: face(p[3], p[2], 26) }))
    .filter(x => x.n && (x.w || s.has(x.i)));
};
export const peopleList = () => {
  const a = act().w;
  return D.people.map((n, i) => ({ i, n: n || '', s: N(a.get(i) || 0) + ' trades', w: a.get(i) || 0 })).filter(x => x.n);
};
export function filters() {
  const st = { ...S, sp: [...S.sp], ty: [...S.ty] },
    cnt = s => D.passes.reduce((n, p) => n + (p.sp === s), 0),
    sps = [...new Set(D.passes.map(p => p.sp).concat([...new Set(D.sp)]))].filter(s => s >= 0).sort((a, b) => cnt(b) - cnt(a)),
    /* With one sport picked its seasons go by name; otherwise by year, since a year means different months in different sports. */
    seasons = () => {
      const l = seasonsIn(st.sp),
        ses = [...new Set(l.map(x => x.se))].sort((a, b) => b - a);
      if (!ses.includes(st.se)) st.se = 0;
      return (
        '<option value="0">Every season</option>' +
        ses
          .map(
            s =>
              `<option value="${s}"${st.se === s ? ' selected' : ''}>${st.sp.length === 1 ? esc(C.seasonName(D.sports[st.sp[0]], s)) : s}</option>`,
          )
          .join('')
      );
    },
    used = new Set(D.ty),
    body = h('<div class="flt"></div>'),
    draw = () => {
      const O = (k, list, multi) =>
        `<div class="opts" data-k="${k}"${multi ? ' data-multi' : ''}>${list.map(([v, n, c]) => `<button type="button" data-v="${v}" aria-pressed="${multi ? st[k].includes(v) : st[k] === v}">${c ? `<i class="sw" style="--c:${c}"></i>` : ''}${esc(n)}</button>`).join('')}</div>`;
      body.innerHTML = `<h3>Sport</h3>${O(
        'sp',
        sps.map(s => [s, spn(s), sc(s)]),
        1,
      )}<h3>Season</h3><label class="sel"><select data-k="se" aria-label="Season">${seasons()}</select></label><h3>Player</h3><div id="f1">${st.pl >= 0 ? `<button type="button" class="chipx" data-un="pl" aria-label="Remove ${esc(pname(st.pl))}">${esc(pname(st.pl))} <span aria-hidden="true">✕</span></button>` : ''}</div><h3>Team</h3><div id="f2">${st.tm >= 0 ? `<button type="button" class="chipx" data-un="tm" aria-label="Remove ${esc(D.teams[st.tm][2])}">${esc(D.teams[st.tm][2])} <span aria-hidden="true">✕</span></button>` : ''}</div><h3>Rarity</h3>${O(
        'ra',
        C.RAR.slice(1).map((r, i) => [i + 1, r, RC[i + 1]]),
      )}<h3>Kind of record</h3>${O(
        'ty',
        D.TY.map((t, i) => [i, D.types[t]]).filter(x => used.has(x[0])),
        1,
      )}<h3>Trading partner</h3><div id="f3">${st.w >= 0 ? `<button type="button" class="chipx" data-un="w" aria-label="Remove ${esc(person(st.w))}">${esc(person(st.w))} <span aria-hidden="true">✕</span></button>` : ''}</div><h3>How you got it</h3>${O(
        'me',
        Object.entries(C.METHOD).filter(m => m[0] !== 'bulk'),
      )}<h3>How sure a swap or 160 is</h3>${O(
        'cf',
        C.CONF.map((c, i) => [i, c]),
      )}`;
      if (st.pl < 0)
        $('#f1', body).append(
          finder('Search your players', playerList, x => {
            st.pl = x.i;
            draw();
          }),
        );
      if (st.tm < 0)
        $('#f2', body).append(
          finder(
            'Search teams',
            () => D.teams.map((t, i) => ({ i, n: t[2] || '', s: spn(t[0]), w: act().t.get(i) || 0 })).filter(t => t.n),
            x => {
              st.tm = x.i;
              draw();
            },
          ),
        );
      if (st.w < 0)
        $('#f3', body).append(
          finder("Search people you've traded with", peopleList, x => {
            st.w = x.i;
            draw();
          }),
        );
    };
  draw();
  const ok = h('<button type="button" class="bt pri">Show results</button>'),
    cl = h('<button type="button" class="bt">Clear all</button>'),
    d = sheet('Filters', body, { foot: [cl, ok] });
  body.onclick = e => {
    const u = e.target.closest('[data-un]');
    if (u) {
      st[u.dataset.un] = -1;
      return draw();
    }
    const b = e.target.closest('[data-v]');
    if (!b) return;
    const g = b.parentElement,
      k = g.dataset.k,
      v = isNaN(b.dataset.v) || b.dataset.v === '' ? b.dataset.v : +b.dataset.v;
    if ('multi' in g.dataset) st[k] = st[k].includes(v) ? st[k].filter(x => x !== v) : [...st[k], v];
    else st[k] = st[k] === v ? { ra: 0, me: '', cf: -1 }[k] : v;
    $$('button', g).forEach(x => {
      const y = isNaN(x.dataset.v) || x.dataset.v === '' ? x.dataset.v : +x.dataset.v;
      x.setAttribute('aria-pressed', Array.isArray(st[k]) ? st[k].includes(y) : st[k] === y);
    });
    if (k === 'sp') $('[data-k="se"]', body).innerHTML = seasons();
  };
  body.onchange = e => {
    if (e.target.dataset.k === 'se') st.se = +e.target.value;
  };
  ok.onclick = () => {
    d.close();
    set(st);
  };
  cl.onclick = () => {
    d.close();
    clear();
  };
}

/* ---- Start ---- */
const gate = (t, p, b) => {
  document.body.classList.add('shut');
  $('#view').innerHTML = `<div class="gate"><h1>${t}</h1><p>${p}</p>${b || ''}</div>`;
};
export async function start() {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  let st = 0;
  addEventListener(
    'scroll',
    () => {
      clearTimeout(st);
      st = setTimeout(() => {
        if (location.hash === here) spots.set(here, scrollY);
      }, 120);
    },
    { passive: true },
  );
  addEventListener('hashchange', () => {
    clearTimeout(st);
    /* A tap right after a scroll beats the timer above. */
    if (here && here !== location.hash) spots.set(here, scrollY);
    $$('dialog[open]').forEach(d => d.close());
    home();
    show();
  });
  $('#col').onclick = () => {
    const c = document.body.classList.toggle('slim');
    LS.set('slim', c ? 1 : 0);
    $('#col').setAttribute('aria-expanded', !c);
  };
  if (LS.get('slim', 0)) document.body.classList.add('slim');
  $('#find').onclick = () => {
    const d = sheet(
      'Find a player or season',
      finder(
        'Try a name, or 2023 golf',
        () => [...seasonList(), ...playerList()],
        x => {
          d.close();
          if (x.go) return go(x.go);
          const p = D.passes.filter(q => q.p === x.i).sort((a, b) => b.se - a.se)[0];
          p ? goPass(p) : set({ pl: x.i });
        },
        { open: 1, max: 14 },
      ),
    );
    $('input', d).focus();
  };
  addEventListener('keydown', e => {
    if ((e.target.closest && e.target.closest('input,textarea,select,dialog')) || e.metaKey || e.ctrlKey || e.altKey || !D) return;
    if (e.key === '/') {
      e.preventDefault();
      $('#find').click();
    } else if (e.key === 'f') {
      e.preventDefault();
      filters();
    } else if (e.key === '[' || e.key === ']') {
      const c = (location.hash.slice(1) || 'overview').split('/')[0],
        l = mine(),
        i = l.findIndex(n => n[0] === c);
      go(l[(i + (e.key === ']' ? 1 : -1) + l.length) % l.length][0]);
    }
  });
  if (RO) {
    document.body.classList.add('ro');
    $('.brand span').textContent = "Dennis's stats";
  }
  if (!tok && !RO)
    return gate(
      'This page is private',
      "Sign in with the owner's account to open it.",
      '<a class="bt pri" href="/?login=1&next=%2Fmy-analytics">Sign in</a>',
    );
  try {
    await reload(1);
  } catch (e) {
    if (e.st === 403 && RO) return gate('This link is off', 'Ask Dennis for a new one.', '<a class="bt" href="/">Go to Rax Academy</a>');
    if (e.st === 403)
      return gate('This page is private', "It belongs to one account, and it isn't this one.", '<a class="bt" href="/">Back to Rax Academy</a>');
    if (e.st === 409)
      return (
        gate('Your history is on its way', "The first records are being imported from Real. This page opens by itself as soon as they're ready.") ||
        setTimeout(() => location.reload(), 60000)
      );
    return gate(
      "Couldn't load your history",
      'Check your connection and try again.',
      '<button class="bt pri" onclick="location.reload()">Try again</button>',
    );
  }
  document.body.classList.add('in');
  show();
}
