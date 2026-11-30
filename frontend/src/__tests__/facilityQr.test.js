import { describe, expect, it } from 'vitest';
import {
  buildFacilityQrPayload,
  findFacilityByCode,
  parseFacilityQrPayload,
  SCHOOL_FACILITY_QR_REGISTRY,
} from '../utils/facilityQr';

describe('facilityQr parser and school facility registry', () => {
  it('resolves direct school facility registry codes including priority inclusion metadata', () => {
    const res = parseFacilityQrPayload('monsa-fac-toilet-dis');
    expect(res.ok).toBe(true);
    expect(res.facility.code).toBe('MONSA-FAC-TOILET-DIS');
    expect(res.facility.name).toBe('Toilet Khusus Disabilitas');
    expect(res.facility.priorityRentan).toBe(true);
    expect(res.facility.isKnownFacility).toBe(true);
    expect(res.facility.locationDetail).toContain('[QR: MONSA-FAC-TOILET-DIS]');
  });

  it('parses monsa:// facility URIs and merges equipment overrides', () => {
    const res = parseFacilityQrPayload(
      'monsa://facility/MONSA-FAC-KLS4A?equipment=Kipas%20Angin%20Utara'
    );
    expect(res.ok).toBe(true);
    expect(res.facility.code).toBe('MONSA-FAC-KLS4A');
    expect(res.facility.name).toBe('Ruang Kelas IV-A');
    expect(res.facility.equipment).toBe('Kipas Angin Utara');
    expect(res.facility.locationDetail).toContain('Kipas Angin Utara');
  });

  it('parses HTTPS deep-link QR URLs with fasilitas query parameters', () => {
    const url = buildFacilityQrPayload(
      findFacilityByCode('MONSA-FAC-LABKOM'),
      'https://monsa.sch.id/app'
    );
    expect(url).toBe('https://monsa.sch.id/app?fasilitas=MONSA-FAC-LABKOM');

    const parsed = parseFacilityQrPayload(`${url}&alat=Proyektor%20Epson%20%232`);
    expect(parsed.ok).toBe(true);
    expect(parsed.facility.code).toBe('MONSA-FAC-LABKOM');
    expect(parsed.facility.equipment).toBe('Proyektor Epson #2');
  });

  it('parses JSON and pipe-delimited equipment QR tags', () => {
    const jsonRes = parseFacilityQrPayload(
      JSON.stringify({
        code: 'INV-AC-2026',
        name: 'Ruang Guru',
        building: 'Gedung Utama Lt. 1',
        equipment: 'AC Split Sharp 1PK',
      })
    );
    expect(jsonRes.ok).toBe(true);
    expect(jsonRes.facility.code).toBe('INV-AC-2026');
    expect(jsonRes.facility.name).toBe('Ruang Guru');
    expect(jsonRes.facility.equipment).toBe('AC Split Sharp 1PK');

    const pipeRes = parseFacilityQrPayload('FAC|INV-09|Ruang Kelas 3B|Proyektor LCD|Gedung A');
    expect(pipeRes.ok).toBe(true);
    expect(pipeRes.facility.code).toBe('INV-09');
    expect(pipeRes.facility.name).toBe('Ruang Kelas 3B');
    expect(pipeRes.facility.equipment).toBe('Proyektor LCD');
    expect(pipeRes.facility.building).toBe('Gedung A');
  });

  it('accepts plain-text asset stickers and rejects unsafe URI schemes', () => {
    const plainRes = parseFacilityQrPayload('  Proyektor Kelas 6A <SN-4421>  ');
    expect(plainRes.ok).toBe(true);
    expect(plainRes.facility.code).toBe('QR-CUSTOM');
    expect(plainRes.facility.name).toBe('Proyektor Kelas 6A SN-4421');

    const jsUri = parseFacilityQrPayload('javascript:alert(1)');
    expect(jsUri.ok).toBe(false);

    const dataUri = parseFacilityQrPayload('data:text/html,<script>alert(1)</script>');
    expect(dataUri.ok).toBe(false);

    const unrelatedUrl = parseFacilityQrPayload('https://example.com/berita/pengumuman');
    expect(unrelatedUrl.ok).toBe(false);
  });

  it('provides a complete school facility QR registry with unique codes', () => {
    const codes = SCHOOL_FACILITY_QR_REGISTRY.map((f) => f.code);
    expect(codes.length).toBeGreaterThanOrEqual(10);
    expect(new Set(codes).size).toBe(codes.length);
  });
});
