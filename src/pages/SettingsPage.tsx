import React, { useEffect, useState } from 'react';
import {
  Building2,
  CloudUpload,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  FolderSync,
  Image,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import codeGsRaw from '../../apps_script/Code.gs?raw';
import { useApp } from '../context/AppContext';
import { getGlobalGasUrl } from '../services/gasApi';
import { DriveFolderConfig, SchoolSettings } from '../types/bthq';
import { clampScore } from '../utils/formatters';
import { OnOffLabelToggle } from '../components/ui/Toggles';
import { StripedProgressBar } from '../components/ui/Loaders';
import { TeacherManagerPanel } from '../components/teachers/TeacherManagerPanel';

type SettingsTab = 'identity' | 'teachers' | 'branding' | 'drive' | 'connection' | 'codegs';

const SETTINGS_TABS: Array<{
  id: SettingsTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'identity', label: '1. Identitas & TTD', shortLabel: 'Identitas', icon: Building2 },
  { id: 'teachers', label: '2. Kelola Guru', shortLabel: 'Guru', icon: UserCheck },
  { id: 'branding', label: '3. Logo & WA', shortLabel: 'Logo & WA', icon: Image },
  { id: 'drive', label: '4. Google Drive', shortLabel: 'Drive', icon: FolderSync },
  { id: 'connection', label: '5. Koneksi Sheet', shortLabel: 'Koneksi', icon: Database },
  { id: 'codegs', label: '6. Kode Code.gs', shortLabel: 'Code.gs', icon: Code2 },
];

function extractDriveId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/[-\w]{25,}/);
  return match ? match[0] : trimmed;
}

