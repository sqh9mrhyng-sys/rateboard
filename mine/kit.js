/* My Analytics: small helpers every section shares. */
import * as C from './calc.js';
import * as A from './app.js';
import { N, esc, h } from './charts.js';
const { S, ctx, set, records, sg, tone, pc, dt, pname, pface, passface, sc, spn, xlab, xfull } = A;
const c1 = 'var(--c1)',
  c2 = 'var(--c2)',
  c3 = 'var(--c3)',
  c4 = 'var(--c4)',
  T = k => A.D.ix[k],
  D = () => A.D,
  F = () => A.F,
  money = v => `<span class="${tone(v)}">${sg(v)}</span>`,
  /* The dates in play, in words. On a computer the bar above already shows them. */
  whenLine = () => {
    const x = ctx();
    return x.all ? `All time, since ${dt(x.R.a)}` : x.R.a === x.R.b ? dt(x.R.a) : `${dt(x.R.a, 0)} to ${dt(x.R.b)}`;
  },
  h1 = (t, p, ...r) => {
    const e = h(
      `<header class="ph"><div><h1>${t}</h1><p class="when">${whenLine()}</p>${p ? `<p>${p}</p>` : ''}</div><div class="phr"></div></header>`,
    );
    e.lastElementChild.append(...r.filter(Boolean));
    return e;
  };
const nb = () => {
    const x = ctx();
    return x.bk || (x.bk = C.buckets(x.R.a, x.R.b, x.by));
  },
  lab = () => nb().map(b => xlab(b, ctx().by)),
  full = () => nb().map(b => xfull(b, ctx().by)),
  /* How the charts group time. A small menu, so it never pushes the chart down. */
  bySeg = () => {
    const e = h(
      `<label class="sel by"><span class="vh">Group by</span><select>${[
        /* Until you pick, the menu shows what the dates call for. After that, Auto goes back to it. */
        ['', S.by ? 'Auto' : 'By ' + ctx().by],
        ['day', 'By day'],
        ['week', 'By week'],
        ['month', 'By month'],
      ]
        .filter(([v]) => S.by || v !== ctx().by)
        .map(([v, n]) => `<option value="${v}"${(S.by || '') === v ? ' selected' : ''}>${n}</option>`)
        .join('')}</select></label>`,
    );
    e.onchange = v => set({ by: v.target.value });
    return e;
  };
const ser = f => C.series(D(), ctx().ix, nb(), f),
  amt = i => D().a[i],
  isR = r => i => D().role[i] === r;
/* Earnings a bucket: from the ledger, or from the passes when a player, team or season is picked. */
function earnSer(only) {
  if (!C.narrow(S) && !only) return ser(i => (D().role[i] === C.EARN ? amt(i) : 0));
  const b = nb(),
    out = new Float64Array(b.length);
  if (!F()) return out;
  D().passes.forEach(p => {
    if (only ? p !== only && !(only.has && only.has(p)) : !C.passOk(p, S)) return;
    const l = F().d[p.k];
    if (!l) return;
    let q = 0;
    for (const [d, v] of l) {
      if (d < b[0][0]) continue;
      if (d > b[b.length - 1][1]) break;
      while (d > b[q][1]) q++;
      out[q] += v;
    }
  });
  return out;
}
const pick = (extra, i) => records(extra, nb()[i]),
  PASS = p => `<span class="pn">${passface(p, 28)}<span><b>${esc(p.name)}</b><small>${esc(p.sn2)} ${C.SPN[p.sport] || p.sport}</small></span></span>`,
  PL = i => `<span class="pn">${pface(i, 28)}<b>${esc(pname(i))}</b></span>`,
  sportRows = (f, ix) => {
    const m = new Map();
    for (const i of ix) {
      const v = f(i);
      if (v) m.set(D().sp[i], (m.get(D().sp[i]) || 0) + v);
    }
    return [...m].map(([s, v]) => ({ n: spn(s), v, c: sc(s), go: s >= 0 ? () => set({ sp: [s] }) : null })).sort((a, b) => b.v - a.v);
  };
