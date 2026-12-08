/* FöyPlus — service worker
 * Amaç: her yayından sonra herkesin yeni sürümü hemen alması.
 * Uygulama dosyaları (aynı adres) her açılışta sunucuya sorularak alınır (cache: 'no-cache' → ETag ile doğrulama;
 * değişmediyse sunucu 304 döner, hızlıdır). İnternet yoksa son çalışan sürüm önbellekten açılır.
 * Supabase ve diğer adreslere dokunulmaz.
 */
const CACHE = 'foyplus-app-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    } catch (err) {
      const hit = await caches.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') { const shell = await caches.match('./index.html') || await caches.match('./'); if (shell) return shell; }
      throw err;
    }
  })());
});