export const SettingsPage: React.FC = () => {
  const {
    db,
    effectiveGasUrl,
    saveSchoolSettings,
    syncDriveFolders,
    initRemoteSheets,
    refreshFromRemote,
    pushLocalDataToRemote,
    showToast,
  } = useApp();

  const globalGasUrl = getGlobalGasUrl();

  const [activeTab, setActiveTab] = useState<SettingsTab>('identity');
  const [form, setForm] = useState<SchoolSettings>(() => ({ ...db.settings }));
  const [progress, setProgress] = useState<{ pct: number; label: string } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  useEffect(() => {
    setForm((prev) => ({
      ...db.settings,
      gasWebAppUrlOverride: prev.gasWebAppUrlOverride || db.settings.gasWebAppUrlOverride,
    }));
  }, [db.settings]);

  const readFileAsDataUrl = (file: File, onDone: (dataUrl: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onDone(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUploadAsset = (
    e: React.ChangeEvent<HTMLInputElement>,
    field:
      | 'logoUrl'
      | 'faviconUrl'
      | 'ogImageUrl'
      | 'principalSignatureUrl'
      | 'defaultTeacherSignatureUrl',
    label: string
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProgress({ pct: 35, label: `Memuat ${label}…` });
    readFileAsDataUrl(file, (url) => {
      setForm((prev) => ({
        ...prev,
        [field]: url,
        ...(field === 'principalSignatureUrl' ? { showPrincipalSignature: true } : {}),
        ...(field === 'defaultTeacherSignatureUrl' ? { showTeacherSignature: true } : {}),
      }));
      setProgress({ pct: 100, label: `${label} siap disimpan` });
      window.setTimeout(() => setProgress(null), 350);
    });
    e.target.value = '';
  };

  const handleSave = async () => {
    if (!form.schoolName.trim()) {
      showToast('error', 'Nama sekolah tidak boleh kosong.');
      setActiveTab('identity');
      return;
    }
    setProgress({ pct: 25, label: 'Menyimpan identitas & konfigurasi sekolah…' });
    await new Promise((r) => setTimeout(r, 140));
    setProgress({ pct: 70, label: 'Menerapkan pengaturan & menyimpan ke Spreadsheet…' });
    await saveSchoolSettings({
      ...form,
      rootDriveFolderId: extractDriveId(form.rootDriveFolderId),
    });
    setProgress({ pct: 100, label: 'Pengaturan tersimpan' });
    await new Promise((r) => setTimeout(r, 260));
    setProgress(null);
  };

  const addDriveFolder = () => {
    const idx = form.driveFolders.length + 1;
    const item: DriveFolderConfig = {
      id: `drv-${Date.now()}`,
      key: `FOLDER_${idx}`,
      label: `Folder Tambahan ${idx}`,
      folderName: `0${idx}_Dokumen_BTHQ`,
      namingPattern: `Doc_{TAHUN}_{NAMA}`,
      folderId: '',
      folderUrl: '',
      active: true,
    };
    setForm((prev) => ({ ...prev, driveFolders: [...prev.driveFolders, item] }));
  };

  const updateDriveFolder = (id: string, patch: Partial<DriveFolderConfig>) => {
    setForm((prev) => ({
      ...prev,
      driveFolders: prev.driveFolders.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  };

  const removeDriveFolder = (id: string) => {
    setForm((prev) => ({
      ...prev,
      driveFolders: prev.driveFolders.filter((f) => f.id !== id),
    }));
  };

  const handleSyncDrive = async () => {
    setProgress({ pct: 20, label: 'Memeriksa folder induk Google Drive…' });
    await new Promise((r) => setTimeout(r, 140));
    setProgress({ pct: 65, label: 'Membuat & memetakan folder Drive…' });
    const rootId = extractDriveId(form.rootDriveFolderId);
    const updated = await syncDriveFolders(rootId, form.driveFolders);
    setForm((prev) => ({ ...prev, rootDriveFolderId: rootId, driveFolders: updated }));
    setProgress({ pct: 100, label: 'Selesai memproses folder Drive' });
    await new Promise((r) => setTimeout(r, 260));
    setProgress(null);
  };

  const handleInitSheets = async () => {
    setBusyAction('init');
    setProgress({ pct: 35, label: 'Menyiapkan 3 sheet (PENGATURAN, DATA_SEKOLAH, NILAI_BTHQ)…' });
    try {
      const activeUrl = form.gasWebAppUrlOverride.trim() || effectiveGasUrl;
      setProgress({ pct: 75, label: 'Menghubungi layanan Google Apps Script…' });
      await initRemoteSheets(activeUrl);
      setProgress({ pct: 100, label: 'Selesai' });
    } finally {
      await new Promise((r) => setTimeout(r, 260));
      setProgress(null);
      setBusyAction(null);
    }
  };

  const handleRefreshCloud = async () => {
    setBusyAction('refresh');
    setProgress({ pct: 45, label: 'Mengambil data terbaru dari Google Sheets…' });
    try {
      const activeUrl = form.gasWebAppUrlOverride.trim() || effectiveGasUrl;
      await refreshFromRemote(activeUrl);
      setProgress({ pct: 100, label: 'Data terbaru dimuat' });
    } finally {
      await new Promise((r) => setTimeout(r, 240));
      setProgress(null);
      setBusyAction(null);
    }
  };

  const handlePushLocalToCloud = async () => {
    setBusyAction('push');
    setProgress({ pct: 35, label: 'Mengirim semua data perangkat ini ke Google Sheets…' });
    try {
      const activeUrl = form.gasWebAppUrlOverride.trim() || effectiveGasUrl;
      await pushLocalDataToRemote(activeUrl);
      setProgress({ pct: 100, label: 'Selesai mengirim data ke Sheet' });
    } finally {
      await new Promise((r) => setTimeout(r, 260));
      setProgress(null);
      setBusyAction(null);
    }
  };

  const copyCodeGs = async () => {
    try {
      await navigator.clipboard.writeText(codeGsRaw);
      showToast('success', 'Seluruh kode Code.gs berhasil disalin ke clipboard.');
    } catch {
      showToast('info', 'Salin manual kode dari kotak Code.gs di bawah.');
    }
  };

  const downloadCodeGs = () => {
    const blob = new Blob([codeGsRaw], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Code.gs';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('success', 'File Code.gs berhasil diunduh.');
  };

  const showSaveSchoolBtn = activeTab !== 'teachers' && activeTab !== 'codegs';

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-sky-50">
            Pengaturan Superadmin
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-sky-200/80">
            Atur identitas sekolah, akun guru, TTD rapor, logo, preview WA, Google Drive, dan Code.gs.
          </p>
        </div>

        {showSaveSchoolBtn && (
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={progress !== null}
            className="prism-cta inline-flex items-center justify-center gap-2 h-10 rounded-xl px-5 text-xs font-bold text-white cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Save className="h-4 w-4" />
            <span>{progress !== null ? 'Memproses…' : 'Simpan Pengaturan'}</span>
          </button>
        )}
      </div>

      {progress && (
        <div className="prism-glass rounded-2xl p-4">
          <StripedProgressBar progress={progress.pct} label={progress.label} />
        </div>
      )}

      {/* 6 Compact Tabs */}
      <div className="prism-glass rounded-2xl p-1.5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
        {SETTINGS_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center justify-center gap-1.5 h-10 rounded-xl px-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                active
                  ? 'prism-cta text-white shadow-sm'
                  : 'text-slate-600 dark:text-sky-200/80 hover:bg-sky-100/70 dark:hover:bg-sky-900/40'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="hidden 2xl:inline truncate">{tab.label}</span>
              <span className="2xl:hidden truncate">{tab.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 2: KELOLA AKUN GURU (NAMA, JENIS KELAMIN, WA) */}
      {activeTab === 'teachers' && <TeacherManagerPanel showHeader={true} />}

      {/* TAB 1: IDENTITAS SEKOLAH, KOP ARAB & TTD OPSIONAL */}
      {activeTab === 'identity' && (
        <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                Nama Sekolah (Kop Kiri Indonesia)
              </label>
              <input
                type="text"
                required
                value={form.schoolName}
                onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
                className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-sm font-semibold text-slate-900 dark:text-sky-50"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                Nama Sekolah Bahasa Arab (Kop Kanan Rapor)
              </label>
              <input
                type="text"
                dir="rtl"
                value={form.arabicSchoolName}
                onChange={(e) => setForm({ ...form, arabicSchoolName: e.target.value })}
                className="prism-control font-arabic w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-base font-bold text-slate-900 dark:text-sky-50"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                Nama Kepala Satuan Pendidikan
              </label>
              <input
                type="text"
                value={form.principalName}
                onChange={(e) => setForm({ ...form, principalName: e.target.value })}
                className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-sm text-slate-900 dark:text-sky-50"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                Jabatan Kepala Sekolah di Rapor
              </label>
              <input
                type="text"
                value={form.principalTitle}
                onChange={(e) => setForm({ ...form, principalTitle: e.target.value })}
                placeholder="Kepala Satuan Pendidikan"
                className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-sm text-slate-900 dark:text-sky-50"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:col-span-2 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Tahun Pelajaran
                </label>
                <input
                  type="text"
                  value={form.academicYear}
                  onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                  placeholder="2026 - 2027"
                  className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm text-slate-900 dark:text-sky-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Tahun Pelajaran (Arab)
                </label>
                <input
                  type="text"
                  dir="rtl"
                  value={form.arabicAcademicYear}
                  onChange={(e) => setForm({ ...form, arabicAcademicYear: e.target.value })}
                  placeholder="٢٠٢٦ - ٢٠٢٧"
                  className="prism-control font-arabic w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-base font-bold text-slate-900 dark:text-sky-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Semester
                </label>
                <select
                  value={form.semester}
                  onChange={(e) =>
                    setForm({ ...form, semester: e.target.value as 'Ganjil' | 'Genap' })
                  }
                  className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-semibold text-slate-900 dark:text-sky-50"
                >
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 md:col-span-2 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Kota Rapor
                </label>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm text-slate-900 dark:text-sky-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Tanggal Rapor
                </label>
                <input
                  type="text"
                  value={form.reportDate}
                  onChange={(e) => setForm({ ...form, reportDate: e.target.value })}
                  className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm text-slate-900 dark:text-sky-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  KKM (0–100)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={form.kkm}
                  onChange={(e) => setForm({ ...form, kkm: clampScore(e.target.value) })}
                  className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-bold text-slate-900 dark:text-sky-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Standar Kolom Rapor
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={form.tilawahBenchmark}
                  onChange={(e) =>
                    setForm({ ...form, tilawahBenchmark: clampScore(e.target.value) })
                  }
                  className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-bold text-slate-900 dark:text-sky-50"
                />
              </div>
            </div>
          </div>

          {/* TTD Opsional Kepsek & Pengajar */}
          <div className="pt-4 border-t border-sky-200/60 dark:border-cyan-900/50 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-sky-200/70 dark:border-cyan-900/50 bg-white/60 dark:bg-slate-950/50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-sky-50">
                    TTD Kepala Sekolah (Opsional)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Tampilkan gambar tanda tangan pada cetak rapor
                  </p>
                </div>
                <OnOffLabelToggle
                  checked={Boolean(form.showPrincipalSignature)}
                  onChange={(val) => setForm({ ...form, showPrincipalSignature: val })}
                  ariaLabel="Aktifkan TTD Kepala Sekolah"
                />
              </div>
              <div className="flex items-center gap-3">
                <div className="h-14 w-28 rounded-lg border border-dashed border-sky-300 dark:border-cyan-800 bg-white flex items-center justify-center p-1 shrink-0 overflow-hidden">
                  {form.principalSignatureUrl ? (
                    <img
                      src={form.principalSignatureUrl}
                      alt="TTD Kepsek"
                      className="max-h-12 max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-[10px] text-slate-400">Belum ada</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-1.5 h-9 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-sky-50/90 dark:bg-slate-900 px-3 text-xs font-semibold text-sky-800 dark:text-cyan-200 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Unggah PNG/JPG</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleUploadAsset(e, 'principalSignatureUrl', 'TTD Kepala Sekolah')
                      }
                    />
                  </label>
                  {form.principalSignatureUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          principalSignatureUrl: '',
                          showPrincipalSignature: false,
                        })
                      }
                      className="inline-flex items-center gap-1 h-9 rounded-xl border border-rose-200 dark:border-rose-900/50 px-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-sky-200/70 dark:border-cyan-900/50 bg-white/60 dark:bg-slate-950/50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-sky-50">
                    TTD Pengajar Al-Qur&apos;an Default (Opsional)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Guru juga bisa mengunggah TTD masing-masing di halaman Rapor
                  </p>
                </div>
                <OnOffLabelToggle
                  checked={Boolean(form.showTeacherSignature)}
                  onChange={(val) => setForm({ ...form, showTeacherSignature: val })}
                  ariaLabel="Aktifkan TTD Pengajar"
                />
              </div>
              <div className="flex items-center gap-3">
                <div className="h-14 w-28 rounded-lg border border-dashed border-sky-300 dark:border-cyan-800 bg-white flex items-center justify-center p-1 shrink-0 overflow-hidden">
                  {form.defaultTeacherSignatureUrl ? (
                    <img
                      src={form.defaultTeacherSignatureUrl}
                      alt="TTD Pengajar"
                      className="max-h-12 max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-[10px] text-slate-400">Belum ada</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-1.5 h-9 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-sky-50/90 dark:bg-slate-900 px-3 text-xs font-semibold text-sky-800 dark:text-cyan-200 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Unggah PNG/JPG</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleUploadAsset(e, 'defaultTeacherSignatureUrl', 'TTD Pengajar')
                      }
                    />
                  </label>
                  {form.defaultTeacherSignatureUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          defaultTeacherSignatureUrl: '',
                          showTeacherSignature: false,
                        })
                      }
                      className="inline-flex items-center gap-1 h-9 rounded-xl border border-rose-200 dark:border-rose-900/50 px-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* TAB 2: LOGO, FAVICON & PREVIEW LINK WHATSAPP */}
      {activeTab === 'branding' && (
        <section className="prism-glass rounded-2xl p-4 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center gap-3.5">
                <img
                  src={form.logoUrl || './pwa-192x192.png'}
                  alt="Logo Sekolah"
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 rounded-xl object-contain bg-white p-1 border border-sky-200 dark:border-cyan-800 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                    Logo Sekolah (Kop Rapor &amp; Aplikasi)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={form.logoUrl}
                      onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                      className="prism-control flex-1 min-w-0 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-xs text-slate-900 dark:text-sky-50"
                    />
                    <label className="inline-flex items-center gap-1.5 h-11 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-sky-50/90 dark:bg-slate-900 px-3.5 text-xs font-semibold text-sky-800 dark:text-cyan-200 cursor-pointer whitespace-nowrap">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Unggah</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadAsset(e, 'logoUrl', 'Logo Sekolah')}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3.5">
                <img
                  src={form.faviconUrl || './favicon.svg'}
                  alt="Favicon"
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 rounded-xl object-contain bg-white p-2 border border-sky-200 dark:border-cyan-800 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                    Favicon Tab Browser
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={form.faviconUrl}
                      onChange={(e) => setForm({ ...form, faviconUrl: e.target.value })}
                      className="prism-control flex-1 min-w-0 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-xs text-slate-900 dark:text-sky-50"
                    />
                    <label className="inline-flex items-center gap-1.5 h-11 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-sky-50/90 dark:bg-slate-900 px-3.5 text-xs font-semibold text-sky-800 dark:text-cyan-200 cursor-pointer whitespace-nowrap">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Unggah</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadAsset(e, 'faviconUrl', 'Favicon')}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Judul Preview Link WhatsApp
                </label>
                <input
                  type="text"
                  value={form.ogTitle}
                  onChange={(e) => setForm({ ...form, ogTitle: e.target.value })}
                  className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-sm text-slate-900 dark:text-sky-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Deskripsi Preview Link WhatsApp
                </label>
                <textarea
                  rows={2}
                  value={form.ogDescription}
                  onChange={(e) => setForm({ ...form, ogDescription: e.target.value })}
                  className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-xs text-slate-900 dark:text-sky-50"
                />
              </div>
            </div>

            <div className="lg:col-span-5 space-y-3">
              <p className="text-xs font-semibold text-slate-600 dark:text-sky-200">
                Pratinjau Kartu Tautan WhatsApp (1200×630)
              </p>
              <div className="overflow-hidden rounded-2xl border border-sky-200/80 dark:border-cyan-800/50 bg-white dark:bg-slate-900 shadow-sm">
                <div className="aspect-[1200/630] w-full bg-sky-950 overflow-hidden">
                  <img
                    src={form.ogImageUrl || './og-preview.png'}
                    alt="Preview WhatsApp"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-3.5 space-y-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-sky-50 line-clamp-1">
                    {form.ogTitle}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                    {form.ogDescription}
                  </p>
                  <p className="font-score text-[10px] text-sky-700 dark:text-cyan-300 truncate pt-0.5">
                    {form.canonicalUrl || 'https://bthq-sdit01wi.muhrasul523.web.id/'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* TAB 3: FOLDER GOOGLE DRIVE */}
      {activeTab === 'drive' && (
        <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-sky-50">
                Folder Google Drive &amp; Pola Penamaan Arsip
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Atur folder penyimpanan arsip PDF rapor beserta format nama filenya.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={addDriveFolder}
                className="inline-flex items-center gap-1.5 h-10 rounded-xl bg-sky-600/15 dark:bg-cyan-500/20 px-3.5 text-xs font-semibold text-sky-800 dark:text-cyan-200 cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Folder</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSyncDrive()}
                disabled={progress !== null}
                className="inline-flex items-center gap-1.5 h-10 rounded-xl border border-teal-400/70 bg-teal-600/15 px-3.5 text-xs font-bold text-teal-800 dark:text-teal-200 hover:bg-teal-600/25 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <FolderSync className="h-4 w-4" />
                <span>Buat / Perbarui Folder Drive</span>
              </button>
            </div>
          </div>

          <div className="max-w-2xl">
            <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
              ID atau Link Folder Induk Google Drive
            </label>
            <input
              type="text"
              value={form.rootDriveFolderId}
              onChange={(e) => setForm({ ...form, rootDriveFolderId: e.target.value })}
              placeholder="Tempel link folder Drive (https://drive.google.com/drive/folders/...) atau ID folder"
              className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-xs text-slate-900 dark:text-sky-50"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                  <th className="py-2.5 pr-3">Label</th>
                  <th className="py-2.5 px-3">Nama Folder di Drive</th>
                  <th className="py-2.5 px-3">Pola Penamaan File</th>
                  <th className="py-2.5 px-3">Tautan</th>
                  <th className="py-2.5 px-3">Aktif</th>
                  <th className="py-2.5 pl-2 text-right">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-xs">
                {form.driveFolders.map((folder) => (
                  <tr key={folder.id}>
                    <td className="py-3 pr-3 space-y-1">
                      <input
                        type="text"
                        value={folder.label}
                        onChange={(e) => updateDriveFolder(folder.id, { label: e.target.value })}
                        className="w-full min-w-[140px] h-9 rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-2.5 font-semibold text-slate-900 dark:text-sky-50"
                      />
                      <p className="font-score text-[10px] text-slate-400">{folder.key}</p>
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="text"
                        value={folder.folderName}
                        onChange={(e) =>
                          updateDriveFolder(folder.id, { folderName: e.target.value })
                        }
                        className="font-score w-full min-w-[160px] h-9 rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-2.5 text-slate-900 dark:text-sky-50"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="text"
                        value={folder.namingPattern}
                        onChange={(e) =>
                          updateDriveFolder(folder.id, { namingPattern: e.target.value })
                        }
                        className="font-score w-full min-w-[200px] h-9 rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-2.5 text-slate-700 dark:text-sky-100"
                      />
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {folder.folderUrl ? (
                        <a
                          href={folder.folderUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-cyan-300 hover:underline"
                        >
                          <span>Buka Drive</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : (
                        <span className="text-slate-400">Belum dibuat</span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <OnOffLabelToggle
                        checked={folder.active}
                        onChange={(val) => updateDriveFolder(folder.id, { active: val })}
                        ariaLabel={`Aktifkan folder ${folder.folderName}`}
                      />
                    </td>
                    <td className="py-3 pl-2 text-right">
                      <button
                        type="button"
                        onClick={() => removeDriveFolder(folder.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                        aria-label={`Hapus folder ${folder.folderName}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 5: KONEKSI APPS SCRIPT & 3 SHEET */}
      {activeTab === 'connection' && (
        <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-sky-50">
              Koneksi Google Apps Script (Struktur 3 Sheet Ringkas)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Spreadsheet hanya memakai 3 sheet: <strong className="font-score">PENGATURAN</strong>,{' '}
              <strong className="font-score">DATA_SEKOLAH</strong>, dan{' '}
              <strong className="font-score">NILAI_BTHQ</strong>.
            </p>
          </div>

          {/* Status Koneksi Global vs Perangkat Ini */}
          <div
            className={`rounded-xl border px-4 py-3 text-xs space-y-1 ${
              globalGasUrl
                ? 'border-teal-300/80 dark:border-teal-700/60 bg-teal-50/75 dark:bg-teal-950/35 text-teal-900 dark:text-teal-100'
                : effectiveGasUrl
                  ? 'border-amber-300/80 dark:border-amber-700/60 bg-amber-50/75 dark:bg-amber-950/35 text-amber-900 dark:text-amber-100'
                  : 'border-rose-300/80 dark:border-rose-800/60 bg-rose-50/75 dark:bg-rose-950/35 text-rose-900 dark:text-rose-100'
            }`}
          >
            {globalGasUrl ? (
              <>
                <p className="font-bold">Terhubung Global (Semua HP &amp; Laptop Otomatis Tersambung)</p>
                <p className="opacity-90">
                  URL Web App sudah terpasang di GitHub Secret <span className="font-score font-semibold">VITE_GAS_WEB_APP_URL</span>. Semua guru &amp; perangkat otomatis membaca dan menyimpan ke Google Sheets yang sama.
                </p>
              </>
            ) : effectiveGasUrl ? (
              <>
                <p className="font-bold">Terhubung Hanya di Perangkat Ini</p>
                <p className="opacity-90">
                  Agar data HP, Laptop, dan seluruh HP Guru otomatis tampil tanpa menempel URL satu per satu, tambahkan Secret <span className="font-score font-semibold">VITE_GAS_WEB_APP_URL</span> di GitHub (Settings → Secrets and variables → Actions).
                </p>
              </>
            ) : (
              <>
                <p className="font-bold">Belum Terhubung ke Google Sheets</p>
                <p className="opacity-90">
                  Data yang diinput sementara hanya tersimpan di browser perangkat ini dan belum masuk ke Spreadsheet. Tempel URL Web App (/exec) di bawah lalu klik <strong>Kirim Data Perangkat ke Sheet</strong>.
                </p>
              </>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
              URL Web App Google Apps Script (akhiran /exec)
            </label>
            <input
              type="url"
              value={form.gasWebAppUrlOverride}
              onChange={(e) => setForm({ ...form, gasWebAppUrlOverride: e.target.value })}
              placeholder={
                globalGasUrl || 'https://script.google.com/macros/s/AKfycb.../exec'
              }
              className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-xs text-slate-900 dark:text-sky-50"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleInitSheets()}
              className="inline-flex items-center gap-2 h-10 rounded-xl border border-sky-300/80 dark:border-cyan-700/60 bg-sky-50/90 dark:bg-sky-950/60 px-4 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-100 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Database className="h-4 w-4" />
              <span>{busyAction === 'init' ? 'Menyiapkan…' : 'Siapkan 3 Sheet Otomatis'}</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleRefreshCloud()}
              className="inline-flex items-center gap-2 h-10 rounded-xl border border-teal-300/80 dark:border-teal-700/60 bg-teal-50/90 dark:bg-teal-950/50 px-4 text-xs font-semibold text-teal-800 dark:text-teal-200 hover:bg-teal-100 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`h-4 w-4 ${busyAction === 'refresh' ? 'animate-spin' : ''}`} />
              <span>{busyAction === 'refresh' ? 'Memuat…' : 'Muat Data dari Sheet'}</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handlePushLocalToCloud()}
              className="prism-cta inline-flex items-center gap-2 h-10 rounded-xl px-4 text-xs font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <CloudUpload className="h-4 w-4" />
              <span>
                {busyAction === 'push'
                  ? 'Mengirim…'
                  : `Kirim Data Perangkat ke Sheet (${db.students.length} siswa)`}
              </span>
            </button>
          </div>
        </section>
      )}

      {/* TAB 5: KODE CODE.GS SIAP SALIN & UNDUH */}
      {activeTab === 'codegs' && (
        <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
            <div className="space-y-0.5">
              <h2 className="inline-flex items-center gap-2 text-base font-bold text-slate-900 dark:text-sky-50">
                <Code2 className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
                <span>Kode Google Apps Script (Code.gs)</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Salin atau unduh langsung file <span className="font-score">Code.gs</span> lengkap
                untuk ditempel di Apps Script Spreadsheet Anda.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void copyCodeGs()}
                className="inline-flex items-center gap-1.5 h-10 rounded-xl border border-sky-300/80 dark:border-cyan-700/60 bg-white/90 dark:bg-slate-900 px-3.5 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-50 cursor-pointer whitespace-nowrap"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Salin Code.gs</span>
              </button>
              <button
                type="button"
                onClick={downloadCodeGs}
                className="prism-cta inline-flex items-center gap-1.5 h-10 rounded-xl px-4 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Code.gs</span>
              </button>
            </div>
          </div>

          <pre className="font-score max-h-[420px] overflow-auto rounded-xl bg-slate-950 p-4 text-[11px] leading-relaxed text-cyan-100 border border-cyan-900/50 select-all">
            {codeGsRaw}
          </pre>
        </section>
      )}
    </div>
  );
};
