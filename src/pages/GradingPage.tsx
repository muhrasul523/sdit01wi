import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  CalendarHeart,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderKanban,
  Info,
  ListChecks,
  Lock,
  MessageSquareText,
  PenTool,
  Save,
  Search,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ALL_TAHFIDZ_SURAHS,
  createEmptyAssessment,
  createEmptyGemarTilawahData,
  createEmptyKhotData,
  DIROSA_LEVEL_OPTIONS,
  FIXED_CLOSING_NOTE,
  GEMAR_MONTHS_BY_SEMESTER,
  inferReadingMethod,
  JUZ_29_SURAHS,
  JUZ_30_SURAHS,
  KHOT_PAGE_KEYS,
  normalizeSurahKey,
  normalizeTilawahLevel,
  WAFA_LEVEL_OPTIONS,
} from '../data/seedData';
import {
  GemarTilawahData,
  KhotScoreData,
  ReadingMethod,
  StudentAssessment,
  TahfidzSurahEntry,
} from '../types/bthq';
import {
  calculateAspekSummary,
  calculateGemarTilawahSummary,
  calculateKhotSummary,
  calculateSurahScore,
  calculateTahfidzSummary,
  calculateTilawahSummary,
  findStudentAssessment,
  formatPersonName,
  getPredicate,
  hasArabicChars,
  resolveSyncedAspekScores,
} from '../utils/formatters';
import { NeonToggle, OnOffLabelToggle, SegmentedRadio } from '../components/ui/Toggles';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

type GradingTab = 'tilawah' | 'tahfidz' | 'khot' | 'gemar' | 'aspek' | 'catatan';

const GRADING_TABS: Array<{
  id: GradingTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'tilawah', label: '1. Tilawah', shortLabel: '1. Tilawah', icon: BookOpen },
  { id: 'tahfidz', label: '2. Tahfidz', shortLabel: '2. Tahfidz', icon: Sparkles },
  { id: 'khot', label: '3. Nilai Khot', shortLabel: '3. Khot', icon: PenTool },
  { id: 'gemar', label: '4. Gemar Tilawah', shortLabel: '4. Gemar', icon: CalendarHeart },
  { id: 'aspek', label: '5. Aspek', shortLabel: '5. Aspek', icon: ListChecks },
  { id: 'catatan', label: '6. Catatan', shortLabel: '6. Catatan', icon: MessageSquareText },
];

const GEMAR_CONVERSION_GUIDE: Array<{ score: number; range: string }> = [
  { score: 75, range: '1–2 kali' },
  { score: 76, range: '3–4 kali' },
  { score: 77, range: '5–6 kali' },
  { score: 78, range: '7–8 kali' },
  { score: 79, range: '9–10 kali' },
  { score: 80, range: '11–12 kali' },
  { score: 81, range: '13–14 kali' },
  { score: 82, range: '15–16 kali' },
  { score: 83, range: '17–18 kali' },
  { score: 84, range: '19–20 kali' },
  { score: 85, range: '21–22 kali' },
  { score: 86, range: '23–24 kali' },
  { score: 87, range: '25–26 kali' },
  { score: 88, range: '27–28 kali' },
  { score: 89, range: '29–30 kali' },
  { score: 90, range: '31–32 kali' },
  { score: 91, range: '33–34 kali' },
  { score: 92, range: '35–36 kali' },
  { score: 93, range: '37–38 kali' },
  { score: 94, range: '39 kali' },
  { score: 95, range: '40 kali atau lebih' },
];

function renderKeteranganText(text: string, bold = false) {
  const arabic = hasArabicChars(text);
  return (
    <span
      dir={arabic ? 'rtl' : 'ltr'}
      className={
        arabic
          ? `font-arabic text-base ${bold ? 'font-extrabold' : 'font-bold'} text-slate-900 dark:text-sky-50`
          : `text-xs ${bold ? 'font-extrabold' : 'font-semibold'} text-slate-700 dark:text-sky-200`
      }
    >
      {text || '—'}
    </span>
  );
}

