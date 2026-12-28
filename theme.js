/* Look settings (Dennis, 2026-11-16): the colour theme a member picked on Home's UI panel, applied to
   every page before it draws. Saved per account on the server and cached here. */
(function () {
  var T = {
    midnight: { bg: '#0b0e14', panel: '#121722', panel2: '#18202e', line: '#232c3d', accent: '#E8A33D', tile: '#3d6fd6' },
    ocean:    { bg: '#0c1a22', panel: '#12252e', panel2: '#182f3a', line: '#22404c', accent: '#2ec4b6', tile: '#1f9fb0' },
    forest:   { bg: '#0f1a14', panel: '#15241b', panel2: '#1b2e22', line: '#27402f', accent: '#7bd88f', tile: '#3a9d5d' },
    plum:     { bg: '#16111e', panel: '#1f1829', panel2: '#281f35', line: '#3a2c4d', accent: '#c08bff', tile: '#8b5cf6' },
    crimson:  { bg: '#190f11', panel: '#231618', panel2: '#2d1c1f', line: '#45292c', accent: '#ff7a6b', tile: '#d64545' },
    slate:    { bg: '#1b1e23', panel: '#23272e', panel2: '#2b3038', line: '#3a404b', accent: '#e9c46a', tile: '#6b7a90' },
    // Light (Dennis, 2026-12-17): dark text on white; also sets the text colours the dark themes leave alone.
    light:    { bg: '#eef0f5', panel: '#ffffff', panel2: '#f2f4f8', line: '#d5dae3', accent: '#b56d0f', tile: '#2f62c9', ink: '#141821', mute: '#586274', light: true }
  };
  // Your own colours (2026-11-16): background, boxes and highlight from the colour wheel; the panels
  // and lines are worked out from the background so everything stays readable.
  var hex = function (h) { h = String(h || '').replace('#', ''); return /^[0-9a-f]{6}$/i.test(h) ? h : null; };
  var mix = function (h, w, t) { var a = parseInt(h, 16), b = parseInt(w, 16), o = ''; for (var i = 16; i >= 0; i -= 8) { var x = (a >> i) & 255, y = (b >> i) & 255; o += ('0' + Math.round(x + (y - x) * t).toString(16)).slice(-2); } return '#' + o; };
  window.rbCustomTheme = function (c) { var bg = hex(c && c.bg) || '141925', ac = hex(c && c.accent) || 'E8A33D', tl = hex(c && c.tile) || '3d6fd6';
    return { bg: '#' + bg, panel: mix(bg, 'ffffff', 0.05), panel2: mix(bg, 'ffffff', 0.09), line: mix(bg, 'ffffff', 0.16), accent: '#' + ac, tile: '#' + tl }; };
  window.RB_THEMES = T;
  /* A highlight too dark to read on the dark pages (a member's own colour, 2026-12-15) is lifted toward white,
     keeping its hue, until text and buttons in it read clearly. */
  var lum = function (h) { var n = parseInt(h.replace('#', ''), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  var readable = function (h) { var x = hex(h); if (!x) return h; for (var t = 0; t <= 1.001; t += 0.05) { var m = t ? mix(x, 'ffffff', t) : '#' + x; if (lum(m) >= 0.3) return m; } return '#ffffff'; };
  window.rbApplyTheme = function (name, custom) {
    var t = name === 'custom' ? window.rbCustomTheme(custom) : T[name], r = document.documentElement;
    if (t && t.accent && !t.light) t = Object.assign({}, t, { accent: readable(t.accent) });
    ['bg', 'panel', 'panel2', 'line', 'accent', 'tile', 'ink', 'mute'].forEach(function (k) { if (t && t[k]) r.style.setProperty('--' + k, t[k]); else r.style.removeProperty('--' + k); });
    r.classList.toggle('rb-light', !!(t && t.light));
    r.setAttribute('data-theme', t ? name : 'default');
  };
  var p = {}; try { p = JSON.parse(localStorage.getItem('rb_ui_v1') || '{}') || {}; } catch (e) {}
  /* Testing someone's shared UI (2026-12-20, /look): their look replaces yours in this tab until you keep it or stop. */
  var tst = null; try { tst = JSON.parse(sessionStorage.getItem('rb_ui_test_v1') || 'null'); } catch (e) {}
  if (tst && tst.look) p = Object.assign({}, p, { theme: tst.look.theme || '', custom: tst.look.custom, clouds: tst.look.clouds || null, still: !!tst.look.still });
  window.RB_UI_TEST = tst && tst.look ? tst : null;
  if (p.theme) window.rbApplyTheme(p.theme, p.custom);
  /* Moving background (2026-12-17): on unless the member switched it off on Home's UI panel. On phones it is still
     unless they turned it on there (Dennis, 2026-12-26: "extremely laggy since a few updates"): with every box frosted,
     a phone has to blur the clouds again each time they move, even on a page nobody is touching. */
  window.RB_PHONE = false; try { window.RB_PHONE = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 600; } catch (e) {}
  window.rbStill = function (u) { return !!(u && u.still) || (window.RB_PHONE && !(u && u.phoneMove)); };
  window.rbMoveSet = function (on) { return window.RB_PHONE ? (on ? { phoneMove: true, still: false } : { phoneMove: false }) : { still: !on }; };   // what the switch saves
  if (window.rbStill(p)) document.documentElement.classList.add('rb-still');
  /* Light look for phones that can't keep up (2026-12-26, grilupi74: still laggy with the clouds off). The frosted boxes were
     the cost: each one blurs what is behind it again on every frame of a scroll. A phone that keeps dropping to under 20
     frames a second while scrolling, or has 3 GB of memory or less, gets solid boxes and no cloud texture, kept for 30 days.
     Everyone else sees no change. */
  var LK = 'rb_lite_v1', H = document.documentElement, lite = false; try { lite = Number(localStorage.getItem(LK)) > Date.now(); } catch (e) {}
  if (window.RB_PHONE && navigator.deviceMemory && navigator.deviceMemory <= 3) lite = true;
  window.rbLite = function (on) { try { on ? localStorage.setItem(LK, String(Date.now() + 30 * 86400000)) : localStorage.removeItem(LK); } catch (e) {} H.classList.toggle('rb-lite', !!on); };
  var sty = document.createElement('style'); sty.textContent = 'html.rb-lite *,html.rb-lite *::before,html.rb-lite *::after{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}'
    + 'html.rb-lite.glass-on{--g-bg:color-mix(in srgb,var(--panel,#1e2432) 90%,transparent)}html.rb-lite.glass-on body::after{display:none!important}html.rb-lite.glass-on body::before{animation:none!important;will-change:auto}'
    + 'html.rb-lite.glass-on .rbnav-top,html.rb-lite.glass-on .rbnav-m,html.rb-lite .rbtab.rbtab{background:var(--panel,#1e2432)!important}html.rb-lite #rbsat{background:color-mix(in srgb,var(--bg,#141925) 88%,transparent)}'
    + 'html.rb-lite.glass-on body section,html.rb-lite.glass-on body .card,html.rb-lite.glass-on body .tile{box-shadow:none!important}';
  (document.head || H).appendChild(sty);
  if (lite) H.classList.add('rb-lite');
  else if (window.RB_PHONE && window.requestAnimationFrame) { var bad = 0, on = false, end = 0, last = 0, n = 0, slow = 0, from = Date.now();
    var f = function (t) { if (last) { n++; if (t - last > 50) slow++; } last = t; if (Date.now() < end) return requestAnimationFrame(f); on = false; if (n >= 8 && slow / n > .35) bad++; else if (n >= 20) bad = Math.max(0, bad - 1); if (bad >= 3) { removeEventListener('scroll', s); window.rbLite(true); } };
    var s = function () { if (Date.now() - from < 4000 || document.hidden) return; end = Date.now() + 180; if (!on) { on = true; last = 0; n = 0; slow = 0; requestAnimationFrame(f); } };
    addEventListener('scroll', s, { passive: true }); }
})();
/* Background clouds (2026-12-18, Misc > Background). A member's own clouds replace the default ones: each has a spot on
   the screen (x, y in % of the screen), a size, a strength and a colour ('tile' / 'accent' follow the theme). The cloud
   layers reach 45% past each edge so they can drift, so a spot on the screen is mapped into that bigger box. */
(function () {
  var col = function (c) { return c === 'tile' ? 'var(--tile,#3d6fd6)' : c === 'accent' ? 'var(--accent,#E9C46A)' : c; };
  var box = function (v) { return Math.round((45 + Number(v)) / 1.9 * 10) / 10; };
  window.RB_CLOUDS_DEFAULT = { tex: 0.95, speed: 1, list: [
    { x: 2, y: 2, r: 72, a: 0.7, c: 'tile' }, { x: 97, y: 31, r: 65, a: 0.55, c: '#a56bff' },
    { x: 31, y: 97, r: 76, a: 0.55, c: 'tile' }, { x: 103, y: 107, r: 57, a: 0.3, c: 'accent' } ] };
  window.rbCloudCSS = function (cl, sel) {
    if (!cl || !Array.isArray(cl.list)) return '';
    var soft = [], strong = [];
    cl.list.forEach(function (c) { var r = Number(c.r) / 1.9, a = Math.max(0, Math.min(1, Number(c.a))), x = box(c.x), y = box(c.y), k = col(c.c);
      soft.push('radial-gradient(' + (r * .8).toFixed(1) + '% ' + (r * .64).toFixed(1) + '% at ' + x + '% ' + y + '%,color-mix(in srgb,' + k + ' ' + Math.round(a * 50) + '%,transparent),transparent 72%)');
      strong.push('radial-gradient(' + r.toFixed(1) + '% ' + (r * .8).toFixed(1) + '% at ' + x + '% ' + y + '%,color-mix(in srgb,' + k + ' ' + Math.round(a * 100) + '%,transparent),transparent 75%)'); });
    var sp = Math.max(.25, Math.min(3, Number(cl.speed) || 1)), none = 'radial-gradient(transparent,transparent)';
    return sel + '::before{background:' + (soft.join(',') || none) + ';animation-duration:' + (20 / sp).toFixed(1) + 's}'
      + sel + '::after{background:' + (strong.join(',') || none) + ';opacity:' + Math.max(0, Math.min(1, Number(cl.tex))) + ';animation-duration:' + (27 / sp).toFixed(1) + 's}';
  };
  window.rbApplyClouds = function (cl) {
    var el = document.getElementById('rbclouds'); if (!el) { el = document.createElement('style'); el.id = 'rbclouds'; (document.head || document.documentElement).appendChild(el); }
    el.textContent = cl ? window.rbCloudCSS(cl, 'html.glass-on:root body') : '';
  };
  try { var p = JSON.parse(localStorage.getItem('rb_ui_v1') || '{}') || {}; if (window.RB_UI_TEST) p = window.RB_UI_TEST.look; if (p.clouds) window.rbApplyClouds(p.clouds); } catch (e) {}
})();
/* Shared UIs (2026-12-20). rbLookOf: your current look. rbKeepLook: make a look yours (saved to your account when signed in).
   While testing someone's look, a bar at the bottom of every page offers Keep it / Stop testing. */
(function () {
  window.rbLookOf = function () { var u = {}; try { u = JSON.parse(localStorage.getItem('rb_ui_v1') || '{}') || {}; } catch (e) {}
    return { theme: u.theme || '', custom: u.custom || null, clouds: u.clouds || null, still: !!u.still }; };
  window.rbKeepLook = function (look) {
    var u = {}; try { u = JSON.parse(localStorage.getItem('rb_ui_v1') || '{}') || {}; } catch (e) {}
    try { localStorage.setItem('rb_ui_prev_v1', JSON.stringify(window.rbLookOf())); } catch (e) {}   // for Undo
    var set = { theme: look.theme || '', still: !!look.still, clouds: look.clouds || null };
    if (look.custom) set.custom = look.custom;
    u.theme = set.theme; u.still = set.still; if (look.custom) u.custom = look.custom; if (look.clouds) u.clouds = look.clouds; else delete u.clouds;
    try { localStorage.setItem('rb_ui_v1', JSON.stringify(u)); sessionStorage.removeItem('rb_ui_test_v1'); } catch (e) {}
    var t = ''; try { t = localStorage.getItem('ratebrd_token_v1') || ''; } catch (e) {}
    if (!t) return Promise.resolve({ ok: true, local: true });
    return fetch('/api/kv', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-rb-token': t }, body: JSON.stringify({ op: 'uiPrefs', set: set }) })
      .then(function (r) { return r.json(); }).catch(function () { return { ok: true, local: true }; });
  };
  var tst = window.RB_UI_TEST; if (!tst) return;
  function bar() {
    if (!document.body || document.getElementById('rbtestbar')) return;
    var d = document.createElement('div'); d.id = 'rbtestbar';
    d.setAttribute('style', 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(92px + env(safe-area-inset-bottom));z-index:2147482000;display:flex;gap:8px;align-items:center;max-width:calc(100% - 20px);padding:8px 8px 8px 14px;border-radius:999px;background:rgba(15,19,28,.92);border:1px solid rgba(255,255,255,.14);box-shadow:0 10px 30px rgba(0,0,0,.45);color:#eceae4;font:700 13.5px/1.2 system-ui,-apple-system,sans-serif;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)');
    var b = 'font:inherit;font-weight:800;border-radius:999px;padding:8px 12px;cursor:pointer;white-space:nowrap;';
    d.innerHTML = '<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Testing ' + (tst.by ? '@' + String(tst.by).replace(/[<>&"]/g, '') + '\u2019s' : 'a shared') + ' UI</span>'
      + '<button type="button" data-k="keep" style="' + b + 'border:0;background:var(--accent,#2ec4b6);color:#141925">Keep it</button>'
      + '<button type="button" data-k="stop" style="' + b + 'border:1px solid rgba(255,255,255,.25);background:none;color:#eceae4">Stop</button>';
    d.addEventListener('click', function (e) { var k = e.target.closest('button'); if (!k) return;
      if (k.dataset.k === 'stop') { try { sessionStorage.removeItem('rb_ui_test_v1'); } catch (x) {} location.reload(); return; }
      k.textContent = 'Saving\u2026'; if (tst.id) fetch('/api/swaps?op=lookcopy&id=' + encodeURIComponent(tst.id), { method: 'POST' }).catch(function () {});
      window.rbKeepLook(tst.look).then(function () { d.innerHTML = '<span style="padding:6px 6px 6px 0">It\u2019s yours now \u2713</span>'; setTimeout(function () { d.remove(); }, 2200); }); });
    document.body.appendChild(d);
  }
  if (document.body) bar(); else document.addEventListener('DOMContentLoaded', bar);
})();
/* Light theme fixes (2026-12-17): pages were drawn for dark, so white-on-white spots are turned dark here. */
(function () {
  var c = 'html.rb-light{color-scheme:light}html.rb-light body{color:var(--ink)}'
    + 'html.rb-light input,html.rb-light select,html.rb-light textarea{background:var(--panel2);color:var(--ink);border-color:var(--line)}'
    + 'html.rb-light.glass-on section,html.rb-light.glass-on .rbnav-top,html.rb-light.glass-on .rbnav-m,html.rb-light.glass-on .seg{border-color:rgba(0,0,0,.08)!important;box-shadow:0 6px 22px rgba(20,30,60,.08)!important;--g-hi:rgba(255,255,255,.8)}'
    + 'html.rb-light.glass-on .rbnav-b{background:rgba(0,0,0,.04)!important;border-color:rgba(0,0,0,.1)!important}'
    + 'html.rb-light .rbnav-b,html.rb-light .rbnav-m a{color:var(--ink)!important}'
    + 'html.rb-light h1,html.rb-light h2,html.rb-light h3,html.rb-light b,html.rb-light strong{color:inherit}';
  try { var st = document.createElement('style'); st.id = 'rblight'; st.textContent = c; (document.head || document.documentElement).appendChild(st); } catch (e) {}
})();
/* Frosted strip behind the phone's clock (2026-12-17, see ui.css #rbsat). */
(function () { function add() { try { if (document.getElementById('rbsat') || !document.body) return; var d = document.createElement('div'); d.id = 'rbsat'; d.setAttribute('aria-hidden', 'true'); document.body.appendChild(d); } catch (e) {} }
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
  var on = false; function sc() { var y = (window.scrollY || 0) > 4; if (y !== on) { on = y; document.documentElement.classList.toggle('rb-scrolled', y); } }
  addEventListener('scroll', sc, { passive: true }); addEventListener('pageshow', sc); })();
/* The site-wide finish (2026-11-30): Inter and ui.css on every page, written in while the page is still being read
   so nothing flashes unstyled.
   2026-12-22: the glass look comes in here too (nav.js used to add it after the page had started drawing, which moved
   things about as it landed), Inter no longer holds up the first paint (a same-size stand-in shows until it's in), and
   wide screens get desk.css, the desktop layer. data-pg on <html> names the page, so desk.css can lay each one out. */
(function () {
  var V = '15', DV = '1', root = document.documentElement, wide = false, glass = true;
  var path = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
  root.classList.add('js');
  root.setAttribute('data-pg', path === '/' ? 'home' : path.slice(1).replace(/\//g, '-'));
  if (/^\/learn(\/|$)/.test(path)) root.setAttribute('data-kind', path === '/learn' ? 'index' : 'read');
  if (/^\/sports\//.test(path)) root.setAttribute('data-kind', 'sport');
  // Pages whose width and controls desk.css sets. OTD, Admin and Home keep their own.
  if (/^\/(packs|golf2016|polls|projections|movers|owners|top500|pricehist|tags|misc|graphics|bulk|boosts|swaps|predictions|fantasy|leaders|background|my|notifications|support|new|feature|reports?|username|send|learn|sports|guide|about|contact|privacy|terms)(\/|$)/.test(path)) root.classList.add('rb-d');
  try { if (window.top !== window) root.classList.add('rb-framed'); } catch (e) { root.classList.add('rb-framed'); }
  try { glass = localStorage.getItem('rb_glass_off') !== '1'; var gq = new URLSearchParams(location.search).get('glass');
    if (gq === '1') { localStorage.removeItem('rb_glass_off'); glass = true; } if (gq === '0') { localStorage.setItem('rb_glass_off', '1'); glass = false; } } catch (e) {}
  var mq = window.matchMedia ? matchMedia('(min-width:1024px)') : null; wide = !!(mq && mq.matches);
  if (glass) root.classList.add('glass-on');
  var font = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap';
  var desk = '<link id="rbdesk" rel="stylesheet" href="/desk.css?v=' + DV + '">';
  var tags = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
    + '<link rel="stylesheet" href="' + font + '" media="print" onload="this.media=\'all\'">'
    + '<link id="rbui" rel="stylesheet" href="/ui.css?v=' + V + '">'
    + (glass ? '<link rel="stylesheet" href="/glass.css?v=13"><script src="/glass.js?v=9" defer><\/script>' : '')
    + (wide ? desk : '');
  // A window made wide later gets the desktop layer then.
  if (mq && !wide) { var on = function () { if (mq.matches && !document.getElementById('rbdesk')) document.head.insertAdjacentHTML('beforeend', desk); }; if (mq.addEventListener) mq.addEventListener('change', on); else if (mq.addListener) mq.addListener(on); }
  /* The reading pages (Learn, sports, Guide, Leaders, About...) had only a Sign in button at the top. On a wide screen
     they get the same bar as every tool. */
  var bare = wide && window.top === window && /^\/(about|guide|contact|privacy|terms|leaders|learn|sports)(\/|$)/.test(path);
  if (bare) root.classList.add('rb-nav');
  if (bare) tags += '<script src="/nav.js?v=48"><\/script>';
  if (document.getElementById('rbui')) return;
  try { if (document.readyState === 'loading') { document.write(tags); return; } } catch (e) {}
  var f = document.createRange().createContextualFragment(tags); document.head.appendChild(f);
})();
/* Who's signed in, asked once per page (2026-12-22): the menu, the Board and Pack data each asked the server the same
   question while opening. They share one answer now, also with a page shown in a frame inside this one. */
(function () {
  var P = null, T = null;
  window.rbMe = function () {
    var t = ''; try { t = localStorage.getItem('ratebrd_token_v1') || ''; } catch (e) {}
    if (!t) return Promise.resolve({ signedIn: false });
    try { if (window.top !== window && window.top.rbMe) return window.top.rbMe(); } catch (e) {}
    if (P && T === t && Date.now() - P.at < 60000) return P.p;
    T = t; P = { at: Date.now(), p: fetch('/api/rax?market=me', { headers: { 'x-rb-token': t } }).then(function (r) { if (!r.ok) P = null; return r.json(); }).catch(function (e) { P = null; throw e; }) };
    return P.p;
  };
})();
/* Faces load just before they scroll into view (2026-12-22): the browser's own lazy loading starts more than a
   thousand pixels early, so Market movers asked for 30 pictures nobody had scrolled to. */
(function () {
  var io = window.IntersectionObserver ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) return; io.unobserve(e.target); e.target.src = e.target.dataset.src; e.target.removeAttribute('data-src'); }); }, { rootMargin: '120px 0px' }) : null;
  window.rbFaces = function (box) { (box || document).querySelectorAll('img[data-src]').forEach(function (i) { if (io) io.observe(i); else { i.src = i.dataset.src; i.removeAttribute('data-src'); } }); };
  // Wide screens get the column layout of the lists; onWide runs again if the window crosses the line.
  var mq = window.matchMedia ? matchMedia('(min-width:1024px)') : { matches: false };
  window.rbWide = function () { return !!mq.matches; };
  window.rbOnWide = function (fn) { if (mq.addEventListener) mq.addEventListener('change', fn); else if (mq.addListener) mq.addListener(fn); };
  // The moving background stops while the page isn't being looked at.
  var away = function () { document.documentElement.classList.toggle('rb-away', document.hidden || !document.hasFocus()); };
  document.addEventListener('visibilitychange', away); addEventListener('blur', away); addEventListener('focus', away);
})();
// A tapped notification asks an open window to go to its page (see sw.js, 2026-11-17). On every page, Home too.
/* Same page, other spot (or the same game again): no reload happens, so the page is told the hash changed. */
function rbGo(u) {
  try { var t = new URL(u, location.href); if (t.origin !== location.origin) return;
    if (/g=\d/.test(t.hash)) { try { localStorage.setItem('rb_alert_seen', String(Date.now())); } catch (x) {} }
    if (t.pathname.replace(/\.html$/, '') === location.pathname.replace(/\.html$/, '') && t.search === location.search) {
      if (t.hash !== location.hash) location.hash = t.hash; else window.dispatchEvent(new HashChangeEvent('hashchange')); }
    else location.href = t.href; } catch (x) {}
}
// Each tap is acted on once (its id), whichever way it arrives first: the message or the note in the cache.
function rbNavOnce(u, id) {
  try { caches.open('rb-nav').then(function (c) { c.delete('/__rbnav'); }); } catch (x) {}
  try { if (id) { if (localStorage.getItem('rb_nav_done') === id) return; localStorage.setItem('rb_nav_done', id); } } catch (x) {}
  rbGo(u);
}
function rbNavCheck() {
  try { if (!window.caches) return; caches.open('rb-nav').then(function (c) { return c.match('/__rbnav').then(function (r) { if (!r) return;
    return r.json().then(function (j) { if (j && j.url && Date.now() - j.at < 120000) rbNavOnce(j.url, j.id); else c.delete('/__rbnav'); }); }); }).catch(function () {}); } catch (x) {}
}
/* Coming back from another app (2026-11-19): the page can wake before the tap is written down, so it looks
   again a few times over the next few seconds. */
function rbNavServer() {
  try { if (!('Notification' in window) || Notification.permission !== 'granted') return; var t = localStorage.getItem('ratebrd_token_v1') || ''; if (!t) return;
    fetch('/api/swaps?op=navtap', { headers: { 'x-rb-token': t }, cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) { if (!j || !j.url) return;
      // A tap we heard about opens the page; "came back soon after a notification" (no tap seen) only offers it in the bar.
      if (j.soft) { try { if (localStorage.getItem('rb_nav_done') === j.nid) return; localStorage.setItem('rb_nav_done', j.nid); } catch (x) {} if (location.pathname + location.hash !== j.url) rbAlertBar({ url: j.url, title: j.title }); }
      else rbNavOnce(j.url, j.nid); }).catch(function () {}); } catch (x) {}
}
function rbNavSoon() { rbNavCheck(); rbNavServer(); [300, 900, 2000, 4000].forEach(function (ms) { setTimeout(rbNavCheck, ms); }); [1200, 3000, 6000].forEach(function (ms) { setTimeout(rbNavServer, ms); }); }
try { if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', function (e) { var u = e.data && e.data.rbGo; if (!u) return; rbNavOnce(u, e.data.id); }); } catch (e) {}
/* Backup for alerts (2026-11-18): if the app comes back on screen within 3 minutes of a Predictions alert that
   hasn't been opened yet, open it. Only for members who get alerts (Predictions sets rb_pred_alerts). */
/* 2026-11-23 (zachery via Dennis: "when a new big EV comes up it immediately kicks you off the screen for the
   previous one"): while you're looking at an alert, a newer one never takes over the screen - a bar at the top
   offers it instead, and you open it when you're done. Predictions also checks every 20 seconds while it's open,
   and that check only ever shows the bar. */
function rbOnAlert() { return /\/predictions/.test(location.pathname) && /[#&]g=\d/.test(location.hash); }
function rbAlertBar(j) {
  try { var old = document.getElementById('rbalert'); if (old) old.remove();
    var d = document.createElement('div'); d.id = 'rbalert';
    d.style.cssText = 'position:fixed;left:10px;right:10px;top:calc(8px + env(safe-area-inset-top));z-index:10001;display:flex;gap:8px;align-items:center;padding:10px 12px;border-radius:12px;background:var(--panel,#161c28);color:var(--ink,#e8ecf3);border:1px solid var(--accent,#E8A33D);font:600 14px system-ui,-apple-system,sans-serif;box-shadow:0 10px 28px rgba(0,0,0,.55)';
    var bs = 'border-radius:9px;padding:8px 12px;font:800 14px system-ui,-apple-system,sans-serif;border:1px solid var(--accent,#E8A33D)';
    d.innerHTML = '<span style="flex:1;min-width:0"><small style="display:block;font-size:11px;font-weight:800;color:var(--accent,#E8A33D);text-transform:uppercase;letter-spacing:.04em">New alert</small><span data-t style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span></span><button type="button" data-a="view" style="' + bs + ';background:var(--accent,#E8A33D);color:#141925">View</button><button type="button" data-a="x" aria-label="Dismiss" style="' + bs + ';background:none;color:var(--ink,#e8ecf3);border-color:var(--line,#2a3346)">&times;</button>';
    d.querySelector('[data-t]').textContent = j.title || 'A new value alert';
    d.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; d.remove(); if (b.dataset.a === 'view') rbGo(j.url); });
    document.body.appendChild(d); } catch (x) {}
}
function rbAlertCheck(barOnly) {
  try { if (localStorage.getItem('rb_pred_alerts') !== '1') return; var t = localStorage.getItem('ratebrd_token_v1') || '';
    fetch('/api/swaps?op=lastalert', { headers: t ? { 'x-rb-token': t } : {}, cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.url || !j.at || Date.now() - j.at > 180000) return;
      var seen = Number(localStorage.getItem('rb_alert_seen')) || 0; if (j.at <= seen) return;
      localStorage.setItem('rb_alert_seen', String(j.at));
      var cur = (location.hash.match(/[#&]g=(\d+)/) || [])[1], nu = (String(j.url).match(/[#&]g=(\d+)/) || [])[1];
      if (cur && nu && cur === nu && /\/predictions/.test(location.pathname)) return;   // already looking at that game
      /* Never takes over the screen on its own any more (2026-12-18, a member: "when I'm in the middle of my boosts
         it'll go to the prediction screen"): opening the app soon after an alert shows the bar; Open takes you there. */
      rbAlertBar(j); }).catch(function () {}); } catch (x) {}
}
setInterval(function () { if (document.visibilityState === 'visible' && /\/predictions/.test(location.pathname)) rbAlertCheck(true); }, 20000);
rbNavSoon(); rbAlertCheck();
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { rbNavSoon(); rbAlertCheck(); } });
window.addEventListener('focus', rbNavSoon);
/* Keep the notification helper current, so tap handling updates reach phones without a reinstall. */
try { if (navigator.serviceWorker) navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.update(); }).catch(function () {}); } catch (x) {}
window.addEventListener('pageshow', rbNavSoon);

/* Real links from the home-screen app (2026-11-19: a boost opened a blank in-app browser). In the app, a link
   opened in a new window lands in iOS's in-app viewer, which can't hand off to Real's app. A plain tap on the
   link (same window) is what lets iOS open it in Real's app instead. */
(function () {
  try {
    var app = (window.navigator && window.navigator.standalone) || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    if (!app) return;
    var real = function (h) { return /^https:\/\/(www\.)?(realapp\.com|realsports\.io)\//i.test(h || ''); };
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest && e.target.closest('a[href]'); if (!a || !real(a.href)) return;
      if (a.target) a.removeAttribute('target');
    }, true);
    var wo = window.open;
    window.open = function (u) { if (real(String(u || ''))) { location.href = u; return null; } return wo.apply(window, arguments); };
  } catch (x) {}
})();
/* Where you were (Dennis, 2026-11-23: a notification's page gets "back to *where they were*"): the last page you
   had open, saved as you leave it or open it. An alert page itself (#g=) is never saved. */
(function () {
  function mark() { try { if (/[#&]g=/.test(location.hash)) return; var p = location.pathname.replace(/\.html$/, '') || '/';
    localStorage.setItem('rb_prev_page', JSON.stringify({ p: p + location.search + location.hash, t: document.title || '', at: Date.now() })); } catch (e) {} }
  window.rbPrevPage = function () { try { var x = JSON.parse(localStorage.getItem('rb_prev_page') || 'null'); if (!x || !x.p) return null;
    var path = String(x.p).split('?')[0], base = path.split('#')[0], L = window.RB_NAV_PAGES || [], hit = null;
    for (var i = 0; i < L.length; i++) if (L[i][0] === path) hit = L[i][1]; if (!hit) for (var j = 0; j < L.length; j++) if (L[j][0] === base) hit = L[j][1];
    return { href: x.p, name: hit || String(x.t || '').split(/ [-–·|] /)[0] || 'previous page', same: base === location.pathname.replace(/\.html$/, '') }; } catch (e) { return null; } };
  if (document.readyState === 'complete') mark(); else addEventListener('load', mark);
  addEventListener('pagehide', mark); document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') mark(); });
  addEventListener('hashchange', function () { if (!/[#&]g=/.test(location.hash)) mark(); });
})();

/* Grey/blank screens in the home-screen app (Dennis, 2026-11-23). The app has no back button, so a page with no
   menu was a dead end you could only leave by force-closing. Any page without the menu gets a small Home button
   in the app. A page brought back from iOS's back cache is also made visible again and, if it's been away over
   10 minutes, reloaded so it isn't stale or half-drawn. */
(function () {
  var app = false; try { app = window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; } catch (e) {}
  var left = 0;
  addEventListener('pagehide', function () { left = Date.now(); });
  addEventListener('pageshow', function (e) {
    try { document.documentElement.style.visibility = ''; } catch (x) {}
    if (e.persisted && left && Date.now() - left > 600000) location.reload();
  });
  if (!app || window.top !== window) return;
  function home() {
    if ((location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/') === '/') return;
    if (document.querySelector('.rbnav-top') || document.getElementById('rbhome')) return;
    var a = document.createElement('a'); a.id = 'rbhome'; a.href = '/'; a.textContent = '⌂ Home';
    a.style.cssText = 'position:fixed;left:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:9999;padding:9px 14px;border-radius:999px;background:var(--panel2,#1d2433);color:var(--ink,#e8ecf3);border:1px solid var(--line,#2a3346);font:700 14px system-ui,-apple-system,sans-serif;text-decoration:none;box-shadow:0 6px 18px rgba(0,0,0,.4)';
    document.body.appendChild(a);
  }
  function later() { setTimeout(home, 1500); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', later); else later();
})();

/* Stuck page changes in the home-screen app (Dennis, 2026-11-23: tapped Board from the menu on Admin and the
   screen froze). iOS keeps showing the old page until the new one arrives, and the app has no reload button,
   so a slow or dropped load looked like a freeze. If a tapped page hasn't opened after 7 seconds, a bar offers
   Try again or Stay here. */
(function () {
  var app = false; try { app = window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; } catch (e) {}
  if (!app || window.top !== window) return;
  var timer = null, bar = null;
  function clear() { clearTimeout(timer); timer = null; if (bar) { bar.remove(); bar = null; } }
  function show(href, name) {
    if (bar) bar.remove();
    bar = document.createElement('div');
    bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:10000;display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:12px 14px;border-radius:12px;background:var(--panel,#161c28);color:var(--ink,#e8ecf3);border:1px solid var(--accent,#E8A33D);font:600 14px system-ui,-apple-system,sans-serif;box-shadow:0 10px 28px rgba(0,0,0,.5)';
    var bs = 'border:1px solid var(--line,#2a3346);background:var(--panel2,#1d2433);color:var(--ink,#e8ecf3);border-radius:9px;padding:8px 12px;font:700 14px system-ui,-apple-system,sans-serif';
    bar.innerHTML = '<span style="flex:1 1 160px"></span><button type="button" data-a="retry" style="' + bs + ';border-color:var(--accent,#E8A33D)">Try again</button><button type="button" data-a="stay" style="' + bs + '">Stay here</button>';
    bar.firstChild.textContent = (name ? name : 'That page') + ' is taking a while to open.';
    bar.addEventListener('click', function (e) {
      var a = e.target.closest('button'); if (!a) return;
      if (a.dataset.a === 'retry') { clear(); try { window.stop(); } catch (x) {} go(href, name); }
      else { clear(); try { window.stop(); } catch (x) {} }
    });
    document.body.appendChild(bar);
  }
  function go(href, name) { clearTimeout(timer); timer = setTimeout(function () { show(href, name); }, 7000); location.href = href; }
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var a = e.target.closest && e.target.closest('a[href]'); if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    var u; try { u = new URL(a.getAttribute('href'), location.href); } catch (x) { return; }
    if (u.origin !== location.origin) return;
    if (u.pathname === location.pathname && u.search === location.search) return;   // same page (hash links)
    var name = (a.textContent || '').trim().slice(0, 40);
    clearTimeout(timer); timer = setTimeout(function () { show(u.href, name); }, 7000);
  });
  addEventListener('pagehide', clear);
  addEventListener('pageshow', clear);
})();
/* Giveaway survey popup (Dennis, 2026-12-20): signed-in members, while the survey is live, until they finish it or tap
   No thanks. Lives here, not in nav.js, because Home doesn't load nav.js (2026-12-20, @stan: "There's no survey").
   The "done on this device" flag is kept per account, so another account on the same phone still gets asked. */
(function () {
  try {
    if (window.__rbSurveyLoader || window.top !== window.self) return; window.__rbSurveyLoader = 1;
    var p = location.pathname.replace(/\.html$/, '');
    if (/^\/(survey|terms|privacy|ai-export|look)$/.test(p)) return;
    var t = localStorage.getItem('ratebrd_token_v1'); if (!t) return;
    var h = 5381; for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; var tk = 't' + h;
    var off = localStorage.getItem('rb_survey_off_v1'); if (off && off !== '1' && off.split(',').indexOf(tk) >= 0) return;
    window.RB_SURVEY_TK = tk;
    var c = null; try { c = JSON.parse(sessionStorage.getItem('rb_survey_chk_v2') || 'null'); } catch (e) {}
    if (c && c.tk === tk && Date.now() - c.at < 5 * 60e3 && !c.show) return;
    var go = function (pushOn) { var s = document.createElement('script'); s.src = '/survey.js?v=4'; s.onload = function () { if (window.RBSurvey) window.RBSurvey.open({ pushOn: !!pushOn }); }; document.head.appendChild(s); };
    setTimeout(function () {
      fetch('/api/swaps?op=survey', { headers: { 'x-rb-token': t } }).then(function (r) { return r.json(); }).then(function (j) {
        try { sessionStorage.setItem('rb_survey_chk_v2', JSON.stringify({ at: Date.now(), tk: tk, show: !!(j && j.show) })); } catch (e) {}
        if (j && j.show) go(j.pushOn);
      }).catch(function () {});
    }, 1200);
  } catch (e) {}
})();
/* "What's new" note on Home (Dennis, 2026-12-21: survey request "stop changing the layout so often"): once Dennis shares the
   New features page, members see a one-time note at the top of Home linking to it. Checked once per tab session. */
(function () {
  try {
    if (window.top !== window.self || !/^\/(index(\.html)?)?$/.test(location.pathname)) return;
    var seen = localStorage.getItem('rb_new_seen_v1') || '', ck = sessionStorage.getItem('rb_new_chk_v1');
    if (ck === 'none') return;
    var t = localStorage.getItem('ratebrd_token_v1') || '';
    setTimeout(function () {
      fetch('/api/swaps?op=whatsnew', { headers: t ? { 'x-rb-token': t } : {} }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.share || !j.sharedAt || String(j.sharedAt) === seen) { try { sessionStorage.setItem('rb_new_chk_v1', 'none'); } catch (e) {} return; }
        if (document.getElementById('rbnew')) return;
        var d = document.createElement('div'); d.id = 'rbnew';
        d.setAttribute('style', 'position:fixed;left:50%;transform:translateX(-50%);top:calc(10px + env(safe-area-inset-top));z-index:2147481000;display:flex;gap:8px;align-items:center;max-width:calc(100% - 20px);padding:8px 8px 8px 14px;border-radius:999px;background:rgba(15,19,28,.94);border:1px solid rgba(255,255,255,.16);box-shadow:0 10px 30px rgba(0,0,0,.45);color:#eceae4;font:700 14px/1.2 system-ui,-apple-system,sans-serif');
        var b = 'font:inherit;font-weight:800;border-radius:999px;padding:8px 12px;cursor:pointer;white-space:nowrap;text-decoration:none;';
        d.innerHTML = '<span>New features from your survey ideas</span><a href="/new" data-k="go" style="' + b + 'background:var(--accent,#2ec4b6);color:#141925">See what\u2019s new</a><button type="button" data-k="x" aria-label="Close" style="' + b + 'border:1px solid rgba(255,255,255,.25);background:none;color:#eceae4">\u2715</button>';
        var done = function () { try { localStorage.setItem('rb_new_seen_v1', String(j.sharedAt)); } catch (e) {} };
        d.addEventListener('click', function (e) { var k = e.target.closest('[data-k]'); if (!k) return; done(); if (k.dataset.k === 'x') d.remove(); });
        document.body.appendChild(d);
      }).catch(function () {});
    }, 1500);
  } catch (e) {}
})();
