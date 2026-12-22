import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface Question {
  idSoal: string;
  nomorSoal: number;
  jenisUjian: string;
  mataPelajaran: string;
  kategoriKelas: string;
  jenisSoal: string;
  teksStimulus: string;
  gambarStimulusUrl: string;
  teksSoal: string;
  gambarSoalUrl: string;
  pilihanA: string;
  pilihanB: string;
  pilihanC: string;
  pilihanD: string;
  kunciJawaban?: string;
  pembahasan?: string;
  bobot: number;
}

export interface ClosingBonusItem {
  id: string;
  title: string;
  badge: string;
  description: string;
  url: string;
}

export interface Student {
  idSiswa: string;
  timestampDaftar: string;
  registeredAt?: string;
  waktuDaftar?: string;
  emailWali: string;
  namaWali: string;
  noWa: string;
  namaAnak: string;
  namaSekolah: string;
  alamat: string;
  kota: string;
  kategoriKelas: string;
  pilihanMapel: string;
  tokenAkses: string;
  kuotaTerpakai: number;
  batasKuota: number;
  kuotaPerMapel?: Record<string, number>;
  statusTiketFinal: 'AKTIF_LUNAS' | 'TERKUNCI';
  tiketFinalPerMapel?: Record<string, 'AKTIF_LUNAS' | 'TERKUNCI'>;
  nisn?: string;
  rowIndex?: number;
  jenisUjian?: string;
  mataPelajaran?: string;
  durasiMenit?: number;
  antiCheatEnabled?: boolean;
  predikatJuara?: string;
  predikatJuaraAdmin?: string;
  isFictitious?: boolean;
  closingBonuses?: ClosingBonusItem[];
  sumberDaftar?: 'CBT_PORTAL' | 'MANUAL' | 'OTOMATIS' | 'KONTAK_TERSIMPAN';
  catatanKontak?: string;
}

export interface ExamResult {
  idHasil: string;
  rowIndex: number;
  timestamp: string;
  tokenAkses: string;
  namaAnak: string;
  namaSekolah: string;
  kota: string;
  kategoriKelas: string;
  jenisUjian: string;
  mataPelajaran: string;
  nilaiAkhir: number;
  totalBenar: number;
  totalSalah: number;
  waktuDetik: number;
  pelanggaranTab: number;
  namaWali?: string;
  noWa?: string;
  nisn?: string;
  statusTiketFinal?: string;
  predikatJuara?: string;
  predikatJuaraAdmin?: string;
  isFictitious?: boolean;
}

export interface EditableResultPayload {
  rowIndex?: number;
  idHasil?: string;
  namaAnak?: string;
  namaSekolah?: string;
  kota?: string;
  kategoriKelas?: string;
  jenisUjian?: string;
  mataPelajaran?: string;
  nilaiAkhir?: number;
  totalBenar?: number;
  totalSalah?: number;
  waktuDetik?: number;
  pelanggaranTab?: number;
  predikatJuara?: string;
  predikatJuaraAdmin?: string;
  statusTiketFinal?: 'AKTIF_LUNAS' | 'TERKUNCI' | string;
}

export interface PublicWinnerRow {
  namaAnak: string;
  namaSekolah: string;
  kategoriKelas: string;
  mataPelajaran: string;
  jenisUjian: string;
  nilaiAkhir: number;
  isLolos: boolean;
  statusLolos: string;
}

export interface SystemConfig {
  ANTI_CHEAT_ENABLED: string;
  AUTO_LOLOS_BAWAH_STANDAR?: string;
  JADWAL_PENYISIHAN_MULAI: string;
  JADWAL_PENYISIHAN_SELESAI: string;
  JADWAL_FINAL_MULAI: string;
  JADWAL_FINAL_SELESAI: string;
  DURASI_UJIAN_MENIT: string;
  BATAS_KUOTA_UJIAN: string;
  REKENING_PEMBAYARAN: string;
  WA_ADMIN_FINAL: string;
  GEMINI_API_KEY: string;
  META_PIXEL_ID: string;
  META_PIXEL_ENABLED: string;
  CUSTOM_HTML_META: string;
  CERT_BG_SIMULASI: string;
  CERT_BG_PENYISIHAN: string;
  CERT_BG_FINAL: string;
}

@Injectable({
  providedIn: 'root'
})
export class CbtService {
  private http = inject(HttpClient);
  private adminSessionToken = '';

