import React, { useMemo, useState } from 'react';
import { FolderKanban, Pencil, Plus, Trash2, UserCheck, Users, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ClassGroup, StudentRecord, TeacherUser } from '../types/bthq';
import {
  formatPersonName,
  generateNextStudentNis,
  sanitizePhoneDigits,
} from '../utils/formatters';
import { OnOffLabelToggle, SegmentedRadio } from '../components/ui/Toggles';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { TeacherManagerPanel } from '../components/teachers/TeacherManagerPanel';

export const PeoplePage: React.FC = () => {
  const {
    db,
    currentUser,
    setNameCaseMode,
    setTeacherNameCaseMode,
    upsertGroup,
    deleteGroup,
    upsertStudent,
    deleteStudent,
    showToast,
  } = useApp();

  const isSuperadmin = currentUser?.role === 'superadmin';
  const studentNameMode = db.settings.nameCaseMode || 'CAPS';
  const teacherNameMode = db.settings.teacherNameCaseMode || 'PROPER';

  const [activeTab, setActiveTab] = useState<'groups' | 'students' | 'teachers'>('groups');
  const [filterGroupId, setFilterGroupId] = useState<string>('all');
  const [filterClassName, setFilterClassName] = useState<string>('all');

  // Strict per-teacher isolation: Guru ONLY sees & manages their own groups & students
  const effectiveTab = !isSuperadmin && activeTab === 'teachers' ? 'groups' : activeTab;

  const scopedGroups = useMemo(() => {
    if (isSuperadmin) return db.groups;
    return db.groups.filter((g) => g.teacherId === currentUser?.id);
  }, [db.groups, isSuperadmin, currentUser?.id]);

  const activeGroups = useMemo(() => scopedGroups.filter((g) => g.active), [scopedGroups]);

  const allScopedStudents = useMemo(() => {
    const allowedGroupIds = new Set(scopedGroups.map((g) => g.id));
    return isSuperadmin
      ? db.students
      : db.students.filter(
          (s) => allowedGroupIds.has(s.groupId) || s.teacherId === currentUser?.id
        );
  }, [db.students, scopedGroups, isSuperadmin, currentUser?.id]);

  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    for (const st of allScopedStudents) {
      const cls = (st.className || '').trim();
      if (cls) set.add(cls);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  }, [allScopedStudents]);

  const allKnownClasses = useMemo(() => {
    const set = new Set<string>();
    for (const st of db.students) {
      const cls = (st.className || '').trim();
      if (cls) set.add(cls);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  }, [db.students]);

  const scopedStudents = useMemo(() => {
    return allScopedStudents.filter((s) => {
      if (filterGroupId !== 'all' && s.groupId !== filterGroupId) return false;
      if (filterClassName !== 'all' && (s.className || '').trim() !== filterClassName) return false;
      return true;
    });
  }, [allScopedStudents, filterGroupId, filterClassName]);

  const teacherMap = useMemo(() => {
    const map: Record<string, TeacherUser> = {};
    for (const t of db.teachers) map[t.id] = t;
    return map;
  }, [db.teachers]);

  const groupMap = useMemo(() => {
    const map: Record<string, ClassGroup> = {};
    for (const g of scopedGroups) map[g.id] = g;
    return map;
  }, [scopedGroups]);

  const statsByGroup = useMemo(() => {
    const counts: Record<string, { count: number; classes: Set<string> }> = {};
    for (const st of allScopedStudents) {
      if (!counts[st.groupId]) {
        counts[st.groupId] = { count: 0, classes: new Set<string>() };
      }
      counts[st.groupId].count += 1;
      const cls = (st.className || '').trim();
      if (cls) counts[st.groupId].classes.add(cls);
    }
    return counts;
  }, [allScopedStudents]);

  // Group Form State (Langsung tulis nama kelompok saja, tanpa paksa 1 kelas)
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [gName, setGName] = useState('');
  const [gTeacherId, setGTeacherId] = useState(
    currentUser?.role === 'guru'
      ? currentUser.id
      : db.teachers.find((t) => t.role === 'guru')?.id || ''
  );
  const [gActive, setGActive] = useState(true);

  // Student Form State (Setiap siswa menginput kelasnya masing-masing)
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [sGroupId, setSGroupId] = useState('');
  const [sClassName, setSClassName] = useState('');
  const [sNis, setSNis] = useState('');
  const [sName, setSName] = useState('');
  const [sGender, setSGender] = useState<'L' | 'P'>('L');
  const [sParentWa, setSParentWa] = useState('');
  const [sActive, setSActive] = useState(true);

  const [pendingDelete, setPendingDelete] = useState<
    | { type: 'group'; id: string; name: string }
    | { type: 'student'; id: string; name: string }
    | null
  >(null);

  const handleStudentCaseToggle = (isCaps: boolean) => {
    const next = isCaps ? 'CAPS' : 'PROPER';
    setNameCaseMode(next);
    if (sName) setSName(formatPersonName(sName, next));
  };

  const handleTeacherCaseToggle = (isCaps: boolean) => {
    const next = isCaps ? 'CAPS' : 'PROPER';
    setTeacherNameCaseMode(next);
  };

  /* ---- GROUP HANDLERS ---- */
  const openNewGroup = () => {
    setEditingGroupId(null);
    setGName('');
    setGTeacherId(
      isSuperadmin
        ? db.teachers.find((t) => t.role === 'guru')?.id || ''
        : currentUser?.id || ''
    );
    setGActive(true);
    setGroupModalOpen(true);
  };

  const openEditGroup = (grp: ClassGroup) => {
    if (!isSuperadmin && grp.teacherId !== currentUser?.id) {
      showToast('error', 'Anda hanya dapat mengubah kelompok binaan Anda sendiri.');
      return;
    }
    setEditingGroupId(grp.id);
    setGName(grp.name);
    setGTeacherId(isSuperadmin ? grp.teacherId : currentUser?.id || grp.teacherId);
    setGActive(grp.active);
    setGroupModalOpen(true);
  };

  const handleSaveGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gName.trim()) return;
    const ownerTeacherId = isSuperadmin ? gTeacherId : currentUser?.id || '';
    const record: ClassGroup = {
      id: editingGroupId || `grp-${Date.now()}`,
      name: gName.trim(),
      gradeLevel: '',
      teacherId: ownerTeacherId,
      subject: 'BTHQ',
      active: gActive,
      createdAt: new Date().toISOString(),
    };
    setGroupModalOpen(false);
    void upsertGroup(record);
  };

  /* ---- STUDENT HANDLERS (WAJIB PILIH KELOMPOK & ISI KELAS MASING-MASING SISWA) ---- */
  const openNewStudent = () => {
    if (activeGroups.length === 0) {
      showToast('info', 'Buat Kelompok terlebih dahulu sebelum menambahkan siswa.');
      setActiveTab('groups');
      openNewGroup();
      return;
    }
    const defaultGroup =
      (filterGroupId !== 'all' && activeGroups.find((g) => g.id === filterGroupId)) ||
      activeGroups[0];
    setEditingStudentId(null);
    setSGroupId(defaultGroup.id);
    setSClassName(filterClassName !== 'all' ? filterClassName : '');
    setSNis(generateNextStudentNis(db.students));
    setSName('');
    setSGender('L');
    setSParentWa('');
    setSActive(true);
    setStudentModalOpen(true);
  };

  const openEditStudent = (st: StudentRecord) => {
    if (!isSuperadmin && !groupMap[st.groupId] && st.teacherId !== currentUser?.id) {
      showToast('error', 'Anda hanya dapat mengubah data siswa binaan Anda sendiri.');
      return;
    }
    setEditingStudentId(st.id);
    setSGroupId(st.groupId || activeGroups[0]?.id || '');
    setSClassName(st.className || '');
    setSNis(st.nis);
    setSName(formatPersonName(st.name, studentNameMode));
    setSGender(st.gender);
    setSParentWa(st.parentWa);
    setSActive(st.active);
    setStudentModalOpen(true);
  };

  const handleSaveStudent = (e: React.FormEvent) => {
    e.preventDefault();
    const selectedGroup = groupMap[sGroupId];
    if (!selectedGroup) {
      showToast('error', 'Pilih Kelompok terlebih dahulu.');
      return;
    }
    if (!isSuperadmin && selectedGroup.teacherId !== currentUser?.id) {
      showToast('error', 'Anda hanya dapat menambahkan siswa ke kelompok milik Anda sendiri.');
      return;
    }
    const formattedName = formatPersonName(sName.trim(), studentNameMode);
    if (!formattedName) return;

    const cleanClass = sClassName.trim().toUpperCase();
    if (!cleanClass) {
      showToast('error', 'Masukkan Kelas siswa (contoh: IV A1, 4B, V C).');
      return;
    }

    const record: StudentRecord = {
      id: editingStudentId || `std-${Date.now()}`,
      nis: sNis.trim() || generateNextStudentNis(db.students),
      name: formattedName,
      groupId: selectedGroup.id,
      className: cleanClass,
      halaqah: selectedGroup.name,
      teacherId: isSuperadmin ? selectedGroup.teacherId : currentUser?.id || selectedGroup.teacherId,
      gender: sGender,
      parentWa: sanitizePhoneDigits(sParentWa),
      active: sActive,
      createdAt: new Date().toISOString(),
    };

    setStudentModalOpen(false);
    void upsertStudent(record);
  };

  return (
    <div className="space-y-5">
      {/* Header & Separate Student vs Teacher Name Format Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-sky-50">
            {isSuperadmin ? 'Kelompok, Siswa & Guru' : 'Kelompok & Siswa Saya'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-sky-200/80">
            {isSuperadmin
              ? 'Buat nama kelompok, tambahkan siswa beserta kelas masing-masing, serta kelola akun guru BTHQ.'
              : 'Buat nama kelompok binaan Anda lalu tambahkan siswa beserta kelas masing-masing.'}
          </p>
        </div>

        {/* 2 Separate Capslock Toggles: Siswa vs Guru & Kepsek */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 shrink-0">
          <div className="prism-glass rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-bold text-slate-800 dark:text-sky-50 truncate">
                Nama Siswa: {studentNameMode === 'CAPS' ? 'KAPITAL' : 'Proper'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-sky-300/80 truncate">
                {studentNameMode === 'CAPS' ? "MUHAMMAD SYAFI'I" : "Muhammad Syafi'i"}
              </p>
            </div>
            <OnOffLabelToggle
              checked={studentNameMode === 'CAPS'}
              onChange={handleStudentCaseToggle}
              onText="CAPS"
              offText="PROP"
              ariaLabel="Ubah capslock nama siswa"
            />
          </div>

          <div className="prism-glass rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-bold text-slate-800 dark:text-sky-50 truncate">
                Nama Guru &amp; Kepsek: {teacherNameMode === 'CAPS' ? 'KAPITAL' : 'Proper'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-sky-300/80 truncate">
                {teacherNameMode === 'CAPS' ? 'USTADZAH KURNIA' : 'Ustadzah Kurnia'}
              </p>
            </div>
            <OnOffLabelToggle
              checked={teacherNameMode === 'CAPS'}
              onChange={handleTeacherCaseToggle}
              onText="CAPS"
              offText="PROP"
              ariaLabel="Ubah capslock nama guru dan kepala sekolah"
            />
          </div>
        </div>
      </div>

      {/* Segmented Tabs + Primary Action */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-sky-100/80 dark:bg-slate-900/80 border border-sky-200/60 dark:border-cyan-900/50 overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setActiveTab('groups')}
            className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-all ${
              effectiveTab === 'groups'
                ? 'bg-white dark:bg-sky-900/80 text-sky-800 dark:text-cyan-200 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-sky-100'
            }`}
          >
            <FolderKanban className="h-4 w-4 shrink-0" />
            <span>
              1. {isSuperadmin ? 'Kelompok' : 'Kelompok Saya'} ({scopedGroups.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('students')}
            className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-all ${
              effectiveTab === 'students'
                ? 'bg-white dark:bg-sky-900/80 text-sky-800 dark:text-cyan-200 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-sky-100'
            }`}
          >
            <Users className="h-4 w-4 shrink-0" />
            <span>
              2. {isSuperadmin ? 'Daftar Siswa' : 'Siswa Saya'} ({scopedStudents.length})
            </span>
          </button>

          {isSuperadmin && (
            <button
              type="button"
              onClick={() => setActiveTab('teachers')}
              className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-all ${
                effectiveTab === 'teachers'
                  ? 'bg-white dark:bg-sky-900/80 text-sky-800 dark:text-cyan-200 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-sky-100'
              }`}
            >
              <UserCheck className="h-4 w-4 shrink-0" />
              <span>
                3. Daftar Guru ({db.teachers.filter((t) => t.role !== 'superadmin').length})
              </span>
            </button>
          )}
        </div>

        {effectiveTab === 'groups' && (
          <button
            type="button"
            onClick={openNewGroup}
            className="prism-cta inline-flex items-center justify-center gap-2 h-10 rounded-xl px-4 text-xs font-bold text-white cursor-pointer whitespace-nowrap self-start md:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Kelompok</span>
          </button>
        )}

        {effectiveTab === 'students' && (
          <div className="flex flex-wrap items-center gap-2.5">
            {scopedGroups.length > 0 && (
              <select
                value={filterGroupId}
                onChange={(e) => setFilterGroupId(e.target.value)}
                aria-label="Saring berdasarkan kelompok"
                className="h-10 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-xs font-semibold text-slate-800 dark:text-sky-100"
              >
                <option value="all">Semua Kelompok</option>
                {scopedGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            )}
            {availableClasses.length > 0 && (
              <select
                value={filterClassName}
                onChange={(e) => setFilterClassName(e.target.value)}
                aria-label="Saring berdasarkan kelas siswa"
                className="h-10 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-xs font-semibold text-slate-800 dark:text-sky-100"
              >
                <option value="all">Semua Kelas</option>
                {availableClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    Kelas {cls}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={openNewStudent}
              className="prism-cta inline-flex items-center justify-center gap-2 h-10 rounded-xl px-4 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Siswa</span>
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: KELOMPOK */}
      {effectiveTab === 'groups' && (
        <section
          key="tab-groups"
          className="animate-tab-enter prism-glass rounded-2xl p-4 sm:p-6 overflow-x-auto"
        >
          {scopedGroups.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-base font-bold text-slate-800 dark:text-sky-50">
                Belum ada Kelompok Binaan
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Tambahkan nama kelompok terlebih dahulu. Siswa dari berbagai kelas dapat bergabung
                dalam satu kelompok yang sama.
              </p>
              <button
                type="button"
                onClick={openNewGroup}
                className="prism-cta inline-flex items-center gap-2 h-10 rounded-xl px-5 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Buat Kelompok Pertama</span>
              </button>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                  <th className="py-3 pr-4">Nama Kelompok / Halaqah</th>
                  <th className="py-3 px-3">Sebaran Kelas Siswa</th>
                  <th className="py-3 px-3">Mata Pelajaran</th>
                  {isSuperadmin && <th className="py-3 px-3">Guru Pembimbing</th>}
                  <th className="py-3 px-3 text-right">Jumlah Siswa</th>
                  <th className="py-3 px-3">Aktif</th>
                  <th className="py-3 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
                {scopedGroups.map((grp) => {
                  const gStat = statsByGroup[grp.id];
                  const classList = gStat
                    ? Array.from(gStat.classes).sort((a, b) =>
                        a.localeCompare(b, 'id', { numeric: true })
                      )
                    : [];
                  return (
                    <tr key={grp.id} className="hover:bg-sky-50/70 dark:hover:bg-sky-950/35">
                      <td className="py-3.5 pr-4 font-semibold text-slate-900 dark:text-sky-50">
                        {grp.name}
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-700 dark:text-sky-200">
                        {classList.length > 0 ? (
                          <span className="font-semibold">{classList.join(', ')}</span>
                        ) : (
                          <span className="text-slate-400">Belum ada siswa</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-xs font-medium text-sky-700 dark:text-cyan-300">
                        {grp.subject || 'BTHQ'}
                      </td>
                      {isSuperadmin && (
                        <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-300">
                          {teacherMap[grp.teacherId]?.name
                            ? formatPersonName(teacherMap[grp.teacherId].name, teacherNameMode)
                            : 'Belum ditentukan'}
                        </td>
                      )}
                      <td className="py-3.5 px-3 text-right font-score font-bold text-slate-900 dark:text-sky-50 whitespace-nowrap">
                        {gStat?.count || 0} siswa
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
                              setFilterClassName('all');
                              setActiveTab('students');
                            }}
                            className="rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/80 dark:bg-slate-900/70 px-2.5 h-9 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-50 cursor-pointer"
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
                              if ((gStat?.count || 0) > 0) {
                                showToast(
                                  'info',
                                  'Pindahkan atau hapus siswa di kelompok ini terlebih dahulu sebelum menghapus kelompok.'
                                );
                                return;
                              }
                              setPendingDelete({ type: 'group', id: grp.id, name: grp.name });
                            }}
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200/80 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            aria-label={`Hapus ${grp.name}`}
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

      {/* TAB 2: DAFTAR SISWA */}
      {effectiveTab === 'students' && (
        <section
          key="tab-students"
          className="animate-tab-enter prism-glass rounded-2xl p-4 sm:p-6 overflow-x-auto"
        >
          {activeGroups.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-base font-bold text-slate-800 dark:text-sky-50">
                Buat Kelompok Terlebih Dahulu
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Setiap siswa tergabung dalam kelompok binaan dan dapat memiliki kelas yang berbeda-beda.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('groups');
                  openNewGroup();
                }}
                className="prism-cta inline-flex items-center gap-2 h-10 rounded-xl px-5 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah Kelompok</span>
              </button>
            </div>
          ) : scopedStudents.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm font-bold text-slate-800 dark:text-sky-50">
                Belum ada siswa pada filter ini.
              </p>
              <button
                type="button"
                onClick={openNewStudent}
                className="prism-cta inline-flex items-center gap-2 h-10 rounded-xl px-4 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah Siswa Pertama</span>
              </button>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                  <th className="py-3 pr-4">Nama Lengkap Siswa</th>
                  <th className="py-3 px-3">Kelas</th>
                  <th className="py-3 px-3">Kelompok</th>
                  <th className="py-3 px-3">NIS</th>
                  {isSuperadmin && <th className="py-3 px-3">Guru Pembimbing</th>}
                  <th className="py-3 px-3">WA Wali</th>
                  <th className="py-3 px-3">Aktif</th>
                  <th className="py-3 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
                {scopedStudents.map((st) => {
                  const grp = groupMap[st.groupId];
                  const displayName = formatPersonName(st.name, studentNameMode);
                  const ownerTeacherName = teacherMap[grp?.teacherId || st.teacherId]?.name;
                  return (
                    <tr key={st.id} className="hover:bg-sky-50/70 dark:hover:bg-sky-950/35">
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold text-slate-900 dark:text-sky-50">{displayName}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {st.gender === 'L' ? 'Laki-laki' : 'Perempuan'}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 font-score text-xs font-bold uppercase text-sky-800 dark:text-cyan-300 whitespace-nowrap">
                        {st.className || '—'}
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="text-xs font-semibold text-slate-800 dark:text-sky-100">
                          {grp?.name || st.halaqah || '—'}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 font-score text-xs font-semibold text-slate-700 dark:text-sky-200 whitespace-nowrap">
                        {st.nis}
                      </td>
                      {isSuperadmin && (
                        <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-300">
                          {ownerTeacherName
                            ? formatPersonName(ownerTeacherName, teacherNameMode)
                            : '—'}
                        </td>
                      )}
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
                            onClick={() =>
                              setPendingDelete({
                                type: 'student',
                                id: st.id,
                                name: displayName,
                              })
                            }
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

      {/* TAB 3: DAFTAR GURU (SUPERADMIN ONLY) */}
      {isSuperadmin && effectiveTab === 'teachers' && (
        <div key="tab-teachers" className="animate-tab-enter">
          <TeacherManagerPanel showHeader={true} />
        </div>
      )}

      {/* MODAL TAMBAH / EDIT KELOMPOK (LANGSUNG NAMA KELOMPOK SAJA) */}
      {groupModalOpen && (
        <div
          className="animate-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Form Kelompok"
        >
          <div className="animate-modal-enter prism-glass w-full max-w-md rounded-2xl p-5 sm:p-6 space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-sky-50">
                  {editingGroupId ? 'Ubah Nama Kelompok' : 'Tambah Kelompok Baru'}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Cukup tulis nama kelompok. Kelas diisi pada masing-masing siswa.
                </p>
              </div>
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
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Nama Kelompok / Halaqah
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={gName}
                  onChange={(e) => setGName(e.target.value)}
                  placeholder="Contoh: Halaqah Wafa 4 / Kelompok Abu Bakar"
                  className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-sm font-medium text-slate-900 dark:text-sky-50"
                />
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
                          {formatPersonName(t.name, teacherNameMode)} ({t.gender === 'P' ? 'P' : 'L'})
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

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-sky-200/60 dark:border-cyan-900/50">
                <button
                  type="button"
                  onClick={() => setGroupModalOpen(false)}
                  className="h-10 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 px-4 text-xs font-semibold text-slate-700 dark:text-sky-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="prism-cta h-10 rounded-xl px-5 text-xs font-bold text-white cursor-pointer"
                >
                  Simpan Kelompok
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH / EDIT SISWA (INPUT NAMA + KELAS SISWA MASING-MASING) */}
      {studentModalOpen && (
        <div
          className="animate-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Form Data Siswa"
        >
          <div className="animate-modal-enter prism-glass w-full max-w-lg rounded-2xl p-5 sm:p-6 space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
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
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-end">
                <div className="sm:col-span-7">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                    Pilih Kelompok (Wajib)
                  </label>
                  <select
                    required
                    value={sGroupId}
                    onChange={(e) => setSGroupId(e.target.value)}
                    className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-sm font-semibold text-slate-900 dark:text-sky-50"
                  >
                    {activeGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {isSuperadmin
                          ? `${g.name} (${formatPersonName(teacherMap[g.teacherId]?.name || 'Belum diatur', teacherNameMode)})`
                          : g.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                    Kelas Siswa (Wajib)
                  </label>
                  <input
                    type="text"
                    required
                    list="student-class-suggestions"
                    value={sClassName}
                    onChange={(e) => setSClassName(e.target.value.toUpperCase())}
                    placeholder="Contoh: IV A1"
                    className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-sm font-bold uppercase text-slate-900 dark:text-sky-50"
                  />
                  <datalist id="student-class-suggestions">
                    {allKnownClasses.map((cls) => (
                      <option key={cls} value={cls} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
                    Nama Lengkap Siswa
                  </label>
                  <button
                    type="button"
                    onClick={() => handleStudentCaseToggle(studentNameMode !== 'CAPS')}
                    className="text-[11px] font-semibold text-sky-700 dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    Ubah ke {studentNameMode === 'CAPS' ? 'Huruf Awal Besar' : 'Kapital Semua'}
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={sName}
                  onChange={(e) => setSName(formatPersonName(e.target.value, studentNameMode))}
                  placeholder={
                    studentNameMode === 'CAPS' ? "MUHAMMAD SYAFI'I MA'RUF" : "Muhammad Syafi'i Ma'ruf"
                  }
                  className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-sm font-medium text-slate-900 dark:text-sky-50"
                />
                {studentNameMode === 'PROPER' && (
                  <p className="text-[11px] text-slate-500 dark:text-sky-300/80 mt-1">
                    Huruf setelah tanda petik (&apos; atau &quot;) otomatis tetap huruf kecil.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                    NIS (Otomatis: Tahun+Bulan+Urut)
                  </label>
                  <input
                    type="text"
                    required
                    value={sNis}
                    onChange={(e) => setSNis(sanitizePhoneDigits(e.target.value))}
                    placeholder="202612001"
                    className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-sm font-semibold text-slate-900 dark:text-sky-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                    Jenis Kelamin
                  </label>
                  <SegmentedRadio
                    value={sGender}
                    onChange={setSGender}
                    ariaLabel="Pilih jenis kelamin siswa"
                    options={[
                      { value: 'L', label: 'Laki-laki' },
                      { value: 'P', label: 'Perempuan' },
                    ]}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Nomor WhatsApp Orang Tua (Opsional, Angka 0–9)
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={sParentWa}
                  onChange={(e) => setSParentWa(sanitizePhoneDigits(e.target.value))}
                  placeholder="081355443322"
                  className="prism-control font-score w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 text-sm text-slate-900 dark:text-sky-50"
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

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-sky-200/60 dark:border-cyan-900/50">
                <button
                  type="button"
                  onClick={() => setStudentModalOpen(false)}
                  className="h-10 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 px-4 text-xs font-semibold text-slate-700 dark:text-sky-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="prism-cta h-10 rounded-xl px-5 text-xs font-bold text-white cursor-pointer"
                >
                  Simpan Siswa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={
          pendingDelete?.type === 'group'
            ? `Hapus kelompok "${pendingDelete.name}"?`
            : `Hapus siswa "${pendingDelete?.name || ''}"?`
        }
        message={
          pendingDelete?.type === 'group'
            ? 'Kelompok ini akan dihapus secara permanen dari daftar.'
            : 'Data siswa beserta catatan penilaiannya akan dihapus secara permanen.'
        }
        confirmLabel="Ya, Hapus"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return;
          if (pendingDelete.type === 'group') {
            void deleteGroup(pendingDelete.id);
          } else {
            void deleteStudent(pendingDelete.id);
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
};
