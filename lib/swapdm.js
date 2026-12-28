/* Swap DMs (Dennis, 2026-12-28: "Time to bring DMs back for swaps in format it was ... they get a choice of what they want
   for future swaps, do not make mistakes we made first time around, having pacing correct").

   Sent from @raxacademy.app only (RS_DM_TOKEN), which does nothing else. This file is the only thing on the site that
   messages members on Real; every older bot DM (scan done, moderation, giveaways, feedback ...) stays switched off in
   swaps.js. What went wrong in November and what stops it here:
     - bunched sends (slowmode)            one line, one message every 3 s for the whole site; slows itself down on a 429
     - confirms / notices ahead of swaps   swap heads-ups and swap-time DMs always go first
     - the same DM over and over           each message has one row (dm_out.k); a row is claimed before it's sent, and a send
                                           with no clear answer is looked up in the chat, never just sent again
     - DMs that came too late              every row has a time it's no use after; past it a notification goes instead
     - the bot logged out / limited        DMs pause, Dennis is told once, members get notifications meanwhile, swaps go on
     - people Real won't let us message    a "Confirmed" DM has to land before anyone is matched on DMs alone
     - 5 new chats a day                   the bot never opens a chat; members message it #packswap first
     - switching accounts lost the chats   chats have their own table (dm_chats), tied to no token */
import { pushTo, PUSH_DDL } from './webpush.js';

export const DM_BOT = 'raxacademy.app';
const BOT_ID = 'jvbj4p6v', API = 'https://web.realapp.com/', OWNER = 'dennis';
const MIN = 60000, HOUR = 60 * MIN, sleep = ms => new Promise(r => setTimeout(r, ms)), low = s => String(s || '').toLowerCase();
const T = { gap: 3000, chatGap: 15000, timeout: 12000, probe: 2 * MIN, stuck: 40000, idle: 2000 };   // tests shorten these
export const dmTimes = o => Object.assign(T, o);
const PRIO = { warn: 0, contact: 0, late: 0, k160: 1, hello: 2, confirm: 2, test: 2, asked: 2, noconf: 3 };
let X = {};   // what swaps.js lends: rsHeaders, loadMember, sideLines, siteDm, recvSummary, hourLink, nicheLine, pushText, stat, botFail
export const dmDeps = d => { X = d; };
const stat = (db, k, n) => X.stat ? X.stat(db, k, n) : null, fail = (db, k, m) => X.botFail ? X.botFail(db, k, m) : null;

const DDL = [
  'CREATE TABLE IF NOT EXISTS dm_chats (hashId TEXT PRIMARY KEY, userName TEXT, channelId INTEGER, src TEXT, at INTEGER, okAt INTEGER, badN INTEGER DEFAULT 0, badAt INTEGER, why TEXT)',
  'CREATE TABLE IF NOT EXISTS swap_alert (key TEXT PRIMARY KEY, hashId TEXT, mode TEXT, at INTEGER)',
  `CREATE TABLE IF NOT EXISTS dm_out (id INTEGER PRIMARY KEY AUTOINCREMENT, k TEXT UNIQUE, who TEXT, channelId INTEGER, hashId TEXT, kind TEXT, due INTEGER, text TEXT, push TEXT, prio INTEGER,
     notBefore INTEGER, expireAt INTEGER, status TEXT, tries INTEGER DEFAULT 0, at INTEGER, sentAt INTEGER, err TEXT, solo INTEGER)`,   // solo = the DM is their only alert, so a notification must stand in if it can't go
  'CREATE INDEX IF NOT EXISTS dm_out_st ON dm_out (status, prio, due)', 'CREATE INDEX IF NOT EXISTS dm_out_ch ON dm_out (channelId, sentAt)',
  'CREATE TABLE IF NOT EXISTS dm_lock (k TEXT PRIMARY KEY, owner TEXT, until INTEGER, lastAt INTEGER, gap INTEGER, gapUntil INTEGER)',
  'CREATE TABLE IF NOT EXISTS dm_invite (key TEXT PRIMARY KEY, at INTEGER, n INTEGER)'];
let READY = false;   // once a process (requests wrap the database, so it can't be told by object)
export const dmReset = () => { READY = false; ST = { at: 0, stage: 'off', down: null, hold: false }; RECENT.length = 0; HELD = 0; };   // tests
export async function dmReady(db) {
  if (READY) return; await db.prepare(PUSH_DDL).run(); for (const d of DDL) await db.prepare(d).run();
  /* The first bot's chats, set aside on Nov 27 (801; its newest 20 on Real were checked against them on Dec 28 and all
     matched). Copied once - the saved table is left as it is. */
  try { const n = await db.prepare('SELECT COUNT(*) AS n FROM dm_chats').first(); if (!Number(n && n.n))
    await db.prepare("INSERT OR IGNORE INTO dm_chats (hashId, userName, channelId, src, at) SELECT hashId, userName, channelId, 'saved', openedAt FROM swap_dm_oldbot WHERE channelId IS NOT NULL").run(); } catch (e) { if (!/no such table/.test(String(e && e.message))) return; }   // busy: tried again next time, never skipped
  READY = true;
}

