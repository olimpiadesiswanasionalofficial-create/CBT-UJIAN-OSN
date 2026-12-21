import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFictitiousOutcomePlan,
  findStudentByNameAndPhone,
  generateUniqueFictitiousBatch,
  isFictitiousResultRecord,
  isFictitiousStudentRecord,
  normalizeIndonesianPhone,
  removeFictitiousRecordsOnly,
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

  const plan300 = buildFictitiousOutcomePlan(300);
  assert.equal(plan300.length, 300);
  assert.equal(plan300.filter(Boolean).length, 90);
  assert.equal(plan300.filter((x) => !x).length, 210);

  const plan10 = buildFictitiousOutcomePlan(10);
  assert.equal(plan10.filter(Boolean).length, 3);
});

test('generateUniqueFictitiousBatch generates +300 unique records across multiple batches without duplicates', () => {
  const realStudent = {
    idSiswa: 'STU-0001',
    namaAnak: 'AHMAD FAUZAN',
    tokenAkses: 'OSN-2026A1',
    noWa: '6281234567801',
    emailWali: 'fauzan.wali@example.com',
  };
  const realResult = {
    idHasil: 'RES-REAL-1',
    tokenAkses: 'OSN-2026A1',
    namaAnak: 'AHMAD FAUZAN',
    noWa: '6281234567801',
  };

  // Batch 1: 300 fictitious
  const batch1 = generateUniqueFictitiousBatch({
    count: 300,
    existingStudents: [realStudent],
    existingResults: [realResult],
    existingResultCount: 1,
  });

  assert.equal(batch1.students.length, 300);
  assert.equal(batch1.results.length, 300);
  assert.equal(batch1.failCount, 90);
  assert.equal(batch1.passCount, 210);
  assert.ok(batch1.students.every((s) => s.isFictitious === true && s.idSiswa.startsWith('SISWA-')));
  assert.ok(batch1.results.every((r) => r.isFictitious === true));

  // Batch 2: another +300 fictitious on top of batch1
  const allStudentsAfter1 = [realStudent, ...batch1.students];
  const allResultsAfter1 = [realResult, ...batch1.results];
  const batch2 = generateUniqueFictitiousBatch({
    count: 300,
    existingStudents: allStudentsAfter1,
    existingResults: allResultsAfter1,
    existingResultCount: allResultsAfter1.length,
  });

  assert.equal(batch2.students.length, 300);
  assert.equal(batch2.results.length, 300);

  // Batch 3: another +200 fictitious
  const allStudentsAfter2 = [...allStudentsAfter1, ...batch2.students];
  const allResultsAfter2 = [...allResultsAfter1, ...batch2.results];
  const batch3 = generateUniqueFictitiousBatch({
    count: 200,
    existingStudents: allStudentsAfter2,
    existingResults: allResultsAfter2,
    existingResultCount: allResultsAfter2.length,
  });

  const combinedFictitious = [...batch1.students, ...batch2.students, ...batch3.students];
  const combinedResults = [...batch1.results, ...batch2.results, ...batch3.results];
  assert.equal(combinedFictitious.length, 800);

  const uniqueNames = new Set(combinedFictitious.map((s) => s.namaAnak));
  const uniqueTokens = new Set(combinedFictitious.map((s) => s.tokenAkses));
  const uniquePhones = new Set(combinedFictitious.map((s) => normalizeIndonesianPhone(s.noWa)));
  const uniqueEmails = new Set(combinedFictitious.map((s) => s.emailWali.toLowerCase()));
  const uniqueStudentIds = new Set(combinedFictitious.map((s) => s.idSiswa));
  const uniqueResultIds = new Set(combinedResults.map((r) => r.idHasil));

  assert.equal(uniqueNames.size, 800);
  assert.equal(uniqueTokens.size, 800);
  assert.equal(uniquePhones.size, 800);
  assert.equal(uniqueEmails.size, 800);
  assert.equal(uniqueStudentIds.size, 800);
  assert.equal(uniqueResultIds.size, 800);

  // Must not collide with real student either
  assert.equal(uniqueNames.has('AHMAD FAUZAN'), false);
  assert.equal(uniqueTokens.has('OSN-2026A1'), false);
  assert.equal(uniquePhones.has('081234567801'), false);
});

