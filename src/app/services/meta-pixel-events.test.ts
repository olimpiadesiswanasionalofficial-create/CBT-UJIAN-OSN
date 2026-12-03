import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_META_PIXEL_ID,
  FINAL_TICKET_PRICE_IDR,
  OFFICIAL_FINAL_TICKET_BANK,
  buildAddToCartParams,
  buildCompleteRegistrationParams,
  buildInitiateCheckoutParams,
  buildPurchaseEventKey,
  buildPurchaseParams,
  buildViewContentParams,
  sanitizePixelParams,
  shouldTrackFinalPurchase
} from './meta-pixel-events';

test('default Meta Pixel ID and Final ticket constants match official configuration', () => {
  assert.equal(DEFAULT_META_PIXEL_ID, '1813597179968233');
  assert.equal(FINAL_TICKET_PRICE_IDR, 99000);
  assert.equal(OFFICIAL_FINAL_TICKET_BANK, 'BCA 555-512-4926 A/N ATMA');
});

test('all 5 standard Meta Pixel event payloads include valid required parameters and strip PII', () => {
  const vc = buildViewContentParams({ wali_email: 'secret@example.com' });
  assert.equal(vc['currency'], 'IDR');
  assert.equal(vc['value'], 0);
  assert.deepEqual(vc['content_ids'], ['PORTAL-CBT-OSN']);
  assert.equal('wali_email' in vc, false);

  const reg = buildCompleteRegistrationParams({
    wali_nama: 'Budi',
    wali_email: 'budi@mail.com',
    daftar_anak: 'Ani',
    jumlah_peserta: 2,
    kota: 'BANDUNG'
  });
  assert.equal(reg['status'], true);
  assert.equal(reg['currency'], 'IDR');
  assert.equal(reg['value'], 0);
  assert.equal(reg['jumlah_peserta'], 2);
  assert.equal(reg['kota'], 'BANDUNG');
  assert.equal('wali_email' in reg, false);
  assert.equal('wali_nama' in reg, false);
  assert.equal('daftar_anak' in reg, false);

  const ic = buildInitiateCheckoutParams({ student_name: 'Siti', token: 'OSN-123' });
  assert.equal(ic['value'], 99000);
  assert.equal(ic['currency'], 'IDR');
  assert.equal(ic['num_items'], 1);
  assert.equal(ic['bank'], OFFICIAL_FINAL_TICKET_BANK);
  assert.equal('student_name' in ic, false);
  assert.equal('token' in ic, false);

  const atc = buildAddToCartParams({ student_name: 'Siti' });
  assert.equal(atc['value'], 99000);
  assert.equal(atc['currency'], 'IDR');
  assert.deepEqual(atc['content_ids'], ['TIKET-FINAL-OSN']);
  assert.equal('student_name' in atc, false);

  const pur = buildPurchaseParams(99000, 'IDR', {
    student_name: 'Ahmad',
    kategori: 'KATEGORI B (SD/MI)',
    mapel: 'Matematika'
  });
  assert.equal(pur['value'], 99000);
  assert.equal(pur['currency'], 'IDR');
  assert.equal(pur['content_type'], 'product');
  assert.deepEqual(pur['content_ids'], ['TIKET-FINAL-OSN']);
  assert.equal(pur['kategori'], 'KATEGORI B (SD/MI)');
  assert.equal(pur['mapel'], 'Matematika');
  assert.equal('student_name' in pur, false);
});

test('shouldTrackFinalPurchase triggers strictly for paid Babak Final access', () => {
  assert.equal(shouldTrackFinalPurchase('Babak Final', 'AKTIF_LUNAS'), true);
  assert.equal(shouldTrackFinalPurchase('Babak Final (Khusus Tiket Lunas)', 'AKTIF_LUNAS'), true);
  assert.equal(shouldTrackFinalPurchase('Babak Final', 'TERKUNCI'), false);
  assert.equal(shouldTrackFinalPurchase('Babak Penyisihan', 'AKTIF_LUNAS'), false);
  assert.equal(shouldTrackFinalPurchase('Simulasi Ujian', 'AKTIF_LUNAS'), false);
  assert.equal(shouldTrackFinalPurchase('', 'AKTIF_LUNAS'), false);
});

test('buildPurchaseEventKey normalizes token and stage for deduplication', () => {
  assert.equal(
    buildPurchaseEventKey(' osn-2026a1 ', 'Babak Final'),
    buildPurchaseEventKey('OSN-2026A1', 'babak final')
  );
  assert.deepEqual(
    sanitizePixelParams({ ok: 'yes', empty: '', nil: null, email: 'a@b.com' }),
    { ok: 'yes' }
  );
});
