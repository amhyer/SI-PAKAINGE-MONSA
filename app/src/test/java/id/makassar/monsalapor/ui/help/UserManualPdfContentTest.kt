package id.makassar.monsalapor.ui.help

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class UserManualPdfContentTest {

    @Test
    fun catalogProvidesBothTeacherAndParentPdfManuals() {
        assertEquals(2, UserManualPdfGenerator.MANUAL_CATALOG.size)

        val guru = UserManualPdfGenerator.findManualById("guru")
        val parent = UserManualPdfGenerator.findManualById("orang_tua")

        assertEquals(UserManualAudience.GURU, guru.audience)
        assertTrue(guru.fileName.endsWith(".pdf"))
        assertTrue(guru.chapters.size >= 5)
        assertTrue(guru.chapters.all { it.steps.isNotEmpty() })

        assertEquals(UserManualAudience.ORANG_TUA, parent.audience)
        assertTrue(parent.fileName.endsWith(".pdf"))
        assertTrue(parent.chapters.size >= 5)
        assertTrue(parent.chapters.all { it.steps.isNotEmpty() })
    }

    @Test
    fun operationalFaqsCoverAdminTimeoutOfflineSyncAndLoginRules() {
        val combined = UserManualPdfGenerator.OPERATIONAL_FAQS
            .joinToString(" ") { "${it.question} ${it.answer}" }
            .lowercase()

        assertTrue(combined.contains("admin"))
        assertTrue(combined.contains("offline"))
        assertTrue(combined.contains("15 menit"))
        assertTrue(combined.contains("anonim"))
    }
}
