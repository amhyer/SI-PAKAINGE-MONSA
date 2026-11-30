package id.makassar.monsalapor.ui.complaints

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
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
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Reply
import androidx.compose.material.icons.rounded.AccessibilityNew
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AdminPanelSettings
import androidx.compose.material.icons.rounded.Autorenew
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.FilterList
import androidx.compose.material.icons.rounded.HourglassTop
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.School
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.SupportAgent
import androidx.compose.material.icons.rounded.TaskAlt
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import id.makassar.monsalapor.R
import id.makassar.monsalapor.data.CloudComplaint
import id.makassar.monsalapor.data.ComplaintStatusCounts
import id.makassar.monsalapor.data.ComplaintStatusFilter
import id.makassar.monsalapor.data.MonsaFirestoreRepository
import id.makassar.monsalapor.data.SchoolRole
import id.makassar.monsalapor.data.UiState
import id.makassar.monsalapor.ui.theme.LocalMonsaExtendedColors
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Locale

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ComplaintHistoryComponent(
    state: UiState<List<CloudComplaint>>,
    selectedFilter: ComplaintStatusFilter,
    statusCounts: ComplaintStatusCounts,
    currentUserId: String,
    onSelectFilter: (ComplaintStatusFilter) -> Unit,
    onOpenForm: () -> Unit,
    onMarkInProgress: (ownerUserId: String, complaintId: String) -> Unit,
    onMarkDone: (ownerUserId: String, complaintId: String) -> Unit,
    onDelete: (String) -> Unit,
    modifier: Modifier = Modifier,
    userRole: SchoolRole = SchoolRole.PELAPOR,
    isSchoolWideScope: Boolean = false,
    onToggleScope: (Boolean) -> Unit = {},
    searchQuery: ComplaintSearchQuery = ComplaintSearchQuery(),
    totalActiveComplaints: Int = 0,
    searchMatchedComplaints: List<CloudComplaint> = emptyList(),
    onSearchQueryChange: (ComplaintSearchQuery) -> Unit = {},
    onClearSearch: () -> Unit = {},
    onSubmitFollowUp: ((complaint: CloudComplaint, newStatus: String, staffResponse: String) -> Unit)? = null,
) {
    var replyingComplaint by remember { mutableStateOf<CloudComplaint?>(null) }

    Box(
        modifier = modifier.fillMaxSize(),
        contentAlignment = Alignment.TopCenter,
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .widthIn(max = 640.dp),
        ) {
            if (userRole.isStaff) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    FilterChip(
                        selected = isSchoolWideScope,
                        onClick = { onToggleScope(true) },
                        leadingIcon = {
                            Icon(
                                imageVector = Icons.Rounded.AdminPanelSettings,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp),
                            )
                        },
                        label = {
                            Text(
                                text = stringResource(R.string.dash_scope_school),
                                style = MaterialTheme.typography.labelSmall,
                            )
                        },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = MaterialTheme.colorScheme.secondary,
                            selectedLabelColor = MaterialTheme.colorScheme.onSecondary,
                            selectedLeadingIconColor = MaterialTheme.colorScheme.onSecondary,
                        ),
                        modifier = Modifier
                            .heightIn(min = 48.dp)
                            .testTag("history_scope_school_chip"),
                    )
                    FilterChip(
                        selected = !isSchoolWideScope,
                        onClick = { onToggleScope(false) },
                        leadingIcon = {
                            Icon(
                                imageVector = Icons.Rounded.Person,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp),
                            )
                        },
                        label = {
                            Text(
                                text = stringResource(R.string.dash_scope_mine),
                                style = MaterialTheme.typography.labelSmall,
                            )
                        },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = MaterialTheme.colorScheme.primary,
                            selectedLabelColor = MaterialTheme.colorScheme.onPrimary,
                            selectedLeadingIconColor = MaterialTheme.colorScheme.onPrimary,
                        ),
                        modifier = Modifier
                            .heightIn(min = 48.dp)
                            .testTag("history_scope_mine_chip"),
                    )
                }

                if (isSchoolWideScope) {
                    Spacer(modifier = Modifier.height(6.dp))
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.55f),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.35f)),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            text = stringResource(R.string.staff_history_banner, userRole.displayLabel),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSecondaryContainer,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        )
                    }
                }

                Spacer(modifier = Modifier.height(8.dp))
                GuruGlobalSearchBar(
                    query = searchQuery,
                    matchedComplaints = searchMatchedComplaints,
                    totalComplaints = totalActiveComplaints,
                    onQueryChange = onSearchQueryChange,
                    onReset = onClearSearch,
                    showQuickPreviewList = false,
                )
                Spacer(modifier = Modifier.height(10.dp))
            }

            // Compact Status Summary Cards (tappable to filter directly)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                StatusSummaryTile(
                    label = stringResource(R.string.cloud_filter_waiting),
                    count = statusCounts.waiting,
                    icon = Icons.Rounded.HourglassTop,
                    selected = selectedFilter == ComplaintStatusFilter.WAITING,
                    onClick = {
                        onSelectFilter(
                            if (selectedFilter == ComplaintStatusFilter.WAITING) {
                                ComplaintStatusFilter.ALL
                            } else {
                                ComplaintStatusFilter.WAITING
                            },
                        )
                    },
                    modifier = Modifier
                        .weight(1f)
                        .testTag("history_summary_waiting"),
                )
                StatusSummaryTile(
                    label = stringResource(R.string.cloud_filter_in_progress),
                    count = statusCounts.inProgress,
                    icon = Icons.Rounded.Autorenew,
                    selected = selectedFilter == ComplaintStatusFilter.IN_PROGRESS,
                    onClick = {
                        onSelectFilter(
                            if (selectedFilter == ComplaintStatusFilter.IN_PROGRESS) {
                                ComplaintStatusFilter.ALL
                            } else {
                                ComplaintStatusFilter.IN_PROGRESS
                            },
                        )
                    },
                    modifier = Modifier
                        .weight(1f)
                        .testTag("history_summary_in_progress"),
                )
                StatusSummaryTile(
                    label = stringResource(R.string.cloud_filter_completed),
                    count = statusCounts.completed,
                    icon = Icons.Rounded.TaskAlt,
                    selected = selectedFilter == ComplaintStatusFilter.COMPLETED,
                    onClick = {
                        onSelectFilter(
                            if (selectedFilter == ComplaintStatusFilter.COMPLETED) {
                                ComplaintStatusFilter.ALL
                            } else {
                                ComplaintStatusFilter.COMPLETED
                            },
                        )
                    },
                    modifier = Modifier
                        .weight(1f)
                        .testTag("history_summary_completed"),
                )
            }

            Spacer(modifier = Modifier.height(10.dp))

            // Horizontal Status Filter Chips
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                StatusFilterChip(
                    label = "${stringResource(R.string.cloud_filter_all)} (${statusCounts.total})",
                    icon = Icons.Rounded.FilterList,
                    selected = selectedFilter == ComplaintStatusFilter.ALL,
                    onClick = { onSelectFilter(ComplaintStatusFilter.ALL) },
                    testTag = "history_filter_all",
                )
                StatusFilterChip(
                    label = "${stringResource(R.string.cloud_filter_waiting)} (${statusCounts.waiting})",
                    icon = Icons.Rounded.HourglassTop,
                    selected = selectedFilter == ComplaintStatusFilter.WAITING,
                    onClick = { onSelectFilter(ComplaintStatusFilter.WAITING) },
                    testTag = "history_filter_waiting",
                )
                StatusFilterChip(
                    label = "${stringResource(R.string.cloud_filter_in_progress)} (${statusCounts.inProgress})",
                    icon = Icons.Rounded.Autorenew,
                    selected = selectedFilter == ComplaintStatusFilter.IN_PROGRESS,
                    onClick = { onSelectFilter(ComplaintStatusFilter.IN_PROGRESS) },
                    testTag = "history_filter_in_progress",
                )
                StatusFilterChip(
                    label = "${stringResource(R.string.cloud_filter_completed)} (${statusCounts.completed})",
                    icon = Icons.Rounded.TaskAlt,
                    selected = selectedFilter == ComplaintStatusFilter.COMPLETED,
                    onClick = { onSelectFilter(ComplaintStatusFilter.COMPLETED) },
                    testTag = "history_filter_completed",
                )
            }

            Spacer(modifier = Modifier.height(10.dp))

            // Complaint History List Area
            Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                when (state) {
                    is UiState.Loading -> {
                        Box(
                            modifier = Modifier.fillMaxSize(),
                            contentAlignment = Alignment.Center,
                        ) {
                            CircularProgressIndicator()
                        }
                    }
                    is UiState.Error -> {
                        Surface(
                            shape = RoundedCornerShape(20.dp),
                            color = MaterialTheme.colorScheme.error.copy(alpha = 0.1f),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.4f)),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(
                                text = state.message,
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.error,
                                modifier = Modifier.padding(16.dp),
                            )
                        }
                    }
                    is UiState.Success -> {
                        if (state.data.isEmpty()) {
                            EmptyHistoryState(
                                selectedFilter = selectedFilter,
                                hasAnyComplaints = statusCounts.total > 0,
                                hasActiveSearch = searchQuery.isActive,
                                onShowAll = {
                                    onSelectFilter(ComplaintStatusFilter.ALL)
                                    onClearSearch()
                                },
                                onOpenForm = onOpenForm,
                            )
                        } else {
                            LazyColumn(
                                contentPadding = PaddingValues(bottom = 28.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp),
                                modifier = Modifier
                                    .fillMaxSize()
                                    .testTag("complaint_history_list"),
                            ) {
                                items(state.data, key = { "${it.userId}_${it.id}" }) { complaint ->
                                    val canDelete = complaint.userId.isBlank() || complaint.userId == currentUserId
                                    ComplaintHistoryCard(
                                        complaint = complaint,
                                        canDelete = canDelete,
                                        canReply = userRole.isStaff && onSubmitFollowUp != null,
                                        onMarkInProgress = { onMarkInProgress(complaint.userId, complaint.id) },
                                        onMarkDone = { onMarkDone(complaint.userId, complaint.id) },
                                        onOpenReply = { replyingComplaint = complaint },
                                        onDelete = { onDelete(complaint.id) },
                                        modifier = Modifier.animateItem(
                                            fadeInSpec = tween(260),
                                            fadeOutSpec = tween(220),
                                            placementSpec = spring(
                                                dampingRatio = Spring.DampingRatioLowBouncy,
                                                stiffness = Spring.StiffnessMediumLow,
                                            ),
                                        ),
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    val targetComplaint = replyingComplaint
    if (targetComplaint != null && onSubmitFollowUp != null) {
        StaffFollowUpReplyDialog(
            complaint = targetComplaint,
            onDismiss = { replyingComplaint = null },
            onSubmit = { nextStatus, replyText ->
                replyingComplaint = null
                onSubmitFollowUp(targetComplaint, nextStatus, replyText)
            },
        )
    }
}

@Composable
private fun StatusSummaryTile(
    label: String,
    count: Int,
    icon: ImageVector,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val tileColor by animateColorAsState(
        targetValue = if (selected) {
            MaterialTheme.colorScheme.primary
        } else {
            MaterialTheme.colorScheme.surface
        },
        animationSpec = tween(240),
        label = "summaryTileColor",
    )
    val tileContentColor by animateColorAsState(
        targetValue = if (selected) {
            MaterialTheme.colorScheme.onPrimary
        } else {
            MaterialTheme.colorScheme.onSurface
        },
        animationSpec = tween(240),
        label = "summaryTileContent",
    )

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = tileColor,
        contentColor = tileContentColor,
        border = BorderStroke(
            width = if (selected) 1.5.dp else 1.dp,
            color = if (selected) {
                MaterialTheme.colorScheme.primary
            } else {
                MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)
            },
        ),
        tonalElevation = if (selected) 3.dp else 1.dp,
        modifier = modifier
            .heightIn(min = 64.dp)
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = onClick),
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
            horizontalAlignment = Alignment.Start,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = if (selected) {
                        MaterialTheme.colorScheme.onPrimary
                    } else {
                        MaterialTheme.colorScheme.secondary
                    },
                    modifier = Modifier.size(16.dp),
                )
                AnimatedContent(
                    targetState = count,
                    transitionSpec = {
                        val increasing = targetState > initialState
                        val enter = slideInVertically(tween(240)) { h -> if (increasing) h / 2 else -h / 2 } + fadeIn(tween(220))
                        val exit = slideOutVertically(tween(180)) { h -> if (increasing) -h / 2 else h / 2 } + fadeOut(tween(180))
                        enter togetherWith exit
                    },
                    label = "summaryTileCountRoll",
                ) { animatedCount ->
                    Text(
                        text = animatedCount.toString(),
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.ExtraBold,
                    )
                }
            }
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = if (selected) {
                    MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.9f)
                } else {
                    MaterialTheme.colorScheme.onSurfaceVariant
                },
            )
        }
    }
}

