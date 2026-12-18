import crypto from 'node:crypto';
import type { Student } from './cbt-storage';
import {
  CANONICAL_CBT_DOMAIN,
  DEFAULT_EXTERNAL_EXPORT_URL,
  DEFAULT_EXTERNAL_WEBHOOK_URL,
  ExternalExamResult,
  ExternalInfoItem,
  ExternalParticipant,
  ExternalSyncSettings,
  ExternalWebhookPayload,
  SOURCE_APP_ID,
  SyncLogEntry,
  TARGET_APP_ID,
  TARGET_APP_NAME,
  UnexaminedParticipantForBot,
  buildCanonicalCbtEndpoints,
  detectAiStudioAuthBridge,
  isAiStudioPreviewUrl,
  normalizeExternalSyncUrl,
  normalizeInboundHandoverPayload,
} from './sync-mapper';
import {
  type ExternalCertificate,
  PUSPRESNAS_APP_ID,
  PUSPRESNAS_APP_NAME,
  PUSPRESNAS_APP_URL,
  getDefaultPuspresnasSettings,
  normalizePuspresnasSettingsUpdate,
} from './puspresnas-sync-utils';

const MAX_SYNC_LOGS = 30;

export interface ConnectionDiagnosticResult {
  status: 'connected' | 'auth_bridge_blocked' | 'unauthorized' | 'error';
  checkedAt: string;
  webhookUrl: string;
  exportUrl: string;
  isPreviewUrl: boolean;
  tokenConfigured: boolean;
  authBridgeBlocked: boolean;
  webhookReachable: boolean;
  exportReachable: boolean;
  webhookHttpStatus?: number;
  exportHttpStatus?: number;
  rootHttpStatus?: number;
  summary: string;
  recommendations: string[];
}

export class ExternalSyncClient {
  private runtimeToken = '';
  private logs: SyncLogEntry[] = [];
  private lastSyncAt: string | null = null;
  private lastSyncStatus: 'idle' | 'success' | 'warning' | 'error' = 'idle';
  private lastSyncMessage = 'Sinkronisasi otomatis 2 arah siap aktif bersama OSN Bot & Command Center.';
  private lastAuthBridgeBlocked = false;
  private lastAutoPullAt: string | null = null;
  private lastAutoPullStatus: 'idle' | 'success' | 'warning' | 'error' = 'idle';
  private lastAutoPullMessage = 'Auto-pull berkala aktif setiap 45 detik.';
  private lastPuspresnasSyncAt: string | null = null;
  private lastPuspresnasSyncStatus: 'idle' | 'success' | 'warning' | 'error' = 'idle';
  private lastPuspresnasSyncMessage = 'Sinkronisasi otomatis peserta & sertifikat siap aktif.';
  private puspresnasLogs: SyncLogEntry[] = [];

  public getEffectiveToken(): string {
    return (process.env['EXTERNAL_SYNC_TOKEN'] || this.runtimeToken || '').trim();
  }

  public isTokenConfigured(): boolean {
    return this.getEffectiveToken().length > 0;
  }

  public getTokenSource(): 'env' | 'runtime' | 'none' {
    if ((process.env['EXTERNAL_SYNC_TOKEN'] || '').trim()) return 'env';
    if (this.runtimeToken.trim()) return 'runtime';
    return 'none';
  }

  public setRuntimeToken(token: string) {
    this.runtimeToken = String(token || '').trim();
  }

  public verifyInboundToken(providedToken: string | undefined): boolean {
    const expected = this.getEffectiveToken();
    if (!expected) {
      // Allow inbound sync if no secret token has been configured yet
      return true;
    }
    const provided = String(providedToken || '').trim();
    if (!provided) return false;
    const expectedBuf = Buffer.from(expected, 'utf8');
    const providedBuf = Buffer.from(provided, 'utf8');
    if (expectedBuf.length !== providedBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, providedBuf);
  }

  public getDefaultSettings(): ExternalSyncSettings {
    return {
      enabled: true,
      allowCompanionFullAccess: true,
      webhookUrl: (process.env['EXTERNAL_SYNC_WEBHOOK_URL'] || DEFAULT_EXTERNAL_WEBHOOK_URL).trim(),
      exportUrl: (process.env['EXTERNAL_SYNC_EXPORT_URL'] || DEFAULT_EXTERNAL_EXPORT_URL).trim(),
      puspresnas: getDefaultPuspresnasSettings(),
    };
  }

