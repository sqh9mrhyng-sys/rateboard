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

  function open(o) {
    o = o || {}; var preview = !!o.preview;
    if (document.querySelector('.rbsv-bg')) return;
    if (!document.getElementById('rbsv-css')) { var st = document.createElement('style'); st.id = 'rbsv-css'; st.textContent = CSS; document.head.appendChild(st); }
    var bg = document.createElement('div'); bg.className = 'rbsv-bg'; bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-modal', 'true');
    var box = document.createElement('div'); box.className = 'rbsv'; bg.appendChild(box); document.body.appendChild(bg);
    var A = { top: ['', '', ''], other: ['', '', ''], unknown: ['', ''], want: '', pick: '' }, page = 1;
    var close = function () { bg.remove(); if (o.onClose) o.onClose(); };
    var send = function (b) { if (preview) b.preview = true; return post(b); };
    if (!preview) send({ ev: 'shown' });
    var head = function (n) { return (preview ? '<span class="pv">Preview - nothing is saved</span>' : '') + (n ? '<div class="dots">' + [2, 3, 4, 5].map(function (k) { return '<i class="' + (k <= n ? 'on' : '') + '"></i>'; }).join('') + '</div><p class="st">Question ' + (n - 1) + ' of 4</p>' : ''); };
    var opts = function (list, val, ph) { return '<option value="">' + ph + '</option>' + list.map(function (f) { return '<option' + (f === val ? ' selected' : '') + ' value="' + esc(f) + '">' + esc(f) + '</option>'; }).join(''); };
    function draw() {
      box.classList.toggle('big', page > 1);
      if (page === 1) {
        box.innerHTML = head(0) + '<h2>Would you like to do a survey to enter a giveaway of <span class="prz">10,000 rax</span>?</h2>'
          + '<div class="btns"><button type="button" class="go" data-a="yes">Yes, continue</button><button type="button" class="no" data-a="no">No thanks</button></div>'
          + '<p class="fine">No thanks closes this for good - it won\u2019t come back.</p>';
      } else if (page === 2) {
        var sel = function (k) { var taken = A.top.filter(function (x, j) { return j !== k && x && x !== 'Other'; });
          return '<label for="rbsv-t' + k + '">#' + (k + 1) + (k === 0 ? ' favorite' : '') + '</label><select id="rbsv-t' + k + '" data-top="' + k + '">'
            + opts(FEATS.filter(function (f) { return taken.indexOf(f) < 0; }).concat(['Other']), A.top[k], 'Choose a feature')
            + '</select>' + (A.top[k] === 'Other' ? '<input class="oth" data-oth="' + k + '" maxlength="80" placeholder="Type the feature" value="' + esc(A.other[k]) + '">' : ''); };
        box.innerHTML = head(2) + '<h2>Rank your 3 favorite features on the site, in order</h2>' + sel(0) + sel(1) + sel(2)
          + '<div class="btns"><button type="button" class="go" data-a="next">Next</button></div>';
      } else if (page === 3) {
        var rest = FEATS.filter(function (f) { return A.top.indexOf(f) < 0; });
        var sel3 = function (k) { var other = A.unknown[1 - k];
          return '<label for="rbsv-u' + k + '">Feature ' + (k + 1) + '</label><select id="rbsv-u' + k + '" data-unk="' + k + '">' + opts(rest.filter(function (f) { return f !== other; }), A.unknown[k], 'Choose a feature') + '</select>'; };
        box.innerHTML = head(3) + '<h2>Which features have you never heard of, or know little about?</h2>' + sel3(0) + sel3(1)
          + '<div class="btns"><button type="button" class="go" data-a="next">Next</button><button type="button" class="no" data-a="back">Back</button></div>';
      } else if (page === 4) {
        box.innerHTML = head(4) + '<h2>Additions</h2><label for="rbsv-w">List one feature you want on the site, or a change to a current feature on the site</label>'
          + '<textarea id="rbsv-w" maxlength="600">' + esc(A.want) + '</textarea>'
          + '<div class="btns"><button type="button" class="go" data-a="next">Next</button><button type="button" class="no" data-a="back">Back</button></div>';
      } else if (page === 5) {
        var op = function (v, t, s) { return '<label class="opt' + (A.pick === v ? ' on' : '') + '"><input type="radio" name="rbsv-p" value="' + v + '"' + (A.pick === v ? ' checked' : '') + '><span><b>' + t + '</b><small>' + s + '</small></span></label>'; };
        box.innerHTML = head(5) + '<h2>Giveaway</h2><p style="margin:0 0 4px;color:#c9cfdb">Select the giveaway option you would prefer</p>'
          + op('one', '1 winner of 10k rax', 'Lower odds to win') + op('ten', '10 winners of 1k rax', 'Higher odds to win')
          + '<p class="err" id="rbsv-e" hidden></p><div class="btns"><button type="button" class="go" data-a="submit">Submit and enter</button><button type="button" class="no" data-a="back">Back</button></div>';
      } else {
        box.innerHTML = head(0) + '<h2>You\u2019re entered \u2705</h2><p style="margin:0;color:#c9cfdb">Thanks for doing the survey. Your answers help decide what gets built next. Winners will be announced on the site.</p>'
          + '<div class="btns"><button type="button" class="go" data-a="close">Close</button></div>';
      }
      gate();
    }
    function ok() {
      if (page === 2) return A.top.every(function (x, k) { return x && (x !== 'Other' || A.other[k].trim().length >= 2); })
        && new Set(A.top.map(function (x, k) { return x === 'Other' ? 'o:' + A.other[k].trim().toLowerCase() : x; })).size === 3;
      if (page === 3) return A.unknown[0] && A.unknown[1] && A.unknown[0] !== A.unknown[1];
      if (page === 4) return A.want.trim().length >= 3;
      if (page === 5) return !!A.pick;
      return true;
    }
    function gate() { var b = box.querySelector('[data-a="next"],[data-a="submit"]'); if (b) b.disabled = !ok(); }
    box.addEventListener('change', function (e) { var t = e.target;
      if (t.dataset.top != null) { A.top[Number(t.dataset.top)] = t.value; A.unknown = A.unknown.map(function (u) { return A.top.indexOf(u) >= 0 ? '' : u; }); draw(); var f = box.querySelector('[data-oth]'); if (t.value === 'Other' && f) f.focus(); return; }
      if (t.dataset.unk != null) { A.unknown[Number(t.dataset.unk)] = t.value; draw(); return; }
      if (t.name === 'rbsv-p') { A.pick = t.value; draw(); } });
    box.addEventListener('input', function (e) { var t = e.target;
      if (t.dataset.oth != null) { A.other[Number(t.dataset.oth)] = t.value; gate(); }
      if (t.id === 'rbsv-w') { A.want = t.value; gate(); } });
    box.addEventListener('click', function (e) { var b = e.target.closest('button[data-a]'); if (!b || b.disabled) return; var a = b.dataset.a;
      if (a === 'yes') { send({ ev: 'yes' }); page = 2; draw(); }
      else if (a === 'no') { send({ ev: 'no' }); try { localStorage.setItem('rb_survey_off_v1', '1'); } catch (x) {} if (preview) { try { localStorage.removeItem('rb_survey_off_v1'); } catch (x) {} } close(); }
      else if (a === 'back') { page--; draw(); }
      else if (a === 'next' && ok()) { page++; draw(); }
      else if (a === 'close') close();
      else if (a === 'submit' && ok()) { b.disabled = true; b.textContent = 'Sending\u2026';
        send({ ev: 'submit', top: A.top.map(function (x, k) { return x === 'Other' ? 'Other: ' + A.other[k].trim() : x; }), unknown: A.unknown, want: A.want.trim(), pick: A.pick }).then(function (r) {
          if (r && r.ok) { if (!preview) { try { localStorage.setItem('rb_survey_off_v1', '1'); } catch (x) {} } page = 6; draw(); return; }
          var er = box.querySelector('#rbsv-e'); if (er) { er.hidden = false; er.textContent = (r && r.error) || 'Something went wrong - try again.'; } b.disabled = false; b.textContent = 'Submit and enter'; }); } });
    draw();
  }
  window.RBSurvey = { open: open };
})();
