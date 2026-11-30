package id.makassar.monsalapor.firebase

import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import id.makassar.monsalapor.BuildConfig
import id.makassar.monsalapor.data.MonsaFirestoreRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

class MonsaFirebaseMessagingService : FirebaseMessagingService() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        Log.i(TAG, "Token FCM perangkat diperbarui")
        if (!BuildConfig.DEBUG) {
            configureAppCheck(applicationContext, null)
        }
        val currentUser = runCatching { Firebase.auth.currentUser }.getOrNull() ?: return
        serviceScope.launch {
            runCatching {
                val repo = MonsaFirestoreRepository(applicationContext)
                val role = repo.observeCurrentUserRole(currentUser.uid).first()
                if (role.isStaff) {
                    MonsaFcmManager.persistRefreshedToken(
                        context = applicationContext,
                        user = currentUser,
                        role = role,
                        newToken = token,
                    )
                }
            }.onFailure { err ->
                Log.w(TAG, "Gagal menyinkronkan token FCM baru", err)
            }
        }
    }

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        super.onMessageReceived(remoteMessage)
        val data = remoteMessage.data
        val notif = remoteMessage.notification

        val ticketCode = data["ticketCode"].orEmpty()
        val category = data["category"].orEmpty()
        val urgency = data["urgency"].orEmpty()
        val priorityRentan = data["priorityRentan"].equals("true", ignoreCase = true)
        val isUrgent = urgency.contains("Darurat", ignoreCase = true) || priorityRentan

        val title = notif?.title?.takeIf { it.isNotBlank() }
            ?: data["title"]?.takeIf { it.isNotBlank() }
            ?: if (isUrgent) {
                "PERINGATAN DARURAT · Pengaduan Baru"
            } else {
                "Pengaduan Baru Masuk · SI-PAKAINGE MONSA"
            }

        val body = notif?.body?.takeIf { it.isNotBlank() }
            ?: data["body"]?.takeIf { it.isNotBlank() }
            ?: buildString {
                if (ticketCode.isNotBlank()) append("[$ticketCode] ")
                if (category.isNotBlank()) append("$category — ")
                append("Segera periksa dan tindak lanjuti di dashboard staf sekolah.")
            }

        MonsaNotificationChannels.showComplaintPushNotification(
            context = applicationContext,
            title = title,
            body = body,
            ticketCode = ticketCode,
            isUrgentOrVulnerable = isUrgent,
        )
    }

    companion object {
        private const val TAG = "MonsaFcmService"
    }
}
