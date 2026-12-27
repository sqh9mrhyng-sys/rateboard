// Graphics marketplace (2026-11-19, Dennis: "/graphics - Creator, Browse, Contests").
//
// Creators list their graphic styles, each with a price range and example images; Browse shows every creator
// with their best 3-6 styles. Contests comes later.
//
//   GET  /api/gfx?op=list            creators with their styles (signed-in members)
//   GET  /api/gfx?op=mine            your creator profile
//   POST /api/gfx?op=save            save your profile + styles   {profile:{link,bio,open,hidden,unit}, styles:[...]}
//   POST /api/gfx?op=upload          one image, already shrunk to WebP by the page   {data:'<base64>'}
//   POST /api/gfx?op=delimg          {id} delete one of your images
//   GET  /api/gfx?op=reviews&u=      a creator's reviews; reviewers' names only for signed-in members
//   POST /api/gfx?op=review          leave one, or change yours {id}   {u, stars, text, style, asked, got, noTimes, data, thumb}
//   POST /api/gfx?op=delreview       {id} yours (or any, for Dennis)
//   POST /api/gfx?op=reportreview    {id, why} goes to Dennis's admin inbox
//   POST /api/gfx?op=remove          {key, off} Dennis only: takes a creator off Browse (off:false puts them back)
//   GET  /api/gfx?img=<id>           an image (public, cached for good - ids never change)
//
// Images live on the server's disk (DATA_DIR/gfx), never in the database. Limits: 1.5 MB an image,
// 400 images a creator, 60 styles, 50 designs a style (the 6 limit removed 2026-11-20).
import { sessionKey, allow, ADMINS } from '../../lib/auth.js';
import { RV_DDL, RV_MAX, ratingOf, cleanReview } from '../../lib/gfxreviews.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DIR = path.join(process.env.DATA_DIR || '/opt/rax/data', 'gfx');
const MAX_BYTES = 1500 * 1024, MAX_IMGS = 400, MAX_STYLES = 60, MAX_STYLE_IMGS = 50;   // styles: no real limit (Dennis, 2026-11-19)
const DDL = [
  'CREATE TABLE IF NOT EXISTS gfx_creators (key TEXT PRIMARY KEY, link TEXT, bio TEXT, open INTEGER DEFAULT 1, hidden INTEGER DEFAULT 0, unit TEXT, styles TEXT, updatedAt INTEGER, createdAt INTEGER)',
  'CREATE TABLE IF NOT EXISTS gfx_imgs (id TEXT PRIMARY KEY, key TEXT, bytes INTEGER, type TEXT, at INTEGER)'
];
let ready = false;
async function prep(db) { if (ready) return; for (const d of [...DDL, ...RV_DDL]) await db.prepare(d).run();
  try { await db.prepare('ALTER TABLE gfx_creators ADD COLUMN bg TEXT').run(); } catch (e) {}   // card background (2026-11-19)
  // Taken off by Dennis (2026-12-26). Apart from `hidden`, which is the creator's own switch: saving never clears this.
  try { await db.prepare('ALTER TABLE gfx_creators ADD COLUMN removed INTEGER').run(); } catch (e) {}
  ready = true; }
// Card looks: rarity:background (2026-11-19). Old saves were the background alone (Iconic).
const LOOKS = { iconic: ['swirl', 'bolt', 'hex', 'shards', 'rings', 'camo', 'stripes', 'dots'], mystic: ['camo', 'stripes', 'dots', 'rings', 'hex', 'bolt'], legendary: ['camo', 'stripes', 'dots', 'rings', 'shards', 'hex'] };
const look = v => { const [r, b] = String(v || '').includes(':') ? String(v).split(':') : ['iconic', String(v || '')]; return LOOKS[r] && LOOKS[r].includes(b) ? r + ':' + b : 'iconic:swirl'; };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const num = v => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 && n <= 10000000 ? n : null; };
const sniff = b => b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp'
  : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG' ? 'image/png' : null;
// Profile links: realapp.com/u/<Real username>. A pasted link (kept for later) must be on Real's own domains.
const realLink = v => { const s = str(v, 200); return /^https:\/\/(www\.)?(realapp\.com|realsports\.io)\/[A-Za-z0-9/_\-@.?=&]+$/.test(s) ? s : ''; };

