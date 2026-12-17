import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardEdit,
  FileText,
  FolderKanban,
  Search,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { calculateOverallAssessment } from '../utils/formatters';
import { DotsElasticLoader } from '../components/ui/Loaders';

type StatusFilter = 'all' | 'tuntas' | 'bimbingan' | 'belum';

export const DashboardPage: React.FC = () => {
  const { db, currentUser } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [groupFilter, setGroupFilter] = useState<string>('all');

  useEffect(() => {
    setIsSearching(true);
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim().toLowerCase());
      setIsSearching(false);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const isSuperadmin = currentUser?.role === 'superadmin';

  const scopedGroups = useMemo(() => {
    const active = db.groups.filter((g) => g.active);
    if (isSuperadmin) return active;
    return active.filter((g) => g.teacherId === currentUser?.id);
  }, [db.groups, isSuperadmin, currentUser?.id]);

  const scopedStudents = useMemo(() => {
    const allowedGroupIds = new Set(scopedGroups.map((g) => g.id));
    const active = db.students.filter((s) => s.active);
    const list = isSuperadmin
      ? active
      : active.filter((s) => allowedGroupIds.has(s.groupId) || s.teacherId === currentUser?.id);
    if (groupFilter === 'all') return list;
    return list.filter((s) => s.groupId === groupFilter);
  }, [db.students, scopedGroups, isSuperadmin, currentUser?.id, groupFilter]);

  const rows = useMemo(() => {
    return scopedStudents.map((student) => {
      const assessment = db.assessments[student.id];
      const summary = calculateOverallAssessment(
        assessment,
        db.rubricItems,
        db.predicateRules
      );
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
  }, [scopedStudents, db.assessments, db.rubricItems, db.predicateRules, db.settings.kkm]);

  const kpi = useMemo(() => {
    const total = rows.length;
    const graded = rows.filter((r) => r.isGraded);
    const tuntas = graded.filter((r) => r.isTuntas).length;
    const avg =
      graded.length > 0
        ? Math.round(
            (graded.reduce((acc, r) => acc + r.summary.overallAvg, 0) / graded.length) * 10
          ) / 10
        : 0;
    const tuntasPct = graded.length > 0 ? Math.round((tuntas / graded.length) * 100) : 0;
    return { total, gradedCount: graded.length, avg, tuntasPct };
  }, [rows]);

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (statusFilter === 'tuntas' && !r.isTuntas) return false;
      if (statusFilter === 'bimbingan' && (!r.isGraded || r.isTuntas)) return false;
      if (statusFilter === 'belum' && r.isGraded) return false;
      if (!debouncedQuery) return true;
      return (
        r.student.name.toLowerCase().includes(debouncedQuery) ||
        r.student.nis.toLowerCase().includes(debouncedQuery) ||
        r.student.className.toLowerCase().includes(debouncedQuery) ||
        r.student.halaqah.toLowerCase().includes(debouncedQuery)
      );
    });
  }, [rows, statusFilter, debouncedQuery]);

  return (
    <div className="space-y-5">
      {/* Intro Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-sky-50">
            Ringkasan Penilaian BTHQ
          </h1>
          <p className="text-sm text-slate-600 dark:text-sky-200/80">
            {!isSuperadmin && currentUser?.name ? `Pengajar: ${currentUser.name} · ` : ''}
            {db.settings.schoolName} · Semester {db.settings.semester} {db.settings.academicYear} · KKM{' '}
            <span className="font-score font-semibold">{db.settings.kkm}</span>
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            to="/people"
            className="inline-flex items-center gap-2 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/80 dark:bg-slate-900/70 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <FolderKanban className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
            <span>{isSuperadmin ? 'Kelola Kelas & Siswa' : 'Kelompok & Siswa Saya'}</span>
          </Link>
          <Link
            to="/rapor"
            className="prism-cta inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap"
          >
            <FileText className="h-4 w-4" />
            <span>Lihat Rapor</span>
          </Link>
        </div>
      </div>

      {/* 4-Column Tabular KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4" aria-label="Ringkasan Angka">
        <div className="prism-glass rounded-2xl p-4 sm:p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-sky-300/80">Kelas / Kelompok</p>
          <p className="font-score text-2xl sm:text-3xl font-bold text-slate-900 dark:text-sky-50">
            {scopedGroups.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {kpi.total} siswa aktif
          </p>
        </div>

        <div className="prism-glass rounded-2xl p-4 sm:p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-sky-300/80">Sudah Dinilai</p>
          <p className="font-score text-2xl sm:text-3xl font-bold text-sky-700 dark:text-cyan-300">
            {kpi.gradedCount}/{kpi.total}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Mapel BTHQ · Semester {db.settings.semester}
          </p>
        </div>

        <div className="prism-glass rounded-2xl p-4 sm:p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-sky-300/80">Rata-rata Nilai</p>
          <p className="font-score text-2xl sm:text-3xl font-bold text-teal-700 dark:text-teal-300">
            {kpi.avg.toFixed(1)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Skala 0 – 100</p>
        </div>

        <div className="prism-glass rounded-2xl p-4 sm:p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-sky-300/80">Ketuntasan KKM</p>
          <p className="font-score text-2xl sm:text-3xl font-bold text-slate-900 dark:text-sky-50">
            {kpi.tuntasPct}%
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Batas KKM {db.settings.kkm}
          </p>
        </div>
      </section>

      {/* Student Progress Table */}
      <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 flex-1 items-center">
            <div className={`relative min-w-0 ${scopedGroups.length > 0 ? 'sm:col-span-7' : 'sm:col-span-12'}`}>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama siswa, NIS, atau kelompok…"
                className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/85 dark:bg-slate-950/70 pl-10 pr-4 text-sm text-slate-900 dark:text-sky-50 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>

            {scopedGroups.length > 0 && (
              <div className="sm:col-span-5 min-w-0">
                <select
                  value={groupFilter}
                  onChange={(e) => setGroupFilter(e.target.value)}
                  aria-label="Pilih kelas atau kelompok"
                  className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/85 dark:bg-slate-950/70 px-3 text-xs font-semibold text-slate-800 dark:text-sky-100"
                >
                  <option value="all">Semua Kelas / Kelompok</option>
                  {scopedGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.gradeLevel})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 h-11 rounded-xl bg-sky-100/70 dark:bg-slate-900/80 border border-sky-200/60 dark:border-cyan-900/50 overflow-x-auto">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'tuntas', label: 'Tuntas' },
                { id: 'bimbingan', label: 'Bimbingan' },
                { id: 'belum', label: 'Belum Dinilai' },
              ] as Array<{ id: StatusFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white dark:bg-sky-900/80 text-sky-800 dark:text-cyan-200 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-sky-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {isSearching ? (
          <div className="py-10 flex justify-center">
            <DotsElasticLoader label="Mencari data siswa…" />
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <p className="text-base font-bold text-slate-800 dark:text-sky-50">
              Belum ada data siswa.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Mulai dengan membuat Kelas / Kelompok terlebih dahulu, lalu tambahkan daftar siswa di dalamnya.
            </p>
            <Link
              to="/people"
              className="prism-cta inline-flex items-center gap-2 h-10 rounded-xl px-5 text-xs font-semibold text-white"
            >
              <FolderKanban className="h-4 w-4" />
              <span>Mulai Tambah Kelas &amp; Siswa</span>
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                  <th className="py-3 pr-4">Siswa</th>
                  <th className="py-3 px-3">Jenjang</th>
                  <th className="py-3 px-3 text-right">Tilawah</th>
                  <th className="py-3 px-3 text-right">Tahfidz</th>
                  <th className="py-3 px-3 text-right">Aspek</th>
                  <th className="py-3 px-3 text-right">Akhir</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
                {filteredRows.map(({ student, assessment, summary, isGraded, isTuntas }) => (
                  <tr
                    key={student.id}
                    className="hover:bg-sky-50/70 dark:hover:bg-sky-950/35 transition-colors"
                  >
                    <td className="py-3.5 pr-4">
                      <p className="font-semibold text-slate-900 dark:text-sky-50">
                        {student.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-score">{student.nis}</span> · Kelas {student.className} ·{' '}
                        {student.halaqah}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 text-xs font-medium text-slate-700 dark:text-sky-200 whitespace-nowrap">
                      {assessment?.tilawahLevel || '—'}
                    </td>
                    <td className="py-3.5 px-3 text-right font-score text-slate-700 dark:text-sky-100">
                      {isGraded ? summary.tilawahAvg.toFixed(1) : '—'}
                    </td>
                    <td className="py-3.5 px-3 text-right font-score text-slate-700 dark:text-sky-100">
                      {isGraded ? summary.tahfidzAvg.toFixed(1) : '—'}
                    </td>
                    <td className="py-3.5 px-3 text-right font-score text-slate-700 dark:text-sky-100">
                      {isGraded ? summary.aspekAvg.toFixed(1) : '—'}
                    </td>
                    <td className="py-3.5 px-3 text-right whitespace-nowrap">
                      {isGraded ? (
                        <span className="font-score font-bold text-slate-900 dark:text-sky-50">
                          {summary.overallAvg.toFixed(1)}{' '}
                          <span className="text-sky-700 dark:text-cyan-300">
                            ({summary.predicate.letter})
                          </span>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Belum</span>
                      )}
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {!isGraded ? (
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          Menunggu nilai
                        </span>
                      ) : isTuntas ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Tuntas</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>Perlu Bimbingan</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/grading?student=${student.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/80 dark:bg-slate-900/70 px-2.5 py-1.5 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-50 dark:hover:bg-sky-900/60"
                        >
                          <ClipboardEdit className="h-3.5 w-3.5" />
                          <span>Nilai</span>
                        </Link>
                        <Link
                          to={`/rapor?student=${student.id}`}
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
