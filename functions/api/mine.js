/* My Analytics' API: Dennis only. Every method and every op goes through the same owner check before anything else runs,
   and nothing is ever cacheable. */
import { sdb } from '../../lib/mine/sync.js';
import { isOwnerReq, getMeta } from '../../lib/mine/core.js';
const H = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex', 'vary': 'x-rb-token' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: H });
export async function onRequest({ request, env }) {
  if (!(await isOwnerReq(env, request))) return json({ error: 'Not available.' }, 403);
  const url = new URL(request.url), op = url.searchParams.get('op') || '', db = await sdb(env); if (!db) return json({ error: 'No database.' }, 503);
  if (op === 'probe') { const n = url.searchParams.get('n'); if (n) return json(await db.prepare('SELECT * FROM probe WHERE name=?').bind(n).first()); return json({ state: await getMeta(db, 'probe_v1'), list: (await db.prepare('SELECT name, url, st, LENGTH(body) AS len, at FROM probe ORDER BY at').all()).results }); }
  if (op === 'peek') { const all = async (q, ...a) => (await db.prepare(q).bind(...a).all()).results; return json({ meta: await all("SELECT k, substr(v,1,900) AS v FROM meta WHERE k NOT IN ('probe_v1','pack_plan')"), src: await all('SELECT * FROM src WHERE seen>0 OR err IS NOT NULL'), kinds: await all('SELECT kind, typ, COUNT(*) AS n, SUM(val) AS s, MIN(at) AS a, MAX(at) AS b, MAX(disp) AS d, MAX(info) AS i, MIN(val) AS mn, MAX(val) AS mx FROM led GROUP BY kind, typ, val<0 ORDER BY n DESC'), counts: await all("SELECT 'card' AS t, COUNT(*) AS n FROM card UNION ALL SELECT 'pack', COUNT(*) FROM pack UNION ALL SELECT 'packread', COUNT(*) FROM pack WHERE readAt IS NOT NULL UNION ALL SELECT 'pass', COUNT(*) FROM pass UNION ALL SELECT 'earn', COUNT(*) FROM earn") }); }
  return json({ error: 'Unknown.' }, 404);
}
