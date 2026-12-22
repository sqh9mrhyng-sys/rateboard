/* The Polls page's list written into the page by the server (2026-12-22), so it has its real content before any script
   runs - for every visitor alike. The page's own script then keeps it up to date. Times are Eastern here; the script
   shows them in the visitor's own time. */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SP = { nfl: 'NFL', ncaaf: 'CFB', nba: 'NBA', ncaam: 'CBB', nhl: 'NHL', soccer: 'FC', mlb: 'MLB', wnba: 'WNBA' };
const pct = p => (p * 100).toFixed(1) + '%', ev = v => (v >= 0 ? '+' : '−') + Math.abs(v * 100).toFixed(1) + '%', ln = v => (v > 0 ? '+' : '') + v;
const tm = t => t ? new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' }) + ' ET' : '';
const dt = t => new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET';
const side = (r, s) => r.kind === 'gamewinner' && r.spread && r.home ? `${s.label} ${ln(s.label === r.home ? r.spread : -r.spread)}` : r.kind === 'totaloverunder' && r.line != null ? `${s.label} ${r.line}` : s.label;
const NONE = { live: 'No price: this game has started, and our lines are the ones made for before the game', noedge: 'No side is +EV at this price', partial: 'Part-of-game market - no full-game line to price it from', nomatch: 'No sportsbook line for this game yet', market: 'Not a market the sportsbooks carry', noprice: 'No price from the sportsbooks right now', props: 'No player props from the sportsbooks yet' };
const box = (url, inner) => `<div class="pc"${url ? ` data-url="${esc(url)}"` : ''}><div class="bd">${inner}</div></div>`;
const head = (r, w) => `<div class="g">${esc(SP[r.sp] || r.sp)} · ${esc(r.teams || '')}</div><div class="w">${esc(r.what || r.q)}${w}</div>`;
const pick = (r, k) => r.best ? `<div class="side">${k ? '100 karma on ' : ''}${esc(side(r, r.best))}</div><div class="sub"><b>${pct(r.best.p)}</b> chance to hit, EV <b>${ev(r.best.ev)}</b></div>` : `<div class="side none">${k ? '0 karma: ' : ''}${esc(NONE[r.none] || (r.noEdge ? NONE.noedge : r.partial ? NONE.partial : r.noMatch ? NONE.nomatch : NONE.market))}</div>`;
const list = L => (L || []).length ? `<div class="pl">${L.map(([n, p], i) => `<div><span class="n">${i + 1}.</span><span>${esc(n)}</span><span class="pp">${Math.round(p * 100)}%</span></div>`).join('')}</div>` : '';
const locks = r => r.lockAt ? ' · locks ' + esc(tm(r.lockAt)) : '';
const empty = t => `<p class="empty">${t}</p>`;
const RES = r => r.result === 'push' ? 'Push' : r.result === 'settled' ? `Correct answer: ${esc(r.winner || 'not readable')}${r.correct == null ? '' : r.correct ? ' · our pick was right' : ' · our pick was wrong'}` : r.waiting ? 'Result pending' : 'No result from Real';
const N = 40;
export function renderPolls(html, tab, d, now) {
  let L = '', n = '';
  if (tab === 'otd') { L = d.otd.map(r => box(r.url, head(r, locks(r)) + pick(r))).join('') || empty(d.counts.polls ? 'No open even-money OTD polls with a line right now.' : 'Polls for today are still being read from Real - check back in a few minutes.'); }
  else if (tab === 'karma') { L = d.karma.slice(0, N).map(r => box(r.url, head(r, (r.mid ? ' · in-game' : '') + locks(r)) + pick(r, 1))).join('') + (d.players.length ? '<h2 class="sh">Player polls</h2>' + d.players.slice(0, 15).map(r => box(r.url, head(r, locks(r)) + (list(r.props) || `<div class="side none">No player props for this game</div>`))).join('') : '') || empty('No open polls right now.'); }
  else if (tab === 'live') { const part = (t, c) => { const X = d.live.filter(r => r.cls === c); return X.length ? `<h2 class="sh">${t} (${X.length})</h2>` + X.slice(0, N).map(r => box(r.url, head(r, locks(r)) + `<div class="sub">${r.sides.map(s => esc(side(r, s)) + (s.p == null ? '' : ` ${pct(s.p)}, EV ${ev(s.ev)}`)).join(' · ')}</div>` + (r.kind === 'player' && (r.props || []).length ? list(r.props) : pick(r)))).join('') : ''; };
    L = part('In-game polls', 'ingame') + part('Pregame polls', 'pregame') + part('Game time not known', null) || empty('No open polls right now.'); }
  else L = d.items.map(r => box(r.url, head(r, (r.cls ? r.cls === 'ingame' ? ' · in-game' : ' · pregame' : '')) + `<div class="sub">${r.closedSrc === 'unknown' ? 'Closing time not available' : 'Closed ' + esc(dt(r.closedAt))}</div><div class="sub">Answers: ${r.opts.map(o => esc(o.label) + (o.p == null ? '' : ' ' + pct(o.p))).join(' · ')}</div>
<div class="sub">${r.pred && r.pred.pick ? `Our pick: <b>${esc(r.pred.pick)}</b>, ${pct(r.pred.p)} chance, EV ${ev(r.pred.ev)}` : r.pred ? 'No pick on this poll' : 'No prediction was recorded for this poll'} · ${RES(r)}</div>`)).join('') || empty('No closed polls recorded yet.');
  // The same words and groups as the page's own count line, so they add up (2026-12-22).
  if (tab === 'otd' || tab === 'karma') { const pk = d.karma.filter(r => r.best).length, s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    n = `${s(d.karma.length + d.players.length, 'open poll')}: ${s(pk, 'game poll')} with a pick, ${s(d.karma.length - pk, 'game poll')} with no pick, ${s(d.players.length, 'player poll')}`;
    if (tab === 'otd') n = `Showing ${d.otd.length} of ${d.karma.filter(r => r.otd && r.even && r.best).length} that qualify · ${n}`;
    else if (d.karma.length > N || d.players.length > 15) n += ` · this first copy lists up to ${N} game polls and 15 player polls`; }
  else if (tab === 'live') { const c = v => d.live.filter(r => r.cls === v).length, paused = d.live.filter(r => r.life === 'suspended').length;
    n = `${d.live.length} open poll${d.live.length === 1 ? '' : 's'}: ${c('ingame')} in-game, ${c('pregame')} pregame` + (c(null) ? `, ${c(null)} game time not known` : '') + (paused ? ` (${paused} of them paused on Real)` : '') + ([c('ingame'), c('pregame'), c(null)].some(x => x > N) ? ` · this first copy lists up to ${N} of each` : ''); }
  else n = d.since ? `Recording started ${new Date(d.since).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' })}` : '';
  return html.replace('<div id="list"><p class="empty">Loading…</p></div>', () => `<div id="list" data-tab="${tab}">${L}</div>`).replace('<span class="note" id="upd"></span>', () => `<span class="note" id="upd">${esc(n)}</span>`)
    .replace(/(<button data-t="(\w+)" aria-pressed=")(?:true|false)"/g, (m, a, t) => `${a}${t === tab}"`);
}
