import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, StandardFonts, rgb, type PDFPage, type PDFFont } from 'pdf-lib';
import type { ExamResult, Student } from './cbt-storage';
import {
  getCertificateCategoryCode,
  getCertificateStageCode,
} from './puspresnas-sync-utils';

const execFileAsync = promisify(execFile);

export const PUSPRESNAS_DOC_PRICE_IDR = 199000;
export const PUSPRESNAS_DOC_PRICE_LABEL = 'Rp 199.000';
export const PUSPRESNAS_DOC_PRICE_UNIT = 'per siswa per mapel';
export const PUSPRESNAS_DOC_PRICE_FULL_LABEL = 'Rp 199.000 / siswa / mapel';
export const PUSPRESNAS_DOC_PACKAGES = [
  'Paket Lengkap Dokumen Puspresnas (Surat Keterangan + Laporan Analisis) - Per Siswa Per Mapel',
  'Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa (Per Siswa Per Mapel)',
  'Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa (Per Siswa Per Mapel)',
] as const;

export type PuspresnasTemplateKind =
  | 'surat_keterangan'
  | 'laporan_analisis'
  | 'privacy_policy';

export type PuspresnasDocType = 'surat_keterangan' | 'laporan_analisis';

const TEMPLATE_FILENAMES: Record<PuspresnasTemplateKind, string> = {
  surat_keterangan:
    'Surat_Keterangan___Rekomendasi_Kurasi_Prestasi_dan_Portofolio_Siswa_3ccf115e.pdf',
  laporan_analisis:
    'Laporan_Analisis_Hasil___Pemetaan_Capaian_Akademik_Siswa_2785cb57.pdf',
  privacy_policy:
    'Kebijakan_Privasi___Perlindungan_Data_Peserta__UU_PDP__1739597f.pdf',
};

