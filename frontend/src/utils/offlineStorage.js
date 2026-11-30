const USER_SESSION_CACHE_KEY = 'monsa_offline_user_session_v1';
const COMPLAINTS_CACHE_PREFIX = 'monsa_offline_complaints_v1_';
const NOTIFS_CACHE_KEY = 'monsa_offline_notifications_v1';

const memoryFallback = new Map();

function readStorage(key) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw !== null ? raw : (memoryFallback.get(key) ?? null);
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

function writeStorage(key, value) {
  memoryFallback.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or sandboxed iframe restrictions
  }
}

function removeStorage(key) {
  memoryFallback.delete(key);
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

function normalizeScopeKey(scopeKey) {
  return String(scopeKey || 'default')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_');
}

export function saveOfflineUserSession(user) {
  if (!user) {
    removeStorage(USER_SESSION_CACHE_KEY);
    return;
  }
  try {
    writeStorage(
      USER_SESSION_CACHE_KEY,
      JSON.stringify({
        user,
        cachedAt: new Date().toISOString(),
      })
    );
  } catch {
    // Ignore serialization errors
  }
}

export function loadOfflineUserSession() {
  try {
    const raw = readStorage(USER_SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.user ? parsed : null;
  } catch {
    return null;
  }
}

export function saveOfflineComplaints(items, scopeKey = 'default') {
  const safeItems = Array.isArray(items) ? items : [];
  const key = `${COMPLAINTS_CACHE_PREFIX}${normalizeScopeKey(scopeKey)}`;
  const payload = {
    items: safeItems,
    count: safeItems.length,
    cachedAt: new Date().toISOString(),
  };
  try {
    writeStorage(key, JSON.stringify(payload));
  } catch {
    // If quota exceeded (e.g. large base64 photos), store stripped text-only fallback copy
    try {
      const compactItems = safeItems.map((item) => ({
        ...item,
        photo_data: undefined,
        resolution_photo: undefined,
        audio_evidence: undefined,
      }));
      writeStorage(
        key,
        JSON.stringify({
          items: compactItems,
          count: compactItems.length,
          cachedAt: payload.cachedAt,
          compact: true,
        })
      );
    } catch {
      // Ignore if storage completely unavailable
    }
  }
  return payload;
}

export function loadOfflineComplaints(scopeKey = 'default') {
  const key = `${COMPLAINTS_CACHE_PREFIX}${normalizeScopeKey(scopeKey)}`;
  try {
    const raw = readStorage(key);
    if (!raw) return { items: [], count: 0, cachedAt: '' };
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) {
      return { items: [], count: 0, cachedAt: '' };
    }
    return {
      items: parsed.items,
      count: parsed.items.length,
      cachedAt: parsed.cachedAt || '',
    };
  } catch {
    return { items: [], count: 0, cachedAt: '' };
  }
}

export function saveOfflineNotifications(items, unreadCount = 0) {
  const safeItems = Array.isArray(items) ? items : [];
  try {
    writeStorage(
      NOTIFS_CACHE_KEY,
      JSON.stringify({
        items: safeItems,
        unreadCount: Number(unreadCount || 0),
        cachedAt: new Date().toISOString(),
      })
    );
  } catch {
    // Ignore
  }
}

export function loadOfflineNotifications() {
  try {
    const raw = readStorage(NOTIFS_CACHE_KEY);
    if (!raw) return { items: [], unreadCount: 0, cachedAt: '' };
    const parsed = JSON.parse(raw);
    return {
      items: Array.isArray(parsed?.items) ? parsed.items : [],
      unreadCount: Number(parsed?.unreadCount || 0),
      cachedAt: parsed?.cachedAt || '',
    };
  } catch {
    return { items: [], unreadCount: 0, cachedAt: '' };
  }
}

export function clearOfflineUserData() {
  removeStorage(USER_SESSION_CACHE_KEY);
  removeStorage(NOTIFS_CACHE_KEY);

  for (const key of Array.from(memoryFallback.keys())) {
    if (key.startsWith(COMPLAINTS_CACHE_PREFIX)) {
      memoryFallback.delete(key);
    }
  }

  try {
    const toRemove = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(COMPLAINTS_CACHE_PREFIX)) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore
  }

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const controller = navigator.serviceWorker.controller;
      if (controller) {
        controller.postMessage({ type: 'CLEAR_USER_DATA_CACHE' });
      }
      navigator.serviceWorker.getRegistration?.().then((reg) => {
        reg?.active?.postMessage({ type: 'CLEAR_USER_DATA_CACHE' });
      }).catch(() => {});
    }
  } catch {
    // Ignore
  }
}

export function collectRuntimeAssetUrls() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return [];
  const urls = new Set(['./', './index.html', './manifest.json']);
  try {
    document.querySelectorAll('script[src]').forEach((el) => {
      const src = el.getAttribute('src');
      if (src) urls.add(new URL(src, window.location.href).href);
    });
    document.querySelectorAll('link[rel="stylesheet"][href], link[rel="modulepreload"][href]').forEach((el) => {
      const href = el.getAttribute('href');
      if (href) urls.add(new URL(href, window.location.href).href);
    });
  } catch {
    // Ignore URL parsing errors
  }
  return Array.from(urls);
}

export function precacheActiveBundleAssets(registration) {
  const urls = collectRuntimeAssetUrls();
  if (!urls.length) return;
  try {
    const target =
      registration?.active ||
      (typeof navigator !== 'undefined' ? navigator.serviceWorker?.controller : null);
    target?.postMessage({ type: 'PRECACHE_URLS', urls });
  } catch {
    // Ignore
  }
}

export function requestOfflineBackgroundSync() {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.ready
      .then((reg) => {
        if (reg && 'sync' in reg) {
          return reg.sync.register('monsa-sync-offline-complaints');
        }
        return undefined;
      })
      .catch(() => {});
  } catch {
    // Background Sync not supported on this browser; fallback to online event listener
  }
}

export function formatOfflineCacheTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}