  setAdminSessionToken(token: string) {
    this.adminSessionToken = String(token || '').trim();
  }

  clearAdminSessionToken() {
    this.adminSessionToken = '';
  }

  hasAdminSessionToken(): boolean {
    return this.adminSessionToken.length > 0;
  }

  private getAdminRequestOptions(extraHeaders?: Record<string, string>) {
    const headerMap: Record<string, string> = {
      'X-Requested-With': 'XMLHttpRequest',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      Pragma: 'no-cache',
      ...(extraHeaders || {}),
    };
    if (this.adminSessionToken) {
      headerMap['Authorization'] = `Bearer ${this.adminSessionToken}`;
    }
    return {
      headers: new HttpHeaders(headerMap),
      withCredentials: true,
    };
  }

  private getNoCacheHeaders() {
    return new HttpHeaders({
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      Pragma: 'no-cache',
    });
  }

  getPublicConfig(): Observable<any> {
    return this.http.get(`/api/config/public?_t=${Date.now()}`, {
      headers: this.getNoCacheHeaders(),
    });
  }

  getPublicWinners(): Observable<{
    status: string;
    syncRevision?: number;
    cacheEpoch?: number;
    updatedAt?: string;
    total: number;
    winners: PublicWinnerRow[];
  }> {
    return this.http.get<any>(`/api/public/winners?_t=${Date.now()}`, {
      headers: this.getNoCacheHeaders(),
    });
  }

  getSyncState(): Observable<{
    status: string;
    revision: number;
    cacheEpoch: number;
    updatedAt: string;
    lastMutationReason: string;
    wipedAt: string | null;
    totalStudents: number;
    totalResults: number;
    totalQuestions: number;
  }> {
    return this.http.get<any>(`/api/sync/state?_t=${Date.now()}`, {
      headers: this.getNoCacheHeaders(),
    });
  }

  saveConfig(config: Partial<SystemConfig>): Observable<any> {
    return this.http.post('/api/config', config, this.getAdminRequestOptions());
  }

  verifyStudentLogin(data: {
    nama: string;
    noWa: string;
    jenisUjian: string;
    mataPelajaran: string;
    kategoriKelas: string;
  }): Observable<any> {
    return this.http.post('/api/students/login', data);
  }

  registerBatch(data: { wali: any; anakList: any[] }): Observable<any> {
    return this.http.post('/api/students/register-batch', data);
  }

  getQuestionsForStudent(payload: {
    token: string;
    jenisUjian: string;
    mataPelajaran: string;
    kategoriKelas?: string;
    sessionQuestionIds?: string[];
  }): Observable<any> {
    return this.http.post('/api/students/get-questions', payload);
  }

  submitExam(payload: {
    student: any;
    answers: Record<string, any>;
    waktuPengerjaanDetik: number;
    pelanggaranTab: number;
    questionIds?: string[];
    clientSubmissionId?: string;
  }): Observable<any> {
    return this.http.post('/api/students/submit-exam', payload);
  }

  verifyAdminLogin(credentials: { username: string; password: string }): Observable<any> {
    return this.http.post('/api/admin/login', credentials, {
      headers: new HttpHeaders({ 'X-Requested-With': 'XMLHttpRequest' }),
      withCredentials: true,
    });
  }

  checkAdminSession(): Observable<any> {
    return this.http.get(`/api/admin/session?_t=${Date.now()}`, this.getAdminRequestOptions());
  }

  logoutAdmin(): Observable<any> {
    return this.http.post('/api/admin/logout', {}, this.getAdminRequestOptions());
  }

  purgeParticipantsAndCache(): Observable<any> {
    return this.http.post('/api/admin/purge-participants', {}, this.getAdminRequestOptions());
  }

  getAdminData(): Observable<any> {
    return this.http.get(`/api/admin/data?_t=${Date.now()}`, this.getAdminRequestOptions());
  }

  updateSingleResult(data: EditableResultPayload): Observable<any> {
    return this.http.post('/api/admin/results/update', data, this.getAdminRequestOptions());
  }

  autoPassBelowStandardResults(): Observable<any> {
    return this.http.post('/api/admin/results/auto-lolos', {}, this.getAdminRequestOptions());
  }

