import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  STORE_FORM_DRAFTS,
  STORE_PENDING_COMPLAINTS,
  clearComplaintFormDraft,
  deletePendingComplaint,
  enqueueOfflineComplaint,
  isLikelyNetworkError,
  listPendingComplaints,
  loadComplaintFormDraft,
  migrateLegacyLocalStorageQueue,
  resetIndexedDbCacheForTests,
  saveComplaintFormDraft,
  syncPendingComplaintsFromIndexedDb,
} from '../utils/indexedDbComplaints';

/**
 * Lightweight in-memory mock implementing the browser IndexedDB open/transaction/objectStore contract
 * so Vitest (Node) exercises the exact IndexedDB code paths without needing external packages.
 */
function createMockIndexedDbFactory() {
  const databases = new Map();

  return {
    open(name) {
      const req = {
        result: null,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      };

      queueMicrotask(() => {
        let stores = databases.get(name);
        const isNew = !stores;
        if (!stores) {
          stores = new Map();
          databases.set(name, stores);
        }

        const db = {
          objectStoreNames: {
            contains: (storeName) => stores.has(storeName),
          },
          createObjectStore: (storeName, opts = {}) => {
            const map = new Map();
            stores.set(storeName, { keyPath: opts.keyPath, map });
            return { createIndex: () => {} };
          },
          addEventListener: () => {},
          close: () => {},
          transaction: (_storeName) => {
            const tx = {
              oncomplete: null,
              onerror: null,
              onabort: null,
              error: null,
              objectStore: (targetName) => {
                const entry = stores.get(targetName);
                const makeReq = (executor) => {
                  const opReq = { result: undefined, error: null, onsuccess: null, onerror: null };
                  queueMicrotask(() => {
                    try {
                      opReq.result = executor();
                      opReq.onsuccess?.({ target: opReq });
                      tx.oncomplete?.({ target: tx });
                    } catch (e) {
                      opReq.error = e;
                      tx.error = e;
                      opReq.onerror?.({ target: opReq });
                      tx.onerror?.({ target: tx });
                    }
                  });
                  return opReq;
                };
                return {
                  put: (value) =>
                    makeReq(() => {
                      const key = value[entry.keyPath];
                      entry.map.set(key, structuredClone(value));
                      return key;
                    }),
                  get: (key) =>
                    makeReq(() => {
                      const found = entry.map.get(key);
                      return found ? structuredClone(found) : undefined;
                    }),
                  getAll: () =>
                    makeReq(() =>
                      Array.from(entry.map.values()).map((v) => structuredClone(v))
                    ),
                  delete: (key) =>
                    makeReq(() => {
                      entry.map.delete(key);
                      return undefined;
                    }),
                };
              },
            };
            return tx;
          },
        };

        req.result = db;
        if (isNew && typeof req.onupgradeneeded === 'function') {
          req.onupgradeneeded({ target: req });
        }
        req.onsuccess?.({ target: req });
      });

      return req;
    },
  };
}

