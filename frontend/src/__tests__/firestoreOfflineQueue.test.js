import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockCollection = vi.fn();
const mockDoc = vi.fn();
const mockSetDoc = vi.fn();
const mockOnSnapshot = vi.fn();
const mockWaitForPendingWrites = vi.fn();
const mockServerTimestamp = vi.fn(() => ({ __sentinel: 'serverTimestamp' }));

vi.mock('firebase/firestore', async () => {
  const actual = await vi.importActual('firebase/firestore');
  return {
    ...actual,
    collection: (...args) => mockCollection(...args),
    doc: (...args) => mockDoc(...args),
    setDoc: (...args) => mockSetDoc(...args),
    onSnapshot: (...args) => mockOnSnapshot(...args),
    waitForPendingWrites: (...args) => mockWaitForPendingWrites(...args),
    serverTimestamp: () => mockServerTimestamp(),
  };
});

import {
  buildFirestoreComplaintPayload,
  resolveFirestoreHandlingUnit,
  submitComplaintToFirestore,
  subscribeUserComplaintsFirestore,
  waitForFirestorePendingWrites,
} from '../firebase';

const FIRESTORE_RULES_ALLOWED_CREATE_KEYS = new Set([
  'userId',
  'ticketCode',
  'category',
  'urgency',
  'locationDetail',
  'studentInfo',
  'description',
  'status',
  'anonymousReport',
  'reporterName',
  'priorityRentan',
  'vulnerableGroup',
  'disabilityType',
  'specialNeedNote',
  'routedTo',
  'createdAt',
  'updatedAt',
]);

