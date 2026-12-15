// Offline cache. Bump VERSION on every release so players get the new files, and BUILD in core.js, app.js and index.html to match.
const VERSION = 'runnel-v61';
const SHELL = ['./', 'index.html', 'style.css', 'core.js', 'app.js', 'manifest.webmanifest', 'fonts/fredoka.woff2'];
const OPTIONAL = ['vendor/confetti.js', 'worker-gen.js', 'icons/logo-light.png', 'icons/logo-dark.png', 'icons/logo-light-48.png', 'icons/logo-dark-48.png', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-any-192.png', 'icons/icon-any-512.png', 'icons/icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(async c => {
    await c.addAll(SHELL);                                       // the game must be complete to install
    await Promise.all(OPTIONAL.map(f => c.add(f).catch(() => {}))); // a missing icon never blocks install
  }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Network first with a 4-second limit (fresh code when online), cache as fallback (works offline).
// Only successful same-origin responses are cached.
self.addEventListener('fetch', e => {
  const req = e.request;
  const u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    try {
      const res = await Promise.race([
        fetch(req),
        new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 4000))
      ]);
      if (res.ok) {
        const copy = res.clone();
        caches.open(VERSION).then(c => c.put(req, copy));
      }
      return res;
    } catch (err) {
      const hit = await caches.match(req, { ignoreSearch: true });
      return hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error());
    }
  })());
});
