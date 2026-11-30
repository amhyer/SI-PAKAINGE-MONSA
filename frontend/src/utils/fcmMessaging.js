import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported as isFirebaseMessagingSupported,
  onMessage,
} from 'firebase/messaging';
import { getFirebaseServices } from '../firebase';

const FCM_DEVICE_ID_KEY = 'monsa_fcm_web_device_id';
const FCM_TOKEN_CACHE_KEY = 'monsa_fcm_web_token_cache';
const FCM_BROADCAST_CHANNEL = 'monsa-fcm-status-updates';

let cachedMessaging = null;
let cachedSwRegistration = null;

export function getNotificationPermissionState() {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission || 'default';
}

export function getOrCreateWebDeviceId() {
  if (typeof window === 'undefined') return 'web_ssr';
  try {
    const existing = localStorage.getItem(FCM_DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{6,80}$/.test(existing)) {
      return existing;
    }
    const generated = `web_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(FCM_DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return `web_${Date.now().toString(36)}`;
  }
}

export function formatFcmTokenPreview(token) {
  const clean = String(token || '').trim();
  if (!clean) return '';
  if (clean.length <= 16) return clean;
  return `${clean.slice(0, 10)}…${clean.slice(-6)}`;
}

export function buildStatusUpdateNotificationPayload({
  complaintId = '',
  ticketCode = 'ADU-MONSA',
  category = 'Pengaduan Sekolah',
  previousStatus = 'Diterima',
  newStatus = 'Diverifikasi Piket/TPPK',
  responderRole = 'Admin Sekolah',
  staffResponse = '',
  targetUserId = '',
} = {}) {
  const cleanTicket = String(ticketCode || 'ADU-MONSA').trim();
  const cleanNewStatus = String(newStatus || 'Diproses').trim();
  const cleanPrevStatus = String(previousStatus || 'Diterima').trim();
  const cleanReply = String(staffResponse || '').trim();
  const cleanRole = String(responderRole || 'Admin Sekolah').trim();

  const title = cleanReply
    ? `Status ${cleanTicket}: ${cleanNewStatus} (${cleanRole})`.slice(0, 120)
    : `Status Pengaduan ${cleanTicket} Diperbarui`.slice(0, 120);

  const body = cleanReply
    ? `${cleanPrevStatus} → ${cleanNewStatus}. Catatan: ${cleanReply}`.slice(0, 320)
    : `Laporan ${category} (${cleanTicket}) berubah dari "${cleanPrevStatus}" menjadi "${cleanNewStatus}".`.slice(
        0,
        320
      );

  return {
    notification: {
      title,
      body,
    },
    data: {
      type: 'complaint_status_update',
      complaintId: String(complaintId || ''),
      ticketCode: cleanTicket,
      category: String(category || 'Pengaduan Sekolah'),
      previousStatus: cleanPrevStatus,
      newStatus: cleanNewStatus,
      responderRole: cleanRole,
      staffResponse: cleanReply,
      targetUserId: String(targetUserId || ''),
      clickAction: './#/pantau',
      sentAt: new Date().toISOString(),
    },
  };
}

export function parseIncomingFcmPayload(rawPayload) {
  if (!rawPayload || typeof rawPayload !== 'object') return null;
  const notif = rawPayload.notification || {};
  const data = rawPayload.data || rawPayload;
  const ticketCode = String(data.ticketCode || data.ticket_code || '').trim();
  const newStatus = String(data.newStatus || data.new_status || '').trim();
  const previousStatus = String(data.previousStatus || data.previous_status || '').trim();
  const title = String(
    notif.title ||
      data.title ||
      (ticketCode ? `Status Pengaduan ${ticketCode} Diperbarui` : 'Pembaruan Status Pengaduan')
  ).trim();
  const body = String(
    notif.body ||
      data.body ||
      data.message ||
      (newStatus ? `Status terbaru: ${newStatus}` : 'Admin sekolah memperbarui laporan Anda.')
  ).trim();

  return {
    id:
      String(data.id || '') ||
      `fcm_${ticketCode || 'msg'}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    body,
    ticketCode,
    complaintId: String(data.complaintId || data.complaint_id || ''),
    category: String(data.category || ''),
    previousStatus,
    newStatus,
    responderRole: String(data.responderRole || ''),
    targetUserId: String(data.targetUserId || ''),
    receivedAt: data.sentAt || new Date().toISOString(),
    source: rawPayload._source || 'fcm',
  };
}

