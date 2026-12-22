/* Closed polls (2026-12-22): the public archive behind the Closed Polls tab.
   - poll_snap: what the model said while the poll was still OPEN (chances, EV, the pick, where the price came from).
     Rewritten only while the poll is open; frozen the moment it closes. Two guards in the database itself: a trigger
     refuses any change to a frozen row, and another ignores a first prediction written after the close.
   - poll_closed: when and how it closed, and later the result Real gives. Closed and settled are kept apart: a closed
     poll waits as 'pending' until Real names the answer ('settled') or calls it a push.
   - round: a poll Real opens again gets a new round. The old round keeps its row (reopenedAt set) and leaves the list.
   - poll_fts: the words of each closed poll, so search never reads the whole table. */
const DDL = [
  `CREATE TABLE IF NOT EXISTS poll_closed (id INTEGER PRIMARY KEY AUTOINCREMENT, pid INTEGER NOT NULL, round INTEGER NOT NULL, day TEXT, sp TEXT, cls TEXT, gid INTEGER, teams TEXT, q TEXT, header TEXT, kind TEXT,
    opts TEXT, url TEXT, gameAt INTEGER, lockAt INTEGER, closedAt INTEGER NOT NULL, closedSrc TEXT, seenAt INTEGER, lastOpenAt INTEGER, result TEXT NOT NULL DEFAULT 'pending', winner TEXT, winTxt TEXT, settledAt INTEGER,
    correct INTEGER, late INTEGER DEFAULT 0, nextAt INTEGER, tries INTEGER DEFAULT 0, reopenedAt INTEGER, UNIQUE (pid, round))`,
  `CREATE TABLE IF NOT EXISTS poll_snap (pid INTEGER NOT NULL, round INTEGER NOT NULL, takenAt INTEGER NOT NULL, cls TEXT, gameAt INTEGER, lockAt INTEGER, pick TEXT, pickTxt TEXT, pickP REAL, pickEv REAL, opts TEXT, props TEXT,
    how TEXT, books INTEGER, oddsAt INTEGER, none TEXT, imported INTEGER DEFAULT 0, frozen INTEGER DEFAULT 0, PRIMARY KEY (pid, round))`,
  'CREATE VIRTUAL TABLE IF NOT EXISTS poll_fts USING fts5(q)',
  'CREATE INDEX IF NOT EXISTS poll_closed_at ON poll_closed (closedAt DESC, id DESC) WHERE reopenedAt IS NULL',
  'CREATE INDEX IF NOT EXISTS poll_closed_sp ON poll_closed (sp, closedAt DESC, id DESC) WHERE reopenedAt IS NULL',
  'CREATE INDEX IF NOT EXISTS poll_closed_cls ON poll_closed (cls, closedAt DESC, id DESC) WHERE reopenedAt IS NULL',
  'CREATE INDEX IF NOT EXISTS poll_closed_spcls ON poll_closed (sp, cls, closedAt DESC, id DESC) WHERE reopenedAt IS NULL',
  "CREATE INDEX IF NOT EXISTS poll_closed_due ON poll_closed (nextAt) WHERE result = 'pending' AND reopenedAt IS NULL AND nextAt IS NOT NULL",
  'CREATE INDEX IF NOT EXISTS poll_closed_hit ON poll_closed (sp, cls, correct) WHERE correct IS NOT NULL AND reopenedAt IS NULL',
  "CREATE TRIGGER IF NOT EXISTS poll_snap_frozen BEFORE UPDATE ON poll_snap WHEN OLD.frozen = 1 BEGIN SELECT RAISE(ABORT, 'poll prediction is frozen'); END",
  "CREATE TRIGGER IF NOT EXISTS poll_snap_kept BEFORE DELETE ON poll_snap WHEN OLD.frozen = 1 BEGIN SELECT RAISE(ABORT, 'poll prediction is frozen'); END",
  'CREATE TRIGGER IF NOT EXISTS poll_snap_late BEFORE INSERT ON poll_snap WHEN EXISTS (SELECT 1 FROM poll_closed WHERE pid = NEW.pid AND round = NEW.round) BEGIN SELECT RAISE(IGNORE); END',
];
const READY = new WeakSet();
export async function arcReady(db) { if (READY.has(db)) return; for (const d of DDL) await db.prepare(d).run(); READY.add(db); }

const J = v => v == null ? null : JSON.stringify(v), P = v => { try { return JSON.parse(v || 'null'); } catch (e) { return null; } };
const MIN = 60000, KEEP = 7 * 86400000;
/* When to look again for a closed poll's result: 10 min after it closed, then 30 min, 1h, 3h, and every 6h up to 7 days. */
export const nextTry = (tries, now, closedAt) => now - closedAt > KEEP ? null : now + [10, 30, 60, 180, 360][Math.min(tries, 4)] * MIN;

