import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEnrichedRekapExportRows,
  buildRekapExcelExportData,
  buildRekapPdfTableData,
  buildStudentsExcelExportData,
  buildStudentsPdfTableData,
  formatDurationCompact,
  formatWaktuDaftar,
  normalizeExamScoreFields,
} from './export-report';
import type { ExamResult, Student } from '../services/cbt';

const SAMPLE_STUDENTS: Student[] = [
  {
    idSiswa: 'STU-001',
    timestampDaftar: '2026-12-18T02:15:00.000Z', // 09:15 WIB
    emailWali: 'wali.budi@example.com',
    namaWali: 'HENDRA WIJAYA',
    noWa: '081234567890',
    nisn: '0098765432',
    namaAnak: 'BUDI SANTOSO',
    namaSekolah: 'SDN 01 MENTENG',
    alamat: 'Jl. Merdeka No. 12',
    kota: 'JAKARTA PUSAT',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    pilihanMapel: 'Matematika, IPA',
    sumberDaftar: 'MANUAL',
    tokenAkses: 'OSN-B001',
    kuotaTerpakai: 1,
    batasKuota: 2,
    kuotaPerMapel: { Matematika: 1, IPA: 0 },
    statusTiketFinal: 'AKTIF_LUNAS',
    tiketFinalPerMapel: { Matematika: 'AKTIF_LUNAS', IPA: 'TERKUNCI' },
    predikatJuaraAdmin: 'JUARA 1',
  },
  {
    idSiswa: 'STU-002',
    timestampDaftar: '2026-12-19 03:30:00', // legacy naive UTC string -> 10:30 WIB
    emailWali: 'wali.sari@example.com',
    namaWali: 'DEWI LESTARI',
    noWa: '6285611122233',
    namaAnak: 'SARI PUTRI',
    namaSekolah: 'SMPN 2 BANDUNG',
    alamat: 'Jl. Asia Afrika No. 9',
    kota: 'BANDUNG',
    kategoriKelas: 'KATEGORI C (SMP/MTs)',
    pilihanMapel: 'Bahasa Inggris',
    tokenAkses: 'OSN-S002',
    kuotaTerpakai: 0,
    batasKuota: 2,
    kuotaPerMapel: { 'Bahasa Inggris': 0 },
    statusTiketFinal: 'TERKUNCI',
    tiketFinalPerMapel: { 'Bahasa Inggris': 'TERKUNCI' },
  },
];

const SAMPLE_RESULTS: ExamResult[] = [
  {
    idHasil: 'RES-101',
    rowIndex: 2,
    timestamp: '2026-12-18T03:00:00.000Z',
    tokenAkses: 'OSN-B001',
    namaAnak: 'BUDI SANTOSO',
    namaSekolah: 'SDN 01 MENTENG',
    kota: 'JAKARTA PUSAT',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisUjian: 'Babak Penyisihan',
    mataPelajaran: 'Matematika',
    nilaiAkhir: 95,
    totalBenar: 19,
    totalSalah: 1,
    waktuDetik: 645,
    pelanggaranTab: 1,
  },
  {
    idHasil: 'RES-102',
    rowIndex: 3,
    timestamp: '2026-12-18T04:10:00.000Z',
    tokenAkses: 'OSN-B001',
    namaAnak: 'BUDI SANTOSO',
    namaSekolah: 'SDN 01 MENTENG',
    kota: 'JAKARTA PUSAT',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisUjian: 'Babak Penyisihan',
    mataPelajaran: 'IPA',
    nilaiAkhir: 60,
    totalBenar: 12,
    totalSalah: 8,
    waktuDetik: 710,
    pelanggaranTab: 0,
  },
];

test('formatWaktuDaftar parses both ISO UTC and legacy naive UTC strings to WIB without 7-hour shift', () => {
  const fromIso = formatWaktuDaftar('2026-12-18T02:15:00.000Z');
  const fromNaive = formatWaktuDaftar('2026-12-18 02:15:00');
  assert.equal(fromIso, fromNaive);
  assert.match(fromIso, /09:15:00 WIB$/);
  assert.equal(formatWaktuDaftar(''), '-');
});

test('normalizeExamScoreFields preserves valid admin edits and fixes corrupted legacy >20 values', () => {
  const valid = normalizeExamScoreFields({ totalBenar: 18, totalSalah: 2, nilaiAkhir: 92 });
  assert.equal(valid.totalBenar, 18);
  assert.equal(valid.totalSalah, 2);
  assert.equal(valid.nilaiAkhir, 92);
  assert.equal(valid.labelBS, '18B / 2S');

  const corrupted = normalizeExamScoreFields({ totalBenar: 14, totalSalah: 36, nilaiAkhir: 28 });
  assert.equal(corrupted.totalBenar, 14);
  assert.equal(corrupted.totalSalah, 6);
  assert.equal(corrupted.nilaiAkhir, 70);
  assert.equal(corrupted.labelBS, '14B / 6S');
});

