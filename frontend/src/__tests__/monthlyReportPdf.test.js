import { describe, expect, it } from 'vitest';
import {
  buildMonthlyPdfFileName,
  computeMonthlySchoolReport,
  formatMonthLabel,
  generateMonthlyReportPdfDocument,
  getAvailableMonthOptions,
} from '../utils/monthlyReportPdf';

describe('Monthly Dinas Pendidikan PDF report aggregation & generator', () => {
  const fixedNow = new Date(2026, 10, 27, 10, 0, 0); // 27 Nov 2026
  const sampleComplaints = [
    {
      id: 'm1',
      ticket_code: 'ADU-MONSA-101',
      category: 'Perundungan / Bullying (TPPK)',
      urgency: 'Darurat Anak',
      location_detail: 'Kelas V-B',
      description: 'Laporan konflik antar siswa saat pulang sekolah.',
      status: 'Selesai',
      priority_rentan: true,
      anonymous_report: true,
      staff_response: 'Mediasi telah dilaksanakan bersama orang tua dan Tim TPPK.',
      routed_to: 'Tim TPPK',
      created_at: new Date(2026, 10, 4, 9, 0, 0).toISOString(),
    },
    {
      id: 'm2',
      ticket_code: 'ADU-MONSA-102',
      category: 'Fasilitas Kelas / Toilet / Kantin',
      urgency: 'Penting',
      location_detail: 'Toilet Siswa Lt. 1',
      description: 'Keran air bocor.',
      status: 'Ditangani TPPK/Kepsek',
      priority_rentan: false,
      anonymous_report: false,
      staff_response: 'Sedang diperbaiki petugas sarpras.',
      routed_to: 'Sarpras',
      created_at: new Date(2026, 10, 15, 11, 30, 0).toISOString(),
    },
    {
      id: 'm3',
      ticket_code: 'ADU-MONSA-103',
      category: 'Fasilitas Kelas / Toilet / Kantin',
      urgency: 'Biasa',
      location_detail: 'Kantin Sekolah',
      description: 'Saran penambahan tempat sampah organik.',
      status: 'Diterima',
      priority_rentan: false,
      anonymous_report: false,
      staff_response: '',
      routed_to: 'Tata Usaha',
      created_at: new Date(2026, 10, 24, 8, 15, 0).toISOString(),
    },
    {
      id: 'prev1',
      ticket_code: 'ADU-MONSA-090',
      category: 'Layanan Administrasi TU',
      urgency: 'Biasa',
      location_detail: 'Loket TU',
      description: 'Pengurusan surat keterangan siswa.',
      status: 'Selesai',
      priority_rentan: false,
      anonymous_report: false,
      staff_response: 'Selesai diserahkan.',
      routed_to: 'Tata Usaha',
      created_at: new Date(2026, 9, 12, 10, 0, 0).toISOString(), // Oktober 2026
    },
  ];

  it('computes monthly stats, previous month comparison, categories, and weekly breakdown', () => {
    const report = computeMonthlySchoolReport(sampleComplaints, '2026-11', fixedNow);

    expect(report.monthLabel).toBe('November 2026');
    expect(report.total).toBe(3);
    expect(report.terkirim).toBe(1);
    expect(report.diproses).toBe(1);
    expect(report.selesai).toBe(1);
    expect(report.completionRate).toBe(33);
    expect(report.darurat).toBe(1);
    expect(report.rentan).toBe(1);
    expect(report.anonymous).toBe(1);
    expect(report.respondedCount).toBe(2);
    expect(report.responseRate).toBe(67);
    expect(report.previousMonthTotal).toBe(1);
    expect(report.deltaFromPreviousMonth).toBe(2);
    expect(report.categoryBreakdown[0]).toEqual({
      category: 'Fasilitas Kelas / Toilet / Kantin',
      count: 2,
      percentage: 67,
    });
    expect(report.weeklyBreakdown[0].total).toBe(1);
    expect(report.weeklyBreakdown[0].selesai).toBe(1);
    expect(report.weeklyBreakdown[2].total).toBe(1);
    expect(report.weeklyBreakdown[3].total).toBe(1);
  });

  it('lists at least 6 month options and formats labels & file names cleanly', () => {
    const options = getAvailableMonthOptions(sampleComplaints, fixedNow);
    expect(options.length).toBeGreaterThanOrEqual(6);
    expect(options[0].monthKey).toBe('2026-11');
    expect(formatMonthLabel('2026-11')).toBe('November 2026');
    expect(buildMonthlyPdfFileName('2026-11')).toBe(
      'Laporan_Statistik_Pengaduan_Bulanan_SDN_Mongisidi1_2026-11.pdf'
    );
  });

  it('generates a valid PDF binary output with Kop Surat, structured tables, and Dinas Pendidikan metadata', () => {
    const { doc, report, documentNumber } = generateMonthlyReportPdfDocument({
      complaints: sampleComplaints,
      monthKey: '2026-11',
      principalName: 'Andi Windayani, S.Pd., M.Pd.',
      principalNip: '19750412 199903 2 008',
      nowInput: fixedNow,
    });

    expect(report.total).toBe(3);
    expect(documentNumber).toBe('421.2 / MONSA / XI / 2026');
    const pdfRaw = doc.output('datauristring');
    expect(pdfRaw.startsWith('data:application/pdf')).toBe(true);
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
  });
});
