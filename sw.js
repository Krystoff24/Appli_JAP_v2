const CACHE_NAME = 'jap-padel-pro-v130';
const ASSETS = [
  './','./index.html','./manifest.json','./icon.png',
  './extensions.js','./extensions.js?v=78','./pro-features.js','./pro-features.js?v=14','./jap-enhancements.js','./jap-enhancements.js?v=3','./jap-mobile-sync.js','./jap-mobile-sync.js?v=76','./jap-documents.js','./jap-documents.js?v=12','./jap-operations.js','./jap-operations.js?v=1','./joueurs.html','./manifest-joueurs.json',
  './jap-header.webp','./jap-footer.webp','./jap-theme-color.png.png','./jap-theme-mono.png.png','./qr.js','./qrcode.min.js',
  './assets/terrain-1.webp','./assets/terrain-2.webp',
  './assets/terrain-3.webp','./assets/terrain-4.webp'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('jap-padel-pro-') && key !== CACHE_NAME).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      const copy=response.clone(); caches.open(CACHE_NAME).then(cache=>cache.put(request,copy)); return response;
    }).catch(()=>caches.match(request).then(cached=>cached || caches.match('./index.html'))));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response && response.ok) { const copy=response.clone(); caches.open(CACHE_NAME).then(cache=>cache.put(request,copy)); }
    return response;
  })));
});

self.addEventListener('message',event=>{if(event.data?.type==='JAP_SKIP_WAITING')event.waitUntil(self.skipWaiting());});
