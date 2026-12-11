/* Preview pages (2026-12-10): Dennis's account only for now. Anyone else sees a short note with a way back
   (no automatic redirect: a failed check used to bounce straight to Home with no explanation). */
(function () {
  var t = ''; try { t = localStorage.getItem('ratebrd_token_v1') || ''; } catch (e) {}
  document.documentElement.style.visibility = 'hidden';
  var block = function (why) {
    var show = function () {
      document.body.innerHTML = '<div style="max-width:440px;margin:18vh auto;padding:24px;font:16px/1.55 system-ui,sans-serif;color:#F4F7FB;background:#131C31;border:1px solid rgba(255,255,255,.12);border-radius:18px;text-align:center">'
        + '<b style="font-size:19px">This page is a preview</b><p style="color:#9AA6BC">' + why + '</p>'
        + '<p><a href="/?login=1&next=' + encodeURIComponent(location.pathname) + '" style="display:inline-block;background:#C6F432;color:#0A1020;font-weight:800;padding:10px 16px;border-radius:12px;text-decoration:none">Sign in</a> '
        + '<a href="/?classic=1" style="color:#C6F432;margin-left:10px">Current Home</a></p></div>';
      document.body.style.background = '#0A1020'; document.documentElement.style.visibility = '';
    };
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
  };
  if (!t) return block('It\'s only open to the site owner\'s account for now, and this browser isn\'t signed in.');
  var tries = 0;
  (function check() {
    fetch('/api/rax?market=me', { headers: { 'x-rb-token': t }, cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.signedIn && (j.owner || String(j.name || '').toLowerCase() === 'dennis')) { document.documentElement.style.visibility = ''; window.RB_TOKEN = t; return; }
      if (j && !j.signedIn && tries++ < 2) return setTimeout(check, 1200);
      block(j && j.signedIn ? 'It\'s only open to the site owner\'s account for now. This browser is signed in as @' + String(j.name || '?').replace(/[<>&"]/g, '') + '.' : 'Your sign-in on this browser has expired - sign in again.');
    }).catch(function () { if (tries++ < 2) return setTimeout(check, 1500); block('Couldn\'t check your sign-in just now - try again in a moment.'); });
  })();
})();
