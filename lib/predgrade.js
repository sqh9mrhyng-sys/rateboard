/* Won or lost for a logged prediction (2026-12-31, member report: "houston -6.5 ... only winning by 5, yet the auto
   function submitted the slip as won"). The old check only asked which team won the game, so every spread bet was graded
   as if it had been a bet to win. Now the line is read from the pick and added to the final margin, and anything that
   can't be matched for sure (a total, a line that isn't one, two teams with that name, no final score, a tie) is left
   for the member to set. */
export const nt = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const isDraw = t => /^(draw|tie)$/i.test(String(t || '').trim());
// "-6.5 Houston Rockets" or "Houston Rockets -6.5" -> { team, line }; "Houston Rockets ML" -> { team, line: null }; anything else null.
export function parsePick(text) {
  let s = String(text || '').replace(/[\u2212\u2013\u2014]/g, '-').replace(/\s+/g, ' ').trim(), line = null, m;
  if ((m = s.match(/^([+-]\s?\d+(?:\.\d+)?|0)\s+(\S.*)$/))) { line = Number(m[1].replace(/\s/g, '')); s = m[2]; }
  else if ((m = s.match(/^(.*\S)\s+([+-]\s?\d+(?:\.\d+)?)$/))) { line = Number(m[2].replace(/\s/g, '')); s = m[1]; }
  else if ((m = s.match(/^(.*\S)\s+(?:pk|pick|pick'?em)$/i))) { line = 0; s = m[1]; }
  else s = s.replace(/\s+(?:ml|moneyline|money line|to win|win)$/i, '');
  if (line != null && Math.abs(line) >= 60) return null;   // +150 is a price, not a spread
  // Totals, halves, parlays and loose numbers aren't "this team wins or covers".
  if (!nt(s) || /[+/,]/.test(s) || /\b(over|under|total|half|quarter|period|parlay|regulation|or draw|[12]h|[1-4]q|q[1-4])\b/i.test(s) || /(^|\s)[ou]?\d+(\.\d+)?(?=\s|$)/i.test(s)) return null;
  return { team: s, line };
}
/* The one team on that day's games a name means (its first name on the list), or null. The full name, city or nickname
   first; a part of the name only when nobody is matched exactly and just one team fits. */
export function teamOn(games, name) {
  const a = nt(name); if (!a) return null;
  const pick = f => { const ids = new Set(); for (const g of games) for (const k of g.t) if (k.n.some(n => f(nt(n)))) ids.add(nt(k.n[0])); return ids; };
  let ids = pick(n => n === a); if (ids.size) return ids.size === 1 ? [...ids][0] : null;
  const nick = pick(n => !!n && (n.endsWith(' ' + a) || a.endsWith(' ' + n))), city = pick(n => !!n && ((a.length > 3 && n.startsWith(a + ' ')) || (n.length > 3 && a.startsWith(n + ' '))));
  ids = nick.size > 1 ? new Set([...nick].filter(x => city.has(x))) : nick.size ? nick : city;   // "Los Angeles Clippers" is ESPN's "LA Clippers", not the Lakers of Los Angeles
  return ids.size === 1 ? [...ids][0] : null;
}
/* games: [{ start?, done, t: [{ n: [names], s: score?, w: won }] }] -> { res: 'won' | 'lost', sc } or { push: true, sc }
   (landed exactly on the line, or a tie), or null when it isn't finished or isn't certain. sc: your team's score first. */
export function gradeBet(x, games) {
  const T = Array.isArray(x.teams) ? x.teams : [], me = T[x.side], drawBet = isDraw(me); if (!me) return null;
  const P = T.filter(t => !isDraw(t)).map(parsePick); if (P.length !== 2 || P.some(p => !p)) return null;
  const mine = drawBet ? P[0] : parsePick(me), other = drawBet ? P[1] : P[T.filter(t => !isDraw(t)).indexOf(me) ? 0 : 1];
  if (drawBet && (mine.line != null || other.line != null)) return null;
  if (!x.custom && ((mine.line == null) !== (other.line == null) || (mine.line != null && Math.abs(mine.line + other.line) > 0.001))) return null;
  if (x.custom && mine.line == null && other.line != null) return null;
  const a = teamOn(games, mine.team), b = teamOn(games, other.team); if (!a || !b || a === b) return null;
  const st = Date.parse(x.start || ''), has = (g, id) => g.t.find(k => nt(k.n[0]) === id);
  const c = games.filter(g => g.t.length === 2 && has(g, a) && has(g, b) && (x.custom || !g.start || !Number.isFinite(st) || Math.abs(Date.parse(g.start) - st) < 12 * 3600000));
  if (c.length !== 1 || !c[0].done) return null;
  const A = has(c[0], a), B = has(c[0], b), sc = Number.isFinite(A.s) && Number.isFinite(B.s);
  if (!sc) { if (mine.line != null || drawBet || !!A.w === !!B.w || A.s !== undefined || B.s !== undefined) return null; return { res: A.w ? 'won' : 'lost' }; }   // a fight: a winner, no score
  const d = A.s - B.s, txt = `${A.s}-${B.s}`; if ((A.w && !B.w && d <= 0) || (B.w && !A.w && d >= 0)) return null;   // the score and the winner disagree
  if (drawBet) return { res: d === 0 ? 'won' : 'lost', sc: txt };
  const v = d + (mine.line || 0); return Math.abs(v) < 0.001 ? { push: true, sc: txt } : { res: v > 0 ? 'won' : 'lost', sc: txt };
}
/* Real's own result for the bet's market. The winning side is kept with every side's label (since 2026-12-31), and the bet
   is matched to its side by label, not by position, so a list in another order can't flip it. Older rows have the position
   only. null: no result, or the side can't be told. */
export function settledRes(S, x) {
  const r = Number(x.gid) > 0 && S ? S[x.gid] : null; if (!r || !Number.isInteger(r.w)) return null; const l = Array.isArray(r.l) ? r.l : null; let i = Number(x.side);
  if (l && x.lb) { i = l.indexOf(x.lb); if (i < 0 || l.lastIndexOf(x.lb) !== i) return null; }
  else if (l) { const p = parsePick(x.name), q = String(l[i] || '').match(/([+-])\s?(\d+(?:\.\d+)?)\s*$/); if (p && p.line && (!q || Math.abs(Number(q[1] + q[2]) - p.line) > 0.001)) return null; }
  return r.w === i ? 'won' : 'lost';
}
// ESPN's scoreboard as games: every bout of a fight card, final scores, never a postponed or cancelled game.
export function espnGames(j) {
  return ((j && j.events) || []).flatMap(ev => (ev.competitions || []).map(c => { const st = (c.status && c.status.type) || (ev.status && ev.status.type) || {};
    return { start: c.date || ev.date, done: !!st.completed && !/cancel|postpon|suspend|abandon|forfeit|delay/i.test(String(st.name || '')),
      t: (c.competitors || []).map(k => { const T = k.team || {}, s = k.score == null || k.score === '' ? undefined : Number(typeof k.score === 'object' ? k.score.value : k.score);
        return { n: [T.displayName, T.shortDisplayName, T.location, T.name, k.athlete && k.athlete.displayName].filter(Boolean), ...(k.athlete ? {} : { s }), w: !!k.winner }; }) }; }));
}
export const betPays = b => (b.pay != null ? Number(b.pay) : b.price > 0 ? (Number(b.amt) || 0) / (b.fill > 0 ? b.fill : b.price) : 0);
