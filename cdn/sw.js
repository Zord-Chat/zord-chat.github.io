/* Zord Chat's service worker. Its folder is its scope. */
const BASE = new URL('./', self.location).pathname;
const SHELL = 'zord-chat-3';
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
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

// Live pages first; the kept copy only when the network is gone.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // Real files (diag.html, 404.html, an APK link typed in the address bar)
    // are served as themselves; only extensionless app routes get the shell.
    if (url.pathname !== BASE && /\.[a-z0-9]+$/i.test(url.pathname)) {
      event.respondWith(fetch(req, { cache: 'no-cache' }).catch(async () => (await caches.match(req, { ignoreVary: true })) || Response.error()));
      return;
    }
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

/* A call rings again every few seconds until it is answered, declined or given up. */
const settled = new Set();
async function ringCall(p, options) {
  const en = p.lang === 'en';
  settled.delete(p.tag);
  for (let i = 0; i < 8 && !settled.has(p.tag); i += 1) {
    await self.registration.showNotification(p.title, {
      ...options, icon: /^https:\/\//.test(p.icon || '') ? p.icon : options.icon, renotify: true, requireInteraction: true, vibrate: [500, 200, 500, 200, 500],
      actions: [{ action: 'answer', title: en ? 'Answer' : 'رد' }, { action: 'decline', title: en ? 'Decline' : 'رفض' }],
      data: { ...options.data, tag: p.tag, decline: p.decline },
    });
    await new Promise((resolve) => { setTimeout(resolve, 5000); });
  }
}
/** Close a call's notification, now that it is settled. */
async function settle(tag) {
  settled.add(tag);
  (await self.registration.getNotifications({ tag })).forEach((n) => n.close());
}
/** The caller hears about it at once, without opening anything here. */
const decline = (d) => (d ? fetch(d.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'decline', call: d.call, token: d.token }) }).catch(() => {}) : null);
self.addEventListener('message', (event) => { if (event.data?.type === 'call-over' && event.data.id) event.waitUntil(settle(`call-${event.data.id}`)); });
self.addEventListener('notificationclose', (event) => { if (event.notification.data?.tag) settled.add(event.notification.data.tag); });

// The server speaks of /social/…, the section's address in My Zord.
const here = (path) => BASE + (/^\/social(\/|$)/.test(path || '') ? path.slice(8) : '');
self.addEventListener('push', (event) => {
  let p;
  try { p = event.data.json(); } catch { return; }
  if (!p?.title) return;
  if (p.tag) settled.add(p.tag); // a missed call takes the place of the ringing one
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (tabs.some((c) => c.visibilityState === 'visible' && new URL(c.url).pathname.startsWith(BASE))) return;
    const options = { body: p.body, tag: p.tag, renotify: !!p.tag, icon: `${BASE}icon-192.png`, badge: `${BASE}badge-96.png`, vibrate: [120], data: { path: here(p.path) } };
    if (p.done) { // answered or declined on another device: say so for a moment, then leave
      await self.registration.showNotification(p.title, { ...options, silent: true, renotify: false, vibrate: undefined });
      await new Promise((resolve) => { setTimeout(resolve, 2500); });
      await settle(p.tag);
      return;
    }
    await (p.call ? ringCall(p, options) : self.registration.showNotification(p.title, options));
  })());
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  if (data.tag) settled.add(data.tag);
  if (event.action === 'decline') { event.waitUntil(Promise.resolve(decline(data.decline))); return; }
  const path = `${data.path || BASE}${event.action === 'answer' ? '&answer=1' : ''}`;
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window' });
    const tab = tabs.find((c) => new URL(c.url).pathname.startsWith(BASE));
    if (!tab) { await self.clients.openWindow(path); return; }
    await tab.focus();
    tab.postMessage({ type: 'navigate', path: `/${path.slice(BASE.length)}` });
  })());
});
