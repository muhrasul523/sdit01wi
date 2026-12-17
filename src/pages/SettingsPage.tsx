import React, { useState } from 'react';
import {
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  FolderSync,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import codeGsRaw from '../../apps_script/Code.gs?raw';
import { useApp } from '../context/AppContext';
import { DriveFolderConfig, SchoolSettings } from '../types/bthq';
import { clampScore } from '../utils/formatters';
import { OnOffLabelToggle } from '../components/ui/Toggles';
import { StripedProgressBar } from '../components/ui/Loaders';

function extractDriveId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/[-\w]{25,}/);
  return match ? match[0] : trimmed;
}

export const SettingsPage: React.FC = () => {
  const {
    db,
    saveSchoolSettings,
    syncDriveFolders,
    initRemoteSheets,
    showToast,
  } = useApp();

  const [form, setForm] = useState<SchoolSettings>(() => ({ ...db.settings }));
  const [progress, setProgress] = useState<{ pct: number; label: string } | null>(null);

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
    field: 'logoUrl' | 'faviconUrl' | 'ogImageUrl',
    label: string
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProgress({ pct: 35, label: `Memuat ${label}…` });
    readFileAsDataUrl(file, (url) => {
      setForm((prev) => ({ ...prev, [field]: url }));
      setProgress({ pct: 100, label: `${label} siap disimpan` });
      window.setTimeout(() => setProgress(null), 350);
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProgress({ pct: 25, label: 'Menyimpan identitas & konfigurasi sekolah…' });
    await new Promise((r) => setTimeout(r, 140));
    setProgress({ pct: 70, label: 'Menerapkan favicon & menyimpan ke Spreadsheet…' });
    await saveSchoolSettings({
      ...form,
      rootDriveFolderId: extractDriveId(form.rootDriveFolderId),
    });
    setProgress({ pct: 100, label: 'Pengaturan tersimpan' });
    await new Promise((r) => setTimeout(r, 280));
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
    setProgress({ pct: 20, label: 'Memeriksa folder root Google Drive…' });
    await new Promise((r) => setTimeout(r, 150));
    setProgress({ pct: 65, label: 'Membuat & memetakan folder Drive via Apps Script…' });
    const rootId = extractDriveId(form.rootDriveFolderId);
    const updated = await syncDriveFolders(rootId, form.driveFolders);
    setForm((prev) => ({ ...prev, rootDriveFolderId: rootId, driveFolders: updated }));
    setProgress({ pct: 100, label: 'Selesai memproses folder Drive' });
    await new Promise((r) => setTimeout(r, 280));
    setProgress(null);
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

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-sky-50">
            Pengaturan Superadmin
          </h1>
          <p className="text-sm text-slate-600 dark:text-sky-200/80">
            Kelola identitas sekolah, logo, favicon, preview link WhatsApp, folder Google Drive,
            koneksi Spreadsheet (3 sheet), serta salin/unduh kode Code.gs.
          </p>
        </div>

        <button
          type="submit"
          disabled={progress !== null}
          className="prism-cta inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
        >
          <Save className="h-4 w-4" />
          <span>Simpan Semua Pengaturan</span>
        </button>
      </div>

      {progress && (
        <div className="prism-glass rounded-2xl p-4">
          <StripedProgressBar progress={progress.pct} label={progress.label} />
        </div>
      )}

      {/* 1. IDENTITAS SEKOLAH & AKADEMIK */}
      <section className="prism-glass rounded-2xl p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-sky-50 border-b border-sky-200/60 dark:border-cyan-900/50 pb-2.5">
          01. Identitas Sekolah &amp; Periode Rapor
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
              Nama Sekolah / Lembaga
            </label>
            <input
              type="text"
              required
              value={form.schoolName}
              onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
              className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-sky-50"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
              Subjudul Program BTHQ
            </label>
            <input
              type="text"
              value={form.schoolSubtitle}
              onChange={(e) => setForm({ ...form, schoolSubtitle: e.target.value })}
              className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
              Alamat Lengkap Sekolah
            </label>
            <input
              type="text"
              value={form.schoolAddress}
              onChange={(e) => setForm({ ...form, schoolAddress: e.target.value })}
              className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
              Nama Kepala Sekolah
            </label>
            <input
              type="text"
              value={form.principalName}
              onChange={(e) => setForm({ ...form, principalName: e.target.value })}
              className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
              NIP / NIY Kepala Sekolah
            </label>
            <input
              type="text"
              value={form.principalNip}
              onChange={(e) => setForm({ ...form, principalNip: e.target.value })}
              className="font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                Tahun Pelajaran
              </label>
              <input
                type="text"
                value={form.academicYear}
                onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                className="font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 py-2.5 text-sm text-slate-900 dark:text-sky-50"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                Semester
              </label>
              <select
                value={form.semester}
                onChange={(e) =>
                  setForm({ ...form, semester: e.target.value as 'Ganjil' | 'Genap' })
                }
                className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 py-2.5 text-sm text-slate-900 dark:text-sky-50"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">Kota</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 py-2.5 text-sm text-slate-900 dark:text-sky-50"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                Tanggal Rapor
              </label>
              <input
                type="text"
                value={form.reportDate}
                onChange={(e) => setForm({ ...form, reportDate: e.target.value })}
                className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 py-2.5 text-sm text-slate-900 dark:text-sky-50"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                KKM (0–100)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.kkm}
                onChange={(e) => setForm({ ...form, kkm: clampScore(e.target.value) })}
                className="font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 py-2.5 text-sm font-bold text-slate-900 dark:text-sky-50"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. LOGO SEKOLAH, FAVICON & PREVIEW LINK WA */}
      <section className="prism-glass rounded-2xl p-5 sm:p-6 space-y-5">
        <h2 className="text-base font-bold text-slate-900 dark:text-sky-50 border-b border-sky-200/60 dark:border-cyan-900/50 pb-2.5">
          02. Logo Sekolah, Favicon &amp; Preview Link WhatsApp
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center gap-4">
              <img
                src={form.logoUrl || './pwa-192x192.png'}
                alt="Logo Sekolah"
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-xl object-cover border border-sky-200 dark:border-cyan-800 shrink-0"
              />
              <div className="flex-1 space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                  Logo Sekolah (URL atau Unggah)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={form.logoUrl}
                    onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                    placeholder="./pwa-192x192.png"
                    className="flex-1 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 py-2 text-xs text-slate-900 dark:text-sky-50"
                  />
                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-sky-50/90 dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-sky-800 dark:text-cyan-200 cursor-pointer whitespace-nowrap">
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

            <div className="flex items-center gap-4">
              <img
                src={form.faviconUrl || './favicon.svg'}
                alt="Favicon Aplikasi"
                referrerPolicy="no-referrer"
                className="h-12 w-12 rounded-xl object-contain p-1.5 bg-white border border-sky-200 dark:border-cyan-800 shrink-0"
              />
              <div className="flex-1 space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                  Favicon Tab Browser
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={form.faviconUrl}
                    onChange={(e) => setForm({ ...form, faviconUrl: e.target.value })}
                    placeholder="./favicon.svg"
                    className="flex-1 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 py-2 text-xs text-slate-900 dark:text-sky-50"
                  />
                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-sky-50/90 dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-sky-800 dark:text-cyan-200 cursor-pointer whitespace-nowrap">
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

            <div className="space-y-3 pt-2 border-t border-sky-200/60 dark:border-cyan-900/50">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                  Judul Preview Link WhatsApp
                </label>
                <input
                  type="text"
                  value={form.ogTitle}
                  onChange={(e) => setForm({ ...form, ogTitle: e.target.value })}
                  className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2 text-sm text-slate-900 dark:text-sky-50"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                  Deskripsi Preview Link WhatsApp
                </label>
                <textarea
                  rows={2}
                  value={form.ogDescription}
                  onChange={(e) => setForm({ ...form, ogDescription: e.target.value })}
                  className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2 text-xs text-slate-900 dark:text-sky-50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                    Domain Web (Otomatis dari GitHub Actions)
                  </label>
                  <input
                    type="url"
                    value={form.canonicalUrl}
                    onChange={(e) => setForm({ ...form, canonicalUrl: e.target.value })}
                    placeholder="https://muhrasul523.github.io/sdit01wi/"
                    className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 py-2 text-xs text-slate-900 dark:text-sky-50"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                    Gambar Thumbnail WA (1200×630)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={form.ogImageUrl}
                      onChange={(e) => setForm({ ...form, ogImageUrl: e.target.value })}
                      className="flex-1 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 py-2 text-xs text-slate-900 dark:text-sky-50"
                    />
                    <label className="inline-flex items-center gap-1 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-sky-50/90 dark:bg-slate-900 px-2.5 py-2 text-xs font-semibold text-sky-800 dark:text-cyan-200 cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadAsset(e, 'ogImageUrl', 'Thumbnail Preview WA')}
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-3">
            <p className="text-xs font-semibold text-slate-600 dark:text-sky-200">
              Pratinjau Kartu Tautan WhatsApp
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
                  {form.canonicalUrl || 'Otomatis mengikuti alamat GitHub Pages / Custom Domain'}
                </p>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Saat Anda melakukan push ke GitHub, workflow otomatis mengisi alamat domain final,
              file CNAME (jika variabel <span className="font-score">CUSTOM_DOMAIN</span> diisi),
              dan tag gambar besar WhatsApp tanpa perlu edit manual.
            </p>
          </div>
        </div>
      </section>

      {/* 3. FOLDER GOOGLE DRIVE */}
      <section className="prism-glass rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-sky-50">
              03. Folder Google Drive &amp; Pola Penamaan Arsip
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Atur daftar folder Drive beserta format nama file arsip PDF rapor.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={addDriveFolder}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600/15 dark:bg-cyan-500/20 px-3 py-2 text-xs font-semibold text-sky-800 dark:text-cyan-200 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Folder</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSyncDrive()}
              disabled={progress !== null}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-400/70 bg-teal-600/15 px-3.5 py-2 text-xs font-bold text-teal-800 dark:text-teal-200 hover:bg-teal-600/25 cursor-pointer whitespace-nowrap"
            >
              <FolderSync className="h-4 w-4" />
              <span>Buat / Perbarui Folder Drive</span>
            </button>
          </div>
        </div>

        <div className="space-y-1.5 max-w-2xl">
          <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
            ID atau Link Folder Induk Google Drive
          </label>
          <input
            type="text"
            value={form.rootDriveFolderId}
            onChange={(e) => setForm({ ...form, rootDriveFolderId: e.target.value })}
            placeholder="Tempel link folder Drive (https://drive.google.com/drive/folders/...) atau ID folder"
            className="font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-xs text-slate-900 dark:text-sky-50"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                <th className="py-2.5 pr-3">Label</th>
                <th className="py-2.5 px-3">Nama Folder di Drive</th>
                <th className="py-2.5 px-3">Pola Penamaan File</th>
                <th className="py-2.5 px-3">Tautan Folder</th>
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
                      className="w-full min-w-[150px] rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-2.5 py-1.5 font-semibold text-slate-900 dark:text-sky-50"
                    />
                    <p className="font-score text-[10px] text-slate-400">{folder.key}</p>
                  </td>
                  <td className="py-3 px-3">
                    <input
                      type="text"
                      value={folder.folderName}
                      onChange={(e) => updateDriveFolder(folder.id, { folderName: e.target.value })}
                      className="font-score w-full min-w-[170px] rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-2.5 py-1.5 text-slate-900 dark:text-sky-50"
                    />
                  </td>
                  <td className="py-3 px-3">
                    <input
                      type="text"
                      value={folder.namingPattern}
                      onChange={(e) =>
                        updateDriveFolder(folder.id, { namingPattern: e.target.value })
                      }
                      className="font-score w-full min-w-[210px] rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-2.5 py-1.5 text-slate-700 dark:text-sky-100"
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

      {/* 4. KONEKSI APPS SCRIPT */}
      <section className="prism-glass rounded-2xl p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-sky-50 border-b border-sky-200/60 dark:border-cyan-900/50 pb-2.5">
          04. Koneksi Google Apps Script (Struktur 3 Sheet Ringkas)
        </h2>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
            URL Web App Google Apps Script (akhiran /exec)
          </label>
          <input
            type="url"
            value={form.gasWebAppUrlOverride}
            onChange={(e) => setForm({ ...form, gasWebAppUrlOverride: e.target.value })}
            placeholder="https://script.google.com/macros/s/AKfycb.../exec"
            className="font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-xs text-slate-900 dark:text-sky-50"
          />
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Spreadsheet hanya menggunakan 3 sheet: <strong className="font-score">PENGATURAN</strong>,{' '}
            <strong className="font-score">DATA_SEKOLAH</strong> (Guru, Kelas/Kelompok, Siswa), dan{' '}
            <strong className="font-score">NILAI_BTHQ</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => void initRemoteSheets()}
            className="inline-flex items-center gap-2 rounded-xl border border-sky-300/80 dark:border-cyan-700/60 bg-sky-50/90 dark:bg-sky-950/60 px-4 py-2.5 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-100 cursor-pointer"
          >
            <Database className="h-4 w-4" />
            <span>Siapkan 3 Sheet Otomatis di Spreadsheet</span>
          </button>
        </div>
      </section>

      {/* 5. KODE CODE.GS SIAP SALIN & UNDUH */}
      <section className="prism-glass rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
          <div className="space-y-0.5">
            <h2 className="inline-flex items-center gap-2 text-base font-bold text-slate-900 dark:text-sky-50">
              <Code2 className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
              <span>05. Kode Google Apps Script (Code.gs)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Salin atau unduh langsung file <span className="font-score">Code.gs</span> lengkap untuk
              ditempel di editor Apps Script Google Sheets Anda.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void copyCodeGs()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300/80 dark:border-cyan-700/60 bg-white/90 dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-50 cursor-pointer whitespace-nowrap"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Salin Code.gs</span>
            </button>
            <button
              type="button"
              onClick={downloadCodeGs}
              className="prism-cta inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Code.gs</span>
            </button>
          </div>
        </div>

        <pre className="font-score max-h-[380px] overflow-auto rounded-xl bg-slate-950 p-4 text-[11px] leading-relaxed text-cyan-100 border border-cyan-900/50 select-all">
          {codeGsRaw}
        </pre>
      </section>
    </form>
  );
};
