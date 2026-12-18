import type { ExamResult, Student } from './cbt-storage';
import { normalizeFinalTicketStatus, syncResultsFinalTicketStatus } from './final-ticket-utils';
import {
  normalizeExternalSyncUrl,
  sanitizeResultsForExternalSync,
  validateExternalSyncUrl,
} from './sync-mapper';

export const PUSPRESNAS_APP_ID = 'pusat-prestasi-nasional';
export const PUSPRESNAS_APP_NAME = 'Pusat Prestasi Nasional';
export const PUSPRESNAS_APP_URL = 'https://puspresnas-lovat.vercel.app/';
export const DEFAULT_PUSPRESNAS_WEBHOOK_URL = 'https://puspresnas-lovat.vercel.app/api/external-app/webhook';
export const DEFAULT_PUSPRESNAS_EXPORT_URL = 'https://puspresnas-lovat.vercel.app/api/external-app/export';

export interface PuspresnasSyncSettings {
  enabled: boolean;
  autoSync: boolean;
  allowFullReadAccess: boolean;
  appUrl: string;
  webhookUrl: string;
  exportUrl: string;
}

export interface ExternalCertificate {
  idSertifikat: string;
  nomorSertifikat: string;
  nomorPeserta: string;
  idSiswa: string;
  tokenAkses: string;
  namaAnak: string;
  namaWali: string;
  noWa: string;
  namaSekolah: string;
  kota: string;
  kategoriKelas: string;
  mataPelajaran: string;
  babak: string;
  jenisUjian: string;
  nilaiAkhir: number | null;
  grade: string;
  statusTiketFinal: 'AKTIF_LUNAS' | 'TERKUNCI';
  certificateUnlocked: boolean;
  statusKelulusan: 'LOLOS' | 'BELUM_LOLOS' | 'MENUNGGU_UJIAN';
  predikatJuara: string;
  predikatResmiAdmin: string;
  rekomendasiSistem: string;
  tanggalTerbit: string;
  penyelenggara: string;
  legalitas: string;
  platform: string;
  verifyUrl: string;
  qrPayload: string;
  isFictitious?: boolean;
}

export function getCertificateGradeLabel(score: number | null | undefined): string {
  if (score === null || score === undefined || !Number.isFinite(Number(score))) {
    return 'Menunggu Penilaian';
  }
  const n = Number(score);
  if (n >= 95) return 'Grade A+ - Sangat Memuaskan (Istimewa)';
  if (n >= 90) return 'Grade A - Sangat Memuaskan';
  if (n >= 80) return 'Grade B+ - Memuaskan';
  if (n >= 70) return 'Grade B - Baik';
  return 'Grade C - Cukup';
}

export function getCertificateStageCode(stage: string): 'FNL' | 'SML' | 'PYS' {
  const s = String(stage || '').toLowerCase();
  if (s.includes('final')) return 'FNL';
  if (s.includes('simulasi')) return 'SML';
  return 'PYS';
}

export function getCertificateCategoryCode(kategoriKelas: string): string {
  const k = String(kategoriKelas || '').toUpperCase();
  if (k.includes('KATEGORI A') || k.includes('PAUD') || k.includes('TK')) return 'A';
  if (k.includes('KATEGORI C') || k.includes('SMP') || k.includes('MTS')) return 'C';
  return 'B';
}

export function getSystemRecommendedAward(score: number | null | undefined): string {
  const n = Number(score);
  if (!Number.isFinite(n)) return 'FINALIS TERBAIK';
  if (n >= 95) return 'JUARA 1';
  if (n >= 85) return 'JUARA 2';
  if (n >= 70) return 'JUARA 3';
  return 'FINALIS TERBAIK';
}

