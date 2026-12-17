import { AppDatabase, RubricItem, StudentAssessment } from '../types/bthq';

export const DEFAULT_EMBLEM_URL = './pwa-192x192.png';
export const DEFAULT_OG_IMAGE_URL = './og-preview.png';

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
    defaultNote: 'Kualitas tilawah harian sesuai jenjang Wafa.',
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
    defaultNote: 'Pencapaian setoran target surah semester.',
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
    defaultNote: 'Kerapian imla dan kaidah khat dasar Arab.',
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
    defaultNote: 'Adab, kedisiplinan, dan antusiasme murojaah.',
  },
  {
    id: 'rub-asp-5',
    category: 'aspek',
    code: 'ASP_GHORIB',
    name: 'Wafa Gharib',
    arabicName: 'الغريب',
    weight: 0,
    order: 5,
    active: true,
    defaultNote: 'Belum Wafa Gharib',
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

export const TILAWAH_LEVEL_OPTIONS: string[] = [
  'Wafa 1',
  'Wafa 2',
  'Wafa 3',
  'Wafa 4',
  'Wafa 5',
  'Wafa Gharib',
  'Wafa Tajwid',
  "Al-Qur'an",
  'Dirosa 1',
  'Dirosa 2',
  'Dirosa 3',
  'Dirosa 4',
  'Tahsin',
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

/**
 * Kondisi awal aplikasi BERSIH (kosong tanpa data dummy guru, kelompok, siswa, maupun nilai).
 * Seluruh data entitas hanya muncul setelah ditambahkan pengguna atau dimuat dari Spreadsheet.
 */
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
    principalNip: '',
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
    rootDriveFolderId: '',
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
  semester: string,
  academicYear: string,
  updatedBy: string
): StudentAssessment {
  return {
    id: `asm-${studentId}`,
    studentId,
    groupId,
    subject: 'BTHQ',
    semester,
    academicYear,
    tilawahLevel: 'Wafa 4',
    tilawahScores: rubricItems
      .filter((r) => r.category === 'tilawah' && r.active)
      .sort((a, b) => a.order - b.order)
      .map((r) => ({ rubricId: r.id, score: 0, passed: false })),
    tahfidzSurahs: [],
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
            ? 'Belum Wafa Gharib'
            : r.code === 'ASP_TAJWID'
              ? 'Belum Wafa Tajwid'
              : '',
      })),
    notes: {
      wafaTarget: '',
      wafaAchievement: '',
      hafalanTarget: '',
      hafalanAchievement: '',
      closingNote:
        'Alhamdulillah, ananda telah berusaha dengan baik. Semoga Allah mudahkan pencapaian target berikutnya. Barakallahu fiik.',
    },
    updatedBy,
    updatedAt: new Date().toISOString(),
  };
}
