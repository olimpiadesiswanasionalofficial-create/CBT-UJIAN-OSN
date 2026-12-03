import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExternalExportPayload,
  buildExternalInfoItems,
  detectAiStudioAuthBridge,
  isAiStudioPreviewUrl,
  mapStudentsToExternalParticipants,
  mergeIncomingExternalParticipants,
  mergeIncomingInfoItems,
  mergeIncomingQuestions,
  mergeIncomingResults,
  mergeIncomingScheduleConfig,
  normalizeExternalSyncUrl,
  normalizeInboundHandoverPayload,
  sanitizeResultsForExternalSync,
  SOURCE_APP_ID,
  TARGET_APP_ID,
  validateExternalSyncUrl,
} from './sync-mapper';
import type { ExamResult, Question, Student, SystemConfig } from './cbt-storage';

const mockConfig: SystemConfig = {
  ANTI_CHEAT_ENABLED: 'TRUE',
  JADWAL_PENYISIHAN_MULAI: '2026-05-01T08:00',
  JADWAL_PENYISIHAN_SELESAI: '2026-05-01T16:00',
  JADWAL_FINAL_MULAI: '2026-06-01T08:00',
  JADWAL_FINAL_SELESAI: '2026-06-01T16:00',
  DURASI_UJIAN_MENIT: '20',
  BATAS_KUOTA_UJIAN: '2',
  REKENING_PEMBAYARAN: 'BCA 555-512-4926 A/N ATMA',
  WA_ADMIN_FINAL: '6281234567890',
  GEMINI_API_KEY: 'SUPER_SECRET_KEY_SHOULD_NOT_LEAK',
  META_PIXEL_ID: '12345',
  META_PIXEL_ENABLED: 'TRUE',
  CUSTOM_HTML_META: '',
  CERT_BG_SIMULASI: '',
  CERT_BG_PENYISIHAN: '',
  CERT_BG_FINAL: '',
};

const mockStudents: Student[] = [
  {
    idSiswa: 'STU-001',
    timestampDaftar: '2026-04-01 09:00:00',
    emailWali: 'budi@example.com',
    namaWali: 'BUDI SANTOSO',
    noWa: '6281234567801',
    namaAnak: 'AHMAD FAUZAN',
    namaSekolah: 'SDN 1 Nusantara',
    alamat: 'Jl. Merdeka 1',
    kota: 'SURABAYA',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    pilihanMapel: 'Matematika, IPA',
    tokenAkses: 'OSN-2026A1',
    kuotaTerpakai: 1,
    batasKuota: 2,
    statusTiketFinal: 'AKTIF_LUNAS',
  },
  {
    idSiswa: 'STU-002',
    timestampDaftar: '2026-04-02 10:00:00',
    emailWali: 'siti@example.com',
    namaWali: 'SITI AMINAH',
    noWa: '6281234567802',
    namaAnak: 'BUNGA LESTARI',
    namaSekolah: 'SMPN 2 Prestasi',
    alamat: 'Jl. Ijen 5',
    kota: 'MALANG',
    kategoriKelas: 'KATEGORI C (SMP/MTs)',
    pilihanMapel: 'Bahasa Inggris',
    tokenAkses: 'OSN-2026B2',
    kuotaTerpakai: 0,
    batasKuota: 2,
    statusTiketFinal: 'TERKUNCI',
  },
];

const mockResults: ExamResult[] = [
  {
    idHasil: 'RES-1',
    rowIndex: 2,
    timestamp: '2026-04-10T09:00:00Z',
    tokenAkses: 'OSN-2026A1',
    namaAnak: 'AHMAD FAUZAN',
    namaSekolah: 'SDN 1 Nusantara',
    kota: 'SURABAYA',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisUjian: 'Simulasi Ujian',
    mataPelajaran: 'Matematika',
    nilaiAkhir: 85,
    totalBenar: 17,
    totalSalah: 3,
    waktuDetik: 600,
    pelanggaranTab: 0,
  },
  {
    idHasil: 'RES-2',
    rowIndex: 3,
    timestamp: '2026-05-01T10:00:00Z',
    tokenAkses: 'OSN-2026A1',
    namaAnak: 'AHMAD FAUZAN',
    namaSekolah: 'SDN 1 Nusantara',
    kota: 'SURABAYA',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisUjian: 'Babak Penyisihan',
    mataPelajaran: 'Matematika',
    nilaiAkhir: 95,
    totalBenar: 19,
    totalSalah: 1,
    waktuDetik: 700,
    pelanggaranTab: 0,
  },
];

