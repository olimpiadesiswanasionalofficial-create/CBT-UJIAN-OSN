import assert from 'node:assert/strict';
import test from 'node:test';
import type { ExamResult, Student } from './cbt-storage';
import {
  PUSPRESNAS_APP_URL,
  buildExternalCertificates,
  derivePuspresnasUrlsFromBase,
  filterExternalCertificates,
  getDefaultPuspresnasSettings,
  normalizePuspresnasSettingsUpdate,
  validatePuspresnasAppUrl,
} from './puspresnas-sync-utils';

function makeStudent(overrides: Partial<Student> = {}): Student {
  return {
    idSiswa: '10027',
    timestampDaftar: '2026-10-18T10:00:00.000Z',
    emailWali: 'wali@example.com',
    namaWali: 'SITI AMINAH',
    noWa: '6281234567890',
    namaAnak: 'DZALIQA UTAMI HARAHAP',
    namaSekolah: 'SD Islam Terpadu Nurul Fikri',
    alamat: 'Jl. Merdeka 1',
    kota: 'DEPOK',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    pilihanMapel: 'Bahasa Inggris',
    tokenAkses: 'OSN-8821',
    kuotaTerpakai: 1,
    batasKuota: 2,
    statusTiketFinal: 'TERKUNCI',
    ...overrides,
  };
}

function makeResult(overrides: Partial<ExamResult> = {}): ExamResult {
  return {
    idHasil: 'RES-9001',
    rowIndex: 2,
    timestamp: '2026-10-20T09:15:00.000Z',
    tokenAkses: 'OSN-8821',
    namaAnak: 'DZALIQA UTAMI HARAHAP',
    namaSekolah: 'SD Islam Terpadu Nurul Fikri',
    kota: 'DEPOK',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisUjian: 'Babak Penyisihan',
    mataPelajaran: 'Bahasa Inggris',
    nilaiAkhir: 95,
    totalBenar: 19,
    totalSalah: 1,
    waktuDetik: 642,
    pelanggaranTab: 0,
    statusTiketFinal: 'TERKUNCI',
    ...overrides,
  };
}

test('buildExternalCertificates builds complete participant + certificate records with official format and omits waktuDetik', () => {
  const stuPaid = makeStudent({ statusTiketFinal: 'AKTIF_LUNAS', predikatJuaraAdmin: 'JUARA 1' });
  const stuPending = makeStudent({
    idSiswa: '10099',
    tokenAkses: 'OSN-9901',
    namaAnak: 'BIMA PRATAMA',
    noWa: '628987654321',
    statusTiketFinal: 'TERKUNCI',
  });

  const resFinal = makeResult({ jenisUjian: 'Babak Final', nilaiAkhir: 98, statusTiketFinal: 'AKTIF_LUNAS' });
  const customAppUrl = 'https://pusat-prestasi-nasional-demo.asia-east1.run.app';
  const certs = buildExternalCertificates([stuPaid, stuPending], [resFinal], customAppUrl);

  assert.equal(certs.length, 2);

  const finalCert = certs.find((c) => c.tokenAkses === 'OSN-8821');
  assert.ok(finalCert);
  assert.equal(finalCert.nomorSertifikat, 'OSN/FNL/2026/10027');
  assert.equal(finalCert.nomorPeserta, 'OSN-2026-B-10027');
  assert.equal(finalCert.certificateUnlocked, true);
  assert.equal(finalCert.statusTiketFinal, 'AKTIF_LUNAS');
  assert.equal(finalCert.predikatJuara, 'JUARA 1');
  assert.equal(finalCert.verifyUrl, customAppUrl);
  assert.equal((finalCert as unknown as Record<string, unknown>)['waktuDetik'], undefined);

  const pendingCert = certs.find((c) => c.tokenAkses === 'OSN-9901');
  assert.ok(pendingCert);
  assert.equal(pendingCert.nomorSertifikat, 'OSN/PYS/2026/10099');
  assert.equal(pendingCert.certificateUnlocked, false);
  assert.equal(pendingCert.statusKelulusan, 'MENUNGGU_UJIAN');
});