/* On, off, or testing on Dennis alone; and whether Real is letting the bot send. Kept 5 s per process. */
let ST = { at: 0, stage: 'off', down: null, hold: false };
export async function dmState(env, fresh) {
  if (!fresh && Date.now() - ST.at < 5000) return ST;
  await dmReady(env.RATEBOARD_DB); const kv = env.RATEBOARD_KV, js = async k => { try { return JSON.parse((await kv.get(k)) || 'null'); } catch (e) { return null; } };
  const s = await js('swapdm_stage'), stage = !env.RS_DM_TOKEN ? 'off' : (s && s.stage) || 'test';
  return ST = { at: Date.now(), stage, down: await js('swapdm_down'), hold: !!(await kv.get('swaps_hold')) };
}
export const stageFor = (s, who) => s.stage === 'on' || s.stage === 'test' && low(who) === OWNER;   // the choice is shown to them
const sending = (s, who) => stageFor(s, who) && !s.down && !s.hold;
const GOOD = () => `channelId IS NOT NULL AND okAt IS NOT NULL AND (COALESCE(badN, 0) < 3 OR COALESCE(badAt, 0) < ${(Math.floor(Date.now() / HOUR) - 24) * HOUR})`;   // to the hour: the same words each time, so the database keeps the query ready
/* Who the site can reach about a swap: notifications on, or DMs picked with a chat that works. Call dmState first. */
export function reach(a = '') {
  const dm = ST.down || ST.hold || ST.stage === 'off' ? '' : ` UNION SELECT s.key FROM swap_alert s JOIN dm_chats c ON c.hashId = s.hashId WHERE s.mode IN ('dm','both')${ST.stage === 'on' ? '' : ` AND s.key='${OWNER}'`} AND ${GOOD().replace(/\b(channelId|okAt|badN|badAt)\b/g, 'c.$1')}`;
  return `LOWER(${a}key) IN (SELECT key FROM push_subs${dm})`;
}
// How one member gets swap alerts now: push, DM, or both. DMs that can't work right now fall back to notifications.
export async function alertOf(env, db, who) {
  const s = await dmState(env), r = await db.prepare('SELECT s.mode, s.hashId, c.channelId, c.okAt, c.badN, c.badAt FROM swap_alert s LEFT JOIN dm_chats c ON c.hashId = s.hashId WHERE s.key=?').bind(low(who)).first();
  const mode = (r && r.mode) || null, ok = !!(r && r.channelId && r.okAt && !(Number(r.badN) >= 3 && Number(r.badAt) > Date.now() - 24 * HOUR));
  const dm = (mode === 'dm' || mode === 'both') && ok && sending(s, who); return { mode, dm, push: !dm || mode === 'both', channelId: r && r.channelId, hashId: r && r.hashId };
}
async function queue(db, a, who, kind, due, o) {
  const now = Date.now(), r = await db.prepare(`INSERT OR IGNORE INTO dm_out (k, who, channelId, hashId, kind, due, text, push, prio, notBefore, expireAt, status, at, solo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?)`)
    .bind(`${low(who)}|${kind}|${o.id || due}`, String(who), Number(a.channelId), String(a.hashId || ''), kind, Number(due) || null, o.text || null, o.push ? JSON.stringify(o.push) : null, PRIO[kind] ?? 3, o.notBefore || now, o.expireAt || now + 20 * MIN, now, a.mode === 'dm' && !['hello', 'test', 'asked'].includes(kind) ? 1 : 0).run();
  return !!(r.meta && r.meta.changes);
}
/* One alert to one member, the way they picked. Swap heads-ups and swap-time messages go through planDms instead.
   Returns how many devices the notification reached (a queued DM counts as one). */
export async function tell(env, db, who, kind, due, push, text, o = {}) {
  let a = null; try { a = await alertOf(env, db, who); } catch (e) {}
  let n = 0; if (!a || a.push) n = await pushTo(env, db, who, push).catch(() => 0);
  if (a && a.dm) { try { await queue(db, a, who, kind, due, { ...o, text, push: a.mode === 'dm' ? push : null }); n = Math.max(n, 1); } catch (e) { if (!a.push) n = await pushTo(env, db, who, push).catch(() => 0); } }
  return n;
}

/* The :30 and :00 notification to someone who isn't on DMs right then (runDms). One alert either way: skipped when their DM
   already went, and noted here so a DM isn't sent on top - when DMs come back mid-hour, or they pick DMs just after. */
export async function pushOnce(env, db, who, kind, due, send) {
  const k = `${low(who)}|${kind}|${due}`; let r = null, a = null; try { a = await alertOf(env, db, who); r = await db.prepare('SELECT status FROM dm_out WHERE k=?').bind(k).first(); } catch (e) {}
  if (a && a.mode !== 'both' && r && ['sent', 'sending', 'pushed'].includes(r.status)) return 1; const n = await send();
  if (n > 0 && a && a.mode !== 'both' && ST.stage !== 'off') { try { const now = Date.now(); await db.prepare(`INSERT INTO dm_out (k, who, kind, due, status, at, sentAt) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(k) DO UPDATE SET status=excluded.status WHERE dm_out.status IN ('queued','late','failed')`).bind(k, String(who), kind, Number(due), a.mode === 'dm' ? 'pushed' : 'push', now, null).run(); } catch (e) {} }
  return n;
}
/* When an hour's swap-time DMs start: early enough that the last person has theirs by swap time, and no earlier (Dennis,
   2026-12-28: "if there's 12 people ... it should go at 58 ... 200 tho it should start early"). 12 people :58, 68 :55,
   200 :48; never before :45. The 80 s covers the once-a-minute start and a slow answer or two; a line that's running slow
   after a 429 starts sooner. */
