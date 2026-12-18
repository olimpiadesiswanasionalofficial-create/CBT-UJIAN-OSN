import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBulkFinalTicketUpdate,
  applyManualFinalTicketToggle,
  findStudentIndexByTarget,
  normalizeFinalTicketStatus,
  normalizeStudentRowIndices,
  resolveExternalFinalTicketStatus,
  syncResultsFinalTicketStatus,
} from './final-ticket-utils';
import type { ExamResult, Student } from './cbt-storage';

const createSeedStudents = (): Student[] => [
  {
    idSiswa: 'STU-001',
    rowIndex: 2,
    timestampDaftar: '2026-04-01T08:00:00',
    emailWali: 'wali1@example.com',
    namaWali: 'BUDI',
    noWa: '6281234567801',
    namaAnak: 'AHMAD FAUZAN',
    namaSekolah: 'SDN 1 Nusantara',
    alamat: 'Jl. Merdeka',
    kota: 'SURABAYA',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    pilihanMapel: 'Matematika',
    tokenAkses: 'OSN-2026A1',
    kuotaTerpakai: 1,
    batasKuota: 2,
    statusTiketFinal: 'AKTIF_LUNAS',
  },
  {
    idSiswa: 'STU-002',
    rowIndex: 3,
    timestampDaftar: '2026-04-02T08:00:00',
    emailWali: 'wali2@example.com',
    namaWali: 'HENDRA',
    noWa: '6281234567802',
    namaAnak: 'BUNGA CITRA LESTARI',
    namaSekolah: 'SMPN 2 Prestasi',
    alamat: 'Jl. Ijen',
    kota: 'MALANG',
    kategoriKelas: 'KATEGORI C (SMP/MTs)',
    pilihanMapel: 'Bahasa Inggris',
    tokenAkses: 'OSN-2026B2',
    kuotaTerpakai: 0,
    batasKuota: 2,
    statusTiketFinal: 'TERKUNCI',
  },
  {
    idSiswa: 'FIC-003',
    // Simulates fictitious/school/external student created without rowIndex and newer timestamp
    timestampDaftar: '2026-04-10T09:00:00',
    emailWali: 'wali3@example.com',
    namaWali: 'YUNI',
    noWa: '6281234567803',
    namaAnak: 'CITRA KIRANA',
    namaSekolah: 'SD Harapan',
    alamat: 'Jl. Pemuda',
    kota: 'SEMARANG',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    pilihanMapel: 'IPA',
    tokenAkses: 'OSN-2026C3',
    kuotaTerpakai: 1,
    batasKuota: 2,
    statusTiketFinal: 'TERKUNCI',
  },
];

const createSeedResults = (): ExamResult[] => [
  {
    idHasil: 'RES-1',
    rowIndex: 2,
    timestamp: '2026-04-01T10:00:00Z',
    tokenAkses: 'OSN-2026A1',
    namaAnak: 'AHMAD FAUZAN',
    namaSekolah: 'SDN 1 Nusantara',
    kota: 'SURABAYA',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisUjian: 'Babak Penyisihan',
    mataPelajaran: 'Matematika',
    nilaiAkhir: 90,
    totalBenar: 18,
    totalSalah: 2,
    waktuDetik: 600,
    pelanggaranTab: 0,
    statusTiketFinal: 'AKTIF_LUNAS',
  },
  {
    idHasil: 'RES-2',
    rowIndex: 3,
    timestamp: '2026-04-02T10:00:00Z',
    tokenAkses: 'OSN-2026B2',
    namaAnak: 'BUNGA CITRA LESTARI',
    namaSekolah: 'SMPN 2 Prestasi',
    kota: 'MALANG',
    kategoriKelas: 'KATEGORI C (SMP/MTs)',
    jenisUjian: 'Simulasi Ujian',
    mataPelajaran: 'Bahasa Inggris',
    nilaiAkhir: 85,
    totalBenar: 17,
    totalSalah: 3,
    waktuDetik: 700,
    pelanggaranTab: 0,
    statusTiketFinal: 'TERKUNCI',
  },
];

test('normalizeStudentRowIndices assigns unique rowIndex for missing/duplicate rows without mutating order', () => {
  const input = [
    ...createSeedStudents(),
    {
      ...createSeedStudents()[2],
      idSiswa: 'SCH-004',
      tokenAkses: 'OSN-SCH004',
      rowIndex: 2, // Duplicate with STU-001!
    },
  ];
  const normalized = normalizeStudentRowIndices(input);
  assert.equal(normalized[0].idSiswa, 'STU-001');
  assert.equal(normalized[0].rowIndex, 2);
  assert.equal(normalized[1].rowIndex, 3);
  assert.equal(normalized[2].rowIndex, 4);
  assert.equal(normalized[3].rowIndex, 5);
  const uniqueRows = new Set(normalized.map((s) => s.rowIndex));
  assert.equal(uniqueRows.size, 4);
});

