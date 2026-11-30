import { jsPDF } from 'jspdf';

export const MANUAL_VERSION = 'v2.2.3';

export const USER_MANUAL_CATALOG = [
  {
    id: 'guru',
    audience: 'Guru, Tim TPPK, Kepala Sekolah & Admin Sekolah',
    shortAudience: 'Guru & Staf Sekolah',
    title: 'Manual Penggunaan Aplikasi — Panduan Guru & Staf',
    subtitle:
      'Panduan operasional lengkap pengelolaan pengaduan sekolah, tindak lanjut Tim TPPK, ekspor laporan bulanan PDF, dan keamanan sesi Admin.',
    filename: 'Manual_Penggunaan_Guru_TPPK_SI-PAKAINGE_MONSA.pdf',
    badge: 'Edisi Staf & Pendidik',
    estimatedPages: 3,
    documentCode: 'MAN-GURU-MONSA-2026',
    highlights: [
      'Login Admin (admin) vs Email Terdaftar Staf & Google Sign-In',
      'Tindak Lanjut Pengaduan, SLA Darurat Anak & Prioritas Rentan',
      'Ekspor Laporan Statistik Bulanan PDF A4 untuk Dinas Pendidikan',
      'Mode Offline Firestore & Auto-Logout Keamanan Admin 15 Menit',
    ],
    chapters: [
      {
        number: '1',
        title: 'Akses Masuk & Pembedaan Akun Sekolah',
        summary: 'Pastikan peran akun sesuai agar langsung diarahkan ke Dashboard yang tepat.',
        steps: [
          'Khusus Admin Sekolah: masukkan username "admin" (tanpa format email) beserta kata sandi pada formulir Masuk Akun untuk langsung membuka Dashboard Admin.',
          'Khusus Kepala Sekolah & Guru/Tim TPPK: gunakan alamat email resmi yang telah didaftarkan Admin (mis. nama@monsa.sch.id atau @belajar.id) atau masuk menggunakan Google Sign-In.',
          'Jika mengalami lupa kata sandi pada akun email terdaftar, tekan "Lupa Kata Sandi?" untuk menerima tautan pemulihan resmi dari Firebase Auth.',
          'Admin dapat menambah atau mencabut hak akses Kepala Sekolah dan Guru kapan saja melalui menu Kelola Akses Staf.',
        ],
        tip: 'Jangan bagikan kredensial Admin. Gunakan tombol Keluar saat selesai bekerja di perangkat bersama.',
      },
      {
        number: '2',
        title: 'Memantau Dashboard, KPI & Pencarian Global Arsip',
        summary: 'Dashboard menampilkan rekap harian, tren 7 hari, dan pencarian cepat lintas seluruh arsip.',
        steps: [
          'Periksa kartu KPI utama (Total, Terkirim, Diproses, Selesai) dan ketuk salah satu kartu untuk menyaring daftar pengaduan secara instan.',
          'Gunakan Pencarian Global Arsip berdasarkan Tanggal (rentang tanggal), Nama Pelapor/Kelas Siswa, atau Kata Kunci/Kode Tiket.',
          'Aktifkan filter "Arsip Selesai" untuk meninjau laporan yang telah tuntas sebagai bahan evaluasi layanan sekolah.',
          'Perhatikan label merah "Darurat Anak" dan lencana "Prioritas Rentan (LAKSA+)" yang membutuhkan respons prioritas tertinggi.',
        ],
        tip: 'Pada perangkat tablet atau layar lebar, bilah navigasi otomatis menyesuaikan menjadi Navigation Rail agar lebih nyaman dipindai.',
      },
      {
        number: '3',
        title: 'Verifikasi, Pembaruan Status & Balasan Resmi Pelapor',
        summary: 'Setiap pembaruan status otomatis mengirim notifikasi real-time ke akun pelapor.',
        steps: [
          'Ketuk kartu pengaduan untuk membuka rincian kronologi, lokasi kejadian, dan bukti lampiran (foto/suara jika tersedia).',
          'Pilih status penanganan terbaru: Diterima -> Diverifikasi Piket/TPPK -> Ditangani TPPK/Kepsek -> Selesai.',
          'Gunakan template balasan cepat sesuai peran atau ketik catatan tindak lanjut yang jelas, sopan, dan berorientasi solusi.',
          'Tekan "Kirim Balasan & Perbarui Status". Pelapor akan langsung menerima pemberitahuan status di aplikasi.',
        ],
        tip: 'Untuk laporan berstatus Anonim (UU PDP No. 27/2022), identitas pelapor disamarkan otomatis; fokuskan balasan pada solusi substantif.',
      },
      {
        number: '4',
        title: 'Ekspor Laporan Statistik Bulanan PDF (A4) Dinas Pendidikan',
        summary: 'Kepala Sekolah dan Admin dapat mencetak laporan bulanan siap tanda tangan dalam 1 klik.',
        steps: [
          'Buka panel "Ekspor Statistik Pengaduan Bulanan (PDF)" di Dashboard Kepala Sekolah atau Admin.',
          'Pilih periode bulan yang diinginkan, lalu sesuaikan Nomor Surat, Nama Kepala Sekolah, dan NIP pada menu Pengesahan bila diperlukan.',
          'Ketuk "Pratinjau Tabel Cetak" untuk memeriksa ringkasan kategori, distribusi mingguan, dan rincian tindak lanjut.',
          'Tekan "Simpan PDF" untuk mengunduh dokumen A4 ber-Kop Surat resmi UPTD SPF SDN Unggulan Mongisidi 1 Makassar.',
        ],
        tip: 'Dokumen PDF menyertakan blok verifikasi digital dan kolom pengesahan Kepala Sekolah siap kirim ke Dinas Pendidikan.',
      },
      {
        number: '5',
        title: 'Mode Offline, Sinkronisasi Otomatis & Keamanan Sesi Admin',
        summary: 'Aplikasi tetap tangguh saat jaringan sekolah tidak stabil serta menjaga keamanan data sensitif.',
        steps: [
          'Persistensi offline Firestore aktif otomatis sejak aplikasi dibuka sehingga daftar pengaduan tersimpan aman di cache perangkat saat offline.',
          'Pembaruan yang dibuat saat koneksi terputus akan ditandai "Menunggu Sinkron" dan diunggah otomatis begitu internet tersambung kembali.',
          'Demi keamanan, Dashboard Admin menerapkan batas waktu sesi otomatis selama 15 menit tanpa aktivitas.',
          'Pada 2 menit terakhir sebelum keluar otomatis, muncul peringatan hitung mundur dengan tombol "Perpanjang Sesi" jika Admin masih aktif bekerja.',
        ],
        tip: 'Selalu pastikan koneksi internet stabil sebelum mengekspor rekap bulanan akhir periode agar seluruh data terbaru telah tersinkron.',
      },
    ],
  },
  {
    id: 'orang_tua',
    audience: 'Orang Tua, Wali Murid, Siswa & Masyarakat Umum',
    shortAudience: 'Orang Tua & Siswa',
    title: 'Manual Penggunaan Aplikasi — Panduan Orang Tua & Siswa',
    subtitle:
      'Panduan praktis cara masuk, mengirim pengaduan/aspirasi secara aman (termasuk mode Anonim & Offline), melacak tiket, dan fitur ramah disabilitas.',
    filename: 'Manual_Penggunaan_OrangTua_Siswa_SI-PAKAINGE_MONSA.pdf',
    badge: 'Edisi Orang Tua & Pelapor',
    estimatedPages: 3,
    documentCode: 'MAN-ORTU-MONSA-2026',
    highlights: [
      'Cara Masuk Akun Terdaftar, Google Sign-In & Pendaftaran Non-Wali',
      'Langkah Kirim Pengaduan, Mode Anonim UU PDP & Prioritas Rentan',
      'Kirim Laporan Saat Offline & Sinkronisasi Otomatis ke Sekolah',
      'Lacak Tiket, Baca Balasan Sekolah, Aksesibilitas Aa+ & Asisten AI',
    ],
    chapters: [
      {
        number: '1',
        title: 'Cara Masuk & Pendaftaran Akun Pelapor',
        summary: 'Gunakan email terdaftar atau akun Google Anda untuk mengakses seluruh layanan pengaduan.',
        steps: [
          'Buka aplikasi SI-PAKAINGE MONSA dan pilih tab "Masuk Akun".',
          'Masukkan alamat email terdaftar dan kata sandi Anda, lalu tekan "Masuk dengan Akun Terdaftar", atau tekan "Masuk dengan Google".',
          'Bagi masyarakat umum yang tidak memiliki anak bersekolah di SDN Unggulan Mongisidi 1, buka tab "Daftar Non-Wali", centang pernyataan konfirmasi, lalu daftar menggunakan email atau Google.',
          'Jika lupa kata sandi, tekan "Lupa Kata Sandi?" dan masukkan email terdaftar untuk menerima tautan pengaturan ulang.',
        ],
        tip: 'Pastikan format penulisan email benar (contoh: ibu.siti@gmail.com) agar tombol masuk langsung aktif.',
      },
      {
        number: '2',
        title: 'Mengirim Pengaduan atau Aspirasi Layanan Sekolah',
        summary: 'Sampaikan laporan atau saran perbaikan sekolah dengan mudah dan terstruktur.',
        steps: [
          'Dari Dashboard Beranda, ketuk tombol "Buat Pengaduan" atau pilih tab "Lapor" di menu bagian bawah.',
          'Pilih kategori pengaduan yang sesuai (mis. Fasilitas/Toilet/Kantin, Layanan Pembelajaran, Perundungan/TPPK, Pungutan/Seragam, atau Inklusi).',
          'Tentukan tingkat urgensi (Biasa, Penting, atau Darurat Anak), isi lokasi kejadian, dan tuliskan kronologi minimal 5 karakter.',
          'Anda dapat menambahkan foto bukti melalui Android Photo Picker yang aman tanpa perlu membuka seluruh akses galeri.',
          'Tekan "Kirim Pengaduan". Sistem akan langsung menerbitkan Kode Tiket resmi (contoh: ADU-MONSA-XXXXX).',
        ],
        tip: 'Simpan Kode Tiket dan PIN Pelacakan Anda untuk memantau perkembangan penanganan kapan saja.',
      },
      {
        number: '3',
        title: 'Privasi Anonim (UU PDP) & Jalur Prioritas Kelompok Rentan',
        summary: 'Identitas pelapor dilindungi penuh dan layanan ramah inklusi selalu diutamakan.',
        steps: [
          'Aktifkan opsi "Sembunyikan Identitas Pelapor (Anonim UU PDP No. 27/2022)" bila Anda tidak ingin nama ditampilkan kepada pihak lain.',
          'Aktifkan "Jalur Prioritas Kelompok Rentan / Disabilitas (LAKSA+)" untuk laporan terkait siswa disabilitas, lansia, ibu hamil/menyusui, atau kebutuhan khusus.',
          'Laporan dengan prioritas rentan atau darurat anak otomatis diteruskan langsung ke Tim TPPK, Tim Inklusi, dan Kepala Sekolah.',
        ],
        tip: 'Seluruh data pengaduan dienkripsi melalui HTTPS/TLS dan tidak pernah digunakan untuk keperluan komersial.',
      },
      {
        number: '4',
        title: 'Melapor Saat Offline & Sinkronisasi Otomatis',
        summary: 'Tidak ada sinyal bukan penghalang — laporan Anda tetap tercatat aman di perangkat.',
        steps: [
          'Jika koneksi internet sedang terputus, Anda tetap dapat mengisi dan mengirim formulir pengaduan seperti biasa.',
          'Aplikasi akan menyimpan laporan ke cache offline Firestore dan menampilkan resi "Tersimpan di Cache Offline" beserta lencana "Menunggu Sinkron".',
          'Begitu koneksi internet atau Wi-Fi kembali aktif, laporan akan dikirim otomatis ke server sekolah tanpa perlu mengetik ulang.',
        ],
        tip: 'Riwayat pengaduan yang pernah dibuka tetap dapat dibaca meski perangkat berada dalam mode pesawat atau tanpa kuota.',
      },
      {
        number: '5',
        title: 'Memantau Status, Aksesibilitas Lansia & Asisten AI MONSA',
        summary: 'Pantau balasan resmi sekolah serta sesuaikan tampilan layar agar nyaman dibaca.',
        steps: [
          'Buka tab "Pantau" atau "Riwayat Cloud" untuk melihat status terkini (Diterima -> Diverifikasi -> Ditangani -> Selesai) dan membaca balasan resmi Guru/Kepala Sekolah.',
          'Gunakan tombol "Aa+" di pojok kanan atas untuk memperbesar huruf (ramah lansia), ikon Kontras untuk mode Kontras Tinggi, atau tombol Bahasa untuk Bahasa Makassar-Indonesia (Sipakainge).',
          'Ketuk tombol "Tanya Asisten AI" bila membutuhkan panduan cepat terkait SOP layanan, jadwal sekolah, atau cara melapor.',
        ],
        tip: 'Setelah laporan berstatus Selesai, berikan penilaian kepuasan layanan (IKM) untuk membantu sekolah meningkatkan mutu pelayanan.',
      },
    ],
  },
];

