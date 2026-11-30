package id.makassar.monsalapor.ui.complaints

import com.google.firebase.Timestamp
import id.makassar.monsalapor.data.CloudComplaint
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar

class ComplaintSearchMatcherTest {

    private fun sampleDate(year: Int, monthZeroBased: Int, day: Int): Timestamp {
        val cal = Calendar.getInstance().apply {
            set(year, monthZeroBased, day, 9, 30, 0)
            set(Calendar.MILLISECOND, 0)
        }
        return Timestamp(cal.time)
    }

    private val archivedComplaint = CloudComplaint(
        id = "c1",
        userId = "u1",
        ticketCode = "ADU-MONSA-88A1",
        category = "Fasilitas Kelas / Toilet / Kantin",
        urgency = "Penting",
        locationDetail = "Toilet Siswa Lantai 1",
        studentInfo = "Kelas IV-B",
        description = "Keran air bocor di dekat ruang UKS sudah diperbaiki.",
        status = "Selesai",
        anonymousReport = false,
        reporterName = "Ibu Rahmawati",
        staffResponse = "Tim sarpras mengganti keran baru.",
        createdAt = sampleDate(2026, Calendar.NOVEMBER, 24),
    )

    private val activeComplaint = CloudComplaint(
        id = "c2",
        userId = "u2",
        ticketCode = "ADU-MONSA-99B2",
        category = "Perundungan / Bullying (TPPK)",
        urgency = "Darurat Anak",
        locationDetail = "Lapangan Upacara",
        description = "Laporan dugaan ejekan saat jam istirahat.",
        status = "Diterima",
        anonymousReport = true,
        reporterName = null,
        createdAt = sampleDate(2026, Calendar.NOVEMBER, 27),
    )

    @Test
    fun matchesByReporterNameScope() {
        val query = ComplaintSearchQuery(text = "rahmawati", scope = ComplaintSearchScope.REPORTER)
        assertTrue(matchesComplaintSearch(archivedComplaint, query))
        assertFalse(matchesComplaintSearch(activeComplaint, query))
    }

    @Test
    fun matchesByTypedDateAndExactDateKey() {
        val typedDateQuery = ComplaintSearchQuery(text = "24/11/2026", scope = ComplaintSearchScope.DATE)
        assertTrue(matchesComplaintSearch(archivedComplaint, typedDateQuery))
        assertFalse(matchesComplaintSearch(activeComplaint, typedDateQuery))

        val pickerQuery = ComplaintSearchQuery(exactDateKey = "2026-11-27")
        assertFalse(matchesComplaintSearch(archivedComplaint, pickerQuery))
        assertTrue(matchesComplaintSearch(activeComplaint, pickerQuery))
    }

    @Test
    fun matchesByMultiTokenKeywordsAndArchivedFilter() {
        val query = ComplaintSearchQuery(
            text = "rahmawati keran uks",
            scope = ComplaintSearchScope.ALL,
            archivedOnly = true,
        )
        assertTrue(matchesComplaintSearch(archivedComplaint, query))
        assertFalse(matchesComplaintSearch(activeComplaint, query))
    }
}
