// Offline cache. Bump VERSION on every release so players get the new files, and BUILD in core.js, app.js and index.html to match.
const VERSION = 'runnel-v76';
const SHELL = ['./', 'index.html', 'style.css', 'core.js', 'app.js', 'boot.js', 'manifest.webmanifest', 'fonts/fredoka.woff2'];
const OPTIONAL = ['vendor/confetti.js', 'worker-gen.js', 'icons/logo-light.png', 'icons/logo-dark.png', 'icons/logo-light-48.png', 'icons/logo-dark-48.png', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-any-192.png', 'icons/icon-maskable-512.png'];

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

// Daily reminder: the server sends an empty push at the time the player chose; the words are made here.
self.addEventListener('push', e => {
  const d = new Date(), k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const n = Math.round((Date.parse(k) - Date.parse('2026-12-11')) / 864e5) + 1;
  const lines = ['Today\u2019s fires are lit. Runnel #' + n + ' is ready.', 'Runnel #' + n + ' is waiting: three new maps, three fires to put out.', 'New day, new river. Runnel #' + n + ' is ready.'];
  e.waitUntil(self.registration.showNotification('Runnel', { body: lines[n % lines.length], icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'runnel-daily', data: { url: './' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if ('focus' in c) return c.focus();
    return self.clients.openWindow('./');
  }));
});
