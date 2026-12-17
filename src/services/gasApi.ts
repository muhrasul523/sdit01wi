import {
  ApiResponse,
  AppDatabase,
  DriveFolderConfig,
  PredicateRule,
  RubricItem,
  SchoolSettings,
  StudentAssessment,
  StudentRecord,
  TeacherUser,
} from '../types/bthq';

const STORAGE_DB_KEY = 'bthq_smart_grade_db_v1';

export function getEffectiveGasUrl(overrideUrl?: string): string {
  const envUrl = (import.meta.env.VITE_GAS_WEB_APP_URL || '').trim();
  const runtimeUrl = (overrideUrl || '').trim();
  return runtimeUrl || envUrl;
}

export function loadLocalDatabase(): AppDatabase | null {
  try {
    const raw = localStorage.getItem(STORAGE_DB_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AppDatabase;
  } catch {
    return null;
  }
}

export function saveLocalDatabase(db: AppDatabase): void {
  try {
    localStorage.setItem(STORAGE_DB_KEY, JSON.stringify(db));
  } catch (err) {
    console.warn('Gagal menyimpan cache lokal:', err);
  }
}

/**
 * Send POST request to Google Apps Script Web App using text/plain;charset=utf-8
 * to strictly avoid CORS preflight OPTIONS errors on Apps Script Web Apps.
 */
async function postToGas<T>(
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
    throw new Error(`HTTP ${res.status}: Gagal menghubungi Google Apps Script.`);
  }

  const json = (await res.json()) as {
    ok?: boolean;
    message?: string;
    data?: T;
  };

  return {
    ok: Boolean(json.ok),
    mode: 'gas',
    message: json.message || (json.ok ? 'Berhasil sinkron ke Google Sheets.' : 'Gagal memproses di Apps Script.'),
    data: json.data,
  };
}

export const gasApi = {
  async initDatabase(gasUrl: string): Promise<ApiResponse<AppDatabase>> {
    if (!gasUrl) {
      return {
        ok: true,
        mode: 'demo',
        message: 'Mode Demo Lokal aktif. Isi URL Apps Script untuk sinkronisasi Google Sheets.',
      };
    }
    return postToGas<AppDatabase>(gasUrl, 'initDatabase', {});
  },

  async fetchBootstrap(gasUrl: string): Promise<ApiResponse<Partial<AppDatabase>>> {
    if (!gasUrl) {
      return {
        ok: true,
        mode: 'demo',
        message: 'Menggunakan data lokal Mode Demo.',
      };
    }
    return postToGas<Partial<AppDatabase>>(gasUrl, 'getBootstrapData', {});
  },

  async loginByWa(gasUrl: string, waNumber: string): Promise<ApiResponse<TeacherUser>> {
    if (!gasUrl) {
      return {
        ok: true,
        mode: 'demo',
        message: 'Verifikasi lokal Mode Demo.',
      };
    }
    return postToGas<TeacherUser>(gasUrl, 'loginByWa', { waNumber });
  },

  async saveTeacher(gasUrl: string, teacher: TeacherUser): Promise<ApiResponse<TeacherUser>> {
    if (!gasUrl) {
      return { ok: true, mode: 'demo', message: 'Data guru tersimpan di perangkat (Mode Demo).', data: teacher };
    }
    return postToGas<TeacherUser>(gasUrl, 'saveTeacher', { teacher });
  },

  async deleteTeacher(gasUrl: string, teacherId: string): Promise<ApiResponse> {
    if (!gasUrl) {
      return { ok: true, mode: 'demo', message: 'Guru dihapus dari data lokal (Mode Demo).' };
    }
    return postToGas(gasUrl, 'deleteTeacher', { teacherId });
  },

  async saveStudent(gasUrl: string, student: StudentRecord): Promise<ApiResponse<StudentRecord>> {
    if (!gasUrl) {
      return { ok: true, mode: 'demo', message: 'Data siswa tersimpan di perangkat (Mode Demo).', data: student };
    }
    return postToGas<StudentRecord>(gasUrl, 'saveStudent', { student });
  },

  async deleteStudent(gasUrl: string, studentId: string): Promise<ApiResponse> {
    if (!gasUrl) {
      return { ok: true, mode: 'demo', message: 'Siswa dihapus dari data lokal (Mode Demo).' };
    }
    return postToGas(gasUrl, 'deleteStudent', { studentId });
  },

  async saveAssessment(gasUrl: string, assessment: StudentAssessment): Promise<ApiResponse<StudentAssessment>> {
    if (!gasUrl) {
      return {
        ok: true,
        mode: 'demo',
        message: 'Nilai BTHQ tersimpan lokal (Mode Demo).',
        data: assessment,
      };
    }
    return postToGas<StudentAssessment>(gasUrl, 'saveAssessment', { assessment });
  },

  async saveRubric(
    gasUrl: string,
    rubricItems: RubricItem[],
    predicateRules: PredicateRule[]
  ): Promise<ApiResponse> {
    if (!gasUrl) {
      return { ok: true, mode: 'demo', message: 'Rubrik & skala predikat tersimpan lokal (Mode Demo).' };
    }
    return postToGas(gasUrl, 'saveRubric', { rubricItems, predicateRules });
  },

  async saveSettings(gasUrl: string, settings: SchoolSettings): Promise<ApiResponse<SchoolSettings>> {
    if (!gasUrl) {
      return { ok: true, mode: 'demo', message: 'Pengaturan sekolah tersimpan lokal (Mode Demo).', data: settings };
    }
    return postToGas<SchoolSettings>(gasUrl, 'saveSettings', { settings });
  },

  async syncDriveFolders(
    gasUrl: string,
    rootFolderId: string,
    folders: DriveFolderConfig[]
  ): Promise<ApiResponse<DriveFolderConfig[]>> {
    if (!gasUrl) {
      const simulated = folders.map((f) => ({
        ...f,
        folderId: f.folderId || `demo-drv-${f.key.toLowerCase()}`,
        folderUrl: f.folderUrl || `https://drive.google.com/drive/folders/demo-${f.key.toLowerCase()}`,
      }));
      return {
        ok: true,
        mode: 'demo',
        message: 'Simulasi struktur folder Drive berhasil (Mode Demo). Sambungkan URL Apps Script untuk membuat folder nyata di Google Drive.',
        data: simulated,
      };
    }
    return postToGas<DriveFolderConfig[]>(gasUrl, 'syncDriveFolders', { rootFolderId, folders });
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
        ok: true,
        mode: 'demo',
        message: 'Mode Demo: Gunakan tombol Cetak / Simpan PDF di browser. Sambungkan Apps Script untuk arsip otomatis ke Google Drive.',
        data: {
          fileId: `demo-pdf-${payload.studentId}`,
          fileUrl: '',
        },
      };
    }
    return postToGas<{ fileId: string; fileUrl: string }>(gasUrl, 'archiveReportPdf', payload);
  },
};
