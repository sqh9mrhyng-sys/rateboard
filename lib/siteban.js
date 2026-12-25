/* Site bans (Dennis, 2026-12-20: "ip ban user @monk make so no one on his ip or device can use site again").
   A banned account, and every IP address and device it is seen from, is blocked from the whole site - pages and API.
   - Accounts: BANNED_USERS below (plus any added to KV siteban_v1.users).
   - IPs: recorded the first time a banned account (or a banned device) is seen. IPv6 is blocked by its /64 (one home
     or phone network; phones rotate the rest), IPv4 by the exact address.
   - Devices: every browser gets a long-lived rb_dv cookie; a banned account's device id is recorded and blocked.
   Anything coming from a banned IP or device is blocked whatever account it uses, and a new IP seen with a banned
   device is added too. Kept in KV siteban_v1; health shows counts only.
   2026-12-24 (Dennis: "add the button and their IP"): banned and undone from admin.html > Members. For that, the networks
   and device numbers each account was last seen on are kept 30 days in user_net, read only by the owner's admin page.
   The owner's own networks and devices can never be banned, and View as never counts as the member. */

import { ADMINS, isViewToken } from './auth.js';
const SEED = ['monk'];     // banned before there was a button
const NEVER = ADMINS;      // the owner is never blocked or banned
const K = 'siteban_v1', COOKIE = 'rb_dv', DAY = 86400000, KEEP = 30 * DAY;
const NET_DDL = 'CREATE TABLE IF NOT EXISTS user_net (key TEXT NOT NULL, ip TEXT NOT NULL, dv TEXT NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL, PRIMARY KEY (key, ip, dv))';
let memo = { at: 0, v: null };
const tokMemo = new Map(), seen = new Map();
let netReady = false, pruned = 0;

export const ipKey = ip => { ip = String(ip || '').trim().replace(/^::ffff:(?=\d+\.)/i, ''); if (!ip) return '';
  // The server's own calls to itself are nobody's network.
  if (/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(ip) || ip === '::1' || /^f[cde]/i.test(ip)) return '';
  if (ip.includes(':')) { const h = ip.split(':'); const full = ip.includes('::') ? (() => { const [a, b] = ip.split('::'); const A = a ? a.split(':') : [], B = b ? b.split(':') : []; return [...A, ...Array(Math.max(0, 8 - A.length - B.length)).fill('0'), ...B]; })() : h;
    return full.slice(0, 4).map(x => (x || '0').toLowerCase().replace(/^0+(?=.)/, '')).join(':') + '::/64'; }
  return ip; };
const cookieOf = req => { const m = /(?:^|;\s*)rb_dv=([A-Za-z0-9]{16,40})/.exec(req.headers.get('cookie') || ''); return m ? m[1] : null; };
const newId = () => { const b = new Uint8Array(16); crypto.getRandomValues(b); return [...b].map(x => x.toString(16).padStart(2, '0')).join(''); };
const setBanned = (env, u, on) => env.RATEBOARD_DB.prepare('UPDATE users SET banned=? WHERE LOWER(key)=?').bind(on ? 1 : 0, u).run();

async function read(env) {
  let v = null; try { v = JSON.parse((await env.RATEBOARD_KV.get(K)) || 'null'); } catch (e) {}
  v = v || {}; for (const k of ['users', 'ips', 'devices', 'blocked', 'root']) v[k] = v[k] || {};
  if (!v.seeded) { for (const u of SEED) if (!v.users[u]) v.users[u] = Date.now(); v.seeded = 1; }
  return v;
}
async function load(env) {
  if (memo.v && Date.now() - memo.at < 20000) return memo.v;
  const v = await read(env);
  // The account itself too: no sign-in, off the Board (re-applied every 5 minutes).
  if (env.RATEBOARD_DB && !(Date.now() - (memo.dbDone || 0) < 5 * 60000)) { memo.dbDone = Date.now(); try { for (const u of Object.keys(v.users)) await setBanned(env, u, 1); } catch (e) {} }
  memo = { at: Date.now(), v, dbDone: memo.dbDone, own: await ownNets(env) }; return v;
}
/* Every change starts from what is saved now, not from this process's copy: several processes run the site, and an old
   copy written back would undo an unban. */
