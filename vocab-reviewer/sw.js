const CACHE_NAME = 'vocab-reviewer-v1';
// 使用绝对路径，兼容本地和 Vercel 部署
const ASSETS = [
  '/',
  '/vocab-reviewer.html',
  '/manifest.json',
  '/assets/app.js',
  '/assets/charts.js',
  '/assets/icon-192.svg',
  '/_shared/fonts/InstrumentSans-Regular.ttf',
  '/_shared/fonts/InstrumentSans-Bold.ttf',
  '/_shared/fonts/GeistMono-Regular.ttf',
  '/_shared/js/echarts.min.js'
];

// 安装时缓存所有资源
self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      return cache.addAll(ASSETS);
    })
  );
  self.skipWaiting();
});

// 激活时清除旧缓存
self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys.filter(function(key) { return key !== CACHE_NAME; })
            .map(function(key) { return caches.delete(key); })
      );
    })
  );
  self.clients.claim();
});

// 网络请求优先，失败回退缓存
self.addEventListener('fetch', function(event) {
  event.respondWith(
    fetch(event.request)
      .then(function(response) {
        if (event.request.method === 'GET') {
          var clone = response.clone();
          caches.open(CACHE_NAME).then(function(cache) {
            cache.put(event.request, clone);
          });
        }
        return response;
      })
      .catch(function() {
        return caches.match(event.request).then(function(cached) {
          return cached || caches.match('/vocab-reviewer.html').then(function(fallback) {
            return fallback || new Response('离线状态，暂不可用', { status: 503 });
          });
        });
      })
  );
});
