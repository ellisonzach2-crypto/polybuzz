const CACHE = 'polybuzz-v41';
const PORTRAITS = 'polybuzz-portraits-v3';
const ASSETS = [
  '/', '/index.html', '/styles.css', '/saves.js', '/app.js', '/memory.js', '/pc.js', '/replies.js', '/voice.js', '/voice-worker.js', '/about.js', '/texts.js', '/call.js', '/ear-worker.js', '/mic-worklet.js', '/lock.js', '/safe.js', '/old-characters.json',
  '/manifest.json', '/icon-192.svg', '/icon-512.svg', '/icon-192.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      // Only our own old versions: the downloaded voice and chat AIs live in other caches and stay.
      Promise.all(keys.filter(k => k.startsWith('polybuzz-') && k !== CACHE && k !== PORTRAITS).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// "She texted you": sent by the server only when a reply was not picked up. Never contains the message itself.
self.addEventListener('push', e => {
  let data = {};
  try { data = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(data.name || 'PolyBuzz', {
    body: data.body || 'You have a new message',
    icon: '/icon-192.png', badge: '/icon-192.png', tag: data.key || 'reply', data: { key: data.key },
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const key = e.notification.data?.key || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    if (list[0]) { list[0].postMessage({ open: key }); return list[0].focus(); }
    return self.clients.openWindow('/?chat=' + encodeURIComponent(key));
  }));
});

function store(cacheName, request, resp) {
  if (resp && resp.ok && resp.type === 'basic') {
    const clone = resp.clone();
    caches.open(cacheName).then(c => c.put(request, clone)).catch(() => {});
  }
  return resp;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  // Only same-origin GETs. AI calls, model downloads and the API always go straight to the network.
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // Portraits never change: cache-first.
  if (url.pathname.startsWith('/portraits/')) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(resp => store(PORTRAITS, req, resp)))
    );
    return;
  }

  // App shell: network-first so new deploys show up immediately; cache for offline.
  const page = req.mode === 'navigate';
  // While the free host wakes up it answers with its own waiting page. That one must never replace the app.
  const fresh = fetch(req).then(resp => {
    if (page && !resp.headers.has('cross-origin-embedder-policy')) throw new Error('host is waking up');
    return store(CACHE, req, resp);
  });
  const saved = () => (page ? caches.match('/index.html') : caches.match(req).then(hit => hit || caches.match(req, { ignoreSearch: true })));
  // The saved app opens after 4 seconds without an answer, so a slow start never shows an empty screen.
  const late = page ? new Promise(resolve => setTimeout(resolve, 4000)).then(saved).then(hit => hit || fresh) : new Promise(() => {});
  e.respondWith(Promise.race([fresh, late]).catch(() => saved().then(hit => hit || fetch(req))));
});