export const swapLead = (n, gap = T.gap) => Math.min(15 * MIN, Math.max(2 * MIN, n * Math.max(gap, T.gap) * 1.1 + 80000));
/* Each minute: a heads-up row from :30 and a swap-time row from swapLead before the swap for everyone on DMs with a swap at that hour. The words are written when it's sent, from the swaps as they are then. */
export async function planDms(env, db, rows, sideDue, now = Date.now()) {
  // Linked a different Real account since they picked: their DMs follow it (that account's own chat, or none yet).
  try { for (const u of (((await db.prepare("SELECT a.key AS k, u.hashId AS h FROM swap_users u JOIN swap_alert a ON a.key = LOWER(u.key) WHERE u.hashId IS NOT NULL AND COALESCE(a.hashId, '') <> u.hashId").all()).results) || [])) await db.prepare('UPDATE swap_alert SET hashId=? WHERE key=?').bind(u.h, u.k).run(); } catch (e) {}
  const s = await dmState(env, true); if (s.stage === 'off' || s.down || s.hold) return 0;
  const on = new Map((((await db.prepare(`SELECT s.key, s.mode, s.hashId, c.channelId FROM swap_alert s JOIN dm_chats c ON c.hashId = s.hashId WHERE s.mode IN ('dm','both') AND ${GOOD().replace(/\b(channelId|okAt|badN|badAt)\b/g, 'c.$1')}`).all()).results) || []).map(r => [r.key, r]));
  const hrs = new Map(), own = new Set(); for (const m of rows) { if (!['pending', 'warned'].includes(m.status)) continue; const due = sideDue(m); if (due < now - 10 * MIN || due > now + 31 * MIN) continue;
    for (const k of [m.a, m.b]) if (on.has(low(k)) && sending(s, k)) { (hrs.get(due) || hrs.set(due, new Set()).get(due)).add(k); if (!m.late || Number(m.createdAt) < due - 30 * MIN) own.add(k + '|' + due);   /* a late one made before :30 waits for this heads-up */ } }
  let n = 0; const l = await db.prepare("SELECT gap, gapUntil FROM dm_lock WHERE k='pump'").first().catch(() => null) || {}, gap = Number(l.gapUntil) > now ? Number(l.gap) || T.gap : T.gap;
  for (const [due, who] of hrs) { const lead = swapLead(who.size, gap), stop = Math.max(5 * MIN, lead), left = due - now;   // no heads-up starts in the last 5 minutes: the swap-time DM says it all
    for (const k of who) { const a = on.get(low(k));
      if (left <= 30 * MIN && left > stop) n += own.has(k + '|' + due) &&   /* only late swaps made after :30: they were told when each was made */ await queue(db, a, k, 'warn', due, { expireAt: due - Math.max(4 * MIN, lead - MIN) }) ? 1 : 0;
      else if (left <= lead) n += await queue(db, a, k, 'contact', due, { expireAt: due + 8 * MIN }) ? 1 : 0; } }
  return n;
}
/* The words, as they were in November (Dennis's wording, 2026-11-05 and -16). null = nothing left to say (called off, done). */
export async function hourText(env, db, who, due, kind) {
  const ms = ((await db.prepare("SELECT * FROM swap_matches WHERE dueAt=? AND (a=? OR b=?) AND status IN ('pending','warned')").bind(due, who, who).all()).results) || [];
  const cache = new Map(), member = async k => cache.has(k) ? cache.get(k) : (cache.set(k, await X.loadMember(db, k)), cache.get(k));
  const items = []; for (const m of ms) { const l = await X.sideLines(member, m, m.a === who ? 'A' : 'B'); if (l) items.push(l); } if (!items.length) return null;
  const c = await db.prepare(`SELECT SUM(CASE WHEN seller=?1 AND kind IS NULL THEN 1 ELSE 0 END) AS s, SUM(CASE WHEN buyer=?1 AND kind IS NULL THEN 1 ELSE 0 END) AS b,
    SUM(CASE WHEN seller=?1 AND kind='niche' THEN 1 ELSE 0 END) AS ns, SUM(CASE WHEN buyer=?1 AND kind='niche' THEN 1 ELSE 0 END) AS nb FROM swap_160 WHERE dueAt=?2 AND status <> 'cancelled' AND (seller=?1 OR buyer=?1)`).bind(who, due).first().catch(() => null) || {};
  const N = k => Number(c[k]) || 0, pl = n => `${n} player${n === 1 ? '' : 's'}`, me = await member(who), sum = X.recvSummary(me, items);
  if (kind === 'warn') { const left = Math.round((due - Date.now()) / MIN), x = [N('ns') ? X.nicheLine(N('ns'), true) : '', N('nb') ? X.nicheLine(N('nb'), false) : '', N('s') ? `You're also selling ${pl(N('s'))} through 160s` : '', N('b') ? `You're also receiving ${pl(N('b'))} through 160s` : ''].filter(Boolean).join('\n');
    return X.siteDm(`Heads up - you swap in ${left >= 26 ? 30 : Math.max(1, left)} min. Buy your packs now.`, items.length, await X.hourLink(env, who, due), sum, x || undefined, N('b')); }
  const w = await db.prepare("SELECT status FROM dm_out WHERE k=?").bind(`${low(who)}|warn|${due}`).first(), warned = !w || ['sent', 'unsure', 'pushed'].includes(w.status);
  return X.siteDm('', items.length, await X.hourLink(env, who, due, 'offer'), sum, warned ? '' : `You weren't warned earlier: buy the ${items.length} pack${items.length === 1 ? '' : 's'} on the site first.`, N('b'));
}
const hourPush = (kind, text, due) => { const link = (String(text).match(/https:\/\/raxacademy\.app\/\S+/) || [])[0];
  return { title: kind === 'warn' ? 'Swaps in 30 minutes - buy your packs' : 'Swap time - send your offers now', body: X.pushText(text), url: link ? link.replace('https://raxacademy.app', '') : '/swaps', tag: `swap-${kind}-${Math.round(due / MIN)}`, urgent: true }; };

