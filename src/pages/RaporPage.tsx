import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Calendar,
  Check,
  ClipboardEdit,
  CloudUpload,
  ExternalLink,
  FileSignature,
  FileText,
  FolderKanban,
  Palette,
  Printer,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { gasApi } from '../services/gasApi';
import {
  FIXED_CLOSING_NOTE,
  inferReadingMethod,
  normalizeRaporLayout,
  resolveArabicFontCss,
  resolveIndoFontCss,
} from '../data/seedData';
import {
  calculateAspekSummary,
  calculateSurahScore,
  calculateTahfidzSummary,
  calculateTilawahSummary,
  findStudentAssessment,
  formatIndonesianDateFromIso,
  formatPersonName,
  getPredicate,
  hasArabicChars,
  parseIndonesianDateToIso,
  resolveSyncedAspekScores,
} from '../utils/formatters';
import { DotsElasticLoader, StripedProgressBar } from '../components/ui/Loaders';
import { OnOffLabelToggle } from '../components/ui/Toggles';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ColorPickerPanel } from '../components/ui/ColorPickerPanel';
import { RaporLayoutSettings, RaporPaperSize } from '../types/bthq';

type RaporControlTab = 'filter' | 'ttd' | 'warna';

function getPageSizeCss(paperSize: RaporPaperSize): string {
  if (paperSize === 'F4') return '215mm 330mm';
  if (paperSize === 'Letter') return '216mm 279mm';
  return '210mm 297mm'; // A4
}