export function computeCertificatePredicate(
  stage: string,
  score: number | null,
  statusTiketFinal: 'AKTIF_LUNAS' | 'TERKUNCI',
  adminAward?: string
): { predikatJuara: string; statusKelulusan: 'LOLOS' | 'BELUM_LOLOS' | 'MENUNGGU_UJIAN' } {
  const s = String(stage || '').toLowerCase();
  const cleanAward = String(adminAward || '').trim().toUpperCase();

  if (s.includes('simulasi')) {
    if (score === null) {
      return {
        predikatJuara: 'PESERTA UJIAN SIMULASI',
        statusKelulusan: 'MENUNGGU_UJIAN',
      };
    }
    return {
      predikatJuara: 'SELAMAT BERHASIL LOLOS UJIAN SIMULASI DAN SIAP LANJUT PADA BABAK PENYISIHAN',
      statusKelulusan: 'LOLOS',
    };
  }

  if (s.includes('final')) {
    const validAdminAward = ['JUARA 1', 'JUARA 2', 'JUARA 3'].includes(cleanAward) ? cleanAward : '';
    if (validAdminAward) {
      return {
        predikatJuara: validAdminAward,
        statusKelulusan: 'LOLOS',
      };
    }
    return {
      predikatJuara: '',
      statusKelulusan: score === null ? 'MENUNGGU_UJIAN' : score >= 70 || statusTiketFinal === 'AKTIF_LUNAS' ? 'LOLOS' : 'BELUM_LOLOS',
    };
  }

  // Babak Penyisihan
  if (score === null) {
    if (statusTiketFinal === 'AKTIF_LUNAS') {
      return {
        predikatJuara: 'BERHASIL LOLOS BABAK PENYISIHAN SIAP LANJUT BABAK FINAL',
        statusKelulusan: 'LOLOS',
      };
    }
    return {
      predikatJuara: 'TERDAFTAR BABAK PENYISIHAN (MENUNGGU HASIL UJIAN)',
      statusKelulusan: 'MENUNGGU_UJIAN',
    };
  }

  const lolos = statusTiketFinal === 'AKTIF_LUNAS' || score >= 70;
  return {
    predikatJuara: lolos
      ? 'BERHASIL LOLOS BABAK PENYISIHAN SIAP LANJUT BABAK FINAL'
      : 'BELUM BERHASIL LOLOS BABAK PENYISIHAN SAYANG SEKALI BELUM BISA LANJUT BABAK FINAL',
    statusKelulusan: lolos ? 'LOLOS' : 'BELUM_LOLOS',
  };
}

