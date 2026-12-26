/* Home, OTD and Swaps extras (Dennis, 2026-12-25): "Who should I grind next?" (the most asked for survey request), live
   swap demand, and the Rax Wrapped link. Each page has empty boxes: [data-gift="grind"|"demand"|"wrapped"]. Signed-in
   members only; grind and Wrapped show once Dennis shares them on /wrapped (he always sees them, marked). */
(function () {
  if (window.RBGift) return;
  var tok = ''; try { tok = localStorage.getItem('ratebrd_token_v1') || ''; } catch (e) {}
  if (!tok) return;
  var $$ = function (k) { return document.querySelectorAll('[data-gift="' + k + '"]'); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var api = function (u) { return fetch(u, { headers: { 'x-rb-token': tok } }).then(function (r) { return r.json(); }).catch(function () { return { error: 'Could not reach the site - try again.' }; }); };
  var n = function (v) { return Number(v || 0).toLocaleString('en-US'); }, pl = function (v, w) { return n(v) + ' ' + w + (Number(v) === 1 ? '' : 's'); };
  var hr = function (t) { return new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(':00', ''); };
  var CSS = '.gft{margin:0 0 14px;padding:14px;border-radius:16px;border:1px solid var(--line,#2c3549);background:var(--panel,#1d2433);color:var(--ink,#e9e7e1);font-size:14px;line-height:1.45;text-align:left}'
    + '.gft h2{font-size:16.5px;margin:0;font-weight:850;line-height:1.25;letter-spacing:0;text-transform:none;color:inherit}.gft .gfs{color:var(--mute,#9aa3b5);font-size:13px;margin:3px 0 0}'
    + '.gft .gfh{display:flex;gap:10px;align-items:center;justify-content:space-between}.gft .b{font:inherit;font-weight:800;font-size:13.5px;border-radius:999px;padding:9px 15px;min-height:40px;cursor:pointer;border:1px solid var(--line,#2c3549);background:var(--panel2,#232b3d);color:var(--ink,#e9e7e1);text-decoration:none;display:inline-flex;align-items:center;white-space:nowrap}'
    + '.gft .b.go{background:var(--accent,#2ec4b6);border-color:transparent;color:#0d1a1f}.gft .b:disabled{opacity:.6}'
    + '.gft ol{list-style:none;margin:10px 0 0;padding:0}.gft li{display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:2px 10px;align-items:baseline;padding:10px 0;border-top:1px solid var(--line,#2c3549)}'
    + '.gft li>i{font-style:normal;font-weight:800;color:var(--mute,#9aa3b5)}.gft li b{font-weight:800}.gft li .r{font-weight:850;text-align:right;white-space:nowrap}.gft li .d{grid-column:2/4;color:var(--mute,#9aa3b5);font-size:13px}'
    + '.gft .ft{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.gft .pv{display:inline-block;font-size:11.5px;font-weight:800;border-radius:999px;padding:2px 9px;background:#f2c94c;color:#141925;margin:0 0 8px}'
    + '.gft .hrs{display:grid;grid-template-columns:auto repeat(3,minmax(0,1fr));gap:7px 10px;margin:10px 0 0;font-variant-numeric:tabular-nums}.gft .hrs span{color:var(--mute,#9aa3b5);font-size:12.5px}.gft .hrs b{font-size:15px}.gft .hrs .h{font-weight:800}'
    + '.gft .now{color:var(--ink,#e9e7e1);font-weight:700}';
  function css() { if (document.getElementById('gft-css')) return; var s = document.createElement('style'); s.id = 'gft-css'; s.textContent = CSS; document.head.appendChild(s); }
  var pv = function (on) { return on ? '<div class="pv">Only you can see this</div>' : ''; };

  /* ---- Who should I grind next? ---- */
  function grind(el, mine) {
    var head = pv(mine) + '<div class="gfh"><div><h2>Who should I grind next?</h2>', all = '<a class="b" href="/otd-breakdown#add">See all players</a>';
    function idle() { el.innerHTML = '<div class="gft">' + head + '<p class="gfs">The 5 players who would add the most OTD rax to your account.</p></div><button type="button" class="b go">Show me</button></div></div>'; el.querySelector('button').onclick = function () { load(); }; }
    function msg(t, more) { el.innerHTML = '<div class="gft">' + head + '<p class="gfs" role="status">' + t + '</p></div></div>' + (more || '') + '</div>'; }
    function show(j) {
      if (j.scan === 'missing') return msg('Scan your account first, so this knows which passes you have.', '<div class="ft"><a class="b go" href="/my">Scan my account</a></div>');
      if (j.error) { msg(esc(j.error), '<div class="ft"><button type="button" class="b">Try again</button></div>'); el.querySelector('button').onclick = function () { load(); }; return; }
      if (!j.rows || !j.rows.length) return msg('No player with packs adds OTD rax to your account right now. Your days are full.', '<div class="ft">' + all + '</div>');
      var days = j.scannedAt ? Math.floor((Date.now() - j.scannedAt) / 864e5) : 0;
      el.innerHTML = '<div class="gft">' + head + '<p class="gfs">What each adds in OTD rax a year at Legendary, counted with your passes and the players above.</p></div></div><ol>' + j.rows.map(function (r, i) {
        return '<li><i>' + (i + 1) + '</i><span><b>' + esc(r.name) + '</b> ' + esc(r.sport) + ' ' + esc(r.seasonName) + '</span><span class="r">+' + n(r.adds) + ' a year</span><span class="d">' + (r.own != null ? 'Your pass is at ' + n(r.own) + '. ' : '') + (r.packs != null ? pl(r.packs, 'pack') + ' to Legendary' : 'Pack cost did not load')
          + (r.rax ? ' (' + n(r.rax) + ' rax at 1 pack a day)' : '') + (r.overlap ? ', ' + pl(r.overlap, 'overlap day') : ', no overlap days') + '</span></li>'; }).join('')
        + '</ol><div class="ft">' + all + (days >= 3 ? '<a class="b" href="/my">Scan again (last one ' + days + ' days ago)</a>' : '') + '</div></div>';
    }
    function load() { msg('Checking every player against your passes. This can take up to 20 seconds.'); api('/api/swaps?op=grindnext').then(show); }
    // An answer already worked out for this scan shows by itself; otherwise it waits for a tap.
    api('/api/swaps?op=grindnext&peek=1').then(function (j) { if (j.open === false) { el.innerHTML = ''; return; } if (j.need || j.error) idle(); else show(j); });
  }

  /* ---- Live swap demand (counts only) ---- */
  function demand(el) {
    var full = el.getAttribute('data-full') === '1';
    api('/api/swaps?op=swapdemand').then(function (j) {
      var H = (j && j.hours || []).filter(function (h) { return h.swap || h.buy || h.sell; });
      if (!H.length) { el.innerHTML = full && j && !j.error ? '<div class="gft"><h2>Live swap demand</h2><p class="gfs">No one has confirmed for the next few hours yet.</p></div>' : ''; return; }
      if (!full && !j.mine) { el.innerHTML = ''; return; }   // Home: only members with Swaps
      if (!full) { var h = H.filter(function (x) { return x.due - Date.now() > 40 * 60000; })[0] || H[0]; /* past :20 the coming hour is locked: show the next one */ el.innerHTML = '<div class="gft"><div class="gfh"><div><h2>Swaps at ' + hr(h.due) + '</h2><p class="gfs"><span class="now">' + pl(h.swap, 'member') + '</span> swapping, <span class="now">' + n(h.buy) + '</span> want 160s, <span class="now">' + n(h.sell) + '</span> selling 160s</p></div><a class="b go" href="/swaps">Join in</a></div></div>'; return; }
      el.innerHTML = '<div class="gft"><h2>Live swap demand</h2><div class="hrs"><span></span><span>Swapping</span><span>Want 160s</span><span>Selling 160s</span>' + H.map(function (h) { return '<span class="h now">' + hr(h.due) + '</span><b>' + n(h.swap) + '</b><b>' + n(h.buy) + '</b><b>' + n(h.sell) + '</b>'; }).join('') + '</div>'
        + (j.top && j.top.length ? '<p class="gfs" style="margin-top:10px">Most wanted in these hours: ' + j.top.map(function (t) { return '<span class="now">' + esc(t.name) + '</span> (' + n(t.n) + ')'; }).join(', ') + '</p>' : '') + '</div>';
    });
  }
  function start() {
    var g = $$('grind'), d = $$('demand'), w = $$('wrapped'); if (!g.length && !d.length && !w.length) return; css();
    d.forEach(demand);
    if (d.length) document.addEventListener('visibilitychange', function () { if (!document.hidden) d.forEach(demand); });
    if (g.length || w.length) api('/api/swaps?op=giftcfg').then(function (c) { if (!c || c.error) return; var s = c.shared || {};
      if (c.grind) g.forEach(function (el) { grind(el, c.owner && !s.grind); });
      if (c.wrapped) w.forEach(function (el) { el.innerHTML = '<div class="gft">' + pv(c.owner && !s.wrapped) + '<div class="gfh"><div><h2>Your Rax Wrapped</h2><p class="gfs">Your season as a story: top passes, best sport, OTD, swaps and days on the site.</p></div><a class="b go" href="/wrapped">Open it</a></div></div>'; }); });
  }
  window.RBGift = { demand: demand };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