const thumbBuf = v => { if (!v) return null; try { const t = Buffer.from(String(v).replace(/^data:[^,]+,/, ''), 'base64'); return sniff(t) && t.length <= 400 * 1024 ? t : null; } catch (e) { return null; } };
function cleanStyles(list, mine) {
  const out = [];
  for (const s of (Array.isArray(list) ? list : []).slice(0, MAX_STYLES)) {
    const name = str(s && s.name, 40); if (!name) continue;
    let lo = num(s.min), hi = num(s.max); if (lo != null && hi != null && hi < lo) [lo, hi] = [hi, lo];
    const imgs = (Array.isArray(s.imgs) ? s.imgs : []).map(x => str(x, 40)).filter(x => mine.has(x)).slice(0, MAX_STYLE_IMGS);
    // Size of each design in the circle, 50-150 (%); 100 is left out.
    const sz = {}; if (s.sz && typeof s.sz === 'object') for (const id of imgs) { const v = Math.round(Number(s.sz[id])); if (v >= 50 && v <= 150 && v !== 100) sz[id] = v; }
    // Position of each design in the circle: [x, y] in % of the circle, -60 to 60; centered is left out.
    const off = {}; if (s.off && typeof s.off === 'object') for (const id of imgs) { const v = s.off[id]; if (Array.isArray(v)) { const x = Math.round(Number(v[0])) || 0, y = Math.round(Number(v[1])) || 0;
      if ((x || y) && Math.abs(x) <= 60 && Math.abs(y) <= 60) off[id] = [x, y]; } }
    // Card look of each design (rarity:background), picked per design (2026-11-19).
    const lk = {}; if (s.lk && typeof s.lk === 'object') for (const id of imgs) if (s.lk[id]) lk[id] = look(s.lk[id]);
    out.push({ id: str(s.id, 20) || crypto.randomBytes(5).toString('hex'), name, min: lo, max: hi, imgs, sz, off, lk });
  }
  return out;
}

// Their Real username (from Swaps sign-up) for the profile link; the board name if they never signed up.
async function realNames(db) {
  const rs = {}; try { for (const u of ((await db.prepare('SELECT key, rsUser FROM swap_users WHERE rsUser IS NOT NULL').all()).results || [])) rs[String(u.key).toLowerCase()] = u.rsUser; } catch (e) {}
  // The Real username they linked on /username wins (2026-11-25: a member renamed there and Graphics still showed his old name).
  try { for (const u of ((await db.prepare("SELECT key, rsName FROM users WHERE rsName IS NOT NULL AND rsName <> ''").all()).results || [])) rs[String(u.key).toLowerCase()] = u.rsName; } catch (e) {}
  return rs;
}
// A creator on Browse by the name shown there (or their site name).
async function creatorKey(db, rs, u) { if (!u) return null; const l = ((await db.prepare('SELECT key FROM gfx_creators WHERE COALESCE(hidden,0)=0 AND COALESCE(removed,0)=0').all()).results || []).map(r => r.key);
  return l.find(k => String(nameOf(rs, k)).toLowerCase() === u) || l.find(k => String(k).toLowerCase() === u) || null; }
const nameOf = (rs, k) => rs[String(k).toLowerCase()] || k;
const drop = id => { try { fs.unlinkSync(path.join(DIR, id)); } catch (e) {} fs.rmSync(path.join(DIR, id + '_t'), { force: true }); };

