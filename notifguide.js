/* "How to set up notifications" (Dennis, 2026-12-21): a drawn phone with the thing to tap ringed, for the Notifications page. It
   used to live in the giveaway survey's script; the survey is gone (2026-12-30). */
(function () {
  if (window.RBGuide) return;
  var CSS = '.rbsv-bg{position:fixed;inset:0;z-index:2147483000;background:rgba(5,8,14,.62);display:flex;align-items:center;justify-content:center;padding:16px;-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}'
    + '.rbsv{width:100%;max-width:380px;max-height:calc(100vh - 32px);overflow:auto;background:#1b2231;color:#eceae4;border:1px solid #2f3a50;border-radius:18px;padding:18px 18px 16px;box-shadow:0 18px 50px rgba(0,0,0,.5);font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}'
    + '.rbsv.big{max-width:440px}'
    + '.rbsv .st{font-size:11.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#8f9ab0;margin:0 0 6px}'
    + '.rbsv h2{font-size:19px;line-height:1.3;margin:0 0 12px;font-weight:850}'
    + '.rbsv .prz{color:#f2c94c}'
    + '.rbsv label{display:block;font-size:12.5px;font-weight:700;color:#9aa3b5;margin:10px 0 4px}'
    + '.rbsv select,.rbsv input,.rbsv textarea{width:100%;box-sizing:border-box;font:inherit;font-size:16px;color:#eceae4;background:#242d40;border:1px solid #34405a;border-radius:12px;padding:10px 12px}'
    + '.rbsv select{appearance:none;-webkit-appearance:none;background-image:linear-gradient(45deg,transparent 50%,#9aa3b5 50%),linear-gradient(135deg,#9aa3b5 50%,transparent 50%);background-position:calc(100% - 18px) 50%,calc(100% - 13px) 50%;background-size:5px 5px;background-repeat:no-repeat;padding-right:34px}'
    + '.rbsv input.oth{margin-top:6px}'
    + '.rbsv textarea{min-height:110px;resize:vertical}'
    + '.rbsv .btns{display:flex;flex-direction:column;gap:8px;margin-top:16px}'
    + '.rbsv button{font:inherit;font-weight:800;font-size:15px;border-radius:999px;padding:11px 14px;cursor:pointer;border:1px solid transparent}'
    + '.rbsv .go{background:#2ec4b6;color:#0d1a1f}'
    + '.rbsv .go:disabled{background:#2b3547;color:#6e7891;cursor:default}'
    + '.rbsv .no{background:none;border-color:#34405a;color:#c9cfdb}'
    + '.rbsv .fine{font-size:12px;color:#8f9ab0;margin:6px 0 0;text-align:center}'
    + '.rbsv .opt{display:flex;gap:10px;align-items:flex-start;border:1px solid #34405a;border-radius:14px;padding:12px;margin:8px 0;cursor:pointer;background:#222a3b}'
    + '.rbsv .opt input{width:auto;margin:3px 0 0;accent-color:#2ec4b6}'
    + '.rbsv .opt b{display:block}'
    + '.rbsv .opt small{color:#9aa3b5}'
    + '.rbsv .opt.on{border-color:#2ec4b6;background:#1f3236}'
    + '.rbsv .err{color:#ef6b6b;font-size:13px;margin:8px 0 0}'
    + '.rbsv .pv{background:#f2c94c;color:#141925;font-size:11.5px;font-weight:800;border-radius:999px;padding:2px 9px;display:inline-block;margin-bottom:8px}'
    + '.rbsv .dots{display:flex;gap:5px;margin:0 0 10px}.rbsv .dots i{flex:1;height:4px;border-radius:4px;background:#2f3a50}.rbsv .dots i.on{background:#2ec4b6}';

  CSS += '.rbsv .yn{display:flex;gap:8px;margin-top:12px}.rbsv .yn button{flex:1}'
    + '.rbsv .say{background:#222a3b;border:1px solid #34405a;border-radius:14px;padding:12px;margin:10px 0 0;color:#dfe3ea}'
    + '.rbsv .say b{color:#2ec4b6}'
    + '.rbsv .tut{margin:6px 0 0}'
    + '.rbsv .tut .cap{font-weight:800;font-size:16px;margin:10px 0 2px}'
    + '.rbsv .tut .sub{color:#9aa3b5;font-size:13px;margin:0}'
    + '.rbsv .tut .sn{font-size:11.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#f2c94c}'
    + '.rbsv .ph{position:relative;height:200px;border-radius:16px;background:#f3f4f7;color:#1c1c1e;overflow:hidden;border:3px solid #0b0f17;box-shadow:inset 0 0 0 1px #d0d3da;font-size:13px}'
    + '.rbsv .ph .pg{position:absolute;inset:10px 12px 60px}.rbsv .ph .pg i{display:block;height:9px;border-radius:5px;background:#dcdfe6;margin:0 0 9px}'
    + '.rbsv .ph .pg i:nth-child(2){width:70%}.rbsv .ph .pg i:nth-child(3){width:85%}.rbsv .ph .pg i:nth-child(4){width:55%}'
    + '.rbsv .ph .bb{position:absolute;left:8px;right:8px;bottom:8px;height:42px;border-radius:21px;background:#fff;box-shadow:0 2px 8px rgba(0,0,0,.15);display:flex;align-items:center;gap:8px;padding:0 8px}'
    + '.rbsv .ph .bb.top{top:8px;bottom:auto;border-radius:12px}'
    + '.rbsv .ph .url{flex:1;text-align:center;color:#3a3a3c;font-size:13px;background:#eef0f4;border-radius:14px;padding:5px 0}'
    + '.rbsv .ph .ic{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:16px;color:#1c1c1e;flex:none}'
    + '.rbsv .ph .sheet{position:absolute;left:10px;right:10px;bottom:10px;background:#fff;border-radius:14px;box-shadow:0 6px 18px rgba(0,0,0,.18);overflow:hidden}'
    + '.rbsv .ph .sheet.mid{top:auto}'
    + '.rbsv .ph .row{padding:9px 12px;border-top:1px solid #eceef2;display:flex;justify-content:space-between;align-items:center}.rbsv .ph .row:first-child{border-top:0}'
    + '.rbsv .ph .row span{color:#8e8e93}'
    + '.rbsv .ph .apps{display:flex;gap:10px;padding:10px 12px}.rbsv .ph .apps i{width:34px;height:34px;border-radius:9px;background:#dfe2e8;display:block}'
    + '.rbsv .ph .hd{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;font-weight:700;border-bottom:1px solid #eceef2}.rbsv .ph .hd span{color:#007aff;font-weight:600}'
    + '.rbsv .ph .icon{width:46px;height:46px;border-radius:12px;background:#141925;color:#2ec4b6;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:20px}'
    + '.rbsv .ph .home{position:absolute;inset:0;background:linear-gradient(160deg,#3b4a7a,#7a4f8c);display:grid;grid-template-columns:repeat(4,1fr);gap:14px 10px;padding:18px 16px;align-content:start}'
    + '.rbsv .ph .home div{display:flex;flex-direction:column;align-items:center;gap:4px;color:#fff;font-size:10.5px}.rbsv .ph .home div i{width:42px;height:42px;border-radius:11px;background:rgba(255,255,255,.28);display:block}'
    + '.rbsv .ph.dark{background:#141925;color:#e9e7e1;border-color:#0b0f17}'
    + '.rbsv .ph .acts{position:absolute;left:12px;right:12px;top:70px;display:grid;grid-template-columns:repeat(5,1fr);gap:8px}'
    + '.rbsv .ph .acts div{background:#1d2433;border:1px solid #2c3549;border-radius:12px;padding:8px 0;text-align:center;font-size:11px;font-weight:700;color:#9aa3b5}'
    + '.rbsv .hl{position:relative;z-index:2;outline:3px solid #f2c94c;outline-offset:2px;border-radius:10px;animation:rbsvp 1.2s ease-in-out infinite}'
    + '.rbsv .hl::after{content:"Tap";position:absolute;right:-6px;top:-26px;background:#f2c94c;color:#141925;font:800 11px system-ui,sans-serif;padding:2px 7px;border-radius:999px;white-space:nowrap}'
    + '.rbsv .hl.l::after{right:auto;left:-4px}'
    + '.rbsv .ph .row.hl{outline-offset:-3px;border-radius:8px}.rbsv .ph .row.hl::after{right:38px;left:auto;top:50%;transform:translateY(-50%)}'
    + '.rbsv .ph i.cb{display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;background:#3a3a3c;color:#fff;font-style:normal;font-size:18px;margin:0 auto 4px}'
    + '.rbsv .ph .acts{grid-template-columns:repeat(3,1fr)!important;top:48px!important}.rbsv .ph .acts div{padding:8px 0!important;line-height:1.35}'
    + '.rbsv .hl.b::after{top:auto;bottom:-24px}.rbsv .hl.sd::after{right:calc(100% + 8px);top:50%;transform:translateY(-50%)}'
    + '@keyframes rbsvp{0%,100%{box-shadow:0 0 0 0 rgba(242,201,76,.65)}50%{box-shadow:0 0 0 9px rgba(242,201,76,0)}}'
    + '.rbsv{position:relative}.rbsv .x{position:absolute;top:12px;right:12px;width:32px;height:32px;padding:0;border-radius:50%;background:#242d40;border:1px solid #34405a;color:#9aa3b5;font-size:15px;line-height:1}'
    + '.rbsv .red{background:none;border-color:#ef6b6b;color:#ef6b6b}'
    + '.rbsv .ph .dim{position:absolute;inset:0;background:rgba(0,0,0,.28)}';
  var IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var ANDROID = /Android/i.test(navigator.userAgent);
  var STANDALONE = window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  /* Tutorial boxes (Dennis, 2026-12-20: "like tutorial boxes in mobile games"): a drawn phone screen with the thing to tap
     ringed and labelled Tap. iPhone steps match the Notifications page. */
  var PG = '<div class="pg"><i></i><i></i><i></i><i></i></div>';
  var ALERTS = { cap: 'Go to Alerts on the app and activate what you want from there', sub: 'Alerts is on the Rax Academy home page.',
    ph: '<div class="ph dark"><div style="padding:12px 14px 0;font-weight:900;font-size:19px">Rax Academy</div><div class="acts"><div>🪪<br>Your account</div><div>👤<br>Connect</div><div>🚩<br>Report</div><div>💡<br>Request</div><div class="hl b">🔔<br>Alerts</div><div>🎨<br>UI</div></div></div>' };
  var TUT = {
    ios: [
      { cap: 'Tap the puzzle piece on the left of the address bar', sub: 'In Safari. On some iPhones it\u2019s a page icon (\u2261) instead.', ph: '<div class="ph">' + PG + '<div class="bb" style="background:transparent;box-shadow:none;padding:0;gap:6px"><span class="ic" style="background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.15);width:38px;height:38px">\u2039</span><span class="url" style="background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.15);display:flex;align-items:center;gap:6px;padding:8px 10px;text-align:left"><b class="hl" style="font-size:15px;line-height:1">\ud83e\udde9</b><span style="flex:1;text-align:center">raxacademy.app</span>\u21bb</span><span class="ic" style="background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.15);width:38px;height:38px">\u29c9</span></div></div>' },
      { cap: 'Tap Share', ph: '<div class="ph">' + PG + '<div class="dim"></div><div class="sheet" style="bottom:auto;top:14px;left:30px;right:30px"><div class="row hl l">Share <span>\u21e7</span></div><div class="row">Add to Bookmarks <span>\u2610</span></div><div class="row">Add Bookmark to\u2026 <span>\ud83d\udcd6</span></div><div class="row">Downloads <span>\u2b07</span></div></div></div>' },
      { cap: 'Tap View More', ph: '<div class="ph" style="background:#1c1c1e;color:#fff"><div style="display:flex;gap:10px;align-items:center;padding:12px"><span class="icon" style="background:#fff;color:#8e8e93;width:38px;height:38px">\u2316</span><div><b>Rax Academy</b><div style="color:#8e8e93;font-size:12px">raxacademy.app</div></div></div><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;padding:6px 8px;text-align:center;font-size:10.5px;color:#d1d1d6"><div><i class="cb">\u29c9</i>Copy</div><div><i class="cb">\u2610</i>Add to Bookmarks</div><div><i class="cb">\u221e</i>Add to Reading List</div><div><i class="cb hl">\u02c5</i>View More</div></div></div>' },
      { cap: 'Scroll down a little and tap Add to Home Screen', ph: '<div class="ph" style="background:#1c1c1e"><div class="sheet" style="top:10px;bottom:auto;background:#3a3a3c;color:#fff"><div class="row" style="border-color:#48484a">Add to Favorites <span>\u2606</span></div><div class="row" style="border-color:#48484a">Add to Quick Note <span>\u270e</span></div><div class="row" style="border-color:#48484a">Find on Page <span>\u2315</span></div><div class="row hl l" style="border-color:#48484a">Add to Home Screen <span>\u2295</span></div></div></div>' },
      { cap: 'Don\u2019t change anything - just tap Add', ph: '<div class="ph"><div class="hd"><span>Cancel</span>Add to Home Screen<span class="hl b">Add</span></div><div style="display:flex;gap:12px;align-items:center;padding:14px"><div class="icon">R</div><div><b>Rax Academy</b><div style="color:#8e8e93;font-size:12px">raxacademy.app</div></div></div></div>' },
      { cap: 'Open Rax Academy from your Home Screen', sub: 'The app is separate from Safari, so sign in once there.', ph: '<div class="ph"><div class="home"><div><i></i>Photos</div><div><i></i>Maps</div><div><i></i>Real</div><div><i></i>Notes</div><div><i></i>Music</div><div><span class="icon hl l" style="width:42px;height:42px">R</span>Rax Academy</div></div></div>' },
      ALERTS
    ],
    android: [
      { cap: 'Tap the 3 dots at the top right of Chrome', ph: '<div class="ph"><div class="bb top"><span class="url">raxacademy.app</span><span class="ic hl b">⋮</span></div><div class="pg" style="top:62px"><i></i><i></i><i></i><i></i></div></div>' },
      { cap: 'Tap Add to home screen', sub: 'On some phones it says Install app.', ph: '<div class="ph">' + PG + '<div class="sheet" style="left:auto;right:10px;width:72%;bottom:auto;top:10px"><div class="row">New tab</div><div class="row">History</div><div class="row">Downloads</div><div class="row hl l">Add to home screen</div></div></div>' },
      { cap: 'Tap Install', ph: '<div class="ph">' + PG + '<div class="dim"></div><div class="sheet" style="bottom:50px"><div class="row" style="font-weight:700">Install app</div><div class="row"><span class="icon" style="width:36px;height:36px;font-size:16px">R</span><b style="flex:1;margin-left:10px">Rax Academy</b></div><div class="row" style="justify-content:flex-end;gap:18px"><span>Cancel</span><b class="hl sd" style="color:#1a73e8;padding:2px 6px">Install</b></div></div></div>' },
      { cap: 'Open Rax Academy from your home screen', ph: '<div class="ph"><div class="home"><div><i></i>Photos</div><div><i></i>Maps</div><div><i></i>Real</div><div><i></i>Gmail</div><div><i></i>Play</div><div><span class="icon hl l" style="width:42px;height:42px">R</span>Rax Academy</div></div></div>' },
      ALERTS
    ],
    desktop: [{ cap: 'Go to Alerts on the home page and activate what you want', sub: 'On a computer you don\u2019t need the app - notifications work right in the browser.', ph: ALERTS.ph }]
  };
  /* Notifications set-up guide (Dennis, 2026-12-21): the same tutorial boxes, on their own, for the Notifications page.
     In the Home Screen app (or on a computer) it skips the install steps and shows only turning them on. */
  /* Turning them on, in three clear steps (Dennis, 2026-12-21: the one-box version was too messy). */
  var PUSHCARD = function (btn) { return '<div class="ph dark"><div style="position:absolute;inset:0;display:block"><div style="padding:14px 16px 0;font-weight:900;font-size:19px">Notifications</div><div style="margin:12px 16px;padding:14px;border-radius:14px;background:#1d2433;border:1px solid #2c3549"><b style="font-size:13px">Push notifications</b><span style="float:right;font-size:12px;color:#9aa3b5">Off</span><div style="margin-top:14px">' + btn + '</div></div></div></div>'; };
  var TURN_ON = [
    { cap: 'Tap Turn on notifications', sub: 'It\u2019s at the top of the Notifications page (Alerts on Home).',
      ph: PUSHCARD('<span class="hl b" style="display:inline-block;background:#2ec4b6;color:#0d1a1f;font-weight:800;border-radius:999px;padding:9px 16px">Turn on notifications</span>') },
    { cap: 'Tap Allow', sub: 'Your phone asks once. If you tapped Don\u2019t Allow before, turn it on in Settings > Notifications > Rax Academy.',
      ph: '<div class="ph dark"><div class="dim"></div><div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:78%;background:#f3f4f7;color:#1c1c1e;border-radius:14px;text-align:center;overflow:visible"><div style="padding:14px 12px;font-weight:700;font-size:13px">\u201cRax Academy\u201d would like to send you notifications</div><div style="display:flex;border-top:1px solid #d8dbe1"><span style="flex:1;padding:11px 0;color:#007aff">Don\u2019t Allow</span><span style="flex:1;padding:11px 0;border-left:1px solid #d8dbe1"><b class="hl b" style="color:#007aff;padding:2px 8px">Allow</b></span></div></div></div>' },
    { cap: 'Tap Activate on the ones you want', sub: 'Swaps, Boosts, OTD claim... each one starts off - nothing comes until you activate at least one.',
      ph: '<div class="ph dark"><div style="position:absolute;inset:0;display:block"><div style="padding:12px 16px 4px;font-weight:900;font-size:17px">Activate notifications</div>' + ['Swaps', 'Boosts', 'OTD claim'].map(function (n, i) { return '<div style="display:flex;justify-content:space-between;align-items:center;margin:6px 16px;padding:9px 12px;border-radius:12px;background:#1d2433;border:1px solid #2c3549"><b style="font-size:13px">' + n + '</b><span' + (i ? '' : ' class="hl sd"') + ' style="font-size:12px;font-weight:800;border-radius:999px;padding:5px 11px;background:#2ec4b6;color:#0d1a1f">Activate</span></div>'; }).join('') + '</div></div>' }
  ];
  function guide(o) {
    o = o || {};
    if (document.querySelector('.rbsv-bg')) return;
    if (!document.getElementById('rbsv-css')) { var st = document.createElement('style'); st.id = 'rbsv-css'; st.textContent = CSS; document.head.appendChild(st); }
    var kind = o.kind || (IOS ? 'ios' : ANDROID ? 'android' : 'desktop');
    var here = /^\/notifications/.test(location.pathname), on = TURN_ON.slice();
    on[0] = { cap: on[0].cap, ph: on[0].ph, sub: here && (STANDALONE || kind === 'desktop') ? 'It\u2019s at the top of this page.' : on[0].sub };
    if (kind === 'desktop') on[1] = { cap: 'Click Allow', sub: 'Your browser asks once. If you blocked it before, allow notifications for raxacademy.app in the browser\u2019s site settings.', ph: on[1].ph };
    var L = (STANDALONE || kind === 'desktop') ? on : TUT[kind].slice(0, -1).concat(on);
    var bg = document.createElement('div'); bg.className = 'rbsv-bg'; bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-modal', 'true');
    var box = document.createElement('div'); box.className = 'rbsv big'; bg.appendChild(box); document.body.appendChild(bg);
    var k = 0;
    function draw() { var s = L[k];
      box.innerHTML = '<button type="button" class="x" data-g="x" aria-label="Close">\u2715</button><p class="st">How to set up notifications</p>'
        + '<div class="tut"><span class="sn">' + (L.length > 1 ? 'Step ' + (k + 1) + ' of ' + L.length : 'How to') + '</span>' + s.ph + '<p class="cap">' + s.cap + '</p>' + (s.sub ? '<p class="sub">' + s.sub + '</p>' : '') + '</div>'
        + '<div class="yn"><button type="button" class="no" data-g="b">' + (k ? 'Back' : 'Close') + '</button><button type="button" class="go" data-g="n">' + (k < L.length - 1 ? 'Next step' : 'Got it') + '</button></div>'; }
    box.addEventListener('click', function (e) { var b = e.target.closest('[data-g]'); if (!b) return;
      if (b.dataset.g === 'x' || (b.dataset.g === 'b' && !k) || (b.dataset.g === 'n' && k === L.length - 1)) { bg.remove(); return; }
      k += b.dataset.g === 'n' ? 1 : -1; draw(); });
    draw();
  }
  window.RBGuide = { open: guide };
})();
