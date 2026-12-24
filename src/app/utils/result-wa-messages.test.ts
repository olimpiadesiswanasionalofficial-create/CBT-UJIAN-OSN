import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeWaPhone,
  resolveResultWaPhone,
  buildWhatsAppSendUrl,
  buildResultScoreConfirmationMessage,
  buildResultFollowUpMessage,
  type ResultWaRecord,
} from './result-wa-messages.ts';

const baseResult: ResultWaRecord = {
  idHasil: 'RES-123',
  timestamp: '2026-12-23T04:42:59.000Z',
  tokenAkses: 'OSN-5ZZAQZ',
  namaAnak: 'ERINA FELISHA DINATA',
  namaSekolah: 'TK YASPORBI 2',
  kota: 'TANGERANG SELATAN',
  kategoriKelas: 'KATEGORI A (PAUD/TK)',
  jenisUjian: 'Babak Penyisihan',
  mataPelajaran: 'Matematika',
  nilaiAkhir: 100,
  totalBenar: 20,
  totalSalah: 0,
  waktuDetik: 182,
  namaWali: 'NADIA WAHYU SAVITRI',
  noWa: '0877-8177-6014',
  nisn: '3213986158',
};

const baseOpts = {
  formattedTimestamp: '23 Des 2026, 11:42:59 WIB',
  formattedDuration: '3m 2d',
  finalTicketStatus: 'TERKUNCI' as const,
  rekeningPembayaran: 'BCA 555-512-4926 A/N ATMA',
  portalUrl: 'https://example.com',
};

test('normalizeWaPhone converts leading 0 and strips formatting', () => {
  assert.equal(normalizeWaPhone('0877-8177-6014'), '6287781776014');
  assert.equal(normalizeWaPhone('+62 812 3456 7890'), '6281234567890');
  assert.equal(normalizeWaPhone('0062812345678'), '62812345678');
  assert.equal(normalizeWaPhone('-'), '');
  assert.equal(normalizeWaPhone('12345'), '');
});

test('resolveResultWaPhone prefers student phone and falls back to result phone', () => {
  assert.equal(resolveResultWaPhone(baseResult, { noWa: '6289911112222' }), '6289911112222');
  assert.equal(resolveResultWaPhone(baseResult, null), '6287781776014');
});

test('buildResultScoreConfirmationMessage includes all row details and LOLOS/BELUM LOLOS status', () => {
  const msgPass = buildResultScoreConfirmationMessage(baseResult, null, baseOpts);
  assert.match(msgPass, /KONFIRMASI RESMI NILAI UJIAN OSN 2026/);
  assert.match(msgPass, /NADIA WAHYU SAVITRI/);
  assert.match(msgPass, /ERINA FELISHA DINATA/);
  assert.match(msgPass, /3213986158/);
  assert.match(msgPass, /OSN-5ZZAQZ/);
  assert.match(msgPass, /Babak Penyisihan/);
  assert.match(msgPass, /Matematika/);
  assert.match(msgPass, /20 Benar/);
  assert.match(msgPass, /100 \/ 100/);
  assert.match(msgPass, /\*Status: LOLOS\*/);
  assert.match(msgPass, /TERKUNCI/);

  const msgFail = buildResultScoreConfirmationMessage(
    { ...baseResult, nilaiAkhir: 40, totalBenar: 8, totalSalah: 12, predikatJuaraAdmin: '' },
    null,
    { ...baseOpts, finalTicketStatus: 'AKTIF_LUNAS' }
  );
  assert.match(msgFail, /BELUM LOLOS \(Nilai < 70\)/);
  assert.match(msgFail, /AKTIF \/ LUNAS/);
});

test('buildResultFollowUpMessage covers all 3 follow-up templates accurately', () => {
  const fuSimulasi = buildResultFollowUpMessage(
    { ...baseResult, jenisUjian: 'Simulasi Ujian' },
    null,
    'SIMULASI_TO_PENYISIHAN',
    baseOpts
  );
  assert.match(fuSimulasi, /BERHASIL MENYELESAIKAN BABAK SIMULASI/);
  assert.match(fuSimulasi, /Babak Penyisihan/);
  assert.match(fuSimulasi, /OSN-5ZZAQZ/);
  assert.match(fuSimulasi, /https:\/\/example\.com/);

  const fuPenyisihanLocked = buildResultFollowUpMessage(baseResult, null, 'PENYISIHAN_TO_FINAL', baseOpts);
  assert.match(fuPenyisihanLocked, /BERHASIL MENYELESAIKAN BABAK PENYISIHAN/);
  assert.match(fuPenyisihanLocked, /Babak Final/);
  assert.match(fuPenyisihanLocked, /BCA 555-512-4926 A\/N ATMA/);

  const fuPenyisihanLunas = buildResultFollowUpMessage(baseResult, null, 'PENYISIHAN_TO_FINAL', {
    ...baseOpts,
    finalTicketStatus: 'AKTIF_LUNAS',
  });
  assert.match(fuPenyisihanLunas, /AKTIF \/ LUNAS/);
  assert.doesNotMatch(fuPenyisihanLunas, /Konfirmasi Bukti Transfer/);

  const fuOffer = buildResultFollowUpMessage(baseResult, null, 'OFFER_FINAL_TICKET', baseOpts);
  assert.match(fuOffer, /PENAWARAN BANTUAN PENDAFTARAN TIKET BABAK FINAL/);
  assert.match(fuOffer, /SAYA MAU DIBANTU/);
  assert.match(fuOffer, /IDR 99\.000/);
  assert.match(fuOffer, /ERINA FELISHA DINATA/);
});

test('buildWhatsAppSendUrl encodes message cleanly', () => {
  const url = buildWhatsAppSendUrl('087781776014', 'Halo & Selamat!');
  assert.equal(url, 'https://api.whatsapp.com/send?phone=6287781776014&text=Halo%20%26%20Selamat!');
});
