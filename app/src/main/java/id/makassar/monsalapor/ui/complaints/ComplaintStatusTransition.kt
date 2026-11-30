package id.makassar.monsalapor.ui.complaints

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Autorenew
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.HourglassTop
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import id.makassar.monsalapor.R
import id.makassar.monsalapor.data.MonsaFirestoreRepository
import id.makassar.monsalapor.ui.theme.LocalMonsaExtendedColors
import java.util.Locale

enum class ComplaintStatusStage(val stepIndex: Int) {
    WAITING(0),
    VERIFIED(1),
    IN_PROGRESS(2),
    COMPLETED(3),
}

data class StatusTransitionEvent(
    val fromStatus: String,
    val toStatus: String,
    val isCompletion: Boolean,
)

fun resolveComplaintStatusStage(status: String): ComplaintStatusStage {
    val normalized = status.trim().lowercase(Locale.ROOT)
    return when {
        normalized == MonsaFirestoreRepository.STATUS_COMPLETED.lowercase(Locale.ROOT) ||
            normalized == "completed" -> ComplaintStatusStage.COMPLETED
        normalized == MonsaFirestoreRepository.STATUS_IN_PROGRESS.lowercase(Locale.ROOT) ||
            normalized.contains("tangani") ||
            normalized == "diproses" ||
            normalized == "sedang diproses" -> ComplaintStatusStage.IN_PROGRESS
        normalized == MonsaFirestoreRepository.STATUS_VERIFIED.lowercase(Locale.ROOT) ||
            normalized.contains("verifikasi") ||
            normalized.contains("proses") -> ComplaintStatusStage.VERIFIED
        else -> ComplaintStatusStage.WAITING
    }
}

fun statusStageProgressFraction(stage: ComplaintStatusStage): Float = when (stage) {
    ComplaintStatusStage.WAITING -> 0.25f
    ComplaintStatusStage.VERIFIED -> 0.50f
    ComplaintStatusStage.IN_PROGRESS -> 0.75f
    ComplaintStatusStage.COMPLETED -> 1.0f
}

fun shortStatusLabel(status: String): String = when (resolveComplaintStatusStage(status)) {
    ComplaintStatusStage.WAITING -> "Menunggu"
    ComplaintStatusStage.VERIFIED -> "Diverifikasi"
    ComplaintStatusStage.IN_PROGRESS -> "Diproses"
    ComplaintStatusStage.COMPLETED -> "Selesai"
}

fun formatStatusTransitionLabel(previousStatus: String, currentStatus: String): String {
    val fromLabel = shortStatusLabel(previousStatus)
    val toLabel = shortStatusLabel(currentStatus)
    return if (fromLabel == toLabel) {
        "${previousStatus.trim().ifBlank { fromLabel }} → ${currentStatus.trim().ifBlank { toLabel }}"
    } else {
        "$fromLabel → $toLabel"
    }
}

fun buildStatusBadgeText(status: String): String = when (resolveComplaintStatusStage(status)) {
    ComplaintStatusStage.WAITING -> "Menunggu · $status"
    ComplaintStatusStage.COMPLETED -> "Selesai"
    ComplaintStatusStage.VERIFIED,
    ComplaintStatusStage.IN_PROGRESS,
    -> "Diproses · $status"
}

private fun stageIcon(stage: ComplaintStatusStage): ImageVector = when (stage) {
    ComplaintStatusStage.WAITING -> Icons.Rounded.HourglassTop
    ComplaintStatusStage.VERIFIED -> Icons.Rounded.VerifiedUser
    ComplaintStatusStage.IN_PROGRESS -> Icons.Rounded.Autorenew
    ComplaintStatusStage.COMPLETED -> Icons.Rounded.CheckCircle
}