// The swap page's "request DM" buttons: the full list for that hour, in parts, after the swap alerts.
export async function askedDm(env, db, who, due, kind, msgs) { const a = await alertOf(env, db, who); if (!a.dm) return 0; let n = 0;
  await db.prepare("DELETE FROM dm_out WHERE kind='asked' AND k LIKE ? AND status IN ('failed','late','unsure')").bind(`${low(who)}|asked|${due}|${kind}|%`).run();   // one that never got there can be asked for again
  for (let i = 0; i < msgs.length; i++) if (await queue(db, a, who, 'asked', due, { id: `${due}|${kind}|${i}`, text: msgs[i], notBefore: Date.now() + i * T.gap, expireAt: Date.now() + 30 * MIN })) n++; return n; }

/* ---- Real ---- */
async function real(env, path, o = {}) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), T.timeout);
  try { const r = await fetch(API + path, { ...o, signal: c.signal, headers: { ...X.rsHeaders(env.RS_DM_TOKEN), ...(o.body ? { 'content-type': 'application/json' } : {}) } });
    const text = await r.text(); let d = null; try { d = JSON.parse(text); } catch (e) {} return { status: r.status, text, d, after: Number(r.headers.get('retry-after')) || 0 }; }
  catch (e) { return { status: 0, text: String(e && e.message || e), d: null, after: 0 }; } finally { clearTimeout(t); }
}
/* Did a message with no clear answer land? Looks for one of the bot's own in that chat since then. true, false, or null when
   the chat can't be read - then it is NOT sent again (once, or not at all, never twice). */
async function landed(env, channelId, t0) {
  const r = await real(env, `messages/channels/${channelId}/messages`); if (r.status !== 200 || !r.d) return null; let dated = 0, hit = false;
  const walk = o => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(walk);
    const at = Date.parse(o.createdAt || o.sentAt || o.insertedAt || ''), by = o.userId || o.creatorUserId || o.senderId || o.user && (o.user.id || o.user.userId);
    if (Number.isFinite(at) && (o.text != null || o.content != null || o.body != null || by)) { dated++; if (at >= t0 - 8000 && (!by || String(by) === BOT_ID)) hit = true; }
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v); }; walk(r.d);
  return hit ? true : dated ? false : null;
}
async function goDown(env, db, why, until) {
  const kv = env.RATEBOARD_KV; ST.down = { at: Date.now(), why, until: until || 0, ok: 0, probe: Date.now() }; await kv.put('swapdm_down', JSON.stringify(ST.down)); await fail(db, 'swapdm', `DMs paused: ${why}`);
  if (Number(await kv.get('swapdm_told')) > Date.now() - 6 * HOUR) return; await kv.put('swapdm_told', String(Date.now()));
  await pushTo(env, db, OWNER, { title: 'Swap DMs are paused', body: why === 'login' ? `Real is rejecting @${DM_BOT}'s login. Members with notifications get those instead. It needs a fresh RS_SWAP_TOKEN in /opt/rax/.env.` : `Real is refusing @${DM_BOT}'s messages. Members with notifications get those instead. It tries again in 30 minutes.`, url: '/admin#site', tag: 'bot401', urgent: true }).catch(() => 0);
}
// While paused: a logged-out bot is asked for its own chat list every 2 minutes (reads only); two good answers bring DMs back.
async function tryBack(env, db) {
  const kv = env.RATEBOARD_KV, d = ST.down; if (!d) return; const back = async () => { await kv.delete('swapdm_down'); ST.down = null; await fail(db, 'swapdm', 'DMs back on'); };
  if (d.why !== 'login') { if (Date.now() >= (d.until || 0)) await back(); return; }
  if (Date.now() - (d.probe || 0) < T.probe) return; const r = await real(env, 'messages/channels'); d.probe = Date.now(); d.ok = r.status === 200 ? (d.ok || 0) + 1 : 0;
  if (d.ok >= 2) await back(); else await kv.put('swapdm_down', JSON.stringify(d));
}

