import type { ExamResult, Question, Student, SystemConfig } from './cbt-storage';
import {
  buildQuestionContentSignature,
  normalizeCategoryLabel,
  normalizeStageLabel,
  normalizeSubjectLabel,
} from './question-bank-utils';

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

export interface ExternalWebhookPayload {
  sourceAppId: string;
  targetAppId: string;
  event: string;
  syncedAt: string;
  participants: ExternalParticipant[];
  students?: Student[];
  results?: ExternalExamResult[];
  infoItems: ExternalInfoItem[];
}

export interface ExternalSyncSettings {
  enabled: boolean;
  allowCompanionFullAccess: boolean;
  webhookUrl: string;
  exportUrl: string;
}

export interface NormalizedHandoverPayload {
  participants: unknown[];
  results: unknown[];
  questions: unknown[];
  infoItems: unknown[];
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
  targetAppId: string;
  exportedAt: string;
  participants: ExternalParticipant[];
  infoItems: ExternalInfoItem[];
  students: Student[];
  results: ExternalExamResult[];
  questions: Question[];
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
    totalQuestions: number;
    totalFinalPaid: number;
    totalSimulasiSelesai: number;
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
    if (hostLower === 'ai.studio' || hostLower === 'aistudio.google.com' || hostLower.endsWith('.ai.studio')) {
      return {
        valid: false,
        error:
          'URL ai.studio/apps/... adalah link halaman editor AI Studio, bukan URL server API. Gunakan URL publik hasil Deploy Cloud Run (*.run.app tanpa ais-dev-).',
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
    };
  });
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
  customInfoItems: ExternalInfoItem[] = []
): ExternalExportPayload {
  const participants = mapStudentsToExternalParticipants(students, results, config);
  const infoItems = buildExternalInfoItems(
    config,
    {
      totalStudents: students.length,
      totalResults: results.length,
      totalQuestions: questions.length,
    },
    customInfoItems
  );
  const publicConfig = buildPublicSafeConfig(config);

  return {
    status: 'success',
    sourceAppId: SOURCE_APP_ID,
    targetAppId: TARGET_APP_ID,
    exportedAt: new Date().toISOString(),
    participants,
    infoItems,
    students,
    results: sanitizeResultsForExternalSync(results),
    questions,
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
      totalQuestions: questions.length,
      totalFinalPaid: students.filter((s) => s.statusTiketFinal === 'AKTIF_LUNAS').length,
      totalSimulasiSelesai: participants.filter((p) => p.statusSimulasi === 'Selesai').length,
    },
  };
}

