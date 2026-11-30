package id.makassar.monsalapor.ui.help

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
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.Calendar

enum class UserManualAudience(val id: String, val filterLabel: String) {
    GURU("guru", "Guru & Staf"),
    ORANG_TUA("orang_tua", "Orang Tua & Siswa"),
}

data class ManualChapter(
    val number: Int,
    val title: String,
    val summary: String,
    val steps: List<String>,
    val tip: String,
)

data class UserManualSpec(
    val id: String,
    val audience: UserManualAudience,
    val badge: String,
    val title: String,
    val subtitle: String,
    val audienceLabel: String,
    val fileName: String,
    val documentCode: String,
    val highlights: List<String>,
    val chapters: List<ManualChapter>,
)

data class OperationalFaq(
    val id: String,
    val audience: UserManualAudience?,
    val question: String,
    val answer: String,
)

object UserManualPdfGenerator {
    const val MANUAL_VERSION = "v2.2.3"

    // A4 dimensions in PostScript points (72 dpi)
    private const val PAGE_WIDTH = 595
    private const val PAGE_HEIGHT = 842
    private const val MARGIN_X = 36f
    private const val CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2f
    private const val BOTTOM_LIMIT = PAGE_HEIGHT - 56f

    private val MONTH_NAMES_ID = listOf(
        "Januari", "Februari", "Maret", "April", "Mei", "Juni",
        "Juli", "Agustus", "September", "Oktober", "November", "Desember",
    )

