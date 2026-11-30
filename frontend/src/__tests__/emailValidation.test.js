import { describe, expect, it } from 'vitest';
import {
  validateEmailRealtime,
  validateLoginIdentifierRealtime,
} from '../utils/emailValidation';

describe('Real-time email validation', () => {
  it('treats empty input as neutral before submit', () => {
    const res = validateEmailRealtime('');
    expect(res.status).toBe('empty');
    expect(res.isInvalid).toBe(false);
    expect(res.isValid).toBe(false);
  });

  it('flags spaces, missing @, and incomplete domains in real time', () => {
    expect(validateEmailRealtime('budi santoso@gmail.com').status).toBe('spaces');
    expect(validateEmailRealtime('budi').status).toBe('missing_at');
    expect(validateEmailRealtime('budi@').status).toBe('invalid_domain');
    expect(validateEmailRealtime('budi@gmail').status).toBe('invalid_domain');
    expect(validateEmailRealtime('budi@gmail.c').status).toBe('invalid_domain');
    expect(validateEmailRealtime('budi..s@gmail.com').status).toBe('invalid_format');
  });

  it('accepts valid email addresses immediately', () => {
    expect(validateEmailRealtime('orangtua@monsa.sch.id').isValid).toBe(true);
    expect(validateEmailRealtime('  guru.tppk@belajar.id ').isValid).toBe(true);
  });

  it('validates mixed email/phone login fields accurately in real time', () => {
    const badEmail = validateLoginIdentifierRealtime('orangtua@monsa');
    expect(badEmail.kind).toBe('email');
    expect(badEmail.isInvalid).toBe(true);
    expect(badEmail.message).toMatch(/Domain email/i);

    const goodEmail = validateLoginIdentifierRealtime('orangtua@monsa.sch.id');
    expect(goodEmail.kind).toBe('email');
    expect(goodEmail.isValid).toBe(true);

    const shortPhone = validateLoginIdentifierRealtime('08123');
    expect(shortPhone.kind).toBe('phone');
    expect(shortPhone.isInvalid).toBe(true);

    const goodPhone = validateLoginIdentifierRealtime('081234567890');
    expect(goodPhone.kind).toBe('phone');
    expect(goodPhone.isValid).toBe(true);

    const defaultAdmin = validateLoginIdentifierRealtime('admin');
    expect(defaultAdmin.kind).toBe('username');
    expect(defaultAdmin.isValid).toBe(true);
    expect(defaultAdmin.isInvalid).toBe(false);

    const adminUpper = validateLoginIdentifierRealtime('Admin');
    expect(adminUpper.kind).toBe('username');
    expect(adminUpper.isValid).toBe(true);

    const adminDisallowedOnRegister = validateLoginIdentifierRealtime('admin', { allowAdminUsername: false });
    expect(adminDisallowedOnRegister.isInvalid).toBe(true);
  });
});
