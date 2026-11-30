package id.makassar.monsalapor.data

import androidx.annotation.Keep
import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentId
import com.google.firebase.firestore.Exclude
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.ServerTimestamp

sealed interface UiState<out T> {
    data object Loading : UiState<Nothing>
    data class Success<T>(val data: T) : UiState<T>
    data class Error(val message: String) : UiState<Nothing>
}

enum class ComplaintStatusFilter {
    ALL,
    WAITING,
    IN_PROGRESS,
    COMPLETED,
}

data class ComplaintStatusCounts(
    val total: Int = 0,
    val waiting: Int = 0,
    val inProgress: Int = 0,
    val completed: Int = 0,
)

enum class SchoolRole(
    val code: String,
    val displayLabel: String,
    val shortBadge: String,
    val isStaff: Boolean,
    val canManageStaff: Boolean,
) {
    ADMIN_SEKOLAH(
        code = "admin",
        displayLabel = "Admin Sekolah",
        shortBadge = "Admin Sekolah",
        isStaff = true,
        canManageStaff = true,
    ),
    KEPALA_SEKOLAH(
        code = "kepala_sekolah",
        displayLabel = "Kepala Sekolah",
        shortBadge = "Kepala Sekolah",
        isStaff = true,
        canManageStaff = false,
    ),
    GURU_TPPK(
        code = "guru",
        displayLabel = "Guru / Tim TPPK",
        shortBadge = "Guru / TPPK",
        isStaff = true,
        canManageStaff = false,
    ),
    PELAPOR(
        code = "user",
        displayLabel = "Orang Tua / Warga Sekolah",
        shortBadge = "Pelapor",
        isStaff = false,
        canManageStaff = false,
    );

    companion object {
        fun fromCode(raw: String?): SchoolRole {
            return when (raw?.trim()?.lowercase()) {
                "admin" -> ADMIN_SEKOLAH
                "kepala_sekolah" -> KEPALA_SEKOLAH
                "guru" -> GURU_TPPK
                else -> PELAPOR
            }
        }

        val assignableStaffRoles: List<SchoolRole> = listOf(
            KEPALA_SEKOLAH,
            GURU_TPPK,
            ADMIN_SEKOLAH,
        )
    }
}

@Keep
@IgnoreExtraProperties
data class StaffRoleAssignment(
    @DocumentId val id: String = "",
    val email: String = "",
    val displayName: String = "",
    val role: String = "guru",
    val unitLabel: String? = null,
    val assignedByEmail: String? = null,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
) {
    fun resolvedRole(): SchoolRole = SchoolRole.fromCode(role)
}

@Keep
@IgnoreExtraProperties
data class UserProfile(
    @DocumentId val id: String = "",
    val userId: String = "",
    val displayName: String = "",
    val email: String? = null,
    val roleLabel: String = "Orang Tua / Wali",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
)

@Keep
@IgnoreExtraProperties
data class CloudComplaint(
    @DocumentId val id: String = "",
    val userId: String = "",
    val ticketCode: String = "",
    val category: String = "",
    val urgency: String = "Biasa",
    val locationDetail: String = "",
    val studentInfo: String? = null,
    val description: String = "",
    val status: String = "Diterima",
    val anonymousReport: Boolean = false,
    val reporterName: String? = null,
    val priorityRentan: Boolean = false,
    val vulnerableGroup: String? = null,
    val disabilityType: String? = null,
    val specialNeedNote: String? = null,
    val routedTo: String? = null,
    val staffResponse: String? = null,
    val respondedByName: String? = null,
    val respondedByRole: String? = null,
    val respondedAt: Timestamp? = null,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
    @get:Exclude val hasPendingWrites: Boolean = false,
)

data class ComplaintSubmission(
    val category: String,
    val urgency: String,
    val locationDetail: String,
    val studentInfo: String? = null,
    val description: String,
    val anonymousReport: Boolean = true,
    val reporterName: String? = null,
    val priorityRentan: Boolean = false,
    val vulnerableGroup: String? = null,
    val disabilityType: String? = null,
    val specialNeedNote: String? = null,
)

data class ComplaintReceipt(
    val documentId: String,
    val ticketCode: String,
    val category: String,
    val urgency: String,
    val routedTo: String,
    val anonymousReport: Boolean,
    val priorityRentan: Boolean,
    val queuedOffline: Boolean = false,
)

@Keep
@IgnoreExtraProperties
data class GeminiChatMessage(
    @DocumentId val id: String = "",
    val userId: String = "",
    val sender: String = "user",
    val text: String = "",
    val modelUsed: String = "gemini-3.8-flash",
    val groundingSource: String? = null,
    @ServerTimestamp val createdAt: Timestamp? = null,
)

@Keep
@IgnoreExtraProperties
data class StatusNotification(
    @DocumentId val id: String = "",
    val userId: String = "",
    val complaintId: String = "",
    val ticketCode: String = "",
    val category: String = "",
    val previousStatus: String = "",
    val newStatus: String = "",
    val title: String = "",
    val message: String = "",
    val read: Boolean = false,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val readAt: Timestamp? = null,
)

data class LiveStatusBanner(
    val complaintId: String,
    val ticketCode: String,
    val category: String,
    val previousStatus: String,
    val newStatus: String,
    val title: String,
    val message: String,
)
