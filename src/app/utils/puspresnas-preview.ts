export type PuspresnasPreviewDocType = 'surat_keterangan' | 'laporan_analisis';
export type PuspresnasPreviewViewMode = 'single' | 'all';
export type PuspresnasPreviewZoomMode = 'fit' | 'comfortable' | 'large';
export type PuspresnasSidebarTab = 'info' | 'closing';

export function buildPuspresnasPreviewCacheKey(params: {
  docType: PuspresnasPreviewDocType;
  tokenAkses?: string;
  idSiswa?: string;
  nisn?: string;
  mataPelajaran?: string;
}): string {
  const identity = String(params.tokenAkses || params.idSiswa || 'anon')
    .trim()
    .toUpperCase();
  const cleanNisn = String(params.nisn || '')
    .trim()
    .toUpperCase();
  const cleanMapel = String(params.mataPelajaran || '')
    .trim()
    .toUpperCase();
  return cleanMapel
    ? `${params.docType}|${identity}|${cleanNisn}|${cleanMapel}`
    : `${params.docType}|${identity}|${cleanNisn}`;
}

export function clampPreviewPageIndex(index: number, pageCount: number): number {
  if (!Number.isFinite(pageCount) || pageCount <= 0) return 0;
  const normalized = Math.floor(Number.isFinite(index) ? index : 0);
  if (normalized < 0) return 0;
  if (normalized >= pageCount) return pageCount - 1;
  return normalized;
}

export function stepPreviewPageIndex(
  currentIndex: number,
  delta: number,
  pageCount: number
): number {
  return clampPreviewPageIndex(currentIndex + delta, pageCount);
}

export function getPreviewPageWrapperClass(
  zoom: PuspresnasPreviewZoomMode,
  viewMode: PuspresnasPreviewViewMode
): string {
  if (viewMode === 'single' && zoom === 'fit') {
    return 'w-auto max-w-full flex flex-col items-center';
  }
  if (zoom === 'large') {
    return 'w-full max-w-[920px] flex flex-col items-center';
  }
  return 'w-full max-w-[700px] flex flex-col items-center';
}

export function getPreviewImageClass(
  zoom: PuspresnasPreviewZoomMode,
  viewMode: PuspresnasPreviewViewMode
): string {
  if (viewMode === 'single' && zoom === 'fit') {
    return 'max-h-[calc(92vh-185px)] w-auto max-w-full h-auto block pointer-events-none select-none';
  }
  return 'w-full h-auto block pointer-events-none select-none';
}

export interface NisnValidationResult {
  valid: boolean;
  normalized: string;
  error: string;
}

export function normalizeAndValidateNisn(raw: unknown): NisnValidationResult {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[\s.-]+/g, '');
  if (!cleaned) {
    return {
      valid: false,
      normalized: '',
      error: 'NISN / Nomor Induk Siswa wajib diisi sebelum melakukan closing.',
    };
  }
  if (!/^[A-Za-z0-9]{4,20}$/.test(cleaned)) {
    return {
      valid: false,
      normalized: cleaned,
      error: 'Format NISN / Nomor Induk Siswa tidak valid (gunakan 4–20 digit angka/huruf tanpa simbol).',
    };
  }
  return {
    valid: true,
    normalized: cleaned.toUpperCase(),
    error: '',
  };
}

export function isScreenshotShortcutEvent(e: {
  key?: string;
  code?: string;
  keyCode?: number;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
}): boolean {
  const key = String(e.key || '');
  const lower = key.toLowerCase();
  const code = String(e.code || '');
  if (key === 'PrintScreen' || code === 'PrintScreen' || e.keyCode === 44) {
    return true;
  }
  if (key === 'F12' || e.keyCode === 123) {
    return true;
  }
  if ((e.metaKey || e.ctrlKey) && e.shiftKey && ['3', '4', '5', 's', 'i', 'c', 'j'].includes(lower)) {
    return true;
  }
  if ((e.metaKey || e.ctrlKey) && ['p', 's'].includes(lower)) {
    return true;
  }
  return false;
}
