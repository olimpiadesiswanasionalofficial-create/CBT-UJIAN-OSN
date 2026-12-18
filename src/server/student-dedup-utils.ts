import type { ExamResult, Student } from './cbt-storage';
import {
  ensureStudentPerMapelMaps,
  syncStudentExamUsageFromResults,
} from './bot-contact-sync-utils';
import { normalizeFinalTicketStatus, normalizeStudentRowIndices } from './final-ticket-utils';
import { normalizeIndonesianPhone } from './student-login-and-fictitious-utils';
import { syncResultsWithStudentsAuthoritative } from './student-sync-and-delete-utils';
import {
  canonicalizeSubjectKey,
  parseStudentSubjects,
  type FinalTicketState,
} from './subject-policy-utils';

const PLACEHOLDER_NAMES = new Set([
  '',
  'PESERTA',
  'PESERTA MANUAL WA',
  'ANANDA',
  'PESERTA OSN',
  'SISWA',
  'UNKNOWN',
]);

const GENERIC_GUARDIAN_NAMES = new Set([
  '',
  '-',
  'BUNDA/AYAH',
  'AYAH/BUNDA',
  'WALI PESERTA',
  'WALI',
  'ORANG TUA',
]);

function normToken(value: unknown): string {
  const clean = String(value ?? '').trim().toUpperCase();
  return clean && clean !== '-' ? clean : '';
}

function normId(value: unknown): string {
  return String(value ?? '').trim().toUpperCase();
}

