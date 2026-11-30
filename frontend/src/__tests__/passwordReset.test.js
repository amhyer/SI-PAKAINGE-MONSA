import { describe, expect, it } from 'vitest';
import {
  GENERIC_PASSWORD_RESET_MESSAGE,
  normalizeRecoveryEmail,
  sendPasswordResetEmailForAccount,
} from '../firebase';

describe('Forgot Password recovery helpers (Firebase Auth)', () => {
  it('normalizes valid recovery emails to trimmed lowercase', () => {
    expect(normalizeRecoveryEmail('  Guru.Monsa@Belajar.ID  ')).toBe('guru.monsa@belajar.id');
    expect(normalizeRecoveryEmail('wali.murid@gmail.com')).toBe('wali.murid@gmail.com');
  });

  it('rejects empty, malformed, or overly long emails', () => {
    expect(normalizeRecoveryEmail('')).toBeNull();
    expect(normalizeRecoveryEmail('   ')).toBeNull();
    expect(normalizeRecoveryEmail('bukan-email')).toBeNull();
    expect(normalizeRecoveryEmail('a@b')).toBeNull();
    expect(normalizeRecoveryEmail(`${'a'.repeat(145)}@example.com`)).toBeNull();
  });

  it('throws a clear validation error before calling Firebase Auth on invalid email', async () => {
    await expect(sendPasswordResetEmailForAccount('invalid-email')).rejects.toThrow(
      /alamat email terdaftar yang valid/i
    );
  });

  it('exposes a non-enumerating generic confirmation message', () => {
    expect(GENERIC_PASSWORD_RESET_MESSAGE).toContain('Firebase Auth');
    expect(GENERIC_PASSWORD_RESET_MESSAGE).toMatch(/Jika email tersebut terdaftar/i);
  });
});
