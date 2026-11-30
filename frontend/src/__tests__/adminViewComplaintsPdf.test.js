import { describe, expect, it } from 'vitest';
import {
  buildAdminViewPdfFilename,
  buildCurrentViewFilterSummary,
  generateAdminComplaintsViewPdf,
} from '../utils/adminViewComplaintsPdf';

const SAMPLE_COMPLAINTS = [
  {
    id: 'c-1',
    ticket_code: 'ADU-MONSA-0101',
    created_at: '2026-11-28T08:15:00Z',
    category: 'Fasilitas Kelas / Toilet / Kantin',
    urgency: 'Penting',
    location_detail: 'Toilet Khusus Disabilitas (Lantai 1) [QR: MONSA-FAC-TOILET-DIS]',
    facility_code: 'MONSA-FAC-TOILET-DIS',
    reporter_display_name: 'Ibu Kartini (Orang Tua Kelas IV)',
    student_info: 'Kelas IV-A',
    description: 'Pegangan tangan di toilet disabilitas sedikit longgar dan perlu segera dikencangkan.',
    status: 'Ditangani TPPK/Kepsek',
    routed_to: 'Sarpras & Tim Inklusi',
    staff_response: 'Petugas sarpras sudah menjadwalkan perbaikan hari ini pukul 13.00 WITA.',
    responded_by_name: 'Tim Sarpras Sekolah',
    priority_rentan: true,
  },
  {
    id: 'c-2',
    ticket_code: 'ADU-MONSA-0102',
    created_at: '2026-11-29T09:00:00Z',
    category: 'Perundungan / Bullying (TPPK)',
    urgency: 'Darurat Anak',
    location_detail: 'Selasar Kelas V',
    is_anonymous: 1,
    reporter_display_name: 'Pelapor Anonim (Dilindungi UU PDP)',
    description: 'Siswa melaporkan ejekan berulang saat jam istirahat.',
    status: 'Diterima',
    routed_to: 'Tim TPPK Sekolah',
    staff_response: '',
  },
  {
    id: 'c-3',
    ticket_code: 'ADU-MONSA-0103',
    created_at: '2026-11-27T11:30:00Z',
    category: 'Layanan Guru / Kelas Inklusi / TU',
    urgency: 'Biasa',
    location_detail: 'Loket PTSP & Tata Usaha',
    reporter_display_name: 'Pak Rahman',
    description: 'Permintaan percepatan legalisir rapor siswa pindahan.',
    status: 'Selesai',
    routed_to: 'Tata Usaha Sekolah',
    staff_response: 'Legalisir telah selesai dan diterima orang tua siswa.',
  },
];

describe('adminViewComplaintsPdf exporter', () => {
  it('builds human-readable active filter summaries and deterministic filenames', () => {
    const meta = buildCurrentViewFilterSummary({
      statusFilter: 'diproses',
      searchQuery: 'toilet',
      searchScope: 'keyword',
      dateFrom: '2026-11-01',
      dateTo: '2026-11-29',
      totalAll: 12,
      totalVisible: 3,
    });

    expect(meta.hasActiveFilters).toBe(true);
    expect(meta.statusLabel).toBe('Sedang Diproses');
    expect(meta.searchLabel).toContain('toilet');
    expect(meta.dateLabel).toBe('2026-11-01 s.d. 2026-11-29');
    expect(meta.coverageLabel).toBe('3 dari 12 pengaduan');

    const filename = buildAdminViewPdfFilename('Rapat Evaluasi Mingguan', new Date('2026-11-29T10:00:00Z'));
    expect(filename).toBe('Arsip_Rapat_Rapat_Evaluasi_Mingguan_SDN_Mongisidi1_20261129.pdf');
  });

  it('generates a valid landscape A4 PDF for meetings with full filter and KPI context', () => {
    const result = generateAdminComplaintsViewPdf({
      complaints: SAMPLE_COMPLAINTS,
      totalComplaintsCount: 10,
      filters: {
        statusFilter: 'semua',
        searchQuery: '',
        dateFrom: '2026-11-25',
        dateTo: '2026-11-29',
      },
      options: {
        orientation: 'landscape',
        documentTitle: 'Rapat Koordinasi Pengaduan Sekolah',
        meetingAgenda: 'Evaluasi Tindak Lanjut Sarpras & TPPK',
        includeDescription: true,
        includeStaffNotes: true,
        includeMeetingNotes: true,
        maskReporters: true,
      },
      preparedBy: 'Andi Windayani, S.Pd., M.Pd.',
      preparedRole: 'Kepala Sekolah',
      nowInput: new Date('2026-11-29T10:00:00Z'),
    });

    expect(result.orientation).toBe('landscape');
    expect(result.summary.total).toBe(3);
    expect(result.summary.selesai).toBe(1);
    expect(result.summary.diproses).toBe(1);
    expect(result.summary.terkirim).toBe(1);
    expect(result.doc.internal.pageSize.getWidth()).toBeGreaterThan(290);

    const output = result.doc.output('datauristring');
    expect(output.startsWith('data:application/pdf')).toBe(true);
  });

  it('supports portrait A4 archives, empty views, and automatic multi-page pagination', () => {
    const emptyPdf = generateAdminComplaintsViewPdf({
      complaints: [],
      totalComplaintsCount: 5,
      filters: { statusFilter: 'selesai', searchQuery: 'tidakada' },
      options: { orientation: 'portrait', includeMeetingNotes: false },
      nowInput: new Date('2026-11-29T10:00:00Z'),
    });
    expect(emptyPdf.orientation).toBe('portrait');
    expect(emptyPdf.doc.internal.pageSize.getWidth()).toBeLessThan(220);
    expect(emptyPdf.doc.getNumberOfPages()).toBe(1);

    const manyComplaints = Array.from({ length: 24 }, (_, idx) => ({
      ...SAMPLE_COMPLAINTS[idx % SAMPLE_COMPLAINTS.length],
      id: `bulk-${idx}`,
      ticket_code: `ADU-MONSA-${String(idx + 1).padStart(4, '0')}`,
    }));
    const multiPagePdf = generateAdminComplaintsViewPdf({
      complaints: manyComplaints,
      totalComplaintsCount: 24,
      options: { orientation: 'landscape', includeMeetingNotes: true },
      nowInput: new Date('2026-11-29T10:00:00Z'),
    });
    expect(multiPagePdf.doc.getNumberOfPages()).toBeGreaterThan(1);
  });
});
