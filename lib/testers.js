/* Testers (Dennis, 2026-11-25: "give people perms to the part of site I need testers"). Pages still being built are
   Dennis's only, plus the members in KV tester_access_v1 = { "/otd-opt": ["key", ...] }. The Testers page that edited the
   list is gone (Dennis, 2026-12-30); whoever was on it keeps their access. */
// OTD breakdown went public (Dennis, 2026-11-25 08:14 AK); its Optimized tab stays for testers.
export const TESTER_PAGES = { '/otd-opt': 'OTD Optimized' };
export const TESTER_KV = 'tester_access_v1';
export async function testerMap(env) { try { return JSON.parse((await env.RATEBOARD_KV.get(TESTER_KV)) || '{}') || {}; } catch (e) { return {}; } }
// Pages this member may test (every one for Dennis).
export async function testerPagesFor(env, who) {
  const w = String(who || '').toLowerCase(); if (!w) return [];
  if (w === 'dennis') return Object.keys(TESTER_PAGES);
  const m = await testerMap(env); return Object.keys(TESTER_PAGES).filter(p => (m[p] || []).includes(w));
}
