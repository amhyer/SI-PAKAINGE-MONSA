import { describe, it, expect } from 'vitest';
import {
  buildComplaintStatusPieData,
  buildComplaintTrendBarData,
  buildStatusSummaryFromRecap,
} from '../utils/complaintChartData';

describe('Recharts complaint statistics chart data helpers', () => {
  it('computes pie chart slices, percentages, and completion rate accurately', () => {
    const result = buildComplaintStatusPieData({ terkirim: 2, diproses: 3, selesai: 5 });

    expect(result.total).toBe(10);
    expect(result.completionRate).toBe(50);
    expect(result.allSlices).toHaveLength(3);
    expect(result.activeSlices).toHaveLength(3);

    const selesaiSlice = result.allSlices.find((s) => s.id === 'selesai');
    expect(selesaiSlice?.value).toBe(5);
    expect(selesaiSlice?.percentage).toBe(50);
  });

  it('omits zero-value slices from activeSlices while preserving allSlices for legend', () => {
    const result = buildComplaintStatusPieData({ terkirim: 0, diproses: 1, selesai: 3 });

    expect(result.allSlices).toHaveLength(3);
    expect(result.activeSlices).toHaveLength(2);
    expect(result.activeSlices.map((s) => s.id)).toEqual(['selesai', 'diproses']);
    expect(result.completionRate).toBe(75);
  });

  it('builds a 7-day stacked trend bar dataset from complaint records', () => {
    const fixedNow = new Date(2026, 10, 29, 12, 0, 0);
    const complaints = [
      { id: '1', status: 'Selesai', created_at: new Date(2026, 10, 29, 8, 30, 0).toISOString() },
      { id: '2', status: 'Sedang Diproses', created_at: new Date(2026, 10, 29, 9, 15, 0).toISOString() },
      { id: '3', status: 'Diterima', created_at: new Date(2026, 10, 28, 10, 0, 0).toISOString() },
    ];

    const dataset = buildComplaintTrendBarData(complaints, fixedNow);
    expect(dataset.mode).toBe('daily');
    expect(dataset.items).toHaveLength(7);

    const todayRow = dataset.items[6];
    expect(todayRow.label).toBe('Hari ini');
    expect(todayRow.total).toBe(2);
    expect(todayRow.selesai).toBe(1);
    expect(todayRow.diproses).toBe(1);
    expect(todayRow.terkirim).toBe(0);

    const yesterdayRow = dataset.items[5];
    expect(yesterdayRow.total).toBe(1);
    expect(yesterdayRow.terkirim).toBe(1);
  });

  it('falls back to publicRecap category breakdown when detailed complaints list is empty', () => {
    const recap = {
      total: 12,
      done: 9,
      processing: 3,
      by_category: [
        { category: 'Fasilitas Kelas / Toilet / Kantin', total: 7, done: 5 },
        { category: 'Layanan Guru / Kelas Inklusi / TU', total: 5, done: 4 },
      ],
    };

    const dataset = buildComplaintTrendBarData([], new Date(), recap);
    expect(dataset.mode).toBe('category');
    expect(dataset.items).toHaveLength(2);
    expect(dataset.items[0].selesai).toBe(5);
    expect(dataset.items[0].diproses).toBe(2);

    const summary = buildStatusSummaryFromRecap({ complaints: [], publicRecap: recap });
    expect(summary.total).toBe(12);
    expect(summary.selesai).toBe(9);
    expect(summary.diproses).toBe(3);
    expect(summary.terkirim).toBe(0);
    expect(summary.completionRate).toBe(75);
  });
});