test('filterExternalCertificates filters accurately by nomor, token, unlocked status, and keyword', () => {
  const s1 = makeStudent({ idSiswa: '101', tokenAkses: 'TOK-101', statusTiketFinal: 'AKTIF_LUNAS' });
  const s2 = makeStudent({ idSiswa: '102', tokenAkses: 'TOK-102', namaAnak: 'NADIA KUSUMA', statusTiketFinal: 'TERKUNCI' });
  const r1 = makeResult({ idHasil: 'R-101', tokenAkses: 'TOK-101', jenisUjian: 'Babak Final', predikatJuaraAdmin: 'JUARA 2' });
  const r2 = makeResult({ idHasil: 'R-102', tokenAkses: 'TOK-102', namaAnak: 'NADIA KUSUMA', jenisUjian: 'Simulasi Ujian', nilaiAkhir: 85 });

  const certs = buildExternalCertificates([s1, s2], [r1, r2]);
  assert.equal(filterExternalCertificates(certs, { unlocked: 'true' }).length, 1);
  assert.equal(filterExternalCertificates(certs, { nomor: 'OSN/FNL/2026/101' })[0]?.tokenAkses, 'TOK-101');
  assert.equal(filterExternalCertificates(certs, { q: 'nadia' })[0]?.idSiswa, '102');
  assert.equal(filterExternalCertificates(certs, { predikat: 'JUARA 2' }).length, 1);

  const sUnassigned = makeStudent({ idSiswa: '103', tokenAkses: 'TOK-103', statusTiketFinal: 'AKTIF_LUNAS' });
  const rUnassigned = makeResult({ idHasil: 'R-103', tokenAkses: 'TOK-103', jenisUjian: 'Babak Final', nilaiAkhir: 96 });
  const unassignedCerts = buildExternalCertificates([sUnassigned], [rUnassigned]);
  assert.equal(unassignedCerts[0]?.predikatJuara, '');
});

test('Puspresnas settings default to https://puspresnas-lovat.vercel.app/, reject SSRF URLs, and derive Cloud Run / App URLs safely', () => {
  const defaults = getDefaultPuspresnasSettings({});
  assert.equal(PUSPRESNAS_APP_URL, 'https://puspresnas-lovat.vercel.app/');
  assert.equal(defaults.enabled, true);
  assert.equal(defaults.autoSync, true);
  assert.equal(defaults.allowFullReadAccess, true);
  assert.equal(defaults.appUrl, 'https://puspresnas-lovat.vercel.app/');
  assert.equal(defaults.webhookUrl, 'https://puspresnas-lovat.vercel.app/api/external-app/webhook');

  const badLocal = normalizePuspresnasSettingsUpdate(defaults, {
    webhookUrl: 'http://127.0.0.1:3000/api/external-app/webhook',
  });
  assert.equal(badLocal.ok, false);

  const badMeta = normalizePuspresnasSettingsUpdate(defaults, {
    exportUrl: 'https://169.254.169.254/latest/meta-data/',
  });
  assert.equal(badMeta.ok, false);

  const badAppLocal = validatePuspresnasAppUrl('https://localhost/app');
  assert.equal(badAppLocal.valid, false);

  const derivedCloudRun = derivePuspresnasUrlsFromBase('https://puspresnas-app-xyz.asia-east1.run.app/');
  assert.equal(derivedCloudRun.ok, true);
  assert.equal(derivedCloudRun.isEditorUrl, false);
  assert.equal(derivedCloudRun.webhookUrl, 'https://puspresnas-app-xyz.asia-east1.run.app/api/external-app/webhook');
  assert.equal(derivedCloudRun.exportUrl, 'https://puspresnas-app-xyz.asia-east1.run.app/api/external-app/export');

  const derivedEditor = derivePuspresnasUrlsFromBase('https://ai.studio/apps/11111111-2222-3333-4444-555555555555');
  assert.equal(derivedEditor.ok, true);
  assert.equal(derivedEditor.isEditorUrl, true);
  assert.equal(derivedEditor.webhookUrl, '');

  const good = normalizePuspresnasSettingsUpdate(defaults, {
    appUrl: 'https://puspresnas-app-xyz.asia-east1.run.app',
    webhookUrl: 'https://puspresnas-api.example.com/api/external-app/webhook',
  });
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.equal(good.settings.appUrl, 'https://puspresnas-app-xyz.asia-east1.run.app/');
    assert.equal(good.settings.webhookUrl, 'https://puspresnas-api.example.com/api/external-app/webhook');
  }
});