export async function registerFcmServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  if (cachedSwRegistration) return cachedSwRegistration;

  try {
    const registration = await navigator.serviceWorker.register('./firebase-messaging-sw.js', {
      scope: './',
    });
    cachedSwRegistration = registration;
    const services = getFirebaseServices();
    if (services?.config) {
      const targetWorker = registration.active || registration.waiting || registration.installing;
      if (targetWorker) {
        targetWorker.postMessage({
          type: 'INIT_FCM_CONFIG',
          config: {
            projectId: services.config.projectId,
            messagingSenderId: services.config.messagingSenderId,
            appId: services.config.appId,
          },
        });
      }
    }
    return registration;
  } catch {
    return null;
  }
}

async function getFirebaseMessagingInstance() {
  if (cachedMessaging) return cachedMessaging;
  const services = getFirebaseServices();
  if (!services?.app) return null;
  try {
    const supported = await isFirebaseMessagingSupported();
    if (!supported) return null;
    cachedMessaging = getMessaging(services.app);
    return cachedMessaging;
  } catch {
    return null;
  }
}

export function getCachedFcmToken() {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(FCM_TOKEN_CACHE_KEY) || '';
  } catch {
    return '';
  }
}

export async function initializeFrontendFcm({
  user = null,
  requestPermission = false,
  vapidKeyOverride = '',
  onSaveToken,
} = {}) {
  const permissionBefore = getNotificationPermissionState();
  if (permissionBefore === 'unsupported') {
    return {
      status: 'unsupported',
      permission: 'unsupported',
      token: '',
      vapidConfigured: false,
      message: 'Browser ini belum mendukung Web Push Notification.',
    };
  }

  let permission = permissionBefore;
  if (permission === 'default' && requestPermission) {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = getNotificationPermissionState();
    }
  }

  if (permission === 'denied') {
    return {
      status: 'permission_denied',
      permission: 'denied',
      token: '',
      vapidConfigured: false,
      message:
        'Izin notifikasi diblokir browser. Aktifkan izin notifikasi pada pengaturan situs browser Anda.',
    };
  }

  if (permission !== 'granted') {
    return {
      status: 'idle',
      permission: 'default',
      token: getCachedFcmToken(),
      vapidConfigured: Boolean(vapidKeyOverride || getFirebaseServices()?.config?.vapidKey),
      message: 'Aktifkan notifikasi agar pembaruan status pengaduan dari admin langsung muncul.',
    };
  }

  const swReg = await registerFcmServiceWorker();
  const services = getFirebaseServices();
  const vapidKey = String(vapidKeyOverride || services?.config?.vapidKey || '').trim();
  const deviceId = getOrCreateWebDeviceId();

  if (!services || !vapidKey) {
    return {
      status: 'realtime_firestore_active',
      permission: 'granted',
      token: '',
      deviceId,
      vapidConfigured: false,
      message:
        'Notifikasi real-time browser & Firestore aktif. Tambahkan VITE_FIREBASE_VAPID_KEY untuk push FCM latar belakang.',
    };
  }

  const messaging = await getFirebaseMessagingInstance();
  if (!messaging) {
    return {
      status: 'realtime_firestore_active',
      permission: 'granted',
      token: '',
      deviceId,
      vapidConfigured: true,
      message: 'Notifikasi real-time aktif melalui listener Firestore & Notification API.',
    };
  }

  try {
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swReg || undefined,
    });
    if (token) {
      try {
        localStorage.setItem(FCM_TOKEN_CACHE_KEY, token);
      } catch {
        // ignore storage quota errors
      }
      if (typeof onSaveToken === 'function' && user?.uid) {
        await onSaveToken({
          userId: user.uid,
          fcmToken: token,
          deviceId,
          platform: 'web',
          deviceLabel:
            typeof navigator !== 'undefined'
              ? String(navigator.userAgent || 'Web Browser').slice(0, 80)
              : 'Web Browser',
          notificationsEnabled: true,
        }).catch(() => {});
      }
      return {
        status: 'fcm_token_active',
        permission: 'granted',
        token,
        deviceId,
        vapidConfigured: true,
        message: 'Firebase Cloud Messaging (FCM) aktif & perangkat terdaftar untuk notifikasi real-time.',
      };
    }
  } catch {
    // Graceful fallback to real-time Firestore + Browser Notification
  }

  return {
    status: 'realtime_firestore_active',
    permission: 'granted',
    token: getCachedFcmToken(),
    deviceId,
    vapidConfigured: Boolean(vapidKey),
    message: 'Notifikasi real-time aktif. Pembaruan status dari admin langsung ditampilkan.',
  };
}

