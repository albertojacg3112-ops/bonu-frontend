/* ============================================================
   bonü.com — Service Worker (SW-BONU v1 2026-12-11)
   Hace que bonü se pueda INSTALAR como app y cargue más rápido.
   Seguro por diseño:
   - Solo interviene en GET del mismo dominio (bonü.com).
   - Las páginas (tienda/productos) SIEMPRE se intentan primero
     en internet (network-first): el cliente ve siempre la versión
     nueva; si no hay internet, muestra la última guardada.
   - Los iconos y el manifest se guardan en la primera visita.
   - Las llamadas al backend/API y pagos NUNCA se guardan.
   ============================================================ */
const CACHE_BONU = 'bonu-app-v1';
const ARCHIVOS_FIJOS = [
  '/icon-192.png',
  '/icon-512.png',
  '/manifest.json'
];

/* Instalación: guarda los archivos fijos, no molesta si alguno falla */
self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(CACHE_BONU).then((c) =>
      Promise.allSettled(ARCHIVOS_FIJOS.map((a) => c.add(a)))
    ).then(() => self.skipWaiting())
  );
});

/* Activación: borra cachés viejas de versiones anteriores */
self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys().then((nombres) =>
      Promise.all(nombres.filter((n) => n !== CACHE_BONU).map((n) => caches.delete(n)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (evento) => {
  const peticion = evento.request;
  /* Solo GET y solo el mismo dominio: el API, pagos y Firebase van directo a internet */
  if (peticion.method !== 'GET') return;
  try {
    const url = new URL(peticion.url);
    if (url.origin !== self.location.origin) return;
  } catch (e) { return; }

  /* 1) Páginas de la tienda (navegación): primero internet, respaldo la guardada */
  if (peticion.mode === 'navigate' || (peticion.headers.get('accept') || '').includes('text/html')) {
    evento.respondWith(
      fetch(peticion)
        .then((respuesta) => {
          /* Guarda una copia para cuando no haya internet */
          if (respuesta && respuesta.ok) {
            const copia = respuesta.clone();
            caches.open(CACHE_BONU).then((c) => c.put(peticion, copia)).catch(() => {});
          }
          return respuesta;
        })
        .catch(() =>
          caches.match(peticion).then((g) => g || caches.match('/'))
        )
    );
    return;
  }

  /* 2) Iconos y manifest: primero lo guardado (rapidísimo), actualiza por detrás */
  const esFijo = ARCHIVOS_FIJOS.some((a) => (new URL(peticion.url)).pathname === a);
  if (esFijo) {
    evento.respondWith(
      caches.match(peticion).then((g) => {
        const red = fetch(peticion).then((r) => {
          if (r && r.ok) {
            const copia = r.clone();
            caches.open(CACHE_BONU).then((c) => c.put(peticion, copia)).catch(() => {});
          }
          return r;
        }).catch(() => g);
        return g || red;
      })
    );
    return;
  }

  /* 3) Todo lo demás del dominio: pasa normal */
});
