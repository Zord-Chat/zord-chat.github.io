/* Zord Chat's service worker. Its folder is its scope. */
const BASE = new URL('./', self.location).pathname;
const SHELL = 'zord-chat-1';
// The page and the files it names are kept at once, so even the first visit opens offline later.
async function keepShell() {
  const cache = await caches.open(SHELL);
  const res = await fetch(BASE, { cache: 'no-cache' });
  if (!res.ok) return;
  await cache.put(BASE, res.clone());
  const names = (await res.text()).match(/(?:src|href)="([^"]+)"/g) || [];
  await Promise.all(names.map((n) => n.split('"')[1]).filter((u) => u.startsWith(`${BASE}assets/`)).map((u) => cache.add(u).catch(() => {})));
}
self.addEventListener('install', (e) => e.waitUntil(keepShell().catch(() => {}).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith('social-shell-')).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

// Live pages first; the kept copy only when the network is gone.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    const live = fetch(BASE, { cache: 'no-cache' }).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(BASE, copy)).catch(() => {}); } return res; });
    event.respondWith(live.catch(async () => (await caches.match(BASE, { ignoreVary: true })) || Response.error()));
    return;
  }
  if (!url.pathname.startsWith(`${BASE}assets/`)) return; // hashed, never change
  event.respondWith(caches.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(req, copy)).catch(() => {}); }
    return res;
  })));
});

// The server speaks of /social/…, the section's address in My Zord.
const here = (path) => BASE + (/^\/social(\/|$)/.test(path || '') ? path.slice(8) : '');
self.addEventListener('push', (event) => {
  let p;
  try { p = event.data.json(); } catch { return; }
  if (!p?.title) return;
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (tabs.some((c) => c.visibilityState === 'visible' && new URL(c.url).pathname.startsWith(BASE))) return;
    await self.registration.showNotification(p.title, {
      body: p.body, tag: p.tag, renotify: !!p.tag, icon: `${BASE}icon-192.png`, badge: `${BASE}badge-96.png`,
      requireInteraction: !!p.call, vibrate: p.call ? [400, 200, 400, 200, 400] : [120], data: { path: here(p.path) },
    });
  })());
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = event.notification.data?.path || BASE;
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window' });
    const tab = tabs.find((c) => new URL(c.url).pathname.startsWith(BASE));
    if (!tab) { await self.clients.openWindow(path); return; }
    await tab.focus();
    tab.postMessage({ type: 'navigate', path: `/${path.slice(BASE.length)}` });
  })());
});
