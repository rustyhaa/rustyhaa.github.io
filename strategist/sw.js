// 한 번 열면 인터넷 없이도 열린다. 저장해 둔 것을 먼저 쓰고, 새 판은 통째로 받은 뒤 다음에 열 때 바꾼다.
const NAME = 'strategist-', VERSION = NAME + '5ea958f078', FILES = ["./", "./audio.js", "./cloud.js", "./daily.js", "./icon-180.png", "./icon-192.png", "./icon-512.png", "./icon-mask.png", "./levels.js", "./main.js", "./manifest.webmanifest", "./p400.woff2", "./p700.woff2", "./sim.js", "./three.min.js", "./view.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' }))))));
self.addEventListener('message', e => { if (e.data === 'go') self.skipWaiting(); });
// 같은 주소에 다른 게임도 있으니 내 것만 치운다
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith(NAME) && n !== VERSION).map(n => caches.delete(n))))));
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET' || new URL(q.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => await c.match(q.mode === 'navigate' ? './' : q, { ignoreSearch: true }) || fetch(q)));
});
