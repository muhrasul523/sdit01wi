import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Calendar,
  Check,
  CloudUpload,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileSignature,
  FolderSync,
  HardDriveDownload,
  Image,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Sliders,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import codeGsRaw from '../../apps_script/Code.gs?raw';
import { useApp } from '../context/AppContext';
import { getGlobalGasUrl } from '../services/gasApi';
import {
  ARABIC_FONT_OPTIONS,
  DEFAULT_BACKUP_FOLDER_ID,
  DEFAULT_BACKUP_MAX_FILES,
  DEFAULT_RAPOR_LAYOUT,
  INDO_FONT_OPTIONS,
  normalizeRaporLayout,
  resolveArabicFontCss,
  resolveIndoFontCss,
} from '../data/seedData';
import {
  DriveFolderConfig,
  RaporLayoutSettings,
  RaporPaperSize,
  SchoolSettings,
} from '../types/bthq';
import {
  clampScore,
  formatIndonesianDateFromIso,
  formatPersonName,
  parseIndonesianDateToIso,
} from '../utils/formatters';
import { OnOffLabelToggle, SegmentedRadio } from '../components/ui/Toggles';
import { StripedProgressBar } from '../components/ui/Loaders';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ColorPickerPanel } from '../components/ui/ColorPickerPanel';
import { TeacherManagerPanel } from '../components/teachers/TeacherManagerPanel';

type SettingsTab =
  | 'identity'
  | 'raporLayout'
  | 'teachers'
  | 'branding'
  | 'drive'
  | 'connection'
  | 'codegs';

const SUPERADMIN_TABS: Array<{
  id: SettingsTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'identity', label: '1. Identitas & TTD', shortLabel: 'Identitas & TTD', icon: Building2 },
  { id: 'raporLayout', label: '2. Layout & Font Rapor', shortLabel: 'Layout Rapor', icon: Printer },
  { id: 'teachers', label: '3. Kelola Guru', shortLabel: 'Guru', icon: UserCheck },
  { id: 'branding', label: '4. Logo & WA', shortLabel: 'Logo & WA', icon: Image },
  { id: 'drive', label: '5. Drive & Backup', shortLabel: 'Drive & Backup', icon: FolderSync },
  { id: 'connection', label: '6. Koneksi Sheet', shortLabel: 'Koneksi', icon: Database },
  { id: 'codegs', label: '7. Kode Code.gs', shortLabel: 'Code.gs', icon: Code2 },
];

const GURU_TABS: Array<{
  id: SettingsTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'identity', label: '1. TTD, Tanggal & KKM', shortLabel: 'TTD & KKM', icon: FileSignature },
  { id: 'raporLayout', label: '2. Layout & Font Rapor', shortLabel: 'Layout & Font', icon: Printer },
];

function extractDriveId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/[-\w]{25,}/);
  return match ? match[0] : trimmed;
}

