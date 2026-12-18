// Drawing and the data/reload loop. Prayer rules live in logic.js.

var AR = { Fajr: 'الفجر', Sunrise: 'الشروق', Dhuhr: 'الظهر', Asr: 'العصر', Maghrib: 'المغرب', Isha: 'العشاء', Jumuah: 'الجمعة' };
var LABEL = { First: 'First third', Midnight: 'Midnight', Last: 'Last third' };
var PRAYER = { Fajr: 1, Dhuhr: 1, Asr: 1, Maghrib: 1, Isha: 1 };
var JUMUAH_EN = 'Jumu‘ah';
var ICON = '<svg class="ic" viewBox="0 0 14 18"><path d="M1.5 17V8.2C1.5 5.4 4.2 3.4 7 1.2C9.8 3.4 12.5 5.4 12.5 8.2V17Z"/></svg>';
var CX = 560, CY = 455, R = 360, SR = 206, TAU = 2 * Math.PI;
var K = .82; // the dial is drawn at this scale so the times around it can be larger; #sec in style.css follows it
var MIN = 60000;

// ---- time ----
var testNow = /[?&]now=([^&]+)/.exec(location.search); // testing only: ?now=2026-11-13T12:29:50-03:30
var skew = testNow ? Date.parse(decodeURIComponent(testNow[1])) - Date.now() : 0;
function nowUtc() { return Date.now() + skew; }

// ---- small helpers, as in the prototype ----
function $(id) { return document.getElementById(id); }
function wrap(m) { return ((m % 1440) + 1440) % 1440; }
function pad(n) { return (n < 10 ? '0' : '') + n; }
function hm(m) { m = Math.floor(wrap(m)); var h = Math.floor(m / 60); return ((h + 11) % 12 + 1) + ':' + pad(m % 60); }
function ap(m) { return wrap(m) < 720 ? 'AM' : 'PM'; }
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function setText(el, s) { if (el.textContent !== s) el.textContent = s; }
function setClass(el, s) { if (el.className !== s) el.className = s; }
function P(m, r) { r = r || R; var f = (m - 720) / 1440 * TAU; return { x: CX + r * Math.sin(f), y: CY - r * Math.cos(f), s: Math.sin(f), c: Math.cos(f) }; } // 24-hour dial: noon at the top, clockwise
function S(fr, r) { return { x: CX + r * Math.sin(fr * TAU), y: CY - r * Math.cos(fr * TAU) }; }
function arc(m0, m1, r) { var a = P(m0, r), b = P(m1, r), large = (m1 - m0) > 720 ? 1 : 0; return 'M' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) + ' A' + r + ' ' + r + ' 0 ' + large + ' 1 ' + b.x.toFixed(1) + ' ' + b.y.toFixed(1); }
function side(q) { return q.s < -0.32 ? 'L' : q.s > 0.32 ? 'R' : q.c > 0 ? 'T' : 'B'; }
function line(a, b, col, op, w) { return '<line x1="' + a.x.toFixed(1) + '" y1="' + a.y.toFixed(1) + '" x2="' + b.x.toFixed(1) + '" y2="' + b.y.toFixed(1) + '" stroke="' + col + '" stroke-opacity="' + op + '" stroke-width="' + w + '"/>'; }
function txt(x, y, str, size, col, op, extra) { return '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="middle" font-family="Jost" font-size="' + size + '" letter-spacing="2" fill="' + col + '" opacity="' + op + '"' + (extra || '') + '>' + str + '</text>'; }
function word(h) { return { 0: '12 AM', 12: 'NOON' }[h] || ((h % 12) + (h < 12 ? ' AM' : ' PM')); }
function tickLen(m) { return m % 360 === 0 ? 18 : m % 180 === 0 ? 14 : m % 60 === 0 ? 10 : m % 15 === 0 ? 6 : 3; }
function tickOp(m) { return m % 360 === 0 ? .95 : m % 60 === 0 ? .75 : m % 15 === 0 ? .55 : .35; }

// ---- the sky ----
var SKY = [], FALLBACK_EV = { cur: { Fajr: 360, Sunrise: 450, Maghrib: 1050, Isha: 1140 } }; // only colours the sky when no prayer times exist; no time from it is ever shown
function buildSky(E) { var c = E.cur, N = '#141d45'; // an artistic palette keyed to today's real times
  SKY = [[c.Fajr, N], [(c.Fajr + c.Sunrise) / 2, '#c77b8a'], [c.Sunrise, '#f0c27a'], [c.Sunrise + 60, '#f6e7c4'], [c.Maghrib - 60, '#f6e7c4'], [c.Maghrib, '#e9975a'], [(c.Maghrib + c.Isha) / 2, '#8a4a78'], [c.Isha + 30, N]]; }
function rgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
function mixc(a, b, f) { return [0, 1, 2].map(function (j) { return Math.round(a[j] + (b[j] - a[j]) * f); }); }
function skyRGB(m) {
  m = wrap(m);
  for (var i = 0; i < SKY.length; i++) {
    var a = SKY[i], b = SKY[(i + 1) % SKY.length], a0 = a[0], b0 = b[0] <= a0 ? b[0] + 1440 : b[0], mm = m < a0 ? m + 1440 : m;
    if (mm >= a0 && mm < b0) return mixc(rgb(a[1]), rgb(b[1]), (mm - a0) / (b0 - a0));
  }
  return rgb(SKY[0][1]);
}
function css(c) { return 'rgb(' + c.join(',') + ')'; }
function lum(c) { return .299 * c[0] + .587 * c[1] + .114 * c[2]; }
function relLum(c) { var a = c.map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; }
function faceTint(t, night) { return mixc(rgb(night ? '#0d1534' : '#f7f2e8'), skyRGB(t), .72); }
function faceInk(m, t, night) { // the Arabic names sit on the sky with about 30% of the centre's tint over it; pick whichever ink stands out more against that
  var bg = relLum(mixc(skyRGB(m), faceTint(t, night), .3)) + .05;
  return 1.05 / bg >= bg / .0635 ? '#fff4d8' : '#2b1d0a';
}
function skyBand(r, w, m0, m1) { var s = ''; for (var m = m0; m < m1; m += 5) s += '<path d="' + arc(m, Math.min(m + 5.8, m1), r) + '" fill="none" stroke="' + css(skyRGB(m + 2.5)) + '" stroke-width="' + w + '"/>'; return s; }

var starsMode = null, starsPic = {};
function drawStars(mode) { // the full star field with the Milky Way, painted once per mode; kept clear of the card and, behind the dial, of the dial. 'full': nothing hidden
  if (starsMode === mode) return; starsMode = mode;
  if (starsPic[mode]) { $('stars').src = starsPic[mode]; return; } // each picture is painted once and kept: the view changes every minute or so
  var full = mode === 'full', cv = document.createElement('canvas'); cv.width = 1920; cv.height = 1070; // handed over as a picture: a live canvas would be one more full-screen layer for the TV to blend every frame
  var g = cv.getContext('2d'), sd = 29, COL = ['#ffffff', '#ffffff', '#ffe9c8', '#cfe0ff'];
  function rn() { sd = (sd * 9301 + 49297) % 233280; return sd / 233280; }
  g.save(); g.translate(960, 535); g.rotate(-24 * Math.PI / 180); g.scale(1300, 210);
  var mw = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  mw.addColorStop(0, 'rgba(185,198,255,.2)'); mw.addColorStop(.55, 'rgba(185,198,255,.08)'); mw.addColorStop(1, 'rgba(185,198,255,0)');
  g.fillStyle = mw; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore();
  for (var k = 0; k < 1500; k++) {
    var x = rn() * 1920, y = rn() * 1070, sz = rn(), col = COL[Math.floor(rn() * 4)];
    if (k % 2) { var u = rn() * 2600 - 1300, v = (rn() + rn() + rn() - 1.5) * 150, th = -24 * Math.PI / 180; x = 960 + u * Math.cos(th) - v * Math.sin(th); y = 535 + u * Math.sin(th) + v * Math.cos(th); }
    if (x < 0 || x > 1920 || y < 0 || y > 1070) continue;
    if (!full && x > 1240 && x < 1890 && y > 180 && y < 1040) continue;
    if (mode === 'dial' && Math.sqrt((x - 620) * (x - 620) + (y - 565) * (y - 565)) < R * K + 12) continue;
    var bright = sz > .965, r = bright ? 1.7 + rn() * .9 : .55 + sz * sz * 1.05;
    g.globalAlpha = bright ? .95 : .3 + sz * .55; g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    if (bright) { g.globalAlpha = .45; g.strokeStyle = col; g.lineWidth = .7; g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x, y + 8); g.moveTo(x - 8, y); g.lineTo(x + 8, y); g.stroke(); }
  }
  $('stars').src = starsPic[mode] = cv.toDataURL();
}

