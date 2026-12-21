import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const origCwd = process.cwd();
const backupFixturePath = path.resolve(
  origCwd,
  'public/assets/aistudio/CBT_OSN_Full_Backup_2026-12-15_7e5432d8.json'
);

async function withIsolatedStorage() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cbt-sync-test-'));
  const storePath = path.join(tmpDir, 'store.json');
  process.env['CBT_STORE_PATH'] = storePath;
  process.chdir(tmpDir);
  // Bust module cache isn't needed for a single fresh import per file; use unique query for reload verification
  const mod = await import('./cbt-storage');
  return {
    tmpDir,
    storePath,
    cbtStorage: mod.cbtStorage,
  };
}

test('restoreFullBackup, purgeParticipantsAndCaches, public winners PII stripping, and school batch dedupe', async (t) => {
  const { tmpDir, storePath, cbtStorage } = await withIsolatedStorage();

  t.after(() => {
    cbtStorage.stopPeriodicAutoSync?.();
    process.chdir(origCwd);
    delete process.env['CBT_STORE_PATH'];
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  await t.test('restoreFullBackup loads attached backup, resets wipedAt, leaves zero .pre-restore files', () => {
    const raw = fs.readFileSync(backupFixturePath, 'utf8');
    const payload = JSON.parse(raw.replace(/^\uFEFF/, ''));

    const res = cbtStorage.restoreFullBackup(payload);
    assert.equal(res.status, 'success');
    const state = cbtStorage.getSyncState();
    assert.equal(state.wipedAt, null);
    assert.ok(state.totalStudents > 0, 'Expected restored students > 0');
    assert.ok(state.totalResults > 0, 'Expected restored results > 0');
    assert.ok(state.totalQuestions > 0, 'Expected restored questions > 0');

    const files = fs.readdirSync(tmpDir);
    const preRestore = files.filter((f) => f.includes('.pre-restore'));
    assert.deepEqual(preRestore, [], 'Should not leave .pre-restore files on disk');
  });

  await t.test('restoreFullBackup rolls back in memory on invalid input without losing existing state', () => {
    const before = cbtStorage.getSyncState();
    const res = cbtStorage.restoreFullBackup({ invalid: true });
    assert.equal(res.status, 'error');
    const after = cbtStorage.getSyncState();
    assert.equal(after.totalStudents, before.totalStudents);
    assert.equal(after.totalResults, before.totalResults);
    assert.equal(after.totalQuestions, before.totalQuestions);
  });

  await t.test('getPublicWinnersPayload strips all PII fields', () => {
    const winnersRes = cbtStorage.getPublicWinnersPayload();
    assert.equal(winnersRes.status, 'success');
    assert.ok(Array.isArray(winnersRes.winners));
    assert.ok(winnersRes.winners.length > 0, 'Expected public winner rows after restore');

    const forbiddenKeys = [
      'noWa',
      'emailWali',
      'alamat',
      'nisn',
      'tokenAkses',
      'namaWali',
      'idHasil',
      'rowIndex',
    ];
    for (const row of winnersRes.winners) {
      for (const key of forbiddenKeys) {
        assert.equal(key in row, false, `Public winner row must not include ${key}`);
      }
      assert.equal(typeof row.namaAnak, 'string');
      assert.equal(typeof row.nilaiAkhir, 'number');
      assert.equal(typeof row.isLolos, 'boolean');
    }
  });

  await t.test('purgeParticipantsAndCaches wipes students/results, preserves questions, bumps cacheEpoch, persists wipedAt', () => {
    const before = cbtStorage.getSyncState();
    assert.ok(before.totalStudents > 0);
    assert.ok(before.totalQuestions > 0);

    const emitted: { revision: number; cacheEpoch: number; wipedAt: string | null }[] = [];
    const unsubscribe = cbtStorage.subscribeSyncEvents((s) => {
      emitted.push({ revision: s.revision, cacheEpoch: s.cacheEpoch, wipedAt: s.wipedAt });
    });

    const purgeRes = cbtStorage.purgeParticipantsAndCaches();
    unsubscribe();

    assert.equal(purgeRes.status, 'success');
    const after = cbtStorage.getSyncState();
    assert.equal(after.totalStudents, 0);
    assert.equal(after.totalResults, 0);
    assert.equal(after.totalQuestions, before.totalQuestions);
    assert.ok(after.revision > before.revision, 'Revision must increment');
    assert.ok(after.cacheEpoch > before.cacheEpoch, 'cacheEpoch must increment');
    assert.ok(after.wipedAt && typeof after.wipedAt === 'string', 'wipedAt must be persisted');
    assert.ok(emitted.length >= 1, 'Sync listener must receive purge event');

    // Verify persisted JSON keeps wipedAt and 0 students/results
    const disk = JSON.parse(fs.readFileSync(storePath, 'utf8'));
    assert.equal(disk.students.length, 0);
    assert.equal(disk.results.length, 0);
    assert.equal(disk.questions.length, before.totalQuestions);
    assert.equal(disk.wipedAt, after.wipedAt);
    assert.equal(disk.revision, after.revision);
    assert.equal(disk.cacheEpoch, after.cacheEpoch);

    // Trigger loadFromFile to confirm wiped state survives restart without re-seeding
    (cbtStorage as any).loadFromFile();
    const reloaded = cbtStorage.getSyncState();
    assert.equal(reloaded.totalStudents, 0);
    assert.equal(reloaded.totalResults, 0);
    assert.equal(reloaded.totalQuestions, before.totalQuestions);
    assert.equal(reloaded.wipedAt, after.wipedAt);
  });

  await t.test('registerSchoolBatch deduplicates matching participants and clears wipedAt', () => {
    const res = cbtStorage.registerSchoolBatch({
      pic: {
        namaPic: 'Guru Uji',
        jabatan: 'Pembina',
        noWa: '081234567890',
        email: 'guru@sekolah.id',
        namaSekolah: 'SDN Uji 01',
        kota: 'Surabaya',
        alamat: 'Jl. Uji No. 1',
      },
      siswaList: [
        {
          namaAnak: 'Budi Santoso',
          kategoriKelas: 'B (SD / MI)',
          mataPelajaran: 'Matematika',
          noWa: '081299990001',
        },
        {
          namaAnak: 'Budi Santoso',
          kategoriKelas: 'B (SD / MI)',
          mataPelajaran: 'IPA',
          noWa: '081299990001',
        },
      ],
    });
    assert.equal(res.status, 'success');
    const state = cbtStorage.getSyncState();
    assert.equal(state.wipedAt, null, 'Explicit registration clears wipedAt');
    assert.equal(state.totalStudents, 1, 'Duplicate participant in same school batch must be merged');
  });
});
