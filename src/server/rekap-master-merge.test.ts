import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OFFICIAL_REKAP_MASTER_VERSION,
  REKAP_MASTER_INFO_ITEMS_SEED,
  REKAP_MASTER_RESULTS_SEED,
  REKAP_MASTER_STUDENTS_SEED,
  cloneRekapMasterStudentsSeed,
} from './rekap-master-seed';
import { mergeRekapMasterSnapshotNonDestructive } from './rekap-master-merge';
import { areSameParticipant } from './student-dedup-utils';
import { cloneOfficialPdfStudentsSeed } from './student-sync-and-delete-utils';
import { findStudentByNameAndPhone } from './student-login-and-fictitious-utils';
import type { ExamResult, Student } from './cbt-storage';

test('REKAP_MASTER_STUDENTS_SEED contains exact 104 unique deduplicated participants with 0 duplicate pairs', () => {
  assert.equal(OFFICIAL_REKAP_MASTER_VERSION, 'rekap-master-2026-12-15-dedup-v2');
  assert.equal(REKAP_MASTER_STUDENTS_SEED.length, 104);

  // Verify zero duplicate pairs under areSameParticipant
  for (let i = 0; i < REKAP_MASTER_STUDENTS_SEED.length; i += 1) {
    for (let j = i + 1; j < REKAP_MASTER_STUDENTS_SEED.length; j += 1) {
      assert.equal(
        areSameParticipant(REKAP_MASTER_STUDENTS_SEED[i], REKAP_MASTER_STUDENTS_SEED[j]),
        false,
        `Unexpected duplicate pair: ${REKAP_MASTER_STUDENTS_SEED[i].namaAnak} vs ${REKAP_MASTER_STUDENTS_SEED[j].namaAnak}`
      );
    }
  }

  // Verify all 5 original STU-PDF students are present
  for (const orig of cloneOfficialPdfStudentsSeed()) {
    const found = REKAP_MASTER_STUDENTS_SEED.find((s) => s.tokenAkses === orig.tokenAkses);
    assert.ok(found, `Missing original student ${orig.tokenAkses}`);
  }

  // Verify all 3 new unique Manual WA participants from the PDF are present
  const requiredNewManual = [
    { name: 'ANISA ZAHRAA RAABIHAH', token: 'MANWA_6285870164185_9FBBD1' },
    { name: 'MALIQ ZHAFRAN ALFAREZEL', token: 'MANWA_6281329393575_55EC71' },
    { name: 'NAOMI KHAIRA ADELIA', token: 'MANWA_6282228869393_595335' },
  ];
  for (const item of requiredNewManual) {
    const found = REKAP_MASTER_STUDENTS_SEED.find((s) => s.tokenAkses === item.token);
    assert.ok(found, `Missing PDF Manual WA participant ${item.name}`);
    assert.equal(found.namaAnak.toUpperCase(), item.name);
  }

  // Verify PDF #1 unnamed placeholder ('-' / manwa_6285641090072_de9eb4) is excluded while Muhammad Ibnu Kurniawan survives
  const ibnuGroup = REKAP_MASTER_STUDENTS_SEED.filter((s) => s.noWa.includes('85641090072'));
  assert.equal(ibnuGroup.length, 1);
  assert.equal(ibnuGroup[0].tokenAkses, 'OSN-9JDD2B');
  assert.equal(ibnuGroup[0].namaAnak.toUpperCase(), 'MUHAMMAD IBNU KURNIAWAN');

  // Verify sibling groups sharing parent WA/email are preserved (not falsely deduplicated)
  const hadinataSiblings = REKAP_MASTER_STUDENTS_SEED.filter((s) =>
    s.namaAnak.toUpperCase().includes('HADINATA')
  );
  assert.equal(hadinataSiblings.length, 3);

  const gunawanSiblings = REKAP_MASTER_STUDENTS_SEED.filter((s) =>
    s.noWa.includes('89652487237')
  );
  assert.equal(gunawanSiblings.length, 2);

  const mandarSiblings = REKAP_MASTER_STUDENTS_SEED.filter((s) =>
    s.namaAnak.toUpperCase().includes('MANDAR')
  );
  assert.equal(mandarSiblings.length, 2);

  // Verify previously duplicated participants exist only once with merged subjects
  const ammar = REKAP_MASTER_STUDENTS_SEED.filter((s) =>
    s.namaAnak.toUpperCase().includes('AMMAR RAFI HISYAM')
  );
  assert.equal(ammar.length, 1);
  assert.equal(ammar[0].tokenAkses, 'OSN-XF2VAF');
  assert.match(ammar[0].pilihanMapel, /Bahasa Indonesia/i);
  assert.match(ammar[0].pilihanMapel, /Matematika/i);
});

