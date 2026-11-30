import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  clearOfflineUserData,
  loadOfflineComplaints,
  loadOfflineNotifications,
  loadOfflineUserSession,
  saveOfflineComplaints,
  saveOfflineNotifications,
  saveOfflineUserSession,
} from '../utils/offlineStorage';

describe('Offline-First Storage & Service Worker Safeguards', () => {
  beforeEach(() => {
    clearOfflineUserData();
  });

  it('stores and retrieves complaint history with timestamp for offline reading', () => {
    const sample = [
      {
        id: 'cmp-1',
        ticket_code: 'ADU-MONSA-0012',
        category: 'Fasilitas Kelas / Toilet / Kantin',
        status: 'Diverifikasi Piket/TPPK',
        description: 'Keran air wastafel kelas IV-B bocor.',
      },
      {
        id: 'cmp-2',
        ticket_code: 'ADU-MONSA-0013',
        category: 'Pencegahan Perundungan & Keamanan',
        status: 'Selesai',
        description: 'Sudah ditindaklanjuti oleh Tim TPPK.',
      },
    ];

    const saved = saveOfflineComplaints(sample, 'user-42');
    expect(saved.count).toBe(2);
    expect(saved.cachedAt).toBeTruthy();

    const loaded = loadOfflineComplaints('user-42');
    expect(loaded.items).toHaveLength(2);
    expect(loaded.items[0].ticket_code).toBe('ADU-MONSA-0012');
    expect(loaded.items[1].status).toBe('Selesai');
    expect(loaded.cachedAt).toBe(saved.cachedAt);
  });

  it('persists user session and notifications for offline continuity', () => {
    saveOfflineUserSession({
      id: 'u-1',
      full_name: 'Ibu Rahma',
      role: 'orang_tua_siswa',
    });
    saveOfflineNotifications([{ id: 'n-1', summary: 'Tiket diproses' }], 1);

    const session = loadOfflineUserSession();
    expect(session?.user?.full_name).toBe('Ibu Rahma');

    const notifs = loadOfflineNotifications();
    expect(notifs.items).toHaveLength(1);
    expect(notifs.unreadCount).toBe(1);
  });

  it('clears all private offline caches and notifies Service Worker on logout', () => {
    const postMessageMock = vi.fn();
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        serviceWorker: {
          controller: { postMessage: postMessageMock },
          getRegistration: vi.fn().mockResolvedValue(null),
        },
      },
    });

    saveOfflineUserSession({ id: 'u-9', full_name: 'Kepala Sekolah' });
    saveOfflineComplaints([{ id: 'c-9', ticket_code: 'ADU-MONSA-0099' }], 'u-9');
    saveOfflineNotifications([{ id: 'n-9', summary: 'Notifikasi' }], 2);

    clearOfflineUserData();

    expect(loadOfflineUserSession()).toBeNull();
    expect(loadOfflineComplaints('u-9').items).toEqual([]);
    expect(loadOfflineNotifications().items).toEqual([]);
    expect(postMessageMock).toHaveBeenCalledWith({ type: 'CLEAR_USER_DATA_CACHE' });
  });

  it('verifies public/sw.js implements offline-first shell, complaint history caching, and logout purge', () => {
    const swPath = resolve(process.cwd(), 'public/sw.js');
    const swSource = readFileSync(swPath, 'utf8');

    expect(swSource).toContain('SHELL_CACHE');
    expect(swSource).toContain('USER_DATA_CACHE');
    expect(swSource).toContain('/api/complaints');
    expect(swSource).toContain('CLEAR_USER_DATA_CACHE');
    expect(swSource).toContain('PRECACHE_URLS');
    expect(swSource).toContain('X-Monsa-Cache');
    expect(swSource).toContain('monsa-sync-offline-complaints');
    expect(swSource).toContain('OFFLINE_FALLBACK_HTML');
  });
});
