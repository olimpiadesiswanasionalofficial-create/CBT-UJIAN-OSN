import test from 'node:test';
import assert from 'node:assert/strict';
import type { ExamResult, Student } from './cbt-storage';
import {
  applyEditableResultPatch,
  areNamesFuzzyDuplicate,
  areSameParticipant,
  deduplicateStudentsAndRemapResults,
  levenshteinDistance,
  normalizeStudentNameForDedup,
} from './student-dedup-utils';

function makeStudent(overrides: Partial<Student>): Student {
  return {
    idSiswa: 'STU-100001-1',
    timestampDaftar: '2026-12-15T10:00:00+07:00',
    emailWali: 'wali@example.com',
    namaWali: 'WALI CONTOH',
    noWa: '6281234567890',
    namaAnak: 'PESERTA CONTOH',
    namaSekolah: 'SDN CONTOH 1',
    alamat: 'Kota Contoh',
    kota: 'KOTA CONTOH',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    pilihanMapel: 'Matematika',
    tokenAkses: 'OSN-TEST01',
    kuotaTerpakai: 0,
    batasKuota: 2,
    statusTiketFinal: 'TERKUNCI',
    rowIndex: 1,
    sumberDaftar: 'CBT_PORTAL',
    ...overrides,
  };
}

function makeResult(overrides: Partial<ExamResult>): ExamResult {
  return {
    idHasil: 'RES-100001',
    rowIndex: 1,
    timestamp: '2026-12-15T11:00:00+07:00',
    tokenAkses: 'OSN-TEST01',
    namaAnak: 'PESERTA CONTOH',
    namaSekolah: 'SDN CONTOH 1',
    kota: 'KOTA CONTOH',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisUjian: 'Babak Penyisihan',
    mataPelajaran: 'Matematika',
    nilaiAkhir: 85,
    totalBenar: 17,
    totalSalah: 3,
    waktuDetik: 600,
    pelanggaranTab: 0,
    statusTiketFinal: 'TERKUNCI',
    ...overrides,
  };
}

test('normalizeStudentNameForDedup strips Manual WA tags, subject parentheticals, and phone suffixes', () => {
  assert.equal(
    normalizeStudentNameForDedup('MUHAMMAD AMMAR RAFI HISYAM (MANUAL WA)'),
    'MUHAMMAD AMMAR RAFI HISYAM'
  );
  assert.equal(
    normalizeStudentNameForDedup(
      'MICAEL ANDRIAN MATONDANG (BAHASA INDONESIA, IPA, BAHASA INGGRIS) - NO. WA: 6282221896446'
    ),
    'MICAEL ANDRIAN MATONDANG'
  );
  assert.equal(normalizeStudentNameForDedup('-'), '');
});

test('fuzzy name matcher catches 1-char typo (PUTRA vs PUTRI) while rejecting distinct siblings', () => {
  assert.equal(levenshteinDistance('PUTRA', 'PUTRI'), 1);
  assert.equal(
    areNamesFuzzyDuplicate('QIANA HUMAIRAH PUTRA MANDAR', 'QIANA HUMAIRAH PUTRI MANDAR'),
    true
  );
  assert.equal(
    areNamesFuzzyDuplicate('ARSYA HAFIDZ GUNAWAN', 'ALESYA HAFIDZAH GUNAWAN'),
    false
  );
  assert.equal(
    areNamesFuzzyDuplicate('ARJUNA ALTHAF PUTRA MANDAR', 'QIANA HUMAIRAH PUTRI MANDAR'),
    false
  );
});

