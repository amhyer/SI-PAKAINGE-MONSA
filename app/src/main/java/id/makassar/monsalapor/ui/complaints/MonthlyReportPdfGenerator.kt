package id.makassar.monsalapor.ui.complaints

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.net.Uri
import androidx.core.content.FileProvider
import id.makassar.monsalapor.R
import id.makassar.monsalapor.data.CloudComplaint
import id.makassar.monsalapor.data.MonsaFirestoreRepository
import java.io.ByteArrayOutputStream
import java.io.File
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

data class MonthlyMonthOption(
    val monthKey: String,
    val label: String,
)

data class MonthlyCategorySummary(
    val category: String,
    val count: Int,
    val percentage: Int,
)

data class MonthlyWeekSummary(
    val label: String,
    val weekName: String,
    val dateRange: String,
    val total: Int,
    val completed: Int,
)

data class MonthlySchoolReport(
    val monthKey: String,
    val monthLabel: String,
    val previousMonthLabel: String,
    val total: Int,
    val terkirim: Int,
    val diproses: Int,
    val selesai: Int,
    val completionRate: Int,
    val darurat: Int,
    val rentan: Int,
    val anonymous: Int,
    val respondedCount: Int,
    val responseRate: Int,
    val previousMonthTotal: Int,
    val deltaFromPreviousMonth: Int,
    val categoryBreakdown: List<MonthlyCategorySummary>,
    val weeklyBreakdown: List<MonthlyWeekSummary>,
    val complaints: List<CloudComplaint>,
)

object MonthlyReportPdfGenerator {
    private val MONTH_NAMES_ID = listOf(
        "Januari", "Februari", "Maret", "April", "Mei", "Juni",
        "Juli", "Agustus", "September", "Oktober", "November", "Desember",
    )

    private val ROMAN_MONTHS = listOf(
        "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII",
    )

    private const val PAGE_WIDTH = 595 // A4 width in PostScript points (72 dpi)
    private const val PAGE_HEIGHT = 842 // A4 height in PostScript points
    private const val MARGIN_X = 34f
    private const val CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2
    private const val BOTTOM_LIMIT = PAGE_HEIGHT - 50f

    fun currentMonthKey(now: Date = Date()): String = toMonthKey(now)

    fun toMonthKey(date: Date): String {
        val cal = Calendar.getInstance().apply { time = date }
        val year = cal.get(Calendar.YEAR)
        val month = cal.get(Calendar.MONTH) + 1
        return String.format(Locale.US, "%04d-%02d", year, month)
    }

    fun formatMonthLabel(monthKey: String): String {
        val parts = monthKey.split("-")
        if (parts.size != 2) return monthKey
        val year = parts[0].toIntOrNull() ?: return monthKey
        val monthIdx = (parts[1].toIntOrNull() ?: return monthKey) - 1
        val monthName = MONTH_NAMES_ID.getOrNull(monthIdx) ?: parts[1]
        return "$monthName $year"
    }

    fun buildDefaultDocumentNumber(monthKey: String): String {
        val parts = monthKey.split("-")
        if (parts.size != 2) return "421.2 / MONSA / LAP-BLN"
        val year = parts[0]
        val monthIdx = (parts[1].toIntOrNull() ?: 1) - 1
        val roman = ROMAN_MONTHS.getOrNull(monthIdx) ?: parts[1]
        return "421.2 / MONSA / $roman / $year"
    }

    fun previousMonthKey(monthKey: String): String {
        val parts = monthKey.split("-")
        if (parts.size != 2) return monthKey
        val year = parts[0].toIntOrNull() ?: return monthKey
        val monthIdx = (parts[1].toIntOrNull() ?: return monthKey) - 1
        val cal = Calendar.getInstance().apply {
            set(Calendar.YEAR, year)
            set(Calendar.MONTH, monthIdx)
            set(Calendar.DAY_OF_MONTH, 1)
            add(Calendar.MONTH, -1)
        }
        return toMonthKey(cal.time)
    }

    fun availableMonthOptions(
        complaints: List<CloudComplaint>,
        now: Date = Date(),
        minMonths: Int = 6,
    ): List<MonthlyMonthOption> {
        val keys = linkedSetOf<String>()
        val cal = Calendar.getInstance().apply { time = now }
        for (offset in 0 until minMonths) {
            val copy = (cal.clone() as Calendar).apply {
                set(Calendar.DAY_OF_MONTH, 1)
                add(Calendar.MONTH, -offset)
            }
            keys.add(toMonthKey(copy.time))
        }
        complaints.forEach { complaint ->
            complaint.createdAt?.toDate()?.let { keys.add(toMonthKey(it)) }
        }
        return keys.sortedDescending().map { key ->
            MonthlyMonthOption(monthKey = key, label = formatMonthLabel(key))
        }
    }

