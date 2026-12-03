import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';
import { cbtStorage } from './server/cbt-storage.js';
import { externalSyncClient } from './server/external-sync.js';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

// Body parser for JSON, URL-encoded, and simple-CORS text/plain JSON webhooks
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(express.text({ type: 'text/plain', limit: '10mb' }));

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
    '/api/sync',
    '/api/export',
    '/api/data',
    '/api/search',
    '/api/handover',
    '/api/participants',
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
    res.json({
      status: 'success',
      adminName: 'Administrator Pusat OSN',
      config: cbtStorage.getConfig()
    });
  } else {
    res.json({
      status: 'error',
      message: 'Login Gagal: Username atau Password yang Anda masukkan salah!'
    });
  }
});

// Fetch full admin dashboard data
app.get('/api/admin/data', (req, res) => {
  res.json(cbtStorage.getAdminData());
});

// Update student score/results individually
app.post('/api/admin/results/update', (req, res) => {
  try {
    const result = cbtStorage.updateSingleResult(req.body);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Toggle individual final stage ticket
app.post('/api/admin/students/toggle-final', (req, res) => {
  try {
    const result = cbtStorage.toggleStudentFinalTicket(req.body.rowIndex);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Bulk update final stage tickets
app.post('/api/admin/students/bulk-final', (req, res) => {
  try {
    const { list, status } = req.body;
    const result = cbtStorage.bulkFinalTicket(list, status);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Reset exam quota
app.post('/api/admin/students/reset-quota', (req, res) => {
  try {
    const { mode, targetId } = req.body;
    const result = cbtStorage.resetQuota(mode, targetId);
    res.json(result);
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

// Seed 100 or 200 fictitious participants & exam results into database
app.post('/api/admin/results/seed-fictitious', (req, res) => {
  try {
    const count = Number(req.body.count) || 100;
    const result = cbtStorage.addFictitiousResults(count);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Delete single student
app.post('/api/admin/students/delete', (req, res) => {
  try {
    const result = cbtStorage.deleteStudent(req.body.idSiswa || req.body.tokenAkses, req.body.rowIndex);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Delete bulk students
app.post('/api/admin/students/delete-bulk', (req, res) => {
  try {
    const list = req.body.idList || req.body.idSiswaList || req.body.tokenList || [];
    const result = cbtStorage.deleteStudentsBulk(list);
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

// Poin 17: Full database backup export
app.get('/api/admin/backup/export', (_req, res) => {
  try {
    const result = cbtStorage.getFullBackup();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Poin 17: Full database backup restore
app.post('/api/admin/backup/restore', (req, res) => {
  try {
    const result = cbtStorage.restoreFullBackup(req.body);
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

// Open read feed: participants / students (supports ?q=, ?token=, ?wa=, ?kategori=, ?mapel=)
app.get(['/api/external-app/participants', '/api/external-app/students', '/api/participants'], (req, res) => {
  try {
    const result = cbtStorage.getExternalParticipants({
      q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
      token: typeof req.query['token'] === 'string' ? req.query['token'] : undefined,
      wa: typeof req.query['wa'] === 'string' ? req.query['wa'] : undefined,
      kategori: typeof req.query['kategori'] === 'string' ? req.query['kategori'] : undefined,
      mapel: typeof req.query['mapel'] === 'string' ? req.query['mapel'] : undefined,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Open read feed: exam results (supports ?q=, ?token=, ?wa=, ?jenisUjian=, ?mapel=, ?kategori=, ?status= — excludes waktuDetik)
app.get(['/api/external-app/results', '/api/results'], (req, res) => {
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

// GET probe for webhook/handover endpoints (prevents false 404 on readiness checks)
app.get(['/api/external-app/webhook', '/api/sync/webhook', '/api/external-app/handover', '/api/handover'], (_req, res) => {
  res.json({
    status: 'ok',
    ready: true,
    allowCompanionHandoverWrite: cbtStorage.isCompanionWriteAllowed(),
    companionApp: 'OSN Bot & Command Center',
    companionAppId: '57949ba7-42ed-4f68-a6a6-b5311e7d8fdc',
    message: 'Endpoint serah terima data (POST/PUT) siap menerima data peserta, hasil, soal, info, dan jadwal.'
  });
});

// Inbound webhook & full data handover receiver from OSN Bot & Command Center (supports JSON & text/plain JSON)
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
        res.status(400).json({ status: 'error', message: 'Payload JSON tidak valid.' });
        return;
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
    '/api/external-app/webhook',
    '/api/sync/webhook',
    '/api/external-app/handover',
    '/api/external-app/import',
    '/api/external-app/sync',
    '/api/handover',
    '/api/sync/push',
  ],
  handleInboundHandover
);
app.put(
  [
    '/api/external-app/webhook',
    '/api/sync/webhook',
    '/api/external-app/handover',
    '/api/external-app/import',
    '/api/external-app/sync',
    '/api/handover',
  ],
  handleInboundHandover
);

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

app.post('/api/admin/sync/pull', async (_req, res) => {
  try {
    const result = await cbtStorage.pullDataFromExternalApp();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.post('/api/admin/sync/import-snapshot', (req, res) => {
  try {
    const body = req.body || {};
    const result = cbtStorage.applyExternalSyncPayload(body, 'PULL');
    res.json({
      ...result,
      sync: cbtStorage.getExternalSyncStatus().sync
    });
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

// Server listener
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = Number(process.env['PORT']) || 3000;
  app.listen(port, '0.0.0.0', (error) => {
    if (error) {
      throw error;
    }
    console.log(`Node Express server listening on http://0.0.0.0:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
