/**
 * Derives a unified connectivity and Firestore offline-sync status for the persistent
 * app header indicator.
 */
export function deriveConnectivityStatus({
  isOnline = true,
  firestoreFromCache = false,
  firestoreSnapshotLoaded = false,
  firestorePendingCount = 0,
  indexedDbPendingCount = 0,
  isSyncingIndexedDb = false,
} = {}) {
  const safeFsPending = Math.max(0, Number(firestorePendingCount) || 0);
  const safeIdbPending = Math.max(0, Number(indexedDbPendingCount) || 0);
  const totalPendingCount = safeFsPending + safeIdbPending;
  const usingFirestoreCache = Boolean(firestoreSnapshotLoaded && firestoreFromCache);

  if (!isOnline) {
    return {
      mode: 'offline',
      shortLabel: 'Offline Mode',
      ariaLabel:
        totalPendingCount > 0
          ? `Offline Mode aktif. ${totalPendingCount} laporan menunggu sinkronisasi.`
          : 'Offline Mode aktif. Data dilayani dari cache persisten lokal.',
      stripText:
        totalPendingCount > 0
          ? `Offline Mode · ${totalPendingCount} laporan tersimpan di antrean persisten dan akan disinkronkan otomatis saat online.`
          : 'Offline Mode · Cache persisten Firestore aktif — Anda tetap dapat membaca riwayat & mengirim pengaduan.',
      pendingCount: totalPendingCount,
      firestorePendingCount: safeFsPending,
      indexedDbPendingCount: safeIdbPending,
      usingFirestoreCache: true,
      isOnline: false,
    };
  }

  if (totalPendingCount > 0 || isSyncingIndexedDb) {
    const displayCount = Math.max(1, totalPendingCount);
    return {
      mode: 'syncing',
      shortLabel: `Sinkron (${displayCount})`,
      ariaLabel: `Menyinkronkan ${displayCount} laporan dari antrean offline ke server.`,
      stripText: `Koneksi kembali aktif — menyinkronkan ${displayCount} laporan dari antrean offline ke Cloud Firestore…`,
      pendingCount: totalPendingCount,
      firestorePendingCount: safeFsPending,
      indexedDbPendingCount: safeIdbPending,
      usingFirestoreCache,
      isOnline: true,
    };
  }

  if (usingFirestoreCache) {
    return {
      mode: 'offline',
      shortLabel: 'Offline Mode',
      ariaLabel: 'Offline Mode aktif. Cloud Firestore membaca dari cache persisten lokal.',
      stripText:
        'Offline Mode · Cloud Firestore beroperasi dari cache persisten lokal dan akan menyinkronkan otomatis begitu server terjangkau.',
      pendingCount: 0,
      firestorePendingCount: 0,
      indexedDbPendingCount: 0,
      usingFirestoreCache: true,
      isOnline: true,
    };
  }

  return {
    mode: 'online',
    shortLabel: 'Online',
    ariaLabel: 'Terhubung online dan tersinkronisasi dengan Cloud Firestore.',
    stripText: '',
    pendingCount: 0,
    firestorePendingCount: 0,
    indexedDbPendingCount: 0,
    usingFirestoreCache: false,
    isOnline: true,
  };
}
