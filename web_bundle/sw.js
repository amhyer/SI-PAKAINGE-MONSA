/* ==========================================================================
 * SI-PAKAINGE MONSA — Offline-First Service Worker
 * UPTD SPF SD Negeri Unggulan Mongisidi 1 Makassar
 *
 * Strategi Caching:
 * 1. App Shell & Aset Statis (/assets/*, JS, CSS, gambar, font):
 *    Cache-First dengan pembaruan latar (Stale-While-Revalidate) agar
 *    aplikasi terbuka seketika meski perangkat tanpa akses internet.
 * 2. Navigasi Halaman (HTML):
 *    Network-First (timeout singkat 3,5 dtk) -> Fallback App Shell (index.html)
 *    tercache -> Fallback halaman offline terintegrasi.
 * 3. Data Pengaduan & Layanan Read-Only (GET /api/complaints, /api/auth/me,
 *    /api/notifications, /api/bootstrap, /api/public-recap, /api/public/fkp):
 *    Network-First (timeout 4 dtk) -> Fallback Cache Offline dengan header
 *    X-Monsa-Cache: HIT-OFFLINE.
 * 4. Privasi: Cache data pengguna (USER_DATA_CACHE) dihapus penuh saat logout
 *    melalui pesan CLEAR_USER_DATA_CACHE.
 * ========================================================================== */

const SW_VERSION = 'v2.3.0';
const SHELL_CACHE = `monsa-shell-${SW_VERSION}`;
const PUBLIC_DATA_CACHE = `monsa-public-data-${SW_VERSION}`;
const USER_DATA_CACHE = `monsa-user-data-${SW_VERSION}`;
const ACTIVE_CACHES = [SHELL_CACHE, PUBLIC_DATA_CACHE, USER_DATA_CACHE];

const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './logo-monsa.png',
];

const PUBLIC_API_PREFIXES = [
  '/api/bootstrap',
  '/api/public-recap',
  '/api/public/fkp',
  '/api/app-info',
];

const USER_API_PREFIXES = [
  '/api/complaints',
  '/api/auth/me',
  '/api/notifications',
];

const STATIC_EXT_PATTERN =
  /\.(?:js|mjs|css|png|jpg|jpeg|webp|svg|ico|woff2?|ttf|json)$/i;