  checkStudentFinalStatus(payload: {
    idSiswa?: string;
    token?: string;
    tokenAkses?: string;
    nama?: string;
    noWa?: string;
  }): Observable<any> {
    return this.http.post('/api/students/check-final-status', payload);
  }

  toggleStudentFinalTicket(
    target:
      | number
      | string
      | {
          idSiswa?: string;
          tokenAkses?: string;
          rowIndex?: number;
          status?: 'AKTIF_LUNAS' | 'TERKUNCI';
          mataPelajaran?: string;
        }
  ): Observable<any> {
    const opts = this.getAdminRequestOptions();
    if (typeof target === 'object' && target !== null) {
      return this.http.post('/api/admin/students/toggle-final', target, opts);
    }
    if (typeof target === 'string') {
      return this.http.post('/api/admin/students/toggle-final', { tokenAkses: target }, opts);
    }
    return this.http.post('/api/admin/students/toggle-final', { rowIndex: target }, opts);
  }

  bulkFinalTicket(
    list: any,
    status: string,
    extra?: { ids?: string[]; tokens?: string[]; targets?: any[] }
  ): Observable<any> {
    return this.http.post(
      '/api/admin/students/bulk-final',
      { list, status, ...(extra || {}) },
      this.getAdminRequestOptions()
    );
  }

  resetQuota(mode: 'MASSAL' | 'INDIVIDU', targetId?: string, mataPelajaran?: string): Observable<any> {
    return this.http.post(
      '/api/admin/students/reset-quota',
      { mode, targetId, mataPelajaran },
      this.getAdminRequestOptions()
    );
  }

  exportAdminContacts(params: {
    stage: string;
    includeFictitious: boolean;
    deduplicate?: boolean;
  }): Observable<any> {
    const query = new URLSearchParams({
      stage: params.stage || 'ALL',
      includeFictitious: String(params.includeFictitious),
      deduplicate: String(params.deduplicate !== false),
      format: 'json',
    });
    return this.http.get(
      `/api/admin/students/export-contacts?${query.toString()}`,
      this.getAdminRequestOptions()
    );
  }

  updateStudent(payload: any): Observable<any> {
    return this.http.post('/api/admin/students/update', payload, this.getAdminRequestOptions());
  }

  setStudentFinalAward(payload: {
    idSiswa?: string;
    tokenAkses?: string;
    rowIndex?: number;
    award: string;
  }): Observable<any> {
    return this.http.post('/api/admin/students/set-award', payload, this.getAdminRequestOptions());
  }

  saveQuestion(question: Partial<Question>): Observable<any> {
    return this.http.post('/api/admin/questions/save', question, this.getAdminRequestOptions());
  }

  importQuestions(questions: any[]): Observable<any> {
    return this.http.post('/api/admin/questions/import', questions, this.getAdminRequestOptions());
  }

  deleteResult(idHasil: string, tokenAkses?: string, rowIndex?: number): Observable<any> {
    return this.http.post(
      '/api/admin/results/delete',
      { idHasil, tokenAkses, rowIndex },
      this.getAdminRequestOptions()
    );
  }

  deleteResultsBulk(idHasilList: string[]): Observable<any> {
    return this.http.post(
      '/api/admin/results/delete-bulk',
      { idHasilList },
      this.getAdminRequestOptions()
    );
  }

  seedFictitiousResults(count: number): Observable<any> {
    return this.http.post(
      '/api/admin/results/seed-fictitious',
      { count },
      this.getAdminRequestOptions()
    );
  }

  deleteFictitiousData(): Observable<any> {
    return this.http.post('/api/admin/fictitious/delete', {}, this.getAdminRequestOptions());
  }

  deleteStudent(
    idSiswa: string,
    tokenAkses?: string,
    rowIndex?: number,
    extra?: { namaAnak?: string; noWa?: string }
  ): Observable<any> {
    return this.http.post(
      '/api/admin/students/delete',
      {
        idSiswa,
        tokenAkses,
        rowIndex,
        ...(extra || {}),
      },
      this.getAdminRequestOptions()
    );
  }

  deleteStudentsBulk(
    idList: string[],
    targets?: { idSiswa?: string; tokenAkses?: string; rowIndex?: number; namaAnak?: string; noWa?: string }[]
  ): Observable<any> {
    return this.http.post(
      '/api/admin/students/delete-bulk',
      {
        idList,
        ...(Array.isArray(targets) && targets.length > 0 ? { targets } : {}),
      },
      this.getAdminRequestOptions()
    );
  }

