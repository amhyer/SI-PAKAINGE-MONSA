package id.makassar.monsalapor.ui.complaints

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CalendarMonth
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Tag
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import id.makassar.monsalapor.R
import id.makassar.monsalapor.data.CloudComplaint
import id.makassar.monsalapor.data.MonsaFirestoreRepository
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

enum class ComplaintSearchScope(val labelRes: Int, val testTag: String) {
    ALL(R.string.search_scope_all, "android_search_scope_all"),
    REPORTER(R.string.search_scope_reporter, "android_search_scope_reporter"),
    KEYWORD(R.string.search_scope_keyword, "android_search_scope_keyword"),
    DATE(R.string.search_scope_date, "android_search_scope_date"),
}

data class ComplaintSearchQuery(
    val text: String = "",
    val scope: ComplaintSearchScope = ComplaintSearchScope.ALL,
    val exactDateKey: String = "",
    val archivedOnly: Boolean = false,
) {
    val isActive: Boolean
        get() = text.isNotBlank() || exactDateKey.isNotBlank() || archivedOnly
}

private val ISO_DATE_FORMAT = SimpleDateFormat("yyyy-MM-dd", Locale.US)
private val SLASH_DATE_FORMAT = SimpleDateFormat("dd/MM/yyyy", Locale.US)
private val DASH_DMY_FORMAT = SimpleDateFormat("dd-MM-yyyy", Locale.US)
private val SHORT_ID_FORMAT = SimpleDateFormat("dd MMM yyyy", Locale.forLanguageTag("id-ID"))
private val FULL_ID_FORMAT = SimpleDateFormat("dd MMMM yyyy", Locale.forLanguageTag("id-ID"))
private val FULL_EN_FORMAT = SimpleDateFormat("MMMM yyyy", Locale.US)

fun formatComplaintDateKey(date: Date?): String {
    if (date == null) return ""
    return synchronized(ISO_DATE_FORMAT) { ISO_DATE_FORMAT.format(date) }
}

fun formatPickerMillisToDateKey(utcMillis: Long): String {
    val formatter = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
        timeZone = TimeZone.getTimeZone("UTC")
    }
    return formatter.format(Date(utcMillis))
}

fun buildSearchableDateString(date: Date?): String {
    if (date == null) return ""
    return buildString {
        append(synchronized(ISO_DATE_FORMAT) { ISO_DATE_FORMAT.format(date) }).append(' ')
        append(synchronized(SLASH_DATE_FORMAT) { SLASH_DATE_FORMAT.format(date) }).append(' ')
        append(synchronized(DASH_DMY_FORMAT) { DASH_DMY_FORMAT.format(date) }).append(' ')
        append(synchronized(SHORT_ID_FORMAT) { SHORT_ID_FORMAT.format(date) }).append(' ')
        append(synchronized(FULL_ID_FORMAT) { FULL_ID_FORMAT.format(date) }).append(' ')
        append(synchronized(FULL_EN_FORMAT) { FULL_EN_FORMAT.format(date) })
    }.lowercase(Locale.ROOT)
}

