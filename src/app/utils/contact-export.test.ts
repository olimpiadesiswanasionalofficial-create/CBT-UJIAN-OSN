import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildContactNumbersTxtExport,
  filterStudentsByExamStage,
  formatPhoneWithCountryCode,
} from './contact-export';

test('formatPhoneWithCountryCode normalizes local 08, 628, spaces, and international numbers cleanly', () => {
  assert.equal(formatPhoneWithCountryCode('085607746508'), '+6285607746508');
  assert.equal(formatPhoneWithCountryCode('6285720881111'), '+6285720881111');
  assert.equal(formatPhoneWithCountryCode('+62 812-3456-7890'), '+6281234567890');
  assert.equal(formatPhoneWithCountryCode('81234567890'), '+6281234567890');
  assert.equal(formatPhoneWithCountryCode('+60123456789'), '+60123456789');
  assert.equal(formatPhoneWithCountryCode('123'), '');
  assert.equal(formatPhoneWithCountryCode(''), '');
});

test('filterStudentsByExamStage accurately filters ALL, specific stages, ANY_EXAM, and NOT_YET', () => {
  const students = [
    { idSiswa: 'STU-1', tokenAkses: 'OSN-A1', namaAnak: 'AHMAD', noWa: '085607746508' },
    { idSiswa: 'STU-2', tokenAkses: 'OSN-B2', namaAnak: 'BUNGA', noWa: '6285720881111' },
    { idSiswa: 'STU-3', tokenAkses: 'OSN-C3', namaAnak: 'CAHYA', noWa: '+62 813-9999-0000' },
    { idSiswa: 'STU-4', tokenAkses: 'OSN-D4', namaAnak: 'DINDA', noWa: '081900001111' },
    { idSiswa: 'SISWA-999', tokenAkses: 'OSN-26XXXX', namaAnak: 'FIKTIF', noWa: '6285211112222', isFictitious: true },
  ];

  const results = [
    { tokenAkses: 'OSN-A1', namaAnak: 'AHMAD', jenisUjian: 'Simulasi Ujian' },
    { tokenAkses: 'OSN-A1', namaAnak: 'AHMAD', jenisUjian: 'Babak Penyisihan' },
    { tokenAkses: 'OSN-B2', namaAnak: 'BUNGA', jenisUjian: 'Babak Penyisihan' },
    { tokenAkses: 'OSN-B2', namaAnak: 'BUNGA', jenisUjian: 'Babak Final' },
    { tokenAkses: 'OSN-C3', namaAnak: 'CAHYA', jenisUjian: 'Simulasi Ujian' },
  ];

  assert.equal(filterStudentsByExamStage(students, results, 'ALL').length, 5);
  assert.equal(filterStudentsByExamStage(students, results, 'ALL', { includeFictitious: false }).length, 4);

  const simulasi = filterStudentsByExamStage(students, results, 'Simulasi Ujian');
  assert.deepEqual(simulasi.map(s => s.idSiswa), ['STU-1', 'STU-3']);

  const penyisihan = filterStudentsByExamStage(students, results, 'Babak Penyisihan');
  assert.deepEqual(penyisihan.map(s => s.idSiswa), ['STU-1', 'STU-2']);

  const final = filterStudentsByExamStage(students, results, 'Babak Final');
  assert.deepEqual(final.map(s => s.idSiswa), ['STU-2']);

  const anyExam = filterStudentsByExamStage(students, results, 'ANY_EXAM');
  assert.deepEqual(anyExam.map(s => s.idSiswa), ['STU-1', 'STU-2', 'STU-3']);

  const notYet = filterStudentsByExamStage(students, results, 'NOT_YET', { includeFictitious: false });
  assert.deepEqual(notYet.map(s => s.idSiswa), ['STU-4']);
});

test('buildContactNumbersTxtExport produces exact comma-separated +countryCode string without spaces and deduplicates', () => {
  const students = [
    { idSiswa: 'STU-1', tokenAkses: 'OSN-A1', namaAnak: 'AHMAD', noWa: '085607746508' },
    { idSiswa: 'STU-2', tokenAkses: 'OSN-B2', namaAnak: 'ADIK AHMAD', noWa: '6285607746508' },
    { idSiswa: 'STU-3', tokenAkses: 'OSN-C3', namaAnak: 'BUNGA', noWa: '085720881111' },
  ];
  const results = [
    { tokenAkses: 'OSN-A1', jenisUjian: 'Babak Penyisihan' },
    { tokenAkses: 'OSN-C3', jenisUjian: 'Babak Penyisihan' },
  ];

  const allOut = buildContactNumbersTxtExport(students, results, 'ALL');
  assert.equal(allOut.matchedStudentsCount, 3);
  assert.equal(allOut.uniquePhoneCount, 2);
  assert.equal(allOut.txtContent, '+6285607746508,+6285720881111');

  const stageOut = buildContactNumbersTxtExport(students, results, 'Babak Penyisihan');
  assert.equal(stageOut.txtContent, '+6285607746508,+6285720881111');
});
