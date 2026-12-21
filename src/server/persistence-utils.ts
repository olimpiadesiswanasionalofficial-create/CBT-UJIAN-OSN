import fs from 'node:fs';
import path from 'node:path';

export interface ResolvedStorePaths {
  primaryPath: string;
  backupPath: string;
  mirrorPaths: string[];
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
 * Resolves the safest persistent store location across dev and published production deployments.
 * Priority:
 * 1) Explicit `CBT_STORE_PATH` env var
 * 2) Writable `/data/.cbt-store.json` (persistent volume mount if present)
 * 3) Existing non-empty `.cbt-store.json` in cwd or module-relative workspace root
 * 4) Default `path.join(cwd, '.cbt-store.json')`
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

  const candidates = Array.from(
    new Set(
      [
        envPath ? path.resolve(envPath) : '',
        canWriteDirectory(persistentVolumeDir) ? persistentVolumeStore : '',
        cwdStore,
        moduleRootStore,
        moduleDistRootStore,
      ]
        .filter(Boolean)
        .map(normalizeMirrorPath)
    )
  );

  // If explicit CBT_STORE_PATH is configured, honor it as primary.
  let primaryPath = envPath ? path.resolve(envPath) : '';

  if (!primaryPath) {
    // Prefer persistent /data volume if it already has data OR is writable when cwd has none.
    const existingDataVolume = candidates.find(
      (c) => c === normalizeMirrorPath(persistentVolumeStore) && isNonEmptyFile(c)
    );
    if (existingDataVolume) {
      primaryPath = existingDataVolume;
    } else {
      const firstExisting = candidates.find((c) => isNonEmptyFile(c));
      if (firstExisting) {
        primaryPath = firstExisting;
      } else if (canWriteDirectory(persistentVolumeDir)) {
        primaryPath = normalizeMirrorPath(persistentVolumeStore);
      } else {
        primaryPath = normalizeMirrorPath(cwdStore);
      }
    }
  }

  const backupPath = primaryPath.endsWith('.json')
    ? primaryPath.replace(/\.json$/i, '.backup.json')
    : `${primaryPath}.backup.json`;

  const mirrorSet = new Set<string>();
  if (canWriteDirectory(persistentVolumeDir)) {
    const pvNorm = normalizeMirrorPath(persistentVolumeStore);
    if (pvNorm !== primaryPath) mirrorSet.add(pvNorm);
  }
  const cwdNorm = normalizeMirrorPath(cwdStore);
  if (cwdNorm !== primaryPath && canWriteDirectory(path.dirname(cwdNorm))) {
    mirrorSet.add(cwdNorm);
  }

  return {
    primaryPath,
    backupPath,
    mirrorPaths: Array.from(mirrorSet),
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