export const RaporPage: React.FC = () => {
  const {
    db,
    currentUser,
    activeSemester,
    effectiveGasUrl,
    saveAssessment,
    saveSchoolSettings,
    upsertTeacher,
    showToast,
  } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [controlTab, setControlTab] = useState<RaporControlTab>('filter');
  const [archiveProgress, setArchiveProgress] = useState<number | null>(null);
  const [uploadingTtd, setUploadingTtd] = useState<'kepsek' | 'guru' | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string>('all');
  const [confirmClearTtd, setConfirmClearTtd] = useState<'kepsek' | 'guru' | null>(null);
  const [dateSavedNotice, setDateSavedNotice] = useState(false);
  const [colorSavedNotice, setColorSavedNotice] = useState(false);
  const [layoutDraft, setLayoutDraft] = useState<RaporLayoutSettings>(() =>
    normalizeRaporLayout(db.settings.raporLayout)
  );
  const raporRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setLayoutDraft(normalizeRaporLayout(db.settings.raporLayout));
  }, [db.settings.raporLayout]);

  const isSuperadmin = currentUser?.role === 'superadmin';
  const studentNameMode = db.settings.nameCaseMode || 'CAPS';
  const teacherNameMode = db.settings.teacherNameCaseMode || 'PROPER';
  const maxScore = db.settings.tilawahBenchmark || 95;
  const layout = normalizeRaporLayout(layoutDraft);
  const indoFontCss = resolveIndoFontCss(layout.indoFontFamily);
  const arabicFontCss = resolveArabicFontCss(layout.arabicFontFamily);

  const handleChangeRaporColors = (patch: Partial<RaporLayoutSettings>) => {
    setLayoutDraft((prev) => ({
      ...normalizeRaporLayout(prev),
      ...patch,
    }));
  };

  const handleSaveRaporColors = () => {
    const nextLayout = normalizeRaporLayout(layoutDraft);
    void saveSchoolSettings({
      ...db.settings,
      raporLayout: nextLayout,
    });
    setColorSavedNotice(true);
    window.setTimeout(() => setColorSavedNotice(false), 1600);
  };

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
  const assessment = student
    ? findStudentAssessment(db.assessments, student.id, activeSemester)
    : undefined;

  // Pemilik rapor (untuk guru: selalu dirinya sendiri; untuk superadmin: guru pemilik siswa)
  const teacher = useMemo(() => {
    if (!isSuperadmin && currentUser?.role === 'guru') {
      return db.teachers.find((t) => t.id === currentUser.id) || currentUser;
    }
    if (!student) return undefined;
    const grp = db.groups.find((g) => g.id === student.groupId);
    const ownerId = student.teacherId || grp?.teacherId;
    return ownerId ? db.teachers.find((t) => t.id === ownerId) : undefined;
  }, [student, db.teachers, db.groups, isSuperadmin, currentUser]);

  // Tanggal rapor pribadi masing-masing guru (fallback ke default sekolah)
  const effectiveReportDate = teacher?.reportDate?.trim() || db.settings.reportDate || '';
  const [reportDateInput, setReportDateInput] = useState<string>(effectiveReportDate);

  useEffect(() => {
    setReportDateInput(effectiveReportDate);
  }, [effectiveReportDate, teacher?.id]);

  const handleSaveReportDate = () => {
    const cleaned = reportDateInput.trim();
    if (teacher) {
      void upsertTeacher({ ...teacher, reportDate: cleaned });
    } else if (isSuperadmin) {
      void saveSchoolSettings({ ...db.settings, reportDate: cleaned || db.settings.reportDate });
    }
    setDateSavedNotice(true);
    window.setTimeout(() => setDateSavedNotice(false), 1500);
  };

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

  const syncedAspekScores = useMemo(
    () =>
      assessment
        ? resolveSyncedAspekScores(assessment, db.rubricItems, db.predicateRules, db.settings.kkm)
        : [],
    [assessment, db.rubricItems, db.predicateRules, db.settings.kkm]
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
        ? calculateAspekSummary(syncedAspekScores, db.rubricItems, db.predicateRules)
        : null,
    [assessment, syncedAspekScores, db.rubricItems, db.predicateRules]
  );

  const tilawahFashohah = useMemo(() => {
    if (!assessment) return 0;
    const rub = tilawahRubrics.find((r) => r.code === 'TIL_FASHOHAH') || tilawahRubrics[0];
    return rub ? assessment.tilawahScores.find((s) => s.rubricId === rub.id)?.score ?? 0 : 0;
  }, [assessment, tilawahRubrics]);

  const tilawahTajwid = useMemo(() => {
    if (!assessment) return 0;
    const rub = tilawahRubrics.find((r) => r.code === 'TIL_TAJWID') || tilawahRubrics[1];
    return rub ? assessment.tilawahScores.find((s) => s.rubricId === rub.id)?.score ?? 0 : 0;
  }, [assessment, tilawahRubrics]);

  const tilawahKelancaran = useMemo(() => {
    if (!assessment) return 0;
    const rub = tilawahRubrics.find((r) => r.code === 'TIL_KELANCARAN') || tilawahRubrics[2];
    return rub ? assessment.tilawahScores.find((s) => s.rubricId === rub.id)?.score ?? 0 : 0;
  }, [assessment, tilawahRubrics]);

  const readingMethod = assessment
    ? inferReadingMethod(assessment.tilawahLevel, assessment.readingMethod)
    : 'wafa';
  const readingNoteHeader =
    readingMethod === 'dirosa_anak' ? 'Bacaan Dirosa Anak :' : 'Bacaan Wafa :';

  // TTD Guru strictly belongs to each individual teacher (no generic fallback mixing teachers)
  const activeTeacherSignature = teacher?.signatureUrl || '';
  // TTD Kepala Sekolah is 1 shared signature across all teacher accounts
  const activePrincipalSignature = db.settings.principalSignatureUrl || '';

  const readImageFile = (file: File, onLoad: (dataUrl: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onLoad(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadSignature = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'kepsek' | 'guru'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (target === 'guru' && !teacher) {
      showToast(
        'info',
        'Siswa ini belum terhubung ke guru tertentu. Pilih guru di menu Pengaturan untuk mengunggah TTD guru.'
      );
      e.target.value = '';
      return;
    }

    setUploadingTtd(target);
    readImageFile(file, async (dataUrl) => {
      try {
        if (target === 'kepsek') {
          await saveSchoolSettings({
            ...db.settings,
            principalSignatureUrl: dataUrl,
            showPrincipalSignature: true,
          });
          showToast(
            'success',
            'TTD Kepala Sekolah tersimpan dan otomatis berlaku untuk seluruh akun guru.'
          );
        } else if (teacher) {
          await upsertTeacher({ ...teacher, signatureUrl: dataUrl });
          if (!db.settings.showTeacherSignature) {
            await saveSchoolSettings({ ...db.settings, showTeacherSignature: true });
          }
        }
      } finally {
        setUploadingTtd(null);
      }
    });
    e.target.value = '';
  };

  const executeClearSignature = async (target: 'kepsek' | 'guru') => {
    setConfirmClearTtd(null);
    setUploadingTtd(target);
    try {
      if (target === 'kepsek') {
        await saveSchoolSettings({
          ...db.settings,
          principalSignatureUrl: '',
          showPrincipalSignature: false,
        });
      } else if (teacher) {
        await upsertTeacher({ ...teacher, signatureUrl: '' });
      }
    } finally {
      setUploadingTtd(null);
    }
  };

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
      .replace('{TAHUN}', db.settings.academicYear.replace(/[/\s]+/g, '-'))
      .replace('{SEMESTER}', activeSemester)
      .replace('{KELAS}', student.className)
      .replace('{NAMA}', student.name.replace(/\s+/g, '_'));

    setArchiveProgress(62);
    try {
      const res = await gasApi.archiveReportHtml(effectiveGasUrl, {
        studentId: student.id,
        studentName: student.name,
        className: student.className,
        semester: activeSemester,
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
      <div className="prism-glass rounded-2xl p-8 sm:p-10 text-center space-y-3">
        <p className="text-base font-bold text-slate-900 dark:text-sky-50">
          Belum ada data siswa untuk dicetak rapornya.
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Buat Kelas / Kelompok dan tambahkan siswa terlebih dahulu, kemudian isi nilai BTHQ-nya.
        </p>
        <Link
          to="/people"
          className="prism-cta inline-flex items-center gap-2 rounded-xl px-5 h-11 text-xs font-semibold text-white"
        >
          <FolderKanban className="h-4 w-4" />
          <span>Buka Kelas &amp; Siswa</span>
        </Link>
      </div>
    );
  }

  // Granular typography, color theme & page CSS rules
  const pageSizeCss = getPageSizeCss(layout.paperSize);
  const dynamicRaporStyles = `
    .rapor-sheet-themed {
      font-family: ${indoFontCss};
      font-size: ${layout.tableBodyFontSizePt}pt;
    }
    .rapor-sheet-themed .rapor-kop {
      font-size: ${layout.kopFontSizePt}pt;
    }
    .rapor-sheet-themed .rapor-kop-sub {
      font-size: ${Math.max(7, layout.kopFontSizePt - 0.5)}pt;
    }
    .rapor-sheet-themed .rapor-kop-arabic {
      font-family: ${arabicFontCss};
      font-size: ${layout.arabicKopFontSizePt}pt;
    }
    .rapor-sheet-themed .rapor-kop-arabic-sub {
      font-family: ${arabicFontCss};
      font-size: ${Math.max(8, layout.arabicKopFontSizePt - 1)}pt;
    }
    .rapor-sheet-themed .rapor-section-title {
      font-size: ${layout.tableBodyFontSizePt}pt;
      color: ${layout.sectionTitleColor} !important;
    }
    .rapor-sheet-themed .rapor-cyan-head,
    .rapor-sheet-themed .rapor-cyan-head th {
      background-color: ${layout.tableHeaderBgColor} !important;
      color: ${layout.tableHeaderTextColor} !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .rapor-sheet-themed .rapor-summary-row,
    .rapor-sheet-themed .rapor-summary-row td {
      background-color: ${layout.summaryRowBgColor} !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .rapor-sheet-themed header,
    .rapor-sheet-themed table,
    .rapor-sheet-themed th,
    .rapor-sheet-themed td,
    .rapor-sheet-themed .rapor-border-box,
    .rapor-sheet-themed .rapor-border-line {
      border-color: ${layout.tableBorderColor} !important;
    }
    .rapor-sheet-themed .rapor-table-head th {
      font-size: ${layout.tableHeaderFontSizePt}pt;
    }
    .rapor-sheet-themed .rapor-table-body td {
      font-size: ${layout.tableBodyFontSizePt}pt;
    }
    .rapor-sheet-themed .rapor-footer-block {
      font-size: ${layout.footerFontSizePt}pt;
    }
    .rapor-sheet-themed .rapor-arabic {
      font-family: ${arabicFontCss};
      font-size: ${layout.arabicFontSizePt}pt;
    }
    .rapor-sheet-themed .rapor-arabic-sm {
      font-family: ${arabicFontCss};
      font-size: ${Math.max(8, layout.arabicFontSizePt - 1.5)}pt;
    }
    @media print {
      @page {
        size: ${pageSizeCss};
        margin: ${layout.marginTopMm}mm ${layout.marginRightMm}mm ${layout.marginBottomMm}mm ${layout.marginLeftMm}mm;
      }
      .rapor-sheet-themed {
        padding: 0 !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    }
  `;

  return (
    <div className="space-y-4">
      <style>{dynamicRaporStyles}</style>

      {/* Compact Tabbed Control Header */}
      <section className="no-print prism-glass rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-sky-100/80 dark:bg-slate-900/80 border border-sky-200/60 dark:border-cyan-900/50 self-start">
            <button
              type="button"
              onClick={() => setControlTab('filter')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-all ${
                controlTab === 'filter'
                  ? 'bg-white dark:bg-sky-900/80 text-sky-800 dark:text-cyan-200 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-sky-100'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Pilih Rapor &amp; Tanggal</span>
            </button>
            <button
              type="button"
              onClick={() => setControlTab('ttd')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-all ${
                controlTab === 'ttd'
                  ? 'bg-white dark:bg-sky-900/80 text-sky-800 dark:text-cyan-200 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-sky-100'
              }`}
            >
              <FileSignature className="h-3.5 w-3.5" />
              <span>Tanda Tangan</span>
            </button>
            <button
              type="button"
              onClick={() => setControlTab('warna')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-all ${
                controlTab === 'warna'
                  ? 'bg-white dark:bg-sky-900/80 text-sky-800 dark:text-cyan-200 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-sky-100'
              }`}
            >
              <Palette className="h-3.5 w-3.5" />
              <span>Warna Rapor</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/grading?student=${student.id}`}
              className="inline-flex items-center gap-1.5 h-10 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/85 dark:bg-slate-900/75 px-3.5 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <ClipboardEdit className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
              <span>Ubah Nilai</span>
            </Link>

            {assessment && effectiveGasUrl && (
              <button
                type="button"
                onClick={() => void handleArchiveReport()}
                disabled={archiveProgress !== null}
                className="inline-flex items-center gap-1.5 h-10 rounded-xl border border-teal-300/80 dark:border-teal-700/60 bg-teal-50/90 dark:bg-teal-950/50 px-3.5 text-xs font-semibold text-teal-800 dark:text-teal-200 hover:bg-teal-100/80 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <CloudUpload className="h-4 w-4" />
                <span>Simpan Arsip</span>
              </button>
            )}

            <button
              type="button"
              onClick={handlePrint}
              disabled={!assessment}
              className="prism-cta inline-flex items-center gap-2 h-10 rounded-xl px-4 text-xs font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Printer className="h-4 w-4" />
              <span>Cetak / PDF ({layout.paperSize})</span>
            </button>
          </div>
        </div>

        {/* TAB 1: PILIH KELOMPOK, SISWA & TANGGAL RAPOR GURU */}
        {controlTab === 'filter' && (
          <div key="tab-filter" className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end animate-tab-enter">
            <div className="md:col-span-3 min-w-0">
              <label
                htmlFor="rapor-group-select"
                className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5 leading-4"
              >
                1. Kelompok
              </label>
              <select
                id="rapor-group-select"
                value={selectedGroupId}
                onChange={(e) => setSelectedGroupId(e.target.value)}
                className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-semibold text-slate-900 dark:text-sky-50 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              >
                <option value="all">Semua Kelompok</option>
                {scopedGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4 min-w-0">
              <label
                htmlFor="rapor-student-select"
                className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5 leading-4"
              >
                2. Pilih Siswa
              </label>
              <select
                id="rapor-student-select"
                value={student.id}
                onChange={(e) => setSearchParams({ student: e.target.value })}
                className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-semibold text-slate-900 dark:text-sky-50 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              >
                {activeStudents.map((st) => (
                  <option key={st.id} value={st.id}>
                    {formatPersonName(st.name, studentNameMode)} — Kelas {st.className}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-5 min-w-0">
              <label
                htmlFor="rapor-date-text"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5 leading-4"
              >
                <Calendar className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-400" />
                <span>3. Tanggal Rapor ({db.settings.city})</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="rapor-date-text"
                  type="text"
                  value={reportDateInput}
                  onChange={(e) => setReportDateInput(e.target.value)}
                  placeholder="Contoh: 18 Desember 2026"
                  className="prism-control flex-1 min-w-0 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-semibold text-slate-900 dark:text-sky-50 focus:border-sky-500 focus:outline-none"
                />
                <input
                  type="date"
                  aria-label="Pilih tanggal dari kalender"
                  value={parseIndonesianDateToIso(reportDateInput)}
                  onChange={(e) => {
                    const formatted = formatIndonesianDateFromIso(e.target.value);
                    if (formatted) setReportDateInput(formatted);
                  }}
                  className="prism-control w-11 shrink-0 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-2 text-xs text-slate-700 dark:text-sky-100 cursor-pointer"
                  title="Pilih dari kalender"
                />
                <button
                  type="button"
                  onClick={handleSaveReportDate}
                  className="inline-flex items-center gap-1 h-11 shrink-0 rounded-xl border border-sky-300/80 dark:border-cyan-700/60 bg-sky-50/90 dark:bg-sky-950/60 px-3 text-xs font-bold text-sky-800 dark:text-cyan-200 hover:bg-sky-100 cursor-pointer whitespace-nowrap"
                >
                  {dateSavedNotice ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>{dateSavedNotice ? 'Disimpan' : 'Simpan'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: TTD OPSIONAL GURU (PER-GURU) & KEPALA SEKOLAH (BERSAMA SEMUA GURU) */}
        {controlTab === 'ttd' && (
          <div key="tab-ttd" className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-tab-enter">
            {/* TTD Kepala Sekolah (1 Bersama untuk Seluruh Guru) */}
            <div className="rounded-xl border border-sky-200/70 dark:border-cyan-900/50 bg-white/60 dark:bg-slate-950/50 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-sky-50">
                    TTD Kepala Satuan Pendidikan (Bersama)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {formatPersonName(db.settings.principalName || 'Kepala Sekolah', teacherNameMode)} · Dipakai bersama di semua akun guru
                  </p>
                </div>
                <OnOffLabelToggle
                  checked={Boolean(db.settings.showPrincipalSignature)}
                  onChange={(val) =>
                    void saveSchoolSettings({ ...db.settings, showPrincipalSignature: val })
                  }
                  ariaLabel="Tampilkan TTD Kepala Sekolah di rapor"
                />
              </div>

              <div className="flex items-center gap-3">
                <div className="h-14 w-28 rounded-lg border border-dashed border-sky-300 dark:border-cyan-800 bg-white flex items-center justify-center p-1 shrink-0 overflow-hidden">
                  {uploadingTtd === 'kepsek' ? (
                    <DotsElasticLoader />
                  ) : activePrincipalSignature ? (
                    <img
                      src={activePrincipalSignature}
                      alt="TTD Kepala Sekolah"
                      className="max-h-12 max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-[10px] text-slate-400">Belum ada TTD</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 h-9 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-sky-50/90 dark:bg-slate-900 px-3 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-100 cursor-pointer whitespace-nowrap">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{activePrincipalSignature ? 'Ganti TTD' : 'Unggah TTD'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleUploadSignature(e, 'kepsek')}
                    />
                  </label>
                  {activePrincipalSignature && (
                    <button
                      type="button"
                      onClick={() => setConfirmClearTtd('kepsek')}
                      className="inline-flex items-center gap-1 h-9 rounded-xl border border-rose-200 dark:border-rose-900/50 px-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* TTD Pengajar Al-Qur'an (Khusus Masing-masing Guru) */}
            <div className="rounded-xl border border-sky-200/70 dark:border-cyan-900/50 bg-white/60 dark:bg-slate-950/50 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-sky-50">
                    {isSuperadmin
                      ? 'TTD Pengajar Al-Qur\'an (Milik Guru Siswa Ini)'
                      : 'TTD Pengajar Al-Qur\'an (TTD Pribadi Anda)'}
                  </p>
                  <p className="text-[11px] font-semibold text-sky-700 dark:text-cyan-300">
                    {teacher
                      ? `Milik: ${formatPersonName(teacher.name, teacherNameMode)}`
                      : 'Belum terhubung ke guru tertentu'}
                  </p>
                </div>
                <OnOffLabelToggle
                  checked={Boolean(db.settings.showTeacherSignature)}
                  onChange={(val) =>
                    void saveSchoolSettings({ ...db.settings, showTeacherSignature: val })
                  }
                  ariaLabel="Tampilkan TTD Pengajar di rapor"
                />
              </div>

              <div className="flex items-center gap-3">
                <div className="h-14 w-28 rounded-lg border border-dashed border-sky-300 dark:border-cyan-800 bg-white flex items-center justify-center p-1 shrink-0 overflow-hidden">
                  {uploadingTtd === 'guru' ? (
                    <DotsElasticLoader />
                  ) : activeTeacherSignature ? (
                    <img
                      src={activeTeacherSignature}
                      alt="TTD Pengajar"
                      className="max-h-12 max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-[10px] text-slate-400">Belum ada TTD</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {teacher ? (
                    <>
                      <label className="inline-flex items-center gap-1.5 h-9 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-sky-50/90 dark:bg-slate-900 px-3 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-100 cursor-pointer whitespace-nowrap">
                        <Upload className="h-3.5 w-3.5" />
                        <span>{activeTeacherSignature ? 'Ganti TTD' : 'Unggah TTD'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => handleUploadSignature(e, 'guru')}
                        />
                      </label>
                      {activeTeacherSignature && (
                        <button
                          type="button"
                          onClick={() => setConfirmClearTtd('guru')}
                          className="inline-flex items-center gap-1 h-9 rounded-xl border border-rose-200 dark:border-rose-900/50 px-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <Link
                      to="/settings"
                      className="text-[11px] font-semibold text-sky-700 dark:text-cyan-300 hover:underline"
                    >
                      Pilih &amp; atur TTD guru di menu Pengaturan →
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PENGATURAN WARNA RAPOR (PALETTE + LINGKARAN/KOTAK TITIK WARNA) */}
        {controlTab === 'warna' && (
          <div key="tab-warna" className="animate-tab-enter">
            <ColorPickerPanel
              layout={layout}
              onChangeColors={handleChangeRaporColors}
              onSaveColors={handleSaveRaporColors}
              savedNotice={colorSavedNotice}
            />
          </div>
        )}
      </section>

      {archiveProgress !== null && (
        <div className="no-print prism-glass rounded-2xl p-4">
          <StripedProgressBar
            progress={archiveProgress}
            label="Menyiapkan salinan dokumen Rapor BTHQ…"
          />
        </div>
      )}

      {assessment?.driveArchiveUrl && (
        <div className="no-print prism-glass rounded-xl px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-700 dark:text-sky-100">
            Salinan arsip rapor telah tersimpan.
          </span>
          <a
            href={assessment.driveArchiveUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-cyan-300 hover:underline whitespace-nowrap"
          >
            <span>Buka Salinan</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}

      {!assessment ? (
        <div className="prism-glass rounded-2xl p-8 sm:p-10 text-center space-y-3">
          <p className="text-base font-bold text-slate-900 dark:text-sky-50">
            Nilai BTHQ untuk {formatPersonName(student.name, studentNameMode)} (
            {activeSemester === 'Ganjil' ? 'Semester 1' : 'Semester 2'}) belum diisi.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Silakan lengkapi nilai Tilawah, Tahfidz, Nilai Khot, dan Gemar Tilawah terlebih dahulu.
          </p>
          <Link
            to={`/grading?student=${student.id}`}
            className="prism-cta inline-flex items-center gap-2 rounded-xl px-5 h-11 text-xs font-semibold text-white"
          >
            <ClipboardEdit className="h-4 w-4" />
            <span>Isi Nilai Sekarang</span>
          </Link>
        </div>
      ) : (
        /* OFFICIAL BILINGUAL RAPOR DOCUMENT */
        <div className="rapor-scroll-wrap overflow-x-auto pb-2">
          <article
            ref={raporRef}
            style={{
              padding: `${layout.marginTopMm}mm ${layout.marginRightMm}mm ${layout.marginBottomMm}mm ${layout.marginLeftMm}mm`,
            }}
            className="rapor-sheet rapor-sheet-themed mx-auto min-w-[720px] max-w-[820px] rounded-2xl bg-white text-black border border-slate-300 shadow-xl space-y-3.5 leading-snug transition-colors"
          >
            {/* KOP SURAT 3 KOLOM BILINGUAL (Indonesia - Logo - Arab) */}
            <header className="grid grid-cols-[1fr_76px_1fr] items-center gap-2 border-b-[3px] border-double border-black pb-2.5">
              <div className="rapor-kop text-center leading-tight space-y-0.5">
                <p className="font-bold tracking-tight uppercase">
                  LAPORAN HASIL BELAJAR AL-QUR&apos;AN
                </p>
                <p className="font-extrabold uppercase">{db.settings.schoolName}</p>
                <p className="rapor-kop-sub font-bold uppercase">
                  TAHUN PELAJARAN {db.settings.academicYear}
                </p>
              </div>

              <div className="flex items-center justify-center">
                <img
                  src={db.settings.logoUrl || './pwa-192x192.png'}
                  alt={db.settings.schoolName}
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 object-contain"
                />
              </div>

              <div className="rapor-kop-arabic text-center leading-tight space-y-0.5" dir="rtl">
                <p className="font-bold">كشف درجات تعليم القرآن</p>
                <p className="rapor-kop-arabic-sub font-bold">{db.settings.arabicSchoolName}</p>
                <p className="rapor-kop-arabic-sub font-bold">
                  السنة الدراسية {db.settings.arabicAcademicYear || db.settings.academicYear}
                </p>
              </div>
            </header>

            {/* IDENTITAS SISWA */}
            <section className="pt-0.5">
              <table className="w-full font-bold">
                <tbody>
                  <tr>
                    <td className="w-24 py-0.5">NAMA</td>
                    <td className="w-3 py-0.5">:</td>
                    <td className="py-0.5">{formatPersonName(student.name, studentNameMode)}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5">KELAS</td>
                    <td className="py-0.5">:</td>
                    <td className="py-0.5 uppercase">{student.className}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5">SEMESTER</td>
                    <td className="py-0.5">:</td>
                    <td className="py-0.5 uppercase">
                      {activeSemester === 'Ganjil' ? '1 / GANJIL' : '2 / GENAP'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>

            {/* 1. TILAWAH / MENGAJI */}
            <section className="space-y-1">
              <div className="rapor-section-title flex items-baseline justify-between font-bold">
                <span>1. TILAWAH / MENGAJI</span>
                <span className="rapor-arabic" dir="rtl">
                  (تلاوة)
                </span>
              </div>
              <table className="w-full border-collapse border border-black text-center">
                <thead className="rapor-table-head">
                  <tr className="rapor-cyan-head font-bold">
                    <th rowSpan={2} className="border border-black px-1.5 py-1 w-9">
                      No
                    </th>
                    <th rowSpan={2} className="border border-black px-2 py-1 w-32">
                      <div>Level Bacaan</div>
                      <div className="rapor-arabic-sm">(مستوى)</div>
                    </th>
                    <th className="border border-black px-1.5 py-1 w-20">
                      <div>Fashohah</div>
                      <div className="rapor-arabic-sm">(فصاحة)</div>
                    </th>
                    <th className="border border-black px-1.5 py-1 w-20">
                      <div>Tajwid</div>
                      <div className="rapor-arabic-sm">(تجويد)</div>
                    </th>
                    <th className="border border-black px-1.5 py-1 w-22">
                      <div>Kelancaran</div>
                      <div className="rapor-arabic-sm">(القراءة)</div>
                    </th>
                    <th colSpan={2} className="border border-black px-1.5 py-1">
                      Nilai
                    </th>
                    <th rowSpan={2} className="border border-black px-2 py-1 w-36">
                      <div>Keterangan</div>
                      <div className="rapor-arabic-sm">(تقدير)</div>
                    </th>
                  </tr>
                  <tr className="rapor-cyan-head font-bold">
                    <th className="border border-black py-0.5 font-score">{maxScore}</th>
                    <th className="border border-black py-0.5 font-score">{maxScore}</th>
                    <th className="border border-black py-0.5 font-score">{maxScore}</th>
                    <th className="border border-black px-2 py-0.5 w-14">Angka</th>
                    <th className="border border-black px-2 py-0.5 w-12">Huruf</th>
                  </tr>
                </thead>
                <tbody className="rapor-table-body">
                  <tr>
                    <td className="border border-black py-1 font-score">1</td>
                    <td className="border border-black px-2 py-1 font-semibold">
                      {assessment.tilawahLevel || 'Wafa 1'}
                    </td>
                    <td className="border border-black py-1 font-score">{tilawahFashohah}</td>
                    <td className="border border-black py-1 font-score">{tilawahTajwid}</td>
                    <td className="border border-black py-1 font-score">{tilawahKelancaran}</td>
                    <td className="border border-black py-1 font-score font-bold">
                      {Math.round(tilawahSummary?.average || 0)}
                    </td>
                    <td className="border border-black py-1 font-bold">
                      {tilawahSummary?.predicate.letter}
                    </td>
                    <td className="border border-black px-2 py-1">
                      {(() => {
                        const ket =
                          tilawahSummary?.predicate.arabicLabel || tilawahSummary?.predicate.label || '';
                        return (
                          <span
                            className={
                              hasArabicChars(ket) ? 'rapor-arabic font-bold' : 'font-bold'
                            }
                          >
                            {ket}
                          </span>
                        );
                      })()}
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>

            {/* 2. TAHFIDZ / HAFALAN */}
            <section className="space-y-1">
              <div className="rapor-section-title flex items-baseline justify-between font-bold">
                <span>2. TAHFIDZ / HAFALAN</span>
                <span className="rapor-arabic" dir="rtl">
                  (تحفيظ)
                </span>
              </div>
              <table className="w-full border-collapse border border-black text-center">
                <thead className="rapor-table-head">
                  <tr className="rapor-cyan-head font-bold">
                    <th rowSpan={2} className="border border-black px-1.5 py-1 w-9">
                      No
                    </th>
                    <th rowSpan={2} className="border border-black px-2 py-1 w-32">
                      <div>Surah</div>
                      <div className="rapor-arabic-sm">(سورة)</div>
                    </th>
                    <th className="border border-black px-1.5 py-1 w-20">
                      <div>Fashohah</div>
                      <div className="rapor-arabic-sm">(فصاحة)</div>
                    </th>
                    <th className="border border-black px-1.5 py-1 w-20">
                      <div>Tajwid</div>
                      <div className="rapor-arabic-sm">(تجويد)</div>
                    </th>
                    <th className="border border-black px-1.5 py-1 w-22">
                      <div>Kelancaran</div>
                      <div className="rapor-arabic-sm">(إتقان الحفظ)</div>
                    </th>
                    <th colSpan={2} className="border border-black px-1.5 py-1">
                      Nilai
                    </th>
                    <th rowSpan={2} className="border border-black px-2 py-1 w-36">
                      <div>Keterangan</div>
                      <div className="rapor-arabic-sm">(تقدير)</div>
                    </th>
                  </tr>
                  <tr className="rapor-cyan-head font-bold">
                    <th className="border border-black py-0.5 font-score">{maxScore}</th>
                    <th className="border border-black py-0.5 font-score">{maxScore}</th>
                    <th className="border border-black py-0.5 font-score">{maxScore}</th>
                    <th className="border border-black px-2 py-0.5 w-14">Angka</th>
                    <th className="border border-black px-2 py-0.5 w-12">Huruf</th>
                  </tr>
                </thead>
                <tbody className="rapor-table-body">
                  {assessment.tahfidzSurahs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="border border-black py-2 text-slate-500 italic">
                        Belum ada data surah hafalan yang diinput.
                      </td>
                    </tr>
                  ) : (
                    assessment.tahfidzSurahs.map((sur, idx) => {
                      const avg = Math.round(calculateSurahScore(sur));
                      const pred = getPredicate(avg, db.predicateRules);
                      return (
                        <tr key={sur.id}>
                          <td className="border border-black py-1 font-score">{idx + 1}</td>
                          <td className="border border-black px-2 py-1 rapor-arabic font-bold">
                            {sur.surahName}
                          </td>
                          <td className="border border-black py-1 font-score">{sur.fashohah}</td>
                          <td className="border border-black py-1 font-score">{sur.tajwid}</td>
                          <td className="border border-black py-1 font-score">{sur.kelancaran}</td>
                          <td className="border border-black py-1 font-score font-bold">{avg}</td>
                          <td className="border border-black py-1 font-bold">{pred.letter}</td>
                          <td className="border border-black px-2 py-1">
                            {(() => {
                              const ket = pred.arabicLabel || pred.label;
                              return (
                                <span
                                  className={
                                    hasArabicChars(ket) ? 'rapor-arabic font-bold' : 'font-bold'
                                  }
                                >
                                  {ket}
                                </span>
                              );
                            })()}
                          </td>
                        </tr>
                      );
                    })
                  )}
                  <tr className="rapor-summary-row font-bold">
                    <td colSpan={5} className="border border-black py-1 tracking-wide">
                      RATA- RATA
                    </td>
                    <td className="border border-black py-1 font-score">
                      {Math.round(tahfidzSummary?.average || 0)}
                    </td>
                    <td className="border border-black py-1">
                      {tahfidzSummary?.predicate.letter}
                    </td>
                    <td className="border border-black px-2 py-1">
                      {(() => {
                        const ket =
                          tahfidzSummary?.predicate.arabicLabel || tahfidzSummary?.predicate.label || '';
                        return (
                          <span className={hasArabicChars(ket) ? 'rapor-arabic' : ''}>{ket}</span>
                        );
                      })()}
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>

            {/* 3. ASPEK PEMBELAJARAN AL-QUR'AN */}
            <section className="space-y-1">
              <div className="rapor-section-title flex items-baseline justify-between font-bold">
                <span>3. ASPEK PEMBELAJARAN AL-QUR&apos;AN</span>
                <span className="rapor-arabic" dir="rtl">
                  (جوانب تعليم القرآن)
                </span>
              </div>
              <table className="w-full border-collapse border border-black text-center">
                <thead className="rapor-table-head">
                  <tr className="rapor-cyan-head font-bold">
                    <th rowSpan={2} className="border border-black px-1.5 py-1 w-9">
                      No
                    </th>
                    <th rowSpan={2} className="border border-black px-3 py-1">
                      <div>Item Penilaian</div>
                      <div className="rapor-arabic-sm">(عناصر التقييم)</div>
                    </th>
                    <th colSpan={2} className="border border-black px-2 py-1 w-28">
                      Nilai
                    </th>
                    <th rowSpan={2} className="border border-black px-2 py-1 w-40">
                      <div>Keterangan</div>
                      <div className="rapor-arabic-sm">(تقدير)</div>
                    </th>
                  </tr>
                  <tr className="rapor-cyan-head font-bold">
                    <th className="border border-black px-2 py-0.5 w-14">Angka</th>
                    <th className="border border-black px-2 py-0.5 w-14">Huruf</th>
                  </tr>
                </thead>
                <tbody className="rapor-table-body">
                  {aspekRubrics.map((rub, idx) => {
                    const entry = syncedAspekScores.find((s) => s.rubricId === rub.id);
                    const isNA = Boolean(entry?.notApplicable);
                    const val = entry?.score ?? 0;
                    const pred = getPredicate(val, db.predicateRules);
                    return (
                      <tr key={rub.id}>
                        <td className="border border-black py-1 font-score">{idx + 1}</td>
                        <td className="border border-black px-3 py-1 text-left">
                          <div className="flex items-center justify-between gap-2">
                            <span>{rub.name}</span>
                            {rub.arabicName && (
                              <span className="rapor-arabic" dir="rtl">
                                ({rub.arabicName})
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="border border-black py-1 font-score font-semibold">
                          {isNA ? '' : val}
                        </td>
                        <td className="border border-black py-1 font-bold">
                          {isNA ? '' : pred.letter}
                        </td>
                        <td className="border border-black px-2 py-1">
                          {isNA ? (
                            <span>{entry?.customNote?.trim() || rub.defaultNote || '—'}</span>
                          ) : (
                            (() => {
                              const ket = pred.arabicLabel || pred.label;
                              return (
                                <span
                                  className={
                                    hasArabicChars(ket) ? 'rapor-arabic font-bold' : 'font-bold'
                                  }
                                >
                                  {ket}
                                </span>
                              );
                            })()
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="rapor-summary-row font-bold">
                    <td colSpan={2} className="border border-black py-1">
                      Jumlah
                    </td>
                    <td className="border border-black py-1 font-score">
                      {aspekSummary?.total || 0}
                    </td>
                    <td className="border border-black py-1" />
                    <td className="border border-black py-1" />
                  </tr>
                  <tr className="rapor-summary-row font-bold">
                    <td colSpan={2} className="border border-black py-1">
                      Rata-rata
                    </td>
                    <td className="border border-black py-1 font-score">
                      {Math.round(aspekSummary?.average || 0)}
                    </td>
                    <td className="border border-black py-1">
                      {aspekSummary?.predicate.letter}
                    </td>
                    <td className="border border-black px-2 py-1">
                      {(() => {
                        const ket =
                          aspekSummary?.predicate.arabicLabel || aspekSummary?.predicate.label || '';
                        return (
                          <span className={hasArabicChars(ket) ? 'rapor-arabic' : ''}>{ket}</span>
                        );
                      })()}
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>

            {/* 4. CATATAN PEMBELAJARAN AL-QUR'AN (BAGIAN BAWAH) */}
            <section className="space-y-1 rapor-footer-block">
              <div className="rapor-section-title flex items-baseline justify-between font-bold">
                <span>4. CATATAN PEMBELAJARAN AL-QUR&apos;AN</span>
                <span className="rapor-arabic" dir="rtl">
                  (ملاحظات تعليم القرآن)
                </span>
              </div>
              <div className="rapor-border-box border border-black">
                <div className="rapor-cyan-head rapor-border-line grid grid-cols-2 border-b border-black font-bold text-center">
                  <div className="rapor-border-line py-1 border-r border-black">{readingNoteHeader}</div>
                  <div className="py-1">Hafalan :</div>
                </div>
                <div className="rapor-border-line grid grid-cols-2 border-b border-black">
                  <div className="rapor-border-line p-2 border-r border-black space-y-1.5">
                    <div className="grid grid-cols-[62px_10px_1fr] items-start">
                      <span className="font-bold">Target</span>
                      <span>:</span>
                      <span>{assessment.notes.wafaTarget || '—'}</span>
                    </div>
                    <div className="grid grid-cols-[62px_10px_1fr] items-start">
                      <span className="font-bold">Capaian</span>
                      <span>:</span>
                      <span>{assessment.notes.wafaAchievement || '—'}</span>
                    </div>
                  </div>
                  <div className="p-2 space-y-1.5">
                    <div className="grid grid-cols-[62px_10px_1fr] items-start">
                      <span className="font-bold">Target</span>
                      <span>:</span>
                      <span>{assessment.notes.hafalanTarget || '—'}</span>
                    </div>
                    <div className="grid grid-cols-[62px_10px_1fr] items-start">
                      <span className="font-bold">Capaian</span>
                      <span>:</span>
                      <span>{assessment.notes.hafalanAchievement || '—'}</span>
                    </div>
                  </div>
                </div>
                <div className="px-4 py-2 text-center italic">
                  {assessment.notes.closingNote?.trim() || FIXED_CLOSING_NOTE}
                </div>
              </div>
            </section>

            {/* TANDA TANGAN 3 KOLOM (BAGIAN BAWAH, TANPA NIY) */}
            <footer className="rapor-footer-block pt-3 grid grid-cols-3 gap-4">
              {/* Kolom 1: Kepala Satuan Pendidikan */}
              <div className="flex flex-col justify-between min-h-[126px]">
                <div className="leading-tight font-bold">
                  <p>
                    {db.settings.city}, {reportDateInput.trim() || db.settings.reportDate}
                  </p>
                  <p>Mengetahui:</p>
                  <p>{db.settings.principalTitle || 'Kepala Satuan Pendidikan'}</p>
                  <p>{db.settings.schoolName}</p>
                </div>

                <div className="h-14 flex items-center justify-start my-1">
                  {db.settings.showPrincipalSignature && activePrincipalSignature && (
                    <img
                      src={activePrincipalSignature}
                      alt="Tanda Tangan Kepala Sekolah"
                      className="max-h-14 max-w-[140px] object-contain mix-blend-multiply"
                    />
                  )}
                </div>

                <div>
                  <p className="font-bold underline">
                    {formatPersonName(db.settings.principalName, teacherNameMode)}
                  </p>
                </div>
              </div>

              {/* Kolom 2: Pengajar Al-Qur'an */}
              <div className="flex flex-col justify-between text-center min-h-[126px]">
                <div className="leading-tight font-bold pt-6">
                  <p>Pengajar Al-Qur&apos;an</p>
                </div>

                <div className="h-14 flex items-center justify-center my-1">
                  {db.settings.showTeacherSignature && activeTeacherSignature && (
                    <img
                      src={activeTeacherSignature}
                      alt="Tanda Tangan Pengajar"
                      className="max-h-14 max-w-[140px] object-contain mix-blend-multiply"
                    />
                  )}
                </div>

                <div>
                  <p className="font-bold underline">
                    {formatPersonName(teacher?.name || assessment.updatedBy, teacherNameMode)}
                  </p>
                </div>
              </div>

              {/* Kolom 3: Orang Tua/Wali Murid */}
              <div className="flex flex-col justify-between text-center min-h-[126px]">
                <div className="leading-tight font-bold pt-6">
                  <p>Orang Tua/Wali Murid</p>
                </div>

                <div className="h-14 my-1" />

                <div>
                  <p className="font-bold tracking-wider">_________________________</p>
                </div>
              </div>
            </footer>
          </article>
        </div>
      )}

      {/* Confirm Dialog for deleting TTD */}
      <ConfirmDialog
        open={confirmClearTtd !== null}
        title={
          confirmClearTtd === 'kepsek'
            ? 'Hapus TTD Kepala Sekolah?'
            : `Hapus TTD ${teacher ? formatPersonName(teacher.name, teacherNameMode) : 'Pengajar'}?`
        }
        message={
          confirmClearTtd === 'kepsek'
            ? 'TTD Kepala Sekolah dipakai bersama di seluruh akun guru. Jika dihapus, tampilan TTD Kepala Sekolah akan kosong sampai diunggah kembali.'
            : 'Gambar tanda tangan guru ini akan dihapus. Anda tetap dapat mengunggahnya kembali kapan saja.'
        }
        confirmLabel="Ya, Hapus TTD"
        onCancel={() => setConfirmClearTtd(null)}
        onConfirm={() => {
          if (confirmClearTtd) {
            void executeClearSignature(confirmClearTtd);
          }
        }}
      />
    </div>
  );
};
