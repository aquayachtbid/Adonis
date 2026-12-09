/* Offline-Cache für Adonis. Bei Änderungen VERSION erhöhen. */
const VERSION = 'adonis-v7';
const ART = 'adonis-art-v1';
const FILES = ['./', 'index.html', 'app.js', 'data.js', 'routine.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'img/marmor.jpg', 'img/basalt.jpg', 'img/bronze.jpg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== ART).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // Netzwerk zuerst (damit Updates ankommen), sonst Cache
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(VERSION).then(x => x.put(req, c)); return r; }).catch(() => caches.match(req).then(r => r || caches.match('index.html'))));
  } else if (/fonts\.(googleapis|gstatic)\.com$|wikimedia\.org$/.test(url.hostname)) {
    // Schriften und Museumsfotos: einmal laden, dann aus dem Cache (auch offline)
    e.respondWith(caches.open(ART).then(c => c.match(req).then(r => r || fetch(req).then(res => { c.put(req, res.clone()); return res; }))));
  }
});