    fun computeMonthlyReport(
        complaints: List<CloudComplaint>,
        monthKey: String,
        now: Date = Date(),
    ): MonthlySchoolReport {
        val prevKey = previousMonthKey(monthKey)
        val parts = monthKey.split("-")
        val calNow = Calendar.getInstance().apply { time = now }
        val year = parts.getOrNull(0)?.toIntOrNull() ?: calNow.get(Calendar.YEAR)
        val monthIdx = (parts.getOrNull(1)?.toIntOrNull()?.minus(1)) ?: calNow.get(Calendar.MONTH)
        val monthCal = Calendar.getInstance().apply {
            set(Calendar.YEAR, year)
            set(Calendar.MONTH, monthIdx)
            set(Calendar.DAY_OF_MONTH, 1)
        }
        val daysInMonth = monthCal.getActualMaximum(Calendar.DAY_OF_MONTH)

        val monthlyItems = mutableListOf<CloudComplaint>()
        var previousMonthTotal = 0

        for (item in complaints) {
            val itemDate = item.createdAt?.toDate() ?: continue
            val itemMonth = toMonthKey(itemDate)
            when (itemMonth) {
                monthKey -> monthlyItems.add(item)
                prevKey -> previousMonthTotal++
            }
        }

        monthlyItems.sortByDescending { it.createdAt?.toDate()?.time ?: 0L }

        var terkirim = 0
        var diproses = 0
        var selesai = 0
        var darurat = 0
        var rentan = 0
        var anonymous = 0
        var responded = 0

        val categoryMap = linkedMapOf<String, Int>()
        val weekCount = if (daysInMonth > 28) 5 else 4
        val weekTotals = IntArray(weekCount)
        val weekDone = IntArray(weekCount)

        for (item in monthlyItems) {
            when (item.status) {
                MonsaFirestoreRepository.STATUS_WAITING -> terkirim++
                MonsaFirestoreRepository.STATUS_COMPLETED -> selesai++
                else -> diproses++
            }
            if (item.urgency.contains("Darurat", ignoreCase = true)) darurat++
            if (item.priorityRentan) rentan++
            if (item.anonymousReport) anonymous++
            if (!item.staffResponse.isNullOrBlank()) responded++

            val cat = item.category.trim().ifBlank { "Lainnya" }
            categoryMap[cat] = (categoryMap[cat] ?: 0) + 1

            val itemDate = item.createdAt?.toDate()
            if (itemDate != null) {
                val c = Calendar.getInstance().apply { time = itemDate }
                val day = c.get(Calendar.DAY_OF_MONTH)
                val bucket = ((day - 1) / 7).coerceIn(0, weekCount - 1)
                weekTotals[bucket]++
                if (item.status == MonsaFirestoreRepository.STATUS_COMPLETED) {
                    weekDone[bucket]++
                }
            }
        }

        val total = monthlyItems.size
        val completionRate = if (total > 0) ((selesai * 100f) / total).toInt() else 0
        val responseRate = if (total > 0) ((responded * 100f) / total).toInt() else 0

        val categories = categoryMap.entries
            .sortedByDescending { it.value }
            .map { (category, count) ->
                MonthlyCategorySummary(
                    category = category,
                    count = count,
                    percentage = if (total > 0) ((count * 100f) / total).toInt() else 0,
                )
            }

        val weekDefs = listOf(
            Triple("Minggu 1 (1–7)", "Minggu ke-1", "Tanggal 1 – 7"),
            Triple("Minggu 2 (8–14)", "Minggu ke-2", "Tanggal 8 – 14"),
            Triple("Minggu 3 (15–21)", "Minggu ke-3", "Tanggal 15 – 21"),
            Triple("Minggu 4 (22–28)", "Minggu ke-4", "Tanggal 22 – 28"),
            Triple("Minggu 5 (29–$daysInMonth)", "Minggu ke-5", "Tanggal 29 – $daysInMonth"),
        )
        val weeklyBreakdown = (0 until weekCount).map { idx ->
            val (label, weekName, range) = weekDefs[idx]
            MonthlyWeekSummary(
                label = label,
                weekName = weekName,
                dateRange = range,
                total = weekTotals[idx],
                completed = weekDone[idx],
            )
        }

        return MonthlySchoolReport(
            monthKey = monthKey,
            monthLabel = formatMonthLabel(monthKey),
            previousMonthLabel = formatMonthLabel(prevKey),
            total = total,
            terkirim = terkirim,
            diproses = diproses,
            selesai = selesai,
            completionRate = completionRate,
            darurat = darurat,
            rentan = rentan,
            anonymous = anonymous,
            respondedCount = responded,
            responseRate = responseRate,
            previousMonthTotal = previousMonthTotal,
            deltaFromPreviousMonth = total - previousMonthTotal,
            categoryBreakdown = categories,
            weeklyBreakdown = weeklyBreakdown,
            complaints = monthlyItems,
        )
    }

    fun buildPdfFileName(monthKey: String): String {
        val safeKey = monthKey.replace(Regex("[^0-9A-Za-z_-]"), "_")
        return "Laporan_Statistik_Pengaduan_Bulanan_SDN_Mongisidi1_$safeKey.pdf"
    }

