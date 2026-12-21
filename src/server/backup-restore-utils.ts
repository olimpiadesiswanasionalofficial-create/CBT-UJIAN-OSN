import {
  getFinalTicketMapForStudent,
  getQuotaMapForStudent,
  parseStudentSubjects,
} from './subject-policy-utils';

export const BACKUP_APP_ID = 'CBT_OLIMPIADE_SISWA_NASIONAL';
export const BACKUP_SCHEMA_VERSION = '2026.5.0';

export interface FullBackupPayload {
  app: string;
  version: string;
  schemaVersion: string;
  timestamp: string;
  officialBankVersion?: string;
  studentRosterVersion?: string;
  totalQuestions: number;
  totalStudents: number;
  totalResults: number;
  config: Record<string, any>;
  questions: any[];
  students: any[];
  results: any[];
  deletedStudentKeys: string[];
  externalInfoItems: any[];
  externalSyncSettings?: Record<string, any>;
  wipedAt?: string | null;
}

export interface BackupValidationSummary {
  app: string;
  version: string;
  timestamp: string;
  totalQuestions: number;
  totalStudents: number;
  totalResults: number;
  hasConfig: boolean;
  hasQuestions: boolean;
  hasStudents: boolean;
  hasResults: boolean;
  hasDeletedStudentKeys: boolean;
  hasExternalInfoItems: boolean;
  hasExternalSyncSettings: boolean;
}

export interface NormalizedRestoreData {
  config?: Record<string, any>;
  questions?: any[];
  students?: any[];
  results?: any[];
  deletedStudentKeys?: string[];
  externalInfoItems?: any[];
  externalSyncSettings?: Record<string, any>;
  officialBankVersion?: string;
  studentRosterVersion?: string;
  wipedAt?: string | null;
}

export type BackupValidationResult =
  | {
      ok: true;
      summary: BackupValidationSummary;
      normalized: NormalizedRestoreData;
    }
  | {
      ok: false;
      code: 'CORRUPT_UNDEFINED' | 'INVALID_JSON' | 'INVALID_STRUCTURE' | 'INVALID_SECTION';
      message: string;
    };

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function stripDangerousKeys<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripDangerousKeys(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (DANGEROUS_KEYS.has(k)) continue;
      out[k] = stripDangerousKeys(v);
    }
    return out as T;
  }
  return value;
}

function redactSyncSecrets(settings: unknown): Record<string, any> | undefined {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return undefined;
  const clean = stripDangerousKeys(settings as Record<string, any>);
  if ('syncToken' in clean) clean['syncToken'] = '';
  if ('webhookToken' in clean) clean['webhookToken'] = '';
  if (clean['puspresnas'] && typeof clean['puspresnas'] === 'object') {
    if ('syncToken' in clean['puspresnas']) clean['puspresnas']['syncToken'] = '';
    if ('webhookToken' in clean['puspresnas']) clean['puspresnas']['webhookToken'] = '';
  }
  return clean;
}

export function buildFullBackupPayload(input: {
  config: Record<string, any>;
  questions: any[];
  students: any[];
  results: any[];
  deletedStudentKeys?: string[];
  externalInfoItems?: any[];
  externalSyncSettings?: Record<string, any>;
  officialBankVersion?: string;
  studentRosterVersion?: string;
  wipedAt?: string | null;
  timestamp?: string;
}): FullBackupPayload {
  const safeConfig = stripDangerousKeys({ ...(input.config || {}), GEMINI_API_KEY: '' });
  const questions = Array.isArray(input.questions) ? stripDangerousKeys(input.questions) : [];
  const students = Array.isArray(input.students) ? stripDangerousKeys(input.students) : [];
  const results = Array.isArray(input.results) ? stripDangerousKeys(input.results) : [];
  const deletedStudentKeys = Array.isArray(input.deletedStudentKeys)
    ? input.deletedStudentKeys.map((k) => String(k || '').trim()).filter(Boolean)
    : [];
  const externalInfoItems = Array.isArray(input.externalInfoItems)
    ? stripDangerousKeys(input.externalInfoItems)
    : [];

  const payload: FullBackupPayload = {
    app: BACKUP_APP_ID,
    version: BACKUP_SCHEMA_VERSION,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    timestamp: input.timestamp || new Date().toISOString(),
    officialBankVersion: input.officialBankVersion,
    studentRosterVersion: input.studentRosterVersion,
    totalQuestions: questions.length,
    totalStudents: students.length,
    totalResults: results.length,
    config: safeConfig,
    questions,
    students,
    results,
    deletedStudentKeys,
    externalInfoItems,
    externalSyncSettings: redactSyncSecrets(input.externalSyncSettings),
  };

  if (input.wipedAt !== undefined) {
    payload.wipedAt = input.wipedAt === null ? null : String(input.wipedAt).trim() || null;
  }

  return payload;
}

