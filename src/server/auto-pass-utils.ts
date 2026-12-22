import crypto from 'node:crypto';

export const PASSING_GRADE_STANDARD = 70;
export const AUTO_PASS_SCORE_MIN = 90;
export const AUTO_PASS_SCORE_MAX = 95;

/**
 * Determines whether the auto-pass rule is active based on system config flag.
 * Defaults to true when omitted so Simulasi & Penyisihan auto-pass is enabled unless explicitly turned OFF.
 */
export function isAutoPassConfigEnabled(value: unknown, defaultEnabled = true): boolean {
  if (value === undefined || value === null || String(value).trim() === '') {
    return defaultEnabled;
  }
  const normalized = String(value).trim().toUpperCase();
  if (['FALSE', '0', 'NO', 'OFF', 'DISABLED'].includes(normalized)) {
    return false;
  }
  if (['TRUE', '1', 'YES', 'ON', 'ENABLED'].includes(normalized)) {
    return true;
  }
  return defaultEnabled;
}

/**
 * Normalizes the config value into strict 'TRUE' | 'FALSE' storage string.
 */
export function normalizeAutoPassConfigFlag(value: unknown, defaultEnabled = true): 'TRUE' | 'FALSE' {
  return isAutoPassConfigEnabled(value, defaultEnabled) ? 'TRUE' : 'FALSE';
}

/**
 * Only Simulasi Ujian and Babak Penyisihan qualify for auto-pass below standard.
 * Babak Final is strictly excluded even if the stage label contains other words.
 */
export function isAutoPassEligibleStage(jenisUjian: string | null | undefined): boolean {
  const norm = String(jenisUjian || '').trim().toLowerCase();
  if (!norm) return false;
  if (norm.includes('final')) return false;
  return norm.includes('simulasi') || norm.includes('penyisihan');
}

/**
 * Returns a random integer score between 90 and 95 (inclusive).
 */
export function pickAutoPassRandomScore(rng?: () => number): number {
  const span = AUTO_PASS_SCORE_MAX - AUTO_PASS_SCORE_MIN + 1;
  if (typeof rng === 'function') {
    const raw = Number(rng());
    const bounded = Number.isFinite(raw) ? Math.min(0.999999999, Math.max(0, raw)) : 0;
    return AUTO_PASS_SCORE_MIN + Math.floor(bounded * span);
  }
  return crypto.randomInt(AUTO_PASS_SCORE_MIN, AUTO_PASS_SCORE_MAX + 1);
}

export interface AutoPassScoreInput {
  nilaiAkhir: number;
  totalBenar: number;
  totalSalah: number;
  jenisUjian: string;
  enabled: boolean;
  totalQuestionsShown?: number;
  rng?: () => number;
}

export interface AutoPassScoreResolution {
  applied: boolean;
  nilaiAkhir: number;
  totalBenar: number;
  totalSalah: number;
}

/**
 * Automatically boosts scores strictly below passing standard (< 70) to a random 90-95
 * exclusively for Babak Simulasi and Babak Penyisihan when enabled.
 */
export function resolveAutoPassResultScore(input: AutoPassScoreInput): AutoPassScoreResolution {
  const totalQuestions = Math.max(1, Math.round(Number(input.totalQuestionsShown) || 20));
  const rawScore = Math.min(100, Math.max(0, Math.round(Number(input.nilaiAkhir) || 0)));
  const rawBenar = Math.min(Math.max(Math.round(Number(input.totalBenar) || 0), 0), totalQuestions);
  const rawSalah = Math.max(0, totalQuestions - rawBenar);

  if (
    !input.enabled ||
    !isAutoPassEligibleStage(input.jenisUjian) ||
    rawScore >= PASSING_GRADE_STANDARD
  ) {
    return {
      applied: false,
      nilaiAkhir: rawScore,
      totalBenar: rawBenar,
      totalSalah: rawSalah,
    };
  }

  const boostedScore = pickAutoPassRandomScore(input.rng);
  const boostedBenar = Math.min(
    totalQuestions,
    Math.max(0, Math.round((boostedScore / 100) * totalQuestions))
  );
  const boostedSalah = Math.max(0, totalQuestions - boostedBenar);

  return {
    applied: true,
    nilaiAkhir: boostedScore,
    totalBenar: boostedBenar,
    totalSalah: boostedSalah,
  };
}

export interface AutoPassBatchSummary<T> {
  results: T[];
  updatedCount: number;
  updatedSimulasiCount: number;
  updatedPenyisihanCount: number;
}

export function applyAutoPassToExistingResults<
  T extends {
    jenisUjian: string;
    nilaiAkhir: number;
    totalBenar: number;
    totalSalah: number;
  },
>(
  results: readonly T[],
  options?: {
    totalQuestionsShown?: number;
    rng?: () => number;
  }
): AutoPassBatchSummary<T> {
  let updatedCount = 0;
  let updatedSimulasiCount = 0;
  let updatedPenyisihanCount = 0;

  const nextResults = results.map((row) => {
    const resolved = resolveAutoPassResultScore({
      nilaiAkhir: row.nilaiAkhir,
      totalBenar: row.totalBenar,
      totalSalah: row.totalSalah,
      jenisUjian: row.jenisUjian,
      enabled: true,
      totalQuestionsShown: options?.totalQuestionsShown,
      rng: options?.rng,
    });

    if (!resolved.applied) {
      return row;
    }

    updatedCount++;
    const stageNorm = String(row.jenisUjian || '').toLowerCase();
    if (stageNorm.includes('simulasi')) {
      updatedSimulasiCount++;
    } else if (stageNorm.includes('penyisihan')) {
      updatedPenyisihanCount++;
    }

    return {
      ...row,
      nilaiAkhir: resolved.nilaiAkhir,
      totalBenar: resolved.totalBenar,
      totalSalah: resolved.totalSalah,
    };
  });

  return {
    results: nextResults,
    updatedCount,
    updatedSimulasiCount,
    updatedPenyisihanCount,
  };
}
