package id.makassar.monsalapor.ui.auth

import id.makassar.monsalapor.data.SchoolRole
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SchoolAccountAuthTest {

    @Test
    fun defaultAdminCredentialsAuthenticateDirectlyAsAdminSekolah() {
        val result = authenticateLocalSchoolAccount(
            rawIdentifier = "admin",
            password = "demo123",
            demoDisabled = false,
        )

        assertTrue(result.isSuccess)
        val session = result.getOrThrow()
        assertEquals("admin", session.username)
        assertEquals(SchoolRole.ADMIN_SEKOLAH, session.role)
        assertEquals("local-4-v1", session.authToken)
        assertEquals(SchoolAccountSession.SOURCE_LOCAL, session.source)
    }

    @Test
    fun uppercaseAdminWithSpacesAuthenticatesDirectly() {
        val result = authenticateLocalSchoolAccount(
            rawIdentifier = "  ADMIN  ",
            password = "demo123",
            demoDisabled = false,
        )

        assertTrue(result.isSuccess)
        assertEquals(SchoolRole.ADMIN_SEKOLAH, result.getOrThrow().role)
    }

    @Test
    fun wrongPasswordForAdminFailsWithHelpfulMessage() {
        val result = authenticateLocalSchoolAccount(
            rawIdentifier = "admin",
            password = "wrongpassword",
            demoDisabled = false,
        )

        assertTrue(result.isFailure)
        assertTrue(result.exceptionOrNull()?.message.orEmpty().contains("demo123"))
    }

    @Test
    fun unknownEmailOfflineSuggestsGoogleSignIn() {
        val result = authenticateLocalSchoolAccount(
            rawIdentifier = "guru@belajar.id",
            password = "password123",
            demoDisabled = false,
        )

        assertTrue(result.isFailure)
        assertTrue(result.exceptionOrNull()?.message.orEmpty().contains("Masuk dengan Google"))
    }

    @Test
    fun demoDisabledRejectsLocalFallback() {
        val result = authenticateLocalSchoolAccount(
            rawIdentifier = "admin",
            password = "demo123",
            demoDisabled = true,
        )

        assertTrue(result.isFailure)
    }
}
