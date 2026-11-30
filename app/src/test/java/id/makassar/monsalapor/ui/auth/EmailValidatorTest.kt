package id.makassar.monsalapor.ui.auth

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EmailValidatorTest {

    @Test
    fun blankEmailReturnsEmptyWithoutError() {
        val status = validateEmailRealtime("   ")
        assertEquals(EmailValidationStatus.EMPTY, status)
        assertFalse(status.isInvalid)
        assertFalse(status.isValid)
    }

    @Test
    fun detectsSpacesInsideEmail() {
        val status = validateEmailRealtime("guru monsa@belajar.id")
        assertEquals(EmailValidationStatus.CONTAINS_SPACES, status)
        assertTrue(status.isInvalid)
    }

    @Test
    fun detectsMissingAtSymbol() {
        assertEquals(EmailValidationStatus.MISSING_AT, validateEmailRealtime("gurumonsa"))
        assertEquals(EmailValidationStatus.MISSING_AT, validateEmailRealtime("@gmail.com"))
    }

    @Test
    fun detectsIncompleteOrInvalidDomain() {
        assertEquals(EmailValidationStatus.INVALID_DOMAIN, validateEmailRealtime("guru@"))
        assertEquals(EmailValidationStatus.INVALID_DOMAIN, validateEmailRealtime("guru@gmail"))
        assertEquals(EmailValidationStatus.INVALID_DOMAIN, validateEmailRealtime("guru@gmail.c"))
        assertEquals(EmailValidationStatus.INVALID_DOMAIN, validateEmailRealtime("guru@.gmail.com"))
    }

    @Test
    fun detectsMalformedLocalPartOrMultipleAt() {
        assertEquals(EmailValidationStatus.INVALID_FORMAT, validateEmailRealtime("guru..monsa@gmail.com"))
        assertEquals(EmailValidationStatus.INVALID_FORMAT, validateEmailRealtime("a@b@gmail.com"))
    }

    @Test
    fun acceptsValidSchoolAndGoogleEmails() {
        assertTrue(validateEmailRealtime("nama@belajar.id").isValid)
        assertTrue(validateEmailRealtime("  orangtua.kelas4@monsa.sch.id  ").isValid)
        assertTrue(validateEmailRealtime("amhyer21091993@gmail.com").isValid)
    }

    @Test
    fun loginValidatorAcceptsDefaultAdminUsernameWithoutEmailAndRequiresEmailForOtherRoles() {
        assertTrue(isDefaultAdminUsername("admin"))
        assertTrue(isDefaultAdminUsername("  Admin  "))
        assertFalse(isDefaultAdminUsername("admin@monsa.sch.id"))

        assertEquals(EmailValidationStatus.VALID, validateLoginIdentifierRealtime("admin"))
        assertEquals(EmailValidationStatus.VALID, validateLoginIdentifierRealtime("Admin"))
        assertEquals(EmailValidationStatus.VALID, validateLoginIdentifierRealtime("orangtua@monsa.sch.id"))
        assertEquals(EmailValidationStatus.MISSING_AT, validateLoginIdentifierRealtime("guru"))
        assertEquals(EmailValidationStatus.INVALID_DOMAIN, validateLoginIdentifierRealtime("guru@monsa"))
        // Strict email validator for password recovery still rejects non-email "admin"
        assertEquals(EmailValidationStatus.MISSING_AT, validateEmailRealtime("admin"))
    }
}
