export type UserRole = 'superadmin' | 'guru';

export type NameCaseMode = 'CAPS' | 'PROPER';

export type AssessmentCategory = 'tilawah' | 'tahfidz' | 'aspek';

export type SemesterType = 'Ganjil' | 'Genap';

export type ReadingMethod = 'wafa' | 'dirosa_anak';

export type RaporPaperSize = 'A4' | 'F4' | 'Letter';

export interface TeacherUser {
  id: string;
  name: string;
  gender?: 'L' | 'P'; // L = Laki-laki, P = Perempuan
  waNumber: string; // Digits only (0-9) for guru
  role: UserRole;
  halaqah: string;
  active: boolean;
  signatureUrl?: string; // Opsional: TTD pengajar Al-Qur'an (data URL / URL gambar)
  reportDate?: string; // Opsional: Tanggal rapor khusus pilihan masing-masing guru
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
  arabicLabel?: string; // e.g., ممتاز, جيد جدا, جيد, مقبول, Belum Tuntas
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

export interface KhotScoreData {
  /** Nilai per pasangan halaman: '1-2', '3-4', ..., '21-22'. Kosong = null (tidak dihitung rata-rata). */
  pages: Record<string, number | null>;
  /** Nilai ujian SAS 1 (Semester 1) / SAS 2 (Semester 2). */
  sasScore: number | null;
}

export interface GemarTilawahData {
  /** Jumlah tilawah per bulan (Juli-Nov untuk Ganjil, Jan-Mei untuk Genap). */
  months: Record<string, number>;
  /** Nilai tambah (default 0). */
  plus: number;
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
  readingMethod?: ReadingMethod; // 'wafa' | 'dirosa_anak'
  tilawahLevel: string; // e.g., Wafa 4 / Dirosa Anak 2
  tilawahScores: TilawahScoreEntry[];
  tahfidzSurahs: TahfidzSurahEntry[];
  khot?: KhotScoreData;
  gemarTilawah?: GemarTilawahData;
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

export interface RaporLayoutSettings {
  paperSize: RaporPaperSize;
  marginTopMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  indoFontFamily: string;
  indoFontSizePt: number;
  kopFontSizePt: number;
  tableHeaderFontSizePt: number;
  tableBodyFontSizePt: number;
  footerFontSizePt: number;
  arabicFontFamily: string;
  arabicFontSizePt: number;
  arabicKopFontSizePt: number;
  tableHeaderBgColor: string;
  tableHeaderTextColor: string;
  tableBorderColor: string;
  sectionTitleColor: string;
  summaryRowBgColor: string;
}

export interface SchoolSettings {
  schoolName: string;
  arabicSchoolName: string;
  schoolSubtitle: string;
  schoolAddress: string;
  city: string;
  principalTitle: string;
  principalName: string;
  academicYear: string;
  arabicAcademicYear: string;
  semester: SemesterType;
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
  nameCaseMode: NameCaseMode; // Format capslock khusus Nama Siswa (default: CAPS)
  teacherNameCaseMode: NameCaseMode; // Format capslock khusus Nama Guru & Kepsek (default: PROPER)
  raporLayout: RaporLayoutSettings;
  rootDriveFolderId: string;
  backupFolderId: string;
  backupMaxFiles: number;
  driveFolders: DriveFolderConfig[];
  gasWebAppUrlOverride: string;
}

export interface AppDatabase {
  teachers: TeacherUser[];
  groups: ClassGroup[];
  students: StudentRecord[];
  rubricItems: RubricItem[];
  predicateRules: PredicateRule[];
  /** Keyed by `${studentId}__${semester}` (with legacy `studentId` fallback supported via helper) */
  assessments: Record<string, StudentAssessment>;
  settings: SchoolSettings;
}

export interface ApiResponse<T = unknown> {
  ok: boolean;
  connected: boolean;
  message: string;
  data?: T;
}
