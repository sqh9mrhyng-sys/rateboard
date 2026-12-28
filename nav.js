/* Glass look (2026-12-10: on for everyone). ?glass=0 turns it off on this device, ?glass=1 back on. */
(function(){ try{ var q = new URLSearchParams(location.search).get('glass'); if(q === '1') localStorage.removeItem('rb_glass_off'); if(q === '0') localStorage.setItem('rb_glass_off', '1');
  if(localStorage.getItem('rb_glass_off') !== '1' && !document.querySelector('link[href^="/glass.css"]')){ document.documentElement.classList.add('glass-on');
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/glass.css?v=13'; document.head.appendChild(l);
    var sc = document.createElement('script'); sc.src = '/glass.js?v=9'; sc.defer = true; document.head.appendChild(sc); } }catch(e){} })();
/* Page menu (Dennis, 2026-11-17): the dropdown at the top of every page, in place of the old Home links.
   Shows the pages this account can open, in the same order as the Home boxes, minus any the member
   hid under "Show in menu" on Home's UI panel. Drawn into each <span data-nav></span>. */
(function () {
  var PAGES = [
    ['/', 'Home'],
    ['/board', 'Board'],
    ['/board#otd', 'OTD'],
    // OTD breakdown has no menu entry of its own (2026-11-25): it's reached from the Breakdown / Loadouts switcher on OTD.
    ['/packs', 'Pack data'],
    ['/swaps', 'Swaps'],
    ['/hour', 'Your swaps page', null, '/swaps'],   // always right under Swaps (Dennis, 2026-11-23); hide it on Home's UI tab
    ['/boosts', 'Boosts/Buys'],
    ['/bulk', 'Bulk ratings'],
    ['/predictions', 'Predictions', 'pred'],
    ['/polls', 'Polls'],   // Dennis, 2026-12-17: 3rd OTD and karma picks
    ['/fantasy', 'Fantasy optimizer', 'admin'],
    ['/graphics', 'Graphics'],   // everyone (2026-11-21)
    ['/projections', 'Projections'],   // its own entry again (Dennis, 2026-12-21: survey request); still on /misc too
    ['/misc', 'Miscellaneous features'],   // Dennis, 2026-12-17: Top 500, 1,000+ owners, Projections, Game data, Tag finder
    ['/my', 'Your account'],
    ['/notifications', 'Notifications'],
    ['/reports', 'Reports'],   // 2026-11-29: Dennis's report desk; members see their own reports and his replies
    ['/admin', 'Admin', 'admin'],
    ['/golf2016', '2016 golf'],
    ['/my-analytics', 'My Analytics', 'owner'],   // Dennis only (2026-12-22): his own collecting history
    ['/pass-counts', 'Pass counts', 'owner'],   // Dennis only (2026-12-27): how many people hold each player, by year and rarity
    ['/send', 'Send a notification', 'owner'],   // Dennis only (2026-12-06): a custom notification to chosen members   // everyone (Dennis, 2026-12-05): 2016 golf's own board, packs and top players
    ['/testers', 'Testers', 'owner'],   // Dennis only (2026-11-25): who can test pages still being built
    ['/supportbar', 'Support bar & budget', 'owner'],   // Dennis only (2026-12-18)
    ['/survey', 'Giveaway survey', 'owner'],   // Dennis only (2026-12-20)
    ['/wrapped', 'Rax Wrapped', 'owner'],   // Dennis (2026-12-25): his to preview; members open it from Home once he shares it
    ['/new', 'New features', 'owner'],   // Dennis (2026-12-21): what was built from the survey; members once he shares it
    ['/ai', 'Ask Rax Academy', 'ai']   // Dennis + his early-access list (2026-12-18)
  ];
  // Default menu order (Dennis, 2026-11-17); a member's own order from the UI panel replaces it.
  var NAV_DEFAULT = ['/swaps', '/boosts', '/predictions', '/fantasy', '/graphics', '/board#otd', '/board', '/bulk', '/packs', '/golf2016', '/projections', '/misc', '/notifications', '/reports', '/board#gamedata', '/admin', '/testers'];
  window.RB_NAV_PAGES = PAGES;
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  var ss = { get: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} } };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  // Access is cached per account (2026-11-17): switching or viewing as someone else re-checks it, so
  // their menu never shows pages only you can open.
  var tok = ls.get('ratebrd_token_v1') || '';
  var tkey = (function (x) { var h = 5381; for (var i = 0; i < x.length; i++) h = ((h << 5) + h + x.charCodeAt(i)) | 0; return String(h); })(tok);
  var ACC = {}, fresh = false; try { var c = JSON.parse(ss.get('rb_nav_acc_v2') || 'null'); if (c && c.t === tkey && Date.now() - c.at < 10 * 60e3) { ACC = c.acc || {}; fresh = true; } } catch (e) {}
  var ui = function () { try { return JSON.parse(ls.get('rb_ui_v1') || '{}') || {}; } catch (e) { return {}; } };
  // Signed out, the pages that only show a member's own things stay out of the menu (Dennis, 2026-12-24).
  var ACCT_ONLY = ['/hour', '/my', '/notifications', '/reports'];
  var canOpen = function (p) { if (!tok && ACCT_ONLY.indexOf(p[0]) >= 0) return false; return !p[2] || (p[2] === 'pred' ? !!ACC.pred : p[2] === 'owner' ? !!ACC.owner : p[2] === 'ai' ? !!(ACC.ai || ACC.owner) : p[2] === 'test' ? !!ACC.owner || (ACC.tests || []).indexOf(p[0]) >= 0 : !!ACC.admin); };

  function list() {
    var u = ui(), hid = u.navHidden || [], o = (u.navOrder && u.navOrder.length) ? u.navOrder : NAV_DEFAULT;
    var rest = PAGES.slice(1).filter(function (p) { return canOpen(p) && hid.indexOf(p[0]) < 0; });
    var pos = function (h, i) { var k = o.indexOf(h); return k < 0 ? 1e3 + i : k; };
    var subs = rest.filter(function (p) { return p[3]; }); rest = rest.filter(function (p) { return !p[3]; });
    rest = rest.map(function (p, i) { return [p, pos(p[0], i)]; }).sort(function (a, b) { return a[1] - b[1]; }).map(function (x) { return x[0]; });
    // Sub-pages ride directly under their parent, wherever it's moved to (and go when it's hidden).
    var out = []; rest.forEach(function (p) { out.push(p); subs.forEach(function (sp) { if (sp[3] === p[0]) out.push(sp); }); });
    return [PAGES[0]].concat(out);
  }
  function here(h) { var p = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/', hh = location.hash;
    if (h.indexOf('#') > 0) return p + hh === h; if (h === '/board' && /^#(otd|gamedata)/.test(hh) && p === '/board') return false; return p === h; }

  var css = document.createElement('style');
  css.textContent = '.rbnav{position:relative;display:inline-flex}.rbnav-b{display:inline-flex;align-items:center;gap:7px;background:var(--panel2,#1d2433);color:var(--ink,#e8ecf3);border:1px solid var(--line,#2a3346);border-radius:10px;padding:7px 11px;font:700 14px system-ui,-apple-system,sans-serif;cursor:pointer;white-space:nowrap}'
    + '.rbnav-b:hover{border-color:var(--accent,#E8A33D)}.rbnav-b i{display:inline-block;width:14px;height:10px;background:linear-gradient(currentColor 0 0) top/100% 2px no-repeat,linear-gradient(currentColor 0 0) center/100% 2px no-repeat,linear-gradient(currentColor 0 0) bottom/100% 2px no-repeat}'
    + '.rbnav-m{position:fixed;z-index:9999;min-width:210px;max-width:calc(100vw - 24px);max-height:calc(100vh - 80px);overflow:auto;background:var(--panel,#161c28);border:1px solid var(--line,#2a3346);border-radius:12px;padding:6px;box-shadow:0 12px 32px rgba(0,0,0,.5)}'
    + '.rbnav-m a{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:8px;color:var(--ink,#e8ecf3);text-decoration:none;font:600 15px system-ui,-apple-system,sans-serif}'
    + '.rbnav-m a:hover{background:var(--panel2,#1d2433)}.rbnav-m a .d{width:7px;height:7px;border-radius:50%;background:var(--line,#2a3346);flex:none}'
    + '@media (max-width:1023.9px){.rblinks,.rbme{display:none!important}}.rbnav-top{display:flex;justify-content:center;padding:10px 12px 0;position:relative;z-index:50}'
    + '.rbbrand-t{display:inline-flex;flex-direction:column;line-height:1.1}.rbwho{display:block;font:600 11px system-ui,-apple-system,sans-serif;color:var(--mute,#9aa3b5);letter-spacing:0;margin-top:1px}'
    + '.rbcta{background:var(--accent,#E8A33D)!important;color:#141925!important;border-color:transparent!important;text-decoration:none;font-weight:800}'
    + '.rbsignin{display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;margin:10px 12px 0;padding:10px 14px;border-radius:14px;border:1px solid var(--line,#2a3346);background:var(--panel2,#1d2433);font:600 14px system-ui,-apple-system,sans-serif;color:var(--ink,#e8ecf3);text-align:center}'
    + '.rbsignin a{background:var(--accent,#E8A33D);color:#141925;border-radius:999px;padding:6px 14px;text-decoration:none;font-weight:800}.rbsignin.only{border-color:var(--accent,#E8A33D)}@media (max-width:600px){.rbsignin{flex-wrap:nowrap;justify-content:space-between;text-align:left;font-size:12.5px;line-height:1.35;padding:8px 10px 8px 14px}.rbsignin a{flex:none;padding:9px 14px}}'
    + '.rbnav-top{gap:8px;flex-wrap:wrap;align-items:center}.rbsup.ic .t{display:none}@media (max-width:430px){.rbsup.ic{display:none!important}.rbsup.ic2 .t{display:none}.rbsup.ic2{padding-left:12px!important;padding-right:12px!important}}.rbsup{color:var(--accent,#E8A33D)!important;border-color:color-mix(in srgb,var(--accent,#E8A33D) 50%,transparent)!important;text-decoration:none;display:inline-flex;align-items:center;gap:4px}.rbscan b{font-size:15px;line-height:1}.rbscan.on b{display:inline-block;animation:rbspin 1s linear infinite}.rbscan:disabled{opacity:.8;cursor:default}@keyframes rbspin{to{transform:rotate(360deg)}}'
    + '.rbnav-top.even{display:grid!important;grid-auto-flow:column;grid-auto-columns:1fr;gap:8px}.rbnav-top.even .rbbar-r,.rbnav-top.even .rbnav{display:contents}.rbnav-top.even{grid-template-rows:auto}.rbnav-top.even .rbscan-m{position:absolute;left:12px;right:12px;top:calc(100% + 6px);background:var(--panel,#1d2433);border:1px solid var(--line,#2c3549);border-radius:12px;padding:8px 12px;z-index:5}'
    + '.rbnav-top.even .rbnav-b{width:100%;min-width:0;justify-content:center;white-space:nowrap;padding-left:4px!important;padding-right:4px!important;display:inline-flex;align-items:center;gap:5px}.rbnav-top.even .rbnav-b i{flex:none}'
    + '.rbscan-m{flex-basis:100%;text-align:center;font:600 13px system-ui,-apple-system,sans-serif;color:var(--mute,#9aa3b5);min-height:0;padding:0 8px}.rbscan-m:empty{display:none}'
    + '.rbnav-m a.cur{color:var(--accent,#E8A33D);font-weight:800}.rbnav-m a.cur .d{background:var(--accent,#E8A33D)}.rbnav-m .s{height:1px;background:var(--line,#2a3346);margin:6px 4px}.rbnav-m a.cz{font-size:13px;color:var(--mute,#9aa3b5)}.rbnav-m a.sub{padding:7px 12px 7px 30px;font-size:14px;color:var(--mute,#9aa3b5)}.rbnav-m a.sub .d{width:5px;height:5px}.rbnav-m a.sub.cur{color:var(--accent,#E8A33D)}'
    + '.rbacc-h{padding:6px 12px 2px;font:800 11px system-ui,-apple-system,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--mute,#9aa3b5)}.rbnav-m a.rbacc{font-size:14.5px}.rbnav-m a.rbacc em{margin-left:auto;font-style:normal;font-size:11px;font-weight:600;color:var(--mute,#9aa3b5)}.rbnav-m a.rbacc.me{color:var(--accent,#E8A33D);font-weight:800;cursor:default}.rbnav-m a.rbacc.me .d{background:var(--accent,#E8A33D)}.rbnav-m a.rbacc.add{color:var(--accent,#E8A33D);font-weight:700;padding-left:29px}';
  document.head.appendChild(css);

  /* Accounts in the Menu (Dennis, 2026-12-21: survey request "Switch accounts on every page"): the same saved
     accounts as Home's "Accounts" switcher and acct.js (ratebrd_accounts_v1 + the live token/device/session keys,
     same format), so switching here reloads this page as the other account. Signed-in only. */
  var A_TOKEN = 'ratebrd_token_v1', A_DEVICE = 'ratebrd_device_v1', A_SESSION = 'ratebrd_session', A_ACCTS = 'ratebrd_accounts_v1';
  var aSet = function (k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
  function aDevice() { try { var d = JSON.parse(ls.get(A_DEVICE) || 'null'); if (d && d.key) return d; } catch (e) {} var s = ls.get(A_SESSION); return s ? { key: s, name: s } : null; }
  function aList() { try { var a = JSON.parse(ls.get(A_ACCTS) || '[]'); return Array.isArray(a) ? a.filter(function (x) { return x && x.key && x.token; }) : []; } catch (e) { return []; } }
  function aKeep() { var d = aDevice(), t = ls.get(A_TOKEN); if (!d || !d.key || !t) return; var a = aList().filter(function (x) { return x.key !== d.key; }); a.unshift({ key: d.key, name: d.name || d.key, token: t }); aSet(A_ACCTS, JSON.stringify(a.slice(0, 8))); }
  function acctItems() {
    var d = aDevice(); if (!tok || !d) return '';
    var others = aList().filter(function (x) { return x.key !== d.key; });
    return '<div class="s"></div><div class="rbacc-h">Accounts</div><a role="menuitem" class="rbacc me" aria-disabled="true"><span class="d"></span>@' + esc(d.name || d.key) + '<em>active</em></a>'
      + others.map(function (x) { return '<a role="menuitem" class="rbacc" href="#" data-acct-use="' + esc(x.key) + '"><span class="d"></span>@' + esc(x.name || x.key) + '<em>switch</em></a>'; }).join('')
      + '<a role="menuitem" class="rbacc add" href="#" data-acct-add="1">+ Add account</a>';
  }
  function acctClick(a) {
    if (a.dataset.acctUse) { var x = aList().filter(function (y) { return y.key === a.dataset.acctUse; })[0]; if (!x) return; aKeep();
      aSet(A_TOKEN, x.token); aSet(A_DEVICE, JSON.stringify({ key: x.key, name: x.name, ts: Date.now() })); aSet(A_SESSION, x.key);
      try { sessionStorage.removeItem('rb_nav_acc_v2'); } catch (e) {}
      location.reload(); return; }
    if (a.dataset.acctAdd) { aKeep(); aSet(A_TOKEN, null); aSet(A_DEVICE, null); aSet(A_SESSION, null);   // this account stays saved
      try { sessionStorage.setItem('rb_addacct', '1'); } catch (e) {}
      location.href = '/?next=' + encodeURIComponent(location.pathname + location.search + location.hash); }
  }

  var open = null;
  function close() { if (open) { open.m.remove(); open.b.setAttribute('aria-expanded', 'false'); open = null; } }
  function show(b) {
    close();
    var m = document.createElement('div'); m.className = 'rbnav-m'; m.setAttribute('role', 'menu');
    m.innerHTML = list().map(function (p) { var c = here(p[0]), cl = (c ? 'cur' : '') + (p[3] ? ' sub' : ''); return '<a role="menuitem" href="' + esc(p[0]) + '"' + (cl.trim() ? ' class="' + cl.trim() + '"' : '') + (c ? ' aria-current="page"' : '') + '><span class="d"></span>' + esc(p[1]) + '</a>' + (p[0] === '/' ? '<div class="s"></div>' : ''); }).join('')
      + acctItems()
      + '<div class="s"></div><a role="menuitem" class="cz" href="/?ui=1">Customize this menu</a>';
    document.body.appendChild(m);
    var r = b.getBoundingClientRect(), w = m.offsetWidth;
    m.style.top = Math.round(r.bottom + 6) + 'px';
    m.style.left = Math.round(Math.max(12, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 12))) + 'px';
    m.addEventListener('click', function (e) { var ac = e.target.closest('a.rbacc'); if (ac) { e.preventDefault(); if (!ac.classList.contains('me')) acctClick(ac); return; } var a = e.target.closest('a'); if (a && a.getAttribute('href').indexOf('#') > 0 && location.pathname.replace(/\.html$/, '') === a.getAttribute('href').split('#')[0]) setTimeout(close, 0); });
    b.setAttribute('aria-expanded', 'true'); open = { m: m, b: b };
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.rbnav-b:not(.rbscan):not(.rbedit):not(.rbsup):not(.rbcta)');
    if (b) { e.preventDefault(); if (open && open.b === b) close(); else show(b); return; }
    if (open && !open.m.contains(e.target)) close();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  addEventListener('resize', close); addEventListener('scroll', function (e) { if (open && !open.m.contains(e.target)) close(); }, true);

  /* Wide screens (2026-12-22): the member's own menu, in their order and without what they hid, laid out along the bar,
     so the main tools are one click away. As many as fit; the Menu button still has everything. */
  var SHORT = { 'Bulk ratings': 'Bulk', 'Miscellaneous features': 'More tools', 'Fantasy optimizer': 'Fantasy', 'Ask Rax Academy': 'Ask', 'Send a notification': 'Send' };
  function linksHtml() {
    if (path0 === '/my' && tok && innerWidth < 1024) return '';
    // Tools first; the pages about your own account come last, unless you've set your own order.
    var L = list().filter(function (p) { return p[0] !== '/' && p[0] !== '/my' && !p[3]; }), late = /^\/(notifications|reports|send|testers|supportbar|survey|new)$/;
    if (!(ui().navOrder || []).length) L = L.filter(function (p) { return !late.test(p[0]); }).concat(L.filter(function (p) { return late.test(p[0]); }));
    return '<nav class="rblinks" aria-label="Tools">' + L
      .map(function (p) { var c = here(p[0]); return '<a href="' + esc(p[0]) + '"' + (c ? ' class="cur" aria-current="page"' : '') + '>' + esc(SHORT[p[1]] || p[1]) + '</a>'; }).join('') + '</nav>';
  }
  function redoLinks() { var o = document.querySelector('.rblinks'); if (!o) return; var t = document.createElement('div'); t.innerHTML = linksHtml(); var nw = t.firstChild; if (!nw || nw.innerHTML === o.innerHTML) return; o.replaceWith(nw); fitLinks(); }
  function markLinks() { document.querySelectorAll('.rblinks a').forEach(function (a) { var c = here(a.getAttribute('href')); a.classList.toggle('cur', c); if (c) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
  // Links that don't fit wrap out of sight (desk.css); take those out of the Tab order too.
  function fitLinks() {
    var n = document.querySelector('.rblinks'); if (!n) return;
    var fit = function () { var as = n.children, top = as[0] ? as[0].offsetTop : 0; for (var i = 0; i < as.length; i++) as[i].style.visibility = as[i].offsetTop > top + 4 ? 'hidden' : ''; };
    if (window.ResizeObserver) new ResizeObserver(fit).observe(n); else fit();
  }

  // One centred bar at the very top of every page (not inside the OTD frame on the board).
  /* Scan button beside the menu (Dennis, 2026-11-17) on Boosts, Pack data, Board (OTD), Projections and Bulk:
     the site's one scan of your passes. Swaps keeps its own. When it finishes the page refreshes what it shows
     (window.rbAfterScan) or reloads. */
  var SCAN_PAGES = { '/boosts': 'boosts', '/packs': 'packs', '/board': 'board', '/projections': 'projections', '/bulk': 'bulk', '/otd': 'otd', '/my': 'my' };
  var path0 = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
  var scanPage = SCAN_PAGES[path0] || null;
  function draw() {
    if (window.top !== window || !document.body || document.querySelector('.rbnav-top:not(.rbpub)')) return;
    var d = document.createElement('div'); d.className = 'rbnav-top' + (path0 === '/my' && tok ? ' even' : '');
    // App bar (2026-11-30): the brand on the left goes Home; Menu (and Scan where it applies) on the right.
    /* Who's signed in (Dennis, 2026-12-10): signed out shows "Not signed in" on the left and Sign up / Log in on
       the right; signed in shows the account under the brand. */
    var dev = null; try { dev = JSON.parse(ls.get('ratebrd_device_v1') || 'null'); } catch (e) {}
    var who = tok && dev ? (dev.name || dev.key || '') : '';
    var nextQ = '/?login=1&next=' + encodeURIComponent(location.pathname + location.search + location.hash);
    d.innerHTML = (path0 === '/my' && tok ? '<button type="button" class="rbnav-b rbedit" id="rbedit">&#9998; Edit</button>'   // Your account: Edit in place of the brand (2026-12-14)
      : '<a class="rbbrand" href="/"><span class="rbbrand-t">Rax Academy<small class="rbwho">' + (tok ? (who ? '@' + esc(who) : 'Signed in') : 'Not signed in') + '</small></span></a>') + linksHtml() + '<span class="rbbar-r">'
      + (scanPage && tok ? '<button type="button" class="rbnav-b rbscan" id="rbscan"><b>&#10227;</b>Scan</button>' : '')
      + (tok && who && path0 !== '/my' ? '<a class="rbme" href="/my" title="Your account">@' + esc(who) + '</a>' : '')   // wide screens only (2026-12-22)
      + (!tok ? '<a class="rbnav-b rbcta" rel="nofollow" href="' + esc(nextQ) + '">Sign up / Log in</a>' : '')
      + '<span class="rbnav"><button type="button" class="rbnav-b" aria-haspopup="menu" aria-expanded="false"><i></i>Menu &#9662;</button></span>'
      + (path0 !== '/support' ? '<a class="rbnav-b rbsup' + (tok ? (scanPage && path0 !== '/my' ? ' ic2' : '') : ' ic') + '" href="/support" aria-label="Support Rax Academy">&#9829;<span class="t"> Support</span></a>' : '') + '</span>'   // Support (Dennis, 2026-12-14)
      + (scanPage && tok ? '<div class="rbscan-m" id="rbscanmsg" role="status" aria-live="polite"></div>' : '');
    document.body.insertBefore(d, document.body.firstChild);
    fitLinks();
    /* Signed out: every page opens. Only Swaps, which can be looked at but not used, has a strip saying so; the other
       pages' second sign-in button went (Dennis, 2026-12-24) - Sign up / Log in stays in the top bar. */
    var only = /^\/(swaps|hour)$/.test(path0);
    if (!tok && only && !document.documentElement.classList.contains('rb-nav')) {
      var bn = document.createElement('div'); bn.className = 'rbsignin only';
      bn.innerHTML = '<span>' + 'You can look around - using this feature needs an account.' + '</span><a rel="nofollow" href="' + esc(nextQ) + '">Sign in</a>';
      d.after(bn);
      window.RB_VIEWONLY = true;
    }
    var b = document.getElementById('rbscan'); if (b) b.addEventListener('click', function () { runScan(); });
    var be = document.getElementById('rbedit'); if (be) be.addEventListener('click', function () { if (typeof window.rbEdit === 'function') window.rbEdit(); });
    if (scanPage && tok) setTimeout(function () { fetch('/api/swaps?op=scanstatus&page=' + scanPage, { headers: { 'x-rb-token': tok } }).then(function (r) { return r.json(); })
      .then(function (st) { if (st && (st.state === 'queued' || st.state === 'running')) runScan(); }).catch(function () {}); }, 400);
  }
  var scanning = false;
  var sayT = null;
  function say(t) { var m = document.getElementById('rbscanmsg'); if (!m) return; m.textContent = t || ''; clearTimeout(sayT);
    // A finished scan's message clears itself so it doesn't sit over the page (2026-12-15).
    if (t && !/^Scanning|scan line/.test(t)) sayT = setTimeout(function () { if (m.textContent === t) m.textContent = ''; }, 8000); }
  function api(u) { return fetch(u, { headers: { 'x-rb-token': tok } }).then(function (r) { return r.json().catch(function () { return { error: 'Could not reach the site.' }; }); }, function () { return { error: 'Could not reach the site.' }; }); }
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  async function runScan() {
    if (scanning) return; scanning = true;
    var b = document.getElementById('rbscan'); if (b) { b.disabled = true; b.classList.add('on'); }
    say('Scanning your passes - usually about 25 seconds.');
    var part = 0, j = null, waits = 0, canDm = null;
    try {
      for (var i = 0; i < 60; i++) {
        j = await api('/api/swaps?op=scan&part=' + part + '&page=' + scanPage);
        if (j && j.dm != null) canDm = j.dm;
        if (j && j.queued) { say("You're #" + j.position + ' in the scan line - about ' + j.wait + '. ' + (canDm ? "You can leave - we'll DM you on Real when it's done." : 'You can leave - it keeps running.')); await wait(4000); i--; if (++waits > 900) { j = { error: 'The scan line is very long right now - try again later.' }; break; } continue; }
        if (j && j.busy) { await wait(3000); i--; if (++waits > 900) { j = { error: 'Try again in a minute.' }; break; } continue; }
        if (!j || j.error || j.done) break;
        say('Scanning your passes - usually about 25 seconds.'); part = j.next;
      }
      if (!j) j = { error: 'Could not reach the site.' };
      if (!j.error && !j.done) j = { error: 'The scan took too long - try again.' };
    } catch (e) { j = { error: 'Could not reach the site.' }; }
    scanning = false; if (b) { b.disabled = false; b.classList.remove('on'); }
    if (j.error) { say(j.error); return; }
    if (j.cached) { say(j.note || 'Using your last scan.'); return; }
    // A scan Real refused keeps the last one: say that, not "read just now" (2026-11-30).
    say(j.realDown || /nothing could be read/i.test(j.note || '') ? 'Real is limiting reads right now - using your last scan (' + (j.passes || []).length + ' passes). Try again in a few minutes.' : ((j.passes || []).length) + ' passes read just now.' + (j.note ? ' ' + j.note : '')
      + (j.boardDown && j.boardDown.length ? ' Taken off the Board (Iconic): ' + j.boardDown.join(', ') + '.' : ''));   // 2026-12-21 survey request
    try { window.dispatchEvent(new CustomEvent('rb-scanned', { detail: j })); } catch (e) {}
    if (typeof window.rbAfterScan === 'function') { try { await window.rbAfterScan(j); } catch (e) {} }
    else setTimeout(function () { location.reload(); }, 1200);
  }
  window.rbScan = runScan;
  /* Links inside a frame (Your account's tabs, OTD on the board, 2016 golf's Buy/Sell) - 2026-12-14. A link that just
     navigates the frame opens Real's website inside it ("Get Real") instead of the Real app, and our own pages end up
     nested. So every link in a frame opens in the whole window, where the phone hands realapp.com links to the app;
     links meant for a new tab keep doing that. */
  if (window.top !== window) document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]'); if (!a || e.defaultPrevented) return;
    var h = a.getAttribute('href') || ''; if (!h || h.charAt(0) === '#' || /^(javascript|mailto|tel|blob|data):/i.test(h)) return;
    if (a.hasAttribute('download')) return;
    var u; try { u = new URL(a.href, location.href); } catch (er) { return; }
    var real = /(^|\.)realapp\.com$/i.test(u.hostname);
    if (!real && a.target === '_blank') return;
    // Let the tap itself open it (aimed at the whole window): only a real link tap makes an iPhone open the Real app.
    a.setAttribute('target', '_top');
  }, true);
  /* Drawn as soon as the page has a body (2026-12-22), not after the whole page is read: the bar used to land late and
     push a long page down. */
  if (document.body) draw(); else {
    document.addEventListener('DOMContentLoaded', draw);
    if (window.MutationObserver) { var bo = new MutationObserver(function () { if (document.body) { bo.disconnect(); draw(); } }); bo.observe(document.documentElement, { childList: true }); }
  }
  addEventListener('hashchange', markLinks);
  window.rbNavDraw = draw; window.rbNavList = list;

  // Access (for Predictions / Admin) and the latest menu settings, once every 10 minutes per tab.
  if (tok && !fresh) {
    (window.rbMe ? window.rbMe() : fetch('/api/rax?market=me', { headers: { 'x-rb-token': tok } }).then(function (r) { return r.json(); })).then(function (j) {
      if (!j || !j.signedIn) return; ACC = { admin: !!j.admin, pred: !!j.pred, owner: !!j.owner, ai: !!j.ai, tests: j.tests || [] }; ss.set('rb_nav_acc_v2', JSON.stringify({ at: Date.now(), t: tkey, acc: ACC })); redoLinks();
    }).catch(function () {});
    fetch('/api/kv', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-rb-token': tok }, body: JSON.stringify({ op: 'uiPrefs' }) }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.prefs) { var u = ui(); u.navHidden = j.prefs.navHidden || []; u.navOrder = j.prefs.navOrder || []; u.hideReps = j.prefs.hideReps || []; ls.set('rb_ui_v1', JSON.stringify(u)); redoLinks(); }
    }).catch(function () {});
  }
})();

/* Bottom tabs and supporter badges live in /tabs.js (2026-12-17), loaded here and on pages without this menu. */
(function(){ if (window.__rbTabsOn || document.querySelector('script[src^="/tabs.js"]')) return; var t = document.createElement('script'); t.src = '/tabs.js?v=11'; t.defer = true; document.head.appendChild(t); })();
