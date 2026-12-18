import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANONICAL_CBT_DOMAIN,
  buildCanonicalCbtEndpoints,
  buildExaminedSummary,
  buildSyncedSourceBreakdown,
  detectCategoryFromText,
  extractAllBotParticipantsFromPayload,
  extractAllExamResultsFromPayload,
  extractPhoneFromAnyField,
  extractSubjectsFromText,
  mergeStudentSubjectsNonDestructive,
  parseFormattedContactString,
  parseFormattedContactsText,
  parseFormattedSavedContact,
  syncStudentExamUsageFromResults,
  synthesizeParticipantsFromExamResults,
} from './bot-contact-sync-utils';
import type { ExamResult, Student } from './cbt-storage';

test('buildCanonicalCbtEndpoints uses https://ujiancbt.ai.studio canonical domain', () => {
  const endpoints = buildCanonicalCbtEndpoints();
  assert.equal(endpoints.domain, CANONICAL_CBT_DOMAIN);
  assert.equal(endpoints.loginUrl, 'https://ujiancbt.ai.studio/');
  assert.equal(endpoints.exportAll, 'https://ujiancbt.ai.studio/api/external-app/export');
  assert.equal(endpoints.handoverPush, 'https://ujiancbt.ai.studio/api/external-app/handover');
  assert.equal(endpoints.contactsSync, 'https://ujiancbt.ai.studio/api/external-app/contacts');
});

test('extractPhoneFromAnyField normalizes WA JIDs, +62, 08, and formatted numbers', () => {
  assert.equal(extractPhoneFromAnyField('6281234567890@s.whatsapp.net'), '6281234567890');
  assert.equal(extractPhoneFromAnyField('6281234567890:14@s.whatsapp.net'), '6281234567890');
  assert.equal(extractPhoneFromAnyField('0812-3456-7890'), '6281234567890');
  assert.equal(extractPhoneFromAnyField('+62 856 7890 1234'), '6285678901234');
  assert.equal(extractPhoneFromAnyField('tel:+6281331204921'), '6281331204921');
  assert.equal(extractPhoneFromAnyField('invalid'), '');
});

test('detectCategoryFromText and extractSubjectsFromText recognize all OSN levels and subjects', () => {
  assert.equal(detectCategoryFromText('TK Tunas Harapan'), 'KATEGORI A (PAUD/TK)');
  assert.equal(detectCategoryFromText('SD IT Nurul Fikri'), 'KATEGORI B (SD/MI)');
  assert.equal(detectCategoryFromText('SMPN 4 Bandar Lampung'), 'KATEGORI C (SMP/MTs)');
  assert.equal(detectCategoryFromText('Kategori C'), 'KATEGORI C (SMP/MTs)');

  assert.deepEqual(extractSubjectsFromText('MTK, B.Ing, IPA'), [
    'Matematika',
    'Bahasa Inggris',
    'IPA',
  ]);
  assert.deepEqual(extractSubjectsFromText('B.Indo & Matematika'), [
    'Matematika',
    'Bahasa Indonesia',
  ]);
});

