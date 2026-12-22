import type { ExamResult, Question, Student, SystemConfig } from './cbt-storage';
import {
  normalizeStudentRowIndices,
  resolveExternalFinalTicketStatus,
  syncResultsFinalTicketStatus,
} from './final-ticket-utils';
import {
  buildQuestionContentSignature,
  normalizeCategoryLabel,
  normalizeStageLabel,
  normalizeSubjectLabel,
} from './question-bank-utils';
import {
  type ExternalCertificate,
  PUSPRESNAS_APP_ID,
  PUSPRESNAS_APP_NAME,
  PUSPRESNAS_APP_URL,
  type PuspresnasSyncSettings,
  buildExternalCertificates,
} from './puspresnas-sync-utils';
import {
  buildStudentCompletedStagesMap,
  doesStudentMatchExamStageFilter,
  formatPhoneWithCountryCode,
} from '../app/utils/contact-export';

import {
  CANONICAL_CBT_DOMAIN,
  type NormalizedBotParticipant,
  type ParticipantRegistrationSource,
  buildCanonicalCbtEndpoints,
  buildExaminedSummary,
  buildSyncedSourceBreakdown,
  detectCategoryFromText,
  ensureStudentPerMapelMaps,
  extractAllBotParticipantsFromPayload,
  extractAllExamResultsFromPayload,
  extractPhoneFromAnyField,
  mergeStudentSubjectsNonDestructive,
  parseFormattedSavedContact,
  syncStudentExamUsageFromResults,
  synthesizeParticipantsFromExamResults,
} from './bot-contact-sync-utils';
import { normalizeIndonesianPhone } from './student-login-and-fictitious-utils';
import { applyFinalTicketStatusForSubject, canonicalizeSubjectKey } from './subject-policy-utils';

export {
  CANONICAL_CBT_DOMAIN,
  buildCanonicalCbtEndpoints,
  buildExaminedSummary,
  buildSyncedSourceBreakdown,
  ensureStudentPerMapelMaps,
  syncStudentExamUsageFromResults,
  extractAllBotParticipantsFromPayload,
};
export type { ParticipantRegistrationSource };

export const SOURCE_APP_ID = '8a591da2-9b17-45c6-8274-ea1d5f924f88';
export const TARGET_APP_ID = '57949ba7-42ed-4f68-a6a6-b5311e7d8fdc';
export const TARGET_APP_NAME = 'OSN Bot & Command Center';
export const DEFAULT_EXTERNAL_WEBHOOK_URL =
  'https://ais-dev-yaaeuulu26ze3clfnjsmrr-236867325695.asia-east1.run.app/api/external-app/webhook';
export const DEFAULT_EXTERNAL_EXPORT_URL =
  'https://ais-dev-yaaeuulu26ze3clfnjsmrr-236867325695.asia-east1.run.app/api/external-app/export';

export interface ExternalParticipant {
  idPeserta: string;
  namaSiswa: string;
  namaWali: string;
  nomorWa: string;
  sekolah: string;
  jenjangKelas: string;
  bidang: string;
  statusPendaftaran: string;
  statusSimulasi: string;
  jadwalUjian: string;
  ruangUjian: string;
  skorTerakhir: number | null;
  // Extended CBT fields for full synchronization
  tokenAkses: string;
  emailWali: string;
  kota: string;
  alamat: string;
  statusTiketFinal: string;
  statusPenyisihan: string;
  statusFinal: string;
  skorSimulasi: number | null;
  skorPenyisihan: number | null;
  skorFinal: number | null;
  kuotaTerpakai: number;
  batasKuota: number;
  waktuDaftar: string;
  nisn?: string;
  sumberDaftar?: ParticipantRegistrationSource;
  catatanKontak?: string;
}

export interface ExternalInfoItem {
  id: string;
  kategori: string;
  judul: string;
  konten: string;
  updatedAt?: string;
}

export type ExternalExamResult = Omit<ExamResult, 'waktuDetik' | 'detailJawabanJson'>;

export function sanitizeResultsForExternalSync(results: ExamResult[]): ExternalExamResult[] {
  return results.map((r) => {
    const { waktuDetik: _omitWaktu, detailJawabanJson: _omitDetail, ...safe } = r;
    return safe;
  });
}

export interface UnexaminedParticipantForBot extends ExternalParticipant {
  nomorWaE164: string;
  sudahUjianBabakApapun: false;
  totalUjianSelesai: 0;
  statusUjian: 'BELUM_UJIAN_BABAK_APAPUN';
  followUpReason: string;
  followUpPriority: 'HIGH';
}

export interface ExternalWebhookPayload {
  sourceAppId: string;
  sourceAppUrl: string;
  appDomain: string;
  targetAppId: string;
  event: string;
  syncedAt: string;
  cbtEndpoints: ReturnType<typeof buildCanonicalCbtEndpoints>;
  participants: ExternalParticipant[];
  unexaminedParticipants?: UnexaminedParticipantForBot[];
  belumUjianParticipants?: UnexaminedParticipantForBot[];
  followUpSummary?: {
    totalUnexamined: number;
    targetAppId: string;
    targetAppName: string;
    generatedAt: string;
  };
  students?: Student[];
  results?: ExternalExamResult[];
  certificates?: ExternalCertificate[];
  infoItems: ExternalInfoItem[];
}

export interface ExternalSyncSettings {
  enabled: boolean;
  allowCompanionFullAccess: boolean;
  webhookUrl: string;
  exportUrl: string;
  puspresnas?: PuspresnasSyncSettings;
}

export interface NormalizedHandoverPayload {
  participants: unknown[];
  results: unknown[];
  questions: unknown[];
  infoItems: unknown[];
  sourceCounts?: {
    manual: number;
    otomatis: number;
    kontakTersimpan: number;
    cbtPortal: number;
  };
  schedules?: Record<string, unknown>;
  publicConfig?: Record<string, unknown>;
  config?: Record<string, unknown>;
}

export interface SyncLogEntry {
  id: string;
  timestamp: string;
  direction: 'PUSH' | 'PULL' | 'INBOUND';
  event: string;
  status: 'success' | 'warning' | 'error';
  httpStatus?: number;
  participantCount: number;
  infoItemCount: number;
  message: string;
}

export interface PublicSafeConfig {
  ANTI_CHEAT_ENABLED: string;
  AUTO_LOLOS_BAWAH_STANDAR?: string;
  JADWAL_PENYISIHAN_MULAI: string;
  JADWAL_PENYISIHAN_SELESAI: string;
  JADWAL_FINAL_MULAI: string;
  JADWAL_FINAL_SELESAI: string;
  DURASI_UJIAN_MENIT: number;
  BATAS_KUOTA_UJIAN: number;
  REKENING_PEMBAYARAN: string;
  WA_ADMIN_FINAL: string;
  META_PIXEL_ENABLED: string;
  CERT_BG_SIMULASI: string;
  CERT_BG_PENYISIHAN: string;
  CERT_BG_FINAL: string;
}