test('buildEnrichedRekapExportRows joins live student metadata, per-mapel ticket status, and sorts accurately', () => {
  const rows = buildEnrichedRekapExportRows(SAMPLE_RESULTS, SAMPLE_STUDENTS);
  assert.equal(rows.length, 2);

  // Rank 1: Matematika (95, AKTIF_LUNAS)
  assert.equal(rows[0].mataPelajaran, 'Matematika');
  assert.equal(rows[0].nisn, '0098765432');
  assert.equal(rows[0].namaWali, 'HENDRA WIJAYA');
  assert.equal(rows[0].noWa, '081234567890');
  assert.equal(rows[0].statusTiketFinal, 'AKTIF_LUNAS');
  assert.equal(rows[0].predikatFinal, 'JUARA 1');
  assert.equal(rows[0].statusLolosLabel, 'LOLOS');
  assert.equal(rows[0].durasiLabel, formatDurationCompact(645));
  assert.equal(rows[0].pelanggaranTabCount, 1);

  // Rank 2: IPA (60, TERKUNCI because per-mapel IPA ticket is locked!)
  assert.equal(rows[1].mataPelajaran, 'IPA');
  assert.equal(rows[1].statusTiketFinal, 'TERKUNCI');
  assert.equal(rows[1].statusLolosLabel, 'GAGAL LOLOS');
});

test('Excel and PDF builders include every required column and preserve string identifiers without omissions', () => {
  const enriched = buildEnrichedRekapExportRows(SAMPLE_RESULTS, SAMPLE_STUDENTS);

  const rekapExcel = buildRekapExcelExportData(enriched, {
    segment: 'Babak Penyisihan',
    totalAll: 5,
    printedAt: new Date('2026-12-20T05:00:00.000Z'),
  });
  const rekapHeader = rekapExcel.aoa[5];
  assert.equal(rekapHeader.length, rekapExcel.colWidths.length);
  assert.equal(rekapExcel.aoa.length, 6 + 2);
  assert.equal(rekapExcel.aoa[6][2], 'OSN-B001');
  assert.equal(rekapExcel.aoa[6][5], '0098765432');
  assert.equal(rekapExcel.aoa[6][7], '081234567890');
  assert.equal(rekapExcel.aoa[6][13], 19);
  assert.equal(rekapExcel.aoa[6][14], 1);
  assert.equal(rekapExcel.aoa[6][19], 95);
  assert.equal(rekapExcel.aoa[6][20], 'LOLOS');
  assert.equal(rekapExcel.aoa[6][21], 'JUARA 1');
  assert.equal(rekapExcel.aoa[6][22], 'AKTIF / LUNAS');
  assert.equal(rekapExcel.aoa[7][22], 'TERKUNCI');

  const rekapPdf = buildRekapPdfTableData(enriched);
  assert.equal(rekapPdf.length, 2);
  assert.equal(rekapPdf[0].length, 10);
  assert.match(rekapPdf[0][2], /NISN: 0098765432/);
  assert.match(rekapPdf[0][2], /Wali: HENDRA WIJAYA/);
  assert.match(rekapPdf[0][7], /19B \/ 1S/);
  assert.match(rekapPdf[0][8], /JUARA 1/);
  assert.equal(rekapPdf[0][9], 'LUNAS');
  assert.equal(rekapPdf[1][9], 'KUNCI');

  const stuExcel = buildStudentsExcelExportData(SAMPLE_STUDENTS, SAMPLE_RESULTS, {
    totalAll: 2,
    batasKuotaDefault: 2,
    printedAt: new Date('2026-12-20T05:00:00.000Z'),
  });
  const stuHeader = stuExcel.aoa[6];
  assert.equal(stuHeader.length, stuExcel.colWidths.length);
  assert.equal(stuExcel.aoa.length, 7 + 2);
  assert.equal(stuExcel.aoa[7][4], '0098765432');
  assert.equal(stuExcel.aoa[7][6], '081234567890');
  assert.equal(stuExcel.aoa[7][7], 'wali.budi@example.com');
  assert.match(String(stuExcel.aoa[7][16]), /Matematika: 1\/2x/);
  assert.match(String(stuExcel.aoa[7][16]), /IPA: 0\/2x/);
  assert.match(String(stuExcel.aoa[7][18]), /Matematika: LUNAS/);
  assert.match(String(stuExcel.aoa[7][18]), /IPA: TERKUNCI/);
  assert.equal(stuExcel.aoa[7][21], 95);
  assert.equal(stuExcel.aoa[7][22], 'JUARA 1');
  assert.match(String(stuExcel.aoa[8][2]), /10:30:00 WIB$/);

  const stuPdf = buildStudentsPdfTableData(SAMPLE_STUDENTS, SAMPLE_RESULTS, 2);
  assert.equal(stuPdf.length, 2);
  assert.equal(stuPdf[0].length, 9);
  assert.match(stuPdf[0][1], /ID: STU-001/);
  assert.match(stuPdf[0][2], /NISN: 0098765432/);
  assert.match(stuPdf[0][3], /wali\.budi@example\.com/);
  assert.match(stuPdf[0][7], /Token: OSN-B001/);
  assert.match(stuPdf[0][8], /Matematika: LUNAS/);
  assert.match(stuPdf[0][8], /IPA: KUNCI/);
});
