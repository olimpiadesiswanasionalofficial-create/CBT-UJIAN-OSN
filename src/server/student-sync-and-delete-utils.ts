import type { ExamResult, Student } from './cbt-storage';
import {
  findStudentIndexByTarget,
  normalizeFinalTicketStatus,
  normalizeStudentRowIndices,
  type StudentTargetInput,
} from './final-ticket-utils';
import { normalizeIndonesianPhone } from './student-login-and-fictitious-utils';
import { getFinalTicketStatusForSubject } from './subject-policy-utils';

/**
 * Official 5 registered participants imported verbatim from
 * `Database_Peserta_OSN_5_Siswa (1).pdf`.
 * Embedded directly into the server bundle so published deployments
 * always retain these 5 participants even on cold-start containers.
 */
export const OFFICIAL_PDF_STUDENTS_SEED: Student[] = [
  {
    idSiswa: 'STU-PDF-001',
    timestampDaftar: '2026-12-08T17:56:42+07:00',
    registeredAt: '2026-12-08T17:56:42+07:00',
    waktuDaftar: '2026-12-08T17:56:42+07:00',
    emailWali: '',
    namaWali: 'SILVI',
    noWa: '6281331204921',
    namaAnak: 'FELICIA AMIRAH LASHIRA ISHAK',
    namaSekolah: 'SD INSAN NURUL FIKRI',
    alamat: 'Griya jambu asri blok C 1 no 9 RT 02 RW 05 desa ragajaya kecamatan Bojong gede Bogor',
    kota: 'DEPOK',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    pilihanMapel: 'Bahasa Inggris',
    tokenAkses: 'OSN-JML4NJ',
    kuotaTerpakai: 0,
    batasKuota: 2,
    statusTiketFinal: 'TERKUNCI',
    rowIndex: 2,
  },
  {
    idSiswa: 'STU-PDF-002',
    timestampDaftar: '2026-12-08T12:11:10+07:00',
    registeredAt: '2026-12-08T12:11:10+07:00',
    waktuDaftar: '2026-12-08T12:11:10+07:00',
    emailWali: '',
    namaWali: 'TARI PUTRI ANGGRAENI',
    noWa: '6285377338105',
    namaAnak: 'ESHAL OLIVIA NUGROHO',
    namaSekolah: 'Tk Budi Utomo',
    alamat: 'Jln Taman Nasional WayKambas, Kecamatan Labuhan Ratu, Kabupaten Lampung Timur, Lampung',
    kota: 'LAMPUNG',
    kategoriKelas: 'KATEGORI A (PAUD/TK)',
    pilihanMapel: 'Matematika',
    tokenAkses: 'OSN-BDW2MH',
    kuotaTerpakai: 0,
    batasKuota: 2,
    statusTiketFinal: 'TERKUNCI',
    rowIndex: 3,
  },
  {
    idSiswa: 'STU-PDF-003',
    timestampDaftar: '2026-12-08T07:23:34+07:00',
    registeredAt: '2026-12-08T07:23:34+07:00',
    waktuDaftar: '2026-12-08T07:23:34+07:00',
    emailWali: '',
    namaWali: 'CYNTHIA LARASATI',
    noWa: '628218161600',
    namaAnak: 'DASTAN YAQUDDUSU AL ANWAR',
    namaSekolah: 'SMP NEGERI 4 Bandar Lampung',
    alamat: 'Jl baru perum griya pinang hijau blok b4 Kel. Pinang jaya kec. Kemiling Bandar lampung 35158',
    kota: 'BANDAR LAMPUNG',
    kategoriKelas: 'KATEGORI C (SMP/MTs)',
    pilihanMapel: 'Bahasa Inggris',
    tokenAkses: 'OSN-DJVPFK',
    kuotaTerpakai: 0,
    batasKuota: 2,
    statusTiketFinal: 'TERKUNCI',
    rowIndex: 4,
  },
  {
    idSiswa: 'STU-PDF-004',
    timestampDaftar: '2026-12-07T21:32:21+07:00',
    registeredAt: '2026-12-07T21:32:21+07:00',
    waktuDaftar: '2026-12-07T21:32:21+07:00',
    emailWali: '',
    namaWali: 'ASTUTIK',
    noWa: '6285855887914',
    namaAnak: 'AISYAH NADIA PUTRI',
    namaSekolah: 'SMP putri IHBS',
    alamat: 'Jl amd 45 rt 06 rw 03 no 1A cilangkap, cipayung, jakarta timur',
    kota: 'DEPOK',
    kategoriKelas: 'KATEGORI C (SMP/MTs)',
    pilihanMapel: 'Bahasa Indonesia, Matematika',
    tokenAkses: 'OSN-6BEJ8M',
    kuotaTerpakai: 0,
    batasKuota: 2,
    statusTiketFinal: 'TERKUNCI',
    rowIndex: 5,
  },
  {
    idSiswa: 'STU-PDF-005',
    timestampDaftar: '2026-12-07T18:32:25+07:00',
    registeredAt: '2026-12-07T18:32:25+07:00',
    waktuDaftar: '2026-12-07T18:32:25+07:00',
    emailWali: '',
    namaWali: 'SUSIYANTI',
    noWa: '6281578390832',
    namaAnak: 'MEDINA ZAHWA AULIA',
    namaSekolah: 'Smpn 18 tegal',
    alamat: 'Tegal, jawa tengah, margadana',
    kota: 'KOTA TEGAL',
    kategoriKelas: 'KATEGORI C (SMP/MTs)',
    pilihanMapel: 'Bahasa Indonesia',
    tokenAkses: 'OSN-FZZCE8',
    kuotaTerpakai: 0,
    batasKuota: 2,
    statusTiketFinal: 'TERKUNCI',
    rowIndex: 6,
  },
];