let chain = Promise.resolve();
function change(env, fn) {
  const p = chain.then(async () => { const v = await read(env); const r = await fn(v); await env.RATEBOARD_KV.put(K, JSON.stringify(v)); memo = { ...memo, at: Date.now(), v }; return r; });
  chain = p.catch(() => {}); return p;
}
async function netTable(env) { if (netReady) return; await env.RATEBOARD_DB.prepare(NET_DDL).run(); await env.RATEBOARD_DB.prepare('CREATE INDEX IF NOT EXISTS user_net_ip ON user_net (ip)').run(); netReady = true; }
async function ownNets(env) {
  const o = { ip: new Set(), dv: new Set() }; if (!env.RATEBOARD_DB) return o;
  try { await netTable(env); for (const r of ((await env.RATEBOARD_DB.prepare(`SELECT ip, dv FROM user_net WHERE key IN (${NEVER.map(() => '?').join(',')})`).bind(...NEVER).all()).results || [])) { if (r.ip) o.ip.add(r.ip); if (r.dv) o.dv.add(r.dv); } } catch (e) {}
  return o;
}
/* Where an account was seen, written at most every six hours for the same network and device. */
async function note(env, who, ip, dv) {
  if (!who || !env.RATEBOARD_DB || (!ip && !dv)) return;
  const k = `${who}|${ip}|${dv || ''}`, now = Date.now(); if (now - (seen.get(k) || 0) < 6 * 3600000) return;
  if (seen.size > 20000) seen.clear(); seen.set(k, now);
  try { await netTable(env);
    await env.RATEBOARD_DB.prepare('INSERT INTO user_net (key, ip, dv, first, last) VALUES (?, ?, ?, ?, ?) ON CONFLICT(key, ip, dv) DO UPDATE SET last=excluded.last').bind(who, ip || '', dv || '', now, now).run();
    if (now - pruned > 6 * 3600000) { pruned = now; await env.RATEBOARD_DB.prepare('DELETE FROM user_net WHERE last < ?').bind(now - KEEP).run(); }
  } catch (e) { seen.delete(k); }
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
  if (who) await note(env, who, ip, dev);
  if (who && NEVER.includes(who)) return cookie;
  const own = memo.own || { ip: new Set(), dv: new Set() }, ownIp = own.ip.has(ip), ownDv = own.dv.has(dev);
  const why = x => (who && x.users[who]) ? 'account' : (dev && x.devices[dev] && !ownDv) ? 'device' : (ip && x.ips[ip] && !ownIp) ? 'ip' : null;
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
      if (ip && !x.ips[ip] && !ownIp) x.ips[ip] = { at: Date.now(), via: h, u: root };
      if (id && !x.devices[id] && !ownDv) x.devices[id] = { at: Date.now(), via: h, u: root };
      if (h === 'device' && who && !x.users[who]) { x.users[who] = Date.now(); x.root[who] = root; alt = who; }   // another account on his device
    }
    const day = new Date().toISOString().slice(0, 10); x.blocked = { [day]: ((x.blocked || {})[day] || 0) + 1 };
  }); if (alt) await setBanned(env, alt, 1); } catch (e) {}
  const api = url.pathname.startsWith('/api/'), h = { 'content-type': api ? 'application/json' : 'text/html; charset=utf-8', 'cache-control': 'no-store' };
  if (setCookie) h['set-cookie'] = setCookie;
  return { block: new Response(request.method === 'HEAD' ? null : api ? JSON.stringify({ error: 'Access to Rax Academy has been removed.' }) : PAGE, { status: 403, headers: h }) };
}
/* Counts only, for health. */
export async function siteBanStats(env) { const v = await load(env); return { accounts: Object.keys(v.users).length, ips: Object.keys(v.ips).length, devices: Object.keys(v.devices).length, blockedToday: (v.blocked || {})[new Date().toISOString().slice(0, 10)] || 0 }; }

/* ---- the owner's admin page (Members) ---- */
/* Networks each of these accounts was seen on in the last 30 days, newest first, how many other accounts share the
   newest, and who is IP banned. */
