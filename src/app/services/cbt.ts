import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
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
  statusTiketFinal: 'AKTIF_LUNAS' | 'TERKUNCI';
  rowIndex?: number;
  jenisUjian?: string;
  mataPelajaran?: string;
  durasiMenit?: number;
  antiCheatEnabled?: boolean;
  predikatJuara?: string;
  predikatJuaraAdmin?: string;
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
  statusTiketFinal?: string;
  predikatJuara?: string;
  predikatJuaraAdmin?: string;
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
    return this.http.get('/api/admin/data');
  }

  updateSingleResult(data: {
    rowIndex: number;
    idHasil?: string;
    nilaiAkhir: number;
    totalBenar: number;
    totalSalah: number;
    waktuDetik: number;
  }): Observable<any> {
    return this.http.post('/api/admin/results/update', data);
  }

  toggleStudentFinalTicket(rowIndex: number): Observable<any> {
    return this.http.post('/api/admin/students/toggle-final', { rowIndex });
  }

  bulkFinalTicket(list: any, status: string): Observable<any> {
    return this.http.post('/api/admin/students/bulk-final', { list, status });
  }

  resetQuota(mode: 'MASSAL' | 'INDIVIDU', targetId?: string): Observable<any> {
    return this.http.post('/api/admin/students/reset-quota', { mode, targetId });
  }

  updateStudent(payload: any): Observable<any> {
    return this.http.post('/api/admin/students/update', payload);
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

  deleteStudent(idSiswa: string, tokenAkses?: string, rowIndex?: number): Observable<any> {
    return this.http.post('/api/admin/students/delete', { idSiswa, tokenAkses, rowIndex });
  }

  deleteStudentsBulk(idList: string[]): Observable<any> {
    return this.http.post('/api/admin/students/delete-bulk', { idList });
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
    return this.http.get('/api/admin/backup/export');
  }

  restoreFullBackup(data: any): Observable<any> {
    return this.http.post('/api/admin/backup/restore', data);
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
    targetAppId: string;
    targetAppName?: string;
    enabled: boolean;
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
    logs: ExternalSyncLog[];
  };
  datasetSummary: {
    totalStudents: number;
    totalResults: number;
    totalQuestions: number;
    totalInfoItems: number;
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
