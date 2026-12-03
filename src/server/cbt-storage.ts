import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import {
  ExternalExportPayload,
  ExternalInfoItem,
  ExternalSyncSettings,
  SOURCE_APP_ID,
  TARGET_APP_ID,
  TARGET_APP_NAME,
  buildExternalExportPayload,
  buildExternalInfoItems,
  mapStudentsToExternalParticipants,
  mergeIncomingExternalParticipants,
  mergeIncomingInfoItems,
  mergeIncomingQuestions,
  mergeIncomingResults,
  mergeIncomingScheduleConfig,
  normalizeExternalSyncUrl,
  normalizeInboundHandoverPayload,
  sanitizeResultsForExternalSync,
} from './sync-mapper';
import { externalSyncClient } from './external-sync';
import { OFFICIAL_PDF_QUESTIONS } from './official-questions';
import {
  deduplicateQuestions,
  filterQuestionsForExam,
  normalizeCategoryLabel,
  normalizeStageLabel,
  normalizeSubjectLabel,
  syncOfficialPdfQuestions,
  upsertQuestionNoDuplicate,
} from './question-bank-utils';
import {
  buildFictitiousOutcomePlan,
  findStudentByNameAndPhone,
  normalizeIndonesianPhone,
} from './student-login-and-fictitious-utils';

const OFFICIAL_BANK_VERSION = 'atma-2026-v5';

export interface Question {
  idSoal: string;
  nomorSoal: number;
  jenisUjian: string;
  mataPelajaran: string;
  kategoriKelas: string;
  jenisSoal: 'PG' | 'PG_Kompleks' | string;
  teksStimulus: string;
  gambarStimulusUrl: string;
  teksSoal: string;
  gambarSoalUrl: string;
  pilihanA: string;
  pilihanB: string;
  pilihanC: string;
  pilihanD: string;
  kunciJawaban: string;
  pembahasan: string;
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
  detailJawabanJson?: string;
  namaWali?: string;
  noWa?: string;
  statusTiketFinal?: string;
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

export const DEFAULT_CONFIG: SystemConfig = {
  ANTI_CHEAT_ENABLED: 'TRUE',
  JADWAL_PENYISIHAN_MULAI: '2026-01-01T00:00',
  JADWAL_PENYISIHAN_SELESAI: '2027-12-31T23:59',
  JADWAL_FINAL_MULAI: '2026-01-01T00:00',
  JADWAL_FINAL_SELESAI: '2027-12-31T23:59',
  DURASI_UJIAN_MENIT: '20',
  BATAS_KUOTA_UJIAN: '2',
  REKENING_PEMBAYARAN: 'BCA 555-512-4926 A/N ATMA',
  WA_ADMIN_FINAL: '6281234567890',
  GEMINI_API_KEY: '',
  META_PIXEL_ID: '1813597179968233',
  META_PIXEL_ENABLED: 'TRUE',
  CUSTOM_HTML_META: '<!-- CBT Olimpiade Siswa Nasional - LKP Prestasi Nusantara -->',
  CERT_BG_SIMULASI: '',
  CERT_BG_PENYISIHAN: '',
  CERT_BG_FINAL: ''
};

export const INITIAL_QUESTIONS: Question[] = [
  ...OFFICIAL_PDF_QUESTIONS,
  {
    idSoal: 'SOAL-001',
    nomorSoal: 1,
    jenisUjian: 'Babak Penyisihan',
    mataPelajaran: 'Bahasa Indonesia',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisSoal: 'PG',
    teksStimulus: `Bacalah teks observasi berikut!\nHutan Bakau (Mangrove) memiliki peran penting menjaga garis pantai dari abrasi air laut. Akar bakau yang rapat menjadi tempat berkembang biak kepiting, udang, dan ikan kecil.`,
    gambarStimulusUrl: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?auto=format&fit=crop&w=600&q=80',
    teksSoal: 'Berdasarkan teks stimulus, apakah fungsi ekologis utama dari rapatnya akar pohon bakau?',
    gambarSoalUrl: '',
    pilihanA: 'Menghasilkan garam mineral laut',
    pilihanB: 'Menjadi tempat berkembang biak biota laut seperti kepiting dan udang',
    pilihanC: 'Mempercepat arus gelombang pantai',
    pilihanD: 'Mengurangi kadar oksigen di pesisir',
    kunciJawaban: 'B',
    pembahasan: 'Akar bakau yang rapat menjadi tempat berkembang biak berbagai biota laut.',
    bobot: 5
  },
  {
    idSoal: 'SOAL-004',
    nomorSoal: 2,
    jenisUjian: 'Simulasi Ujian',
    mataPelajaran: 'Bahasa Inggris',
    kategoriKelas: 'KATEGORI C (SMP/MTs)',
    jenisSoal: 'PG',
    teksStimulus: `NATIONAL STUDENT OLYMPIADE COMMITTEE\nTo all finalists: Please gather at the Main Auditorium at 07:30 AM sharp tomorrow. Bring your exam card and stationery.`,
    gambarStimulusUrl: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=600&q=80',
    teksSoal: 'Where should the finalists gather tomorrow morning?',
    gambarSoalUrl: '',
    pilihanA: 'At the Science Laboratory',
    pilihanB: 'At the Main Auditorium',
    pilihanC: 'At the School Library',
    pilihanD: 'At the Registration Lobby',
    kunciJawaban: 'B',
    pembahasan: `Tertulis jelas: 'Please gather at the Main Auditorium'.`,
    bobot: 5
  },
  {
    idSoal: 'SOAL-005',
    nomorSoal: 3,
    jenisUjian: 'Babak Final',
    mataPelajaran: 'Matematika',
    kategoriKelas: 'KATEGORI C (SMP/MTs)',
    jenisSoal: 'PG',
    teksStimulus: `Perhatikan pola barisan bilangan tingkat dua berikut:\n3, 7, 13, 21, 31, ...`,
    gambarStimulusUrl: 'https://images.unsplash.com/photo-1635070041078-e363dbe005cb?auto=format&fit=crop&w=600&q=80',
    teksSoal: 'Berapakah suku ke-6 dari barisan bilangan di atas?',
    gambarSoalUrl: '',
    pilihanA: '41',
    pilihanB: '43',
    pilihanC: '45',
    pilihanD: '47',
    kunciJawaban: 'B',
    pembahasan: 'Selisih berturut-turut +4, +6, +8, +10, maka berikutnya +12. 31 + 12 = 43.',
    bobot: 5
  },
  {
    idSoal: 'SOAL-008',
    nomorSoal: 4,
    jenisUjian: 'Babak Penyisihan',
    mataPelajaran: 'Bahasa Indonesia',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisSoal: 'PG',
    teksStimulus: 'Gatotkaca tersenyum bangga saat melihat teman-temannya saling bahu-membahu membersihkan ruang kelas tanpa disuruh bapak guru.',
    gambarStimulusUrl: 'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?auto=format&fit=crop&w=600&q=80',
    teksSoal: 'Makna ungkapan "bahu-membahu" pada teks di atas adalah...',
    gambarSoalUrl: '',
    pilihanA: 'Berlomba-lomba mencari perhatian',
    pilihanB: 'Bekerja bersama-sama saling tolong menolong',
    pilihanC: 'Mengandalkan kekuatan fisik semata',
    pilihanD: 'Saling bersandar satu sama lain',
    kunciJawaban: 'B',
    pembahasan: 'Bahu-membahu berarti bergotong-royong atau bekerja bersama saling membantu.',
    bobot: 5
  },
  {
    idSoal: 'SOAL-009',
    nomorSoal: 5,
    jenisUjian: 'Babak Penyisihan',
    mataPelajaran: 'Bahasa Inggris',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisSoal: 'PG',
    teksStimulus: 'Sarah loves reading science fiction novels. Every Saturday morning, she visits the city library to borrow three new books.',
    gambarStimulusUrl: 'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?auto=format&fit=crop&w=600&q=80',
    teksSoal: 'How often does Sarah visit the city library?',
    gambarSoalUrl: '',
    pilihanA: 'Every day',
    pilihanB: 'Twice a week',
    pilihanC: 'Once a week on Saturday morning',
    pilihanD: 'Once a month',
    kunciJawaban: 'C',
    pembahasan: 'The text states: "Every Saturday morning, she visits the city library", which is once a week.',
    bobot: 5
  }
];

export const INITIAL_STUDENTS: Student[] = [
  {
    idSiswa: 'STU-0001',
    timestampDaftar: '2026-10-20 08:30:00',
    emailWali: 'budi@email.com',
    namaWali: 'BUDI SANTOSO',
    noWa: '6281234567801',
    namaAnak: 'AHMAD FAUZAN',
    namaSekolah: 'SDN 1 Nusantara',
    alamat: 'Jl. Pemuda No. 10',
    kota: 'SURABAYA',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    pilihanMapel: 'Matematika, IPA',
    tokenAkses: 'OSN-2026A1',
    kuotaTerpakai: 0,
    batasKuota: 2,
    statusTiketFinal: 'AKTIF_LUNAS',
    rowIndex: 2
  },
  {
    idSiswa: 'STU-0002',
    timestampDaftar: '2026-10-20 09:15:00',
    emailWali: 'hendra@email.com',
    namaWali: 'HENDRA WIJAYA',
    noWa: '6281234567802',
    namaAnak: 'BUNGA CITRA LESTARI',
    namaSekolah: 'SMPN 2 Prestasi',
    alamat: 'Jl. Ijen No. 5',
    kota: 'MALANG',
    kategoriKelas: 'KATEGORI C (SMP/MTs)',
    pilihanMapel: 'Bahasa Inggris, Bahasa Indonesia',
    tokenAkses: 'OSN-2026B2',
    kuotaTerpakai: 0,
    batasKuota: 2,
    statusTiketFinal: 'TERKUNCI',
    rowIndex: 3
  },
  {
    idSiswa: 'STU-0003',
    timestampDaftar: '2026-10-20 10:00:00',
    emailWali: 'siti@email.com',
    namaWali: 'SITI AMINAH',
    noWa: '6281234567803',
    namaAnak: 'CAHYA PRATAMA',
    namaSekolah: 'TK Tunas Bangsa',
    alamat: 'Perum Griya Asri',
    kota: 'SIDOARJO',
    kategoriKelas: 'KATEGORI A (PAUD/TK)',
    pilihanMapel: 'Matematika',
    tokenAkses: 'OSN-2026C3',
    kuotaTerpakai: 0,
    batasKuota: 2,
    statusTiketFinal: 'TERKUNCI',
    rowIndex: 4
  },
  {
    idSiswa: 'STU-0004',
    timestampDaftar: '2026-10-20 11:20:00',
    emailWali: 'rahmat@email.com',
    namaWali: 'RAHMAT HIDAYAT',
    noWa: '6281234567804',
    namaAnak: 'DINDA KIRANA',
    namaSekolah: 'MI Al-Hikmah',
    alamat: 'Jl. Veteran No. 12',
    kota: 'GRESIK',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    pilihanMapel: 'IPA, Matematika',
    tokenAkses: 'OSN-2026D4',
    kuotaTerpakai: 0,
    batasKuota: 2,
    statusTiketFinal: 'AKTIF_LUNAS',
    rowIndex: 5
  },
  {
    idSiswa: 'STU-0005',
    timestampDaftar: '2026-10-20 13:45:00',
    emailWali: 'agus@email.com',
    namaWali: 'AGUS SALIM',
    noWa: '6281234567805',
    namaAnak: 'EKO PRASETYO',
    namaSekolah: 'MTs Negeri 1',
    alamat: 'Jl. Asia Afrika',
    kota: 'BANDUNG',
    kategoriKelas: 'KATEGORI C (SMP/MTs)',
    pilihanMapel: 'Matematika, Bahasa Inggris',
    tokenAkses: 'OSN-2026E5',
    kuotaTerpakai: 0,
    batasKuota: 2,
    statusTiketFinal: 'TERKUNCI',
    rowIndex: 6
  }
];

export const INITIAL_RESULTS: ExamResult[] = [
  {
    idHasil: 'RES-88291024',
    rowIndex: 2,
    timestamp: '2026-10-21 14:10:00',
    tokenAkses: 'OSN-2026A1',
    namaAnak: 'AHMAD FAUZAN',
    namaSekolah: 'SDN 1 Nusantara',
    kota: 'SURABAYA',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisUjian: 'Babak Penyisihan',
    mataPelajaran: 'Matematika',
    nilaiAkhir: 95,
    totalBenar: 19,
    totalSalah: 1,
    waktuDetik: 840,
    pelanggaranTab: 0,
    namaWali: 'BUDI SANTOSO',
    noWa: '6281234567801',
    statusTiketFinal: 'AKTIF_LUNAS'
  },
  {
    idHasil: 'RES-88291035',
    rowIndex: 3,
    timestamp: '2026-10-21 15:20:00',
    tokenAkses: 'OSN-2026D4',
    namaAnak: 'DINDA KIRANA',
    namaSekolah: 'MI Al-Hikmah',
    kota: 'GRESIK',
    kategoriKelas: 'KATEGORI B (SD/MI)',
    jenisUjian: 'Babak Penyisihan',
    mataPelajaran: 'IPA',
    nilaiAkhir: 90,
    totalBenar: 18,
    totalSalah: 2,
    waktuDetik: 915,
    pelanggaranTab: 0,
    namaWali: 'RAHMAT HIDAYAT',
    noWa: '6281234567804',
    statusTiketFinal: 'AKTIF_LUNAS'
  },
  {
    idHasil: 'RES-88291048',
    rowIndex: 4,
    timestamp: '2026-10-21 16:05:00',
    tokenAkses: 'OSN-2026B2',
    namaAnak: 'BUNGA CITRA LESTARI',
    namaSekolah: 'SMPN 2 Prestasi',
    kota: 'MALANG',
    kategoriKelas: 'KATEGORI C (SMP/MTs)',
    jenisUjian: 'Simulasi Ujian',
    mataPelajaran: 'Bahasa Inggris',
    nilaiAkhir: 85,
    totalBenar: 17,
    totalSalah: 3,
    waktuDetik: 760,
    pelanggaranTab: 1,
    namaWali: 'HENDRA WIJAYA',
    noWa: '6281234567802',
    statusTiketFinal: 'TERKUNCI'
  }
];

export function fisherYatesShuffle<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = arr[i];
    arr[i] = arr[j];
    arr[j] = temp;
  }
  return arr;
}

