// The prayer rules, checked against real AlAdhan days for the masjid (tests/days.json).
// Run with: node --test tests/   (or on its own: node tests/logic-check.test.js, which prints "all checks passed" or the first failure)
var assert = require('assert');
var L = require('../core/logic.js');
var RAW = require('./days.json');

var days = {}; RAW.forEach(function (r) { days[r.date] = r; });
var P = L.prepareAll(days);
function at(iso) { return L.compute(Date.parse(iso), P); }
function eq(iso, field, want) { assert.deepStrictEqual(at(iso)[field], want, iso + ' ' + field); }
function state(iso, screen, phase) { var s = at(iso); assert.deepStrictEqual([s.screen, s.phase], [screen, phase], iso); }

// Iqamah: the four examples in CLAUDE.md (minutes since midnight)
[[143, 150], [145, 150], [146, 165], [135, 150]].forEach(function (x) { assert.strictEqual(L.iqamahMinutes(x[0]), x[1]); });
// Isha's iqamah is never before 7:30 PM; later Ishas keep the quarter-hour rule; other prayers are unaffected
[[1096, 'Isha', 1170], [1130, 'Isha', 1170], [1136, 'Isha', 1170], [1200, 'Isha', 1215], [1096 - 1440, 'Isha', 1170 - 1440], [1096, 'Maghrib', 1110]].forEach(function (x) { assert.strictEqual(L.iqamahMinutes(x[0], x[1]), x[2], x.join(' ')); });

// Asr, 12 Nov 2026: adhan 14:24, iqamah 14:30, salah 5 min (2026-11-13), adhkar 5 min
var N = '-03:30';
state('2026-11-12T14:23:59' + N, 'normal', null);
state('2026-11-12T14:24:00' + N, 'normal', 'iqamah');
assert.strictEqual(at('2026-11-12T14:24:00' + N).centre.kind, 'iqamah');
state('2026-11-12T14:29:59' + N, 'normal', 'iqamah');
state('2026-11-12T18:50:00' + N, 'normal', 'iqamah'); // 12 Nov: Isha adhan 6:16 PM, iqamah 7:30 PM, so still waiting at 6:50
state('2026-11-12T19:30:00' + N, 'salah', null);
state('2026-11-12T14:30:00' + N, 'salah', null);
assert.strictEqual(at('2026-11-12T14:30:00' + N).prayer, 'Asr');
state('2026-11-12T14:34:59' + N, 'salah', null);
state('2026-11-12T14:35:00' + N, 'normal', 'adhkar');
assert.strictEqual(at('2026-11-12T14:41:00' + N).centre.n, 'Maghrib');
state('2026-11-12T14:39:59' + N, 'normal', 'adhkar');
state('2026-11-12T14:40:00' + N, 'normal', null);
assert.strictEqual(at('2026-11-12T14:29:00' + N).reloadAllowed, false);
assert.strictEqual(at('2026-11-12T14:35:00' + N).reloadAllowed, false);
assert.strictEqual(at('2026-11-12T14:37:00' + N).reloadAllowed, false);
assert.strictEqual(at('2026-11-12T14:50:00' + N).reloadAllowed, true);

// Maghrib: 7 minutes of salah
state('2026-11-12T17:06:59' + N, 'salah', null);
state('2026-11-12T17:07:00' + N, 'normal', 'adhkar');

// After Isha the next prayer is tomorrow's Fajr
var s = at('2026-11-12T20:00:00' + N);
assert.strictEqual(s.centre.n, 'Fajr'); assert.ok(s.centre.adhanMin > 1440);

