/* Claude's own way in (Dennis, 2026-12-30: "create an account so you can access it and work as a admin").
   Not an account with a password and not a stored token: every request is signed with a private key that never leaves the
   machine Claude works on. Only the public half is here, so nothing in this file (or the repo) can be used to get in.
   What it can do: read the inbox, close reports, decide appeals and unban requests, write plans for feature requests, and
   finish the ones Dennis answered on /requests. It can't ban, restrict, message members in its own words, see emails, change
   accounts, or answer the form. Everything it does is logged, and Dennis can switch it off on /requests.
   The same file serves /requests (Dennis's sign-in only): his answers count only when he presses Submit form. */
import crypto from 'node:crypto';
import { isAdminRequest, allow } from '../../lib/auth.js';
import { predReply } from '../../lib/adminbox.js';
import { HELPER_KIT as K } from './swaps.js';
const PUB = 'MCowBQYDK2VwAyEAf0CkXM7aKSKCiwOzRk2mqFFzT2OeP2yan7uSTZ3nJUU=';
const OFF = 'helper_off', H = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow', vary: 'x-rb-token' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: H });
const DDL = ['CREATE TABLE IF NOT EXISTS helper_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER, what TEXT, ref TEXT, note TEXT)',
  'CREATE TABLE IF NOT EXISTS helper_nonce (n TEXT PRIMARY KEY, at INTEGER)',
  'CREATE TABLE IF NOT EXISTS feature_form (ref TEXT PRIMARY KEY, plan TEXT, size TEXT, pages TEXT, watch TEXT, planAt INTEGER, choice TEXT, choiceAt INTEGER, state TEXT, result TEXT, doneAt INTEGER)'];
let READY = false;
const ready = async db => { if (READY) return; for (const q of DDL) await db.prepare(q).run(); await db.prepare(K.RPM_DDL()).run(); await db.prepare(K.APPEAL_DDL).run(); await K.modReady(db); READY = true; };
const all = async (db, q, ...a) => ((await db.prepare(q).bind(...a).all()).results) || [];
const log = (db, what, ref, note) => db.prepare('INSERT INTO helper_log (at, what, ref, note) VALUES (?,?,?,?)').bind(Date.now(), what, ref || null, note ? String(note).slice(0, 600) : null).run();
const s = (v, n) => String(v ?? '').trim().slice(0, n), parse = (v, d) => { try { return JSON.parse(v) ?? d; } catch (e) { return d; } };

/* Signed by Claude's key, within 2 minutes, each signature used once. pub: the tests' own key. */
export async function signedOk(env, request, body, pub = PUB) {
  const ts = request.headers.get('x-helper-ts') || '', n = request.headers.get('x-helper-nonce') || '', sig = request.headers.get('x-helper-sig') || '';
  if (!/^\d{13}$/.test(ts) || !/^[a-f0-9]{32}$/.test(n) || !/^[A-Za-z0-9+/=]{88}$/.test(sig) || Math.abs(Date.now() - Number(ts)) > 120000) return false;
  const u = new URL(request.url), msg = [request.method, u.pathname + u.search, ts, n, crypto.createHash('sha256').update(body).digest('hex')].join('\n');
  try { if (!crypto.verify(null, Buffer.from(msg), crypto.createPublicKey({ key: Buffer.from(pub, 'base64'), format: 'der', type: 'spki' }), Buffer.from(sig, 'base64'))) return false; } catch (e) { return false; }
  const db = env.RATEBOARD_DB; await ready(db); await db.prepare('DELETE FROM helper_nonce WHERE at < ?').bind(Date.now() - 600000).run();
  const c = await db.prepare('INSERT OR IGNORE INTO helper_nonce (n, at) VALUES (?, ?)').bind(n, Date.now()).run();
  return !!(c.meta && c.meta.changes);
}

/* A request for something new or different (not a bug, not wrong data): these wait for Dennis's answer. Same split as /admin. */
const isIdea = x => (x.src === 'feature' && !/\bbug\b|fix|issue|broken/i.test(x.kind) && !/· data$/i.test(x.kind)) || !!x.idea;
const items = async (env, db) => (await K.rpAll(env, db, { extra: { admin: true } }));
const threadOf = async (db, refs) => { const m = new Map(); for (let i = 0; i < refs.length; i += 80) { const c = refs.slice(i, i + 80);
  for (const r of await all(db, `SELECT ref, who, text, ts FROM report_msgs WHERE ref IN (${c.map(() => '?').join(',')}) ORDER BY ts, id`, ...c)) (m.get(r.ref) || m.set(r.ref, []).get(r.ref)).push({ who: r.who, text: r.text, ts: Number(r.ts) }); } return m; };

