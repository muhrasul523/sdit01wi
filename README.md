# BTHQ Smart Grade — Sistem Penilaian & Rapor BTHQ (PWA)

Aplikasi web progresif (PWA) modern berbasis **React + TypeScript + Vite + Tailwind CSS** bertema **Glassmorphism Prism** (Light & Dark Mode) untuk pengelolaan nilai dan cetak rapor Mata Pelajaran BTHQ (*Baca, Tulis, dan Hafal Al-Qur'an*), dengan backend terpisah berbasis **Google Apps Script + Google Sheets + Google Drive**.

## Fitur Utama
- **PWA & Siap GitHub Pages**: Menggunakan `HashRouter`, `base: './'`, `vite-plugin-pwa`, `public/404.html`, ikon PWA (`192x192`, `512x512`, maskable, iOS `apple-touch-icon`), dan workflow `.github/workflows/deploy.yml`.
- **Login Nomor WhatsApp**: Input khusus angka (`0-9`), verifikasi akun `superadmin` dan `guru`, lengkap dengan Mode Demo Lokal otomatis bila URL Apps Script belum diisi.
- **Aturan Input Nama Dinamis**: Default **Auto CAPS LOCK**, dapat dialihkan ke **Proper Case Khusus** (karakter setelah tanda petik `'` atau `"` tetap huruf kecil, misal `Muhammad Syafi'i Ma'ruf`).
- **Penilaian BTHQ Skala 0–100 & Rapor A4**:
  1. Tilawah / Mengaji (Jenjang Wafa, Fashohah, Tajwid, Kelancaran)
  2. Tahfidz / Hafalan (Daftar surah dinamis + Fashohah, Tajwid, Kelancaran/Itqan)
  3. Aspek Pembelajaran Al-Qur'an (item & bobot dinamis oleh Superadmin)
  4. Catatan Pembelajaran Al-Qur'an (Bacaan Wafa Target/Capaian, Hafalan Target/Capaian, Catatan Penutup)
- **Pengaturan Superadmin**: Nama & logo sekolah, favicon runtime, simulasi & meta tag Preview Link WhatsApp, serta sinkronisasi folder & arsip PDF Google Drive.

---

## Panduan Setup Database Google Sheets & Google Drive (`apps_script/Code.gs`)

1. Buat **Google Spreadsheet** baru di Google Drive Anda (misal: `Database BTHQ Smart Grade`).
2. Buat 1 folder induk di Google Drive (opsional, misal: `BTHQ Smart Grade`), lalu salin **ID Folder** dari URL Drive.
3. Di Google Spreadsheet, klik menu **Ekstensi → Apps Script**.
4. Hapus kode bawaan di `Code.gs`, lalu salin seluruh isi file `apps_script/Code.gs` dari repositori ini ke editor Apps Script.
5. Sesuaikan nilai awal pada objek `CONFIG` di bagian atas `Code.gs`:
   - `DEFAULT_SUPERADMIN_WA`: nomor WhatsApp Superadmin (hanya angka, misal `'081234567890'`).
   - `DEFAULT_ROOT_DRIVE_FOLDER_ID`: ID folder Google Drive (atau kosongkan agar otomatis dibuat).
6. Simpan (`Ctrl+S`), pilih fungsi **`setupDatabaseManual`** pada bilah atas editor Apps Script, lalu klik **Jalankan (Run)** dan berikan izin akses Sheets & Drive. Semua tab (`USERS`, `STUDENTS`, `RUBRIC_ITEMS`, `PREDICATE_RULES`, `ASSESSMENTS`, `SETTINGS`, `DRIVE_FOLDERS`, `ARCHIVE_LOGS`) otomatis terbentuk.
7. Klik **Terapkan (Deploy) → Deployment baru**:
   - Jenis: **Aplikasi Web (Web App)**
   - Jalankan sebagai: **Saya (Me)**
   - Yang memiliki akses: **Siapa saja (Anyone)**
8. Salin **URL Aplikasi Web** (akhiran `/exec`).

---

## Panduan Deploy ke GitHub Pages

1. Push seluruh kode ke branch `main` di repositori GitHub Anda.
2. Buka **Settings → Secrets and variables → Actions → Variables**, lalu tambahkan variabel repositori:
   - Name: `VITE_GAS_WEB_APP_URL`
   - Value: URL Web App Google Apps Script (`/exec`) Anda.
3. Buka **Settings → Pages**, pada **Build and deployment → Source** pilih **GitHub Actions**.
4. (Opsional Domain Kustom) Tambahkan file `public/CNAME` berisi domain Anda (contoh: `bthq.sekolahanda.sch.id`).
5. Untuk **Preview Link WhatsApp berukuran besar (1200×630)**, perbarui URL absolut pada tag `og:url`, `og:image`, dan `twitter:image` di `index.html` ke URL final GitHub Pages / domain kustom Anda (misal `https://username.github.io/bthq-smart-grade/og-preview.png`).
6. Jalankan workflow **Deploy BTHQ Smart Grade to GitHub Pages** (otomatis jalan setiap push ke `main`).