export function mergeIncomingExternalParticipants(
  existingStudents: Student[],
  incoming: unknown[],
  defaultQuota = 2
): { students: Student[]; created: number; updated: number } {
  const nextStudents = existingStudents.map((s) => ({ ...s }));
  let created = 0;
  let updated = 0;

  const norm = (val: unknown) => String(val ?? '').trim().toLowerCase();
  const normWa = (val: unknown) => String(val ?? '').replace(/[^0-9]/g, '');

  for (const raw of incoming) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;

    const idPeserta = String(item['idPeserta'] || item['idSiswa'] || '').trim();
    const tokenAkses = String(item['tokenAkses'] || '').trim().toUpperCase();
    const namaSiswa = String(item['namaSiswa'] || item['namaAnak'] || '').trim().toUpperCase();
    const nomorWa = normWa(item['nomorWa'] || item['noWa']);

    if (!namaSiswa && !idPeserta && !tokenAkses) continue;

    const matchIdx = nextStudents.findIndex((s) => {
      if (idPeserta && s.idSiswa === idPeserta) return true;
      if (tokenAkses && s.tokenAkses.toUpperCase() === tokenAkses) return true;
      if (namaSiswa && nomorWa && norm(s.namaAnak) === norm(namaSiswa) && normWa(s.noWa) === nomorWa) {
        return true;
      }
      return false;
    });

    const statusStr = String(item['statusTiketFinal'] || item['statusPendaftaran'] || '').toUpperCase();
    const isFinalLunas = statusStr.includes('LUNAS') || statusStr === 'AKTIF_LUNAS';

    if (matchIdx >= 0) {
      const cur = nextStudents[matchIdx];
      nextStudents[matchIdx] = {
        ...cur,
        namaAnak: namaSiswa || cur.namaAnak,
        namaWali: String(item['namaWali'] || cur.namaWali).trim().toUpperCase(),
        noWa: nomorWa || cur.noWa,
        namaSekolah: String(item['sekolah'] || item['namaSekolah'] || cur.namaSekolah).trim(),
        kategoriKelas: String(item['jenjangKelas'] || item['kategoriKelas'] || cur.kategoriKelas).trim(),
        pilihanMapel: String(item['bidang'] || item['pilihanMapel'] || cur.pilihanMapel).trim(),
        kota: String(item['kota'] || cur.kota || 'INDONESIA').trim().toUpperCase(),
        alamat: String(item['alamat'] || cur.alamat || '').trim(),
        statusTiketFinal: statusStr
          ? isFinalLunas
            ? 'AKTIF_LUNAS'
            : cur.statusTiketFinal
          : cur.statusTiketFinal,
      };
      updated++;
    } else {
      const generatedToken =
        tokenAkses ||
        `OSN-EXT${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const newStudent: Student = {
        idSiswa: idPeserta || `EXT-${Date.now().toString().slice(-6)}-${created + 1}`,
        timestampDaftar: String(item['waktuDaftar'] || item['timestampDaftar'] || new Date().toISOString().replace('T', ' ').slice(0, 19)),
        emailWali: String(item['emailWali'] || ''),
        namaWali: String(item['namaWali'] || 'WALI PESERTA').trim().toUpperCase(),
        noWa: nomorWa || '',
        namaAnak: namaSiswa || 'PESERTA BARU',
        namaSekolah: String(item['sekolah'] || item['namaSekolah'] || 'Sekolah Peserta').trim(),
        alamat: String(item['alamat'] || '').trim(),
        kota: String(item['kota'] || 'INDONESIA').trim().toUpperCase(),
        kategoriKelas: String(item['jenjangKelas'] || item['kategoriKelas'] || 'KATEGORI B (SD/MI)').trim(),
        pilihanMapel: String(item['bidang'] || item['pilihanMapel'] || 'Matematika').trim(),
        tokenAkses: generatedToken,
        kuotaTerpakai: Number(item['kuotaTerpakai']) || 0,
        batasKuota: Number(item['batasKuota']) || defaultQuota,
        statusTiketFinal: isFinalLunas ? 'AKTIF_LUNAS' : 'TERKUNCI',
      };
      nextStudents.unshift(newStudent);
      created++;
    }
  }

  return { students: nextStudents, created, updated };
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
  if (Array.isArray(rawBody)) {
    return {
      participants: rawBody,
      results: [],
      questions: [],
      infoItems: [],
    };
  }
  if (!rawBody || typeof rawBody !== 'object') {
    return {
      participants: [],
      results: [],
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

  let participants = pickArray(
    root['participants'],
    root['students'],
    root['peserta'],
    nested?.['participants'],
    nested?.['students'],
    nested?.['peserta']
  );

  // Support single-participant webhook push object
  if (
    participants.length === 0 &&
    (root['namaSiswa'] || root['namaAnak'] || root['idPeserta'] || root['tokenAkses'])
  ) {
    participants = [root];
  }

  const results = pickArray(
    root['results'],
    root['examResults'],
    root['hasilUjian'],
    nested?.['results'],
    nested?.['examResults'],
    nested?.['hasilUjian']
  );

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
    participants,
    results,
    questions,
    infoItems,
    schedules: pickObj(root['schedules'], root['jadwal'], nested?.['schedules'], nested?.['jadwal']),
    publicConfig: pickObj(root['publicConfig'], nested?.['publicConfig']),
    config: pickObj(root['config'], nested?.['config']),
  };
}

export function mergeIncomingResults(
  existingResults: ExamResult[],
  incoming: unknown[]
): { results: ExamResult[]; created: number; updated: number } {
  const next = existingResults.map((r) => ({ ...r }));
  let created = 0;
  let updated = 0;
  const TOTAL_SOAL_TAMPIL = 20;

  for (const raw of incoming) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const tokenAkses = String(item['tokenAkses'] || item['token'] || '').trim().toUpperCase();
    const namaAnak = String(item['namaAnak'] || item['namaSiswa'] || '').trim().toUpperCase();
    if (!tokenAkses && !namaAnak) continue;

    const idHasil = String(item['idHasil'] || item['id'] || '').trim();
    const jenisUjian = String(item['jenisUjian'] || item['babak'] || 'Babak Penyisihan').trim();
    const mataPelajaran = String(item['mataPelajaran'] || item['mapel'] || item['bidang'] || 'Matematika').trim();
    const timestamp = String(item['timestamp'] || item['waktuSelesai'] || new Date().toISOString()).trim();

    const rawBenar = Number(item['totalBenar']);
    const hasBenar = Number.isFinite(rawBenar);
    const totalBenar = hasBenar ? Math.min(Math.max(rawBenar, 0), TOTAL_SOAL_TAMPIL) : 0;
    const rawSalah = Number(item['totalSalah']);
    const totalSalah = hasBenar
      ? Number.isFinite(rawSalah) && totalBenar + rawSalah === TOTAL_SOAL_TAMPIL
        ? rawSalah
        : TOTAL_SOAL_TAMPIL - totalBenar
      : 0;
    const rawNilai = Number(item['nilaiAkhir'] ?? item['skor']);
    const nilaiAkhir = Number.isFinite(rawNilai)
      ? Math.min(100, Math.max(0, Math.round(rawNilai)))
      : Math.round((totalBenar / TOTAL_SOAL_TAMPIL) * 100);

    const matchIdx = next.findIndex((r) => {
      if (idHasil && r.idHasil === idHasil) return true;
      return (
        tokenAkses !== '' &&
        r.tokenAkses.toUpperCase() === tokenAkses &&
        r.jenisUjian.toLowerCase() === jenisUjian.toLowerCase() &&
        r.mataPelajaran.toLowerCase() === mataPelajaran.toLowerCase() &&
        r.timestamp === timestamp
      );
    });

    if (matchIdx >= 0) {
      const cur = next[matchIdx];
      next[matchIdx] = {
        ...cur,
        namaAnak: namaAnak || cur.namaAnak,
        namaSekolah: String(item['namaSekolah'] || item['sekolah'] || cur.namaSekolah).trim(),
        kota: String(item['kota'] || cur.kota || 'INDONESIA').trim().toUpperCase(),
        kategoriKelas: String(item['kategoriKelas'] || item['jenjangKelas'] || cur.kategoriKelas).trim(),
        nilaiAkhir,
        totalBenar: hasBenar ? totalBenar : cur.totalBenar,
        totalSalah: hasBenar ? totalSalah : cur.totalSalah,
        waktuDetik: Number.isFinite(Number(item['waktuDetik'])) ? Number(item['waktuDetik']) : cur.waktuDetik,
        pelanggaranTab: Number.isFinite(Number(item['pelanggaranTab'])) ? Number(item['pelanggaranTab']) : cur.pelanggaranTab,
      };
      updated++;
    } else {
      next.unshift({
        idHasil: idHasil || `RES-EXT-${Date.now().toString().slice(-6)}-${created + 1}`,
        rowIndex: next.length + 2,
        timestamp,
        tokenAkses: tokenAkses || '-',
        namaAnak: namaAnak || 'PESERTA',
        namaSekolah: String(item['namaSekolah'] || item['sekolah'] || 'Sekolah Peserta').trim(),
        kota: String(item['kota'] || 'INDONESIA').trim().toUpperCase(),
        kategoriKelas: String(item['kategoriKelas'] || item['jenjangKelas'] || 'KATEGORI B (SD/MI)').trim(),
        jenisUjian,
        mataPelajaran,
        nilaiAkhir,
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
