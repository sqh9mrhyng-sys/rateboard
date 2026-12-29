/* Swaps and 160s hour by hour, for Admin, Swaps (Dennis, 2026-12-28: "how many people have swaps/160s in a set hour, total
   amount of each, and top people"). Reads only. A swap counts once however many sides it has; called-off ones never count
   as swaps. Dennis only (the op checks it). */
const OFF = "('cancelled','cancelling')", all = async (db, q, ...b) => ((await db.prepare(q).bind(...b).all()).results) || [];

export async function hourTotals(db, from, to) {
  const H = new Map(), g = d => H.get(d) || H.set(d, { due: d, people: 0, swapPeople: 0, people160: 0, swaps: 0, late: 0, off: 0, n160: 0, niche: 0 }).get(d);
  for (const r of await all(db, `SELECT dueAt AS d, SUM(CASE WHEN status NOT IN ${OFF} THEN 1 ELSE 0 END) AS n, SUM(CASE WHEN status NOT IN ${OFF} AND late=1 THEN 1 ELSE 0 END) AS l, SUM(CASE WHEN status IN ${OFF} THEN 1 ELSE 0 END) AS o
      FROM swap_matches WHERE dueAt >= ? AND dueAt < ? AND status <> 'cleared' GROUP BY dueAt`, from, to)) Object.assign(g(Number(r.d)), { swaps: Number(r.n) || 0, late: Number(r.l) || 0, off: Number(r.o) || 0 });
  for (const r of await all(db, `SELECT dueAt AS d, SUM(CASE WHEN COALESCE(kind,'') <> 'niche' THEN 1 ELSE 0 END) AS n, SUM(CASE WHEN kind='niche' THEN 1 ELSE 0 END) AS c FROM swap_160 WHERE dueAt >= ? AND dueAt < ? AND status <> 'cancelled' GROUP BY dueAt`, from, to)) Object.assign(g(Number(r.d)), { n160: Number(r.n) || 0, niche: Number(r.c) || 0 });
  // Each person once an hour, whatever they have in it.
  for (const r of await all(db, `SELECT d, COUNT(DISTINCT LOWER(k)) AS n, COUNT(DISTINCT CASE WHEN t='s' THEN LOWER(k) END) AS s, COUNT(DISTINCT CASE WHEN t='x' THEN LOWER(k) END) AS x FROM (
      SELECT dueAt AS d, a AS k, 's' AS t FROM swap_matches WHERE dueAt >= ?1 AND dueAt < ?2 AND status NOT IN ('cancelled','cancelling','cleared') UNION ALL SELECT dueAt, b, 's' FROM swap_matches WHERE dueAt >= ?1 AND dueAt < ?2 AND status NOT IN ('cancelled','cancelling','cleared')
      UNION ALL SELECT dueAt, buyer, CASE WHEN kind='niche' THEN 'n' ELSE 'x' END FROM swap_160 WHERE dueAt >= ?1 AND dueAt < ?2 AND status <> 'cancelled' UNION ALL SELECT dueAt, seller, CASE WHEN kind='niche' THEN 'n' ELSE 'x' END FROM swap_160 WHERE dueAt >= ?1 AND dueAt < ?2 AND status <> 'cancelled') GROUP BY d`, from, to)) Object.assign(g(Number(r.d)), { people: Number(r.n) || 0, swapPeople: Number(r.s) || 0, people160: Number(r.x) || 0 });
  const day = (await all(db, `SELECT COUNT(DISTINCT LOWER(k)) AS n FROM (SELECT a AS k FROM swap_matches WHERE dueAt >= ?1 AND dueAt < ?2 AND status NOT IN ('cancelled','cancelling','cleared') UNION ALL SELECT b FROM swap_matches WHERE dueAt >= ?1 AND dueAt < ?2 AND status NOT IN ('cancelled','cancelling','cleared')
      UNION ALL SELECT buyer FROM swap_160 WHERE dueAt >= ?1 AND dueAt < ?2 AND status <> 'cancelled' UNION ALL SELECT seller FROM swap_160 WHERE dueAt >= ?1 AND dueAt < ?2 AND status <> 'cancelled')`, from, to))[0];
  return { hours: [...H.values()].filter(h => h.people || h.off).sort((x, y) => x.due - y.due), people: Number(day && day.n) || 0 };
}

export async function hourPeople(db, due) {
  const rows = await all(db, `SELECT LOWER(k) AS k, MIN(k) AS name, SUM(t='s') AS swaps, SUM(t='b') AS buy, SUM(t='x') AS sell, SUM(t='n') AS niche FROM (
      SELECT a AS k, 's' AS t FROM swap_matches WHERE dueAt=?1 AND status NOT IN ('cancelled','cancelling','cleared') UNION ALL SELECT b, 's' FROM swap_matches WHERE dueAt=?1 AND status NOT IN ('cancelled','cancelling','cleared')
      UNION ALL SELECT buyer, CASE WHEN kind='niche' THEN 'n' ELSE 'b' END FROM swap_160 WHERE dueAt=?1 AND status <> 'cancelled' UNION ALL SELECT seller, CASE WHEN kind='niche' THEN 'n' ELSE 'x' END FROM swap_160 WHERE dueAt=?1 AND status <> 'cancelled') GROUP BY LOWER(k)`, due);
  const rs = new Map(); for (let i = 0; i < rows.length; i += 90) { const p = rows.slice(i, i + 90).map(r => r.name); for (const u of await all(db, `SELECT key, rsUser FROM swap_users WHERE key IN (${p.map(() => '?').join(',')})`, ...p)) rs.set(String(u.key).toLowerCase(), u.rsUser); }
  return rows.map(r => ({ user: rs.get(r.k) || r.name, key: r.name, swaps: Number(r.swaps) || 0, buy: Number(r.buy) || 0, sell: Number(r.sell) || 0, niche: Number(r.niche) || 0 })).sort((x, y) => (y.swaps + y.buy + y.sell + y.niche) - (x.swaps + x.buy + x.sell + x.niche) || y.swaps - x.swaps || x.user.localeCompare(y.user));
}