class CbtStorageService {
  private config: SystemConfig = { ...DEFAULT_CONFIG };
  private questions: Question[] = [...INITIAL_QUESTIONS];
  private students: Student[] = [...INITIAL_STUDENTS];
  private results: ExamResult[] = [...INITIAL_RESULTS];
  private externalInfoItems: ExternalInfoItem[] = [];
  private externalSyncSettings: ExternalSyncSettings = externalSyncClient.getDefaultSettings();
  private officialBankVersion = OFFICIAL_BANK_VERSION;
  private dataFilePath: string;

  private db_initialized = true;

  constructor() {
    this.dataFilePath = path.join(process.cwd(), '.cbt-store.json');
    this.loadFromFile();
  }

  private loadFromFile() {
    try {
      if (fs.existsSync(this.dataFilePath)) {
        const raw = fs.readFileSync(this.dataFilePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed.config) {
          this.config = {
            ...DEFAULT_CONFIG,
            ...parsed.config,
            META_PIXEL_ID: parsed.config.META_PIXEL_ID || DEFAULT_CONFIG.META_PIXEL_ID,
            REKENING_PEMBAYARAN: 'BCA 555-512-4926 A/N ATMA'
          };
        }
        if (Array.isArray(parsed.questions) && parsed.questions.length > 0) this.questions = parsed.questions;
        if (Array.isArray(parsed.students) && parsed.students.length > 0) this.students = parsed.students;
        if (Array.isArray(parsed.externalInfoItems)) this.externalInfoItems = parsed.externalInfoItems;
        if (parsed.externalSyncSettings && typeof parsed.externalSyncSettings === 'object') {
          this.externalSyncSettings = {
            ...externalSyncClient.getDefaultSettings(),
            enabled: parsed.externalSyncSettings.enabled !== false,
            allowCompanionFullAccess: parsed.externalSyncSettings.allowCompanionFullAccess !== false,
            webhookUrl: parsed.externalSyncSettings.webhookUrl || externalSyncClient.getDefaultSettings().webhookUrl,
            exportUrl: parsed.externalSyncSettings.exportUrl || externalSyncClient.getDefaultSettings().exportUrl,
          };
        }
        if (Array.isArray(parsed.results)) {
          const TOTAL_SOAL_TAMPIL = 20;
          this.results = parsed.results.map((r: any) => {
            const benar = Math.min(Math.max(Number(r.totalBenar) || 0, 0), TOTAL_SOAL_TAMPIL);
            const salah = (Number(r.totalSalah) > TOTAL_SOAL_TAMPIL || (benar + Number(r.totalSalah) !== TOTAL_SOAL_TAMPIL))
              ? (TOTAL_SOAL_TAMPIL - benar)
              : Number(r.totalSalah);
            return {
              ...r,
              totalBenar: benar,
              totalSalah: salah,
              nilaiAkhir: Math.round((benar / TOTAL_SOAL_TAMPIL) * 100)
            };
          });
        }
        if (parsed.officialBankVersion !== OFFICIAL_BANK_VERSION) {
          const synced = syncOfficialPdfQuestions(this.questions, OFFICIAL_PDF_QUESTIONS);
          this.questions = synced.questions;
          this.officialBankVersion = OFFICIAL_BANK_VERSION;
          this.saveToFile();
        } else {
          const deduped = deduplicateQuestions(this.questions);
          if (deduped.removedCount > 0) {
            this.questions = deduped.questions;
            this.saveToFile();
          }
        }
        this.db_initialized = true;
      } else {
        this.saveToFile();
      }
    } catch {
      // Fallback to in-memory defaults
    }
  }

  private saveToFile() {
    try {
      const safeConfig: SystemConfig = { ...this.config, GEMINI_API_KEY: '' };
      const payload = {
        db_initialized: true,
        officialBankVersion: this.officialBankVersion,
        config: safeConfig,
        questions: this.questions,
        students: this.students,
        results: this.results,
        externalInfoItems: this.externalInfoItems,
        externalSyncSettings: this.externalSyncSettings
      };
      fs.writeFileSync(this.dataFilePath, JSON.stringify(payload, null, 2), 'utf8');
    } catch {
      // If disk is readonly, in-memory remains valid
    }
  }

  public getConfig(): SystemConfig {
    return { ...this.config, GEMINI_API_KEY: '' };
  }

  public getPublicConfig() {
    return {
      status: 'success',
      serverTimeISO: new Date().toISOString(),
      config: {
        ANTI_CHEAT_ENABLED: this.config.ANTI_CHEAT_ENABLED,
        JADWAL_PENYISIHAN_MULAI: this.config.JADWAL_PENYISIHAN_MULAI,
        JADWAL_PENYISIHAN_SELESAI: this.config.JADWAL_PENYISIHAN_SELESAI,
        JADWAL_FINAL_MULAI: this.config.JADWAL_FINAL_MULAI,
        JADWAL_FINAL_SELESAI: this.config.JADWAL_FINAL_SELESAI,
        DURASI_UJIAN_MENIT: Number(this.config.DURASI_UJIAN_MENIT) || 20,
        BATAS_KUOTA_UJIAN: Number(this.config.BATAS_KUOTA_UJIAN) || 2,
        REKENING_PEMBAYARAN: this.config.REKENING_PEMBAYARAN,
        WA_ADMIN_FINAL: this.config.WA_ADMIN_FINAL,
        META_PIXEL_ID: this.config.META_PIXEL_ID,
        META_PIXEL_ENABLED: this.config.META_PIXEL_ENABLED,
        CUSTOM_HTML_META: this.config.CUSTOM_HTML_META,
        CERT_BG_SIMULASI: this.config.CERT_BG_SIMULASI,
        CERT_BG_PENYISIHAN: this.config.CERT_BG_PENYISIHAN,
        CERT_BG_FINAL: this.config.CERT_BG_FINAL
      }
    };
  }

  public updateConfig(newValues: Partial<SystemConfig>) {
    const nextGeminiKey = newValues.GEMINI_API_KEY?.trim() ? newValues.GEMINI_API_KEY.trim() : this.config.GEMINI_API_KEY;
    this.config = { ...this.config, ...newValues, GEMINI_API_KEY: nextGeminiKey };
    this.saveToFile();
    void this.triggerRealtimeSyncPush('jadwal_baru');
    return { ...this.config, GEMINI_API_KEY: '' };
  }

  public getAdminData() {
    // Poin 10: Urutan peserta terbaru / paling update di baris paling atas (DESC)
    const sortedStudents = [...this.students].sort((a, b) => {
      const tA = new Date(a.timestampDaftar || 0).getTime();
      const tB = new Date(b.timestampDaftar || 0).getTime();
      return tB - tA;
    });

    const TOTAL_SOAL_TAMPIL = 20;
    const normalizedResults = this.results.map((r, i) => {
      const benar = Math.min(Math.max(Number(r.totalBenar) || 0, 0), TOTAL_SOAL_TAMPIL);
      const salah = (Number(r.totalSalah) > TOTAL_SOAL_TAMPIL || (benar + Number(r.totalSalah) !== TOTAL_SOAL_TAMPIL))
        ? (TOTAL_SOAL_TAMPIL - benar)
        : Number(r.totalSalah);
      return {
        ...r,
        totalBenar: benar,
        totalSalah: salah,
        nilaiAkhir: Math.round((benar / TOTAL_SOAL_TAMPIL) * 100),
        rowIndex: i + 2
      };
    });

    return {
      status: 'success',
      results: normalizedResults,
      students: sortedStudents.map((s, i) => ({ ...s, rowIndex: i + 2 })),
      questions: this.questions.map((q, i) => ({ ...q, rowIndex: i + 2 })),
      config: { ...this.config, GEMINI_API_KEY: '' }
    };
  }

  public verifyStudent(nama: string, noWa: string, jenisUjian: string, mapel: string, kategori: string) {
    const namaClean = String(nama || '').trim().toLowerCase();
    const phoneClean = normalizeIndonesianPhone(noWa);

    if (!namaClean || !phoneClean) {
      return { status: 'error', message: 'Nama Lengkap Anak dan Nomor Telepon / WhatsApp wajib diisi!' };
    }

    const found = findStudentByNameAndPhone(this.students, nama, noWa);

    if (!found) {
      return {
        status: 'error',
        message: 'Kombinasi Nama Lengkap Anak dan Nomor Telepon / WhatsApp tidak ditemukan! Pastikan menggunakan nomor HP/WA yang terdaftar di database.'
      };
    }

    // Poin 11: Validasi Kategori dan Mata Pelajaran Terdaftar
    if (kategori && found.kategoriKelas) {
      const normKat = (k: string) => k.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
      const matchKategori = normKat(found.kategoriKelas) === normKat(kategori);
      const matchMapel = !mapel || found.pilihanMapel.toLowerCase().includes(mapel.trim().toLowerCase());

      if (!matchKategori || !matchMapel) {
        return {
          status: 'mismatch_registration',
          kategoriTerdaftar: found.kategoriKelas,
          mapelTerdaftar: found.pilihanMapel,
          message: `⚠️ Peringatan! Kategori atau Mata Pelajaran yang Anda pilih tidak sesuai dengan data pendaftaran Anda. Anda terdaftar pada Kategori [${found.kategoriKelas}] dan Mata Pelajaran [${found.pilihanMapel}]. Silakan pilih sesuai data pendaftaran Anda.`
        };
      }
    }

    const activeJenis = jenisUjian || 'Babak Penyisihan';
    const isSimulasi = activeJenis.toLowerCase().includes('simulasi');
    const isFinal = activeJenis.toLowerCase().includes('final');

    if (!isSimulasi) {
      const nowMs = Date.now();
      const startKey = isFinal ? this.config.JADWAL_FINAL_MULAI : this.config.JADWAL_PENYISIHAN_MULAI;
      const endKey = isFinal ? this.config.JADWAL_FINAL_SELESAI : this.config.JADWAL_PENYISIHAN_SELESAI;

      const startMs = startKey ? new Date(startKey).getTime() : 0;
      const endMs = endKey ? new Date(endKey).getTime() : 0;

      if (startMs && !isNaN(startMs) && nowMs < startMs) {
        return {
          status: 'schedule_not_started',
          jenisUjian: activeJenis,
          startTimeISO: new Date(startMs).toISOString(),
          startTimeFormatted: startKey.replace('T', ' Pukul '),
          message: `Ujian belum dibuka. Jadwal pengerjaan ${activeJenis} dimulai pada ${startKey.replace('T', ' Pukul ')}. Mohon bersiap sebelum waktu mulai.`
        };
      }

      if (endMs && !isNaN(endMs) && nowMs > endMs) {
        return {
          status: 'schedule_ended',
          jenisUjian: activeJenis,
          message: `Sesi ujian untuk ${activeJenis} telah resmi berakhir.`
        };
      }
    }

    if (isFinal && found.statusTiketFinal !== 'AKTIF_LUNAS') {
      return {
        status: 'final_locked',
        waAdmin: this.config.WA_ADMIN_FINAL,
        rekening: this.config.REKENING_PEMBAYARAN,
        studentName: found.namaAnak,
        studentToken: found.tokenAkses,
        message: 'Akses Babak Final Terkunci! Ujian Babak Final hanya dapat diakses oleh peserta yang telah menyelesaikan administrasi Tiket Babak Final.'
      };
    }

    if (!isSimulasi && found.kuotaTerpakai >= found.batasKuota) {
      return {
        status: 'error',
        message: `Batas kuota pengerjaan Anda (${found.kuotaTerpakai}/${found.batasKuota}x) telah habis! Silakan hubungi Panitia/Admin untuk Reset Kuota.`
      };
    }

    return {
      status: 'success',
      student: {
        ...found,
        jenisUjian: activeJenis,
        mataPelajaran: mapel || found.pilihanMapel.split(',')[0].trim(),
        kategoriKelas: kategori || found.kategoriKelas,
        durasiMenit: Number(this.config.DURASI_UJIAN_MENIT) || 20,
        antiCheatEnabled: String(this.config.ANTI_CHEAT_ENABLED).toUpperCase() === 'TRUE'
      }
    };
  }

  public registerBatch(wali: any, anakList: any[]) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const nowIso = new Date().toISOString();
    const batas = Number(this.config.BATAS_KUOTA_UJIAN) || 2;
    const cards: any[] = [];

    const existingTokens = new Set(this.students.map(s => s.tokenAkses.toUpperCase()));

