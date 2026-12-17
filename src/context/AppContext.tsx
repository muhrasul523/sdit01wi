import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createEmptyAssessment,
  INITIAL_DATABASE,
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
  StudentAssessment,
  StudentRecord,
  TeacherUser,
} from '../types/bthq';
import {
  applyRuntimeBranding,
  calculateOverallAssessment,
  formatPersonName,
  normalizePhoneKey,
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
  upsertTeacher: (teacher: TeacherUser) => Promise<boolean>;
  deleteTeacher: (teacherId: string) => Promise<void>;
  upsertGroup: (group: ClassGroup) => Promise<void>;
  deleteGroup: (groupId: string) => Promise<void>;
  upsertStudent: (student: StudentRecord) => Promise<void>;
  deleteStudent: (studentId: string) => Promise<void>;
  saveAssessment: (assessment: StudentAssessment) => Promise<void>;
  applyTahfidzTargets: (studentIds: string[], targetSurahs: SurahCatalogItem[]) => Promise<void>;
  saveRubricConfig: (items: RubricItem[], rules: PredicateRule[]) => Promise<void>;
  saveSchoolSettings: (settings: SchoolSettings) => Promise<void>;
  syncDriveFolders: (rootFolderId: string, folders: DriveFolderConfig[]) => Promise<DriveFolderConfig[]>;
  initRemoteSheets: (customUrl?: string) => Promise<void>;
  refreshFromRemote: (customUrl?: string) => Promise<void>;
  pushLocalDataToRemote: (customUrl?: string) => Promise<void>;
}

const THEME_KEY = 'bthq_theme_dark_v2';
const SESSION_KEY = 'bthq_session_user_v2';

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<AppDatabase>(() => {
    const cached = loadLocalStore();
    if (!cached) return INITIAL_DATABASE;
    return {
      ...INITIAL_DATABASE,
      ...cached,
      groups: Array.isArray(cached.groups) ? cached.groups : INITIAL_DATABASE.groups,
      settings: {
        ...INITIAL_DATABASE.settings,
        ...(cached.settings || {}),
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
          ? remote.assessments
          : prev.assessments,
      settings: {
        ...prev.settings,
        ...(remote.settings || {}),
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
          const summary = calculateOverallAssessment(asm, db.rubricItems, db.predicateRules);
          return {
            assessment: asm,
            summaryMeta: {
              nis: student?.nis || '',
              studentName: student?.name || '',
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

      // Aturan khusus: Superadmin masuk cukup mengetik "." tanpa nomor WA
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

      // Untuk Guru wajib menggunakan nomor WA angka 0-9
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
    localStorage.removeItem(SESSION_KEY);
  }, []);

  const setNameCaseMode = useCallback((mode: NameCaseMode) => {
    setDb((prev) => ({
      ...prev,
      teachers: prev.teachers.map((t) => ({ ...t, name: formatPersonName(t.name, mode) })),
      students: prev.students.map((s) => ({ ...s, name: formatPersonName(s.name, mode) })),
      settings: { ...prev.settings, nameCaseMode: mode },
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
        // Perbarui nama kelas/halaqah pada siswa yang terhubung ke kelompok ini
        const students = prev.students.map((st) =>
          st.groupId === group.id
            ? {
                ...st,
                className: group.gradeLevel,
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
      const stamped: StudentAssessment = {
        ...assessment,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.name || assessment.updatedBy,
      };
      const student = db.students.find((s) => s.id === stamped.studentId);
      const group = db.groups.find((g) => g.id === (stamped.groupId || student?.groupId));
      const summary = calculateOverallAssessment(stamped, db.rubricItems, db.predicateRules);

      setDb((prev) => ({
        ...prev,
        assessments: {
          ...prev.assessments,
          [stamped.studentId]: stamped,
        },
      }));

      try {
        const res = await gasApi.saveAssessment(effectiveGasUrl, stamped, {
          nis: student?.nis || '',
          studentName: student?.name || '',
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
    [currentUser?.name, db.groups, db.predicateRules, db.rubricItems, db.students, effectiveGasUrl, showToast]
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
          db.assessments[sid] ||
          createEmptyAssessment(
            sid,
            student.groupId,
            db.rubricItems,
            db.settings.semester,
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

        updatedMap[sid] = {
          ...base,
          tahfidzSurahs: nextSurahs,
          updatedBy: currentUser?.name || base.updatedBy,
          updatedAt: nowIso,
        };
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
        `Target hafalan (${targetSurahs.length} surah) diterapkan untuk ${countStudents} siswa.`
      );

      if (!effectiveGasUrl) return;

      // Background save without blocking UI
      for (const stamped of Object.values(updatedMap)) {
        const student = db.students.find((s) => s.id === stamped.studentId);
        const group = db.groups.find((g) => g.id === (stamped.groupId || student?.groupId));
        const summary = calculateOverallAssessment(stamped, db.rubricItems, db.predicateRules);
        try {
          await gasApi.saveAssessment(effectiveGasUrl, stamped, {
            nis: student?.nis || '',
            studentName: student?.name || '',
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
      currentUser?.name,
      db.assessments,
      db.groups,
      db.predicateRules,
      db.rubricItems,
      db.settings.academicYear,
      db.settings.semester,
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

  const value = useMemo<AppContextValue>(
    () => ({
      db,
      currentUser,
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
      upsertTeacher,
      deleteTeacher,
      upsertGroup,
      deleteGroup,
      upsertStudent,
      deleteStudent,
      saveAssessment,
      applyTahfidzTargets,
      saveRubricConfig,
      saveSchoolSettings,
      syncDriveFolders,
      initRemoteSheets,
      refreshFromRemote,
      pushLocalDataToRemote,
    }),
    [
      db,
      currentUser,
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
      upsertTeacher,
      deleteTeacher,
      upsertGroup,
      deleteGroup,
      upsertStudent,
      deleteStudent,
      saveAssessment,
      applyTahfidzTargets,
      saveRubricConfig,
      saveSchoolSettings,
      syncDriveFolders,
      initRemoteSheets,
      refreshFromRemote,
      pushLocalDataToRemote,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus dipanggil di dalam AppProvider.');
  return ctx;
}