// The prediction as it stands while the poll is open. Does nothing once the row is frozen.
export async function snapWrite(db, s) {
  const r = await db.prepare(`INSERT INTO poll_snap (pid, round, takenAt, cls, gameAt, lockAt, pick, pickTxt, pickP, pickEv, opts, props, how, books, oddsAt, none, imported, frozen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    ON CONFLICT(pid, round) DO UPDATE SET takenAt=excluded.takenAt, cls=excluded.cls, gameAt=excluded.gameAt, lockAt=excluded.lockAt, pick=excluded.pick, pickTxt=excluded.pickTxt, pickP=excluded.pickP, pickEv=excluded.pickEv,
      opts=excluded.opts, props=excluded.props, how=excluded.how, books=excluded.books, oddsAt=excluded.oddsAt, none=excluded.none, imported=excluded.imported WHERE poll_snap.frozen = 0`)
    .bind(s.pid, s.round, s.takenAt, s.cls, s.gameAt, s.lockAt, s.pick == null ? null : String(s.pick), s.pickTxt, s.pickP, s.pickEv, J(s.opts), J(s.props), s.how, s.books, s.oddsAt, s.none, s.imported ? 1 : 0).run();
  return r.meta.changes;
}
export const snapGet = (db, pid, round) => db.prepare('SELECT * FROM poll_snap WHERE pid=? AND round=?').bind(pid, round).first();

/* Close a poll: its prediction is frozen and the poll joins the archive in one step. Closing twice changes nothing.
   A prediction written after the real closing time (found out later) is marked late and never scored. */
export async function closeWrite(db, c) {
  const snap = await snapGet(db, c.pid, c.round), late = snap && snap.takenAt > c.closedAt ? 1 : 0;
  const [, ins] = await db.batch([
    db.prepare('UPDATE poll_snap SET frozen=1 WHERE pid=? AND round=? AND frozen=0').bind(c.pid, c.round),
    db.prepare(`INSERT INTO poll_closed (pid, round, day, sp, cls, gid, teams, q, header, kind, opts, url, gameAt, lockAt, closedAt, closedSrc, seenAt, lastOpenAt, late, nextAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(pid, round) DO NOTHING`)
      .bind(c.pid, c.round, c.day, c.sp, c.cls, c.gid, c.teams, c.q, c.header, c.kind, J(c.opts), c.url, c.gameAt, c.lockAt, c.closedAt, c.closedSrc, c.seenAt, c.lastOpenAt, late, nextTry(0, c.seenAt, c.closedAt))]);
  if (ins.meta.changes) await db.prepare('INSERT INTO poll_fts (rowid, q) VALUES (?, ?)').bind(ins.meta.last_row_id, String(c.words || '').slice(0, 4000)).run();
  return ins.meta.changes;
}
// A better closing time learned later (Real's own field, or an earlier lock time).
export async function closeTime(db, pid, round, at, src, cls) {
  await db.prepare(`UPDATE poll_closed SET closedAt=?1, closedSrc=?2, cls=?3, late=CASE WHEN (SELECT takenAt FROM poll_snap s WHERE s.pid=?4 AND s.round=?5) > ?1 THEN 1 ELSE 0 END WHERE pid=?4 AND round=?5`).bind(at, src, cls, pid, round).run();
  await db.prepare('UPDATE poll_closed SET correct=NULL WHERE pid=? AND round=? AND late=1').bind(pid, round).run();
}
export async function reopenWrite(db, pid, round, now) { return (await db.prepare('UPDATE poll_closed SET reopenedAt=?, nextAt=NULL WHERE pid=? AND round=? AND reopenedAt IS NULL').bind(now, pid, round).run()).meta.changes; }
/* The result, once. Right or wrong comes only from the frozen prediction. Player polls aren't scored: many players can
   hit, and Real's one answer doesn't say who else did. */
export async function settleWrite(db, pid, round, { win, push }, now) {
  const c = await db.prepare("SELECT * FROM poll_closed WHERE pid=? AND round=? AND result='pending' AND reopenedAt IS NULL").bind(pid, round).first(); if (!c) return 0;
  const opts = P(c.opts) || [], w = (win || []).map(String), hit = opts.filter(o => w.includes(String(o.id))), s = await snapGet(db, pid, round);
  const correct = !push && hit.length && s && s.frozen && s.pick != null && !c.late && c.kind !== 'player' ? (w.includes(String(s.pick)) ? 1 : 0) : null;
  return (await db.prepare("UPDATE poll_closed SET result=?, winner=?, winTxt=?, settledAt=?, correct=?, nextAt=NULL WHERE pid=? AND round=? AND result='pending'")
    .bind(push ? 'push' : 'settled', J(w), hit.length ? hit.map(o => o.label).join(', ') : null, now, correct, pid, round).run()).meta.changes;
}
export async function dueList(db, now, n) { return ((await db.prepare("SELECT pid, round, day, sp, gid, kind, opts, closedAt, lockAt, tries FROM poll_closed WHERE result='pending' AND reopenedAt IS NULL AND nextAt IS NOT NULL AND nextAt <= ? ORDER BY nextAt LIMIT ?").bind(now, n).all()).results) || []; }
export async function dueLater(db, r, now, ok) {
  await db.prepare("UPDATE poll_closed SET tries=tries+?, nextAt=? WHERE pid=? AND round=? AND result='pending'").bind(ok ? 1 : 0, ok ? nextTry(r.tries + 1, now, r.closedAt) : now - r.closedAt > KEEP ? null : now + 10 * MIN, r.pid, r.round).run();
}

