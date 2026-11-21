// Offline support. Bump CACHE when the list below changes.
const CACHE = 'sabeel-v2', LOGIC = 'https://sabeelcornerbrook.netlify.app/logic.js';
const CORE = ['./', 'assets/fonts/Jost-400-latin.woff2', 'assets/fonts/Amiri-400-arabic.woff2', 'assets/fonts/ArefRuqaa-400-arabic.woff2',
  'assets/logo-ink.png', 'assets/logo-gold.png', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon-32.png'];
const put = (req, res) => { if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; };

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)
  .then(() => fetch(new Request(LOGIC, { mode: 'no-cors' })).then(res => c.put(LOGIC, res)).catch(() => {}))) // logic.js lives on the TV's site, which sends no CORS headers
  .then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return; const u = new URL(r.url);
  if (r.mode === 'navigate' && u.origin === location.origin) { const net = fetch(r).then(res => put('./', res)); e.respondWith(Promise.race([net, new Promise(ok => setTimeout(ok, 3000))]).then(res => res || caches.match('./').then(hit => hit || net)).catch(() => caches.match('./'))); return; } // the page: newest online; on weak signal the saved copy after 3 s; offline the saved copy
  if (u.hostname === 'api.aladhan.com' || r.url === LOGIC) { e.respondWith(fetch(r).then(res => put(r.url === LOGIC ? LOGIC : r, res)).catch(() => caches.match(r.url === LOGIC ? LOGIC : r))); return; } // times and the shared logic: fresh first
  if (u.origin === location.origin) { e.respondWith(caches.match(r).then(hit => { const net = fetch(r).then(res => put(r, res)).catch(() => hit); return hit || net; })); } // fonts, logos, moon photos
});
