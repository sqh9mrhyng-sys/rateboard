/* A view-only link to My Analytics (Dennis, 2026-12-29: "Open the page to @edit with my stats and give me URL to send him").
   Whoever has the link sees his stats and nothing else: no changes, no notes, no trading partners' names, no rax bought with
   money, no sync, backups or files. Only the link's fingerprint is kept here; he can switch it off on Data & Sync. */
import crypto from 'node:crypto';
const PRINT = '5e2e213087cfe4a602ea4439bcb9000b0043105f6cbcb811118c720d14295fcf';
export const isShareReq = request => { const t = request.headers.get('x-mine-share') || ''; if (t.length < 24 || t.length > 80) return false; return crypto.timingSafeEqual(crypto.createHash('sha256').update(t).digest(), Buffer.from(PRINT, 'hex')); };
/* The main file with the private parts taken out. Totals are untouched. */
export function shareCore(core) {
  const TY = Object.keys(core.types), dep = TY.indexOf('deposit'), tx = { ...core.tx, d: core.tx.d.map((v, i) => core.tx.w[i] >= 0 || core.tx.ty[i] === dep ? -1 : v), u: core.tx.u.map(() => 0) };
  // Real's wording can name the other person: any that does is dropped, and so is wording no longer used by a record.
  const names = new Set(core.people.filter(Boolean).map(n => String(n).toLowerCase())), says = s => /@/.test(s) || String(s).toLowerCase().split(/[^a-z0-9._-]+/).some(w => w.length > 2 && names.has(w.replace(/[.\-]+$/, '')));
  const mine = new Set(core.tx.d), fixed = new Set([...core.tx.v, ...core.tx.pt]); tx.d = tx.d.map(v => v >= 0 && says(core.str[v]) ? -1 : v); const now = new Set(tx.d);
  const str = core.str.map((s, i) => mine.has(i) && !now.has(i) && !fixed.has(i) ? '' : s);
  return { ...core, share: 1, types: { ...core.types, deposit: 'Other rax' }, tx, str, people: core.people.map((n, i) => 'Collector ' + (i + 1)), notes: {},
    groups: core.groups.map(g => ({ ...g, site: 0 })), q: { ...core.q, info: {}, size: null, disk: null, src: core.q.src.map(({ err, errAt, ...s }) => s) } };
}