var lastSky = null;
function renderSky(t) { // the living background; its colour changes slowly, so once a minute is plenty
  var key = Math.floor(t / 5); // repaints the whole screen, so only every 5 minutes
  if (key === lastSky) return; lastSky = key;
  var c = skyRGB(t), s = c.join(',');
  $('live').style.background = 'radial-gradient(ellipse 75% 65% at 32% 42%, rgba(' + s + ',.85) 0%, rgba(' + s + ',.35) 55%, rgba(' + s + ',0) 100%)';
  $('stars').style.opacity = Math.max(0, Math.min(1, (165 - lum(c)) / 120)).toFixed(2);
}

// ---- the dial ----
function ev(n, t, extra) { var o = { n: n, t: t, minor: !!LABEL[n], prayer: !!PRAYER[n] }; for (var k in extra) o[k] = extra[k]; return o; }
function events(st, t) {
  var E = st.ev, c = E.cur, afterIsha = t >= c.Isha, pts = [];
  if (!afterIsha) pts.push(ev('Fajr', c.Fajr)); else if (E.next) pts.push(ev('Fajr', E.next.Fajr));
  pts.push(ev('Sunrise', c.Sunrise));
  pts.push(st.fri.look ? ev('Dhuhr', st.fri.khMin, { jumuah: true }) : ev('Dhuhr', c.Dhuhr));
  pts.push(ev('Asr', c.Asr), ev('Maghrib', c.Maghrib), ev('Isha', c.Isha));
  var thirds = t < c.Sunrise ? E.prev : c;
  if (thirds) pts.push(ev('First', thirds.First), ev('Midnight', thirds.Midnight), ev('Last', thirds.Last));
  return pts;
}
function windows(st) { var c = st.ev.cur; return [['Fajr', c.Fajr, c.Sunrise], ['Dhuhr', c.Dhuhr, c.Asr], ['Asr', c.Asr, c.Maghrib], ['Maghrib', c.Maghrib, c.Isha], ['Isha', c.Isha, c.Midnight]]; }
function inside(w, t) { return (t >= w[1] && t < w[2]) || (t + 1440 >= w[1] && t + 1440 < w[2]); }
function isNight(st, t) { var c = (st.ev || FALLBACK_EV).cur; return t < c.Sunrise || t >= c.Maghrib; }
function colours(night) { return { gold: night ? '#d9b874' : '#9c7a3c', ink: night ? '#eef0f6' : '#16130f', dim: night ? 'rgba(238,240,246,.4)' : 'rgba(22,19,15,.4)' }; }

function reserveLeft(st, t) { // how much of the daylight or the night is left
  var E = st.ev, c = E.cur, day = t >= c.Sunrise && t < c.Maghrib, a0, a1;
  if (day) { a0 = c.Sunrise; a1 = c.Maghrib; }
  else if (t >= c.Maghrib) { if (!E.next) return null; a0 = c.Maghrib; a1 = E.next.Sunrise; }
  else { if (!E.prev) return null; a0 = E.prev.Maghrib; a1 = c.Sunrise; }
  return { day: day, left: a1 - t, frac: Math.max(0, Math.min(1, (a1 - t) / (a1 - a0))) };
}

// The parts of the dial that only change with the day, the prayer window or day/night.
function drawStatic(st, t, night) {
  var c = colours(night), gold = c.gold, rr = R - 36, s = '', m, k;
  s += '<defs><radialGradient id="facefade"><stop id="ff0" offset="0" stop-opacity=".97"/><stop id="ff1" offset=".5" stop-opacity=".88"/><stop id="ff2" offset="1" stop-opacity="0"/></radialGradient></defs>';
  for (m = 0; m < 1440; m += 5) { var a = P(m, rr), b = P(m + 5.6, rr); s += '<path d="M' + CX + ' ' + CY + ' L' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) + ' A' + rr + ' ' + rr + ' 0 0 1 ' + b.x.toFixed(1) + ' ' + b.y.toFixed(1) + 'Z" fill="' + css(skyRGB(m + 2.5)) + '"/>'; }
  s += '<circle cx="' + CX + '" cy="' + CY + '" r="' + rr + '" fill="url(#facefade)"/>';
  var sd = 11; function rn() { sd = (sd * 9301 + 49297) % 233280; return sd / 233280; }
  for (k = 0; k < 260; k++) { var mm = rn() * 1440, rad = 225 + rn() * 92, q0 = P(mm, rad), rs = rn(); if (lum(skyRGB(mm)) < 62) s += '<circle cx="' + q0.x.toFixed(1) + '" cy="' + q0.y.toFixed(1) + '" r="' + (rs > .9 ? 1.6 : .9) + '" fill="#fff" opacity="' + (.35 + rs * .55).toFixed(2) + '"/>'; }
  windows(st).forEach(function (w) {
    var on = inside(w, t), mid = (w[1] + w[2]) / 2, q = P(mid, R - 92), name = w[0] === 'Dhuhr' && st.fri.look ? AR.Jumuah : AR[w[0]];
    s += '<g opacity="' + (on ? 1 : .34) + '">' + skyBand(R - 17, 34, w[1] + 2, w[2] - 2) + '</g>';
    if (on) s += '<path d="' + arc(w[1] + 2, w[2] - 2, R + 4) + '" fill="none" stroke="' + gold + '" stroke-width="2.5"/><path d="' + arc(w[1] + 2, w[2] - 2, R - 38) + '" fill="none" stroke="' + gold + '" stroke-width="2.5"/>';
    s += '<text class="rq" x="' + q.x.toFixed(1) + '" y="' + (q.y + 10).toFixed(1) + '" text-anchor="middle" font-size="' + ((on ? 36 : 30) / K).toFixed(1) + '" fill="' + faceInk(mid, t, night) + '">' + name + '</text>';
  });
  var cur = st.ev.cur;
  [[cur.Sunrise, cur.Dhuhr], [cur.Midnight, cur.Fajr + 1440]].forEach(function (g) { s += '<path d="' + arc(g[0] + 2, g[1] - 2, R - 17) + '" fill="none" stroke="' + (night ? '#141d45' : '#f6e7c4') + '" stroke-opacity=".3" stroke-width="4"/>'; }); // one colour for the whole gap, so the hour numerals on it stay readable
  var evs = events(st, t);
  for (var h = 0; h < 24; h += 3) { // numerals along the ring, hidden where a point would cover them
    if (evs.some(function (e) { return Math.abs(wrap(e.t - h * 60 + 720) - 720) < 22; })) continue;
    var q = P(h * 60, R - 17), deg = (h * 60 - 720) / 1440 * 360; if (deg > 90 || deg < -90) deg += 180;
    s += txt(q.x, q.y, word(h), (13 / K).toFixed(1), gold, 1, ' dominant-baseline="central" font-weight="500" transform="rotate(' + deg.toFixed(1) + ' ' + q.x.toFixed(1) + ' ' + q.y.toFixed(1) + ')"');
  }
  for (m = 0; m < 1440; m += 5) s += line(P(m, R - 42), P(m, R - 42 - tickLen(m)), gold, tickOp(m), m % 360 === 0 ? 2 : m % 60 === 0 ? 1.3 : 1);
  for (k = 0; k < 300; k++) { var L = k % 25 === 0 ? 14 : k % 5 === 0 ? 8 : 4; s += line(S(k / 300, SR), S(k / 300, SR - L), gold, k % 5 === 0 ? .7 : .3, k % 25 === 0 ? 1.6 : 1); }
  $('dial').innerHTML = s;
}

