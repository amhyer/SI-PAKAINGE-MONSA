# PROSEDUR OPERASIONAL STANDAR (SOP)
## Pendaftaran, Verifikasi Identitas, dan Pengelolaan Akun Admin & Kepala Sekolah di Firebase Firestore

| Informasi Dokumen | Keterangan |
| :--- | :--- |
| **Kode Dokumen** | `SOP-MONSA-IAM-001` |
| **Versi** | `1.0` |
| **Unit Kerja** | UPTD SPF SD Negeri Unggulan Mongisidi 1 Makassar (NPSN: `40313912`) |
| **Sistem Aplikasi** | **Si-Pakainge Monsa** (`id.makassar.monsalapor`) |
| **Infrastruktur Data** | Cloud Firestore (`ai-studio-android-sipakain-41c1e805-5438-42c1-b845-fd33812e9422`) |
| **Penanggung Jawab** | Admin Utama Sekolah & Kepala Sekolah |
| **Klasifikasi** | Internal Sekolah — Wajib Dipatuhi Sebelum Pemberian Hak Akses Administratif |

---

## 1. Tujuan & Ruang Lingkup

### 1.1 Tujuan
Dokumen SOP ini menetapkan standar baku untuk **memverifikasi identitas pengguna**, **mendaftarkan**, **mengubah**, **mengaudit**, dan **mencabut** hak akses akun **Admin Sekolah**, **Kepala Sekolah**, dan **Guru/Tim TPPK** pada database **Firebase Cloud Firestore** aplikasi **Si-Pakainge Monsa**.

Prosedur ini dirancang untuk:
1. Mencegah pemberian hak akses administratif kepada pihak yang tidak berwenang (*unauthorized privilege escalation*).
2. Menjaga kerahasiaan laporan pengaduan warga sekolah, terutama laporan anonim, kasus perundungan/kekerasan anak, dan data kelompok rentan.
3. Menyediakan jejak akuntabilitas (*audit trail*) atas setiap akun staf yang diberi atau dicabut hak aksesnya.

### 1.2 Ruang Lingkup
Berlaku bagi seluruh personel UPTD SPF SD Negeri Unggulan Mongisidi 1 Makassar yang terlibat dalam pengelolaan akses aplikasi, yaitu:
- **Admin Utama Sekolah** (pemegang kunci akses permanen).
- **Admin Sekolah Tambahan / Operator Sekolah**.
- **Kepala Sekolah**.
- **Guru / Tim Pencegahan dan Penanganan Kekerasan (TPPK)**.

---

## 2. Prinsip Keamanan & Matriks Hak Akses (RBAC)

Setiap pemberian hak akses wajib mengikuti prinsip **Hak Akses Minimal (*Least Privilege*)** — pengguna hanya diberikan peran terendah yang diperlukan untuk menjalankan tugas resminya.

| Peran Aplikasi | Nilai `role` di Firestore | Sumber Otorisasi | Hak Akses Utama | Batasan Keamanan |
| :--- | :--- | :--- | :--- | :--- |
| **Admin Utama** | `admin` | Terkunci permanen di `firestore.rules` (`amhyer21091993@gmail.com`) | Seluruh akses dashboard, kelola peran staf (`schoolStaffRoles`), pantau & tindak lanjuti pengaduan, hapus token FCM staf | Tidak dapat dihapus lewat aplikasi maupun rules Firestore |
| **Admin Sekolah Tambahan** | `admin` | Dokumen `schoolStaffRoles/{emailLower}` | Sama seperti Admin Utama untuk operasional harian & manajemen daftar staf | Hanya dapat didaftarkan/dicabut oleh Admin Utama atau Admin aktif; dilarang membagikan akun |
| **Kepala Sekolah** | `kepala_sekolah` | Dokumen `schoolStaffRoles/{emailLower}` | Melihat seluruh pengaduan sekolah, memberi tindak lanjut/balasan resmi, mengekspor laporan statistik PDF bulanan ke Dinas Pendidikan, menerima notifikasi FCM | Tidak dapat menambah/mengubah/menghapus dokumen `schoolStaffRoles` |
| **Guru / Tim TPPK** | `guru` | Dokumen `schoolStaffRoles/{emailLower}` | Melihat seluruh pengaduan sekolah, mencari arsip aduan, memfilter status, memberi balasan tindak lanjut resmi, menerima notifikasi FCM | Tidak dapat mengelola peran staf; tidak memiliki akses administratif koleksi peran |
| **Pelapor (Orang Tua / Siswa)** | *(tanpa dokumen staf)* | Default otomatis setelah Google Sign-In | Membuat pengaduan pribadi/anonim & memantau riwayat aduan miliknya sendiri | Diblokir oleh `firestore.rules` untuk membaca pengaduan pengguna lain atau menulis ke `schoolStaffRoles` |

