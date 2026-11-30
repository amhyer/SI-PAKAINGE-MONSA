package id.makassar.monsalapor.firebase

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import id.makassar.monsalapor.MainActivity
import id.makassar.monsalapor.R

object MonsaNotificationChannels {
    const val CHANNEL_NEW_COMPLAINTS = "monsa_new_complaints"
    const val CHANNEL_URGENT_COMPLAINTS = "monsa_urgent_complaints"

    const val EXTRA_OPEN_TAB = "monsa_open_tab"
    const val EXTRA_COMPLAINT_TICKET = "monsa_complaint_ticket"
    const val TAB_CLOUD_COMPLAINTS = "cloud_complaints"

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            ?: return

        val regularChannel = NotificationChannel(
            CHANNEL_NEW_COMPLAINTS,
            context.getString(R.string.fcm_channel_new_name),
            NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            description = context.getString(R.string.fcm_channel_new_desc)
            enableVibration(true)
            setShowBadge(true)
        }

        val urgentChannel = NotificationChannel(
            CHANNEL_URGENT_COMPLAINTS,
            context.getString(R.string.fcm_channel_urgent_name),
            NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            description = context.getString(R.string.fcm_channel_urgent_desc)
            enableVibration(true)
            vibrationPattern = longArrayOf(0, 350, 150, 350)
            setShowBadge(true)
        }

        manager.createNotificationChannel(regularChannel)
        manager.createNotificationChannel(urgentChannel)
    }

    fun hasNotificationPermission(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    fun showComplaintPushNotification(
        context: Context,
        title: String,
        body: String,
        ticketCode: String = "",
        isUrgentOrVulnerable: Boolean = false,
    ) {
        ensureChannels(context)
        if (!hasNotificationPermission(context)) return

        val channelId = if (isUrgentOrVulnerable) {
            CHANNEL_URGENT_COMPLAINTS
        } else {
            CHANNEL_NEW_COMPLAINTS
        }

        val launchIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(EXTRA_OPEN_TAB, TAB_CLOUD_COMPLAINTS)
            if (ticketCode.isNotBlank()) {
                putExtra(EXTRA_COMPLAINT_TICKET, ticketCode)
            }
        }

        val requestCode = (ticketCode.ifBlank { title }.hashCode() and 0x7FFFFFFF)
        val pendingIntent = PendingIntent.getActivity(
            context,
            requestCode,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val notification = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.drawable.ic_notification_monsa)
            .setContentTitle(title.ifBlank { "Pengaduan Baru · SI-PAKAINGE MONSA" })
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setColor(ContextCompat.getColor(context, R.color.monsa_navy))
            .setPriority(
                if (isUrgentOrVulnerable) {
                    NotificationCompat.PRIORITY_MAX
                } else {
                    NotificationCompat.PRIORITY_HIGH
                },
            )
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()

        runCatching {
            NotificationManagerCompat.from(context).notify(requestCode, notification)
        }
    }
}
