/* My Analytics importer. Reads Dennis's own history from Real a page at a time and keeps each record once, in compact
   columns (never whole responses, never pictures). Every source remembers where it got to, so a stop, a deploy or a
   refusal just carries on from there. Pacing: one request at a time, and Real's 429 rests the importer 20 minutes; it
   also rests while the site's own collecting is resting, because it shares that account. */
import { mdb, getMeta, setMeta, realGet, sleep, IMPORT_ON } from './core.js';
import { helper, OUT, SHARED } from './run.js'; import { RULES } from './engine.js'; import fs from 'node:fs'; import path from 'node:path';
export const SCHEMA = [
  // Every rax movement, exactly as Real lists it (id, time, signed amount, Real's own details).
  `CREATE TABLE IF NOT EXISTS led (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, val REAL NOT NULL, typ TEXT, kind TEXT, disp TEXT, sport TEXT, season INTEGER, pack INTEGER, card INTEGER, lst INTEGER, off INTEGER, cp INTEGER, ent INTEGER, etype TEXT, info TEXT, usd REAL)`,
  'CREATE INDEX IF NOT EXISTS led_at ON led (at)', 'CREATE INDEX IF NOT EXISTS led_pack ON led (pack)', 'CREATE INDEX IF NOT EXISTS led_card ON led (card)', 'CREATE INDEX IF NOT EXISTS led_kind ON led (kind, at)',
  `CREATE TABLE IF NOT EXISTS pred (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, val REAL, shares REAL, market INTEGER, outcome INTEGER, label TEXT, sport TEXT, disp TEXT, info TEXT)`,
  'CREATE INDEX IF NOT EXISTS pred_at ON pred (at)',
  `CREATE TABLE IF NOT EXISTS offr (id INTEGER PRIMARY KEY, dir TEXT NOT NULL, amt REAL, ltype TEXT, card INTEGER, lst INTEGER, made INTEGER, done INTEGER, sport TEXT, season INTEGER, etype TEXT, player INTEGER, team INTEGER, rarity INTEGER, value REAL, mint INTEGER, linked TEXT, res TEXT, cp TEXT, cpn TEXT, pack INTEGER, pass INTEGER)`,
  'CREATE INDEX IF NOT EXISTS offr_done ON offr (done)', 'CREATE INDEX IF NOT EXISTS offr_card ON offr (card)', 'CREATE INDEX IF NOT EXISTS offr_cp ON offr (cp, done)',
  `CREATE TABLE IF NOT EXISTS lst (id INTEGER NOT NULL, side TEXT NOT NULL, ltype TEXT, card INTEGER, made INTEGER, ends INTEGER, sport TEXT, season INTEGER, etype TEXT, player INTEGER, team INTEGER, rarity INTEGER, value REAL, mint INTEGER, minb REAL, buynow REAL, cur REAL, fin REAL, bids INTEGER, won INTEGER, buyer INTEGER, cohort TEXT, off INTEGER, linked TEXT, nofee INTEGER, pack INTEGER, pass INTEGER, status TEXT, PRIMARY KEY (id, side))`,
  'CREATE INDEX IF NOT EXISTS lst_ends ON lst (side, ends)', 'CREATE INDEX IF NOT EXISTS lst_card ON lst (card)',
  `CREATE TABLE IF NOT EXISTS pack (id INTEGER PRIMARY KEY, sport TEXT, season INTEGER, kind TEXT, at INTEGER, n INTEGER, disp TEXT, typ TEXT, readAt INTEGER, fails INTEGER DEFAULT 0)`,
  'CREATE INDEX IF NOT EXISTS pack_at ON pack (at)', 'CREATE INDEX IF NOT EXISTS pack_todo ON pack (readAt, at)',
  `CREATE TABLE IF NOT EXISTS card (id INTEGER PRIMARY KEY, pack INTEGER, sport TEXT, season INTEGER, etype TEXT, rarity INTEGER, value REAL, player INTEGER, team INTEGER, mint INTEGER, minter INTEGER, cat TEXT, label TEXT, day TEXT, tags TEXT, made INTEGER, prestige INTEGER, owner TEXT, ownAt INTEGER, src TEXT)`,
  'CREATE INDEX IF NOT EXISTS card_pack ON card (pack)', 'CREATE INDEX IF NOT EXISTS card_player ON card (sport, season, player)',
  'CREATE TABLE IF NOT EXISTS nm (kind TEXT, sport TEXT, id INTEGER, name TEXT, av TEXT, team INTEGER, PRIMARY KEY (kind, sport, id))',
  'CREATE TABLE IF NOT EXISTS person (hid TEXT PRIMARY KEY, name TEXT, num INTEGER)',
  `CREATE TABLE IF NOT EXISTS pass (id INTEGER PRIMARY KEY, sport TEXT, season INTEGER, etype TEXT, ent INTEGER, name TEXT, cost REAL, rating REAL, level INTEGER, rarity INTEGER, mult REAL, earned REAL, serial INTEGER, made INTEGER, tier INTEGER, refunded INTEGER, locked INTEGER, seen INTEGER, gone INTEGER)`,
  'CREATE INDEX IF NOT EXISTS pass_ent ON pass (sport, season, etype, ent)',
  'CREATE TABLE IF NOT EXISTS pass_snap (pass INTEGER, day TEXT, rating REAL, level INTEGER, earned REAL, PRIMARY KEY (pass, day)) WITHOUT ROWID',
  // What Real credited, per pass per day (Real only shows the last two days, so this grows from the first sync on).
  'CREATE TABLE IF NOT EXISTS earn (pass INTEGER, day TEXT, total REAL, base REAL, mult REAL, info TEXT, PRIMARY KEY (pass, day)) WITHOUT ROWID',
  // Your own corrections, kept apart from what Real sent, with a log of every change.
  'CREATE TABLE IF NOT EXISTS fix (tx TEXT PRIMARY KEY, type TEXT, grp TEXT, note TEXT, mark INTEGER, at INTEGER)',
  'CREATE TABLE IF NOT EXISTS say (k TEXT PRIMARY KEY, v TEXT, at INTEGER)',
  'CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER, what TEXT, k TEXT, old TEXT, new TEXT)',
  `CREATE TABLE IF NOT EXISTS src (name TEXT PRIMARY KEY, cur TEXT, done INTEGER DEFAULT 0, pages INTEGER DEFAULT 0, seen INTEGER DEFAULT 0, added INTEGER DEFAULT 0, dup INTEGER DEFAULT 0, oldest INTEGER, newest INTEGER, startedAt INTEGER, doneAt INTEGER, lastAt INTEGER, okAt INTEGER, err TEXT, errAt INTEGER, fails INTEGER DEFAULT 0)`,
];
let up = null;
export async function sdb(env) { const db = await mdb(env); if (!db) return null; if (!up) up = (async () => { for (const d of SCHEMA) await db.prepare(d).run(); try { await db.prepare('ALTER TABLE led ADD COLUMN path TEXT').run(); await db.prepare("UPDATE src SET cur=NULL, pages=0 WHERE name='ledger' AND done=0 AND seen<1000").run(); } catch (e) {} })().catch(e => { up = null; throw e; }); await up; return db; }
const T = s => { if (s == null || s === '') return null; if (typeof s === 'number') return s; let x = String(s).replace(' ', 'T').replace(/\+00$/, 'Z'); const m = Date.parse(x.replace(/(\.\d{3})\d+/, '$1')); return Number.isFinite(m) ? m : null; };
const N = v => v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v), S = (v, n = 80) => v == null ? null : String(v).slice(0, n);
const AV = v => typeof v === 'string' && /^[0-9a-f]{8,64}$/i.test(v) ? v : null;