function sweep(fr, r, w, op, gold) {
  if (fr <= 0) return '';
  if (fr >= 1) return '<circle cx="' + CX + '" cy="' + CY + '" r="' + r + '" fill="none" stroke="' + gold + '" stroke-opacity="' + op + '" stroke-width="' + w + '"/>';
  var e = S(fr, r); return '<path d="M' + CX + ' ' + (CY - r) + ' A' + r + ' ' + r + ' 0 ' + (fr > .5 ? 1 : 0) + ' 1 ' + e.x.toFixed(1) + ' ' + e.y.toFixed(1) + '" fill="none" stroke="' + gold + '" stroke-opacity="' + op + '" stroke-width="' + w + '" stroke-linecap="round"/>';
}
function bezelLabel(o, night) { // says what the bezel's arc means, curved over its top
  var r = 226, a = 36 * Math.PI / 180, dx = r * Math.sin(a), y = CY - r * Math.cos(a);
  return '<defs><path id="bzl" d="M' + (CX - dx).toFixed(1) + ' ' + y.toFixed(1) + ' A' + r + ' ' + r + ' 0 0 1 ' + (CX + dx).toFixed(1) + ' ' + y.toFixed(1) + '"/></defs><text font-family="Jost" font-size="' + (13 / K).toFixed(1) + '" font-weight="500" letter-spacing="3" fill="' + (night ? '#fff4d8' : '#6e5220') + '"><textPath href="#bzl" startOffset="50%" text-anchor="middle">' + (o.day ? 'DAYLIGHT LEFT' : 'NIGHT LEFT') + ' · ' + Math.floor(o.left / 60) + ' H ' + pad(Math.floor(o.left % 60)) + ' M</textPath></text>';
}
function body(x, y, night) { // the sun or crescent marking now on the ring
  var s = '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="62" fill="url(#glow)"/>';
  if (night) return s + '<g transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(-20)"><circle r="16" fill="#f1ead6" mask="url(#cres)"/></g>';
  return s + '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="15" fill="#d4b06a" stroke="#fff8e6" stroke-width="3"/>';
}
function labelHtml(p, st) {
  if (p.minor) return '<div class="n">' + LABEL[p.n] + '</div><div class="t">' + hm(p.t) + '</div>';
  if (p.jumuah) return '<div class="n">' + JUMUAH_EN + '</div><div class="t">' + hm(p.t) + '</div>' + (st.fri.tag ? '<div class="row"><span class="badge" id="jtag"></span></div>' : '');
  return '<div class="n">' + p.n + '</div><div class="t">' + hm(p.t) + '</div>' + (p.withFirst !== undefined ? '<div class="ft">First third' + (p.withFirst !== p.t ? ' ' + hm(p.withFirst) : '') + '</div>' : '') + (p.prayer ? '<div class="row"><span class="badge">' + ICON + hm(Logic.iqamahMinutes(p.t, p.n)) + '</span></div>' : '');
}
function lbl(inner, x, y, sd, past, isNext, minor, c) {
  var yp = (-50 - 50 * c).toFixed(1), tf = sd === 'R' ? 'translate(24px,' + yp + '%)' : sd === 'L' ? 'translate(-100%,' + yp + '%) translateX(-24px)' : ''; // side labels slide up or down with the angle so their corners stay off the ring
  return '<div class="lbl ' + sd + (past ? ' past' : '') + (isNext ? ' next' : '') + (minor ? ' minor' : '') + '" style="left:' + x.toFixed(1) + 'px;top:' + y.toFixed(1) + 'px' + (tf ? ';transform:' + tf : '') + '">' + inner + '</div>';
}
function spreadLabels() { // times bunch up in some seasons (in summer Isha and First third share one spot), so overlapping labels are pushed apart; a minor label gives way to a prayer
  var GAP = 16, list = [].slice.call($('labels').children).map(function (el) { var r = el.getBoundingClientRect(); return { el: el, s: parseFloat(el.style.left) - CX, l: r.left, t: r.top, w: r.width, h: r.height, x: 0, y: 0, minor: /\bminor\b/.test(el.className), low: /\bB\b/.test(el.className) }; });
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  for (var pass = 0; pass < 40; pass++) {
    for (var i = 0; i < list.length; i++) for (var j = i + 1; j < list.length; j++) {
      var a = list[i], b = list[j], ox = Math.min(a.l + a.x + a.w, b.l + b.x + b.w) - Math.max(a.l + a.x, b.l + b.x) + GAP, oy = Math.min(a.t + a.y + a.h, b.t + b.y + b.h) - Math.max(a.t + a.y, b.t + b.y) + GAP;
      if (ox <= 0 || oy <= 0) continue;
      var share = a.minor === b.minor ? .5 : a.minor ? 1 : 0, ax = (a.low && b.low) || (a.minor !== b.minor && (a.low || b.low)) || ox < oy ? 'x' : 'y', d = ax === 'x' ? ox : oy;
      var first = ax === 'x' ? a.l + a.x + a.w / 2 <= b.l + b.x + b.w / 2 : a.t + a.y + a.h / 2 <= b.t + b.y + b.h / 2, dir = first ? -1 : 1;
      if (ax === 'x' && a.minor !== b.minor) dir = ((a.minor ? a.s : b.s) >= 0) === a.minor ? 1 : -1; // a small label steps out to its own side of the dial, past a big one if need be
      a[ax] += dir * d * share; b[ax] -= dir * d * (1 - share);
    }
    list.forEach(function (o) {
      var L = o.l + o.x, T = o.t + o.y, sx = L > 620 ? 1 : L + o.w < 620 ? -1 : 0, sy = T > 565 ? 1 : T + o.h < 565 ? -1 : 0; // nearest corner to the dial's centre: a pushed label must not end up on the ring
      var dx = sx > 0 ? L - 620 : sx < 0 ? 620 - L - o.w : 0, dy = sy > 0 ? T - 565 : sy < 0 ? 565 - T - o.h : 0, dist = Math.sqrt(dx * dx + dy * dy), minR = R * K + 10;
      if (dist > 0 && dist < minR) { o.x += sx * dx / dist * (minR - dist); o.y += sy * dy / dist * (minR - dist); }
      o.x = clamp(o.x, 8 - o.l, 1240 - o.l - o.w); o.y = clamp(o.y, 8 - o.t, 1062 - o.t - o.h);
    });
  }
  list.forEach(function (o) { if (o.x || o.y) { o.el.style.left = (parseFloat(o.el.style.left) + o.x).toFixed(1) + 'px'; o.el.style.top = (parseFloat(o.el.style.top) + o.y).toFixed(1) + 'px'; } });
}

// The parts of the dial that change once a minute, or at the moment a prayer's state changes.
function drawMinute(st, t, night) {
  var c = colours(night), gold = c.gold, s = '', labels = '', nx = st.centre;
  s += '<defs><radialGradient id="glow"><stop offset="0" stop-color="' + (night ? '#e8e2cf' : '#e9c97f') + '" stop-opacity="' + (night ? '.35' : '.55') + '"/><stop offset="1" stop-color="#e9c97f" stop-opacity="0"/></radialGradient>' +
    '<mask id="cres"><rect x="-40" y="-40" width="80" height="80" fill="#000"/><circle r="16" fill="#fff"/><circle cx="7" cy="-5" r="14" fill="#000"/></mask></defs>';
  var o = reserveLeft(st, t);
  if (o) s += sweep(o.frac, SR + 6, 3, 1, gold) + bezelLabel(o, night);
  var evs = events(st, t), ish = evs.filter(function (e) { return e.n === 'Isha'; })[0], fst = evs.filter(function (e) { return e.n === 'First'; })[0];
  var joinFirst = ish && fst && wrap(fst.t - ish.t) < 60; // late spring to summer: the first third is under an hour after Isha, so close that its label was pushed far from its marker (measured: pushed 290-445 px at gaps up to 49 min, in place from 56); it joins Isha's label instead
  if (joinFirst) ish.withFirst = fst.t;
  evs.forEach(function (p) {
    var q = P(p.t, R - 17), past = p.jumuah ? st.fri.past : p.t < t, isNext = !!nx && p.n === nx.n && p.t === nx.adhanMin, col = past ? c.dim : c.ink;
    if (p.minor) s += '<rect x="' + (q.x - 5).toFixed(1) + '" y="' + (q.y - 5).toFixed(1) + '" width="10" height="10" fill="' + (past ? c.dim : gold) + '" transform="rotate(45 ' + q.x.toFixed(1) + ' ' + q.y.toFixed(1) + ')"/>';
    else s += '<circle cx="' + q.x.toFixed(1) + '" cy="' + q.y.toFixed(1) + '" r="' + (isNext ? 9 : 6) + '" fill="' + (isNext ? gold : col) + '" stroke="' + gold + '" stroke-width="1.5"/>';
    if (joinFirst && p === fst) return; // its diamond stays on the ring; its words are in Isha's label
    var lq = P(p.t, R * K + 14), sd = side(lq);
    if (isNext && sd === 'B') sd = lq.s >= 0 ? 'R' : 'L'; // the big label is too tall to fit below the dial
    labels += lbl(labelHtml(p, st), lq.x, lq.y, sd, past && !isNext, isNext, p.minor, lq.c); // from adhan to iqamah the current prayer stays highlighted though its adhan has passed
  });
  if (st.seventhMin !== null) { // Jumu'ah as a seventh time in the empty upper left, in the same type as the others
    var q7 = P(600, R * K + 14);
    labels += lbl('<div class="n">' + JUMUAH_EN + '</div><div class="t">' + hm(st.seventhMin) + '</div>', q7.x, q7.y, 'L', false, false, false, q7.c);
  }
  var b = P(t, R - 17);
  $('dial-min').innerHTML = s + body(b.x, b.y, night);
  if (labels !== lastLabels) { lastLabels = labels; $('labels').innerHTML = labels; spreadLabels(); }
}

var lastFade = null;
function updateFade(t, night) {
  var key = Math.floor(t / 5) + '|' + night; // repaints the whole dial, so only every 5 minutes
  if (key === lastFade) return; lastFade = key;
  var vv = css(faceTint(t, night));
  ['ff0', 'ff1', 'ff2'].forEach(function (id) { $(id).setAttribute('stop-color', vv); });
}

