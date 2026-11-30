import { requestOfflineBackgroundSync } from './offlineStorage';

export const MONSA_IDB_NAME = 'monsa_offline_complaints_db';
export const MONSA_IDB_VERSION = 1;
export const STORE_PENDING_COMPLAINTS = 'pending_complaints';
export const STORE_FORM_DRAFTS = 'form_drafts';
export const ACTIVE_DRAFT_KEY = 'active_complaint_form';
const LEGACY_LOCAL_QUEUE_KEY = 'monsa_lapor_offline_queue';

// Graceful in-memory fallback when IndexedDB is unavailable (e.g. restricted privacy/sandbox mode)
const memoryStores = {
  [STORE_PENDING_COMPLAINTS]: new Map(),
  [STORE_FORM_DRAFTS]: new Map(),
};

let dbPromiseCache = null;
let syncInFlightPromise = null;

function resolveIdbFactory(customFactory) {
  if (customFactory !== undefined) return customFactory;
  if (typeof globalThis !== 'undefined' && globalThis.indexedDB) {
    return globalThis.indexedDB;
  }
  return null;
}

export function isIndexedDbAvailable(customFactory) {
  return Boolean(resolveIdbFactory(customFactory));
}

export function resetIndexedDbCacheForTests() {
  dbPromiseCache = null;
  syncInFlightPromise = null;
  memoryStores[STORE_PENDING_COMPLAINTS].clear();
  memoryStores[STORE_FORM_DRAFTS].clear();
}

export function openComplaintsDb(customFactory) {
  const factory = resolveIdbFactory(customFactory);
  if (!factory) {
    return Promise.resolve(null);
  }
  if (!customFactory && dbPromiseCache) {
    return dbPromiseCache;
  }

  const promise = new Promise((resolve, reject) => {
    try {
      const request = factory.open(MONSA_IDB_NAME, MONSA_IDB_VERSION);
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_PENDING_COMPLAINTS)) {
          const store = db.createObjectStore(STORE_PENDING_COMPLAINTS, { keyPath: 'local_id' });
          if (typeof store.createIndex === 'function') {
            store.createIndex('by_sync_status', 'sync_status', { unique: false });
            store.createIndex('by_queued_at', 'queued_at', { unique: false });
          }
        }
        if (!db.objectStoreNames.contains(STORE_FORM_DRAFTS)) {
          db.createObjectStore(STORE_FORM_DRAFTS, { keyPath: 'draft_key' });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        if (db && typeof db.addEventListener === 'function') {
          db.addEventListener('versionchange', () => {
            try {
              db.close();
            } catch {
              // ignore
            }
            if (!customFactory) dbPromiseCache = null;
          });
        }
        resolve(db);
      };
      request.onerror = () => {
        if (!customFactory) dbPromiseCache = null;
        reject(request.error || new Error('Gagal membuka database IndexedDB lokal.'));
      };
      request.onblocked = () => {
        if (!customFactory) dbPromiseCache = null;
        resolve(null);
      };
    } catch (err) {
      if (!customFactory) dbPromiseCache = null;
      reject(err);
    }
  });

  if (!customFactory) {
    dbPromiseCache = promise.catch(() => {
      dbPromiseCache = null;
      return null;
    });
    return dbPromiseCache;
  }
  return promise;
}

function runStoreOperation(storeName, mode, operation, customFactory) {
  return openComplaintsDb(customFactory)
    .then((db) => {
      if (!db) {
        return operation(null, memoryStores[storeName]);
      }
      return new Promise((resolve, reject) => {
        try {
          const tx = db.transaction(storeName, mode);
          const store = tx.objectStore(storeName);
          const req = operation(store, null);

          if (req && typeof req === 'object' && 'onsuccess' in req) {
            let resultValue;
            req.onsuccess = () => {
              resultValue = req.result;
            };
            req.onerror = () => reject(req.error || new Error('Operasi IndexedDB gagal.'));
            tx.oncomplete = () => resolve(resultValue);
            tx.onerror = () => reject(tx.error || req.error || new Error('Transaksi IndexedDB gagal.'));
            tx.onabort = () => reject(tx.error || new Error('Transaksi IndexedDB dibatalkan.'));
          } else {
            tx.oncomplete = () => resolve(req);
            tx.onerror = () => reject(tx.error || new Error('Transaksi IndexedDB gagal.'));
          }
        } catch (err) {
          reject(err);
        }
      });
    })
    .catch(() => operation(null, memoryStores[storeName]));
}