function clampNumber(val: string | number, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export const SettingsPage: React.FC = () => {
  const {
    db,
    currentUser,
    effectiveGasUrl,
    saveSchoolSettings,
    upsertTeacher,
    syncDriveFolders,
    initRemoteSheets,
    refreshFromRemote,
    pushLocalDataToRemote,
    runManualBackup,
    showToast,
  } = useApp();

  const isSuperadmin = currentUser?.role === 'superadmin';
  const teacherNameMode = db.settings.teacherNameCaseMode || 'PROPER';
  const globalGasUrl = getGlobalGasUrl();

  const availableTabs = isSuperadmin ? SUPERADMIN_TABS : GURU_TABS;
  const [activeTab, setActiveTab] = useState<SettingsTab>('identity');

  // Ensure guru never ends up on a superadmin-only tab
  const effectiveTab: SettingsTab =
    !isSuperadmin && activeTab !== 'identity' && activeTab !== 'raporLayout'
      ? 'identity'
      : activeTab;

  const [form, setForm] = useState<SchoolSettings>(() => ({
    ...db.settings,
    raporLayout: normalizeRaporLayout(db.settings.raporLayout),
    backupFolderId: db.settings.backupFolderId || DEFAULT_BACKUP_FOLDER_ID,
    backupMaxFiles: db.settings.backupMaxFiles || DEFAULT_BACKUP_MAX_FILES,
  }));
  const [progress, setProgress] = useState<{ pct: number; label: string } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  // Daftar guru untuk pemilihan TTD per-guru
  const guruList = useMemo(
    () => db.teachers.filter((t) => t.role !== 'superadmin'),
    [db.teachers]
  );

  // Untuk Guru: otomatis profil dirinya sendiri. Untuk Superadmin: wajib pilih guru mana yang TTD-nya diatur!
  const ownTeacher = useMemo(() => {
    if (isSuperadmin || !currentUser) return undefined;
    return db.teachers.find((t) => t.id === currentUser.id) || currentUser;
  }, [db.teachers, currentUser, isSuperadmin]);

  const [selectedTtdTeacherId, setSelectedTtdTeacherId] = useState<string>(() =>
    isSuperadmin ? guruList[0]?.id || '' : currentUser?.id || ''
  );

  useEffect(() => {
    if (!isSuperadmin && currentUser?.id) {
      setSelectedTtdTeacherId(currentUser.id);
    } else if (isSuperadmin && !guruList.some((g) => g.id === selectedTtdTeacherId)) {
      setSelectedTtdTeacherId(guruList[0]?.id || '');
    }
  }, [isSuperadmin, currentUser?.id, guruList, selectedTtdTeacherId]);

  const targetTeacherForTtd = isSuperadmin
    ? guruList.find((g) => g.id === selectedTtdTeacherId)
    : ownTeacher;

  // Tanggal rapor pribadi guru (untuk halaman Pengaturan Guru)
  const [guruReportDate, setGuruReportDate] = useState<string>(
    () => ownTeacher?.reportDate?.trim() || db.settings.reportDate || ''
  );
  const [dateSaved, setDateSaved] = useState(false);

  useEffect(() => {
    if (ownTeacher) {
      setGuruReportDate(ownTeacher.reportDate?.trim() || db.settings.reportDate || '');
    }
  }, [ownTeacher?.reportDate, ownTeacher?.id, db.settings.reportDate]);

  // Confirm Dialog state for every delete action
  const [pendingDelete, setPendingDelete] = useState<
    | { type: 'kepsek_ttd' }
    | { type: 'teacher_ttd'; teacherId: string; teacherName: string }
    | { type: 'drive_folder'; id: string; label: string }
    | null
  >(null);

  useEffect(() => {
    setForm((prev) => ({
      ...db.settings,
      raporLayout: normalizeRaporLayout(db.settings.raporLayout),
      backupFolderId: db.settings.backupFolderId || DEFAULT_BACKUP_FOLDER_ID,
      backupMaxFiles: db.settings.backupMaxFiles || DEFAULT_BACKUP_MAX_FILES,
      gasWebAppUrlOverride: prev.gasWebAppUrlOverride || db.settings.gasWebAppUrlOverride,
    }));
  }, [db.settings]);

  const layout: RaporLayoutSettings = normalizeRaporLayout(form.raporLayout);
  const previewIndoCss = resolveIndoFontCss(layout.indoFontFamily);
  const previewArabicCss = resolveArabicFontCss(layout.arabicFontFamily);

  const updateLayout = (patch: Partial<RaporLayoutSettings>) => {
    setForm((prev) => ({
      ...prev,
      raporLayout: {
        ...normalizeRaporLayout(prev.raporLayout),
        ...patch,
      },
    }));
  };

  const readFileAsDataUrl = (file: File, onDone: (dataUrl: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onDone(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUploadSchoolAsset = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'logoUrl' | 'faviconUrl' | 'ogImageUrl' | 'principalSignatureUrl',
    label: string
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProgress({ pct: 35, label: `Memuat ${label}…` });
    readFileAsDataUrl(file, (url) => {
      if (field === 'principalSignatureUrl') {
        const nextSettings: SchoolSettings = {
          ...form,
          principalSignatureUrl: url,
          showPrincipalSignature: true,
        };
        setForm(nextSettings);
        void saveSchoolSettings(nextSettings);
        showToast(
          'success',
          'TTD Kepala Sekolah tersimpan dan langsung dipakai bersama di seluruh akun guru.'
        );
      } else {
        setForm((prev) => ({
          ...prev,
          [field]: url,
        }));
      }
      setProgress({ pct: 100, label: `${label} siap` });
      window.setTimeout(() => setProgress(null), 350);
    });
    e.target.value = '';
  };

  const handleUploadTeacherTtd = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!targetTeacherForTtd) {
      showToast('info', 'Pilih guru terlebih dahulu sebelum mengunggah tanda tangan.');
      e.target.value = '';
      return;
    }
    setProgress({ pct: 40, label: `Menyimpan TTD ${formatPersonName(targetTeacherForTtd.name, teacherNameMode)}…` });
    readFileAsDataUrl(file, async (url) => {
      try {
        await upsertTeacher({ ...targetTeacherForTtd, signatureUrl: url });
        if (!form.showTeacherSignature) {
          const nextSettings = { ...form, showTeacherSignature: true };
          setForm(nextSettings);
          await saveSchoolSettings(nextSettings);
        }
      } finally {
        setProgress({ pct: 100, label: 'TTD Guru tersimpan' });
        window.setTimeout(() => setProgress(null), 320);
      }
    });
    e.target.value = '';
  };

  const handleSaveGuruReportDate = () => {
    if (!ownTeacher) return;
    void upsertTeacher({ ...ownTeacher, reportDate: guruReportDate.trim() });
    setDateSaved(true);
    window.setTimeout(() => setDateSaved(false), 1500);
  };

  const handleSave = () => {
    if (isSuperadmin && !form.schoolName.trim()) {
      showToast('error', 'Nama sekolah tidak boleh kosong.');
      setActiveTab('identity');
      return;
    }
    const safeMax = Math.max(50, Math.min(100, Math.round(form.tilawahBenchmark) || 95));
    const safeKkm = Math.min(safeMax, clampScore(form.kkm, safeMax));

    if (!isSuperadmin) {
      // Guru hanya memperbarui pengaturan rapor, KKM, batas nilai maksimal, dan TTD bersama
      void saveSchoolSettings({
        ...db.settings,
        kkm: safeKkm,
        tilawahBenchmark: safeMax,
        showPrincipalSignature: form.showPrincipalSignature,
        showTeacherSignature: form.showTeacherSignature,
        principalSignatureUrl: form.principalSignatureUrl,
        raporLayout: {
          ...layout,
          indoFontSizePt: layout.tableBodyFontSizePt,
        },
      });
      if (ownTeacher && guruReportDate.trim() !== (ownTeacher.reportDate || '').trim()) {
        void upsertTeacher({ ...ownTeacher, reportDate: guruReportDate.trim() });
      }
    } else {
      void saveSchoolSettings({
        ...form,
        tilawahBenchmark: safeMax,
        kkm: safeKkm,
        rootDriveFolderId: extractDriveId(form.rootDriveFolderId),
        backupFolderId: extractDriveId(form.backupFolderId || DEFAULT_BACKUP_FOLDER_ID),
        backupMaxFiles: Math.round(
          clampNumber(
            form.backupMaxFiles ?? DEFAULT_BACKUP_MAX_FILES,
            10,
            200,
            DEFAULT_BACKUP_MAX_FILES
          )
        ),
        raporLayout: {
          ...layout,
          indoFontSizePt: layout.tableBodyFontSizePt,
        },
      });
    }

    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1600);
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

  const executeConfirmedDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.type === 'kepsek_ttd') {
      const next = {
        ...form,
        principalSignatureUrl: '',
        showPrincipalSignature: false,
      };
      setForm(next);
      void saveSchoolSettings(next);
    } else if (pendingDelete.type === 'teacher_ttd') {
      const target = db.teachers.find((t) => t.id === pendingDelete.teacherId);
      if (target) {
        void upsertTeacher({ ...target, signatureUrl: '' });
      }
    } else if (pendingDelete.type === 'drive_folder') {
      setForm((prev) => ({
        ...prev,
        driveFolders: prev.driveFolders.filter((f) => f.id !== pendingDelete.id),
      }));
    }
    setPendingDelete(null);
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

  const handleManualBackupNow = async () => {
    setBusyAction('backup');
    setProgress({ pct: 40, label: 'Membuat file BACK UP spreadsheet ke Google Drive…' });
    try {
      const folderId = extractDriveId(form.backupFolderId || DEFAULT_BACKUP_FOLDER_ID);
      const maxFiles = Math.round(
        clampNumber(form.backupMaxFiles ?? DEFAULT_BACKUP_MAX_FILES, 10, 200, DEFAULT_BACKUP_MAX_FILES)
      );
      const activeUrl = form.gasWebAppUrlOverride.trim() || effectiveGasUrl;
      await runManualBackup(activeUrl, folderId, maxFiles);
      setProgress({ pct: 100, label: 'Proses backup selesai' });
    } finally {
      await new Promise((r) => setTimeout(r, 260));
      setProgress(null);
      setBusyAction(null);
    }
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

  const showSaveSchoolBtn = effectiveTab !== 'teachers' && effectiveTab !== 'codegs';
  const cleanBackupFolderId = extractDriveId(form.backupFolderId || DEFAULT_BACKUP_FOLDER_ID);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-sky-50">
            {isSuperadmin ? 'Pengaturan Sekolah & Admin' : 'Pengaturan Rapor & Tanda Tangan'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-sky-200/80">
            {isSuperadmin
              ? 'Atur identitas sekolah, TTD Kepala Sekolah & per-guru, ukuran font & kertas rapor, akun guru, Drive, dan Code.gs.'
              : 'Atur tanda tangan pribadi Anda, TTD Kepala Sekolah bersama, tanggal rapor, KKM, batas nilai maksimal, serta tampilan cetak rapor.'}
          </p>
        </div>

        {showSaveSchoolBtn && (
          <button
            type="button"
            onClick={handleSave}
            className="prism-cta inline-flex items-center justify-center gap-2 h-10 rounded-xl px-5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
          >
            {justSaved ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            <span>{justSaved ? 'Tersimpan' : 'Simpan Pengaturan'}</span>
          </button>
        )}
      </div>

      {progress && (
        <div className="prism-glass rounded-2xl p-4">
          <StripedProgressBar progress={progress.pct} label={progress.label} />
        </div>
      )}

      {/* Role-aware Tabs */}
      <div
        className={`prism-glass rounded-2xl p-1.5 grid gap-1.5 ${
          isSuperadmin
            ? 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7'
            : 'grid-cols-2 max-w-xl'
        }`}
      >
        {availableTabs.map((tab) => {
          const Icon = tab.icon;
          const active = effectiveTab === tab.id;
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
              <span className={isSuperadmin ? 'hidden 2xl:inline truncate' : 'truncate'}>
                {tab.label}
              </span>
              {isSuperadmin && <span className="2xl:hidden truncate">{tab.shortLabel}</span>}
            </button>
          );
        })}
      </div>

      {/* Active Tab Content with Smooth Transition */}
      <div key={effectiveTab} className="animate-tab-enter">
      {/* TAB 1: IDENTITAS & TTD (SUPERADMIN) ATAU TTD, TANGGAL & KKM (GURU) */}
      {effectiveTab === 'identity' && (
        <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-5">
          {/* Identitas Sekolah — khusus Superadmin */}
          {isSuperadmin && (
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
                    Semester Bawaan Sekolah
                  </label>
                  <SegmentedRadio<'Ganjil' | 'Genap'>
                    value={form.semester}
                    onChange={(val) => setForm({ ...form, semester: val })}
                    ariaLabel="Pilih Semester Bawaan"
                    options={[
                      { value: 'Ganjil', label: 'Sem 1 (Ganjil)' },
                      { value: 'Genap', label: 'Sem 2 (Genap)' },
                    ]}
                  />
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
                    Tanggal Rapor Bawaan
                  </label>
                  <input
                    type="text"
                    value={form.reportDate}
                    onChange={(e) => setForm({ ...form, reportDate: e.target.value })}
                    placeholder="18 Desember 2026"
                    className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm text-slate-900 dark:text-sky-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                    KKM (0–{form.tilawahBenchmark || 95})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={form.tilawahBenchmark || 95}
                    value={form.kkm}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        kkm: clampScore(e.target.value, form.tilawahBenchmark || 95),
                      })
                    }
                    className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-bold text-slate-900 dark:text-sky-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                    Nilai Maksimal (Standar 95)
                  </label>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    value={form.tilawahBenchmark}
                    onChange={(e) =>
                      setForm({ ...form, tilawahBenchmark: clampScore(e.target.value, 100) })
                    }
                    className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-bold text-slate-900 dark:text-sky-50"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Pengaturan Tanggal Rapor & KKM khusus Guru */}
          {!isSuperadmin && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-6">
                <label
                  htmlFor="guru-report-date"
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5"
                >
                  <Calendar className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-400" />
                  <span>Tanggal Rapor Pilihan Anda ({db.settings.city})</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="guru-report-date"
                    type="text"
                    value={guruReportDate}
                    onChange={(e) => setGuruReportDate(e.target.value)}
                    placeholder="Contoh: 18 Desember 2026"
                    className="prism-control flex-1 min-w-0 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-sm font-semibold text-slate-900 dark:text-sky-50"
                  />
                  <input
                    type="date"
                    aria-label="Pilih tanggal rapor dari kalender"
                    value={parseIndonesianDateToIso(guruReportDate)}
                    onChange={(e) => {
                      const formatted = formatIndonesianDateFromIso(e.target.value);
                      if (formatted) setGuruReportDate(formatted);
                    }}
                    className="prism-control w-11 shrink-0 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-2 text-xs cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={handleSaveGuruReportDate}
                    className="inline-flex items-center gap-1 h-11 shrink-0 rounded-xl border border-sky-300/80 dark:border-cyan-700/60 bg-sky-50/90 dark:bg-sky-950/60 px-3 text-xs font-bold text-sky-800 dark:text-cyan-200 hover:bg-sky-100 cursor-pointer whitespace-nowrap"
                  >
                    {dateSaved ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
                    <span>{dateSaved ? 'Disimpan' : 'Simpan'}</span>
                  </button>
                </div>
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  KKM Ketuntasan (0–{form.tilawahBenchmark || 95})
                </label>
                <input
                  type="number"
                  min={0}
                  max={form.tilawahBenchmark || 95}
                  value={form.kkm}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      kkm: clampScore(e.target.value, form.tilawahBenchmark || 95),
                    })
                  }
                  className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-bold text-slate-900 dark:text-sky-50"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Nilai Maksimal (Standar 95)
                </label>
                <input
                  type="number"
                  min={50}
                  max={100}
                  value={form.tilawahBenchmark}
                  onChange={(e) =>
                    setForm({ ...form, tilawahBenchmark: clampScore(e.target.value, 100) })
                  }
                  className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-bold text-slate-900 dark:text-sky-50"
                />
              </div>

              <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200/70 dark:border-cyan-900/50 bg-sky-50/60 dark:bg-slate-900/50 px-3.5 py-2.5 text-xs">
                <span className="text-slate-600 dark:text-sky-200/85">
                  Ingin mengatur item rubrik atau rentang huruf predikat (A, B+, B, C, D)?
                </span>
                <Link
                  to="/rubric"
                  className="inline-flex items-center gap-1.5 font-bold text-sky-700 dark:text-cyan-300 hover:underline"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  <span>Buka Rubrik &amp; Skala Nilai</span>
                </Link>
              </div>
            </div>
          )}

          {/* TTD BERSAMA KEPALA SEKOLAH & TTD PER-GURU */}
          <div
            className={`${isSuperadmin ? 'pt-4 border-t border-sky-200/60 dark:border-cyan-900/50' : ''} grid grid-cols-1 md:grid-cols-2 gap-4`}
          >
            {/* 1. TTD Kepala Sekolah (1 Bersama untuk Seluruh Akun Guru) */}
            <div className="rounded-xl border border-sky-200/70 dark:border-cyan-900/50 bg-white/60 dark:bg-slate-950/50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-sky-50">
                    TTD Kepala Satuan Pendidikan (Bersama Semua Guru)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {formatPersonName(form.principalName || 'Kepala Sekolah', teacherNameMode)} · Siapa pun yang mengunggah duluan langsung terpakai di semua akun guru.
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
                  <label className="inline-flex items-center gap-1.5 h-9 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-sky-50/90 dark:bg-slate-900 px-3 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-100 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{form.principalSignatureUrl ? 'Ganti TTD' : 'Unggah PNG/JPG'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleUploadSchoolAsset(e, 'principalSignatureUrl', 'TTD Kepala Sekolah')
                      }
                    />
                  </label>
                  {form.principalSignatureUrl && (
                    <button
                      type="button"
                      onClick={() => setPendingDelete({ type: 'kepsek_ttd' })}
                      className="inline-flex items-center gap-1 h-9 rounded-xl border border-rose-200 dark:border-rose-900/50 px-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* 2. TTD Guru Pengajar (Strictly Per-Teacher) */}
            <div className="rounded-xl border border-sky-200/70 dark:border-cyan-900/50 bg-white/60 dark:bg-slate-950/50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-sky-50">
                    {isSuperadmin
                      ? 'TTD Pengajar Al-Qur\'an (Per Guru)'
                      : 'TTD Pengajar Al-Qur\'an (TTD Pribadi Anda)'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isSuperadmin
                      ? 'Setiap guru memiliki TTD berbeda. Pilih nama guru terlebih dahulu.'
                      : `Khusus untuk akun Anda: ${formatPersonName(ownTeacher?.name || currentUser?.name || '', teacherNameMode)}`}
                  </p>
                </div>
                <OnOffLabelToggle
                  checked={Boolean(form.showTeacherSignature)}
                  onChange={(val) => setForm({ ...form, showTeacherSignature: val })}
                  ariaLabel="Aktifkan TTD Pengajar di rapor"
                />
              </div>

              {/* Pemilih Guru wajib tampil jelas jika Superadmin */}
              {isSuperadmin && (
                <div>
                  <label
                    htmlFor="admin-ttd-teacher-select"
                    className="block text-[11px] font-semibold text-sky-800 dark:text-cyan-300 mb-1"
                  >
                    Pilih Guru Pemilik TTD:
                  </label>
                  {guruList.length === 0 ? (
                    <p className="text-xs text-amber-700 dark:text-amber-300">
                      Belum ada guru terdaftar. Tambahkan guru di tab <strong>Kelola Guru</strong>.
                    </p>
                  ) : (
                    <select
                      id="admin-ttd-teacher-select"
                      value={selectedTtdTeacherId}
                      onChange={(e) => setSelectedTtdTeacherId(e.target.value)}
                      className="h-9 w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/95 dark:bg-slate-950/80 px-3 text-xs font-bold text-slate-900 dark:text-sky-50"
                    >
                      {guruList.map((g) => (
                        <option key={g.id} value={g.id}>
                          {formatPersonName(g.name, teacherNameMode)} — {g.waNumber}
                          {g.signatureUrl ? ' (Sudah ada TTD)' : ' (Belum ada TTD)'}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div className="flex items-center gap-3">
                <div className="h-14 w-28 rounded-lg border border-dashed border-sky-300 dark:border-cyan-800 bg-white flex items-center justify-center p-1 shrink-0 overflow-hidden">
                  {targetTeacherForTtd?.signatureUrl ? (
                    <img
                      src={targetTeacherForTtd.signatureUrl}
                      alt="TTD Guru"
                      className="max-h-12 max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-[10px] text-slate-400">Belum ada</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <label
                    className={`inline-flex items-center gap-1.5 h-9 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-sky-50/90 dark:bg-slate-900 px-3 text-xs font-semibold text-sky-800 dark:text-cyan-200 ${
                      targetTeacherForTtd ? 'hover:bg-sky-100 cursor-pointer' : 'opacity-40 pointer-events-none'
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{targetTeacherForTtd?.signatureUrl ? 'Ganti TTD' : 'Unggah PNG/JPG'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={!targetTeacherForTtd}
                      onChange={handleUploadTeacherTtd}
                    />
                  </label>
                  {targetTeacherForTtd?.signatureUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setPendingDelete({
                          type: 'teacher_ttd',
                          teacherId: targetTeacherForTtd.id,
                          teacherName: formatPersonName(targetTeacherForTtd.name, teacherNameMode),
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

      {/* TAB 2: LAYOUT KERTAS, MARGIN & UKURAN FONT TERPISAH PER BAGIAN RAPOR */}
      {effectiveTab === 'raporLayout' && (
        <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-sky-50">
                Pengaturan Cetak Rapor (Kertas, Margin &amp; Ukuran Font Per Bagian)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Bedakan ukuran huruf di Kop Surat, Header Tabel, Isi Tabel, Bagian Bawah (Catatan &amp; TTD), serta huruf Arab.
              </p>
            </div>
            <button
              type="button"
              onClick={() => updateLayout({ ...DEFAULT_RAPOR_LAYOUT })}
              className="inline-flex items-center gap-1.5 h-9 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-sky-50/90 dark:bg-slate-900 px-3 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-100 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Standar</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-4">
              {/* Ukuran Kertas */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Ukuran Kertas Cetak
                </label>
                <SegmentedRadio<RaporPaperSize>
                  value={layout.paperSize}
                  onChange={(val) => updateLayout({ paperSize: val })}
                  ariaLabel="Pilih ukuran kertas rapor"
                  options={[
                    { value: 'A4', label: 'A4 (210×297 mm)' },
                    { value: 'F4', label: 'F4 / Folio (215×330 mm)' },
                    { value: 'Letter', label: 'Letter (216×279 mm)' },
                  ]}
                />
              </div>

              {/* Margin (mm) */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                  Margin Halaman (mm)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-sky-300/80 mb-1">
                      Atas (mm)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={layout.marginTopMm}
                      onChange={(e) =>
                        updateLayout({ marginTopMm: clampNumber(e.target.value, 0, 40, 10) })
                      }
                      className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-bold text-slate-900 dark:text-sky-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-sky-300/80 mb-1">
                      Bawah (mm)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={layout.marginBottomMm}
                      onChange={(e) =>
                        updateLayout({ marginBottomMm: clampNumber(e.target.value, 0, 40, 10) })
                      }
                      className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-bold text-slate-900 dark:text-sky-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-sky-300/80 mb-1">
                      Kiri (mm)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={layout.marginLeftMm}
                      onChange={(e) =>
                        updateLayout({ marginLeftMm: clampNumber(e.target.value, 0, 40, 12) })
                      }
                      className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-bold text-slate-900 dark:text-sky-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-sky-300/80 mb-1">
                      Kanan (mm)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={layout.marginRightMm}
                      onChange={(e) =>
                        updateLayout({ marginRightMm: clampNumber(e.target.value, 0, 40, 12) })
                      }
                      className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-bold text-slate-900 dark:text-sky-50"
                    />
                  </div>
                </div>
              </div>

              {/* Pilihan Jenis Font */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                    Jenis Font Bahasa Indonesia
                  </label>
                  <select
                    value={layout.indoFontFamily}
                    onChange={(e) => updateLayout({ indoFontFamily: e.target.value })}
                    className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-semibold text-slate-900 dark:text-sky-50"
                  >
                    {INDO_FONT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                    Jenis Font Bahasa Arab
                  </label>
                  <select
                    value={layout.arabicFontFamily}
                    onChange={(e) => updateLayout({ arabicFontFamily: e.target.value })}
                    className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-semibold text-slate-900 dark:text-sky-50"
                  >
                    {ARABIC_FONT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Ukuran Font Terpisah: Kop, Header Tabel, Isi Tabel, Bagian Bawah, Arab */}
              <div className="rounded-2xl border border-sky-200/75 dark:border-cyan-900/50 bg-sky-50/55 dark:bg-slate-950/45 p-3.5 sm:p-4 space-y-3">
                <p className="text-xs font-bold text-slate-800 dark:text-sky-100">
                  Ukuran Font Per Bagian Rapor (dalam satuan pt)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-sky-200 mb-1">
                      1. Kop Surat (Indo)
                    </label>
                    <input
                      type="number"
                      min={7}
                      max={18}
                      step={0.5}
                      value={layout.kopFontSizePt}
                      onChange={(e) =>
                        updateLayout({ kopFontSizePt: clampNumber(e.target.value, 7, 18, 11) })
                      }
                      className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/95 dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-sky-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-sky-200 mb-1">
                      2. Kop Surat (Arab)
                    </label>
                    <input
                      type="number"
                      min={8}
                      max={24}
                      step={0.5}
                      value={layout.arabicKopFontSizePt}
                      onChange={(e) =>
                        updateLayout({
                          arabicKopFontSizePt: clampNumber(e.target.value, 8, 24, 14),
                        })
                      }
                      className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/95 dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-sky-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-sky-200 mb-1">
                      3. Header Tabel
                    </label>
                    <input
                      type="number"
                      min={6.5}
                      max={16}
                      step={0.5}
                      value={layout.tableHeaderFontSizePt}
                      onChange={(e) =>
                        updateLayout({
                          tableHeaderFontSizePt: clampNumber(e.target.value, 6.5, 16, 10),
                        })
                      }
                      className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/95 dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-sky-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-sky-200 mb-1">
                      4. Isi / Dalam Tabel
                    </label>
                    <input
                      type="number"
                      min={6.5}
                      max={16}
                      step={0.5}
                      value={layout.tableBodyFontSizePt}
                      onChange={(e) =>
                        updateLayout({
                          tableBodyFontSizePt: clampNumber(e.target.value, 6.5, 16, 10),
                        })
                      }
                      className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/95 dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-sky-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-sky-200 mb-1">
                      5. Bagian Bawah (Catatan &amp; TTD)
                    </label>
                    <input
                      type="number"
                      min={6.5}
                      max={16}
                      step={0.5}
                      value={layout.footerFontSizePt}
                      onChange={(e) =>
                        updateLayout({
                          footerFontSizePt: clampNumber(e.target.value, 6.5, 16, 10),
                        })
                      }
                      className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/95 dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-sky-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-sky-200 mb-1">
                      6. Arab di Tabel &amp; Predikat
                    </label>
                    <input
                      type="number"
                      min={8}
                      max={22}
                      step={0.5}
                      value={layout.arabicFontSizePt}
                      onChange={(e) =>
                        updateLayout({
                          arabicFontSizePt: clampNumber(e.target.value, 8, 22, 12.5),
                        })
                      }
                      className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/95 dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-sky-50"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Live Preview Box showing Kop, Header Tabel, Isi Tabel, and Footer distinctly */}
            <div className="lg:col-span-5 space-y-2.5">
              <p className="text-xs font-semibold text-slate-600 dark:text-sky-200">
                Pratinjau Langsung ({layout.paperSize} · Margin {layout.marginTopMm}/{layout.marginRightMm}/{layout.marginBottomMm}/{layout.marginLeftMm} mm)
              </p>
              <div
                className="rounded-2xl border border-slate-300 bg-white text-black p-4 shadow-md space-y-3"
                style={{ fontFamily: previewIndoCss }}
              >
                {/* Kop */}
                <div
                  className="flex items-center justify-between gap-2 border-b-2 border-double pb-2"
                  style={{ borderColor: layout.tableBorderColor }}
                >
                  <div
                    className="font-bold uppercase leading-tight"
                    style={{ fontSize: `${layout.kopFontSizePt}pt` }}
                  >
                    <p>LAPORAN HASIL BELAJAR</p>
                    <p>{form.schoolName}</p>
                  </div>
                  <div
                    dir="rtl"
                    className="font-bold leading-tight text-right"
                    style={{
                      fontFamily: previewArabicCss,
                      fontSize: `${layout.arabicKopFontSizePt}pt`,
                    }}
                  >
                    كشف درجات تعليم القرآن
                  </div>
                </div>

                {/* Judul Bagian */}
                <div
                  className="flex items-baseline justify-between font-bold"
                  style={{
                    fontSize: `${layout.tableBodyFontSizePt}pt`,
                    color: layout.sectionTitleColor,
                  }}
                >
                  <span>2. TAHFIDZ / HAFALAN</span>
                  <span style={{ fontFamily: previewArabicCss }} dir="rtl">
                    (تحفيظ)
                  </span>
                </div>

                {/* Tabel: Header vs Isi */}
                <table
                  className="w-full border-collapse border text-center"
                  style={{ borderColor: layout.tableBorderColor }}
                >
                  <thead>
                    <tr
                      className="font-bold"
                      style={{
                        fontSize: `${layout.tableHeaderFontSizePt}pt`,
                        backgroundColor: layout.tableHeaderBgColor,
                        color: layout.tableHeaderTextColor,
                      }}
                    >
                      <th className="border px-2 py-1" style={{ borderColor: layout.tableBorderColor }}>
                        Surah
                      </th>
                      <th className="border px-2 py-1" style={{ borderColor: layout.tableBorderColor }}>
                        Nilai
                      </th>
                      <th className="border px-2 py-1" style={{ borderColor: layout.tableBorderColor }}>
                        Keterangan
                      </th>
                    </tr>
                  </thead>
                  <tbody style={{ fontSize: `${layout.tableBodyFontSizePt}pt` }}>
                    <tr>
                      <td
                        className="border px-2 py-1 font-bold"
                        style={{
                          borderColor: layout.tableBorderColor,
                          fontFamily: previewArabicCss,
                          fontSize: `${layout.arabicFontSizePt}pt`,
                        }}
                      >
                        المُرْسَلات
                      </td>
                      <td
                        className="border px-2 py-1 font-score font-bold"
                        style={{ borderColor: layout.tableBorderColor }}
                      >
                        90 (A)
                      </td>
                      <td
                        className="border px-2 py-1 font-bold"
                        style={{
                          borderColor: layout.tableBorderColor,
                          fontFamily: previewArabicCss,
                          fontSize: `${layout.arabicFontSizePt}pt`,
                        }}
                      >
                        ممتاز
                      </td>
                    </tr>
                    <tr
                      className="font-bold"
                      style={{ backgroundColor: layout.summaryRowBgColor }}
                    >
                      <td className="border px-2 py-1" style={{ borderColor: layout.tableBorderColor }}>
                        RATA-RATA
                      </td>
                      <td
                        className="border px-2 py-1 font-score"
                        style={{ borderColor: layout.tableBorderColor }}
                      >
                        90 (A)
                      </td>
                      <td
                        className="border px-2 py-1"
                        style={{
                          borderColor: layout.tableBorderColor,
                          fontFamily: previewArabicCss,
                        }}
                      >
                        ممتاز
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Bagian Bawah: Catatan & TTD */}
                <div
                  className="border p-2 space-y-1.5"
                  style={{
                    fontSize: `${layout.footerFontSizePt}pt`,
                    borderColor: layout.tableBorderColor,
                  }}
                >
                  <p className="italic text-center">
                    Alhamdulillah, ananda telah berusaha dengan baik. Barakallahu fiik.
                  </p>
                  <div
                    className="flex justify-between font-bold pt-1 border-t"
                    style={{ borderColor: layout.tableBorderColor }}
                  >
                    <span>Kepala Sekolah</span>
                    <span>Pengajar Al-Qur&apos;an</span>
                    <span>Orang Tua/Wali</span>
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Klik <strong>Simpan Pengaturan</strong> di kanan atas agar perubahan diterapkan ke halaman Rapor &amp; Cetak PDF.
              </p>
            </div>
          </div>

          {/* Pengaturan Warna Rapor (Palette & Titik Warna Lingkaran/Kotak) */}
          <div className="pt-4 border-t border-sky-200/60 dark:border-cyan-900/50 space-y-2.5">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-sky-50">
                Pengaturan Warna Rapor (Palette &amp; Titik Warna)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ubah warna header tabel, teks header, garis tabel, judul bagian, maupun baris rata-rata. Perubahan langsung terlihat pada pratinjau di atas dan halaman Rapor.
              </p>
            </div>
            <ColorPickerPanel compact layout={layout} onChangeColors={updateLayout} />
          </div>
        </section>
      )}

      {/* TAB 3 (SUPERADMIN): KELOLA AKUN GURU */}
      {isSuperadmin && effectiveTab === 'teachers' && <TeacherManagerPanel showHeader={true} />}

      {/* TAB 4 (SUPERADMIN): LOGO, FAVICON & PREVIEW LINK WHATSAPP */}
      {isSuperadmin && effectiveTab === 'branding' && (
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
                        onChange={(e) => handleUploadSchoolAsset(e, 'logoUrl', 'Logo Sekolah')}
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
                        onChange={(e) => handleUploadSchoolAsset(e, 'faviconUrl', 'Favicon')}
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

      {/* TAB 5 (SUPERADMIN): FOLDER GOOGLE DRIVE & AUTO-BACKUP SPREADSHEET */}
      {isSuperadmin && effectiveTab === 'drive' && (
        <div className="space-y-4">
          {/* Auto-Backup Spreadsheet Card */}
          <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
              <div>
                <h2 className="inline-flex items-center gap-2 text-base font-bold text-slate-900 dark:text-sky-50">
                  <HardDriveDownload className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  <span>Auto-Backup Spreadsheet Otomatis (1 Jam Setelah Perubahan Terakhir)</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Setiap ada pengeditan/penambahan data, Apps Script menjadwalkan 1 kali backup otomatis tepat 1 jam setelah edit terakhir. Format nama:{' '}
                  <strong className="font-score text-slate-700 dark:text-sky-200">
                    BACK UP - 2026 05 18 09.37
                  </strong>
                  .
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {cleanBackupFolderId && (
                  <a
                    href={`https://drive.google.com/drive/folders/${cleanBackupFolderId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 h-10 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-900 px-3.5 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-50 whitespace-nowrap"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Buka Folder Backup</span>
                  </a>
                )}
                <button
                  type="button"
                  disabled={busyAction !== null || !effectiveGasUrl}
                  onClick={() => void handleManualBackupNow()}
                  className="prism-cta inline-flex items-center gap-1.5 h-10 rounded-xl px-4 text-xs font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <HardDriveDownload className="h-4 w-4" />
                  <span>{busyAction === 'backup' ? 'Membuat Backup…' : 'Backup Sekarang (Tes)'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-9">
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  ID atau Link Folder Google Drive Tujuan Backup
                </label>
                <input
                  type="text"
                  value={form.backupFolderId || DEFAULT_BACKUP_FOLDER_ID}
                  onChange={(e) => setForm({ ...form, backupFolderId: e.target.value })}
                  placeholder="https://drive.google.com/drive/folders/13QF694Gt62UZhUKMt5dVn7AFM-w20GkD"
                  className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-xs text-slate-900 dark:text-sky-50"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Batas Maksimal File Backup
                </label>
                <input
                  type="number"
                  min={10}
                  max={200}
                  value={form.backupMaxFiles ?? DEFAULT_BACKUP_MAX_FILES}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      backupMaxFiles: Math.round(
                        clampNumber(e.target.value, 10, 200, DEFAULT_BACKUP_MAX_FILES)
                      ),
                    })
                  }
                  className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-bold text-slate-900 dark:text-sky-50"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Jika jumlah file backup melebihi batas maksimal ({form.backupMaxFiles ?? 100} file), file backup paling lama akan dihapus otomatis ke Trash Drive agar penyimpanan tetap rapi.
            </p>
          </section>

          {/* Arsip Rapor PDF Folders */}
          <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-sky-50">
                  Folder Arsip Rapor PDF &amp; Pola Penamaan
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
                          onClick={() =>
                            setPendingDelete({
                              type: 'drive_folder',
                              id: folder.id,
                              label: folder.label || folder.folderName,
                            })
                          }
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
        </div>
      )}

      {/* TAB 6 (SUPERADMIN): KONEKSI APPS SCRIPT & 3 SHEET */}
      {isSuperadmin && effectiveTab === 'connection' && (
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
                  URL Web App sudah terpasang di GitHub Secret{' '}
                  <span className="font-score font-semibold">VITE_GAS_WEB_APP_URL</span>. Semua guru &amp; perangkat otomatis membaca dan menyimpan ke Google Sheets yang sama.
                </p>
              </>
            ) : effectiveGasUrl ? (
              <>
                <p className="font-bold">Terhubung Hanya di Perangkat Ini</p>
                <p className="opacity-90">
                  Agar data HP, Laptop, dan seluruh HP Guru otomatis tampil tanpa menempel URL satu per satu, tambahkan Secret{' '}
                  <span className="font-score font-semibold">VITE_GAS_WEB_APP_URL</span> di GitHub (Settings → Secrets and variables → Actions).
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
              placeholder={globalGasUrl || 'https://script.google.com/macros/s/AKfycb.../exec'}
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

      {/* TAB 7 (SUPERADMIN): KODE CODE.GS SIAP SALIN & UNDUH */}
      {isSuperadmin && effectiveTab === 'codegs' && (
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

      {/* Confirmation Dialog for all delete actions */}
      <ConfirmDialog
        open={pendingDelete !== null}
        title={
          pendingDelete?.type === 'kepsek_ttd'
            ? 'Hapus TTD Kepala Sekolah?'
            : pendingDelete?.type === 'teacher_ttd'
              ? `Hapus TTD ${pendingDelete.teacherName}?`
              : `Hapus konfigurasi folder "${pendingDelete?.type === 'drive_folder' ? pendingDelete.label : ''}"?`
        }
        message={
          pendingDelete?.type === 'kepsek_ttd'
            ? 'TTD Kepala Sekolah berlaku bersama di semua akun guru. Jika dihapus, kolom TTD Kepala Sekolah akan kosong hingga diunggah kembali.'
            : pendingDelete?.type === 'teacher_ttd'
              ? `Gambar tanda tangan milik ${pendingDelete.teacherName} akan dihapus. Anda tetap dapat mengunggahnya kembali kapan saja.`
              : 'Item ini akan dihapus dari daftar pengaturan.'
        }
        confirmLabel="Ya, Hapus"
        onCancel={() => setPendingDelete(null)}
        onConfirm={executeConfirmedDelete}
      />
    </div>
  );
};
