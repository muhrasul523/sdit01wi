import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  ClipboardEdit,
  FileText,
  FolderKanban,
  Medal,
  Printer,
  Search,
  Trophy,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  calculateKhotSummary,
  calculateOverallAssessment,
  findStudentAssessment,
  formatPersonName,
  getPredicate,
  hasArabicChars,
  resolveSyncedAspekScores,
} from '../utils/formatters';
import { OnOffLabelToggle, SegmentedRadio } from '../components/ui/Toggles';

type RankMetric = 'overall' | 'tilawah' | 'tahfidz' | 'khot';

export const RankingPage: React.FC = () => {
  const { db, currentUser, activeSemester } = useApp();
  const [classFilter, setClassFilter] = useState<string>('all');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [teacherFilter, setTeacherFilter] = useState<string>('all');
  const [metric, setMetric] = useState<RankMetric>('overall');
  const [showUngraded, setShowUngraded] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const isSuperadmin = currentUser?.role === 'superadmin';
  const studentNameMode = db.settings.nameCaseMode || 'CAPS';
  const teacherNameMode = db.settings.teacherNameCaseMode || 'PROPER';

  const guruList = useMemo(
    () => db.teachers.filter((t) => t.active && t.role !== 'superadmin'),
    [db.teachers]
  );

  const scopedGroups = useMemo(() => {
    const active = db.groups.filter((g) => g.active);
    if (!isSuperadmin) return active.filter((g) => g.teacherId === currentUser?.id);
    if (teacherFilter === 'all') return active;
    return active.filter((g) => g.teacherId === teacherFilter);
  }, [db.groups, isSuperadmin, currentUser?.id, teacherFilter]);

  const allScopedStudents = useMemo(() => {
    const allowedGroupIds = new Set(scopedGroups.map((g) => g.id));
    const active = db.students.filter((s) => s.active);
    if (!isSuperadmin) {
      return active.filter((s) => allowedGroupIds.has(s.groupId) || s.teacherId === currentUser?.id);
    }
    if (teacherFilter === 'all') return active;
    return active.filter((s) => allowedGroupIds.has(s.groupId) || s.teacherId === teacherFilter);
  }, [db.students, scopedGroups, isSuperadmin, currentUser?.id, teacherFilter]);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    allScopedStudents.forEach((s) => {
      const cls = s.className.trim();
      if (cls) set.add(cls);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [allScopedStudents]);

  const writingRubric = useMemo(
    () =>
      db.rubricItems.find(
        (r) =>
          r.category === 'aspek' &&
          (r.code === 'ASP_MENULIS' || r.name.toLowerCase().includes('menulis'))
      ),
    [db.rubricItems]
  );

  // Build ranked rows (filter by kelas & kelompok BEFORE computing ranks so rank #1..#N reflects the chosen scope)
  const rankedRows = useMemo(() => {
    const scoped = allScopedStudents.filter((st) => {
      if (classFilter !== 'all' && st.className.trim() !== classFilter) return false;
      if (groupFilter !== 'all' && st.groupId !== groupFilter) return false;
      return true;
    });

    const enriched = scoped.map((student) => {
      const assessment = findStudentAssessment(db.assessments, student.id, activeSemester);
      const summary = calculateOverallAssessment(assessment, db.rubricItems, db.predicateRules);
      const syncedAspek = assessment
        ? resolveSyncedAspekScores(assessment, db.rubricItems, db.predicateRules, db.settings.kkm)
        : [];
      const khotScore =
        assessment && writingRubric
          ? syncedAspek.find((s) => s.rubricId === writingRubric.id)?.score ?? 0
          : assessment
            ? calculateKhotSummary(assessment.khot, db.predicateRules).raporScore
            : 0;

      const isGraded = Boolean(assessment);
      const primaryScore = !isGraded
        ? -1
        : metric === 'tilawah'
          ? summary.tilawahAvg
          : metric === 'tahfidz'
            ? summary.tahfidzAvg
            : metric === 'khot'
              ? khotScore
              : summary.overallAvg;

      const primaryPredicate = isGraded
        ? getPredicate(primaryScore, db.predicateRules)
        : summary.predicate;

      const group = db.groups.find((g) => g.id === student.groupId);

      return {
        student,
        groupName: group?.name || student.halaqah || '—',
        assessment,
        summary,
        khotScore,
        isGraded,
        primaryScore,
        primaryPredicate,
      };
    });

    const filteredByGraded = showUngraded ? enriched : enriched.filter((e) => e.isGraded);

    // Sort highest to lowest
    const sorted = [...filteredByGraded].sort((a, b) => {
      if (a.isGraded !== b.isGraded) return a.isGraded ? -1 : 1;
      if (b.primaryScore !== a.primaryScore) return b.primaryScore - a.primaryScore;
      if (b.summary.overallAvg !== a.summary.overallAvg) {
        return b.summary.overallAvg - a.summary.overallAvg;
      }
      if (b.summary.tilawahAvg !== a.summary.tilawahAvg) {
        return b.summary.tilawahAvg - a.summary.tilawahAvg;
      }
      if (b.summary.tahfidzAvg !== a.summary.tahfidzAvg) {
        return b.summary.tahfidzAvg - a.summary.tahfidzAvg;
      }
      return a.student.name.localeCompare(b.student.name, 'id');
    });

    // Standard competition ranking (1, 1, 3) on primaryScore rounded to 1 decimal
    let prevScoreKey: string | null = null;
    let currentRank = 0;
    return sorted.map((row, index) => {
      if (!row.isGraded) {
        return { ...row, rank: null as number | null };
      }
      const key = row.primaryScore.toFixed(1);
      if (key !== prevScoreKey) {
        currentRank = index + 1;
        prevScoreKey = key;
      }
      return { ...row, rank: currentRank };
    });
  }, [
    allScopedStudents,
    classFilter,
    groupFilter,
    db.assessments,
    activeSemester,
    db.rubricItems,
    db.predicateRules,
    db.settings.kkm,
    db.groups,
    writingRubric,
    metric,
    showUngraded,
  ]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleRows = useMemo(() => {
    if (!normalizedQuery) return rankedRows;
    return rankedRows.filter(
      (r) =>
        r.student.name.toLowerCase().includes(normalizedQuery) ||
        r.student.nis.toLowerCase().includes(normalizedQuery) ||
        r.student.className.toLowerCase().includes(normalizedQuery) ||
        r.groupName.toLowerCase().includes(normalizedQuery)
    );
  }, [rankedRows, normalizedQuery]);

  const podiumRows = useMemo(
    () => rankedRows.filter((r) => r.isGraded).slice(0, 3),
    [rankedRows]
  );

  const metricLabel =
    metric === 'tilawah'
      ? 'Nilai Tilawah'
      : metric === 'tahfidz'
        ? 'Nilai Tahfidz'
        : metric === 'khot'
          ? 'Nilai Khot / Menulis'
          : 'Nilai Akhir BTHQ';

  const activeScopeSubtitle = [
    classFilter === 'all' ? 'Semua Kelas' : `Kelas ${classFilter}`,
    groupFilter === 'all'
      ? 'Semua Kelompok'
      : scopedGroups.find((g) => g.id === groupFilter)?.name || 'Kelompok',
  ].join(' · ');

  const rankBadgeClass = (rank: number | null): string => {
    if (rank === 1)
      return 'bg-gradient-to-br from-amber-400 to-yellow-500 text-amber-950 shadow-sm ring-2 ring-amber-300/70';
    if (rank === 2)
      return 'bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-600 dark:to-slate-500 text-slate-900 dark:text-white shadow-sm ring-2 ring-slate-300/60';
    if (rank === 3)
      return 'bg-gradient-to-br from-orange-300 to-amber-500 text-orange-950 shadow-sm ring-2 ring-orange-300/60';
    return 'bg-sky-100/80 dark:bg-slate-800 text-slate-700 dark:text-sky-200 border border-sky-200/70 dark:border-cyan-900/50';
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-sky-50 flex items-center gap-2.5">
            <Trophy className="h-7 w-7 text-amber-500 shrink-0" />
            <span>Peringkat Siswa BTHQ</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-sky-200/80">
            Urutan siswa dari nilai tertinggi ke terendah ({metricLabel}) · {activeScopeSubtitle} ·
            Semester {activeSemester} {db.settings.academicYear}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            disabled={visibleRows.length === 0}
            className="prism-cta inline-flex items-center gap-2 h-10 rounded-xl px-4 text-xs font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            <span>Cetak Peringkat</span>
          </button>
        </div>
      </div>

      {/* Filter & Metric Bar */}
      <section className="no-print prism-glass rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          {/* Filter Kelas */}
          <div className={isSuperadmin ? 'lg:col-span-3' : 'lg:col-span-4'}>
            <label
              htmlFor="rank-class-filter"
              className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5"
            >
              Filter Kelas
            </label>
            <select
              id="rank-class-filter"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-semibold text-slate-900 dark:text-sky-50"
            >
              <option value="all">Semua Kelas ({classOptions.length})</option>
              {classOptions.map((cls) => (
                <option key={cls} value={cls}>
                  Kelas {cls}
                </option>
              ))}
            </select>
          </div>

          {/* Filter Kelompok */}
          <div className={isSuperadmin ? 'lg:col-span-3' : 'lg:col-span-4'}>
            <label
              htmlFor="rank-group-filter"
              className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5"
            >
              Filter Kelompok
            </label>
            <select
              id="rank-group-filter"
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-semibold text-slate-900 dark:text-sky-50"
            >
              <option value="all">Semua Kelompok ({scopedGroups.length})</option>
              {scopedGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          {/* Filter Guru (Superadmin only) */}
          {isSuperadmin && (
            <div className="lg:col-span-3">
              <label
                htmlFor="rank-teacher-filter"
                className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5"
              >
                Filter Guru
              </label>
              <select
                id="rank-teacher-filter"
                value={teacherFilter}
                onChange={(e) => {
                  setTeacherFilter(e.target.value);
                  setGroupFilter('all');
                }}
                className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-semibold text-slate-900 dark:text-sky-50"
              >
                <option value="all">Semua Guru ({guruList.length})</option>
                {guruList.map((g) => (
                  <option key={g.id} value={g.id}>
                    {formatPersonName(g.name, teacherNameMode)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Pencarian */}
          <div className={isSuperadmin ? 'lg:col-span-3' : 'lg:col-span-4'}>
            <label
              htmlFor="rank-search"
              className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5"
            >
              Cari Siswa
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                id="rank-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nama / NIS…"
                className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 pl-10 pr-3 text-sm text-slate-900 dark:text-sky-50"
              />
            </div>
          </div>
        </div>

        {/* Ranking Basis & Ungraded Toggle */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-sky-200/60 dark:border-cyan-900/50">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-sky-200/85 shrink-0">
              Urutkan berdasarkan:
            </span>
            <SegmentedRadio<RankMetric>
              value={metric}
              onChange={setMetric}
              ariaLabel="Dasar pengurutan peringkat"
              options={[
                { value: 'overall', label: 'Nilai Akhir' },
                { value: 'tilawah', label: 'Tilawah' },
                { value: 'tahfidz', label: 'Tahfidz' },
                { value: 'khot', label: 'Khot' },
              ]}
            />
          </div>

          <div className="flex items-center gap-2.5 self-start md:self-auto">
            <span className="text-xs font-medium text-slate-600 dark:text-sky-200/85">
              Tampilkan belum dinilai
            </span>
            <OnOffLabelToggle
              checked={showUngraded}
              onChange={setShowUngraded}
              ariaLabel="Tampilkan siswa yang belum dinilai di daftar peringkat"
            />
          </div>
        </div>
      </section>

      {/* Top 3 Podium Cards */}
      {podiumRows.length > 0 && !normalizedQuery && (
        <section
          key={`podium-${metric}-${classFilter}-${groupFilter}`}
          className="grid grid-cols-1 md:grid-cols-3 gap-3.5 animate-tab-enter"
          aria-label="3 Besar Nilai Tertinggi"
        >
          {podiumRows.map((row, idx) => {
            const rankNum = row.rank || idx + 1;
            const accent =
              rankNum === 1
                ? 'border-amber-300/90 dark:border-amber-600/60 bg-gradient-to-br from-amber-50/90 via-white/90 to-yellow-50/80 dark:from-amber-950/40 dark:via-slate-900/85 dark:to-slate-950/80'
                : rankNum === 2
                  ? 'border-sky-300/80 dark:border-sky-700/60 bg-gradient-to-br from-sky-50/90 via-white/90 to-slate-50/80 dark:from-sky-950/35 dark:via-slate-900/85 dark:to-slate-950/80'
                  : 'border-teal-300/80 dark:border-teal-700/60 bg-gradient-to-br from-teal-50/90 via-white/90 to-orange-50/60 dark:from-teal-950/35 dark:via-slate-900/85 dark:to-slate-950/80';
            return (
              <div
                key={row.student.id}
                className={`rounded-2xl border p-4 sm:p-5 shadow-sm transition-all ${accent}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`font-score inline-flex items-center justify-center h-10 w-10 rounded-xl font-extrabold text-sm shrink-0 ${rankBadgeClass(
                        rankNum
                      )}`}
                    >
                      #{rankNum}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-sky-300/80 flex items-center gap-1">
                        <Medal className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                        <span>Peringkat {rankNum}</span>
                      </p>
                      <p className="text-sm font-extrabold text-slate-900 dark:text-sky-50 truncate">
                        {formatPersonName(row.student.name, studentNameMode)}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-score text-2xl font-extrabold text-sky-800 dark:text-cyan-300 leading-none">
                      {row.primaryScore.toFixed(1)}
                    </p>
                    <p className="text-[11px] font-bold text-slate-600 dark:text-sky-200 mt-1">
                      {row.primaryPredicate.letter}
                      {row.primaryPredicate.arabicLabel ? (
                        <span
                          className={`ml-1 ${
                            hasArabicChars(row.primaryPredicate.arabicLabel)
                              ? 'font-arabic text-sm'
                              : ''
                          }`}
                        >
                          ({row.primaryPredicate.arabicLabel})
                        </span>
                      ) : null}
                    </p>
                  </div>
                </div>
                <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span className="truncate">
                    Kelas <strong>{row.student.className}</strong> · {row.groupName}
                  </span>
                  <span className="font-semibold text-sky-700 dark:text-cyan-300 shrink-0 ml-2">
                    {row.assessment?.tilawahLevel || '—'}
                  </span>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Full Ranked Table */}
      <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
          <div className="inline-flex items-center gap-2">
            <Award className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-sky-50">
              Daftar Peringkat Lengkap ({visibleRows.length} siswa)
            </h2>
          </div>
          <span className="text-xs font-semibold text-slate-500 dark:text-sky-300/80">
            Urutan: Tertinggi → Terendah
          </span>
        </div>

        {visibleRows.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <p className="text-base font-bold text-slate-800 dark:text-sky-50">
              Belum ada data nilai siswa untuk ditampilkan peringkatnya.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Pastikan siswa sudah diinput nilainya pada Semester {activeSemester}, atau ubah filter Kelas / Kelompok di atas.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <Link
                to="/grading"
                className="prism-cta inline-flex items-center gap-2 h-10 rounded-xl px-5 text-xs font-semibold text-white"
              >
                <ClipboardEdit className="h-4 w-4" />
                <span>Input Nilai Siswa</span>
              </Link>
              <Link
                to="/people"
                className="inline-flex items-center gap-2 h-10 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/85 dark:bg-slate-900/75 px-4 text-xs font-semibold text-slate-700 dark:text-sky-100"
              >
                <FolderKanban className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
                <span>Kelompok &amp; Siswa</span>
              </Link>
            </div>
          </div>
        ) : (
          <div
            key={`rank-table-${metric}-${classFilter}-${groupFilter}-${showUngraded}`}
            className="overflow-x-auto animate-tab-enter"
          >
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                  <th className="py-3 pr-3 w-16 text-center">Rank</th>
                  <th className="py-3 px-3">Siswa</th>
                  <th className="py-3 px-3">Kelas</th>
                  <th className="py-3 px-3">Kelompok</th>
                  <th className="py-3 px-3">Jenjang</th>
                  <th className="py-3 px-2.5 text-right">Tilawah</th>
                  <th className="py-3 px-2.5 text-right">Tahfidz</th>
                  <th className="py-3 px-2.5 text-right">Khot</th>
                  <th className="py-3 px-3 text-right">Nilai Akhir</th>
                  <th className="py-3 px-3 text-center">Predikat</th>
                  <th className="no-print py-3 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
                {visibleRows.map((row) => (
                  <tr
                    key={row.student.id}
                    className="hover:bg-sky-50/70 dark:hover:bg-sky-950/35 transition-colors"
                  >
                    <td className="py-3 pr-3 text-center">
                      {row.rank !== null ? (
                        <span
                          className={`font-score inline-flex items-center justify-center h-8 min-w-[34px] px-2 rounded-lg text-xs font-extrabold ${rankBadgeClass(
                            row.rank
                          )}`}
                        >
                          #{row.rank}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-bold text-slate-900 dark:text-sky-50">
                        {formatPersonName(row.student.name, studentNameMode)}
                      </p>
                      <p className="font-score text-[11px] text-slate-500 dark:text-slate-400">
                        {row.student.nis}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-xs font-bold text-sky-800 dark:text-cyan-300 whitespace-nowrap">
                      {row.student.className}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-700 dark:text-sky-200 whitespace-nowrap">
                      {row.groupName}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 dark:text-sky-200/85 whitespace-nowrap">
                      {row.assessment?.tilawahLevel || '—'}
                    </td>
                    <td
                      className={`py-3 px-2.5 text-right font-score ${
                        metric === 'tilawah'
                          ? 'font-extrabold text-sky-700 dark:text-cyan-300'
                          : 'text-slate-700 dark:text-sky-100'
                      }`}
                    >
                      {row.isGraded ? row.summary.tilawahAvg.toFixed(1) : '—'}
                    </td>
                    <td
                      className={`py-3 px-2.5 text-right font-score ${
                        metric === 'tahfidz'
                          ? 'font-extrabold text-sky-700 dark:text-cyan-300'
                          : 'text-slate-700 dark:text-sky-100'
                      }`}
                    >
                      {row.isGraded ? row.summary.tahfidzAvg.toFixed(1) : '—'}
                    </td>
                    <td
                      className={`py-3 px-2.5 text-right font-score ${
                        metric === 'khot'
                          ? 'font-extrabold text-sky-700 dark:text-cyan-300'
                          : 'text-slate-700 dark:text-sky-100'
                      }`}
                    >
                      {row.isGraded ? row.khotScore.toFixed(0) : '—'}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-score whitespace-nowrap ${
                        metric === 'overall'
                          ? 'font-extrabold text-slate-900 dark:text-sky-50 text-base'
                          : 'font-bold text-slate-800 dark:text-sky-100'
                      }`}
                    >
                      {row.isGraded ? row.summary.overallAvg.toFixed(1) : '—'}
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      {row.isGraded ? (
                        <div className="inline-flex items-center gap-1.5">
                          <span className="font-score font-bold text-xs text-sky-800 dark:text-cyan-200">
                            {row.primaryPredicate.letter}
                          </span>
                          {row.primaryPredicate.arabicLabel && (
                            <span
                              className={`text-slate-600 dark:text-sky-200/85 ${
                                hasArabicChars(row.primaryPredicate.arabicLabel)
                                  ? 'font-arabic text-base font-bold'
                                  : 'text-xs'
                              }`}
                            >
                              {row.primaryPredicate.arabicLabel}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Belum dinilai</span>
                      )}
                    </td>
                    <td className="no-print py-3 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/grading?student=${row.student.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/80 dark:bg-slate-900/70 px-2.5 py-1.5 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-50 dark:hover:bg-sky-900/60"
                        >
                          <ClipboardEdit className="h-3.5 w-3.5" />
                          <span>Nilai</span>
                        </Link>
                        <Link
                          to={`/rapor?student=${row.student.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-sky-600/12 dark:bg-cyan-500/15 px-2.5 py-1.5 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-600/20"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>Rapor</span>
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