/* The form: what waits for an answer, what's being worked on, what's finished. */
export async function formView(env, db) {
  await ready(db);
  const F = new Map((await all(db, 'SELECT * FROM feature_form')).map(r => [r.ref, r])), list = (await items(env, db)).filter(isIdea), open = list.filter(x => x.status === 'open'), T = await threadOf(db, open.map(x => x.ref));
  const out = { ask: [], going: [], waiting: [], past: [] };
  for (const x of open.sort((a, b) => a.ts - b.ts)) { const f = F.get(x.ref) || {}, msgs = (T.get(x.ref) || []).filter(m => m.who !== 'system'), back = msgs.filter(m => m.who !== 'dennis' && m.ts > (Number(f.choiceAt) || 0));
    const o = { ref: x.ref, title: x.title || s(x.detail, 90), detail: x.title ? x.detail : '', by: x.by, ts: x.ts, kind: x.src === 'pred' ? 'Predictions' : /change/i.test(x.kind) ? 'Change' : 'New', thread: msgs.slice(-6), plan: f.plan || null, size: f.size || null, pages: f.pages || null, watch: f.watch || null, state: f.state || null, choiceAt: f.choiceAt || null };
    if (f.state === 'queued' || f.state === 'building') out.going.push(o); else if (f.state === 'asked' && !back.length) out.waiting.push(o); else out.ask.push({ ...o, back: f.state === 'asked' }); }
  const by = new Map(list.map(x => [x.ref, x]));
  for (const f of [...F.values()].filter(f => /^(done|declined)$/.test(f.state || '') && Number(f.doneAt) > Date.now() - 7 * 86400000).sort((a, b) => b.doneAt - a.doneAt)) { const x = by.get(f.ref); out.past.push({ ref: f.ref, title: x ? x.title || s(x.detail, 90) : 'Request', state: f.state, result: f.result || null, at: f.doneAt }); }
  return out;
}
const set = (db, ref, o) => { const k = Object.keys(o); return db.prepare(`INSERT INTO feature_form (ref, ${k.join(', ')}) VALUES (?${', ?'.repeat(k.length)}) ON CONFLICT(ref) DO UPDATE SET ${k.map(c => `${c}=excluded.${c}`).join(', ')}`).bind(ref, ...Object.values(o)).run(); };
const sys = (db, ref, text) => db.prepare('INSERT INTO report_msgs (ref, who, text, ts) VALUES (?, ?, ?, ?)').bind(ref, 'system', text, Date.now()).run();
const short = x => { const t = s(x.title || x.detail, 200); return t.length > 100 ? t.slice(0, 100) + '…' : t; };
export const ASK_TEXT = 'Please expand in detail of what you want';
// Told on their Notifications page, with a notification if theirs are on. It opens their request.
async function tell(env, db, x, title, text) { const to = s(x.by, 60).toLowerCase(); if (!to) return;
  await K.addNote(db, to, 'reply|' + x.ref, text); K.pushTo(env, db, to, { title, body: text.slice(0, 180), url: '/reports#' + encodeURIComponent(x.ref), tag: 'report-' + x.ref.replace(/[^a-z0-9]/gi, '') }).catch(() => {}); }
