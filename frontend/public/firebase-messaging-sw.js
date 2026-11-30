/* ==========================================================================
 * SI-PAKAINGE MONSA — Firebase Cloud Messaging (FCM) Service Worker
 * UPTD SPF SD Negeri Unggulan Mongisidi 1 Makassar
 *
 * Menerima notifikasi push real-time (FCM Web Push) maupun pesan status
 * dari aplikasi utama saat admin/petugas sekolah memperbarui status pengaduan.
 * Tidak menyimpan API key secara hardcoded; konfigurasi runtime dikirim dari
 * jendela aplikasi melalui postMessage.
 * ========================================================================== */

let runtimeFirebaseConfig = null;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function buildNotificationOptions(payloadData = {}) {
  const title =
    payloadData.title ||
    (payloadData.ticketCode
      ? `Status Pengaduan ${payloadData.ticketCode} Diperbarui`
      : 'Pembaruan Status Pengaduan · SI-PAKAINGE MONSA');

  const body =
    payloadData.body ||
    payloadData.message ||
    (payloadData.newStatus
      ? `Status pengaduan Anda kini: ${payloadData.newStatus}. Ketuk untuk melihat rincian tindak lanjut sekolah.`
      : 'Admin sekolah telah memperbarui status laporan pengaduan Anda.');

  const ticketCode = payloadData.ticketCode || payloadData.ticket_code || '';
  const tag = ticketCode ? `monsa-status-${ticketCode}` : 'monsa-status-update';
  const targetUrl = payloadData.clickAction || payloadData.url || './#/pantau';

  return {
    title,
    options: {
      body,
      icon: './icon-192.png',
      badge: './icon-192.png',
      tag,
      renotify: true,
      requireInteraction: false,
      vibrate: [140, 60, 140],
      data: {
        url: targetUrl,
        ticketCode,
        complaintId: payloadData.complaintId || '',
        previousStatus: payloadData.previousStatus || '',
        newStatus: payloadData.newStatus || '',
        category: payloadData.category || '',
      },
    },
  };
}

// Receive runtime config or foreground-bridged status notifications
self.addEventListener('message', (event) => {
  const msg = event.data || {};
  if (msg.type === 'INIT_FCM_CONFIG' && msg.config) {
    runtimeFirebaseConfig = msg.config;
    return;
  }

  if (msg.type === 'SHOW_STATUS_NOTIFICATION' && msg.payload) {
    const { title, options } = buildNotificationOptions(msg.payload);
    event.waitUntil(self.registration.showNotification(title, options));
  }
});

// Handle standard Web Push / Firebase Cloud Messaging background payloads
self.addEventListener('push', (event) => {
  let raw = {};
  if (event.data) {
    try {
      raw = event.data.json();
    } catch {
      raw = { body: event.data.text() };
    }
  }

  const notifPart = raw.notification || {};
  const dataPart = raw.data || {};
  const merged = {
    ...dataPart,
    title: notifPart.title || dataPart.title || raw.title,
    body: notifPart.body || dataPart.body || dataPart.message || raw.body,
    clickAction:
      raw.fcmOptions?.link ||
      notifPart.click_action ||
      dataPart.clickAction ||
      './#/pantau',
  };

  const { title, options } = buildNotificationOptions(merged);

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((clients) => {
          clients.forEach((client) => {
            client.postMessage({
              type: 'FCM_STATUS_UPDATE_RECEIVED',
              payload: merged,
            });
          });
        }),
    ])
  );
});

// Open or focus the app at the Pantau Pengaduan tab when user clicks notification
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const notifData = event.notification.data || {};
  const targetUrl = notifData.url || './#/pantau';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            client.postMessage({
              type: 'FCM_NOTIFICATION_CLICKED',
              payload: notifData,
            });
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return null;
      })
  );
});
