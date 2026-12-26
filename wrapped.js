/* Rax Wrapped, the film (Dennis, 2026-12-25: "Make the animations cooler, add player headshots from real"). One canvas, one
   clock per scene, everything a function of time - so holding really pauses, a tap can cut in anywhere, and tests can jump to
   any moment. Objects carry you from shot to shot: the top pass spins in, then becomes row 1 of the top 5; the camera pulls
   back from one day to the whole year of OTD claims. Colors are Real's own rarity colors. No blur filters (Safari has none on
   canvas): fast things are drawn several times along their path instead.
   window.RBFilm.make(canvas, data) -> { scenes, draw(state), poster(canvas) }. The page (wrapped.html) runs the clock. */
(function () {
  'use strict';
  var C = { blue: '#2f7bf0', green: '#1fb866', orange: '#ff7a1a', red: '#f0353d', indigo: '#4b35e6', gold: '#ffc42e', pink: '#ff4fa0', ink: '#0d0a1c', night: '#150f38', paper: '#f5f2ea', white: '#ffffff' };
  var TIER = { General: '#8a909b', Common: C.blue, Uncommon: C.green, Rare: C.orange, Epic: C.red, Legendary: '#6a4bf0', Mystic: C.gold, Iconic: C.pink };
  var RAMP = [C.pink, C.orange, C.gold, C.green, C.blue, '#6a4bf0', C.red];
  var DISP = '"Archivo Black",system-ui,sans-serif', BODY = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', TAU = Math.PI * 2;
  var cl = function (x, a, b) { return x < a ? a : x > b ? b : x; }, c01 = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; }, lerp = function (a, b, p) { return a + (b - a) * p; };
  var out3 = function (p) { p = c01(p); return 1 - Math.pow(1 - p, 3); }, out5 = function (p) { p = c01(p); return 1 - Math.pow(1 - p, 5); };
  var io = function (p) { p = c01(p); return p < .5 ? 16 * p * p * p * p * p : 1 - Math.pow(-2 * p + 2, 5) / 2; }, io3 = function (p) { p = c01(p); return p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; };
  var spr = function (p) { return p <= 0 ? 0 : p >= 1 ? 1 : 1 - Math.exp(-6.2 * p) * Math.cos(8.6 * p) * (1 - p * .15); };
  var fmt = function (v) { return Math.round(Number(v) || 0).toLocaleString('en-US'); };
  var rnd = function (s) { s = (s * 16807 + 11) % 2147483647; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
  var pl = function (v, w) { return fmt(v) + ' ' + w + (Number(v) === 1 ? '' : /s$/.test(w) ? 'es' : 's'); };
  var MON = { Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', Jun: 'June', Jul: 'July', Aug: 'August', Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December' };

  function make(cv, J, opt) {
    opt = opt || {}; var g = cv.getContext('2d'), cw0 = opt.w || 390, ch0 = opt.h || 844, u0 = Math.min(cw0 / 390, ch0 / 690), W = cw0 / u0, H = ch0 / u0, dpr = opt.dpr || 1, U = u0 * dpr, S = [], IMG = {}, SPR = {}, MW = {};
    var x = g;   // the context being drawn to
    cv.width = Math.round(cw0 * dpr); cv.height = Math.round(ch0 * dpr);
    var ini = function (n) { return String(n || '?').split(/[\s-]+/).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase(); };
    var key = function (c) { return c.sp + ':' + (c.id || c.name) + (c.team ? 't' : ''); };
    var colOf = function (c) { return TIER[c.tier] || C.indigo; };

    /* ---- type ---- */
    var font = function (s, b) { return (b ? '700 ' : '') + s + 'px ' + (b ? BODY : DISP); };
    function width(t, s, b) { var k = (b ? 'b' : 'd') + t; if (MW[k] == null) { x.save(); x.font = font(100, b); MW[k] = x.measureText(t).width; x.restore(); } return MW[k] * s / 100 * (b ? 1 : .972); }
    function fit(t, s, max, b) { var w = width(t, s, b); return w > max ? s * max / w : s; }
    function text(t, X, Y, s, col, al, b, max) { t = String(t); if (max) s = fit(t, s, max, b); x.font = font(s, b); x.fillStyle = col; x.textAlign = 'left'; var w = width(t, s, b); if (!b && 'letterSpacing' in x) x.letterSpacing = (-s * .0165) + 'px';
      x.fillText(t, al === 'c' ? X - w / 2 : al === 'r' ? X - w : X, Y); if ('letterSpacing' in x) x.letterSpacing = '0px'; return w; }
    /* Letters spring up one after another, each with a trail while it's moving fast. */
    function wave(t, X, Y, s, col, T, o) { o = o || {}; t = String(t); if (o.max) s = fit(t, s, o.max); if (T <= 0) return; var w = width(t, s), X0 = o.al === 'c' ? X - w / 2 : o.al === 'r' ? X - w : X, st = o.st || 26, dur = o.dur || 760; x.font = font(s); x.textAlign = 'left'; x.fillStyle = col; var a0 = x.globalAlpha;
      for (var i = 0; i < t.length; i++) { if (t[i] === ' ') continue; var p = (T - i * st) / dur; if (p <= 0) continue; var cx = X0 + width(t.slice(0, i), s), q = spr(p), dy = (1 - q) * s * (o.amp || 1.15), n = p < .3 ? 3 : 1;
        for (var k = 0; k < n; k++) { x.globalAlpha = a0 * c01(p * 5) * (k ? .22 : 1); var pk = k ? spr(p - k * .035) : q, yy = Y + (k ? (1 - pk) * s * (o.amp || 1.15) : dy); x.save(); x.translate(cx, yy); x.rotate((1 - pk) * .22); x.fillText(t[i], 0, 0); x.restore(); } }
      x.globalAlpha = a0; }
    // A hand-drawn double underline that draws itself.
function scribble(X, Y, w, col, p) { x.strokeStyle = col; x.lineCap = 'round'; [[0, 0, 1, 6, 0], [.1, 9, .8, 4.5, .45]].forEach(function (l) { var q = out3((p - l[4]) / .55); if (q <= 0) return; x.lineWidth = l[3]; x.beginPath(); for (var i = 0; i <= 24; i++) { var a = i / 24 * q; x[i ? 'lineTo' : 'moveTo'](X + w * (l[0] + a * l[2]), Y + l[1] - Math.sin(a * 2.7) * 5 + a * 2); } x.stroke(); }); }
    // Rolling digits: each column spins to its number and smears while it's quick.
    function odo(v, X, Y, s, col, T, o) { o = o || {}; var t = fmt(v); if (o.max) { var tw = 0; for (var c of t) tw += width(/\d/.test(c) ? '0' : c, s); if (tw > o.max) s *= o.max / tw; } var cw = width('0', s), w = 0, i; for (i = 0; i < t.length; i++) w += /\d/.test(t[i]) ? cw : width(t[i], s);
      var X0 = o.al === 'c' ? X - w / 2 : o.al === 'r' ? X - w : X, dur = o.dur || 1700, d = 0, a0 = x.globalAlpha; x.font = font(s); x.textAlign = 'center'; x.fillStyle = col; if (T <= 0) return w; x.globalAlpha = a0 * c01(T / 160);
      for (i = 0; i < t.length; i++) { if (!/\d/.test(t[i])) { var cwid = width(t[i], s); x.globalAlpha = a0 * c01((T - 300) / 300); x.fillText(t[i], X0 + cwid / 2, Y); x.globalAlpha = a0 * c01(T / 160); X0 += cwid; continue; }
        var D = dur * (.62 + .38 * (d + 1) / t.length), tot = 10 * (1 + (d % 3)) + Number(t[i]) + (d ? 0 : 0), at = function (q) { return tot * out5(q / D); }, pos = at(T), spd = (pos - at(T - 16)) * s; d++;
        x.save(); x.beginPath(); x.rect(X0 - cw * .06, Y - s * .8, cw * 1.12, s * .92); x.clip(); var n = spd > 14 ? 4 : spd > 5 ? 2 : 1, A = x.globalAlpha;
        for (var k = 0; k < n; k++) { var ps = n > 1 ? at(T - k * 9) : pos, f = Math.floor(ps + 1e-6), r = ps - f; x.globalAlpha = A * (n > 1 ? .5 : 1); x.fillText(f % 10, X0 + cw / 2, Y - r * s * 1.02); if (r > .002) x.fillText((f + 1) % 10, X0 + cw / 2, Y + (1 - r) * s * 1.02); } x.restore(); X0 += cw; }
      x.globalAlpha = a0; return w; }
    var rr = function (X, Y, w, h, r) { x.beginPath(); if (x.roundRect) x.roundRect(X, Y, w, h, r); else { r = Math.min(r, w / 2, h / 2); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); } };
    var disc = function (X, Y, r, col) { x.fillStyle = col; x.beginPath(); x.arc(X, Y, Math.max(0, r), 0, TAU); x.fill(); };
    var mix = function (a, b, p) { var A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16), f = function (sh) { return Math.round(lerp(A >> sh & 255, B >> sh & 255, p)); }; return 'rgb(' + f(16) + ',' + f(8) + ',' + f(0) + ')'; };

    /* ---- faces and cards ---- */
    function drawFace(c, X, Y, w, h, o) { o = o || {}; var im = IMG[key(c)];   // top-aligned cover, like Real's own cards
      if (im) { var sc = Math.max(w / im.width, h / im.height) * (o.zoom || 1), dw = im.width * sc, dh = im.height * sc; x.drawImage(im, X + (w - dw) / 2 + (o.dx || 0), Y + (o.bottom ? h - dh : (h - dh) * (dh > h ? 0 : 1)) + (o.dy || 0), dw, dh); }
      else { x.globalAlpha *= .92; text(c.team && c.tm ? c.tm : ini(c.name), X + w / 2, Y + h * .5 + Math.min(w, h) * .17, Math.min(w, h) * .46, '#fff', 'c'); x.globalAlpha /= .92; } }
    function shade(X, Y, w, h, a, b) { var q = x.createLinearGradient(0, Y, 0, Y + h); q.addColorStop(0, a); q.addColorStop(1, b); x.fillStyle = q; x.fillRect(X, Y, w, h); }
    // A pass, drawn once and then moved around as a picture. 240 x 336.
    var CW = 240, CH = 336, SS = 2;
    function sprite(k, w, h, fn) { if (SPR[k]) return SPR[k]; var c = document.createElement('canvas'), p = 26; c.width = (w + p * 2) * SS; c.height = (h + p * 2) * SS; var o = x; x = c.getContext('2d'); x.scale(SS, SS); x.translate(p, p); fn(); x = o; c._p = p; c._w = w; c._h = h; return SPR[k] = c; }
    function card(c) { return sprite('c' + key(c), CW, CH, function () { var col = colOf(c), dk = mix(col, '#0a0618', .62);
      x.save(); x.shadowColor = 'rgba(8,4,30,.42)'; x.shadowBlur = 34; x.shadowOffsetY = 18; x.fillStyle = col; rr(0, 0, CW, CH, 22); x.fill(); x.restore();
      x.save(); rr(0, 0, CW, CH, 22); x.clip(); shade(0, 0, CW, CH, mix(col, '#ffffff', .12), dk);
      x.globalAlpha = .16; text(ini(c.name), CW / 2, 208, 210, '#fff', 'c'); x.globalAlpha = 1;
      x.save(); drawFace(c, 8, 44, CW - 16, 214, {}); x.restore(); shade(0, 176, CW, 90, mixA(dk, 0), mixA(dk, 1)); x.fillStyle = mixA(dk, 1); x.fillRect(0, 265, CW, CH);
      text(c.sport + (c.team ? ' team' : ''), 18, 36, 22, '#fff'); text(c.tier, CW - 18, 34, 14, 'rgba(255,255,255,.85)', 'r', 1);
      var P = two(c.name, 27, CW - 36), y = P.length > 1 ? 262 : 280; P.forEach(function (l, i) { text(l, 18, y + i * 27, 27, '#fff', 'l', 0, CW - 36); });
      text(fmt(c.earned) + ' rax', 18, 318, 18, mix(col, '#ffffff', .72)); x.restore();
      x.strokeStyle = 'rgba(255,255,255,.34)'; x.lineWidth = 2; rr(1, 1, CW - 2, CH - 2, 21); x.stroke(); }); }
    function mixA(rgb, a) { return rgb.replace('rgb(', 'rgba(').replace(')', ',' + a + ')'); }
    function two(n, s, max) { n = String(n); if (width(n, s) <= max || !/[\s-]/.test(n)) return [n]; var w = n.split(/\s+/), b = [n], best = 1e9; for (var i = 1; i < w.length; i++) { var a = w.slice(0, i).join(' '), c = w.slice(i).join(' '), m = Math.max(width(a, s), width(c, s)); if (m < best) { best = m; b = [a, c]; } } return b; }
    function back(col) { return sprite('b' + col, CW, CH, function () { x.save(); x.shadowColor = 'rgba(8,4,30,.4)'; x.shadowBlur = 30; x.shadowOffsetY = 16; x.fillStyle = col; rr(0, 0, CW, CH, 22); x.fill(); x.restore(); x.save(); rr(0, 0, CW, CH, 22); x.clip(); shade(0, 0, CW, CH, mix(col, '#ffffff', .1), mix(col, '#0a0618', .35));
      x.globalAlpha = .15; x.fillStyle = '#fff'; for (var i = -8; i < 12; i++) { x.save(); x.translate(i * 38, 0); x.transform(1, 0, -.6, 1, 0, 0); x.fillRect(0, 0, 17, CH); x.restore(); } x.globalAlpha = 1; x.translate(CW / 2, CH / 2); x.rotate(-.12); text('RAX', 0, 24, 66, '#fff', 'c'); x.restore(); x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 7; rr(9, 9, CW - 18, CH - 18, 15); x.stroke(); }); }
    // Draw a picture at (X,Y) center. yaw turns it like a card in the air (narrower, leaning), sheen slides a light across it.
    function put(sp, X, Y, sc, rot, yaw, sheen, al) { var cy = Math.cos(yaw || 0), a0 = x.globalAlpha; if (al != null) x.globalAlpha = a0 * al; x.save(); x.translate(X, Y); x.rotate(rot || 0); x.transform(Math.max(.012, Math.abs(cy)), Math.sin(yaw || 0) * .07, 0, 1, 0, 0); x.scale(sc, sc);
      x.drawImage(sp, -sp._w / 2 - sp._p, -sp._h / 2 - sp._p, sp._w + sp._p * 2, sp._h + sp._p * 2);
      if (sheen != null && sheen > -.4 && sheen < 1.4) { rr(-sp._w / 2, -sp._h / 2, sp._w, sp._h, 22); x.clip(); var q = lerp(-sp._w, sp._w, sheen), G = x.createLinearGradient(q - 70, -60, q + 70, 60); G.addColorStop(0, 'rgba(255,255,255,0)'); G.addColorStop(.5, 'rgba(255,255,255,.4)'); G.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = G; x.fillRect(-sp._w / 2, -sp._h / 2, sp._w, sp._h); }
      x.restore(); x.globalAlpha = a0; }
    function flip(front, bk, X, Y, sc, rot, yaw, sheen) { put(Math.cos(yaw) >= 0 ? front : bk, X, Y, sc, rot, Math.cos(yaw) >= 0 ? yaw : yaw + Math.PI, Math.cos(yaw) >= 0 ? sheen : null); }
    function faceTile(c) { return sprite('f' + key(c), 120, 120, function () { var col = colOf(c); x.save(); rr(0, 0, 120, 120, 26); x.clip(); shade(0, 0, 120, 120, mix(col, '#ffffff', .2), mix(col, '#0a0618', .3)); drawFace(c, 2, 8, 116, 112, {}); x.restore(); }); }
    function glow(X, Y, r, col, a) { var G = x.createRadialGradient(X, Y, 0, X, Y, r); G.addColorStop(0, mixA(mix(col, col, 0), a)); G.addColorStop(1, mixA(mix(col, col, 0), 0)); x.fillStyle = G; x.fillRect(X - r, Y - r, r * 2, r * 2); }
    // Little passes, ribbons and flecks thrown from a point, tumbling and drifting.
    function confetti(seed, X, Y, T, n, o) { if (T <= 0) return; o = o || {}; var R = rnd(seed), F = o.faces || []; for (var i = 0; i < n; i++) { var a = R() * TAU, v = .35 + R() * .95, sz = R(), spin = (R() - .5) * 7, kind = i % 4, c = RAMP[i % RAMP.length], q = T / 1000, reach = out5(q / 1.5) * v * (o.r || 330), px = X + Math.cos(a) * reach * .86 + Math.sin(q * 1.3 + i) * 9, py = Y + Math.sin(a) * reach * 1.25 + q * q * (o.g == null ? 7 : o.g) + q * 6 * v, yaw = q * spin + i;
        x.globalAlpha = o.fade ? 1 - c01((T - o.fade - v * 300) / 700) : 1; if (x.globalAlpha <= 0) continue;
        if (kind === 0 && F.length) { var f = F[(i / 4 | 0) % F.length]; flip(card(f), back(colOf(f)), px, py, .17 + sz * .13, a + q * spin * .22, yaw, null); }
        else if (kind === 1) { x.save(); x.translate(px, py); x.rotate(a + q * spin * .4); x.strokeStyle = c; x.lineWidth = 5 + sz * 3; x.lineCap = 'butt'; x.beginPath(); for (var k = 0; k <= 12; k++) x[k ? 'lineTo' : 'moveTo']((k - 6) * 3.4, Math.sin(k * .9 + q * 5 + i) * 7); x.stroke(); x.restore(); }
        else { x.save(); x.translate(px, py); x.rotate(a + q * spin); x.scale(1, Math.cos(yaw)); x.fillStyle = c; x.fillRect(-4 - sz * 3, -2.5, 8 + sz * 6, 5); x.restore(); } } x.globalAlpha = 1; }

    var sp = J.sports || [], top = J.top || [], faces = top.concat(J.more || []).filter(function (c) { return !c.team; }), hero = top[0], cx = W / 2, cy = H / 2;
    var bgFill = function (c) { x.fillStyle = c; x.fillRect(-20, -20, W + 40, H + 40); };
    var add = function (o) { S.push(o); };

    /* 1. The pack bursts: top passes fly out and fan, the total rolls up. */
    add({ ms: 6600, k: C.ink, tr: 'rip', say: 'This season your passes earned ' + fmt(J.total) + ' rax.', bg: function () { return C.paper; }, draw: function (t) {
      var P = [top[1], top[2], top[0]].filter(Boolean), to = P.length === 3 ? [[-84, 14, -.2, .74], [84, 8, .19, .74], [0, -8, -.035, .9]] : P.length === 2 ? [[-58, 8, -.13, .78], [48, -6, .08, .88]] : [[0, 0, -.04, .95]], Y = cy - 128;
      glow(cx, Y, 260, C.orange, .2 * c01(t / 600)); confetti(5, cx, Y + 60, t - 260, 34, { r: 300, g: 22, fade: 2100 });
      P.forEach(function (c, i) { var e = t - 60 - i * 110, p = e / 1050, q = spr(p), T = to[i], s = Math.sin(t / 900 + i * 1.8), n = p > 0 && p < .22 ? 3 : 1; for (var k = n - 1; k >= 0; k--) { var qk = k ? spr(p - k * .03) : q; put(card(c), cx + T[0] * qk, lerp(H + 240, Y + T[1], qk) + s * 4, lerp(.3, T[3], qk), lerp((i - 1) * 1.6, T[2], qk) + s * .012, Math.sin(t / 1100 + i) * .16, (t - 1700 - i * 170) / 900, k ? .25 : c01(p * 9)); } });
      wave('This season your', cx, cy + 92, 31, C.ink, t - 700, { al: 'c' }); wave('passes earned', cx, cy + 126, 31, C.ink, t - 860, { al: 'c' });
      odo(J.total, cx, cy + 214, 88, C.indigo, t - 1150, { al: 'c', max: W - 52, dur: 2300 }); wave('rax', cx, cy + 252, 30, C.ink, t - 1700, { al: 'c' });
      x.globalAlpha = c01((t - 3300) / 500); text('from the ' + pl(J.passes, 'current-season pass') + ' you hold', cx, cy + 284, 15.5, C.ink, 'c', 1, W - 48); x.globalAlpha = 1; } });

    /* 2. The sports wheel rolls up to your best one, then opens into the full ranking. */
    if (sp.length > 1) { var L = sp.slice(0, 8), N = L.length, STEP = Math.min(400, 2300 / N), Tw = 700 + (N - 1) * STEP;
      add({ ms: Tw + 5200, k: C.white, tr: 'rings', say: L[0].sport + ' earned the most, ' + L[0].share + ' percent. ' + L.map(function (s) { return s.sport + ' ' + fmt(s.rax); }).join(', ') + '.', bg: function () { return C.indigo; }, draw: function (t) {
        var pos = function (tt) { var q = (tt - 700) / STEP, f = Math.floor(q); return cl(q <= 0 ? 0 : f + io3((q - f) * 1.25), 0, N - 1); }, at = pos(t), v = Math.abs(at - pos(t - 16)), m = io((t - Tw - 750) / 900), rowH = 78, lh = Math.min(56, (H - 330) / N), ly = cy - lh * N / 2 + 62, land = t - Tw;
        if (land > 0 && land < 1100) for (var r = 0; r < 3; r++) { x.globalAlpha = (1 - land / 1100) * .5; x.strokeStyle = [C.gold, C.pink, C.white][r]; x.lineWidth = 9 - r * 2; x.beginPath(); x.arc(cx, cy, out3((land - r * 90) / 1000) * 330, 0, TAU); x.stroke(); } x.globalAlpha = 1;
        for (var i = 0; i < N; i++) { var s = L[i], w = N - 1 - i, d = w - at, ad = Math.abs(d), big = lerp(66, 32, c01(ad)), wy = cy + 22 + d * rowH, al = c01(1.15 - ad * .42) * (ad < .5 ? 1 : .5), Y = lerp(wy, ly + i * lh + 22, m), sz = lerp(big, 25, m), A = lerp(al, 1, m); if (A <= .01 || Y < -60 || Y > H + 60) continue;
          if (m > 0) { var full = W - 48, bw = Math.max(10, full * s.rax / L[0].rax) * out5((t - Tw - 1150 - i * 70) / 1000); x.globalAlpha = m * .16; x.fillStyle = '#fff'; rr(24, Y - 32, full, lh - 9, 11); x.fill(); x.globalAlpha = m; x.fillStyle = i ? mix(C.indigo, '#ffffff', .3) : C.gold; if (bw > 1) { rr(24, Y - 32, bw, lh - 9, 11); x.fill(); } }
          var sw = width(s.sport, sz), X = lerp(cx - sw / 2, 38, m), gh = v * rowH > 9 && m < .02 ? 3 : 1; for (var k = 0; k < gh; k++) { x.globalAlpha = A * (gh > 1 ? .42 : 1); text(s.sport, X, Y - lerp(0, 4, m) + (k - 1) * (gh > 1 ? v * rowH * .7 : 0), sz, m > .5 && !i ? C.ink : ad < .5 && m < .02 ? C.gold : '#fff'); }
          if (m > .3) { x.globalAlpha = c01((m - .3) * 2); text(fmt(s.rax), W - 38, Y - 5, 20, i ? '#fff' : C.ink, 'r'); } } x.globalAlpha = 1;
        if (land > 0) { x.globalAlpha = 1 - c01(m * 3); odo(L[0].rax, cx, cy + 96, 46, '#fff', land + 200, { al: 'c', dur: 800 }); x.globalAlpha = 1; }
        x.globalAlpha = 1 - c01(m * 2.5); wave('Your best sport is', cx, cy - 204, 25, '#fff', t - 250, { al: 'c' }); x.globalAlpha = 1;
        wave(L[0].sport + ' did', 26, ly - 84, 38, C.gold, t - Tw - 1250); wave('the heavy lifting', 26, ly - 44, 38, '#fff', t - Tw - 1400, { max: W - 52 });
        x.globalAlpha = c01((t - Tw - 2700) / 500); text(L[0].share + '% of your rax came from ' + L[0].sport, 26, ly + N * lh + 26, 16, '#fff', 'l', 1, W - 52); x.globalAlpha = 1; } }); }

    /* 3. Your top pass spins out of the dark and lands. */
    var HY = -72, HS = 1.02, c3 = Math.max(cy, 364);
    if (hero) add({ ms: 6900, k: C.white, tr: 'stripes', say: 'Your top pass was ' + hero.name + ', ' + hero.sport + ', with ' + fmt(hero.earned) + ' rax.', bg: function () { return C.ink; }, draw: function (t, o) {
      var pct, col = colOf(hero), T0 = 1450, p = c01((t - 150) / T0), e = 1 - Math.pow(1 - p, 3.2), Y = c3 + HY, land = t - T0 - 60, pulse = 1 + (land > 0 ? .05 * Math.exp(-land / 220) * Math.cos(land / 60) : 0);
      glow(cx, Y, 330, col, .16 + .4 * e);
      if (land > 0) { x.save(); x.translate(cx, Y); x.rotate(t / 9000); x.fillStyle = col; for (var i = 0; i < 16; i++) { x.rotate(TAU / 16); x.globalAlpha = .13 * c01(land / 400); x.beginPath(); x.moveTo(0, 0); x.lineTo(620, -46); x.lineTo(620, 46); x.fill(); } x.restore(); x.globalAlpha = 1;
        for (var r = 0; r < 3; r++) { var q = c01((land - r * 110) / 950); if (q > 0 && q < 1) { x.globalAlpha = (1 - q) * .9; x.strokeStyle = [C.white, col, C.gold][r]; x.lineWidth = (1 - q) * 16; x.beginPath(); x.arc(cx, Y, 110 + out3(q) * 270, 0, TAU); x.stroke(); } } x.globalAlpha = 1; confetti(21, cx, Y, land, 40, { r: 380, g: 60, fade: 1300, faces: faces.slice(1, 6) }); }
      if (!(o && o.noHero)) { var yaw = (1 - e) * TAU * 3.5, spd = (1 - p) * 3; if (p < 1 && spd > .5) for (var k = 3; k > 0; k--) { x.globalAlpha = .2; var ek = 1 - Math.pow(1 - c01(p - k * .014), 3.2); flip(card(hero), back(col), cx, lerp(H + 200, Y, out5(p * 1.25)), lerp(.25, HS, ek), (1 - ek) * -.5, (1 - ek) * TAU * 3.5); } x.globalAlpha = 1;
        flip(card(hero), back(col), cx, lerp(H + 200, Y, out5(p * 1.25)) + (land > 0 ? Math.sin(land / 800) * 5 : 0), lerp(.25, HS, e) * pulse, (1 - e) * -.5, p < 1 ? yaw : Math.sin(land / 900) * .3, land > 0 ? (land % 2600) / 1100 - .1 : null); }
      if (o && o.noHero) return;
      wave('Your top pass', cx, c3 - 266, 34, '#fff', t - 300, { al: 'c' }); wave(hero.name, cx, c3 + 156, 38, '#fff', land - 60, { al: 'c', max: W - 44, st: 34 });
      odo(hero.earned, cx, c3 + 222, 62, C.gold, land - 350, { al: 'c', dur: 1500, max: W - 80 }); x.globalAlpha = c01((land - 900) / 400); pct = Math.round(hero.earned / Math.max(1, J.total) * 100); text(pct ? 'rax, ' + pct + '% of your season' : 'rax this season', cx, c3 + 254, 16.5, '#fff', 'c', 1); x.globalAlpha = 1; } });

    /* 4. That card shrinks into the first place of the top 5; the rest are dealt in. */
    if (top.length > 2) { var n5 = top.length, rh = Math.min(98, (H - 250) / n5), y5 = cy - rh * n5 / 2 + rh / 2 + 34;
      add({ ms: 6400, k: C.ink, tr: 'match', say: 'Your top ' + n5 + ': ' + top.map(function (c, i) { return (i + 1) + ', ' + c.name + ', ' + fmt(c.earned); }).join('. ') + '.', bg: function () { return C.gold; }, draw: function (t) {
        wave('Your top ' + n5, 24, y5 - rh / 2 - 24, 44, C.ink, t - 500);
        for (var i = n5 - 1; i >= 0; i--) { var c = top[i], Y = y5 + i * rh, d = 520 + (n5 - 1 - i) * 170, q = i ? spr((t - d) / 900) : 1, X = i ? lerp(W + 260, 0, q) : 0, vis = i ? t > d : t > 640, mv = i && t - d < 230 && t > d; if (!vis) continue;
          for (var k = mv ? 2 : 0; k >= 0; k--) { x.save(); x.globalAlpha = k ? .22 : i ? 1 : c01((t - 640) / 260); x.translate(X + k * 34, Y); if (i) x.rotate((1 - q) * .3); x.fillStyle = i ? 'rgba(13,10,28,.09)' : C.ink; rr(16, -rh / 2 + 4, W - 32, rh - 8, 20); x.fill(); var tc = i ? C.ink : '#fff';
            var fs = Math.min(76, rh - 20); if (i) put(faceTile(c), 74 + fs / 2, 0, fs / 120, 0, 0); text(i + 1, 46, 13, 38, i ? C.ink : C.gold, 'c'); var nx = 74 + fs + 13, rw = width(fmt(c.earned), 21), mw = W - 32 - nx - rw - 22, P = two(c.name, 20, mw), y0 = P.length > 1 ? -9 : 0; P.forEach(function (l, j) { text(l, nx, y0 + j * 20, 20, tc, 'l', 0, mw); }); x.globalAlpha *= .72; text(c.sport + (c.team ? ' team' : ''), nx, y0 + P.length * 20 + 1, 14, tc, 'l', 1); x.globalAlpha /= .72; odo(c.earned, W - 32, 8, 21, tc, t - d - 250, { al: 'r', dur: 900 }); x.restore(); } }
        // The card from the last shot, on its way to first place.
        var p = io((t - 60) / 760), fs0 = Math.min(76, rh - 20), X0 = lerp(cx, 74 + fs0 / 2, p), Y0 = lerp(c3 + HY, y5, p) - Math.sin(p * Math.PI) * 46; if (p < 1) put(card(hero), X0, Y0, lerp(HS, fs0 / CW * .9, p), Math.sin(p * Math.PI) * -.5, 0, null, 1 - c01((p - .86) / .14)); if (p > .8) put(faceTile(hero), 74 + fs0 / 2, lerp(Y0, y5, c01((p - .8) / .2)), fs0 / 120 * (t < 1300 ? spr((t - 640) / 640) : 1), 0, 0, (t - 3300) / 800); } }); }

    /* 5. A wall of tiles, one for each sport. */
    if (sp.length > 2) { var M = sp.slice(0, 7), headH = 158, gap = 7, body = H - headH - 34, one = M.length % 2 === 1, rowsN = Math.ceil((M.length - (one ? 1 : 0)) / 2) + (one ? 1 : 0), th = Math.min(178, (body - gap * (rowsN - 1)) / rowsN), RC = [];
      M.forEach(function (s, i) { var w2 = (W - 32 - gap) / 2, k = one ? i - 1 : i; RC.push(one && !i ? [16, 0, W - 32, th] : [16 + (k % 2) * (w2 + gap), (Math.floor(k / 2) + (one ? 1 : 0)) * (th + gap), w2, th]); }); var y7 = headH + (body - (rowsN * th + (rowsN - 1) * gap)) / 2;
      add({ ms: 6400, k: C.white, tr: 'stripes', say: 'Your best pass in every sport: ' + M.map(function (s) { return s.sport + ', ' + s.best.name; }).join('; ') + '.', bg: function () { return C.ink; }, draw: function (t) {
        wave('Your best', 20, y7 - 58, 38, C.white, t - 200); wave('in every sport', 20, y7 - 18, 38, C.pink, t - 360);
        M.forEach(function (s, i) { var r = RC[i], b = s.best, d = 420 + i * 150, p = (t - d) / 760, q = spr(p); if (p <= 0) return; var from = [[-1, 0], [1, 0], [0, 1], [1, 0], [-1, 0], [0, 1], [1, 0]][i], col = RAMP[i % RAMP.length], X = r[0] + from[0] * (1 - q) * W, Y = y7 + r[1] + from[1] * (1 - q) * H * .6, lc = col === C.gold || col === C.green || col === C.orange ? C.ink : '#fff';
          x.save(); if (p < .2) x.globalAlpha = .8; rr(X, Y, r[2], r[3], 20); x.clip(); x.fillStyle = col; x.fillRect(X, Y, r[2], r[3]); x.globalAlpha = .2; x.fillStyle = '#fff'; var wv = (t / 30 + i * 60) % 420 - 120; x.save(); x.translate(X + wv, Y); x.transform(1, 0, -.5, 1, 0, 0); x.fillRect(0, 0, 46, r[3]); x.restore(); x.globalAlpha = 1;
          var fp = spr((t - d - 260) / 900), fw = Math.min(r[3] * .98, r[2] * .72), bob = Math.sin(t / 850 + i) * 3; if (IMG[key(b)]) { x.save(); drawFace(b, X + r[2] - fw + 10 - bob, Y + r[3] - fw + (1 - fp) * fw - 1 + bob * .5, fw, fw, { bottom: 1 }); x.restore(); } else { x.globalAlpha = .28; text(b.team && b.tm ? b.tm : ini(b.name), X + r[2] - 12, Y + r[3] * .62 + (1 - fp) * fw, r[3] * .46, lc, 'r', 0, r[2] * .5); x.globalAlpha = 1; }
          var G = x.createLinearGradient(0, Y + r[3] * .5, 0, Y + r[3]); G.addColorStop(0, hexA(col, 0)); G.addColorStop(.5, hexA(col, .86)); G.addColorStop(1, col); x.fillStyle = G; x.fillRect(X, Y + r[3] * .5, r[2], r[3] * .5);
          text(s.sport, X + 14, Y + 32, 25, lc); var nw = r[2] - 28, one1 = fit(b.name, 16.5, nw); text(b.name, X + 14, Y + r[3] - 32, one1, lc, 'l');  odo(b.earned, X + 14, Y + r[3] - 12, 18, lc, t - d - 400, { dur: 900 }); x.restore(); }); } }); }
    function hexA(h, a) { var v = parseInt(h.slice(1), 16); return 'rgba(' + (v >> 16) + ',' + (v >> 8 & 255) + ',' + (v & 255) + ',' + a + ')'; }

    /* 6. OTD: every day of the year is a seat. The camera starts on today and pulls back while the year fills in. */
    var otd = J.otd; if (otd && otd.days && otd.days.length > 300) { var D = otd.days, nD = D.length, mxD = Math.max.apply(null, D), best = D.indexOf(mxD), DOTS = seats(nD), srt = D.filter(Boolean).sort(function (a, b) { return a - b; }), rank = function (v) { var a = 0, b = srt.length; while (a < b) { var m = a + b >> 1; if (srt[m] < v) a = m + 1; else b = m; } return a / Math.max(1, srt.length - 1); };
      var DC = D.map(function (v) { if (!v) return null; var r = rank(v); return r < .5 ? mix('#4b35e6', C.pink, r * 2) : mix(C.pink, C.gold, (r - .5) * 2); }), now = new Date(), today = cl(Math.round((Date.UTC(2024, now.getMonth(), now.getDate()) - Date.UTC(2024, 0, 1)) / 864e5), 0, nD - 1), bm = (otd.months || []).reduce(function (a, m) { return !a || m.rax > a.rax ? m : a; }, null), dayN = function (i) { var d = new Date(Date.UTC(2024, 0, 1 + i)); return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }); };
      add({ ms: 8600, k: C.white, tr: 'zoom', focus: function () { return [cx + DOTS[today][0], cy - 26 + DOTS[today][1]]; }, say: 'Your OTD is worth about ' + fmt(otd.year) + ' rax over the next 12 months. Best day ' + dayN(best) + '.', bg: function () { return C.night; }, draw: function (t) {
        var z = 1 + 13 * Math.pow(1 - io3((t - 250) / 1900), 2), rot = (1 - io3((t - 250) / 2300)) * -.55, f = DOTS[today], oy = cy - 26, k = 1 - io3((t - 250) / 1900), fill = out3((t - 1300) / 3000) * (nD + 15), bp = c01((t - 4700) / 500);
        glow(cx, oy, 300, C.indigo, .42);
        x.save(); x.translate(cx, oy); x.scale(z, z); x.rotate(rot); x.translate(-f[0] * k, -f[1] * k);
        for (var i = 0; i < nD; i++) { var p = DOTS[i], since = fill - i, on = since > 0, r = 4.1; if (on && DC[i]) { var pop = since < 14 ? 1 + (1 - since / 14) * 1.1 : 1, dim = bp && i !== best ? 1 - bp * .5 : 1; x.globalAlpha = dim; x.fillStyle = since < 7 ? '#fff' : DC[i]; x.beginPath(); x.arc(p[0], p[1], r * pop, 0, TAU); x.fill(); } else { x.globalAlpha = i === today && t < 1600 ? 1 : .26; x.fillStyle = i === today && t < 1600 ? C.gold : '#8d86d8'; x.beginPath(); x.arc(p[0], p[1], on ? r * .55 : r * .82, 0, TAU); x.fill(); } }
        x.globalAlpha = 1; if (bp) { var b = DOTS[best], pu = (t % 1100) / 1100; disc(b[0], b[1], 7.5 * spr(bp), C.gold); x.globalAlpha = 1 - pu; x.strokeStyle = C.gold; x.lineWidth = 2.5; x.beginPath(); x.arc(b[0], b[1], 9 + pu * 22, 0, TAU); x.stroke(); x.globalAlpha = 1; } x.restore();
        x.globalAlpha = c01((t - 1500) / 500); text('Your OTD is worth', cx, oy - 46, 18, '#fff', 'c', 0, 196); x.globalAlpha = 1; odo(otd.year, cx, oy + 14, 58, '#fff', t - 1600, { al: 'c', dur: 3000, max: 204 }); x.globalAlpha = c01((t - 1900) / 500); text('rax over 12 months', cx, oy + 44, 15, '#fff', 'c', 1); x.globalAlpha = 1;
        wave('Best day: ' + dayN(best), cx, oy + 296, 26, C.gold, t - 4800, { al: 'c', max: W - 40, st: 16 }); x.globalAlpha = c01((t - 5600) / 500); text(fmt(mxD) + ' rax that day.' + (bm ? ' Best month: ' + (MON[bm.month] || bm.month) + '.' : ''), cx, oy + 324, 15.5, '#fff', 'c', 1, W - 40);
        text(otd.emptyDays ? pl(otd.emptyDays, 'day') + ' a year still ' + (otd.emptyDays === 1 ? 'has' : 'have') + ' no claim' : 'Every day of the year has a claim', cx, oy + 347, 15.5, '#bdb6ff', 'c', 1); x.globalAlpha = 1; } }); }
    function seats(n) { var a = [], rings = 6, hw = 118, r0 = 118, i, k; for (k = 0; k < rings; k++) { var R = r0 + k * 11.2, st = 76, per = TAU * R + st * 4, c = Math.floor(per / 11.6); for (i = 0; i < c; i++) { var s = i / c * per, X, Y; // clockwise from the top middle, around a tall track
          var half = Math.PI * R / 2; if (s < half) { var q = s / R; X = Math.sin(q) * R; Y = -st - Math.cos(q) * R; } else if (s < half + st * 2) { X = R; Y = -st + (s - half); } else if (s < half * 3 + st * 2) { q = (s - half - st * 2) / R; X = Math.cos(q) * R; Y = st + Math.sin(q) * R; } else if (s < half * 3 + st * 4) { X = -R; Y = st - (s - half * 3 - st * 2); } else { q = (s - half * 3 - st * 4) / R; X = -Math.cos(q) * R; Y = -st - Math.sin(q) * R; } a.push([X, Y, s / per, k]); } }
      a.sort(function (p, q) { return p[2] - q[2] || p[3] - q[3]; }); if (a.length > n) { var b = [], step = a.length / n; for (i = 0; i < n; i++) b.push(a[Math.floor(i * step)]); a = b; } while (a.length < n) a.push(a[a.length - 1]); return a.map(function (p) { return [p[0] * .96, p[1] * .96]; }); }

    /* 7. Swaps: packs stream past like tickets, two of them change hands. */
    var sw = J.swaps || {}; if (sw.n > 0 || sw.s160 > 0) add({ ms: 6200, k: C.ink, tr: 'rings', say: 'You made ' + pl(sw.n, 'swap') + ' on Rax Academy' + (sw.s160 ? ' and ' + pl(sw.s160, '160') : '') + '.', bg: function () { return C.paper; }, draw: function (t) {
      var trav = function (tt) { return 2300 * out3(tt / 2600) + tt * .03; }, F = faces.length ? faces : top; for (var c = 0; c < 5; c++) { var X = cx + (c - 2) * 92, dir = c % 2 ? 1 : -1, off = trav(t) * (.7 + (c * 37 % 10) / 22), v = (trav(t) - trav(t - 16)) * .8; for (var r = -1; r < 8; r++) { var span = 8 * 134, yy = ((r * 134 + dir * off + c * 61) % span + span) % span - 134, ci = (r + 1) * 5 + c, f = F[ci % F.length], sh = ci % 3 ? back(RAMP[ci % RAMP.length]) : card(f), gh = v > 12 ? 3 : 1; for (var k = 0; k < gh; k++) put(sh, X, yy - dir * k * v * .55, .34, (c - 2) * .035, 0, null, gh > 1 ? .4 : 1); } }
      var G = x.createLinearGradient(0, 0, 0, 104); G.addColorStop(0, 'rgba(245,242,234,1)'); G.addColorStop(.62, 'rgba(245,242,234,.95)'); G.addColorStop(1, 'rgba(245,242,234,0)'); x.globalAlpha = c01((t - 200) / 500); x.fillStyle = G; x.fillRect(-20, -20, W + 40, 124);
      G = x.createLinearGradient(0, cy - 270, 0, cy + 280); G.addColorStop(0, 'rgba(245,242,234,0)'); G.addColorStop(.2, 'rgba(245,242,234,.98)'); G.addColorStop(.87, 'rgba(245,242,234,.98)'); G.addColorStop(1, 'rgba(245,242,234,0)'); x.globalAlpha = c01((t - 200) / 500); x.fillStyle = G; x.fillRect(-20, cy - 270, W + 40, 550); x.globalAlpha = 1;
      var q = io3((t - 900) / 900) + io3((t - 2600) / 900), a = q * Math.PI, en = spr((t - 250) / 900), A = back(C.indigo), B = back(C.pink), pa = [cx - Math.cos(a) * 62, cy - 108 - Math.sin(a) * 26], pb = [cx + Math.cos(a) * 62, cy - 108 + Math.sin(a) * 26], ds = Math.sin(a) * .06, dr = function (s, p, r, z) { put(s, p[0], p[1] - (1 - en) * 300, (.44 + z) * en, r, Math.sin(a * 2) * .5, (t - 3700) / 800); }; if (Math.sin(a) > 0) { dr(A, pa, -.1, -ds); dr(B, pb, .1, ds); } else { dr(B, pb, .1, ds); dr(A, pa, -.1, -ds); }
      wave('You made', cx, cy + 22, 30, C.ink, t - 500, { al: 'c' }); odo(sw.n || sw.s160, cx, cy + 116, 104, C.indigo, t - 700, { al: 'c', dur: 2100, max: W - 60 }); wave((sw.n ? (sw.n === 1 ? 'swap' : 'swaps') : (sw.s160 === 1 ? '160' : '160s')) + ' on Rax Academy', cx, cy + 152, 25, C.ink, t - 1100, { al: 'c', max: W - 44, st: 18 });
      x.globalAlpha = c01((t - 2900) / 500); if (sw.n && sw.s160) text('plus ' + pl(sw.s160, '160'), cx, cy + 180, 16.5, C.ink, 'c', 1); if (sw.site > sw.n) text('Members have made ' + fmt(sw.site) + ' here in all', cx, cy + (sw.n && sw.s160 ? 203 : 182), 15.5, C.ink, 'c', 1, W - 50); x.globalAlpha = 1; } });

    /* 8. Days on the site: a calendar that flips over, and a line through your longest run. */
    var dy = J.days; if (dy && dy.n) { var days = [], on = {}, e = new Date(dy.today + 'T12:00:00Z'), d0 = new Date((dy.since || dy.on[0]) + 'T12:00:00Z'); dy.on.forEach(function (d) { on[d] = 1; }); for (; d0 <= e; d0 = new Date(+d0 + 864e5)) days.push(d0.toISOString().slice(0, 10)); days = days.slice(-70);
      var run = [], bestR = []; days.forEach(function (d, i) { if (on[d]) { run.push(i); if (run.length > bestR.length) bestR = run.slice(); } else run = []; }); var showRun = bestR.length === dy.streak && bestR.length > 1, cols = Math.min(7, days.length), ts = Math.min(44, (H - 430) / Math.ceil(days.length / cols)), gw = Math.min(W - 48, ts * 1.12 * cols), stp = gw / cols, gx = cx - gw / 2, gy = cy - 24, sth = ts + 3;
      add({ ms: 6800, k: C.ink, tr: 'stripes', say: 'You were on the site ' + pl(dy.n, 'day') + '. Longest run ' + pl(dy.streak, 'day') + ' in a row.', bg: function () { return C.pink; }, draw: function (t) {
        var tall = Math.ceil(days.length / cols) * sth, Y0 = cy - (tall + 206) / 2 + 30; wave('You showed up', cx, Y0 + 14, 38, C.ink, t - 200, { al: 'c' }); odo(dy.n, cx, Y0 + 112, 100, '#fff', t - 500, { al: 'c', dur: 1900 }); wave(dy.n === 1 ? 'day' : 'days', cx, Y0 + 146, 28, C.ink, t - 900, { al: 'c' }); var Y1 = Y0 + 172;
        days.forEach(function (d, i) { var c = i % cols, r = Math.floor(i / cols), p = c01((t - 900 - (c + r) * 85) / 520), q = io3(p), X = gx + c * stp + stp / 2, Y = Y1 + r * sth + ts / 2, w = Math.min(stp - 5, ts * 1.1), h = (ts - 3) * Math.abs(Math.cos(q * Math.PI)), yes = q > .5 && on[d]; x.globalAlpha = yes ? 1 : .2; x.fillStyle = yes ? C.ink : '#fff'; if (q <= .5) x.globalAlpha = .3; rr(X - w / 2, Y - h / 2, w, Math.max(1, h), 8); x.fill(); if (yes && h > ts * .6) { x.globalAlpha = 1; text(Number(d.slice(8)), X, Y + 5, 14, C.pink, 'c'); } }); x.globalAlpha = 1;
        if (showRun) { var lp = io3((t - 3300) / 1300) * (bestR.length - 1); if (t > 3300) { x.strokeStyle = C.gold; x.lineWidth = 6; x.lineCap = x.lineJoin = 'round'; var P = function (i) { return [gx + (i % cols) * stp + stp / 2, Y1 + Math.floor(i / cols) * sth + ts / 2 + ts * .33]; }; for (var k = 0; k < bestR.length - 1; k++) { if (lp <= k) break; var a = P(bestR[k]), b = P(bestR[k + 1]), f = c01(lp - k), hop = b[1] > a[1] + 2; if (hop) { continue; } x.beginPath(); x.moveTo(a[0] - 9, a[1]); x.lineTo(lerp(a[0], b[0], f) + 9, a[1]); x.stroke(); } } }
        x.globalAlpha = c01((t - 3700) / 500); text('Longest run: ' + pl(dy.streak, 'day') + ' in a row', cx, Y1 + tall + 26, 17, C.ink, 'c', 1); text('Counted since ' + new Date(days[0] + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }), cx, Y1 + tall + 48, 14, C.ink, 'c', 1); x.globalAlpha = 1; } }); }

    /* 9. The end: everything you own rains down behind your card. The buttons are the page's. */
    add({ ms: 0, k: C.white, tr: 'rings', end: true, say: 'That is a wrap. Share or save your card.', bg: function () { return C.indigo; }, draw: function (t) {
      glow(cx, cy - 60, 380, C.pink, .35); var F = faces.length ? faces : top, R = rnd(77); for (var i = 0; i < 26; i++) { var u = R(), v = .6 + R() * .8, z = R(), X = u * (W + 60) - 30 + Math.sin(t / 1300 + i) * 16, span = H + 260, Y = ((R() * span + t * .055 * v + (1 - out3(t / 1500)) * -700) % span + span) % span - 130, f = F[i % F.length]; x.globalAlpha = (.5 + z * .4) * (Y < Math.max(100, cy - 300) + 60 ? .35 : 1); flip(card(f), back(colOf(f)), X, Y, .16 + z * .2, Math.sin(t / 1700 + i * 2) * .7 + i, t / 900 * v + i, null); } x.globalAlpha = 1;
      confetti(90, cx, cy - 60, t - 200, 60, { r: 420, g: 3 }); x.fillStyle = 'rgba(40,24,150,.34)'; x.fillRect(-20, -20, W + 40, H + 40);
      wave("That's a wrap", cx, Math.max(100, cy - 300), 40, '#fff', t - 350, { al: 'c', max: W - 40, st: 40 }); scribble(cx + width("That's a wrap", 40) / 2 - width('wrap', 40), Math.max(100, cy - 300) + 17, width('wrap', 40), C.gold, (t - 1300) / 700);
      if (!cv._poster) { cv._poster = document.createElement('canvas'); cv._poster.width = 1080; cv._poster.height = 1600; poster(cv._poster); } var top0 = Math.max(100, cy - 300) + 40, ph = Math.min(H - top0 - 168 / u0 - 14, 452), pw = ph * 1080 / 1600, q = spr((t - 600) / 1100), Yp = lerp(H + ph, top0 + ph / 2, q); x.save(); x.translate(cx, Yp); x.rotate((1 - q) * .5 + Math.sin(t / 1400) * .008); x.shadowColor = 'rgba(5,2,30,.55)'; x.shadowBlur = 40 * U; x.shadowOffsetY = 18 * U; rr(-pw / 2, -ph / 2, pw, ph, 16); x.fillStyle = C.ink; x.fill(); x.shadowColor = 'transparent'; x.clip(); x.drawImage(cv._poster, -pw / 2, -ph / 2, pw, ph); var sh = (t % 4200) / 1300 - .3; if (sh < 1.3) { var gx2 = lerp(-pw, pw, sh), G = x.createLinearGradient(gx2 - 70, -60, gx2 + 70, 60); G.addColorStop(0, 'rgba(255,255,255,0)'); G.addColorStop(.5, 'rgba(255,255,255,.28)'); G.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = G; x.fillRect(-pw / 2, -ph / 2, pw, ph); } x.restore(); } });

    /* ---- the picture to share (1080 x 1600) ---- */
    function poster(c) { var o = x, oW = W; x = c.getContext('2d'); var P = 72, w = 1080; x.fillStyle = C.indigo; x.fillRect(0, 0, w, 1600); glow(540, 420, 620, C.pink, .5);
      text('Rax Wrapped', P, 122, 58, '#fff'); text('@' + J.name, w - P, 118, 36, '#fff', 'r', 1, 400);
      var F = [top[1], top[2], top[0]].filter(Boolean), to = F.length === 3 ? [[-262, 28, -.17, 1.24], [262, 28, .17, 1.24], [0, 0, 0, 1.5]] : F.length === 2 ? [[-170, 10, -.1, 1.35], [170, 0, .08, 1.45]] : [[0, 0, 0, 1.55]]; F.forEach(function (f, i) { put(card(f), 540 + to[i][0], 436 + to[i][1], to[i][3], to[i][2], 0); });
      x.fillStyle = C.paper; x.beginPath(); x.moveTo(0, 1600); x.lineTo(0, 742); for (var i = 0; i <= 20; i++) x.lineTo(i * w / 20, 742 + (i % 2 ? 30 : 0)); x.lineTo(w, 1600); x.fill();
      text(fmt(J.total), P - 6, 966, 190, C.indigo, 'l', 0, w - P * 2); text('rax this season', P, 1030, 46, C.ink); var y = 1112;
      top.slice(0, 5).forEach(function (f, i) { var vw = text(fmt(f.earned), w - P, y, 36, C.ink, 'r'), nw = text(f.name, P + 52, y, 36, C.ink, 'l', 0, w - P * 2 - vw - 190); text(i + 1, P, y, 36, C.indigo); text(f.sport, P + 52 + nw + 16, y, 27, '#6b6680', 'l', 1); y += 54; });
      x.fillStyle = C.ink; x.beginPath(); x.moveTo(0, 1600); x.lineTo(0, 1372); for (i = 0; i <= 20; i++) x.lineTo(i * w / 20, 1372 + (i % 2 ? 26 : 0)); x.lineTo(w, 1600); x.fill(); var q = []; if (sp[0]) q.push([sp[0].sport, 'top sport']); if (otd) q.push([fmt(otd.year), 'OTD rax a year']); if (sw.n) q.push([fmt(sw.n), sw.n === 1 ? 'swap' : 'swaps']); if (dy) q.push([fmt(dy.n), dy.n === 1 ? 'day on the site' : 'days on the site']);
      var cw = (w - P * 2) / Math.max(1, q.length); q.forEach(function (a, k) { text(a[0], P + k * cw, 1476, 54, [C.gold, C.pink, '#8fb6ff', '#6fe0a4'][k], 'l', 0, cw - 44); text(a[1], P + k * cw, 1512, 25, '#fff', 'l', 1, cw - 20); }); text('raxacademy.app', P, 1568, 27, '#fff'); text('Fan site, not affiliated with Real Sports', w - P, 1566, 22, '#a39dc4', 'r', 1); x = o; }

    /* ---- one frame ---- */
    function scene(i, t, o) { var s = S[i], k = s.ms || 9000; x.save(); bgFill(s.bg()); var z = 1 + .028 * c01(t / k); x.translate(cx, cy); x.scale(z, z); x.translate(-cx, -cy); s.draw(t, o); x.restore(); }
    var TRMS = { rings: 760, stripes: 700, match: 620, zoom: 620, rip: 1 };
    /* st = { i, t, from, ft, tr } : scene i at time t; while tr (ms since the cut) is under the transition's length the old scene
       (from, at ft) is still partly there. Going back always uses the stripes. */
    function draw(st) { x = g; g.setTransform(U, 0, 0, U, 0, 0); g.globalAlpha = 1; var s = S[st.i], kind = st.back ? 'stripes' : s.tr, len = TRMS[kind] || 0; if (st.from == null || st.tr >= len) { scene(st.i, st.t); return; }
      var p = c01(st.tr / len), R = Math.hypot(W, H) / 2 + 30; 
      if (kind === 'rings') { scene(st.from, st.ft); [[0, C.gold], [.1, C.pink], [.2, C.blue]].forEach(function (r) { disc(cx, cy, io3((p - r[0]) / .74) * (R + 40), r[1]); }); g.save(); g.beginPath(); g.arc(cx, cy, Math.max(.01, io3((p - .28) / .72) * R), 0, TAU); g.clip(); scene(st.i, st.t); g.restore(); }
      else if (kind === 'stripes') { scene(st.from, st.ft); var band = function (q, fn) { var Y = lerp(H + 190, -190, io3(q)), d = st.back ? -1 : 1; g.beginPath(); g.moveTo(-10, Y + 85 * d); g.lineTo(W + 10, Y - 85 * d); g.lineTo(W + 10, H + 400); g.lineTo(-10, H + 400); g.closePath(); fn(); }; [[0, C.gold], [.1, C.pink], [.2, C.blue]].forEach(function (r) { band((p - r[0]) / .72, function () { g.fillStyle = r[1]; g.fill(); }); }); g.save(); band((p - .28) / .72, function () { g.clip(); }); scene(st.i, st.t); g.restore(); }
      else if (kind === 'match') { scene(st.from, st.ft, { noHero: 1 }); disc(cx, c3 + HY, io3(p) * (R + 120), s.bg()); g.save(); s.draw(st.t); g.restore(); }
      else if (kind === 'zoom') { scene(st.i, st.t); var r2 = lerp(R, 0, io3(p)); if (r2 > .5) { g.save(); g.beginPath(); g.arc(cx, cy - 26, r2, 0, TAU); g.clip(); var z = lerp(1, .35, io3(p)); g.translate(cx, cy - 26); g.scale(z, z); g.rotate(io3(p) * .5); g.translate(-cx, -(cy - 26)); scene(st.from, st.ft); g.restore(); g.strokeStyle = C.gold; g.lineWidth = 7 * (1 - p * .4); g.beginPath(); g.arc(cx, cy - 26, r2, 0, TAU); g.stroke(); } }
      else scene(st.i, st.t); }

    /* ---- photos: Real's own headshots, by the key on the member's passes. No photo = initials on the rarity color. ---- */
    function load(done) { var all = {}, L = top.concat(sp.map(function (s) { return s.best; }), J.more || []); L.forEach(function (c) { if (c && !c.team) all[key(c)] = c; }); var K = Object.keys(all), left = K.length, fin = false, end = function () { if (!fin) { fin = true; SPR = {}; done(); } }; if (!left) return end(); setTimeout(end, opt.wait || 5000);
      K.forEach(function (k) { var c = all[k], U2 = (opt.urls ? opt.urls(c) : []).filter(Boolean), n = 0, next = function () { if (n >= U2.length) { if (!--left) end(); return; } var im = new Image(); im.crossOrigin = 'anonymous'; im.onload = function () { if (im.naturalWidth > 4) { IMG[k] = im; if (fin) { SPR = {}; cv._poster = null; } if (!--left) end(); } else { n++; next(); } }; im.onerror = function () { n++; next(); }; im.src = U2[n]; }; next(); }); }
    return { scenes: S, draw: draw, poster: poster, load: load, TRMS: TRMS, faces: function () { return Object.keys(IMG).length; }, size: function () { return [W, H]; } };

  }
  // Layout depends on the stage's shape, so a film is made for a size: units are 390 wide (or as wide as the shape needs).
  window.RBFilm = { make: make, C: C };
})();
