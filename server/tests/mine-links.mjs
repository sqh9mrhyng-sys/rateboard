/* My Analytics' links to Real: the page's copy of the encoder must equal the server's, and known pages must come out right.
   node server/tests/mine-links.mjs */
import fs from 'node:fs'; import { routeId, realUrl, saleUrl, saleKind } from '../../mine/links.js';
const src = fs.readFileSync(new URL('../../functions/api/swaps.js', import.meta.url), 'utf8'), i = src.indexOf('export function routeId('), other = new Function(src.slice(i, src.indexOf('const REAL_SPORT', i)).replace('export ', '') + ';return routeId')();
let bad = 0; const t = (n, ok) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n); };
let same = true; for (let k = 1; k < 5000; k++) { const a = [[18, 20, 30, 31][k % 4], 0, 0, k * 77777 % 400000007 + 1]; if (routeId(a) !== other(a)) same = false; } t('same as the server', same);
t('a card (number 1000)', /^https:\/\/www\.realapp\.com\/[A-Za-z0-9]{11,}$/.test(realUrl('card', 1000))); t('auction and offer differ', saleUrl(5) !== saleUrl(-5) && saleKind(-5) === 'offer' && saleKind(5) === 'auction'); t('nothing to link', realUrl('card', 0) === '' && saleUrl(0) === '');
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