/* ---- Writing. Each function returns [statements]; nothing is ever changed that Real says is final. ---- */
const names = new Map();
function nameSt(db, kind, sport, id, name, av, team) { id = N(id); if (!id || !name) return []; const k = kind + sport + id, v = name + (av || '') + (team || ''); if (names.get(k) === v) return []; names.set(k, v); if (names.size > 20000) names.clear();
  return [db.prepare('INSERT INTO nm (kind, sport, id, name, av, team) VALUES (?,?,?,?,?,?) ON CONFLICT(kind, sport, id) DO UPDATE SET name=excluded.name, av=COALESCE(excluded.av, av), team=COALESCE(excluded.team, team)').bind(kind, sport || '', id, S(name), AV(av), N(team))]; }
const nm = e => e ? String((e.firstName && e.firstName.trim() && e.lastName ? `${e.firstName} ${e.lastName}` : e.displayName || e.lastName || e.name || '')).trim() : '';
function who(db, u, num) { if (!u || !u.id) return []; const k = 'u' + u.id, v = (u.userName || '') + (num || ''); if (names.get(k) === v) return []; names.set(k, v);
  return [db.prepare('INSERT INTO person (hid, name, num) VALUES (?,?,?) ON CONFLICT(hid) DO UPDATE SET name=COALESCE(excluded.name, name), num=COALESCE(excluded.num, num)').bind(u.id, S(u.userName, 40), N(num))]; }
