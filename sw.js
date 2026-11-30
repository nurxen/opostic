// Service worker: la app funciona sin conexión (los datos se sincronizan al volver la red).
const VERSION = 'opostic-v5';
const BASE = ['./', 'index.html', 'css/styles.css', 'js/app.js', 'js/db.js', 'js/logic.js', 'js/temas.js', 'js/notas.js', 'js/preparador.js', 'js/config.js',
  'js/vendor/supabase.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.hostname.endsWith('supabase.co')) return; // datos: siempre en vivo
  // Red primero para la app (así ves las actualizaciones), caché si no hay conexión
  e.respondWith(
    fetch(e.request).then((r) => {
      if (r.ok && url.origin === location.origin) {
        const copia = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copia));
      }
      return r;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match('index.html')))
  );
});
