package id.makassar.monsalapor.data

import android.content.Context
import com.google.firebase.Firebase
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.snapshots
import id.makassar.monsalapor.R
import id.makassar.monsalapor.firebase.FirestoreSyncSnapshot
import id.makassar.monsalapor.firebase.MonsaFirestoreProvider
import id.makassar.monsalapor.firebase.OperationType
import id.makassar.monsalapor.firebase.handleFirestoreError
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeoutOrNull
import java.util.Locale

class MonsaFirestoreRepository(
    private val db: FirebaseFirestore,
    private val auth: FirebaseAuth = Firebase.auth,
) {
    constructor(context: Context) : this(
        MonsaFirestoreProvider.getDatabase(context),
    )

    private fun requireSignedInUid(expectedUserId: String): String {
        val uid = auth.currentUser?.uid
            ?: throw IllegalStateException("Pengguna harus masuk dengan Google terlebih dahulu.")
        check(uid == expectedUserId) { "Sesi pengguna berubah; menolak penulisan lintas akun." }
        return uid
    }

    suspend fun ensureUserProfile(
        user: FirebaseUser,
        preferredDisplayName: String? = null,
        preferredRoleLabel: String? = null,
    ): Result<Unit> {
        val uid = user.uid
        val path = "users/$uid"
        return try {
            requireSignedInUid(uid)
            val docRef = db.collection("users").document(uid)
            val snapshot = docRef.get().await()
            val safeName = (
                preferredDisplayName?.trim()?.takeIf { it.isNotBlank() }
                    ?: user.displayName?.trim()?.takeIf { it.isNotBlank() }
                    ?: "Pengguna MONSA"
                ).take(100)
            val safeEmail = user.email?.trim()?.take(150)?.takeIf { it.isNotBlank() }
            val safeRoleLabel = preferredRoleLabel?.trim()?.takeIf { it.isNotBlank() }?.take(60)

            if (!snapshot.exists()) {
                val payload = mapOf<String, Any?>(
                    "userId" to uid,
                    "displayName" to safeName,
                    "email" to safeEmail,
                    "roleLabel" to (safeRoleLabel ?: "Orang Tua / Wali"),
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp(),
                ).filterValues { it != null }
                docRef.set(payload).await()
            } else {
                val updatePayload = mutableMapOf<String, Any?>(
                    "displayName" to safeName,
                    "email" to safeEmail,
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
                if (safeRoleLabel != null) {
                    updatePayload["roleLabel"] = safeRoleLabel
                }
                docRef.update(updatePayload.filterValues { it != null }).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    fun observeCurrentUserRole(userId: String): Flow<SchoolRole> {
        val currentEmail = auth.currentUser?.email?.trim()?.lowercase(Locale.US).orEmpty()
        if (currentEmail == DEFAULT_ADMIN_EMAIL) {
            return flowOf(SchoolRole.ADMIN_SEKOLAH)
        }

        val userDocRoleFlow: Flow<SchoolRole> = db.collection("users").document(userId)
            .snapshots()
            .map { snapshot ->
                if (snapshot.getString("role") == "admin") SchoolRole.ADMIN_SEKOLAH else SchoolRole.PELAPOR
            }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                emit(SchoolRole.PELAPOR)
            }

        val staffDocRoleFlow: Flow<SchoolRole> = if (isValidStaffEmail(currentEmail)) {
            db.collection(COLLECTION_STAFF_ROLES).document(currentEmail)
                .snapshots()
                .map { snapshot ->
                    if (snapshot.exists()) {
                        SchoolRole.fromCode(snapshot.getString("role"))
                    } else {
                        SchoolRole.PELAPOR
                    }
                }
                .catch { error ->
                    val firestoreError = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (firestoreError == null && error is CancellationException) throw error
                    emit(SchoolRole.PELAPOR)
                }
        } else {
            flowOf(SchoolRole.PELAPOR)
        }

        return combine(userDocRoleFlow, staffDocRoleFlow) { userDocRole, staffDocRole ->
            when {
                userDocRole == SchoolRole.ADMIN_SEKOLAH || staffDocRole == SchoolRole.ADMIN_SEKOLAH ->
                    SchoolRole.ADMIN_SEKOLAH
                staffDocRole != SchoolRole.PELAPOR -> staffDocRole
                else -> SchoolRole.PELAPOR
            }
        }
    }

    fun observeStaffRoles(): Flow<List<StaffRoleAssignment>> {
        val path = COLLECTION_STAFF_ROLES
        return db.collection(COLLECTION_STAFF_ROLES)
            .snapshots()
            .map { snapshot ->
                snapshot.toObjects(
                    StaffRoleAssignment::class.java,
                    DocumentSnapshot.ServerTimestampBehavior.ESTIMATE,
                ).sortedWith(
                    compareBy<StaffRoleAssignment>(
                        {
                            when (it.resolvedRole()) {
                                SchoolRole.ADMIN_SEKOLAH -> 0
                                SchoolRole.KEPALA_SEKOLAH -> 1
                                SchoolRole.GURU_TPPK -> 2
                                SchoolRole.PELAPOR -> 3
                            }
                        },
                        { it.displayName.lowercase(Locale.US) },
                    ),
                )
            }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                val exceptionToLog = firestoreError ?: (error as? Exception)
                if (exceptionToLog != null && auth.currentUser != null) {
                    handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                }
                throw error
            }
    }

    suspend fun saveStaffRole(
        rawEmail: String,
        rawDisplayName: String,
        role: SchoolRole,
        rawUnitLabel: String? = null,
    ): Result<Unit> {
        val normalizedEmail = rawEmail.trim().lowercase(Locale.US)
        val docPath = "$COLLECTION_STAFF_ROLES/$normalizedEmail"
        return try {
            val actor = auth.currentUser
                ?: throw IllegalStateException("Pengguna harus masuk dengan Google terlebih dahulu.")
            require(isValidStaffEmail(normalizedEmail)) {
                "Masukkan alamat email Google yang valid (contoh: nama@gmail.com atau @belajar.id)."
            }
            require(role in SchoolRole.assignableStaffRoles) {
                "Pilih peran staf yang valid (Admin Sekolah, Kepala Sekolah, atau Guru / Tim TPPK)."
            }
            val cleanName = rawDisplayName.trim().take(100)
            require(cleanName.isNotEmpty()) { "Nama lengkap staf wajib diisi." }
            val cleanUnit = rawUnitLabel?.trim()?.take(80)?.takeIf { it.isNotBlank() }
            val assignedBy = actor.email?.trim()?.lowercase(Locale.US)?.take(150)

            val docRef = db.collection(COLLECTION_STAFF_ROLES).document(normalizedEmail)
            val existingSnap = docRef.get().await()
            if (existingSnap.exists()) {
                val createdAt = existingSnap.getTimestamp("createdAt")
                val updatePayload = mutableMapOf<String, Any>(
                    "email" to normalizedEmail,
                    "displayName" to cleanName,
                    "role" to role.code,
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
                if (createdAt != null) {
                    updatePayload["createdAt"] = createdAt
                }
                if (cleanUnit != null) {
                    updatePayload["unitLabel"] = cleanUnit
                }
                if (!assignedBy.isNullOrBlank()) {
                    updatePayload["assignedByEmail"] = assignedBy
                }
                docRef.set(updatePayload).await()
            } else {
                val createPayload = mapOf<String, Any?>(
                    "email" to normalizedEmail,
                    "displayName" to cleanName,
                    "role" to role.code,
                    "unitLabel" to cleanUnit,
                    "assignedByEmail" to assignedBy,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp(),
                ).filterValues { it != null }
                docRef.set(createPayload).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, docPath)
            Result.failure(e)
        }
    }

    suspend fun removeStaffRole(rawEmail: String): Result<Unit> {
        val normalizedEmail = rawEmail.trim().lowercase(Locale.US)
        val docPath = "$COLLECTION_STAFF_ROLES/$normalizedEmail"
        return try {
            auth.currentUser
                ?: throw IllegalStateException("Pengguna harus masuk dengan Google terlebih dahulu.")
            require(isValidStaffEmail(normalizedEmail)) { "Email staf tidak valid." }
            require(normalizedEmail != DEFAULT_ADMIN_EMAIL) {
                "Akun Admin Utama tidak dapat dihapus."
            }
            db.collection(COLLECTION_STAFF_ROLES).document(normalizedEmail).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, docPath)
            Result.failure(e)
        }
    }

    fun observeAllSchoolComplaints(): Flow<List<CloudComplaint>> {
        val path = "collectionGroup/complaints"
        return db.collectionGroup("complaints")
            .snapshots(MetadataChanges.INCLUDE)
            .map { snapshot ->
                snapshot.documents.mapNotNull { doc ->
                    doc.toObject(
                        CloudComplaint::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE,
                    )?.copy(hasPendingWrites = doc.metadata.hasPendingWrites())
                }.sortedByDescending { it.createdAt ?: Timestamp(0, 0) }
            }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                val exceptionToLog = firestoreError ?: (error as? Exception)
                if (exceptionToLog != null && auth.currentUser != null) {
                    handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                }
                throw error
            }
    }

    fun observeComplaints(
        userId: String,
        statusFilter: ComplaintStatusFilter = ComplaintStatusFilter.ALL,
    ): Flow<List<CloudComplaint>> {
        val path = "users/$userId/complaints"
        val baseRef = db.collection("users").document(userId).collection("complaints")
        val query = when (statusFilter) {
            ComplaintStatusFilter.ALL -> baseRef
            ComplaintStatusFilter.WAITING -> baseRef.whereEqualTo("status", STATUS_WAITING)
            ComplaintStatusFilter.IN_PROGRESS -> baseRef.whereIn("status", IN_PROGRESS_STATUSES)
            ComplaintStatusFilter.COMPLETED -> baseRef.whereEqualTo("status", STATUS_COMPLETED)
        }
        return query
            .snapshots(MetadataChanges.INCLUDE)
            .map { snapshot ->
                snapshot.documents.mapNotNull { doc ->
                    doc.toObject(
                        CloudComplaint::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE,
                    )?.copy(hasPendingWrites = doc.metadata.hasPendingWrites())
                }.sortedByDescending { it.createdAt ?: Timestamp(0, 0) }
            }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                val exceptionToLog = firestoreError ?: (error as? Exception)
                if (exceptionToLog != null && auth.currentUser?.uid == userId) {
                    handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                }
                throw error
            }
    }

    /**
     * Observes Cloud Firestore's SnapshotMetadata (isFromCache & hasPendingWrites)
     * in real time so the persistent header indicator reflects exact offline cache
     * and pending-write synchronization state.
     */
    fun observeComplaintsSyncMetadata(userId: String): Flow<FirestoreSyncSnapshot> =
        db.collection("users").document(userId).collection("complaints")
            .snapshots(MetadataChanges.INCLUDE)
            .map { snapshot ->
                val pendingDocsCount = snapshot.documents.count { it.metadata.hasPendingWrites() }
                FirestoreSyncSnapshot(
                    isFromCache = snapshot.metadata.isFromCache,
                    hasPendingWrites = snapshot.metadata.hasPendingWrites() || pendingDocsCount > 0,
                    pendingWritesCount = pendingDocsCount,
                    hasLoadedSnapshot = true,
                )
            }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                emit(FirestoreSyncSnapshot(isFromCache = true, hasLoadedSnapshot = true))
            }

    suspend fun createComplaint(
        userId: String,
        submission: ComplaintSubmission,
    ): Result<ComplaintReceipt> {
        var docPath = "users/$userId/complaints"
        return try {
            val uid = requireSignedInUid(userId)
            val cleanCategory = submission.category.trim().take(100)
            val cleanUrgency = if (submission.urgency in ALLOWED_URGENCIES) submission.urgency else "Biasa"
            val cleanLocation = submission.locationDetail.trim().take(160)
            val cleanStudentInfo = submission.studentInfo?.trim()?.take(100)?.takeIf { it.isNotBlank() }
            val cleanDescription = submission.description.trim().take(2000)

            val cleanVulnerable = if (submission.priorityRentan) {
                submission.vulnerableGroup?.trim()?.take(120)?.takeIf { it.isNotBlank() }
            } else {
                null
            }
            val cleanDisability = if (submission.priorityRentan) {
                submission.disabilityType?.trim()?.take(80)?.takeIf { it.isNotBlank() }
            } else {
                null
            }
            val cleanSpecialNote = if (submission.priorityRentan) {
                submission.specialNeedNote?.trim()?.take(300)?.takeIf { it.isNotBlank() }
            } else {
                null
            }
            val cleanReporterName = if (submission.anonymousReport) {
                null
            } else {
                submission.reporterName?.trim()?.take(100)?.takeIf { it.isNotBlank() }
            }

            require(cleanCategory.isNotEmpty()) { "Kategori pengaduan wajib dipilih." }
            require(cleanLocation.isNotEmpty()) { "Lokasi kejadian wajib diisi." }
            require(cleanDescription.length >= 5) { "Uraian pengaduan minimal 5 karakter." }

            val routedTo = resolveHandlingUnit(
                category = cleanCategory,
                urgency = cleanUrgency,
                priorityRentan = submission.priorityRentan,
            )

            val docRef = db.collection("users").document(uid).collection("complaints").document()
            docPath = docRef.path
            val suffix = docRef.id.take(5).uppercase(Locale.US)
            val ticketCode = "ADU-MONSA-$suffix"

            val payload = mapOf<String, Any?>(
                "userId" to uid,
                "ticketCode" to ticketCode,
                "category" to cleanCategory,
                "urgency" to cleanUrgency,
                "locationDetail" to cleanLocation,
                "studentInfo" to cleanStudentInfo,
                "description" to cleanDescription,
                "status" to "Diterima",
                "anonymousReport" to submission.anonymousReport,
                "reporterName" to cleanReporterName,
                "priorityRentan" to submission.priorityRentan,
                "vulnerableGroup" to cleanVulnerable,
                "disabilityType" to cleanDisability,
                "specialNeedNote" to cleanSpecialNote,
                "routedTo" to routedTo,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp(),
            ).filterValues { it != null }

            val writeTask = docRef.set(payload)
            writeTask.addOnFailureListener { serverErr ->
                handleFirestoreError(serverErr, OperationType.CREATE, docPath)
            }
            // Firestore persists the write to local disk cache immediately and queues auto-sync
            // when connectivity returns. Wait briefly for server ACK; if offline, return receipt
            // with queuedOffline = true instead of blocking indefinitely.
            val ackedByServer = withTimeoutOrNull(OFFLINE_WRITE_ACK_TIMEOUT_MS) {
                writeTask.await()
                true
            } ?: false
            Result.success(
                ComplaintReceipt(
                    documentId = docRef.id,
                    ticketCode = ticketCode,
                    category = cleanCategory,
                    urgency = cleanUrgency,
                    routedTo = routedTo,
                    anonymousReport = submission.anonymousReport,
                    priorityRentan = submission.priorityRentan,
                    queuedOffline = !ackedByServer,
                ),
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun waitForPendingWrites(): Result<Unit> = try {
        db.waitForPendingWrites().await()
        Result.success(Unit)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        handleFirestoreError(e, OperationType.WRITE, "pendingWrites")
        Result.failure(e)
    }

    private fun resolveHandlingUnit(
        category: String,
        urgency: String,
        priorityRentan: Boolean,
    ): String {
        val lower = category.lowercase(Locale.US)
        return when {
            urgency == "Darurat Anak" || lower.contains("perundungan") || lower.contains("tppk") ->
                "Tim TPPK & Kepala Sekolah"
            priorityRentan || lower.contains("inklusi") ->
                "Tim Inklusi LAKSA+ & Guru Piket"
            lower.contains("pungutan") || lower.contains("seragam") ->
                "Kepala Sekolah & Komite Sekolah"
            lower.contains("fasilitas") || lower.contains("toilet") || lower.contains("kantin") ->
                "Tim Sarpras & K3 Sekolah"
            else ->
                "Tim Pengaduan & Tata Usaha"
        }
    }

    suspend fun updateComplaintStatus(
        ownerUserId: String,
        complaintId: String,
        newStatus: String,
    ): Result<Unit> {
        val docPath = "users/$ownerUserId/complaints/$complaintId"
        return try {
            auth.currentUser
                ?: throw IllegalStateException("Pengguna harus masuk dengan Google terlebih dahulu.")
            require(ownerUserId.isNotBlank()) { "ID pemilik pengaduan tidak valid." }
            require(complaintId.isNotBlank()) { "ID pengaduan tidak valid." }
            require(newStatus in ALLOWED_STATUSES) { "Status pengaduan tidak valid." }
            db.collection("users").document(ownerUserId)
                .collection("complaints").document(complaintId)
                .update(
                    mapOf(
                        "status" to newStatus,
                        "updatedAt" to FieldValue.serverTimestamp(),
                    ),
                )
                .await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun markComplaintDone(ownerUserId: String, complaintId: String): Result<Unit> =
        updateComplaintStatus(ownerUserId, complaintId, STATUS_COMPLETED)

    suspend fun submitStaffFollowUp(
        ownerUserId: String,
        complaintId: String,
        newStatus: String,
        staffResponse: String,
        responderName: String,
        responderRole: String,
        ticketCode: String,
        category: String,
        previousStatus: String,
    ): Result<Unit> {
        val docPath = "users/$ownerUserId/complaints/$complaintId"
        return try {
            auth.currentUser
                ?: throw IllegalStateException("Pengguna harus masuk dengan Google terlebih dahulu.")
            require(ownerUserId.isNotBlank()) { "ID pemilik pengaduan tidak valid." }
            require(complaintId.isNotBlank()) { "ID pengaduan tidak valid." }
            require(newStatus in ALLOWED_STATUSES) { "Status pengaduan tidak valid." }
            val cleanReply = staffResponse.trim().take(2000)
            require(cleanReply.isNotEmpty()) { "Tuliskan balasan atau catatan tindak lanjut untuk pelapor." }
            val cleanResponderName = responderName.trim().take(100).ifEmpty { responderRole.take(100) }
            val cleanResponderRole = responderRole.trim().take(60).ifEmpty { "Staf Sekolah" }

            db.collection("users").document(ownerUserId)
                .collection("complaints").document(complaintId)
                .update(
                    mapOf(
                        "status" to newStatus,
                        "staffResponse" to cleanReply,
                        "respondedByName" to cleanResponderName,
                        "respondedByRole" to cleanResponderRole,
                        "respondedAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp(),
                    ),
                )
                .await()

            // Push real-time notification into reporter's inbox (best-effort)
            runCatching {
                val safeTicket = ticketCode.trim().take(40).ifEmpty { "ADU-MONSA" }
                val safeCategory = category.trim().take(100).ifEmpty { "Pengaduan Sekolah" }
                val safePrev = previousStatus.trim().take(60).ifEmpty { STATUS_WAITING }
                val notifTitle = "Balasan $cleanResponderRole · $safeTicket".take(120)
                val notifMsg = "[$newStatus] $cleanReply".take(400)
                db.collection("users").document(ownerUserId)
                    .collection("notifications").document()
                    .set(
                        mapOf(
                            "userId" to ownerUserId,
                            "complaintId" to complaintId.trim().take(128),
                            "ticketCode" to safeTicket,
                            "category" to safeCategory,
                            "previousStatus" to safePrev,
                            "newStatus" to newStatus,
                            "title" to notifTitle,
                            "message" to notifMsg,
                            "read" to false,
                            "createdAt" to FieldValue.serverTimestamp(),
                        ),
                    )
                    .await()
            }

            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun deleteComplaint(userId: String, complaintId: String): Result<Unit> {
        val docPath = "users/$userId/complaints/$complaintId"
        return try {
            val uid = requireSignedInUid(userId)
            require(complaintId.isNotBlank()) { "ID pengaduan tidak valid." }
            db.collection("users").document(uid)
                .collection("complaints").document(complaintId)
                .delete()
                .await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, docPath)
            Result.failure(e)
        }
    }

    fun observeChatMessages(userId: String): Flow<List<GeminiChatMessage>> {
        val path = "users/$userId/chatMessages"
        return db.collection("users").document(userId).collection("chatMessages")
            .snapshots()
            .map { snapshot ->
                snapshot.toObjects(
                    GeminiChatMessage::class.java,
                    DocumentSnapshot.ServerTimestampBehavior.ESTIMATE,
                ).sortedBy { it.createdAt ?: Timestamp(0, 0) }
            }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                val exceptionToLog = firestoreError ?: (error as? Exception)
                if (exceptionToLog != null && auth.currentUser?.uid == userId) {
                    handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                }
                throw error
            }
    }

    suspend fun saveChatMessage(
        userId: String,
        sender: String,
        text: String,
        modelUsed: String,
        groundingSource: String? = null,
    ): Result<Unit> {
        var docPath = "users/$userId/chatMessages"
        return try {
            val uid = requireSignedInUid(userId)
            val safeSender = if (sender == "model") "model" else "user"
            val safeText = text.trim().take(8000)
            require(safeText.isNotEmpty()) { "Pesan tidak boleh kosong." }
            val safeModel = modelUsed.trim().take(80).ifEmpty { "gemini-3.8-flash" }
            val safeSource = groundingSource?.trim()?.take(500)?.takeIf { it.isNotBlank() }

            val docRef = db.collection("users").document(uid).collection("chatMessages").document()
            docPath = docRef.path
            val payload = mapOf<String, Any?>(
                "userId" to uid,
                "sender" to safeSender,
                "text" to safeText,
                "modelUsed" to safeModel,
                "groundingSource" to safeSource,
                "createdAt" to FieldValue.serverTimestamp(),
            ).filterValues { it != null }

            docRef.set(payload).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun clearChatHistory(userId: String): Result<Unit> {
        val path = "users/$userId/chatMessages"
        return try {
            val uid = requireSignedInUid(userId)
            val docs = db.collection("users").document(uid).collection("chatMessages").get().await()
            if (docs.isEmpty) return Result.success(Unit)
            for (chunk in docs.documents.chunked(MAX_BATCH_OPERATIONS)) {
                val batch = db.batch()
                for (doc in chunk) {
                    batch.delete(doc.reference)
                }
                batch.commit().await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    fun observeStatusNotifications(userId: String): Flow<List<StatusNotification>> {
        val path = "users/$userId/notifications"
        return db.collection("users").document(userId).collection("notifications")
            .snapshots()
            .map { snapshot ->
                snapshot.toObjects(
                    StatusNotification::class.java,
                    DocumentSnapshot.ServerTimestampBehavior.ESTIMATE,
                ).sortedByDescending { it.createdAt ?: Timestamp(0, 0) }
            }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                val exceptionToLog = firestoreError ?: (error as? Exception)
                if (exceptionToLog != null && auth.currentUser?.uid == userId) {
                    handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                }
                throw error
            }
    }

    suspend fun createStatusNotification(
        userId: String,
        complaintId: String,
        ticketCode: String,
        category: String,
        previousStatus: String,
        newStatus: String,
        title: String,
        message: String,
    ): Result<Unit> {
        var docPath = "users/$userId/notifications"
        return try {
            val uid = requireSignedInUid(userId)
            val safeComplaintId = complaintId.trim().take(128)
            val safeTicket = ticketCode.trim().take(40).ifEmpty { "ADU-MONSA" }
            val safeCategory = category.trim().take(100).ifEmpty { "Pengaduan Sekolah" }
            val safePrev = previousStatus.trim().take(60).ifEmpty { STATUS_WAITING }
            val safeNew = if (newStatus in ALLOWED_STATUSES) newStatus else STATUS_IN_PROGRESS
            val safeTitle = title.trim().take(120).ifEmpty { "Status Pengaduan Diperbarui" }
            val safeMsg = message.trim().take(400).ifEmpty {
                "Tiket $safeTicket berubah dari $safePrev menjadi $safeNew."
            }

            require(safeComplaintId.isNotEmpty()) { "ID pengaduan tidak valid." }

            val docRef = db.collection("users").document(uid).collection("notifications").document()
            docPath = docRef.path
            val payload = mapOf<String, Any>(
                "userId" to uid,
                "complaintId" to safeComplaintId,
                "ticketCode" to safeTicket,
                "category" to safeCategory,
                "previousStatus" to safePrev,
                "newStatus" to safeNew,
                "title" to safeTitle,
                "message" to safeMsg,
                "read" to false,
                "createdAt" to FieldValue.serverTimestamp(),
            )
            docRef.set(payload).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun markNotificationRead(userId: String, notificationId: String): Result<Unit> {
        val docPath = "users/$userId/notifications/$notificationId"
        return try {
            val uid = requireSignedInUid(userId)
            require(notificationId.isNotBlank()) { "ID notifikasi tidak valid." }
            db.collection("users").document(uid)
                .collection("notifications").document(notificationId)
                .update(
                    mapOf(
                        "read" to true,
                        "readAt" to FieldValue.serverTimestamp(),
                    ),
                )
                .await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun markAllNotificationsRead(userId: String): Result<Unit> {
        val path = "users/$userId/notifications"
        return try {
            val uid = requireSignedInUid(userId)
            val unreadDocs = db.collection("users").document(uid)
                .collection("notifications")
                .whereEqualTo("read", false)
                .get()
                .await()
            if (unreadDocs.isEmpty) return Result.success(Unit)
            for (chunk in unreadDocs.documents.chunked(MAX_BATCH_OPERATIONS)) {
                val batch = db.batch()
                for (doc in chunk) {
                    batch.update(
                        doc.reference,
                        mapOf(
                            "read" to true,
                            "readAt" to FieldValue.serverTimestamp(),
                        ),
                    )
                }
                batch.commit().await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun clearAllNotifications(userId: String): Result<Unit> {
        val path = "users/$userId/notifications"
        return try {
            val uid = requireSignedInUid(userId)
            val docs = db.collection("users").document(uid)
                .collection("notifications")
                .get()
                .await()
            if (docs.isEmpty) return Result.success(Unit)
            for (chunk in docs.documents.chunked(MAX_BATCH_OPERATIONS)) {
                val batch = db.batch()
                for (doc in chunk) {
                    batch.delete(doc.reference)
                }
                batch.commit().await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    companion object {
        private const val MAX_BATCH_OPERATIONS = 450
        private const val OFFLINE_WRITE_ACK_TIMEOUT_MS = 2_500L
        private const val COLLECTION_STAFF_ROLES = "schoolStaffRoles"
        private val EMAIL_REGEX = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")
        const val DEFAULT_ADMIN_EMAIL = "amhyer21091993@gmail.com"
        const val STATUS_WAITING = "Diterima"
        const val STATUS_VERIFIED = "Diverifikasi Piket/TPPK"
        const val STATUS_IN_PROGRESS = "Ditangani TPPK/Kepsek"
        const val STATUS_COMPLETED = "Selesai"

        val IN_PROGRESS_STATUSES = listOf(STATUS_VERIFIED, STATUS_IN_PROGRESS)
        val ALLOWED_STATUSES = setOf(
            STATUS_WAITING,
            STATUS_VERIFIED,
            STATUS_IN_PROGRESS,
            STATUS_COMPLETED,
        )
        val ALLOWED_URGENCIES = setOf("Biasa", "Penting", "Darurat Anak")

        internal fun isValidStaffEmail(email: String): Boolean {
            val trimmed = email.trim().lowercase(Locale.US)
            return trimmed.length in 5..150 && EMAIL_REGEX.matches(trimmed)
        }
    }
}
