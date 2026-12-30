/* My Analytics: the sums behind every figure on the page. Holds no data of its own; the private data arrives only after
   the server has checked who is asking. Works in the page and in node (the tests use it). */
export const DAY = 86400000,
  DAY0 = Date.UTC(2020, 0, 1),
  CONF = ['Unmatched', 'Possible', 'Highly likely', 'Confirmed', 'Set by you'],
  RAR = ['General', 'Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mystic', 'Iconic'];
export const SPN = {
  nfl: 'NFL',
  ncaaf: 'CFB',
  nba: 'NBA',
  ncaam: 'CBB',
  ncaaw: 'WCBB',
  nhl: 'NHL',
  mlb: 'MLB',
  wnba: 'WNBA',
  golf: 'Golf',
  soccer: 'FC',
  ufc: 'UFC',
  tennis: 'Tennis',
  fifa: 'World Cup',
};
export const seasonName = (sp, se) =>
  !se
    ? ''
    : sp === 'ufc'
      ? 'All-time'
      : ['nba', 'ncaam', 'ncaaw'].includes(sp)
        ? `${se - 1}-${String(se).slice(2)}`
        : ['nfl', 'ncaaf', 'nhl', 'soccer'].includes(sp)
          ? `${se}-${String(se + 1).slice(2)}`
          : String(se);
export const iso = d => new Date(DAY0 + d * DAY).toISOString().slice(0, 10),
  dnum = s => Math.round((Date.parse(s + 'T00:00:00Z') - DAY0) / DAY),
  wday = d => new Date(DAY0 + d * DAY).getUTCDay(),
  ym = d => iso(d).slice(0, 7);
const ROLE = {
  pack: 1,
  pack_free: 1,
  pass_buy: 1,
  buy_auction: 1,
  buy_offer: 1,
  fee: 1,
  other_out: 1,
  sell_auction: 2,
  sell_offer: 2,
  quick: 2,
  refund: 2,
  earn_game: 3,
  earn_otd: 3,
  earn_prestige: 3,
  earn_reward: 3,
  other_in: 3,
};
export const SPEND = 1,
  SALE = 2,
  EARN = 3;
/* Local day, hour and weekday of every record, for the chosen time zone. */
export function setTz(D, tz) {
  const f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    }),
    m = new Map(),
    n = D.n;
  D.tz = tz;
  D.day = new Int32Array(n);
  D.hr = new Int8Array(n);
  /* Asking Intl for every half hour with a record in it is slow on a phone. A day that starts and ends on the same offset has no clock
     change in it, so one answer does for all of it. */
  const off = h => {
    let o = m.get(h);
    if (o === undefined) {
      const p = {};
      for (const x of f.formatToParts(h * 1800000)) p[x.type] = +x.value;
      o = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - h * 1800000;
      m.set(h, o);
    }
    return o;
  };
  D.off = at => {
    const h = Math.floor(at / 1800000),
      s = h - (((h % 48) + 48) % 48),
      o = off(s);
    return o === off(s + 48) ? o : off(h);
  };
  D.dayOf = at => Math.floor((at + D.off(at) - DAY0) / DAY);
  D.hourOf = at => new Date(at + D.off(at)).getUTCHours();
  for (let i = 0; i < n; i++) {
    const l = D.at[i] + D.off(D.at[i]) - DAY0;
    D.day[i] = Math.floor(l / DAY);
    D.hr[i] = Math.floor((l % DAY) / 3600000);
  }
  D.today = D.dayOf(Date.now());
  return D;
}
export function prep(core, tz) {
  const D = { ...core, ...core.tx };
  D.v0 = core.v;
  D.n = D.at.length;
  D.TY = Object.keys(core.types);
  D.role = Uint8Array.from(D.ty, t => ROLE[D.TY[t]] || 0);
  D.ix = Object.fromEntries(D.TY.map((t, i) => [t, i]));
  setTz(D, tz);
  D.first = D.n ? D.day[0] : D.today;
  {
    const s = n => (core.q.src.find(x => x.n === n) || {}).done;
    D.led = !!s('ledger');
    D.full = D.led && ['offers_in', 'offers_out', 'listings', 'bids'].every(s) && core.q.packRead >= core.q.ledPacks * 0.97;
  }
  D.pi = new Map(core.passes.map((p, i) => [p.k, i]));
  D.passes.forEach((p, i) => {
    p.i = i;
    const pl = D.players[p.p],
      t = D.teams[p.t];
    p.sport = D.sports[p.sp];
    p.name = p.team ? (t && t[2]) || 'Team ' + p.k.split(':')[2].slice(1) : (pl && pl[2]) || 'Player ' + p.k.split(':')[2];
    p.av = p.team ? t && t[3] : pl && pl[3];
    p.tn = t ? t[2] : '';
    p.sn2 = seasonName(p.sport, p.se);
    /* A team's pass is rated by the player cards already counted on those players' own passes: none of its rating is a card of
       its own (checked 2026-12-29), so giving it a value too would count the same cards twice. */
    p.val = p.own && !p.team && p.rating > 0 && p.rate ? p.rating * p.rate * 0.9 : null;
  });
  return D;
}

