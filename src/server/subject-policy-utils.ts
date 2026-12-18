import type { ExamResult, Student } from './cbt-storage';

export type FinalTicketState = 'AKTIF_LUNAS' | 'TERKUNCI';

export const CANONICAL_SUBJECTS = [
  'Bahasa Indonesia',
  'Matematika',
  'IPA',
  'Bahasa Inggris',
] as const;

export const FINAL_TICKET_PRICE_PER_SUBJECT_IDR = 99000;
export const FINAL_TICKET_PRICE_PER_SUBJECT_LABEL = 'Rp 99.000 / siswa / mapel';
export const PUSPRESNAS_DOC_PRICE_PER_SUBJECT_IDR = 199000;
export const PUSPRESNAS_DOC_PRICE_PER_SUBJECT_LABEL = 'Rp 199.000 / siswa / mapel';

export function canonicalizeSubjectKey(rawMapel?: string | null): string {
  const s = String(rawMapel ?? '').trim();
  if (!s) return 'Matematika';
  const low = s.toLowerCase();
  if (low.includes('matematika') || low === 'mtk' || low.includes('math')) {
    return 'Matematika';
  }
  if (low === 'ipa' || low.includes('ipa') || low.includes('sains') || low.includes('science')) {
    return 'IPA';
  }
  if (low.includes('indonesia') || low.includes('b. indo') || low.includes('b.indo')) {
    return 'Bahasa Indonesia';
  }
  if (low.includes('inggris') || low.includes('english') || low.includes('b. ing') || low.includes('b.ing')) {
    return 'Bahasa Inggris';
  }
  if (low === 'ips' || low.includes('ips') || low.includes('sosial')) {
    return 'IPS';
  }
  return s;
}

export function parseStudentSubjects(pilihanMapel?: string | null): string[] {
  const raw = String(pilihanMapel ?? '').trim();
  if (!raw) return ['Matematika'];
  const parts = raw
    .split(/[,;|]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const part of parts) {
    const canon = canonicalizeSubjectKey(part);
    if (!seen.has(canon)) {
      seen.add(canon);
      ordered.push(canon);
    }
  }
  return ordered.length > 0 ? ordered : ['Matematika'];
}

export function getUsedQuotaForSubject(
  student: Pick<Student, 'tokenAkses' | 'namaAnak' | 'pilihanMapel' | 'kuotaTerpakai' | 'kuotaPerMapel'>,
  mapel: string,
  results?: Pick<ExamResult, 'tokenAkses' | 'namaAnak' | 'jenisUjian' | 'mataPelajaran'>[]
): number {
  const targetSubj = canonicalizeSubjectKey(mapel);
  const perMapel = student.kuotaPerMapel;

  if (perMapel && typeof perMapel === 'object') {
    for (const [k, v] of Object.entries(perMapel)) {
      if (canonicalizeSubjectKey(k) === targetSubj) {
        return Math.max(0, Number(v) || 0);
      }
    }
    if (Object.keys(perMapel).length > 0) {
      return 0;
    }
  }

  // Legacy fallback: derive from non-simulation results for this student + subject if provided
  if (Array.isArray(results) && results.length > 0) {
    const stuToken = String(student.tokenAkses || '').trim().toUpperCase();
    const stuName = String(student.namaAnak || '').trim().toUpperCase();
    const matchedCount = results.filter((r) => {
      if (String(r.jenisUjian || '').toLowerCase().includes('simulasi')) return false;
      const rToken = String(r.tokenAkses || '').trim().toUpperCase();
      const rName = String(r.namaAnak || '').trim().toUpperCase();
      const sameStudent =
        (stuToken && stuToken !== '-' && rToken === stuToken) ||
        (stuName && rName === stuName);
      if (!sameStudent) return false;
      return canonicalizeSubjectKey(r.mataPelajaran) === targetSubj;
    }).length;
    if (matchedCount > 0) return matchedCount;
  }

  const subjects = parseStudentSubjects(student.pilihanMapel);
  if (subjects.length === 1 && subjects[0] === targetSubj) {
    return Math.max(0, Number(student.kuotaTerpakai) || 0);
  }
  return 0;
}

export function getQuotaMapForStudent(
  student: Pick<Student, 'tokenAkses' | 'namaAnak' | 'pilihanMapel' | 'kuotaTerpakai' | 'kuotaPerMapel'>,
  results?: Pick<ExamResult, 'tokenAkses' | 'namaAnak' | 'jenisUjian' | 'mataPelajaran'>[]
): Record<string, number> {
  const subjects = parseStudentSubjects(student.pilihanMapel);
  const map: Record<string, number> = {};
  for (const subj of subjects) {
    map[subj] = getUsedQuotaForSubject(student, subj, results);
  }
  if (student.kuotaPerMapel && typeof student.kuotaPerMapel === 'object') {
    for (const [k, v] of Object.entries(student.kuotaPerMapel)) {
      const canon = canonicalizeSubjectKey(k);
      if (!(canon in map)) {
        map[canon] = Math.max(0, Number(v) || 0);
      }
    }
  }
  return map;
}