export async function submitForm(env, db, answers) {
  await ready(db); const v = await formView(env, db), can = new Map(v.ask.map(x => [x.ref, x])), list = new Map((await items(env, db)).map(x => [x.ref, x])), out = { do: 0, decline: 0, more: 0, skipped: 0 };
  for (const [ref, c] of Object.entries(answers || {}).slice(0, 200)) { const x = list.get(ref); if (!can.has(ref) || !x || !['do', 'decline', 'more'].includes(c)) { out.skipped++; continue; }
    const now = Date.now(); out[c]++;
    if (c === 'do') await set(db, ref, { choice: c, choiceAt: now, state: 'queued' });
    else if (c === 'decline') { await K.closeItem(env, db, x, 'declined'); await set(db, ref, { choice: c, choiceAt: now, state: 'declined', doneAt: now }); await sys(db, ref, 'Declined'); await tell(env, db, x, 'Your feature request was declined', `Your feature request "${short(x)}" was declined.`); }
    else { await db.prepare('INSERT INTO report_msgs (ref, who, text, ts) VALUES (?, ?, ?, ?)').bind(ref, 'dennis', ASK_TEXT, now).run(); if (x.src === 'pred') { try { await predReply(env, x.id, ASK_TEXT); } catch (e) {} }
      await set(db, ref, { choice: c, choiceAt: now, state: 'asked' }); await tell(env, db, x, `Dennis replied: ${short(x).slice(0, 60)}`, `About your request "${short(x)}": ${ASK_TEXT}`); } }
  await log(db, 'form submitted', null, `${out.do} do it, ${out.decline} declined, ${out.more} ask for more`);
  return out;
}
/* Once (Dennis, 2026-12-31: "Other 15 I didn't answer just delete quietly"): the requests he left blank on the form. Nobody is told. Each is
   copied to features_removed first, so one can be put back. One he has answered since is left alone. */
const BLANK_1231 = ['feature:mwtknzqzt5yz5', 'feature:mwtn7v42qh1p4', 'feature:mxbt6u2id0d42', 'feature:mxooz2gh945v7', 'pred:mxq6yg5lt6nx', 'feature:mxrs28dhu8x9z', 'feature:mxseiybz940tc', 'feature:mxueu9hgtd3xj', 'feature:mxwd6kh16k5k5', 'feature:mxwl1nb6kmyf8', 'feature:mxxab2hbjb68n', 'feature:mxxfqhsuqipxk', 'feature:mmyb94kk1620d3f', 'feature:my4o6po26qf8j', 'feature:mmyb94kfb82247f'];
export async function dropBlank1231(env, refs = BLANK_1231) {
  const kv = env.RATEBOARD_KV, db = env.RATEBOARD_DB, K1 = 'feat_blank_1231'; if (!db || await kv.get(K1)) return null;
  await ready(db); await db.prepare('CREATE TABLE IF NOT EXISTS features_removed (ref TEXT PRIMARY KEY, at INTEGER, item TEXT, form TEXT, msgs TEXT)').run();
  const list = new Map((await items(env, db)).map(x => [x.ref, x])); let n = 0;
  for (const ref of refs) { const x = list.get(ref), f = await db.prepare('SELECT * FROM feature_form WHERE ref=?').bind(ref).first(); if (!x || x.status !== 'open' || (f && f.choice)) continue;
    const row = x.src === 'feature' ? await db.prepare('SELECT * FROM features WHERE id=?').bind(x.id).first() : (parse(await kv.get('pred_fb_v1'), []) || []).find(y => String(y.id) === String(x.id));
    if (!row) continue;
    await db.prepare('INSERT OR REPLACE INTO features_removed (ref, at, item, form, msgs) VALUES (?,?,?,?,?)').bind(ref, Date.now(), JSON.stringify(row), JSON.stringify(f || null), JSON.stringify(await all(db, 'SELECT * FROM report_msgs WHERE ref=?', ref))).run();
    await K.closeItem(env, db, x, 'delete'); await db.prepare('DELETE FROM feature_form WHERE ref=?').bind(ref).run(); n++; }
  await kv.put(K1, JSON.stringify({ at: Date.now(), n })); await log(db, 'requests left blank removed', null, `${n} removed quietly, as Dennis asked; copies kept`); return n;
}
/* 10:00 Alaska time, once a day, only when something waits: the notification that opens the form. */
export async function dailyPing(env, now = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Anchorage', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(now)).map(x => [x.type, x.value]));
  if (p.hour !== '10' || Number(p.minute) > 30) return null;
  const k = `feat_ping_${p.year}-${p.month}-${p.day}`, kv = env.RATEBOARD_KV, db = env.RATEBOARD_DB; if (await kv.get(k)) return null; await kv.put(k, '1', { expirationTtl: 3 * 86400 });
  const n = (await formView(env, db)).ask.length; if (!n) return 0;
  await K.pushTo(env, db, 'dennis', { title: `${n} feature request${n === 1 ? '' : 's'} to go through`, body: 'Pick Do it, Decline or Ask for more on each, then press Submit form.', url: '/requests', tag: 'feat-day', urgent: true }).catch(() => 0);
  return n;
}

