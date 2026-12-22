/* Data for the preview site at /preview (2026-12-22). Nothing here works anything out anew: every number comes from the
   site's own public answers (the same ones the current pages read), cut down to what a screen shows and kept in memory a
   while so many visitors cost one read. Signed-out data only - what a member sees of their own is asked for by their own
   browser with their own sign-in. */
export const PACK_SP = ['nfl', 'ncaaf', 'nba', 'ncaam', 'nhl', 'mlb', 'wnba', 'golf'];
export const CUR = { nfl: 2026, ncaaf: 2026, nba: 2027, ncaam: 2027, nhl: 2026, mlb: 2026, wnba: 2026, golf: 2026, soccer: 2026 };
const RUNG = [[80, 'Rare'], [180, 'Epic'], [380, 'Legendary 1'], [1380, 'Mystic 1'], [3380, 'Iconic 1']];
const goalOf = g => { if (g == null || g === '') return null; const n = Number(g); if (!Number.isFinite(n)) return String(g).slice(0, 24); const r = RUNG.find(x => x[0] === n); return r ? r[1] : n > 0 ? `${n.toLocaleString('en-US')} rating` : null; };
// Names people typed in all small letters read as names.
const nameOf = n => { n = String(n || '').trim().replace(/\s+/g, ' '); return n === n.toLowerCase() ? n.replace(/(^|[\s'-])([a-z\u00e0-\u017e])/g, (m, a, b) => a + b.toUpperCase()) : n; };
const MIN = 60000, OTD_ID = /^(all|nfl|ncaaf|nba|ncaam|nhl|mlb|wnba|golf)_(i1|l1)$/;

export function makePreviewData({ web, heavy, projFor }) {
  const C = new Map();
  /* Kept answers: a fresh one is returned as is; an old one is returned at once and renewed behind it; with none, the reader
     waits. A failed renewal keeps the old answer, and its own time is what the page shows. */
  const kept = (key, ttl, make) => {
    let c = C.get(key); const now = Date.now();
    if (c && c.val && now - c.at < ttl) return Promise.resolve(c.val);
    if (!c) { c = { at: 0, val: null, p: null, fail: 0 }; C.set(key, c); if (C.size > 260) C.delete(C.keys().next().value); }
    if (!c.p && now - c.fail > 5000) c.p = make().then(v => { if (v) { c.val = v; c.at = Date.now(); } else c.fail = Date.now(); return c.val; }).catch(() => { c.fail = Date.now(); return c.val; }).finally(() => { c.p = null; });
    return c.val ? Promise.resolve(c.val) : c.p || Promise.resolve(null);
  };
  const get = async (base, path, ms = 45000) => { const r = await fetch(base() + path, { signal: AbortSignal.timeout(ms) }); if (!r.ok) return null; const j = await r.json(); return j && !j.error ? j : null; };
  const W = p => get(web, p), H = p => get(heavy, p);

  // Player photos by sport and id, and by name for lists that carry no id. From the most-owned list, so not everyone has one.
  const photos = () => kept('photos', 6 * 60 * MIN, async () => { const j = await W('/api/swaps?op=ownerlist'); if (!j || !j.items) return null; const id = {}, nm = {}, own = {}; for (const x of j.items) if (x.av) { id[`${x.s}:${x.id}`] = x.av; nm[`${x.s}|${x.n}|${x.t}`] = x.av; } for (const x of j.items) own[`${x.s}:${x.se}:${x.id}`] = x.o; return { id, nm, own }; });
  // Season averages for boosts: the projections already in memory, else the saved list.
  const seasonAvg = async sp => { const P = projFor(sp); if (P && P.rows) return P.rows; const c = await kept('proj:' + sp, 30 * MIN, async () => { const j = await H(`/api/swaps?op=projections&sport=${sp}&list=1`); return j && j.rows ? j.rows.map(r => ({ n: r.n, t: r.t, a: r.a, gp: r.gp })) : null; }); return c || []; };
  const otdIndex = () => kept('otd', 5 * MIN, async () => { const j = await W('/api/swaps?op=otdprebuilt'); return j && { at: j.at, list: j.list.map(({ players, ...x }) => ({ ...x, names: (players || []).slice(0, 3).map(p => p[3]) })) }; });
  const otdDoc = id => OTD_ID.test(id) ? kept('otd:' + id, 5 * MIN, async () => { const d = await W('/api/swaps?op=otdprebuilt&id=' + id); if (!d) return null; const { seasons, ...x } = d, F = await photos(); for (const p of x.players) p.av = F && F.id[`${p.sport}:${p.id}`] || null; return x; }) : Promise.resolve(null);
  const boosts = () => kept('boosts', 5 * MIN, async () => { const j = await H('/api/swaps?op=boosttop'); if (!j || !j.sports) return null;
    const out = { at: j.at, day: j.day, sports: {}, attrs: j.attrs || {} };
    for (const [sp, L] of Object.entries(j.sports)) { const F = await photos(), avg = new Map((await seasonAvg(sp)).map(r => [`${r.n}|${r.t}`, r]));
      out.sports[sp] = (L || []).map(x => { const r = avg.get(`${x.n}|${x.t}`); return { n: x.n, u: x.u, t: x.t, p: x.p, opp: x.opp, h: x.h, at: x.at, v: x.v, x2: sp === 'ncaaf' && j.day >= '2026-12-01' && j.day < '2027-02-01', a: r ? r.a : null, av: F && F.nm[`${sp}|${x.n}|${x.t}`] || null }; }); }
    return out; });
  const movers = () => kept('movers', 15 * MIN, async () => { const j = await W('/api/swaps?op=movers'); if (!j || !j.items) return null; const it = j.items, big = it.filter(x => x.o >= 300 && x.pct != null);
    const cut = L => L.map(x => ({ s: x.s, se: x.se, id: x.id, n: x.n, o: x.o, ch: x.ch, pch: x.pch, pct: x.pct, av: x.av, u: x.u })), top = (L, f, n = 60) => { const by = {}; const o = []; for (const x of L.slice().sort(f)) { by[x.s] = (by[x.s] || 0) + 1; if (o.length < n || by[x.s] <= 25) o.push(x); } return cut(o); };
    return { at: j.at, from: j.from, to: j.to, spans: j.spans, added: top(it.filter(x => x.ch > 0), (a, b) => b.ch - a.ch), pct: top(big.filter(x => x.pct > 0), (a, b) => b.pct - a.pct), down: top(it.filter(x => x.ch < 0), (a, b) => a.ch - b.ch) }; });
  const packs = (sp, se) => { if (!PACK_SP.includes(sp) || !(se >= 2014 && se <= 2030)) return Promise.resolve(null);
    return kept(`packs:${sp}:${se}`, 30 * MIN, async () => { const j = await H(`/api/rax?plays=board&seasons=${sp}:${se}&min=0`); if (!j || !Array.isArray(j.rows)) return null; const F = await photos();
      return { at: Date.now(), sport: sp, season: se, rows: j.rows.filter(r => r.plays >= 3).map(r => [r.playerId, r.player, r.team || '', r.plays, r.iconic || 0, r.mystic || 0, r.legendary || 0, r.epic || 0, r.avgRating, r.earnings ?? null, F && F.own[`${sp}:${se}:${r.playerId}`] || (r.owners ?? null)]) }; }); };
  const seasons = () => kept('seasons', 6 * 60 * MIN, async () => { const j = await H('/api/rax?gamelog=seasons'); if (!j) return null; const o = {}; for (const s of j.seasons || []) (o[s.sport] = o[s.sport] || []).push(s.season); for (const k in o) o[k].sort((a, b) => b - a); return o; });
  const leaders = (sp, se) => { if (!CUR[sp] || !(se >= 2014 && se <= 2030)) return Promise.resolve(null);
    return kept(`lead:${sp}:${se}`, 30 * MIN, async () => { const j = await H(`/api/rax?gamelog=query&mode=players&sport=${sp}&season=${se}&seasons=${sp}:${se}&limit=400&sort=rax&dir=desc`); if (!j || !Array.isArray(j.rows)) return null; const F = await photos();
      return { at: Date.now(), sport: sp, season: se, total: j.total, rows: j.rows.map(r => [r.playerId, r.player, r.team || '', r.games, r.rax, r.raxPerGame, r.bestRax, F && F.own[`${sp}:${se}:${r.playerId}`] || (r.owners ?? null), null, F && F.id[`${sp}:${r.playerId}`] || null]) }; }); };
  const polls = () => kept('polls', MIN, async () => { const j = await W('/api/swaps?op=polls'); if (!j) return null;
    const cut = x => ({ id: x.id, sp: x.sp, teams: x.teams, what: x.what, line: x.line, kind: x.kind, mid: x.mid, lockAt: x.lockAt, url: x.url, n: x.total, sides: (x.sides || []).map(s => ({ l: s.label, p: s.p, ev: s.ev, mult: s.mult, n: s.n })), best: x.best ? { l: x.best.label, p: x.best.p, ev: x.best.ev, mult: x.best.mult } : null, noEdge: x.noEdge, how: x.how, books: x.books, props: (x.props || []).slice(0, 3).map(q => Array.isArray(q) ? q[0] : q), propsN: x.propsN, done: x.done, locked: x.locked });
    return { at: j.at, day: j.day, counts: j.counts, otd: (j.otd || []).map(cut), karma: (j.karma || []).map(cut), players: (j.players || []).map(cut), noLines: (j.noLines || []).map(cut) }; });
  const closed = () => kept('closed', 2 * MIN, async () => { let cur = '', hits = null, at = 0; const items = [], wait = []; for (let i = 0; i < 6 && items.length < 60; i++) { const j = await W('/api/swaps?op=pollsclosed&n=50' + (cur ? '&cur=' + cur : '')); if (!j) break; at = at || j.now; hits = hits || j.hits;
      for (const x of j.items || []) { const pk = x.pred && x.pred.pick, o = pk && (x.opts || []).find(q => pk === q.label || pk.startsWith(q.label + ' ')), y = { teams: x.teams, sp: x.sp, q: x.q, url: x.url, at: x.closedAt, pick: pk || null, p: x.pred ? x.pred.p : null, mult: o ? o.mult : null, win: x.winner || null, ok: x.correct }; if (x.correct != null) items.push(y); else if (x.waiting && wait.length < 15) wait.push(y); }
      cur = j.next; if (!cur) break; } return at ? { at, items: items.slice(0, 60), wait, hits } : null; });
  const offers = () => kept('offers', 5 * MIN, async () => { const j = await W('/api/kv?key=ratebrd_market_v1'); if (!j) return null; const m = typeof j.value === 'string' ? JSON.parse(j.value) : j.value; const L = (m && m.offers) || [];
    // Who is buying is shown on the Board already; here only the prices.
    const fresh = L.filter(o => Number(o.ts) > Date.now() - 30 * 864e5);
    return { at: Date.now(), total: L.length, fresh: fresh.length, rows: fresh.map(o => ({ s: o.sport, n: nameOf(o.player), rate: Number(o.rate) || 0, se: o.season || null, goal: goalOf(o.goal), ts: o.ts || null })).filter(o => o.rate > 0).sort((a, b) => b.rate - a.rate).slice(0, 900) }; });
  const prices = () => kept('prices', 10 * MIN, async () => { const j = await W('/api/swaps?op=pricehist'); if (!j || !j.players) return null; const top = j.players.slice(0, 8), out = [];
    for (const p of top) { const d = await price(p.k); if (d) out.push(d); } return { at: Date.now(), players: j.players, top: out }; });
  const price = k => /^[a-z]{2,8}:20\d\d:\d{1,12}$/.test(k) ? kept('price:' + k, 10 * MIN, async () => { const j = await W('/api/swaps?op=pricehist&k=' + k); return j && j.series && { at: j.at, k: j.k, name: j.name, sport: j.sport, season: j.season, sales: j.sales, series: j.series }; }) : Promise.resolve(null);
  const owners = () => kept('owners', 60 * MIN, async () => { const j = await W('/api/swaps?op=ownerlist'); return j && { at: j.at, day: j.day, total: j.items.length, rows: j.items.slice(0, 500).map(x => ({ s: x.s, se: x.se, n: x.n, o: x.o, r: x.r, g: x.g, t: x.t, av: x.av, u: x.u })) }; });
  const passes = () => kept('passes', 60 * MIN, async () => { const j = await W('/api/swaps?op=passlb'); return j && { at: j.at, rows: j.items.map(x => ({ s: x.s, sd: x.sd, n: x.n, r: x.r, lv: x.lv, m: x.m, ra: x.ra, e: x.e, av: x.av, u: x.u })) }; });
  const golf = () => kept('g16', 10 * MIN, async () => { const j = await H('/api/swaps?op=g16'); return j && j.cnt && { cnt: j.cnt, best: (j.best || []).filter(x => x.kind === 'general'), avg: ((j.kinds || []).find(k => k.kind === 'general') || {}).avgTotal, top: (j.top || []).slice(0, 25).map(x => ({ n: x.name, r: x.r, v: x.v, tour: x.tour, day: x.day, round: x.round })) }; });

  const all = async o => { const k = Object.keys(o), v = await Promise.all(k.map(x => o[x])); return Object.fromEntries(k.map((x, i) => [x, v[i]])); };
  const n = (v, d) => Math.round(Number(v) || d);
  const VIEWS = {
    overview: async () => { const d = await all({ otd: otdIndex(), hero: otdDoc('all_i1'), boosts: boosts(), movers: movers(), packs: packs('nfl', CUR.nfl), polls: polls(), closed: closed(), offers: offers(), prices: prices(), leaders: leaders('nfl', CUR.nfl), seasons: seasons() });
      // Overview shows the start of each list; the full ones load on their own pages.
      const cut = (x, f) => x ? { ...x, ...f(x) } : x, soon = Date.now();
      d.boosts = cut(d.boosts, x => ({ sports: Object.fromEntries(Object.entries(x.sports).map(([k, L]) => [k, L.filter(r => Date.parse(r.at) > soon).slice(0, 12)])) }));
      d.movers = cut(d.movers, x => ({ added: x.added.slice(0, 10), pct: x.pct.slice(0, 10), down: x.down.slice(0, 10) }));
      d.offers = cut(d.offers, x => ({ rows: x.rows.slice(0, 10) })); d.leaders = cut(d.leaders, x => ({ rows: x.rows.slice(0, 60) }));
      d.packs = cut(d.packs, x => ({ n: x.rows.length, rows: x.rows.filter(r => r[3] >= 100) }));
      d.polls = cut(d.polls, x => ({ nk: x.karma.length, np: x.players.length, nn: x.noLines.length, no: x.otd.length, karma: x.karma.slice(0, 8), players: x.players.slice(0, 3), noLines: [] }));
      d.closed = cut(d.closed, x => ({ items: [], wait: [] })); d.prices = cut(d.prices, x => ({ players: x.players.slice(0, 8), top: x.top.slice(0, 5) })); return d; },
    packs: async q => all({ packs: packs(String(q.sport || 'nfl'), n(q.season, CUR[q.sport] || 2026)), seasons: seasons() }),
    otd: async q => all({ otd: otdIndex(), hero: otdDoc(OTD_ID.test(q.id || '') ? q.id : 'all_i1') }),
    boosts: async () => all({ boosts: boosts() }),
    polls: async () => all({ polls: polls(), closed: closed() }),
    market: async () => all({ movers: movers(), offers: offers(), prices: prices() }),
    price: async q => all({ price: price(String(q.k || '')) }),
    owners: async () => all({ owners: owners() }), passes: async () => all({ passes: passes() }), golf: async () => all({ golf: golf() }),
    leaders: async q => all({ leaders: leaders(String(q.sport || 'nfl'), n(q.season, CUR[q.sport] || 2026)), seasons: seasons() }),
  };
  return async (view, q = {}) => VIEWS[view] ? { ok: true, view, now: Date.now(), ...(await VIEWS[view](q)) } : null;
}