var staticKey = null, minuteKey = null, lastLabels = null;
function renderDial(st, now) {
  var t = st.t, night = isNight(st, Math.floor(t)), onWin = '';
  windows(st).forEach(function (w) { if (inside(w, t)) onWin = w[0]; });
  var inks = windows(st).map(function (w) { return faceInk((w[1] + w[2]) / 2, t, night); }).join('');
  var sk = [st.key, night, onWin, st.fri.look, t < st.ev.cur.Sunrise, t >= st.ev.cur.Isha, !!st.ev.prev, !!st.ev.next, inks].join('|');
  if (sk !== staticKey) { staticKey = sk; minuteKey = null; lastFade = null; drawStatic(st, t, night); }
  var c = st.centre, mk = [sk, Math.floor(t), c ? c.kind + c.n + c.adhanMin : '', st.fri.tag, st.fri.past, st.seventhMin].join('|');
  if (mk !== minuteKey) { minuteKey = mk; drawMinute(st, t, night); updateFade(t, night); }
  var tag = $('jtag');
  if (tag) setText(tag, 'in ' + untilText(st.fri.khUtc - now));
  $('sec').style.transform = 'rotate(' + -((Math.floor(now / 1000) % 60) * 6) + 'deg)'; // ticks backwards, counter-clockwise (maintainer, 2026-11-11)
}

// The countdown: hours and minutes, no seconds (2026-11-11, to spare the TV); digits change instantly with no animation.
function untilText(ms) { var left = Math.max(0, Math.ceil(ms / MIN)), h = Math.floor(left / 60), m = left % 60; return h > 0 ? h + 'h ' + pad(m) + 'min' : m + 'min'; } // hours and minutes, rounded up so it never reads 0 before the moment (2026-11-13: always both units)
function odometer(el, cd) { // every digit is its own span; letters (the h and min units) are small
  var shape = cd.replace(/\d/g, '0');
  if (el.getAttribute('data-shape') !== shape) {
    el.setAttribute('data-shape', shape);
    el.innerHTML = (cd.match(/\d|[a-z]+|./g) || []).map(function (t) { return /^\d$/.test(t) ? '<span class="od" data-d="' + t + '">' + t + '</span>' : /^[a-z]/.test(t) ? '<span class="odu">' + t + '</span>' : '<span class="odc">' + t + '</span>'; }).join('');
    return;
  }
  var od = el.querySelectorAll('.od'), digits = cd.replace(/\D/g, '');
  for (var i = 0; i < od.length; i++) {
    var d = digits.charAt(i), o = od[i];
    if (o.getAttribute('data-d') === d) continue;
    o.setAttribute('data-d', d); o.textContent = d;
  }
}
function renderNext(st, now, box) {
  var c = st.centre;
  if (!c) { if (box.innerHTML) { box.innerHTML = ''; box.removeAttribute('data-key'); } return; }
  var key = c.kind + c.n + c.adhanMin, iq = c.kind === 'iqamah', jm = c.kind === 'khutbah', sr = c.kind === 'sunrise';
  if (box.getAttribute('data-key') !== key) { // built once per prayer so the odometer's transitions survive
    box.setAttribute('data-key', key);
    box.innerHTML = '<div class="caps">' + (iq ? 'Iqamah in' : sr ? 'Sunrise in' : 'Next prayer') + '</div><div class="name"><span class="en">' + (jm ? JUMUAH_EN : c.n) + '</span><span class="ruqaa">' + (jm ? AR.Jumuah : AR[c.n]) + '</span></div><div class="cd num"></div>' +
      '<div class="sub">' + (iq ? 'Iqamah' : jm ? 'Khutbah' : sr ? 'Sunrise' : 'Adhan') + ' at ' + hm(c.atMin) + ' ' + ap(c.atMin) + '</div>';
  }
  odometer(box.querySelector('.cd'), untilText(c.at - now));
}

// ---- the main clock and dates ----
function renderClock(st) {
  if (st.t === null) return;
  setText($('hm'), hm(st.t)); setText($('ap'), ap(st.t));
  setText($('wd'), st.weekday); setText($('gd'), st.date);
  setText($('hij'), st.hijri ? st.hijri.text : '');
}

// ---- notices ----
// ---- notices: a cycle of five screens (see CLAUDE.md, "Notice card: the cycle") ----
var TIMELY = ['ashura', 'arafah', 'eid', 'dhulHijjah10', 'ramadanLast10', 'shawwal6', 'beedh', 'friday', 'monThu']; // rarest first; the rarest active one takes the screen, then the current month's items
var KIND_WEIGHT = { hadith: 5, ayah: 3, salaf: 2 }; // general screens draw about 50% ahadith, 30% ayat, 20% sayings of the salaf
var SLIDE_SECONDS = 10, EVENT_SECONDS = 10, DONATION_SECONDS = 10; // every screen 10 s (maintainer, 2026-11-10); an item's own `seconds` overrides these
var cycle = [], cycleIdx = 0, lastCycle = [], slideOn = null, nextSlideAt = 0, noticeKey = null, aloneShown = null;

