export const MIN_PASSWORD_LENGTH = 8;

const DIGIT_REGEX = /\d/;
const SPECIAL_CHAR_REGEX = /[^A-Za-z0-9\s]/;
const UPPER_REGEX = /[A-Z]/;
const LOWER_REGEX = /[a-z]/;

const LEVEL_LABELS = {
  empty: 'Belum diisi',
  weak: 'Lemah',
  fair: 'Cukup',
  good: 'Kuat',
  strong: 'Sangat Kuat',
};

/**
 * Evaluates password strength in real time based on:
 * - Minimum length (>= 8 characters)
 * - At least one digit (0-9)
 * - At least one special character (non-alphanumeric, non-whitespace)
 * - Bonus credit for mixed uppercase & lowercase or >= 12 characters
 */
export function evaluatePasswordStrength(rawPassword) {
  const password = typeof rawPassword === 'string' ? rawPassword : '';
  if (!password) {
    return {
      hasMinLength: false,
      hasDigit: false,
      hasSpecialChar: false,
      hasMixedCase: false,
      score: 0,
      level: 'empty',
      label: LEVEL_LABELS.empty,
      isValid: false,
    };
  }

  const hasMinLength = password.length >= MIN_PASSWORD_LENGTH;
  const hasDigit = DIGIT_REGEX.test(password);
  const hasSpecialChar = SPECIAL_CHAR_REGEX.test(password);
  const hasMixedCase = UPPER_REGEX.test(password) && LOWER_REGEX.test(password);

  const requiredMetCount = [hasMinLength, hasDigit, hasSpecialChar].filter(Boolean).length;
  const isValid = hasMinLength && hasDigit && hasSpecialChar;

  let score = 1;
  let level = 'weak';
  if (isValid && (hasMixedCase || password.length >= 12)) {
    score = 4;
    level = 'strong';
  } else if (isValid) {
    score = 3;
    level = 'good';
  } else if (requiredMetCount === 2) {
    score = 2;
    level = 'fair';
  }

  return {
    hasMinLength,
    hasDigit,
    hasSpecialChar,
    hasMixedCase,
    score,
    level,
    label: LEVEL_LABELS[level],
    isValid,
  };
}

export function getPasswordWeakMessage(strength) {
  const missing = [];
  if (!strength?.hasMinLength) missing.push(`minimal ${MIN_PASSWORD_LENGTH} karakter`);
  if (!strength?.hasDigit) missing.push('minimal 1 angka (0-9)');
  if (!strength?.hasSpecialChar) missing.push('minimal 1 karakter khusus (!@#$%^&*)');
  if (missing.length === 0) return '';
  return `Kata sandi belum memenuhi syarat keamanan: ${missing.join(', ')}.`;
}