export function cardSt(db, c, src) { if (!c || !N(c.id)) return []; const a = c.attributionInfo || {}, p = c.primaryPlayer || null, sp = c.sport || a.sport || null, pl = N(c.playerId ?? a.primaryPlayerId ?? a.playerId);
  const out = [db.prepare(`INSERT INTO card (id, pack, sport, season, etype, rarity, value, player, team, mint, minter, cat, label, day, tags, made, prestige, owner, ownAt, src) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET owner=excluded.owner, ownAt=excluded.ownAt, prestige=COALESCE(excluded.prestige, prestige), value=COALESCE(value, excluded.value) WHERE excluded.ownAt > COALESCE(ownAt, 0)`)
    .bind(N(c.id), N(c.cardPackId), sp, N(c.season), S(c.entityType, 20), N(c.rarity), N(c.value), pl, N(c.teamId ?? a.teamId), N(c.mintNumber), N(c.mintUserId), S(c.collectingCategoryLabel, 40), S(a.label || a.metricLabel || c.infoLabel, 120), S(a.day, 10), Array.isArray(c.traitLabels) && c.traitLabels.length ? S(c.traitLabels.join(', '), 200) : null, T(c.createdAt), N(c.prestige), S(c.userId, 20), Date.now(), src)];
  if (p) out.push(...nameSt(db, 'p', sp, p.id, nm(p), p.avatar, p.teamId)); if (c.team) out.push(...nameSt(db, 't', sp, c.team.id, c.team.displayName || c.team.name, c.team.avatar)); return out; }