test('REKAP_MASTER_RESULTS_SEED contains exact 101 exam results (86 Lolos >=70, 15 Nilai <70) mapped to surviving tokens', () => {
  assert.equal(REKAP_MASTER_RESULTS_SEED.length, 101);
  const passing = REKAP_MASTER_RESULTS_SEED.filter((r) => r.nilaiAkhir >= 70).length;
  const below = REKAP_MASTER_RESULTS_SEED.filter((r) => r.nilaiAkhir < 70).length;
  assert.equal(passing, 86);
  assert.equal(below, 15);

  const survivingTokens = new Set(REKAP_MASTER_STUDENTS_SEED.map((s) => s.tokenAkses.toUpperCase()));
  for (const res of REKAP_MASTER_RESULTS_SEED) {
    assert.ok(
      survivingTokens.has(res.tokenAkses.toUpperCase()),
      `Result ${res.idHasil} points to non-surviving token ${res.tokenAkses}`
    );
  }

  // Spot-check Aderald's Babak Penyisihan Matematika results
  const aderaldResults = REKAP_MASTER_RESULTS_SEED.filter((r) => r.tokenAkses === 'OSN-WYSHUT');
  assert.equal(aderaldResults.length, 3);
  assert.deepEqual(
    aderaldResults.map((r) => r.nilaiAkhir).sort((a, b) => b - a),
    [80, 80, 75]
  );

  // Spot-check Devan's results remapped cleanly to OSN-H87CVY
  const devanResults = REKAP_MASTER_RESULTS_SEED.filter((r) => r.tokenAkses === 'OSN-H87CVY');
  assert.equal(devanResults.length, 11);

  // Spot-check Muhammad Ammar's results remapped from MANWA token to canonical OSN-XF2VAF
  const ammarResults = REKAP_MASTER_RESULTS_SEED.filter((r) => r.tokenAkses === 'OSN-XF2VAF');
  assert.equal(ammarResults.length, 2);
});

test('Per-subject quota (kuotaPerMapel) is accurately derived from Babak Penyisihan attempts only (Simulasi does not consume quota)', () => {
  const devan = REKAP_MASTER_STUDENTS_SEED.find((s) => s.tokenAkses === 'OSN-H87CVY');
  assert.ok(devan);
  assert.equal(devan.kuotaPerMapel?.['Bahasa Indonesia'], 2);
  assert.equal(devan.kuotaPerMapel?.['Bahasa Inggris'], 2);
  assert.equal(devan.kuotaPerMapel?.['Matematika'], 1);
  assert.equal(devan.kuotaPerMapel?.['IPA'], 1);
  assert.equal(devan.kuotaTerpakai, 6);

  // Goan Latif only did Simulasi -> quota must remain 0
  const goan = REKAP_MASTER_STUDENTS_SEED.find((s) => s.tokenAkses === 'OSN-TAV7KZ');
  assert.ok(goan);
  assert.equal(goan.kuotaTerpakai, 0);
  assert.equal(goan.kuotaPerMapel?.['Matematika'], 0);
});

test('REKAP_MASTER_INFO_ITEMS_SEED preserves all 274 contacts, WA CS AI topics, complaint patterns, and chat histories', () => {
  assert.equal(REKAP_MASTER_INFO_ITEMS_SEED.length, 274);
  assert.equal(
    REKAP_MASTER_INFO_ITEMS_SEED.filter((i) => i.kategori === 'Kontak Terformat Resmi').length,
    33
  );
  assert.equal(
    REKAP_MASTER_INFO_ITEMS_SEED.filter((i) => i.kategori === 'Wawasan WA CS AI').length,
    18
  );
  assert.equal(
    REKAP_MASTER_INFO_ITEMS_SEED.filter((i) => i.kategori === 'Riwayat Percakapan WA').length,
    215
  );
});

test('Imported CBT and Manual WA students can authenticate via findStudentByNameAndPhone', () => {
  const students = cloneRekapMasterStudentsSeed();

  const devan = findStudentByNameAndPhone(students, 'Devan Luthfi Alvaro', '082130417564');
  assert.ok(devan);
  assert.equal(devan.tokenAkses, 'OSN-H87CVY');

  const almaira = findStudentByNameAndPhone(students, 'Almaira Elshe Altafusina', '085730304279');
  assert.ok(almaira);
  assert.equal(almaira.sumberDaftar, 'MANUAL');

  const maliq = findStudentByNameAndPhone(students, 'Maliq Zhafran Alfarezel', '081329393575');
  assert.ok(maliq);
  assert.equal(maliq.namaSekolah, 'SDIT Salsabila 3 Banguntapan');
});

