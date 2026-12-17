export type UserRole = 'superadmin' | 'guru';

export type NameCaseMode = 'CAPS' | 'PROPER';

export type AssessmentCategory = 'tilawah' | 'tahfidz' | 'aspek';

export interface TeacherUser {
  id: string;
  name: string;
  gender?: 'L' | 'P'; // L = Laki-laki, P = Perempuan
  waNumber: string; // Digits only (0-9) for guru
  role: UserRole;
  halaqah: string;
  active: boolean;
  signatureUrl?: string; // Opsional: TTD pengajar Al-Qur'an (data URL / URL gambar)
  createdAt: string;
}

export interface ClassGroup {
  id: string;
  name: string; // e.g., "Halaqah Wafa 4A"
  gradeLevel: string; // e.g., "IV A2"
  teacherId: string; // 1 guru menangani beberapa kelas/kelompok
  subject: string; // Fokus saat ini: "BTHQ"
  active: boolean;
  createdAt: string;
}

export interface StudentRecord {
  id: string;
  nis: string;
  name: string;
  groupId: string; // Wajib terhubung ke ClassGroup
  className: string;
  halaqah: string;
  teacherId: string;
  gender: 'L' | 'P';
  parentWa: string;
  active: boolean;
  createdAt: string;
}

export interface PredicateRule {
  id: string;
  letter: string; // A, B+, B, C, D
  minScore: number;
  maxScore: number;
  label: string;
  arabicLabel?: string; // e.g., ممتاز, جيد جدا, جيد, مقبول, ضعيف
  description: string;
}

export interface RubricItem {
  id: string;
  category: AssessmentCategory;
  code: string;
  name: string;
  arabicName?: string;
  weight: number;
  order: number;
  active: boolean;
  defaultNote: string;
}

export interface TilawahScoreEntry {
  rubricId: string;
  score: number;
  passed: boolean;
  customNote?: string;
}

export interface TahfidzSurahEntry {
  id: string;
  surahName: string;
  fashohah: number;
  tajwid: number;
  kelancaran: number;
  passed: boolean;
  customNote?: string;
}

export interface AspekScoreEntry {
  rubricId: string;
  score: number;
  passed: boolean;
  notApplicable?: boolean; // True jika belum mengambil materi (mis. Belum Wafa Ghorib)
  customNote?: string;
}

export interface StudentAssessment {
  id: string;
  studentId: string;
  groupId: string;
  subject: string;
  semester: string;
  academicYear: string;
  tilawahLevel: string; // e.g., WAFA 4
  tilawahScores: TilawahScoreEntry[];
  tahfidzSurahs: TahfidzSurahEntry[];
  aspekScores: AspekScoreEntry[];
  notes: {
    wafaTarget: string;
    wafaAchievement: string;
    hafalanTarget: string;
    hafalanAchievement: string;
    closingNote: string;
  };
  updatedBy: string;
  updatedAt: string;
  driveArchiveUrl?: string;
}

export interface DriveFolderConfig {
  id: string;
  key: string;
  label: string;
  folderName: string;
  namingPattern: string;
  folderId: string;
  folderUrl: string;
  active: boolean;
}

export interface SchoolSettings {
  schoolName: string;
  arabicSchoolName: string;
  schoolSubtitle: string;
  schoolAddress: string;
  city: string;
  principalTitle: string;
  principalName: string;
  principalNip: string;
  academicYear: string;
  arabicAcademicYear: string;
  semester: 'Ganjil' | 'Genap';
  reportDate: string;
  kkm: number;
  tilawahBenchmark: number; // Nilai standar header kolom (mis. 95)
  logoUrl: string;
  faviconUrl: string;
  principalSignatureUrl: string;
  defaultTeacherSignatureUrl: string;
  showPrincipalSignature: boolean;
  showTeacherSignature: boolean;
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string;
  canonicalUrl: string;
  nameCaseMode: NameCaseMode;
  rootDriveFolderId: string;
  driveFolders: DriveFolderConfig[];
  gasWebAppUrlOverride: string;
}

export interface AppDatabase {
  teachers: TeacherUser[];
  groups: ClassGroup[];
  students: StudentRecord[];
  rubricItems: RubricItem[];
  predicateRules: PredicateRule[];
  assessments: Record<string, StudentAssessment>; // keyed by studentId
  settings: SchoolSettings;
}

export interface ApiResponse<T = unknown> {
  ok: boolean;
  connected: boolean;
  message: string;
  data?: T;
}
