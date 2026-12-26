/* The admin inbox's other sources (Dennis, 2026-12-26: "field all reports from everywhere from it, ai predictions board
   etc."). Swaps reports, Board reports and feature requests were already one list (rpAll / inboxItems in swaps.js); this
   adds Ask Rax Academy feedback, Predictions requests, the contact form and wrong-data reports in the same shape, so one
   conversation, one Resolve and one Deny work for all of them. Each stays stored where its own page keeps it. */
import { RV_DDL } from './gfxreviews.js';
export const XSRC = ['ai', 'pred', 'contact', 'data', 'gfx'];
const PRED_K = 'pred_fb_v1';
const rows = async q => { try { return (await q.all()).results || []; } catch (e) { return []; } };
const J = (s, d) => { try { return JSON.parse(s) ?? d; } catch (e) { return d; } };
const st = v => v === 'open' ? 'open' : v === 'declined' || v === 'dismissed' ? 'denied' : 'resolved';
let READY = false;
async function ready(db) {
  if (READY) return;
  for (const q of ['CREATE TABLE IF NOT EXISTS ai_feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, who TEXT, text TEXT, chat TEXT, done INTEGER DEFAULT 0)',
    'CREATE TABLE IF NOT EXISTS contact_msgs (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, who TEXT, name TEXT, reply TEXT, topic TEXT, text TEXT)',
    "ALTER TABLE contact_msgs ADD COLUMN status TEXT",
    "CREATE TABLE IF NOT EXISTS data_reports (id TEXT PRIMARY KEY, ts INTEGER NOT NULL, by_user TEXT NOT NULL, sport TEXT, player TEXT NOT NULL, field TEXT NOT NULL, value TEXT, note TEXT, status TEXT NOT NULL DEFAULT 'open')"]) { try { await db.prepare(q).run(); } catch (e) {} }
  for (const q of RV_DDL) { try { await db.prepare(q).run(); } catch (e) {} }
  READY = true;
}
const PK = { issue: 'Issue', odds: 'Odds look off', idea: 'Idea' };
/* Everything from the last 60 days plus anything still open. who: only that member's own (lowercase site name). */
export async function extraItems(env, db, { who = null, admin = false, src = null, id = null } = {}) {
  await ready(db);
  const since = Date.now() - 60 * 86400000, out = [], me = who ? String(who).toLowerCase() : null, want = s => !src || src === s;
  const push = x => { if (id != null && x.id !== String(id)) return; if (me && String(x.by || '').toLowerCase() !== me) return; out.push({ ref: `${x.src}:${x.id}`, target: null, ...x }); };
  if (want('ai')) for (const r of await rows(db.prepare('SELECT id, ts, who, text, chat, done FROM ai_feedback WHERE ts > ? OR COALESCE(done, 0) = 0 ORDER BY id DESC LIMIT 400').bind(since))) {
    const chat = J(r.chat, []); push({ src: 'ai', id: String(r.id), ts: Number(r.ts), by: r.who, kind: 'Ask Rax Academy', detail: r.text || '', status: Number(r.done) === 2 ? 'denied' : r.done ? 'resolved' : 'open', ...(admin ? { chatN: chat.length, ...(id != null ? { chat } : {}) } : {}) }); }
  if (want('pred')) { let l = []; try { l = J(await env.RATEBOARD_KV.get(PRED_K), []) || []; } catch (e) {}
    for (const x of l) { const o = x.status === 'planned' ? 'open' : st(x.status); if (o !== 'open' && !(Number(x.at) > since)) continue;
      push({ src: 'pred', id: String(x.id), ts: Number(x.at), by: x.by, kind: 'Predictions · ' + (PK[x.kind] || 'Request'), idea: x.kind === 'idea', title: x.title, detail: (x.game ? `Game: ${x.game}\n` : '') + (x.detail || ''), status: o, planned: x.status === 'planned' || undefined, replies: x.replies || [] }); } }
  if (want('contact')) for (const r of await rows(db.prepare("SELECT id, ts, who, name, reply, topic, text, status FROM contact_msgs WHERE ts > ? OR COALESCE(status, 'open') = 'open' ORDER BY id DESC LIMIT 400").bind(since)))
    push({ src: 'contact', id: String(r.id), ts: Number(r.ts), by: r.who || null, kind: 'Contact · ' + (r.topic || 'General'), detail: r.text || '', status: st(r.status || 'open'), ...(admin ? { name: r.name || null, email: r.reply || null } : {}) });
  if (want('data')) for (const r of await rows(db.prepare("SELECT id, ts, by_user, sport, player, field, value, note, status FROM data_reports WHERE ts > ? OR status = 'open' ORDER BY ts DESC LIMIT 400").bind(since)))
    push({ src: 'data', id: String(r.id), ts: Number(r.ts), by: r.by_user, kind: 'Wrong data', title: `${r.player}${r.sport ? ' (' + String(r.sport).toUpperCase() + ')' : ''} · ${r.field}${r.value ? ' should be ' + r.value : ''}`, detail: r.note || '', status: st(r.status) });
  if (want('gfx')) for (const r of await rows(db.prepare("SELECT p.*, v.id AS live FROM gfx_reports p LEFT JOIN gfx_reviews v ON v.id = p.review WHERE p.ts > ? OR p.status = 'open' ORDER BY p.id DESC LIMIT 300").bind(since)))
    push({ src: 'gfx', id: String(r.id), ts: Number(r.ts), by: r.who, target: r.target, kind: 'Graphics \u00b7 Review report', detail: r.why || '', status: st(r.status), ...(admin ? { review: { id: r.live || null, creator: r.creator, stars: r.stars, text: r.text, img: r.live ? r.img : null } } : {}) });
  return out;
}
export async function closeExtra(env, db, item, status) {
  await ready(db); const id = item.id;
  if (item.src === 'ai') await (status === 'delete' ? db.prepare('DELETE FROM ai_feedback WHERE id=?').bind(Number(id)) : db.prepare('UPDATE ai_feedback SET done=? WHERE id=?').bind(status === 'done' ? 1 : 2, Number(id))).run();
  else if (item.src === 'contact') await (status === 'delete' ? db.prepare('DELETE FROM contact_msgs WHERE id=?').bind(Number(id)) : db.prepare('UPDATE contact_msgs SET status=? WHERE id=?').bind(status === 'done' ? 'done' : 'declined', Number(id))).run();
  else if (item.src === 'data') await (status === 'delete' ? db.prepare('DELETE FROM data_reports WHERE id=?').bind(id) : db.prepare('UPDATE data_reports SET status=? WHERE id=?').bind(status === 'done' ? 'fixed' : 'dismissed', id)).run();
  else if (item.src === 'gfx') await (status === 'delete' ? db.prepare('DELETE FROM gfx_reports WHERE id=?').bind(Number(id)) : db.prepare('UPDATE gfx_reports SET status=? WHERE id=?').bind(status === 'done' ? 'done' : 'declined', Number(id))).run();
  else if (item.src === 'pred') { let l = J(await env.RATEBOARD_KV.get(PRED_K), []) || [];
    if (status === 'delete') l = l.filter(x => String(x.id) !== id); else { const x = l.find(y => String(y.id) === id); if (x) x.status = status === 'done' ? 'done' : 'declined'; }
    await env.RATEBOARD_KV.put(PRED_K, JSON.stringify(l)); }
}
// Dennis's answer to a Predictions request also shows on the Predictions page, where the member sent it.
export async function predReply(env, id, text) {
  const l = J(await env.RATEBOARD_KV.get(PRED_K), []) || [], x = l.find(y => String(y.id) === String(id)); if (!x) return;
  x.replies = (x.replies || []).concat({ at: Date.now(), text: String(text).slice(0, 1000) }); await env.RATEBOARD_KV.put(PRED_K, JSON.stringify(l));
}
// Answers given on the Predictions page before (or beside) the conversation, put into it once each.
export function withPredReplies(item, msgs) {
  if (item.src !== 'pred' || !(item.replies || []).length) return msgs;
  const has = new Set(msgs.filter(m => m.who === 'dennis').map(m => String(m.text).slice(0, 1000).trim()));
  return msgs.concat(item.replies.filter(r => !has.has(String(r.text).trim())).map(r => ({ id: 'p' + r.at, who: 'dennis', text: r.text, ts: r.at }))).sort((a, b) => a.ts - b.ts);
}
/* Members for the admin page: search by site or Real username, or (no search) everyone with something switched off. */
export async function adminMembers(env, db, q) {
  const all = (sql, b = []) => rows(db.prepare(sql).bind(...b)), low = s => String(s || '').toLowerCase();
  q = low(q).trim().replace(/^@/, '');
  const [blk, restr, ms, ev, nrt] = await Promise.all([all('SELECT key FROM swap_block'), all('SELECT key, why FROM restricted'), all('SELECT key, resetAt, banned FROM mod_state'), all('SELECT key, kind, at FROM mod_events'), all('SELECT key FROM swap_rate_block')]);
  const nrp = J(await env.RATEBOARD_KV.get('report_block_v1').catch(() => null), {}) || {};
  const S = l => new Set(l.map(r => low(r.key))), blkS = S(blk), resS = S(restr), nrtS = S(nrt), nrpS = new Set(Object.keys(nrp).map(low));
  const modO = new Map(ms.map(r => [low(r.key), r])), str = new Map();
  for (const e of ev) { const k = low(e.key), s = modO.get(k); if (s && Number(e.at) < Number(s.resetAt || 0)) continue; const x = str.get(k) || { strikes: 0, warns: 0 }; e.kind === 'strike' ? x.strikes++ : x.warns++; str.set(k, x); }
  let us;
  if (q.length >= 2) { const like = '%' + q.replace(/[%_\\]/g, '\\$&') + '%';
    us = await all("SELECT u.key, u.name, u.created, u.banned, u.rsName, (u.hash IS NOT NULL AND u.hash <> '') AS pw FROM users u WHERE LOWER(u.key) LIKE ?1 ESCAPE '\\' OR LOWER(u.name) LIKE ?1 ESCAPE '\\' OR LOWER(COALESCE(u.rsName, '')) LIKE ?1 ESCAPE '\\' OR u.key IN (SELECT key FROM swap_users WHERE LOWER(COALESCE(rsUser, '')) LIKE ?1 ESCAPE '\\') ORDER BY (LOWER(u.key) = ?2) DESC, LENGTH(u.key) LIMIT 30", [like, q]); }
  else { const ks = [...new Set([...blkS, ...resS, ...nrtS, ...nrpS, ...[...str].filter(([, x]) => x.strikes).map(([k]) => k)])].slice(0, 400); us = await all("SELECT key, name, created, banned, rsName, (hash IS NOT NULL AND hash <> '') AS pw FROM users WHERE banned = 1 ORDER BY created DESC LIMIT 200");
    for (let i = 0; i < ks.length; i += 80) { const c = ks.slice(i, i + 80); us.push(...await all(`SELECT key, name, created, banned, rsName, (hash IS NOT NULL AND hash <> '') AS pw FROM users WHERE LOWER(key) IN (${c.map(() => '?').join(',')})`, c)); } }
  const seen = new Set(); us = us.filter(u => !seen.has(low(u.key)) && seen.add(low(u.key)));
  const ks = us.map(u => u.key), rs = new Map(), last = new Map(), offers = new Map();
  for (let i = 0; i < ks.length; i += 80) { const c = ks.slice(i, i + 80), qs = c.map(() => '?').join(',');
    for (const r of await all(`SELECT key, rsUser, active FROM swap_users WHERE key IN (${qs})`, c)) rs.set(r.key, r);
    for (const r of await all(`SELECT key, last FROM user_seen WHERE key IN (${qs})`, c)) last.set(r.key, Number(r.last));
    for (const r of await all(`SELECT user, COUNT(*) AS n FROM offers WHERE user IN (${qs}) GROUP BY user`, c)) offers.set(r.user, Number(r.n)); }
  return us.map(u => { const k = low(u.key), m = modO.get(k), s = str.get(k) || { strikes: 0, warns: 0 }, r = rs.get(u.key) || {};
    return { key: u.key, name: u.name || u.key, real: r.rsUser || u.rsName || null, created: Number(u.created) || null, seen: last.get(u.key) || null, banned: !!u.banned, pw: !!u.pw, swapper: !!r.active, offers: offers.get(u.key) || 0,
      noSwaps: blkS.has(k), restricted: resS.has(k), noReport: nrpS.has(k), noRate: nrtS.has(k), strikes: s.strikes, warns: s.warns, struckOut: !!(m && m.banned) }; });
}