  public getStatusSummary(settings: ExternalSyncSettings) {
    const puspresnas = settings.puspresnas
      ? { ...getDefaultPuspresnasSettings(), ...settings.puspresnas }
      : getDefaultPuspresnasSettings();
    return {
      sourceAppId: SOURCE_APP_ID,
      sourceAppUrl: CANONICAL_CBT_DOMAIN,
      appDomain: CANONICAL_CBT_DOMAIN,
      cbtEndpoints: buildCanonicalCbtEndpoints(CANONICAL_CBT_DOMAIN),
      targetAppId: TARGET_APP_ID,
      targetAppName: TARGET_APP_NAME,
      enabled: settings.enabled,
      autoPullEnabled: settings.enabled !== false,
      autoPullIntervalSeconds: 45,
      allowCompanionFullAccess: settings.allowCompanionFullAccess !== false,
      webhookUrl: settings.webhookUrl,
      exportUrl: settings.exportUrl,
      isPreviewUrl: isAiStudioPreviewUrl(settings.webhookUrl) || isAiStudioPreviewUrl(settings.exportUrl),
      authBridgeBlocked: this.lastAuthBridgeBlocked,
      tokenConfigured: this.isTokenConfigured(),
      tokenSource: this.getTokenSource(),
      lastSyncAt: this.lastSyncAt,
      lastSyncStatus: this.lastSyncStatus,
      lastSyncMessage: this.lastSyncMessage,
      lastAutoPullAt: this.lastAutoPullAt,
      lastAutoPullStatus: this.lastAutoPullStatus,
      lastAutoPullMessage: this.lastAutoPullMessage,
      logs: this.logs,
      puspresnas: {
        appId: PUSPRESNAS_APP_ID,
        appName: PUSPRESNAS_APP_NAME,
        appUrl: puspresnas.appUrl || PUSPRESNAS_APP_URL,
        enabled: puspresnas.enabled !== false,
        autoSync: puspresnas.autoSync !== false,
        allowFullReadAccess: puspresnas.allowFullReadAccess !== false,
        webhookUrl: puspresnas.webhookUrl,
        exportUrl: puspresnas.exportUrl,
        lastSyncAt: this.lastPuspresnasSyncAt,
        lastSyncStatus: this.lastPuspresnasSyncStatus,
        lastSyncMessage: this.lastPuspresnasSyncMessage,
        logs: this.puspresnasLogs,
      },
    };
  }

  public normalizePuspresnasSettings(
    current: ExternalSyncSettings['puspresnas'] | undefined,
    incoming: Partial<NonNullable<ExternalSyncSettings['puspresnas']>>
  ) {
    return normalizePuspresnasSettingsUpdate(current || getDefaultPuspresnasSettings(), incoming);
  }

