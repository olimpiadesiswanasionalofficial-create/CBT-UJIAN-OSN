import test from 'node:test';
import assert from 'node:assert/strict';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  generateWaCsAiKnowledgePdf,
  getKnowledgeBaseCatalogMeta,
} from './wa-cs-ai-knowledge-pdf';

async function extractPdfText(pdfBytes: Uint8Array): Promise<string> {
  const loadingTask = getDocument({ data: new Uint8Array(pdfBytes), useSystemFonts: true });
  const pdf = await loadingTask.promise;
  let fullText = '';
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item: any) => (typeof item?.str === 'string' ? item.str : ''))
      .join(' ');
    fullText += `\n--- PAGE ${p} ---\n${pageText}`;
  }
  return fullText;
}

test('PDF Modul 01 (Pendaftaran & Tiket Final) generates valid multi-page vector PDF with all mandatory operational facts', async () => {
  const result = await generateWaCsAiKnowledgePdf('pendaftaran-final', {
    rekeningPembayaran: 'BCA 555-512-4926 A/N ATMA',
    waAdminFinal: '6281234567890',
    durasiUjianMenit: '20',
    batasKuotaUjian: '2',
  });

  assert.equal(result.spec.id, 'pendaftaran-final');
  assert.ok(result.pdfBytes.length > 10_000, 'PDF should have substantial binary size');
  assert.equal(
    Buffer.from(result.pdfBytes.slice(0, 5)).toString('ascii'),
    '%PDF-',
    'Output must be a valid PDF header'
  );
  assert.ok(result.pageCount >= 8, `Expected at least 8 rich pages, got ${result.pageCount}`);

  const extracted = await extractPdfText(result.pdfBytes);
  // Critical facts required for WA CS AI accuracy
  assert.match(extracted, /Rp 99\.000/);
  assert.match(extracted, /BCA 555-512-4926 A\/N ATMA/);
  assert.match(extracted, /421\.9\/127\/DISDIK\/2023/);
  assert.match(extracted, /AHU-051647\.AH\.01\.30\.Tahun 2023/);
  assert.match(extracted, /K9997632/);
  assert.match(extracted, /NISN/);
  assert.match(extracted, /OSN Playbook 1 Million Special Free/);
  assert.match(extracted, /Bank Soal Strategi Juara Olimpiade/);
  assert.match(extracted, /forms\.gle\/rtYc4vscQ2vfKfpAA/);
  assert.match(extracted, /FAQ-01/);
  assert.match(extracted, /OBJ-01/);
  assert.match(extracted, /TPL-F01/);
  assert.match(extracted, /menunggu pengesahan proses validasi dan kurasi panitia OSN/i);
  assert.match(extracted, /2x per siswa per mapel/i);
  assert.match(extracted, /Rp 99\.000 \/ siswa \/ mapel|Rp 99\.000 PER SISWA PER MAPEL/i);
  assert.match(extracted, /Rp 198\.000/);
});

test('PDF Modul 02 (Pembayaran Exclusive Puspresnas) generates valid multi-page vector PDF with complete 2-doc breakdown & guardrails', async () => {
  const result = await generateWaCsAiKnowledgePdf('pembayaran-exclusive-puspresnas', {
    rekeningPembayaran: 'BCA 555-512-4926 A/N ATMA',
    waAdminFinal: '6281234567890',
  });

  assert.equal(result.spec.id, 'pembayaran-exclusive-puspresnas');
  assert.ok(result.pdfBytes.length > 10_000, 'PDF should have substantial binary size');
  assert.equal(
    Buffer.from(result.pdfBytes.slice(0, 5)).toString('ascii'),
    '%PDF-',
    'Output must be a valid PDF header'
  );
  assert.ok(result.pageCount >= 7, `Expected at least 7 rich pages, got ${result.pageCount}`);

  const extracted = await extractPdfText(result.pdfBytes);
  assert.match(extracted, /Rp 199\.000/);
  assert.match(extracted, /Rp 99\.000/);
  assert.match(extracted, /BCA 555-512-4926 A\/N ATMA/);
  assert.match(extracted, /Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa/);
  assert.match(extracted, /Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa/);
  assert.match(extracted, /Istimewa \(A\+\)/);
  assert.match(extracted, /Anti-Screenshot/i);
  assert.match(extracted, /AKTIF_LUNAS/);
  assert.match(extracted, /FAQ-P01/);
  assert.match(extracted, /OBJ-P01/);
  assert.match(extracted, /TPL-P01/);
  assert.match(extracted, /Rp 199\.000 \/ siswa \/ mapel|Rp 199\.000 PER SISWA PER MAPEL/i);
  assert.match(extracted, /Rp 398\.000/);
});

