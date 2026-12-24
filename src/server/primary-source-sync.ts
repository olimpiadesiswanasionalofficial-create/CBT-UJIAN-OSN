import crypto from 'node:crypto';
import type { ExamResult, Student } from './cbt-storage';

export const DEFAULT_PRIMARY_CBT_ORIGIN = 'https://ujiancbt.ai.studio';

export interface PrimaryExportPayload {
  status?: string;
  exportedAt?: string;
  students?: unknown;
  participants?: unknown;
  results?: unknown;
}

export interface PrimarySyncPolicyInput {
  env: Record<string, string | undefined>;
  requestHost?: string | null;
  primaryOrigin?: string;
}

export function resolvePrimaryCbtOrigin(env: Record<string, string | undefined> = process.env): string {
  const raw = String(env['PRIMARY_CBT_ORIGIN'] || DEFAULT_PRIMARY_CBT_ORIGIN).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return DEFAULT_PRIMARY_CBT_ORIGIN;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_PRIMARY_CBT_ORIGIN;
  }
}

function getHostname(urlOrHost?: string | null): string {
  const raw = String(urlOrHost || '').trim().toLowerCase();
  if (!raw) return '';
  if (raw.includes('://')) {
    try {
      return new URL(raw).hostname.toLowerCase();
    } catch {
      return '';
    }
  }
  return raw.split(':')[0].trim().toLowerCase();
}

/**
 * Determines whether this runtime should pull authoritative students & results
 * from https://ujiancbt.ai.studio (read-only mirror mode).
 *
 * CRITICAL: Returns FALSE in published production (e.g. ujiancbt.ai.studio itself
 * or non-ais-dev Cloud Run services) so publishing never triggers self-sync loops
 * or overwrites live participant/exam writes.
 */
export function shouldPullFromPrimarySource(input: PrimarySyncPolicyInput): boolean {
  const { env, requestHost } = input;
  if (env['NODE_TEST_CONTEXT']) return false;

  const flag = String(env['PRIMARY_CBT_SYNC_ENABLED'] || '').trim().toLowerCase();
  if (flag === 'false' || flag === '0' || flag === 'off') return false;

  const primaryOrigin = input.primaryOrigin || resolvePrimaryCbtOrigin(env);
  const primaryHost = getHostname(primaryOrigin);
  const reqHost = getHostname(requestHost);
  const appUrlHost = getHostname(env['APP_URL']);

  // Never self-sync when running on the authoritative primary host itself
  if (primaryHost && (reqHost === primaryHost || appUrlHost === primaryHost)) {
    return false;
  }

  if (flag === 'true' || flag === '1' || flag === 'on') {
    return true;
  }

  const kService = String(env['K_SERVICE'] || '').toLowerCase();
  const isDevCloudRun =
    kService.startsWith('ais-dev-') ||
    appUrlHost.startsWith('ais-dev-') ||
    appUrlHost === 'localhost' ||
    appUrlHost === '127.0.0.1';

  if (isDevCloudRun) return true;

  if (String(env['NODE_ENV'] || '').toLowerCase() === 'development') {
    return true;
  }

  // Published production environment: keep its own live database authoritative
  return false;
}

const normTok = (v: unknown): string => String(v || '').toUpperCase().replace(/\s+/g, '').trim();

function pickNonEmpty(...values: unknown[]): string {
  for (const v of values) {
    const s = String(v ?? '').trim();
    if (s && s !== '-') return s;
  }
  return '';
}

export function computeRosterResultsFingerprint(students: Student[], results: ExamResult[]): string {
  const stSummary = students
    .map(s => ({
      id: String(s.idSiswa || ''),
      tok: normTok(s.tokenAkses),
      n: String(s.namaAnak || ''),
      nisn: String(s.nisn || ''),
      kt: Number(s.kuotaTerpakai || 0),
      tf: String(s.statusTiketFinal || ''),
      p: String(s.pilihanMapel || ''),
      pj: String(s.predikatJuaraAdmin || s.predikatJuara || ''),
    }))
    .sort((a, b) => a.tok.localeCompare(b.tok) || a.id.localeCompare(b.id));

  const resSummary = results
    .map(r => ({
      id: String(r.idHasil || ''),
      tok: normTok(r.tokenAkses),
      ts: String(r.timestamp || ''),
      j: String(r.jenisUjian || ''),
      m: String(r.mataPelajaran || ''),
      sc: Number(r.nilaiAkhir ?? 0),
      b: Number(r.totalBenar ?? 0),
      s: Number(r.totalSalah ?? 0),
      nisn: String(r.nisn || ''),
      tf: String(r.statusTiketFinal || ''),
      pj: String(r.predikatJuaraAdmin || r.predikatJuara || ''),
    }))
    .sort((a, b) => a.id.localeCompare(b.id));

  return crypto
    .createHash('sha256')
    .update(JSON.stringify({ stSummary, resSummary }))
    .digest('hex');
}

export interface MergePrimaryResult {
  ok: boolean;
  reason?: string;
  students: Student[];
  results: ExamResult[];
  changed: boolean;
  fingerprint: string;
}

