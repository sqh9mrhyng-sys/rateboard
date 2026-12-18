/* Web Push (Dennis, 2026-11-16): notifications to phones and browsers that allowed them, with no outside
   service. Each message is encrypted for that browser (RFC 8291, aes128gcm) and signed with the site's own
   VAPID key (RFC 8292). The key pair is made once on the server and kept in KV - nothing to paste anywhere.
   Every send is best-effort: a failure never stops the caller, and a subscription the browser has dropped
   (404/410) is removed. */
import crypto from 'node:crypto';

const VAPID_KV = 'push_vapid_v1';
/* One device can carry several accounts (Dennis, 2026-11-29: switching accounts on the Swaps page moved the
   phone's notifications to the new account and the first one stopped getting them). So a row is a device AND
   an account: (endpoint, key). The old table (endpoint alone) is rebuilt once by pushTable(). */
export const PUSH_DDL = 'CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT, key TEXT, p256dh TEXT, auth TEXT, at INTEGER, ua TEXT, fails INTEGER DEFAULT 0, PRIMARY KEY (endpoint, key))';
let pushTableOk = false;
export async function pushTable(db) {
  if (pushTableOk) return;
  await db.prepare(PUSH_DDL).run();
  const t = await db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='push_subs'").first();
  if (t && !/PRIMARY KEY \(endpoint, key\)/i.test(t.sql || '')) {
    await db.prepare(PUSH_DDL.replace('push_subs', 'push_subs_v2')).run();
    await db.prepare('INSERT OR IGNORE INTO push_subs_v2 (endpoint, key, p256dh, auth, at, ua, fails) SELECT endpoint, LOWER(key), p256dh, auth, at, ua, fails FROM push_subs').run();
    await db.prepare('DROP TABLE push_subs').run();
    await db.prepare('ALTER TABLE push_subs_v2 RENAME TO push_subs').run();
  }
  pushTableOk = true;
}

const b64u = buf => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');

// Read from KV each time (cheap) so every server process signs with the same key, even if two made one at once.
const VAPID_MEMO = new Map();
export async function vapidKeys(env) {
  let v = null; try { v = JSON.parse((await env.RATEBOARD_KV.get(VAPID_KV)) || 'null'); } catch (e) {}
  if (!v || !v.jwk || !v.pub) {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const pj = publicKey.export({ format: 'jwk' });
    await env.RATEBOARD_KV.put(VAPID_KV, JSON.stringify({ jwk: privateKey.export({ format: 'jwk' }), pub: b64u(Buffer.concat([Buffer.from([4]), unb64u(pj.x), unb64u(pj.y)])), at: Date.now() }));
    v = JSON.parse(await env.RATEBOARD_KV.get(VAPID_KV));   // whoever wrote last wins, for everyone
  }
  if (!VAPID_MEMO.has(v.pub)) VAPID_MEMO.set(v.pub, { pub: v.pub, key: crypto.createPrivateKey({ key: v.jwk, format: 'jwk' }) });
  return VAPID_MEMO.get(v.pub);
}

