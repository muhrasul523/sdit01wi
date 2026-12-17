import React, { useState } from 'react';
import { ArrowRight, BookOpenCheck, Phone, ShieldCheck, UserCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DotsElasticLoader } from '../components/ui/Loaders';
import { LiquidMorphToggle } from '../components/ui/Toggles';
import { PWAInstallButton } from '../components/ui/PWAControls';
import { sanitizePhoneDigits } from '../utils/formatters';

const HERO_ARTWORK_PATH = '/src/assets/images/bthq_og_preview_1797514005595.jpg';

export const LoginPage: React.FC = () => {
  const { db, isDark, setIsDark, isConnectedGas, loginWithWa } = useApp();
  const [waInput, setWaInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleWaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const clean = sanitizePhoneDigits(e.target.value);
    setWaInput(clean);
    if (errorMsg) setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');

    // Short UX delay so Dots Elastic feedback is perceptible
    await new Promise((r) => setTimeout(r, 260));
    const res = await loginWithWa(waInput);
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.message);
    }
  };

  const quickLogin = (digits: string) => {
    setWaInput(sanitizePhoneDigits(digits));
    setErrorMsg('');
  };

  return (
    <div className="prism-backdrop min-h-screen flex flex-col justify-between p-4 sm:p-6 lg:p-10">
      {/* Minimal Header Controls */}
      <div className="w-full max-w-6xl mx-auto flex items-center justify-between gap-4">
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
            variant="theme"
            ariaLabel="Alihkan Mode Terang atau Gelap"
          />
        </div>
      </div>

      {/* Main Split Login Canvas */}
      <div className="w-full max-w-6xl mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* Left Visual Prism Showcase */}
        <div className="lg:col-span-7 relative overflow-hidden rounded-3xl border border-sky-200/70 dark:border-cyan-800/40 min-h-[260px] lg:min-h-[520px] flex flex-col justify-end p-6 sm:p-8">
          <img
            src={HERO_ARTWORK_PATH}
            alt="Ilustrasi kaca prismatik BTHQ Smart Grade"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-sky-950/55 to-sky-900/20" />

          <div className="relative z-10 space-y-3 max-w-xl">
            <p className="text-xs font-semibold tracking-wide text-cyan-200">
              {db.settings.schoolName} · Tahun Ajaran {db.settings.academicYear}
            </p>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white tracking-tight leading-tight [text-wrap:balance]">
              Sistem Penilaian &amp; Rapor BTHQ Terstruktur
            </h1>
            <p className="text-sm text-sky-100/90 leading-relaxed">
              Kelola penilaian Tilawah, Tahfidz, Aspek Pembelajaran Al-Qur&apos;an, dan cetak rapor
              resmi siswa dengan sinkronisasi Google Sheets &amp; arsip Google Drive.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-cyan-100/90">
              <span>Skala 0–100 Dinamis</span>
              <span aria-hidden="true">·</span>
              <span>Rapor Siap Cetak A4</span>
              <span aria-hidden="true">·</span>
              <span>PWA Siap Offline</span>
            </div>
          </div>
        </div>

        {/* Right Login Glass Panel */}
        <div className="lg:col-span-5 prism-glass rounded-3xl p-6 sm:p-8 flex flex-col justify-center space-y-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-cyan-300">
              <BookOpenCheck className="h-4 w-4" />
              <span>{isConnectedGas ? 'Terhubung Google Sheets' : 'Mode Demo Lokal Aktif'}</span>
            </div>
            <h2 className="text-2xl font-extrabold text-slate-900 dark:text-sky-50 tracking-tight">
              Masuk dengan Nomor WA
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Ketik nomor WhatsApp terdaftar (hanya angka 0–9) untuk mengakses ruang kerja Superadmin
              atau Guru BTHQ.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="login-wa"
                className="block text-xs font-semibold text-slate-700 dark:text-sky-100"
              >
                Nomor WhatsApp (Hanya Angka 0–9)
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-sky-600 dark:text-cyan-400" />
                <input
                  id="login-wa"
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="tel"
                  placeholder="Contoh: 081234567890"
                  value={waInput}
                  onChange={handleWaChange}
                  required
                  className="font-score w-full rounded-xl border border-sky-200/90 dark:border-cyan-800/60 bg-white/90 dark:bg-slate-950/75 pl-10 pr-4 py-3 text-base font-semibold text-slate-900 dark:text-sky-50 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/25"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Karakter selain angka (spasi, tanda +, strip) otomatis dibersihkan.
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
              disabled={submitting || waInput.length < 9}
              className="prism-cta w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white transition-all disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? (
                <DotsElasticLoader label="Memverifikasi nomor WA…" size="sm" />
              ) : (
                <>
                  <span>Masuk ke Ruang Kerja</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Quick Demo Account Selector (only shown when in Demo mode) */}
          {!isConnectedGas && (
            <div className="border-t border-sky-200/70 dark:border-cyan-900/50 pt-4 space-y-2.5">
              <p className="text-xs font-semibold text-slate-600 dark:text-sky-200">
                Akun Uji Cepat (Mode Demo Lokal)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => quickLogin('081234567890')}
                  className="flex items-center gap-2.5 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/75 dark:bg-slate-900/60 px-3 py-2.5 text-left hover:border-sky-400 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0 text-sky-600 dark:text-cyan-400" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800 dark:text-sky-50 truncate">
                      Superadmin
                    </p>
                    <p className="font-score text-[11px] text-slate-500 dark:text-sky-300/80">
                      081234567890
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => quickLogin('081298765432')}
                  className="flex items-center gap-2.5 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/75 dark:bg-slate-900/60 px-3 py-2.5 text-left hover:border-teal-400 transition-colors cursor-pointer"
                >
                  <UserCheck className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800 dark:text-sky-50 truncate">
                      Guru BTHQ
                    </p>
                    <p className="font-score text-[11px] text-slate-500 dark:text-sky-300/80">
                      081298765432
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quiet Footer */}
      <footer className="w-full max-w-6xl mx-auto text-center text-xs text-slate-500 dark:text-slate-400">
        {db.settings.schoolName} · {db.settings.schoolSubtitle}
      </footer>
    </div>
  );
};