test('parseFormattedContactString parses dash, pipe, underscore, bracket, and key-value saved contacts', () => {
  const dash = parseFormattedContactString(
    'OSN - AISYAH PUTRI - SD IT NURUL FIKRI - MTK, IPA - DEPOK',
    '081234567890'
  );
  assert.ok(dash);
  assert.equal(dash.namaAnak, 'AISYAH PUTRI');
  assert.equal(dash.namaSekolah, 'SD IT NURUL FIKRI');
  assert.equal(dash.kategoriKelas, 'KATEGORI B (SD/MI)');
  assert.equal(dash.pilihanMapel, 'Matematika, IPA');
  assert.equal(dash.kota, 'DEPOK');
  assert.equal(dash.noWa, '6281234567890');
  assert.equal(dash.sumberDaftar, 'KONTAK_TERSIMPAN');

  const pipe = parseFormattedContactString(
    '[SMP] Budi Santoso | SMPN 1 Malang | Bahasa Inggris | 085611223344 | LUNAS'
  );
  assert.ok(pipe);
  assert.equal(pipe.namaAnak, 'BUDI SANTOSO');
  assert.equal(pipe.namaSekolah, 'SMPN 1 Malang');
  assert.equal(pipe.kategoriKelas, 'KATEGORI C (SMP/MTs)');
  assert.equal(pipe.pilihanMapel, 'Bahasa Inggris');
  assert.equal(pipe.noWa, '6285611223344');
  assert.equal(pipe.statusTiketFinal, 'AKTIF_LUNAS');

  const underscore = parseFormattedContactString(
    'OSN_B_Raka Pratama_MI Al-Hidayah_IPA_Bekasi',
    '6281399887766@s.whatsapp.net'
  );
  assert.ok(underscore);
  assert.equal(underscore.namaAnak, 'RAKA PRATAMA');
  assert.equal(underscore.namaSekolah, 'MI Al-Hidayah');
  assert.equal(underscore.kategoriKelas, 'KATEGORI B (SD/MI)');
  assert.equal(underscore.pilihanMapel, 'IPA');
  assert.equal(underscore.kota, 'BEKASI');
  assert.equal(underscore.noWa, '6281399887766');

  const kv = parseFormattedContactString(
    [
      'Nama: SITI NURHALIZA',
      'Wali: Ibu Aminah',
      'WA: 0812-8888-9999',
      'Sekolah: SDN 05 Surabaya',
      'Mapel: Matematika, Bahasa Indonesia',
      'Kota: Surabaya',
      'NISN: 0012345678',
    ].join('\n')
  );
  assert.ok(kv);
  assert.equal(kv.namaAnak, 'SITI NURHALIZA');
  assert.equal(kv.namaWali, 'IBU AMINAH');
  assert.equal(kv.noWa, '6281288889999');
  assert.equal(kv.namaSekolah, 'SDN 05 Surabaya');
  assert.equal(kv.kategoriKelas, 'KATEGORI B (SD/MI)');
  assert.equal(kv.pilihanMapel, 'Matematika, Bahasa Indonesia');
  assert.equal(kv.nisn, '0012345678');
});

test('extractAllBotParticipantsFromPayload combines manual, automated, and saved contacts without dropping any array', () => {
  const combined = extractAllBotParticipantsFromPayload({
    manualRegistrations: [
      {
        idPeserta: 'MAN-001',
        namaSiswa: 'Nadia Manual',
        namaWali: 'Pak Hendra',
        nomorWa: '081200001111',
        sekolah: 'SDN 1 Jakarta',
        bidang: 'Matematika',
      },
    ],
    autoRegistrations: [
      {
        idPeserta: 'AUTO-002',
        namaAnak: 'Rafi Otomatis',
        namaWali: 'Bu Rina',
        noWa: '+62 813-0000-2222',
        namaSekolah: 'SMPN 2 Bandung',
        pilihanMapel: ['IPA', 'Bahasa Inggris'],
      },
    ],
    savedContacts: [
      {
        jid: '6285700003333@s.whatsapp.net',
        savedName: 'OSN - ZAHRA AMALIA - TK PERTIWI - B.INDO - SEMARANG',
      },
    ],
  });

  assert.equal(combined.participants.length, 3);
  assert.equal(combined.sourceCounts.manual, 1);
  assert.equal(combined.sourceCounts.otomatis, 1);
  assert.equal(combined.sourceCounts.kontakTersimpan, 1);

  const manual = combined.participants[0];
  assert.equal(manual.sumberDaftar, 'MANUAL');
  assert.equal(manual.noWa, '6281200001111');
  assert.equal(manual.kategoriKelas, 'KATEGORI B (SD/MI)');

  const auto = combined.participants[1];
  assert.equal(auto.sumberDaftar, 'OTOMATIS');
  assert.equal(auto.noWa, '6281300002222');
  assert.equal(auto.kategoriKelas, 'KATEGORI C (SMP/MTs)');
  assert.equal(auto.pilihanMapel, 'IPA, Bahasa Inggris');

  const contact = combined.participants[2];
  assert.equal(contact.sumberDaftar, 'KONTAK_TERSIMPAN');
  assert.equal(contact.namaAnak, 'ZAHRA AMALIA');
  assert.equal(contact.noWa, '6285700003333');
  assert.equal(contact.namaSekolah, 'TK PERTIWI');
  assert.equal(contact.kategoriKelas, 'KATEGORI A (PAUD/TK)');
  assert.equal(contact.pilihanMapel, 'Bahasa Indonesia');
  assert.equal(contact.kota, 'SEMARANG');
});

