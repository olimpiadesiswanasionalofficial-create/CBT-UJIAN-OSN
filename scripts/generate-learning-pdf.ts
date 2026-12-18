import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import QRCode from 'qrcode';
import {
  LEARNING_DOC_META,
  OFFICIAL_WA_CHANNEL_INVITE_TEXT,
  OFFICIAL_WA_CHANNEL_URL,
  OFFICIAL_WA_GROUP_URL,
} from '../src/app/constants/community';

const WORKSPACE_ROOT = process.cwd();
const ASSETS_DIR = path.join(WORKSPACE_ROOT, 'public', 'assets', 'aistudio');
const GUIDE_DIR = path.join(WORKSPACE_ROOT, 'public', 'assets', 'guide');
const OUTPUT_PDF_PATH = path.join(WORKSPACE_ROOT, 'public', 'assets', LEARNING_DOC_META.pdfFileName);

function loadImageDataUri(dir: string, filename: string, mime = 'image/png'): string {
  const fullPath = path.join(dir, filename);
  if (!fs.existsSync(fullPath)) {
    return '';
  }
  const base64 = fs.readFileSync(fullPath).toString('base64');
  return `data:${mime};base64,${base64}`;
}

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function buildLearningDocumentHtml(): Promise<string> {
  const logoKemendikdasmenPuspresnas = loadImageDataUri(ASSETS_DIR, 'image_c8be2c84_transparent.png');
  const logoPuspresnasSwoosh = loadImageDataUri(ASSETS_DIR, 'image_b14374f8_transparent.png');
  const logoRumahPendidikan = loadImageDataUri(ASSETS_DIR, 'rumah-pendidikan_4654675c.png');
  const logoAtma = loadImageDataUri(ASSETS_DIR, 'ATMA_-_BIRU_KUNING_NO_BACKGROUND_28b88032.png');
  const logoOsn = loadImageDataUri(ASSETS_DIR, 'LOGO_OSN_2_transparent.png');
  const logoLkp = loadImageDataUri(ASSETS_DIR, 'LKP_logo_transparent_v3_548fda2d.png');

  const stempelOsnBiru = loadImageDataUri(ASSETS_DIR, 'OSN_stempel_biru_transparent.png');
  const ttdKetuaOsn = loadImageDataUri(ASSETS_DIR, 'ttd_ketua_osn_transparent.png');
  const stempelLkp = loadImageDataUri(ASSETS_DIR, 'LKP_stempel_transparent_v3_d80e4841.png');

  const screenPortal = loadImageDataUri(GUIDE_DIR, '01-portal-utama.png');
  const screenExam = loadImageDataUri(GUIDE_DIR, '04-ruang-ujian-cbt.png');
  const screenAdminPeserta = loadImageDataUri(GUIDE_DIR, '07-admin-peserta.png');

  const docNumber = 'ATMA-OSN/DOC-LEARN/2026/II';
  const generatedDate = new Date().toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const qrDoc = await QRCode.toDataURL(
    `DOKUMEN PEMBELAJARAN RESMI ${docNumber} | ATMA CBT OLIMPIADE SISWA NASIONAL 2026 | LKP PRESTASI NUSANTARA`,
    { width: 220, margin: 1 }
  );
  const qrWaGroup = await QRCode.toDataURL(OFFICIAL_WA_GROUP_URL, { width: 180, margin: 1 });
  const qrWaChannel = await QRCode.toDataURL(OFFICIAL_WA_CHANNEL_URL, { width: 180, margin: 1 });

  const chapters = [
    { num: 'BAB 1', title: 'Visi, Arsitektur Ekosistem & Manfaat Strategis Sistem ATMA OSN 2026', target: 'Semua Pengguna & Pemangku Kepentingan' },
    { num: 'BAB 2', title: 'Alur End-to-End Peserta, Wali & Perwakilan Sekolah + Kewajiban Grup & Saluran WA', target: 'Peserta, Orang Tua/Wali & Sekolah' },
    { num: 'BAB 3', title: 'Panduan Mendalam Ruang Ujian CBT, 20 Soal Sekaligus, Anti-Cheat, TTS & Rumus Penilaian', target: 'Peserta Ujian & Pengawas' },
    { num: 'BAB 4', title: 'Mekanisme Tiket Babak Final (IDR 99.000), E-Sertifikat Digital & Bonus Eksklusif Peserta Closing', target: 'Peserta Closing & Tim Administrasi' },
    { num: 'BAB 5', title: 'Panduan Super-Lengkap Dashboard Admin Pusat (5 Sub-Tab Manajemen Terintegrasi)', target: 'Admin Pusat, Panitia & Operator' },
    { num: 'BAB 6', title: 'Fitur Export All Contact Number (.TXT) Berfilter Babak Ujian & WhatsApp CRM Broadcast', target: 'Tim CRM, Follow-Up & Broadcast' },
    { num: 'BAB 7', title: 'Sinkronisasi Otomatis Puspresnas, Cross-App Sync, AI Stimulus & Meta Pixel Analytics', target: 'Tim Teknis, Digital Marketing & IT' },
    { num: 'BAB 8', title: 'Matriks Keuntungan Menyeluruh, Tata Kelola Keamanan Data & Daftar Periksa Operasional Harian', target: 'Seluruh Tim Manajemen & Pengguna' },
  ];

  const tocRows = chapters
    .map(
      c => `
      <tr>
        <td class="toc-bab">${escapeHtml(c.num)}</td>
        <td class="toc-title"><strong>${escapeHtml(c.title)}</strong></td>
        <td class="toc-target">${escapeHtml(c.target)}</td>
      </tr>
    `
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(LEARNING_DOC_META.title)}</title>
<style>
  @page {
    size: A4 portrait;
    margin: 15mm 12mm 14mm 12mm;
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  body {
    margin: 0;
    padding: 0;
    font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
    color: #0f172a;
    font-size: 9.2pt;
    line-height: 1.5;
    background: #ffffff;
  }
  .page-break {
    page-break-before: always;
    break-before: page;
  }
  .avoid-break {
    page-break-inside: avoid;
    break-inside: avoid;
  }

  /* Cover Page */
  .cover-page {
    min-height: 258mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    border: 2.5px solid #1e3a8a;
    border-radius: 14px;
    padding: 16px 20px;
    background: linear-gradient(180deg, #f8fafc 0%, #ffffff 35%, #eff6ff 100%);
    position: relative;
  }
  .logo-strip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 12px;
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-radius: 10px;
  }
  .logo-strip img {
    height: 30px;
    width: auto;
    object-fit: contain;
  }
  .cover-hero {
    margin-top: 14px;
    background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 60%, #312e81 100%);
    color: #ffffff;
    border-radius: 14px;
    padding: 22px 24px;
    border-bottom: 5px solid #f59e0b;
    box-shadow: 0 8px 20px rgba(15, 23, 42, 0.16);
  }
  .cover-tag {
    display: inline-block;
    background: #f59e0b;
    color: #0f172a;
    font-weight: 900;
    font-size: 8pt;
    letter-spacing: 0.7px;
    padding: 4px 10px;
    border-radius: 999px;
    text-transform: uppercase;
  }
  .cover-hero h1 {
    margin: 10px 0 8px 0;
    font-size: 20pt;
    line-height: 1.22;
    font-weight: 900;
    letter-spacing: -0.2px;
  }
  .cover-hero p {
    margin: 0;
    font-size: 10pt;
    color: #e2e8f0;
    line-height: 1.5;
  }
  .cover-pillars {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
    margin-top: 14px;
  }
  .pillar-card {
    background: #ffffff;
    border: 1.5px solid #cbd5e1;
    border-top: 4px solid #1e3a8a;
    border-radius: 10px;
    padding: 10px 12px;
  }
  .pillar-card.gold { border-top-color: #d97706; }
  .pillar-card.teal { border-top-color: #0d9488; }
  .pillar-card h4 {
    margin: 0 0 4px 0;
    font-size: 9pt;
    font-weight: 900;
    color: #0f172a;
  }
  .pillar-card p {
    margin: 0;
    font-size: 8pt;
    color: #475569;
  }
  .cover-meta-box {
    margin-top: 12px;
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-radius: 10px;
    padding: 10px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .cover-meta-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 8.2pt;
  }
  .cover-meta-table td {
    padding: 2.5px 4px;
    vertical-align: top;
  }
  .cover-meta-table td.lbl {
    width: 155px;
    font-weight: 800;
    color: #1e3a8a;
  }
  .cover-qr-wrap {
    text-align: center;
    flex-shrink: 0;
    border-left: 1px dashed #cbd5e1;
    padding-left: 12px;
  }
  .cover-qr-wrap img {
    width: 78px;
    height: 78px;
  }
  .cover-qr-wrap span {
    display: block;
    font-size: 6.5pt;
    font-weight: 800;
    color: #475569;
    margin-top: 2px;
  }
  .cover-footer {
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1.5px solid #e2e8f0;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 7.8pt;
    color: #475569;
  }

  /* Section & Typography */
  .chapter-header {
    background: linear-gradient(90deg, #0f172a 0%, #1e3a8a 100%);
    color: #ffffff;
    border-radius: 12px;
    padding: 12px 16px;
    border-left: 6px solid #f59e0b;
    margin-bottom: 12px;
  }
  .chapter-header .bab-pill {
    display: inline-block;
    background: #f59e0b;
    color: #0f172a;
    font-weight: 900;
    font-size: 7.5pt;
    padding: 2px 8px;
    border-radius: 999px;
    text-transform: uppercase;
  }
  .chapter-header .bab-target {
    float: right;
    font-size: 7.5pt;
    font-weight: 700;
    color: #fde68a;
  }
  .chapter-header h2 {
    margin: 6px 0 3px 0;
    font-size: 13pt;
    font-weight: 900;
    line-height: 1.25;
  }
  .chapter-header p {
    margin: 0;
    font-size: 8.5pt;
    color: #cbd5e1;
  }

  h3 {
    margin: 12px 0 6px 0;
    font-size: 10.5pt;
    font-weight: 900;
    color: #1e3a8a;
    border-bottom: 1.5px solid #dbeafe;
    padding-bottom: 3px;
  }
  p {
    margin: 0 0 7px 0;
  }
  ul, ol {
    margin: 4px 0 8px 0;
    padding-left: 18px;
  }
  li {
    margin-bottom: 3.5px;
  }
  code {
    font-family: Consolas, 'Courier New', monospace;
    background: #f1f5f9;
    border: 1px solid #cbd5e1;
    padding: 1px 4px;
    border-radius: 4px;
    font-size: 8.2pt;
    color: #0f172a;
    font-weight: 700;
  }

  /* Tables */
  table.std-table {
    width: 100%;
    border-collapse: collapse;
    margin: 6px 0 10px 0;
    font-size: 8.2pt;
  }
  table.std-table th {
    background: #0f172a;
    color: #ffffff;
    font-weight: 800;
    text-align: left;
    padding: 6px 8px;
    border: 1px solid #0f172a;
    font-size: 8pt;
    text-transform: uppercase;
  }
  table.std-table td {
    padding: 6px 8px;
    border: 1px solid #cbd5e1;
    vertical-align: top;
  }
  table.std-table tr:nth-child(even) td {
    background: #f8fafc;
  }
  .toc-bab {
    width: 68px;
    font-weight: 900;
    color: #1e3a8a;
    text-align: center;
  }
  .toc-target {
    width: 185px;
    font-weight: 700;
    color: #475569;
  }

  /* Callouts & Cards */
  .callout {
    border-radius: 10px;
    padding: 9px 12px;
    margin: 8px 0;
    font-size: 8.4pt;
    border: 1px solid;
  }
  .callout.blue {
    background: #eff6ff;
    border-color: #93c5fd;
    color: #1e3a8a;
  }
  .callout.emerald {
    background: #ecfdf5;
    border-color: #6ee7b7;
    color: #064e3b;
  }
  .callout.amber {
    background: #fffbeb;
    border-color: #fcd34d;
    color: #78350f;
  }
  .callout.rose {
    background: #fff1f2;
    border-color: #fda4af;
    color: #881337;
  }
  .callout-title {
    font-weight: 900;
    text-transform: uppercase;
    font-size: 8pt;
    margin-bottom: 3px;
    display: block;
  }

  .grid-2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin: 6px 0 10px 0;
  }
  .grid-3 {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin: 6px 0 10px 0;
  }
  .box-card {
    border: 1.5px solid #cbd5e1;
    border-radius: 10px;
    padding: 9px 11px;
    background: #ffffff;
  }
  .box-card h4 {
    margin: 0 0 4px 0;
    font-size: 8.8pt;
    font-weight: 900;
    color: #0f172a;
  }
  .box-card p, .box-card ul {
    font-size: 8pt;
    margin: 0;
  }

  .diagram-wrap {
    border: 1.5px solid #cbd5e1;
    border-radius: 12px;
    padding: 10px;
    background: #f8fafc;
    margin: 8px 0 10px 0;
    text-align: center;
  }
  .diagram-caption {
    font-size: 7.6pt;
    font-weight: 800;
    color: #475569;
    margin-top: 4px;
  }

  .screenshot-card {
    border: 1.5px solid #94a3b8;
    border-radius: 10px;
    overflow: hidden;
    background: #0f172a;
    margin: 8px 0 10px 0;
  }
  .screenshot-card img.guide-screenshot {
    display: block;
    width: 100%;
    max-height: 215px;
    object-fit: contain;
    background: #020617;
  }
  .screenshot-cap {
    background: #f1f5f9;
    color: #1e293b;
    padding: 5px 10px;
    font-size: 7.8pt;
    font-weight: 800;
    text-align: center;
    border-top: 1px solid #cbd5e1;
  }

  .wa-qr-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin: 8px 0;
  }
  .wa-qr-card {
    display: flex;
    align-items: center;
    gap: 10px;
    border: 1.5px solid #10b981;
    border-radius: 10px;
    padding: 8px 10px;
    background: #ecfdf5;
  }
  .wa-qr-card img {
    width: 68px;
    height: 68px;
    border-radius: 6px;
    background: #fff;
    padding: 2px;
    border: 1px solid #a7f3d0;
    flex-shrink: 0;
  }

  .sig-block {
    margin-top: 14px;
    border: 1.5px solid #1e3a8a;
    border-radius: 12px;
    padding: 12px 16px;
    background: #f8fafc;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
  }
  .sig-images {
    position: relative;
    width: 170px;
    height: 74px;
  }
  .sig-images img.stamp-osn {
    position: absolute;
    left: 0;
    top: 2px;
    height: 68px;
    opacity: 0.9;
  }
  .sig-images img.ttd {
    position: absolute;
    left: 42px;
    top: 8px;
    height: 54px;
  }
  .sig-images img.stamp-lkp {
    position: absolute;
    right: 0;
    top: 4px;
    height: 64px;
    opacity: 0.85;
  }
</style>
</head>
<body>

<!-- =======================================================================
     HALAMAN 1: SAMPUL RESMI DOKUMEN PEMBELAJARAN LENGKAP
======================================================================== -->
<section class="cover-page">
  <div>
    <div class="logo-strip">
      ${logoKemendikdasmenPuspresnas ? `<img src="${logoKemendikdasmenPuspresnas}" alt="Kemendikdasmen Pusat Prestasi Nasional" style="height:28px; max-width:120px;" />` : ''}
      ${logoPuspresnasSwoosh ? `<img src="${logoPuspresnasSwoosh}" alt="Puspresnas Pusat Prestasi Nasional" style="height:26px; max-width:100px;" />` : ''}
      ${logoAtma ? `<img src="${logoAtma}" alt="ATMA" style="height:30px;" />` : ''}
      ${logoOsn ? `<img src="${logoOsn}" alt="OSN" style="height:32px;" />` : ''}
      ${logoLkp ? `<img src="${logoLkp}" alt="LKP Prestasi Nusantara" style="height:30px;" />` : ''}
      ${logoRumahPendidikan ? `<img src="${logoRumahPendidikan}" alt="Rumah Pendidikan" style="height:24px; max-width:95px;" />` : ''}
    </div>

    <div class="cover-hero">
      <span class="cover-tag">DOKUMEN PEMBELAJARAN MASTER &bull; KOMPREHENSIF &amp; RINCI</span>
      <h1>${escapeHtml(LEARNING_DOC_META.title)}</h1>
      <p>${escapeHtml(LEARNING_DOC_META.subtitle)} — Mencakup seluruh alur kerja, anatomi fitur, logika fungsi sistem, hak akses, skema penilaian, integrasi WhatsApp &amp; Puspresnas, bonus eksklusif peserta closing, export kontak <code>.TXT</code>, hingga keuntungan strategis bagi setiap peran.</p>
    </div>

    <div class="cover-pillars">
      <div class="pillar-card">
        <h4>1. Alur &amp; Operasional Lengkap</h4>
        <p>Penjabaran terstruktur dari hulu ke hilir: pendaftaran individu/kolektif/sekolah, ujian 20 soal sekaligus, penilaian otomatis, hingga penerbitan E-Sertifikat.</p>
      </div>
      <div class="pillar-card gold">
        <h4>2. Monetisasi Closing &amp; Bonus</h4>
        <p>Tata kelola gatekeeping Tiket Babak Final (<code>AKTIF_LUNAS</code>), pembukaan akses otomatis 2 bonus eksklusif Google Drive, serta Meta Pixel CAPI/Browser Purchase.</p>
      </div>
      <div class="pillar-card teal">
        <h4>3. Ekosistem Terintegrasi &amp; CRM</h4>
        <p>Kewajiban bergabung Grup &amp; Saluran WhatsApp resmi, Export All Contact <code>.TXT</code> berfilter babak ujian, 7 Template CRM, dan sinkronisasi Puspresnas.</p>
      </div>
    </div>

    <div class="cover-meta-box">
      <table class="cover-meta-table">
        <tr><td class="lbl">Nomor Dokumen</td><td>: <strong>${docNumber}</strong></td></tr>
        <tr><td class="lbl">Platform &amp; Penyelenggara</td><td>: <strong>ATMA — Asesmen Talenta Muda Akademik &bull; LKP Prestasi Nusantara</strong></td></tr>
        <tr><td class="lbl">Kompetisi</td><td>: <strong>Olimpiade Siswa Nasional (OSN) 2026 — PAUD/TK, SD/MI, SMP/MTs</strong></td></tr>
        <tr><td class="lbl">Cakupan Mata Pelajaran</td><td>: Matematika, IPA (Sains), Bahasa Indonesia, dan Bahasa Inggris</td></tr>
        <tr><td class="lbl">Babak Kompetisi</td><td>: Simulasi Ujian (24/7) &bull; Babak Penyisihan &bull; Babak Final (Khusus Closing)</td></tr>
        <tr><td class="lbl">Tanggal Terbit</td><td>: ${escapeHtml(generatedDate)}</td></tr>
      </table>
      <div class="cover-qr-wrap">
        <img src="${qrDoc}" alt="QR Verifikasi Dokumen" />
        <span>VERIFIKASI RESMI</span>
      </div>
    </div>

    <div class="callout emerald" style="margin-top: 12px;">
      <span class="callout-title">Cara Memanfaatkan Dokumen Pembelajaran Ini</span>
      Dokumen ini dirancang sebagai buku pegangan belajar menyeluruh bagi <strong>Admin Pusat</strong>, <strong>Tim CRM &amp; Broadcast</strong>, <strong>Perwakilan Sekolah</strong>, <strong>Orang Tua/Wali</strong>, dan <strong>Peserta</strong> agar memahami tidak hanya <em>cara mengklik tombol</em>, tetapi juga <strong>mengapa fitur tersebut ada, bagaimana logika kerjanya di balik layar, dan apa keuntungannya</strong>.
    </div>
  </div>

  <div class="cover-footer">
    <span><strong>LKP PRESTASI NUSANTARA</strong> &bull; Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023 &bull; NPSN: K9997632</span>
    <span>Edisi Lengkap 2026</span>
  </div>
</section>

<!-- =======================================================================
     HALAMAN 2: DAFTAR ISI & PETA ARSITEKTUR EKOSISTEM
======================================================================== -->
<div class="page-break"></div>

<div class="chapter-header">
  <span class="bab-pill">PETA DOKUMEN</span>
  <span class="bab-target">Struktur 8 Bab Pembelajaran</span>
  <h2>Daftar Isi &amp; Peta Arsitektur Keseluruhan Sistem ATMA CBT OSN 2026</h2>
  <p>Ringkasan modul sistem, interaksi antarperan, serta alur aliran data dari Portal Pendaftaran hingga E-Sertifikat &amp; Bonus Closing.</p>
</div>

<table class="std-table">
  <thead>
    <tr>
      <th>Bab</th>
      <th>Judul Pembahasan &amp; Fokus Pembelajaran</th>
      <th>Sasaran Pembaca</th>
    </tr>
  </thead>
  <tbody>
    ${tocRows}
  </tbody>
</table>

<h3>Diagram Alur Ekosistem End-to-End Aplikasi ATMA OSN 2026</h3>
<div class="diagram-wrap">
  <svg width="100%" viewBox="0 0 820 215" xmlns="http://www.w3.org/2000/svg" style="font-family: Arial, sans-serif;">
    <defs>
      <marker id="arrowBlue" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
        <path d="M0,0 L0,6 L7,3 z" fill="#1e3a8a" />
      </marker>
      <marker id="arrowGreen" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
        <path d="M0,0 L0,6 L7,3 z" fill="#059669" />
      </marker>
    </defs>

    <!-- Row 1 Boxes -->
    <rect x="10" y="14" width="145" height="62" rx="10" fill="#eff6ff" stroke="#1e3a8a" stroke-width="2" />
    <text x="82" y="34" font-size="10" font-weight="bold" fill="#1e3a8a" text-anchor="middle">1. PENDAFTARAN</text>
    <text x="82" y="48" font-size="8.2" fill="#334155" text-anchor="middle">Wali / Kolektif / Sekolah</text>
    <text x="82" y="61" font-size="8.2" fill="#334155" text-anchor="middle">Token Otomatis + Kartu PDF</text>

    <line x1="155" y1="45" x2="177" y2="45" stroke="#1e3a8a" stroke-width="2" marker-end="url(#arrowBlue)" />

    <rect x="180" y="14" width="150" height="62" rx="10" fill="#ecfdf5" stroke="#059669" stroke-width="2" />
    <text x="255" y="34" font-size="10" font-weight="bold" fill="#065f46" text-anchor="middle">2. WAJIB KOMUNITAS WA</text>
    <text x="255" y="48" font-size="8.2" fill="#064e3b" text-anchor="middle">Join Grup WhatsApp Resmi</text>
    <text x="255" y="61" font-size="8.2" fill="#064e3b" text-anchor="middle">&amp; Ikuti Saluran WA OSN</text>

    <line x1="330" y1="45" x2="352" y2="45" stroke="#1e3a8a" stroke-width="2" marker-end="url(#arrowBlue)" />

    <rect x="355" y="14" width="145" height="62" rx="10" fill="#eef2ff" stroke="#4338ca" stroke-width="2" />
    <text x="427" y="34" font-size="10" font-weight="bold" fill="#312e81" text-anchor="middle">3. RUANG UJIAN CBT</text>
    <text x="427" y="48" font-size="8.2" fill="#334155" text-anchor="middle">20 Soal Sekaligus + TTS</text>
    <text x="427" y="61" font-size="8.2" fill="#334155" text-anchor="middle">Anti-Cheat + Auto-Submit</text>

    <line x1="500" y1="45" x2="522" y2="45" stroke="#1e3a8a" stroke-width="2" marker-end="url(#arrowBlue)" />

    <rect x="525" y="14" width="140" height="62" rx="10" fill="#fffbeb" stroke="#d97706" stroke-width="2" />
    <text x="595" y="34" font-size="10" font-weight="bold" fill="#92400e" text-anchor="middle">4. REKAP &amp; CLOSING</text>
    <text x="595" y="48" font-size="8.2" fill="#78350f" text-anchor="middle">Blind Receipt + Penilaian</text>
    <text x="595" y="61" font-size="8.2" fill="#78350f" text-anchor="middle">Tiket Final IDR 99.000</text>

    <line x1="665" y1="45" x2="687" y2="45" stroke="#059669" stroke-width="2" marker-end="url(#arrowGreen)" />

    <rect x="690" y="14" width="120" height="62" rx="10" fill="#f0fdf4" stroke="#16a34a" stroke-width="2" />
    <text x="750" y="34" font-size="10" font-weight="bold" fill="#166534" text-anchor="middle">5. OUTPUT LUNAS</text>
    <text x="750" y="48" font-size="8.2" fill="#14532d" text-anchor="middle">Babak Final &amp; E-Sertifikat</text>
    <text x="750" y="61" font-size="8.2" fill="#14532d" text-anchor="middle">+ 2 Bonus Closing Drive</text>

    <!-- Connector Down to Row 2 -->
    <line x1="595" y1="76" x2="595" y2="112" stroke="#1e3a8a" stroke-width="2" marker-end="url(#arrowBlue)" />
    <line x1="427" y1="76" x2="427" y2="112" stroke="#1e3a8a" stroke-width="2" marker-end="url(#arrowBlue)" />
    <line x1="255" y1="76" x2="255" y2="112" stroke="#059669" stroke-width="2" marker-end="url(#arrowGreen)" />

    <!-- Row 2 Admin & Integrations -->
    <rect x="10" y="116" width="250" height="82" rx="10" fill="#f1f5f9" stroke="#334155" stroke-width="1.8" />
    <text x="135" y="136" font-size="9.5" font-weight="bold" fill="#0f172a" text-anchor="middle">CRM &amp; EXPORT KONTAK (.TXT)</text>
    <text x="135" y="152" font-size="8" fill="#334155" text-anchor="middle">Filter per Babak (Simulasi/Penyisihan/Final)</text>
    <text x="135" y="165" font-size="8" fill="#334155" text-anchor="middle">Format +628xxx,+628yyy Siap Broadcast</text>
    <text x="135" y="178" font-size="8" fill="#047857" font-weight="bold" text-anchor="middle">7 Template WhatsApp Follow-Up Otomatis</text>

    <rect x="280" y="116" width="260" height="82" rx="10" fill="#faf5ff" stroke="#7e22ce" stroke-width="1.8" />
    <text x="410" y="136" font-size="9.5" font-weight="bold" fill="#581c87" text-anchor="middle">DASHBOARD ADMIN 5 SUB-TAB</text>
    <text x="410" y="152" font-size="8" fill="#334155" text-anchor="middle">Rekap Nilai &bull; Manajemen Peserta &amp; Juara</text>
    <text x="410" y="165" font-size="8" fill="#334155" text-anchor="middle">Bank Soal (Excel/AI) &bull; Jadwal &amp; Anti-Cheat</text>
    <text x="410" y="178" font-size="8" fill="#6b21a8" font-weight="bold" text-anchor="middle">Backup/Restore JSON + Sampel/Fiktif Unik</text>

    <rect x="560" y="116" width="250" height="82" rx="10" fill="#f0fdfa" stroke="#0f766e" stroke-width="1.8" />
    <text x="685" y="136" font-size="9.5" font-weight="bold" fill="#134e4a" text-anchor="middle">INTEGRASI &amp; TRACKING EKSTERNAL</text>
    <text x="685" y="152" font-size="8" fill="#334155" text-anchor="middle">Auto-Sync Pusat Prestasi Nasional (Puspresnas)</text>
    <text x="685" y="165" font-size="8" fill="#334155" text-anchor="middle">Meta Pixel Events (CompleteReg &amp; Purchase 99rb)</text>
    <text x="685" y="178" font-size="8" fill="#0f766e" font-weight="bold" text-anchor="middle">Akses Publik Cek Juara, Silabus &amp; Juknis</text>
  </svg>
  <div class="diagram-caption">Gambar 1.1 — Arsitektur Lengkap Aliran Data, Komunitas WA, Proses Ujian, Closing Bonus, dan Sinkronisasi Eksternal ATMA 2026</div>
</div>

<!-- =======================================================================
     HALAMAN 3: BAB 1 - VISI, KATEGORI & FONDASI SISTEM
======================================================================== -->
<div class="page-break"></div>

<div class="chapter-header">
  <span class="bab-pill">BAB 1</span>
  <span class="bab-target">Fondasi &amp; Struktur Akademik</span>
  <h2>Visi, Arsitektur Ekosistem &amp; Manfaat Strategis Sistem ATMA OSN 2026</h2>
  <p>Memahami struktur jenjang lomba, mata pelajaran, kuota pengerjaan, serta pilar teknologi server-side database yang mendasari aplikasi.</p>
</div>

<h3>1.1 Identitas Platform &amp; Penyelenggara Resmi</h3>
<p><strong>ATMA (Asesmen Talenta Muda Akademik)</strong> adalah platform asesmen Computer-Based Test (CBT) modern yang dirancang khusus oleh <strong>LKP Prestasi Nusantara</strong> untuk menyelenggarakan <strong>Olimpiade Siswa Nasional (OSN) 2026</strong> secara daring berskala nasional. Sistem berjalan dengan arsitektur hibrid Angular + Node.js/Express dengan penyimpanan data persisten terpusat (<code>cbt-database.json</code>) dan sinkronisasi waktu nyata lintas perangkat.</p>

<div class="grid-3">
  <div class="box-card">
    <h4>3 Kategori Jenjang</h4>
    <ul>
      <li><strong>KATEGORI A (PAUD/TK)</strong></li>
      <li><strong>KATEGORI B (SD/MI)</strong></li>
      <li><strong>KATEGORI C (SMP/MTs)</strong></li>
    </ul>
  </div>
  <div class="box-card">
    <h4>4 Mata Pelajaran Utama</h4>
    <ul>
      <li><strong>Matematika</strong></li>
      <li><strong>IPA (Sains)</strong></li>
      <li><strong>Bahasa Indonesia</strong></li>
      <li><strong>Bahasa Inggris</strong></li>
    </ul>
  </div>
  <div class="box-card">
    <h4>3 Babak Berjenjang</h4>
    <ul>
      <li><strong>Simulasi Ujian</strong> (Buka 24/7)</li>
      <li><strong>Babak Penyisihan</strong> (Terjadwal)</li>
      <li><strong>Babak Final</strong> (Tiket Lunas)</li>
    </ul>
  </div>
</div>

<h3>1.2 Struktur Data &amp; Fungsi Utama Mesin Aplikasi</h3>
<table class="std-table">
  <thead>
    <tr>
      <th>Komponen Sistem</th>
      <th>Fungsi Teknis</th>
      <th>Manfaat Praktis untuk Penyelenggara &amp; Peserta</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Mesin Registrasi &amp; Token Unik</strong></td>
      <td>Menghasilkan ID Siswa (<code>REG-...</code>) dan Token Akses unik per peserta serta memetakan normalisasi nomor WA <code>628...</code> / <code>+628...</code>.</td>
      <td>Satu wali bisa mendaftarkan banyak anak sekaligus dalam 1 klik, atau perwakilan sekolah mendaftarkan rombongan siswa dengan nomor peserta kolektif.</td>
    </tr>
    <tr>
      <td><strong>Bank Soal Multi-Kategori (720+ Butir Resmi)</strong></td>
      <td>Menyimpan soal PG Tunggal &amp; PG Kompleks lengkap dengan teks stimulus bacaan, gambar stimulus (AI/Upload), bobot skor, dan pembahasan.</td>
      <td>Setiap babak dan kategori mendapatkan 20 soal aktif yang terfilter tepat sesuai jenjang, mapel, dan babak tanpa kebocoran soal antarkelas.</td>
    </tr>
    <tr>
      <td><strong>Gatekeeping Jadwal &amp; Kuota 2x</strong></td>
      <td>Memvalidasi waktu server (WIB) untuk Penyisihan/Final dan membatasi kuota pengerjaan standar <code>2x</code> per peserta (dapat di-reset admin).</td>
      <td>Mencegah kecurangan pengulangan ujian tanpa batas serta memberi kejelasan hitung mundur jadwal ujian secara langsung di portal.</td>
    </tr>
    <tr>
      <td><strong>Closing Bonus &amp; Tiket Final Engine</strong></td>
      <td>Mengunci Babak Final &amp; E-Sertifikat saat status <code>TERKUNCI</code> dan otomatis membuka Final, Sertifikat, serta 2 Google Drive Bonus saat <code>AKTIF_LUNAS</code>.</td>
      <td>Memaksimalkan konversi peserta closing karena nilai tambah (Playbook 1M &amp; Bank Soal Strategi Juara) langsung terbuka otomatis begitu status lunas.</td>
    </tr>
    <tr>
      <td><strong>Sinkronisasi Puspresnas &amp; Export Kontak</strong></td>
      <td>Mengekspos API pembacaan &amp; push otomatis ke app Pusat Prestasi Nasional dan mengekspor daftar nomor telepon <code>.TXT</code> terfilter babak ujian.</td>
      <td>Data sertifikat terverifikasi nasional seketika dan tim CRM dapat langsung mem-broadcast WA follow-up tepat sasaran berdasarkan status pengerjaan ujian.</td>
    </tr>
  </tbody>
</table>

<div class="screenshot-card avoid-break">
  ${screenPortal ? `<img src="${screenPortal}" alt="Portal Utama ATMA OSN 2026" class="guide-screenshot" />` : ''}
  <div class="screenshot-cap">Gambar 1.2 — Portal Utama ATMA OSN 2026 dengan Panel Aksi Publik, Login Siswa, Pendaftaran Kolektif, dan Akses Komunitas WhatsApp</div>
</div>

<!-- =======================================================================
     HALAMAN 4: BAB 2 - ALUR PENDAFTARAN, LOGIN & KEWAJIBAN WHATSAPP
======================================================================== -->
<div class="page-break"></div>

<div class="chapter-header">
  <span class="bab-pill">BAB 2</span>
  <span class="bab-target">Peserta, Wali &amp; Sekolah</span>
  <h2>Alur End-to-End Pendaftaran, Login Siswa &amp; Kewajiban Grup + Saluran WhatsApp</h2>
  <p>Panduan langkah demi langkah bagi peserta individu, orang tua/wali multi-anak, perwakilan sekolah, dan prosedur wajib bergabung ke komunitas WhatsApp resmi.</p>
</div>

<h3>2.1 Tiga Jalur Pendaftaran Resmi di Portal</h3>
<div class="grid-3">
  <div class="box-card">
    <h4>Jalur A: Daftar Baru (Orang Tua / Wali)</h4>
    <p>Masuk ke tab <strong>Daftar Baru</strong>. Isi Data Wali 1 kali (Email, Nama Wali, No. WA Aktif, Kota, Alamat), lalu tambahkan Data Anak (#1, #2, dst.). Setiap anak boleh memilih lebih dari 1 mapel (Matematika, IPA, B. Indonesia, B. Inggris). Klik <em>Daftarkan Peserta &amp; Generate Token</em> untuk langsung memperoleh <strong>Kartu Peserta Digital + PDF</strong>.</p>
  </div>
  <div class="box-card">
    <h4>Jalur B: Perwakilan Sekolah</h4>
    <p>Klik tombol <strong>Daftar Sebagai Perwakilan Sekolah &amp; Dapatkan Benefit Khusus</strong> di kolom kiri Portal. Isi Identitas Sekolah &amp; PIC (Guru Pembina), tambahkan daftar siswa kolektif dengan satu klik <em>Tambah Siswa</em>. Mendapat benefit pendampingan institusional dan rekap peserta sekolah terpusat.</p>
  </div>
  <div class="box-card">
    <h4>Jalur C: Import / Input Admin</h4>
    <p>Admin dapat menambahkan peserta secara cepat melalui tab <em>Peserta</em> atau membangkitkan sampel data simulasi/fiktif unik untuk pengujian sistem tanpa mencemari data peserta pendaftar asli.</p>
  </div>
</div>

<h3>2.2 Alur Login Masuk Ruang Ujian &amp; Validasi Kecocokan Data</h3>
<ol>
  <li>Buka tab <strong>Login Siswa</strong> pada Portal Utama ATMA.</li>
  <li>Pilih <strong>Jenis / Babak Ujian</strong> (<code>Simulasi Ujian</code> buka 24/7, <code>Babak Penyisihan</code>, atau <code>Babak Final</code>), <strong>Mata Pelajaran</strong>, dan <strong>Kategori Kelas</strong>.</li>
  <li>Masukkan <strong>Nama Lengkap Anak</strong> dan <strong>Nomor Telepon / WhatsApp Terdaftar</strong> (sistem secara cerdas mencocokkan format <code>08...</code>, <code>628...</code>, maupun <code>+628...</code>).</li>
  <li><strong>Deteksi Ketidaksesuaian Otomatis (Mismatch Helper):</strong> Jika siswa memilih Kategori Kelas atau Mata Pelajaran yang berbeda dari data pendaftaran awalnya, sistem memunculkan modal penyesuaian dengan tombol <em>Sesuaikan Pilihan Terdaftar Otomatis</em> agar siswa tidak salah masuk kelas.</li>
  <li><strong>Pemeriksaan Jadwal &amp; Kuota:</strong> Untuk Penyisihan/Final, server memverifikasi rentang waktu jadwal WIB. Jika belum dimulai, tampil jam hitung mundur (countdown). Sistem juga memverifikasi kuota pengerjaan (maksimal 2x default).</li>
</ol>

<div class="callout emerald avoid-break">
  <span class="callout-title">KEWAJIBAN MUTLAK BAGI SELURUH PESERTA TERDAFTAR: JOIN GRUP &amp; SALURAN WHATSAPP RESMI</span>
  <p style="margin-bottom:4px;"><strong>Semua peserta yang sudah terdaftar WAJIB bergabung ke Grup WhatsApp Resmi dan juga WAJIB mengikuti Saluran (Channel) WhatsApp OSN</strong> untuk mendapatkan pengumuman jadwal ujian susulan/final, panduan teknis terbaru, pengumuman hasil peringkat, pembagian E-Sertifikat, serta klaim bonus eksklusif.</p>
  <ul style="margin-bottom:0;">
    <li><strong>Link Join Grup WhatsApp Resmi:</strong> <code>${escapeHtml(OFFICIAL_WA_GROUP_URL)}</code></li>
    <li><strong>Saluran WhatsApp Resmi:</strong> <code>${escapeHtml(OFFICIAL_WA_CHANNEL_INVITE_TEXT)}</code></li>
  </ul>
</div>

<div class="wa-qr-row avoid-break">
  <div class="wa-qr-card">
    <img src="${qrWaGroup}" alt="QR Grup WhatsApp Resmi OSN" />
    <div>
      <strong style="font-size:8.6pt; color:#064e3b; display:block;">1. WAJIB JOIN GRUP WHATSAPP</strong>
      <span style="font-size:7.6pt; color:#065f46; display:block; word-break:break-all;">${escapeHtml(OFFICIAL_WA_GROUP_URL)}</span>
      <span style="font-size:7.2pt; color:#047857;">Scan QR atau klik tombol Join Grup WA di Portal / Kartu Peserta.</span>
    </div>
  </div>
  <div class="wa-qr-card">
    <img src="${qrWaChannel}" alt="QR Saluran WhatsApp OSN" />
    <div>
      <strong style="font-size:8.6pt; color:#064e3b; display:block;">2. WAJIB IKUTI SALURAN WHATSAPP</strong>
      <span style="font-size:7.6pt; color:#065f46; display:block; word-break:break-all;">${escapeHtml(OFFICIAL_WA_CHANNEL_URL)}</span>
      <span style="font-size:7.2pt; color:#047857;">Siaran informasi satu arah bebas tenggelam langsung dari Panitia Pusat.</span>
    </div>
  </div>
</div>

<!-- =======================================================================
     HALAMAN 5: BAB 3 - RUANG UJIAN CBT, ANTI-CHEAT, TTS & PENILAIAN
======================================================================== -->
<div class="page-break"></div>

<div class="chapter-header">
  <span class="bab-pill">BAB 3</span>
  <span class="bab-target">Ruang Ujian CBT &amp; Sistem Skoring</span>
  <h2>Panduan Ruang Ujian 20 Soal Sekaligus, Fitur Suara (TTS), Anti-Cheat &amp; Rumus Penilaian</h2>
  <p>Memahami pengalaman pengerjaan soal di sisi peserta serta mekanisme kalkulasi nilai dan keamanan integritas ujian di sisi server.</p>
</div>

<h3>3.1 Tampilan Ruang Ujian 20 Soal Sekaligus &amp; Navigasi Cepat</h3>
<div class="grid-2">
  <div class="box-card">
    <h4>Tampilan 20 Soal Tanpa Paging Lambat</h4>
    <p>Semua 20 soal ditampilkan sekaligus dalam 1 halaman terstruktur sehingga peserta tidak kehilangan konteks saat berpindah nomor, didukung panel kanan <strong>Navigasi Penjelajah Soal</strong> untuk melompat langsung ke nomor tertentu dan memantau indikator terjawab (hijau) vs belum dijawab.</p>
  </div>
  <div class="box-card">
    <h4>Dukungan Pilihan Ganda Tunggal &amp; Kompleks</h4>
    <p>Untuk soal <code>PG</code>, peserta memilih 1 jawaban terbaik (A/B/C/D). Untuk soal <code>PG_Kompleks</code>, peserta dapat mencentang lebih dari 1 pernyataan benar sekaligus; sistem menormalisasi kunci jawaban terurut alfabetis (misal <code>A,C</code>).</p>
  </div>
  <div class="box-card">
    <h4>Text-to-Speech (TTS) Suara Ramah Anak</h4>
    <p>Setiap butir soal dilengkapi tombol <strong>Dengarkan Soal</strong>. Sistem memilih suara wanita natural berintonasi jernih—otomatis memakai aksen <code>en-US</code> untuk Bahasa Inggris dan <code>id-ID</code> untuk mapel lainnya—sangat membantu peserta Kategori A (PAUD/TK) dan SD kelas awal.</p>
  </div>
  <div class="box-card">
    <h4>Auto-Save Sesi Lokal &amp; Auto-Prompt Selesai</h4>
    <p>Setiap klik jawaban langsung tersimpan otomatis di <code>localStorage</code> beserta sisa timer. Jika halaman tidak sengaja tertutup/refresh, ujian berlanjut dari jawaban &amp; sisa detik terakhir. Saat soal ke-20 selesai dijawab, modal konfirmasi kirim muncul otomatis.</p>
  </div>
</div>

<div class="screenshot-card avoid-break">
  ${screenExam ? `<img src="${screenExam}" alt="Ruang Ujian CBT ATMA" class="guide-screenshot" />` : ''}
  <div class="screenshot-cap">Gambar 3.1 — Antarmuka Ruang Ujian CBT ATMA: Timer Merah Real-Time, Banner Status Tiket Final, Soal Sekaligus, TTS, dan Penjelajah Nomor</div>
</div>

<h3>3.2 Mekanisme Anti-Cheat &amp; Rumus Kalkulasi Nilai Resmi</h3>
<table class="std-table">
  <thead>
    <tr>
      <th>Aspek Teknis</th>
      <th>Aturan &amp; Rumus Baku di Server</th>
      <th>Tujuan / Dampak</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Skor Nilai Akhir (Skala 0–100)</strong></td>
      <td><code>Nilai Akhir = Math.round((Total Benar / 20) * 100)</code><br/>Atau berbobot jika soal memakai bobot khusus; standar kuota 20 butir = 5 poin/soal.</td>
      <td>Standarisasi penilaian objektif lintas kategori &amp; mata pelajaran, instan tanpa koreksi manual.</td>
    </tr>
    <tr>
      <td><strong>Kriteria Kelulusan (Passing Grade)</strong></td>
      <td><code>Nilai Akhir &gt;= 70</code> dinyatakan <strong>LOLOS</strong> (Lulus ke tahap berikutnya / layak rekomendasi juara); <code>&lt; 70</code> berstatus belum lolos.</td>
      <td>Menjaga standar mutu akademik peserta Olimpiade Siswa Nasional sekaligus penentu daftar Juara Publik.</td>
    </tr>
    <tr>
      <td><strong>Pemeringkatan Tie-Breaker</strong></td>
      <td>1) Nilai Akhir Tertinggi &rarr; 2) Total Benar Terbanyak &rarr; 3) Waktu Pengerjaan Tercepat (detik paling sedikit).</td>
      <td>Jika dua peserta sama-sama meraih nilai 95, peserta dengan waktu pengerjaan lebih cepat menempati peringkat lebih tinggi.</td>
    </tr>
    <tr>
      <td><strong>Blind Score Receipt (Tanda Terima)</strong></td>
      <td>Saat ujian dikirim, siswa mendapat <strong>Bukti Tanda Terima Ujian PDF</strong> berisi Nomor Referensi tanpa langsung membuka kunci jawaban mentah.</td>
      <td>Menjaga kerahasiaan bank soal agar tidak disebarluaskan selama periode lomba masih berlangsung.</td>
    </tr>
    <tr>
      <td><strong>Anti-Cheat Window Blur &amp; Tab Switch</strong></td>
      <td>Jika <code>ANTI_CHEAT_ENABLED = TRUE</code>, perpindahan tab/jendela mengaburkan layar soal, memunculkan peringatan, dan menambah penghitung <code>pelanggaranTab</code> ke server.</td>
      <td>Menekan potensi menyontek lewat tab browser lain dan memberi log pengawasan transparan di Rekap Admin.</td>
    </tr>
  </tbody>
</table>

<!-- =======================================================================
     HALAMAN 6: BAB 4 - TIKET FINAL, E-SERTIFIKAT & BONUS EKSKLUSIF CLOSING
======================================================================== -->
<div class="page-break"></div>

<div class="chapter-header">
  <span class="bab-pill">BAB 4</span>
  <span class="bab-target">Closing, Sertifikat &amp; Bonus Eksklusif</span>
  <h2>Mekanisme Tiket Babak Final (IDR 99.000), E-Sertifikat Digital &amp; Bonus Peserta Closing</h2>
  <p>Memahami alur verifikasi pembayaran, perubahan status TERKUNCI menjadi AKTIF_LUNAS, serta pembukaan akses otomatis 2 hadiah bonus eksklusif Google Drive.</p>
</div>

<h3>4.1 Perbedaan Hak Akses Status <code>TERKUNCI</code> vs <code>AKTIF_LUNAS</code></h3>
<table class="std-table">
  <thead>
    <tr>
      <th>Fitur &amp; Hak Akses Peserta</th>
      <th>Status <code>TERKUNCI</code> (Belum Closing)</th>
      <th>Status <code>AKTIF_LUNAS</code> (Sudah Closing Final)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Simulasi Ujian &amp; Babak Penyisihan</strong></td>
      <td><strong style="color:#059669;">TERBUKA</strong> (Sesuai jadwal &amp; kuota 2x)</td>
      <td><strong style="color:#059669;">TERBUKA</strong> (Sesuai jadwal &amp; kuota 2x)</td>
    </tr>
    <tr>
      <td><strong>Akses Ujian Babak Final</strong></td>
      <td><strong style="color:#dc2626;">TERKUNCI</strong> (Tampil Modal Rekening BCA + WA Konfirmasi)</td>
      <td><strong style="color:#059669;">TERBUKA PENUH</strong> (+ Pencatatan Event Purchase IDR 99.000)</td>
    </tr>
    <tr>
      <td><strong>Preview &amp; Unduh E-Sertifikat Resmi (PDF)</strong></td>
      <td><strong style="color:#dc2626;">TERKUNCI</strong> di Portal/Ruang Ujian Siswa</td>
      <td><strong style="color:#059669;">TERBUKA PENUH</strong> (3 Babak + QR Code + Predikat Juara Admin)</td>
    </tr>
    <tr>
      <td><strong>Bonus #1: BONUS OSN Playbook 1 Million Special Free</strong></td>
      <td><strong style="color:#dc2626;">TERKUNCI DI SERVER</strong> (Link Google Drive tidak dikirim)</td>
      <td><strong style="color:#059669;">TERBUKA OTOMATIS</strong> (Bisa diakses langsung di Portal, Modal Hasil Ujian &amp; Ruang Ujian)</td>
    </tr>
    <tr>
      <td><strong>Bonus #2: BONUS Bank Soal Strategi Juara Olimpiade</strong></td>
      <td><strong style="color:#dc2626;">TERKUNCI DI SERVER</strong> (Link Google Drive tidak dikirim)</td>
      <td><strong style="color:#059669;">TERBUKA OTOMATIS</strong> (Bisa diakses langsung melalui Folder Google Drive resmi)</td>
    </tr>
  </tbody>
</table>

<h3>4.2 Keamanan Ganda &amp; Cara Klaim Bonus Eksklusif Peserta Closing</h3>
<div class="callout amber avoid-break">
  <span class="callout-title">PENGAMANAN SERVER-SIDE UNTUK BONUS PESERTA CLOSING</span>
  Demi menjaga eksklusivitas bagi peserta yang benar-benar telah melakukan closing (pelunasan Tiket Babak Final ke <strong>BCA 555-512-4926 A/N ATMA</strong> sebesar <strong>IDR 99.000</strong>), tautan Google Drive bonus <strong>tidak dipublikasikan bebas di kode tampilan sebelum diverifikasi</strong>. Server hanya mengirimkan tautan aktif ketika status siswa tervalidasi <code>AKTIF_LUNAS</code> melalui endpoint <code>/api/students/check-final-status</code>, <code>/api/students/login</code>, atau <code>/api/exam/submit</code>.
</div>

<div class="grid-2 avoid-break">
  <div class="box-card" style="border-color:#f59e0b; background:#fffbeb;">
    <h4>🎁 Bonus #1: BONUS OSN Playbook 1 Million Special Free</h4>
    <p style="margin-bottom:5px;">Panduan komprehensif strategi belajar intensif, teknik manajemen waktu ujian, dan kerangka berpikir pemenang olimpiade nasional senilai Rp 1.000.000 secara gratis khusus peserta closing.</p>
    <p style="font-size:7.4pt; word-break:break-all;"><strong>Link Resmi (Terbuka saat AKTIF_LUNAS):</strong><br/><code>https://drive.google.com/drive/folders/1NOcl4hoPVUnQ6lwu4sYp5tnOhovY6JD6?usp=sharing</code></p>
  </div>
  <div class="box-card" style="border-color:#10b981; background:#ecfdf5;">
    <h4>🎁 Bonus #2: BONUS Bank Soal Strategi Juara Olimpiade</h4>
    <p style="margin-bottom:5px;">Kumpulan bank soal latihan unggulan beserta strategi pembedahan pola soal tingkat nasional sebagai bekal maksimal menghadapi Babak Final.</p>
    <p style="font-size:7.4pt; word-break:break-all;"><strong>Link Resmi (Terbuka saat AKTIF_LUNAS):</strong><br/><code>https://drive.google.com/drive/folders/1XxF-kAjuYoOavKgIYO4zQ8-KmPyS2SLr?usp=sharing</code></p>
  </div>
</div>

<h3>4.3 Tiga Lokasi Akses Bonus bagi Peserta yang Sudah Closing</h3>
<ul>
  <li><strong>Portal Utama &rarr; Tombol "🎁 Klaim Bonus Eksklusif Peserta Closing":</strong> Masukkan Nama Lengkap Anak dan No. WhatsApp terdaftar. Jika status Anda <code>AKTIF_LUNAS</code>, kedua tombol Google Drive langsung muncul aktif. Jika masih <code>TERKUNCI</code>, sistem menampilkan status terkunci dan panduan konfirmasi transfer BCA.</li>
  <li><strong>Banner Hijau di Atas Ruang Ujian:</strong> Peserta yang login dalam status <code>AKTIF_LUNAS</code> melihat tombol <strong>🎁 Bonus Closing</strong> tepat di sebelah tombol Unduh E-Sertifikat.</li>
  <li><strong>Modal Bukti Tanda Terima Selesai Ujian:</strong> Setelah mengirimkan jawaban ujian, kotak emas <em>Bonus Eksklusif Peserta Closing Terbuka</em> langsung ditampilkan bagi peserta lunas.</li>
</ul>

<!-- =======================================================================
     HALAMAN 7: BAB 5 - DASHBOARD ADMIN PUSAT (5 SUB-TAB)
======================================================================== -->
<div class="page-break"></div>

<div class="chapter-header">
  <span class="bab-pill">BAB 5</span>
  <span class="bab-target">Operator, Panitia &amp; Administrator</span>
  <h2>Panduan Lengkap Dashboard Admin Pusat: 5 Sub-Tab Manajemen Terintegrasi</h2>
  <p>Menguasai seluruh instrumen pengendalian ujian, pengelolaan data peserta, penetapan juara, bank soal AI/Excel, jadwal, dan backup database.</p>
</div>

<table class="std-table">
  <thead>
    <tr>
      <th style="width:160px;">Sub-Tab Dashboard</th>
      <th>Fitur &amp; Kontrol Utama</th>
      <th>Kegunaan Operasional Panitia</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>1. Rekapitulasi &amp; Edit Hasil</strong></td>
      <td>Filter per babak (Simulasi/Penyisihan/Final), filter Mapel/Kategori, KPI Skor Real-Time (Total, Rata-rata, Max, Min), Edit Skor/Benar/Salah/Waktu, Unduh Laporan Resmi PDF &amp; Excel, Generator Data Fiktif Unik (<code>+100</code>, <code>+200</code>, <code>+300</code>) + Tombol <em>Hapus Semua Data Fiktif</em>.</td>
      <td>Memantau performa hasil ujian peserta secara langsung, mencetak berita acara rekapitulasi resmi dengan kop &amp; stempel panitia, serta mengelola data sampel terpisah dari data asli.</td>
    </tr>
    <tr>
      <td><strong>2. Peserta, Tiket Final, WA &amp; Sertifikat</strong></td>
      <td>Filter Tanggal Daftar, Kategori, Mapel, <strong>Filter Babak yang Sudah Dikerjakan</strong>, Keyword Search; Buka/Kunci Tiket Final Individual &amp; Massal (sinkron otomatis ke Rekap &amp; Puspresnas); Penetapan Juara Admin (<code>J1/J2/J3</code>) + Rekomendasi Sistem; Cetak Sertifikat Massal PDF; <strong>Export All Contact (.TXT)</strong>; Detail/Edit/Hapus Siswa; Reset Kuota.</td>
      <td>Pusat komando administrasi peserta harian: memverifikasi peserta lunas closing, menetapkan juara babak final, mencetak ratusan sertifikat dalam sekali klik, dan mengekspor kontak WA tersegmentasi.</td>
    </tr>
    <tr>
      <td><strong>3. Bank Soal, Excel &amp; AI Generator</strong></td>
      <td>Unduh Template Excel (<code>.xlsx</code>), Import Soal Massal, Export Bank Soal, Form Input/Edit Soal Manual, <strong>AI Generator Soal Otomatis (Gemini)</strong>, dan <strong>AI Image Generator Stimulus</strong> untuk membuat ilustrasi sains/cerita bergambar.</td>
      <td>Memperkaya dan memperbarui ratusan butir soal Olimpiade tanpa perlu menulis kode; soal baru otomatis tersinkronisasi dan terdeduplikasi berdasarkan ID &amp; konten.</td>
    </tr>
    <tr>
      <td><strong>4. Jadwal Ujian &amp; Sinkronisasi</strong></td>
      <td>Penjadwalan jam mulai–selesai Babak Penyisihan &amp; Final, Durasi Ujian (menit), Toggle <strong>Anti-Cheat</strong>, Nomor WA Admin, Upload/Custom Background Sertifikat (Simulasi/Penyisihan/Final), serta Panel Sinkronisasi Otomatis ke <strong>Pusat Prestasi Nasional</strong>.</td>
      <td>Mengatur jendela pelaksanaan kompetisi secara presisi, menjaga keamanan ujian, dan memastikan seluruh data peserta &amp; sertifikat mengalir otomatis ke aplikasi Puspresnas.</td>
    </tr>
    <tr>
      <td><strong>5. Meta Pixel &amp; HTML Meta</strong></td>
      <td>Aktivasi Meta Pixel ID, Toggle Pelacakan, dan injeksi HTML Meta Verification.</td>
      <td>Mengukur performa kampanye iklan Meta Ads secara akurat dari PageView &rarr; CompleteRegistration &rarr; Purchase (IDR 99.000).</td>
    </tr>
  </tbody>
</table>

<div class="callout blue avoid-break">
  <span class="callout-title">CATATAN PENTING: GENERATE +300 DATA FIKTIF UNIK &amp; HAPUS DATA FIKTIF SAJA</span>
  Sistem memastikan bahwa setiap penambahan <code>+100</code>, <code>+200</code>, maupun <code>+300</code> data fiktif menggunakan kombinasi nama depan/tengah/belakang, kota, sekolah, email, nomor WhatsApp, dan token yang <strong>selalu unik dan tidak pernah duplikat</strong> terhadap data yang sudah ada. Tombol <strong>Hapus Semua Data Fiktif</strong> secara selektif hanya menghapus rekaman bertanda fiktif dan <strong>sama sekali tidak menyentuh</strong> data peserta pendaftar asli.
</div>

<div class="screenshot-card avoid-break">
  ${screenAdminPeserta ? `<img src="${screenAdminPeserta}" alt="Admin Sub-Tab 2 Peserta dan Export" class="guide-screenshot" />` : ''}
  <div class="screenshot-cap">Gambar 5.1 — Tampilan Dashboard Admin Sub-Tab 2: Manajemen Peserta, Filter Babak Dikerjakan, Status Tiket Final, dan Export Data</div>
</div>

<!-- =======================================================================
     HALAMAN 8: BAB 6 - EXPORT ALL CONTACT (.TXT) & WHATSAPP CRM
======================================================================== -->
<div class="page-break"></div>

<div class="chapter-header">
  <span class="bab-pill">BAB 6</span>
  <span class="bab-target">Tim Follow-Up, CRM &amp; Broadcast</span>
  <h2>Fitur Export All Contact Number (.TXT) Berfilter Babak Ujian &amp; WhatsApp CRM</h2>
  <p>Penjelasan rinci cara menyaring nomor WhatsApp peserta yang telah mengerjakan masing-masing babak ujian dan mengekspornya dalam format TXT siap pakai.</p>
</div>

<h3>6.1 Spesifikasi Format Baku File <code>.TXT</code> Export Kontak</h3>
<p>Fitur <strong>Export All Contact (.TXT)</strong> dirancang khusus untuk kompatibilitas langsung dengan perangkat lunak WhatsApp Broadcast, CRM impor kontak massal, maupun penyimpanan daftar kontak cepat. Setiap nomor menjalani normalisasi otomatis:</p>
<ul>
  <li><strong>Awalan Kode Negara Wajib (<code>+</code>):</strong> Semua nomor lokal seperti <code>085607746508</code>, <code>85607746508</code>, atau <code>6285607746508</code> otomatis dinormalisasi menjadi <code>+6285607746508</code>. Nomor internasional dengan awalan <code>+</code> tetap dipertahankan digitnya setelah tanda <code>+</code>.</li>
  <li><strong>Pemisah Koma Tanpa Spasi:</strong> Seluruh nomor digabung dalam satu baris bersih dipisahkan koma tepat sesuai standar:</li>
</ul>
<div class="callout emerald">
  <span class="callout-title">CONTOH OUTPUT FILE .TXT YANG DIHASILKAN SISTEM</span>
  <code>+6285607746508,+6285720881111,+6281234567801,+6281398765432</code><br/>
  <span style="font-size:7.8pt;">*Otomatis deduplikasi sehingga satu nomor WA wali yang mendaftarkan beberapa anak tidak terkirim pesan ganda saat broadcast.</span>
</div>

<h3>6.2 Enam Mode Filter Babak Ujian yang Sudah Dikerjakan</h3>
<table class="std-table">
  <thead>
    <tr>
      <th>Pilihan Filter Babak</th>
      <th>Logika Pencocokan Sistem (Peserta &harr; Hasil Ujian)</th>
      <th>Kegunaan Kampanye Follow-Up / CRM</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Semua Peserta Terdaftar</strong> (<code>ALL</code>)</td>
      <td>Mengambil seluruh peserta yang terdaftar di database (mengikuti filter aktif jika dicentang).</td>
      <td>Pengumuman umum, sosialisasi aturan lomba, dan ajakan bergabung Grup/Saluran WA.</td>
    </tr>
    <tr>
      <td><strong>Sudah Mengerjakan Simulasi Ujian</strong></td>
      <td>Memfilter peserta yang memiliki riwayat submit ujian pada babak <code>Simulasi Ujian</code>.</td>
      <td>Mengingatkan peserta yang sudah uji coba simulasi agar bersiap menghadapi Babak Penyisihan.</td>
    </tr>
    <tr>
      <td><strong>Sudah Mengerjakan Babak Penyisihan</strong></td>
      <td>Memfilter peserta yang telah menyelesaikan ujian pada babak <code>Babak Penyisihan</code>.</td>
      <td>Follow-up terarah untuk penawaran closing Tiket Babak Final (IDR 99.000) + klaim Bonus Closing.</td>
    </tr>
    <tr>
      <td><strong>Sudah Mengerjakan Babak Final</strong></td>
      <td>Memfilter peserta yang telah mengerjakan ujian pada babak <code>Babak Final</code>.</td>
      <td>Pengumuman nominasi juara, pembagian sertifikat final, dan link cek sertifikat Puspresnas.</td>
    </tr>
    <tr>
      <td><strong>Sudah Mengerjakan Minimal 1 Babak</strong> (<code>ANY_EXAM</code>)</td>
      <td>Peserta yang sudah pernah menyelesaikan setidaknya 1 babak ujian apa pun.</td>
      <td>Mengukur peserta aktif untuk pembinaan lanjutan dan undangan event berikutnya.</td>
    </tr>
    <tr>
      <td><strong>Belum Mengerjakan Ujian Sama Sekali</strong> (<code>NOT_YET</code>)</td>
      <td>Peserta terdaftar yang belum memiliki satu pun catatan hasil ujian di server.</td>
      <td>Kampanye reaktivasi agar pendaftar segera mencoba Simulasi Ujian sebelum jadwal ditutup.</td>
    </tr>
  </tbody>
</table>

<h3>6.3 Cara Menggunakan Modal Export All Contact (.TXT) &amp; 7 Template WhatsApp CRM</h3>
<ol>
  <li>Masuk ke <strong>Dashboard Admin &rarr; Sub-Tab 2 (Peserta)</strong>. Pada baris filter, Anda dapat terlebih dahulu memfilter tabel berdasarkan <em>Sudah Mengerjakan Babak</em>, <em>Kategori</em>, <em>Mapel</em>, atau <em>Tanggal Daftar</em>; badge babak yang sudah dikerjakan (mis. <code>✓ Babak Penyisihan</code>) langsung tampil di setiap baris peserta.</li>
  <li>Klik tombol hijau toska <strong>Export All Contact (.TXT)</strong>.</li>
  <li>Di dalam modal, pilih babak ujian yang diinginkan, centang opsi <em>Ikuti filter tabel aktif</em> atau <em>Sertakan/Kecualikan data fiktif</em>, lalu periksa jumlah peserta cocok dan nomor unik serta preview teksnya di kotak hitam.</li>
  <li>Klik <strong>Download File .TXT</strong> untuk mengunduh file teks ke perangkat, atau <strong>Salin Semua Nomor</strong> untuk menyalin ke clipboard. Admin juga dapat memakai endpoint API langsung: <code>GET /api/admin/students/export-contacts?stage=Babak%20Penyisihan&amp;format=txt</code>.</li>
  <li>Untuk follow-up personal satu-per-satu, pilih salah satu dari <strong>7 Template WhatsApp CRM</strong> (Template 1 &amp; 2 sudah dilengkapi link wajib Grup &amp; Saluran WA; Template 7 sudah otomatis menyisipkan 2 link Bonus Peserta Closing Google Drive) lalu klik tombol <strong>WA</strong> di baris peserta.</li>
</ol>

<!-- =======================================================================
     HALAMAN 9: BAB 7 - PUSPRESNAS, AI GENERATOR & META PIXEL
======================================================================== -->
<div class="page-break"></div>

<div class="chapter-header">
  <span class="bab-pill">BAB 7</span>
  <span class="bab-target">Integrasi Lintas Aplikasi &amp; Analitik</span>
  <h2>Sinkronisasi Otomatis Pusat Prestasi Nasional, AI Generator &amp; Meta Pixel Tracking</h2>
  <p>Memahami bagaimana ATMA terhubung secara otomatis dengan aplikasi Pusat Prestasi Nasional, mesin AI pembuat soal/ilustrasi, dan pelacakan konversi Meta.</p>
</div>

<h3>7.1 Sinkronisasi Dua Arah &amp; Otomatis ke App "Pusat Prestasi Nasional"</h3>
<div class="grid-2">
  <div class="box-card">
    <h4>Tautan Langsung &amp; Auto-Sync</h4>
    <p>Seluruh tombol <strong>🏅 Cek Sertifikat Puspresnas</strong> (di Portal Utama, Modal Bukti Ujian, dan Banner Ruang Ujian) diarahkan langsung ke URL resmi aplikasi Pusat Prestasi Nasional: <code>https://puspresnas-lovat.vercel.app/</code>.</p>
  </div>
  <div class="box-card">
    <h4>Izin Pembacaan &amp; Push Real-Time</h4>
    <p>Setiap kali terjadi pendaftaran peserta, penyelesaian ujian, pembukaan status <code>AKTIF_LUNAS</code>, maupun penetapan predikat juara oleh Admin, server otomatis mengirimkan pembaruan ke endpoint sinkronisasi Puspresnas serta membuka endpoint baca sertifikat terintegrasi (<code>/api/external/certificates</code> &amp; <code>/api/external/export</code>).</p>
  </div>
</div>

<h3>7.2 Kecerdasan Buatan (AI) Pembuat Soal &amp; Gambar Stimulus</h3>
<ul>
  <li><strong>AI Generator Soal (Sub-Tab 3 Bank Soal):</strong> Menggunakan Gemini AI di sisi backend (tanpa mengekspos API Key di browser) untuk menghasilkan paket soal Olimpiade HOTS per kategori, mapel, dan topik spesifik lengkap dengan teks stimulus dan kunci jawaban.</li>
  <li><strong>AI Image Generator Stimulus:</strong> Memungkinkan panitia membuat ilustrasi gambar pendukung soal cerita, diagram IPA, atau geometri secara instan lalu menempelkannya pada butir soal hanya dengan 1 klik.</li>
</ul>

<h3>7.3 Pelacakan Konversi Meta Pixel Cerdas (Event Anti-Duplikat)</h3>
<table class="std-table">
  <thead>
    <tr>
      <th>Peristiwa (Event Meta)</th>
      <th>Pemicu Sistem</th>
      <th>Payload &amp; Manfaat Iklan</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>PageView</code></td>
      <td>Saat pengunjung membuka Portal ATMA OSN 2026 (jika Meta Pixel aktif).</td>
      <td>Mengukur volume traffic &amp; audiens retargeting iklan.</td>
    </tr>
    <tr>
      <td><code>CompleteRegistration</code></td>
      <td>Saat Wali atau Sekolah sukses menyelesaikan pendaftaran dan memperoleh token/kartu.</td>
      <td>Mengoptimalkan algoritma iklan untuk mencari profil orang tua/sekolah pendaftar potensial.</td>
    </tr>
    <tr>
      <td><code>Purchase</code> (<strong>IDR 99.000</strong>)</td>
      <td>Saat peserta berstatus <code>AKTIF_LUNAS</code> mengakses Babak Final atau terverifikasi lunas (dijaga deduplikasi agar tercatat tepat 1x per transaksi).</td>
      <td>Menghitung ROAS (Return on Ad Spend) nyata secara otomatis pada dashboard Meta Ads Manager.</td>
    </tr>
  </tbody>
</table>

<!-- =======================================================================
     HALAMAN 10: BAB 8 - MATRIKS KEUNTUNGAN, KEAMANAN & PENUTUP
======================================================================== -->
<div class="page-break"></div>

<div class="chapter-header">
  <span class="bab-pill">BAB 8</span>
  <span class="bab-target">Nilai Tambah &amp; Tata Kelola Sistem</span>
  <h2>Matriks Keuntungan Menyeluruh, Keamanan Data &amp; Daftar Periksa Operasional Harian</h2>
  <p>Ringkasan dampak nyata aplikasi bagi seluruh pihak yang terlibat serta pedoman cepat menjaga kelancaran operasional lomba berskala nasional.</p>
</div>

<h3>8.1 Keuntungan Aplikasi Berdasarkan Peran Pengguna</h3>
<div class="grid-2">
  <div class="box-card">
    <h4>🏆 Untuk Peserta Didik</h4>
    <ul>
      <li>Tampilan 20 soal sekaligus yang bebas lag dengan navigasi angka praktis.</li>
      <li>Fitur suara pembaca soal (TTS) ramah anak PAUD/TK hingga SMP.</li>
      <li>Auto-save jawaban saat koneksi sempat terputus.</li>
      <li>Kesempatan latihan Simulasi 24/7 sebelum Penyisihan &amp; Final.</li>
      <li>Akses E-Sertifikat resmi QR-verified + 2 Bonus Google Drive (Playbook 1M &amp; Bank Soal Juara) setelah closing.</li>
    </ul>
  </div>
  <div class="box-card">
    <h4>👨‍👩‍👧 Untuk Orang Tua / Wali &amp; Sekolah</h4>
    <ul>
      <li>Bisa mendaftarkan banyak anak/siswa rombongan dalam 1 formulir tanpa input berulang.</li>
      <li>Login simpel cukup memakai Nama Anak &amp; Nomor WA tanpa menghafal password rumit.</li>
      <li>Mendapat Kartu Peserta Digital PDF instan serta kanal info terpusat di Grup &amp; Saluran WA resmi.</li>
      <li>Cek Daftar Peserta Lolos &amp; Juara transparan di Portal Publik (data sensitif/kontak pribadi disensor aman).</li>
    </ul>
  </div>
  <div class="box-card">
    <h4>⚙️ Untuk Admin &amp; Panitia Penyelenggara</h4>
    <ul>
      <li>Manajemen 100% terpusat di 5 sub-tab: Rekap, Peserta, Bank Soal, Jadwal/Sync, dan Meta Pixel.</li>
      <li>Buka/kunci Tiket Final massal ataupun manual 1 klik langsung membuka Final, E-Sertifikat &amp; Bonus Closing.</li>
      <li>Export Laporan PDF ber-Kop Surat resmi &amp; stempel digital dalam hitungan detik.</li>
      <li>Backup &amp; Restore JSON satu klik serta pembersih data fiktif tanpa menyentuh pendaftar asli.</li>
    </ul>
  </div>
  <div class="box-card">
    <h4>📣 Untuk Tim CRM, Marketing &amp; Broadcast</h4>
    <ul>
      <li>Export kontak <code>.TXT</code> terformat <code>+62...,+62...</code> siap pakai sesuai babak ujian yang sudah dikerjakan siswa.</li>
      <li>7 Template WA CRM otomatis berisi data personal peserta, pengingat Grup/Saluran WA, serta tautan Bonus Closing.</li>
      <li>Data Purchase IDR 99.000 otomatis dilaporkan ke Meta Pixel tanpa pencatatan manual.</li>
    </ul>
  </div>
</div>

<h3>8.2 Arsitektur Keamanan &amp; Daftar Periksa Operasional Panitia</h3>
<table class="std-table">
  <thead>
    <tr>
      <th>Waktu Pemeriksaan</th>
      <th>Langkah Operasional yang Direkomendasikan</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Sebelum Event Dibuka (H-3)</strong></td>
      <td>Pastikan minimal 20 soal aktif per kategori-mapel-babak di Sub-Tab 3, cek Jadwal Penyisihan/Final WIB &amp; aktifkan Anti-Cheat di Sub-Tab 4, pastikan URL Puspresnas <code>https://puspresnas-lovat.vercel.app/</code> terhubung aktif, dan lakukan uji coba 1x pendaftaran + login simulasi.</td>
    </tr>
    <tr>
      <td><strong>Selama Ujian Berlangsung</strong></td>
      <td>Pantau log pelanggaran tab &amp; skor real-time di Sub-Tab 1; gunakan <em>Export All Contact (.TXT)</em> filter <code>NOT_YET</code> untuk mengingatkan peserta yang belum mulai ujian, dan pastikan peserta sudah bergabung di Grup &amp; Saluran WhatsApp OSN.</td>
    </tr>
    <tr>
      <td><strong>Fase Closing &amp; Babak Final</strong></td>
      <td>Gunakan filter <em>Sudah Mengerjakan Babak Penyisihan</em> untuk Export Kontak Follow-Up Closing; saat pembayaran IDR 99.000 masuk ke BCA 555-512-4926 A/N ATMA, ubah status peserta menjadi <code>AKTIF_LUNAS</code> agar Babak Final, E-Sertifikat, dan 2 Bonus Google Drive langsung terbuka otomatis.</td>
    </tr>
    <tr>
      <td><strong>Pasca Ujian &amp; Pengarsipan</strong></td>
      <td>Tetapkan Juara Final (<code>J1/J2/J3</code>) di Sub-Tab 2, cetak E-Sertifikat &amp; Laporan PDF Resmi, lakukan sinkronisasi akhir Puspresnas, dan unduh file <strong>Backup Full JSON</strong> melalui tombol <em>Backup &amp; Restore Data</em>.</td>
    </tr>
  </tbody>
</table>

<div class="sig-block avoid-break">
  <div style="font-size:8.2pt; line-height:1.45;">
    <strong style="font-size:9.5pt; color:#1e3a8a; display:block;">PENGESAHAN DOKUMEN PEMBELAJARAN RESMI SISTEM ATMA CBT</strong>
    <span>Ditetapkan dan disahkan oleh Panitia Pusat Olimpiade Siswa Nasional (OSN) 2026 &mdash; LKP Prestasi Nusantara</span><br/>
    <span>Tanggal Pengesahan: <strong>${escapeHtml(generatedDate)}</strong> &bull; Nomor Seri: <code>${docNumber}</code></span>
  </div>
  <div class="sig-images">
    ${stempelOsnBiru ? `<img src="${stempelOsnBiru}" alt="Stempel OSN" class="stamp-osn" />` : ''}
    ${ttdKetuaOsn ? `<img src="${ttdKetuaOsn}" alt="Tanda Tangan Ketua Panitia" class="ttd" />` : ''}
    ${stempelLkp ? `<img src="${stempelLkp}" alt="Stempel LKP" class="stamp-lkp" />` : ''}
  </div>
</div>

</body>
</html>`;
}

async function generateLearningPdf() {
  const html = await buildLearningDocumentHtml();
  const bundledExecutable = '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell';
  const executablePath = fs.existsSync(bundledExecutable) ? bundledExecutable : undefined;
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 1600 } });
    await page.setContent(html, { waitUntil: 'load' });

    // Downscale embedded logos & screenshots cleanly so PDF stays crisp and lightweight
    await page.evaluate(async () => {
      const imgs = Array.from(document.querySelectorAll('img'));
      for (const img of imgs) {
        if (!img.complete) await new Promise(r => { img.onload = r; img.onerror = r; });
        const isScreenshot = img.classList.contains('guide-screenshot');
        const maxDim = isScreenshot ? 960 : 360;
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        if (w > maxDim || h > maxDim) {
          const scale = Math.min(maxDim / w, maxDim / h);
          const cw = Math.max(1, Math.round(w * scale));
          const ch = Math.max(1, Math.round(h * scale));
          const canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, cw, ch);
            img.src = isScreenshot ? canvas.toDataURL('image/jpeg', 0.86) : canvas.toDataURL('image/png');
          }
        }
      }
    });

    const headerTemplate = `
      <div style="width:100%; font-family: Arial, Helvetica, sans-serif; font-size:7px; color:#475569; padding:0 12mm; display:flex; justify-content:space-between; align-items:center; border-bottom:0.5px solid #cbd5e1; padding-bottom:3px;">
        <span style="font-weight:800; color:#1e3a8a;">LKP PRESTASI NUSANTARA &bull; PANITIA PUSAT OSN 2026</span>
        <span style="font-weight:700;">DOKUMEN PEMBELAJARAN LENGKAP SISTEM ATMA CBT (ATMA-OSN/DOC-LEARN/2026/II)</span>
      </div>
    `;

    const footerTemplate = `
      <div style="width:100%; font-family: Arial, Helvetica, sans-serif; font-size:7px; color:#64748b; padding:0 12mm; display:flex; justify-content:space-between; align-items:center; border-top:0.5px solid #cbd5e1; padding-top:3px;">
        <span>Dokumen Pembelajaran Lengkap Alur, Fitur, Fungsi &amp; Keuntungan Aplikasi ATMA OSN 2026</span>
        <span style="font-weight:800; color:#0f172a;">Halaman <span class="pageNumber"></span> dari <span class="totalPages"></span></span>
      </div>
    `;

    fs.mkdirSync(path.dirname(OUTPUT_PDF_PATH), { recursive: true });
    await page.pdf({
      path: OUTPUT_PDF_PATH,
      format: 'A4',
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate,
      footerTemplate,
      margin: {
        top: '15mm',
        right: '12mm',
        bottom: '14mm',
        left: '12mm',
      },
    });

    const stats = fs.statSync(OUTPUT_PDF_PATH);
    console.log(`Generated Learning Document PDF successfully: ${OUTPUT_PDF_PATH} (${(stats.size / 1024).toFixed(1)} KB)`);
  } finally {
    await browser.close();
  }
}

generateLearningPdf().catch(err => {
  console.error('Failed to generate Learning Document PDF:', err);
  process.exit(1);
});
