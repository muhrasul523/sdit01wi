import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardEdit,
  Download,
  FileText,
  FolderKanban,
  Printer,
  Search,
  Table2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  calculateGemarTilawahSummary,
  calculateKhotSummary,
  findStudentAssessment,
  formatPersonName,
  resolveSyncedAspekScores,
} from '../utils/formatters';
import { inferReadingMethod } from '../data/seedData';

export const RekapPage: React.FC = () => {
  const { db, currentUser, activeSemester, showToast } = useApp();
  const isSuperadmin = currentUser?.role === 'superadmin';
  const nameMode = db.settings.nameCaseMode || 'CAPS';
  const teacherNameMode = db.settings.teacherNameCaseMode || 'PROPER';

  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('all');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('all');
  const [search, setSearch] = useState('');

  const activeTeachers = useMemo(
    () => db.teachers.filter((t) => t.active && t.role === 'guru'),
    [db.teachers]
  );

  const scopedGroups = useMemo(() => {
    const active = db.groups.filter((g) => g.active);
    if (!isSuperadmin) {
      return active.filter((g) => g.teacherId === currentUser?.id);
    }
    if (selectedTeacherId !== 'all') {
      return active.filter((g) => g.teacherId === selectedTeacherId);
    }
    return active;
  }, [db.groups, isSuperadmin, currentUser?.id, selectedTeacherId]);

  const tilawahRubrics = useMemo(
    () =>
      db.rubricItems
        .filter((r) => r.category === 'tilawah' && r.active)
        .sort((a, b) => a.order - b.order),
    [db.rubricItems]
  );

  const aspekRubrics = useMemo(
    () =>
      db.rubricItems
        .filter((r) => r.category === 'aspek' && r.active)
        .sort((a, b) => a.order - b.order),
    [db.rubricItems]
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const allowedGroupIds = new Set(scopedGroups.map((g) => g.id));

    const students = db.students.filter((st) => {
      if (!st.active) return false;
      if (!isSuperadmin) {
        if (!allowedGroupIds.has(st.groupId) && st.teacherId !== currentUser?.id) return false;
      } else if (selectedTeacherId !== 'all') {
        if (st.teacherId !== selectedTeacherId && !allowedGroupIds.has(st.groupId)) return false;
      }
      if (selectedGroupId !== 'all' && st.groupId !== selectedGroupId) return false;
      if (q) {
        const match =
          st.name.toLowerCase().includes(q) ||
          st.className.toLowerCase().includes(q) ||
          st.nis.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    const fRub = tilawahRubrics.find((r) => r.code === 'TIL_FASHOHAH') || tilawahRubrics[0];
    const tRub = tilawahRubrics.find((r) => r.code === 'TIL_TAJWID') || tilawahRubrics[1];
    const kRub = tilawahRubrics.find((r) => r.code === 'TIL_KELANCARAN') || tilawahRubrics[2];

    const ghoribRub = aspekRubrics.find(
      (r) =>
        r.code === 'ASP_GHORIB' ||
        r.name.toLowerCase().includes('ghorib') ||
        r.name.toLowerCase().includes('gharib')
    );
    const tajwidRub = aspekRubrics.find(
      (r) => r.code === 'ASP_TAJWID' || r.name.toLowerCase().includes('wafa tajwid')
    );

    return students.map((st, idx) => {
      const asm = findStudentAssessment(db.assessments, st.id, activeSemester);
      const group = db.groups.find((g) => g.id === st.groupId);
      const teacher = db.teachers.find((t) => t.id === st.teacherId);

      const fScore = asm && fRub ? asm.tilawahScores.find((s) => s.rubricId === fRub.id)?.score ?? 0 : null;
      const tScore = asm && tRub ? asm.tilawahScores.find((s) => s.rubricId === tRub.id)?.score ?? 0 : null;
      const kScore = asm && kRub ? asm.tilawahScores.find((s) => s.rubricId === kRub.id)?.score ?? 0 : null;

      const khotSummary = asm ? calculateKhotSummary(asm.khot, db.predicateRules) : null;
      const gemarSummary = asm
        ? calculateGemarTilawahSummary(asm.gemarTilawah, activeSemester, db.predicateRules)
        : null;

      const syncedAspek = asm
        ? resolveSyncedAspekScores(asm, db.rubricItems, db.predicateRules, db.settings.kkm)
        : [];

      const ghoribEntry = ghoribRub
        ? syncedAspek.find((s) => s.rubricId === ghoribRub.id)
        : undefined;
      const tajwidEntry = tajwidRub
        ? syncedAspek.find((s) => s.rubricId === tajwidRub.id)
        : undefined;

      const ghoribVal =
        !asm || !ghoribEntry || ghoribEntry.notApplicable ? '' : String(ghoribEntry.score);
      const tajwidVal =
        !asm || !tajwidEntry || tajwidEntry.notApplicable ? '' : String(tajwidEntry.score);

      const method = asm ? inferReadingMethod(asm.tilawahLevel, asm.readingMethod) : 'wafa';

      return {
        no: idx + 1,
        student: st,
        groupName: group?.name || '—',
        teacherName: teacher?.name || '—',
        hasData: Boolean(asm),
        readingMethod: method,
        level: asm?.tilawahLevel || '—',
        fScore,
        tScore,
        kScore,
        khotRapor: khotSummary?.raporScore ?? null,
        gemarRapor: gemarSummary ? gemarSummary.raporScore : null,
        ghoribVal,
        tajwidVal,
        bacaanNote: asm?.notes.wafaAchievement || '',
        hafalanNote: asm?.notes.hafalanAchievement || '',
      };
    });
  }, [
    db.students,
    db.assessments,
    db.groups,
    db.teachers,
    db.rubricItems,
    db.predicateRules,
    db.settings.kkm,
    scopedGroups,
    isSuperadmin,
    currentUser?.id,
    selectedTeacherId,
    selectedGroupId,
    search,
    tilawahRubrics,
    aspekRubrics,
    activeSemester,
  ]);

  // Dynamic header label: if all students in view use Dirosa Anak, show BACAAN DIROSA ANAK; if mixed or Wafa, adapt cleanly
  const bacaanColHeader = useMemo(() => {
    const filled = rows.filter((r) => r.hasData);
    if (filled.length > 0 && filled.every((r) => r.readingMethod === 'dirosa_anak')) {
      return 'BACAAN DIROSA ANAK';
    }
    if (filled.some((r) => r.readingMethod === 'dirosa_anak') && filled.some((r) => r.readingMethod === 'wafa')) {
      return 'BACAAN WAFA / DIROSA';
    }
    return 'BACAAN WAFA';
  }, [rows]);

  const handleExportCsv = () => {
    if (rows.length === 0) {
      showToast('info', 'Belum ada data siswa untuk diunduh.');
      return;
    }
    const headers = [
      'NO',
      'NAMA',
      'KELAS',
      'Wafa / Dirosa',
      'Mengaji F',
      'Mengaji T',
      'Mengaji K',
      'KHOT',
      'Gemar Tilawah',
      'Ghorib',
      'Tajwid',
      bacaanColHeader,
      'HAFALAN',
    ];
    const escapeCsv = (val: string | number | null) => {
      const s = val === null || val === undefined ? '' : String(val);
      return `"${s.replace(/"/g, '""')}"`;
    };
    const lines = [
      headers.map(escapeCsv).join(','),
      ...rows.map((r) =>
        [
          r.no,
          formatPersonName(r.student.name, nameMode),
          r.student.className,
          r.level,
          r.fScore ?? '',
          r.tScore ?? '',
          r.kScore ?? '',
          r.khotRapor ?? '',
          r.gemarRapor ?? '',
          r.ghoribVal,
          r.tajwidVal,
          r.bacaanNote,
          r.hafalanNote,
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const semTag = activeSemester === 'Ganjil' ? 'Semester_1' : 'Semester_2';
    a.href = url;
    a.download = `Rekap_Nilai_BTHQ_${semTag}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('success', 'File Rekap Nilai (CSV / Excel) berhasil diunduh.');
  };

  return (
    <div className="space-y-4">
      <style>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 10mm;
          }
        }
      `}</style>

      {/* Header */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-sky-50">
              Rekap Nilai BTHQ
            </h1>
            <span className="rounded-lg bg-sky-100 dark:bg-sky-900/60 px-2.5 py-1 text-[11px] font-bold text-sky-800 dark:text-cyan-200">
              {activeSemester === 'Ganjil' ? 'Semester 1 (Ganjil)' : 'Semester 2 (Genap)'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-sky-200/80">
            Ringkasan nilai Mengaji, Khot, Gemar Tilawah, Ghorib, Tajwid, dan catatan capaian seluruh siswa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 h-10 rounded-xl border border-teal-300/80 dark:border-teal-700/60 bg-teal-50/90 dark:bg-teal-950/50 px-3.5 text-xs font-bold text-teal-800 dark:text-teal-200 hover:bg-teal-100 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>Unduh Excel (CSV)</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="prism-cta inline-flex items-center gap-1.5 h-10 rounded-xl px-4 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            <span>Cetak Rekap</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <section className="no-print prism-glass rounded-2xl p-4 sm:p-5">
        <div
          className={`grid grid-cols-1 gap-3.5 items-end ${
            isSuperadmin ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
          }`}
        >
          {isSuperadmin && (
            <div className="min-w-0">
              <label
                htmlFor="rekap-teacher-filter"
                className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5 leading-4"
              >
                Filter Guru Pengajar
              </label>
              <select
                id="rekap-teacher-filter"
                value={selectedTeacherId}
                onChange={(e) => {
                  setSelectedTeacherId(e.target.value);
                  setSelectedGroupId('all');
                }}
                className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-semibold text-slate-900 dark:text-sky-50 focus:border-sky-500 focus:outline-none"
              >
                <option value="all">Semua Guru ({activeTeachers.length})</option>
                {activeTeachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {formatPersonName(t.name, teacherNameMode)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="min-w-0">
            <label
              htmlFor="rekap-group-filter"
              className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5 leading-4"
            >
              Kelompok
            </label>
            <select
              id="rekap-group-filter"
              value={selectedGroupId}
              onChange={(e) => setSelectedGroupId(e.target.value)}
              className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-semibold text-slate-900 dark:text-sky-50 focus:border-sky-500 focus:outline-none"
            >
              <option value="all">Semua Kelompok ({scopedGroups.length})</option>
              {scopedGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="rekap-search"
              className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5 leading-4"
            >
              Cari Nama / Kelas
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                id="rekap-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Ketik nama siswa atau kelas…"
                className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 pl-9 pr-3 text-sm text-slate-900 dark:text-sky-50 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Rekap Table */}
      {rows.length === 0 ? (
        <div className="prism-glass rounded-2xl p-8 sm:p-10 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-cyan-300">
            <Table2 className="h-6 w-6" />
          </div>
          <p className="text-base font-bold text-slate-900 dark:text-sky-50">
            Belum ada data siswa pada filter ini.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Tambahkan kelas/kelompok dan siswa terlebih dahulu, atau ubah pilihan filter di atas.
          </p>
          <Link
            to="/people"
            className="prism-cta inline-flex items-center gap-2 rounded-xl px-5 h-11 text-xs font-semibold text-white"
          >
            <FolderKanban className="h-4 w-4" />
            <span>Buka Kelas &amp; Siswa</span>
          </Link>
        </div>
      ) : (
        <section className="prism-glass rounded-2xl p-3 sm:p-5 space-y-3 print:border-0 print:shadow-none print:bg-white print:p-0">
          {/* Print Title Header */}
          <div className="hidden print:block text-center pb-2 border-b border-black mb-2">
            <p className="font-extrabold text-sm uppercase">
              REKAP NILAI BTHQ — {db.settings.schoolName}
            </p>
            <p className="text-xs">
              Tahun Pelajaran {db.settings.academicYear} • Semester{' '}
              {activeSemester === 'Ganjil' ? '1 (Ganjil)' : '2 (Genap)'}
            </p>
          </div>

          <div className="no-print flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Menampilkan <strong className="font-score text-slate-800 dark:text-sky-100">{rows.length}</strong> siswa
            </span>
            <span>Geser tabel ke kanan untuk melihat kolom catatan lengkap</span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-sky-200/80 dark:border-cyan-900/60 print:border-black print:rounded-none">
            <table className="w-full min-w-[1160px] text-left border-collapse text-xs">
              <thead>
                <tr className="bg-emerald-50/95 dark:bg-sky-950/90 text-slate-800 dark:text-sky-100 font-bold text-center border-b border-sky-200/80 dark:border-cyan-900/60 print:bg-emerald-50 print:text-black">
                  <th rowSpan={2} className="border-r border-sky-200/80 dark:border-cyan-900/50 px-2.5 py-2 w-10 print:border-black">
                    NO
                  </th>
                  <th rowSpan={2} className="border-r border-sky-200/80 dark:border-cyan-900/50 px-3 py-2 min-w-[190px] text-left print:border-black">
                    NAMA
                  </th>
                  <th rowSpan={2} className="border-r border-sky-200/80 dark:border-cyan-900/50 px-2.5 py-2 w-16 print:border-black">
                    KELAS
                  </th>
                  <th rowSpan={2} className="border-r border-sky-200/80 dark:border-cyan-900/50 px-2.5 py-2 w-24 print:border-black">
                    Wafa / Dirosa
                  </th>
                  <th colSpan={3} className="border-r border-b border-sky-200/80 dark:border-cyan-900/50 px-2 py-1.5 print:border-black">
                    Mengaji
                  </th>
                  <th rowSpan={2} className="border-r border-sky-200/80 dark:border-cyan-900/50 px-2 py-2 w-14 print:border-black">
                    KHOT
                  </th>
                  <th rowSpan={2} className="border-r border-sky-200/80 dark:border-cyan-900/50 px-2 py-2 w-20 print:border-black">
                    Gemar Tilawah
                  </th>
                  <th rowSpan={2} className="border-r border-sky-200/80 dark:border-cyan-900/50 px-2 py-2 w-14 print:border-black">
                    Ghorib
                  </th>
                  <th rowSpan={2} className="border-r border-sky-200/80 dark:border-cyan-900/50 px-2 py-2 w-14 print:border-black">
                    Tajwid
                  </th>
                  <th rowSpan={2} className="border-r border-sky-200/80 dark:border-cyan-900/50 px-3 py-2 min-w-[210px] print:border-black">
                    {bacaanColHeader}
                  </th>
                  <th rowSpan={2} className="border-r border-sky-200/80 dark:border-cyan-900/50 px-3 py-2 min-w-[230px] print:border-black">
                    HAFALAN
                  </th>
                  <th rowSpan={2} className="no-print px-2.5 py-2 w-24">
                    Aksi
                  </th>
                </tr>
                <tr className="bg-emerald-50/80 dark:bg-sky-950/75 text-slate-700 dark:text-sky-200 font-bold text-center border-b border-sky-200/80 dark:border-cyan-900/60 print:bg-emerald-50 print:text-black">
                  <th className="border-r border-sky-200/80 dark:border-cyan-900/50 px-2 py-1 w-11 print:border-black">
                    F
                  </th>
                  <th className="border-r border-sky-200/80 dark:border-cyan-900/50 px-2 py-1 w-11 print:border-black">
                    T
                  </th>
                  <th className="border-r border-sky-200/80 dark:border-cyan-900/50 px-2 py-1 w-11 print:border-black">
                    K
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100/90 dark:divide-cyan-950/60 bg-white/80 dark:bg-slate-950/45 print:bg-white print:text-black">
                {rows.map((r) => (
                  <tr
                    key={r.student.id}
                    className="hover:bg-sky-50/70 dark:hover:bg-sky-950/35 align-top"
                  >
                    <td className="border-r border-sky-100 dark:border-cyan-950/50 px-2 py-2.5 text-center font-score text-slate-600 dark:text-slate-300 print:border-black">
                      {r.no}
                    </td>
                    <td className="border-r border-sky-100 dark:border-cyan-950/50 px-3 py-2.5 print:border-black">
                      <p className="font-bold text-slate-900 dark:text-sky-50 print:text-black">
                        {formatPersonName(r.student.name, nameMode)}
                      </p>
                      {isSuperadmin && (
                        <p className="no-print text-[10px] text-slate-400">
                          {r.groupName} • {formatPersonName(r.teacherName, teacherNameMode)}
                        </p>
                      )}
                    </td>
                    <td className="border-r border-sky-100 dark:border-cyan-950/50 px-2 py-2.5 text-center font-semibold uppercase text-slate-800 dark:text-sky-100 print:border-black">
                      {r.student.className}
                    </td>
                    <td className="border-r border-sky-100 dark:border-cyan-950/50 px-2 py-2.5 text-center font-semibold text-sky-800 dark:text-cyan-200 print:border-black print:text-black">
                      {r.level}
                    </td>
                    <td className="border-r border-sky-100 dark:border-cyan-950/50 px-2 py-2.5 text-center font-score font-semibold text-slate-900 dark:text-sky-50 print:border-black">
                      {r.fScore !== null ? r.fScore : '—'}
                    </td>
                    <td className="border-r border-sky-100 dark:border-cyan-950/50 px-2 py-2.5 text-center font-score font-semibold text-slate-900 dark:text-sky-50 print:border-black">
                      {r.tScore !== null ? r.tScore : '—'}
                    </td>
                    <td className="border-r border-sky-100 dark:border-cyan-950/50 px-2 py-2.5 text-center font-score font-semibold text-slate-900 dark:text-sky-50 print:border-black">
                      {r.kScore !== null ? r.kScore : '—'}
                    </td>
                    <td className="border-r border-sky-100 dark:border-cyan-950/50 px-2 py-2.5 text-center font-score font-bold text-sky-700 dark:text-cyan-300 print:border-black print:text-black">
                      {r.khotRapor !== null ? r.khotRapor : '—'}
                    </td>
                    <td className="border-r border-sky-100 dark:border-cyan-950/50 px-2 py-2.5 text-center font-score font-bold text-teal-700 dark:text-teal-300 print:border-black print:text-black">
                      {r.gemarRapor !== null ? r.gemarRapor : '—'}
                    </td>
                    <td className="border-r border-sky-100 dark:border-cyan-950/50 px-2 py-2.5 text-center font-score font-semibold text-slate-800 dark:text-sky-100 print:border-black">
                      {r.ghoribVal}
                    </td>
                    <td className="border-r border-sky-100 dark:border-cyan-950/50 px-2 py-2.5 text-center font-score font-semibold text-slate-800 dark:text-sky-100 print:border-black">
                      {r.tajwidVal}
                    </td>
                    <td className="border-r border-sky-100 dark:border-cyan-950/50 px-3 py-2.5 text-slate-700 dark:text-sky-100 leading-snug print:border-black print:text-black">
                      {r.bacaanNote || <span className="text-slate-400 italic">—</span>}
                    </td>
                    <td className="border-r border-sky-100 dark:border-cyan-950/50 px-3 py-2.5 text-slate-700 dark:text-sky-100 leading-snug print:border-black print:text-black">
                      {r.hafalanNote || <span className="text-slate-400 italic">—</span>}
                    </td>
                    <td className="no-print px-2 py-2 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          to={`/grading?student=${r.student.id}`}
                          title="Input / Edit Nilai"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-sky-50/90 dark:bg-slate-900 text-sky-700 dark:text-cyan-300 hover:bg-sky-100"
                        >
                          <ClipboardEdit className="h-3.5 w-3.5" />
                        </Link>
                        <Link
                          to={`/rapor?student=${r.student.id}`}
                          title="Lihat Rapor"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-teal-200/80 dark:border-teal-800/50 bg-teal-50/90 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 hover:bg-teal-100"
                        >
                          <FileText className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