test('parseFormattedContactsText handles multi-line lists and vCard blocks', () => {
  const list = parseFormattedContactsText(
    [
      '1. OSN - ALIF MAULANA - SDN 3 BOGOR - MTK - 081211112222',
      '2. OSN | KEISHA PUTRI | SMPN 5 DEPOK | IPA | 085622223333',
    ].join('\n')
  );
  assert.equal(list.length, 2);
  assert.equal(list[0].namaAnak, 'ALIF MAULANA');
  assert.equal(list[0].noWa, '6281211112222');
  assert.equal(list[1].namaAnak, 'KEISHA PUTRI');
  assert.equal(list[1].kategoriKelas, 'KATEGORI C (SMP/MTs)');

  const vcard = parseFormattedContactsText(
    [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:OSN - FARHAN HAKIM - MI AL-AZHAR - B.ING - SOLO',
      'TEL;TYPE=CELL:+62 815-9999-8888',
      'END:VCARD',
    ].join('\n')
  );
  assert.equal(vcard.length, 1);
  assert.equal(vcard[0].namaAnak, 'FARHAN HAKIM');
  assert.equal(vcard[0].noWa, '6281599998888');
  assert.equal(vcard[0].pilihanMapel, 'Bahasa Inggris');
});

test('parseFormattedSavedContact handles object with formatted displayName + separate notes', () => {
  const parsed = parseFormattedSavedContact({
    phone: '0819-4455-6677',
    displayName: 'OSN - CANTIKA PUTRI',
    notes: 'Sekolah: SDN 12 Yogyakarta\nMapel: Matematika, IPA\nWali: Ibu Lestari',
  });
  assert.ok(parsed);
  assert.equal(parsed.namaAnak, 'CANTIKA PUTRI');
  assert.equal(parsed.noWa, '6281944556677');
  assert.equal(parsed.namaSekolah, 'SDN 12 Yogyakarta');
  assert.equal(parsed.namaWali, 'IBU LESTARI');
  assert.equal(parsed.pilihanMapel, 'Matematika, IPA');
  assert.equal(parsed.sumberDaftar, 'KONTAK_TERSIMPAN');
});

test('mergeStudentSubjectsNonDestructive preserves previous subjects and appends new ones', () => {
  assert.equal(
    mergeStudentSubjectsNonDestructive('Bahasa Inggris', 'Matematika', true),
    'Bahasa Inggris, Matematika'
  );
  assert.equal(
    mergeStudentSubjectsNonDestructive('Bahasa Indonesia, Matematika', 'MTK, IPA', true),
    'Bahasa Indonesia, Matematika, IPA'
  );
  assert.equal(
    mergeStudentSubjectsNonDestructive('Bahasa Inggris', 'Matematika', false),
    'Bahasa Inggris'
  );
});

test('buildSyncedSourceBreakdown accurately counts participants by registration source', () => {
  const students = [
    { sumberDaftar: 'MANUAL' },
    { sumberDaftar: 'OTOMATIS' },
    { sumberDaftar: 'OTOMATIS' },
    { sumberDaftar: 'KONTAK_TERSIMPAN' },
    {},
  ] as Student[];

  const counts = buildSyncedSourceBreakdown(students);
  assert.deepEqual(counts, {
    total: 5,
    manual: 1,
    otomatis: 2,
    kontakTersimpan: 1,
    cbtPortal: 1,
  });
});