function ledSt(db, x) { const i = x.additionalInfo || {}, id = N(x.id), at = T(x.transactedAt || x.createdAt); if (id == null || !at) return null;
  if (x.type === 'prediction') return db.prepare('INSERT OR IGNORE INTO pred (id, at, val, shares, market, outcome, label, sport, disp, info) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(id, at, N(x.value), N(x.shares), N(x.marketId), N(x.outcomeId), S(x.label, 60), S(x.sport, 12), S(x.display, 120), x.additionalInfo || x.totalPayout != null || x.totalBuyAmount != null ? S(JSON.stringify({ ...(x.additionalInfo || {}), payout: x.totalPayout, buy: x.totalBuyAmount, buys: x.buyCount, sells: x.sellCount }), 600) : null);
  const { path, type, display, sport, season, packId, cardId, listingId, offerId, fromUserId, ...rest } = i; for (const k of Object.keys(rest)) if (rest[k] == null || rest[k] === '') delete rest[k];
  return db.prepare('INSERT INTO led (id, at, val, typ, kind, disp, sport, season, pack, card, lst, off, cp, ent, etype, info, usd, path) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET path=excluded.path WHERE path IS NULL AND excluded.path IS NOT NULL')
    .bind(id, at, N(x.value) ?? 0, S(x.type, 20), S(type, 60), S(x.display, 200), S(sport, 12), N(season), N(packId), N(cardId), N(listingId), N(offerId), N(fromUserId ?? i.toUserId), N(i.packEntityId ?? i.entityId ?? i.playerId ?? i.teamId), S(i.packType ?? i.entityType, 20), Object.keys(rest).length ? S(JSON.stringify(rest), 700) : null, N(x.usdDeposited), typeof path === 'string' && /^\/[\w-]{4,40}$/.test(path) ? path.slice(1) : null); }
function offSt(db, o, dir) { if (!N(o.id)) return []; const c = o.card || null, up = o.userPass || null, side = dir === 'in' ? o.from : o.to, u = side && (side.user || (side.userId ? { id: side.userId } : null));
  const out = [db.prepare('INSERT OR IGNORE INTO offr (id, dir, amt, ltype, card, lst, made, done, sport, season, etype, player, team, rarity, value, mint, linked, res, cp, cpn, pack, pass) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(N(o.id), dir, N(o.counterAmount ?? o.amount), S(o.listingType, 20), N(o.cardId), N(o.listingId), T(o.createdAt), T(o.statusChangedAt || o.timestamp), S(o.sport, 12), N(o.season), S(o.entityType, 20), N(o.playerId ?? (o.entityType === 'player' ? o.entityId : null)), N(o.teamId ?? (o.entityType === 'team' ? o.entityId : null)), N(o.rarity), N(o.value), N(o.mintNumber),
      Array.isArray(o.linkedCardIds) && o.linkedCardIds.length > 1 ? S(o.linkedCardIds.join(','), 400) : null, S(o.resolutionType, 20), u ? u.id : null, u ? S(u.userName, 40) : null, c ? N(c.cardPackId) : null, N(o.userPassId ?? (up && up.id)))];
  if (u && u.userName) out.push(...who(db, u)); if (c) out.push(...cardSt(db, c, 'offer')); if (up && up.entity) out.push(...nameSt(db, up.entityType === 'team' ? 't' : 'p', up.sport, up.entityId, up.label || nm(up.entity), up.entity.avatar, up.entity.teamId)); return out; }
function lstSt(db, l, side) { if (!N(l.id)) return []; const c = l.card || null, up = l.userPass || null, w = l.winnerInfo && l.winnerInfo.user;
  const out = [db.prepare(`INSERT INTO lst (id, side, ltype, card, made, ends, sport, season, etype, player, team, rarity, value, mint, minb, buynow, cur, fin, bids, won, buyer, cohort, off, linked, nofee, pack, pass, status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id, side) DO UPDATE SET fin=excluded.fin, cur=excluded.cur, bids=excluded.bids, buyer=excluded.buyer, won=excluded.won, status=excluded.status, ends=excluded.ends WHERE fin IS NOT excluded.fin OR status IS NOT excluded.status`)
    .bind(N(l.id), side, S(l.listingType, 20), N(l.cardId), T(l.createdAt), T(l.endsAt), S(l.sport, 12), N(l.season), S(l.entityType, 20), N(l.playerId ?? (l.entityType === 'player' ? l.entityId : null)), N(l.teamId ?? (l.entityType === 'team' ? l.entityId : null)), N(l.rarity), N(l.value), N(l.mintNumber), N(l.minBidPrice), N(l.buyNowPrice), N(l.currentBidAmount), N(l.finalPurchaseAmount), N(l.numBids),
      side === 'bid' ? (l.isTopBidder && l.finalPurchaseAmount != null ? 1 : 0) : (l.finalPurchaseAmount != null ? 1 : 0), N(l.purchasedUserId), S(l.cohort, 20), N(l.offerId), Array.isArray(l.linkedCardIds) && l.linkedCardIds.length > 1 ? S(l.linkedCardIds.join(','), 400) : null, l.noListingFee ? 1 : 0, c ? N(c.cardPackId) : null, N(l.userPassId ?? (up && up.id)), S(l.status, 20))];
  if (w && w.userName) out.push(...who(db, w, side === 'list' ? l.purchasedUserId : null)); if (c) out.push(...cardSt(db, c, side)); return out; }
function passSt(db, p, day) { const e = p.entity || {}, b = p.boostInfo || {}, id = N(p.id); if (!id) return []; const bv = N(p.boostValue), lv = N(b.level);
  const out = [db.prepare(`INSERT INTO pass (id, sport, season, etype, ent, name, cost, rating, level, rarity, mult, earned, serial, made, tier, refunded, locked, seen, gone) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL)
      ON CONFLICT(id) DO UPDATE SET rating=excluded.rating, level=excluded.level, rarity=excluded.rarity, mult=excluded.mult, earned=excluded.earned, tier=excluded.tier, refunded=excluded.refunded, locked=excluded.locked, seen=excluded.seen, gone=NULL`)
    .bind(id, S(p.sport || e.sport, 12), N(p.season), S(p.entityType, 12), N(p.entityId), S(p.label || nm(e)), N(p.cost), bv, lv, N(b.baseRarity), parseFloat(String(b.multiplier || '')) || null, N(p.earned), N(p.serialNumber), T(p.createdAt), N(p.tier), p.isRefunded ? 1 : 0, p.isTradeLocked ? 1 : 0, Date.now()),
    db.prepare(`INSERT INTO pass_snap (pass, day, rating, level, earned) SELECT ?1, ?2, ?3, ?4, ?5 WHERE NOT EXISTS (SELECT 1 FROM pass_snap WHERE pass=?1 AND day=(SELECT MAX(day) FROM pass_snap WHERE pass=?1 AND day<?2) AND rating IS ?3 AND level IS ?4 AND earned IS ?5) ON CONFLICT(pass, day) DO UPDATE SET rating=excluded.rating, level=excluded.level, earned=excluded.earned`).bind(id, day, bv, lv, N(p.earned)),
    ...nameSt(db, p.entityType === 'team' ? 't' : 'p', p.sport || e.sport, p.entityId, p.label || nm(e), e.avatar, e.teamId)]; return out; }

/* ---- Sources ---- */
/* Which pack histories to ask for: only sports and seasons Real itself has named on his account (his ledger, passes and
   packs), never a guess. Until 2026-12-29 this was 14 guessed sports times every year since 2003, so Real kept getting
   asked for F1, NASCAR and seasons that don't exist (@edit noticed). A season he opens for the first time shows up in the
   ledger first, which is read before this. Sports with a pack bought go first, newest season first. */
export async function packJobs(db) {
  const l = ((await db.prepare(`SELECT sport, season, MAX(p) AS p, MAX(at) AS at FROM (SELECT sport, season, CASE WHEN pack IS NOT NULL THEN 1 ELSE 0 END AS p, CASE WHEN pack IS NOT NULL THEN at END AS at FROM led WHERE sport IS NOT NULL AND season IS NOT NULL
      UNION ALL SELECT sport, season, 0, NULL FROM pass WHERE sport IS NOT NULL AND season IS NOT NULL UNION ALL SELECT sport, season, 1, at FROM pack WHERE sport IS NOT NULL AND season IS NOT NULL) GROUP BY sport, season`).all()).results) || [];
  return l.filter(x => /^[a-z]{2,10}$/.test(x.sport) && x.season >= 1990 && x.season <= 2100).sort((a, b) => b.p - a.p || b.season - a.season || (a.sport < b.sport ? -1 : 1)).map(x => ({ n: `packs:${x.sport}:${x.season}`, at: x.at || 0 })); }
const srcOf = async (db, name) => (await db.prepare('SELECT * FROM src WHERE name=?').bind(name).first()) || { name, cur: null, done: 0, pages: 0, seen: 0, added: 0, dup: 0, oldest: null, newest: null, startedAt: Date.now(), fails: 0 };
const saveSrc = (db, s) => db.prepare(`INSERT OR REPLACE INTO src (name, cur, done, pages, seen, added, dup, oldest, newest, startedAt, doneAt, lastAt, okAt, err, errAt, fails) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(s.name, s.cur == null ? null : JSON.stringify(s.cur), s.done ? 1 : 0, s.pages, s.seen, s.added, s.dup, s.oldest, s.newest, s.startedAt, s.doneAt || null, s.lastAt || null, s.okAt || null, s.err || null, s.errAt || null, s.fails || 0).run();
const FAR = '2015-01-01T00:00:00.000Z', q = o => Object.entries(o).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
/* One page of a source, going back from the newest record. page(cur) -> path; take(json) -> { rows, next (null = the end), at }.
   ids: the table to count what's new in. */
const DEF = {
  ledger: { table: 'led', path: c => 'virtualcurrencyfeed?' + q({ before: c && c.id, beforeCreatedAt: FAR }), take: d => { const l = (d.items || []).filter(x => x.type !== 'prediction'), z = l[l.length - 1]; return { rows: l, next: z ? { id: z.id } : null, at: x => T(x.transactedAt) }; }, st: (db, x) => [ledSt(db, x)].filter(Boolean) },
  predictions: { table: 'pred', path: c => 'virtualcurrencyfeed?' + q({ before: 1, beforeCreatedAt: c ? c.at : new Date(Date.now() + 60000).toISOString() }), take: d => { const l = (d.items || []).filter(x => x.type === 'prediction'), z = l[l.length - 1]; return { rows: l, next: z ? { at: z.createdAt || z.transactedAt } : null, at: x => T(x.transactedAt || x.createdAt) }; }, st: (db, x) => [ledSt(db, x)].filter(Boolean) },
  offers_in: { table: 'offr', path: c => 'cardmarketplace/user/offers?' + q({ offset: (c && c.off) || '0', status: 'accepted', view: 'incoming' }), take: (d, c) => { const l = d.offers || []; return { rows: l, next: l.length ? { off: ((c && c.off) || 0) + l.length } : null, at: x => T(x.statusChangedAt || x.createdAt) }; }, st: (db, x) => offSt(db, x, 'in') },
  offers_out: { table: 'offr', path: c => 'cardmarketplace/user/offers?' + q({ offset: (c && c.off) || '0', status: 'accepted', view: 'outgoing' }), take: (d, c) => { const l = d.offers || []; return { rows: l, next: l.length ? { off: ((c && c.off) || 0) + l.length } : null, at: x => T(x.statusChangedAt || x.createdAt) }; }, st: (db, x) => offSt(db, x, 'out') },
  listings: { table: 'lst', path: c => 'cardmarketplace/user/listings?' + q({ status: 'closed', view: 'listings', beforeEndsAt: c && c.e, beforeListingId: c && c.id }), take: d => { const l = d.listings || [], z = l[l.length - 1]; return { rows: l, next: z ? { e: z.endsAt, id: z.id } : null, at: x => T(x.endsAt) }; }, st: (db, x) => lstSt(db, x, 'list'), side: 'list' },
  bids: { table: 'lst', path: c => 'cardmarketplace/user/listings?' + q({ status: 'closed', view: 'bids', beforeEndsAt: c && c.e, beforeListingId: c && c.id }), take: d => { const l = d.listings || [], z = l[l.length - 1]; return { rows: l, next: z ? { e: z.endsAt, id: z.id } : null, at: x => T(x.endsAt) }; }, st: (db, x) => lstSt(db, x, 'bid'), side: 'bid' },
};
const packDef = (sp, se) => ({ table: 'pack', path: c => `collectingpacks/${sp}/season/${se}/packhistory?` + q({ before: c && c.at }), take: d => { const l = d.packs || [], z = l[l.length - 1]; return { rows: l, next: z ? { at: z.createdAt } : null, at: x => T(x.createdAt) }; },
  st: (db, p) => [db.prepare('INSERT OR IGNORE INTO pack (id, sport, season, kind, at, n, disp, typ) VALUES (?,?,?,?,?,?,?,?)').bind(N(p.id ?? p.packId), sp, se, S(p.packIdentifer, 40), T(p.createdAt), (p.cards || []).length, S(p.display, 120), S(p.type, 20))] });
const defOf = n => DEF[n] || (n.startsWith('packs:') ? packDef(n.split(':')[1], Number(n.split(':')[2])) : null);

/* A step of one source. Backfill: from where it stopped, back to the first record. After that, "top up": from the newest
   record until a page holds nothing new. Returns requests used. */
async function step(env, db, name, get) {
  const def = defOf(name), s = await srcOf(db, name); s.cur = s.cur ? JSON.parse(s.cur) : null;
  const top = !!s.done, st = top ? (s.cur && s.cur.top) || null : s.cur;
  const d = await get(def.path(st)); const { rows, next, at } = def.take(d, st);
  const count = async () => Number((await db.prepare(`SELECT COUNT(*) AS n FROM ${def.table} WHERE id IN (${rows.map(() => '?').join(',') || 'NULL'})` + (def.side ? ` AND side='${def.side}'` : '')).bind(...rows.map(x => N(x.id ?? x.packId))).first()).n) || 0;
  const had = rows.length ? await count() : 0; const sts = rows.flatMap(x => def.st(db, x)); if (sts.length) await db.batch(sts);
  const fresh = rows.length ? (await count()) - had : 0;
  for (const x of rows) { const t = at(x); if (t) { s.oldest = s.oldest ? Math.min(s.oldest, t) : t; s.newest = s.newest ? Math.max(s.newest, t) : t; } }
  s.pages++; s.seen += rows.length; s.added += fresh; s.dup += rows.length - fresh; s.lastAt = Date.now(); s.err = null; s.fails = 0;
  // A page whose last record is the one we asked from would loop for ever: treat it as the end.
  const stuck = next && st && JSON.stringify(next) === JSON.stringify(st);
  let more;
  if (!top) { if (!next || stuck) { s.done = 1; s.doneAt = Date.now(); s.okAt = Date.now(); s.cur = null; more = false; } else { s.cur = next; more = true; } }
  else { more = !!next && !stuck && fresh > 0; s.cur = more ? { top: next } : null; if (!more) s.okAt = Date.now(); }
  await saveSrc(db, s); return { more, fresh, rows: rows.length };
}
const akDay = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Anchorage' }), etDay = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
async function readPasses(env, db, get) { const me = await getMeta(db, 'me'); if (!me) return; const t0 = Date.now(), d = await get(`userpasses/${me}/passes`); let l = d.passes; if (!Array.isArray(l)) l = Object.values(d).find(Array.isArray) || []; l = l.map(x => x.pass || x).filter(x => x && x.id); if (!l.length) return;
  const day = akDay(); for (let i = 0; i < l.length; i += 100) { await db.batch(l.slice(i, i + 100).flatMap(p => passSt(db, p, day))); await sleep(10); }
  const had = Number((await db.prepare('SELECT COUNT(*) AS n FROM pass WHERE gone IS NULL').first()).n); if (l.length > had * 0.8) await db.prepare('UPDATE pass SET gone=? WHERE seen<? AND gone IS NULL').bind(t0, t0).run(); await setMeta(db, 'passes_at', { at: Date.now(), n: l.length }); }
async function readEarn(env, db, day, get) { let off = 0, n = 0, sum = 0; for (let i = 0; i < 40; i++) { const d = await get(`userpassearnings/day/${day}` + (off ? `?before=${off}` : '')), l = d.breakdowns || []; if (!l.length) break; const b = [];
    for (const x of l) { const p = x.userPass || {}, inf = x.infos || [], base = inf.filter(y => y.type === 'base').reduce((a, y) => a + (N(y.value) || 0), 0), mu = inf.filter(y => y.type === 'multiplier').reduce((a, y) => a * (parseFloat(y.value) || 1), 1); if (!N(x.id ?? p.id)) continue; n++; sum += N(x.totalEarnings) || 0;
      b.push(db.prepare('INSERT OR REPLACE INTO earn (pass, day, total, base, mult, info) VALUES (?,?,?,?,?,?)').bind(N(x.id ?? p.id), day, N(x.totalEarnings), base, mu, S(JSON.stringify(inf.map(y => [y.id, y.label, y.value])), 500)));
      if (p.id) b.push(...passSt(db, p, akDay()).slice(0, 1)); }
    await db.batch(b); off += l.length; }
  return { n, sum }; }

/* The minute run. Order: anything new first, then the backfill (rax ledger, then offers and auctions, then packs, then
   what was in each pack). Stops after `budget` ms. */
let busy = false;
export async function syncTick(env, budget = 48000) {
  if (!IMPORT_ON) { try { await after(env); } catch (e) {} return; }   // the daily backup of what's saved carries on; Real isn't asked for anything
  if (busy) return; busy = true; const t0 = Date.now();
  try {
    const db = await sdb(env); if (!db) return; if (!env.RS_AUTH_TOKEN || env.RS_AUTH_TOKEN.length < 20) return;
    const st = (await getMeta(db, 'state')) || {}; if (st.pause) return; if ((st.hold || 0) > t0) return;
    try { const p = JSON.parse((await env.RATEBOARD_KV.get('queue_pace_v1')) || '{}') || {}; if (p.holdUntil > t0 && /429/.test(String(p.reason || ''))) return; } catch (e) {}
    let reqs = 0; const left = () => Date.now() - t0 < budget;
    const get = async path => { if (reqs) await sleep(1100); reqs++; const r = await realGet(env, path); if (r.st === 429) { const e = new Error('429'); e.hold = 1; throw e; } if (r.st >= 400 || !r.st) { const e = new Error(`Real ${r.st}: ${r.text.slice(0, 120)}`); e.st = r.st; throw e; } return JSON.parse(r.text); };
    const guard = async (name, f) => { try { return await f(); } catch (e) { if (e.hold) throw e; const s = await srcOf(db, name); s.cur = s.cur ? JSON.parse(s.cur) : null; s.err = String(e.message || e).slice(0, 200); s.errAt = Date.now(); s.fails = (s.fails || 0) + 1; s.lastAt = Date.now(); await saveSrc(db, s); return null; } };
    try {
      if (!(await getMeta(db, 'me'))) { const d = await get('virtualcurrencyinfo'); if (d.info && d.info.userId) await setMeta(db, 'me', d.info.userId); }
      // The packs of every sport and season he has opened: found once a day from Real's own counts.
      const every = st.now ? 0 : 20 * 60000;
      const due = async n => { const s = await srcOf(db, n); return s.done && Date.now() - (s.okAt || 0) > every && !(s.fails > 3 && Date.now() - (s.errAt || 0) < 3600000); };
      // 1. Newest records of everything already complete.
      for (const n of ['ledger', 'predictions', 'offers_in', 'offers_out', 'listings', 'bids']) if (await due(n)) for (let i = 0; i < 200 && left(); i++) { const r = await guard(n, () => step(env, db, n, get)); if (!r || !r.more) break; }
      if (!left()) return;
      const inf = (await getMeta(db, 'info')) || {}; if (Date.now() - (inf.at || 0) > every) { const d = await get('virtualcurrencyinfo'); const { products, ...i } = d.info || {}; await setMeta(db, 'info', { at: Date.now(), ...i }); }
      const pa = (await getMeta(db, 'passes_at')) || {}; if (Date.now() - (pa.at || 0) > (st.now ? 60000 : 6 * 3600000)) await guard('passes', () => readPasses(env, db, get));
      // 2. What each pass earned: Real shows a day for two days only, so yesterday and the day before are read a few times.
      const ed = (await getMeta(db, 'earn_days')) || {}; for (const k of [1, 2, 0]) { const day = etDay(Date.now() - k * 86400000), e = ed[day]; if (left() && (!e || (e.c < 4 && Date.now() - e.at > 5 * 3600000))) { const r = await guard('pass_earnings', () => readEarn(env, db, day, get)); if (r) { ed[day] = { at: Date.now(), c: ((e && e.c) || 0) + 1, n: r.n, sum: r.sum }; await setMeta(db, 'earn_days', ed); const s = await srcOf(db, 'pass_earnings'); s.cur = null; s.done = 1; s.okAt = s.lastAt = Date.now(); s.seen = Object.keys(ed).length; s.err = null; await saveSrc(db, s); } } }
      const cal = (await getMeta(db, 'otd_cal')) || {}; if (left() && Date.now() - (cal.at || 0) > 86400000) await guard('otd_calendar', async () => { const d = await get('cardhistoricalearnings/calendar'); await setMeta(db, 'otd_cal', { at: Date.now(), days: d.dailyEarnings || {} }); });
      if (st.now) { delete st.now; await setMeta(db, 'state', { ...((await getMeta(db, 'state')) || {}), now: undefined }); }
      // 3. Backfill.
      for (const group of [['ledger'], ['offers_in', 'offers_out', 'listings', 'bids'], ['predictions']]) {
        let any = true; while (any && left()) { any = false; for (const n of group) { if (!left()) break; const s = await srcOf(db, n); if (s.done || (s.fails > 5 && Date.now() - s.errAt < 1800000)) continue; const r = await guard(n, () => step(env, db, n, get)); if (r) any = true; } }
        if (!left()) return;
      }
      // 4. Pack lists: the sports and seasons on his own account (packJobs).
      const pl = (await getMeta(db, 'pack_plan')) || {}; if (pl.v !== 2 || pl.list) { pl.v = 2; pl.dead = pl.dead || {}; delete pl.list; delete pl.day; await setMeta(db, 'pack_plan', pl); }
      const jobs = await packJobs(db), want = new Set(jobs.map(x => x.n));
      // Guessed ones left from before are finished with: never asked again, and they don't hold the import at "still coming in".
      for (const x of (((await db.prepare("SELECT name FROM src WHERE name LIKE 'packs:%' AND done=0 AND seen=0").all()).results) || [])) if (!want.has(x.name)) await db.prepare("UPDATE src SET done=1, err=NULL WHERE name=?").bind(x.name).run();
      for (const { n, at } of jobs) { if (!left()) return; if (pl.dead[n]) continue; const s = await srcOf(db, n);
        // Empty when it was last read: only worth asking again once he has opened one since.
        if (s.done && (!s.seen ? at <= (s.okAt || 0) : Date.now() - (s.okAt || 0) < every * 3)) continue; if (s.fails > 2 && Date.now() - (s.errAt || 0) < 86400000) continue;
        for (let i = 0; i < 400 && left(); i++) { const r = await guard(n, () => step(env, db, n, get)); if (!r) { const f = await srcOf(db, n); if (!f.seen && /Real (400|404|422)/.test(f.err || '')) { pl.dead[n] = 1; await setMeta(db, 'pack_plan', pl); } break; } if (!r.more) break; } }
      // 5. What was in each pack, newest first.
      while (left()) { const p = (await db.prepare('SELECT id FROM pack WHERE readAt IS NULL AND COALESCE(fails,0)<4 ORDER BY at DESC LIMIT 1').first()); if (!p) break;
        try { const d = await get(`collectingpacks/${p.id}/cards`), l = d.cards || []; await db.batch([...l.flatMap(c => cardSt(db, { ...c, cardPackId: c.cardPackId ?? p.id }, 'pack')), db.prepare('UPDATE pack SET readAt=?, n=? WHERE id=?').bind(Date.now(), l.length, p.id)]); }
        catch (e) { if (e.hold) throw e; await db.prepare('UPDATE pack SET fails=COALESCE(fails,0)+1 WHERE id=?').bind(p.id).run(); } }
    } catch (e) { if (e.hold) await setMeta(db, 'state', { ...((await getMeta(db, 'state')) || {}), hold: Date.now() + 20 * 60000, holdWhy: 'Real asked us to slow down' }); else await setMeta(db, 'last_err', { at: Date.now(), e: String(e.stack || e).slice(0, 400) }); }
    finally { const day = akDay(), u = (await getMeta(db, 'use')) || {}; u[day] = (u[day] || 0) + reqs; for (const k of Object.keys(u).sort().slice(0, -30)) delete u[k]; await setMeta(db, 'use', u); await setMeta(db, 'tick', { at: Date.now(), ms: Date.now() - t0, reqs }); }
  } finally { busy = false; try { await after(env); } catch (e) {} }
}

/* The page's files are rebuilt when records changed: every 15 minutes while the history is still coming in, otherwise
   soon after a sync that found something. A copy of everything is kept once a day (the last three). */
let lastSum = null;
async function after(env) { const db = await sdb(env); if (!db || process.env.MINE_NO_BUILD) return; const s = (await db.prepare('SELECT SUM(added) AS n, MIN(done) AS d FROM src').first()) || {}, r = (await db.prepare('SELECT COUNT(*) AS n FROM pack WHERE readAt IS NOT NULL').first()) || {}, sum = `${s.n}:${r.n}`, b = (await getMeta(db, 'built')) || {}, st = (await getMeta(db, 'built_sum')) || {};
  if (!s.n) return; if (!fs.existsSync(path.join(OUT(), SHARED.core))) await helper('build');   // the view-only copy, once
  const age = Date.now() - (b.at || 0), day = akDay(); if ((sum !== st.sum && age > 15 * 60000) || st.day !== day || (b.rv !== RULES.v && st.rv !== RULES.v)) { const x = await helper('build'); if (!x.busy) await setMeta(db, 'built_sum', { sum, day, rv: RULES.v, err: x.error || null }); }
  if (((await getMeta(db, 'backup_day')) || '') !== day) { await setMeta(db, 'backup_day', day); await helper('backup', 'daily'); } void lastSum; }
