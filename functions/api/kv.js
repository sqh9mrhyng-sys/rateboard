// Cloudflare Pages Function backing /api/kv.
//
// Where the board lives, and why it's split in two:
//
//   Listings and accounts are ROWS in a D1 (SQL) database, bound as
//   RATEBOARD_DB. They change constantly and from many people at once, and
//   SQL is the only thing here that can take two writes landing in the same
//   millisecond without one quietly erasing the other. Posting a listing is
//   a single INSERT ... ON CONFLICT, which either inserts or replaces that
//   one row and touches nothing else. Nobody else's listing is even read,
//   let alone rewritten.
//
//   Minimums, the keep lists and reports stay in KV, bound as RATEBOARD_KV.
//   Only the admin edits those, so there's no contention to worry about.
//
// It used to all be one JSON blob in KV that every browser read, edited and
// wrote back whole. Two people posting within the same moment meant the
// second write erased the first — at volume most listings were being lost.
/* ---- the board read is the expensive thing here ------------------------
   Assembling the board scans both tables whole — every account and every
   listing, about a thousand rows a time. D1 bills reads by the ROW, so a few
   thousand page loads a day is all it takes to hit the daily ceiling, and
   once that's gone every query fails and the board reads as empty.
   So the assembled board is cached at the edge for a few seconds. Hundreds of
   people loading the board in the same moment now cost one query instead of
   hundreds, and any write clears the cache so nobody sees their own listing
   missing right after posting it. ------------------------------------- */
import { cleanSaved } from '../../lib/look.js';
import { passStore, passCheck, linkedAccount } from '../../lib/auth.js';
import { ADMINS, newSession, endSession, isAdminRequest, sameHash, allow, clientIp,
         forbidden, newViewSession, sessionKey } from '../../lib/auth.js';
import { watchEnv } from '../../lib/dbwatch.js';

/* ---- the weekend pack data window ------------------------------------
   Every account, including any made while the window is open, can open the
   Pack data tab, and only that tab, until 4:00am Eastern on Sunday 1 November
   2026 (EST - the clocks go back at 2am that morning, so 09:00 UTC). Nothing
   has to run to end it: past `until` the board stops sending the window, and
   the page checks the clock as well. */
const PACK_GRANT = {
  before: Date.parse('2026-11-01T09:00:00Z'),   // anyone with an account before it closes
  until:  Date.parse('2026-11-01T09:00:00Z')    // 4:00am Eastern, Sun 1 Nov
};

const BOARD_CACHE_TTL = 30;      // the copy everyone is normally served (30s: a 500-person surge costs one rebuild per location every 30s)
const BOARD_STALE_TTL = 21600;   // 6h fallback, used ONLY when the database says no
// Raised from v2 when password fingerprints stopped being part of the board,
// so no cached copy that still carries them is ever served again.
const BOARD_VER = 'v3';

function boardCacheReq(origin) {
  return new Request(`${origin}/__cache/board/${BOARD_VER}`, { method: 'GET' });
}
function boardStaleReq(origin) {
  return new Request(`${origin}/__cache/board-last-good/${BOARD_VER}`, { method: 'GET' });
}

async function cacheRead(req) {
  try {
    const hit = await caches.default.match(req);
    return hit ? await hit.text() : null;
  } catch (e) { return null; }
}
async function cacheWrite(req, body, ttl) {
  try {
    await caches.default.put(req, new Response(body, {
      headers: { 'content-type': 'application/json', 'cache-control': `max-age=${ttl}` }
    }));
  } catch (e) { /* caching is an optimisation, never a requirement */ }
}

// Fresh copy if there is one, otherwise the database. If the database refuses
// — a quota, an outage — fall back to the last good copy rather than handing
// back an error, because an error here reads to everyone as "board is empty".
async function cachedBoardBody(env, origin) {
  const fresh = await cacheRead(boardCacheReq(origin));
  if (fresh) return fresh;

  let body;
  try {
    body = JSON.stringify(await readBoard(env));
  } catch (e) {
    const stale = await cacheRead(boardStaleReq(origin));
    if (stale) return stale;
    throw e;
  }

  await cacheWrite(boardCacheReq(origin), body, BOARD_CACHE_TTL);
  await cacheWrite(boardStaleReq(origin), body, BOARD_STALE_TTL);
  return body;
}

/* What each viewer gets of the board (2026-12-22, opening it to visitors): the one saved copy held every member's
   username, all user reports and who has which access, and anyone could download it. Now:
   - a visitor: the offers (no comment links), the minimum rates, and the names of people with an offer up
   - a member: the same with links, plus his own account row and his own access
   - an admin: everything, as before (the admin screens save the whole board back)
   Kept per saved copy, so a crowd costs one trim, not one each. */
let trimSrc = null, trimGuest = null, trimBase = null;
function trimmed(body) {
  if (trimSrc === body) return;
  const v = JSON.parse(body), up = new Set((v.offers || []).map(o => o.user)), users = {};
  for (const k of up) { const u = (v.users || {})[k]; if (u) users[k] = { name: u.name, ...(u.banned ? { banned: true } : {}), ...(u.lv ? { lv: u.lv } : {}) }; }
  trimBase = { v, users };
  trimGuest = JSON.stringify({ users, offers: (v.offers || []).filter(o => !(users[o.user] || {}).banned).map(({ link, ...o }) => o), reports: [], minimums: v.minimums || [], keeplist: [], house: v.house || [],
    gamedata: [], packdata: [], golfdata: [], shiftdata: [], packgrant: v.packgrant || null });
  trimSrc = body;
}
export function boardFor(body, who, admin) {
  if (admin) return body;
  trimmed(body); if (!who) return trimGuest;
  const { v, users } = trimBase, me = String(who).toLowerCase(), own = l => (l || []).filter(x => String(x).toLowerCase() === me);
  return JSON.stringify({ users: v.users && v.users[me] ? { ...users, [me]: v.users[me] } : users, offers: v.offers || [], reports: [], minimums: v.minimums || [], keeplist: v.keeplist || [], house: v.house || [],
    gamedata: own(v.gamedata), packdata: own(v.packdata), golfdata: own(v.golfdata), shiftdata: own(v.shiftdata), packgrant: v.packgrant || null });
}

// Only the short-lived copy is dropped on a write. The last-good fallback is
// left alone on purpose — it is the thing that keeps the board readable.
async function bustBoard(origin) {
  try { await caches.default.delete(boardCacheReq(origin)); } catch (e) {}
}

