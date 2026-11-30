# Checklist Launching Produksi & Google Play Store — SI-PAKAINGE MONSA

Panduan siap-eksekusi untuk menerbitkan **SI-PAKAINGE MONSA** (`id.makassar.monsalapor`, v2.2.3 / `versionCode 223`) milik **UPTD SPF SD Negeri Unggulan Mongisidi 1 Makassar (NPSN: 40313912)** ke Google Play Store dan server produksi.

---

## Status Otomatis yang Sudah Selesai Dikerjakan di Proyek

- [x] **Firestore Security Rules (`firestore.rules`)** sudah **di-deploy langsung** ke proyek Firebase `gen-lang-client-0533646007` (database `ai-studio-android-sipakain-41c1e805-5438-42c1-b845-fd33812e9422`).
- [x] **Build Release Android (`app/build.gradle.kts`)**: `isDebuggable = false`, `isMinifyEnabled = true`, `isShrinkResources = true`, `MONSA_ENV="production"`, `MONSA_DISABLE_DEMO="1"`, serta R8/ProGuard stripping `Log.d`/`Log.v`.
- [x] **Kebijakan Privasi (UU PDP & Play Store)** tersedia di `/privacy-policy.html` (otomatis terbundle di `web_bundle/privacy-policy.html`) dan dapat dibaca langsung di dalam layar Masuk aplikasi Android & Web.
- [x] **Ikon Notifikasi Status Bar Monokrom** (`ic_notification_monsa.xml`), **Photo Picker tanpa izin galeri luas**, `allowBackup="false"`, `usesCleartextTraffic="false"`, **App Check Release (`RecaptchaAppCheckProviderFactory`)**, serta pengamanan webhook & CORS backend telah aktif dan terverifikasi.

---

## Langkah 1 — Buat Release Keystore & Bangun AAB Play Store

> **Penting:** Jangan menyimpan `release.jks` di dalam repositori Git.

1. Jalankan skrip pembuat keystore yang sudah tersedia di proyek (di mesin lokal / CI rilis):
   ```bash
   bash scripts/generate_release_keystore.sh --auto-password
   ```
   Catat lokasi file (`~/.monsa-secrets/release.jks`), `KEYSTORE_PASSWORD`, dan sidik jari **SHA-1** serta **SHA-256** yang dicetak di layar.

2. Saat mengekspor AAB dari mesin lokal / CI untuk Google Play, tanda tangani AAB dengan `release.jks` dan aktifkan **Google Play App Signing** di Play Console.

---

## Langkah 2 — Isi Secrets / `.env` Produksi

### A. Panel Secrets AI Studio / Build Android
- `MAPS_API_KEY`: Kunci **Google Maps SDK for Android** yang dibatasi ke paket `id.makassar.monsalapor` + SHA-1 sertifikat rilis Play App Signing.

### B. File `.env` Server Produksi (`/opt/monsa/.env` atau setara)
Salin dari `.env.example`, lalu ganti nilai wajib berikut:
```env
MONSA_ENV=production
MONSA_DISABLE_DEMO=1
MONSA_SECRET_KEY=<hasil: python3 -c "import secrets; print(secrets.token_hex(32))">
MONSA_CORS_ORIGINS=https://lapor.sdnungmongisidi1.sch.id
MONSA_WEB_URL=https://lapor.sdnungmongisidi1.sch.id
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_TLS=1
SMTP_FROM=sdnungmongisidi1@gmail.com
SMTP_USER=sdnungmongisidi1@gmail.com
SMTP_PASS=<Google App Password 16 digit>
```

---

## Langkah 3 — Pengaturan Firebase Console (`gen-lang-client-0533646007`)

1. **Tambahkan SHA-1 & SHA-256 Rilis (Wajib agar Google Sign-In bekerja di APK/AAB Play Store):**
   - Buka *Firebase Console → Project Settings → Your apps → `id.makassar.monsalapor` → Add fingerprint*.
   - Masukkan **SHA-1** dan **SHA-256** dari **App Signing Key Certificate** di Google Play Console (dan Upload Key untuk uji internal).
   - Unduh `google-services.json` terbaru jika diminta sebelum membangun AAB final.