export const PRE = {
  today: 'Today',
  yday: 'Yesterday',
  d7: '7 days',
  d30: '30 days',
  d90: '90 days',
  mtd: 'This month',
  lm: 'Last month',
  ytd: 'Year to date',
  all: 'All time',
  custom: 'Custom',
};
export function range(st, D) {
  const t = D.today,
    d = iso(t),
    y = +d.slice(0, 4),
    m = +d.slice(5, 7),
    M = (yy, mm) => Math.round((Date.UTC(yy, mm, 1) - DAY0) / DAY);
  let a,
    b = t;
  const p = st.pre || 'all';
  if (p === 'today') a = t;
  else if (p === 'yday') a = b = t - 1;
  else if (p === 'd7') a = t - 6;
  else if (p === 'd30') a = t - 29;
  else if (p === 'd90') a = t - 89;
  else if (p === 'mtd') a = M(y, m - 1);
  else if (p === 'lm') {
    a = M(y, m - 2);
    b = M(y, m - 1) - 1;
  } else if (p === 'ytd') a = M(y, 0);
  else if (/^y\d{4}$/.test(p)) {
    a = M(+p.slice(1), 0);
    b = Math.min(t, M(+p.slice(1) + 1, 0) - 1);
  } else if (p === 'custom' && st.a) {
    a = dnum(st.a);
    b = st.b ? dnum(st.b) : t;
    if (b < a) [a, b] = [b, a];
  } else a = Math.min(D.first, t);
  const len = b - a + 1;
  let pa = a - len,
    pb = a - 1;
  if (p === 'mtd') {
    pa = M(y, m - 2);
    pb = Math.min(pa + len - 1, a - 1);
  } else if (p === 'ytd') {
    pa = M(y - 1, 0);
    pb = Math.min(pa + len - 1, a - 1);
  } else if (p === 'lm') {
    pa = M(y, m - 3);
    pb = a - 1;
  }
  return { a, b, len, pa, pb, prev: p !== 'all' && pb >= D.first ? 1 : 0 };
}
export const METHOD = { packs: 'Opening packs', auction: 'Auctions', offer: 'Direct offers', swap: 'Swaps', s160: '160s', bulk: 'Bulk buys' };
/* How a record's cards came in. A bulk buy: one offer or auction for several cards at once. */
export const methodOf = (D, i) => {
  const t = D.TY[D.ty[i]];
  if (D.g[i] >= 0) return D.groups[D.g[i]].kind === '160' ? 's160' : 'swap';
  return t === 'pack' || t === 'pack_free' ? 'packs' : t === 'buy_auction' ? 'auction' : t === 'buy_offer' ? 'offer' : '';
};
export function pick(D, st, a, b) {
  const out = [],
    sp = st.sp && st.sp.length ? new Set(st.sp) : null,
    ty = st.ty && st.ty.length ? new Set(st.ty) : null;
  const { se = 0, pl = -1, tm = -1, ra = 0, w = -1, me = '', cf = -1 } = st;
  for (let i = lower(D.day, a), n = D.n; i < n && D.day[i] <= b; i++) {
    if (sp && !sp.has(D.sp[i])) continue;
    if (se && D.se[i] !== se) continue;
    if (pl >= 0 && D.p[i] !== pl) continue;
    if (tm >= 0 && D.t[i] !== tm && !(D.p[i] >= 0 && D.players[D.p[i]][4] === tm)) continue;
    if (ra && D.ra[i] !== ra) continue;
    if (ty && !ty.has(D.ty[i])) continue;
    if (w >= 0 && D.w[i] !== w) continue;
    if (me && methodOf(D, i) !== me) continue;
    if (cf >= 0 && D.cf[i] !== cf) continue;
    out.push(i);
  }
  return out;
}
export function lower(a, v) {
  let l = 0,
    h = a.length;
  while (l < h) {
    const m = (l + h) >> 1;
    if (a[m] < v) l = m + 1;
    else h = m;
  }
  return l;
}
export const passOk = (p, st) =>
  (!st.sp || !st.sp.length || st.sp.includes(p.sp)) &&
  (!st.se || p.se === st.se) &&
  !(st.pl >= 0 && p.p !== st.pl) &&
  !(st.tm >= 0 && p.t !== st.tm) &&
  !(st.ra && p.rar !== st.ra);
