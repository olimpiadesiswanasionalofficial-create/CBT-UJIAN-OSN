import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import QRCode from 'qrcode';
import { USER_GUIDE_META, USER_GUIDE_SECTIONS } from '../src/app/data/user-guide-data';

const WORKSPACE_ROOT = process.cwd();
const ASSETS_DIR = path.join(WORKSPACE_ROOT, 'public', 'assets', 'aistudio');
const GUIDE_DIR = path.join(WORKSPACE_ROOT, 'public', 'assets', 'guide');
const OUTPUT_PDF_PATH = path.join(WORKSPACE_ROOT, 'public', 'assets', USER_GUIDE_META.pdfFileName);

function loadPngAsDataUri(dir: string, filename: string): string {
  const fullPath = path.join(dir, filename);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing required asset: ${fullPath}`);
  }
  const base64 = fs.readFileSync(fullPath).toString('base64');
  return `data:image/png;base64,${base64}`;
}

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function buildUserGuideHtml(): Promise<string> {
  const logoKemendikdasmenPuspresnas = loadPngAsDataUri(ASSETS_DIR, 'image_c8be2c84_transparent.png');
  const logoPuspresnasSwoosh = loadPngAsDataUri(ASSETS_DIR, 'image_b14374f8_transparent.png');
  const logoRumahPendidikan = loadPngAsDataUri(ASSETS_DIR, 'rumah-pendidikan_4654675c.png');
  const logoAtma = loadPngAsDataUri(ASSETS_DIR, 'ATMA_-_BIRU_KUNING_NO_BACKGROUND_28b88032.png');
  const logoOsn = loadPngAsDataUri(ASSETS_DIR, 'LOGO_OSN_2_transparent.png');
  const logoLkp = loadPngAsDataUri(ASSETS_DIR, 'LKP_logo_transparent_v3_548fda2d.png');

  const stempelOsnBiru = loadPngAsDataUri(ASSETS_DIR, 'OSN_stempel_biru_transparent.png');
  const ttdKetuaOsn = loadPngAsDataUri(ASSETS_DIR, 'ttd_ketua_osn_transparent.png');
  const stempelLkp = loadPngAsDataUri(ASSETS_DIR, 'LKP_stempel_transparent_v3_d80e4841.png');

  const docQr = await QRCode.toDataURL(
    `DOKUMEN RESMI ${USER_GUIDE_META.documentNumber} | ${USER_GUIDE_META.committee} | ${USER_GUIDE_META.institution}`,
    { width: 220, margin: 1 }
  );

  const tocRowsHtml = USER_GUIDE_SECTIONS.map(sec => {
    return `
      <tr>
        <td class="toc-num">Bab ${sec.chapterNumber}</td>
        <td class="toc-title">
          <strong>${escapeHtml(sec.title)}</strong>
          <div class="toc-sub">${escapeHtml(sec.subtitle)}</div>
        </td>
        <td class="toc-aud">${escapeHtml(sec.targetAudience)}</td>
      </tr>
    `;
  }).join('');

  const chaptersHtml = USER_GUIDE_SECTIONS.map(sec => {
    const screenshotUri = loadPngAsDataUri(GUIDE_DIR, sec.screenshotFile);
    const stepsHtml = sec.steps
      .map(
        st => `
        <div class="step-item">
          <div class="step-badge">${st.stepNumber}</div>
          <div class="step-body">
            <div class="step-title">${escapeHtml(st.title)}</div>
            <div class="step-desc">${escapeHtml(st.description)}</div>
          </div>
        </div>
      `
      )
      .join('');

    const highlightsHtml = sec.uiHighlights
      .map(
        hi => `
        <tr>
          <td class="hi-el">${escapeHtml(hi.element)}</td>
          <td class="hi-desc">${escapeHtml(hi.functionDesc)}</td>
        </tr>
      `
      )
      .join('');

    const calloutsHtml = sec.callouts
      .map(c => {
        const cls =
          c.type === 'warning' ? 'callout-warn' : c.type === 'tip' ? 'callout-tip' : 'callout-info';
        const tag = c.type === 'warning' ? 'PERHATIAN PENTING' : c.type === 'tip' ? 'TIPS PRAKTIS' : 'INFORMASI RESMI';
        return `
          <div class="callout ${cls}">
            <span class="callout-tag">${tag}</span>
            <strong>${escapeHtml(c.title)}:</strong> ${escapeHtml(c.text)}
          </div>
        `;
      })
      .join('');

    return `
      <section class="chapter-page">
        <div class="chapter-banner">
          <div class="chapter-banner-top">
            <span class="chapter-badge">BAB ${sec.chapterNumber} · ${escapeHtml(sec.shortTitle.toUpperCase())}</span>
            <span class="chapter-aud">Sasaran Pengguna: ${escapeHtml(sec.targetAudience)}</span>
          </div>
          <h2>${escapeHtml(sec.title)}</h2>
          <p>${escapeHtml(sec.subtitle)}</p>
        </div>

        <p class="chapter-summary">${escapeHtml(sec.summary)}</p>

        <figure class="screenshot-frame">
          <div class="screenshot-topbar">
            <span class="dot red"></span><span class="dot amber"></span><span class="dot green"></span>
            <span class="screenshot-label">PREVIEW TAMPILAN APLIKASI NYATA — BAB ${sec.chapterNumber}</span>
          </div>
          <img src="${screenshotUri}" alt="${escapeHtml(sec.screenshotCaption)}" class="guide-screenshot" />
          <figcaption>${escapeHtml(sec.screenshotCaption)}</figcaption>
        </figure>

        <div class="section-heading">Panduan Langkah Demi Langkah</div>
        <div class="steps-list">
          ${stepsHtml}
        </div>

        <div class="section-heading">Keterangan Elemen Antarmuka Utama</div>
        <table class="hi-table">
          <thead>
            <tr>
              <th style="width:34%;">Komponen / Tombol Layar</th>
              <th>Fungsi &amp; Penjelasan Operasional</th>
            </tr>
          </thead>
          <tbody>
            ${highlightsHtml}
          </tbody>
        </table>

        ${calloutsHtml ? `<div class="callouts-wrap">${calloutsHtml}</div>` : ''}
      </section>
    `;
  }).join('');

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(USER_GUIDE_META.title)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 15mm 12mm 14mm 12mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: 'Segoe UI', 'Liberation Sans', Arial, Helvetica, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 8.3pt;
      line-height: 1.38;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    /* Official Kop Surat Full 6 Logos */
    .kop-surat {
      border: 1.5px solid #cbd5e1;
      border-radius: 10px;
      padding: 10px 14px 8px;
      background: linear-gradient(180deg, #f8fafc 0%, #ffffff 65%);
    }
    .kop-logos-grid {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      align-items: center;
      gap: 8px;
      padding-bottom: 7px;
      margin-bottom: 7px;
      border-bottom: 1px dashed #cbd5e1;
    }
    .logo-slot {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      min-height: 46px;
    }
    .logo-slot img { object-fit: contain; display: block; }
    .logo-slot span {
      margin-top: 2px;
      font-size: 5.8pt;
      font-weight: 700;
      color: #475569;
      text-transform: uppercase;
    }
    .kop-center-text { text-align: center; }
    .kop-inst {
      font-size: 10.5pt;
      font-weight: 900;
      color: #0f172a;
      text-transform: uppercase;
      margin: 0;
    }
    .kop-comm {
      font-size: 12.5pt;
      font-weight: 900;
      color: #1e3a8a;
      text-transform: uppercase;
      margin: 1px 0;
    }
    .kop-plat {
      font-size: 8.6pt;
      font-weight: 800;
      color: #b45309;
      margin: 1px 0 3px;
    }
    .kop-legal {
      font-size: 7pt;
      color: #334155;
      font-weight: 600;
      margin: 1px 0;
    }
    .kop-divider-thick { height: 2.5px; background: #1e3a8a; margin-top: 6px; border-radius: 2px; }
    .kop-divider-thin { height: 1px; background: #d97706; margin-top: 2px; }

    .doc-ribbon {
      margin-top: 8px;
      background: #0f172a;
      color: #ffffff;
      border-left: 5px solid #f59e0b;
      border-radius: 8px;
      padding: 8px 13px;
    }
    .doc-ribbon-eyebrow {
      font-size: 6.8pt;
      font-weight: 800;
      color: #fbbf24;
      text-transform: uppercase;
      letter-spacing: 0.7px;
    }
    .doc-ribbon h1 {
      margin: 2px 0;
      font-size: 12.8pt;
      font-weight: 900;
      color: #ffffff;
    }
    .doc-ribbon p {
      margin: 0;
      font-size: 7.9pt;
      color: #cbd5e1;
      font-weight: 600;
    }

    .meta-grid {
      margin-top: 7px;
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 6px;
    }
    .meta-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 5px 8px;
    }
    .meta-label {
      font-size: 6.2pt;
      font-weight: 800;
      text-transform: uppercase;
      color: #64748b;
    }
    .meta-val {
      font-size: 7.8pt;
      font-weight: 800;
      color: #0f172a;
      margin-top: 1px;
    }

    .toc-wrap {
      margin-top: 8px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      overflow: hidden;
    }
    .toc-head {
      background: #1e3a8a;
      color: #ffffff;
      padding: 6px 10px;
      font-size: 8.5pt;
      font-weight: 800;
      text-transform: uppercase;
    }
    .toc-table { width: 100%; border-collapse: collapse; font-size: 7.7pt; }
    .toc-table tr { border-bottom: 1px solid #e2e8f0; }
    .toc-table tr:nth-child(even) { background: #f8fafc; }
    .toc-table td { padding: 4.5px 8px; vertical-align: middle; }
    .toc-num { width: 52px; font-weight: 900; color: #1e3a8a; text-align: center; }
    .toc-sub { font-size: 6.8pt; color: #475569; margin-top: 1px; }
    .toc-aud { width: 138px; text-align: right; font-weight: 700; color: #b45309; font-size: 7pt; }

    /* Chapter Sections */
    .chapter-page {
      break-before: page;
    }
    .chapter-banner {
      background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%);
      color: #ffffff;
      border-radius: 8px;
      padding: 7px 12px;
      border-bottom: 3px solid #f59e0b;
      break-inside: avoid;
    }
    .chapter-banner-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 2px;
    }
    .chapter-badge {
      background: #f59e0b;
      color: #0f172a;
      font-size: 6.5pt;
      font-weight: 900;
      padding: 1.5px 7px;
      border-radius: 999px;
      text-transform: uppercase;
    }
    .chapter-aud {
      font-size: 6.8pt;
      font-weight: 700;
      color: #fde68a;
    }
    .chapter-banner h2 {
      margin: 1px 0;
      font-size: 10.6pt;
      font-weight: 900;
      color: #ffffff;
    }
    .chapter-banner p {
      margin: 0;
      font-size: 7.4pt;
      color: #e2e8f0;
    }
    .chapter-summary {
      margin: 5px 0;
      padding: 5px 9px;
      background: #f8fafc;
      border-left: 3px solid #1e3a8a;
      border-radius: 0 6px 6px 0;
      font-size: 7.7pt;
      color: #1e293b;
    }

    /* Screenshot Preview Frame */
    .screenshot-frame {
      margin: 5px 0 6px;
      border: 1.5px solid #cbd5e1;
      border-radius: 8px;
      overflow: hidden;
      background: #e2e8f0;
      break-inside: avoid;
    }
    .screenshot-topbar {
      display: flex;
      align-items: center;
      gap: 5px;
      padding: 3.5px 9px;
      background: #1e293b;
      border-bottom: 1px solid #334155;
    }
    .dot { width: 6.5px; height: 6.5px; border-radius: 50%; display: inline-block; }
    .dot.red { background: #ef4444; }
    .dot.amber { background: #f59e0b; }
    .dot.green { background: #22c55e; }
    .screenshot-label {
      margin-left: 4px;
      font-size: 6.3pt;
      font-weight: 800;
      color: #cbd5e1;
      letter-spacing: 0.4px;
    }
    .guide-screenshot {
      width: auto;
      max-width: 100%;
      max-height: 192px;
      object-fit: contain;
      display: block;
      margin: 6px auto;
      border-radius: 5px;
      border: 1px solid #94a3b8;
    }
    .screenshot-frame figcaption {
      background: #f8fafc;
      color: #334155;
      font-size: 7pt;
      font-weight: 700;
      padding: 3.5px 9px;
      border-top: 1px solid #cbd5e1;
      text-align: center;
    }

    .section-heading {
      font-size: 8pt;
      font-weight: 900;
      color: #1e3a8a;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      margin: 6px 0 3.5px;
      border-bottom: 1.5px solid #e2e8f0;
      padding-bottom: 2px;
      break-after: avoid;
    }
    .steps-list {
      display: flex;
      flex-direction: column;
      gap: 3.5px;
    }
    .step-item {
      display: flex;
      align-items: flex-start;
      gap: 7px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 3.8px 7px;
      break-inside: avoid;
    }
    .step-badge {
      width: 16px;
      height: 16px;
      border-radius: 4px;
      background: #1e3a8a;
      color: #ffffff;
      font-size: 7.3pt;
      font-weight: 900;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      margin-top: 1px;
    }
    .step-title {
      font-size: 7.8pt;
      font-weight: 800;
      color: #0f172a;
    }
    .step-desc {
      font-size: 7.3pt;
      color: #334155;
      margin-top: 0.5px;
    }

    .hi-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 7.2pt;
      border: 1px solid #cbd5e1;
      break-inside: avoid;
    }
    .hi-table th {
      background: #f1f5f9;
      color: #0f172a;
      font-weight: 800;
      text-align: left;
      padding: 3px 7px;
      border-bottom: 1px solid #cbd5e1;
    }
    .hi-table td {
      padding: 3px 7px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
    }
    .hi-el { font-weight: 800; color: #1e3a8a; }
    .hi-desc { color: #334155; }

    .callouts-wrap {
      margin-top: 5px;
      display: flex;
      flex-direction: column;
      gap: 3.5px;
    }
    .callout {
      padding: 4px 7px;
      border-radius: 6px;
      font-size: 7.2pt;
      break-inside: avoid;
    }
    .callout-tip { background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; }
    .callout-warn { background: #fffbeb; border: 1px solid #fde68a; color: #92400e; }
    .callout-info { background: #eff6ff; border: 1px solid #bfdbfe; color: #1e40af; }
    .callout-tag {
      display: inline-block;
      font-size: 6pt;
      font-weight: 900;
      padding: 1px 5px;
      border-radius: 4px;
      background: rgba(15, 23, 42, 0.1);
      margin-right: 4px;
    }

    /* Official Closing Endorsement */
    .closing-sheet {
      break-before: page;
      border: 2px solid #1e3a8a;
      border-radius: 10px;
      padding: 16px 20px;
      background: linear-gradient(180deg, #f8fafc 0%, #ffffff 30%);
    }
    .closing-head {
      text-align: center;
      border-bottom: 1.5px solid #e2e8f0;
      padding-bottom: 9px;
      margin-bottom: 11px;
    }
    .closing-head h2 {
      margin: 0;
      font-size: 12pt;
      font-weight: 900;
      color: #1e3a8a;
      text-transform: uppercase;
    }
    .closing-head p { margin: 2px 0 0; font-size: 8.3pt; color: #475569; font-weight: 600; }
    .closing-body { font-size: 8.6pt; color: #1e293b; text-align: justify; line-height: 1.6; }
    .sign-grid {
      margin-top: 20px;
      display: grid;
      grid-template-columns: 1fr 110px 1fr;
      gap: 12px;
      align-items: end;
      text-align: center;
    }
    .sign-date { font-size: 8pt; font-weight: 700; color: #475569; margin: 0 0 2px; }
    .sign-role-top { font-size: 8.5pt; font-weight: 800; color: #0f172a; margin: 0; }
    .stamp-ttd-box {
      position: relative;
      height: 82px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 4px 0;
    }
    .stamp-img { width: 76px; height: 76px; object-fit: contain; opacity: 0.92; }
    .ttd-img { position: absolute; width: 115px; height: 62px; object-fit: contain; }
    .sign-name {
      font-size: 8.8pt;
      font-weight: 900;
      color: #0f172a;
      text-decoration: underline;
      margin: 0;
    }
    .sign-unit { font-size: 7.4pt; font-weight: 700; color: #475569; margin: 2px 0 0; }
    .verify-badge {
      width: 58px;
      height: 58px;
      margin: 0 auto 6px;
      border-radius: 50%;
      background: linear-gradient(135deg, #fef08a 0%, #f59e0b 55%, #b45309 100%);
      border: 2px solid #92400e;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      color: #451a03;
      font-weight: 900;
    }
    .qr-box {
      width: 66px;
      height: 66px;
      margin: 0 auto 4px;
      padding: 3px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #ffffff;
    }
    .qr-box img { width: 100%; height: 100%; display: block; }
  </style>
</head>
<body>

  <!-- HALAMAN 1: KOP SURAT RESMI 6 LOGO + DAFTAR ISI -->
  <section>
    <header class="kop-surat">
      <div class="kop-logos-grid">
        <div class="logo-slot">
          <img src="${logoKemendikdasmenPuspresnas}" alt="Kemendikdasmen Pusat Prestasi Nasional" style="height:28px; max-width:110px;" />
          <span>Kemendikdasmen</span>
        </div>
        <div class="logo-slot">
          <img src="${logoPuspresnasSwoosh}" alt="Puspresnas Pusat Prestasi Nasional" style="height:28px; max-width:98px;" />
          <span>Puspresnas</span>
        </div>
        <div class="logo-slot">
          <img src="${logoAtma}" alt="ATMA" style="height:36px;" />
          <span>Platform ATMA</span>
        </div>
        <div class="logo-slot">
          <img src="${logoOsn}" alt="OSN 2026" style="height:38px;" />
          <span>OSN Resmi</span>
        </div>
        <div class="logo-slot">
          <img src="${logoLkp}" alt="LKP Prestasi Nusantara" style="height:36px;" />
          <span>LKP Prestasi Nusantara</span>
        </div>
        <div class="logo-slot">
          <img src="${logoRumahPendidikan}" alt="Rumah Pendidikan" style="height:26px; max-width:95px;" />
          <span>Rumah Pendidikan</span>
        </div>
      </div>

      <div class="kop-center-text">
        <p class="kop-inst">${escapeHtml(USER_GUIDE_META.institution)}</p>
        <p class="kop-comm">${escapeHtml(USER_GUIDE_META.committee)}</p>
        <p class="kop-plat">${escapeHtml(USER_GUIDE_META.platform)}</p>
        <p class="kop-legal">${escapeHtml(USER_GUIDE_META.legalLine1)}</p>
        <p class="kop-legal">${escapeHtml(USER_GUIDE_META.legalLine2)}</p>
      </div>
      <div class="kop-divider-thick"></div>
      <div class="kop-divider-thin"></div>
    </header>

    <div class="doc-ribbon">
      <div class="doc-ribbon-eyebrow">BUKU PANDUAN PENGGUNA RESMI · DILENGKAPI TANGKAPAN LAYAR NYATA</div>
      <h1>${escapeHtml(USER_GUIDE_META.title)}</h1>
      <p>${escapeHtml(USER_GUIDE_META.subtitle)}</p>
    </div>

    <div class="meta-grid">
      <div class="meta-box">
        <div class="meta-label">Nomor Dokumen</div>
        <div class="meta-val">${escapeHtml(USER_GUIDE_META.documentNumber)}</div>
      </div>
      <div class="meta-box">
        <div class="meta-label">Total Pembahasan</div>
        <div class="meta-val">9 Bab + 9 Screenshot</div>
      </div>
      <div class="meta-box">
        <div class="meta-label">Kategori Peserta</div>
        <div class="meta-val">A (TK), B (SD), C (SMP)</div>
      </div>
      <div class="meta-box">
        <div class="meta-label">Tanggal Terbit</div>
        <div class="meta-val">${escapeHtml(USER_GUIDE_META.issuedDate)}</div>
      </div>
    </div>

    <div class="toc-wrap">
      <div class="toc-head">Daftar Isi Panduan Visual Penggunaan Aplikasi (User Guide)</div>
      <table class="toc-table">
        <tbody>
          ${tocRowsHtml}
        </tbody>
      </table>
    </div>
  </section>

  ${chaptersHtml}

  <!-- HALAMAN PENUTUP: LEMBAR PENGESAHAN RESMI -->
  <section class="chapter-page">
    <div class="closing-sheet">
      <div class="closing-head">
        <h2>Lembar Pengesahan Buku Panduan Pengguna Resmi</h2>
        <p>${escapeHtml(USER_GUIDE_META.platform)}</p>
      </div>
      <p class="closing-body">
        Buku Panduan Pengguna Aplikasi CBT ATMA (Asesmen Talenta Muda Akademik) dengan preview tangkapan layar resmi ini
        disusun sebagai petunjuk operasional resmi bagi peserta didik (Kategori A PAUD/TK, Kategori B SD/MI, dan Kategori C SMP/MTs),
        orang tua/wali murid, serta perwakilan guru pembimbing sekolah di seluruh Indonesia. Seluruh alur pendaftaran, login menggunakan
        Nomor Telepon/WhatsApp terdaftar, pelaksanaan ujian 20 soal sekaligus dengan pengawasan Anti-Cheat, mekanisme aktivasi Tiket Babak Final
        melalui rekening resmi BCA 555-512-4926 A/N ATMA (IDR 99.000), hingga pengunduhan E-Sertifikat resmi ber-verifikasi QR Code telah
        disesuaikan dengan antarmuka aktual sistem versi produksi tahun 2026.
      </p>

      <div class="sign-grid">
        <div>
          <p class="sign-date">Ditetapkan pada Tanggal : ${escapeHtml(USER_GUIDE_META.issuedDate)}</p>
          <p class="sign-role-top">Panitia Pelaksana OSN 2026</p>
          <div class="stamp-ttd-box">
            <img src="${stempelOsnBiru}" alt="Stempel Resmi OSN Biru" class="stamp-img" />
            <img src="${ttdKetuaOsn}" alt="Tanda Tangan Ketua Panitia OSN" class="ttd-img" />
          </div>
          <p class="sign-name">Ketua Panitia Olimpiade OSN</p>
          <p class="sign-unit">Panitia Pelaksana Pusat</p>
        </div>

        <div>
          <div class="verify-badge">
            <span style="font-size:8pt; line-height:1;">OSN 2026</span>
            <span style="font-size:6pt;">VERIFIED</span>
          </div>
          <div class="qr-box">
            <img src="${docQr}" alt="QR Verifikasi Dokumen" />
          </div>
          <p class="sign-unit">Verifikasi Dokumen Resmi</p>
        </div>

        <div>
          <p class="sign-date">Mengetahui &amp; Mengesahkan,</p>
          <p class="sign-role-top">LKP Prestasi Nusantara</p>
          <div class="stamp-ttd-box">
            <img src="${stempelLkp}" alt="Stempel Resmi LKP Prestasi Nusantara" class="stamp-img" />
          </div>
          <p class="sign-name">Direktur LKP Prestasi Nusantara</p>
          <p class="sign-unit">${escapeHtml(USER_GUIDE_META.institution)}</p>
        </div>
      </div>
    </div>
  </section>

</body>
</html>`;
}

