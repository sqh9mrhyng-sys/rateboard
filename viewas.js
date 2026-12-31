/* Visitor numbers (2026-12-30; lib/visits.js, shown to Dennis on /numbers): this page opened, how long it's being used, whether
   the middle and the end were reached, and the device's time zone (for the country). Time counts only while the page is on
   screen and someone touched it in the last 2 minutes. Sent when it opens, once a minute and when it's left. */
(function(){
  try{
    if(window.__rbHere || window.top !== window.self || navigator.webdriver) return; window.__rbHere = 1;
    var tk = ''; try{ tk = localStorage.getItem('ratebrd_token_v1') || ''; }catch(e){}
    if(tk.indexOf('feedface0b5e') === 0) return;
    var tz = ''; try{ tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; }catch(e){}
    var open = 1, secs = 0, mid = 0, low = 0, midSent = 0, lowSent = 0, last = Date.now(), t0 = last, n = 0;
    function send(leaving){
      var b = { p: location.pathname, o: open, s: secs, m: mid && !midSent ? 1 : 0, l: low && !lowSent ? 1 : 0, z: tz };
      if(!b.o && !b.s && !b.m && !b.l) return;
      open = 0; secs = 0; if(b.m) midSent = 1; if(b.l) lowSent = 1; n = 0;
      // Leaving: sendBeacon, because browsers drop an ordinary request from a page that's closing. It can't carry a header, so the sign-in goes in the body.
      if(leaving && navigator.sendBeacon){ b.k = tk; try{ if(navigator.sendBeacon('/api/here', JSON.stringify(b))) return; }catch(e){} }
      try{ fetch('/api/here', { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-rb-token': tk }, body: JSON.stringify(b) }).catch(function(){}); }catch(e){}
    }
    // Not in the first 3 seconds: a page still filling in looks short, and would count as read to the end.
    function depth(){ if(Date.now() - t0 < 3000) return; var h = document.documentElement.scrollHeight, y = window.scrollY + window.innerHeight; if(y >= h * .5) mid = 1; if(y >= h * .92) low = 1; }
    function used(){ last = Date.now(); }
    ['pointerdown', 'keydown', 'touchstart', 'mousemove', 'wheel'].forEach(function(k){ addEventListener(k, used, { passive: true, capture: true }); });
    addEventListener('scroll', function(){ used(); depth(); }, { passive: true });
    var on = function(){ return document.visibilityState === 'visible'; };
    function start(){ t0 = last = Date.now(); send();
      setInterval(function(){ if(!on()) return; if(Date.now() - last < 120000) secs++; n++; if(n === 4) depth(); if(n >= 60 && secs) send(); }, 1000); }
    if(on() && !document.prerendering) start(); else document.addEventListener('visibilitychange', function f(){ if(on()){ document.removeEventListener('visibilitychange', f); start(); } });
    document.addEventListener('visibilitychange', function(){ if(!on() && !open) send(1); else used(); });
    addEventListener('pagehide', function(){ if(!open) send(1); });
    addEventListener('pageshow', function(e){ if(e.persisted){ open = 1; mid = low = midSent = lowSent = 0; t0 = last = Date.now(); send(); } });
  }catch(e){}
})();
/* View-as bar (Dennis, 2026-11-10). While an admin is looking at a member's
   account, every page shows a bar at the top: whose account it is, that it's
   look-only, and a button back to their own. The admin's own sign-in waits in
   rb_viewas_back; the look-only token never joins the saved accounts list. */
(function(){
  var TOKEN = 'ratebrd_token_v1', DEVICE = 'ratebrd_device_v1', SESSION = 'ratebrd_session', ACCTS = 'ratebrd_accounts_v1', BACK = 'rb_viewas_back', PFX = 'feedface0b5e';
  function get(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function set(k, v){ try{ v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); }catch(e){} }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // Keep look-only tokens out of the saved accounts, whichever page saved them.
  try{ var a = JSON.parse(get(ACCTS) || '[]'); if(Array.isArray(a)){ var b = a.filter(function(x){ return !(x && String(x.token || '').indexOf(PFX) === 0); }); if(b.length !== a.length) set(ACCTS, JSON.stringify(b)); } }catch(e){}
  var t = get(TOKEN) || '';
  if(t.indexOf(PFX) !== 0) return;
  var d = null; try{ d = JSON.parse(get(DEVICE) || 'null'); }catch(e){}
  var back = null; try{ back = JSON.parse(get(BACK) || 'null'); }catch(e){}
  function goBack(){
    try{ fetch('/api/kv', { method: 'POST', headers: { 'content-type': 'application/json', 'x-rb-token': t }, body: JSON.stringify({ op: 'signout' }) }); }catch(e){}
    if(back && back.token){ set(TOKEN, back.token); set(DEVICE, JSON.stringify({ key: back.key, name: back.name || back.key, ts: Date.now() })); set(SESSION, back.key); }
    else { set(TOKEN, null); set(DEVICE, null); set(SESSION, null); }
    set(BACK, null);
    location.href = '/admin';
  }
  function bar(){
    if(document.getElementById('viewasbar')) return;
    var el = document.createElement('div'); el.id = 'viewasbar';
    el.setAttribute('style', 'position:sticky;top:0;z-index:9999;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;padding:8px 12px;background:#7a1f2b;color:#fff;font:600 14px/1.3 system-ui,-apple-system,sans-serif;box-shadow:0 2px 10px rgba(0,0,0,.4)');
    el.innerHTML = '<span>Viewing <b>@' + esc((d && (d.name || d.key)) || 'member') + '</b> - look only (re-reading passes still saves)</span><button type="button" style="font:inherit;font-weight:800;padding:5px 12px;border-radius:999px;border:0;background:#fff;color:#7a1f2b;cursor:pointer">Back to ' + esc((back && back.name) || 'my account') + '</button>';
    el.querySelector('button').addEventListener('click', goBack);
    document.body.insertBefore(el, document.body.firstChild);
  }
  if(document.body) bar(); else document.addEventListener('DOMContentLoaded', bar);
})();