export function cloneOfficialPdfStudentsSeed(): Student[] {
  return OFFICIAL_PDF_STUDENTS_SEED.map((s) => ({ ...s }));
}

function normToken(token: unknown): string {
  const clean = String(token ?? '').trim().toUpperCase();
  return clean && clean !== '-' ? clean : '';
}

function normName(name: unknown): string {
  return String(name ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function doesResultBelongToStudent(result: ExamResult, student: Student): boolean {
  const sTok = normToken(student.tokenAkses);
  const rTok = normToken(result.tokenAkses);
  if (sTok && rTok && sTok === rTok) return true;

  const sName = normName(student.namaAnak);
  const rName = normName(result.namaAnak);
  if (!sName || !rName || sName !== rName) return false;

  const sPhone = normalizeIndonesianPhone(student.noWa);
  const rPhone = normalizeIndonesianPhone(result.noWa || '');
  if (sPhone && rPhone) {
    return sPhone === rPhone;
  }

  // Fallback match when result omitted phone and token is missing/dash
  if (!rTok && !rPhone) {
    const sSchool = normName(student.namaSekolah);
    const rSchool = normName(result.namaSekolah);
    return Boolean(sSchool && rSchool && sSchool === rSchool);
  }
  return false;
}

export function normalizeResultRowIndicesAuthoritative(results: ExamResult[]): ExamResult[] {
  const used = new Set<number>();
  let nextRow = 2;
  return results.map((r) => {
    const idx = Number(r.rowIndex);
    let assigned = idx;
    if (!Number.isInteger(assigned) || assigned < 2 || used.has(assigned)) {
      while (used.has(nextRow)) {
        nextRow += 1;
      }
      assigned = nextRow;
    }
    used.add(assigned);
    if (assigned >= nextRow) {
      nextRow = assigned + 1;
    }
    if (r.rowIndex === assigned) return r;
    return { ...r, rowIndex: assigned };
  });
}

/**
 * Authoritatively synchronizes ExamResult records with the live registered Student records
 * so Rekapitulasi Nilai and Data Pendaftaran Siswa never drift out of sync.
 */
export function syncResultsWithStudentsAuthoritative(
  results: ExamResult[],
  students: Student[],
  options?: { pruneOrphanResults?: boolean }
): ExamResult[] {
  const normalizedStudents = normalizeStudentRowIndices(students);
  const byToken = new Map<string, Student>();
  const byNamePhone = new Map<string, Student>();

  for (const s of normalizedStudents) {
    const tok = normToken(s.tokenAkses);
    if (tok) byToken.set(tok, s);
    const nameKey = normName(s.namaAnak);
    const phoneKey = normalizeIndonesianPhone(s.noWa);
    if (nameKey && phoneKey) {
      byNamePhone.set(`${nameKey}::${phoneKey}`, s);
    }
  }

  const synced: ExamResult[] = [];
  for (const r of results) {
    const rTok = normToken(r.tokenAkses);
    let stu = rTok ? byToken.get(rTok) : undefined;
    if (!stu) {
      const rName = normName(r.namaAnak);
      const rPhone = normalizeIndonesianPhone(r.noWa || '');
      if (rName && rPhone) {
        stu = byNamePhone.get(`${rName}::${rPhone}`);
      }
    }

    if (!stu) {
      if (options?.pruneOrphanResults) {
        continue;
      }
      synced.push(r);
      continue;
    }

    const liveStatus = normalizeFinalTicketStatus(
      getFinalTicketStatusForSubject(stu, r.mataPelajaran),
      'TERKUNCI'
    );
    const liveAward = String(stu.predikatJuaraAdmin || stu.predikatJuara || '').trim();
    const nextResult: ExamResult = {
      ...r,
      tokenAkses: stu.tokenAkses || r.tokenAkses,
      namaAnak: stu.namaAnak || r.namaAnak,
      namaSekolah: stu.namaSekolah || r.namaSekolah,
      kota: stu.kota || r.kota || 'INDONESIA',
      namaWali: stu.namaWali || r.namaWali,
      noWa: stu.noWa || r.noWa,
      kategoriKelas: stu.kategoriKelas || r.kategoriKelas,
      ...(stu.nisn || r.nisn ? { nisn: stu.nisn || r.nisn } : {}),
      statusTiketFinal: liveStatus,
      ...(liveAward
        ? { predikatJuara: liveAward, predikatJuaraAdmin: liveAward }
        : { predikatJuara: '', predikatJuaraAdmin: '' }),
    };
    synced.push(nextResult);
  }

  return normalizeResultRowIndicesAuthoritative(synced);
}

/**
 * Deletes a single student reliably using rich target fields (idSiswa, tokenAkses, namaAnak+noWa, rowIndex)
 * and cascades deletion to all associated exam results.
 */
export function deleteSingleStudentAuthoritative(
  students: Student[],
  results: ExamResult[],
  target: StudentTargetInput
): {
  ok: boolean;
  students: Student[];
  results: ExamResult[];
  removedStudent?: Student;
  removedResultsCount: number;
  message: string;
} {
  const normalizedStudents = normalizeStudentRowIndices(students);
  const idx = findStudentIndexByTarget(normalizedStudents, target);

  if (idx < 0) {
    return {
      ok: false,
      students: normalizedStudents,
      results: syncResultsWithStudentsAuthoritative(results, normalizedStudents),
      removedResultsCount: 0,
      message: 'Data peserta tidak ditemukan di database.',
    };
  }

  const removedStudent = normalizedStudents[idx];
  const nextStudents = normalizeStudentRowIndices(
    normalizedStudents.filter((_, i) => i !== idx)
  );
  const nextResultsRaw = results.filter((r) => !doesResultBelongToStudent(r, removedStudent));
  const removedResultsCount = results.length - nextResultsRaw.length;
  const nextResults = syncResultsWithStudentsAuthoritative(nextResultsRaw, nextStudents);

  return {
    ok: true,
    students: nextStudents,
    results: nextResults,
    removedStudent,
    removedResultsCount,
    message: `Data peserta ${removedStudent.namaAnak} (${removedStudent.tokenAkses}) beserta ${removedResultsCount} riwayat ujiannya berhasil dihapus permanen.`,
  };
}

/**
 * Deletes multiple students reliably using rich targets or string IDs/tokens,
 * cascading deletion to all associated exam results and re-normalizing indices.
 */
export function deleteStudentsBulkAuthoritative(
  students: Student[],
  results: ExamResult[],
  targets: StudentTargetInput[]
): {
  ok: boolean;
  students: Student[];
  results: ExamResult[];
  removedStudents: Student[];
  deletedCount: number;
  removedResultsCount: number;
  message: string;
} {
  const normalizedStudents = normalizeStudentRowIndices(students);
  if (!Array.isArray(targets) || targets.length === 0) {
    return {
      ok: false,
      students: normalizedStudents,
      results: syncResultsWithStudentsAuthoritative(results, normalizedStudents),
      removedStudents: [],
      deletedCount: 0,
      removedResultsCount: 0,
      message: 'Daftar peserta yang akan dihapus kosong.',
    };
  }

  const matchedIndices = new Set<number>();
  for (const target of targets) {
    const idx = findStudentIndexByTarget(normalizedStudents, target);
    if (idx >= 0) matchedIndices.add(idx);
  }

  if (matchedIndices.size === 0) {
    return {
      ok: false,
      students: normalizedStudents,
      results: syncResultsWithStudentsAuthoritative(results, normalizedStudents),
      removedStudents: [],
      deletedCount: 0,
      removedResultsCount: 0,
      message: 'Tidak ada data peserta yang cocok untuk dihapus.',
    };
  }

  const removedStudents: Student[] = [];
  const remainingStudents: Student[] = [];
  normalizedStudents.forEach((s, i) => {
    if (matchedIndices.has(i)) {
      removedStudents.push(s);
    } else {
      remainingStudents.push(s);
    }
  });

  const nextStudents = normalizeStudentRowIndices(remainingStudents);
  const nextResultsRaw = results.filter(
    (r) => !removedStudents.some((stu) => doesResultBelongToStudent(r, stu))
  );
  const removedResultsCount = results.length - nextResultsRaw.length;
  const nextResults = syncResultsWithStudentsAuthoritative(nextResultsRaw, nextStudents);

  return {
    ok: true,
    students: nextStudents,
    results: nextResults,
    removedStudents,
    deletedCount: removedStudents.length,
    removedResultsCount,
    message: `Berhasil menghapus ${removedStudents.length} data peserta beserta ${removedResultsCount} riwayat ujiannya secara permanen.`,
  };
}

/**
 * Filters out manually deleted students/results from incoming external sync payloads
 * so stale external sync pushes/pulls never resurrect manually deleted students.
 */
export function filterIncomingAgainstDeletedTombstones<T extends Record<string, unknown>>(
  items: T[],
  deletedKeys: Set<string>
): T[] {
  if (!deletedKeys || deletedKeys.size === 0) return items;
  return items.filter((item) => {
    const tok = normToken(item['tokenAkses'] || item['token']);
    const id = String(item['idSiswa'] || item['idPeserta'] || '').trim();
    if (tok && deletedKeys.has(`TOK:${tok}`)) return false;
    if (id && deletedKeys.has(`ID:${id}`)) return false;
    return true;
  });
}

export function buildTombstoneKeysForStudent(student: Pick<Student, 'idSiswa' | 'tokenAkses'>): string[] {
  const keys: string[] = [];
  const tok = normToken(student.tokenAkses);
  const id = String(student.idSiswa || '').trim();
  if (tok) keys.push(`TOK:${tok}`);
  if (id) keys.push(`ID:${id}`);
  return keys;
}
