/* /otd's "Make this day better" and "Next year" (otdadvice.js), 2026-12-31.   node server/tests/otd-advice.mjs
   Made-up passes. Every figure is checked against the whole year worked out with and without the player. */
import '../../otdcalc.js'; import '../../otdadvice.js';
const C = globalThis.OTDCalc, A = globalThis.OTDAdvice; let ok = 0, bad = 0; const ck = (n, c, x = '') => { c ? ok++ : bad++; console.log(c ? 'PASS' : 'FAIL', n, c ? '' : x); };
const near = (a, b) => Math.abs(a - b) < 0.01, from = '2026-12-31', days = C.yearDays(from), at = md => days.findIndex(d => d.slice(5) === md);
const P = (sport, season, rating, games, earned = 0) => C.pass({ sport, season, kind: 'player', rating, earned }, games);

{ // One day: who wins a claim, what it adds that day and over the year, and who is left out.
  const base = [P('nfl', 2024, 3380, [['12-24', 10], ['10-01', 5]]), P('nfl', 2024, 3380, [['12-24', 9]]), P('nba', 2025, 380, [['12-24', 20]])];   // 1,500 + 1,350 NFL, 500 NBA
  const c = (id, pass, i = -1) => ({ id, pass, at: i });
  const j = await A.forDays({ passes: base, days: [at('12-24')], from, cands: [
    c('small', P('nfl', 2025, 380, [['12-24', 1]])),                       // 25 rax: only the spare, nothing better is left over
    c('nba', P('nba', 2025, 380, [['12-24', 40], ['03-03', 10]])),          // second NBA claim
    c('other', P('nba', 2025, 380, [['11-11', 400]])),                      // never plays that day
    c('up', P('nba', 2025, 3380, [['12-24', 20]]), 2)] });                  // the same pass, Iconic
  ck('day total now', near(j.was, 3350), j.was); ck('most that day first', j.rows.map(r => r.c.id).join() === 'up,nba,small', j.rows.map(r => r.c.id));
  const by = Object.fromEntries(j.rows.map(r => [r.c.id, r])); ck('an upgrade counts the gain only', near(by.up.day, 20 * 125) && near(by.up.year, 2500)); ck('a new player: day and year', near(by.nba.day, 1000) && near(by.nba.year, 1250));
  const full = await A.forDays({ passes: base.concat(P('nfl', 2023, 3380, [['12-24', 8]])), days: [at('12-24')], from, cands: [c('small', P('nfl', 2025, 380, [['12-24', 1]]))] }); ck('a player who loses his claim is left out', full.rows.length === 0);
  const two = await A.forDays({ passes: base.concat(P('nfl', 2023, 3380, [['12-24', 8]])), days: [at('12-24')], from, claims: 2, cands: [c('nba', P('nba', 2025, 380, [['12-24', 40]])), c('nfl', P('nfl', 2025, 380, [['12-24', 30]]))] }); ck('two claims a sport: no spare', two.rows.length === 1 && two.rows[0].c.id === 'nba'); }

{ // A Legendary pass of a finished season that reaches its cap before the day claims nothing on it.
  const big = [['01-05', 300], ['02-05', 300], ['12-24', 50]]; const j = await A.forDays({ passes: [], days: [at('12-24')], from, cands: [{ id: 'cap', at: -1, pass: P('nba', 2025, 380, big) }, { id: 'icon', at: -1, pass: P('nba', 2025, 3380, big) }] });
  ck('capped out before the day: left out', j.rows.map(r => r.c.id).join() === 'icon', j.rows.map(r => r.c.id)); }

