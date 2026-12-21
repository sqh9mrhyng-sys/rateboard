/* Giveaway survey popup (Dennis, 2026-12-20). nav.js loads this on every page for signed-in members while the survey is
   live and they haven't finished it or said No thanks. Dennis previews it from /survey: RBSurvey.open({ preview: true })
   shows the same popup and saves nothing. */
(function () {
  if (window.RBSurvey) return;
  var FEATS = ['Swaps', 'Boosts', 'Predictions', 'OTD', 'Board', 'Bulk', 'Pack data', 'Polls', 'Graphics', 'Ask Rax Academy (AI)'];
  var tok = function () { try { return localStorage.getItem('ratebrd_token_v1') || ''; } catch (e) { return ''; } };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function post(body) {
    return fetch('/api/swaps?op=survey', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', 'x-rb-token': tok() }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); }).catch(function () { return { error: 'Could not reach the site - check your connection and try again.' }; });
  }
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
  // This device already gets notifications? (Asked without registering anything new.)
  function devicePush() {
    try { if (!('serviceWorker' in navigator) || !('Notification' in window) || Notification.permission !== 'granted') return Promise.resolve(false);
      return navigator.serviceWorker.getRegistration().then(function (r) { return r && r.pushManager ? r.pushManager.getSubscription().then(function (s) { return !!s; }) : false; }).catch(function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  }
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
  function tutBox(kind, k) { var L = TUT[kind], s = L[k];
    return '<div class="tut"><span class="sn">' + (L.length > 1 ? 'Step ' + (k + 1) + ' of ' + L.length : 'How to') + '</span>' + s.ph + '<p class="cap">' + s.cap + '</p>' + (s.sub ? '<p class="sub">' + s.sub + '</p>' : '') + '</div>'; }

  // Done or declined on this device, for this account only (other accounts on the phone still get asked).
  function markOff() { var tk = window.RB_SURVEY_TK; if (!tk) return; var v = localStorage.getItem('rb_survey_off_v1') || ''; var l = v && v !== '1' ? v.split(',') : [];
    if (l.indexOf(tk) < 0) l.push(tk); localStorage.setItem('rb_survey_off_v1', l.slice(-10).join(',')); }
  function open(o) {
    o = o || {}; var preview = !!o.preview;
    if (document.querySelector('.rbsv-bg')) return;
    if (!document.getElementById('rbsv-css')) { var st = document.createElement('style'); st.id = 'rbsv-css'; st.textContent = CSS; document.head.appendChild(st); }
    var bg = document.createElement('div'); bg.className = 'rbsv-bg'; bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-modal', 'true');
    var box = document.createElement('div'); box.className = 'rbsv'; bg.appendChild(box); document.body.appendChild(bg);
    var A = { top: ['', '', ''], other: ['', '', ''], unknown: ['', ''], want: '', annoy: '', notif: 'web', notifInterest: '', notifWant: '', pick: '' };
    var kind = o.as && o.as.kind || (IOS ? 'ios' : ANDROID ? 'android' : 'desktop');
    var PAGES = ['ask', 'top', 'unk', 'want', 'annoy', 'notif', 'pick', 'done'], page = 0, tk = -1, tutDone = false, quit = 0;
    // Notifications: already on (this device or the account) skips the yes/no; the Home Screen app gets the Alerts note.
    var setNotif = function (devOn) { A.notif = o.as && o.as.notif || ((devOn || o.pushOn) ? 'on' : STANDALONE ? 'app' : 'web'); };
    setNotif(false); devicePush().then(function (on) { setNotif(on); if (PAGES[page] === 'notif') draw(); });
    var close = function () { bg.remove(); if (o.onClose) o.onClose(); };
    var send = function (b) { if (preview) b.preview = true; return post(b); };
    if (!preview) send({ ev: 'shown' });
    var NQ = 6;   // questions after the giveaway ask
    var head = function () { var n = page; return X() + (preview ? '<span class="pv">Preview - nothing is saved' + (o.as ? ' · ' + o.as.label : '') + '</span>' : '')
      + (n >= 1 && n <= NQ ? '<div class="dots">' + PAGES.slice(1, NQ + 1).map(function (x, k) { return '<i class="' + (k < n ? 'on' : '') + '"></i>'; }).join('') + '</div><p class="st">Question ' + n + ' of ' + NQ + '</p>' : ''); };
    var opts = function (list, val, ph) { return '<option value="">' + ph + '</option>' + list.map(function (f) { return '<option' + (f === val ? ' selected' : '') + ' value="' + esc(f) + '">' + esc(f) + '</option>'; }).join(''); };
    var nav = function (back) { return '<div class="btns"><button type="button" class="go" data-a="next">Next</button>' + (back ? '<button type="button" class="no" data-a="back">Back</button>' : '') + '</div>'; };
    var notifBox = '<label for="rbsv-nw">Is there any other notification types/changes you want? <span style="font-weight:600">(optional)</span></label><textarea id="rbsv-nw" maxlength="400" style="min-height:80px">' + '</textarea>';
    /* Leaving partway (Dennis, 2026-12-20): the ✕ asks twice before it counts, so it can't happen by accident. Leaving is for good. */
    var X = function () { return page > 0 && PAGES[page] !== 'done' ? '<button type="button" class="x" data-a="quit" aria-label="Leave the survey">\u2715</button>' : ''; };
    function draw() {
      var P = PAGES[page]; box.classList.toggle('big', page > 0);
      if (quit === 1) { box.innerHTML = (preview ? '<span class="pv">Preview - nothing is saved</span>' : '') + '<h2>Leave the survey?</h2><p style="margin:0;color:#c9cfdb">If you leave now you won\u2019t be entered in the 10,000 rax giveaway.</p>'
          + '<div class="btns"><button type="button" class="go" data-a="stay">Keep going</button><button type="button" class="no" data-a="quit2">Leave survey</button></div>'; return; }
      if (quit === 2) { box.innerHTML = (preview ? '<span class="pv">Preview - nothing is saved</span>' : '') + '<h2>Are you sure?</h2><p style="margin:0;color:#c9cfdb">Leaving is for good - the survey won\u2019t come back and you can\u2019t enter the giveaway.</p>'
          + '<div class="btns"><button type="button" class="go" data-a="stay">Keep going</button><button type="button" class="red" data-a="quit3">Yes, leave for good</button></div>'; return; }
      if (P === 'ask') {
        box.innerHTML = head() + '<h2>Would you like to do a survey to enter a giveaway of <span class="prz">10,000 rax</span>?</h2>'
          + '<div class="btns"><button type="button" class="go" data-a="yes">Yes, continue</button><button type="button" class="no" data-a="no">No thanks</button></div>'
          + '<p class="fine">No thanks closes this for good - it won\u2019t come back.</p>';
      } else if (P === 'top') {
        var sel = function (k) { var taken = A.top.filter(function (x, j) { return j !== k && x && x !== 'Other'; });
          return '<label for="rbsv-t' + k + '">#' + (k + 1) + (k === 0 ? ' favorite' : '') + '</label><select id="rbsv-t' + k + '" data-top="' + k + '">'
            + opts(FEATS.filter(function (f) { return taken.indexOf(f) < 0; }).concat(['Other']), A.top[k], 'Choose a feature')
            + '</select>' + (A.top[k] === 'Other' ? '<input class="oth" data-oth="' + k + '" maxlength="80" placeholder="Type the feature" value="' + esc(A.other[k]) + '">' : ''); };
        box.innerHTML = head() + '<h2>Rank your 3 favorite features on the site, in order</h2>' + sel(0) + sel(1) + sel(2) + nav(false);
      } else if (P === 'unk') {
        var rest = FEATS.filter(function (f) { return A.top.indexOf(f) < 0; });
        var sel3 = function (k) { var other = A.unknown[1 - k];
          return '<label for="rbsv-u' + k + '">Feature ' + (k + 1) + '</label><select id="rbsv-u' + k + '" data-unk="' + k + '">' + opts(rest.filter(function (f) { return f !== other; }), A.unknown[k], 'Choose a feature') + '</select>'; };
        box.innerHTML = head() + '<h2>Which features have you never heard of, or know little about?</h2>' + sel3(0) + sel3(1) + nav(true);
      } else if (P === 'want') {
        box.innerHTML = head() + '<h2>Additions</h2><label for="rbsv-w">List one feature you want on the site, or a change to a current feature on the site</label>'
          + '<textarea id="rbsv-w" data-f="want" maxlength="600">' + esc(A.want) + '</textarea>' + nav(true);
      } else if (P === 'annoy') {
        box.innerHTML = head() + '<h2>What\u2019s the most confusing or annoying thing on the site right now?</h2>'
          + '<textarea id="rbsv-a" data-f="annoy" maxlength="600" placeholder="Write \u201cnothing\u201d if nothing bugs you">' + esc(A.annoy) + '</textarea>' + nav(true);
      } else if (P === 'notif') {
        var h = head() + '<h2>Notifications</h2>', body = '';
        if (A.notif === 'on') body = '<p style="margin:0;color:#c9cfdb">You already get notifications from the site.</p>';
        else if (A.notif === 'app') body = '<div class="say">If you want to activate notifications, go to <b>Alerts</b> on the home page and activate what you want.</div>';
        else if (!A.notifInterest) body = '<p style="margin:0 0 2px;color:#dfe3ea;font-weight:700">Interested in activating notifications for boost/OTD reminders?</p>'
          + '<div class="yn"><button type="button" class="no" data-a="nno">No</button><button type="button" class="go" data-a="nsure">Sure</button></div>';
        else if (A.notifInterest === 'sure' && tk >= 0) {
          var L = TUT[kind];
          body = (tk === 0 ? '<p class="sub" style="color:#9aa3b5;font-size:13px;margin:0 0 6px">You can finish the survey first - these steps show again at the end.</p>' : '') + tutBox(kind, tk)
            + '<div class="yn">' + '<button type="button" class="no" data-a="tback">' + (tk ? 'Back' : 'Close guide') + '</button><button type="button" class="go" data-a="tnext">' + (tk < L.length - 1 ? 'Next step' : 'Got it') + '</button></div>';
          box.innerHTML = h + body; return gate();
        } else if (A.notifInterest === 'sure') body = '<div class="say">Once the app is on your Home Screen: go to <b>Alerts</b> on the app and activate what you want from there.</div><button type="button" class="no" data-a="tshow" style="margin-top:8px;width:100%">Show the steps again</button>';
        if (!(A.notif === 'web' && !A.notifInterest)) body += notifBox + nav(true);
        else body += '<div class="btns"><button type="button" class="no" data-a="back">Back</button></div>';
        box.innerHTML = h + body; var nw = box.querySelector('#rbsv-nw'); if (nw) nw.value = A.notifWant;
      } else if (P === 'pick') {
        var op = function (v, t, s) { return '<label class="opt' + (A.pick === v ? ' on' : '') + '"><input type="radio" name="rbsv-p" value="' + v + '"' + (A.pick === v ? ' checked' : '') + '><span><b>' + t + '</b><small>' + s + '</small></span></label>'; };
        box.innerHTML = head() + '<h2>Giveaway</h2><p style="margin:0 0 4px;color:#c9cfdb">Select the giveaway option you would prefer</p>'
          + op('one', '1 winner of 10k rax', 'Lower odds to win') + op('ten', '10 winners of 1k rax', 'Higher odds to win')
          + '<p class="err" id="rbsv-e" hidden></p><div class="btns"><button type="button" class="go" data-a="submit">Submit and enter</button><button type="button" class="no" data-a="back">Back</button></div>';
      } else {
        box.innerHTML = head() + '<h2>You\u2019re entered \u2705</h2><p style="margin:0;color:#c9cfdb">Thanks for doing the survey. Your answers help decide what gets built next. Winners will be announced on the site.</p>'
          + (A.notif === 'web' && A.notifInterest === 'sure' ? (tk >= 0 ? tutBox(kind, tk) + '<div class="yn"><button type="button" class="no" data-a="tback">' + (tk ? 'Back' : 'Hide steps') + '</button><button type="button" class="go" data-a="tnext">' + (tk < TUT[kind].length - 1 ? 'Next step' : 'Done') + '</button></div>'
            : '<div class="say">Turning on notifications: <b>' + (kind === 'desktop' ? 'go to Alerts on the home page' : 'add the app to your Home Screen, then go to Alerts on the app') + '</b> and activate what you want.</div><button type="button" class="no" data-a="tshow" style="margin-top:8px;width:100%">Show me how</button>') : '')
          + '<div class="btns"><button type="button" class="go" data-a="close">Close</button></div>';
      }
      gate();
    }
    function ok() { var P = PAGES[page];
      if (P === 'top') return A.top.every(function (x, k) { return x && (x !== 'Other' || A.other[k].trim().length >= 2); })
        && new Set(A.top.map(function (x, k) { return x === 'Other' ? 'o:' + A.other[k].trim().toLowerCase() : x; })).size === 3;
      if (P === 'unk') return A.unknown[0] && A.unknown[1] && A.unknown[0] !== A.unknown[1];
      if (P === 'want') return A.want.trim().length >= 3;
      if (P === 'annoy') return A.annoy.trim().length >= 3;
      if (P === 'notif') return A.notif !== 'web' || !!A.notifInterest;
      if (P === 'pick') return !!A.pick;
      return true; }
    function gate() { var b = box.querySelector('[data-a="next"],[data-a="submit"]'); if (b) b.disabled = !ok(); }
    box.addEventListener('change', function (e) { var t = e.target;
      if (t.dataset.top != null) { A.top[Number(t.dataset.top)] = t.value; A.unknown = A.unknown.map(function (u) { return A.top.indexOf(u) >= 0 ? '' : u; }); draw(); var f = box.querySelector('[data-oth]'); if (t.value === 'Other' && f) f.focus(); return; }
      if (t.dataset.unk != null) { A.unknown[Number(t.dataset.unk)] = t.value; draw(); return; }
      if (t.name === 'rbsv-p') { A.pick = t.value; draw(); } });
    box.addEventListener('input', function (e) { var t = e.target;
      if (t.dataset.oth != null) { A.other[Number(t.dataset.oth)] = t.value; gate(); }
      if (t.dataset.f) { A[t.dataset.f] = t.value; gate(); }
      if (t.id === 'rbsv-nw') A.notifWant = t.value; });
    box.addEventListener('click', function (e) { var b = e.target.closest('button[data-a]'); if (!b || b.disabled) return; var a = b.dataset.a;
      if (a === 'yes') { send({ ev: 'yes' }); page = 1; draw(); }
      else if (a === 'no') { send({ ev: 'no' }); if (!preview) { try { markOff(); } catch (x) {} } close(); }
      else if (a === 'back') { page--; tk = -1; draw(); }
      else if (a === 'quit') { quit = 1; draw(); }
      else if (a === 'quit2') { quit = 2; draw(); }
      else if (a === 'stay') { quit = 0; draw(); }
      else if (a === 'quit3') { send({ ev: 'quit', at: page }); if (!preview) { try { markOff(); } catch (x) {} } close(); }
      else if (a === 'next' && ok()) { page++; tk = -1; draw(); }
      else if (a === 'nno') { A.notifInterest = 'no'; draw(); }
      else if (a === 'nsure') { A.notifInterest = 'sure'; tk = 0; draw(); }
      else if (a === 'tshow') { tk = 0; draw(); }
      else if (a === 'tnext') { tk = tk < TUT[kind].length - 1 ? tk + 1 : -1; draw(); }
      else if (a === 'tback') { tk = tk - 1; draw(); }
      else if (a === 'close') close();
      else if (a === 'submit' && ok()) { b.disabled = true; b.textContent = 'Sending\u2026';
        send({ ev: 'submit', top: A.top.map(function (x, k) { return x === 'Other' ? 'Other: ' + A.other[k].trim() : x; }), unknown: A.unknown, want: A.want.trim(), annoy: A.annoy.trim(),
          notif: A.notif, notifInterest: A.notif === 'web' ? A.notifInterest : null, notifWant: A.notifWant.trim(), pick: A.pick }).then(function (r) {
          if (r && r.ok) { if (!preview) { try { markOff(); } catch (x) {} } page = PAGES.indexOf('done'); tk = -1; draw(); return; }
          var er = box.querySelector('#rbsv-e'); if (er) { er.hidden = false; er.textContent = (r && r.error) || 'Something went wrong - try again.'; } b.disabled = false; b.textContent = 'Submit and enter'; }); } });
    draw();
  }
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
  window.RBSurvey = { open: open, guide: guide };
})();