/**
 * Replaces local students & results with the authoritative primary snapshot from
 * https://ujiancbt.ai.studio while preserving local-only supplementary fields
 * omitted by the export feed (e.g. waktuDetik, detailJawabanJson) on matching idHasil.
 */
export function mergeAuthoritativePrimaryPayload(
  payload: PrimaryExportPayload,
  localStudents: Student[],
  localResults: ExamResult[]
): MergePrimaryResult {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, reason: 'Invalid payload object', students: localStudents, results: localResults, changed: false, fingerprint: '' };
  }
  if (!Array.isArray(payload.students) || payload.students.length === 0) {
    return { ok: false, reason: 'Primary export has no students; refusing to overwrite local store', students: localStudents, results: localResults, changed: false, fingerprint: '' };
  }
  if (!Array.isArray(payload.results)) {
    return { ok: false, reason: 'Primary export results field is not an array', students: localStudents, results: localResults, changed: false, fingerprint: '' };
  }

  const participantsArr = Array.isArray(payload.participants)
    ? (payload.participants as Record<string, unknown>[])
    : [];
  const participantByTok = new Map<string, Record<string, unknown>>();
  const participantById = new Map<string, Record<string, unknown>>();
  for (const p of participantsArr) {
    if (!p || typeof p !== 'object') continue;
    const tk = normTok(p['tokenAkses']);
    const id = String(p['idPeserta'] || '').trim();
    if (tk) participantByTok.set(tk, p);
    if (id) participantById.set(id, p);
  }

  const localStudentByTok = new Map<string, Student>();
  for (const ls of localStudents) {
    const tk = normTok(ls.tokenAkses);
    if (tk) localStudentByTok.set(tk, ls);
  }

  const localResultById = new Map<string, ExamResult>();
  for (const lr of localResults) {
    const id = String(lr.idHasil || '').trim();
    if (id) localResultById.set(id, lr);
  }

  const mergedStudents: Student[] = (payload.students as Student[]).map((raw, idx) => {
    const tk = normTok(raw.tokenAkses);
    const part = participantByTok.get(tk) || participantById.get(String(raw.idSiswa || '').trim());
    const localSt = localStudentByTok.get(tk);
    const nisn = pickNonEmpty(raw.nisn, part?.['nisn'], localSt?.nisn);
    const waktuDaftar = pickNonEmpty(
      (raw as unknown as Record<string, unknown>)['waktuDaftar'],
      (raw as unknown as Record<string, unknown>)['registeredAt'],
      raw.timestampDaftar,
      localSt?.timestampDaftar
    );
    const sumberDaftar = (pickNonEmpty(raw.sumberDaftar, part?.['sumberDaftar'], localSt?.sumberDaftar) || 'CBT_PORTAL') as Student['sumberDaftar'];
    return {
      ...raw,
      nisn,
      sumberDaftar,
      registeredAt: waktuDaftar || raw.timestampDaftar,
      waktuDaftar: waktuDaftar || raw.timestampDaftar,
      catatanKontak: pickNonEmpty(raw.catatanKontak, localSt?.catatanKontak) || undefined,
      rowIndex: idx + 1,
    };
  });

  const mergedStudentByTok = new Map<string, Student>();
  for (const s of mergedStudents) {
    const tk = normTok(s.tokenAkses);
    if (tk) mergedStudentByTok.set(tk, s);
  }

  const mergedResults: ExamResult[] = (payload.results as (ExamResult & { detailJawabanJson?: string })[])
    .map((raw) => {
      const id = String(raw.idHasil || '').trim();
      const localRes = id ? localResultById.get(id) : undefined;
      const st = mergedStudentByTok.get(normTok(raw.tokenAkses));
      const waktuDetik =
        typeof raw.waktuDetik === 'number' && Number.isFinite(raw.waktuDetik) && raw.waktuDetik > 0
          ? raw.waktuDetik
          : (typeof localRes?.waktuDetik === 'number' && Number.isFinite(localRes.waktuDetik) ? localRes.waktuDetik : 0);
      const nisn = pickNonEmpty(raw.nisn, st?.nisn, localRes?.nisn);
      const detailJawabanJson =
        typeof raw.detailJawabanJson === 'string' && raw.detailJawabanJson
          ? raw.detailJawabanJson
          : String((localRes as unknown as Record<string, unknown> | undefined)?.['detailJawabanJson'] || '');
      return {
        ...raw,
        waktuDetik,
        nisn,
        detailJawabanJson,
      };
    });

  // Sort consistently (nilaiAkhir desc, timestamp asc) and reindex
  mergedResults.sort((a, b) => {
    const diff = Number(b.nilaiAkhir || 0) - Number(a.nilaiAkhir || 0);
    if (diff !== 0) return diff;
    return String(a.timestamp || '').localeCompare(String(b.timestamp || ''));
  });
  mergedResults.forEach((r, idx) => { r.rowIndex = idx + 1; });

  const prevFp = computeRosterResultsFingerprint(localStudents, localResults);
  const nextFp = computeRosterResultsFingerprint(mergedStudents, mergedResults);

  return {
    ok: true,
    students: mergedStudents,
    results: mergedResults,
    changed: prevFp !== nextFp,
    fingerprint: nextFp,
  };
}
