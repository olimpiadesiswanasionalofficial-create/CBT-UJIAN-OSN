import type { ExamResult, Student } from './cbt-storage';
import { normalizeIndonesianPhone } from './student-login-and-fictitious-utils';
import {
  applyFinalTicketStatusForSubject,
  canonicalizeSubjectKey,
  getFinalTicketStatusForSubject,
} from './subject-policy-utils';

export type FinalTicketStatus = 'AKTIF_LUNAS' | 'TERKUNCI';

export type StudentTargetInput =
  | number
  | string
  | {
      idSiswa?: string;
      idPeserta?: string;
      tokenAkses?: string;
      token?: string;
      rowIndex?: number;
      noWa?: string;
      nomorWa?: string;
      namaAnak?: string;
      namaSiswa?: string;
    };

export function normalizeFinalTicketStatus(rawStatus: unknown, fallback: FinalTicketStatus = 'TERKUNCI'): FinalTicketStatus {
  if (typeof rawStatus === 'boolean') {
    return rawStatus ? 'AKTIF_LUNAS' : 'TERKUNCI';
  }
  const s = String(rawStatus ?? '').trim().toUpperCase();
  if (!s) return fallback;
  if (
    s === 'AKTIF_LUNAS' ||
    s === 'LUNAS' ||
    s === 'AKTIF' ||
    s === 'PAID' ||
    s === 'UNLOCK' ||
    s === 'UNLOCKED' ||
    s === 'BUKA' ||
    s === 'OPEN' ||
    s === 'TRUE' ||
    s.includes('AKTIF_LUNAS') ||
    (s.includes('LUNAS') && !s.includes('BELUM') && !s.includes('TIDAK'))
  ) {
    return 'AKTIF_LUNAS';
  }
  if (
    s === 'TERKUNCI' ||
    s === 'KUNCI' ||
    s === 'LOCK' ||
    s === 'LOCKED' ||
    s === 'CLOSED' ||
    s === 'BELUM_LUNAS' ||
    s === 'BELUM' ||
    s === 'UNPAID' ||
    s === 'PENDING' ||
    s === 'FALSE' ||
    s.includes('TERKUNCI') ||
    s.includes('BELUM LUNAS')
  ) {
    return 'TERKUNCI';
  }
  return fallback;
}

export function resolveExternalFinalTicketStatus(item: Record<string, unknown>): FinalTicketStatus | undefined {
  if (typeof item['ticketFinalLunas'] === 'boolean') {
    return item['ticketFinalLunas'] ? 'AKTIF_LUNAS' : 'TERKUNCI';
  }
  if (typeof item['ticketFinalPaid'] === 'boolean') {
    return item['ticketFinalPaid'] ? 'AKTIF_LUNAS' : 'TERKUNCI';
  }

  const explicitFields = [
    item['statusTiketFinal'],
    item['finalTicketStatus'],
    item['statusPembayaranTicketFinal'],
    item['statusPembayaran'],
    item['ticketAction'],
    item['action'],
  ];

  for (const field of explicitFields) {
    if (field === undefined || field === null) continue;
    const raw = String(field).trim();
    if (!raw) continue;
    const upper = raw.toUpperCase();
    if (
      upper === 'TERKUNCI' ||
      upper === 'KUNCI' ||
      upper === 'LOCK' ||
      upper === 'LOCKED' ||
      upper === 'BELUM_LUNAS' ||
      upper === 'UNPAID' ||
      upper.includes('TERKUNCI') ||
      upper.includes('BELUM') ||
      upper.includes('KUNCI') ||
      upper === 'FALSE'
    ) {
      return 'TERKUNCI';
    }
    if (
      upper === 'AKTIF_LUNAS' ||
      upper === 'LUNAS' ||
      upper === 'PAID' ||
      upper === 'UNLOCK' ||
      upper === 'UNLOCKED' ||
      upper === 'BUKA' ||
      upper === 'AKTIF' ||
      upper === 'TRUE' ||
      (upper.includes('LUNAS') && !upper.includes('BELUM') && !upper.includes('TIDAK'))
    ) {
      return 'AKTIF_LUNAS';
    }
  }

  const regStatus = String(item['statusPendaftaran'] ?? '').trim().toUpperCase();
  if (regStatus) {
    if (regStatus.includes('TERKUNCI') || regStatus.includes('BELUM LUNAS')) {
      return 'TERKUNCI';
    }
    if (regStatus.includes('LUNAS') && !regStatus.includes('BELUM') && !regStatus.includes('TIDAK')) {
      return 'AKTIF_LUNAS';
    }
  }

  return undefined;
}

