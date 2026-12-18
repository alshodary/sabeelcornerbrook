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