const KV_KEY = 'ratebrd_market_v1';
const ALLOWED_KEYS = new Set([KV_KEY]);
const MAX_VALUE_BYTES = 8_000_000;
const MAX_OFFERS = 20_000;
const FC_SEASONS = ['2025-26', '2026-27'];
/* Every sport on one board, old seasons too (Dennis, 2026-11-27). Season labels as members see them; the first is
   the one being played. FC keeps storing its label always; other sports store one only for an older season. */
const BOARD_SEASONS = { CFB: ['2026', '2025', '2024', '2023'], NFL: ['2026', '2025', '2024', '2023'], NBA: ['2026-27', '2025-26', '2024-25', '2023-24', '2022-23'],
  CBB: ['2026-27', '2025-26', '2024-25', '2023-24'], NHL: ['2026-27', '2025-26', '2024-25', '2023-24'], FC: ['2026-27', '2025-26'], UFC: [],
  MLB: ['2026', '2025', '2024', '2023', '2022'], WNBA: ['2026', '2025', '2024'], GOLF: ['2026', '2025', '2024', '2023', '2022', '2021', '2020', '2019', '2018', '2017', '2016', '2015', '2014'] };
let seasonColOk = false, goalColOk = false;

/* ---- backups ----------------------------------------------------------
   These live in D1 alongside the listings, NOT in KV. They used to be KV
   writes, which put them on the same daily write budget as everything else
   using KV; when that budget ran out the backups stopped for three hours and
   said nothing, because they run in the background where a throw is silent.
   D1 has no such ceiling, and saveSnapshot now RETURNS its failure so the
   admin screen can show when the last good backup was taken. ------------- */
const DATA_REPORTS_DDL = `CREATE TABLE IF NOT EXISTS data_reports (
  id TEXT PRIMARY KEY, ts INTEGER NOT NULL, by_user TEXT NOT NULL, sport TEXT,
  player TEXT NOT NULL, field TEXT NOT NULL, value TEXT, note TEXT,
  status TEXT NOT NULL DEFAULT 'open')`;

// Two things the board never recorded: how many different people opened it on a
// given day, and how many messages were copied. New users, listings, reports
// and feature requests all carry their own timestamps already, so they need no
// counter - these two have nowhere else to come from. One row per person per
// day for opens (so a refresh does not count twice), one running total a day
// for copies. Nothing here identifies what was copied.
const COUNTS_DDL = `CREATE TABLE IF NOT EXISTS daily_counts (
  day TEXT NOT NULL, metric TEXT NOT NULL, who TEXT NOT NULL DEFAULT '',
  n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, metric, who))`;

// The day a count belongs to, in Eastern time, so a digest covering "yesterday"
// means the same thing to the board as it does to the person reading it.
function etDay(ts) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date(ts == null ? Date.now() : ts));
}

// Feature requests from members. Same shape of problem as a data report - a
// burst of them must not overwrite one another - so they get their own table
// rather than a slot in the board blob. Status is open, done or declined.
const FEATURES_DDL = `CREATE TABLE IF NOT EXISTS features (
  id TEXT PRIMARY KEY, ts INTEGER NOT NULL, by_user TEXT NOT NULL, kind TEXT,
  title TEXT NOT NULL, detail TEXT, status TEXT NOT NULL DEFAULT 'open')`;
// One person cannot fill the queue on their own.
const MAX_OPEN_PER_USER = 12;

const SNAP_BUCKET_MS = 30 * 60 * 1000;
const SNAP_KEEP = 24;                    // rolling slots — 12 hours' worth
const SNAP_DDL = `CREATE TABLE IF NOT EXISTS snapshots (
  id TEXT PRIMARY KEY, ts INTEGER NOT NULL, users INTEGER NOT NULL,
  offers INTEGER NOT NULL, minimums INTEGER NOT NULL, keeplist INTEGER NOT NULL,
  body TEXT NOT NULL)`;

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status, headers: { 'content-type': 'application/json' }
  });
}

// Same name-flattening the page uses, so "replace my own listing" behaves the
// way it does in the browser.
const ODD = { 'Æ':'AE','æ':'ae','Œ':'OE','œ':'oe','ß':'ss','Ø':'O','ø':'o','Ł':'L','ł':'l',
  'Đ':'D','đ':'d','Ð':'D','ð':'d','Þ':'Th','þ':'th','İ':'I','ı':'i' };
