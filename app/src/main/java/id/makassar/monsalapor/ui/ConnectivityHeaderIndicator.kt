package id.makassar.monsalapor.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.CloudSync
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import id.makassar.monsalapor.R
import id.makassar.monsalapor.firebase.ConnectivityMode
import id.makassar.monsalapor.firebase.HeaderConnectivityState

/**
 * Compact, persistent connectivity status pill placed in the app header (TopAppBar).
 * Visually highlights Offline Mode (amber), Syncing (cyan/secondary), or Online Synced (emerald).
 */
@Composable
fun HeaderConnectivityChip(
    state: HeaderConnectivityState,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val pulseTransition = rememberInfiniteTransition(label = "connectivity_pulse")
    val pulseAlpha by pulseTransition.animateFloat(
        initialValue = 1f,
        targetValue = 0.35f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 850),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "pulse_alpha",
    )

    val containerColor by animateColorAsState(
        targetValue = when (state.mode) {
            ConnectivityMode.OFFLINE_MODE -> Color(0xFFF59E0B) // High-contrast amber on navy header
            ConnectivityMode.SYNCING -> Color(0xFF06B6D4) // Cyan syncing accent
            ConnectivityMode.ONLINE_SYNCED -> Color(0xFF10B981).copy(alpha = 0.22f)
        },
        label = "chip_bg",
    )
    val contentColor by animateColorAsState(
        targetValue = when (state.mode) {
            ConnectivityMode.OFFLINE_MODE -> Color(0xFF1E1B16)
            ConnectivityMode.SYNCING -> Color(0xFF062033)
            ConnectivityMode.ONLINE_SYNCED -> Color(0xFFD1FAE5)
        },
        label = "chip_fg",
    )
    val borderColor = when (state.mode) {
        ConnectivityMode.OFFLINE_MODE -> Color(0xFFFDE68A)
        ConnectivityMode.SYNCING -> Color(0xFFA5F3FC)
        ConnectivityMode.ONLINE_SYNCED -> Color(0xFF34D399).copy(alpha = 0.45f)
    }

    val labelText = when (state.mode) {
        ConnectivityMode.OFFLINE_MODE -> stringResource(R.string.connectivity_offline_chip)
        ConnectivityMode.SYNCING -> stringResource(
            R.string.connectivity_syncing_chip,
            state.pendingWritesCount.coerceAtLeast(1),
        )
        ConnectivityMode.ONLINE_SYNCED -> stringResource(R.string.connectivity_online_chip)
    }

    val icon = when (state.mode) {
        ConnectivityMode.OFFLINE_MODE -> Icons.Rounded.CloudOff
        ConnectivityMode.SYNCING -> Icons.Rounded.CloudSync
        ConnectivityMode.ONLINE_SYNCED -> Icons.Rounded.CloudDone
    }

    val cdText = when (state.mode) {
        ConnectivityMode.OFFLINE_MODE -> stringResource(
            R.string.connectivity_offline_cd,
            state.pendingWritesCount,
        )
        ConnectivityMode.SYNCING -> stringResource(
            R.string.connectivity_syncing_cd,
            state.pendingWritesCount,
        )
        ConnectivityMode.ONLINE_SYNCED -> stringResource(R.string.connectivity_online_cd)
    }

    Box(
        contentAlignment = Alignment.Center,
        modifier = modifier
            .minimumInteractiveComponentSize()
            .semantics(mergeDescendants = true) {
                contentDescription = cdText
            }
            .testTag("header_connectivity_indicator")
            .clickable(onClick = onClick),
    ) {
        Surface(
            shape = RoundedCornerShape(999.dp),
            color = containerColor,
            contentColor = contentColor,
            border = BorderStroke(1.dp, borderColor),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp),
                modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(7.dp)
                        .alpha(if (state.mode == ConnectivityMode.ONLINE_SYNCED) 1f else pulseAlpha)
                        .clip(CircleShape)
                        .background(
                            when (state.mode) {
                                ConnectivityMode.OFFLINE_MODE -> Color(0xFF92400E)
                                ConnectivityMode.SYNCING -> Color(0xFF0B2D52)
                                ConnectivityMode.ONLINE_SYNCED -> Color(0xFF34D399)
                            },
                        ),
                )
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    modifier = Modifier.size(14.dp),
                )
                Text(
                    text = labelText,
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.ExtraBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                if (state.mode == ConnectivityMode.OFFLINE_MODE && state.pendingWritesCount > 0) {
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = Color(0xFF78350F),
                        contentColor = Color.White,
                    ) {
                        Text(
                            text = state.pendingWritesCount.toString(),
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 5.dp, vertical = 0.5.dp),
                        )
                    }
                }
            }
        }
    }
}

/**
 * Persistent sub-header strip pinned directly beneath the TopAppBar whenever the application
 * operates in Offline Mode or is actively flushing queued Firestore writes upon reconnection.
 */
