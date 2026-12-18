// The masjid's settings: the one place for where the prayer times come from and the masjid's own rules.
// Read by logic.js, the TV (tv/screen.js) and the web app (webapp/index.html).
// ES5 only: the TV's browser (Chrome 79) loads this as a classic script. Browser: the global SabeelConfig. Node: require('./config.js').
// After changing it, run `node --test tests/`.

var SabeelConfig = (function () {
  var c = {
    // AlAdhan, for the masjid's exact building pin (36 Clarence St, Corner Brook). Never a rounded value or a geocoded address.
    API: 'https://api.aladhan.com/v1/calendar/',
    LATITUDE: 48.96135307829145,
    LONGITUDE: -57.93020316715836,
    METHOD: 2,                     // ISNA: Fajr and Isha at 15°
    SCHOOL: 0,                     // Asr: Shafi, Maliki, Hanbali
    LATITUDE_ADJUSTMENT_METHOD: 3, // angle-based: Fajr and Isha capped in summer (AlAdhan's default, sent so a change on their side can't move the times)
    MIDNIGHT_MODE: 1,              // midnight and the thirds of the night are measured from Maghrib to Fajr
    TIMEZONE: 'America/St_Johns',
    CALENDAR_METHOD: 'HJCoSA',     // AlAdhan's Hijri calendar

    // The masjid's rules
    IQAMAH_MIN_MINUTES: { Fajr: 10, Dhuhr: 5, Asr: 5, Maghrib: 5, Isha: 5 }, // iqamah: the first quarter hour (:00, :15, :30, :45) at least this long after the adhan (Fajr 10 from 2026-12-18, was 5)
    HIJRI_OFFSET: 0,                                      // set to +1 or -1 when the community's start of month differs from AlAdhan
    SALAH_MINUTES: { Fajr: 7, Dhuhr: 5, Asr: 5, Maghrib: 7, Isha: 10 }, // how long the TV shows "salah in progress"
    JUMUAH_SALAH_MINUTES: 5,
    KHUTBAH_MINUTES: 30,
    ADHKAR_MINUTES: 5,
    ISHA_IQAMAH_EARLIEST: 19 * 60 + 30,                   // Isha's iqamah is never before 7:30 PM (7:00 PM from 2026-11-10, changed to 7:30 PM the same day)
    KHUTBAH_STANDARD: 12 * 60 + 30,                       // the Jumu'ah khutbah on standard time (UTC-3:30): 12:30 PM
    KHUTBAH_DST: 13 * 60 + 30,                            // and on daylight saving time (UTC-2:30): 1:30 PM
    DST_OFFSET: -150,                                     // UTC-2:30, in minutes: AlAdhan's offset when DST is on
    DST_CHANGE_HOUR: 2                                    // the one assumed value: NL's clocks change at 02:00 local
  };
  // iso8601=true is not a setting: logic.js reads each day's UTC offset (and so DST) from it
  c.PARAMS = '?latitude=' + c.LATITUDE + '&longitude=' + c.LONGITUDE + '&method=' + c.METHOD + '&school=' + c.SCHOOL +
    '&latitudeAdjustmentMethod=' + c.LATITUDE_ADJUSTMENT_METHOD + '&midnightMode=' + c.MIDNIGHT_MODE +
    '&timezonestring=' + c.TIMEZONE + '&iso8601=true&calendarMethod=' + c.CALENDAR_METHOD;
  return c;
})();

if (typeof module !== 'undefined') module.exports = SabeelConfig;