export async function onRequest(ctx) {
  const { request, env } = ctx, url = new URL(request.url), db = env.RATEBOARD_DB;
  // Images: public by id (they're portfolio pieces), cached for good.
  const img = url.searchParams.get('img');
  if (img) {
    if (!/^[a-f0-9]{24}$/.test(img)) return new Response('Not found', { status: 404 });
    // &t=1: the small copy for tiles (2026-11-20 - full iPhone PNGs were ~1 MB each and made Browse slow), if there is one.
    let f = path.join(DIR, img); if (url.searchParams.get('t') && fs.existsSync(f + '_t')) f += '_t';
    try { const b = fs.readFileSync(f); return new Response(b, { headers: { 'content-type': sniff(b) || 'application/octet-stream', 'cache-control': 'public, max-age=31536000, immutable' } }); }
    catch (e) { return new Response('Not found', { status: 404 }); }
  }
  await prep(db);
  // Open to anyone with the link (2026-11-19, Dennis: "open the page where outside people can access it but only if
  // they know the URL"): Browse needs no sign-in; making a creator profile needs a member sign-in. Not in the menu.
  const op = url.searchParams.get('op') || 'list';
  const me = await sessionKey(env, request);
  if ((op === 'list' || op === 'reviews') && !me) { const ip = request.headers.get('cf-connecting-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'anon';
    if (!(await allow(url.origin, 'gfxlist:' + ip, 120, 600))) return json({ error: 'Too many requests - try again in a few minutes.' }, 429); }
  else if (!me) return json({ error: 'Sign in first.' }, 401);

  if (op === 'list') {
    const rows = ((await db.prepare('SELECT key, link, bio, open, unit, bg, styles, updatedAt FROM gfx_creators WHERE COALESCE(hidden,0)=0 AND COALESCE(removed,0)=0').all()).results) || [];
    const rs = await realNames(db);
    const rv = new Map(); for (const r of ((await db.prepare('SELECT creator, who, stars, asked, got FROM gfx_reviews').all()).results || [])) (rv.get(r.creator) || rv.set(r.creator, []).get(r.creator)).push(r);
    const boss = ADMINS.includes(String(me || '').toLowerCase());
    const creators = rows.map(r => { let st = []; try { st = JSON.parse(r.styles || '[]') || []; } catch (e) {}
      // Every style with a design, in the creator's order (6 limit removed 2026-11-20).
      st = st.filter(s => s.imgs && s.imgs.length).slice(0, MAX_STYLES);
      const name = rs[String(r.key).toLowerCase()] || r.key;
      return { user: name, link: 'https://www.realapp.com/u/' + encodeURIComponent(name), bio: r.bio || '', open: !!r.open, unit: 'rax', bg: look(r.bg), styles: st, updatedAt: r.updatedAt, rating: ratingOf(rv.get(r.key) || []), mine: me === r.key || undefined, ...(boss ? { key: r.key } : {}) }; })
      .filter(c => c.styles.length).sort((a, b) => (b.open - a.open) || (b.updatedAt - a.updatedAt));
    if (boss) { const off = ((await db.prepare('SELECT key, removed FROM gfx_creators WHERE COALESCE(removed,0)>0 ORDER BY removed DESC').all()).results) || []; return json({ creators, me, boss: true, off: off.map(r => ({ key: r.key, user: nameOf(rs, r.key), at: Number(r.removed) })) }); }
    return json({ creators, me });
  }
  if (op === 'reviews') {
    const rs = await realNames(db), u = str(url.searchParams.get('u'), 60).toLowerCase(), key = await creatorKey(db, rs, u); if (!key) return json({ error: 'That creator isn\'t on Graphics.' }, 404);
    const rows = ((await db.prepare('SELECT * FROM gfx_reviews WHERE creator=? ORDER BY ts DESC LIMIT 300').bind(key).all()).results) || [], owner = ADMINS.includes(String(me || '').toLowerCase());
    return json({ rating: ratingOf(rows), me: me || null, isCreator: me === key, owner: owner || undefined,
      reviews: rows.map(r => ({ id: r.id, by: me ? nameOf(rs, r.who) : null, own: r.who === me || undefined, stars: r.stars, text: r.text, style: r.style, img: r.img, asked: r.asked, got: r.got, ts: r.ts, edited: r.edited })) });
  }
  if (op === 'mine') {
    const r = await db.prepare('SELECT link, bio, open, hidden, unit, bg, styles, removed FROM gfx_creators WHERE key=?').bind(me).first();
    const imgs = ((await db.prepare('SELECT id FROM gfx_imgs WHERE key=? ORDER BY at').bind(me).all()).results || []).map(x => x.id);
    let styles = []; try { styles = JSON.parse((r && r.styles) || '[]') || []; } catch (e) {}
    return json({ me, removed: r && Number(r.removed) > 0 || undefined, profile: r ? { link: r.link || '', bio: r.bio || '', open: !!r.open, hidden: !!r.hidden, unit: r.unit || 'rax', bg: look(r.bg) } : null, styles, imgs,
      noThumb: imgs.filter(id => !fs.existsSync(path.join(DIR, id + '_t'))) });
  }
  if (request.method !== 'POST') return json({ error: 'POST only.' }, 405);
  let b = {}; try { b = await request.json(); } catch (e) { return json({ error: 'Bad request.' }, 400); }

  if (op === 'remove') {
    if (!ADMINS.includes(String(me).toLowerCase())) return json({ error: 'Only Dennis can do this.' }, 403);
    const k = str(b.key, 60), r = await db.prepare('SELECT key FROM gfx_creators WHERE key=?').bind(k).first(); if (!r) return json({ error: 'That creator is gone.' }, 404);
    await db.prepare('UPDATE gfx_creators SET removed=? WHERE key=?').bind(b.off === false ? 0 : Date.now(), r.key).run(); return json({ ok: true });
  }
  if (op === 'review') {
    if (!(await allow(url.origin, 'gfxrv:' + me, 12, 3600))) return json({ error: 'That\'s a lot of reviews this hour - try again later.' }, 429);
    const c = cleanReview(b); if (c.error) return json({ error: c.error }, 400); const v = c.v, now = Date.now();
    const old = b.id ? await db.prepare('SELECT * FROM gfx_reviews WHERE id=? AND who=?').bind(Number(b.id), me).first() : null; if (b.id && !old) return json({ error: 'That review isn\'t yours or is gone.' }, 404);
    const rs = await realNames(db), key = old ? old.creator : await creatorKey(db, rs, str(b.u, 60).toLowerCase()); if (!key) return json({ error: 'Pick a creator from the list.' }, 404);
    if (key === me) return json({ error: 'You can\'t review yourself.' }, 400);
    if (!old && Number((await db.prepare('SELECT COUNT(*) AS n FROM gfx_reviews WHERE creator=? AND who=?').bind(key, me).first()).n) >= RV_MAX) return json({ error: `You've left ${RV_MAX} reviews for them - change or delete one instead.` }, 400);
    let img = old ? old.img : null;
    if (b.data || !old) { let buf = null; try { buf = Buffer.from(String(b.data || '').replace(/^data:[^,]+,/, ''), 'base64'); } catch (e) {}
      if (!buf || !buf.length) return json({ error: 'Add the graphic you got.' }, 400); const type = sniff(buf); if (!type) return json({ error: 'The graphic must be a JPG, PNG or WebP image.' }, 400);
      if (buf.length > MAX_BYTES) return json({ error: 'That image is too big even after shrinking - try a smaller one.' }, 400);
      img = crypto.randomBytes(12).toString('hex'); fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(path.join(DIR, img), buf); const tb = thumbBuf(b.thumb); if (tb) fs.writeFileSync(path.join(DIR, img + '_t'), tb);
      await db.prepare('INSERT INTO gfx_imgs (id, key, bytes, type, at) VALUES (?, ?, ?, ?, ?)').bind(img, 'review:' + me, buf.length, type, now).run(); }
    if (old) { await db.prepare('UPDATE gfx_reviews SET stars=?, text=?, style=?, img=?, asked=?, got=?, edited=? WHERE id=?').bind(v.stars, v.text, v.style, img, v.asked, v.got, now, old.id).run();
      if (img !== old.img) { await db.prepare('DELETE FROM gfx_imgs WHERE id=?').bind(old.img).run(); drop(old.img); } }
    else await db.prepare('INSERT INTO gfx_reviews (creator, who, stars, text, style, img, asked, got, ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(key, me, v.stars, v.text, v.style, img, v.asked, v.got, now).run();
    return json({ ok: true });
  }
  if (op === 'delreview') {
    const r = await db.prepare('SELECT * FROM gfx_reviews WHERE id=?').bind(Number(b.id)).first(); if (!r || (r.who !== me && !ADMINS.includes(String(me).toLowerCase()))) return json({ error: 'That review isn\'t yours or is gone.' }, 404);
    await db.prepare('DELETE FROM gfx_reviews WHERE id=?').bind(r.id).run(); await db.prepare('DELETE FROM gfx_imgs WHERE id=?').bind(r.img).run(); drop(r.img); return json({ ok: true });
  }
  if (op === 'reportreview') {
    if (!(await allow(url.origin, 'gfxrp:' + me, 10, 3600))) return json({ error: 'That\'s a lot of reports - try again later.' }, 429);
    const r = await db.prepare('SELECT * FROM gfx_reviews WHERE id=?').bind(Number(b.id)).first(); if (!r) return json({ error: 'That review is gone.' }, 404); if (r.who === me) return json({ error: 'That\'s your own review - you can delete it.' }, 400);
    const why = str(b.why, 500); if (why.length < 5) return json({ error: 'Say what\'s wrong with it.' }, 400);
    if (await db.prepare("SELECT id FROM gfx_reports WHERE review=? AND who=? AND status='open'").bind(r.id, me).first()) return json({ error: 'You already reported this one.' }, 400);
    await db.prepare("INSERT INTO gfx_reports (ts, who, review, creator, target, why, stars, text, img, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open')").bind(Date.now(), me, r.id, r.creator, r.who, why, r.stars, r.text, r.img).run(); return json({ ok: true });
  }

  if (op === 'upload') {
    if (!(await allow(url.origin, 'gfxup:' + me, 40, 3600))) return json({ error: 'Too many uploads this hour - try again later.' }, 429);
    const n = await db.prepare('SELECT COUNT(*) AS n FROM gfx_imgs WHERE key=?').bind(me).first();
    if (Number(n && n.n) >= MAX_IMGS) return json({ error: `You can keep up to ${MAX_IMGS} images - delete some first.` }, 400);
    let buf; try { buf = Buffer.from(String(b.data || '').replace(/^data:[^,]+,/, ''), 'base64'); } catch (e) { return json({ error: 'Bad image.' }, 400); }
    const type = sniff(buf); if (!type) return json({ error: 'Images must be JPG, PNG or WebP.' }, 400);
    if (buf.length > MAX_BYTES) return json({ error: 'That image is too big even after shrinking - try a smaller one.' }, 400);
    const id = crypto.randomBytes(12).toString('hex');
    fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(path.join(DIR, id), buf);
    const tb = thumbBuf(b.thumb); if (tb) fs.writeFileSync(path.join(DIR, id + '_t'), tb);
    await db.prepare('INSERT INTO gfx_imgs (id, key, bytes, type, at) VALUES (?, ?, ?, ?, ?)').bind(id, me, buf.length, type, Date.now()).run();
    return json({ ok: true, id });
  }
  // The small copy of one of your images, made by your phone (for images uploaded before small copies existed).
  if (op === 'thumb') {
    const id = str(b.id, 40); const r = await db.prepare('SELECT id FROM gfx_imgs WHERE id=? AND key=?').bind(id, me).first();
    if (!r) return json({ error: 'Not your image.' }, 404);
    const tb = thumbBuf(b.data); if (!tb) return json({ error: 'Bad image.' }, 400);
    fs.writeFileSync(path.join(DIR, id + '_t'), tb); return json({ ok: true });
  }
  if (op === 'delimg') {
    const id = str(b.id, 40); const r = await db.prepare('SELECT id FROM gfx_imgs WHERE id=? AND key=?').bind(id, me).first();
    if (!r) return json({ error: 'Not your image.' }, 404);
    await db.prepare('DELETE FROM gfx_imgs WHERE id=?').bind(id).run(); try { fs.unlinkSync(path.join(DIR, id)); fs.rmSync(path.join(DIR, id + '_t'), { force: true }); } catch (e) {}
    return json({ ok: true });
  }
  if (op === 'save') {
    if (!(await allow(url.origin, 'gfxsave:' + me, 60, 600))) return json({ error: 'Too many saves - wait a minute.' }, 429);
    const mine = new Set(((await db.prepare('SELECT id FROM gfx_imgs WHERE key=?').bind(me).all()).results || []).map(x => x.id));
    const p = b.profile || {}, styles = cleanStyles(b.styles, mine), now = Date.now();
    await db.prepare(`INSERT INTO gfx_creators (key, link, bio, open, hidden, unit, bg, styles, updatedAt, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET link=excluded.link, bio=excluded.bio, open=excluded.open, hidden=excluded.hidden, unit=excluded.unit, bg=excluded.bg, styles=excluded.styles, updatedAt=excluded.updatedAt`)
      .bind(me, realLink(p.link), str(p.bio, 40), p.open === false ? 0 : 1, p.hidden ? 1 : 0, 'rax', look(p.bg), JSON.stringify(styles), now, now).run();
    // Images uploaded over an hour ago that no style uses any more are deleted, so they don't count against the limit.
    const used = new Set(styles.flatMap(s => s.imgs));
    const old = ((await db.prepare('SELECT id FROM gfx_imgs WHERE key=? AND at<?').bind(me, now - 3600e3).all()).results || []).filter(x => !used.has(x.id));
    for (const x of old) { await db.prepare('DELETE FROM gfx_imgs WHERE id=?').bind(x.id).run(); try { fs.unlinkSync(path.join(DIR, x.id)); fs.rmSync(path.join(DIR, x.id + '_t'), { force: true }); } catch (e) {} }
    return json({ ok: true, styles, linkOk: !p.link || !!realLink(p.link) });
  }
  return json({ error: 'Unknown op.' }, 400);
}