/* ---- The line ---- */
const setRow = (db, id, status, err, extra = '') => db.prepare(`UPDATE dm_out SET status=?, err=?${extra} WHERE id=?`).bind(status, err ? String(err).slice(0, 160) : null, id).run();
// It won't be a DM: a notification instead, when DMs are all they picked and they have a device.
async function instead(env, db, r, status, err) {
  let n = 0; try { if (r.solo && !(r.due && r.kind !== 'contact' && r.due < Date.now())) {
    let p = r.push ? JSON.parse(r.push) : null; if (!p && (r.kind === 'warn' || r.kind === 'contact')) { const t = await hourText(env, db, r.who, r.due, r.kind); if (t) p = hourPush(r.kind, t, r.due); }
    if (p) n = await pushTo(env, db, r.who, p).catch(() => 0); } } catch (e) {}
  await setRow(db, r.id, n > 0 ? 'pushed' : status, err); await stat(db, n > 0 ? 'swapdm_pushed' : 'swapdm_' + status); return n;
}
async function expire(env, db) {
  const now = Date.now(), off = !!(ST.down || ST.hold || ST.stage === 'off');
  const L = ((await db.prepare(`SELECT * FROM dm_out WHERE status='queued' AND (expireAt <= ?${off ? " OR kind NOT IN ('hello','test','asked') AND LOWER(who) IN (SELECT key FROM push_subs)" : ''}) LIMIT 200`).bind(now).all()).results) || [];
  for (const r of L) await instead(env, db, r, 'late', r.expireAt <= now ? 'too late to send' : 'DMs paused');   // no device: it waits for the bot until its time is up
}
const RECENT = [];   // the last sends' outcomes by chat, to tell one member's block from the bot being limited
async function sendRow(env, db, r) {
  const got = await db.prepare("UPDATE dm_out SET status='sending', sentAt=?, tries=tries+1 WHERE id=? AND status='queued'").bind(Date.now(), r.id).run(); if (!(got.meta && got.meta.changes)) return; r.tries = Number(r.tries || 0) + 1;
  const again = (ms, err) => db.prepare("UPDATE dm_out SET status='queued', notBefore=?, err=? WHERE id=?").bind(Date.now() + ms, String(err).slice(0, 160), r.id).run();
  let text = r.text;
  if (!['hello', 'test', 'asked'].includes(r.kind)) { const m = await db.prepare('SELECT mode FROM swap_alert WHERE key=?').bind(low(r.who)).first(); if (!m || m.mode === 'push') return instead(env, db, r, 'dropped', 'switched to notifications'); }
  if (!text) { try { text = await hourText(env, db, r.who, r.due, r.kind); } catch (e) { return r.tries < 4 ? again(5000, 'text: ' + e.message) : instead(env, db, r, 'failed', 'text: ' + e.message); } if (!text) return setRow(db, r.id, 'dropped', 'nothing left to say'); }
  const t0 = Date.now(); await db.prepare("UPDATE dm_lock SET lastAt=? WHERE k='pump'").bind(t0).run(); await db.prepare('UPDATE dm_out SET sentAt=? WHERE id=?').bind(t0, r.id).run();
  const x = await real(env, `messages/channels/${r.channelId}/messages`, { method: 'POST', body: JSON.stringify({ text, parentMessageId: null }) });
  const mark = ok => { RECENT.push([r.channelId, ok]); if (RECENT.length > 8) RECENT.shift(); };
  const sent = async how => { mark(true); await setRow(db, r.id, 'sent', how || null); await db.prepare('UPDATE dm_chats SET okAt=?, badN=0, badAt=NULL, why=NULL WHERE hashId=?').bind(Date.now(), r.hashId).run(); await stat(db, 'swapdm_' + r.kind); };
  if (x.status >= 200 && x.status < 300) return sent();
  const why = `${x.status}: ${x.text.replace(/\s+/g, ' ').slice(0, 120)}`;
  if (x.status === 429) {   // Real's slowmode: everything waits, and the line runs slower for 10 minutes
    const l = await db.prepare("SELECT gap FROM dm_lock WHERE k='pump'").first(), wait = Math.min(60, Math.max(x.after, 10 * r.tries)) * 1000;
    await db.prepare("UPDATE dm_lock SET gap=?, gapUntil=?, lastAt=? WHERE k='pump'").bind(Math.min(8000, Math.round((Number(l && l.gap) || T.gap) * 1.5)), Date.now() + 10 * MIN, Date.now() + wait - T.gap).run(); await stat(db, 'swapdm_429'); return again(wait, why); }
  if (x.status === 401) { await again(0, why); return goDown(env, db, 'login'); }
  if (x.status === 0 || x.status >= 500) {   // no clear answer
    await stat(db, 'swapdm_noanswer'); await sleep(Math.min(2000, T.chatGap)); const l = await landed(env, r.channelId, t0); if (l) return sent('no answer, but it is in the chat');
    if (l === false && r.tries < 4) return again(5000 * r.tries, why); return instead(env, db, r, l === null ? 'unsure' : 'failed', why); }
  // Refused (403 and the like): twice more, then this chat is off for a day and they hear another way.
  mark(false); const gone = /view.?only/i.test(x.text) || x.status === 404 || x.status === 410;
  if (RECENT.length >= 8 && RECENT.every(q => !q[1]) && new Set(RECENT.map(q => q[0])).size >= 5) { await again(0, why); RECENT.length = 0; return goDown(env, db, 'refused', Date.now() + 30 * MIN); }
  if (!gone && r.tries < 3) return again(45000 * r.tries, why);
  await db.prepare('UPDATE dm_chats SET badN=COALESCE(badN,0)+3, badAt=?, okAt=NULL, why=? WHERE hashId=?').bind(Date.now(), x.text.slice(0, 120), r.hashId).run(); await fail(db, 'swapdm_' + r.kind, `${r.who}: ${why}`); return instead(env, db, r, 'failed', why);
}
let HELD = 0;
async function hold(db, own) {
  const now = Date.now(); if (HELD - now > 35000) return true;   // renewed every 10 s, not every look
  await db.prepare("INSERT OR IGNORE INTO dm_lock (k, owner, until, lastAt) VALUES ('pump', '', 0, 0)").run();
  const r = await db.prepare("UPDATE dm_lock SET owner=?, until=? WHERE k='pump' AND (owner=? OR until < ?)").bind(own, now + 45000, own, now).run(); const ok = !!(r.meta && r.meta.changes); HELD = ok ? now + 45000 : 0; return ok;
}
let PUMP = null;
/* The one sender. Kept going by the jobs process each minute; a second one anywhere can't get the lock. */
export function pumpDms(env, db, ms = 4 * MIN) {
  if (PUMP) { PUMP.end = Math.max(PUMP.end, Date.now() + ms); return PUMP.job; }
  const me = PUMP = { end: Date.now() + ms, job: null }, own = `${process.pid}-${Math.random().toString(36).slice(2)}`; HELD = 0; let bad = 0;
  me.job = (async () => { if (Math.random() < 0.05) await dmPrune(db).catch(() => {});
    while (Date.now() < me.end) { try { if (await step(env, db, own) === 'stop') break; bad = 0; } catch (e) { if (bad++ % 20 === 0) console.log('[swapdm]', String(e && e.message || e).slice(0, 200)); HELD = 0; await sleep(Math.min(1000, T.idle)); } }   // a busy database: a second later, again
  })().finally(async () => { try { await db.prepare("UPDATE dm_lock SET until=0 WHERE k='pump' AND owner=?").bind(own).run(); } catch (e) {} if (PUMP === me) PUMP = null; });
  return me.job;
}
async function step(env, db, own) {
  if (!(await hold(db, own))) return 'stop'; await dmState(env, Date.now() - ST.at > 2000);
  if (ST.stage === 'off') { await expire(env, db); return 'stop'; }
  if (ST.down) await tryBack(env, db);
  // A send cut off by a restart: looked up in the chat, never just repeated.
  for (const r of (((await db.prepare("SELECT * FROM dm_out WHERE status='sending' AND sentAt < ? LIMIT 3").bind(Date.now() - T.stuck).all()).results) || [])) { if (ST.down) break; const l = await landed(env, r.channelId, Number(r.sentAt));
    if (l === false && r.expireAt > Date.now()) await db.prepare("UPDATE dm_out SET status='queued' WHERE id=?").bind(r.id).run(); else if (l) await setRow(db, r.id, 'sent', 'found in the chat after a restart'); else await instead(env, db, r, 'unsure', 'cut off by a restart'); }
  await expire(env, db); if (ST.down || ST.hold) return sleep(Math.min(5000, T.idle * 5));
  const now = Date.now(), r = await db.prepare(`SELECT * FROM dm_out o WHERE status='queued' AND notBefore <= ?1 AND expireAt > ?1${ST.stage === 'on' ? '' : ` AND LOWER(who)='${OWNER}'`}
    AND NOT EXISTS (SELECT 1 FROM dm_out p WHERE p.channelId=o.channelId AND p.id<>o.id AND p.sentAt > CASE WHEN o.kind='asked' THEN ?3 ELSE ?2 END) ORDER BY prio, due, id LIMIT 1`).bind(now, now - T.chatGap, now - T.gap).first();
  if (!r) return sleep(T.idle);
  const l = await db.prepare("SELECT lastAt, gap, gapUntil FROM dm_lock WHERE k='pump'").first() || {}, gap = Number(l.gapUntil) > now ? Number(l.gap) || T.gap : T.gap, wait = Number(l.lastAt || 0) + gap - now;
  if (wait > 0) return sleep(Math.min(wait, 5000));   // picked again after the wait: something more urgent may have come in
  await sendRow(env, db, r);   // if this breaks off, the row stays 'sending' and is looked up in the chat above
}

