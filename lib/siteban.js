/* Site bans (Dennis, 2026-12-20: "ip ban user @monk make so no one on his ip or device can use site again").
   A banned account, and every IP address and device it is seen from, is blocked from the whole site - pages and API.
   - Accounts: BANNED_USERS below (plus any added to KV siteban_v1.users).
   - IPs: recorded the first time a banned account (or a banned device) is seen. IPv6 is blocked by its /64 (one home
     or phone network; phones rotate the rest), IPv4 by the exact address.
   - Devices: every browser gets a long-lived rb_dv cookie; a banned account's device id is recorded and blocked.
   Anything coming from a banned IP or device is blocked whatever account it uses, and a new IP seen with a banned
   device is added too. Kept in KV siteban_v1; health shows counts only.
   2026-12-24: View as never counts as the member, and an old copy can't undo a change. An IP ban button that kept every
   member's networks for 30 days was live for a few minutes that day and removed at Dennis's word; its table is dropped. */
import { ADMINS, isViewToken } from './auth.js';
/* Banned here by the name shown on the site (a linked Real username if there is one, else the account name), exactly. Each name is added once, so one taken off the saved list stays off.
   zan: Dennis, 2026-12-24. */
const SEED = ['monk', 'zan'];
const NEVER = ADMINS;      // the owner is never blocked or banned
const K = 'siteban_v1', COOKIE = 'rb_dv';
let memo = { at: 0, v: null };
const tokMemo = new Map();
let dropped = false;

export const ipKey = ip => { ip = String(ip || '').trim().replace(/^::ffff:(?=\d+\.)/i, ''); if (!ip) return '';
  // The server's own calls to itself are nobody's network.
  if (/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(ip) || ip === '::1' || /^f[cde]/i.test(ip)) return '';
  if (ip.includes(':')) { const h = ip.split(':'); const full = ip.includes('::') ? (() => { const [a, b] = ip.split('::'); const A = a ? a.split(':') : [], B = b ? b.split(':') : []; return [...A, ...Array(Math.max(0, 8 - A.length - B.length)).fill('0'), ...B]; })() : h;
    return full.slice(0, 4).map(x => (x || '0').toLowerCase().replace(/^0+(?=.)/, '')).join(':') + '::/64'; }
  return ip; };
const cookieOf = req => { const m = /(?:^|;\s*)rb_dv=([A-Za-z0-9]{16,40})/.exec(req.headers.get('cookie') || ''); return m ? m[1] : null; };
const newId = () => { const b = new Uint8Array(16); crypto.getRandomValues(b); return [...b].map(x => x.toString(16).padStart(2, '0')).join(''); };
const setBanned = (env, u, on) => env.RATEBOARD_DB.prepare('UPDATE users SET banned=? WHERE LOWER(key)=?').bind(on ? 1 : 0, u).run();

/* The account(s) shown as this name. An account called that but shown under another name is someone else. Nobody yet:
   the name itself, so it can't be signed up. */
async function keysOf(env, u) {
  const r = (await env.RATEBOARD_DB.prepare("SELECT LOWER(key) AS k, LOWER(COALESCE(NULLIF(rsName, ''), key)) AS shown FROM users WHERE LOWER(key) = ? OR LOWER(rsName) = ?").bind(u, u).all()).results || [];
  return r.length ? r.filter(x => x.shown === u).map(x => x.k) : [u];
}
let fresh = false;
async function read(env) {
  let v = null; try { v = JSON.parse((await env.RATEBOARD_KV.get(K)) || 'null'); } catch (e) {}
  v = v || {}; for (const k of ['users', 'ips', 'devices', 'blocked', 'root']) v[k] = v[k] || {};
  if (!Array.isArray(v.seeded)) v.seeded = v.seeded ? ['monk'] : [];   // 1 = saved when monk was the only name
  for (const u of SEED) if (!v.seeded.includes(u)) { for (const k of await keysOf(env, u)) if (!v.users[k]) v.users[k] = Date.now(); v.seeded.push(u); fresh = true; }
  return v;
}
async function load(env) {
  if (memo.v && Date.now() - memo.at < 20000) return memo.v;
  let v; try { v = await read(env); } catch (e) { if (memo.v) return memo.v; throw e; }
  if (fresh) { fresh = false; await change(env, () => {}); v = memo.v; fresh = false; }
  if (env.RATEBOARD_DB && !dropped) { dropped = true; try { await env.RATEBOARD_DB.prepare('DROP TABLE IF EXISTS user_net').run(); } catch (e) { dropped = false; } }
  // The account itself too: no sign-in, off the Board (re-applied every 5 minutes).
  if (env.RATEBOARD_DB && !(Date.now() - (memo.dbDone || 0) < 5 * 60000)) { memo.dbDone = Date.now(); try { for (const u of Object.keys(v.users)) await setBanned(env, u, 1); } catch (e) {} }
  memo = { at: Date.now(), v, dbDone: memo.dbDone }; return v;
}
/* Every change starts from what is saved now, not from this process's copy: several processes run the site, and an old
   copy written back would undo an unban. */
