// Cloudflare Pages Function for "/" only (dist/_routes.json includes nothing else): sends smart TVs to /tv/ and everyone else,
// search engines included, to /app/. ?device=tv or ?device=app overrides the guess. Other query parameters are kept.

// A user agent matching any of these goes to the TV display. Add new TVs here, and a test in tests/router.test.mjs.
export const TV_AGENTS = [
  /Web0S/i,            // LG webOS (with a zero)
  /webOS/i,
  /NetCast/i,          // LG; the masjid's own TV says "NetCast" and "SmartTV"
  /SMART-?TV/i,        // SmartTV, and Samsung Tizen TVs (SMART-TV); "Tizen" alone is a phone or a watch, so it isn't listed
  /HbbTV/i,
  /BRAVIA/i,           // Sony
  /\bAFT[A-Z0-9]*\b/,  // Fire TV models (AFTB, AFTMM, ...): case-sensitive, so words like "craft" don't match
  /CrKey/i,            // Chromecast
  /GoogleTV/i,
  /Android TV/i,
];

const PLACES = { tv: '/tv/', app: '/app/' }; // the only two places this ever redirects to

export function isTV(ua) { return TV_AGENTS.some(re => re.test(ua || '')); }

export function onRequest({ request }) {
  const url = new URL(request.url), asked = url.searchParams.get('device');
  url.searchParams.delete('device');
  const place = PLACES[asked] || (isTV(request.headers.get('User-Agent')) ? PLACES.tv : PLACES.app);
  const query = url.searchParams.toString();
  return new Response(null, {
    status: 302,
    headers: { Location: place + (query ? '?' + query : ''), 'Cache-Control': 'no-store', Vary: 'User-Agent' },
  });
}