// The Friday look: Thursday Maghrib (16:45) to Friday Maghrib (16:43)
assert.strictEqual(at('2026-11-12T16:44:59' + N).fri.look, false);
assert.strictEqual(at('2026-11-12T16:44:59' + N).seventhMin, 750);
s = at('2026-11-12T16:45:00' + N);
assert.deepStrictEqual([s.fri.look, s.fri.tag, s.fri.khMin, s.seventhMin], [true, true, 750, null]);
s = at('2026-11-13T07:27:59' + N); assert.deepStrictEqual([s.fri.look, s.fri.tag], [true, true]);
s = at('2026-11-13T07:28:00' + N); assert.deepStrictEqual([s.fri.look, s.fri.tag], [true, false]);
assert.strictEqual(at('2026-11-13T09:00:00' + N).centre.kind, 'khutbah');
state('2026-11-13T12:06:00' + N, 'normal', null); // no iqamah for the real Dhuhr on Friday
state('2026-11-13T12:29:59' + N, 'normal', null);
state('2026-11-13T12:30:00' + N, 'khutbah', null);
assert.strictEqual(at('2026-11-13T12:50:00' + N).skyT, 750); // the sky is frozen at the khutbah's start
state('2026-11-13T12:59:59' + N, 'khutbah', null);
state('2026-11-13T13:00:00' + N, 'salah', null);
assert.strictEqual(at('2026-11-13T13:00:00' + N).prayer, 'Jumuah');
state('2026-11-13T13:05:00' + N, 'normal', 'adhkar');
state('2026-11-13T13:10:00' + N, 'normal', null);
assert.strictEqual(at('2026-11-13T13:10:00' + N).fri.past, true);
assert.strictEqual(at('2026-11-13T16:42:59' + N).fri.look, true);
s = at('2026-11-13T16:43:00' + N); assert.strictEqual(s.fri.look, false); assert.strictEqual(s.seventhMin, 750);

// Friday in DST: khutbah at 1:30 PM
var D = '-02:30';
assert.strictEqual(at('2026-10-30T09:00:00' + D).fri.khMin, 810);
state('2026-10-30T13:29:59' + D, 'normal', null);
state('2026-10-30T13:30:00' + D, 'khutbah', null);

// DST nights: offsets switch at exactly 02:00 local
eq('2026-11-01T01:59:59' + D, 'offset', -150);
s = at('2026-11-01T02:00:00' + D); assert.strictEqual(s.offset, -210); assert.strictEqual(s.t, 60); // the clock reads 1:00 again
eq('2027-03-14T01:59:59' + N, 'offset', -210);
s = at('2027-03-14T02:00:00' + N); assert.strictEqual(s.offset, -150); assert.strictEqual(s.t, 180); // the clock jumps to 3:00

// Midnight after 00:00 in summer sits past 1440 on the dial
assert.strictEqual(at('2027-06-21T12:00:00' + D).ev.cur.Midnight, 1465);

// Hijri date changes at Maghrib, and across a month end
assert.strictEqual(at('2026-11-12T16:44:59' + N).hijri.text, '٢ جمادى الآخرة ١٤٤٨');
assert.strictEqual(at('2026-11-12T16:45:00' + N).hijri.text, '٣ جمادى الآخرة ١٤٤٨');
assert.strictEqual(at('2026-11-10T12:00:00' + N).hijri.month, 5);
assert.strictEqual(at('2026-11-10T17:30:00' + N).hijri.month, 6);

// No valid times: never a guess
s = L.compute(Date.parse('2026-11-12T12:00:00' + N), {});
assert.deepStrictEqual([s.screen, s.offset, s.t], ['unavailable', null, null]);
s = at('2026-11-20T12:00:00' + N); // the stored days have run out: the last known offset keeps the clock going
assert.deepStrictEqual([s.screen, s.offset, s.t, s.hijri, s.weekday, s.date], ['unavailable', -210, 720, null, 'Friday', '20 November 2026']);

// A damaged day is refused rather than shown
var bad = JSON.parse(JSON.stringify(days['12-11-2026']));
bad.timings.Fajr = bad.timings.Isha;
assert.deepStrictEqual(Object.keys(L.prepareAll({ x: bad })), []);