export function normalizeRestoredStudentRecord(raw: any, results?: any[]): any {
  const stu = stripDangerousKeys(raw || {});
  const subjects = parseStudentSubjects(stu.pilihanMapel);
  const quotaMap = getQuotaMapForStudent(stu, results);
  const ticketMap = getFinalTicketMapForStudent(stu);

  const normalizedQuotaPerMapel: Record<string, number> = {};
  const normalizedTiketPerMapel: Record<string, 'AKTIF_LUNAS' | 'TERKUNCI'> = {};

  const targetSubjects = subjects.length > 0 ? subjects : Object.keys(quotaMap);
  for (const subj of targetSubjects) {
    normalizedQuotaPerMapel[subj] = Number.isFinite(Number(quotaMap[subj]))
      ? Math.max(0, Math.floor(Number(quotaMap[subj])))
      : 0;
    normalizedTiketPerMapel[subj] =
      ticketMap[subj] === 'AKTIF_LUNAS' ? 'AKTIF_LUNAS' : 'TERKUNCI';
  }

  const anyPaid =
    Object.values(normalizedTiketPerMapel).some((v) => v === 'AKTIF_LUNAS') ||
    String(stu.statusTiketFinal || '').trim().toUpperCase() === 'AKTIF_LUNAS';

  const maxQuotaUsed = Math.max(
    0,
    ...Object.values(normalizedQuotaPerMapel),
    Number.isFinite(Number(stu.kuotaTerpakai)) ? Math.max(0, Math.floor(Number(stu.kuotaTerpakai))) : 0
  );

  return {
    ...stu,
    nisn: typeof stu.nisn === 'string' ? stu.nisn.trim() : '',
    kuotaTerpakai: maxQuotaUsed,
    kuotaPerMapel: normalizedQuotaPerMapel,
    tiketFinalPerMapel: normalizedTiketPerMapel,
    statusTiketFinal: anyPaid ? 'AKTIF_LUNAS' : 'TERKUNCI',
  };
}

const ENVELOPE_METADATA_KEYS = [
  'app',
  'version',
  'schemaVersion',
  'timestamp',
  'savedAt',
  'officialBankVersion',
  'studentRosterVersion',
  'deletedStudentKeys',
  'externalInfoItems',
  'externalSyncSettings',
  'wipedAt',
] as const;

