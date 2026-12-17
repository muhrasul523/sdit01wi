import {
  AspekScoreEntry,
  NameCaseMode,
  PredicateRule,
  RubricItem,
  StudentAssessment,
  TahfidzSurahEntry,
  TilawahScoreEntry,
} from '../types/bthq';

/**
 * Strip all non-numeric characters so WA input strictly accepts 0-9.
 */
export function sanitizePhoneDigits(raw: string): string {
  return raw.replace(/\D+/g, '');
}

/**
 * Normalize Indonesian WA numbers so 62812... and 0812... match reliably.
 */
export function normalizePhoneKey(raw: string): string {
  const digits = sanitizePhoneDigits(raw);
  if (digits.startsWith('62') && digits.length >= 10) {
    return '0' + digits.slice(2);
  }
  return digits;
}

/**
 * Generate student NIS using template YYYYMMNNN (e.g., 202612001):
 * - YYYY: 4-digit current year
 * - MM: 2-digit current month (01-12)
 * - NNN: running sequence number that continues across months/years without resetting
 */
export function generateNextStudentNis(
  existingStudents: Array<{ nis?: string }>,
  now: Date = new Date()
): string {
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const prefix = `${year}${month}`;

  let maxSeq = 0;
  const usedNis = new Set<string>();

  for (const st of existingStudents) {
    const clean = sanitizePhoneDigits(String(st.nis || ''));
    if (!clean) continue;
    usedNis.add(clean);
    const match = clean.match(/^\d{6}(\d{3,})$/);
    if (match) {
      const seq = Number.parseInt(match[1], 10);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }

  let nextSeq = Math.max(maxSeq, existingStudents.length) + 1;
  let candidate = `${prefix}${String(nextSeq).padStart(3, '0')}`;
  while (usedNis.has(candidate)) {
    nextSeq += 1;
    candidate = `${prefix}${String(nextSeq).padStart(3, '0')}`;
  }
  return candidate;
}

/**
 * Format person name according to CAPS or PROPER mode.
 * Special Proper Case rule: characters immediately following a single/double quote (' or ")
 * MUST remain lowercase (e.g., "syafi'i" -> "Syafi'i", "ma'ruf" -> "Ma'ruf", "al-'aziz" -> "Al-'aziz").
 */
export function formatPersonName(raw: string, mode: NameCaseMode): string {
  if (!raw) return '';
  if (mode === 'CAPS') {
    return raw.toUpperCase();
  }

  const lower = raw.toLowerCase();
  let result = '';
  let capitalizeNext = true;

  for (let i = 0; i < lower.length; i++) {
    const ch = lower[i];
    const isQuote = ch === "'" || ch === '"' || ch === '’' || ch === '‘' || ch === '“' || ch === '”';
    const isWordBoundary = ch === ' ' || ch === '-' || ch === '(' || ch === '/' || ch === '.';
    const isLetter = /[a-z\u00c0-\u024f]/i.test(ch);

    if (isQuote) {
      result += ch;
      // Character immediately after a quote must NOT be capitalized
      capitalizeNext = false;
    } else if (isWordBoundary) {
      result += ch;
      capitalizeNext = true;
    } else if (isLetter) {
      result += capitalizeNext ? ch.toUpperCase() : ch;
      capitalizeNext = false;
    } else {
      result += ch;
      capitalizeNext = false;
    }
  }

  return result;
}

/**
 * Clamp and validate numeric score between 0 and maxScore (default 100).
 */
export function clampScore(value: number | string, maxScore = 100): number {
  const num = typeof value === 'number' ? value : Number(String(value).replace(/[^\d.]/g, ''));
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(maxScore, Math.round(num)));
}

/**
 * Detect whether a string contains Arabic characters (for proper RTL font rendering on Rapor).
 */
export function hasArabicChars(text?: string): boolean {
  return Boolean(text && /[\u0600-\u06FF]/.test(text));
}

/**
 * Resolve predicate letter, label, and description from dynamic Superadmin rules.
 */
export function getPredicate(score: number, rules: PredicateRule[]): PredicateRule {
  const rounded = Math.max(0, Math.round(Number.isFinite(score) ? score : 0));
  const sorted = [...rules].sort((a, b) => b.minScore - a.minScore);
  const matched = sorted.find((r) => rounded >= r.minScore && rounded <= r.maxScore);
  if (matched) return matched;
  if (sorted.length > 0 && rounded > sorted[0].maxScore) {
    return sorted[0];
  }
  return (
    sorted[sorted.length - 1] ?? {
      id: 'fallback',
      letter: 'D',
      minScore: 0,
      maxScore: 69,
      label: 'Belum Tuntas',
      arabicLabel: 'Belum Tuntas',
      description: 'Memerlukan pendampingan intensif.',
    }
  );
}

/**
 * Calculate pure arithmetic average (tanpa bobot) for Tilawah scores across active items
 * (Fashohah, Tajwid, Kelancaran).
 */