fun matchesComplaintSearch(
    complaint: CloudComplaint,
    query: ComplaintSearchQuery,
): Boolean {
    if (query.archivedOnly && complaint.status != MonsaFirestoreRepository.STATUS_COMPLETED) {
        return false
    }

    val createdDate = complaint.createdAt?.toDate()
    if (query.exactDateKey.isNotBlank()) {
        val complaintDateKey = formatComplaintDateKey(createdDate)
        if (complaintDateKey != query.exactDateKey) {
            return false
        }
    }

    val trimmed = query.text.trim().lowercase(Locale.ROOT)
    if (trimmed.isEmpty()) return true
    val tokens = trimmed.split(Regex("\\s+")).filter { it.isNotEmpty() }
    if (tokens.isEmpty()) return true

    val reporterHaystack = listOfNotNull(
        complaint.reporterName,
        complaint.studentInfo,
        complaint.respondedByName,
        if (complaint.anonymousReport) "anonim" else null,
    ).joinToString(" ").lowercase(Locale.ROOT)

    val keywordHaystack = listOfNotNull(
        complaint.ticketCode,
        complaint.category,
        complaint.locationDetail,
        complaint.description,
        complaint.staffResponse,
        complaint.specialNeedNote,
        complaint.vulnerableGroup,
        complaint.routedTo,
        complaint.status,
        complaint.urgency,
    ).joinToString(" ").lowercase(Locale.ROOT)

    val dateHaystack = listOf(
        buildSearchableDateString(createdDate),
        buildSearchableDateString(complaint.respondedAt?.toDate()),
    ).joinToString(" ")

    val combined = when (query.scope) {
        ComplaintSearchScope.REPORTER -> reporterHaystack
        ComplaintSearchScope.KEYWORD -> keywordHaystack
        ComplaintSearchScope.DATE -> dateHaystack
        ComplaintSearchScope.ALL -> "$keywordHaystack $reporterHaystack $dateHaystack"
    }

    return tokens.all { token -> combined.contains(token) }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GuruGlobalSearchBar(
    query: ComplaintSearchQuery,
    matchedComplaints: List<CloudComplaint>,
    totalComplaints: Int,
    onQueryChange: (ComplaintSearchQuery) -> Unit,
    onReset: () -> Unit,
    modifier: Modifier = Modifier,
    showQuickPreviewList: Boolean = false,
    onOpenInHistory: (() -> Unit)? = null,
) {
    var showDatePicker by remember { mutableStateOf(false) }

    val placeholderText = when (query.scope) {
        ComplaintSearchScope.REPORTER -> stringResource(R.string.search_placeholder_reporter)
        ComplaintSearchScope.KEYWORD -> stringResource(R.string.search_placeholder_keyword)
        ComplaintSearchScope.DATE -> stringResource(R.string.search_placeholder_date)
        ComplaintSearchScope.ALL -> stringResource(R.string.search_placeholder_all)
    }

    Surface(
        shape = RoundedCornerShape(20.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(
            width = 1.dp,
            color = if (query.isActive) {
                MaterialTheme.colorScheme.secondary.copy(alpha = 0.8f)
            } else {
                MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)
            },
        ),
        tonalElevation = 2.dp,
        modifier = modifier
            .fillMaxWidth()
            .testTag("guru_global_search_bar"),
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = stringResource(R.string.search_global_title),
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary,
                )
                if (query.isActive) {
                    Text(
                        text = stringResource(
                            R.string.search_match_count,
                            matchedComplaints.size,
                            totalComplaints,
                        ),
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.secondary,
                        modifier = Modifier.testTag("guru_search_result_count"),
                    )
                }
            }

            OutlinedTextField(
                value = query.text,
                onValueChange = { onQueryChange(query.copy(text = it)) },
                placeholder = {
                    Text(
                        text = placeholderText,
                        style = MaterialTheme.typography.bodySmall,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                },
                leadingIcon = {
                    Icon(
                        imageVector = Icons.Rounded.Search,
                        contentDescription = stringResource(R.string.search_global_title),
                        tint = MaterialTheme.colorScheme.secondary,
                    )
                },
                trailingIcon = {
                    if (query.text.isNotEmpty()) {
                        IconButton(
                            onClick = { onQueryChange(query.copy(text = "")) },
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("guru_search_clear_text"),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Close,
                                contentDescription = stringResource(R.string.search_clear_cd),
                            )
                        }
                    }
                },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = MaterialTheme.colorScheme.secondary,
                    unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.55f),
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("guru_global_search_input"),
            )

            // Scope, Date Picker, and Archived Report Shortcut Chips
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                ComplaintSearchScope.entries.forEach { scope ->
                    val icon = when (scope) {
                        ComplaintSearchScope.ALL -> Icons.Rounded.Search
                        ComplaintSearchScope.REPORTER -> Icons.Rounded.Person
                        ComplaintSearchScope.KEYWORD -> Icons.Rounded.Tag
                        ComplaintSearchScope.DATE -> Icons.Rounded.CalendarMonth
                    }
                    FilterChip(
                        selected = query.scope == scope,
                        onClick = { onQueryChange(query.copy(scope = scope)) },
                        leadingIcon = {
                            Icon(
                                imageVector = icon,
                                contentDescription = null,
                                modifier = Modifier.size(15.dp),
                            )
                        },
                        label = {
                            Text(
                                text = stringResource(scope.labelRes),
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
                            .testTag(scope.testTag),
                    )
                }

                FilterChip(
                    selected = query.exactDateKey.isNotBlank(),
                    onClick = { showDatePicker = true },
                    leadingIcon = {
                        Icon(
                            imageVector = Icons.Rounded.CalendarMonth,
                            contentDescription = null,
                            modifier = Modifier.size(15.dp),
                        )
                    },
                    label = {
                        Text(
                            text = if (query.exactDateKey.isNotBlank()) {
                                query.exactDateKey
                            } else {
                                stringResource(R.string.search_pick_date)
                            },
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
                        .testTag("guru_search_date_picker_chip"),
                )

                FilterChip(
                    selected = query.archivedOnly,
                    onClick = { onQueryChange(query.copy(archivedOnly = !query.archivedOnly)) },
                    leadingIcon = {
                        Icon(
                            imageVector = Icons.Rounded.History,
                            contentDescription = null,
                            modifier = Modifier.size(15.dp),
                        )
                    },
                    label = {
                        Text(
                            text = stringResource(R.string.search_archived_only),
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
                        .testTag("guru_search_archived_chip"),
                )

                if (query.isActive) {
                    TextButton(
                        onClick = onReset,
                        modifier = Modifier
                            .heightIn(min = 48.dp)
                            .testTag("guru_search_reset_button"),
                    ) {
                        Text(
                            text = stringResource(R.string.cloud_reset_form),
                            style = MaterialTheme.typography.labelSmall,
                        )
                    }
                }
            }

            // Instant Preview Results directly inside Dashboard tab when searching
            if (showQuickPreviewList && query.isActive) {
                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.3f))
                if (matchedComplaints.isEmpty()) {
                    Text(
                        text = stringResource(R.string.search_no_matches),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(vertical = 4.dp),
                    )
                } else {
                    val previewFormat = remember {
                        SimpleDateFormat("dd MMM yyyy", Locale.forLanguageTag("id-ID"))
                    }
                    matchedComplaints.take(4).forEach { item ->
                        val dateText = item.createdAt?.toDate()?.let { previewFormat.format(it) } ?: "Baru saja"
                        val reporterLabel = if (item.anonymousReport) {
                            "Anonim UU PDP"
                        } else {
                            item.reporterName?.takeIf { it.isNotBlank() } ?: "Pelapor"
                        }
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .clickable { onOpenInHistory?.invoke() }
                                .testTag("guru_search_preview_${item.id}"),
                        ) {
                            Column(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                verticalArrangement = Arrangement.spacedBy(2.dp),
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Text(
                                        text = "${item.ticketCode} · ${item.status}",
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.primary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        text = dateText,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                                Text(
                                    text = "${item.category} · $reporterLabel",
                                    style = MaterialTheme.typography.bodySmall,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = item.description,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                    }

                    if (onOpenInHistory != null) {
                        Spacer(modifier = Modifier.height(2.dp))
                        TextButton(
                            onClick = onOpenInHistory,
                            modifier = Modifier
                                .align(Alignment.End)
                                .heightIn(min = 48.dp)
                                .testTag("guru_search_open_all_history"),
                        ) {
                            Text(
                                text = stringResource(
                                    R.string.search_view_all_matches,
                                    matchedComplaints.size,
                                ),
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                }
            }
        }
    }

    if (showDatePicker) {
        val datePickerState = rememberDatePickerState()
        DatePickerDialog(
            onDismissRequest = { showDatePicker = false },
            confirmButton = {
                TextButton(
                    onClick = {
                        val selectedMillis = datePickerState.selectedDateMillis
                        if (selectedMillis != null) {
                            onQueryChange(
                                query.copy(exactDateKey = formatPickerMillisToDateKey(selectedMillis)),
                            )
                        }
                        showDatePicker = false
                    },
                ) {
                    Text(stringResource(R.string.search_apply_date))
                }
            },
            dismissButton = {
                Row {
                    if (query.exactDateKey.isNotBlank()) {
                        TextButton(
                            onClick = {
                                onQueryChange(query.copy(exactDateKey = ""))
                                showDatePicker = false
                            },
                        ) {
                            Text(stringResource(R.string.search_clear_date))
                        }
                    }
                    TextButton(onClick = { showDatePicker = false }) {
                        Text(stringResource(R.string.ai_clear_dialog_cancel))
                    }
                }
            },
        ) {
            DatePicker(state = datePickerState)
        }
    }
}
