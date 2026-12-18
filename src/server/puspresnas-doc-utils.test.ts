import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PDFDocument } from 'pdf-lib';
import type { ExamResult, Student } from './cbt-storage';
import {
  PUSPRESNAS_DOC_PRICE_IDR,
  PUSPRESNAS_DOC_PRICE_LABEL,
  buildPuspresnasDocsClosingWaUrl,
  generatePersonalizedLaporanAnalisisPdf,
  generatePersonalizedSuratKeteranganPdf,
  renderPdfBufferToPngDataUrls,
  resolveTemplatePdfPath,
} from './puspresnas-doc-utils';

const sampleStudent: Student = {
  idSiswa: 'SISWA-44300001',
  timestampDaftar: '2026-04-01T08:00:00.000Z',
  emailWali: 'wali@example.com',
  namaWali: 'BUDI PRATAMA',
  noWa: '6281220000000',
  namaAnak: 'AHMAD PRATAMA',
  namaSekolah: 'TK PERTIWI NUSANTARA',
  alamat: 'Jl. Merdeka No. 10',
  kota: 'BANDUNG',
  kategoriKelas: 'KATEGORI A (PAUD/TK)',
  pilihanMapel: 'Matematika, IPA',
  tokenAkses: 'OSN-266Y7Z',
  kuotaTerpakai: 1,
  batasKuota: 2,
  statusTiketFinal: 'AKTIF_LUNAS',
  nisn: '0123456789',
  predikatJuaraAdmin: 'JUARA 1',
};

const sampleResults: ExamResult[] = [
  {
    idHasil: 'RES-1001',
    rowIndex: 2,
    timestamp: '2026-04-02T09:00:00.000Z',
    tokenAkses: 'OSN-266Y7Z',
    namaAnak: 'AHMAD PRATAMA',
    namaSekolah: 'TK PERTIWI NUSANTARA',
    kota: 'BANDUNG',
    kategoriKelas: 'KATEGORI A (PAUD/TK)',
    jenisUjian: 'Babak Final',
    mataPelajaran: 'Matematika',
    nilaiAkhir: 95,
    totalBenar: 19,
    totalSalah: 1,
    waktuDetik: 725,
    pelanggaranTab: 0,
    statusTiketFinal: 'AKTIF_LUNAS',
  },
  {
    idHasil: 'RES-1002',
    rowIndex: 3,
    timestamp: '2026-04-02T10:00:00.000Z',
    tokenAkses: 'OSN-266Y7Z',
    namaAnak: 'AHMAD PRATAMA',
    namaSekolah: 'TK PERTIWI NUSANTARA',
    kota: 'BANDUNG',
    kategoriKelas: 'KATEGORI A (PAUD/TK)',
    jenisUjian: 'Babak Penyisihan',
    mataPelajaran: 'IPA',
    nilaiAkhir: 85,
    totalBenar: 17,
    totalSalah: 3,
    waktuDetik: 640,
    pelanggaranTab: 0,
    statusTiketFinal: 'AKTIF_LUNAS',
  },
];

describe('puspresnas-doc-utils', () => {
  it('resolves all 3 attached official PDF templates', () => {
    assert.ok(resolveTemplatePdfPath('surat_keterangan'));
    assert.ok(resolveTemplatePdfPath('laporan_analisis'));
    assert.ok(resolveTemplatePdfPath('privacy_policy'));
  });

  it('builds a valid WhatsApp closing URL with Rp 199.000 and student details', () => {
    assert.equal(PUSPRESNAS_DOC_PRICE_IDR, 199000);
    assert.equal(PUSPRESNAS_DOC_PRICE_LABEL, 'Rp 199.000');

    const url = buildPuspresnasDocsClosingWaUrl({
      waAdmin: '081234567890',
      namaAnak: 'AHMAD PRATAMA',
      nisn: '0123456789',
      namaSekolah: 'TK PERTIWI NUSANTARA',
      kategoriKelas: 'KATEGORI A (PAUD/TK)',
      tokenAkses: 'OSN-266Y7Z',
      noWa: '6281220000000',
      paketDokumen: 'Paket Lengkap Dokumen Puspresnas (Surat Keterangan + Laporan Analisis)',
      catatan: 'Kirim PDF versi final',
    });

    assert.ok(url.startsWith('https://api.whatsapp.com/send?phone=6281234567890&text='));
    const decoded = decodeURIComponent(url.split('text=')[1]);
    assert.match(decoded, /Rp 199\.000/);
    assert.match(decoded, /AHMAD PRATAMA/);
    assert.match(decoded, /OSN-266Y7Z/);
    assert.match(decoded, /0123456789/);
    assert.match(decoded, /Kirim PDF versi final/);
  });

  it('generates personalized Surat Keterangan PDF preserving 2-page template and renders PNG preview pages', async () => {
    const bytes = await generatePersonalizedSuratKeteranganPdf(sampleStudent, sampleResults);
    assert.ok(bytes.byteLength > 20_000);
    const parsed = await PDFDocument.load(bytes);
    assert.equal(parsed.getPageCount(), 2);

    const previewPages = await renderPdfBufferToPngDataUrls(bytes, 96);
    assert.equal(previewPages.length, 2);
    assert.ok(previewPages[0].startsWith('data:image/png;base64,'));
  });

  it('does not invent a JUARA 1/2/3 label on Surat Keterangan when Admin has not assigned an award', async () => {
    const unassignedStudent: Student = {
      ...sampleStudent,
      predikatJuaraAdmin: undefined,
      predikatJuara: undefined,
    };
    const bytes = await generatePersonalizedSuratKeteranganPdf(unassignedStudent, sampleResults);
    const latinText = Buffer.from(bytes).toString('latin1');
    assert.equal(latinText.includes('Predikat Juara: JUARA'), false);
  });

  it('generates personalized Laporan Analisis Hasil PDF preserving 5-page template', async () => {
    const bytes = await generatePersonalizedLaporanAnalisisPdf(sampleStudent, sampleResults);
    assert.ok(bytes.byteLength > 20_000);
    const parsed = await PDFDocument.load(bytes);
    assert.equal(parsed.getPageCount(), 5);
  });

  it('scopes Puspresnas WA closing URL and personalized PDFs per siswa per mapel', async () => {
    const url = buildPuspresnasDocsClosingWaUrl({
      waAdmin: '081234567890',
      namaAnak: 'AHMAD PRATAMA',
      nisn: '0123456789',
      namaSekolah: 'TK PERTIWI NUSANTARA',
      kategoriKelas: 'KATEGORI A (PAUD/TK)',
      mataPelajaran: 'Matematika',
      tokenAkses: 'OSN-266Y7Z',
      noWa: '6281220000000',
    });
    const decoded = decodeURIComponent(url.split('text=')[1]);
    assert.match(decoded, /per siswa per mapel/i);
    assert.match(decoded, /Mata Pelajaran: Matematika/);

    const suratMtk = await generatePersonalizedSuratKeteranganPdf(sampleStudent, sampleResults, {
      mataPelajaran: 'Matematika',
    });
    const laporanIpa = await generatePersonalizedLaporanAnalisisPdf(sampleStudent, sampleResults, {
      mataPelajaran: 'IPA',
    });
    assert.equal((await PDFDocument.load(suratMtk)).getPageCount(), 2);
    assert.equal((await PDFDocument.load(laporanIpa)).getPageCount(), 5);
  });
});
