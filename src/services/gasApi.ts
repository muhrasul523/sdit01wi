import {
  ApiResponse,
  AppDatabase,
  ClassGroup,
  DriveFolderConfig,
  PredicateRule,
  RubricItem,
  SchoolSettings,
  StudentAssessment,
  StudentRecord,
  TeacherUser,
} from '../types/bthq';

const STORAGE_DB_KEY = 'bthq_smart_grade_store_v3';

export function getGlobalGasUrl(): string {
  return (import.meta.env.VITE_GAS_WEB_APP_URL || '').trim();
}

export function getEffectiveGasUrl(overrideUrl?: string): string {
  const envUrl = getGlobalGasUrl();
  const runtimeUrl = (overrideUrl || '').trim();
  return runtimeUrl || envUrl;
}

export function loadLocalStore(): AppDatabase | null {
  try {
    const raw = localStorage.getItem(STORAGE_DB_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AppDatabase;
  } catch {
    return null;
  }
}

export function saveLocalStore(db: AppDatabase): void {
  try {
    localStorage.setItem(STORAGE_DB_KEY, JSON.stringify(db));
  } catch (err) {
    console.warn('Penyimpanan perangkat penuh:', err);
  }
}

async function postToService<T>(
  gasUrl: string,
  action: string,
  payload: Record<string, unknown>
): Promise<ApiResponse<T>> {
  const res = await fetch(gasUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({ action, payload }),
  });

  if (!res.ok) {
    throw new Error('Layanan penyimpanan sekolah sedang tidak dapat dijangkau. Coba lagi sebentar.');
  }

  const json = (await res.json()) as {
    ok?: boolean;
    message?: string;
    data?: T;
  };

  return {
    ok: Boolean(json.ok),
    connected: true,
    message: json.message || (json.ok ? 'Data berhasil disimpan.' : 'Permintaan belum berhasil diproses.'),
    data: json.data,
  };
}

