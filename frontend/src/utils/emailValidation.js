const STRICT_EMAIL_REGEX =
  /^[A-Za-z0-9+_.-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

export const DEFAULT_ADMIN_USERNAME = 'admin';

/**
 * Returns true if the trimmed login input matches the default Admin username (`admin`).
 */
export function isAdminCredential(rawValue) {
  return String(rawValue ?? '').trim().toLowerCase() === DEFAULT_ADMIN_USERNAME;
}

/**
 * Evaluates an email address in real time as the user types.
 * Returns { status, isValid, isInvalid, message }.
 */
export function validateEmailRealtime(rawEmail) {
  const value = String(rawEmail ?? '');
  if (!value.trim()) {
    return { status: 'empty', isValid: false, isInvalid: false, message: '' };
  }

  const trimmed = value.trim();
  if (/\s/.test(trimmed)) {
    return {
      status: 'spaces',
      isValid: false,
      isInvalid: true,
      message: 'Alamat email tidak boleh mengandung spasi.',
    };
  }

  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) {
    return {
      status: 'missing_at',
      isValid: false,
      isInvalid: true,
      message: 'Format email tidak valid: sertakan tanda "@" (contoh: nama@belajar.id).',
    };
  }

  const localPart = trimmed.slice(0, atIndex);
  const domainPart = trimmed.slice(atIndex + 1);

  if (
    domainPart.includes('@') ||
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..')
  ) {
    return {
      status: 'invalid_format',
      isValid: false,
      isInvalid: true,
      message: 'Format email tidak valid. Contoh: nama@gmail.com atau nama@belajar.id.',
    };
  }

  if (
    !domainPart ||
    !domainPart.includes('.') ||
    domainPart.startsWith('.') ||
    domainPart.endsWith('.') ||
    domainPart.includes('..')
  ) {
    return {
      status: 'invalid_domain',
      isValid: false,
      isInvalid: true,
      message: 'Domain email belum lengkap (contoh: @gmail.com atau @monsa.sch.id).',
    };
  }

  const tld = domainPart.slice(domainPart.lastIndexOf('.') + 1);
  if (tld.length < 2 || !/^[A-Za-z]+$/.test(tld)) {
    return {
      status: 'invalid_domain',
      isValid: false,
      isInvalid: true,
      message: 'Domain email belum lengkap (contoh: @gmail.com atau @monsa.sch.id).',
    };
  }

  if (!STRICT_EMAIL_REGEX.test(trimmed)) {
    return {
      status: 'invalid_format',
      isValid: false,
      isInvalid: true,
      message: 'Format email tidak valid. Contoh: nama@gmail.com atau nama@belajar.id.',
    };
  }

  return { status: 'valid', isValid: true, isInvalid: false, message: '' };
}

/**
 * Classifies and validates a login identifier, explicitly distinguishing between:
 * - `admin` (default school Admin username credential, no `@` required)
 * - regular user email-based credentials (`email`)
 * - legacy school phone numbers (`phone`)
 */
export function classifyLoginCredential(rawValue, { allowAdminUsername = true } = {}) {
  const value = String(rawValue ?? '');
  const trimmed = value.trim();
  if (!trimmed) {
    return {
      credentialType: 'empty',
      kind: 'empty',
      normalized: '',
      isAdminCredential: false,
      status: 'empty',
      isValid: false,
      isInvalid: false,
      message: '',
    };
  }

  if (allowAdminUsername && isAdminCredential(trimmed)) {
    return {
      credentialType: 'admin',
      kind: 'username',
      normalized: DEFAULT_ADMIN_USERNAME,
      isAdminCredential: true,
      status: 'valid',
      isValid: true,
      isInvalid: false,
      message: '',
    };
  }

  const looksLikePhoneOnly = /^[+\d\s()-]+$/.test(trimmed);
  if (looksLikePhoneOnly) {
    const digitsOnly = trimmed.replace(/\D/g, '');
    if (digitsOnly.length < 9 || digitsOnly.length > 15) {
      return {
        credentialType: 'phone',
        kind: 'phone',
        normalized: trimmed,
        isAdminCredential: false,
        status: 'invalid_phone',
        isValid: false,
        isInvalid: true,
        message: 'Nomor HP minimal 9–15 digit atau masukkan alamat email yang valid.',
      };
    }
    return {
      credentialType: 'phone',
      kind: 'phone',
      normalized: trimmed,
      isAdminCredential: false,
      status: 'valid',
      isValid: true,
      isInvalid: false,
      message: '',
    };
  }

  const emailResult = validateEmailRealtime(trimmed);
  const message =
    allowAdminUsername && emailResult.status === 'missing_at'
      ? 'Format email tidak valid: sertakan tanda "@" (khusus Admin Sekolah cukup ketik "admin").'
      : emailResult.message;

  return {
    credentialType: 'email',
    kind: 'email',
    normalized: trimmed.toLowerCase(),
    isAdminCredential: false,
    ...emailResult,
    message,
  };
}

/**
 * Real-time validator for login fields accepting the default `admin` username,
 * a registered email address, or a legacy phone number.
 */
export function validateLoginIdentifierRealtime(rawValue, options = {}) {
  return classifyLoginCredential(rawValue, options);
}
