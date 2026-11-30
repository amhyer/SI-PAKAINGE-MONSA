import { normalizeRoleFromFirestore } from '../firebase';

/** Automated inactivity timeout for Admin Dashboard sessions (15 minutes). */
export const ADMIN_SESSION_TIMEOUT_MS = 15 * 60 * 1000;

/** Warning countdown window prior to automated Admin sign-out (2 minutes). */
export const ADMIN_SESSION_WARNING_MS = 2 * 60 * 1000;

/** Message shown on the Login screen after an automated Admin inactivity redirect. */
export const ADMIN_SESSION_TIMEOUT_NOTICE =
  'Sesi Dashboard Admin telah berakhir otomatis setelah 15 menit tidak aktif demi keamanan. Silakan masuk kembali.';

/**
 * Returns true strictly for authenticated Admin Sekolah dashboard sessions.
 * Non-admin roles (Kepala Sekolah, Guru, Orang Tua/Siswa, Masyarakat Umum) are unaffected.
 */
export function isAdminDashboardSession(user, resolvedRole = '') {
  if (!user) return false;
  const effectiveRole =
    resolvedRole ||
    normalizeRoleFromFirestore(
      user.role || user.normalized_role,
      user.email || user.phone_or_email
    );
  return effectiveRole === 'admin_sekolah';
}

/**
 * Computes remaining milliseconds before an Admin session expires due to inactivity.
 */
export function computeSessionRemainingMs(
  lastActivityAt,
  nowMs = Date.now(),
  timeoutMs = ADMIN_SESSION_TIMEOUT_MS
) {
  const safeTimeout = Math.max(0, Number(timeoutMs) || 0);
  const last = Number(lastActivityAt);
  const now = Number(nowMs);
  if (!Number.isFinite(last) || !Number.isFinite(now)) {
    return safeTimeout;
  }
  const idleMs = Math.max(0, now - last);
  return Math.max(0, safeTimeout - idleMs);
}

export function hasSessionExpired(
  lastActivityAt,
  nowMs = Date.now(),
  timeoutMs = ADMIN_SESSION_TIMEOUT_MS
) {
  return computeSessionRemainingMs(lastActivityAt, nowMs, timeoutMs) <= 0;
}

export function shouldShowTimeoutWarning(
  lastActivityAt,
  nowMs = Date.now(),
  timeoutMs = ADMIN_SESSION_TIMEOUT_MS,
  warningMs = ADMIN_SESSION_WARNING_MS
) {
  const remaining = computeSessionRemainingMs(lastActivityAt, nowMs, timeoutMs);
  const safeWarning = Math.max(0, Number(warningMs) || 0);
  return remaining > 0 && remaining <= safeWarning;
}

export function formatRemainingCountdown(remainingMs) {
  const safeMs = Math.max(0, Number(remainingMs) || 0);
  const totalSeconds = Math.ceil(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
