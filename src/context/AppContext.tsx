import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { SEED_DATABASE } from '../data/seedData';
import { gasApi, getEffectiveGasUrl, loadLocalDatabase, saveLocalDatabase } from '../services/gasApi';
import {
  AppDatabase,
  DriveFolderConfig,
  NameCaseMode,
  PredicateRule,
  RubricItem,
  SchoolSettings,
  SidebarStyle,
  StudentAssessment,
  StudentRecord,
  TeacherUser,
} from '../types/bthq';
import { applyRuntimeBranding, sanitizePhoneDigits } from '../utils/formatters';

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
  sidebarStyle: SidebarStyle;
  setSidebarStyle: (style: SidebarStyle) => void;
  isBooting: boolean;
  isConnectedGas: boolean;
  effectiveGasUrl: string;
  toast: ToastNotice | null;
  showToast: (tone: ToastNotice['tone'], message: string) => void;
  clearToast: () => void;
  loginWithWa: (rawWa: string) => Promise<{ ok: boolean; message: string }>;
  logout: () => void;
  setNameCaseMode: (mode: NameCaseMode) => void;
  upsertTeacher: (teacher: TeacherUser) => Promise<void>;
  deleteTeacher: (teacherId: string) => Promise<void>;
  upsertStudent: (student: StudentRecord) => Promise<void>;
  deleteStudent: (studentId: string) => Promise<void>;
  saveAssessment: (assessment: StudentAssessment) => Promise<void>;
  saveRubricConfig: (items: RubricItem[], rules: PredicateRule[]) => Promise<void>;
  saveSchoolSettings: (settings: SchoolSettings) => Promise<void>;
  syncDriveFolders: (rootFolderId: string, folders: DriveFolderConfig[]) => Promise<DriveFolderConfig[]>;
  initRemoteSheets: () => Promise<void>;
  resetDemoData: () => void;
}