test('deduplicateStudentsAndRemapResults merges 4-way duplicate, unions subjects, and remaps exam results', () => {
  const s1 = makeStudent({
    idSiswa: 'STU-164143-1',
    timestampDaftar: '2026-12-15T10:59:00+07:00',
    namaAnak: 'ANNAILA BALQIS SUKMANTA',
    namaWali: 'DJOSALIA NASEMA',
    noWa: '6285282500865',
    namaSekolah: 'SDN Sukadamai 3 bogor',
    kategoriKelas: 'KATEGORI A (PAUD/TK)',
    pilihanMapel: 'Bahasa Indonesia, Matematika, Bahasa Inggris',
    tokenAkses: 'OSN-P43NBQ',
  });
  const s2 = makeStudent({
    idSiswa: 'STU-038264-1',
    timestampDaftar: '2026-12-15T10:57:00+07:00',
    namaAnak: 'ANNAILA BALQIS SUKMANTA',
    namaWali: 'DJOSALIA NASEMA',
    noWa: '6285282500865',
    namaSekolah: 'SDN Sukadamai 3 bogor',
    kategoriKelas: 'KATEGORI A (PAUD/TK)',
    pilihanMapel: 'Bahasa Inggris',
    tokenAkses: 'OSN-8SFCXB',
  });
  const s3 = makeStudent({
    idSiswa: 'STU-618504-1',
    timestampDaftar: '2026-12-15T08:03:00+07:00',
    namaAnak: 'ANNAILA BALQIS SUKMANTA',
    namaWali: 'DJOSALIA NASEMA',
    noWa: '6285282500865',
    namaSekolah: 'Sdn sukadamai 3 bogor',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    pilihanMapel: 'Bahasa Indonesia',
    tokenAkses: 'OSN-BAYQ4C',
  });
  const s4 = makeStudent({
    idSiswa: 'STU-660757-1',
    timestampDaftar: '2026-12-13T17:11:00+07:00',
    namaAnak: 'ANNAILA BALQIS SUKMANTA',
    namaWali: 'DJOSALIA NASEMA',
    noWa: '6285282500865',
    namaSekolah: 'SDN SUKADAMAI 3 BOGOR',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    pilihanMapel: 'Bahasa Inggris',
    tokenAkses: 'OSN-T7AJBM',
  });

  const simResult = makeResult({
    idHasil: 'RES-ANN-1',
    tokenAkses: 'OSN-P43NBQ',
    namaAnak: 'ANNAILA BALQIS SUKMANTA',
    kategoriKelas: 'KATEGORI A (PAUD/TK)',
    jenisUjian: 'Simulasi Ujian',
    mataPelajaran: 'Bahasa Inggris',
    nilaiAkhir: 80,
    totalBenar: 16,
    totalSalah: 4,
  });

  const out = deduplicateStudentsAndRemapResults([s1, s2, s3, s4], [simResult]);
  assert.equal(out.students.length, 1);
  assert.equal(out.removedCount, 3);
  assert.equal(out.students[0].tokenAkses, 'OSN-T7AJBM');
  assert.equal(out.students[0].kategoriKelas, 'KATEGORI B (SD/MI)');
  assert.match(out.students[0].pilihanMapel, /Bahasa Inggris/i);
  assert.match(out.students[0].pilihanMapel, /Bahasa Indonesia/i);
  assert.match(out.students[0].pilihanMapel, /Matematika/i);
  assert.equal(out.tokenRemap['OSN-P43NBQ'], 'OSN-T7AJBM');
  assert.equal(out.results.length, 1);
  assert.equal(out.results[0].tokenAkses, 'OSN-T7AJBM');
  assert.equal(out.results[0].kategoriKelas, 'KATEGORI B (SD/MI)');
});

