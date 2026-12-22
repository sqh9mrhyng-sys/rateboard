/* Glass look (preview, 2026-12-09): sliding gold pill on every segmented control, Real headshots on player rows,
   and a "turn off" chip. Only loaded where the glass look is on. */
(function () {
  var wide = window.matchMedia ? matchMedia('(min-width:1024px)') : { matches: false };   // desk.css draws the picked button itself: nothing to place
  function placeKnob(seg, anim) {
    if (wide.matches && document.getElementById('rbdesk')) return;
    var on = seg.querySelector('button[aria-pressed="true"]'), k = seg.querySelector('.gknob');
    if (!k) { k = document.createElement('span'); k.className = 'gknob'; seg.insertBefore(k, seg.firstChild); }
    if (!on || !on.offsetWidth) { k.style.opacity = '0'; return; }
    // A control that wraps onto more than one row (the sport chips) gets no sliding pill: the picked one is just gold.
    var bs = seg.querySelectorAll('button'), wraps = bs.length > 1 && Math.abs(bs[0].offsetTop - bs[bs.length - 1].offsetTop) > 4;
    seg.classList.toggle('gwrap', wraps); if (wraps) { k.style.opacity = '0'; return; }
    // Several picked at once (Tag finder's sports and rarities): one pill can't cover them all, so each picked one is gold itself (2026-12-21).
    var multi = seg.querySelectorAll('button[aria-pressed="true"]').length > 1;
    seg.classList.toggle('gmulti', multi); if (multi) { k.style.opacity = '0'; return; }
    var r = on.getBoundingClientRect(), s = seg.getBoundingClientRect(), cs = getComputedStyle(seg), bl = parseFloat(cs.borderLeftWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0;
    var tx = 'translate(' + (r.left - s.left - bl) + 'px,' + (r.top - s.top - bt) + 'px)';
    k.style.opacity = '1'; k.style.width = r.width + 'px'; k.style.height = r.height + 'px'; k.style.transform = tx; k.style.setProperty('--tx', tx);
    if (anim) { k.classList.remove('squish'); void k.offsetWidth; k.classList.add('squish'); }
  }
  function allSegs(anim) { document.querySelectorAll('.seg').forEach(function (s) { placeKnob(s, anim); }); }
  new MutationObserver(function (ms) {
    var segs = new Set();
    ms.forEach(function (m) { var s = m.target.closest && m.target.closest('.seg'); if (s) segs.add(s); if (m.type === 'childList') m.addedNodes.forEach(function (n) { if (n.querySelectorAll) n.querySelectorAll('.seg').forEach(function (x) { segs.add(x); }); }); });
    segs.forEach(function (s) { placeKnob(s, true); });
    if (ms.some(function (m) { return m.type === 'childList'; })) soon();
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'hidden'] });
  addEventListener('resize', function () { allSegs(false); });
  // A control drawn while hidden has no size yet: watch each one's size and place the pill when it appears.
  var RO = window.ResizeObserver ? new ResizeObserver(function (es) { es.forEach(function (e) { var sg = e.target.classList && e.target.classList.contains('seg') ? e.target : e.target.closest && e.target.closest('.seg'); if (sg) placeKnob(sg, false); }); }) : null;
  var seen = new WeakSet(); function watch() { document.querySelectorAll('.seg').forEach(function (s) { if (!seen.has(s)) { seen.add(s); if (RO) RO.observe(s); placeKnob(s, false); }
    // Each button too (2026-12-14: OTD's By player pill was sized before its button had its final width).
    if (RO) s.querySelectorAll('button').forEach(function (b) { if (!seen.has(b)) { seen.add(b); RO.observe(b); } }); }); }
  // Looks again only after the page has changed (2026-12-22), not twice a second for as long as it's open.
  var due = 0; function soon() { if (due) return; due = setTimeout(function () { due = 0; watch(); heads(); }, 120); }
  watch();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { allSegs(false); });
  addEventListener('transitionend', function (e) { var sg = e.target && e.target.closest && e.target.closest('.seg'); if (sg && !(e.target.classList && e.target.classList.contains('gknob'))) placeKnob(sg, false); }, true);
  addEventListener('hashchange', function () { setTimeout(function () { allSegs(false); }, 60); });
  addEventListener('load', function () { allSegs(false); heads(); });

  // Headshots from Real (media.realapp.com) for rows that carry a player id.
  var AV = {}, asked = {}, busy = false;
  function img(av) { var i = document.createElement('img'); i.className = 'hs'; i.loading = 'lazy'; i.alt = ''; i.src = 'https://media.realapp.com/assets/players/default/small/' + av + '.webp'; i.onerror = function () { i.remove(); }; return i; }
  function paint() {
    document.querySelectorAll('[data-pid][data-sp]').forEach(function (r) {
      var av = AV[r.dataset.sp + ':' + r.dataset.pid]; if (!av || r.querySelector('.hs')) return;
      var c = r.querySelector('td.pc') || r.querySelector('.snm'); if (!c) return;
      if (c.tagName === 'TD') { var w = document.createElement('div'); w.className = 'hsw'; while (c.firstChild && !(c.firstChild.classList && c.firstChild.classList.contains('sub'))) w.appendChild(c.firstChild); w.insertBefore(img(av), w.firstChild); c.insertBefore(w, c.firstChild); }
      else c.insertBefore(img(av), c.firstChild);
    });
  }
  function heads() {
    if (busy) return; var need = {};
    document.querySelectorAll('[data-pid][data-sp]').forEach(function (r) { var k = r.dataset.sp + ':' + r.dataset.pid; if (r.dataset.pid && !(k in AV) && !asked[k]) (need[r.dataset.sp] = need[r.dataset.sp] || []).push(r.dataset.pid); });
    paint();
    var sps = Object.keys(need); if (!sps.length) return;
    busy = true; var t = ''; try { t = localStorage.getItem('ratebrd_token_v1') || ''; } catch (e) {}
    Promise.all(sps.map(function (sp) { var ids = Array.from(new Set(need[sp])).slice(0, 300); ids.forEach(function (i) { asked[sp + ':' + i] = 1; });
      return fetch('/api/swaps?op=avatars&sport=' + sp + '&ids=' + ids.join(','), { headers: t ? { 'x-rb-token': t } : {} }).then(function (r) { return r.json(); }).then(function (j) {
        Object.keys((j && j.av) || {}).forEach(function (id) { AV[sp + ':' + id] = j.av[id]; });
        if (j && j.more) ids.forEach(function (i) { if (!AV[sp + ':' + i]) delete asked[sp + ':' + i]; });   // more next time
      }).catch(function () {}); })).then(function () { busy = false; paint(); var left = document.querySelectorAll('[data-pid][data-sp]').length; if (left) setTimeout(heads, 2500); });
  }

  // On for everyone now (2026-12-10): no preview chip.
  var go = function () { allSegs(false); heads(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