test('PDF Modul 03 (Panduan Cek Lolos Penyisihan & Data Juara + WA CS AI) generates valid multi-page vector PDF with all rules, thresholds, FAQs & WA templates', async () => {
  const result = await generateWaCsAiKnowledgePdf('panduan-cek-lolos-juara', {
    rekeningPembayaran: 'BCA 555-512-4926 A/N ATMA',
    waAdminFinal: '6281234567890',
    durasiUjianMenit: '20',
    batasKuotaUjian: '2',
  });

  assert.equal(result.spec.id, 'panduan-cek-lolos-juara');
  assert.equal(result.spec.docCode, 'KB-CSAI/OSN-LOLOS-JUARA/2026/03');
  assert.equal(result.spec.chapters.length, 8);
  assert.ok(result.pdfBytes.length > 15_000, 'PDF Modul 03 should have substantial binary size');
  assert.equal(
    Buffer.from(result.pdfBytes.slice(0, 5)).toString('ascii'),
    '%PDF-',
    'Output must be a valid PDF header'
  );
  assert.ok(result.pageCount >= 10, `Expected at least 10 rich pages, got ${result.pageCount}`);

  const extracted = await extractPdfText(result.pdfBytes);
  assert.match(extracted, /ujiancbt\.ai\.studio/i);
  assert.match(extracted, /puspresnas-lovat\.vercel\.app/i);
  assert.match(extracted, /LOLOS \(MEMENUHI SYARAT\)/i);
  assert.match(extracted, /GAGAL LOLOS \(NILAI < 70\)/i);
  assert.match(extracted, /JUARA 1/);
  assert.match(extracted, /JUARA 2/);
  assert.match(extracted, /JUARA 3/);
  assert.match(extracted, /FINALIS TERBAIK/);
  assert.match(extracted, /menunggu pengesahan proses validasi dan kurasi panitia OSN/i);
  assert.match(extracted, /Rp 99\.000/);
  assert.match(extracted, /Rp 199\.000/);
  assert.match(extracted, /BCA 555-512-4926 A\/N ATMA/);
  assert.match(extracted, /FAQ-LJ-01/);
  assert.match(extracted, /FAQ-LJ-15/);
  assert.match(extracted, /OBJ-LJ-01/);
  assert.match(extracted, /WA-LJ-01/);
  assert.match(extracted, /WA-LJ-08/);
});

test('PDF Modul 04 (Pendaftaran Baru, Login CBT, Anti-Cheat & 14 Troubleshooting Teknis) generates valid multi-page vector PDF', async () => {
  const result = await generateWaCsAiKnowledgePdf('panduan-pendaftaran-login-cbt-anticheat', {
    rekeningPembayaran: 'BCA 555-512-4926 A/N ATMA',
    waAdminFinal: '6281234567890',
    durasiUjianMenit: '20',
    batasKuotaUjian: '2',
  });

  assert.equal(result.spec.id, 'panduan-pendaftaran-login-cbt-anticheat');
  assert.equal(result.spec.docCode, 'KB-CSAI/OSN-CBT-TEKNIS/2026/04');
  assert.equal(result.spec.chapters.length, 8);
  assert.ok(result.pdfBytes.length > 20_000, 'PDF Modul 04 should have substantial binary size');
  assert.equal(
    Buffer.from(result.pdfBytes.slice(0, 5)).toString('ascii'),
    '%PDF-',
    'Output must be a valid PDF header'
  );
  assert.ok(result.pageCount >= 12, `Expected at least 12 rich pages, got ${result.pageCount}`);

  const extracted = await extractPdfText(result.pdfBytes);
  assert.match(extracted, /ujiancbt\.ai\.studio/i);
  assert.match(extracted, /silabus-omega\.vercel\.app/i);
  assert.match(extracted, /juknis-chi\.vercel\.app/i);
  assert.match(extracted, /visibilitychange/i);
  assert.match(extracted, /2x PER SISWA PER MAPEL/i);
  assert.match(extracted, /Simulasi/i);
  assert.match(extracted, /Ragu-Ragu/i);
  assert.match(extracted, /FAQ-TK-01/);
  assert.match(extracted, /FAQ-TK-16/);
  assert.match(extracted, /OBJ-TK-01/);
  assert.match(extracted, /OBJ-TK-06/);
  assert.match(extracted, /WA-TK-01/);
  assert.match(extracted, /WA-TK-09/);
});

