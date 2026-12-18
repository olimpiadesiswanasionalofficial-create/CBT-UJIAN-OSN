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

export interface SystemConfig {
  ANTI_CHEAT_ENABLED: string;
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

  getPublicConfig(): Observable<any> {
    return this.http.get('/api/config/public');
  }

  saveConfig(config: Partial<SystemConfig>): Observable<any> {
    return this.http.post('/api/config', config);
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
  }): Observable<any> {
    return this.http.post('/api/students/submit-exam', payload);
  }

  verifyAdminLogin(credentials: { username: string; password: string }): Observable<any> {
    return this.http.post('/api/admin/login', credentials);
  }

  getAdminData(): Observable<any> {
    const headers = new HttpHeaders({
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      Pragma: 'no-cache',
    });
    return this.http.get(`/api/admin/data?_t=${Date.now()}`, { headers });
  }

  updateSingleResult(data: EditableResultPayload): Observable<any> {
    const headers = this.adminSessionToken
      ? new HttpHeaders({ Authorization: `Bearer ${this.adminSessionToken}` })
      : new HttpHeaders();
    return this.http.post('/api/admin/results/update', data, { headers });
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
    if (typeof target === 'object' && target !== null) {
      return this.http.post('/api/admin/students/toggle-final', target);
    }
    if (typeof target === 'string') {
      return this.http.post('/api/admin/students/toggle-final', { tokenAkses: target });
    }
    return this.http.post('/api/admin/students/toggle-final', { rowIndex: target });
  }

  bulkFinalTicket(
    list: any,
    status: string,
    extra?: { ids?: string[]; tokens?: string[]; targets?: any[] }
  ): Observable<any> {
    return this.http.post('/api/admin/students/bulk-final', { list, status, ...(extra || {}) });
  }

  resetQuota(mode: 'MASSAL' | 'INDIVIDU', targetId?: string, mataPelajaran?: string): Observable<any> {
    return this.http.post('/api/admin/students/reset-quota', { mode, targetId, mataPelajaran });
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
    return this.http.get(`/api/admin/students/export-contacts?${query.toString()}`);
  }

  updateStudent(payload: any): Observable<any> {
    return this.http.post('/api/admin/students/update', payload);
  }

  setStudentFinalAward(payload: {
    idSiswa?: string;
    tokenAkses?: string;
    rowIndex?: number;
    award: string;
  }): Observable<any> {
    return this.http.post('/api/admin/students/set-award', payload);
  }

  saveQuestion(question: Partial<Question>): Observable<any> {
    return this.http.post('/api/admin/questions/save', question);
  }

  importQuestions(questions: any[]): Observable<any> {
    return this.http.post('/api/admin/questions/import', questions);
  }

  deleteResult(idHasil: string, tokenAkses?: string, rowIndex?: number): Observable<any> {
    return this.http.post('/api/admin/results/delete', { idHasil, tokenAkses, rowIndex });
  }

  deleteResultsBulk(idHasilList: string[]): Observable<any> {
    return this.http.post('/api/admin/results/delete-bulk', { idHasilList });
  }

  seedFictitiousResults(count: number): Observable<any> {
    return this.http.post('/api/admin/results/seed-fictitious', { count });
  }

  deleteFictitiousData(): Observable<any> {
    return this.http.post('/api/admin/fictitious/delete', {});
  }

  deleteStudent(
    idSiswa: string,
    tokenAkses?: string,
    rowIndex?: number,
    extra?: { namaAnak?: string; noWa?: string }
  ): Observable<any> {
    return this.http.post('/api/admin/students/delete', {
      idSiswa,
      tokenAkses,
      rowIndex,
      ...(extra || {}),
    });
  }

  deleteStudentsBulk(
    idList: string[],
    targets?: { idSiswa?: string; tokenAkses?: string; rowIndex?: number; namaAnak?: string; noWa?: string }[]
  ): Observable<any> {
    return this.http.post('/api/admin/students/delete-bulk', {
      idList,
      ...(Array.isArray(targets) && targets.length > 0 ? { targets } : {}),
    });
  }

  deleteQuestion(idSoal: string): Observable<any> {
    return this.http.post('/api/admin/questions/delete', { idSoal });
  }

  deleteQuestionsBulk(idSoalList: string[]): Observable<any> {
    return this.http.post('/api/admin/questions/delete-bulk', { idSoalList });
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
    return this.http.post('/api/admin/questions/ai-generate', params);
  }

  registerSchoolBatch(payload: any): Observable<any> {
    return this.http.post('/api/students/register-school', payload);
  }

  exportFullBackup(): Observable<any> {
    const headers = new HttpHeaders({
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      Pragma: 'no-cache',
      ...(this.adminSessionToken
        ? { Authorization: `Bearer ${this.adminSessionToken}` }
        : {}),
    });
    return this.http.get(`/api/admin/backup/export?_t=${Date.now()}`, { headers });
  }

  restoreFullBackup(data: any): Observable<any> {
    const headers = this.adminSessionToken
      ? new HttpHeaders({ Authorization: `Bearer ${this.adminSessionToken}` })
      : new HttpHeaders();
    return this.http.post('/api/admin/backup/restore', data, { headers });
  }

  generateAiStimulusImage(payload: { provider: string; prompt: string; apiKey?: string; idSoal?: string }): Observable<any> {
    return this.http.post('/api/admin/questions/generate-image-ai', payload);
  }

  resetDatabase(): Observable<any> {
    return this.http.post('/api/admin/reset-database', {});
  }

  getExternalSyncStatus(): Observable<ExternalSyncStatusResponse> {
    return this.http.get<ExternalSyncStatusResponse>('/api/admin/sync/status');
  }

  updateExternalSyncConfig(payload: {
    enabled: boolean;
    allowCompanionFullAccess?: boolean;
    webhookUrl: string;
    exportUrl: string;
    syncToken?: string;
  }): Observable<any> {
    return this.http.post('/api/admin/sync/config', payload);
  }

  pushExternalSync(): Observable<any> {
    return this.http.post('/api/admin/sync/push', {});
  }

  pullExternalSync(): Observable<any> {
    return this.http.post('/api/admin/sync/pull', {});
  }

  testExternalSyncConnection(): Observable<{ status: string; diagnostic: ExternalSyncDiagnostic; sync: ExternalSyncStatusResponse['sync'] }> {
    return this.http.post<{ status: string; diagnostic: ExternalSyncDiagnostic; sync: ExternalSyncStatusResponse['sync'] }>('/api/admin/sync/test', {});
  }

  getExternalSyncPayload(): Observable<any> {
    return this.http.get('/api/admin/sync/payload');
  }

  importExternalSyncSnapshot(payload: Record<string, any> | unknown[]): Observable<any> {
    return this.http.post('/api/admin/sync/import-snapshot', payload);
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
    return this.http.post('/api/admin/puspresnas/config', payload);
  }

  syncPuspresnasNow(): Observable<any> {
    return this.http.post('/api/admin/puspresnas/sync', {});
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
    const headers = this.adminSessionToken
      ? new HttpHeaders({ Authorization: `Bearer ${this.adminSessionToken}` })
      : new HttpHeaders();
    return this.http.post('/api/admin/puspresnas-docs/download', payload, {
      headers,
      responseType: 'blob',
      observe: 'response',
    });
  }

  getWaCsAiKnowledgeMeta(): Observable<{
    status: string;
    syncedConfig: {
      rekeningPembayaran: string;
      waAdminFinal: string;
      durasiUjianMenit: string;
      batasKuotaUjian: string;
    };
    documents: KnowledgeBaseDocMeta[];
  }> {
    return this.http.get<any>(`/api/admin/knowledge-base/wa-cs-ai/meta?_t=${Date.now()}`, {
      headers: new HttpHeaders({
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      }),
    });
  }

  previewWaCsAiKnowledgePdf(docId: KnowledgeBaseDocId): Observable<{
    status: string;
    docId: KnowledgeBaseDocId;
    docCode: string;
    title: string;
    fileName: string;
    pageCount: number;
    pages?: string[];
    pdfBase64?: string;
  }> {
    const headers = this.adminSessionToken
      ? new HttpHeaders({ Authorization: `Bearer ${this.adminSessionToken}` })
      : new HttpHeaders();
    return this.http.post<any>(
      '/api/admin/knowledge-base/wa-cs-ai/preview',
      { docId },
      { headers }
    );
  }

  downloadWaCsAiKnowledgePdf(
    docId: KnowledgeBaseDocId
  ): Observable<HttpResponse<Blob>> {
    const pathMap: Record<KnowledgeBaseDocId, string> = {
      'pendaftaran-final': '/api/knowledge-base/wa-cs-ai/pendaftaran-final.pdf',
      'pembayaran-exclusive-puspresnas':
        '/api/knowledge-base/wa-cs-ai/pembayaran-exclusive-puspresnas.pdf',
      'panduan-cek-lolos-juara': '/api/knowledge-base/wa-cs-ai/panduan-cek-lolos-juara.pdf',
      'panduan-pendaftaran-login-cbt-anticheat':
        '/api/knowledge-base/wa-cs-ai/panduan-pendaftaran-login-cbt-anticheat.pdf',
      'kemitraan-sekolah-esertifikat-bonus-privasi':
        '/api/knowledge-base/wa-cs-ai/kemitraan-sekolah-esertifikat-bonus-privasi.pdf',
    };
    const basePath = pathMap[docId] || '/api/knowledge-base/wa-cs-ai/pendaftaran-final.pdf';
    return this.http.get(`${basePath}?download=1&_t=${Date.now()}`, {
      responseType: 'blob',
      observe: 'response',
    });
  }
}

export type KnowledgeBaseDocId =
  | 'pendaftaran-final'
  | 'pembayaran-exclusive-puspresnas'
  | 'panduan-cek-lolos-juara'
  | 'panduan-pendaftaran-login-cbt-anticheat'
  | 'kemitraan-sekolah-esertifikat-bonus-privasi';

export interface KnowledgeBaseDocMeta {
  id: KnowledgeBaseDocId;
  docCode: string;
  version: string;
  issuedDate: string;
  fileName: string;
  title: string;
  subtitle: string;
  downloadUrl: string;
  inlineUrl: string;
  keyFacts: { label: string; value: string }[];
  chapters: { number: string; title: string; summary: string }[];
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
export function formatWaktuDaftar(dateInput: any): string {
  if (!dateInput) return '-';
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return String(dateInput);
  return (
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    })
      .format(date)
      .replace(/\./g, ':') + ' WIB'
  );
}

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