test('mergeRekapMasterSnapshotNonDestructive upgrades legacy store, deduplicates duplicates, and preserves custom records & paid tickets', () => {
  const prevStudents: Student[] = cloneOfficialPdfStudentsSeed();
  prevStudents[0] = {
    ...prevStudents[0],
    statusTiketFinal: 'AKTIF_LUNAS',
    nisn: '0012345678',
  };

  // Inject a legacy duplicate for Muhammad Ammar (MANWA token) + a result on that duplicate token
  const legacyDuplicateAmmar: Student = {
    idSiswa: 'MANWA-003',
    timestampDaftar: '2026-12-14T21:44:00+07:00',
    emailWali: '',
    namaWali: 'BUNDA/AYAH',
    noWa: '6285856107793',
    namaAnak: 'MUHAMMAD AMMAR RAFI HISYAM (MANUAL WA)',
    namaSekolah: 'UPT SD NEGERI 35 Gresik',
    alamat: 'Gresik',
    kota: 'GRESIK',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    pilihanMapel: 'Matematika, Bahasa Indonesia',
    tokenAkses: 'MANWA_6285856107793_C48C91',
    kuotaTerpakai: 1,
    batasKuota: 2,
    statusTiketFinal: 'TERKUNCI',
    rowIndex: 88,
  };

  const customExtraStudent: Student = {
    idSiswa: 'STU-CUSTOM-999',
    timestampDaftar: '2026-12-15T19:00:00+07:00',
    emailWali: 'extra@example.com',
    namaWali: 'WALI EXTRA',
    noWa: '6281111222233',
    namaAnak: 'PESERTA TAMBAHAN BARU',
    namaSekolah: 'SDN EXTRA 01',
    alamat: 'Jakarta',
    kota: 'JAKARTA',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    pilihanMapel: 'Matematika',
    tokenAkses: 'OSN-EXT999',
    kuotaTerpakai: 0,
    batasKuota: 2,
    statusTiketFinal: 'TERKUNCI',
    rowIndex: 99,
  };
  const customExtraResult: ExamResult = {
    idHasil: 'RES-CUSTOM-999',
    rowIndex: 99,
    timestamp: '2026-12-15T19:05:00+07:00',
    tokenAkses: 'OSN-EXT999',
    namaAnak: 'PESERTA TAMBAHAN BARU',
    namaSekolah: 'SDN EXTRA 01',
    kota: 'JAKARTA',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisUjian: 'Babak Penyisihan',
    mataPelajaran: 'Matematika',
    nilaiAkhir: 95,
    totalBenar: 19,
    totalSalah: 1,
    waktuDetik: 420,
    pelanggaranTab: 0,
    statusTiketFinal: 'TERKUNCI',
  };

  const merged = mergeRekapMasterSnapshotNonDestructive(
    [...prevStudents, legacyDuplicateAmmar, customExtraStudent],
    [customExtraResult],
    []
  );

  // 104 seed + 1 custom extra (legacyDuplicateAmmar collapsed into OSN-XF2VAF)
  assert.equal(merged.students.length, 105);
  assert.equal(merged.results.length, 102);
  assert.equal(merged.infoItems.length, 274);

  // Preserved paid ticket & NISN on STU-PDF-001
  const felicia = merged.students.find((s) => s.tokenAkses === 'OSN-JML4NJ');
  assert.equal(felicia?.statusTiketFinal, 'AKTIF_LUNAS');
  assert.equal(felicia?.nisn, '0012345678');

  // Legacy duplicate did not create a second Ammar
  const ammarList = merged.students.filter((s) =>
    s.namaAnak.toUpperCase().includes('AMMAR RAFI HISYAM')
  );
  assert.equal(ammarList.length, 1);
  assert.equal(ammarList[0].tokenAkses, 'OSN-XF2VAF');

  // Extra student quota derived from extra result
  const extra = merged.students.find((s) => s.tokenAkses === 'OSN-EXT999');
  assert.equal(extra?.kuotaTerpakai, 1);
  assert.equal(extra?.kuotaPerMapel?.['Matematika'], 1);
});
