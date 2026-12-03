import type { Question } from './cbt-storage';

export function normField(val: unknown): string {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function normCategory(val: unknown): string {
  return String(val ?? '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
}

export function normalizeStageLabel(jenisUjian: unknown): string {
  const raw = String(jenisUjian ?? '').trim();
  const low = raw.toLowerCase();
  if (low.includes('simulasi')) return 'Simulasi Ujian';
  if (low.includes('penyisihan')) return 'Babak Penyisihan';
  if (low.includes('final')) return 'Babak Final';
  return raw || 'Babak Penyisihan';
}

export function normalizeSubjectLabel(mataPelajaran: unknown): string {
  const raw = String(mataPelajaran ?? '').trim();
  const low = raw.toLowerCase();
  if (low.includes('matematika') || low === 'mtk') return 'Matematika';
  if (low === 'ipa' || low.includes('ilmu pengetahuan alam') || low.includes('sains')) return 'IPA';
  if (low.includes('indonesia')) return 'Bahasa Indonesia';
  if (low.includes('inggris') || low === 'english') return 'Bahasa Inggris';
  return raw || 'Matematika';
}

export function normalizeCategoryLabel(kategoriKelas: unknown): string {
  const raw = String(kategoriKelas ?? '').trim();
  const up = raw.toUpperCase();
  if (up.includes('KATEGORI A') || up.includes('PAUD') || up.includes('TK')) return 'KATEGORI A (PAUD/TK)';
  if (up.includes('KATEGORI B') || up.includes('SD') || up.includes('MI')) return 'KATEGORI B (SD/MI)';
  if (up.includes('KATEGORI C') || up.includes('SMP') || up.includes('MTS')) return 'KATEGORI C (SMP/MTs)';
  return raw || 'KATEGORI B (SD/MI)';
}

export function buildCohortKey(jenisUjian: unknown, mataPelajaran: unknown, kategoriKelas: unknown): string {
  return [
    normField(normalizeStageLabel(jenisUjian)),
    normField(normalizeSubjectLabel(mataPelajaran)),
    normCategory(normalizeCategoryLabel(kategoriKelas)),
  ].join('|');
}

export function buildQuestionContentSignature(q: Partial<Question>): string {
  const cohort = buildCohortKey(q.jenisUjian, q.mataPelajaran, q.kategoriKelas);
  const stim = normField(q.teksStimulus);
  const stem = normField(q.teksSoal);
  const opts = [q.pilihanA, q.pilihanB, q.pilihanC, q.pilihanD].map(normField).join('|');
  return `${cohort}::${stim}::${stem}::${opts}`;
}

export function deduplicateQuestions(questions: Question[]): { questions: Question[]; removedCount: number } {
  const seenIds = new Set<string>();
  const seenSigs = new Set<string>();
  const deduped: Question[] = [];
  let removedCount = 0;

  for (const q of questions) {
    if (!q || !String(q.teksSoal || '').trim()) {
      removedCount++;
      continue;
    }
    const idKey = String(q.idSoal || '').trim();
    const sig = buildQuestionContentSignature(q);

    if ((idKey && seenIds.has(idKey)) || seenSigs.has(sig)) {
      removedCount++;
      continue;
    }

    if (idKey) seenIds.add(idKey);
    seenSigs.add(sig);
    deduped.push({
      ...q,
      jenisUjian: normalizeStageLabel(q.jenisUjian),
      mataPelajaran: normalizeSubjectLabel(q.mataPelajaran),
      kategoriKelas: normalizeCategoryLabel(q.kategoriKelas),
    });
  }

  return { questions: deduped, removedCount };
}

export function upsertQuestionNoDuplicate(
  existingQuestions: Question[],
  incoming: Question
): { questions: Question[]; action: 'updated' | 'inserted' | 'duplicate_skipped' } {
  const normalized: Question = {
    ...incoming,
    jenisUjian: normalizeStageLabel(incoming.jenisUjian),
    mataPelajaran: normalizeSubjectLabel(incoming.mataPelajaran),
    kategoriKelas: normalizeCategoryLabel(incoming.kategoriKelas),
    kunciJawaban: String(incoming.kunciJawaban || 'A')
      .split(',')
      .map((x) => x.trim().toUpperCase())
      .filter(Boolean)
      .join(','),
  };

  const next = existingQuestions.map((q) => ({ ...q }));
  const byIdIdx = next.findIndex((q) => q.idSoal === normalized.idSoal);
  if (byIdIdx >= 0) {
    next[byIdIdx] = { ...next[byIdIdx], ...normalized };
    return { questions: next, action: 'updated' };
  }

  const sig = buildQuestionContentSignature(normalized);
  const bySigIdx = next.findIndex((q) => buildQuestionContentSignature(q) === sig);
  if (bySigIdx >= 0) {
    return { questions: next, action: 'duplicate_skipped' };
  }

  next.push(normalized);
  return { questions: next, action: 'inserted' };
}

export function syncOfficialPdfQuestions(
  existingQuestions: Question[],
  officialQuestions: Question[]
): { questions: Question[]; changed: boolean; insertedCount: number; prunedDummyCount: number } {
  const officialIds = new Set(officialQuestions.map((q) => q.idSoal));

  let prunedDummyCount = 0;
  const preserved: Question[] = [];
  for (const q of existingQuestions) {
    const isOldDummy =
      /^SOAL-(SIM|PYS|BAB)-(MAT|IPA)-\d+$/i.test(q.idSoal) ||
      /^SOAL-SIM-BAH-(0[2-9]|1\d|20)$/i.test(q.idSoal) ||
      /^SOAL-00[2367]$|^SOAL-010$/i.test(q.idSoal);
    if (officialIds.has(q.idSoal)) {
      // Will be refreshed canonically from officialQuestions
      continue;
    }
    if (isOldDummy) {
      prunedDummyCount++;
      continue;
    }
    preserved.push(q);
  }

  const combined = [...officialQuestions, ...preserved];
  const { questions: deduped } = deduplicateQuestions(combined);
  const changed =
    deduped.length !== existingQuestions.length ||
    prunedDummyCount > 0 ||
    deduped.some((q, i) => existingQuestions[i]?.idSoal !== q.idSoal);

  return {
    questions: deduped,
    changed,
    insertedCount: officialQuestions.length,
    prunedDummyCount,
  };
}

export function filterQuestionsForExam(
  questions: Question[],
  criteria: { jenisUjian: string; mataPelajaran: string; kategoriKelas?: string }
): Question[] {
  const targetBabak = normField(normalizeStageLabel(criteria.jenisUjian));
  const targetMapel = normField(normalizeSubjectLabel(criteria.mataPelajaran));
  const targetKat = criteria.kategoriKelas ? normCategory(normalizeCategoryLabel(criteria.kategoriKelas)) : '';

  return questions.filter((item) => {
    const itemBabak = normField(normalizeStageLabel((item as any).babak || item.jenisUjian));
    const itemMapel = normField(normalizeSubjectLabel((item as any).mapel || item.mataPelajaran));
    if (itemBabak !== targetBabak || itemMapel !== targetMapel) {
      return false;
    }
    if (targetKat) {
      const itemKat = normCategory(normalizeCategoryLabel(item.kategoriKelas));
      return itemKat === targetKat;
    }
    return true;
  });
}
