import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createEmptyAssessment,
  DEFAULT_BACKUP_FOLDER_ID,
  DEFAULT_BACKUP_MAX_FILES,
  INITIAL_DATABASE,
  normalizeRaporLayout,
  normalizeSurahKey,
  SurahCatalogItem,
} from '../data/seedData';
import { gasApi, getEffectiveGasUrl, loadLocalStore, saveLocalStore } from '../services/gasApi';
import {
  AppDatabase,
  ClassGroup,
  DriveFolderConfig,
  NameCaseMode,
  PredicateRule,
  RubricItem,
  SchoolSettings,
  SemesterType,
  StudentAssessment,
  StudentRecord,
  TeacherUser,
} from '../types/bthq';
import {
  applyRuntimeBranding,
  calculateOverallAssessment,
  findStudentAssessment,
  formatPersonName,
  getAssessmentKey,
  normalizePhoneKey,
  resolveSyncedAspekScores,
  sanitizePhoneDigits,
} from '../utils/formatters';

interface ToastNotice {
  id: string;
  tone: 'success' | 'error' | 'info';
  message: string;
}

interface AppContextValue {
  db: AppDatabase;
  currentUser: TeacherUser | null;
  selectedSemester: SemesterType | null;
  activeSemester: SemesterType;
  setActiveSemester: (sem: SemesterType) => void;
  isDark: boolean;
  setIsDark: (dark: boolean) => void;
  isBooting: boolean;
  isConnectedRemote: boolean;
  effectiveGasUrl: string;
  toast: ToastNotice | null;
  showToast: (tone: ToastNotice['tone'], message: string) => void;
  clearToast: () => void;
  loginWithCredential: (rawInput: string) => Promise<{ ok: boolean; message: string }>;
  logout: () => void;
  setNameCaseMode: (mode: NameCaseMode) => void;
  setTeacherNameCaseMode: (mode: NameCaseMode) => void;
  upsertTeacher: (teacher: TeacherUser) => Promise<boolean>;
  deleteTeacher: (teacherId: string) => Promise<void>;
  upsertGroup: (group: ClassGroup) => Promise<void>;
  deleteGroup: (groupId: string) => Promise<void>;
  upsertStudent: (student: StudentRecord) => Promise<void>;
  deleteStudent: (studentId: string) => Promise<void>;
  saveAssessment: (assessment: StudentAssessment) => Promise<void>;
  saveMultipleAssessments: (assessments: StudentAssessment[], notice?: string) => Promise<void>;
  applyTahfidzTargets: (studentIds: string[], targetSurahs: SurahCatalogItem[]) => Promise<void>;
  saveRubricConfig: (items: RubricItem[], rules: PredicateRule[]) => Promise<void>;
  saveSchoolSettings: (settings: SchoolSettings) => Promise<void>;
  syncDriveFolders: (rootFolderId: string, folders: DriveFolderConfig[]) => Promise<DriveFolderConfig[]>;
  initRemoteSheets: (customUrl?: string) => Promise<void>;
  refreshFromRemote: (customUrl?: string) => Promise<void>;
  pushLocalDataToRemote: (customUrl?: string) => Promise<void>;
  runManualBackup: (customUrl?: string, folderId?: string, maxFiles?: number) => Promise<void>;
}

const THEME_KEY = 'bthq_theme_dark_v2';
const SESSION_KEY = 'bthq_session_user_v2';
const SEMESTER_KEY = 'bthq_active_semester_v1';

const AppContext = createContext<AppContextValue | null>(null);