test('PDF Modul 05 (Perwakilan Sekolah, E-Sertifikat 3 Babak, Klaim Bonus & Privasi UU PDP) generates valid multi-page vector PDF', async () => {
  const result = await generateWaCsAiKnowledgePdf('kemitraan-sekolah-esertifikat-bonus-privasi', {
    rekeningPembayaran: 'BCA 555-512-4926 A/N ATMA',
    waAdminFinal: '6281234567890',
    durasiUjianMenit: '20',
    batasKuotaUjian: '2',
  });

  assert.equal(result.spec.id, 'kemitraan-sekolah-esertifikat-bonus-privasi');
  assert.equal(result.spec.docCode, 'KB-CSAI/OSN-SEKOLAH-SERTIFIKAT/2026/05');
  assert.equal(result.spec.chapters.length, 8);
  assert.ok(result.pdfBytes.length > 20_000, 'PDF Modul 05 should have substantial binary size');
  assert.equal(
    Buffer.from(result.pdfBytes.slice(0, 5)).toString('ascii'),
    '%PDF-',
    'Output must be a valid PDF header'
  );
  assert.ok(result.pageCount >= 12, `Expected at least 12 rich pages, got ${result.pageCount}`);

  const extracted = await extractPdfText(result.pdfBytes);
  assert.match(extracted, /puspresnas-lovat\.vercel\.app/i);
  assert.match(extracted, /UU No\. 27 Tahun 2022|UU PDP/i);
  assert.match(extracted, /OSN Playbook 1 Million Special Free/i);
  assert.match(extracted, /Bank Soal Strategi Juara Olimpiade/i);
  assert.match(extracted, /menunggu pengesahan proses validasi dan kurasi panitia OSN/i);
  assert.match(extracted, /Rp 99\.000/);
  assert.match(extracted, /Rp 199\.000/);
  assert.match(extracted, /421\.9\/127\/DISDIK\/2023/);
  assert.match(extracted, /K9997632/);
  assert.match(extracted, /FAQ-KS-01/);
  assert.match(extracted, /FAQ-KS-15/);
  assert.match(extracted, /OBJ-KS-01/);
  assert.match(extracted, /OBJ-KS-06/);
  assert.match(extracted, /WA-KS-01/);
  assert.match(extracted, /WA-KS-09/);
});

test('Dynamic config injection propagates updated rekening & WA admin into all 5 PDFs & catalog meta', async () => {
  const customCfg = {
    rekeningPembayaran: 'BCA 999-888-7776 A/N LKP PRESTASI',
    waAdminFinal: '081122334455',
  };

  const catalog = getKnowledgeBaseCatalogMeta(customCfg);
  assert.equal(catalog.length, 5);
  assert.equal(catalog[0].id, 'pendaftaran-final');
  assert.equal(catalog[1].id, 'pembayaran-exclusive-puspresnas');
  assert.equal(catalog[2].id, 'panduan-cek-lolos-juara');
  assert.equal(catalog[3].id, 'panduan-pendaftaran-login-cbt-anticheat');
  assert.equal(catalog[4].id, 'kemitraan-sekolah-esertifikat-bonus-privasi');
  assert.equal(catalog[2].chapters.length, 8);
  assert.equal(catalog[3].chapters.length, 8);
  assert.equal(catalog[4].chapters.length, 8);

  const pdf2 = await generateWaCsAiKnowledgePdf('pembayaran-exclusive-puspresnas', customCfg);
  const text2 = await extractPdfText(pdf2.pdfBytes);
  assert.match(text2, /BCA 999-888-7776 A\/N LKP PRESTASI/);
  assert.match(text2, /\+6281122334455/);

  const pdf3 = await generateWaCsAiKnowledgePdf('panduan-cek-lolos-juara', customCfg);
  const text3 = await extractPdfText(pdf3.pdfBytes);
  assert.match(text3, /BCA 999-888-7776 A\/N LKP PRESTASI/);
  assert.match(text3, /\+6281122334455/);

  const pdf4 = await generateWaCsAiKnowledgePdf('panduan-pendaftaran-login-cbt-anticheat', customCfg);
  const text4 = await extractPdfText(pdf4.pdfBytes);
  assert.match(text4, /\+6281122334455/);

  const pdf5 = await generateWaCsAiKnowledgePdf('kemitraan-sekolah-esertifikat-bonus-privasi', customCfg);
  const text5 = await extractPdfText(pdf5.pdfBytes);
  assert.match(text5, /BCA 999-888-7776 A\/N LKP PRESTASI/);
  assert.match(text5, /\+6281122334455/);
});