export const narrow = st => !!((st.sp && st.sp.length) || st.se || st.pl >= 0 || st.tm >= 0); // Real's ledger pays every player's earnings as one daily sum, so anything narrower comes from the passes
const isFilter = st => narrow(st) || st.ra || (st.ty && st.ty.length) || st.w >= 0 || st.me || st.cf >= 0;

/* The headline figures for a set of records. */
export function totals(D, ix) {
  const o = {
    n: ix.length,
    spend: 0,
    sales: 0,
    earn: 0,
    packs: 0,
    paidPacks: 0,
    freePacks: 0,
    packCost: 0,
    won: 0,
    sold: 0,
    soldAll: 0,
    lost: 0,
    unsold: 0,
    offers: 0,
    bought: 0,
    buyVol: 0,
    sellVol: 0,
    sellN: 0,
    buyN: 0,
    fees: 0,
    profit: 0,
    flips: 0,
    wins: 0,
    otd: 0,
    game: 0,
    prestige: 0,
    reward: 0,
    dep: 0,
    players: 0,
    people: 0,
    days: 0,
  };
  const P = new Set(),
    W = new Set(),
    dd = new Map(),
    T = D.ix;
  for (const i of ix) {
    const r = D.role[i],
      v = D.a[i],
      t = D.ty[i];
    if (r === SPEND) o.spend -= v;
    else if (r === SALE) o.sales += v;
    else if (r === EARN) o.earn += v;
    if (t === T.pack) {
      o.packs++;
      o.paidPacks++;
      o.packCost -= v;
    } else if (t === T.pack_free) {
      o.packs++;
      o.freePacks++;
    } else if (t === T.buy_auction) {
      o.won++;
      o.buyN++;
      o.buyVol -= v;
    } else if (t === T.buy_offer) {
      o.offers++;
      o.buyN++;
      o.buyVol -= v;
    } else if (t === T.sell_auction) {
      o.sold++;
      o.sellN++;
      o.sellVol += v;
      o.fees += D.f[i];
    } else if (t === T.sell_offer) {
      o.offers++;
      o.sellN++;
      o.sellVol += v;
      o.fees += D.f[i];
    } else if (t === T.lost) o.lost++;
    else if (t === T.unsold) o.unsold++;
    else if (t === T.earn_otd) o.otd += v;
    else if (t === T.earn_game) o.game += v;
    else if (t === T.earn_prestige) o.prestige += v;
    else if (t === T.earn_reward) o.reward += v;
    else if (t === T.fee) o.fees -= v;
    else if (t === T.deposit) o.dep += v;
    if (D.pr[i] != null) {
      o.profit += D.pr[i];
      o.flips++;
      if (D.pr[i] > 0) o.wins++;
    }
    if (D.p[i] >= 0 && r) P.add(D.p[i]);
    if (D.w[i] >= 0) W.add(D.w[i]);
    if (r === SPEND || r === SALE) dd.set(D.day[i], (dd.get(D.day[i]) || 0) + 1);
  }
  o.players = P.size;
  o.people = W.size;
  o.days = dd.size;
  let bd = null,
    bn = 0;
  for (const [d, n] of dd)
    if (n > bn) {
      bn = n;
      bd = d;
    }
  o.busy = bd;
  o.busyN = bn;
  o.net = o.earn + o.sales - o.spend;
  return o;
}
export const groupsIn = (D, ix, kind) => {
  const s = new Set();
  for (const i of ix) if (D.g[i] >= 0 && (!kind || D.groups[D.g[i]].kind === kind)) s.add(D.g[i]);
  return [...s].map(g => D.groups[g]);
};
export const groupProfit = gs => gs.reduce((a, g) => a + (g.pr || 0), 0);