export async function banInfo(env, keys) {
  const db = env.RATEBOARD_DB, v = await read(env), out = {}; await netTable(env);
  keys = [...new Set((keys || []).map(k => String(k).toLowerCase()).filter(Boolean))].slice(0, 200);
  for (let i = 0; i < keys.length; i += 50) { const p = keys.slice(i, i + 50);
    for (const r of ((await db.prepare(`SELECT key, ip, MAX(last) AS last FROM user_net WHERE ip <> '' AND last > ? AND key IN (${p.map(() => '?').join(',')}) GROUP BY key, ip ORDER BY last DESC`).bind(Date.now() - KEEP, ...p).all()).results || [])) (out[r.key] = out[r.key] || { nets: [] }).nets.push({ ip: r.ip, last: r.last }); }
  const ips = [...new Set(Object.values(out).flatMap(o => o.nets.slice(0, 5).map(n => n.ip)))], who = {};
  for (let i = 0; i < ips.length; i += 50) { const p = ips.slice(i, i + 50);
    for (const r of ((await db.prepare(`SELECT DISTINCT ip, key FROM user_net WHERE last > ? AND ip IN (${p.map(() => '?').join(',')})`).bind(Date.now() - KEEP, ...p).all()).results || [])) (who[r.ip] = who[r.ip] || []).push(r.key); }
  for (const [k, o] of Object.entries(out)) { o.more = Math.max(0, o.nets.length - 5); o.nets = o.nets.slice(0, 5).map(n => { const s = (who[n.ip] || []).filter(x => x !== k); return { ...n, others: s.length, names: s.slice(0, 5), banned: !!v.ips[n.ip] }; }); }
  const banned = {}; for (const u of Object.keys(v.users)) { const root = v.root[u] || u; banned[u] = { root, ips: Object.values(v.ips).filter(x => (x.u || SEED[0]) === root).length, devices: Object.values(v.devices).filter(x => (x.u || SEED[0]) === root).length }; }
  return { info: out, banned };
}
/* Ban now: the account, and the networks (last 7 days) and devices (last 30) it was seen on. Anything new it shows up on
   is added by siteBan above. */
export async function ipBan(env, key) {
  const u = String(key || '').toLowerCase(), db = env.RATEBOARD_DB; if (!u) return { error: 'No account given.' };
  if (NEVER.includes(u)) return { error: "That's your own account - it can't be banned." };
  const row = await db.prepare('SELECT key FROM users WHERE LOWER(key)=?').bind(u).first(); if (!row) return { error: 'No account with that name.' };
  await netTable(env); const own = await ownNets(env), now = Date.now();
  const nets = ((await db.prepare('SELECT ip, dv, last FROM user_net WHERE key=? AND last > ?').bind(u, now - KEEP).all()).results || []);
  let ownSkipped = 0; const r = await change(env, x => {
    x.users[u] = x.users[u] || now; delete x.root[u]; const n = { ips: 0, devices: 0 };
    for (const t of nets) {
      if (t.ip && t.last > now - 7 * DAY) { if (own.ip.has(t.ip)) ownSkipped++; else { if (!x.ips[t.ip]) x.ips[t.ip] = { at: now, via: 'admin', u }; } }
      if (t.dv && !own.dv.has(t.dv) && !x.devices[t.dv]) x.devices[t.dv] = { at: now, via: 'admin', u };
    }
    n.ips = Object.values(x.ips).filter(e => e.u === u).length; n.devices = Object.values(x.devices).filter(e => e.u === u).length; return n;
  });
  await setBanned(env, u, 1); await db.prepare('DELETE FROM offers WHERE user=?').bind(row.key).run();
  return { ok: true, ...r, ownSkipped };
}
/* Undo: the account, any other account banned through it, and every network and device blocked for it. */
export async function ipUnban(env, key) {
  const u = String(key || '').toLowerCase(); let gone = [];
  const r = await change(env, x => { const root = x.root[u] || u, n = { ips: 0, devices: 0 };
    for (const a of Object.keys(x.users)) if (a === root || x.root[a] === root) { gone.push(a); delete x.users[a]; delete x.root[a]; }
    for (const [f, m] of [['ips', x.ips], ['devices', x.devices]]) for (const [id, e] of Object.entries(m)) if ((e.u || SEED[0]) === root) { delete m[id]; n[f]++; }
    return n; });
  for (const a of gone) await setBanned(env, a, 0);
  return gone.length ? { ok: true, accounts: gone, ...r } : { error: 'That account has no IP ban.' };
}