export function normalizeStudentRowIndices(students: Student[]): Student[] {
  const usedRowIndices = new Set<number>();
  let nextRowIndex = 2;

  return students.map((student, idx) => {
    const cleanToken = String(student.tokenAkses || '').trim().toUpperCase();
    const cleanId = String(student.idSiswa || '').trim() || `STU-${idx + 1}`;
    const cleanStatus: FinalTicketStatus =
      student.statusTiketFinal === 'AKTIF_LUNAS' ? 'AKTIF_LUNAS' : 'TERKUNCI';

    let assignedRow = Number(student.rowIndex);
    if (!Number.isInteger(assignedRow) || assignedRow < 2 || usedRowIndices.has(assignedRow)) {
      while (usedRowIndices.has(nextRowIndex)) {
        nextRowIndex++;
      }
      assignedRow = nextRowIndex;
    }
    usedRowIndices.add(assignedRow);
    if (assignedRow >= nextRowIndex) {
      nextRowIndex = assignedRow + 1;
    }

    return {
      ...student,
      idSiswa: cleanId,
      tokenAkses: cleanToken,
      statusTiketFinal: cleanStatus,
      rowIndex: assignedRow,
    };
  });
}

export function findStudentIndexByTarget(students: Student[], target: StudentTargetInput): number {
  if (target === null || target === undefined) return -1;

  if (typeof target === 'object') {
    const id = String(target.idSiswa || target.idPeserta || '').trim();
    const token = String(target.tokenAkses || target.token || '').trim().toUpperCase();
    const phone = normalizeIndonesianPhone(target.noWa || target.nomorWa || '');
    const name = String(target.namaAnak || target.namaSiswa || '').trim().toLowerCase();
    const hasRow = target.rowIndex !== undefined && target.rowIndex !== null && Number(target.rowIndex) > 0;
    const rowNum = hasRow ? Number(target.rowIndex) : NaN;

    if (id) {
      const idx = students.findIndex((s) => String(s.idSiswa || '').trim() === id);
      if (idx >= 0) return idx;
    }
    if (token && token !== '-') {
      const idx = students.findIndex((s) => String(s.tokenAkses || '').trim().toUpperCase() === token);
      if (idx >= 0) return idx;
    }
    if (name && phone) {
      const idx = students.findIndex(
        (s) =>
          String(s.namaAnak || '').trim().toLowerCase() === name &&
          normalizeIndonesianPhone(s.noWa) === phone
      );
      if (idx >= 0) return idx;
    }
    if (!Number.isNaN(rowNum)) {
      const idx = students.findIndex((s) => Number(s.rowIndex) === rowNum);
      if (idx >= 0) return idx;
    }
    return -1;
  }

  if (typeof target === 'number') {
    if (!Number.isFinite(target) || target <= 0) return -1;
    return students.findIndex((s) => Number(s.rowIndex) === Number(target));
  }

  const rawStr = String(target).trim();
  if (!rawStr) return -1;
  const upper = rawStr.toUpperCase();

  const byId = students.findIndex((s) => String(s.idSiswa || '').trim() === rawStr);
  if (byId >= 0) return byId;

  if (upper !== '-') {
    const byToken = students.findIndex((s) => String(s.tokenAkses || '').trim().toUpperCase() === upper);
    if (byToken >= 0) return byToken;
  }

  if (/^\d+$/.test(rawStr)) {
    const num = Number(rawStr);
    const byRow = students.findIndex((s) => Number(s.rowIndex) === num);
    if (byRow >= 0) return byRow;
  }

  return -1;
}

export function syncResultsFinalTicketStatus(results: ExamResult[], students: Student[]): ExamResult[] {
  const byToken = new Map<string, Student>();
  const byNamePhone = new Map<string, Student>();

  for (const s of students) {
    const tokenKey = String(s.tokenAkses || '').trim().toUpperCase();
    if (tokenKey && tokenKey !== '-') {
      byToken.set(tokenKey, s);
    }
    const nameKey = String(s.namaAnak || '').trim().toLowerCase();
    const phoneKey = normalizeIndonesianPhone(s.noWa);
    if (nameKey && phoneKey) {
      byNamePhone.set(`${nameKey}::${phoneKey}`, s);
    }
  }

  return results.map((r) => {
    const tokenKey = String(r.tokenAkses || '').trim().toUpperCase();
    let matchedStudent = tokenKey && tokenKey !== '-' ? byToken.get(tokenKey) : undefined;
    if (!matchedStudent) {
      const nameKey = String(r.namaAnak || '').trim().toLowerCase();
      const phoneKey = normalizeIndonesianPhone(r.noWa || '');
      if (nameKey && phoneKey) {
        matchedStudent = byNamePhone.get(`${nameKey}::${phoneKey}`);
      }
    }
    if (!matchedStudent) {
      return r;
    }
    const liveStatus = getFinalTicketStatusForSubject(matchedStudent, r.mataPelajaran);
    if (r.statusTiketFinal === liveStatus) {
      return r;
    }
    return {
      ...r,
      statusTiketFinal: liveStatus,
    };
  });
}