// Timed notices run from Maghrib until the next Fajr, except Friday's, which runs Maghrib to Maghrib
function when(iso, k, want, set) { assert.strictEqual(L.compute(Date.parse(iso), set || P).when[k], want, iso + ' ' + k); }
when('2026-11-01T19:00:00' + N, 'monThu', true);    // Sunday evening
when('2026-11-11T12:00:00' + N, 'monThu', false);   // Wednesday, before Maghrib
when('2026-11-11T19:00:00' + N, 'monThu', true);    // Wednesday evening
when('2026-11-12T04:00:00' + N, 'monThu', true);    // still that night, before Fajr
when('2026-11-12T08:00:00' + N, 'monThu', false);   // after Fajr
when('2026-11-12T19:00:00' + N, 'monThu', false);   // Thursday evening
when('2026-11-12T12:00:00' + N, 'friday', false);
when('2026-11-12T19:00:00' + N, 'friday', true);
when('2026-11-13T12:00:00' + N, 'friday', true);
when('2026-11-13T19:00:00' + N, 'friday', false);
var hd = JSON.parse(JSON.stringify(days)); hd['11-11-2026'].hijri.day = 13; hd['12-11-2026'].hijri.day = 15;
var HP = L.prepareAll(hd);
when('2026-11-11T12:00:00' + N, 'beedh', false, HP);
when('2026-11-11T19:00:00' + N, 'beedh', true, HP);  // the evening of the 13th by day
when('2026-11-12T04:00:00' + N, 'beedh', true, HP);
when('2026-11-12T08:00:00' + N, 'beedh', false, HP);
when('2026-11-12T19:00:00' + N, 'beedh', false, HP); // the 15th has no evening notice
function withHijri(k, month, day) { var d = JSON.parse(JSON.stringify(days)); d[k].hijri.month = month; d[k].hijri.day = day; return L.prepareAll(d); }
var A = withHijri('12-11-2026', 1, 10); // pretend 12 Nov is 10 Muharram
when('2026-11-11T19:00:00' + N, 'ashura', true, A);   // its Hijri day begins at the Maghrib before
when('2026-11-12T12:00:00' + N, 'ashura', true, A);
when('2026-11-12T19:00:00' + N, 'ashura', false, A);
when('2026-11-12T12:00:00' + N, 'eid', true, withHijri('12-11-2026', 10, 1));
when('2026-11-12T12:00:00' + N, 'eid', true, withHijri('12-11-2026', 12, 13)); // the last day of tashriq
when('2026-11-12T12:00:00' + N, 'eid', false, withHijri('12-11-2026', 12, 14));
when('2026-11-12T12:00:00' + N, 'shawwal6', false, withHijri('12-11-2026', 10, 1)); // Eid day itself is not one of the six
when('2026-11-12T12:00:00' + N, 'shawwal6', true, withHijri('12-11-2026', 10, 2));
when('2026-11-12T12:00:00' + N, 'arafah', true, withHijri('12-11-2026', 12, 9));
when('2026-11-12T12:00:00' + N, 'dhulHijjah10', true, withHijri('12-11-2026', 12, 9));
when('2026-11-12T12:00:00' + N, 'ramadanLast10', true, withHijri('12-11-2026', 9, 21));
when('2026-11-12T12:00:00' + N, 'ramadanLast10', false, withHijri('12-11-2026', 9, 20));
when('2026-11-11T19:00:00' + N, 'beedh', false, withHijri('11-11-2026', 12, 12)); // no "fast the 13th" before a day of tashriq
when('2026-11-11T19:00:00' + N, 'beedh', true, withHijri('11-11-2026', 11, 12));
when('2026-11-11T19:00:00' + N, 'monThu', false, withHijri('12-11-2026', 9, 5)); // a Wednesday evening in Ramadan
when('2026-11-11T19:00:00' + N, 'beedh', false, (function () { var d = JSON.parse(JSON.stringify(days)); d['11-11-2026'].hijri.month = 9; d['11-11-2026'].hijri.day = 12; d['12-11-2026'].hijri.month = 9; d['12-11-2026'].hijri.day = 13; return L.prepareAll(d); })());

console.log('all checks passed');
