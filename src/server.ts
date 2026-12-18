import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { join } from 'node:path';
import { cbtStorage } from './server/cbt-storage.js';
import { externalSyncClient } from './server/external-sync.js';
import {
  getPdfPageCount,
  renderPdfBufferToPngDataUrls,
  resolveTemplatePdfPath,
} from './server/puspresnas-doc-utils.js';
import {
  generateWaCsAiKnowledgePdf,
  getKnowledgeBaseCatalogMeta,
  type KnowledgeBaseDocId,
} from './server/wa-cs-ai-knowledge-pdf.js';

const browserDistFolder = join(import.meta.dirname, '../browser');

const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const adminSessions = new Map<string, number>();

function issueAdminSessionToken(): string {
  const now = Date.now();
  for (const [tok, expiresAt] of adminSessions.entries()) {
    if (expiresAt <= now) {
      adminSessions.delete(tok);
    }
  }
  const token = crypto.randomBytes(32).toString('hex');
  adminSessions.set(token, now + ADMIN_SESSION_TTL_MS);
  return token;
}

function isValidAdminRequest(req: express.Request): boolean {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearerMatch = authHeader.match(/^Bearer\s+([a-f0-9]{64})$/i);
  const rawToken = bearerMatch
    ? bearerMatch[1]
    : String(req.headers['x-admin-token'] || '').trim();
  if (!rawToken || !/^[a-f0-9]{64}$/i.test(rawToken)) {
    return false;
  }
  const expiresAt = adminSessions.get(rawToken);
  if (!expiresAt) return false;
  if (expiresAt <= Date.now()) {
    adminSessions.delete(rawToken);
    return false;
  }
  return true;
}

const app = express();
const angularApp = new AngularNodeAppEngine();

// Body parser for JSON (up to 50mb for Full DB Restore), URL-encoded, and simple-CORS text/plain JSON webhooks
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.text({ type: 'text/plain', limit: '50mb' }));