export const OPERATIONAL_FAQS = [
  {
    id: 'login-admin-vs-email',
    audience: 'guru',
    question: 'Mengapa akun Admin tidak perlu format email, sedangkan Guru & Orang Tua wajib email?',
    answer:
      'Sesuai kebijakan akses SI-PAKAINGE MONSA, akun Admin Utama menggunakan username khusus "admin" agar langsung masuk ke Dashboard Admin tanpa diarahkan ke pemilih akun Google. Sementara Kepala Sekolah, Guru/TPPK, Orang Tua/Wali, dan Siswa wajib menggunakan email terdaftar agar peran dan riwayat aduannya terverifikasi akurat.',
  },
  {
    id: 'offline-submission',
    audience: 'all',
    question: 'Apakah pengaduan tetap bisa dikirim saat internet mati atau sinyal lemah?',
    answer:
      'Ya. Firestore offline persistence aktif otomatis sejak aplikasi dibuka. Laporan Anda langsung disimpan di cache perangkat dengan lencana "Menunggu Sinkron" dan akan terkirim otomatis ke sekolah segera setelah koneksi internet kembali.',
  },
  {
    id: 'admin-timeout',
    audience: 'guru',
    question: 'Mengapa Dashboard Admin otomatis keluar setelah 15 menit tidak digunakan?',
    answer:
      'Ini adalah fitur keamanan otomatis untuk melindungi data pengaduan sensitif bila perangkat ditinggalkan tanpa pengawasan. Dua menit sebelum keluar otomatis, layar menampilkan peringatan hitung mundur dengan tombol "Perpanjang Sesi".',
  },
  {
    id: 'anonymous-privacy',
    audience: 'orang_tua',
    question: 'Apakah identitas saya aman jika melaporkan kejadian sensitif seperti perundungan?',
    answer:
      'Aman. Aktifkan sakelar "Sembunyikan Identitas Pelapor (Anonim UU PDP No. 27/2022)" sebelum mengirim laporan. Nama Anda disamarkan di daftar laporan dan laporan Darurat Anak langsung diarahkan ke Tim TPPK & Kepala Sekolah.',
  },
  {
    id: 'forgot-password',
    audience: 'all',
    question: 'Bagaimana jika Guru atau Orang Tua lupa kata sandi akun terdaftar?',
    answer:
      'Pada halaman Masuk, tekan "Lupa Kata Sandi?" lalu masukkan email terdaftar Anda. Sistem akan mengirim tautan pemulihan kata sandi aman ke kotak masuk atau folder spam email Anda.',
  },
  {
    id: 'monthly-pdf',
    audience: 'guru',
    question: 'Bagaimana cara mencetak rekap pengaduan bulanan untuk laporan ke Dinas Pendidikan?',
    answer:
      'Masuk sebagai Kepala Sekolah atau Admin Sekolah, buka Dashboard, lalu gunakan kartu "Ekspor Statistik Pengaduan Bulanan (PDF)". Pilih bulan, periksa pratinjau tabel A4, dan ketuk "Simpan PDF".',
  },
];

