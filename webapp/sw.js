// Offline support for /app/. Bump CACHE when the list below changes.
// The old service worker at /sw.js (scope /) is replaced by a self-removing one that the build writes; see scripts/build.mjs.
const CACHE = 'sabeel-app-v3';
const SHELL = ['./', 'assets/fonts/Jost-400-latin.woff2', 'assets/fonts/Amiri-400-arabic.woff2', 'assets/fonts/ArefRuqaa-400-arabic.woff2',
  'assets/logo-ink.png', 'assets/logo-gold.png', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon-32.png',
  '/core/config.js', '/core/logic.js'];

// Only a good response is saved, so a 404, an error page or HTML served in place of a script never replaces the last good copy.
const good = (url, res) => !!res && res.ok && (!/\.js$/.test(new URL(url).pathname) || /javascript/.test(res.headers.get('Content-Type') || ''));
const put = (key, res) => { if (good(typeof key === 'string' ? new URL(key, location).href : key.url, res)) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)); } return res; };

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return; const u = new URL(r.url);
  if (r.mode === 'navigate' && u.origin === location.origin) { const net = fetch(r).then(res => put('./', res)); e.respondWith(Promise.race([net, new Promise(ok => setTimeout(ok, 3000))]).then(res => res || caches.match('./').then(hit => hit || net)).catch(() => caches.match('./'))); return; } // the page: newest online; on weak signal the saved copy after 3 s; offline the saved copy
  const core = u.origin === location.origin && u.pathname.startsWith('/core/');
  if (u.hostname === 'api.aladhan.com' || core) { e.respondWith(fetch(r).then(res => good(r.url, res) ? put(r, res) : caches.match(r).then(hit => hit || res)).catch(() => caches.match(r))); return; } // times and the shared rules: fresh first; a bad answer falls back to the last good copy
  if (u.origin === location.origin) { e.respondWith(caches.match(r).then(hit => { const net = fetch(r).then(res => put(r, res)).catch(() => hit); return hit || net; })); } // fonts, logos, moon photos
});