// Icons in the row under the card: a mihrab arch for content, a calendar for events, a hand holding a heart for donations.
var ARCH = 'M1.5 17V8.2C1.5 5.4 4.2 3.4 7 1.2C9.8 3.4 12.5 5.4 12.5 8.2V17Z';
var CAL = 'M1.5 5.5H12.5V17H1.5Z', CAL_LINES = 'M4.5 3V7M9.5 3V7M1.5 9H12.5';
// Phosphor Icons "hand-heart", fill and regular weights, MIT licence, https://phosphoricons.com
var HAND_FILL = 'M230.33,141.06a24.34,24.34,0,0,0-18.61-4.77C230.5,117.33,240,98.48,240,80c0-26.47-21.29-48-47.46-48A47.58,47.58,0,0,0,156,48.75,47.58,47.58,0,0,0,119.46,32C93.29,32,72,53.53,72,80c0,11,3.24,21.69,10.06,33a31.87,31.87,0,0,0-14.75,8.4L44.69,144H16A16,16,0,0,0,0,160v40a16,16,0,0,0,16,16H120a7.93,7.93,0,0,0,1.94-.24l64-16a6.94,6.94,0,0,0,1.19-.4L226,182.82l.44-.2a24.6,24.6,0,0,0,3.93-41.56Zm-10.9,27.15-38,16.18L119,200H56V155.31l22.63-22.62A15.86,15.86,0,0,1,89.94,128H140a12,12,0,0,1,0,24H112a8,8,0,0,0,0,16h32a8.32,8.32,0,0,0,1.79-.2l67-15.41.31-.08a8.6,8.6,0,0,1,6.3,15.9Z';
var HAND_LINE = 'M230.33,141.06a24.34,24.34,0,0,0-18.61-4.77C230.5,117.33,240,98.48,240,80c0-26.47-21.29-48-47.46-48A47.58,47.58,0,0,0,156,48.75,47.58,47.58,0,0,0,119.46,32C93.29,32,72,53.53,72,80c0,11,3.24,21.69,10.06,33a31.87,31.87,0,0,0-14.75,8.4L44.69,144H16A16,16,0,0,0,0,160v40a16,16,0,0,0,16,16H120a7.93,7.93,0,0,0,1.94-.24l64-16a6.94,6.94,0,0,0,1.19-.4L226,182.82l.44-.2a24.6,24.6,0,0,0,3.93-41.56ZM119.46,48A31.15,31.15,0,0,1,148.6,67a8,8,0,0,0,14.8,0,31.15,31.15,0,0,1,29.14-19C209.59,48,224,62.65,224,80c0,19.51-15.79,41.58-45.66,63.9l-11.09,2.55A28,28,0,0,0,140,112H100.68C92.05,100.36,88,90.12,88,80,88,62.65,102.41,48,119.46,48ZM16,160H40v40H16Zm203.43,8.21-38,16.18L119,200H56V155.31l22.63-22.62A15.86,15.86,0,0,1,89.94,128H140a12,12,0,0,1,0,24H112a8,8,0,0,0,0,16h32a8.32,8.32,0,0,0,1.79-.2l67-15.41.31-.08a8.6,8.6,0,0,1,6.3,15.9Z';
function iconHtml(it, i, n) { // each slot narrows only if the row would outgrow the card; data-y0/-h is the box the fill rises through
  var slot = Math.min(40, 534 / n), w = slot * .65, m = 'margin:0 ' + (slot * .175).toFixed(1) + 'px';
  if (it.type === 'donation') {
    var q = w * 1.3; m = 'margin:0 ' + Math.max(0, (slot - q) / 2).toFixed(1) + 'px';
    return '<svg class="arch hand" data-y0="32" data-h="184" viewBox="0 24 256 200" style="width:' + q.toFixed(1) + 'px;height:' + (q * 200 / 256).toFixed(1) + 'px;' + m + '"><defs><clipPath id="ac' + i + '"><rect width="256" height="256" y="216"/></clipPath></defs><path class="f" d="' + HAND_FILL + '" clip-path="url(#ac' + i + ')"/><path class="po" d="' + HAND_LINE + '"/></svg>';
  }
  var cal = it.type === 'event', d = cal ? CAL : ARCH;
  return '<svg class="arch" data-y0="0" data-h="18" viewBox="0 0 14 18" style="width:' + w.toFixed(1) + 'px;height:' + (w * 18 / 14).toFixed(1) + 'px;' + m + '"><defs><clipPath id="ac' + i + '"><rect width="14" height="18" y="18"/></clipPath></defs><path class="f" d="' + d + '" clip-path="url(#ac' + i + ')"/><path class="o" d="' + d + '"/>' + (cal ? '<path class="x" d="' + CAL_LINES + '"/>' : '') + '</svg>';
}
function updateArches(left) { // finished icons are full, the current one fills as its time runs out, the rest are outlines
  var a = $('prog').children;
  for (var k = 0; k < a.length; k++) {
    var y0 = +a[k].getAttribute('data-y0'), h = +a[k].getAttribute('data-h'), hand = a[k].getAttribute('class').indexOf('hand') >= 0 ? ' hand' : '';
    var c = 'arch' + hand + (k === cycleIdx ? ' cur' : k > cycleIdx ? ' todo' : ''), y = (k < cycleIdx ? y0 : k > cycleIdx ? y0 + h : y0 + h * left).toFixed(2), r = a[k].querySelector('rect');
    if (a[k].getAttribute('class') !== c) a[k].setAttribute('class', c);
    if (r.getAttribute('y') !== y) r.setAttribute('y', y);
  }
}
var ADHKAR_ALONE_MS = 60000; // adhkar has the card to itself this long after salah, then rotates like any notice until the adhkar time ends
function blockHtml(k, i) { // one passage: optional lead line, Arabic, English, a numbered list, text after it, its source
  var h = '<div class="blk' + (k.small ? ' small' : '') + (i && !k.join ? ' sep' : '') + '">';
  if (k.lead) h += '<div class="ld">' + esc(k.lead) + '</div>';
  if (k.ar) h += '<div class="ar">' + esc(k.ar) + '</div>';
  if (k.en) h += '<div class="en">' + esc(k.en) + '</div>';
  if (k.list) h += '<ol' + (k.start ? ' start="' + k.start + '"' : '') + '>' + k.list.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>';
  if (k.after) h += '<div class="en">' + esc(k.after) + '</div>';
  if (k.src) h += '<div class="bs">' + esc(k.src) + '</div>';
  return h + '</div>';
}
function slideHtml(it) {
  var h = '<div class="slide' + (it.placeholder ? ' ph' : '') + '">';
  var title = it.title || it.verified === false ? '<div class="caps">' + (it.verified === false ? '<span class="vt">Unverified</span>' : '') + esc(it.title || '') + '</div>' : ''; // the unverified tag sits on the title line
  if (it.poster) h += posterHtml(it.poster); // an animated poster from posters.js
  else if (it.image) h += '<img src="' + esc(it.image) + '" alt="' + esc(it.title || '') + '">';
  else if (it.blocks) h += '<div class="text"><div class="in">' + title + '<div class="body">' + it.blocks.map(blockHtml).join('') + '</div></div></div>';
  else h += '<div class="text"><div class="in">' + title + (it.heading ? '<div class="nm">' + esc(it.heading) + '</div>' : '') + '<div class="body">' + blockHtml({ ar: it.ar, en: it.en }, 0) + '</div>' + (it.source ? '<div class="src caps">' + esc(it.source).replace(' · ', '<br>') + '</div>' : '') + '</div></div>';
  return h + (it.image && it.verified === false ? '<div class="tag">Unverified</div>' : '') + '</div>';
}
function slideMs(it) { return (it.seconds || (it.adhkar ? 12 : it.type === 'event' ? EVENT_SECONDS : it.type === 'donation' ? DONATION_SECONDS : SLIDE_SECONDS)) * 1000; }
function fit(el) { // shrink a passage's text until it fits the card; titles and sources keep their size
  var t = el.querySelector('.text'), body = t && t.querySelector('.body'), inner = t && t.querySelector('.in'), lo = 24, hi = 52;
  if (!body) return;
  body.style.fontSize = hi + 'px';
  if (inner.scrollHeight <= t.clientHeight) return;
  // the largest even size from 24 to 52 that fits (24 if none does), found in at most 4 forced layouts instead of up to 15
  while (hi - lo > 2) { var mid = lo + Math.floor((hi - lo) / 4) * 2; body.style.fontSize = mid + 'px'; if (inner.scrollHeight > t.clientHeight) hi = mid; else lo = mid; }
  body.style.fontSize = lo + 'px';
}
if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (slideOn) fit(slideOn); }); // sizes change once the real fonts arrive
function inMonth(it, month) { return !it.hijriMonth || [].concat(it.hijriMonth).indexOf(month) >= 0; }
function rand(a) { return a[Math.floor(Math.random() * a.length)]; }
function pick(pool, out) { // random, never an item already in this cycle and, where the pool allows, none from the last cycle
  var fresh = pool.filter(function (it) { return out.indexOf(it) < 0 && lastCycle.indexOf(it) < 0; });
  if (!fresh.length) fresh = pool.filter(function (it) { return out.indexOf(it) < 0; });
  return fresh.length ? rand(fresh) : null;
}
function onPoster(it, key) { return (!it.from || !key || key >= it.from) && (!it.until || !key || key <= it.until); } // dates are optional, as YYYY-MM-DD
function buildCycle(st) {
  var month = st.hijri ? st.hijri.month : null, when = st.when || {}, out = [];
  var ok = CONTENT.filter(function (it) { return it.verified !== false && !it.placeholder; }); // only approved items reach the screen
  function take(pool) { var it = pick(pool, out); if (it) out.push(it); return it; }
  var general = ok.filter(function (it) { return !it.type && !it.when && !it.hijriMonth; });
  function kindOf(it) { return it.kind || 'hadith'; }
  function gen() { // a weighted kind first, then an item of that kind
    var kinds = Object.keys(KIND_WEIGHT).filter(function (k) { return general.some(function (it) { return kindOf(it) === k && out.indexOf(it) < 0; }); });
    var total = 0, r; kinds.forEach(function (k) { total += KIND_WEIGHT[k]; }); r = Math.random() * total;
    for (var i = 0; i < kinds.length; i++) { r -= KIND_WEIGHT[kinds[i]]; if (r < 0) return take(general.filter(function (it) { return kindOf(it) === kinds[i]; })); }
    return null;
  }
  var timely = null;
  for (var i = 0; i < TIMELY.length && !timely; i++) if (when[TIMELY[i]]) timely = take(ok.filter(function (it) { return it.when === TIMELY[i] && inMonth(it, month); }));
  if (!timely && month) timely = take(ok.filter(function (it) { return !it.type && !it.when && it.hijriMonth && inMonth(it, month); }));
  if (!timely) gen();
  gen(); gen();
  if (!take(ok.filter(function (it) { return it.type === 'event' && onPoster(it, st.key); }))) gen();
  if (!take(ok.filter(function (it) { return it.type === 'donation' && onPoster(it, st.key); }))) gen();
  return out;
}
function show(it) { // crossfade to a new slide; the old one is removed once it has faded
  var box = document.createElement('div');
  box.innerHTML = it.adhkar ? '<div class="slide">' + adhkarHtml(it.adhkar) + '</div>' : slideHtml(it);
  var el = box.firstChild, old = slideOn;
  $('slides').appendChild(el); fit(el);
  setTimeout(function () { if (el.parentNode) fit(el); }, 1500); // again once a font that loads on first use (Amiri for an ayah) has arrived
  void el.offsetWidth; // let the browser draw it at opacity 0 first, so the fade runs
  el.classList.add('on');
  if (old) { old.classList.remove('on'); setTimeout(function () { if (old.parentNode) old.parentNode.removeChild(old); }, 600); }
  slideOn = el;
}
function renderSlides(st, now) {
  var month = st.hijri ? st.hijri.month : null, when = st.when || {}, adhkar = st.phase === 'adhkar' ? st.prayer : '';
  var key = [month, TIMELY.filter(function (k) { return when[k]; }).join(), adhkar].join('|'), clock = Date.now();
  if (key !== noticeKey) { noticeKey = key; cycle = []; cycleIdx = 0; nextSlideAt = 0; } // a new day, month or adhkar starts a fresh cycle at once
  if (adhkar && now - st.phaseFrom < ADHKAR_ALONE_MS) { // after salah the adhkar have the card to themselves
    if (aloneShown !== st.phaseFrom) { aloneShown = st.phaseFrom; show({ adhkar: adhkar }); }
    $('prog').style.visibility = 'hidden'; nextSlideAt = 0; return;
  }
  if (!nextSlideAt || clock >= nextSlideAt) {
    if (nextSlideAt && cycleIdx + 1 < cycle.length) cycleIdx++;
    else {
      lastCycle = cycle.filter(function (it) { return !it.adhkar; }); cycle = buildCycle(st); cycleIdx = 0;
      if (adhkar) cycle.unshift({ adhkar: adhkar }); // until the adhkar time ends, they open every cycle
      $('prog').innerHTML = cycle.length > 1 ? cycle.map(function (it, i) { return iconHtml(it, i, cycle.length); }).join('') : '';
    }
    if (!cycle.length) { $('prog').style.visibility = 'hidden'; return; }
    show(cycle[cycleIdx]); nextSlideAt = clock + slideMs(cycle[cycleIdx]);
    setClass($('prog'), cycle[cycleIdx].image || cycle[cycleIdx].poster ? 'poster' : '');
  }
  $('prog').style.visibility = cycle.length > 1 ? 'visible' : 'hidden';
  updateArches(Math.max(0, Math.min(1, (nextSlideAt - clock) / slideMs(cycle[cycleIdx])))); // steps once a second, with the digits, so it adds no extra frames for the TV
}

