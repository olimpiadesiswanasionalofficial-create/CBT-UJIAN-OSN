import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OFFICIAL_PDF_STUDENTS_SEED,
  buildTombstoneKeysForStudent,
  cloneOfficialPdfStudentsSeed,
  deleteSingleStudentAuthoritative,
  deleteStudentsBulkAuthoritative,
  filterIncomingAgainstDeletedTombstones,
  syncResultsWithStudentsAuthoritative,
} from './student-sync-and-delete-utils';
import type { ExamResult, Student } from './cbt-storage';

test('OFFICIAL_PDF_STUDENTS_SEED contains exact 5 participants from attached PDF', () => {
  assert.equal(OFFICIAL_PDF_STUDENTS_SEED.length, 5);
  assert.deepEqual(
    OFFICIAL_PDF_STUDENTS_SEED.map((s) => ({
      nama: s.namaAnak,
      wali: s.namaWali,
      wa: s.noWa,
      token: s.tokenAkses,
      status: s.statusTiketFinal,
    })),
    [
      {
        nama: 'FELICIA AMIRAH LASHIRA ISHAK',
        wali: 'SILVI',
        wa: '6281331204921',
        token: 'OSN-JML4NJ',
        status: 'TERKUNCI',
      },
      {
        nama: 'ESHAL OLIVIA NUGROHO',
        wali: 'TARI PUTRI ANGGRAENI',
        wa: '6285377338105',
        token: 'OSN-BDW2MH',
        status: 'TERKUNCI',
      },
      {
        nama: 'DASTAN YAQUDDUSU AL ANWAR',
        wali: 'CYNTHIA LARASATI',
        wa: '628218161600',
        token: 'OSN-DJVPFK',
        status: 'TERKUNCI',
      },
      {
        nama: 'AISYAH NADIA PUTRI',
        wali: 'ASTUTIK',
        wa: '6285855887914',
        token: 'OSN-6BEJ8M',
        status: 'TERKUNCI',
      },
      {
        nama: 'MEDINA ZAHWA AULIA',
        wali: 'SUSIYANTI',
        wa: '6281578390832',
        token: 'OSN-FZZCE8',
        status: 'TERKUNCI',
      },
    ]
  );
});

test('syncResultsWithStudentsAuthoritative keeps exam results in sync with student profile, ticket, and award updates', () => {
  const students = cloneOfficialPdfStudentsSeed();
  students[0] = {
    ...students[0],
    namaAnak: 'FELICIA UPDATED',
    namaSekolah: 'SD INSAN NURUL FIKRI BARU',
    kota: 'KOTA DEPOK',
    statusTiketFinal: 'AKTIF_LUNAS',
    predikatJuaraAdmin: 'JUARA 1',
  };

  const results: ExamResult[] = [
    {
      idHasil: 'RES-1',
      rowIndex: 2,
      timestamp: '2026-12-09T10:00:00Z',
      tokenAkses: 'osn-jml4nj',
      namaAnak: 'OLD NAME',
      namaSekolah: 'OLD SCHOOL',
      kota: 'OLD CITY',
      kategoriKelas: 'KATEGORI B (SD/MI)',
      jenisUjian: 'Babak Penyisihan',
      mataPelajaran: 'Bahasa Inggris',
      nilaiAkhir: 95,
      totalBenar: 19,
      totalSalah: 1,
      waktuDetik: 600,
      pelanggaranTab: 0,
      statusTiketFinal: 'TERKUNCI',
    },
  ];

  const synced = syncResultsWithStudentsAuthoritative(results, students);
  assert.equal(synced.length, 1);
  assert.equal(synced[0].namaAnak, 'FELICIA UPDATED');
  assert.equal(synced[0].namaSekolah, 'SD INSAN NURUL FIKRI BARU');
  assert.equal(synced[0].kota, 'KOTA DEPOK');
  assert.equal(synced[0].statusTiketFinal, 'AKTIF_LUNAS');
  assert.equal(synced[0].predikatJuaraAdmin, 'JUARA 1');
  assert.equal(synced[0].tokenAkses, 'OSN-JML4NJ');
});

