/* 소통 — 문맥 통역기 서비스워커 (cache: sotong-v23) */
const CACHE = 'sotong-v23';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 외부 요청(Gemini API 등)은 절대 가로채거나 캐시하지 않는다
  if (url.origin !== self.location.origin) return;
  // Vercel Web Analytics 등 /_vercel/ 경로는 네트워크로만 보내고 캐시하지 않는다
  if (url.pathname.indexOf('/_vercel/') === 0) return;
  // 서버 함수(/api/translate, /api/check-code)는 항상 네트워크로만 — 절대 가로채거나 캐시하지 않는다
  if (url.pathname.indexOf('/api/') === 0) return;

  const isHtml = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');

  // 페이지(HTML)는 네트워크 우선 → 새 버전이 바로 반영
  if (isHtml) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
    );
    return;
  }

  // 아이콘·매니페스트 등은 캐시 우선(빠른 실행)
  e.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
