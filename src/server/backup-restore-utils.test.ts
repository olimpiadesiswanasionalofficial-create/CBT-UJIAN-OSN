import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKUP_APP_ID,
  BACKUP_SCHEMA_VERSION,
  buildFullBackupPayload,
  parseAndValidateBackupPayload,
} from './backup-restore-utils';

test('buildFullBackupPayload exports complete dataset and redacts sensitive secrets', () => {
  const payload = buildFullBackupPayload({
    config: {
      REKENING_BANK: 'BCA 555-512-4926 A/N ATMA',
      GEMINI_API_KEY: 'AIza-secret-should-not-leak',
      BATAS_KUOTA_UJIAN: 2,
    },
    questions: [{ idSoal: 'Q-1', teksSoal: '2 + 2 = ?' }],
    students: [
      {
        idSiswa: 'STU-1',
        namaAnak: 'AISYAH NADIA PUTRI',
        pilihanMapel: 'Bahasa Indonesia, Matematika',
        kuotaPerMapel: { 'Bahasa Indonesia': 1, Matematika: 0 },
        tiketFinalPerMapel: { 'Bahasa Indonesia': 'AKTIF_LUNAS', Matematika: 'TERKUNCI' },
        statusTiketFinal: 'AKTIF_LUNAS',
        nisn: '0123456789',
      },
    ],
    results: [{ idHasil: 'RES-1', namaAnak: 'AISYAH NADIA PUTRI', nilaiAkhir: 95 }],
    deletedStudentKeys: ['tok:OLD-1'],
    externalInfoItems: [{ id: 'info-1', title: 'Pengumuman' }],
    externalSyncSettings: {
      enabled: true,
      syncToken: 'secret-sync-token',
      puspresnas: { enabled: true, webhookToken: 'secret-hook' },
    },
  });

  assert.equal(payload.app, BACKUP_APP_ID);
  assert.equal(payload.schemaVersion, BACKUP_SCHEMA_VERSION);
  assert.equal(payload.totalQuestions, 1);
  assert.equal(payload.totalStudents, 1);
  assert.equal(payload.totalResults, 1);
  assert.equal(payload.config['GEMINI_API_KEY'], '');
  assert.equal(payload.externalSyncSettings?.['syncToken'], '');
  assert.equal(payload.externalSyncSettings?.['puspresnas']?.['webhookToken'], '');
});

test('parseAndValidateBackupPayload round-trips exported JSON and wrapped { backup } format cleanly', () => {
  const exported = buildFullBackupPayload({
    config: { REKENING_BANK: 'BCA 555-512-4926 A/N ATMA' },
    questions: [{ idSoal: 'Q-1', teksSoal: 'Soal 1' }],
    students: [
      {
        idSiswa: 'STU-1',
        namaAnak: 'AISYAH NADIA PUTRI',
        pilihanMapel: 'Bahasa Indonesia, Matematika',
        kuotaPerMapel: { 'Bahasa Indonesia': 2, Matematika: 1 },
        tiketFinalPerMapel: { 'Bahasa Indonesia': 'AKTIF_LUNAS', Matematika: 'TERKUNCI' },
        nisn: '0011223344',
      },
    ],
    results: [],
    deletedStudentKeys: ['id:OLD-2'],
  });

  // 1) Raw JSON string (top-level format)
  const resTop = parseAndValidateBackupPayload(JSON.stringify(exported, null, 2));
  assert.equal(resTop.ok, true);
  if (resTop.ok) {
    assert.equal(resTop.summary.totalQuestions, 1);
    assert.equal(resTop.summary.totalStudents, 1);
    assert.equal(resTop.summary.totalResults, 0);
    assert.equal(resTop.normalized.students?.[0].kuotaPerMapel['Bahasa Indonesia'], 2);
    assert.equal(resTop.normalized.students?.[0].kuotaPerMapel['Matematika'], 1);
    assert.equal(resTop.normalized.students?.[0].tiketFinalPerMapel['Bahasa Indonesia'], 'AKTIF_LUNAS');
    assert.equal(resTop.normalized.students?.[0].tiketFinalPerMapel['Matematika'], 'TERKUNCI');
    assert.equal(resTop.normalized.students?.[0].nisn, '0011223344');
    assert.deepEqual(resTop.normalized.deletedStudentKeys, ['id:OLD-2']);
  }

  // 2) Wrapped { status: 'success', backup: exported } format
  const resWrapped = parseAndValidateBackupPayload({ status: 'success', backup: exported });
  assert.equal(resWrapped.ok, true);
  if (resWrapped.ok) {
    assert.equal(resWrapped.summary.totalStudents, 1);
    assert.equal(resWrapped.summary.totalQuestions, 1);
  }
});

test('parseAndValidateBackupPayload rejects corrupt "undefined" file with clear diagnostic error', () => {
  const res = parseAndValidateBackupPayload('undefined');
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.code, 'CORRUPT_UNDEFINED');
    assert.match(res.message, /undefined/i);
  }

  const resEmpty = parseAndValidateBackupPayload('   ');
  assert.equal(resEmpty.ok, false);
  if (!resEmpty.ok) {
    assert.equal(resEmpty.code, 'CORRUPT_UNDEFINED');
  }
});

