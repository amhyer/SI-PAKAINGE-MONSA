import { describe, expect, it } from 'vitest';
import {
  computeDailySchoolStats,
  filterComplaintsByStatus,
  mapStatusToFilterGroup,
  toLocalDateKey,
} from '../utils/dailyStats';

describe('DashboardGuru status filtering and daily school statistics', () => {
  const fixedNow = new Date(2026, 10, 27, 10, 30, 0); // 27 Nov 2026 10:30 local time
  const yesterday = new Date(2026, 10, 26, 9, 0, 0);
  const threeDaysAgo = new Date(2026, 10, 24, 14, 0, 0);

  const sampleComplaints = [
    {
      id: 'c1',
      ticket_code: 'ADU-MONSA-001',
      category: 'Perundungan / Bullying (TPPK)',
      urgency: 'Darurat Anak',
      location_detail: 'Kelas IV-A',
      description: 'Laporan perundungan saat jam istirahat.',
      status: 'Diterima',
      priority_rentan: true,
      created_at: fixedNow.toISOString(),
    },
    {
      id: 'c2',
      ticket_code: 'ADU-MONSA-002',
      category: 'Fasilitas Kelas / Toilet / Kantin',
      urgency: 'Penting',
      location_detail: 'Toilet Siswa Lt. 1',
      description: 'Keran air rusak sejak pagi.',
      status: 'Diverifikasi Piket/TPPK',
      priority_rentan: false,
      created_at: fixedNow.toISOString(),
    },
    {
      id: 'c3',
      ticket_code: 'ADU-MONSA-003',
      category: 'Fasilitas Kelas / Toilet / Kantin',
      urgency: 'Biasa',
      location_detail: 'Perpustakaan',
      description: 'Lampu baca redup sudah diganti.',
      status: 'Selesai',
      priority_rentan: false,
      created_at: fixedNow.toISOString(),
    },
    {
      id: 'c4',
      ticket_code: 'ADU-MONSA-004',
      category: 'Saran & Aspirasi Sekolah',
      urgency: 'Biasa',
      location_detail: 'Gerbang Utama',
      description: 'Usulan jalur jemput siswa.',
      status: 'Ditangani TPPK/Kepsek',
      priority_rentan: false,
      created_at: yesterday.toISOString(),
    },
    {
      id: 'c5',
      ticket_code: 'ADU-MONSA-005',
      category: 'Layanan Administrasi TU',
      urgency: 'Biasa',
      location_detail: 'Loket TU',
      description: 'Permintaan surat keterangan aktif.',
      status: 'Selesai',
      priority_rentan: false,
      created_at: threeDaysAgo.toISOString(),
    },
  ];

  it('maps Firestore workflow statuses into terkirim, diproses, and selesai groups', () => {
    expect(mapStatusToFilterGroup('Diterima')).toBe('terkirim');
    expect(mapStatusToFilterGroup('Terkirim')).toBe('terkirim');
    expect(mapStatusToFilterGroup('Diverifikasi Piket/TPPK')).toBe('diproses');
    expect(mapStatusToFilterGroup('Ditangani TPPK/Kepsek')).toBe('diproses');
    expect(mapStatusToFilterGroup('Selesai')).toBe('selesai');
  });

  it('computes accurate daily school stats, yesterday delta, and 7-day trend buckets', () => {
    const stats = computeDailySchoolStats(sampleComplaints, fixedNow);

    expect(stats.total).toBe(5);
    expect(stats.terkirim).toBe(1);
    expect(stats.diproses).toBe(2);
    expect(stats.selesai).toBe(2);
    expect(stats.completionRate).toBe(40);
    expect(stats.darurat).toBe(1);
    expect(stats.rentan).toBe(1);

    expect(stats.today.total).toBe(3);
    expect(stats.today.terkirim).toBe(1);
    expect(stats.today.diproses).toBe(1);
    expect(stats.today.selesai).toBe(1);
    expect(stats.today.yesterdayTotal).toBe(1);
    expect(stats.today.deltaFromYesterday).toBe(2);
    expect(stats.today.completionRate).toBe(33);

    expect(stats.last7Days).toHaveLength(7);
    expect(stats.last7Days[6].shortLabel).toBe('Hari ini');
    expect(stats.last7Days[6].total).toBe(3);
    expect(stats.last7Days[5].total).toBe(1);
    expect(stats.last7Days[3].total).toBe(1);
    expect(stats.topCategories[0]).toEqual({
      category: 'Fasilitas Kelas / Toilet / Kantin',
      count: 2,
    });
  });

  it('filters complaints accurately by status group, search query, and selected date', () => {
    expect(filterComplaintsByStatus(sampleComplaints, 'terkirim')).toHaveLength(1);
    expect(filterComplaintsByStatus(sampleComplaints, 'diproses')).toHaveLength(2);
    expect(filterComplaintsByStatus(sampleComplaints, 'selesai')).toHaveLength(2);
    expect(filterComplaintsByStatus(sampleComplaints, 'semua', 'toilet')).toHaveLength(2);
    expect(filterComplaintsByStatus(sampleComplaints, 'semua', 'keran air')).toHaveLength(1);
    expect(
      filterComplaintsByStatus(sampleComplaints, 'semua', '', toLocalDateKey(fixedNow))
    ).toHaveLength(3);
  });

  it('supports global search by reporter name, formatted date, date range, and multi-keyword archive queries', () => {
    const withReporters = [
      {
        ...sampleComplaints[0],
        reporter_name: 'Ibu Rahmawati',
        student_info: 'Kelas IV-A',
      },
      {
        ...sampleComplaints[2],
        reporter_name: 'Bapak Hendra',
        staff_response: 'Lampu LED baru telah dipasang petugas sarpras.',
      },
      {
        ...sampleComplaints[4],
        reporter_name: 'Ibu Nurhayati',
      },
    ];

    // Reporter name scoped search
    expect(
      filterComplaintsByStatus(withReporters, 'semua', 'rahmawati', '', {
        searchField: 'reporter',
      })
    ).toHaveLength(1);

    // Date text search (DD/MM/YYYY and month name)
    expect(
      filterComplaintsByStatus(withReporters, 'semua', '24/11/2026', '', {
        searchField: 'date',
      })
    ).toHaveLength(1);
    expect(
      filterComplaintsByStatus(withReporters, 'semua', 'november 2026', '', {
        searchField: 'date',
      })
    ).toHaveLength(3);

    // Inclusive date range search
    expect(
      filterComplaintsByStatus(withReporters, 'semua', '', '', {
        dateFrom: '2026-11-24',
        dateTo: '2026-11-25',
      })
    ).toHaveLength(1);

    // Combined multi-token search across reporter + keyword + archived status
    expect(
      filterComplaintsByStatus(withReporters, 'selesai', 'hendra lampu')
    ).toHaveLength(1);
  });
});