/* ---------- reading ---------- */
const ET = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
// Midnight Eastern of a YYYY-MM-DD (4 or 5 hours behind UTC, by the season).
export function etStart(d) { if (!/^\d{4}-\d\d-\d\d$/.test(d || '')) return null; for (const h of ['04', '05']) { const t = Date.parse(`${d}T${h}:00:00Z`); if (Number.isFinite(t) && ET(t) === d && ET(t - 1) !== d) return t; } return null; }
const SPS = new Set(['nba', 'ncaam', 'nfl', 'ncaaf', 'nhl', 'soccer']);
const words = q => String(q || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).slice(0, 6).map(w => w.slice(0, 24));
export function closedArgs(sp) {
  const g = k => String(sp.get(k) || ''), cur = /^(\d{12,14})_(\d{1,12})$/.exec(g('cur')), to = etStart(g('to'));
  return { sport: SPS.has(g('sport')) ? g('sport') : '', cls: ['pregame', 'ingame'].includes(g('cls')) ? g('cls') : '', from: etStart(g('from')), to: to == null ? null : etStart(ET(to + 30 * 3600000)),
    q: words(g('q')), cur: cur ? [Number(cur[1]), Number(cur[2])] : null, n: Math.min(50, Math.max(1, Math.floor(Number(g('n'))) || 20)) };
}
export async function closedPage(db, a) {
  await arcReady(db);
  const w = ['c.reopenedAt IS NULL'], b = [];
  if (a.sport) { w.push('c.sp = ?'); b.push(a.sport); } if (a.cls) { w.push('c.cls = ?'); b.push(a.cls); }
  if (a.from) { w.push('c.closedAt >= ?'); b.push(a.from); } if (a.to) { w.push('c.closedAt < ?'); b.push(a.to); }
  if (a.cur) { w.push('(c.closedAt, c.id) < (?, ?)'); b.push(...a.cur); }
  if (a.q.length) { w.push('c.id IN (SELECT rowid FROM poll_fts WHERE poll_fts MATCH ?)'); b.push(a.q.map(t => `"${t}"*`).join(' ')); }
  const rows = ((await db.prepare(`SELECT c.*, s.takenAt, s.pick, s.pickTxt, s.pickP, s.pickEv, s.opts AS sOpts, s.props, s.how, s.books, s.oddsAt, s.none, s.imported, s.pid AS sPid
    FROM poll_closed c LEFT JOIN poll_snap s ON s.pid = c.pid AND s.round = c.round WHERE ${w.join(' AND ')} ORDER BY c.closedAt DESC, c.id DESC LIMIT ?`).bind(...b, a.n + 1).all()).results) || [];
  const page = rows.slice(0, a.n), last = page[page.length - 1];
  return { items: page.map(pub), next: rows.length > a.n ? `${last.closedAt}_${last.id}` : null };
}
function pub(r) {
  const so = P(r.sOpts), win = P(r.winner) || [];
  return { id: r.pid, round: r.round, k: r.id, sp: r.sp, cls: r.cls || null, teams: r.teams, q: r.q, header: r.header, kind: r.kind, url: r.url, gameAt: r.gameAt, lockAt: r.lockAt, closedAt: r.closedAt, closedSrc: r.closedSrc,
    result: r.result, waiting: r.result === 'pending' && r.nextAt != null, winner: r.winTxt, settledAt: r.settledAt, correct: r.correct == null ? null : !!r.correct,
    opts: (so || P(r.opts) || []).slice(0, 12).map(o => ({ label: o.label, p: o.p ?? null, ev: o.ev ?? null, mult: o.mult ?? null, win: win.includes(String(o.id)) })),
    pred: r.sPid == null ? null : { at: r.takenAt, pick: r.pickTxt, p: r.pickP, ev: r.pickEv, props: P(r.props), how: r.how, books: r.books, oddsAt: r.oddsAt, none: r.none, imported: !!r.imported, late: !!r.late } };
}
// Settled picks only: how many were right, by sport and pregame / in-game.
export async function closedHits(db) { await arcReady(db);
  return ((await db.prepare('SELECT sp, cls, SUM(correct) AS w, COUNT(*) AS n FROM poll_closed WHERE correct IS NOT NULL AND reopenedAt IS NULL GROUP BY sp, cls').all()).results) || []; }
