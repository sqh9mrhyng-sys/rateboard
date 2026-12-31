/* Rax Academy: bottom tab bar on phones and supporter badges (2026-12-17). */
/* Script errors on members' phones go to Admin (2026-12-17): page, message, file and line - no username. At most 5 a page. */
(function(){ if (window.__rbErrHook) return; window.__rbErrHook = 1; var n = 0, seen = {};
  /* Not ours (2026-12-30): Firefox on iPhone's own scripts (__firefox__), user scripts and wallet extensions, code run from an
     extension, a "Script error." the browser won't say more about, the phone failing to re-check the notification worker,
     and a page animation the browser skipped. Everything else is still sent. */
  var NOISE = /__firefox__|unsafeWindow|\bethereum\b|failed to update a serviceworker|skipping view transition|(?:chrome|moz|safari|safari-web)-extension:|webkit-masked-url/i;
  function send(msg, src, line){ try { if (n >= 5) return; if (NOISE.test(msg + ' ' + src) || !src && /^\s*script error\.?\s*$/i.test(msg)) return; var k = msg + '|' + src + '|' + line; if (seen[k]) return; seen[k] = 1; n++;
    var body = JSON.stringify({ page: location.pathname, msg: String(msg || '').slice(0, 300), src: String(src || ''), line: line || 0 });
    if (navigator.sendBeacon) navigator.sendBeacon('/api/swaps?op=jserr', new Blob([body], { type: 'application/json' }));
    else fetch('/api/swaps?op=jserr', { method: 'POST', headers: { 'content-type': 'application/json' }, body: body, keepalive: true }); } catch (e) {} }
  window.addEventListener('error', function (e) { if (!e || !e.message) return; send(e.message, e.filename, e.lineno); });
  window.addEventListener('unhandledrejection', function (e) { var r = e && e.reason; if (!r || !(r instanceof Error)) return; if (/abort|network|fetch|load failed|skipTransition|transition was skipped|skipped viewtransition/i.test(r.message)) return;   /* 2026-12-23: a page-change animation the browser skipped is not an error; 2026-12-25: also Safari's "Transition was skipped" and Chrome's "Skipped ViewTransition due to document being hidden" */ send('Unhandled: ' + r.message, (r.stack || '').split('\n')[1] || '', 0); });
})();
/* Bottom tab bar on phones (Dennis, 2026-12-17): Home always first, then up to 4 pages each member picks with the
   + button. Kept on this phone. Not inside frames (Your account's tabs). */
