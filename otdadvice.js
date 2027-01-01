/* What to add for weak days, and who fits next year (member requests, 2026-12-31). Used by /otd. Every figure comes from
   otdcalc.js: a quick look at each player first, then the whole year worked out again with him in for the ones shown.
   Works in a page (window.OTDAdvice) and on the server (import './otdadvice.js' after otdcalc.js). */
(function (root) {
  'use strict';
  const C = root.OTDCalc, now = () => (root.performance || Date).now();
  // Work goes on for 12ms, then the page (or the server) gets a turn.
  const pacer = () => { let t = now(); return async () => { if (now() - t < 12) return; await new Promise(r => setTimeout(r, 0)); t = now(); }; };
  // Month and day -> that day of the year being counted.
  const dayMap = Y => { const m = new Map(); for (const D of Y.days) { const d = D.date; m.set(typeof d === 'string' ? d.slice(5) : `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, D); } return m; };
  /* One player's games against the days as they stand, in date order, his cap used up as he claims. skip: the pass he takes
     the place of. -> { gain, won: [{ n, rax, add }], lost: [n] } */
  function against(md, p, skip, claims, only) {
    const gs = []; for (const g of p.games || []) { const D = md.get(g[0]); if (D && (!only || only.has(D.n))) gs.push([D, g[1]]); }
    gs.sort((a, b) => a[0].n - b[0].n);
    let cap = p.capLeft == null ? Infinity : p.capLeft, gain = 0; const won = [], lost = [];
    for (const [D, base] of gs) { const rax = Math.min(base * p.mult, cap); if (!(rax > 0)) continue;
      const me = { sport: p.sport, rax }, L = []; for (const a of [D.won, D.lost]) for (const o of a) if (o.i !== skip) L.push({ sport: o.sport, rax: o.rax }); L.push(me);
      const s = C.scoreDay(L, claims), add = s.earned - D.earned; gain += add;
      if (s.won.includes(me)) { won.push({ n: D.n, rax, add }); cap -= rax; } else lost.push(D.n); }
    return { gain, won, lost };
  }
  /* The best players for some days. passes: what's counted now, as OTDCalc.pass gives them. days: day numbers from the start
     date. cands: [{ pass (at the new level), at: the pass he replaces (-1 = new), ... }]. Anyone who wouldn't win a claim on
     any of those days is left out. top: how many to work out in full.
     -> { was, year, rows: [{ c, day, days, year }] }, most on those days first. */
  async function forDays(o) {
    const claims = o.claims === 2 ? 2 : 3, opt = { claims, from: o.from }, Y = C.year(o.passes, opt), md = dayMap(Y), want = new Set(o.days), rest = pacer(), live = o.live || (() => true), L = [];
    const was = o.days.reduce((t, n) => t + Y.days[n].earned, 0);
    for (const c of o.cands) { await rest(); if (!live()) return null; const q = against(md, c.pass, c.at, claims, want); if (q.won.length && q.gain > 0.5) L.push({ c, q: q.gain }); }
    L.sort((a, b) => b.q - a.q);
    const rows = [], top = o.top || 12;
    for (const x of L.slice(0, top * 3)) { if (rows.length >= top) break; await rest(); if (!live()) return null;
      const list = o.passes.slice(), i = x.c.at >= 0 ? x.c.at : list.length; list[i] = x.c.pass;
      const Z = C.year(list, opt); let day = 0, days = 0;
      for (const n of want) { day += Z.days[n].earned - Y.days[n].earned; if (Z.days[n].won.some(r => r.i === i)) days++; }
      // His cap can run out before the day comes: then he claims nothing on it.
      if (days && day > 0.5) rows.push({ c: x.c, day, days, year: Z.total - Y.total }); }
    rows.sort((a, b) => b.day - a.day || b.year - a.year);
    return { was, year: Y.total, checked: o.cands.length, rows };
  }
  /* Players of a season still being played, for next year: most rax on light days first, then most rax. A light day is one
     with less than half the usual day's claims. -> { light: how many, line, rows: [{ c, add, light, lightRax, covered, year }] } */
  async function forNextYear(o) {
    const claims = o.claims === 2 ? 2 : 3, opt = { claims, from: o.from }, Y = C.year(o.passes, opt), md = dayMap(Y), rest = pacer(), live = o.live || (() => true), line = Y.total / 365 / 2, rows = [];
    for (const c of o.cands) { await rest(); if (!live()) return null; const q = against(md, c.pass, c.at, claims); if (!q.won.length || !(q.gain > 0.5)) continue;
      // A day his pass claims on already, at a lower level, isn't a new day: it counts as covered.
      const li = q.won.filter(w => Y.days[w.n].earned < line || !Y.days[w.n].earned), fresh = w => c.at < 0 || !Y.days[w.n].won.some(r => r.i === c.at), add = q.won.filter(fresh);
      rows.push({ c, add: add.length, light: li.filter(fresh).length, lightRax: li.reduce((t, w) => t + w.add, 0), covered: q.lost.length + q.won.length - add.length, year: q.gain, dates: li.filter(fresh).map(w => Y.days[w.n].date) }); }
    rows.sort((a, b) => b.lightRax - a.lightRax || b.year - a.year);
    const top = rows.slice(0, o.top || 30);
    for (const r of top) { await rest(); if (!live()) return null; const list = o.passes.slice(); list[r.c.at >= 0 ? r.c.at : list.length] = r.c.pass; r.year = C.year(list, opt).total - Y.total; }
    return { line, light: Y.days.filter(D => D.earned < line || !D.earned).length, rows: top, fit: rows.length };
  }
  /* A pass once its season is over: the all-time cap of a finished season counts, less what it has earned. */
  const settled = (p, games) => { const x = C.pass(p, games), cap = C.capOf({ ...p, season: 2000 }, x.lv) - (Number(p.earned) || 0); return { ...x, capLeft: cap, mult: cap <= 0 || x.lv < 0 ? 0 : (Number(p.mult) || C.ladder(p)[x.lv][1]) }; };
  root.OTDAdvice = { forDays, forNextYear, settled, against, dayMap };
})(globalThis);