async function generateUserGuidePdf() {
  const html = await buildUserGuideHtml();

  const browser = await chromium.launch({
    headless: true,
    executablePath: '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell',
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle' });

    // Downscale oversized source logos to <=360px and screenshots to clean 960px JPEG (or crisp compressed canvas) so PDF stays fast & compact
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
            img.src = isScreenshot ? canvas.toDataURL('image/jpeg', 0.88) : canvas.toDataURL('image/png');
          }
        }
      }
    });

    const headerTemplate = `
      <div style="width:100%; font-family: Arial, Helvetica, sans-serif; font-size:7px; color:#475569; padding:0 12mm; display:flex; justify-content:space-between; align-items:center; border-bottom:0.5px solid #cbd5e1; padding-bottom:3px;">
        <span style="font-weight:800; color:#1e3a8a;">LKP PRESTASI NUSANTARA • PANITIA PUSAT OSN 2026</span>
        <span style="font-weight:700;">BUKU PANDUAN PENGGUNA LENGKAP ATMA CBT (${USER_GUIDE_META.documentNumber})</span>
      </div>
    `;

    const footerTemplate = `
      <div style="width:100%; font-family: Arial, Helvetica, sans-serif; font-size:7px; color:#64748b; padding:0 12mm; display:flex; justify-content:space-between; align-items:center; border-top:0.5px solid #cbd5e1; padding-top:3px;">
        <span>Dokumen Resmi • Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023 · NPSN: K9997632</span>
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
    console.log(`Generated User Guide PDF successfully: ${OUTPUT_PDF_PATH} (${(stats.size / 1024).toFixed(1)} KB)`);
  } finally {
    await browser.close();
  }
}

generateUserGuidePdf().catch(err => {
  console.error('Failed to generate User Guide PDF:', err);
  process.exit(1);
});
