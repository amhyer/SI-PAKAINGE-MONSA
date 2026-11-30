package id.makassar.monsalapor.ui.complaints

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material.icons.rounded.Print
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.TableChart
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.makassar.monsalapor.R
import id.makassar.monsalapor.data.CloudComplaint
import id.makassar.monsalapor.data.MonsaFirestoreRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Locale

@Composable
internal fun MonthlyPdfExportCard(
    complaints: List<CloudComplaint>,
    principalName: String,
    roleLabel: String,
    onFeedback: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val monthOptions = remember(complaints) {
        MonthlyReportPdfGenerator.availableMonthOptions(complaints)
    }
    var selectedMonthKey by rememberSaveable {
        mutableStateOf(MonthlyReportPdfGenerator.currentMonthKey())
    }
    val report = remember(complaints, selectedMonthKey) {
        MonthlyReportPdfGenerator.computeMonthlyReport(complaints, selectedMonthKey)
    }
    val defaultDocNumber = remember(selectedMonthKey) {
        MonthlyReportPdfGenerator.buildDefaultDocumentNumber(selectedMonthKey)
    }

    var principalNameInput by rememberSaveable(principalName) { mutableStateOf(principalName) }
    var principalNipInput by rememberSaveable { mutableStateOf("") }
    var customDocNumber by rememberSaveable { mutableStateOf("") }
    var showSignatoryForm by rememberSaveable { mutableStateOf(false) }
    var showPrintPreview by rememberSaveable { mutableStateOf(false) }

    var isExporting by remember { mutableStateOf(false) }
    var pendingSaveBytes by remember { mutableStateOf<ByteArray?>(null) }

    val effectivePrincipalName = principalNameInput.trim().ifBlank { principalName }
    val effectiveDocNumber = customDocNumber.trim().ifBlank { defaultDocNumber }

    val createDocumentLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("application/pdf"),
    ) { uri ->
        val bytes = pendingSaveBytes
        pendingSaveBytes = null
        if (uri != null && bytes != null) {
            scope.launch {
                val result = withContext(Dispatchers.IO) {
                    runCatching { MonthlyReportPdfGenerator.savePdfToUri(context, uri, bytes) }
                }
                result.fold(
                    onSuccess = {
                        onFeedback(context.getString(R.string.pdf_export_saved_msg, report.monthLabel))
                    },
                    onFailure = { err ->
                        onFeedback(
                            context.getString(
                                R.string.pdf_export_error_msg,
                                err.localizedMessage ?: "Penyimpanan dibatalkan",
                            ),
                        )
                    },
                )
            }
        }
    }

    val headerGradient = Brush.horizontalGradient(
        colors = listOf(
            MaterialTheme.colorScheme.primary,
            MaterialTheme.colorScheme.secondary,
        ),
    )

    Surface(
        shape = RoundedCornerShape(22.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.2.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.25f)),
        tonalElevation = 2.dp,
        modifier = modifier
            .fillMaxWidth()
            .testTag("dash_monthly_pdf_export_card"),
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            // Executive Navy/Teal Ribbon Header
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(headerGradient)
                    .padding(horizontal = 16.dp, vertical = 14.dp),
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Surface(
                            shape = RoundedCornerShape(99.dp),
                            color = MaterialTheme.colorScheme.tertiary,
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.PictureAsPdf,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onTertiary,
                                    modifier = Modifier.size(14.dp),
                                )
                                Text(
                                    text = stringResource(R.string.pdf_export_badge),
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = MaterialTheme.colorScheme.onTertiary,
                                )
                            }
                        }

                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = Color.White.copy(alpha = 0.14f),
                            border = BorderStroke(1.dp, Color.White.copy(alpha = 0.25f)),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Print,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.tertiary,
                                    modifier = Modifier.size(13.dp),
                                )
                                Text(
                                    text = effectiveDocNumber,
                                    style = MaterialTheme.typography.labelSmall.copy(
                                        fontFamily = FontFamily.Monospace,
                                        fontSize = 10.sp,
                                    ),
                                    color = Color.White,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                    }

                    Text(
                        text = stringResource(R.string.pdf_export_title),
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color.White,
                    )
                    Text(
                        text = stringResource(R.string.pdf_export_desc),
                        style = MaterialTheme.typography.bodySmall,
                        color = Color.White.copy(alpha = 0.88f),
                    )
                }
            }

            // Gold hairline accent under header
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(2.5.dp)
                    .background(MaterialTheme.colorScheme.tertiary),
            )

            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                // Month selector
                Text(
                    text = stringResource(R.string.pdf_export_period_label),
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface,
                )

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    monthOptions.forEach { option ->
                        FilterChip(
                            selected = selectedMonthKey == option.monthKey,
                            onClick = { selectedMonthKey = option.monthKey },
                            label = {
                                Text(
                                    text = option.label,
                                    style = MaterialTheme.typography.labelSmall,
                                )
                            },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = MaterialTheme.colorScheme.primary,
                                selectedLabelColor = MaterialTheme.colorScheme.onPrimary,
                            ),
                            modifier = Modifier.testTag("pdf_month_${option.monthKey}"),
                        )
                    }
                }

                // Monthly KPI Strip with Colored Left Accents
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    AccentMonthlyStatTile(
                        label = "Total",
                        value = report.total.toString(),
                        accent = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.weight(1f),
                    )
                    AccentMonthlyStatTile(
                        label = "Terkirim",
                        value = report.terkirim.toString(),
                        accent = MaterialTheme.colorScheme.tertiary,
                        modifier = Modifier.weight(1f),
                    )
                    AccentMonthlyStatTile(
                        label = "Diproses",
                        value = report.diproses.toString(),
                        accent = MaterialTheme.colorScheme.secondary,
                        modifier = Modifier.weight(1f),
                    )
                    AccentMonthlyStatTile(
                        label = "Selesai",
                        value = "${report.selesai} (${report.completionRate}%)",
                        accent = Color(0xFF047857),
                        modifier = Modifier.weight(1.25f),
                    )
                }

                // Interactive Controls: Print Preview & Signatory Settings
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    FilterChip(
                        selected = showPrintPreview,
                        onClick = { showPrintPreview = !showPrintPreview },
                        leadingIcon = {
                            Icon(
                                imageVector = if (showPrintPreview) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp),
                            )
                        },
                        label = {
                            Text(
                                text = stringResource(
                                    if (showPrintPreview) R.string.pdf_export_preview_hide else R.string.pdf_export_preview_show,
                                ),
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                            )
                        },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = MaterialTheme.colorScheme.secondary,
                            selectedLabelColor = MaterialTheme.colorScheme.onSecondary,
                            selectedLeadingIconColor = MaterialTheme.colorScheme.onSecondary,
                        ),
                        modifier = Modifier.testTag("dash_pdf_toggle_preview_chip"),
                    )

                    FilterChip(
                        selected = showSignatoryForm,
                        onClick = { showSignatoryForm = !showSignatoryForm },
                        leadingIcon = {
                            Icon(
                                imageVector = Icons.Rounded.Tune,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp),
                            )
                        },
                        trailingIcon = {
                            Icon(
                                imageVector = if (showSignatoryForm) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp),
                            )
                        },
                        label = {
                            Text(
                                text = stringResource(R.string.pdf_export_signatory_toggle),
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                            )
                        },
                        modifier = Modifier.testTag("dash_pdf_toggle_signatory_chip"),
                    )
                }

                // Collapsible Signatory & Document Number Inputs
                AnimatedVisibility(visible = showSignatoryForm) {
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.4f)),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            OutlinedTextField(
                                value = principalNameInput,
                                onValueChange = { principalNameInput = it },
                                label = { Text(stringResource(R.string.pdf_export_principal_name_label)) },
                                singleLine = true,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("dash_pdf_principal_name_input"),
                            )
                            OutlinedTextField(
                                value = principalNipInput,
                                onValueChange = { principalNipInput = it },
                                label = { Text(stringResource(R.string.pdf_export_principal_nip_label)) },
                                placeholder = { Text("19780512 200502 2 004") },
                                singleLine = true,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("dash_pdf_principal_nip_input"),
                            )
                            OutlinedTextField(
                                value = customDocNumber,
                                onValueChange = { customDocNumber = it },
                                label = { Text(stringResource(R.string.pdf_export_custom_doc_label)) },
                                placeholder = { Text(defaultDocNumber) },
                                singleLine = true,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("dash_pdf_doc_number_input"),
                            )
                        }
                    }
                }

                // Collapsible A4 Print Table Preview Sheet
                AnimatedVisibility(visible = showPrintPreview) {
                    PrintTablePreviewSheet(
                        report = report,
                        documentNumber = effectiveDocNumber,
                    )
                }

                // Primary Save & Share PDF Actions
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Button(
                        enabled = !isExporting,
                        onClick = {
                            isExporting = true
                            scope.launch {
                                val result = withContext(Dispatchers.Default) {
                                    runCatching {
                                        MonthlyReportPdfGenerator.generatePdfBytes(
                                            report = report,
                                            principalName = effectivePrincipalName,
                                            principalNip = principalNipInput.trim(),
                                            documentNumber = effectiveDocNumber,
                                            roleLabel = roleLabel,
                                        )
                                    }
                                }
                                isExporting = false
                                result.fold(
                                    onSuccess = { bytes ->
                                        pendingSaveBytes = bytes
                                        createDocumentLauncher.launch(
                                            MonthlyReportPdfGenerator.buildPdfFileName(report.monthKey),
                                        )
                                    },
                                    onFailure = { err ->
                                        onFeedback(
                                            context.getString(
                                                R.string.pdf_export_error_msg,
                                                err.localizedMessage ?: "Gagal menyusun PDF",
                                            ),
                                        )
                                    },
                                )
                            }
                        },
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier
                            .weight(1f)
                            .testTag("dash_save_monthly_pdf_btn"),
                    ) {
                        if (isExporting) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(16.dp),
                                strokeWidth = 2.dp,
                                color = MaterialTheme.colorScheme.onPrimary,
                            )
                        } else {
                            Icon(
                                imageVector = Icons.Rounded.Download,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp),
                            )
                        }
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = stringResource(R.string.pdf_export_save_button),
                            maxLines = 1,
                        )
                    }

                    OutlinedButton(
                        enabled = !isExporting,
                        onClick = {
                            isExporting = true
                            scope.launch {
                                val result = withContext(Dispatchers.Default) {
                                    runCatching {
                                        MonthlyReportPdfGenerator.generatePdfBytes(
                                            report = report,
                                            principalName = effectivePrincipalName,
                                            principalNip = principalNipInput.trim(),
                                            documentNumber = effectiveDocNumber,
                                            roleLabel = roleLabel,
                                        )
                                    }
                                }
                                isExporting = false
                                result.fold(
                                    onSuccess = { bytes ->
                                        runCatching {
                                            MonthlyReportPdfGenerator.sharePdf(
                                                context = context,
                                                pdfBytes = bytes,
                                                fileName = MonthlyReportPdfGenerator.buildPdfFileName(report.monthKey),
                                            )
                                        }.fold(
                                            onSuccess = {
                                                onFeedback(
                                                    context.getString(
                                                        R.string.pdf_export_shared_msg,
                                                        report.monthLabel,
                                                    ),
                                                )
                                            },
                                            onFailure = { err ->
                                                onFeedback(
                                                    context.getString(
                                                        R.string.pdf_export_error_msg,
                                                        err.localizedMessage ?: "Gagal membagikan PDF",
                                                    ),
                                                )
                                            },
                                        )
                                    },
                                    onFailure = { err ->
                                        onFeedback(
                                            context.getString(
                                                R.string.pdf_export_error_msg,
                                                err.localizedMessage ?: "Gagal menyusun PDF",
                                            ),
                                        )
                                    },
                                )
                            }
                        },
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier
                            .weight(1f)
                            .testTag("dash_share_monthly_pdf_btn"),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Share,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp),
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = stringResource(R.string.pdf_export_share_button),
                            maxLines = 1,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun AccentMonthlyStatTile(
    label: String,
    value: String,
    accent: Color,
    modifier: Modifier = Modifier,
) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
        border = BorderStroke(1.dp, accent.copy(alpha = 0.25f)),
        modifier = modifier.height(IntrinsicSize.Min),
    ) {
        Row(modifier = Modifier.fillMaxWidth()) {
            Box(
                modifier = Modifier
                    .width(3.5.dp)
                    .fillMaxHeight()
                    .background(accent),
            )
            Column(
                modifier = Modifier.padding(horizontal = 8.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                Text(
                    text = value,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.ExtraBold,
                    color = accent,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                )
            }
        }
    }
}

