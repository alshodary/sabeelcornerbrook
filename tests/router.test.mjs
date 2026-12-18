// The device router at "/" (functions/index.js). Run with: node --test
import test from 'node:test';
import assert from 'node:assert';
import { onRequest } from '../functions/index.js';

const go = (path, ua) => onRequest({ request: new Request('https://sabeelcornerbrook.pages.dev' + path, { headers: ua === undefined ? {} : { 'User-Agent': ua } }) });

const APP = {
  iPhone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  'Android phone': 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  iPad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  'Android tablet': 'Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Windows desktop': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0',
  'Mac desktop': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Googlebot: 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  Bingbot: 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
  'Samsung Tizen phone (no SMART-TV)': 'Mozilla/5.0 (Linux; Tizen 2.3; SAMSUNG SM-Z130H) AppleWebKit/537.3 (KHTML, like Gecko) Version/2.3 Mobile Safari/537.3',
  'a word containing "aft"': 'CraftBrowser/1.0 (Windows NT 10.0)',
  'empty user agent': '',
  'no user agent header': undefined,
  'unknown user agent': 'curl/8.4.0',
};
const TV = {
  // measured on the masjid's LG 65NANO90UNA (webOS 5) on 2026-11-08
  'the masjid TV (LG 65NANO90UNA)': 'Mozilla/5.0 (Linux; NetCast; U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/79.0.3945.79 Safari/537.36 SmartTV/10.0 Colt/2.0',
  'LG webOS': 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/87.0.4280.88 Safari/537.36 WebAppManager',
  'LG NetCast': 'Mozilla/5.0 (DirectFB; Linux; armv7l) AppleWebKit/534.26+ (KHTML, like Gecko) Version/5.0 Safari/534.26+ LG Browser/5.00.00(+mouse+3D+SCREEN+TUNER; LGE; 42LM6700-UA; 04.02.00; 0x00000001;); LG NetCast.TV-2012',
  'Samsung Tizen TV': 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.0 TV Safari/537.36',
  'Fire TV': 'Mozilla/5.0 (Linux; Android 9; AFTMM Build/PS7633) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.230 Mobile Safari/537.36',
  'Sony Bravia': 'Mozilla/5.0 (Linux; Android 10; BRAVIA 4K VH2) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/96.0.4664.104 Safari/537.36',
  HbbTV: 'Mozilla/5.0 (Linux; U) HbbTV/1.5.1 (+DRM; Philips; TV; 2019; Model)',
  Chromecast: 'Mozilla/5.0 (X11; Linux armv7l) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.120 Safari/537.36 CrKey/1.56.500000',
};

function same(res, location) {
  assert.strictEqual(res.status, 302);
  assert.strictEqual(res.headers.get('Location'), location);
  assert.strictEqual(res.headers.get('Cache-Control'), 'no-store');
  assert.strictEqual(res.headers.get('Vary'), 'User-Agent');
}

for (const [name, ua] of Object.entries(APP)) test(`${name} goes to /app/`, () => same(go('/', ua), '/app/'));
for (const [name, ua] of Object.entries(TV)) test(`${name} goes to /tv/`, () => same(go('/', ua), '/tv/'));

test('?device= overrides the user agent, and the other parameters stay', () => {
  same(go('/?device=tv&x=1', APP.iPhone), '/tv/?x=1');
  same(go('/?device=app', TV['the masjid TV (LG 65NANO90UNA)']), '/app/');
  same(go('/?x=1&device=tv&now=2026-12-18T12%3A40%3A00-03%3A30', ''), '/tv/?x=1&now=2026-12-18T12%3A40%3A00-03%3A30');
});

test('only the two fixed paths: an unknown ?device= or an address in the query never becomes the destination', () => {
  same(go('/?device=https://evil.example/', APP.iPhone), '/app/');
  same(go('/?device=//evil.example', TV.HbbTV), '/tv/');
  for (const ua of [...Object.values(APP), ...Object.values(TV)]) assert.match(go('/?next=//evil.example', ua).headers.get('Location'), /^\/(app|tv)\/(\?|$)/);
});
