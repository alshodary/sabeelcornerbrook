// Testing panel, only active when the address ends in ?debug.
// TO REMOVE WHEN TESTING IS FINISHED: delete this file and its <script> line at the end of index.html.
(function () {
  if (!/[?&]debug\b/.test(location.search)) return;
  testNow = testNow || true; // no automatic reloads while testing
  saveStore = function () {}; // jumping around must not touch the times the TV has stored

  var running = nowUtc, frozen = null, dataKey = null;
  nowUtc = function () { return frozen !== null ? frozen : running(); };

  function needData(t) { // the screen only holds the months around "now", so fetch again after a big jump
    function month(ms) { var d = new Date(ms); return d.getUTCFullYear() + '/' + d.getUTCMonth(); }
    var key = month(t - 30 * 3600000) + '|' + month(t + 8 * 86400000);
    if (key !== dataKey) { dataKey = key; loadData(); }
  }
  function go(t) {
    if (frozen !== null) frozen = t; else skew += t - running();
    needData(t); renderTick(); show();
  }
  function compute(t) { return Logic.compute(t, PREPARED); }
  function step(ms) { return function () { go(nowUtc() + ms); }; }
  function months(n) { return function () { var d = new Date(nowUtc()); d.setUTCMonth(d.getUTCMonth() + n); go(d.getTime()); }; }
  function today() { var s = compute(nowUtc()); return s.key ? PREPARED[s.key] : null; }
  function prayer(p) { return function () { var d = today(); if (d) go(d.times[p] - 15000); }; }

  function khutbah() { // 15 seconds before the next khutbah
    var t = nowUtc();
    for (var n = 0; n <= 8; n++) {
      var s = compute(t + n * 86400000), d = s.weekday === 'Friday' && s.key ? PREPARED[s.key] : null, kh = d ? compute(d.times.Fajr).fri.khUtc : 0; // asked at that Friday's Fajr, when the khutbah time is always known
      if (kh > t + 15000) return go(kh - 15000);
    }
  }
  function sig(s) { return [s.screen, s.phase, s.prayer, s.centre && s.centre.kind, s.centre && s.centre.n, s.fri && s.fri.look, s.fri && s.fri.tag].join('|'); }
  function nextChange() { // lands 5 seconds before the screen next changes
    var a = nowUtc() + 6000, base = sig(compute(a));
    for (var t = a + 60000; t < a + 40 * 3600000; t += 60000) {
      if (sig(compute(t)) !== base) {
        var lo = t - 60000, hi = t;
        while (hi - lo > 1000) { var m = Math.floor((lo + hi) / 2); if (sig(compute(m)) === base) lo = m; else hi = m; }
        return go(hi - 5000);
      }
    }
  }
  function pause() { frozen = frozen === null ? running() : null; if (frozen === null) renderTick(); show(); }
  function realTime() { frozen = null; skew = 0; go(Date.now()); }

  var css = document.createElement('style');
  css.textContent = '#dbg,#dbgopen{position:absolute;z-index:99;font:400 26px/1.2 Jost,sans-serif;color:#fff}' +
    '#dbg{left:310px;bottom:14px;width:1300px;padding:14px 18px;background:rgba(8,11,28,.94);border:2px solid #5a6aa0;border-radius:12px;text-align:center}' +
    '#dbg .st{font-size:32px;margin-bottom:8px}#dbg .st b{font-weight:500;color:#f0cf85}#dbg .g{display:inline-block;margin:0 12px}' +
    '#dbg button,#dbgopen{font:400 26px Jost,sans-serif;min-height:64px;min-width:72px;padding:0 20px;margin:5px;color:#fff;background:#27325c;border:2px solid #5a6aa0;border-radius:8px}' +
    '#dbg button:focus,#dbg button:hover,#dbgopen:focus,#dbgopen:hover{background:#f0cf85;color:#10142b;outline:0}#dbgopen{right:12px;bottom:12px;display:none}';
  document.head.appendChild(css);

  var panel = document.createElement('div'), opener = document.createElement('button'), status = document.createElement('div');
  panel.id = 'dbg'; status.className = 'st'; opener.id = 'dbgopen'; opener.textContent = 'Debug';
  panel.appendChild(status);
  function button(parent, label, fn) { var b = document.createElement('button'); b.textContent = label; b.addEventListener('click', fn); parent.appendChild(b); return b; }
  function row() { var r = document.createElement('div'); panel.appendChild(r); return r; }
  function stepper(parent, name, back, fwd) { var g = document.createElement('span'); g.className = 'g'; g.appendChild(document.createTextNode(name + ' ')); button(g, '−', back); button(g, '+', fwd); parent.appendChild(g); }

  var r1 = row();
  stepper(r1, 'Month', months(-1), months(1));
  stepper(r1, 'Day', step(-86400000), step(86400000));
  stepper(r1, 'Hour', step(-3600000), step(3600000));
  stepper(r1, 'Minute', step(-60000), step(60000));
  var r2 = row();
  ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].forEach(function (p) { button(r2, p, prayer(p)); });
  button(r2, 'Next Khutbah', khutbah);
  var r3 = row(), pauseBtn;
  button(r3, 'Next change', nextChange);
  pauseBtn = button(r3, 'Pause', pause);
  button(r3, 'Back to real time', realTime);
  var yearBtn = button(r3, 'Year view', function () { // show or leave the year view (prototype T) at once, whatever the cycle says
    FORCE_YEAR = !FORCE_YEAR; if (!FORCE_YEAR) { yearOn = false; viewSwitchAt = 0; }
    renderTick(); show();
  });
  button(r3, 'Hide panel', function () { panel.style.display = 'none'; opener.style.display = 'block'; });
  opener.addEventListener('click', function () { panel.style.display = ''; opener.style.display = 'none'; show(); });

  function show() {
    var now = nowUtc(), s = compute(now), sec = pad(Math.floor(((now % 60000) + 60000) % 60000 / 1000));
    var what = s.screen === 'unavailable' ? 'loading or no times for this date' : s.screen + (s.phase ? ' · ' + s.phase : '') + (s.prayer ? ' · ' + s.prayer : '');
    status.innerHTML = '<b>' + (s.date ? s.weekday + ', ' + s.date : '') + (s.t !== null && s.t !== undefined ? ' · ' + hm(s.t) + ':' + sec + ' ' + ap(s.t) : '') + '</b> · ' + esc(what) + (frozen !== null ? ' · paused' : '');
    pauseBtn.textContent = frozen !== null ? 'Resume' : 'Pause';
    yearBtn.textContent = FORCE_YEAR ? 'Back to dial' : 'Year view';
  }
  document.body.appendChild(panel); document.body.appendChild(opener);
  needData(nowUtc());
  show();
  setInterval(show, 1000);
})();
