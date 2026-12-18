import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  BookOpenCheck,
  CheckCircle2,
  ClipboardEdit,
  FileText,
  GraduationCap,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  Sliders,
  Table2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatPersonName } from '../../utils/formatters';
import { LiquidMorphToggle, OnOffLabelToggle } from '../ui/Toggles';
import { OfflineBanner, PWAInstallButton } from '../ui/PWAControls';

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  group: 'Utama' | 'Manajemen' | 'Pengaturan';
  icon: React.ComponentType<{ className?: string }>;
  superadminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Beranda', shortLabel: 'Beranda', group: 'Utama', icon: LayoutDashboard },
  { to: '/grading', label: 'Input Nilai BTHQ', shortLabel: 'Nilai', group: 'Utama', icon: ClipboardEdit },
  { to: '/ranking', label: 'Peringkat Siswa', shortLabel: 'Peringkat', group: 'Utama', icon: Trophy },
  { to: '/rekap', label: 'Rekap Nilai', shortLabel: 'Rekap', group: 'Utama', icon: Table2 },
  { to: '/rapor', label: 'Rapor & Cetak PDF', shortLabel: 'Rapor', group: 'Utama', icon: FileText },
  { to: '/people', label: 'Kelompok, Siswa & Guru', shortLabel: 'Siswa', group: 'Manajemen', icon: Users },
  {
    to: '/rubric',
    label: 'Rubrik & Skala Nilai',
    shortLabel: 'Rubrik',
    group: 'Pengaturan',
    icon: Sliders,
  },
  {
    to: '/settings',
    label: 'Pengaturan Sekolah',
    shortLabel: 'Setelan',
    group: 'Pengaturan',
    icon: Settings,
  },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    db,
    currentUser,
    activeSemester,
    setActiveSemester,
    isDark,
    setIsDark,
    setNameCaseMode,
    setTeacherNameCaseMode,
    isConnectedRemote,
    refreshFromRemote,
    toast,
    clearToast,
    logout,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const location = useLocation();

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshFromRemote();
    } finally {
      setRefreshing(false);
    }
  };

  const isSuperadmin = currentUser?.role === 'superadmin';
  const teacherNameMode = db.settings.teacherNameCaseMode || 'PROPER';
  const visibleItems = NAV_ITEMS.filter((item) => !item.superadminOnly || isSuperadmin).map(
    (item) => {
      if (!isSuperadmin && item.to === '/people') {
        return { ...item, label: 'Kelompok & Siswa Saya', shortLabel: 'Siswa' };
      }
      if (!isSuperadmin && item.to === '/settings') {
        return { ...item, label: 'Pengaturan & TTD', shortLabel: 'Setelan' };
      }
      return item;
    }
  );

  const currentPage =
    visibleItems.find((item) =>
      item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to)
    ) || visibleItems[0];

  const grouped: Array<{ title: string; items: NavItem[] }> = [
    { title: 'Ruang Kerja', items: visibleItems.filter((i) => i.group === 'Utama') },
    { title: 'Data Pembinaan', items: visibleItems.filter((i) => i.group === 'Manajemen') },
    {
      title: isSuperadmin ? 'Pengaturan Admin' : 'Pengaturan & Rubrik',
      items: visibleItems.filter((i) => i.group === 'Pengaturan'),
    },
  ];

  const renderSidebarContent = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col justify-between gap-4 p-4">
      <div className="space-y-5">
        {/* School Identity Brand */}
        <div className="flex items-center gap-3 px-1">
          <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-sky-200/80 dark:border-cyan-700/50 bg-gradient-to-br from-sky-600 to-teal-600 shadow-sm">
            {db.settings.logoUrl ? (
              <img
                src={db.settings.logoUrl}
                alt={db.settings.schoolName}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-white">
                <BookOpenCheck className="h-5 w-5" />
              </div>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-sky-50 truncate">
              BTHQ Smart Grade
            </p>
            <p className="text-xs text-slate-500 dark:text-sky-300/80 truncate">
              {db.settings.schoolName}
            </p>
          </div>
        </div>

        {/* Workspaces Sidebar Navigation */}
        <nav className="space-y-4" aria-label="Navigasi Utama">
          {grouped.map((section) => (
            <div key={section.title} className="space-y-1">
              <p className="px-2.5 text-[11px] font-semibold text-slate-500 dark:text-sky-400/75">
                {section.title}
              </p>
              <div className="space-y-1">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all min-h-[42px] whitespace-nowrap ${
                          isActive
                            ? 'prism-cta text-white shadow-md'
                            : 'text-slate-700 dark:text-sky-100/85 hover:bg-sky-100/75 dark:hover:bg-sky-900/40'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Sidebar Footer Controls */}
      <div className="space-y-2.5 border-t border-sky-200/60 dark:border-cyan-900/50 pt-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-xs font-medium text-slate-600 dark:text-sky-200">
            Nama Siswa: {db.settings.nameCaseMode === 'CAPS' ? 'CAPS' : 'Proper'}
          </span>
          <OnOffLabelToggle
            checked={db.settings.nameCaseMode === 'CAPS'}
            onChange={(isCaps) => setNameCaseMode(isCaps ? 'CAPS' : 'PROPER')}
            onText="CAPS"
            offText="Prop"
            ariaLabel="Ubah nama siswa menjadi huruf kapital atau proper"
          />
        </div>

        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-xs font-medium text-slate-600 dark:text-sky-200">
            Nama Guru: {teacherNameMode === 'CAPS' ? 'CAPS' : 'Proper'}
          </span>
          <OnOffLabelToggle
            checked={teacherNameMode === 'CAPS'}
            onChange={(isCaps) => setTeacherNameCaseMode(isCaps ? 'CAPS' : 'PROPER')}
            onText="CAPS"
            offText="Prop"
            ariaLabel="Ubah nama guru dan kepala sekolah menjadi huruf kapital atau proper"
          />
        </div>

        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-xs font-medium text-slate-600 dark:text-sky-200">
            {isDark ? 'Tampilan Gelap' : 'Tampilan Terang'}
          </span>
          <LiquidMorphToggle
            checked={isDark}
            onChange={setIsDark}
            ariaLabel="Ubah tampilan terang atau gelap"
          />
        </div>

        <PWAInstallButton />

        {/* Account & Logout */}
        <div className="flex items-center justify-between gap-2 rounded-xl bg-sky-50/80 dark:bg-slate-900/70 border border-sky-200/60 dark:border-cyan-900/50 px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 dark:text-sky-50 truncate">
              {currentUser?.name
                ? formatPersonName(currentUser.name, teacherNameMode)
                : ''}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-sky-300/80 truncate">
              {currentUser?.role === 'superadmin'
                ? 'Admin Sekolah'
                : `Guru BTHQ${currentUser?.waNumber ? ` · ${currentUser.waNumber}` : ''}`}
            </p>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Keluar"
            aria-label="Keluar dari akun"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 dark:text-sky-200 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="prism-backdrop min-h-screen flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar (Workspaces Only) */}
      <aside className="no-print hidden lg:flex lg:w-[256px] lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen prism-glass border-r border-sky-200/70 dark:border-cyan-900/50 z-30">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="animate-backdrop-enter fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="animate-drawer-enter relative z-10 w-[284px] max-w-[85vw] h-full prism-glass overflow-y-auto">
            <div className="flex items-center justify-end p-2 pb-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 dark:text-sky-100 hover:bg-sky-100/70 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderSidebarContent(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Viewport (Full screen up to 97%) */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-20 h-14 px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-2 sm:gap-4 bg-white/75 dark:bg-slate-950/70 backdrop-blur-xl border-b border-sky-200/60 dark:border-cyan-900/40">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-700 dark:text-sky-100 hover:bg-sky-100/80 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Buka menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <GraduationCap className="hidden sm:block h-4 w-4 text-sky-600 dark:text-cyan-400 shrink-0" />
              <span className="font-bold text-slate-900 dark:text-sky-50 truncate">
                {currentPage?.label || 'BTHQ Smart Grade'}
              </span>
              <span className="hidden xl:inline text-slate-400 dark:text-slate-600">/</span>
              <span className="hidden xl:inline text-xs text-slate-500 dark:text-sky-300/80 whitespace-nowrap">
                {db.settings.academicYear}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Quick 1-Click Semester 1 / Semester 2 Switcher */}
            <div
              role="radiogroup"
              aria-label="Pilih Semester Aktif"
              className="inline-flex items-center h-9 p-0.5 rounded-xl bg-sky-100/85 dark:bg-slate-900/85 border border-sky-200/80 dark:border-cyan-800/50"
            >
              <button
                type="button"
                role="radio"
                aria-checked={activeSemester === 'Ganjil'}
                onClick={() => setActiveSemester('Ganjil')}
                className={`h-full px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeSemester === 'Ganjil'
                    ? 'prism-cta text-white shadow-xs'
                    : 'text-slate-600 dark:text-sky-300/80 hover:text-slate-900 dark:hover:text-sky-50'
                }`}
              >
                Sem 1
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={activeSemester === 'Genap'}
                onClick={() => setActiveSemester('Genap')}
                className={`h-full px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeSemester === 'Genap'
                    ? 'prism-cta text-white shadow-xs'
                    : 'text-slate-600 dark:text-sky-300/80 hover:text-slate-900 dark:hover:text-sky-50'
                }`}
              >
                Sem 2
              </button>
            </div>

            {isConnectedRemote && (
              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={refreshing}
                title="Perbarui Data"
                aria-label="Perbarui data terbaru"
                className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/85 dark:bg-slate-900/75 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span className="hidden md:inline">{refreshing ? 'Memuat…' : 'Perbarui'}</span>
              </button>
            )}
            <NavLink
              to="/grading"
              className="hidden sm:inline-flex prism-cta items-center gap-1.5 h-9 rounded-xl px-3.5 text-xs font-semibold text-white whitespace-nowrap shrink-0"
            >
              <ClipboardEdit className="h-3.5 w-3.5" />
              <span>Input Nilai</span>
            </NavLink>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[97%] mx-auto px-2 sm:px-4 py-4 sm:py-6 pb-24 lg:pb-8">
          <div key={location.pathname} className="animate-page-enter">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (5 quick items) */}
      <nav
        aria-label="Menu Cepat"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/90 dark:bg-slate-950/92 backdrop-blur-xl border-t border-sky-200/70 dark:border-cyan-900/50 pb-safe"
      >
        <div className="grid grid-cols-5 h-[58px]">
          {visibleItems.slice(0, 5).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                    isActive
                      ? 'text-sky-700 dark:text-cyan-300'
                      : 'text-slate-500 dark:text-slate-400'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span className="truncate">{item.shortLabel}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-toast-enter no-print fixed top-16 right-4 z-50 max-w-sm prism-glass rounded-xl px-4 py-3 flex items-start gap-3 shadow-xl"
        >
          {toast.tone === 'success' && (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-teal-600 dark:text-teal-400 mt-0.5" />
          )}
          {toast.tone === 'error' && (
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
          )}
          {toast.tone === 'info' && (
            <Info className="h-5 w-5 shrink-0 text-sky-600 dark:text-cyan-400 mt-0.5" />
          )}
          <p className="text-xs font-medium text-slate-800 dark:text-sky-50 leading-relaxed">
            {toast.message}
          </p>
          <button
            type="button"
            onClick={clearToast}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-sky-200 cursor-pointer"
            aria-label="Tutup pesan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <OfflineBanner />
    </div>
  );
};
