import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFictitiousOutcomePlan,
  findStudentByNameAndPhone,
  normalizeIndonesianPhone,
} from './student-login-and-fictitious-utils';

test('normalizeIndonesianPhone normalizes 62, +62, 08, and formatted numbers equivalently', () => {
  assert.equal(normalizeIndonesianPhone('6281234567801'), '081234567801');
  assert.equal(normalizeIndonesianPhone('+62 812-3456-7801'), '081234567801');
  assert.equal(normalizeIndonesianPhone('081234567801'), '081234567801');
  assert.equal(normalizeIndonesianPhone('81234567801'), '081234567801');
  assert.equal(normalizeIndonesianPhone(''), '');
});

test('findStudentByNameAndPhone matches student case-insensitively by name and normalized phone', () => {
  const students = [
    { idSiswa: 'STU-1', namaAnak: 'AHMAD FAUZAN', noWa: '6281234567801', tokenAkses: 'OSN-2026A1' },
    { idSiswa: 'STU-2', namaAnak: 'BUNGA CITRA LESTARI', noWa: '081234567802', tokenAkses: 'OSN-2026B2' },
  ];

  const matchWith08 = findStudentByNameAndPhone(students, 'ahmad fauzan', '081234567801');
  assert.equal(matchWith08?.idSiswa, 'STU-1');

  const matchWithPlus62 = findStudentByNameAndPhone(students, 'BUNGA CITRA LESTARI', '+62 812-3456-7802');
  assert.equal(matchWithPlus62?.idSiswa, 'STU-2');

  assert.equal(findStudentByNameAndPhone(students, 'AHMAD FAUZAN', '081299999999'), undefined);
  assert.equal(findStudentByNameAndPhone(students, 'AHMAD FAUZAN', ''), undefined);
  assert.equal(findStudentByNameAndPhone(students, '', '081234567801'), undefined);
});

test('buildFictitiousOutcomePlan marks exact 30% as failing (gagal lolos)', () => {
  const plan100 = buildFictitiousOutcomePlan(100);
  assert.equal(plan100.length, 100);
  assert.equal(plan100.filter(Boolean).length, 30);
  assert.equal(plan100.filter((x) => !x).length, 70);

  const plan200 = buildFictitiousOutcomePlan(200);
  assert.equal(plan200.length, 200);
  assert.equal(plan200.filter(Boolean).length, 60);
  assert.equal(plan200.filter((x) => !x).length, 140);

  const plan10 = buildFictitiousOutcomePlan(10);
  assert.equal(plan10.filter(Boolean).length, 3);
});