function norm(s) {
  return String(s == null ? '' : s)
    .replace(/[ÆæŒœßØøŁłĐđÐðÞþİı]/g, c => ODD[c] || c)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\b(jr|sr|ii|iii|iv)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const str = (v, max) => typeof v === 'string' && v.length <= max ? v : null;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---- the KV half: admin lists ---- */
async function readSide(env) {
  const raw = await env.RATEBOARD_KV.get(KV_KEY);
  let m = null;
  if (raw) { try { m = JSON.parse(raw); } catch (e) { m = null; } }
  if (!m || typeof m !== 'object') m = {};
  return Object.assign({ reports: m.reports || [], minimums: m.minimums || [], keeplist: m.keeplist || [],
           house: m.house || [] }, grantLists(m));
}

/* Pack data's own page (2026-11-09): may this account open it? */
export async function packAllowed(env, who) {
  if (!who) return false;
  const side = await readSide(env), w = String(who).toLowerCase();
  return (side.packdata || []).includes(w) || (Date.now() < PACK_GRANT.until);
}

/* ---- who can open which part of game data --------------------------------
   Each part is granted on its own now: gamedata (by player and every game),
   packdata, golfdata, and shiftdata (rax shift and historical together).
   Before this, a game data grant opened every tab, so until the admin first
   changes a grant those people keep all of them. */
const GRANT_LISTS = ['gamedata', 'packdata', 'golfdata', 'shiftdata'];
function grantLists(m) {
  const lc = a => [...new Set((a || []).map(x => String(x).toLowerCase()))];
  if (m.grantsV2) return { gamedata: lc(m.gamedata), packdata: lc(m.packdata), golfdata: lc(m.golfdata), shiftdata: lc(m.shiftdata), grantsV2: true };
  const g = lc(m.gamedata);
  return { gamedata: g, packdata: lc((m.packdata || []).concat(g)), golfdata: g.slice(), shiftdata: g.slice(), grantsV2: false };
}

/* ---- assemble the board in the shape the page already expects ---- */
async function readBoard(env, includeHashes) {
  const side = await readSide(env);
  const [offersRes, usersRes] = await Promise.all([
    env.RATEBOARD_DB.prepare(
      'SELECT id, user, sport, player, rate, link, ts, season, goal, goal_name FROM offers').all().catch(async () => {
        // The FC season and goal columns are new; add them once and read again.
        for (const c of ['season TEXT', 'goal INTEGER', 'goal_name TEXT']) { try { await env.RATEBOARD_DB.prepare('ALTER TABLE offers ADD COLUMN ' + c).run(); } catch (e) {} }
        return env.RATEBOARD_DB.prepare('SELECT id, user, sport, player, rate, link, ts, season, goal, goal_name FROM offers').all();
      }),
    env.RATEBOARD_DB.prepare(
      'SELECT key, name, hash, created, banned FROM users').all()
  ]);
  // A linked Real username (raxacademy.app/username, proven by a bio code) is the name everyone sees (Dennis, 2026-11-30).
  let rsn = {}; if (!includeHashes) { try { for (const r of (((await env.RATEBOARD_DB.prepare("SELECT key, rsName FROM users WHERE rsName IS NOT NULL AND rsName <> ''").all()).results) || [])) rsn[r.key] = r.rsName; } catch (e) {} }
  const users = {};
  for (const u of (usersRes.results || [])) {
    users[u.key] = includeHashes
      ? { name: u.name, hash: u.hash, created: u.created, banned: !!u.banned }
      // What everyone downloads. A password fingerprint is never in it: only
      // whether one is set, which is what the page needs to spot a reset.
      : { name: rsn[u.key] || u.name, hasPass: !!u.hash, created: u.created, banned: !!u.banned };
  }
  // Swap trust levels (Trusted / Vet), only from the swaps cache — never built here.
  try {
    const t = JSON.parse((await env.RATEBOARD_KV.get('swap_trust_v5')) || 'null');
    for (const [k, v] of Object.entries((t && t.m) || {})) if (users[k] && v && v.lv && v.lv !== 'new') users[k].lv = v.lv;
  } catch (e) {}
  const now = Date.now();
  return {
    users,
    offers: (offersRes.results || []).map(o => ({
      id: o.id, user: o.user, sport: o.sport, player: o.player,
      rate: o.rate, link: o.link || '', ts: o.ts, ...(o.season ? { season: o.season } : {}), ...(o.goal ? { goal: o.goal, goalName: o.goal_name || null } : {})
    })),
    reports: side.reports, minimums: side.minimums, keeplist: side.keeplist, house: side.house,
    gamedata: side.gamedata, packdata: side.packdata, golfdata: side.golfdata, shiftdata: side.shiftdata,
    packgrant: now < PACK_GRANT.until ? { before: PACK_GRANT.before, until: PACK_GRANT.until } : null
  };
}

/* ---- the edits, each one a single atomic statement ---- */
async function applyOp(env, body) {
  const op = body.op;
  const db = env.RATEBOARD_DB;

  if (op === 'signup') {
    const key = str(body.key, 60), name = str(body.name, 60), hash = str(body.hash, 200);
    if (!key || !hash) return 'bad signup';
    // Never overwrite an existing account, even if two signups race.
    await db.prepare(
      `INSERT INTO users (key, name, hash, created, banned) VALUES (?, ?, ?, ?, 0)
       ON CONFLICT(key) DO NOTHING`
    ).bind(key, name || key, await passStore(hash), Date.now()).run();
    return null;
  }

  if (op === 'addOffer') {
    const o = body.offer || {};
    const user = str(o.user, 60), player = str(o.player, 80), sport = str(o.sport, 8);
    // Taken off posting from the admin inbox.
    try { await db.prepare('CREATE TABLE IF NOT EXISTS restricted (key TEXT PRIMARY KEY, at INTEGER, why TEXT)').run();
      if (user && await db.prepare('SELECT 1 AS x FROM restricted WHERE LOWER(key)=?').bind(user.toLowerCase()).first()) return "Your account was taken off posting buy offers after a report about you. If you think that's wrong, tap Report at the top of the board and pick \"A problem\" to ask Dennis."; } catch (e) {}
    const rate = Number(o.rate), link = str(o.link, 300) || '';
    // FC cards differ by season (e.g. the MLS sprint is still 2025-26).
    const SL = BOARD_SEASONS[sport] || [], s0 = String(o.season || '');
    const season = sport === 'FC' ? (FC_SEASONS.includes(s0) ? s0 : null) : (SL.includes(s0) && s0 !== SL[0] ? s0 : null);
    if (!user || !player || !sport || !(rate > 0)) return 'bad offer';
    // Goal rating (2026-11-27): the rarity they're grinding to - required; the listing comes down once they're there.
    const goal = Math.round(Number(o.goal)), goalName = str(o.goalName, 30);
    if (!(goal >= 10 && goal <= 40000)) return 'pick your goal rarity';
    if (!goalColOk) { for (const c of ['goal INTEGER', 'goal_name TEXT']) { try { await db.prepare('ALTER TABLE offers ADD COLUMN ' + c).run(); } catch (e) {} } goalColOk = true; }

    const count = await db.prepare('SELECT COUNT(*) AS n FROM offers').first();
    if (count && count.n >= MAX_OFFERS) return 'board is full';

    if (!seasonColOk) { try { await db.prepare('ALTER TABLE offers ADD COLUMN season TEXT').run(); } catch (e) {} seasonColOk = true; }
    // A season-tagged FC post replaces this person's old untagged one.
    if (season && sport === 'FC') await db.prepare("DELETE FROM offers WHERE user=? AND sport='FC' AND player_key=?").bind(user, norm(player)).run();
    // One statement: adds this listing, or updates this person's existing one
    // for the same player. No other row is read or touched, so it can't
    // collide with anyone else posting at the same moment.
    await db.prepare(
      `INSERT INTO offers (id, user, sport, player, player_key, rate, link, ts, season, goal, goal_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user, sport, player_key)
       DO UPDATE SET rate = excluded.rate, player = excluded.player,
                     link = excluded.link, ts = excluded.ts, season = excluded.season, goal = excluded.goal, goal_name = excluded.goal_name`
    ).bind(str(o.id, 40) || uid(), user, sport, player, norm(player) + (season ? '|' + season : ''), rate, link, Date.now(), season, goal, goalName || null).run();
    return null;
  }

  if (op === 'updateOffer') {
    const id = str(body.id, 40);
    if (!id) return 'bad id';
    const owner = str(body.user, 60);
    const rate = Number(body.rate);
    const link = str(body.link, 300);
    const res = owner
      ? await db.prepare('UPDATE offers SET rate=?, link=?, ts=? WHERE id=? AND user=?')
          .bind(rate > 0 ? rate : 0, link || '', Date.now(), id, owner).run()
      : await db.prepare('UPDATE offers SET rate=?, link=?, ts=? WHERE id=?')
          .bind(rate > 0 ? rate : 0, link || '', Date.now(), id).run();
    if (!res.meta || !res.meta.changes) return 'listing not found';
    return null;
  }

  if (op === 'removeOffer') {
    const id = str(body.id, 40);
    if (!id) return 'bad id';
    const owner = str(body.user, 60);
    if (owner) await db.prepare('DELETE FROM offers WHERE id=? AND user=?').bind(id, owner).run();
    else await db.prepare('DELETE FROM offers WHERE id=?').bind(id).run();
    return null;
  }

  // Admin: close a report one member made about another.
  if (op === 'closeUserReport') {
    const id = str(body.id, 40);
    if (!id) return 'bad id';
    const raw = await env.RATEBOARD_KV.get(KV_KEY);
    let m = {}; try { m = JSON.parse(raw || '{}') || {}; } catch (e) { m = {}; }
    const r = (m.reports || []).find(x => x.id === id);
    if (!r) return 'report not found';
    r.status = 'closed';
    await env.RATEBOARD_KV.put(KV_KEY, JSON.stringify(m));
    return null;
  }

  // Admin: give or take one part of game data from one account.
  if (op === 'setGrant') {
    const list = String(body.list || ''), key = (str(body.key, 60) || '').toLowerCase();
    if (!GRANT_LISTS.includes(list) || !key) return 'bad grant';
    const raw = await env.RATEBOARD_KV.get(KV_KEY);
    let m = {}; try { m = JSON.parse(raw || '{}') || {}; } catch (e) { m = {}; }
    Object.assign(m, grantLists(m), { grantsV2: true });
    m[list] = m[list].filter(k => k !== key);
    if (body.on) m[list].push(key);
    await env.RATEBOARD_KV.put(KV_KEY, JSON.stringify(m));
    return null;
  }

  // Admin: delete or restore an account. Deleting also clears their listings.
  if (op === 'setBanned') {
    const key = str(body.key, 60);
    if (!key) return 'bad user';
    const banned = body.banned ? 1 : 0;
    await db.prepare('UPDATE users SET banned=? WHERE key=?').bind(banned, key).run();
    if (banned) await db.prepare('DELETE FROM offers WHERE user=?').bind(key).run();
    return null;
  }

  // Admin: clear someone's password so the next password they type becomes
  // their new one. Listings are deliberately left alone.
  if (op === 'resetPass') {
    const key = str(body.key, 60);
    if (!key) return 'bad user';
    const res = await db.prepare("UPDATE users SET hash='' WHERE key=?").bind(key).run();
    if (!res.meta || !res.meta.changes) return 'no such account';
    return null;
  }

  // Claim a reset account. The WHERE clause is the whole security of this:
  // it can only ever set a password on an account an admin already cleared,
  // so it can't be used to take over a normal account.
  if (op === 'setPass') {
    const key = str(body.key, 60), hash = str(body.hash, 200);
    if (!key || !hash) return 'bad reset';
    const res = await db.prepare(
      "UPDATE users SET hash=? WHERE key=? AND (hash='' OR hash IS NULL)"
    ).bind(await passStore(hash), key).run();
    if (!res.meta || !res.meta.changes) return 'that account is not awaiting a reset';
    return null;
  }

  // Someone flags a wrong figure (age, minimum, earnings, status...). Kept in
  // the database so a burst of reports can't overwrite one another.
  if (op === 'dataReport') {
    const by = str(body.by, 60), player = str(body.player, 80), field = str(body.field, 20);
    if (!by || !player || !field) return 'bad report';
    await db.prepare(DATA_REPORTS_DDL).run();
    await db.prepare(
      `INSERT INTO data_reports (id, ts, by_user, sport, player, field, value, note, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open')`
    ).bind(uid(), Date.now(), by, str(body.sport, 8) || '', player, field,
           str(body.value, 60) || '', str(body.note, 300) || '').run();
    return null;
  }

  if (op === 'resolveDataReport') {
    const id = str(body.id, 40), status = body.status === 'fixed' ? 'fixed' : 'dismissed';
    if (!id) return 'bad id';
    await db.prepare(DATA_REPORTS_DDL).run();
    await db.prepare('UPDATE data_reports SET status=? WHERE id=?').bind(status, id).run();
    return null;
  }

  // A member asks for something. Title is required, detail optional; the board
  // owner reads these on the admin screen and closes them out.
  if (op === 'featureRequest') {
    const by = str(body.by, 60), title = str(body.title, 120);
    if (!by || !title) return 'bad request';
    await db.prepare(FEATURES_DDL).run();
    const mine = await db.prepare(
      `SELECT COUNT(*) AS n FROM features WHERE by_user=? AND status='open'`).bind(by).first();
    if (mine && Number(mine.n) >= MAX_OPEN_PER_USER) return 'you already have a lot of open requests';
    await db.prepare(
      `INSERT INTO features (id, ts, by_user, kind, title, detail, status)
       VALUES (?, ?, ?, ?, ?, ?, 'open')`
    ).bind(uid(), Date.now(), by, str(body.kind, 20) || '', title,
           str(body.detail, 1000) || '').run();
    return null;
  }

  // One ping per person per day for 'open', one tick per copied message.
  if (op === 'track') {
    const kind = str(body.kind, 10);
    if (kind !== 'open' && kind !== 'copy') return 'bad kind';
    const day = etDay();
    await db.prepare(COUNTS_DDL).run();
    if (kind === 'open') {
      const who = str(body.by, 60);
      if (!who) return null;                       // signed out: nothing to count
      await db.prepare(
        `INSERT INTO daily_counts (day, metric, who, n) VALUES (?, 'open', ?, 1)
         ON CONFLICT(day, metric, who) DO NOTHING`).bind(day, who.toLowerCase()).run();
    } else {
      await db.prepare(
        `INSERT INTO daily_counts (day, metric, who, n) VALUES (?, 'copy', '', 1)
         ON CONFLICT(day, metric, who) DO UPDATE SET n = n + 1`).bind(day).run();
    }
    return null;
  }

  if (op === 'resolveFeature') {
    const id = str(body.id, 40), status = body.status === 'done' ? 'done' : 'declined';
    if (!id) return 'bad id';
    await db.prepare(FEATURES_DDL).run();
    await db.prepare('UPDATE features SET status=? WHERE id=?').bind(status, id).run();
    return null;
  }

  // One-time move of the old blob into the database.
  if (op === 'import') {
    const users = body.users || {}, offers = body.offers || [];
    const stmts = [];
    for (const [key, u] of Object.entries(users)) {
      if (!key || !u || !u.hash) continue;
      stmts.push(db.prepare(
        `INSERT INTO users (key, name, hash, created, banned) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(key) DO NOTHING`
      ).bind(key, u.name || key, u.hash, u.created || Date.now(), u.banned ? 1 : 0));
    }
    for (const o of offers) {
      if (!o || !o.user || !o.player || !o.sport) continue;
      stmts.push(db.prepare(
        `INSERT INTO offers (id, user, sport, player, player_key, rate, link, ts)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user, sport, player_key) DO NOTHING`
      ).bind(o.id || uid(), o.user, o.sport, o.player, norm(o.player),
             Number(o.rate) || 0, o.link || '', o.ts || Date.now()));
    }
    if (stmts.length) await db.batch(stmts);
    return null;
  }

  return 'unknown op';
}

/* ---- backups of the assembled board ---- */
async function writeSnap(db, id, board) {
  await db.prepare(
    `INSERT INTO snapshots (id, ts, users, offers, minimums, keeplist, body)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET ts=excluded.ts, users=excluded.users,
       offers=excluded.offers, minimums=excluded.minimums,
       keeplist=excluded.keeplist, body=excluded.body`
  ).bind(id, Date.now(), Object.keys(board.users).length, board.offers.length,
         board.minimums.length, board.keeplist.length, JSON.stringify(board)).run();
}

// Returns {ok:true} or {ok:false, why}. A backup failing still must never
// break a real write — but it must not vanish either, so callers can see it.
async function saveSnapshot(env, force) {
  const db = env.RATEBOARD_DB;
  if (!db) return { ok: false, why: 'no database binding' };
  try {
    await db.prepare(SNAP_DDL).run();

    const bucket = Math.floor(Date.now() / SNAP_BUCKET_MS);
    const id = String(bucket);
    if (!force) {
      const seen = await db.prepare('SELECT id FROM snapshots WHERE id = ?').bind(id).first();
      if (seen) return { ok: true, skipped: 'already taken this half hour' };
    }

    const board = await readBoard(env, true);
    const users = Object.keys(board.users).length;
    // Never let an empty or broken read overwrite a real backup.
    if (!users) return { ok: false, why: 'board read came back empty' };

    await writeSnap(db, id, board);

    // The protected copy is only replaced while the board still looks whole,
    // so a bad day can't quietly erase the last good state.
    const prev = await db.prepare('SELECT users FROM snapshots WHERE id = ?').bind('safe').first();
    if (!prev || users >= Math.floor(prev.users * 0.8)) await writeSnap(db, 'safe', board);

    await db.prepare(
      `DELETE FROM snapshots WHERE id <> 'safe' AND id NOT IN (
         SELECT id FROM snapshots WHERE id <> 'safe' ORDER BY ts DESC LIMIT ?)`
    ).bind(SNAP_KEEP).run();

    return { ok: true, id, users, offers: board.offers.length };
  } catch (e) {
    return { ok: false, why: String((e && e.message) || e) };
  }
}

export async function onRequestGet({ request, env, waitUntil }) {
  env = watchEnv(env, request, waitUntil);
  const url = new URL(request.url);

  // Everything except reading the board itself is for the admin screen:
  // reports, counters, feature requests and the backups (which still hold
  // password fingerprints, so they must never be public).
  const adminRead = ['datareports', 'counts', 'features', 'snap', 'export']
    .some(k => url.searchParams.get(k) != null) || url.searchParams.get('raw') === '1';
  if (adminRead && !(await isAdminRequest(env, request))) return forbidden();

  // Open data-correction reports, newest first, for the admin screen.
  if (url.searchParams.get('datareports') != null) {
    try {
      const db = env.RATEBOARD_DB;
      await db.prepare(DATA_REPORTS_DDL).run();
      const rows = await db.prepare(
        `SELECT id, ts, by_user, sport, player, field, value, note FROM data_reports
         WHERE status='open' ORDER BY ts DESC LIMIT 300`).all();
      return json({ reports: rows.results || [] });
    } catch (e) {
      return json({ error: 'could not read data reports', detail: String((e && e.message) || e) }, 503);
    }
  }

  // The two counters for one Eastern day, for the admin digest.
  if (url.searchParams.get('counts') != null) {
    const day = (url.searchParams.get('counts') || '').slice(0, 10) || etDay();
    try {
      const db = env.RATEBOARD_DB;
      await db.prepare(COUNTS_DDL).run();
      const opens = await db.prepare(
        `SELECT COUNT(*) AS n FROM daily_counts WHERE day=? AND metric='open'`).bind(day).first();
      const copies = await db.prepare(
        `SELECT COALESCE(SUM(n), 0) AS n FROM daily_counts WHERE day=? AND metric='copy'`).bind(day).first();
      return json({ day, opens: Number((opens && opens.n) || 0), copies: Number((copies && copies.n) || 0) });
    } catch (e) {
      return json({ error: 'could not read counts', detail: String((e && e.message) || e) }, 503);
    }
  }

  // Open feature requests, newest first, for the admin screen.
  if (url.searchParams.get('features') != null) {
    try {
      const db = env.RATEBOARD_DB;
      await db.prepare(FEATURES_DDL).run();
      const rows = await db.prepare(
        `SELECT id, ts, by_user, kind, title, detail FROM features
         WHERE status='open' ORDER BY ts DESC LIMIT 300`).all();
      return json({ requests: rows.results || [] });
    } catch (e) {
      return json({ error: 'could not read feature requests', detail: String((e && e.message) || e) }, 503);
    }
  }

  /* Admin: everything that can't be collected again, in one file - accounts,
     offers, reports, requests, the admin lists, and every access grant and
     Swaps record. Game logs, plays and market listings are left out: they're
     large and can be pulled from Real again (and D1 keeps 30 days of its own
     restore points). Holds password fingerprints, so keep the file private. */
  if (url.searchParams.get('export') != null) {
    const db = env.RATEBOARD_DB;
    const out = { exportedAt: new Date().toISOString(), board: null, tables: {}, missing: [] };
    try { out.board = JSON.parse((await env.RATEBOARD_KV.get(KV_KEY)) || 'null'); } catch (e) { out.missing.push('board kv'); }
    const T = ['users', 'offers', 'data_reports', 'features', 'daily_counts', 'market_access', 'market_favs',
               'swap_users', 'swap_access', 'otd_access', 'swap_dm', 'swap_matches'];
    for (const t of T) {
      try { out.tables[t] = (await db.prepare(`SELECT * FROM ${t}`).all()).results || []; }
      catch (e) { out.missing.push(t); }
    }
    return new Response(JSON.stringify(out), { headers: {
      'content-type': 'application/json',
      'content-disposition': `attachment; filename="rateboard-backup-${out.exportedAt.slice(0, 10)}.json"` } });
  }

  const snap = url.searchParams.get('snap');
  if (snap != null) {
    const db = env.RATEBOARD_DB;
    if (!db) return json({ error: 'no database binding' }, 503);

    // Take one on demand, so a backup is never more than a click away.
    if (snap === 'save') return json(await saveSnapshot(env, true));

    // Everything below talks to the database, and the database can refuse —
    // a quota, a hiccup. Report that as JSON instead of throwing, which
    // Cloudflare turns into an opaque 1101 error page.
    try {
      try { await db.prepare(SNAP_DDL).run(); } catch (e) {}

      if (snap === 'list') {
        const rows = await db.prepare(
          `SELECT id, ts, users, offers, minimums, keeplist FROM snapshots ORDER BY ts DESC`
        ).all();
        const snapshots = (rows.results || []).map(r => ({
          slot: r.id, takenAt: new Date(r.ts).toISOString(),
          ageMinutes: Math.round((Date.now() - r.ts) / 60000),
          users: r.users, offers: r.offers, minimums: r.minimums, keeplist: r.keeplist
        }));
        return json({ snapshots, newest: snapshots[0] || null });
      }

      if (!/^(safe|\d{1,12})$/.test(snap)) return json({ error: 'bad snapshot' }, 400);
      const row = await db.prepare('SELECT * FROM snapshots WHERE id = ?').bind(snap).first();
      if (!row) return json({ error: 'no such snapshot' }, 404);
      return json({ bucket: row.id, ts: row.ts, users: row.users, offers: row.offers,
        minimums: row.minimums, keeplist: row.keeplist, value: row.body });
    } catch (e) {
      return json({ error: 'could not read backups', detail: String((e && e.message) || e) }, 503);
    }
  }

  const key = url.searchParams.get('key');
  if (!key || !ALLOWED_KEYS.has(key)) return json({ error: 'unknown key' }, 400);

  // Reads the stored KV blob as-is rather than the assembled board. Only used
  // to lift the pre-database listings and accounts across during the move.
  if (url.searchParams.get('raw') === '1') {
    return json({ value: await env.RATEBOARD_KV.get(KV_KEY) });
  }

  try {
    const body = await cachedBoardBody(env, url.origin), who = await sessionKey(env, request);
    const r = json({ value: boardFor(body, who, !!who && ADMINS.includes(String(who).toLowerCase())) }); r.headers.set('cache-control', 'no-store'); return r;
  } catch (e) {
    // Say WHY. A generic failure here is what made a quota look like an outage.
    return json({ error: 'could not read the board', detail: String((e && e.message) || e) }, 503);
  }
}

export async function onRequestPost({ request, env, waitUntil }) {
  env = watchEnv(env, request, waitUntil);
  const later = waitUntil ? (p) => waitUntil(p) : async (p) => { await p; };
  const origin = new URL(request.url).origin;
  let body;
  try { body = await request.json(); }
  catch (e) { return json({ error: 'bad json' }, 400); }

  const ip = clientIp(request);

  // Password sign-in, checked here rather than in the page. Creates the
  // account if the name is new, sets the password if an admin reset it, and
  // either way hands back a session token.
  if (body && body.op === 'auth') {
    if (!(await allow(origin, 'auth-ip:' + ip, 60, 300))) {
      return json({ error: 'Too many sign-in attempts. Wait a few minutes and try again.' }, 429);
    }
    let key = str(body.key, 60); const name = str(body.name, 60), hash = str(body.hash, 200);
    if (!key || key.length < 2 || !hash) return json({ error: 'bad sign-in' }, 400);
    if (!(await allow(origin, 'auth-key:' + key, 10, 300))) {
      return json({ error: 'Too many attempts for that username. Wait a few minutes.' }, 429);
    }
    try {
      const db = env.RATEBOARD_DB;
      let u = await db.prepare('SELECT key, name, hash, banned FROM users WHERE key=?').bind(key).first();
      /* Also by the linked Real username, the name the site shows (2026-12-24). With an account under each, the password
         says which; a reset one takes the new password only when neither matches. */
      const ln = await linkedAccount(db, key);
      if (ln) { const fits = async x => !!(x && !x.banned && x.hash && await passCheck(x.hash, hash));
        if (!u || await fits(ln) || (!ln.hash && !ln.banned && !(await fits(u)))) { u = ln; key = ln.key; } }
      let created = false, reset = false;
      if (!u) {
        if (!(await allow(origin, 'signup-ip:' + ip, 20, 3600))) {
          return json({ error: 'Too many new accounts from here. Try again later.' }, 429);
        }
        await db.prepare(
          `INSERT INTO users (key, name, hash, created, banned) VALUES (?, ?, ?, ?, 0)
           ON CONFLICT(key) DO NOTHING`).bind(key, name || key, await passStore(hash), Date.now()).run();
        const now = await db.prepare('SELECT hash FROM users WHERE key=?').bind(key).first();
        if (!now || !(await passCheck(now.hash, hash))) return json({ error: 'Wrong password for that username.' }, 401);
        created = true;
      } else if (u.banned) {
        return json({ error: 'This account has been removed from the board.' }, 403);
      } else if (!u.hash) {
        const res = await db.prepare(
          "UPDATE users SET hash=? WHERE key=? AND (hash='' OR hash IS NULL)").bind(await passStore(hash), key).run();
        if (!res.meta || !res.meta.changes) return json({ error: 'Could not set that password. Try again.' }, 409);
        reset = true;
      } else if (!(await passCheck(u.hash, hash))) {
        return json({ error: 'Wrong password for that username.' }, 401);
      } else if (!String(u.hash).startsWith('p2$')) {
        // An old stored value: converted now (the background job does the rest).
        try { await db.prepare('UPDATE users SET hash=? WHERE key=? AND hash=?').bind(await passStore(hash), key, u.hash).run(); } catch (e) {}
      }
      const token = await newSession(env, key);
      if (created) await bustBoard(origin);
      let shown = null; try { const r0 = await db.prepare('SELECT rsName FROM users WHERE key=?').bind(key).first(); shown = r0 && r0.rsName; } catch (e) {}
      return json({ ok: true, token, key, name: shown || (u && u.name) || name || key,
                    admin: ADMINS.includes(key), created, reset });
    } catch (e) {
      return json({ error: 'could not sign in: ' + (e && e.message || e) }, 503);
    }
  }

  // Admin: open a member's account to see it as they do, look-only (2026-11-10).
  if (body && body.op === 'viewAs') {
    if (!(await isAdminRequest(env, request))) return forbidden();
    const key = str(body.key, 60).toLowerCase();
    if (!key) return json({ error: 'Which account?' }, 400);
    if (ADMINS.includes(key)) return json({ error: "That's an admin account." }, 400);
    const u = await env.RATEBOARD_DB.prepare('SELECT key, name, banned FROM users WHERE lower(key)=?').bind(key).first();
    if (!u) return json({ error: 'No account by that name.' }, 404);
    if (u.banned) return json({ error: 'That account is removed from the site - unban it to look.' }, 400);
    const admin = await sessionKey(env, request);
    const token = await newViewSession(env, u.key, admin);
    return json({ ok: true, token, key: u.key, name: u.name || u.key });
  }

  /* Report a user and Request a feature from their own pages (Dennis, 2026-11-16), signed in. Reports
     land in the board's report list for the admin screen; a member whose reporting was turned off
     can't send one. */
  if (body && (body.op === 'userReport' || body.op === 'featureRequest2')) {
    const me = await sessionKey(env, request);
    if (!me) return json({ error: 'Sign in first.' }, 401);
    if (!(await allow(origin, 'rep:' + me, 10, 3600))) return json({ error: 'That is a lot of sends - try again later.' }, 429);
    try {
      if (body.op === 'featureRequest2') { const err = await applyOp(env, { ...body, op: 'featureRequest', by: me }); if (err) return json({ error: err }, 400); return json({ ok: true }); }
      let blocked = {}; try { blocked = JSON.parse((await env.RATEBOARD_KV.get('report_block_v1')) || '{}') || {}; } catch (e) {}
      if (blocked[String(me).toLowerCase()]) return json({ error: 'Your ability to send reports has been turned off.' }, 403);
      const target = str(body.target, 60), reason = str(body.reason, 1000);
      if (!target || target.length < 2 || !reason || reason.length < 3) return json({ error: 'Add a username and what happened.' }, 400);
      const raw = await env.RATEBOARD_KV.get(KV_KEY); let m = {}; try { m = JSON.parse(raw || '{}') || {}; } catch (e) { m = {}; }
      const rid = uid(); m.reports = m.reports || []; m.reports.push({ id: rid, by: me, target: target.replace(/^@/, ''), reason, ts: Date.now(), status: 'open' });
      await env.RATEBOARD_KV.put(KV_KEY, JSON.stringify(m)); await bustBoard(origin);
      // The reported member's listings get their comments checked within a minute (board auto-moderation).
      try { const q = JSON.parse((await env.RATEBOARD_KV.get('automod_q')) || '[]') || []; q.push({ id: rid, target: target.replace(/^@/, ''), at: Date.now() }); await env.RATEBOARD_KV.put('automod_q', JSON.stringify(q.slice(-50))); } catch (e) {}
      return json({ ok: true });
    } catch (e) { return json({ error: 'Could not send: ' + (e && e.message || e) }, 503); }
  }
  /* Look settings per account (Dennis, 2026-11-16): theme, hidden Home boxes, compact Home. */
  if (body && body.op === 'uiPrefs') {
    const me = await sessionKey(env, request);
    if (!me) return json({ error: 'Sign in first.' }, 401);
    const K = 'ui_prefs_v1_' + String(me).toLowerCase();
    let p = {}; try { p = JSON.parse((await env.RATEBOARD_KV.get(K)) || '{}') || {}; } catch (e) {}
    if (body.set && typeof body.set === 'object') {
      const s0 = body.set;
      if (typeof s0.theme === 'string') p.theme = s0.theme.slice(0, 20);
      if (Array.isArray(s0.hidden)) p.hidden = s0.hidden.filter(x => typeof x === 'string').slice(0, 40).map(x => x.slice(0, 40));
      if (Array.isArray(s0.navHidden)) p.navHidden = s0.navHidden.filter(x => typeof x === 'string' && x !== '/').slice(0, 40).map(x => x.slice(0, 40));
      if (Array.isArray(s0.navOrder)) p.navOrder = s0.navOrder.filter(x => typeof x === 'string').slice(0, 40).map(x => x.slice(0, 40));
      if (Array.isArray(s0.hideReps)) p.hideReps = s0.hideReps.filter(x => typeof x === 'string').slice(-300).map(x => x.slice(0, 60));
      if (Array.isArray(s0.mine)) p.mine = s0.mine.filter(x => typeof x === 'string').slice(0, 150).map(x => x.slice(0, 80));   // Your account shortcuts (2026-12-14)
      if (s0.compact != null) p.compact = !!s0.compact; if (s0.short != null) p.short = !!s0.short; if (s0.still != null) p.still = !!s0.still; if (s0.phoneMove != null) p.phoneMove = !!s0.phoneMove;   // moving background off (2026-12-17)
      /* Background clouds (2026-12-18, Misc > Background): a member's own clouds, texture and speed; null = default. */
      if (s0.clouds === null) delete p.clouds;
      else if (s0.clouds && typeof s0.clouds === 'object') { const cl = (a, lo, hi, d) => { const n = Number(a); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
        const list = (Array.isArray(s0.clouds.list) ? s0.clouds.list : []).slice(0, 12).map(c => ({ x: cl(c.x, -30, 130, 50), y: cl(c.y, -30, 130, 50), r: cl(c.r, 10, 120, 60), a: cl(c.a, 0, 1, .5),
          c: /^(tile|accent)$/.test(String(c.c)) ? String(c.c) : /^#[0-9a-f]{6}$/i.test(String(c.c)) ? String(c.c) : '#a56bff' }));
        p.clouds = { list, tex: cl(s0.clouds.tex, 0, 1, .95), speed: cl(s0.clouds.speed, .25, 3, 1) }; }
      if (Array.isArray(s0.saved)) p.saved = cleanSaved(s0.saved);   // saved UIs (2026-12-20)
      if (s0.custom && typeof s0.custom === 'object') { const c = {}; for (const k of ['bg', 'accent', 'tile']) if (/^#?[0-9a-f]{6}$/i.test(String(s0.custom[k] || ''))) c[k] = '#' + String(s0.custom[k]).replace('#', ''); p.custom = c; }
      await env.RATEBOARD_KV.put(K, JSON.stringify(p));
    }
    return json({ prefs: p });
  }
  /* Board: "Take down my offers when I reach Iconic" (Dennis, 2026-12-21: survey request). The switch lives in the
     member's ui_prefs (iconicDown, default on); what a scan took down is kept in board_iconic_gone_v1_<key> until the
     Board has shown it (seen: true clears it). Only ever the signed-in member's own. */
  if (body && body.op === 'boardIconic') {
    const me = await sessionKey(env, request);
    if (!me) return json({ error: 'Sign in first.' }, 401);
    const uk = String(me).toLowerCase(), K = 'ui_prefs_v1_' + uk, G = 'board_iconic_gone_v1_' + uk;
    let p = {}; try { p = JSON.parse((await env.RATEBOARD_KV.get(K)) || '{}') || {}; } catch (e) {}
    if (typeof body.on === 'boolean') { p.iconicDown = body.on; await env.RATEBOARD_KV.put(K, JSON.stringify(p)); }
    let gone = []; try { gone = JSON.parse((await env.RATEBOARD_KV.get(G)) || '[]') || []; } catch (e) {}
    if (body.seen && gone.length) { await env.RATEBOARD_KV.delete(G); }
    return json({ on: p.iconicDown !== false, gone: body.seen ? [] : gone });
  }
  if (body && body.op === 'signout') {
    await endSession(env, request);
    return json({ ok: true });
  }

  if (body && body.op) {
    // Admin powers, checked against a real admin session. An offer edit or
    // removal without an owner is the admin's "any listing" version.
    const ADMIN_OPS = new Set(['setBanned', 'resetPass', 'resolveDataReport',
                               'resolveFeature', 'import', 'setGrant', 'closeUserReport']);
    const anyOwner = (body.op === 'updateOffer' || body.op === 'removeOffer') && !str(body.user, 60);
    if ((ADMIN_OPS.has(body.op) || anyOwner) && !(await isAdminRequest(env, request))) {
      return forbidden();
    }
    // A firehose of member writes from one place is somebody's script.
    if (!(await allow(origin, 'op-ip:' + ip, 120, 60))) {
      return json({ error: 'Slow down a little and try again.' }, 429);
    }
    if (body.op === 'signup' && !(await allow(origin, 'signup-ip:' + ip, 20, 3600))) {
      return json({ error: 'Too many new accounts from here. Try again later.' }, 429);
    }
    /* Member writes need a signed-in member and use that member's own username (2026-12-20: offers could be posted,
       edited and deleted for any username by anyone, signed in or not - the username came from the request). Admins
       keep their any-listing powers. */
    if (['addOffer', 'updateOffer', 'removeOffer', 'featureRequest', 'dataReport'].includes(body.op)) {
      const me = await sessionKey(env, request); if (!me) return json({ error: 'Sign in again to do that.' }, 401);
      const mine = String(me).toLowerCase(), admin = ADMINS.includes(mine);
      if (body.op === 'addOffer') { const o = body.offer = { ...(body.offer || {}) }; if (!admin || !o.user) o.user = mine;
        // A new post needs the username proven on Real: Swaps-verified (the bot knows them) or a bio code (op=verifystart).
        if (!admin) { const db0 = env.RATEBOARD_DB; let ok = false;
          try { ok = !!(await db0.prepare('SELECT 1 AS x FROM swap_users WHERE LOWER(key)=? AND hashId IS NOT NULL').bind(mine).first()); } catch (e) {}
          if (!ok) { try { ok = !!(await db0.prepare('SELECT 1 AS x FROM users WHERE key=? AND verifiedAt IS NOT NULL').bind(mine).first()); } catch (e) {} }
          if (!ok) return json({ error: 'Prove this username is yours on Real first.', verify: true }, 403); } }
      else if (body.op === 'updateOffer' || body.op === 'removeOffer') { if (str(body.user, 60) && !admin) body.user = mine; }
      else if (!admin) body.by = mine;
    }
    let err;
    try { err = await applyOp(env, body); }
    catch (e) { return json({ error: 'could not save: ' + (e && e.message || e) }, 503); }
    if (err) return json({ error: err }, 400);
    // Clear the cached board before answering, so the very next read — almost
    // always this same person checking their listing landed — sees the change.
    await bustBoard(origin);
    later(saveSnapshot(env));
    return json({ ok: true });
  }

  // Whole-board write from the admin screens. Listings and accounts live in
  // the database now, so only the admin lists are taken from this payload —
  // a stale copy of the board can no longer flatten anyone's listing.
  if (!(await isAdminRequest(env, request))) return forbidden();
  const { key, value } = body || {};
  if (!key || !ALLOWED_KEYS.has(key)) return json({ error: 'unknown key' }, 400);
  if (typeof value !== 'string' || value.length > MAX_VALUE_BYTES) {
    return json({ error: 'bad value' }, 400);
  }
  let incoming;
  try { incoming = JSON.parse(value); }
  catch (e) { return json({ error: 'bad value' }, 400); }

  // The grant lists the board page doesn't know about are kept as they are.
  let prev = {}; try { prev = JSON.parse((await env.RATEBOARD_KV.get(KV_KEY)) || '{}') || {}; } catch (e) { prev = {}; }
  const pg = grantLists(prev);
  await env.RATEBOARD_KV.put(KV_KEY, JSON.stringify({
    reports: incoming.reports || [],
    minimums: incoming.minimums || [],
    keeplist: incoming.keeplist || [],
    house: incoming.house || [],
    gamedata: incoming.gamedata || [],
    packdata: incoming.packdata || [],
    golfdata: incoming.golfdata || pg.golfdata,
    shiftdata: incoming.shiftdata || pg.shiftdata,
    grantsV2: pg.grantsV2
  }));
  await bustBoard(origin);
  later(saveSnapshot(env));
  return json({ ok: true });
}
