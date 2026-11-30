import { describe, expect, it } from 'vitest';
import {
  MIN_PASSWORD_LENGTH,
  evaluatePasswordStrength,
  getPasswordWeakMessage,
} from '../utils/passwordStrength';

describe('Real-time password strength validation', () => {
  it('returns empty state for blank input', () => {
    const res = evaluatePasswordStrength('');
    expect(res.level).toBe('empty');
    expect(res.score).toBe(0);
    expect(res.isValid).toBe(false);
    expect(res.hasMinLength).toBe(false);
    expect(res.hasDigit).toBe(false);
    expect(res.hasSpecialChar).toBe(false);
  });

  it('flags short password without digits or special characters as weak', () => {
    const res = evaluatePasswordStrength('abcde');
    expect(res.level).toBe('weak');
    expect(res.score).toBe(1);
    expect(res.isValid).toBe(false);
    expect(getPasswordWeakMessage(res)).toContain(`minimal ${MIN_PASSWORD_LENGTH} karakter`);
    expect(getPasswordWeakMessage(res)).toContain('angka');
    expect(getPasswordWeakMessage(res)).toContain('karakter khusus');
  });

  it('flags password with length and digit but no special character as fair and invalid', () => {
    const res = evaluatePasswordStrength('monsa2026');
    expect(res.level).toBe('fair');
    expect(res.score).toBe(2);
    expect(res.hasMinLength).toBe(true);
    expect(res.hasDigit).toBe(true);
    expect(res.hasSpecialChar).toBe(false);
    expect(res.isValid).toBe(false);
  });

  it('does not treat spaces as special characters', () => {
    const res = evaluatePasswordStrength('monsa 2026');
    expect(res.hasSpecialChar).toBe(false);
    expect(res.isValid).toBe(false);
  });

  it('accepts password meeting min length, digit, and special char as good', () => {
    const res = evaluatePasswordStrength('monsa2026!');
    expect(res.level).toBe('good');
    expect(res.score).toBe(3);
    expect(res.isValid).toBe(true);
    expect(getPasswordWeakMessage(res)).toBe('');
  });

  it('upgrades valid password with mixed case to strong', () => {
    const res = evaluatePasswordStrength('Monsa2026!');
    expect(res.level).toBe('strong');
    expect(res.score).toBe(4);
    expect(res.hasMixedCase).toBe(true);
    expect(res.isValid).toBe(true);
  });
});