test('deduplicateStudentsAndRemapResults merges Manual WA duplicate into CBT Portal record and merges unnamed placeholder duplicate', () => {
  const cbtAmmar = makeStudent({
    idSiswa: 'STU-770342-1',
    namaAnak: 'MUHAMMAD AMMAR RAFI HISYAM',
    namaWali: 'HELMI RISA KURNIAWATI',
    emailWali: 'helmirisa478@gmail.com',
    noWa: '6285856107793',
    namaSekolah: 'UPT SD NEGERI 35 Gresik',
    pilihanMapel: 'Bahasa Indonesia',
    tokenAkses: 'OSN-XF2VAF',
    sumberDaftar: 'CBT_PORTAL',
  });
  const manwaAmmar = makeStudent({
    idSiswa: 'MANWA-003',
    namaAnak: 'MUHAMMAD AMMAR RAFI HISYAM (MANUAL WA)',
    namaWali: 'BUNDA/AYAH',
    emailWali: '-',
    noWa: '6285856107793',
    namaSekolah: 'UPT SD NEGERI 35 Gresik',
    pilihanMapel: 'Matematika, Bahasa Indonesia',
    tokenAkses: 'MANWA_6285856107793_C48C91',
    sumberDaftar: 'MANUAL',
  });
  const ammarRes = makeResult({
    idHasil: 'RES-AMM-1',
    tokenAkses: 'MANWA_6285856107793_C48C91',
    namaAnak: 'MUHAMMAD AMMAR RAFI HISYAM (MANUAL WA)',
    mataPelajaran: 'Bahasa Indonesia',
    nilaiAkhir: 75,
    totalBenar: 15,
    totalSalah: 5,
  });

  const cbtIbnu = makeStudent({
    idSiswa: 'STU-769842-1',
    namaAnak: 'MUHAMMAD IBNU KURNIAWAN',
    namaWali: 'ZULIA',
    noWa: '6285641090072',
    namaSekolah: "MI Ma'arif 1 gesing",
    pilihanMapel: 'Matematika',
    tokenAkses: 'OSN-9JDD2B',
  });
  const unnamedManwa = makeStudent({
    idSiswa: 'MANWA-PDF-001',
    namaAnak: '-',
    namaWali: 'Bunda/Ayah',
    emailWali: '-',
    noWa: '6285641090072',
    namaSekolah: "MI MA'ARIF 1 GESING",
    pilihanMapel: 'Matematika',
    tokenAkses: 'MANWA_6285641090072_DE9EB4',
    sumberDaftar: 'MANUAL',
  });

  const out = deduplicateStudentsAndRemapResults(
    [cbtAmmar, manwaAmmar, cbtIbnu, unnamedManwa],
    [ammarRes]
  );

  assert.equal(out.students.length, 2);
  assert.equal(out.removedCount, 2);

  const ammar = out.students.find((s) => s.tokenAkses === 'OSN-XF2VAF');
  assert.ok(ammar);
  assert.equal(ammar.namaWali, 'HELMI RISA KURNIAWATI');
  assert.match(ammar.pilihanMapel, /Matematika/i);
  assert.match(ammar.pilihanMapel, /Bahasa Indonesia/i);
  assert.equal(out.results[0].tokenAkses, 'OSN-XF2VAF');
  assert.equal(out.results[0].namaAnak, 'MUHAMMAD AMMAR RAFI HISYAM');

  const ibnu = out.students.find((s) => s.tokenAkses === 'OSN-9JDD2B');
  assert.ok(ibnu);
  assert.equal(ibnu.namaAnak, 'MUHAMMAD IBNU KURNIAWAN');
});

test('deduplicateStudentsAndRemapResults preserves all sibling groups sharing parent WA and email', () => {
  const siblings: Student[] = [
    makeStudent({
      idSiswa: 'STU-707842-1',
      namaAnak: 'ACHMADHU AL MURSHOFI',
      noWa: '62895327238581',
      namaSekolah: 'MI NURUL HUDA 1 MALANG',
      tokenAkses: 'OSN-YVAGVX',
    }),
    makeStudent({
      idSiswa: 'STU-707842-2',
      namaAnak: 'ADIBA SHAKILA AMARINI',
      noWa: '62895327238581',
      namaSekolah: 'MI NURUL HUDA 1 MALANG',
      tokenAkses: 'OSN-PZB5FC',
    }),
    makeStudent({
      idSiswa: 'STU-361730-1',
      namaAnak: 'ARSYA HAFIDZ GUNAWAN',
      noWa: '6289652487237',
      namaSekolah: 'TK Alif Lam Mim',
      tokenAkses: 'OSN-JPRKMH',
    }),
    makeStudent({
      idSiswa: 'STU-361730-2',
      namaAnak: 'ALESYA HAFIDZAH GUNAWAN',
      noWa: '6289652487237',
      namaSekolah: 'TK Alif Lam Mim',
      tokenAkses: 'OSN-929BN6',
    }),
    makeStudent({
      idSiswa: 'STU-067728-1',
      namaAnak: 'ARJUNA ALTHAF PUTRA MANDAR',
      noWa: '6282334133544',
      namaSekolah: 'SD ASSUNIYYAH KENCONG',
      tokenAkses: 'OSN-BSS2CX',
    }),
    makeStudent({
      idSiswa: 'STU-738204-1',
      namaAnak: 'QIANA HUMAIRAH PUTRI MANDAR',
      noWa: '6282334133544',
      namaSekolah: 'SD ASSUNNIYYAH KENCONG',
      tokenAkses: 'OSN-BXWR4Q',
    }),
  ];

  for (let i = 0; i < siblings.length; i += 1) {
    for (let j = i + 1; j < siblings.length; j += 1) {
      assert.equal(areSameParticipant(siblings[i], siblings[j]), false);
    }
  }

  const out = deduplicateStudentsAndRemapResults(siblings, []);
  assert.equal(out.students.length, 6);
  assert.equal(out.removedCount, 0);
});