export function applyManualFinalTicketToggle(
  students: Student[],
  results: ExamResult[],
  target: StudentTargetInput,
  explicitStatus?: unknown,
  mataPelajaran?: string
): {
  ok: boolean;
  students: Student[];
  results: ExamResult[];
  updatedStudent?: Student;
  previousStatus?: FinalTicketStatus;
  newStatus?: FinalTicketStatus;
  mataPelajaran?: string;
  message: string;
} {
  const normalizedStudents = normalizeStudentRowIndices(students);
  const idx = findStudentIndexByTarget(normalizedStudents, target);
  if (idx < 0) {
    return {
      ok: false,
      students: normalizedStudents,
      results,
      message: 'Peserta tidak ditemukan di database.',
    };
  }

  const current = normalizedStudents[idx];
  const cleanMapel = mataPelajaran && String(mataPelajaran).trim()
    ? canonicalizeSubjectKey(mataPelajaran)
    : undefined;
  const previousStatus: FinalTicketStatus = cleanMapel
    ? getFinalTicketStatusForSubject(current, cleanMapel)
    : current.statusTiketFinal === 'AKTIF_LUNAS'
      ? 'AKTIF_LUNAS'
      : 'TERKUNCI';
  const nextStatus: FinalTicketStatus =
    explicitStatus !== undefined && explicitStatus !== null && String(explicitStatus).trim() !== ''
      ? normalizeFinalTicketStatus(explicitStatus, previousStatus)
      : previousStatus === 'AKTIF_LUNAS'
        ? 'TERKUNCI'
        : 'AKTIF_LUNAS';

  const updatedStudent: Student = applyFinalTicketStatusForSubject(current, nextStatus, cleanMapel);

  const nextStudents = normalizedStudents.map((s, i) => (i === idx ? updatedStudent : s));
  const nextResults = syncResultsFinalTicketStatus(results, nextStudents);

  return {
    ok: true,
    students: nextStudents,
    results: nextResults,
    updatedStudent,
    previousStatus,
    newStatus: nextStatus,
    ...(cleanMapel ? { mataPelajaran: cleanMapel } : {}),
    message: cleanMapel
      ? `Status Tiket Babak Final (${cleanMapel}) untuk ${updatedStudent.namaAnak} diubah menjadi ${nextStatus}!`
      : `Status Tiket Babak Final (semua mapel) untuk ${updatedStudent.namaAnak} diubah menjadi ${nextStatus}!`,
  };
}

export function applyBulkFinalTicketUpdate(
  students: Student[],
  results: ExamResult[],
  targetList: 'ALL' | StudentTargetInput[],
  statusVal: unknown
): {
  ok: boolean;
  students: Student[];
  results: ExamResult[];
  newStatus: FinalTicketStatus;
  matchedCount: number;
  changedCount: number;
  unmatchedCount: number;
  matchedTokens: string[];
  matchedIds: string[];
  message: string;
} {
  const normalizedStudents = normalizeStudentRowIndices(students);
  const cleanStatus = normalizeFinalTicketStatus(statusVal, 'TERKUNCI');

  const matchedIndices = new Set<number>();
  let unmatchedCount = 0;

  if (targetList === 'ALL') {
    for (let i = 0; i < normalizedStudents.length; i++) {
      matchedIndices.add(i);
    }
  } else if (Array.isArray(targetList)) {
    for (const item of targetList) {
      const idx = findStudentIndexByTarget(normalizedStudents, item);
      if (idx >= 0) {
        matchedIndices.add(idx);
      } else {
        unmatchedCount++;
      }
    }
  }

  if (matchedIndices.size === 0) {
    return {
      ok: false,
      students: normalizedStudents,
      results,
      newStatus: cleanStatus,
      matchedCount: 0,
      changedCount: 0,
      unmatchedCount,
      matchedTokens: [],
      matchedIds: [],
      message: 'Tidak ada peserta terpilih yang cocok ditemukan di database.',
    };
  }

  let changedCount = 0;
  const matchedTokens: string[] = [];
  const matchedIds: string[] = [];

  const nextStudents = normalizedStudents.map((s, i) => {
    if (!matchedIndices.has(i)) return s;
    matchedTokens.push(s.tokenAkses);
    matchedIds.push(s.idSiswa);
    const updated = applyFinalTicketStatusForSubject(s, cleanStatus);
    if (s.statusTiketFinal !== updated.statusTiketFinal || JSON.stringify(s.tiketFinalPerMapel) !== JSON.stringify(updated.tiketFinalPerMapel)) {
      changedCount++;
    }
    return updated;
  });

  const nextResults = syncResultsFinalTicketStatus(results, nextStudents);

  return {
    ok: true,
    students: nextStudents,
    results: nextResults,
    newStatus: cleanStatus,
    matchedCount: matchedIndices.size,
    changedCount,
    unmatchedCount,
    matchedTokens,
    matchedIds,
    message: `Berhasil mengubah ${matchedIndices.size} peserta menjadi ${cleanStatus}!`,
  };
}
