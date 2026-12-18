import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BookOpenCheck,
  CheckCircle2,
  ClipboardEdit,
  FileText,
  FolderKanban,
  GraduationCap,
  Layers,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  calculateOverallAssessment,
  findStudentAssessment,
  formatPersonName,
  getPredicate,
  hasArabicChars,
} from '../utils/formatters';

type RecapTableTab = 'groups' | 'classes';

export const DashboardPage: React.FC = () => {
  const { db, currentUser, activeSemester } = useApp();
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [recapTab, setRecapTab] = useState<RecapTableTab>('groups');

  const isSuperadmin = currentUser?.role === 'superadmin';
  const teacherNameMode = db.settings.teacherNameCaseMode || 'PROPER';
  const maxScore = db.settings.tilawahBenchmark || 95;

  const activeTeachersCount = useMemo(
    () => db.teachers.filter((t) => t.active && t.role !== 'superadmin').length,
    [db.teachers]
  );

  const scopedGroups = useMemo(() => {
    const active = db.groups.filter((g) => g.active);
    if (isSuperadmin) return active;
    return active.filter((g) => g.teacherId === currentUser?.id);
  }, [db.groups, isSuperadmin, currentUser?.id]);

  const allScopedStudents = useMemo(() => {
    const allowedGroupIds = new Set(scopedGroups.map((g) => g.id));
    const active = db.students.filter((s) => s.active);
    if (isSuperadmin) return active;
    return active.filter((s) => allowedGroupIds.has(s.groupId) || s.teacherId === currentUser?.id);
  }, [db.students, scopedGroups, isSuperadmin, currentUser?.id]);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    allScopedStudents.forEach((s) => {
      const cls = s.className.trim();
      if (cls) set.add(cls);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [allScopedStudents]);

  const filteredStudents = useMemo(() => {
    return allScopedStudents.filter((s) => {
      if (groupFilter !== 'all' && s.groupId !== groupFilter) return false;
      if (classFilter !== 'all' && s.className.trim() !== classFilter) return false;
      return true;
    });
  }, [allScopedStudents, groupFilter, classFilter]);

  const evaluated = useMemo(() => {
    return filteredStudents.map((student) => {
      const assessment = findStudentAssessment(db.assessments, student.id, activeSemester);
      const summary = calculateOverallAssessment(assessment, db.rubricItems, db.predicateRules);
      const isGraded = Boolean(assessment);
      const isTuntas = isGraded && summary.overallAvg >= db.settings.kkm;
      return {
        student,
        assessment,
        summary,
        isGraded,
        isTuntas,
      };
    });
  }, [filteredStudents, db.assessments, activeSemester, db.rubricItems, db.predicateRules, db.settings.kkm]);

  const stats = useMemo(() => {
    const totalStudents = evaluated.length;
    const maleCount = evaluated.filter((e) => e.student.gender === 'L').length;
    const femaleCount = evaluated.filter((e) => e.student.gender === 'P').length;
    const graded = evaluated.filter((e) => e.isGraded);
    const ungradedCount = totalStudents - graded.length;
    const tuntasCount = graded.filter((e) => e.isTuntas).length;
    const bimbinganCount = graded.length - tuntasCount;

    const avgOverall =
      graded.length > 0
        ? Math.round((graded.reduce((a, b) => a + b.summary.overallAvg, 0) / graded.length) * 10) / 10
        : 0;
    const avgTilawah =
      graded.length > 0
        ? Math.round((graded.reduce((a, b) => a + b.summary.tilawahAvg, 0) / graded.length) * 10) / 10
        : 0;
    const avgTahfidz =
      graded.length > 0
        ? Math.round((graded.reduce((a, b) => a + b.summary.tahfidzAvg, 0) / graded.length) * 10) / 10
        : 0;
    const avgAspek =
      graded.length > 0
        ? Math.round((graded.reduce((a, b) => a + b.summary.aspekAvg, 0) / graded.length) * 10) / 10
        : 0;

    const gradedPct = totalStudents > 0 ? Math.round((graded.length / totalStudents) * 100) : 0;
    const tuntasPct = graded.length > 0 ? Math.round((tuntasCount / graded.length) * 100) : 0;

    const distinctClasses = new Set(
      evaluated.map((e) => e.student.className.trim()).filter(Boolean)
    ).size;

    const distinctGroups = new Set(
      evaluated.map((e) => e.student.groupId).filter(Boolean)
    ).size;

    return {
      totalStudents,
      maleCount,
      femaleCount,
      gradedCount: graded.length,
      ungradedCount,
      tuntasCount,
      bimbinganCount,
      avgOverall,
      avgTilawah,
      avgTahfidz,
      avgAspek,
      gradedPct,
      tuntasPct,
      distinctClasses,
      distinctGroups,
    };
  }, [evaluated]);

  // Distribusi Predikat & Huruf (A / ممتاز, B+ / جيد جدا, B / جيد, C / مقبول, D / Belum Tuntas)
  const predicateDistribution = useMemo(() => {
    const sortedRules = [...db.predicateRules].sort((a, b) => b.minScore - a.minScore);
    const graded = evaluated.filter((e) => e.isGraded);
    return sortedRules.map((rule) => {
      const count = graded.filter((e) => e.summary.predicate.id === rule.id).length;
      const pct = graded.length > 0 ? Math.round((count / graded.length) * 100) : 0;
      return {
        rule,
        count,
        pct,
      };
    });
  }, [db.predicateRules, evaluated]);

  // Sebaran Jenjang Bacaan (Wafa / Dirosa Anak)
  const levelDistribution = useMemo(() => {
    const counts = new Map<string, number>();
    let gradedWithLevel = 0;
    evaluated.forEach((e) => {
      if (!e.isGraded) return;
      const lvl = e.assessment?.tilawahLevel?.trim() || 'Belum Diisi';
      counts.set(lvl, (counts.get(lvl) || 0) + 1);
      gradedWithLevel += 1;
    });
    return Array.from(counts.entries())
      .map(([level, count]) => ({
        level,
        count,
        pct: gradedWithLevel > 0 ? Math.round((count / gradedWithLevel) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count || a.level.localeCompare(b.level, 'id'));
  }, [evaluated]);

  // Rekap Agregat per Kelompok (Tanpa Rincian Nama Siswa)
  const groupRecaps = useMemo(() => {
    return scopedGroups
      .filter((g) => groupFilter === 'all' || g.id === groupFilter)
      .map((grp) => {
        const items = evaluated.filter((e) => e.student.groupId === grp.id);
        const graded = items.filter((i) => i.isGraded);
        const tuntas = graded.filter((i) => i.isTuntas).length;
        const avgTilawah =
          graded.length > 0
            ? Math.round((graded.reduce((a, b) => a + b.summary.tilawahAvg, 0) / graded.length) * 10) / 10
            : 0;
        const avgTahfidz =
          graded.length > 0
            ? Math.round((graded.reduce((a, b) => a + b.summary.tahfidzAvg, 0) / graded.length) * 10) / 10
            : 0;
        const avgOverall =
          graded.length > 0
            ? Math.round((graded.reduce((a, b) => a + b.summary.overallAvg, 0) / graded.length) * 10) / 10
            : 0;
        const classes = Array.from(
          new Set(items.map((i) => i.student.className.trim()).filter(Boolean))
        ).sort((a, b) => a.localeCompare(b, 'id'));
        const pred = graded.length > 0 ? getPredicate(avgOverall, db.predicateRules) : null;
        const teacher = db.teachers.find((t) => t.id === grp.teacherId);
        return {
          group: grp,
          teacherName: teacher ? formatPersonName(teacher.name, teacherNameMode) : '—',
          classesText: classes.length > 0 ? classes.join(', ') : '—',
          total: items.length,
          gradedCount: graded.length,
          tuntasCount: tuntas,
          avgTilawah,
          avgTahfidz,
          avgOverall,
          pred,
        };
      });
  }, [scopedGroups, groupFilter, evaluated, db.predicateRules, db.teachers, teacherNameMode]);

  // Rekap Agregat per Kelas (Tanpa Rincian Nama Siswa)
  const classRecaps = useMemo(() => {
    const classNames = Array.from(
      new Set(evaluated.map((e) => e.student.className.trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, 'id'));

    return classNames.map((cls) => {
      const items = evaluated.filter((e) => e.student.className.trim() === cls);
      const male = items.filter((i) => i.student.gender === 'L').length;
      const female = items.filter((i) => i.student.gender === 'P').length;
      const graded = items.filter((i) => i.isGraded);
      const tuntas = graded.filter((i) => i.isTuntas).length;
      const avgOverall =
        graded.length > 0
          ? Math.round((graded.reduce((a, b) => a + b.summary.overallAvg, 0) / graded.length) * 10) / 10
          : 0;
      const countA = graded.filter((i) => i.summary.predicate.letter === 'A').length;
      const countBPlus = graded.filter((i) => i.summary.predicate.letter === 'B+').length;
      const countB = graded.filter((i) => i.summary.predicate.letter === 'B').length;
      const countCD = graded.length - countA - countBPlus - countB;
      const pred = graded.length > 0 ? getPredicate(avgOverall, db.predicateRules) : null;
      return {
        className: cls,
        total: items.length,
        male,
        female,
        gradedCount: graded.length,
        tuntasCount: tuntas,
        countA,
        countBPlus,
        countB,
        countCD,
        avgOverall,
        pred,
      };
    });
  }, [evaluated, db.predicateRules]);

  const predicateBarColor = (letter: string): string => {
    if (letter === 'A') return 'bg-emerald-500';
    if (letter === 'B+') return 'bg-sky-500';
    if (letter === 'B') return 'bg-cyan-500';
    if (letter === 'C') return 'bg-amber-500';
    return 'bg-rose-500';
  };

  const predicateBadgeColor = (letter: string): string => {
    if (letter === 'A')
      return 'bg-emerald-100/90 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300/70 dark:border-emerald-800/60';
    if (letter === 'B+')
      return 'bg-sky-100/90 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border-sky-300/70 dark:border-sky-800/60';
    if (letter === 'B')
      return 'bg-cyan-100/90 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-300 border-cyan-300/70 dark:border-cyan-800/60';
    if (letter === 'C')
      return 'bg-amber-100/90 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300/70 dark:border-amber-800/60';
    return 'bg-rose-100/90 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-300/70 dark:border-rose-800/60';
  };

  return (
    <div className="space-y-5">
      {/* Intro Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-sky-50">
            Beranda Rekap BTHQ
          </h1>
          <p className="text-sm text-slate-600 dark:text-sky-200/80">
            {!isSuperadmin && currentUser?.name
              ? `Pengajar: ${formatPersonName(currentUser.name, teacherNameMode)} · `
              : ''}
            {db.settings.schoolName} · Semester {activeSemester} {db.settings.academicYear} · KKM{' '}
            <span className="font-score font-semibold">{db.settings.kkm}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/grading"
            className="inline-flex items-center gap-1.5 h-10 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/85 dark:bg-slate-900/75 px-3.5 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <ClipboardEdit className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
            <span>Input Nilai</span>
          </Link>
          <Link
            to="/ranking"
            className="inline-flex items-center gap-1.5 h-10 rounded-xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/90 dark:bg-amber-950/45 px-3.5 text-xs font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100/80 transition-colors whitespace-nowrap"
          >
            <Trophy className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <span>Peringkat</span>
          </Link>
          <Link
            to="/rapor"
            className="prism-cta inline-flex items-center gap-1.5 h-10 rounded-xl px-4 text-xs font-semibold text-white whitespace-nowrap"
          >
            <FileText className="h-4 w-4" />
            <span>Lihat Rapor</span>
          </Link>
        </div>
      </div>

      {/* Filter Rekap (Kelompok & Kelas) */}
      {(scopedGroups.length > 0 || classOptions.length > 0) && (
        <section className="prism-glass rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs font-semibold text-slate-600 dark:text-sky-200/85">
            Filter Ringkasan Rekap:
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:w-auto sm:min-w-[380px]">
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              aria-label="Filter rekap berdasarkan kelompok"
              className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-xs font-semibold text-slate-800 dark:text-sky-100"
            >
              <option value="all">Semua Kelompok ({scopedGroups.length})</option>
              {scopedGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>

            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              aria-label="Filter rekap berdasarkan kelas"
              className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-xs font-semibold text-slate-800 dark:text-sky-100"
            >
              <option value="all">Semua Kelas ({classOptions.length})</option>
              {classOptions.map((cls) => (
                <option key={cls} value={cls}>
                  Kelas {cls}
                </option>
              ))}
            </select>
          </div>
        </section>
      )}

      {/* KPI Strip: Rekap Jumlah Utama */}
      <section
        className={`grid grid-cols-2 sm:grid-cols-3 ${
          isSuperadmin ? 'xl:grid-cols-6' : 'xl:grid-cols-5'
        } gap-3.5`}
        aria-label="Ringkasan Statistik Utama"
      >
        {isSuperadmin && (
          <div className="prism-glass rounded-2xl p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-sky-300/80">
              <span>Jumlah Guru</span>
              <UserCheck className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
            </div>
            <p className="font-score text-2xl sm:text-3xl font-bold text-slate-900 dark:text-sky-50">
              {activeTeachersCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Pengajar aktif</p>
          </div>
        )}

        <div className="prism-glass rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-sky-300/80">
            <span>Kelompok</span>
            <FolderKanban className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
          </div>
          <p className="font-score text-2xl sm:text-3xl font-bold text-slate-900 dark:text-sky-50">
            {groupFilter === 'all' && classFilter === 'all'
              ? scopedGroups.length
              : stats.distinctGroups}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Halaqah aktif</p>
        </div>

        <div className="prism-glass rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-sky-300/80">
            <span>Jumlah Kelas</span>
            <GraduationCap className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="font-score text-2xl sm:text-3xl font-bold text-slate-900 dark:text-sky-50">
            {stats.distinctClasses}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Sebaran kelas siswa</p>
        </div>

        <div className="prism-glass rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-sky-300/80">
            <span>Jumlah Siswa</span>
            <Users className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
          </div>
          <p className="font-score text-2xl sm:text-3xl font-bold text-slate-900 dark:text-sky-50">
            {stats.totalStudents}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-score">
            L: {stats.maleCount} · P: {stats.femaleCount}
          </p>
        </div>

        <div className="prism-glass rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-sky-300/80">
            <span>Sudah Dinilai</span>
            <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          </div>
          <p className="font-score text-2xl sm:text-3xl font-bold text-sky-700 dark:text-cyan-300">
            {stats.gradedCount}
            <span className="text-base font-semibold text-slate-400">/{stats.totalStudents}</span>
          </p>
          <div className="space-y-1">
            <div className="h-1.5 w-full rounded-full bg-sky-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-sky-500 transition-all duration-500"
                style={{ width: `${stats.gradedPct}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-score">
              {stats.gradedPct}% selesai · {stats.ungradedCount} belum
            </p>
          </div>
        </div>

        <div className="prism-glass rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-sky-300/80">
            <span>Rata-rata &amp; KKM</span>
            <Award className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="font-score text-2xl sm:text-3xl font-bold text-teal-700 dark:text-teal-300">
            {stats.avgOverall.toFixed(1)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-score">
            Tuntas KKM: {stats.tuntasPct}% ({stats.tuntasCount})
          </p>
        </div>
      </section>

      {/* Row 2: Distribusi Predikat/Huruf + Sebaran Jenjang Bacaan & Komponen */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Distribusi Predikat & Huruf */}
        <div className="lg:col-span-7 prism-glass rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-sky-50">
                Rekap Predikat &amp; Huruf Nilai Akhir
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Jumlah siswa per predikat (Mumtaz / A, Jayyid Jiddan / B+, B, C, D) pada Semester{' '}
                {activeSemester}.
              </p>
            </div>
            <span className="font-score text-xs font-bold text-sky-700 dark:text-cyan-300">
              {stats.gradedCount} siswa dinilai
            </span>
          </div>

          <div className="space-y-3">
            {predicateDistribution.map(({ rule, count, pct }) => (
              <div key={rule.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`font-score inline-flex items-center justify-center min-w-[34px] h-7 px-2 rounded-lg border font-bold text-xs ${predicateBadgeColor(
                        rule.letter
                      )}`}
                    >
                      {rule.letter}
                    </span>
                    <div className="min-w-0">
                      <span className="font-bold text-slate-800 dark:text-sky-100">
                        {rule.label}
                      </span>
                      {rule.arabicLabel && (
                        <span
                          className={`ml-2 text-sky-700 dark:text-cyan-300 font-bold ${
                            hasArabicChars(rule.arabicLabel) ? 'font-arabic text-base' : 'text-xs'
                          }`}
                        >
                          ({rule.arabicLabel})
                        </span>
                      )}
                      <span className="ml-2 font-score text-[11px] text-slate-400">
                        {rule.minScore}–{rule.maxScore}
                      </span>
                    </div>
                  </div>
                  <div className="font-score font-bold text-slate-900 dark:text-sky-50 whitespace-nowrap shrink-0">
                    {count} siswa <span className="text-slate-400 font-medium">({pct}%)</span>
                  </div>
                </div>
                <div className="h-2 w-full rounded-full bg-sky-100/90 dark:bg-slate-800/80 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${predicateBarColor(
                      rule.letter
                    )}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            ))}

            {stats.ungradedCount > 0 && (
              <div className="pt-2 border-t border-sky-200/50 dark:border-cyan-900/40 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Siswa belum diinput nilainya</span>
                <span className="font-score font-bold text-slate-700 dark:text-sky-200">
                  {stats.ungradedCount} siswa
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Rata-rata Komponen + Sebaran Jenjang Bacaan */}
        <div className="lg:col-span-5 space-y-4">
          {/* Rata-rata Komponen & Ketuntasan */}
          <div className="prism-glass rounded-2xl p-4 sm:p-5 space-y-3.5">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-sky-50 border-b border-sky-200/60 dark:border-cyan-900/50 pb-2.5">
              Rata-rata per Komponen (0–{maxScore})
            </h2>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-sky-200/70 dark:border-cyan-900/50 bg-white/75 dark:bg-slate-950/55 p-3 text-center">
                <p className="text-[11px] font-medium text-slate-500 dark:text-sky-300/80">
                  Tilawah
                </p>
                <p className="font-score text-xl font-bold text-sky-700 dark:text-cyan-300 mt-0.5">
                  {stats.avgTilawah.toFixed(1)}
                </p>
              </div>
              <div className="rounded-xl border border-sky-200/70 dark:border-cyan-900/50 bg-white/75 dark:bg-slate-950/55 p-3 text-center">
                <p className="text-[11px] font-medium text-slate-500 dark:text-sky-300/80">
                  Tahfidz
                </p>
                <p className="font-score text-xl font-bold text-teal-700 dark:text-teal-300 mt-0.5">
                  {stats.avgTahfidz.toFixed(1)}
                </p>
              </div>
              <div className="rounded-xl border border-sky-200/70 dark:border-cyan-900/50 bg-white/75 dark:bg-slate-950/55 p-3 text-center">
                <p className="text-[11px] font-medium text-slate-500 dark:text-sky-300/80">
                  Aspek
                </p>
                <p className="font-score text-xl font-bold text-indigo-700 dark:text-indigo-300 mt-0.5">
                  {stats.avgAspek.toFixed(1)}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div className="rounded-xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900/50 px-3 py-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                  Tuntas (≥{db.settings.kkm})
                </span>
                <span className="font-score font-bold text-emerald-900 dark:text-emerald-200">
                  {stats.tuntasCount}
                </span>
              </div>
              <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-900/50 px-3 py-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-amber-800 dark:text-amber-300">
                  Bimbingan (&lt;{db.settings.kkm})
                </span>
                <span className="font-score font-bold text-amber-900 dark:text-amber-200">
                  {stats.bimbinganCount}
                </span>
              </div>
            </div>
          </div>

          {/* Sebaran Jenjang Bacaan */}
          <div className="prism-glass rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-sky-200/60 dark:border-cyan-900/50 pb-2.5">
              <h2 className="inline-flex items-center gap-1.5 text-sm sm:text-base font-bold text-slate-900 dark:text-sky-50">
                <BookOpenCheck className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
                <span>Sebaran Jenjang Bacaan</span>
              </h2>
            </div>

            {levelDistribution.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
                Belum ada data jenjang bacaan pada semester ini.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[210px] overflow-y-auto pr-1">
                {levelDistribution.map((item) => (
                  <div key={item.level} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-sky-100">
                        {item.level}
                      </span>
                      <span className="font-score font-bold text-sky-700 dark:text-cyan-300">
                        {item.count} siswa ({item.pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-sky-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-500 to-teal-500 transition-all duration-500"
                        style={{ width: `${item.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Row 3: Tab Rekap per Kelompok & Rekap per Kelas (Agregat Saja, Tanpa Nama Siswa) */}
      <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-sky-100/80 dark:bg-slate-900/80 border border-sky-200/60 dark:border-cyan-900/50 self-start">
            <button
              type="button"
              onClick={() => setRecapTab('groups')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-all ${
                recapTab === 'groups'
                  ? 'bg-white dark:bg-sky-900/80 text-sky-800 dark:text-cyan-200 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-sky-100'
              }`}
            >
              <FolderKanban className="h-3.5 w-3.5" />
              <span>Rekap per Kelompok ({groupRecaps.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setRecapTab('classes')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-all ${
                recapTab === 'classes'
                  ? 'bg-white dark:bg-sky-900/80 text-sky-800 dark:text-cyan-200 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-sky-100'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Rekap per Kelas ({classRecaps.length})</span>
            </button>
          </div>

          <Link
            to="/ranking"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-cyan-300 hover:underline self-start sm:self-auto"
          >
            <Trophy className="h-3.5 w-3.5" />
            <span>Lihat Peringkat Nilai Siswa →</span>
          </Link>
        </div>

        {recapTab === 'groups' ? (
          <div key="recap-groups" className="animate-tab-enter">
            {groupRecaps.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-sm font-bold text-slate-800 dark:text-sky-50">
                  Belum ada kelompok yang terdaftar.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tambahkan kelompok terlebih dahulu di menu Kelompok &amp; Siswa.
                </p>
                <Link
                  to="/people"
                  className="prism-cta inline-flex items-center gap-2 h-10 rounded-xl px-5 text-xs font-semibold text-white"
                >
                  <FolderKanban className="h-4 w-4" />
                  <span>Kelola Kelompok &amp; Siswa</span>
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                      <th className="py-2.5 pr-4">Nama Kelompok</th>
                      {isSuperadmin && <th className="py-2.5 px-3">Guru Pembimbing</th>}
                      <th className="py-2.5 px-3">Sebaran Kelas</th>
                      <th className="py-2.5 px-3 text-right">Siswa</th>
                      <th className="py-2.5 px-3 text-right">Dinilai</th>
                      <th className="py-2.5 px-3 text-right">Tuntas</th>
                      <th className="py-2.5 px-3 text-right">Tilawah</th>
                      <th className="py-2.5 px-3 text-right">Tahfidz</th>
                      <th className="py-2.5 pl-3 text-right">Rata Akhir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
                    {groupRecaps.map((row) => (
                      <tr
                        key={row.group.id}
                        className="hover:bg-sky-50/60 dark:hover:bg-sky-950/35 transition-colors"
                      >
                        <td className="py-3 pr-4 font-bold text-slate-900 dark:text-sky-50 whitespace-nowrap">
                          {row.group.name}
                        </td>
                        {isSuperadmin && (
                          <td className="py-3 px-3 text-xs text-slate-600 dark:text-sky-200/85 whitespace-nowrap">
                            {row.teacherName}
                          </td>
                        )}
                        <td className="py-3 px-3 text-xs text-slate-600 dark:text-sky-200/85">
                          {row.classesText}
                        </td>
                        <td className="py-3 px-3 text-right font-score font-semibold text-slate-800 dark:text-sky-100">
                          {row.total}
                        </td>
                        <td className="py-3 px-3 text-right font-score text-sky-700 dark:text-cyan-300">
                          {row.gradedCount}/{row.total}
                        </td>
                        <td className="py-3 px-3 text-right font-score text-emerald-700 dark:text-emerald-300">
                          {row.tuntasCount}
                        </td>
                        <td className="py-3 px-3 text-right font-score text-slate-700 dark:text-sky-200">
                          {row.gradedCount > 0 ? row.avgTilawah.toFixed(1) : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-score text-slate-700 dark:text-sky-200">
                          {row.gradedCount > 0 ? row.avgTahfidz.toFixed(1) : '—'}
                        </td>
                        <td className="py-3 pl-3 text-right font-score font-bold text-slate-900 dark:text-sky-50 whitespace-nowrap">
                          {row.gradedCount > 0 && row.pred ? (
                            <>
                              {row.avgOverall.toFixed(1)}{' '}
                              <span className="text-sky-700 dark:text-cyan-300">
                                ({row.pred.letter})
                              </span>
                            </>
                          ) : (
                            <span className="text-xs font-normal text-slate-400">Belum</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div key="recap-classes" className="animate-tab-enter">
            {classRecaps.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm font-bold text-slate-800 dark:text-sky-50">
                  Belum ada data kelas siswa.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tambahkan siswa beserta kelasnya masing-masing di menu Kelompok &amp; Siswa.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                      <th className="py-2.5 pr-4">Kelas</th>
                      <th className="py-2.5 px-3 text-right">Siswa (L/P)</th>
                      <th className="py-2.5 px-3 text-right">Dinilai</th>
                      <th className="py-2.5 px-3 text-right">Tuntas</th>
                      <th className="py-2.5 px-3 text-right">A</th>
                      <th className="py-2.5 px-3 text-right">B+</th>
                      <th className="py-2.5 px-3 text-right">B</th>
                      <th className="py-2.5 px-3 text-right">C / D</th>
                      <th className="py-2.5 pl-3 text-right">Rata Akhir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
                    {classRecaps.map((row) => (
                      <tr
                        key={row.className}
                        className="hover:bg-sky-50/60 dark:hover:bg-sky-950/35 transition-colors"
                      >
                        <td className="py-3 pr-4 font-bold text-slate-900 dark:text-sky-50 whitespace-nowrap">
                          Kelas {row.className}
                        </td>
                        <td className="py-3 px-3 text-right font-score text-slate-800 dark:text-sky-100 whitespace-nowrap">
                          <span className="font-bold">{row.total}</span>{' '}
                          <span className="text-xs text-slate-400">
                            ({row.male}L/{row.female}P)
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-score text-sky-700 dark:text-cyan-300">
                          {row.gradedCount}/{row.total}
                        </td>
                        <td className="py-3 px-3 text-right font-score text-emerald-700 dark:text-emerald-300">
                          {row.tuntasCount}
                        </td>
                        <td className="py-3 px-3 text-right font-score font-bold text-emerald-700 dark:text-emerald-300">
                          {row.countA}
                        </td>
                        <td className="py-3 px-3 text-right font-score font-semibold text-sky-700 dark:text-sky-300">
                          {row.countBPlus}
                        </td>
                        <td className="py-3 px-3 text-right font-score text-cyan-700 dark:text-cyan-300">
                          {row.countB}
                        </td>
                        <td className="py-3 px-3 text-right font-score text-amber-700 dark:text-amber-300">
                          {row.countCD}
                        </td>
                        <td className="py-3 pl-3 text-right font-score font-bold text-slate-900 dark:text-sky-50 whitespace-nowrap">
                          {row.gradedCount > 0 && row.pred ? (
                            <>
                              {row.avgOverall.toFixed(1)}{' '}
                              <span className="text-sky-700 dark:text-cyan-300">
                                ({row.pred.letter})
                              </span>
                            </>
                          ) : (
                            <span className="text-xs font-normal text-slate-400">Belum</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
