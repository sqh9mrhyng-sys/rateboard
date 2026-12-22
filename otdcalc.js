/* The one OTD calculator (2026-12-22). Every OTD screen, the Prebuilt loadouts and the Ask bot had its own copy of these
   rules, and each screen loaded games its own way. The same passes, start day and claim setting now give the same numbers
   everywhere because they come from here. Works in a page (window.OTDCalc) and on the server (import '../otdcalc.js').

   The rules:
   - Two claims a sport a day. With 3 claims, one more a day: the best one left over from any sport.
   - A pass claims a day's rax x its level's multiplier on that month and day, whatever year the game was in. February 29
     only counts in a year that has one.
   - Below Iconic a pass from a finished season stops for good at its all-time cap; the last claim is cut to what's left.
     Passes of a season still being played, and Iconic passes, have no cap.
   - One result a day per player (a doubleheader is one claim). */
(function (root) {
  'use strict';
  const DAY = 86400000;
  /* Today for OTD, the same for everyone: the day in Alaska (it turns over at 4am Eastern, before Real's 7am). */
  const today = now => new Date((now || Date.now())).toLocaleDateString('en-CA', { timeZone: 'America/Anchorage' });
  // The 365 days from a start day, as YYYY-MM-DD.
  const yearDays = from => { const t = Date.parse(from + 'T12:00:00Z'); return Array.from({ length: 365 }, (_, n) => new Date(t + n * DAY).toISOString().slice(0, 10)); };

  /* One day. list: [{ sport, rax, ... }] -> which are claimed. Ties go to the one listed first. */
  function scoreDay(list, claims) {
    const by = new Map(), won = [], spare = []; let total = 0, earned = 0;
    for (const r of list) { total += r.rax; if (!by.has(r.sport)) by.set(r.sport, []); by.get(r.sport).push(r); }
    for (const a of by.values()) { a.sort((x, y) => y.rax - x.rax); a.forEach((r, n) => { if (n < 2) { earned += r.rax; won.push(r); } else spare.push(r); }); }
    if (claims >= 3 && spare.length) { spare.sort((x, y) => y.rax - x.rax); spare[0].extra = true; earned += spare[0].rax; won.push(spare[0]); }
    return { earned, total, won };
  }

  /* A whole year. passes: [{ sport, mult, capLeft (Infinity = no cap), games: [[MM-DD, base rax]] }].
     -> total, lost, claimDays, coverage (% of the 365 days), perDay, months, per pass, and every day. */
  function year(passes, opt) {
    const o = opt || {}, claims = Number(o.claims) === 2 ? 2 : 3, from = o.from || today(), dates = yearDays(from), byDay = new Map();
    const rem = passes.map(p => p.capLeft == null || p.capLeft === Infinity ? Infinity : Math.max(0, p.capLeft)), per = passes.map(() => ({ won: 0, lost: 0, days: 0, capHit: null }));
    passes.forEach((p, i) => { if (!(p.mult > 0)) return; for (const g of p.games || []) { if (!byDay.has(g[0])) byDay.set(g[0], []); byDay.get(g[0]).push({ i, sport: p.sport, base: g[1] }); } });
    const days = [], months = []; let total = 0, lost = 0, claimDays = 0;
    dates.forEach((date, n) => {
      const lst = (byDay.get(date.slice(5)) || []).map(r => ({ i: r.i, sport: r.sport, rax: Math.min(r.base * passes[r.i].mult, rem[r.i]) })).filter(r => r.rax > 0);
      const s = lst.length ? scoreDay(lst, claims) : { earned: 0, total: 0, won: [] }, W = new Set(s.won), D = { n, date, earned: s.earned, lostRax: s.total - s.earned, won: s.won, lost: lst.filter(r => !W.has(r)), by: {}, byLost: {} };
      for (const r of lst) { const p = per[r.i];
        if (W.has(r)) { p.won += r.rax; p.days++; D.by[r.sport] = (D.by[r.sport] || 0) + r.rax; if (rem[r.i] !== Infinity) { rem[r.i] -= r.rax; if (rem[r.i] <= 0.0001 && !p.capHit) p.capHit = date; } }
        else { p.lost += r.rax; D.byLost[r.sport] = (D.byLost[r.sport] || 0) + r.rax; } }
      const ym = date.slice(0, 7); let m = months[months.length - 1]; if (!m || m.ym !== ym) months.push(m = { ym, rax: 0, lost: 0, days: 0 });
      m.rax += D.earned; m.lost += D.lostRax; if (D.earned > 0) { m.days++; claimDays++; } total += D.earned; lost += D.lostRax; days.push(D);
    });
    return { from, to: dates[364], claims, total, lost, claimDays, coverage: Math.round(claimDays / 365 * 1000) / 10, perDay: total / 365, months, per, days };
  }

  /* ---------- Games, loaded once and never guessed ----------
     Every pass's games come in one request (op=otdgames), and each pass has a status:
       ok      games with rax             zero    games on file, none earned rax (a real zero)
       none    nothing on file for him    nodata  that season isn't in the game log
       loading / failed                   no answer yet, or the request failed - NOT zero
     A total is only final when no pass in it is loading or failed. */
  const G = new Map(), ST = new Map(), flying = new Map();
  const SETTLED = { ok: 1, zero: 1, none: 1, nodata: 1 };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function ask(keys, tries) {
    const by = new Map(); for (const k of keys) { const [sp, se, id] = k.split(':'), g = sp + '.' + se; if (!by.has(g)) by.set(g, []); by.get(g).push(id); }
    const u = '/api/swaps?op=otdgames&keys=' + [...by].map(([g, ids]) => g + '.' + ids.join('-')).join(',');
    for (let t = 0; ; t++) {
      try { const r = await root.fetch(u); const j = await r.json().catch(() => null); if (r.ok && j && j.status) return j; } catch (e) {}
      if (t + 1 >= tries) return null; await wait(600 * Math.pow(2, t) + Math.random() * 300);   // busy, limited or offline: ask again, a little later each time
    }
  }
  /* Loads what isn't here yet. again: also try the ones that failed. Two calls for the same pass share one request.
     Resolves to { ready, waiting: [keys], failed: [keys] } for the keys asked for. */
  async function load(keys, opt) {
    const o = opt || {}, all = [...new Set(keys)], need = all.filter(k => !SETTLED[ST.get(k)] && !flying.has(k));
    for (let i = 0; i < need.length; i += 150) { const part = need.slice(i, i + 150); part.forEach(k => ST.set(k, 'loading'));
      const job = ask(part, o.tries || 4).then(j => { for (const k of part) { const s = j && j.status[k]; if (s) { ST.set(k, s); G.set(k, (j.games || {})[k] || []); } else ST.set(k, 'failed'); flying.delete(k); } });
      part.forEach(k => flying.set(k, job)); }
    await Promise.all([...new Set(all.map(k => flying.get(k)).filter(Boolean))]);
    return check(all);
  }
  const check = keys => { const waiting = [], failed = []; for (const k of keys) { const s = ST.get(k); if (s === 'failed') failed.push(k); else if (!SETTLED[s]) waiting.push(k); } return { ready: !waiting.length && !failed.length, waiting, failed }; };
  // Games that came another way (a member's own scan): trusted as they are.
  const put = (k, games, status) => { G.set(k, games || []); ST.set(k, status || (games && games.length ? 'ok' : 'none')); };
  const STATUS_TEXT = { zero: 'Played, earned no rax', none: 'No games on file', nodata: 'Season not on file yet', loading: 'Loading…', failed: "Didn't load" };

  root.OTDCalc = { today, yearDays, scoreDay, year, load, check, put, games: k => G.get(k) || [], status: k => ST.get(k) || 'loading', STATUS_TEXT, _reset: () => { G.clear(); ST.clear(); flying.clear(); } };
})(globalThis);
