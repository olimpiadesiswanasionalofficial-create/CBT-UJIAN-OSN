export type ContactExamStageFilter =
  | 'ALL'
  | 'Simulasi Ujian'
  | 'Babak Penyisihan'
  | 'Babak Final'
  | 'ANY_EXAM'
  | 'NOT_YET';

export interface ContactExportStudentLike {
  idSiswa?: string;
  tokenAkses?: string;
  namaAnak?: string;
  namaWali?: string;
  noWa?: string;
  namaSekolah?: string;
  kategoriKelas?: string;
  pilihanMapel?: string;
  statusTiketFinal?: string;
  isFictitious?: boolean;
}

export interface ContactExportResultLike {
  tokenAkses?: string;
  namaAnak?: string;
  noWa?: string;
  jenisUjian?: string;
  isFictitious?: boolean;
}

/**
 * Formats any phone number so it strictly starts with a country code (`+` prefix,
 * normalizing Indonesian `08...`, `8...`, and `628...` to `+628...`) with digits only after `+`.
 */
export function formatPhoneWithCountryCode(raw: string | number | undefined | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';

  const hasExplicitPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 8) return '';

  if (digits.startsWith('0')) {
    return '+62' + digits.slice(1);
  }
  if (digits.startsWith('62')) {
    return '+' + digits;
  }
  if (hasExplicitPlus) {
    return '+' + digits;
  }
  if (digits.startsWith('8')) {
    return '+62' + digits;
  }
  return '+' + digits;
}

export function normalizeCanonicalExamStage(raw: string | undefined | null): string {
  const lower = String(raw || '').trim().toLowerCase();
  if (!lower) return '';
  if (lower.includes('simulasi')) return 'Simulasi Ujian';
  if (lower.includes('final')) return 'Babak Final';
  if (lower.includes('penyisihan')) return 'Babak Penyisihan';
  return String(raw || '').trim();
}

export function buildStudentCompletedStagesMap(
  students: readonly ContactExportStudentLike[],
  results: readonly ContactExportResultLike[]
): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();

  const tokenToStudentKeys = new Map<string, string[]>();
  const namePhoneToStudentKeys = new Map<string, string[]>();
  const nameOnlyToStudentKeys = new Map<string, string[]>();

  students.forEach((stu, idx) => {
    const key = stu.idSiswa ? `id:${stu.idSiswa}` : `idx:${idx}`;
    map.set(key, new Set<string>());

    const token = String(stu.tokenAkses || '').trim().toUpperCase();
    if (token && token !== '-') {
      const list = tokenToStudentKeys.get(token) || [];
      list.push(key);
      tokenToStudentKeys.set(token, list);
    }

    const nama = String(stu.namaAnak || '').trim().toUpperCase();
    const phone = formatPhoneWithCountryCode(stu.noWa);
    if (nama && phone) {
      const npKey = `${nama}::${phone}`;
      const list = namePhoneToStudentKeys.get(npKey) || [];
      list.push(key);
      namePhoneToStudentKeys.set(npKey, list);
    }
    if (nama) {
      const list = nameOnlyToStudentKeys.get(nama) || [];
      list.push(key);
      nameOnlyToStudentKeys.set(nama, list);
    }
  });

  for (const res of results) {
    const stage = normalizeCanonicalExamStage(res.jenisUjian);
    if (!stage) continue;

    const matchedKeys = new Set<string>();
    const token = String(res.tokenAkses || '').trim().toUpperCase();
    if (token && token !== '-') {
      for (const k of tokenToStudentKeys.get(token) || []) matchedKeys.add(k);
    }

    const nama = String(res.namaAnak || '').trim().toUpperCase();
    const phone = formatPhoneWithCountryCode(res.noWa);
    if (matchedKeys.size === 0 && nama && phone) {
      for (const k of namePhoneToStudentKeys.get(`${nama}::${phone}`) || []) matchedKeys.add(k);
    }
    if (matchedKeys.size === 0 && nama) {
      for (const k of nameOnlyToStudentKeys.get(nama) || []) matchedKeys.add(k);
    }

    for (const key of matchedKeys) {
      map.get(key)?.add(stage);
    }
  }

  return map;
}

export function doesStudentMatchExamStageFilter<T extends ContactExportStudentLike>(
  student: T,
  studentIndex: number,
  stageFilter: ContactExamStageFilter,
  completedStagesMap: ReadonlyMap<string, ReadonlySet<string>>
): boolean {
  if (stageFilter === 'ALL') return true;
  const key = student.idSiswa ? `id:${student.idSiswa}` : `idx:${studentIndex}`;
  const stages = completedStagesMap.get(key) || new Set<string>();

  if (stageFilter === 'ANY_EXAM') return stages.size > 0;
  if (stageFilter === 'NOT_YET') return stages.size === 0;
  return stages.has(normalizeCanonicalExamStage(stageFilter));
}

export function filterStudentsByExamStage<T extends ContactExportStudentLike>(
  students: readonly T[],
  results: readonly ContactExportResultLike[],
  stageFilter: ContactExamStageFilter,
  options?: { includeFictitious?: boolean }
): T[] {
  const includeFictitious = options?.includeFictitious !== false;
  const stagesMap = buildStudentCompletedStagesMap(students, results);

  return students.filter((s, idx) => {
    if (!includeFictitious && (s.isFictitious === true || String(s.idSiswa || '').toUpperCase().startsWith('SISWA-'))) {
      return false;
    }
    return doesStudentMatchExamStageFilter(s, idx, stageFilter, stagesMap);
  });
}

export interface ContactExportOutput {
  stageFilter: ContactExamStageFilter;
  matchedStudentsCount: number;
  uniquePhoneCount: number;
  numbers: string[];
  txtContent: string;
}

export function buildContactNumbersTxtExport(
  students: readonly ContactExportStudentLike[],
  results: readonly ContactExportResultLike[],
  stageFilter: ContactExamStageFilter = 'ALL',
  options?: { includeFictitious?: boolean; deduplicate?: boolean }
): ContactExportOutput {
  const filtered = filterStudentsByExamStage(students, results, stageFilter, {
    includeFictitious: options?.includeFictitious !== false,
  });

  const deduplicate = options?.deduplicate !== false;
  const seen = new Set<string>();
  const numbers: string[] = [];

  for (const stu of filtered) {
    const formatted = formatPhoneWithCountryCode(stu.noWa);
    if (!formatted) continue;
    if (deduplicate) {
      if (seen.has(formatted)) continue;
      seen.add(formatted);
    }
    numbers.push(formatted);
  }

  return {
    stageFilter,
    matchedStudentsCount: filtered.length,
    uniquePhoneCount: numbers.length,
    numbers,
    txtContent: numbers.join(','),
  };
}
