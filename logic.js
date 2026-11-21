// Prayer logic: pure, no DOM. Run `node logic-check.js` from the project root after changing it.

var HIJRI_OFFSET = 0; // set to +1 or -1 when the community's start of month differs from AlAdhan
var SALAH_MINUTES = { Fajr: 7, Dhuhr: 5, Asr: 5, Maghrib: 7, Isha: 10 };
var JUMUAH_SALAH_MINUTES = 5;
var KHUTBAH_MINUTES = 30;
var ADHKAR_MINUTES = 5;
var ISHA_IQAMAH_EARLIEST = 19 * 60 + 30; // Isha's iqamah is never before 7:30 PM (7:00 PM from 2026-11-10, changed to 7:30 PM the same day)
var DST_CHANGE_HOUR = 2; // the one assumed value: NL's clocks change at 02:00 local

var Logic = (function () {
  var MIN = 60000;
  var PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
  var MAIN = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
  var ALL = MAIN.concat(['Firstthird', 'Midnight', 'Lastthird']);
  var DST_OFFSET = -150; // UTC-2:30 means DST is on; the khutbah is then at 1:30 PM instead of 12:30 PM
  var WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function keyOf(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }

  // "2026-10-30T06:37:00-02:30" -> { utc, offset, wall, key }, or null if it isn't in that form
  function parseIso(s) {
    var m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):\d\d([+-])(\d\d):(\d\d)$/.exec(s);
    if (!m) return null;
    var off = (m[6] === '-' ? -1 : 1) * (Number(m[7]) * 60 + Number(m[8]));
    return { utc: Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - off * MIN, offset: off, wall: +m[4] * 60 + +m[5], key: keyOf(+m[1], +m[2], +m[3]) };
  }

  function iqamahMinutes(adhan, prayer) { // first quarter hour at least 5 min after the adhan; Isha's never before ISHA_IQAMAH_EARLIEST
    var q = Math.ceil((adhan + 5) / 15) * 15, day = adhan - (((adhan % 1440) + 1440) % 1440); // day: minutes may be shifted a day back or forward
    return prayer === 'Isha' ? Math.max(q, day + ISHA_IQAMAH_EARLIEST) : q;
  }

  // One AlAdhan calendar entry -> the small form kept in localStorage, or null if anything about it is wrong.
  function compactDay(e) {
    try {
      var g = e.date.gregorian, h = e.date.hijri, out = { date: g.date, weekday: g.weekday.en, monthEn: g.month.en, timings: {}, hijri: { day: +h.day, month: +h.month.number, monthAr: h.month.ar, year: +h.year } };
      ALL.forEach(function (k) { out.timings[k] = e.timings[k]; });
      return prepare(out) ? out : null;
    } catch (err) { return null; }
  }

  // Parses and validates a stored day. Returns null rather than a day with possibly wrong times.
  function prepare(raw) {
    var p = /^(\d\d)-(\d\d)-(\d{4})$/.exec(raw.date);
    if (!p || WEEKDAYS.indexOf(raw.weekday) < 0 || !raw.hijri || !(raw.hijri.day >= 1 && raw.hijri.day <= 30) || !(raw.hijri.month >= 1 && raw.hijri.month <= 12) || !raw.hijri.monthAr || !raw.hijri.year) return null;
    var day = { y: +p[3], m: +p[2], d: +p[1], weekday: raw.weekday, monthEn: raw.monthEn, hijri: raw.hijri, times: {}, wall: {} };
    day.key = keyOf(day.y, day.m, day.d);
    var midnight = Date.UTC(day.y, day.m - 1, day.d);
    for (var i = 0; i < ALL.length; i++) {
      var k = ALL[i], t = parseIso(raw.timings[k]);
      if (!t) return null;
      day.times[k] = t.utc;
      var dd = t.key.split('-');
      day.wall[k] = t.wall + (Date.UTC(+dd[0], +dd[1] - 1, +dd[2]) - midnight) / 86400000 * 1440; // minutes from this day's midnight, past 1440 for times after midnight
      if (i === 0) { day.offset = t.offset; if (t.key !== day.key) return null; } // Fajr is after 2 AM, so it carries the day's new offset on DST days
      else if (MAIN.indexOf(k) >= 0 && t.offset !== day.offset) return null;
    }
    for (i = 1; i < MAIN.length; i++) if (day.times[MAIN[i]] <= day.times[MAIN[i - 1]]) return null;
    if (!(day.times.Isha < day.times.Midnight && day.times.Firstthird < day.times.Midnight && day.times.Midnight < day.times.Lastthird)) return null;
    return day;
  }

  function prepareAll(rawDays) {
    var byKey = {};
    Object.keys(rawDays).forEach(function (k) { var d = prepare(rawDays[k]); if (d) byKey[d.key] = d; });
    return byKey;
  }

  function shiftKey(day, n) {
    var t = new Date(Date.UTC(day.y, day.m - 1, day.d + n));
    return keyOf(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  }
  function wallUtc(day, h, mi, off) { return Date.UTC(day.y, day.m - 1, day.d, h, mi) - off * MIN; }

  // Which stored local day contains this instant, and which UTC offset is in force.
  function locate(utc, byKey) {
    var keys = Object.keys(byKey);
    for (var i = 0; i < keys.length; i++) {
      var D = byKey[keys[i]], prev = byKey[shiftKey(D, -1)];
      var prevOff = prev ? prev.offset : D.offset; // shortcut: if yesterday isn't stored, assume no DST change today; the next fetch stores it
      var start = wallUtc(D, 0, 0, prevOff), end = wallUtc(D, 24, 0, D.offset);
      if (utc >= start && utc < end) {
        var changeAt = D.offset !== prevOff ? wallUtc(D, DST_CHANGE_HOUR, 0, prevOff) : null;
        return { day: D, prev: prev || null, next: byKey[shiftKey(D, 1)] || null, offset: changeAt !== null && utc < changeAt ? prevOff : D.offset };
      }
    }
    return null;
  }

  function isFriday(D) { return D.weekday === 'Friday'; }
  function khutbahMin(offset) { return (offset === DST_OFFSET ? 13 : 12) * 60 + 30; }
  function khutbahUtc(D) { var m = khutbahMin(D.offset); return wallUtc(D, Math.floor(m / 60), m % 60, D.offset); }
  function iqamahUtc(D, p) { return D.times[p] + (iqamahMinutes(D.wall[p], p) - D.wall[p]) * MIN; }

  function windowsFor(D) {
    var w = [];
    function add(type, prayer, from, to) { w.push({ type: type, prayer: prayer, from: from, to: to }); }
    PRAYERS.forEach(function (p) {
      if (p === 'Dhuhr' && isFriday(D)) {
        var k = khutbahUtc(D), s = k + KHUTBAH_MINUTES * MIN, a = s + JUMUAH_SALAH_MINUTES * MIN;
        add('khutbah', 'Jumuah', k, s);
        add('salah', 'Jumuah', s, a);
        add('adhkar', 'Jumuah', a, a + ADHKAR_MINUTES * MIN);
      } else {
        var iq = iqamahUtc(D, p), se = iq + SALAH_MINUTES[p] * MIN;
        add('iqamah', p, D.times[p], iq);
        add('salah', p, iq, se);
        add('adhkar', p, se, se + ADHKAR_MINUTES * MIN);
      }
    });
    return w;
  }

  function evMinutes(D, delta, keys) {
    var o = {}, map = { First: 'Firstthird', Last: 'Lastthird' };
    keys.forEach(function (k) { o[k] = D.wall[map[k] || k] + delta; });
    return o;
  }

  function arDigits(n) { return String(n).replace(/\d/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.charAt(+d); }); }
  function hijriOf(D) {
    if (!D) return null;
    var h = D.hijri, month = h.monthAr.replace(/[ً-ْ]/g, '').replace('ذوال', 'ذو ال'); // AlAdhan's names carry partial tashkeel, and two have no space
    return { text: arDigits(h.day) + ' ' + month + ' ' + arDigits(h.year), month: h.month, day: h.day };
  }

  function clockFields(utc, offset) { // the wall clock and Gregorian date, from nothing but UTC and an offset
    var L = new Date(utc + offset * MIN);
    return { key: keyOf(L.getUTCFullYear(), L.getUTCMonth() + 1, L.getUTCDate()), weekday: WEEKDAYS[L.getUTCDay()], date: L.getUTCDate() + ' ' + MONTHS[L.getUTCMonth()] + ' ' + L.getUTCFullYear(),
             t: (utc + offset * MIN - Date.UTC(L.getUTCFullYear(), L.getUTCMonth(), L.getUTCDate())) / MIN };
  }

  function newestOffset(utc, byKey) { // the offset of the latest stored day not after now, or the earliest stored day; null if nothing is stored
    var best = null;
    Object.keys(byKey).forEach(function (k) {
      var D = byKey[k], at = D.times.Fajr;
      if (!best || (at <= utc && (best.times.Fajr > utc || at > best.times.Fajr)) || (at > utc && best.times.Fajr > utc && at < best.times.Fajr)) best = D;
    });
    return best ? best.offset : null;
  }

  function centreFor(utc, loc, active, fri) { // what the dial's centre counts down to, per the table in CLAUDE.md
    var D = loc.day, c = null, i;
    if (active && active.type === 'iqamah') {
      var dPr = active.from >= D.times.Fajr ? D : loc.prev, delta = dPr === D ? 0 : -1440;
      return { kind: 'iqamah', n: active.prayer, adhanMin: dPr.wall[active.prayer] + delta, at: active.to, atMin: iqamahMinutes(dPr.wall[active.prayer], active.prayer) };
    }
    var list = PRAYERS.map(function (p) {
      if (p === 'Dhuhr' && isFriday(D)) return { kind: 'khutbah', n: 'Dhuhr', jumuah: true, at: khutbahUtc(D), adhanMin: khutbahMin(D.offset), atMin: khutbahMin(D.offset) };
      return { kind: 'adhan', n: p, at: D.times[p], adhanMin: D.wall[p], atMin: D.wall[p] };
    });
    list.splice(1, 0, { kind: 'sunrise', n: 'Sunrise', at: D.times.Sunrise, adhanMin: D.wall.Sunrise, atMin: D.wall.Sunrise }); // after Fajr's iqamah, the countdown is to sunrise, not straight on to Dhuhr
    if (loc.next) list.push({ kind: 'adhan', n: 'Fajr', at: loc.next.times.Fajr, adhanMin: loc.next.wall.Fajr + 1440, atMin: loc.next.wall.Fajr });
    for (i = 0; i < list.length && !c; i++) if (list[i].at > utc) c = list[i];
    return c;
  }

  function fridayInfo(utc, loc) {
    var D = loc.day, N = loc.next, out = { look: false, tag: false, past: false, khMin: 0, khUtc: 0 }, F = null;
    if (D.weekday === 'Thursday' && N && isFriday(N) && utc >= D.times.Maghrib) F = N;
    if (isFriday(D) && utc < D.times.Maghrib) F = D;
    if (!F) return out;
    out.look = true; out.khMin = khutbahMin(F.offset); out.khUtc = khutbahUtc(F);
    out.tag = F !== D || utc < D.times.Sunrise; // the countdown under Jumu'ah in the Dhuhr spot, until Friday Sunrise
    out.past = F === D && utc >= out.khUtc;
    return out;
  }

  function seventhFor(loc, byKey) { // the khutbah time of the coming Friday, shown as the seventh time when the Friday look is off
    for (var i = 1; i <= 7; i++) {
      var k = shiftKey(loc.day, i), p = k.split('-');
      if (new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay() === 5) return khutbahMin(byKey[k] ? byKey[k].offset : loc.day.offset); // shortcut: uses today's offset if that Friday isn't stored; the fetch normally stores it
    }
  }

  // The whole question: given an instant and the stored days, what does the TV show?
  function compute(utc, byKey) {
    var loc = locate(utc, byKey);
    if (!loc) {
      var off = newestOffset(utc, byKey), cf = off === null ? null : clockFields(utc, off);
      return { screen: 'unavailable', phase: null, prayer: null, reloadAllowed: true, offset: off, t: cf ? cf.t : null, key: cf ? cf.key : null, weekday: cf ? cf.weekday : null, date: cf ? cf.date : null, hijri: null };
    }
    var D = loc.day, c = clockFields(utc, loc.offset);
    var wins = (loc.prev ? windowsFor(loc.prev) : []).concat(windowsFor(D));
    var active = null;
    wins.forEach(function (w) { if (!active && utc >= w.from && utc < w.to) active = w; });

    var fri = fridayInfo(utc, loc);
    var base = utc >= D.times.Maghrib ? loc.next : D; // the Hijri day begins at Maghrib
    var hijriDay = base ? byKey[shiftKey(base, HIJRI_OFFSET)] : null;

    var eve = utc >= D.times.Maghrib ? D : utc < D.times.Fajr ? loc.prev : null; // the evening running from this day's Maghrib until the next Fajr
    var eveHijri = eve ? byKey[shiftKey(eve, HIJRI_OFFSET)] : null;
    var h = hijriDay ? hijriDay.hijri : { month: 0, day: 0 }; // the Hijri date, which turns at Maghrib
    var when = { // which time-specific notices in content.js may show; screen.js ranks them, rarest first
      ashura: h.month === 1 && h.day === 10,
      arafah: h.month === 12 && h.day === 9,
      eid: (h.month === 10 && h.day === 1) || (h.month === 12 && h.day >= 10 && h.day <= 13), // Eid al-Adha with the days of tashriq, which Nabi ﷺ called days of ‘Id (Sahih al-Bukhari 987)
      dhulHijjah10: h.month === 12 && h.day <= 10,
      ramadanLast10: h.month === 9 && h.day >= 21,
      shawwal6: h.month === 10 && h.day >= 2, // the six days may be any days of Shawwal after Eid
      beedh: !!eveHijri && eveHijri.hijri.day >= 12 && eveHijri.hijri.day <= 14 && !(eveHijri.hijri.month === 12 && eveHijri.hijri.day === 12), // the evenings before the 13th-15th; not before 13 Dhu al-Hijjah, a day of tashriq when fasting is forbidden (Sahih Muslim 1141)
      friday: fri.look,
      monThu: !!eve && (eve.weekday === 'Sunday' || eve.weekday === 'Wednesday')
    };
    if (h.month === 9) when.beedh = when.monThu = false; // no voluntary-fasting reminders in Ramadan, when everyone is fasting

    var screen = active && (active.type === 'salah' || active.type === 'khutbah') ? active.type : 'normal';
    var skyT = c.t;
    if (active && active.type === 'khutbah') { var kd = clockFields(active.from, D.offset); skyT = kd.t; } // the sky freezes when the khutbah begins

    return {
      screen: screen,
      phase: active && (active.type === 'iqamah' || active.type === 'adhkar') ? active.type : null,
      phaseFrom: active ? active.from : null,
      prayer: active ? active.prayer : null,
      reloadAllowed: !active,
      offset: loc.offset, t: c.t, skyT: skyT, key: D.key, weekday: D.weekday,
      date: D.d + ' ' + D.monthEn + ' ' + D.y,
      hijri: hijriOf(hijriDay),
      fri: fri,
      when: when,
      seventhMin: fri.look ? null : seventhFor(loc, byKey),
      centre: centreFor(utc, loc, active, fri),
      ev: {
        prev: loc.prev ? evMinutes(loc.prev, -1440, ['Maghrib', 'Isha', 'First', 'Midnight', 'Last']) : null,
        cur: evMinutes(D, 0, ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha', 'First', 'Midnight', 'Last']),
        next: loc.next ? evMinutes(loc.next, 1440, ['Fajr', 'Sunrise']) : null
      }
    };
  }

  return { compute: compute, compactDay: compactDay, prepareAll: prepareAll, iqamahMinutes: iqamahMinutes, parseIso: parseIso, khutbahMin: khutbahMin };
})();

if (typeof module !== 'undefined') module.exports = Logic;
