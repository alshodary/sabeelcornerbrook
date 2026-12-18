// The settings in core/config.js and the Hijri offset. Run with: node --test tests/
var test = require('node:test'), assert = require('node:assert');
var CFG = require('../core/config.js'), L = require('../core/logic.js');
var days = {}; require('./days.json').forEach(function (r) { days[r.date] = r; });
var P = L.prepareAll(days);
function hijriAt(iso) { return L.compute(Date.parse(iso), P).hijri; }

test('the AlAdhan query is built from config.js, unchanged from before the move', function () {
  assert.strictEqual(CFG.API, 'https://api.aladhan.com/v1/calendar/');
  assert.strictEqual(CFG.PARAMS, '?latitude=48.96135307829145&longitude=-57.93020316715836&method=2&school=0&latitudeAdjustmentMethod=3&midnightMode=1&timezonestring=America/St_Johns&iso8601=true&calendarMethod=HJCoSA');
});

test('the khutbah times come from config.js', function () {
  assert.strictEqual(L.khutbahMin(CFG.DST_OFFSET), CFG.KHUTBAH_DST);
  assert.strictEqual(L.khutbahMin(-210), CFG.KHUTBAH_STANDARD);
});

test('HIJRI_OFFSET 0, +1 and -1 move the Hijri date by a day, across a month end', function () {
  try {
    CFG.HIJRI_OFFSET = 0;
    assert.strictEqual(hijriAt('2026-11-12T12:00:00-03:30').text, '٢ جمادى الآخرة ١٤٤٨');
    CFG.HIJRI_OFFSET = 1;
    assert.strictEqual(hijriAt('2026-11-12T12:00:00-03:30').text, '٣ جمادى الآخرة ١٤٤٨');
    CFG.HIJRI_OFFSET = -1;
    assert.strictEqual(hijriAt('2026-11-12T12:00:00-03:30').text, '١ جمادى الآخرة ١٤٤٨');
    var h = hijriAt('2026-11-11T12:00:00-03:30'); // 1 Jumada al-Akhirah, a day back: the last day of the month before
    assert.deepStrictEqual([h.month, h.day], [5, 30]);
  } finally { CFG.HIJRI_OFFSET = 0; }
});

test('the AlAdhan query, coordinates and masjid rules are written only in core/config.js', function () {
  var fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
  var files = ['core/logic.js', 'core/content.js', 'tv/index.html', 'tv/screen.js', 'webapp/index.html', 'webapp/sw.js'];
  var settings = /api\.aladhan\.com\/v1|48\.961353|57\.930203|latitudeAdjustmentMethod=|calendarMethod=|\bvar (HIJRI_OFFSET|ISHA_IQAMAH_EARLIEST|SALAH_MINUTES|KHUTBAH_MINUTES|DST_CHANGE_HOUR|DST_OFFSET)\b/;
  files.forEach(function (f) { var m = settings.exec(fs.readFileSync(path.join(root, f), 'utf8')); assert.strictEqual(m && m[0], null, f + ' has its own copy of a setting'); });
});

test("Fajr's iqamah is the first quarter hour at least 10 minutes after the adhan; the other prayers keep 5", function () {
  var m = function (h, mi) { return h * 60 + mi; };
  assert.strictEqual(CFG.IQAMAH_MIN_MINUTES.Fajr, 10);
  [[m(6, 20), m(6, 30)], [m(6, 21), m(6, 45)], [m(6, 25), m(6, 45)], [m(6, 15), m(6, 30)], [m(6, 32), m(6, 45)], [m(6, 36), m(7, 0)]].forEach(function (x) {
    assert.strictEqual(L.iqamahMinutes(x[0], 'Fajr'), x[1], 'Fajr adhan ' + x[0]);
  });
  assert.strictEqual(L.iqamahMinutes(m(14, 25), 'Asr'), m(14, 30)); // exactly 5 minutes is still enough for the others
  assert.strictEqual(L.iqamahMinutes(m(14, 26), 'Dhuhr'), m(14, 45));
  var s = L.compute(Date.parse('2026-11-12T05:56:00-03:30'), P); // 12 Nov: Fajr 5:55, so iqamah 6:15 (5:55 + 10 = 6:05, next quarter 6:15); it was 6:00
  assert.deepStrictEqual([s.phase, s.centre.atMin], ['iqamah', m(6, 15)]);
});
