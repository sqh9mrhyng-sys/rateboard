/* A pass a member owns must be findable on Swaps (Dec 24 report: "Igor Shesterkin doesn't show up even though I own him").
   Run from the repo root: node server/tests/pass-reads.mjs   (Real is mocked, nothing leaves the machine) */
import fs from 'node:fs';
import { caches } from '../shims.mjs';
globalThis.caches = globalThis.caches || caches;
let answer = () => ({ passes: [] }), asked = [];
globalThis.fetch = async u => { const q = new URL(String(u)); asked.push(q.search); const a = answer(q); return new Response(typeof a === 'string' ? a : JSON.stringify(a), { status: 200 }); };
const S = await import('../../functions/api/swaps.js');
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; if (!c) console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x)); };
const real = (id, first, last, pos, extra = {}) => ({ id: 900000 + id, entityId: id, entityType: 'player', sport: 'nhl', season: 2026, label: `${first} ${last}`, infoDetail: pos, boostValue: '42.5', boostInfo: { baseRarity: 2, rarityLabel: 'Uncommon', multiplier: '3x', progress: 12, required: 50 },
  entity: { id, firstName: first, lastName: last, displayName: `${first[0]}. ${last}` }, ...extra });
const IGOR = real(8478048, 'Igor', 'Shesterkin', 'G'), read = () => S.scanPassesForTest('abc', 'tok', { nhl: [2026] });

answer = () => ({ passes: [real(8475166, 'John', 'Tavares', 'C'), IGOR] });
let r = await read(), p = r.passes.find(x => x.key === 'nhl:2026:8478048');
ok('a goalie is read like any other pass', p && p.name === 'Igor Shesterkin' && p.rating === 42.5 && p.kind === 'player', r);
answer = () => ({ passes: [{ ...IGOR, boostValue: null, boostInfo: null, entity: { id: 8478048 } }] });
r = await read(); ok('no rating yet: still in the list, with his name', r.passes.length === 1 && r.passes[0].name === 'Igor Shesterkin' && r.passes[0].rating === null, r.passes);
const crowd = Array.from({ length: 100 }, (_, i) => real(i + 1, 'Skater', 'N' + i, 'C'));
answer = q => q.searchParams.get('before') ? { passes: [IGOR] } : { passes: crowd };
r = await read(); ok('on the second page: read too', r.passes.length === 101 && r.passes.some(x => x.name === 'Igor Shesterkin'), r.passes.length);

// The daily re-read: a failed read never takes a season away.
const prev = [p, { key: 'nhl:2026:t3', kind: 'team', sport: 'nhl', season: 2026, id: 3, name: 'Rangers' }, { key: 'nfl:2025:9', kind: 'player', sport: 'nfl', season: 2025, id: 9, name: 'Old' }], F = new Set(['nhl:2026']);
answer = () => ({ message: 'We are experiencing high volume. Please try again.' });
r = await read(); ok('"high volume" inside a 200 reply is an error, so the re-read is skipped', r.errors.length === 1 && !r.passes.length, r);
answer = q => q.searchParams.get('before') ? { message: 'Too many requests' } : { passes: crowd };
r = await read(); ok('...on a later page too', r.errors.length === 1, r.errors);
answer = () => ''; r = await read(); ok('a blank reply keeps the season as it was', S.mergeRead(prev, F, r).some(x => x.name === 'Igor Shesterkin'), r);
answer = () => ({ passes: [] }); r = await read(); let m = S.mergeRead(prev, F, r);
ok('a real empty list does clear it (sold)', !r.errors.length && !m.some(x => x.name === 'Igor Shesterkin'), m); ok('team passes and other seasons stay', m.length === 2 && m.some(x => x.kind === 'team'), m);
answer = () => ({ passes: [IGOR] }); r = await read(); m = S.mergeRead(prev, F, r); ok('a pass is never doubled', m.filter(x => x.key === p.key).length === 1 && m.length === 3, m);

// The search box's own name match, taken from the page.
const h = fs.readFileSync(new URL('../../swaps.html', import.meta.url), 'utf8'), a = h.indexOf('const plainNm ='), code = h.slice(a, h.indexOf('\nconst keyLbl', a));
const hit = new Function(code + '; return nameHit;')();
for (const [n, q] of [['Igor Shesterkin', 'igor shesterkin'], ['Igor Shesterkin', 'Shesterkin, Igor'], ['Igor Shesterkin', 'igor  shes'], ['Igor Shesterkin', 'igor\u00a0shesterkin'], ['José Ramírez', 'jose ramirez'], ['Ryan O\'Reilly', 'o\u2019reilly'], ['Ryan O\'Reilly', 'oreilly'],
  ['J.T. Miller', 'jt miller'], ['J.T. Miller', 'j.t.'], ['Rasmus Højgaard', 'hojgaard'], ['Ukko-Pekka Luukkonen', 'ukko pekka'], ['Ukko-Pekka Luukkonen', 'ukkopekka'], ['Matěj  Blümel', 'matej blumel']]) ok(`"${q}" finds ${n}`, hit(n, q));
for (const [n, q] of [['Igor Shesterkin', 'igor sorokin'], ['Ilya Sorokin', 'igor'], ['Igor Shesterkin', '..'], [null, 'igor']]) ok(`"${q}" does not find ${n}`, !hit(n, q));
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