export function incrementQuotaForSubject(
  student: Student,
  mapel: string,
  results?: Pick<ExamResult, 'tokenAkses' | 'namaAnak' | 'jenisUjian' | 'mataPelajaran'>[]
): Student {
  const targetSubj = canonicalizeSubjectKey(mapel);
  const nextMap = getQuotaMapForStudent(student, results);
  nextMap[targetSubj] = (nextMap[targetSubj] || 0) + 1;
  const totalUsed = Object.values(nextMap).reduce((sum, n) => sum + (Number(n) || 0), 0);
  return {
    ...student,
    kuotaPerMapel: nextMap,
    kuotaTerpakai: totalUsed,
  };
}

export function resetQuotaForStudent(student: Student, mapel?: string): Student {
  const subjects = parseStudentSubjects(student.pilihanMapel);
  if (mapel && mapel.trim()) {
    const targetSubj = canonicalizeSubjectKey(mapel);
    const nextMap = getQuotaMapForStudent(student);
    nextMap[targetSubj] = 0;
    const totalUsed = Object.values(nextMap).reduce((sum, n) => sum + (Number(n) || 0), 0);
    return {
      ...student,
      kuotaPerMapel: nextMap,
      kuotaTerpakai: totalUsed,
    };
  }

  const zeroMap: Record<string, number> = {};
  for (const subj of subjects) {
    zeroMap[subj] = 0;
  }
  if (student.kuotaPerMapel && typeof student.kuotaPerMapel === 'object') {
    for (const k of Object.keys(student.kuotaPerMapel)) {
      zeroMap[canonicalizeSubjectKey(k)] = 0;
    }
  }
  return {
    ...student,
    kuotaPerMapel: zeroMap,
    kuotaTerpakai: 0,
  };
}

export function getFinalTicketStatusForSubject(
  student: Pick<Student, 'statusTiketFinal' | 'pilihanMapel' | 'tiketFinalPerMapel'> | null | undefined,
  mapel?: string | null
): FinalTicketState {
  if (!student) return 'TERKUNCI';
  const perMapel = student.tiketFinalPerMapel;
  const hasPerMapel = Boolean(perMapel && typeof perMapel === 'object' && Object.keys(perMapel).length > 0);

  if (mapel && String(mapel).trim()) {
    const targetSubj = canonicalizeSubjectKey(mapel);
    if (hasPerMapel && perMapel) {
      for (const [k, v] of Object.entries(perMapel)) {
        if (canonicalizeSubjectKey(k) === targetSubj) {
          return v === 'AKTIF_LUNAS' ? 'AKTIF_LUNAS' : 'TERKUNCI';
        }
      }
      return 'TERKUNCI';
    }
    return student.statusTiketFinal === 'AKTIF_LUNAS' ? 'AKTIF_LUNAS' : 'TERKUNCI';
  }

  if (hasPerMapel && perMapel) {
    return Object.values(perMapel).some((v) => v === 'AKTIF_LUNAS')
      ? 'AKTIF_LUNAS'
      : 'TERKUNCI';
  }
  return student.statusTiketFinal === 'AKTIF_LUNAS' ? 'AKTIF_LUNAS' : 'TERKUNCI';
}

export function getFinalTicketMapForStudent(
  student: Pick<Student, 'statusTiketFinal' | 'pilihanMapel' | 'tiketFinalPerMapel'>
): Record<string, FinalTicketState> {
  const subjects = parseStudentSubjects(student.pilihanMapel);
  const map: Record<string, FinalTicketState> = {};
  for (const subj of subjects) {
    map[subj] = getFinalTicketStatusForSubject(student, subj);
  }
  if (student.tiketFinalPerMapel && typeof student.tiketFinalPerMapel === 'object') {
    for (const [k, v] of Object.entries(student.tiketFinalPerMapel)) {
      const canon = canonicalizeSubjectKey(k);
      if (!(canon in map)) {
        map[canon] = v === 'AKTIF_LUNAS' ? 'AKTIF_LUNAS' : 'TERKUNCI';
      }
    }
  }
  return map;
}

export function getPaidFinalSubjects(
  student: Pick<Student, 'statusTiketFinal' | 'pilihanMapel' | 'tiketFinalPerMapel'> | null | undefined
): string[] {
  if (!student) return [];
  const map = getFinalTicketMapForStudent(student);
  return Object.entries(map)
    .filter(([, st]) => st === 'AKTIF_LUNAS')
    .map(([subj]) => subj);
}

export function applyFinalTicketStatusForSubject(
  student: Student,
  nextStatus: FinalTicketState,
  mapel?: string | null
): Student {
  const nextMap = getFinalTicketMapForStudent(student);
  if (mapel && String(mapel).trim()) {
    const targetSubj = canonicalizeSubjectKey(mapel);
    nextMap[targetSubj] = nextStatus;
  } else {
    for (const subj of Object.keys(nextMap)) {
      nextMap[subj] = nextStatus;
    }
  }
  const anyLunas = Object.values(nextMap).some((v) => v === 'AKTIF_LUNAS');
  return {
    ...student,
    tiketFinalPerMapel: nextMap,
    statusTiketFinal: anyLunas ? 'AKTIF_LUNAS' : 'TERKUNCI',
  };
}