/* ---- The choice ---- */
export async function dmInfo(env, db, who) {
  const s = await dmState(env), k = low(who), u = await db.prepare('SELECT hashId FROM swap_users WHERE key=?').bind(who).first(), a = await db.prepare('SELECT mode, hashId FROM swap_alert WHERE key=?').bind(k).first();
  const hid = (u && u.hashId) || (a && a.hashId) || null, c = hid ? await db.prepare('SELECT channelId, okAt, badN, badAt FROM dm_chats WHERE hashId=?').bind(hid).first() : null, dv = await db.prepare('SELECT COUNT(*) AS n FROM push_subs WHERE key=?').bind(k).first();
  const h = await db.prepare("SELECT status FROM dm_out WHERE LOWER(who)=? AND kind='hello' ORDER BY id DESC LIMIT 1").bind(k).first(), bad = c && Number(c.badN) >= 3 && Number(c.badAt) > Date.now() - 24 * HOUR;
  return { show: stageFor(s, who), mode: (a && a.mode) || null, devices: Number(dv && dv.n) || 0, bot: DM_BOT, paused: !!(s.down || s.hold), chat: !c || !c.channelId ? 'none' : bad ? 'refused' : c.okAt ? 'ok' : h && ['queued', 'sending'].includes(h.status) ? 'sending' : 'saved' };
}
// "Confirmed" once in their chat: proves a DM lands before anyone counts on one.
async function hello(db, who, hashId, id = 'once') {
  const c = await db.prepare('SELECT channelId, okAt FROM dm_chats WHERE hashId=?').bind(hashId).first(); if (!c || !c.channelId || c.okAt && id === 'once') return false;
  return queue(db, { channelId: c.channelId, hashId }, who, 'hello', null, { id: `${id}|${c.channelId}`, text: 'Confirmed - your swap DMs will come from here. Change it any time at https://raxacademy.app/swaps', expireAt: Date.now() + 30 * MIN });
}
export async function setMode(env, db, who, mode, retry) {
  if (!['dm', 'push', 'both'].includes(mode)) return { error: 'Pick DMs, notifications or both.' }; const s = await dmState(env); if (!stageFor(s, who)) return { error: 'Not open yet.' };
  const u = await db.prepare('SELECT hashId FROM swap_users WHERE key=?').bind(who).first(), hid = (u && u.hashId) || null;
  await db.prepare('INSERT INTO swap_alert (key, hashId, mode, at) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET hashId=COALESCE(excluded.hashId, hashId), mode=excluded.mode, at=excluded.at').bind(low(who), hid, mode, Date.now()).run();
  // Asked to try again: it has to be proven by a new Confirmed before it counts.
  if (mode !== 'push' && hid) { if (retry) { await db.prepare('UPDATE dm_chats SET badN=0, badAt=NULL, okAt=NULL WHERE hashId=?').bind(hid).run(); const w = await db.prepare("SELECT 1 AS x FROM dm_out WHERE LOWER(who)=? AND kind='hello' AND status IN ('queued','sending')").bind(low(who)).first(); if (!w) await hello(db, who, hid, 'r' + Date.now()); } else await hello(db, who, hid); }
  return dmInfo(env, db, who);
}
/* They messaged the bot #packswap: their request is accepted (theirs only), or their chat found in the bot's newest. */
export async function linkChat(env, db, who, hashId) {
  await dmReady(db); let ch = null;
  const find = (d, req) => { let hit = null; const walk = o => { if (hit || !o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(walk);
    const id = Number(o.channelId != null ? o.channelId : o.id), us = [...(o.users || o.members || []), o.user, o.creatorUserId ? { id: o.creatorUserId } : null].filter(Boolean);
    if (Number.isFinite(id) && id > 0 && us.some(u => String(u.userId || u.id) === String(hashId)) && (req || !o.type || o.type === 'dm')) { hit = id; return; } for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v); }; walk(d); return hit; };
  const q = await real(env, 'messages/requests'); if (q.status === 200) { const id = find(q.d, true); if (id) { const r = await real(env, `messages/channels/${id}/acceptrequest`, { method: 'PUT', body: '{}' }); if (r.status >= 200 && r.status < 300) ch = id; } }
  if (!ch) { const c = await real(env, 'messages/channels'); if (c.status !== 200) { if (c.status === 401) await goDown(env, db, 'login'); return { error: 'Could not reach Real just now - try again in a minute.' }; } ch = find(c.d, false); }
  if (ch) await db.prepare("INSERT INTO dm_chats (hashId, channelId, src, at) VALUES (?, ?, 'packswap', ?) ON CONFLICT(hashId) DO UPDATE SET okAt=CASE WHEN channelId=excluded.channelId THEN okAt END, channelId=excluded.channelId, badN=0, badAt=NULL, src='packswap'").bind(hashId, ch, Date.now()).run();
  const had = ch || (await db.prepare('SELECT channelId FROM dm_chats WHERE hashId=? AND channelId IS NOT NULL').bind(hashId).first()); if (!had) return { connected: false };
  await db.prepare("INSERT INTO swap_alert (key, hashId, mode, at) VALUES (?, ?, 'dm', ?) ON CONFLICT(key) DO UPDATE SET hashId=excluded.hashId").bind(low(who), hashId, Date.now()).run(); await hello(db, who, hashId); return { connected: true };
}