export function getUserManualCatalog() {
  return USER_MANUAL_CATALOG;
}

export function getUserManualById(manualId) {
  return USER_MANUAL_CATALOG.find((item) => item.id === manualId) || USER_MANUAL_CATALOG[0];
}

function safeText(value, fallback = '-') {
  const cleaned = String(value ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

function formatDateIndonesia(date = new Date()) {
  try {
    return date.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return '2026';
  }
}

/**
 * Generates an official multi-page A4 PDF User Manual for either Teachers/Staff ('guru')
 * or Parents/Students ('orang_tua') using jsPDF.
 */
export function generateUserManualPdfDocument(manualId, options = {}) {
  const manual = getUserManualById(manualId);
  const schoolName = safeText(
    options.schoolName,
    'UPTD SPF SD NEGERI UNGGULAN MONGISIDI 1 MAKASSAR'
  );
  const schoolAddress = safeText(
    options.schoolAddress,
    'Jl. R.W. Monginsidi No. 13, Maricaya Baru, Kec. Makassar, Kota Makassar 90142 · NPSN 40313912'
  );
  const generatedDate = formatDateIndonesia(options.now || new Date());

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 20;

  const NAVY = [11, 45, 82];
  const TEAL = [14, 116, 144];
  const AMBER = [180, 83, 9];
  const SLATE_DARK = [15, 23, 42];
  const SLATE_MUTED = [71, 85, 105];
  const LIGHT_BG = [248, 250, 252];
  const TINT_BLUE = [239, 246, 255];
  const TINT_AMBER = [255, 251, 235];
  const BORDER = [203, 213, 225];

  let y = 13;

  const drawContinuationHeader = () => {
    doc.setFillColor(...NAVY);
    doc.rect(0, 0, pageWidth, 10, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(255, 255, 255);
    doc.text(`SI-PAKAINGE MONSA · ${manual.title}`, marginX, 6.6);
    doc.setFont('helvetica', 'normal');
    doc.text(manual.documentCode, pageWidth - marginX, 6.6, { align: 'right' });
    y = 16;
  };

  const ensureSpace = (neededMm) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      drawContinuationHeader();
    }
  };

  // --- OFFICIAL SCHOOL KOP SURAT ---
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, 4.5, 'F');
  doc.setFillColor(...TEAL);
  doc.rect(0, 4.5, pageWidth, 1.4, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...SLATE_MUTED);
  doc.text('PEMERINTAH KOTA MAKASSAR · DINAS PENDIDIKAN', pageWidth / 2, y, { align: 'center' });
  y += 4.8;

  doc.setFontSize(12.2);
  doc.setTextColor(...NAVY);
  doc.text(schoolName.toUpperCase(), pageWidth / 2, y, { align: 'center' });
  y += 4.3;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(schoolAddress, pageWidth / 2, y, { align: 'center' });
  y += 3.4;

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.75);
  doc.line(marginX, y, pageWidth - marginX, y);
  doc.setLineWidth(0.25);
  doc.line(marginX, y + 1.1, pageWidth - marginX, y + 1.1);
  y += 6.5;

  // --- COVER / TITLE HERO BOX ---
  const heroHeight = 31;
  doc.setFillColor(...NAVY);
  doc.roundedRect(marginX, y, contentWidth, heroHeight, 3, 3, 'F');
  doc.setFillColor(251, 191, 36);
  doc.roundedRect(marginX + 5, y + 4.5, 42, 5.2, 2.5, 2.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...NAVY);
  doc.text(manual.badge.toUpperCase(), marginX + 26, y + 8, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text(manual.title, marginX + 5, y + 15.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(207, 250, 254);
  const subtitleLines = doc.splitTextToSize(manual.subtitle, contentWidth - 10);
  doc.text(subtitleLines.slice(0, 2), marginX + 5, y + 21.5);

  doc.setFontSize(7.1);
  doc.setTextColor(186, 230, 253);
  doc.text(
    `Sasaran: ${manual.audience}  ·  Versi ${MANUAL_VERSION}  ·  Diperbarui ${generatedDate}`,
    marginX + 5,
    y + 28.5
  );
  y += heroHeight + 6;

  // --- QUICK OVERVIEW BOX ---
  const overviewH = 22;
  doc.setFillColor(...TINT_BLUE);
  doc.setDrawColor(...TEAL);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, y, contentWidth, overviewH, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text('CAKUPAN PANDUAN OPERASIONAL', marginX + 4.5, y + 5.6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...SLATE_DARK);
  manual.highlights.forEach((hl, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const xPos = marginX + 4.5 + col * (contentWidth / 2 - 2);
    const yPos = y + 11.2 + row * 5.6;
    doc.text(`• ${hl}`, xPos, yPos, { maxWidth: contentWidth / 2 - 8 });
  });
  y += overviewH + 7;

  // --- CHAPTERS ---
  manual.chapters.forEach((chapter) => {
    // Estimate header + first step height to avoid orphaned chapter headers
    ensureSpace(34);

    // Section heading bar
    doc.setFillColor(...LIGHT_BG);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.roundedRect(marginX, y, contentWidth, 12.5, 2, 2, 'FD');
    doc.setFillColor(...TEAL);
    doc.roundedRect(marginX, y, 2.2, 12.5, 1, 1, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.4);
    doc.setTextColor(...NAVY);
    doc.text(`BAB ${chapter.number}. ${chapter.title}`, marginX + 5.5, y + 5.6);

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(chapter.summary, marginX + 5.5, y + 10.3, { maxWidth: contentWidth - 10 });
    y += 15.2;

    // Numbered steps
    chapter.steps.forEach((step, idx) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.3);
      const stepLines = doc.splitTextToSize(step, contentWidth - 13);
      const blockH = Math.max(7.2, stepLines.length * 4.1 + 2.4);
      ensureSpace(blockH);

      doc.setFillColor(...NAVY);
      doc.circle(marginX + 4.2, y + 2.4, 2.3, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(255, 255, 255);
      doc.text(String(idx + 1), marginX + 4.2, y + 3.4, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.3);
      doc.setTextColor(...SLATE_DARK);
      doc.text(stepLines, marginX + 9.2, y + 3.2);
      y += blockH + 1.2;
    });

    // Operational Tip callout
    if (chapter.tip) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      const tipLines = doc.splitTextToSize(`Tips Operasional: ${chapter.tip}`, contentWidth - 10);
      const tipH = tipLines.length * 3.8 + 5.2;
      ensureSpace(tipH + 3);
      doc.setFillColor(...TINT_AMBER);
      doc.setDrawColor(245, 158, 11);
      doc.setLineWidth(0.25);
      doc.roundedRect(marginX + 2, y + 0.5, contentWidth - 4, tipH, 2, 2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(...AMBER);
      doc.text(tipLines, marginX + 5.5, y + 4.5);
      y += tipH + 5.5;
    } else {
      y += 4;
    }
  });

  // --- HELPDESK CONTACT FOOTER BOX ---
  ensureSpace(28);
  doc.setFillColor(...LIGHT_BG);
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, y, contentWidth, 23, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...NAVY);
  doc.text('PUSAT BANTUAN & HELPDESK RESMI SEKOLAH', marginX + 5, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.7);
  doc.setTextColor(...SLATE_DARK);
  doc.text(
    '• Email Resmi Sekolah: sdnungmongisidi1@gmail.com   ·   Jam Layanan: Senin–Sabtu, 07.30–14.00 WITA',
    marginX + 5,
    y + 11.8
  );
  doc.text(
    '• Alamat Loket Pengaduan Langsung: Jl. R.W. Monginsidi No. 13, Maricaya Baru, Kec. Makassar',
    marginX + 5,
    y + 16.5
  );
  doc.text(
    '• Kanal Nasional Terintegrasi: SP4N-LAPOR! (lapor.go.id) · Layanan Ramah Disabilitas & Kelompok Rentan (LAKSA+)',
    marginX + 5,
    y + 21.0
  );

  // --- PAGE FOOTERS ---
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(
      `SI-PAKAINGE MONSA · ${manual.documentCode} (${MANUAL_VERSION}) · UPTD SPF SDN Unggulan Mongisidi 1 Makassar`,
      marginX,
      pageHeight - 8.5
    );
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...NAVY);
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 8.5, {
      align: 'right',
    });
  }

  return { doc, manual, pageCount: totalPages };
}

