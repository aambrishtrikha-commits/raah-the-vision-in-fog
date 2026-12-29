const cacheName = 'raah-v14:' + self.registration.scope;
const assets = [
  './index.html?v=14', './use.html', './style.css?v=13', './app.js?v=14', './renderer.js?v=13', './sample.js', './analytics.js',
  './manifest.webmanifest', './logo.svg', './icon.svg', './icon-192.png', './icon-512.png', './github-mark.svg'
].map(path => new URL(path, self.registration.scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => /^(raah-v|fogvision-studio-v)/.test(key) && key.endsWith(':' + self.registration.scope) && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.open(cacheName).then(cache => cache.match(assets.includes(request.url) ? request.url : assets[0]))));
  } else if (assets.includes(request.url)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(request)).then(response => response || fetch(request)));
  }
});