/* Earnings by sport, from the passes: Real's ledger doesn't split them. Rewards, prestige and On This Day aren't in a sport. */
const passSport = bk => {
  const m = new Map(),
    X = D();
  if (!F()) return m;
  for (const p of X.passes) {
    if (!C.passOk(p, S)) continue;
    const l = F().d[p.k];
    if (!l) continue;
    let o = m.get(p.sp),
      q = 0;
    if (!o) m.set(p.sp, (o = new Float64Array(bk.length)));
    for (const [d, v] of l) {
      if (d < bk[0][0]) continue;
      if (d > bk[bk.length - 1][1]) break;
      while (d > bk[q][1]) q++;
      o[q] += v;
    }
  }
  return m;
};
const NF = 'Needs your full history';
const covered = () => {
  const q = D().q,
    l = q.src.find(s => s.n === 'ledger') || {};
  return { done: !!l.done, from: l.old, q };
};
const rateOf = (sp, se, p) => {
  const i = D().pi.get(`${D().sports[sp]}:${se}:${p >= 0 ? D().players[p][1] : ''}`);
  return i == null ? null : D().passes[i].rate;
};
/* Packs with no cards on file: the list was never read, or Real sent an empty one. */
const noCards = () => D().ty.reduce((a, t, i) => a + ((t === T('pack') || t === T('pack_free')) && !D().nc[i] ? 1 : 0), 0);
/* What's missing from the figures, in one quiet line at the end of a section. Overview, Packs and Data only. */
function notice() {
  const c = covered(),
    bits = [];
  if (!c.done) bits.push(`Your rax history goes back to ${c.from ? dt(D().dayOf(c.from)) : 'today'} so far, so totals will grow.`);
  const un = c.q.packN ? noCards() : 0;
  if (c.done && un > 0)
    bits.push(`${N(un)} of ${N(c.q.ledPacks)} packs have no card list (${pc((un / c.q.ledPacks) * 100, 1)}), so pack results leave those out.`);
  return bits.length ? h(`<p class="gap">${bits.join(' ')}</p>`) : null;
}
const beven = () => {
  const x = ctx(),
    t = D().today,
    nar = C.narrow(S),
    ps = D().passes.filter(p => C.passOk(p, S)),
    r = C.totals(D(), C.pick(D(), { ...S }, t - 29, t)),
    earn = nar && F() ? ps.reduce((a, p) => a + ((C.passEarn(F(), p.k, t - 29, t) || {}).s || 0), 0) : r.earn,
    day = (earn + Math.max(0, r.profit)) / 30,
    all = C.totals(D(), C.pick(D(), S, D().first, t)),
    /* The same all-time net Overview shows: pass earnings as Real shows them on each pass, plus prestige and rewards. */
    got = ps.reduce((a, p) => a + (p.earned || 0), 0) + (nar ? 0 : all.earn - all.game - all.otd),
    left = all.spend - all.sales - got;
  return !D().led ? { left: null, day, days: null, x } : { left, day, days: left <= 0 ? 0 : day > 0 ? left / day : null, x };
};
const cls = i => 'cf' + D().cf[i],
  P1 = i => D().p[i],
  perR = (i, v) => (D().r[i] > 0 ? v / D().r[i] : null),
  H2 = t => h(`<h2 class="h3">${t}</h2>`),
  btn = (t, f, c = '') => {
    const b = h(`<button type="button" class="bt ${c}">${t}</button>`);
    b.onclick = f;
    return b;
  };
const label = i => D().types[D().TY[D().ty[i]]],
  nameOfTx = i =>
    P1(i) >= 0
      ? pname(P1(i))
      : D().t[i] >= 0
        ? (D().teams[D().t[i]] || [])[2]
        : D().ty[i] === T('pack') || D().ty[i] === T('pack_free')
          ? packName(i)
          : D().d[i] >= 0
            ? D().str[D().d[i]].replace(/^(Redeemed|Received Rax|Earned) for (a |an |the )?/i, '')
            : label(i),
  packName = i => {
    const s = D().pt[i] >= 0 ? D().str[D().pt[i]] : '';
    return s === 'general' || s === 'sport'
      ? 'General pack'
      : s === 'starter'
        ? 'Starter pack'
        : D().d[i] >= 0
          ? D().str[D().d[i]].replace(/^(Redeemed for|opened) (a |an )?/i, '')
          : 'Pack';
  };
const passAt = i => D().pi.get(`${D().sports[D().sp[i]]}:${D().se[i]}:${P1(i) >= 0 ? D().players[P1(i)][1] : ''}`),
  season = i => (D().sp[i] >= 0 ? `${C.seasonName(D().sports[D().sp[i]], D().se[i])} ${spn(D().sp[i])}`.trim() : '');
/* A link that opens on Real, in the app when the phone has it. */
const onReal = (url, text, name = '', cls = 'lk') =>
  url
    ? `<a class="${cls} rl0" target="_blank" rel="noopener noreferrer" href="${url}"${name ? ` aria-label="${text} on Real: ${esc(name)}"` : ''}>${text}<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 5H5v10h10v-3M11 4h5v5M16 4l-7 7"/></svg></a>`
    : '';
export {
  onReal,
  c1,
  c2,
  c3,
  c4,
  T,
  D,
  F,
  money,
  h1,
  nb,
  lab,
  full,
  bySeg,
  ser,
  amt,
  isR,
  earnSer,
  pick,
  PASS,
  PL,
  sportRows,
  passSport,
  NF,
  covered,
  rateOf,
  notice,
  noCards,
  beven,
  cls,
  P1,
  perR,
  H2,
  btn,
  label,
  nameOfTx,
  packName,
  passAt,
  season,
};