// Random passes: each shown row is the whole year with him minus the whole year without.
let s = 9; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, md = () => days[Math.floor(R() * 365)].slice(5), SP = ['nfl', 'nba', 'mlb', 'nhl'];
const rp = (live, lv) => { const g = new Map(); for (let i = 0; i < 25; i++) g.set(md(), Math.ceil(R() * 40)); const sp = SP[Math.floor(R() * 4)]; return P(live ? 'nfl' : sp, live ? 2026 : 2024, lv || [30, 180, 380, 1380, 3380][Math.floor(R() * 5)], [...g]); };
const base = Array.from({ length: 60 }, () => rp()), tot = L => C.year(L, { claims: 3, from });
{ const Y = tot(base), want = Y.days.slice().sort((a, b) => a.earned - b.earned).slice(0, 30).map(D => D.n), cands = Array.from({ length: 200 }, (_, i) => i < 40 ? { at: i, pass: C.pass({ ...base[i], rating: 3380, mult: 0 }, base[i].games) } : { at: -1, pass: rp(0, 380) });
  const j = await A.forDays({ passes: base, days: want, from, cands, top: 12 }); let good = j.rows.length === 12;
  for (const r of j.rows) { const L = base.slice(); if (r.c.at < 0) L.push(r.c.pass); else L[r.c.at] = r.c.pass; const Z = tot(L); if (!near(r.year, Z.total - Y.total) || !near(r.day, want.reduce((t, n) => t + Z.days[n].earned - Y.days[n].earned, 0)) || !(r.days > 0)) good = false; } ck('30 weak days: every figure matches the full year', good);
  const c1 = C.pass({ sport: 'nba', season: 2025, kind: 'player', rating: 3380 }, rp(0, 3380).games), L = base.filter(p => p.capLeft === Infinity), q = A.against(A.dayMap(tot(L)), c1, -1, 3); ck('the quick look equals the full year when nothing has a cap', near(q.gain, tot(L.concat(c1)).total - tot(L).total)); }

{ // Next year: light days first, the finished season's cap, days already covered.
  const passes = [P('nfl', 2024, 3380, [['09-13', 30], ['09-20', 30]]), P('nfl', 2024, 3380, [['09-13', 30]]), P('nfl', 2024, 3380, [['09-13', 30]])], g = (id, games, i = -1, e = 0) => ({ id, at: i, pass: A.settled({ sport: 'nfl', season: 2026, kind: 'player', rating: 380, earned: e }, games) });
  const j = await A.forNextYear({ passes, from, cands: [g('busy', [['09-13', 400]]), g('over', [['09-13', 10]]), g('light', [['10-04', 20], ['10-11', 20], ['09-13', 5]])] });
  ck('light days first, covered days counted', j.rows.map(r => r.c.id).join() === 'light,busy' && j.rows[0].add === 2 && j.rows[0].light === 2 && j.rows[0].covered === 1, JSON.stringify(j.rows.map(r => [r.c.id, r.add, r.light, r.covered])));
  ck('light days counted', j.light === 363, j.light);
  const capd = await A.forNextYear({ passes: [], from, cands: [g('star', [['09-13', 400], ['09-20', 400]])] }); ck("a Legendary pass stops at its finished season's cap", near(capd.rows[0].year, 12500), capd.rows[0].year);
  ck('the same pass has no cap while the season is on', P('nfl', 2026, 380, []).capLeft === Infinity && A.settled({ sport: 'nfl', season: 2026, rating: 380, earned: 500 }, []).capLeft === 12000);
  const own = await A.forNextYear({ passes: [A.settled({ sport: 'nfl', season: 2026, kind: 'player', rating: 180, earned: 0 }, [['10-04', 20]])], from, cands: [g('mine', [['10-04', 20]], 0)] }); ck('a day his own pass claims already is covered, not new', own.rows[0].add === 0 && own.rows[0].covered === 1 && near(own.rows[0].year, 300)); }

{ // A big account: quick, and the page gets a turn in between.
  const big = Array.from({ length: 1200 }, () => rp()), cands = Array.from({ length: 3000 }, () => ({ at: -1, pass: rp(0, 380) })); let last = performance.now(), mx = 0, go = true; (function f() { const n = performance.now(); mx = Math.max(mx, n - last); last = n; if (go) setTimeout(f, 0); })();
  const t = performance.now(); await A.forDays({ passes: big, days: [10], from, cands, top: 12 }); const ms = performance.now() - t; go = false; console.log(`1,200 passes, 3,000 players: ${Math.round(ms)}ms, longest stretch ${Math.round(mx)}ms`); ck('quick, in small steps', ms < 4000 && mx < 250, [ms, mx]);
  const gone = await A.forDays({ passes: big, days: [10], from, cands, live: () => false }); ck('stops when the sheet is closed', gone === null); }
console.log(ok, 'passed', bad, 'failed'); process.exit(bad ? 1 : 0);