export function calculateTilawahSummary(
  scores: TilawahScoreEntry[],
  rubricItems: RubricItem[],
  rules: PredicateRule[]
) {
  const activeItems = rubricItems
    .filter((r) => r.category === 'tilawah' && r.active)
    .sort((a, b) => a.order - b.order);

  if (activeItems.length === 0) {
    return { total: 0, average: 0, totalWeight: 0, predicate: getPredicate(0, rules) };
  }

  let sum = 0;
  for (const item of activeItems) {
    const entry = scores.find((s) => s.rubricId === item.id);
    const score = Math.max(0, Math.round(Number(entry?.score ?? 0) || 0));
    sum += score;
  }

  const average = Math.round((sum / activeItems.length) * 10) / 10;
  return {
    total: sum,
    average,
    totalWeight: activeItems.length,
    predicate: getPredicate(Math.round(average), rules),
  };
}

/**
 * Calculate single surah score (pure arithmetic average of Fashohah, Tajwid, Kelancaran).
 */
export function calculateSurahScore(surah: TahfidzSurahEntry): number {
  const f = Math.max(0, Math.round(Number(surah.fashohah) || 0));
  const t = Math.max(0, Math.round(Number(surah.tajwid) || 0));
  const k = Math.max(0, Math.round(Number(surah.kelancaran) || 0));
  const avg = (f + t + k) / 3;
  return Math.round(avg * 10) / 10;
}

/**
 * Calculate overall Tahfidz summary across all tested target surahs.
 * Bottom average = arithmetic average of each target surah's rounded Angka score.
 */
export function calculateTahfidzSummary(surahs: TahfidzSurahEntry[], rules: PredicateRule[]) {
  if (surahs.length === 0) {
    return { total: 0, average: 0, totalSurahs: 0, passedCount: 0, predicate: getPredicate(0, rules) };
  }
  const total = surahs.reduce((acc, s) => acc + Math.round(calculateSurahScore(s)), 0);
  const average = Math.round((total / surahs.length) * 10) / 10;
  const passedCount = surahs.filter((s) => s.passed).length;
  return {
    total,
    average,
    totalSurahs: surahs.length,
    passedCount,
    predicate: getPredicate(Math.round(average), rules),
  };
}

/**
 * Calculate Aspek Pembelajaran Al-Qur'an summary (sum & pure arithmetic average).
 */
export function calculateAspekSummary(
  scores: AspekScoreEntry[],
  rubricItems: RubricItem[],
  rules: PredicateRule[]
) {
  const activeItems = rubricItems
    .filter((r) => r.category === 'aspek' && r.active)
    .sort((a, b) => a.order - b.order);

  if (activeItems.length === 0) {
    return { total: 0, average: 0, count: 0, predicate: getPredicate(0, rules) };
  }

  let total = 0;
  let filledCount = 0;

  for (const item of activeItems) {
    const entry = scores.find((s) => s.rubricId === item.id);
    if (entry?.notApplicable) continue;
    const val = Math.max(0, Math.round(Number(entry?.score ?? 0) || 0));
    total += val;
    filledCount += 1;
  }

  const average = filledCount > 0 ? Math.round((total / filledCount) * 10) / 10 : 0;
  return {
    total,
    average,
    count: filledCount,
    predicate: getPredicate(Math.round(average), rules),
  };
}

/**
 * Compute overall BTHQ final composite score across Tilawah, Tahfidz, and Aspek.
 */
export function calculateOverallAssessment(
  assessment: StudentAssessment | undefined,
  rubricItems: RubricItem[],
  rules: PredicateRule[]
) {
  if (!assessment) {
    return {
      tilawahAvg: 0,
      tahfidzAvg: 0,
      aspekAvg: 0,
      aspekTotal: 0,
      overallAvg: 0,
      predicate: getPredicate(0, rules),
    };
  }
  const tilawah = calculateTilawahSummary(assessment.tilawahScores, rubricItems, rules);
  const tahfidz = calculateTahfidzSummary(assessment.tahfidzSurahs, rubricItems.length ? rules : rules);
  const aspek = calculateAspekSummary(assessment.aspekScores, rubricItems, rules);

  const parts = [tilawah.average, tahfidz.average, aspek.average].filter((v) => v > 0);
  const overallAvg =
    parts.length > 0 ? Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 10) / 10 : 0;

  return {
    tilawahAvg: tilawah.average,
    tahfidzAvg: tahfidz.average,
    aspekAvg: aspek.average,
    aspekTotal: aspek.total,
    overallAvg,
    predicate: getPredicate(Math.round(overallAvg), rules),
  };
}

/**
 * Apply school favicon & document title dynamically at runtime.
 */
export function applyRuntimeBranding(settings: {
  schoolName: string;
  faviconUrl: string;
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string;
}) {
  if (typeof document === 'undefined') return;
  document.title = settings.ogTitle || `BTHQ Smart Grade — ${settings.schoolName}`;

  if (settings.faviconUrl) {
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = settings.faviconUrl;
  }

  const updateMeta = (attr: 'name' | 'property', key: string, value: string) => {
    if (!value) return;
    let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', value);
  };

  updateMeta('name', 'description', settings.ogDescription);
  updateMeta('property', 'og:title', settings.ogTitle);
  updateMeta('property', 'og:description', settings.ogDescription);
  updateMeta('property', 'og:image', settings.ogImageUrl);
}
