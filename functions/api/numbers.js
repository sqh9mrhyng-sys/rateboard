/* The numbers behind /numbers (Dennis, 2026-12-30). His sign-in only; totals and shares, never who.
   Two sources, and the page says which is which:
   - since November: members by day (user_days), page views (page_views), sign-ups (users);
   - since 2026-12-30: everyone, signed in or not, with time on site, countries and how far down pages people get (lib/visits.js). */
import { isAdminRequest, etDay } from '../../lib/auth.js';
import { visitsReady, flush } from '../../lib/visits.js';
export const AD_KEYS = ['home', 'boosts', 'projections', 'packs', 'otd', 'board', 'polls', 'golf2016', 'leaders', 'top500', 'owners', 'movers', 'tags', 'pricehist', 'guide', 'learn', 'sports', 'about'];   // the pages AD_PAGES (functions/_middleware.js) allows ads on
const H = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow', vary: 'x-rb-token' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: H }), DAY = 86400000, ME = 'dennis';
let MEMO = null;
export async function numbers(env, now = Date.now()) {
  const db = env.RATEBOARD_DB, V = visitsReady(env.VISITS_DB).raw; flush();
  const rest = () => new Promise(r => setImmediate(r));   // between questions, so members' pages aren't held up
  const all = async (q, ...a) => { await rest(); try { return ((await db.prepare(q).bind(...a).all()).results) || []; } catch (e) { return []; } }, one = async (q, ...a) => { const r = (await all(q, ...a))[0]; return r ? Number(Object.values(r)[0]) || 0 : 0; };
  const v = async (q, ...a) => { await rest(); return V.prepare(q).all(...a); }, today = etDay(now), back = n => etDay(now - n * DAY), noon = d => Date.parse(d + 'T17:00:00Z'), since = Number((V.prepare("SELECT v FROM meta WHERE k='since'").get() || {}).v) || now, vday = etDay(since);
  const o = { now, today, since, vday, mday: ((await all('SELECT MIN(day) AS d FROM user_days'))[0] || {}).d || null, pday: ((await all('SELECT MIN(day) AS d FROM page_views'))[0] || {}).d || null };
  const midnight = Date.parse(today + 'T05:00:00Z');   // close enough all year for "new today": within an hour in summer
  o.top = { now: await one('SELECT COUNT(*) AS n FROM user_seen WHERE last >= ? AND key <> ?', now - 15 * 60000, ME), nowG: (await v('SELECT COUNT(DISTINCT id) AS n FROM sess WHERE last >= ? AND member=0', now - 15 * 60000))[0].n,
    members: await one('SELECT COUNT(*) AS n FROM users'), new1: await one('SELECT COUNT(*) AS n FROM users WHERE created >= ?', midnight), new7: await one('SELECT COUNT(*) AS n FROM users WHERE created >= ?', now - 7 * DAY), new30: await one('SELECT COUNT(*) AS n FROM users WHERE created >= ?', now - 30 * DAY),
    was7: await one('SELECT COUNT(*) AS n FROM users WHERE created >= ? AND created < ?', now - 14 * DAY, now - 7 * DAY), was30: await one('SELECT COUNT(*) AS n FROM users WHERE created >= ? AND created < ?', now - 60 * DAY, now - 30 * DAY) };
  // By day, 90 days back (or to the first day there is).
  const from = back(89), M = new Map((await all('SELECT day, COUNT(*) AS n FROM user_days WHERE day >= ? AND key <> ? GROUP BY day', from, ME)).map(r => [r.day, r.n])), G = new Map((await v('SELECT d, COUNT(*) AS n FROM day WHERE member=0 AND d >= ? GROUP BY d', from)).map(r => [r.d, r.n])),
    P = new Map((await all('SELECT day, SUM(n) AS n FROM page_views WHERE day >= ? GROUP BY day', from)).map(r => [r.day, Number(r.n)])), R = new Map();
  const reg = await all('SELECT created FROM users WHERE created > 0 ORDER BY created'); const hr = new Map(); for (const r of reg) { const h = Math.floor(Number(r.created) / 3600000), d = hr.get(h) || hr.set(h, etDay(h * 3600000)).get(h); R.set(d, (R.get(d) || 0) + 1); }
  const SD = new Map((await v('SELECT d, COUNT(*) AS n, SUM(secs) AS s, SUM(views) AS w FROM sess WHERE d >= ? GROUP BY d', from)).map(r => [r.d, r])), first = [o.mday, o.pday].filter(Boolean).sort()[0] || today;
  o.days = []; for (let i = 89; i >= 0; i--) { const d = back(i); if (d < first) continue; const s = SD.get(d); o.days.push({ d, m: o.mday && d >= o.mday ? M.get(d) || 0 : null, g: d >= vday ? G.get(d) || 0 : null, new: R.get(d) || 0, pv: o.pday && d >= o.pday ? P.get(d) || 0 : null, sess: s ? s.n : null, avg: s && s.n ? Math.round(s.s / s.n) : null }); }
  // Different people in each 7 days (counted back from today) and each calendar month.
  const wm = new Map((await all('SELECT CAST((julianday(?) - julianday(day)) / 7 AS INTEGER) AS w, COUNT(DISTINCT key) AS n FROM user_days WHERE day > ? AND key <> ? GROUP BY w', today, back(84), ME)).map(r => [Number(r.w), r.n])), wg = new Map((await v('SELECT CAST((julianday(?) - julianday(d)) / 7 AS INTEGER) AS w, COUNT(DISTINCT id) AS n FROM day WHERE member=0 AND d > ? GROUP BY w', today, back(84))).map(r => [r.w, r.n]));
  o.weeks = []; for (let w = 11; w >= 0; w--) { const a = back(w * 7 + 6), b = back(w * 7); if (!o.mday || b < o.mday) continue; o.weeks.push({ a, b, m: wm.get(w) || 0, g: b >= vday ? wg.get(w) || 0 : null, part: a < o.mday || undefined, gpart: (b >= vday && a < vday) || undefined }); }
  const mm = new Map((await all('SELECT substr(day, 1, 7) AS m, COUNT(DISTINCT key) AS n FROM user_days WHERE key <> ? GROUP BY m', ME)).map(r => [r.m, r.n])), mg = new Map((await v('SELECT substr(d, 1, 7) AS m, COUNT(DISTINCT id) AS n FROM day WHERE member=0 GROUP BY m')).map(r => [r.m, r.n])), mp = new Map((await all('SELECT substr(day, 1, 7) AS m, SUM(n) AS n FROM page_views GROUP BY m')).map(r => [r.m, Number(r.n)]));
  o.months = [...new Set([...mm.keys(), ...mg.keys(), ...mp.keys()])].sort().slice(-13).map(m => ({ m, u: mm.has(m) ? mm.get(m) : null, g: m >= vday.slice(0, 7) ? mg.get(m) || 0 : null, pv: mp.has(m) ? mp.get(m) : null, now: m === today.slice(0, 7) || undefined, part: (o.mday && o.mday.slice(0, 7) === m && o.mday.slice(8) > '01') || undefined }));
  const d30 = back(29), d7 = back(6);
  o.month = { m: await one('SELECT COUNT(DISTINCT key) AS n FROM user_days WHERE day >= ? AND key <> ?', d30, ME), g: (await v('SELECT COUNT(DISTINCT id) AS n FROM day WHERE member=0 AND d >= ?', d30))[0].n, pv: await one('SELECT SUM(n) AS n FROM page_views WHERE day >= ?', d30), pvWas: await one('SELECT SUM(n) AS n FROM page_views WHERE day >= ? AND day < ?', back(59), d30), mWas: await one('SELECT COUNT(DISTINCT key) AS n FROM user_days WHERE day >= ? AND day < ? AND key <> ?', back(59), d30, ME) };
  // A comparison only when the 30 days before were counted in full.
  if (!o.pday || o.pday > back(59)) o.month.pvWas = 0; if (!o.mday || o.mday > back(59)) o.month.mWas = 0;
  o.week = { m: await one('SELECT COUNT(DISTINCT key) AS n FROM user_days WHERE day >= ? AND key <> ?', d7, ME), g: (await v('SELECT COUNT(DISTINCT id) AS n FROM day WHERE member=0 AND d >= ?', d7))[0].n, mWas: await one('SELECT COUNT(DISTINCT key) AS n FROM user_days WHERE day >= ? AND day < ? AND key <> ?', back(13), d7, ME) };
  if (!o.mday || o.mday > back(13)) o.week.mWas = 0;
  // Came back = here on two or more different days in the last 30. How many days each member came.
  const fr = await all('SELECT n, COUNT(*) AS c FROM (SELECT key, COUNT(*) AS n FROM user_days WHERE day >= ? AND key <> ? GROUP BY key) GROUP BY n', d30, ME), fg = (await v('SELECT n, COUNT(*) AS c FROM (SELECT id, COUNT(*) AS n FROM day WHERE member=0 AND d >= ? GROUP BY id) GROUP BY n', d30)), cnt = (l, a, b) => l.filter(x => x.n >= a && x.n <= b).reduce((t, x) => t + Number(x.c), 0);
  o.back = { m: { n: cnt(fr, 1, 99), back: cnt(fr, 2, 99) }, g: { n: cnt(fg, 1, 99), back: cnt(fg, 2, 99) } }; o.freq = [['1 day', 1, 1], ['2 to 5 days', 2, 5], ['6 to 14 days', 6, 14], ['15 or more days', 15, 99]].map(([n, a, b]) => ({ n, c: cnt(fr, a, b) }));
  /* Of the people who signed up in a week, how many came back in days 1-7, 8-14 and 22-28 after. A week too recent for one is left blank. */
  const from1 = Math.max(now - 70 * DAY, o.mday ? noon(o.mday) - 12 * 3600000 : now), jd = Math.floor(noon(today) / DAY + 2440587.5 - .5), C = new Map(), U = new Map();
  for (const r of await all("SELECT key, CAST(julianday(date(created / 1000 - 18000, 'unixepoch')) AS INTEGER) AS j FROM users WHERE created >= ? AND key <> ?", from1, ME)) U.set(r.key, { j: Number(r.j), w1: 0, w2: 0, w4: 0 });
  for (let i = U.size ? 70 : -1; i >= 0; i--) for (const r of await all('SELECT key FROM user_days WHERE day = ?', back(i))) { const u = U.get(r.key), a = u ? jd - i - u.j : 0; if (a >= 1 && a <= 7) u.w1 = 1; else if (a >= 8 && a <= 14) u.w2 = 1; else if (a >= 22 && a <= 28) u.w4 = 1; }
  for (const r of U.values()) { const w = Math.floor((jd - r.j) / 7), c = C.get(w) || C.set(w, { n: 0, w1: 0, w2: 0, w4: 0 }).get(w); c.n++; for (const k of ['w1', 'w2', 'w4']) c[k] += r[k]; }
  o.cohorts = [...C].filter(([w]) => w >= 0 && w < 10).sort((a, b) => a[0] - b[0]).map(([w, c]) => ({ a: back(w * 7 + 6), b: back(w * 7), n: c.n, w1: w >= 1 ? c.w1 : null, w2: w >= 2 ? c.w2 : null, w4: w >= 4 ? c.w4 : null }));
  // Visits. A visit ends after half an hour with nothing; time is only time someone is using the page.
  const S = (await v('SELECT COUNT(*) AS n, SUM(secs) AS s, SUM(views) AS w, SUM(member) AS m, SUM(CASE WHEN member=1 THEN secs END) AS ms, SUM(views <= 1 AND secs < 10) AS bounce FROM sess WHERE d >= ?', d30))[0];
  o.sess = { n: S.n, avg: S.n ? S.s / S.n : null, views: S.n ? S.w / S.n : null, mAvg: S.m ? S.ms / S.m : null, gAvg: S.n - S.m ? (S.s - (S.ms || 0)) / (S.n - S.m) : null, short: S.n ? S.bounce / S.n : null };
  const cc = (await v('SELECT cc, COUNT(*) AS n FROM who WHERE last >= ? GROUP BY cc ORDER BY n DESC', d30)); o.countries = cc.filter(x => x.cc).map(x => ({ cc: x.cc, n: x.n })); o.noCountry = cc.filter(x => !x.cc).reduce((a, x) => a + x.n, 0);
  // Features: opens from page_views (30 days), different people and time from the new counting.
  const pv30 = new Map(); for (const r of await all('SELECT page, SUM(n) AS n FROM page_views WHERE day >= ? GROUP BY page', d30)) pv30.set(r.page, Number(r.n)); const pw = new Map((await v('SELECT p, COUNT(DISTINCT id) AS n FROM pagewho WHERE d >= ? GROUP BY p', d30)).map(r => [r.p, r.n])), pg = new Map((await v('SELECT p, SUM(views) AS w, SUM(mid) AS mid, SUM(low) AS low, SUM(secs) AS s FROM page WHERE d >= ? GROUP BY p', d30)).map(r => [r.p, r]));
  o.pages = [...new Set([...pv30.keys(), ...pg.keys()])].map(p => { const g = pg.get(p) || {}; return { p, pv: pv30.get(p) || 0, people: pw.get(p) || 0, seen: g.w || 0, secs: g.s || 0 }; }).sort((a, b) => b.pv - a.pv || b.seen - a.seen);
  /* Ad spots: one ad at the top of a page is seen on every open; the middle and end only when someone gets that far, measured since
     the new counting began and applied to all the opens. */
  o.ads = AD_KEYS.map(p => { const g = pg.get(p) || {}, n = Math.max(pv30.get(p) || 0, g.w || 0); return { p, pv: n, seen: g.w || 0, mid: g.w >= 30 ? Math.min(1, g.mid / g.w) : null, low: g.w >= 30 ? Math.min(1, g.low / g.w) : null }; }).filter(x => x.pv).sort((a, b) => b.pv - a.pv);
  const T = (await v(`SELECT SUM(views) AS w, SUM(mid) AS mid, SUM(low) AS low FROM page WHERE d >= ? AND p IN (${AD_KEYS.map(() => '?').join(',')})`, d30, ...AD_KEYS))[0]; o.adShare = { seen: T.w || 0, mid: T.w >= 100 ? T.mid / T.w : null, low: T.w >= 100 ? T.low / T.w : null };
  const pvd = o.pday ? Math.min(30, Math.round((noon(today) - noon(o.pday)) / DAY) + 1) : 0; o.pvDays = pvd;
  // Every account ever made that still exists, added up by day.
  let t = 0; o.growth = [...R].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([d, n]) => [d, t += n]); o.noDate = o.top.members - t;
  return o;
}
export async function onRequest({ request, env }) {
  if (!(await isAdminRequest(env, request))) return json({ error: 'Not available.' }, 403);
  if (request.method !== 'GET') return json({ error: 'Unknown.' }, 404);
  if (!MEMO || Date.now() - MEMO.at > 60000) MEMO = { at: Date.now(), o: await numbers(env) };
  return json(MEMO.o);
}