export function buildExternalCertificates(
  students: Student[],
  results: ExamResult[],
  puspresnasAppUrl: string = PUSPRESNAS_APP_URL
): ExternalCertificate[] {
  const safeAppUrl = String(puspresnasAppUrl || '').trim();
  const safeResults = sanitizeResultsForExternalSync(syncResultsFinalTicketStatus(results, students));
  const studentByToken = new Map<string, Student>();
  const studentById = new Map<string, Student>();
  const studentByName = new Map<string, Student>();

  for (const s of students) {
    const tok = String(s.tokenAkses || '').trim().toUpperCase();
    if (tok && tok !== '-') studentByToken.set(tok, s);
    if (s.idSiswa) studentById.set(String(s.idSiswa).trim().toUpperCase(), s);
    if (s.namaAnak) studentByName.set(String(s.namaAnak).trim().toUpperCase(), s);
  }

  const certificates: ExternalCertificate[] = [];
  const emittedTokens = new Set<string>();
  const seenKeys = new Set<string>();

  for (const r of safeResults) {
    const tok = String(r.tokenAkses || '').trim().toUpperCase();
    const stu =
      (tok && tok !== '-' ? studentByToken.get(tok) : undefined) ||
      studentByName.get(String(r.namaAnak || '').trim().toUpperCase());

    if (tok && tok !== '-') emittedTokens.add(tok);
    if (stu?.idSiswa) emittedTokens.add(String(stu.idSiswa).trim().toUpperCase());

    const stage = String(r.jenisUjian || stu?.jenisUjian || 'Babak Penyisihan').trim();
    const stageCode = getCertificateStageCode(stage);
    const idSiswa = String(stu?.idSiswa || r.idHasil || tok || 'PESERTA').trim();
    const mapel = String(r.mataPelajaran || stu?.pilihanMapel || 'Umum').trim();
    const mapelSlug = mapel.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'UMUM';
    const uniqKey = `${idSiswa}::${stageCode}::${mapel.toLowerCase()}`;
    if (seenKeys.has(uniqKey)) continue;
    seenKeys.add(uniqKey);

    const statusTiketFinal = normalizeFinalTicketStatus(
      stu?.statusTiketFinal ?? r.statusTiketFinal,
      'TERKUNCI'
    );
    const score = Number.isFinite(Number(r.nilaiAkhir)) ? Number(r.nilaiAkhir) : null;
    const adminAward = String(
      stu?.predikatJuaraAdmin || stu?.predikatJuara || r.predikatJuaraAdmin || r.predikatJuara || ''
    )
      .trim()
      .toUpperCase();
    const { predikatJuara, statusKelulusan } = computeCertificatePredicate(
      stage,
      score,
      statusTiketFinal,
      adminAward
    );
    const kategoriKelas = String(r.kategoriKelas || stu?.kategoriKelas || 'KATEGORI B (SD/MI)').trim();
    const kategoriCode = getCertificateCategoryCode(kategoriKelas);

    certificates.push({
      idSertifikat: `CERT-OSN-2026-${stageCode}-${idSiswa}-${mapelSlug}`,
      nomorSertifikat: `OSN/${stageCode}/2026/${idSiswa}`,
      nomorPeserta: `OSN-2026-${kategoriCode}-${idSiswa}`,
      idSiswa,
      tokenAkses: String(stu?.tokenAkses || r.tokenAkses || '-'),
      namaAnak: String(stu?.namaAnak || r.namaAnak || 'PESERTA').trim(),
      namaWali: String(stu?.namaWali || r.namaWali || '-').trim(),
      noWa: String(stu?.noWa || r.noWa || '').trim(),
      namaSekolah: String(stu?.namaSekolah || r.namaSekolah || '').trim(),
      kota: String(stu?.kota || r.kota || 'INDONESIA').trim(),
      kategoriKelas,
      mataPelajaran: mapel,
      babak: stage,
      jenisUjian: stage,
      nilaiAkhir: score,
      grade: getCertificateGradeLabel(score),
      statusTiketFinal,
      certificateUnlocked: statusTiketFinal === 'AKTIF_LUNAS',
      statusKelulusan,
      predikatJuara,
      predikatResmiAdmin: adminAward,
      rekomendasiSistem: getSystemRecommendedAward(score),
      tanggalTerbit: String(r.timestamp || stu?.timestampDaftar || new Date().toISOString()),
      penyelenggara: 'LEMBAGA KURSUS DAN PELATIHAN PRESTASI NUSANTARA',
      legalitas: 'No. 421.9/127/DISDIK/2023 · AHU-051647.AH.01.30.Tahun 2023 · NPSN: K9997632',
      platform: 'ATMA — Asesmen Talenta Muda Akademik (OSN 2026)',
      verifyUrl: safeAppUrl,
      qrPayload: safeAppUrl,
      isFictitious: Boolean(stu?.isFictitious || r.isFictitious),
    });
  }

  for (const stu of students) {
    const tok = String(stu.tokenAkses || '').trim().toUpperCase();
    const idKey = String(stu.idSiswa || '').trim().toUpperCase();
    if ((tok && tok !== '-' && emittedTokens.has(tok)) || (idKey && emittedTokens.has(idKey))) {
      continue;
    }

    const stage = String(stu.jenisUjian || 'Babak Penyisihan').trim();
    const stageCode = getCertificateStageCode(stage);
    const idSiswa = String(stu.idSiswa || stu.tokenAkses || 'PESERTA').trim();
    const mapel = String(stu.pilihanMapel || stu.mataPelajaran || 'Matematika').trim();
    const mapelSlug = mapel.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'UMUM';
    const uniqKey = `${idSiswa}::${stageCode}::${mapel.toLowerCase()}`;
    if (seenKeys.has(uniqKey)) continue;
    seenKeys.add(uniqKey);

    const statusTiketFinal = normalizeFinalTicketStatus(stu.statusTiketFinal, 'TERKUNCI');
    const adminAward = String(stu.predikatJuaraAdmin || stu.predikatJuara || '').trim().toUpperCase();
    const { predikatJuara, statusKelulusan } = computeCertificatePredicate(
      stage,
      null,
      statusTiketFinal,
      adminAward
    );
    const kategoriKelas = String(stu.kategoriKelas || 'KATEGORI B (SD/MI)').trim();
    const kategoriCode = getCertificateCategoryCode(kategoriKelas);

    certificates.push({
      idSertifikat: `CERT-OSN-2026-${stageCode}-${idSiswa}-${mapelSlug}`,
      nomorSertifikat: `OSN/${stageCode}/2026/${idSiswa}`,
      nomorPeserta: `OSN-2026-${kategoriCode}-${idSiswa}`,
      idSiswa,
      tokenAkses: String(stu.tokenAkses || '-'),
      namaAnak: String(stu.namaAnak || 'PESERTA').trim(),
      namaWali: String(stu.namaWali || '-').trim(),
      noWa: String(stu.noWa || '').trim(),
      namaSekolah: String(stu.namaSekolah || '').trim(),
      kota: String(stu.kota || 'INDONESIA').trim(),
      kategoriKelas,
      mataPelajaran: mapel,
      babak: stage,
      jenisUjian: stage,
      nilaiAkhir: null,
      grade: 'Menunggu Penilaian',
      statusTiketFinal,
      certificateUnlocked: statusTiketFinal === 'AKTIF_LUNAS',
      statusKelulusan,
      predikatJuara,
      predikatResmiAdmin: adminAward,
      rekomendasiSistem: 'FINALIS TERBAIK',
      tanggalTerbit: String(stu.timestampDaftar || new Date().toISOString()),
      penyelenggara: 'LEMBAGA KURSUS DAN PELATIHAN PRESTASI NUSANTARA',
      legalitas: 'No. 421.9/127/DISDIK/2023 · AHU-051647.AH.01.30.Tahun 2023 · NPSN: K9997632',
      platform: 'ATMA — Asesmen Talenta Muda Akademik (OSN 2026)',
      verifyUrl: safeAppUrl,
      qrPayload: safeAppUrl,
      isFictitious: Boolean(stu.isFictitious),
    });
  }

  return certificates;
}