export function normalizeStudentNameForDedup(name: unknown): string {
  let raw = String(name ?? '').trim().toUpperCase();
  if (!raw || raw === '-') return '';
  raw = raw.replace(/\(\s*MANUAL\s+WA\s*\)/gi, ' ');
  raw = raw.replace(/[-–—]?\s*NO\.?\s*WA\s*[:\-]?\s*[+\d\s\-().]+/gi, ' ');
  raw = raw.replace(/\(([^)]*(MATEMATIKA|IPA|SAINS|BAHASA\s+INDONESIA|BAHASA\s+INGGRIS|IPS)[^)]*)\)/gi, ' ');
  raw = raw.replace(/['’`]/g, '');
  raw = raw.replace(/[^A-Z0-9]+/g, ' ');
  return raw.replace(/\s+/g, ' ').trim();
}

export function isPlaceholderStudentName(name: unknown): boolean {
  const norm = normalizeStudentNameForDedup(name);
  return PLACEHOLDER_NAMES.has(norm);
}

export function normalizeSchoolForDedup(school: unknown): string {
  let raw = String(school ?? '').trim().toUpperCase();
  if (!raw || raw === '-') return '';
  raw = raw.replace(/['’`]/g, '');
  raw = raw.replace(/[^A-Z0-9]+/g, ' ');
  return raw.replace(/\s+/g, ' ').trim();
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  let prev = new Array<number>(b.length + 1);
  let curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[b.length];
}

export function areNamesFuzzyDuplicate(normA: string, normB: string): boolean {
  if (!normA || !normB) return false;
  if (normA === normB) return true;

  const wordsA = normA.split(' ').filter(Boolean);
  const wordsB = normB.split(' ').filter(Boolean);
  if (wordsA.length < 3 || wordsA.length !== wordsB.length) {
    return false;
  }

  let diffCount = 0;
  let diffWordA = '';
  let diffWordB = '';
  for (let i = 0; i < wordsA.length; i += 1) {
    if (wordsA[i] !== wordsB[i]) {
      diffCount += 1;
      diffWordA = wordsA[i];
      diffWordB = wordsB[i];
      if (diffCount > 1) return false;
    }
  }

  if (diffCount !== 1) return false;
  if (diffWordA.length < 4 || diffWordB.length < 4) return false;
  return levenshteinDistance(diffWordA, diffWordB) <= 1;
}

export function areSameParticipant(a: Student, b: Student): boolean {
  const tokA = normToken(a.tokenAkses);
  const tokB = normToken(b.tokenAkses);
  if (tokA && tokB && tokA === tokB) {
    return true;
  }

  const idA = normId(a.idSiswa);
  const idB = normId(b.idSiswa);
  if (idA && idB && idA === idB) {
    return true;
  }

  const phoneA = normalizeIndonesianPhone(a.noWa);
  const phoneB = normalizeIndonesianPhone(b.noWa);
  const nameA = normalizeStudentNameForDedup(a.namaAnak);
  const nameB = normalizeStudentNameForDedup(b.namaAnak);
  const schoolA = normalizeSchoolForDedup(a.namaSekolah);
  const schoolB = normalizeSchoolForDedup(b.namaSekolah);

  if (phoneA.length >= 8 && phoneB.length >= 8 && phoneA === phoneB) {
    if (areNamesFuzzyDuplicate(nameA, nameB)) {
      return true;
    }
    if (isPlaceholderStudentName(a.namaAnak) || isPlaceholderStudentName(b.namaAnak)) {
      if (schoolA && schoolB && schoolA === schoolB) {
        return true;
      }
    }
    return false;
  }

  if ((!phoneA || !phoneB) && nameA && nameB && nameA === nameB && schoolA && schoolB && schoolA === schoolB) {
    return true;
  }

  return false;
}

function isDirtyName(rawName: string): boolean {
  const up = String(rawName || '').toUpperCase();
  return up.includes('MANUAL WA') || up.includes('NO. WA') || /\([^)]*MATEMATIKA|IPA|INGGRIS|INDONESIA[^)]*\)/.test(up);
}

function hasAlignedSchoolCategory(student: Student): boolean {
  const sch = normalizeSchoolForDedup(student.namaSekolah);
  const kat = String(student.kategoriKelas || '').toUpperCase();
  if (!sch || !kat) return false;

  const isSdSchool = /\b(SD|SDN|SDI|SDIT|SDS|MI|MIN|MIS|MINU)\b/.test(sch);
  const isSmpSchool = /\b(SMP|SMPN|SMPI|SMPIT|MTS|MTSN)\b/.test(sch);
  const isTkSchool = /\b(TK|TKN|TKM|TKIT|PAUD|RA|KB|SPS|TPQ)\b/.test(sch);

  if (isSdSchool && kat.includes('KATEGORI B')) return true;
  if (isSmpSchool && kat.includes('KATEGORI C')) return true;
  if (isTkSchool && kat.includes('KATEGORI A')) return true;
  return false;
}

function parseTimestampMs(student: Student): number {
  const raw = student.timestampDaftar || student.registeredAt || student.waktuDaftar || '';
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : Number.MAX_SAFE_INTEGER;
}

function scoreCandidate(student: Student, resultCountByToken: Map<string, number>): number {
  let score = 0;
  if (!isPlaceholderStudentName(student.namaAnak)) score += 1000;

  const tok = normToken(student.tokenAkses);
  if (tok && !tok.startsWith('MANWA')) score += 500;
  if (!isDirtyName(student.namaAnak)) score += 200;
  if (hasAlignedSchoolCategory(student)) score += 100;
  if (tok && (resultCountByToken.get(tok) || 0) > 0) score += 40;

  const wali = String(student.namaWali || '').trim().toUpperCase();
  if (!GENERIC_GUARDIAN_NAMES.has(wali)) score += 20;

  const email = String(student.emailWali || '').trim();
  if (email && email !== '-') score += 10;

  return score;
}

function pickCanonicalWinner(
  group: { student: Student; index: number }[],
  resultCountByToken: Map<string, number>
): { student: Student; index: number } {
  if (group.length === 1) return group[0];

  const distinctNonEmptyNames = new Set(
    group
      .map((g) => normalizeStudentNameForDedup(g.student.namaAnak))
      .filter((n) => n && !PLACEHOLDER_NAMES.has(n))
  );
  const hasTypoNameVariant = distinctNonEmptyNames.size > 1;

  const sorted = [...group].sort((a, b) => {
    const scoreDiff =
      scoreCandidate(b.student, resultCountByToken) -
      scoreCandidate(a.student, resultCountByToken);
    if (scoreDiff !== 0) return scoreDiff;

    const tsA = parseTimestampMs(a.student);
    const tsB = parseTimestampMs(b.student);
    if (tsA !== tsB) {
      return hasTypoNameVariant ? tsB - tsA : tsA - tsB;
    }

    const idA = normId(a.student.idSiswa);
    const idB = normId(b.student.idSiswa);
    if (idA !== idB) return idA.localeCompare(idB);

    return a.index - b.index;
  });

  return sorted[0];
}

function pickBestNonEmpty(primary: string | undefined, candidates: (string | undefined)[], rejectGenericGuardian = false): string {
  const isUsable = (val: string | undefined): boolean => {
    const clean = String(val ?? '').trim();
    if (!clean || clean === '-' || clean.toUpperCase() === 'INDONESIA') return false;
    if (rejectGenericGuardian && GENERIC_GUARDIAN_NAMES.has(clean.toUpperCase())) return false;
    return true;
  };
  if (isUsable(primary)) return String(primary).trim();
  for (const cand of candidates) {
    if (isUsable(cand)) return String(cand).trim();
  }
  const fallback = String(primary ?? '').trim();
  if (fallback && fallback !== '-') return fallback;
  for (const cand of candidates) {
    const clean = String(cand ?? '').trim();
    if (clean && clean !== '-') return clean;
  }
  return '';
}

export function mergeDuplicateStudentGroup(
  winner: Student,
  duplicates: Student[]
): Student {
  const all = [winner, ...duplicates];

  // Union subjects preserving winner order first
  const mergedSubjects: string[] = [];
  const seenSubjects = new Set<string>();
  for (const s of all) {
    for (const subj of parseStudentSubjects(s.pilihanMapel)) {
      const canon = canonicalizeSubjectKey(subj);
      if (!seenSubjects.has(canon)) {
        seenSubjects.add(canon);
        mergedSubjects.push(canon);
      }
    }
  }

  // Merge per-subject quotas (take max)
  const kuotaPerMapel: Record<string, number> = {};
  for (const subj of mergedSubjects) {
    kuotaPerMapel[subj] = 0;
  }
  for (const s of all) {
    if (s.kuotaPerMapel && typeof s.kuotaPerMapel === 'object') {
      for (const [k, v] of Object.entries(s.kuotaPerMapel)) {
        const canon = canonicalizeSubjectKey(k);
        kuotaPerMapel[canon] = Math.max(kuotaPerMapel[canon] || 0, Math.max(0, Number(v) || 0));
      }
    }
  }

  // Merge per-subject final ticket status (AKTIF_LUNAS wins)
  const tiketFinalPerMapel: Record<string, FinalTicketState> = {};
  for (const subj of mergedSubjects) {
    tiketFinalPerMapel[subj] = 'TERKUNCI';
  }
  for (const s of all) {
    if (s.tiketFinalPerMapel && typeof s.tiketFinalPerMapel === 'object') {
      for (const [k, v] of Object.entries(s.tiketFinalPerMapel)) {
        const canon = canonicalizeSubjectKey(k);
        if (v === 'AKTIF_LUNAS') {
          tiketFinalPerMapel[canon] = 'AKTIF_LUNAS';
        } else if (!(canon in tiketFinalPerMapel)) {
          tiketFinalPerMapel[canon] = 'TERKUNCI';
        }
      }
    } else if (s.statusTiketFinal === 'AKTIF_LUNAS') {
      for (const subj of parseStudentSubjects(s.pilihanMapel)) {
        tiketFinalPerMapel[canonicalizeSubjectKey(subj)] = 'AKTIF_LUNAS';
      }
    }
  }

  const anyLunas =
    Object.values(tiketFinalPerMapel).some((v) => v === 'AKTIF_LUNAS') ||
    all.some((s) => s.statusTiketFinal === 'AKTIF_LUNAS');

  const others = duplicates;
  const emailWali = pickBestNonEmpty(winner.emailWali, others.map((o) => o.emailWali));
  const namaWali =
    pickBestNonEmpty(winner.namaWali, others.map((o) => o.namaWali), true) ||
    winner.namaWali ||
    'BUNDA/AYAH';
  const noWa = pickBestNonEmpty(winner.noWa, others.map((o) => o.noWa)) || winner.noWa;
  const alamat = pickBestNonEmpty(winner.alamat, others.map((o) => o.alamat)) || winner.alamat || '-';
  const kota = pickBestNonEmpty(winner.kota, others.map((o) => o.kota)) || winner.kota || 'INDONESIA';
  const nisn = pickBestNonEmpty(winner.nisn, others.map((o) => o.nisn));
  const predikatJuaraAdmin = pickBestNonEmpty(
    winner.predikatJuaraAdmin,
    others.map((o) => o.predikatJuaraAdmin)
  );
  const predikatJuara = pickBestNonEmpty(
    winner.predikatJuara,
    others.map((o) => o.predikatJuara)
  );
  const catatanKontak = pickBestNonEmpty(
    winner.catatanKontak,
    others.map((o) => o.catatanKontak)
  );

  const batasKuota = Math.max(2, ...all.map((s) => Number(s.batasKuota) || 2));
  const kuotaTerpakai = Object.values(kuotaPerMapel).reduce((sum, n) => sum + (Number(n) || 0), 0);

  return ensureStudentPerMapelMaps({
    ...winner,
    emailWali,
    namaWali,
    noWa,
    alamat,
    kota,
    ...(nisn ? { nisn } : {}),
    pilihanMapel: mergedSubjects.join(', '),
    kuotaPerMapel,
    kuotaTerpakai,
    batasKuota,
    tiketFinalPerMapel,
    statusTiketFinal: anyLunas ? 'AKTIF_LUNAS' : 'TERKUNCI',
    ...(predikatJuaraAdmin ? { predikatJuaraAdmin } : {}),
    ...(predikatJuara ? { predikatJuara } : {}),
    ...(catatanKontak ? { catatanKontak } : {}),
  });
}

export function deduplicateStudentsAndRemapResults(
  students: Student[],
  results: ExamResult[]
): {
  students: Student[];
  results: ExamResult[];
  removedCount: number;
  tokenRemap: Record<string, string>;
} {
  const n = students.length;
  if (n === 0) {
    return {
      students: [],
      results: [...results],
      removedCount: 0,
      tokenRemap: {},
    };
  }

  // Count results per normalized token for winner scoring
  const resultCountByToken = new Map<string, number>();
  for (const r of results) {
    const tok = normToken(r.tokenAkses);
    if (tok) {
      resultCountByToken.set(tok, (resultCountByToken.get(tok) || 0) + 1);
    }
  }

  // Union-Find connected components via areSameParticipant
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    let cur = x;
    while (parent[cur] !== cur) {
      parent[cur] = parent[parent[cur]];
      cur = parent[cur];
    }
    return cur;
  };
  const union = (x: number, y: number): void => {
    const rx = find(x);
    const ry = find(y);
    if (rx !== ry) {
      if (rx < ry) parent[ry] = rx;
      else parent[rx] = ry;
    }
  };

  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      if (areSameParticipant(students[i], students[j])) {
        union(i, j);
      }
    }
  }

  const groupsByRoot = new Map<number, { student: Student; index: number }[]>();
  for (let i = 0; i < n; i += 1) {
    const root = find(i);
    const list = groupsByRoot.get(root);
    if (list) list.push({ student: students[i], index: i });
    else groupsByRoot.set(root, [{ student: students[i], index: i }]);
  }

  const tokenRemap: Record<string, string> = {};
  const mergedEntries: { student: Student; orderIndex: number }[] = [];

  for (const group of groupsByRoot.values()) {
    const winnerEntry = pickCanonicalWinner(group, resultCountByToken);
    const duplicates = group
      .filter((item) => item.index !== winnerEntry.index)
      .map((item) => item.student);

    const mergedStudent =
      duplicates.length > 0
        ? mergeDuplicateStudentGroup(winnerEntry.student, duplicates)
        : ensureStudentPerMapelMaps({ ...winnerEntry.student });

    const canonicalToken = String(mergedStudent.tokenAkses || '').trim();
    const canonicalTokNorm = normToken(canonicalToken);

    for (const dup of duplicates) {
      const dupTokNorm = normToken(dup.tokenAkses);
      if (dupTokNorm && canonicalTokNorm && dupTokNorm !== canonicalTokNorm) {
        tokenRemap[dupTokNorm] = canonicalToken;
      }
    }

    mergedEntries.push({
      student: mergedStudent,
      orderIndex: Math.min(...group.map((g) => g.index)),
    });
  }

  mergedEntries.sort((a, b) => a.orderIndex - b.orderIndex);
  const dedupedStudents = mergedEntries.map((e) => e.student);

  // Remap exam result tokens to surviving canonical tokens
  const remappedResults = results.map((r) => {
    const rTok = normToken(r.tokenAkses);
    const mappedToken = rTok ? tokenRemap[rTok] : undefined;
    if (mappedToken && mappedToken !== r.tokenAkses) {
      return { ...r, tokenAkses: mappedToken };
    }
    return { ...r };
  });

  const usageSynced = syncStudentExamUsageFromResults(dedupedStudents, remappedResults);
  const finalStudents = normalizeStudentRowIndices(usageSynced.students);
  const finalResults = syncResultsWithStudentsAuthoritative(usageSynced.results, finalStudents);

  return {
    students: finalStudents,
    results: finalResults,
    removedCount: Math.max(0, students.length - finalStudents.length),
    tokenRemap,
  };
}