test('removeFictitiousRecordsOnly deletes legacy SISWA-* and isFictitious records while keeping real students/results intact', () => {
  const realStu = { idSiswa: 'STU-0001', tokenAkses: 'OSN-2026A1', namaAnak: 'AHMAD FAUZAN' };
  const realSch = { idSiswa: 'SCH-06646-1', tokenAkses: 'OSN-SCHVUJV', namaAnak: 'RAFI AHMAD' };
  const realBot = { idSiswa: 'BOT-999', tokenAkses: 'OSN-BOT1', namaAnak: 'CITRA BOT' };
  const legacyFicStu = { idSiswa: 'SISWA-44300001', tokenAkses: 'OSN-26LEGACY', namaAnak: 'FIKTIF LAMA' };
  const taggedFicStu = { idSiswa: 'CUSTOM-FIC-1', tokenAkses: 'OSN-26TAG1', namaAnak: 'FIKTIF BARU', isFictitious: true };

  const realRes = { idHasil: 'RES-1', tokenAkses: 'OSN-2026A1', rowIndex: 2 };
  const legacyFicRes = { idHasil: 'RES-2', tokenAkses: 'OSN-26LEGACY', rowIndex: 3 };
  const taggedFicRes = { idHasil: 'RES-3', tokenAkses: 'OSN-26TAG1', rowIndex: 4, isFictitious: true };
  const orphanTaggedRes = { idHasil: 'RES-4', tokenAkses: 'OSN-ORPHAN', rowIndex: 5, isFictitious: true };

  assert.equal(isFictitiousStudentRecord(realStu), false);
  assert.equal(isFictitiousStudentRecord(realSch), false);
  assert.equal(isFictitiousStudentRecord(realBot), false);
  assert.equal(isFictitiousStudentRecord(legacyFicStu), true);
  assert.equal(isFictitiousStudentRecord(taggedFicStu), true);
  assert.equal(isFictitiousResultRecord(realRes, new Set(['OSN-26LEGACY'])), false);
  assert.equal(isFictitiousResultRecord(legacyFicRes, new Set(['OSN-26LEGACY'])), true);

  const cleaned = removeFictitiousRecordsOnly(
    [realStu, legacyFicStu, realSch, taggedFicStu, realBot],
    [realRes, legacyFicRes, taggedFicRes, orphanTaggedRes]
  );

  assert.equal(cleaned.deletedStudentsCount, 2);
  assert.equal(cleaned.deletedResultsCount, 3);
  assert.deepEqual(cleaned.students.map((s) => s.idSiswa), ['STU-0001', 'SCH-06646-1', 'BOT-999']);
  assert.deepEqual(cleaned.results.map((r) => r.idHasil), ['RES-1']);
});

test('generateUniqueFictitiousBatch aligns mapel, quota/ticket maps, chronological ISO timestamps, duration bounds, and 20-question B/S/score math', () => {
  const fixedNow = Date.parse('2026-12-20T05:00:00.000Z');
  const batch = generateUniqueFictitiousBatch({
    count: 100,
    existingStudents: [],
    existingResults: [],
    now: fixedNow,
    durasiUjianMenit: 20,
    batasKuota: 2,
  });

  const stuByToken = new Map(batch.students.map((s) => [s.tokenAkses, s]));
  assert.equal(batch.students.length, 100);
  assert.equal(batch.results.length, 100);
  assert.equal(batch.failCount, 30);
  assert.equal(batch.passCount, 70);

  for (const r of batch.results) {
    const stu = stuByToken.get(r.tokenAkses);
    assert.ok(stu, `Result ${r.idHasil} must have matching student`);

    // 1. Registered mapel matches exam result mapel 1:1
    assert.equal(stu.pilihanMapel, r.mataPelajaran);
    assert.ok(Object.prototype.hasOwnProperty.call(stu.kuotaPerMapel, r.mataPelajaran));
    assert.ok(Object.prototype.hasOwnProperty.call(stu.tiketFinalPerMapel, r.mataPelajaran));
    assert.equal(stu.tiketFinalPerMapel[r.mataPelajaran], r.statusTiketFinal);
    assert.equal(stu.statusTiketFinal, r.statusTiketFinal);

    // Quota rules: Simulasi=0, Penyisihan=1, Final=2
    const expectedQuota = r.jenisUjian === 'Simulasi Ujian' ? 0 : r.jenisUjian === 'Babak Final' ? 2 : 1;
    assert.equal(stu.kuotaTerpakai, expectedQuota);
    assert.equal(stu.kuotaPerMapel[r.mataPelajaran], expectedQuota);

    // 2. Chronological UTC ISO timestamps ending in Z, never in the future, duration within 20 min (1200s)
    assert.match(stu.timestampDaftar, /Z$/);
    assert.equal(stu.registeredAt, stu.timestampDaftar);
    assert.equal(stu.waktuDaftar, stu.timestampDaftar);
    assert.match(r.timestamp, /Z$/);

    const regMs = Date.parse(stu.timestampDaftar);
    const examFinishMs = Date.parse(r.timestamp);
    assert.ok(r.waktuDetik > 0 && r.waktuDetik <= 1200, `Duration out of bounds: ${r.waktuDetik}`);
    const examStartMs = examFinishMs - r.waktuDetik * 1000;
    assert.ok(examFinishMs <= fixedNow, 'Exam finish timestamp must not be in the future');
    assert.ok(regMs < examStartMs, 'Registration must strictly precede exam start');

    // 3. Exact 20-question B/S/score math
    assert.ok(r.totalBenar >= 0 && r.totalBenar <= 20);
    assert.ok(r.totalSalah >= 0 && r.totalSalah <= 20);
    assert.equal(r.totalBenar + r.totalSalah, 20);
    assert.equal(r.nilaiAkhir, Math.round((r.totalBenar / 20) * 100));
  }
});