/**
 * Generates an in-memory Blob URL so the UI can expose a real downloadable <a href download> link.
 */
export function createUserManualPdfBlobUrl(manualId, options = {}) {
  const { doc, manual, pageCount } = generateUserManualPdfDocument(manualId, options);
  const blob = doc.output('blob');
  const url =
    typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
      ? URL.createObjectURL(blob)
      : '';
  return {
    url,
    blob,
    filename: manual.filename,
    sizeBytes: blob?.size || 0,
    pageCount,
    manual,
  };
}

/**
 * Triggers a direct PDF manual download (uses Android WebView native bridge when embedded,
 * or standard browser file download otherwise).
 */
export function downloadUserManualPdf(manualId, options = {}) {
  const { doc, manual, pageCount } = generateUserManualPdfDocument(manualId, options);

  if (
    typeof window !== 'undefined' &&
    window.MonsaAndroid &&
    typeof window.MonsaAndroid.saveBase64File === 'function'
  ) {
    const dataUri = doc.output('datauristring');
    const commaIdx = dataUri.indexOf(',');
    const base64 = commaIdx >= 0 ? dataUri.slice(commaIdx + 1) : dataUri;
    window.MonsaAndroid.saveBase64File(manual.filename, 'application/pdf', base64);
    return { filename: manual.filename, mode: 'android_bridge', manual, pageCount };
  }

  doc.save(manual.filename);
  return { filename: manual.filename, mode: 'browser_download', manual, pageCount };
}