export interface EditableResultPatch {
  rowIndex?: number;
  idHasil?: string;
  namaAnak?: string;
  namaSekolah?: string;
  kota?: string;
  kategoriKelas?: string;
  jenisUjian?: string;
  mataPelajaran?: string;
  nilaiAkhir?: number | string;
  totalBenar?: number | string;
  totalSalah?: number | string;
  waktuDetik?: number | string;
  pelanggaranTab?: number | string;
  predikatJuaraAdmin?: string;
  predikatJuara?: string;
  statusTiketFinal?: string;
}

export interface EditableResultStudentSyncPatch {
  namaAnak?: string;
  namaSekolah?: string;
  kota?: string;
  kategoriKelas?: string;
  predikatJuaraAdmin?: string;
  statusTiketFinal?: FinalTicketState;
  mataPelajaranForTicket?: string;
}

export function applyEditableResultPatch(
  existing: ExamResult,
  patch: EditableResultPatch
):
  | { ok: true; updated: ExamResult; studentPatch: EditableResultStudentSyncPatch }
  | { ok: false; message: string } {
  const parseNumericField = (
    rawValue: number | string | undefined,
    fallback: number,
    label: string,
    min: number,
    max?: number
  ): { ok: true; value: number } | { ok: false; message: string } => {
    if (rawValue === undefined || rawValue === null || rawValue === '') {
      return { ok: true, value: fallback };
    }
    const num = Number(rawValue);
    if (!Number.isFinite(num)) {
      return { ok: false, message: `${label} harus berupa angka yang valid.` };
    }
    if (num < min || (max !== undefined && num > max)) {
      return {
        ok: false,
        message:
          max !== undefined
            ? `${label} harus berada di rentang ${min} hingga ${max}.`
            : `${label} tidak boleh kurang dari ${min}.`,
      };
    }
    return { ok: true, value: Math.round(num) };
  };

  const nilaiRes = parseNumericField(patch.nilaiAkhir, existing.nilaiAkhir, 'Nilai Akhir', 0, 100);
  if (!nilaiRes.ok) return nilaiRes;

  const benarRes = parseNumericField(patch.totalBenar, existing.totalBenar, 'Total Benar', 0, 20);
  if (!benarRes.ok) return benarRes;

  const salahRes = parseNumericField(patch.totalSalah, existing.totalSalah, 'Total Salah', 0, 20);
  if (!salahRes.ok) return salahRes;

  const waktuRes = parseNumericField(patch.waktuDetik, existing.waktuDetik, 'Waktu Pengerjaan (detik)', 0);
  if (!waktuRes.ok) return waktuRes;

  const tabRes = parseNumericField(patch.pelanggaranTab, existing.pelanggaranTab, 'Pelanggaran Tab', 0);
  if (!tabRes.ok) return tabRes;

  const studentPatch: EditableResultStudentSyncPatch = {};
  const updated: ExamResult = {
    ...existing,
    nilaiAkhir: nilaiRes.value,
    totalBenar: benarRes.value,
    totalSalah: salahRes.value,
    waktuDetik: waktuRes.value,
    pelanggaranTab: tabRes.value,
  };

  if (patch.namaAnak !== undefined) {
    const clean = String(patch.namaAnak).trim();
    if (!clean) {
      return { ok: false, message: 'Nama peserta tidak boleh kosong.' };
    }
    updated.namaAnak = clean;
    studentPatch.namaAnak = clean;
  }

  if (patch.namaSekolah !== undefined) {
    const clean = String(patch.namaSekolah).trim();
    if (!clean) {
      return { ok: false, message: 'Nama sekolah tidak boleh kosong.' };
    }
    updated.namaSekolah = clean;
    studentPatch.namaSekolah = clean;
  }

  if (patch.kota !== undefined) {
    const clean = String(patch.kota).trim() || 'INDONESIA';
    updated.kota = clean;
    studentPatch.kota = clean;
  }

  if (patch.kategoriKelas !== undefined) {
    const clean = String(patch.kategoriKelas).trim();
    if (!clean) {
      return { ok: false, message: 'Kategori kelas tidak boleh kosong.' };
    }
    updated.kategoriKelas = clean;
    studentPatch.kategoriKelas = clean;
  }

  if (patch.jenisUjian !== undefined) {
    const clean = String(patch.jenisUjian).trim();
    if (!clean) {
      return { ok: false, message: 'Babak ujian tidak boleh kosong.' };
    }
    updated.jenisUjian = clean;
  }

  if (patch.mataPelajaran !== undefined) {
    const clean = String(patch.mataPelajaran).trim();
    if (!clean) {
      return { ok: false, message: 'Mata pelajaran tidak boleh kosong.' };
    }
    updated.mataPelajaran = clean;
  }

  const rawAward =
    patch.predikatJuaraAdmin !== undefined ? patch.predikatJuaraAdmin : patch.predikatJuara;
  if (rawAward !== undefined) {
    const cleanAward = String(rawAward).trim();
    updated.predikatJuaraAdmin = cleanAward;
    updated.predikatJuara = cleanAward;
    studentPatch.predikatJuaraAdmin = cleanAward;
  }

  if (patch.statusTiketFinal !== undefined && String(patch.statusTiketFinal).trim() !== '') {
    const rawTicket = String(patch.statusTiketFinal).trim().toUpperCase();
    if (rawTicket !== 'AKTIF_LUNAS' && rawTicket !== 'TERKUNCI') {
      return {
        ok: false,
        message: 'Status tiket final harus AKTIF_LUNAS atau TERKUNCI.',
      };
    }
    const normalizedTicket = normalizeFinalTicketStatus(rawTicket, 'TERKUNCI');
    updated.statusTiketFinal = normalizedTicket;
    studentPatch.statusTiketFinal = normalizedTicket;
    studentPatch.mataPelajaranForTicket = updated.mataPelajaran;
  }

  return { ok: true, updated, studentPatch };
}
