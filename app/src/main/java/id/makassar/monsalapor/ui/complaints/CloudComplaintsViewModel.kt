package id.makassar.monsalapor.ui.complaints

import android.content.Context
import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.google.firebase.firestore.FirebaseFirestoreException
import id.makassar.monsalapor.data.CloudComplaint
import id.makassar.monsalapor.data.ComplaintReceipt
import id.makassar.monsalapor.data.ComplaintStatusCounts
import id.makassar.monsalapor.data.ComplaintStatusFilter
import id.makassar.monsalapor.data.ComplaintSubmission
import id.makassar.monsalapor.data.MonsaFirestoreRepository
import id.makassar.monsalapor.data.SchoolRole
import id.makassar.monsalapor.data.UiState
import id.makassar.monsalapor.firebase.FirestoreSyncSnapshot
import id.makassar.monsalapor.firebase.MonsaFirestoreProvider
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

@OptIn(ExperimentalCoroutinesApi::class)
class CloudComplaintsViewModel(
    private val repository: MonsaFirestoreRepository,
    val currentUserId: String,
) : ViewModel() {

    private val _selectedStatusFilter = MutableStateFlow(ComplaintStatusFilter.ALL)
    val selectedStatusFilter: StateFlow<ComplaintStatusFilter> = _selectedStatusFilter.asStateFlow()

    private val _searchQuery = MutableStateFlow(ComplaintSearchQuery())
    val searchQuery: StateFlow<ComplaintSearchQuery> = _searchQuery.asStateFlow()

    val userRole: StateFlow<SchoolRole> = repository.observeCurrentUserRole(currentUserId)
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS),
            initialValue = SchoolRole.PELAPOR,
        )

    private val _schoolWideScope = MutableStateFlow(true)
    val schoolWideScope: StateFlow<Boolean> = _schoolWideScope.asStateFlow()

    private val allPersonalComplaintsState: StateFlow<UiState<List<CloudComplaint>>> =
        repository.observeComplaints(currentUserId, ComplaintStatusFilter.ALL)
            .map<List<CloudComplaint>, UiState<List<CloudComplaint>>> { UiState.Success(it) }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                val rootError = firestoreError ?: error
                Log.w(TAG, "Gagal memantau pengaduan pribadi", rootError)
                emit(UiState.Error(rootError.message ?: "Gagal memuat pengaduan cloud."))
            }
            .stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS),
                initialValue = UiState.Loading,
            )

    private val activeComplaintsSource: StateFlow<UiState<List<CloudComplaint>>> =
        combine(userRole, _schoolWideScope) { role, schoolWide -> role.isStaff && schoolWide }
            .flatMapLatest { useSchoolWide ->
                if (useSchoolWide) {
                    repository.observeAllSchoolComplaints()
                        .map<List<CloudComplaint>, UiState<List<CloudComplaint>>> { UiState.Success(it) }
                        .catch { error ->
                            val firestoreError = generateSequence(error) { it.cause }
                                .filterIsInstance<FirebaseFirestoreException>()
                                .firstOrNull()
                            if (firestoreError == null && error is CancellationException) throw error
                            Log.w(
                                TAG,
                                "Fallback ke aduan pribadi karena akses sekolah dibatasi",
                                firestoreError ?: error,
                            )
                            emitAll(allPersonalComplaintsState)
                        }
                } else {
                    allPersonalComplaintsState
                }
            }
            .stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS),
                initialValue = UiState.Loading,
            )

    val complaintsState: StateFlow<UiState<List<CloudComplaint>>> =
        combine(activeComplaintsSource, _selectedStatusFilter, _searchQuery) { sourceState, filter, query ->
            when (sourceState) {
                is UiState.Loading -> UiState.Loading
                is UiState.Error -> UiState.Error(sourceState.message)
                is UiState.Success -> {
                    val statusFiltered = when (filter) {
                        ComplaintStatusFilter.ALL -> sourceState.data
                        ComplaintStatusFilter.WAITING ->
                            sourceState.data.filter { it.status == MonsaFirestoreRepository.STATUS_WAITING }
                        ComplaintStatusFilter.IN_PROGRESS ->
                            sourceState.data.filter { it.status in MonsaFirestoreRepository.IN_PROGRESS_STATUSES }
                        ComplaintStatusFilter.COMPLETED ->
                            sourceState.data.filter { it.status == MonsaFirestoreRepository.STATUS_COMPLETED }
                    }
                    val searched = if (query.isActive) {
                        statusFiltered.filter { matchesComplaintSearch(it, query) }
                    } else {
                        statusFiltered
                    }
                    UiState.Success(searched)
                }
            }
        }.stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS),
            initialValue = UiState.Loading,
        )

    val searchMatchedComplaints: StateFlow<List<CloudComplaint>> =
        combine(activeComplaintsSource, _searchQuery) { sourceState, query ->
            val all = (sourceState as? UiState.Success)?.data.orEmpty()
            if (!query.isActive) {
                all
            } else {
                all.filter { matchesComplaintSearch(it, query) }
            }
        }.stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS),
            initialValue = emptyList(),
        )

    val dashboardAnalytics: StateFlow<UiState<ComplaintDashboardAnalytics>> =
        activeComplaintsSource
            .map { state ->
                when (state) {
                    is UiState.Loading -> UiState.Loading
                    is UiState.Error -> UiState.Error(state.message)
                    is UiState.Success -> UiState.Success(computeDashboardAnalytics(state.data))
                }
            }
            .stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS),
                initialValue = UiState.Loading,
            )

    val allActiveComplaints: StateFlow<List<CloudComplaint>> =
        activeComplaintsSource
            .map { state -> (state as? UiState.Success)?.data.orEmpty() }
            .stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS),
                initialValue = emptyList(),
            )

    val pendingOfflineCount: StateFlow<Int> =
        allActiveComplaints
            .map { list -> list.count { it.hasPendingWrites } }
            .stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS),
                initialValue = 0,
            )

    val firestoreSyncSnapshot: StateFlow<FirestoreSyncSnapshot> =
        combine(
            repository.observeComplaintsSyncMetadata(currentUserId),
            pendingOfflineCount,
        ) { meta, activePendingCount ->
            val combinedPending = maxOf(meta.pendingWritesCount, activePendingCount)
            meta.copy(
                hasPendingWrites = meta.hasPendingWrites || combinedPending > 0,
                pendingWritesCount = combinedPending,
            )
        }.stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS),
            initialValue = FirestoreSyncSnapshot(),
        )

    private var lastObservedPendingCount: Int = 0

    init {
        viewModelScope.launch {
            pendingOfflineCount.collect { count ->
                if (lastObservedPendingCount > 0 && count == 0) {
                    _feedbackMessage.value =
                        "$lastObservedPendingCount pengaduan dari antrean offline Firestore berhasil disinkronkan ke Cloud."
                }
                lastObservedPendingCount = count
            }
        }
    }

    fun verifyPendingWritesSync() {
        viewModelScope.launch {
            val result = repository.waitForPendingWrites()
            result.fold(
                onSuccess = {
                    _feedbackMessage.value = "Seluruh data pengaduan tersinkronisasi dengan Cloud Firestore."
                },
                onFailure = {
                    _feedbackMessage.value = "Sinkronisasi akan dilanjutkan otomatis saat koneksi stabil."
                },
            )
        }
    }

    fun setSchoolWideScope(schoolWide: Boolean) {
        _schoolWideScope.value = schoolWide
    }

    val statusCounts: StateFlow<ComplaintStatusCounts> =
        activeComplaintsSource
            .map { state ->
                val all = (state as? UiState.Success)?.data.orEmpty()
                var waiting = 0
                var inProgress = 0
                var completed = 0
                for (item in all) {
                    when (item.status) {
                        MonsaFirestoreRepository.STATUS_WAITING -> waiting++
                        MonsaFirestoreRepository.STATUS_COMPLETED -> completed++
                        else -> inProgress++
                    }
                }
                ComplaintStatusCounts(
                    total = all.size,
                    waiting = waiting,
                    inProgress = inProgress,
                    completed = completed,
                )
            }
            .stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS),
                initialValue = ComplaintStatusCounts(),
            )

    private val _isSubmitting = MutableStateFlow(false)
    val isSubmitting: StateFlow<Boolean> = _isSubmitting.asStateFlow()

    private val _submitError = MutableStateFlow<String?>(null)
    val submitError: StateFlow<String?> = _submitError.asStateFlow()

    private val _lastReceipt = MutableStateFlow<ComplaintReceipt?>(null)
    val lastReceipt: StateFlow<ComplaintReceipt?> = _lastReceipt.asStateFlow()

    private val _feedbackMessage = MutableStateFlow<String?>(null)
    val feedbackMessage: StateFlow<String?> = _feedbackMessage.asStateFlow()

    fun selectStatusFilter(filter: ComplaintStatusFilter) {
        _selectedStatusFilter.value = filter
    }

    fun updateSearchQuery(query: ComplaintSearchQuery) {
        _searchQuery.value = query
    }

    fun clearSearchQuery() {
        _searchQuery.value = ComplaintSearchQuery()
    }

    fun submitComplaint(
        submission: ComplaintSubmission,
        onSuccess: (ComplaintReceipt) -> Unit = {},
    ) {
        if (_isSubmitting.value) return
        viewModelScope.launch {
            _isSubmitting.value = true
            _submitError.value = null
            val result = repository.createComplaint(
                userId = currentUserId,
                submission = submission,
            )
            _isSubmitting.value = false
            result.fold(
                onSuccess = { receipt ->
                    _lastReceipt.value = receipt
                    _feedbackMessage.value = if (receipt.queuedOffline) {
                        "Tiket ${receipt.ticketCode} disimpan offline di perangkat dan otomatis terkirim saat koneksi kembali."
                    } else {
                        "Tiket ${receipt.ticketCode} tersimpan di Cloud Firestore (${receipt.routedTo})."
                    }
                    onSuccess(receipt)
                },
                onFailure = { error ->
                    val message = error.localizedMessage ?: "Gagal menyimpan pengaduan ke Cloud Firestore."
                    _submitError.value = message
                    _feedbackMessage.value = message
                },
            )
        }
    }

    fun dismissReceipt() {
        _lastReceipt.value = null
    }

    fun clearSubmitError() {
        _submitError.value = null
    }

    fun markInProgress(ownerUserId: String, complaintId: String) {
        viewModelScope.launch {
            val targetOwnerId = ownerUserId.ifBlank { currentUserId }
            val result = repository.updateComplaintStatus(
                ownerUserId = targetOwnerId,
                complaintId = complaintId,
                newStatus = MonsaFirestoreRepository.STATUS_IN_PROGRESS,
            )
            result.fold(
                onSuccess = {
                    _feedbackMessage.value = "Status pengaduan diperbarui menjadi Diproses (TPPK/Kepsek)."
                },
                onFailure = { e ->
                    _feedbackMessage.value = e.localizedMessage ?: "Gagal memperbarui status."
                },
            )
        }
    }

    fun markDone(ownerUserId: String, complaintId: String) {
        viewModelScope.launch {
            val targetOwnerId = ownerUserId.ifBlank { currentUserId }
            val result = repository.markComplaintDone(targetOwnerId, complaintId)
            result.fold(
                onSuccess = { _feedbackMessage.value = "Status pengaduan diperbarui menjadi Selesai." },
                onFailure = { e -> _feedbackMessage.value = e.localizedMessage ?: "Gagal memperbarui status." },
            )
        }
    }

    fun submitStaffFollowUp(
        complaint: CloudComplaint,
        newStatus: String,
        staffResponse: String,
        responderName: String,
    ) {
        viewModelScope.launch {
            val targetOwnerId = complaint.userId.ifBlank { currentUserId }
            val result = repository.submitStaffFollowUp(
                ownerUserId = targetOwnerId,
                complaintId = complaint.id,
                newStatus = newStatus,
                staffResponse = staffResponse,
                responderName = responderName,
                responderRole = userRole.value.displayLabel,
                ticketCode = complaint.ticketCode,
                category = complaint.category,
                previousStatus = complaint.status,
            )
            result.fold(
                onSuccess = {
                    _feedbackMessage.value =
                        "Balasan & status ($newStatus) untuk ${complaint.ticketCode} berhasil dikirim ke pelapor."
                },
                onFailure = { e ->
                    _feedbackMessage.value = e.localizedMessage ?: "Gagal mengirim balasan tindak lanjut."
                },
            )
        }
    }

    fun deleteComplaint(complaintId: String) {
        viewModelScope.launch {
            val result = repository.deleteComplaint(currentUserId, complaintId)
            result.fold(
                onSuccess = { _feedbackMessage.value = "Pengaduan dihapus dari Cloud Firestore." },
                onFailure = { e -> _feedbackMessage.value = e.localizedMessage ?: "Gagal menghapus pengaduan." },
            )
        }
    }

    fun postFeedback(message: String) {
        _feedbackMessage.value = message
    }

    fun clearFeedback() {
        _feedbackMessage.value = null
    }

    companion object {
        private const val TAG = "CloudComplaintsVM"
        private const val STOP_TIMEOUT_MS = 5000L

        fun factory(context: Context, currentUserId: String): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T {
                    val appContext = context.applicationContext
                    val db = MonsaFirestoreProvider.getDatabase(appContext)
                    return CloudComplaintsViewModel(
                        repository = MonsaFirestoreRepository(db),
                        currentUserId = currentUserId,
                    ) as T
                }
            }
    }
}
