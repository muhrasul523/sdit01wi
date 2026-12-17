# BTHQ Smart Grade — Sistem Penilaian & Rapor BTHQ

Aplikasi web progresif (PWA) modern bertema **Glassmorphism Prism** (Mode Terang & Gelap) untuk penilaian dan cetak rapor Mata Pelajaran **BTHQ** (*Baca, Tulis, dan Hafal Al-Qur'an*), terhubung ke **Google Sheets (hanya 3 sheet ringkas)** dan **Google Drive**.

## Arsitektur Data Ringkas (Hanya 3 Sheet)
1. **`PENGATURAN`** — Identitas sekolah, logo, favicon, preview WhatsApp, daftar folder Google Drive, rubrik penilaian, dan skala predikat 0–100.
2. **`DATA_SEKOLAH`** — Menggabungkan data **Guru**, **Kelas / Kelompok**, dan **Siswa** secara terstruktur dengan pemetaan kolom dinamis.
3. **`NILAI_BTHQ`** — Rekap nilai Tilawah, Tahfidz, Aspek Pembelajaran Al-Qur'an, Nilai Akhir, Predikat, Catatan, dan tautan arsip PDF Rapor per siswa.

## Alur Akses & Hierarki Data
- **Admin Sekolah (Superadmin)**: Masuk cepat dengan mengetik titik (`.`) di kolom login tanpa nomor WA. Dapat menyalin dan mengunduh file `Code.gs` langsung dari menu **Pengaturan Sekolah**.
- **Guru BTHQ**: Masuk menggunakan nomor WhatsApp terdaftar (hanya angka 0–9).
- **Hierarki Penilaian**: Guru → **Tambah Kelas / Kelompok terlebih dahulu** → Tambah Siswa di dalam Kelas / Kelompok → Mapel BTHQ → Penilaian & Cetak Rapor A4.

## Setup Google Sheets & Apps Script (`Code.gs`)
1. Buat Google Spreadsheet baru, buka **Ekstensi → Apps Script**.
2. Salin kode dari file `apps_script/Code.gs` (atau langsung salin/unduh dari menu **Pengaturan Sekolah → Kode Code.gs** di dalam aplikasi).
3. Jalankan fungsi **`setupDatabaseManual`** 1 kali dan setujui izin akses agar 3 sheet (`PENGATURAN`, `DATA_SEKOLAH`, `NILAI_BTHQ`) otomatis dibuat.
4. Klik **Terapkan (Deploy) → Deployment baru → Aplikasi Web** (*Jalankan sebagai: Saya*, *Akses: Siapa saja*), lalu salin URL `/exec`.

## Deploy Otomatis ke GitHub Pages (Cukup Push)
Workflow `.github/workflows/deploy.yml` sudah otomatis menangani instalasi tanpa error lockfile, pembuatan `.nojekyll`, `CNAME` (bila variabel `CUSTOM_DOMAIN` diisi di GitHub Repository Variables), dan pembaruan URL absolut Preview Link WhatsApp (`og:url` & `og:image`).
- Pastikan di GitHub **Settings → Pages → Source** terpilih **GitHub Actions**.
- *(Opsional)* Tambahkan Repository Variable di **Settings → Secrets and variables → Actions → Variables**:
  - `VITE_GAS_WEB_APP_URL`: URL Web App Apps Script (`/exec`) Anda.
  - `CUSTOM_DOMAIN`: domain kustom Anda (misal `rapor.sdit01wi.sch.id`) jika memakai domain sendiri — file `CNAME` akan dibuat otomatis saat deploy.
