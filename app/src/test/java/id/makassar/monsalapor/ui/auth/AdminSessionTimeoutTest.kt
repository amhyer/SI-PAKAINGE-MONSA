package id.makassar.monsalapor.ui.auth

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AdminSessionTimeoutTest {

    @Test
    fun timeoutConstantIsExactly15Minutes() {
        assertEquals(15L * 60L * 1000L, ADMIN_INACTIVITY_TIMEOUT_MS)
        assertEquals(2L * 60L * 1000L, ADMIN_INACTIVITY_WARNING_MS)
    }

    @Test
    fun activeSessionBeforeWarningWindowDoesNotWarnOrExpire() {
        val start = 100_000L
        val afterTenMinutes = start + (10L * 60L * 1000L)

        assertEquals(5L * 60L * 1000L, computeAdminSessionRemainingMs(start, afterTenMinutes))
        assertFalse(isAdminSessionWarningActive(start, afterTenMinutes))
        assertFalse(hasAdminSessionTimedOut(start, afterTenMinutes))
    }

    @Test
    fun entersWarningWindowInFinalTwoMinutes() {
        val start = 100_000L
        val afterThirteenMinutes = start + (13L * 60L * 1000L)
        val afterFourteenMinutesThirtySeconds = start + (14L * 60L * 1000L) + 30_000L

        assertTrue(isAdminSessionWarningActive(start, afterThirteenMinutes))
        assertFalse(hasAdminSessionTimedOut(start, afterThirteenMinutes))

        assertTrue(isAdminSessionWarningActive(start, afterFourteenMinutesThirtySeconds))
        assertEquals("00:30", formatCountdownMmSs(computeAdminSessionRemainingMs(start, afterFourteenMinutesThirtySeconds)))
    }

    @Test
    fun expiresAtExactly15MinutesOfInactivity() {
        val start = 50_000L
        val atFifteenMinutes = start + ADMIN_INACTIVITY_TIMEOUT_MS
        val pastFifteenMinutes = atFifteenMinutes + 45_000L

        assertEquals(0L, computeAdminSessionRemainingMs(start, atFifteenMinutes))
        assertTrue(hasAdminSessionTimedOut(start, atFifteenMinutes))
        assertFalse(isAdminSessionWarningActive(start, atFifteenMinutes))

        assertEquals(0L, computeAdminSessionRemainingMs(start, pastFifteenMinutes))
        assertTrue(hasAdminSessionTimedOut(start, pastFifteenMinutes))
    }

    @Test
    fun userActivityResetsInactivityCountdown() {
        val start = 10_000L
        val newActivityAtFourteenMinutes = start + (14L * 60L * 1000L)
        val checkAtSixteenMinutes = start + (16L * 60L * 1000L)

        // Without activity reset, session would have expired
        assertTrue(hasAdminSessionTimedOut(start, checkAtSixteenMinutes))

        // With activity reset at minute 14, 13 minutes remain at minute 16
        assertFalse(hasAdminSessionTimedOut(newActivityAtFourteenMinutes, checkAtSixteenMinutes))
        assertFalse(isAdminSessionWarningActive(newActivityAtFourteenMinutes, checkAtSixteenMinutes))
        assertEquals(
            13L * 60L * 1000L,
            computeAdminSessionRemainingMs(newActivityAtFourteenMinutes, checkAtSixteenMinutes),
        )
    }

    @Test
    fun countdownFormattingRoundsUpPartialSeconds() {
        assertEquals("02:00", formatCountdownMmSs(120_000L))
        assertEquals("01:01", formatCountdownMmSs(60_001L))
        assertEquals("00:05", formatCountdownMmSs(4_200L))
        assertEquals("00:00", formatCountdownMmSs(0L))
        assertEquals("00:00", formatCountdownMmSs(-5_000L))
    }
}
