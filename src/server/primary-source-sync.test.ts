import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRIMARY_CBT_ORIGIN,
  shouldPullFromPrimarySource,
  mergeAuthoritativePrimaryPayload,
} from './primary-source-sync.ts';
import type { ExamResult, Student } from './cbt-storage.ts';

test('shouldPullFromPrimarySource enables mirror sync only in dev/preview and never in production or self-host', () => {
  assert.equal(DEFAULT_PRIMARY_CBT_ORIGIN, 'https://ujiancbt.ai.studio');

  // Dev AI Studio container pulls from primary
  assert.equal(
    shouldPullFromPrimarySource({
      env: {
        NODE_ENV: 'development',
        K_SERVICE: 'ais-dev-uf5mp6pxhngl4cbmixfaxr',
        APP_URL: 'https://ais-dev-uf5mp6pxhngl4cbmixfaxr-236867325695.asia-east1.run.app',
      },
    }),
    true
  );

  // Published production Cloud Run container NEVER pulls from itself
  assert.equal(
    shouldPullFromPrimarySource({
      env: {
        NODE_ENV: 'production',
        K_SERVICE: 'cbt-osn-prod',
        APP_URL: 'https://ujiancbt.ai.studio',
      },
    }),
    false
  );

  // Request targeting primary host itself NEVER self-syncs even if NODE_ENV=development
  assert.equal(
    shouldPullFromPrimarySource({
      env: { NODE_ENV: 'development' },
      requestHost: 'ujiancbt.ai.studio',
    }),
    false
  );

  // Explicit off switch disables sync
  assert.equal(
    shouldPullFromPrimarySource({
      env: { NODE_ENV: 'development', PRIMARY_CBT_SYNC_ENABLED: 'false' },
    }),
    false
  );

  // Production host without ais-dev prefix stays authoritative
  assert.equal(
    shouldPullFromPrimarySource({
      env: { NODE_ENV: 'production', K_SERVICE: 'service-prod-123', APP_URL: 'https://service-prod-123.run.app' },
    }),
    false
  );
});

test('mergeAuthoritativePrimaryPayload mirrors primary truth while preserving local waktuDetik and participant NISN', () => {
  const localStudents: Student[] = [
    {
      idSiswa: 'STU-LOCAL-ONLY',
      timestampDaftar: '2026-12-10T00:00:00.000Z',
      emailWali: 'old@example.com',
      namaWali: 'OLD',
      noWa: '628111111111',
      namaAnak: 'STALE LOCAL',
      namaSekolah: 'SD Lama',
      alamat: '-',
      kota: 'JAKARTA',
      kategoriKelas: 'KATEGORI B (SD/MI)',
      pilihanMapel: 'Matematika',
      tokenAkses: 'OSN-STALE',
      kuotaTerpakai: 0,
      batasKuota: 2,
      statusTiketFinal: 'TERKUNCI',
    },
  ];
  const localResults: ExamResult[] = [
    {
      idHasil: 'RES-1',
      rowIndex: 1,
      timestamp: '2026-12-24T04:31:41.873Z',
      tokenAkses: 'OSN-BDTC6H',
      namaAnak: 'IQLIMA',
      namaSekolah: 'TKIT Salsabila',
      kota: 'KOTA SERANG',
      kategoriKelas: 'KATEGORI A (PAUD/TK)',
      jenisUjian: 'Babak Penyisihan',
      mataPelajaran: 'Matematika',
      nilaiAkhir: 100,
      totalBenar: 20,
      totalSalah: 0,
      waktuDetik: 420,
      pelanggaranTab: 0,
    },
  ];

  const merged = mergeAuthoritativePrimaryPayload(
    {
      status: 'success',
      students: [
        {
          idSiswa: 'STU-1',
          timestampDaftar: '2026-12-13T09:43:00.000Z',
          emailWali: 'oriza@example.com',
          namaWali: 'ORIZA NURWANTI',
          noWa: '6287809594204',
          namaAnak: 'IQLIMA',
          namaSekolah: 'TKIT Salsabila',
          alamat: '-',
          kota: 'KOTA SERANG',
          kategoriKelas: 'KATEGORI A (PAUD/TK)',
          pilihanMapel: 'Matematika',
          tokenAkses: 'OSN-BDTC6H',
          kuotaTerpakai: 1,
          batasKuota: 2,
          statusTiketFinal: 'TERKUNCI',
        },
      ],
      participants: [
        {
          idPeserta: 'STU-1',
          tokenAkses: 'OSN-BDTC6H',
          nisn: '3172288013',
          sumberDaftar: 'CBT_PORTAL',
        },
      ],
      results: [
        {
          idHasil: 'RES-1',
          rowIndex: 1,
          timestamp: '2026-12-24T04:31:41.873Z',
          tokenAkses: 'OSN-BDTC6H',
          namaAnak: 'IQLIMA',
          namaSekolah: 'TKIT Salsabila',
          kota: 'KOTA SERANG',
          kategoriKelas: 'KATEGORI A (PAUD/TK)',
          jenisUjian: 'Babak Penyisihan',
          mataPelajaran: 'Matematika',
          nilaiAkhir: 100,
          totalBenar: 20,
          totalSalah: 0,
          pelanggaranTab: 0,
        },
      ],
    },
    localStudents,
    localResults
  );

  assert.equal(merged.ok, true);
  assert.equal(merged.changed, true);
  assert.equal(merged.students.length, 1);
  assert.equal(merged.students[0].tokenAkses, 'OSN-BDTC6H');
  assert.equal(merged.students[0].nisn, '3172288013');
  assert.equal(merged.results.length, 1);
  assert.equal(merged.results[0].waktuDetik, 420);
  assert.equal(merged.results[0].nisn, '3172288013');

  // Empty payload refused safely
  const refused = mergeAuthoritativePrimaryPayload({ students: [], results: [] }, localStudents, localResults);
  assert.equal(refused.ok, false);
  assert.equal(refused.students, localStudents);
});