@Composable
fun OfflineModeHeaderStrip(
    state: HeaderConnectivityState,
    onClickDetails: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val visible = state.mode != ConnectivityMode.ONLINE_SYNCED
    AnimatedVisibility(
        visible = visible,
        enter = expandVertically(
            animationSpec = spring(stiffness = Spring.StiffnessMediumLow),
        ) + fadeIn(),
        exit = shrinkVertically(
            animationSpec = spring(stiffness = Spring.StiffnessMediumLow),
        ) + fadeOut(),
        modifier = modifier,
    ) {
        val bgColor = if (state.isOffline) Color(0xFFFEF3C7) else Color(0xFFE0F2FE)
        val fgColor = if (state.isOffline) Color(0xFF78350F) else Color(0xFF0C4A6E)
        val accentColor = if (state.isOffline) Color(0xFFD97706) else Color(0xFF0284C7)

        Surface(
            color = bgColor,
            contentColor = fgColor,
            tonalElevation = 1.dp,
            modifier = Modifier
                .fillMaxWidth()
                .testTag("persistent_offline_header_strip")
                .clickable(onClick = onClickDetails),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 7.dp),
            ) {
                Icon(
                    imageVector = if (state.isOffline) Icons.Rounded.CloudOff else Icons.Rounded.CloudSync,
                    contentDescription = null,
                    tint = accentColor,
                    modifier = Modifier.size(16.dp),
                )
                Text(
                    text = if (state.isOffline) {
                        if (state.pendingWritesCount > 0) {
                            stringResource(
                                R.string.connectivity_strip_offline_queued,
                                state.pendingWritesCount,
                            )
                        } else {
                            stringResource(R.string.connectivity_strip_offline)
                        }
                    } else {
                        stringResource(
                            R.string.connectivity_strip_syncing,
                            state.pendingWritesCount.coerceAtLeast(1),
                        )
                    },
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }
}

/**
 * Interactive connectivity & Firestore offline synchronization details dialog opened
 * when the user taps the persistent header connectivity indicator.
 */
@Composable
fun ConnectivityStatusDialog(
    state: HeaderConnectivityState,
    hasFirestoreSession: Boolean,
    onVerifySync: (() -> Unit)?,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = {
            Icon(
                imageVector = when (state.mode) {
                    ConnectivityMode.OFFLINE_MODE -> Icons.Rounded.CloudOff
                    ConnectivityMode.SYNCING -> Icons.Rounded.CloudSync
                    ConnectivityMode.ONLINE_SYNCED -> Icons.Rounded.CloudDone
                },
                contentDescription = null,
                tint = when (state.mode) {
                    ConnectivityMode.OFFLINE_MODE -> Color(0xFFD97706)
                    ConnectivityMode.SYNCING -> MaterialTheme.colorScheme.secondary
                    ConnectivityMode.ONLINE_SYNCED -> Color(0xFF059669)
                },
            )
        },
        title = {
            Text(
                text = when (state.mode) {
                    ConnectivityMode.OFFLINE_MODE -> stringResource(R.string.connectivity_dialog_offline_title)
                    ConnectivityMode.SYNCING -> stringResource(R.string.connectivity_dialog_syncing_title)
                    ConnectivityMode.ONLINE_SYNCED -> stringResource(R.string.connectivity_dialog_online_title)
                },
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
            )
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = when (state.mode) {
                        ConnectivityMode.OFFLINE_MODE -> stringResource(R.string.connectivity_dialog_offline_body)
                        ConnectivityMode.SYNCING -> stringResource(
                            R.string.connectivity_dialog_syncing_body,
                            state.pendingWritesCount.coerceAtLeast(1),
                        )
                        ConnectivityMode.ONLINE_SYNCED -> stringResource(R.string.connectivity_dialog_online_body)
                    },
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(modifier = Modifier.height(2.dp))
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                        modifier = Modifier.padding(12.dp),
                    ) {
                        Text(
                            text = stringResource(
                                R.string.connectivity_dialog_network_row,
                                if (state.isNetworkOnline) {
                                    stringResource(R.string.connectivity_network_connected)
                                } else {
                                    stringResource(R.string.connectivity_network_disconnected)
                                },
                            ),
                            style = MaterialTheme.typography.labelMedium,
                        )
                        if (hasFirestoreSession) {
                            Text(
                                text = stringResource(
                                    R.string.connectivity_dialog_cache_row,
                                    if (state.isFirestoreFromCache) {
                                        stringResource(R.string.connectivity_source_local_cache)
                                    } else {
                                        stringResource(R.string.connectivity_source_cloud_server)
                                    },
                                ),
                                style = MaterialTheme.typography.labelMedium,
                            )
                            Text(
                                text = stringResource(
                                    R.string.connectivity_dialog_queue_row,
                                    state.pendingWritesCount,
                                ),
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                }
            }
        },
        confirmButton = {
            if (hasFirestoreSession && state.isNetworkOnline && onVerifySync != null) {
                Button(
                    onClick = {
                        onVerifySync()
                        onDismiss()
                    },
                    modifier = Modifier.testTag("connectivity_dialog_sync_btn"),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Sync,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp),
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(stringResource(R.string.connectivity_dialog_verify_sync))
                }
            } else {
                TextButton(onClick = onDismiss) {
                    Text(stringResource(R.string.a11y_close))
                }
            }
        },
        dismissButton = {
            if (hasFirestoreSession && state.isNetworkOnline && onVerifySync != null) {
                TextButton(onClick = onDismiss) {
                    Text(stringResource(R.string.a11y_close))
                }
            }
        },
    )
}
