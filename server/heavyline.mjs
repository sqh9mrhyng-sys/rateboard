/* The line for the heavy process, one per web process: `max` big reads at once, up to `line` more waiting at most `wait` ms.
   heavyTurn(res) gives true when it may start, false when it should be told "Busy" (or the visitor left). Each true needs one heavyDone(). */
export function heavyLine(max, line, wait) {
  let running = 0; const q = [];
  const heavyTurn = res => { if (running < max) { running++; return Promise.resolve(true); } if (q.length >= line) return Promise.resolve(false);
    return new Promise(ok => { const w = { end: v => { const i = q.indexOf(w); if (i >= 0) q.splice(i, 1); clearTimeout(w.t); res.off('close', w.left); ok(v); }, left: () => w.end(false) }; w.t = setTimeout(() => w.end(false), wait); res.on('close', w.left); q.push(w); }); };
  const heavyDone = () => { running = Math.max(0, running - 1); if (q.length && running < max) { running++; q[0].end(true); } };
  return { heavyTurn, heavyDone, state: () => [running, q.length] };
}
