import React, { useState } from 'react';
import { ArrowRight, BookOpenCheck, Phone } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DotsElasticLoader } from '../components/ui/Loaders';
import { LiquidMorphToggle } from '../components/ui/Toggles';
import { PWAInstallButton } from '../components/ui/PWAControls';
import { sanitizePhoneDigits } from '../utils/formatters';

export const LoginPage: React.FC = () => {
  const { db, isDark, setIsDark, loginWithCredential } = useApp();
  const [credentialInput, setCredentialInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    // Izinkan tanda titik tunggal "." khusus untuk akses cepat Admin Sekolah; selain itu hanya angka 0-9
    if (val === '.') {
      setCredentialInput('.');
    } else {
      setCredentialInput(sanitizePhoneDigits(val));
    }
    if (errorMsg) setErrorMsg('');
  };

  const canSubmit = credentialInput === '.' || credentialInput.length >= 9;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setErrorMsg('');

    await new Promise((r) => setTimeout(r, 220));
    const res = await loginWithCredential(credentialInput);
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.message);
    }
  };

  return (
    <div className="prism-backdrop min-h-screen flex flex-col justify-between p-3 sm:p-5 lg:p-8">
      {/* Top Bar */}
      <div className="w-full max-w-[97%] mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 overflow-hidden rounded-xl border border-sky-200/80 dark:border-cyan-700/50 bg-sky-700 shadow-sm shrink-0">
            <img
              src={db.settings.logoUrl || './pwa-192x192.png'}
              alt={db.settings.schoolName}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <span className="text-base font-extrabold tracking-tight text-slate-900 dark:text-sky-50 whitespace-nowrap">
            BTHQ Smart Grade
          </span>
        </div>

        <div className="flex items-center gap-3">
          <PWAInstallButton compact />
          <LiquidMorphToggle
            checked={isDark}
            onChange={setIsDark}
            ariaLabel="Ubah tampilan terang atau gelap"
          />
        </div>
      </div>

      {/* Main Full-Width Split Login Canvas */}
      <div className="w-full max-w-[97%] mx-auto my-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Visual Showcase */}
        <div className="lg:col-span-7 relative overflow-hidden rounded-3xl border border-sky-200/70 dark:border-cyan-800/40 min-h-[240px] lg:min-h-[540px] flex flex-col justify-end p-6 sm:p-9">
          <img
            src="./og-preview.png"
            alt={db.settings.schoolName}
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-sky-950/55 to-sky-900/20" />

          <div className="relative z-10 space-y-3 max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-cyan-200">
              {db.settings.schoolName} · Semester {db.settings.semester} {db.settings.academicYear}
            </p>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white tracking-tight leading-tight [text-wrap:balance]">
              Sistem Penilaian &amp; Rapor BTHQ
            </h1>
            <p className="text-sm text-sky-100/90 leading-relaxed">
              Pencatatan nilai Tilawah, Tahfidz, dan Aspek Pembelajaran Al-Qur&apos;an yang rapi,
              terstruktur per kelompok, serta siap cetak menjadi rapor resmi siswa.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-cyan-100/90">
              <span>Penilaian Skala 0–100</span>
              <span aria-hidden="true">·</span>
              <span>Kelompok &amp; Kelas Terstruktur</span>
              <span aria-hidden="true">·</span>
              <span>Rapor Siap Cetak</span>
            </div>
          </div>
        </div>

        {/* Right Login Glass Panel */}
        <div className="lg:col-span-5 prism-glass rounded-3xl p-6 sm:p-9 flex flex-col justify-center space-y-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-cyan-300">
              <BookOpenCheck className="h-4 w-4" />
              <span>Portal Guru &amp; Pengelola BTHQ</span>
            </div>
            <h2 className="text-2xl font-extrabold text-slate-900 dark:text-sky-50 tracking-tight">
              Masuk dengan Nomor WhatsApp
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Masukkan nomor WhatsApp yang sudah didaftarkan oleh sekolah untuk mulai mengisi nilai
              dan melihat rapor siswa.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="login-wa"
                className="block text-xs font-semibold text-slate-700 dark:text-sky-100"
              >
                Nomor WhatsApp Terdaftar
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-sky-600 dark:text-cyan-400" />
                <input
                  id="login-wa"
                  type="text"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="Contoh: 081234567890"
                  value={credentialInput}
                  onChange={handleInputChange}
                  required
                  className="font-score w-full rounded-xl border border-sky-200/90 dark:border-cyan-800/60 bg-white/90 dark:bg-slate-950/75 pl-10 pr-4 py-3 text-base font-semibold text-slate-900 dark:text-sky-50 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/25"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Ketik angka nomor WhatsApp guru (0–9) tanpa spasi atau tanda baca.
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-rose-300/80 dark:border-rose-800/70 bg-rose-50/90 dark:bg-rose-950/50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-200"
              >
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !canSubmit}
              className="prism-cta w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white transition-all disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? (
                <DotsElasticLoader label="Memeriksa nomor WhatsApp…" size="sm" />
              ) : (
                <>
                  <span>Masuk</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Footer */}
      <footer className="w-full max-w-[97%] mx-auto text-center text-xs text-slate-500 dark:text-slate-400">
        {db.settings.schoolName} · {db.settings.schoolSubtitle}
      </footer>
    </div>
  );
};
