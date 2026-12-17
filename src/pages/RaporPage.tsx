import React, { useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ClipboardEdit, CloudUpload, ExternalLink, Printer } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { gasApi } from '../services/gasApi';
import {
  calculateAspekSummary,
  calculateSurahScore,
  calculateTahfidzSummary,
  calculateTilawahSummary,
  getPredicate,
} from '../utils/formatters';
import { StripedProgressBar } from '../components/ui/Loaders';

export const RaporPage: React.FC = () => {
  const { db, currentUser, effectiveGasUrl, saveAssessment, showToast } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [archiveProgress, setArchiveProgress] = useState<number | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string>('all');
  const raporRef = useRef<HTMLDivElement | null>(null);

  const isSuperadmin = currentUser?.role === 'superadmin';

  const scopedGroups = useMemo(() => {
    const active = db.groups.filter((g) => g.active);
    if (isSuperadmin) return active;
    return active.filter((g) => g.teacherId === currentUser?.id);
  }, [db.groups, isSuperadmin, currentUser?.id]);

  const activeStudents = useMemo(() => {
    const allowedGroupIds = new Set(scopedGroups.map((g) => g.id));
    return db.students.filter((s) => {
      if (!s.active) return false;
      if (!isSuperadmin && !allowedGroupIds.has(s.groupId) && s.teacherId !== currentUser?.id) {
        return false;
      }
      if (selectedGroupId !== 'all' && s.groupId !== selectedGroupId) return false;
      return true;
    });
  }, [db.students, scopedGroups, isSuperadmin, currentUser?.id, selectedGroupId]);

  const selectedId = searchParams.get('student') || activeStudents[0]?.id || '';
  const student = activeStudents.find((s) => s.id === selectedId) || activeStudents[0];
  const assessment = student ? db.assessments[student.id] : undefined;
  const teacher = student ? db.teachers.find((t) => t.id === student.teacherId) : undefined;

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

  const tilawahSummary = useMemo(
    () =>
      assessment
        ? calculateTilawahSummary(assessment.tilawahScores, db.rubricItems, db.predicateRules)
        : null,
    [assessment, db.rubricItems, db.predicateRules]
  );

  const tahfidzSummary = useMemo(
    () => (assessment ? calculateTahfidzSummary(assessment.tahfidzSurahs, db.predicateRules) : null),
    [assessment, db.predicateRules]
  );

  const aspekSummary = useMemo(
    () =>
      assessment
        ? calculateAspekSummary(assessment.aspekScores, db.rubricItems, db.predicateRules)
        : null,
    [assessment, db.rubricItems, db.predicateRules]
  );

  const handlePrint = () => {
    window.print();
  };

  const handleArchiveReport = async () => {
    if (!student || !assessment) return;
    setArchiveProgress(20);
    await new Promise((r) => setTimeout(r, 150));

    const folderCfg = db.settings.driveFolders.find((f) => f.key === 'RAPOR_PDF');
    const pattern = folderCfg?.namingPattern || 'Rapor_BTHQ_{TAHUN}_{SEMESTER}_{KELAS}_{NAMA}.pdf';
    const fileName = pattern
      .replace('{TAHUN}', db.settings.academicYear.replace('/', '-'))
      .replace('{SEMESTER}', db.settings.semester)
      .replace('{KELAS}', student.className)
      .replace('{NAMA}', student.name.replace(/\s+/g, '_'));

    setArchiveProgress(62);
    try {
      const res = await gasApi.archiveReportHtml(effectiveGasUrl, {
        studentId: student.id,
        studentName: student.name,
        className: student.className,
        semester: db.settings.semester,
        academicYear: db.settings.academicYear,
        fileName,
        folderKey: 'RAPOR_PDF',
        htmlContent: raporRef.current?.innerHTML || '',
      });
      setArchiveProgress(100);
      if (res.ok && res.data?.fileUrl) {
        await saveAssessment({ ...assessment, driveArchiveUrl: res.data.fileUrl });
      }
      showToast(res.ok ? 'success' : 'info', res.message);
    } catch {
      showToast('error', 'Gagal menyimpan salinan rapor. Gunakan tombol Cetak / Simpan PDF.');
    } finally {
      await new Promise((r) => setTimeout(r, 260));
      setArchiveProgress(null);
    }
  };

  if (!student) {
    return (
      <div className="prism-glass rounded-2xl p-8 text-center space-y-2">
        <p className="text-sm font-semibold text-slate-700 dark:text-sky-100">
          Belum ada data siswa pada kelas/kelompok ini.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Control Bar */}
      <div className="no-print flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 max-w-2xl">
          <div className="space-y-1.5">
            <label
              htmlFor="rapor-group-select"
              className="text-xs font-semibold text-slate-700 dark:text-sky-100"
            >
              Kelas / Kelompok
            </label>
            <select
              id="rapor-group-select"
              value={selectedGroupId}
              onChange={(e) => setSelectedGroupId(e.target.value)}
              className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 py-2.5 text-sm font-semibold text-slate-900 dark:text-sky-50"
            >
              <option value="all">Semua Kelompok</option>
              {scopedGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.gradeLevel})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="rapor-student-select"
              className="text-xs font-semibold text-slate-700 dark:text-sky-100"
            >
              Pilih Rapor Siswa
            </label>
            <select
              id="rapor-student-select"
              value={student.id}
              onChange={(e) => setSearchParams({ student: e.target.value })}
              className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 py-2.5 text-sm font-semibold text-slate-900 dark:text-sky-50"
            >
              {activeStudents.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name} — Kelas {st.className}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to={`/grading?student=${student.id}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/80 dark:bg-slate-900/70 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <ClipboardEdit className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
            <span>Ubah Nilai</span>
          </Link>

          {assessment && effectiveGasUrl && (
            <button
              type="button"
              onClick={() => void handleArchiveReport()}
              disabled={archiveProgress !== null}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300/80 dark:border-teal-700/60 bg-teal-50/90 dark:bg-teal-950/50 px-3.5 py-2.5 text-xs font-semibold text-teal-800 dark:text-teal-200 hover:bg-teal-100/80 cursor-pointer whitespace-nowrap"
            >
              <CloudUpload className="h-4 w-4" />
              <span>Simpan Arsip Rapor</span>
            </button>
          )}

          <button
            type="button"
            onClick={handlePrint}
            disabled={!assessment}
            className="prism-cta inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            <span>Cetak / Simpan PDF</span>
          </button>
        </div>
      </div>

      {archiveProgress !== null && (
        <div className="no-print prism-glass rounded-2xl p-4">
          <StripedProgressBar
            progress={archiveProgress}
            label="Menyiapkan salinan dokumen Rapor BTHQ…"
          />
        </div>
      )}

      {assessment?.driveArchiveUrl && (
        <div className="no-print prism-glass rounded-xl px-4 py-2.5 flex items-center justify-between text-xs">
          <span className="text-slate-700 dark:text-sky-100">
            Salinan arsip rapor telah tersimpan.
          </span>
          <a
            href={assessment.driveArchiveUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-cyan-300 hover:underline"
          >
            <span>Buka Salinan</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}

      {!assessment ? (
        <div className="prism-glass rounded-2xl p-10 text-center space-y-3">
          <p className="text-base font-bold text-slate-900 dark:text-sky-50">
            Nilai BTHQ untuk {student.name} belum diisi.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Silakan lengkapi nilai Tilawah, Tahfidz, dan Aspek Pembelajaran terlebih dahulu.
          </p>
          <Link
            to={`/grading?student=${student.id}`}
            className="prism-cta inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white"
          >
            <ClipboardEdit className="h-4 w-4" />
            <span>Isi Nilai Sekarang</span>
          </Link>
        </div>
      ) : (
        /* PRINT-READY A4 RAPOR DOCUMENT */
        <article
          ref={raporRef}
          className="rapor-sheet mx-auto max-w-[860px] rounded-2xl bg-white text-slate-900 border border-sky-200/80 shadow-xl p-6 sm:p-10 space-y-6"
        >
          {/* Kop Laporan */}
          <header className="flex items-center gap-4 border-b-2 border-sky-800 pb-4">
            <img
              src={db.settings.logoUrl || './pwa-192x192.png'}
              alt={db.settings.schoolName}
              referrerPolicy="no-referrer"
              className="h-16 w-16 rounded-xl object-cover border border-slate-200 shrink-0"
            />
            <div className="flex-1 text-center sm:text-left">
              <p className="text-[11px] font-bold tracking-wider text-sky-800 uppercase">
                Laporan Capaian Pembelajaran BTHQ
              </p>
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                {db.settings.schoolName}
              </h1>
              <p className="text-xs text-slate-600">{db.settings.schoolSubtitle}</p>
              <p className="text-[11px] text-slate-500">{db.settings.schoolAddress}</p>
            </div>
          </header>

          {/* Identitas Siswa */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1.5 text-xs bg-sky-50/70 rounded-xl p-4 border border-sky-100">
            <div className="grid grid-cols-[112px_1fr] gap-1">
              <span className="text-slate-500">Nama Peserta Didik</span>
              <span className="font-bold text-slate-900">: {student.name}</span>
              <span className="text-slate-500">Nomor Induk (NIS)</span>
              <span className="font-score font-semibold text-slate-800">: {student.nis}</span>
              <span className="text-slate-500">Kelas / Kelompok</span>
              <span className="font-semibold text-slate-800">
                : {student.className} / {student.halaqah}
              </span>
            </div>
            <div className="grid grid-cols-[112px_1fr] gap-1">
              <span className="text-slate-500">Semester</span>
              <span className="font-semibold text-slate-800">: {db.settings.semester}</span>
              <span className="text-slate-500">Tahun Pelajaran</span>
              <span className="font-score font-semibold text-slate-800">
                : {db.settings.academicYear}
              </span>
              <span className="text-slate-500">Guru Pembimbing</span>
              <span className="font-semibold text-slate-800">
                : {teacher?.name || assessment.updatedBy}
              </span>
            </div>
          </section>

          {/* 1. TILAWAH / MENGAJI */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-sky-950">
                A. Tilawah / Mengaji — Jenjang {assessment.tilawahLevel}
              </h2>
              <span className="font-score text-xs font-semibold text-sky-800">
                KKM: {db.settings.kkm}
              </span>
            </div>
            <table className="w-full text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-sky-900 text-white">
                  <th className="border border-slate-300 px-3 py-2 text-center w-10">No</th>
                  <th className="border border-slate-300 px-3 py-2 text-left">Aspek Penilaian</th>
                  <th className="border border-slate-300 px-3 py-2 text-center w-20">Nilai</th>
                  <th className="border border-slate-300 px-3 py-2 text-center w-16">Huruf</th>
                  <th className="border border-slate-300 px-3 py-2 text-left">Keterangan</th>
                </tr>
              </thead>
              <tbody>
                {tilawahRubrics.map((rub, idx) => {
                  const entry = assessment.tilawahScores.find((s) => s.rubricId === rub.id);
                  const val = entry?.score ?? 0;
                  const pred = getPredicate(val, db.predicateRules);
                  return (
                    <tr key={rub.id}>
                      <td className="border border-slate-300 px-3 py-1.5 text-center font-score">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-300 px-3 py-1.5 font-medium">{rub.name}</td>
                      <td className="border border-slate-300 px-3 py-1.5 text-center font-score font-bold">
                        {val}
                      </td>
                      <td className="border border-slate-300 px-3 py-1.5 text-center font-score font-bold text-sky-800">
                        {pred.letter}
                      </td>
                      <td className="border border-slate-300 px-3 py-1.5 text-slate-700">
                        {entry?.customNote?.trim() || pred.label}
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-sky-50 font-bold">
                  <td colSpan={2} className="border border-slate-300 px-3 py-2">
                    Rata-rata Tilawah ({assessment.tilawahLevel})
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-center font-score">
                    {tilawahSummary?.average.toFixed(1)}
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-center font-score text-sky-900">
                    {tilawahSummary?.predicate.letter}
                  </td>
                  <td className="border border-slate-300 px-3 py-2">
                    {tilawahSummary?.predicate.label}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          {/* 2. TAHFIDZ / HAFALAN */}
          <section className="space-y-2">
            <h2 className="text-sm font-extrabold text-sky-950">B. Tahfidz / Hafalan Al-Qur&apos;an</h2>
            <table className="w-full text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-sky-900 text-white">
                  <th className="border border-slate-300 px-2.5 py-2 text-center w-9">No</th>
                  <th className="border border-slate-300 px-2.5 py-2 text-left">Nama Surah</th>
                  <th className="border border-slate-300 px-2 py-2 text-center w-16">Fashohah</th>
                  <th className="border border-slate-300 px-2 py-2 text-center w-16">Tajwid</th>
                  <th className="border border-slate-300 px-2 py-2 text-center w-20">Kelancaran</th>
                  <th className="border border-slate-300 px-2 py-2 text-center w-16">Angka</th>
                  <th className="border border-slate-300 px-2 py-2 text-center w-14">Huruf</th>
                  <th className="border border-slate-300 px-2.5 py-2 text-left">Keterangan</th>
                </tr>
              </thead>
              <tbody>
                {assessment.tahfidzSurahs.map((sur, idx) => {
                  const avg = calculateSurahScore(sur);
                  const pred = getPredicate(Math.round(avg), db.predicateRules);
                  return (
                    <tr key={sur.id}>
                      <td className="border border-slate-300 px-2.5 py-1.5 text-center font-score">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-medium">
                        {sur.surahName}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-score">
                        {sur.fashohah}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-score">
                        {sur.tajwid}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-score">
                        {sur.kelancaran}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-score font-bold">
                        {avg.toFixed(1)}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-score font-bold text-teal-800">
                        {pred.letter}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5 text-slate-700">
                        {sur.customNote?.trim() || pred.label}
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-sky-50 font-bold">
                  <td colSpan={5} className="border border-slate-300 px-2.5 py-2">
                    Rata-rata Tahfidz / Hafalan
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center font-score">
                    {tahfidzSummary?.average.toFixed(1)}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center font-score text-teal-900">
                    {tahfidzSummary?.predicate.letter}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-2">
                    {tahfidzSummary?.predicate.label}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          {/* 3. ASPEK PEMBELAJARAN AL-QUR'AN */}
          <section className="space-y-2">
            <h2 className="text-sm font-extrabold text-sky-950">
              C. Aspek Pembelajaran Al-Qur&apos;an
            </h2>
            <table className="w-full text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-sky-900 text-white">
                  <th className="border border-slate-300 px-3 py-2 text-center w-10">No</th>
                  <th className="border border-slate-300 px-3 py-2 text-left">Aspek Pembelajaran</th>
                  <th className="border border-slate-300 px-3 py-2 text-center w-20">Nilai</th>
                  <th className="border border-slate-300 px-3 py-2 text-center w-16">Huruf</th>
                  <th className="border border-slate-300 px-3 py-2 text-left">Keterangan</th>
                </tr>
              </thead>
              <tbody>
                {aspekRubrics.map((rub, idx) => {
                  const entry = assessment.aspekScores.find((s) => s.rubricId === rub.id);
                  const val = entry?.score ?? 0;
                  const pred = getPredicate(val, db.predicateRules);
                  return (
                    <tr key={rub.id}>
                      <td className="border border-slate-300 px-3 py-1.5 text-center font-score">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-300 px-3 py-1.5 font-medium">{rub.name}</td>
                      <td className="border border-slate-300 px-3 py-1.5 text-center font-score font-bold">
                        {val}
                      </td>
                      <td className="border border-slate-300 px-3 py-1.5 text-center font-score font-bold text-sky-800">
                        {pred.letter}
                      </td>
                      <td className="border border-slate-300 px-3 py-1.5 text-slate-700">
                        {entry?.customNote?.trim() || pred.label}
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-50 font-semibold">
                  <td colSpan={2} className="border border-slate-300 px-3 py-1.5">
                    Jumlah Nilai
                  </td>
                  <td className="border border-slate-300 px-3 py-1.5 text-center font-score font-bold">
                    {aspekSummary?.total}
                  </td>
                  <td colSpan={2} className="border border-slate-300 px-3 py-1.5 text-slate-600">
                    Total dari {aspekSummary?.count} aspek penilaian
                  </td>
                </tr>
                <tr className="bg-sky-50 font-bold">
                  <td colSpan={2} className="border border-slate-300 px-3 py-2">
                    Rata-rata Aspek Pembelajaran
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-center font-score">
                    {aspekSummary?.average.toFixed(1)}
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-center font-score text-sky-900">
                    {aspekSummary?.predicate.letter}
                  </td>
                  <td className="border border-slate-300 px-3 py-2">
                    {aspekSummary?.predicate.label}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          {/* 4. CATATAN PEMBELAJARAN AL-QUR'AN */}
          <section className="space-y-2">
            <h2 className="text-sm font-extrabold text-sky-950">
              D. Catatan Pembelajaran Al-Qur&apos;an
            </h2>
            <table className="w-full text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-sky-900 text-white">
                  <th className="border border-slate-300 px-3 py-2 text-left w-36">Bidang</th>
                  <th className="border border-slate-300 px-3 py-2 text-left">Target</th>
                  <th className="border border-slate-300 px-3 py-2 text-left">Capaian</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-300 px-3 py-2 font-semibold">Bacaan Wafa</td>
                  <td className="border border-slate-300 px-3 py-2">
                    {assessment.notes.wafaTarget || '—'}
                  </td>
                  <td className="border border-slate-300 px-3 py-2">
                    {assessment.notes.wafaAchievement || '—'}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-3 py-2 font-semibold">Hafalan</td>
                  <td className="border border-slate-300 px-3 py-2">
                    {assessment.notes.hafalanTarget || '—'}
                  </td>
                  <td className="border border-slate-300 px-3 py-2">
                    {assessment.notes.hafalanAchievement || '—'}
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="rounded-xl border border-slate-300 p-3.5 bg-slate-50/70">
              <p className="text-[11px] font-bold text-slate-600 mb-1">Catatan Penutup:</p>
              <p className="text-xs text-slate-800 leading-relaxed">
                {assessment.notes.closingNote ||
                  "Terus tingkatkan semangat membaca dan menghafal Al-Qur'an bersama keluarga di rumah."}
              </p>
            </div>
          </section>

          {/* Tanda Tangan */}
          <footer className="pt-4 grid grid-cols-3 gap-4 text-center text-xs">
            <div className="space-y-14">
              <p className="text-slate-600">
                Mengetahui,
                <br />
                Orang Tua / Wali
              </p>
              <p className="font-bold text-slate-900 border-t border-slate-400 pt-1 mx-4">
                ( ................................ )
              </p>
            </div>

            <div className="space-y-14">
              <p className="text-slate-600">
                Mengetahui,
                <br />
                Kepala Sekolah
              </p>
              <div>
                <p className="font-bold text-slate-900 underline">
                  {db.settings.principalName}
                </p>
                <p className="font-score text-[11px] text-slate-600">
                  {db.settings.principalNip}
                </p>
              </div>
            </div>

            <div className="space-y-14">
              <p className="text-slate-600">
                {db.settings.city}, {db.settings.reportDate}
                <br />
                Guru Pembimbing BTHQ
              </p>
              <p className="font-bold text-slate-900 underline">
                {teacher?.name || assessment.updatedBy}
              </p>
            </div>
          </footer>
        </article>
      )}
    </div>
  );
};