export function filterExternalCertificates(
  certificates: ExternalCertificate[],
  filters?: {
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
  }
): ExternalCertificate[] {
  if (!filters) return certificates;
  let list = certificates;

  const nomor = (filters.nomor || filters.nomorSertifikat || '').trim().toLowerCase();
  if (nomor) {
    list = list.filter(
      (c) =>
        c.nomorSertifikat.toLowerCase().includes(nomor) ||
        c.idSertifikat.toLowerCase().includes(nomor) ||
        c.nomorPeserta.toLowerCase().includes(nomor)
    );
  }

  if (filters.idSiswa) {
    const id = filters.idSiswa.trim().toLowerCase();
    list = list.filter((c) => c.idSiswa.toLowerCase() === id);
  }

  if (filters.token) {
    const tok = filters.token.trim().toUpperCase();
    list = list.filter((c) => c.tokenAkses.toUpperCase() === tok || c.idSiswa.toUpperCase() === tok);
  }

  if (filters.wa) {
    const waClean = filters.wa.replace(/[^0-9]/g, '');
    list = list.filter((c) => c.noWa.replace(/[^0-9]/g, '').includes(waClean));
  }

  const stage = (filters.babak || filters.jenisUjian || '').trim().toLowerCase();
  if (stage) {
    list = list.filter((c) => c.babak.toLowerCase().includes(stage));
  }

  if (filters.kategori) {
    const kat = filters.kategori.trim().toLowerCase();
    list = list.filter((c) => c.kategoriKelas.toLowerCase().includes(kat));
  }

  if (filters.mapel) {
    const m = filters.mapel.trim().toLowerCase();
    list = list.filter((c) => c.mataPelajaran.toLowerCase().includes(m));
  }

  if (filters.unlocked === 'true' || filters.unlocked === '1') {
    list = list.filter((c) => c.certificateUnlocked);
  } else if (filters.unlocked === 'false' || filters.unlocked === '0') {
    list = list.filter((c) => !c.certificateUnlocked);
  }

  if (filters.predikat) {
    const p = filters.predikat.trim().toLowerCase();
    list = list.filter(
      (c) => c.predikatJuara.toLowerCase().includes(p) || c.predikatResmiAdmin.toLowerCase().includes(p)
    );
  }

  if (filters.q) {
    const kw = filters.q.trim().toLowerCase();
    list = list.filter(
      (c) =>
        c.namaAnak.toLowerCase().includes(kw) ||
        c.namaSekolah.toLowerCase().includes(kw) ||
        c.kota.toLowerCase().includes(kw) ||
        c.tokenAkses.toLowerCase().includes(kw) ||
        c.idSiswa.toLowerCase().includes(kw) ||
        c.nomorSertifikat.toLowerCase().includes(kw) ||
        c.nomorPeserta.toLowerCase().includes(kw) ||
        c.noWa.toLowerCase().includes(kw) ||
        c.mataPelajaran.toLowerCase().includes(kw) ||
        c.predikatJuara.toLowerCase().includes(kw)
    );
  }

  return list;
}

function isPrivateOrLocalHostname(hostname: string): boolean {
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
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
    return true;
  }
  return false;
}