const mockQuestions: Question[] = [
  {
    idSoal: 'Q-1',
    nomorSoal: 1,
    jenisUjian: 'Simulasi Ujian',
    mataPelajaran: 'Matematika',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisSoal: 'PG',
    teksStimulus: 'Stimulus',
    gambarStimulusUrl: '',
    teksSoal: '2 + 2 = ?',
    gambarSoalUrl: '',
    pilihanA: '3',
    pilihanB: '4',
    pilihanC: '5',
    pilihanD: '6',
    kunciJawaban: 'B',
    pembahasan: '2+2=4',
    bobot: 5,
  },
];

test('mapStudentsToExternalParticipants produces exact schema and latest scores', () => {
  const mapped = mapStudentsToExternalParticipants(mockStudents, mockResults, mockConfig);
  assert.equal(mapped.length, 2);

  const ahmad = mapped[0];
  assert.equal(ahmad.idPeserta, 'STU-001');
  assert.equal(ahmad.namaSiswa, 'AHMAD FAUZAN');
  assert.equal(ahmad.namaWali, 'BUDI SANTOSO');
  assert.equal(ahmad.nomorWa, '6281234567801');
  assert.equal(ahmad.sekolah, 'SDN 1 Nusantara');
  assert.equal(ahmad.jenjangKelas, 'KATEGORI B (SD/MI)');
  assert.equal(ahmad.bidang, 'Matematika, IPA');
  assert.equal(ahmad.statusSimulasi, 'Selesai');
  assert.equal(ahmad.skorSimulasi, 85);
  assert.equal(ahmad.skorPenyisihan, 95);
  assert.equal(ahmad.skorTerakhir, 95);
  assert.ok(ahmad.jadwalUjian.includes('2026-05-01 08:00'));
  assert.ok(ahmad.jadwalUjian.includes('2026-06-01 08:00'));
  assert.ok(ahmad.ruangUjian.includes('OSN-2026A1'));

  const bunga = mapped[1];
  assert.equal(bunga.statusSimulasi, 'Belum');
  assert.equal(bunga.skorTerakhir, null);
});

test('buildExternalInfoItems creates jadwal items and preserves custom items', () => {
  const items = buildExternalInfoItems(
    mockConfig,
    { totalStudents: 2, totalResults: 2, totalQuestions: 1 },
    [{ id: 'custom-1', kategori: 'pengumuman', judul: 'Pengumuman Bot', konten: 'Halo peserta!' }]
  );

  const jadwalItems = items.filter((i) => i.kategori === 'jadwal');
  assert.equal(jadwalItems.length, 3);
  assert.ok(items.some((i) => i.id === 'custom-1' && i.judul === 'Pengumuman Bot'));
});

test('buildExternalExportPayload strips secret API keys and exam duration (waktuDetik) while keeping scores', () => {
  const payload = buildExternalExportPayload(mockStudents, mockResults, mockQuestions, mockConfig);
  assert.equal(payload.sourceAppId, SOURCE_APP_ID);
  assert.equal(payload.targetAppId, TARGET_APP_ID);
  assert.equal(payload.participants.length, 2);
  assert.equal(payload.students.length, 2);
  assert.equal(payload.results.length, 2);
  assert.equal(payload.questions.length, 1);
  assert.equal(payload.summary.totalFinalPaid, 1);
  assert.equal(payload.summary.totalSimulasiSelesai, 1);

  for (const r of payload.results) {
    assert.equal('waktuDetik' in r, false);
    assert.equal('detailJawabanJson' in r, false);
    assert.equal(typeof r.nilaiAkhir, 'number');
  }

  const sanitized = sanitizeResultsForExternalSync(mockResults);
  assert.equal(sanitized.length, 2);
  assert.equal('waktuDetik' in sanitized[0], false);
  assert.equal(sanitized[0].nilaiAkhir, 85);

  const serialized = JSON.stringify(payload);
  assert.equal(serialized.includes('SUPER_SECRET_KEY_SHOULD_NOT_LEAK'), false);
  assert.equal(serialized.includes('"waktuDetik"'), false);
  assert.equal('GEMINI_API_KEY' in (payload.publicConfig as unknown as Record<string, unknown>), false);
});

