/* "Share your UI" box (Dennis, 2026-12-20), used on Home's UI panel and the Background page. Makes (or updates) the
   member's one share link for their current look, with Copy link / Share and how many viewed and copied it. */
(function () {
  if (window.rbShareLookBox) return;
  var tok = function () { try { return localStorage.getItem('ratebrd_token_v1') || ''; } catch (e) { return ''; } };
  var call = function (body) { return fetch('/api/swaps?op=lookshare', body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-rb-token': tok() }, body: JSON.stringify(body) } : { headers: { 'x-rb-token': tok() } })
    .then(function (r) { return r.json(); }).catch(function () { return { error: 'Could not reach the site.' }; }); };
  var B = 'font:inherit;font-size:14px;font-weight:800;border-radius:999px;padding:9px 14px;cursor:pointer;';
  window.rbShareLookBox = function (el) {
    if (!el) return;
    if (!tok()) { el.innerHTML = '<p class="note" style="margin:0">Sign in to share your UI.</p>'; return; }
    var url = function (id) { return location.origin + '/look?id=' + id; };
    function draw(j, msg) {
      var has = j && j.id;
      el.innerHTML = '<p class="note" style="margin:0 0 8px">Share your theme, colours and clouds. Anyone with the link can look at it, test it, or copy it.</p>'
        + (has ? '<div style="display:flex;gap:6px;align-items:center;margin:0 0 8px"><input readonly value="' + url(j.id) + '" style="flex:1;min-width:0;font:inherit;font-size:13.5px;padding:8px 12px;border-radius:999px;border:1px solid var(--line,#2c3549);background:var(--panel2,#232b3d);color:inherit"></div>' : '')
        + '<div style="display:flex;gap:6px;flex-wrap:wrap">'
        + (has ? '<button type="button" data-s="copy" style="' + B + 'border:0;background:var(--accent,#E8A33D);color:#141925">Copy link</button>' + (navigator.share ? '<button type="button" data-s="share" style="' + B + 'border:1px solid var(--line,#2c3549);background:var(--panel2,#232b3d);color:inherit">Share…</button>' : '')
          + '<button type="button" data-s="make" style="' + B + 'border:1px solid var(--line,#2c3549);background:none;color:inherit">Update to my current UI</button>'
          : '<button type="button" data-s="make" style="' + B + 'border:0;background:var(--accent,#E8A33D);color:#141925">Share my UI</button>')
        + '</div>' + (has ? '<p class="note" style="margin:8px 0 0">' + (j.views || 0) + ' viewed · ' + (j.copies || 0) + ' copied it</p>' : '')
        + (msg ? '<p class="note" style="margin:6px 0 0">' + msg + '</p>' : '');
      el.onclick = function (e) { var b = e.target.closest('button[data-s]'); if (!b) return; var k = b.dataset.s;
        if (k === 'make') { b.disabled = true; b.textContent = 'Saving…'; call({ look: window.rbLookOf ? window.rbLookOf() : {} }).then(function (r) { if (r.error) draw(j, r.error); else draw(r, has ? 'Updated - the link now shows your current UI.' : 'Your link is ready.'); }); }
        if (k === 'copy') { var t = url(j.id); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { b.textContent = 'Copied ✓'; }, function () { var i = el.querySelector('input'); if (i) { i.select(); try { document.execCommand('copy'); b.textContent = 'Copied ✓'; } catch (x) {} } }); setTimeout(function () { b.textContent = 'Copy link'; }, 1800); }
        if (k === 'share') { try { navigator.share({ title: 'My Rax Academy UI', text: 'Check out my Rax Academy UI', url: url(j.id) }).catch(function () {}); } catch (x) {} } };
    }
    el.innerHTML = '<p class="note" style="margin:0">Loading…</p>';
    call().then(function (j) { draw(j && !j.error ? j : null); });
  };
})();
