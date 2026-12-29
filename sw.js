const name = 'raah-v15:' + self.registration.scope;
const local = path => new URL(path, self.registration.scope).href;
const home = local('index.html?v=15');
const assets = [
  home, 'style.css?v=15','review.js?v=15','ui.js?v=15','renderer.js?v=15',
  'analytics.js?v=15','manifest.webmanifest?v=15','icon.svg?v=15','icon-192.png?v=15','icon-512.png?v=15',
  'Raah.svg','still.svg','manrope.ttf','static.webp','festive.webp','github-mark.svg',
  'classic.html','classic.css','classic-renderer.js','app.js?v=15','sample.js','use.html',
  'delhi.jpg','flyover.jpg','fog-highway.mp4','night.mp4','urban.mp4','village.mp4','rider.jpg','road.jpg',
  'thumb0.jpg','thumb1.jpg','thumb2.jpg','p11259505.jpg','p15295134.jpg','p15882292.jpg','p17606290.jpg','p25460817.jpg',
  't34649177.jpg','t35165834.jpg','t36480475.jpg','v34649177.mp4','v35165834.mp4','v36480475.mp4'
].map(local);
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(name).then(cache=>cache.addAll(assets)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys
    .filter(k=>/^(raah-v|fogvision-studio-v)/.test(k) && k.endsWith(':'+self.registration.scope) && k!==name)
    .map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const r=event.request;
  if(r.method!=='GET'||!r.url.startsWith(self.registration.scope))return;
  if(r.mode==='navigate'){
    const page=r.url.split('?')[0];
    event.respondWith(fetch(r).catch(()=>caches.open(name).then(c=>c.match(assets.includes(page)?page:home))));
  }else if(assets.includes(r.url)){
    event.respondWith(caches.open(name).then(c=>c.match(r)).then(hit=>hit||fetch(r)));
  }
});