(function () {
  if (window.__rbTabsOn) return; window.__rbTabsOn = 1;   // some pages list this file and get it from nav.js too (2026-12-22)
  if (window.top !== window || /^\/(support)$/.test(location.pathname.replace(/\.html$/, ''))) return;
  var KEY = 'rb_tabs_v1', MAX = 4;
  var get = function () { try { var a = JSON.parse(localStorage.getItem(KEY) || 'null'); return Array.isArray(a) ? a.slice(0, MAX) : null; } catch (e) { return null; } };
  var put = function (a) { try { localStorage.setItem(KEY, JSON.stringify(a.slice(0, MAX))); } catch (e) {} };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var P = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  var ICON = {
    '/': '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
    '/board': '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/>',
    '/board#otd': '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
    '/packs': '<path d="M4 8l8-4 8 4-8 4z"/><path d="M4 8v8l8 4 8-4V8"/>',
    '/swaps': '<path d="M7 7h12l-3-3M17 17H5l3 3"/>',
    '/hour': '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    '/boosts': '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
    '/bulk': '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>',
    '/predictions': '<path d="M3 17l5-5 4 4 8-8"/><path d="M15 8h5v5"/>',
    '/polls': '<rect x="4" y="5" width="16" height="4" rx="1"/><rect x="4" y="11" width="11" height="4" rx="1"/><rect x="4" y="17" width="7" height="3" rx="1"/>',
    '/graphics': '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 8"/>',
    '/my': '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    '/notifications': '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
    '/reports': '<path d="M5 21V4h11l-2 4 2 4H5"/>',
    '/misc': '<circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/>',
    '/golf2016': '<path d="M12 20V4l7 3-7 3"/><ellipse cx="12" cy="20" rx="5" ry="1.5"/>',
    '/admin': '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>'
  };
  var ico = function (h) { var d = ICON[h]; return d ? '<svg viewBox="0 0 24 24" ' + P + '>' + d + '</svg>' : '<svg viewBox="0 0 24 24" ' + P + '><circle cx="12" cy="12" r="7"/></svg>'; };
  var css = document.createElement('style');
  css.textContent = '.rbtab{display:none}@media (max-width:820px){body.rbtab-on{padding-bottom:calc(84px + env(safe-area-inset-bottom))!important}'
    /* Bars pinned to the bottom sit just above the tab bar, not behind it (2026-12-18, @heychason: Swaps Save hidden). */
    + 'body.rbtab-on .savebar{bottom:calc(80px + env(safe-area-inset-bottom))!important;padding-bottom:12px!important;border-radius:16px}body.rbtab-on .pbar{bottom:calc(80px + env(safe-area-inset-bottom))!important}'
    + '.rbtab{display:flex;position:fixed;left:0;right:0;margin:0 auto;transform:translateZ(0);width:min(calc(100% - 24px),440px);box-sizing:border-box;bottom:max(16px,calc(8px + env(safe-area-inset-bottom)));z-index:9000;justify-content:center;align-items:stretch;gap:0;padding:4px;border-radius:20px;background:color-mix(in srgb,var(--panel,#161c28) 86%,transparent);-webkit-backdrop-filter:blur(18px) saturate(170%);backdrop-filter:blur(18px) saturate(170%);border:1px solid var(--line,#2a3346);box-shadow:0 10px 30px rgba(0,0,0,.35);transition:opacity .16s}'
    // Out of the way while the keyboard is up, or while the page is zoomed in (see the end of this file).
    + 'html.rb-tabaway .rbtab{visibility:hidden;opacity:0;pointer-events:none}'
    + '.rbtab a,.rbtab button{flex:0 0 calc(100% / 6);min-width:0;min-height:44px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;border:0;background:none;color:var(--mute,#9aa3b5);text-decoration:none;font:600 10.5px system-ui,-apple-system,sans-serif;border-radius:14px;padding:4px 2px;cursor:pointer}'
    + '.rbtab svg{width:20px;height:20px}.rbtab span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rbtab a.on{color:var(--accent,#E8A33D)}.rbtab a.on svg{filter:drop-shadow(0 0 6px color-mix(in srgb,var(--accent,#E8A33D) 45%,transparent))}'
    + '.rbtab .plus{color:var(--ink,#e8ecf3)}.rbtab .plus svg{width:22px;height:22px}}@media (max-width:820px) and (display-mode:standalone){.rbtab{bottom:max(26px,calc(10px + env(safe-area-inset-bottom)))}body.rbtab-on{padding-bottom:calc(96px + env(safe-area-inset-bottom))!important}}'
    + '.rbtabs-s{position:fixed;inset:0;z-index:9500;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center}'
    + '.rbtabs-s .sh{width:100%;max-width:520px;max-height:80vh;overflow:auto;background:var(--panel,#161c28);border:1px solid var(--line,#2a3346);border-radius:22px 22px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom));color:var(--ink,#e8ecf3);font:15px system-ui,-apple-system,sans-serif}'
    + '.rbtabs-s h3{margin:0 0 2px;font-size:18px}.rbtabs-s p{margin:0 0 12px;color:var(--mute,#9aa3b5);font-size:13px}'
    + '.rbtabs-s label{display:flex;align-items:center;gap:12px;padding:12px 6px;border-top:1px solid var(--line,#2a3346);cursor:pointer}.rbtabs-s label svg{width:20px;height:20px;color:var(--accent,#E8A33D)}'
    + '.rbtabs-s input{margin-left:auto;width:22px;height:22px;accent-color:var(--accent,#E8A33D)}.rbtabs-s .done{width:100%;margin-top:12px;min-height:46px;border:0;border-radius:999px;background:var(--accent,#E8A33D);color:#141925;font:800 15px system-ui,-apple-system,sans-serif}';
  document.head.appendChild(css);
  // Pages without the site menu (Home, About...) fall back to the public list.
  var BASE = [['/board', 'Board'], ['/board#otd', 'OTD'], ['/packs', 'Pack data'], ['/swaps', 'Swaps'], ['/hour', 'Your swaps page'], ['/boosts', 'Boosts/Buys'], ['/bulk', 'Bulk ratings'], ['/graphics', 'Graphics'], ['/misc', 'Miscellaneous features'], ['/my', 'Your account'], ['/notifications', 'Notifications'], ['/reports', 'Reports'], ['/golf2016', '2016 golf']];
  // Your swaps page and Your account are always offered (2026-12-17), even when the menu hides them.
  var pages = function () { var L = ((window.rbNavList && window.rbNavList()) || []).slice(), seen = {}; L.forEach(function (p) { seen[p[0]] = 1; });
    BASE.forEach(function (p) { if (!seen[p[0]]) { L.push(p); seen[p[0]] = 1; } }); L = L.filter(function (p) { return p[0] !== '/'; });
    // Most used first, by page views (Dennis, 2026-12-17; the last two weeks of Admin -> System).
    var RANK = ['/hour', '/swaps', '/boosts', '/board', '/predictions', '/polls', '/bulk', '/packs', '/board#otd', '/misc', '/my', '/notifications', '/graphics', '/golf2016', '/reports'];
    var rk = function (h) { var i = RANK.indexOf(h); return i < 0 ? 99 : i; };
    return L.map(function (p, i) { return [p, i]; }).sort(function (a, b) { return rk(a[0][0]) - rk(b[0][0]) || a[1] - b[1]; }).map(function (x) { return x[0]; }); };
  var cur = function (h) { var p = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/'; if (h.indexOf('#') > 0) return p + location.hash === h; if (h === '/board' && /^#(otd|gamedata)/.test(location.hash)) return false; return p === h; };
  var bar;
  function draw() {
    // Names for every page someone may have picked, so a tab never vanishes on pages whose menu doesn't list it
    // (Home and About don't know your Admin or Predictions access) - 2026-12-17.
    var all = pages(), names = { '/predictions': 'Predictions', '/polls': 'Polls', '/admin': 'Admin', '/fantasy': 'Fantasy optimizer', '/send': 'Send a notification', '/testers': 'Testers', '/board#gamedata': 'Game data', '/projections': 'Projections', '/tags': 'Tag finder', '/support': 'Support' };
    BASE.forEach(function (p) { names[p[0]] = p[1]; }); all.forEach(function (p) { names[p[0]] = p[1]; });
    var pick = (get() || []).filter(function (h) { return names[h]; });
    var short = function (n) { return n.replace('Your swaps page', 'My swaps').replace('Your account', 'Account').replace('Boosts/Buys', 'Boosts').replace('Bulk ratings', 'Bulk').replace('Miscellaneous features', 'More').replace('Notifications', 'Alerts'); };
    var html = '<a href="/" class="' + (cur('/') ? 'on' : '') + '">' + ico('/') + '<span>Home</span></a>'
      + pick.map(function (h) { return '<a href="' + esc(h) + '" class="' + (cur(h) ? 'on' : '') + '">' + ico(h) + '<span>' + esc(short(names[h])) + '</span></a>'; }).join('')
      + '<button type="button" class="plus" aria-label="Choose tabs"><svg viewBox="0 0 24 24" ' + P + '><path d="M12 5v14M5 12h14"/></svg></button>';
    if (!bar) { bar = document.createElement('nav'); bar.className = 'rbtab'; bar.setAttribute('aria-label', 'Tabs'); document.body.appendChild(bar); document.body.classList.add('rbtab-on');
      bar.addEventListener('click', function (e) { if (e.target.closest('.plus')) sheet(); }); }
    bar.innerHTML = html;
  }
  function sheet() {
    var all = pages(), pick = (get() || []).slice(), s = document.createElement('div'); s.className = 'rbtabs-s';
    s.innerHTML = '<div class="sh" role="dialog" aria-label="Choose tabs"><h3>Your tabs</h3><p>Pick up to ' + MAX + ' pages to sit next to Home at the bottom.</p>'
      + all.map(function (p) { return '<label>' + ico(p[0]) + '<span>' + esc(p[1]) + '</span><input type="checkbox" value="' + esc(p[0]) + '"' + (pick.indexOf(p[0]) >= 0 ? ' checked' : '') + '></label>'; }).join('')
      + '<button type="button" class="done">Done</button></div>';
    document.body.appendChild(s);
    var boxes = s.querySelectorAll('input'), sync = function () { var n = pick.length; boxes.forEach(function (b) { b.disabled = !b.checked && n >= MAX; }); };
    sync();
    s.addEventListener('change', function (e) { var b = e.target; if (!b.value) return; var i = pick.indexOf(b.value); if (b.checked && i < 0) pick.push(b.value); if (!b.checked && i >= 0) pick.splice(i, 1); put(pick); draw(); sync(); });
    s.addEventListener('click', function (e) { if (e.target === s || e.target.closest('.done')) s.remove(); });
  }
  var go = function () { draw(); setTimeout(draw, 1500); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();

/* Supporter badge (Dennis, 2026-12-17): "supporter 🐐" after the @username of donors who switched it on. */
(function () {
  if (window.__rbSupOn) return; window.__rbSupOn = 1;
  var names = null;
  var load = function () { try { var c = JSON.parse(sessionStorage.getItem('rb_sup_v1') || 'null'); if (c && Date.now() - c.at < 600000) return Promise.resolve(c.n); } catch (e) {}
    return fetch('/api/swaps?op=supporters').then(function (r) { return r.json(); }).then(function (j) { var n = (j && j.names) || []; try { sessionStorage.setItem('rb_sup_v1', JSON.stringify({ at: Date.now(), n: n })); } catch (e) {} return n; }).catch(function () { return []; }); };
  var st = document.createElement('style'); st.textContent = '.rbsup-b{display:inline-block;margin-left:5px;padding:1px 7px;border-radius:999px;font:700 10.5px system-ui,-apple-system,sans-serif;letter-spacing:.01em;vertical-align:1px;color:#141925;background:var(--accent,#E8A33D);white-space:nowrap}';
  document.head.appendChild(st);
  var RX = /@([A-Za-z0-9_.]{2,30})/g;
  function mark(root) {
    if (!names || !names.size || !root) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: function (n) { var p = n.parentNode; if (!p || /^(SCRIPT|STYLE|TEXTAREA|INPUT|OPTION|SELECT)$/.test(p.nodeName) || (p.closest && p.closest('[contenteditable],.rbsup-b'))) return 2; return n.nodeValue.indexOf('@') >= 0 ? 1 : 2; } });
    var hits = [], n; while ((n = w.nextNode())) hits.push(n);
    hits.forEach(function (t) { var v = t.nodeValue, m, last = 0, out = [], any = false; RX.lastIndex = 0;
      while ((m = RX.exec(v))) { var nm = m[1].replace(/\.+$/, ''); if (!names.has(nm.toLowerCase())) continue; var end = m.index + 1 + nm.length;
        var nx = t.nextSibling; if (end === v.length && nx && nx.classList && nx.classList.contains('rbsup-b')) continue;
        out.push(document.createTextNode(v.slice(last, end))); var b = document.createElement('span'); b.className = 'rbsup-b'; b.textContent = 'supporter 🐐'; out.push(b); last = end; any = true; }
      if (!any) return; out.push(document.createTextNode(v.slice(last))); var f = document.createDocumentFragment(); out.forEach(function (x) { f.appendChild(x); }); t.parentNode.replaceChild(f, t); });
  }
  var q = null; var soon = function () { if (q) return; q = setTimeout(function () { q = null; mark(document.body); }, 400); };
  var go = function () { load().then(function (n) { names = new Set(n || []); if (!names.size) return; mark(document.body);
    try { new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) if (ms[i].addedNodes.length || ms[i].type === 'characterData') { soon(); return; } }).observe(document.body, { childList: true, subtree: true, characterData: true }); } catch (e) {} }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();

/* The bar in the middle of the screen (Dennis, 2026-12-26, iPhone, /graphics; a member on Swaps, 2026-12-23): after the keyboard
   closes, iPhones can go on laying the page out as if it were still open, so everything pinned to the screen (this bar, the
   clouds) stops a keyboard's height too high. Once nobody is typing any more, the page is laid out again: a 1px scroll and back,
   the bar redrawn, and if the screen still measures short, the viewport tag is set again, which makes the phone measure from
   scratch. 2026-12-30, the other ways it got there:
   - iPhones zoom in on a text box with letters under 16px (nearly all of ours) and stay zoomed after it, which leaves the bar
     floating over the page until you pinch back out. That zoom is off now; pinching still works.
   - The bar steps out of the way while you type, and while the page is zoomed in.
   - The 1px scroll did nothing: the site scrolls smoothly, so each step cancelled the one before. Now it's instant.
   - If an iPhone still measures short after all that, the bar is moved down by what's missing. */
(function () {
  if (window.rbSettle || !window.matchMedia || !matchMedia('(pointer:coarse)').matches) return;
  var H = document.documentElement, vv = window.visualViewport, ua = navigator.userAgent;
  var IOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), IPHONE = /iPhone|iPod/.test(ua), APP = navigator.standalone === true;
  var typing = function () { var a = document.activeElement; return !!(a && (a.isContentEditable || /^(TEXTAREA|SELECT)$/.test(a.tagName) || a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|range|file|color)$/i.test(a.type))); };
  // A box that brings up the keyboard (a list or a date opens a picker instead).
  var texty = function (a) { return !!(a && (a.isContentEditable || a.tagName === 'TEXTAREA' || a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|range|file|color|date|time|month|week|datetime-local|image|hidden)$/i.test(a.type)) && !a.readOnly && !a.disabled); };
  var most = {}, scale = function () { return vv ? vv.scale : 1; }, tall = function () { return Math.round(vv ? Math.min(innerHeight, vv.height * vv.scale) : innerHeight); };
  var short = function () { return tall() <= (most[innerWidth] || 0) - 120; };
  var bar = function () { return document.querySelector('.rbtab'); };
  var tag = function () { return document.querySelector('meta[name=viewport]'); };
  var drop = function (px) { var b = bar(); if (b) b.style.transform = px ? 'translate3d(0,' + px + 'px,0)' : ''; };
  var since = 0;
  // Away while a text box has the keyboard. Right after a tap the keyboard isn't up yet, so that counts too; with a real keyboard (nothing covers the page) the bar comes back.
  var place = function () { H.classList.toggle('rb-tabaway', scale() > 1.1 || (texty(document.activeElement) && (short() || Date.now() - since < 900))); if (!short()) drop(0); };
  var note = function () { if (!typing()) most[innerWidth] = Math.max(most[innerWidth] || 0, tall()); place(); };
  var poll = 0, open = false;
  window.rbSettle = function () {
    if (typing()) return; var y = scrollY, x = scrollX, b = bar(), go = function (t) { scrollTo({ left: x, top: Math.max(0, t), behavior: 'instant' }); };
    if (scale() <= 1.1) { go(y + 1); go(y - 1); go(y); }
    if (b) { b.style.display = 'none'; void b.offsetHeight; b.style.display = ''; } place();
    setTimeout(function () { var m = tag(), stuck = function () { return !typing() && scale() <= 1.1 && (short() || (vv && vv.offsetTop > 2)); }; if (!m || !stuck()) return; var c = m.content;
      m.content = c.replace(/,?\s*viewport-fit=cover/, '') + ',height=' + most[innerWidth]; requestAnimationFrame(function () { m.content = c; go(y);
        if (IPHONE) setTimeout(function () { if (stuck() && short()) drop(most[innerWidth] - tall()); }, 300); }); }, 350); };
  var done = function () { clearInterval(poll); poll = 0; open = false; setTimeout(window.rbSettle, 120); setTimeout(window.rbSettle, 700); };
  addEventListener('focusin', function () { if (texty(document.activeElement)) { since = Date.now(); setTimeout(place, 950); } place(); if (!typing() || open) return; open = true; poll = setInterval(function () { if (!typing()) done(); }, 300); });   // polled: a box closed with the cursor still in it sends no focusout
  addEventListener('focusout', function () { setTimeout(place, 60); });   // a moment later: moving from one box to the next keeps it away
  if (vv) vv.addEventListener('resize', place);
  addEventListener('pageshow', function () { note(); setTimeout(window.rbSettle, 400); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(window.rbSettle, 400); });
  addEventListener('resize', note); addEventListener('orientationchange', function () { most = {}; drop(0); setTimeout(note, 600); }); note();
  /* No zooming in on a text box (iPhone, iPad): Safari doesn't apply maximum-scale to pinching, only to this. The home screen app
     does apply it to pinching, so there it's on only while a box is in use. */
  if (IOS) { var cap = function (on) { var m = tag(); if (!m) return; var c = m.content.replace(/,\s*maximum-scale=1\b/, ''); if (on) c += ',maximum-scale=1'; if (c !== m.content) m.content = c; };
    if (!APP) cap(true); else { document.addEventListener('touchstart', function (e) { var a = e.target, l = a && a.closest && a.closest('label'); if (a && a.tagName !== 'SELECT' && l && l.control) a = l.control; if (texty(a) || a && a.tagName === 'SELECT') cap(true); }, { capture: true, passive: true });
      addEventListener('focusout', function () { setTimeout(function () { if (!typing()) cap(false); }, 400); }); } }
})();