const THEME_KEY = 'bthq_theme_dark_v1';
const SIDEBAR_KEY = 'bthq_sidebar_style_v1';
const SESSION_KEY = 'bthq_session_user_v1';

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<AppDatabase>(() => {
    const cached = loadLocalDatabase();
    if (!cached) return SEED_DATABASE;
    return {
      ...SEED_DATABASE,
      ...cached,
      settings: {
        ...SEED_DATABASE.settings,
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

  const [sidebarStyle, setSidebarStyleState] = useState<SidebarStyle>(() => {
    const saved = localStorage.getItem(SIDEBAR_KEY);
    return saved === 'stack3d' ? 'stack3d' : 'workspaces';
  });

  const [isBooting, setIsBooting] = useState(true);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const effectiveGasUrl = useMemo(
    () => getEffectiveGasUrl(db.settings.gasWebAppUrlOverride),
    [db.settings.gasWebAppUrlOverride]
  );

  const isConnectedGas = Boolean(effectiveGasUrl);

  const showToast = useCallback((tone: ToastNotice['tone'], message: string) => {
    setToast({ id: String(Date.now()), tone, message });
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Apply Dark Mode class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(THEME_KEY, String(isDark));
  }, [isDark]);

  // Persist sidebar style
  const setSidebarStyle = useCallback((style: SidebarStyle) => {
    setSidebarStyleState(style);
    localStorage.setItem(SIDEBAR_KEY, style);
  }, []);

  const setIsDark = useCallback((dark: boolean) => {
    setIsDarkState(dark);
  }, []);

  // Persist DB to localStorage & apply runtime favicon / meta branding
  useEffect(() => {
    saveLocalDatabase(db);
    applyRuntimeBranding(db.settings);
  }, [db]);

  // Initial boot & optional remote bootstrap sync
  useEffect(() => {
    let active = true;
    const boot = async () => {
      try {
        if (effectiveGasUrl) {
          const res = await gasApi.fetchBootstrap(effectiveGasUrl);
          if (active && res.ok && res.data) {
            setDb((prev) => ({
              ...prev,
              ...res.data,
              settings: {
                ...prev.settings,
                ...(res.data?.settings || {}),
                gasWebAppUrlOverride: prev.settings.gasWebAppUrlOverride,
              },
            }));
          }
        }
      } catch (err) {
        console.warn('Gagal memuat data dari Google Apps Script, memakai cache lokal:', err);
      } finally {
        if (active) {
          window.setTimeout(() => setIsBooting(false), 320);
        }
      }
    };
    void boot();
    return () => {
      active = false;
    };
  }, [effectiveGasUrl]);

  const loginWithWa = useCallback(
    async (rawWa: string): Promise<{ ok: boolean; message: string }> => {
      const digits = sanitizePhoneDigits(rawWa);
      if (digits.length < 9) {
        return { ok: false, message: 'Nomor WhatsApp minimal 9 digit angka.' };
      }

      if (effectiveGasUrl) {
        try {
          const res = await gasApi.loginByWa(effectiveGasUrl, digits);
          if (res.ok && res.data) {
            if (!res.data.active) {
              return { ok: false, message: 'Akun Anda sedang dinonaktifkan oleh Superadmin.' };
            }
            setCurrentUser(res.data);
            localStorage.setItem(SESSION_KEY, JSON.stringify(res.data));
            return { ok: true, message: `Selamat datang, ${res.data.name}.` };
          }
          return { ok: false, message: res.message || 'Nomor WA tidak terdaftar di Google Sheets.' };
        } catch (err) {
          return {
            ok: false,
            message: err instanceof Error ? err.message : 'Gagal menghubungi server Apps Script.',
          };
        }
      }

      // Demo local lookup
      const found = db.teachers.find((t) => sanitizePhoneDigits(t.waNumber) === digits);
      if (!found) {
        return {
          ok: false,
          message: 'Nomor WhatsApp tidak ditemukan. Gunakan nomor terdaftar atau akun demo di bawah.',
        };
      }
      if (!found.active) {
        return { ok: false, message: 'Akun guru ini sedang nonaktif. Hubungi Superadmin.' };
      }
      setCurrentUser(found);
      localStorage.setItem(SESSION_KEY, JSON.stringify(found));
      return { ok: true, message: `Selamat datang, ${found.name}.` };
    },
    [db.teachers, effectiveGasUrl]
  );

  const logout = useCallback(() => {
    setCurrentUser(null);
    localStorage.removeItem(SESSION_KEY);
  }, []);

  const setNameCaseMode = useCallback(
    (mode: NameCaseMode) => {
      setDb((prev) => ({
        ...prev,
        settings: { ...prev.settings, nameCaseMode: mode },
      }));
    },
    []
  );

  const upsertTeacher = useCallback(
    async (teacher: TeacherUser) => {
      const cleanTeacher: TeacherUser = {
        ...teacher,
        waNumber: sanitizePhoneDigits(teacher.waNumber),
      };
      setDb((prev) => {
        const exists = prev.teachers.some((t) => t.id === cleanTeacher.id);
        const teachers = exists
          ? prev.teachers.map((t) => (t.id === cleanTeacher.id ? cleanTeacher : t))
          : [...prev.teachers, cleanTeacher];
        return { ...prev, teachers };
      });
      const res = await gasApi.saveTeacher(effectiveGasUrl, cleanTeacher);
      showToast(res.ok ? 'success' : 'error', res.message);
    },
    [effectiveGasUrl, showToast]
  );

  const deleteTeacher = useCallback(
    async (teacherId: string) => {
      setDb((prev) => ({
        ...prev,
        teachers: prev.teachers.filter((t) => t.id !== teacherId),
      }));
      const res = await gasApi.deleteTeacher(effectiveGasUrl, teacherId);
      showToast(res.ok ? 'success' : 'error', res.message);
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
      const res = await gasApi.saveStudent(effectiveGasUrl, cleanStudent);
      showToast(res.ok ? 'success' : 'error', res.message);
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
      const res = await gasApi.deleteStudent(effectiveGasUrl, studentId);
      showToast(res.ok ? 'success' : 'error', res.message);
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
      setDb((prev) => ({
        ...prev,
        assessments: {
          ...prev.assessments,
          [stamped.studentId]: stamped,
        },
      }));
      const res = await gasApi.saveAssessment(effectiveGasUrl, stamped);
      showToast(res.ok ? 'success' : 'error', res.message);
    },
    [currentUser?.name, effectiveGasUrl, showToast]
  );

  const saveRubricConfig = useCallback(
    async (items: RubricItem[], rules: PredicateRule[]) => {
      setDb((prev) => ({
        ...prev,
        rubricItems: items,
        predicateRules: rules,
      }));
      const res = await gasApi.saveRubric(effectiveGasUrl, items, rules);
      showToast(res.ok ? 'success' : 'error', res.message);
    },
    [effectiveGasUrl, showToast]
  );

  const saveSchoolSettings = useCallback(
    async (settings: SchoolSettings) => {
      setDb((prev) => ({ ...prev, settings }));
      const nextUrl = getEffectiveGasUrl(settings.gasWebAppUrlOverride);
      const res = await gasApi.saveSettings(nextUrl, settings);
      showToast(res.ok ? 'success' : 'error', res.message);
    },
    [showToast]
  );

  const syncDriveFolders = useCallback(
    async (rootFolderId: string, folders: DriveFolderConfig[]) => {
      const res = await gasApi.syncDriveFolders(effectiveGasUrl, rootFolderId, folders);
      const updated = res.data || folders;
      setDb((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          rootDriveFolderId: rootFolderId,
          driveFolders: updated,
        },
      }));
      showToast(res.ok ? 'success' : 'error', res.message);
      return updated;
    },
    [effectiveGasUrl, showToast]
  );

  const initRemoteSheets = useCallback(async () => {
    if (!effectiveGasUrl) {
      showToast('info', 'Masukkan URL Web App Google Apps Script terlebih dahulu.');
      return;
    }
    try {
      const res = await gasApi.initDatabase(effectiveGasUrl);
      if (res.ok) {
        showToast('success', res.message);
      } else {
        showToast('error', res.message);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal inisialisasi Google Sheets.');
    }
  }, [effectiveGasUrl, showToast]);

  const resetDemoData = useCallback(() => {
    setDb(SEED_DATABASE);
    saveLocalDatabase(SEED_DATABASE);
    showToast('info', 'Data contoh lokal berhasil dikembalikan ke kondisi awal.');
  }, [showToast]);

  const value = useMemo<AppContextValue>(
    () => ({
      db,
      currentUser,
      isDark,
      setIsDark,
      sidebarStyle,
      setSidebarStyle,
      isBooting,
      isConnectedGas,
      effectiveGasUrl,
      toast,
      showToast,
      clearToast,
      loginWithWa,
      logout,
      setNameCaseMode,
      upsertTeacher,
      deleteTeacher,
      upsertStudent,
      deleteStudent,
      saveAssessment,
      saveRubricConfig,
      saveSchoolSettings,
      syncDriveFolders,
      initRemoteSheets,
      resetDemoData,
    }),
    [
      db,
      currentUser,
      isDark,
      setIsDark,
      sidebarStyle,
      setSidebarStyle,
      isBooting,
      isConnectedGas,
      effectiveGasUrl,
      toast,
      showToast,
      clearToast,
      loginWithWa,
      logout,
      setNameCaseMode,
      upsertTeacher,
      deleteTeacher,
      upsertStudent,
      deleteStudent,
      saveAssessment,
      saveRubricConfig,
      saveSchoolSettings,
      syncDriveFolders,
      initRemoteSheets,
      resetDemoData,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus dipanggil di dalam AppProvider.');
  return ctx;
}
