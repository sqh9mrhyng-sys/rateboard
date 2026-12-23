/* My Analytics' API: Dennis only. Every method and every op goes through the same owner check before anything else runs,
   and nothing is ever cacheable. */
import { mdb, isOwnerReq, getMeta } from '../../lib/mine/core.js';
const H = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex', 'vary': 'x-rb-token' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: H });
export async function onRequest({ request, env }) {
  if (!(await isOwnerReq(env, request))) return json({ error: 'Not available.' }, 403);
  const url = new URL(request.url), op = url.searchParams.get('op') || '', db = await mdb(env); if (!db) return json({ error: 'No database.' }, 503);
  if (op === 'probe') { const n = url.searchParams.get('n'); if (n) return json(await db.prepare('SELECT * FROM probe WHERE name=?').bind(n).first()); return json({ state: await getMeta(db, 'probe_v1'), list: (await db.prepare('SELECT name, url, st, LENGTH(body) AS len, at FROM probe ORDER BY at').all()).results }); }
  return json({ error: 'Unknown.' }, 404);
}
