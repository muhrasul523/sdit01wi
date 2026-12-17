import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, UserCheck, Users, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { StudentRecord, TeacherUser, UserRole } from '../types/bthq';
import { formatPersonName, sanitizePhoneDigits } from '../utils/formatters';
import { OnOffLabelToggle } from '../components/ui/Toggles';
import { StripedProgressBar } from '../components/ui/Loaders';

export const PeoplePage: React.FC = () => {
  const {
    db,
    currentUser,
    setNameCaseMode,
    upsertStudent,
    deleteStudent,
    upsertTeacher,
    deleteTeacher,
  } = useApp();

  const isSuperadmin = currentUser?.role === 'superadmin';
  const nameMode = db.settings.nameCaseMode;

  const [activeTab, setActiveTab] = useState<'students' | 'teachers'>('students');
  const [savingPct, setSavingPct] = useState<number | null>(null);

  // Student Form State
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [sNis, setSNis] = useState('');
  const [sName, setSName] = useState('');
  const [sClass, setSClass] = useState('4A');
  const [sHalaqah, setSHalaqah] = useState('Halaqah Wafa 4A');
  const [sTeacherId, setSTeacherId] = useState(currentUser?.id || db.teachers[0]?.id || '');
  const [sGender, setSGender] = useState<'L' | 'P'>('L');
  const [sParentWa, setSParentWa] = useState('');
  const [sActive, setSActive] = useState(true);

  // Teacher Form State
  const [teacherModalOpen, setTeacherModalOpen] = useState(false);
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);
  const [tName, setTName] = useState('');
  const [tWa, setTWa] = useState('');
  const [tRole, setTRole] = useState<UserRole>('guru');
  const [tHalaqah, setTHalaqah] = useState('');
  const [tActive, setTActive] = useState(true);

  const teacherMap = useMemo(() => {
    const map: Record<string, TeacherUser> = {};
    for (const t of db.teachers) map[t.id] = t;
    return map;
  }, [db.teachers]);

  const runProgress = async (work: () => Promise<void>) => {
    setSavingPct(25);
    await new Promise((r) => setTimeout(r, 120));
    setSavingPct(70);
    await work();
    setSavingPct(100);
    await new Promise((r) => setTimeout(r, 240));
    setSavingPct(null);
  };

  // Toggle CAPS LOCK vs Proper Case (post-quote lowercase)
  const handleCaseToggle = (isCaps: boolean) => {
    const next = isCaps ? 'CAPS' : 'PROPER';
    setNameCaseMode(next);
    if (sName) setSName(formatPersonName(sName, next));
    if (tName) setTName(formatPersonName(tName, next));
  };

  const openNewStudent = () => {
    setEditingStudentId(null);
    setSNis(String(20260400 + db.students.length + 1));
    setSName('');
    setSClass('4A');
    setSHalaqah(currentUser?.halaqah || 'Halaqah Wafa 4A');
    setSTeacherId(currentUser?.id || db.teachers[0]?.id || '');
    setSGender('L');
    setSParentWa('');
    setSActive(true);
    setStudentModalOpen(true);
  };

  const openEditStudent = (st: StudentRecord) => {
    setEditingStudentId(st.id);
    setSNis(st.nis);
    setSName(formatPersonName(st.name, nameMode));
    setSClass(st.className);
    setSHalaqah(st.halaqah);
    setSTeacherId(st.teacherId);
    setSGender(st.gender);
    setSParentWa(st.parentWa);
    setSActive(st.active);
    setStudentModalOpen(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const formattedName = formatPersonName(sName.trim(), nameMode);
    if (!formattedName) return;

    const record: StudentRecord = {
      id: editingStudentId || `std-${Date.now()}`,
      nis: sNis.trim() || String(Date.now()).slice(-6),
      name: formattedName,
      className: sClass.trim(),
      halaqah: sHalaqah.trim(),
      teacherId: sTeacherId,
      gender: sGender,
      parentWa: sanitizePhoneDigits(sParentWa),
      active: sActive,
      createdAt: new Date().toISOString(),
    };

    await runProgress(() => upsertStudent(record));
    setStudentModalOpen(false);
  };

  const openNewTeacher = () => {
    setEditingTeacherId(null);
    setTName('');
    setTWa('');
    setTRole('guru');
    setTHalaqah('');
    setTActive(true);
    setTeacherModalOpen(true);
  };

  const openEditTeacher = (tc: TeacherUser) => {
    setEditingTeacherId(tc.id);
    setTName(formatPersonName(tc.name, nameMode));
    setTWa(tc.waNumber);
    setTRole(tc.role);
    setTHalaqah(tc.halaqah);
    setTActive(tc.active);
    setTeacherModalOpen(true);
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    const formattedName = formatPersonName(tName.trim(), nameMode);
    const digits = sanitizePhoneDigits(tWa);
    if (!formattedName || digits.length < 9) return;

    const record: TeacherUser = {
      id: editingTeacherId || `usr-${Date.now()}`,
      name: formattedName,
      waNumber: digits,
      role: tRole,
      halaqah: tHalaqah.trim() || 'Pengajar BTHQ',
      active: tActive,
      createdAt: new Date().toISOString(),
    };

    await runProgress(() => upsertTeacher(record));
    setTeacherModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header & Name Case Rule Control */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-sky-50">
            Manajemen Siswa &amp; Guru
          </h1>
          <p className="text-sm text-slate-600 dark:text-sky-200/80">
            Kelola daftar peserta didik BTHQ serta akses nomor WhatsApp guru pembimbing.
          </p>
        </div>

        {/* Name Case Mode Control (Auto CAPS LOCK vs Proper Case post-quote rule) */}
        <div className="prism-glass rounded-2xl px-4 py-3 flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-slate-800 dark:text-sky-50">
              Format Input Nama: {nameMode === 'CAPS' ? 'Auto CAPS LOCK' : 'Proper Case Khusus'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-sky-300/80">
              {nameMode === 'CAPS'
                ? "Contoh: MUHAMMAD SYAFI'I MA'RUF"
                : "Contoh: Muhammad Syafi'i Ma'ruf (huruf setelah tanda petik tetap kecil)"}
            </p>
          </div>
          <OnOffLabelToggle
            checked={nameMode === 'CAPS'}
            onChange={handleCaseToggle}
            onText="CAPS"
            offText="PROP"
            ariaLabel="Alihkan Auto CAPS LOCK atau Proper Case"
          />
        </div>
      </div>

      {savingPct !== null && (
        <div className="prism-glass rounded-2xl p-4">
          <StripedProgressBar progress={savingPct} label="Menyimpan data ke database…" />
        </div>
      )}

      {/* Segmented Tabs + Primary Add Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-sky-100/80 dark:bg-slate-900/80 border border-sky-200/60 dark:border-cyan-900/50">
          <button
            type="button"
            onClick={() => setActiveTab('students')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'students'
                ? 'bg-white dark:bg-sky-900/80 text-sky-800 dark:text-cyan-200 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Daftar Siswa ({db.students.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('teachers')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'teachers'
                ? 'bg-white dark:bg-sky-900/80 text-sky-800 dark:text-cyan-200 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <UserCheck className="h-4 w-4" />
            <span>Daftar Guru ({db.teachers.length})</span>
          </button>
        </div>

        {activeTab === 'students' ? (
          <button
            type="button"
            onClick={openNewStudent}
            className="prism-cta inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Siswa</span>
          </button>
        ) : isSuperadmin ? (
          <button
            type="button"
            onClick={openNewTeacher}
            className="prism-cta inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Guru</span>
          </button>
        ) : (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Hanya Superadmin yang dapat mengubah akun guru.
          </span>
        )}
      </div>

      {/* Students Table */}
      {activeTab === 'students' ? (
        <section className="prism-glass rounded-2xl p-4 sm:p-6 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                <th className="py-3 pr-4">Nama Lengkap</th>
                <th className="py-3 px-3">NIS / Kelas</th>
                <th className="py-3 px-3">Halaqah &amp; Pembimbing</th>
                <th className="py-3 px-3">WA Wali</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 pl-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
              {db.students.map((st) => (
                <tr key={st.id} className="hover:bg-sky-50/70 dark:hover:bg-sky-950/35">
                  <td className="py-3.5 pr-4">
                    <p className="font-semibold text-slate-900 dark:text-sky-50">{st.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {st.gender === 'L' ? 'Laki-laki' : 'Perempuan'}
                    </p>
                  </td>
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    <p className="font-score text-xs font-semibold text-slate-800 dark:text-sky-100">
                      {st.nis}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Kelas {st.className}</p>
                  </td>
                  <td className="py-3.5 px-3">
                    <p className="text-xs font-semibold text-slate-800 dark:text-sky-100">
                      {st.halaqah}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {teacherMap[st.teacherId]?.name || 'Belum ditentukan'}
                    </p>
                  </td>
                  <td className="py-3.5 px-3 font-score text-xs text-slate-700 dark:text-sky-200 whitespace-nowrap">
                    {st.parentWa || '—'}
                  </td>
                  <td className="py-3.5 px-3">
                    <OnOffLabelToggle
                      checked={st.active}
                      onChange={(val) => void upsertStudent({ ...st, active: val })}
                      ariaLabel={`Ubah status aktif ${st.name}`}
                    />
                  </td>
                  <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditStudent(st)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-200/80 dark:border-cyan-800/50 text-sky-700 dark:text-cyan-300 hover:bg-sky-50 dark:hover:bg-sky-900/50 cursor-pointer"
                        aria-label={`Edit ${st.name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteStudent(st.id)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200/80 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        aria-label={`Hapus ${st.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : (
        /* Teachers Table */
        <section className="prism-glass rounded-2xl p-4 sm:p-6 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                <th className="py-3 pr-4">Nama Pengajar</th>
                <th className="py-3 px-3">Nomor WA Login</th>
                <th className="py-3 px-3">Peran</th>
                <th className="py-3 px-3">Halaqah</th>
                <th className="py-3 px-3">Status Aktif</th>
                {isSuperadmin && <th className="py-3 pl-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
              {db.teachers.map((tc) => (
                <tr key={tc.id} className="hover:bg-sky-50/70 dark:hover:bg-sky-950/35">
                  <td className="py-3.5 pr-4 font-semibold text-slate-900 dark:text-sky-50">
                    {tc.name}
                  </td>
                  <td className="py-3.5 px-3 font-score text-xs font-semibold text-sky-800 dark:text-cyan-300 whitespace-nowrap">
                    {tc.waNumber}
                  </td>
                  <td className="py-3.5 px-3 text-xs font-medium text-slate-700 dark:text-sky-200">
                    {tc.role === 'superadmin' ? 'Superadmin' : 'Guru BTHQ'}
                  </td>
                  <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-300">
                    {tc.halaqah}
                  </td>
                  <td className="py-3.5 px-3">
                    <OnOffLabelToggle
                      checked={tc.active}
                      disabled={!isSuperadmin || tc.id === currentUser?.id}
                      onChange={(val) => void upsertTeacher({ ...tc, active: val })}
                      ariaLabel={`Ubah status aktif ${tc.name}`}
                    />
                  </td>
                  {isSuperadmin && (
                    <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditTeacher(tc)}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-200/80 dark:border-cyan-800/50 text-sky-700 dark:text-cyan-300 hover:bg-sky-50 dark:hover:bg-sky-900/50 cursor-pointer"
                          aria-label={`Edit ${tc.name}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        {tc.id !== currentUser?.id && (
                          <button
                            type="button"
                            onClick={() => void deleteTeacher(tc.id)}
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200/80 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            aria-label={`Hapus ${tc.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Modal Tambah/Edit Siswa */}
      {studentModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Form Data Siswa"
        >
          <div className="prism-glass w-full max-w-lg rounded-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900 dark:text-sky-50">
                {editingStudentId ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setStudentModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                    Nama Lengkap Siswa ({nameMode === 'CAPS' ? 'Auto CAPS' : 'Proper Case'})
                  </label>
                  <button
                    type="button"
                    onClick={() => handleCaseToggle(nameMode !== 'CAPS')}
                    className="text-[11px] font-semibold text-sky-700 dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    Ubah ke {nameMode === 'CAPS' ? 'Proper Case' : 'Auto CAPS'}
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={sName}
                  onChange={(e) => setSName(formatPersonName(e.target.value, nameMode))}
                  placeholder={
                    nameMode === 'CAPS' ? "MUHAMMAD SYAFI'I MA'RUF" : "Muhammad Syafi'i Ma'ruf"
                  }
                  className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-sky-50 focus:border-sky-500 focus:outline-none"
                />
                {nameMode === 'PROPER' && (
                  <p className="text-[11px] text-slate-500 dark:text-sky-300/80">
                    Aturan aktif: huruf setelah tanda petik (&apos; atau &quot;) otomatis tetap huruf kecil.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">NIS</label>
                  <input
                    type="text"
                    required
                    value={sNis}
                    onChange={(e) => setSNis(e.target.value)}
                    className="font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">Kelas</label>
                  <input
                    type="text"
                    required
                    value={sClass}
                    onChange={(e) => setSClass(e.target.value.toUpperCase())}
                    placeholder="4A"
                    className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                    Kelompok Halaqah
                  </label>
                  <input
                    type="text"
                    required
                    value={sHalaqah}
                    onChange={(e) => setSHalaqah(e.target.value)}
                    className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                    Guru Pembimbing
                  </label>
                  <select
                    value={sTeacherId}
                    onChange={(e) => setSTeacherId(e.target.value)}
                    className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
                  >
                    {db.teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                    Jenis Kelamin
                  </label>
                  <select
                    value={sGender}
                    onChange={(e) => setSGender(e.target.value as 'L' | 'P')}
                    className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
                  >
                    <option value="L">Laki-laki</option>
                    <option value="P">Perempuan</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                    Nomor WA Orang Tua (Angka 0–9)
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={sParentWa}
                    onChange={(e) => setSParentWa(sanitizePhoneDigits(e.target.value))}
                    placeholder="081355443322"
                    className="font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                  Status Siswa Aktif
                </span>
                <OnOffLabelToggle
                  checked={sActive}
                  onChange={setSActive}
                  ariaLabel="Status siswa aktif"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setStudentModalOpen(false)}
                  className="rounded-xl border border-sky-200/80 dark:border-cyan-800/50 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-sky-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="prism-cta rounded-xl px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Simpan Data Siswa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah/Edit Guru (Superadmin Only) */}
      {teacherModalOpen && isSuperadmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Form Data Guru"
        >
          <div className="prism-glass w-full max-w-lg rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900 dark:text-sky-50">
                {editingTeacherId ? 'Edit Data Guru' : 'Tambah Guru BTHQ'}
              </h2>
              <button
                type="button"
                onClick={() => setTeacherModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTeacher} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                  Nama Lengkap Guru ({nameMode === 'CAPS' ? 'Auto CAPS' : 'Proper Case'})
                </label>
                <input
                  type="text"
                  required
                  value={tName}
                  onChange={(e) => setTName(formatPersonName(e.target.value, nameMode))}
                  placeholder={
                    nameMode === 'CAPS' ? "USTADZ MUHAMMAD SYAFI'I" : "Ustadz Muhammad Syafi'i"
                  }
                  className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-sky-50"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                  Nomor WhatsApp untuk Login (Hanya Angka 0–9)
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  value={tWa}
                  onChange={(e) => setTWa(sanitizePhoneDigits(e.target.value))}
                  placeholder="081234567890"
                  className="font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-sky-50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                    Peran Akses
                  </label>
                  <select
                    value={tRole}
                    onChange={(e) => setTRole(e.target.value as UserRole)}
                    className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
                  >
                    <option value="guru">Guru BTHQ</option>
                    <option value="superadmin">Superadmin</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                    Halaqah / Amanah
                  </label>
                  <input
                    type="text"
                    required
                    value={tHalaqah}
                    onChange={(e) => setTHalaqah(e.target.value)}
                    placeholder="Halaqah Wafa 4A"
                    className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                  Akun Aktif
                </span>
                <OnOffLabelToggle
                  checked={tActive}
                  onChange={setTActive}
                  ariaLabel="Status akun guru aktif"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setTeacherModalOpen(false)}
                  className="rounded-xl border border-sky-200/80 dark:border-cyan-800/50 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-sky-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="prism-cta rounded-xl px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Simpan Data Guru
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