    val MANUAL_CATALOG: List<UserManualSpec> = listOf(
        UserManualSpec(
            id = "guru",
            audience = UserManualAudience.GURU,
            badge = "Edisi Guru & Staf",
            title = "Manual Penggunaan — Guru, Tim TPPK & Kepala Sekolah",
            subtitle = "Panduan operasional lengkap pengelolaan pengaduan sekolah, verifikasi laporan TPPK, ekspor PDF bulanan Dinas Pendidikan, dan keamanan sesi Admin.",
            audienceLabel = "Guru, Tim TPPK, Kepala Sekolah & Admin Sekolah",
            fileName = "Manual_Penggunaan_Guru_TPPK_SI-PAKAINGE_MONSA.pdf",
            documentCode = "MAN-GURU-MONSA-2026",
            highlights = listOf(
                "Login Admin (admin) vs Email Terdaftar & Google Sign-In",
                "Verifikasi Laporan, Darurat Anak TPPK & Prioritas Rentan",
                "Ekspor Laporan Statistik Bulanan PDF A4 Dinas Pendidikan",
                "Mode Offline Firestore & Keamanan Sesi Admin 15 Menit",
            ),
            chapters = listOf(
                ManualChapter(
                    number = 1,
                    title = "Akses Masuk & Pembedaan Akun Sekolah",
                    summary = "Pastikan peran akun sesuai agar langsung diarahkan ke Dashboard yang tepat.",
                    steps = listOf(
                        "Khusus Admin Sekolah: masukkan username \"admin\" (tanpa format email) dan kata sandi pada layar Masuk untuk langsung membuka Dashboard Admin.",
                        "Khusus Kepala Sekolah & Guru/Tim TPPK: gunakan email terdaftar resmi (mis. @monsa.sch.id atau @belajar.id) atau tombol Masuk dengan Google.",
                        "Jika lupa kata sandi pada akun email terdaftar, ketuk \"Lupa Kata Sandi?\" untuk menerima tautan pemulihan aman Firebase Auth.",
                        "Admin Sekolah dapat menambah atau mencabut akses Kepala Sekolah/Guru melalui menu Kelola Akses Staf.",
                    ),
                    tip = "Jangan bagikan kredensial Admin dan selalu tekan tombol Keluar saat selesai menggunakan perangkat bersama.",
                ),
                ManualChapter(
                    number = 2,
                    title = "Dashboard Real-Time, KPI & Pencarian Global Arsip",
                    summary = "Pantau ringkasan aduan harian, status penanganan, dan temukan arsip dengan cepat.",
                    steps = listOf(
                        "Ketuk kartu KPI (Total, Terkirim, Diproses, Selesai) untuk menyaring daftar pengaduan secara instan.",
                        "Gunakan Pencarian Global Arsip berdasarkan Tanggal, Nama Pelapor/Kelas, atau Kata Kunci/Kode Tiket.",
                        "Aktifkan filter \"Arsip Selesai\" untuk meninjau laporan yang telah tuntas sebagai bahan evaluasi sekolah.",
                        "Prioritaskan aduan bertanda \"Darurat Anak\" dan \"Prioritas Rentan (LAKSA+)\" untuk penanganan cepat.",
                    ),
                    tip = "Gunakan tablet atau layar lanskap untuk tampilan Navigation Rail yang lebih luas dan mudah dipindai.",
                ),
                ManualChapter(
                    number = 3,
                    title = "Pembaruan Status & Balasan Resmi ke Pelapor",
                    summary = "Setiap pembaruan status otomatis mengirim notifikasi real-time ke akun pelapor.",
                    steps = listOf(
                        "Buka detail kartu pengaduan untuk membaca kronologi, lokasi kejadian, dan lampiran bukti.",
                        "Pilih status terbaru: Diterima -> Diverifikasi Piket/TPPK -> Ditangani TPPK/Kepsek -> Selesai.",
                        "Tuliskan balasan resmi yang santun, jelas, dan solutif lalu tekan \"Kirim Balasan\".",
                    ),
                    tip = "Pada laporan Anonim (UU PDP No. 27/2022), identitas pelapor disamarkan otomatis demi perlindungan privasi.",
                ),
                ManualChapter(
                    number = 4,
                    title = "Ekspor Laporan Statistik Bulanan PDF (A4)",
                    summary = "Cetak laporan resmi bulanan ber-Kop Surat sekolah untuk Dinas Pendidikan.",
                    steps = listOf(
                        "Buka kartu \"Ekspor Statistik Pengaduan Bulanan (PDF)\" pada Dashboard Kepala Sekolah atau Admin.",
                        "Pilih periode bulan, sesuaikan Nomor Surat, Nama Kepala Sekolah, dan NIP bila diperlukan.",
                        "Periksa \"Pratinjau Tabel Cetak\" lalu ketuk \"Simpan PDF\" atau \"Bagikan PDF\".",
                    ),
                    tip = "Pastikan koneksi internet aktif sebelum ekspor akhir bulan agar seluruh data cloud telah tersinkron.",
                ),
                ManualChapter(
                    number = 5,
                    title = "Mode Offline & Batas Waktu Sesi Admin 15 Menit",
                    summary = "Operasional tetap berjalan saat sinyal lemah sambil menjaga keamanan data sensitif.",
                    steps = listOf(
                        "Firestore offline persistence aktif otomatis sejak aplikasi dibuka sehingga data tetap terbaca saat offline.",
                        "Dashboard Admin otomatis keluar setelah 15 menit tidak aktif untuk mencegah penyalahgunaan sesi.",
                        "Pada 2 menit terakhir muncul dialog peringatan dengan tombol \"Perpanjang Sesi\" jika Anda masih bekerja.",
                    ),
                    tip = "Ketuk \"Perpanjang Sesi\" kapan saja saat dialog hitung mundur muncul untuk melanjutkan pekerjaan.",
                ),
            ),
        ),
        UserManualSpec(
            id = "orang_tua",
            audience = UserManualAudience.ORANG_TUA,
            badge = "Edisi Orang Tua & Siswa",
            title = "Manual Penggunaan — Orang Tua, Wali Murid & Siswa",
            subtitle = "Panduan praktis cara masuk, mengirim pengaduan/aspirasi dengan aman (termasuk mode Anonim & Offline), melacak tiket, dan fitur aksesibilitas.",
            audienceLabel = "Orang Tua, Wali Murid, Siswa & Masyarakat Umum",
            fileName = "Manual_Penggunaan_OrangTua_Siswa_SI-PAKAINGE_MONSA.pdf",
            documentCode = "MAN-ORTU-MONSA-2026",
            highlights = listOf(
                "Masuk Akun Terdaftar, Google Sign-In & Daftar Non-Wali",
                "Kirim Pengaduan, Mode Anonim UU PDP & Prioritas Rentan",
                "Melapor Saat Offline dengan Sinkronisasi Otomatis",
                "Pantau Status Tiket, Aksesibilitas Aa+ & Asisten AI",
            ),
            chapters = listOf(
                ManualChapter(
                    number = 1,
                    title = "Cara Masuk & Pendaftaran Akun Pelapor",
                    summary = "Masuk menggunakan email terdaftar atau akun Google Anda.",
                    steps = listOf(
                        "Pilih tab \"Masuk Akun\", masukkan email terdaftar dan kata sandi, atau tekan \"Masuk dengan Google\".",
                        "Untuk masyarakat umum yang tidak memiliki anak bersekolah di SDN Unggulan Mongisidi 1, gunakan tab \"Daftar Non-Wali\" dan centang pernyataan konfirmasi.",
                        "Jika lupa kata sandi, ketuk \"Lupa Kata Sandi?\" untuk menerima tautan pengaturan ulang melalui email.",
                    ),
                    tip = "Gunakan alamat email aktif (mis. @gmail.com atau @belajar.id) agar notifikasi balasan sekolah diterima lancar.",
                ),
                ManualChapter(
                    number = 2,
                    title = "Mengirim Pengaduan atau Aspirasi Sekolah",
                    summary = "Laporkan kendala fasilitas, pembelajaran, atau aspirasi layanan secara terstruktur.",
                    steps = listOf(
                        "Dari Dashboard, ketuk \"Buat Pengaduan\" atau buka tab \"Aduan Cloud\" / \"Lapor\".",
                        "Pilih kategori pengaduan, tentukan tingkat urgensi (Biasa, Penting, atau Darurat Anak), isi lokasi kejadian, dan tuliskan kronologi minimal 5 karakter.",
                        "Lampirkan foto bukti jika diperlukan melalui Android Photo Picker yang aman tanpa izin akses penuh galeri.",
                        "Tekan \"Kirim Pengaduan\". Kode Tiket resmi (ADU-MONSA-XXXXX) akan langsung diterbitkan.",
                    ),
                    tip = "Simpan Kode Tiket Anda agar mudah memantau perkembangan penanganan kapan saja.",
                ),
                ManualChapter(
                    number = 3,
                    title = "Privasi Anonim (UU PDP) & Jalur Prioritas Kelompok Rentan",
                    summary = "Perlindungan identitas penuh dan layanan inklusif ramah disabilitas.",
                    steps = listOf(
                        "Aktifkan \"Sembunyikan identitas pelapor (Anonim UU PDP No. 27/2022)\" bila ingin merahasiakan nama Anda.",
                        "Aktifkan \"Jalur Prioritas Kelompok Rentan / Disabilitas (LAKSA+)\" untuk kebutuhan khusus siswa disabilitas, lansia, atau ibu hamil/menyusui.",
                        "Laporan Darurat Anak & Kelompok Rentan otomatis diprioritaskan ke Tim TPPK, Tim Inklusi, dan Kepala Sekolah.",
                    ),
                    tip = "Data Anda dienkripsi HTTPS/TLS dan tidak pernah dibagikan untuk tujuan komersial.",
                ),
                ManualChapter(
                    number = 4,
                    title = "Melapor Saat Offline & Sinkronisasi Otomatis",
                    summary = "Tetap bisa melapor meski tanpa sinyal internet.",
                    steps = listOf(
                        "Isi dan kirim pengaduan seperti biasa saat koneksi terputus.",
                        "Aplikasi menyimpan laporan ke cache offline Firestore dengan status \"Menunggu Sinkron\".",
                        "Laporan otomatis terkirim ke server sekolah begitu koneksi internet kembali tersedia.",
                    ),
                    tip = "Riwayat aduan yang pernah dimuat tetap bisa dibaca saat perangkat offline.",
                ),
                ManualChapter(
                    number = 5,
                    title = "Pantau Status, Aksesibilitas Lansia & Asisten AI",
                    summary = "Baca balasan resmi sekolah dan atur kenyamanan tampilan layar.",
                    steps = listOf(
                        "Buka tab Riwayat / Pantau untuk memantau progres (Diterima -> Diverifikasi -> Ditangani -> Selesai) dan balasan resmi staf sekolah.",
                        "Ketuk ikon Aksesibilitas di bilah atas untuk mengaktifkan Mode Huruf Besar (Aa+) dan Kontras Tinggi bagi lansia atau pengguna low-vision.",
                        "Gunakan tab \"Asisten AI\" (Gemini) untuk bertanya langsung mengenai SOP layanan, jadwal sekolah, atau panduan pelaporan.",
                    ),
                    tip = "Berikan umpan balik setelah laporan selesai untuk membantu peningkatan mutu layanan sekolah.",
                ),
            ),
        ),
    )

