// Webに置いたアプリを、2回目からは通信なしでも開けるようにする。HTMLファイルを直接開く時は使わない。
const CACHE = 'geometry-visualizer-__VERSION__';

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request('./', { cache: 'reload' }))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('geometry-visualizer-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
// 通信できれば最新版、できなければ控えを使う
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => caches.open(CACHE).then((c) => c.match('./'))));
});
