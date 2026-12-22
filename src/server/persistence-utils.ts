import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function isVercelServerlessEnv(
  env: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(
    String(env['VERCEL'] || '').trim() ||
      String(env['VERCEL_ENV'] || '').trim() ||
      String(env['AWS_LAMBDA_FUNCTION_NAME'] || '').trim()
  );
}

/**
 * Restores the original `/api/...` URL when Vercel rewrites `/api/(.*)` to
 * `/api/index?__api_path=$1`, while preserving query parameters and rejecting
 * path-traversal segments.
 */
export function normalizeVercelApiUrl(rawUrl: string | undefined): string {
  const input = String(rawUrl || '/').trim() || '/';
  let parsed: URL;
  try {
    parsed = new URL(input, 'http://localhost');
  } catch {
    return input.startsWith('/') ? input : `/${input}`;
  }

  const pathname = parsed.pathname.replace(/\/{2,}/g, '/');
  const isIndexEntry = pathname === '/api/index' || pathname === '/api/index.mjs';

  if (isIndexEntry && parsed.searchParams.has('__api_path')) {
    const rawSubPath = parsed.searchParams.get('__api_path') || '';
    parsed.searchParams.delete('__api_path');

    const safeSegments = rawSubPath
      .replace(/\\/g, '/')
      .split('/')
      .filter((seg) => seg !== '' && seg !== '.' && seg !== '..');

    const restoredPath = safeSegments.length > 0 ? `/api/${safeSegments.join('/')}` : '/api';
    const remainingQuery = parsed.searchParams.toString();
    return remainingQuery ? `${restoredPath}?${remainingQuery}` : restoredPath;
  }

  if (pathname === '/api/index' || pathname === '/api/index.mjs') {
    const remainingQuery = parsed.searchParams.toString();
    return remainingQuery ? `/api?${remainingQuery}` : '/api';
  }

  const query = parsed.searchParams.toString();
  return query ? `${pathname}?${query}` : pathname;
}

/**
 * Computes the safe list of allowed hostnames for AngularNodeAppEngine SSR
 * across local dev, AI Studio Publish (Cloud Run), and Vercel deployments.
 */
