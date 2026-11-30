package id.makassar.monsalapor.ui.auth

import android.os.SystemClock
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Timer
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import id.makassar.monsalapor.R
import kotlinx.coroutines.delay
import java.util.Locale

/** Automated inactivity timeout duration for Admin Dashboard sessions (15 minutes). */
const val ADMIN_INACTIVITY_TIMEOUT_MS: Long = 15L * 60L * 1000L

/** Warning countdown window shown prior to automatic Admin logout (2 minutes). */
const val ADMIN_INACTIVITY_WARNING_MS: Long = 2L * 60L * 1000L

private const val TIMEOUT_POLL_INTERVAL_MS: Long = 1_000L

fun computeAdminSessionRemainingMs(
    lastInteractionElapsedMs: Long,
    nowElapsedMs: Long,
    timeoutMs: Long = ADMIN_INACTIVITY_TIMEOUT_MS,
): Long {
    val safeTimeout = timeoutMs.coerceAtLeast(0L)
    val idleMs = (nowElapsedMs - lastInteractionElapsedMs).coerceAtLeast(0L)
    return (safeTimeout - idleMs).coerceAtLeast(0L)
}

fun hasAdminSessionTimedOut(
    lastInteractionElapsedMs: Long,
    nowElapsedMs: Long,
    timeoutMs: Long = ADMIN_INACTIVITY_TIMEOUT_MS,
): Boolean = computeAdminSessionRemainingMs(lastInteractionElapsedMs, nowElapsedMs, timeoutMs) <= 0L

fun isAdminSessionWarningActive(
    lastInteractionElapsedMs: Long,
    nowElapsedMs: Long,
    timeoutMs: Long = ADMIN_INACTIVITY_TIMEOUT_MS,
    warningWindowMs: Long = ADMIN_INACTIVITY_WARNING_MS,
): Boolean {
    val remaining = computeAdminSessionRemainingMs(lastInteractionElapsedMs, nowElapsedMs, timeoutMs)
    return remaining in 1L..warningWindowMs.coerceAtLeast(0L)
}

fun formatCountdownMmSs(remainingMs: Long): String {
    val totalSeconds = ((remainingMs.coerceAtLeast(0L) + 999L) / 1000L)
    val minutes = totalSeconds / 60L
    val seconds = totalSeconds % 60L
    return String.format(Locale.US, "%02d:%02d", minutes, seconds)
}

/**
 * Monitors Admin Dashboard inactivity using the monotonic device clock ([SystemClock.elapsedRealtime])
 * so time spent with the screen locked or app backgrounded is counted accurately.
 *
 * Shows a 2-minute countdown warning dialog with an option to extend the session, and
 * automatically triggers [onSessionExpired] after 15 minutes of inactivity.
 */
@Composable
fun AdminSessionTimeoutGuard(
    enabled: Boolean,
    lastInteractionElapsedMs: Long,
    onExtendSession: () -> Unit,
    onSessionExpired: () -> Unit,
) {
    val latestInteractionMs by rememberUpdatedState(lastInteractionElapsedMs)
    val latestExtend by rememberUpdatedState(onExtendSession)
    val latestExpired by rememberUpdatedState(onSessionExpired)

    var showWarningDialog by remember { mutableStateOf(false) }
    var remainingMs by remember { mutableLongStateOf(ADMIN_INACTIVITY_TIMEOUT_MS) }

    // Reset inactivity timer whenever the guard enters an active Admin session.
    LaunchedEffect(enabled) {
        if (!enabled) {
            showWarningDialog = false
            remainingMs = ADMIN_INACTIVITY_TIMEOUT_MS
            return@LaunchedEffect
        }
        latestExtend()
        var triggeredExpiry = false
        while (!triggeredExpiry) {
            val now = SystemClock.elapsedRealtime()
            val remaining = computeAdminSessionRemainingMs(
                lastInteractionElapsedMs = latestInteractionMs,
                nowElapsedMs = now,
            )
            remainingMs = remaining
            if (remaining <= 0L) {
                showWarningDialog = false
                triggeredExpiry = true
                latestExpired()
                break
            }
            showWarningDialog = remaining <= ADMIN_INACTIVITY_WARNING_MS
            delay(TIMEOUT_POLL_INTERVAL_MS)
        }
    }

    if (enabled && showWarningDialog) {
        AlertDialog(
            onDismissRequest = {
                showWarningDialog = false
                latestExtend()
            },
            icon = {
                Icon(
                    imageVector = Icons.Rounded.Timer,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.error,
                    modifier = Modifier.size(28.dp),
                )
            },
            title = {
                Text(
                    text = stringResource(R.string.admin_timeout_warning_title),
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                )
            },
            text = {
                Text(
                    text = stringResource(
                        R.string.admin_timeout_warning_desc,
                        formatCountdownMmSs(remainingMs),
                    ),
                    style = MaterialTheme.typography.bodyMedium,
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        showWarningDialog = false
                        latestExtend()
                    },
                    modifier = Modifier.testTag("admin_timeout_extend_button"),
                ) {
                    Text(text = stringResource(R.string.admin_timeout_extend_button))
                }
            },
            dismissButton = {
                TextButton(
                    onClick = {
                        showWarningDialog = false
                        latestExpired()
                    },
                    modifier = Modifier.testTag("admin_timeout_logout_now_button"),
                ) {
                    Text(text = stringResource(R.string.admin_timeout_logout_now))
                }
            },
            modifier = Modifier.testTag("admin_timeout_warning_dialog"),
        )
    }
}
