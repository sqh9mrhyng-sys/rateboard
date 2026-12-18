/* Rax Academy keyboard (Dennis, 2026-12-18: "make a built in keyboard so it's not the ugly ass iOS one, where it
   matches people's themes ... no emojis but keep the 3 pages with letters, numbers and symbols, and the 3 boxes that
   give autofill suggestions, keep autocorrect").
   Put data-rbkb on a textarea or input. On touch screens the phone's own keyboard is kept away (inputmode=none) and
   this one opens instead, in the account's theme colours (the page's --bg / --panel / --panel2 / --ink / --accent).
   Words come from /kb-words.txt (26k words, most common first - SUBTLEX spoken-English frequencies, ISC licence,
   plus contractions and Real/site words) and any extra words the page passes to RBKB.addWords().
   On a computer (a mouse or trackpad) nothing changes. */
(function () {
  if (window.RBKB) return;
  var coarse = window.matchMedia && matchMedia('(pointer:coarse)').matches;
  var API = { addWords: function () {}, onSend: null, ready: false };
  window.RBKB = API;
  if (!coarse) return;

  // ---- words ----
  var WORDS = [], RANK = new Map(), EXTRA = new Set(), LEARN = new Set();
  try { (JSON.parse(localStorage.getItem('rbkb_learned_v1') || '[]') || []).forEach(function (w) { LEARN.add(w); }); } catch (e) {}
  var loadWords = function () {
    if (WORDS.length || loadWords.p) return loadWords.p;
    loadWords.p = fetch('/kb-words.txt?v=1').then(function (r) { return r.text(); }).then(function (t) {
      WORDS = t.split('\n').filter(Boolean); WORDS.forEach(function (w, i) { if (!RANK.has(w)) RANK.set(w, i); });
    }).catch(function () {});
    return loadWords.p;
  };
  API.addWords = function (list) { (list || []).forEach(function (w) { w = String(w || '').toLowerCase().trim(); if (/^[a-z][a-z'.-]{1,30}$/.test(w)) EXTRA.add(w); }); };
  var known = function (w) { w = w.toLowerCase(); return RANK.has(w) || EXTRA.has(w) || LEARN.has(w); };
  var rank = function (w) { var r = RANK.get(w); return r == null ? (EXTRA.has(w) || LEARN.has(w) ? 9000 : 1e9) : r; };
  var learn = function (w) { w = w.toLowerCase(); if (known(w) || w.length < 2) return; LEARN.add(w); try { localStorage.setItem('rbkb_learned_v1', JSON.stringify([...LEARN].slice(-500))); } catch (e) {} };
  // Keys next to each other on the keyboard, so a fat-finger swap counts as the likelier fix.
  var ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'], POS = {};
  ROWS.forEach(function (r, y) { r.split('').forEach(function (c, x) { POS[c] = [x + y * 0.5, y]; }); });
  var near = function (a, b) { var p = POS[a], q = POS[b]; return p && q && Math.abs(p[0] - q[0]) <= 1.01 && Math.abs(p[1] - q[1]) <= 1; };
  var AL = 'abcdefghijklmnopqrstuvwxyz';
  function edits1(w) {
    var out = [];
    for (var i = 0; i <= w.length; i++) {
      var a = w.slice(0, i), b = w.slice(i);
      if (b) out.push([a + b.slice(1), 1]);                                           // delete
      if (b.length > 1) out.push([a + b[1] + b[0] + b.slice(2), 0.6]);                // swap two
      for (var k = 0; k < 26; k++) { var c = AL[k];
        if (b) { if (c !== b[0]) out.push([a + c + b.slice(1), near(c, b[0]) ? 0.5 : 1.2]); } // replace (next key is likelier)
        out.push([a + c + b, 1]); }                                                    // insert
    }
    return out;
  }
  // The best fix for a word that isn't one, or null.
  var FIX = { i: 'I', im: "I'm", ive: "I've", ill: null, id: null, dont: "don't", cant: "can't", wont: "won't", isnt: "isn't", didnt: "didn't", doesnt: "doesn't", thats: "that's", whats: "what's", hows: "how's", theres: "there's", youre: "you're", theyre: "they're", couldnt: "couldn't", wouldnt: "wouldn't", shouldnt: "shouldn't", wasnt: "wasn't", arent: "aren't", havent: "haven't", lets: null };
  function correct(w) {
    var lw = w.toLowerCase();
    if (FIX[lw] !== undefined) return FIX[lw];
    if (!WORDS.length || known(lw) || lw.length < 2 || /[^a-z']/.test(lw)) return null;
    var best = null, score = 1e12;
    edits1(lw).forEach(function (e) { if (known(e[0]) && !RUDE.has(e[0])) { var s = rank(e[0]) * e[1]; if (s < score) { score = s; best = e[0]; } } });
    if (!best && lw.length >= 5) {   // two typos in a longer word
      var e1 = edits1(lw);
      for (var i = 0; i < e1.length && i < 600; i++) edits1(e1[i][0]).forEach(function (e) { if (known(e[0]) && !RUDE.has(e[0])) { var s = rank(e[0]) * (e1[i][1] + e[1]) * 3; if (s < score) { score = s; best = e[0]; } } });
    }
    return best;
  }
  // Never offered as a suggestion or a fix (they can still be typed).
  var RUDE = new Set('prick dick dicks cock cocks cunt cunts fuck fucker fucking fucked shit shitty bitch bitches bastard slut sluts whore whores pussy penis vagina tits titty boob boobs nigger nigga fag fags faggot retard retarded twat wank wanker dildo cum horny porn rape raped'.split(' '));
  function completions(p, n, skip) {
    var lp = p.toLowerCase(), out = [];
    if (!lp) return out;
    for (var i = 0; i < WORDS.length && out.length < n; i++) { var w = WORDS[i]; if (w.length > lp.length && w.indexOf(lp) === 0 && w !== skip && !RUDE.has(w)) out.push(w); }
    if (out.length < n) EXTRA.forEach(function (w) { if (out.length < n && w.indexOf(lp) === 0 && w !== lp && out.indexOf(w) < 0) out.push(w); });
    return out;
  }
  var matchCase = function (src, w) { if (!w) return w; if (src.length > 1 && src === src.toUpperCase() && /[a-z]/i.test(src)) return w.toUpperCase(); if (src[0] && src[0] === src[0].toUpperCase() && /[a-z]/i.test(src[0])) return w[0].toUpperCase() + w.slice(1); return w; };

  // ---- look ----
  var css = '' +
    '#rbkb{position:fixed;left:0;right:0;bottom:0;z-index:9500;padding:6px 4px calc(6px + env(safe-area-inset-bottom));background:color-mix(in srgb,var(--bg,#141925) 86%,transparent);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);border-top:1px solid var(--line,#2c3549);touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;transform:translateY(105%);transition:transform .32s cubic-bezier(.32,.72,0,1);will-change:transform}' +
    '#rbkb.on{transform:none}' +
    '#rbkb .sg{display:grid;grid-template-columns:1fr 1fr 1fr;height:40px;margin:0 2px 6px;align-items:center}' +
    '#rbkb .sg button{all:unset;text-align:center;color:var(--ink,#e9e7e1);font:600 16px system-ui,-apple-system,sans-serif;height:36px;line-height:36px;border-radius:8px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;padding:0 4px}' +
    '#rbkb .sg button+button{border-left:1px solid color-mix(in srgb,var(--line,#2c3549) 80%,transparent)}' +
    '#rbkb .sg button.best{font-weight:800}#rbkb .sg button:active{background:var(--panel2,#232b3d)}' +
    '#rbkb .r{display:flex;gap:6px;margin:0 0 10px;justify-content:center}' +
    '#rbkb .k{flex:1 1 0;max-width:42px;height:44px;border-radius:7px;background:var(--panel2,#232b3d);color:var(--ink,#e9e7e1);font:400 23px system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 0 rgba(0,0,0,.35);position:relative}' +
    '#rbkb .k.f{background:var(--panel,#1d2433);font-size:15px;font-weight:600;max-width:none}' +
    '#rbkb .k.w{flex:1.45 1 0}#rbkb .k.sp{flex:5 1 0;max-width:none;font-size:15px}#rbkb .k.go{flex:2.2 1 0;background:var(--accent,#E8A33D);color:#141925;font-weight:800}' +
    '#rbkb .k.f.dn,#rbkb .k.sp.dn{background:var(--panel2,#232b3d);filter:brightness(1.35)}#rbkb .k.go.dn{filter:brightness(1.15)}#rbkb .k.on{background:var(--ink,#e9e7e1);color:var(--bg,#141925)}' +
    '#rbkb .pop{position:absolute;z-index:3;border-radius:11px;background:var(--panel2,#232b3d);color:var(--ink,#e9e7e1);font:400 34px system-ui,-apple-system,sans-serif;display:flex;align-items:flex-start;justify-content:center;padding-top:8px;box-shadow:0 2px 10px rgba(0,0,0,.45),0 0 0 .5px rgba(0,0,0,.3);pointer-events:none}#rbkb .pop[hidden]{display:none}' +
    '#rbkb.tp .k{color:transparent;box-shadow:none}#rbkb.tp .k.sp{color:transparent}' +
    '#rbkb .sg button.dn{background:var(--panel2,#232b3d)}' +
    '#rbkb .r.mid{padding:0 4%}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var P = {
    abc: [['q','w','e','r','t','y','u','i','o','p'], ['a','s','d','f','g','h','j','k','l'], ['⇧','z','x','c','v','b','n','m','⌫'], ['123','space','send']],
    num: [['1','2','3','4','5','6','7','8','9','0'], ['-','/',':',';','(',')','$','&','@','"'], ['#+=','.',',','?','!',"'",'⌫'], ['ABC','space','send']],
    sym: [['[',']','{','}','#','%','^','*','+','='], ['_','\\','|','~','<','>','€','£','¥','•'], ['123','.',',','?','!',"'",'⌫'], ['ABC','space','send']]
  };
  var kb = document.createElement('div'); kb.id = 'rbkb'; kb.setAttribute('aria-hidden', 'true');
  var page = 'abc', shift = 1, lock = false, lastShift = 0, el = null, undo = null, lastSpace = 0, lastTouch = 0;

  // Shift on/off: change the letters in place (rebuilding the keys under a finger lost the text box on iPhone).
  function shiftLabels() { draw(); }
  /* Pages switch by relabelling the keys that are already there, never by rebuilding them: a key rebuilt under a
     finger takes the rest of that touch with it (no lift, no slide). 123/ABC and shift sit in the same place on
     every page, so the key being pressed always stays. */
  function keyClass(k, y) {
    var c = 'k';
    if (k === '⇧' || k === '⌫' || k === '#+=' || ((k === '123' || k === 'ABC') && y === 2)) c += ' f w';
    else if (k === '123' || k === 'ABC') c += ' f w';
    else if (k === 'space') c += ' sp';
    else if (k === 'send') c += ' f go';
    if (k === '⇧' && (shift || lock)) c += ' on';
    return c;
  }
  function keyLabel(k) { if (k === '⇧') return lock ? '⇪' : '⇧'; if (page === 'abc' && /^[a-z]$/.test(k) && (shift || lock)) return k.toUpperCase(); return k; }
  function draw() {
    if (!kb.querySelector('.sg')) {
      kb.innerHTML = '<div class="sg"><button data-s="0"></button><button data-s="1"></button><button data-s="2"></button></div><div class="r"></div><div class="r"></div><div class="r"></div><div class="r"></div>';
      pop = null;
    }
    var rows = kb.querySelectorAll('.r');
    P[page].forEach(function (row, y) {
      var R = rows[y]; R.className = 'r' + (page === 'abc' && y === 1 ? ' mid' : '');
      while (R.children.length > row.length) R.removeChild(R.lastChild);
      while (R.children.length < row.length) { var d = document.createElement('div'); R.appendChild(d); }
      row.forEach(function (k, x) { var d = R.children[x], wasDn = d.classList.contains('dn'); d.className = keyClass(k, y) + (wasDn ? ' dn' : ''); d.dataset.k = k; d.textContent = keyLabel(k); });
    });
    rects = []; measure(); suggest();
  }
  // ---- text editing ----
  var val = function () { return el ? el.value : ''; };
  function put(text, back) {
    if (!el) return;
    var s = el.selectionStart, e = el.selectionEnd, v = el.value;
    if (back && s === e) s = Math.max(0, s - back);
    el.value = v.slice(0, s) + text + v.slice(e);
    var c = s + text.length; el.setSelectionRange(c, c);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  var before = function () { return el ? el.value.slice(0, el.selectionStart) : ''; };
  var curWord = function () { var m = /[A-Za-z']+$/.exec(before()); return m ? m[0] : ''; };
  function autoShift() { if (lock) return; var b = before(); var on = !b.trim() || /[.!?]\s+$/.test(b) || /\n\s*$/.test(b); if (on !== !!shift) { shift = on ? 1 : 0; if (page === 'abc') shiftLabels(); } }
  // Fix the word just finished (on space or punctuation); backspace right after puts it back.
  function finishWord() {
    var w = curWord(); if (!w) return;
    var fix = correct(w);
    if (fix && fix !== w) { var rep = FIX[w.toLowerCase()] ? fix : matchCase(w, fix); put(rep, w.length); undo = { from: w, to: rep }; }
  }
  function suggest() {
    var b = kb.querySelectorAll('.sg button'); if (!b.length) return;
    var w = curWord(), s = ['', '', ''], best = -1;
    if (!w) { s = /\?\s*$/.test(before()) || !before().trim() ? ['How', 'What', 'Is'] : ['the', 'I', 'and']; }
    else {
      var fix = correct(w);
      if (fix) { s = ['"' + w + '"', matchCase(w, fix), '']; best = 1; var c = completions(w, 2, fix.toLowerCase()); s[2] = c[0] ? matchCase(w, c[0]) : ''; }
      else { var c2 = completions(w, 2); s = [w, c2[0] ? matchCase(w, c2[0]) : '', c2[1] ? matchCase(w, c2[1]) : '']; }
    }
    for (var i = 0; i < 3; i++) { b[i].textContent = s[i]; b[i].className = i === best ? 'best' : ''; b[i].dataset.v = s[i].replace(/^"|"$/g, ''); b[i].dataset.lit = /^"/.test(s[i]) ? '1' : ''; }
  }
  function press(k) {
    if (!el) return;
    if (k === '⇧') { var t = Date.now(); if (t - lastShift < 320) { lock = !lock; shift = lock ? 1 : 0; } else { lock = false; shift = shift ? 0 : 1; } lastShift = t; shiftLabels(); return; }
    if (k === '123') { page = 'num'; draw(); return; }
    if (k === '#+=') { page = 'sym'; draw(); return; }
    if (k === 'ABC') { page = 'abc'; draw(); autoShift(); return; }
    if (k === '⌫') { if (undo) { var u = undo, b0 = before(); undo = null; var tail = b0.slice(-(u.to.length + 1)) === u.to + ' ' ? 1 : b0.slice(-u.to.length) === u.to ? 0 : -1; if (tail >= 0) { put(u.from, u.to.length + tail); learn(u.from); autoShift(); suggest(); return; } } if (el.selectionStart > 0 || el.selectionStart !== el.selectionEnd) put('', 1); autoShift(); suggest(); return; }
    if (k === 'send') { undo = null; if (API.onSend) API.onSend(el); return; }
    if (k === 'space') {
      var now = Date.now();
      // Two quick spaces end the sentence, as on a phone.
      if (now - lastSpace < 450 && / $/.test(before()) && /[A-Za-z0-9]$/.test(before().slice(0, -1))) { put('. ', 1); lastSpace = 0; undo = null; autoShift(); suggest(); return; }
      undo = null; finishWord(); var wasFix = undo; put(' '); undo = wasFix; lastSpace = now;
      if (page !== 'abc') { page = 'abc'; draw(); }
      autoShift(); suggest(); return;
    }
    undo = null;
    if (/^[.,?!;:)]$/.test(k)) finishWord();
    var ch = k; if (page === 'abc' && /^[a-z]$/.test(k) && (shift || lock)) ch = k.toUpperCase();
    put(ch);
    if (shift && !lock && page === 'abc') { shift = 0; shiftLabels(); }
    if (k === "'" && page !== 'abc') { page = 'abc'; draw(); }
    autoShift(); suggest();
  }
  function pick(btn) {
    var v = btn.dataset.v; if (!v || !el) return;
    var w = curWord();
    if (btn.dataset.lit) learn(v);
    put(v + ' ', w.length); undo = null; lastSpace = Date.now(); autoShift(); suggest();
  }
  // ---- touch, the way an iPhone keyboard behaves (Dennis, 2026-12-18: "make the feel and functionality the same as apples") ----
  // Letters go in when the finger lifts, and you can slide onto the right key first; a second finger landing commits
  // the first (fast two-thumb typing); taps in the gaps go to the nearest key; delete fires on touch-down, repeats,
  // then takes whole words; holding space turns the keyboard into a trackpad for the cursor; sliding from 123 onto a
  // number types it and goes back to letters.
  var T = new Map(), rects = [], pop = null;
  function measure() { rects = []; kb.querySelectorAll('[data-k]').forEach(function (x) { rects.push({ el: x, r: x.getBoundingClientRect() }); }); }
  function keyAt(x, y) { var best = null, bd = 1e9; for (var i = 0; i < rects.length; i++) { var r = rects[i].r, dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0, dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0, d = dx * dx + dy * dy * 2; if (d < bd) { bd = d; best = rects[i].el; } } return bd < 26 * 26 ? best : null; }
  var isChar = function (k) { return k.length === 1 && k !== '⇧' && k !== '⌫'; };
  function showPop(el) {
    if (!pop) { pop = document.createElement('div'); pop.className = 'pop'; kb.appendChild(pop); }
    var r = el.getBoundingClientRect(), kr = kb.getBoundingClientRect(), w = r.width + 22, h = r.height * 2.15;
    var left = Math.max(2, Math.min(kr.width - w - 2, r.left - kr.left - 11));
    pop.style.cssText = 'left:' + left + 'px;top:' + (r.bottom - kr.top - h) + 'px;width:' + w + 'px;height:' + h + 'px';
    pop.textContent = el.textContent; pop.hidden = false;
  }
  var hidePop = function () { if (pop) pop.hidden = true; };
  function lit(rec, el) { if (rec.el && rec.el !== el) rec.el.classList.remove('dn'); rec.el = el; if (!el) { hidePop(); return; } if (isChar(el.dataset.k)) showPop(el); else { hidePop(); el.classList.add('dn'); } }
  function commit(rec) { if (rec.done || !rec.el) return; rec.done = true; var k = rec.el.dataset.k; rec.el.classList.remove('dn'); hidePop(); press(k); if (rec.slidFrom && isChar(k)) { page = 'abc'; draw(); autoShift(); } }
  function delWord() { var b = before(); var m = /(\S+\s*|\s+)$/.exec(b); if (m) put('', m[0].length); autoShift(); suggest(); }
  function tstart(e) {
    e.preventDefault(); lastTouch = Date.now(); if (!rects.length) measure();
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i], tgt = document.elementFromPoint(t.clientX, t.clientY), sg = tgt && tgt.closest && tgt.closest('[data-s]');
      if (sg) { T.set(t.identifier, { sg: sg }); sg.classList.add('dn'); continue; }
      var el = keyAt(t.clientX, t.clientY); if (!el) continue;
      T.forEach(function (o) { if (o.kind === 'char' && !o.done) commit(o); });   // rollover
      var k = el.dataset.k, rec = { el: null, x0: t.clientX, lx: t.clientX };
      T.set(t.identifier, rec);
      if (k === '⌫') { rec.kind = 'del'; lit(rec, el); press('⌫'); var t0 = Date.now();
        rec.rt = setTimeout(function () { rec.ri = setInterval(function () { if (Date.now() - t0 > 2200) delWord(); else press('⌫'); }, 95); }, 480); }
      else if (k === '⇧' || k === '123' || k === 'ABC' || k === '#+=') { var from = page; rec.kind = 'switch'; press(k); rec.el = el; el.classList.add('dn'); rec.from = from; }
      else if (k === 'space') { rec.kind = 'space'; lit(rec, el); rec.lt = setTimeout(function () { rec.tp = true; kb.classList.add('tp'); hidePop(); }, 420); }
      else if (k === 'send') { rec.kind = 'send'; lit(rec, el); }
      else { rec.kind = 'char'; lit(rec, el); }
    }
  }
  function tmove(e) {
    e.preventDefault();
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i], rec = T.get(t.identifier); if (!rec || rec.sg) continue;
      if (rec.kind === 'space' && !rec.tp && Math.abs(t.clientX - rec.x0) > 14) { clearTimeout(rec.lt); rec.tp = true; kb.classList.add('tp'); }
      if (rec.tp) { var steps = Math.trunc((t.clientX - rec.lx) / 9); if (steps && el) { var c = Math.max(0, Math.min(el.value.length, el.selectionStart + steps)); el.setSelectionRange(c, c); rec.lx += steps * 9; suggest(); } continue; }
      if (rec.kind === 'char' || rec.kind === 'switch') { var n = keyAt(t.clientX, t.clientY);
        if (n && n !== rec.el) { if (rec.kind === 'switch') { if (!isChar(n.dataset.k)) continue; rec.kind = 'char'; rec.slidFrom = rec.from; } lit(rec, n); } }
    }
  }
  function tend(e) {
    e.preventDefault();
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i], rec = T.get(t.identifier); T.delete(t.identifier); if (!rec) continue;
      if (rec.sg) { rec.sg.classList.remove('dn'); var g = document.elementFromPoint(t.clientX, t.clientY); if (e.type === 'touchend' && g && g.closest && g.closest('[data-s]') === rec.sg) pick(rec.sg); continue; }
      clearTimeout(rec.rt); clearInterval(rec.ri); clearTimeout(rec.lt);
      if (rec.tp) { kb.classList.remove('tp'); if (rec.el) rec.el.classList.remove('dn'); continue; }
      if (e.type === 'touchend' && (rec.kind === 'char' || rec.kind === 'space' || rec.kind === 'send')) commit(rec);
      if (rec.el) rec.el.classList.remove('dn'); hidePop();
    }
  }
  if ('ontouchstart' in window) {
    kb.addEventListener('touchstart', tstart, { passive: false });
    /* Moves and lifts are heard on the whole page: when a key is rebuilt under the finger (123, ABC), the rest of
       that touch goes to the old key, which is no longer in the keyboard - listening only there lost it. */
    var mine = function (f) { return function (e) { for (var i = 0; i < e.changedTouches.length; i++) if (T.has(e.changedTouches[i].identifier)) { f(e); return; } }; };
    document.addEventListener('touchmove', mine(tmove), { passive: false });
    document.addEventListener('touchend', mine(tend), { passive: false });
    document.addEventListener('touchcancel', mine(tend), { passive: false });
  } else {   // a touch laptop or a desktop test: the same, from pointer events
    var P2T = function (f) { return function (e) { if (e.pointerType === 'mouse' && e.buttons === 0 && e.type !== 'pointerup') return; e.preventDefault(); f({ preventDefault: function () {}, type: e.type === 'pointerup' ? 'touchend' : e.type, changedTouches: [{ identifier: e.pointerId, clientX: e.clientX, clientY: e.clientY }] }); }; };
    kb.addEventListener('pointerdown', P2T(tstart)); document.addEventListener('pointermove', function (e) { if (T.has(e.pointerId)) P2T(tmove)(e); }); document.addEventListener('pointerup', function (e) { if (T.has(e.pointerId)) P2T(tend)(e); }); document.addEventListener('pointercancel', function (e) { if (T.has(e.pointerId)) P2T(tend)(e); });
  }
  ['mousedown', 'click'].forEach(function (ev) { kb.addEventListener(ev, function (e) { e.preventDefault(); }); });
  window.addEventListener('resize', function () { rects = []; });

  // ---- open / close ----
  var place = function () { var h = kb.classList.contains('on') ? kb.offsetHeight : 0; document.documentElement.style.setProperty('--rbkbh', h + 'px'); document.body.classList.toggle('rbkb-open', !!h); };
  function open(t) { if (el === t && kb.classList.contains('on')) return; el = t; loadWords().then(function () { suggest(); }); if (!kb.parentNode) document.body.appendChild(kb); page = 'abc'; lock = false; draw(); autoShift(); kb.classList.add('on'); requestAnimationFrame(place); setTimeout(measure, 300); }
  function close() { kb.classList.remove('on'); el = null; undo = null; T.clear(); hidePop(); place(); }
  API.close = function () { if (el) { el.blur(); close(); } };
  function wire(t) {
    if (t.dataset.rbkbOn) return; t.dataset.rbkbOn = '1';
    t.setAttribute('inputmode', 'none'); t.setAttribute('autocomplete', 'off'); t.setAttribute('autocorrect', 'off'); t.setAttribute('spellcheck', 'false');
    t.addEventListener('focus', function () { open(t); });
    t.addEventListener('blur', function () {
      // A tap on the keyboard should never close it: put the cursor back where it was.
      if (Date.now() - lastTouch < 600 && el === t) { var a = t.selectionStart, z = t.selectionEnd; setTimeout(function () { try { t.focus({ preventScroll: true }); t.setSelectionRange(a, z); } catch (e) {} }, 0); return; }
      setTimeout(function () { if (document.activeElement !== t) close(); }, 0); });
    t.addEventListener('click', function () { suggest(); autoShift(); });
    t.addEventListener('keyup', suggest);
    t.addEventListener('input', function () { if (el === t) { autoShift(); suggest(); } });   // also after a send clears the box
  }
  var scan = function () { document.querySelectorAll('[data-rbkb]').forEach(wire); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan); else scan();
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
  API.ready = true;
})();
