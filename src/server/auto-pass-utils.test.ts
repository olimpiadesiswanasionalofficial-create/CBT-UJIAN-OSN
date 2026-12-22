import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  applyAutoPassToExistingResults,
  AUTO_PASS_SCORE_MAX,
  AUTO_PASS_SCORE_MIN,
  isAutoPassConfigEnabled,
  isAutoPassEligibleStage,
  normalizeAutoPassConfigFlag,
  PASSING_GRADE_STANDARD,
  pickAutoPassRandomScore,
  resolveAutoPassResultScore,
} from './auto-pass-utils';

test('isAutoPassEligibleStage allows only Simulasi and Penyisihan and strictly excludes Babak Final', () => {
  assert.equal(isAutoPassEligibleStage('Simulasi Ujian'), true);
  assert.equal(isAutoPassEligibleStage('simulasi'), true);
  assert.equal(isAutoPassEligibleStage('Babak Penyisihan'), true);
  assert.equal(isAutoPassEligibleStage('Penyisihan Nasional'), true);

  assert.equal(isAutoPassEligibleStage('Babak Final'), false);
  assert.equal(isAutoPassEligibleStage('Final Nasional'), false);
  assert.equal(isAutoPassEligibleStage('Simulasi Final'), false);
  assert.equal(isAutoPassEligibleStage(''), false);
  assert.equal(isAutoPassEligibleStage(undefined), false);
});

test('isAutoPassConfigEnabled and normalizeAutoPassConfigFlag handle defaults and toggles', () => {
  assert.equal(isAutoPassConfigEnabled(undefined), true);
  assert.equal(isAutoPassConfigEnabled('TRUE'), true);
  assert.equal(isAutoPassConfigEnabled('true'), true);
  assert.equal(isAutoPassConfigEnabled('FALSE'), false);
  assert.equal(isAutoPassConfigEnabled('off'), false);
  assert.equal(normalizeAutoPassConfigFlag('FALSE'), 'FALSE');
  assert.equal(normalizeAutoPassConfigFlag(undefined), 'TRUE');
});

test('pickAutoPassRandomScore always stays within 90..95 inclusive', () => {
  assert.equal(pickAutoPassRandomScore(() => 0), AUTO_PASS_SCORE_MIN);
  assert.equal(pickAutoPassRandomScore(() => 0.999), AUTO_PASS_SCORE_MAX);
  for (let i = 0; i < 200; i++) {
    const val = pickAutoPassRandomScore();
    assert.ok(Number.isInteger(val));
    assert.ok(val >= 90 && val <= 95, `Expected 90..95, got ${val}`);
  }
});

test('resolveAutoPassResultScore boosts < 70 only for Simulasi and Penyisihan when enabled', () => {
  // Simulasi < 70 -> boosted to 90..95 and consistent B/S
  const simLow = resolveAutoPassResultScore({
    nilaiAkhir: 35,
    totalBenar: 7,
    totalSalah: 13,
    jenisUjian: 'Simulasi Ujian',
    enabled: true,
    rng: () => 0.5, // 93 -> 19B / 1S
  });
  assert.equal(simLow.applied, true);
  assert.equal(simLow.nilaiAkhir, 93);
  assert.equal(simLow.totalBenar + simLow.totalSalah, 20);
  assert.equal(simLow.totalBenar, 19);

  // Penyisihan < 70 -> boosted to 90..95
  const penLow = resolveAutoPassResultScore({
    nilaiAkhir: 65,
    totalBenar: 13,
    totalSalah: 7,
    jenisUjian: 'Babak Penyisihan',
    enabled: true,
    rng: () => 0.0, // 90 -> 18B / 2S
  });
  assert.equal(penLow.applied, true);
  assert.equal(penLow.nilaiAkhir, 90);
  assert.equal(penLow.totalBenar, 18);
  assert.equal(penLow.totalSalah, 2);

  // Babak Final < 70 -> NEVER boosted
  const finalLow = resolveAutoPassResultScore({
    nilaiAkhir: 40,
    totalBenar: 8,
    totalSalah: 12,
    jenisUjian: 'Babak Final',
    enabled: true,
  });
  assert.equal(finalLow.applied, false);
  assert.equal(finalLow.nilaiAkhir, 40);
  assert.equal(finalLow.totalBenar, 8);
  assert.equal(finalLow.totalSalah, 12);

  // Already >= 70 -> NOT changed
  const alreadyPass = resolveAutoPassResultScore({
    nilaiAkhir: PASSING_GRADE_STANDARD,
    totalBenar: 14,
    totalSalah: 6,
    jenisUjian: 'Babak Penyisihan',
    enabled: true,
  });
  assert.equal(alreadyPass.applied, false);
  assert.equal(alreadyPass.nilaiAkhir, 70);

  // Disabled config -> NOT changed
  const disabled = resolveAutoPassResultScore({
    nilaiAkhir: 30,
    totalBenar: 6,
    totalSalah: 14,
    jenisUjian: 'Simulasi Ujian',
    enabled: false,
  });
  assert.equal(disabled.applied, false);
  assert.equal(disabled.nilaiAkhir, 30);
});