/* Earnings per pass between two days: verified where Real showed the day, otherwise worked out and fitted to Real's total. */
export function passEarn(F, k, a, b) {
  const l = F.d[k];
  if (!l) return null;
  let s = 0,
    v = 0,
    po = 0,
    n = 0,
    best = 0,
    bd = 0;
  for (const [d, x, ver, st] of l)
    if (d >= a && d <= b) {
      s += x;
      n++;
      if (ver) v += x;
      if (st) po += x;
      if (x > best) {
        best = x;
        bd = d;
      }
    }
  return { s, v, po, n, best, bd };
}
/* Money per pass between two days. all: the whole history, so Real's lifetime earnings are used as they are. */
export function perPass(D, F, st, a, b, all) {
  const M = new Map(),
    ok = D.passes.map(p => passOk(p, st)),
    get = k => {
      let o = M.get(k);
      if (!o)
        M.set(
          k,
          (o = {
            p: D.passes[k],
            inv: 0,
            pass: 0,
            pack: 0,
            buy: 0,
            swapIn: 0,
            in160: 0,
            swapOut: 0,
            sale: 0,
            direct: 0,
            real: 0,
            rPack: 0,
            rBuy: 0,
            rSwap: 0,
            r160: 0,
            rOut: 0,
            n: 0,
            earn: 0,
            est: 0,
          }),
        );
      return o;
    };
  const { k: K, i: I, f, v, r } = F.fl,
    FK = F.fk;
  for (let q = 0; q < K.length; q++) {
    const k = K[q];
    if (!ok[k]) continue;
    const d = D.day[I[q]];
    if (d < a || d > b) continue;
    const o = get(k),
      n = FK[f[q]],
      x = v[q],
      y = r[q];
    o[n] += x;
    if (n === 'pass' || n === 'pack' || n === 'buy' || n === 'swapIn' || n === 'in160') o.inv += x;
    else if (n === 'swapOut') o.inv -= x;
    if (y > 0) {
      if (n === 'pack') o.rPack += y;
      else if (n === 'buy') o.rBuy += y;
      else if (n === 'swapIn') o.rSwap += y;
      else if (n === 'in160') o.r160 += y;
    } else o.rOut -= y;
    o.n++;
  }
  D.passes.forEach((p, k) => {
    if (!ok[k]) return;
    if (all) {
      if (p.earned) {
        const o = get(k);
        o.earn = p.earned;
        o.est = Math.max(0, p.earned - (p.ver || 0));
      } else if (p.own) get(k);
    } else {
      const e = passEarn(F, p.k, a, b);
      if (e && e.s) {
        const o = get(k);
        o.earn = e.s;
        o.est = e.s - e.v;
      }
    }
  });
  // Until every cost is in, a profit would be wrong, so there isn't one.
  for (const o of M.values()) {
    // Whole hundredths: costs that cancel out must come to 0, not to a speck that makes a return of trillions.
    for (const m of ['inv', 'sale', 'earn', 'real', 'direct', 'pass', 'pack', 'buy', 'swapIn', 'in160', 'swapOut'])
      o[m] = Math.round(o[m] * 100) / 100 || 0;
    o.profit = D.full ? o.earn + o.sale - o.inv : NaN;
    o.roi = o.inv > 0 ? (o.profit / o.inv) * 100 : null;
    o.back = o.inv > 0 && D.full ? ((o.earn + o.sale) / o.inv) * 100 : null;
    o.val = o.p.val;
    o.rIn = o.rPack + o.rBuy + o.rSwap + o.r160;
  }
  return M;
}
export function sumPass(l) {
  const o = { inv: 0, earn: 0, sale: 0, profit: 0, val: 0, real: 0, direct: 0, rIn: 0, est: 0, n: 0 };
  for (const x of l) {
    for (const k of ['inv', 'earn', 'sale', 'profit', 'real', 'direct', 'rIn', 'est']) o[k] += x[k];
    o.val += x.val || 0;
    o.n++;
  }
  o.roi = o.inv > 0 ? (o.profit / o.inv) * 100 : null;
  return o;
}

