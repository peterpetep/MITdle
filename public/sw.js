// MITdle service worker (§7.5, §9): web push only, no offline caching in v1.
// Payload: { title, body, url, tag } (PushPayload in server/src/types.ts).

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'MITdle';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/icon-192.png',
      tag: data.tag || undefined,
      renotify: !!data.tag,
      data: { url: data.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // Reuse an open MITdle tab: navigate it to the target and focus it.
      for (const client of windows) {
        if (new URL(client.url).origin !== self.location.origin) continue;
        try {
          if (client.url !== target && 'navigate' in client) await client.navigate(target);
        } catch {
          /* cross-scope navigation can fail; focusing is still fine */
        }
        return client.focus();
      }
      return self.clients.openWindow(target);
    })(),
  );
});