function isPlainObject(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hasBackupPayloadKeys(obj: Record<string, any>): boolean {
  return (
    'students' in obj ||
    'questions' in obj ||
    'results' in obj ||
    'config' in obj ||
    'wipedAt' in obj ||
    'backup' in obj ||
    'data' in obj
  );
}

function unwrapBackupEnvelope(obj: Record<string, any>): Record<string, any> {
  let current: Record<string, any> = obj;
  for (let depth = 0; depth < 5; depth++) {
    const next = isPlainObject(current['backup'])
      ? (current['backup'] as Record<string, any>)
      : isPlainObject(current['data']) && hasBackupPayloadKeys(current['data'] as Record<string, any>)
        ? (current['data'] as Record<string, any>)
        : null;
    if (!next) break;

    const merged: Record<string, any> = { ...next };
    for (const key of ENVELOPE_METADATA_KEYS) {
      if (
        (!(key in merged) || merged[key] === undefined) &&
        key in current &&
        current[key] !== undefined
      ) {
        merged[key] = current[key];
      }
    }
    current = merged;
  }
  return current;
}

export function parseAndValidateBackupPayload(rawInput: unknown): BackupValidationResult {
  let parsed: unknown = rawInput;

  if (typeof rawInput === 'string') {
    const trimmed = rawInput.replace(/^\uFEFF/, '').trim();
    if (!trimmed || trimmed === 'undefined' || trimmed === 'null') {
      return {
        ok: false,
        code: 'CORRUPT_UNDEFINED',
        message:
          'File backup rusak atau kosong (berisi teks "undefined"/kosong dari bug ekspor lama) sehingga tidak berisi data database yang dapat dipulihkan. Silakan gunakan file backup JSON yang valid.',
      };
    }
    try {
      parsed = JSON.parse(trimmed);
    } catch (err: any) {
      return {
        ok: false,
        code: 'INVALID_JSON',
        message: `Format JSON file backup tidak valid: ${err?.message || 'gagal membaca JSON'}.`,
      };
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      code: 'INVALID_STRUCTURE',
      message: 'Struktur file backup tidak valid! File harus berupa objek JSON cadangan Database CBT.',
    };
  }

  const sanitizedTop = stripDangerousKeys(parsed as Record<string, any>);
  const candidate = unwrapBackupEnvelope(sanitizedTop);

  const hasConfig =
    'config' in candidate &&
    candidate['config'] !== null &&
    typeof candidate['config'] === 'object' &&
    !Array.isArray(candidate['config']);
  const hasQuestions = 'questions' in candidate;
  const hasStudents = 'students' in candidate;
  const hasResults = 'results' in candidate;
  const hasDeletedStudentKeys = 'deletedStudentKeys' in candidate;
  const hasExternalInfoItems = 'externalInfoItems' in candidate;
  const hasExternalSyncSettings =
    'externalSyncSettings' in candidate &&
    candidate['externalSyncSettings'] !== null &&
    typeof candidate['externalSyncSettings'] === 'object' &&
    !Array.isArray(candidate['externalSyncSettings']);

  if (!hasConfig && !hasQuestions && !hasStudents && !hasResults) {
    return {
      ok: false,
      code: 'INVALID_STRUCTURE',
      message:
        'File JSON tidak mengandung bagian database CBT (students, results, questions, atau config). Pastikan Anda memilih file Full Backup CBT OSN resmi.',
    };
  }

  if (hasQuestions && !Array.isArray(candidate['questions'])) {
    return {
      ok: false,
      code: 'INVALID_SECTION',
      message: 'Bagian "questions" pada file backup rusak (harus berupa daftar/array soal).',
    };
  }
  if (hasStudents && !Array.isArray(candidate['students'])) {
    return {
      ok: false,
      code: 'INVALID_SECTION',
      message: 'Bagian "students" pada file backup rusak (harus berupa daftar/array peserta).',
    };
  }
  if (hasResults && !Array.isArray(candidate['results'])) {
    return {
      ok: false,
      code: 'INVALID_SECTION',
      message: 'Bagian "results" pada file backup rusak (harus berupa daftar/array hasil ujian).',
    };
  }

  const normalizedQuestions = hasQuestions
    ? (candidate['questions'] as any[]).filter((q) => q && typeof q === 'object' && !Array.isArray(q))
    : undefined;

  const normalizedResults = hasResults
    ? (candidate['results'] as any[]).filter((r) => r && typeof r === 'object' && !Array.isArray(r))
    : undefined;

  const normalizedStudents = hasStudents
    ? (candidate['students'] as any[])
        .filter((s) => s && typeof s === 'object' && !Array.isArray(s))
        .map((s) => normalizeRestoredStudentRecord(s, normalizedResults))
    : undefined;

  const normalizedDeletedKeys =
    hasDeletedStudentKeys && Array.isArray(candidate['deletedStudentKeys'])
      ? (candidate['deletedStudentKeys'] as unknown[])
          .map((k) => String(k || '').trim())
          .filter(Boolean)
      : undefined;

  const normalizedExternalInfoItems =
    hasExternalInfoItems && Array.isArray(candidate['externalInfoItems'])
      ? (candidate['externalInfoItems'] as any[]).filter(
          (item) => item && typeof item === 'object' && !Array.isArray(item)
        )
      : undefined;

  const normalizedConfig = hasConfig
    ? { ...(candidate['config'] as Record<string, any>) }
    : undefined;
  if (normalizedConfig && 'GEMINI_API_KEY' in normalizedConfig && !String(normalizedConfig['GEMINI_API_KEY'] || '').trim()) {
    delete normalizedConfig['GEMINI_API_KEY'];
  }

  const summary: BackupValidationSummary = {
    app: String(candidate['app'] || sanitizedTop['app'] || BACKUP_APP_ID),
    version: String(
      candidate['schemaVersion'] ||
        candidate['version'] ||
        sanitizedTop['version'] ||
        'Legacy Backup'
    ),
    timestamp: String(
      candidate['timestamp'] ||
        candidate['savedAt'] ||
        sanitizedTop['timestamp'] ||
        '-'
    ),
    totalQuestions: normalizedQuestions ? normalizedQuestions.length : 0,
    totalStudents: normalizedStudents ? normalizedStudents.length : 0,
    totalResults: normalizedResults ? normalizedResults.length : 0,
    hasConfig,
    hasQuestions,
    hasStudents,
    hasResults,
    hasDeletedStudentKeys: normalizedDeletedKeys !== undefined,
    hasExternalInfoItems: normalizedExternalInfoItems !== undefined,
    hasExternalSyncSettings,
  };

  return {
    ok: true,
    summary,
    normalized: {
      config: normalizedConfig,
      questions: normalizedQuestions,
      students: normalizedStudents,
      results: normalizedResults,
      deletedStudentKeys: normalizedDeletedKeys,
      externalInfoItems: normalizedExternalInfoItems,
      externalSyncSettings: hasExternalSyncSettings
        ? (candidate['externalSyncSettings'] as Record<string, any>)
        : undefined,
      officialBankVersion:
        typeof candidate['officialBankVersion'] === 'string' && candidate['officialBankVersion'].trim()
          ? candidate['officialBankVersion'].trim()
          : undefined,
      studentRosterVersion:
        typeof candidate['studentRosterVersion'] === 'string' && candidate['studentRosterVersion'].trim()
          ? candidate['studentRosterVersion'].trim()
          : undefined,
      wipedAt:
        'wipedAt' in candidate
          ? candidate['wipedAt'] === null
            ? null
            : typeof candidate['wipedAt'] === 'string' && candidate['wipedAt'].trim()
              ? candidate['wipedAt'].trim()
              : undefined
          : undefined,
    },
  };
}
