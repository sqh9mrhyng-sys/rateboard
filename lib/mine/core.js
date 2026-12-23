/* My Analytics (2026-12-22): Dennis's own Real history - packs, auctions, offers, rax in and out. Private to him.
   Everything lives in a database file of its own (mine.db), never in the site's main one, and is only ever served by
   functions/api/mine.js, where every call checks the owner again. Real is only read, never written: this file has no
   way to send anything but a GET. */
import { ADMINS, sessionKey, isViewToken, tokenOf } from '../auth.js';
import { rsHeaders } from '../../functions/api/swaps.js';
export const OWNER = ADMINS[0];
const DDL = [
  'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT, at INTEGER)',
  'CREATE TABLE IF NOT EXISTS probe (name TEXT PRIMARY KEY, url TEXT, st INTEGER, body TEXT, at INTEGER)',
];
let ready = null;
export async function mdb(env) { const db = env.MINE_DB; if (!db) return null; if (!ready) ready = (async () => { for (const d of DDL) await db.prepare(d).run(); })().catch(e => { ready = null; throw e; }); await ready; return db; }
export const getMeta = async (db, k) => { const r = await db.prepare('SELECT v FROM meta WHERE k=?').bind(k).first(); if (!r) return null; try { return JSON.parse(r.v); } catch (e) { return null; } };
export const setMeta = (db, k, v) => db.prepare('INSERT OR REPLACE INTO meta (k, v, at) VALUES (?, ?, ?)').bind(k, JSON.stringify(v), Date.now()).run();
/* The owner, checked on the server for every call: a live session (not a look-only "view as" one) for the site's admin
   account. No username, id or other hint from the request is ever used. */
export async function isOwnerReq(env, request) { const t = tokenOf(request); if (!t || isViewToken(t)) return false; const k = await sessionKey(env, request); return !!k && String(k).toLowerCase() === OWNER && ADMINS.includes(String(k).toLowerCase()); }
const HOST = 'https://web.realapp.com/';
export const sleep = ms => new Promise(r => setTimeout(r, ms));
// One read from Real on his own account. Only ever a GET.
export async function realGet(env, path, ms = 20000) { const tok = env.RS_AUTH_TOKEN; if (!tok || tok.length < 20) throw new Error('no sign-in'); const r = await fetch(HOST + path, { method: 'GET', headers: rsHeaders(tok), signal: AbortSignal.timeout(ms) }); const text = await r.text(); return { st: r.status, text }; }

/* One time: a sample of each history feed, kept privately so the importer can be written against what Real really sends. */
export async function probe(env, force) {
  const db = await mdb(env); if (!db) return; if (!force && await getMeta(db, 'probe_v1')) return; await setMeta(db, 'probe_v1', { at: Date.now(), running: 1 });
  const y = new Date(Date.now() - 9 * 3600000 - 86400000).toISOString().slice(0, 10), out = {};
  const get = async (name, path) => { let r; try { r = await realGet(env, path); } catch (e) { r = { st: 0, text: String(e.message || e).slice(0, 200) }; } await db.prepare('INSERT OR REPLACE INTO probe (name, url, st, body, at) VALUES (?, ?, ?, ?, ?)').bind(name, path, r.st, r.text.slice(0, 400000), Date.now()).run(); out[name] = [r.st, r.text.length]; if (r.st === 429) await sleep(60000); await sleep(2500); try { return JSON.parse(r.text); } catch (e) { return null; } };
  await get('vcinfo', 'virtualcurrencyinfo'); const f1 = await get('vcfeed1', 'virtualcurrencyfeed'); await get('holds', 'virtualcurrencybalanceholds');
  const last = f1 && f1.items && f1.items[f1.items.length - 1]; if (last) { await get('vcfeed2_id', `virtualcurrencyfeed?before=${encodeURIComponent(last.id ?? '')}&beforeCreatedAt=${encodeURIComponent(last.createdAt ?? '')}`); }
  for (const d of ['2026-06-01', '2025-06-01', '2024-06-01']) await get('vcfeed_' + d, `virtualcurrencyfeed?beforeCreatedAt=${encodeURIComponent(d + 'T00:00:00.000Z')}`);
  const p = await get('packs_soccer', 'collectingpacks/soccer/season/2026/packhistory'); await get('packs_soccer_b', 'collectingpacks/soccer/season/2026/packhistory?before=' + ((p && p.packs && p.packs.length) || 25)); await get('packs_nfl', 'collectingpacks/nfl/season/2026/packhistory');
  for (const [n, q] of [['bids', 'status=closed&view=bids'], ['listings', 'status=closed&view=listings']]) { const l = await get(n, 'cardmarketplace/user/listings?' + q), a = l && l.listings, z = a && a[a.length - 1]; if (z) await get(n + '2', `cardmarketplace/user/listings?${q}&beforeEndsAt=${encodeURIComponent(z.endsAt || '')}&beforeListingId=${z.id || ''}`); await get(n + '_o1000', `cardmarketplace/user/listings?${q}&offset=1000`); }
  for (const v of ['incoming', 'outgoing']) { const o = await get('offers_' + v, `cardmarketplace/user/offers?offset=0&status=accepted&view=${v}`); await get('offers_' + v + '_o', `cardmarketplace/user/offers?offset=${((o && o.offers) || []).length || 25}&status=accepted&view=${v}`); await get('offers_' + v + '_o5000', `cardmarketplace/user/offers?offset=5000&status=accepted&view=${v}`);
    const c = o && o.offers && o.offers[0]; const cid = c && (c.cardId || (c.card && c.card.id)); if (cid && v === 'incoming') { await get('trade', 'cardtradehistory/' + cid); await get('auction', 'cardauctionhistory/' + cid); await get('fmv', 'marketplace/fmv/' + cid); } }
  await get('otdcal', 'cardhistoricalearnings/calendar'); await get('otdinfo', 'cardhistoricalearnings/info'); await get('otdday', 'cardhistoricalearnings?day=' + y); await get('earnday', 'userpassearnings/day/' + y); await get('earnday_old', 'userpassearnings/day/2026-01-15');
  if (p && p.packs && p.packs[0]) await get('packcards', `collectingpacks/${p.packs[0].id || p.packs[0].packId}/cards`);
  await setMeta(db, 'probe_v1', { at: Date.now(), done: 1, out });
}
