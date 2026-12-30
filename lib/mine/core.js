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
/* Collecting is off (Dennis, 2026-12-29: "No more data for my analytics page"). Nothing here asks Real for anything while
   this is false, whatever button is pressed; the page keeps showing what was already saved. Only turn it on if he asks. */
export let IMPORT_ON = false; export const setImport = v => { IMPORT_ON = !!v; };   // setImport: tests only
const HOST = 'https://web.realapp.com/';
export const sleep = ms => new Promise(r => setTimeout(r, ms));
// One read from Real on his own account. Only ever a GET.
export async function realGet(env, path, ms = 20000) { if (!IMPORT_ON) throw new Error('collecting is off'); const tok = env.RS_AUTH_TOKEN; if (!tok || tok.length < 20) throw new Error('no sign-in'); const r = await fetch(HOST + path, { method: 'GET', headers: rsHeaders(tok), signal: AbortSignal.timeout(ms) }); const text = await r.text(); return { st: r.status, text }; }

/* One time: a sample of a few more feeds, kept privately, so the importer matches what Real really sends. */
export async function probe(env) {
  if (!IMPORT_ON) return;
  const db = await mdb(env); if (!db || await getMeta(db, 'probe_v2')) return; const me = await getMeta(db, 'me'); if (!me) return; await setMeta(db, 'probe_v2', { at: Date.now(), running: 1 }); const out = {};
  const get = async (name, path) => { let r; try { r = await realGet(env, path); } catch (e) { r = { st: 0, text: String(e.message || e).slice(0, 200) }; } await db.prepare('INSERT OR REPLACE INTO probe (name, url, st, body, at) VALUES (?, ?, ?, ?, ?)').bind(name, path, r.st, r.text.slice(0, 200000), Date.now()).run(); out[name] = [r.st, r.text.length]; await sleep(2500); try { return JSON.parse(r.text); } catch (e) { return null; } };
  const P = [19590942, 17307056]; for (const id of P) { await get('pass_' + id, 'userpasses/' + id); await get('boost_' + id, `userpassboostercards/${id}/entity/player?displayType=userpass&sport=${id === P[0] ? 'nfl' : 'ncaaf'}&userId=${me}&version=stat`); }
  await get('earn_walker', 'userpassearnings/nfl/season/2026/entity/player/23214'); await get('card_old', 'collectingcards/220524265'); await get('trade_old', 'cardtradehistory/220524265'); await get('coll', `collection/nfl/season/2026/entity/player/user/${me}`); await get('collcards', `collection/nfl/season/2026/entity/play/user/${me}/cards`); await get('collstats', `collection/nfl/season/2026/user/${me}/stats`); await get('overall', `collecting/${me}/info`); await get('gcards', 'collection/nfl/season/2026/entity/play/globalcards?view=owned&offset=0&filterEntityType=player&filterEntityId=23214'); await get('wrapped', 'wrapped'); await get('shop_soccer', 'collectingpacks/soccer/season/2026/shopinfo'); await get('shop_nfl', 'collectingpacks/nfl/season/2026/shopinfo?entityType=player&entityId=23214');
  await setMeta(db, 'probe_v2', { at: Date.now(), done: 1, out });
}