async function appealFacts(db, a) {
  const rec = await K.modRecord(db, a.key), per = Number(a.period), name = s(a.rsUser || a.key, 60).toLowerCase();
  const ms = await all(db, 'SELECT id, a, b, status, note, dueAt, warnA, warnB, doneA, doneB, mDoneA, mDoneB, mDoneAt FROM swap_matches WHERE dueAt=? AND (a=? OR b=?)', per, a.key, a.key), ids = new Set(ms.map(m => Number(m.id)));
  const reps = (await all(db, 'SELECT rowid AS id, ts, by_user, kind, target, detail, status, matchId FROM swap_reports WHERE ts >= ? AND ts <= ?', per - 600000, per + 4 * 86400000)).filter(r => ids.has(Number(r.matchId)) || s(r.target, 60).toLowerCase().replace(/^@/, '') === name);
  const old = await all(db, 'SELECT kind, n, status, text, ts FROM mod_appeals WHERE key=? AND id<>? ORDER BY id DESC LIMIT 12', a.key, a.id);
  return { record: { strikes: rec.strikes, banned: rec.banned, events: rec.events.map(e => ({ kind: e.kind, n: e.n, when: e.when, reports: e.reports })) }, reports: reps.map(r => ({ by: r.by_user, ts: Number(r.ts), text: s(r.detail, 700), kind: r.kind, match: r.matchId })), earlier: old,
    swaps: ms.map(m => { const A = m.a === a.key; return { id: m.id, with: A ? m.b : m.a, status: m.status, note: m.note, told: !!(A ? m.warnA || m.doneA : m.warnB || m.doneB), theyTicked: !!(A ? m.mDoneA : m.mDoneB), partnerTicked: !!(A ? m.mDoneB : m.mDoneA) }; }) };
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url), op = url.searchParams.get('op') || '', db = env.RATEBOARD_DB, get = request.method === 'GET', raw = get ? '' : (await request.text()).slice(0, 400000); if (!db) return json({ error: 'No database.' }, 503);
  const body = () => { try { return JSON.parse(raw) || {}; } catch (e) { return {}; } };

  /* ---- Dennis's page ---- */
  if (!request.headers.get('x-helper-sig')) {
    if (!(await isAdminRequest(env, request))) return json({ error: 'Not available.' }, 403);
    await ready(db);
    if (get && op === 'form') return json({ ...(await formView(env, db)), off: !!(await env.RATEBOARD_KV.get(OFF)), log: await all(db, 'SELECT at, what, ref, note FROM helper_log WHERE at > ? ORDER BY id DESC LIMIT 60', Date.now() - 3 * 86400000) });
    if (get) return json({ error: 'Unknown.' }, 404);
    const o = request.headers.get('origin'); if (o && new URL(o).host !== url.host && new URL(o).host !== request.headers.get('host')) return json({ error: 'Not available.' }, 403);
    if (op === 'submit') return json({ ok: true, ...(await submitForm(env, db, body().answers)) });
    if (op === 'access') { const on = !!body().on; if (on) await env.RATEBOARD_KV.delete(OFF); else await env.RATEBOARD_KV.put(OFF, String(Date.now())); await log(db, on ? 'access turned on' : 'access turned off'); return json({ ok: true, off: !on }); }
    return json({ error: 'Unknown.' }, 404);
  }

  /* ---- Claude ---- */
  if (!(await allow(url.origin, 'helper:' + (request.headers.get('cf-connecting-ip') || 'x'), 240, 600))) return json({ error: 'Too many requests.' }, 429);
  if (!(await signedOk(env, request, raw, env.HELPER_TEST_PUB || PUB))) return json({ error: 'Not available.' }, 403);
  if (await env.RATEBOARD_KV.get(OFF)) return json({ error: 'off', off: true }, 403);
  const b = get ? {} : body(), find = async ref => (await items(env, db)).find(x => x.ref === String(ref));
  if (get && op === 'inbox') {
    const open = (await items(env, db)).filter(x => x.status === 'open'), T = await threadOf(db, open.map(x => x.ref)); await K.modReady(db);
    const ap = await all(db, "SELECT a.id, a.key, a.kind, a.n, a.text, a.ts, a.period, u.rsUser FROM mod_appeals a LEFT JOIN swap_users u ON u.key = a.key WHERE a.status='open' ORDER BY a.id LIMIT 60"), un = await all(db, "SELECT r.id, r.key, r.text, r.ts FROM unban_requests r WHERE r.status='open' ORDER BY r.id LIMIT 60"), appeals = [], unbans = [];
    for (const a of ap) appeals.push({ id: a.id, who: a.key, kind: a.kind, n: a.n, when: K.modTime(a.period), ts: Number(a.ts), text: a.text, ...(await appealFacts(db, a)) });
    for (const r of un) { const rec = await K.modRecord(db, r.key); unbans.push({ id: r.id, who: r.key, ts: Number(r.ts), text: r.text, events: rec.events.map(e => ({ kind: e.kind, n: e.n, when: e.when, reports: e.reports })), earlier: await all(db, 'SELECT status, text, ts FROM unban_requests WHERE key=? AND id<>? ORDER BY id DESC LIMIT 6', r.key, r.id) }); }
    // No email addresses: only whether one was left.
    const f = await formView(env, db);
    return json({ items: open.filter(x => !isIdea(x)).map(({ email, name, replies, chat, ...x }) => ({ ...x, mail: email ? true : undefined, thread: T.get(x.ref) || [] })), appeals, unbans, form: f, errors: (await all(db, "SELECT day, page, msg, src, n, last FROM js_errors WHERE (fixed IS NULL OR fixed='') AND last > ? ORDER BY n DESC LIMIT 40", Date.now() - 3 * 86400000).catch(() => [])) });
  }
  if (get && op === 'item') { const x = await find(url.searchParams.get('ref')); if (!x) return json({ error: 'Not found.' }, 404); const full = ['ai', 'gfx', 'pred', 'data', 'contact'].includes(x.src) ? (await K.extraItems(env, db, { admin: true, src: x.src, id: x.id }))[0] || x : x; const { email, name, ...y } = full; return json({ item: y, thread: (await threadOf(db, [x.ref])).get(x.ref) || [] }); }
  if (get && op === 'member') { await K.matchCols(db); const q = s(url.searchParams.get('key'), 60).replace(/^@/, '').toLowerCase(), u = await db.prepare('SELECT * FROM swap_users WHERE LOWER(key)=? OR LOWER(rsUser)=?').bind(q, q).first(); if (!u) return json({ error: 'Not found.' }, 404);
    const passes = parse(u.passes, []), f = s(url.searchParams.get('find'), 60).toLowerCase(), since = Date.now() - Math.min(30, Number(url.searchParams.get('days')) || 3) * 86400000, sea = {}; for (const p of passes) { const k = `${p.sport}:${p.season}${p.kind === 'team' ? ':team' : ''}`; sea[k] = (sea[k] || 0) + 1; }
    return json({ key: u.key, active: u.active, wants: parse(u.wants, []), keep: parse(u.keep, []).length, slots: u.slots, sched: parse(u.sched, null), scannedAt: u.scannedAt, autoAt: u.autoAt, confirmDay: u.confirmDay, lateOn: u.lateOn, only160: u.only160, buyOnly: u.buyOnly, b160: u.b160, s160: u.s160, packsUsed: parse(u.packsUsed, null), passes: passes.length, seasons: sea,
      found: f ? passes.filter(p => `${p.name || ''} ${p.key}`.toLowerCase().includes(f)).slice(0, 40).map(p => ({ key: p.key, name: p.name, rating: p.rating, untouchable: p.untouchable })) : undefined,
      matches: (await all(db, 'SELECT id, a, b, aGets, bGets, createdAt, dueAt, status, note, warnA, warnB, doneA, doneB, mDoneA, mDoneB, late FROM swap_matches WHERE createdAt > ? AND (a=? OR b=?) ORDER BY dueAt, id', since, u.key, u.key)).slice(-300),
      s160s: (await all(db, 'SELECT id, buyer, seller, pass, dueAt, createdAt, status, note, kind, warnS, warnB FROM swap_160 WHERE createdAt > ? AND (buyer=? OR seller=?) ORDER BY dueAt, id', since, u.key, u.key)).slice(-200) }); }
  if (get) return json({ error: 'Unknown.' }, 404);
  if (op === 'close') { const x = await find(b.ref); if (!x) return json({ error: 'Not found.' }, 404); if (x.status !== 'open') return json({ error: 'Already closed.' }, 409); if (isIdea(x)) return json({ error: 'Feature requests are Dennis\'s to answer.' }, 403); if (!['done', 'declined'].includes(b.status) || !s(b.note, 600)) return json({ error: 'Say how it ended.' }, 400);
    await K.closeItem(env, db, x, b.status); await sys(db, x.ref, b.status === 'done' ? 'Resolved' : 'Closed'); await log(db, b.status === 'done' ? 'fixed or resolved' : 'closed', x.ref, b.note); return json({ ok: true }); }   // quiet: nobody is messaged
  if (op === 'appeal' || op === 'unban') { if (typeof b.approve !== 'boolean' || !s(b.note, 600)) return json({ error: 'Say why.' }, 400);
    const open = await db.prepare(`SELECT 1 AS x FROM ${op === 'appeal' ? 'mod_appeals' : 'unban_requests'} WHERE id=? AND status='open'`).bind(Number(b.id)).first(); if (!open) return json({ error: 'Not open.' }, 409);
    const r = op === 'appeal' ? await K.decideAppeal(env, db, b.id, b.approve, '', false) : await K.decideUnban(db, { id: b.id, yes: b.approve, answer: '', note: true, dm: false }); if (r.error) return json(r, 400);
    await log(db, `${op === 'appeal' ? 'appeal' : 'unban request'} ${b.approve ? 'accepted' : 'declined'}`, op + ':' + b.id, `@${r.key}: ${s(b.note, 500)}`); return json({ ok: true }); }
  if (op === 'plans') { const v = await formView(env, db), can = new Set(v.ask.map(x => x.ref)); let n = 0; for (const p of (b.plans || []).slice(0, 100)) { if (!can.has(p.ref) || !s(p.plan, 3000)) continue; await set(db, p.ref, { plan: s(p.plan, 3000), size: ['Small', 'Medium', 'Large'].includes(p.size) ? p.size : null, pages: s(p.pages, 120) || null, watch: s(p.watch, 600) || null, planAt: Date.now() }); n++; } await log(db, 'plans written', null, `${n} feature requests`); return json({ ok: true, n }); }
  if (op === 'feature') { const f = await db.prepare('SELECT * FROM feature_form WHERE ref=?').bind(String(b.ref)).first(), x = await find(b.ref); if (!f || !x || f.choice !== 'do' || !['queued', 'building'].includes(f.state)) return json({ error: 'Dennis hasn\'t said Do it for that one.' }, 403);
    if (b.state === 'building') { await set(db, x.ref, { state: 'building' }); return json({ ok: true }); }
    if (b.state !== 'done' || !s(b.result, 600)) return json({ error: 'Say what was added.' }, 400);
    await K.closeItem(env, db, x, 'done'); await set(db, x.ref, { state: 'done', result: s(b.result, 600), doneAt: Date.now() }); await sys(db, x.ref, 'Completed'); await tell(env, db, x, 'Your feature request is done', `Your feature request "${short(x)}" has been completed.`); await log(db, 'feature added', x.ref, b.result); return json({ ok: true }); }
  // A Board report: the reported member's listings are read again now, and the site's own rules act on what Real says.
  if (op === 'recheck') { const x = await find(b.ref); if (!x || x.src !== 'board' || x.status !== 'open') return json({ error: 'Not an open Board report.' }, 404); await K.boardRecheck(env, x.id, x.target); await log(db, 'Board listings checked again', x.ref, x.detail); return json({ ok: true }); }
  // Someone sent an idea as Ask AI feedback or a message: it goes on Dennis's form under their name instead of being closed.
  if (op === 'asidea') { const x = await find(b.ref), title = s(b.title, 120); if (!x || !['ai', 'contact', 'swap', 'data'].includes(x.src) || x.status !== 'open' || !x.by || !title) return json({ error: 'Not something to move.' }, 400);
    await db.prepare("INSERT INTO features (id, ts, by_user, kind, title, detail, status) VALUES (?, ?, ?, 'feature', ?, ?, 'open')").bind('m' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), x.ts, x.by, title, s(x.detail, 1000)).run(); await K.closeItem(env, db, x, 'done'); await log(db, 'moved to the feature form', x.ref, title); return json({ ok: true }); }
  if (op === 'errfixed') { await db.prepare("UPDATE js_errors SET fixed=? WHERE page=? AND msg=? AND (fixed IS NULL OR fixed='')").bind('Claude', String(b.page || ''), String(b.msg || '')).run(); await log(db, 'page error fixed', null, `${s(b.page, 60)}: ${s(b.msg, 200)}`); return json({ ok: true }); }
  return json({ error: 'Unknown.' }, 404);
}