export const gasApi = {
  async initDatabase(gasUrl: string): Promise<ApiResponse<AppDatabase>> {
    if (!gasUrl) {
      return {
        ok: false,
        connected: false,
        message: 'Alamat layanan penyimpanan belum diisi pada Pengaturan Sekolah.',
      };
    }
    return postToService<AppDatabase>(gasUrl, 'initDatabase', {});
  },

  async fetchBootstrap(gasUrl: string): Promise<ApiResponse<Partial<AppDatabase>>> {
    if (!gasUrl) {
      return { ok: true, connected: false, message: 'Memuat data tersimpan.' };
    }
    return postToService<Partial<AppDatabase>>(gasUrl, 'getBootstrapData', {});
  },

  async loginByWa(gasUrl: string, waNumber: string): Promise<ApiResponse<TeacherUser>> {
    if (!gasUrl) {
      return { ok: true, connected: false, message: 'Memeriksa akun terdaftar.' };
    }
    return postToService<TeacherUser>(gasUrl, 'loginByWa', { waNumber });
  },

  async saveTeacher(gasUrl: string, teacher: TeacherUser): Promise<ApiResponse<TeacherUser>> {
    if (!gasUrl) {
      return { ok: true, connected: false, message: 'Data guru berhasil disimpan.', data: teacher };
    }
    return postToService<TeacherUser>(gasUrl, 'saveTeacher', { teacher });
  },

  async deleteTeacher(gasUrl: string, teacherId: string): Promise<ApiResponse> {
    if (!gasUrl) {
      return { ok: true, connected: false, message: 'Data guru berhasil dihapus.' };
    }
    return postToService(gasUrl, 'deleteTeacher', { teacherId });
  },

  async saveGroup(gasUrl: string, group: ClassGroup): Promise<ApiResponse<ClassGroup>> {
    if (!gasUrl) {
      return { ok: true, connected: false, message: 'Data kelas/kelompok berhasil disimpan.', data: group };
    }
    return postToService<ClassGroup>(gasUrl, 'saveGroup', { group });
  },

  async deleteGroup(gasUrl: string, groupId: string): Promise<ApiResponse> {
    if (!gasUrl) {
      return { ok: true, connected: false, message: 'Data kelas/kelompok berhasil dihapus.' };
    }
    return postToService(gasUrl, 'deleteGroup', { groupId });
  },

  async saveStudent(gasUrl: string, student: StudentRecord): Promise<ApiResponse<StudentRecord>> {
    if (!gasUrl) {
      return { ok: true, connected: false, message: 'Data siswa berhasil disimpan.', data: student };
    }
    return postToService<StudentRecord>(gasUrl, 'saveStudent', { student });
  },

  async deleteStudent(gasUrl: string, studentId: string): Promise<ApiResponse> {
    if (!gasUrl) {
      return { ok: true, connected: false, message: 'Data siswa berhasil dihapus.' };
    }
    return postToService(gasUrl, 'deleteStudent', { studentId });
  },

  async saveAssessment(
    gasUrl: string,
    assessment: StudentAssessment,
    summaryMeta?: {
      nis: string;
      studentName: string;
      className?: string;
      groupName: string;
      teacherId: string;
      tilawahAvg: number;
      tahfidzAvg: number;
      aspekAvg: number;
      overallAvg: number;
      predicateLetter: string;
    }
  ): Promise<ApiResponse<StudentAssessment>> {
    if (!gasUrl) {
      return { ok: true, connected: false, message: 'Nilai BTHQ berhasil disimpan.', data: assessment };
    }
    return postToService<StudentAssessment>(gasUrl, 'saveAssessment', {
      assessment,
      summaryMeta,
    });
  },

  async saveRubric(
    gasUrl: string,
    rubricItems: RubricItem[],
    predicateRules: PredicateRule[]
  ): Promise<ApiResponse> {
    if (!gasUrl) {
      return { ok: true, connected: false, message: 'Aturan penilaian berhasil disimpan.' };
    }
    return postToService(gasUrl, 'saveRubric', { rubricItems, predicateRules });
  },

  async saveSettings(gasUrl: string, settings: SchoolSettings): Promise<ApiResponse<SchoolSettings>> {
    if (!gasUrl) {
      return { ok: true, connected: false, message: 'Pengaturan sekolah berhasil disimpan.', data: settings };
    }
    return postToService<SchoolSettings>(gasUrl, 'saveSettings', { settings });
  },

  async syncDriveFolders(
    gasUrl: string,
    rootFolderId: string,
    folders: DriveFolderConfig[]
  ): Promise<ApiResponse<DriveFolderConfig[]>> {
    if (!gasUrl) {
      return {
        ok: false,
        connected: false,
        message: 'Isi URL Web App Apps Script terlebih dahulu agar folder Google Drive dapat dibuat otomatis.',
      };
    }
    return postToService<DriveFolderConfig[]>(gasUrl, 'syncDriveFolders', { rootFolderId, folders });
  },

  async archiveReportHtml(
    gasUrl: string,
    payload: {
      studentId: string;
      studentName: string;
      className: string;
      semester: string;
      academicYear: string;
      fileName: string;
      folderKey: string;
      htmlContent: string;
    }
  ): Promise<ApiResponse<{ fileId: string; fileUrl: string }>> {
    if (!gasUrl) {
      return {
        ok: false,
        connected: false,
        message: 'Layanan arsip dokumen belum terhubung. Gunakan tombol Cetak / Simpan PDF.',
      };
    }
    return postToService<{ fileId: string; fileUrl: string }>(gasUrl, 'archiveReportPdf', payload);
  },

  async syncAllData(
    gasUrl: string,
    payload: {
      teachers: TeacherUser[];
      groups: ClassGroup[];
      students: StudentRecord[];
      rubricItems: RubricItem[];
      predicateRules: PredicateRule[];
      settings: SchoolSettings;
      assessments: Array<{
        assessment: StudentAssessment;
        summaryMeta: {
          nis: string;
          studentName: string;
          className?: string;
          groupName: string;
          teacherId: string;
          tilawahAvg: number;
          tahfidzAvg: number;
          aspekAvg: number;
          overallAvg: number;
          predicateLetter: string;
        };
      }>;
    }
  ): Promise<ApiResponse<Partial<AppDatabase>>> {
    if (!gasUrl) {
      return {
        ok: false,
        connected: false,
        message: 'Masukkan URL Web App Google Apps Script terlebih dahulu.',
      };
    }
    return postToService<Partial<AppDatabase>>(gasUrl, 'syncAllData', payload);
  },

  async runManualBackup(
    gasUrl: string,
    backupFolderId?: string,
    maxFiles?: number
  ): Promise<ApiResponse<{ fileId: string; fileName: string; fileUrl: string; totalBackups: number }>> {
    if (!gasUrl) {
      return {
        ok: false,
        connected: false,
        message: 'Masukkan URL Web App Google Apps Script terlebih dahulu.',
      };
    }
    return postToService<{ fileId: string; fileName: string; fileUrl: string; totalBackups: number }>(
      gasUrl,
      'runManualBackup',
      { backupFolderId, maxFiles }
    );
  },
};