const OFFLINE_FALLBACK_HTML = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Mode Offline — SI-PAKAINGE MONSA</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #f1f5f9; color: #0b2d52; margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 20px; }
      .card { background: #fff; max-width: 420px; width: 100%; border-radius: 20px; padding: 24px; border: 1px solid #cbd5e1; box-shadow: 0 8px 24px rgba(11,45,82,.08); text-align: center; }
      h1 { font-size: 18px; margin: 0 0 8px; }
      p { font-size: 13px; color: #475569; line-height: 1.5; margin: 0 0 18px; }
      button { background: #0b2d52; color: #fff; border: 0; border-radius: 12px; padding: 12px 18px; font-weight: 700; font-size: 13px; cursor: pointer; }
    </style>
  </head>
  <body>
    <main class="card">
      <h1>SI-PAKAINGE MONSA · Mode Offline</h1>
      <p>Perangkat sedang tidak terhubung ke internet dan halaman ini belum tersimpan di cache lokal. Aktifkan koneksi lalu muat ulang aplikasi sekali agar seluruh fitur &amp; riwayat pengaduan siap diakses offline.</p>
      <button type="button" onclick="window.location.reload()">Coba Muat Ulang</button>
    </main>
  </body>
</html>`;

function fetchWithTimeout(request, timeoutMs) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('NETWORK_TIMEOUT'));
      }
    }, timeoutMs);

    fetch(request)
      .then((response) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(response);
        }
      })
      .catch((err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      });
  });
}

function normalizeApiCacheKey(request) {
  const url = new URL(request.url);
  return new Request(`${url.origin}${url.pathname}${url.search}`, {
    method: 'GET',
  });
}

function matchesPrefix(pathname, prefixes) {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function withOfflineHeader(response) {
  const headers = new Headers(response.headers);
  headers.set('X-Monsa-Cache', 'HIT-OFFLINE');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          SHELL_ASSETS.map((assetUrl) =>
            cache.add(new Request(assetUrl, { cache: 'reload' }))
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !ACTIVE_CACHES.includes(key))
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'CLEAR_USER_DATA_CACHE') {
    event.waitUntil(caches.delete(USER_DATA_CACHE));
    return;
  }

  if (data.type === 'PRECACHE_URLS' && Array.isArray(data.urls)) {
    const safeUrls = data.urls
      .filter((u) => typeof u === 'string' && u.length > 0)
      .filter((u) => {
        try {
          return new URL(u, self.location.href).origin === self.location.origin;
        } catch {
          return false;
        }
      });

    event.waitUntil(
      caches.open(SHELL_CACHE).then((cache) =>
        Promise.allSettled(
          safeUrls.map((url) =>
            cache.match(url).then((existing) => (existing ? existing : cache.add(url)))
          )
        )
      )
    );
  }
});

self.addEventListener('sync', (event) => {
  if (event.tag === 'monsa-sync-offline-complaints') {
    event.waitUntil(
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((clients) => {
          clients.forEach((client) => {
            client.postMessage({ type: 'SYNC_OFFLINE_QUEUE' });
          });
        })
    );
  }
});

async function handleNavigationRequest(request) {
  const shellCache = await caches.open(SHELL_CACHE);
  try {
    const networkResponse = await fetchWithTimeout(request, 3500);
    if (networkResponse && networkResponse.ok) {
      shellCache.put('./index.html', networkResponse.clone()).catch(() => null);
      return networkResponse;
    }
  } catch {
    // Offline atau jaringan sangat lambat -> sajikan App Shell dari cache
  }

  const cachedIndex =
    (await shellCache.match('./index.html')) ||
    (await shellCache.match('./')) ||
    (await shellCache.match(request));
  if (cachedIndex) {
    return cachedIndex;
  }

  return new Response(OFFLINE_FALLBACK_HTML, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

async function handleStaticAssetRequest(request) {
  const shellCache = await caches.open(SHELL_CACHE);
  const cached = await shellCache.match(request);

  const networkRefresh = fetch(request)
    .then((response) => {
      if (response && response.ok && (response.type === 'basic' || response.type === 'cors')) {
        shellCache.put(request, response.clone()).catch(() => null);
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    // Offline-first: langsung kembalikan dari cache, segarkan diam-diam di latar
    return cached;
  }

  const fresh = await networkRefresh;
  if (fresh) return fresh;
  return Response.error();
}

async function handleApiGetRequest(request, cacheName) {
  const dataCache = await caches.open(cacheName);
  const cacheKey = normalizeApiCacheKey(request);

  try {
    const networkResponse = await fetchWithTimeout(request, 4000);
    if (networkResponse && networkResponse.ok) {
      dataCache.put(cacheKey, networkResponse.clone()).catch(() => null);
      return networkResponse;
    }
    // Jika server mengembalikan 401/403, jangan pakai cache lama
    if (networkResponse && (networkResponse.status === 401 || networkResponse.status === 403)) {
      if (cacheName === USER_DATA_CACHE) {
        dataCache.delete(cacheKey).catch(() => null);
      }
      return networkResponse;
    }
  } catch {
    // Perangkat offline atau timeout -> gunakan riwayat tercache
  }

  const cached = await dataCache.match(cacheKey);
  if (cached) {
    return withOfflineHeader(cached);
  }

  return new Response(
    JSON.stringify({
      error: 'Perangkat sedang offline dan data belum tersimpan di cache lokal.',
      offline: true,
    }),
    {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    }
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigationRequest(request));
    return;
  }

  if (matchesPrefix(url.pathname, USER_API_PREFIXES)) {
    event.respondWith(handleApiGetRequest(request, USER_DATA_CACHE));
    return;
  }

  if (matchesPrefix(url.pathname, PUBLIC_API_PREFIXES)) {
    event.respondWith(handleApiGetRequest(request, PUBLIC_DATA_CACHE));
    return;
  }

  if (url.pathname.includes('/assets/') || STATIC_EXT_PATTERN.test(url.pathname)) {
    event.respondWith(handleStaticAssetRequest(request));
  }
});