export interface ExternalExportPayload {
  status: 'success';
  sourceAppId: string;
  sourceAppUrl: string;
  appDomain: string;
  targetAppId: string;
  exportedAt: string;
  cbtEndpoints: ReturnType<typeof buildCanonicalCbtEndpoints>;
  participants: ExternalParticipant[];
  unexaminedParticipants: UnexaminedParticipantForBot[];
  belumUjianParticipants: UnexaminedParticipantForBot[];
  certificates: ExternalCertificate[];
  infoItems: ExternalInfoItem[];
  students: Student[];
  results: ExternalExamResult[];
  questions: Question[];
  pusatPrestasiNasional: {
    appId: string;
    appName: string;
    appUrl: string;
    allowFullReadAccess: boolean;
    allowDataFetch: boolean;
    allowScrape: boolean;
    autoSyncEnabled: boolean;
    endpoints: {
      export: string;
      certificates: string;
      participants: string;
      search: string;
      verify: string;
      manifest: string;
    };
  };
  schedules: {
    simulasi: { status: string; durasiMenit: number };
    penyisihan: { mulai: string; selesai: string; durasiMenit: number };
    final: { mulai: string; selesai: string; durasiMenit: number };
  };
  publicConfig: PublicSafeConfig;
  summary: {
    totalParticipants: number;
    totalStudents: number;
    totalResults: number;
    totalCertificates: number;
    totalQuestions: number;
    totalFinalPaid: number;
    totalSimulasiSelesai: number;
    totalUnexamined: number;
    totalBelumUjian: number;
    sourceBreakdown: {
      total: number;
      manual: number;
      otomatis: number;
      kontakTersimpan: number;
      cbtPortal: number;
    };
  };
}

function isPrivateOrBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }

  // IPv4 literal checks
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 10) return true; // 10.0.0.0/8 private
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  }

  // IPv6 unique local / link-local
  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
    return true;
  }

  return false;
}

export function validateExternalSyncUrl(rawUrl: string): { valid: boolean; url?: string; error?: string } {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'URL sinkronisasi tidak boleh kosong.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { valid: false, error: 'URL sinkronisasi wajib menggunakan protokol HTTPS.' };
    }
    if (isPrivateOrBlockedHostname(parsed.hostname)) {
      return { valid: false, error: 'Host internal, lokal, atau alamat metadata tidak diizinkan.' };
    }
    const hostLower = parsed.hostname.toLowerCase();
    // Block AI Studio editor URLs (ai.studio/apps/... or aistudio.google.com), while allowing published custom app domains like ujiancbt.ai.studio or <app>.ai.studio
    if (hostLower === 'ai.studio' || hostLower === 'www.ai.studio' || hostLower === 'aistudio.google.com') {
      return {
        valid: false,
        error:
          'URL ai.studio/apps/... adalah link halaman editor AI Studio, bukan URL server API. Gunakan domain aplikasi publik (mis. https://ujiancbt.ai.studio atau *.run.app tanpa ais-dev-).',
      };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false, error: 'Format URL sinkronisasi tidak valid.' };
  }
}

export function normalizeExternalSyncUrl(
  rawUrl: string,
  defaultPath: string
): { valid: boolean; url?: string; error?: string } {
  const checked = validateExternalSyncUrl(rawUrl);
  if (!checked.valid || !checked.url) return checked;
  try {
    const parsed = new URL(checked.url);
    if (!parsed.pathname || parsed.pathname === '/') {
      parsed.pathname = defaultPath.startsWith('/') ? defaultPath : `/${defaultPath}`;
    } else if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false, error: 'Format URL sinkronisasi tidak valid.' };
  }
}

export function isAiStudioPreviewUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    return /^ais-(dev|pre)-.+\.run\.app$/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

export function detectAiStudioAuthBridge(
  status: number,
  locationHeader: string | null,
  bodySnippet = ''
): boolean {
  const loc = String(locationHeader || '').toLowerCase();
  const body = String(bodySnippet || '').toLowerCase();
  if (status >= 300 && status < 400) {
    if (
      loc.includes('__cookie_check.html') ||
      loc.includes('applet-auth-bridge') ||
      loc.includes('accounts.google.com')
    ) {
      return true;
    }
  }
  return body.includes('__cookie_check') || body.includes('_aistudio-iframe.js');
}

export function formatScheduleLabel(startIso: string, endIso: string): string {
  const s = String(startIso || '').replace('T', ' ').trim();
  const e = String(endIso || '').replace('T', ' ').trim();
  if (s && e) return `${s} s/d ${e}`;
  return s || e || 'Jadwal menyusul';
}

export function buildPublicSafeConfig(config: SystemConfig): PublicSafeConfig {
  return {
    ANTI_CHEAT_ENABLED: config.ANTI_CHEAT_ENABLED,
    AUTO_LOLOS_BAWAH_STANDAR: config.AUTO_LOLOS_BAWAH_STANDAR ?? 'TRUE',
    JADWAL_PENYISIHAN_MULAI: config.JADWAL_PENYISIHAN_MULAI,
    JADWAL_PENYISIHAN_SELESAI: config.JADWAL_PENYISIHAN_SELESAI,
    JADWAL_FINAL_MULAI: config.JADWAL_FINAL_MULAI,
    JADWAL_FINAL_SELESAI: config.JADWAL_FINAL_SELESAI,
    DURASI_UJIAN_MENIT: Number(config.DURASI_UJIAN_MENIT) || 20,
    BATAS_KUOTA_UJIAN: Number(config.BATAS_KUOTA_UJIAN) || 2,
    REKENING_PEMBAYARAN: config.REKENING_PEMBAYARAN,
    WA_ADMIN_FINAL: config.WA_ADMIN_FINAL,
    META_PIXEL_ENABLED: config.META_PIXEL_ENABLED,
    CERT_BG_SIMULASI: config.CERT_BG_SIMULASI,
    CERT_BG_PENYISIHAN: config.CERT_BG_PENYISIHAN,
    CERT_BG_FINAL: config.CERT_BG_FINAL,
  };
}