export const GradingPage: React.FC = () => {
  const {
    db,
    currentUser,
    activeSemester,
    saveAssessment,
    saveMultipleAssessments,
    applyTahfidzTargets,
    showToast,
  } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const isSuperadmin = currentUser?.role === 'superadmin';
  const maxScore = db.settings.tilawahBenchmark || 95;
  const kkm = db.settings.kkm;
  const nameMode = db.settings.nameCaseMode;
  const sasLabel = activeSemester === 'Genap' ? 'SAS 2' : 'SAS 1';
  const gemarMonths = GEMAR_MONTHS_BY_SEMESTER[activeSemester];

  const scopedGroups = useMemo(() => {
    const active = db.groups.filter((g) => g.active);
    if (isSuperadmin) return active;
    return active.filter((g) => g.teacherId === currentUser?.id);
  }, [db.groups, isSuperadmin, currentUser?.id]);

  const [selectedGroupId, setSelectedGroupId] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<GradingTab>('tilawah');
  const [khotViewMode, setKhotViewMode] = useState<'single' | 'group'>('single');
  const [gemarViewMode, setGemarViewMode] = useState<'single' | 'group'>('single');
  const [showGemarGuide, setShowGemarGuide] = useState(false);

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

  const paramStudent = searchParams.get('student');
  const selectedStudent =
    activeStudents.find((s) => s.id === paramStudent) || activeStudents[0] || null;
  const selectedStudentId = selectedStudent?.id || '';

  const [draft, setDraft] = useState<StudentAssessment | null>(null);
  const [batchKhot, setBatchKhot] = useState<Record<string, KhotScoreData>>({});
  const [batchGemar, setBatchGemar] = useState<Record<string, GemarTilawahData>>({});
  const [highlightLow, setHighlightLow] = useState(true);
  const [justSaved, setJustSaved] = useState(false);
  const [scoreWarning, setScoreWarning] = useState<{ key: string; message: string } | null>(null);

  // Confirm delete surah dialog
  const [deleteSurahTarget, setDeleteSurahTarget] = useState<TahfidzSurahEntry | null>(null);

  // Target Surah Picker Modal State (Juz 30 & Juz 29)
  const [targetModalOpen, setTargetModalOpen] = useState(false);
  const [targetScope, setTargetScope] = useState<'single' | 'group'>('single');
  const [targetJuz, setTargetJuz] = useState<'30' | '29'>('30');
  const [surahSearch, setSurahSearch] = useState('');
  const [selectedSurahIds, setSelectedSurahIds] = useState<string[]>([]);

  useEffect(() => {
    if (!scoreWarning) return;
    const timer = window.setTimeout(() => setScoreWarning(null), 3800);
    return () => window.clearTimeout(timer);
  }, [scoreWarning]);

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

  // Sync single student draft whenever selected student or active semester changes
  useEffect(() => {
    if (!selectedStudent) {
      setDraft(null);
      return;
    }
    const existing = findStudentAssessment(db.assessments, selectedStudent.id, activeSemester);
    if (existing) {
      const mergedTilawah = tilawahRubrics.map((rub) => {
        const found = existing.tilawahScores.find((s) => s.rubricId === rub.id);
        return found || { rubricId: rub.id, score: 0, passed: false };
      });
      const mergedAspek = aspekRubrics.map((rub) => {
        const found = existing.aspekScores.find((s) => s.rubricId === rub.id);
        return found || { rubricId: rub.id, score: 0, passed: false };
      });
      const method = inferReadingMethod(existing.tilawahLevel, existing.readingMethod);
      const level = normalizeTilawahLevel(existing.tilawahLevel, method);

      const baseKhot = createEmptyKhotData();
      if (existing.khot) {
        for (const k of KHOT_PAGE_KEYS) {
          const v = existing.khot.pages?.[k];
          baseKhot.pages[k] = typeof v === 'number' && Number.isFinite(v) ? v : null;
        }
        baseKhot.sasScore =
          typeof existing.khot.sasScore === 'number' && Number.isFinite(existing.khot.sasScore)
            ? existing.khot.sasScore
            : null;
      }

      const baseGemar = createEmptyGemarTilawahData(activeSemester);
      if (existing.gemarTilawah) {
        for (const m of gemarMonths) {
          baseGemar.months[m] = Number(existing.gemarTilawah.months?.[m] ?? 0) || 0;
        }
        baseGemar.plus = Number(existing.gemarTilawah.plus ?? 0) || 0;
      }

      setDraft({
        ...existing,
        id: `asm-${selectedStudent.id}-${activeSemester}`,
        semester: activeSemester,
        groupId: selectedStudent.groupId || existing.groupId,
        subject: existing.subject || 'BTHQ',
        readingMethod: method,
        tilawahLevel: level,
        tilawahScores: mergedTilawah,
        khot: baseKhot,
        gemarTilawah: baseGemar,
        aspekScores: mergedAspek,
        notes: {
          ...existing.notes,
          closingNote: existing.notes?.closingNote?.trim() || FIXED_CLOSING_NOTE,
        },
      });
    } else {
      setDraft(
        createEmptyAssessment(
          selectedStudent.id,
          selectedStudent.groupId,
          db.rubricItems,
          activeSemester,
          db.settings.academicYear,
          currentUser?.name || 'Pengajar BTHQ'
        )
      );
    }
    setScoreWarning(null);
  }, [
    selectedStudent,
    activeSemester,
    db.assessments,
    db.rubricItems,
    db.settings.academicYear,
    currentUser?.name,
    tilawahRubrics,
    aspekRubrics,
    gemarMonths,
  ]);

  // Sync batch Khot & Gemar state for activeStudents
  useEffect(() => {
    const khotMap: Record<string, KhotScoreData> = {};
    const gemarMap: Record<string, GemarTilawahData> = {};

    for (const st of activeStudents) {
      const existing = findStudentAssessment(db.assessments, st.id, activeSemester);
      const baseKhot = createEmptyKhotData();
      if (existing?.khot) {
        for (const k of KHOT_PAGE_KEYS) {
          const v = existing.khot.pages?.[k];
          baseKhot.pages[k] = typeof v === 'number' && Number.isFinite(v) ? v : null;
        }
        baseKhot.sasScore =
          typeof existing.khot.sasScore === 'number' && Number.isFinite(existing.khot.sasScore)
            ? existing.khot.sasScore
            : null;
      }
      khotMap[st.id] = baseKhot;

      const baseGemar = createEmptyGemarTilawahData(activeSemester);
      if (existing?.gemarTilawah) {
        for (const m of gemarMonths) {
          baseGemar.months[m] = Number(existing.gemarTilawah.months?.[m] ?? 0) || 0;
        }
        baseGemar.plus = Number(existing.gemarTilawah.plus ?? 0) || 0;
      }
      gemarMap[st.id] = baseGemar;
    }

    setBatchKhot(khotMap);
    setBatchGemar(gemarMap);
  }, [activeStudents, db.assessments, activeSemester, gemarMonths]);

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

  const khotSummary = useMemo(
    () => (draft ? calculateKhotSummary(draft.khot, db.predicateRules) : null),
    [draft, db.predicateRules]
  );

  const gemarSummary = useMemo(
    () =>
      draft
        ? calculateGemarTilawahSummary(draft.gemarTilawah, activeSemester, db.predicateRules)
        : null,
    [draft, activeSemester, db.predicateRules]
  );

  const syncedAspekScores = useMemo(
    () =>
      draft
        ? resolveSyncedAspekScores(draft, db.rubricItems, db.predicateRules, kkm)
        : [],
    [draft, db.rubricItems, db.predicateRules, kkm]
  );

  const aspekSummary = useMemo(
    () =>
      draft
        ? calculateAspekSummary(syncedAspekScores, db.rubricItems, db.predicateRules)
        : null,
    [draft, syncedAspekScores, db.rubricItems, db.predicateRules]
  );

  const handleSelectStudent = (id: string) => {
    setSearchParams({ student: id });
  };

  const validateScoreInput = (raw: string, fieldKey: string): number | null => {
    const trimmed = raw.trim();
    if (trimmed === '') {
      if (scoreWarning?.key === fieldKey) setScoreWarning(null);
      return 0;
    }
    const parsed = Number(trimmed);
    if (Number.isNaN(parsed) || parsed < 0) {
      const msg = 'Nilai tidak boleh kurang dari 0. Input ditolak.';
      setScoreWarning({ key: fieldKey, message: msg });
      showToast('error', msg);
      return null;
    }
    if (parsed > maxScore) {
      const msg = `Nilai tertinggi yang ditetapkan adalah ${maxScore}. Input ${parsed} ditolak.`;
      setScoreWarning({ key: fieldKey, message: msg });
      showToast('error', msg);
      return null;
    }
    if (scoreWarning?.key === fieldKey) setScoreWarning(null);
    return Math.round(parsed);
  };

  const validateNullableScoreInput = (
    raw: string,
    fieldKey: string
  ): { ok: true; value: number | null } | { ok: false } => {
    const trimmed = raw.trim();
    if (trimmed === '') {
      if (scoreWarning?.key === fieldKey) setScoreWarning(null);
      return { ok: true, value: null };
    }
    const parsed = Number(trimmed);
    if (Number.isNaN(parsed) || parsed < 0) {
      const msg = 'Nilai tidak boleh kurang dari 0. Input ditolak.';
      setScoreWarning({ key: fieldKey, message: msg });
      showToast('error', msg);
      return { ok: false };
    }
    if (parsed > maxScore) {
      const msg = `Nilai tertinggi yang ditetapkan adalah ${maxScore}. Input ${parsed} ditolak.`;
      setScoreWarning({ key: fieldKey, message: msg });
      showToast('error', msg);
      return { ok: false };
    }
    if (scoreWarning?.key === fieldKey) setScoreWarning(null);
    return { ok: true, value: Math.round(parsed) };
  };

  const handleChangeReadingMethod = (method: ReadingMethod) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const validList = method === 'wafa' ? WAFA_LEVEL_OPTIONS : DIROSA_LEVEL_OPTIONS;
      const nextLevel = validList.includes(prev.tilawahLevel)
        ? prev.tilawahLevel
        : validList[0];
      return {
        ...prev,
        readingMethod: method,
        tilawahLevel: nextLevel,
      };
    });
  };

  const updateTilawahScore = (rubricId: string, score: number) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tilawahScores: prev.tilawahScores.map((item) =>
          item.rubricId === rubricId
            ? { ...item, score, passed: score >= kkm, customNote: '' }
            : item
        ),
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
            customNote: '',
          };
          next.passed = Math.round(calculateSurahScore(next)) >= kkm;
          return next;
        }),
      };
    });
  };

  const confirmRemoveSurah = () => {
    if (!deleteSurahTarget) return;
    const targetId = deleteSurahTarget.id;
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tahfidzSurahs: prev.tahfidzSurahs.filter((s) => s.id !== targetId),
      };
    });
    setDeleteSurahTarget(null);
  };

  const openTargetModal = (initialScope: 'single' | 'group' = 'single') => {
    const currentKeys = new Set(
      (draft?.tahfidzSurahs || []).map((s) => normalizeSurahKey(s.surahName))
    );
    const matchedIds = ALL_TAHFIDZ_SURAHS.filter((cat) =>
      currentKeys.has(normalizeSurahKey(cat.arabicName))
    ).map((cat) => cat.id);

    setSelectedSurahIds(matchedIds);
    const hasJ29 = matchedIds.some((id) => id.startsWith('j29-'));
    const hasJ30 = matchedIds.some((id) => id.startsWith('j30-'));
    setTargetJuz(hasJ29 && !hasJ30 ? '29' : '30');
    setTargetScope(initialScope);
    setSurahSearch('');
    setTargetModalOpen(true);
  };

  const toggleSurahSelection = (catalogId: string) => {
    setSelectedSurahIds((prev) =>
      prev.includes(catalogId) ? prev.filter((id) => id !== catalogId) : [...prev, catalogId]
    );
  };

  const handleApplyTargets = () => {
    if (!selectedStudent) return;
    const chosenCatalog = ALL_TAHFIDZ_SURAHS.filter((c) => selectedSurahIds.includes(c.id));
    const targetIds =
      targetScope === 'group' ? activeStudents.map((s) => s.id) : [selectedStudent.id];

    setDraft((prev) => {
      if (!prev) return prev;
      const nextSurahs = chosenCatalog.map((cat, idx) => {
        const catKey = normalizeSurahKey(cat.arabicName);
        const existing = prev.tahfidzSurahs.find(
          (s) =>
            normalizeSurahKey(s.surahName) === catKey ||
            s.surahName.trim().toLowerCase() === cat.latinName.toLowerCase()
        );
        if (existing) {
          return { ...existing, surahName: cat.arabicName };
        }
        return {
          id: `sur-${selectedStudent.id}-${cat.id}-${idx}`,
          surahName: cat.arabicName,
          fashohah: 0,
          tajwid: 0,
          kelancaran: 0,
          passed: false,
        };
      });
      return { ...prev, tahfidzSurahs: nextSurahs };
    });

    setTargetModalOpen(false);
    void applyTahfidzTargets(targetIds, chosenCatalog);
  };

  // Single-student Khot updates
  const updateSingleKhotPage = (pageKey: string, val: number | null) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const cur = prev.khot || createEmptyKhotData();
      const nextKhot: KhotScoreData = {
        ...cur,
        pages: { ...cur.pages, [pageKey]: val },
      };
      if (selectedStudentId) {
        setBatchKhot((b) => ({ ...b, [selectedStudentId]: nextKhot }));
      }
      return { ...prev, khot: nextKhot };
    });
  };

  const updateSingleKhotSas = (val: number | null) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const cur = prev.khot || createEmptyKhotData();
      const nextKhot: KhotScoreData = { ...cur, sasScore: val };
      if (selectedStudentId) {
        setBatchKhot((b) => ({ ...b, [selectedStudentId]: nextKhot }));
      }
      return { ...prev, khot: nextKhot };
    });
  };

  // Batch Khot updates
  const updateBatchKhotPage = (studentId: string, pageKey: string, val: number | null) => {
    setBatchKhot((prev) => {
      const cur = prev[studentId] || createEmptyKhotData();
      const nextKhot: KhotScoreData = {
        ...cur,
        pages: { ...cur.pages, [pageKey]: val },
      };
      if (studentId === selectedStudentId) {
        setDraft((d) => (d ? { ...d, khot: nextKhot } : d));
      }
      return { ...prev, [studentId]: nextKhot };
    });
  };

  const updateBatchKhotSas = (studentId: string, val: number | null) => {
    setBatchKhot((prev) => {
      const cur = prev[studentId] || createEmptyKhotData();
      const nextKhot: KhotScoreData = { ...cur, sasScore: val };
      if (studentId === selectedStudentId) {
        setDraft((d) => (d ? { ...d, khot: nextKhot } : d));
      }
      return { ...prev, [studentId]: nextKhot };
    });
  };

  const handleSaveBatchKhot = () => {
    const toSave: StudentAssessment[] = activeStudents.map((st) => {
      const base =
        findStudentAssessment(db.assessments, st.id, activeSemester) ||
        createEmptyAssessment(
          st.id,
          st.groupId,
          db.rubricItems,
          activeSemester,
          db.settings.academicYear,
          currentUser?.name || 'Pengajar BTHQ'
        );
      return {
        ...base,
        semester: activeSemester,
        khot: batchKhot[st.id] || base.khot || createEmptyKhotData(),
      };
    });
    void saveMultipleAssessments(
      toSave,
      `Nilai Khot berhasil disimpan untuk ${toSave.length} siswa (Semester ${activeSemester}).`
    );
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1600);
  };

  // Single-student Gemar Tilawah updates
  const updateSingleGemarMonth = (monthName: string, count: number) => {
    const safe = Math.max(0, Math.floor(count || 0));
    setDraft((prev) => {
      if (!prev) return prev;
      const cur = prev.gemarTilawah || createEmptyGemarTilawahData(activeSemester);
      const nextGemar: GemarTilawahData = {
        ...cur,
        months: { ...cur.months, [monthName]: safe },
      };
      if (selectedStudentId) {
        setBatchGemar((b) => ({ ...b, [selectedStudentId]: nextGemar }));
      }
      return { ...prev, gemarTilawah: nextGemar };
    });
  };

  const updateSingleGemarPlus = (plusVal: number) => {
    const safe = Math.max(0, Math.round(plusVal || 0));
    setDraft((prev) => {
      if (!prev) return prev;
      const cur = prev.gemarTilawah || createEmptyGemarTilawahData(activeSemester);
      const nextGemar: GemarTilawahData = { ...cur, plus: safe };
      if (selectedStudentId) {
        setBatchGemar((b) => ({ ...b, [selectedStudentId]: nextGemar }));
      }
      return { ...prev, gemarTilawah: nextGemar };
    });
  };

  // Batch Gemar Tilawah updates
  const updateBatchGemarMonth = (studentId: string, monthName: string, count: number) => {
    const safe = Math.max(0, Math.floor(count || 0));
    setBatchGemar((prev) => {
      const cur = prev[studentId] || createEmptyGemarTilawahData(activeSemester);
      const nextGemar: GemarTilawahData = {
        ...cur,
        months: { ...cur.months, [monthName]: safe },
      };
      if (studentId === selectedStudentId) {
        setDraft((d) => (d ? { ...d, gemarTilawah: nextGemar } : d));
      }
      return { ...prev, [studentId]: nextGemar };
    });
  };

  const updateBatchGemarPlus = (studentId: string, plusVal: number) => {
    const safe = Math.max(0, Math.round(plusVal || 0));
    setBatchGemar((prev) => {
      const cur = prev[studentId] || createEmptyGemarTilawahData(activeSemester);
      const nextGemar: GemarTilawahData = { ...cur, plus: safe };
      if (studentId === selectedStudentId) {
        setDraft((d) => (d ? { ...d, gemarTilawah: nextGemar } : d));
      }
      return { ...prev, [studentId]: nextGemar };
    });
  };

  const handleSaveBatchGemar = () => {
    const toSave: StudentAssessment[] = activeStudents.map((st) => {
      const base =
        findStudentAssessment(db.assessments, st.id, activeSemester) ||
        createEmptyAssessment(
          st.id,
          st.groupId,
          db.rubricItems,
          activeSemester,
          db.settings.academicYear,
          currentUser?.name || 'Pengajar BTHQ'
        );
      return {
        ...base,
        semester: activeSemester,
        gemarTilawah:
          batchGemar[st.id] || base.gemarTilawah || createEmptyGemarTilawahData(activeSemester),
      };
    });
    void saveMultipleAssessments(
      toSave,
      `Nilai Gemar Tilawah berhasil disimpan untuk ${toSave.length} siswa (Semester ${activeSemester}).`
    );
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1600);
  };

  const updateAspekScore = (
    rubricId: string,
    patch: Partial<{ score: number; passed: boolean; notApplicable: boolean; customNote: string }>
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        aspekScores: prev.aspekScores.map((item) => {
          if (item.rubricId !== rubricId) return item;
          const nextScore = patch.score !== undefined ? patch.score : item.score;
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

  const handleSave = () => {
    if (!draft) return;
    if (activeTab === 'khot' && khotViewMode === 'group') {
      handleSaveBatchKhot();
      return;
    }
    if (activeTab === 'gemar' && gemarViewMode === 'group') {
      handleSaveBatchGemar();
      return;
    }
    void saveAssessment({
      ...draft,
      semester: activeSemester,
      aspekScores: syncedAspekScores,
      notes: {
        ...draft.notes,
        closingNote: draft.notes.closingNote.trim() || FIXED_CLOSING_NOTE,
      },
    });
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1600);
  };

  const currentTabIdx = GRADING_TABS.findIndex((t) => t.id === activeTab);
  const currentReadingMethod = inferReadingMethod(draft?.tilawahLevel, draft?.readingMethod);
  const levelOptionsForMethod =
    currentReadingMethod === 'wafa' ? WAFA_LEVEL_OPTIONS : DIROSA_LEVEL_OPTIONS;
  const readingSectionTitle =
    currentReadingMethod === 'dirosa_anak' ? 'Bacaan Dirosa Anak' : 'Bacaan Wafa';

  const selectedJuz30Count = selectedSurahIds.filter((id) => id.startsWith('j30-')).length;
  const selectedJuz29Count = selectedSurahIds.filter((id) => id.startsWith('j29-')).length;

  const visibleCatalogSurahs = useMemo(() => {
    const base = targetJuz === '30' ? JUZ_30_SURAHS : JUZ_29_SURAHS;
    const q = surahSearch.trim().toLowerCase();
    if (!q) return base;
    const qKey = normalizeSurahKey(q);
    return base.filter(
      (item) =>
        item.latinName.toLowerCase().includes(q) ||
        normalizeSurahKey(item.arabicName).includes(qKey) ||
        String(item.order) === q
    );
  }, [targetJuz, surahSearch]);

  const activeGroupLabel =
    selectedGroupId === 'all'
      ? `Semua Siswa (${activeStudents.length})`
      : `${scopedGroups.find((g) => g.id === selectedGroupId)?.name || 'Kelompok'} (${activeStudents.length})`;

  if (!draft || activeStudents.length === 0) {
    return (
      <div className="prism-glass rounded-2xl p-8 sm:p-10 text-center space-y-3">
        <p className="text-base font-bold text-slate-900 dark:text-sky-50">
          Belum ada siswa pada kelas/kelompok yang dipilih.
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Tambahkan Kelas / Kelompok dan siswa terlebih dahulu untuk mulai mengisi nilai BTHQ.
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

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-sky-50">
            Input Penilaian BTHQ — Semester {activeSemester === 'Ganjil' ? '1 (Ganjil)' : '2 (Genap)'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-sky-200/80">
            Nilai Maksimal <span className="font-score font-semibold">{maxScore}</span> · KKM{' '}
            <span className="font-score font-semibold">{kkm}</span> · Bacaan, Hafalan, Menulis &amp; Gemar Tilawah terhubung otomatis ke Rapor
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <NeonToggle
            checked={highlightLow}
            onChange={setHighlightLow}
            label="Sorot < KKM"
            ariaLabel="Sorot nilai di bawah KKM"
          />
          <Link
            to={`/rapor?student=${selectedStudentId}`}
            className="inline-flex items-center gap-1.5 h-10 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/85 dark:bg-slate-900/75 px-3.5 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <FileText className="h-4 w-4" />
            <span>Lihat Rapor</span>
          </Link>
          <button
            type="button"
            onClick={handleSave}
            className="prism-cta inline-flex items-center gap-2 h-10 rounded-xl px-4 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
          >
            {justSaved ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            <span>{justSaved ? 'Tersimpan' : 'Simpan Nilai'}</span>
          </button>
        </div>
      </div>

      {/* Inline Score Rejection Warning */}
      {scoreWarning && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-300 dark:border-rose-700/70 bg-rose-50/95 dark:bg-rose-950/60 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-rose-800 dark:text-rose-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <span>{scoreWarning.message}</span>
        </div>
      )}

      {/* Strictly Aligned Hierarchy Selector (Level Bacaan moved into Tab 1 Tilawah) */}
      <section className="prism-glass rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
        <div className="lg:col-span-3 min-w-0">
          <label
            htmlFor="grading-group-select"
            className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5 leading-4"
          >
            1. Kelompok
          </label>
          <select
            id="grading-group-select"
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

        <div className="lg:col-span-5 min-w-0">
          <label
            htmlFor="grading-student-select"
            className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5 leading-4"
          >
            2. Pilih Siswa
          </label>
          <select
            id="grading-student-select"
            value={selectedStudentId}
            onChange={(e) => handleSelectStudent(e.target.value)}
            className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 px-3 text-sm font-semibold text-slate-900 dark:text-sky-50 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          >
            {activeStudents.map((st) => (
              <option key={st.id} value={st.id}>
                {formatPersonName(st.name, nameMode)} — Kelas {st.className || '-'} ({st.halaqah})
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2 lg:col-span-4 min-w-0">
          <p className="block text-xs font-semibold text-slate-500 dark:text-sky-300/80 mb-1.5 leading-4">
            Ringkasan Nilai Siswa
          </p>
          <div className="prism-control grid grid-cols-4 divide-x divide-sky-200/70 dark:divide-cyan-900/60 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-sky-50/70 dark:bg-slate-950/65 items-center text-center px-1">
            <div className="px-1">
              <p className="text-[10px] leading-none text-slate-500 dark:text-sky-300/70">Tilawah</p>
              <p className="font-score text-xs font-bold text-sky-700 dark:text-cyan-300 mt-0.5">
                {Math.round(tilawahSummary?.average || 0)}
              </p>
            </div>
            <div className="px-1">
              <p className="text-[10px] leading-none text-slate-500 dark:text-sky-300/70">Tahfidz</p>
              <p className="font-score text-xs font-bold text-teal-700 dark:text-teal-300 mt-0.5">
                {Math.round(tahfidzSummary?.average || 0)}
              </p>
            </div>
            <div className="px-1">
              <p className="text-[10px] leading-none text-slate-500 dark:text-sky-300/70">Khot</p>
              <p className="font-score text-xs font-bold text-slate-800 dark:text-sky-100 mt-0.5">
                {khotSummary?.hasScore ? khotSummary.raporScore : '—'}
              </p>
            </div>
            <div className="px-1">
              <p className="text-[10px] leading-none text-slate-500 dark:text-sky-300/70">Gemar</p>
              <p className="font-score text-xs font-bold text-slate-800 dark:text-sky-100 mt-0.5">
                {gemarSummary?.raporScore || 0}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6 Compact Section Tabs */}
      <div className="prism-glass rounded-2xl p-1.5 grid grid-cols-3 sm:grid-cols-6 gap-1.5">
        {GRADING_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center justify-center gap-1.5 h-10 rounded-xl px-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'prism-cta text-white shadow-sm'
                  : 'text-slate-600 dark:text-sky-200/80 hover:bg-sky-100/70 dark:hover:bg-sky-900/40'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden xl:inline truncate">{tab.label}</span>
              <span className="xl:hidden truncate">{tab.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Animated Active Tab Content */}
      <div key={activeTab} className="animate-tab-enter">
      {/* TAB 1: TILAWAH / MENGAJI (Includes Jenis Bacaan + Level Bacaan inside card) */}
      {activeTab === 'tilawah' && (
        <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-sky-50">
                1. Tilawah / Mengaji ({draft.tilawahLevel})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pilih jenis &amp; tingkatan bacaan, lalu isi nilai Fashohah, Tajwid, dan Kelancaran (maksimal {maxScore}).
              </p>
            </div>
            <span className="font-score text-sm font-bold text-sky-700 dark:text-cyan-300">
              Rata-rata: {Math.round(tilawahSummary?.average || 0)} ({tilawahSummary?.predicate.letter})
            </span>
          </div>

          {/* Jenis Bacaan & Tingkatan Bacaan (Dipindahkan ke dalam kotak Tilawah) */}
          <div className="rounded-2xl border border-sky-200/80 dark:border-cyan-900/50 bg-sky-50/55 dark:bg-slate-950/45 p-3.5 sm:p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4">
                <p className="text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Jenis Bacaan
                </p>
                <SegmentedRadio<ReadingMethod>
                  value={currentReadingMethod}
                  onChange={handleChangeReadingMethod}
                  ariaLabel="Pilih jenis bacaan Wafa atau Dirosa Anak"
                  options={[
                    { value: 'wafa', label: 'Bacaan Wafa' },
                    { value: 'dirosa_anak', label: 'Dirosa Anak' },
                  ]}
                />
              </div>

              <div className="md:col-span-8">
                <p className="text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Tingkatan ({currentReadingMethod === 'wafa' ? 'Wafa' : 'Dirosa Anak'})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {levelOptionsForMethod.map((lvl) => {
                    const selected = draft.tilawahLevel === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setDraft({ ...draft, tilawahLevel: lvl })}
                        className={`h-9 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap ${
                          selected
                            ? 'prism-cta border-transparent text-white shadow-xs'
                            : 'border-sky-200/85 dark:border-cyan-800/60 bg-white/90 dark:bg-slate-900/75 text-slate-700 dark:text-sky-100 hover:border-sky-400'
                        }`}
                      >
                        {lvl}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                  <th className="py-2.5 pr-4">Aspek Tilawah</th>
                  <th className="py-2.5 px-3 w-36 text-right">Nilai (0–{maxScore})</th>
                  <th className="py-2.5 px-3 text-center w-24">Huruf</th>
                  <th className="py-2.5 pl-4 text-center w-48">Keterangan Otomatis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
                {tilawahRubrics.map((rub) => {
                  const entry = draft.tilawahScores.find((s) => s.rubricId === rub.id) || {
                    rubricId: rub.id,
                    score: 0,
                    passed: false,
                  };
                  const fieldKey = `til-${rub.id}`;
                  const isInvalid = scoreWarning?.key === fieldKey;
                  const pred = getPredicate(entry.score, db.predicateRules);
                  const isLow = highlightLow && entry.score > 0 && entry.score < kkm;
                  return (
                    <tr
                      key={rub.id}
                      className={isLow ? 'bg-amber-500/10 dark:bg-amber-500/15' : undefined}
                    >
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-slate-900 dark:text-sky-50">{rub.name}</p>
                        {rub.arabicName && (
                          <p className="font-arabic text-xs text-slate-500 dark:text-sky-300/80">
                            ({rub.arabicName})
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <input
                          type="number"
                          min={0}
                          max={maxScore}
                          value={entry.score}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => {
                            const valid = validateScoreInput(e.target.value, fieldKey);
                            if (valid !== null) updateTilawahScore(rub.id, valid);
                          }}
                          className={`font-score w-28 h-10 rounded-lg border px-3 text-sm font-bold text-right ${
                            isInvalid
                              ? 'border-rose-500 ring-2 ring-rose-500/30 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200'
                              : isLow
                                ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200'
                                : 'border-sky-200/90 dark:border-cyan-800/60 bg-white/90 dark:bg-slate-950/75 text-slate-900 dark:text-sky-50'
                          }`}
                        />
                      </td>
                      <td className="py-3 px-3 text-center font-score font-bold text-sky-700 dark:text-cyan-300">
                        {pred.letter}
                      </td>
                      <td className="py-3 pl-4 text-center">
                        {renderKeteranganText(pred.arabicLabel || pred.label)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-sky-200/90 dark:border-cyan-800/70">
                <tr className="font-bold text-sm text-slate-800 dark:text-sky-100">
                  <td className="py-3 pr-4">Total Nilai</td>
                  <td className="py-3 px-3 text-right font-score font-extrabold text-slate-900 dark:text-sky-50">
                    {tilawahSummary?.total || 0}
                  </td>
                  <td className="py-3 px-3 text-center text-slate-400">—</td>
                  <td className="py-3 pl-4 text-center text-slate-400">—</td>
                </tr>
                <tr className="font-bold text-sm bg-sky-50/85 dark:bg-sky-950/45 border-t border-sky-200/70 dark:border-cyan-900/60">
                  <td className="py-3.5 pr-4 font-extrabold text-slate-900 dark:text-sky-50">
                    Rata-rata Tilawah
                  </td>
                  <td className="py-3.5 px-3 text-right font-score text-base font-extrabold text-sky-700 dark:text-cyan-300">
                    {Math.round(tilawahSummary?.average || 0)}
                  </td>
                  <td className="py-3.5 px-3 text-center font-score text-base font-extrabold text-sky-700 dark:text-cyan-300">
                    {tilawahSummary?.predicate.letter}
                  </td>
                  <td className="py-3.5 pl-4 text-center">
                    {renderKeteranganText(
                      tilawahSummary?.predicate.arabicLabel || tilawahSummary?.predicate.label || '',
                      true
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: TAHFIDZ / HAFALAN */}
      {activeTab === 'tahfidz' && (
        <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-sky-50">
                2. Tahfidz / Hafalan Surah (Juz 30 &amp; Juz 29)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tetapkan target surah terlebih dahulu (per siswa atau sekaligus sekelompok), lalu isi nilai Fashohah, Tajwid, dan Kelancaran (maksimal {maxScore}).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openTargetModal('single')}
                className="prism-cta inline-flex items-center gap-1.5 h-10 rounded-xl px-4 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
              >
                <Target className="h-4 w-4" />
                <span>Tetapkan Target Surah</span>
              </button>
            </div>
          </div>

          {draft.tahfidzSurahs.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-3 rounded-xl border border-dashed border-sky-200 dark:border-cyan-900/60">
              <p className="text-sm font-bold text-slate-800 dark:text-sky-50">
                Belum ada target surah hafalan untuk siswa ini.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Klik tombol di bawah untuk mencentang surah target dari <strong>Juz 30</strong> atau <strong>Juz 29</strong> (bisa untuk siswa ini saja atau sekaligus seluruh siswa di kelompok).
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => openTargetModal('single')}
                  className="prism-cta inline-flex items-center gap-1.5 h-10 rounded-xl px-4 text-xs font-bold text-white cursor-pointer"
                >
                  <Target className="h-4 w-4" />
                  <span>Pilih Target Siswa Ini</span>
                </button>
                <button
                  type="button"
                  onClick={() => openTargetModal('group')}
                  className="inline-flex items-center gap-1.5 h-10 rounded-xl border border-sky-300/80 dark:border-cyan-700/60 bg-sky-50/90 dark:bg-sky-950/60 px-4 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-100 cursor-pointer"
                >
                  <ListChecks className="h-4 w-4" />
                  <span>Tetapkan Target Sekelompok ({activeStudents.length} Siswa)</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                    <th className="py-2.5 pr-2 w-10 text-center">No</th>
                    <th className="py-2.5 px-2 min-w-[140px]">Surah (سورة)</th>
                    <th className="py-2.5 px-2 w-24 text-right">Fashohah</th>
                    <th className="py-2.5 px-2 w-24 text-right">Tajwid</th>
                    <th className="py-2.5 px-2 w-28 text-right">Kelancaran</th>
                    <th className="py-2.5 px-3 w-20 text-right">Angka</th>
                    <th className="py-2.5 px-2 w-16 text-center">Huruf</th>
                    <th className="py-2.5 px-3 w-36 text-center">Keterangan</th>
                    <th className="py-2.5 pl-2 w-12 text-right">Hapus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
                  {draft.tahfidzSurahs.map((sur, idx) => {
                    const avg = Math.round(calculateSurahScore(sur));
                    const pred = getPredicate(avg, db.predicateRules);
                    const isLow = highlightLow && avg > 0 && avg < kkm;
                    const fashKey = `sur-${sur.id}-fash`;
                    const tajKey = `sur-${sur.id}-taj`;
                    const kelKey = `sur-${sur.id}-kel`;
                    const catalogMatch = ALL_TAHFIDZ_SURAHS.find(
                      (c) => normalizeSurahKey(c.arabicName) === normalizeSurahKey(sur.surahName)
                    );
                    return (
                      <tr
                        key={sur.id}
                        className={isLow ? 'bg-amber-500/10 dark:bg-amber-500/15' : undefined}
                      >
                        <td className="py-3 pr-2 text-center font-score text-xs font-bold text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-2">
                          <p
                            dir={hasArabicChars(sur.surahName) ? 'rtl' : 'ltr'}
                            className={`text-slate-900 dark:text-sky-50 ${
                              hasArabicChars(sur.surahName)
                                ? 'font-arabic text-base font-bold text-left'
                                : 'text-sm font-bold'
                            }`}
                          >
                            {sur.surahName}
                          </p>
                          {catalogMatch && (
                            <p className="text-[11px] text-slate-500 dark:text-sky-300/75">
                              {catalogMatch.latinName} · Juz {catalogMatch.juz}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-2 text-right">
                          <input
                            type="number"
                            min={0}
                            max={maxScore}
                            value={sur.fashohah}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => {
                              const valid = validateScoreInput(e.target.value, fashKey);
                              if (valid !== null) updateSurah(sur.id, { fashohah: valid });
                            }}
                            className={`font-score w-20 h-10 rounded-lg border px-2 text-right text-sm font-semibold ${
                              scoreWarning?.key === fashKey
                                ? 'border-rose-500 ring-2 ring-rose-500/30 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200'
                                : 'border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 text-slate-900 dark:text-sky-50'
                            }`}
                          />
                        </td>
                        <td className="py-3 px-2 text-right">
                          <input
                            type="number"
                            min={0}
                            max={maxScore}
                            value={sur.tajwid}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => {
                              const valid = validateScoreInput(e.target.value, tajKey);
                              if (valid !== null) updateSurah(sur.id, { tajwid: valid });
                            }}
                            className={`font-score w-20 h-10 rounded-lg border px-2 text-right text-sm font-semibold ${
                              scoreWarning?.key === tajKey
                                ? 'border-rose-500 ring-2 ring-rose-500/30 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200'
                                : 'border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 text-slate-900 dark:text-sky-50'
                            }`}
                          />
                        </td>
                        <td className="py-3 px-2 text-right">
                          <input
                            type="number"
                            min={0}
                            max={maxScore}
                            value={sur.kelancaran}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => {
                              const valid = validateScoreInput(e.target.value, kelKey);
                              if (valid !== null) updateSurah(sur.id, { kelancaran: valid });
                            }}
                            className={`font-score w-20 h-10 rounded-lg border px-2 text-right text-sm font-semibold ${
                              scoreWarning?.key === kelKey
                                ? 'border-rose-500 ring-2 ring-rose-500/30 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200'
                                : 'border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 text-slate-900 dark:text-sky-50'
                            }`}
                          />
                        </td>
                        <td className="py-3 px-3 text-right font-score font-bold text-slate-900 dark:text-sky-50">
                          {avg}
                        </td>
                        <td className="py-3 px-2 text-center font-score font-bold text-teal-700 dark:text-teal-300">
                          {pred.letter}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {renderKeteranganText(pred.arabicLabel || pred.label)}
                        </td>
                        <td className="py-3 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() => setDeleteSurahTarget(sur)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                            aria-label={`Hapus surah ${sur.surahName}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t-2 border-sky-200/90 dark:border-cyan-800/70">
                  <tr className="font-bold text-sm text-slate-800 dark:text-sky-100">
                    <td colSpan={5} className="py-3 pr-3">
                      Total Nilai ({tahfidzSummary?.totalSurahs} Surah Target)
                    </td>
                    <td className="py-3 px-3 text-right font-score font-extrabold text-slate-900 dark:text-sky-50">
                      {tahfidzSummary?.total || 0}
                    </td>
                    <td className="py-3 px-2 text-center text-slate-400">—</td>
                    <td className="py-3 px-3 text-center text-slate-400">—</td>
                    <td />
                  </tr>
                  <tr className="font-bold text-sm bg-teal-50/85 dark:bg-teal-950/40 border-t border-sky-200/70 dark:border-cyan-900/60">
                    <td colSpan={5} className="py-3.5 pr-3 font-extrabold text-slate-900 dark:text-sky-50">
                      RATA-RATA TAHFIDZ
                    </td>
                    <td className="py-3.5 px-3 text-right font-score text-base font-extrabold text-teal-700 dark:text-teal-300">
                      {Math.round(tahfidzSummary?.average || 0)}
                    </td>
                    <td className="py-3.5 px-2 text-center font-score text-base font-extrabold text-teal-700 dark:text-teal-300">
                      {tahfidzSummary?.predicate.letter}
                    </td>
                    <td className="py-3.5 px-3 text-center">
                      {renderKeteranganText(
                        tahfidzSummary?.predicate.arabicLabel || tahfidzSummary?.predicate.label || '',
                        true
                      )}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: NILAI KHOT (MENULIS) */}
      {activeTab === 'khot' && (
        <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-sky-50">
                3. Nilai Khot / Menulis (Hal 1–22 &amp; {sasLabel})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Isi nilai tiap pasangan halaman (maks {maxScore}) &amp; nilai ujian {sasLabel}. Nilai Rapor = (Rata-rata Halaman + {sasLabel}) ÷ 2 dan otomatis masuk ke Aspek Menulis.
              </p>
            </div>
            <div className="w-full md:w-72 shrink-0">
              <SegmentedRadio<'single' | 'group'>
                value={khotViewMode}
                onChange={setKhotViewMode}
                ariaLabel="Mode tampilan input Nilai Khot"
                options={[
                  { value: 'single', label: 'Siswa Ini' },
                  { value: 'group', label: `Tabel Kelompok (${activeStudents.length})` },
                ]}
              />
            </div>
          </div>

          {khotViewMode === 'single' ? (
            <div className="space-y-5">
              {/* 11 Page Pairs Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                {KHOT_PAGE_KEYS.map((pageKey) => {
                  const rawVal = draft.khot?.pages?.[pageKey];
                  const fieldKey = `khot-single-${pageKey}`;
                  const isInvalid = scoreWarning?.key === fieldKey;
                  const isLow =
                    highlightLow && typeof rawVal === 'number' && rawVal > 0 && rawVal < kkm;
                  return (
                    <div
                      key={pageKey}
                      className="rounded-xl border border-sky-200/75 dark:border-cyan-900/50 bg-white/75 dark:bg-slate-950/55 p-3 space-y-1.5"
                    >
                      <label
                        htmlFor={fieldKey}
                        className="block text-xs font-bold text-slate-700 dark:text-sky-200"
                      >
                        Hal {pageKey}
                      </label>
                      <input
                        id={fieldKey}
                        type="number"
                        min={0}
                        max={maxScore}
                        placeholder="—"
                        value={rawVal === null || rawVal === undefined ? '' : rawVal}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          const res = validateNullableScoreInput(e.target.value, fieldKey);
                          if (res.ok) updateSingleKhotPage(pageKey, res.value);
                        }}
                        className={`font-score w-full h-10 rounded-lg border px-3 text-right text-sm font-bold ${
                          isInvalid
                            ? 'border-rose-500 ring-2 ring-rose-500/30 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200'
                            : isLow
                              ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200'
                              : 'border-sky-200/90 dark:border-cyan-800/60 bg-white dark:bg-slate-900 text-slate-900 dark:text-sky-50'
                        }`}
                      />
                    </div>
                  );
                })}

                {/* SAS Input Card */}
                <div className="rounded-xl border-2 border-sky-400/75 dark:border-cyan-500/60 bg-sky-50/90 dark:bg-sky-950/50 p-3 space-y-1.5">
                  <label
                    htmlFor="khot-single-sas"
                    className="block text-xs font-extrabold text-sky-800 dark:text-cyan-200"
                  >
                    Nilai {sasLabel} (Ujian)
                  </label>
                  <input
                    id="khot-single-sas"
                    type="number"
                    min={0}
                    max={maxScore}
                    placeholder="—"
                    value={
                      draft.khot?.sasScore === null || draft.khot?.sasScore === undefined
                        ? ''
                        : draft.khot.sasScore
                    }
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const res = validateNullableScoreInput(e.target.value, 'khot-single-sas');
                      if (res.ok) updateSingleKhotSas(res.value);
                    }}
                    className={`font-score w-full h-10 rounded-lg border px-3 text-right text-sm font-extrabold ${
                      scoreWarning?.key === 'khot-single-sas'
                        ? 'border-rose-500 ring-2 ring-rose-500/30 bg-rose-50 dark:bg-rose-950/60 text-rose-700'
                        : 'border-sky-300 dark:border-cyan-700 bg-white dark:bg-slate-900 text-sky-800 dark:text-cyan-200'
                    }`}
                  />
                </div>
              </div>

              {/* Bold Summary Footer Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-sky-200/80 dark:border-cyan-800/60 bg-sky-50/85 dark:bg-sky-950/40 p-4">
                <div>
                  <p className="text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                    Rata-rata Halaman ({khotSummary?.filledCount || 0}/11 terisi)
                  </p>
                  <p className="font-score text-2xl font-extrabold text-slate-900 dark:text-sky-50 mt-0.5">
                    {khotSummary?.average !== null && khotSummary?.average !== undefined
                      ? khotSummary.average
                      : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                    Nilai Ujian {sasLabel}
                  </p>
                  <p className="font-score text-2xl font-extrabold text-sky-700 dark:text-cyan-300 mt-0.5">
                    {khotSummary?.sasScore !== null && khotSummary?.sasScore !== undefined
                      ? khotSummary.sasScore
                      : '—'}
                  </p>
                </div>
                <div className="sm:text-right">
                  <p className="text-xs font-bold text-teal-700 dark:text-teal-300">
                    NILAI RAPOR KHOT (Menulis)
                  </p>
                  <div className="flex sm:justify-end items-baseline gap-2.5 mt-0.5">
                    <span className="font-score text-2xl font-extrabold text-teal-700 dark:text-teal-300">
                      {khotSummary?.hasScore ? khotSummary.raporScore : '—'}
                    </span>
                    {khotSummary?.hasScore && (
                      <>
                        <span className="font-score text-lg font-extrabold text-sky-700 dark:text-cyan-300">
                          ({khotSummary.predicate.letter})
                        </span>
                        {renderKeteranganText(
                          khotSummary.predicate.arabicLabel || khotSummary.predicate.label,
                          true
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* BATCH GROUP KHOT TABLE */
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-xl border border-sky-200/75 dark:border-cyan-900/50">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-sky-100/80 dark:bg-slate-900/90 border-b border-sky-200/80 dark:border-cyan-900/60 font-bold text-slate-700 dark:text-sky-200">
                      <th className="py-2.5 px-2 text-center w-9 sticky left-0 bg-sky-100/95 dark:bg-slate-900 z-10">
                        No
                      </th>
                      <th className="py-2.5 px-2.5 min-w-[175px] sticky left-9 bg-sky-100/95 dark:bg-slate-900 z-10 border-r border-sky-200/70 dark:border-cyan-900/60">
                        Nama Siswa
                      </th>
                      {KHOT_PAGE_KEYS.map((k) => (
                        <th key={k} className="py-2.5 px-1.5 text-center whitespace-nowrap">
                          Hal {k}
                        </th>
                      ))}
                      <th className="py-2.5 px-2 text-center bg-amber-100/75 dark:bg-amber-950/40 whitespace-nowrap">
                        Rata-rata
                      </th>
                      <th className="py-2.5 px-2 text-center bg-fuchsia-100/75 dark:bg-fuchsia-950/40 whitespace-nowrap">
                        {sasLabel}
                      </th>
                      <th className="py-2.5 px-2.5 text-center bg-cyan-100/85 dark:bg-cyan-950/50 whitespace-nowrap">
                        Nilai Rapor
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60">
                    {activeStudents.map((st, idx) => {
                      const data = batchKhot[st.id] || createEmptyKhotData();
                      const sum = calculateKhotSummary(data, db.predicateRules);
                      return (
                        <tr key={st.id} className="hover:bg-sky-50/60 dark:hover:bg-sky-950/30">
                          <td className="py-2 px-2 text-center font-score font-bold text-slate-500 sticky left-0 bg-white/95 dark:bg-slate-950/95 z-10">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-2.5 font-semibold text-slate-900 dark:text-sky-50 sticky left-9 bg-white/95 dark:bg-slate-950/95 z-10 border-r border-sky-200/60 dark:border-cyan-900/50 whitespace-nowrap">
                            {formatPersonName(st.name, nameMode)}
                          </td>
                          {KHOT_PAGE_KEYS.map((k) => {
                            const v = data.pages[k];
                            const fKey = `bk-${st.id}-${k}`;
                            return (
                              <td key={k} className="py-1.5 px-1 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  max={maxScore}
                                  placeholder="—"
                                  value={v === null || v === undefined ? '' : v}
                                  onFocus={(e) => e.target.select()}
                                  onChange={(e) => {
                                    const res = validateNullableScoreInput(e.target.value, fKey);
                                    if (res.ok) updateBatchKhotPage(st.id, k, res.value);
                                  }}
                                  className="font-score w-13 h-8 rounded-md border border-sky-200/80 dark:border-cyan-900/60 bg-white/90 dark:bg-slate-900 px-1.5 text-center font-semibold text-slate-900 dark:text-sky-50"
                                />
                              </td>
                            );
                          })}
                          <td className="py-2 px-2 text-center font-score font-extrabold text-amber-700 dark:text-amber-300 bg-amber-50/60 dark:bg-amber-950/20">
                            {sum.average !== null ? sum.average : '—'}
                          </td>
                          <td className="py-1.5 px-1.5 text-center bg-fuchsia-50/50 dark:bg-fuchsia-950/20">
                            <input
                              type="number"
                              min={0}
                              max={maxScore}
                              placeholder="—"
                              value={data.sasScore === null || data.sasScore === undefined ? '' : data.sasScore}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => {
                                const res = validateNullableScoreInput(e.target.value, `bk-${st.id}-sas`);
                                if (res.ok) updateBatchKhotSas(st.id, res.value);
                              }}
                              className="font-score w-14 h-8 rounded-md border border-fuchsia-300/80 dark:border-fuchsia-800/60 bg-white dark:bg-slate-900 px-1.5 text-center font-bold text-slate-900 dark:text-sky-50"
                            />
                          </td>
                          <td className="py-2 px-2.5 text-center font-score text-sm font-extrabold text-sky-800 dark:text-cyan-300 bg-cyan-50/70 dark:bg-cyan-950/25">
                            {sum.hasScore ? sum.raporScore : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveBatchKhot}
                  className="prism-cta inline-flex items-center gap-2 h-10 rounded-xl px-5 text-xs font-bold text-white cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>Simpan Semua Nilai Khot ({activeStudents.length} Siswa)</span>
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: GEMAR TILAWAH */}
      {activeTab === 'gemar' && (
        <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-sky-50">
                4. Gemar Tilawah — Semester {activeSemester === 'Ganjil' ? '1 (Juli–November)' : '2 (Januari–Mei)'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Isi jumlah berapa kali tilawah per bulan (bebas tanpa batas). Jumlah, Nilai Konversi, dan Nilai Rapor (Konversi + Plus) dihitung otomatis.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowGemarGuide((v) => !v)}
                className="inline-flex items-center gap-1.5 h-10 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/85 dark:bg-slate-900/75 px-3 text-xs font-semibold text-sky-800 dark:text-cyan-200 hover:bg-sky-50 cursor-pointer whitespace-nowrap"
              >
                <Info className="h-3.5 w-3.5" />
                <span>{showGemarGuide ? 'Tutup Tabel Konversi' : 'Tabel Konversi'}</span>
              </button>
              <div className="w-64">
                <SegmentedRadio<'single' | 'group'>
                  value={gemarViewMode}
                  onChange={setGemarViewMode}
                  ariaLabel="Mode tampilan input Gemar Tilawah"
                  options={[
                    { value: 'single', label: 'Siswa Ini' },
                    { value: 'group', label: `Tabel (${activeStudents.length})` },
                  ]}
                />
              </div>
            </div>
          </div>

          {showGemarGuide && (
            <div className="rounded-xl border border-sky-200/80 dark:border-cyan-800/60 bg-sky-50/75 dark:bg-slate-950/60 p-3.5 space-y-2">
              <p className="text-xs font-bold text-slate-800 dark:text-sky-100">
                Acuan Otomatis Konversi Jumlah Tilawah ke Nilai:
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-7 gap-1.5 text-[11px]">
                {GEMAR_CONVERSION_GUIDE.map((item) => (
                  <div
                    key={item.score}
                    className="rounded-lg bg-white/90 dark:bg-slate-900 border border-sky-200/60 dark:border-cyan-900/50 px-2 py-1 text-center"
                  >
                    <span className="font-score font-extrabold text-sky-700 dark:text-cyan-300">
                      {item.score}
                    </span>{' '}
                    <span className="text-slate-500 dark:text-slate-400">({item.range})</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {gemarViewMode === 'single' ? (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {gemarMonths.map((month) => (
                  <div
                    key={month}
                    className="rounded-xl border border-sky-200/75 dark:border-cyan-900/50 bg-white/75 dark:bg-slate-950/55 p-3 space-y-1.5"
                  >
                    <label
                      htmlFor={`gemar-${month}`}
                      className="block text-xs font-bold text-slate-700 dark:text-sky-200"
                    >
                      {month}
                    </label>
                    <input
                      id={`gemar-${month}`}
                      type="number"
                      min={0}
                      value={draft.gemarTilawah?.months?.[month] ?? 0}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => updateSingleGemarMonth(month, Number(e.target.value))}
                      className="font-score w-full h-10 rounded-lg border border-sky-200/90 dark:border-cyan-800/60 bg-white dark:bg-slate-900 px-3 text-right text-sm font-bold text-slate-900 dark:text-sky-50"
                    />
                    <p className="text-[10px] text-slate-400 text-right">kali tilawah</p>
                  </div>
                ))}

                {/* Plus Bonus Field */}
                <div className="rounded-xl border-2 border-amber-300/80 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-1.5">
                  <label
                    htmlFor="gemar-plus"
                    className="block text-xs font-extrabold text-amber-800 dark:text-amber-200"
                  >
                    Plus (Nilai Tambah)
                  </label>
                  <input
                    id="gemar-plus"
                    type="number"
                    min={0}
                    value={draft.gemarTilawah?.plus ?? 0}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => updateSingleGemarPlus(Number(e.target.value))}
                    className="font-score w-full h-10 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 px-3 text-right text-sm font-extrabold text-amber-800 dark:text-amber-200"
                  />
                  <p className="text-[10px] text-amber-700/80 dark:text-amber-300/80 text-right">
                    Default: 0
                  </p>
                </div>
              </div>

              {/* Automatic Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-sky-200/80 dark:border-cyan-800/60 bg-sky-50/85 dark:bg-sky-950/40 p-4">
                <div>
                  <p className="text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                    Jumlah Tilawah ({gemarMonths[0]}–{gemarMonths[gemarMonths.length - 1]})
                  </p>
                  <p className="font-score text-2xl font-extrabold text-slate-900 dark:text-sky-50 mt-0.5">
                    {gemarSummary?.totalCount || 0}{' '}
                    <span className="text-xs font-semibold text-slate-500">kali</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                    Nilai Konversi Otomatis
                  </p>
                  <p className="font-score text-2xl font-extrabold text-sky-700 dark:text-cyan-300 mt-0.5">
                    {gemarSummary?.conversion || 0}
                  </p>
                </div>
                <div className="sm:text-right">
                  <p className="text-xs font-bold text-teal-700 dark:text-teal-300">
                    NILAI RAPOR GEMAR TILAWAH
                  </p>
                  <div className="flex sm:justify-end items-baseline gap-2.5 mt-0.5">
                    <span className="font-score text-2xl font-extrabold text-teal-700 dark:text-teal-300">
                      {gemarSummary?.raporScore || 0}
                    </span>
                    <span className="font-score text-lg font-extrabold text-sky-700 dark:text-cyan-300">
                      ({gemarSummary?.predicate.letter})
                    </span>
                    {renderKeteranganText(
                      gemarSummary?.predicate.arabicLabel || gemarSummary?.predicate.label || '',
                      true
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* BATCH GROUP GEMAR TILAWAH TABLE */
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-xl border border-sky-200/75 dark:border-cyan-900/50">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-sky-100/80 dark:bg-slate-900/90 border-b border-sky-200/80 dark:border-cyan-900/60 font-bold text-slate-700 dark:text-sky-200">
                      <th className="py-2.5 px-2 text-center w-9 sticky left-0 bg-sky-100/95 dark:bg-slate-900 z-10">
                        No
                      </th>
                      <th className="py-2.5 px-2.5 min-w-[180px] sticky left-9 bg-sky-100/95 dark:bg-slate-900 z-10 border-r border-sky-200/70 dark:border-cyan-900/60">
                        Nama Siswa
                      </th>
                      {gemarMonths.map((m) => (
                        <th key={m} className="py-2.5 px-2 text-center whitespace-nowrap">
                          {m}
                        </th>
                      ))}
                      <th className="py-2.5 px-2.5 text-center bg-fuchsia-100/70 dark:bg-fuchsia-950/35 whitespace-nowrap">
                        Jumlah
                      </th>
                      <th className="py-2.5 px-2.5 text-center bg-amber-100/75 dark:bg-amber-950/35 whitespace-nowrap">
                        Konversi
                      </th>
                      <th className="py-2.5 px-2 text-center bg-rose-100/70 dark:bg-rose-950/35 whitespace-nowrap">
                        Plus
                      </th>
                      <th className="py-2.5 px-2.5 text-center bg-cyan-100/85 dark:bg-cyan-950/50 whitespace-nowrap">
                        Nilai Rapor
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60">
                    {activeStudents.map((st, idx) => {
                      const data = batchGemar[st.id] || createEmptyGemarTilawahData(activeSemester);
                      const sum = calculateGemarTilawahSummary(
                        data,
                        activeSemester,
                        db.predicateRules
                      );
                      return (
                        <tr key={st.id} className="hover:bg-sky-50/60 dark:hover:bg-sky-950/30">
                          <td className="py-2 px-2 text-center font-score font-bold text-slate-500 sticky left-0 bg-white/95 dark:bg-slate-950/95 z-10">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-2.5 font-semibold text-slate-900 dark:text-sky-50 sticky left-9 bg-white/95 dark:bg-slate-950/95 z-10 border-r border-sky-200/60 dark:border-cyan-900/50 whitespace-nowrap">
                            {formatPersonName(st.name, nameMode)}
                          </td>
                          {gemarMonths.map((m) => (
                            <td key={m} className="py-1.5 px-1.5 text-center">
                              <input
                                type="number"
                                min={0}
                                value={data.months[m] ?? 0}
                                onFocus={(e) => e.target.select()}
                                onChange={(e) =>
                                  updateBatchGemarMonth(st.id, m, Number(e.target.value))
                                }
                                className="font-score w-14 h-8 rounded-md border border-sky-200/80 dark:border-cyan-900/60 bg-white/90 dark:bg-slate-900 px-1.5 text-center font-semibold text-slate-900 dark:text-sky-50"
                              />
                            </td>
                          ))}
                          <td className="py-2 px-2.5 text-center font-score font-extrabold text-fuchsia-700 dark:text-fuchsia-300 bg-fuchsia-50/50 dark:bg-fuchsia-950/20">
                            {sum.totalCount}
                          </td>
                          <td className="py-2 px-2.5 text-center font-score font-extrabold text-teal-700 dark:text-teal-300 bg-amber-50/50 dark:bg-amber-950/20">
                            {sum.conversion}
                          </td>
                          <td className="py-1.5 px-1.5 text-center bg-rose-50/40 dark:bg-rose-950/15">
                            <input
                              type="number"
                              min={0}
                              value={data.plus ?? 0}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                updateBatchGemarPlus(st.id, Number(e.target.value))
                              }
                              className="font-score w-14 h-8 rounded-md border border-rose-200/80 dark:border-rose-900/50 bg-white dark:bg-slate-900 px-1.5 text-center font-bold text-slate-900 dark:text-sky-50"
                            />
                          </td>
                          <td className="py-2 px-2.5 text-center font-score text-sm font-extrabold text-sky-800 dark:text-cyan-300 bg-cyan-50/70 dark:bg-cyan-950/25">
                            {sum.raporScore}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveBatchGemar}
                  className="prism-cta inline-flex items-center gap-2 h-10 rounded-xl px-5 text-xs font-bold text-white cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>Simpan Semua Gemar Tilawah ({activeStudents.length} Siswa)</span>
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 5: ASPEK PEMBELAJARAN AL-QUR'AN (Read-only auto-linked items 1-4) */}
      {activeTab === 'aspek' && (
        <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-sky-50">
              5. Aspek Pembelajaran Al-Qur&apos;an
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Bacaan, Hafalan, Menulis (Khot), dan Gemar Tilawah terisi otomatis (tidak perlu diedit). Item <strong>Wafa Ghorib</strong> dan <strong>Wafa Tajwid</strong> dapat diaktifkan jika siswa sudah mengambil materinya.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-sky-200/70 dark:border-cyan-900/50 text-xs font-semibold text-slate-500 dark:text-sky-300/80">
                  <th className="py-2.5 pr-4">Item Penilaian</th>
                  <th className="py-2.5 px-3 w-36">Sumber / Status</th>
                  <th className="py-2.5 px-3 w-36 text-right">Nilai (0–{maxScore})</th>
                  <th className="py-2.5 px-3 text-center w-20">Huruf</th>
                  <th className="py-2.5 pl-4 text-center w-48">Keterangan Otomatis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100/80 dark:divide-cyan-950/60 text-sm">
                {aspekRubrics.map((rub) => {
                  const entry = syncedAspekScores.find((s) => s.rubricId === rub.id) || {
                    rubricId: rub.id,
                    score: 0,
                    passed: false,
                    notApplicable: false,
                  };
                  const autoSourceTab: GradingTab | null =
                    rub.code === 'ASP_BACAAN'
                      ? 'tilawah'
                      : rub.code === 'ASP_HAFALAN'
                        ? 'tahfidz'
                        : rub.code === 'ASP_MENULIS'
                          ? 'khot'
                          : rub.code === 'ASP_GEMAR'
                            ? 'gemar'
                            : null;
                  const isAutoLocked = autoSourceTab !== null;
                  const fieldKey = `asp-${rub.id}`;
                  const isInvalid = scoreWarning?.key === fieldKey;
                  const isNA = !isAutoLocked && Boolean(entry.notApplicable);
                  const pred = getPredicate(entry.score, db.predicateRules);
                  const isLow = !isNA && highlightLow && entry.score > 0 && entry.score < kkm;
                  return (
                    <tr
                      key={rub.id}
                      className={isLow ? 'bg-amber-500/10 dark:bg-amber-500/15' : undefined}
                    >
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-slate-900 dark:text-sky-50">{rub.name}</p>
                        {rub.arabicName && (
                          <p className="font-arabic text-xs text-slate-500 dark:text-sky-300/80">
                            ({rub.arabicName})
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {isAutoLocked ? (
                          <button
                            type="button"
                            onClick={() => setActiveTab(autoSourceTab)}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200/80 dark:border-cyan-800/50 bg-sky-50/80 dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-sky-700 dark:text-cyan-300 hover:bg-sky-100 cursor-pointer whitespace-nowrap"
                          >
                            <Lock className="h-3 w-3" />
                            <span>
                              Otomatis ·{' '}
                              {autoSourceTab === 'tilawah'
                                ? 'Tilawah'
                                : autoSourceTab === 'tahfidz'
                                  ? 'Tahfidz'
                                  : autoSourceTab === 'khot'
                                    ? 'Khot'
                                    : 'Gemar'}
                            </span>
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        ) : (
                          <OnOffLabelToggle
                            checked={!isNA}
                            onChange={(active) =>
                              updateAspekScore(rub.id, {
                                notApplicable: !active,
                                customNote: !active
                                  ? rub.defaultNote || `Belum ${rub.name}`
                                  : '',
                              })
                            }
                            onText="YA"
                            offText="BLM"
                            ariaLabel={`Status ikut penilaian ${rub.name}`}
                          />
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        {isAutoLocked ? (
                          <div className="inline-flex items-center justify-end w-28 h-10 rounded-lg border border-sky-200/60 dark:border-cyan-900/50 bg-slate-100/80 dark:bg-slate-900/60 px-3 font-score text-sm font-extrabold text-slate-800 dark:text-sky-100">
                            {entry.score}
                          </div>
                        ) : isNA ? (
                          <span className="text-xs text-slate-400 italic">Belum diambil</span>
                        ) : (
                          <input
                            type="number"
                            min={0}
                            max={maxScore}
                            value={entry.score}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => {
                              const valid = validateScoreInput(e.target.value, fieldKey);
                              if (valid !== null)
                                updateAspekScore(rub.id, { score: valid, customNote: '' });
                            }}
                            className={`font-score w-28 h-10 rounded-lg border px-3 text-sm font-bold text-right ${
                              isInvalid
                                ? 'border-rose-500 ring-2 ring-rose-500/30 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200'
                                : isLow
                                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200'
                                  : 'border-sky-200/90 dark:border-cyan-800/60 bg-white/90 dark:bg-slate-950/75 text-slate-900 dark:text-sky-50'
                            }`}
                          />
                        )}
                      </td>
                      <td className="py-3 px-3 text-center font-score font-bold text-sky-700 dark:text-cyan-300">
                        {isNA ? '—' : pred.letter}
                      </td>
                      <td className="py-3 pl-4 text-center">
                        {isNA ? (
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            {rub.defaultNote || `Belum ${rub.name}`}
                          </span>
                        ) : (
                          renderKeteranganText(pred.arabicLabel || pred.label)
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-sky-200/90 dark:border-cyan-800/70">
                <tr className="font-bold text-sm text-slate-800 dark:text-sky-100">
                  <td colSpan={2} className="py-3 pr-4">
                    Jumlah Nilai
                  </td>
                  <td className="py-3 px-3 text-right font-score font-extrabold text-slate-900 dark:text-sky-50">
                    {aspekSummary?.total || 0}
                  </td>
                  <td className="py-3 px-3 text-center text-slate-400">—</td>
                  <td className="py-3 pl-4 text-center text-slate-400">—</td>
                </tr>
                <tr className="font-bold text-sm bg-sky-50/85 dark:bg-sky-950/45 border-t border-sky-200/70 dark:border-cyan-900/60">
                  <td colSpan={2} className="py-3.5 pr-4 font-extrabold text-slate-900 dark:text-sky-50">
                    Rata-rata Aspek
                  </td>
                  <td className="py-3.5 px-3 text-right font-score text-base font-extrabold text-sky-700 dark:text-cyan-300">
                    {Math.round(aspekSummary?.average || 0)}
                  </td>
                  <td className="py-3.5 px-3 text-center font-score text-base font-extrabold text-sky-700 dark:text-cyan-300">
                    {aspekSummary?.predicate.letter}
                  </td>
                  <td className="py-3.5 pl-4 text-center">
                    {renderKeteranganText(
                      aspekSummary?.predicate.arabicLabel || aspekSummary?.predicate.label || '',
                      true
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {/* TAB 6: CATATAN PEMBELAJARAN AL-QUR'AN */}
      {activeTab === 'catatan' && (
        <section className="prism-glass rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="border-b border-sky-200/60 dark:border-cyan-900/50 pb-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-sky-50">
              6. Catatan Pembelajaran Al-Qur&apos;an
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Isi Target dan Capaian untuk <strong>{readingSectionTitle}</strong> dan <strong>Hafalan</strong>. Kalimat penutup di bagian bawah rapor menggunakan template tetap.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Kolom Bacaan Wafa / Dirosa Anak */}
            <div className="rounded-2xl border border-sky-200/75 dark:border-cyan-900/50 bg-white/60 dark:bg-slate-950/45 p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-sky-800 dark:text-cyan-300">
                {readingSectionTitle}
              </h3>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Target
                </label>
                <input
                  type="text"
                  value={draft.notes.wafaTarget}
                  onChange={(e) =>
                    setDraft({ ...draft, notes: { ...draft.notes, wafaTarget: e.target.value } })
                  }
                  placeholder={
                    currentReadingMethod === 'dirosa_anak'
                      ? 'Contoh: Dirosa Anak 3 (Halaman 20)'
                      : 'Contoh: Wafa 5 (Halaman 22)'
                  }
                  className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/95 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-sky-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Capaian
                </label>
                <textarea
                  rows={3}
                  value={draft.notes.wafaAchievement}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      notes: { ...draft.notes, wafaAchievement: e.target.value },
                    })
                  }
                  placeholder={
                    currentReadingMethod === 'dirosa_anak'
                      ? 'Contoh: Alhamdulillah ananda telah menyelesaikan Dirosa Anak 2 hal 36'
                      : 'Contoh: Belum Tercapai, Ananda berada di Wafa 4 hal 44'
                  }
                  className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/95 dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
                />
              </div>
            </div>

            {/* Kolom Hafalan */}
            <div className="rounded-2xl border border-sky-200/75 dark:border-cyan-900/50 bg-white/60 dark:bg-slate-950/45 p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-teal-700 dark:text-teal-300">
                Hafalan
              </h3>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Target
                </label>
                <input
                  type="text"
                  value={draft.notes.hafalanTarget}
                  onChange={(e) =>
                    setDraft({ ...draft, notes: { ...draft.notes, hafalanTarget: e.target.value } })
                  }
                  placeholder="Contoh: Qs. Al-Mursalat dan Qs. Al-Insan ayat 1-16"
                  className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/95 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-sky-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-sky-100 mb-1.5">
                  Capaian
                </label>
                <textarea
                  rows={3}
                  value={draft.notes.hafalanAchievement}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      notes: { ...draft.notes, hafalanAchievement: e.target.value },
                    })
                  }
                  placeholder="Contoh: Qodarullah belum mencapai target, ananda telah menyelesaikan Surah Al-Mursalat dan Al Insan ayat 1-16"
                  className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/95 dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-sky-50"
                />
              </div>
            </div>
          </div>

          {/* Editable Closing Note with Default Template */}
          <div className="rounded-2xl border border-sky-200/80 dark:border-cyan-900/50 bg-sky-50/60 dark:bg-slate-900/65 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="grading-closing-note"
                className="text-xs font-bold text-slate-700 dark:text-sky-100"
              >
                Kalimat Penutup Bagian Bawah Rapor (Dapat Diedit)
              </label>
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    notes: { ...draft.notes, closingNote: FIXED_CLOSING_NOTE },
                  })
                }
                className="text-[11px] font-semibold text-sky-700 dark:text-cyan-300 hover:underline cursor-pointer"
              >
                Kembalikan Teks Bawaan
              </button>
            </div>
            <textarea
              id="grading-closing-note"
              rows={2}
              value={draft.notes.closingNote || ''}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  notes: { ...draft.notes, closingNote: e.target.value },
                })
              }
              placeholder={FIXED_CLOSING_NOTE}
              className="w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/95 dark:bg-slate-950/80 px-3.5 py-2.5 text-xs sm:text-sm italic text-slate-900 dark:text-sky-50 focus:border-sky-500 focus:outline-none"
            />
          </div>
        </section>
      )}
      </div>

      {/* Compact Footer Tab Navigation & Save */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={currentTabIdx <= 0}
            onClick={() => setActiveTab(GRADING_TABS[currentTabIdx - 1].id)}
            className="inline-flex items-center gap-1 h-10 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/85 dark:bg-slate-900/75 px-3.5 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:bg-sky-50 cursor-pointer disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Sebelumnya</span>
          </button>
          <button
            type="button"
            disabled={currentTabIdx >= GRADING_TABS.length - 1}
            onClick={() => setActiveTab(GRADING_TABS[currentTabIdx + 1].id)}
            className="inline-flex items-center gap-1 h-10 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/85 dark:bg-slate-900/75 px-3.5 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:bg-sky-50 cursor-pointer disabled:opacity-40"
          >
            <span>Berikutnya</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleSave}
          className="prism-cta inline-flex items-center gap-2 h-11 rounded-xl px-6 text-xs sm:text-sm font-bold text-white cursor-pointer"
        >
          {justSaved ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
          <span>{justSaved ? 'Nilai Tersimpan' : 'Simpan Nilai Siswa'}</span>
        </button>
      </div>

      {/* MODAL: TETAPKAN TARGET SURAH HAFALAN (JUZ 30 & JUZ 29) */}
      {targetModalOpen && (
        <div className="animate-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="animate-modal-enter prism-glass w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-sky-200/70 dark:border-cyan-900/50">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-sky-50">
                  Tetapkan Target Surah Hafalan
                </h2>
                <p className="text-xs text-slate-500 dark:text-sky-300/80">
                  Centang surah target dari Juz 30 atau Juz 29. Nilai surah yang sudah diisi tetap aman.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTargetModalOpen(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-sky-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup jendela target surah"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-5 pt-4 pb-3 space-y-3 border-b border-sky-200/60 dark:border-cyan-900/40">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <p className="text-[11px] font-semibold text-slate-600 dark:text-sky-200 mb-1.5">
                    Terapkan Target Untuk
                  </p>
                  <SegmentedRadio<'single' | 'group'>
                    value={targetScope}
                    onChange={setTargetScope}
                    ariaLabel="Pilih cakupan target hafalan"
                    options={[
                      { value: 'single', label: 'Siswa Ini Saja' },
                      { value: 'group', label: activeGroupLabel },
                    ]}
                  />
                </div>

                <div>
                  <p className="text-[11px] font-semibold text-slate-600 dark:text-sky-200 mb-1.5">
                    Pilih Daftar Juz
                  </p>
                  <SegmentedRadio<'30' | '29'>
                    value={targetJuz}
                    onChange={setTargetJuz}
                    ariaLabel="Pilih Juz 30 atau Juz 29"
                    options={[
                      { value: '30', label: `Juz 30 (${selectedJuz30Count}/37)` },
                      { value: '29', label: `Juz 29 (${selectedJuz29Count}/11)` },
                    ]}
                  />
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  value={surahSearch}
                  onChange={(e) => setSurahSearch(e.target.value)}
                  placeholder="Cari nama surah (contoh: An-Nas, Al-Mursalat, المرسلات)…"
                  className="prism-control w-full rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/90 dark:bg-slate-950/75 pl-10 pr-4 text-xs sm:text-sm text-slate-900 dark:text-sky-50"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {visibleCatalogSurahs.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Surah tidak ditemukan pada Juz {targetJuz}. Coba ganti ke Juz {targetJuz === '30' ? '29' : '30'}.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {visibleCatalogSurahs.map((surah) => {
                    const checked = selectedSurahIds.includes(surah.id);
                    return (
                      <button
                        key={surah.id}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        onClick={() => toggleSurahSelection(surah.id)}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer ${
                          checked
                            ? 'border-sky-500 dark:border-cyan-400 bg-sky-500/12 dark:bg-cyan-500/20 shadow-xs'
                            : 'border-sky-200/80 dark:border-cyan-900/60 bg-white/75 dark:bg-slate-950/55 hover:border-sky-400/70'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-score text-[10px] font-bold text-slate-400 w-4 shrink-0">
                              {surah.order}.
                            </span>
                            <span
                              dir="rtl"
                              className="font-arabic text-base font-bold text-slate-900 dark:text-sky-50 truncate"
                            >
                              {surah.arabicName}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-sky-300/80 pl-5 truncate">
                            {surah.latinName}
                          </p>
                        </div>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                            checked
                              ? 'border-sky-600 bg-sky-600 dark:border-cyan-400 dark:bg-cyan-500 text-white dark:text-slate-950'
                              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                          }`}
                        >
                          {checked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-sky-200/70 dark:border-cyan-900/50 bg-white/60 dark:bg-slate-950/60">
              <div className="flex items-center gap-3 text-xs">
                <span className="font-semibold text-slate-700 dark:text-sky-100">
                  Terpilih:{' '}
                  <strong className="font-score text-sky-700 dark:text-cyan-300">
                    {selectedSurahIds.length}
                  </strong>{' '}
                  surah
                </span>
                {selectedSurahIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedSurahIds([])}
                    className="text-rose-600 dark:text-rose-400 font-semibold hover:underline cursor-pointer"
                  >
                    Kosongkan
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTargetModalOpen(false)}
                  className="h-10 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 px-4 text-xs font-semibold text-slate-700 dark:text-sky-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleApplyTargets}
                  className="prism-cta inline-flex items-center gap-1.5 h-10 rounded-xl px-5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  <Check className="h-4 w-4" />
                  <span>Terapkan ({selectedSurahIds.length} Surah)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM DELETE SURAH DIALOG */}
      <ConfirmDialog
        open={Boolean(deleteSurahTarget)}
        title="Hapus Surah Hafalan?"
        message={`Surah "${deleteSurahTarget?.surahName || ''}" beserta nilainya untuk siswa ini akan dihapus dari daftar target hafalan. Lanjutkan?`}
        confirmLabel="Ya, Hapus Surah"
        onConfirm={confirmRemoveSurah}
        onCancel={() => setDeleteSurahTarget(null)}
      />
    </div>
  );
};
