import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FileText, Plus, Save, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { createEmptyAssessment } from '../data/seedData';
import { StudentAssessment, TahfidzSurahEntry } from '../types/bthq';
import {
  calculateAspekSummary,
  calculateSurahScore,
  calculateTahfidzSummary,
  calculateTilawahSummary,
  clampScore,
  getPredicate,
} from '../utils/formatters';
import { CheckCrossToggle, NeonToggle } from '../components/ui/Toggles';
import { StripedProgressBar } from '../components/ui/Loaders';

const TILAWAH_LEVEL_PRESETS = [
  'WAFA 1',
  'WAFA 2',
  'WAFA 3',
  'WAFA 4',
  'WAFA 5',
  'WAFA TAJWID',
  'WAFA GHORIB',
  "AL-QUR'AN",
];

export const GradingPage: React.FC = () => {
  const { db, currentUser, saveAssessment } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const isSuperadmin = currentUser?.role === 'superadmin';

  const scopedGroups = useMemo(() => {
    const active = db.groups.filter((g) => g.active);
    if (isSuperadmin) return active;
    return active.filter((g) => g.teacherId === currentUser?.id);
  }, [db.groups, isSuperadmin, currentUser?.id]);

  const [selectedGroupId, setSelectedGroupId] = useState<string>('all');

  const activeStudents = useMemo(() => {
    const allowedGroupIds = new Set(scopedGroups.map((g) => g.id));
    const list = db.students.filter((s) => {
      if (!s.active) return false;
      if (!isSuperadmin && !allowedGroupIds.has(s.groupId) && s.teacherId !== currentUser?.id) {
        return false;
      }
      if (selectedGroupId !== 'all' && s.groupId !== selectedGroupId) return false;
      return true;
    });
    return list;
  }, [db.students, scopedGroups, isSuperadmin, currentUser?.id, selectedGroupId]);

  const paramStudent = searchParams.get('student');
  const selectedStudent =
    activeStudents.find((s) => s.id === paramStudent) || activeStudents[0] || null;
  const selectedStudentId = selectedStudent?.id || '';

  const [draft, setDraft] = useState<StudentAssessment | null>(null);
  const [highlightLow, setHighlightLow] = useState(true);
  const [saveProgress, setSaveProgress] = useState<number | null>(null);
  const [newSurahName, setNewSurahName] = useState('');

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

  useEffect(() => {
    if (!selectedStudent) {
      setDraft(null);
      return;
    }
    const existing = db.assessments[selectedStudent.id];
    if (existing) {
      const mergedTilawah = tilawahRubrics.map((rub) => {
        const found = existing.tilawahScores.find((s) => s.rubricId === rub.id);
        return found || { rubricId: rub.id, score: 85, passed: true };
      });
      const mergedAspek = aspekRubrics.map((rub) => {
        const found = existing.aspekScores.find((s) => s.rubricId === rub.id);
        return found || { rubricId: rub.id, score: 85, passed: true };
      });
      setDraft({
        ...existing,
        groupId: selectedStudent.groupId || existing.groupId,
        subject: existing.subject || 'BTHQ',
        tilawahScores: mergedTilawah,
        aspekScores: mergedAspek,
      });
    } else {
      setDraft(
        createEmptyAssessment(
          selectedStudent.id,
          selectedStudent.groupId,
          db.rubricItems,
          db.settings.semester,
          db.settings.academicYear,
          currentUser?.name || 'Guru BTHQ'
        )
      );
    }
  }, [
    selectedStudent,
    db.assessments,
    db.rubricItems,
    db.settings.semester,
    db.settings.academicYear,
    currentUser?.name,
    tilawahRubrics,
    aspekRubrics,
  ]);

  const kkm = db.settings.kkm;

  const tilawahSummary = useMemo(
    () =>
      draft
        ? calculateTilawahSummary(draft.tilawahScores, db.rubricItems, db.predicateRules)
        : null,
    [draft, db.rubricItems, db.predicateRules]
  );

  const tahfidzSummary = useMemo(
    () => (draft ? calculateTahfidzSummary(draft.tahfidzSurahs, db.predicateRules) : null),
    [draft, db.predicateRules]
  );

  const aspekSummary = useMemo(
    () =>
      draft
        ? calculateAspekSummary(draft.aspekScores, db.rubricItems, db.predicateRules)
        : null,
    [draft, db.rubricItems, db.predicateRules]
  );

  const handleSelectStudent = (id: string) => {
    setSearchParams({ student: id });
  };

  const updateTilawahScore = (
    rubricId: string,
    patch: Partial<{ score: number; passed: boolean; customNote: string }>
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tilawahScores: prev.tilawahScores.map((item) => {
          if (item.rubricId !== rubricId) return item;
          const nextScore = patch.score !== undefined ? clampScore(patch.score) : item.score;
          const nextPassed =
            patch.passed !== undefined
              ? patch.passed
              : patch.score !== undefined
                ? nextScore >= kkm
                : item.passed;
          return { ...item, ...patch, score: nextScore, passed: nextPassed };
        }),
      };
    });
  };

  const updateSurah = (id: string, patch: Partial<TahfidzSurahEntry>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tahfidzSurahs: prev.tahfidzSurahs.map((s) => {
          if (s.id !== id) return s;
          const next: TahfidzSurahEntry = {
            ...s,
            ...patch,
            fashohah: patch.fashohah !== undefined ? clampScore(patch.fashohah) : s.fashohah,
            tajwid: patch.tajwid !== undefined ? clampScore(patch.tajwid) : s.tajwid,
            kelancaran: patch.kelancaran !== undefined ? clampScore(patch.kelancaran) : s.kelancaran,
          };
          if (
            patch.passed === undefined &&
            (patch.fashohah !== undefined ||
              patch.tajwid !== undefined ||
              patch.kelancaran !== undefined)
          ) {
            next.passed = calculateSurahScore(next) >= kkm;
          }
          return next;
        }),
      };
    });
  };

  const addSurah = () => {
    const label = newSurahName.trim() || `Surah ${(draft?.tahfidzSurahs.length || 0) + 1}`;
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tahfidzSurahs: [
          ...prev.tahfidzSurahs,
          {
            id: `sur-${Date.now()}`,
            surahName: label,
            fashohah: 85,
            tajwid: 85,
            kelancaran: 85,
            passed: true,
          },
        ],
      };
    });
    setNewSurahName('');
  };

  const removeSurah = (id: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tahfidzSurahs: prev.tahfidzSurahs.filter((s) => s.id !== id),
      };
    });
  };

  const updateAspekScore = (
    rubricId: string,
    patch: Partial<{ score: number; passed: boolean; customNote: string }>
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        aspekScores: prev.aspekScores.map((item) => {
          if (item.rubricId !== rubricId) return item;
          const nextScore = patch.score !== undefined ? clampScore(patch.score) : item.score;
          const nextPassed =
            patch.passed !== undefined
              ? patch.passed
              : patch.score !== undefined
                ? nextScore >= kkm
                : item.passed;
          return { ...item, ...patch, score: nextScore, passed: nextPassed };
        }),
      };
    });
  };

  const handleSave = async () => {
    if (!draft) return;
    setSaveProgress(22);
    await new Promise((r) => setTimeout(r, 120));
    setSaveProgress(65);
    await saveAssessment(draft);
    setSaveProgress(100);
    await new Promise((r) => setTimeout(r, 260));
    setSaveProgress(null);
  };

  if (!draft || activeStudents.length === 0) {
    return (
      <div className="prism-glass rounded-2xl p-8 text-center space-y-3">
        <p className="text-base font-bold text-slate-900 dark:text-sky-50">
          Belum ada siswa pada kelas/kelompok yang dipilih.
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Tambahkan kelas/kelompok dan siswa terlebih dahulu untuk mulai mengisi nilai BTHQ.
        </p>
        <Link
          to="/people"
          className="prism-cta inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white"
        >
          Buka Kelas &amp; Siswa
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-sky-50">
            Input Penilaian BTHQ
          </h1>
          <p className="text-sm text-slate-600 dark:text-sky-200/80">
            Mata Pelajaran: <strong>BTHQ</strong> · Skala 0–100 · KKM{' '}
            <span className="font-score font-semibold">{kkm}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <NeonToggle
            checked={highlightLow}
            onChange={setHighlightLow}
            label="Sorot Nilai < KKM"
            ariaLabel="Sorot nilai di bawah KKM"
          />
          <Link
            to={`/rapor?student=${selectedStudentId}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/80 dark:bg-slate-900/70 px-3.5 py-2.5 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <FileText className="h-4 w-4" />
            <span>Lihat Rapor</span>
          </Link>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saveProgress !== null}
            className="prism-cta inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Save className="h-4 w-4" />
            <span>Simpan Nilai</span>
          </button>
        </div>
      </div>

      {saveProgress !== null && (
        <div className="prism-glass rounded-2xl p-4">
          <StripedProgressBar
            progress={saveProgress}
            label="Menyimpan nilai siswa…"
            sublabel="Menghitung rata-rata Tilawah, Tahfidz, dan Aspek Pembelajaran Al-Qur'an"
          />
        </div>
      )}

      {/* Hierarchy Selector: Kelas/Kelompok -> Siswa -> Jenjang Tilawah */}
      <section className="prism-glass rounded-2xl p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        <div className="md:col-span-3 space-y-1.5">
          <label
            htmlFor="grading-group-select"
            className="text-xs font-semibold text-slate-700 dark:text-sky-100"
          >
            1. Kelas / Kelompok
          </label>
          <select
            id="grading-group-select"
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

        <div className="md:col-span-4 space-y-1.5">
          <label
            htmlFor="grading-student-select"
            className="text-xs font-semibold text-slate-700 dark:text-sky-100"
          >
            2. Pilih Siswa
          </label>
          <select
            id="grading-student-select"
            value={selectedStudentId}
            onChange={(e) => handleSelectStudent(e.target.value)}
            className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 py-2.5 text-sm font-semibold text-slate-900 dark:text-sky-50"
          >
            {activeStudents.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name} — {st.halaqah} ({st.nis})
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 space-y-1.5">
          <label
            htmlFor="grading-tilawah-level"
            className="text-xs font-semibold text-slate-700 dark:text-sky-100"
          >
            3. Jenjang Bacaan
          </label>
          <input
            id="grading-tilawah-level"
            list="tilawah-level-list"
            value={draft.tilawahLevel}
            onChange={(e) => setDraft({ ...draft, tilawahLevel: e.target.value.toUpperCase() })}
            placeholder="WAFA 4"
            className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 py-2.5 text-sm font-semibold text-slate-900 dark:text-sky-50"
          />
          <datalist id="tilawah-level-list">
            {TILAWAH_LEVEL_PRESETS.map((lvl) => (
              <option key={lvl} value={lvl} />
            ))}
          </datalist>
        </div>

        <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-5 text-right">
          <div>
            <p className="text-[11px] text-slate-500 dark:text-sky-300/80">Rata Tilawah</p>
            <p className="font-score text-lg font-bold text-sky-700 dark:text-cyan-300">
              {tilawahSummary?.average.toFixed(1)} ({tilawahSummary?.predicate.letter})
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500 dark:text-sky-300/80">Rata Tahfidz</p>
            <p className="font-score text-lg font-bold text-teal-700 dark:text-teal-300">
              {tahfidzSummary?.average.toFixed(1)} ({tahfidzSummary?.predicate.letter})
            </p>
          </div>
        </div>
      </section>

      {/* BAGIAN 1: TILAWAH / MENGAJI */}
      <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-sky-50">
              01. Tilawah / Mengaji ({draft.tilawahLevel || 'WAFA'})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Isi nilai bacaan siswa pada rentang 0 sampai 100.
            </p>
          </div>
          <span className="font-score text-sm font-bold text-sky-700 dark:text-cyan-300">
            Nilai Akhir: {tilawahSummary?.average.toFixed(1)} · Predikat{' '}
            {tilawahSummary?.predicate.letter}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                <th className="py-2.5 pr-4">Aspek Tilawah</th>
                <th className="py-2.5 px-3 text-right">Bobot</th>
                <th className="py-2.5 px-3 w-32">Nilai (0–100)</th>
                <th className="py-2.5 px-3 text-center">Huruf</th>
                <th className="py-2.5 px-3">Tuntas</th>
                <th className="py-2.5 pl-3">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
              {tilawahRubrics.map((rub) => {
                const entry = draft.tilawahScores.find((s) => s.rubricId === rub.id) || {
                  rubricId: rub.id,
                  score: 0,
                  passed: false,
                };
                const pred = getPredicate(entry.score, db.predicateRules);
                const isLow = highlightLow && entry.score < kkm;
                return (
                  <tr
                    key={rub.id}
                    className={isLow ? 'bg-amber-500/10 dark:bg-amber-500/15' : undefined}
                  >
                    <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-sky-50">
                      {rub.name}
                    </td>
                    <td className="py-3 px-3 text-right font-score text-xs text-slate-500 dark:text-slate-400">
                      {rub.weight}%
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={entry.score}
                        onChange={(e) =>
                          updateTilawahScore(rub.id, { score: clampScore(e.target.value) })
                        }
                        className={`font-score w-24 rounded-lg border px-2.5 py-1.5 text-sm font-bold text-right ${
                          isLow
                            ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200'
                            : 'border-sky-200/90 dark:border-cyan-800/60 bg-white/90 dark:bg-slate-950/75 text-slate-900 dark:text-sky-50'
                        }`}
                      />
                    </td>
                    <td className="py-3 px-3 text-center font-score font-bold text-sky-700 dark:text-cyan-300">
                      {pred.letter}
                    </td>
                    <td className="py-3 px-3">
                      <CheckCrossToggle
                        size="sm"
                        checked={entry.passed}
                        onChange={(val) => updateTilawahScore(rub.id, { passed: val })}
                        ariaLabel={`Status tuntas ${rub.name}`}
                      />
                    </td>
                    <td className="py-3 pl-3">
                      <input
                        type="text"
                        value={entry.customNote ?? ''}
                        onChange={(e) => updateTilawahScore(rub.id, { customNote: e.target.value })}
                        placeholder={pred.label}
                        className="w-full min-w-[180px] rounded-lg border border-sky-200/70 dark:border-cyan-900/50 bg-white/75 dark:bg-slate-950/60 px-2.5 py-1.5 text-xs text-slate-700 dark:text-sky-100"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* BAGIAN 2: TAHFIDZ / HAFALAN */}
      <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-sky-50">
              02. Tahfidz / Hafalan Surah
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tambahkan surah setoran beserta nilai Fashohah, Tajwid, dan Kelancaran.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newSurahName}
              onChange={(e) => setNewSurahName(e.target.value)}
              placeholder="Nama surah (mis. At-Takwir)"
              className="rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 py-2 text-xs text-slate-900 dark:text-sky-50"
            />
            <button
              type="button"
              onClick={addSurah}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600/15 dark:bg-cyan-500/20 px-3.5 py-2 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-600/25 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Surah</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                <th className="py-2.5 pr-3">Nama Surah</th>
                <th className="py-2.5 px-2 w-24 text-right">Fashohah</th>
                <th className="py-2.5 px-2 w-24 text-right">Tajwid</th>
                <th className="py-2.5 px-2 w-28 text-right">Kelancaran</th>
                <th className="py-2.5 px-3 text-right">Rata Surah</th>
                <th className="py-2.5 px-2 text-center">Huruf</th>
                <th className="py-2.5 px-3">Tuntas</th>
                <th className="py-2.5 pl-2 text-right">Hapus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
              {draft.tahfidzSurahs.map((sur) => {
                const avg = calculateSurahScore(sur);
                const pred = getPredicate(Math.round(avg), db.predicateRules);
                const isLow = highlightLow && avg < kkm;
                return (
                  <tr
                    key={sur.id}
                    className={isLow ? 'bg-amber-500/10 dark:bg-amber-500/15' : undefined}
                  >
                    <td className="py-3 pr-3">
                      <input
                        type="text"
                        value={sur.surahName}
                        onChange={(e) => updateSurah(sur.id, { surahName: e.target.value })}
                        className="w-full min-w-[140px] rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/85 dark:bg-slate-950/75 px-2.5 py-1.5 text-sm font-semibold text-slate-900 dark:text-sky-50"
                      />
                    </td>
                    <td className="py-3 px-2">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={sur.fashohah}
                        onChange={(e) => updateSurah(sur.id, { fashohah: Number(e.target.value) })}
                        className="font-score w-20 rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-2 py-1.5 text-right text-sm font-semibold text-slate-900 dark:text-sky-50"
                      />
                    </td>
                    <td className="py-3 px-2">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={sur.tajwid}
                        onChange={(e) => updateSurah(sur.id, { tajwid: Number(e.target.value) })}
                        className="font-score w-20 rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-2 py-1.5 text-right text-sm font-semibold text-slate-900 dark:text-sky-50"
                      />
                    </td>
                    <td className="py-3 px-2">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={sur.kelancaran}
                        onChange={(e) =>
                          updateSurah(sur.id, { kelancaran: Number(e.target.value) })
                        }
                        className="font-score w-20 rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-2 py-1.5 text-right text-sm font-semibold text-slate-900 dark:text-sky-50"
                      />
                    </td>
                    <td className="py-3 px-3 text-right font-score font-bold text-slate-900 dark:text-sky-50">
                      {avg.toFixed(1)}
                    </td>
                    <td className="py-3 px-2 text-center font-score font-bold text-teal-700 dark:text-teal-300">
                      {pred.letter}
                    </td>
                    <td className="py-3 px-3">
                      <CheckCrossToggle
                        size="sm"
                        checked={sur.passed}
                        onChange={(val) => updateSurah(sur.id, { passed: val })}
                        ariaLabel={`Status tuntas ${sur.surahName}`}
                      />
                    </td>
                    <td className="py-3 pl-2 text-right">
                      <button
                        type="button"
                        onClick={() => removeSurah(sur.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                        aria-label={`Hapus surah ${sur.surahName}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-sky-200/80 dark:border-cyan-800/60 font-semibold text-sm">
                <td colSpan={4} className="py-3 pr-3 text-slate-700 dark:text-sky-100">
                  Rata-rata Tahfidz ({tahfidzSummary?.totalSurahs} Surah)
                </td>
                <td className="py-3 px-3 text-right font-score font-bold text-teal-700 dark:text-teal-300">
                  {tahfidzSummary?.average.toFixed(1)}
                </td>
                <td className="py-3 px-2 text-center font-score font-bold text-teal-700 dark:text-teal-300">
                  {tahfidzSummary?.predicate.letter}
                </td>
                <td colSpan={2} className="py-3 px-3 text-xs text-slate-500 dark:text-slate-400">
                  {tahfidzSummary?.passedCount}/{tahfidzSummary?.totalSurahs} tuntas
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* BAGIAN 3: ASPEK PEMBELAJARAN AL-QUR'AN */}
      <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-sky-50">
              03. Aspek Pembelajaran Al-Qur&apos;an
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Nilai keseluruhan aspek pembelajaran BTHQ siswa.
            </p>
          </div>
          <span className="font-score text-xs sm:text-sm font-bold text-sky-700 dark:text-cyan-300">
            Jumlah: {aspekSummary?.total} · Rata-rata: {aspekSummary?.average.toFixed(1)} (
            {aspekSummary?.predicate.letter})
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                <th className="py-2.5 pr-4">Aspek Pembelajaran</th>
                <th className="py-2.5 px-3 w-32">Nilai (0–100)</th>
                <th className="py-2.5 px-3 text-center">Huruf</th>
                <th className="py-2.5 px-3">Tuntas</th>
                <th className="py-2.5 pl-3">Keterangan Rapor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
              {aspekRubrics.map((rub) => {
                const entry = draft.aspekScores.find((s) => s.rubricId === rub.id) || {
                  rubricId: rub.id,
                  score: 0,
                  passed: false,
                };
                const pred = getPredicate(entry.score, db.predicateRules);
                const isLow = highlightLow && entry.score < kkm;
                return (
                  <tr
                    key={rub.id}
                    className={isLow ? 'bg-amber-500/10 dark:bg-amber-500/15' : undefined}
                  >
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-slate-900 dark:text-sky-50">{rub.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Bobot {rub.weight}%
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={entry.score}
                        onChange={(e) =>
                          updateAspekScore(rub.id, { score: clampScore(e.target.value) })
                        }
                        className={`font-score w-24 rounded-lg border px-2.5 py-1.5 text-sm font-bold text-right ${
                          isLow
                            ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200'
                            : 'border-sky-200/90 dark:border-cyan-800/60 bg-white/90 dark:bg-slate-950/75 text-slate-900 dark:text-sky-50'
                        }`}
                      />
                    </td>
                    <td className="py-3 px-3 text-center font-score font-bold text-sky-700 dark:text-cyan-300">
                      {pred.letter}
                    </td>
                    <td className="py-3 px-3">
                      <CheckCrossToggle
                        size="sm"
                        checked={entry.passed}
                        onChange={(val) => updateAspekScore(rub.id, { passed: val })}
                        ariaLabel={`Status tuntas ${rub.name}`}
                      />
                    </td>
                    <td className="py-3 pl-3">
                      <input
                        type="text"
                        value={entry.customNote ?? ''}
                        onChange={(e) => updateAspekScore(rub.id, { customNote: e.target.value })}
                        placeholder={pred.label}
                        className="w-full min-w-[190px] rounded-lg border border-sky-200/70 dark:border-cyan-900/50 bg-white/75 dark:bg-slate-950/60 px-2.5 py-1.5 text-xs text-slate-700 dark:text-sky-100"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* BAGIAN 4: CATATAN PEMBELAJARAN AL-QUR'AN */}
      <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-sky-50">
            04. Catatan Pembelajaran Al-Qur&apos;an
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Target dan capaian Bacaan Wafa, Hafalan, serta catatan penutup untuk orang tua.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
              Bacaan Wafa — Target
            </label>
            <input
              type="text"
              value={draft.notes.wafaTarget}
              onChange={(e) =>
                setDraft({ ...draft, notes: { ...draft.notes, wafaTarget: e.target.value } })
              }
              placeholder="Contoh: Tuntas WAFA 4 Halaman 1 – 44"
              className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
              Bacaan Wafa — Capaian
            </label>
            <input
              type="text"
              value={draft.notes.wafaAchievement}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  notes: { ...draft.notes, wafaAchievement: e.target.value },
                })
              }
              placeholder="Contoh: Tuntas WAFA 4 Halaman 44 (Lanjut WAFA 5)"
              className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
              Hafalan — Target
            </label>
            <input
              type="text"
              value={draft.notes.hafalanTarget}
              onChange={(e) =>
                setDraft({ ...draft, notes: { ...draft.notes, hafalanTarget: e.target.value } })
              }
              placeholder="Contoh: Juz 30 (An-Naba' s.d. 'Abasa)"
              className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
              Hafalan — Capaian
            </label>
            <input
              type="text"
              value={draft.notes.hafalanAchievement}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  notes: { ...draft.notes, hafalanAchievement: e.target.value },
                })
              }
              placeholder="Contoh: Hafal lancar An-Naba', An-Nazi'at, dan 'Abasa"
              className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-sky-100">
            Catatan Penutup Ustadz / Ustadzah
          </label>
          <textarea
            rows={3}
            value={draft.notes.closingNote}
            onChange={(e) =>
              setDraft({ ...draft, notes: { ...draft.notes, closingNote: e.target.value } })
            }
            placeholder="Tuliskan apresiasi, perkembangan adab tilawah, dan saran murojaah di rumah…"
            className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
          />
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saveProgress !== null}
            className="prism-cta inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-white cursor-pointer"
          >
            <Save className="h-4 w-4" />
            <span>Simpan Nilai Siswa</span>
          </button>
        </div>
      </section>
    </div>
  );
};
