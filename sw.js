const CACHE = 'bangul-decision-v8';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './dongja.jpg',
  './dongja-cut.png',
  './fortune-cookie.png',
  './fortune-cookie-cracked.png',
  './coin-front.png',
  './coin-back.png',
  './chilseong-bell.mp3',
  './tile-stack.png',
  './tile-broken.png',
  './brick-whole.png',
  './brick-broken.png',
  './rock-whole.png',
  './rock-broken.png',
  './bell-whole.png',
  './bell-ring.png',
  './bangul-icon.png',
  './lotto-data.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/_vercel/')) return;

  const isHtml = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');

  // 페이지(HTML)는 항상 네트워크 우선 → 업데이트하면 바로 새 화면
  if (isHtml) {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      }).catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
    );
    return;
  }

  // 이미지·소리·데이터는 캐시 먼저 쓰되, 뒤에서 새 파일을 받아 두는 stale-while-revalidate
  e.respondWith(
    caches.match(req).then((hit) => {
      const fresh = fetch(req).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => hit);
      return hit || fresh;
    })
  );
});