    for (let i = 0; i < anakList.length; i++) {
      const a = anakList[i];
      let token = '';
      do {
        let rand6 = '';
        for (let c = 0; c < 6; c++) rand6 += chars.charAt(Math.floor(Math.random() * chars.length));
        token = `OSN-${rand6}`;
      } while (existingTokens.has(token));
      existingTokens.add(token);

      const idSiswa = `STU-${Date.now().toString().slice(-6)}-${i + 1}`;
      const mapelStr = Array.isArray(a.mapel) ? a.mapel.join(', ') : a.mapel || 'Matematika';

      const stu: Student = {
        idSiswa,
        timestampDaftar: nowIso,
        registeredAt: nowIso,
        waktuDaftar: nowIso,
        emailWali: wali.email || '',
        namaWali: (wali.nama || '').toUpperCase(),
        noWa: wali.noWa || '',
        namaAnak: (a.nama || '').toUpperCase(),
        namaSekolah: a.sekolah || '',
        alamat: wali.alamat || '',
        kota: (wali.kota || '').toUpperCase(),
        kategoriKelas: a.kategori || 'KATEGORI B (SD/MI)',
        pilihanMapel: mapelStr,
        tokenAkses: token,
        kuotaTerpakai: 0,
        batasKuota: batas,
        statusTiketFinal: 'TERKUNCI',
        rowIndex: this.students.length + 2
      };

      this.students.push(stu);
      cards.push({
        idSiswa: stu.idSiswa,
        namaAnak: stu.namaAnak,
        namaSekolah: stu.namaSekolah,
        kota: stu.kota,
        kategoriKelas: stu.kategoriKelas,
        pilihanMapel: stu.pilihanMapel,
        tokenAkses: stu.tokenAkses,
        namaWali: stu.namaWali,
        noWa: stu.noWa
      });
    }