function normalizeAssessmentsRecord(
  raw: Record<string, StudentAssessment> | undefined
): Record<string, StudentAssessment> {
  if (!raw || typeof raw !== 'object') return {};
  const next: Record<string, StudentAssessment> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (!val || !val.studentId) continue;
    const sem: SemesterType = val.semester === 'Genap' ? 'Genap' : 'Ganjil';
    const canonicalKey = getAssessmentKey(val.studentId, sem);
    next[canonicalKey] = {
      ...val,
      semester: sem,
    };
    // Preserve key only if it already matches canonical
    if (key === canonicalKey) {
      next[key] = { ...val, semester: sem };
    }
  }
  return next;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<AppDatabase>(() => {
    const cached = loadLocalStore();
    if (!cached) return INITIAL_DATABASE;
    return {
      ...INITIAL_DATABASE,
      ...cached,
      groups: Array.isArray(cached.groups) ? cached.groups : INITIAL_DATABASE.groups,
      assessments: normalizeAssessmentsRecord(cached.assessments),
      settings: {
        ...INITIAL_DATABASE.settings,
        ...(cached.settings || {}),
        nameCaseMode: cached.settings?.nameCaseMode || 'CAPS',
        teacherNameCaseMode: cached.settings?.teacherNameCaseMode || 'PROPER',
        raporLayout: normalizeRaporLayout(cached.settings?.raporLayout),
        backupFolderId: cached.settings?.backupFolderId || DEFAULT_BACKUP_FOLDER_ID,
        backupMaxFiles: cached.settings?.backupMaxFiles || DEFAULT_BACKUP_MAX_FILES,
      },
    };
  });

  const [currentUser, setCurrentUser] = useState<TeacherUser | null>(() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as TeacherUser) : null;
    } catch {
      return null;
    }
  });

  const [selectedSemester, setSelectedSemesterState] = useState<SemesterType | null>(() => {
    try {
      const saved = sessionStorage.getItem(SEMESTER_KEY);
      if (saved === 'Ganjil' || saved === 'Genap') return saved;
      return null;
    } catch {
      return null;
    }
  });

  const activeSemester: SemesterType = selectedSemester || db.settings.semester || 'Ganjil';

  const setActiveSemester = useCallback((sem: SemesterType) => {
    setSelectedSemesterState(sem);
    try {
      sessionStorage.setItem(SEMESTER_KEY, sem);
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const [isDark, setIsDarkState] = useState<boolean>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved !== null) return saved === 'true';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  const [isBooting, setIsBooting] = useState(true);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const effectiveGasUrl = useMemo(
    () => getEffectiveGasUrl(db.settings.gasWebAppUrlOverride),
    [db.settings.gasWebAppUrlOverride]
  );

  const isConnectedRemote = Boolean(effectiveGasUrl);

  const showToast = useCallback((tone: ToastNotice['tone'], message: string) => {
    setToast({ id: String(Date.now()), tone, message });
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(THEME_KEY, String(isDark));
  }, [isDark]);

  const setIsDark = useCallback((dark: boolean) => {
    setIsDarkState(dark);
  }, []);

  useEffect(() => {
    saveLocalStore(db);
    applyRuntimeBranding(db.settings);
  }, [db]);

  const applyRemoteSnapshot = useCallback((remote: Partial<AppDatabase>) => {
    setDb((prev) => ({
      ...prev,
      teachers: Array.isArray(remote.teachers) ? remote.teachers : prev.teachers,
      groups: Array.isArray(remote.groups) ? remote.groups : prev.groups,
      students: Array.isArray(remote.students) ? remote.students : prev.students,
      rubricItems:
        Array.isArray(remote.rubricItems) && remote.rubricItems.length > 0
          ? remote.rubricItems
          : prev.rubricItems,
      predicateRules:
        Array.isArray(remote.predicateRules) && remote.predicateRules.length > 0
          ? remote.predicateRules
          : prev.predicateRules,
      assessments:
        remote.assessments && typeof remote.assessments === 'object'
          ? normalizeAssessmentsRecord(remote.assessments)
          : prev.assessments,
      settings: {
        ...prev.settings,
        ...(remote.settings || {}),
        nameCaseMode: remote.settings?.nameCaseMode || prev.settings.nameCaseMode || 'CAPS',
        teacherNameCaseMode:
          remote.settings?.teacherNameCaseMode || prev.settings.teacherNameCaseMode || 'PROPER',
        raporLayout: normalizeRaporLayout({
          ...(prev.settings.raporLayout || {}),
          ...(remote.settings?.raporLayout || {}),
        }),
        backupFolderId:
          remote.settings?.backupFolderId || prev.settings.backupFolderId || DEFAULT_BACKUP_FOLDER_ID,
        backupMaxFiles:
          remote.settings?.backupMaxFiles || prev.settings.backupMaxFiles || DEFAULT_BACKUP_MAX_FILES,
        gasWebAppUrlOverride: prev.settings.gasWebAppUrlOverride,
      },
    }));
  }, []);

  useEffect(() => {
    let active = true;
    const boot = async () => {
      try {
        if (effectiveGasUrl) {
          const res = await gasApi.fetchBootstrap(effectiveGasUrl);
          if (active && res.ok && res.data) {
            applyRemoteSnapshot(res.data);
          }
        }
      } catch {
        // Tetap tampilkan data tersimpan bila jaringan sementara terputus
      } finally {
        if (active) {
          setIsBooting(false);
        }
      }
    };
    void boot();
    return () => {
      active = false;
    };
  }, [effectiveGasUrl, applyRemoteSnapshot]);

  const refreshFromRemote = useCallback(
    async (customUrl?: string) => {
      const targetUrl = (customUrl || '').trim() || effectiveGasUrl;
      if (!targetUrl) {
        showToast('info', 'Layanan penyimpanan sekolah belum terhubung.');
        return;
      }
      if (customUrl && customUrl.trim() !== db.settings.gasWebAppUrlOverride) {
        setDb((prev) => ({
          ...prev,
          settings: { ...prev.settings, gasWebAppUrlOverride: customUrl.trim() },
        }));
      }
      try {
        const res = await gasApi.fetchBootstrap(targetUrl);
        if (res.ok && res.data) {
          applyRemoteSnapshot(res.data);
          showToast('success', 'Data terbaru berhasil dimuat.');
        } else {
          showToast('error', res.message || 'Gagal memuat data terbaru.');
        }
      } catch {
        showToast('error', 'Tidak dapat menjangkau layanan penyimpanan. Periksa koneksi internet.');
      }
    },
    [db.settings.gasWebAppUrlOverride, effectiveGasUrl, applyRemoteSnapshot, showToast]
  );

  const pushLocalDataToRemote = useCallback(
    async (customUrl?: string) => {
      const targetUrl = (customUrl || '').trim() || effectiveGasUrl;
      if (!targetUrl) {
        showToast('info', 'Masukkan URL Web App Apps Script terlebih dahulu.');
        return;
      }
      if (customUrl && customUrl.trim() !== db.settings.gasWebAppUrlOverride) {
        setDb((prev) => ({
          ...prev,
          settings: { ...prev.settings, gasWebAppUrlOverride: customUrl.trim() },
        }));
      }
      try {
        const assessmentsPayload = Object.values(db.assessments).map((asm) => {
          const student = db.students.find((s) => s.id === asm.studentId);
          const group = db.groups.find((g) => g.id === (asm.groupId || student?.groupId));
          const syncedAspek = resolveSyncedAspekScores(
            asm,
            db.rubricItems,
            db.predicateRules,
            db.settings.kkm
          );
          const cleanAsm: StudentAssessment = { ...asm, aspekScores: syncedAspek };
          const summary = calculateOverallAssessment(cleanAsm, db.rubricItems, db.predicateRules);
          return {
            assessment: cleanAsm,
            summaryMeta: {
              nis: student?.nis || '',
              studentName: student?.name || '',
              className: student?.className || '',
              groupName: group?.name || student?.halaqah || '',
              teacherId: group?.teacherId || student?.teacherId || '',
              tilawahAvg: summary.tilawahAvg,
              tahfidzAvg: summary.tahfidzAvg,
              aspekAvg: summary.aspekAvg,
              overallAvg: summary.overallAvg,
              predicateLetter: summary.predicate.letter,
            },
          };
        });

        const res = await gasApi.syncAllData(targetUrl, {
          teachers: db.teachers,
          groups: db.groups,
          students: db.students,
          rubricItems: db.rubricItems,
          predicateRules: db.predicateRules,
          settings: db.settings,
          assessments: assessmentsPayload,
        });
        if (res.ok && res.data) {
          applyRemoteSnapshot(res.data);
        }
        showToast(res.ok ? 'success' : 'error', res.message);
      } catch {
        showToast('error', 'Gagal mengirim data ke Google Sheets. Pastikan URL Web App benar.');
      }
    },
    [
      db.assessments,
      db.groups,
      db.predicateRules,
      db.rubricItems,
      db.settings,
      db.students,
      db.teachers,
      effectiveGasUrl,
      applyRemoteSnapshot,
      showToast,
    ]
  );

  const loginWithCredential = useCallback(
    async (rawInput: string): Promise<{ ok: boolean; message: string }> => {
      const trimmed = rawInput.trim();

      // Clear previous semester selection so user explicitly chooses Semester 1 or 2 after login
      setSelectedSemesterState(null);
      try {
        sessionStorage.removeItem(SEMESTER_KEY);
      } catch {
        // ignore
      }

      if (trimmed === '.') {
        const superUser =
          db.teachers.find((t) => t.role === 'superadmin') || {
            id: 'usr-super-1',
            name: 'ADMIN SEKOLAH',
            gender: 'L' as const,
            waNumber: '',
            role: 'superadmin' as const,
            halaqah: 'Pengelola Utama',
            active: true,
            createdAt: new Date().toISOString(),
          };
        setCurrentUser(superUser);
        localStorage.setItem(SESSION_KEY, JSON.stringify(superUser));
        if (effectiveGasUrl) {
          void gasApi
            .fetchBootstrap(effectiveGasUrl)
            .then((bootRes) => {
              if (bootRes.ok && bootRes.data) applyRemoteSnapshot(bootRes.data);
            })
            .catch(() => {});
        }
        return { ok: true, message: `Selamat datang, ${superUser.name}.` };
      }

      const digits = sanitizePhoneDigits(trimmed);
      if (digits.length < 9) {
        return { ok: false, message: 'Masukkan nomor WhatsApp yang valid (minimal 9 angka).' };
      }

      if (effectiveGasUrl) {
        try {
          const res = await gasApi.loginByWa(effectiveGasUrl, digits);
          if (res.ok && res.data) {
            if (!res.data.active) {
              return { ok: false, message: 'Akun Anda sedang nonaktif. Silakan hubungi admin sekolah.' };
            }
            setCurrentUser(res.data);
            localStorage.setItem(SESSION_KEY, JSON.stringify(res.data));
            try {
              const bootRes = await gasApi.fetchBootstrap(effectiveGasUrl);
              if (bootRes.ok && bootRes.data) {
                applyRemoteSnapshot(bootRes.data);
              }
            } catch {
              // Abaikan jika gagal memuat snapshot sekunder
            }
            return { ok: true, message: `Selamat datang, ${res.data.name}.` };
          }
          return {
            ok: false,
            message: res.message || 'Nomor WhatsApp belum terdaftar. Silakan hubungi admin sekolah.',
          };
        } catch {
          return {
            ok: false,
            message: 'Tidak dapat terhubung ke layanan sekolah. Periksa koneksi internet Anda.',
          };
        }
      }

      const targetKey = normalizePhoneKey(digits);
      const found = db.teachers.find(
        (t) => t.role !== 'superadmin' && normalizePhoneKey(t.waNumber) === targetKey
      );
      if (!found) {
        return {
          ok: false,
          message: 'Nomor WhatsApp belum terdaftar. Silakan hubungi admin sekolah.',
        };
      }
      if (!found.active) {
        return { ok: false, message: 'Akun Anda sedang nonaktif. Silakan hubungi admin sekolah.' };
      }
      setCurrentUser(found);
      localStorage.setItem(SESSION_KEY, JSON.stringify(found));
      return { ok: true, message: `Selamat datang, ${found.name}.` };
    },
    [db.teachers, effectiveGasUrl, applyRemoteSnapshot]
  );

  const logout = useCallback(() => {
    setCurrentUser(null);
    setSelectedSemesterState(null);
    localStorage.removeItem(SESSION_KEY);
    try {
      sessionStorage.removeItem(SEMESTER_KEY);
    } catch {
      // ignore
    }
  }, []);

  // Toggle khusus Capslock Nama Siswa
  const setNameCaseMode = useCallback((mode: NameCaseMode) => {
    setDb((prev) => ({
      ...prev,
      students: prev.students.map((s) => ({ ...s, name: formatPersonName(s.name, mode) })),
      settings: { ...prev.settings, nameCaseMode: mode },
    }));
  }, []);

  // Toggle khusus Capslock Nama Guru & Kepala Sekolah
  const setTeacherNameCaseMode = useCallback((mode: NameCaseMode) => {
    setDb((prev) => ({
      ...prev,
      teachers: prev.teachers.map((t) => ({ ...t, name: formatPersonName(t.name, mode) })),
      settings: {
        ...prev.settings,
        principalName: formatPersonName(prev.settings.principalName, mode),
        teacherNameCaseMode: mode,
      },
    }));
    setCurrentUser((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, name: formatPersonName(prev.name, mode) };
      localStorage.setItem(SESSION_KEY, JSON.stringify(updated));
      return updated;
    });
  }, []);

  const upsertTeacher = useCallback(
    async (teacher: TeacherUser): Promise<boolean> => {
      const cleanWa = sanitizePhoneDigits(teacher.waNumber);
      if (teacher.role !== 'superadmin' && cleanWa.length < 9) {
        showToast('error', 'Nomor WhatsApp guru minimal 9 digit angka.');
        return false;
      }

      const targetKey = normalizePhoneKey(cleanWa);
      if (cleanWa) {
        const duplicate = db.teachers.find(
          (t) =>
            t.role !== 'superadmin' &&
            t.id !== teacher.id &&
            normalizePhoneKey(t.waNumber) === targetKey
        );
        if (duplicate) {
          showToast(
            'error',
            `Nomor WA ${cleanWa} sudah digunakan oleh ${duplicate.name}.`
          );
          return false;
        }
      }

      const cleanTeacher: TeacherUser = {
        ...teacher,
        gender: teacher.gender === 'P' ? 'P' : 'L',
        waNumber: cleanWa,
      };

      setDb((prev) => {
        const exists = prev.teachers.some((t) => t.id === cleanTeacher.id);
        const teachers = exists
          ? prev.teachers.map((t) => (t.id === cleanTeacher.id ? cleanTeacher : t))
          : [...prev.teachers, cleanTeacher];
        return { ...prev, teachers };
      });

      if (currentUser?.id === cleanTeacher.id) {
        setCurrentUser(cleanTeacher);
        localStorage.setItem(SESSION_KEY, JSON.stringify(cleanTeacher));
      }

      try {
        const res = await gasApi.saveTeacher(effectiveGasUrl, cleanTeacher);
        showToast(res.ok ? 'success' : 'error', res.message);
        return res.ok;
      } catch {
        showToast('error', 'Gagal menyimpan data guru. Periksa koneksi internet Anda.');
        return false;
      }
    },
    [currentUser?.id, db.teachers, effectiveGasUrl, showToast]
  );

  const deleteTeacher = useCallback(
    async (teacherId: string) => {
      setDb((prev) => ({
        ...prev,
        teachers: prev.teachers.filter((t) => t.id !== teacherId),
      }));
      try {
        const res = await gasApi.deleteTeacher(effectiveGasUrl, teacherId);
        showToast(res.ok ? 'success' : 'error', res.message);
      } catch {
        showToast('error', 'Gagal menghapus data guru. Periksa koneksi internet Anda.');
      }
    },
    [effectiveGasUrl, showToast]
  );

  const upsertGroup = useCallback(
    async (group: ClassGroup) => {
      setDb((prev) => {
        const exists = prev.groups.some((g) => g.id === group.id);
        const groups = exists
          ? prev.groups.map((g) => (g.id === group.id ? group : g))
          : [...prev.groups, group];
        const students = prev.students.map((st) =>
          st.groupId === group.id
            ? {
                ...st,
                halaqah: group.name,
                teacherId: group.teacherId,
              }
            : st
        );
        return { ...prev, groups, students };
      });
      try {
        const res = await gasApi.saveGroup(effectiveGasUrl, group);
        showToast(res.ok ? 'success' : 'error', res.message);
      } catch {
        showToast('error', 'Gagal menyimpan data kelas/kelompok.');
      }
    },
    [effectiveGasUrl, showToast]
  );

  const deleteGroup = useCallback(
    async (groupId: string) => {
      setDb((prev) => ({
        ...prev,
        groups: prev.groups.filter((g) => g.id !== groupId),
      }));
      try {
        const res = await gasApi.deleteGroup(effectiveGasUrl, groupId);
        showToast(res.ok ? 'success' : 'error', res.message);
      } catch {
        showToast('error', 'Gagal menghapus data kelas/kelompok.');
      }
    },
    [effectiveGasUrl, showToast]
  );

  const upsertStudent = useCallback(
    async (student: StudentRecord) => {
      const cleanStudent: StudentRecord = {
        ...student,
        parentWa: sanitizePhoneDigits(student.parentWa),
      };
      setDb((prev) => {
        const exists = prev.students.some((s) => s.id === cleanStudent.id);
        const students = exists
          ? prev.students.map((s) => (s.id === cleanStudent.id ? cleanStudent : s))
          : [...prev.students, cleanStudent];
        return { ...prev, students };
      });
      try {
        const res = await gasApi.saveStudent(effectiveGasUrl, cleanStudent);
        showToast(res.ok ? 'success' : 'error', res.message);
      } catch {
        showToast('error', 'Gagal menyimpan data siswa.');
      }
    },
    [effectiveGasUrl, showToast]
  );

  const deleteStudent = useCallback(
    async (studentId: string) => {
      setDb((prev) => {
        const nextAssessments = { ...prev.assessments };
        delete nextAssessments[studentId];
        delete nextAssessments[getAssessmentKey(studentId, 'Ganjil')];
        delete nextAssessments[getAssessmentKey(studentId, 'Genap')];
        return {
          ...prev,
          students: prev.students.filter((s) => s.id !== studentId),
          assessments: nextAssessments,
        };
      });
      try {
        const res = await gasApi.deleteStudent(effectiveGasUrl, studentId);
        showToast(res.ok ? 'success' : 'error', res.message);
      } catch {
        showToast('error', 'Gagal menghapus data siswa.');
      }
    },
    [effectiveGasUrl, showToast]
  );

  const saveAssessment = useCallback(
    async (assessment: StudentAssessment) => {
      const sem: SemesterType = assessment.semester === 'Genap' ? 'Genap' : activeSemester;
      const syncedAspek = resolveSyncedAspekScores(
        { ...assessment, semester: sem },
        db.rubricItems,
        db.predicateRules,
        db.settings.kkm
      );
      const stamped: StudentAssessment = {
        ...assessment,
        id: `asm-${assessment.studentId}-${sem}`,
        semester: sem,
        aspekScores: syncedAspek,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.name || assessment.updatedBy,
      };
      const storageKey = getAssessmentKey(stamped.studentId, sem);
      const student = db.students.find((s) => s.id === stamped.studentId);
      const group = db.groups.find((g) => g.id === (stamped.groupId || student?.groupId));
      const summary = calculateOverallAssessment(stamped, db.rubricItems, db.predicateRules);

      setDb((prev) => ({
        ...prev,
        assessments: {
          ...prev.assessments,
          [storageKey]: stamped,
        },
      }));

      try {
        const res = await gasApi.saveAssessment(effectiveGasUrl, stamped, {
          nis: student?.nis || '',
          studentName: student?.name || '',
          className: student?.className || '',
          groupName: group?.name || student?.halaqah || '',
          teacherId: group?.teacherId || student?.teacherId || '',
          tilawahAvg: summary.tilawahAvg,
          tahfidzAvg: summary.tahfidzAvg,
          aspekAvg: summary.aspekAvg,
          overallAvg: summary.overallAvg,
          predicateLetter: summary.predicate.letter,
        });
        showToast(res.ok ? 'success' : 'error', res.message);
      } catch {
        showToast('error', 'Gagal menyimpan nilai. Periksa koneksi internet Anda.');
      }
    },
    [
      activeSemester,
      currentUser?.name,
      db.groups,
      db.predicateRules,
      db.rubricItems,
      db.settings.kkm,
      db.students,
      effectiveGasUrl,
      showToast,
    ]
  );

  const saveMultipleAssessments = useCallback(
    async (assessments: StudentAssessment[], notice?: string) => {
      if (assessments.length === 0) return;
      const nowIso = new Date().toISOString();
      const updatedMap: Record<string, StudentAssessment> = {};

      for (const asm of assessments) {
        const sem: SemesterType = asm.semester === 'Genap' ? 'Genap' : activeSemester;
        const syncedAspek = resolveSyncedAspekScores(
          { ...asm, semester: sem },
          db.rubricItems,
          db.predicateRules,
          db.settings.kkm
        );
        const stamped: StudentAssessment = {
          ...asm,
          id: `asm-${asm.studentId}-${sem}`,
          semester: sem,
          aspekScores: syncedAspek,
          updatedAt: nowIso,
          updatedBy: currentUser?.name || asm.updatedBy,
        };
        updatedMap[getAssessmentKey(stamped.studentId, sem)] = stamped;
      }

      setDb((prev) => ({
        ...prev,
        assessments: {
          ...prev.assessments,
          ...updatedMap,
        },
      }));

      showToast(
        'success',
        notice || `Nilai berhasil disimpan untuk ${assessments.length} siswa.`
      );

      if (!effectiveGasUrl) return;

      for (const stamped of Object.values(updatedMap)) {
        const student = db.students.find((s) => s.id === stamped.studentId);
        const group = db.groups.find((g) => g.id === (stamped.groupId || student?.groupId));
        const summary = calculateOverallAssessment(stamped, db.rubricItems, db.predicateRules);
        try {
          await gasApi.saveAssessment(effectiveGasUrl, stamped, {
            nis: student?.nis || '',
            studentName: student?.name || '',
            className: student?.className || '',
            groupName: group?.name || student?.halaqah || '',
            teacherId: group?.teacherId || student?.teacherId || '',
            tilawahAvg: summary.tilawahAvg,
            tahfidzAvg: summary.tahfidzAvg,
            aspekAvg: summary.aspekAvg,
            overallAvg: summary.overallAvg,
            predicateLetter: summary.predicate.letter,
          });
        } catch {
          // Background sync failure ignored so UI remains responsive
        }
      }
    },
    [
      activeSemester,
      currentUser?.name,
      db.groups,
      db.predicateRules,
      db.rubricItems,
      db.settings.kkm,
      db.students,
      effectiveGasUrl,
      showToast,
    ]
  );

  const applyTahfidzTargets = useCallback(
    async (studentIds: string[], targetSurahs: SurahCatalogItem[]) => {
      if (studentIds.length === 0) return;
      const nowIso = new Date().toISOString();
      const updatedMap: Record<string, StudentAssessment> = {};

      for (const sid of studentIds) {
        const student = db.students.find((s) => s.id === sid);
        if (!student) continue;
        const base =
          findStudentAssessment(db.assessments, sid, activeSemester) ||
          createEmptyAssessment(
            sid,
            student.groupId,
            db.rubricItems,
            activeSemester,
            db.settings.academicYear,
            currentUser?.name || 'Pengajar BTHQ'
          );

        const nextSurahs = targetSurahs.map((cat, idx) => {
          const catKey = normalizeSurahKey(cat.arabicName);
          const existing = base.tahfidzSurahs.find(
            (s) =>
              normalizeSurahKey(s.surahName) === catKey ||
              s.surahName.trim().toLowerCase() === cat.latinName.toLowerCase()
          );
          if (existing) {
            return { ...existing, surahName: cat.arabicName };
          }
          return {
            id: `sur-${sid}-${cat.id}-${idx}`,
            surahName: cat.arabicName,
            fashohah: 0,
            tajwid: 0,
            kelancaran: 0,
            passed: false,
          };
        });

        const draftAsm: StudentAssessment = {
          ...base,
          id: `asm-${sid}-${activeSemester}`,
          semester: activeSemester,
          tahfidzSurahs: nextSurahs,
          updatedBy: currentUser?.name || base.updatedBy,
          updatedAt: nowIso,
        };
        draftAsm.aspekScores = resolveSyncedAspekScores(
          draftAsm,
          db.rubricItems,
          db.predicateRules,
          db.settings.kkm
        );

        updatedMap[getAssessmentKey(sid, activeSemester)] = draftAsm;
      }

      setDb((prev) => ({
        ...prev,
        assessments: {
          ...prev.assessments,
          ...updatedMap,
        },
      }));

      const countStudents = Object.keys(updatedMap).length;
      showToast(
        'success',
        `Target hafalan (${targetSurahs.length} surah) diterapkan untuk ${countStudents} siswa (Semester ${activeSemester}).`
      );

      if (!effectiveGasUrl) return;

      for (const stamped of Object.values(updatedMap)) {
        const student = db.students.find((s) => s.id === stamped.studentId);
        const group = db.groups.find((g) => g.id === (stamped.groupId || student?.groupId));
        const summary = calculateOverallAssessment(stamped, db.rubricItems, db.predicateRules);
        try {
          await gasApi.saveAssessment(effectiveGasUrl, stamped, {
            nis: student?.nis || '',
            studentName: student?.name || '',
            className: student?.className || '',
            groupName: group?.name || student?.halaqah || '',
            teacherId: group?.teacherId || student?.teacherId || '',
            tilawahAvg: summary.tilawahAvg,
            tahfidzAvg: summary.tahfidzAvg,
            aspekAvg: summary.aspekAvg,
            overallAvg: summary.overallAvg,
            predicateLetter: summary.predicate.letter,
          });
        } catch {
          // Abaikan kegagalan sementara pada background save
        }
      }
    },
    [
      activeSemester,
      currentUser?.name,
      db.assessments,
      db.groups,
      db.predicateRules,
      db.rubricItems,
      db.settings.academicYear,
      db.settings.kkm,
      db.students,
      effectiveGasUrl,
      showToast,
    ]
  );

  const saveRubricConfig = useCallback(
    async (items: RubricItem[], rules: PredicateRule[]) => {
      setDb((prev) => ({
        ...prev,
        rubricItems: items,
        predicateRules: rules,
      }));
      try {
        const res = await gasApi.saveRubric(effectiveGasUrl, items, rules);
        showToast(res.ok ? 'success' : 'error', res.message);
      } catch {
        showToast('error', 'Gagal menyimpan rubrik penilaian.');
      }
    },
    [effectiveGasUrl, showToast]
  );

  const saveSchoolSettings = useCallback(
    async (settings: SchoolSettings) => {
      setDb((prev) => ({ ...prev, settings }));
      const nextUrl = getEffectiveGasUrl(settings.gasWebAppUrlOverride);
      try {
        const res = await gasApi.saveSettings(nextUrl, settings);
        showToast(res.ok ? 'success' : 'error', res.message);
      } catch {
        showToast('error', 'Gagal menyimpan pengaturan sekolah.');
      }
    },
    [showToast]
  );

  const syncDriveFolders = useCallback(
    async (rootFolderId: string, folders: DriveFolderConfig[]) => {
      const res = await gasApi.syncDriveFolders(effectiveGasUrl, rootFolderId, folders);
      const updated = res.data || folders;
      if (res.ok) {
        setDb((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            rootDriveFolderId: rootFolderId,
            driveFolders: updated,
          },
        }));
      }
      showToast(res.ok ? 'success' : 'error', res.message);
      return updated;
    },
    [effectiveGasUrl, showToast]
  );

  const initRemoteSheets = useCallback(
    async (customUrl?: string) => {
      const targetUrl = (customUrl || '').trim() || effectiveGasUrl;
      if (!targetUrl) {
        showToast('info', 'Masukkan URL Web App Apps Script terlebih dahulu.');
        return;
      }
      if (customUrl && customUrl.trim() !== db.settings.gasWebAppUrlOverride) {
        setDb((prev) => ({
          ...prev,
          settings: { ...prev.settings, gasWebAppUrlOverride: customUrl.trim() },
        }));
      }
      try {
        const res = await gasApi.initDatabase(targetUrl);
        if (res.ok && res.data) {
          applyRemoteSnapshot(res.data);
        }
        showToast(res.ok ? 'success' : 'error', res.message);
      } catch {
        showToast('error', 'Gagal menyiapkan sheet. Pastikan URL Web App sudah benar dan aktif.');
      }
    },
    [db.settings.gasWebAppUrlOverride, effectiveGasUrl, applyRemoteSnapshot, showToast]
  );

  const runManualBackup = useCallback(
    async (customUrl?: string, folderId?: string, maxFiles?: number) => {
      const targetUrl = (customUrl || '').trim() || effectiveGasUrl;
      if (!targetUrl) {
        showToast('info', 'Masukkan URL Web App Apps Script terlebih dahulu.');
        return;
      }
      try {
        const res = await gasApi.runManualBackup(
          targetUrl,
          folderId || db.settings.backupFolderId || DEFAULT_BACKUP_FOLDER_ID,
          maxFiles || db.settings.backupMaxFiles || DEFAULT_BACKUP_MAX_FILES
        );
        showToast(res.ok ? 'success' : 'error', res.message);
      } catch {
        showToast('error', 'Gagal membuat salinan backup Spreadsheet ke Google Drive.');
      }
    },
    [db.settings.backupFolderId, db.settings.backupMaxFiles, effectiveGasUrl, showToast]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      db,
      currentUser,
      selectedSemester,
      activeSemester,
      setActiveSemester,
      isDark,
      setIsDark,
      isBooting,
      isConnectedRemote,
      effectiveGasUrl,
      toast,
      showToast,
      clearToast,
      loginWithCredential,
      logout,
      setNameCaseMode,
      setTeacherNameCaseMode,
      upsertTeacher,
      deleteTeacher,
      upsertGroup,
      deleteGroup,
      upsertStudent,
      deleteStudent,
      saveAssessment,
      saveMultipleAssessments,
      applyTahfidzTargets,
      saveRubricConfig,
      saveSchoolSettings,
      syncDriveFolders,
      initRemoteSheets,
      refreshFromRemote,
      pushLocalDataToRemote,
      runManualBackup,
    }),
    [
      db,
      currentUser,
      selectedSemester,
      activeSemester,
      setActiveSemester,
      isDark,
      setIsDark,
      isBooting,
      isConnectedRemote,
      effectiveGasUrl,
      toast,
      showToast,
      clearToast,
      loginWithCredential,
      logout,
      setNameCaseMode,
      setTeacherNameCaseMode,
      upsertTeacher,
      deleteTeacher,
      upsertGroup,
      deleteGroup,
      upsertStudent,
      deleteStudent,
      saveAssessment,
      saveMultipleAssessments,
      applyTahfidzTargets,
      saveRubricConfig,
      saveSchoolSettings,
      syncDriveFolders,
      initRemoteSheets,
      refreshFromRemote,
      pushLocalDataToRemote,
      runManualBackup,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus dipanggil di dalam AppProvider.');
  return ctx;
}