/* ---- Dennis's controls (Admin, Site) ---- */
export async function dmAdmin(env, db, act) {
  const kv = env.RATEBOARD_KV, now = Date.now(); await dmReady(db); let msg = null;
  if (act === 'on' || act === 'off') { await kv.put('swapdm_stage', JSON.stringify({ stage: act, at: now })); msg = act === 'on' ? 'Swap DMs are on for everyone who picks them.' : 'All swap DMs are stopped. Members with notifications get those instead.'; }
  if (act === 'invite') { if ((await dmState(env, true)).stage !== 'on') return { error: 'Turn DMs on first.' }; if (!(await kv.get('dmpick_invite'))) await kv.put('dmpick_invite', JSON.stringify({ at: now })); msg = 'The notification is going out over the next few minutes, once to each person.'; }
  if (act === 'test') { const r = await sendTest(env, db); if (r.error) return r; msg = 'Two test DMs are on their way to you.'; }
  await dmState(env, true); return { ok: true, msg, ...(await dmStatus(env, db)) };
}
export async function sendTest(env, db) {
  const u = await db.prepare('SELECT key, hashId FROM swap_users WHERE key=?').bind(OWNER).first(), c = u && u.hashId && await db.prepare('SELECT channelId FROM dm_chats WHERE hashId=? AND channelId IS NOT NULL').bind(u.hashId).first();
  if (!c) return { error: `No chat with you yet - DM @${DM_BOT} #packswap on Real, then tap Check on Swaps.` };
  const now = Date.now(), due = Math.ceil((now + 25 * MIN) / HOUR) * HOUR, sum = 'Chris Sale 2025 x2, Jaxon Smith-Njigba 2026 x1', a = { channelId: c.channelId, hashId: u.hashId };
  const w = X.siteDm('Heads up - you swap in 30 min. Buy your packs now.', 3, await X.hourLink(env, OWNER, due), sum, "You're also receiving 1 player through 160s", 1), t = X.siteDm('', 3, await X.hourLink(env, OWNER, due, 'offer'), sum, '', 1);
  await queue(db, a, OWNER, 'test', null, { id: 'w' + now, text: `(Test 1 of 2 - what members get at :30)\n\n${w}` }); await queue(db, a, OWNER, 'test', null, { id: 'c' + now, text: `(Test 2 of 2 - what members get at swap time)\n\n${t}`, notBefore: now + 16000 }); return { ok: true };
}
// Counts only - this is on the public health page.
export async function dmStatus(env, db) {
  const s = await dmState(env), day = Date.now() - 24 * HOUR, n = async (q, ...b) => { try { const r = await db.prepare(q).bind(...b).first(); return Number(Object.values(r || {})[0]) || 0; } catch (e) { return null; } }, g = async (q, ...b) => { try { return Object.fromEntries((((await db.prepare(q).bind(...b).all()).results) || []).map(r => [r.k, r.n])); } catch (e) { return null; } };
  return { stage: s.stage, paused: s.down ? s.down.why : null, chats: await n('SELECT COUNT(*) FROM dm_chats WHERE channelId IS NOT NULL'), proven: await n('SELECT COUNT(*) FROM dm_chats WHERE okAt IS NOT NULL'), refused: await n('SELECT COUNT(*) FROM dm_chats WHERE badN >= 3'), picked: await g('SELECT mode AS k, COUNT(*) AS n FROM swap_alert GROUP BY mode'),
    last24h: await g("SELECT kind || ':' || status AS k, COUNT(*) AS n FROM dm_out WHERE at > ? GROUP BY 1", day), waiting: await n("SELECT COUNT(*) FROM dm_out WHERE status='queued'"),
    slowestSec: Math.round(await n("SELECT MAX(sentAt - at) FROM dm_out WHERE status='sent' AND kind IN ('warn','contact') AND at > ?", day) / 1000), invited: await n('SELECT COUNT(*) FROM dm_invite'), invitedReached: await n('SELECT COUNT(*) FROM dm_invite WHERE n > 0'), ownerChat: !!(await n("SELECT COUNT(*) FROM dm_chats c JOIN swap_users u ON u.hashId=c.hashId WHERE u.key='dennis' AND c.channelId IS NOT NULL")) };
}
/* Once per member with notifications on and a swap saved: "Swap DMs are back", opening the choice. Never within 5 minutes of
   the :30 and :00 swap alerts. */