test('validateExternalSyncUrl allows HTTPS public URLs and blocks SSRF targets', () => {
  assert.equal(
    validateExternalSyncUrl('https://ais-dev-yaaeuulu26ze3clfnjsmrr-236867325695.asia-east1.run.app/api/external-app/webhook').valid,
    true
  );
  assert.equal(validateExternalSyncUrl('http://127.0.0.1:3000/api').valid, false);
  assert.equal(validateExternalSyncUrl('https://localhost/api').valid, false);
  assert.equal(validateExternalSyncUrl('https://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateExternalSyncUrl('https://192.168.1.10/hook').valid, false);
  assert.equal(validateExternalSyncUrl('https://10.0.0.1/hook').valid, false);
  assert.equal(validateExternalSyncUrl('javascript:alert(1)').valid, false);
  assert.equal(validateExternalSyncUrl('https://ai.studio/apps/57949ba7-42ed-4f68-a6a6-b5311e7d8fdc').valid, false);
  assert.equal(validateExternalSyncUrl('').valid, false);
});

test('mergeIncomingExternalParticipants upserts existing and inserts new students', () => {
  const merged = mergeIncomingExternalParticipants(mockStudents, [
    {
      idPeserta: 'STU-002',
      namaSiswa: 'BUNGA LESTARI UPDATED',
      namaWali: 'SITI AMINAH',
      nomorWa: '6281234567802',
      sekolah: 'SMPN 2 Prestasi Malang',
      jenjangKelas: 'KATEGORI C (SMP/MTs)',
      bidang: 'Bahasa Inggris, IPA',
      statusPendaftaran: 'Terverifikasi (Tiket Final Lunas)',
    },
    {
      idPeserta: 'BOT-999',
      namaSiswa: 'CITRA DEWI',
      namaWali: 'PAK DEWI',
      nomorWa: '6281999888777',
      sekolah: 'SD Harapan',
      jenjangKelas: 'KATEGORI B (SD/MI)',
      bidang: 'Matematika',
      statusPendaftaran: 'Terdaftar',
    },
  ]);

  assert.equal(merged.updated, 1);
  assert.equal(merged.created, 1);
  assert.equal(merged.students.length, 3);
  const updatedBunga = merged.students.find((s) => s.idSiswa === 'STU-002');
  assert.equal(updatedBunga?.namaAnak, 'BUNGA LESTARI UPDATED');
  assert.equal(updatedBunga?.statusTiketFinal, 'AKTIF_LUNAS');

  const newCitra = merged.students.find((s) => s.idSiswa === 'BOT-999');
  assert.equal(newCitra?.namaAnak, 'CITRA DEWI');
  assert.equal(newCitra?.noWa, '6281999888777');
});

test('mergeIncomingInfoItems upserts by id without duplicates', () => {
  const res = mergeIncomingInfoItems(
    [{ id: 'a1', kategori: 'jadwal', judul: 'Old', konten: 'Old body' }],
    [
      { id: 'a1', kategori: 'jadwal', judul: 'New', konten: 'New body' },
      { id: 'a2', kategori: 'pengumuman', judul: 'Second', konten: 'Body 2' },
    ]
  );
  assert.equal(res.mergedCount, 2);
  assert.equal(res.items.length, 2);
  assert.equal(res.items.find((x) => x.id === 'a1')?.judul, 'New');
});

test('normalizeExternalSyncUrl appends default path for root URLs and preserves explicit paths', () => {
  const fromRoot = normalizeExternalSyncUrl(
    'https://ais-dev-yaaeuulu26ze3clfnjsmrr-236867325695.asia-east1.run.app/',
    '/api/external-app/webhook'
  );
  assert.equal(fromRoot.valid, true);
  assert.equal(
    fromRoot.url,
    'https://ais-dev-yaaeuulu26ze3clfnjsmrr-236867325695.asia-east1.run.app/api/external-app/webhook'
  );

  const explicit = normalizeExternalSyncUrl(
    'https://bot-wa-osn.asia-east1.run.app/api/external-app/export/',
    '/api/external-app/export'
  );
  assert.equal(explicit.valid, true);
  assert.equal(explicit.url, 'https://bot-wa-osn.asia-east1.run.app/api/external-app/export');
});

test('isAiStudioPreviewUrl and detectAiStudioAuthBridge identify preview auth gates accurately', () => {
  assert.equal(
    isAiStudioPreviewUrl('https://ais-dev-yaaeuulu26ze3clfnjsmrr-236867325695.asia-east1.run.app/api/external-app/webhook'),
    true
  );
  assert.equal(
    isAiStudioPreviewUrl('https://ais-pre-yaaeuulu26ze3clfnjsmrr-236867325695.asia-east1.run.app/api/external-app/export'),
    true
  );
  assert.equal(
    isAiStudioPreviewUrl('https://bot-wa-osn-236867325695.asia-east1.run.app/api/external-app/webhook'),
    false
  );

  assert.equal(
    detectAiStudioAuthBridge(302, '/__cookie_check.html?return_url=https%3A%2F%2Fais-dev...'),
    true
  );
  assert.equal(
    detectAiStudioAuthBridge(302, 'https://aistudio.google.com/applet-auth-bridge?applet_id=57949ba7'),
    true
  );
  assert.equal(detectAiStudioAuthBridge(200, null, '{"status":"ok"}'), false);
});

test('normalizeInboundHandoverPayload extracts nested and alias fields from OSN Bot & Command Center', () => {
  const fromNested = normalizeInboundHandoverPayload({
    data: {
      students: [{ idSiswa: 'S1', namaAnak: 'BUDI' }],
      hasilUjian: [{ idHasil: 'R1', tokenAkses: 'OSN-1', nilaiAkhir: 90 }],
      bankSoal: [{ idSoal: 'Q1', teksSoal: 'Apa?' }],
      pengumuman: [{ id: 'I1', judul: 'Info', konten: 'Isi' }],
      schedules: { penyisihan: { mulai: '2026-07-01T08:00', selesai: '2026-07-01T10:00' } },
    },
  });
  assert.equal(fromNested.participants.length, 1);
  assert.equal(fromNested.results.length, 1);
  assert.equal(fromNested.questions.length, 1);
  assert.equal(fromNested.infoItems.length, 1);
  assert.ok(fromNested.schedules);

  const singleObj = normalizeInboundHandoverPayload({
    idPeserta: 'P99',
    namaSiswa: 'NADA',
    nomorWa: '628123',
  });
  assert.equal(singleObj.participants.length, 1);
});

test('mergeIncomingResults and mergeIncomingQuestions upsert cleanly without duplicates', () => {
  const rMerge = mergeIncomingResults(mockResults, [
    { idHasil: 'RES-2', tokenAkses: 'OSN-2026A1', totalBenar: 20, nilaiAkhir: 100 },
    { idHasil: 'RES-NEW', tokenAkses: 'OSN-2026B2', namaAnak: 'BUNGA LESTARI', totalBenar: 18, nilaiAkhir: 90 },
  ]);
  assert.equal(rMerge.updated, 1);
  assert.equal(rMerge.created, 1);
  assert.equal(rMerge.results.length, 3);
  assert.equal(rMerge.results.find((r) => r.idHasil === 'RES-2')?.nilaiAkhir, 100);

  const qMerge = mergeIncomingQuestions(mockQuestions, [
    { idSoal: 'Q-1', teksSoal: '2 + 2 = ? (Updated)', pilihanB: '4' },
    { idSoal: 'Q-2', teksSoal: '3 + 3 = ?', pilihanA: '5', pilihanB: '6', kunciJawaban: 'B' },
  ]);
  assert.equal(qMerge.updated, 1);
  assert.equal(qMerge.created, 1);
  assert.equal(qMerge.questions.length, 2);
});

test('mergeIncomingScheduleConfig updates schedule fields while protecting GEMINI_API_KEY', () => {
  const res = mergeIncomingScheduleConfig(mockConfig, {
    publicConfig: {
      GEMINI_API_KEY: 'ATTACKER_KEY',
      DURASI_UJIAN_MENIT: '30',
      WA_ADMIN_FINAL: '62899999999',
    },
    schedules: {
      penyisihan: { mulai: '2026-08-01T08:00', selesai: '2026-08-01T12:00' },
    },
  });
  assert.equal(res.changed, true);
  assert.equal(res.config.DURASI_UJIAN_MENIT, '30');
  assert.equal(res.config.WA_ADMIN_FINAL, '62899999999');
  assert.equal(res.config.JADWAL_PENYISIHAN_MULAI, '2026-08-01T08:00');
  assert.equal(res.config.GEMINI_API_KEY, 'SUPER_SECRET_KEY_SHOULD_NOT_LEAK');
});