test('parseFormattedSavedContact handles trailing bracket tags and standalone A/B/C category codes', () => {
  const fromBrackets = parseFormattedSavedContact({
    jid: '6281255556666@s.whatsapp.net',
    savedName: 'OSN - VERIFIKASI KONTAK WA - SDN 2 SURABAYA - MTK, IPA - [SD] [LUNAS]',
  });
  assert.ok(fromBrackets);
  assert.equal(fromBrackets.namaAnak, 'VERIFIKASI KONTAK WA');
  assert.equal(fromBrackets.namaSekolah, 'SDN 2 SURABAYA');
  assert.equal(fromBrackets.kategoriKelas, 'KATEGORI B (SD/MI)');
  assert.equal(fromBrackets.pilihanMapel, 'Matematika, IPA');
  assert.equal(fromBrackets.statusTiketFinal, 'AKTIF_LUNAS');

  const fromShortCategory = parseFormattedSavedContact(
    {
      nama: 'BIMA SAKTI',
      wa: '081211112222',
      asalSekolah: 'SDN 01 JAKARTA',
      kategori: 'B',
      mapelDipilih: ['Matematika'],
    },
    'MANUAL'
  );
  assert.ok(fromShortCategory);
  assert.equal(fromShortCategory.kategoriKelas, 'KATEGORI B (SD/MI)');
  assert.equal(fromShortCategory.sumberDaftar, 'MANUAL');
});

test('extractAllExamResultsFromPayload extracts top-level exam results, examinedParticipants, and inline participant scores', () => {
  const results = extractAllExamResultsFromPayload({
    results: [
      {
        idHasil: 'RES-TOP-1',
        namaAnak: 'DIAN PRATIWI',
        namaSekolah: 'SDN 1 BANDUNG',
        kategoriKelas: 'KATEGORI B (SD/MI)',
        jenisUjian: 'Babak Penyisihan',
        mataPelajaran: 'Matematika',
        nilaiAkhir: 85,
        totalBenar: 17,
        totalSalah: 3,
        noWa: '0812-3333-4444',
      },
    ],
    examinedParticipants: [
      {
        namaSiswa: 'REZA MAHENDRA',
        sekolah: 'SMPN 4 SURABAYA',
        kategori: 'C',
        mapel: 'IPA',
        babak: 'FINAL',
        skor: 95,
        benar: 19,
        noWa: '6281355556666@s.whatsapp.net',
        predikatJuara: 'JUARA 1',
      },
    ],
    autoRegistrations: [
      {
        namaAnak: 'NADIA INLINE',
        namaSekolah: 'SD IT AL-HIKMAH',
        noWa: '085711112222',
        pilihanMapel: 'Bahasa Inggris',
        nilaiPenyisihan: 80,
      },
    ],
  });

  assert.equal(results.length, 3);
  assert.equal(results[0].namaAnak, 'DIAN PRATIWI');
  assert.equal(results[0].jenisUjian, 'Babak Penyisihan');
  assert.equal(results[0].nilaiAkhir, 85);

  assert.equal(results[1].namaAnak, 'REZA MAHENDRA');
  assert.equal(results[1].jenisUjian, 'Babak Final');
  assert.equal(results[1].nilaiAkhir, 95);
  assert.equal(results[1].predikatJuara, 'JUARA 1');
  assert.equal(results[1].noWa, '6281355556666');

  assert.equal(results[2].namaAnak, 'NADIA INLINE');
  assert.equal(results[2].jenisUjian, 'Babak Penyisihan');
  assert.equal(results[2].mataPelajaran, 'Bahasa Inggris');
  assert.equal(results[2].nilaiAkhir, 80);
});