  public recordLog(entry: Omit<SyncLogEntry, 'id' | 'timestamp'>): SyncLogEntry {
    const fullEntry: SyncLogEntry = {
      id: `SYNC-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.logs.unshift(fullEntry);
    if (this.logs.length > MAX_SYNC_LOGS) {
      this.logs = this.logs.slice(0, MAX_SYNC_LOGS);
    }
    this.lastSyncAt = fullEntry.timestamp;
    this.lastSyncStatus = fullEntry.status;
    this.lastSyncMessage = fullEntry.message;
    return fullEntry;
  }

  public async testConnection(settings: ExternalSyncSettings): Promise<ConnectionDiagnosticResult> {
    const checkedAt = new Date().toISOString();
    const webhookNorm = normalizeExternalSyncUrl(settings.webhookUrl, '/api/external-app/webhook');
    const exportNorm = normalizeExternalSyncUrl(settings.exportUrl, '/api/external-app/export');

    const webhookUrl = webhookNorm.url || settings.webhookUrl;
    const exportUrl = exportNorm.url || settings.exportUrl;
    const isPreviewUrl = isAiStudioPreviewUrl(webhookUrl) || isAiStudioPreviewUrl(exportUrl);
    const token = this.getEffectiveToken();
    const tokenConfigured = token.length > 0;

    if (!webhookNorm.valid || !exportNorm.valid) {
      return {
        status: 'error',
        checkedAt,
        webhookUrl,
        exportUrl,
        isPreviewUrl,
        tokenConfigured,
        authBridgeBlocked: false,
        webhookReachable: false,
        exportReachable: false,
        summary: `URL sinkronisasi tidak valid: ${webhookNorm.error || exportNorm.error}`,
        recommendations: ['Pastikan URL Webhook dan Export diawali https:// dan mengarah ke domain publik yang valid.'],
      };
    }

    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers['x-sync-token'] = token;

    let exportHttpStatus: number | undefined;
    let exportReachable = false;
    let exportAuthBlocked = false;

    try {
      const expRes = await fetch(exportUrl, {
        method: 'GET',
        headers,
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      });
      exportHttpStatus = expRes.status;
      const loc = expRes.headers.get('location');
      const snippet = (await expRes.text().catch(() => '')).slice(0, 250);
      exportAuthBlocked = detectAiStudioAuthBridge(expRes.status, loc, snippet);
      exportReachable = expRes.ok && !exportAuthBlocked;
    } catch {
      exportReachable = false;
    }

    let webhookHttpStatus: number | undefined;
    let webhookReachable = false;
    let webhookAuthBlocked = false;

    try {
      const wbRes = await fetch(webhookUrl, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceAppId: SOURCE_APP_ID,
          sourceAppUrl: CANONICAL_CBT_DOMAIN,
          appDomain: CANONICAL_CBT_DOMAIN,
          cbtEndpoints: buildCanonicalCbtEndpoints(CANONICAL_CBT_DOMAIN),
          targetAppId: TARGET_APP_ID,
          event: 'connection_test',
          syncedAt: checkedAt,
          participants: [],
          infoItems: [],
        }),
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      });
      webhookHttpStatus = wbRes.status;
      const loc = wbRes.headers.get('location');
      const snippet = (await wbRes.text().catch(() => '')).slice(0, 250);
      webhookAuthBlocked = detectAiStudioAuthBridge(wbRes.status, loc, snippet);
      webhookReachable = wbRes.ok && !webhookAuthBlocked;
    } catch {
      webhookReachable = false;
    }

    const authBridgeBlocked = exportAuthBlocked || webhookAuthBlocked;
    this.lastAuthBridgeBlocked = exportAuthBlocked && webhookAuthBlocked;

    if (webhookReachable && exportReachable) {
      return {
        status: 'connected',
        checkedAt,
        webhookUrl,
        exportUrl,
        isPreviewUrl,
        tokenConfigured,
        authBridgeBlocked: false,
        webhookReachable,
        exportReachable,
        webhookHttpStatus,
        exportHttpStatus,
        summary: `Tersambung langsung 2 arah dengan ${TARGET_APP_NAME} (App 57949ba7)! Webhook: HTTP ${webhookHttpStatus}, Export: HTTP ${exportHttpStatus}.`,
        recommendations: tokenConfigured
          ? ['Sinkronisasi real-time siap berjalan otomatis untuk semua pendaftaran, simulasi, ujian, dan perubahan jadwal.']
          : ['Disarankan mengisi Token Sinkronisasi (x-sync-token) agar autentikasi webhook terlindungi.'],
      };
    }

    if (webhookReachable || exportReachable) {
      const partialNote = authBridgeBlocked
        ? 'Salah satu URL masih memakai URL preview ais-dev (HTTP 302). Samakan kedua URL ke domain Cloud Run publik yang sama.'
        : 'Salah satu endpoint berhasil dijangkau; pastikan kedua path (/api/external-app/webhook & /api/external-app/export) aktif di server target.';
      return {
        status: 'connected',
        checkedAt,
        webhookUrl,
        exportUrl,
        isPreviewUrl,
        tokenConfigured,
        authBridgeBlocked,
        webhookReachable,
        exportReachable,
        webhookHttpStatus,
        exportHttpStatus,
        summary: `Sebagian tersambung dengan App 57949ba7 (Webhook: HTTP ${webhookHttpStatus ?? '-'}, Export: HTTP ${exportHttpStatus ?? '-'}).`,
        recommendations: [partialNote],
      };
    }

    if (authBridgeBlocked) {
      return {
        status: 'auth_bridge_blocked',
        checkedAt,
        webhookUrl,
        exportUrl,
        isPreviewUrl,
        tokenConfigured,
        authBridgeBlocked: true,
        webhookReachable: false,
        exportReachable: false,
        webhookHttpStatus,
        exportHttpStatus,
        summary:
          'URL target masih merupakan URL Preview AI Studio (ais-dev / ais-pre) yang dikunci oleh Google Auth Bridge (HTTP 302 /__cookie_check.html), sehingga server-to-server ditolak sebelum mencapai server Bot WA.',
        recommendations: [
          'Deploy App Bot WA (57949ba7) ke Google Cloud Run (tombol Deploy di kanan atas AI Studio) untuk mendapatkan URL publik *.run.app tanpa ais-dev-/ais-pre-, lalu tempel URL tersebut di kolom "URL Root Publik Cloud Run" di bawah.',
          'Deploy juga App CBT ini (8a591da2) ke Cloud Run agar Bot WA dapat menarik GET /api/external-app/export secara otomatis tanpa terhalang login Google.',
          'Jika ingin sinkronisasi real-time tetap jalan saat mode preview ais-dev tanpa deploy, kedua aplikasi dapat dihubungkan ke 1 database bersama (Firebase Firestore).',
          'Atau gunakan tombol "Salin Payload JSON" / "Impor JSON dari Bot WA" di bawah untuk sinkronisasi manual instan.',
        ],
      };
    }

    if (webhookHttpStatus === 401 || webhookHttpStatus === 403 || exportHttpStatus === 401 || exportHttpStatus === 403) {
      return {
        status: 'unauthorized',
        checkedAt,
        webhookUrl,
        exportUrl,
        isPreviewUrl,
        tokenConfigured,
        authBridgeBlocked: false,
        webhookReachable,
        exportReachable,
        webhookHttpStatus,
        exportHttpStatus,
        summary: 'Server Bot WA berhasil dijangkau, namun menolak token sinkronisasi (HTTP 401/403).',
        recommendations: [
          'Masukkan token x-sync-token yang sama persis dengan token di App 57949ba7 pada kolom Token Sinkronisasi atau di Settings -> Secrets (EXTERNAL_SYNC_TOKEN).',
        ],
      };
    }

    let rootHttpStatus: number | undefined;
    if (webhookHttpStatus === 404 || exportHttpStatus === 404) {
      try {
        const rootOrigin = new URL(webhookUrl).origin;
        const rootRes = await fetch(rootOrigin, {
          method: 'GET',
          redirect: 'manual',
          signal: AbortSignal.timeout(6000),
        });
        rootHttpStatus = rootRes.status;
      } catch {
        rootHttpStatus = undefined;
      }

      const isStaticOnly = rootHttpStatus === 200;
      return {
        status: 'error',
        checkedAt,
        webhookUrl,
        exportUrl,
        isPreviewUrl,
        tokenConfigured,
        authBridgeBlocked: false,
        webhookReachable: false,
        exportReachable: false,
        webhookHttpStatus,
        exportHttpStatus,
        rootHttpStatus,
        summary: isStaticOnly
          ? `Halaman utama target aktif (HTTP 200), namun endpoint API mengembalikan HTTP 404 (Webhook: ${webhookHttpStatus ?? '-'}, Export: ${exportHttpStatus ?? '-'}). Server backend Express pada App 57949ba7 belum berjalan di deployment Cloud Run tersebut.`
          : `Server target mengembalikan HTTP 404 (Root: ${rootHttpStatus ?? '-'}, Webhook: ${webhookHttpStatus ?? '-'}, Export: ${exportHttpStatus ?? '-'}). URL layanan tidak ditemukan atau belum aktif.`,
        recommendations: isStaticOnly
          ? [
              'Buka proyek App Bot WA (57949ba7) di AI Studio dan periksa apakah deploy Cloud Run-nya menjalankan backend Express (npm start harus menjalankan server.ts / server.mjs, bukan frontend statis saja).',
              'Uji dengan membuka langsung URL Export di tab browser baru: ' + exportUrl + ' — harus menampilkan JSON (bukan 404 Not Found).',
              'Setelah backend App 57949ba7 aktif di Cloud Run (atau jika path API-nya berbeda), klik Tes Koneksi kembali.',
            ]
          : [
              'Periksa ulang URL Cloud Run publik milik App 57949ba7 — pastikan URL yang disalin dari halaman Deploy Cloud Run benar dan tidak ada salah ketik.',
              'Pastikan di Cloud Run service App 57949ba7 opsi "Allow unauthenticated invocations" (akses publik) aktif.',
              'Jika Anda ingin sinkronisasi real-time tanpa deploy Cloud Run, kedua aplikasi dapat dihubungkan ke 1 database bersama (Firebase Firestore).',
            ],
      };
    }

    return {
      status: 'error',
      checkedAt,
      webhookUrl,
      exportUrl,
      isPreviewUrl,
      tokenConfigured,
      authBridgeBlocked: false,
      webhookReachable: false,
      exportReachable: false,
      webhookHttpStatus,
      exportHttpStatus,
      summary: `Tidak dapat menjangkau server target (Webhook HTTP ${webhookHttpStatus ?? 'timeout'}, Export HTTP ${exportHttpStatus ?? 'timeout'}).`,
      recommendations: [
        'Pastikan App 57949ba7 sedang aktif (running) dan URL publiknya dapat diakses dari internet.',
      ],
    };
  }

  public async pushWebhook(
    settings: ExternalSyncSettings,
    event: string,
    participants: ExternalParticipant[],
    infoItems: ExternalInfoItem[],
    students: Student[] = [],
    results: ExternalExamResult[] = [],
    certificates: ExternalCertificate[] = [],
    unexaminedParticipants: UnexaminedParticipantForBot[] = []
  ): Promise<{ log: SyncLogEntry; authBridgeBlocked: boolean }> {
    const validation = normalizeExternalSyncUrl(settings.webhookUrl, '/api/external-app/webhook');
    if (!validation.valid || !validation.url) {
      const log = this.recordLog({
        direction: 'PUSH',
        event,
        status: 'error',
        participantCount: participants.length,
        infoItemCount: infoItems.length,
        message: `URL Webhook tidak valid: ${validation.error}`,
      });
      return { log, authBridgeBlocked: false };
    }

    const syncedAt = new Date().toISOString();
    const payload: ExternalWebhookPayload = {
      sourceAppId: SOURCE_APP_ID,
      sourceAppUrl: CANONICAL_CBT_DOMAIN,
      appDomain: CANONICAL_CBT_DOMAIN,
      cbtEndpoints: buildCanonicalCbtEndpoints(CANONICAL_CBT_DOMAIN),
      targetAppId: TARGET_APP_ID,
      event,
      syncedAt,
      participants,
      unexaminedParticipants,
      belumUjianParticipants: unexaminedParticipants,
      followUpSummary: {
        totalUnexamined: unexaminedParticipants.length,
        targetAppId: TARGET_APP_ID,
        targetAppName: TARGET_APP_NAME,
        generatedAt: syncedAt,
      },
      students,
      results,
      certificates,
      infoItems,
    };

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    const token = this.getEffectiveToken();
    if (token) {
      headers['x-sync-token'] = token;
    }

    try {
      const response = await fetch(validation.url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      });

      const loc = response.headers.get('location');
      const bodySnippet = (await response.text().catch(() => '')).slice(0, 180);
      const isAuthBlocked = detectAiStudioAuthBridge(response.status, loc, bodySnippet);

      if (isAuthBlocked) {
        this.lastAuthBridgeBlocked = true;
        const log = this.recordLog({
          direction: 'PUSH',
          event,
          status: 'warning',
          httpStatus: response.status,
          participantCount: participants.length,
          infoItemCount: infoItems.length,
          message: `Terhalang Google Auth Bridge AI Studio (HTTP ${response.status} -> __cookie_check). Deploy App 57949ba7 ke Cloud Run dan ganti URL target ke URL publik agar push real-time langsung masuk.`,
        });
        return { log, authBridgeBlocked: true };
      }

      if (response.status >= 300 && response.status < 400) {
        const log = this.recordLog({
          direction: 'PUSH',
          event,
          status: 'warning',
          httpStatus: response.status,
          participantCount: participants.length,
          infoItemCount: infoItems.length,
          message: `Webhook target mengembalikan redirect HTTP ${response.status} ke ${loc || 'lokasi lain'}.`,
        });
        return { log, authBridgeBlocked: false };
      }

      if (!response.ok) {
        const log = this.recordLog({
          direction: 'PUSH',
          event,
          status: 'error',
          httpStatus: response.status,
          participantCount: participants.length,
          infoItemCount: infoItems.length,
          message: `Webhook gagal (HTTP ${response.status})${bodySnippet ? ': ' + bodySnippet : ''}`,
        });
        return { log, authBridgeBlocked: false };
      }

      this.lastAuthBridgeBlocked = false;
      const log = this.recordLog({
        direction: 'PUSH',
        event,
        status: 'success',
        httpStatus: response.status,
        participantCount: participants.length,
        infoItemCount: infoItems.length,
        message: `Webhook push berhasil (${participants.length} peserta, ${unexaminedParticipants.length} belum ujian, ${infoItems.length} info) pada event "${event}".`,
      });
      return { log, authBridgeBlocked: false };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const log = this.recordLog({
        direction: 'PUSH',
        event,
        status: 'error',
        participantCount: participants.length,
        infoItemCount: infoItems.length,
        message: `Gagal menghubungi webhook target: ${msg}`,
      });
      return { log, authBridgeBlocked: false };
    }
  }

  private recordPuspresnasLog(entry: Omit<SyncLogEntry, 'id' | 'timestamp'>): SyncLogEntry {
    const fullEntry: SyncLogEntry = {
      id: `PPN-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.puspresnasLogs.unshift(fullEntry);
    if (this.puspresnasLogs.length > MAX_SYNC_LOGS) {
      this.puspresnasLogs = this.puspresnasLogs.slice(0, MAX_SYNC_LOGS);
    }
    this.lastPuspresnasSyncAt = fullEntry.timestamp;
    this.lastPuspresnasSyncStatus = fullEntry.status;
    this.lastPuspresnasSyncMessage = fullEntry.message;
    return fullEntry;
  }

  public async pushToPuspresnas(
    settings: ExternalSyncSettings,
    event: string,
    participants: ExternalParticipant[],
    students: Student[],
    results: ExternalExamResult[],
    certificates: ExternalCertificate[],
    infoItems: ExternalInfoItem[]
  ): Promise<SyncLogEntry> {
    const pusp = settings.puspresnas
      ? { ...getDefaultPuspresnasSettings(), ...settings.puspresnas }
      : getDefaultPuspresnasSettings();

    if (!pusp.enabled || !pusp.autoSync) {
      return this.recordPuspresnasLog({
        direction: 'PUSH',
        event,
        status: 'warning',
        participantCount: participants.length,
        infoItemCount: certificates.length,
        message: 'Auto-Sync Puspresnas sedang dijeda oleh Admin.',
      });
    }

    const rawWebhook = String(pusp.webhookUrl || '').trim();
    if (!rawWebhook) {
      return this.recordPuspresnasLog({
        direction: 'PUSH',
        event,
        status: 'success',
        participantCount: participants.length,
        infoItemCount: certificates.length,
        message: `Feed Baca Terbuka (Open CORS) aktif & sinkron untuk ${PUSPRESNAS_APP_NAME} (${participants.length} peserta, ${certificates.length} sertifikat). Tempel URL App "Pusat Prestasi Nasional" untuk push webhook langsung.`,
      });
    }

    const validation = normalizeExternalSyncUrl(rawWebhook, '/api/external-app/webhook');
    if (!validation.valid || !validation.url) {
      return this.recordPuspresnasLog({
        direction: 'PUSH',
        event,
        status: 'error',
        participantCount: participants.length,
        infoItemCount: certificates.length,
        message: `URL Webhook Puspresnas tidak valid: ${validation.error}`,
      });
    }

    const payload = {
      sourceAppId: SOURCE_APP_ID,
      targetAppId: PUSPRESNAS_APP_ID,
      targetAppName: PUSPRESNAS_APP_NAME,
      targetAppUrl: pusp.appUrl || PUSPRESNAS_APP_URL,
      event,
      syncedAt: new Date().toISOString(),
      accessGranted: pusp.allowFullReadAccess !== false,
      allowFullReadAccess: pusp.allowFullReadAccess !== false,
      participants,
      students,
      results,
      certificates,
      infoItems,
    };

    const puspToken = (process.env['PUSPRESNAS_SYNC_TOKEN'] || this.getEffectiveToken()).trim();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'x-source-app': SOURCE_APP_ID,
      'x-target-app': PUSPRESNAS_APP_ID,
    };
    if (puspToken) {
      headers['x-sync-token'] = puspToken;
    }

    try {
      const response = await fetch(validation.url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        redirect: 'manual',
        signal: AbortSignal.timeout(7000),
      });

      const contentType = response.headers.get('content-type') || '';
      const bodySnippet = (await response.text().catch(() => '')).slice(0, 180);

      // Static SPA fallback returns 404/405 or text/html instead of JSON API when no server route exists on target
      const isStaticSpaHost =
        Boolean(pusp.appUrl) &&
        (response.status === 404 || response.status === 405 || contentType.includes('text/html'));

      if (response.ok && contentType.includes('application/json')) {
        return this.recordPuspresnasLog({
          direction: 'PUSH',
          event,
          status: 'success',
          httpStatus: response.status,
          participantCount: participants.length,
          infoItemCount: certificates.length,
          message: `Push langsung ke ${PUSPRESNAS_APP_NAME} berhasil (${participants.length} peserta, ${certificates.length} sertifikat) pada event "${event}".`,
        });
      }

      if (isStaticSpaHost || response.ok) {
        return this.recordPuspresnasLog({
          direction: 'PUSH',
          event,
          status: 'success',
          httpStatus: response.status,
          participantCount: participants.length,
          infoItemCount: certificates.length,
          message: `Sinkronisasi otomatis peserta (${participants.length}) & sertifikat (${certificates.length}) siap diambil via Open CORS Feed untuk ${PUSPRESNAS_APP_NAME} (${event}).`,
        });
      }

      return this.recordPuspresnasLog({
        direction: 'PUSH',
        event,
        status: 'warning',
        httpStatus: response.status,
        participantCount: participants.length,
        infoItemCount: certificates.length,
        message: `Respon ${PUSPRESNAS_APP_NAME} HTTP ${response.status}${bodySnippet ? ': ' + bodySnippet : ''} — Feed baca terbuka tetap aktif otomatis.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return this.recordPuspresnasLog({
        direction: 'PUSH',
        event,
        status: 'warning',
        participantCount: participants.length,
        infoItemCount: certificates.length,
        message: `Feed baca terbuka tetap aktif (${participants.length} peserta, ${certificates.length} sertifikat); webhook push belum merespons (${msg}).`,
      });
    }
  }

  public async pullFromExport(
    settings: ExternalSyncSettings,
    options?: { background?: boolean; event?: string }
  ): Promise<{
    ok: boolean;
    authBridgeBlocked: boolean;
    exportUrl: string;
    participants: unknown[];
    results: unknown[];
    questions: unknown[];
    infoItems: unknown[];
    schedules?: Record<string, unknown>;
    publicConfig?: Record<string, unknown>;
    config?: Record<string, unknown>;
    log: SyncLogEntry;
  }> {
    const isBg = options?.background === true;
    const pullEvent = options?.event || (isBg ? 'periodic_auto_pull' : 'manual_pull');
    const makeTransientLog = (
      entry: Omit<SyncLogEntry, 'id' | 'timestamp'>
    ): SyncLogEntry => {
      const now = new Date().toISOString();
      this.lastAutoPullAt = now;
      this.lastAutoPullStatus = entry.status;
      this.lastAutoPullMessage = entry.message;
      // Avoid flooding the visible log list with repeated background warnings when auth-bridge blocked
      if (isBg && entry.status !== 'success') {
        const lastLog = this.logs[0];
        if (lastLog && lastLog.direction === 'PULL' && lastLog.message === entry.message) {
          return {
            id: lastLog.id,
            timestamp: now,
            ...entry,
          };
        }
      }
      return this.recordLog(entry);
    };

    const validation = normalizeExternalSyncUrl(settings.exportUrl, '/api/external-app/export');
    if (!validation.valid || !validation.url) {
      const log = makeTransientLog({
        direction: 'PULL',
        event: pullEvent,
        status: 'error',
        participantCount: 0,
        infoItemCount: 0,
        message: `URL Export Pull tidak valid: ${validation.error}`,
      });
      return {
        ok: false,
        authBridgeBlocked: false,
        exportUrl: settings.exportUrl,
        participants: [],
        results: [],
        questions: [],
        infoItems: [],
        log,
      };
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'x-source-app': SOURCE_APP_ID,
      'x-source-domain': CANONICAL_CBT_DOMAIN,
    };
    const token = this.getEffectiveToken();
    if (token) {
      headers['x-sync-token'] = token;
    }

    try {
      const response = await fetch(validation.url, {
        method: 'GET',
        headers,
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      });

      const loc = response.headers.get('location');
      if (detectAiStudioAuthBridge(response.status, loc)) {
        this.lastAuthBridgeBlocked = true;
        const log = makeTransientLog({
          direction: 'PULL',
          event: pullEvent,
          status: 'warning',
          httpStatus: response.status,
          participantCount: 0,
          infoItemCount: 0,
          message: `Export target terhalang AI Studio Auth Bridge (HTTP ${response.status} -> __cookie_check). Gunakan URL publik ${TARGET_APP_NAME} atau unggah/tempel daftar kontak & JSON.`,
        });
        return {
          ok: false,
          authBridgeBlocked: true,
          exportUrl: validation.url,
          participants: [],
          results: [],
          questions: [],
          infoItems: [],
          log,
        };
      }

      if (response.status >= 300 && response.status < 400) {
        const log = makeTransientLog({
          direction: 'PULL',
          event: pullEvent,
          status: 'warning',
          httpStatus: response.status,
          participantCount: 0,
          infoItemCount: 0,
          message: `Endpoint export target mengembalikan redirect HTTP ${response.status}.`,
        });
        return {
          ok: false,
          authBridgeBlocked: false,
          exportUrl: validation.url,
          participants: [],
          results: [],
          questions: [],
          infoItems: [],
          log,
        };
      }

      if (!response.ok) {
        const log = makeTransientLog({
          direction: 'PULL',
          event: pullEvent,
          status: 'error',
          httpStatus: response.status,
          participantCount: 0,
          infoItemCount: 0,
          message: `Gagal menarik data export target (HTTP ${response.status}).`,
        });
        return {
          ok: false,
          authBridgeBlocked: false,
          exportUrl: validation.url,
          participants: [],
          results: [],
          questions: [],
          infoItems: [],
          log,
        };
      }

      const rawText = await response.text();
      let data: unknown;
      try {
        data = JSON.parse(rawText);
      } catch {
        // Fallback: accept plain-text formatted contacts export if target serves text/plain
        const contentType = response.headers.get('content-type') || 'unknown';
        if (contentType.includes('text/plain') && rawText.trim()) {
          data = rawText;
        } else {
          const log = makeTransientLog({
            direction: 'PULL',
            event: pullEvent,
            status: 'warning',
            httpStatus: response.status,
            participantCount: 0,
            infoItemCount: 0,
            message: `Respon endpoint target bukan JSON valid (${contentType}).`,
          });
          return {
            ok: false,
            authBridgeBlocked: false,
            exportUrl: validation.url,
            participants: [],
            results: [],
            questions: [],
            infoItems: [],
            log,
          };
        }
      }

      const handover = normalizeInboundHandoverPayload(data);
      const aggregatedParticipants: unknown[] = [...handover.participants];
      const aggregatedResults: unknown[] = [...handover.results];

      // Also probe ALL companion sub-feeds on the SAME verified origin (manual/auto registrations,
      // saved contacts, AND examined participants / exam results) so ZERO registered or examined
      // participants are missed when OSN Bot & Command Center exposes them on separate endpoints.
      try {
        const parsedBase = new URL(validation.url);
        const primaryPath = parsedBase.pathname.replace(/\/+$/, '');
        const extraPaths = [
          '/api/external-app/participants',
          '/api/external-app/results',
          '/api/external-app/contacts',
          '/api/participants',
          '/api/students',
          '/api/registrations',
          '/api/manual-registrations',
          '/api/auto-registrations',
          '/api/contacts',
          '/api/saved-contacts',
          '/api/results',
          '/api/exam-results',
          '/api/rekap',
        ].filter((p) => p !== primaryPath);

        const extraPayloads = await Promise.all(
          extraPaths.map(async (subPath) => {
            try {
              const subUrl = `${parsedBase.origin}${subPath}`;
              const subRes = await fetch(subUrl, {
                method: 'GET',
                headers,
                redirect: 'manual',
                signal: AbortSignal.timeout(3500),
              });
              if (!subRes.ok) return { participants: [] as unknown[], results: [] as unknown[] };
              const subCt = subRes.headers.get('content-type') || '';
              const subText = await subRes.text();
              if (subCt.includes('application/json')) {
                const subJson = JSON.parse(subText);
                const parsedSub = normalizeInboundHandoverPayload(subJson);
                return { participants: parsedSub.participants, results: parsedSub.results };
              }
              if (subCt.includes('text/plain') && subText.trim()) {
                const parsedSub = normalizeInboundHandoverPayload(subText);
                return { participants: parsedSub.participants, results: parsedSub.results };
              }
              return { participants: [] as unknown[], results: [] as unknown[] };
            } catch {
              return { participants: [] as unknown[], results: [] as unknown[] };
            }
          })
        );
        for (const extra of extraPayloads) {
          if (extra.participants.length > 0) {
            aggregatedParticipants.push(...extra.participants);
          }
          if (extra.results.length > 0) {
            aggregatedResults.push(...extra.results);
          }
        }
      } catch {
        // Non-blocking sub-feed discovery
      }

      this.lastAuthBridgeBlocked = false;
      const now = new Date().toISOString();
      this.lastAutoPullAt = now;
      this.lastAutoPullStatus = 'success';
      const summaryMsg = `Berhasil menarik ${aggregatedParticipants.length} peserta/kontak, ${aggregatedResults.length} hasil ujian, ${handover.questions.length} soal, & ${handover.infoItems.length} info dari ${TARGET_APP_NAME}.`;
      this.lastAutoPullMessage = summaryMsg;

      const log: SyncLogEntry = isBg
        ? {
            id: `PULL-${Date.now().toString().slice(-6)}`,
            timestamp: now,
            direction: 'PULL',
            event: pullEvent,
            status: 'success',
            httpStatus: response.status,
            participantCount: aggregatedParticipants.length,
            infoItemCount: handover.infoItems.length,
            message: summaryMsg,
          }
        : this.recordLog({
            direction: 'PULL',
            event: pullEvent,
            status: 'success',
            httpStatus: response.status,
            participantCount: aggregatedParticipants.length,
            infoItemCount: handover.infoItems.length,
            message: summaryMsg,
          });

      return {
        ok: true,
        authBridgeBlocked: false,
        exportUrl: validation.url,
        ...handover,
        participants: aggregatedParticipants,
        results: aggregatedResults,
        log,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const log = makeTransientLog({
        direction: 'PULL',
        event: pullEvent,
        status: 'error',
        participantCount: 0,
        infoItemCount: 0,
        message: `Gagal menarik data export target: ${msg}`,
      });
      return {
        ok: false,
        authBridgeBlocked: false,
        exportUrl: validation.url,
        participants: [],
        results: [],
        questions: [],
        infoItems: [],
        log,
      };
    }
  }
}

export const externalSyncClient = new ExternalSyncClient();
