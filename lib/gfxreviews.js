/* Ratings on Graphics (Dennis, 2026-12-26: "a rating system so people can submit a graphic they got from a user and
   rating ... accurate times and descriptions"). A review is a graphic the member got, 1-5 stars, what it was like, and
   when they asked for it and got it. One member counts once in a creator's rating (the average of their own reviews),
   so nobody can lift or sink someone by posting many. Pictures sit with the creators' ones, saved under "review:<member>"
   so a creator's own clean-up never touches them. */
export const RV_DDL = ['CREATE TABLE IF NOT EXISTS gfx_reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, creator TEXT, who TEXT, stars INTEGER, text TEXT, style TEXT, img TEXT, asked INTEGER, got INTEGER, ts INTEGER, edited INTEGER)',
  'CREATE INDEX IF NOT EXISTS gfx_reviews_c ON gfx_reviews (creator, ts)',
  "CREATE TABLE IF NOT EXISTS gfx_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, who TEXT, review INTEGER, creator TEXT, target TEXT, why TEXT, stars INTEGER, text TEXT, img TEXT, status TEXT DEFAULT 'open')"];
export const RV_MAX = 10;   // reviews one member can leave one creator (one per graphic)
const low = s => String(s || '').toLowerCase(), DAY = 86400000;
/* Weighted so a single 5-star review doesn't outrank dozens of great ones: everyone starts from three 3.5s. */
export function ratingOf(list) {
  if (!list.length) return null;
  const per = new Map(); for (const r of list) { const p = per.get(low(r.who)) || [0, 0]; p[0] += Number(r.stars); p[1]++; per.set(low(r.who), p); }
  const m = [...per.values()].map(([s, n]) => s / n), sum = m.reduce((a, b) => a + b, 0), dist = [0, 0, 0, 0, 0];
  for (const x of m) dist[Math.max(1, Math.min(5, Math.round(x))) - 1]++;
  const took = list.filter(r => r.asked && r.got).sort((a, b) => b.got - a.got).slice(0, 25).map(r => r.got - r.asked).sort((a, b) => a - b), h = took.length >> 1;
  return { n: list.length, by: m.length, avg: Math.round(sum / m.length * 10) / 10, score: Math.round((sum + 3 * 3.5) / (m.length + 3) * 1000) / 1000, dist,
    took: took.length ? Math.round(took.length % 2 ? took[h] : (took[h - 1] + took[h]) / 2) : null, tookN: took.length };
}
// The form's fields, checked. Times are either both given and possible, or both left out.
export function cleanReview(b, now = Date.now()) {
  const stars = Number(b.stars); if (![1, 2, 3, 4, 5].includes(stars)) return { error: 'Pick 1 to 5 stars.' };
  const text = String(b.text || '').replace(/[\u0000-\u0009\u000b-\u001f]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 600);
  if (text.length < 10) return { error: 'Describe what you got, in at least a few words.' };
  let asked = null, got = null;
  if (!b.noTimes) { asked = Math.round(Number(b.asked)); got = Math.round(Number(b.got));
    if (!(asked > 0) || !(got > 0)) return { error: 'Add when you asked and when you got it, or tick that you don\'t remember.' };
    if (got > now + 5 * 60000 || asked > now + 5 * 60000) return { error: 'Those times are in the future - check the dates.' };
    if (got < asked) return { error: 'You can\'t get it before you asked - check the times.' };
    if (asked < now - 730 * DAY) return { error: 'That\'s over two years ago - check the dates.' }; }
  return { v: { stars, text, asked, got, style: String(b.style || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 40) || null } };
}
