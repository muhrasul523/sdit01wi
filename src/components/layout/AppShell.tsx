import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  BookOpenCheck,
  CheckCircle2,
  ClipboardEdit,
  FileText,
  GraduationCap,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Sliders,
  Users,
  X,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { LiquidMorphToggle } from '../ui/Toggles';
import { OfflineBanner, PWAInstallButton } from '../ui/PWAControls';

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  group: 'Utama' | 'Manajemen' | 'Superadmin';
  icon: React.ComponentType<{ className?: string }>;
  superadminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Ringkasan', shortLabel: 'Beranda', group: 'Utama', icon: LayoutDashboard },
  { to: '/grading', label: 'Input Nilai BTHQ', shortLabel: 'Nilai', group: 'Utama', icon: ClipboardEdit },
  { to: '/rapor', label: 'Rapor & Cetak PDF', shortLabel: 'Rapor', group: 'Utama', icon: FileText },
  { to: '/people', label: 'Data Siswa & Guru', shortLabel: 'Data', group: 'Manajemen', icon: Users },
  {
    to: '/rubric',
    label: 'Rubrik & Skala Nilai',
    shortLabel: 'Rubrik',
    group: 'Superadmin',
    icon: Sliders,
    superadminOnly: true,
  },
  {
    to: '/settings',
    label: 'Pengaturan Sekolah',
    shortLabel: 'Setelan',
    group: 'Superadmin',
    icon: Settings,
    superadminOnly: true,
  },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    db,
    currentUser,
    isDark,
    setIsDark,
    sidebarStyle,
    setSidebarStyle,
    isConnectedGas,
    toast,
    clearToast,
    logout,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();

  const isSuperadmin = currentUser?.role === 'superadmin';
  const visibleItems = NAV_ITEMS.filter((item) => !item.superadminOnly || isSuperadmin);

  const currentPage =
    visibleItems.find((item) =>
      item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to)
    ) || visibleItems[0];

  const grouped: Array<{ title: string; items: NavItem[] }> = [
    { title: 'Ruang Kerja', items: visibleItems.filter((i) => i.group === 'Utama') },
    { title: 'Direktori', items: visibleItems.filter((i) => i.group === 'Manajemen') },
    ...(isSuperadmin
      ? [{ title: 'Konfigurasi', items: visibleItems.filter((i) => i.group === 'Superadmin') }]
      : []),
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

        {/* Navigation List: Workspaces vs 3D Stack */}
        {sidebarStyle === 'workspaces' ? (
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
        ) : (
          <nav className="stack-3d-wrap space-y-2 pt-1" aria-label="Navigasi 3D Stack">
            {visibleItems.map((item, idx) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `stack-3d-card flex items-center justify-between gap-3 rounded-2xl px-3.5 py-3 text-sm font-semibold min-h-[46px] border whitespace-nowrap ${
                      isActive
                        ? 'stack-3d-card-active prism-cta text-white border-cyan-300/60'
                        : 'bg-white/80 dark:bg-slate-900/75 text-slate-700 dark:text-sky-100 border-sky-200/80 dark:border-cyan-800/40 hover:border-sky-400/70'
                    }`
                  }
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="font-score text-[11px] opacity-65 shrink-0">
                    0{idx + 1}
                  </span>
                </NavLink>
              );
            })}
          </nav>
        )}
      </div>

      {/* Sidebar Footer Controls */}
      <div className="space-y-3 border-t border-sky-200/60 dark:border-cyan-900/50 pt-3.5">
        {/* Visual Mode Switches using Motion Spring Liquid Morph */}
        <div className="space-y-2.5 px-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-sky-200">
              {isDark ? 'Mode Gelap' : 'Mode Terang'}
            </span>
            <LiquidMorphToggle
              checked={isDark}
              onChange={setIsDark}
              variant="theme"
              ariaLabel="Alihkan Mode Terang atau Gelap"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-sky-200">
              {sidebarStyle === 'stack3d' ? 'Sidebar 3D Stack' : 'Sidebar Workspaces'}
            </span>
            <LiquidMorphToggle
              checked={sidebarStyle === 'stack3d'}
              onChange={(val) => setSidebarStyle(val ? 'stack3d' : 'workspaces')}
              variant="sidebar"
              ariaLabel="Alihkan Gaya Sidebar Workspaces atau 3D Stack"
            />
          </div>
        </div>

        <PWAInstallButton />

        {/* Logged-in User Account & Logout */}
        <div className="flex items-center justify-between gap-2 rounded-xl bg-sky-50/80 dark:bg-slate-900/70 border border-sky-200/60 dark:border-cyan-900/50 px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 dark:text-sky-50 truncate">
              {currentUser?.name}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-sky-300/80 truncate">
              {currentUser?.role === 'superadmin' ? 'Superadmin' : 'Guru BTHQ'} ·{' '}
              <span className="font-score">{currentUser?.waNumber}</span>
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
      {/* Desktop Left Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-[272px] lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen prism-glass border-r border-sky-200/70 dark:border-cyan-900/50 z-30">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-[290px] max-w-[85vw] h-full prism-glass overflow-y-auto">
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

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Contextual Top Bar (Single Row) */}
        <header className="no-print sticky top-0 z-20 h-14 px-4 lg:px-8 flex items-center justify-between gap-4 bg-white/70 dark:bg-slate-950/65 backdrop-blur-xl border-b border-sky-200/60 dark:border-cyan-900/40">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-700 dark:text-sky-100 hover:bg-sky-100/80 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Buka navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <GraduationCap className="hidden sm:block h-4 w-4 text-sky-600 dark:text-cyan-400 shrink-0" />
              <span className="font-bold text-slate-900 dark:text-sky-50 truncate">
                {currentPage?.label || 'BTHQ Smart Grade'}
              </span>
              <span className="hidden md:inline text-slate-400 dark:text-slate-600">/</span>
              <span className="hidden md:inline text-xs text-slate-500 dark:text-sky-300/80 whitespace-nowrap">
                Semester {db.settings.semester} · {db.settings.academicYear}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-500 dark:text-sky-300/80 whitespace-nowrap">
              {isConnectedGas ? 'Tersambung Google Sheets' : 'Mode Demo Lokal'}
            </span>
            <NavLink
              to="/grading"
              className="prism-cta inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
            >
              <ClipboardEdit className="h-3.5 w-3.5" />
              <span>Input Nilai</span>
            </NavLink>
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-5 pb-24 lg:px-8 lg:py-7 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (Compact 58px to respect 15% sticky cap) */}
      <nav
        aria-label="Navigasi Cepat Mobile"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/88 dark:bg-slate-950/90 backdrop-blur-xl border-t border-sky-200/70 dark:border-cyan-900/50 pb-safe"
      >
        <div className="grid grid-cols-4 h-[58px]">
          {visibleItems.slice(0, 4).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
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

      {/* Non-intrusive Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed top-16 right-4 z-50 max-w-sm prism-glass rounded-xl px-4 py-3 flex items-start gap-3 shadow-xl"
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
            aria-label="Tutup notifikasi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <OfflineBanner />
    </div>
  );
};
