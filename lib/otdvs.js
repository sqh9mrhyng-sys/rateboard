import '../otdcalc.js';
/* Your passes against a best loadout (member request, 2026-12-25: "I see the top 24 OTD passes for the 2.4m a year. But I
   can't find a way to compare it to my owned passes at their current levels ... I'm trying to figure out what's the best
   order to level the rarity"). Everything the member holds is on the calendar at today's level; the loadout's players are
   then taken up to Legendary, Mystic and Iconic, the step that adds the most OTD rax a year for each rax of packs first, and the
   calendar is worked out again after every step. Used by /otd (Prebuilt) and by the Ask bot, so both say the same.
   Scoring is otdcalc.js, costs are the loadout's own (packs at 200, three times his average play a pack, never under 10). */
const C = globalThis.OTDCalc, PACK = 200, STARTS = [4, 9, 19];   // Legendary 1, Mystic 1, Iconic 1. The rarities below are passed on the way: as steps they only filled the list with single packs
const keyOf = p => p.key || `${p.sport}:${p.season}:${p.id}`, r0 = v => Math.round(v || 0), nap = () => new Promise(r => setImmediate(r));
const at = (p, k) => { const L = C.LEVELS[k]; return C.pass({ ...p, rating: Math.max(Number(p.rating) || 0, L[2]), mult: 0 }, p.games); };