@Composable
private fun StatusFilterChip(
    label: String,
    icon: ImageVector,
    selected: Boolean,
    onClick: () -> Unit,
    testTag: String,
) {
    FilterChip(
        selected = selected,
        onClick = onClick,
        leadingIcon = {
            Icon(
                imageVector = icon,
                contentDescription = null,
                modifier = Modifier.size(16.dp),
            )
        },
        label = { Text(label, style = MaterialTheme.typography.labelMedium) },
        modifier = Modifier
            .heightIn(min = 48.dp)
            .testTag(testTag),
    )
}

@Composable
private fun EmptyHistoryState(
    selectedFilter: ComplaintStatusFilter,
    hasAnyComplaints: Boolean,
    hasActiveSearch: Boolean = false,
    onShowAll: () -> Unit,
    onOpenForm: () -> Unit,
) {
    val filterName = when (selectedFilter) {
        ComplaintStatusFilter.ALL -> stringResource(R.string.cloud_filter_all)
        ComplaintStatusFilter.WAITING -> stringResource(R.string.cloud_filter_waiting)
        ComplaintStatusFilter.IN_PROGRESS -> stringResource(R.string.cloud_filter_in_progress)
        ComplaintStatusFilter.COMPLETED -> stringResource(R.string.cloud_filter_completed)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Icon(
            imageVector = if (hasAnyComplaints) Icons.Rounded.FilterList else Icons.Rounded.CloudDone,
            contentDescription = null,
            tint = MaterialTheme.colorScheme.secondary,
            modifier = Modifier.size(56.dp),
        )
        Spacer(modifier = Modifier.height(10.dp))
        Text(
            text = when {
                hasAnyComplaints && hasActiveSearch -> stringResource(R.string.search_no_matches)
                hasAnyComplaints && selectedFilter != ComplaintStatusFilter.ALL ->
                    stringResource(R.string.cloud_empty_filter_title, filterName)
                else -> stringResource(R.string.cloud_empty_title)
            },
            style = MaterialTheme.typography.titleMedium,
            color = MaterialTheme.colorScheme.onBackground,
            textAlign = TextAlign.Center,
        )
        Spacer(modifier = Modifier.height(6.dp))
        Text(
            text = if (hasAnyComplaints && (selectedFilter != ComplaintStatusFilter.ALL || hasActiveSearch)) {
                stringResource(R.string.cloud_empty_filter_desc)
            } else {
                stringResource(R.string.cloud_empty_desc)
            },
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
        Spacer(modifier = Modifier.height(16.dp))
        if (hasAnyComplaints && (selectedFilter != ComplaintStatusFilter.ALL || hasActiveSearch)) {
            OutlinedButton(
                onClick = onShowAll,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("empty_show_all_filter_button"),
            ) {
                Text(stringResource(R.string.cloud_show_all_filter))
            }
        } else {
            Button(
                onClick = onOpenForm,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("empty_open_form_button"),
            ) {
                Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(modifier = Modifier.width(6.dp))
                Text(stringResource(R.string.cloud_add_button))
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ComplaintHistoryCard(
    complaint: CloudComplaint,
    canDelete: Boolean,
    canReply: Boolean,
    onMarkInProgress: () -> Unit,
    onMarkDone: () -> Unit,
    onOpenReply: () -> Unit,
    onDelete: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val dateFormat = remember { SimpleDateFormat("dd MMM yyyy · HH:mm", Locale.forLanguageTag("id-ID")) }
    val dateLabel = complaint.createdAt?.toDate()?.let { dateFormat.format(it) } ?: "Baru saja"
    val extendedColors = LocalMonsaExtendedColors.current

    val isWaiting = complaint.status == MonsaFirestoreRepository.STATUS_WAITING
    val isCompleted = complaint.status == MonsaFirestoreRepository.STATUS_COMPLETED

    // Detect live status transitions for this complaint card (without flashing on initial composition)
    var lastObservedStatus by remember(complaint.id) { mutableStateOf(complaint.status) }
    var activeTransition by remember(complaint.id) { mutableStateOf<StatusTransitionEvent?>(null) }

    LaunchedEffect(complaint.id, complaint.status) {
        if (lastObservedStatus != complaint.status) {
            val previous = lastObservedStatus
            lastObservedStatus = complaint.status
            activeTransition = StatusTransitionEvent(
                fromStatus = previous,
                toStatus = complaint.status,
                isCompletion = resolveComplaintStatusStage(complaint.status) == ComplaintStatusStage.COMPLETED,
            )
            delay(2_800L)
            activeTransition = null
        }
    }

    val isTransitioning = activeTransition != null
    val cardBorderColor by animateColorAsState(
        targetValue = when {
            activeTransition?.isCompletion == true -> extendedColors.success
            isTransitioning -> MaterialTheme.colorScheme.secondary
            isCompleted -> extendedColors.success.copy(alpha = 0.45f)
            else -> MaterialTheme.colorScheme.outline.copy(alpha = 0.6f)
        },
        animationSpec = tween(durationMillis = 380, easing = FastOutSlowInEasing),
        label = "complaintCardBorder",
    )
    val cardContainerColor by animateColorAsState(
        targetValue = when {
            activeTransition?.isCompletion == true -> extendedColors.success.copy(alpha = 0.08f)
            isTransitioning -> MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.32f)
            else -> MaterialTheme.colorScheme.surface
        },
        animationSpec = tween(durationMillis = 420, easing = FastOutSlowInEasing),
        label = "complaintCardContainer",
    )

    Surface(
        shape = RoundedCornerShape(20.dp),
        color = cardContainerColor,
        border = BorderStroke(if (isTransitioning) 2.dp else 1.dp, cardBorderColor),
        shadowElevation = if (isTransitioning) 6.dp else 2.dp,
        modifier = modifier
            .fillMaxWidth()
            .animateContentSize(
                animationSpec = spring(
                    dampingRatio = Spring.DampingRatioLowBouncy,
                    stiffness = Spring.StiffnessMediumLow,
                ),
            )
            .testTag("cloud_complaint_card_${complaint.id}"),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = MaterialTheme.colorScheme.secondaryContainer,
                    contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
                ) {
                    Text(
                        text = complaint.ticketCode,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                    )
                }

                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (complaint.hasPendingWrites) {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = MaterialTheme.colorScheme.tertiaryContainer,
                            contentColor = MaterialTheme.colorScheme.onTertiaryContainer,
                            modifier = Modifier.testTag("complaint_pending_sync_badge"),
                        ) {
                            Text(
                                text = stringResource(R.string.cloud_pending_sync_badge),
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            )
                        }
                    }

                    AnimatedComplaintStatusBadge(
                        status = complaint.status,
                        isTransitioning = isTransitioning,
                    )
                }
            }

            AnimatedStatusTransitionBanner(event = activeTransition)

            AnimatedStatusProgressStepper(
                status = complaint.status,
                isTransitioning = isTransitioning,
            )

            Text(
                text = complaint.category,
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onSurface,
            )

            Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(
                    imageVector = Icons.Rounded.LocationOn,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.secondary,
                    modifier = Modifier.size(16.dp),
                )
                Text(
                    text = "${complaint.locationDetail} · ${complaint.urgency}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            if (!complaint.routedTo.isNullOrBlank()) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.SupportAgent,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(16.dp),
                    )
                    Text(
                        text = "Unit Tujuan: ${complaint.routedTo}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.primary,
                    )
                }
            }

            Text(
                text = complaint.description,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurface,
            )

            if (!complaint.specialNeedNote.isNullOrBlank()) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = "Catatan Pendampingan: ${complaint.specialNeedNote}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                    )
                }
            }

            AnimatedVisibility(
                visible = !complaint.staffResponse.isNullOrBlank(),
                enter = expandVertically(tween(260)) + fadeIn(tween(260)),
                exit = shrinkVertically(tween(200)) + fadeOut(tween(180)),
            ) {
                val staffReplyText = complaint.staffResponse.orEmpty()
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.7f),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.secondary.copy(alpha = 0.45f)),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("staff_response_box_${complaint.id}"),
                ) {
                    Column(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.VerifiedUser,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.secondary,
                                modifier = Modifier.size(15.dp),
                            )
                            Text(
                                text = stringResource(
                                    R.string.staff_reply_official_header,
                                    complaint.respondedByName?.takeIf { it.isNotBlank() } ?: "Staf Sekolah",
                                    complaint.respondedByRole?.takeIf { it.isNotBlank() } ?: "Tim Sekolah",
                                ),
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSecondaryContainer,
                            )
                        }
                        Text(
                            text = staffReplyText,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSecondaryContainer,
                        )
                    }
                }
            }

            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                if (complaint.anonymousReport) {
                    HistoryBadgeTag(icon = Icons.Rounded.Shield, label = "Anonim UU PDP")
                } else if (!complaint.reporterName.isNullOrBlank()) {
                    HistoryBadgeTag(icon = Icons.Rounded.Person, label = complaint.reporterName)
                }
                if (!complaint.studentInfo.isNullOrBlank()) {
                    HistoryBadgeTag(icon = Icons.Rounded.School, label = complaint.studentInfo)
                }
                if (complaint.priorityRentan) {
                    HistoryBadgeTag(
                        icon = Icons.Rounded.AccessibilityNew,
                        label = complaint.vulnerableGroup ?: "Prioritas Rentan",
                    )
                }
                if (!complaint.disabilityType.isNullOrBlank()) {
                    HistoryBadgeTag(icon = Icons.Rounded.AccessibilityNew, label = complaint.disabilityType)
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = dateLabel,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    AnimatedContent(
                        targetState = isCompleted,
                        transitionSpec = {
                            (fadeIn(tween(260)) + scaleIn(initialScale = 0.9f, animationSpec = tween(260))) togetherWith
                                fadeOut(tween(180))
                        },
                        label = "complaintActionsCompletionTransition",
                    ) { completed ->
                        if (completed) {
                            Surface(
                                shape = RoundedCornerShape(999.dp),
                                color = extendedColors.success.copy(alpha = 0.14f),
                                border = BorderStroke(1.dp, extendedColors.success.copy(alpha = 0.5f)),
                                modifier = Modifier.testTag("completed_status_chip_${complaint.id}"),
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.CheckCircle,
                                        contentDescription = null,
                                        tint = extendedColors.success,
                                        modifier = Modifier.size(15.dp),
                                    )
                                    Text(
                                        text = stringResource(R.string.status_completed_done_label),
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = extendedColors.success,
                                    )
                                }
                            }
                        } else {
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                if (canReply) {
                                    Button(
                                        onClick = onOpenReply,
                                        shape = RoundedCornerShape(12.dp),
                                        modifier = Modifier.testTag("reply_complaint_${complaint.id}"),
                                    ) {
                                        Icon(
                                            imageVector = Icons.AutoMirrored.Rounded.Reply,
                                            contentDescription = null,
                                            modifier = Modifier.size(16.dp),
                                        )
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Text(stringResource(R.string.staff_reply_button))
                                    }
                                }
                                if (isWaiting) {
                                    OutlinedButton(
                                        onClick = onMarkInProgress,
                                        shape = RoundedCornerShape(12.dp),
                                        modifier = Modifier.testTag("mark_in_progress_${complaint.id}"),
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.PlayArrow,
                                            contentDescription = null,
                                            modifier = Modifier.size(16.dp),
                                        )
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Text(stringResource(R.string.cloud_mark_in_progress))
                                    }
                                }
                                OutlinedButton(
                                    onClick = onMarkDone,
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.testTag("mark_done_${complaint.id}"),
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.CheckCircle,
                                        contentDescription = null,
                                        modifier = Modifier.size(16.dp),
                                    )
                                    Spacer(modifier = Modifier.width(4.dp))
                                    Text(stringResource(R.string.cloud_mark_done))
                                }
                            }
                        }
                    }
                    if (canDelete) {
                        IconButton(
                            onClick = onDelete,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("delete_complaint_${complaint.id}"),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.DeleteOutline,
                                contentDescription = stringResource(R.string.cloud_delete),
                                tint = MaterialTheme.colorScheme.error,
                            )
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun StaffFollowUpReplyDialog(
    complaint: CloudComplaint,
    onDismiss: () -> Unit,
    onSubmit: (newStatus: String, staffResponse: String) -> Unit,
) {
    val statusChoices = remember {
        listOf(
            MonsaFirestoreRepository.STATUS_VERIFIED,
            MonsaFirestoreRepository.STATUS_IN_PROGRESS,
            MonsaFirestoreRepository.STATUS_COMPLETED,
        )
    }
    var selectedStatus by remember(complaint.id) {
        mutableStateOf(
            if (complaint.status == MonsaFirestoreRepository.STATUS_WAITING) {
                MonsaFirestoreRepository.STATUS_VERIFIED
            } else {
                complaint.status
            },
        )
    }
    var replyText by remember(complaint.id) {
        mutableStateOf(complaint.staffResponse.orEmpty())
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Column {
                Text(stringResource(R.string.staff_reply_dialog_title))
                Text(
                    text = "${complaint.ticketCode} · ${complaint.category}",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = stringResource(R.string.staff_reply_status_label),
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    statusChoices.forEach { statusOption ->
                        FilterChip(
                            selected = selectedStatus == statusOption,
                            onClick = { selectedStatus = statusOption },
                            label = {
                                Text(
                                    text = statusOption,
                                    style = MaterialTheme.typography.labelSmall,
                                )
                            },
                            modifier = Modifier.testTag("reply_status_chip_$statusOption"),
                        )
                    }
                }
                OutlinedTextField(
                    value = replyText,
                    onValueChange = { replyText = it },
                    label = { Text(stringResource(R.string.staff_reply_input_label)) },
                    placeholder = { Text(stringResource(R.string.staff_reply_input_placeholder)) },
                    minLines = 3,
                    maxLines = 6,
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("staff_reply_input"),
                )
            }
        },
        confirmButton = {
            Button(
                onClick = { onSubmit(selectedStatus, replyText) },
                enabled = replyText.trim().isNotEmpty(),
                modifier = Modifier.testTag("staff_reply_submit_button"),
            ) {
                Text(stringResource(R.string.staff_reply_send))
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(stringResource(R.string.ai_clear_dialog_cancel))
            }
        },
    )
}

@Composable
private fun HistoryBadgeTag(
    icon: ImageVector,
    label: String,
) {
    Surface(
        shape = RoundedCornerShape(999.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.secondary,
                modifier = Modifier.size(13.dp),
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}
