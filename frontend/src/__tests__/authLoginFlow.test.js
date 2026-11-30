import { describe, expect, it } from 'vitest';
import {
  classifyLoginCredential,
  isAdminCredential,
} from '../utils/emailValidation';
import { handleLocalApi, syncLocalUser } from '../localFallback';
import {
  getPostLoginRoute,
  isStaffRole,
  normalizeRoleFromFirestore,
} from '../firebase';

describe('React auth credential classification (admin vs regular email)', () => {
  it('classifies default admin username distinctly from email credentials', () => {
    expect(isAdminCredential('admin')).toBe(true);
    expect(isAdminCredential('  ADMIN  ')).toBe(true);
    expect(isAdminCredential('admin@monsa.sch.id')).toBe(false);

    const adminCred = classifyLoginCredential('  Admin ');
    expect(adminCred.credentialType).toBe('admin');
    expect(adminCred.isAdminCredential).toBe(true);
    expect(adminCred.normalized).toBe('admin');
    expect(adminCred.isValid).toBe(true);
    expect(adminCred.isInvalid).toBe(false);
  });

  it('classifies regular registered email addresses and rejects non-admin bare usernames', () => {
    const emailCred = classifyLoginCredential('  Kepsek@Monsa.SCH.ID ');
    expect(emailCred.credentialType).toBe('email');
    expect(emailCred.isAdminCredential).toBe(false);
    expect(emailCred.normalized).toBe('kepsek@monsa.sch.id');
    expect(emailCred.isValid).toBe(true);

    const invalidBareUser = classifyLoginCredential('kepsek');
    expect(invalidBareUser.credentialType).toBe('email');
    expect(invalidBareUser.isInvalid).toBe(true);
    expect(invalidBareUser.message).toMatch(/khusus Admin Sekolah cukup ketik "admin"/i);
  });
});

describe('Admin vs regular email login & post-login dashboard loading', () => {
  it('authenticates default admin username and loads all school complaints for Admin Dashboard', async () => {
    syncLocalUser(null);
    const loginRes = await handleLocalApi('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        phone_or_email: 'admin',
        password: 'demo123',
        auth_mode: 'admin_username',
      }),
    });

    expect(loginRes.auth_mode).toBe('admin_username');
    expect(loginRes.token).toMatch(/^local-/);
    expect(loginRes.user.phone_or_email).toBe('admin');

    const role = normalizeRoleFromFirestore(loginRes.user.role, loginRes.user.phone_or_email);
    expect(role).toBe('admin_sekolah');
    expect(isStaffRole(role)).toBe(true);

    const route = getPostLoginRoute(role);
    expect(route.tab).toBe('dashboard-staf');
    expect(route.hash).toBe('#/dashboard-admin');

    const complaintsRes = await handleLocalApi('/api/complaints', {
      method: 'GET',
      headers: { Authorization: `Bearer ${loginRes.token}` },
    });
    expect(Array.isArray(complaintsRes.items)).toBe(true);
    expect(complaintsRes.items.length).toBeGreaterThan(0);
  });

  it('authenticates Kepala Sekolah & Guru via registered email and loads staff dashboard complaints', async () => {
    for (const [email, expectedRole, expectedHash] of [
      ['kepsek@monsa.sch.id', 'kepala_sekolah', '#/dashboard-kepsek'],
      ['guru@monsa.sch.id', 'guru', '#/dashboard-guru'],
    ]) {
      syncLocalUser(null);
      const loginRes = await handleLocalApi('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          phone_or_email: email,
          password: 'demo123',
          auth_mode: 'email',
        }),
      });

      expect(loginRes.auth_mode).toBe('email');
      const role = normalizeRoleFromFirestore(loginRes.user.role, loginRes.user.email);
      expect(role).toBe(expectedRole);
      expect(isStaffRole(role)).toBe(true);

      const route = getPostLoginRoute(role);
      expect(route.tab).toBe('dashboard-staf');
      expect(route.hash).toBe(expectedHash);

      const complaintsRes = await handleLocalApi('/api/complaints', {
        method: 'GET',
        headers: { Authorization: `Bearer ${loginRes.token}` },
      });
      expect(complaintsRes.items.length).toBeGreaterThan(0);
    }
  });

  it('authenticates Orang Tua via registered email and routes to reporter portal', async () => {
    syncLocalUser(null);
    const loginRes = await handleLocalApi('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        phone_or_email: 'orangtua@monsa.sch.id',
        password: 'demo123',
        auth_mode: 'email',
      }),
    });

    const role = normalizeRoleFromFirestore(loginRes.user.role, loginRes.user.email);
    expect(role).toBe('orang_tua_siswa');
    expect(isStaffRole(role)).toBe(false);

    const route = getPostLoginRoute(role);
    expect(route.tab).toBe('beranda');
    expect(route.hash).toBe('#/beranda-pelapor');
  });

  it('rejects wrong password for admin and regular email accounts', async () => {
    await expect(
      handleLocalApi('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          phone_or_email: 'admin',
          password: 'wrong',
          auth_mode: 'admin_username',
        }),
      })
    ).rejects.toThrow(/Kata sandi akun Admin salah/i);

    await expect(
      handleLocalApi('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          phone_or_email: 'kepsek@monsa.sch.id',
          password: 'wrong',
          auth_mode: 'email',
        }),
      })
    ).rejects.toThrow(/Email terdaftar atau kata sandi salah/i);
  });
});