export function resolveTemplatePdfPath(kind: PuspresnasTemplateKind): string | null {
  const filename = TEMPLATE_FILENAMES[kind];
  const candidates = [
    join(process.cwd(), 'public', 'assets', 'puspresnas-templates', filename),
    join(process.cwd(), 'dist', 'app', 'browser', 'assets', 'puspresnas-templates', filename),
    join(import.meta.dirname, '../browser/assets/puspresnas-templates', filename),
    join(import.meta.dirname, '../../public/assets/puspresnas-templates', filename),
    join(import.meta.dirname, '../../../browser/assets/puspresnas-templates', filename),
    join(process.cwd(), 'public', 'assets', 'aistudio', filename),
    join(process.cwd(), 'dist', 'app', 'browser', 'assets', 'aistudio', filename),
    join(import.meta.dirname, '../browser/assets/aistudio', filename),
    join(import.meta.dirname, '../../public/assets/aistudio', filename),
    join(import.meta.dirname, '../../../browser/assets/aistudio', filename),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

export function safeWinAnsi(input: unknown, fallback = '-'): string {
  const raw = String(input ?? '').trim();
  if (!raw) return fallback;
  const normalized = raw
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/•/g, '-')
    .replace(/\u00a0/g, ' ')
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return normalized || fallback;
}

export function normalizeWaPhoneForApi(waPhone: string): string {
  const digits = String(waPhone || '').replace(/\D/g, '');
  if (!digits) return '6281234567890';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function buildPuspresnasDocsClosingWaUrl(params: {
  waAdmin: string;
  namaAnak: string;
  nisn?: string;
  namaSekolah?: string;
  kategoriKelas?: string;
  mataPelajaran?: string;
  tokenAkses?: string;
  noWa?: string;
  paketDokumen?: string;
  catatan?: string;
}): string {
  const phone = normalizeWaPhoneForApi(params.waAdmin);
  const cleanMapel = params.mataPelajaran?.trim();
  const lines = [
    'Halo Admin Pusat ATMA OSN 2026,',
    'Saya ingin melakukan *Konfirmasi Closing Dokumen Puspresnas (Rp 199.000 per siswa per mapel)* untuk peserta berikut:',
    '',
    `- Nama Peserta : ${String(params.namaAnak || '-').toUpperCase()}`,
    `- NISN / ID    : ${params.nisn?.trim() || params.tokenAkses || '-'}`,
    `- Asal Sekolah : ${params.namaSekolah || '-'}`,
    `- Kategori     : ${params.kategoriKelas || '-'}`,
    ...(cleanMapel ? [`- Mata Pelajaran: ${cleanMapel}`] : []),
    `- Kode Ref/Tok : ${params.tokenAkses || '-'}`,
    `- No. WA Akun  : ${params.noWa || '-'}`,
    `- Paket Pilihan: ${params.paketDokumen || PUSPRESNAS_DOC_PACKAGES[0]}`,
    `- Nominal Closing: ${PUSPRESNAS_DOC_PRICE_LABEL} (${PUSPRESNAS_DOC_PRICE_FULL_LABEL})`,
  ];
  if (params.catatan && params.catatan.trim()) {
    lines.push(`- Catatan      : ${params.catatan.trim()}`);
  }
  lines.push('', 'Mohon diproses dan dikirimkan panduan penyelesaian administrasinya. Terima kasih.');
  return `https://api.whatsapp.com/send?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(lines.join('\n'))}`;
}

function fitTextToWidth(
  font: PDFFont,
  text: string,
  maxWidth: number,
  initialSize: number,
  minSize = 6.5
): { text: string; size: number } {
  let clean = safeWinAnsi(text, '-');
  let size = initialSize;
  while (size > minSize && font.widthOfTextAtSize(clean, size) > maxWidth) {
    size -= 0.4;
  }
  while (clean.length > 3 && font.widthOfTextAtSize(clean, size) > maxWidth) {
    clean = `${clean.slice(0, clean.length - 4)}...`;
  }
  return { text: clean, size };
}

function drawMaskedCellText(
  page: PDFPage,
  font: PDFFont,
  text: string,
  opts: {
    maskX: number;
    maskY: number;
    maskW: number;
    maskH: number;
    bgColor?: ReturnType<typeof rgb>;
    textX: number;
    baselineY: number;
    fontSize: number;
    color?: ReturnType<typeof rgb>;
    align?: 'left' | 'center';
    maxTextWidth?: number;
  }
) {
  page.drawRectangle({
    x: opts.maskX,
    y: opts.maskY,
    width: opts.maskW,
    height: opts.maskH,
    color: opts.bgColor || rgb(1, 1, 1),
  });

  const availWidth = opts.maxTextWidth ?? Math.max(20, opts.maskW - 8);
  const fitted = fitTextToWidth(font, text, availWidth, opts.fontSize);
  const textWidth = font.widthOfTextAtSize(fitted.text, fitted.size);
  const drawX =
    opts.align === 'center'
      ? opts.maskX + Math.max(2, (opts.maskW - textWidth) / 2)
      : opts.textX;

  page.drawText(fitted.text, {
    x: drawX,
    y: opts.baselineY,
    size: fitted.size,
    font,
    color: opts.color || rgb(0.06, 0.09, 0.16),
  });
}

function stagePriority(stage: string): number {
  const s = String(stage || '').toLowerCase();
  if (s.includes('final')) return 3;
  if (s.includes('penyisihan')) return 2;
  if (s.includes('simulasi')) return 1;
  return 0;
}

export function matchStudentResults(student: Student, allResults: ExamResult[]): ExamResult[] {
  const targetToken = String(student.tokenAkses || '').trim().toUpperCase();
  const targetName = String(student.namaAnak || '').trim().toUpperCase();
  const targetId = String(student.idSiswa || '').trim().toUpperCase();

  return allResults.filter((r) => {
    const rToken = String(r.tokenAkses || '').trim().toUpperCase();
    if (targetToken && targetToken !== '-' && rToken === targetToken) return true;
    const rId = String(r.idHasil || '').trim().toUpperCase();
    if (targetId && rId === targetId) return true;
    const rName = String(r.namaAnak || '').trim().toUpperCase();
    return Boolean(targetName && rName === targetName);
  });
}

export function pickPrimaryResultForStudent(
  student: Student,
  studentResults: ExamResult[]
): ExamResult | null {
  if (!studentResults.length) return null;
  return [...studentResults].sort((a, b) => {
    const pDiff = stagePriority(b.jenisUjian) - stagePriority(a.jenisUjian);
    if (pDiff !== 0) return pDiff;
    const sDiff = (Number(b.nilaiAkhir) || 0) - (Number(a.nilaiAkhir) || 0);
    if (sDiff !== 0) return sDiff;
    return String(b.timestamp || '').localeCompare(String(a.timestamp || ''));
  })[0];
}

function normalizeSubjectBucket(mapel: string): string {
  const m = String(mapel || '').toLowerCase();
  if (m.includes('matematika') || m.includes('math')) return 'MATEMATIKA';
  if (m.includes('ipa') || m.includes('sains')) return 'IPA';
  if (m.includes('indonesia')) return 'B_INDO';
  if (m.includes('inggris') || m.includes('english')) return 'B_ING';
  if (m.includes('ips') || m.includes('sosial')) return 'IPS';
  return m.toUpperCase();
}

function formatDurationCompact(seconds: number): string {
  const sec = Math.max(0, Math.round(Number(seconds) || 0));
  if (!sec) return '-';
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return mins > 0 ? `${mins}m ${rem}d` : `${rem}d`;
}

function classifyPsychometric(score: number): { shortLabel: string; predikat: string } {
  if (score >= 95) {
    return { shortLabel: 'Istimewa (A+)', predikat: 'A+ | Sangat Memuaskan' };
  }
  if (score >= 85) {
    return { shortLabel: 'Sangat Baik (A)', predikat: 'A | Sangat Memuaskan' };
  }
  if (score >= 70) {
    return { shortLabel: 'Kompeten (B+)', predikat: 'B+ | Memenuhi Syarat Lolos' };
  }
  if (score >= 50) {
    return { shortLabel: 'Cukup (B)', predikat: 'B | Perlu Penguatan Konsep' };
  }
  return { shortLabel: 'Dasar (C)', predikat: 'C | Pembinaan Lanjutan' };
}

function buildOfficialCertNumber(student: Student, stage: string): string {
  const stageCode = getCertificateStageCode(stage);
  const catCode = getCertificateCategoryCode(student.kategoriKelas);
  const tokenTail = String(student.tokenAkses || student.idSiswa || '001')
    .replace(/[^A-Z0-9]/gi, '')
    .toUpperCase()
    .slice(-6);
  return `OSN/${stageCode}/${catCode}/2026/${tokenTail}`;
}

function resolveFontAssetPath(filename: string): string | null {
  const candidates = [
    join(process.cwd(), 'public', 'assets', 'fonts', filename),
    join(process.cwd(), 'dist', 'app', 'browser', 'assets', 'fonts', filename),
    join(import.meta.dirname, '../browser/assets/fonts', filename),
    join(import.meta.dirname, '../../public/assets/fonts', filename),
    join('/usr/share/fonts/truetype/liberation', filename),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

async function createFreshTemplateDocument(templatePath: string): Promise<{
  pdfDoc: PDFDocument;
  pages: PDFPage[];
  fontRegular: PDFFont;
  fontBold: PDFFont;
}> {
  const templateBytes = fs.readFileSync(templatePath);
  const srcDoc = await PDFDocument.load(templateBytes);
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  const regPath = resolveFontAssetPath('LiberationSans-Regular.ttf');
  const boldPath = resolveFontAssetPath('LiberationSans-Bold.ttf');
  const fontRegular = regPath
    ? await pdfDoc.embedFont(fs.readFileSync(regPath), { subset: true })
    : await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = boldPath
    ? await pdfDoc.embedFont(fs.readFileSync(boldPath), { subset: true })
    : await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const embeddedPages = await pdfDoc.embedPages(srcDoc.getPages());
  const pages = embeddedPages.map((ep) => {
    const p = pdfDoc.addPage([ep.width, ep.height]);
    p.drawPage(ep, { x: 0, y: 0, width: ep.width, height: ep.height });
    return p;
  });

  return { pdfDoc, pages, fontRegular, fontBold };
}

export async function generatePersonalizedSuratKeteranganPdf(
  student: Student,
  allResults: ExamResult[],
  options?: { nisnOverride?: string; mataPelajaran?: string; templatePathOverride?: string }
): Promise<Uint8Array> {
  const templatePath = options?.templatePathOverride || resolveTemplatePdfPath('surat_keterangan');
  if (!templatePath || !fs.existsSync(templatePath)) {
    throw new Error('Template PDF Surat Keterangan Puspresnas tidak ditemukan.');
  }

  const { pdfDoc, pages, fontRegular, fontBold } = await createFreshTemplateDocument(templatePath);
  const page = pages[0];

  const requestedMapel = options?.mataPelajaran?.trim() || '';
  const requestedBucket = requestedMapel ? normalizeSubjectBucket(requestedMapel) : '';
  const allStudentResults = matchStudentResults(student, allResults);
  const scopedResults = requestedBucket
    ? allStudentResults.filter((r) => normalizeSubjectBucket(r.mataPelajaran) === requestedBucket)
    : allStudentResults;
  const primaryRes = pickPrimaryResultForStudent(student, scopedResults);
  const activeStage = primaryRes?.jenisUjian || student.jenisUjian || 'Babak Final';
  const activeMapelDisplay =
    requestedMapel || primaryRes?.mataPelajaran || student.pilihanMapel || '-';
  const nisnValue =
    options?.nisnOverride?.trim() ||
    student.nisn?.trim() ||
    student.idSiswa ||
    student.tokenAkses;

  const skorLabel = primaryRes
    ? `${Number(primaryRes.nilaiAkhir) || 0} / 100 (${primaryRes.totalBenar} Benar / ${primaryRes.totalSalah} Salah)`
    : requestedMapel
      ? `Terverifikasi Peserta Final - ${requestedMapel} (Lunas)`
      : 'Terverifikasi Peserta Final (Lunas)';

  const rawAdminAward = String(
    student.predikatJuaraAdmin ||
      student.predikatJuara ||
      primaryRes?.predikatJuaraAdmin ||
      primaryRes?.predikatJuara ||
      ''
  )
    .trim()
    .toUpperCase();
  const validAdminAward = ['JUARA 1', 'JUARA 2', 'JUARA 3'].includes(rawAdminAward)
    ? rawAdminAward
    : '';
  const predikatLabel = validAdminAward;

  const certNumber = buildOfficialCertNumber(student, activeStage);
  const textColor = rgb(0.06, 0.1, 0.2);

  // Page 1 table value column: x = 211.5 .. 542.5 (mask interior cleanly preserving cell borders)
  const rows: {
    text: string;
    yBot: number;
    yTop: number;
    baseline: number;
    bold?: boolean;
    fontSize?: number;
  }[] = [
    {
      text: String(student.namaAnak || '-').toUpperCase(),
      yBot: 435.5,
      yTop: 457.8,
      baseline: 443.4,
      bold: true,
      fontSize: 10.5,
    },
    {
      text: nisnValue,
      yBot: 410.0,
      yTop: 432.3,
      baseline: 417.9,
      bold: true,
      fontSize: 10,
    },
    {
      text: `${student.namaSekolah || '-'}${student.kota ? ` (${student.kota})` : ''}`,
      yBot: 384.5,
      yTop: 406.8,
      baseline: 392.4,
      fontSize: 10,
    },
    {
      text: student.kategoriKelas || '-',
      yBot: 359.0,
      yTop: 381.3,
      baseline: 366.9,
      fontSize: 10,
    },
    {
      text: `${student.tokenAkses || '-'} / ${student.idSiswa || '-'}`,
      yBot: 323.8,
      yTop: 355.8,
      baseline: 336.2,
      bold: true,
      fontSize: 10,
    },
    {
      text: activeMapelDisplay,
      yBot: 298.3,
      yTop: 320.6,
      baseline: 306.2,
      fontSize: 10,
    },
  ];

  for (const r of rows) {
    drawMaskedCellText(page, r.bold ? fontBold : fontRegular, r.text, {
      maskX: 211.5,
      maskY: r.yBot,
      maskW: 330.5,
      maskH: r.yTop - r.yBot,
      textX: 218,
      baselineY: r.baseline,
      fontSize: r.fontSize || 10,
      color: textColor,
      maxTextWidth: 318,
    });
  }

  // Row 7: Capaian Skor & Predikat [256.9, 296.7] (two clean lines covering pre-printed dots)
  page.drawRectangle({
    x: 211.5,
    y: 258.5,
    width: 330.5,
    height: 36.7,
    color: rgb(1, 1, 1),
  });
  const skorFitted = fitTextToWidth(fontBold, `Skor Akhir: ${skorLabel}`, 318, 9.5);
  page.drawText(skorFitted.text, {
    x: 218,
    y: 280.5,
    size: skorFitted.size,
    font: fontBold,
    color: rgb(0.06, 0.22, 0.48),
  });
  if (predikatLabel) {
    const predFitted = fitTextToWidth(fontBold, `Predikat Juara: ${predikatLabel}`, 318, 9.5);
    page.drawText(predFitted.text, {
      x: 218,
      y: 266.2,
      size: predFitted.size,
      font: fontBold,
      color: rgb(0.05, 0.38, 0.22),
    });
  } else {
    page.drawText('Predikat Juara: -', {
      x: 218,
      y: 266.2,
      size: 9.5,
      font: fontRegular,
      color: rgb(0.35, 0.42, 0.52),
    });
  }

  // Row 8: Nomor Seri Sertifikat / Piagam [221.7, 256.9]
  drawMaskedCellText(page, fontBold, certNumber, {
    maskX: 211.5,
    maskY: 223.3,
    maskW: 330.5,
    maskH: 32.0,
    textX: 218,
    baselineY: 235.5,
    fontSize: 10,
    color: textColor,
    maxTextWidth: 318,
  });

  return pdfDoc.save();
}

export async function generatePersonalizedLaporanAnalisisPdf(
  student: Student,
  allResults: ExamResult[],
  options?: { nisnOverride?: string; mataPelajaran?: string; templatePathOverride?: string }
): Promise<Uint8Array> {
  const templatePath = options?.templatePathOverride || resolveTemplatePdfPath('laporan_analisis');
  if (!templatePath || !fs.existsSync(templatePath)) {
    throw new Error('Template PDF Laporan Analisis Hasil Puspresnas tidak ditemukan.');
  }

  const { pdfDoc, pages, fontRegular, fontBold } = await createFreshTemplateDocument(templatePath);
  const page1 = pages[0];
  const page3 = pages[2];

  const requestedMapel = options?.mataPelajaran?.trim() || '';
  const requestedBucket = requestedMapel ? normalizeSubjectBucket(requestedMapel) : '';
  const allStudentResults = matchStudentResults(student, allResults);
  const studentResults = requestedBucket
    ? allStudentResults.filter((r) => normalizeSubjectBucket(r.mataPelajaran) === requestedBucket)
    : allStudentResults;
  const primaryRes = pickPrimaryResultForStudent(student, studentResults);

  const nisnOrReg =
    options?.nisnOverride?.trim() ||
    student.nisn?.trim() ||
    student.idSiswa ||
    student.tokenAkses ||
    '-';
  const namaVal = String(student.namaAnak || '-').toUpperCase();
  const sekolahVal = `${student.namaSekolah || '-'}${student.kota ? ` (${student.kota})` : ''}`;
  const tokenVal = student.tokenAkses || '-';
  const jenjangVal = student.kategoriKelas || '-';
  const cohortVal = requestedMapel
    ? `${primaryRes?.jenisUjian || student.jenisUjian || 'Final'} - ${requestedMapel}`
    : (primaryRes?.jenisUjian || student.jenisUjian || 'Babak Final 2026');

  const textDark = rgb(0.06, 0.09, 0.16);
  const textNavy = rgb(0.08, 0.2, 0.45);
  const white = rgb(1, 1, 1);
  const zebraTint = rgb(0.9725, 0.9804, 0.9882); // #F8FAFC

  // ---------- PAGE 1: TOP IDENTITY GRID ----------
  const p1IdentityLeft = [
    { text: namaVal, yBot: 475.5, yTop: 500.5, base: 484.8, bold: true },
    { text: nisnOrReg, yBot: 445.0, yTop: 470.0, base: 454.2, bold: false },
    { text: sekolahVal, yBot: 414.5, yTop: 439.5, base: 423.6, bold: false },
  ];
  for (const item of p1IdentityLeft) {
    drawMaskedCellText(page1, item.bold ? fontBold : fontRegular, item.text, {
      maskX: 171.5,
      maskY: item.yBot,
      maskW: 159.5,
      maskH: item.yTop - item.yBot,
      bgColor: white,
      textX: 176.5,
      baselineY: item.base,
      fontSize: 8.5,
      color: textDark,
      maxTextWidth: 150,
    });
  }

  const p1IdentityRight = [
    { text: tokenVal, yBot: 475.5, yTop: 500.5, base: 484.8, bold: true },
    { text: jenjangVal, yBot: 445.0, yTop: 470.0, base: 454.2, bold: false },
    { text: cohortVal, yBot: 414.5, yTop: 439.5, base: 423.6, bold: false },
  ];
  for (const item of p1IdentityRight) {
    drawMaskedCellText(page1, item.bold ? fontBold : fontRegular, item.text, {
      maskX: 454.5,
      maskY: item.yBot,
      maskW: 87.5,
      maskH: item.yTop - item.yBot,
      bgColor: white,
      textX: 458.5,
      baselineY: item.base,
      fontSize: 8,
      color: item.bold ? textNavy : textDark,
      maxTextWidth: 80,
    });
  }

  // ---------- BUILD 5-SUBJECT METRICS MAP ----------
  const subjectBuckets: { bucket: string; label: string }[] = [
    { bucket: 'MATEMATIKA', label: 'Matematika' },
    { bucket: 'IPA', label: 'IPA / Sains' },
    { bucket: 'B_INDO', label: 'Bahasa Indonesia' },
    { bucket: 'B_ING', label: 'Bahasa Inggris' },
    { bucket: 'IPS', label: 'IPS' },
  ];

  const registeredLower = String(student.pilihanMapel || '').toLowerCase();
  const rowMetrics = subjectBuckets.map((sb) => {
    if (requestedBucket && sb.bucket !== requestedBucket) {
      return {
        hasData: false,
        benar: '-',
        salah: '-',
        skor: '-',
        durasi: '-',
        presisi: '-',
        klasifikasi: '-',
        predikat: 'Di Luar Paket Mapel Ini',
      };
    }

    const matches = studentResults.filter(
      (r) => normalizeSubjectBucket(r.mataPelajaran) === sb.bucket
    );
    if (matches.length > 0) {
      const best = [...matches].sort((a, b) => {
        const p = stagePriority(b.jenisUjian) - stagePriority(a.jenisUjian);
        if (p !== 0) return p;
        return (Number(b.nilaiAkhir) || 0) - (Number(a.nilaiAkhir) || 0);
      })[0];
      const benar = Math.max(0, Number(best.totalBenar) || 0);
      const salah = Math.max(0, Number(best.totalSalah) || 0);
      const skor = Number.isFinite(Number(best.nilaiAkhir))
        ? Number(best.nilaiAkhir)
        : Math.max(0, Math.round((benar / 20) * 100));
      const totalAns = Math.max(1, benar + salah);
      const presisi = `${Math.round((benar / totalAns) * 100)}%`;
      const durasi = formatDurationCompact(best.waktuDetik);
      const cls = classifyPsychometric(skor);
      return {
        hasData: true,
        benar: String(benar),
        salah: String(salah),
        skor: `${skor} / 100`,
        durasi,
        presisi,
        klasifikasi: cls.shortLabel,
        predikat: cls.predikat,
      };
    }

    const isRegistered =
      (sb.bucket === 'MATEMATIKA' && registeredLower.includes('matematika')) ||
      (sb.bucket === 'IPA' && (registeredLower.includes('ipa') || registeredLower.includes('sains'))) ||
      (sb.bucket === 'B_INDO' && registeredLower.includes('indonesia')) ||
      (sb.bucket === 'B_ING' && registeredLower.includes('inggris')) ||
      (sb.bucket === 'IPS' && registeredLower.includes('ips'));

    return {
      hasData: false,
      benar: '-',
      salah: '-',
      skor: '-',
      durasi: '-',
      presisi: '-',
      klasifikasi: isRegistered || requestedBucket === sb.bucket ? 'Terdaftar' : '-',
      predikat: isRegistered || requestedBucket === sb.bucket ? 'Terdaftar (Belum Ujian)' : 'Tidak Terdaftar',
    };
  });

  // ---------- PAGE 1: BOTTOM 5-SUBJECT PSYCHOMETRIC TABLE ----------
  const p1Rows = [
    { yBot: 194.5, yTop: 218.0, base: 203.7, bg: white },
    { yBot: 167.5, yTop: 191.8, base: 176.7, bg: zebraTint },
    { yBot: 141.2, yTop: 164.8, base: 150.4, bg: white },
    { yBot: 115.0, yTop: 138.5, base: 123.4, bg: zebraTint },
    { yBot: 88.8, yTop: 112.3, base: 97.2, bg: white },
  ];

  const p1Cols = [
    { x1: 171.6, x2: 215.5, align: 'center' as const }, // Benar
    { x1: 218.1, x2: 262.0, align: 'center' as const }, // Salah
    { x1: 264.6, x2: 313.0, align: 'center' as const }, // Skor Neto
    { x1: 315.6, x2: 367.0, align: 'center' as const }, // Latensi
    { x1: 369.6, x2: 421.0, align: 'center' as const }, // Presisi
    { x1: 423.6, x2: 542.3, align: 'left' as const }, // Klasifikasi
  ];

  p1Rows.forEach((rowDef, idx) => {
    const m = rowMetrics[idx];
    const values = [m.benar, m.salah, m.skor, m.durasi, m.presisi, m.klasifikasi];
    values.forEach((val, colIdx) => {
      const col = p1Cols[colIdx];
      drawMaskedCellText(page1, m.hasData && colIdx === 2 ? fontBold : fontRegular, val, {
        maskX: col.x1,
        maskY: rowDef.yBot,
        maskW: col.x2 - col.x1,
        maskH: rowDef.yTop - rowDef.yBot,
        bgColor: rowDef.bg,
        textX: col.x1 + 5,
        baselineY: rowDef.base,
        fontSize: 8,
        align: col.align,
        color: m.hasData ? textDark : rgb(0.45, 0.5, 0.58),
        maxTextWidth: col.x2 - col.x1 - 8,
      });
    });
  });

  // ---------- PAGE 3: TOP IDENTITY GRID & TRANSCRIPT TABLE ----------
  if (page3) {
    const p3IdentityLeft = [
      { text: namaVal, yBot: 462.8, yTop: 488.2, base: 472.2, bold: true },
      { text: nisnOrReg, yBot: 439.3, yTop: 457.2, base: 445.5, bold: false },
      { text: sekolahVal, yBot: 416.3, yTop: 434.2, base: 422.5, bold: false },
    ];
    for (const item of p3IdentityLeft) {
      drawMaskedCellText(page3, item.bold ? fontBold : fontRegular, item.text, {
        maskX: 171.5,
        maskY: item.yBot,
        maskW: 159.5,
        maskH: item.yTop - item.yBot,
        bgColor: white,
        textX: 176.5,
        baselineY: item.base,
        fontSize: 8.5,
        color: textDark,
        maxTextWidth: 150,
      });
    }

    const p3IdentityRight = [
      { text: tokenVal, yBot: 462.8, yTop: 488.2, base: 472.2, bold: true },
      { text: jenjangVal, yBot: 439.3, yTop: 457.2, base: 445.5, bold: false },
      { text: cohortVal, yBot: 416.3, yTop: 434.2, base: 422.5, bold: false },
    ];
    for (const item of p3IdentityRight) {
      drawMaskedCellText(page3, item.bold ? fontBold : fontRegular, item.text, {
        maskX: 454.5,
        maskY: item.yBot,
        maskW: 87.5,
        maskH: item.yTop - item.yBot,
        bgColor: white,
        textX: 458.5,
        baselineY: item.base,
        fontSize: 8,
        color: item.bold ? textNavy : textDark,
        maxTextWidth: 80,
      });
    }

    const p3Rows = [
      { yBot: 212.6, yTop: 236.8, base: 221.7, bg: white },
      { yBot: 186.3, yTop: 209.8, base: 195.4, bg: zebraTint },
      { yBot: 160.1, yTop: 183.5, base: 169.2, bg: white },
      { yBot: 133.1, yTop: 157.3, base: 142.2, bg: zebraTint },
      { yBot: 106.4, yTop: 130.3, base: 115.9, bg: white },
    ];

    const p3Cols = [
      { x1: 179.2, x2: 225.2, align: 'center' as const }, // Benar
      { x1: 227.8, x2: 274.0, align: 'center' as const }, // Salah
      { x1: 276.6, x2: 330.2, align: 'center' as const }, // Total Skor
      { x1: 332.8, x2: 394.0, align: 'center' as const }, // Durasi Log
      { x1: 396.6, x2: 542.3, align: 'left' as const }, // Predikat
    ];

    p3Rows.forEach((rowDef, idx) => {
      const m = rowMetrics[idx];
      const values = [m.benar, m.salah, m.skor, m.durasi, m.predikat];
      values.forEach((val, colIdx) => {
        const col = p3Cols[colIdx];
        drawMaskedCellText(page3, m.hasData && colIdx === 2 ? fontBold : fontRegular, val, {
          maskX: col.x1,
          maskY: rowDef.yBot,
          maskW: col.x2 - col.x1,
          maskH: rowDef.yTop - rowDef.yBot,
          bgColor: rowDef.bg,
          textX: col.x1 + 5,
          baselineY: rowDef.base,
          fontSize: 7.8,
          align: col.align,
          color: m.hasData ? textDark : rgb(0.45, 0.5, 0.58),
          maxTextWidth: col.x2 - col.x1 - 8,
        });
      });
    });
  }

  return pdfDoc.save();
}

export async function getPdfPageCount(pdfBytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(pdfBytes);
  return doc.getPageCount();
}

export async function renderPdfBufferToPngDataUrls(
  pdfBytes: Uint8Array,
  dpi = 125
): Promise<string[]> {
  const workDir = await mkdtemp(join(tmpdir(), 'puspresnas-preview-'));
  try {
    const inputPdfPath = join(workDir, 'document.pdf');
    const outputPattern = join(workDir, 'page-%03d.png');
    await writeFile(inputPdfPath, Buffer.from(pdfBytes));

    await execFileAsync(
      'gs',
      [
        '-dSAFER',
        '-dNOPAUSE',
        '-dBATCH',
        '-sDEVICE=png16m',
        `-r${Math.max(72, Math.min(200, dpi))}`,
        `-sOutputFile=${outputPattern}`,
        inputPdfPath,
      ],
      { timeout: 30_000 }
    );

    const files = (await readdir(workDir))
      .filter((name) => /^page-\d+\.png$/i.test(name))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    const dataUrls: string[] = [];
    for (const fileName of files) {
      const buf = await readFile(join(workDir, fileName));
      dataUrls.push(`data:image/png;base64,${buf.toString('base64')}`);
    }
    return dataUrls;
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}
