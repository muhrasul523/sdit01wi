import {
  AppDatabase,
  GemarTilawahData,
  KhotScoreData,
  RaporLayoutSettings,
  ReadingMethod,
  RubricItem,
  SemesterType,
  StudentAssessment,
} from '../types/bthq';

export const DEFAULT_EMBLEM_URL = './pwa-192x192.png';
export const DEFAULT_OG_IMAGE_URL = './og-preview.png';
export const DEFAULT_BACKUP_FOLDER_ID = '13QF694Gt62UZhUKMt5dVn7AFM-w20GkD';
export const DEFAULT_BACKUP_MAX_FILES = 100;

export const FIXED_CLOSING_NOTE =
  'Alhamdulillah, ananda telah berusaha dengan baik. Semoga Allah mudahkan pencapaian target berikutnya. Barakallahu fiik.';

export const WAFA_LEVEL_OPTIONS: string[] = [
  'Wafa 1',
  'Wafa 2',
  'Wafa 3',
  'Wafa 4',
  'Wafa 5',
  'Wafa Ghorib',
  'Wafa Tajwid',
];

export const DIROSA_LEVEL_OPTIONS: string[] = [
  'Dirosa Anak 1',
  'Dirosa Anak 2',
  'Dirosa Anak 3',
  'Dirosa Anak 4',
  'Tahsin',
];

export const TILAWAH_LEVEL_OPTIONS: string[] = [...WAFA_LEVEL_OPTIONS, ...DIROSA_LEVEL_OPTIONS];

export function inferReadingMethod(level?: string, explicit?: ReadingMethod): ReadingMethod {
  if (explicit === 'wafa' || explicit === 'dirosa_anak') return explicit;
  const clean = String(level || '').trim().toLowerCase();
  if (clean.includes('dirosa') || clean.includes('tahsin')) return 'dirosa_anak';
  return 'wafa';
}

export function normalizeTilawahLevel(level: string | undefined, method: ReadingMethod): string {
  const raw = String(level || '').trim();
  const lower = raw.toLowerCase();
  if (method === 'dirosa_anak') {
    if (lower === 'dirosa 1') return 'Dirosa Anak 1';
    if (lower === 'dirosa 2') return 'Dirosa Anak 2';
    if (lower === 'dirosa 3') return 'Dirosa Anak 3';
    if (lower === 'dirosa 4') return 'Dirosa Anak 4';
    const match = DIROSA_LEVEL_OPTIONS.find((opt) => opt.toLowerCase() === lower);
    return match || DIROSA_LEVEL_OPTIONS[0];
  }
  if (lower === 'wafa gharib') return 'Wafa Ghorib';
  const match = WAFA_LEVEL_OPTIONS.find((opt) => opt.toLowerCase() === lower);
  return match || WAFA_LEVEL_OPTIONS[0];
}

export const KHOT_PAGE_KEYS: string[] = [
  '1-2',
  '3-4',
  '5-6',
  '7-8',
  '9-10',
  '11-12',
  '13-14',
  '15-16',
  '17-18',
  '19-20',
  '21-22',
];

export const GEMAR_MONTHS_BY_SEMESTER: Record<SemesterType, string[]> = {
  Ganjil: ['Juli', 'Agustus', 'September', 'Oktober', 'November'],
  Genap: ['Januari', 'Februari', 'Maret', 'April', 'Mei'],
};

export const INDO_FONT_OPTIONS: Array<{ value: string; label: string; cssFamily: string }> = [
  {
    value: 'Plus Jakarta Sans',
    label: 'Plus Jakarta Sans (Modern)',
    cssFamily: "'Plus Jakarta Sans', Arial, sans-serif",
  },
  { value: 'Calibri', label: 'Calibri (Standar Excel)', cssFamily: "Calibri, 'Segoe UI', Arial, sans-serif" },
  { value: 'Arial', label: 'Arial', cssFamily: 'Arial, Helvetica, sans-serif' },
  { value: 'Times New Roman', label: 'Times New Roman', cssFamily: "'Times New Roman', Times, serif" },
  { value: 'Tahoma', label: 'Tahoma', cssFamily: 'Tahoma, Geneva, sans-serif' },
  { value: 'Segoe UI', label: 'Segoe UI', cssFamily: "'Segoe UI', Arial, sans-serif" },
];

