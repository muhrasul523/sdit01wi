import React, { useMemo, useState } from 'react';
import { FolderKanban, Pencil, Plus, Trash2, UserCheck, Users, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ClassGroup, StudentRecord, TeacherUser, UserRole } from '../types/bthq';
import { formatPersonName, sanitizePhoneDigits } from '../utils/formatters';
import { OnOffLabelToggle } from '../components/ui/Toggles';
import { StripedProgressBar } from '../components/ui/Loaders';

export const PeoplePage: React.FC = () => {
  const {
    db,
    currentUser,
    setNameCaseMode,
    upsertGroup,
    deleteGroup,
    upsertStudent,
    deleteStudent,
    upsertTeacher,
    deleteTeacher,
    showToast,
  } = useApp();

  const isSuperadmin = currentUser?.role === 'superadmin';
  const nameMode = db.settings.nameCaseMode;

  const [activeTab, setActiveTab] = useState<'groups' | 'students' | 'teachers'>('groups');
  const [filterGroupId, setFilterGroupId] = useState<string>('all');
  const [savingPct, setSavingPct] = useState<number | null>(null);

  // Scoped groups: Superadmin sees all, Guru sees their own groups
  const scopedGroups = useMemo(() => {
    if (isSuperadmin) return db.groups;
    return db.groups.filter((g) => g.teacherId === currentUser?.id);
  }, [db.groups, isSuperadmin, currentUser?.id]);

  const activeGroups = useMemo(() => scopedGroups.filter((g) => g.active), [scopedGroups]);

  const scopedStudents = useMemo(() => {
    const allowedGroupIds = new Set(scopedGroups.map((g) => g.id));
    const base = isSuperadmin
      ? db.students
      : db.students.filter(
          (s) => allowedGroupIds.has(s.groupId) || s.teacherId === currentUser?.id
        );
    if (filterGroupId === 'all') return base;
    return base.filter((s) => s.groupId === filterGroupId);
  }, [db.students, scopedGroups, isSuperadmin, currentUser?.id, filterGroupId]);

  const teacherMap = useMemo(() => {
    const map: Record<string, TeacherUser> = {};
    for (const t of db.teachers) map[t.id] = t;
    return map;
  }, [db.teachers]);

  const groupMap = useMemo(() => {
    const map: Record<string, ClassGroup> = {};
    for (const g of db.groups) map[g.id] = g;
    return map;
  }, [db.groups]);

  const studentCountByGroup = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const st of db.students) {
      counts[st.groupId] = (counts[st.groupId] || 0) + 1;
    }
    return counts;
  }, [db.students]);

  // Group Form State
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [gName, setGName] = useState('');
  const [gGradeLevel, setGGradeLevel] = useState('4A');
  const [gTeacherId, setGTeacherId] = useState(
    currentUser?.role === 'guru'
      ? currentUser.id
      : db.teachers.find((t) => t.role === 'guru')?.id || currentUser?.id || ''
  );
  const [gActive, setGActive] = useState(true);

  // Student Form State
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [sGroupId, setSGroupId] = useState('');
  const [sNis, setSNis] = useState('');
  const [sName, setSName] = useState('');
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

  const runProgress = async (work: () => Promise<void>) => {
    setSavingPct(25);
    await new Promise((r) => setTimeout(r, 110));
    setSavingPct(72);
    await work();
    setSavingPct(100);
    await new Promise((r) => setTimeout(r, 220));
    setSavingPct(null);
  };

  const handleCaseToggle = (isCaps: boolean) => {
    const next = isCaps ? 'CAPS' : 'PROPER';
    setNameCaseMode(next);
    if (sName) setSName(formatPersonName(sName, next));
    if (tName) setTName(formatPersonName(tName, next));
  };

  /* ---- GROUP HANDLERS ---- */
  const openNewGroup = () => {
    setEditingGroupId(null);
    setGName('');
    setGGradeLevel('4A');
    setGTeacherId(
      isSuperadmin
        ? db.teachers.find((t) => t.role === 'guru')?.id || db.teachers[0]?.id || ''
        : currentUser?.id || ''
    );
    setGActive(true);
    setGroupModalOpen(true);
  };

  const openEditGroup = (grp: ClassGroup) => {
    setEditingGroupId(grp.id);
    setGName(grp.name);
    setGGradeLevel(grp.gradeLevel);
    setGTeacherId(grp.teacherId);
    setGActive(grp.active);
    setGroupModalOpen(true);
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gName.trim()) return;
    const record: ClassGroup = {
      id: editingGroupId || `grp-${Date.now()}`,
      name: gName.trim(),
      gradeLevel: gGradeLevel.trim().toUpperCase(),
      teacherId: isSuperadmin ? gTeacherId : currentUser?.id || gTeacherId,
      subject: 'BTHQ',
      active: gActive,
      createdAt: new Date().toISOString(),
    };
    await runProgress(() => upsertGroup(record));
    setGroupModalOpen(false);
  };

  /* ---- STUDENT HANDLERS (WAJIB ADA KELAS/KELOMPOK TERLEBIH DAHULU) ---- */
  const openNewStudent = () => {
    if (activeGroups.length === 0) {
      showToast(
        'info',
        'Buat Kelas / Kelompok terlebih dahulu sebelum menambahkan siswa.'
      );
      setActiveTab('groups');
      openNewGroup();
      return;
    }
    const defaultGroup =
      (filterGroupId !== 'all' && activeGroups.find((g) => g.id === filterGroupId)) ||
      activeGroups[0];
    setEditingStudentId(null);
    setSGroupId(defaultGroup.id);
    setSNis(String(20260400 + db.students.length + 1));
    setSName('');
    setSGender('L');
    setSParentWa('');
    setSActive(true);
    setStudentModalOpen(true);
  };

  const openEditStudent = (st: StudentRecord) => {
    setEditingStudentId(st.id);
    setSGroupId(st.groupId || activeGroups[0]?.id || '');
    setSNis(st.nis);
    setSName(formatPersonName(st.name, nameMode));
    setSGender(st.gender);
    setSParentWa(st.parentWa);
    setSActive(st.active);
    setStudentModalOpen(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedGroup = groupMap[sGroupId];
    if (!selectedGroup) {
      showToast('error', 'Pilih Kelas / Kelompok terlebih dahulu.');
      return;
    }
    const formattedName = formatPersonName(sName.trim(), nameMode);
    if (!formattedName) return;

    const record: StudentRecord = {
      id: editingStudentId || `std-${Date.now()}`,
      nis: sNis.trim() || String(Date.now()).slice(-6),
      name: formattedName,
      groupId: selectedGroup.id,
      className: selectedGroup.gradeLevel,
      halaqah: selectedGroup.name,
      teacherId: selectedGroup.teacherId,
      gender: sGender,
      parentWa: sanitizePhoneDigits(sParentWa),
      active: sActive,
      createdAt: new Date().toISOString(),
    };

    await runProgress(() => upsertStudent(record));
    setStudentModalOpen(false);
  };

  /* ---- TEACHER HANDLERS ---- */
  const openNewTeacher = () => {
    setEditingTeacherId(null);
    setTName('');
    setTWa('');
    setTRole('guru');
    setTHalaqah('Pembimbing BTHQ');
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
    if (!formattedName || (tRole !== 'superadmin' && digits.length < 9)) return;

    const record: TeacherUser = {
      id: editingTeacherId || `usr-${Date.now()}`,
      name: formattedName,
      waNumber: digits,
      role: tRole,
      halaqah: tHalaqah.trim() || 'Pembimbing BTHQ',
      active: tActive,
      createdAt: new Date().toISOString(),
    };

    await runProgress(() => upsertTeacher(record));
    setTeacherModalOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Header & Name Format Control */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-sky-50">
            Kelas, Siswa &amp; Guru
          </h1>
          <p className="text-sm text-slate-600 dark:text-sky-200/80">
            Buat kelas atau kelompok binaan terlebih dahulu, lalu tambahkan siswa di dalamnya untuk
            penilaian BTHQ.
          </p>
        </div>

        <div className="prism-glass rounded-2xl px-4 py-3 flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-slate-800 dark:text-sky-50">
              Format Penulisan Nama: {nameMode === 'CAPS' ? 'Huruf Kapital Semua' : 'Huruf Besar Awal Kata'}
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
            ariaLabel="Ubah format huruf kapital nama"
          />
        </div>
      </div>

      {savingPct !== null && (
        <div className="prism-glass rounded-2xl p-4">
          <StripedProgressBar progress={savingPct} label="Menyimpan data…" />
        </div>
      )}

      {/* Segmented Tabs + Primary Action */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-sky-100/80 dark:bg-slate-900/80 border border-sky-200/60 dark:border-cyan-900/50 overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setActiveTab('groups')}
            className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
              activeTab === 'groups'
                ? 'bg-white dark:bg-sky-900/80 text-sky-800 dark:text-cyan-200 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-sky-100'
            }`}
          >
            <FolderKanban className="h-4 w-4 shrink-0" />
            <span>1. Kelas / Kelompok ({scopedGroups.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('students')}
            className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
              activeTab === 'students'
                ? 'bg-white dark:bg-sky-900/80 text-sky-800 dark:text-cyan-200 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-sky-100'
            }`}
          >
            <Users className="h-4 w-4 shrink-0" />
            <span>2. Daftar Siswa ({scopedStudents.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('teachers')}
            className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
              activeTab === 'teachers'
                ? 'bg-white dark:bg-sky-900/80 text-sky-800 dark:text-cyan-200 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-sky-100'
            }`}
          >
            <UserCheck className="h-4 w-4 shrink-0" />
            <span>3. Daftar Guru ({db.teachers.filter((t) => t.role !== 'superadmin').length})</span>
          </button>
        </div>

        {activeTab === 'groups' && (
          <button
            type="button"
            onClick={openNewGroup}
            className="prism-cta inline-flex items-center justify-center gap-2 h-10 rounded-xl px-4 text-xs font-semibold text-white cursor-pointer whitespace-nowrap self-start md:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Kelas / Kelompok</span>
          </button>
        )}

        {activeTab === 'students' && (
          <div className="flex flex-wrap items-center gap-2.5">
            {scopedGroups.length > 0 && (
              <select
                value={filterGroupId}
                onChange={(e) => setFilterGroupId(e.target.value)}
                aria-label="Saring berdasarkan kelas atau kelompok"
                className="h-10 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-xs font-semibold text-slate-800 dark:text-sky-100"
              >
                <option value="all">Semua Kelas / Kelompok</option>
                {scopedGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.gradeLevel})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={openNewStudent}
              className="prism-cta inline-flex items-center justify-center gap-2 h-10 rounded-xl px-4 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Siswa</span>
            </button>
          </div>
        )}

        {activeTab === 'teachers' &&
          (isSuperadmin ? (
            <button
              type="button"
              onClick={openNewTeacher}
              className="prism-cta inline-flex items-center justify-center gap-2 h-10 rounded-xl px-4 text-xs font-semibold text-white cursor-pointer whitespace-nowrap self-start md:self-auto"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Guru</span>
            </button>
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Penambahan guru dilakukan oleh Admin Sekolah.
            </span>
          ))}
      </div>

      {/* TAB 1: KELAS / KELOMPOK */}
      {activeTab === 'groups' && (
        <section className="prism-glass rounded-2xl p-4 sm:p-6 overflow-x-auto">
          {scopedGroups.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-base font-bold text-slate-800 dark:text-sky-50">
                Belum ada Kelas atau Kelompok Binaan
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Tambahkan kelas atau kelompok binaan Anda terlebih dahulu. Satu guru dapat mengelola
                lebih dari satu kelas/kelompok.
              </p>
              <button
                type="button"
                onClick={openNewGroup}
                className="prism-cta inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Buat Kelas / Kelompok Pertama</span>
              </button>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                  <th className="py-3 pr-4">Nama Kelompok / Halaqah</th>
                  <th className="py-3 px-3">Kelas</th>
                  <th className="py-3 px-3">Mata Pelajaran</th>
                  <th className="py-3 px-3">Guru Pembimbing</th>
                  <th className="py-3 px-3 text-right">Jumlah Siswa</th>
                  <th className="py-3 px-3">Aktif</th>
                  <th className="py-3 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
                {scopedGroups.map((grp) => (
                  <tr key={grp.id} className="hover:bg-sky-50/70 dark:hover:bg-sky-950/35">
                    <td className="py-3.5 pr-4 font-semibold text-slate-900 dark:text-sky-50">
                      {grp.name}
                    </td>
                    <td className="py-3.5 px-3 font-score text-xs font-semibold text-slate-700 dark:text-sky-200">
                      {grp.gradeLevel}
                    </td>
                    <td className="py-3.5 px-3 text-xs font-medium text-sky-700 dark:text-cyan-300">
                      {grp.subject || 'BTHQ'}
                    </td>
                    <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-300">
                      {teacherMap[grp.teacherId]?.name || 'Belum ditentukan'}
                    </td>
                    <td className="py-3.5 px-3 text-right font-score font-bold text-slate-900 dark:text-sky-50">
                      {studentCountByGroup[grp.id] || 0} siswa
                    </td>
                    <td className="py-3.5 px-3">
                      <OnOffLabelToggle
                        checked={grp.active}
                        onChange={(val) => void upsertGroup({ ...grp, active: val })}
                        ariaLabel={`Aktifkan kelompok ${grp.name}`}
                      />
                    </td>
                    <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setFilterGroupId(grp.id);
                            setActiveTab('students');
                          }}
                          className="rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/80 dark:bg-slate-900/70 px-2.5 py-1.5 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-50 cursor-pointer"
                        >
                          Lihat Siswa
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditGroup(grp)}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-200/80 dark:border-cyan-800/50 text-sky-700 dark:text-cyan-300 hover:bg-sky-50 dark:hover:bg-sky-900/50 cursor-pointer"
                          aria-label={`Ubah ${grp.name}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if ((studentCountByGroup[grp.id] || 0) > 0) {
                              showToast(
                                'info',
                                'Pindahkan atau hapus siswa di kelompok ini terlebih dahulu sebelum menghapus kelompok.'
                              );
                              return;
                            }
                            void deleteGroup(grp.id);
                          }}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200/80 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          aria-label={`Hapus ${grp.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {/* TAB 2: DAFTAR SISWA */}
      {activeTab === 'students' && (
        <section className="prism-glass rounded-2xl p-4 sm:p-6 overflow-x-auto">
          {activeGroups.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-base font-bold text-slate-800 dark:text-sky-50">
                Buat Kelas / Kelompok Terlebih Dahulu
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Setiap siswa harus tergabung dalam kelas atau kelompok binaan agar daftar nilai BTHQ
                tersusun rapi.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('groups');
                  openNewGroup();
                }}
                className="prism-cta inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah Kelas / Kelompok</span>
              </button>
            </div>
          ) : scopedStudents.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm font-bold text-slate-800 dark:text-sky-50">
                Belum ada siswa pada kelas/kelompok ini.
              </p>
              <button
                type="button"
                onClick={openNewStudent}
                className="prism-cta inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah Siswa Pertama</span>
              </button>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                  <th className="py-3 pr-4">Nama Lengkap</th>
                  <th className="py-3 px-3">NIS</th>
                  <th className="py-3 px-3">Kelas / Kelompok</th>
                  <th className="py-3 px-3">Guru Pembimbing</th>
                  <th className="py-3 px-3">WA Wali</th>
                  <th className="py-3 px-3">Aktif</th>
                  <th className="py-3 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
                {scopedStudents.map((st) => {
                  const grp = groupMap[st.groupId];
                  return (
                    <tr key={st.id} className="hover:bg-sky-50/70 dark:hover:bg-sky-950/35">
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold text-slate-900 dark:text-sky-50">{st.name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {st.gender === 'L' ? 'Laki-laki' : 'Perempuan'}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 font-score text-xs font-semibold text-slate-800 dark:text-sky-100 whitespace-nowrap">
                        {st.nis}
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="text-xs font-semibold text-slate-800 dark:text-sky-100">
                          {grp?.name || st.halaqah}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Kelas {grp?.gradeLevel || st.className} · Mapel {grp?.subject || 'BTHQ'}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-300">
                        {teacherMap[grp?.teacherId || st.teacherId]?.name || '—'}
                      </td>
                      <td className="py-3.5 px-3 font-score text-xs text-slate-700 dark:text-sky-200 whitespace-nowrap">
                        {st.parentWa || '—'}
                      </td>
                      <td className="py-3.5 px-3">
                        <OnOffLabelToggle
                          checked={st.active}
                          onChange={(val) => void upsertStudent({ ...st, active: val })}
                          ariaLabel={`Status aktif ${st.name}`}
                        />
                      </td>
                      <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditStudent(st)}
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-200/80 dark:border-cyan-800/50 text-sky-700 dark:text-cyan-300 hover:bg-sky-50 dark:hover:bg-sky-900/50 cursor-pointer"
                            aria-label={`Ubah ${st.name}`}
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
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      )}

      {/* TAB 3: DAFTAR GURU */}
      {activeTab === 'teachers' && (
        <section className="prism-glass rounded-2xl p-4 sm:p-6 overflow-x-auto">
          {db.teachers.filter((tc) => tc.role !== 'superadmin').length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-base font-bold text-slate-800 dark:text-sky-50">
                Belum ada Guru BTHQ terdaftar
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Tambahkan nama guru beserta nomor WhatsApp-nya agar guru dapat masuk ke aplikasi dan
                mengelola kelas binaannya.
              </p>
              {isSuperadmin && (
                <button
                  type="button"
                  onClick={openNewTeacher}
                  className="prism-cta inline-flex items-center gap-2 h-10 rounded-xl px-5 text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>Tambah Guru Pertama</span>
                </button>
              )}
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                  <th className="py-3 pr-4">Nama Guru</th>
                  <th className="py-3 px-3">Nomor WhatsApp</th>
                  <th className="py-3 px-3">Kelompok Binaan</th>
                  <th className="py-3 px-3">Aktif</th>
                  {isSuperadmin && <th className="py-3 pl-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
                {db.teachers
                  .filter((tc) => tc.role !== 'superadmin')
                  .map((tc) => {
                    const groupCount = db.groups.filter((g) => g.teacherId === tc.id).length;
                    return (
                      <tr key={tc.id} className="hover:bg-sky-50/70 dark:hover:bg-sky-950/35">
                        <td className="py-3.5 pr-4 font-semibold text-slate-900 dark:text-sky-50">
                          {tc.name}
                        </td>
                        <td className="py-3.5 px-3 font-score text-xs font-semibold text-sky-800 dark:text-cyan-300 whitespace-nowrap">
                          {tc.waNumber}
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-300">
                          <span className="font-score font-semibold">{groupCount}</span> kelompok ·{' '}
                          {tc.halaqah}
                        </td>
                        <td className="py-3.5 px-3">
                          <OnOffLabelToggle
                            checked={tc.active}
                            disabled={!isSuperadmin}
                            onChange={(val) => void upsertTeacher({ ...tc, active: val })}
                            ariaLabel={`Status aktif ${tc.name}`}
                          />
                        </td>
                        {isSuperadmin && (
                          <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditTeacher(tc)}
                                className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-200/80 dark:border-cyan-800/50 text-sky-700 dark:text-cyan-300 hover:bg-sky-50 dark:hover:bg-sky-900/50 cursor-pointer"
                                aria-label={`Ubah ${tc.name}`}
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void deleteTeacher(tc.id)}
                                className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200/80 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                aria-label={`Hapus ${tc.name}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          )}
        </section>
      )}

      {/* MODAL TAMBAH / EDIT KELAS / KELOMPOK */}
      {groupModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Form Kelas dan Kelompok"
        >
          <div className="prism-glass w-full max-w-lg rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900 dark:text-sky-50">
                {editingGroupId ? 'Ubah Kelas / Kelompok' : 'Tambah Kelas / Kelompok Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setGroupModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveGroup} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                  Nama Kelompok / Halaqah
                </label>
                <input
                  type="text"
                  required
                  value={gName}
                  onChange={(e) => setGName(e.target.value)}
                  placeholder="Contoh: Halaqah Wafa 4A"
                  className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-sky-50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                    Tingkat / Kelas
                  </label>
                  <input
                    type="text"
                    required
                    value={gGradeLevel}
                    onChange={(e) => setGGradeLevel(e.target.value.toUpperCase())}
                    placeholder="Contoh: 4A"
                    className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                    Mata Pelajaran Utama
                  </label>
                  <input
                    type="text"
                    value="BTHQ"
                    disabled
                    className="w-full rounded-xl border border-sky-200/60 dark:border-cyan-900/40 bg-sky-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-sm font-semibold text-sky-800 dark:text-cyan-300"
                  />
                </div>
              </div>

              {isSuperadmin && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                    Guru Pembimbing
                  </label>
                  <select
                    value={gTeacherId}
                    onChange={(e) => setGTeacherId(e.target.value)}
                    className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-sm text-slate-900 dark:text-sky-50"
                  >
                    <option value="">— Belum ditentukan (Bisa diatur nanti) —</option>
                    {db.teachers
                      .filter((t) => t.role !== 'superadmin')
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                  Status Kelompok Aktif
                </span>
                <OnOffLabelToggle
                  checked={gActive}
                  onChange={setGActive}
                  ariaLabel="Status kelompok aktif"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setGroupModalOpen(false)}
                  className="rounded-xl border border-sky-200/80 dark:border-cyan-800/50 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-sky-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="prism-cta rounded-xl px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Simpan Kelompok
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH / EDIT SISWA */}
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
                {editingStudentId ? 'Ubah Data Siswa' : 'Tambah Siswa Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setStudentModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                  Pilih Kelas / Kelompok (Wajib)
                </label>
                <select
                  required
                  value={sGroupId}
                  onChange={(e) => setSGroupId(e.target.value)}
                  className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-sky-50"
                >
                  {activeGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} — Kelas {g.gradeLevel} ({teacherMap[g.teacherId]?.name || 'Guru'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                    Nama Lengkap Siswa
                  </label>
                  <button
                    type="button"
                    onClick={() => handleCaseToggle(nameMode !== 'CAPS')}
                    className="text-[11px] font-semibold text-sky-700 dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    Ubah ke {nameMode === 'CAPS' ? 'Huruf Awal Besar' : 'Kapital Semua'}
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
                  className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-sky-50"
                />
                {nameMode === 'PROPER' && (
                  <p className="text-[11px] text-slate-500 dark:text-sky-300/80">
                    Huruf setelah tanda petik (&apos; atau &quot;) otomatis tetap huruf kecil.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                    NIS
                  </label>
                  <input
                    type="text"
                    required
                    value={sNis}
                    onChange={(e) => setSNis(e.target.value)}
                    className="font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
                  />
                </div>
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
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                  Nomor WhatsApp Orang Tua (Hanya Angka 0–9)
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
                  Simpan Siswa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH / EDIT GURU (SUPERADMIN ONLY) */}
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
                {editingTeacherId ? 'Ubah Data Guru' : 'Tambah Guru BTHQ'}
              </h2>
              <button
                type="button"
                onClick={() => setTeacherModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTeacher} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                  Nama Lengkap Guru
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
                  Nomor WhatsApp Guru (Hanya Angka 0–9)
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

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                  Keterangan / Amanah
                </label>
                <input
                  type="text"
                  required
                  value={tHalaqah}
                  onChange={(e) => setTHalaqah(e.target.value)}
                  placeholder="Pembimbing BTHQ Kelas 4"
                  className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                  Akun Guru Aktif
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
                  Simpan Guru
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
