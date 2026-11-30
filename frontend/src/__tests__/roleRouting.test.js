import { describe, expect, it } from 'vitest';
import {
  PRIMARY_ADMIN_EMAIL,
  buildAppUserFromNativeSession,
  getPostLoginRoute,
  isGoogleAuthenticatedUser,
  isStaffRole,
  normalizeRecoveryEmail,
  normalizeRoleFromFirestore,
  sendPasswordResetEmailForAccount,
} from '../firebase';

describe('Firestore RBAC role normalization & post-login routing', () => {
  it('routes primary school admin email directly to admin dashboard', () => {
    const role = normalizeRoleFromFirestore('user', PRIMARY_ADMIN_EMAIL);
    expect(role).toBe('admin_sekolah');
    expect(isStaffRole(role)).toBe(true);
    const route = getPostLoginRoute(role);
    expect(route.hash).toBe('#/dashboard-admin');
    expect(route.tab).toBe('dashboard-staf');
  });

  it('routes Kepala Sekolah to executive principal dashboard', () => {
    const role = normalizeRoleFromFirestore('kepala_sekolah', 'kepsek@guru.sd.belajar.id');
    expect(role).toBe('kepala_sekolah');
    expect(isStaffRole(role)).toBe(true);
    const route = getPostLoginRoute(role);
    expect(route.hash).toBe('#/dashboard-kepsek');
    expect(route.tab).toBe('dashboard-staf');
    expect(route.label).toBe('Kepala Sekolah');
  });

  it('routes Guru / Tim TPPK to teacher complaint follow-up dashboard', () => {
    const role = normalizeRoleFromFirestore('guru', 'guru.tppk@guru.sd.belajar.id');
    expect(role).toBe('guru');
    expect(isStaffRole(role)).toBe(true);
    const route = getPostLoginRoute(role);
    expect(route.hash).toBe('#/dashboard-guru');
    expect(route.tab).toBe('dashboard-staf');
    expect(route.label).toBe('Guru / Tim TPPK');
  });

  it('routes Siswa / Orang Tua to reporter portal without staff access', () => {
    const role = normalizeRoleFromFirestore('user', 'orangtua@gmail.com');
    expect(role).toBe('orang_tua_siswa');
    expect(isStaffRole(role)).toBe(false);
    const route = getPostLoginRoute(role);
    expect(route.hash).toBe('#/beranda-pelapor');
    expect(route.tab).toBe('beranda');
    expect(route.label).toBe('Siswa / Orang Tua');
  });

  it('maps Android native Google session into verified Google user so WebView never asks to log in again', () => {
    const mapped = buildAppUserFromNativeSession({
      uid: 'uid-kepsek-01',
      displayName: 'Andi Windayani, S.Pd., M.Pd.',
      email: 'kepsek@guru.sd.belajar.id',
      photoUrl: 'https://example.com/photo.jpg',
      roleCode: 'kepala_sekolah',
      roleLabel: 'Kepala Sekolah',
    });
    expect(mapped).not.toBeNull();
    expect(mapped.auth_provider).toBe('android_google');
    expect(mapped.verification_status).toBe('verified');
    expect(mapped.role).toBe('kepala_sekolah');
    expect(mapped.email).toBe('kepsek@guru.sd.belajar.id');
    expect(mapped.phone_or_email).toBe('kepsek@guru.sd.belajar.id');
    expect(isGoogleAuthenticatedUser(mapped)).toBe(true);
    expect(isGoogleAuthenticatedUser({ auth_provider: 'school_api' })).toBe(false);
    expect(buildAppUserFromNativeSession(null)).toBeNull();
  });
  it('routes Masyarakat Umum (non-parent public registrant) to reporter portal without staff access', () => {
    const role = normalizeRoleFromFirestore('masyarakat_umum', 'warga@gmail.com');
    expect(role).toBe('masyarakat_umum');
    expect(isStaffRole(role)).toBe(false);
    const route = getPostLoginRoute(role);
    expect(route.hash).toBe('#/beranda-pelapor');
    expect(route.tab).toBe('beranda');
    expect(route.label).toBe('Masyarakat Umum (Non-Orang Tua)');
  });
});

describe('Firebase Auth password recovery validation', () => {
  it('normalizes valid recovery emails by trimming and lowercasing', () => {
    expect(normalizeRecoveryEmail('  Guru.TPPK@Belajar.ID  ')).toBe('guru.tppk@belajar.id');
    expect(normalizeRecoveryEmail('orangtua@gmail.com')).toBe('orangtua@gmail.com');
  });

  it('rejects blank, malformed, or overly long email addresses', () => {
    expect(normalizeRecoveryEmail('')).toBeNull();
    expect(normalizeRecoveryEmail('   ')).toBeNull();
    expect(normalizeRecoveryEmail('bukan-email')).toBeNull();
    expect(normalizeRecoveryEmail('user@localhost')).toBeNull();
    expect(normalizeRecoveryEmail('user name@gmail.com')).toBeNull();
    expect(normalizeRecoveryEmail(`${'a'.repeat(145)}@gmail.com`)).toBeNull();
  });

  it('rejects invalid recovery email before calling Firebase Auth', async () => {
    await expect(sendPasswordResetEmailForAccount('invalid-email')).rejects.toThrow(
      /alamat email terdaftar yang valid/i
    );
  });
});