let chain = Promise.resolve();
function change(env, fn) {
  const p = chain.then(async () => { const v = await read(env); const r = await fn(v); await env.RATEBOARD_KV.put(K, JSON.stringify(v)); memo = { ...memo, at: Date.now(), v }; return r; });
  chain = p.catch(() => {}); return p;
}
const PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Access removed</title>'
  + '<style>html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#0f1218;color:#e8ecf3;font:16px/1.5 system-ui,-apple-system,sans-serif;text-align:center;padding:24px}h1{font-size:24px;margin:0 0 8px}p{color:#8b93a6;margin:0;max-width:420px}</style>'
  + '</head><body><div><h1>Access to Rax Academy has been removed.</h1><p>This account, network or device was banned for breaking the Terms of Service.</p></div></body></html>';

/* Returns { block: Response } to stop the request, or { cookie } (a Set-Cookie value for a browser without one). */
export async function siteBan(request, env) {
  if (!env || !env.RATEBOARD_KV) return {};
  const url = new URL(request.url); if (['/robots.txt', '/ads.txt', '/terms', '/terms.html', '/privacy', '/privacy.html'].includes(url.pathname)) return {};
  const v = await load(env), ip = ipKey(request.headers.get('cf-connecting-ip')), dev = cookieOf(request);
  /* Its own session lookup: the usual one (sessionKey) skips banned accounts, and a banned account is exactly the one
     whose IP and device have to be recorded. A View as session is the owner looking, never the member. */
  let who = null; const tk = String(request.headers.get('x-rb-token') || '');
  if (/^[a-f0-9]{64}$/.test(tk) && !isViewToken(tk) && env.RATEBOARD_DB) { const c = tokMemo.get(tk);
    if (c && Date.now() - c.at < 60000) who = c.who;
    else { try { const r = await env.RATEBOARD_DB.prepare('SELECT key FROM sessions WHERE token=? AND expires > ?').bind(tk, Date.now()).first(); who = r ? String(r.key).toLowerCase() : null; } catch (e) {}
      if (tokMemo.size > 5000) tokMemo.clear(); tokMemo.set(tk, { who, at: Date.now() }); } }
  const cookie = dev ? {} : { cookie: `${COOKIE}=${newId()}; Path=/; Max-Age=63072000; Secure; HttpOnly; SameSite=Lax` };
  if (who && NEVER.includes(who)) return cookie;
  const why = x => (who && x.users[who]) ? 'account' : (dev && x.devices[dev]) ? 'device' : (ip && x.ips[ip]) ? 'ip' : null;
  const hit = why(v); if (!hit) return cookie;
  /* Spreading the ban: only from the banned account or a banned device (his phone on a new network, or a new account
     on his phone). A request blocked only for its IP is blocked but adds nothing - a phone network's IP can be shared
     by strangers, and they must not end up banned elsewhere. */
  let setCookie = null, id = dev; if (hit !== 'ip' && !id) { id = newId(); setCookie = `${COOKIE}=${id}; Path=/; Max-Age=63072000; Secure; HttpOnly; SameSite=Lax`; }
  let alt = null;
  try { await change(env, x => {
    const h = why(x); if (!h) return;   // undone since this process last looked
    if (h !== 'ip') {
      const root = h === 'account' ? (x.root[who] || who) : (x.devices[dev].u || SEED[0]);
      if (ip && !x.ips[ip]) x.ips[ip] = { at: Date.now(), via: h, u: root };
      if (id && !x.devices[id]) x.devices[id] = { at: Date.now(), via: h, u: root };
      if (h === 'device' && who && !x.users[who]) { x.users[who] = Date.now(); x.root[who] = root; alt = who; }   // another account on his device
    }
    const day = new Date().toISOString().slice(0, 10); x.blocked = { [day]: ((x.blocked || {})[day] || 0) + 1 };
  }); if (alt) await setBanned(env, alt, 1); } catch (e) {}
  const api = url.pathname.startsWith('/api/'), h = { 'content-type': api ? 'application/json' : 'text/html; charset=utf-8', 'cache-control': 'no-store' };
  if (setCookie) h['set-cookie'] = setCookie;
  return { block: new Response(request.method === 'HEAD' ? null : api ? JSON.stringify({ error: 'Access to Rax Academy has been removed.' }) : PAGE, { status: 403, headers: h }) };
}
/* Counts only, for health. `found` = how many of the banned names are real accounts here. */
export async function siteBanStats(env) { const v = await load(env), us = Object.keys(v.users); let found = null;
  try { found = Number((await env.RATEBOARD_DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE banned = 1 AND LOWER(key) IN (${us.map(() => '?').join(',')})`).bind(...us).first()).n); } catch (e) {}
  return { accounts: us.length, found, ips: Object.keys(v.ips).length, devices: Object.keys(v.devices).length, blockedToday: (v.blocked || {})[new Date().toISOString().slice(0, 10)] || 0 }; }
