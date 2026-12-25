// Offline cache. Bump VERSION on every release so players get the new files, and BUILD in core.js, app.js and index.html to match.
const VERSION = 'runnel-v141';
const SHELL = ['./', 'index.html', 'style.css', 'core.js', 'app.js', 'boot.js', 'manifest.webmanifest', 'fonts/fredoka.woff2'];
const AVATARS = Array.from({ length: 40 }, (_, i) => 'icons/av/' + i + '.webp?v=2');
const OPTIONAL = ['vendor/confetti.js', 'worker-gen.js', 'icons/logo-light.png?v=106', 'icons/logo-dark.png?v=106', 'icons/logo-light-48.png?v=106', 'icons/logo-dark-48.png?v=106', 'icons/apple-touch-icon.png?v=106', 'icons/icon-192.png?v=106', 'icons/icon-any-192.png?v=106', 'icons/icon-maskable-512.png?v=106'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(async c => {
    await c.addAll(SHELL);                                       // the game must be complete to install
    await Promise.all(OPTIONAL.concat(AVATARS).map(f => c.add(f).catch(() => {}))); // a missing icon never blocks install
  }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// One cache entry per file: a query string (a shared link's ?ref=, a tracking tag) never adds another copy.
// Only a ?v= version tag is kept, since the game asks for maps and pictures by version, and a new release replaces the cache anyway.
const cacheKey = u => { const v = u.searchParams.get('v'); return u.origin + u.pathname + (v ? '?v=' + encodeURIComponent(v) : ''); };

// Network first with a 4-second limit (fresh code when online), cache as fallback (works offline).
// Only successful same-origin responses are cached.
self.addEventListener('fetch', e => {
  const req = e.request;
  const u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  // Pictures, fonts and sounds never change under the same address: answer from the cache at once, fetch only if missing.
  if (u.pathname.startsWith('/icons/') || u.pathname.startsWith('/fonts/') || u.pathname.startsWith('/sounds/')) {   // sounds too: cached the first time the game plays them, never before
    const ck = cacheKey(u);
    e.respondWith(caches.match(ck).then(hit => hit || fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(ck, copy)); } return res; })));
    return;
  }
  e.respondWith((async () => {
    try {
      const res = await Promise.race([
        fetch(req),
        new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 4000))
      ]);
      if (res.ok) {
        const copy = res.clone();
        caches.open(VERSION).then(c => c.put(cacheKey(u), copy));
      }
      return res;
    } catch (err) {
      const hit = (await caches.match(cacheKey(u))) || await caches.match(req, { ignoreSearch: true }) ||
        (req.mode === 'navigate' ? (await caches.match('./')) || await caches.match('index.html') : null);   // the page itself, from the scope root first
      if (!hit) return Response.error();
      // a copy saved after a redirect (the host sends /index.html on to /) is refused for a page load, so hand back a plain copy
      return hit.redirected ? new Response(hit.body, { status: hit.status, statusText: hit.statusText, headers: hit.headers }) : hit;
    }
  })());
});
