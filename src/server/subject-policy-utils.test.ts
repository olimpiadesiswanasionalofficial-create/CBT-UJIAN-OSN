import test from 'node:test';
import assert from 'node:assert/strict';
import type { Student } from './cbt-storage';
import {
  applyFinalTicketStatusForSubject,
  canonicalizeSubjectKey,
  getFinalTicketMapForStudent,
  getFinalTicketStatusForSubject,
  getPaidFinalSubjects,
  getUsedQuotaForSubject,
  incrementQuotaForSubject,
  parseStudentSubjects,
  resetQuotaForStudent,
} from './subject-policy-utils';

function makeMultiSubjectStudent(overrides: Partial<Student> = {}): Student {
  return {
    idSiswa: 'STU-999001',
    timestampDaftar: '2026-04-10T08:00:00.000Z',
    emailWali: 'wali@example.com',
    namaWali: 'IBU SARI',
    noWa: '6281234500001',
    namaAnak: 'RAFAEL ADITYA',
    namaSekolah: 'SDN MENTENG 01',
    alamat: 'Jl. Menteng No. 1',
    kota: 'JAKARTA',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    pilihanMapel: 'Matematika, IPA, Bahasa Inggris',
    tokenAkses: 'OSN-M99001',
    kuotaTerpakai: 0,
    batasKuota: 2,
    statusTiketFinal: 'TERKUNCI',
    ...overrides,
  };
}

test('canonicalizeSubjectKey and parseStudentSubjects normalize subject variants cleanly', () => {
  assert.equal(canonicalizeSubjectKey('matematika'), 'Matematika');
  assert.equal(canonicalizeSubjectKey('IPA / Sains'), 'IPA');
  assert.equal(canonicalizeSubjectKey('B. Indo'), 'Bahasa Indonesia');
  assert.equal(canonicalizeSubjectKey('english'), 'Bahasa Inggris');
  assert.deepEqual(parseStudentSubjects('Matematika, IPA, matematika; Bahasa Inggris'), [
    'Matematika',
    'IPA',
    'Bahasa Inggris',
  ]);
});

test('Quota 2x is strictly isolated per student per subject', () => {
  let stu = makeMultiSubjectStudent();
  assert.equal(getUsedQuotaForSubject(stu, 'Matematika'), 0);
  assert.equal(getUsedQuotaForSubject(stu, 'IPA'), 0);

  // Use 2/2 quota for Matematika
  stu = incrementQuotaForSubject(stu, 'Matematika');
  stu = incrementQuotaForSubject(stu, 'Matematika');
  assert.equal(getUsedQuotaForSubject(stu, 'Matematika'), 2);
  assert.equal(getUsedQuotaForSubject(stu, 'IPA'), 0);
  assert.equal(getUsedQuotaForSubject(stu, 'Bahasa Inggris'), 0);

  // Use 1/2 quota for IPA
  stu = incrementQuotaForSubject(stu, 'IPA');
  assert.equal(getUsedQuotaForSubject(stu, 'Matematika'), 2);
  assert.equal(getUsedQuotaForSubject(stu, 'IPA'), 1);

  // Reset single subject Matematika keeps IPA intact
  const resetMatOnly = resetQuotaForStudent(stu, 'Matematika');
  assert.equal(getUsedQuotaForSubject(resetMatOnly, 'Matematika'), 0);
  assert.equal(getUsedQuotaForSubject(resetMatOnly, 'IPA'), 1);

  // Reset all subjects clears every subject to 0
  const resetAll = resetQuotaForStudent(stu);
  assert.equal(getUsedQuotaForSubject(resetAll, 'Matematika'), 0);
  assert.equal(getUsedQuotaForSubject(resetAll, 'IPA'), 0);
  assert.equal(resetAll.kuotaTerpakai, 0);
});

test('Final Ticket Rp 99.000 closing status is tracked independently per student per subject', () => {
  let stu = makeMultiSubjectStudent();
  assert.equal(getFinalTicketStatusForSubject(stu, 'Matematika'), 'TERKUNCI');
  assert.equal(getFinalTicketStatusForSubject(stu, 'IPA'), 'TERKUNCI');
  assert.deepEqual(getPaidFinalSubjects(stu), []);

  // Unlock ONLY Matematika (Rp 99.000 for 1 student x 1 subject)
  stu = applyFinalTicketStatusForSubject(stu, 'AKTIF_LUNAS', 'Matematika');
  assert.equal(getFinalTicketStatusForSubject(stu, 'Matematika'), 'AKTIF_LUNAS');
  assert.equal(getFinalTicketStatusForSubject(stu, 'IPA'), 'TERKUNCI');
  assert.equal(getFinalTicketStatusForSubject(stu, 'Bahasa Inggris'), 'TERKUNCI');
  assert.equal(stu.statusTiketFinal, 'AKTIF_LUNAS');
  assert.deepEqual(getPaidFinalSubjects(stu), ['Matematika']);

  // Also unlock IPA (second Rp 99.000)
  stu = applyFinalTicketStatusForSubject(stu, 'AKTIF_LUNAS', 'IPA');
  assert.deepEqual(getPaidFinalSubjects(stu), ['Matematika', 'IPA']);
  assert.equal(getFinalTicketStatusForSubject(stu, 'Bahasa Inggris'), 'TERKUNCI');

  // Locking Matematika keeps IPA unlocked and aggregate status AKTIF_LUNAS
  stu = applyFinalTicketStatusForSubject(stu, 'TERKUNCI', 'Matematika');
  assert.equal(getFinalTicketStatusForSubject(stu, 'Matematika'), 'TERKUNCI');
  assert.equal(getFinalTicketStatusForSubject(stu, 'IPA'), 'AKTIF_LUNAS');
  assert.equal(stu.statusTiketFinal, 'AKTIF_LUNAS');

  // Locking IPA as well sets aggregate status back to TERKUNCI
  stu = applyFinalTicketStatusForSubject(stu, 'TERKUNCI', 'IPA');
  assert.equal(stu.statusTiketFinal, 'TERKUNCI');
  assert.deepEqual(getPaidFinalSubjects(stu), []);

  // Legacy student without tiketFinalPerMapel inherits aggregate status cleanly
  const legacyPaid = makeMultiSubjectStudent({ statusTiketFinal: 'AKTIF_LUNAS' });
  assert.deepEqual(getFinalTicketMapForStudent(legacyPaid), {
    Matematika: 'AKTIF_LUNAS',
    IPA: 'AKTIF_LUNAS',
    'Bahasa Inggris': 'AKTIF_LUNAS',
  });
});