    val OPERATIONAL_FAQS: List<OperationalFaq> = listOf(
        OperationalFaq(
            id = "faq_admin_login",
            audience = UserManualAudience.GURU,
            question = "Mengapa Admin cukup mengetik \"admin\" tanpa email, sedangkan Guru & Orang Tua wajib email?",
            answer = "Akun Admin Utama menggunakan kredensial khusus \"admin\" agar langsung menuju Dashboard Admin tanpa pemilih akun Google. Peran lain (Kepala Sekolah, Guru/TPPK, Orang Tua/Siswa) wajib menggunakan email terdaftar agar hak akses dan riwayat aduannya terverifikasi.",
        ),
        OperationalFaq(
            id = "faq_offline_sync",
            audience = null,
            question = "Apakah pengaduan tetap tersimpan jika internet tiba-tiba terputus?",
            answer = "Ya. Persistensi offline Firestore aktif sejak aplikasi dibuka. Pengaduan Anda langsung disimpan di cache perangkat dengan lencana \"Menunggu Sinkron\" dan diunggah otomatis begitu koneksi internet pulih.",
        ),
        OperationalFaq(
            id = "faq_admin_timeout",
            audience = UserManualAudience.GURU,
            question = "Mengapa sesi Dashboard Admin keluar otomatis setelah 15 menit?",
            answer = "Demi keamanan data pengaduan sekolah, sesi Admin otomatis berakhir setelah 15 menit tanpa aktivitas. Dua menit sebelumnya akan muncul dialog peringatan berisi tombol \"Perpanjang Sesi\".",
        ),
        OperationalFaq(
            id = "faq_anon_pdp",
            audience = UserManualAudience.ORANG_TUA,
            question = "Bagaimana cara melapor secara anonim agar nama saya tidak terlihat?",
            answer = "Aktifkan opsi \"Sembunyikan identitas pelapor (Anonim UU PDP No. 27/2022)\" pada formulir pengaduan sebelum mengirim. Identitas Anda akan disamarkan secara otomatis.",
        ),
        OperationalFaq(
            id = "faq_forgot_password",
            audience = null,
            question = "Bagaimana jika lupa kata sandi akun email terdaftar?",
            answer = "Pada layar Masuk, ketuk \"Lupa Kata Sandi?\" lalu masukkan alamat email terdaftar Anda untuk menerima tautan pemulihan resmi di kotak masuk atau folder spam.",
        ),
    )