export async function displayBrowserStatusNotification(notification) {
  if (!notification || getNotificationPermissionState() !== 'granted') {
    return false;
  }

  const payload = {
    title: notification.title,
    body: notification.body,
    ticketCode: notification.ticketCode,
    complaintId: notification.complaintId,
    previousStatus: notification.previousStatus,
    newStatus: notification.newStatus,
    category: notification.category,
    clickAction: './#/pantau',
  };

  try {
    const swReg = await registerFcmServiceWorker();
    if (swReg && typeof swReg.showNotification === 'function') {
      await swReg.showNotification(payload.title, {
        body: payload.body,
        icon: './icon-192.png',
        badge: './icon-192.png',
        tag: payload.ticketCode ? `monsa-status-${payload.ticketCode}` : 'monsa-status-update',
        renotify: true,
        data: {
          url: payload.clickAction,
          ticketCode: payload.ticketCode,
          complaintId: payload.complaintId,
          newStatus: payload.newStatus,
        },
      });
      return true;
    }
  } catch {
    // fall through to window Notification API
  }

  try {
    if (typeof window !== 'undefined' && typeof Notification === 'function') {
      new Notification(payload.title, {
        body: payload.body,
        icon: './icon-192.png',
        tag: payload.ticketCode ? `monsa-status-${payload.ticketCode}` : 'monsa-status-update',
      });
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function broadcastStatusUpdateNotification(statusPayload) {
  if (typeof window === 'undefined') return;
  const fcmPayload = buildStatusUpdateNotificationPayload(statusPayload);
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(FCM_BROADCAST_CHANNEL);
      ch.postMessage(fcmPayload);
      ch.close();
    } catch {
      // ignore BroadcastChannel errors in restricted contexts
    }
  }
}

export function subscribeForegroundFcmMessages(onNotification) {
  if (typeof onNotification !== 'function') return () => {};
  let disposed = false;
  let unsubFcm = null;

  getFirebaseMessagingInstance().then((messaging) => {
    if (disposed || !messaging) return;
    try {
      unsubFcm = onMessage(messaging, (payload) => {
        const parsed = parseIncomingFcmPayload({ ...payload, _source: 'fcm_foreground' });
        if (parsed) {
          onNotification(parsed);
        }
      });
    } catch {
      // ignore if browser blocks messaging listener
    }
  });

  // Also listen for background SW messages & same-origin BroadcastChannel status pushes
  const onSwMessage = (event) => {
    if (event?.data?.type === 'FCM_STATUS_UPDATE_RECEIVED' && event.data.payload) {
      const parsed = parseIncomingFcmPayload({
        data: event.data.payload,
        _source: 'fcm_sw',
      });
      if (parsed) onNotification(parsed);
    }
  };
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', onSwMessage);
  }

  let channel = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(FCM_BROADCAST_CHANNEL);
      channel.onmessage = (event) => {
        const parsed = parseIncomingFcmPayload({
          ...(event?.data || {}),
          _source: 'realtime_broadcast',
        });
        if (parsed) onNotification(parsed);
      };
    } catch {
      channel = null;
    }
  }

  return () => {
    disposed = true;
    if (typeof unsubFcm === 'function') {
      try {
        unsubFcm();
      } catch {
        // ignore
      }
    }
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
    }
    if (channel) {
      try {
        channel.close();
      } catch {
        // ignore
      }
    }
  };
}

export async function cleanupFcmOnSignOut({ userId = '', onDeleteToken } = {}) {
  const deviceId = getOrCreateWebDeviceId();
  try {
    const messaging = await getFirebaseMessagingInstance();
    if (messaging) {
      await deleteToken(messaging).catch(() => {});
    }
  } catch {
    // ignore
  }
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(FCM_TOKEN_CACHE_KEY);
    }
  } catch {
    // ignore
  }
  if (typeof onDeleteToken === 'function' && userId) {
    await onDeleteToken(userId, deviceId).catch(() => {});
  }
}