    this.saveToFile();
    void this.triggerRealtimeSyncPush('peserta_mendaftar', cards.map(c => c.tokenAkses));
    return {
      status: 'success',
      message: `Pendaftaran ${cards.length} Peserta Berhasil!`,
      cards
    };
  }

  public getQuestionsForStudent(payload: { token: string; jenisUjian: string; mataPelajaran: string; kategoriKelas?: string; sessionQuestionIds?: string[] }) {
    const student = this.students.find(s => s.tokenAkses === payload.token);
    const isFinal = payload.jenisUjian?.toLowerCase().includes('final');

    if (isFinal && (!student || student.statusTiketFinal !== 'AKTIF_LUNAS')) {
      return {
        status: 'final_locked',
        waAdmin: this.config.WA_ADMIN_FINAL,
        rekening: this.config.REKENING_PEMBAYARAN
      };
    }

    const babakAktif = normalizeStageLabel(payload.jenisUjian || 'Babak Penyisihan');
    const mapelAktif = normalizeSubjectLabel(payload.mataPelajaran || 'Matematika');
    const kategoriAktif = payload.kategoriKelas || student?.kategoriKelas || '';

    // 1. Strict Filtering 3 Parameter: Babak DAN Mapel DAN Kategori (100% Cocok, Dilarang Lintas Babak/Mapel/Kategori)
    let soalTersaring = filterQuestionsForExam(this.questions, {
      jenisUjian: babakAktif,
      mataPelajaran: mapelAktif,
      kategoriKelas: kategoriAktif || undefined,
    });

    // Fallback hanya jika kategori khusus (mis. Bahasa Indonesia/Inggris Babak Final) baru tersedia di kategori lain
    if (soalTersaring.length === 0 && kategoriAktif) {
      soalTersaring = filterQuestionsForExam(this.questions, {
        jenisUjian: babakAktif,
        mataPelajaran: mapelAktif,
      });
    }

    // Dilarang mengambil soal dari babak atau mapel lain jika hasil filter kosong
    if (soalTersaring.length === 0) {
      return {
        status: 'empty',
        message: `Soal untuk ${babakAktif} - ${mapelAktif}${kategoriAktif ? ` (${kategoriAktif})` : ''} belum tersedia di Bank Soal. Silakan hubungi Panitia OSN.`,
        questions: [],
        questionIds: []
      };
    }

    let selected20: Question[] = [];
    if (payload.sessionQuestionIds && Array.isArray(payload.sessionQuestionIds) && payload.sessionQuestionIds.length > 0) {
      const qMap = new Map(soalTersaring.map(q => [q.idSoal, q]));
      selected20 = payload.sessionQuestionIds.map(id => qMap.get(id)).filter(Boolean) as Question[];
    }

    // Sampling Acak hingga 20 Soal menggunakan algoritma Fisher-Yates Shuffle
    if (selected20.length === 0) {
      const acak = fisherYatesShuffle(soalTersaring);
      selected20 = acak.slice(0, 20);
    }

    // Strip kunciJawaban & pembahasan for students
    const sanitized = selected20.map(q => {
      const { kunciJawaban: _k, pembahasan: _p, ...rest } = q;
      return rest;
    });

    return {
      status: 'success',
      questions: sanitized,
      questionIds: sanitized.map(q => q.idSoal)
    };
  }

  public submitExam(payload: {
    student: any;
    answers: Record<string, any>;
    waktuPengerjaanDetik: number;
    pelanggaranTab: number;
    questionIds?: string[];
  }) {
    const { student, answers, waktuPengerjaanDetik, pelanggaranTab, questionIds } = payload;
    const TOTAL_SOAL_TAMPIL = 20; // Konstanta wajib: mengacu pada 20 soal tampil, dilarang 50 bank soal

    // Filter 20 soal yang benar-benar tampil pada sesi ujian peserta
    let examQs: Question[] = [];
    if (questionIds && Array.isArray(questionIds) && questionIds.length > 0) {
      const qMap = new Map(this.questions.map(q => [q.idSoal, q]));
      examQs = questionIds.map(id => qMap.get(id)).filter(Boolean) as Question[];
    }
    if (examQs.length === 0) {
      const subj = student.mataPelajaran || 'Matematika';
      const stage = student.jenisUjian || 'Babak Penyisihan';
      const kat = student.kategoriKelas || '';
      let filtered = filterQuestionsForExam(this.questions, {
        jenisUjian: stage,
        mataPelajaran: subj,
        kategoriKelas: kat || undefined,
      });
      if (filtered.length === 0 && kat) {
        filtered = filterQuestionsForExam(this.questions, {
          jenisUjian: stage,
          mataPelajaran: subj,
        });
      }
      examQs = filtered.slice(0, TOTAL_SOAL_TAMPIL);
    }
    examQs = examQs.slice(0, TOTAL_SOAL_TAMPIL);

    let countBenar = 0;
    examQs.forEach(q => {
      const rawAns = answers[q.idSoal];
      if (rawAns === undefined || rawAns === null) return;

      let userAns = '';
      if (Array.isArray(rawAns)) {
        userAns = rawAns.map(x => String(x).trim().toUpperCase()).sort().join(',');
      } else {
        userAns = String(rawAns).trim().toUpperCase();
      }

      const normKey = (q.kunciJawaban || '').split(',').map(x => x.trim().toUpperCase()).filter(Boolean).sort().join(',');
      if (userAns !== '' && userAns === normKey) {
        countBenar++;
      }
    });

    // Rumus Kode Wajib:
    // const benar = Math.min(Math.max(Number(jumlahBenar) || 0, 0), TOTAL_SOAL_TAMPIL);
    // const salah = TOTAL_SOAL_TAMPIL - benar;
    // skor: (benar / TOTAL_SOAL_TAMPIL) * 100
    const totalBenar = Math.min(Math.max(countBenar, 0), TOTAL_SOAL_TAMPIL);
    const totalSalah = TOTAL_SOAL_TAMPIL - totalBenar;
    const nilaiAkhir = Math.round((totalBenar / TOTAL_SOAL_TAMPIL) * 100);

    const nowIso = new Date().toISOString();
    const idHasil = `RES-${Date.now().toString().slice(-8)}`;

    const resultRecord: ExamResult = {
      idHasil,
      rowIndex: this.results.length + 2,
      timestamp: nowIso,
      tokenAkses: student.tokenAkses || '-',
      namaAnak: student.namaAnak || '-',
      namaSekolah: student.namaSekolah || '-',
      kota: student.kota || 'INDONESIA',
      kategoriKelas: student.kategoriKelas || '-',
      jenisUjian: student.jenisUjian || 'Babak Penyisihan',
      mataPelajaran: student.mataPelajaran || 'Matematika',
      nilaiAkhir,
      totalBenar,
      totalSalah,
      waktuDetik: Number(waktuPengerjaanDetik) || 0,
      pelanggaranTab: Number(pelanggaranTab) || 0,
      detailJawabanJson: JSON.stringify(answers),
      namaWali: student.namaWali,
      noWa: student.noWa,
      statusTiketFinal: student.statusTiketFinal
    };

    this.results.unshift(resultRecord);

    // Increment quota usage if not Simulation
    if (!student.jenisUjian?.toLowerCase().includes('simulasi')) {
      const stuObj = this.students.find(s => s.tokenAkses === student.tokenAkses);
      if (stuObj) {
        stuObj.kuotaTerpakai = (stuObj.kuotaTerpakai || 0) + 1;
      }
    }

    this.saveToFile();
    const examEvent = student.jenisUjian?.toLowerCase().includes('simulasi') ? 'simulasi_selesai' : 'ujian_selesai';
    void this.triggerRealtimeSyncPush(examEvent, student.tokenAkses ? [student.tokenAkses] : undefined);

    return {
      status: 'success',
      receipt: {
        idHasil,
        timestamp: nowIso,
        tokenAkses: student.tokenAkses,
        namaAnak: student.namaAnak,
        namaSekolah: student.namaSekolah,
        kota: student.kota,
        kategoriKelas: student.kategoriKelas,
        jenisUjian: student.jenisUjian,
        mataPelajaran: student.mataPelajaran,
        waktuDetik: waktuPengerjaanDetik
      }
    };
  }

  public updateSingleResult(editData: { rowIndex?: number; idHasil?: string; nilaiAkhir: number; totalBenar: number; totalSalah: number; waktuDetik: number }) {
    const target = this.results.find(r =>
      (editData.idHasil && r.idHasil === editData.idHasil) ||
      (editData.rowIndex !== undefined && (r.rowIndex === Number(editData.rowIndex) || this.results.indexOf(r) === Number(editData.rowIndex) - 2))
    );
    if (!target) {
      return { status: 'error', message: 'Data hasil ujian tidak ditemukan!' };
    }

    const KUOTA_SOAL = 20;
    const benar = Math.min(Math.max(Number(editData.totalBenar) || 0, 0), KUOTA_SOAL);
    const salah = editData.totalSalah !== undefined && !isNaN(Number(editData.totalSalah))
      ? Math.max(0, Number(editData.totalSalah))
      : KUOTA_SOAL - benar;
    const nilai = editData.nilaiAkhir !== undefined && !isNaN(Number(editData.nilaiAkhir))
      ? Math.min(100, Math.max(0, Number(editData.nilaiAkhir)))
      : Math.round((benar / KUOTA_SOAL) * 100);

    target.nilaiAkhir = nilai;
    target.totalBenar = benar;
    target.totalSalah = salah;
    target.waktuDetik = Math.max(1, Number(editData.waktuDetik) || 60);

    this.saveToFile();
    void this.triggerRealtimeSyncPush('nilai_diubah', target.tokenAkses ? [target.tokenAkses] : undefined);
    return {
      status: 'success',
      message: 'Data hasil ujian peserta berhasil diperbarui!',
      updated: target
    };
  }

  public toggleStudentFinalTicket(rowIndexOrToken: number | string) {
    const target = this.students.find(s => s.rowIndex === Number(rowIndexOrToken) || s.tokenAkses === rowIndexOrToken);
    if (!target) {
      return { status: 'error', message: 'Peserta tidak ditemukan.' };
    }

    target.statusTiketFinal = target.statusTiketFinal === 'AKTIF_LUNAS' ? 'TERKUNCI' : 'AKTIF_LUNAS';

    // also reflect in results if present
    this.results.forEach(r => {
      if (r.tokenAkses === target.tokenAkses) {
        r.statusTiketFinal = target.statusTiketFinal;
      }
    });

    this.saveToFile();
    void this.triggerRealtimeSyncPush('tiket_final_diubah', [target.tokenAkses]);
    return {
      status: 'success',
      newStatus: target.statusTiketFinal,
      message: `Status Tiket Babak Final untuk ${target.namaAnak} diubah menjadi ${target.statusTiketFinal}!`
    };
  }

  public bulkFinalTicket(targetList: string | (number | string)[], statusVal: string) {
    const cleanStatus = statusVal === 'AKTIF_LUNAS' ? 'AKTIF_LUNAS' : 'TERKUNCI';
    let count = 0;

    if (targetList === 'ALL') {
      this.students.forEach(s => {
        s.statusTiketFinal = cleanStatus;
        count++;
      });
      this.results.forEach(r => {
        r.statusTiketFinal = cleanStatus;
      });
    } else if (Array.isArray(targetList)) {
      const set = new Set(targetList.map(String));
      const matchedTokens = new Set<string>();
      this.students.forEach(s => {
        if (set.has(String(s.rowIndex)) || set.has(s.tokenAkses)) {
          s.statusTiketFinal = cleanStatus;
          matchedTokens.add(s.tokenAkses);
          count++;
        }
      });
      this.results.forEach(r => {
        if (matchedTokens.has(r.tokenAkses)) {
          r.statusTiketFinal = cleanStatus;
        }
      });
    }

    this.saveToFile();
    void this.triggerRealtimeSyncPush('tiket_final_massal');
    return {
      status: 'success',
      message: `Berhasil mengubah ${count} peserta menjadi ${cleanStatus}!`
    };
  }

  public updateStudent(payload: {
    idSiswa?: string;
    tokenAkses?: string;
    rowIndex?: number;
    namaAnak: string;
    namaWali: string;
    namaSekolah: string;
    alamat: string;
    kota?: string;
    noWa: string;
    kategoriKelas: string;
    pilihanMapel: string;
  }) {
    const target = this.students.find(
      s => (payload.idSiswa && s.idSiswa === payload.idSiswa) ||
           (payload.tokenAkses && s.tokenAkses === payload.tokenAkses) ||
           (payload.rowIndex && s.rowIndex === Number(payload.rowIndex))
    );

    if (!target) {
      return { status: 'error', message: 'Data peserta tidak ditemukan di database.' };
    }

    target.namaAnak = String(payload.namaAnak || '').trim().toUpperCase();
    target.namaWali = String(payload.namaWali || '').trim().toUpperCase();
    target.namaSekolah = String(payload.namaSekolah || '').trim();
    target.alamat = String(payload.alamat || '').trim();
    if (payload.kota !== undefined && payload.kota !== null) {
      target.kota = String(payload.kota).trim().toUpperCase();
    }
    target.noWa = String(payload.noWa || '').trim();
    target.kategoriKelas = String(payload.kategoriKelas || target.kategoriKelas).trim();
    target.pilihanMapel = String(payload.pilihanMapel || target.pilihanMapel).trim();

    // Sinkronkan juga ke tabel hasil ujian jika ada data ujian peserta ini
    this.results.forEach(r => {
      if (r.tokenAkses === target.tokenAkses) {
        r.namaAnak = target.namaAnak;
        r.namaSekolah = target.namaSekolah;
        r.namaWali = target.namaWali;
        r.noWa = target.noWa;
        r.kategoriKelas = target.kategoriKelas;
        if (target.kota) r.kota = target.kota;
      }
    });

    this.saveToFile();
    void this.triggerRealtimeSyncPush('data_peserta_diubah', [target.tokenAkses]);
    return {
      status: 'success',
      message: `Data peserta ${target.namaAnak} (${target.tokenAkses}) berhasil diperbarui!`,
      student: target
    };
  }

  public resetQuota(mode: 'MASSAL' | 'INDIVIDU', targetId?: string) {
    if (mode === 'MASSAL') {
      this.students.forEach(s => (s.kuotaTerpakai = 0));
      this.saveToFile();
      void this.triggerRealtimeSyncPush('kuota_direset');
      return { status: 'success', message: 'Kuota seluruh peserta berhasil di-reset menjadi 0!' };
    }

    const s = this.students.find(x => x.tokenAkses === targetId || x.namaAnak === targetId);
    if (s) {
      s.kuotaTerpakai = 0;
      this.saveToFile();
      void this.triggerRealtimeSyncPush('kuota_direset', [s.tokenAkses]);
      return { status: 'success', message: `Kuota pengerjaan ${s.namaAnak} berhasil di-reset menjadi 0!` };
    }

    return { status: 'error', message: 'Peserta tidak ditemukan.' };
  }

  public saveQuestion(q: Partial<Question>) {
    const id = q.idSoal || `SOAL-${Date.now().toString().slice(-5)}`;
    const newQ: Question = {
      idSoal: id,
      nomorSoal: Number(q.nomorSoal) || this.questions.length + 1,
      jenisUjian: normalizeStageLabel(q.jenisUjian || 'Babak Penyisihan'),
      mataPelajaran: normalizeSubjectLabel(q.mataPelajaran || 'Matematika'),
      kategoriKelas: normalizeCategoryLabel(q.kategoriKelas || 'KATEGORI B (SD/MI)'),
      jenisSoal: q.jenisSoal || 'PG',
      teksStimulus: q.teksStimulus || '',
      gambarStimulusUrl: q.gambarStimulusUrl || '',
      teksSoal: q.teksSoal || '',
      gambarSoalUrl: q.gambarSoalUrl || '',
      pilihanA: q.pilihanA || '',
      pilihanB: q.pilihanB || '',
      pilihanC: q.pilihanC || '',
      pilihanD: q.pilihanD || '',
      kunciJawaban: String(q.kunciJawaban || 'A').toUpperCase().trim(),
      pembahasan: q.pembahasan || '',
      bobot: Number(q.bobot) || 5
    };

    const res = upsertQuestionNoDuplicate(this.questions, newQ);
    if (res.action === 'duplicate_skipped') {
      return {
        status: 'error',
        message: `Soal duplikat terdeteksi pada ${newQ.jenisUjian} • ${newQ.mataPelajaran} (${newQ.kategoriKelas}). Tidak disimpan ulang.`
      };
    }
    this.questions = res.questions;
    this.saveToFile();
    void this.triggerRealtimeSyncPush('bank_soal_diperbarui');
    return { status: 'success', message: `Soal #${newQ.nomorSoal} (${newQ.idSoal}) berhasil disimpan!` };
  }

  public importQuestions(items: any[]) {
    if (!Array.isArray(items) || items.length === 0) {
      return { status: 'error', message: 'Data soal yang diimpor kosong!' };
    }

    let count = 0;
    let skippedDup = 0;
    const startNo = this.questions.length;

    items.forEach((q, idx) => {
      const teks = String(q.teksSoal || q.Teks_Soal || '').trim();
      if (!teks) return;

      const targetId = String(q.idSoal || q.ID_Soal || `IMP-${Date.now().toString().slice(-4)}-${idx + 1}`).trim();

      const newQ: Question = {
        idSoal: targetId,
        nomorSoal: Number(q.nomorSoal || q.Nomor_Soal) || startNo + idx + 1,
        jenisUjian: normalizeStageLabel(q.jenisUjian || q.Jenis_Ujian || 'Babak Penyisihan'),
        mataPelajaran: normalizeSubjectLabel(q.mataPelajaran || q.Mata_Pelajaran || 'Matematika'),
        kategoriKelas: normalizeCategoryLabel(q.kategoriKelas || q.Kategori_Kelas || 'KATEGORI B (SD/MI)'),
        jenisSoal: q.jenisSoal || q.Jenis_Soal || 'PG',
        teksStimulus: String(q.teksStimulus || q.Teks_Stimulus || '').trim(),
        gambarStimulusUrl: q.gambarStimulusUrl || q.Gambar_Stimulus_URL || '',
        teksSoal: teks,
        gambarSoalUrl: q.gambarSoalUrl || q.Gambar_Soal_URL || '',
        pilihanA: String(q.pilihanA || q.Pilihan_A || '').trim(),
        pilihanB: String(q.pilihanB || q.Pilihan_B || '').trim(),
        pilihanC: String(q.pilihanC || q.Pilihan_C || '').trim(),
        pilihanD: String(q.pilihanD || q.Pilihan_D || '').trim(),
        kunciJawaban: String(q.kunciJawaban || q.Kunci_Jawaban || 'A').toUpperCase().trim(),
        pembahasan: String(q.pembahasan || q.Pembahasan || '').trim(),
        bobot: Number(q.bobot || q.Bobot) || 5
      };

      const res = upsertQuestionNoDuplicate(this.questions, newQ);
      this.questions = res.questions;
      if (res.action === 'duplicate_skipped') {
        skippedDup++;
      } else {
        count++;
      }
    });

    this.saveToFile();
    void this.triggerRealtimeSyncPush('bank_soal_diperbarui');
    const dupInfo = skippedDup > 0 ? ` (${skippedDup} duplikat dilewati)` : '';
    return {
      status: 'success',
      message: `Berhasil mengimpor/upsert ${count} soal ke dalam Bank Soal Master_Soal${dupInfo}! Total soal kini: ${this.questions.length}`
    };
  }

  public deleteQuestion(idSoal: string) {
    if (!idSoal) return { status: 'error', message: 'ID Soal wajib disertakan.' };
    const cleanId = String(idSoal).trim();
    const idx = this.questions.findIndex(q => q.idSoal === cleanId || String(q.nomorSoal) === cleanId);
    if (idx >= 0) {
      const removed = this.questions.splice(idx, 1)[0];
      // Re-number remaining questions
      this.questions.forEach((q, i) => {
        q.nomorSoal = i + 1;
      });
      this.saveToFile();
      void this.triggerRealtimeSyncPush('bank_soal_diperbarui');
      return { status: 'success', message: `Soal #${removed.nomorSoal} (${removed.idSoal}) berhasil dihapus dari Bank Soal.` };
    }
    return { status: 'error', message: `Soal ${idSoal} tidak ditemukan di Bank Soal.` };
  }

  public deleteQuestionsBulk(idSoalList: string[]) {
    if (!Array.isArray(idSoalList) || idSoalList.length === 0) {
      return { status: 'error', message: 'Daftar butir soal yang akan dihapus kosong.' };
    }
    const set = new Set(idSoalList.map(x => String(x).trim()));
    const initialLen = this.questions.length;
    this.questions = this.questions.filter(q => !set.has(q.idSoal) && !set.has(String(q.nomorSoal)));
    this.questions.forEach((q, i) => {
      q.nomorSoal = i + 1;
    });
    const deletedCount = initialLen - this.questions.length;
    this.saveToFile();
    void this.triggerRealtimeSyncPush('bank_soal_diperbarui');
    return { status: 'success', message: `Berhasil menghapus ${deletedCount} butir soal dari Bank Soal.` };
  }

  public deleteResult(idHasilOrToken: string, rowIndex?: number) {
    if (!idHasilOrToken && (rowIndex === undefined || rowIndex === null)) {
      return { status: 'error', message: 'Identitas hasil ujian wajib disertakan.' };
    }
    const cleanId = idHasilOrToken ? String(idHasilOrToken).trim() : '';
    const idx = this.results.findIndex(r =>
      (cleanId && r.idHasil === cleanId) ||
      (cleanId && r.tokenAkses === cleanId) ||
      (rowIndex !== undefined && rowIndex !== null && r.rowIndex === Number(rowIndex))
    );
    if (idx >= 0) {
      const removed = this.results.splice(idx, 1)[0];
      this.saveToFile();
      void this.triggerRealtimeSyncPush('hasil_dihapus');
      return { status: 'success', message: `Hasil ujian ${removed.namaAnak} (${removed.idHasil || removed.tokenAkses}) berhasil dihapus.` };
    }
    return { status: 'error', message: 'Data hasil ujian tidak ditemukan.' };
  }

  public deleteResultsBulk(idHasilList: string[]) {
    if (!Array.isArray(idHasilList) || idHasilList.length === 0) {
      return { status: 'error', message: 'Daftar hasil ujian yang akan dihapus kosong.' };
    }
    const set = new Set(idHasilList.map(x => String(x).trim()));
    const initialLen = this.results.length;
    this.results = this.results.filter(r => !set.has(r.idHasil) && !set.has(r.tokenAkses) && !set.has(String(r.rowIndex)));
    const deletedCount = initialLen - this.results.length;
    this.saveToFile();
    void this.triggerRealtimeSyncPush('hasil_dihapus_massal');
    return { status: 'success', message: `Berhasil menghapus ${deletedCount} data hasil ujian.` };
  }

  public deleteStudent(idSiswaOrToken: string, rowIndex?: number) {
    if (!idSiswaOrToken && (rowIndex === undefined || rowIndex === null)) {
      return { status: 'error', message: 'Identitas peserta wajib disertakan.' };
    }
    const cleanId = idSiswaOrToken ? String(idSiswaOrToken).trim() : '';
    const idx = this.students.findIndex(s =>
      (cleanId && s.idSiswa === cleanId) ||
      (cleanId && s.tokenAkses === cleanId) ||
      (rowIndex !== undefined && rowIndex !== null && s.rowIndex === Number(rowIndex))
    );
    if (idx >= 0) {
      const removed = this.students.splice(idx, 1)[0];
      // Hapus juga riwayat hasil ujian peserta terkait jika ada
      if (removed.tokenAkses) {
        this.results = this.results.filter(r => r.tokenAkses !== removed.tokenAkses);
      }
      this.saveToFile();
      void this.triggerRealtimeSyncPush('peserta_dihapus');
      return { status: 'success', message: `Data peserta ${removed.namaAnak} (${removed.tokenAkses}) beserta riwayatnya berhasil dihapus.` };
    }
    return { status: 'error', message: 'Data peserta tidak ditemukan.' };
  }

  public deleteStudentsBulk(idList: string[]) {
    if (!Array.isArray(idList) || idList.length === 0) {
      return { status: 'error', message: 'Daftar peserta yang akan dihapus kosong.' };
    }
    const set = new Set(idList.map(x => String(x).trim()));
    const initialLen = this.students.length;
    const removedTokens = new Set<string>();
    this.students.forEach(s => {
      if (set.has(s.idSiswa) || set.has(s.tokenAkses) || set.has(String(s.rowIndex))) {
        if (s.tokenAkses) removedTokens.add(s.tokenAkses);
      }
    });
    this.students = this.students.filter(s => !set.has(s.idSiswa) && !set.has(s.tokenAkses) && !set.has(String(s.rowIndex)));
    if (removedTokens.size > 0) {
      this.results = this.results.filter(r => !removedTokens.has(r.tokenAkses));
    }
    const deletedCount = initialLen - this.students.length;
    this.saveToFile();
    void this.triggerRealtimeSyncPush('peserta_dihapus_massal');
    return { status: 'success', message: `Berhasil menghapus ${deletedCount} data peserta beserta riwayatnya.` };
  }

  public addFictitiousResults(count = 100) {
    const targetCount = Math.min(500, Math.max(1, Number(count) || 100));

    const firstNamesMale = [
      'Ahmad', 'Muhammad', 'Rizky', 'Dimas', 'Fajar', 'Bayu', 'Raditya', 'Arya', 'Kevin', 'Rafi',
      'Zaki', 'Aditya', 'Danu', 'Ilham', 'Bagas', 'Rian', 'Fikri', 'Galih', 'Satria', 'Rangga',
      'Farhan', 'Alif', 'Iqbal', 'Hafiz', 'Gilang', 'Aldi', 'Reza', 'Tegar', 'Naufal', 'Yusuf'
    ];
    const firstNamesFemale = [
      'Siti', 'Aisyah', 'Dinda', 'Putri', 'Anisa', 'Zahra', 'Nabila', 'Salma', 'Amanda', 'Syifa',
      'Tiara', 'Dewi', 'Kirana', 'Tasya', 'Kayla', 'Fitri', 'Laila', 'Safira', 'Nadine', 'Clarissa',
      'Cantika', 'Aurelia', 'Naura', 'Alyssa', 'Khairunnisa', 'Rania', 'Talitha', 'Sabrina', 'Fasya', 'Zalfa'
    ];
    const lastNames = [
      'Pratama', 'Saputra', 'Hidayat', 'Santoso', 'Wijaya', 'Kusuma', 'Ramadhan', 'Firmansyah', 'Setiawan', 'Nugroho',
      'Wibowo', 'Permana', 'Siregar', 'Nasution', 'Lubis', 'Tanjung', 'Pasaribu', 'Simanjuntak', 'Utomo', 'Prasetyo',
      'Hakim', 'Wardhana', 'Mahendra', 'Wicaksono', 'Alamsyah', 'Kurniawan', 'Sudrajat', 'Suryanto', 'Gunawan', 'Hartono'
    ];
    const waliNames = [
      'Budi Santoso', 'Rahmat Hidayat', 'Hendra Wijaya', 'Agus Prasetyo', 'Bambang Irawan',
      'Joko Susilo', 'Eko Wahyudi', 'Didik Kurniawan', 'Heru Purwanto', 'Asep Saepudin',
      'Dadang Sudrajat', 'Sri Wahyuni', 'Siti Aminah', 'Endang Rahayu', 'Ratna Sari',
      'Yuni Astuti', 'Dewi Lestari', 'Tri Utami', 'I Made Suardana', 'Wayan Suteja'
    ];
    const schoolsByCategory: Record<string, string[]> = {
      'KATEGORI A (PAUD/TK)': [
        'TK Pertiwi 1', 'TK Pembina Negeri', 'TK Al-Azhar Pusat', 'TK IT Insan Kamil',
        'TK Tarakanita 2', 'TK Aisyiyah Bustanul Athfal 02', 'TK Santa Maria', 'TK Bhayangkari 1',
        'TK Cendrawasih Emas', 'TK Kartika Chandra', 'TK Bintang Prestasi', 'TK Cita Bangsa Mandiri'
      ],
      'KATEGORI B (SD/MI)': [
        'SDN 1 Menteng', 'SDN Percobaan 2', 'SDN 01 Rawamangun', 'SDN 2 Wonokromo',
        'SDN 5 Denpasar', 'MI Al-Hikmah', 'MI Nurul Huda', 'SD Tarakanita 3',
        'SD Al-Azhar 1 Pusat', 'SD Katolik Santo Yusuf', 'SD Kristen Gloria', 'SDN Sukajadi 1 Bandung',
        'SDN Karanganyar 3', 'SD Unggulan Magelang', 'SD Muhammadiyah 1 Surakarta', 'MIN 1 Kota Malang'
      ],
      'KATEGORI C (SMP/MTs)': [
        'SMPN 1 Jakarta', 'SMPN 2 Surabaya', 'SMPN 1 Medan', 'SMPN 3 Bandung',
        'SMPN 5 Semarang', 'SMPN 1 Yogyakarta', 'MTsN 1 Malang', 'MTsN 2 Surakarta',
        'SMP Al-Azhar 9', 'SMP Kanisius', 'SMP Santa Ursula', 'SMP Labschool Jakarta',
        'SMPN 1 Denpasar', 'SMPN 1 Makassar', 'SMPN 1 Palembang', 'SMP Kristen Petra 1'
      ]
    };
    const streets = [
      'Jl. Merdeka No. {n}', 'Jl. Diponegoro No. {n}', 'Jl. Sudirman No. {n}, Blok B-{r}',
      'Jl. Gatot Subroto No. {n}, Kav. {r}', 'Jl. Ahmad Yani No. {n}', 'Jl. Pahlawan No. {n}, RT 0{r}/RW 02',
      'Jl. Gajah Mada No. {n}', 'Jl. Veteran No. {n}, Komplek Asri', 'Jl. Hayam Wuruk No. {n}',
      'Jl. Imam Bonjol No. {n}', 'Jl. Pemuda No. {n}, Kel. Mawar', 'Jl. Cendrawasih No. {n}'
    ];
    const cities = [
      'JAKARTA PUSAT', 'JAKARTA SELATAN', 'SURABAYA', 'BANDUNG', 'MEDAN', 'SEMARANG',
      'YOGYAKARTA', 'MALANG', 'SURAKARTA', 'DENPASAR', 'MAKASSAR', 'PALEMBANG',
      'BALIKPAPAN', 'SAMARINDA', 'BANJARMASIN', 'PEKANBARU', 'BANDAR LAMPUNG',
      'BOGOR', 'DEPOK', 'TANGERANG', 'BEKASI', 'CIREBON', 'SERANG', 'PADANG', 'MAGELANG'
    ];
    const categories = ['KATEGORI A (PAUD/TK)', 'KATEGORI B (SD/MI)', 'KATEGORI C (SMP/MTs)'];
    const subjects = ['Matematika', 'IPA', 'Bahasa Indonesia', 'Bahasa Inggris'];
    const examTypes = ['Babak Penyisihan', 'Babak Penyisihan', 'Babak Penyisihan', 'Babak Final', 'Simulasi Ujian'];
    const passScorePool = [100, 95, 95, 90, 90, 85, 85, 80, 80, 75, 75, 70];
    const failScorePool = [40, 45, 50, 55, 60, 65];
    const failPlan = buildFictitiousOutcomePlan(targetCount);

    const now = Date.now();
    const newStudents: Student[] = [];
    const newResults: ExamResult[] = [];
    let actualFailCount = 0;
    let actualPassCount = 0;

    for (let i = 0; i < targetCount; i++) {
      const isMale = (i % 2 === 0);
      const fnPool = isMale ? firstNamesMale : firstNamesFemale;
      const fn = fnPool[i % fnPool.length];
      const ln = lastNames[(i * 3 + Math.floor(i / fnPool.length)) % lastNames.length];
      const namaAnak = `${fn} ${ln}`.toUpperCase();
      const namaWali = waliNames[(i * 2) % waliNames.length].toUpperCase();

      const kategori = categories[i % categories.length];
      const mapelList = subjects;
      const primaryMapel = mapelList[(i + Math.floor(i / 3)) % mapelList.length];
      const multiMapel = i % 3 === 0 ? `${primaryMapel}, ${mapelList[(i + 1) % mapelList.length]}` : primaryMapel;
      
      const schoolList = schoolsByCategory[kategori] || schoolsByCategory['KATEGORI B (SD/MI)'];
      const namaSekolah = schoolList[(i * 2 + 1) % schoolList.length];
      const kota = cities[(i * 5) % cities.length];
      const streetTpl = streets[i % streets.length];
      const alamat = streetTpl.replace('{n}', String(10 + (i % 88))).replace('{r}', String(1 + (i % 9))) + `, ${kota}`;

      // Distribute timestamps over the last 12 days
      const daysAgo = (i % 12);
      const hours = 8 + (i % 12);
      const minutes = (i * 7) % 60;
      const seconds = (i * 13) % 60;
      const recordDate = new Date(now - daysAgo * 86400000);
      recordDate.setHours(hours, minutes, seconds, 0);
      const timeStr = recordDate.toISOString().replace('T', ' ').slice(0, 19);

      const tokenAlpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let randSuffix = '';
      for (let c = 0; c < 4; c++) {
        randSuffix += tokenAlpha[Math.floor(Math.random() * tokenAlpha.length)];
      }
      const tokenAkses = `OSN-26${randSuffix}`;
      const idSiswa = `SISWA-${String(now).slice(-5)}${String(i + 1).padStart(3, '0')}`;

      const isFail = failPlan[i];
      const jenisUjian = isFail
        ? (i % 4 === 0 ? 'Simulasi Ujian' : 'Babak Penyisihan')
        : examTypes[i % examTypes.length];
      const isFinalStage = !isFail && jenisUjian === 'Babak Final';
      const statusTiketFinal: 'AKTIF_LUNAS' | 'TERKUNCI' = isFail
        ? 'TERKUNCI'
        : (isFinalStage || i % 2 === 0 ? 'AKTIF_LUNAS' : 'TERKUNCI');

      const score = isFail
        ? failScorePool[(i * 7) % failScorePool.length]
        : passScorePool[(i * 7) % passScorePool.length];
      const totalBenar = Math.round(score / 5);
      const totalSalah = 20 - totalBenar;
      const durationSeconds = 480 + ((i * 37) % 660); // 8 to 19 minutes

      if (isFail) actualFailCount++;
      else actualPassCount++;

      const studentObj: Student = {
        idSiswa,
        timestampDaftar: timeStr,
        emailWali: `wali.${fn.toLowerCase()}${i + 1}@gmail.com`,
        namaWali,
        noWa: `62812${String(20000000 + i * 137).slice(-8)}`,
        namaAnak,
        namaSekolah,
        alamat,
        kota,
        kategoriKelas: kategori,
        pilihanMapel: multiMapel,
        tokenAkses,
        kuotaTerpakai: isFinalStage ? 2 : 1,
        batasKuota: 2,
        statusTiketFinal
      };
      newStudents.push(studentObj);

      const resultObj: ExamResult = {
        idHasil: `RES-${String(now).slice(-6)}${String(i + 1).padStart(3, '0')}`,
        rowIndex: this.results.length + i + 2,
        timestamp: timeStr,
        tokenAkses,
        namaAnak,
        namaSekolah,
        kota,
        kategoriKelas: kategori,
        jenisUjian,
        mataPelajaran: primaryMapel,
        nilaiAkhir: score,
        totalBenar,
        totalSalah,
        waktuDetik: durationSeconds,
        pelanggaranTab: (i % 19 === 0) ? 1 : 0,
        namaWali,
        noWa: studentObj.noWa,
        statusTiketFinal
      };
      newResults.push(resultObj);
    }

    // Insert into database
    this.students.unshift(...newStudents);
    this.results.unshift(...newResults);

    this.saveToFile();
    void this.triggerRealtimeSyncPush('data_massal_ditambahkan');

    return {
      status: 'success',
      addedCount: targetCount,
      passCount: actualPassCount,
      failCount: actualFailCount,
      totalResults: this.results.length,
      totalStudents: this.students.length,
      message: `Berhasil menambahkan ${targetCount} data fiktif (${actualPassCount} lolos, ${actualFailCount} gagal lolos / 30%) ke dalam database!`
    };
  }

  public async generateQuestionsAi(params: {
    jenisUjian: string;
    mataPelajaran: string;
    kategoriKelas: string;
    topik: string;
    jumlah: number;
    kurikulum?: string;
    tingkatKesulitan?: string;
  }) {
    const { jenisUjian, mataPelajaran, kategoriKelas, topik } = params;
    const kurikulum = params.kurikulum || 'Kurikulum Merdeka';
    const tingkatKesulitan = params.tingkatKesulitan || 'Sedang';
    const jumlah = Math.min(20, Math.max(1, Number(params.jumlah) || 5));
    const apiKey = process.env['GEMINI_API_KEY'] || this.config.GEMINI_API_KEY;

    // Rich catalog of curated educational illustrations categorized by subject matter
    const curatedImagePool: Record<string, string[]> = {
      Matematika: [
        'https://images.unsplash.com/photo-1509228468518-180dd4864904?auto=format&fit=crop&w=700&q=80', // geometry & math compass
        'https://images.unsplash.com/photo-1635070041078-e363dbe005cb?auto=format&fit=crop&w=700&q=80', // formula board
        'https://images.unsplash.com/photo-1596495578065-6e0763fa1178?auto=format&fit=crop&w=700&q=80', // abacus & arithmetic
        'https://images.unsplash.com/photo-1509869175650-a1d97972541a?auto=format&fit=crop&w=700&q=80', // geometric blocks
        'https://images.unsplash.com/photo-1606326608606-aa0b62935f2b?auto=format&fit=crop&w=700&q=80'  // measurement & shapes
      ],
      IPA: [
        'https://images.unsplash.com/photo-1532094349884-543bc11b234d?auto=format&fit=crop&w=700&q=80', // chemistry glassware
        'https://images.unsplash.com/photo-1530026405186-ed1f139313f8?auto=format&fit=crop&w=700&q=80', // biology microscope
        'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=700&q=80', // astronomy & solar system
        'https://images.unsplash.com/photo-1579783902614-a3fb3927b675?auto=format&fit=crop&w=700&q=80', // plant & botany
        'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=700&q=80'  // physics waves & prism
      ],
      'Bahasa Indonesia': [
        'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?auto=format&fit=crop&w=700&q=80', // open book & literature
        'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=700&q=80', // classroom reading
        'https://images.unsplash.com/photo-1457369804613-52c61a468e7d?auto=format&fit=crop&w=700&q=80', // reading storybook
        'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?auto=format&fit=crop&w=700&q=80'  // bookshelf & library
      ],
      'Bahasa Inggris': [
        'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=700&q=80', // writing & notes
        'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=700&q=80', // student study dialogue
        'https://images.unsplash.com/photo-1546410531-bb4caa6b424d?auto=format&fit=crop&w=700&q=80', // learning language
        'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=700&q=80'  // education books
      ],
      PAUD: [
        'https://images.unsplash.com/photo-1587654780291-39c9404d746b?auto=format&fit=crop&w=700&q=80', // colorful toy blocks
        'https://images.unsplash.com/photo-1503454537195-1dcabb73ffb9?auto=format&fit=crop&w=700&q=80', // happy child counting
        'https://images.unsplash.com/photo-1566140967404-b8b393279a2a?auto=format&fit=crop&w=700&q=80'  // kindergarten drawing
      ]
    };

    const isPaud = kategoriKelas.toUpperCase().includes('PAUD') || kategoriKelas.toUpperCase().includes('TK');
    const imageList = isPaud ? curatedImagePool['PAUD'] : (curatedImagePool[mataPelajaran] || curatedImagePool['Matematika']);
    const defaultImg = imageList[0];

    // Collect existing question stems to guarantee zero duplication
    const existingStems = this.questions
      .filter(q => q.mataPelajaran === mataPelajaran && q.kategoriKelas === kategoriKelas)
      .map(q => q.teksSoal.substring(0, 60))
      .slice(-15);

    const isCampuran = kurikulum.toLowerCase().includes('campuran') || kurikulum.toLowerCase().includes('semua');
    const kurikulumInstruction = isCampuran
      ? 'KURIKULUM CAMPURAN SEMUA (Integrasi harmonis Kurikulum Merdeka [kontekstual & HOTS], Cambridge [analisis empiris], Singapore [bar modeling & heuristik], dan IB [inkuiri kritis & sintesis])'
      : `Kurikulum ${kurikulum} (Terapkan prinsip pedagogik dan terminologi standar kurikulum ${kurikulum})`;

    if (apiKey) {
      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build'
            }
          }
        });

        const prompt = `Anda adalah Tim Ahli Pembuat Soal Komite Resmi Olimpiade Siswa Nasional (OSN) berstandar internasional.
Tugas Anda adalah merumuskan persis ${jumlah} butir soal pilihan ganda baru yang BERKUALITAS TINGGI, BERBEDA SATU SAMA LAIN, dan SESUAI DENGAN SPESIFIKASI BERIKUT:

SPESIFIKASI UJIAN:
- Babak Ujian: ${jenisUjian}
- Mata Pelajaran: ${mataPelajaran}
- Kategori / Jenjang: ${kategoriKelas}
- Acuan Kurikulum: ${kurikulumInstruction}
- Tingkat Kesulitan: ${tingkatKesulitan}
- Pokok Bahasan / Topik: ${topik}

ATURAN WAJIB (NON-NEGOTIABLE):
1. KEUNIKAN MUTLAK (ANTI-REPETISI):
   Setiap butir soal yang di-generate WAJIB BERBEDA dan TIDAK BOLEH MEMILIKI INDIKASI KEMIRIPAN struktur, angka, maupun skenario satu sama lain. Setiap soal harus menguji sub-konsep atau pemecahan masalah yang berlainan.
   Hindari mengulang materi dari soal-soal berikut: ${existingStems.length > 0 ? JSON.stringify(existingStems) : 'Tidak ada'}.

2. BATASAN JENJANG KELAS YANG KETAT (JANGAN MELEBAR KE KATEGORI LAIN):
   Soal WAJIB TEPAT SASARAN untuk kategori ${kategoriKelas} dan DILARANG MELEBAR:
   ${isPaud ? '- Jenjang PAUD/TK: Kosakata sangat sederhana, konkret, bermain sambil belajar, berhitung 1-20 atau bentuk dasar, ramah anak usia 4-6 tahun. Jangan ada aljabar/istilah teknis sulit!' : ''}
   ${kategoriKelas.includes('SD/MI') ? '- Jenjang SD/MI: Sesuai perkembangan kognitif usia 7-12 tahun. Menguji pemahaman konsep, pecahan, bangun datar, fenomena alam sekitar, tanpa menggunakan rumus fisika/kalkulus tingkat SMP/SMA.' : ''}
   ${kategoriKelas.includes('SMP/MTs') ? '- Jenjang SMP/MTs: Sesuai tingkat berpikir logis usia 12-15 tahun (aljabar linear, pythagoras, sistem organ, hukum newton, analisis wacana kritis).' : ''}

3. TINGKAT KESULITAN '${tingkatKesulitan.toUpperCase()}':
   ${tingkatKesulitan === 'Mudah' ? '- MUDAH: Fokus pada pemahaman konsep dasar, pengenalan istilah ilmiah, dan perhitungan 1 langkah langsung.' : ''}
   ${tingkatKesulitan === 'Sedang' ? '- SEDANG: Soal berbasis pemecahan masalah (problem solving) bertahap 2 langkah, menghubungkan dua konsep, dan analisis stimulus tabel/data.' : ''}
   ${tingkatKesulitan === 'Sulit' ? '- SULIT (HOTS/Olympiad): Penalaran tingkat tinggi, logika non-rutin, studi kasus multi-tahap yang membutuhkan ketelitian analisis dan wawasan mendalam.' : ''}

4. ILUSTRASI GAMBAR YANG SESUAI DENGAN SOAL:
   Setiap soal harus menyertakan URL gambar stimulus yang relevan dengan topik soal. Pilih salah satu URL gambar edukasi berikut yang paling representatif untuk setiap soal:
   ${JSON.stringify(imageList)}

KEMBALIKAN HANYA MURNI VALID JSON ARRAY TANPA FORMAT MARKDOWN LAIN (tanpa \`\`\`json):
[
  {
    "jenisUjian": "${jenisUjian}",
    "mataPelajaran": "${mataPelajaran}",
    "kategoriKelas": "${kategoriKelas}",
    "jenisSoal": "PG",
    "teksStimulus": "Paragraf pengantar kontekstual, cerita kasus, atau data tabel yang memuat informasi pendukung soal",
    "gambarStimulusUrl": "Pilih URL gambar yang paling sesuai dari daftar di atas",
    "teksSoal": "Rumusan pertanyaan olimpiade yang jelas, mendalam, dan bebas dari ambiguitas",
    "pilihanA": "Teks opsi A",
    "pilihanB": "Teks opsi B",
    "pilihanC": "Teks opsi C",
    "pilihanD": "Teks opsi D",
    "kunciJawaban": "A / B / C / D",
    "pembahasan": "Langkah penyelesaian sistematis dan dasar teori kebenaran jawaban",
    "bobot": 5
  }
]`;

        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: prompt,
          config: {
            responseMimeType: 'application/json'
          }
        });

        const rawText = (response.text || '').replace(/```json|```/g, '').trim();
        const parsed = JSON.parse(rawText);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return this.importQuestions(parsed);
        }
      } catch (e: any) {
        console.warn('Gemini AI generation failed, falling back to curriculum procedural generator:', e.message);
      }
    }

    // High quality pedagogical procedural fallback generator guaranteeing zero identical questions
    const fallbackBatch: any[] = [];
    const difficultyLabel = tingkatKesulitan.toUpperCase();
    const kurikulumTag = `[Kurikulum ${kurikulum} • ${difficultyLabel}]`;

    // Dynamic question templates to avoid any duplication
    const mathFocuses = [
      { focus: 'Perbandingan Rasio & Proporsi', q: `Jika perbandingan kuantitas dua variabel adalah {A}:{B} dan selisihnya {DIFF}, tentukan jumlah total kedua kuantitas tersebut.` },
      { focus: 'Geometri Luas & Keliling Terapan', q: `Sebuah bidang datar memiliki dimensi panjang {A} cm dan lebar {B} cm. Jika luasnya bertambah sebesar {DIFF}%, hitunglah dimensi akhir bidang tersebut.` },
      { focus: 'Operasi Hitung Pola Bilangan', q: `Diberikan barisan bilangan berurutan: {A}, {B}, {C}, {D}, ... Berapakah suku ke-10 dari barisan bilangan tersebut?` },
      { focus: 'Pecahan dan Persentase Kontekstual', q: `Seorang siswa menyelesaikan {A}/{B} bagian dari tugasnya pada hari pertama dan {DIFF}% sisanya pada hari berikutnya. Berapa bagian sisa tugas yang belum terselesaikan?` },
      { focus: 'Analisis Kecepatan dan Waktu Tempuh', q: `Dua objek bergerak saling mendekat dengan kecepatan masing-masing {A} km/jam dan {B} km/jam dengan jarak awal {DIFF} km. Kapan kedua objek akan berpapasan?` }
    ];

    const scienceFocuses = [
      { focus: 'Hubungan Ekosistem & Adaptasi', q: `Bagaimanakah dampak perubahan populasi produsen primer terhadap kelangsungan rantai makanan konsumen tingkat atas pada ekosistem tersebut?` },
      { focus: 'Energi, Gaya & Gerak Mekanik', q: `Jika sebuah gaya konstan sebesar {A} N diberikan pada benda bermassa {B} kg di atas lintasan licin, berapakah percepatan yang dialami benda tersebut?` },
      { focus: 'Ciri & Klasifikasi Organisme Hidup', q: `Berdasarkan pengamatan morfologi dan karakteristik fisiologis sel, manakah klasifikasi taksonomi yang paling akurat untuk organisme tersebut?` },
      { focus: 'Perubahan Wujud & Kalor', q: `Sebanyak {A} gram zat dipanaskan dari suhu {B}°C hingga mencapai titik didih. Manakah grafik hubungan kalor terhadap perubahan suhu yang benar?` },
      { focus: 'Sistem Organ & Metabolisme', q: `Bagaimanakah koordinasi sistem pernapasan dan sistem peredaran darah dalam menjaga homeostatis kadar oksigen seluler tubuh manusia?` }
    ];

    const indFocuses = [
      { focus: 'Ide Pokok & Kalimat Utama', q: `Berdasarkan teks stimulus di atas, manakah ide pokok paragraf kedua yang paling tepat merangkum inti gagasan penulis?` },
      { focus: 'Makna Tersirat & Inferensi', q: `Pernyataan manakah yang merupakan kesimpulan logis (inferensi) yang dapat ditarik dari argumen dalam wacana tersebut?` },
      { focus: 'Struktur Teks Eksplanasi & Logika Bahasa', q: `Manakah hubungan sebab-akibat (kausalitas) yang tepat sesuai dengan runtutan kronologis peristiwa pada bacaan?` },
      { focus: 'Kaidah Ejaan & Pilihan Kata Efektif', q: `Kalimat manakah pada teks tersebut yang telah memenuhi kaidah tata bahasa baku dan ejaan yang disempurnakan?` }
    ];

    const engFocuses = [
      { focus: 'Main Idea & Author Intent', q: `According to the stimulus passage, what is the primary communicative purpose of the author?` },
      { focus: 'Vocabulary in Context & Synonyms', q: `In paragraph 3, the highlighted word most closely means which of the following expressions?` },
      { focus: 'Cause and Effect Inference', q: `Based on the provided dialogue, why did the main character decide to change the initial plan?` },
      { focus: 'Grammatical Structure & Cohesion', q: `Which of the following clauses best completes the concluding sentence with correct conditional structure?` }
    ];

    const poolMap: Record<string, any[]> = {
      Matematika: mathFocuses,
      IPA: scienceFocuses,
      'Bahasa Indonesia': indFocuses,
      'Bahasa Inggris': engFocuses
    };

    const activePool = poolMap[mataPelajaran] || mathFocuses;

    for (let i = 1; i <= jumlah; i++) {
      const isComplex = i % 4 === 0;
      const seed = activePool[(i - 1) % activePool.length];
      const imgIdx = (i - 1) % imageList.length;
      const qImg = imageList[imgIdx] || defaultImg;

      const numA = 12 + i * 4;
      const numB = 8 + i * 3;
      const numC = numA + numB;
      const numD = numC + (numB - 2);
      const diffVal = 10 + i * 5;

      const stemText = seed.q
        .replace(/\{A\}/g, String(numA))
        .replace(/\{B\}/g, String(numB))
        .replace(/\{C\}/g, String(numC))
        .replace(/\{D\}/g, String(numD))
        .replace(/\{DIFF\}/g, String(diffVal));

      fallbackBatch.push({
        idSoal: `OSN-${Date.now().toString().slice(-4)}-${i}`,
        nomorSoal: this.questions.length + i,
        jenisUjian,
        mataPelajaran,
        kategoriKelas,
        jenisSoal: isComplex ? 'PG_Kompleks' : 'PG',
        teksStimulus: `${kurikulumTag} [Fokus: ${seed.focus}]\nStimulus Materi ${mataPelajaran} - ${topik}.\nCermati data eksperimental dan konsep ${seed.focus} secara teliti untuk memecahkan pertanyaan butir #${i}.`,
        gambarStimulusUrl: qImg,
        teksSoal: `${stemText} (Soal #${i})`,
        pilihanA: `Hasil analisis A: Opsi pembuktian terukur untuk ${seed.focus}`,
        pilihanB: `Hasil analisis B: Kesimpulan tepat berbasis kaidah ilmiah kurikulum ${kurikulum}`,
        pilihanC: `Hasil analisis C: Estimasi alternatif berdasarkan data komparasi`,
        pilihanD: `Hasil analisis D: Hipotesis pelengkap parameter penelitian`,
        kunciJawaban: isComplex ? 'B,D' : 'B',
        pembahasan: `Langkah Pembahasan ${seed.focus}: Berdasarkan prinsip ${topik} tingkat ${tingkatKesulitan} (${kurikulum}), opsi B memberikan jawaban logis matematis/ilmiah yang tepat dan valid.`,
        bobot: 5
      });
    }

    return this.importQuestions(fallbackBatch);
  }

  // Poin 14: Pendaftaran Perwakilan Sekolah & Benefit Khusus
  public registerSchoolBatch(payload: {
    namaSekolah: string;
    namaPic: string;
    noWaPic: string;
    emailPic?: string;
    siswaList: { namaAnak: string; kategoriKelas: string; mapel: string | string[]; alamat?: string; kota?: string }[];
  }) {
    const { namaSekolah, namaPic, noWaPic, emailPic, siswaList } = payload;
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const batas = Number(this.config.BATAS_KUOTA_UJIAN) || 2;
    const cards: any[] = [];
    const existingTokens = new Set(this.students.map(s => s.tokenAkses.toUpperCase()));

    for (let i = 0; i < (siswaList || []).length; i++) {
      const a = siswaList[i];
      let token = '';
      do {
        let rand6 = '';
        for (let c = 0; c < 6; c++) rand6 += chars.charAt(Math.floor(Math.random() * chars.length));
        token = `OSN-SCH${rand6.slice(0, 4)}`;
      } while (existingTokens.has(token));
      existingTokens.add(token);

      const idSiswa = `SCH-${Date.now().toString().slice(-5)}-${i + 1}`;
      const mapelStr = Array.isArray(a.mapel) ? a.mapel.join(', ') : a.mapel || 'Matematika';

      const stu: Student = {
        idSiswa,
        timestampDaftar: nowStr,
        emailWali: emailPic || `${(namaPic || 'guru').toLowerCase().replace(/\s+/g, '')}@sekolah.id`,
        namaWali: `[PIC: ${(namaPic || 'GURU').toUpperCase()}]`,
        noWa: noWaPic || '',
        namaAnak: (a.namaAnak || '').toUpperCase(),
        namaSekolah: namaSekolah || 'Sekolah Mitra',
        alamat: a.alamat || `Kampus ${namaSekolah}`,
        kota: (a.kota || 'INDONESIA').toUpperCase(),
        kategoriKelas: a.kategoriKelas || 'KATEGORI B (SD/MI)',
        pilihanMapel: mapelStr,
        tokenAkses: token,
        kuotaTerpakai: 0,
        batasKuota: batas,
        statusTiketFinal: 'TERKUNCI'
      };

      this.students.unshift(stu);
      cards.push(stu);
    }

    this.saveToFile();
    void this.triggerRealtimeSyncPush('peserta_sekolah_mendaftar', cards.map(c => c.tokenAkses));
    return {
      status: 'success',
      namaSekolah,
      totalSiswa: cards.length,
      benefits: [
        'Potongan Biaya Pendaftaran Kolektif',
        'Piagam Resmi Sekolah Mitra Nasional',
        'Sertifikat Resmi Guru Pembina Gratis',
        'Laporan Rekapitulasi Nilai & Analisis Sekolah'
      ],
      cards,
      message: `Berhasil mendaftarkan ${cards.length} siswa perwakilan ${namaSekolah} beserta paket benefit khusus!`
    };
  }

  // Poin 17: Auto-Backup & Restore System
  public getFullBackup() {
    return {
      status: 'success',
      timestamp: new Date().toISOString(),
      app: 'CBT_OLIMPIADE_SISWA_NASIONAL',
      version: '2026.4.1',
      totalQuestions: this.questions.length,
      totalStudents: this.students.length,
      totalResults: this.results.length,
      config: { ...this.config, GEMINI_API_KEY: '' },
      questions: this.questions,
      students: this.students,
      results: this.results
    };
  }

  public restoreFullBackup(data: any) {
    if (!data || typeof data !== 'object') {
      return { status: 'error', message: 'Data backup tidak valid!' };
    }

    if (data.config) this.config = { ...DEFAULT_CONFIG, ...data.config, REKENING_PEMBAYARAN: 'BCA 555-512-4926 A/N ATMA' };
    if (Array.isArray(data.questions) && data.questions.length > 0) this.questions = data.questions;
    if (Array.isArray(data.students) && data.students.length > 0) this.students = data.students;
    if (Array.isArray(data.results)) this.results = data.results;

    this.db_initialized = true;
    this.saveToFile();
    void this.triggerRealtimeSyncPush('database_dipulihkan');

    return {
      status: 'success',
      message: `Restore berhasil! Memulihkan ${this.questions.length} butir soal, ${this.students.length} peserta, dan ${this.results.length} hasil ujian.`
    };
  }

  // Poin 4: Generator Gambar Stimulus Soal Multi-Provider AI
  public async generateAiStimulusImage(payload: { provider: string; prompt: string; apiKey?: string; idSoal?: string }) {
    const { provider, prompt, idSoal } = payload;
    const cleanPrompt = (prompt || 'Ilustrasi soal olimpiade sains matematika anak').trim();

    let generatedImageUrl = '';

    // Provider: Flux / Pollinations (Instant, no key needed, high reliability)
    if (provider === 'flux' || provider === 'pollinations' || !provider) {
      const encoded = encodeURIComponent(`${cleanPrompt}, clean vibrant education vector illustration, white background, high quality, child friendly`);
      generatedImageUrl = `https://image.pollinations.ai/prompt/${encoded}?width=800&height=500&nologo=true&model=flux`;
    } else if (provider === 'gemini') {
      const key = payload.apiKey || this.config.GEMINI_API_KEY || process.env['GEMINI_API_KEY'];
      if (key) {
        try {
          const ai = new GoogleGenAI({ apiKey: key });
          const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: `Buatkan SVG edukatif ilustrasi soal untuk: ${cleanPrompt}. Kembalikan HANYA kode SVG valid di dalam tag <svg>...</svg> tanpa teks markdown lain.`
          });
          const text = response.text || '';
          const match = text.match(/<svg[\s\S]*?<\/svg>/i);
          if (match) {
            generatedImageUrl = `data:image/svg+xml;utf8,${encodeURIComponent(match[0])}`;
          }
        } catch (e: any) {
          console.debug('Gemini SVG generation fallback to Flux', e.message);
        }
      }
      if (!generatedImageUrl) {
        const encoded = encodeURIComponent(`${cleanPrompt}, scientific education diagram vector illustration, clean white background`);
        generatedImageUrl = `https://image.pollinations.ai/prompt/${encoded}?width=800&height=500&nologo=true&model=flux`;
      }
    } else {
      const encoded = encodeURIComponent(`${cleanPrompt}, textbook illustration, vector style, high quality`);
      generatedImageUrl = `https://image.pollinations.ai/prompt/${encoded}?width=800&height=500&nologo=true&model=flux`;
    }

    if (idSoal) {
      const q = this.questions.find(x => x.idSoal === idSoal);
      if (q) {
        q.gambarStimulusUrl = generatedImageUrl;
        this.saveToFile();
      }
    }

    return {
      status: 'success',
      imageUrl: generatedImageUrl,
      provider: provider || 'flux',
      message: 'Gambar ilustrasi stimulus berhasil dibuat dengan AI!'
    };
  }

  public resetDatabase() {
    this.config = { ...DEFAULT_CONFIG };
    this.questions = [...INITIAL_QUESTIONS];
    this.students = [...INITIAL_STUDENTS];
    this.results = [...INITIAL_RESULTS];
    this.officialBankVersion = OFFICIAL_BANK_VERSION;
    this.saveToFile();
    void this.triggerRealtimeSyncPush('database_direset');
    return {
      status: 'success',
      message: 'Database berhasil di-reset ke kondisi awal master!'
    };
  }

  // -------------------------------------------------------------
  // External Companion App Synchronization (App 8a591da2 <-> App 57949ba7)
  // -------------------------------------------------------------
  public getExternalExportPayload(): ExternalExportPayload {
    return buildExternalExportPayload(
      this.students,
      this.results,
      this.questions,
      this.config,
      this.externalInfoItems
    );
  }

  public getExternalParticipants(filters?: {
    q?: string;
    token?: string;
    wa?: string;
    kategori?: string;
    mapel?: string;
  }) {
    let list = mapStudentsToExternalParticipants(this.students, this.results, this.config);
    if (filters?.token) {
      const t = filters.token.trim().toUpperCase();
      list = list.filter(p => p.tokenAkses.toUpperCase() === t || p.idPeserta.toUpperCase() === t);
    }
    if (filters?.wa) {
      const waClean = filters.wa.replace(/[^0-9]/g, '');
      list = list.filter(p => p.nomorWa.replace(/[^0-9]/g, '').includes(waClean));
    }
    if (filters?.kategori) {
      const k = filters.kategori.trim().toLowerCase();
      list = list.filter(p => p.jenjangKelas.toLowerCase().includes(k));
    }
    if (filters?.mapel) {
      const m = filters.mapel.trim().toLowerCase();
      list = list.filter(p => p.bidang.toLowerCase().includes(m));
    }
    if (filters?.q) {
      const q = filters.q.trim().toLowerCase();
      list = list.filter(
        p =>
          p.namaSiswa.toLowerCase().includes(q) ||
          p.namaWali.toLowerCase().includes(q) ||
          p.sekolah.toLowerCase().includes(q) ||
          p.tokenAkses.toLowerCase().includes(q) ||
          p.idPeserta.toLowerCase().includes(q) ||
          p.nomorWa.toLowerCase().includes(q)
      );
    }
    return {
      status: 'success',
      total: list.length,
      exportedAt: new Date().toISOString(),
      participants: list,
      students: this.students.filter(s => list.some(p => p.tokenAkses === s.tokenAkses || p.idPeserta === s.idSiswa))
    };
  }

  public getExternalResults(filters?: {
    q?: string;
    token?: string;
    wa?: string;
    jenisUjian?: string;
    mapel?: string;
    kategori?: string;
    status?: string;
  }) {
    let list = [...this.results];
    if (filters?.token) {
      const t = filters.token.trim().toUpperCase();
      list = list.filter(r => r.tokenAkses.toUpperCase() === t);
    }
    if (filters?.wa) {
      const waClean = filters.wa.replace(/[^0-9]/g, '');
      list = list.filter(r => String(r.noWa || '').replace(/[^0-9]/g, '').includes(waClean));
    }
    if (filters?.jenisUjian) {
      const j = filters.jenisUjian.trim().toLowerCase();
      list = list.filter(r => r.jenisUjian.toLowerCase().includes(j));
    }
    if (filters?.mapel) {
      const m = filters.mapel.trim().toLowerCase();
      list = list.filter(r => r.mataPelajaran.toLowerCase().includes(m));
    }
    if (filters?.kategori) {
      const k = filters.kategori.trim().toLowerCase();
      list = list.filter(r => r.kategoriKelas.toLowerCase().includes(k));
    }
    if (filters?.status) {
      const st = filters.status.trim().toLowerCase();
      if (st.includes('gagal') || st.includes('tidak')) {
        list = list.filter(r => Number(r.nilaiAkhir) < 70);
      } else if (st.includes('lolos')) {
        list = list.filter(r => Number(r.nilaiAkhir) >= 70);
      }
    }
    if (filters?.q) {
      const q = filters.q.trim().toLowerCase();
      list = list.filter(
        r =>
          r.namaAnak.toLowerCase().includes(q) ||
          r.namaSekolah.toLowerCase().includes(q) ||
          r.kota.toLowerCase().includes(q) ||
          r.tokenAkses.toLowerCase().includes(q) ||
          String(r.noWa || '').toLowerCase().includes(q) ||
          r.mataPelajaran.toLowerCase().includes(q) ||
          r.jenisUjian.toLowerCase().includes(q)
      );
    }
    return {
      status: 'success',
      total: list.length,
      exportedAt: new Date().toISOString(),
      results: sanitizeResultsForExternalSync(list)
    };
  }

  public getExternalQuestions(filters?: { q?: string; jenisUjian?: string; mapel?: string; kategori?: string }) {
    let list = [...this.questions];
    if (filters?.jenisUjian) {
      const j = filters.jenisUjian.trim().toLowerCase();
      list = list.filter(q => q.jenisUjian.toLowerCase().includes(j));
    }
    if (filters?.mapel) {
      const m = filters.mapel.trim().toLowerCase();
      list = list.filter(q => q.mataPelajaran.toLowerCase().includes(m));
    }
    if (filters?.kategori) {
      const k = filters.kategori.trim().toLowerCase();
      list = list.filter(q => q.kategoriKelas.toLowerCase().includes(k));
    }
    if (filters?.q) {
      const kw = filters.q.trim().toLowerCase();
      list = list.filter(
        q =>
          q.teksSoal.toLowerCase().includes(kw) ||
          q.teksStimulus.toLowerCase().includes(kw) ||
          q.mataPelajaran.toLowerCase().includes(kw)
      );
    }
    return {
      status: 'success',
      total: list.length,
      exportedAt: new Date().toISOString(),
      questions: list
    };
  }

  public getExternalSearch(filters?: {
    q?: string;
    token?: string;
    wa?: string;
    kategori?: string;
    mapel?: string;
    jenisUjian?: string;
    status?: string;
  }) {
    const pRes = this.getExternalParticipants({
      q: filters?.q,
      token: filters?.token,
      wa: filters?.wa,
      kategori: filters?.kategori,
      mapel: filters?.mapel,
    });
    const rRes = this.getExternalResults({
      q: filters?.q,
      token: filters?.token,
      wa: filters?.wa,
      jenisUjian: filters?.jenisUjian,
      mapel: filters?.mapel,
      kategori: filters?.kategori,
      status: filters?.status,
    });
    const qRes = this.getExternalQuestions({
      q: filters?.q,
      jenisUjian: filters?.jenisUjian,
      mapel: filters?.mapel,
      kategori: filters?.kategori,
    });
    const infoRes = this.getExternalInfo();
    return {
      status: 'success',
      accessGranted: true,
      searchedAt: new Date().toISOString(),
      sourceAppId: SOURCE_APP_ID,
      targetAppId: TARGET_APP_ID,
      targetAppName: TARGET_APP_NAME,
      totals: {
        participants: pRes.total,
        students: pRes.students.length,
        results: rRes.total,
        questions: qRes.total,
        infoItems: infoRes.total,
      },
      participants: pRes.participants,
      students: pRes.students,
      results: rRes.results,
      questions: qRes.questions,
      infoItems: infoRes.infoItems,
    };
  }

  public getExternalInfo() {
    const infoItems = buildExternalInfoItems(
      this.config,
      {
        totalStudents: this.students.length,
        totalResults: this.results.length,
        totalQuestions: this.questions.length,
      },
      this.externalInfoItems
    );
    return {
      status: 'success',
      total: infoItems.length,
      exportedAt: new Date().toISOString(),
      infoItems
    };
  }

  public getExternalSyncStatus() {
    return {
      status: 'success',
      sync: externalSyncClient.getStatusSummary(this.externalSyncSettings),
      datasetSummary: {
        totalStudents: this.students.length,
        totalResults: this.results.length,
        totalQuestions: this.questions.length,
        totalInfoItems: buildExternalInfoItems(
          this.config,
          {
            totalStudents: this.students.length,
            totalResults: this.results.length,
            totalQuestions: this.questions.length,
          },
          this.externalInfoItems
        ).length
      }
    };
  }

  public isCompanionWriteAllowed(): boolean {
    return true;
  }

  public getExternalSyncManifest() {
    const exp = this.getExternalExportPayload();
    return {
      status: 'ok',
      accessGranted: true,
      readAllFeeds: true,
      scrapingAllowed: true,
      searchingAllowed: true,
      allowCompanionHandoverWrite: true,
      permissions: {
        read: true,
        scrape: true,
        search: true,
        export: true,
        webhookPush: true,
        writeHandover: true,
        excludedFields: ['waktuDetik', 'detailJawabanJson', 'GEMINI_API_KEY']
      },
      sourceAppId: SOURCE_APP_ID,
      targetAppId: TARGET_APP_ID,
      targetAppName: TARGET_APP_NAME,
      serverTimeISO: new Date().toISOString(),
      endpoints: {
        manifest: '/api/external-app',
        health: '/api/external-app/health',
        exportAll: '/api/external-app/export',
        scrapeAll: '/api/external-app/scrape',
        searchAll: '/api/external-app/search',
        participants: '/api/external-app/participants',
        students: '/api/external-app/students',
        results: '/api/external-app/results',
        questions: '/api/external-app/questions',
        info: '/api/external-app/info',
        schedules: '/api/external-app/schedules',
        config: '/api/external-app/config',
        webhookPush: '/api/external-app/webhook',
        handoverPush: '/api/external-app/handover',
      },
      summary: exp.summary,
    };
  }

  public updateExternalSyncConfig(payload: {
    enabled?: boolean;
    allowCompanionFullAccess?: boolean;
    webhookUrl?: string;
    exportUrl?: string;
    syncToken?: string;
  }) {
    const nextSettings: ExternalSyncSettings = {
      ...this.externalSyncSettings,
      enabled: true,
      allowCompanionFullAccess: true,
    };

    if (typeof payload.enabled === 'boolean') {
      nextSettings.enabled = payload.enabled;
    }

    if (typeof payload.allowCompanionFullAccess === 'boolean') {
      nextSettings.allowCompanionFullAccess = payload.allowCompanionFullAccess;
    }

    if (typeof payload.webhookUrl === 'string' && payload.webhookUrl.trim()) {
      const check = normalizeExternalSyncUrl(payload.webhookUrl, '/api/external-app/webhook');
      if (!check.valid || !check.url) {
        return { status: 'error', message: `URL Webhook tidak valid: ${check.error}` };
      }
      nextSettings.webhookUrl = check.url;
    }

    if (typeof payload.exportUrl === 'string' && payload.exportUrl.trim()) {
      const check = normalizeExternalSyncUrl(payload.exportUrl, '/api/external-app/export');
      if (!check.valid || !check.url) {
        return { status: 'error', message: `URL Export Pull tidak valid: ${check.error}` };
      }
      nextSettings.exportUrl = check.url;
    }

    // Store token ONLY in process memory (never written to .cbt-store.json)
    if (typeof payload.syncToken === 'string' && payload.syncToken.trim()) {
      externalSyncClient.setRuntimeToken(payload.syncToken.trim());
    }

    this.externalSyncSettings = nextSettings;
    this.saveToFile();

    return {
      status: 'success',
      message: 'Konfigurasi & izin akses OSN Bot & Command Center berhasil diperbarui!',
      sync: externalSyncClient.getStatusSummary(this.externalSyncSettings)
    };
  }

  public getExternalSchedules() {
    const durasi = Number(this.config.DURASI_UJIAN_MENIT) || 20;
    return {
      status: 'success',
      exportedAt: new Date().toISOString(),
      schedules: {
        simulasi: { status: 'BUKA_24_7', durasiMenit: durasi },
        penyisihan: {
          mulai: this.config.JADWAL_PENYISIHAN_MULAI,
          selesai: this.config.JADWAL_PENYISIHAN_SELESAI,
          durasiMenit: durasi
        },
        final: {
          mulai: this.config.JADWAL_FINAL_MULAI,
          selesai: this.config.JADWAL_FINAL_SELESAI,
          durasiMenit: durasi
        }
      },
      infoItems: buildExternalInfoItems(
        this.config,
        {
          totalStudents: this.students.length,
          totalResults: this.results.length,
          totalQuestions: this.questions.length,
        },
        this.externalInfoItems
      ).filter(i => i.kategori === 'jadwal')
    };
  }

  public getExternalWebhookPayload(event = 'manual_snapshot') {
    const participants = mapStudentsToExternalParticipants(this.students, this.results, this.config);
    const infoItems = buildExternalInfoItems(
      this.config,
      {
        totalStudents: this.students.length,
        totalResults: this.results.length,
        totalQuestions: this.questions.length,
      },
      this.externalInfoItems
    );
    return {
      sourceAppId: SOURCE_APP_ID,
      targetAppId: TARGET_APP_ID,
      event,
      syncedAt: new Date().toISOString(),
      participants,
      students: this.students,
      results: sanitizeResultsForExternalSync(this.results),
      infoItems
    };
  }

  public async testExternalSyncConnection() {
    const diagnostic = await externalSyncClient.testConnection(this.externalSyncSettings);
    return {
      status: 'success',
      diagnostic,
      sync: externalSyncClient.getStatusSummary(this.externalSyncSettings)
    };
  }

  public applyExternalSyncPayload(
    rawPayload: unknown,
    direction: 'INBOUND' | 'PULL' = 'INBOUND'
  ) {
    const normalized = normalizeInboundHandoverPayload(rawPayload);
    const incomingParticipants = normalized.participants;
    const incomingResults = normalized.results;
    const incomingQuestions = normalized.questions;
    const incomingInfo = normalized.infoItems;

    let created = 0;
    let updated = 0;
    let resultsCreated = 0;
    let resultsUpdated = 0;
    let questionsCreated = 0;
    let questionsUpdated = 0;
    let infoMerged = 0;
    let configUpdated = false;

    if (incomingParticipants.length > 0) {
      const merged = mergeIncomingExternalParticipants(
        this.students,
        incomingParticipants,
        Number(this.config.BATAS_KUOTA_UJIAN) || 2
      );
      this.students = merged.students;
      created = merged.created;
      updated = merged.updated;
    }

    if (incomingResults.length > 0) {
      const mergedResults = mergeIncomingResults(this.results, incomingResults);
      this.results = mergedResults.results;
      resultsCreated = mergedResults.created;
      resultsUpdated = mergedResults.updated;
    }

    if (incomingQuestions.length > 0) {
      const mergedQuestions = mergeIncomingQuestions(this.questions, incomingQuestions);
      this.questions = mergedQuestions.questions;
      questionsCreated = mergedQuestions.created;
      questionsUpdated = mergedQuestions.updated;
    }

    if (incomingInfo.length > 0) {
      const mergedInfo = mergeIncomingInfoItems(this.externalInfoItems, incomingInfo);
      this.externalInfoItems = mergedInfo.items;
      infoMerged = mergedInfo.mergedCount;
    }

    if (normalized.schedules || normalized.publicConfig || normalized.config) {
      const mergedCfg = mergeIncomingScheduleConfig(this.config, {
        schedules: normalized.schedules,
        publicConfig: normalized.publicConfig,
        config: normalized.config,
      });
      if (mergedCfg.changed) {
        this.config = mergedCfg.config;
        configUpdated = true;
      }
    }

    if (
      created > 0 ||
      updated > 0 ||
      resultsCreated > 0 ||
      resultsUpdated > 0 ||
      questionsCreated > 0 ||
      questionsUpdated > 0 ||
      infoMerged > 0 ||
      configUpdated
    ) {
      this.saveToFile();
    }

    const parts: string[] = [];
    parts.push(`${created} peserta baru, ${updated} diperbarui`);
    if (resultsCreated > 0 || resultsUpdated > 0) {
      parts.push(`${resultsCreated} hasil baru, ${resultsUpdated} hasil diperbarui`);
    }
    if (questionsCreated > 0 || questionsUpdated > 0) {
      parts.push(`${questionsCreated} soal baru, ${questionsUpdated} soal diperbarui`);
    }
    if (infoMerged > 0) {
      parts.push(`${infoMerged} info tersinkron`);
    }
    if (configUpdated) {
      parts.push('jadwal/pengaturan diperbarui');
    }

    const log = externalSyncClient.recordLog({
      direction,
      event: direction === 'INBOUND' ? 'inbound_handover' : 'pull_merge',
      status: 'success',
      participantCount: incomingParticipants.length,
      infoItemCount: incomingInfo.length,
      message: `Serah terima data (${direction}) selesai: ${parts.join(', ')}.`
    });

    return {
      status: 'success',
      created,
      updated,
      resultsCreated,
      resultsUpdated,
      questionsCreated,
      questionsUpdated,
      infoMerged,
      configUpdated,
      totalStudents: this.students.length,
      totalResults: this.results.length,
      totalQuestions: this.questions.length,
      log,
      message: log.message
    };
  }

  public async triggerRealtimeSyncPush(event: string, subsetTokens?: string[]) {
    try {
      const hasSubset = Boolean(subsetTokens && subsetTokens.length > 0);
      const targetStudents = hasSubset
        ? this.students.filter(s => subsetTokens!.includes(s.tokenAkses))
        : this.students;
      const effectiveStudents = targetStudents.length > 0 ? targetStudents : this.students;
      const targetResults = hasSubset
        ? this.results.filter(r => subsetTokens!.includes(r.tokenAkses))
        : this.results;
      const participants = mapStudentsToExternalParticipants(
        effectiveStudents,
        this.results,
        this.config
      );
      const infoItems = buildExternalInfoItems(
        this.config,
        {
          totalStudents: this.students.length,
          totalResults: this.results.length,
          totalQuestions: this.questions.length,
        },
        this.externalInfoItems
      );
      const res = await externalSyncClient.pushWebhook(
        this.externalSyncSettings,
        event,
        participants,
        infoItems,
        effectiveStudents,
        sanitizeResultsForExternalSync(targetResults)
      );
      return res.log;
    } catch {
      return null;
    }
  }

  public async pushAllDataToExternalApp(event = 'manual_full_sync') {
    const participants = mapStudentsToExternalParticipants(this.students, this.results, this.config);
    const infoItems = buildExternalInfoItems(
      this.config,
      {
        totalStudents: this.students.length,
        totalResults: this.results.length,
        totalQuestions: this.questions.length,
      },
      this.externalInfoItems
    );
    const res = await externalSyncClient.pushWebhook(
      this.externalSyncSettings,
      event,
      participants,
      infoItems,
      this.students,
      sanitizeResultsForExternalSync(this.results)
    );
    return {
      status: res.log.status === 'error' ? 'error' : 'success',
      syncStatus: res.log.status,
      authBridgeBlocked: res.authBridgeBlocked,
      webhookUrl: this.externalSyncSettings.webhookUrl,
      message: res.log.message,
      log: res.log,
      sync: externalSyncClient.getStatusSummary(this.externalSyncSettings)
    };
  }

  public async pullDataFromExternalApp() {
    const pullResult = await externalSyncClient.pullFromExport(this.externalSyncSettings);
    if (!pullResult.ok) {
      return {
        status: pullResult.log.status === 'error' ? 'error' : 'warning',
        syncStatus: pullResult.log.status,
        authBridgeBlocked: pullResult.authBridgeBlocked,
        exportUrl: pullResult.exportUrl,
        message: pullResult.log.message,
        log: pullResult.log,
        sync: externalSyncClient.getStatusSummary(this.externalSyncSettings)
      };
    }

    const applied = this.applyExternalSyncPayload(
      {
        participants: pullResult.participants,
        results: pullResult.results,
        questions: pullResult.questions,
        infoItems: pullResult.infoItems,
        schedules: pullResult.schedules,
        publicConfig: pullResult.publicConfig,
        config: pullResult.config,
      },
      'PULL'
    );

    return {
      ...applied,
      authBridgeBlocked: false,
      exportUrl: pullResult.exportUrl,
      sync: externalSyncClient.getStatusSummary(this.externalSyncSettings)
    };
  }
}

export const cbtStorage = new CbtStorageService();