test('applyManualFinalTicketToggle targets exact sorted/fictitious student via idSiswa/tokenAkses instead of wrong rowIndex', () => {
  const students = createSeedStudents();
  const results = createSeedResults();

  // Suppose frontend passes CITRA KIRANA (idSiswa: FIC-003, tokenAkses: OSN-2026C3)
  // even with a stale sorted rowIndex of 2 (which belongs to AHMAD FAUZAN).
  const toggled = applyManualFinalTicketToggle(students, results, {
    idSiswa: 'FIC-003',
    tokenAkses: 'OSN-2026C3',
    rowIndex: 2,
  });

  assert.equal(toggled.ok, true);
  assert.equal(toggled.updatedStudent?.idSiswa, 'FIC-003');
  assert.equal(toggled.newStatus, 'AKTIF_LUNAS');
  // AHMAD FAUZAN (STU-001) must remain untouched!
  assert.equal(toggled.students.find((s) => s.idSiswa === 'STU-001')?.statusTiketFinal, 'AKTIF_LUNAS');
  assert.equal(toggled.students.find((s) => s.idSiswa === 'FIC-003')?.statusTiketFinal, 'AKTIF_LUNAS');

  // Now manually lock STU-001 (ahmad) explicitly via lowercase token
  const lockedAhmad = applyManualFinalTicketToggle(toggled.students, toggled.results, { tokenAkses: 'osn-2026a1' }, 'TERKUNCI');
  assert.equal(lockedAhmad.ok, true);
  assert.equal(lockedAhmad.newStatus, 'TERKUNCI');
  assert.equal(lockedAhmad.results.find((r) => r.tokenAkses === 'OSN-2026A1')?.statusTiketFinal, 'TERKUNCI');
});

test('applyBulkFinalTicketUpdate unlocks & locks mixed targets by id/token/object and returns error on 0 matches', () => {
  const students = createSeedStudents();
  const results = createSeedResults();

  const bulkUnlock = applyBulkFinalTicketUpdate(
    students,
    results,
    [
      { idSiswa: 'STU-002', tokenAkses: 'OSN-2026B2', rowIndex: 2 },
      'FIC-003',
    ],
    'AKTIF_LUNAS'
  );

  assert.equal(bulkUnlock.ok, true);
  assert.equal(bulkUnlock.matchedCount, 2);
  assert.equal(bulkUnlock.changedCount, 2);
  assert.equal(bulkUnlock.students.find((s) => s.idSiswa === 'STU-002')?.statusTiketFinal, 'AKTIF_LUNAS');
  assert.equal(bulkUnlock.students.find((s) => s.idSiswa === 'FIC-003')?.statusTiketFinal, 'AKTIF_LUNAS');
  assert.equal(bulkUnlock.results.find((r) => r.tokenAkses === 'OSN-2026B2')?.statusTiketFinal, 'AKTIF_LUNAS');

  // Bulk lock STU-001 and STU-002
  const bulkLock = applyBulkFinalTicketUpdate(
    bulkUnlock.students,
    bulkUnlock.results,
    ['OSN-2026A1', 'STU-002'],
    'TERKUNCI'
  );
  assert.equal(bulkLock.ok, true);
  assert.equal(bulkLock.matchedCount, 2);
  assert.equal(bulkLock.students.find((s) => s.idSiswa === 'STU-001')?.statusTiketFinal, 'TERKUNCI');
  assert.equal(bulkLock.students.find((s) => s.idSiswa === 'STU-002')?.statusTiketFinal, 'TERKUNCI');
  assert.equal(bulkLock.results.find((r) => r.tokenAkses === 'OSN-2026A1')?.statusTiketFinal, 'TERKUNCI');
  assert.equal(bulkLock.results.find((r) => r.tokenAkses === 'OSN-2026B2')?.statusTiketFinal, 'TERKUNCI');

  // 0 matches returns ok: false
  const emptyMatch = applyBulkFinalTicketUpdate(students, results, ['DOES-NOT-EXIST'], 'AKTIF_LUNAS');
  assert.equal(emptyMatch.ok, false);
  assert.equal(emptyMatch.matchedCount, 0);
});

test('resolveExternalFinalTicketStatus handles unlock, lock, boolean flags, and avoids false positive on Terdaftar (Aktif)', () => {
  assert.equal(resolveExternalFinalTicketStatus({ statusTiketFinal: 'AKTIF_LUNAS' }), 'AKTIF_LUNAS');
  assert.equal(resolveExternalFinalTicketStatus({ statusTiketFinal: 'TERKUNCI' }), 'TERKUNCI');
  assert.equal(resolveExternalFinalTicketStatus({ ticketFinalLunas: true }), 'AKTIF_LUNAS');
  assert.equal(resolveExternalFinalTicketStatus({ ticketFinalLunas: false }), 'TERKUNCI');
  assert.equal(resolveExternalFinalTicketStatus({ statusPembayaran: 'LUNAS' }), 'AKTIF_LUNAS');
  assert.equal(resolveExternalFinalTicketStatus({ statusPembayaran: 'BELUM LUNAS' }), 'TERKUNCI');
  assert.equal(resolveExternalFinalTicketStatus({ statusPendaftaran: 'Terverifikasi (Tiket Final Lunas)' }), 'AKTIF_LUNAS');
  assert.equal(resolveExternalFinalTicketStatus({ statusPendaftaran: 'Terdaftar (Aktif)' }), undefined);
});

test('findStudentIndexByTarget and syncResultsFinalTicketStatus stay consistent across mixed identifiers', () => {
  const normalized = normalizeStudentRowIndices(createSeedStudents());
  assert.equal(findStudentIndexByTarget(normalized, 'osn-2026c3'), 2);
  assert.equal(findStudentIndexByTarget(normalized, { noWa: '081234567802', namaAnak: 'bunga citra lestari' }), 1);

  const syncedResults = syncResultsFinalTicketStatus(
    createSeedResults().map((r) => ({ ...r, statusTiketFinal: 'TERKUNCI' })),
    normalized
  );
  assert.equal(syncedResults[0].statusTiketFinal, 'AKTIF_LUNAS');
  assert.equal(syncedResults[1].statusTiketFinal, 'TERKUNCI');

  assert.equal(normalizeFinalTicketStatus('BUKA'), 'AKTIF_LUNAS');
  assert.equal(normalizeFinalTicketStatus('KUNCI'), 'TERKUNCI');
});
