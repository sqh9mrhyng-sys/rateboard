/* POST /api/here: a page saying it's open (see lib/visits.js and the start of viewas.js). Answers nothing. */
import { sessionKey, allow, ADMINS, isViewToken } from '../../lib/auth.js';
import { here, pageKey } from '../../lib/visits.js';
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|lighthouse|curl|wget|python|node-fetch|go-http|phantom|puppeteer|playwright/i;
const done = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
export async function onRequest({ request, env }) {
  if (request.method !== 'POST' || !env.VISITS_DB || BOT.test(request.headers.get('user-agent') || 'bot')) return done();
  const url = new URL(request.url), o = request.headers.get('origin'); try { if (o && ![url.host, request.headers.get('host')].includes(new URL(o).host)) return done(); } catch (e) { return done(); }
  if (!(await allow(url.origin, 'here:' + (request.headers.get('cf-connecting-ip') || ''), 240, 300))) return done();
  let b = {}; try { b = JSON.parse((await request.text()).slice(0, 600)) || {}; } catch (e) { return done(); }
  const page = pageKey(b.p); if (!page) return done();
  const t = request.headers.get('x-rb-token') || String(b.k || '').slice(0, 200); if (isViewToken(t)) return done();   // Dennis looking at a member's account
  const m = t ? await sessionKey(env, new Request(request.url, { headers: { 'x-rb-token': t } })) : null; if (m && ADMINS.includes(String(m).toLowerCase())) return done();   // nor Dennis himself
  const dev = (/(?:^|;\s*)rb_dv=([A-Za-z0-9]{16,40})/.exec(request.headers.get('cookie') || '') || [])[1] || null;
  try { here(env.VISITS_DB, { m, dev, page, open: b.o === 1, secs: b.s, mid: b.m === 1, low: b.l === 1, tz: b.z }); } catch (e) {}
  return done();
}
