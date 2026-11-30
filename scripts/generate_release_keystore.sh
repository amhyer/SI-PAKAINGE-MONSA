#!/usr/bin/env bash
# ==============================================================================
# SI-PAKAINGE MONSA — Secure Android Release Keystore Generator
# UPTD SPF SD Negeri Unggulan Mongisidi 1 Makassar (id.makassar.monsalapor)
#
# Fitur keamanan:
# - Menyimpan release.jks di LUAR repositori Git secara default ($HOME/.monsa-secrets/)
# - Menolak penulisan ke dalam folder Git untuk mencegah kebocoran kunci produksi
# - Mencegah penimpaan (overwrite) keystore produksi yang sudah ada
# - Menggunakan RSA 4096-bit, SHA256withRSA, format PKCS12, masa berlaku 10.000 hari
# - Tidak pernah menampilkan password di argumen proses (ps aux) via -storepass:env
# - Hak akses file dikunci ketat (umask 077 / chmod 600)
# ==============================================================================

set -euo pipefail
umask 077

# --- Default konfigurasi ---
DEFAULT_OUT_DIR="${HOME}/.monsa-secrets"
OUTPUT_PATH="${DEFAULT_OUT_DIR}/release.jks"
KEY_ALIAS="monsa_release"
VALIDITY_DAYS=10000
KEY_SIZE=4096
AUTO_PASSWORD=false
EXPORT_BASE64=false
ALLOW_IN_REPO=false

DN_CN="UPTD SPF SDN Unggulan Mongisidi 1"
DN_OU="Tim TI SI-PAKAINGE MONSA"
DN_O="Dinas Pendidikan Kota Makassar"
DN_L="Makassar"
DN_ST="Sulawesi Selatan"
DN_C="ID"

# --- Bersihkan variabel sensitif otomatis saat skrip selesai / dibatalkan ---
cleanup() {
  unset KEYSTORE_PASS KEY_PASS KEYSTORE_PASS_CONFIRM 2>/dev/null || true
}
trap cleanup EXIT INT TERM

usage() {
  cat <<'EOF'
Penggunaan:
  bash scripts/generate_release_keystore.sh [OPSI]

Opsi:
  -o, --output <path>     Lokasi output release.jks (default: ~/.monsa-secrets/release.jks)
  -a, --alias <alias>     Alias kunci signing (default: monsa_release)
  -d, --days <hari>       Masa berlaku sertifikat dalam hari (default: 10000)
      --auto-password     Buat sandi acak kuat (32 karakter) secara otomatis
      --export-base64     Buat berkas Base64 (chmod 600) untuk CI/CD Secrets
      --allow-in-repo     (Tidak disarankan) Izinkan output di dalam folder Git
  -h, --help              Tampilkan bantuan ini

Contoh:
  bash scripts/generate_release_keystore.sh
  bash scripts/generate_release_keystore.sh --auto-password --export-base64
  bash scripts/generate_release_keystore.sh -o "$HOME/Vault/monsa-release.jks"
EOF
}