describe('indexedDbComplaints offline storage & sync engine', () => {
  let mockIdb;

  beforeEach(() => {
    resetIndexedDbCacheForTests();
    mockIdb = createMockIndexedDbFactory();
  });

  it('stores offline complaints with photo/audio in IndexedDB and lists them FIFO', async () => {
    const first = await enqueueOfflineComplaint(
      {
        payload: {
          category: 'Fasilitas Kelas / Toilet / Kantin',
          description: 'Kran toilet kelas 4 rusak saat jam istirahat.',
          photo_data: 'data:image/jpeg;base64,/9j/4AAQ',
        },
        authorRole: 'guru',
        authorName: 'Ibu Rina (Guru Kelas 4)',
        queuedAt: '2026-11-29T08:00:00.000Z',
      },
      { idbFactory: mockIdb, skipBackgroundSync: true }
    );

    const second = await enqueueOfflineComplaint(
      {
        payload: {
          category: 'Perundungan / Bullying (TPPK)',
          description: 'Laporan orang tua terkait ejekan di halaman sekolah.',
          audio_evidence: 'data:audio/webm;base64,GkXfo',
        },
        authorRole: 'orang_tua_siswa',
        authorName: 'Wali Murid Kelas 3B',
        queuedAt: '2026-11-29T08:05:00.000Z',
      },
      { idbFactory: mockIdb, skipBackgroundSync: true }
    );

    expect(first.local_ticket_code).toMatch(/^OFFLINE-MONSA-\d{4}$/);
    expect(second.sync_status).toBe('pending');

    const queued = await listPendingComplaints({ idbFactory: mockIdb });
    expect(queued).toHaveLength(2);
    expect(queued[0].local_id).toBe(first.local_id);
    expect(queued[0].payload.photo_data).toBe('data:image/jpeg;base64,/9j/4AAQ');
    expect(queued[1].local_id).toBe(second.local_id);
    expect(queued[1].payload.audio_evidence).toBe('data:audio/webm;base64,GkXfo');
  });

  it('persists, restores, and clears complaint form drafts in IndexedDB', async () => {
    await saveComplaintFormDraft(
      {
        category: 'Layanan Guru / Kelas Inklusi / TU',
        locationDetail: 'Ruang Kelas 2A',
        description: 'Draft laporan orang tua yang sempat terputus sinyalnya.',
      },
      { idbFactory: mockIdb }
    );

    const restored = await loadComplaintFormDraft({ idbFactory: mockIdb });
    expect(restored).not.toBeNull();
    expect(restored.locationDetail).toBe('Ruang Kelas 2A');
    expect(restored.description).toContain('terputus sinyalnya');
    expect(restored.saved_at).toBeTruthy();

    await clearComplaintFormDraft({ idbFactory: mockIdb });
    const afterClear = await loadComplaintFormDraft({ idbFactory: mockIdb });
    expect(afterClear).toBeNull();
  });

  it('syncs pending complaints when back online and removes only succeeded records', async () => {
    const rec1 = await enqueueOfflineComplaint(
      {
        payload: { category: 'Fasilitas', description: 'Kursi patah di kelas 5A' },
        mode: 'authenticated',
        queuedAt: '2026-11-29T09:00:00.000Z',
      },
      { idbFactory: mockIdb, skipBackgroundSync: true }
    );
    const rec2 = await enqueueOfflineComplaint(
      {
        payload: { category: 'Saran', description: 'Usulan jadwal literasi pagi' },
        mode: 'authenticated',
        queuedAt: '2026-11-29T09:01:00.000Z',
      },
      { idbFactory: mockIdb, skipBackgroundSync: true }
    );

    let callCount = 0;
    const submitter = vi.fn(async (record) => {
      callCount += 1;
      if (callCount === 1) {
        return { item: { ticket_code: 'ADU-MONSA-0101', category: record.payload.category } };
      }
      throw new TypeError('Failed to fetch');
    });

    const firstPass = await syncPendingComplaintsFromIndexedDb({
      submitter,
      isAuthenticated: true,
      idbFactory: mockIdb,
    });

    expect(firstPass.syncedItems).toHaveLength(1);
    expect(firstPass.syncedItems[0].record.local_id).toBe(rec1.local_id);
    expect(firstPass.failedItems).toHaveLength(1);
    expect(firstPass.remainingItems).toHaveLength(1);
    expect(firstPass.remainingItems[0].local_id).toBe(rec2.local_id);
    expect(firstPass.remainingItems[0].retry_count).toBe(1);
    expect(firstPass.remainingItems[0].sync_status).toBe('pending');

    // Second pass succeeds once connection is fully stable
    const secondPass = await syncPendingComplaintsFromIndexedDb({
      submitter: vi.fn(async () => ({ item: { ticket_code: 'ADU-MONSA-0102' } })),
      isAuthenticated: true,
      idbFactory: mockIdb,
    });
    expect(secondPass.syncedItems).toHaveLength(1);
    expect(secondPass.remainingItems).toHaveLength(0);
  });

  it('syncs guest-mode offline complaints without login and preserves auth-mode items until signed in', async () => {
    await enqueueOfflineComplaint(
      {
        payload: { category: 'Fasilitas', description: 'Laporan tamu tanpa akun saat offline' },
        mode: 'guest',
        queuedAt: '2026-11-29T10:00:00.000Z',
      },
      { idbFactory: mockIdb, skipBackgroundSync: true }
    );
    const authRec = await enqueueOfflineComplaint(
      {
        payload: { category: 'TPPK', description: 'Laporan guru butuh sesi login' },
        mode: 'authenticated',
        queuedAt: '2026-11-29T10:01:00.000Z',
      },
      { idbFactory: mockIdb, skipBackgroundSync: true }
    );

    const onGuestReceipt = vi.fn();
    const result = await syncPendingComplaintsFromIndexedDb({
      isAuthenticated: false,
      idbFactory: mockIdb,
      onGuestReceipt,
      submitter: async () => ({
        guest_ticket_code: 'ADU-MONSA-0205',
        guest_pin: '482910',
        item: { ticket_code: 'ADU-MONSA-0205', category: 'Fasilitas' },
      }),
    });

    expect(result.syncedItems).toHaveLength(1);
    expect(onGuestReceipt).toHaveBeenCalledTimes(1);
    expect(result.skippedAuthCount).toBe(1);
    expect(result.remainingItems).toHaveLength(1);
    expect(result.remainingItems[0].local_id).toBe(authRec.local_id);

    await deletePendingComplaint(authRec.local_id, { idbFactory: mockIdb });
    expect(await listPendingComplaints({ idbFactory: mockIdb })).toHaveLength(0);
  });

  it('migrates legacy localStorage offline queue into IndexedDB and detects network errors', async () => {
    const legacyStore = new Map([
      [
        'monsa_lapor_offline_queue',
        JSON.stringify([
          {
            local_id: 9991,
            queued_at: '2026-11-29T07:30:00.000Z',
            category: 'Saran & Aspirasi Sekolah',
            description: 'Antrean lama dari localStorage.',
          },
        ]),
      ],
    ]);

    const originalWindow = globalThis.window;
    globalThis.window = {
      localStorage: {
        getItem: (k) => legacyStore.get(k) ?? null,
        removeItem: (k) => legacyStore.delete(k),
      },
    };

    try {
      const migratedCount = await migrateLegacyLocalStorageQueue({ idbFactory: mockIdb });
      expect(migratedCount).toBe(1);
      expect(legacyStore.has('monsa_lapor_offline_queue')).toBe(false);

      const items = await listPendingComplaints({ idbFactory: mockIdb });
      expect(items).toHaveLength(1);
      expect(items[0].payload.description).toBe('Antrean lama dari localStorage.');
      expect(STORE_PENDING_COMPLAINTS).toBe('pending_complaints');
      expect(STORE_FORM_DRAFTS).toBe('form_drafts');
    } finally {
      globalThis.window = originalWindow;
    }

    expect(isLikelyNetworkError(new TypeError('Failed to fetch'))).toBe(true);
    expect(
      isLikelyNetworkError(
        new Error('Tidak dapat terhubung ke server sekolah. Periksa koneksi internet Anda lalu coba lagi.')
      )
    ).toBe(true);
    expect(isLikelyNetworkError(new Error('Validasi input gagal'))).toBe(false);
  });
});
