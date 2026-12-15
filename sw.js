// AMSA service worker: caches the app shell and models so it works offline.
const CACHE = 'amsa-v10';
const ASSETS = ['./', 'index.html', 'js/app.js', 'js/amy.js', 'js/auth.js', 'js/report.js', 'js/features.js', 'js/i18n.js', 'js/behaviour.js', 'js/trends.js', 'vendor/jspdf.umd.min.js', 'js/voice-features.js', 'vendor/face-api.js', 'vendor/meyda.min.js', 'vendor/chart.umd.min.js',
  'js/vision.js', 'js/vision-engine.js', 'js/vision-worker.js', 'js/rewards.js', 'js/space-art.js', 'js/space.js', 'js/calm.js', 'js/games.js', 'js/iq.js', 'models/voice/voice-model.json',
  'models/face/tiny_face_detector_model-weights_manifest.json', 'models/face/tiny_face_detector_model.bin',
  'models/face/face_expression_model-weights_manifest.json', 'models/face/face_expression_model.bin',
  'manifest.json', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).pathname.startsWith('/api/')) return; // never cache account data
  const u = new URL(e.request.url);
  // Large, versioned model and library files: cache first, so the camera models (13 MB) load instantly after the first
  // visit and never re-download. A new app version changes CACHE and clears them.
  if (u.origin === location.origin && /\/(vendor|models\/(human|face))\//.test(u.pathname)) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })));
    return;
  }
  e.respondWith(fetch(e.request).then(r => { if (r.ok && u.origin === location.origin) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request)));
});

// Reminders: pushes carry no payload; fetch the personalised text from the server (same-origin cookie)
self.addEventListener('push', e => e.waitUntil(
  fetch('/api/reminder', { credentials: 'include' }).then(r => r.ok ? r.json() : Promise.reject())
    .catch(() => ({ title: 'AMSA check-in 💜', body: 'How are you feeling today? Log your mood in one tap.', url: '/#dashboard' }))
    .then(d => self.registration.showNotification(d.title, { body: d.body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'amsa-reminder', data: { url: d.url } }))
));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', self.location.origin).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    for (const w of ws) if (w.url.startsWith(self.location.origin)) { w.navigate(url); return w.focus(); }
    return clients.openWindow(url);
  }));
});