export async function inviteTick(env, db, now = Date.now()) {
  if (!(await env.RATEBOARD_KV.get('dmpick_invite')) || (await dmState(env)).stage !== 'on') return 0; const m = new Date(now).getUTCMinutes(); if (m >= 55 || m < 5 || m >= 25 && m < 36) return 0;
  const L = ((await db.prepare("SELECT key FROM swap_users WHERE wants IS NOT NULL AND wants <> '[]' AND LOWER(key) IN (SELECT key FROM push_subs) AND LOWER(key) NOT IN (SELECT key FROM dm_invite) AND LOWER(key) NOT IN (SELECT key FROM swap_alert) LIMIT 40").all()).results) || []; let n = 0;
  for (const { key } of L) { const c = await db.prepare('INSERT OR IGNORE INTO dm_invite (key, at) VALUES (?, ?)').bind(low(key), Date.now()).run(); if (!(c.meta && c.meta.changes)) continue;
    const r = await pushTo(env, db, key, { title: 'Swap DMs are back', body: 'Pick how you get your swap alerts: DMs on Real, notifications, or both. Nothing changes until you choose.', url: '/swapalerts', tag: 'dmpick' }).catch(() => 0); await db.prepare('UPDATE dm_invite SET n=? WHERE key=?').bind(r, low(key)).run(); n++; }
  return n;
}
export const dmPrune = db => db.prepare('DELETE FROM dm_out WHERE at < ?').bind(Date.now() - 14 * 24 * HOUR).run();