export async function otdVsBest(doc, passes, games, opt = {}) {
  const claims = Number(opt.claims) === 2 ? 2 : 3, yr = l => C.year(l, { claims }), goal = doc.lv, GL = C.LEVELS[goal];
  const held = new Map((passes || []).filter(p => p.kind !== 'team').map(p => [keyOf(p), p])), T = new Map(doc.players.map(p => [`${p.sport}:${p.season}:${p.id}`, p]));
  const list = [], ix = new Map();
  for (const p of passes || []) { const k = keyOf(p), x = C.pass({ ...p, key: k }, games[k]); if (x.lv < 0 && !T.has(k)) continue; ix.set(k, list.length); list.push(x); }
  for (const [k, t] of T) if (!ix.has(k)) { ix.set(k, list.length); list.push(C.pass({ sport: t.sport, season: t.season, id: t.id, key: k, name: t.name, kind: 'player', rating: 0, earned: 0 }, games[k])); }
  const now = yr(list), start = new Map([...T.keys()].map(k => [k, list[ix.get(k)]]));
  /* Only your four best of a sport on a date can ever claim there once these players move up (they only push others down), so
     the rest are left out while the order is worked out. The totals before and after count everything. */
  const by = new Map(); list.forEach((p, i) => { if (T.has(p.key) || !(p.mult > 0)) return; for (const g of p.games) { const k = g[0] + p.sport; if (!by.has(k)) by.set(k, []); by.get(k).push([g[1] * p.mult, i, g]); } });
  const keep = list.map(() => []); for (const a of by.values()) { if (a.length > 4) a.sort((x, y) => y[0] - x[0]); for (const x of a.slice(0, 4)) keep[x[1]].push(x[2]); }
  const W = list.map((p, i) => T.has(p.key) ? p : { ...p, games: keep[i] });
  let Y, day; const redo = () => { Y = yr(W); day = new Map(); for (const D of Y.days) if (!day.has(D.date.slice(5))) day.set(D.date.slice(5), D); }; redo();
  // What one pass at level k would add: its days against the rest, in date order, stopping at its all-time cap.
  const gain = (i, k) => { const p = W[i], m = C.LEVELS[k][1]; let cap = C.capOf(p, k) - (Number(p.earned) || 0), g = 0;
    const gs = p.games.map(x => [day.get(x[0]), x[1]]).filter(x => x[0]).sort((a, b) => a[0].n - b[0].n);
    for (const [D, base] of gs) { if (cap <= 0) break; const rax = Math.min(base * m, cap); if (!(rax > 0)) continue; const me = { sport: p.sport, rax }, l = [me];
      for (const o of D.won) if (o.i !== i) l.push({ sport: o.sport, rax: o.rax }); for (const o of D.lost) if (o.i !== i) l.push({ sport: o.sport, rax: o.rax });
      const s = C.scoreDay(l, claims); g += s.earned - D.earned; if (cap !== Infinity && s.won.includes(me)) cap -= rax; }
    return g; };
  const price = (t, from, k) => { const need = Math.max(0, C.LEVELS[k][2] - (Number(from) || 0)); if (!(t.avg > 0)) return { need, packs: null, cost: null }; const packs = Math.ceil(need / Math.max(10, t.avg * 3)); return { need, packs, cost: packs * PACK }; };
  const steps = [], levels = STARTS.filter(k => k <= goal); if (!levels.includes(goal)) levels.push(goal);
  let M = []; for (const [k, t] of T) for (const lv of levels) M.push({ key: k, t, i: ix.get(k), lv, r: Infinity });
  for (let n = 0; n < 200; n++) { await nap(); let best = null; M = M.filter(m => m.lv > W[m.i].lv).sort((a, b) => b.r - a.r);
    for (const m of M) { if (best && m.r <= best.r) break; const c = price(m.t, W[m.i].rating, m.lv), g = gain(m.i, m.lv);
      m.g = g; m.c = c; m.r = g > 0.5 ? (c.cost > 0 ? g / c.cost : c.cost === 0 ? 1e9 : g / 1e9) : -1;   // no pack data: after everyone with a price
      if (m.r > 0 && (!best || m.r > best.r)) best = m; }
    if (!best) break;
    const from = W[best.i], was = Y.total; W[best.i] = at(from, best.lv); redo(); const add = Y.total - was, last = steps[steps.length - 1];
    if (last && last.key === best.key) { last.to = best.lv; last.need += best.c.need; last.packs = last.packs == null ? null : last.packs + best.c.packs; last.cost = last.cost == null ? null : last.cost + best.c.cost; last.adds += add; }
    else steps.push({ key: best.key, from: from.lv, to: best.lv, need: best.c.need, packs: best.c.packs, cost: best.c.cost, adds: add });
    for (const m of M) if (m.key === best.key) m.r = Infinity; }
  const end = list.map((p, i) => T.has(p.key) ? W[i] : p), after = yr(end), lvn = k => k < 0 ? 'General' : C.LEVELS[k][0];
  const first = new Map(); steps.forEach((s, n) => { if (!first.has(s.key)) first.set(s.key, n + 1); });
  const players = doc.players.map(t => { const k = `${t.sport}:${t.season}:${t.id}`, p = held.get(k), a = start.get(k), c = price(t, p ? p.rating : 0, goal), done = a.lv >= goal;
    return { sport: t.sport, season: t.season, id: t.id, name: t.name, team: t.team || '', own: !!p, level: p ? lvn(a.lv) : null, tier: p ? (a.lv < 0 ? 0 : C.LEVELS[a.lv][3]) : null, rating: p ? Math.round((Number(p.rating) || 0) * 10) / 10 : 0, need: GL[2], done,
      nowYear: r0(now.per[ix.get(k)].won), packs: done ? 0 : c.packs, cost: done ? 0 : c.cost, step: first.get(k) || null }; });
  const cost = players.reduce((s, p) => s + (p.cost || 0), 0);
  return { id: doc.id, sport: doc.sport, level: GL[0], claims, size: players.length, own: players.filter(p => p.own).length, done: players.filter(p => p.done).length, bestTotal: doc.total,
    now: r0(now.total), after: r0(after.total), cost, packs: players.reduce((s, p) => s + (p.packs || 0), 0), noPrice: players.filter(p => p.cost == null).length || undefined, passes: (passes || []).length, players,
    steps: steps.map(s => { const t = T.get(s.key); return { sport: t.sport, season: t.season, id: t.id, name: t.name, own: held.has(s.key), from: held.has(s.key) ? lvn(s.from) : null, to: lvn(s.to), tier: C.LEVELS[s.to][3], need: r0(s.need), packs: s.packs, cost: s.cost, adds: r0(s.adds) }; }) };
}
