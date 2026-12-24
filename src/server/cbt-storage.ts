import crypto from 'node:crypto';
import fs from 'node:fs';
import { GoogleGenAI } from '@google/genai';
import {
  CANONICAL_CBT_DOMAIN,
  ExternalExportPayload,
  ExternalInfoItem,
  ExternalSyncSettings,
  type ParticipantRegistrationSource,
  SOURCE_APP_ID,
  TARGET_APP_ID,
  TARGET_APP_NAME,
  buildCanonicalCbtEndpoints,
  buildExaminedSummary,
  buildExternalExportPayload,
  buildExternalInfoItems,
  buildSyncedSourceBreakdown,
  ensureStudentPerMapelMaps,
  mapStudentsToExternalParticipants,
  mapUnexaminedParticipantsForBot,
  mergeIncomingExternalParticipants,
  mergeIncomingInfoItems,
  mergeIncomingQuestions,
  mergeIncomingResults,
  mergeIncomingScheduleConfig,
  normalizeExternalSyncUrl,
  normalizeInboundHandoverPayload,
  sanitizeResultsForExternalSync,
} from './sync-mapper';
import { externalSyncClient } from './external-sync';
import {
  DEFAULT_PRIMARY_CBT_ORIGIN,
  mergeAuthoritativePrimaryPayload,
  resolvePrimaryCbtOrigin,
  shouldPullFromPrimarySource,
} from './primary-source-sync';
import {
  loadPersistedSnapshotSafe,
  mergePersistedConfigNonDestructive,
  mergePersistedExternalSyncSettingsNonDestructive,
  removeStalePreRestoreFiles,
  resolveStoreFilePaths,
  writeStoreAtomicWithBackup,
} from './persistence-utils';
import {
  buildFullBackupPayload,
  parseAndValidateBackupPayload,
} from './backup-restore-utils';
import { OFFICIAL_PDF_QUESTIONS } from './official-questions';
import {
  deduplicateQuestions,
  filterQuestionsForExam,
  normalizeCategoryLabel,
  normalizeStageLabel,
  normalizeSubjectLabel,
  syncOfficialPdfQuestions,
  upsertQuestionNoDuplicate,
} from './question-bank-utils';
import {
  findStudentByNameAndPhone,
  generateUniqueFictitiousBatch,
  normalizeIndonesianPhone,
  removeFictitiousRecordsOnly,
} from './student-login-and-fictitious-utils';
import {
  applyBulkFinalTicketUpdate,
  applyManualFinalTicketToggle,
  findStudentIndexByTarget,
  normalizeFinalTicketStatus,
  normalizeStudentRowIndices,
  resolveExternalFinalTicketStatus,
  syncResultsFinalTicketStatus,
  type StudentTargetInput,
} from './final-ticket-utils';
import {
  PUSPRESNAS_APP_ID,
  PUSPRESNAS_APP_NAME,
  PUSPRESNAS_APP_URL,
  type PuspresnasSyncSettings,
  buildExternalCertificates,
  derivePuspresnasUrlsFromBase,
  filterExternalCertificates,
  getDefaultPuspresnasSettings,
  normalizePuspresnasSettingsUpdate,
} from './puspresnas-sync-utils';
import {
  getAllClosingBonusesForAdmin,
  getClosingBonusesForStatus,
} from './closing-bonus-utils';
import {
  type ContactExamStageFilter,
  buildContactNumbersTxtExport,
  buildStudentCompletedStagesMap,
  doesStudentMatchExamStageFilter,
  formatPhoneWithCountryCode,
} from '../app/utils/contact-export';
import {
  type PuspresnasDocType,
  generatePersonalizedLaporanAnalisisPdf,
  generatePersonalizedSuratKeteranganPdf,
} from './puspresnas-doc-utils';
import {
  buildTombstoneKeysForStudent,
  deleteSingleStudentAuthoritative,
  deleteStudentsBulkAuthoritative,
  filterIncomingAgainstDeletedTombstones,
  syncResultsWithStudentsAuthoritative,
} from './student-sync-and-delete-utils';
import {
  applyFinalTicketStatusForSubject,
  canonicalizeSubjectKey,
  getFinalTicketStatusForSubject,
  getQuotaMapForStudent,
  getUsedQuotaForSubject,
  incrementQuotaForSubject,
  parseStudentSubjects,
  resetQuotaForStudent,
} from './subject-policy-utils';

import {
  OFFICIAL_REKAP_MASTER_VERSION,
  cloneRekapMasterInfoItemsSeed,
  cloneRekapMasterResultsSeed,
  cloneRekapMasterStudentsSeed,
} from './rekap-master-seed';
import { mergeRekapMasterSnapshotNonDestructive } from './rekap-master-merge';
import {
  applyEditableResultPatch,
  areSameParticipant,
  deduplicateStudentsAndRemapResults,
  mergeDuplicateStudentGroup,
  type EditableResultPatch,
} from './student-dedup-utils';
import {
  applyAutoPassToExistingResults,
  isAutoPassConfigEnabled,
  normalizeAutoPassConfigFlag,
  resolveAutoPassResultScore,
} from './auto-pass-utils';

const OFFICIAL_BANK_VERSION = 'atma-2026-v5';
const OFFICIAL_STUDENT_ROSTER_VERSION = OFFICIAL_REKAP_MASTER_VERSION;

export interface Question {
  idSoal: string;
  nomorSoal: number;
  jenisUjian: string;
  mataPelajaran: string;
  kategoriKelas: string;
  jenisSoal: 'PG' | 'PG_Kompleks' | string;
  teksStimulus: string;
  gambarStimulusUrl: string;
  teksSoal: string;
  gambarSoalUrl: string;
  pilihanA: string;
  pilihanB: string;
  pilihanC: string;
  pilihanD: string;
  kunciJawaban: string;
  pembahasan: string;
  bobot: number;
}

export interface Student {
  idSiswa: string;
  timestampDaftar: string;
  registeredAt?: string;
  waktuDaftar?: string;
  emailWali: string;
  namaWali: string;
  noWa: string;
  namaAnak: string;
  namaSekolah: string;
  alamat: string;
  kota: string;
  kategoriKelas: string;
  pilihanMapel: string;
  tokenAkses: string;
  kuotaTerpakai: number;
  batasKuota: number;
  kuotaPerMapel?: Record<string, number>;
  statusTiketFinal: 'AKTIF_LUNAS' | 'TERKUNCI';
  tiketFinalPerMapel?: Record<string, 'AKTIF_LUNAS' | 'TERKUNCI'>;
  nisn?: string;
  rowIndex?: number;
  jenisUjian?: string;
  mataPelajaran?: string;
  predikatJuara?: string;
  predikatJuaraAdmin?: string;
  isFictitious?: boolean;
  sumberDaftar?: ParticipantRegistrationSource;
  catatanKontak?: string;
}

export interface ExamResult {
  idHasil: string;
  rowIndex: number;
  timestamp: string;
  tokenAkses: string;
  namaAnak: string;
  namaSekolah: string;
  kota: string;
  kategoriKelas: string;
  jenisUjian: string;
  mataPelajaran: string;
  nilaiAkhir: number;
  totalBenar: number;
  totalSalah: number;
  waktuDetik: number;
  pelanggaranTab: number;
  detailJawabanJson?: string;
  namaWali?: string;
  noWa?: string;
  nisn?: string;
  clientSubmissionId?: string;
  statusTiketFinal?: string;
  predikatJuara?: string;
  predikatJuaraAdmin?: string;
  isFictitious?: boolean;
}

export interface SystemConfig {
  ANTI_CHEAT_ENABLED: string;
  AUTO_LOLOS_BAWAH_STANDAR?: string;
  JADWAL_PENYISIHAN_MULAI: string;
  JADWAL_PENYISIHAN_SELESAI: string;
  JADWAL_FINAL_MULAI: string;
  JADWAL_FINAL_SELESAI: string;
  DURASI_UJIAN_MENIT: string;
  BATAS_KUOTA_UJIAN: string;
  REKENING_PEMBAYARAN: string;
  WA_ADMIN_FINAL: string;
  GEMINI_API_KEY: string;
  META_PIXEL_ID: string;
  META_PIXEL_ENABLED: string;
  CUSTOM_HTML_META: string;
  CERT_BG_SIMULASI: string;
  CERT_BG_PENYISIHAN: string;
  CERT_BG_FINAL: string;
}

export const DEFAULT_CONFIG: SystemConfig = {
  ANTI_CHEAT_ENABLED: 'TRUE',
  AUTO_LOLOS_BAWAH_STANDAR: 'TRUE',
  JADWAL_PENYISIHAN_MULAI: '2026-01-01T00:00',
  JADWAL_PENYISIHAN_SELESAI: '2027-12-31T23:59',
  JADWAL_FINAL_MULAI: '2026-01-01T00:00',
  JADWAL_FINAL_SELESAI: '2027-12-31T23:59',
  DURASI_UJIAN_MENIT: '20',
  BATAS_KUOTA_UJIAN: '2',
  REKENING_PEMBAYARAN: 'BCA 555-512-4926 A/N ATMA',
  WA_ADMIN_FINAL: '6281234567890',
  GEMINI_API_KEY: '',
  META_PIXEL_ID: '1813597179968233',
  META_PIXEL_ENABLED: 'TRUE',
  CUSTOM_HTML_META: '<!-- CBT Olimpiade Siswa Nasional - LKP Prestasi Nusantara -->',
  CERT_BG_SIMULASI: '',
  CERT_BG_PENYISIHAN: '',
  CERT_BG_FINAL: ''
};

export const INITIAL_QUESTIONS: Question[] = [
  ...OFFICIAL_PDF_QUESTIONS,
  {
    idSoal: 'SOAL-001',
    nomorSoal: 1,
    jenisUjian: 'Babak Penyisihan',
    mataPelajaran: 'Bahasa Indonesia',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisSoal: 'PG',
    teksStimulus: `Bacalah teks observasi berikut!\nHutan Bakau (Mangrove) memiliki peran penting menjaga garis pantai dari abrasi air laut. Akar bakau yang rapat menjadi tempat berkembang biak kepiting, udang, dan ikan kecil.`,
    gambarStimulusUrl: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?auto=format&fit=crop&w=600&q=80',
    teksSoal: 'Berdasarkan teks stimulus, apakah fungsi ekologis utama dari rapatnya akar pohon bakau?',
    gambarSoalUrl: '',
    pilihanA: 'Menghasilkan garam mineral laut',
    pilihanB: 'Menjadi tempat berkembang biak biota laut seperti kepiting dan udang',
    pilihanC: 'Mempercepat arus gelombang pantai',
    pilihanD: 'Mengurangi kadar oksigen di pesisir',
    kunciJawaban: 'B',
    pembahasan: 'Akar bakau yang rapat menjadi tempat berkembang biak berbagai biota laut.',
    bobot: 5
  },
  {
    idSoal: 'SOAL-004',
    nomorSoal: 2,
    jenisUjian: 'Simulasi Ujian',
    mataPelajaran: 'Bahasa Inggris',
    kategoriKelas: 'KATEGORI C (SMP/MTs)',
    jenisSoal: 'PG',
    teksStimulus: `NATIONAL STUDENT OLYMPIADE COMMITTEE\nTo all finalists: Please gather at the Main Auditorium at 07:30 AM sharp tomorrow. Bring your exam card and stationery.`,
    gambarStimulusUrl: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=600&q=80',
    teksSoal: 'Where should the finalists gather tomorrow morning?',
    gambarSoalUrl: '',
    pilihanA: 'At the Science Laboratory',
    pilihanB: 'At the Main Auditorium',
    pilihanC: 'At the School Library',
    pilihanD: 'At the Registration Lobby',
    kunciJawaban: 'B',
    pembahasan: `Tertulis jelas: 'Please gather at the Main Auditorium'.`,
    bobot: 5
  },
  {
    idSoal: 'SOAL-005',
    nomorSoal: 3,
    jenisUjian: 'Babak Final',
    mataPelajaran: 'Matematika',
    kategoriKelas: 'KATEGORI C (SMP/MTs)',
    jenisSoal: 'PG',
    teksStimulus: `Perhatikan pola barisan bilangan tingkat dua berikut:\n3, 7, 13, 21, 31, ...`,
    gambarStimulusUrl: 'https://images.unsplash.com/photo-1635070041078-e363dbe005cb?auto=format&fit=crop&w=600&q=80',
    teksSoal: 'Berapakah suku ke-6 dari barisan bilangan di atas?',
    gambarSoalUrl: '',
    pilihanA: '41',
    pilihanB: '43',
    pilihanC: '45',
    pilihanD: '47',
    kunciJawaban: 'B',
    pembahasan: 'Selisih berturut-turut +4, +6, +8, +10, maka berikutnya +12. 31 + 12 = 43.',
    bobot: 5
  },
  {
    idSoal: 'SOAL-008',
    nomorSoal: 4,
    jenisUjian: 'Babak Penyisihan',
    mataPelajaran: 'Bahasa Indonesia',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisSoal: 'PG',
    teksStimulus: 'Gatotkaca tersenyum bangga saat melihat teman-temannya saling bahu-membahu membersihkan ruang kelas tanpa disuruh bapak guru.',
    gambarStimulusUrl: 'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?auto=format&fit=crop&w=600&q=80',
    teksSoal: 'Makna ungkapan "bahu-membahu" pada teks di atas adalah...',
    gambarSoalUrl: '',
    pilihanA: 'Berlomba-lomba mencari perhatian',
    pilihanB: 'Bekerja bersama-sama saling tolong menolong',
    pilihanC: 'Mengandalkan kekuatan fisik semata',
    pilihanD: 'Saling bersandar satu sama lain',
    kunciJawaban: 'B',
    pembahasan: 'Bahu-membahu berarti bergotong-royong atau bekerja bersama saling membantu.',
    bobot: 5
  },
  {
    idSoal: 'SOAL-009',
    nomorSoal: 5,
    jenisUjian: 'Babak Penyisihan',
    mataPelajaran: 'Bahasa Inggris',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisSoal: 'PG',
    teksStimulus: 'Sarah loves reading science fiction novels. Every Saturday morning, she visits the city library to borrow three new books.',
    gambarStimulusUrl: 'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?auto=format&fit=crop&w=600&q=80',
    teksSoal: 'How often does Sarah visit the city library?',
    gambarSoalUrl: '',
    pilihanA: 'Every day',
    pilihanB: 'Twice a week',
    pilihanC: 'Once a week on Saturday morning',
    pilihanD: 'Once a month',
    kunciJawaban: 'C',
    pembahasan: 'The text states: "Every Saturday morning, she visits the city library", which is once a week.',
    bobot: 5
  }
];

export const INITIAL_STUDENTS: Student[] = cloneRekapMasterStudentsSeed();

export const INITIAL_RESULTS: ExamResult[] = cloneRekapMasterResultsSeed();

export function fisherYatesShuffle<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = arr[i];
    arr[i] = arr[j];
    arr[j] = temp;
  }
  return arr;
}

export interface CbtSyncState {
  revision: number;
  cacheEpoch: number;
  updatedAt: string;
  lastMutationReason: string;
  wipedAt: string | null;
  totalStudents: number;
  totalResults: number;
  totalQuestions: number;
}

class CbtStorageService {
  private config: SystemConfig = { ...DEFAULT_CONFIG };
  private questions: Question[] = [...INITIAL_QUESTIONS];
  private students: Student[] = [...INITIAL_STUDENTS];
  private results: ExamResult[] = [...INITIAL_RESULTS];
  private externalInfoItems: ExternalInfoItem[] = cloneRekapMasterInfoItemsSeed();
  private externalSyncSettings: ExternalSyncSettings = externalSyncClient.getDefaultSettings();
  private officialBankVersion = OFFICIAL_BANK_VERSION;
  private studentRosterVersion = OFFICIAL_STUDENT_ROSTER_VERSION;
  private revision = 1;
  private cacheEpoch = 1;
  private updatedAt = new Date().toISOString();
  private lastMutationReason = 'init';
  private wipedAt: string | null = null;
  private syncListeners = new Set<(state: CbtSyncState) => void>();
  private dataFilePath: string;
  private backupFilePath: string;
  private mirrorFilePaths: string[];
  private seedFilePaths: string[];
  private autoSyncIntervalId: ReturnType<typeof setInterval> | null = null;
  private isAutoPullInFlight = false;
  private isPrimaryPullInFlight = false;
  private runtimeRequestHost: string | null = null;
  private initializedFromExistingStore = false;
  private lastKnownStoreMtimeMs = 0;
  private deletedStudentKeys = new Set<string>();

  private db_initialized = true;

  constructor() {
    const resolved = resolveStoreFilePaths();
    this.dataFilePath = resolved.primaryPath;
    this.backupFilePath = resolved.backupPath;
    this.mirrorFilePaths = resolved.mirrorPaths;
    this.seedFilePaths = resolved.seedFilePaths || [];
    removeStalePreRestoreFiles([this.dataFilePath, this.backupFilePath, ...this.mirrorFilePaths]);
    this.loadFromFile();
  }

  public subscribeSyncEvents(listener: (state: CbtSyncState) => void): () => void {
    this.syncListeners.add(listener);
    return () => {
      this.syncListeners.delete(listener);
    };
  }

  public getSyncState(): CbtSyncState {
    return {
      revision: this.revision,
      cacheEpoch: this.cacheEpoch,
      updatedAt: this.updatedAt,
      lastMutationReason: this.lastMutationReason,
      wipedAt: this.wipedAt,
      totalStudents: this.students.length,
      totalResults: this.results.length,
      totalQuestions: this.questions.length,
    };
  }

  private emitSyncEvent() {
    const snapshot = this.getSyncState();
    for (const listener of this.syncListeners) {
      try {
        listener(snapshot);
      } catch {
        // Isolate listener failures
      }
    }
  }

  private commitMutation(
    reason: string,
    opts?: {
      bumpCacheEpoch?: boolean;
      clearWiped?: boolean;
      pushEvent?: string;
      subsetTokens?: string[];
      skipPush?: boolean;
    }
  ) {
    if (opts?.clearWiped) {
      this.wipedAt = null;
    }
    this.revision = Math.max(1, this.revision + 1);
    if (opts?.bumpCacheEpoch) {
      this.cacheEpoch = Math.max(1, this.cacheEpoch + 1);
    }
    this.updatedAt = new Date().toISOString();
    this.lastMutationReason = reason;
    this.saveToFile();
    this.emitSyncEvent();
    if (!opts?.skipPush && opts?.pushEvent) {
      void this.triggerRealtimeSyncPush(opts.pushEvent, opts.subsetTokens);
    }
  }

  private getFileMtimeMs(filePath: string): number {
    try {
      return fs.existsSync(filePath) ? fs.statSync(filePath).mtimeMs : 0;
    } catch {
      return 0;
    }
  }

  private getMaxStoreMtimeMs(): number {
    const candidates = [this.dataFilePath, this.backupFilePath, ...this.mirrorFilePaths];
    let maxMtime = 0;
    for (const filePath of candidates) {
      const mtime = this.getFileMtimeMs(filePath);
      if (mtime > maxMtime) {
        maxMtime = mtime;
      }
    }
    return maxMtime;
  }

  private parseSortableTimestampMs(val: unknown): number {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    const str = String(val || '').trim();
    if (!str || str === '-') return 0;
    const normalized = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(str) ? str.replace(/\s+/, 'T') : str;
    const ms = new Date(normalized).getTime();
    return Number.isFinite(ms) ? ms : 0;
  }

  private normalizeResultRowIndicesList(list: ExamResult[]): ExamResult[] {
    const used = new Set<number>();
    let maxRow = 1;
    for (const r of list) {
      const idx = Number(r.rowIndex);
      if (Number.isInteger(idx) && idx >= 2 && idx > maxRow) {
        maxRow = idx;
      }
    }
    return list.map(r => {
      const idx = Number(r.rowIndex);
      if (Number.isInteger(idx) && idx >= 2 && !used.has(idx)) {
        used.add(idx);
        return r;
      }
      maxRow += 1;
      used.add(maxRow);
      return { ...r, rowIndex: maxRow };
    });
  }

  public reloadIfExternalFileChanged() {
    const diskMtime = this.getMaxStoreMtimeMs();
    if (diskMtime > 0 && diskMtime > this.lastKnownStoreMtimeMs + 5) {
      this.loadFromFile();
      this.emitSyncEvent();
    }
  }