@Composable
fun AnimatedComplaintStatusBadge(
    status: String,
    isTransitioning: Boolean,
    modifier: Modifier = Modifier,
) {
    val stage = resolveComplaintStatusStage(status)
    val extendedColors = LocalMonsaExtendedColors.current

    val targetContainer = when (stage) {
        ComplaintStatusStage.COMPLETED -> extendedColors.success
        ComplaintStatusStage.WAITING -> MaterialTheme.colorScheme.surfaceVariant
        ComplaintStatusStage.VERIFIED,
        ComplaintStatusStage.IN_PROGRESS,
        -> MaterialTheme.colorScheme.secondaryContainer
    }
    val targetContent = when (stage) {
        ComplaintStatusStage.COMPLETED -> Color.White
        ComplaintStatusStage.WAITING -> MaterialTheme.colorScheme.onSurfaceVariant
        ComplaintStatusStage.VERIFIED,
        ComplaintStatusStage.IN_PROGRESS,
        -> MaterialTheme.colorScheme.onSecondaryContainer
    }
    val targetBorder = when {
        isTransitioning && stage == ComplaintStatusStage.COMPLETED -> extendedColors.success
        isTransitioning -> MaterialTheme.colorScheme.secondary
        stage == ComplaintStatusStage.COMPLETED -> extendedColors.success.copy(alpha = 0.85f)
        stage == ComplaintStatusStage.WAITING -> MaterialTheme.colorScheme.outline.copy(alpha = 0.55f)
        else -> MaterialTheme.colorScheme.secondary.copy(alpha = 0.45f)
    }

    val containerColor by animateColorAsState(
        targetValue = targetContainer,
        animationSpec = tween(durationMillis = 360, easing = FastOutSlowInEasing),
        label = "statusBadgeContainer",
    )
    val contentColor by animateColorAsState(
        targetValue = targetContent,
        animationSpec = tween(durationMillis = 320, easing = FastOutSlowInEasing),
        label = "statusBadgeContent",
    )
    val borderColor by animateColorAsState(
        targetValue = targetBorder,
        animationSpec = tween(durationMillis = 320),
        label = "statusBadgeBorder",
    )

    val pulseScale = remember { Animatable(1f) }
    LaunchedEffect(status, isTransitioning) {
        if (isTransitioning) {
            pulseScale.snapTo(0.88f)
            pulseScale.animateTo(
                targetValue = 1.12f,
                animationSpec = tween(durationMillis = 150, easing = FastOutSlowInEasing),
            )
            pulseScale.animateTo(
                targetValue = 1f,
                animationSpec = spring(
                    dampingRatio = Spring.DampingRatioMediumBouncy,
                    stiffness = Spring.StiffnessMedium,
                ),
            )
        } else {
            pulseScale.snapTo(1f)
        }
    }

    Surface(
        shape = RoundedCornerShape(999.dp),
        color = containerColor,
        contentColor = contentColor,
        border = BorderStroke(if (isTransitioning) 1.5.dp else 1.dp, borderColor),
        shadowElevation = if (isTransitioning) 4.dp else 0.dp,
        modifier = modifier
            .graphicsLayer {
                scaleX = pulseScale.value
                scaleY = pulseScale.value
            }
            .testTag("animated_status_badge"),
    ) {
        AnimatedContent(
            targetState = status,
            transitionSpec = {
                val movingForward =
                    resolveComplaintStatusStage(targetState).stepIndex >=
                        resolveComplaintStatusStage(initialState).stepIndex
                val enterSlide = slideInVertically(
                    animationSpec = tween(260, easing = FastOutSlowInEasing),
                ) { fullHeight -> if (movingForward) fullHeight / 2 else -fullHeight / 2 }
                val exitSlide = slideOutVertically(
                    animationSpec = tween(200, easing = FastOutSlowInEasing),
                ) { fullHeight -> if (movingForward) -fullHeight / 2 else fullHeight / 2 }
                (enterSlide + fadeIn(tween(260)) + scaleIn(initialScale = 0.92f, animationSpec = tween(260))) togetherWith
                    (exitSlide + fadeOut(tween(180)))
            },
            label = "statusBadgeTextTransition",
        ) { animatedStatus ->
            val currentStage = resolveComplaintStatusStage(animatedStatus)
            Row(
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp),
            ) {
                Icon(
                    imageVector = stageIcon(currentStage),
                    contentDescription = null,
                    modifier = Modifier.size(14.dp),
                )
                Text(
                    text = buildStatusBadgeText(animatedStatus),
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

@Composable
fun AnimatedStatusTransitionBanner(
    event: StatusTransitionEvent?,
    modifier: Modifier = Modifier,
) {
    val extendedColors = LocalMonsaExtendedColors.current

    AnimatedVisibility(
        visible = event != null,
        enter = expandVertically(
            animationSpec = spring(
                dampingRatio = Spring.DampingRatioLowBouncy,
                stiffness = Spring.StiffnessMediumLow,
            ),
        ) + fadeIn(tween(240)),
        exit = shrinkVertically(animationSpec = tween(240)) + fadeOut(tween(200)),
        modifier = modifier,
    ) {
        if (event != null) {
            val accentColor = if (event.isCompletion) {
                extendedColors.success
            } else {
                MaterialTheme.colorScheme.secondary
            }
            val transitionSummary = formatStatusTransitionLabel(event.fromStatus, event.toStatus)

            Surface(
                shape = RoundedCornerShape(12.dp),
                color = accentColor.copy(alpha = 0.14f),
                border = BorderStroke(1.dp, accentColor.copy(alpha = 0.55f)),
                modifier = Modifier
                    .fillMaxWidth()
                    .semantics { liveRegion = LiveRegionMode.Polite }
                    .testTag("status_transition_banner"),
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(7.dp),
                ) {
                    Icon(
                        imageVector = if (event.isCompletion) {
                            Icons.Rounded.AutoAwesome
                        } else {
                            Icons.Rounded.Autorenew
                        },
                        contentDescription = null,
                        tint = accentColor,
                        modifier = Modifier.size(16.dp),
                    )
                    Text(
                        text = stringResource(R.string.status_transition_banner, transitionSummary),
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.ExtraBold,
                        color = accentColor,
                        maxLines = 2,
                    )
                }
            }
        }
    }
}

@Composable
fun AnimatedStatusProgressStepper(
    status: String,
    isTransitioning: Boolean,
    modifier: Modifier = Modifier,
) {
    val stage = resolveComplaintStatusStage(status)
    val extendedColors = LocalMonsaExtendedColors.current

    val targetFraction = statusStageProgressFraction(stage)
    val animatedFraction by animateFloatAsState(
        targetValue = targetFraction,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioLowBouncy,
            stiffness = Spring.StiffnessLow,
        ),
        label = "statusProgressFraction",
    )

    val activeAccent by animateColorAsState(
        targetValue = when (stage) {
            ComplaintStatusStage.COMPLETED -> extendedColors.success
            ComplaintStatusStage.WAITING -> MaterialTheme.colorScheme.tertiary
            ComplaintStatusStage.VERIFIED,
            ComplaintStatusStage.IN_PROGRESS,
            -> MaterialTheme.colorScheme.secondary
        },
        animationSpec = tween(durationMillis = 380),
        label = "statusProgressAccent",
    )

    val stepLabels = listOf(
        stringResource(R.string.status_step_waiting),
        stringResource(R.string.status_step_verified),
        stringResource(R.string.status_step_in_progress),
        stringResource(R.string.status_step_completed),
    )

    Column(
        modifier = modifier
            .fillMaxWidth()
            .testTag("status_progress_stepper"),
        verticalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(if (isTransitioning) 7.dp else 5.dp)
                .clip(RoundedCornerShape(999.dp))
                .background(MaterialTheme.colorScheme.outline.copy(alpha = 0.25f)),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth(animatedFraction.coerceIn(0f, 1f))
                    .fillMaxHeight()
                    .clip(RoundedCornerShape(999.dp))
                    .background(activeAccent),
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            stepLabels.forEachIndexed { index, label ->
                val reached = index <= stage.stepIndex
                val isCurrent = index == stage.stepIndex
                val dotColor by animateColorAsState(
                    targetValue = if (reached) {
                        activeAccent
                    } else {
                        MaterialTheme.colorScheme.outline.copy(alpha = 0.45f)
                    },
                    animationSpec = tween(durationMillis = 320),
                    label = "stepDotColor_$index",
                )
                val labelColor by animateColorAsState(
                    targetValue = when {
                        isCurrent -> activeAccent
                        reached -> MaterialTheme.colorScheme.onSurface
                        else -> MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.65f)
                    },
                    animationSpec = tween(durationMillis = 320),
                    label = "stepLabelColor_$index",
                )

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(3.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(if (isCurrent) 7.dp else 5.dp)
                            .clip(CircleShape)
                            .background(dotColor),
                    )
                    Text(
                        text = label,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = if (isCurrent) FontWeight.ExtraBold else FontWeight.Medium,
                        color = labelColor,
                        maxLines = 1,
                    )
                }
            }
        }
    }
}
