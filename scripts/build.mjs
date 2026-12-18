// Builds the site into dist/ for Cloudflare Pages:  node scripts/build.mjs
// Node built-ins only. dist/ is build output: never commit it.
//   dist/app/   webapp/ (without webapp/dev/)
//   dist/tv/    tv/, with version.txt replaced by a hash of core/ + tv/ (tv/dev/debug.js included, so /tv/?debug works on the live site)
//   dist/core/  core/
//   dist/sw.js, dist/robots.txt, dist/_routes.json   written here
// functions/ is not copied: Pages finds it at the repo root.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const fail = msg => { console.error('build failed: ' + msg); process.exit(1); };

// every file in a folder, as paths relative to it, sorted; dotfiles and dev/ folders left out
function files(dir, rel = '') {
  return fs.readdirSync(path.join(dir, rel), { withFileTypes: true })
    .filter(e => !e.name.startsWith('.') && !(e.isDirectory() && e.name === 'dev'))
    .flatMap(e => e.isDirectory() ? files(dir, path.join(rel, e.name)) : [path.join(rel, e.name)])
    .sort();
}
function copy(from, to) { for (const f of files(path.join(ROOT, from))) { fs.mkdirSync(path.dirname(path.join(DIST, to, f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, from, f), path.join(DIST, to, f)); } }
const write = (f, text) => fs.writeFileSync(path.join(DIST, f), text);

// 1-2. a fresh dist/ with the three modules
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST);
copy('webapp', 'app');
copy('tv', 'tv');
copy('tv/dev', 'tv/dev'); // the testing panel: loaded only when the address has ?debug
copy('core', 'core');

// 3. the old phone app's service worker lived at /sw.js with scope /. Phones that installed it still run it, and it would keep
// serving the old cached page at "/", past the router. Browsers check this address for updates, so they get this one instead:
// it deletes the old caches, unregisters itself and reloads its pages. Keep it for good: it costs nothing.
const appCache = /const CACHE = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'webapp/sw.js'), 'utf8'));
if (!appCache) fail("webapp/sw.js has no const CACHE = '...'");
write('sw.js', `// The phone app moved to /app/ with its own service worker. This one replaces the old one at /sw.js: it removes itself.
// Written by scripts/build.mjs.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys()
    .then(function (keys) { return Promise.all(keys.filter(function (k) { return k.indexOf('sabeel-') === 0 && k !== '${appCache[1]}'; }).map(function (k) { return caches.delete(k); })); })
    .then(function () { return self.registration.unregister(); })
    .then(function () { return self.clients.matchAll({ type: 'window' }); })
    .then(function (pages) { pages.forEach(function (p) { p.navigate(p.url).catch(function () {}); }); }));
});
`);
write('robots.txt', 'User-agent: *\nAllow: /\n');

// 4. only "/" runs the router; everything else is served as static files
write('_routes.json', JSON.stringify({ version: 1, include: ['/'], exclude: [] }) + '\n');

// 5. the TV reloads when tv/version.txt changes, so it carries a hash of everything the TV loads: core/ and tv/
const hash = crypto.createHash('sha256');
for (const dir of ['core', 'tv']) for (const f of files(path.join(ROOT, dir))) {
  if (dir === 'tv' && f === 'version.txt') continue;
  hash.update(dir + '/' + f.split(path.sep).join('/') + '\0').update(fs.readFileSync(path.join(ROOT, dir, f)));
}
const version = hash.digest('hex').slice(0, 12);
write('tv/version.txt', version);

// 7. everything the site needs is there
const REQUIRED = ['_routes.json', 'sw.js', 'robots.txt', 'core/config.js', 'core/logic.js', 'core/content.js',
  'app/index.html', 'app/sw.js', 'app/manifest.webmanifest', 'tv/index.html', 'tv/screen.js', 'tv/style.css', 'tv/posters.js', 'tv/version.txt', 'tv/dev/debug.js'];
const missing = REQUIRED.filter(f => !fs.existsSync(path.join(DIST, f)));
if (missing.length) fail('missing ' + missing.join(', '));
if (!fs.existsSync(path.join(ROOT, 'functions/index.js'))) fail('missing functions/index.js');

// 8. ES5 guard for what the TV (Chrome 79) loads. A crude check, not a parser: comments, strings and regex literals are blanked
// out first (so "class=" inside an HTML string is fine), then the code that is left is searched for newer syntax.
function codeOnly(src) {
  let out = '', i = 0, prev = '';
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') { i = src.indexOf('*/', i + 2); i = i < 0 ? src.length : i + 2; out += ' '; continue; }
    if (c === '"' || c === "'" || (c === '/' && /[(,=:[!&|?{};+\-*%~^<>]|^$|\breturn$|\btypeof$/.test(prev))) {
      for (i++; i < src.length && src[i] !== c && src[i] !== '\n'; i++) if (src[i] === '\\') i++;
      i++; out += '""'; prev = '"'; continue;
    }
    out += c; if (!/\s/.test(c)) prev = /\w/.test(c) ? (/\w$/.test(prev) ? prev + c : c) : c; i++;
  }
  return out;
}
const ES6 = [[/=>/, 'arrow function'], [/`/, 'template literal'], [/\bconst\b/, 'const'], [/\blet\b/, 'let'], [/\bclass\b/, 'class'],
  [/\?\./, 'optional chaining'], [/\?\?/, '??'], [/\.\.\./, 'spread'], [/\b(import|export)\b/, 'import/export']];
for (const dir of ['core', 'tv']) for (const f of fs.readdirSync(path.join(DIST, dir)).filter(f => f.endsWith('.js'))) {
  const code = codeOnly(fs.readFileSync(path.join(DIST, dir, f), 'utf8'));
  for (const [re, what] of ES6) { const m = re.exec(code); if (m) fail(`${dir}/${f} uses ${what} (the TV runs Chrome 79: ES5 only), near: ${code.slice(Math.max(0, m.index - 60), m.index + 20).replace(/\s+/g, ' ')}`); }
}

console.log(`built dist/: ${files(DIST).length} files, TV version ${version}`);