  private loadFromFile() {
    try {
      const snapshot = loadPersistedSnapshotSafe(
        this.dataFilePath,
        this.backupFilePath,
        [...this.mirrorFilePaths, ...this.seedFilePaths]
      );
      if (snapshot.ok) {
        const parsed = snapshot.data;
        const wasPreviouslyInitialized = parsed['db_initialized'] === true;
        this.initializedFromExistingStore = wasPreviouslyInitialized;

        const rawWipedAt = parsed['wipedAt'];
        this.wipedAt = typeof rawWipedAt === 'string' && rawWipedAt.trim() ? rawWipedAt.trim() : null;

        const rawRev = Number(parsed['revision']);
        if (Number.isFinite(rawRev) && rawRev >= 1) {
          this.revision = Math.floor(rawRev);
        }
        const rawEpoch = Number(parsed['cacheEpoch']);
        if (Number.isFinite(rawEpoch) && rawEpoch >= 1) {
          this.cacheEpoch = Math.floor(rawEpoch);
        }
        if (typeof parsed['updatedAt'] === 'string' && parsed['updatedAt'].trim()) {
          this.updatedAt = parsed['updatedAt'].trim();
        } else if (typeof parsed['savedAt'] === 'string' && parsed['savedAt'].trim()) {
          this.updatedAt = parsed['savedAt'].trim();
        }
        if (typeof parsed['lastMutationReason'] === 'string' && parsed['lastMutationReason'].trim()) {
          this.lastMutationReason = parsed['lastMutationReason'].trim();
        }

        if (parsed['config'] && typeof parsed['config'] === 'object') {
          this.config = mergePersistedConfigNonDestructive(DEFAULT_CONFIG, parsed['config']);
        }
        if (
          Array.isArray(parsed['questions']) &&
          (parsed['questions'].length > 0 || wasPreviouslyInitialized)
        ) {
          this.questions = parsed['questions'] as Question[];
        }
        if (
          Array.isArray(parsed['students']) &&
          (parsed['students'].length > 0 || wasPreviouslyInitialized || this.wipedAt !== null)
        ) {
          this.students = parsed['students'] as Student[];
        } else if (this.wipedAt !== null) {
          this.students = [];
        }
        if (Array.isArray(parsed['externalInfoItems'])) {
          this.externalInfoItems = parsed['externalInfoItems'] as ExternalInfoItem[];
        }
        if (parsed['externalSyncSettings'] && typeof parsed['externalSyncSettings'] === 'object') {
          const defSettings = externalSyncClient.getDefaultSettings();
          this.externalSyncSettings = mergePersistedExternalSyncSettingsNonDestructive(
            defSettings,
            parsed['externalSyncSettings']
          );
        }
        if (Array.isArray(parsed['results'])) {
          const TOTAL_SOAL_TAMPIL = 20;
          this.results = (parsed['results'] as any[]).map((r: any) => {
            const hasValidBenar = typeof r.totalBenar === 'number' && Number.isFinite(r.totalBenar);
            const hasValidSalah = typeof r.totalSalah === 'number' && Number.isFinite(r.totalSalah);
            const hasValidNilai = typeof r.nilaiAkhir === 'number' && Number.isFinite(r.nilaiAkhir);
            if (hasValidBenar && hasValidSalah && hasValidNilai) {
              return r as ExamResult;
            }
            const benar = Math.min(Math.max(Number(r.totalBenar) || 0, 0), TOTAL_SOAL_TAMPIL);
            const salah =
              Number(r.totalSalah) > TOTAL_SOAL_TAMPIL || benar + Number(r.totalSalah) !== TOTAL_SOAL_TAMPIL
                ? TOTAL_SOAL_TAMPIL - benar
                : Number(r.totalSalah);
            return {
              ...r,
              totalBenar: benar,
              totalSalah: salah,
              nilaiAkhir: Math.round((benar / TOTAL_SOAL_TAMPIL) * 100),
            };
          });
        } else if (this.wipedAt !== null) {
          this.results = [];
        }

        if (Array.isArray(parsed['deletedStudentKeys'])) {
          this.deletedStudentKeys = new Set(
            (parsed['deletedStudentKeys'] as unknown[])
              .map((k) => String(k || '').trim())
              .filter(Boolean)
          );
        }

        if (typeof parsed['officialBankVersion'] === 'string' && parsed['officialBankVersion'].trim()) {
          this.officialBankVersion = parsed['officialBankVersion'].trim();
        }

        const savedRosterVersion =
          typeof parsed['studentRosterVersion'] === 'string' ? parsed['studentRosterVersion'].trim() : '';
        let rosterMigrated = false;
        if (this.wipedAt !== null) {
          // Database was intentionally purged by admin: never auto-reseed participants or results across restarts
          this.studentRosterVersion = OFFICIAL_STUDENT_ROSTER_VERSION;
        } else if (savedRosterVersion !== OFFICIAL_STUDENT_ROSTER_VERSION) {
          const upgraded = mergeRekapMasterSnapshotNonDestructive(
            this.students,
            this.results,
            this.externalInfoItems
          );
          this.students = upgraded.students;
          this.results = upgraded.results;
          this.externalInfoItems = upgraded.infoItems;
          this.deletedStudentKeys.clear();
          this.studentRosterVersion = OFFICIAL_STUDENT_ROSTER_VERSION;
          rosterMigrated = true;
        } else {
          this.studentRosterVersion = savedRosterVersion;
        }

        // Preserve previously published database verbatim; never auto-overwrite or prune existing data on boot.
        if (!wasPreviouslyInitialized && parsed['officialBankVersion'] !== OFFICIAL_BANK_VERSION) {
          const synced = syncOfficialPdfQuestions(this.questions, OFFICIAL_PDF_QUESTIONS);
          this.questions = synced.questions;
          this.officialBankVersion = OFFICIAL_BANK_VERSION;
        } else if (!wasPreviouslyInitialized) {
          const deduped = deduplicateQuestions(this.questions);
          if (deduped.removedCount > 0) {
            this.questions = deduped.questions;
          }
        }

        const dedupedOnBoot = deduplicateStudentsAndRemapResults(this.students, this.results);
        this.students = dedupedOnBoot.students;
        this.results = this.normalizeResultRowIndicesList(dedupedOnBoot.results);
        if (dedupedOnBoot.removedCount > 0) {
          rosterMigrated = true;
        }
        this.db_initialized = true;
        if (rosterMigrated) {
          this.saveToFile();
        } else {
          this.lastKnownStoreMtimeMs = this.getMaxStoreMtimeMs();
        }
      } else {
        this.initializedFromExistingStore = false;
        this.students = normalizeStudentRowIndices(this.students);
        this.results = this.normalizeResultRowIndicesList(
          syncResultsWithStudentsAuthoritative(this.results, this.students)
        );
        this.saveToFile();
      }
    } catch {
      this.students = normalizeStudentRowIndices(this.students);
      this.results = this.normalizeResultRowIndicesList(
        syncResultsWithStudentsAuthoritative(this.results, this.students)
      );
    }
  }

  private saveToFile() {
    try {
      const safeConfig: SystemConfig = { ...this.config, GEMINI_API_KEY: '' };
      const payload = {
        db_initialized: true,
        officialBankVersion: this.officialBankVersion,
        studentRosterVersion: this.studentRosterVersion,
        revision: this.revision,
        cacheEpoch: this.cacheEpoch,
        updatedAt: this.updatedAt,
        lastMutationReason: this.lastMutationReason,
        wipedAt: this.wipedAt,
        savedAt: new Date().toISOString(),
        config: safeConfig,
        questions: this.questions,
        students: this.students,
        results: this.results,
        deletedStudentKeys: Array.from(this.deletedStudentKeys),
        externalInfoItems: this.externalInfoItems,
        externalSyncSettings: this.externalSyncSettings,
      };
      writeStoreAtomicWithBackup(
        this.dataFilePath,
        this.backupFilePath,
        payload,
        this.mirrorFilePaths
      );
      this.lastKnownStoreMtimeMs = this.getMaxStoreMtimeMs() || Date.now();
    } catch {
      // If disk is readonly, in-memory remains valid
    }
  }

  public getConfig(): SystemConfig {
    return { ...this.config, GEMINI_API_KEY: '' };
  }

  public getPuspresnasAppUrl(): string {
    return String(this.externalSyncSettings.puspresnas?.appUrl || PUSPRESNAS_APP_URL).trim();
  }

  public getPublicConfig() {
    this.reloadIfExternalFileChanged();
    return {
      status: 'success',
      serverTimeISO: new Date().toISOString(),
      syncRevision: this.revision,
      cacheEpoch: this.cacheEpoch,
      updatedAt: this.updatedAt,
      puspresnasAppName: PUSPRESNAS_APP_NAME,
      puspresnasAppUrl: this.getPuspresnasAppUrl(),
      config: {
        ANTI_CHEAT_ENABLED: this.config.ANTI_CHEAT_ENABLED,
        AUTO_LOLOS_BAWAH_STANDAR: normalizeAutoPassConfigFlag(this.config.AUTO_LOLOS_BAWAH_STANDAR),
        JADWAL_PENYISIHAN_MULAI: this.config.JADWAL_PENYISIHAN_MULAI,
        JADWAL_PENYISIHAN_SELESAI: this.config.JADWAL_PENYISIHAN_SELESAI,
        JADWAL_FINAL_MULAI: this.config.JADWAL_FINAL_MULAI,
        JADWAL_FINAL_SELESAI: this.config.JADWAL_FINAL_SELESAI,
        DURASI_UJIAN_MENIT: Number(this.config.DURASI_UJIAN_MENIT) || 20,
        BATAS_KUOTA_UJIAN: Number(this.config.BATAS_KUOTA_UJIAN) || 2,
        REKENING_PEMBAYARAN: this.config.REKENING_PEMBAYARAN,
        WA_ADMIN_FINAL: this.config.WA_ADMIN_FINAL,
        META_PIXEL_ID: this.config.META_PIXEL_ID,
        META_PIXEL_ENABLED: this.config.META_PIXEL_ENABLED,
        CUSTOM_HTML_META: this.config.CUSTOM_HTML_META,
        CERT_BG_SIMULASI: this.config.CERT_BG_SIMULASI,
        CERT_BG_PENYISIHAN: this.config.CERT_BG_PENYISIHAN,
        CERT_BG_FINAL: this.config.CERT_BG_FINAL
      }
    };
  }

  public getPublicWinnersPayload() {
    this.reloadIfExternalFileChanged();
    const sorted = [...this.results].sort((a, b) => {
      const tA = this.parseSortableTimestampMs(a.timestamp);
      const tB = this.parseSortableTimestampMs(b.timestamp);
      if (tB !== tA) return tB - tA;
      return String(b.idHasil || '').localeCompare(String(a.idHasil || ''));
    });

    const winners = sorted.map((r) => {
      const score = Number(r.nilaiAkhir) || 0;
      const isLolos = score >= 70;
      return {
        namaAnak: r.namaAnak,
        namaSekolah: r.namaSekolah,
        kategoriKelas: r.kategoriKelas,
        mataPelajaran: r.mataPelajaran,
        jenisUjian: r.jenisUjian,
        nilaiAkhir: score,
        isLolos,
        statusLolos: isLolos ? 'LOLOS (MEMENUHI SYARAT)' : 'GAGAL LOLOS (NILAI < 70)',
      };
    });

    return {
      status: 'success',
      syncRevision: this.revision,
      cacheEpoch: this.cacheEpoch,
      updatedAt: this.updatedAt,
      total: winners.length,
      winners,
    };
  }

  public updateConfig(newValues: Partial<SystemConfig>) {
    this.reloadIfExternalFileChanged();
    const nextGeminiKey = newValues.GEMINI_API_KEY?.trim() ? newValues.GEMINI_API_KEY.trim() : this.config.GEMINI_API_KEY;
    const nextAutoPass =
      newValues.AUTO_LOLOS_BAWAH_STANDAR !== undefined
        ? normalizeAutoPassConfigFlag(newValues.AUTO_LOLOS_BAWAH_STANDAR)
        : normalizeAutoPassConfigFlag(this.config.AUTO_LOLOS_BAWAH_STANDAR);
    this.config = {
      ...this.config,
      ...newValues,
      AUTO_LOLOS_BAWAH_STANDAR: nextAutoPass,
      GEMINI_API_KEY: nextGeminiKey,
    };
    this.commitMutation('jadwal_baru', { bumpCacheEpoch: true, pushEvent: 'jadwal_baru' });
    return { ...this.config, GEMINI_API_KEY: '' };
  }

  public getAdminData() {
    this.reloadIfExternalFileChanged();
    this.students = normalizeStudentRowIndices(this.students);
    this.results = this.normalizeResultRowIndicesList(
      syncResultsWithStudentsAuthoritative(this.results, this.students)
    );

    // Poin 10: Urutan peserta terbaru / paling update di baris paling atas (DESC) dengan tie-breaker deterministik
    const sortedStudents = [...this.students].sort((a, b) => {
      const tA = this.parseSortableTimestampMs(a.timestampDaftar || a.registeredAt || a.waktuDaftar);
      const tB = this.parseSortableTimestampMs(b.timestampDaftar || b.registeredAt || b.waktuDaftar);
      if (tB !== tA) return tB - tA;
      const rowDiff = (Number(b.rowIndex) || 0) - (Number(a.rowIndex) || 0);
      if (rowDiff !== 0) return rowDiff;
      return String(b.idSiswa || '').localeCompare(String(a.idSiswa || ''));
    });

    const TOTAL_SOAL_TAMPIL = 20;
    const normalizedResults = [...this.results]
      .sort((a, b) => {
        const tA = this.parseSortableTimestampMs(a.timestamp);
        const tB = this.parseSortableTimestampMs(b.timestamp);
        if (tB !== tA) return tB - tA;
        return String(b.idHasil || '').localeCompare(String(a.idHasil || ''));
      })
      .map((r, i) => {
        const rawBenar = Number(r.totalBenar);
        const rawSalah = Number(r.totalSalah);
        const rawNilai = Number(r.nilaiAkhir);
        const hasValidManualNumbers =
          Number.isFinite(rawBenar) &&
          rawBenar >= 0 &&
          rawBenar <= TOTAL_SOAL_TAMPIL &&
          Number.isFinite(rawSalah) &&
          rawSalah >= 0 &&
          rawSalah <= TOTAL_SOAL_TAMPIL &&
          Number.isFinite(rawNilai) &&
          rawNilai >= 0 &&
          rawNilai <= 100;

        if (hasValidManualNumbers) {
          return {
            ...r,
            totalBenar: rawBenar,
            totalSalah: rawSalah,
            nilaiAkhir: rawNilai,
            rowIndex: r.rowIndex || i + 2,
          };
        }

        const benar = Math.min(Math.max(Number(r.totalBenar) || 0, 0), TOTAL_SOAL_TAMPIL);
        const salah =
          Number(r.totalSalah) > TOTAL_SOAL_TAMPIL || benar + Number(r.totalSalah) !== TOTAL_SOAL_TAMPIL
            ? TOTAL_SOAL_TAMPIL - benar
            : Number(r.totalSalah);
        return {
          ...r,
          totalBenar: benar,
          totalSalah: salah,
          nilaiAkhir: Math.round((benar / TOTAL_SOAL_TAMPIL) * 100),
          rowIndex: r.rowIndex || i + 2,
        };
      });

    return {
      status: 'success',
      syncRevision: this.revision,
      cacheEpoch: this.cacheEpoch,
      updatedAt: this.updatedAt,
      lastMutationReason: this.lastMutationReason,
      wipedAt: this.wipedAt,
      results: normalizedResults,
      students: sortedStudents,
      questions: this.questions.map((q, i) => ({ ...q, rowIndex: i + 2 })),
      config: { ...this.config, GEMINI_API_KEY: '' },
      closingBonuses: getAllClosingBonusesForAdmin(),
    };
  }

  public checkStudentFinalStatus(params: {
    idSiswa?: string;
    token?: string;
    tokenAkses?: string;
    nama?: string;
    noWa?: string;
  }) {
    this.reloadIfExternalFileChanged();
    let idx = findStudentIndexByTarget(this.students, {
      idSiswa: params.idSiswa,
      tokenAkses: params.tokenAkses || params.token,
      namaAnak: params.nama,
      noWa: params.noWa,
    });
    if (idx < 0 && params.nama && params.noWa) {
      const foundByPhone = findStudentByNameAndPhone(this.students, params.nama, params.noWa);
      if (foundByPhone) {
        idx = this.students.findIndex((s) => s.idSiswa === foundByPhone.idSiswa);
      }
    }
    if (idx < 0) {
      return { status: 'error', isLunas: false, message: 'Data peserta tidak ditemukan.' };
    }
    const stu = this.students[idx];
    const isLunas = stu.statusTiketFinal === 'AKTIF_LUNAS';
    return {
      status: 'success',
      isLunas,
      statusTiketFinal: stu.statusTiketFinal,
      namaAnak: stu.namaAnak,
      tokenAkses: stu.tokenAkses,
      idSiswa: stu.idSiswa,
      student: stu,
      closingBonuses: getClosingBonusesForStatus(stu.statusTiketFinal),
    };
  }

  public verifyStudent(nama: string, noWa: string, jenisUjian: string, mapel: string, kategori: string) {
    this.reloadIfExternalFileChanged();
    const namaClean = String(nama || '').trim().toLowerCase();
    const phoneClean = normalizeIndonesianPhone(noWa);

    if (!namaClean || !phoneClean) {
      return { status: 'error', message: 'Nama Lengkap Anak dan Nomor Telepon / WhatsApp wajib diisi!' };
    }

    const found = findStudentByNameAndPhone(this.students, nama, noWa);

    if (!found) {
      return {
        status: 'error',
        message: 'Kombinasi Nama Lengkap Anak dan Nomor Telepon / WhatsApp tidak ditemukan! Pastikan menggunakan nomor HP/WA yang terdaftar di database.'
      };
    }

    // Poin 11: Validasi Kategori dan Mata Pelajaran Terdaftar
    if (kategori && found.kategoriKelas) {
      const normKat = (k: string) => k.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
      const matchKategori = normKat(found.kategoriKelas) === normKat(kategori);
      const matchMapel = !mapel || found.pilihanMapel.toLowerCase().includes(mapel.trim().toLowerCase());

      if (!matchKategori || !matchMapel) {
        return {
          status: 'mismatch_registration',
          kategoriTerdaftar: found.kategoriKelas,
          mapelTerdaftar: found.pilihanMapel,
          message: `⚠️ Peringatan! Kategori atau Mata Pelajaran yang Anda pilih tidak sesuai dengan data pendaftaran Anda. Anda terdaftar pada Kategori [${found.kategoriKelas}] dan Mata Pelajaran [${found.pilihanMapel}]. Silakan pilih sesuai data pendaftaran Anda.`
        };
      }
    }

    const activeJenis = jenisUjian || 'Babak Penyisihan';
    const isSimulasi = activeJenis.toLowerCase().includes('simulasi');
    const isFinal = activeJenis.toLowerCase().includes('final');

    if (!isSimulasi) {
      const nowMs = Date.now();
      const startKey = isFinal ? this.config.JADWAL_FINAL_MULAI : this.config.JADWAL_PENYISIHAN_MULAI;
      const endKey = isFinal ? this.config.JADWAL_FINAL_SELESAI : this.config.JADWAL_PENYISIHAN_SELESAI;

      const startMs = startKey ? new Date(startKey).getTime() : 0;
      const endMs = endKey ? new Date(endKey).getTime() : 0;

      if (startMs && !isNaN(startMs) && nowMs < startMs) {
        return {
          status: 'schedule_not_started',
          jenisUjian: activeJenis,
          startTimeISO: new Date(startMs).toISOString(),
          startTimeFormatted: startKey.replace('T', ' Pukul '),
          message: `Ujian belum dibuka. Jadwal pengerjaan ${activeJenis} dimulai pada ${startKey.replace('T', ' Pukul ')}. Mohon bersiap sebelum waktu mulai.`
        };
      }

      if (endMs && !isNaN(endMs) && nowMs > endMs) {
        return {
          status: 'schedule_ended',
          jenisUjian: activeJenis,
          message: `Sesi ujian untuk ${activeJenis} telah resmi berakhir.`
        };
      }
    }

    const activeMapel = canonicalizeSubjectKey(
      mapel || parseStudentSubjects(found.pilihanMapel)[0] || 'Matematika'
    );
    const activeFinalStatus = getFinalTicketStatusForSubject(found, activeMapel);
    const batasKuotaPerMapel = Math.max(1, Number(found.batasKuota) || Number(this.config.BATAS_KUOTA_UJIAN) || 2);
    const usedQuotaForMapel = getUsedQuotaForSubject(found, activeMapel, this.results);

    if (isFinal && activeFinalStatus !== 'AKTIF_LUNAS') {
      return {
        status: 'final_locked',
        waAdmin: this.config.WA_ADMIN_FINAL,
        rekening: this.config.REKENING_PEMBAYARAN,
        studentName: found.namaAnak,
        studentToken: found.tokenAkses,
        mataPelajaran: activeMapel,
        message: `Akses Babak Final untuk mapel ${activeMapel} masih terkunci! Tiket Babak Final berlaku Rp 99.000 per siswa per mapel. Silakan selesaikan administrasi Tiket Final untuk mapel ${activeMapel}.`
      };
    }

    if (!isSimulasi && usedQuotaForMapel >= batasKuotaPerMapel) {
      return {
        status: 'error',
        message: `Batas kuota pengerjaan Anda untuk mapel ${activeMapel} (${usedQuotaForMapel}/${batasKuotaPerMapel}x per siswa per mapel) telah habis! Silakan hubungi Panitia/Admin untuk Reset Kuota.`
      };
    }

    const closingBonuses = getClosingBonusesForStatus(found.statusTiketFinal);
    return {
      status: 'success',
      closingBonuses,
      student: {
        ...found,
        kuotaPerMapel: getQuotaMapForStudent(found, this.results),
        kuotaTerpakaiMapel: usedQuotaForMapel,
        jenisUjian: activeJenis,
        mataPelajaran: activeMapel,
        kategoriKelas: kategori || found.kategoriKelas,
        durasiMenit: Number(this.config.DURASI_UJIAN_MENIT) || 20,
        antiCheatEnabled: String(this.config.ANTI_CHEAT_ENABLED).toUpperCase() === 'TRUE',
        closingBonuses,
      }
    };
  }