  deleteQuestion(idSoal: string): Observable<any> {
    return this.http.post('/api/admin/questions/delete', { idSoal }, this.getAdminRequestOptions());
  }

  deleteQuestionsBulk(idSoalList: string[]): Observable<any> {
    return this.http.post(
      '/api/admin/questions/delete-bulk',
      { idSoalList },
      this.getAdminRequestOptions()
    );
  }

  generateQuestionsAi(params: {
    jenisUjian: string;
    mataPelajaran: string;
    kategoriKelas: string;
    topik: string;
    jumlah: number;
    kurikulum?: string;
    tingkatKesulitan?: string;
  }): Observable<any> {
    return this.http.post('/api/admin/questions/ai-generate', params, this.getAdminRequestOptions());
  }

  registerSchoolBatch(payload: any): Observable<any> {
    return this.http.post('/api/students/register-school', payload);
  }

  exportFullBackup(): Observable<any> {
    return this.http.get(`/api/admin/backup/export?_t=${Date.now()}`, this.getAdminRequestOptions());
  }

  restoreFullBackup(data: any): Observable<any> {
    return this.http.post('/api/admin/backup/restore', data, this.getAdminRequestOptions());
  }

  generateAiStimulusImage(payload: { provider: string; prompt: string; apiKey?: string; idSoal?: string }): Observable<any> {
    return this.http.post(
      '/api/admin/questions/generate-image-ai',
      payload,
      this.getAdminRequestOptions()
    );
  }

  resetDatabase(): Observable<any> {
    return this.http.post('/api/admin/reset-database', {}, this.getAdminRequestOptions());
  }

  getExternalSyncStatus(): Observable<ExternalSyncStatusResponse> {
    return this.http.get<ExternalSyncStatusResponse>(
      `/api/admin/sync/status?_t=${Date.now()}`,
      this.getAdminRequestOptions()
    );
  }

  updateExternalSyncConfig(payload: {
    enabled: boolean;
    allowCompanionFullAccess?: boolean;
    webhookUrl: string;
    exportUrl: string;
    syncToken?: string;
  }): Observable<any> {
    return this.http.post('/api/admin/sync/config', payload, this.getAdminRequestOptions());
  }

  pushExternalSync(): Observable<any> {
    return this.http.post('/api/admin/sync/push', {}, this.getAdminRequestOptions());
  }

  pullExternalSync(): Observable<any> {
    return this.http.post('/api/admin/sync/pull', {}, this.getAdminRequestOptions());
  }

  testExternalSyncConnection(): Observable<{ status: string; diagnostic: ExternalSyncDiagnostic; sync: ExternalSyncStatusResponse['sync'] }> {
    return this.http.post<{ status: string; diagnostic: ExternalSyncDiagnostic; sync: ExternalSyncStatusResponse['sync'] }>(
      '/api/admin/sync/test',
      {},
      this.getAdminRequestOptions()
    );
  }

  getExternalSyncPayload(): Observable<any> {
    return this.http.get(`/api/admin/sync/payload?_t=${Date.now()}`, this.getAdminRequestOptions());
  }

  importExternalSyncSnapshot(payload: Record<string, any> | unknown[]): Observable<any> {
    return this.http.post(
      '/api/admin/sync/import-snapshot',
      payload,
      this.getAdminRequestOptions()
    );
  }

  updatePuspresnasSyncConfig(payload: {
    enabled?: boolean;
    autoSync?: boolean;
    allowFullReadAccess?: boolean;
    appUrl?: string;
    webhookUrl?: string;
    exportUrl?: string;
    baseUrl?: string;
  }): Observable<any> {
    return this.http.post('/api/admin/puspresnas/config', payload, this.getAdminRequestOptions());
  }

  syncPuspresnasNow(): Observable<any> {
    return this.http.post('/api/admin/puspresnas/sync', {}, this.getAdminRequestOptions());
  }

