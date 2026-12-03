export const DEFAULT_META_PIXEL_ID = '1813597179968233';
export const OFFICIAL_FINAL_TICKET_BANK = 'BCA 555-512-4926 A/N ATMA';
export const FINAL_TICKET_PRICE_IDR = 99000;

const PII_PARAM_KEYS = new Set([
  'email',
  'wali_email',
  'wali_nama',
  'student_name',
  'nama_anak',
  'namaanak',
  'daftar_anak',
  'no_wa',
  'nowa',
  'phone',
  'telepon',
  'token',
  'pic'
]);

export function sanitizePixelParams(params: Record<string, any> = {}): Record<string, any> {
  const sanitized: Record<string, any> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    if (PII_PARAM_KEYS.has(key.toLowerCase())) continue;
    sanitized[key] = value;
  }
  return sanitized;
}

export function buildViewContentParams(customParams: Record<string, any> = {}): Record<string, any> {
  return sanitizePixelParams({
    content_name: 'Portal CBT Olimpiade Siswa Nasional',
    content_category: 'Portal Ujian CBT Online',
    content_ids: ['PORTAL-CBT-OSN'],
    content_type: 'product_group',
    value: 0,
    currency: 'IDR',
    source: 'Kunjungan Website / Portal Beranda',
    ...customParams
  });
}

export function buildCompleteRegistrationParams(customParams: Record<string, any> = {}): Record<string, any> {
  return sanitizePixelParams({
    content_name: 'Pendaftaran Siswa OSN',
    content_category: 'Pendaftaran Olimpiade OSN',
    status: true,
    value: 0,
    currency: 'IDR',
    source: 'Form Pendaftaran Peserta',
    ...customParams
  });
}

export function buildInitiateCheckoutParams(customParams: Record<string, any> = {}): Record<string, any> {
  return sanitizePixelParams({
    content_name: 'Tiket Babak Final OSN',
    content_category: 'Tiket Babak Final',
    content_ids: ['TIKET-FINAL-OSN'],
    content_type: 'product',
    value: FINAL_TICKET_PRICE_IDR,
    currency: 'IDR',
    num_items: 1,
    bank: OFFICIAL_FINAL_TICKET_BANK,
    source: 'Klik Salin No. Rek Babak Final',
    ...customParams
  });
}

export function buildAddToCartParams(customParams: Record<string, any> = {}): Record<string, any> {
  return sanitizePixelParams({
    content_name: 'Tiket Babak Final OSN',
    content_category: 'Tiket Babak Final',
    content_ids: ['TIKET-FINAL-OSN'],
    content_type: 'product',
    value: FINAL_TICKET_PRICE_IDR,
    currency: 'IDR',
    num_items: 1,
    source: 'Klik Konfirmasi Bukti Transfer Admin',
    ...customParams
  });
}

export function buildPurchaseParams(
  value = FINAL_TICKET_PRICE_IDR,
  currency = 'IDR',
  customParams: Record<string, any> = {}
): Record<string, any> {
  const numericValue = Number.isFinite(Number(value)) ? Number(value) : FINAL_TICKET_PRICE_IDR;
  return sanitizePixelParams({
    content_name: 'Tiket Babak Final OSN',
    content_category: 'Tiket Babak Final',
    content_ids: ['TIKET-FINAL-OSN'],
    content_type: 'product',
    value: numericValue,
    currency: currency || 'IDR',
    nominal_display: `IDR ${numericValue.toLocaleString('id-ID')}`,
    num_items: 1,
    source: 'Akses Babak Final Aktif & Terbuka',
    ...customParams
  });
}

export function shouldTrackFinalPurchase(jenisUjian?: string, statusTiketFinal?: string): boolean {
  const isFinal = String(jenisUjian || '').toLowerCase().includes('final');
  const isPaid = String(statusTiketFinal || '').trim().toUpperCase() === 'AKTIF_LUNAS';
  return isFinal && isPaid;
}

export function buildPurchaseEventKey(token?: string, jenisUjian?: string): string {
  const cleanToken = String(token || '').trim().toUpperCase();
  const cleanStage = String(jenisUjian || 'Babak Final').trim().toUpperCase();
  return `${cleanToken}::${cleanStage}`;
}