/* Time buckets. */
export const bucketOf = (len, want) => want || (len <= 45 ? 'day' : len <= 230 ? 'week' : 'month');
export function buckets(a, b, by) {
  const out = [];
  if (by === 'month') {
    let [y, m] = iso(a).split('-').map(Number);
    for (;;) {
      const s = Math.round((Date.UTC(y, m - 1, 1) - DAY0) / DAY),
        e = Math.round((Date.UTC(y, m, 1) - DAY0) / DAY) - 1;
      if (s > b) break;
      out.push([Math.max(s, a), Math.min(e, b)]);
      m++;
      if (m > 12) {
        m = 1;
        y++;
      }
    }
  } else {
    const st = by === 'week' ? 7 : 1;
    let s = by === 'week' ? a - ((wday(a) + 6) % 7) : a;
    for (; s <= b; s += st) out.push([Math.max(s, a), Math.min(s + st - 1, b)]);
  }
  return out;
}
export function series(D, ix, bk, f) {
  const out = new Float64Array(bk.length);
  let b = 0;
  for (const i of ix) {
    while (b < bk.length - 1 && D.day[i] > bk[b][1]) b++;
    out[b] += f(i);
  }
  return out;
}
export const cum = a => {
    let s = 0;
    return Float64Array.from(a, v => (s += v));
  },
  med = a => {
    if (!a.length) return null;
    const s = [...a].sort((x, y) => x - y),
      m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  },
  avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

/* ---- Luck. Each pack has the chance of each rarity from the player's own pool. The number of hits across packs is a sum
   of independent draws; its exact spread is worked out for small counts, and by a normal curve with the right mean and
   variance once 60 or more are expected. Returns the share of equally active collectors who would have done worse. */
export function luck(ps, got) {
  let mean = 0,
    va = 0;
  for (const p of ps) {
    mean += p;
    va += p * (1 - p);
  }
  if (!ps.length || !(mean > 0)) return null;
  if (mean < 60 && got < 400) {
    const K = Math.ceil(Math.max(got, mean + 8 * Math.sqrt(mean) + 10));
    let d = new Float64Array(K + 2);
    d[0] = 1;
    let top = 0;
    for (const p of ps) {
      if (p <= 0) continue;
      const q = Math.min(1, p);
      top = Math.min(K, top + 1);
      for (let k = top; k > 0; k--) d[k] = d[k] * (1 - q) + d[k - 1] * q;
      d[0] *= 1 - q;
    }
    let less = 0;
    for (let k = 0; k < got; k++) less += d[k];
    const eq = d[got] || 0;
    return { mean, sd: Math.sqrt(va), pct: (less + eq / 2) * 100, atLeast: Math.max(0, 1 - less), atMost: Math.min(1, less + eq), exact: 1 };
  }
  const z = (got - mean) / Math.sqrt(va || 1),
    c = phi(z);
  return {
    mean,
    sd: Math.sqrt(va),
    pct: c * 100,
    atLeast: 1 - phi((got - 0.5 - mean) / Math.sqrt(va || 1)),
    atMost: phi((got + 0.5 - mean) / Math.sqrt(va || 1)),
    exact: 0,
  };
}
export function phi(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z)),
    d = 0.3989422804 * Math.exp((-z * z) / 2),
    p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - p : p;
}
export const top = (l, f, n = 10) =>
  [...l]
    .filter(x => f(x) != null && !Number.isNaN(f(x)))
    .sort((a, b) => f(b) - f(a))
    .slice(0, n);
export const gather = (l, k, f) => {
  const m = new Map();
  for (const x of l) {
    const y = k(x);
    if (y == null || y === -1) continue;
    let o = m.get(y);
    if (!o) m.set(y, (o = { k: y, n: 0, v: 0, l: [] }));
    o.n++;
    o.v += f ? f(x) : 0;
    o.l.push(x);
  }
  return [...m.values()];
};
export { isFilter };
