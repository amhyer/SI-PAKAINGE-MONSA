import { describe, expect, it } from 'vitest';
import {
  OPERATIONAL_FAQS,
  USER_MANUAL_CATALOG,
  generateUserManualPdfDocument,
  getUserManualById,
} from '../utils/userManualPdf';

describe('User Manual PDF generator (Bantuan & Panduan)', () => {
  it('exposes complete manual metadata for both Guru/Staff and Orang Tua/Siswa', () => {
    expect(USER_MANUAL_CATALOG).toHaveLength(2);

    const guru = getUserManualById('guru');
    const ortu = getUserManualById('orang_tua');

    expect(guru.id).toBe('guru');
    expect(guru.filename).toMatch(/^Manual_Penggunaan_Guru.*\.pdf$/);
    expect(guru.chapters.length).toBeGreaterThanOrEqual(5);

    expect(ortu.id).toBe('orang_tua');
    expect(ortu.filename).toMatch(/^Manual_Penggunaan_OrangTua.*\.pdf$/);
    expect(ortu.chapters.length).toBeGreaterThanOrEqual(5);
  });

  it('generates a valid multi-page A4 PDF document for the Guru & Staff manual', () => {
    const { doc, manual, pageCount } = generateUserManualPdfDocument('guru', {
      schoolName: 'UPTD SPF SD Negeri Unggulan Mongisidi 1 Makassar',
    });
    const rawPdf = doc.output();

    expect(manual.id).toBe('guru');
    expect(pageCount).toBeGreaterThanOrEqual(2);
    expect(rawPdf.startsWith('%PDF-')).toBe(true);
    expect(rawPdf.length).toBeGreaterThan(2500);
  });

  it('generates a valid multi-page A4 PDF document for the Orang Tua & Siswa manual', () => {
    const { doc, manual, pageCount } = generateUserManualPdfDocument('orang_tua', {
      schoolName: 'UPTD SPF SD Negeri Unggulan Mongisidi 1 Makassar',
    });
    const rawPdf = doc.output();

    expect(manual.id).toBe('orang_tua');
    expect(pageCount).toBeGreaterThanOrEqual(2);
    expect(rawPdf.startsWith('%PDF-')).toBe(true);
    expect(rawPdf.length).toBeGreaterThan(2500);
  });

  it('includes operational FAQs covering login, offline mode, and admin session timeout', () => {
    expect(OPERATIONAL_FAQS.length).toBeGreaterThanOrEqual(5);
    const faqText = OPERATIONAL_FAQS.map((f) => `${f.question} ${f.answer}`).join(' ').toLowerCase();
    expect(faqText).toContain('admin');
    expect(faqText).toContain('offline');
    expect(faqText).toContain('15 menit');
  });
});
