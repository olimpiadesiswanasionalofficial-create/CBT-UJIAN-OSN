import type { ExamResult, Student } from './cbt-storage';
import type { ExternalInfoItem } from './sync-mapper';
import {
  cloneRekapMasterInfoItemsSeed,
  cloneRekapMasterResultsSeed,
  cloneRekapMasterStudentsSeed,
} from './rekap-master-seed';
import {
  ensureStudentPerMapelMaps,
} from './bot-contact-sync-utils';
import { deduplicateStudentsAndRemapResults } from './student-dedup-utils';

function normToken(value: unknown): string {
  return String(value || '').trim().toUpperCase();
}

function buildResultFingerprint(r: Pick<ExamResult, 'tokenAkses' | 'jenisUjian' | 'mataPelajaran' | 'nilaiAkhir' | 'totalBenar' | 'totalSalah'>): string {
  return [
    normToken(r.tokenAkses),
    String(r.jenisUjian || '').trim().toLowerCase(),
    String(r.mataPelajaran || '').trim().toLowerCase(),
    Number(r.nilaiAkhir) || 0,
    Number(r.totalBenar) || 0,
    Number(r.totalSalah) || 0,
  ].join('::');
}

/**
 * Non-destructively merges the authoritative Rekap Master snapshot
 * (deduplicated participants, exam results, and WA contacts/insights/chat history items)
 * into any existing store without losing custom/newly registered students, scores,
 * or notes, while strictly deduplicating duplicate participants and remapping exam tokens.
 */
export function mergeRekapMasterSnapshotNonDestructive(
  existingStudents: Student[],
  existingResults: ExamResult[],
  existingInfoItems: ExternalInfoItem[]
): {
  students: Student[];
  results: ExamResult[];
  infoItems: ExternalInfoItem[];
} {
  const seedStudents = cloneRekapMasterStudentsSeed();
  const seedResults = cloneRekapMasterResultsSeed();
  const seedInfoItems = cloneRekapMasterInfoItemsSeed();

  // 1. Merge students: seed students first (preserving any richer existing fields like alamat/nisn/ticketFinal),
  //    then append any extra non-duplicate existing students.
  const existingByToken = new Map<string, Student>();
  const existingById = new Map<string, Student>();
  for (const s of existingStudents) {
    const tok = normToken(s.tokenAkses);
    if (tok) existingByToken.set(tok, s);
    const id = String(s.idSiswa || '').trim();
    if (id) existingById.set(id, s);
  }

  const mergedStudents: Student[] = [];
  const seenTokens = new Set<string>();
  const seenIds = new Set<string>();

  for (const seed of seedStudents) {
    const tok = normToken(seed.tokenAkses);
    const id = String(seed.idSiswa || '').trim();
    const prev = (tok && existingByToken.get(tok)) || (id && existingById.get(id)) || undefined;

    const merged: Student = ensureStudentPerMapelMaps({
      ...seed,
      alamat: prev?.alamat?.trim() ? prev.alamat : seed.alamat,
      nisn: prev?.nisn?.trim() ? prev.nisn : seed.nisn,
      statusTiketFinal: prev?.statusTiketFinal === 'AKTIF_LUNAS' ? 'AKTIF_LUNAS' : seed.statusTiketFinal,
      tiketFinalPerMapel: prev?.tiketFinalPerMapel
        ? { ...(seed.tiketFinalPerMapel || {}), ...prev.tiketFinalPerMapel }
        : seed.tiketFinalPerMapel,
      predikatJuara: prev?.predikatJuara || seed.predikatJuara,
      predikatJuaraAdmin: prev?.predikatJuaraAdmin || seed.predikatJuaraAdmin,
    });
    mergedStudents.push(merged);
    if (tok) seenTokens.add(tok);
    if (id) seenIds.add(id);
  }

  for (const prev of existingStudents) {
    const tok = normToken(prev.tokenAkses);
    const id = String(prev.idSiswa || '').trim();
    if ((tok && seenTokens.has(tok)) || (id && seenIds.has(id))) {
      continue;
    }
    mergedStudents.push(ensureStudentPerMapelMaps({ ...prev }));
    if (tok) seenTokens.add(tok);
    if (id) seenIds.add(id);
  }

  // 2. Merge results: include all authoritative seed results plus any non-duplicate existing results.
  const mergedResults: ExamResult[] = seedResults.map((r) => ({ ...r }));
  const seedResultIds = new Set(mergedResults.map((r) => String(r.idHasil || '').trim()));
  const seedFingerprints = new Map<string, number>();
  for (const r of mergedResults) {
    const fp = buildResultFingerprint(r);
    seedFingerprints.set(fp, (seedFingerprints.get(fp) || 0) + 1);
  }

  const seenExtraFingerprints = new Map<string, number>();
  for (const prev of existingResults) {
    const id = String(prev.idHasil || '').trim();
    if (id && seedResultIds.has(id)) continue;
    const fp = buildResultFingerprint(prev);
    const seedCount = seedFingerprints.get(fp) || 0;
    const extraSeen = seenExtraFingerprints.get(fp) || 0;
    if (extraSeen < seedCount) {
      seenExtraFingerprints.set(fp, extraSeen + 1);
      continue;
    }
    mergedResults.push({ ...prev });
  }

  // 3. Deduplicate participants, remap result tokens to surviving canonical tokens, and synchronize quotas/profiles
  const deduped = deduplicateStudentsAndRemapResults(mergedStudents, mergedResults);
  const finalStudents = deduped.students;
  const finalResults = deduped.results;

  // 4. Merge ExternalInfoItems (33 formatted contacts + 9 WA CS AI topics + 7 complaint patterns + 215 chat records)
  const infoById = new Map<string, ExternalInfoItem>();
  for (const item of existingInfoItems) {
    if (item && item.id) infoById.set(item.id, { ...item });
  }
  for (const item of seedInfoItems) {
    if (item && item.id) infoById.set(item.id, { ...item });
  }

  return {
    students: finalStudents,
    results: finalResults,
    infoItems: Array.from(infoById.values()),
  };
}
