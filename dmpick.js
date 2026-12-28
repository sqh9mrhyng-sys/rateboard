/* How a member gets swap alerts: DMs on Real, notifications, or both (Dennis, 2026-12-28). Used on /swapalerts (where the
   "Swap DMs are back" notification opens) and at the top of Swaps. The server side is lib/swapdm.js.
   RBPick.mount(element, { fold: one line once it's all set, onChange(state), onPush(): turn notifications on here }) */
(function () {
  if (window.RBPick) return;
  var BOT = 'raxacademy.app', URL_BOT = 'https://www.realapp.com/u/' + BOT;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var tok = function () { try { return localStorage.getItem('ratebrd_token_v1') || ''; } catch (e) { return ''; } };
  var api = function (op, body) { var h = { 'x-rb-token': tok() }; if (body) h['content-type'] = 'application/json';
    return fetch('/api/swaps?op=' + op, body ? { method: 'POST', headers: h, body: JSON.stringify(body) } : { headers: h }).then(function (r) { return r.json().then(function (j) { if (!r.ok && !j.error) j.error = 'Something went wrong. Try again.'; j._s = r.status; return j; }); }).catch(function () { return { error: 'Could not reach the site. Try again.' }; }); };
  var css = '.dp{display:grid;gap:8px}.dp h2{margin:0 0 2px}.dp p{margin:0}.dp .dpo{display:grid;grid-template-columns:22px minmax(0,1fr);gap:12px;align-items:center;width:100%;text-align:left;padding:12px 14px;min-height:60px;border-radius:14px;border:1px solid var(--line,#2c3549);background:var(--panel2,#232b3d);color:var(--ink,#e9e7e1);font:inherit;cursor:pointer}'
    + '.dp .dpo i{width:20px;height:20px;border-radius:50%;border:2px solid var(--mute,#9aa3b5);display:block;position:relative}.dp .dpo[aria-checked=true]{border-color:var(--accent,#E8A33D)}.dp .dpo[aria-checked=true] i{border-color:var(--accent,#E8A33D)}.dp .dpo[aria-checked=true] i::after{content:"";position:absolute;inset:3px;border-radius:50%;background:var(--accent,#E8A33D)}'
    + '.dp .dpo b{display:block;font-size:16px}.dp .dpo small{display:block;color:var(--mute,#9aa3b5);font-size:13.5px;line-height:1.4}.dp .dpo:disabled{opacity:.6}'
    + '.dp .dps{border:1px solid var(--accent,#E8A33D);border-radius:14px;padding:12px 14px;display:grid;gap:10px;font-size:14.5px;line-height:1.45}.dp .dps ol{margin:0;padding-left:20px;display:grid;gap:4px}.dp .dpb{display:flex;flex-wrap:wrap;gap:8px}.dp .dpb>*{flex:1 1 150px;min-height:46px;display:flex;align-items:center;justify-content:center;border-radius:12px;border:1px solid var(--line,#2c3549);background:var(--panel2,#232b3d);color:var(--ink,#e9e7e1);font:inherit;font-weight:700;text-decoration:none;cursor:pointer;padding:0 12px}.dp .dpb .dpm{background:var(--accent,#E8A33D);border-color:transparent;color:#141925;flex-basis:100%}'
    + '.dp .dpn{font-size:14px;color:var(--mute,#9aa3b5);line-height:1.45}.dp .dpn.ok{color:var(--good,#5fbf7a);font-weight:700}.dp .dpn.bad{color:var(--bad,#e5786d)}.dp .dpf{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px}.dp .dpf button{border:1px solid var(--line,#2c3549);background:none;color:inherit;font:inherit;font-weight:700;min-height:40px;padding:0 14px;border-radius:999px;cursor:pointer}.dp :focus-visible{outline:2px solid var(--accent,#E8A33D);outline-offset:2px}';
  function mount(el, o) {
    o = o || {}; var S = null, open = !o.fold, msg = '', bad = false, busy = false, timer = 0, polls = 0;
    if (!document.getElementById('dpcss')) { var st = document.createElement('style'); st.id = 'dpcss'; st.textContent = css; document.head.appendChild(st); }
    var set = function () { return S && S.mode && (S.mode === 'push' ? S.devices > 0 : S.chat === 'ok' && (S.mode === 'dm' || S.devices > 0)); };
    var NAME = { dm: 'DMs on Real', push: 'Notifications', both: 'DMs and notifications' };
    function draw() {
      if (!S || !S.show) { el.hidden = true; return; } el.hidden = false;
      if (o.fold && !open && set()) { el.innerHTML = '<div class="dp"><div class="dpf"><span>Swap alerts: <b>' + NAME[S.mode] + '</b></span><button type="button" data-open>Change</button></div></div>'; return; }
      var opt = function (m, t, d) { return '<button type="button" class="dpo" role="radio" aria-checked="' + (S.mode === m) + '" data-m="' + m + '"' + (busy ? ' disabled' : '') + '><i></i><span><b>' + t + '</b><small>' + d + '</small></span></button>'; };
      var h = '<div class="dp">' + (o.title === false ? '' : '<h2>How do you want your swap alerts?</h2>') + '<p class="dpn">You get one 30 minutes before your swap time (buy your packs) and one at swap time (send your offers).</p><div class="dp" role="radiogroup" aria-label="Swap alerts">'
        + opt('dm', 'DMs on Real', '@' + BOT + ' messages you.') + opt('push', 'Notifications', 'Rax Academy notifies your phone or browser.') + opt('both', 'Both', 'A DM and a notification.') + '</div>';
      var dm = S.mode === 'dm' || S.mode === 'both';
      if (dm && S.chat === 'none') h += '<div class="dps"><p><b>One thing first:</b> Real only lets the bot answer people who message it.</p><ol><li>Copy <b>#packswap</b></li><li>Send it to <b>@' + BOT + '</b> on Real</li><li>Come back and tap Check</li></ol><div class="dpb"><button type="button" data-copy>Copy #packswap</button><a href="' + URL_BOT + '" target="_blank" rel="noopener">Open @' + BOT + '</a><button type="button" class="dpm" data-check' + (busy ? ' disabled' : '') + '>I sent it - check</button></div></div>';
      if (dm && S.chat === 'refused') h += '<div class="dps"><p><b>Real isn\'t letting @' + BOT + ' message you.</b> Your account may only take DMs from friends. Change that on Real, or send the bot <b>#packswap</b>, then try again.</p><div class="dpb"><a href="' + URL_BOT + '" target="_blank" rel="noopener">Open @' + BOT + '</a><button type="button" class="dpm" data-retry' + (busy ? ' disabled' : '') + '>Try again</button></div></div>';
      if (dm && S.chat === 'saved') h += '<div class="dps"><p>Your Confirmed DM hasn\'t arrived yet.</p><div class="dpb"><button type="button" class="dpm" data-retry' + (busy ? ' disabled' : '') + '>Send it again</button></div></div>';
      if ((S.mode === 'push' || S.mode === 'both') && !S.devices) h += '<div class="dps"><p><b>Notifications are off for this account.</b></p><div class="dpb">' + (o.onPush ? '<button type="button" class="dpm" data-push>Turn on notifications</button>' : '<a class="dpm" href="/swaps?alerts=1">Turn on notifications</a>') + '</div></div>';
      var note = msg; if (!note && dm && S.chat === 'sending') note = 'Sending you a "Confirmed" DM from @' + BOT + '. This can take a few minutes around :30 and :00.';
      if (!note && set()) note = '✓ All set: ' + NAME[S.mode] + '.' + (dm ? ' DMs come from @' + BOT + '.' : '');
      if (S.paused && dm) note = 'Swap DMs are paused right now because Real isn\'t taking them. ' + (S.devices ? 'You\'ll get notifications until they\'re back.' : 'Turn on notifications so you don\'t miss a swap.');
      h += '<p class="dpn ' + (bad ? 'bad' : set() && !msg && !S.paused ? 'ok' : '') + '" role="status">' + esc(note) + '</p>' + (dm && !(S.paused) ? '<p class="dpn">If a DM can\'t reach you, you get a notification instead, as long as they\'re on.</p>' : '') + '</div>';
      el.innerHTML = h;
    }
    function got(j, quiet) { busy = false; if (j.error) { msg = j.error; bad = true; draw(); return; } bad = false; if (!quiet) msg = ''; S = Object.assign({}, S, j); draw(); if (o.onChange) o.onChange(S);
      clearTimeout(timer); if (S.chat === 'sending' && polls < 120) { polls++; timer = setTimeout(function () { api('alertmode').then(function (r) { if (!r.error) got(r, true); }); }, 3000); } }
    function send(op, body) { busy = true; msg = op === 'connect' ? 'Checking…' : 'Saving…'; bad = false; polls = 0; draw(); return api(op, body).then(function (j) { if (op === 'connect' && !j.error && !j.connected) { busy = false; bad = true; msg = 'No DM from you yet. Send #packswap to @' + BOT + ' from your own Real account, wait a few seconds, then check again.'; draw(); return; } got(j); }); }
    el.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b || !el.contains(b)) return;
      if (b.hasAttribute('data-open')) { open = true; draw(); } else if (b.dataset.m) send('alertmode', { mode: b.dataset.m });
      else if (b.hasAttribute('data-check')) send('connect'); else if (b.hasAttribute('data-retry')) send('alertmode', { mode: S.mode, retry: true }); else if (b.hasAttribute('data-push')) o.onPush();
      else if (b.hasAttribute('data-copy')) { var done = function (ok) { b.textContent = ok ? 'Copied' : 'Type #packswap'; setTimeout(function () { b.textContent = 'Copy #packswap'; }, 2000); };
        (navigator.clipboard ? navigator.clipboard.writeText('#packswap') : Promise.reject()).then(function () { done(true); }, function () { var a = document.createElement('textarea'), ok = false; a.value = '#packswap'; document.body.appendChild(a); a.select(); try { ok = document.execCommand('copy'); } catch (x) {} a.remove(); done(ok); }); } });
    return api('alertmode').then(function (j) { if (j.error) { el.hidden = true; return j; } S = j; if (o.fold) open = !set(); draw(); if (o.onChange) o.onChange(S); if (S.chat === 'sending') got(j, true); return S; });
  }
  window.RBPick = { mount: mount };
})();
