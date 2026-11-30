// Service worker de InnovationTECH Studio.
// Permite instalar la app y que abra rápido; si no hay internet muestra una pantalla de aviso.
// Nunca guarda en caché las llamadas a /api (claves y contenido generado).

const VERSION = "its-v5";
// Grabaciones de instrumentos y efectos: se guardan aparte y no se borran al actualizar la app
// (cambia este nombre solo si cambian los archivos de /samples).
const SAMPLES = "its-samples-v1";
const MAX_ENTRIES = 120; // evita que la caché crezca sin fin con archivos de versiones anteriores

// Borra los archivos más viejos cuando la caché pasa del límite (se guardan en orden de llegada).
async function trim(cache) {
  const keys = await cache.keys();
  const extra = keys.length - MAX_ENTRIES;
  for (let i = 0; i < extra; i++) {
    const path = new URL(keys[i].url).pathname;
    if (!SHELL.includes(path)) await cache.delete(keys[i]);
  }
}
const SHELL = ["/", "/offline.html", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/favicon.ico"];
// Términos y Privacidad (lib/rutas-publicas.ts): se guardan con su propia dirección para que nunca
// reemplacen la copia de la app ("/") ni se abra la app en su lugar sin conexión.
const LEGALES = ["/terminos", "/privacidad", "/creditos"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== SAMPLES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // imágenes y videos de proveedores: directo
  if (url.pathname.startsWith("/api/")) return; // nunca en caché
  if (url.pathname.startsWith("/__/")) return; // inicio de sesión de Firebase: directo, sin caché

  // Páginas: primero la red (siempre la versión más nueva); sin conexión, la copia o el aviso.
  if (req.mode === "navigate") {
    const legal = LEGALES.find((p) => url.pathname === p || url.pathname === p + "/");
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          if (!legal || res.ok) caches.open(VERSION).then((c) => c.put(legal || "/", copy));
          return res;
        })
        .catch(async () => (await caches.match(legal || "/")) || caches.match("/offline.html"))
    );
    return;
  }

  // Grabaciones para la música, los efectos y las canciones de la biblioteca: primero la caché (así funcionan sin internet).
  if (url.pathname.startsWith("/samples/") || url.pathname.startsWith("/library/")) {
    event.respondWith(
      caches.open(SAMPLES).then((c) =>
        c.match(req).then(
          (hit) =>
            hit ||
            fetch(req).then((res) => {
              if (res.ok) c.put(req, res.clone());
              return res;
            })
        )
      )
    );
    return;
  }

  // Archivos estáticos con nombre único (/_next/static) e íconos: primero la caché.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSION).then((c) => c.put(req, copy).then(() => trim(c)));
            }
            return res;
          })
      )
    );
  }
});

// Avisos de «Sugerencias y ayuda»: llegan aunque Studio esté cerrado.
self.addEventListener("push", (event) => {
  let a = {};
  try {
    a = event.data ? event.data.json() : {};
  } catch {
    /* aviso sin datos: se muestra el texto general */
  }
  event.waitUntil(
    self.registration.showNotification(a.titulo || "InnovationTECH Studio", {
      body: a.cuerpo || "Tienes un mensaje nuevo.",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: a.etiqueta || "soporte",
      renotify: true,
      data: { url: typeof a.url === "string" && a.url.startsWith("/") ? a.url : "/" },
    })
  );
});

// Al tocar el aviso: abre Studio en el chat (o el panel, si eres el administrador).
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destino = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
      const igual = ventanas.find((v) => new URL(v.url).pathname === destino.pathname);
      if (igual) {
        igual.postMessage({ tipo: "abrir-soporte" });
        return igual.focus();
      }
      return self.clients.openWindow(destino.href);
    })
  );
});