// Arabic only, in the order agreed. Approved by the maintainer (the shaykh), 2026-11-10.
function adhkarHtml(prayer) {
  var three = prayer === 'Fajr' || prayer === 'Maghrib', c = three ? ' <b>×٣</b>' : '', su = ['الْإِخْلَاص', 'الْفَلَق', 'النَّاس'].map(function (x) { return x + c; }).join(' &nbsp;·&nbsp; ');
  return '<div class="adk"><div>أَسْتَغْفِرُ اللهَ <b>×٣</b></div><div>اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ</div><div>لَا إِلَهَ إِلَّا اللهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ</div><div class="nm">آيَةُ الْكُرْسِيِّ <b>×١</b></div><div class="nm su">' + su + '</div><div>سُبْحَانَ اللهِ <b>٣٣</b> · الْحَمْدُ لِلَّهِ <b>٣٣</b> · اللهُ أَكْبَرُ <b>٣٤</b></div></div>';
}

// ---- full-screen moments ----
function icon(body) { return '<svg viewBox="0 0 64 64" width="128" height="128" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>'; }
var SLASH = '<line x1="10" y1="54" x2="54" y2="10"/>';
// All seven approved by the maintainer (the shaykh), 2026-11-10, two rak'ahs included. Sources were confirmed through web search on 2026-11-09, because sunnah.com refused direct fetches; he should read the texts themselves.
//   Phones off: no direct text. An analogy from Sahih Muslim 857 ("whoever touches pebbles has engaged in idle activity"), https://sunnah.com/muslim:857b
//   No talking: Sahih al-Bukhari 934, also Sahih Muslim 851 (telling a companion "keep quiet" while the imam preaches is idle talk), https://sunnah.com/bukhari:934
//   Listen attentively: Sahih Muslim 857, https://sunnah.com/muslim:857b
//   Don't step over people: Sunan Abi Dawud 1118, sahih per al-Albani ("Sit down, you have annoyed"), https://sunnah.com/abudawud:1118
//   Fill the gaps: about the rows of salah, not the khutbah itself. Sunan Abi Dawud 666, sahih per al-Albani, but its exact wording could NOT be confirmed; Sahih al-Bukhari 723 is about straightening rows. https://sunnah.com/abudawud:666
//   Move to the front: Sunan Abi Dawud 1108, hasan per al-Albani, but Zubair Ali Zai grades the chain weak, https://sunnah.com/abudawud:1108
//   Pray two rak'ahs: Sahih Muslim 875g (Sulaik al-Ghatafani). Scholars and madhabs differ; the shaykh decides whether this one stays. https://sunnah.com/muslim:875g
var KHUTBAH_POINTS = [
  ['Phones off', '<rect x="21" y="8" width="22" height="48" rx="4"/><line x1="29" y1="50" x2="35" y2="50"/>' + SLASH],
  ['No talking', '<path d="M12 14h40a3 3 0 0 1 3 3v24a3 3 0 0 1-3 3H28L17 54V44h-5a3 3 0 0 1-3-3V17a3 3 0 0 1 3-3z"/>' + SLASH],
  ['Listen attentively', '<path d="M20 26c0-10 7-17 16-17s16 7 16 17c0 7-3 10-7 14-3 3-3 6-5 10-2 3-5 5-9 5-5 0-9-4-9-9"/><path d="M28 27c0-5 3-9 8-9s8 4 8 9c0 3-2 5-4 6"/>'],
  ['Don’t step over people', '<circle cx="32" cy="35" r="6"/><path d="M20 58v-3a12 12 0 0 1 24 0v3"/><path d="M8 34C11 12 53 12 56 34"/><path d="M49 30l7 5 4-8"/>' + SLASH],
  ['Fill the gaps', '<circle cx="12" cy="24" r="5"/><path d="M5 44v-6a7 7 0 0 1 14 0v6"/><circle cx="52" cy="24" r="5"/><path d="M45 44v-6a7 7 0 0 1 14 0v6"/><path d="M21 34h8M25 30l4 4-4 4M43 34h-8M39 30l-4 4 4 4"/>'],
  ['Move to the front', '<path d="M16 56V28c0-9 9-14 16-22 7 8 16 13 16 22v28"/><path d="M32 52V26M24 34l8-8 8 8"/>']
];
function iconItem(p) { return '<div class="ki"><div class="kg">' + icon(p[1]) + '</div><div class="kt">' + p[0] + '</div></div>'; }
function khutbahHtml() {
  var item = iconItem;
  return '<div class="kh">' + KHUTBAH_POINTS.slice(0, 4).map(item).join('') + '<div class="brk"></div>' + KHUTBAH_POINTS.slice(4).map(item).join('') + '</div>';
}
// Icons only, no words. Straighten rows: Sahih al-Bukhari 723, https://sunnah.com/bukhari:723 . Close the gaps: see Fill the gaps above. Don't pass in front: Sahih al-Bukhari 510, https://sunnah.com/bukhari:510
var SALAH_ICONS = [KHUTBAH_POINTS[0][1], KHUTBAH_POINTS[1][1],
  '<circle cx="14" cy="17" r="5"/><path d="M6 44v-6a8 8 0 0 1 16 0v6"/><circle cx="32" cy="17" r="5"/><path d="M24 44v-6a8 8 0 0 1 16 0v6"/><circle cx="50" cy="17" r="5"/><path d="M42 44v-6a8 8 0 0 1 16 0v6"/><path d="M4 54h56"/>',
  KHUTBAH_POINTS[4][1],
  '<path d="M2 58h60"/><path d="M4 53h12L11 36C17 30 26 36 29 46"/><circle cx="32" cy="49" r="4.5"/><g transform="translate(29 18) scale(.68)" stroke-width="3.5"><circle cx="36" cy="10" r="5.5"/><path d="M34 20l-5 16 9 8 3 14"/><path d="M29 36l-5 9-10 8"/><path d="M33 21l-11 5-5 10"/><path d="M34 22l8 9 10 2"/></g><line x1="39" y1="56" x2="62" y2="18"/>'];
function salahHtml(p) { return '<div class="sa"><div class="n">' + (p === 'Jumuah' ? JUMUAH_EN : p) + '<span>' + AR[p] + '</span></div><div class="a">Salah in progress</div><div class="ics">' + SALAH_ICONS.map(function (b) { return '<div class="ki"><div class="kg">' + icon(b) + '</div></div>'; }).join('') + '</div></div>'; }

// ---- data ----
var STORE_KEY = 'sabeel-prayer-days-v1', RETRY_MIN = 5, KEEP_DAYS = 40;
var API = SabeelConfig.API, PARAMS = SabeelConfig.PARAMS; // the masjid's AlAdhan query, from core/config.js
var store = { days: {}, lastUpdated: null }, PREPARED = {}, fetchFailed = false, skyDay = null;
function loadStore() { try { var s = JSON.parse(localStorage.getItem(STORE_KEY)); if (s && s.days) store = s; } catch (e) { /* no storage on this device: keep working from memory */ } PREPARED = Logic.prepareAll(store.days); }
function saveStore() { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { /* keep working from memory */ } }
function fetchMonth(y, m) {
  return fetch(API + y + '/' + m + PARAMS).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) {
    if (j.code !== 200 || !j.data || !j.data.length) throw new Error('bad response');
    var kept = j.data.map(Logic.compactDay);
    if (kept.some(function (d) { return !d; })) throw new Error('invalid day'); // a month with any bad day is refused whole
    return kept;
  });
}
function loadData() {
  var now = nowUtc(), from = new Date(now - 30 * 3600000), to = new Date(now + 8 * 86400000), months = {}; // yesterday through the coming Friday, whatever the offset
  [from, to].forEach(function (d) { months[d.getUTCFullYear() + '/' + (d.getUTCMonth() + 1)] = 1; });
  Promise.all(Object.keys(months).map(function (k) {
    var p = k.split('/');
    return fetchMonth(p[0], p[1]).then(function (days) { days.forEach(function (d) { store.days[d.date] = d; }); return true; }, function () { return false; });
  })).then(function (results) {
    fetchFailed = results.indexOf(false) >= 0;
    if (!fetchFailed) {
      store.lastUpdated = now;
      var oldest = now - KEEP_DAYS * 86400000;
      Object.keys(store.days).forEach(function (k) { var p = k.split('-'); if (Date.UTC(+p[2], +p[1] - 1, +p[0]) < oldest) delete store.days[k]; });
    }
    saveStore(); PREPARED = Logic.prepareAll(store.days); staticKey = null; skyDay = null;
    if (fetchFailed) setTimeout(loadData, RETRY_MIN * MIN);
  });
}