// Disable HTTP caching across all dynamic CBT API endpoints so dashboard & student states stay strictly fresh
let devAutoSyncBootstrapped = false;
app.use('/api', (_req, res, next) => {
  if (!devAutoSyncBootstrapped && !process.env['NODE_TEST_CONTEXT']) {
    devAutoSyncBootstrapped = true;
    cbtStorage.startPeriodicAutoSync(45_000);
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

// Open CORS middleware strictly for public/external-app sync & export feeds (never on /api/admin/*)
const openCorsMiddleware: express.RequestHandler = (req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  const reqHeaders = req.headers['access-control-request-headers'];
  const defaultHeaders =
    'Content-Type, Authorization, x-sync-token, X-Sync-Token, x-api-key, x-app-id, x-source-app, x-webhook-token, x-token, X-Requested-With, Accept, Cache-Control, Pragma';
  res.setHeader(
    'Access-Control-Allow-Headers',
    typeof reqHeaders === 'string' && reqHeaders.trim() ? `${defaultHeaders}, ${reqHeaders}` : defaultHeaders
  );
  res.setHeader(
    'Access-Control-Expose-Headers',
    'Content-Type, X-Puspresnas-Access, X-Total-Count, X-Robots-Tag'
  );
  res.setHeader('X-Puspresnas-Access', 'granted');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'all');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
};

app.use(
  [
    '/api/external-app',
    '/api/puspresnas',
    '/api/certificates',
    '/api/sync',
    '/api/export',
    '/api/data',
    '/api/search',
    '/api/handover',
    '/api/participants',
    '/api/contacts',
    '/api/registrations',
    '/api/unexamined',
    '/api/results',
    '/api/questions',
    '/api/info',
    '/api/schedules',
    '/api/config/public',
  ],
  openCorsMiddleware
);

app.get('/robots.txt', (_req, res) => {
  res.type('text/plain').send('User-agent: *\nAllow: /\n');
});

app.get(['/api/user-guide.pdf', '/user-guide.pdf'], (_req, res) => {
  const candidates = [
    join(process.cwd(), 'public', 'assets', 'Panduan_Pengguna_Resmi_ATMA_OSN_2026.pdf'),
    join(browserDistFolder, 'assets', 'Panduan_Pengguna_Resmi_ATMA_OSN_2026.pdf'),
  ];
  const found = candidates.find(p => fs.existsSync(p));
  if (!found) {
    res.status(404).json({ status: 'error', message: 'Dokumen User Guide PDF belum tersedia.' });
    return;
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'inline; filename="Panduan_Pengguna_Resmi_ATMA_OSN_2026.pdf"');
  res.sendFile(found);
});


app.get(['/api/privacy-policy.pdf', '/kebijakan-privasi-uu-pdp.pdf'], (_req, res) => {
  const found = resolveTemplatePdfPath('privacy_policy');
  if (!found) {
    res.status(404).json({
      status: 'error',
      message: 'Dokumen Kebijakan Privasi & Perlindungan Data Peserta (UU PDP) belum tersedia.',
    });
    return;
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    'inline; filename="Kebijakan_Privasi_Perlindungan_Data_Peserta_UU_PDP.pdf"'
  );
  res.sendFile(found);
});

function buildLiveKnowledgeConfigInput() {
  const cfg = cbtStorage.getConfig();
  return {
    rekeningPembayaran: cfg.REKENING_PEMBAYARAN,
    waAdminFinal: cfg.WA_ADMIN_FINAL,
    durasiUjianMenit: cfg.DURASI_UJIAN_MENIT,
    batasKuotaUjian: cfg.BATAS_KUOTA_UJIAN,
    jadwalPenyisihanMulai: cfg.JADWAL_PENYISIHAN_MULAI,
    jadwalPenyisihanSelesai: cfg.JADWAL_PENYISIHAN_SELESAI,
    jadwalFinalMulai: cfg.JADWAL_FINAL_MULAI,
    jadwalFinalSelesai: cfg.JADWAL_FINAL_SELESAI,
  };
}

// WA CS AI Knowledge Base PDF #1: Pendaftaran, Pembayaran Tiket Final & Keuntungan Babak Final
app.get(
  [
    '/api/knowledge-base/wa-cs-ai/pendaftaran-final.pdf',
    '/docs/Knowledge_Base_WA_CS_AI_Pendaftaran_Final_OSN_2026.pdf',
  ],
  async (req, res) => {
    try {
      const { pdfBytes, spec } = await generateWaCsAiKnowledgePdf(
        'pendaftaran-final',
        buildLiveKnowledgeConfigInput()
      );
      const isDownload =
        String(req.query['download'] || '').toLowerCase() === '1' ||
        String(req.query['download'] || '').toLowerCase() === 'true';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `${isDownload ? 'attachment' : 'inline'}; filename="${spec.fileName}"`
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.send(Buffer.from(pdfBytes));
    } catch (err: any) {
      console.error('[WA CS AI Knowledge PDF #1 Error]', err);
      res.status(500).json({
        status: 'error',
        message: err?.message || 'Gagal membuat PDF Knowledge Base Pendaftaran & Tiket Final.',
      });
    }
  }
);

// WA CS AI Knowledge Base PDF #2: Pembayaran Exclusive Dokumen Resmi Puspresnas (Rp 199.000)
app.get(
  [
    '/api/knowledge-base/wa-cs-ai/pembayaran-exclusive-puspresnas.pdf',
    '/docs/Knowledge_Base_WA_CS_AI_Pembayaran_Exclusive_Puspresnas_OSN_2026.pdf',
  ],
  async (req, res) => {
    try {
      const { pdfBytes, spec } = await generateWaCsAiKnowledgePdf(
        'pembayaran-exclusive-puspresnas',
        buildLiveKnowledgeConfigInput()
      );
      const isDownload =
        String(req.query['download'] || '').toLowerCase() === '1' ||
        String(req.query['download'] || '').toLowerCase() === 'true';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `${isDownload ? 'attachment' : 'inline'}; filename="${spec.fileName}"`
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.send(Buffer.from(pdfBytes));
    } catch (err: any) {
      console.error('[WA CS AI Knowledge PDF #2 Error]', err);
      res.status(500).json({
        status: 'error',
        message: err?.message || 'Gagal membuat PDF Knowledge Base Pembayaran Exclusive Puspresnas.',
      });
    }
  }
);

// WA CS AI Knowledge Base PDF #3: Panduan Cek Data Peserta Lolos Babak Penyisihan & Data Juara + Pengetahuan WA CS AI
app.get(
  [
    '/api/knowledge-base/wa-cs-ai/panduan-cek-lolos-juara.pdf',
    '/docs/Knowledge_Base_WA_CS_AI_Panduan_Cek_Lolos_Penyisihan_Juara_OSN_2026.pdf',
  ],
  async (req, res) => {
    try {
      const { pdfBytes, spec } = await generateWaCsAiKnowledgePdf(
        'panduan-cek-lolos-juara',
        buildLiveKnowledgeConfigInput()
      );
      const isDownload =
        String(req.query['download'] || '').toLowerCase() === '1' ||
        String(req.query['download'] || '').toLowerCase() === 'true';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `${isDownload ? 'attachment' : 'inline'}; filename="${spec.fileName}"`
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.send(Buffer.from(pdfBytes));
    } catch (err: any) {
      console.error('[WA CS AI Knowledge PDF #3 Error]', err);
      res.status(500).json({
        status: 'error',
        message: err?.message || 'Gagal membuat PDF Panduan Cek Peserta Lolos & Data Juara.',
      });
    }
  }
);

// WA CS AI Knowledge Base PDF #4: Panduan Pendaftaran Peserta Baru, Login CBT, Anti-Cheat, Kuota 2x/Mapel & Troubleshooting Teknis
app.get(
  [
    '/api/knowledge-base/wa-cs-ai/panduan-pendaftaran-login-cbt-anticheat.pdf',
    '/docs/Knowledge_Base_WA_CS_AI_Pendaftaran_Login_CBT_AntiCheat_Troubleshooting_OSN_2026.pdf',
  ],
  async (req, res) => {
    try {
      const { pdfBytes, spec } = await generateWaCsAiKnowledgePdf(
        'panduan-pendaftaran-login-cbt-anticheat',
        buildLiveKnowledgeConfigInput()
      );
      const isDownload =
        String(req.query['download'] || '').toLowerCase() === '1' ||
        String(req.query['download'] || '').toLowerCase() === 'true';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `${isDownload ? 'attachment' : 'inline'}; filename="${spec.fileName}"`
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.send(Buffer.from(pdfBytes));
    } catch (err: any) {
      console.error('[WA CS AI Knowledge PDF #4 Error]', err);
      res.status(500).json({
        status: 'error',
        message: err?.message || 'Gagal membuat PDF Knowledge Base Teknis CBT & Anti-Cheat.',
      });
    }
  }
);

// WA CS AI Knowledge Base PDF #5: Perwakilan Sekolah, E-Sertifikat 3 Babak, Verifikasi Puspresnas, Klaim Bonus & Privasi UU PDP
app.get(
  [
    '/api/knowledge-base/wa-cs-ai/kemitraan-sekolah-esertifikat-bonus-privasi.pdf',
    '/docs/Knowledge_Base_WA_CS_AI_Perwakilan_Sekolah_ESertifikat_Bonus_UUPDP_OSN_2026.pdf',
  ],
  async (req, res) => {
    try {
      const { pdfBytes, spec } = await generateWaCsAiKnowledgePdf(
        'kemitraan-sekolah-esertifikat-bonus-privasi',
        buildLiveKnowledgeConfigInput()
      );
      const isDownload =
        String(req.query['download'] || '').toLowerCase() === '1' ||
        String(req.query['download'] || '').toLowerCase() === 'true';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `${isDownload ? 'attachment' : 'inline'}; filename="${spec.fileName}"`
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.send(Buffer.from(pdfBytes));
    } catch (err: any) {
      console.error('[WA CS AI Knowledge PDF #5 Error]', err);
      res.status(500).json({
        status: 'error',
        message: err?.message || 'Gagal membuat PDF Knowledge Base Perwakilan Sekolah, E-Sertifikat & UU PDP.',
      });
    }
  }
);

// Admin catalog metadata & live page preview for WA CS AI Knowledge Base PDFs
app.get('/api/admin/knowledge-base/wa-cs-ai/meta', (_req, res) => {
  try {
    const liveCfg = buildLiveKnowledgeConfigInput();
    const docs = getKnowledgeBaseCatalogMeta(liveCfg);
    res.json({
      status: 'success',
      syncedConfig: {
        rekeningPembayaran: liveCfg.rekeningPembayaran,
        waAdminFinal: liveCfg.waAdminFinal,
        durasiUjianMenit: liveCfg.durasiUjianMenit,
        batasKuotaUjian: liveCfg.batasKuotaUjian,
      },
      documents: docs,
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Gagal memuat katalog Knowledge Base.' });
  }
});

const waCsKnowledgePreviewCache = new Map<
  string,
  {
    docId: KnowledgeBaseDocId;
    docCode: string;
    title: string;
    fileName: string;
    pageCount: number;
    pages: string[];
  }
>();

app.post('/api/admin/knowledge-base/wa-cs-ai/preview', async (req, res) => {
  if (!isValidAdminRequest(req)) {
    res.status(401).json({
      status: 'error',
      message: 'Akses ditolak. Login sebagai Admin terlebih dahulu untuk mempreview dokumen Knowledge Base.',
    });
    return;
  }
  try {
    const rawId = String(req.body?.docId || '').trim();
    const validDocIds: KnowledgeBaseDocId[] = [
      'pendaftaran-final',
      'pembayaran-exclusive-puspresnas',
      'panduan-cek-lolos-juara',
      'panduan-pendaftaran-login-cbt-anticheat',
      'kemitraan-sekolah-esertifikat-bonus-privasi',
    ];
    const docId: KnowledgeBaseDocId = validDocIds.includes(rawId as KnowledgeBaseDocId)
      ? (rawId as KnowledgeBaseDocId)
      : 'pendaftaran-final';
    const liveCfg = buildLiveKnowledgeConfigInput();
    const cacheKey = `${docId}::${JSON.stringify(liveCfg)}`;
    const cached = waCsKnowledgePreviewCache.get(cacheKey);
    if (cached) {
      res.json({
        status: 'success',
        ...cached,
      });
      return;
    }

    const { pdfBytes, spec, pageCount } = await generateWaCsAiKnowledgePdf(docId, liveCfg);
    let pages: string[] = [];
    try {
      pages = await renderPdfBufferToPngDataUrls(pdfBytes, 120);
    } catch (gsErr) {
      console.warn('[Admin WA CS AI Knowledge PDF Preview] Ghostscript fallback ke client pdf.js:', gsErr);
    }

    if (pages.length > 0) {
      if (waCsKnowledgePreviewCache.size >= 10) {
        waCsKnowledgePreviewCache.clear();
      }
      const payload = {
        docId: spec.id,
        docCode: spec.docCode,
        title: spec.title,
        fileName: spec.fileName,
        pageCount: pages.length,
        pages,
      };
      waCsKnowledgePreviewCache.set(cacheKey, payload);
      res.json({
        status: 'success',
        ...payload,
      });
      return;
    }

    res.json({
      status: 'success',
      docId: spec.id,
      docCode: spec.docCode,
      title: spec.title,
      fileName: spec.fileName,
      pageCount,
      pages: [],
      pdfBase64: Buffer.from(pdfBytes).toString('base64'),
    });
  } catch (err: any) {
    console.error('[Admin WA CS AI Knowledge PDF Preview Error]', err);
    res.status(500).json({
      status: 'error',
      message: err?.message || 'Gagal merender preview PDF Knowledge Base.',
    });
  }
});

// -------------------------------------------------------------
// CBT REST API Endpoints
// -------------------------------------------------------------

// Public configuration
app.get('/api/config/public', (req, res) => {
  res.json(cbtStorage.getPublicConfig());
});

// Update system configuration (Admin)
app.post('/api/config', (req, res) => {
  try {
    const updated = cbtStorage.updateConfig(req.body);
    res.json({
      status: 'success',
      message: 'Pengaturan sistem berhasil diperbarui!',
      config: updated
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Student login with schedule and quota checks
app.post('/api/students/login', (req, res) => {
  try {
    const { nama, noWa, token, jenisUjian, mataPelajaran, kategoriKelas } = req.body;
    const result = cbtStorage.verifyStudent(nama, noWa || token, jenisUjian, mataPelajaran, kategoriKelas);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Live check of Final ticket unlock status (used by Final Locked modal & student gatekeeping)
app.post('/api/students/check-final-status', (req, res) => {
  try {
    const { idSiswa, token, tokenAkses, nama, noWa } = req.body || {};
    const result = cbtStorage.checkStudentFinalStatus({ idSiswa, token, tokenAkses, nama, noWa });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Exclusive closed-only personalized Puspresnas document PREVIEW endpoint (strictly 403 if not AKTIF_LUNAS; preview-only, no file download)
app.post('/api/students/puspresnas-docs/preview', async (req, res) => {
  try {
    const body = req.body || {};
    const docType =
      body.docType === 'laporan_analisis' ? 'laporan_analisis' : 'surat_keterangan';
    const result = await cbtStorage.generateStudentPuspresnasDoc({
      docType,
      idSiswa: typeof body.idSiswa === 'string' ? body.idSiswa : undefined,
      tokenAkses: typeof body.tokenAkses === 'string' ? body.tokenAkses : undefined,
      token: typeof body.token === 'string' ? body.token : undefined,
      namaAnak: typeof body.namaAnak === 'string' ? body.namaAnak : undefined,
      nama: typeof body.nama === 'string' ? body.nama : undefined,
      noWa: typeof body.noWa === 'string' ? body.noWa : undefined,
      nisn: typeof body.nisn === 'string' ? body.nisn : undefined,
      mataPelajaran: typeof body.mataPelajaran === 'string' ? body.mataPelajaran : undefined,
    });

    if (!result.ok || !result.pdfBytes) {
      res.status(result.statusCode || 403).json({
        status: 'error',
        message: result.message || 'Dokumen Puspresnas tidak dapat diakses.',
      });
      return;
    }

    const pageCount = await getPdfPageCount(result.pdfBytes);
    const pdfBase64 = Buffer.from(result.pdfBytes).toString('base64');
    const title =
      docType === 'laporan_analisis'
        ? 'Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa'
        : 'Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa';

    res.json({
      status: 'success',
      docType,
      mataPelajaran: result.mataPelajaran,
      title,
      pageCount,
      pdfBase64,
      pages: [],
    });
  } catch (err: any) {
    console.error('[Puspresnas Preview Error]', err);
    res.status(500).json({ status: 'error', message: err?.message || 'Gagal menyiapkan dokumen preview.' });
  }
});

// Record & sync mandatory participant NISN / Nomor Induk Siswa before closing
app.post('/api/students/update-nisn', (req, res) => {
  try {
    const body = req.body || {};
    const result = cbtStorage.updateStudentNisn({
      idSiswa: typeof body.idSiswa === 'string' ? body.idSiswa : undefined,
      tokenAkses: typeof body.tokenAkses === 'string' ? body.tokenAkses : undefined,
      token: typeof body.token === 'string' ? body.token : undefined,
      namaAnak: typeof body.namaAnak === 'string' ? body.namaAnak : undefined,
      nama: typeof body.nama === 'string' ? body.nama : undefined,
      noWa: typeof body.noWa === 'string' ? body.noWa : undefined,
      nisn: typeof body.nisn === 'string' ? body.nisn : '',
    });
    res.status(result.statusCode).json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Gagal menyimpan NISN peserta.' });
  }
});

// Student batch registration
app.post('/api/students/register-batch', (req, res) => {
  try {
    const { wali, anakList } = req.body;
    const result = cbtStorage.registerBatch(wali, anakList);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Fetch questions for active exam session (sanitized)
app.post('/api/students/get-questions', (req, res) => {
  try {
    const result = cbtStorage.getQuestionsForStudent(req.body);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Submit exam answers (blind score)
app.post('/api/students/submit-exam', (req, res) => {
  try {
    const result = cbtStorage.submitExam(req.body);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Admin login verification
app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body;
  const u = String(username || '').trim();
  const p = String(password || '').trim();

  if (u === 'adminpusat' && p === 'Nauracantik27') {
    const adminToken = issueAdminSessionToken();
    res.json({
      status: 'success',
      adminName: 'Administrator Pusat OSN',
      adminToken,
      config: cbtStorage.getConfig()
    });
  } else {
    res.json({
      status: 'error',
      message: 'Login Gagal: Username atau Password yang Anda masukkan salah!'
    });
  }
});

// Admin-only official Puspresnas PDF download (Surat Keterangan & Laporan Analisis)
app.post('/api/admin/puspresnas-docs/download', async (req, res) => {
  if (!isValidAdminRequest(req)) {
    res.status(401).json({
      status: 'error',
      message: 'Akses ditolak. Fitur unduhan Dokumen Resmi Puspresnas hanya tersedia khusus untuk Admin terautentikasi.',
    });
    return;
  }

  try {
    const body = req.body || {};
    const docType =
      body.docType === 'laporan_analisis'
        ? 'laporan_analisis'
        : body.docType === 'surat_keterangan'
          ? 'surat_keterangan'
          : null;
    if (!docType) {
      res.status(400).json({
        status: 'error',
        message: 'Jenis dokumen tidak valid. Pilih surat_keterangan atau laporan_analisis.',
      });
      return;
    }

    const result = await cbtStorage.generateStudentPuspresnasDoc({
      docType,
      idSiswa: typeof body.idSiswa === 'string' ? body.idSiswa : undefined,
      tokenAkses: typeof body.tokenAkses === 'string' ? body.tokenAkses : undefined,
      token: typeof body.token === 'string' ? body.token : undefined,
      namaAnak: typeof body.namaAnak === 'string' ? body.namaAnak : undefined,
      nama: typeof body.nama === 'string' ? body.nama : undefined,
      noWa: typeof body.noWa === 'string' ? body.noWa : undefined,
      nisn: typeof body.nisn === 'string' ? body.nisn : undefined,
      mataPelajaran: typeof body.mataPelajaran === 'string' ? body.mataPelajaran : undefined,
      allowAdminBypassClosing: true,
    });

    if (!result.ok || !result.pdfBytes) {
      res.status(result.statusCode || 404).json({
        status: 'error',
        message: result.message || 'Gagal menyiapkan PDF Dokumen Resmi Puspresnas.',
      });
      return;
    }

    const safeFileName = String(result.fileName || `Dokumen_Puspresnas_${docType}.pdf`)
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .slice(0, 140);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.send(Buffer.from(result.pdfBytes));
  } catch (err: any) {
    console.error('[Admin Puspresnas PDF Download Error]', err);
    res.status(500).json({
      status: 'error',
      message: err?.message || 'Gagal mengunduh PDF Dokumen Resmi Puspresnas.',
    });
  }
});

// Fetch full admin dashboard data (strictly uncached for realtime sync)
app.get('/api/admin/data', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.json(cbtStorage.getAdminData());
});

// Update student score/results individually (requires active admin session)
app.post('/api/admin/results/update', (req, res) => {
  try {
    if (!isValidAdminRequest(req)) {
      res.status(401).json({
        status: 'error',
        message: 'Sesi admin tidak valid atau sudah berakhir. Silakan login ulang.',
      });
      return;
    }
    const result = cbtStorage.updateSingleResult(req.body || {});
    if (result.status === 'error') {
      res.status((result as { statusCode?: number }).statusCode || 400).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Toggle individual final stage ticket (supports idSiswa, tokenAkses, rowIndex, explicit status)
app.post('/api/admin/students/toggle-final', (req, res) => {
  try {
    const body = req.body || {};
    const hasRichTarget =
      body.idSiswa !== undefined ||
      body.tokenAkses !== undefined ||
      body.token !== undefined ||
      body.noWa !== undefined;
    const target = hasRichTarget
      ? {
          idSiswa: body.idSiswa,
          tokenAkses: body.tokenAkses || body.token,
          rowIndex: body.rowIndex,
          noWa: body.noWa,
          namaAnak: body.namaAnak,
        }
      : body.rowIndex;
    const mataPelajaran = typeof body.mataPelajaran === 'string' ? body.mataPelajaran : undefined;
    const result = cbtStorage.toggleStudentFinalTicket(target, body.status, mataPelajaran);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Bulk update final stage tickets (supports ids/tokens/objects or 'ALL')
app.post('/api/admin/students/bulk-final', (req, res) => {
  try {
    const body = req.body || {};
    const targetList = body.list === 'ALL'
      ? 'ALL'
      : Array.isArray(body.targets)
        ? body.targets
        : Array.isArray(body.list)
          ? body.list
          : Array.isArray(body.ids)
            ? body.ids
            : Array.isArray(body.tokens)
              ? body.tokens
              : [];
    const result = cbtStorage.bulkFinalTicket(targetList, body.status);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Reset exam quota
app.post('/api/admin/students/reset-quota', (req, res) => {
  try {
    const { mode, targetId, mataPelajaran } = req.body;
    const result = cbtStorage.resetQuota(
      mode,
      targetId,
      typeof mataPelajaran === 'string' ? mataPelajaran : undefined
    );
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Export all registered contact numbers (filtered by exam stage) as comma-separated +countryCode TXT
app.get('/api/admin/students/export-contacts', (req, res) => {
  try {
    const stage = typeof req.query['stage'] === 'string' ? req.query['stage'] : 'ALL';
    const includeFictitious = String(req.query['includeFictitious'] || 'true').toLowerCase() !== 'false';
    const deduplicate = String(req.query['deduplicate'] || 'true').toLowerCase() !== 'false';
    const format = typeof req.query['format'] === 'string' ? req.query['format'].toLowerCase() : 'txt';

    const out = cbtStorage.exportStudentContactsTxt({ stage, includeFictitious, deduplicate });

    if (format === 'json') {
      res.json({ status: 'success', ...out });
      return;
    }

    const safeStageSlug = out.stageFilter.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="Kontak_Peserta_OSN_${safeStageSlug}.txt"`
    );
    res.send(out.txtContent);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Update student profile/credentials
app.post('/api/admin/students/update', (req, res) => {
  try {
    const result = cbtStorage.updateStudent(req.body);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Persist admin award designation (JUARA 1 / JUARA 2 / JUARA 3) and auto-sync to Puspresnas
app.post('/api/admin/students/set-award', (req, res) => {
  try {
    const result = cbtStorage.setStudentFinalAward(req.body || {});
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Save question
app.post('/api/admin/questions/save', (req, res) => {
  try {
    const result = cbtStorage.saveQuestion(req.body);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Import questions batch
app.post('/api/admin/questions/import', (req, res) => {
  try {
    const result = cbtStorage.importQuestions(req.body);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Delete single result
app.post('/api/admin/results/delete', (req, res) => {
  try {
    const result = cbtStorage.deleteResult(req.body.idHasil || req.body.tokenAkses, req.body.rowIndex);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Delete bulk results
app.post('/api/admin/results/delete-bulk', (req, res) => {
  try {
    const list = req.body.idHasilList || req.body.idList || [];
    const result = cbtStorage.deleteResultsBulk(list);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Seed 100, 200, or 300 unique fictitious participants & exam results into database
app.post('/api/admin/results/seed-fictitious', (req, res) => {
  try {
    const count = Number(req.body.count) || 100;
    const result = cbtStorage.addFictitiousResults(count);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Delete ONLY fictitious generated students & results while preserving real data
app.post(['/api/admin/fictitious/delete', '/api/admin/results/delete-fictitious'], (_req, res) => {
  try {
    const result = cbtStorage.deleteFictitiousData();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Delete single student (supports rich target: idSiswa, tokenAkses, rowIndex, namaAnak, noWa)
app.post('/api/admin/students/delete', (req, res) => {
  try {
    const body = req.body || {};
    const result = cbtStorage.deleteStudent({
      idSiswa: typeof body.idSiswa === 'string' ? body.idSiswa : undefined,
      tokenAkses: typeof body.tokenAkses === 'string' ? body.tokenAkses : typeof body.token === 'string' ? body.token : undefined,
      rowIndex: body.rowIndex !== undefined && body.rowIndex !== null ? Number(body.rowIndex) : undefined,
      namaAnak: typeof body.namaAnak === 'string' ? body.namaAnak : undefined,
      noWa: typeof body.noWa === 'string' ? body.noWa : undefined,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Delete bulk students (supports rich targets array or idList/idSiswaList/tokenList)
app.post('/api/admin/students/delete-bulk', (req, res) => {
  try {
    const body = req.body || {};
    const targets = Array.isArray(body.targets) && body.targets.length > 0
      ? body.targets
      : body.idList || body.idSiswaList || body.tokenList || [];
    const result = cbtStorage.deleteStudentsBulk(targets);
    res.setHeader('Cache-Control', 'no-store');
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Delete question
app.post('/api/admin/questions/delete', (req, res) => {
  try {
    const result = cbtStorage.deleteQuestion(req.body.idSoal);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Delete bulk questions
app.post('/api/admin/questions/delete-bulk', (req, res) => {
  try {
    const list = req.body.idSoalList || req.body.idList || [];
    const result = cbtStorage.deleteQuestionsBulk(list);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// AI Question Generator
app.post('/api/admin/questions/ai-generate', async (req, res) => {
  try {
    const result = await cbtStorage.generateQuestionsAi(req.body);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Poin 14: School representative collective registration
app.post('/api/students/register-school', (req, res) => {
  try {
    const result = cbtStorage.registerSchoolBatch(req.body);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Poin 17: Full database backup export (Admin-authenticated)
app.get('/api/admin/backup/export', (req, res) => {
  if (!isValidAdminRequest(req)) {
    res.status(401).json({
      status: 'error',
      message: 'Akses ditolak. Fitur Full Backup Database hanya tersedia untuk Admin terautentikasi.',
    });
    return;
  }
  try {
    const result = cbtStorage.getFullBackup();
    const isDirectDownload = String(req.query['download'] || '').trim() === '1';
    if (isDirectDownload) {
      const dateStamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="CBT_OSN_Full_Backup_${dateStamp}.json"`
      );
      res.send(JSON.stringify(result.backup, null, 2));
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Poin 17: Full database backup restore (Admin-authenticated)
app.post('/api/admin/backup/restore', (req, res) => {
  if (!isValidAdminRequest(req)) {
    res.status(401).json({
      status: 'error',
      message: 'Akses ditolak. Fitur Restore Database hanya tersedia untuk Admin terautentikasi.',
    });
    return;
  }
  try {
    const result = cbtStorage.restoreFullBackup(req.body);
    if (result.status !== 'success') {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Poin 4: AI Stimulus Image Generator Multi-Provider
app.post('/api/admin/questions/generate-image-ai', async (req, res) => {
  try {
    const result = await cbtStorage.generateAiStimulusImage(req.body);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Reset database
app.post('/api/admin/reset-database', (req, res) => {
  try {
    const result = cbtStorage.resetDatabase();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// -------------------------------------------------------------
// External Companion App Open CORS JSON Feed & Real-Time Sync
// (App 8a591da2-9b17-45c6-8274-ea1d5f924f88 <-> OSN Bot & Command Center App 57949ba7-42ed-4f68-a6a6-b5311e7d8fdc)
// -------------------------------------------------------------

// Open discovery manifest & access grant status
app.get(['/api/external-app', '/api/external-app/manifest'], (_req, res) => {
  res.json(cbtStorage.getExternalSyncManifest());
});

// Health & connectivity check (open CORS)
app.get(['/api/external-app/health', '/api/sync/health'], (_req, res) => {
  const exp = cbtStorage.getExternalExportPayload();
  res.json({
    status: 'ok',
    accessGranted: true,
    readAllFeeds: true,
    scrapingAllowed: true,
    searchingAllowed: true,
    allowCompanionHandoverWrite: true,
    sourceAppId: exp.sourceAppId,
    sourceAppUrl: exp.sourceAppUrl,
    appDomain: exp.appDomain,
    cbtEndpoints: exp.cbtEndpoints,
    targetAppId: exp.targetAppId,
    targetAppName: 'OSN Bot & Command Center',
    serverTimeISO: new Date().toISOString(),
    summary: exp.summary
  });
});

// Feed Export / Scrape JSON Terbuka CORS (Full synchronized dataset, tanpa waktuDetik & zero secrets)
app.get(
  [
    '/api/external-app/export',
    '/api/external-app/scrape',
    '/api/external-app/all',
    '/api/external-app/data',
    '/api/sync/export',
    '/api/export',
    '/api/data',
  ],
  (_req, res) => {
    try {
      res.json(cbtStorage.getExternalExportPayload());
    } catch (err: any) {
      res.status(500).json({ status: 'error', message: err.message });
    }
  }
);

// Unified open search endpoint across participants, students, results (no waktuDetik), questions, infoItems
app.get(['/api/external-app/search', '/api/search'], (req, res) => {
  try {
    const result = cbtStorage.getExternalSearch({
      q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
      token: typeof req.query['token'] === 'string' ? req.query['token'] : undefined,
      wa: typeof req.query['wa'] === 'string' ? req.query['wa'] : undefined,
      kategori: typeof req.query['kategori'] === 'string' ? req.query['kategori'] : undefined,
      mapel: typeof req.query['mapel'] === 'string' ? req.query['mapel'] : undefined,
      jenisUjian: typeof req.query['jenisUjian'] === 'string' ? req.query['jenisUjian'] : undefined,
      status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Open read feed: public config
app.get('/api/external-app/config', (_req, res) => {
  res.json(cbtStorage.getPublicConfig());
});

// Open read feed: participants / students (supports ?q=, ?token=, ?wa=, ?kategori=, ?mapel=, ?status=)
app.get(['/api/external-app/participants', '/api/external-app/students', '/api/participants'], (req, res) => {
  try {
    const result = cbtStorage.getExternalParticipants({
      q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
      token: typeof req.query['token'] === 'string' ? req.query['token'] : undefined,
      wa: typeof req.query['wa'] === 'string' ? req.query['wa'] : undefined,
      kategori: typeof req.query['kategori'] === 'string' ? req.query['kategori'] : undefined,
      mapel: typeof req.query['mapel'] === 'string' ? req.query['mapel'] : undefined,
      status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Open read feed: registered participants who have NOT completed any exam stage yet (for OSN Bot & Command Center auto follow-up)
app.get(
  [
    '/api/external-app/unexamined',
    '/api/external-app/belum-ujian',
    '/api/external-app/follow-up',
    '/api/sync/unexamined',
    '/api/unexamined',
  ],
  (req, res) => {
    try {
      const result = cbtStorage.getExternalUnexaminedParticipants({
        q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
        token: typeof req.query['token'] === 'string' ? req.query['token'] : undefined,
        wa: typeof req.query['wa'] === 'string' ? req.query['wa'] : undefined,
        kategori: typeof req.query['kategori'] === 'string' ? req.query['kategori'] : undefined,
        mapel: typeof req.query['mapel'] === 'string' ? req.query['mapel'] : undefined,
        includeFictitious: String(req.query['includeFictitious'] || 'false').toLowerCase() === 'true',
      });
      res.setHeader('X-Total-Count', String(result.total));
      if (String(req.query['format'] || '').toLowerCase() === 'txt') {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.send(result.txtContent);
        return;
      }
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ status: 'error', message: err.message });
    }
  }
);

// Open read feed: exam results (supports ?q=, ?token=, ?wa=, ?jenisUjian=, ?mapel=, ?kategori=, ?status= — excludes waktuDetik)
app.get(['/api/external-app/results', '/api/results', '/api/puspresnas/results'], (req, res) => {
  try {
    const result = cbtStorage.getExternalResults({
      q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
      token: typeof req.query['token'] === 'string' ? req.query['token'] : undefined,
      wa: typeof req.query['wa'] === 'string' ? req.query['wa'] : undefined,
      jenisUjian: typeof req.query['jenisUjian'] === 'string' ? req.query['jenisUjian'] : undefined,
      mapel: typeof req.query['mapel'] === 'string' ? req.query['mapel'] : undefined,
      kategori: typeof req.query['kategori'] === 'string' ? req.query['kategori'] : undefined,
      status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Open read feed: Pusat Prestasi Nasional certificates & verification
app.get(
  ['/api/external-app/certificates', '/api/certificates', '/api/puspresnas/certificates'],
  (req, res) => {
    try {
      const result = cbtStorage.getExternalCertificates({
        q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
        token: typeof req.query['token'] === 'string' ? req.query['token'] : undefined,
        nomor: typeof req.query['nomor'] === 'string' ? req.query['nomor'] : undefined,
        nomorSertifikat:
          typeof req.query['nomorSertifikat'] === 'string' ? req.query['nomorSertifikat'] : undefined,
        idSiswa: typeof req.query['idSiswa'] === 'string' ? req.query['idSiswa'] : undefined,
        wa: typeof req.query['wa'] === 'string' ? req.query['wa'] : undefined,
        babak: typeof req.query['babak'] === 'string' ? req.query['babak'] : undefined,
        jenisUjian: typeof req.query['jenisUjian'] === 'string' ? req.query['jenisUjian'] : undefined,
        kategori: typeof req.query['kategori'] === 'string' ? req.query['kategori'] : undefined,
        mapel: typeof req.query['mapel'] === 'string' ? req.query['mapel'] : undefined,
        unlocked: typeof req.query['unlocked'] === 'string' ? req.query['unlocked'] : undefined,
        predikat: typeof req.query['predikat'] === 'string' ? req.query['predikat'] : undefined,
      });
      res.setHeader('X-Total-Count', String(result.total));
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ status: 'error', message: err.message });
    }
  }
);

app.get(['/api/puspresnas', '/api/puspresnas/manifest', '/api/puspresnas/health'], (_req, res) => {
  try {
    const manifest = cbtStorage.getExternalSyncManifest();
    res.json({
      ...manifest,
      targetAppName: 'Pusat Prestasi Nasional',
      targetAppUrl: cbtStorage.getPuspresnasAppUrl(),
      accessGranted: true,
      readAllFeeds: true,
      allowFullReadAccess: cbtStorage.isPuspresnasReadAllowed(),
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.get(
  ['/api/puspresnas/export', '/api/puspresnas/scrape', '/api/puspresnas/all', '/api/puspresnas/data'],
  (_req, res) => {
    try {
      res.json(cbtStorage.getExternalExportPayload());
    } catch (err: any) {
      res.status(500).json({ status: 'error', message: err.message });
    }
  }
);

app.get(['/api/puspresnas/participants', '/api/puspresnas/students'], (req, res) => {
  try {
    const result = cbtStorage.getExternalParticipants({
      q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
      token: typeof req.query['token'] === 'string' ? req.query['token'] : undefined,
      wa: typeof req.query['wa'] === 'string' ? req.query['wa'] : undefined,
      kategori: typeof req.query['kategori'] === 'string' ? req.query['kategori'] : undefined,
      mapel: typeof req.query['mapel'] === 'string' ? req.query['mapel'] : undefined,
    });
    res.json({
      ...result,
      accessGranted: cbtStorage.isPuspresnasReadAllowed(),
      allowFullReadAccess: cbtStorage.isPuspresnasReadAllowed(),
      targetAppName: 'Pusat Prestasi Nasional',
      targetAppUrl: cbtStorage.getPuspresnasAppUrl(),
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.get('/api/puspresnas/search', (req, res) => {
  try {
    const result = cbtStorage.getExternalSearch({
      q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
      token: typeof req.query['token'] === 'string' ? req.query['token'] : undefined,
      wa: typeof req.query['wa'] === 'string' ? req.query['wa'] : undefined,
      kategori: typeof req.query['kategori'] === 'string' ? req.query['kategori'] : undefined,
      mapel: typeof req.query['mapel'] === 'string' ? req.query['mapel'] : undefined,
      jenisUjian: typeof req.query['jenisUjian'] === 'string' ? req.query['jenisUjian'] : undefined,
      status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.get(['/api/puspresnas/verify', '/api/external-app/verify-certificate'], (req, res) => {
  try {
    const result = cbtStorage.verifyPuspresnasCertificate({
      q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
      token: typeof req.query['token'] === 'string' ? req.query['token'] : undefined,
      nomor: typeof req.query['nomor'] === 'string' ? req.query['nomor'] : undefined,
      nomorSertifikat:
        typeof req.query['nomorSertifikat'] === 'string' ? req.query['nomorSertifikat'] : undefined,
      idSiswa: typeof req.query['idSiswa'] === 'string' ? req.query['idSiswa'] : undefined,
      wa: typeof req.query['wa'] === 'string' ? req.query['wa'] : undefined,
      babak: typeof req.query['babak'] === 'string' ? req.query['babak'] : undefined,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Open read feed: question bank (supports ?q=, ?jenisUjian=, ?mapel=, ?kategori=)
app.get(['/api/external-app/questions', '/api/questions'], (req, res) => {
  try {
    const result = cbtStorage.getExternalQuestions({
      q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
      jenisUjian: typeof req.query['jenisUjian'] === 'string' ? req.query['jenisUjian'] : undefined,
      mapel: typeof req.query['mapel'] === 'string' ? req.query['mapel'] : undefined,
      kategori: typeof req.query['kategori'] === 'string' ? req.query['kategori'] : undefined,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Open read feed: schedules & info items
app.get(['/api/external-app/info', '/api/info'], (_req, res) => {
  try {
    res.json(cbtStorage.getExternalInfo());
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.get(['/api/external-app/schedules', '/api/schedules'], (_req, res) => {
  try {
    res.json(cbtStorage.getExternalSchedules());
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// GET probe for webhook/handover/contacts endpoints (prevents false 404 on readiness checks)
app.get(
  [
    '/api/webhook',
    '/api/external-app/webhook',
    '/api/sync/webhook',
    '/api/external-app/handover',
    '/api/external-app/contacts',
    '/api/external-app/registrations',
    '/api/contacts/sync',
    '/api/registrations/sync',
    '/api/sync/contacts',
    '/api/handover',
  ],
  (_req, res) => {
    const manifest = cbtStorage.getExternalSyncManifest();
    res.json({
      status: 'ok',
      ready: true,
      appDomain: manifest.appDomain,
      cbtEndpoints: manifest.cbtEndpoints,
      allowCompanionHandoverWrite: cbtStorage.isCompanionWriteAllowed(),
      companionApp: 'OSN Bot & Command Center',
      companionAppId: '57949ba7-42ed-4f68-a6a6-b5311e7d8fdc',
      supportedSources: ['MANUAL', 'OTOMATIS', 'KONTAK_TERSIMPAN'],
      message:
        'Endpoint serah terima data (POST/PUT) siap menerima pendaftaran manual, pendaftaran otomatis, kontak tersimpan berformat, hasil, soal, info, dan jadwal.'
    });
  }
);

// Inbound webhook & full data handover receiver from OSN Bot & Command Center (supports JSON, text/plain JSON, & formatted saved contacts text)
const handleInboundHandover: express.RequestHandler = (req, res) => {
  try {
    if (!cbtStorage.isCompanionWriteAllowed()) {
      res.status(403).json({
        status: 'error',
        message: 'Akses serah terima data tulis dari aplikasi pendamping sedang dinonaktifkan oleh Admin.'
      });
      return;
    }

    let parsedBody: unknown = {};
    if (typeof req.body === 'string' && req.body.trim()) {
      try {
        parsedBody = JSON.parse(req.body);
      } catch {
        // Support formatted saved contacts text (line-by-line, key-value blocks, or vCard)
        parsedBody = req.body.trim();
      }
    } else if (req.body && typeof req.body === 'object') {
      parsedBody = req.body;
    }

    const bodyRecord = parsedBody && typeof parsedBody === 'object' && !Array.isArray(parsedBody)
      ? (parsedBody as Record<string, unknown>)
      : {};

    const authHeader = req.header('authorization') || '';
    const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : undefined;
    const queryToken =
      typeof req.query['token'] === 'string'
        ? req.query['token']
        : typeof req.query['syncToken'] === 'string'
          ? req.query['syncToken']
          : undefined;
    const bodyToken =
      typeof bodyRecord['syncToken'] === 'string'
        ? bodyRecord['syncToken']
        : typeof bodyRecord['token'] === 'string'
          ? bodyRecord['token']
          : undefined;
    const token =
      req.header('x-sync-token') ||
      req.header('x-api-key') ||
      req.header('x-webhook-token') ||
      req.header('x-token') ||
      bearerToken ||
      queryToken ||
      bodyToken;

    if (!externalSyncClient.verifyInboundToken(token)) {
      res.status(401).json({ status: 'error', message: 'Token sinkronisasi (x-sync-token) tidak valid.' });
      return;
    }

    const result = cbtStorage.applyExternalSyncPayload(parsedBody, 'INBOUND');
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

app.post(
  [
    '/api/webhook',
    '/api/external-app/webhook',
    '/api/sync/webhook',
    '/api/external-app/handover',
    '/api/external-app/import',
    '/api/external-app/sync',
    '/api/external-app/contacts',
    '/api/external-app/registrations',
    '/api/contacts/sync',
    '/api/registrations/sync',
    '/api/sync/contacts',
    '/api/handover',
    '/api/sync/push',
  ],
  handleInboundHandover
);
app.put(
  [
    '/api/webhook',
    '/api/external-app/webhook',
    '/api/sync/webhook',
    '/api/external-app/handover',
    '/api/external-app/import',
    '/api/external-app/sync',
    '/api/external-app/contacts',
    '/api/external-app/registrations',
    '/api/contacts/sync',
    '/api/registrations/sync',
    '/api/sync/contacts',
    '/api/handover',
  ],
  handleInboundHandover
);

// Direct manual/bulk Final ticket unlock/lock endpoint for companion OSN Bot & Command Center
const handleExternalTicketFinal: express.RequestHandler = (req, res) => {
  try {
    if (!cbtStorage.isCompanionWriteAllowed()) {
      res.status(403).json({
        status: 'error',
        message: 'Akses serah terima data tulis dari aplikasi pendamping sedang dinonaktifkan oleh Admin.'
      });
      return;
    }

    let parsedBody: Record<string, unknown> = {};
    if (typeof req.body === 'string' && req.body.trim()) {
      try {
        parsedBody = JSON.parse(req.body);
      } catch {
        res.status(400).json({ status: 'error', message: 'Payload JSON tidak valid.' });
        return;
      }
    } else if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
      parsedBody = req.body as Record<string, unknown>;
    }

    const authHeader = req.header('authorization') || '';
    const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : undefined;
    const token =
      req.header('x-sync-token') ||
      req.header('x-api-key') ||
      req.header('x-webhook-token') ||
      req.header('x-token') ||
      bearerToken ||
      (typeof req.query['syncToken'] === 'string' ? req.query['syncToken'] : undefined) ||
      (typeof parsedBody['syncToken'] === 'string' ? parsedBody['syncToken'] : undefined);

    if (!externalSyncClient.verifyInboundToken(token)) {
      res.status(401).json({ status: 'error', message: 'Token sinkronisasi (x-sync-token) tidak valid.' });
      return;
    }

    const result = cbtStorage.updateExternalFinalTicket(parsedBody);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

app.post(['/api/external-app/ticket-final', '/api/sync/ticket-final'], handleExternalTicketFinal);
app.put(['/api/external-app/ticket-final', '/api/sync/ticket-final'], handleExternalTicketFinal);

// Admin sync control endpoints (protected from open CORS)
app.get('/api/admin/sync/status', (_req, res) => {
  try {
    res.json(cbtStorage.getExternalSyncStatus());
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.post('/api/admin/sync/test', async (_req, res) => {
  try {
    const result = await cbtStorage.testExternalSyncConnection();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.get('/api/admin/sync/payload', (_req, res) => {
  try {
    res.json(cbtStorage.getExternalWebhookPayload('manual_admin_export'));
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.post('/api/admin/sync/config', (req, res) => {
  try {
    const result = cbtStorage.updateExternalSyncConfig(req.body || {});
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.post('/api/admin/sync/push', async (_req, res) => {
  try {
    const result = await cbtStorage.pushAllDataToExternalApp('manual_admin_push');
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.post('/api/admin/sync/pull', async (req, res) => {
  try {
    const includeAll = req.body?.includeAll !== false;
    const result = await cbtStorage.pullDataFromExternalApp({ includeAll });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.post('/api/admin/sync/import-snapshot', (req, res) => {
  try {
    const body = req.body || {};
    const includeDeleted =
      typeof body === 'object' && body !== null && !Array.isArray(body)
        ? body.includeAll !== false && body.includeDeleted !== false
        : true;
    const result = cbtStorage.applyExternalSyncPayload(body, 'PULL', { includeDeleted });
    res.json({
      ...result,
      sync: cbtStorage.getExternalSyncStatus().sync
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Admin Pusat Prestasi Nasional configuration & manual sync endpoints (protected from open CORS)
app.post('/api/admin/puspresnas/config', (req, res) => {
  try {
    const result = cbtStorage.updatePuspresnasSyncConfig(req.body || {});
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.post('/api/admin/puspresnas/sync', async (_req, res) => {
  try {
    const result = await cbtStorage.syncPuspresnasNow('manual_admin_puspresnas_sync');
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// -------------------------------------------------------------
// Serve static files from /browser
// -------------------------------------------------------------
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

// Angular SSR catch-all
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

// Server listener (production standalone server starts periodic 2-way auto-sync immediately on boot;
// never trigger background timers/network calls at module load time during ng build SSR route extraction)
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = Number(process.env['PORT']) || 3000;
  app.listen(port, '0.0.0.0', (error) => {
    if (error) {
      throw error;
    }
    devAutoSyncBootstrapped = true;
    cbtStorage.startPeriodicAutoSync(45_000);
    console.log(`Node Express server listening on http://0.0.0.0:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