2. **Aktifkan Firebase App Check Enforcement:**
   - Buka *Firebase Console → App Check → APIs*.
   - Pastikan provider **reCAPTCHA Enterprise / Play Integrity** terdaftar untuk `id.makassar.monsalapor`.
   - Aktifkan **Enforce** pada **Cloud Firestore** dan **Firebase AI Logic (Vertex AI / Gemini Developer API)** setelah uji coba internal berjalan normal.
3. **Verifikasi Akun Staf Awal di Firestore:**
   - Pastikan dokumen peran staf (`admin`, `kepsek`, `guru`) di koleksi `schoolStaffRoles/{email_lowercase}` sudah sesuai daftar guru/kepsek resmi (lihat `docs/SOP-Pengelolaan-Akun-Admin-dan-Kepsek-Firestore.md`).

---

## Langkah 4 — Jawaban Siap-Salin Google Play Console

### A. Store Listing (Metadata Aplikasi)
- **Nama Aplikasi (maks. 30 karakter):** `Si-Pakainge Monsa` (17 karakter)
- **Deskripsi Singkat (maks. 80 karakter):** `Layanan pengaduan, aspirasi & transparansi inklusif SDN Unggulan Mongisidi 1.`
- **Kategori:** Pendidikan (*Education*)
- **Email Kontak Developer:** `sdnungmongisidi1@gmail.com`
- **URL Kebijakan Privasi:** `https://lapor.sdnungmongisidi1.sch.id/privacy-policy.html`
- **URL Penghapusan Akun / Data:** `https://lapor.sdnungmongisidi1.sch.id/privacy-policy.html#hapus-data`

### B. Formulir Data Safety (Keamanan Data)
| Pertanyaan / Tipe Data | Jawaban | Keterangan |
|---|---|---|
| Apakah aplikasi mengumpulkan atau membagikan data pengguna? | **Ya (Mengumpulkan, Tidak Membagikan ke Pihak Ketiga/Iklan)** | Digunakan hanya untuk layanan sekolah. |
| Apakah seluruh data dienkripsi saat transit? | **Ya** | HTTPS/TLS wajib (`usesCleartextTraffic="false"`). |
| Apakah pengguna dapat meminta penghapusan data? | **Ya** | Melalui `sdnungmongisidi1@gmail.com` (`#hapus-data`). |
| **Personal info — Name & Email address** | Collected · Optional/Required for account · App functionality & Account management | Login akun terdaftar / Google Sign-In. |
| **User-generated content / Messages** | Collected · App functionality | Isi pengaduan, tanggapan staf, chat AI. |
| **Photos and videos (Photos)** | Collected · Optional · App functionality | Lampiran bukti foto pengaduan (via Android Photo Picker). |
| **Audio (Voice or sound recordings)** | Collected · Optional · App functionality | Pesan suara (*voice note*) / Asisten Suara AI. |
| **Device or other IDs (FCM Token)** | Collected · App functionality | Notifikasi push real-time untuk staf sekolah. |

### C. Deklarasi Izin (Permissions)
- **`CAMERA`**: Opsional, hanya saat pelapor memilih memotret bukti aduan langsung.
- **`RECORD_AUDIO`**: Opsional, hanya saat pelapor merekam pesan suara (*voice note*) atau berbicara ke Asisten AI.
- **`POST_NOTIFICATIONS`**: Opsional, notifikasi status pengaduan & peringatan darurat TPPK bagi staf.
- **Photo & Video Permissions (`READ_MEDIA_IMAGES` / `READ_EXTERNAL_STORAGE`)**: **Tidak digunakan** — aplikasi memakai Android Photo Picker (`PickVisualMedia`).

### D. Target Audiens & Akses Pengulas Play Store (*App Access*)
- **Target Audiens Disarankan:** `18+` (Orang Tua/Wali Murid, Guru, Kepala Sekolah, & Masyarakat Umum — akun murid/wali dikelola langsung oleh Admin Sekolah).
- **App Access (Review Credentials):** Karena halaman Cloud membutuhkan akun masuk, sediakan 1 akun demo pengulas non-admin atau jelaskan di kolom *App Access* bahwa halaman **Portal Publik** dapat diakses langsung dan login menggunakan **Google Sign-In**.