    fun generatePdfBytes(
        report: MonthlySchoolReport,
        principalName: String,
        roleLabel: String,
        principalNip: String = "",
        documentNumber: String = "",
        now: Date = Date(),
    ): ByteArray {
        val document = PdfDocument()
        val navy = Color.rgb(11, 45, 82)
        val teal = Color.rgb(14, 116, 144)
        val gold = Color.rgb(217, 155, 22)
        val slateDark = Color.rgb(30, 41, 59)
        val slateMuted = Color.rgb(100, 116, 139)
        val emerald = Color.rgb(4, 120, 87)
        val emeraldBg = Color.rgb(236, 253, 245)
        val amber = Color.rgb(180, 83, 9)
        val amberBg = Color.rgb(255, 251, 235)
        val cyanBg = Color.rgb(236, 254, 255)
        val rose = Color.rgb(190, 18, 60)
        val borderColor = Color.rgb(203, 213, 225)
        val gridDark = Color.rgb(148, 163, 184)
        val lightBg = Color.rgb(248, 250, 252)
        val summaryBg = Color.rgb(241, 245, 249)

        val effectiveDocNumber = documentNumber.trim().ifBlank {
            buildDefaultDocumentNumber(report.monthKey)
        }

        val boldPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            color = navy
        }
        val normalPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
            color = slateDark
        }
        val italicPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.ITALIC)
            color = slateMuted
        }
        val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
        val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 0.7f
            color = borderColor
        }

        var pageNumber = 1
        var currentPage = document.startPage(
            PdfDocument.PageInfo.Builder(PAGE_WIDTH, PAGE_HEIGHT, pageNumber).create(),
        )
        var canvas = currentPage.canvas
        var y = 28f

        fun drawFooter(pageIdx: Int) {
            strokePaint.color = navy
            strokePaint.strokeWidth = 0.8f
            canvas.drawLine(MARGIN_X, PAGE_HEIGHT - 36f, PAGE_WIDTH - MARGIN_X, PAGE_HEIGHT - 36f, strokePaint)
            strokePaint.color = gold
            strokePaint.strokeWidth = 0.5f
            canvas.drawLine(MARGIN_X, PAGE_HEIGHT - 34f, PAGE_WIDTH - MARGIN_X, PAGE_HEIGHT - 34f, strokePaint)

            normalPaint.textSize = 7.6f
            normalPaint.color = slateMuted
            normalPaint.textAlign = Paint.Align.LEFT
            canvas.drawText(
                "SI-PAKAINGE MONSA · UPTD SPF SDN Unggulan Mongisidi 1 Makassar · No. $effectiveDocNumber",
                MARGIN_X,
                PAGE_HEIGHT - 21f,
                normalPaint,
            )
            boldPaint.textSize = 7.8f
            boldPaint.color = navy
            boldPaint.textAlign = Paint.Align.RIGHT
            canvas.drawText(
                "Halaman $pageIdx",
                PAGE_WIDTH - MARGIN_X,
                PAGE_HEIGHT - 21f,
                boldPaint,
            )
            boldPaint.textAlign = Paint.Align.LEFT
        }

        fun ensureSpace(neededHeight: Float, onNewPage: (() -> Unit)? = null) {
            if (y + neededHeight > BOTTOM_LIMIT) {
                drawFooter(pageNumber)
                document.finishPage(currentPage)
                pageNumber++
                currentPage = document.startPage(
                    PdfDocument.PageInfo.Builder(PAGE_WIDTH, PAGE_HEIGHT, pageNumber).create(),
                )
                canvas = currentPage.canvas
                y = 36f
                onNewPage?.invoke()
            }
        }

        fun drawSectionHeading(title: String) {
            fillPaint.color = navy
            canvas.drawRoundRect(RectF(MARGIN_X, y - 9f, MARGIN_X + 3.5f, y + 3f), 1.5f, 1.5f, fillPaint)
            boldPaint.textSize = 10.2f
            boldPaint.color = navy
            boldPaint.textAlign = Paint.Align.LEFT
            canvas.drawText(title, MARGIN_X + 9f, y, boldPaint)
            y += 10f
        }

        // --- KOP SURAT RESMI + VECTOR CREST ---
        fillPaint.color = navy
        canvas.drawRect(MARGIN_X, y - 6f, PAGE_WIDTH - MARGIN_X, y - 1.5f, fillPaint)
        fillPaint.color = gold
        canvas.drawRect(MARGIN_X, y - 1.5f, PAGE_WIDTH - MARGIN_X, y + 0.5f, fillPaint)
        y += 10f

        // Left official school emblem crest (vector badge)
        val crestCx = MARGIN_X + 24f
        val crestCy = y + 20f
        fillPaint.color = navy
        canvas.drawCircle(crestCx, crestCy, 21f, fillPaint)
        strokePaint.color = gold
        strokePaint.strokeWidth = 1.6f
        canvas.drawCircle(crestCx, crestCy, 18.2f, strokePaint)
        boldPaint.textAlign = Paint.Align.CENTER
        boldPaint.color = gold
        boldPaint.textSize = 6.2f
        canvas.drawText("SDN", crestCx, crestCy - 4.5f, boldPaint)
        boldPaint.color = Color.WHITE
        boldPaint.textSize = 7.4f
        canvas.drawText("MONSA", crestCx, crestCy + 3.5f, boldPaint)
        boldPaint.color = gold
        boldPaint.textSize = 6.8f
        canvas.drawText("1", crestCx, crestCy + 11.5f, boldPaint)

        val headerCenterX = (MARGIN_X + 48f + PAGE_WIDTH - MARGIN_X) / 2f
        boldPaint.textAlign = Paint.Align.CENTER
        boldPaint.color = navy
        boldPaint.textSize = 10.5f
        canvas.drawText("PEMERINTAH KOTA MAKASSAR", headerCenterX, y + 6f, boldPaint)
        boldPaint.textSize = 11.5f
        canvas.drawText("DINAS PENDIDIKAN", headerCenterX, y + 19f, boldPaint)
        boldPaint.textSize = 12.8f
        canvas.drawText("UPTD SPF SD NEGERI UNGGULAN MONGISIDI 1", headerCenterX, y + 33f, boldPaint)

        normalPaint.textAlign = Paint.Align.CENTER
        normalPaint.color = slateMuted
        normalPaint.textSize = 8f
        canvas.drawText(
            "Jl. R.W. Monginsidi No. 13, Maricaya Baru, Kec. Makassar, Kota Makassar 90142  |  NPSN: 40313912",
            headerCenterX,
            y + 45f,
            normalPaint,
        )
        y += 53f

        // Official double rule
        strokePaint.color = navy
        strokePaint.strokeWidth = 2.0f
        canvas.drawLine(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y, strokePaint)
        strokePaint.strokeWidth = 0.7f
        canvas.drawLine(MARGIN_X, y + 3.2f, PAGE_WIDTH - MARGIN_X, y + 3.2f, strokePaint)
        y += 18f

        // --- JUDUL DOKUMEN ---
        boldPaint.textAlign = Paint.Align.CENTER
        boldPaint.textSize = 12f
        boldPaint.color = navy
        canvas.drawText("LAPORAN RINGKASAN STATISTIK PENGADUAN BULANAN", PAGE_WIDTH / 2f, y, boldPaint)
        y += 13f
        normalPaint.textAlign = Paint.Align.CENTER
        normalPaint.textSize = 9f
        normalPaint.color = teal
        canvas.drawText(
            "Periode: ${report.monthLabel}  |  Nomor: $effectiveDocNumber  |  SI-PAKAINGE MONSA",
            PAGE_WIDTH / 2f,
            y,
            normalPaint,
        )
        y += 14f

        boldPaint.textAlign = Paint.Align.LEFT
        normalPaint.textAlign = Paint.Align.LEFT

        // --- TABEL METADATA DOKUMEN (2 KOLOM BERGARIS RAPI) ---
        val longDateFmt = formatIndonesianLongDate(now)
        val authorText = if (principalName.isNotBlank()) "$principalName ($roleLabel)" else roleLabel
        val metaRows = listOf(
            Pair("Tujuan Pelaporan" to "Dinas Pendidikan Kota Makassar", "Nomor Dokumen" to effectiveDocNumber),
            Pair("Periode Laporan" to "${report.monthLabel} (${report.monthKey})", "Tanggal Cetak" to longDateFmt),
            Pair("Unit Layanan" to "PEKPPP Aspek 05 & LAKSA+ Inklusif", "Disusun Oleh" to authorText),
        )
        val metaRowH = 17f
        val halfW = CONTENT_WIDTH / 2f
        val metaStartY = y
        val metaTotalH = metaRows.size * metaRowH

        fillPaint.color = lightBg
        canvas.drawRect(MARGIN_X, metaStartY, PAGE_WIDTH - MARGIN_X, metaStartY + metaTotalH, fillPaint)
        strokePaint.color = gridDark
        strokePaint.strokeWidth = 0.7f
        canvas.drawRect(MARGIN_X, metaStartY, PAGE_WIDTH - MARGIN_X, metaStartY + metaTotalH, strokePaint)
        canvas.drawLine(MARGIN_X + halfW, metaStartY, MARGIN_X + halfW, metaStartY + metaTotalH, strokePaint)

        metaRows.forEachIndexed { idx, (leftPair, rightPair) ->
            val rowY = metaStartY + idx * metaRowH
            if (idx > 0) {
                strokePaint.color = borderColor
                strokePaint.strokeWidth = 0.5f
                canvas.drawLine(MARGIN_X, rowY, PAGE_WIDTH - MARGIN_X, rowY, strokePaint)
            }
            boldPaint.textSize = 7.8f
            boldPaint.color = navy
            normalPaint.textSize = 7.8f
            normalPaint.color = slateDark

            canvas.drawText(leftPair.first, MARGIN_X + 7f, rowY + 11.5f, boldPaint)
            canvas.drawText(": ${truncate(leftPair.second, 31)}", MARGIN_X + 86f, rowY + 11.5f, normalPaint)

            canvas.drawText(rightPair.first, MARGIN_X + halfW + 7f, rowY + 11.5f, boldPaint)
            canvas.drawText(": ${truncate(rightPair.second, 31)}", MARGIN_X + halfW + 82f, rowY + 11.5f, normalPaint)
        }
        y = metaStartY + metaTotalH + 16f

        // --- BAGIAN 1: RINGKASAN EKSEKUTIF KPI ---
        drawSectionHeading("1. Ringkasan Eksekutif & Kinerja Penanganan Bulanan")

        val cardGap = 7f
        val cardW = (CONTENT_WIDTH - cardGap * 3) / 4f
        data class KpiBox(
            val title: String,
            val value: String,
            val sub: String,
            val bg: Int,
            val border: Int,
            val accent: Int,
        )
        val kpis = listOf(
            KpiBox("Total Pengaduan", report.total.toString(), "Bulan lalu: ${report.previousMonthTotal}", summaryBg, borderColor, navy),
            KpiBox("Terkirim", report.terkirim.toString(), "Menunggu verifikasi", amberBg, Color.rgb(245, 158, 11), amber),
            KpiBox("Diproses", report.diproses.toString(), "Piket / TPPK / Kepsek", cyanBg, teal, teal),
            KpiBox("Selesai", "${report.selesai} (${report.completionRate}%)", "Rasio penyelesaian", emeraldBg, emerald, emerald),
        )
        kpis.forEachIndexed { idx, box ->
            val left = MARGIN_X + idx * (cardW + cardGap)
            val rect = RectF(left, y, left + cardW, y + 50f)
            fillPaint.color = box.bg
            canvas.drawRoundRect(rect, 5f, 5f, fillPaint)
            strokePaint.color = box.border
            strokePaint.strokeWidth = 0.75f
            canvas.drawRoundRect(rect, 5f, 5f, strokePaint)

            // Left accent stripe
            fillPaint.color = box.accent
            canvas.drawRoundRect(RectF(left, y, left + 3.5f, y + 50f), 2f, 2f, fillPaint)

            boldPaint.textSize = 7.6f
            boldPaint.color = slateMuted
            canvas.drawText(box.title, left + 9f, y + 14f, boldPaint)

            boldPaint.textSize = 13.5f
            boldPaint.color = box.accent
            canvas.drawText(box.value, left + 9f, y + 32f, boldPaint)

            normalPaint.textSize = 7.2f
            normalPaint.color = slateMuted
            canvas.drawText(box.sub, left + 9f, y + 44f, normalPaint)
        }
        y += 58f

        // 5-Column Protection & Inclusion Indicator Table Strip
        val deltaSign = if (report.deltaFromPreviousMonth > 0) "+${report.deltaFromPreviousMonth}" else report.deltaFromPreviousMonth.toString()
        val indicators = listOf(
            Triple("Darurat Anak (TPPK)", report.darurat.toString(), if (report.darurat > 0) rose else navy),
            Triple("Kelompok Rentan", report.rentan.toString(), if (report.rentan > 0) amber else navy),
            Triple("Anonim (UU PDP)", report.anonymous.toString(), navy),
            Triple("Direspons Staf", "${report.respondedCount} (${report.responseRate}%)", emerald),
            Triple("vs ${truncate(report.previousMonthLabel, 11)}", "$deltaSign aduan", teal),
        )
        val indColW = CONTENT_WIDTH / indicators.size
        val indH = 31f
        fillPaint.color = Color.WHITE
        canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + indH, fillPaint)
        strokePaint.color = gridDark
        strokePaint.strokeWidth = 0.7f
        canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + indH, strokePaint)

        indicators.forEachIndexed { idx, (label, value, accent) ->
            val colLeft = MARGIN_X + idx * indColW
            if (idx > 0) {
                strokePaint.color = borderColor
                strokePaint.strokeWidth = 0.5f
                canvas.drawLine(colLeft, y, colLeft, y + indH, strokePaint)
            }
            val cx = colLeft + indColW / 2f
            normalPaint.textAlign = Paint.Align.CENTER
            normalPaint.textSize = 7.1f
            normalPaint.color = slateMuted
            canvas.drawText(label, cx, y + 11.5f, normalPaint)

            boldPaint.textAlign = Paint.Align.CENTER
            boldPaint.textSize = 9.2f
            boldPaint.color = accent
            canvas.drawText(value, cx, y + 24.5f, boldPaint)
        }
        normalPaint.textAlign = Paint.Align.LEFT
        boldPaint.textAlign = Paint.Align.LEFT
        y += indH + 18f

        // --- BAGIAN 2: TABEL REKAPITULASI KATEGORI (FULL GRID + TOTAL ROW) ---
        val catColWidths = floatArrayOf(28f, 275f, 56f, 54f, CONTENT_WIDTH - 28f - 275f - 56f - 54f)
        val catColX = FloatArray(catColWidths.size + 1)
        catColX[0] = MARGIN_X
        for (i in catColWidths.indices) catColX[i + 1] = catColX[i] + catColWidths[i]

        fun drawCategoryHeader() {
            val h = 21f
            fillPaint.color = navy
            canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + h, fillPaint)
            strokePaint.color = Color.argb(70, 255, 255, 255)
            strokePaint.strokeWidth = 0.5f
            for (i in 1 until catColWidths.size) {
                canvas.drawLine(catColX[i], y, catColX[i], y + h, strokePaint)
            }

            boldPaint.textSize = 8f
            boldPaint.color = Color.WHITE
            boldPaint.textAlign = Paint.Align.CENTER
            canvas.drawText("No", (catColX[0] + catColX[1]) / 2f, y + 13.5f, boldPaint)
            boldPaint.textAlign = Paint.Align.LEFT
            canvas.drawText("Kategori Pengaduan", catColX[1] + 7f, y + 13.5f, boldPaint)
            boldPaint.textAlign = Paint.Align.RIGHT
            canvas.drawText("Jumlah", catColX[3] - 7f, y + 13.5f, boldPaint)
            canvas.drawText("Porsi", catColX[4] - 7f, y + 13.5f, boldPaint)
            boldPaint.textAlign = Paint.Align.LEFT
            canvas.drawText("Proporsi Visual", catColX[4] + 7f, y + 13.5f, boldPaint)
            y += h
        }

        ensureSpace(72f)
        drawSectionHeading("2. Rekapitulasi Pengaduan Berdasarkan Kategori")
        drawCategoryHeader()

        if (report.categoryBreakdown.isEmpty()) {
            strokePaint.color = borderColor
            strokePaint.strokeWidth = 0.7f
            canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + 22f, strokePaint)
            italicPaint.textSize = 8.2f
            canvas.drawText(
                "NIHIL — Tidak ada pengaduan tercatat pada periode ${report.monthLabel}.",
                MARGIN_X + 10f,
                y + 14f,
                italicPaint,
            )
            y += 34f
        } else {
            report.categoryBreakdown.forEachIndexed { idx, row ->
                val catLines = wrapTextToWidth(normalPaint.apply { textSize = 8.2f }, row.category, catColWidths[1] - 14f, 2)
                val rowH = (catLines.size * 10.5f + 9.5f).coerceAtLeast(20f)
                ensureSpace(rowH) { drawCategoryHeader() }

                fillPaint.color = if (idx % 2 == 0) Color.WHITE else lightBg
                canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + rowH, fillPaint)
                strokePaint.color = borderColor
                strokePaint.strokeWidth = 0.6f
                canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + rowH, strokePaint)
                for (i in 1 until catColWidths.size) {
                    canvas.drawLine(catColX[i], y, catColX[i], y + rowH, strokePaint)
                }

                val midBaseline = y + rowH / 2f + 3f
                normalPaint.textSize = 8.2f
                normalPaint.color = slateMuted
                normalPaint.textAlign = Paint.Align.CENTER
                canvas.drawText("${idx + 1}", (catColX[0] + catColX[1]) / 2f, midBaseline, normalPaint)

                normalPaint.color = slateDark
                normalPaint.textAlign = Paint.Align.LEFT
                catLines.forEachIndexed { lineIdx, lineText ->
                    canvas.drawText(lineText, catColX[1] + 7f, y + 12.5f + lineIdx * 10.5f, normalPaint)
                }

                boldPaint.textSize = 8.2f
                boldPaint.color = navy
                boldPaint.textAlign = Paint.Align.RIGHT
                canvas.drawText(row.count.toString(), catColX[3] - 7f, midBaseline, boldPaint)
                boldPaint.color = teal
                canvas.drawText("${row.percentage}%", catColX[4] - 7f, midBaseline, boldPaint)
                boldPaint.textAlign = Paint.Align.LEFT

                // Proportional bar
                val barLeft = catColX[4] + 8f
                val barW = (catColWidths[4] - 16f).coerceAtLeast(24f)
                val barTop = y + rowH / 2f - 3.5f
                fillPaint.color = Color.rgb(226, 232, 240)
                canvas.drawRoundRect(RectF(barLeft, barTop, barLeft + barW, barTop + 7f), 3.5f, 3.5f, fillPaint)
                val fillW = (barW * (row.percentage / 100f)).coerceAtLeast(if (row.count > 0) 4f else 0f)
                if (fillW > 0f) {
                    fillPaint.color = teal
                    canvas.drawRoundRect(RectF(barLeft, barTop, barLeft + fillW, barTop + 7f), 3.5f, 3.5f, fillPaint)
                }

                y += rowH
            }

            // Bold TOTAL KESELURUHAN footer row
            val totH = 22f
            ensureSpace(totH)
            fillPaint.color = summaryBg
            canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + totH, fillPaint)
            strokePaint.color = navy
            strokePaint.strokeWidth = 1.0f
            canvas.drawLine(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y, strokePaint)
            strokePaint.color = gridDark
            strokePaint.strokeWidth = 0.7f
            canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + totH, strokePaint)
            canvas.drawLine(catColX[2], y, catColX[2], y + totH, strokePaint)
            canvas.drawLine(catColX[3], y, catColX[3], y + totH, strokePaint)
            canvas.drawLine(catColX[4], y, catColX[4], y + totH, strokePaint)

            boldPaint.textSize = 8.2f
            boldPaint.color = navy
            boldPaint.textAlign = Paint.Align.LEFT
            canvas.drawText("TOTAL KESELURUHAN", MARGIN_X + 8f, y + 14f, boldPaint)
            boldPaint.textAlign = Paint.Align.RIGHT
            canvas.drawText(report.total.toString(), catColX[3] - 7f, y + 14f, boldPaint)
            canvas.drawText("100%", catColX[4] - 7f, y + 14f, boldPaint)
            normalPaint.textSize = 7.6f
            normalPaint.color = slateMuted
            normalPaint.textAlign = Paint.Align.LEFT
            canvas.drawText("${report.categoryBreakdown.size} kategori aktif", catColX[4] + 8f, y + 14f, normalPaint)
            y += totH + 16f
        }

        // --- BAGIAN 3: TABEL DISTRIBUSI MINGGUAN (5 KOLOM BERGARIS + TOTAL BULANAN) ---
        val wkColWidths = floatArrayOf(112f, 128f, 92f, 92f, CONTENT_WIDTH - 112f - 128f - 92f - 92f)
        val wkColX = FloatArray(wkColWidths.size + 1)
        wkColX[0] = MARGIN_X
        for (i in wkColWidths.indices) wkColX[i + 1] = wkColX[i] + wkColWidths[i]

        ensureSpace(140f)
        drawSectionHeading("3. Distribusi Pengaduan Mingguan dalam Bulan")

        // Header
        val wkHdrH = 21f
        fillPaint.color = navy
        canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + wkHdrH, fillPaint)
        strokePaint.color = Color.argb(70, 255, 255, 255)
        strokePaint.strokeWidth = 0.5f
        for (i in 1 until wkColWidths.size) {
            canvas.drawLine(wkColX[i], y, wkColX[i], y + wkHdrH, strokePaint)
        }
        boldPaint.textSize = 8f
        boldPaint.color = Color.WHITE
        boldPaint.textAlign = Paint.Align.LEFT
        canvas.drawText("Periode Minggu", wkColX[0] + 7f, y + 13.5f, boldPaint)
        canvas.drawText("Rentang Tanggal", wkColX[1] + 7f, y + 13.5f, boldPaint)
        boldPaint.textAlign = Paint.Align.RIGHT
        canvas.drawText("Aduan Masuk", wkColX[3] - 7f, y + 13.5f, boldPaint)
        canvas.drawText("Selesai", wkColX[4] - 7f, y + 13.5f, boldPaint)
        canvas.drawText("Rasio Tuntas", wkColX[5] - 7f, y + 13.5f, boldPaint)
        boldPaint.textAlign = Paint.Align.LEFT
        y += wkHdrH

        report.weeklyBreakdown.forEachIndexed { idx, wk ->
            val rowH = 19f
            fillPaint.color = if (idx % 2 == 0) Color.WHITE else lightBg
            canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + rowH, fillPaint)
            strokePaint.color = borderColor
            strokePaint.strokeWidth = 0.6f
            canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + rowH, strokePaint)
            for (i in 1 until wkColWidths.size) {
                canvas.drawLine(wkColX[i], y, wkColX[i], y + rowH, strokePaint)
            }

            val wkRate = if (wk.total > 0) "${((wk.completed * 100f) / wk.total).toInt()}%" else "—"
            boldPaint.textSize = 8f
            boldPaint.color = navy
            boldPaint.textAlign = Paint.Align.LEFT
            canvas.drawText(wk.weekName, wkColX[0] + 7f, y + 12.5f, boldPaint)

            normalPaint.textSize = 8f
            normalPaint.color = slateDark
            normalPaint.textAlign = Paint.Align.LEFT
            canvas.drawText(wk.dateRange, wkColX[1] + 7f, y + 12.5f, normalPaint)

            boldPaint.textAlign = Paint.Align.RIGHT
            boldPaint.color = navy
            canvas.drawText(wk.total.toString(), wkColX[3] - 7f, y + 12.5f, boldPaint)
            boldPaint.color = emerald
            canvas.drawText(wk.completed.toString(), wkColX[4] - 7f, y + 12.5f, boldPaint)
            normalPaint.textAlign = Paint.Align.RIGHT
            normalPaint.color = slateDark
            canvas.drawText(wkRate, wkColX[5] - 7f, y + 12.5f, normalPaint)
            boldPaint.textAlign = Paint.Align.LEFT
            normalPaint.textAlign = Paint.Align.LEFT
            y += rowH
        }

        // Weekly TOTAL BULANAN footer row
        val wkTotH = 21f
        fillPaint.color = summaryBg
        canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + wkTotH, fillPaint)
        strokePaint.color = navy
        strokePaint.strokeWidth = 1.0f
        canvas.drawLine(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y, strokePaint)
        strokePaint.color = gridDark
        strokePaint.strokeWidth = 0.7f
        canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + wkTotH, strokePaint)
        canvas.drawLine(wkColX[2], y, wkColX[2], y + wkTotH, strokePaint)
        canvas.drawLine(wkColX[3], y, wkColX[3], y + wkTotH, strokePaint)
        canvas.drawLine(wkColX[4], y, wkColX[4], y + wkTotH, strokePaint)

        boldPaint.textSize = 8f
        boldPaint.color = navy
        boldPaint.textAlign = Paint.Align.LEFT
        canvas.drawText("TOTAL BULANAN (${report.monthLabel.uppercase(Locale.getDefault())})", wkColX[0] + 7f, y + 13.5f, boldPaint)
        boldPaint.textAlign = Paint.Align.RIGHT
        canvas.drawText(report.total.toString(), wkColX[3] - 7f, y + 13.5f, boldPaint)
        boldPaint.color = emerald
        canvas.drawText(report.selesai.toString(), wkColX[4] - 7f, y + 13.5f, boldPaint)
        boldPaint.color = navy
        canvas.drawText("${report.completionRate}%", wkColX[5] - 7f, y + 13.5f, boldPaint)
        boldPaint.textAlign = Paint.Align.LEFT
        y += wkTotH + 16f

        // --- BAGIAN 4: TABEL RINCIAN PENGADUAN (MULTI-LINE WRAPPING + STATUS PILLS) ---
        val detColWidths = floatArrayOf(24f, 48f, 76f, 152f, 74f, CONTENT_WIDTH - 24f - 48f - 76f - 152f - 74f)
        val detColX = FloatArray(detColWidths.size + 1)
        detColX[0] = MARGIN_X
        for (i in detColWidths.indices) detColX[i + 1] = detColX[i] + detColWidths[i]

        fun drawDetailTableHeader() {
            val h = 21f
            fillPaint.color = navy
            canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + h, fillPaint)
            strokePaint.color = Color.argb(70, 255, 255, 255)
            strokePaint.strokeWidth = 0.5f
            for (i in 1 until detColWidths.size) {
                canvas.drawLine(detColX[i], y, detColX[i], y + h, strokePaint)
            }
            boldPaint.textSize = 7.7f
            boldPaint.color = Color.WHITE
            boldPaint.textAlign = Paint.Align.CENTER
            canvas.drawText("No", (detColX[0] + detColX[1]) / 2f, y + 13.5f, boldPaint)
            canvas.drawText("Tgl", (detColX[1] + detColX[2]) / 2f, y + 13.5f, boldPaint)
            boldPaint.textAlign = Paint.Align.LEFT
            canvas.drawText("Kode Tiket", detColX[2] + 5f, y + 13.5f, boldPaint)
            canvas.drawText("Kategori & Lokasi", detColX[3] + 5f, y + 13.5f, boldPaint)
            boldPaint.textAlign = Paint.Align.CENTER
            canvas.drawText("Status", (detColX[4] + detColX[5]) / 2f, y + 13.5f, boldPaint)
            boldPaint.textAlign = Paint.Align.LEFT
            canvas.drawText("Tindak Lanjut / Unit", detColX[5] + 5f, y + 13.5f, boldPaint)
            y += h
        }

        ensureSpace(72f)
        drawSectionHeading("4. Daftar Rincian Pengaduan & Tindak Lanjut (${report.monthLabel})")
        drawDetailTableHeader()

        val shortDateFmt = SimpleDateFormat("dd/MM/yy", Locale.US)
        if (report.complaints.isEmpty()) {
            strokePaint.color = borderColor
            strokePaint.strokeWidth = 0.7f
            canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + 22f, strokePaint)
            italicPaint.textSize = 8.2f
            canvas.drawText(
                "NIHIL — Belum ada pengaduan yang masuk pada bulan ini.",
                MARGIN_X + 10f,
                y + 14f,
                italicPaint,
            )
            y += 28f
        } else {
            val cellFontSize = 7.4f
            val lineHeight = 9.8f

            report.complaints.forEachIndexed { idx, item ->
                val dateLabel = item.createdAt?.toDate()?.let { shortDateFmt.format(it) } ?: "-"
                val ticketText = item.ticketCode.ifBlank { "-" }
                val catText = item.category.trim().ifBlank { "Lainnya" }
                val locText = item.locationDetail.trim().ifBlank { "-" }
                val followUpRaw = item.staffResponse?.takeIf { it.isNotBlank() }
                    ?: "Unit: ${item.routedTo.orEmpty().ifBlank { "Tim Sekolah" }}"

                boldPaint.textSize = cellFontSize
                normalPaint.textSize = cellFontSize
                val ticketLines = wrapTextToWidth(boldPaint, ticketText, detColWidths[2] - 10f, 2)
                val catLines = wrapTextToWidth(boldPaint, catText, detColWidths[3] - 10f, 2)
                val locLines = wrapTextToWidth(normalPaint, "Lokasi: $locText", detColWidths[3] - 10f, 2)
                val followUpLines = wrapTextToWidth(normalPaint, followUpRaw, detColWidths[5] - 10f, 4)

                val maxLines = maxOf(
                    ticketLines.size,
                    catLines.size + locLines.size,
                    followUpLines.size,
                    2,
                )
                val rowH = (maxLines * lineHeight + 10f).coerceAtLeast(24f)

                ensureSpace(rowH) { drawDetailTableHeader() }

                fillPaint.color = if (idx % 2 == 0) Color.WHITE else lightBg
                canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + rowH, fillPaint)
                strokePaint.color = borderColor
                strokePaint.strokeWidth = 0.6f
                canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + rowH, strokePaint)
                for (i in 1 until detColWidths.size) {
                    canvas.drawLine(detColX[i], y, detColX[i], y + rowH, strokePaint)
                }

                // No & Tgl (centered)
                normalPaint.textSize = cellFontSize
                normalPaint.color = slateMuted
                normalPaint.textAlign = Paint.Align.CENTER
                canvas.drawText("${idx + 1}", (detColX[0] + detColX[1]) / 2f, y + 13f, normalPaint)
                normalPaint.color = slateDark
                canvas.drawText(dateLabel, (detColX[1] + detColX[2]) / 2f, y + 13f, normalPaint)

                // Kode Tiket
                boldPaint.textSize = cellFontSize
                boldPaint.color = navy
                boldPaint.textAlign = Paint.Align.LEFT
                ticketLines.forEachIndexed { li, txt ->
                    canvas.drawText(txt, detColX[2] + 5f, y + 12.5f + li * lineHeight, boldPaint)
                }

                // Kategori (bold) + Lokasi (muted)
                boldPaint.color = slateDark
                catLines.forEachIndexed { li, txt ->
                    canvas.drawText(txt, detColX[3] + 5f, y + 12.5f + li * lineHeight, boldPaint)
                }
                normalPaint.textAlign = Paint.Align.LEFT
                normalPaint.color = slateMuted
                locLines.forEachIndexed { li, txt ->
                    canvas.drawText(txt, detColX[3] + 5f, y + 12.5f + (catLines.size + li) * lineHeight, normalPaint)
                }

                // Status Pill Badge (color-coded)
                val (pillLabel, pillBg, pillBorder, pillText) = when (item.status) {
                    MonsaFirestoreRepository.STATUS_COMPLETED -> Quad("Selesai", emeraldBg, emerald, emerald)
                    MonsaFirestoreRepository.STATUS_WAITING -> Quad("Terkirim", amberBg, amber, amber)
                    else -> Quad("Diproses", cyanBg, teal, teal)
                }
                val pillW = detColWidths[4] - 12f
                val pillLeft = detColX[4] + 6f
                val pillTop = y + 5.5f
                val pillRect = RectF(pillLeft, pillTop, pillLeft + pillW, pillTop + 14.5f)
                fillPaint.color = pillBg
                canvas.drawRoundRect(pillRect, 7f, 7f, fillPaint)
                strokePaint.color = pillBorder
                strokePaint.strokeWidth = 0.65f
                canvas.drawRoundRect(pillRect, 7f, 7f, strokePaint)
                boldPaint.textSize = 7.0f
                boldPaint.color = pillText
                boldPaint.textAlign = Paint.Align.CENTER
                canvas.drawText(pillLabel, (detColX[4] + detColX[5]) / 2f, pillTop + 10f, boldPaint)
                boldPaint.textAlign = Paint.Align.LEFT

                // Tindak Lanjut
                normalPaint.textSize = cellFontSize
                normalPaint.color = slateDark
                followUpLines.forEachIndexed { li, txt ->
                    canvas.drawText(txt, detColX[5] + 5f, y + 12.5f + li * lineHeight, normalPaint)
                }

                y += rowH
            }

            // Ringkasan Tabel footer bar
            val footH = 19f
            ensureSpace(footH)
            fillPaint.color = summaryBg
            canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + footH, fillPaint)
            strokePaint.color = navy
            strokePaint.strokeWidth = 0.9f
            canvas.drawLine(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y, strokePaint)
            strokePaint.color = gridDark
            strokePaint.strokeWidth = 0.7f
            canvas.drawRect(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + footH, strokePaint)
            boldPaint.textSize = 7.6f
            boldPaint.color = navy
            canvas.drawText(
                "Ringkasan Tabel: ${report.complaints.size} pengaduan tercatat  ·  ${report.terkirim} Terkirim  ·  ${report.diproses} Diproses  ·  ${report.selesai} Selesai (${report.completionRate}%)",
                MARGIN_X + 7f,
                y + 12.5f,
                boldPaint,
            )
            y += footH
        }

        // --- BLOK PENGESAHAN (2 KOLOM: VERIFIKASI DIGITAL + KEPALA SEKOLAH & NIP) ---
        y += 22f
        ensureSpace(108f)

        // Left: Digital Verification Box
        val verRect = RectF(MARGIN_X, y, MARGIN_X + 240f, y + 84f)
        fillPaint.color = lightBg
        canvas.drawRoundRect(verRect, 5f, 5f, fillPaint)
        strokePaint.color = borderColor
        strokePaint.strokeWidth = 0.75f
        canvas.drawRoundRect(verRect, 5f, 5f, strokePaint)
        fillPaint.color = teal
        canvas.drawRoundRect(RectF(MARGIN_X, y, MARGIN_X + 3.5f, y + 84f), 2f, 2f, fillPaint)

        boldPaint.textSize = 8f
        boldPaint.color = navy
        canvas.drawText("VERIFIKASI SISTEM DIGITAL", MARGIN_X + 10f, y + 15f, boldPaint)
        normalPaint.textSize = 7.4f
        normalPaint.color = slateDark
        canvas.drawText("Aplikasi: SI-PAKAINGE MONSA (Firestore Real-Time)", MARGIN_X + 10f, y + 28f, normalPaint)
        canvas.drawText("Nomor Dokumen: $effectiveDocNumber", MARGIN_X + 10f, y + 40f, normalPaint)
        canvas.drawText("Dicetak pada: $longDateFmt", MARGIN_X + 10f, y + 52f, normalPaint)
        italicPaint.textSize = 7.1f
        canvas.drawText("Dokumen ini dihasilkan otomatis dari rekap data resmi", MARGIN_X + 10f, y + 66f, italicPaint)
        canvas.drawText("UPTD SPF SDN Unggulan Mongisidi 1 Makassar.", MARGIN_X + 10f, y + 76f, italicPaint)

        // Right: Principal Signature Block
        val sigX = PAGE_WIDTH - MARGIN_X - 215f
        normalPaint.textSize = 8.6f
        normalPaint.color = slateDark
        canvas.drawText("Makassar, $longDateFmt", sigX, y + 10f, normalPaint)
        canvas.drawText("Mengetahui,", sigX, y + 23f, normalPaint)
        boldPaint.textSize = 8.8f
        boldPaint.color = navy
        canvas.drawText("Kepala UPTD SPF SDN Unggulan Mongisidi 1", sigX, y + 36f, boldPaint)

        val nameLineY = y + 78f
        val displayPrincipal = principalName.trim().ifBlank { ".................................................." }
        boldPaint.textSize = 9f
        boldPaint.color = navy
        canvas.drawText(displayPrincipal, sigX, nameLineY, boldPaint)
        strokePaint.color = navy
        strokePaint.strokeWidth = 0.7f
        canvas.drawLine(sigX, nameLineY + 2.5f, sigX + 195f, nameLineY + 2.5f, strokePaint)

        val displayNip = if (principalNip.trim().isNotBlank()) {
            "NIP. ${principalNip.trim()}"
        } else {
            "NIP. .........................................."
        }
        normalPaint.textSize = 8.2f
        normalPaint.color = slateDark
        canvas.drawText(displayNip, sigX, nameLineY + 14f, normalPaint)

        drawFooter(pageNumber)
        document.finishPage(currentPage)

        val baos = ByteArrayOutputStream()
        document.writeTo(baos)
        document.close()
        return baos.toByteArray()
    }

    fun sharePdf(context: Context, pdfBytes: ByteArray, fileName: String) {
        val exportsDir = File(context.cacheDir, "exports").apply { mkdirs() }
        val exportsBase = exportsDir.canonicalPath.let {
            if (it.endsWith(File.separator)) it else it + File.separator
        }
        val safeName = fileName
            .substringAfterLast('/')
            .substringAfterLast('\\')
            .replace("..", "_")
            .replace(Regex("[^A-Za-z0-9._-]"), "_")
            .trimStart('.')
            .ifBlank { "laporan_bulanan_monsa.pdf" }
            .take(120)
        val outFile = File(exportsDir, safeName)
        require(outFile.canonicalPath.startsWith(exportsBase)) {
            "Lokasi penyimpanan PDF tidak diizinkan."
        }
        outFile.writeBytes(pdfBytes)
        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            outFile,
        )
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "application/pdf"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, safeName)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        val chooser = Intent.createChooser(
            shareIntent,
            context.getString(R.string.share_file_chooser),
        ).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(chooser)
    }

    fun savePdfToUri(context: Context, uri: Uri, pdfBytes: ByteArray) {
        context.contentResolver.openOutputStream(uri)?.use { stream ->
            stream.write(pdfBytes)
            stream.flush()
        } ?: error("Tidak dapat membuka lokasi penyimpanan berkas PDF.")
    }

    private fun formatIndonesianLongDate(date: Date): String {
        val cal = Calendar.getInstance().apply { time = date }
        val day = cal.get(Calendar.DAY_OF_MONTH)
        val monthName = MONTH_NAMES_ID.getOrElse(cal.get(Calendar.MONTH)) { "" }
        val year = cal.get(Calendar.YEAR)
        return "$day $monthName $year"
    }

    private fun truncate(text: String, maxChars: Int): String {
        val clean = text.replace("\n", " ").replace(Regex("\\s+"), " ").trim()
        return if (clean.length <= maxChars) clean else clean.take(maxChars - 1) + "…"
    }

    private fun wrapTextToWidth(
        paint: Paint,
        text: String,
        maxWidth: Float,
        maxLines: Int = 4,
    ): List<String> {
        val clean = text.replace("\n", " ").replace(Regex("\\s+"), " ").trim()
        if (clean.isEmpty()) return listOf("-")
        if (paint.measureText(clean) <= maxWidth) return listOf(clean)

        val words = clean.split(" ")
        val lines = mutableListOf<String>()
        var current = StringBuilder()

        for (word in words) {
            val candidate = if (current.isEmpty()) word else "$current $word"
            if (paint.measureText(candidate) <= maxWidth) {
                current.clear()
                current.append(candidate)
            } else {
                if (current.isNotEmpty()) {
                    lines.add(current.toString())
                    current = StringBuilder(word)
                } else {
                    // Single long word fallback
                    var clipped = word
                    while (clipped.length > 2 && paint.measureText("$clipped…") > maxWidth) {
                        clipped = clipped.dropLast(1)
                    }
                    lines.add("$clipped…")
                    current = StringBuilder()
                }
                if (lines.size >= maxLines) break
            }
        }
        if (current.isNotEmpty() && lines.size < maxLines) {
            lines.add(current.toString())
        }
        if (lines.size == maxLines) {
            val last = lines.last()
            if (paint.measureText(last) > maxWidth) {
                var clipped = last
                while (clipped.length > 2 && paint.measureText("$clipped…") > maxWidth) {
                    clipped = clipped.dropLast(1)
                }
                lines[lines.lastIndex] = "$clipped…"
            }
        }
        return lines.ifEmpty { listOf("-") }
    }

    private data class Quad<A, B, C, D>(val first: A, val second: B, val third: C, val fourth: D)
}
