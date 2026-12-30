/* My Analytics: links to Real's own pages. A page's address is its kind and number, scrambled the way Real's web app does it
   (the same code as routeId in functions/api/swaps.js; server/tests/mine-links.mjs keeps the two equal). */
export function routeId(numbers) {
  const ALPHA0 = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890',
    SEPS0 = 'cfhistuCFHISTU';
  const salt = Array.from('routing'),
    minLength = 11;
  const shuffle = (alpha, sl) => {
    if (!sl.length) return alpha;
    const t = alpha.slice();
    for (let i = t.length - 1, v = 0, p = 0; i > 0; i--, v++) {
      v %= sl.length;
      const n = sl[v].codePointAt(0);
      p += n;
      const j = (n + v + p) % i;
      [t[i], t[j]] = [t[j], t[i]];
    }
    return t;
  };
  const toAlpha = (n, alpha) => {
    const id = [];
    let v = n;
    do {
      id.unshift(alpha[v % alpha.length]);
      v = Math.floor(v / alpha.length);
    } while (v > 0);
    return id;
  };
  let alpha = [...new Set(Array.from(ALPHA0))],
    seps = Array.from(SEPS0).filter(c => alpha.includes(c));
  alpha = alpha.filter(c => !seps.includes(c));
  seps = shuffle(seps, salt);
  if (!seps.length || alpha.length / seps.length > 3.5) {
    let sl = Math.ceil(alpha.length / 3.5);
    if (sl === 1) sl = 2;
    if (sl > seps.length) {
      const d = sl - seps.length;
      seps = seps.concat(alpha.slice(0, d));
      alpha = alpha.slice(d);
    } else seps = seps.slice(0, sl);
  }
  alpha = shuffle(alpha, salt);
  const gc = Math.ceil(alpha.length / 12);
  let guards;
  if (alpha.length < 3) {
    guards = seps.slice(0, gc);
    seps = seps.slice(gc);
  } else {
    guards = alpha.slice(0, gc);
    alpha = alpha.slice(gc);
  }
  let hashInt = 0;
  for (let i = 0; i < numbers.length; i++) hashInt += numbers[i] % (i + 100);
  const lottery = alpha[hashInt % alpha.length];
  let ret = [lottery];
  for (let i = 0; i < numbers.length; i++) {
    let num = numbers[i];
    alpha = shuffle(alpha, [lottery].concat(salt, alpha).slice(0, alpha.length));
    const last = toAlpha(num, alpha);
    ret = ret.concat(last);
    if (i + 1 < numbers.length) {
      num %= last[0].codePointAt(0) + i;
      ret.push(seps[num % seps.length]);
    }
  }
  if (ret.length < minLength) {
    let gi = (hashInt + ret[0].codePointAt(0)) % guards.length;
    ret.unshift(guards[gi]);
    if (ret.length < minLength) {
      gi = (hashInt + ret[2].codePointAt(0)) % guards.length;
      ret.push(guards[gi]);
    }
  }
  const half = Math.floor(alpha.length / 2);
  while (ret.length < minLength) {
    alpha = shuffle(alpha, alpha);
    ret = alpha.slice(half).concat(ret, alpha.slice(0, half));
    const ex = ret.length - minLength;
    if (ex > 0) ret = ret.slice(ex / 2, ex / 2 + minLength);
  }
  return ret.join('');
}
const KIND = { pass: 18, card: 20, auction: 30, offer: 31 };
export const realUrl = (kind, id) => (id > 0 && KIND[kind] ? 'https://www.realapp.com/' + routeId([KIND[kind], 0, 0, Number(id)]) : '');
/* A record's sale on Real. One number holds both kinds: an auction as it is, an offer below zero. */
export const saleUrl = u => (u > 0 ? realUrl('auction', u) : u < 0 ? realUrl('offer', -u) : ''),
  saleKind = u => (u < 0 ? 'offer' : 'auction');
