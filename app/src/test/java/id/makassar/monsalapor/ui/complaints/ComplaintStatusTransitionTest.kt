package id.makassar.monsalapor.ui.complaints

import id.makassar.monsalapor.data.MonsaFirestoreRepository
import org.junit.Assert.assertEquals
import org.junit.Test

class ComplaintStatusTransitionTest {

    @Test
    fun resolveComplaintStatusStage_mapsAllSchoolWorkflowStatuses() {
        assertEquals(
            ComplaintStatusStage.WAITING,
            resolveComplaintStatusStage(MonsaFirestoreRepository.STATUS_WAITING),
        )
        assertEquals(
            ComplaintStatusStage.VERIFIED,
            resolveComplaintStatusStage(MonsaFirestoreRepository.STATUS_VERIFIED),
        )
        assertEquals(
            ComplaintStatusStage.IN_PROGRESS,
            resolveComplaintStatusStage(MonsaFirestoreRepository.STATUS_IN_PROGRESS),
        )
        assertEquals(
            ComplaintStatusStage.COMPLETED,
            resolveComplaintStatusStage(MonsaFirestoreRepository.STATUS_COMPLETED),
        )
        assertEquals(
            ComplaintStatusStage.IN_PROGRESS,
            resolveComplaintStatusStage("Diproses"),
        )
    }

    @Test
    fun statusStageProgressFraction_increasesMonotonicallyToFullCompletion() {
        assertEquals(0.25f, statusStageProgressFraction(ComplaintStatusStage.WAITING), 0.001f)
        assertEquals(0.50f, statusStageProgressFraction(ComplaintStatusStage.VERIFIED), 0.001f)
        assertEquals(0.75f, statusStageProgressFraction(ComplaintStatusStage.IN_PROGRESS), 0.001f)
        assertEquals(1.00f, statusStageProgressFraction(ComplaintStatusStage.COMPLETED), 0.001f)
    }

    @Test
    fun formatStatusTransitionLabel_producesReadableProgressSummary() {
        assertEquals(
            "Diproses → Selesai",
            formatStatusTransitionLabel(
                MonsaFirestoreRepository.STATUS_IN_PROGRESS,
                MonsaFirestoreRepository.STATUS_COMPLETED,
            ),
        )
        assertEquals(
            "Menunggu → Diverifikasi",
            formatStatusTransitionLabel(
                MonsaFirestoreRepository.STATUS_WAITING,
                MonsaFirestoreRepository.STATUS_VERIFIED,
            ),
        )
        assertEquals(
            "Diverifikasi → Diproses",
            formatStatusTransitionLabel(
                MonsaFirestoreRepository.STATUS_VERIFIED,
                MonsaFirestoreRepository.STATUS_IN_PROGRESS,
            ),
        )
    }
}