test('deleteSingleStudentAuthoritative deletes by tokenAkses even when idSiswa is stale and cascades linked results', () => {
  const students = cloneOfficialPdfStudentsSeed();
  const results: ExamResult[] = [
    {
      idHasil: 'RES-10',
      rowIndex: 2,
      timestamp: '2026-12-09T10:00:00Z',
      tokenAkses: 'osn-bdw2mh',
      namaAnak: 'ESHAL OLIVIA NUGROHO',
      namaSekolah: 'Tk Budi Utomo',
      kota: 'LAMPUNG',
      kategoriKelas: 'KATEGORI A (PAUD/TK)',
      jenisUjian: 'Simulasi Ujian',
      mataPelajaran: 'Matematika',
      nilaiAkhir: 90,
      totalBenar: 18,
      totalSalah: 2,
      waktuDetik: 500,
      pelanggaranTab: 0,
      noWa: '085377338105',
      statusTiketFinal: 'TERKUNCI',
    },
    {
      idHasil: 'RES-11',
      rowIndex: 3,
      timestamp: '2026-12-09T10:15:00Z',
      tokenAkses: 'OSN-FZZCE8',
      namaAnak: 'MEDINA ZAHWA AULIA',
      namaSekolah: 'Smpn 18 tegal',
      kota: 'KOTA TEGAL',
      kategoriKelas: 'KATEGORI C (SMP/MTs)',
      jenisUjian: 'Simulasi Ujian',
      mataPelajaran: 'Bahasa Indonesia',
      nilaiAkhir: 85,
      totalBenar: 17,
      totalSalah: 3,
      waktuDetik: 520,
      pelanggaranTab: 0,
      noWa: '6281578390832',
      statusTiketFinal: 'TERKUNCI',
    },
  ];

  const out = deleteSingleStudentAuthoritative(students, results, {
    idSiswa: 'STALE-ID-999',
    tokenAkses: 'osn-bdw2mh',
  });

  assert.equal(out.ok, true);
  assert.equal(out.students.length, 4);
  assert.equal(out.removedStudent?.tokenAkses, 'OSN-BDW2MH');
  assert.equal(out.removedResultsCount, 1);
  assert.equal(out.results.length, 1);
  assert.equal(out.results[0].tokenAkses, 'OSN-FZZCE8');
});

test('deleteStudentsBulkAuthoritative removes multiple students by mixed rich targets & string IDs', () => {
  const students: Student[] = cloneOfficialPdfStudentsSeed();
  const results: ExamResult[] = [
    {
      idHasil: 'RES-A',
      rowIndex: 2,
      timestamp: '2026-12-09T10:00:00Z',
      tokenAkses: 'OSN-JML4NJ',
      namaAnak: 'FELICIA AMIRAH LASHIRA ISHAK',
      namaSekolah: 'SD INSAN NURUL FIKRI',
      kota: 'DEPOK',
      kategoriKelas: 'KATEGORI B (SD/MI)',
      jenisUjian: 'Simulasi Ujian',
      mataPelajaran: 'Bahasa Inggris',
      nilaiAkhir: 100,
      totalBenar: 20,
      totalSalah: 0,
      waktuDetik: 300,
      pelanggaranTab: 0,
      statusTiketFinal: 'TERKUNCI',
    },
  ];

  const out = deleteStudentsBulkAuthoritative(students, results, [
    { idSiswa: 'STU-PDF-001', tokenAkses: 'OSN-JML4NJ' },
    'OSN-6BEJ8M',
  ]);

  assert.equal(out.ok, true);
  assert.equal(out.deletedCount, 2);
  assert.equal(out.students.length, 3);
  assert.equal(out.removedResultsCount, 1);
  assert.equal(out.results.length, 0);
});

test('filterIncomingAgainstDeletedTombstones prevents stale external sync from resurrecting manually deleted students', () => {
  const tombstones = new Set(
    buildTombstoneKeysForStudent({ idSiswa: 'STU-PDF-002', tokenAkses: 'OSN-BDW2MH' })
  );
  const filtered = filterIncomingAgainstDeletedTombstones(
    [
      { idPeserta: 'STU-PDF-002', tokenAkses: 'osn-bdw2mh', namaSiswa: 'ESHAL OLIVIA NUGROHO' },
      { idPeserta: 'STU-NEW-999', tokenAkses: 'OSN-NEW999', namaSiswa: 'PESERTA BARU RESMI' },
    ],
    tombstones
  );
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0]['tokenAkses'], 'OSN-NEW999');
});