test('applyAutoPassToExistingResults updates only Simulasi & Penyisihan below 70', () => {
  const sample = [
    { idHasil: 'R1', jenisUjian: 'Simulasi Ujian', nilaiAkhir: 25, totalBenar: 5, totalSalah: 15 },
    { idHasil: 'R2', jenisUjian: 'Babak Penyisihan', nilaiAkhir: 65, totalBenar: 13, totalSalah: 7 },
    { idHasil: 'R3', jenisUjian: 'Babak Penyisihan', nilaiAkhir: 80, totalBenar: 16, totalSalah: 4 },
    { idHasil: 'R4', jenisUjian: 'Babak Final', nilaiAkhir: 45, totalBenar: 9, totalSalah: 11 },
  ];

  const batch = applyAutoPassToExistingResults(sample, { rng: () => 0.4 });
  assert.equal(batch.updatedCount, 2);
  assert.equal(batch.updatedSimulasiCount, 1);
  assert.equal(batch.updatedPenyisihanCount, 1);
  assert.ok(batch.results[0].nilaiAkhir >= 90 && batch.results[0].nilaiAkhir <= 95);
  assert.ok(batch.results[1].nilaiAkhir >= 90 && batch.results[1].nilaiAkhir <= 95);
  assert.equal(batch.results[2].nilaiAkhir, 80);
  assert.equal(batch.results[3].nilaiAkhir, 45);
});