test('synthesizeParticipantsFromExamResults and syncStudentExamUsageFromResults register result-only exam-takers and track usage without loss', () => {
  const results = extractAllExamResultsFromPayload({
    examResults: [
      {
        namaPeserta: 'ARJUNA WIJAYA',
        asalSekolah: 'SMPN 2 MALANG',
        kategori: 'SMP',
        mataPelajaran: 'Matematika',
        jenisUjian: 'Penyisihan',
        nilaiAkhir: 90,
        noWa: '081900001234',
      },
      {
        namaPeserta: 'ARJUNA WIJAYA',
        asalSekolah: 'SMPN 2 MALANG',
        kategori: 'SMP',
        mataPelajaran: 'IPA',
        jenisUjian: 'Simulasi',
        nilaiAkhir: 75,
        noWa: '081900001234',
      },
    ],
  });

  const synthesized = synthesizeParticipantsFromExamResults(results);
  assert.equal(synthesized.length, 1);
  assert.equal(synthesized[0].namaAnak, 'ARJUNA WIJAYA');
  assert.equal(synthesized[0].noWa, '6281900001234');
  assert.equal(synthesized[0].kategoriKelas, 'KATEGORI C (SMP/MTs)');
  assert.match(synthesized[0].pilihanMapel || '', /Matematika/);
  assert.match(synthesized[0].pilihanMapel || '', /IPA/);

  const students: Student[] = [
    {
      idSiswa: 'OSN-ARJUNA',
      timestampDaftar: '2026-12-14T00:00:00.000Z',
      emailWali: '-',
      namaWali: 'WALI ARJUNA',
      noWa: '628190001234',
      namaAnak: 'ARJUNA WIJAYA',
      namaSekolah: 'SMPN 2 MALANG',
      alamat: '-',
      kota: '-',
      kategoriKelas: 'KATEGORI C (SMP/MTs)',
      pilihanMapel: 'Matematika',
      tokenAkses: 'ATMA-ARJUNA01',
      kuotaTerpakai: 0,
      batasKuota: 2,
      kuotaPerMapel: {},
      statusTiketFinal: 'TERKUNCI',
    },
  ];
  const examRows: ExamResult[] = results.map((r, idx) => ({
    idHasil: String(r['idHasil'] || `RES-${idx + 1}`),
    rowIndex: idx + 1,
    timestamp: String(r['timestamp'] || '2026-12-14T00:00:00.000Z'),
    tokenAkses: String(r['tokenAkses'] || ''),
    namaAnak: String(r['namaAnak'] || ''),
    namaSekolah: String(r['namaSekolah'] || ''),
    kota: String(r['kota'] || ''),
    kategoriKelas: String(r['kategoriKelas'] || ''),
    jenisUjian: String(r['jenisUjian'] || ''),
    mataPelajaran: String(r['mataPelajaran'] || ''),
    nilaiAkhir: Number(r['nilaiAkhir'] || 0),
    totalBenar: Number(r['totalBenar'] || 0),
    totalSalah: Number(r['totalSalah'] || 0),
    waktuDetik: Number(r['waktuDetik'] || 0),
    pelanggaranTab: Number(r['pelanggaranTab'] || 0),
    noWa: String(r['noWa'] || ''),
  }));

  const usageSync = syncStudentExamUsageFromResults(students, examRows);
  assert.equal(usageSync.results.length, 2);
  assert.equal(usageSync.results[0].tokenAkses, 'ATMA-ARJUNA01');
  assert.equal(usageSync.results[1].tokenAkses, 'ATMA-ARJUNA01');
  assert.equal(usageSync.students[0].kuotaPerMapel?.['Matematika'], 1);
  // Simulasi does not consume official quota
  assert.equal(usageSync.students[0].kuotaPerMapel?.['IPA'], 0);
  assert.equal(usageSync.students[0].kuotaTerpakai, 1);
  assert.match(usageSync.students[0].pilihanMapel, /IPA/);

  const summary = buildExaminedSummary(usageSync.students, usageSync.results);
  assert.deepEqual(summary, {
    totalStudents: 1,
    totalExamined: 1,
    totalUnexamined: 0,
    totalResults: 2,
  });
});


