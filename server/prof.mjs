/* What holds a process up (2026-12-31): the jobs process stopped for 25 seconds at a time, and the per-query times didn't explain it.
   This samples where the process is for 90 seconds and adds the time up by the site's own code (function, file, line - never data),
   and measures how long each stop was. Shown at /__status as jobsProf. */
import inspector from 'node:inspector';
export function stops(limit = 1500) { const S = { list: [], total: 0, since: Date.now() }; let last = performance.now();
  setInterval(() => { const n = performance.now(), d = n - last - 200; last = n; if (d > limit) { S.total += d; S.list.push([new Date(Date.now() - d).toISOString().slice(11, 19), Math.round(d / 100) / 10]); if (S.list.length > 40) S.list.shift(); } }, 200).unref(); return S; }
const short = u => { const m = /\/(functions|lib|server|worker|mine)\/(.*)$/.exec(u || ''); return m && !/node_modules/.test(u) ? m[1] + '/' + m[2].replace(/\?.*$/, '') : ''; };
export function profile(ms = 90000) { return new Promise((ok, no) => { const s = new inspector.Session(); s.connect(); const post = (m, p) => new Promise((a, b) => s.post(m, p, (e, r) => e ? b(e) : a(r)));
  (async () => { await post('Profiler.enable'); await post('Profiler.setSamplingInterval', { interval: 5000 }); await post('Profiler.start'); await new Promise(r => setTimeout(r, ms)); const { profile: P } = await post('Profiler.stop'); s.disconnect(); ok(sumUp(P)); })().catch(e => { try { s.disconnect(); } catch (x) {} no(e); }); }); }
export function sumUp(P) { const N = new Map(P.nodes.map(n => [n.id, n])), up = new Map(); for (const n of P.nodes) for (const c of n.children || []) up.set(c, n.id);
  const T = new Map(); let busy = 0, all = 0;
  P.samples.forEach((id, i) => { const dt = (P.timeDeltas[i + 1] ?? 0) / 1000; all += dt; const n = N.get(id), fn = n.callFrame.functionName; if (fn === '(idle)') return; busy += dt;
    const st = []; let q = id, own = fn; while (q != null && st.length < 3) { const f = N.get(q).callFrame, w = short(f.url); if (w && !/server\/(shims|prof)\.mjs/.test(w)) st.push(`${f.functionName || 'fn'} ${w}:${f.lineNumber + 1}`); q = up.get(q); }
    const k = `${own || 'fn'} | ${st.join(' < ') || 'node itself'}`; T.set(k, (T.get(k) || 0) + dt); });
  return { at: new Date().toISOString(), secs: Math.round(all / 1000), busySecs: Math.round(busy / 1000), top: [...T].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${(v / 1000).toFixed(1)}s ${k}`) }; }