function vapidAuth(endpoint, vk) {
  const aud = new URL(endpoint).origin;
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:admin@raxacademy.app' }));
  const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), { key: vk.key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${vk.pub}`;
}

// RFC 8291: one record, aes128gcm.
export function encryptPayload(p256dh, authSecret, payload) {
  const uaPub = unb64u(p256dh), auth = unb64u(authSecret);
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  const asPub = ecdh.getPublicKey(), shared = ecdh.computeSecret(uaPub);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub]);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', shared, auth, keyInfo, 32));
  const salt = crypto.randomBytes(16);
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ct = Buffer.concat([c.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPub.length]), asPub, ct]);
}

async function sendOne(env, sub, msg) {
  const vk = await vapidKeys(env);
  const body = encryptPayload(sub.p256dh, sub.auth, JSON.stringify(msg));
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(sub.endpoint, { method: 'POST', signal: ctl.signal, body,
      headers: { Authorization: vapidAuth(sub.endpoint, vk), TTL: String(msg.ttl || 3600), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Urgency: msg.urgent ? 'high' : 'normal' } });
    return r.status;
  } catch (e) { return 0; } finally { clearTimeout(t); }
}

/* Send to every browser a member turned on. msg: { title, body, url, tag }. Returns how many went out. */
export async function pushTo(env, db, key, msg) {
  try {
    if (!key || !db) return 0;
    /* No repeats (2026-11-19: members got the same notification every minute while a DM kept failing and was
       retried). The same message to the same member is sent once per 15 minutes, whatever calls it. Test
       buttons (tags ending in "test") are exempt. Counts per hour by tag go to KV for the health page. */
    const tag = String(msg.tag || 'none'), kv = env && env.RATEBOARD_KV;
    let h = 0; for (const c of String(key).toLowerCase() + '|' + tag + '|' + (msg.title || '') + '|' + (msg.body || '')) h = (h * 31 + c.charCodeAt(0)) | 0;
    const DK = 'pushdup_' + (h >>> 0).toString(36), hr = new Date().toISOString().slice(0, 13), tg = tag.replace(/-\d.*$/, '');
    const bump = async f => { try { if (!kv) return; const st = JSON.parse((await kv.get('push_stats')) || '{}') || {}; const o = (st[hr] = st[hr] || {}); o[tg + (f ? ':' + f : '')] = (o[tg + (f ? ':' + f : '')] || 0) + 1;
      for (const k of Object.keys(st).sort().slice(0, -12)) delete st[k]; await kv.put('push_stats', JSON.stringify(st)); } catch (e) {} };
    if (kv && !/test$/.test(tag)) { try { if (await kv.get(DK)) { await bump('dup'); return 1; } } catch (e) {} }
    /* Quiet around swaps (Dennis, 2026-11-29): swaps run on notifications now - a heads-up at :30 and "swap time"
       at :00. Nothing else lands within 10 minutes of either, so those two aren't missed: other notifications are
       held and go out once the window passes; +EV (Predictions) alerts in the window are dropped, they'd be stale. */
    /* Quiet hours (Dennis, 2026-12-17): each member's own setting, overnight by default. What comes in quiet time
       waits and goes out as one notification when it ends; Bulk, Predictions and lineup alerts are skipped (stale by
       then). Swap alerts and the reminders a member timed themselves (OTD) always come. */
    if (!msg._quietOk && !/^(swap|swapsback|bot401|otd|pastday|feed-)|test$/.test(tag)) {   // feed-: Dennis's data-feed alerts always come
      const qu = await quietUntil(env, db, String(key).toLowerCase());
      if (qu) {
        if (/^(bw|pw|fclu)/.test(tg) || /^\/(predictions|bulk)/.test(String(msg.url || ''))) { await bump('quietdrop'); return 0; }
        await quietHold(kv, String(key).toLowerCase(), msg, qu); await bump('quiet'); return 0;
      }
    }
    if (!msg._held && !/^(swap|swapsback|bot401)|test$/.test(tag)) {
      const w = await swapQuiet(db, String(key).toLowerCase());
      if (w) {
        if (String(msg.url || '').startsWith('/predictions')) { await bump('quietdrop'); return 0; }
        await holdPush(kv, String(key).toLowerCase(), msg, w); await bump('held'); return 0;
      }
    }
    /* Tap tracking (2026-11-20: on iPhone, tapping a notification with the app in the background still left
       Dennis on the page he was on). Each notification carries an id; tapping it tells the server (from the
       notification helper), and the page asks the server when it comes back on screen. */
    if (kv && msg.url && String(msg.url).startsWith('/')) { const nid = Array.from({ length: 12 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
      try { await kv.put('navpend_' + nid, JSON.stringify({ who: String(key).toLowerCase(), url: msg.url, at: Date.now() }), { expirationTtl: 1800 }); msg = { ...msg, nid };
        // The latest notification too: iPhone may not run the tap handler at all for a backgrounded app (2026-11-20 test).
        await kv.put('navsent_' + String(key).toLowerCase(), JSON.stringify({ url: msg.url, at: Date.now(), nid, title: String(msg.title || '').slice(0, 80) }), { expirationTtl: 600 }); } catch (e) {} }
    await pushTable(db);
    const subs = ((await db.prepare(`SELECT endpoint, p256dh, auth, (SELECT COUNT(*) FROM push_subs o WHERE o.endpoint=s.endpoint) AS accts FROM push_subs s WHERE key=?`).bind(String(key).toLowerCase()).all()).results) || [];
    let ok = 0;
    for (const s of subs.slice(0, 6)) {
      // A phone with more than one account on it: say which account this is for.
      /* Which account it's for (2026-12-02, jamse: "I have an alt, notifications don't say which account"): always on
         Swaps notifications - alts are often on another app install or phone, where the shared-device check can't
         see them - and on everything else when the phone has more than one account on it. */
      const tagFor = /^swap/.test(tag) || s.accts > 1, who0 = '@' + String(key).toLowerCase();
      const st = await sendOne(env, s, tagFor && !String(msg.title || '').includes(who0) ? { ...msg, title: `${msg.title || 'Rax Academy'} · ${who0}` } : msg);
      if (st >= 200 && st < 300) ok++;
      else if (st === 404 || st === 410) await db.prepare('DELETE FROM push_subs WHERE endpoint=?').bind(s.endpoint).run();
      else await db.prepare('UPDATE push_subs SET fails=COALESCE(fails,0)+1 WHERE endpoint=?').bind(s.endpoint).run();
    }
    if (kv && subs.length) { try { await kv.put(DK, '1', { expirationTtl: 15 * 60 }); } catch (e) {} await bump(''); }
    return ok;
  } catch (e) { return 0; }
}

/* ---- Quiet windows around a member's swaps (2026-11-29) ---------------------------------------------------
   For each swap hour H they have (swaps or 160s): H-40m..H-20m (around the :30 heads-up) and H-10m..H+10m
   (around :00). Returns when the current window ends, or 0. */
export async function swapQuiet(db, key, now = Date.now()) {
  try {
    const q = `SELECT dueAt FROM swap_matches WHERE (LOWER(a)=?1 OR LOWER(b)=?1) AND status IN ('pending','warned','sent') AND dueAt BETWEEN ?2 AND ?3
      UNION SELECT dueAt FROM swap_160 WHERE (LOWER(buyer)=?1 OR LOWER(seller)=?1) AND status IN ('pending','warned','sent') AND dueAt BETWEEN ?2 AND ?3 LIMIT 20`;
    const rows = ((await db.prepare(q).bind(key, now - 15 * 60000, now + 45 * 60000).all()).results) || [];
    let end = 0;
    for (const r of rows) { const H = Math.round(Number(r.dueAt) / 3600000) * 3600000;
      for (const [a, b] of [[H - 40 * 60000, H - 20 * 60000], [H - 10 * 60000, H + 10 * 60000]]) if (now >= a && now < b) end = Math.max(end, b); }
    return end;
  } catch (e) { return 0; }
}
const HOLD_KEY = 'push_hold_v1';
async function holdPush(kv, key, msg, until) {
  if (!kv) return;
  try { const l = JSON.parse((await kv.get(HOLD_KEY)) || '[]') || []; l.push({ key, msg, until: until + 30000, at: Date.now() });
    await kv.put(HOLD_KEY, JSON.stringify(l.slice(-500)), { expirationTtl: 6 * 3600 }); } catch (e) {}
}
/* Quiet hours: when the member's quiet time ends (ms), or 0 if notifications can go now. */
const QTZ_MEMO = new Map();
export async function quietUntil(env, db, key, now = Date.now()) {
  const kv = env && env.RATEBOARD_KV; if (!kv) return 0;
  let p = {}; try { p = JSON.parse((await kv.get('push_prefs_v1_' + key)) || '{}') || {}; } catch (e) {}
  const q = p.quiet || { mode: 'night' }; if (q.mode === 'all') return 0;
  let tz = q.tz || (p.otd && p.otd.tz) || null;
  if (!tz) { const m = QTZ_MEMO.get(key); if (m && now - m.at < 6 * 3600000) tz = m.tz;
    else { try { const u = await db.prepare('SELECT sched FROM swap_users WHERE key=?').bind(key).first(); tz = u && u.sched ? (JSON.parse(u.sched) || {}).tz : null; } catch (e) {} QTZ_MEMO.set(key, { at: now, tz: tz || null }); } }
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz || 'America/New_York' }); } catch (e) { tz = null; }
  const pt = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz || 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(now)).map(x => [x.type, x.value]));
  const m = Number(pt.hour) * 60 + Number(pt.minute);
  const a = q.mode === 'custom' ? Number(q.from) : 480, b = q.mode === 'custom' ? Number(q.to) : 1320;   // allowed from a to b
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return 0;
  const ok = a < b ? (m >= a && m < b) : (m >= a || m < b);
  if (ok) return 0;
  const wait = ((a - m) % 1440 + 1440) % 1440 || 1440;
  return now + wait * 60000;
}
async function quietHold(kv, key, msg, until) {
  if (!kv) return;
  try { const K = 'qheld_' + key; const c = JSON.parse((await kv.get(K)) || 'null') || { until, items: [] };
    c.until = until; c.items.push({ title: String(msg.title || ''), body: String(msg.body || ''), url: msg.url || null, tag: msg.tag || null, at: Date.now() }); c.items = c.items.slice(-20);
    await kv.put(K, JSON.stringify(c), { expirationTtl: 2 * 86400 });
    const ix = new Set(JSON.parse((await kv.get('qheld_idx')) || '[]') || []); if (!ix.has(key)) { ix.add(key); await kv.put('qheld_idx', JSON.stringify([...ix])); } } catch (e) {}
}
// When quiet time ends: one notification for everything that waited (or the one, as it was).
async function flushQuiet(env, db) {
  const kv = env.RATEBOARD_KV; let ix = []; try { ix = JSON.parse((await kv.get('qheld_idx')) || '[]') || []; } catch (e) { return; }
  if (!ix.length) return; const now = Date.now(), keep = [];
  for (const key of ix) { let c = null; try { c = JSON.parse((await kv.get('qheld_' + key)) || 'null'); } catch (e) {}
    if (!c || !c.items || !c.items.length) continue;
    if (c.until > now) { keep.push(key); continue; }
    try { await kv.delete('qheld_' + key); } catch (e) {}
    const L = c.items;
    if (L.length === 1) await pushTo(env, db, key, { title: L[0].title, body: L[0].body, url: L[0].url || '/notifications', tag: L[0].tag || 'digest', _quietOk: true });
    else await pushTo(env, db, key, { title: `While you were away: ${L.length} notifications`, body: L.map(x => x.title).join(' · ').slice(0, 180), url: '/notifications', tag: 'digest', _quietOk: true }); }
  try { await kv.put('qheld_idx', JSON.stringify(keep)); } catch (e) {}
}
// Each minute: held notifications whose window has passed go out (held over an hour = dropped as stale).
export async function flushHeldPushes(env, db) {
  const kv = env && env.RATEBOARD_KV; if (!kv || !db) return;
  try { await flushQuiet(env, db); } catch (e) {}
  let l = []; try { l = JSON.parse((await kv.get(HOLD_KEY)) || '[]') || []; } catch (e) { return; }
  if (!l.length) return;
  const now = Date.now(), due = l.filter(x => x.until <= now), keep = l.filter(x => x.until > now);
  try { await kv.put(HOLD_KEY, JSON.stringify(keep), { expirationTtl: 6 * 3600 }); } catch (e) { return; }
  for (const x of due) { if (now - x.at > 3600000) continue;
    const w = await swapQuiet(db, x.key, now);
    if (w) { await holdPush(kv, x.key, x.msg, w); continue; }   // straight into the next window: wait again
    await pushTo(env, db, x.key, { ...x.msg, _held: true }); }
}
