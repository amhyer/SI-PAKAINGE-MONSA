import { describe, it, expect } from 'vitest';
import { deriveConnectivityStatus } from '../utils/firestoreConnectivity';

describe('Persistent Header Connectivity Status Resolver', () => {
  it('returns online when network is connected, Firestore is synced, and queues are empty', () => {
    const status = deriveConnectivityStatus({
      isOnline: true,
      firestoreFromCache: false,
      firestoreSnapshotLoaded: true,
      firestorePendingCount: 0,
      indexedDbPendingCount: 0,
      isSyncingIndexedDb: false,
    });

    expect(status.mode).toBe('online');
    expect(status.shortLabel).toBe('Online');
    expect(status.pendingCount).toBe(0);
    expect(status.stripText).toBe('');
  });

  it('returns offline mode when browser network is offline with queued writes count', () => {
    const status = deriveConnectivityStatus({
      isOnline: false,
      firestoreFromCache: true,
      firestoreSnapshotLoaded: true,
      firestorePendingCount: 2,
      indexedDbPendingCount: 1,
    });

    expect(status.mode).toBe('offline');
    expect(status.shortLabel).toBe('Offline Mode');
    expect(status.pendingCount).toBe(3);
    expect(status.stripText).toContain('Offline Mode');
    expect(status.stripText).toContain('3 laporan');
  });

  it('returns offline mode when Firestore snapshot metadata reports fromCache even if browser thinks online', () => {
    const status = deriveConnectivityStatus({
      isOnline: true,
      firestoreFromCache: true,
      firestoreSnapshotLoaded: true,
      firestorePendingCount: 0,
      indexedDbPendingCount: 0,
    });

    expect(status.mode).toBe('offline');
    expect(status.shortLabel).toBe('Offline Mode');
    expect(status.usingFirestoreCache).toBe(true);
    expect(status.stripText).toContain('Offline Mode');
  });

  it('returns syncing when back online while Firestore pending writes are flushing', () => {
    const status = deriveConnectivityStatus({
      isOnline: true,
      firestoreFromCache: true,
      firestoreSnapshotLoaded: true,
      firestorePendingCount: 2,
      indexedDbPendingCount: 0,
    });

    expect(status.mode).toBe('syncing');
    expect(status.shortLabel).toBe('Sinkron (2)');
    expect(status.pendingCount).toBe(2);
    expect(status.stripText).toContain('2 laporan');
  });

  it('returns online if Firestore snapshot has not loaded yet while browser is online', () => {
    const status = deriveConnectivityStatus({
      isOnline: true,
      firestoreFromCache: true,
      firestoreSnapshotLoaded: false,
      firestorePendingCount: 0,
    });

    expect(status.mode).toBe('online');
  });
});
