/* Preview pages (2026-12-10): Dennis's account only for now. Anyone else goes to the current Home. */
(function () {
  var t = ''; try { t = localStorage.getItem('ratebrd_token_v1') || ''; } catch (e) {}
  document.documentElement.style.visibility = 'hidden';
  var out = function () { location.replace('/'); };
  if (!t) return out();
  fetch('/api/rax?market=me', { headers: { 'x-rb-token': t } }).then(function (r) { return r.json(); }).then(function (j) {
    if (!j || !j.signedIn || !j.owner) return out();
    document.documentElement.style.visibility = '';
    window.RB_TOKEN = t;
  }).catch(out);
})();