---

## 3. Arsitektur & Skema Teknis di Firebase Firestore

### 3.1 Identitas Database & Koleksi
- **Named Firestore Database ID**: `ai-studio-android-sipakain-41c1e805-5438-42c1-b845-fd33812e9422` *(Penting: **jangan** menggunakan database `(default)`)*
- **Nama Koleksi**: `schoolStaffRoles`
- **Format Document ID (`emailKey`)**: Alamat email akun Google **huruf kecil seluruhnya (*lowercase*)**, tanpa spasi di awal/akhir, panjang 5–150 karakter, sesuai pola email valid (contoh: `kepsek.mongisidi1@belajar.id`).

### 3.2 Skema Field Dokumen `schoolStaffRoles/{emailKey}`
Aturan keamanan `firestore.rules` memvalidasi secara ketat daftar field dan tipe datanya. Penulisan yang tidak sesuai skema akan otomatis ditolak oleh server Firebase.

| Nama Field | Tipe Data Firestore | Wajib? | Aturan Validasi di `firestore.rules` | Contoh Nilai |
| :--- | :--- | :---: | :--- | :--- |
| `email` | `string` | **Ya** | Harus **sama persis** dengan Document ID (`emailKey`, huruf kecil) dan tidak dapat diubah saat `update` | `"kepsek.mongisidi1@belajar.id"` |
| `displayName` | `string` | **Ya** | Panjang 1–100 karakter; nama lengkap resmi sesuai SK | `"Andi Windayani, S.Pd., M.Pd."` |
| `role` | `string` | **Ya** | Hanya menerima nilai exact: `"admin"`, `"kepala_sekolah"`, atau `"guru"` | `"kepala_sekolah"` |
| `unitLabel` | `string` | Opsional | Maksimal 80 karakter; keterangan jabatan, unit, atau kelas | `"Kepala Sekolah"` / `"Tim TPPK"` |
| `assignedByEmail` | `string` | Opsional (Disarankan) | Maksimal 150 karakter; email Admin yang mendaftarkan (jejak audit) | `"amhyer21091993@gmail.com"` |
| `createdAt` | `timestamp` | **Ya** | Waktu server saat pembuatan (`<= request.time`); bersifat permanen (*immutable*) saat `update` | *Server Timestamp* |
| `updatedAt` | `timestamp` | **Ya** | Waktu server saat terakhir diperbarui (`<= request.time`) | *Server Timestamp* |

### 3.3 Pengaman Otomatis pada `firestore.rules`
1. **Wajib Email Terverifikasi**: Fungsi `hasVerifiedEmail()` mewajibkan `request.auth.token.email_verified == true` dari Google Sign-In. Akun tanpa verifikasi email tidak dapat mengaktifkan hak akses staf.
2. **Anti-Eskalasi Mandiri**: Pengguna biasa tidak bisa mengubah field `role` pada profil `users/{uid}` maupun membuat dokumen di `schoolStaffRoles`.
3. **Proteksi Admin Utama**: Penghapusan dokumen untuk `amhyer21091993@gmail.com` diblokir di tingkat rules dan kode aplikasi.

---