test('applyEditableResultPatch updates all editable fields, supports clearing award, and validates ranges', () => {
  const base = makeResult({
    idHasil: 'RES-EDIT-1',
    tokenAkses: 'OSN-H87CVY',
    namaAnak: 'DEVAN LUTHFI ALVARO',
    namaSekolah: 'SD Labschool UPI CIBIRU',
    kota: 'KOTA BANDUNG',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisUjian: 'Babak Penyisihan',
    mataPelajaran: 'Matematika',
    nilaiAkhir: 80,
    totalBenar: 16,
    totalSalah: 4,
    waktuDetik: 750,
    pelanggaranTab: 0,
    predikatJuaraAdmin: 'JUARA 2',
    statusTiketFinal: 'TERKUNCI',
  });

  // Full valid patch
  const okRes = applyEditableResultPatch(base, {
    namaAnak: 'DEVAN LUTHFI ALVARO UPDATED',
    namaSekolah: 'SD LABSCHOOL UPI CIBIRU BANDUNG',
    kota: 'BANDUNG',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisUjian: 'Babak Final',
    mataPelajaran: 'IPA',
    nilaiAkhir: 95,
    totalBenar: 19,
    totalSalah: 1,
    waktuDetik: 540,
    pelanggaranTab: 1,
    predikatJuaraAdmin: 'JUARA 1',
    statusTiketFinal: 'AKTIF_LUNAS',
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.updated.namaAnak, 'DEVAN LUTHFI ALVARO UPDATED');
    assert.equal(okRes.updated.jenisUjian, 'Babak Final');
    assert.equal(okRes.updated.mataPelajaran, 'IPA');
    assert.equal(okRes.updated.nilaiAkhir, 95);
    assert.equal(okRes.updated.totalBenar, 19);
    assert.equal(okRes.updated.totalSalah, 1);
    assert.equal(okRes.updated.waktuDetik, 540);
    assert.equal(okRes.updated.pelanggaranTab, 1);
    assert.equal(okRes.updated.predikatJuaraAdmin, 'JUARA 1');
    assert.equal(okRes.updated.statusTiketFinal, 'AKTIF_LUNAS');
    assert.equal(okRes.studentPatch.statusTiketFinal, 'AKTIF_LUNAS');
    assert.equal(okRes.studentPatch.mataPelajaranForTicket, 'IPA');
  }

  // Clearing predikatJuaraAdmin to empty string
  const clearAward = applyEditableResultPatch(base, { predikatJuaraAdmin: '' });
  assert.equal(clearAward.ok, true);
  if (clearAward.ok) {
    assert.equal(clearAward.updated.predikatJuaraAdmin, '');
    assert.equal(clearAward.studentPatch.predikatJuaraAdmin, '');
  }

  // Validation rejections
  assert.equal(applyEditableResultPatch(base, { nilaiAkhir: 105 }).ok, false);
  assert.equal(applyEditableResultPatch(base, { nilaiAkhir: -1 }).ok, false);
  assert.equal(applyEditableResultPatch(base, { totalBenar: 21 }).ok, false);
  assert.equal(applyEditableResultPatch(base, { totalSalah: -2 }).ok, false);
  assert.equal(applyEditableResultPatch(base, { waktuDetik: -10 }).ok, false);
  assert.equal(applyEditableResultPatch(base, { pelanggaranTab: -1 }).ok, false);
  assert.equal(applyEditableResultPatch(base, { namaAnak: '   ' }).ok, false);
  assert.equal(applyEditableResultPatch(base, { namaSekolah: '' }).ok, false);
  assert.equal(applyEditableResultPatch(base, { statusTiketFinal: 'INVALID' }).ok, false);
});
