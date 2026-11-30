import { describe, expect, it } from 'vitest';
import {
  buildStatusSummaryPdfFilename,
  generateComplaintStatusSummaryPdf,
  summarizeComplaintStatuses,
} from '../utils/complaintStatusSummaryPdf';

const SAMPLE_COMPLAINTS = [
  {
    id: 'c1',
    ticket_code: 'ADU-MONSA-001',
    category: 'Fasilitas Kelas / Toilet / Kantin',
    location_detail: 'Toilet Lantai 1',
    status: 'Selesai',
    urgency: 'Penting',
    staff_response: 'Kunci pintu sudah diperbaiki tim sarpras.',
    created_at: '2026-11-28T08:00:00Z',
  },
  {
    id: 'c2',
    ticket_code: 'ADU-MONSA-002',
    category: 'Perundungan / Bullying (TPPK)',
    location_detail: 'Selasar Kelas IV',
    status: 'Diverifikasi Piket/TPPK',
    urgency: 'Darurat Anak',
    priority_rentan: true,
    routed_to: 'Tim TPPK & Kepala Sekolah',
    created_at: '2026-11-28T10:15:00Z',
  },
  {
    id: 'c3',
    ticket_code: 'ADU-MONSA-003',
    category: 'Kualitas Pembelajaran & Pelayanan Guru',
    location_detail: 'Kelas V-B',
    status: 'Ditangani TPPK/Kepsek',
    urgency: 'Biasa',
    routed_to: 'Kepala Sekolah',
    created_at: '2026-11-29T07:30:00Z',
  },
  {
    id: 'c4',
    ticket_code: 'ADU-MONSA-004',
    category: 'Saran & Aspirasi Sekolah',
    location_detail: 'Halaman Upacara',
    status: 'Diterima',
    urgency: 'Biasa',
    created_at: '2026-11-29T09:00:00Z',
  },
];

describe('complaintStatusSummaryPdf (jsPDF)', () => {
  it('accurately summarizes complaint status distribution and completion rate', () => {
    const summary = summarizeComplaintStatuses(SAMPLE_COMPLAINTS);

    expect(summary.total).toBe(4);
    expect(summary.terkirim).toBe(1);
    expect(summary.diverifikasi).toBe(1);
    expect(summary.ditangani).toBe(1);
    expect(summary.diproses).toBe(2);
    expect(summary.selesai).toBe(1);
    expect(summary.darurat).toBe(1);
    expect(summary.rentan).toBe(1);
    expect(summary.completionRate).toBe(25);
    expect(summary.breakdown).toHaveLength(4);
  });

  it('falls back cleanly to aggregate stats when detailed complaint rows are absent', () => {
    const summary = summarizeComplaintStatuses([], { total: 10, processing: 3, done: 6 });

    expect(summary.total).toBe(10);
    expect(summary.selesai).toBe(6);
    expect(summary.diproses).toBe(3);
    expect(summary.terkirim).toBe(1);
    expect(summary.completionRate).toBe(60);
  });

  it('builds a clean filename and generates a valid jsPDF document', () => {
    const fixedDate = new Date('2026-11-29T10:00:00Z');
    const filename = buildStatusSummaryPdfFilename('Sedang Diproses', fixedDate);
    expect(filename).toBe('Ringkasan_Status_Pengaduan_SDN_Mongisidi1_Sedang_Diproses_20261129.pdf');

    const { doc, summary } = generateComplaintStatusSummaryPdf({
      complaints: SAMPLE_COMPLAINTS,
      filterLabel: 'Semua Status',
      preparedBy: 'Andi Windayani, S.Pd., M.Pd.',
      nowInput: fixedDate,
    });

    expect(summary.total).toBe(4);
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
    const pdfRaw = doc.output('datauristring');
    expect(pdfRaw.startsWith('data:application/pdf;')).toBe(true);
  });
});
