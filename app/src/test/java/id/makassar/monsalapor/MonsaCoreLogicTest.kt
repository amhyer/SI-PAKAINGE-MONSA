package id.makassar.monsalapor

import com.google.firebase.Timestamp
import id.makassar.monsalapor.data.CloudComplaint
import id.makassar.monsalapor.data.MonsaFirestoreRepository
import id.makassar.monsalapor.data.SchoolRole
import id.makassar.monsalapor.ui.complaints.computeDashboardAnalytics
import id.makassar.monsalapor.ui.maps.SchoolMapsViewModel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Date

class MonsaCoreLogicTest {

    @Test
    fun computeDashboardAnalytics_aggregatesStatusesCategoriesAndTrendAccurately() {
        val nowMillis = 1_760_000_000_000L
        val oneDayMs = 86_400_000L
        val complaints = listOf(
            CloudComplaint(
                id = "c1",
                category = "Perundungan / Bullying (TPPK)",
                urgency = "Darurat Anak",
                status = MonsaFirestoreRepository.STATUS_WAITING,
                anonymousReport = true,
                priorityRentan = true,
                createdAt = Timestamp(Date(nowMillis)),
            ),
            CloudComplaint(
                id = "c2",
                category = "Fasilitas Kelas / Toilet / Kantin",
                urgency = "Penting",
                status = MonsaFirestoreRepository.STATUS_IN_PROGRESS,
                anonymousReport = false,
                priorityRentan = false,
                createdAt = Timestamp(Date(nowMillis - oneDayMs)),
            ),
            CloudComplaint(
                id = "c3",
                category = "Fasilitas Kelas / Toilet / Kantin",
                urgency = "Biasa",
                status = MonsaFirestoreRepository.STATUS_COMPLETED,
                anonymousReport = true,
                priorityRentan = true,
                createdAt = Timestamp(Date(nowMillis)),
            ),
            CloudComplaint(
                id = "c4",
                category = "Saran & Aspirasi Sekolah",
                urgency = "Biasa",
                status = MonsaFirestoreRepository.STATUS_COMPLETED,
                anonymousReport = false,
                priorityRentan = false,
                createdAt = Timestamp(Date(nowMillis - 10 * oneDayMs)),
            ),
        )

        val analytics = computeDashboardAnalytics(complaints, nowMillis = nowMillis)

        assertEquals(4, analytics.totalCount)
        assertEquals(1, analytics.waitingCount)
        assertEquals(1, analytics.inProgressCount)
        assertEquals(2, analytics.completedCount)
        assertEquals(50, analytics.completionRatePercent)
        assertEquals(2, analytics.priorityRentanCount)
        assertEquals(1, analytics.urgentChildCount)
        assertEquals(2, analytics.anonymousCount)
        assertEquals("Fasilitas Kelas / Toilet / Kantin", analytics.categoryBuckets.first().label)
        assertEquals(2, analytics.categoryBuckets.first().count)
        assertEquals(7, analytics.dailyTrend.size)
        assertEquals("Hari ini", analytics.dailyTrend.last().shortLabel)
        assertEquals(2, analytics.dailyTrend.last().count)
        assertEquals(1, analytics.dailyTrend[5].count)
    }

    @Test
    fun schoolMapsUrlValidator_allowsOnlyHttpAndHttps() {
        assertTrue(SchoolMapsViewModel.isSafeExternalWebUrl("https://maps.google.com/?q=Makassar"))
        assertTrue(SchoolMapsViewModel.isSafeExternalWebUrl("http://lapor.sdnungmongisidi1.sch.id"))
        assertFalse(SchoolMapsViewModel.isSafeExternalWebUrl("javascript:alert(1)"))
        assertFalse(SchoolMapsViewModel.isSafeExternalWebUrl("file:///etc/passwd"))
        assertFalse(SchoolMapsViewModel.isSafeExternalWebUrl("intent://scan/#Intent;end"))
        assertFalse(SchoolMapsViewModel.isSafeExternalWebUrl("   "))
    }

    @Test
    fun schoolRoleResolution_mapsStaffRolesAndPermissionsAccurately() {
        assertEquals(SchoolRole.ADMIN_SEKOLAH, SchoolRole.fromCode("admin"))
        assertEquals(SchoolRole.KEPALA_SEKOLAH, SchoolRole.fromCode("KEPALA_SEKOLAH"))
        assertEquals(SchoolRole.GURU_TPPK, SchoolRole.fromCode(" guru "))
        assertEquals(SchoolRole.PELAPOR, SchoolRole.fromCode("user"))
        assertEquals(SchoolRole.PELAPOR, SchoolRole.fromCode(null))

        assertTrue(SchoolRole.ADMIN_SEKOLAH.isStaff)
        assertTrue(SchoolRole.ADMIN_SEKOLAH.canManageStaff)
        assertTrue(SchoolRole.KEPALA_SEKOLAH.isStaff)
        assertFalse(SchoolRole.KEPALA_SEKOLAH.canManageStaff)
        assertTrue(SchoolRole.GURU_TPPK.isStaff)
        assertFalse(SchoolRole.GURU_TPPK.canManageStaff)
        assertFalse(SchoolRole.PELAPOR.isStaff)
        assertFalse(SchoolRole.PELAPOR.canManageStaff)
    }

    @Test
    fun staffEmailValidator_acceptsValidSchoolEmailsAndRejectsMalformedInput() {
        assertTrue(MonsaFirestoreRepository.isValidStaffEmail("kepsek@guru.sd.belajar.id"))
        assertTrue(MonsaFirestoreRepository.isValidStaffEmail("  Guru.TPPK@gmail.com "))
        assertFalse(MonsaFirestoreRepository.isValidStaffEmail("bukan-email"))
        assertFalse(MonsaFirestoreRepository.isValidStaffEmail("guru@tanpadomain"))
        assertFalse(MonsaFirestoreRepository.isValidStaffEmail("ada spasi@gmail.com"))
        assertFalse(MonsaFirestoreRepository.isValidStaffEmail(""))
    }
}