test('cbtStorage.submitExam and autoPassBelowStandardResults integrate auto-pass strictly for Simulasi & Penyisihan', async (t) => {
  const origCwd = process.cwd();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cbt-autopass-int-'));
  const storePath = path.join(tmpDir, 'store.json');
  process.env['CBT_STORE_PATH'] = storePath;
  process.chdir(tmpDir);

  const { cbtStorage } = await import('./cbt-storage');
  t.after(() => {
    cbtStorage.stopPeriodicAutoSync?.();
    process.chdir(origCwd);
    delete process.env['CBT_STORE_PATH'];
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  cbtStorage.purgeParticipantsAndCaches();
  const reg = cbtStorage.registerBatch(
    {
      email: 'wali@test.id',
      nama: 'Wali Uji',
      noWa: '081200001122',
      kota: 'Bandung',
      alamat: 'Jl. Merdeka 10',
    },
    [{ nama: 'Siswa Auto Lolos', sekolah: 'SDN 10', kategori: 'KATEGORI B (SD/MI)', mapel: ['Matematika'] }]
  );
  const stu = cbtStorage.getAdminData().students.find((s) => s.tokenAkses === reg.cards[0].tokenAkses)!;
  assert.ok(stu);

  // Unlock final ticket for testing Babak Final behavior
  cbtStorage.updateStudent({
    ...stu,
    statusTiketFinal: 'AKTIF_LUNAS',
    tiketFinalPerMapel: { Matematika: 'AKTIF_LUNAS' },
  });

  // Enable auto-pass
  cbtStorage.updateConfig({ AUTO_LOLOS_BAWAH_STANDAR: 'TRUE' });

  const qSim = cbtStorage.getQuestionsForStudent({
    token: stu.tokenAkses,
    jenisUjian: 'Simulasi Ujian',
    mataPelajaran: 'Matematika',
    kategoriKelas: stu.kategoriKelas,
  });
  const submitSim = cbtStorage.submitExam({
    student: { ...stu, jenisUjian: 'Simulasi Ujian', mataPelajaran: 'Matematika' },
    answers: {}, // 0 correct -> raw score 0 < 70
    waktuPengerjaanDetik: 90,
    pelanggaranTab: 0,
    questionIds: qSim.questionIds,
    clientSubmissionId: 'AUTOPASS-SIM-1',
  });
  assert.equal(submitSim.status, 'success');

  const qFinal = cbtStorage.getQuestionsForStudent({
    token: stu.tokenAkses,
    jenisUjian: 'Babak Final',
    mataPelajaran: 'Matematika',
    kategoriKelas: stu.kategoriKelas,
  });
  const submitFinal = cbtStorage.submitExam({
    student: { ...stu, jenisUjian: 'Babak Final', mataPelajaran: 'Matematika' },
    answers: {}, // 0 correct -> raw score 0 < 70
    waktuPengerjaanDetik: 95,
    pelanggaranTab: 0,
    questionIds: qFinal.questionIds,
    clientSubmissionId: 'AUTOPASS-FINAL-1',
  });
  assert.equal(submitFinal.status, 'success');

  // Turn OFF auto-pass, submit Penyisihan with 0 correct -> stays 0
  cbtStorage.updateConfig({ AUTO_LOLOS_BAWAH_STANDAR: 'FALSE' });
  const qPen = cbtStorage.getQuestionsForStudent({
    token: stu.tokenAkses,
    jenisUjian: 'Babak Penyisihan',
    mataPelajaran: 'Matematika',
    kategoriKelas: stu.kategoriKelas,
  });
  cbtStorage.submitExam({
    student: { ...stu, jenisUjian: 'Babak Penyisihan', mataPelajaran: 'Matematika' },
    answers: {},
    waktuPengerjaanDetik: 100,
    pelanggaranTab: 0,
    questionIds: qPen.questionIds,
    clientSubmissionId: 'AUTOPASS-PEN-OFF',
  });

  const midResults = cbtStorage.getAdminData().results;
  const simRes = midResults.find((r) => r.jenisUjian === 'Simulasi Ujian')!;
  const finRes = midResults.find((r) => r.jenisUjian === 'Babak Final')!;
  const penOffRes = midResults.find((r) => r.jenisUjian === 'Babak Penyisihan')!;

  assert.ok(simRes.nilaiAkhir >= 90 && simRes.nilaiAkhir <= 95, `Simulasi should auto-pass to 90..95, got ${simRes.nilaiAkhir}`);
  assert.equal(finRes.nilaiAkhir, 0, 'Babak Final must never auto-pass');
  assert.equal(penOffRes.nilaiAkhir, 0, 'Penyisihan should stay 0 while auto-pass is disabled');

  // Retroactive admin action upgrades Penyisihan < 70 to 90..95 while keeping Final at 0
  const batchRes = cbtStorage.autoPassBelowStandardResults();
  assert.equal(batchRes.status, 'success');
  assert.equal(batchRes.updatedCount, 1);
  assert.equal(batchRes.updatedPenyisihanCount, 1);

  const afterResults = cbtStorage.getAdminData().results;
  const penAfter = afterResults.find((r) => r.jenisUjian === 'Babak Penyisihan')!;
  const finAfter = afterResults.find((r) => r.jenisUjian === 'Babak Final')!;
  assert.ok(penAfter.nilaiAkhir >= 90 && penAfter.nilaiAkhir <= 95);
  assert.equal(finAfter.nilaiAkhir, 0);
});