describe('Firestore Persistent Offline Queue', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCollection.mockReturnValue({ __type: 'collectionRef' });
    mockDoc.mockReturnValue({ id: 'abc12xyz99', path: 'users/uid-1/complaints/abc12xyz99' });
    mockWaitForPendingWrites.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('builds a strictly firestore.rules-compliant payload with facility QR folded into locationDetail', () => {
    const built = buildFirestoreComplaintPayload({
      userId: 'uid-parent-1',
      docId: 'f7k9m2234',
      reporterDisplayName: 'Ibu Nurul',
      payload: {
        category: 'Fasilitas, Toilet, & Kebersihan Sekolah',
        urgency: 'Penting',
        location_detail: 'Toilet Ramah Disabilitas',
        facility_code: 'MONSA-FAC-TOILET-DIS',
        facility_name: 'Toilet Ramah Disabilitas Lantai 1',
        student_info: 'Kelas 4B',
        description: 'Keran air di toilet disabilitas bocor sejak pagi hari.',
        is_anonymous: false,
        needs_priority_assistance: true,
        vulnerable_group: 'Penyandang Disabilitas',
        disability_type: 'disabilitas_fisik',
        special_need_note: 'Mohon prioritaskan perbaikan hari ini',
      },
    });

    expect(built.ticketCode).toBe('ADU-MONSA-F7K9M');
    expect(built.routedTo).toBe('Tim Inklusi LAKSA+ & Guru Piket');
    expect(built.firestoreData.status).toBe('Diterima');
    expect(built.firestoreData.locationDetail).toContain('[QR: MONSA-FAC-TOILET-DIS]');
    expect(built.firestoreData.reporterName).toBe('Ibu Nurul');
    expect(built.firestoreData.priorityRentan).toBe(true);

    // Every key must be strictly whitelisted in firestore.rules hasOnly(...)
    for (const key of Object.keys(built.firestoreData)) {
      expect(FIRESTORE_RULES_ALLOWED_CREATE_KEYS.has(key)).toBe(true);
    }
    expect(built.firestoreData).not.toHaveProperty('facility_code');
  });

  it('omits reporterName when anonymousReport is true and defaults empty locationDetail', () => {
    const built = buildFirestoreComplaintPayload({
      userId: 'uid-anon-1',
      docId: 'z9q8w7654',
      reporterDisplayName: 'Nama Rahasia',
      payload: {
        category: 'Perundungan / Kekerasan (TPPK)',
        urgency: 'Darurat Anak',
        location_detail: '   ',
        description: 'Terjadi ejekan di belakang kantin saat jam istirahat.',
        is_anonymous: true,
      },
    });

    expect(built.firestoreData.anonymousReport).toBe(true);
    expect(built.firestoreData).not.toHaveProperty('reporterName');
    expect(built.firestoreData.locationDetail).toBe('Lingkungan Sekolah');
    expect(built.routedTo).toBe('Tim TPPK & Kepala Sekolah');
  });

  it('rejects descriptions shorter than 5 characters to match firestore.rules', () => {
    expect(() =>
      buildFirestoreComplaintPayload({
        userId: 'uid-short-1',
        docId: 'short1',
        payload: {
          description: 'tes',
        },
      })
    ).toThrow(/minimal 5 karakter/i);
  });

  it('resolves handling units consistently across categories', () => {
    expect(resolveFirestoreHandlingUnit({ category: 'Pungutan & Seragam' })).toBe(
      'Kepala Sekolah & Komite Sekolah'
    );
    expect(resolveFirestoreHandlingUnit({ category: 'Kebersihan Kantin' })).toBe(
      'Tim Sarpras & K3 Sekolah'
    );
    expect(resolveFirestoreHandlingUnit({ category: 'Administrasi Surat' })).toBe(
      'Tim Pengaduan & Tata Usaha'
    );
  });

  it('queues immediately into Firestore persistent local cache when offline without blocking', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    // Simulate a setDoc promise that stays pending until connectivity returns
    mockSetDoc.mockReturnValue(new Promise(() => {}));

    const res = await submitComplaintToFirestore({
      userId: 'uid-offline-1',
      payload: {
        category: 'Fasilitas Sekolah',
        urgency: 'Penting',
        location_detail: 'Kelas 5A',
        description: 'Kipas angin ruang kelas 5A mati sejak kemarin.',
        is_anonymous: true,
      },
      servicesOverride: { db: { __mockDb: true } },
    });

    expect(mockSetDoc).toHaveBeenCalledTimes(1);
    expect(res.queuedOffline).toBe(true);
    expect(res.persistenceEngine).toBe('firestore_persistent_cache');
    expect(res.item.has_pending_writes).toBe(true);
    expect(res.item.source).toBe('firestore');
    expect(res.item.ticket_code).toBe('ADU-MONSA-ABC12');
  });

  it('returns queuedOffline=false when server acknowledges write promptly while online', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    mockSetDoc.mockResolvedValue(undefined);

    const res = await submitComplaintToFirestore({
      userId: 'uid-online-1',
      payload: {
        category: 'Layanan Administrasi',
        urgency: 'Biasa',
        location_detail: 'Loket Tata Usaha',
        description: 'Permohonan percepatan surat keterangan pindah siswa.',
        is_anonymous: false,
      },
      reporterDisplayName: 'Bapak Hasan',
      servicesOverride: { db: { __mockDb: true } },
    });

    expect(res.queuedOffline).toBe(false);
    expect(res.item.has_pending_writes).toBe(false);
    expect(res.item.reporter_name).toBe('Bapak Hasan');
  });

  it('subscribes to user complaints with includeMetadataChanges and emits pending-to-synced transitions', () => {
    const received = [];
    let snapshotCb = null;
    mockOnSnapshot.mockImplementation((_q, options, onNext) => {
      expect(options).toEqual({ includeMetadataChanges: true });
      snapshotCb = onNext;
      return vi.fn();
    });

    subscribeUserComplaintsFirestore(
      'uid-sync-1',
      (items, meta) => received.push({ items, meta }),
      vi.fn(),
      { db: { __mockDb: true } }
    );

    expect(snapshotCb).toBeTypeOf('function');

    // 1. Offline local cache write snapshot (hasPendingWrites = true)
    snapshotCb({
      metadata: { fromCache: true, hasPendingWrites: true },
      docs: [
        {
          id: 'doc-1',
          metadata: { fromCache: true, hasPendingWrites: true },
          data: () => ({
            userId: 'uid-sync-1',
            ticketCode: 'ADU-MONSA-DOC1',
            category: 'Fasilitas Sekolah',
            urgency: 'Penting',
            locationDetail: 'Lab Komputer',
            description: 'Lampu lab padam saat ujian praktik.',
            status: 'Diterima',
            anonymousReport: true,
            priorityRentan: false,
            createdAt: new Date('2026-11-29T10:00:00Z'),
          }),
        },
      ],
    });

    // 2. Server ACK snapshot after reconnect (hasPendingWrites = false)
    snapshotCb({
      metadata: { fromCache: false, hasPendingWrites: false },
      docs: [
        {
          id: 'doc-1',
          metadata: { fromCache: false, hasPendingWrites: false },
          data: () => ({
            userId: 'uid-sync-1',
            ticketCode: 'ADU-MONSA-DOC1',
            category: 'Fasilitas Sekolah',
            urgency: 'Penting',
            locationDetail: 'Lab Komputer',
            description: 'Lampu lab padam saat ujian praktik.',
            status: 'Diterima',
            anonymousReport: true,
            priorityRentan: false,
            createdAt: new Date('2026-11-29T10:00:00Z'),
          }),
        },
      ],
    });

    expect(received).toHaveLength(2);
    expect(received[0].items[0].has_pending_writes).toBe(true);
    expect(received[0].meta.hasPendingWrites).toBe(true);
    expect(received[1].items[0].has_pending_writes).toBe(false);
    expect(received[1].meta.hasPendingWrites).toBe(false);
  });

  it('delegates waitForFirestorePendingWrites to Firestore SDK waitForPendingWrites', async () => {
    const fakeDb = { __mockDb: true };
    const result = await waitForFirestorePendingWrites({ db: fakeDb });
    expect(result).toBe(true);
    expect(mockWaitForPendingWrites).toHaveBeenCalledWith(fakeDb);
  });
});
