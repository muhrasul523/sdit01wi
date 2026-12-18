import React from 'react';
import { ArrowRight, CalendarDays, LogOut } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatPersonName } from '../utils/formatters';
import { LiquidMorphToggle } from '../components/ui/Toggles';

export const SemesterSelectPage: React.FC = () => {
  const { db, currentUser, isDark, setIsDark, setActiveSemester, logout } = useApp();
  const nameMode = db.settings.teacherNameCaseMode || 'PROPER';

  return (
    <div className="prism-backdrop min-h-screen flex flex-col justify-between p-4 sm:p-6 lg:p-8 animate-page-enter">
      {/* Top Bar */}
      <div className="w-full max-w-4xl mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 overflow-hidden rounded-xl border border-sky-200/80 dark:border-cyan-700/50 bg-sky-700 shadow-sm shrink-0">
            <img
              src={db.settings.logoUrl || './pwa-192x192.png'}
              alt={db.settings.schoolName}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-slate-900 dark:text-sky-50 truncate">
              BTHQ Smart Grade
            </p>
            <p className="text-xs text-slate-500 dark:text-sky-300/80 truncate">
              {db.settings.schoolName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <LiquidMorphToggle
            checked={isDark}
            onChange={setIsDark}
            ariaLabel="Ubah tampilan terang atau gelap"
          />
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 h-9 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/80 dark:bg-slate-900/75 px-3 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </div>

      {/* Main Semester Picker */}
      <main className="w-full max-w-3xl mx-auto my-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-sky-700 dark:text-cyan-300">
            <CalendarDays className="h-4 w-4" />
            <span>Tahun Pelajaran {db.settings.academicYear}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-sky-50">
            Assalamu&apos;alaikum,{' '}
            {currentUser?.name ? formatPersonName(currentUser.name, nameMode) : 'Pengajar'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-sky-200/80 max-w-xl mx-auto">
            Pilih semester yang ingin Anda kelola. Nilai, rekap, dan rapor Semester 1 dan Semester 2 tersimpan terpisah.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
          {/* SEMESTER 1 (GANJIL) */}
          <button
            type="button"
            onClick={() => setActiveSemester('Ganjil')}
            className="group prism-glass text-left rounded-3xl p-6 sm:p-7 space-y-4 border-2 border-transparent hover:border-sky-500 dark:hover:border-cyan-400 transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-600 to-cyan-500 text-white font-score text-xl font-extrabold shadow-md">
                1
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 dark:text-cyan-300 group-hover:translate-x-1 transition-transform">
                <span>Masuk</span>
                <ArrowRight className="h-4 w-4" />
              </span>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-sky-50">
                Semester 1 (Ganjil)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-sky-200/80 leading-relaxed">
                Penilaian BTHQ Semester Ganjil Tahun Pelajaran {db.settings.academicYear}.
              </p>
            </div>

            <div className="pt-2 border-t border-sky-200/60 dark:border-cyan-900/50 space-y-1 text-xs text-slate-500 dark:text-sky-300/80">
              <p>
                <strong>Gemar Tilawah:</strong> Juli, Agustus, September, Oktober, November
              </p>
              <p>
                <strong>Nilai Khot:</strong> Hal 1–22 + Ujian SAS 1
              </p>
            </div>
          </button>

          {/* SEMESTER 2 (GENAP) */}
          <button
            type="button"
            onClick={() => setActiveSemester('Genap')}
            className="group prism-glass text-left rounded-3xl p-6 sm:p-7 space-y-4 border-2 border-transparent hover:border-teal-500 dark:hover:border-teal-400 transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-600 to-cyan-600 text-white font-score text-xl font-extrabold shadow-md">
                2
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 dark:text-teal-300 group-hover:translate-x-1 transition-transform">
                <span>Masuk</span>
                <ArrowRight className="h-4 w-4" />
              </span>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-sky-50">
                Semester 2 (Genap)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-sky-200/80 leading-relaxed">
                Penilaian BTHQ Semester Genap Tahun Pelajaran {db.settings.academicYear}.
              </p>
            </div>

            <div className="pt-2 border-t border-sky-200/60 dark:border-cyan-900/50 space-y-1 text-xs text-slate-500 dark:text-sky-300/80">
              <p>
                <strong>Gemar Tilawah:</strong> Januari, Februari, Maret, April, Mei
              </p>
              <p>
                <strong>Nilai Khot:</strong> Hal 1–22 + Ujian SAS 2
              </p>
            </div>
          </button>
        </div>
      </main>

      <footer className="w-full max-w-4xl mx-auto text-center text-xs text-slate-500 dark:text-slate-400">
        Anda juga dapat berpindah antara Semester 1 dan Semester 2 kapan saja melalui bilah atas aplikasi.
      </footer>
    </div>
  );
};