    fun findManualById(id: String): UserManualSpec =
        MANUAL_CATALOG.firstOrNull { it.id == id } ?: MANUAL_CATALOG.first()

    /**
     * Generates a multi-page official A4 PDF user manual using Android's native [PdfDocument].
     */
    fun generateManualPdfBytes(
        spec: UserManualSpec,
        schoolName: String = "UPTD SPF SD NEGERI UNGGULAN MONGISIDI 1 MAKASSAR",
        schoolAddress: String = "Jl. R.W. Monginsidi No. 13, Maricaya Baru, Kec. Makassar, Kota Makassar 90142 · NPSN 40313912",
    ): ByteArray {
        val document = PdfDocument()
        val navy = Color.rgb(11, 45, 82)
        val teal = Color.rgb(14, 116, 144)
        val amber = Color.rgb(180, 83, 9)
        val amberAccent = Color.rgb(251, 191, 36)
        val slateDark = Color.rgb(15, 23, 42)
        val slateMuted = Color.rgb(71, 85, 105)
        val lightBg = Color.rgb(248, 250, 252)
        val tintBlue = Color.rgb(239, 246, 255)
        val tintAmber = Color.rgb(255, 251, 235)
        val borderColor = Color.rgb(203, 213, 225)

        val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
        val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
        val boldPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val normalPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
        }
        val italicPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.ITALIC)
        }

        var pageNumber = 1
        var currentPage = document.startPage(PdfDocument.PageInfo.Builder(PAGE_WIDTH, PAGE_HEIGHT, pageNumber).create())
        var canvas = currentPage.canvas
        var y = 34f

        fun drawFooter(pNum: Int) {
            strokePaint.color = borderColor
            strokePaint.strokeWidth = 0.7f
            canvas.drawLine(MARGIN_X, PAGE_HEIGHT - 36f, PAGE_WIDTH - MARGIN_X, PAGE_HEIGHT - 36f, strokePaint)
            normalPaint.textSize = 7.4f
            normalPaint.color = slateMuted
            normalPaint.textAlign = Paint.Align.LEFT
            canvas.drawText(
                "SI-PAKAINGE MONSA · ${spec.documentCode} ($MANUAL_VERSION) · UPTD SPF SDN Unggulan Mongisidi 1",
                MARGIN_X,
                PAGE_HEIGHT - 22f,
                normalPaint,
            )
            boldPaint.textSize = 7.6f
            boldPaint.color = navy
            boldPaint.textAlign = Paint.Align.RIGHT
            canvas.drawText("Halaman $pNum", PAGE_WIDTH - MARGIN_X, PAGE_HEIGHT - 22f, boldPaint)
            boldPaint.textAlign = Paint.Align.LEFT
        }

        fun startNextPage() {
            drawFooter(pageNumber)
            document.finishPage(currentPage)
            pageNumber += 1
            currentPage = document.startPage(PdfDocument.PageInfo.Builder(PAGE_WIDTH, PAGE_HEIGHT, pageNumber).create())
            canvas = currentPage.canvas

            fillPaint.color = navy
            canvas.drawRect(0f, 0f, PAGE_WIDTH.toFloat(), 28f, fillPaint)
            boldPaint.textSize = 8.2f
            boldPaint.color = Color.WHITE
            boldPaint.textAlign = Paint.Align.LEFT
            canvas.drawText("SI-PAKAINGE MONSA · ${spec.title}", MARGIN_X, 18f, boldPaint)
            normalPaint.textSize = 7.8f
            normalPaint.color = Color.rgb(186, 230, 253)
            normalPaint.textAlign = Paint.Align.RIGHT
            canvas.drawText(spec.documentCode, PAGE_WIDTH - MARGIN_X, 18f, normalPaint)
            normalPaint.textAlign = Paint.Align.LEFT
            y = 46f
        }

        fun ensureSpace(neededHeight: Float) {
            if (y + neededHeight > BOTTOM_LIMIT) {
                startNextPage()
            }
        }

        // Top official school ribbon & Kop Surat
        fillPaint.color = navy
        canvas.drawRect(0f, 0f, PAGE_WIDTH.toFloat(), 12f, fillPaint)
        fillPaint.color = teal
        canvas.drawRect(0f, 12f, PAGE_WIDTH.toFloat(), 16f, fillPaint)

        boldPaint.textSize = 8.4f
        boldPaint.color = slateMuted
        boldPaint.textAlign = Paint.Align.CENTER
        canvas.drawText("PEMERINTAH KOTA MAKASSAR · DINAS PENDIDIKAN", PAGE_WIDTH / 2f, y, boldPaint)
        y += 14f

        boldPaint.textSize = 12.6f
        boldPaint.color = navy
        canvas.drawText(schoolName.uppercase(), PAGE_WIDTH / 2f, y, boldPaint)
        y += 12f

        normalPaint.textSize = 7.8f
        normalPaint.color = slateMuted
        normalPaint.textAlign = Paint.Align.CENTER
        canvas.drawText(schoolAddress, PAGE_WIDTH / 2f, y, normalPaint)
        boldPaint.textAlign = Paint.Align.LEFT
        normalPaint.textAlign = Paint.Align.LEFT
        y += 9f

        strokePaint.color = navy
        strokePaint.strokeWidth = 1.8f
        canvas.drawLine(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y, strokePaint)
        strokePaint.strokeWidth = 0.6f
        canvas.drawLine(MARGIN_X, y + 3f, PAGE_WIDTH - MARGIN_X, y + 3f, strokePaint)
        y += 16f

        // Hero Banner
        val heroHeight = 88f
        fillPaint.color = navy
        canvas.drawRoundRect(RectF(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + heroHeight), 10f, 10f, fillPaint)

        fillPaint.color = amberAccent
        canvas.drawRoundRect(RectF(MARGIN_X + 14f, y + 12f, MARGIN_X + 132f, y + 27f), 8f, 8f, fillPaint)
        boldPaint.textSize = 7.4f
        boldPaint.color = navy
        boldPaint.textAlign = Paint.Align.CENTER
        canvas.drawText(spec.badge.uppercase(), MARGIN_X + 73f, y + 22f, boldPaint)
        boldPaint.textAlign = Paint.Align.LEFT

        boldPaint.textSize = 13.5f
        boldPaint.color = Color.WHITE
        canvas.drawText(spec.title, MARGIN_X + 14f, y + 44f, boldPaint)

        normalPaint.textSize = 8.4f
        normalPaint.color = Color.rgb(207, 250, 254)
        val subLines = wrapLines(normalPaint, spec.subtitle, CONTENT_WIDTH - 28f, maxLines = 2)
        subLines.forEachIndexed { idx, line ->
            canvas.drawText(line, MARGIN_X + 14f, y + 58f + idx * 11f, normalPaint)
        }

        normalPaint.textSize = 7.4f
        normalPaint.color = Color.rgb(186, 230, 253)
        canvas.drawText(
            "Sasaran: ${spec.audienceLabel}  ·  Versi $MANUAL_VERSION  ·  Diperbarui ${formatTodayIndonesia()}",
            MARGIN_X + 14f,
            y + 81f,
            normalPaint,
        )
        y += heroHeight + 14f

        // Highlights overview card
        val overviewHeight = 64f
        fillPaint.color = tintBlue
        canvas.drawRoundRect(RectF(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + overviewHeight), 8f, 8f, fillPaint)
        strokePaint.color = teal
        strokePaint.strokeWidth = 0.8f
        canvas.drawRoundRect(RectF(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + overviewHeight), 8f, 8f, strokePaint)

        boldPaint.textSize = 8.4f
        boldPaint.color = navy
        canvas.drawText("CAKUPAN PANDUAN OPERASIONAL", MARGIN_X + 12f, y + 16f, boldPaint)

        normalPaint.textSize = 8.0f
        normalPaint.color = slateDark
        val halfCol = (CONTENT_WIDTH - 28f) / 2f
        spec.highlights.forEachIndexed { idx, item ->
            val col = idx % 2
            val row = idx / 2
            val xPos = MARGIN_X + 12f + col * (halfCol + 8f)
            val yPos = y + 32f + row * 16f
            val clipped = wrapLines(normalPaint, "• $item", halfCol, maxLines = 1).firstOrNull().orEmpty()
            canvas.drawText(clipped, xPos, yPos, normalPaint)
        }
        y += overviewHeight + 16f

        // Chapters
        for (chapter in spec.chapters) {
            ensureSpace(92f)

            // Chapter header bar
            val headerH = 34f
            fillPaint.color = lightBg
            canvas.drawRoundRect(RectF(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + headerH), 6f, 6f, fillPaint)
            strokePaint.color = borderColor
            strokePaint.strokeWidth = 0.7f
            canvas.drawRoundRect(RectF(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + headerH), 6f, 6f, strokePaint)
            fillPaint.color = teal
            canvas.drawRoundRect(RectF(MARGIN_X, y, MARGIN_X + 5f, y + headerH), 3f, 3f, fillPaint)

            boldPaint.textSize = 9.8f
            boldPaint.color = navy
            canvas.drawText("BAB ${chapter.number}. ${chapter.title}", MARGIN_X + 14f, y + 14.5f, boldPaint)

            italicPaint.textSize = 7.9f
            italicPaint.color = slateMuted
            val sumLine = wrapLines(italicPaint, chapter.summary, CONTENT_WIDTH - 24f, maxLines = 1).firstOrNull().orEmpty()
            canvas.drawText(sumLine, MARGIN_X + 14f, y + 27.5f, italicPaint)
            y += headerH + 10f

            // Numbered steps
            normalPaint.textSize = 8.6f
            chapter.steps.forEachIndexed { idx, step ->
                val stepLines = wrapLines(normalPaint, step, CONTENT_WIDTH - 32f, maxLines = 6)
                val stepH = (stepLines.size * 11.8f + 6f).coerceAtLeast(19f)
                ensureSpace(stepH)

                fillPaint.color = navy
                canvas.drawCircle(MARGIN_X + 11f, y + 6.5f, 6.8f, fillPaint)
                boldPaint.textSize = 7.4f
                boldPaint.color = Color.WHITE
                boldPaint.textAlign = Paint.Align.CENTER
                canvas.drawText("${idx + 1}", MARGIN_X + 11f, y + 9.2f, boldPaint)
                boldPaint.textAlign = Paint.Align.LEFT

                normalPaint.color = slateDark
                stepLines.forEachIndexed { lIdx, line ->
                    canvas.drawText(line, MARGIN_X + 25f, y + 9.2f + lIdx * 11.8f, normalPaint)
                }
                y += stepH + 2f
            }

            // Tip box
            if (chapter.tip.isNotBlank()) {
                boldPaint.textSize = 7.9f
                val tipLines = wrapLines(boldPaint, "Tips Operasional: ${chapter.tip}", CONTENT_WIDTH - 28f, maxLines = 3)
                val tipH = tipLines.size * 10.8f + 12f
                ensureSpace(tipH + 6f)

                fillPaint.color = tintAmber
                canvas.drawRoundRect(RectF(MARGIN_X + 4f, y, PAGE_WIDTH - MARGIN_X - 4f, y + tipH), 6f, 6f, fillPaint)
                strokePaint.color = Color.rgb(245, 158, 11)
                strokePaint.strokeWidth = 0.7f
                canvas.drawRoundRect(RectF(MARGIN_X + 4f, y, PAGE_WIDTH - MARGIN_X - 4f, y + tipH), 6f, 6f, strokePaint)

                boldPaint.color = amber
                tipLines.forEachIndexed { lIdx, line ->
                    canvas.drawText(line, MARGIN_X + 14f, y + 12.5f + lIdx * 10.8f, boldPaint)
                }
                y += tipH + 14f
            } else {
                y += 10f
            }
        }

        // Official Helpdesk Footer Box
        ensureSpace(74f)
        val helpH = 62f
        fillPaint.color = lightBg
        canvas.drawRoundRect(RectF(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + helpH), 8f, 8f, fillPaint)
        strokePaint.color = navy
        strokePaint.strokeWidth = 0.9f
        canvas.drawRoundRect(RectF(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y + helpH), 8f, 8f, strokePaint)

        boldPaint.textSize = 8.8f
        boldPaint.color = navy
        canvas.drawText("PUSAT BANTUAN & HELPDESK RESMI SEKOLAH", MARGIN_X + 12f, y + 16f, boldPaint)

        normalPaint.textSize = 8.0f
        normalPaint.color = slateDark
        canvas.drawText(
            "• Email Helpdesk: sdnungmongisidi1@gmail.com  ·  Jam Layanan: Senin–Sabtu, 07.30–14.00 WITA",
            MARGIN_X + 12f,
            y + 31f,
            normalPaint,
        )
        canvas.drawText(
            "• Loket Pengaduan Langsung: Jl. R.W. Monginsidi No. 13, Maricaya Baru, Kec. Makassar",
            MARGIN_X + 12f,
            y + 44f,
            normalPaint,
        )
        canvas.drawText(
            "• Terintegrasi SP4N-LAPOR! (lapor.go.id) & Layanan Ramah Disabilitas/Kelompok Rentan (LAKSA+)",
            MARGIN_X + 12f,
            y + 56f,
            normalPaint,
        )

        drawFooter(pageNumber)
        document.finishPage(currentPage)

        val baos = ByteArrayOutputStream()
        document.writeTo(baos)
        document.close()
        return baos.toByteArray()
    }

    fun savePdfToUri(context: Context, uri: Uri, pdfBytes: ByteArray) {
        context.contentResolver.openOutputStream(uri)?.use { stream ->
            stream.write(pdfBytes)
            stream.flush()
        } ?: error("Tidak dapat membuka lokasi penyimpanan berkas PDF.")
    }

    fun openOrShareManualPdf(
        context: Context,
        pdfBytes: ByteArray,
        fileName: String,
    ) {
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
            .ifBlank { "manual_si_pakainge_monsa.pdf" }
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

        val viewIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, "application/pdf")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val startedViewer = runCatching {
            context.startActivity(viewIntent)
            true
        }.getOrDefault(false)

        if (!startedViewer) {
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
    }

    private fun formatTodayIndonesia(): String {
        val cal = Calendar.getInstance()
        val day = cal.get(Calendar.DAY_OF_MONTH)
        val month = MONTH_NAMES_ID.getOrElse(cal.get(Calendar.MONTH)) { "" }
        val year = cal.get(Calendar.YEAR)
        return "$day $month $year"
    }

    private fun wrapLines(
        paint: Paint,
        text: String,
        maxWidth: Float,
        maxLines: Int,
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
                    lines.add(word)
                    current = StringBuilder()
                }
                if (lines.size >= maxLines) break
            }
        }
        if (current.isNotEmpty() && lines.size < maxLines) {
            lines.add(current.toString())
        }
        return lines.ifEmpty { listOf("-") }
    }
}
