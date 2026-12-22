import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  isVercelServerlessEnv,
  loadPersistedSnapshotSafe,
  mergePersistedConfigNonDestructive,
  mergePersistedExternalSyncSettingsNonDestructive,
  normalizeVercelApiUrl,
  removeStalePreRestoreFiles,
  resolveAllowedSsrHosts,
  resolveStoreFilePaths,
  writeStoreAtomicWithBackup,
} from './persistence-utils';

test('mergePersistedConfigNonDestructive preserves all previously published config values including REKENING_PEMBAYARAN and empty strings', () => {
  const defaults = {
    ANTI_CHEAT_ENABLED: 'TRUE',
    DURASI_UJIAN_MENIT: '20',
    BATAS_KUOTA_UJIAN: '2',
    REKENING_PEMBAYARAN: 'BCA 555-512-4926 A/N ATMA',
    META_PIXEL_ID: '1813597179968233',
    META_PIXEL_ENABLED: 'TRUE',
    CERT_BG_FINAL: '',
  };

  const saved = {
    ANTI_CHEAT_ENABLED: 'FALSE',
    DURASI_UJIAN_MENIT: '45',
    BATAS_KUOTA_UJIAN: '5',
    REKENING_PEMBAYARAN: 'MANDIRI 123-456-7890 A/N PANITIA PUSAT',
    META_PIXEL_ID: '',
    META_PIXEL_ENABLED: 'FALSE',
    CERT_BG_FINAL: 'https://cdn.example.com/final-bg.png',
  };

  const merged = mergePersistedConfigNonDestructive(defaults, saved);
  assert.equal(merged.ANTI_CHEAT_ENABLED, 'FALSE');
  assert.equal(merged.DURASI_UJIAN_MENIT, '45');
  assert.equal(merged.BATAS_KUOTA_UJIAN, '5');
  assert.equal(merged.REKENING_PEMBAYARAN, 'MANDIRI 123-456-7890 A/N PANITIA PUSAT');
  assert.equal(merged.META_PIXEL_ID, '');
  assert.equal(merged.META_PIXEL_ENABLED, 'FALSE');
  assert.equal(merged.CERT_BG_FINAL, 'https://cdn.example.com/final-bg.png');
});

test('mergePersistedExternalSyncSettingsNonDestructive preserves saved Puspresnas and Bot WA settings', () => {
  const defaults = {
    enabled: true,
    allowCompanionFullAccess: true,
    webhookUrl: 'https://default-bot.run.app/api/external-app/webhook',
    exportUrl: 'https://default-bot.run.app/api/external-app/export',
    puspresnas: {
      enabled: true,
      autoSync: true,
      allowFullReadAccess: true,
      appUrl: 'https://puspresnas-lovat.vercel.app/',
      webhookUrl: 'https://puspresnas-lovat.vercel.app/api/external-app/webhook',
      exportUrl: 'https://puspresnas-lovat.vercel.app/api/external-app/export',
    },
  };

  const saved = {
    enabled: false,
    allowCompanionFullAccess: true,
    webhookUrl: 'https://custom-bot.run.app/api/external-app/webhook',
    exportUrl: 'https://custom-bot.run.app/api/external-app/export',
    puspresnas: {
      enabled: true,
      autoSync: false,
      allowFullReadAccess: true,
      appUrl: 'https://puspresnas-lovat.vercel.app/',
      webhookUrl: '',
      exportUrl: '',
    },
  };

  const merged = mergePersistedExternalSyncSettingsNonDestructive(defaults, saved);
  assert.equal(merged.enabled, false);
  assert.equal(merged.webhookUrl, 'https://custom-bot.run.app/api/external-app/webhook');
  assert.equal(merged.puspresnas.autoSync, false);
  assert.equal(merged.puspresnas.webhookUrl, '');
});

