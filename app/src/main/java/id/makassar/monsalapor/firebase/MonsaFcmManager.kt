package id.makassar.monsalapor.firebase

import android.content.Context
import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.messaging.messaging
import id.makassar.monsalapor.data.SchoolRole
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.tasks.await
import java.util.Locale

data class FcmRegistrationState(
    val isRegistered: Boolean = false,
    val isSyncing: Boolean = false,
    val subscribedTopics: List<String> = emptyList(),
    val tokenPreview: String = "",
    val errorMessage: String? = null,
)

object MonsaFcmManager {
    private const val TAG = "MonsaFcmManager"
    const val COLLECTION_STAFF_FCM_TOKENS = "staffFcmTokens"

    const val TOPIC_ALL_STAFF = "monsa_staff_alerts"
    const val TOPIC_URGENT_TPPK = "monsa_urgent_tppk"
    const val TOPIC_ROLE_GURU = "monsa_role_guru"
    const val TOPIC_ROLE_KEPSEK = "monsa_role_kepsek"
    const val TOPIC_ROLE_ADMIN = "monsa_role_admin"

    private val ALL_STAFF_TOPICS = listOf(
        TOPIC_ALL_STAFF,
        TOPIC_URGENT_TPPK,
        TOPIC_ROLE_GURU,
        TOPIC_ROLE_KEPSEK,
        TOPIC_ROLE_ADMIN,
    )

    fun topicsForRole(role: SchoolRole): List<String> = when (role) {
        SchoolRole.ADMIN_SEKOLAH -> listOf(TOPIC_ALL_STAFF, TOPIC_URGENT_TPPK, TOPIC_ROLE_ADMIN)
        SchoolRole.KEPALA_SEKOLAH -> listOf(TOPIC_ALL_STAFF, TOPIC_URGENT_TPPK, TOPIC_ROLE_KEPSEK)
        SchoolRole.GURU_TPPK -> listOf(TOPIC_ALL_STAFF, TOPIC_URGENT_TPPK, TOPIC_ROLE_GURU)
        SchoolRole.PELAPOR -> emptyList()
    }

    suspend fun syncStaffRegistration(
        context: Context,
        user: FirebaseUser,
        role: SchoolRole,
    ): FcmRegistrationState {
        MonsaNotificationChannels.ensureChannels(context)
        val appContext = context.applicationContext
        val db = MonsaFirestoreProvider.getDatabase(appContext)

        if (!role.isStaff) {
            unsubscribeAllStaffTopics()
            runCatching {
                db.collection(COLLECTION_STAFF_FCM_TOKENS).document(user.uid).delete().await()
            }
            return FcmRegistrationState(
                isRegistered = false,
                isSyncing = false,
                subscribedTopics = emptyList(),
            )
        }

        return try {
            val targetTopics = topicsForRole(role)
            val messaging = Firebase.messaging

            // Subscribe target staff topics and clean up unused role topics
            for (topic in ALL_STAFF_TOPICS) {
                if (topic in targetTopics) {
                    runCatching { messaging.subscribeToTopic(topic).await() }
                        .onFailure { Log.w(TAG, "Gagal subscribe topik FCM $topic", it) }
                } else {
                    runCatching { messaging.unsubscribeFromTopic(topic).await() }
                }
            }

            val token = messaging.token.await().trim()
            if (token.length >= 20) {
                persistStaffTokenToFirestore(
                    db = db,
                    user = user,
                    role = role,
                    fcmToken = token,
                    topics = targetTopics,
                    notificationsEnabled = MonsaNotificationChannels.hasNotificationPermission(appContext),
                )
            }

            FcmRegistrationState(
                isRegistered = token.length >= 20,
                isSyncing = false,
                subscribedTopics = targetTopics,
                tokenPreview = if (token.length > 12) "${token.take(8)}…${token.takeLast(4)}" else "",
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "Sinkronisasi FCM staf gagal", e)
            FcmRegistrationState(
                isRegistered = false,
                isSyncing = false,
                errorMessage = e.localizedMessage ?: "Gagal mendaftarkan perangkat ke FCM.",
            )
        }
    }

    suspend fun persistRefreshedToken(
        context: Context,
        user: FirebaseUser,
        role: SchoolRole,
        newToken: String,
    ) {
        if (!role.isStaff) return
        val cleanToken = newToken.trim()
        if (cleanToken.length < 20) return
        val appContext = context.applicationContext
        val db = MonsaFirestoreProvider.getDatabase(appContext)
        runCatching {
            persistStaffTokenToFirestore(
                db = db,
                user = user,
                role = role,
                fcmToken = cleanToken,
                topics = topicsForRole(role),
                notificationsEnabled = MonsaNotificationChannels.hasNotificationPermission(appContext),
            )
        }.onFailure {
            Log.w(TAG, "Gagal menyimpan token FCM baru ke Firestore", it)
        }
    }

    suspend fun clearStaffRegistrationOnSignOut(
        context: Context,
        uid: String?,
    ) {
        unsubscribeAllStaffTopics()
        if (uid.isNullOrBlank()) return
        val appContext = context.applicationContext
        runCatching {
            val db = MonsaFirestoreProvider.getDatabase(appContext)
            db.collection(COLLECTION_STAFF_FCM_TOKENS).document(uid).delete().await()
        }.onFailure {
            Log.w(TAG, "Gagal membersihkan token FCM saat keluar", it)
        }
    }

    private suspend fun unsubscribeAllStaffTopics() {
        val messaging = runCatching { Firebase.messaging }.getOrNull() ?: return
        for (topic in ALL_STAFF_TOPICS) {
            runCatching { messaging.unsubscribeFromTopic(topic).await() }
        }
    }

    private suspend fun persistStaffTokenToFirestore(
        db: FirebaseFirestore,
        user: FirebaseUser,
        role: SchoolRole,
        fcmToken: String,
        topics: List<String>,
        notificationsEnabled: Boolean,
    ) {
        val safeEmail = user.email?.trim()?.lowercase(Locale.US)?.take(150).orEmpty()
        if (safeEmail.length < 5) return
        val safeName = (user.displayName?.trim().takeIf { !it.isNullOrBlank() } ?: role.displayLabel)
            .take(100)
        val payload = mapOf<String, Any>(
            "userId" to user.uid,
            "email" to safeEmail,
            "displayName" to safeName,
            "role" to role.code,
            "fcmToken" to fcmToken.take(512),
            "platform" to "android",
            "topics" to topics.take(10),
            "notificationsEnabled" to notificationsEnabled,
            "updatedAt" to FieldValue.serverTimestamp(),
        )
        db.collection(COLLECTION_STAFF_FCM_TOKENS)
            .document(user.uid)
            .set(payload)
            .await()
    }
}
