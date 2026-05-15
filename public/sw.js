self.addEventListener('push', (event) => {
  let payload = {};

  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }

  const title = payload.title || 'BI Dashboard';
  const options = {
    body: payload.body || 'Nova atualização disponível.',
    icon: '/icon.png',
    badge: '/icon.png',
    tag: payload.cardId ? `contract-${payload.cardId}` : 'contract-notification',
    data: {
      url: payload.url || '/dashboard/contratos',
      cardId: payload.cardId || null,
      contractUrl: payload.contractUrl || null,
    },
    requireInteraction: true,
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const targetUrl = new URL(event.notification.data?.url || '/dashboard/contratos', self.location.origin).href;

  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if ('focus' in client) {
        await client.navigate(targetUrl);
        return client.focus();
      }
    }

    return clients.openWindow(targetUrl);
  })());
});