test('writeStoreAtomicWithBackup and loadPersistedSnapshotSafe recover cleanly even when primary file is corrupted', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cbt-persist-test-'));
  try {
    const primaryPath = path.join(tmpDir, '.cbt-store.json');
    const backupPath = path.join(tmpDir, '.cbt-store.backup.json');

    const snapshot = {
      db_initialized: true,
      officialBankVersion: 'atma-2026-v5',
      config: { REKENING_PEMBAYARAN: 'BRI 9999-8888 A/N OSN' },
      questions: [{ idSoal: 'Q-REAL-1', teksSoal: 'Real Soal' }],
      students: [{ idSiswa: 'STU-REAL-1', namaAnak: 'BUDI', tokenAkses: 'OSN-REAL1' }],
      results: [{ idHasil: 'RES-REAL-1', nilaiAkhir: 92 }],
    };

    const wrote = writeStoreAtomicWithBackup(primaryPath, backupPath, snapshot);
    assert.equal(wrote, true);
    assert.equal(fs.existsSync(primaryPath), true);
    assert.equal(fs.existsSync(backupPath), true);

    // Simulate primary corruption during interrupted write
    fs.writeFileSync(primaryPath, '{"db_initialized":true,"students":[corrupted', 'utf8');

    const recovered = loadPersistedSnapshotSafe(primaryPath, backupPath);
    assert.equal(recovered.ok, true);
    if (recovered.ok) {
      assert.equal(recovered.source, backupPath);
      assert.equal((recovered.data['students'] as any[]).length, 1);
      assert.equal((recovered.data['questions'] as any[]).length, 1);
      assert.equal((recovered.data['results'] as any[]).length, 1);
      assert.equal((recovered.data['config'] as any).REKENING_PEMBAYARAN, 'BRI 9999-8888 A/N OSN');
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('resolveStoreFilePaths honors explicit CBT_STORE_PATH and locates existing store in cwd', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cbt-paths-test-'));
  try {
    const customPath = path.join(tmpDir, 'custom-store.json');
    const resolvedCustom = resolveStoreFilePaths({
      env: { CBT_STORE_PATH: customPath },
      cwd: tmpDir,
      moduleDir: tmpDir,
    });
    assert.equal(resolvedCustom.primaryPath, path.resolve(customPath));
    assert.equal(resolvedCustom.backupPath, path.resolve(customPath).replace(/\.json$/i, '.backup.json'));

    const cwdStore = path.join(tmpDir, '.cbt-store.json');
    fs.writeFileSync(cwdStore, JSON.stringify({ students: [], questions: [], results: [] }), 'utf8');
    const resolvedCwd = resolveStoreFilePaths({
      env: {},
      cwd: tmpDir,
      moduleDir: tmpDir,
    });
    assert.equal(resolvedCwd.primaryPath, path.resolve(cwdStore));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('loadPersistedSnapshotSafe strips UTF-8 BOM and removeStalePreRestoreFiles cleans legacy pre-restore files only', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cbt-bom-cleanup-test-'));
  try {
    const primaryPath = path.join(tmpDir, '.cbt-store.json');
    const backupPath = path.join(tmpDir, '.cbt-store.backup.json');
    const stale1 = path.join(tmpDir, '.cbt-store.pre-restore.json');
    const stale2 = path.join(tmpDir, '.cbt-store.pre-restore.12345.json');
    const keepFile = path.join(tmpDir, '.cbt-store.keep.json');

    fs.writeFileSync(
      primaryPath,
      `\uFEFF${JSON.stringify({ questions: [{ idSoal: 'Q1' }], students: [], results: [] })}`,
      'utf8'
    );
    fs.writeFileSync(stale1, '{}', 'utf8');
    fs.writeFileSync(stale2, '{}', 'utf8');
    fs.writeFileSync(keepFile, '{}', 'utf8');

    const loaded = loadPersistedSnapshotSafe(primaryPath, backupPath);
    assert.equal(loaded.ok, true);
    if (loaded.ok) {
      assert.equal((loaded.data['questions'] as any[]).length, 1);
    }

    const removedCount = removeStalePreRestoreFiles([primaryPath, backupPath]);
    assert.equal(removedCount, 2);
    assert.equal(fs.existsSync(stale1), false);
    assert.equal(fs.existsSync(stale2), false);
    assert.equal(fs.existsSync(keepFile), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('resolveStoreFilePaths uses writable tmpdir and keeps bundled store as read-only seed on Vercel', () => {
  const cwdDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cbt-vercel-cwd-'));
  const tmpTargetDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cbt-vercel-tmp-'));
  try {
    const bundledStore = path.join(cwdDir, '.cbt-store.json');
    fs.writeFileSync(bundledStore, JSON.stringify({ students: [], questions: [], results: [] }), 'utf8');

    const resolved = resolveStoreFilePaths({
      env: { VERCEL: '1', TMPDIR: tmpTargetDir },
      cwd: cwdDir,
      moduleDir: cwdDir,
    });

    assert.equal(resolved.primaryPath, path.resolve(tmpTargetDir, '.cbt-store.json'));
    assert.equal(resolved.backupPath, path.resolve(tmpTargetDir, '.cbt-store.backup.json'));
    assert.deepEqual(resolved.mirrorPaths, []);
    assert.ok(resolved.seedFilePaths?.includes(path.resolve(bundledStore)));
  } finally {
    fs.rmSync(cwdDir, { recursive: true, force: true });
    fs.rmSync(tmpTargetDir, { recursive: true, force: true });
  }
});

test('normalizeVercelApiUrl restores rewritten admin login and preserves query params', () => {
  assert.equal(normalizeVercelApiUrl('/api/index?__api_path=admin/login'), '/api/admin/login');
  assert.equal(
    normalizeVercelApiUrl('/api/index.mjs?__api_path=admin/data&_t=1700000000'),
    '/api/admin/data?_t=1700000000'
  );
  assert.equal(
    normalizeVercelApiUrl('/api/index?__api_path=students/export-contacts&stage=final&format=csv'),
    '/api/students/export-contacts?stage=final&format=csv'
  );
});

test('normalizeVercelApiUrl handles empty path, traversal segments, and direct /api URLs', () => {
  assert.equal(normalizeVercelApiUrl('/api/index?__api_path='), '/api');
  assert.equal(normalizeVercelApiUrl('/api/index'), '/api');
  assert.equal(
    normalizeVercelApiUrl('/api/index?__api_path=../../etc/passwd'),
    '/api/etc/passwd'
  );
  assert.equal(normalizeVercelApiUrl('/api/admin/login'), '/api/admin/login');
  assert.equal(
    normalizeVercelApiUrl('/api/public/winners?mapel=Matematika'),
    '/api/public/winners?mapel=Matematika'
  );
  assert.equal(
    normalizeVercelApiUrl('/api/index?__api_path=user-guide.pdf'),
    '/api/user-guide.pdf'
  );
});

test('isVercelServerlessEnv detects Vercel and Lambda runtime env vars only', () => {
  assert.equal(isVercelServerlessEnv({}), false);
  assert.equal(isVercelServerlessEnv({ NODE_ENV: 'production' }), false);
  assert.equal(isVercelServerlessEnv({ VERCEL: '1' }), true);
  assert.equal(isVercelServerlessEnv({ VERCEL_ENV: 'production' }), true);
  assert.equal(isVercelServerlessEnv({ AWS_LAMBDA_FUNCTION_NAME: 'fn' }), true);
});

test('resolveAllowedSsrHosts allows local, Cloud Run, Vercel, and configured env hostnames without wildcard', () => {
  const hosts = resolveAllowedSsrHosts({
    APP_URL: 'https://my-atma-osn.run.app/subpath',
    VERCEL_PROJECT_PRODUCTION_URL: 'cbt-ujian-osn.vercel.app',
    NG_ALLOWED_HOSTS: 'portal.osn.example.id, *, https://ujian.osn.example.id:443',
  });
  assert.equal(hosts.includes('*'), false);
  assert.ok(hosts.includes('localhost'));
  assert.ok(hosts.includes('127.0.0.1'));
  assert.ok(hosts.includes('*.run.app'));
  assert.ok(hosts.includes('*.vercel.app'));
  assert.ok(hosts.includes('my-atma-osn.run.app'));
  assert.ok(hosts.includes('cbt-ujian-osn.vercel.app'));
  assert.ok(hosts.includes('portal.osn.example.id'));
  assert.ok(hosts.includes('ujian.osn.example.id'));
});