  previewPuspresnasDocument(payload: {
    docType: 'surat_keterangan' | 'laporan_analisis';
    idSiswa?: string;
    tokenAkses?: string;
    namaAnak?: string;
    noWa?: string;
    nisn?: string;
    mataPelajaran?: string;
  }): Observable<{
    status: string;
    docType: 'surat_keterangan' | 'laporan_analisis';
    mataPelajaran?: string;
    title: string;
    pageCount: number;
    pdfBase64?: string;
    pages?: string[];
  }> {
    return this.http.post<{
      status: string;
      docType: 'surat_keterangan' | 'laporan_analisis';
      mataPelajaran?: string;
      title: string;
      pageCount: number;
      pdfBase64?: string;
      pages?: string[];
    }>('/api/students/puspresnas-docs/preview', payload);
  }

  updateStudentNisn(payload: {
    idSiswa?: string;
    tokenAkses?: string;
    namaAnak?: string;
    noWa?: string;
    nisn: string;
  }): Observable<{
    status: string;
    message: string;
    nisn?: string;
    student?: Student;
  }> {
    return this.http.post<{
      status: string;
      message: string;
      nisn?: string;
      student?: Student;
    }>('/api/students/update-nisn', payload);
  }

  downloadAdminPuspresnasDoc(payload: {
    docType: 'surat_keterangan' | 'laporan_analisis';
    idSiswa?: string;
    tokenAkses?: string;
    namaAnak?: string;
    noWa?: string;
    nisn?: string;
    mataPelajaran?: string;
  }): Observable<HttpResponse<Blob>> {
    const opts = this.getAdminRequestOptions();
    return this.http.post('/api/admin/puspresnas-docs/download', payload, {
      ...opts,
      responseType: 'blob',
      observe: 'response',
    });
  }
}


export interface ExternalSyncDiagnostic {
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

export interface ExternalSyncLog {
  id: string;
  timestamp: string;
  direction: 'PUSH' | 'PULL' | 'INBOUND';
  event: string;
  status: 'success' | 'warning' | 'error';
  httpStatus?: number;
  participantCount: number;
  infoItemCount: number;
  message: string;
}

export interface ExternalSyncStatusResponse {
  status: string;
  sync: {
    sourceAppId: string;
    sourceAppUrl?: string;
    appDomain?: string;
    cbtEndpoints?: Record<string, string>;
    targetAppId: string;
    targetAppName?: string;
    enabled: boolean;
    autoPullEnabled?: boolean;
    autoPullIntervalSeconds?: number;
    allowCompanionFullAccess?: boolean;
    webhookUrl: string;
    exportUrl: string;
    isPreviewUrl?: boolean;
    authBridgeBlocked?: boolean;
    tokenConfigured: boolean;
    tokenSource: 'env' | 'runtime' | 'none';
    lastSyncAt: string | null;
    lastSyncStatus: 'idle' | 'success' | 'warning' | 'error';
    lastSyncMessage: string;
    lastAutoPullAt?: string | null;
    lastAutoPullStatus?: 'idle' | 'success' | 'warning' | 'error';
    lastAutoPullMessage?: string;
    logs: ExternalSyncLog[];
    puspresnas?: {
      appId: string;
      appName: string;
      appUrl: string;
      enabled: boolean;
      autoSync: boolean;
      allowFullReadAccess: boolean;
      webhookUrl: string;
      exportUrl: string;
      lastSyncAt: string | null;
      lastSyncStatus: 'idle' | 'success' | 'warning' | 'error';
      lastSyncMessage: string;
      logs: ExternalSyncLog[];
    };
  };
  datasetSummary: {
    totalStudents: number;
    totalResults: number;
    totalQuestions: number;
    totalInfoItems: number;
    totalExamined?: number;
    totalUnexamined?: number;
    sourceBreakdown?: {
      total: number;
      manual: number;
      otomatis: number;
      kontakTersimpan: number;
      cbtPortal: number;
    };
  };
}

// Referensi Kode Wajib untuk Utilitas Format Waktu & Perhitungan Rekapitulasi:
export { formatWaktuDaftar } from '../utils/export-report';

export function hitungRekapUjian(jumlahBenar: any) {
  const TOTAL_SOAL_TAMPIL = 20; // Jangan gunakan total bank soal (50)
  const benar = Math.min(Math.max(Number(jumlahBenar) || 0, 0), TOTAL_SOAL_TAMPIL);
  const salah = TOTAL_SOAL_TAMPIL - benar;
  return {
    benar,
    salah,
    labelBS: `${benar}B / ${salah}S`,
    skor: (benar / TOTAL_SOAL_TAMPIL) * 100
  };
}
