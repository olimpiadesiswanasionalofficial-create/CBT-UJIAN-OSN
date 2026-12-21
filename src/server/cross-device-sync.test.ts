import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const origCwd = process.cwd();

async function withIsolatedStorage() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cbt-cross-device-'));
  const storePath = path.join(tmpDir, 'store.json');
  process.env['CBT_STORE_PATH'] = storePath;
  process.chdir(tmpDir);
  const mod = await import('./cbt-storage');
  return {
    tmpDir,
    storePath,
    cbtStorage: mod.cbtStorage,
  };
}

test('Cross-device registration, idempotent exam submission, and authoritative student-result sync', async (t) => {
  const { tmpDir, cbtStorage } = await withIsolatedStorage();

  t.after(() => {
    cbtStorage.stopPeriodicAutoSync?.();
    process.chdir(origCwd);
    delete process.env['CBT_STORE_PATH'];
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  // Start cleanly with wiped participants/results and intact question bank
  const purgeRes = cbtStorage.purgeParticipantsAndCaches();
  assert.equal(purgeRes.status, 'success');

  await t.test('sub-millisecond batch and school registrations produce strictly unique IDs and tokens', () => {
    const regA = cbtStorage.registerBatch(
      {
        email: 'wali1@example.id',
        nama: 'Budi Wali',
        noWa: '081211110001',
        kota: 'Surabaya',
        alamat: 'Jl. Melati 1',
      },
      [
        { nama: 'Andi Pertama', sekolah: 'SDN 1 Surabaya', kategori: 'KATEGORI B (SD/MI)', mapel: ['Matematika'] },
        { nama: 'Rani Kedua', sekolah: 'SDN 1 Surabaya', kategori: 'KATEGORI B (SD/MI)', mapel: ['IPA'] },
      ]
    );
    assert.equal(regA.status, 'success');
    assert.equal(regA.cards.length, 2);

    const regB = cbtStorage.registerSchoolBatch({
      namaSekolah: 'SMPN 2 Bandung',
      namaPic: 'Ibu Guru',
      noWaPic: '081322220002',
      emailPic: 'pic@smpn2.sch.id',
      siswaList: [
        { namaAnak: 'Citra Ketiga', kategoriKelas: 'KATEGORI C (SMP/MTs)', mapel: ['Matematika', 'IPA'] },
        { namaAnak: 'Deni Keempat', kategoriKelas: 'KATEGORI C (SMP/MTs)', mapel: ['Bahasa Inggris'] },
      ],
    });
    assert.equal(regB.status, 'success');
    assert.equal(regB.cards.length, 2);

    const adminData = cbtStorage.getAdminData();
    assert.equal(adminData.students.length, 4);
    const idSet = new Set(adminData.students.map((s) => s.idSiswa));
    const tokenSet = new Set(adminData.students.map((s) => s.tokenAkses));
    assert.equal(idSet.size, 4, 'All 4 registered students must have unique idSiswa');
    assert.equal(tokenSet.size, 4, 'All 4 registered students must have unique tokenAkses');
  });

  await t.test('submitExam with identical clientSubmissionId is strictly idempotent and prevents double quota', () => {
    const adminData = cbtStorage.getAdminData();
    const targetStudent = adminData.students.find((s) => s.namaAnak === 'ANDI PERTAMA');
    assert.ok(targetStudent);

    const qRes = cbtStorage.getQuestionsForStudent({
      token: targetStudent.tokenAkses,
      jenisUjian: 'Babak Penyisihan',
      mataPelajaran: 'Matematika',
      kategoriKelas: targetStudent.kategoriKelas,
    });
    assert.equal(qRes.status, 'success');
    assert.ok(qRes.questions.length > 0);

    const answers: Record<string, string> = {};
    for (const q of qRes.questions) {
      answers[q.idSoal] = 'A';
    }

    const clientSubmissionId = 'SUB-TEST-IDEMPOTENT-001';
    const firstSubmit = cbtStorage.submitExam({
      student: {
        ...targetStudent,
        jenisUjian: 'Babak Penyisihan',
        mataPelajaran: 'Matematika',
      },
      answers,
      waktuPengerjaanDetik: 120,
      pelanggaranTab: 0,
      questionIds: qRes.questionIds,
      clientSubmissionId,
    });
    assert.equal(firstSubmit.status, 'success');
    assert.ok(firstSubmit.receipt?.idHasil);

    // Retry with exact same clientSubmissionId (simulates unstable 4G/proxy retry)
    const duplicateRetry = cbtStorage.submitExam({
      student: {
        ...targetStudent,
        jenisUjian: 'Babak Penyisihan',
        mataPelajaran: 'Matematika',
      },
      answers,
      waktuPengerjaanDetik: 120,
      pelanggaranTab: 0,
      questionIds: qRes.questionIds,
      clientSubmissionId,
    });
    assert.equal(duplicateRetry.status, 'success');
    assert.equal((duplicateRetry as any).idempotent, true);
    assert.equal(duplicateRetry.receipt?.idHasil, firstSubmit.receipt?.idHasil);

    const afterAdmin = cbtStorage.getAdminData();
    const stuResults = afterAdmin.results.filter((r) => r.tokenAkses === targetStudent.tokenAkses);
    assert.equal(stuResults.length, 1, 'Duplicate submission ID must never insert a second result row');
    const updatedStu = afterAdmin.students.find((s) => s.tokenAkses === targetStudent.tokenAkses);
    assert.equal(updatedStu?.kuotaPerMapel?.['Matematika'], 1, 'Quota must only increment once');
  });

  await t.test('student edits, result edits, NISN updates, and backup/restore remain 100% synchronized', () => {
    const before = cbtStorage.getAdminData();
    const stu = before.students.find((s) => s.namaAnak === 'ANDI PERTAMA');
    const res = before.results.find((r) => r.tokenAkses === stu?.tokenAkses);
    assert.ok(stu && res);

    // 1. Update NISN and confirm ExamResult mirrors it
    const nisnRes = cbtStorage.updateStudentNisn({
      tokenAkses: stu.tokenAkses,
      nisn: '0099887766',
    });
    assert.equal(nisnRes.status, 'success');
    let syncedData = cbtStorage.getAdminData();
    let syncedResult = syncedData.results.find((r) => r.idHasil === res.idHasil);
    assert.equal(syncedResult?.nisn, '0099887766');

    // 2. Edit result score & award & ticket status -> reflects onto Student + Public Winners
    const editRes = cbtStorage.updateSingleResult({
      idHasil: res.idHasil,
      totalBenar: 19,
      nilaiAkhir: 95,
      predikatJuaraAdmin: 'JUARA 1',
      statusTiketFinal: 'AKTIF_LUNAS',
    });
    assert.equal(editRes.status, 'success');

    // 3. Edit student metadata -> reflects onto ExamResult + Public Winners
    const updateStuRes = cbtStorage.updateStudent({
      idSiswa: stu.idSiswa,
      tokenAkses: stu.tokenAkses,
      namaAnak: 'ANDI WIJAYA REVISED',
      namaWali: stu.namaWali,
      namaSekolah: 'SDN HARAPAN NUSANTARA',
      alamat: stu.alamat,
      kota: 'MALANG',
      noWa: stu.noWa,
      kategoriKelas: stu.kategoriKelas,
      pilihanMapel: 'Matematika, Bahasa Inggris',
      nisn: '0099887766',
    });
    assert.equal(updateStuRes.status, 'success');

    syncedData = cbtStorage.getAdminData();
    const updatedStu = syncedData.students.find((s) => s.idSiswa === stu.idSiswa);
    syncedResult = syncedData.results.find((r) => r.idHasil === res.idHasil);
    assert.equal(updatedStu?.namaAnak, 'ANDI WIJAYA REVISED');
    assert.equal(updatedStu?.kuotaPerMapel?.['Bahasa Inggris'], 0);
    assert.equal(syncedResult?.namaAnak, 'ANDI WIJAYA REVISED');
    assert.equal(syncedResult?.namaSekolah, 'SDN HARAPAN NUSANTARA');
    assert.equal(syncedResult?.nilaiAkhir, 95);
    assert.equal(syncedResult?.predikatJuaraAdmin, 'JUARA 1');
    assert.equal(syncedResult?.statusTiketFinal, 'AKTIF_LUNAS');

    const winners = cbtStorage.getPublicWinnersPayload();
    const pubRow = winners.winners.find((w) => w.namaAnak === 'ANDI WIJAYA REVISED');
    assert.ok(pubRow);
    assert.equal(pubRow.nilaiAkhir, 95);
    assert.equal(pubRow.namaSekolah, 'SDN HARAPAN NUSANTARA');
    assert.equal(pubRow.isLolos, true);

    // 4. Full backup + purge + restore roundtrip preserves everything identically
    const backup = cbtStorage.getFullBackup().backup;
    assert.equal(cbtStorage.purgeParticipantsAndCaches().status, 'success');
    assert.equal(cbtStorage.getSyncState().totalStudents, 0);
    assert.equal(cbtStorage.restoreFullBackup(backup).status, 'success');

    const afterRestore = cbtStorage.getAdminData();
    assert.equal(afterRestore.students.length, syncedData.students.length);
    assert.equal(afterRestore.results.length, syncedData.results.length);
    const restoredStu = afterRestore.students.find((s) => s.idSiswa === stu.idSiswa);
    const restoredRes = afterRestore.results.find((r) => r.idHasil === res.idHasil);
    assert.equal(restoredStu?.namaAnak, 'ANDI WIJAYA REVISED');
    assert.equal(restoredStu?.nisn, '0099887766');
    assert.equal(restoredRes?.nilaiAkhir, 95);
    assert.equal(restoredRes?.predikatJuaraAdmin, 'JUARA 1');
  });
});
