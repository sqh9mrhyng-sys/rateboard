/* Site bans (Dennis, 2026-12-20: "ip ban user @monk make so no one on his ip or device can use site again").
   A banned account, and every IP address and device it is seen from, is blocked from the whole site - pages and API.
   - Accounts: BANNED_USERS below (plus any added to KV siteban_v1.users).
   - IPs: recorded the first time a banned account (or a banned device) is seen. IPv6 is blocked by its /64 (one home
     or phone network; phones rotate the rest), IPv4 by the exact address.
   - Devices: every browser gets a long-lived rb_dv cookie; a banned account's device id is recorded and blocked.
   Anything coming from a banned IP or device is blocked whatever account it uses, and a new IP seen with a banned
   device (or a new device on a banned IP) is added too. Kept in KV siteban_v1; health shows counts only. */

const BANNED_USERS = ['monk'];
const NEVER = ['dennis'];   // the owner is never blocked or recorded
const K = 'siteban_v1', COOKIE = 'rb_dv';
let memo = { at: 0, v: null };
const tokMemo = new Map();

const ipKey = ip => { ip = String(ip || '').trim(); if (!ip) return '';
  if (ip.includes(':')) { const h = ip.split(':'); const full = ip.includes('::') ? (() => { const [a, b] = ip.split('::'); const A = a ? a.split(':') : [], B = b ? b.split(':') : []; return [...A, ...Array(8 - A.length - B.length).fill('0'), ...B]; })() : h;
    return full.slice(0, 4).map(x => (x || '0').toLowerCase().replace(/^0+(?=.)/, '')).join(':') + '::/64'; }
  return ip; };
const cookieOf = req => { const m = /(?:^|;\s*)rb_dv=([A-Za-z0-9]{16,40})/.exec(req.headers.get('cookie') || ''); return m ? m[1] : null; };
const newId = () => { const b = new Uint8Array(16); crypto.getRandomValues(b); return [...b].map(x => x.toString(16).padStart(2, '0')).join(''); };

async function load(env) {
  if (memo.v && Date.now() - memo.at < 20000) return memo.v;
  let v = null; try { v = JSON.parse((await env.RATEBOARD_KV.get(K)) || 'null'); } catch (e) {}
  v = v || {}; v.users = v.users || {}; v.ips = v.ips || {}; v.devices = v.devices || {}; v.blocked = v.blocked || {};
  for (const u of BANNED_USERS) if (!v.users[u]) v.users[u] = Date.now();
  // The account itself too: no sign-in, off the Board (re-applied every 5 minutes).
  if (env.RATEBOARD_DB && !(Date.now() - (memo.dbDone || 0) < 5 * 60000)) { memo.dbDone = Date.now(); try { for (const u of Object.keys(v.users)) await env.RATEBOARD_DB.prepare('UPDATE users SET banned=1 WHERE LOWER(key)=?').bind(u).run(); } catch (e) {} }
  memo = { at: Date.now(), v, dbDone: memo.dbDone }; return v;
}
async function save(env, v) { memo = { at: Date.now(), v, dbDone: memo.dbDone }; try { await env.RATEBOARD_KV.put(K, JSON.stringify(v)); } catch (e) {} }

const PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Access removed</title>'
  + '<style>html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#0f1218;color:#e8ecf3;font:16px/1.5 system-ui,-apple-system,sans-serif;text-align:center;padding:24px}h1{font-size:24px;margin:0 0 8px}p{color:#8b93a6;margin:0;max-width:420px}</style>'
  + '</head><body><div><h1>Access to Rax Academy has been removed.</h1><p>This account, network or device was banned for breaking the Terms of Service.</p></div></body></html>';

/* Returns { block: Response } to stop the request, or { cookie } (a Set-Cookie value for a browser without one). */
export async function siteBan(request, env) {
  if (!env || !env.RATEBOARD_KV) return {};
  const url = new URL(request.url); if (['/robots.txt', '/ads.txt', '/terms', '/terms.html', '/privacy', '/privacy.html'].includes(url.pathname)) return {};
  const v = await load(env), ip = ipKey(request.headers.get('cf-connecting-ip')), dev = cookieOf(request);
  /* Its own session lookup: the usual one (sessionKey) skips banned accounts, and a banned account is exactly the one
     whose IP and device have to be recorded. */
  let who = null; const tk = String(request.headers.get('x-rb-token') || '');
  if (/^[a-f0-9]{64}$/.test(tk) && env.RATEBOARD_DB) { const c = tokMemo.get(tk);
    if (c && Date.now() - c.at < 60000) who = c.who;
    else { try { const r = await env.RATEBOARD_DB.prepare('SELECT key FROM sessions WHERE token=? AND expires > ?').bind(tk, Date.now()).first(); who = r ? String(r.key).toLowerCase() : null; } catch (e) {}
      tokMemo.set(tk, { who, at: Date.now() }); if (tokMemo.size > 5000) tokMemo.clear(); } }
  if (who && NEVER.includes(who)) return {};
  const hit = (who && v.users[who]) ? 'account' : (ip && v.ips[ip]) ? 'ip' : (dev && v.devices[dev]) ? 'device' : null;
  if (!hit) return dev ? {} : { cookie: `${COOKIE}=${newId()}; Path=/; Max-Age=63072000; Secure; HttpOnly; SameSite=Lax` };
  /* Spreading the ban: only from the banned account or a banned device (his phone on a new network, or a new account
     on his phone). A request blocked only for its IP is blocked but adds nothing - a phone network's IP can be shared
     by strangers, and they must not end up banned elsewhere. */
  let ch = false, setCookie = null; const sure = hit === 'account' || hit === 'device';
  if (sure) {
    if (ip && !v.ips[ip]) { v.ips[ip] = { at: Date.now(), via: hit }; ch = true; }
    let id = dev; if (!id) { id = newId(); setCookie = `${COOKIE}=${id}; Path=/; Max-Age=63072000; Secure; HttpOnly; SameSite=Lax`; }
    if (!v.devices[id]) { v.devices[id] = { at: Date.now(), via: hit }; ch = true; }
    if (hit === 'device' && who && !v.users[who]) { v.users[who] = Date.now(); ch = true; }   // another account on his device
  }
  const day = new Date().toISOString().slice(0, 10); v.blocked = { [day]: ((v.blocked || {})[day] || 0) + 1 }; ch = true;
  if (ch) await save(env, v);
  const api = url.pathname.startsWith('/api/'), h = { 'content-type': api ? 'application/json' : 'text/html; charset=utf-8', 'cache-control': 'no-store' };
  if (setCookie) h['set-cookie'] = setCookie;
  return { block: new Response(request.method === 'HEAD' ? null : api ? JSON.stringify({ error: 'Access to Rax Academy has been removed.' }) : PAGE, { status: 403, headers: h }) };
}
/* Counts only, for health. */
export async function siteBanStats(env) { const v = await load(env); return { accounts: Object.keys(v.users).length, ips: Object.keys(v.ips).length, devices: Object.keys(v.devices).length, blockedToday: (v.blocked || {})[new Date().toISOString().slice(0, 10)] || 0 }; }