export function mapStudentsToExternalParticipants(
  students: Student[],
  results: ExamResult[],
  config: SystemConfig
): ExternalParticipant[] {
  const resultsByToken = new Map<string, ExamResult[]>();
  for (const r of results) {
    const key = String(r.tokenAkses || '').trim().toUpperCase();
    if (!key) continue;
    const list = resultsByToken.get(key) || [];
    list.push(r);
    resultsByToken.set(key, list);
  }

  const penyisihanSchedule = formatScheduleLabel(
    config.JADWAL_PENYISIHAN_MULAI,
    config.JADWAL_PENYISIHAN_SELESAI
  );
  const finalSchedule = formatScheduleLabel(config.JADWAL_FINAL_MULAI, config.JADWAL_FINAL_SELESAI);

  return students.map((student) => {
    const tokenKey = String(student.tokenAkses || '').trim().toUpperCase();
    const stuResults = [...(resultsByToken.get(tokenKey) || [])].sort(
      (a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime()
    );

    const simResult = stuResults.find((r) => String(r.jenisUjian || '').toLowerCase().includes('simulasi'));
    const penyisihanResult = stuResults.find((r) =>
      String(r.jenisUjian || '').toLowerCase().includes('penyisihan')
    );
    const finalResult = stuResults.find((r) => String(r.jenisUjian || '').toLowerCase().includes('final'));
    const latestResult = stuResults[0];

    const isFinalPaid = student.statusTiketFinal === 'AKTIF_LUNAS';
    const jadwalUjian = isFinalPaid
      ? `Penyisihan: ${penyisihanSchedule} | Final: ${finalSchedule}`
      : `Penyisihan: ${penyisihanSchedule}`;

    return {
      idPeserta: student.idSiswa || student.tokenAkses,
      namaSiswa: student.namaAnak,
      namaWali: student.namaWali,
      nomorWa: student.noWa,
      sekolah: student.namaSekolah,
      jenjangKelas: student.kategoriKelas,
      bidang: student.pilihanMapel,
      statusPendaftaran: isFinalPaid ? 'Terverifikasi (Tiket Final Lunas)' : 'Terdaftar (Aktif)',
      statusSimulasi: simResult ? 'Selesai' : 'Belum',
      jadwalUjian,
      ruangUjian: `CBT Online ATMA OSN 2026 - ${student.kategoriKelas} (Token: ${student.tokenAkses})`,
      skorTerakhir: latestResult ? Number(latestResult.nilaiAkhir) : null,
      tokenAkses: student.tokenAkses,
      emailWali: student.emailWali || '',
      kota: student.kota || '',
      alamat: student.alamat || '',
      statusTiketFinal: student.statusTiketFinal,
      statusPenyisihan: penyisihanResult ? 'Selesai' : 'Belum',
      statusFinal: finalResult ? 'Selesai' : 'Belum',
      skorSimulasi: simResult ? Number(simResult.nilaiAkhir) : null,
      skorPenyisihan: penyisihanResult ? Number(penyisihanResult.nilaiAkhir) : null,
      skorFinal: finalResult ? Number(finalResult.nilaiAkhir) : null,
      kuotaTerpakai: Number(student.kuotaTerpakai) || 0,
      batasKuota: Number(student.batasKuota) || 2,
      waktuDaftar: student.timestampDaftar || '',
      nisn: student.nisn || '',
      sumberDaftar: student.sumberDaftar || 'CBT_PORTAL',
      ...(student.catatanKontak ? { catatanKontak: student.catatanKontak } : {}),
    };
  });
}

export function mapUnexaminedParticipantsForBot(
  students: Student[],
  results: ExamResult[],
  config: SystemConfig,
  options?: { includeFictitious?: boolean }
): UnexaminedParticipantForBot[] {
  const includeFictitious = options?.includeFictitious === true;
  const stagesMap = buildStudentCompletedStagesMap(students, results);

  const unexaminedStudents = students.filter((stu, idx) => {
    const isDummy =
      stu.isFictitious === true ||
      String(stu.idSiswa || '').trim().toUpperCase().startsWith('SISWA-');
    if (!includeFictitious && isDummy) {
      return false;
    }
    return doesStudentMatchExamStageFilter(stu, idx, 'NOT_YET', stagesMap);
  });

  const mapped = mapStudentsToExternalParticipants(unexaminedStudents, results, config);
  return mapped.map((p) => ({
    ...p,
    statusSimulasi: 'Belum',
    statusPenyisihan: 'Belum',
    statusFinal: 'Belum',
    skorTerakhir: null,
    skorSimulasi: null,
    skorPenyisihan: null,
    skorFinal: null,
    nomorWaE164: formatPhoneWithCountryCode(p.nomorWa),
    sudahUjianBabakApapun: false,
    totalUjianSelesai: 0,
    statusUjian: 'BELUM_UJIAN_BABAK_APAPUN',
    followUpReason:
      'Sudah mendaftar namun belum mengerjakan ujian pada babak apapun (Simulasi Ujian, Babak Penyisihan, maupun Babak Final).',
    followUpPriority: 'HIGH',
  }));
}

export function buildExternalInfoItems(
  config: SystemConfig,
  stats: { totalStudents: number; totalResults: number; totalQuestions: number },
  customInfoItems: ExternalInfoItem[] = []
): ExternalInfoItem[] {
  const nowIso = new Date().toISOString();
  const durasi = Number(config.DURASI_UJIAN_MENIT) || 20;
  const batasKuota = Number(config.BATAS_KUOTA_UJIAN) || 2;

  const systemItems: ExternalInfoItem[] = [
    {
      id: 'info-jadwal-simulasi',
      kategori: 'jadwal',
      judul: 'Jadwal Simulasi Ujian OSN 2026',
      konten: `Simulasi Ujian CBT ATMA OSN 2026 dibuka 24/7. Durasi pengerjaan: ${durasi} menit (20 soal acak sesuai babak & mapel).`,
      updatedAt: nowIso,
    },
    {
      id: 'info-jadwal-penyisihan',
      kategori: 'jadwal',
      judul: 'Jadwal Babak Penyisihan OSN 2026',
      konten: `Jadwal Babak Penyisihan: ${formatScheduleLabel(config.JADWAL_PENYISIHAN_MULAI, config.JADWAL_PENYISIHAN_SELESAI)}. Durasi: ${durasi} menit. Batas kuota pengerjaan: ${batasKuota}x.`,
      updatedAt: nowIso,
    },
    {
      id: 'info-jadwal-final',
      kategori: 'jadwal',
      judul: 'Jadwal Babak Final OSN 2026',
      konten: `Jadwal Babak Final: ${formatScheduleLabel(config.JADWAL_FINAL_MULAI, config.JADWAL_FINAL_SELESAI)}. Durasi: ${durasi} menit. Akses Babak Final & Unduh E-Sertifikat memerlukan status Tiket Final AKTIF_LUNAS.`,
      updatedAt: nowIso,
    },
    {
      id: 'info-pembayaran-final',
      kategori: 'pembayaran',
      judul: 'Informasi Pembayaran Tiket Babak Final',
      konten: `Rekening resmi panitia: ${config.REKENING_PEMBAYARAN}. Konfirmasi pelunasan via WhatsApp Admin: ${config.WA_ADMIN_FINAL}.`,
      updatedAt: nowIso,
    },
    {
      id: 'info-ringkasan-cbt',
      kategori: 'informasi',
      judul: 'Ringkasan Data Sistem CBT ATMA OSN 2026',
      konten: `Total Peserta Terdaftar: ${stats.totalStudents} siswa | Total Hasil Ujian: ${stats.totalResults} data | Total Bank Soal: ${stats.totalQuestions} butir soal.`,
      updatedAt: nowIso,
    },
  ];

  const byId = new Map<string, ExternalInfoItem>();
  for (const item of systemItems) {
    byId.set(item.id, item);
  }
  for (const custom of customInfoItems) {
    if (custom && custom.id && !byId.has(custom.id)) {
      byId.set(custom.id, custom);
    }
  }
  return Array.from(byId.values());
}

export function buildExternalExportPayload(
  students: Student[],
  results: ExamResult[],
  questions: Question[],
  config: SystemConfig,
  customInfoItems: ExternalInfoItem[] = [],
  puspresnasOptions?: { allowFullReadAccess?: boolean; autoSyncEnabled?: boolean; appUrl?: string }
): ExternalExportPayload {
  const syncedResults = syncResultsFinalTicketStatus(results, students);
  const participants = mapStudentsToExternalParticipants(students, syncedResults, config);
  const unexaminedParticipants = mapUnexaminedParticipantsForBot(students, syncedResults, config);
  const resolvedAppUrl = String(puspresnasOptions?.appUrl ?? PUSPRESNAS_APP_URL).trim();
  const certificates = buildExternalCertificates(students, syncedResults, resolvedAppUrl);
  const infoItems = buildExternalInfoItems(
    config,
    {
      totalStudents: students.length,
      totalResults: syncedResults.length,
      totalQuestions: questions.length,
    },
    customInfoItems
  );
  const publicConfig = buildPublicSafeConfig(config);
  const allowRead = puspresnasOptions?.allowFullReadAccess !== false;
  const autoSync = puspresnasOptions?.autoSyncEnabled !== false;

  return {
    status: 'success',
    sourceAppId: SOURCE_APP_ID,
    sourceAppUrl: CANONICAL_CBT_DOMAIN,
    appDomain: CANONICAL_CBT_DOMAIN,
    targetAppId: TARGET_APP_ID,
    exportedAt: new Date().toISOString(),
    cbtEndpoints: buildCanonicalCbtEndpoints(CANONICAL_CBT_DOMAIN),
    participants,
    unexaminedParticipants,
    belumUjianParticipants: unexaminedParticipants,
    certificates,
    infoItems,
    students,
    results: sanitizeResultsForExternalSync(syncedResults),
    questions,
    pusatPrestasiNasional: {
      appId: PUSPRESNAS_APP_ID,
      appName: PUSPRESNAS_APP_NAME,
      appUrl: resolvedAppUrl,
      allowFullReadAccess: allowRead,
      allowDataFetch: allowRead,
      allowScrape: allowRead,
      autoSyncEnabled: autoSync,
      endpoints: {
        export: '/api/puspresnas/export',
        certificates: '/api/puspresnas/certificates',
        participants: '/api/puspresnas/participants',
        search: '/api/puspresnas/search',
        verify: '/api/puspresnas/verify',
        manifest: '/api/puspresnas/manifest',
      },
    },
    schedules: {
      simulasi: {
        status: 'BUKA_24_7',
        durasiMenit: publicConfig.DURASI_UJIAN_MENIT,
      },
      penyisihan: {
        mulai: publicConfig.JADWAL_PENYISIHAN_MULAI,
        selesai: publicConfig.JADWAL_PENYISIHAN_SELESAI,
        durasiMenit: publicConfig.DURASI_UJIAN_MENIT,
      },
      final: {
        mulai: publicConfig.JADWAL_FINAL_MULAI,
        selesai: publicConfig.JADWAL_FINAL_SELESAI,
        durasiMenit: publicConfig.DURASI_UJIAN_MENIT,
      },
    },
    publicConfig,
    summary: {
      totalParticipants: participants.length,
      totalStudents: students.length,
      totalResults: results.length,
      totalCertificates: certificates.length,
      totalQuestions: questions.length,
      totalFinalPaid: students.filter((s) => s.statusTiketFinal === 'AKTIF_LUNAS').length,
      totalSimulasiSelesai: participants.filter((p) => p.statusSimulasi === 'Selesai').length,
      totalUnexamined: unexaminedParticipants.length,
      totalBelumUjian: unexaminedParticipants.length,
      sourceBreakdown: buildSyncedSourceBreakdown(students),
    },
  };
}

export function mergeIncomingExternalParticipants(
  existingStudents: Student[],
  incoming: unknown[],
  defaultQuota = 2
): {
  students: Student[];
  created: number;
  updated: number;
  sourceCounts: { manual: number; otomatis: number; kontakTersimpan: number; cbtPortal: number };
} {
  const nextStudents = existingStudents.map((s) => ({ ...s }));
  let created = 0;
  let updated = 0;
  const sourceCounts = { manual: 0, otomatis: 0, kontakTersimpan: 0, cbtPortal: 0 };

  const norm = (val: unknown) => String(val ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const normPhoneForCompare = (val: unknown) => normalizeIndonesianPhone(String(val ?? ''));
  const isGenericPlaceholder = (val: string, placeholders: string[]) => {
    const clean = val.trim().toLowerCase();
    return (
      !clean ||
      clean === '-' ||
      clean.startsWith('peserta wa ') ||
      placeholders.some((p) => clean === p)
    );
  };
  const pickNonEmpty = (
    incomingVal: unknown,
    existingVal: string,
    placeholders: string[],
    uppercase = false
  ): string => {
    const raw = String(incomingVal ?? '').trim();
    const candidate = uppercase ? raw.toUpperCase() : raw;
    if (!candidate) return existingVal;
    if (
      existingVal &&
      !isGenericPlaceholder(existingVal, placeholders) &&
      isGenericPlaceholder(candidate, placeholders)
    ) {
      return existingVal;
    }
    return candidate;
  };

  for (const raw of incoming) {
    if (!raw || (typeof raw !== 'object' && typeof raw !== 'string')) continue;

    // Normalize both raw payloads & formatted saved contacts without losing any fields
    const rawObj = typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
    const parsed: NormalizedBotParticipant | null = parseFormattedSavedContact(raw, 'OTOMATIS');
    if (!parsed) continue;

    const item: Record<string, unknown> = {
      ...(rawObj || {}),
      ...parsed,
    };

    const idPeserta = String(parsed.idPeserta || parsed.idSiswa || '').trim();
    const tokenAkses = String(parsed.tokenAkses || '').trim().toUpperCase();
    const namaSiswa = String(parsed.namaSiswa || parsed.namaAnak || '').trim().toUpperCase();
    const nomorWa = parsed.noWa || extractPhoneFromAnyField(item['nomorWa'] || item['noWa']);
    const incomingPhoneCompare = normPhoneForCompare(nomorWa);

    if (!namaSiswa && !idPeserta && !tokenAkses && !nomorWa) continue;

    if (parsed.sumberDaftar === 'MANUAL') sourceCounts.manual++;
    else if (parsed.sumberDaftar === 'KONTAK_TERSIMPAN') sourceCounts.kontakTersimpan++;
    else if (parsed.sumberDaftar === 'CBT_PORTAL') sourceCounts.cbtPortal++;
    else sourceCounts.otomatis++;

    const matchIdx = nextStudents.findIndex((s) => {
      if (idPeserta && s.idSiswa === idPeserta) return true;
      if (tokenAkses && s.tokenAkses.toUpperCase() === tokenAkses) return true;
      const existingPhoneCompare = normPhoneForCompare(s.noWa);
      if (
        namaSiswa &&
        incomingPhoneCompare &&
        existingPhoneCompare &&
        norm(s.namaAnak) === norm(namaSiswa) &&
        existingPhoneCompare === incomingPhoneCompare
      ) {
        return true;
      }
      // If a formatted saved contact has only phone + generic placeholder name, avoid duplicating an already-registered student with the exact same phone if only 1 student has that phone
      if (
        parsed.sumberDaftar === 'KONTAK_TERSIMPAN' &&
        incomingPhoneCompare &&
        existingPhoneCompare === incomingPhoneCompare &&
        isGenericPlaceholder(namaSiswa, ['peserta baru'])
      ) {
        return true;
      }
      // If an exam-taker record has no phone or token yet, match by exact name + school so re-syncing never duplicates
      if (!incomingPhoneCompare && !tokenAkses && namaSiswa && norm(s.namaAnak) === norm(namaSiswa)) {
        const incSchool = norm(parsed.namaSekolah || parsed.sekolah || '');
        if (!incSchool || incSchool === 'sekolah peserta' || norm(s.namaSekolah) === incSchool) {
          return true;
        }
      }
      return false;
    });

    const resolvedStatus = resolveExternalFinalTicketStatus(item);
    const incomingPredikat = String(
      parsed.predikatJuaraFinal || item['predikatJuaraFinal'] || item['predikatJuara'] || ''
    ).trim();

    if (matchIdx >= 0) {
      const cur = nextStudents[matchIdx];
      const nextNamaAnak = pickNonEmpty(namaSiswa, cur.namaAnak, ['peserta baru'], true);
      const nextNamaWali = pickNonEmpty(parsed.namaWali, cur.namaWali, ['wali peserta'], true);
      const nextNoWa = nomorWa || cur.noWa;
      const nextEmail = pickNonEmpty(parsed.emailWali, cur.emailWali || '', []);
      const nextSekolah = pickNonEmpty(
        parsed.namaSekolah || parsed.sekolah,
        cur.namaSekolah,
        ['sekolah peserta']
      );
      const nextKategori = parsed._hasExplicitKategori
        ? pickNonEmpty(parsed.kategoriKelas || parsed.jenjangKelas, cur.kategoriKelas, [])
        : cur.kategoriKelas;
      const nextMapel = mergeStudentSubjectsNonDestructive(
        cur.pilihanMapel,
        parsed.pilihanMapel || parsed.bidang,
        parsed._hasExplicitMapel === true
      );
      const nextKota = pickNonEmpty(parsed.kota, cur.kota || 'INDONESIA', ['indonesia'], true);
      const nextAlamat = pickNonEmpty(parsed.alamat, cur.alamat || '', []);
      const nextNisn = pickNonEmpty(parsed.nisn, cur.nisn || '', []);
      const nextStatus = resolvedStatus ?? cur.statusTiketFinal;
      const nextSumber = cur.sumberDaftar || parsed.sumberDaftar;
      const nextCatatan = parsed.catatanKontak || cur.catatanKontak;
      const nextPredikat = incomingPredikat || cur.predikatJuara;

      const changed =
        nextNamaAnak !== cur.namaAnak ||
        nextNamaWali !== cur.namaWali ||
        nextNoWa !== cur.noWa ||
        nextEmail !== (cur.emailWali || '') ||
        nextSekolah !== cur.namaSekolah ||
        nextKategori !== cur.kategoriKelas ||
        nextMapel !== cur.pilihanMapel ||
        nextKota !== (cur.kota || 'INDONESIA') ||
        nextAlamat !== (cur.alamat || '') ||
        nextNisn !== (cur.nisn || '') ||
        nextStatus !== cur.statusTiketFinal ||
        nextSumber !== cur.sumberDaftar ||
        (nextPredikat && nextPredikat !== cur.predikatJuara) ||
        (nextCatatan && nextCatatan !== cur.catatanKontak);

      if (changed) {
        let updatedStudent: Student = {
          ...cur,
          namaAnak: nextNamaAnak,
          namaWali: nextNamaWali,
          noWa: nextNoWa,
          emailWali: nextEmail,
          namaSekolah: nextSekolah,
          kategoriKelas: nextKategori,
          pilihanMapel: nextMapel,
          kota: nextKota,
          alamat: nextAlamat,
          ...(nextNisn ? { nisn: nextNisn } : {}),
          statusTiketFinal: nextStatus,
          ...(nextPredikat ? { predikatJuara: nextPredikat } : {}),
          sumberDaftar: nextSumber,
          ...(nextCatatan ? { catatanKontak: nextCatatan } : {}),
        };
        if (resolvedStatus) {
          updatedStudent = applyFinalTicketStatusForSubject(updatedStudent, resolvedStatus);
        }
        nextStudents[matchIdx] = ensureStudentPerMapelMaps(updatedStudent);
        updated++;
      }
    } else {
      const generatedToken =
        tokenAkses ||
        `OSN-EXT${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const ts =
        parsed.waktuDaftar ||
        parsed.timestampDaftar ||
        new Date().toISOString().replace('T', ' ').slice(0, 19);
      const baseStudent: Student = {
        idSiswa: idPeserta || `EXT-${Date.now().toString().slice(-6)}-${created + 1}`,
        timestampDaftar: ts,
        registeredAt: ts,
        waktuDaftar: ts,
        emailWali: parsed.emailWali || '',
        namaWali: (parsed.namaWali || 'WALI PESERTA').trim().toUpperCase(),
        noWa: nomorWa || '',
        namaAnak: namaSiswa || 'PESERTA BARU',
        namaSekolah: (parsed.namaSekolah || parsed.sekolah || 'Sekolah Peserta').trim(),
        alamat: (parsed.alamat || '').trim(),
        kota: (parsed.kota || 'INDONESIA').trim().toUpperCase(),
        kategoriKelas: (parsed.kategoriKelas || parsed.jenjangKelas || 'KATEGORI B (SD/MI)').trim(),
        pilihanMapel: (parsed.pilihanMapel || parsed.bidang || 'Matematika').trim(),
        tokenAkses: generatedToken,
        kuotaTerpakai: Number(parsed.kuotaTerpakai) || 0,
        batasKuota: Number(parsed.batasKuota) || defaultQuota,
        statusTiketFinal: resolvedStatus ?? 'TERKUNCI',
        ...(parsed.nisn ? { nisn: parsed.nisn } : {}),
        ...(parsed.tiketFinalPerMapel ? { tiketFinalPerMapel: parsed.tiketFinalPerMapel } : {}),
        ...(incomingPredikat ? { predikatJuara: incomingPredikat } : {}),
        sumberDaftar: parsed.sumberDaftar,
        ...(parsed.catatanKontak ? { catatanKontak: parsed.catatanKontak } : {}),
      };
      nextStudents.unshift(ensureStudentPerMapelMaps(baseStudent));
      created++;
    }
  }

  return { students: normalizeStudentRowIndices(nextStudents), created, updated, sourceCounts };
}

export function mergeIncomingInfoItems(
  existing: ExternalInfoItem[],
  incoming: unknown[]
): { items: ExternalInfoItem[]; mergedCount: number } {
  const map = new Map<string, ExternalInfoItem>();
  for (const item of existing) {
    if (item && item.id) map.set(item.id, { ...item });
  }

  let mergedCount = 0;
  for (const raw of incoming) {
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Record<string, unknown>;
    const judul = String(obj['judul'] || '').trim();
    const konten = String(obj['konten'] || '').trim();
    if (!judul && !konten) continue;

    const id = String(obj['id'] || `ext-info-${Date.now()}-${mergedCount + 1}`).trim();
    const kategori = String(obj['kategori'] || 'informasi').trim();
    map.set(id, {
      id,
      kategori,
      judul: judul || 'Informasi OSN',
      konten,
      updatedAt: new Date().toISOString(),
    });
    mergedCount++;
  }

  return { items: Array.from(map.values()), mergedCount };
}

export function normalizeInboundHandoverPayload(rawBody: unknown): NormalizedHandoverPayload {
  // Always extract ALL participant collections (manual, automated, formatted saved contacts, plain text, vCard)
  const extracted = extractAllBotParticipantsFromPayload(rawBody);
  // Extract ALL exam results & examined participants (including inline scores & stage-specific result arrays)
  const allResults = extractAllExamResultsFromPayload(rawBody);
  // Guarantee EVERY exam-taker is also represented as a registered participant (without exception)
  const synthesizedFromResults = synthesizeParticipantsFromExamResults(allResults);
  const combinedParticipants: unknown[] = [...extracted.participants, ...synthesizedFromResults];

  if (typeof rawBody === 'string' || Array.isArray(rawBody) || !rawBody || typeof rawBody !== 'object') {
    return {
      participants: combinedParticipants,
      sourceCounts: extracted.sourceCounts,
      results: allResults,
      questions: [],
      infoItems: [],
    };
  }

  const root = rawBody as Record<string, unknown>;
  const nested =
    root['data'] && typeof root['data'] === 'object' && !Array.isArray(root['data'])
      ? (root['data'] as Record<string, unknown>)
      : null;

  const pickArray = (...candidates: unknown[]): unknown[] => {
    for (const c of candidates) {
      if (Array.isArray(c)) return c;
    }
    return [];
  };

  const questions = pickArray(
    root['questions'],
    root['bankSoal'],
    root['soal'],
    nested?.['questions'],
    nested?.['bankSoal'],
    nested?.['soal']
  );

  const infoItems = pickArray(
    root['infoItems'],
    root['info'],
    root['pengumuman'],
    root['announcements'],
    nested?.['infoItems'],
    nested?.['info'],
    nested?.['pengumuman'],
    nested?.['announcements']
  );

  const pickObj = (...candidates: unknown[]): Record<string, unknown> | undefined => {
    for (const c of candidates) {
      if (c && typeof c === 'object' && !Array.isArray(c)) {
        return c as Record<string, unknown>;
      }
    }
    return undefined;
  };

  return {
    participants: combinedParticipants,
    sourceCounts: extracted.sourceCounts,
    results: allResults,
    questions,
    infoItems,
    schedules: pickObj(root['schedules'], root['jadwal'], nested?.['schedules'], nested?.['jadwal']),
    publicConfig: pickObj(root['publicConfig'], nested?.['publicConfig']),
    config: pickObj(root['config'], nested?.['config']),
  };
}

function toComparableTimestampMs(value: unknown): number {
  const s = String(value ?? '').trim();
  if (!s) return NaN;
  const parsed = Date.parse(s.includes(' ') && !s.includes('T') ? s.replace(' ', 'T') : s);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export function mergeIncomingResults(
  existingResults: ExamResult[],
  incoming: unknown[]
): { results: ExamResult[]; created: number; updated: number } {
  const next = existingResults.map((r) => ({ ...r }));
  let created = 0;
  let updated = 0;
  const TOTAL_SOAL_TAMPIL = 20;

  let maxRowIndex = next.reduce((max, r) => Math.max(max, Number(r.rowIndex) || 1), 1);

  for (const raw of incoming) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const tokenAkses = String(item['tokenAkses'] || item['token'] || '').trim().toUpperCase();
    const namaAnak = String(item['namaAnak'] || item['namaSiswa'] || item['nama'] || item['fullName'] || '').trim().toUpperCase();
    if (!tokenAkses && !namaAnak) continue;

    const idHasil = String(item['idHasil'] || item['resultId'] || item['id'] || '').trim();
    const jenisUjian = normalizeStageLabel(item['jenisUjian'] || item['babak'] || item['stage'] || 'Babak Penyisihan');
    const rawMapel = String(item['mataPelajaran'] || item['mapel'] || item['bidang'] || item['subject'] || 'Matematika').trim();
    const mataPelajaran = canonicalizeSubjectKey(rawMapel);
    const incomingTimestamp = String(
      item['timestamp'] || item['waktuSelesai'] || item['submittedAt'] || item['createdAt'] || ''
    ).trim();
    const timestamp = incomingTimestamp || new Date().toISOString();

    const rawBenarVal = item['totalBenar'] ?? item['benar'] ?? item['correct'];
    const hasBenar = rawBenarVal !== undefined && rawBenarVal !== null && String(rawBenarVal).trim() !== '' && Number.isFinite(Number(rawBenarVal));
    const totalBenar = hasBenar ? Math.min(Math.max(Number(rawBenarVal), 0), TOTAL_SOAL_TAMPIL) : 0;

    const rawSalahVal = item['totalSalah'] ?? item['salah'] ?? item['wrong'];
    const hasSalah = rawSalahVal !== undefined && rawSalahVal !== null && String(rawSalahVal).trim() !== '' && Number.isFinite(Number(rawSalahVal));
    const totalSalah = hasBenar
      ? hasSalah && totalBenar + Number(rawSalahVal) === TOTAL_SOAL_TAMPIL
        ? Number(rawSalahVal)
        : TOTAL_SOAL_TAMPIL - totalBenar
      : hasSalah
        ? Math.max(0, Number(rawSalahVal))
        : 0;

    const rawNilaiVal = item['nilaiAkhir'] ?? item['nilai'] ?? item['skor'] ?? item['score'];
    const hasNilai = rawNilaiVal !== undefined && rawNilaiVal !== null && String(rawNilaiVal).trim() !== '' && Number.isFinite(Number(rawNilaiVal));
    const incomingNilai = hasNilai
      ? Math.min(100, Math.max(0, Math.round(Number(rawNilaiVal))))
      : hasBenar
        ? Math.round((totalBenar / TOTAL_SOAL_TAMPIL) * 100)
        : 0;

    const incomingTsMs = toComparableTimestampMs(incomingTimestamp);
    const matchIdx = next.findIndex((r) => {
      if (idHasil && r.idHasil === idHasil) return true;
      const sameStageAndSubj =
        r.jenisUjian.toLowerCase() === jenisUjian.toLowerCase() &&
        canonicalizeSubjectKey(r.mataPelajaran).toLowerCase() === mataPelajaran.toLowerCase();
      if (!sameStageAndSubj) return false;

      const tokenMatches = Boolean(tokenAkses && tokenAkses !== '-' && r.tokenAkses.toUpperCase() === tokenAkses);
      const nameMatches = Boolean(namaAnak && r.namaAnak.trim().toUpperCase() === namaAnak);
      if (!tokenMatches && !nameMatches) return false;

      if (r.timestamp === timestamp) return true;
      if (incomingTimestamp && Number.isFinite(incomingTsMs)) {
        const curTsMs = toComparableTimestampMs(r.timestamp);
        if (Number.isFinite(curTsMs) && Math.abs(curTsMs - incomingTsMs) <= 2000) return true;
      }
      // If no explicit timestamp came from an inline participant score, deduplicate by (student + stage + mapel + same score)
      if (!incomingTimestamp && r.nilaiAkhir === incomingNilai) return true;
      return false;
    });

    if (matchIdx >= 0) {
      const cur = next[matchIdx];
      const nextNilaiAkhir = hasNilai || hasBenar ? incomingNilai : cur.nilaiAkhir;
      const nextBenar = hasBenar ? totalBenar : cur.totalBenar;
      const nextSalah = hasBenar || hasSalah ? totalSalah : cur.totalSalah;
      const nextNama = namaAnak || cur.namaAnak;
      const rawSekolah = String(item['namaSekolah'] || item['sekolah'] || '').trim();
      const nextSekolah = rawSekolah && rawSekolah.toLowerCase() !== 'sekolah peserta' ? rawSekolah : cur.namaSekolah;
      const rawKota = String(item['kota'] || '').trim().toUpperCase();
      const nextKota = rawKota && (rawKota !== 'INDONESIA' || !cur.kota) ? rawKota : (cur.kota || 'INDONESIA');
      const rawKat = String(item['kategoriKelas'] || item['jenjangKelas'] || '').trim();
      const nextKat = rawKat || cur.kategoriKelas;
      const rawDur = item['waktuDetik'];
      const hasDur = rawDur !== undefined && rawDur !== null && String(rawDur).trim() !== '' && Number.isFinite(Number(rawDur));
      const nextDur = hasDur ? Number(rawDur) : cur.waktuDetik;
      const rawPel = item['pelanggaranTab'];
      const hasPel = rawPel !== undefined && rawPel !== null && String(rawPel).trim() !== '' && Number.isFinite(Number(rawPel));
      const nextPel = hasPel ? Number(rawPel) : cur.pelanggaranTab;

      const changed =
        nextNama !== cur.namaAnak ||
        nextSekolah !== cur.namaSekolah ||
        nextKota !== (cur.kota || 'INDONESIA') ||
        nextKat !== cur.kategoriKelas ||
        nextNilaiAkhir !== cur.nilaiAkhir ||
        nextBenar !== cur.totalBenar ||
        nextSalah !== cur.totalSalah ||
        nextDur !== cur.waktuDetik ||
        nextPel !== cur.pelanggaranTab;

      if (changed) {
        next[matchIdx] = {
          ...cur,
          namaAnak: nextNama,
          namaSekolah: nextSekolah,
          kota: nextKota,
          kategoriKelas: nextKat,
          nilaiAkhir: nextNilaiAkhir,
          totalBenar: nextBenar,
          totalSalah: nextSalah,
          waktuDetik: nextDur,
          pelanggaranTab: nextPel,
        };
        updated++;
      }
    } else {
      const rawKat = String(item['kategoriKelas'] || item['jenjangKelas'] || item['kategori'] || item['jenjang'] || '').trim();
      const rawSekolahNew = String(item['namaSekolah'] || item['sekolah'] || item['asalSekolah'] || item['school'] || 'Sekolah Peserta').trim();
      const resolvedKatNew = detectCategoryFromText(rawKat) || detectCategoryFromText(rawSekolahNew) || rawKat || 'KATEGORI B (SD/MI)';
      maxRowIndex += 1;
      next.unshift({
        idHasil: idHasil || `RES-EXT-${Date.now().toString().slice(-6)}-${created + 1}`,
        rowIndex: maxRowIndex,
        timestamp,
        tokenAkses: tokenAkses || '-',
        namaAnak: namaAnak || 'PESERTA',
        namaSekolah: rawSekolahNew,
        kota: String(item['kota'] || 'INDONESIA').trim().toUpperCase(),
        kategoriKelas: resolvedKatNew,
        jenisUjian,
        mataPelajaran,
        nilaiAkhir: incomingNilai,
        totalBenar,
        totalSalah,
        waktuDetik: Number.isFinite(Number(item['waktuDetik'])) ? Number(item['waktuDetik']) : 0,
        pelanggaranTab: Number.isFinite(Number(item['pelanggaranTab'])) ? Number(item['pelanggaranTab']) : 0,
        namaWali: item['namaWali'] ? String(item['namaWali']).trim().toUpperCase() : undefined,
        noWa: item['noWa'] || item['nomorWa'] ? String(item['noWa'] || item['nomorWa']).trim() : undefined,
        statusTiketFinal: item['statusTiketFinal'] ? String(item['statusTiketFinal']).trim() : undefined,
      });
      created++;
    }
  }

  return { results: next, created, updated };
}

export function mergeIncomingQuestions(
  existingQuestions: Question[],
  incoming: unknown[]
): { questions: Question[]; created: number; updated: number } {
  const next = existingQuestions.map((q) => ({ ...q }));
  const seenSigs = new Set(next.map((q) => buildQuestionContentSignature(q)));
  let created = 0;
  let updated = 0;

  for (const raw of incoming) {
    if (!raw || typeof raw !== 'object') continue;
    const q = raw as Record<string, unknown>;
    const teksSoal = String(q['teksSoal'] || q['Teks_Soal'] || '').trim();
    if (!teksSoal) continue;

    const idSoal = String(q['idSoal'] || q['ID_Soal'] || `EXT-Q-${Date.now().toString().slice(-5)}-${created + 1}`).trim();
    const matchIdx = next.findIndex((x) => x.idSoal === idSoal);

    const record: Question = {
      idSoal,
      nomorSoal: Number(q['nomorSoal'] || q['Nomor_Soal']) || (matchIdx >= 0 ? next[matchIdx].nomorSoal : next.length + 1),
      jenisUjian: normalizeStageLabel(q['jenisUjian'] || q['Jenis_Ujian'] || 'Babak Penyisihan'),
      mataPelajaran: normalizeSubjectLabel(q['mataPelajaran'] || q['Mata_Pelajaran'] || 'Matematika'),
      kategoriKelas: normalizeCategoryLabel(q['kategoriKelas'] || q['Kategori_Kelas'] || 'KATEGORI B (SD/MI)'),
      jenisSoal: String(q['jenisSoal'] || q['Jenis_Soal'] || 'PG').trim(),
      teksStimulus: String(q['teksStimulus'] || q['Teks_Stimulus'] || ''),
      gambarStimulusUrl: String(q['gambarStimulusUrl'] || q['Gambar_Stimulus_URL'] || ''),
      teksSoal,
      gambarSoalUrl: String(q['gambarSoalUrl'] || q['Gambar_Soal_URL'] || ''),
      pilihanA: String(q['pilihanA'] || q['Pilihan_A'] || ''),
      pilihanB: String(q['pilihanB'] || q['Pilihan_B'] || ''),
      pilihanC: String(q['pilihanC'] || q['Pilihan_C'] || ''),
      pilihanD: String(q['pilihanD'] || q['Pilihan_D'] || ''),
      kunciJawaban: String(q['kunciJawaban'] || q['Kunci_Jawaban'] || 'A').toUpperCase().trim(),
      pembahasan: String(q['pembahasan'] || q['Pembahasan'] || ''),
      bobot: Number(q['bobot']) || 5,
    };

    const sig = buildQuestionContentSignature(record);
    if (matchIdx >= 0) {
      seenSigs.delete(buildQuestionContentSignature(next[matchIdx]));
      next[matchIdx] = record;
      seenSigs.add(sig);
      updated++;
    } else if (!seenSigs.has(sig)) {
      next.push(record);
      seenSigs.add(sig);
      created++;
    }
  }

  return { questions: next, created, updated };
}

export function mergeIncomingScheduleConfig(
  currentConfig: SystemConfig,
  incoming: {
    schedules?: Record<string, unknown>;
    publicConfig?: Record<string, unknown>;
    config?: Record<string, unknown>;
  }
): { config: SystemConfig; changed: boolean } {
  const next: SystemConfig = { ...currentConfig };
  let changed = false;

  const safeCfg = incoming.publicConfig || incoming.config;
  if (safeCfg) {
    const allowedKeys: (keyof SystemConfig)[] = [
      'ANTI_CHEAT_ENABLED',
      'AUTO_LOLOS_BAWAH_STANDAR',
      'JADWAL_PENYISIHAN_MULAI',
      'JADWAL_PENYISIHAN_SELESAI',
      'JADWAL_FINAL_MULAI',
      'JADWAL_FINAL_SELESAI',
      'DURASI_UJIAN_MENIT',
      'BATAS_KUOTA_UJIAN',
      'WA_ADMIN_FINAL',
    ];
    for (const key of allowedKeys) {
      const val = safeCfg[key];
      if (val !== undefined && val !== null && String(val).trim() !== '' && String(val) !== String(next[key])) {
        next[key] = String(val).trim();
        changed = true;
      }
    }
  }

  const sched = incoming.schedules;
  if (sched) {
    const pen = sched['penyisihan'] as Record<string, unknown> | undefined;
    if (pen && typeof pen === 'object') {
      if (pen['mulai'] && String(pen['mulai']) !== next.JADWAL_PENYISIHAN_MULAI) {
        next.JADWAL_PENYISIHAN_MULAI = String(pen['mulai']);
        changed = true;
      }
      if (pen['selesai'] && String(pen['selesai']) !== next.JADWAL_PENYISIHAN_SELESAI) {
        next.JADWAL_PENYISIHAN_SELESAI = String(pen['selesai']);
        changed = true;
      }
      if (pen['durasiMenit'] && String(pen['durasiMenit']) !== String(next.DURASI_UJIAN_MENIT)) {
        next.DURASI_UJIAN_MENIT = String(pen['durasiMenit']);
        changed = true;
      }
    }
    const fin = sched['final'] as Record<string, unknown> | undefined;
    if (fin && typeof fin === 'object') {
      if (fin['mulai'] && String(fin['mulai']) !== next.JADWAL_FINAL_MULAI) {
        next.JADWAL_FINAL_MULAI = String(fin['mulai']);
        changed = true;
      }
      if (fin['selesai'] && String(fin['selesai']) !== next.JADWAL_FINAL_SELESAI) {
        next.JADWAL_FINAL_SELESAI = String(fin['selesai']);
        changed = true;
      }
    }
  }

  return { config: next, changed };
}