@Composable
private fun PrintTablePreviewSheet(
    report: MonthlySchoolReport,
    documentNumber: String,
) {
    val navy = MaterialTheme.colorScheme.primary
    val borderCol = MaterialTheme.colorScheme.outline.copy(alpha = 0.45f)
    val altRowBg = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.35f)
    val shortDateFmt = remember { SimpleDateFormat("dd/MM/yy", Locale.US) }

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.2.dp, navy.copy(alpha = 0.35f)),
        shadowElevation = 1.dp,
        modifier = Modifier
            .fillMaxWidth()
            .testTag("dash_pdf_print_preview_sheet"),
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            // Mini Kop Surat preview
            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.TableChart,
                        contentDescription = null,
                        tint = navy,
                        modifier = Modifier.size(14.dp),
                    )
                    Text(
                        text = stringResource(R.string.pdf_export_preview_title, report.monthLabel),
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.ExtraBold,
                        color = navy,
                    )
                }
                Text(
                    text = "UPTD SPF SDN Unggulan Mongisidi 1 · No: $documentNumber",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                )
            }
            HorizontalDivider(thickness = 1.5.dp, color = navy)

            // Table 1: Kategori
            Text(
                text = "1. Rekapitulasi Kategori",
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.ExtraBold,
                color = navy,
            )
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .border(1.dp, borderCol, RoundedCornerShape(10.dp)),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(navy)
                        .padding(horizontal = 8.dp, vertical = 6.dp),
                ) {
                    Text("No", color = Color.White, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, modifier = Modifier.width(24.dp))
                    Text("Kategori", color = Color.White, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                    Text("Jml", color = Color.White, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, textAlign = TextAlign.End, modifier = Modifier.width(34.dp))
                    Text("Porsi", color = Color.White, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, textAlign = TextAlign.End, modifier = Modifier.width(42.dp))
                }
                if (report.categoryBreakdown.isEmpty()) {
                    Text(
                        text = "NIHIL — Belum ada pengaduan pada periode ${report.monthLabel}.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(10.dp),
                    )
                } else {
                    report.categoryBreakdown.forEachIndexed { idx, cat ->
                        HorizontalDivider(color = borderCol, thickness = 0.6.dp)
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(if (idx % 2 == 1) altRowBg else Color.Transparent)
                                .padding(horizontal = 8.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("${idx + 1}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.width(24.dp))
                            Text(cat.category, style = MaterialTheme.typography.labelSmall, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                            Text("${cat.count}", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = navy, textAlign = TextAlign.End, modifier = Modifier.width(34.dp))
                            Text("${cat.percentage}%", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.secondary, textAlign = TextAlign.End, modifier = Modifier.width(42.dp))
                        }
                    }
                    HorizontalDivider(color = navy, thickness = 1.dp)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.7f))
                            .padding(horizontal = 8.dp, vertical = 6.dp),
                    ) {
                        Text("TOTAL KESELURUHAN", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.ExtraBold, color = navy, modifier = Modifier.weight(1f))
                        Text("${report.total}", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.ExtraBold, color = navy, textAlign = TextAlign.End, modifier = Modifier.width(34.dp))
                        Text("100%", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.ExtraBold, color = navy, textAlign = TextAlign.End, modifier = Modifier.width(42.dp))
                    }
                }
            }

            // Table 2: Distribusi Mingguan
            Text(
                text = "2. Distribusi Mingguan",
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.ExtraBold,
                color = navy,
            )
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .border(1.dp, borderCol, RoundedCornerShape(10.dp)),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(navy)
                        .padding(horizontal = 8.dp, vertical = 6.dp),
                ) {
                    Text("Minggu", color = Color.White, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                    Text("Masuk", color = Color.White, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, textAlign = TextAlign.End, modifier = Modifier.width(44.dp))
                    Text("Selesai", color = Color.White, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, textAlign = TextAlign.End, modifier = Modifier.width(48.dp))
                    Text("Rasio", color = Color.White, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, textAlign = TextAlign.End, modifier = Modifier.width(42.dp))
                }
                report.weeklyBreakdown.forEachIndexed { idx, wk ->
                    val ratio = if (wk.total > 0) "${((wk.completed * 100f) / wk.total).toInt()}%" else "—"
                    HorizontalDivider(color = borderCol, thickness = 0.6.dp)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(if (idx % 2 == 1) altRowBg else Color.Transparent)
                            .padding(horizontal = 8.dp, vertical = 5.dp),
                    ) {
                        Text("${wk.weekName} (${wk.dateRange.replace("Tanggal ", "Tgl ")})", style = MaterialTheme.typography.labelSmall, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                        Text("${wk.total}", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = navy, textAlign = TextAlign.End, modifier = Modifier.width(44.dp))
                        Text("${wk.completed}", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = Color(0xFF047857), textAlign = TextAlign.End, modifier = Modifier.width(48.dp))
                        Text(ratio, style = MaterialTheme.typography.labelSmall, textAlign = TextAlign.End, modifier = Modifier.width(42.dp))
                    }
                }
                HorizontalDivider(color = navy, thickness = 1.dp)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.7f))
                        .padding(horizontal = 8.dp, vertical = 6.dp),
                ) {
                    Text("TOTAL BULANAN", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.ExtraBold, color = navy, modifier = Modifier.weight(1f))
                    Text("${report.total}", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.ExtraBold, color = navy, textAlign = TextAlign.End, modifier = Modifier.width(44.dp))
                    Text("${report.selesai}", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.ExtraBold, color = Color(0xFF047857), textAlign = TextAlign.End, modifier = Modifier.width(48.dp))
                    Text("${report.completionRate}%", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.ExtraBold, color = navy, textAlign = TextAlign.End, modifier = Modifier.width(42.dp))
                }
            }

            // Table 3: Rincian Pengaduan (sample top 4 rows)
            if (report.complaints.isNotEmpty()) {
                Text(
                    text = "3. Rincian Pengaduan (${minOf(4, report.complaints.size)} dari ${report.complaints.size} baris)",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.ExtraBold,
                    color = navy,
                )
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .border(1.dp, borderCol, RoundedCornerShape(10.dp)),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(navy)
                            .padding(horizontal = 8.dp, vertical = 6.dp),
                    ) {
                        Text("Tiket & Tgl", color = Color.White, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, modifier = Modifier.width(86.dp))
                        Text("Kategori & Lokasi", color = Color.White, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                        Text("Status", color = Color.White, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, modifier = Modifier.width(66.dp))
                    }
                    report.complaints.take(4).forEachIndexed { idx, item ->
                        HorizontalDivider(color = borderCol, thickness = 0.6.dp)
                        val dateLabel = item.createdAt?.toDate()?.let { shortDateFmt.format(it) } ?: "-"
                        val (statusLabel, badgeBg, badgeText) = when (item.status) {
                            MonsaFirestoreRepository.STATUS_COMPLETED -> Triple("Selesai", Color(0xFFECFDF5), Color(0xFF047857))
                            MonsaFirestoreRepository.STATUS_WAITING -> Triple("Terkirim", Color(0xFFFFFBEB), Color(0xFFB45309))
                            else -> Triple("Diproses", Color(0xFFECFEFF), Color(0xFF0E7490))
                        }
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(if (idx % 2 == 1) altRowBg else Color.Transparent)
                                .padding(horizontal = 8.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Column(modifier = Modifier.width(86.dp)) {
                                Text(
                                    text = item.ticketCode,
                                    style = MaterialTheme.typography.labelSmall.copy(fontFamily = FontFamily.Monospace, fontSize = 10.sp),
                                    fontWeight = FontWeight.Bold,
                                    color = navy,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = dateLabel,
                                    style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp),
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = item.category,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = item.locationDetail.ifBlank { "-" },
                                    style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp),
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                            Surface(
                                shape = RoundedCornerShape(99.dp),
                                color = badgeBg,
                                border = BorderStroke(0.8.dp, badgeText.copy(alpha = 0.45f)),
                                modifier = Modifier.width(66.dp),
                            ) {
                                Text(
                                    text = statusLabel,
                                    style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp),
                                    fontWeight = FontWeight.ExtraBold,
                                    color = badgeText,
                                    textAlign = TextAlign.Center,
                                    modifier = Modifier.padding(horizontal = 4.dp, vertical = 3.dp),
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
