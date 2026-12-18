import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, Upload, UserCheck, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { TeacherUser } from '../../types/bthq';
import { formatPersonName, normalizePhoneKey, sanitizePhoneDigits } from '../../utils/formatters';
import { OnOffLabelToggle, SegmentedRadio } from '../ui/Toggles';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface TeacherManagerPanelProps {
  /** Opsional: tampilkan header judul di dalam kartu (default true) */
  showHeader?: boolean;
}

export const TeacherManagerPanel: React.FC<TeacherManagerPanelProps> = ({ showHeader = true }) => {
  const {
    db,
    setTeacherNameCaseMode,
    upsertTeacher,
    deleteTeacher,
    showToast,
  } = useApp();

  const nameMode = db.settings.teacherNameCaseMode || 'PROPER';
  const [searchQuery, setSearchQuery] = useState('');
  const [genderFilter, setGenderFilter] = useState<'all' | 'L' | 'P'>('all');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tName, setTName] = useState('');
  const [tGender, setTGender] = useState<'L' | 'P'>('L');
  const [tWa, setTWa] = useState('');
  const [tHalaqah, setTHalaqah] = useState('');
  const [tSignatureUrl, setTSignatureUrl] = useState('');
  const [tActive, setTActive] = useState(true);
  const [tCreatedAt, setTCreatedAt] = useState('');
  const [formError, setFormError] = useState('');
  const [pendingDelete, setPendingDelete] = useState<
    | { type: 'teacher'; teacher: TeacherUser }
    | { type: 'signature' }
    | null
  >(null);

  const guruList = useMemo(
    () => db.teachers.filter((t) => t.role !== 'superadmin'),
    [db.teachers]
  );

  const filteredGurus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return guruList.filter((tc) => {
      const g = tc.gender === 'P' ? 'P' : 'L';
      if (genderFilter !== 'all' && g !== genderFilter) return false;
      if (!q) return true;
      return (
        tc.name.toLowerCase().includes(q) ||
        tc.waNumber.includes(q) ||
        (tc.halaqah || '').toLowerCase().includes(q)
      );
    });
  }, [guruList, searchQuery, genderFilter]);

  const countsByTeacher = useMemo(() => {
    const map: Record<string, { groups: number; students: number }> = {};
    for (const grp of db.groups) {
      if (!map[grp.teacherId]) map[grp.teacherId] = { groups: 0, students: 0 };
      map[grp.teacherId].groups += 1;
    }
    for (const st of db.students) {
      const ownerId =
        db.groups.find((g) => g.id === st.groupId)?.teacherId || st.teacherId;
      if (!ownerId) continue;
      if (!map[ownerId]) map[ownerId] = { groups: 0, students: 0 };
      map[ownerId].students += 1;
    }
    return map;
  }, [db.groups, db.students]);

  const openNewTeacher = () => {
    setEditingId(null);
    setTName('');
    setTGender('L');
    setTWa('');
    setTHalaqah('Pengajar BTHQ');
    setTSignatureUrl('');
    setTActive(true);
    setTCreatedAt('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditTeacher = (tc: TeacherUser) => {
    setEditingId(tc.id);
    setTName(formatPersonName(tc.name, nameMode));
    setTGender(tc.gender === 'P' ? 'P' : 'L');
    setTWa(tc.waNumber);
    setTHalaqah(tc.halaqah || 'Pengajar BTHQ');
    setTSignatureUrl(tc.signatureUrl || '');
    setTActive(tc.active);
    setTCreatedAt(tc.createdAt || '');
    setFormError('');
    setModalOpen(true);
  };

  const handleToggleCase = () => {
    const next = nameMode === 'CAPS' ? 'PROPER' : 'CAPS';
    setTeacherNameCaseMode(next);
    if (tName) setTName(formatPersonName(tName, next));
  };

  const handleUploadTtd = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setTSignatureUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const formattedName = formatPersonName(tName.trim(), nameMode);
    const digits = sanitizePhoneDigits(tWa);

    if (!formattedName) {
      setFormError('Nama lengkap guru wajib diisi.');
      return;
    }
    if (digits.length < 9) {
      setFormError('Nomor WhatsApp minimal 9 digit angka (0–9).');
      return;
    }

    const targetKey = normalizePhoneKey(digits);
    const duplicate = guruList.find(
      (t) => t.id !== editingId && normalizePhoneKey(t.waNumber) === targetKey
    );
    if (duplicate) {
      setFormError(`Nomor WA ${digits} sudah digunakan oleh ${formatPersonName(duplicate.name, nameMode)}.`);
      return;
    }

    const record: TeacherUser = {
      id: editingId || `usr-${Date.now()}`,
      name: formattedName,
      gender: tGender,
      waNumber: digits,
      role: 'guru',
      halaqah: tHalaqah.trim() || 'Pengajar BTHQ',
      active: tActive,
      signatureUrl: tSignatureUrl || undefined,
      createdAt: tCreatedAt || new Date().toISOString(),
    };

    // Tutup modal langsung & simpan di balik layar agar bisa langsung lanjut bekerja
    setModalOpen(false);
    void upsertTeacher(record);
  };

  const handleDelete = (tc: TeacherUser) => {
    const stats = countsByTeacher[tc.id];
    if (stats && (stats.groups > 0 || stats.students > 0)) {
      showToast(
        'info',
        `${formatPersonName(tc.name, nameMode)} masih memiliki ${stats.groups} kelompok dan ${stats.students} siswa. Nonaktifkan akunnya atau pindahkan kelompok terlebih dahulu.`
      );
      return;
    }
    setPendingDelete({ type: 'teacher', teacher: tc });
  };

  return (
    <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4">
      {showHeader && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3.5">
          <div className="space-y-0.5">
            <h2 className="inline-flex items-center gap-2 text-base font-bold text-slate-900 dark:text-sky-50">
              <UserCheck className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
              <span>Pengaturan Akun Guru BTHQ ({guruList.length})</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tambahkan nama, jenis kelamin, dan nomor WhatsApp guru agar dapat masuk, membuat
              kelompok sendiri, serta menginput nilai siswanya.
            </p>
          </div>

          <button
            type="button"
            onClick={openNewTeacher}
            className="prism-cta inline-flex items-center justify-center gap-2 h-10 rounded-xl px-4 text-xs font-bold text-white cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Guru</span>
          </button>
        </div>
      )}

      {guruList.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center">
          <div className="relative lg:col-span-7 min-w-0">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama guru atau nomor WhatsApp…"
              className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 pl-10 pr-3 text-sm text-slate-900 dark:text-sky-50 placeholder:text-slate-400"
            />
          </div>
          <div className="lg:col-span-5 min-w-0 flex items-center gap-2">
            <SegmentedRadio
              value={genderFilter}
              onChange={setGenderFilter}
              ariaLabel="Saring jenis kelamin guru"
              options={[
                { value: 'all', label: 'Semua' },
                { value: 'L', label: 'Laki-laki' },
                { value: 'P', label: 'Perempuan' },
              ]}
            />
            {!showHeader && (
              <button
                type="button"
                onClick={openNewTeacher}
                className="prism-cta inline-flex items-center justify-center gap-1.5 h-11 rounded-xl px-4 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah</span>
              </button>
            )}
          </div>
        </div>
      )}

      {guruList.length === 0 ? (
        <div className="py-12 text-center space-y-3">
          <p className="text-base font-bold text-slate-800 dark:text-sky-50">
            Belum ada Guru BTHQ terdaftar
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Tambahkan guru dengan nama lengkap, jenis kelamin, dan nomor WhatsApp aktif. Guru dapat
            langsung masuk menggunakan nomor WhatsApp tersebut untuk mengelola kelompok &amp; siswa
            masing-masing.
          </p>
          <button
            type="button"
            onClick={openNewTeacher}
            className="prism-cta inline-flex items-center gap-2 h-10 rounded-xl px-5 text-xs font-bold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Guru Pertama</span>
          </button>
        </div>
      ) : filteredGurus.length === 0 ? (
        <div className="py-10 text-center space-y-1.5">
          <p className="text-sm font-bold text-slate-800 dark:text-sky-50">
            Guru tidak ditemukan
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Coba ubah kata kunci pencarian atau filter jenis kelamin.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                <th className="py-3 pr-4">Nama Guru</th>
                <th className="py-3 px-3">Jenis Kelamin</th>
                <th className="py-3 px-3">Nomor WhatsApp</th>
                <th className="py-3 px-3">Kelompok &amp; Siswa</th>
                <th className="py-3 px-3">Aktif</th>
                <th className="py-3 pl-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
              {filteredGurus.map((tc) => {
                const stats = countsByTeacher[tc.id] || { groups: 0, students: 0 };
                const genderLabel = tc.gender === 'P' ? 'Perempuan' : 'Laki-laki';
                const displayName = formatPersonName(tc.name, nameMode);
                return (
                  <tr key={tc.id} className="hover:bg-sky-50/70 dark:hover:bg-sky-950/35">
                    <td className="py-3.5 pr-4">
                      <p className="font-semibold text-slate-900 dark:text-sky-50">{displayName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {tc.halaqah || 'Pengajar BTHQ'}
                        {tc.signatureUrl ? ' · TTD Tersedia' : ''}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 text-xs font-semibold text-slate-700 dark:text-sky-200 whitespace-nowrap">
                      {genderLabel}
                    </td>
                    <td className="py-3.5 px-3 font-score text-xs font-semibold text-sky-800 dark:text-cyan-300 whitespace-nowrap">
                      {tc.waNumber}
                    </td>
                    <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      <span className="font-score font-bold text-slate-800 dark:text-sky-100">
                        {stats.groups}
                      </span>{' '}
                      kelompok ·{' '}
                      <span className="font-score font-bold text-slate-800 dark:text-sky-100">
                        {stats.students}
                      </span>{' '}
                      siswa
                    </td>
                    <td className="py-3.5 px-3">
                      <OnOffLabelToggle
                        checked={tc.active}
                        onChange={(val) => void upsertTeacher({ ...tc, active: val })}
                        ariaLabel={`Status aktif ${displayName}`}
                      />
                    </td>
                    <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditTeacher(tc)}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-200/80 dark:border-cyan-800/50 text-sky-700 dark:text-cyan-300 hover:bg-sky-50 dark:hover:bg-sky-900/50 cursor-pointer"
                          aria-label={`Ubah ${displayName}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(tc)}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200/80 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          aria-label={`Hapus ${displayName}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* MODAL TAMBAH / EDIT GURU */}
      {modalOpen && (
        <div
          className="animate-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Form Data Guru"
        >
          <div className="animate-modal-enter prism-glass w-full max-w-lg rounded-2xl p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-sky-50">
                  {editingId ? 'Ubah Data Guru' : 'Tambah Guru BTHQ Baru'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Guru akan masuk aplikasi menggunakan nomor WhatsApp ini.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                    Nama Lengkap Guru
                  </label>
                  <button
                    type="button"
                    onClick={handleToggleCase}
                    className="text-[11px] font-semibold text-sky-700 dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    Ubah ke {nameMode === 'CAPS' ? 'Huruf Awal Besar' : 'Kapital Semua'}
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={tName}
                  onChange={(e) => setTName(formatPersonName(e.target.value, nameMode))}
                  placeholder={
                    nameMode === 'CAPS'
                      ? 'USTADZAH KURNIA PUTRI KAHAR, S.P'
                      : 'Ustadzah Kurnia Putri Kahar, S.P'
                  }
                  className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-sm font-medium text-slate-900 dark:text-sky-50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                    Jenis Kelamin
                  </label>
                  <SegmentedRadio
                    value={tGender}
                    onChange={setTGender}
                    ariaLabel="Pilih jenis kelamin guru"
                    options={[
                      { value: 'L', label: 'Laki-laki' },
                      { value: 'P', label: 'Perempuan' },
                    ]}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                    Nomor WhatsApp (0–9)
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    value={tWa}
                    onChange={(e) => setTWa(sanitizePhoneDigits(e.target.value))}
                    placeholder="081234567890"
                    className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-sm font-semibold text-slate-900 dark:text-sky-50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Keterangan / Amanah (Opsional)
                </label>
                <input
                  type="text"
                  value={tHalaqah}
                  onChange={(e) => setTHalaqah(e.target.value)}
                  placeholder="Contoh: Pengajar BTHQ Kelas 4"
                  className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-sm text-slate-900 dark:text-sky-50"
                />
              </div>

              {/* TTD Opsional Guru */}
              <div className="rounded-xl border border-sky-200/70 dark:border-cyan-900/50 bg-white/60 dark:bg-slate-950/50 p-3 space-y-2.5">
                <p className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                  Tanda Tangan Guru untuk Rapor (Opsional)
                </p>
                <div className="flex items-center gap-3">
                  <div className="h-12 w-24 rounded-lg border border-dashed border-sky-300 dark:border-cyan-800 bg-white flex items-center justify-center p-1 shrink-0 overflow-hidden">
                    {tSignatureUrl ? (
                      <img
                        src={tSignatureUrl}
                        alt="TTD Guru"
                        className="max-h-10 max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-[10px] text-slate-400">Belum ada</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center gap-1.5 h-9 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-sky-50/90 dark:bg-slate-900 px-3 text-xs font-semibold text-sky-800 dark:text-cyan-200 cursor-pointer whitespace-nowrap">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Unggah TTD</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={handleUploadTtd}
                      />
                    </label>
                    {tSignatureUrl && (
                      <button
                        type="button"
                        onClick={() => setPendingDelete({ type: 'signature' })}
                        className="inline-flex items-center gap-1 h-9 rounded-xl border border-rose-200 dark:border-rose-900/50 px-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <div>
                  <span className="text-xs font-semibold text-slate-700 dark:text-sky-100 block">
                    Status Akun Aktif
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Jika nonaktif, guru tidak dapat masuk aplikasi.
                  </span>
                </div>
                <OnOffLabelToggle
                  checked={tActive}
                  onChange={setTActive}
                  ariaLabel="Status akun guru aktif"
                />
              </div>

              {formError && (
                <p className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-sky-200/60 dark:border-cyan-900/50">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-10 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 px-4 text-xs font-semibold text-slate-700 dark:text-sky-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="prism-cta h-10 rounded-xl px-5 text-xs font-bold text-white cursor-pointer"
                >
                  Simpan Guru
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={
          pendingDelete?.type === 'teacher'
            ? `Hapus akun guru "${formatPersonName(pendingDelete.teacher.name, nameMode)}"?`
            : 'Hapus gambar tanda tangan guru?'
        }
        message={
          pendingDelete?.type === 'teacher'
            ? 'Akun guru ini akan dihapus dan tidak dapat lagi masuk menggunakan nomor WhatsApp tersebut.'
            : 'Gambar tanda tangan akan dihapus dari profil guru ini.'
        }
        confirmLabel="Ya, Hapus"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return;
          if (pendingDelete.type === 'teacher') {
            void deleteTeacher(pendingDelete.teacher.id);
          } else {
            setTSignatureUrl('');
          }
          setPendingDelete(null);
        }}
      />
    </section>
  );
};