// ---- the prayer panel (prototype EN): alternates with the sky dial; see CLAUDE.md ----
var PANEL_SECONDS = 60, DIAL_SECONDS = 20; // how long each shows in turn: the panel is the main view, the dial the shorter one (maintainer, 2026-12-18)
var PANEL_HOLD_MIN = 3;                   // the panel stays from this many minutes before an adhan (or the khutbah) to this many after it, and for the last this many before an iqamah
var FORCE_VIEW = (/[?&]view=(panel|dial)/.exec(location.search) || [])[1] || null; // testing only: ?view=panel or ?view=dial, or the debug panel's button
try { localStorage.removeItem('sabeel-prayer-year-v1'); localStorage.removeItem('sabeel-prayer-year-v2'); localStorage.removeItem('sabeel-prayer-year-v3'); } catch (e) { /* the year view's stored data (about 545 KB), no longer used */ }
var panelOn = false, viewSwitchAt = 0, panelKey = null;
function panelHold(st, now) { // near each moment the panel stays: its countdown is the clearest thing on the screen
  var c = st.centre, near = PANEL_HOLD_MIN * MIN;
  return !!c && ((c.kind !== 'sunrise' && c.at - now <= near) || (st.phase === 'iqamah' && now - st.phaseFrom < near));
}
function chooseView(st, now, na, full) { // the panel for PANEL_SECONDS, the dial for DIAL_SECONDS
  var can = !na && !full && !!st.key && !!PREPARED[st.key];
  if (FORCE_VIEW) { panelOn = can && FORCE_VIEW === 'panel'; return; }
  if (!can) { panelOn = false; viewSwitchAt = 0; return; }
  if (!viewSwitchAt) { panelOn = true; viewSwitchAt = now + PANEL_SECONDS * 1000; } // a fresh page opens on the panel, the main view
  if (panelHold(st, now)) { panelOn = true; viewSwitchAt = now + PANEL_SECONDS * 1000; } // after the hold, the panel still gets its full turn
  else if (now >= viewSwitchAt) { panelOn = !panelOn; viewSwitchAt = now + (panelOn ? PANEL_SECONDS : DIAL_SECONDS) * 1000; }
}