## 4. Tahap 1 — Prosedur Verifikasi Identitas (Pra-Otorisasi)

**LARANGAN:** Admin **dilarang keras** mendaftarkan email baru ke koleksi `schoolStaffRoles` hanya berdasarkan pesan WhatsApp/telepon tanpa verifikasi dokumen dan konfirmasi identitas langsung.

### 4.1 Persyaratan Dokumen Resmi
Pemohon hak akses wajib menyerahkan/menunjukkan salah satu dokumen pendukung berikut kepada Admin Utama:
- **Untuk peran `kepala_sekolah`**: Salinan/nomor SK Pengangkatan atau Surat Tugas Kepala Sekolah UPTD SPF SD Negeri Unggulan Mongisidi 1 Makassar yang masih berlaku + kartu identitas/NIP.
- **Untuk peran `admin`**: Surat Penunjukan Resmi Operator/Admin Aplikasi Si-Pakainge Monsa yang ditandatangani Kepala Sekolah.
- **Untuk peran `guru`**: SK Pembagian Tugas Mengajar atau SK Tim TPPK tahun pelajaran berjalan.

### 4.2 Verifikasi Akun Google & Kepemilikan Perangkat
Sebelum memasukkan email ke Firestore, Admin wajib memastikan 4 hal berikut:
1. **Prioritas Domain Resmi**: Utamakan akun belajar resmi Kemendikbudristek (`@belajar.id`). Jika menggunakan `@gmail.com` pribadi, pastikan akun tersebut aktif dan digunakan eksklusif oleh yang bersangkutan (bukan akun bersama/keluarga).
2. **Verifikasi Ejaan Langsung (*Out-of-Band Check*)**: Cek langsung alamat email di perangkat milik pemohon (pada menu *Pengaturan Akun Google* atau halaman login aplikasi) untuk menghindari salah ketik (*typo*) yang berisiko memberikan akses ke email milik orang lain.
3. **Wajib Verifikasi 2 Langkah (2FA)**: Khusus untuk peran **`admin`** dan **`kepala_sekolah`**, pemohon **wajib mengaktifkan Verifikasi 2 Langkah (*2-Step Verification*)** di [myaccount.google.com/security](https://myaccount.google.com/security) dan memasang kunci layar (*PIN/biometrik*) pada ponselnya.
4. **Persetujuan Berjenjang (*Dual-Control*)**:
   - Pendaftaran **Guru/TPPK**: Diverifikasi oleh Admin dan diketahui Kepala Sekolah.
   - Pendaftaran **Kepala Sekolah** atau **Admin Tambahan**: Wajib diverifikasi tatap muka oleh **Admin Utama** (`amhyer21091993@gmail.com`) dengan dasar SK resmi.

### 4.3 Daftar Periksa (*Checklist*) Pra-Pendaftaran
Pastikan seluruh butir di bawah ini bernilai **YA** sebelum melanjutkan ke Tahap 2:
- [ ] Identitas pemohon terverifikasi sesuai SK/Surat Tugas yang masih berlaku.
- [ ] Alamat email Google milik pemohon sudah diperiksa ejaannya huruf demi huruf (*lowercase*).
- [ ] Pemohon menggunakan akun pribadi/dinas (bukan akun bersama).
- [ ] Akun Google pemohon untuk peran `admin` / `kepala_sekolah` telah mengaktifkan 2FA & kunci layar perangkat.
- [ ] Peran yang diajukan sesuai prinsip *Least Privilege* (tidak memberi `admin` jika cukup `kepala_sekolah` atau `guru`).
- [ ] Data permohonan dicatat dalam **Log Register Akses Sekolah** (lihat Lampiran).

---

## 5. Tahap 2 — Prosedur Pendaftaran & Pembaruan Akun

### 5.1 Jalur A (Utama & Direkomendasikan): Melalui Aplikasi Android Si-Pakainge Monsa
Jalur ini **wajib diprioritaskan** karena aplikasi secara otomatis menormalkan huruf kecil pada email, memvalidasi skema, mengisi `assignedByEmail`, dan menerapkan `serverTimestamp()`.

1. Buka aplikasi **Si-Pakainge Monsa** di perangkat Android dan masuk menggunakan akun Google **Admin Utama** (`amhyer21091993@gmail.com`) atau Admin Sekolah terdaftar.
2. Pada halaman Dashboard Admin, ketuk tombol **Kelola Akses Kepsek & Guru** untuk membuka lembar **Kelola Akses Sekolah**.
3. Pada bagian formulir **Tambah atau Perbarui Akses Staf**, isi kolom berikut:
   - **Email Google Staf \***: Ketik alamat email Google yang sudah diverifikasi pada Tahap 1 (contoh: `kepsek@belajar.id`).
   - **Nama Lengkap \***: Ketik nama lengkap resmi beserta gelar sesuai SK (contoh: `Andi Windayani, S.Pd., M.Pd.`).
   - **Peran Akses Sekolah**: Pilih chip peran yang tepat (**Kepala Sekolah**, **Guru / TPPK**, atau **Admin Sekolah**).
   - **Jabatan / Unit / Kelas (Opsional)**: Isi keterangan jabatan resmi (contoh: `Kepala Sekolah`, `Operator Admin Sekolah`, atau `Ketua Tim TPPK`).
4. Periksa ulang ejaan email dan pilihan peran, lalu ketuk **Simpan Akses Staf**.
5. Pastikan muncul notifikasi berhasil berwarna hijau dan nama staf tampil pada bagian **Daftar Staf Terdaftar** dengan lencana peran yang sesuai.

> **Catatan Pembaruan Peran:** Untuk mengubah jabatan atau peran staf yang sudah terdaftar, cukup ketuk kartu nama staf pada **Daftar Staf Terdaftar** (formulir akan terisi otomatis), ubah peran/unit, lalu ketuk **Simpan Akses Staf**.

---

### 5.2 Jalur B (Darurat / Alternatif): Melalui Firebase Console
Gunakan jalur ini **hanya** apabila Admin Utama sedang tidak memiliki akses ke aplikasi Android atau saat melakukan pemulihan darurat.

1. Masuk ke **Firebase Console** menggunakan akun pengelola proyek Firebase sekolah, lalu buka proyek **Si-Pakainge Monsa**.
2. Di menu kiri, pilih **Build → Firestore Database**.
3. **KRITIS:** Pada dropdown pemilih database di bagian atas halaman Data, pilih database bernama:
   `ai-studio-android-sipakain-41c1e805-5438-42c1-b845-fd33812e9422`
   *(Jangan menambahkan data di database `(default)` karena aplikasi tidak membacanya).*
4. Buka koleksi **`schoolStaffRoles`** (atau klik *Start collection* jika belum ada).
5. Klik **Add document**, lalu isi dengan sangat teliti:
   - **Document ID**: Masukkan alamat email Google **huruf kecil semua** (mis. `nama.kepsek@belajar.id`).
   - Tambahkan field-field berikut:
     - `email` (`string`): **sama persis** dengan Document ID (`nama.kepsek@belajar.id`).
     - `displayName` (`string`): Nama lengkap resmi staf.
     - `role` (`string`): Salah satu dari `admin`, `kepala_sekolah`, atau `guru` (huruf kecil, tanpa spasi).
     - `unitLabel` (`string`): Jabatan/unit resmi (mis. `Kepala Sekolah`).
     - `assignedByEmail` (`string`): Email Admin yang melakukan pendaftaran (mis. `amhyer21091993@gmail.com`).
     - `createdAt` (`timestamp`): Pilih tanggal & waktu saat ini (tidak boleh di masa depan).
     - `updatedAt` (`timestamp`): Pilih tanggal & waktu saat ini (tidak boleh di masa depan).
6. Klik **Save** dan pastikan tidak ada spasi tersembunyi di awal/akhir nilai field.

**Kesalahan Umum yang Harus Dihindari di Firebase Console:**
- Menggunakan huruf kapital pada Document ID atau field `email` → menyebabkan pencocokan peran gagal saat login.
- Memilih tipe `string` alih-alih `timestamp` pada `createdAt`/`updatedAt` → menyebabkan pembaruan dokumen di aplikasi gagal validasi rules.
- Menulis nilai `role` selain `admin`, `kepala_sekolah`, atau `guru` (mis. `"Kepala Sekolah"` dengan spasi/kapital) → peran tidak dikenali sistem.

---

## 6. Tahap 3 — Verifikasi Aktivasi (Pasca-Pendaftaran)

Setelah dokumen tersimpan di Firestore, lakukan pengujian aktivasi bersama pemilik akun:

1. Minta pengguna (Kepala Sekolah / Admin / Guru) membuka aplikasi **Si-Pakainge Monsa** dan masuk menggunakan tombol **Masuk dengan Google** memakai email yang telah didaftarkan. *(Jika sebelumnya sudah masuk, minta pengguna keluar/Sign Out terlebih dahulu lalu masuk kembali agar peran termuat penuh).*
2. Konfirmasi langsung pada layar pengguna bahwa:
   - Lencana peran (*role badge*) sesuai dengan peran yang didaftarkan (`Admin Sekolah`, `Kepala Sekolah`, atau `Guru / TPPK`).
   - Khusus **Kepala Sekolah**: Modul **Dashboard Kepala Sekolah** dan fitur **Ekspor Laporan PDF Bulanan** dapat diakses.
   - Khusus **Admin Sekolah**: Tombol **Kelola Akses Kepsek & Guru** tampil dan dapat membuka daftar staf.
   - Khusus **Guru/TPPK**: Hanya dapat melihat & menindaklanjuti pengaduan (tidak melihat tombol kelola peran staf).
3. Aktifkan izin notifikasi perangkat agar token **Firebase Cloud Messaging (FCM)** otomatis terdaftar di koleksi `staffFcmTokens/{userId}` untuk menerima peringatan pengaduan baru secara real-time.
4. Lengkapi tanggal aktivasi dan paraf pada **Log Register Akses Sekolah**.

---

## 7. Tahap 4 — Pencabutan Akses (*Offboarding*) & Mutasi

### 7.1 Ketentuan Waktu (SLA) Pencabutan Akses
| Kondisi Pemicu | Batas Waktu Pencabutan (SLA) |
| :--- | :--- |
| Indikasi peretasan akun Google, ponsel hilang/dicuri, atau penyalahgunaan akses | **Segera (maksimal 1 jam)** sejak laporan diterima |
| Kepala Sekolah / Admin / Guru mutasi, pensiun, atau berhenti dari tugas sekolah | **Maksimal 1×24 jam** sejak tanggal efektif SK/serah terima |
| Berakhirnya masa tugas SK Tim TPPK tahunan | **Maksimal 3 hari kerja** sejak SK baru terbit |

### 7.2 Langkah Pencabutan Akses
1. Masuk sebagai Admin di aplikasi **Si-Pakainge Monsa** → buka **Kelola Akses Sekolah**.
2. Cari nama staf pada **Daftar Staf Terdaftar**, lalu ketuk ikon hapus (tempat sampah) di sisi kanan baris staf tersebut.
3. Pada dialog konfirmasi **Cabut Akses Staf?**, pastikan nama dan email sudah benar, lalu ketuk **Cabut Akses**.
4. Sistem secara real-time menghapus dokumen `schoolStaffRoles/{emailKey}`. Akun tersebut **langsung turun tingkat menjadi pengguna biasa (`Pelapor`)** dan kehilangan akses membaca pengaduan seluruh sekolah.
5. **Pembersihan Notifikasi (Wajib untuk Offboarding)**:
   - Buka Firebase Console → Firestore Database (`ai-studio-android-sipakain-41c1e805-5438-42c1-b845-fd33812e9422`) → koleksi **`staffFcmTokens`**.
   - Cari dokumen dengan field `email` milik staf yang dicabut aksesnya, lalu **hapus dokumen token tersebut** agar perangkat mantan staf tidak lagi menerima push notification pengaduan baru.
6. Catat tanggal dan alasan pencabutan pada **Log Register Akses Sekolah**.

### 7.3 Prosedur Serah Terima Admin Utama
Karena email `amhyer21091993@gmail.com` terkunci permanen sebagai Admin Utama di `firestore.rules` dan kode aplikasi:
- Sebelum terjadi pergantian pengelola IT/Admin Utama sekolah, daftarkan terlebih dahulu calon pengganti sebagai `admin` melalui `schoolStaffRoles` agar operasional tidak terputus.
- Penggantian permanen email Admin Utama hanya dapat dilakukan oleh pengembang resmi melalui pembaruan `firestore.rules`, kode sumber aplikasi, dan proses deploy resmi (`deploy_firebase` + rilis APK baru) disertai Berita Acara Serah Terima dari Kepala Sekolah.

---

## 8. Tahap 5 — Audit Berkala & Penanganan Insiden

### 8.1 Audit Akses Semesteran (Setiap 6 Bulan)
Pada awal semester ganjil (Juli) dan genap (Januari), Admin Utama bersama Kepala Sekolah wajib melakukan audit daftar akses:
1. Buka seluruh isi koleksi `schoolStaffRoles` (melalui aplikasi atau Firebase Console).
2. Cocokkan setiap email dengan SK Kepegawaian dan SK Tim TPPK terbaru.
3. Pastikan jumlah akun dengan peran `admin` dibatasi minimal (**idealnya maksimal 2–3 orang**: 1 Admin Utama + 1–2 Admin Cadangan) dan peran `kepala_sekolah` hanya dimiliki oleh Kepala Sekolah aktif (1 akun).
4. Segera cabut akun yang sudah tidak aktif atau tidak lagi menjabat sesuai Tahap 4.
5. Arsipkan hasil peninjauan yang ditandatangani Kepala Sekolah.

### 8.2 Penanganan Insiden Keamanan Akun
Jika akun Admin atau Kepala Sekolah dicurigai diakses pihak tak berwenang:
1. **Isolasi Cepat**: Cabut segera dokumen `schoolStaffRoles/{emailKey}` dan hapus dokumen terkait di `staffFcmTokens`.
2. **Pemulihan Akun Google**: Pemilik akun segera mengganti kata sandi Google, mencabut sesi perangkat tidak dikenal di *Google Account Security*, dan memverifikasi ulang 2FA.
3. **Pemeriksaan Integritas**: Admin Utama memeriksa seluruh daftar `schoolStaffRoles` (khususnya kolom `assignedByEmail` dan `updatedAt`) untuk memastikan tidak ada akun asing yang disisipkan selama insiden berlangsung.
4. **Re-Aktivasi**: Hak akses hanya boleh diberikan kembali setelah akun Google dinyatakan aman dan diverifikasi ulang sesuai Tahap 1.

---

## 9. Lampiran — Templat Log Register & Verifikasi Akses Sekolah

Salin tabel berikut ke buku register administrasi / lembar kerja arsip resmi sekolah:

| No | Tanggal | Nama Lengkap & NIP/NUPTK | Email Google (`lowercase`) | Peran (`admin` / `kepala_sekolah` / `guru`) | Dasar SK / Surat Tugas | Verifikasi 2FA & Ejaan Email | Jenis Aksi (`Tambah` / `Ubah` / `Cabut`) | Admin Eksekutor (`assignedByEmail`) | Paraf Kepala Sekolah |
| :-: | :--- | :--- | :--- | :--- | :--- | :---: | :--- | :--- | :---: |
| 1 | `YYYY-MM-DD` | *Contoh: Andi Windayani, S.Pd., M.Pd.* | `kepsek@belajar.id` | `kepala_sekolah` | *SK No. ...* | Ya / Terverifikasi | Tambah | `amhyer21091993@gmail.com` | *(Paraf)* |
| 2 | | | | | | | | | |