export const ARABIC_FONT_OPTIONS: Array<{ value: string; label: string; cssFamily: string }> = [
  { value: 'Amiri', label: 'Amiri (Klasik Rapor)', cssFamily: "'Amiri', 'Traditional Arabic', serif" },
  {
    value: 'Noto Naskh Arabic',
    label: 'Noto Naskh Arabic (Bersih)',
    cssFamily: "'Noto Naskh Arabic', 'Amiri', serif",
  },
  {
    value: 'Scheherazade New',
    label: 'Scheherazade New (Mushaf)',
    cssFamily: "'Scheherazade New', 'Amiri', serif",
  },
  {
    value: 'Traditional Arabic',
    label: 'Traditional Arabic (Windows)',
    cssFamily: "'Traditional Arabic', 'Amiri', serif",
  },
];

export const DEFAULT_RAPOR_COLORS = {
  tableHeaderBgColor: '#A5F3FC',
  tableHeaderTextColor: '#000000',
  tableBorderColor: '#000000',
  sectionTitleColor: '#000000',
  summaryRowBgColor: '#FFFFFF',
};

export function sanitizeHexColor(raw: string | undefined, fallback: string): string {
  const val = String(raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(val)) return val.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(val)) {
    const r = val[1];
    const g = val[2];
    const b = val[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export const DEFAULT_RAPOR_LAYOUT: RaporLayoutSettings = {
  paperSize: 'A4',
  marginTopMm: 10,
  marginBottomMm: 10,
  marginLeftMm: 12,
  marginRightMm: 12,
  indoFontFamily: 'Calibri',
  indoFontSizePt: 11,
  kopFontSizePt: 11,
  tableHeaderFontSizePt: 10,
  tableBodyFontSizePt: 10,
  footerFontSizePt: 10,
  arabicFontFamily: 'Amiri',
  arabicFontSizePt: 12.5,
  arabicKopFontSizePt: 14,
  ...DEFAULT_RAPOR_COLORS,
};

export function normalizeRaporLayout(
  raw?: Partial<RaporLayoutSettings> | null
): RaporLayoutSettings {
  const baseIndo =
    typeof raw?.indoFontSizePt === 'number' && Number.isFinite(raw.indoFontSizePt)
      ? raw.indoFontSizePt
      : DEFAULT_RAPOR_LAYOUT.indoFontSizePt;
  const baseArabic =
    typeof raw?.arabicFontSizePt === 'number' && Number.isFinite(raw.arabicFontSizePt)
      ? raw.arabicFontSizePt
      : DEFAULT_RAPOR_LAYOUT.arabicFontSizePt;
  return {
    paperSize:
      raw?.paperSize === 'F4' || raw?.paperSize === 'Letter' || raw?.paperSize === 'A4'
        ? raw.paperSize
        : DEFAULT_RAPOR_LAYOUT.paperSize,
    marginTopMm:
      typeof raw?.marginTopMm === 'number' ? raw.marginTopMm : DEFAULT_RAPOR_LAYOUT.marginTopMm,
    marginBottomMm:
      typeof raw?.marginBottomMm === 'number'
        ? raw.marginBottomMm
        : DEFAULT_RAPOR_LAYOUT.marginBottomMm,
    marginLeftMm:
      typeof raw?.marginLeftMm === 'number' ? raw.marginLeftMm : DEFAULT_RAPOR_LAYOUT.marginLeftMm,
    marginRightMm:
      typeof raw?.marginRightMm === 'number'
        ? raw.marginRightMm
        : DEFAULT_RAPOR_LAYOUT.marginRightMm,
    indoFontFamily: raw?.indoFontFamily || DEFAULT_RAPOR_LAYOUT.indoFontFamily,
    indoFontSizePt: baseIndo,
    kopFontSizePt: typeof raw?.kopFontSizePt === 'number' ? raw.kopFontSizePt : baseIndo,
    tableHeaderFontSizePt:
      typeof raw?.tableHeaderFontSizePt === 'number'
        ? raw.tableHeaderFontSizePt
        : Math.max(7, baseIndo - 1),
    tableBodyFontSizePt:
      typeof raw?.tableBodyFontSizePt === 'number'
        ? raw.tableBodyFontSizePt
        : Math.max(7, baseIndo - 1),
    footerFontSizePt:
      typeof raw?.footerFontSizePt === 'number'
        ? raw.footerFontSizePt
        : Math.max(7, baseIndo - 1),
    arabicFontFamily: raw?.arabicFontFamily || DEFAULT_RAPOR_LAYOUT.arabicFontFamily,
    arabicFontSizePt: baseArabic,
    arabicKopFontSizePt:
      typeof raw?.arabicKopFontSizePt === 'number' ? raw.arabicKopFontSizePt : baseArabic + 1.5,
    tableHeaderBgColor: sanitizeHexColor(
      raw?.tableHeaderBgColor,
      DEFAULT_RAPOR_COLORS.tableHeaderBgColor
    ),
    tableHeaderTextColor: sanitizeHexColor(
      raw?.tableHeaderTextColor,
      DEFAULT_RAPOR_COLORS.tableHeaderTextColor
    ),
    tableBorderColor: sanitizeHexColor(
      raw?.tableBorderColor,
      DEFAULT_RAPOR_COLORS.tableBorderColor
    ),
    sectionTitleColor: sanitizeHexColor(
      raw?.sectionTitleColor,
      DEFAULT_RAPOR_COLORS.sectionTitleColor
    ),
    summaryRowBgColor: sanitizeHexColor(
      raw?.summaryRowBgColor,
      DEFAULT_RAPOR_COLORS.summaryRowBgColor
    ),
  };
}

export function resolveIndoFontCss(family: string): string {
  const found = INDO_FONT_OPTIONS.find((f) => f.value === family || f.cssFamily === family);
  if (found) return found.cssFamily;
  return family ? `'${family}', Arial, sans-serif` : "Calibri, 'Segoe UI', Arial, sans-serif";
}

export function resolveArabicFontCss(family: string): string {
  const found = ARABIC_FONT_OPTIONS.find((f) => f.value === family || f.cssFamily === family);
  if (found) return found.cssFamily;
  return family ? `'${family}', 'Amiri', serif` : "'Amiri', 'Traditional Arabic', serif";
}

export function createEmptyKhotData(): KhotScoreData {
  const pages: Record<string, number | null> = {};
  for (const key of KHOT_PAGE_KEYS) {
    pages[key] = null;
  }
  return { pages, sasScore: null };
}

export function createEmptyGemarTilawahData(semester: SemesterType): GemarTilawahData {
  const months: Record<string, number> = {};
  for (const m of GEMAR_MONTHS_BY_SEMESTER[semester]) {
    months[m] = 0;
  }
  return { months, plus: 0 };
}

export const DEFAULT_RUBRIC_ITEMS: RubricItem[] = [
  // 1. Tilawah / Mengaji
  {
    id: 'rub-til-1',
    category: 'tilawah',
    code: 'TIL_FASHOHAH',
    name: 'Fashohah',
    arabicName: 'فصاحة',
    weight: 34,
    order: 1,
    active: true,
    defaultNote: 'Kejelasan makhraj dan ketepatan harakat bacaan.',
  },
  {
    id: 'rub-til-2',
    category: 'tilawah',
    code: 'TIL_TAJWID',
    name: 'Tajwid',
    arabicName: 'تجويد',
    weight: 33,
    order: 2,
    active: true,
    defaultNote: 'Ketepatan hukum mad, ghunnah, dan waqaf ibtida.',
  },
  {
    id: 'rub-til-3',
    category: 'tilawah',
    code: 'TIL_KELANCARAN',
    name: 'Kelancaran',
    arabicName: 'القراءة',
    weight: 33,
    order: 3,
    active: true,
    defaultNote: 'Irama tartil dan kelancaran perpindahan ayat.',
  },

  // 2. Tahfidz / Hafalan
  {
    id: 'rub-tah-1',
    category: 'tahfidz',
    code: 'TAH_FASHOHAH',
    name: 'Fashohah',
    arabicName: 'فصاحة',
    weight: 34,
    order: 1,
    active: true,
    defaultNote: 'Kefasihan pelafalan huruf saat tasmi hafalan.',
  },
  {
    id: 'rub-tah-2',
    category: 'tahfidz',
    code: 'TAH_TAJWID',
    name: 'Tajwid',
    arabicName: 'تجويد',
    weight: 33,
    order: 2,
    active: true,
    defaultNote: 'Konsistensi hukum tajwid ketika menyetor surah.',
  },
  {
    id: 'rub-tah-3',
    category: 'tahfidz',
    code: 'TAH_ITQAN',
    name: 'Kelancaran',
    arabicName: 'إتقان الحفظ',
    weight: 33,
    order: 3,
    active: true,
    defaultNote: 'Kuatnya hafalan tanpa jeda panjang atau koreksi.',
  },

  // 3. Aspek Pembelajaran Al-Qur'an
  {
    id: 'rub-asp-1',
    category: 'aspek',
    code: 'ASP_BACAAN',
    name: "Bacaan Al-Qur'an",
    arabicName: 'القراءة',
    weight: 20,
    order: 1,
    active: true,
    defaultNote: 'Otomatis dari rata-rata Tilawah / Mengaji.',
  },
  {
    id: 'rub-asp-2',
    category: 'aspek',
    code: 'ASP_HAFALAN',
    name: "Hafalan Al-Qur'an",
    arabicName: 'الحفظ',
    weight: 20,
    order: 2,
    active: true,
    defaultNote: 'Otomatis dari rata-rata Tahfidz / Hafalan.',
  },
  {
    id: 'rub-asp-3',
    category: 'aspek',
    code: 'ASP_MENULIS',
    name: 'Menulis',
    arabicName: 'الكتابة',
    weight: 15,
    order: 3,
    active: true,
    defaultNote: 'Otomatis dari Nilai Rapor Khot.',
  },
  {
    id: 'rub-asp-4',
    category: 'aspek',
    code: 'ASP_GEMAR',
    name: 'Gemar Tilawah',
    arabicName: 'حبّ التلاوة',
    weight: 15,
    order: 4,
    active: true,
    defaultNote: 'Otomatis dari Nilai Rapor Gemar Tilawah.',
  },
  {
    id: 'rub-asp-5',
    category: 'aspek',
    code: 'ASP_GHORIB',
    name: 'Wafa Ghorib',
    arabicName: 'الغريب',
    weight: 0,
    order: 5,
    active: true,
    defaultNote: 'Belum Wafa Ghorib',
  },
  {
    id: 'rub-asp-6',
    category: 'aspek',
    code: 'ASP_TAJWID',
    name: 'Wafa Tajwid',
    arabicName: 'التجويد',
    weight: 0,
    order: 6,
    active: true,
    defaultNote: 'Belum Wafa Tajwid',
  },
];

export interface SurahCatalogItem {
  id: string;
  juz: 29 | 30;
  order: number;
  arabicName: string;
  latinName: string;
}

export const JUZ_30_SURAHS: SurahCatalogItem[] = [
  { id: 'j30-01', juz: 30, order: 1, arabicName: 'النّاس', latinName: 'An-Nas' },
  { id: 'j30-02', juz: 30, order: 2, arabicName: 'الفلق', latinName: 'Al-Falaq' },
  { id: 'j30-03', juz: 30, order: 3, arabicName: 'الإخلاص', latinName: 'Al-Ikhlas' },
  { id: 'j30-04', juz: 30, order: 4, arabicName: 'اللّهب', latinName: 'Al-Lahab' },
  { id: 'j30-05', juz: 30, order: 5, arabicName: 'النّصر', latinName: 'An-Nasr' },
  { id: 'j30-06', juz: 30, order: 6, arabicName: 'الكافرون', latinName: 'Al-Kafirun' },
  { id: 'j30-07', juz: 30, order: 7, arabicName: 'الكوثر', latinName: 'Al-Kautsar' },
  { id: 'j30-08', juz: 30, order: 8, arabicName: 'الماعون', latinName: "Al-Ma'un" },
  { id: 'j30-09', juz: 30, order: 9, arabicName: 'قريْش', latinName: 'Quraisy' },
  { id: 'j30-10', juz: 30, order: 10, arabicName: 'الفيْل', latinName: 'Al-Fil' },
  { id: 'j30-11', juz: 30, order: 11, arabicName: 'الهمزة', latinName: 'Al-Humazah' },
  { id: 'j30-12', juz: 30, order: 12, arabicName: 'العصر', latinName: "Al-'Asr" },
  { id: 'j30-13', juz: 30, order: 13, arabicName: 'التّكاثر', latinName: 'At-Takatsur' },
  { id: 'j30-14', juz: 30, order: 14, arabicName: 'القارعة', latinName: "Al-Qari'ah" },
  { id: 'j30-15', juz: 30, order: 15, arabicName: 'العاديات', latinName: "Al-'Adiyat" },
  { id: 'j30-16', juz: 30, order: 16, arabicName: 'الزّلزلة', latinName: 'Az-Zalzalah' },
  { id: 'j30-17', juz: 30, order: 17, arabicName: 'البيّنة', latinName: 'Al-Bayyinah' },
  { id: 'j30-18', juz: 30, order: 18, arabicName: 'القدْر', latinName: 'Al-Qadr' },
  { id: 'j30-19', juz: 30, order: 19, arabicName: 'العلق', latinName: "Al-'Alaq" },
  { id: 'j30-20', juz: 30, order: 20, arabicName: 'التّين', latinName: 'At-Tin' },
  { id: 'j30-21', juz: 30, order: 21, arabicName: 'الانْشراح', latinName: 'Al-Insyirah' },
  { id: 'j30-22', juz: 30, order: 22, arabicName: 'الضّحى', latinName: 'Ad-Dhuha' },
  { id: 'j30-23', juz: 30, order: 23, arabicName: 'اللّيْل', latinName: 'Al-Lail' },
  { id: 'j30-24', juz: 30, order: 24, arabicName: 'الشّمْس', latinName: 'Asy-Syams' },
  { id: 'j30-25', juz: 30, order: 25, arabicName: 'البلد', latinName: 'Al-Balad' },
  { id: 'j30-26', juz: 30, order: 26, arabicName: 'الفجْر', latinName: 'Al-Fajr' },
  { id: 'j30-27', juz: 30, order: 27, arabicName: 'الغاشية', latinName: 'Al-Ghasyiyah' },
  { id: 'j30-28', juz: 30, order: 28, arabicName: 'الأعلى', latinName: "Al-A'la" },
  { id: 'j30-29', juz: 30, order: 29, arabicName: 'الطارق', latinName: 'At-Tariq' },
  { id: 'j30-30', juz: 30, order: 30, arabicName: 'البروج', latinName: 'Al-Buruj' },
  { id: 'j30-31', juz: 30, order: 31, arabicName: 'الانْشقاق', latinName: 'Al-Insyiqaq' },
  { id: 'j30-32', juz: 30, order: 32, arabicName: 'المطففين', latinName: 'Al-Muthaffifin' },
  { id: 'j30-33', juz: 30, order: 33, arabicName: 'الانفطار', latinName: 'Al-Infithar' },
  { id: 'j30-34', juz: 30, order: 34, arabicName: 'التكوير', latinName: 'At-Takwir' },
  { id: 'j30-35', juz: 30, order: 35, arabicName: 'عبس', latinName: "'Abasa" },
  { id: 'j30-36', juz: 30, order: 36, arabicName: 'النازعات', latinName: "An-Nazi'at" },
  { id: 'j30-37', juz: 30, order: 37, arabicName: 'النبإ', latinName: "An-Naba'" },
];

export const JUZ_29_SURAHS: SurahCatalogItem[] = [
  { id: 'j29-01', juz: 29, order: 1, arabicName: 'المرْسلات', latinName: 'Al-Mursalat' },
  { id: 'j29-02', juz: 29, order: 2, arabicName: 'الإنسان', latinName: 'Al-Insan' },
  { id: 'j29-03', juz: 29, order: 3, arabicName: 'القيامة', latinName: 'Al-Qiyamah' },
  { id: 'j29-04', juz: 29, order: 4, arabicName: 'المدّثّر', latinName: 'Al-Muddassir' },
  { id: 'j29-05', juz: 29, order: 5, arabicName: 'المزمّل', latinName: 'Al-Muzzammil' },
  { id: 'j29-06', juz: 29, order: 6, arabicName: 'الجنّ', latinName: 'Al-Jinn' },
  { id: 'j29-07', juz: 29, order: 7, arabicName: 'نوْح', latinName: 'Nuh' },
  { id: 'j29-08', juz: 29, order: 8, arabicName: 'المعارج', latinName: "Al-Ma'arij" },
  { id: 'j29-09', juz: 29, order: 9, arabicName: 'الحاقّة', latinName: 'Al-Haqqah' },
  { id: 'j29-10', juz: 29, order: 10, arabicName: 'القلم', latinName: 'Al-Qalam' },
  { id: 'j29-11', juz: 29, order: 11, arabicName: 'الملْك', latinName: 'Al-Mulk' },
];

export const ALL_TAHFIDZ_SURAHS: SurahCatalogItem[] = [...JUZ_30_SURAHS, ...JUZ_29_SURAHS];

/** Strip Arabic diacritics/spaces for reliable matching between catalog and saved surahs */
export function normalizeSurahKey(name: string): string {
  return name
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/\s+/g, '')
    .trim()
    .toLowerCase();
}

export const DEFAULT_PREDICATE_RULES = [
  {
    id: 'pred-a',
    letter: 'A',
    minScore: 90,
    maxScore: 95,
    label: 'Sangat Baik (Mumtaz)',
    arabicLabel: 'ممتاز',
    description: 'Menguasai materi dengan sangat fasih, lancar, dan istiqamah.',
  },
  {
    id: 'pred-bplus',
    letter: 'B+',
    minScore: 80,
    maxScore: 89,
    label: 'Baik Sekali (Jayyid Jiddan)',
    arabicLabel: 'جيد جدا',
    description: 'Menguasai materi dengan baik, makhraj dan tajwid terjaga.',
  },
  {
    id: 'pred-b',
    letter: 'B',
    minScore: 75,
    maxScore: 79,
    label: 'Baik (Jayyid)',
    arabicLabel: 'جيد',
    description: 'Mampu membaca dan menghafal sesuai target dengan sedikit arahan.',
  },
  {
    id: 'pred-c',
    letter: 'C',
    minScore: 70,
    maxScore: 74,
    label: 'Cukup (Maqbul)',
    arabicLabel: 'مقبول',
    description: 'Memerlukan penguatan murojaah rutin bersama guru.',
  },
  {
    id: 'pred-d',
    letter: 'D',
    minScore: 0,
    maxScore: 69,
    label: 'Belum Tuntas',
    arabicLabel: 'Belum Tuntas',
    description: 'Memerlukan bimbingan intensif bersama guru dan orang tua.',
  },
];

export const INITIAL_DATABASE: AppDatabase = {
  teachers: [],
  groups: [],
  students: [],
  rubricItems: DEFAULT_RUBRIC_ITEMS,
  predicateRules: DEFAULT_PREDICATE_RULES,
  assessments: {},
  settings: {
    schoolName: 'SDIT WAHDAH ISLAMIYAH 01 MAKASSAR',
    arabicSchoolName: 'المدرسة الابتدائية الإسلامية المتكاملة الوحدة الإسلامية 1 - مكسر',
    schoolSubtitle: "Program Pembinaan Baca Tulis & Hafal Al-Qur'an (BTHQ)",
    schoolAddress: 'Makassar, Sulawesi Selatan',
    city: 'Makassar',
    principalTitle: 'Kepala Satuan Pendidikan',
    principalName: 'Drs. Jasman Ali Nur',
    academicYear: '2026 - 2027',
    arabicAcademicYear: '٢٠٢٦ - ٢٠٢٧',
    semester: 'Ganjil',
    reportDate: '23 Desember 2026',
    kkm: 75,
    tilawahBenchmark: 95,
    logoUrl: DEFAULT_EMBLEM_URL,
    faviconUrl: './favicon.svg',
    principalSignatureUrl: '',
    defaultTeacherSignatureUrl: '',
    showPrincipalSignature: false,
    showTeacherSignature: false,
    ogTitle: 'BTHQ Smart Grade — Sistem Penilaian & Rapor BTHQ',
    ogDescription:
      "Aplikasi Penilaian Tilawah, Tahfidz, Aspek Pembelajaran Al-Qur'an, dan Cetak Rapor BTHQ.",
    ogImageUrl: DEFAULT_OG_IMAGE_URL,
    canonicalUrl: 'https://bthq-sdit01wi.muhrasul523.web.id/',
    nameCaseMode: 'CAPS',
    teacherNameCaseMode: 'PROPER',
    raporLayout: { ...DEFAULT_RAPOR_LAYOUT },
    rootDriveFolderId: '',
    backupFolderId: DEFAULT_BACKUP_FOLDER_ID,
    backupMaxFiles: DEFAULT_BACKUP_MAX_FILES,
    driveFolders: [
      {
        id: 'drv-1',
        key: 'RAPOR_PDF',
        label: 'Arsip Rapor BTHQ (PDF)',
        folderName: '01_Arsip_Rapor_BTHQ',
        namingPattern: 'Rapor_BTHQ_{TAHUN}_{SEMESTER}_{KELAS}_{NAMA}.pdf',
        folderId: '',
        folderUrl: '',
        active: true,
      },
      {
        id: 'drv-2',
        key: 'LOGO_ASSET',
        label: 'Logo & Identitas Sekolah',
        folderName: '02_Aset_Identitas_Sekolah',
        namingPattern: 'Asset_{JENIS}_{TANGGAL}',
        folderId: '',
        folderUrl: '',
        active: true,
      },
      {
        id: 'drv-3',
        key: 'REKAP_NILAI',
        label: 'Rekap Nilai Per Kelompok',
        folderName: '03_Rekap_Nilai_Kelompok',
        namingPattern: 'Rekap_{KELOMPOK}_{SEMESTER}_{TAHUN}',
        folderId: '',
        folderUrl: '',
        active: true,
      },
    ],
    gasWebAppUrlOverride: '',
  },
};

export function createEmptyAssessment(
  studentId: string,
  groupId: string,
  rubricItems: RubricItem[],
  semester: SemesterType,
  academicYear: string,
  updatedBy: string
): StudentAssessment {
  return {
    id: `asm-${studentId}-${semester}`,
    studentId,
    groupId,
    subject: 'BTHQ',
    semester,
    academicYear,
    readingMethod: 'wafa',
    tilawahLevel: 'Wafa 1',
    tilawahScores: rubricItems
      .filter((r) => r.category === 'tilawah' && r.active)
      .sort((a, b) => a.order - b.order)
      .map((r) => ({ rubricId: r.id, score: 0, passed: false })),
    tahfidzSurahs: [],
    khot: createEmptyKhotData(),
    gemarTilawah: createEmptyGemarTilawahData(semester),
    aspekScores: rubricItems
      .filter((r) => r.category === 'aspek' && r.active)
      .sort((a, b) => a.order - b.order)
      .map((r) => ({
        rubricId: r.id,
        score: 0,
        passed: false,
        notApplicable: r.code === 'ASP_GHORIB' || r.code === 'ASP_TAJWID',
        customNote:
          r.code === 'ASP_GHORIB'
            ? 'Belum Wafa Ghorib'
            : r.code === 'ASP_TAJWID'
              ? 'Belum Wafa Tajwid'
              : '',
      })),
    notes: {
      wafaTarget: '',
      wafaAchievement: '',
      hafalanTarget: '',
      hafalanAchievement: '',
      closingNote: FIXED_CLOSING_NOTE,
    },
    updatedBy,
    updatedAt: new Date().toISOString(),
  };
}