var ORDER = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'], NAVY = [16, 19, 42];
function dayAfter(D) { var d = new Date(Date.UTC(D.y, D.m - 1, D.d + 1)); return PREPARED[d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate())] || null; }
// the six rows. After Isha's iqamah the whole panel turns to tomorrow, so the night shows what is coming instead of a list of finished prayers
function panelRows(st) {
  var D = PREPARED[st.key], nextN = st.centre ? st.centre.n : null, T = nextN === 'Fajr' && st.t > 720 ? dayAfter(D) : null, day = T || D, out = {};
  ORDER.forEach(function (p) {
    var r = { en: p, ar: AR[p], adhan: day.wall[p], iq: p === 'Sunrise' ? null : Logic.iqamahMinutes(day.wall[p], p) };
    if (p === 'Dhuhr' && st.fri.look) { r.en = JUMUAH_EN; r.ar = AR.Jumuah; r.adhan = st.fri.khMin; r.iq = null; }
    var ends = r.iq !== null ? r.iq : r.adhan;
    if (p === 'Dhuhr' && st.fri.look && st.t >= D.wall.Maghrib) { ends = Infinity; r.tmw = !T; } // Thursday evening: tomorrow's khutbah is still ahead, among today's finished prayers
    r.state = p === nextN ? 'next' : !T && st.t >= ends ? 'past' : 'soon'; // only one band is ever lit
    out[p] = r;
  });
  return { R: out, day: day, tomorrow: !!T };
}
function panelLabel(c) { return c.kind === 'iqamah' ? 'Iqamah in' : c.kind === 'khutbah' ? 'Khutbah in' : c.kind === 'sunrise' ? 'Sunrise in' : 'Next prayer in'; }
function t12(m) { return hm(m) + '<span class="ap">' + ap(m) + '</span>'; }
function ink(c) { return lum(c) > 150 ? '#1d150a' : '#fff6e0'; }
function skyGrad(a, b) { var st = []; for (var j = 0; j <= 6; j++) st.push(css(skyRGB(a + (b - a) * j / 6)) + ' ' + Math.round(j / 6 * 100) + '%'); return 'linear-gradient(90deg,' + st.join(',') + ')'; }
function starDots(w, h, n, seed) { var o = '', sd = seed * 7919 + 13; function rn() { sd = (sd * 9301 + 49297) % 233280; return sd / 233280; } for (var k = 0; k < n; k++) { var x = Math.round(rn() * w), y = Math.round(rn() * h); o += '<i style="position:absolute;left:' + x + 'px;top:' + y + 'px;width:' + (k % 7 ? 2 : 3) + 'px;height:' + (k % 7 ? 2 : 3) + 'px;border-radius:50%;background:#fff;opacity:' + (k % 3 ? .45 : .9) + '"></i>'; } return o; }
function groundOf(end) { return mixc(end, NAVY, lum(end) > 150 ? .52 : .74); } // the land is the band's last sky, deepened: soft slate by day, plum at dusk, near-black at night
function sunDisc(cx, cy, d, c) { return '<i class="sun" style="left:' + Math.round(cx - d) + 'px;top:' + Math.round(cy - d) + 'px;width:' + 2 * d + 'px;height:' + 2 * d + 'px;background:radial-gradient(circle closest-side,' + c + ' 0,' + c + ' 36%,rgba(255,230,170,.4) 50%,rgba(255,230,170,0) 100%)"></i>'; }
function moonDisc(cx, cy, d) { return '<i class="moon" style="left:' + Math.round(cx - d / 2) + 'px;top:' + Math.round(cy - d / 2) + 'px;width:' + d + 'px;height:' + d + 'px;box-shadow:inset ' + Math.round(d * .26) + 'px ' + Math.round(-d * .11) + 'px 0 0 #f6eacb"></i>'; }
function skyGlyph(k, x, h) { // the sun or moon where it stands at that prayer: low on the horizon at Sunrise and Maghrib, high at Dhuhr
  if (k === 'Fajr') return '<i class="glow" style="left:960px;width:320px;bottom:-60px;height:140px;background:radial-gradient(ellipse closest-side, rgba(255,196,160,.85), rgba(255,196,160,0))"></i><i class="star" style="left:' + (x + 20) + 'px;top:' + Math.round(h * .25) + 'px"></i>';
  if (k === 'Sunrise') return sunDisc(x, h * .92, 34, '#fff1c4');
  if (k === 'Dhuhr') return sunDisc(x, h * .32, 36, '#fffbe9');
  if (k === 'Asr') return sunDisc(x + 14, h * .5, 32, '#fff3cf');
  if (k === 'Maghrib') return sunDisc(x, h * .94, 36, '#ffb27a');
  return moonDisc(x, h * .45, 32);
}
function masjid(lit) { // centred on x=0, its ground line at y=112: hall, drum, onion dome with a crescent, two small domes, two minarets with balconies
  var o = '', lt = '';
  function p(d) { o += '<path class="near" d="' + d + '"></path>'; }
  function r(x, y, w, h) { o += '<rect class="near" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"></rect>'; }
  function win(x, y, w, h) { lt += '<rect class="lt" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + Math.min(w, h) / 2 + '"></rect>'; }
  r(-104, 76, 208, 38); r(-42, 60, 84, 18);
  p('M-46,60 C-48,26 -14,20 0,2 C14,20 48,26 46,60 Z'); r(-1.5, -10, 3, 14); p('M-2,-16 a6,6 0 1,0 6,9 a5,5 0 1,1 -6,-9 Z');
  [-74, 74].forEach(function (x) { p('M' + (x - 17) + ',77 A17,17 0 0 1 ' + (x + 17) + ',77 Z'); });
  [-136, 136].forEach(function (x) { r(x - 7, 40, 14, 74); r(x - 12, 54, 24, 5); r(x - 5, 26, 10, 28); p('M' + (x - 7) + ',27 L' + x + ',8 L' + (x + 7) + ',27 Z'); win(x - 2, 68, 4, 10); });
  [-86, -62, -38, 38, 62, 86].forEach(function (x) { win(x - 4, 86, 8, 15); });
  [-24, -8, 8, 24].forEach(function (x) { win(x - 3, 64, 6, 10); });
  win(-9, 92, 18, 22);
  return o + (lit ? lt : '');
}
function windowEnds(D) { return { Fajr: D.wall.Sunrise, Sunrise: D.wall.Dhuhr, Dhuhr: D.wall.Asr, Asr: D.wall.Maghrib, Maghrib: D.wall.Isha, Isha: D.wall.Midnight + (D.wall.Midnight < D.wall.Isha ? 1440 : 0) }; }
// Built only when something on it changes (a prayer passes, day and night, a new day); the countdown alone updates every second
function renderPanel(st, now) {
  var rr = panelRows(st), R = rr.R, D = rr.day, c = st.centre;
  var key = [st.key, rr.tomorrow, ORDER.map(function (k) { return R[k].state + (R[k].tmw ? 't' : ''); }).join(), c ? c.kind + c.n : '', st.fri.look, st.seventhMin].join('|');
  if (key !== panelKey) {
    panelKey = key;
    $('phead').innerHTML = rr.tomorrow ? 'Tomorrow&rsquo;s prayer times<span>' + D.weekday + ' ' + D.d + ' ' + D.monthEn + '</span>' : 'Today&rsquo;s prayer times';
    var ends = windowEnds(D), nk = null, ni = -1, GN = 10, HN = 276, TH = st.fri.look ? 840 : 784, html = '', y = 0;
    ORDER.forEach(function (k, i) { if (R[k].state === 'next') { nk = k; ni = i; } });
    var hs = nk ? Math.floor((TH - HN - GN * ((ni > 0) + (ni < 5))) / 5) : Math.floor(TH / 6);
    ORDER.forEach(function (k, i) { // the rows lie on the panel with a rule between them; the next band floats GN clear of its neighbours, on top
      var r = R[k], a = D.wall[k], b = ends[k], next = k === nk, bw = next ? 1160 : 1140;
      if (next && i > 0) y += GN;
      var bh = next ? HN : i === 5 ? TH - y : hs; // the last row takes the rounding slack, so the rows end exactly on the panel
      function at(f) { return next ? ink(skyRGB(a + (b - a) * f)) : 'var(--fg)'; } // on the sky, the ink of the sky behind it; on the panel, the card's
      function z(cls, f, inner) { return '<div class="z ' + cls + '" style="color:' + at(f) + '">' + inner + '</div>'; }
      var inner = '';
      if (next) { // the sky, a star field at night, its sun or moon, then land along the bottom with the masjid under it
        var lit = lum(mixc(skyRGB(a), skyRGB(b), .5)) < 110;
        inner = '<div class="fill" style="background:' + skyGrad(a, b) + '">' + (lum(skyRGB(a)) < 90 ? starDots(bw, bh, Math.round(bw * bh / 2600), i) : '') + '</div>' +
          '<i style="position:absolute;left:0;top:0">' + skyGlyph(k, 1118, bh * .72) + '</i>' +
          '<svg class="lnd" width="' + bw + '" height="70" viewBox="0 0 ' + bw + ' 70" style="color:' + css(groundOf(skyRGB(b))) + '">' +
          '<path class="far" d="M520,70 C600,62 660,44 760,38 C860,32 940,36 1000,30 C1060,24 1110,24 1160,28 V70 Z"></path>' +
          '<path class="near" d="M900,62 C960,58 1040,57 1160,56 V70 H900 Z"></path>' +
          '<g transform="translate(1092,7.4) scale(.45)">' + masjid(lit) + '</g></svg><div class="hl"></div>';
      } else if (i > 0 && i - 1 !== ni) inner = '<div class="dv"></div>';
      var times = z('ta', .58, t12(r.adhan)) + (r.iq !== null ? z('ti', .78, t12(r.iq)) : k === 'Sunrise' ? '' : z('ti tg', .78, r.tmw ? 'Khutbah tomorrow' : 'Khutbah time')); // the first column is always the adhan, the second the iqamah
      if (next) inner += '<div class="z nm" style="color:' + at(.08) + '">' + r.en + '<div class="an ruqaa">' + r.ar + '</div></div>' +
        '<div class="row">' + z('lb', .05, c ? panelLabel(c) : '') + '<div class="ln">' + z('u', .1, '') + times + '</div></div>';
      else inner += '<div class="row"><div class="ln">' + z('en', .05, r.en) + z('an ruqaa', .3, r.ar) + times + '</div></div>';
      html += '<div class="band ' + r.state + '" style="top:' + y + 'px;height:' + bh + 'px">' + inner + '</div>';
      y += bh + (next ? GN : 0);
    });
    $('pbands').innerHTML = html;
    $('pjum').innerHTML = st.fri.look ? '' : '<div class="dv"></div><div class="row"><div class="ln"><div class="en">' + JUMUAH_EN + '</div><div class="an ruqaa">' + AR.Jumuah + '</div><div class="ta">' + t12(st.seventhMin) + '</div><div class="ti">Every Friday</div></div></div>';
  }
  var u = $('pbands').querySelector('.next .u');
  if (u && c) odometer(u, untilText(c.at - now));
}

// ---- reloads ----
var loadedKey = null, reloadWanted = false, nextReloadTry = 0, siteVersion = null;
function checkVersion() {
  fetch('version.txt?' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : null; }).then(function (v) {
    if (v === null) return;
    if (siteVersion !== null && v !== siteVersion) reloadWanted = true;
    siteVersion = v;
  }, function () {});
}
function maybeReload(st) {
  if (testNow || !st.key) return;
  if (loadedKey === null) loadedKey = st.key;
  if (!(reloadWanted || st.key !== loadedKey) || !st.reloadAllowed || Date.now() < nextReloadTry) return;
  nextReloadTry = Date.now() + RETRY_MIN * MIN;
  fetch('version.txt?' + Date.now(), { cache: 'no-store' }).then(function (r) { if (r.ok) location.reload(); }, function () {}); // reloading while offline would leave the TV on an error page
}

// ---- the loop ----
var fullKey = null;
function tick() {
  try { renderTick(); } finally { setTimeout(tick, 1030 - nowUtc() % 1000); } // just after the second turns; an error must never stop the clock for good
}
function renderTick() {
  var now = nowUtc(), st = Logic.compute(now, PREPARED), na = st.screen === 'unavailable', full = st.screen === 'salah' || st.screen === 'khutbah';
  var dayKey = st.key + '|' + !!st.ev;
  if (dayKey !== skyDay) { skyDay = dayKey; buildSky(st.ev || FALLBACK_EV); lastSky = null; }
  var skyT = na ? (st.t === null ? 720 : st.t) : st.skyT;
  chooseView(st, now, na, full);
  setClass($('stage'), (isNight(st, Math.floor(skyT)) ? 'night' : 'day') + (panelOn ? ' pv' : '') + (full ? ' full' : '') + (st.screen === 'khutbah' ? ' frozen' : '') + (na ? ' na' : '') + (st.t === null ? ' noclock' : ''));
  renderSky(skyT);
  drawStars(full ? 'full' : panelOn ? 'panel' : 'dial');
  if (full) {
    var fk = st.screen + st.prayer;
    if (fk !== fullKey) { fullKey = fk; $('full').innerHTML = st.screen === 'khutbah' ? khutbahHtml() : salahHtml(st.prayer); }
  } else {
    fullKey = null;
    renderClock(st);
    renderSlides(st, now);
    if (!na) { renderDial(st, now); renderNext(st, now, $('nextbox')); if (panelOn) renderPanel(st, now); }
    var showNote = fetchFailed && !na && store.lastUpdated;
    setText($('note'), showNote ? 'Last updated ' + updatedText(st.offset) : '');
  }
  maybeReload(st);
}
function updatedText(offset) {
  var L = new Date(store.lastUpdated + offset * MIN), mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], m = L.getUTCHours() * 60 + L.getUTCMinutes();
  return L.getUTCDate() + ' ' + mon[L.getUTCMonth()] + ', ' + hm(m) + ' ' + ap(m);
}

['dial', 'dial-min'].forEach(function (id) { $(id).setAttribute('viewBox', [CX - CX / K, CY - CY / K, 1120 / K, 880 / K].join(' ')); });
document.fonts.ready.then(function () { minuteKey = null; lastLabels = null; }); // label widths measured before the fonts arrive would be wrong
loadStore();
tick();
loadData();
checkVersion();
setInterval(checkVersion, 30 * MIN);
