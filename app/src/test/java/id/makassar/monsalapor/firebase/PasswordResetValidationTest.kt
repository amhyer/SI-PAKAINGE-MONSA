package id.makassar.monsalapor.firebase

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PasswordResetValidationTest {

    @Test
    fun normalizeRecoveryEmail_trimsAndLowercasesValidEmails() {
        assertEquals(
            "guru.tppk@belajar.id",
            normalizeRecoveryEmail("  Guru.TPPK@Belajar.ID  "),
        )
        assertEquals(
            "orangtua@gmail.com",
            normalizeRecoveryEmail("orangtua@gmail.com"),
        )
    }

    @Test
    fun normalizeRecoveryEmail_rejectsBlankMalformedOrOverlongEmails() {
        assertNull(normalizeRecoveryEmail(""))
        assertNull(normalizeRecoveryEmail("    "))
        assertNull(normalizeRecoveryEmail("bukan-email"))
        assertNull(normalizeRecoveryEmail("user@localhost"))
        assertNull(normalizeRecoveryEmail("user name@gmail.com"))
        assertNull(normalizeRecoveryEmail("${"a".repeat(145)}@gmail.com"))
    }

    @Test
    fun sendSecurePasswordResetEmail_returnsErrorForInvalidEmailWithoutTouchingFirebase() = runBlocking {
        val result = sendSecurePasswordResetEmail("not-an-email")
        assertTrue(result is PasswordResetResult.Error)
    }
}