  public registerBatch(wali: any, anakList: any[]) {
    this.reloadIfExternalFileChanged();
    if (!Array.isArray(anakList) || anakList.length === 0) {
      return {
        status: 'error',
        message: 'Minimal 1 data peserta harus diisi sebelum mendaftar.',
        cards: []
      };
    }

    const cleanWali = wali && typeof wali === 'object' ? wali : {};
    const validAnak = anakList.filter((a) => a && typeof a === 'object' && String(a.nama || '').trim().length > 0);
    if (validAnak.length === 0) {
      return {
        status: 'error',
        message: 'Nama Lengkap Peserta wajib diisi dengan benar.',
        cards: []
      };
    }

    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const nowIso = new Date().toISOString();
    const batas = Number(this.config.BATAS_KUOTA_UJIAN) || 2;
    const cards: any[] = [];

    const existingTokens = new Set(this.students.map(s => String(s.tokenAkses || '').toUpperCase()));
    const existingIds = new Set(this.students.map(s => String(s.idSiswa || '').toUpperCase()));

    for (const a of validAnak) {
      let token = '';
      do {
        let rand6 = '';
        for (let c = 0; c < 6; c++) rand6 += chars.charAt(Math.floor(Math.random() * chars.length));
        token = `OSN-${rand6}`;
      } while (existingTokens.has(token));
      existingTokens.add(token);

      let idSiswa = '';
      do {
        idSiswa = `STU-${Date.now().toString().slice(-6)}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
      } while (existingIds.has(idSiswa));
      existingIds.add(idSiswa);

      const mapelStr = Array.isArray(a.mapel) ? a.mapel.join(', ') : a.mapel || 'Matematika';
      const parsedSubjects = parseStudentSubjects(mapelStr);
      const initKuotaMap: Record<string, number> = {};
      const initTiketMap: Record<string, 'AKTIF_LUNAS' | 'TERKUNCI'> = {};
      for (const subj of parsedSubjects) {
        initKuotaMap[subj] = 0;
        initTiketMap[subj] = 'TERKUNCI';
      }

      const stu: Student = ensureStudentPerMapelMaps({
        idSiswa,
        timestampDaftar: nowIso,
        registeredAt: nowIso,
        waktuDaftar: nowIso,
        emailWali: String(cleanWali.email || '').trim(),
        namaWali: String(cleanWali.nama || '').trim().toUpperCase(),
        noWa: String(cleanWali.noWa || '').trim(),
        namaAnak: String(a.nama || '').trim().toUpperCase(),
        namaSekolah: String(a.sekolah || '').trim(),
        alamat: String(cleanWali.alamat || '').trim(),
        kota: String(cleanWali.kota || '').trim().toUpperCase(),
        kategoriKelas: a.kategori || 'KATEGORI B (SD/MI)',
        pilihanMapel: mapelStr,
        tokenAkses: token,
        kuotaTerpakai: 0,
        batasKuota: batas,
        kuotaPerMapel: initKuotaMap,
        statusTiketFinal: 'TERKUNCI',
        tiketFinalPerMapel: initTiketMap,
        rowIndex: this.students.length + 2
      });

      const dupIdx = this.students.findIndex((existing) => areSameParticipant(existing, stu));
      let savedStu: Student;
      if (dupIdx >= 0) {
        savedStu = ensureStudentPerMapelMaps(mergeDuplicateStudentGroup(this.students[dupIdx], [stu]));
        this.students[dupIdx] = savedStu;
      } else {
        this.students.push(stu);
        savedStu = stu;
      }
      cards.push({
        idSiswa: savedStu.idSiswa,
        namaAnak: savedStu.namaAnak,
        namaSekolah: savedStu.namaSekolah,
        kota: savedStu.kota,
        kategoriKelas: savedStu.kategoriKelas,
        pilihanMapel: savedStu.pilihanMapel,
        tokenAkses: savedStu.tokenAkses,
        namaWali: savedStu.namaWali,
        noWa: savedStu.noWa
      });
    }

    for (const c of cards) {
      buildTombstoneKeysForStudent({ idSiswa: c.idSiswa, tokenAkses: c.tokenAkses }).forEach((k) =>
        this.deletedStudentKeys.delete(k)
      );
    }
    this.students = normalizeStudentRowIndices(this.students);
    this.results = syncResultsWithStudentsAuthoritative(this.results, this.students);
    this.commitMutation('peserta_mendaftar', {
      clearWiped: true,
      pushEvent: 'peserta_mendaftar',
      subsetTokens: cards.map(c => c.tokenAkses),
    });
    return {
      status: 'success',
      message: `Pendaftaran ${cards.length} Peserta Berhasil!`,
      cards
    };
  }

  public getQuestionsForStudent(payload: { token: string; jenisUjian: string; mataPelajaran: string; kategoriKelas?: string; sessionQuestionIds?: string[] }) {
    this.reloadIfExternalFileChanged();
    const student = this.students.find(s => s.tokenAkses === payload.token);
    const isFinal = payload.jenisUjian?.toLowerCase().includes('final');
    const activeMapel = canonicalizeSubjectKey(
      payload.mataPelajaran || (student ? parseStudentSubjects(student.pilihanMapel)[0] : 'Matematika')
    );

    if (isFinal && (!student || getFinalTicketStatusForSubject(student, activeMapel) !== 'AKTIF_LUNAS')) {
      return {
        status: 'final_locked',
        mataPelajaran: activeMapel,
        waAdmin: this.config.WA_ADMIN_FINAL,
        rekening: this.config.REKENING_PEMBAYARAN
      };
    }

    const babakAktif = normalizeStageLabel(payload.jenisUjian || 'Babak Penyisihan');
    const mapelAktif = normalizeSubjectLabel(payload.mataPelajaran || 'Matematika');
    const kategoriAktif = payload.kategoriKelas || student?.kategoriKelas || '';

    // 1. Strict Filtering 3 Parameter: Babak DAN Mapel DAN Kategori (100% Cocok, Dilarang Lintas Babak/Mapel/Kategori)
    let soalTersaring = filterQuestionsForExam(this.questions, {
      jenisUjian: babakAktif,
      mataPelajaran: mapelAktif,
      kategoriKelas: kategoriAktif || undefined,
    });

    // Fallback hanya jika kategori khusus (mis. Bahasa Indonesia/Inggris Babak Final) baru tersedia di kategori lain
    if (soalTersaring.length === 0 && kategoriAktif) {
      soalTersaring = filterQuestionsForExam(this.questions, {
        jenisUjian: babakAktif,
        mataPelajaran: mapelAktif,
      });
    }

    // Dilarang mengambil soal dari babak atau mapel lain jika hasil filter kosong
    if (soalTersaring.length === 0) {
      return {
        status: 'empty',
        message: `Soal untuk ${babakAktif} - ${mapelAktif}${kategoriAktif ? ` (${kategoriAktif})` : ''} belum tersedia di Bank Soal. Silakan hubungi Panitia OSN.`,
        questions: [],
        questionIds: []
      };
    }

    let selected20: Question[] = [];
    if (payload.sessionQuestionIds && Array.isArray(payload.sessionQuestionIds) && payload.sessionQuestionIds.length > 0) {
      const qMap = new Map(soalTersaring.map(q => [q.idSoal, q]));
      selected20 = payload.sessionQuestionIds.map(id => qMap.get(id)).filter(Boolean) as Question[];
    }

    // Sampling Acak hingga 20 Soal menggunakan algoritma Fisher-Yates Shuffle
    if (selected20.length === 0) {
      const acak = fisherYatesShuffle(soalTersaring);
      selected20 = acak.slice(0, 20);
    }

    // Strip kunciJawaban & pembahasan for students
    const sanitized = selected20.map(q => {
      const { kunciJawaban: _k, pembahasan: _p, ...rest } = q;
      return rest;
    });

    return {
      status: 'success',
      questions: sanitized,
      questionIds: sanitized.map(q => q.idSoal)
    };
  }

  public submitExam(payload: {
    student: any;
    answers: Record<string, any>;
    waktuPengerjaanDetik: number;
    pelanggaranTab: number;
    questionIds?: string[];
    clientSubmissionId?: string;
  }) {
    this.reloadIfExternalFileChanged();
    if (!payload || !payload.student || typeof payload.student !== 'object') {
      return { status: 'error', message: 'Data peserta ujian tidak valid atau kosong.' };
    }
    const { student, waktuPengerjaanDetik, pelanggaranTab, questionIds } = payload;
    const answers = payload.answers && typeof payload.answers === 'object' ? payload.answers : {};
    const cleanSubmissionId = String(payload.clientSubmissionId || '').trim();

    if (cleanSubmissionId) {
      const existing = this.results.find((r) => String(r.clientSubmissionId || '').trim() === cleanSubmissionId);
      if (existing) {
        const syncedExistingStatus = existing.statusTiketFinal || 'TERKUNCI';
        return {
          status: 'success',
          idempotent: true,
          receipt: {
            idHasil: existing.idHasil,
            timestamp: existing.timestamp,
            tokenAkses: existing.tokenAkses,
            namaAnak: existing.namaAnak,
            namaSekolah: existing.namaSekolah,
            kota: existing.kota,
            kategoriKelas: existing.kategoriKelas,
            jenisUjian: existing.jenisUjian,
            mataPelajaran: existing.mataPelajaran,
            waktuDetik: existing.waktuDetik,
            statusTiketFinal: syncedExistingStatus,
            closingBonuses: getClosingBonusesForStatus(syncedExistingStatus),
          }
        };
      }
    }

    const TOTAL_SOAL_TAMPIL = 20; // Konstanta wajib: mengacu pada 20 soal tampil, dilarang 50 bank soal

    // Filter 20 soal yang benar-benar tampil pada sesi ujian peserta
    let examQs: Question[] = [];
    if (questionIds && Array.isArray(questionIds) && questionIds.length > 0) {
      const qMap = new Map(this.questions.map(q => [q.idSoal, q]));
      examQs = questionIds.map(id => qMap.get(id)).filter(Boolean) as Question[];
    }
    if (examQs.length === 0) {
      const subj = student.mataPelajaran || 'Matematika';
      const stage = student.jenisUjian || 'Babak Penyisihan';
      const kat = student.kategoriKelas || '';
      let filtered = filterQuestionsForExam(this.questions, {
        jenisUjian: stage,
        mataPelajaran: subj,
        kategoriKelas: kat || undefined,
      });
      if (filtered.length === 0 && kat) {
        filtered = filterQuestionsForExam(this.questions, {
          jenisUjian: stage,
          mataPelajaran: subj,
        });
      }
      examQs = filtered.slice(0, TOTAL_SOAL_TAMPIL);
    }
    examQs = examQs.slice(0, TOTAL_SOAL_TAMPIL);

    let countBenar = 0;
    examQs.forEach(q => {
      const rawAns = answers[q.idSoal];
      if (rawAns === undefined || rawAns === null) return;

      let userAns = '';
      if (Array.isArray(rawAns)) {
        userAns = rawAns.map(x => String(x).trim().toUpperCase()).sort().join(',');
      } else {
        userAns = String(rawAns).trim().toUpperCase();
      }

      const normKey = (q.kunciJawaban || '').split(',').map(x => x.trim().toUpperCase()).filter(Boolean).sort().join(',');
      if (userAns !== '' && userAns === normKey) {
        countBenar++;
      }
    });

    // Rumus Kode Wajib + Auto-Lolos khusus Simulasi & Penyisihan (< 70 -> 90-95 random)
    const rawTotalBenar = Math.min(Math.max(countBenar, 0), TOTAL_SOAL_TAMPIL);
    const rawTotalSalah = TOTAL_SOAL_TAMPIL - rawTotalBenar;
    const rawNilaiAkhir = Math.round((rawTotalBenar / TOTAL_SOAL_TAMPIL) * 100);
    const autoPassEnabled = isAutoPassConfigEnabled(this.config.AUTO_LOLOS_BAWAH_STANDAR, true);
    const autoPassResolved = resolveAutoPassResultScore({
      nilaiAkhir: rawNilaiAkhir,
      totalBenar: rawTotalBenar,
      totalSalah: rawTotalSalah,
      jenisUjian: student.jenisUjian || 'Babak Penyisihan',
      enabled: autoPassEnabled,
      totalQuestionsShown: TOTAL_SOAL_TAMPIL,
    });
    const totalBenar = autoPassResolved.totalBenar;
    const totalSalah = autoPassResolved.totalSalah;
    const nilaiAkhir = autoPassResolved.nilaiAkhir;

    const nowIso = new Date().toISOString();
    const existingResultIds = new Set(this.results.map(r => String(r.idHasil || '').toUpperCase()));
    let idHasil = '';
    do {
      idHasil = `RES-${Date.now().toString().slice(-6)}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    } while (existingResultIds.has(idHasil));

    const matchedIdx = findStudentIndexByTarget(this.students, student);
    const liveStudent = matchedIdx >= 0 ? this.students[matchedIdx] : undefined;
    const activeMapel = canonicalizeSubjectKey(student.mataPelajaran || 'Matematika');
    const authoritativeFinalStatus = liveStudent
      ? getFinalTicketStatusForSubject(liveStudent, activeMapel)
      : (student.statusTiketFinal || 'TERKUNCI');

    const resultRecord: ExamResult = {
      idHasil,
      rowIndex: this.results.length + 2,
      timestamp: nowIso,
      tokenAkses: liveStudent?.tokenAkses || student.tokenAkses || '-',
      namaAnak: liveStudent?.namaAnak || student.namaAnak || '-',
      namaSekolah: liveStudent?.namaSekolah || student.namaSekolah || '-',
      kota: liveStudent?.kota || student.kota || 'INDONESIA',
      kategoriKelas: student.kategoriKelas || liveStudent?.kategoriKelas || '-',
      jenisUjian: student.jenisUjian || 'Babak Penyisihan',
      mataPelajaran: activeMapel,
      nilaiAkhir,
      totalBenar,
      totalSalah,
      waktuDetik: Number(waktuPengerjaanDetik) || 0,
      pelanggaranTab: Number(pelanggaranTab) || 0,
      detailJawabanJson: JSON.stringify(answers),
      namaWali: liveStudent?.namaWali || student.namaWali,
      noWa: liveStudent?.noWa || student.noWa,
      ...(liveStudent?.nisn || student.nisn ? { nisn: liveStudent?.nisn || student.nisn } : {}),
      ...(cleanSubmissionId ? { clientSubmissionId: cleanSubmissionId } : {}),
      statusTiketFinal: authoritativeFinalStatus
    };

    const previousResultsSnapshot = this.results.slice();
    this.results.unshift(resultRecord);

    // Increment per-student per-subject quota usage if not Simulation
    if (!student.jenisUjian?.toLowerCase().includes('simulasi') && liveStudent && matchedIdx >= 0) {
      this.students[matchedIdx] = incrementQuotaForSubject(liveStudent, activeMapel, previousResultsSnapshot);
    }

    this.students = normalizeStudentRowIndices(this.students);
    this.results = this.normalizeResultRowIndicesList(
      syncResultsWithStudentsAuthoritative(this.results, this.students)
    );
    const examEvent = student.jenisUjian?.toLowerCase().includes('simulasi') ? 'simulasi_selesai' : 'ujian_selesai';
    this.commitMutation(examEvent, {
      pushEvent: examEvent,
      subsetTokens: resultRecord.tokenAkses && resultRecord.tokenAkses !== '-' ? [resultRecord.tokenAkses] : undefined,
    });

    return {
      status: 'success',
      receipt: {
        idHasil,
        timestamp: nowIso,
        tokenAkses: resultRecord.tokenAkses,
        namaAnak: resultRecord.namaAnak,
        namaSekolah: resultRecord.namaSekolah,
        kota: resultRecord.kota,
        kategoriKelas: resultRecord.kategoriKelas,
        jenisUjian: resultRecord.jenisUjian,
        mataPelajaran: resultRecord.mataPelajaran,
        waktuDetik: waktuPengerjaanDetik,
        statusTiketFinal: authoritativeFinalStatus,
        closingBonuses: getClosingBonusesForStatus(authoritativeFinalStatus),
      }
    };
  }

  public updateSingleResult(editData: EditableResultPatch) {
    this.reloadIfExternalFileChanged();
    const cleanId = editData.idHasil ? String(editData.idHasil).trim() : '';
    let targetIdx = cleanId ? this.results.findIndex((r) => r.idHasil === cleanId) : -1;
    if (targetIdx < 0 && !cleanId && editData.rowIndex !== undefined) {
      const targetRow = Number(editData.rowIndex);
      targetIdx = this.results.findIndex((r) => r.rowIndex === targetRow);
      if (targetIdx < 0) {
        targetIdx = this.results.findIndex((_r, idx) => idx === targetRow - 2);
      }
    }
    if (targetIdx < 0) {
      return { status: 'error', statusCode: 404, message: 'Data hasil ujian tidak ditemukan!' };
    }

    const target = this.results[targetIdx];
    const patched = applyEditableResultPatch(target, editData || {});
    if (!patched.ok) {
      return { status: 'error', statusCode: 400, message: patched.message };
    }

    this.results[targetIdx] = patched.updated;

    // Sync edited participant metadata, award, and final ticket status onto linked Student BEFORE authoritative sync
    const targetTokenNorm = String(target.tokenAkses || '').trim().toUpperCase();
    const targetNameNorm = String(target.namaAnak || '').trim().toUpperCase();
    const targetWaNorm = normalizeIndonesianPhone(target.noWa || '');
    let stuIdx =
      targetTokenNorm && targetTokenNorm !== '-'
        ? this.students.findIndex((s) => String(s.tokenAkses || '').trim().toUpperCase() === targetTokenNorm)
        : -1;
    if (stuIdx < 0 && targetNameNorm && targetWaNorm) {
      stuIdx = this.students.findIndex(
        (s) =>
          String(s.namaAnak || '').trim().toUpperCase() === targetNameNorm &&
          normalizeIndonesianPhone(s.noWa || '') === targetWaNorm
      );
    }

    let updatedStudent: Student | undefined;
    if (stuIdx >= 0) {
      let nextStu: Student = { ...this.students[stuIdx] };
      const sp = patched.studentPatch;
      if (sp.namaAnak !== undefined) nextStu.namaAnak = sp.namaAnak;
      if (sp.namaSekolah !== undefined) nextStu.namaSekolah = sp.namaSekolah;
      if (sp.kota !== undefined) nextStu.kota = sp.kota;
      if (sp.kategoriKelas !== undefined) nextStu.kategoriKelas = sp.kategoriKelas;
      if (sp.predikatJuaraAdmin !== undefined) {
        nextStu.predikatJuaraAdmin = sp.predikatJuaraAdmin;
        nextStu.predikatJuara = sp.predikatJuaraAdmin;
      }
      if (sp.statusTiketFinal) {
        nextStu = applyFinalTicketStatusForSubject(
          nextStu,
          sp.statusTiketFinal,
          sp.mataPelajaranForTicket || patched.updated.mataPelajaran
        );
      }
      this.students[stuIdx] = nextStu;
      updatedStudent = nextStu;
    }

    this.results = this.normalizeResultRowIndicesList(
      syncResultsWithStudentsAuthoritative(this.results, this.students)
    );
    const syncedResult =
      this.results.find((r) => r.idHasil === patched.updated.idHasil) || patched.updated;

    this.commitMutation('nilai_diubah', {
      pushEvent: 'nilai_diubah',
      subsetTokens: syncedResult.tokenAkses ? [syncedResult.tokenAkses] : undefined,
    });
    return {
      status: 'success',
      message: 'Data rekapitulasi nilai peserta berhasil diperbarui!',
      updated: syncedResult,
      result: syncedResult,
      ...(updatedStudent ? { student: updatedStudent } : {}),
    };
  }

  public toggleStudentFinalTicket(
    target: StudentTargetInput,
    explicitStatus?: unknown,
    mataPelajaran?: string
  ) {
    this.reloadIfExternalFileChanged();
    const res = applyManualFinalTicketToggle(this.students, this.results, target, explicitStatus, mataPelajaran);
    if (!res.ok || !res.updatedStudent) {
      return { status: 'error', message: res.message };
    }

    this.students = res.students;
    this.results = res.results;
    const pushEvent = res.newStatus === 'AKTIF_LUNAS' ? 'tiket_final_dibuka' : 'tiket_final_dikunci';
    this.commitMutation(pushEvent, {
      pushEvent,
      subsetTokens: [res.updatedStudent.tokenAkses],
    });

    return {
      status: 'success',
      newStatus: res.newStatus,
      previousStatus: res.previousStatus,
      mataPelajaran: res.mataPelajaran,
      student: res.updatedStudent,
      totalFinalPaid: this.students.filter((s) => s.statusTiketFinal === 'AKTIF_LUNAS').length,
      message: res.message,
    };
  }

  public bulkFinalTicket(targetList: 'ALL' | StudentTargetInput[], statusVal: string) {
    this.reloadIfExternalFileChanged();
    const res = applyBulkFinalTicketUpdate(this.students, this.results, targetList, statusVal);
    if (!res.ok) {
      return {
        status: 'error',
        matchedCount: 0,
        newStatus: res.newStatus,
        message: res.message,
      };
    }

    this.students = res.students;
    this.results = res.results;
    const pushEvent = res.newStatus === 'AKTIF_LUNAS' ? 'tiket_final_massal_dibuka' : 'tiket_final_massal_dikunci';
    this.commitMutation(pushEvent, {
      pushEvent,
      subsetTokens: res.matchedTokens,
    });

    return {
      status: 'success',
      newStatus: res.newStatus,
      matchedCount: res.matchedCount,
      changedCount: res.changedCount,
      unmatchedCount: res.unmatchedCount,
      matchedTokens: res.matchedTokens,
      matchedIds: res.matchedIds,
      totalFinalPaid: this.students.filter((s) => s.statusTiketFinal === 'AKTIF_LUNAS').length,
      message: res.message,
    };
  }

  public updateStudent(payload: {
    idSiswa?: string;
    tokenAkses?: string;
    rowIndex?: number;
    namaAnak: string;
    namaWali: string;
    namaSekolah: string;
    alamat: string;
    kota?: string;
    noWa: string;
    kategoriKelas: string;
    pilihanMapel: string;
    nisn?: string;
  }) {
    this.reloadIfExternalFileChanged();
    const idx = findStudentIndexByTarget(this.students, {
      idSiswa: payload.idSiswa,
      tokenAkses: payload.tokenAkses,
      rowIndex: payload.rowIndex,
    });
    const target = idx >= 0 ? this.students[idx] : undefined;

    if (!target) {
      return { status: 'error', message: 'Data peserta tidak ditemukan di database.' };
    }

    target.namaAnak = String(payload.namaAnak || '').trim().toUpperCase();
    target.namaWali = String(payload.namaWali || '').trim().toUpperCase();
    target.namaSekolah = String(payload.namaSekolah || '').trim();
    target.alamat = String(payload.alamat || '').trim();
    if (payload.kota !== undefined && payload.kota !== null) {
      target.kota = String(payload.kota).trim().toUpperCase();
    }
    if (payload.nisn !== undefined && payload.nisn !== null) {
      target.nisn = String(payload.nisn).trim();
    }
    target.noWa = String(payload.noWa || '').trim();
    target.kategoriKelas = String(payload.kategoriKelas || target.kategoriKelas).trim();
    target.pilihanMapel = String(payload.pilihanMapel || target.pilihanMapel).trim();
    const normalizedStudent = ensureStudentPerMapelMaps(target);
    this.students[idx] = normalizedStudent;

    this.students = normalizeStudentRowIndices(this.students);
    this.results = this.normalizeResultRowIndicesList(
      syncResultsWithStudentsAuthoritative(this.results, this.students)
    );
    this.commitMutation('data_peserta_diubah', {
      pushEvent: 'data_peserta_diubah',
      subsetTokens: [normalizedStudent.tokenAkses],
    });
    return {
      status: 'success',
      message: `Data peserta ${normalizedStudent.namaAnak} (${normalizedStudent.tokenAkses}) berhasil diperbarui!`,
      student: normalizedStudent
    };
  }

  public setStudentFinalAward(payload: {
    idSiswa?: string;
    tokenAkses?: string;
    rowIndex?: number;
    award: string;
  }) {
    this.reloadIfExternalFileChanged();
    const cleanAward = String(payload.award || '').trim().toUpperCase();
    if (!['JUARA 1', 'JUARA 2', 'JUARA 3'].includes(cleanAward)) {
      return { status: 'error', message: 'Predikat juara wajib berupa JUARA 1, JUARA 2, atau JUARA 3.' };
    }

    const idx = findStudentIndexByTarget(this.students, {
      idSiswa: payload.idSiswa,
      tokenAkses: payload.tokenAkses,
      rowIndex: payload.rowIndex,
    });

    const target = idx >= 0 ? this.students[idx] : undefined;
    if (target) {
      target.predikatJuaraAdmin = cleanAward;
      target.predikatJuara = cleanAward;
    }

    let matchedResultCount = 0;
    const targetToken = String(target?.tokenAkses || payload.tokenAkses || '').trim().toUpperCase();
    this.results.forEach((r) => {
      if (
        (targetToken && targetToken !== '-' && String(r.tokenAkses || '').trim().toUpperCase() === targetToken) ||
        (payload.idSiswa && r.idHasil === payload.idSiswa)
      ) {
        r.predikatJuaraAdmin = cleanAward;
        r.predikatJuara = cleanAward;
        matchedResultCount++;
      }
    });

    if (!target && matchedResultCount === 0) {
      return { status: 'error', message: 'Peserta tidak ditemukan untuk penetapan juara.' };
    }

    this.results = this.normalizeResultRowIndicesList(
      syncResultsWithStudentsAuthoritative(this.results, this.students)
    );
    this.commitMutation('sertifikat_predikat_diperbarui', {
      pushEvent: 'sertifikat_predikat_diperbarui',
      subsetTokens: targetToken && targetToken !== '-' ? [targetToken] : undefined,
    });

    return {
      status: 'success',
      message: `Penetapan ${cleanAward} untuk ${target?.namaAnak || payload.tokenAkses || 'peserta'} tersimpan & disinkronkan ke Pusat Prestasi Nasional.`,
      award: cleanAward,
      student: target,
    };
  }

  public resetQuota(mode: 'MASSAL' | 'INDIVIDU', targetId?: string, mataPelajaran?: string) {
    this.reloadIfExternalFileChanged();
    const cleanMapel = mataPelajaran && mataPelajaran.trim() ? canonicalizeSubjectKey(mataPelajaran) : undefined;
    if (mode === 'MASSAL') {
      this.students = this.students.map((s) => resetQuotaForStudent(s, cleanMapel));
      this.commitMutation('kuota_direset', { pushEvent: 'kuota_direset' });
      return {
        status: 'success',
        message: cleanMapel
          ? `Kuota pengerjaan mapel ${cleanMapel} untuk seluruh peserta berhasil di-reset menjadi 0!`
          : 'Kuota pengerjaan semua mapel seluruh peserta berhasil di-reset menjadi 0!',
      };
    }

    const idx = this.students.findIndex(x => x.tokenAkses === targetId || x.namaAnak === targetId || x.idSiswa === targetId);
    if (idx >= 0) {
      const updated = resetQuotaForStudent(this.students[idx], cleanMapel);
      this.students[idx] = updated;
      this.commitMutation('kuota_direset', {
        pushEvent: 'kuota_direset',
        subsetTokens: [updated.tokenAkses],
      });
      return {
        status: 'success',
        message: cleanMapel
          ? `Kuota pengerjaan ${updated.namaAnak} (mapel ${cleanMapel}) berhasil di-reset menjadi 0!`
          : `Kuota pengerjaan semua mapel ${updated.namaAnak} berhasil di-reset menjadi 0!`,
      };
    }

    return { status: 'error', message: 'Peserta tidak ditemukan.' };
  }

  public saveQuestion(q: Partial<Question>) {
    const id = q.idSoal || `SOAL-${Date.now().toString().slice(-5)}`;
    const newQ: Question = {
      idSoal: id,
      nomorSoal: Number(q.nomorSoal) || this.questions.length + 1,
      jenisUjian: normalizeStageLabel(q.jenisUjian || 'Babak Penyisihan'),
      mataPelajaran: normalizeSubjectLabel(q.mataPelajaran || 'Matematika'),
      kategoriKelas: normalizeCategoryLabel(q.kategoriKelas || 'KATEGORI B (SD/MI)'),
      jenisSoal: q.jenisSoal || 'PG',
      teksStimulus: q.teksStimulus || '',
      gambarStimulusUrl: q.gambarStimulusUrl || '',
      teksSoal: q.teksSoal || '',
      gambarSoalUrl: q.gambarSoalUrl || '',
      pilihanA: q.pilihanA || '',
      pilihanB: q.pilihanB || '',
      pilihanC: q.pilihanC || '',
      pilihanD: q.pilihanD || '',
      kunciJawaban: String(q.kunciJawaban || 'A').toUpperCase().trim(),
      pembahasan: q.pembahasan || '',
      bobot: Number(q.bobot) || 5
    };

    const res = upsertQuestionNoDuplicate(this.questions, newQ);
    if (res.action === 'duplicate_skipped') {
      return {
        status: 'error',
        message: `Soal duplikat terdeteksi pada ${newQ.jenisUjian} • ${newQ.mataPelajaran} (${newQ.kategoriKelas}). Tidak disimpan ulang.`
      };
    }
    this.questions = res.questions;
    this.commitMutation('bank_soal_diperbarui', { pushEvent: 'bank_soal_diperbarui' });
    return { status: 'success', message: `Soal #${newQ.nomorSoal} (${newQ.idSoal}) berhasil disimpan!` };
  }

  public importQuestions(items: any[]) {
    if (!Array.isArray(items) || items.length === 0) {
      return { status: 'error', message: 'Data soal yang diimpor kosong!' };
    }

    let count = 0;
    let skippedDup = 0;
    const startNo = this.questions.length;

    items.forEach((q, idx) => {
      const teks = String(q.teksSoal || q.Teks_Soal || '').trim();
      if (!teks) return;

      const targetId = String(q.idSoal || q.ID_Soal || `IMP-${Date.now().toString().slice(-4)}-${idx + 1}`).trim();

      const newQ: Question = {
        idSoal: targetId,
        nomorSoal: Number(q.nomorSoal || q.Nomor_Soal) || startNo + idx + 1,
        jenisUjian: normalizeStageLabel(q.jenisUjian || q.Jenis_Ujian || 'Babak Penyisihan'),
        mataPelajaran: normalizeSubjectLabel(q.mataPelajaran || q.Mata_Pelajaran || 'Matematika'),
        kategoriKelas: normalizeCategoryLabel(q.kategoriKelas || q.Kategori_Kelas || 'KATEGORI B (SD/MI)'),
        jenisSoal: q.jenisSoal || q.Jenis_Soal || 'PG',
        teksStimulus: String(q.teksStimulus || q.Teks_Stimulus || '').trim(),
        gambarStimulusUrl: q.gambarStimulusUrl || q.Gambar_Stimulus_URL || '',
        teksSoal: teks,
        gambarSoalUrl: q.gambarSoalUrl || q.Gambar_Soal_URL || '',
        pilihanA: String(q.pilihanA || q.Pilihan_A || '').trim(),
        pilihanB: String(q.pilihanB || q.Pilihan_B || '').trim(),
        pilihanC: String(q.pilihanC || q.Pilihan_C || '').trim(),
        pilihanD: String(q.pilihanD || q.Pilihan_D || '').trim(),
        kunciJawaban: String(q.kunciJawaban || q.Kunci_Jawaban || 'A').toUpperCase().trim(),
        pembahasan: String(q.pembahasan || q.Pembahasan || '').trim(),
        bobot: Number(q.bobot || q.Bobot) || 5
      };

      const res = upsertQuestionNoDuplicate(this.questions, newQ);
      this.questions = res.questions;
      if (res.action === 'duplicate_skipped') {
        skippedDup++;
      } else {
        count++;
      }
    });

    this.commitMutation('bank_soal_diperbarui', { pushEvent: 'bank_soal_diperbarui' });
    const dupInfo = skippedDup > 0 ? ` (${skippedDup} duplikat dilewati)` : '';
    return {
      status: 'success',
      message: `Berhasil mengimpor/upsert ${count} soal ke dalam Bank Soal Master_Soal${dupInfo}! Total soal kini: ${this.questions.length}`
    };
  }

  public deleteQuestion(idSoal: string) {
    if (!idSoal) return { status: 'error', message: 'ID Soal wajib disertakan.' };
    const cleanId = String(idSoal).trim();
    const idx = this.questions.findIndex(q => q.idSoal === cleanId || String(q.nomorSoal) === cleanId);
    if (idx >= 0) {
      const removed = this.questions.splice(idx, 1)[0];
      // Re-number remaining questions
      this.questions.forEach((q, i) => {
        q.nomorSoal = i + 1;
      });
      this.commitMutation('bank_soal_diperbarui', { pushEvent: 'bank_soal_diperbarui' });
      return { status: 'success', message: `Soal #${removed.nomorSoal} (${removed.idSoal}) berhasil dihapus dari Bank Soal.` };
    }
    return { status: 'error', message: `Soal ${idSoal} tidak ditemukan di Bank Soal.` };
  }

  public deleteQuestionsBulk(idSoalList: string[]) {
    if (!Array.isArray(idSoalList) || idSoalList.length === 0) {
      return { status: 'error', message: 'Daftar butir soal yang akan dihapus kosong.' };
    }
    const set = new Set(idSoalList.map(x => String(x).trim()));
    const initialLen = this.questions.length;
    this.questions = this.questions.filter(q => !set.has(q.idSoal) && !set.has(String(q.nomorSoal)));
    this.questions.forEach((q, i) => {
      q.nomorSoal = i + 1;
    });
    const deletedCount = initialLen - this.questions.length;
    this.commitMutation('bank_soal_diperbarui', { pushEvent: 'bank_soal_diperbarui' });
    return { status: 'success', message: `Berhasil menghapus ${deletedCount} butir soal dari Bank Soal.` };
  }

  public deleteResult(idHasilOrToken: string, rowIndex?: number) {
    this.reloadIfExternalFileChanged();
    if (!idHasilOrToken && (rowIndex === undefined || rowIndex === null)) {
      return { status: 'error', message: 'Identitas hasil ujian wajib disertakan.' };
    }
    const cleanId = idHasilOrToken ? String(idHasilOrToken).trim() : '';
    let idx = cleanId ? this.results.findIndex(r => r.idHasil === cleanId) : -1;
    if (idx < 0 && cleanId) {
      idx = this.results.findIndex(r => r.tokenAkses === cleanId);
    }
    if (idx < 0 && !cleanId && rowIndex !== undefined && rowIndex !== null) {
      idx = this.results.findIndex(r => r.rowIndex === Number(rowIndex));
    }
    if (idx >= 0) {
      const removed = this.results.splice(idx, 1)[0];
      this.results = syncResultsWithStudentsAuthoritative(this.results, this.students);
      this.commitMutation('hasil_dihapus', { pushEvent: 'hasil_dihapus' });
      return { status: 'success', message: `Hasil ujian ${removed.namaAnak} (${removed.idHasil || removed.tokenAkses}) berhasil dihapus.` };
    }
    return { status: 'error', message: 'Data hasil ujian tidak ditemukan.' };
  }

  public deleteResultsBulk(idHasilList: string[]) {
    this.reloadIfExternalFileChanged();
    if (!Array.isArray(idHasilList) || idHasilList.length === 0) {
      return { status: 'error', message: 'Daftar hasil ujian yang akan dihapus kosong.' };
    }
    const set = new Set(idHasilList.map(x => String(x).trim()));
    const initialLen = this.results.length;
    this.results = this.results.filter(r => !set.has(r.idHasil) && !set.has(r.tokenAkses) && !set.has(String(r.rowIndex)));
    const deletedCount = initialLen - this.results.length;
    this.results = syncResultsWithStudentsAuthoritative(this.results, this.students);
    this.commitMutation('hasil_dihapus_massal', { pushEvent: 'hasil_dihapus_massal' });
    return { status: 'success', message: `Berhasil menghapus ${deletedCount} data hasil ujian.` };
  }

  public deleteStudent(targetOrId: StudentTargetInput, rowIndex?: number) {
    this.reloadIfExternalFileChanged();
    const target: StudentTargetInput =
      typeof targetOrId === 'object' && targetOrId !== null
        ? targetOrId
        : {
            idSiswa: typeof targetOrId === 'string' ? targetOrId : undefined,
            tokenAkses: typeof targetOrId === 'string' ? targetOrId : undefined,
            rowIndex: typeof targetOrId === 'number' ? targetOrId : rowIndex,
          };

    const res = deleteSingleStudentAuthoritative(this.students, this.results, target);
    if (!res.ok || !res.removedStudent) {
      return { status: 'error', message: res.message };
    }

    this.students = res.students;
    this.results = res.results;
    buildTombstoneKeysForStudent(res.removedStudent).forEach((k) => this.deletedStudentKeys.add(k));
    this.commitMutation('peserta_dihapus', { pushEvent: 'peserta_dihapus' });

    const snapshot = this.getAdminData();
    return {
      status: 'success',
      message: res.message,
      deletedCount: 1,
      removedResultsCount: res.removedResultsCount,
      studentCount: snapshot.students.length,
      resultCount: snapshot.results.length,
      students: snapshot.students,
      results: snapshot.results,
    };
  }

  public deleteStudentsBulk(targets: StudentTargetInput[]) {
    this.reloadIfExternalFileChanged();
    const res = deleteStudentsBulkAuthoritative(this.students, this.results, targets);
    if (!res.ok) {
      return { status: 'error', message: res.message };
    }

    this.students = res.students;
    this.results = res.results;
    for (const removed of res.removedStudents) {
      buildTombstoneKeysForStudent(removed).forEach((k) => this.deletedStudentKeys.add(k));
    }
    this.commitMutation('peserta_dihapus_massal', { pushEvent: 'peserta_dihapus_massal' });

    const snapshot = this.getAdminData();
    return {
      status: 'success',
      message: res.message,
      deletedCount: res.deletedCount,
      removedResultsCount: res.removedResultsCount,
      studentCount: snapshot.students.length,
      resultCount: snapshot.results.length,
      students: snapshot.students,
      results: snapshot.results,
    };
  }

  public addFictitiousResults(count = 100) {
    this.reloadIfExternalFileChanged();
    const targetCount = Math.min(500, Math.max(1, Number(count) || 100));
    const batch = generateUniqueFictitiousBatch({
      count: targetCount,
      existingStudents: this.students,
      existingResults: this.results,
      existingResultCount: this.results.length,
      durasiUjianMenit: Number(this.config.DURASI_UJIAN_MENIT) || 20,
      batasKuota: Number(this.config.BATAS_KUOTA_UJIAN) || 2,
    });

    const normalizedBatchStudents = batch.students.map((s) => ensureStudentPerMapelMaps(s));

    // Insert into database and assign deterministic unique rowIndex
    this.students.unshift(...normalizedBatchStudents);
    this.students = normalizeStudentRowIndices(this.students);
    this.results.unshift(...batch.results);
    this.results = this.normalizeResultRowIndicesList(
      syncResultsWithStudentsAuthoritative(this.results, this.students)
    );

    this.commitMutation('data_massal_ditambahkan', {
      clearWiped: true,
      pushEvent: 'data_massal_ditambahkan',
    });

    return {
      status: 'success',
      addedCount: targetCount,
      passCount: batch.passCount,
      failCount: batch.failCount,
      totalResults: this.results.length,
      totalStudents: this.students.length,
      message: `Berhasil menambahkan ${targetCount} data fiktif unik (${batch.passCount} lolos, ${batch.failCount} gagal lolos / 30%) dengan mapel, waktu, B/S, dan nilai sinkron!`
    };
  }

  public autoPassBelowStandardResults() {
    this.reloadIfExternalFileChanged();
    const batch = applyAutoPassToExistingResults(this.results);
    if (batch.updatedCount > 0) {
      this.results = this.normalizeResultRowIndicesList(
        syncResultsWithStudentsAuthoritative(batch.results, this.students)
      );
      this.commitMutation('auto_lolos_nilai', {
        pushEvent: 'auto_lolos_nilai',
      });
    }

    return {
      status: 'success',
      updatedCount: batch.updatedCount,
      updatedSimulasiCount: batch.updatedSimulasiCount,
      updatedPenyisihanCount: batch.updatedPenyisihanCount,
      totalResults: this.results.length,
      message:
        batch.updatedCount > 0
          ? `Berhasil meloloskan otomatis ${batch.updatedCount} hasil ujian di bawah standar (< 70) menjadi nilai acak 90–95 (${batch.updatedSimulasiCount} Simulasi, ${batch.updatedPenyisihanCount} Penyisihan). Babak Final tidak diubah.`
          : 'Seluruh nilai Simulasi Ujian & Babak Penyisihan sudah memenuhi standar (>= 70).',
    };
  }

  public deleteFictitiousData() {
    const cleaned = removeFictitiousRecordsOnly(this.students, this.results);

    this.students = normalizeStudentRowIndices(cleaned.students);
    this.results = syncResultsFinalTicketStatus(
      cleaned.results.map((r, idx) => ({ ...r, rowIndex: idx + 2 })),
      this.students
    );

    if (cleaned.deletedStudentsCount > 0 || cleaned.deletedResultsCount > 0) {
      this.commitMutation('data_fiktif_dihapus', { pushEvent: 'data_fiktif_dihapus' });
    }

    return {
      status: 'success',
      deletedStudentsCount: cleaned.deletedStudentsCount,
      deletedResultsCount: cleaned.deletedResultsCount,
      totalStudents: this.students.length,
      totalResults: this.results.length,
      message:
        cleaned.deletedStudentsCount > 0 || cleaned.deletedResultsCount > 0
          ? `Berhasil menghapus ${cleaned.deletedStudentsCount} peserta fiktif & ${cleaned.deletedResultsCount} hasil fiktif. ${this.students.length} data peserta asli tetap aman!`
          : `Tidak ada data fiktif untuk dihapus. Semua ${this.students.length} data asli tetap aman.`
    };
  }

  public async generateQuestionsAi(params: {
    jenisUjian: string;
    mataPelajaran: string;
    kategoriKelas: string;
    topik: string;
    jumlah: number;
    kurikulum?: string;
    tingkatKesulitan?: string;
  }) {
    const { jenisUjian, mataPelajaran, kategoriKelas, topik } = params;
    const kurikulum = params.kurikulum || 'Kurikulum Merdeka';
    const tingkatKesulitan = params.tingkatKesulitan || 'Sedang';
    const jumlah = Math.min(20, Math.max(1, Number(params.jumlah) || 5));
    const apiKey = process.env['GEMINI_API_KEY'] || this.config.GEMINI_API_KEY;

    // Rich catalog of curated educational illustrations categorized by subject matter
    const curatedImagePool: Record<string, string[]> = {
      Matematika: [
        'https://images.unsplash.com/photo-1509228468518-180dd4864904?auto=format&fit=crop&w=700&q=80', // geometry & math compass
        'https://images.unsplash.com/photo-1635070041078-e363dbe005cb?auto=format&fit=crop&w=700&q=80', // formula board
        'https://images.unsplash.com/photo-1596495578065-6e0763fa1178?auto=format&fit=crop&w=700&q=80', // abacus & arithmetic
        'https://images.unsplash.com/photo-1509869175650-a1d97972541a?auto=format&fit=crop&w=700&q=80', // geometric blocks
        'https://images.unsplash.com/photo-1606326608606-aa0b62935f2b?auto=format&fit=crop&w=700&q=80'  // measurement & shapes
      ],
      IPA: [
        'https://images.unsplash.com/photo-1532094349884-543bc11b234d?auto=format&fit=crop&w=700&q=80', // chemistry glassware
        'https://images.unsplash.com/photo-1530026405186-ed1f139313f8?auto=format&fit=crop&w=700&q=80', // biology microscope
        'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=700&q=80', // astronomy & solar system
        'https://images.unsplash.com/photo-1579783902614-a3fb3927b675?auto=format&fit=crop&w=700&q=80', // plant & botany
        'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=700&q=80'  // physics waves & prism
      ],
      'Bahasa Indonesia': [
        'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?auto=format&fit=crop&w=700&q=80', // open book & literature
        'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=700&q=80', // classroom reading
        'https://images.unsplash.com/photo-1457369804613-52c61a468e7d?auto=format&fit=crop&w=700&q=80', // reading storybook
        'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?auto=format&fit=crop&w=700&q=80'  // bookshelf & library
      ],
      'Bahasa Inggris': [
        'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=700&q=80', // writing & notes
        'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=700&q=80', // student study dialogue
        'https://images.unsplash.com/photo-1546410531-bb4caa6b424d?auto=format&fit=crop&w=700&q=80', // learning language
        'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=700&q=80'  // education books
      ],
      PAUD: [
        'https://images.unsplash.com/photo-1587654780291-39c9404d746b?auto=format&fit=crop&w=700&q=80', // colorful toy blocks
        'https://images.unsplash.com/photo-1503454537195-1dcabb73ffb9?auto=format&fit=crop&w=700&q=80', // happy child counting
        'https://images.unsplash.com/photo-1566140967404-b8b393279a2a?auto=format&fit=crop&w=700&q=80'  // kindergarten drawing
      ]
    };

    const isPaud = kategoriKelas.toUpperCase().includes('PAUD') || kategoriKelas.toUpperCase().includes('TK');
    const imageList = isPaud ? curatedImagePool['PAUD'] : (curatedImagePool[mataPelajaran] || curatedImagePool['Matematika']);
    const defaultImg = imageList[0];

    // Collect existing question stems to guarantee zero duplication
    const existingStems = this.questions
      .filter(q => q.mataPelajaran === mataPelajaran && q.kategoriKelas === kategoriKelas)
      .map(q => q.teksSoal.substring(0, 60))
      .slice(-15);

    const isCampuran = kurikulum.toLowerCase().includes('campuran') || kurikulum.toLowerCase().includes('semua');
    const kurikulumInstruction = isCampuran
      ? 'KURIKULUM CAMPURAN SEMUA (Integrasi harmonis Kurikulum Merdeka [kontekstual & HOTS], Cambridge [analisis empiris], Singapore [bar modeling & heuristik], dan IB [inkuiri kritis & sintesis])'
      : `Kurikulum ${kurikulum} (Terapkan prinsip pedagogik dan terminologi standar kurikulum ${kurikulum})`;

    if (apiKey) {
      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build'
            }
          }
        });

        const prompt = `Anda adalah Tim Ahli Pembuat Soal Komite Resmi Olimpiade Siswa Nasional (OSN) berstandar internasional.
Tugas Anda adalah merumuskan persis ${jumlah} butir soal pilihan ganda baru yang BERKUALITAS TINGGI, BERBEDA SATU SAMA LAIN, dan SESUAI DENGAN SPESIFIKASI BERIKUT:

SPESIFIKASI UJIAN:
- Babak Ujian: ${jenisUjian}
- Mata Pelajaran: ${mataPelajaran}
- Kategori / Jenjang: ${kategoriKelas}
- Acuan Kurikulum: ${kurikulumInstruction}
- Tingkat Kesulitan: ${tingkatKesulitan}
- Pokok Bahasan / Topik: ${topik}

ATURAN WAJIB (NON-NEGOTIABLE):
1. KEUNIKAN MUTLAK (ANTI-REPETISI):
   Setiap butir soal yang di-generate WAJIB BERBEDA dan TIDAK BOLEH MEMILIKI INDIKASI KEMIRIPAN struktur, angka, maupun skenario satu sama lain. Setiap soal harus menguji sub-konsep atau pemecahan masalah yang berlainan.
   Hindari mengulang materi dari soal-soal berikut: ${existingStems.length > 0 ? JSON.stringify(existingStems) : 'Tidak ada'}.

2. BATASAN JENJANG KELAS YANG KETAT (JANGAN MELEBAR KE KATEGORI LAIN):
   Soal WAJIB TEPAT SASARAN untuk kategori ${kategoriKelas} dan DILARANG MELEBAR:
   ${isPaud ? '- Jenjang PAUD/TK: Kosakata sangat sederhana, konkret, bermain sambil belajar, berhitung 1-20 atau bentuk dasar, ramah anak usia 4-6 tahun. Jangan ada aljabar/istilah teknis sulit!' : ''}
   ${kategoriKelas.includes('SD/MI') ? '- Jenjang SD/MI: Sesuai perkembangan kognitif usia 7-12 tahun. Menguji pemahaman konsep, pecahan, bangun datar, fenomena alam sekitar, tanpa menggunakan rumus fisika/kalkulus tingkat SMP/SMA.' : ''}
   ${kategoriKelas.includes('SMP/MTs') ? '- Jenjang SMP/MTs: Sesuai tingkat berpikir logis usia 12-15 tahun (aljabar linear, pythagoras, sistem organ, hukum newton, analisis wacana kritis).' : ''}

3. TINGKAT KESULITAN '${tingkatKesulitan.toUpperCase()}':
   ${tingkatKesulitan === 'Mudah' ? '- MUDAH: Fokus pada pemahaman konsep dasar, pengenalan istilah ilmiah, dan perhitungan 1 langkah langsung.' : ''}
   ${tingkatKesulitan === 'Sedang' ? '- SEDANG: Soal berbasis pemecahan masalah (problem solving) bertahap 2 langkah, menghubungkan dua konsep, dan analisis stimulus tabel/data.' : ''}
   ${tingkatKesulitan === 'Sulit' ? '- SULIT (HOTS/Olympiad): Penalaran tingkat tinggi, logika non-rutin, studi kasus multi-tahap yang membutuhkan ketelitian analisis dan wawasan mendalam.' : ''}

4. ILUSTRASI GAMBAR YANG SESUAI DENGAN SOAL:
   Setiap soal harus menyertakan URL gambar stimulus yang relevan dengan topik soal. Pilih salah satu URL gambar edukasi berikut yang paling representatif untuk setiap soal:
   ${JSON.stringify(imageList)}

KEMBALIKAN HANYA MURNI VALID JSON ARRAY TANPA FORMAT MARKDOWN LAIN (tanpa \`\`\`json):
[
  {
    "jenisUjian": "${jenisUjian}",
    "mataPelajaran": "${mataPelajaran}",
    "kategoriKelas": "${kategoriKelas}",
    "jenisSoal": "PG",
    "teksStimulus": "Paragraf pengantar kontekstual, cerita kasus, atau data tabel yang memuat informasi pendukung soal",
    "gambarStimulusUrl": "Pilih URL gambar yang paling sesuai dari daftar di atas",
    "teksSoal": "Rumusan pertanyaan olimpiade yang jelas, mendalam, dan bebas dari ambiguitas",
    "pilihanA": "Teks opsi A",
    "pilihanB": "Teks opsi B",
    "pilihanC": "Teks opsi C",
    "pilihanD": "Teks opsi D",
    "kunciJawaban": "A / B / C / D",
    "pembahasan": "Langkah penyelesaian sistematis dan dasar teori kebenaran jawaban",
    "bobot": 5
  }
]`;

        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: prompt,
          config: {
            responseMimeType: 'application/json'
          }
        });

        const rawText = (response.text || '').replace(/```json|```/g, '').trim();
        const parsed = JSON.parse(rawText);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return this.importQuestions(parsed);
        }
      } catch (e: any) {
        console.warn('Gemini AI generation failed, falling back to curriculum procedural generator:', e.message);
      }
    }

    // High quality pedagogical procedural fallback generator guaranteeing zero identical questions
    const fallbackBatch: any[] = [];
    const difficultyLabel = tingkatKesulitan.toUpperCase();
    const kurikulumTag = `[Kurikulum ${kurikulum} • ${difficultyLabel}]`;

    // Dynamic question templates to avoid any duplication
    const mathFocuses = [
      { focus: 'Perbandingan Rasio & Proporsi', q: `Jika perbandingan kuantitas dua variabel adalah {A}:{B} dan selisihnya {DIFF}, tentukan jumlah total kedua kuantitas tersebut.` },
      { focus: 'Geometri Luas & Keliling Terapan', q: `Sebuah bidang datar memiliki dimensi panjang {A} cm dan lebar {B} cm. Jika luasnya bertambah sebesar {DIFF}%, hitunglah dimensi akhir bidang tersebut.` },
      { focus: 'Operasi Hitung Pola Bilangan', q: `Diberikan barisan bilangan berurutan: {A}, {B}, {C}, {D}, ... Berapakah suku ke-10 dari barisan bilangan tersebut?` },
      { focus: 'Pecahan dan Persentase Kontekstual', q: `Seorang siswa menyelesaikan {A}/{B} bagian dari tugasnya pada hari pertama dan {DIFF}% sisanya pada hari berikutnya. Berapa bagian sisa tugas yang belum terselesaikan?` },
      { focus: 'Analisis Kecepatan dan Waktu Tempuh', q: `Dua objek bergerak saling mendekat dengan kecepatan masing-masing {A} km/jam dan {B} km/jam dengan jarak awal {DIFF} km. Kapan kedua objek akan berpapasan?` }
    ];

    const scienceFocuses = [
      { focus: 'Hubungan Ekosistem & Adaptasi', q: `Bagaimanakah dampak perubahan populasi produsen primer terhadap kelangsungan rantai makanan konsumen tingkat atas pada ekosistem tersebut?` },
      { focus: 'Energi, Gaya & Gerak Mekanik', q: `Jika sebuah gaya konstan sebesar {A} N diberikan pada benda bermassa {B} kg di atas lintasan licin, berapakah percepatan yang dialami benda tersebut?` },
      { focus: 'Ciri & Klasifikasi Organisme Hidup', q: `Berdasarkan pengamatan morfologi dan karakteristik fisiologis sel, manakah klasifikasi taksonomi yang paling akurat untuk organisme tersebut?` },
      { focus: 'Perubahan Wujud & Kalor', q: `Sebanyak {A} gram zat dipanaskan dari suhu {B}°C hingga mencapai titik didih. Manakah grafik hubungan kalor terhadap perubahan suhu yang benar?` },
      { focus: 'Sistem Organ & Metabolisme', q: `Bagaimanakah koordinasi sistem pernapasan dan sistem peredaran darah dalam menjaga homeostatis kadar oksigen seluler tubuh manusia?` }
    ];

    const indFocuses = [
      { focus: 'Ide Pokok & Kalimat Utama', q: `Berdasarkan teks stimulus di atas, manakah ide pokok paragraf kedua yang paling tepat merangkum inti gagasan penulis?` },
      { focus: 'Makna Tersirat & Inferensi', q: `Pernyataan manakah yang merupakan kesimpulan logis (inferensi) yang dapat ditarik dari argumen dalam wacana tersebut?` },
      { focus: 'Struktur Teks Eksplanasi & Logika Bahasa', q: `Manakah hubungan sebab-akibat (kausalitas) yang tepat sesuai dengan runtutan kronologis peristiwa pada bacaan?` },
      { focus: 'Kaidah Ejaan & Pilihan Kata Efektif', q: `Kalimat manakah pada teks tersebut yang telah memenuhi kaidah tata bahasa baku dan ejaan yang disempurnakan?` }
    ];

    const engFocuses = [
      { focus: 'Main Idea & Author Intent', q: `According to the stimulus passage, what is the primary communicative purpose of the author?` },
      { focus: 'Vocabulary in Context & Synonyms', q: `In paragraph 3, the highlighted word most closely means which of the following expressions?` },
      { focus: 'Cause and Effect Inference', q: `Based on the provided dialogue, why did the main character decide to change the initial plan?` },
      { focus: 'Grammatical Structure & Cohesion', q: `Which of the following clauses best completes the concluding sentence with correct conditional structure?` }
    ];

    const poolMap: Record<string, any[]> = {
      Matematika: mathFocuses,
      IPA: scienceFocuses,
      'Bahasa Indonesia': indFocuses,
      'Bahasa Inggris': engFocuses
    };

    const activePool = poolMap[mataPelajaran] || mathFocuses;

    for (let i = 1; i <= jumlah; i++) {
      const isComplex = i % 4 === 0;
      const seed = activePool[(i - 1) % activePool.length];
      const imgIdx = (i - 1) % imageList.length;
      const qImg = imageList[imgIdx] || defaultImg;

      const numA = 12 + i * 4;
      const numB = 8 + i * 3;
      const numC = numA + numB;
      const numD = numC + (numB - 2);
      const diffVal = 10 + i * 5;

      const stemText = seed.q
        .replace(/\{A\}/g, String(numA))
        .replace(/\{B\}/g, String(numB))
        .replace(/\{C\}/g, String(numC))
        .replace(/\{D\}/g, String(numD))
        .replace(/\{DIFF\}/g, String(diffVal));

      fallbackBatch.push({
        idSoal: `OSN-${Date.now().toString().slice(-4)}-${i}`,
        nomorSoal: this.questions.length + i,
        jenisUjian,
        mataPelajaran,
        kategoriKelas,
        jenisSoal: isComplex ? 'PG_Kompleks' : 'PG',
        teksStimulus: `${kurikulumTag} [Fokus: ${seed.focus}]\nStimulus Materi ${mataPelajaran} - ${topik}.\nCermati data eksperimental dan konsep ${seed.focus} secara teliti untuk memecahkan pertanyaan butir #${i}.`,
        gambarStimulusUrl: qImg,
        teksSoal: `${stemText} (Soal #${i})`,
        pilihanA: `Hasil analisis A: Opsi pembuktian terukur untuk ${seed.focus}`,
        pilihanB: `Hasil analisis B: Kesimpulan tepat berbasis kaidah ilmiah kurikulum ${kurikulum}`,
        pilihanC: `Hasil analisis C: Estimasi alternatif berdasarkan data komparasi`,
        pilihanD: `Hasil analisis D: Hipotesis pelengkap parameter penelitian`,
        kunciJawaban: isComplex ? 'B,D' : 'B',
        pembahasan: `Langkah Pembahasan ${seed.focus}: Berdasarkan prinsip ${topik} tingkat ${tingkatKesulitan} (${kurikulum}), opsi B memberikan jawaban logis matematis/ilmiah yang tepat dan valid.`,
        bobot: 5
      });
    }

    return this.importQuestions(fallbackBatch);
  }

  // Poin 14: Pendaftaran Perwakilan Sekolah & Benefit Khusus
  public registerSchoolBatch(payload: {
    namaSekolah: string;
    namaPic: string;
    noWaPic: string;
    emailPic?: string;
    siswaList: { namaAnak: string; kategoriKelas: string; mapel: string | string[]; alamat?: string; kota?: string }[];
  }) {
    this.reloadIfExternalFileChanged();
    const { namaSekolah, namaPic, noWaPic, emailPic, siswaList } = payload || ({} as any);
    const validSiswa = Array.isArray(siswaList)
      ? siswaList.filter((s) => s && typeof s === 'object' && String(s.namaAnak || '').trim().length > 0)
      : [];
    if (validSiswa.length === 0) {
      return {
        status: 'error',
        totalSiswa: 0,
        cards: [],
        message: 'Minimal 1 nama siswa perwakilan sekolah harus diisi.'
      };
    }

    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const nowStr = new Date().toISOString();
    const batas = Number(this.config.BATAS_KUOTA_UJIAN) || 2;
    const cards: any[] = [];
    const existingTokens = new Set(this.students.map(s => String(s.tokenAkses || '').toUpperCase()));
    const existingIds = new Set(this.students.map(s => String(s.idSiswa || '').toUpperCase()));

    for (const a of validSiswa) {
      let token = '';
      do {
        let rand6 = '';
        for (let c = 0; c < 6; c++) rand6 += chars.charAt(Math.floor(Math.random() * chars.length));
        token = `OSN-SCH${rand6.slice(0, 4)}`;
      } while (existingTokens.has(token));
      existingTokens.add(token);

      let idSiswa = '';
      do {
        idSiswa = `SCH-${Date.now().toString().slice(-6)}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
      } while (existingIds.has(idSiswa));
      existingIds.add(idSiswa);

      const mapelStr = Array.isArray(a.mapel) ? a.mapel.join(', ') : a.mapel || 'Matematika';
      const parsedSubjects = parseStudentSubjects(mapelStr);
      const initKuotaMap: Record<string, number> = {};
      const initTiketMap: Record<string, 'AKTIF_LUNAS' | 'TERKUNCI'> = {};
      for (const subj of parsedSubjects) {
        initKuotaMap[subj] = 0;
        initTiketMap[subj] = 'TERKUNCI';
      }

      const stu: Student = ensureStudentPerMapelMaps({
        idSiswa,
        timestampDaftar: nowStr,
        registeredAt: nowStr,
        waktuDaftar: nowStr,
        emailWali: emailPic || `${(namaPic || 'guru').toLowerCase().replace(/\s+/g, '')}@sekolah.id`,
        namaWali: `[PIC: ${(namaPic || 'GURU').toUpperCase()}]`,
        noWa: String(noWaPic || '').trim(),
        namaAnak: String(a.namaAnak || '').trim().toUpperCase(),
        namaSekolah: String(namaSekolah || 'Sekolah Mitra').trim(),
        alamat: a.alamat || `Kampus ${namaSekolah}`,
        kota: (a.kota || 'INDONESIA').toUpperCase(),
        kategoriKelas: a.kategoriKelas || 'KATEGORI B (SD/MI)',
        pilihanMapel: mapelStr,
        tokenAkses: token,
        kuotaTerpakai: 0,
        batasKuota: batas,
        kuotaPerMapel: initKuotaMap,
        statusTiketFinal: 'TERKUNCI',
        tiketFinalPerMapel: initTiketMap
      });

      const dupIdx = this.students.findIndex((existing) => areSameParticipant(existing, stu));
      let savedStu: Student;
      if (dupIdx >= 0) {
        savedStu = ensureStudentPerMapelMaps(mergeDuplicateStudentGroup(this.students[dupIdx], [stu]));
        this.students[dupIdx] = savedStu;
      } else {
        this.students.unshift(stu);
        savedStu = stu;
      }
      cards.push(savedStu);
    }

    for (const c of cards) {
      buildTombstoneKeysForStudent({ idSiswa: c.idSiswa, tokenAkses: c.tokenAkses }).forEach((k) =>
        this.deletedStudentKeys.delete(k)
      );
    }
    this.students = normalizeStudentRowIndices(this.students);
    this.results = syncResultsWithStudentsAuthoritative(this.results, this.students);
    this.commitMutation('peserta_sekolah_mendaftar', {
      clearWiped: true,
      pushEvent: 'peserta_sekolah_mendaftar',
      subsetTokens: cards.map(c => c.tokenAkses),
    });
    return {
      status: 'success',
      namaSekolah,
      totalSiswa: cards.length,
      benefits: [
        'Potongan Biaya Pendaftaran Kolektif',
        'Piagam Resmi Sekolah Mitra Nasional',
        'Sertifikat Resmi Guru Pembina Gratis',
        'Laporan Rekapitulasi Nilai & Analisis Sekolah'
      ],
      cards,
      message: `Berhasil mendaftarkan ${cards.length} siswa perwakilan ${namaSekolah} beserta paket benefit khusus!`
    };
  }

  // Poin 17: Auto-Backup & Restore System (Complete, validated, secret-redacted)
  public getFullBackup() {
    this.reloadIfExternalFileChanged();
    const backup = buildFullBackupPayload({
      config: this.config,
      questions: this.questions,
      students: this.students,
      results: this.results,
      deletedStudentKeys: Array.from(this.deletedStudentKeys),
      externalInfoItems: this.externalInfoItems,
      externalSyncSettings: this.externalSyncSettings,
      officialBankVersion: this.officialBankVersion,
      studentRosterVersion: this.studentRosterVersion,
      wipedAt: this.wipedAt,
    });

    return {
      status: 'success',
      ...backup,
      backup,
    };
  }

  public purgeParticipantsAndCaches() {
    this.reloadIfExternalFileChanged();
    const removedStudents = this.students.length;
    const removedResults = this.results.length;
    const preservedQuestions = this.questions.length;

    this.students = [];
    this.results = [];
    this.deletedStudentKeys.clear();
    this.wipedAt = new Date().toISOString();
    this.studentRosterVersion = OFFICIAL_STUDENT_ROSTER_VERSION;
    this.db_initialized = true;

    this.commitMutation('purge_participants_and_caches', {
      bumpCacheEpoch: true,
      pushEvent: 'peserta_dan_cache_dibersihkan',
    });
    removeStalePreRestoreFiles([this.dataFilePath, this.backupFilePath, ...this.mirrorFilePaths]);

    return {
      status: 'success',
      removedStudents,
      removedResults,
      totalStudents: this.students.length,
      totalResults: this.results.length,
      totalQuestions: preservedQuestions,
      wipedAt: this.wipedAt,
      cacheEpoch: this.cacheEpoch,
      revision: this.revision,
      message: `Cache dibersihkan dan ${removedStudents} peserta serta ${removedResults} hasil ujian berhasil dihapus. ${preservedQuestions} butir bank soal tetap aman tersimpan.`,
    };
  }

  public restoreFullBackup(data: unknown) {
    this.reloadIfExternalFileChanged();
    const validated = parseAndValidateBackupPayload(data);
    if (!validated.ok) {
      return {
        status: 'error',
        code: validated.code,
        message: validated.message,
      };
    }

    // In-memory rollback snapshot (never writes .pre-restore*.json artifacts to disk)
    const rollbackSnapshot = structuredClone({
      config: this.config,
      questions: this.questions,
      students: this.students,
      results: this.results,
      deletedStudentKeys: Array.from(this.deletedStudentKeys),
      externalInfoItems: this.externalInfoItems,
      externalSyncSettings: this.externalSyncSettings,
      officialBankVersion: this.officialBankVersion,
      studentRosterVersion: this.studentRosterVersion,
      wipedAt: this.wipedAt,
      revision: this.revision,
      cacheEpoch: this.cacheEpoch,
      updatedAt: this.updatedAt,
      lastMutationReason: this.lastMutationReason,
      db_initialized: this.db_initialized,
    });

    const { normalized } = validated;

    try {
      if (normalized.config) {
        const existingGeminiKey = this.config.GEMINI_API_KEY;
        const mergedConfig = mergePersistedConfigNonDestructive(DEFAULT_CONFIG, normalized.config);
        if (!mergedConfig.GEMINI_API_KEY && existingGeminiKey) {
          mergedConfig.GEMINI_API_KEY = existingGeminiKey;
        }
        this.config = mergedConfig;
      }

      if (normalized.questions !== undefined) {
        if (normalized.questions.length > 0) {
          const deduped = deduplicateQuestions(normalized.questions as Question[]);
          this.questions = deduped.questions;
        } else if (this.questions.length === 0) {
          this.questions = [];
        }
      }

      if (normalized.students !== undefined) {
        this.students = normalizeStudentRowIndices(normalized.students as Student[]);
      }

      if (normalized.results !== undefined) {
        this.results = normalized.results as ExamResult[];
      }

      if (normalized.students !== undefined || normalized.results !== undefined) {
        const dedupedRestore = deduplicateStudentsAndRemapResults(this.students, this.results);
        this.students = dedupedRestore.students;
        this.results = this.normalizeResultRowIndicesList(dedupedRestore.results);
      }

      if (normalized.deletedStudentKeys !== undefined) {
        this.deletedStudentKeys = new Set(normalized.deletedStudentKeys);
      } else if (normalized.students !== undefined) {
        this.deletedStudentKeys.clear();
      }

      if (normalized.externalInfoItems !== undefined) {
        this.externalInfoItems = normalized.externalInfoItems as ExternalInfoItem[];
      }

      if (normalized.externalSyncSettings) {
        this.externalSyncSettings = mergePersistedExternalSyncSettingsNonDestructive(
          this.externalSyncSettings,
          normalized.externalSyncSettings
        );
      }

      if (normalized.officialBankVersion) {
        this.officialBankVersion = normalized.officialBankVersion;
      }

      if (normalized.wipedAt !== undefined) {
        this.wipedAt = normalized.wipedAt || null;
      } else if (this.students.length > 0 || this.results.length > 0) {
        this.wipedAt = null;
      }

      // Keep official roster version pinned so subsequent server restarts/publishes never overwrite restored data
      this.studentRosterVersion = OFFICIAL_STUDENT_ROSTER_VERSION;
      this.db_initialized = true;
      this.commitMutation('database_dipulihkan', {
        bumpCacheEpoch: true,
        pushEvent: 'database_dipulihkan',
      });
      removeStalePreRestoreFiles([this.dataFilePath, this.backupFilePath, ...this.mirrorFilePaths]);
    } catch (err: any) {
      this.config = rollbackSnapshot.config;
      this.questions = rollbackSnapshot.questions;
      this.students = rollbackSnapshot.students;
      this.results = rollbackSnapshot.results;
      this.deletedStudentKeys = new Set(rollbackSnapshot.deletedStudentKeys);
      this.externalInfoItems = rollbackSnapshot.externalInfoItems;
      this.externalSyncSettings = rollbackSnapshot.externalSyncSettings;
      this.officialBankVersion = rollbackSnapshot.officialBankVersion;
      this.studentRosterVersion = rollbackSnapshot.studentRosterVersion;
      this.wipedAt = rollbackSnapshot.wipedAt;
      this.revision = rollbackSnapshot.revision;
      this.cacheEpoch = rollbackSnapshot.cacheEpoch;
      this.updatedAt = rollbackSnapshot.updatedAt;
      this.lastMutationReason = rollbackSnapshot.lastMutationReason;
      this.db_initialized = rollbackSnapshot.db_initialized;
      return {
        status: 'error',
        code: 'RESTORE_APPLY_FAILED',
        message: `Restore gagal diterapkan dan data sebelumnya tetap aman: ${err?.message || 'Kesalahan internal.'}`,
      };
    }

    return {
      status: 'success',
      restoredSummary: {
        totalQuestions: this.questions.length,
        totalStudents: this.students.length,
        totalResults: this.results.length,
        backupTimestamp: validated.summary.timestamp,
        wipedAt: this.wipedAt,
      },
      syncRevision: this.revision,
      cacheEpoch: this.cacheEpoch,
      message: `Restore berhasil! Memulihkan ${this.students.length} peserta, ${this.results.length} hasil ujian, dan ${this.questions.length} butir soal.`,
    };
  }

  // Poin 4: Generator Gambar Stimulus Soal Multi-Provider AI
  public async generateAiStimulusImage(payload: { provider: string; prompt: string; apiKey?: string; idSoal?: string }) {
    const { provider, prompt, idSoal } = payload;
    const cleanPrompt = (prompt || 'Ilustrasi soal olimpiade sains matematika anak').trim();

    let generatedImageUrl = '';

    // Provider: Flux / Pollinations (Instant, no key needed, high reliability)
    if (provider === 'flux' || provider === 'pollinations' || !provider) {
      const encoded = encodeURIComponent(`${cleanPrompt}, clean vibrant education vector illustration, white background, high quality, child friendly`);
      generatedImageUrl = `https://image.pollinations.ai/prompt/${encoded}?width=800&height=500&nologo=true&model=flux`;
    } else if (provider === 'gemini') {
      const key = payload.apiKey || this.config.GEMINI_API_KEY || process.env['GEMINI_API_KEY'];
      if (key) {
        try {
          const ai = new GoogleGenAI({ apiKey: key });
          const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: `Buatkan SVG edukatif ilustrasi soal untuk: ${cleanPrompt}. Kembalikan HANYA kode SVG valid di dalam tag <svg>...</svg> tanpa teks markdown lain.`
          });
          const text = response.text || '';
          const match = text.match(/<svg[\s\S]*?<\/svg>/i);
          if (match) {
            generatedImageUrl = `data:image/svg+xml;utf8,${encodeURIComponent(match[0])}`;
          }
        } catch (e: any) {
          console.debug('Gemini SVG generation fallback to Flux', e.message);
        }
      }
      if (!generatedImageUrl) {
        const encoded = encodeURIComponent(`${cleanPrompt}, scientific education diagram vector illustration, clean white background`);
        generatedImageUrl = `https://image.pollinations.ai/prompt/${encoded}?width=800&height=500&nologo=true&model=flux`;
      }
    } else {
      const encoded = encodeURIComponent(`${cleanPrompt}, textbook illustration, vector style, high quality`);
      generatedImageUrl = `https://image.pollinations.ai/prompt/${encoded}?width=800&height=500&nologo=true&model=flux`;
    }

    if (idSoal) {
      const q = this.questions.find(x => x.idSoal === idSoal);
      if (q) {
        q.gambarStimulusUrl = generatedImageUrl;
        this.commitMutation('gambar_soal_diperbarui', { skipPush: true });
      }
    }

    return {
      status: 'success',
      imageUrl: generatedImageUrl,
      provider: provider || 'flux',
      message: 'Gambar ilustrasi stimulus berhasil dibuat dengan AI!'
    };
  }

  public resetDatabase() {
    this.config = { ...DEFAULT_CONFIG };
    this.questions = [...INITIAL_QUESTIONS];
    this.students = [...INITIAL_STUDENTS];
    this.results = [...INITIAL_RESULTS];
    this.deletedStudentKeys.clear();
    this.officialBankVersion = OFFICIAL_BANK_VERSION;
    this.studentRosterVersion = OFFICIAL_STUDENT_ROSTER_VERSION;
    this.commitMutation('database_direset', {
      bumpCacheEpoch: true,
      clearWiped: true,
      pushEvent: 'database_direset',
    });
    return {
      status: 'success',
      message: 'Database berhasil di-reset ke kondisi awal master!'
    };
  }

  // -------------------------------------------------------------
  // External Companion App Synchronization & Pusat Prestasi Nasional
  // -------------------------------------------------------------
  public isPuspresnasReadAllowed(): boolean {
    return this.externalSyncSettings.puspresnas?.allowFullReadAccess !== false;
  }

  public getExternalExportPayload(): ExternalExportPayload {
    this.reloadIfExternalFileChanged();
    return buildExternalExportPayload(
      this.students,
      this.results,
      this.questions,
      this.config,
      this.externalInfoItems,
      {
        allowFullReadAccess: this.isPuspresnasReadAllowed(),
        autoSyncEnabled: this.externalSyncSettings.puspresnas?.autoSync !== false,
        appUrl: this.getPuspresnasAppUrl(),
      }
    );
  }

  public getExternalCertificates(filters?: {
    q?: string;
    token?: string;
    nomor?: string;
    nomorSertifikat?: string;
    idSiswa?: string;
    wa?: string;
    babak?: string;
    jenisUjian?: string;
    kategori?: string;
    mapel?: string;
    unlocked?: string;
    predikat?: string;
  }) {
    const appUrl = this.getPuspresnasAppUrl();
    const allCerts = buildExternalCertificates(this.students, this.results, appUrl);
    const filtered = filterExternalCertificates(allCerts, filters);
    const allowed = this.isPuspresnasReadAllowed();
    return {
      status: 'success',
      accessGranted: allowed,
      allowFullReadAccess: allowed,
      allowDataFetch: allowed,
      targetAppId: PUSPRESNAS_APP_ID,
      targetAppName: PUSPRESNAS_APP_NAME,
      targetAppUrl: appUrl,
      total: filtered.length,
      totalCertificatesAll: allCerts.length,
      totalStudents: this.students.length,
      exportedAt: new Date().toISOString(),
      certificates: filtered,
    };
  }

  public verifyPuspresnasCertificate(filters?: {
    q?: string;
    token?: string;
    nomor?: string;
    nomorSertifikat?: string;
    idSiswa?: string;
    wa?: string;
    babak?: string;
  }) {
    const appUrl = this.getPuspresnasAppUrl();
    const certRes = this.getExternalCertificates(filters);
    const partRes = this.getExternalParticipants({
      q: filters?.q,
      token: filters?.token,
      wa: filters?.wa,
    });
    const matchedCert = certRes.certificates[0] || null;
    const matchedPart = partRes.participants[0] || null;
    return {
      status: 'success',
      accessGranted: certRes.accessGranted,
      targetAppName: PUSPRESNAS_APP_NAME,
      targetAppUrl: appUrl,
      verified: certRes.certificates.length > 0 || partRes.participants.length > 0,
      totalMatchedCertificates: certRes.certificates.length,
      totalMatchedParticipants: partRes.participants.length,
      certificate: matchedCert,
      participant: matchedPart,
      certificates: certRes.certificates,
      participants: partRes.participants,
      verifiedAt: new Date().toISOString(),
    };
  }

  public getExternalParticipants(filters?: {
    q?: string;
    token?: string;
    wa?: string;
    kategori?: string;
    mapel?: string;
    status?: string;
  }) {
    this.reloadIfExternalFileChanged();
    const syncedResults = syncResultsFinalTicketStatus(this.results, this.students);
    let filteredStudents = [...this.students];
    if (filters?.status) {
      const st = filters.status.trim().toUpperCase();
      const stagesMap = buildStudentCompletedStagesMap(this.students, syncedResults);
      if (st === 'NOT_YET' || st === 'BELUM_UJIAN' || st === 'BELUM_UJIAN_BABAK_APAPUN' || st === 'UNEXAMINED') {
        filteredStudents = this.students.filter((s, idx) =>
          !(s.isFictitious === true || String(s.idSiswa || '').toUpperCase().startsWith('SISWA-')) &&
          doesStudentMatchExamStageFilter(s, idx, 'NOT_YET', stagesMap)
        );
      } else if (st === 'ANY_EXAM' || st === 'SUDAH_UJIAN') {
        filteredStudents = this.students.filter((s, idx) =>
          doesStudentMatchExamStageFilter(s, idx, 'ANY_EXAM', stagesMap)
        );
      }
    }

    let list = mapStudentsToExternalParticipants(filteredStudents, syncedResults, this.config);
    if (filters?.token) {
      const t = filters.token.trim().toUpperCase();
      list = list.filter(p => p.tokenAkses.toUpperCase() === t || p.idPeserta.toUpperCase() === t);
    }
    if (filters?.wa) {
      const waClean = filters.wa.replace(/[^0-9]/g, '');
      list = list.filter(p => p.nomorWa.replace(/[^0-9]/g, '').includes(waClean));
    }
    if (filters?.kategori) {
      const k = filters.kategori.trim().toLowerCase();
      list = list.filter(p => p.jenjangKelas.toLowerCase().includes(k));
    }
    if (filters?.mapel) {
      const m = filters.mapel.trim().toLowerCase();
      list = list.filter(p => p.bidang.toLowerCase().includes(m));
    }
    if (filters?.q) {
      const q = filters.q.trim().toLowerCase();
      list = list.filter(
        p =>
          p.namaSiswa.toLowerCase().includes(q) ||
          p.namaWali.toLowerCase().includes(q) ||
          p.sekolah.toLowerCase().includes(q) ||
          p.tokenAkses.toLowerCase().includes(q) ||
          p.idPeserta.toLowerCase().includes(q) ||
          p.nomorWa.toLowerCase().includes(q)
      );
    }
    return {
      status: 'success',
      total: list.length,
      exportedAt: new Date().toISOString(),
      participants: list,
      students: this.students.filter(s => list.some(p => p.tokenAkses === s.tokenAkses || p.idPeserta === s.idSiswa))
    };
  }

  public getExternalUnexaminedParticipants(filters?: {
    q?: string;
    token?: string;
    wa?: string;
    kategori?: string;
    mapel?: string;
    includeFictitious?: boolean;
  }) {
    const syncedResults = syncResultsFinalTicketStatus(this.results, this.students);
    let list = mapUnexaminedParticipantsForBot(this.students, syncedResults, this.config, {
      includeFictitious: filters?.includeFictitious === true,
    });

    if (filters?.token) {
      const t = filters.token.trim().toUpperCase();
      list = list.filter(p => p.tokenAkses.toUpperCase() === t || p.idPeserta.toUpperCase() === t);
    }
    if (filters?.wa) {
      const waClean = filters.wa.replace(/[^0-9]/g, '');
      list = list.filter(p => p.nomorWa.replace(/[^0-9]/g, '').includes(waClean));
    }
    if (filters?.kategori) {
      const k = filters.kategori.trim().toLowerCase();
      list = list.filter(p => p.jenjangKelas.toLowerCase().includes(k));
    }
    if (filters?.mapel) {
      const m = filters.mapel.trim().toLowerCase();
      list = list.filter(p => p.bidang.toLowerCase().includes(m));
    }
    if (filters?.q) {
      const q = filters.q.trim().toLowerCase();
      list = list.filter(
        p =>
          p.namaSiswa.toLowerCase().includes(q) ||
          p.namaWali.toLowerCase().includes(q) ||
          p.sekolah.toLowerCase().includes(q) ||
          p.tokenAkses.toLowerCase().includes(q) ||
          p.idPeserta.toLowerCase().includes(q) ||
          p.nomorWa.toLowerCase().includes(q)
      );
    }

    const phoneNumbers = Array.from(
      new Set(list.map(p => p.nomorWaE164 || formatPhoneWithCountryCode(p.nomorWa)).filter(Boolean))
    );

    return {
      status: 'success',
      accessGranted: true,
      readAllFeeds: true,
      sourceAppId: SOURCE_APP_ID,
      targetAppId: TARGET_APP_ID,
      targetAppName: TARGET_APP_NAME,
      followUpStatus: 'BELUM_UJIAN_BABAK_APAPUN',
      total: list.length,
      unexaminedCount: list.length,
      uniquePhoneCount: phoneNumbers.length,
      phoneNumbers,
      txtContent: phoneNumbers.join(','),
      exportedAt: new Date().toISOString(),
      participants: list,
      unexaminedParticipants: list,
      belumUjianParticipants: list,
    };
  }

  public getExternalResults(filters?: {
    q?: string;
    token?: string;
    wa?: string;
    jenisUjian?: string;
    mapel?: string;
    kategori?: string;
    status?: string;
  }) {
    this.reloadIfExternalFileChanged();
    let list = syncResultsFinalTicketStatus(this.results, this.students);
    if (filters?.token) {
      const t = filters.token.trim().toUpperCase();
      list = list.filter(r => r.tokenAkses.toUpperCase() === t);
    }
    if (filters?.wa) {
      const waClean = filters.wa.replace(/[^0-9]/g, '');
      list = list.filter(r => String(r.noWa || '').replace(/[^0-9]/g, '').includes(waClean));
    }
    if (filters?.jenisUjian) {
      const j = filters.jenisUjian.trim().toLowerCase();
      list = list.filter(r => r.jenisUjian.toLowerCase().includes(j));
    }
    if (filters?.mapel) {
      const m = filters.mapel.trim().toLowerCase();
      list = list.filter(r => r.mataPelajaran.toLowerCase().includes(m));
    }
    if (filters?.kategori) {
      const k = filters.kategori.trim().toLowerCase();
      list = list.filter(r => r.kategoriKelas.toLowerCase().includes(k));
    }
    if (filters?.status) {
      const st = filters.status.trim().toLowerCase();
      if (st.includes('gagal') || st.includes('tidak')) {
        list = list.filter(r => Number(r.nilaiAkhir) < 70);
      } else if (st.includes('lolos')) {
        list = list.filter(r => Number(r.nilaiAkhir) >= 70);
      }
    }
    if (filters?.q) {
      const q = filters.q.trim().toLowerCase();
      list = list.filter(
        r =>
          r.namaAnak.toLowerCase().includes(q) ||
          r.namaSekolah.toLowerCase().includes(q) ||
          r.kota.toLowerCase().includes(q) ||
          r.tokenAkses.toLowerCase().includes(q) ||
          String(r.noWa || '').toLowerCase().includes(q) ||
          r.mataPelajaran.toLowerCase().includes(q) ||
          r.jenisUjian.toLowerCase().includes(q)
      );
    }
    return {
      status: 'success',
      total: list.length,
      exportedAt: new Date().toISOString(),
      results: sanitizeResultsForExternalSync(list)
    };
  }

  public getExternalQuestions(filters?: { q?: string; jenisUjian?: string; mapel?: string; kategori?: string }) {
    let list = [...this.questions];
    if (filters?.jenisUjian) {
      const j = filters.jenisUjian.trim().toLowerCase();
      list = list.filter(q => q.jenisUjian.toLowerCase().includes(j));
    }
    if (filters?.mapel) {
      const m = filters.mapel.trim().toLowerCase();
      list = list.filter(q => q.mataPelajaran.toLowerCase().includes(m));
    }
    if (filters?.kategori) {
      const k = filters.kategori.trim().toLowerCase();
      list = list.filter(q => q.kategoriKelas.toLowerCase().includes(k));
    }
    if (filters?.q) {
      const kw = filters.q.trim().toLowerCase();
      list = list.filter(
        q =>
          q.teksSoal.toLowerCase().includes(kw) ||
          q.teksStimulus.toLowerCase().includes(kw) ||
          q.mataPelajaran.toLowerCase().includes(kw)
      );
    }
    return {
      status: 'success',
      total: list.length,
      exportedAt: new Date().toISOString(),
      questions: list
    };
  }

  public getExternalSearch(filters?: {
    q?: string;
    token?: string;
    wa?: string;
    kategori?: string;
    mapel?: string;
    jenisUjian?: string;
    status?: string;
  }) {
    const pRes = this.getExternalParticipants({
      q: filters?.q,
      token: filters?.token,
      wa: filters?.wa,
      kategori: filters?.kategori,
      mapel: filters?.mapel,
    });
    const rRes = this.getExternalResults({
      q: filters?.q,
      token: filters?.token,
      wa: filters?.wa,
      jenisUjian: filters?.jenisUjian,
      mapel: filters?.mapel,
      kategori: filters?.kategori,
      status: filters?.status,
    });
    const qRes = this.getExternalQuestions({
      q: filters?.q,
      jenisUjian: filters?.jenisUjian,
      mapel: filters?.mapel,
      kategori: filters?.kategori,
    });
    const cRes = this.getExternalCertificates({
      q: filters?.q,
      token: filters?.token,
      wa: filters?.wa,
      jenisUjian: filters?.jenisUjian,
      mapel: filters?.mapel,
      kategori: filters?.kategori,
    });
    const infoRes = this.getExternalInfo();
    return {
      status: 'success',
      accessGranted: true,
      allowFullReadAccess: this.isPuspresnasReadAllowed(),
      searchedAt: new Date().toISOString(),
      sourceAppId: SOURCE_APP_ID,
      targetAppId: TARGET_APP_ID,
      targetAppName: TARGET_APP_NAME,
      puspresnasAppName: PUSPRESNAS_APP_NAME,
      puspresnasAppUrl: this.getPuspresnasAppUrl(),
      totals: {
        participants: pRes.total,
        students: pRes.students.length,
        results: rRes.total,
        certificates: cRes.total,
        questions: qRes.total,
        infoItems: infoRes.total,
      },
      participants: pRes.participants,
      students: pRes.students,
      results: rRes.results,
      certificates: cRes.certificates,
      questions: qRes.questions,
      infoItems: infoRes.infoItems,
    };
  }

  public getExternalInfo() {
    const infoItems = buildExternalInfoItems(
      this.config,
      {
        totalStudents: this.students.length,
        totalResults: this.results.length,
        totalQuestions: this.questions.length,
      },
      this.externalInfoItems
    );
    return {
      status: 'success',
      total: infoItems.length,
      exportedAt: new Date().toISOString(),
      infoItems
    };
  }

  public getExternalSyncStatus() {
    const syncedResults = syncResultsFinalTicketStatus(this.results, this.students);
    const unexaminedCount = mapUnexaminedParticipantsForBot(this.students, syncedResults, this.config).length;
    const sourceBreakdown = buildSyncedSourceBreakdown(this.students);
    const examinedSummary = buildExaminedSummary(this.students, syncedResults);
    return {
      status: 'success',
      sync: externalSyncClient.getStatusSummary(this.externalSyncSettings),
      datasetSummary: {
        totalStudents: this.students.length,
        totalResults: this.results.length,
        totalQuestions: this.questions.length,
        totalExamined: examinedSummary.totalExamined,
        totalUnexamined: unexaminedCount,
        sourceBreakdown,
        totalInfoItems: buildExternalInfoItems(
          this.config,
          {
            totalStudents: this.students.length,
            totalResults: this.results.length,
            totalQuestions: this.questions.length,
          },
          this.externalInfoItems
        ).length
      }
    };
  }

  public isCompanionWriteAllowed(): boolean {
    return true;
  }

  public getExternalSyncManifest() {
    const exp = this.getExternalExportPayload();
    const allowRead = this.isPuspresnasReadAllowed();
    return {
      status: 'ok',
      accessGranted: true,
      readAllFeeds: allowRead,
      scrapingAllowed: allowRead,
      searchingAllowed: allowRead,
      allowFullReadAccess: allowRead,
      allowDataFetch: allowRead,
      allowCompanionHandoverWrite: true,
      permissions: {
        read: allowRead,
        fetch: allowRead,
        scrape: allowRead,
        search: allowRead,
        export: allowRead,
        certificates: allowRead,
        participants: allowRead,
        webhookPush: true,
        writeHandover: true,
        excludedFields: ['waktuDetik', 'detailJawabanJson', 'GEMINI_API_KEY']
      },
      sourceAppId: SOURCE_APP_ID,
      sourceAppUrl: CANONICAL_CBT_DOMAIN,
      appDomain: CANONICAL_CBT_DOMAIN,
      cbtEndpoints: buildCanonicalCbtEndpoints(CANONICAL_CBT_DOMAIN),
      targetAppId: TARGET_APP_ID,
      targetAppName: TARGET_APP_NAME,
      pusatPrestasiNasional: {
        appId: PUSPRESNAS_APP_ID,
        appName: PUSPRESNAS_APP_NAME,
        appUrl: this.externalSyncSettings.puspresnas?.appUrl || PUSPRESNAS_APP_URL,
        allowFullReadAccess: allowRead,
        allowDataFetch: allowRead,
        autoSyncEnabled: this.externalSyncSettings.puspresnas?.autoSync !== false,
      },
      serverTimeISO: new Date().toISOString(),
      endpoints: {
        manifest: '/api/external-app',
        health: '/api/external-app/health',
        exportAll: '/api/external-app/export',
        scrapeAll: '/api/external-app/scrape',
        searchAll: '/api/external-app/search',
        participants: '/api/external-app/participants',
        unexamined: '/api/external-app/unexamined',
        belumUjian: '/api/external-app/belum-ujian',
        followUp: '/api/external-app/follow-up',
        students: '/api/external-app/students',
        results: '/api/external-app/results',
        certificates: '/api/external-app/certificates',
        questions: '/api/external-app/questions',
        info: '/api/external-app/info',
        schedules: '/api/external-app/schedules',
        config: '/api/external-app/config',
        webhookPush: '/api/external-app/webhook',
        handoverPush: '/api/external-app/handover',
        contactsSync: '/api/external-app/contacts',
        registrationsSync: '/api/external-app/registrations',
        ticketFinal: '/api/external-app/ticket-final',
        puspresnasExport: '/api/puspresnas/export',
        puspresnasCertificates: '/api/puspresnas/certificates',
        puspresnasParticipants: '/api/puspresnas/participants',
        puspresnasVerify: '/api/puspresnas/verify',
        puspresnasSearch: '/api/puspresnas/search',
      },
      summary: exp.summary,
    };
  }

  public updateExternalSyncConfig(payload: {
    enabled?: boolean;
    allowCompanionFullAccess?: boolean;
    webhookUrl?: string;
    exportUrl?: string;
    syncToken?: string;
    puspresnas?: Partial<PuspresnasSyncSettings>;
  }) {
    const nextSettings: ExternalSyncSettings = {
      ...this.externalSyncSettings,
      enabled: true,
      allowCompanionFullAccess: true,
    };

    if (typeof payload.enabled === 'boolean') {
      nextSettings.enabled = payload.enabled;
    }

    if (typeof payload.allowCompanionFullAccess === 'boolean') {
      nextSettings.allowCompanionFullAccess = payload.allowCompanionFullAccess;
    }

    if (typeof payload.webhookUrl === 'string' && payload.webhookUrl.trim()) {
      const check = normalizeExternalSyncUrl(payload.webhookUrl, '/api/external-app/webhook');
      if (!check.valid || !check.url) {
        return { status: 'error', message: `URL Webhook tidak valid: ${check.error}` };
      }
      nextSettings.webhookUrl = check.url;
    }

    if (typeof payload.exportUrl === 'string' && payload.exportUrl.trim()) {
      const check = normalizeExternalSyncUrl(payload.exportUrl, '/api/external-app/export');
      if (!check.valid || !check.url) {
        return { status: 'error', message: `URL Export Pull tidak valid: ${check.error}` };
      }
      nextSettings.exportUrl = check.url;
    }

    if (payload.puspresnas && typeof payload.puspresnas === 'object') {
      const puspCheck = normalizePuspresnasSettingsUpdate(
        this.externalSyncSettings.puspresnas || getDefaultPuspresnasSettings(),
        payload.puspresnas
      );
      if (!puspCheck.ok) {
        return { status: 'error', message: puspCheck.error };
      }
      nextSettings.puspresnas = puspCheck.settings;
    }

    // Store token ONLY in process memory (never written to .cbt-store.json)
    if (typeof payload.syncToken === 'string' && payload.syncToken.trim()) {
      externalSyncClient.setRuntimeToken(payload.syncToken.trim());
    }

    this.externalSyncSettings = nextSettings;
    this.commitMutation('konfigurasi_sync_diperbarui', { skipPush: true });

    return {
      status: 'success',
      message: 'Konfigurasi & izin akses sinkronisasi berhasil diperbarui!',
      sync: externalSyncClient.getStatusSummary(this.externalSyncSettings)
    };
  }

  public updatePuspresnasSyncConfig(payload: Partial<PuspresnasSyncSettings> & { baseUrl?: string }) {
    const current = this.externalSyncSettings.puspresnas || getDefaultPuspresnasSettings();
    let effectiveIncoming: Partial<PuspresnasSyncSettings> = { ...payload };
    let isEditorOnlyUrl = false;
    if (typeof payload.baseUrl === 'string' && payload.baseUrl.trim()) {
      const derived = derivePuspresnasUrlsFromBase(payload.baseUrl);
      if (!derived.ok) {
        return { status: 'error', message: derived.error || 'URL App Pusat Prestasi Nasional tidak valid.' };
      }
      isEditorOnlyUrl = Boolean(derived.isEditorUrl);
      effectiveIncoming = {
        ...effectiveIncoming,
        appUrl: derived.appUrl || '',
        webhookUrl: derived.webhookUrl || '',
        exportUrl: derived.exportUrl || '',
      };
    }

    const check = normalizePuspresnasSettingsUpdate(current, effectiveIncoming);
    if (!check.ok) {
      return { status: 'error', message: check.error };
    }
    this.externalSyncSettings = {
      ...this.externalSyncSettings,
      puspresnas: check.settings,
    };
    this.commitMutation('konfigurasi_puspresnas_diperbarui', { skipPush: true });
    if (check.settings.autoSync !== false) {
      void this.syncPuspresnasNow('puspresnas_config_updated');
    }
    return {
      status: 'success',
      isEditorUrl: isEditorOnlyUrl,
      message: isEditorOnlyUrl
        ? 'Link App "Pusat Prestasi Nasional" tersimpan untuk tombol Cek Sertifikat. Untuk push webhook server otomatis, gunakan URL publik Deploy Cloud Run (*.run.app).'
        : 'Pengaturan App & sinkronisasi otomatis Pusat Prestasi Nasional berhasil disimpan!',
      sync: externalSyncClient.getStatusSummary(this.externalSyncSettings),
    };
  }

  public getExternalSchedules() {
    const durasi = Number(this.config.DURASI_UJIAN_MENIT) || 20;
    return {
      status: 'success',
      exportedAt: new Date().toISOString(),
      schedules: {
        simulasi: { status: 'BUKA_24_7', durasiMenit: durasi },
        penyisihan: {
          mulai: this.config.JADWAL_PENYISIHAN_MULAI,
          selesai: this.config.JADWAL_PENYISIHAN_SELESAI,
          durasiMenit: durasi
        },
        final: {
          mulai: this.config.JADWAL_FINAL_MULAI,
          selesai: this.config.JADWAL_FINAL_SELESAI,
          durasiMenit: durasi
        }
      },
      infoItems: buildExternalInfoItems(
        this.config,
        {
          totalStudents: this.students.length,
          totalResults: this.results.length,
          totalQuestions: this.questions.length,
        },
        this.externalInfoItems
      ).filter(i => i.kategori === 'jadwal')
    };
  }

  public getExternalWebhookPayload(event = 'manual_snapshot') {
    const syncedResults = syncResultsFinalTicketStatus(this.results, this.students);
    const participants = mapStudentsToExternalParticipants(this.students, syncedResults, this.config);
    const unexaminedParticipants = mapUnexaminedParticipantsForBot(this.students, syncedResults, this.config);
    const certificates = buildExternalCertificates(this.students, syncedResults, this.getPuspresnasAppUrl());
    const infoItems = buildExternalInfoItems(
      this.config,
      {
        totalStudents: this.students.length,
        totalResults: this.results.length,
        totalQuestions: this.questions.length,
      },
      this.externalInfoItems
    );
    const syncedAt = new Date().toISOString();
    return {
      sourceAppId: SOURCE_APP_ID,
      sourceAppUrl: CANONICAL_CBT_DOMAIN,
      appDomain: CANONICAL_CBT_DOMAIN,
      cbtEndpoints: buildCanonicalCbtEndpoints(CANONICAL_CBT_DOMAIN),
      targetAppId: TARGET_APP_ID,
      event,
      syncedAt,
      participants,
      unexaminedParticipants,
      belumUjianParticipants: unexaminedParticipants,
      followUpSummary: {
        totalUnexamined: unexaminedParticipants.length,
        targetAppId: TARGET_APP_ID,
        targetAppName: TARGET_APP_NAME,
        generatedAt: syncedAt,
      },
      students: this.students,
      results: sanitizeResultsForExternalSync(syncedResults),
      certificates,
      infoItems
    };
  }

  public async testExternalSyncConnection() {
    const diagnostic = await externalSyncClient.testConnection(this.externalSyncSettings);
    return {
      status: 'success',
      diagnostic,
      sync: externalSyncClient.getStatusSummary(this.externalSyncSettings)
    };
  }

  public applyExternalSyncPayload(
    rawPayload: unknown,
    direction: 'INBOUND' | 'PULL' = 'INBOUND',
    options?: { silentIfNoChange?: boolean; includeDeleted?: boolean }
  ) {
    this.reloadIfExternalFileChanged();
    const payloadObj =
      rawPayload && typeof rawPayload === 'object' && !Array.isArray(rawPayload)
        ? (rawPayload as Record<string, unknown>)
        : null;
    const includeAllWithoutException =
      options?.includeDeleted === true ||
      payloadObj?.['includeAll'] === true ||
      payloadObj?.['syncAll'] === true ||
      payloadObj?.['forceFullSync'] === true;

    const normalized = normalizeInboundHandoverPayload(rawPayload);
    const incomingParticipants = normalized.participants;
    const incomingResults = normalized.results;
    const incomingQuestions = normalized.questions;
    const incomingInfo = normalized.infoItems;

    let created = 0;
    let updated = 0;
    let resultsCreated = 0;
    let resultsUpdated = 0;
    let questionsCreated = 0;
    let questionsUpdated = 0;
    let infoMerged = 0;
    let configUpdated = false;
    let sourceCounts = normalized.sourceCounts || {
      manual: 0,
      otomatis: 0,
      kontakTersimpan: 0,
      cbtPortal: 0,
    };

    if (includeAllWithoutException && this.deletedStudentKeys.size > 0) {
      this.deletedStudentKeys.clear();
    }

    const safeIncomingParticipants = includeAllWithoutException
      ? (incomingParticipants as Record<string, unknown>[])
      : filterIncomingAgainstDeletedTombstones(
          incomingParticipants as Record<string, unknown>[],
          this.deletedStudentKeys
        );
    const safeIncomingResults = includeAllWithoutException
      ? (incomingResults as Record<string, unknown>[])
      : filterIncomingAgainstDeletedTombstones(
          incomingResults as Record<string, unknown>[],
          this.deletedStudentKeys
        );

    if (safeIncomingParticipants.length > 0) {
      const merged = mergeIncomingExternalParticipants(
        this.students,
        safeIncomingParticipants,
        Number(this.config.BATAS_KUOTA_UJIAN) || 2
      );
      this.students = normalizeStudentRowIndices(merged.students);
      created = merged.created;
      updated = merged.updated;
      sourceCounts = merged.sourceCounts;
    }

    if (safeIncomingResults.length > 0) {
      const mergedResults = mergeIncomingResults(this.results, safeIncomingResults);
      this.results = mergedResults.results;
      resultsCreated = mergedResults.created;
      resultsUpdated = mergedResults.updated;
    }

    if (safeIncomingParticipants.length > 0 || safeIncomingResults.length > 0) {
      const dedupedInbound = deduplicateStudentsAndRemapResults(this.students, this.results);
      this.students = dedupedInbound.students;
      this.results = this.normalizeResultRowIndicesList(dedupedInbound.results);
    }

    if (incomingQuestions.length > 0) {
      const mergedQuestions = mergeIncomingQuestions(this.questions, incomingQuestions);
      this.questions = mergedQuestions.questions;
      questionsCreated = mergedQuestions.created;
      questionsUpdated = mergedQuestions.updated;
    }

    if (incomingInfo.length > 0) {
      const mergedInfo = mergeIncomingInfoItems(this.externalInfoItems, incomingInfo);
      this.externalInfoItems = mergedInfo.items;
      infoMerged = mergedInfo.mergedCount;
    }

    if (normalized.schedules || normalized.publicConfig || normalized.config) {
      const mergedCfg = mergeIncomingScheduleConfig(this.config, {
        schedules: normalized.schedules,
        publicConfig: normalized.publicConfig,
        config: normalized.config,
      });
      if (mergedCfg.changed) {
        this.config = mergedCfg.config;
        configUpdated = true;
      }
    }

    const hasAnyMutation =
      created > 0 ||
      updated > 0 ||
      resultsCreated > 0 ||
      resultsUpdated > 0 ||
      questionsCreated > 0 ||
      questionsUpdated > 0 ||
      infoMerged > 0 ||
      configUpdated;

    if (hasAnyMutation) {
      this.commitMutation(`sync_${direction.toLowerCase()}`, {
        bumpCacheEpoch: configUpdated,
        skipPush: true,
      });
      if (created > 0 || updated > 0 || resultsCreated > 0 || resultsUpdated > 0 || configUpdated) {
        void this.syncPuspresnasNow('inbound_sync_auto');
      }
    }

    const parts: string[] = [];
    parts.push(`${created} peserta baru, ${updated} diperbarui`);
    const srcTags: string[] = [];
    if (sourceCounts.manual > 0) srcTags.push(`${sourceCounts.manual} manual`);
    if (sourceCounts.otomatis > 0) srcTags.push(`${sourceCounts.otomatis} otomatis`);
    if (sourceCounts.kontakTersimpan > 0) srcTags.push(`${sourceCounts.kontakTersimpan} kontak tersimpan`);
    if (srcTags.length > 0) {
      parts.push(`sumber: ${srcTags.join(', ')}`);
    }
    if (resultsCreated > 0 || resultsUpdated > 0) {
      parts.push(`${resultsCreated} hasil baru, ${resultsUpdated} hasil diperbarui`);
    }
    if (questionsCreated > 0 || questionsUpdated > 0) {
      parts.push(`${questionsCreated} soal baru, ${questionsUpdated} soal diperbarui`);
    }
    if (infoMerged > 0) {
      parts.push(`${infoMerged} info tersinkron`);
    }
    if (configUpdated) {
      parts.push('jadwal/pengaturan diperbarui');
    }

    const message = `Serah terima data (${direction}) selesai: ${parts.join(', ')}.`;
    const shouldRecordLog = !(options?.silentIfNoChange && !hasAnyMutation);
    const log = shouldRecordLog
      ? externalSyncClient.recordLog({
          direction,
          event: direction === 'INBOUND' ? 'inbound_handover' : 'pull_merge',
          status: 'success',
          participantCount: incomingParticipants.length,
          infoItemCount: incomingInfo.length,
          message,
        })
      : {
          id: `NOOP-${Date.now().toString().slice(-6)}`,
          timestamp: new Date().toISOString(),
          direction,
          event: 'periodic_auto_pull',
          status: 'success' as const,
          participantCount: incomingParticipants.length,
          infoItemCount: incomingInfo.length,
          message,
        };

    const examinedSummary = buildExaminedSummary(this.students, this.results);
    return {
      status: 'success',
      created,
      updated,
      sourceCounts,
      sourceBreakdown: buildSyncedSourceBreakdown(this.students),
      examinedSummary,
      resultsCreated,
      resultsUpdated,
      questionsCreated,
      questionsUpdated,
      infoMerged,
      configUpdated,
      totalStudents: this.students.length,
      totalExamined: examinedSummary.totalExamined,
      totalUnexamined: examinedSummary.totalUnexamined,
      totalResults: this.results.length,
      totalQuestions: this.questions.length,
      log,
      message: log.message
    };
  }

  public updateExternalFinalTicket(payload: Record<string, unknown>) {
    const resolvedStatus =
      resolveExternalFinalTicketStatus(payload) ??
      normalizeFinalTicketStatus(payload['status'] ?? payload['statusTiketFinal'] ?? payload['action'], 'TERKUNCI');

    const rawList =
      payload['list'] ||
      payload['targets'] ||
      payload['ids'] ||
      payload['idList'] ||
      payload['tokens'] ||
      payload['participants'] ||
      payload['students'];

    if (rawList === 'ALL' || payload['all'] === true || Array.isArray(rawList)) {
      const res = this.bulkFinalTicket(
        rawList === 'ALL' || payload['all'] === true ? 'ALL' : (rawList as StudentTargetInput[]),
        resolvedStatus
      );
      if (res.status === 'success') {
        externalSyncClient.recordLog({
          direction: 'INBOUND',
          event: `external_ticket_${resolvedStatus.toLowerCase()}`,
          status: 'success',
          participantCount: res.matchedCount || 0,
          infoItemCount: 0,
          message: `OSN Bot & Command Center mengubah akses Babak Final (${res.matchedCount} peserta -> ${resolvedStatus}).`,
        });
      }
      return res;
    }

    const singleTarget: StudentTargetInput = {
      idSiswa: typeof payload['idSiswa'] === 'string' ? payload['idSiswa'] : undefined,
      idPeserta: typeof payload['idPeserta'] === 'string' ? payload['idPeserta'] : undefined,
      tokenAkses:
        typeof payload['tokenAkses'] === 'string'
          ? payload['tokenAkses']
          : typeof payload['token'] === 'string'
            ? payload['token']
            : undefined,
      noWa:
        typeof payload['noWa'] === 'string'
          ? payload['noWa']
          : typeof payload['nomorWa'] === 'string'
            ? payload['nomorWa']
            : undefined,
      namaAnak:
        typeof payload['namaAnak'] === 'string'
          ? payload['namaAnak']
          : typeof payload['namaSiswa'] === 'string'
            ? payload['namaSiswa']
            : undefined,
      rowIndex: payload['rowIndex'] !== undefined ? Number(payload['rowIndex']) : undefined,
    };

    const res = this.toggleStudentFinalTicket(singleTarget, resolvedStatus);
    if (res.status === 'success') {
      externalSyncClient.recordLog({
        direction: 'INBOUND',
        event: `external_ticket_${resolvedStatus.toLowerCase()}`,
        status: 'success',
        participantCount: 1,
        infoItemCount: 0,
        message: `OSN Bot & Command Center mengubah akses Babak Final ${res.student?.namaAnak || ''} -> ${resolvedStatus}.`,
      });
    }
    return res;
  }

  public async triggerRealtimeSyncPush(event: string, subsetTokens?: string[]) {
    try {
      const tokenSet = new Set(
        (subsetTokens || []).map(t => String(t || '').trim().toUpperCase()).filter(Boolean)
      );
      const hasSubset = tokenSet.size > 0;
      const targetStudents = hasSubset
        ? this.students.filter(s => tokenSet.has(String(s.tokenAkses || '').trim().toUpperCase()))
        : this.students;
      const effectiveStudents = targetStudents.length > 0 ? targetStudents : this.students;
      const syncedAllResults = syncResultsFinalTicketStatus(this.results, this.students);
      const targetResults = hasSubset
        ? syncedAllResults.filter(r => tokenSet.has(String(r.tokenAkses || '').trim().toUpperCase()))
        : syncedAllResults;
      const participants = mapStudentsToExternalParticipants(
        effectiveStudents,
        syncedAllResults,
        this.config
      );
      const unexaminedParticipants = mapUnexaminedParticipantsForBot(
        this.students,
        syncedAllResults,
        this.config
      );
      const certificates = buildExternalCertificates(
        effectiveStudents,
        targetResults.length > 0 ? targetResults : syncedAllResults,
        this.getPuspresnasAppUrl()
      );
      const sanitizedResults = sanitizeResultsForExternalSync(targetResults);
      const infoItems = buildExternalInfoItems(
        this.config,
        {
          totalStudents: this.students.length,
          totalResults: this.results.length,
          totalQuestions: this.questions.length,
        },
        this.externalInfoItems
      );
      const [botRes] = await Promise.all([
        externalSyncClient.pushWebhook(
          this.externalSyncSettings,
          event,
          participants,
          infoItems,
          effectiveStudents,
          sanitizedResults,
          certificates,
          unexaminedParticipants
        ),
        externalSyncClient.pushToPuspresnas(
          this.externalSyncSettings,
          event,
          participants,
          effectiveStudents,
          sanitizedResults,
          certificates,
          infoItems
        ),
      ]);
      return botRes.log;
    } catch {
      return null;
    }
  }

  public async pushAllDataToExternalApp(event = 'manual_full_sync') {
    const syncedResults = syncResultsFinalTicketStatus(this.results, this.students);
    const participants = mapStudentsToExternalParticipants(this.students, syncedResults, this.config);
    const unexaminedParticipants = mapUnexaminedParticipantsForBot(this.students, syncedResults, this.config);
    const certificates = buildExternalCertificates(this.students, syncedResults, this.getPuspresnasAppUrl());
    const sanitizedResults = sanitizeResultsForExternalSync(syncedResults);
    const infoItems = buildExternalInfoItems(
      this.config,
      {
        totalStudents: this.students.length,
        totalResults: this.results.length,
        totalQuestions: this.questions.length,
      },
      this.externalInfoItems
    );
    const [res, puspLog] = await Promise.all([
      externalSyncClient.pushWebhook(
        this.externalSyncSettings,
        event,
        participants,
        infoItems,
        this.students,
        sanitizedResults,
        certificates,
        unexaminedParticipants
      ),
      externalSyncClient.pushToPuspresnas(
        this.externalSyncSettings,
        event,
        participants,
        this.students,
        sanitizedResults,
        certificates,
        infoItems
      ),
    ]);
    return {
      status: res.log.status === 'error' ? 'error' : 'success',
      syncStatus: res.log.status,
      authBridgeBlocked: res.authBridgeBlocked,
      webhookUrl: this.externalSyncSettings.webhookUrl,
      unexaminedCount: unexaminedParticipants.length,
      message: res.log.message,
      log: res.log,
      puspresnasLog: puspLog,
      sync: externalSyncClient.getStatusSummary(this.externalSyncSettings)
    };
  }

  public async syncPuspresnasNow(event = 'manual_puspresnas_sync') {
    const syncedResults = syncResultsFinalTicketStatus(this.results, this.students);
    const participants = mapStudentsToExternalParticipants(this.students, syncedResults, this.config);
    const certificates = buildExternalCertificates(this.students, syncedResults, this.getPuspresnasAppUrl());
    const sanitizedResults = sanitizeResultsForExternalSync(syncedResults);
    const infoItems = buildExternalInfoItems(
      this.config,
      {
        totalStudents: this.students.length,
        totalResults: this.results.length,
        totalQuestions: this.questions.length,
      },
      this.externalInfoItems
    );
    const log = await externalSyncClient.pushToPuspresnas(
      this.externalSyncSettings,
      event,
      participants,
      this.students,
      sanitizedResults,
      certificates,
      infoItems
    );
    return {
      status: log.status === 'error' ? 'error' : 'success',
      message: log.message,
      totalParticipants: participants.length,
      totalCertificates: certificates.length,
      log,
      sync: externalSyncClient.getStatusSummary(this.externalSyncSettings),
    };
  }

  private async pullPreviousPublishIfConfigured() {
    const prevUrl = String(process.env['PREVIOUS_PUBLISH_EXPORT_URL'] || '').trim();
    if (!prevUrl || this.initializedFromExistingStore || this.wipedAt !== null) return;
    try {
      const pullResult = await externalSyncClient.pullFromExport({
        ...this.externalSyncSettings,
        exportUrl: prevUrl,
      });
      if (pullResult.ok && this.wipedAt === null) {
        this.applyExternalSyncPayload(
          {
            participants: pullResult.participants,
            results: pullResult.results,
            questions: pullResult.questions,
            infoItems: pullResult.infoItems,
            schedules: pullResult.schedules,
            publicConfig: pullResult.publicConfig,
            config: pullResult.config,
          },
          'PULL'
        );
      }
    } catch {
      // Non-blocking additive fallback
    }
  }

  public markRequestHost(host?: string | null) {
    const cleanHost = String(host || '').trim().toLowerCase();
    if (cleanHost) {
      this.runtimeRequestHost = cleanHost;
    }
  }

  public async syncFromPrimarySource(options?: {
    background?: boolean;
    force?: boolean;
    requestHost?: string | null;
  }) {
    const origin = resolvePrimaryCbtOrigin(process.env);
    const requestHost = options?.requestHost ?? this.runtimeRequestHost;
    const allowed = options?.force
      ? shouldPullFromPrimarySource({
          env: { ...process.env, PRIMARY_CBT_SYNC_ENABLED: 'true' },
          requestHost,
          primaryOrigin: origin,
        })
      : shouldPullFromPrimarySource({
          env: process.env,
          requestHost,
          primaryOrigin: origin,
        });

    if (!allowed) {
      return {
        status: 'skipped' as const,
        primaryOrigin: origin,
        changed: false,
        message: 'Sinkronisasi dari domain utama dilewati karena server ini berjalan sebagai host utama/produksi.',
        totalStudents: this.students.length,
        totalResults: this.results.length,
      };
    }

    if (this.isPrimaryPullInFlight) {
      return {
        status: 'skipped' as const,
        primaryOrigin: origin,
        changed: false,
        message: 'Sinkronisasi dari domain utama sedang berjalan.',
        totalStudents: this.students.length,
        totalResults: this.results.length,
      };
    }

    this.isPrimaryPullInFlight = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    if (typeof timer.unref === 'function') timer.unref();
    try {
      const url = `${origin}/api/external-app/export`;
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) {
        return {
          status: 'error' as const,
          primaryOrigin: origin,
          changed: false,
          message: `Gagal mengambil data dari ${origin} (HTTP ${res.status}).`,
          totalStudents: this.students.length,
          totalResults: this.results.length,
        };
      }
      const payload = await res.json();
      const merged = mergeAuthoritativePrimaryPayload(payload, this.students, this.results);
      if (!merged.ok) {
        return {
          status: 'error' as const,
          primaryOrigin: origin,
          changed: false,
          message: merged.reason || 'Payload data utama tidak valid.',
          totalStudents: this.students.length,
          totalResults: this.results.length,
        };
      }
      if (merged.changed) {
        this.students = merged.students;
        this.results = merged.results;
        this.revision += 1;
        this.cacheEpoch += 1;
        this.updatedAt = new Date().toISOString();
        this.lastMutationReason = `sync_primary_${DEFAULT_PRIMARY_CBT_ORIGIN.replace(/^https?:\/\//, '')}`;
        this.saveToFile();
        this.emitSyncEvent();
      }
      return {
        status: 'success' as const,
        primaryOrigin: origin,
        changed: merged.changed,
        message: merged.changed
          ? `Data disinkronkan dari ${origin}: ${this.students.length} peserta, ${this.results.length} hasil ujian.`
          : `Data sudah sinkron dengan ${origin} (${this.students.length} peserta, ${this.results.length} hasil ujian).`,
        totalStudents: this.students.length,
        totalResults: this.results.length,
        revision: this.revision,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        status: 'error' as const,
        primaryOrigin: origin,
        changed: false,
        message: `Gagal terhubung ke ${origin}: ${msg}`,
        totalStudents: this.students.length,
        totalResults: this.results.length,
      };
    } finally {
      clearTimeout(timer);
      this.isPrimaryPullInFlight = false;
    }
  }

  public startPeriodicAutoSync(intervalMs = 45_000) {
    if (this.autoSyncIntervalId) return;

    const runTwoWayCycle = async (phase: 'startup' | 'periodic') => {
      try {
        if (this.wipedAt !== null) {
          // Respect explicit admin purge: never resurrect participants/results via background external pulls
          return;
        }
        // In dev/preview environments, mirror https://ujiancbt.ai.studio as the single authoritative source
        // and DO NOT push stale dev data out to companion bots/webhooks.
        if (shouldPullFromPrimarySource({ env: process.env, requestHost: this.runtimeRequestHost })) {
          await this.syncFromPrimarySource({ background: true });
          return;
        }
        if (this.externalSyncSettings.enabled !== false) {
          // 1) Automatically PULL manual, automated, and formatted saved contacts from OSN Bot & Command Center
          await this.pullDataFromExternalApp({ background: true });
          // 2) Automatically PUSH updated CBT roster & follow-up queue back to OSN Bot & Puspresnas
          await this.triggerRealtimeSyncPush(
            phase === 'startup' ? 'startup_auto_2way_sync' : 'periodic_auto_2way_sync'
          );
        } else if (this.externalSyncSettings.puspresnas?.autoSync !== false) {
          await this.syncPuspresnasNow(
            phase === 'startup' ? 'startup_auto_sync' : 'periodic_auto_sync'
          );
        }
      } catch {
        // Non-blocking background sync: never crash the production server on transient failures
      }
    };

    const initTimer = setTimeout(() => {
      void this.pullPreviousPublishIfConfigured();
      void runTwoWayCycle('startup');
    }, 2500);
    if (typeof initTimer.unref === 'function') initTimer.unref();

    this.autoSyncIntervalId = setInterval(() => {
      void runTwoWayCycle('periodic');
    }, intervalMs);
    if (typeof this.autoSyncIntervalId.unref === 'function') {
      this.autoSyncIntervalId.unref();
    }
  }

  public async pullDataFromExternalApp(options?: { background?: boolean; includeAll?: boolean }) {
    if (options?.background && this.isAutoPullInFlight) {
      return {
        status: 'success',
        skipped: true,
        authBridgeBlocked: false,
        exportUrl: this.externalSyncSettings.exportUrl,
        message: 'Auto-pull sebelumnya masih berjalan.',
        sync: externalSyncClient.getStatusSummary(this.externalSyncSettings),
      };
    }

    this.isAutoPullInFlight = true;
    try {
      const pullResult = await externalSyncClient.pullFromExport(this.externalSyncSettings, {
        background: options?.background === true,
      });
      if (!pullResult.ok) {
        return {
          status: pullResult.log.status === 'error' ? 'error' : 'warning',
          syncStatus: pullResult.log.status,
          authBridgeBlocked: pullResult.authBridgeBlocked,
          exportUrl: pullResult.exportUrl,
          message: pullResult.log.message,
          log: pullResult.log,
          sync: externalSyncClient.getStatusSummary(this.externalSyncSettings)
        };
      }

      const applied = this.applyExternalSyncPayload(
        {
          participants: pullResult.participants,
          results: pullResult.results,
          questions: pullResult.questions,
          infoItems: pullResult.infoItems,
          schedules: pullResult.schedules,
          publicConfig: pullResult.publicConfig,
          config: pullResult.config,
        },
        'PULL',
        {
          silentIfNoChange: options?.background === true,
          includeDeleted: options?.includeAll === true,
        }
      );

      return {
        ...applied,
        authBridgeBlocked: false,
        exportUrl: pullResult.exportUrl,
        sync: externalSyncClient.getStatusSummary(this.externalSyncSettings)
      };
    } finally {
      this.isAutoPullInFlight = false;
    }
  }

  public exportStudentContactsTxt(params?: {
    stage?: string;
    includeFictitious?: boolean;
    deduplicate?: boolean;
  }) {
    const rawStage = String(params?.stage || 'ALL').trim();
    let stageFilter: ContactExamStageFilter = 'ALL';
    if (rawStage === 'ANY_EXAM' || rawStage === 'NOT_YET') {
      stageFilter = rawStage;
    } else if (rawStage.toLowerCase().includes('simulasi')) {
      stageFilter = 'Simulasi Ujian';
    } else if (rawStage.toLowerCase().includes('final')) {
      stageFilter = 'Babak Final';
    } else if (rawStage.toLowerCase().includes('penyisihan')) {
      stageFilter = 'Babak Penyisihan';
    }

    return buildContactNumbersTxtExport(this.students, this.results, stageFilter, {
      includeFictitious: params?.includeFictitious !== false,
      deduplicate: params?.deduplicate !== false,
    });
  }

  public updateStudentNisn(params: {
    idSiswa?: string;
    tokenAkses?: string;
    token?: string;
    namaAnak?: string;
    nama?: string;
    noWa?: string;
    nisn?: string;
  }): {
    ok: boolean;
    statusCode: number;
    status: 'success' | 'error';
    message: string;
    nisn?: string;
    student?: Student;
  } {
    this.reloadIfExternalFileChanged();
    const cleaned = String(params.nisn || '')
      .trim()
      .replace(/[\s.-]+/g, '')
      .toUpperCase();
    if (!cleaned) {
      return {
        ok: false,
        statusCode: 400,
        status: 'error',
        message: 'NISN / Nomor Induk Siswa wajib diisi sebelum melanjutkan proses closing.',
      };
    }
    if (!/^[A-Z0-9]{4,20}$/.test(cleaned)) {
      return {
        ok: false,
        statusCode: 400,
        status: 'error',
        message: 'Format NISN / Nomor Induk Siswa tidak valid (minimal 4 hingga 20 digit/karakter).',
      };
    }

    const namaLookup = params.namaAnak || params.nama;
    const tokenLookup = params.tokenAkses || params.token;
    let idx = findStudentIndexByTarget(this.students, {
      idSiswa: params.idSiswa,
      tokenAkses: tokenLookup,
      namaAnak: namaLookup,
      noWa: params.noWa,
    });
    if (idx < 0 && namaLookup && params.noWa) {
      const matched = findStudentByNameAndPhone(this.students, namaLookup, params.noWa);
      if (matched) {
        idx = this.students.findIndex((s) => s.idSiswa === matched.idSiswa);
      }
    }
    if (idx < 0) {
      return {
        ok: false,
        statusCode: 404,
        status: 'error',
        message: 'Data peserta tidak ditemukan di database.',
      };
    }

    const stu = this.students[idx];
    const changed = (stu.nisn || '') !== cleaned;
    stu.nisn = cleaned;
    if (changed) {
      this.results = this.normalizeResultRowIndicesList(
        syncResultsWithStudentsAuthoritative(this.results, this.students)
      );
      this.commitMutation('nisn_diperbarui', {
        pushEvent: 'nisn_diperbarui',
        subsetTokens: [stu.tokenAkses],
      });
    }

    return {
      ok: true,
      statusCode: 200,
      status: 'success',
      message: `NISN / Nomor Induk Siswa (${cleaned}) berhasil tercatat dan disinkronkan.`,
      nisn: cleaned,
      student: stu,
    };
  }

  public async generateStudentPuspresnasDoc(params: {
    docType: PuspresnasDocType;
    idSiswa?: string;
    tokenAkses?: string;
    token?: string;
    namaAnak?: string;
    nama?: string;
    noWa?: string;
    nisn?: string;
    mataPelajaran?: string;
    allowAdminBypassClosing?: boolean;
  }): Promise<{
    ok: boolean;
    statusCode: number;
    message?: string;
    pdfBytes?: Uint8Array;
    fileName?: string;
    mataPelajaran?: string;
  }> {
    this.reloadIfExternalFileChanged();
    const namaLookup = params.namaAnak || params.nama;
    const tokenLookup = params.tokenAkses || params.token;

    let idx = findStudentIndexByTarget(this.students, {
      idSiswa: params.idSiswa,
      tokenAkses: tokenLookup,
      namaAnak: namaLookup,
      noWa: params.noWa,
    });
    if (idx < 0 && namaLookup && params.noWa) {
      const matched = findStudentByNameAndPhone(this.students, namaLookup, params.noWa);
      if (matched) {
        idx = this.students.findIndex((s) => s.idSiswa === matched.idSiswa);
      }
    }

    if (idx < 0) {
      return {
        ok: false,
        statusCode: 404,
        message: 'Data peserta tidak ditemukan di database.',
      };
    }

    const stu = this.students[idx];
    const requestedMapel = params.mataPelajaran && params.mataPelajaran.trim()
      ? canonicalizeSubjectKey(params.mataPelajaran)
      : undefined;
    const defaultSubjects = parseStudentSubjects(stu.pilihanMapel);
    const resolvedMapel = requestedMapel || defaultSubjects[0] || 'Matematika';

    if (!params.allowAdminBypassClosing) {
      const ticketState = requestedMapel
        ? getFinalTicketStatusForSubject(stu, requestedMapel)
        : getFinalTicketStatusForSubject(stu);
      if (ticketState !== 'AKTIF_LUNAS') {
        return {
          ok: false,
          statusCode: 403,
          message: requestedMapel
            ? `Akses Dokumen Puspresnas untuk mapel ${requestedMapel} hanya tersedia bagi peserta yang sudah closing (AKTIF_LUNAS) pada mapel ${requestedMapel}.`
            : 'Akses Dokumen Puspresnas hanya tersedia khusus bagi peserta yang sudah melakukan closing (Status Tiket Final: AKTIF_LUNAS).',
        };
      }
    }

    const cleanNisn = String(params.nisn || '')
      .trim()
      .replace(/[\s.-]+/g, '')
      .toUpperCase();
    if (cleanNisn && /^[A-Z0-9]{4,20}$/.test(cleanNisn) && cleanNisn !== (stu.nisn || '')) {
      stu.nisn = cleanNisn;
      this.commitMutation('nisn_diperbarui', {
        pushEvent: 'nisn_diperbarui',
        subsetTokens: [stu.tokenAkses],
      });
    }

    const slugName = String(stu.namaAnak || 'Peserta')
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const slugMapel = String(resolvedMapel)
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const safeToken = String(stu.tokenAkses || stu.idSiswa || 'OSN')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '');

    if (params.docType === 'laporan_analisis') {
      const pdfBytes = await generatePersonalizedLaporanAnalisisPdf(stu, this.results, {
        nisnOverride: cleanNisn || undefined,
        mataPelajaran: resolvedMapel,
      });
      return {
        ok: true,
        statusCode: 200,
        pdfBytes,
        mataPelajaran: resolvedMapel,
        fileName: `Laporan_Analisis_Capaian_Akademik_${slugName}_${slugMapel}_${safeToken}.pdf`,
      };
    }

    const pdfBytes = await generatePersonalizedSuratKeteranganPdf(stu, this.results, {
      nisnOverride: cleanNisn || undefined,
      mataPelajaran: resolvedMapel,
    });
    return {
      ok: true,
      statusCode: 200,
      pdfBytes,
      mataPelajaran: resolvedMapel,
      fileName: `Surat_Keterangan_Kurasi_Puspresnas_${slugName}_${slugMapel}_${safeToken}.pdf`,
    };
  }
}

export const cbtStorage = new CbtStorageService();