test('parseAndValidateBackupPayload allows intentional empty student/result arrays and normalizes legacy students', () => {
  const res = parseAndValidateBackupPayload({
    config: { DURASI_UJIAN_MENIT: 25 },
    students: [
      {
        idSiswa: 'LEG-1',
        tokenAkses: 'OSN-LEG1',
        namaAnak: 'BUDI SANTOSO',
        pilihanMapel: 'Matematika, IPA',
        kuotaTerpakai: 1,
        statusTiketFinal: 'AKTIF_LUNAS',
      },
      {
        idSiswa: 'LEG-2',
        tokenAkses: 'OSN-LEG2',
        namaAnak: 'SITI AMINAH',
        pilihanMapel: 'Matematika',
        kuotaTerpakai: 2,
        statusTiketFinal: 'TERKUNCI',
      },
    ],
    results: [
      {
        idHasil: 'R-1',
        tokenAkses: 'OSN-LEG1',
        namaAnak: 'BUDI SANTOSO',
        jenisUjian: 'Babak Penyisihan',
        mataPelajaran: 'Matematika',
        nilaiAkhir: 90,
      },
    ],
    questions: [],
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.summary.hasStudents, true);
    assert.equal(res.summary.hasResults, true);
    assert.equal(res.normalized.results?.length, 1);
    assert.equal(res.normalized.students?.[0].kuotaPerMapel['Matematika'], 1);
    assert.equal(res.normalized.students?.[0].kuotaPerMapel['IPA'], 0);
    assert.equal(res.normalized.students?.[0].tiketFinalPerMapel['Matematika'], 'AKTIF_LUNAS');
    assert.equal(res.normalized.students?.[0].tiketFinalPerMapel['IPA'], 'AKTIF_LUNAS');
    assert.equal(res.normalized.students?.[1].kuotaPerMapel['Matematika'], 2);
    assert.equal(res.normalized.students?.[1].tiketFinalPerMapel['Matematika'], 'TERKUNCI');
  }

  // Also allow intentionally restoring 0 students
  const resEmptyStudents = parseAndValidateBackupPayload({
    students: [],
    results: [],
  });
  assert.equal(resEmptyStudents.ok, true);
  if (resEmptyStudents.ok) {
    assert.equal(resEmptyStudents.summary.hasStudents, true);
    assert.equal(resEmptyStudents.normalized.students?.length, 0);
  }
});

test('parseAndValidateBackupPayload strips dangerous prototype pollution keys and rejects invalid structures', () => {
  const rawJson = '{"students":[{"idSiswa":"S1","namaAnak":"Test","__proto__":{"polluted":true}}],"results":[]}';
  const res = parseAndValidateBackupPayload(rawJson);
  assert.equal(res.ok, true);
  if (res.ok) {
    const stu = res.normalized.students?.[0];
    assert.equal(Object.prototype.hasOwnProperty.call(stu, '__proto__'), false);
    assert.equal((({} as any).polluted), undefined);
  }

  const badObj = parseAndValidateBackupPayload({ hello: 'world' });
  assert.equal(badObj.ok, false);
  if (!badObj.ok) {
    assert.equal(badObj.code, 'INVALID_STRUCTURE');
  }

  const badStudents = parseAndValidateBackupPayload({ students: 'not-an-array' });
  assert.equal(badStudents.ok, false);
  if (!badStudents.ok) {
    assert.equal(badStudents.code, 'INVALID_SECTION');
  }
});

test('parseAndValidateBackupPayload strips UTF-8 BOM, unwraps nested envelopes with metadata propagation, and round-trips wipedAt', () => {
  const exported = buildFullBackupPayload({
    config: { REKENING_BANK: 'BCA 555-512-4926 A/N ATMA' },
    questions: [{ idSoal: 'Q-BOM-1', teksSoal: 'Soal BOM' }],
    students: [],
    results: [],
    wipedAt: '2026-12-18T10:00:00.000Z',
    timestamp: '2026-12-18T10:05:00.000Z',
  });
  assert.equal(exported.wipedAt, '2026-12-18T10:00:00.000Z');

  // Leading UTF-8 BOM
  const bomString = `\uFEFF${JSON.stringify(exported)}`;
  const resBom = parseAndValidateBackupPayload(bomString);
  assert.equal(resBom.ok, true);
  if (resBom.ok) {
    assert.equal(resBom.summary.totalQuestions, 1);
    assert.equal(resBom.normalized.wipedAt, '2026-12-18T10:00:00.000Z');
  }

  // Multi-layer envelope: { status, data: { backup } } with outer metadata propagated down
  const resNested = parseAndValidateBackupPayload({
    status: 'success',
    officialBankVersion: 'atma-outer-v9',
    deletedStudentKeys: ['tok:OUTER-1'],
    wipedAt: null,
    data: {
      studentRosterVersion: 'roster-mid-v4',
      backup: {
        questions: [{ idSoal: 'Q-NEST-1', teksSoal: 'Nested Soal' }],
        students: [],
        results: [],
      },
    },
  });
  assert.equal(resNested.ok, true);
  if (resNested.ok) {
    assert.equal(resNested.summary.totalQuestions, 1);
    assert.equal(resNested.normalized.officialBankVersion, 'atma-outer-v9');
    assert.equal(resNested.normalized.studentRosterVersion, 'roster-mid-v4');
    assert.deepEqual(resNested.normalized.deletedStudentKeys, ['tok:OUTER-1']);
    assert.equal(resNested.normalized.wipedAt, null);
  }
});

