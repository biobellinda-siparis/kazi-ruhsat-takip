// Uygulama dosyalarını önbelleğe alır: önce ağdan dener (her zaman güncel sürüm), bağlantı yoksa önbellekten açar.
// Veriler (Supabase) ve harita karoları önbelleğe alınmaz.
const ONBELLEK = "kazi-ruhsat-v1";
self.addEventListener("install", (e) => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((yanit) => {
      const kopya = yanit.clone();
      caches.open(ONBELLEK).then((c) => c.put(e.request, kopya));
      return yanit;
    }).catch(() => caches.match(e.request))
  );
});