export function generateOfflineTicketCode() {
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `OFFLINE-MONSA-${randomSuffix}`;
}

export function createPendingComplaintRecord({
  payload,
  endpoint = '/api/complaints',
  mode = 'authenticated',
  authorRole = 'orang_tua_siswa',
  authorName = '',
  localId,
  queuedAt,
}) {
  const nowIso = queuedAt || new Date().toISOString();
  const safeId =
    localId ||
    `idb-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return {
    local_id: String(safeId),
    local_ticket_code: generateOfflineTicketCode(),
    endpoint: mode === 'guest' ? '/api/complaints/guest' : endpoint || '/api/complaints',
    mode: mode === 'guest' ? 'guest' : 'authenticated',
    author_role: String(authorRole || (mode === 'guest' ? 'tamu' : 'orang_tua_siswa')),
    author_name: String(authorName || ''),
    payload: { ...(payload || {}) },
    sync_status: 'pending',
    retry_count: 0,
    last_error: '',
    queued_at: nowIso,
    updated_at: nowIso,
  };
}

export async function enqueueOfflineComplaint(input, options = {}) {
  const record = createPendingComplaintRecord(input);
  await runStoreOperation(
    STORE_PENDING_COMPLAINTS,
    'readwrite',
    (store, mem) => {
      if (store) return store.put(record);
      mem.set(record.local_id, record);
      return record;
    },
    options.idbFactory
  );
  if (!options.skipBackgroundSync) {
    requestOfflineBackgroundSync();
  }
  return record;
}

export async function listPendingComplaints(options = {}) {
  const items = await runStoreOperation(
    STORE_PENDING_COMPLAINTS,
    'readonly',
    (store, mem) => {
      if (store) return store.getAll();
      return Array.from(mem.values());
    },
    options.idbFactory
  );
  const safeList = Array.isArray(items) ? items : [];
  return safeList.sort((a, b) =>
    String(a?.queued_at || '').localeCompare(String(b?.queued_at || ''))
  );
}

export async function getPendingComplaintCount(options = {}) {
  const items = await listPendingComplaints(options);
  return items.length;
}

export async function updatePendingComplaint(localId, patch, options = {}) {
  const id = String(localId || '');
  if (!id) return null;
  const existing = await runStoreOperation(
    STORE_PENDING_COMPLAINTS,
    'readonly',
    (store, mem) => {
      if (store) return store.get(id);
      return mem.get(id) || null;
    },
    options.idbFactory
  );
  if (!existing) return null;
  const updated = {
    ...existing,
    ...patch,
    local_id: existing.local_id,
    updated_at: new Date().toISOString(),
  };
  await runStoreOperation(
    STORE_PENDING_COMPLAINTS,
    'readwrite',
    (store, mem) => {
      if (store) return store.put(updated);
      mem.set(updated.local_id, updated);
      return updated;
    },
    options.idbFactory
  );
  return updated;
}

export async function deletePendingComplaint(localId, options = {}) {
  const id = String(localId || '');
  if (!id) return;
  await runStoreOperation(
    STORE_PENDING_COMPLAINTS,
    'readwrite',
    (store, mem) => {
      if (store) return store.delete(id);
      mem.delete(id);
      return true;
    },
    options.idbFactory
  );
}

export async function saveComplaintFormDraft(draft, options = {}) {
  const record = {
    draft_key: options.draftKey || ACTIVE_DRAFT_KEY,
    ...draft,
    saved_at: new Date().toISOString(),
  };
  await runStoreOperation(
    STORE_FORM_DRAFTS,
    'readwrite',
    (store, mem) => {
      if (store) return store.put(record);
      mem.set(record.draft_key, record);
      return record;
    },
    options.idbFactory
  );
  return record;
}

export async function loadComplaintFormDraft(options = {}) {
  const key = options.draftKey || ACTIVE_DRAFT_KEY;
  const result = await runStoreOperation(
    STORE_FORM_DRAFTS,
    'readonly',
    (store, mem) => {
      if (store) return store.get(key);
      return mem.get(key) || null;
    },
    options.idbFactory
  );
  return result || null;
}

export async function clearComplaintFormDraft(options = {}) {
  const key = options.draftKey || ACTIVE_DRAFT_KEY;
  await runStoreOperation(
    STORE_FORM_DRAFTS,
    'readwrite',
    (store, mem) => {
      if (store) return store.delete(key);
      mem.delete(key);
      return true;
    },
    options.idbFactory
  );
}

/**
 * Migrates any legacy localStorage offline complaint queue entries into IndexedDB once.
 */
export async function migrateLegacyLocalStorageQueue(options = {}) {
  let legacyItems = [];
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(LEGACY_LOCAL_QUEUE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) legacyItems = parsed;
  } catch {
    return 0;
  }

  if (!legacyItems.length) {
    try {
      window.localStorage.removeItem(LEGACY_LOCAL_QUEUE_KEY);
    } catch {
      // ignore
    }
    return 0;
  }

  let migrated = 0;
  for (const item of legacyItems) {
    const { local_id, queued_at, ...payload } = item || {};
    await enqueueOfflineComplaint(
      {
        payload,
        endpoint: '/api/complaints',
        mode: 'authenticated',
        localId: local_id ? `legacy-${local_id}` : undefined,
        queuedAt: queued_at,
      },
      { ...options, skipBackgroundSync: true }
    );
    migrated += 1;
  }

  try {
    window.localStorage.removeItem(LEGACY_LOCAL_QUEUE_KEY);
  } catch {
    // ignore
  }
  return migrated;
}

export function isLikelyNetworkError(err) {
  if (!err) return false;
  if (err instanceof TypeError) return true;
  if (err.isNetworkError) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg = String(err.message || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('tidak dapat terhubung ke server') ||
    msg.includes('offline')
  );
}

/**
 * Synchronizes queued offline complaints stored in IndexedDB to the school server.
 * Prevents duplicate concurrent sync passes and safely preserves records on transient errors.
 */
export async function syncPendingComplaintsFromIndexedDb({
  submitter,
  isAuthenticated = false,
  onProgress,
  onGuestReceipt,
  idbFactory,
}) {
  if (typeof submitter !== 'function') {
    throw new Error('Fungsi submitter diperlukan untuk sinkronisasi IndexedDB.');
  }

  if (!idbFactory && syncInFlightPromise) {
    return syncInFlightPromise;
  }

  const runSync = async () => {
    const queue = await listPendingComplaints({ idbFactory });
    const syncedItems = [];
    const failedItems = [];
    let skippedAuthCount = 0;

    for (const record of queue) {
      if (record.mode === 'authenticated' && !isAuthenticated) {
        skippedAuthCount += 1;
        continue;
      }

      await updatePendingComplaint(
        record.local_id,
        { sync_status: 'syncing', last_error: '' },
        { idbFactory }
      );
      if (onProgress) {
        onProgress({ type: 'syncing', record });
      }

      try {
        const response = await submitter(record);
        await deletePendingComplaint(record.local_id, { idbFactory });
        syncedItems.push({ record, response });
        if (record.mode === 'guest' && response?.guest_pin && onGuestReceipt) {
          onGuestReceipt(record, response);
        }
        if (onProgress) {
          onProgress({ type: 'synced', record, response });
        }
      } catch (err) {
        const status = Number(err?.status || 0);
        const isPermanentClientError =
          status >= 400 && status < 500 && ![401, 403, 429].includes(status);

        const nextRetry = Number(record.retry_count || 0) + 1;
        await updatePendingComplaint(
          record.local_id,
          {
            sync_status: isPermanentClientError ? 'error' : 'pending',
            retry_count: nextRetry,
            last_error: String(err?.message || 'Gagal menyinkronkan pengaduan ke server.'),
          },
          { idbFactory }
        );
        failedItems.push({ record, error: err, permanent: isPermanentClientError });

        if (!isPermanentClientError) {
          // Stop batch on network / server / auth failure so remaining items stay cleanly queued
          break;
        }
      }
    }

    const remainingItems = await listPendingComplaints({ idbFactory });
    return {
      syncedItems,
      failedItems,
      skippedAuthCount,
      remainingItems,
    };
  };

  if (idbFactory) {
    return runSync();
  }

  syncInFlightPromise = runSync().finally(() => {
    syncInFlightPromise = null;
  });
  return syncInFlightPromise;
}