export function validatePuspresnasAppUrl(rawUrl: string): { valid: boolean; url?: string; error?: string } {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { valid: true, url: '' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { valid: false, error: 'URL Aplikasi Pusat Prestasi Nasional wajib menggunakan protokol HTTPS.' };
    }
    if (isPrivateOrLocalHostname(parsed.hostname)) {
      return { valid: false, error: 'Host internal, lokal, atau alamat metadata tidak diizinkan.' };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false, error: 'Format URL Aplikasi Pusat Prestasi Nasional tidak valid.' };
  }
}

export function derivePuspresnasUrlsFromBase(baseInput: string): {
  ok: boolean;
  appUrl?: string;
  webhookUrl?: string;
  exportUrl?: string;
  isEditorUrl?: boolean;
  error?: string;
} {
  const appCheck = validatePuspresnasAppUrl(baseInput);
  if (!appCheck.valid || !appCheck.url) {
    return {
      ok: false,
      error: appCheck.error || 'URL Aplikasi Pusat Prestasi Nasional tidak boleh kosong.',
    };
  }
  try {
    const parsed = new URL(appCheck.url);
    const hostLower = parsed.hostname.toLowerCase();
    const isEditorUrl =
      hostLower === 'ai.studio' || hostLower === 'aistudio.google.com' || hostLower.endsWith('.ai.studio');
    if (isEditorUrl) {
      return {
        ok: true,
        appUrl: appCheck.url,
        webhookUrl: '',
        exportUrl: '',
        isEditorUrl: true,
      };
    }
    const serverCheck = validateExternalSyncUrl(appCheck.url);
    if (!serverCheck.valid || !serverCheck.url) {
      return { ok: false, error: serverCheck.error };
    }
    return {
      ok: true,
      appUrl: appCheck.url,
      webhookUrl: `${parsed.origin}/api/external-app/webhook`,
      exportUrl: `${parsed.origin}/api/external-app/export`,
      isEditorUrl: false,
    };
  } catch {
    return { ok: false, error: 'Format URL Aplikasi Pusat Prestasi Nasional tidak valid.' };
  }
}

export function getDefaultPuspresnasSettings(_env: NodeJS.ProcessEnv = process.env): PuspresnasSyncSettings {
  return {
    enabled: true,
    autoSync: true,
    allowFullReadAccess: true,
    appUrl: PUSPRESNAS_APP_URL,
    webhookUrl: DEFAULT_PUSPRESNAS_WEBHOOK_URL,
    exportUrl: DEFAULT_PUSPRESNAS_EXPORT_URL,
  };
}

export function normalizePuspresnasSettingsUpdate(
  current: PuspresnasSyncSettings,
  incoming: Partial<PuspresnasSyncSettings>
): { ok: true; settings: PuspresnasSyncSettings } | { ok: false; error: string } {
  const next: PuspresnasSyncSettings = { ...current };

  if (typeof incoming.enabled === 'boolean') next.enabled = incoming.enabled;
  if (typeof incoming.autoSync === 'boolean') next.autoSync = incoming.autoSync;
  if (typeof incoming.allowFullReadAccess === 'boolean') {
    next.allowFullReadAccess = incoming.allowFullReadAccess;
  }

  if (typeof incoming.appUrl === 'string') {
    const trimmed = incoming.appUrl.trim();
    if (!trimmed) {
      next.appUrl = '';
    } else {
      const check = validatePuspresnasAppUrl(trimmed);
      if (!check.valid || check.url === undefined) {
        return { ok: false, error: check.error || 'URL Aplikasi Puspresnas tidak valid.' };
      }
      next.appUrl = check.url;
    }
  }

  if (typeof incoming.webhookUrl === 'string') {
    const trimmed = incoming.webhookUrl.trim();
    if (!trimmed) {
      next.webhookUrl = '';
    } else {
      const check = normalizeExternalSyncUrl(trimmed, '/api/external-app/webhook');
      if (!check.valid || !check.url) {
        return { ok: false, error: `URL Webhook Puspresnas tidak valid: ${check.error}` };
      }
      next.webhookUrl = check.url;
    }
  }

  if (typeof incoming.exportUrl === 'string') {
    const trimmed = incoming.exportUrl.trim();
    if (!trimmed) {
      next.exportUrl = '';
    } else {
      const check = normalizeExternalSyncUrl(trimmed, '/api/external-app/export');
      if (!check.valid || !check.url) {
        return { ok: false, error: `URL Export Puspresnas tidak valid: ${check.error}` };
      }
      next.exportUrl = check.url;
    }
  }

  return { ok: true, settings: next };
}
