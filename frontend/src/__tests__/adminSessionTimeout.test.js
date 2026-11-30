import { describe, expect, it } from 'vitest';
import {
  ADMIN_SESSION_TIMEOUT_MS,
  ADMIN_SESSION_TIMEOUT_NOTICE,
  ADMIN_SESSION_WARNING_MS,
  computeSessionRemainingMs,
  formatRemainingCountdown,
  hasSessionExpired,
  isAdminDashboardSession,
  shouldShowTimeoutWarning,
} from '../utils/adminSessionTimeout';

describe('Admin 15-minute inactivity session timeout utilities', () => {
  it('defines exact 15-minute timeout and 2-minute warning constants', () => {
    expect(ADMIN_SESSION_TIMEOUT_MS).toBe(15 * 60 * 1000);
    expect(ADMIN_SESSION_WARNING_MS).toBe(2 * 60 * 1000);
    expect(ADMIN_SESSION_TIMEOUT_NOTICE).toContain('15 menit');
  });

  it('activates only for authenticated admin_sekolah sessions', () => {
    expect(isAdminDashboardSession(null, 'admin_sekolah')).toBe(false);
    expect(isAdminDashboardSession({ id: 1, email: 'admin', role: 'admin_sekolah' })).toBe(true);
    expect(isAdminDashboardSession({ id: 1, email: 'admin', role: 'admin' })).toBe(true);
    expect(
      isAdminDashboardSession({ id: 2, email: 'amhyer21091993@gmail.com', role: 'user' })
    ).toBe(true);
    expect(
      isAdminDashboardSession({ id: 3, email: 'guru@monsa.sch.id', role: 'guru' }, 'guru')
    ).toBe(false);
    expect(
      isAdminDashboardSession(
        { id: 4, email: 'kepsek@monsa.sch.id', role: 'kepala_sekolah' },
        'kepala_sekolah'
      )
    ).toBe(false);
    expect(
      isAdminDashboardSession(
        { id: 5, email: 'ortu@monsa.sch.id', role: 'orang_tua_siswa' },
        'orang_tua_siswa'
      )
    ).toBe(false);
  });

  it('does not warn or expire before minute 13 of inactivity', () => {
    const start = 1_700_000_000_000;
    const atTenMinutes = start + 10 * 60 * 1000;

    expect(computeSessionRemainingMs(start, atTenMinutes)).toBe(5 * 60 * 1000);
    expect(shouldShowTimeoutWarning(start, atTenMinutes)).toBe(false);
    expect(hasSessionExpired(start, atTenMinutes)).toBe(false);
  });

  it('shows warning countdown during the final 2 minutes before expiry', () => {
    const start = 1_700_000_000_000;
    const atThirteenMinutes = start + 13 * 60 * 1000;
    const atFourteenMinFifteenSec = start + 14 * 60 * 1000 + 15 * 1000;

    expect(shouldShowTimeoutWarning(start, atThirteenMinutes)).toBe(true);
    expect(hasSessionExpired(start, atThirteenMinutes)).toBe(false);
    expect(formatRemainingCountdown(computeSessionRemainingMs(start, atThirteenMinutes))).toBe('02:00');

    expect(shouldShowTimeoutWarning(start, atFourteenMinFifteenSec)).toBe(true);
    expect(formatRemainingCountdown(computeSessionRemainingMs(start, atFourteenMinFifteenSec))).toBe(
      '00:45'
    );
  });

  it('expires at exactly 15 minutes of inactivity and handles backgrounded tab return', () => {
    const start = 1_700_000_000_000;
    const atFifteenMinutes = start + ADMIN_SESSION_TIMEOUT_MS;
    const returnedAfterTwentyMinutes = start + 20 * 60 * 1000;

    expect(computeSessionRemainingMs(start, atFifteenMinutes)).toBe(0);
    expect(hasSessionExpired(start, atFifteenMinutes)).toBe(true);
    expect(shouldShowTimeoutWarning(start, atFifteenMinutes)).toBe(false);

    expect(computeSessionRemainingMs(start, returnedAfterTwentyMinutes)).toBe(0);
    expect(hasSessionExpired(start, returnedAfterTwentyMinutes)).toBe(true);
  });

  it('resets countdown cleanly when admin user interacts before 15 minutes', () => {
    const start = 1_700_000_000_000;
    const activityAtMin14 = start + 14 * 60 * 1000;
    const checkAtMin16 = start + 16 * 60 * 1000;

    expect(hasSessionExpired(start, checkAtMin16)).toBe(true);
    expect(hasSessionExpired(activityAtMin14, checkAtMin16)).toBe(false);
    expect(shouldShowTimeoutWarning(activityAtMin14, checkAtMin16)).toBe(false);
    expect(computeSessionRemainingMs(activityAtMin14, checkAtMin16)).toBe(13 * 60 * 1000);
  });

  it('formats countdowns cleanly with rounded-up seconds', () => {
    expect(formatRemainingCountdown(120_000)).toBe('02:00');
    expect(formatRemainingCountdown(60_001)).toBe('01:01');
    expect(formatRemainingCountdown(9_100)).toBe('00:10');
    expect(formatRemainingCountdown(0)).toBe('00:00');
    expect(formatRemainingCountdown(-2_500)).toBe('00:00');
  });
});