# --- Parse argumen CLI ---
while [[ $# -gt 0 ]]; do
  case "$1" in
    -o|--output)
      [[ $# -ge 2 ]] || { echo "Error: --output membutuhkan path file." >&2; exit 1; }
      OUTPUT_PATH="$2"
      shift 2
      ;;
    -a|--alias)
      [[ $# -ge 2 ]] || { echo "Error: --alias membutuhkan nama alias." >&2; exit 1; }
      KEY_ALIAS="$2"
      shift 2
      ;;
    -d|--days)
      [[ $# -ge 2 ]] || { echo "Error: --days membutuhkan jumlah hari." >&2; exit 1; }
      VALIDITY_DAYS="$2"
      shift 2
      ;;
    --auto-password)
      AUTO_PASSWORD=true
      shift
      ;;
    --export-base64)
      EXPORT_BASE64=true
      shift
      ;;
    --allow-in-repo)
      ALLOW_IN_REPO=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Error: Opsi tidak dikenali: $1" >&2
      usage
      exit 1
      ;;
  esac
done

# --- Validasi prasyarat ---
if ! command -v keytool >/dev/null 2>&1; then
  echo "Error: 'keytool' tidak ditemukan. Pastikan JDK 17/21 sudah terpasang di PATH." >&2
  exit 1
fi

if ! [[ "${VALIDITY_DAYS}" =~ ^[0-9]+$ ]] || (( VALIDITY_DAYS < 3650 )); then
  echo "Error: Masa berlaku sertifikat minimal 3650 hari (disarankan 10000 hari untuk Google Play)." >&2
  exit 1
fi

if ! [[ "${KEY_ALIAS}" =~ ^[A-Za-z0-9._-]+$ ]]; then
  echo "Error: Alias hanya boleh berisi huruf, angka, titik, garis bawah, atau tanda hubung." >&2
  exit 1
fi

# --- Resolusi path absolut & proteksi agar tidak tersimpan di dalam repositori Git ---
OUT_DIR="$(dirname "${OUTPUT_PATH}")"
OUT_FILE="$(basename "${OUTPUT_PATH}")"
mkdir -p "${OUT_DIR}"
chmod 700 "${OUT_DIR}"

ABS_OUT_DIR="$(cd "${OUT_DIR}" && pwd -P)"
ABS_OUTPUT_PATH="${ABS_OUT_DIR}/${OUT_FILE}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd -P)"

# Cek baik root proyek (parent dari scripts/) maupun root Git (jika ada)
PROTECTED_ROOTS=("${PROJECT_ROOT}")
if command -v git >/dev/null 2>&1; then
  GIT_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || true)"
  if [[ -n "${GIT_ROOT}" ]]; then
    ABS_GIT_ROOT="$(cd "${GIT_ROOT}" && pwd -P)"
    if [[ "${ABS_GIT_ROOT}" != "${PROJECT_ROOT}" ]]; then
      PROTECTED_ROOTS+=("${ABS_GIT_ROOT}")
    fi
  fi
fi

if [[ "${ALLOW_IN_REPO}" != "true" ]]; then
  for PROTECTED in "${PROTECTED_ROOTS[@]}"; do
    if [[ "${ABS_OUTPUT_PATH}" == "${PROTECTED}"/* ]]; then
      echo "DITOLAK: Lokasi output '${ABS_OUTPUT_PATH}' berada di dalam folder proyek/repositori (${PROTECTED})." >&2
      echo "Simpan 'release.jks' di luar repositori (misalnya: ${DEFAULT_OUT_DIR}/release.jks) agar tidak bocor ke Git." >&2
      exit 1
    fi
  done
fi

# --- Tolak menimpa keystore produksi yang sudah ada ---
if [[ -e "${ABS_OUTPUT_PATH}" ]]; then
  echo "DITOLAK: File keystore '${ABS_OUTPUT_PATH}' sudah ada." >&2
  echo "Demi keamanan kunci rilis Google Play, skrip ini tidak menimpa keystore lama." >&2
  echo "Gunakan nama file berbeda jika memang ingin membuat keystore baru." >&2
  exit 1
fi

# --- Pembuatan atau input kata sandi secara aman ---
generate_strong_password() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -base64 36 | tr -dc 'A-Za-z0-9@#%+=_' | head -c 32
  else
    LC_ALL=C tr -dc 'A-Za-z0-9@#%+=_' </dev/urandom | head -c 32
  fi
}

if [[ "${AUTO_PASSWORD}" == "true" ]]; then
  KEYSTORE_PASS="$(generate_strong_password)"
  KEY_PASS="${KEYSTORE_PASS}"
  if [[ ${#KEYSTORE_PASS} -lt 24 ]]; then
    echo "Error: Gagal menghasilkan sandi acak yang cukup kuat." >&2
    exit 1
  fi
else
  echo "=== Pembuatan Release Keystore Aman (SI-PAKAINGE MONSA) ==="
  echo "Lokasi output : ${ABS_OUTPUT_PATH}"
  echo "Key alias     : ${KEY_ALIAS}"
  echo ""
  read -r -s -p "Masukkan kata sandi Keystore (minimal 16 karakter): " KEYSTORE_PASS
  echo ""
  if [[ ${#KEYSTORE_PASS} -lt 16 ]]; then
    echo "Error: Kata sandi terlalu pendek (minimal 16 karakter untuk kunci produksi)." >&2
    exit 1
  fi
  read -r -s -p "Ulangi kata sandi Keystore: " KEYSTORE_PASS_CONFIRM
  echo ""
  if [[ "${KEYSTORE_PASS}" != "${KEYSTORE_PASS_CONFIRM}" ]]; then
    echo "Error: Konfirmasi kata sandi tidak cocok." >&2
    exit 1
  fi
  # Pada format PKCS12 modern, keypass disamakan dengan storepass sesuai standar JDK
  KEY_PASS="${KEYSTORE_PASS}"
fi

export KEYSTORE_PASS
export KEY_PASS

DNAME="CN=${DN_CN}, OU=${DN_OU}, O=${DN_O}, L=${DN_L}, ST=${DN_ST}, C=${DN_C}"

echo ""
echo "Membuat signing keystore RSA ${KEY_SIZE}-bit (PKCS12)..."
keytool -genkeypair \
  -v \
  -storetype PKCS12 \
  -keystore "${ABS_OUTPUT_PATH}" \
  -alias "${KEY_ALIAS}" \
  -keyalg RSA \
  -keysize "${KEY_SIZE}" \
  -sigalg SHA256withRSA \
  -validity "${VALIDITY_DAYS}" \
  -dname "${DNAME}" \
  -storepass:env KEYSTORE_PASS \
  -keypass:env KEY_PASS >/dev/null

chmod 600 "${ABS_OUTPUT_PATH}"

# --- Ekstrak sidik jari sertifikat untuk Firebase, Google Maps, dan Play Console ---
echo ""
echo "=============================================================================="
echo "BERHASIL: Release keystore dibuat dengan aman."
echo "=============================================================================="
echo "File Keystore : ${ABS_OUTPUT_PATH} (izin: 600)"
echo "Key Alias     : ${KEY_ALIAS}"
echo "Algoritma     : RSA ${KEY_SIZE}-bit / SHA256withRSA (PKCS12)"
echo "Masa Berlaku  : ${VALIDITY_DAYS} hari"

if [[ "${AUTO_PASSWORD}" == "true" ]]; then
  echo ""
  echo "Kata Sandi Acak (CATAT SEKARANG ke Password Manager / Secret Manager, lalu bersihkan terminal):"
  echo "  KEYSTORE_PASSWORD / KEY_PASSWORD = ${KEYSTORE_PASS}"
fi

echo ""
echo "Sidik Jari Sertifikat (daftarkan ke Firebase Console & Google Cloud API Restrictions):"
keytool -list -v \
  -keystore "${ABS_OUTPUT_PATH}" \
  -alias "${KEY_ALIAS}" \
  -storepass:env KEYSTORE_PASS 2>/dev/null | grep -E "^\s*(SHA1|SHA256):" || true

# --- Opsional: ekspor Base64 untuk CI/CD Secrets ---
if [[ "${EXPORT_BASE64}" == "true" ]]; then
  B64_PATH="${ABS_OUTPUT_PATH}.base64"
  if base64 --help 2>&1 | grep -q -- "-w"; then
    base64 -w 0 "${ABS_OUTPUT_PATH}" > "${B64_PATH}"
  else
    base64 "${ABS_OUTPUT_PATH}" | tr -d '\n' > "${B64_PATH}"
  fi
  chmod 600 "${B64_PATH}"
  echo ""
  echo "Base64 CI/CD  : ${B64_PATH} (izin: 600)"
  echo "Catatan       : Salin isinya ke Secret CI/CD (mis. ANDROID_KEYSTORE_BASE64), lalu hapus file .base64 ini."
fi

echo ""
echo "Langkah Wajib Berikutnya:"
echo "1. Cadangkan '${ABS_OUTPUT_PATH}' dan kata sandinya ke Password Manager terenkripsi / Google Cloud Secret Manager."
echo "2. Aktifkan Google Play App Signing agar kunci ini berperan sebagai Upload Key yang dapat di-reset jika hilang."
echo "3. JANGAN PERNAH menyalin atau meng-commit file ini ke dalam repositori Git."
