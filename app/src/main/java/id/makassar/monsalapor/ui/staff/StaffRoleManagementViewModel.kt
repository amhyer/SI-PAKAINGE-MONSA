package id.makassar.monsalapor.ui.staff

import android.content.Context
import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.google.firebase.firestore.FirebaseFirestoreException
import id.makassar.monsalapor.data.MonsaFirestoreRepository
import id.makassar.monsalapor.data.SchoolRole
import id.makassar.monsalapor.data.StaffRoleAssignment
import id.makassar.monsalapor.data.UiState
import id.makassar.monsalapor.firebase.MonsaFirestoreProvider
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

class StaffRoleManagementViewModel(
    private val repository: MonsaFirestoreRepository,
) : ViewModel() {

    val staffRolesState: StateFlow<UiState<List<StaffRoleAssignment>>> =
        repository.observeStaffRoles()
            .map<List<StaffRoleAssignment>, UiState<List<StaffRoleAssignment>>> { UiState.Success(it) }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                val rootError = firestoreError ?: error
                Log.w(TAG, "Gagal memuat daftar staf sekolah", rootError)
                emit(UiState.Error(rootError.message ?: "Gagal memuat daftar staf sekolah."))
            }
            .stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS),
                initialValue = UiState.Loading,
            )

    private val _isSaving = MutableStateFlow(false)
    val isSaving: StateFlow<Boolean> = _isSaving.asStateFlow()

    private val _feedbackMessage = MutableStateFlow<String?>(null)
    val feedbackMessage: StateFlow<String?> = _feedbackMessage.asStateFlow()

    private val _isFeedbackError = MutableStateFlow(false)
    val isFeedbackError: StateFlow<Boolean> = _isFeedbackError.asStateFlow()

    fun saveStaffRole(
        email: String,
        displayName: String,
        role: SchoolRole,
        unitLabel: String,
        onSuccess: () -> Unit = {},
    ) {
        if (_isSaving.value) return
        viewModelScope.launch {
            _isSaving.value = true
            val result = repository.saveStaffRole(
                rawEmail = email,
                rawDisplayName = displayName,
                role = role,
                rawUnitLabel = unitLabel,
            )
            _isSaving.value = false
            result.fold(
                onSuccess = {
                    _isFeedbackError.value = false
                    _feedbackMessage.value =
                        "Akses ${role.displayLabel} untuk ${email.trim().lowercase()} berhasil disimpan."
                    onSuccess()
                },
                onFailure = { error ->
                    _isFeedbackError.value = true
                    _feedbackMessage.value =
                        error.localizedMessage ?: "Gagal menyimpan akses staf sekolah."
                },
            )
        }
    }

    fun removeStaffRole(email: String, displayName: String) {
        if (_isSaving.value) return
        viewModelScope.launch {
            _isSaving.value = true
            val result = repository.removeStaffRole(email)
            _isSaving.value = false
            result.fold(
                onSuccess = {
                    _isFeedbackError.value = false
                    _feedbackMessage.value = "Akses staf untuk $displayName ($email) telah dicabut."
                },
                onFailure = { error ->
                    _isFeedbackError.value = true
                    _feedbackMessage.value =
                        error.localizedMessage ?: "Gagal mencabut akses staf sekolah."
                },
            )
        }
    }

    fun clearFeedback() {
        _feedbackMessage.value = null
        _isFeedbackError.value = false
    }

    companion object {
        private const val TAG = "StaffRoleMgmtVM"
        private const val STOP_TIMEOUT_MS = 5000L

        fun factory(context: Context): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T {
                    val appContext = context.applicationContext
                    val db = MonsaFirestoreProvider.getDatabase(appContext)
                    return StaffRoleManagementViewModel(
                        repository = MonsaFirestoreRepository(db),
                    ) as T
                }
            }
    }
}