export function resolveAllowedSsrHosts(
  env: Record<string, string | undefined> = process.env
): string[] {
  const hostSet = new Set<string>([
    'localhost',
    '127.0.0.1',
    '0.0.0.0',
    '::1',
    '[::1]',
    '*.run.app',
    '*.a.run.app',
    '*.cloud.run',
    '*.googleusercontent.com',
    '*.ai.studio',
    '*.aistudio.google.com',
    '*.vercel.app',
    '*.vercel.sh',
    '*.web.app',
    '*.firebaseapp.com',
  ]);

  const addHostFromUrlOrName = (raw: string | undefined) => {
    const val = String(raw || '').trim();
    if (!val) return;
    try {
      const parsed = new URL(val.includes('://') ? val : `https://${val}`);
      if (parsed.hostname) {
        hostSet.add(parsed.hostname.toLowerCase());
      }
    } catch {
      const cleaned = val.split('/')[0]?.split(':')[0]?.trim().toLowerCase();
      if (cleaned && cleaned !== '*') {
        hostSet.add(cleaned);
      }
    }
  };

  addHostFromUrlOrName(env['APP_URL']);
  addHostFromUrlOrName(env['VERCEL_URL']);
  addHostFromUrlOrName(env['VERCEL_PROJECT_PRODUCTION_URL']);
  addHostFromUrlOrName(env['VERCEL_BRANCH_URL']);

  const extraHosts = String(env['NG_ALLOWED_HOSTS'] || '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);
  for (const h of extraHosts) {
    if (h === '*') continue;
    addHostFromUrlOrName(h);
  }

  return Array.from(hostSet);
}

export interface ResolvedStorePaths {
  primaryPath: string;
  backupPath: string;
  mirrorPaths: string[];
  seedFilePaths?: string[];
}

export function normalizeMirrorPath(p: string): string {
  return path.resolve(p);
}

export function canWriteDirectory(dirPath: string): boolean {
  try {
    if (!fs.existsSync(dirPath)) return false;
    fs.accessSync(dirPath, fs.constants.W_OK | fs.constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

export function isNonEmptyFile(filePath: string): boolean {
  try {
    if (!fs.existsSync(filePath)) return false;
    const stat = fs.statSync(filePath);
    return stat.isFile() && stat.size > 2;
  } catch {
    return false;
  }
}

/**
 * Resolves the safest persistent store location across dev, Cloud Run, and Vercel serverless deployments.
 * Priority:
 * 1) Explicit `CBT_STORE_PATH` env var
 * 2) Writable `/data/.cbt-store.json` (persistent volume mount if present)
 * 3) On Vercel serverless (read-only `/var/task`), writable tmpdir store seeded from bundled `.cbt-store.json`
 * 4) Existing non-empty `.cbt-store.json` in cwd or module-relative workspace root
 * 5) Default `path.join(cwd, '.cbt-store.json')`
 */
export function resolveStoreFilePaths(options?: {
  env?: Record<string, string | undefined>;
  cwd?: string;
  moduleDir?: string;
}): ResolvedStorePaths {
  const env = options?.env ?? process.env;
  const cwd = options?.cwd ?? process.cwd();
  const moduleDir = options?.moduleDir ?? path.dirname(new URL(import.meta.url).pathname);

  const envPath = String(env['CBT_STORE_PATH'] || '').trim();
  const persistentVolumeDir = '/data';
  const persistentVolumeStore = path.join(persistentVolumeDir, '.cbt-store.json');
  const cwdStore = path.join(cwd, '.cbt-store.json');
  const moduleRootStore = path.resolve(moduleDir, '../../.cbt-store.json');
  const moduleDistRootStore = path.resolve(moduleDir, '../../../.cbt-store.json');

  const bundledSeedCandidates = Array.from(
    new Set([cwdStore, moduleRootStore, moduleDistRootStore].map(normalizeMirrorPath))
  );

  const candidates = Array.from(
    new Set(
      [
        envPath ? path.resolve(envPath) : '',
        canWriteDirectory(persistentVolumeDir) ? persistentVolumeStore : '',
        ...bundledSeedCandidates,
      ]
        .filter(Boolean)
        .map(normalizeMirrorPath)
    )
  );

  const isVercel = isVercelServerlessEnv(env);
  const writableDataDir = canWriteDirectory(persistentVolumeDir);

  // If explicit CBT_STORE_PATH is configured, honor it as primary.
  let primaryPath = envPath ? path.resolve(envPath) : '';
  let seedFilePaths: string[] = [];

  if (!primaryPath) {
    // Prefer persistent /data volume if it already has data OR is writable when cwd has none.
    const existingDataVolume = candidates.find(
      (c) => c === normalizeMirrorPath(persistentVolumeStore) && isNonEmptyFile(c)
    );
    if (existingDataVolume) {
      primaryPath = existingDataVolume;
    } else if (writableDataDir) {
      const firstExisting = candidates.find((c) => isNonEmptyFile(c));
      if (firstExisting && !isVercel) {
        primaryPath = firstExisting;
      } else {
        primaryPath = normalizeMirrorPath(persistentVolumeStore);
        seedFilePaths = bundledSeedCandidates.filter((c) => c !== primaryPath && isNonEmptyFile(c));
      }
    } else if (isVercel) {
      const tmpDir = String(env['TMPDIR'] || os.tmpdir()).trim() || '/tmp';
      primaryPath = normalizeMirrorPath(path.join(tmpDir, '.cbt-store.json'));
      seedFilePaths = bundledSeedCandidates.filter((c) => c !== primaryPath && isNonEmptyFile(c));
    } else {
      const firstExisting = candidates.find((c) => isNonEmptyFile(c));
      primaryPath = firstExisting || normalizeMirrorPath(cwdStore);
    }
  }

  const backupPath = primaryPath.endsWith('.json')
    ? primaryPath.replace(/\.json$/i, '.backup.json')
    : `${primaryPath}.backup.json`;

  const mirrorSet = new Set<string>();
  if (writableDataDir) {
    const pvNorm = normalizeMirrorPath(persistentVolumeStore);
    if (pvNorm !== primaryPath) mirrorSet.add(pvNorm);
  }
  const cwdNorm = normalizeMirrorPath(cwdStore);
  if (!isVercel && cwdNorm !== primaryPath && canWriteDirectory(path.dirname(cwdNorm))) {
    mirrorSet.add(cwdNorm);
  }

  return {
    primaryPath,
    backupPath,
    mirrorPaths: Array.from(mirrorSet),
    seedFilePaths,
  };
}

export function isValidStoreSnapshot(parsed: unknown): parsed is Record<string, unknown> {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
  const obj = parsed as Record<string, unknown>;
  return (
    Array.isArray(obj['questions']) ||
    Array.isArray(obj['students']) ||
    Array.isArray(obj['results']) ||
    (Boolean(obj['config']) && typeof obj['config'] === 'object')
  );
}

/**
 * Merges persisted config onto defaultConfig WITHOUT overwriting any saved setting
 * (including customized REKENING_PEMBAYARAN, META_PIXEL_ID, durations, schedules, or intentionally empty strings).
 */
export function mergePersistedConfigNonDestructive<T extends Record<string, any>>(
  defaultConfig: T,
  savedConfig: unknown
): T {
  const merged: Record<string, any> = { ...defaultConfig };
  if (!savedConfig || typeof savedConfig !== 'object' || Array.isArray(savedConfig)) {
    return merged as T;
  }
  const saved = savedConfig as Record<string, unknown>;
  for (const key of Object.keys(defaultConfig)) {
    if (Object.prototype.hasOwnProperty.call(saved, key) && saved[key] !== undefined && saved[key] !== null) {
      merged[key] = saved[key];
    }
  }
  return merged as T;
}

/**
 * Merges external sync settings without resetting saved URLs, toggles, or Puspresnas config.
 */
export function mergePersistedExternalSyncSettingsNonDestructive<T extends Record<string, any>>(
  defaultSettings: T,
  savedSettings: unknown
): T {
  if (!savedSettings || typeof savedSettings !== 'object' || Array.isArray(savedSettings)) {
    return { ...defaultSettings };
  }
  const saved = savedSettings as Record<string, unknown>;
  const defPusp =
    defaultSettings['puspresnas'] && typeof defaultSettings['puspresnas'] === 'object'
      ? (defaultSettings['puspresnas'] as Record<string, unknown>)
      : {};
  const rawPusp =
    saved['puspresnas'] && typeof saved['puspresnas'] === 'object' && !Array.isArray(saved['puspresnas'])
      ? (saved['puspresnas'] as Record<string, unknown>)
      : {};

  return {
    ...defaultSettings,
    enabled: typeof saved['enabled'] === 'boolean' ? saved['enabled'] : defaultSettings['enabled'],
    allowCompanionFullAccess:
      typeof saved['allowCompanionFullAccess'] === 'boolean'
        ? saved['allowCompanionFullAccess']
        : defaultSettings['allowCompanionFullAccess'],
    webhookUrl:
      typeof saved['webhookUrl'] === 'string' && saved['webhookUrl'].trim() !== ''
        ? saved['webhookUrl']
        : defaultSettings['webhookUrl'],
    exportUrl:
      typeof saved['exportUrl'] === 'string' && saved['exportUrl'].trim() !== ''
        ? saved['exportUrl']
        : defaultSettings['exportUrl'],
    puspresnas: {
      ...defPusp,
      enabled: typeof rawPusp['enabled'] === 'boolean' ? rawPusp['enabled'] : defPusp['enabled'],
      autoSync: typeof rawPusp['autoSync'] === 'boolean' ? rawPusp['autoSync'] : defPusp['autoSync'],
      allowFullReadAccess:
        typeof rawPusp['allowFullReadAccess'] === 'boolean'
          ? rawPusp['allowFullReadAccess']
          : defPusp['allowFullReadAccess'],
      appUrl: typeof rawPusp['appUrl'] === 'string' ? rawPusp['appUrl'] : defPusp['appUrl'],
      webhookUrl: typeof rawPusp['webhookUrl'] === 'string' ? rawPusp['webhookUrl'] : defPusp['webhookUrl'],
      exportUrl: typeof rawPusp['exportUrl'] === 'string' ? rawPusp['exportUrl'] : defPusp['exportUrl'],
    },
  } as T;
}

export function loadPersistedSnapshotSafe(
  primaryPath: string,
  backupPath: string,
  fallbackMirrorPaths: string[] = []
): { ok: true; source: string; data: Record<string, unknown> } | { ok: false } {
  const tryRead = (filePath: string): Record<string, unknown> | null => {
    try {
      if (!fs.existsSync(filePath)) return null;
      const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
      if (!raw || raw.trim().length < 2) return null;
      const parsed = JSON.parse(raw);
      return isValidStoreSnapshot(parsed) ? parsed : null;
    } catch {
      return null;
    }
  };

  const candidates = [primaryPath, backupPath, ...fallbackMirrorPaths];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const data = tryRead(candidate);
    if (data) {
      return { ok: true, source: candidate, data };
    }
  }
  return { ok: false };
}

let atomicTmpSeq = 0;

export function atomicWriteJsonFile(targetPath: string, serialized: string): boolean {
  try {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    atomicTmpSeq = (atomicTmpSeq + 1) % 1_000_000;
    const tmpPath = `${targetPath}.tmp-${process.pid}-${Date.now()}-${atomicTmpSeq}`;
    fs.writeFileSync(tmpPath, serialized, 'utf8');
    fs.renameSync(tmpPath, targetPath);
    return true;
  } catch {
    return false;
  }
}

export function writeStoreAtomicWithBackup(
  primaryPath: string,
  backupPath: string,
  payload: Record<string, unknown>,
  mirrorPaths: string[] = []
): boolean {
  if (!isValidStoreSnapshot(payload)) return false;
  const serialized = JSON.stringify(payload, null, 2);
  const okPrimary = atomicWriteJsonFile(primaryPath, serialized);
  if (okPrimary && backupPath && backupPath !== primaryPath) {
    atomicWriteJsonFile(backupPath, serialized);
  }
  for (const mirror of mirrorPaths) {
    if (mirror && mirror !== primaryPath && mirror !== backupPath) {
      atomicWriteJsonFile(mirror, serialized);
    }
  }
  return okPrimary;
}

export function removeStalePreRestoreFiles(filePaths: string[]): number {
  const dirs = new Set<string>();
  for (const p of filePaths) {
    if (!p || typeof p !== 'string') continue;
    dirs.add(path.dirname(path.resolve(p)));
  }

  let removed = 0;
  for (const dir of dirs) {
    try {
      if (!fs.existsSync(dir)) continue;
      for (const entry of fs.readdirSync(dir)) {
        if (/\.pre-restore(?:\.[^/\\]+)?\.json$/i.test(entry)) {
          try {
            fs.unlinkSync(path.join(dir, entry));
            removed++;
          } catch {
            // ignore individual unlink failures
          }
        }
      }
    } catch {
      // ignore unreadable directories
    }
  }
  return removed;
}

