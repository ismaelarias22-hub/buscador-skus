// ═══════════════════════════════════════════════════
// Service Worker — Buscador SKUs Sigma · v3
// · La página se pide primero a internet (así siempre llega la versión nueva)
//   y si no hay señal se usa la copia guardada.
// · Íconos y manifest: copia guardada al instante y se renueva por detrás.
// · No toca las peticiones a Google Apps Script (patógenos).
// ═══════════════════════════════════════════════════

const VERSION = '2026.12.09b';
const CACHE_NAME = 'buscador-skus-sigma-' + VERSION;
const ARCHIVOS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(ARCHIVOS.map((u) =>
        fetch(u, { cache: 'reload' }).then((r) => { if (r.ok) return cache.put(u, r); }).catch(() => {})
      )))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((nombres) => Promise.all(nombres.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

function conTiempo(promesa, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promesa.then((r) => { clearTimeout(t); resolve(r); }, (e) => { clearTimeout(t); reject(e); });
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Apps Script y otros: directo a internet

  const esPagina = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');

  if (esPagina) {
    // Red primero (máx. 4 s), si falla → copia guardada
    event.respondWith(
      conTiempo(fetch(req, { cache: 'no-store' }), 4000)
        .then((resp) => {
          if (resp && resp.ok) {
            const copia = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put('./index.html', copia));
          }
          return resp;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // Resto: copia guardada al instante y se actualiza por detrás
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(req, { ignoreSearch: true }).then((guardado) => {
        const red = fetch(req).then((resp) => {
          if (resp && resp.ok && resp.type === 'basic') cache.put(req, resp.clone());
          return resp;
        }).catch(() => guardado);
        return guardado || red;
      })
    )
  );
});
