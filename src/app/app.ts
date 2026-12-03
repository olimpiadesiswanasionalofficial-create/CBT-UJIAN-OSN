import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  OnDestroy,
  inject,
  signal,
  computed,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, Validators, FormArray, FormGroup } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { CbtService, Question, Student, ExamResult, SystemConfig, ExternalSyncDiagnostic, ExternalSyncStatusResponse, formatWaktuDaftar, hitungRekapUjian } from './services/cbt';
import { MetaPixelService } from './services/meta-pixel.service';
import { FINAL_TICKET_PRICE_IDR, OFFICIAL_FINAL_TICKET_BANK, shouldTrackFinalPurchase } from './services/meta-pixel-events';
import { BRAND_LOGOS, WA_TEMPLATES } from './constants/brand';
import { countAnsweredQuestions, shouldAutoPromptFinishExam } from './utils/exam-completion';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import html2canvas from 'html2canvas-pro';
import * as QRCode from 'qrcode';

type PortalRole = 'SISWA' | 'REGISTER' | 'ADMIN';
type AdminTab = 'REKAP' | 'PESERTA' | 'SOAL' | 'CONFIG' | 'META';
type RekapSegment = 'ALL' | 'Simulasi Ujian' | 'Babak Penyisihan' | 'Babak Final';

@Component({
  selector: 'app-root',
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App implements OnInit, OnDestroy {
  private cbtService = inject(CbtService);
  private fb = inject(FormBuilder);
  private sanitizer = inject(DomSanitizer);
  readonly metaPixelService = inject(MetaPixelService);

  readonly finalAccessPurchaseBadge = signal<{ nama: string; nominal: string; waktu: string } | null>(null);

  // Mandatory Time & Scoring Utilities
  readonly formatWaktuDaftar = formatWaktuDaftar;
  readonly hitungRekapUjian = hitungRekapUjian;

  // SVGs
  readonly osnMascotSvg: SafeHtml = this.sanitizer.bypassSecurityTrustHtml(BRAND_LOGOS.osnMascotSVG);
  readonly lkpShieldSvg: SafeHtml = this.sanitizer.bypassSecurityTrustHtml(BRAND_LOGOS.lkpShieldSVG);
  readonly lkpStampSvg: SafeHtml = this.sanitizer.bypassSecurityTrustHtml(BRAND_LOGOS.lkpStampSVG);

  // Main UI Screen state
  readonly activeScreen = signal<'PORTAL' | 'EXAM' | 'ADMIN'>('PORTAL');
  readonly activePortalRole = signal<PortalRole>('SISWA');
  readonly activeAdminTab = signal<AdminTab>('REKAP');
  readonly rekapSegment = signal<RekapSegment>('ALL');

  // Alert & Toast Notifications
  readonly portalAlert = signal<{ text: string; isError: boolean } | null>(null);
  readonly adminToast = signal<{ text: string; isError: boolean } | null>(null);

  // System & Public Config
  readonly systemConfig = signal<SystemConfig>({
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
    CUSTOM_HTML_META: '',
    CERT_BG_SIMULASI: '',
    CERT_BG_PENYISIHAN: '',
    CERT_BG_FINAL: ''
  });

  // Student Exam Session State
  readonly currentStudent = signal<Student | null>(null);
  readonly examQuestions = signal<Question[]>([]);
  readonly currentQuestionIndex = signal<number>(0);
  readonly studentAnswers = signal<Record<string, any>>({});
  readonly examTimerSeconds = signal<number>(1200);
  readonly initialExamSeconds = signal<number>(1200);
  readonly violationCount = signal<number>(0);
  readonly examActive = signal<boolean>(false);
  readonly isWindowBlurred = signal<boolean>(false);

  // Poin 2: Text-To-Speech (TTS) Suara Ramah Anak per-soal
  readonly speakingQuestionId = signal<string | null>(null);

  // Modals state
  readonly showScheduleModal = signal<boolean>(false);
  readonly scheduleModalData = signal<{ title: string; desc: string; countdownStr: string } | null>(null);
  readonly showFinalLockedModal = signal<boolean>(false);
  readonly finalLockedData = signal<{ studentName: string; token: string } | null>(null);
  readonly showEditResultModal = signal<boolean>(false);
  readonly showAiGeneratorModal = signal<boolean>(false);
  readonly showBatchCardsModal = signal<boolean>(false);
  readonly registeredCards = signal<any[]>([]);
  readonly showTabWarningModal = signal<boolean>(false);
  readonly showConfirmSubmitModal = signal<boolean>(false);
  readonly showResultModal = signal<boolean>(false);
  readonly lastReceipt = signal<any | null>(null);

  // Poin 11 & 12: Mismatch Registration Modal
  readonly showMismatchModal = signal<boolean>(false);
  readonly mismatchModalData = signal<{ message: string; kategoriTerdaftar: string; mapelTerdaftar: string } | null>(null);

  // Poin 14: Modal Pendaftaran Perwakilan Sekolah & Benefit Khusus
  readonly showSchoolRegisterModal = signal<boolean>(false);
  readonly schoolRegForm = this.fb.group({
    namaSekolah: ['', Validators.required],
    namaPic: ['', Validators.required],
    noWaPic: ['', Validators.required],
    emailPic: ['', [Validators.required, Validators.email]]
  });
  readonly schoolSiswaArray: FormArray<FormGroup> = this.fb.array<FormGroup>([]);

  // Poin 17: Modal Backup & Restore Data
  readonly showBackupModal = signal<boolean>(false);

  // Poin 18: Modal Publik Cek Data Peserta Lolos & Data Juara (7 Kolom Sensitif Disembunyikan)
  readonly showPublicWinnersModal = signal<boolean>(false);
  readonly publicSearchKeyword = signal<string>('');
  readonly publicFilterJenjang = signal<string>('ALL');
  readonly publicFilterMapel = signal<string>('ALL');

  // Poin 4: Generator Stimulus Gambar Multi-Provider AI
  readonly showAiImageModal = signal<boolean>(false);
  readonly isGeneratingAiImage = signal<boolean>(false);
  readonly generatedAiImageUrl = signal<string>('');
  readonly aiImageForm = this.fb.group({
    provider: ['flux', Validators.required],
    prompt: ['', Validators.required],
    apiKey: [''],
    targetForm: ['edit'] // 'edit' | 'manual'
  });

  // Admin Data State
  readonly adminResults = signal<ExamResult[]>([]);
  readonly adminStudents = signal<Student[]>([]);
  readonly adminQuestions = signal<Question[]>([]);
  readonly selectedResultIds = signal<string[]>([]);
  readonly selectedStudentRows = signal<number[]>([]);
  readonly selectedStudentTokens = signal<string[]>([]);
  readonly selectedQuestionIds = signal<string[]>([]);
  readonly deleteConfirmModal = signal<{
    title: string;
    subtitle: string;
    badge?: string;
    itemDetails: { label: string; value: string }[];
    warningNote?: string;
    confirmButtonText: string;
    onConfirm: () => void;
  } | null>(null);
  readonly showReportPreviewModal = signal<boolean>(false);
  readonly rekapFilterMapel = signal<string>('ALL');
  readonly rekapFilterKategori = signal<string>('ALL');
  readonly rekapSearchKeyword = signal<string>('');
  readonly pesertaSearchKeyword = signal<string>('');
  readonly dataBoosterCount = signal<number>(0);
  readonly selectedWaTemplateId = signal<string>('1');
  readonly selectedCertStage = signal<string>('Babak Penyisihan');

  // Sub-Tab 2: Filter Tanggal Pendaftaran, Kategori, Mapel
  readonly studentFilterStartDate = signal<string>('');
  readonly studentFilterEndDate = signal<string>('');
  readonly studentFilterKategori = signal<string>('ALL');
  readonly studentFilterMapel = signal<string>('ALL');

  // Sub-Tab 2: Modal Detail Siswa & Edit Siswa
  readonly showStudentDetailModal = signal<boolean>(false);
  readonly selectedStudentDetail = signal<Student | null>(null);
  readonly showEditStudentModal = signal<boolean>(false);

  // Sub-Tab 3: Modal Edit Soal & Preview Gambar Lightbox
  readonly showEditQuestionModal = signal<boolean>(false);
  readonly previewImageModalUrl = signal<string | null>(null);
  readonly previewImageModalTitle = signal<string>('');
  readonly questionFilterBabak = signal<string>('ALL');
  readonly questionFilterMapel = signal<string>('ALL');
  readonly questionFilterKategori = signal<string>('ALL');
  readonly questionSearchKeyword = signal<string>('');
  readonly questionPage = signal<number>(1);
  readonly questionPageSize = 50;

  // AI Generator: Multi-Topic State
  readonly selectedTopics = signal<string[]>([]);

  // Timers & Polling
  private examIntervalId: any = null;
  private scheduleCountdownIntervalId: any = null;
  private adminAutoSyncIntervalId: any = null;

  // Forms
  readonly studentLoginForm = this.fb.group({
    jenisUjian: ['Babak Penyisihan', Validators.required],
    mataPelajaran: ['Matematika', Validators.required],
    kategoriKelas: ['KATEGORI B (SD/MI)', Validators.required],
    nama: ['', Validators.required],
    noWa: ['', Validators.required]
  });

  readonly adminLoginForm = this.fb.group({
    username: ['', Validators.required],
    password: ['', Validators.required]
  });

  readonly batchRegWaliForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    nama: ['', Validators.required],
    noWa: ['', Validators.required],
    kota: ['', Validators.required],
    alamat: ['', Validators.required]
  });

  readonly batchAnakFormArray: FormArray<FormGroup> = this.fb.array<FormGroup>([]);

  readonly editResultForm = this.fb.group({
    rowIndex: [0, Validators.required],
    idHasil: [''],
    namaPeserta: [''],
    nilaiAkhir: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
    totalBenar: [0, [Validators.required, Validators.min(0)]],
    totalSalah: [0, [Validators.required, Validators.min(0)]],
    waktuMenit: [0, [Validators.required, Validators.min(0)]],
    waktuDetik: [0, [Validators.required, Validators.min(0), Validators.max(59)]]
  });

  readonly manualQuestionForm = this.fb.group({
    nomorSoal: [6, Validators.required],
    jenisUjian: ['Babak Penyisihan', Validators.required],
    jenisSoal: ['PG', Validators.required],
    mataPelajaran: ['Matematika', Validators.required],
    kategoriKelas: ['KATEGORI B (SD/MI)', Validators.required],
    bobot: [5, Validators.required],
    teksStimulus: [''],
    gambarStimulusUrl: [''],
    teksSoal: ['', Validators.required],
    gambarSoalUrl: [''],
    pilihanA: ['', Validators.required],
    pilihanB: ['', Validators.required],
    pilihanC: ['', Validators.required],
    pilihanD: ['', Validators.required],
    kunciJawaban: ['A', Validators.required],
    pembahasan: ['', Validators.required]
  });

  readonly aiGenForm = this.fb.group({
    jenisUjian: ['Babak Penyisihan', Validators.required],
    mataPelajaran: ['Matematika', Validators.required],
    kategoriKelas: ['KATEGORI B (SD/MI)', Validators.required],
    kurikulum: ['Kurikulum Merdeka', Validators.required],
    tingkatKesulitan: ['Sedang', Validators.required],
    topik: ['', Validators.required],
    jumlah: [5, [Validators.required, Validators.min(1), Validators.max(20)]]
  });

  readonly aiPasteJsonControl = this.fb.control('');

  readonly configForm = this.fb.group({
    antiCheatEnabled: [true],
    penyisihanMulai: ['2026-01-01T00:00', Validators.required],
    penyisihanSelesai: ['2027-12-31T23:59', Validators.required],
    finalMulai: ['2026-01-01T00:00', Validators.required],
    finalSelesai: ['2027-12-31T23:59', Validators.required],
    durasiMenit: [20, Validators.required],
    waAdmin: ['6281234567890', Validators.required],
    geminiApiKey: [''],
    bgSimulasi: [''],
    bgPenyisihan: [''],
    bgFinal: ['']
  });

  readonly metaConfigForm = this.fb.group({
    metaPixelEnabled: [false],
    metaPixelId: [''],
    customHtmlMeta: ['']
  });

  readonly externalSyncStatus = signal<ExternalSyncStatusResponse | null>(null);
  readonly externalSyncDiagnostic = signal<ExternalSyncDiagnostic | null>(null);
  readonly isSyncingExternal = signal<boolean>(false);
  readonly showSnapshotImportBox = signal<boolean>(false);
  readonly externalSyncPasteControl = this.fb.control('');
  readonly externalSyncBaseUrlControl = this.fb.control('');
  readonly externalExportFullUrl = computed(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}/api/external-app/export`;
    }
    return '/api/external-app/export';
  });

  readonly externalSyncForm = this.fb.group({
    enabled: [true],
    allowCompanionFullAccess: [true],
    webhookUrl: ['https://ais-dev-yaaeuulu26ze3clfnjsmrr-236867325695.asia-east1.run.app/api/external-app/webhook', Validators.required],
    exportUrl: ['https://ais-dev-yaaeuulu26ze3clfnjsmrr-236867325695.asia-east1.run.app/api/external-app/export', Validators.required],
    syncToken: ['']
  });

  readonly editStudentForm = this.fb.group({
    idSiswa: [''],
    tokenAkses: [''],
    rowIndex: [0],
    namaAnak: ['', Validators.required],
    namaWali: ['', Validators.required],
    namaSekolah: ['', Validators.required],
    alamat: ['', Validators.required],
    kota: [''],
    noWa: ['', Validators.required],
    kategoriKelas: ['KATEGORI B (SD/MI)', Validators.required],
    pilihanMapel: ['', Validators.required]
  });

  readonly editQuestionForm = this.fb.group({
    idSoal: [''],
    nomorSoal: [1, Validators.required],
    jenisUjian: ['Babak Penyisihan', Validators.required],
    jenisSoal: ['PG', Validators.required],
    mataPelajaran: ['Matematika', Validators.required],
    kategoriKelas: ['KATEGORI B (SD/MI)', Validators.required],
    bobot: [5, Validators.required],
    teksStimulus: [''],
    gambarStimulusUrl: [''],
    teksSoal: ['', Validators.required],
    gambarSoalUrl: [''],
    pilihanA: ['', Validators.required],
    pilihanB: ['', Validators.required],
    pilihanC: ['', Validators.required],
    pilihanD: ['', Validators.required],
    kunciJawaban: ['A', Validators.required],
    pembahasan: ['', Validators.required]
  });

  // Computed Values
  readonly currentQuestion = computed(() => {
    const list = this.examQuestions();
    const idx = this.currentQuestionIndex();
    return list[idx] || null;
  });

  readonly answeredCount = computed(() =>
    countAnsweredQuestions(this.examQuestions(), this.studentAnswers())
  );

  readonly timerDisplay = computed(() => {
    const sec = Math.max(0, this.examTimerSeconds());
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  });

  readonly filteredRekapList = computed(() => {
    const seg = this.rekapSegment();
    const fMapel = this.rekapFilterMapel();
    const fKat = this.rekapFilterKategori();
    const kw = this.rekapSearchKeyword().toLowerCase().trim();

    return this.adminResults()
      .filter(r => {
        if (seg !== 'ALL' && r.jenisUjian !== seg) return false;
        if (fMapel !== 'ALL' && r.mataPelajaran !== fMapel) return false;
        if (fKat !== 'ALL' && r.kategoriKelas !== fKat) return false;
        if (kw) {
          const text = `${r.namaAnak} ${r.namaSekolah} ${r.kota} ${r.tokenAkses}`.toLowerCase();
          if (!text.includes(kw)) return false;
        }
        return true;
      })
      .map(r => {
        // Normalisasi Otomatis Data Lama (Koreksi Basis Denominator: 20 Soal, Bukan 50)
        const rekap = hitungRekapUjian(r.totalBenar);
        const shouldNormalize = Number(r.totalSalah) > 20 || (Number(r.totalBenar) + Number(r.totalSalah) !== 20);
        return {
          ...r,
          totalBenar: rekap.benar,
          totalSalah: shouldNormalize ? rekap.salah : Number(r.totalSalah),
          nilaiAkhir: shouldNormalize ? Math.round(rekap.skor) : Number(r.nilaiAkhir)
        };
      });
  });

  readonly rekapStats = computed(() => {
    const list = this.filteredRekapList();
    if (!list.length) {
      return { total: 0, avg: 0, max: 0, min: 0 };
    }
    const scores = list.map(x => Number(x.nilaiAkhir) || 0);
    const sum = scores.reduce((a, b) => a + b, 0);
    return {
      total: list.length,
      avg: Number((sum / list.length).toFixed(1)),
      max: Math.max(...scores),
      min: Math.min(...scores)
    };
  });

  readonly filteredStudentsList = computed(() => {
    const kw = this.pesertaSearchKeyword().toLowerCase().trim();
    const start = this.studentFilterStartDate().trim();
    const end = this.studentFilterEndDate().trim();
    const kat = this.studentFilterKategori();
    const mapel = this.studentFilterMapel();

    return this.adminStudents().filter(s => {
      // 1. Filter Kategori
      if (kat !== 'ALL' && s.kategoriKelas !== kat) return false;

      // 2. Filter Mapel
      if (mapel !== 'ALL') {
        const pm = (s.pilihanMapel || '').toLowerCase();
        if (!pm.includes(mapel.toLowerCase())) return false;
      }

      // 3. Filter Tanggal Pendaftaran (Range Tanggal Mulai s/d Tanggal Akhir)
      if (s.timestampDaftar) {
        const regDate = s.timestampDaftar.substring(0, 10); // 'YYYY-MM-DD'
        if (start && regDate < start) return false;
        if (end && regDate > end) return false;
      }

      // 4. Keyword Search (Nama, Wali, Sekolah, Alamat, Kota, Token, No. WA)
      if (kw) {
        const text = `${s.namaAnak} ${s.namaWali} ${s.namaSekolah} ${s.alamat} ${s.kota} ${s.noWa} ${s.tokenAkses}`.toLowerCase();
        if (!text.includes(kw)) return false;
      }

      return true;
    });
  });

  readonly filteredAdminQuestions = computed(() => {
    const babak = this.questionFilterBabak();
    const mapel = this.questionFilterMapel();
    const kat = this.questionFilterKategori();
    const kw = this.questionSearchKeyword().toLowerCase().trim();

    return this.adminQuestions().filter(q => {
      if (babak !== 'ALL' && q.jenisUjian !== babak) return false;
      if (mapel !== 'ALL' && q.mataPelajaran !== mapel) return false;
      if (kat !== 'ALL' && q.kategoriKelas !== kat) return false;
      if (kw) {
        const text = `${q.idSoal} ${q.nomorSoal} ${q.jenisUjian} ${q.mataPelajaran} ${q.kategoriKelas} ${q.teksStimulus} ${q.teksSoal} ${q.kunciJawaban}`.toLowerCase();
        if (!text.includes(kw)) return false;
      }
      return true;
    });
  });

  readonly questionTotalPages = computed(() => {
    const total = this.filteredAdminQuestions().length;
    return Math.max(1, Math.ceil(total / this.questionPageSize));
  });

  readonly paginatedAdminQuestions = computed(() => {
    const list = this.filteredAdminQuestions();
    const page = Math.min(Math.max(1, this.questionPage()), this.questionTotalPages());
    const start = (page - 1) * this.questionPageSize;
    return list.slice(start, start + this.questionPageSize);
  });

  // Poin 18: Data Hasil Ujian Publik (7 Kolom Sensitif Dilarang Tampil)
  readonly publicFilteredResults = computed(() => {
    const kw = this.publicSearchKeyword().toLowerCase().trim();
    const jenjang = this.publicFilterJenjang();
    const mapel = this.publicFilterMapel();

    // Mengambil data hasil ujian sinkron
    return this.adminResults()
      .filter(r => {
        if (jenjang !== 'ALL' && r.kategoriKelas !== jenjang) return false;
        if (mapel !== 'ALL' && r.mataPelajaran !== mapel) return false;
        if (kw) {
          const match = `${r.namaAnak} ${r.namaSekolah}`.toLowerCase();
          if (!match.includes(kw)) return false;
        }
        return true;
      })
      .map((r, index) => {
        const score = Number(r.nilaiAkhir) || 0;
        const isLolos = score >= 70;
        return {
          no: index + 1,
          namaPeserta: r.namaAnak,
          asalSekolah: r.namaSekolah,
          kategoriJenjang: r.kategoriKelas,
          mataPelajaran: r.mataPelajaran,
          babak: r.jenisUjian,
          nilaiAkhir: score,
          isLolos,
          statusLolos: isLolos ? 'LOLOS (MEMENUHI SYARAT)' : 'GAGAL LOLOS (NILAI < 70)'
        };
      });
  });

  // Certificate template computed data for PDF / canvas rendering
  readonly activeCertStudent = signal<Student | null>(null);
  readonly activeCertStage = signal<string>('Babak Penyisihan');
  readonly certQrCodeDataUrl = signal<string>('');
  readonly showCertPreviewModal = signal<boolean>(false);
  readonly previewCertStudent = signal<Student | null>(null);
  readonly previewCertStage = signal<string>('Babak Penyisihan');

  openCertPreviewModal(student: Student, stage: string) {
    this.previewCertStudent.set(student);
    this.previewCertStage.set(stage);
    this.activeCertStudent.set(student);
    this.activeCertStage.set(stage);
    const s = student as Record<string, any>;
    // Sistem dilarang menentukan juara otomatis: hanya terisi jika admin telah menetapkan
    if (s['predikatJuaraAdmin']) {
      this.adminSelectedFinalAward.set(s['predikatJuaraAdmin']);
    } else if (s['predikatJuara']) {
      this.adminSelectedFinalAward.set(s['predikatJuara']);
    } else {
      this.adminSelectedFinalAward.set('');
    }
    this.generateCertificateQr(student);
    this.showCertPreviewModal.set(true);
  }

  closeCertPreviewModal() {
    this.showCertPreviewModal.set(false);
  }

  readonly todayFormatted = computed(() => {
    return new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  });

  readonly certIndonesianDate = computed(() => {
    const d = new Date();
    const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  });

  readonly certDateFormatted = computed(() => {
    const d = new Date();
    const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  });

  readonly adminSelectedFinalAward = signal<string>('');
  readonly adminSelectedPenyisihanStatus = signal<'AUTO' | 'LOLOS' | 'TIDAK_LOLOS'>('AUTO');

  getSystemRecommendedFinalAward(stu: Student | null | undefined): string {
    const score = this.getStudentScore(stu);
    if (score >= 95) return 'JUARA 1';
    if (score >= 85) return 'JUARA 2';
    if (score >= 70) return 'JUARA 3';
    return 'FINALIS TERBAIK';
  }

  isTicketFinalPaid(peserta: any): boolean {
    if (!peserta) return false;
    const p = peserta as Record<string, any>;
    return (
      p['ticketFinalLunas'] === true ||
      p['ticketFinalPaid'] === true ||
      p['statusTiketFinal'] === 'AKTIF_LUNAS' ||
      String(p['statusPembayaranTicketFinal'] || p['statusPembayaran'] || '').toLowerCase() === 'lunas'
    );
  }

  isFinalAwardDetermined(stu: Student | null | undefined): boolean {
    if (!stu) return !!(this.adminSelectedFinalAward() && ['JUARA 1', 'JUARA 2', 'JUARA 3'].includes(this.adminSelectedFinalAward()));
    const s = stu as Record<string, any>;
    const j = s['predikatJuaraAdmin'] || s['predikatJuara'] || this.adminSelectedFinalAward();
    return !!(j && ['JUARA 1', 'JUARA 2', 'JUARA 3'].includes(String(j).toUpperCase()));
  }

  isStudentLolosPenyisihan(stu: Student | null | undefined): boolean {
    if (!stu) return true;
    if (this.adminSelectedPenyisihanStatus() === 'LOLOS') return true;
    if (this.adminSelectedPenyisihanStatus() === 'TIDAK_LOLOS') return false;
    const s = stu as Record<string, any>;
    if (typeof s['isLolos'] === 'boolean') return s['isLolos'];
    if (s['statusLolos'] && typeof s['statusLolos'] === 'string') {
      const txt = s['statusLolos'].toUpperCase();
      if (txt.includes('BELUM') || txt.includes('TIDAK')) return false;
      if (txt.includes('LOLOS')) return true;
    }
    if (s['statusTiketFinal'] === 'AKTIF_LUNAS') return true;
    return this.getStudentScore(stu) >= 70;
  }

  getCertAwardBoxTitle(stage: string): string {
    const s = (stage || '').toLowerCase();
    if (s.includes('final')) {
      return 'Dinyatakan Lulus dan Meraih Predikat Penghargaan:';
    }
    return 'Status Hasil Evaluasi Pelaksanaan Ujian:';
  }

  getCertAwardLabel(stu: Student | null | undefined, stage: string): string {
    return this.getCertAwardLabelPlain(stu, stage);
  }

  getCertAwardLabelPlain(stu: Student | null | undefined, stage: string): string {
    const s = (stage || '').toLowerCase();

    // Babak Simulasi
    if (s.includes('simulasi')) {
      return 'SELAMAT BERHASIL LOLOS UJIAN SIMULASI DAN SIAP LANJUT PADA BABAK PENYISIHAN';
    }

    // Babak Penyisihan
    if (s.includes('penyisihan')) {
      if (this.isStudentLolosPenyisihan(stu)) {
        return 'BERHASIL LOLOS BABAK PENYISIHAN SIAP LANJUT BABAK FINAL';
      } else {
        return 'BELUM BERHASIL LOLOS BABAK PENYISIHAN SAYANG SEKALI BELUM BISA LANJUT BABAK FINAL';
      }
    }

    // Babak Final: SISTEM DILARANG MENENTUKAN JUARA!
    // Juara wajib ditentukan oleh Admin sebelum cetak sertifikat (Pilihan: JUARA 1, JUARA 2, JUARA 3)
    const stuRecord = (stu || {}) as Record<string, any>;
    const officialJuara = stuRecord['predikatJuaraAdmin'] || stuRecord['predikatJuara'] || this.adminSelectedFinalAward();
    if (officialJuara && ['JUARA 1', 'JUARA 2', 'JUARA 3'].includes(String(officialJuara).toUpperCase())) {
      return String(officialJuara).toUpperCase();
    }
    return 'BELUM DITETAPKAN OLEH ADMIN (PILIH JUARA 1, 2, ATAU 3)';
  }

  setFinalAward(award: string, targetStudent?: Student | null) {
    this.adminSelectedFinalAward.set(award);
    const stu = targetStudent || this.previewCertStudent() || this.activeCertStudent();
    if (stu) {
      const rec = stu as Record<string, any>;
      rec['predikatJuaraAdmin'] = award;
      rec['predikatJuara'] = award;
      // Sinkronkan ke daftar adminStudents
      const foundInStudents = this.adminStudents().find(x => x.tokenAkses === stu.tokenAkses || (x.rowIndex && x.rowIndex === stu.rowIndex));
      if (foundInStudents) {
        (foundInStudents as Record<string, any>)['predikatJuaraAdmin'] = award;
        (foundInStudents as Record<string, any>)['predikatJuara'] = award;
      }
      // Sinkronkan ke daftar adminResults
      const foundInResults = this.adminResults().find(r => r.tokenAkses === stu.tokenAkses);
      if (foundInResults) {
        (foundInResults as Record<string, any>)['predikatJuaraAdmin'] = award;
        (foundInResults as Record<string, any>)['predikatJuara'] = award;
      }
    }
    const prev = this.previewCertStudent();
    if (prev) {
      (prev as Record<string, any>)['predikatJuaraAdmin'] = award;
      (prev as Record<string, any>)['predikatJuara'] = award;
    }
    const act = this.activeCertStudent();
    if (act) {
      (act as Record<string, any>)['predikatJuaraAdmin'] = award;
      (act as Record<string, any>)['predikatJuara'] = award;
    }
    this.showToast(`Penetapan Juara Babak Final: ${award} berhasil disimpan oleh Admin.`, false);
  }

  getStudentScore(stu: Student | null | undefined): number {
    if (!stu) return 100;
    const s = stu as Record<string, any>;
    if (typeof s['nilaiAkhir'] === 'number') return s['nilaiAkhir'];
    const res = this.adminResults().find(r => r.tokenAkses === stu.tokenAkses || r.namaAnak?.toLowerCase() === stu.namaAnak?.toLowerCase());
    if (res && typeof res.nilaiAkhir === 'number') return res.nilaiAkhir;
    return 100;
  }

  getGradeLabel(score: number): string {
    if (score >= 95) return 'Grade A+ - Sangat Memuaskan (Istimewa)';
    if (score >= 90) return 'Grade A - Sangat Memuaskan';
    if (score >= 80) return 'Grade B+ - Memuaskan';
    if (score >= 70) return 'Grade B - Baik';
    return 'Grade C - Cukup';
  }

  async generateCertificateQr(_stu?: Student | null): Promise<void> {
    try {
      const payload = 'https://pusatprestasinasional.vercel.app/';
      const url = await QRCode.toDataURL(payload, {
        width: 240,
        margin: 1,
        color: {
          dark: '#101c3d',
          light: '#ffffff'
        }
      });
      this.certQrCodeDataUrl.set(url);
    } catch (err) {
      console.debug('Failed to generate cert QR code', err);
    }
  }

  ngOnInit() {
    this.addAnakBlock();
    this.initSchoolSiswaBlock();
    this.fetchPublicConfig();
    this.setupBrowserSecurityListeners();
    this.generateCertificateQr(null);

    // Inisialisasi daftar suara Text-To-Speech (TTS)
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = () => {
        window.speechSynthesis.getVoices();
      };
    }

    // Catatan: ViewContent otomatis dipicu oleh MetaPixelService.init() setelah konfigurasi publik dimuat.

    // Poin 15: Background auto-sync polling setiap 10 detik tanpa reload penuh
    this.adminAutoSyncIntervalId = setInterval(() => {
      if (
        this.activeScreen() === 'ADMIN' &&
        !this.showEditResultModal() &&
        !this.showEditStudentModal() &&
        !this.showEditQuestionModal() &&
        !this.showAiGeneratorModal() &&
        !this.showAiImageModal() &&
        !this.showBackupModal()
      ) {
        this.silentAdminSync();
      }
    }, 10000);
  }

  ngOnDestroy() {
    if (this.examIntervalId) clearInterval(this.examIntervalId);
    if (this.scheduleCountdownIntervalId) clearInterval(this.scheduleCountdownIntervalId);
    if (this.adminAutoSyncIntervalId) clearInterval(this.adminAutoSyncIntervalId);
    this.stopQuestionSpeech();
  }

  // -------------------------------------------------------------
  // Data Initialization & Public Config
  // -------------------------------------------------------------
  fetchPublicConfig() {
    this.cbtService.getPublicConfig().subscribe({
      next: res => {
        if (res && res.config) {
          this.systemConfig.set({
            ...this.systemConfig(),
            ...res.config
          });

          // Inisialisasi Meta Pixel dengan ID & status dari konfigurasi
          const isEnabled = String(res.config.META_PIXEL_ENABLED).toUpperCase() === 'TRUE';
          this.metaPixelService.init(res.config.META_PIXEL_ID, isEnabled);
        }
      },
      error: err => {
        console.warn('Could not load public config:', err);
        this.metaPixelService.init();
      }
    });
  }

  // -------------------------------------------------------------
  // Portal Role Switching
  // -------------------------------------------------------------
  switchLoginRole(role: PortalRole) {
    this.activePortalRole.set(role);
    this.portalAlert.set(null);
    if (role === 'REGISTER' && this.batchAnakFormArray.length === 0) {
      this.addAnakBlock();
    }
  }

  // -------------------------------------------------------------
  // Batch Registration Form
  // -------------------------------------------------------------
  addAnakBlock() {
    const anakGroup = this.fb.group({
      nama: ['', Validators.required],
      sekolah: ['', Validators.required],
      kategori: ['KATEGORI B (SD/MI)', Validators.required],
      mapelIndo: [false],
      mapelMat: [true],
      mapelIpa: [false],
      mapelInggris: [false]
    });
    this.batchAnakFormArray.push(anakGroup);
  }

  removeAnakBlock(index: number) {
    if (this.batchAnakFormArray.length > 1) {
      this.batchAnakFormArray.removeAt(index);
    }
  }

  formatWaInput(event: Event) {
    const input = event.target as HTMLInputElement;
    let v = String(input.value || '').replace(/[^0-9]/g, '');
    if (v.startsWith('0')) v = '62' + v.substring(1);
    input.value = v;
    this.batchRegWaliForm.get('noWa')?.setValue(v);
  }

  // Poin 14: Perwakilan Sekolah & Benefit Khusus
  initSchoolSiswaBlock() {
    if (this.schoolSiswaArray.length === 0) {
      this.addSchoolSiswaRow();
      this.addSchoolSiswaRow();
    }
  }

  addSchoolSiswaRow() {
    const row = this.fb.group({
      namaAnak: ['', Validators.required],
      kategoriKelas: ['KATEGORI B (SD/MI)', Validators.required],
      mapelMat: [true],
      mapelIpa: [false],
      mapelIndo: [false],
      mapelInggris: [false]
    });
    this.schoolSiswaArray.push(row);
  }

  removeSchoolSiswaRow(index: number) {
    if (this.schoolSiswaArray.length > 1) {
      this.schoolSiswaArray.removeAt(index);
    }
  }

  openSchoolRegisterModal() {
    this.initSchoolSiswaBlock();
    this.showSchoolRegisterModal.set(true);
  }

  closeSchoolRegisterModal() {
    this.showSchoolRegisterModal.set(false);
  }

  submitSchoolRegister() {
    if (this.schoolRegForm.invalid) {
      alert('Mohon lengkapi identitas perwakilan sekolah (Nama Sekolah, PIC Guru, No. WhatsApp, Email)!');
      return;
    }

    const siswaControls = this.schoolSiswaArray.controls;
    const siswaList: any[] = [];
    for (let i = 0; i < siswaControls.length; i++) {
      const g = siswaControls[i].value;
      if (!g.namaAnak || !g.namaAnak.trim()) {
        alert(`Nama Siswa #${i + 1} belum diisi!`);
        return;
      }
      const mapels: string[] = [];
      if (g.mapelMat) mapels.push('Matematika');
      if (g.mapelIpa) mapels.push('IPA');
      if (g.mapelIndo) mapels.push('Bahasa Indonesia');
      if (g.mapelInggris) mapels.push('Bahasa Inggris');
      if (mapels.length === 0) {
        alert(`Pilih minimal 1 mata pelajaran untuk Siswa #${i + 1}!`);
        return;
      }
      siswaList.push({
        namaAnak: g.namaAnak.trim().toUpperCase(),
        kategoriKelas: g.kategoriKelas,
        mapel: mapels
      });
    }

    const payload = {
      namaSekolah: this.schoolRegForm.value.namaSekolah?.trim(),
      namaPic: this.schoolRegForm.value.namaPic?.trim(),
      noWaPic: this.schoolRegForm.value.noWaPic?.trim(),
      emailPic: this.schoolRegForm.value.emailPic?.trim(),
      siswaList
    };

    this.cbtService.registerSchoolBatch(payload).subscribe({
      next: res => {
        if (res.status === 'success') {
          this.registeredCards.set(res.cards || []);
          this.showBatchCardsModal.set(true);
          this.showSchoolRegisterModal.set(false);
          this.metaPixelService.trackCompleteRegistration({
            content_name: 'Pendaftaran Kolektif Sekolah OSN',
            sekolah: payload.namaSekolah,
            total_siswa: siswaList.length,
            source: 'Form Pendaftaran Perwakilan Sekolah'
          });
          this.portalAlert.set({
            text: `Pendaftaran Kolektif ${payload.namaSekolah} Berhasil! (${siswaList.length} siswa resmi terdaftar)`,
            isError: false
          });
        } else {
          alert('Gagal pendaftaran kolektif: ' + res.message);
        }
      },
      error: err => {
        alert('Terjadi kesalahan koneksi server: ' + err.message);
      }
    });
  }

  handleBatchRegistration() {
    if (this.batchRegWaliForm.invalid) {
      this.portalAlert.set({ text: 'Mohon lengkapi seluruh data Wali/Orang Tua!', isError: true });
      return;
    }

    const anakControls = this.batchAnakFormArray.controls;
    const anakList: any[] = [];

    for (let i = 0; i < anakControls.length; i++) {
      const g = anakControls[i].value as any;
      if (!g.nama || !g.sekolah) {
        this.portalAlert.set({
          text: `Mohon lengkapi Nama dan Sekolah untuk Peserta #${i + 1}!`,
          isError: true
        });
        return;
      }

      const mapelSelected: string[] = [];
      if (g.mapelIndo) mapelSelected.push('Bahasa Indonesia');
      if (g.mapelMat) mapelSelected.push('Matematika');
      if (g.mapelIpa) mapelSelected.push('IPA');
      if (g.mapelInggris) mapelSelected.push('Bahasa Inggris');

      if (mapelSelected.length === 0) {
        this.portalAlert.set({
          text: `Pilih minimal 1 Mata Pelajaran untuk Peserta #${i + 1}!`,
          isError: true
        });
        return;
      }

      anakList.push({
        nama: g.nama.toUpperCase().trim(),
        sekolah: g.sekolah.trim(),
        kategori: g.kategori,
        mapel: mapelSelected
      });
    }

    const payload = {
      wali: {
        email: this.batchRegWaliForm.value.email?.trim(),
        nama: this.batchRegWaliForm.value.nama?.toUpperCase().trim(),
        noWa: this.batchRegWaliForm.value.noWa?.trim(),
        kota: this.batchRegWaliForm.value.kota?.toUpperCase().trim(),
        alamat: this.batchRegWaliForm.value.alamat?.trim()
      },
      anakList
    };

    this.cbtService.registerBatch(payload).subscribe({
      next: res => {
        if (res.status === 'success') {
          this.registeredCards.set(res.cards || []);
          this.showBatchCardsModal.set(true);
          this.batchRegWaliForm.reset();
          this.batchAnakFormArray.clear();
          this.addAnakBlock();
          this.portalAlert.set({ text: res.message, isError: false });

          // 2. Meta Pixel: Peristiwa Menyelesaikan Pendaftaran (CompleteRegistration)
          this.metaPixelService.trackCompleteRegistration({
            content_name: 'Pendaftaran Peserta OSN',
            kota: payload.wali.kota,
            jumlah_peserta: anakList.length,
            source: 'Form Pendaftaran Kolektif Wali'
          });
        } else {
          this.portalAlert.set({ text: res.message, isError: true });
        }
      },
      error: err => {
        this.portalAlert.set({ text: 'Gagal menghubungkan ke server: ' + err.message, isError: true });
      }
    });
  }

  copyRegisteredTokensAndAutoFill() {
    const cards = this.registeredCards();
    if (!cards.length) return;
    const txt = cards.map(c => `${c.namaAnak} (${c.pilihanMapel}) - No. WA: ${c.noWa}`).join('\n');
    if (navigator.clipboard) navigator.clipboard.writeText(txt);

    this.showBatchCardsModal.set(false);
    this.switchLoginRole('SISWA');

    const first = cards[0];
    this.studentLoginForm.patchValue({
      nama: first.namaAnak,
      noWa: first.noWa || '',
      kategoriKelas: first.kategoriKelas,
      mataPelajaran: String(first.pilihanMapel).split(',')[0].trim() || 'Matematika'
    });
    this.portalAlert.set({ text: `Data login ${first.namaAnak} (${first.noWa}) berhasil disalin dan diisi otomatis!`, isError: false });
  }

  // -------------------------------------------------------------
  // Student Login & Exam Session Initialization
  // -------------------------------------------------------------
  handleStudentLogin() {
    if (this.studentLoginForm.invalid) {
      this.portalAlert.set({ text: 'Mohon isi Nama Lengkap Anak dan Nomor Telepon / WhatsApp Terdaftar!', isError: true });
      return;
    }

    const val = this.studentLoginForm.value;
    const req = {
      nama: (val.nama || '').trim().toUpperCase(),
      noWa: (val.noWa || '').trim(),
      jenisUjian: val.jenisUjian || 'Babak Penyisihan',
      mataPelajaran: val.mataPelajaran || 'Matematika',
      kategoriKelas: val.kategoriKelas || 'KATEGORI B (SD/MI)'
    };

    this.cbtService.verifyStudentLogin(req).subscribe({
      next: res => {
        if (res.status === 'success') {
          this.currentStudent.set(res.student);

          // 5. Meta Pixel: Jika peserta sudah dapat akses babak final, catat Purchase tepat 1x (nominal IDR 99.000)
          const activeStage = res.student?.jenisUjian || req.jenisUjian;
          if (shouldTrackFinalPurchase(activeStage, res.student?.statusTiketFinal)) {
            this.metaPixelService.trackPurchase(FINAL_TICKET_PRICE_IDR, 'IDR', {
              content_name: 'Tiket Babak Final OSN',
              stage: activeStage,
              token: res.student?.tokenAkses,
              kategori: res.student?.kategoriKelas,
              mapel: res.student?.mataPelajaran,
              nominal_display: 'IDR 99.000'
            });

            this.finalAccessPurchaseBadge.set({
              nama: res.student?.namaAnak,
              nominal: 'IDR 99.000',
              waktu: new Date().toLocaleTimeString('id-ID')
            });
          }

          this.startStudentExam(res.student);
        } else if (res.status === 'mismatch_registration') {
          this.mismatchModalData.set({
            message: res.message,
            kategoriTerdaftar: res.kategoriTerdaftar || '',
            mapelTerdaftar: res.mapelTerdaftar || ''
          });
          this.showMismatchModal.set(true);
        } else if (res.status === 'schedule_not_started') {
          this.openScheduleCountdown(res.jenisUjian, res.message, res.startTimeISO);
        } else if (res.status === 'schedule_ended') {
          this.openScheduleCountdown(res.jenisUjian, res.message, null);
        } else if (res.status === 'final_locked') {
          this.openFinalLocked(res.studentName || req.nama, res.studentToken || '');
        } else {
          this.portalAlert.set({ text: res.message, isError: true });
        }
      },
      error: err => {
        this.portalAlert.set({ text: 'Gagal memverifikasi login: ' + err.message, isError: true });
      }
    });
  }

  // Poin 11 & 12: Aksi Perbaiki Pilihan Kategori / Mapel Terdaftar
  fixMismatchSelection() {
    const data = this.mismatchModalData();
    if (data) {
      if (data.kategoriTerdaftar) {
        this.studentLoginForm.patchValue({ kategoriKelas: data.kategoriTerdaftar });
      }
      if (data.mapelTerdaftar) {
        const firstMapel = data.mapelTerdaftar.split(',')[0].trim();
        this.studentLoginForm.patchValue({ mataPelajaran: firstMapel || 'Matematika' });
      }
      this.portalAlert.set({
        text: `Kategori & Mapel disesuaikan: ${data.kategoriTerdaftar} • ${data.mapelTerdaftar}. Silakan klik Masuk Ruang Ujian.`,
        isError: false
      });
    }
    this.showMismatchModal.set(false);
  }

  closeMismatchModal() {
    this.showMismatchModal.set(false);
  }

  private getExamSessionStorageKey(student: Student): string {
    const stage = student.jenisUjian || 'Babak Penyisihan';
    const mapel = student.mataPelajaran || 'Matematika';
    const kat = student.kategoriKelas || 'KATEGORI B (SD/MI)';
    return `cbt_exam_session_${student.tokenAkses}_${stage}_${mapel}_${kat}`;
  }

  private saveExamSessionToStorage() {
    try {
      const stu = this.currentStudent();
      if (!stu || typeof window === 'undefined' || !window.localStorage) return;
      const key = this.getExamSessionStorageKey(stu);
      const payload = {
        questionIds: this.examQuestions().map(q => q.idSoal),
        studentAnswers: this.studentAnswers(),
        currentQuestionIndex: this.currentQuestionIndex(),
        remainingSeconds: this.examTimerSeconds(),
        student: stu
      };
      localStorage.setItem(key, JSON.stringify(payload));
    } catch (e) {
      console.debug('Exam session save skipped', e);
    }
  }

  private clearExamSessionStorage() {
    try {
      const stu = this.currentStudent();
      if (!stu || typeof window === 'undefined' || !window.localStorage) return;
      const key = this.getExamSessionStorageKey(stu);
      localStorage.removeItem(key);
    } catch (e) {
      console.debug('Exam session clear skipped', e);
    }
  }

  startStudentExam(student: Student) {
    const sessionKey = this.getExamSessionStorageKey(student);
    let savedQuestionIds: string[] | undefined;
    let savedAnswers: Record<string, any> = {};
    let savedRemainingSec: number | null = null;
    let savedQIndex = 0;

    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = localStorage.getItem(sessionKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed.questionIds) && parsed.questionIds.length === 20) {
            savedQuestionIds = parsed.questionIds;
            if (parsed.studentAnswers) savedAnswers = parsed.studentAnswers;
            if (typeof parsed.currentQuestionIndex === 'number') savedQIndex = parsed.currentQuestionIndex;
            if (typeof parsed.remainingSeconds === 'number' && parsed.remainingSeconds > 0) {
              savedRemainingSec = parsed.remainingSeconds;
            }
          }
        }
      }
    } catch (e) {
      console.debug('Exam session load skipped', e);
    }

    this.cbtService
      .getQuestionsForStudent({
        token: student.tokenAkses,
        jenisUjian: student.jenisUjian || 'Babak Penyisihan',
        mataPelajaran: student.mataPelajaran || 'Matematika',
        kategoriKelas: student.kategoriKelas || 'KATEGORI B (SD/MI)',
        sessionQuestionIds: savedQuestionIds
      })
      .subscribe({
        next: res => {
          if (res.status === 'final_locked') {
            this.openFinalLocked(student.namaAnak, student.tokenAkses);
            return;
          }

          const qs: Question[] = res.questions || [];
          if (!qs.length) {
            this.portalAlert.set({ text: 'Bank Soal untuk mata pelajaran ini masih kosong!', isError: true });
            return;
          }

          this.examQuestions.set(qs);
          this.currentQuestionIndex.set(savedQIndex);
          this.studentAnswers.set(savedAnswers);
          this.violationCount.set(0);
          this.showConfirmSubmitModal.set(false);
          this.showResultModal.set(false);

          const defaultDuration = (Number(student.durasiMenit) || 20) * 60;
          const durationSec = savedRemainingSec !== null ? Math.min(savedRemainingSec, defaultDuration) : defaultDuration;
          this.initialExamSeconds.set(defaultDuration);
          this.examTimerSeconds.set(durationSec);

          this.saveExamSessionToStorage();

          this.activeScreen.set('EXAM');
          this.examActive.set(true);

          this.startCountdownTimer();
        },
        error: err => {
          this.portalAlert.set({ text: 'Gagal memuat soal ujian: ' + err.message, isError: true });
        }
      });
  }

  startCountdownTimer() {
    if (this.examIntervalId) clearInterval(this.examIntervalId);
    this.examIntervalId = setInterval(() => {
      const cur = this.examTimerSeconds();
      if (cur <= 1) {
        clearInterval(this.examIntervalId);
        this.executeFinalSubmit();
      } else {
        const nextVal = cur - 1;
        this.examTimerSeconds.set(nextVal);
        if (nextVal % 5 === 0) {
          this.saveExamSessionToStorage();
        }
      }
    }, 1000);
  }

  // -------------------------------------------------------------
  // Exam Navigation & Answer Recording
  // -------------------------------------------------------------
  selectOption(idSoal: string, key: string, isComplex: boolean, questionIndex?: number) {
    if (typeof questionIndex === 'number') {
      this.currentQuestionIndex.set(questionIndex);
    }
    const prevAnswers = this.studentAnswers();
    const current = { ...prevAnswers };
    if (isComplex) {
      let arr = Array.isArray(current[idSoal]) ? [...current[idSoal]] : [];
      if (arr.includes(key)) {
        arr = arr.filter(x => x !== key);
      } else {
        arr.push(key);
      }
      if (arr.length > 0) {
        current[idSoal] = arr.sort();
      } else {
        delete current[idSoal];
      }
    } else {
      current[idSoal] = key;
    }
    this.studentAnswers.set(current);
    this.saveExamSessionToStorage();

    if (
      shouldAutoPromptFinishExam({
        questions: this.examQuestions(),
        prevAnswers,
        nextAnswers: current,
      })
    ) {
      this.stopQuestionSpeech();
      this.showConfirmSubmitModal.set(true);
    }
  }

  isOptionSelected(idSoal: string, key: string, isComplex: boolean): boolean {
    const ans = this.studentAnswers()[idSoal];
    if (isComplex) {
      return Array.isArray(ans) && ans.includes(key);
    }
    return ans === key;
  }

  // Pemilihan Suara Wanita Terbaik (Bahasa Indonesia & Bahasa Inggris)
  getBestFemaleVoice(lang: 'id' | 'en'): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    if (lang === 'en') {
      const enVoices = voices.filter(v => {
        const l = (v.lang || '').toLowerCase();
        return l.startsWith('en') || l.includes('en-us') || l.includes('en-gb');
      });

      // Kata kunci nama suara wanita bahasa Inggris
      const femaleKeywords = [
        'female', 'samantha', 'victoria', 'karen', 'serena', 'zira', 'jenny', 'aria',
        'natasha', 'ava', 'allison', 'stephanie', 'susan', 'catherine', 'hazel',
        'google us english', 'google uk english female'
      ];

      for (const kw of femaleKeywords) {
        const found = enVoices.find(v => v.name.toLowerCase().includes(kw));
        if (found) return found;
      }
      return enVoices.find(v => v.lang.includes('US')) || enVoices[0] || null;
    } else {
      // Bahasa Indonesia
      const idVoices = voices.filter(v => {
        const l = (v.lang || '').toLowerCase();
        return l.startsWith('id') || l.includes('indonesia');
      });

      // Kata kunci nama suara wanita bahasa Indonesia (Gadis, Damayanti, Siti, Wanda, dll)
      const idFemaleKeywords = [
        'gadis', 'siti', 'damayanti', 'lestari', 'putri', 'wanda', 'female', 'wanita',
        'google bahasa indonesia', 'indonesian female', 'natural'
      ];

      for (const kw of idFemaleKeywords) {
        const found = idVoices.find(v => v.name.toLowerCase().includes(kw));
        if (found) return found;
      }
      return idVoices[0] || null;
    }
  }

  // Poin 2: Text-To-Speech (TTS) Suara Wanita Jernih & Intonasi Khusus Bahasa Inggris
  playQuestionSpeech(q: Question | null, nomor: number) {
    if (!q || typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    window.speechSynthesis.cancel();

    const subject = (q.mataPelajaran || '').toLowerCase();
    const isEnglish = subject.includes('inggris') || subject.includes('english');

    let text = '';
    let speechLang = 'id-ID';
    let targetSpeed = 1.02; // Kecepatan suara dinaikkan agar lebih gesit dan tidak lambat/menyeret
    let targetPitch = 1.08; // Intonasi wanita jernih dan ramah

    if (isEnglish) {
      speechLang = 'en-US';
      targetSpeed = 1.0; // Kecepatan natural native English
      targetPitch = 1.02; // Intonasi natural percakapan Inggris (tidak kaku/aneh)

      text = `Question number ${nomor}. `;
      if (q.teksStimulus && q.teksStimulus.trim()) {
        text += `Reading passage: ${q.teksStimulus.trim()}. `;
      }
      text += `Question: ${q.teksSoal.trim()}. `;
      text += `Option A: ${q.pilihanA || '-'}. `;
      text += `Option B: ${q.pilihanB || '-'}. `;
      text += `Option C: ${q.pilihanC || '-'}. `;
      text += `Option D: ${q.pilihanD || '-'}.`;
    } else {
      speechLang = 'id-ID';
      targetSpeed = 1.05; // Kecepatan dinaikkan sesuai permintaan
      targetPitch = 1.08; // Nada wanita cerah dan jelas

      text = `Soal nomor ${nomor}. `;
      if (q.teksStimulus && q.teksStimulus.trim()) {
        text += `Stimulus bacaan: ${q.teksStimulus.trim()}. `;
      }
      text += `Pertanyaan: ${q.teksSoal.trim()}. `;
      text += `Pilihan A: ${q.pilihanA || '-'}. `;
      text += `Pilihan B: ${q.pilihanB || '-'}. `;
      text += `Pilihan C: ${q.pilihanC || '-'}. `;
      text += `Pilihan D: ${q.pilihanD || '-'}.`;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = speechLang;
    utterance.rate = targetSpeed;
    utterance.pitch = targetPitch;

    const femaleVoice = this.getBestFemaleVoice(isEnglish ? 'en' : 'id');
    if (femaleVoice) {
      utterance.voice = femaleVoice;
    }

    utterance.onstart = () => this.speakingQuestionId.set(q.idSoal);
    utterance.onend = () => this.speakingQuestionId.set(null);
    utterance.onerror = () => this.speakingQuestionId.set(null);

    window.speechSynthesis.speak(utterance);
  }

  stopQuestionSpeech() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.speakingQuestionId.set(null);
  }

  navigateToQuestion(index: number) {
    this.stopQuestionSpeech();
    if (index >= 0 && index < this.examQuestions().length) {
      this.currentQuestionIndex.set(index);
      this.saveExamSessionToStorage();
      if (typeof document !== 'undefined') {
        const el = document.getElementById(`exam-question-${index + 1}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  confirmSubmitExam() {
    this.showConfirmSubmitModal.set(true);
  }

  executeFinalSubmit() {
    this.stopQuestionSpeech();
    if (this.examIntervalId) clearInterval(this.examIntervalId);
    this.examActive.set(false);
    this.showConfirmSubmitModal.set(false);
    this.clearExamSessionStorage();

    const elapsedSec = Math.max(1, this.initialExamSeconds() - this.examTimerSeconds());
    const stu = this.currentStudent();

    this.cbtService
      .submitExam({
        student: stu,
        answers: this.studentAnswers(),
        waktuPengerjaanDetik: elapsedSec,
        pelanggaranTab: this.violationCount(),
        questionIds: this.examQuestions().map(q => q.idSoal)
      })
      .subscribe({
        next: res => {
          if (res.status === 'success') {
            this.lastReceipt.set(res.receipt);
            this.showResultModal.set(true);
          }
        },
        error: err => {
          this.showToast('Gagal mengirimkan jawaban: ' + err.message, true);
        }
      });
  }

  exitExamToHome() {
    this.stopQuestionSpeech();
    if (this.examIntervalId) clearInterval(this.examIntervalId);
    this.examActive.set(false);
    this.showResultModal.set(false);
    this.clearExamSessionStorage();
    this.activeScreen.set('PORTAL');
    this.switchLoginRole('SISWA');
  }

  // -------------------------------------------------------------
  // Anti-Cheat & Security Listeners
  // -------------------------------------------------------------
  setupBrowserSecurityListeners() {
    if (typeof window === 'undefined') return;

    window.addEventListener('blur', () => {
      if (this.examActive() && this.systemConfig().ANTI_CHEAT_ENABLED === 'TRUE') {
        this.isWindowBlurred.set(true);
      }
    });

    window.addEventListener('focus', () => {
      this.isWindowBlurred.set(false);
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.examActive() && this.systemConfig().ANTI_CHEAT_ENABLED === 'TRUE') {
        this.recordTabViolation();
      }
    });

    document.addEventListener('contextmenu', e => {
      if (this.examActive() && this.systemConfig().ANTI_CHEAT_ENABLED === 'TRUE') {
        e.preventDefault();
      }
    });

    window.addEventListener('keydown', e => {
      if (!this.examActive() || this.systemConfig().ANTI_CHEAT_ENABLED !== 'TRUE') return;
      const k = e.key;
      const isF12 = k === 'F12' || e.keyCode === 123;
      const isDev = (e.ctrlKey || e.metaKey) && (e.shiftKey && ['I', 'i', 'C', 'c', 'J', 'j'].includes(k));
      if (isF12 || isDev) {
        e.preventDefault();
        this.recordTabViolation();
      }
    });
  }

  recordTabViolation() {
    const cur = this.violationCount() + 1;
    this.violationCount.set(cur);
    this.showTabWarningModal.set(true);
  }

  closeTabWarningModal() {
    this.showTabWarningModal.set(false);
  }

  // -------------------------------------------------------------
  // Modals & Gatekeeping Handlers
  // -------------------------------------------------------------
  openScheduleCountdown(title: string, desc: string, targetIso: string | null) {
    if (this.scheduleCountdownIntervalId) clearInterval(this.scheduleCountdownIntervalId);

    const updateCountdown = () => {
      if (!targetIso) {
        this.scheduleModalData.set({ title, desc, countdownStr: 'SESI UJIAN TELAH BERAKHIR' });
        return;
      }
      const diff = Math.max(0, Math.floor((new Date(targetIso).getTime() - Date.now()) / 1000));
      const d = Math.floor(diff / 86400);
      const h = Math.floor((diff % 86400) / 3600);
      const m = Math.floor((diff % 3600) / 60);
      const s = diff % 60;
      const formatted = `${d}h : ${String(h).padStart(2, '0')}j : ${String(m).padStart(2, '0')}m : ${String(s).padStart(2, '0')}d`;
      this.scheduleModalData.set({ title, desc, countdownStr: formatted });
    };

    updateCountdown();
    this.scheduleCountdownIntervalId = setInterval(updateCountdown, 1000);
    this.showScheduleModal.set(true);
  }

  closeScheduleModal() {
    if (this.scheduleCountdownIntervalId) clearInterval(this.scheduleCountdownIntervalId);
    this.showScheduleModal.set(false);
  }

  openFinalLocked(studentName: string, token: string) {
    this.finalLockedData.set({ studentName, token });
    this.showFinalLockedModal.set(true);
  }

  closeFinalLockedModal() {
    this.showFinalLockedModal.set(false);
  }

  copyRekeningBCA() {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText('5555124926');
    }

    // 3. Meta Pixel: InitiateCheckout saat peserta terkunci babak final klik tombol 'Salin No. Rek'
    const data = this.finalLockedData();
    this.metaPixelService.trackInitiateCheckout({
      content_name: 'Tiket Babak Final OSN',
      value: FINAL_TICKET_PRICE_IDR,
      currency: 'IDR',
      has_token: Boolean(data?.token),
      bank: OFFICIAL_FINAL_TICKET_BANK
    });

    this.portalAlert.set({
      text: 'Nomor Rekening BCA 555-512-4926 (A/N ATMA) berhasil disalin! Nominal: IDR 99.000',
      isError: false
    });
    this.showToast('Nomor Rekening BCA 555-512-4926 (A/N ATMA) berhasil disalin! Nominal: IDR 99.000', false);
  }

  onWaAdminFinalClick() {
    // 4. Meta Pixel: AddToCart saat peserta klik tombol 'Konfirmasi Bukti Transfer'
    const data = this.finalLockedData();
    this.metaPixelService.trackAddToCart({
      content_name: 'Tiket Babak Final OSN',
      value: FINAL_TICKET_PRICE_IDR,
      currency: 'IDR',
      has_token: Boolean(data?.token)
    });
  }

  // Poin 19: Semua tombol konfirmasi bukti transfer direct ke Google Forms resmi
  getWaAdminFinalLink(): string {
    return 'https://forms.gle/rtYc4vscQ2vfKfpAA';
  }

  // -------------------------------------------------------------
  // Admin Login & Dashboard Operations
  // -------------------------------------------------------------
  handleAdminLogin() {
    if (this.adminLoginForm.invalid) {
      this.portalAlert.set({ text: 'Masukkan Username dan Password Admin!', isError: true });
      return;
    }

    const { username, password } = this.adminLoginForm.value;
    this.cbtService.verifyAdminLogin({ username: username || '', password: password || '' }).subscribe({
      next: res => {
        if (res.status === 'success') {
          this.activeScreen.set('ADMIN');
          this.activeAdminTab.set('REKAP');
          this.loadAdminData();
        } else {
          this.portalAlert.set({ text: res.message, isError: true });
        }
      },
      error: err => {
        const msg = err?.error?.message || err?.message || 'Terjadi gangguan koneksi ke server.';
        this.portalAlert.set({ text: 'Gagal login admin: ' + msg, isError: true });
      }
    });
  }

  loadAdminData() {
    this.cbtService.getAdminData().subscribe({
      next: data => {
        if (data.status === 'success') {
          this.adminResults.set(data.results || []);
          this.adminStudents.set(data.students || []);
          this.adminQuestions.set(data.questions || []);
          this.systemConfig.set(data.config || this.systemConfig());
          this.populateAdminForms(data.config);
        }
      },
      error: err => console.error('Error fetching admin data:', err)
    });
    this.loadExternalSyncStatus();
  }

  loadExternalSyncStatus() {
    this.cbtService.getExternalSyncStatus().subscribe({
      next: res => {
        if (res.status === 'success') {
          this.externalSyncStatus.set(res);
          this.externalSyncForm.patchValue({
            enabled: res.sync.enabled,
            allowCompanionFullAccess: res.sync.allowCompanionFullAccess !== false,
            webhookUrl: res.sync.webhookUrl,
            exportUrl: res.sync.exportUrl
          });
        }
      },
      error: err => console.error('Error fetching external sync status:', err)
    });
  }

  // Poin 15: Background auto-sync tanpa reload penuh atau mengganggu input form yang sedang aktif
  silentAdminSync() {
    this.cbtService.getAdminData().subscribe({
      next: data => {
        if (data.status === 'success') {
          this.adminResults.set(data.results || []);
          this.adminStudents.set(data.students || []);
          this.adminQuestions.set(data.questions || []);
        }
      },
      error: (err: unknown) => {
        console.debug('Silent admin auto-sync poll error:', err);
      }
    });
  }

  // Poin 18: Modal Publik Cek Data Peserta Lolos & Data Juara (Strict 7 Hidden Columns)
  openPublicWinnersModal() {
    this.publicSearchKeyword.set('');
    this.publicFilterJenjang.set('ALL');
    this.publicFilterMapel.set('ALL');
    if (this.adminResults().length === 0) {
      this.cbtService.getAdminData().subscribe({
        next: d => {
          if (d && d.results) this.adminResults.set(d.results);
        }
      });
    }
    this.showPublicWinnersModal.set(true);
  }

  closePublicWinnersModal() {
    this.showPublicWinnersModal.set(false);
  }

  // Poin 17: Backup & Restore Data
  openBackupModal() {
    this.showBackupModal.set(true);
  }

  closeBackupModal() {
    this.showBackupModal.set(false);
  }

  downloadFullBackupJson() {
    this.cbtService.exportFullBackup().subscribe({
      next: res => {
        if (res.status === 'success') {
          const str = JSON.stringify(res.backup, null, 2);
          const blob = new Blob([str], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `CBT_OSN_Full_Backup_${new Date().toISOString().slice(0, 10)}.json`;
          a.click();
          URL.revokeObjectURL(url);
          this.showToast('Full Backup JSON berhasil diunduh!', false);
        } else {
          this.showToast('Gagal export backup: ' + res.message, true);
        }
      },
      error: err => this.showToast('Error backup: ' + err.message, true)
    });
  }

  downloadFullBackupExcel() {
    const wb = XLSX.utils.book_new();

    // Sheet Peserta
    const stuAoa = [
      ['ID Siswa', 'Tgl Daftar', 'Nama Anak', 'Nama Wali', 'No WA', 'Sekolah', 'Kota', 'Alamat', 'Kategori', 'Mapel', 'Token', 'Tiket Final'],
      ...this.adminStudents().map(s => [
        s.idSiswa, s.timestampDaftar, s.namaAnak, s.namaWali, s.noWa, s.namaSekolah, s.kota, s.alamat, s.kategoriKelas, s.pilihanMapel, s.tokenAkses, s.statusTiketFinal
      ])
    ];
    const wsStu = XLSX.utils.aoa_to_sheet(stuAoa);
    XLSX.utils.book_append_sheet(wb, wsStu, 'Database_Peserta');

    // Sheet Hasil Ujian
    const resAoa = [
      ['ID Hasil', 'Tgl Ujian', 'Nama Peserta', 'Sekolah', 'Kategori', 'Mapel', 'Babak', 'Nilai', 'Benar', 'Salah', 'Waktu (d)', 'Token'],
      ...this.adminResults().map(r => [
        r.idHasil, r.timestamp, r.namaAnak, r.namaSekolah, r.kategoriKelas, r.mataPelajaran, r.jenisUjian, r.nilaiAkhir, r.totalBenar, r.totalSalah, r.waktuDetik, r.tokenAkses
      ])
    ];
    const wsRes = XLSX.utils.aoa_to_sheet(resAoa);
    XLSX.utils.book_append_sheet(wb, wsRes, 'Hasil_Ujian');

    // Sheet Bank Soal
    const qAoa = [
      ['ID Soal', 'No', 'Babak', 'Mapel', 'Kategori', 'Jenis', 'Teks Soal', 'Opsi A', 'Opsi B', 'Opsi C', 'Opsi D', 'Kunci', 'Bobot'],
      ...this.adminQuestions().map(q => [
        q.idSoal, q.nomorSoal, q.jenisUjian, q.mataPelajaran, q.kategoriKelas, q.jenisSoal, q.teksSoal, q.pilihanA, q.pilihanB, q.pilihanC, q.pilihanD, q.kunciJawaban, q.bobot
      ])
    ];
    const wsQ = XLSX.utils.aoa_to_sheet(qAoa);
    XLSX.utils.book_append_sheet(wb, wsQ, 'Bank_Soal');

    XLSX.writeFile(wb, `CBT_OSN_Full_Backup_${new Date().toISOString().slice(0, 10)}.xlsx`);
    this.showToast('Full Backup Excel (.XLSX) berhasil diunduh!', false);
  }

  handleRestoreBackupFile(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files || !input.files[0]) return;
    const file = input.files[0];
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const text = e.target?.result as string;
        const parsed = JSON.parse(text);
        this.deleteConfirmModal.set({
          title: 'Pulihkan / Restore Database',
          subtitle: `Konfirmasi pemulihan database dari file "${file.name}"`,
          badge: 'RESTORE DATABASE',
          itemDetails: [
            { label: 'Nama File', value: file.name },
            { label: 'Ukuran File', value: `${(file.size / 1024).toFixed(1)} KB` },
            { label: 'Tindakan', value: 'Menimpa seluruh data saat ini dengan file backup' }
          ],
          warningNote: 'PERHATIAN: Pemulihan akan menggantikan data peserta, hasil ujian, dan bank soal saat ini dengan isi file.',
          confirmButtonText: 'Ya, Pulihkan Database Sekarang',
          onConfirm: () => {
            this.deleteConfirmModal.set(null);
            this.cbtService.restoreFullBackup(parsed).subscribe({
              next: res => {
                if (res.status === 'success') {
                  this.showToast('Restore database berhasil dilakukan!', false);
                  this.showBackupModal.set(false);
                  this.loadAdminData();
                } else {
                  this.showToast('Gagal restore: ' + res.message, true);
                }
              },
              error: err => this.showToast('Error restore: ' + err.message, true)
            });
          }
        });
      } catch (err: any) {
        this.showToast('File JSON backup tidak valid: ' + err.message, true);
      }
    };
    reader.readAsText(file);
  }

  // Poin 4: AI Stimulus Image Generator Multi-Provider
  openAiImageGenerator(targetForm: 'edit' | 'manual', initialPrompt?: string) {
    this.aiImageForm.patchValue({
      targetForm,
      prompt: initialPrompt || (targetForm === 'edit' ? this.editQuestionForm.value.teksSoal : this.manualQuestionForm.value.teksSoal) || '',
      provider: 'flux'
    });
    this.generatedAiImageUrl.set('');
    this.showAiImageModal.set(true);
  }

  closeAiImageModal() {
    this.showAiImageModal.set(false);
  }

  generateStimulusImage() {
    const v = this.aiImageForm.value;
    if (!v.prompt || !v.prompt.trim()) {
      this.showToast('Tuliskan prompt deskripsi ilustrasi terlebih dahulu!', true);
      return;
    }
    this.isGeneratingAiImage.set(true);
    this.cbtService.generateAiStimulusImage({
      provider: v.provider || 'flux',
      prompt: v.prompt.trim(),
      apiKey: v.apiKey?.trim() || undefined
    }).subscribe({
      next: res => {
        this.isGeneratingAiImage.set(false);
        if (res.status === 'success' && res.imageUrl) {
          this.generatedAiImageUrl.set(res.imageUrl);
          this.showToast('Gambar ilustrasi berhasil di-generate!', false);
        } else {
          alert('Gagal membuat gambar: ' + res.message);
        }
      },
      error: err => {
        this.isGeneratingAiImage.set(false);
        alert('Gagal menghubungi AI image generator: ' + err.message);
      }
    });
  }

  applyGeneratedAiImage() {
    const url = this.generatedAiImageUrl();
    if (!url) return;
    const target = this.aiImageForm.value.targetForm;
    if (target === 'edit') {
      this.editQuestionForm.patchValue({ gambarStimulusUrl: url });
    } else {
      this.manualQuestionForm.patchValue({ gambarStimulusUrl: url });
    }
    this.showToast('Gambar ilustrasi berhasil dipasangkan pada butir soal!', false);
    this.showAiImageModal.set(false);
  }

  populateAdminForms(cfg: SystemConfig) {
    if (!cfg) return;
    this.configForm.patchValue({
      antiCheatEnabled: String(cfg.ANTI_CHEAT_ENABLED).toUpperCase() === 'TRUE',
      penyisihanMulai: cfg.JADWAL_PENYISIHAN_MULAI || '2026-01-01T00:00',
      penyisihanSelesai: cfg.JADWAL_PENYISIHAN_SELESAI || '2027-12-31T23:59',
      finalMulai: cfg.JADWAL_FINAL_MULAI || '2026-01-01T00:00',
      finalSelesai: cfg.JADWAL_FINAL_SELESAI || '2027-12-31T23:59',
      durasiMenit: Number(cfg.DURASI_UJIAN_MENIT) || 20,
      waAdmin: cfg.WA_ADMIN_FINAL || '6281234567890',
      geminiApiKey: cfg.GEMINI_API_KEY || '',
      bgSimulasi: cfg.CERT_BG_SIMULASI || '',
      bgPenyisihan: cfg.CERT_BG_PENYISIHAN || '',
      bgFinal: cfg.CERT_BG_FINAL || ''
    });

    this.metaConfigForm.patchValue({
      metaPixelEnabled: String(cfg.META_PIXEL_ENABLED).toUpperCase() === 'TRUE',
      metaPixelId: cfg.META_PIXEL_ID || '',
      customHtmlMeta: cfg.CUSTOM_HTML_META || ''
    });
  }

  switchAdminSubTab(tab: AdminTab) {
    this.activeAdminTab.set(tab);
  }

  setRekapSegment(seg: RekapSegment) {
    this.rekapSegment.set(seg);
  }

  showToast(text: string, isError = false) {
    this.adminToast.set({ text, isError });
    setTimeout(() => this.adminToast.set(null), 5000);
  }

  logoutAdmin() {
    this.activeScreen.set('PORTAL');
    this.switchLoginRole('SISWA');
  }

  // -------------------------------------------------------------
  // Sub-Tab 1: Edit Result Modal
  // -------------------------------------------------------------
  openEditResult(r: ExamResult) {
    const s = Number(r.waktuDetik) || 0;
    this.editResultForm.patchValue({
      rowIndex: r.rowIndex,
      idHasil: r.idHasil || '',
      namaPeserta: `${r.namaAnak} (${r.mataPelajaran})`,
      nilaiAkhir: r.nilaiAkhir,
      totalBenar: r.totalBenar,
      totalSalah: r.totalSalah,
      waktuMenit: Math.floor(s / 60),
      waktuDetik: s % 60
    });
    this.showEditResultModal.set(true);
  }

  closeEditResultModal() {
    this.showEditResultModal.set(false);
  }

  onEditBenarInput(val: string | number) {
    const KUOTA_SOAL = 20;
    const num = Math.min(Math.max(Number(val) || 0, 0), KUOTA_SOAL);
    const salah = KUOTA_SOAL - num;
    const skor = Math.round((num / KUOTA_SOAL) * 100);
    this.editResultForm.patchValue({
      totalBenar: num,
      totalSalah: salah,
      nilaiAkhir: skor
    });
  }

  saveEditResult() {
    if (this.editResultForm.invalid) return;
    const v = this.editResultForm.value;
    const KUOTA_SOAL = 20;
    const benar = Math.min(Math.max(Number(v.totalBenar) || 0, 0), KUOTA_SOAL);
    const salah = v.totalSalah !== undefined && !isNaN(Number(v.totalSalah))
      ? Math.max(0, Number(v.totalSalah))
      : KUOTA_SOAL - benar;
    const nilaiAkhir = v.nilaiAkhir !== undefined && !isNaN(Number(v.nilaiAkhir))
      ? Math.min(100, Math.max(0, Number(v.nilaiAkhir)))
      : Math.round((benar / KUOTA_SOAL) * 100);
    const totalDetik = (Number(v.waktuMenit) || 0) * 60 + (Number(v.waktuDetik) || 0);

    const targetRowIndex = Number(v.rowIndex);
    const targetIdHasil = String(v.idHasil || '');

    // 1. Immutable update in main state (adminResults) using .map()
    this.adminResults.update(list =>
      list.map(item => {
        const isMatch = (targetIdHasil && item.idHasil === targetIdHasil) ||
                        (targetRowIndex && item.rowIndex === targetRowIndex);
        if (isMatch) {
          return {
            ...item,
            totalBenar: benar,
            totalSalah: salah,
            nilaiAkhir,
            waktuDetik: totalDetik
          };
        }
        return item;
      })
    );

    // 2. Persist to localStorage
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem('cbt_cached_admin_results', JSON.stringify(this.adminResults()));
      }
    } catch (e) {
      console.debug('Failed to cache results to localStorage', e);
    }

    // 3. Persist directly to backend database API
    this.cbtService
      .updateSingleResult({
        rowIndex: targetRowIndex,
        idHasil: targetIdHasil,
        nilaiAkhir,
        totalBenar: benar,
        totalSalah: salah,
        waktuDetik: totalDetik
      })
      .subscribe({
        next: res => {
          if (res.status === 'success') {
            this.showToast(res.message || 'Data rekapitulasi hasil ujian berhasil diperbarui!', false);
            this.showEditResultModal.set(false);
            this.loadAdminData();
          } else {
            this.showToast(res.message || 'Gagal menyimpan perubahan.', true);
          }
        },
        error: err => {
          this.showToast('Gagal update ke server: ' + (err.error?.message || err.message), true);
        }
      });
  }

  isAllResultRowsSelected(): boolean {
    const list = this.filteredRekapList();
    return list.length > 0 && list.every(r => this.selectedResultIds().includes(r.idHasil));
  }

  toggleSelectAllResultRows(checked: boolean) {
    if (checked) {
      this.selectedResultIds.set(this.filteredRekapList().map(r => r.idHasil));
    } else {
      this.selectedResultIds.set([]);
    }
  }

  toggleSingleResultSelect(idHasil: string, checked: boolean) {
    const cur = [...this.selectedResultIds()];
    if (checked) {
      if (!cur.includes(idHasil)) cur.push(idHasil);
    } else {
      const idx = cur.indexOf(idHasil);
      if (idx >= 0) cur.splice(idx, 1);
    }
    this.selectedResultIds.set(cur);
  }

  closeConfirmDeleteModal() {
    this.deleteConfirmModal.set(null);
  }

  deleteSingleResult(r: ExamResult) {
    this.deleteConfirmModal.set({
      title: 'Hapus Hasil Ujian Peserta',
      subtitle: `Konfirmasi penghapusan data nilai ujian untuk peserta ${r.namaAnak}`,
      badge: 'PERINGATAN PERMANEN',
      itemDetails: [
        { label: 'Nama Peserta', value: r.namaAnak },
        { label: 'Sekolah / Kota', value: `${r.namaSekolah} (${r.kota || '-'})` },
        { label: 'Token Akses', value: r.tokenAkses },
        { label: 'Ujian & Mapel', value: `${r.jenisUjian} - ${r.mataPelajaran}` },
        { label: 'Nilai Akhir', value: `${r.nilaiAkhir} (Benar: ${r.totalBenar}, Salah: ${r.totalSalah})` }
      ],
      warningNote: 'Data hasil ujian ini akan dihapus permanen dari server database dan laporan resmi.',
      confirmButtonText: 'Ya, Hapus Hasil Ujian',
      onConfirm: () => this.executeDeleteSingleResult(r)
    });
  }

  executeDeleteSingleResult(r: ExamResult) {
    this.deleteConfirmModal.set(null);
    // Optimistic update
    this.adminResults.update(list => list.filter(item => item.idHasil !== r.idHasil && !(r.tokenAkses && item.tokenAkses === r.tokenAkses && item.jenisUjian === r.jenisUjian)));
    this.selectedResultIds.update(ids => ids.filter(id => id !== r.idHasil));

    this.cbtService.deleteResult(r.idHasil, r.tokenAkses, r.rowIndex).subscribe({
      next: res => {
        this.showToast(res.message || 'Hasil ujian berhasil dihapus!', res.status !== 'success');
        this.loadAdminData();
      },
      error: err => {
        this.showToast('Gagal menghapus hasil: ' + (err.error?.message || err.message), true);
        this.loadAdminData();
      }
    });
  }

  bulkDeleteResults() {
    const ids = this.selectedResultIds();
    if (!ids.length) {
      this.showToast('Centang minimal satu baris hasil ujian untuk dihapus!', true);
      return;
    }
    const count = ids.length;
    this.deleteConfirmModal.set({
      title: 'Hapus Massal Hasil Ujian',
      subtitle: `Anda memilih ${count} data hasil ujian untuk dihapus secara bersamaan`,
      badge: `${count} DATA DIPILIH`,
      itemDetails: [
        { label: 'Jumlah Baris', value: `${count} rekaman hasil ujian` },
        { label: 'Status Eksekusi', value: 'Penghapusan multi-baris massal' }
      ],
      warningNote: 'Semua nilai, skor, dan waktu pengerjaan dari baris terpilih akan dihapus permanen dari database.',
      confirmButtonText: `Ya, Hapus ${count} Data Hasil Ujian`,
      onConfirm: () => this.executeBulkDeleteResults(ids)
    });
  }

  executeBulkDeleteResults(ids: string[]) {
    this.deleteConfirmModal.set(null);
    const idSet = new Set(ids);
    // Optimistic update
    this.adminResults.update(list => list.filter(item => !idSet.has(item.idHasil)));
    this.selectedResultIds.set([]);

    this.cbtService.deleteResultsBulk(ids).subscribe({
      next: res => {
        this.showToast(res.message || `${ids.length} hasil ujian berhasil dihapus!`, res.status !== 'success');
        this.loadAdminData();
      },
      error: err => {
        this.showToast('Gagal menghapus massal: ' + (err.error?.message || err.message), true);
        this.loadAdminData();
      }
    });
  }

  deleteAllResults() {
    const all = this.adminResults();
    if (!all.length) {
      this.showToast('Tidak ada data hasil ujian untuk dikosongkan.', true);
      return;
    }
    const count = all.length;
    this.deleteConfirmModal.set({
      title: 'Kosongkan Seluruh Hasil Ujian',
      subtitle: 'Tindakan drastis: Mengosongkan seluruh riwayat ujian dari database',
      badge: 'BAHAYA / PERMANEN',
      itemDetails: [
        { label: 'Total Rekaman', value: `${count} data hasil ujian akan dihapus` },
        { label: 'Dampak Laporan', value: 'Tabel rekapitulasi nilai dan metrik akan menjadi kosong' }
      ],
      warningNote: 'PERHATIAN: Seluruh data nilai ujian siswa akan dihapus permanen. Tindakan ini tidak dapat dibatalkan!',
      confirmButtonText: `Ya, Kosongkan Semua (${count} Hasil)`,
      onConfirm: () => this.executeDeleteAllResults()
    });
  }

  executeDeleteAllResults() {
    this.deleteConfirmModal.set(null);
    const ids = this.adminResults().map(r => r.idHasil);
    // Optimistic update
    this.adminResults.set([]);
    this.selectedResultIds.set([]);

    this.cbtService.deleteResultsBulk(ids).subscribe({
      next: res => {
        this.showToast(res.message || 'Seluruh data hasil ujian berhasil dikosongkan.', res.status !== 'success');
        this.loadAdminData();
      },
      error: err => {
        this.showToast('Gagal mengosongkan hasil ujian: ' + (err.error?.message || err.message), true);
        this.loadAdminData();
      }
    });
  }

  // -------------------------------------------------------------
  // WhatsApp CRM Integration
  // -------------------------------------------------------------
  sendWhatsAppCRM(tokenAkses: string) {
    const stu = this.adminStudents().find(s => s.tokenAkses === tokenAkses);
    if (!stu) return;

    const tplId = this.selectedWaTemplateId();
    const tpl = WA_TEMPLATES[tplId] || WA_TEMPLATES['1'];

    const msg = tpl
      .replace(/\{nama_wali\}/g, stu.namaWali)
      .replace(/\{nama_anak\}/g, stu.namaAnak)
      .replace(/\{sekolah\}/g, stu.namaSekolah)
      .replace(/\{kota\}/g, stu.kota)
      .replace(/\{kategori\}/g, stu.kategoriKelas)
      .replace(/\{mapel\}/g, stu.pilihanMapel)
      .replace(/\{token\}/g, stu.tokenAkses);

    let phone = String(stu.noWa || '').replace(/[^0-9]/g, '');
    if (phone.startsWith('0')) phone = '62' + phone.substring(1);

    window.open(`https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(msg)}`, '_blank');
  }

  // -------------------------------------------------------------
  // Sub-Tab 2: Peserta & Final Ticket Management
  // -------------------------------------------------------------
  isStudentSelected(s: Student): boolean {
    const tokens = this.selectedStudentTokens();
    const rows = this.selectedStudentRows();
    return (s.tokenAkses && tokens.includes(s.tokenAkses)) || (s.rowIndex !== undefined && rows.includes(s.rowIndex));
  }

  isAllStudentsSelected(): boolean {
    const list = this.filteredStudentsList();
    if (!list.length) return false;
    return list.every(s => this.isStudentSelected(s));
  }

  toggleSelectAllStudents(checked: boolean) {
    if (checked) {
      const list = this.filteredStudentsList();
      this.selectedStudentRows.set(list.map(s => s.rowIndex || 0));
      this.selectedStudentTokens.set(list.map(s => s.tokenAkses).filter(Boolean));
    } else {
      this.selectedStudentRows.set([]);
      this.selectedStudentTokens.set([]);
    }
  }

  toggleSingleStudentSelect(s: Student, checked: boolean) {
    const curRows = [...this.selectedStudentRows()];
    const curTokens = [...this.selectedStudentTokens()];
    const rIdx = s.rowIndex || 0;
    const token = s.tokenAkses;

    if (checked) {
      if (!curRows.includes(rIdx)) curRows.push(rIdx);
      if (token && !curTokens.includes(token)) curTokens.push(token);
    } else {
      const idxR = curRows.indexOf(rIdx);
      if (idxR >= 0) curRows.splice(idxR, 1);
      if (token) {
        const idxT = curTokens.indexOf(token);
        if (idxT >= 0) curTokens.splice(idxT, 1);
      }
    }
    this.selectedStudentRows.set(curRows);
    this.selectedStudentTokens.set(curTokens);
  }

  toggleStudentFinalIndividual(rowIndex: number) {
    this.cbtService.toggleStudentFinalTicket(rowIndex).subscribe({
      next: res => {
        this.showToast(res.message, res.status !== 'success');
        this.loadAdminData();
      },
      error: err => this.showToast('Gagal mengubah tiket: ' + err.message, true)
    });
  }

  bulkUpdateFinalTickets(status: 'AKTIF_LUNAS' | 'TERKUNCI') {
    const list = this.selectedStudentRows();
    if (!list.length) {
      this.showToast('Pilih minimal satu peserta dengan mencentang kotak!', true);
      return;
    }
    this.cbtService.bulkFinalTicket(list, status).subscribe({
      next: res => {
        this.showToast(res.message, res.status !== 'success');
        this.loadAdminData();
      },
      error: err => this.showToast('Gagal bulk update: ' + err.message, true)
    });
  }

  resetAllQuota() {
    this.deleteConfirmModal.set({
      title: 'Reset Kuota Semua Peserta',
      subtitle: 'Kembalikan riwayat pengerjaan ujian semua peserta ke kuota 0x',
      badge: 'RESET KUOTA',
      itemDetails: [
        { label: 'Target', value: 'Seluruh peserta terdaftar' },
        { label: 'Efek', value: 'Peserta dapat kembali mengerjakan ujian simulasi dan penyisihan' }
      ],
      warningNote: 'Kuota pengerjaan ujian seluruh peserta akan di-reset menjadi 0x (kuota penuh kembali).',
      confirmButtonText: 'Ya, Reset Semua Kuota',
      onConfirm: () => {
        this.deleteConfirmModal.set(null);
        this.cbtService.resetQuota('MASSAL').subscribe({
          next: res => {
            this.showToast(res.message, false);
            this.loadAdminData();
          },
          error: err => this.showToast('Gagal reset: ' + err.message, true)
        });
      }
    });
  }

  resetSingleQuota(token: string) {
    this.cbtService.resetQuota('INDIVIDU', token).subscribe({
      next: res => {
        this.showToast(res.message, false);
        this.loadAdminData();
      },
      error: err => this.showToast('Gagal reset: ' + err.message, true)
    });
  }

  deleteSingleStudent(s: Student) {
    this.deleteConfirmModal.set({
      title: 'Hapus Data Peserta',
      subtitle: `Konfirmasi penghapusan data peserta ${s.namaAnak}`,
      badge: 'HAPUS PERMANEN',
      itemDetails: [
        { label: 'Nama Peserta', value: s.namaAnak },
        { label: 'Nama Wali', value: s.namaWali },
        { label: 'Asal Sekolah', value: `${s.namaSekolah} (${s.kota || '-'})` },
        { label: 'Token Akses', value: s.tokenAkses },
        { label: 'Kategori / Mapel', value: `${s.kategoriKelas} - ${s.pilihanMapel}` }
      ],
      warningNote: 'Data peserta beserta kartu ujian dan seluruh hasil ujian peserta ini akan dihapus dari sistem.',
      confirmButtonText: 'Ya, Hapus Peserta Ini',
      onConfirm: () => this.executeDeleteSingleStudent(s)
    });
  }

  executeDeleteSingleStudent(s: Student) {
    this.deleteConfirmModal.set(null);
    // Optimistic update
    this.adminStudents.update(list => list.filter(item => item.idSiswa !== s.idSiswa && item.tokenAkses !== s.tokenAkses));
    this.adminResults.update(list => list.filter(r => r.tokenAkses !== s.tokenAkses));
    this.selectedStudentRows.update(rows => rows.filter(r => r !== s.rowIndex));
    this.selectedStudentTokens.update(toks => toks.filter(t => t !== s.tokenAkses));

    this.cbtService.deleteStudent(s.idSiswa, s.tokenAkses, s.rowIndex).subscribe({
      next: res => {
        this.showToast(res.message || 'Peserta berhasil dihapus!', res.status !== 'success');
        this.loadAdminData();
      },
      error: err => {
        this.showToast('Gagal menghapus peserta: ' + (err.error?.message || err.message), true);
        this.loadAdminData();
      }
    });
  }

  bulkDeleteStudents() {
    const selectedTokens = this.selectedStudentTokens();
    const selectedRows = this.selectedStudentRows();
    if (!selectedTokens.length && !selectedRows.length) {
      this.showToast('Centang minimal satu peserta yang ingin dihapus!', true);
      return;
    }

    const targetStudents = this.adminStudents().filter(s => 
      (s.tokenAkses && selectedTokens.includes(s.tokenAkses)) || 
      (s.rowIndex !== undefined && selectedRows.includes(s.rowIndex))
    );

    if (!targetStudents.length) {
      this.showToast('Tidak ada data peserta yang cocok untuk dihapus!', true);
      return;
    }

    const count = targetStudents.length;
    this.deleteConfirmModal.set({
      title: 'Hapus Massal Data Peserta',
      subtitle: `Anda memilih ${count} data peserta untuk dihapus secara bersamaan`,
      badge: `${count} PESERTA DIPILIH`,
      itemDetails: [
        { label: 'Jumlah Peserta', value: `${count} siswa` },
        { label: 'Contoh Peserta', value: targetStudents.slice(0, 3).map(s => s.namaAnak).join(', ') + (count > 3 ? ` ...dan ${count - 3} lainnya` : '') },
        { label: 'Dampak Penghapusan', value: 'Kartu ujian, token, dan seluruh nilai ujian terkait akan ikut terhapus' }
      ],
      warningNote: 'Data peserta terpilih akan dihapus permanen dari server database.',
      confirmButtonText: `Ya, Hapus ${count} Peserta Terpilih`,
      onConfirm: () => this.executeBulkDeleteStudents(targetStudents)
    });
  }

  executeBulkDeleteStudents(targetStudents: Student[]) {
    this.deleteConfirmModal.set(null);
    const targetIds = new Set(targetStudents.map(s => s.idSiswa).filter(Boolean));
    const targetTokens = new Set(targetStudents.map(s => s.tokenAkses).filter(Boolean));

    // Optimistic update
    this.adminStudents.update(list => list.filter(s => !targetIds.has(s.idSiswa) && !targetTokens.has(s.tokenAkses)));
    this.adminResults.update(list => list.filter(r => !targetTokens.has(r.tokenAkses)));
    this.selectedStudentRows.set([]);
    this.selectedStudentTokens.set([]);

    // Collect identifier list (idSiswa or tokenAkses)
    const idList = targetStudents.map(s => s.idSiswa || s.tokenAkses);
    this.cbtService.deleteStudentsBulk(idList).subscribe({
      next: res => {
        this.showToast(res.message || `${targetStudents.length} peserta berhasil dihapus!`, res.status !== 'success');
        this.loadAdminData();
      },
      error: err => {
        this.showToast('Gagal menghapus peserta massal: ' + (err.error?.message || err.message), true);
        this.loadAdminData();
      }
    });
  }

  // -------------------------------------------------------------
  // Sub-Tab 3: Bank Soal, Excel & AI Generator
  // -------------------------------------------------------------
  downloadQuestionTemplate() {
    const rows = [
      [
        'ID_Soal', 'Nomor_Soal', 'Jenis_Ujian', 'Mata_Pelajaran', 'Kategori_Kelas',
        'Jenis_Soal', 'Teks_Stimulus', 'Gambar_Stimulus_URL', 'Teks_Soal', 'Gambar_Soal_URL',
        'Pilihan_A', 'Pilihan_B', 'Pilihan_C', 'Pilihan_D', 'Kunci_Jawaban', 'Pembahasan', 'Bobot'
      ],
      [
        'TPL-001', 1, 'Babak Penyisihan', 'Matematika', 'KATEGORI B (SD/MI)', 'PG',
        'Sebuah taman berbentuk persegi panjang dengan panjang 12 m dan lebar 8 m.',
        'https://images.unsplash.com/photo-1509228468518-180dd4864904?w=600',
        'Berapakah keliling taman tersebut?', '',
        '20 meter', '40 meter', '60 meter', '96 meter', 'B',
        'Keliling = 2 x (12 + 8) = 40 meter.', 5
      ],
      [
        'TPL-002', 2, 'Babak Penyisihan', 'IPA', 'KATEGORI B (SD/MI)', 'PG_Kompleks',
        'Perhatikan ciri-ciri makhluk hidup vertebrata.',
        'https://images.unsplash.com/photo-1532094349884-543bc11b234d?w=600',
        'Manakah hewan yang termasuk kelompok Mamalia? (Pilih > 1)', '',
        'Ikan Paus', 'Burung Elang', 'Kelelawar', 'Katak Hijau', 'A,C',
        'Paus dan Kelelawar menyusui anaknya (Mamalia).', 5
      ]
    ];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template_Master_Soal');
    XLSX.writeFile(wb, 'Format_Template_Import_Soal_OSN.xlsx');
  }

  handleExcelImport(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = e => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const jsonRows: any[] = XLSX.utils.sheet_to_json(sheet, { defval: '' });

        if (!jsonRows.length) {
          this.showToast('File Excel kosong atau tidak terbaca!', true);
          return;
        }

        this.cbtService.importQuestions(jsonRows).subscribe({
          next: res => {
            this.showToast(res.message, res.status !== 'success');
            this.loadAdminData();
          },
          error: err => this.showToast('Gagal import: ' + err.message, true)
        });
      } catch (err: any) {
        this.showToast('Format Excel tidak valid: ' + err.message, true);
      }
    };
    reader.readAsArrayBuffer(file);
  }

  exportQuestionsExcel() {
    const qList = this.adminQuestions();
    const rows = [
      [
        'ID_Soal', 'Nomor_Soal', 'Jenis_Ujian', 'Mata_Pelajaran', 'Kategori_Kelas',
        'Jenis_Soal', 'Teks_Stimulus', 'Gambar_Stimulus_URL', 'Teks_Soal', 'Gambar_Soal_URL',
        'Pilihan_A', 'Pilihan_B', 'Pilihan_C', 'Pilihan_D', 'Kunci_Jawaban', 'Pembahasan', 'Bobot'
      ]
    ];
    qList.forEach(q => {
      rows.push([
        q.idSoal, String(q.nomorSoal), q.jenisUjian, q.mataPelajaran, q.kategoriKelas,
        q.jenisSoal, q.teksStimulus, q.gambarStimulusUrl, q.teksSoal, q.gambarSoalUrl,
        q.pilihanA, q.pilihanB, q.pilihanC, q.pilihanD, q.kunciJawaban || '', q.pembahasan || '', String(q.bobot)
      ]);
    });
    const ws = XLSX.utils.aoa_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Bank_Soal_OSN');
    XLSX.writeFile(wb, 'Export_Bank_Soal_OSN.xlsx');
  }

  saveManualQuestion() {
    if (this.manualQuestionForm.invalid) {
      this.showToast('Mohon lengkapi seluruh field pertanyaan yang bertanda bintang!', true);
      return;
    }
    const val = this.manualQuestionForm.value;
    this.cbtService.saveQuestion(val as any).subscribe({
      next: res => {
        this.showToast(res.message, false);
        this.manualQuestionForm.reset({
          nomorSoal: this.adminQuestions().length + 1,
          jenisUjian: 'Babak Penyisihan',
          jenisSoal: 'PG',
          mataPelajaran: 'Matematika',
          kategoriKelas: 'KATEGORI B (SD/MI)',
          bobot: 5,
          kunciJawaban: 'A'
        });
        this.loadAdminData();
      },
      error: err => this.showToast('Gagal simpan: ' + err.message, true)
    });
  }

  setQuestionFilterBabak(value: string) {
    this.questionFilterBabak.set(value);
    this.questionPage.set(1);
  }

  setQuestionFilterMapel(value: string) {
    this.questionFilterMapel.set(value);
    this.questionPage.set(1);
  }

  setQuestionFilterKategori(value: string) {
    this.questionFilterKategori.set(value);
    this.questionPage.set(1);
  }

  setQuestionSearchKeyword(value: string) {
    this.questionSearchKeyword.set(value);
    this.questionPage.set(1);
  }

  resetQuestionFilters() {
    this.questionFilterBabak.set('ALL');
    this.questionFilterMapel.set('ALL');
    this.questionFilterKategori.set('ALL');
    this.questionSearchKeyword.set('');
    this.questionPage.set(1);
  }

  setQuestionPage(page: number) {
    const clamped = Math.min(Math.max(1, page), this.questionTotalPages());
    this.questionPage.set(clamped);
  }

  isAllQuestionsSelected(): boolean {
    const list = this.paginatedAdminQuestions();
    return list.length > 0 && list.every(q => this.selectedQuestionIds().includes(q.idSoal));
  }

  deleteQuestion(idSoal: string) {
    const q = this.adminQuestions().find(item => item.idSoal === idSoal);
    this.deleteConfirmModal.set({
      title: 'Hapus Butir Soal',
      subtitle: `Konfirmasi penghapusan butir soal ${idSoal}`,
      badge: 'HAPUS SOAL',
      itemDetails: [
        { label: 'ID Soal', value: idSoal },
        { label: 'Nomor Soal', value: q ? `#${q.nomorSoal}` : '-' },
        { label: 'Babak & Mapel', value: q ? `${q.jenisUjian} - ${q.mataPelajaran}` : '-' },
        { label: 'Pertanyaan', value: q ? (q.teksSoal.length > 80 ? q.teksSoal.substring(0, 80) + '...' : q.teksSoal) : '-' }
      ],
      warningNote: 'Nomor butir soal yang tersisa akan otomatis diurutkan kembali secara rapi.',
      confirmButtonText: 'Ya, Hapus Butir Soal Ini',
      onConfirm: () => this.executeDeleteQuestion(idSoal)
    });
  }

  executeDeleteQuestion(idSoal: string) {
    this.deleteConfirmModal.set(null);
    // Optimistic update: remove and re-number remaining questions
    this.adminQuestions.update(list => {
      const remaining = list.filter(q => q.idSoal !== idSoal);
      return remaining.map((q, idx) => ({ ...q, nomorSoal: idx + 1 }));
    });
    this.selectedQuestionIds.update(ids => ids.filter(id => id !== idSoal));

    this.cbtService.deleteQuestion(idSoal).subscribe({
      next: res => {
        this.showToast(res.message || 'Butir soal berhasil dihapus!', res.status !== 'success');
        this.loadAdminData();
      },
      error: err => {
        this.showToast('Gagal menghapus soal: ' + (err.error?.message || err.message), true);
        this.loadAdminData();
      }
    });
  }

  toggleSelectAllQuestions(checked: boolean) {
    const visibleIds = this.paginatedAdminQuestions().map(q => q.idSoal);
    if (checked) {
      const merged = new Set([...this.selectedQuestionIds(), ...visibleIds]);
      this.selectedQuestionIds.set(Array.from(merged));
    } else {
      const visibleSet = new Set(visibleIds);
      this.selectedQuestionIds.update(ids => ids.filter(id => !visibleSet.has(id)));
    }
  }

  toggleSingleQuestionSelect(idSoal: string, checked: boolean) {
    const cur = [...this.selectedQuestionIds()];
    if (checked) {
      if (!cur.includes(idSoal)) cur.push(idSoal);
    } else {
      const idx = cur.indexOf(idSoal);
      if (idx >= 0) cur.splice(idx, 1);
    }
    this.selectedQuestionIds.set(cur);
  }

  bulkDeleteQuestions() {
    const ids = this.selectedQuestionIds();
    if (!ids.length) {
      this.showToast('Centang minimal satu butir soal untuk dihapus!', true);
      return;
    }
    const count = ids.length;
    this.deleteConfirmModal.set({
      title: 'Hapus Massal Butir Soal',
      subtitle: `Anda memilih ${count} butir soal untuk dihapus secara bersamaan`,
      badge: `${count} SOAL DIPILIH`,
      itemDetails: [
        { label: 'Jumlah Soal', value: `${count} butir soal terpilih` },
        { label: 'Daftar ID Soal', value: ids.slice(0, 5).join(', ') + (count > 5 ? ` ...dan ${count - 5} lainnya` : '') },
        { label: 'Penomoran Ulang', value: 'Sisa butir soal akan otomatis dinomori ulang dari 1' }
      ],
      warningNote: 'Butir-butir soal yang dipilih akan dihapus permanen dari bank soal ujian.',
      confirmButtonText: `Ya, Hapus ${count} Soal Terpilih`,
      onConfirm: () => this.executeBulkDeleteQuestions(ids)
    });
  }

  executeBulkDeleteQuestions(ids: string[]) {
    this.deleteConfirmModal.set(null);
    const idSet = new Set(ids);
    // Optimistic update: remove and re-number remaining
    this.adminQuestions.update(list => {
      const remaining = list.filter(q => !idSet.has(q.idSoal));
      return remaining.map((q, idx) => ({ ...q, nomorSoal: idx + 1 }));
    });
    this.selectedQuestionIds.set([]);

    this.cbtService.deleteQuestionsBulk(ids).subscribe({
      next: res => {
        this.showToast(res.message || `${ids.length} butir soal berhasil dihapus!`, res.status !== 'success');
        this.loadAdminData();
      },
      error: err => {
        this.showToast('Gagal menghapus soal massal: ' + (err.error?.message || err.message), true);
        this.loadAdminData();
      }
    });
  }

  openAiGenerator() {
    // Synchronize selected topics from existing form value
    const curTopik = (this.aiGenForm.value.topik || '').split(',').map(t => t.trim()).filter(Boolean);
    this.selectedTopics.set(curTopik);
    this.showAiGeneratorModal.set(true);
  }

  closeAiGenerator() {
    this.showAiGeneratorModal.set(false);
  }

  getSuggestedTopics(): string[] {
    const kurikulum = this.aiGenForm.value.kurikulum || 'Kurikulum Campuran / Semua Kurikulum (Merdeka, Cambridge, IB, Singapore)';
    const mapel = this.aiGenForm.value.mataPelajaran || 'Matematika';
    const kat = this.aiGenForm.value.kategoriKelas || 'KATEGORI B (SD/MI)';
    const isCampuran = kurikulum.includes('Campuran') || kurikulum.includes('Semua');

    if (kat.includes('PAUD') || kat.includes('TK')) {
      if (mapel === 'Matematika') {
        return [
          'Mengenal Angka dan Pola Bilangan Konkret (1-20)',
          'Geometri Bentuk Dasar: Segitiga, Persegi, Persegi Panjang & Lingkaran',
          'Perbandingan Ukuran: Panjang-Pendek, Tinggi-Rendah & Besar-Kecil',
          'Operasi Hitung Bergambar dengan Objek Hewan & Buah-buahan',
          'Pengelompokan Benda Berdasarkan Warna dan Ukuran',
          'Konsep Spasial: Atas-Bawah, Kiri-Kanan, Depan-Belakang',
          'Pengenalan Waktu Dasar: Pagi, Siang, Sore & Malam Hari',
          'Pola Urutan Simbol dan Objek Visual Berulang'
        ];
      }
      if (mapel === 'IPA') {
        return [
          'Mengenal Panca Indera dan Bagian Anggota Tubuh Manusia',
          'Klasifikasi Hewan Peliharaan vs Hewan Liar dan Habitatnya',
          'Mengenal Cuaca, Musim, Siang & Malam serta Benda Langit',
          'Siklus Pertumbuhan Tanaman, Daun & Bunga di Sekitar Rumah',
          'Benda Terapung vs Tenggelam dalam Air',
          'Kebersihan Diri, Makanan Bergizi Sehat & Lingkungan Bersih',
          'Suara Hewan dan Sumber Bunyi di Alam Sekitar',
          'Perubahan Wujud Sederhana: Es Mencair & Air Menguap'
        ];
      }
      return [
        'Pengenalan Huruf Vokal (A-I-U-E-O) dan Objek Sehari-hari',
        'Kosakata Deskriptif Hewan, Buah, dan Warna-Warni',
        'Cerita Bergambar Sederhana & Menemukan Makna Cerita',
        'Menyusun Kata Bergambar 3-4 Huruf Bermakna',
        'Lawan Kata Sederhana (Panas-Dingin, Senang-Sedih)',
        'Ungkapan Santun: Tolong, Maaf, dan Terima Kasih',
        'Mengenal Nama Hari dalam Seminggu',
        'Dongeng Edukatif Fabel Hewan Nusantara'
      ];
    }

    if (kat.includes('SD/MI')) {
      // Kurikulum Campuran / Semua Kurikulum (Default & Rekomendasi Utama)
      if (isCampuran) {
        if (mapel === 'Matematika') {
          return [
            'Bar Modeling Method: Pemecahan Masalah Pecahan, Rasio & Perbandingan',
            'Olimpiade Non-Routine Heuristics: Pola Bilangan & Deret Aritmetika',
            'Geometri Terapan: Sudut Poligon, Keliling & Luas Bangun Datar Gabungan',
            'KPK, FPB dan Pemecahan Masalah Kontekstual Harian Terpadu',
            'Operasi Hitung Campuran Bilangan Bulat, Pecahan & Desimal Bertingkat',
            'Kecepatan, Jarak, Waktu Tempuh & Pertemuan Dua Objek Bergerak',
            'Pengolahan Data Statistik: Mean, Modus, Median & Analisis Diagram',
            'Teori Bilangan: Bilangan Prima, Faktor Prima & Sifat Keterbagian',
            'Luas Permukaan & Volume Kubus, Balok serta Bangun Ruang Sederhana',
            'Logika Matematika Spasial, Koordinat Cartesius & Transformasi Bentuk',
            'Perbandingan Senilai, Berbalik Nilai & Perhitungan Skala Peta',
            'Aritmetika Sosial: Untung-Rugi, Diskon Persentase & Modal Usaha'
          ];
        }
        if (mapel === 'IPA') {
          return [
            'Interaksi Sistem Organ: Sistem Peredaran Darah & Pernapasan Manusia',
            'Rantai Makanan, Jaring-Jaring Makanan & Keseimbangan Ekosistem Tropis',
            'Gaya Gesek, Gravitasi, Magnet & Analisis Hukum Newton Sederhana',
            'Rangkaian Listrik Seri, Paralel & Konduktivitas Termal Material',
            'Perubahan Wujud Zat, Kalor, Pemuaian & Konversi Termometer Suhu',
            'Sistem Tata Surya, Gerakan Rotasi-Revolusi Bumi serta Fase Bulan',
            'Adaptasi Morfologi & Fisiologi Hewan serta Tumbuhan Terhadap Lingkungan',
            'Fotosintesis, Transportasi Tumbuhan & Uji Bahan Makanan Bergizi',
            'Sumber Energi Terbarukan, Konservasi Energi & Dampak Perubahan Iklim',
            'Struktur Lapisan Bumi, Siklus Air Hidrologi & Fenomena Bencana Alam',
            'Sifat Cahaya: Pembiasan, Pemantulan, Cermin & Pembentukan Bayangan',
            'Inkuiri Eksperimen Sains: Variabel Bebas, Terikat & Kontrol Hipotesis'
          ];
        }
        if (mapel === 'Bahasa Indonesia') {
          return [
            'Analisis Ide Pokok, Fakta, Opini & Simpulan Teks Eksplanasi Ilmiah',
            'Unsur Intrinsik Cerita Fabel Edukatif & Nilai Moral Karakter Bangsa',
            'Kaidah Kata Baku, Konjungsi Kausalitas & Tanda Baca Sesuai EYD/PUEBI',
            'Membedakan Kalimat Efektif, Kalimat Majemuk & Kerancuan Kalimat',
            'Analisis Teks Berita, Infografis & Argumentasi Berbasis Data Aktual',
            'Majas / Gaya Bahasa Personifikasi, Metafora, Hiperbola & Asosiasi',
            'Menulis & Menganalisis Struktur Teks Narasi, Deskripsi & Prosedur',
            'Kosakata Kontekstual, Antonim, Sinonim & Makna Ungkapan Idiomatik',
            'Parafrase Teks Bacaan & Teknik Menemukan Informasi Tersurat/Tersirat',
            'Evaluasi Kritis Kredibilitas Informasi dalam Wacana Komparatif'
          ];
        }
        return [
          'Reading Comprehension: Main Idea, Tone & Deep Inferences from Passages',
          'Vocabulary in Context: Synonyms, Antonyms, Collocations & Phrasal Verbs',
          'Grammar Mastery: Tenses Integration (Past Simple vs Present Perfect vs Continuous)',
          'Logical Connectors: Cause, Effect, Contrast & Cohesion in Paragraphs',
          'Identifying Author’s Purpose, Point of View & Target Audience',
          'Conditional Sentences (Type 0, 1, and 2) in Dialogue Scenarios',
          'Comparative & Superlative Adjectives with Irregular Forms',
          'Scanning & Skimming Strategy for Academic Fact-Retrieval',
          'Error Analysis: Subject-Verb Agreement, Pronouns & Prepositions',
          'Critical Analysis of Short Stories, Folk Tales & Informational Articles'
        ];
      }

      if (kurikulum === 'Cambridge') {
        if (mapel === 'Matematika') {
          return [
            'Fractions, Decimals and Percentages Word Problems & Equivalence',
            'Properties of 2D Polygons, Symmetry Lines and Interior Angles',
            'Time, Distance, Speed Foundation and Multistep Word Challenges',
            'Data Handling, Frequency Tables, Pictograms and Bar Graphs',
            'Number Sequences, Term-to-Term Rules and Algebraic Formulas',
            'Ratio and Proportion Real-World Modeling in Scale Maps',
            'Perimeter and Area of Compound Shapes & Parallelograms',
            'Probability Scale, Certainty and Experimental Likelihood'
          ];
        }
        if (mapel === 'IPA') {
          return [
            'Habitats, Adaptations, Bio-diversity and Complex Food Chains',
            'Electrical Circuits: Cells, Switches, Lamps and Conductors',
            'States of Matter, Particle Theory and Reversible Changes',
            'Forces, Friction, Air Resistance and Gravity Inquiries',
            'Human Body: Bones, Muscles and Digestive Organ Coordination',
            'Plant Life Cycle, Pollination, Seed Dispersal and Germination',
            'Light Traveling in Straight Lines, Shadows and Reflections',
            'Scientific Investigations: Fair Testing and Evidence Collection'
          ];
        }
      }

      if (kurikulum === 'Singapore') {
        if (mapel === 'Matematika') {
          return [
            'Bar Modeling Method: Fraction and Ratio Multi-Step Comparisons',
            'Heuristics Non-Routine Math Olympiad Problem Solving Strategies',
            'Area and Perimeter of Composite Geometrical Figures & Circles',
            'Algebraic Thinking, Variables and Pattern Generalisation',
            'Speed, Average Speed and Rate Problems with Dual Travelers',
            'Percentage Increases, Decreases, Discounts and GST Concept',
            'Volume of Liquids, Prisms and Rate of Flow in Tanks',
            'Spatial Visualization and Nets of 3D Geometric Solids'
          ];
        }
        if (mapel === 'IPA') {
          return [
            'System Interactions: Human Circulatory, Respiratory & Digestive',
            'Energy Forms, Transformations and Conservation Principles',
            'Ecosystem Dynamics, Adaptations and Ecological Balance',
            'Plant Transport Systems, Xylem, Phloem and Transpiration',
            'Magnets: Magnetic Fields, Poles and Industrial Applications',
            'Matter: Mass, Volume and Density Interactions',
            'Reproduction in Flowering Plants and Animal Life Cycles',
            'Forces: Gravitational Force, Elastic Spring Force and Friction'
          ];
        }
      }

      if (kurikulum === 'IB') {
        if (mapel === 'Matematika') {
          return [
            'Spatial Reasoning & Geometric Coordinate Modeling',
            'Quantitative Inquiries into Patterns, Sequences & Golden Ratio',
            'Probabilistic Thinking in Environmental Real-World Data Sets',
            'Multi-Step Mathematical Logic in Global Trade and Currencies',
            'Measurement Accuracy, Estimation and Scientific Notation',
            'Data Representations and Statistical Interpretation of Trends',
            'Geometry of Sustainable Architectural Structures and Tessellations',
            'Linear Functions as Models for Natural Phenomena'
          ];
        }
        if (mapel === 'IPA') {
          return [
            'Ecological Interdependence and Global Climate Change Evidence',
            'Scientific Inquiries: Variables, Hypotheses and Controlled Testing',
            'Human Body Systems and Physiological Adaptations to Extreme Climates',
            'Renewable Energy Sources, Storage and Global Sustainability Impact',
            'Chemical Changes vs Physical Changes in Industrial Processes',
            'Biodiversity Conservation, Endangered Species and Ecosystem Resilience',
            'Light, Sound Waves and Oceanic Communication Systems',
            'Earth Spheres: Biosphere, Atmosphere, Hydrosphere & Geosphere Synergy'
          ];
        }
      }

      // Kurikulum Merdeka (SD)
      if (mapel === 'Matematika') {
        return [
          'Operasi Hitung Campuran Pecahan & Desimal Terapan',
          'Geometri Sudut, Keliling & Luas Bangun Datar Gabungan',
          'KPK, FPB dan Pemecahan Masalah Kontekstual Harian',
          'Statistika Pengolahan Data Diagram Batang & Rata-Rata',
          'Perbandingan Senilai dan Skala Peta Geografis',
          'Pola Bilangan Aritmetika dan Geometri Sederhana',
          'Pengukuran Volume Kubus, Balok dan Satuan Debit Air',
          'Aritmetika Sosial: Pembelian, Penjualan & Keuntungan'
        ];
      }
      if (mapel === 'IPA') {
        return [
          'Rantai Makanan & Jaring-Jaring Ekosistem Hutan Hujan Tropis',
          'Pengaruh Gaya Gesek, Gaya Gravitasi & Magnet pada Gerak Benda',
          'Sistem Pernapasan dan Peredaran Darah Manusia',
          'Perubahan Wujud Zat Kalor dan Perpindahan Panas',
          'Sistem Tata Surya & Gerakan Rotasi-Revolusi Bumi',
          'Adaptasi Hewan dan Tumbuhan Terhadap Habitat Ekstrem',
          'Sifat Cahaya dan Optik pada Cermin serta Lensa',
          'Konservasi Energi dan Pembangkit Listrik Ramah Lingkungan'
        ];
      }
      if (mapel === 'Bahasa Indonesia') {
        return [
          'Analisis Ide Pokok, Fakta dan Opini dalam Teks Eksplanasi',
          'Menemukan Amanat dan Unsur Intrinsik Cerita Fabel Edukatif',
          'Penggunaan Kata Baku, Konjungsi Kausalitas & Tanda Baca PUEBI',
          'Menyimpulkan Wacana Berita & Artikel Ilmiah Populer',
          'Makna Kata Majas Personifikasi dan Metafora Kontekstual',
          'Membedakan Kalimat Aktif dan Kalimat Pasif dalam Paragraf',
          'Struktur Teks Narasi, Deskripsi, dan Prosedur Sederhana',
          'Menemukan Informasi Tersurat dan Tersirat dalam Wacana'
        ];
      }
      return [
        'Reading Comprehension: Main Idea & Inference from Short Stories',
        'Vocabulary Building: Synonyms, Antonyms & Context Clues',
        'Simple Past Tense vs Present Perfect in Narrative Writing',
        'Cause and Effect Connectors in Descriptive Paragraphs',
        'Identifying Characters and Plot Twists in Moral Stories',
        'Prepositions of Time, Place, and Direction in Action Scenarios',
        'Modal Auxiliaries (Can, Should, Must) in Daily Conversations',
        'Describing People, Places, and Natural Wonders of Indonesia'
      ];
    }

    // Default SMP/MTs (Kategori C)
    if (isCampuran) {
      if (mapel === 'Matematika') {
        return [
          'Aljabar Linear, Sistem Persamaan Linear Dua Variabel (SPLDV) & Kuadrat',
          'Teorema Pythagoras, Tripel Pythagoras & Aplikasi Bangun Ruang Sisi Lengkung',
          'Statistika Tingkat Lanjut: Ukuran Pemusatan, Jangkauan Interkuartil & Boxplot',
          'Pola Barisan Bilangan Bertingkat, Deret Aritmetika & Geometri Olimpiade',
          'Transformasi Geometri: Refleksi, Translasi, Rotasi & Dilatasi Koordinat',
          'Teori Peluang Kombinatorik, Permutasi Sederhana & Kejadian Majemuk',
          'Teori Bilangan Olimpiade: Modulo, Sisa Pembagian & Digit Terakhir',
          'Kesebangunan dan Kekongruenan Segitiga serta Poligon Terapan',
          'Trigonometri Dasar: Sinus, Cosinus, Tangen pada Segitiga Siku-siku',
          'Lingkaran: Sudut Pusat, Sudut Keliling, Garis Singgung Persekutuan Dua Lingkaran',
          'Aritmetika Sosial Tingkat Lanjut: Bunga Majemuk, Pajak & Perbankan',
          'Pertidaksamaan Linear dan Nilai Mutlak Satu Variabel'
        ];
      }
      if (mapel === 'IPA') {
        return [
          'Hukum Gerak Newton (I, II, III), Usaha, Energi Mekanik & Daya Terapan',
          'Tekanan Zat Padat, Tekanan Hidrostatis, Hukum Pascal & Archimedes Fluida',
          'Sistem Ekskresi, Sistem Koordinasi Saraf & Regulasi Hormon Manusia',
          'Pewarisan Sifat Monohibrid, Dihibrid Hukum Mendel & Struktur DNA/RNA',
          'Listrik Dinamis, Hukum Ohm, Hukum Kirchhoff & Biaya Energi Listrik Rumah',
          'Zat Aditif Makanan, Pengawet Alami/Sintetis, Zat Adiktif & Psikotropika',
          'Termodinamika Sederhana: Asas Black, Kalor Laten & Konveksi Atmosfer',
          'Gelombang Mekanik, Cepat Rambat Bunyi, Efek Doppler & Resonansi Akustik',
          'Optik Geometris: Cermin Lengkung, Pembiasan Lensa & Cacat Mata Manusia',
          'Sistem Reproduksi Manusia, Gametogenesis & Penyakit Menular Reproduksi',
          'Bioteknologi Konvensional vs Modern: Fermentasi, Rekayasa Genetika & Kultur Jaringan',
          'Kimia Unsur, Senyawa, Campuran, Pemisahan Campuran & Skala pH Asam-Basa'
        ];
      }
      if (mapel === 'Bahasa Indonesia') {
        return [
          'Analisis Struktur Retorika, Kohesi & Koherensi Teks Diskusi Kritis',
          'Kritik Sastra: Analisis Diksi, Majas, Citraan & Nilai Filosofis Puisi/Cerpen',
          'Kaidah Kalimat Efektif, Logika Bahasa Baku & Tata Istilah Sesuai EYD',
          'Argumentasi Kritis Berbasis Data & Fakta pada Teks Editorial dan Tajuk Rencana',
          'Teks Laporan Hasil Observasi (LHO) & Validitas Fakta Empiris Penulis',
          'Teks Eksplanasi Fenomena Sosial & Kultural Nusantara: Kronologis & Kausalitas',
          'Teknik Debat Formal: Mosi, Afirmasi, Oposisi, Argumen Logis & Bidasan',
          'Analisis Teks Cerita Inspiratif & Resonansi Nilai Kemanusiaan Global',
          'Membedakan Berita Fakta, Misinformasi, Opini Terselubung & Bias Narasi',
          'Karya Tulis Ilmiah Populer: Perumusan Masalah, Hipotesis & Sitasi Akademik'
        ];
      }
      return [
        'Critical Reading Analysis: Rhetorical Strategies, Author Stance & Subtext',
        'Complex Syntactic Structures: Inversion, Relative Clauses & Participle Clauses',
        'Academic Vocabulary in Context: Context Clues, Etymology & Connotation Nuances',
        'Conditional Structures (Mixed Conditionals, Wish/If Only) in Formal Debates',
        'Argumentative Essay Architecture: Thesis Statement, Counterclaims & Rebuttal',
        'Idiomatic Expressions, Figurative Language & Metaphors in English Literature',
        'Cohesive Devices: Contrast, Causality, Exemplification & Summation Connectors',
        'Passive Voice Transformations in Scientific & Technical Discourse',
        'Reported Speech Shifts in Investigative Journalism & Academic Interviews',
        'Comparative Synthesis: Drawing Parallels Across Two Distinct Thematic Texts'
      ];
    }

    // Default SMP/MTs (Kategori C)
    if (kurikulum === 'Cambridge') {
      if (mapel === 'Matematika') {
        return [
          'Linear Equations, Inequalities and Quadratic Expansions',
          'Pythagoras Theorem and Trigonometric Ratios (Sin, Cos, Tan)',
          'Volume and Surface Area of Prisms, Cylinders and Cones',
          'Probability, Venn Diagrams and Independent Events in Olympiads',
          'Simultaneous Equations by Substitution and Elimination',
          'Coordinate Geometry: Gradients, Midpoints and Parallel Lines',
          'Indices, Standard Form and Significant Figures in Science',
          'Transformations: Rotations, Reflections and Scale Factor Enlargements'
        ];
      }
      return [
        'Cellular Respiration, Photosynthesis and Enzyme Actions',
        'Newton’s Laws of Motion, Work and Mechanical Energy Conservation',
        'Atoms, Elements, Periodic Table and Chemical Bonding Models',
        'Genetics, DNA Structure, Chromosomes and Monohybrid Crosses',
        'Current, Voltage, Resistance and Ohm’s Law Calculations',
        'Sound Waves, Speed of Sound, Echoes and Wave Frequency',
        'Thermal Transfer: Conduction, Convection and Infrared Radiation',
        'Human Excretory System: Kidneys, Dialysis and Nephron Function'
      ];
    }

    if (kurikulum === 'Singapore') {
      return [
        'Simultaneous Equations and Non-Linear Algebraic Modeling',
        'Geometry Proofs: Angle Properties of Circles, Chords and Tangents',
        'Kinematics: Velocity-Time Graphs, Distance Traveled and Acceleration',
        'Pressure, Density and Thermal Energy Transfer Mechanisms',
        'Congruence and Similarity Proofs with Ratio of Areas and Volumes',
        'Matrices, Vectors and Geometric Transformations on Coordinate Plane',
        'Cumulative Frequency Curves, Median, Quartiles and Percentiles',
        'Exponential Functions and Compound Interest Growth Inquiries'
      ];
    }

    if (kurikulum === 'IB') {
      return [
        'Mathematical Function Transformations and Coordinate Geometry Modeling',
        'Quantitative Chemistry: Mole Concept, Molar Mass and Stoichiometry',
        'Evolutionary Biology, Natural Selection and Human Impacts on Biomes',
        'Scientific Analysis of Energy Transformations, Thermodynamics and Entropy',
        'Global Environmental Inquiries: Ocean Acidification and Carbon Cycle',
        'Statistical Hypothesis Testing, Correlation vs Causation Inquiries',
        'Wave-Particle Duality and Electromagnetic Spectrum Applications',
        'Mathematical Modeling of Pandemics and Population Dynamics'
      ];
    }

    // Kurikulum Merdeka (SMP)
    if (mapel === 'Matematika') {
      return [
        'Aljabar Linear, Relasi Fungsi dan Persamaan Garis Lurus',
        'Teorema Pythagoras dan Penerapan Bangun Ruang Sisi Datar',
        'Statistika Ukuran Pemusatan Data: Mean, Median, Modus & Kuartil',
        'Pola Barisan Aritmetika & Geometri Tingkat Lanjut',
        'Transformasi Geometri: Refleksi, Translasi, Rotasi & Dilatasi',
        'Sistem Persamaan Linear Dua Variabel (SPLDV) Terapan Harian',
        'Kekongruenan dan Kesebangunan Bangun Datar Geometris',
        'Peluang Teoritis dan Peluang Empiris Peristiwa Majemuk'
      ];
    }
    if (mapel === 'IPA') {
      return [
        'Hukum Gerak Newton, Tekanan Zat Cair dan Hukum Archimedes',
        'Sistem Ekskresi, Saraf dan Regulasi Hormon Manusia',
        'Pewarisan Sifat Monohibrid dan Dihibrid Hukum Mendel',
        'Listrik Dinamis, Hukum Ohm dan Rangkaian Seri-Paralel',
        'Zat Aditif Makanan, Adiktif Psikotropika dan Pengaruh Biologisnya',
        'Bioteknologi Konvensional dan Modern dalam Ketahanan Pangan',
        'Sifat Optik Cermin dan Lensa pada Peralatan Optik Canggih',
        'Sistem Peredaran Darah Manusia dan Kelainan Kardiovaskular'
      ];
    }
    return [
      'Struktur Retorika, Kohesi dan Koherensi Teks Diskusi Kritis',
      'Analisis Makna Majas, Diksi dan Simbol dalam Puisi / Cerpen',
      'Membedakan Kalimat Efektif, Kalimat Ambigu dan Ragam Bahasa Baku',
      'Argumentasi Kritis Berbasis Data Fakta pada Teks Editorial',
      'Teknik Menemukan Gagasan Utama dan Ide Penjelas Paragraf',
      'Analisis Unsur Kebahasaan Teks Laporan Percobaan Ilmiah',
      'Struktur dan Ciri Kebahasaan Teks Pidato Persuasif Nasional',
      'Mengevaluasi Kredibilitas Sumber Berita dan Opini Wacana'
    ];
  }

  toggleTopic(topik: string) {
    const cur = [...this.selectedTopics()];
    const idx = cur.indexOf(topik);
    if (idx >= 0) {
      cur.splice(idx, 1);
    } else {
      cur.push(topik);
    }
    this.selectedTopics.set(cur);
    this.aiGenForm.patchValue({ topik: cur.join(', ') });
  }

  selectAllTopics() {
    const list = this.getSuggestedTopics();
    this.selectedTopics.set([...list]);
    this.aiGenForm.patchValue({ topik: list.join(', ') });
    this.showToast(`Seluruh (${list.length}) topik rekomendasi berhasil dipilih!`, false);
  }

  clearAllTopics() {
    this.selectedTopics.set([]);
    this.aiGenForm.patchValue({ topik: '' });
    this.showToast('Pilihan topik telah di-reset.', false);
  }

  applySuggestedTopic(topik: string) {
    this.toggleTopic(topik);
  }

  // -------------------------------------------------------------
  // Sub-Tab 2: Student Detail & Edit Methods
  // -------------------------------------------------------------
  formatTimestamp(ts?: string): string {
    return formatWaktuDaftar(ts);
  }

  resetStudentFilters() {
    this.studentFilterStartDate.set('');
    this.studentFilterEndDate.set('');
    this.studentFilterKategori.set('ALL');
    this.studentFilterMapel.set('ALL');
    this.pesertaSearchKeyword.set('');
    this.showToast('Filter data peserta di-reset.', false);
  }

  openStudentDetail(s: Student) {
    this.selectedStudentDetail.set(s);
    this.showStudentDetailModal.set(true);
  }

  closeStudentDetailModal() {
    this.showStudentDetailModal.set(false);
  }

  openEditStudent(s: Student) {
    this.editStudentForm.patchValue({
      idSiswa: s.idSiswa,
      tokenAkses: s.tokenAkses,
      rowIndex: s.rowIndex || 0,
      namaAnak: s.namaAnak,
      namaWali: s.namaWali,
      namaSekolah: s.namaSekolah,
      alamat: s.alamat || '',
      kota: s.kota || '',
      noWa: s.noWa || '',
      kategoriKelas: s.kategoriKelas,
      pilihanMapel: s.pilihanMapel
    });
    this.showEditStudentModal.set(true);
  }

  closeEditStudentModal() {
    this.showEditStudentModal.set(false);
  }

  saveEditStudent() {
    if (this.editStudentForm.invalid) {
      this.showToast('Mohon lengkapi seluruh field data peserta yang wajib diisi!', true);
      return;
    }
    const val = this.editStudentForm.value;
    this.cbtService.updateStudent(val).subscribe({
      next: res => {
        if (res.status === 'success') {
          this.showToast(res.message, false);
          this.closeEditStudentModal();
          if (this.selectedStudentDetail()?.tokenAkses === val.tokenAkses) {
            this.selectedStudentDetail.set(res.student);
          }
          this.loadAdminData();
        } else {
          this.showToast(res.message, true);
        }
      },
      error: err => this.showToast('Gagal update data peserta: ' + err.message, true)
    });
  }

  // -------------------------------------------------------------
  // Sub-Tab 3: Question Edit & Image Preview Methods
  // -------------------------------------------------------------
  openEditQuestion(q: Question) {
    this.editQuestionForm.patchValue({
      idSoal: q.idSoal,
      nomorSoal: q.nomorSoal,
      jenisUjian: q.jenisUjian,
      jenisSoal: q.jenisSoal || 'PG',
      mataPelajaran: q.mataPelajaran,
      kategoriKelas: q.kategoriKelas,
      bobot: q.bobot || 5,
      teksStimulus: q.teksStimulus || '',
      gambarStimulusUrl: q.gambarStimulusUrl || '',
      teksSoal: q.teksSoal,
      gambarSoalUrl: q.gambarSoalUrl || '',
      pilihanA: q.pilihanA,
      pilihanB: q.pilihanB,
      pilihanC: q.pilihanC,
      pilihanD: q.pilihanD,
      kunciJawaban: q.kunciJawaban || 'A',
      pembahasan: q.pembahasan || ''
    });
    this.showEditQuestionModal.set(true);
  }

  closeEditQuestionModal() {
    this.showEditQuestionModal.set(false);
  }

  saveEditQuestion() {
    if (this.editQuestionForm.invalid) {
      this.showToast('Mohon lengkapi seluruh field butir soal yang wajib diisi!', true);
      return;
    }
    const val = this.editQuestionForm.value;
    this.cbtService.saveQuestion(val as any).subscribe({
      next: res => {
        this.showToast(res.message, res.status !== 'success');
        this.closeEditQuestionModal();
        this.loadAdminData();
      },
      error: err => this.showToast('Gagal menyimpan butir soal: ' + err.message, true)
    });
  }

  openImagePreview(url: string, title: string) {
    if (!url) return;
    this.previewImageModalUrl.set(url);
    this.previewImageModalTitle.set(title);
  }

  closeImagePreview() {
    this.previewImageModalUrl.set(null);
    this.previewImageModalTitle.set('');
  }

  setImageInEditQuestion(url: string) {
    this.editQuestionForm.patchValue({ gambarStimulusUrl: url });
    this.showToast('Gambar ilustrasi stimulus berhasil dipilih!', false);
  }

  removeImageInEditQuestion() {
    this.editQuestionForm.patchValue({ gambarStimulusUrl: '', gambarSoalUrl: '' });
    this.showToast('Gambar soal berhasil dihapus.', false);
  }

  executeAiGenerator() {
    if (this.aiGenForm.invalid) {
      this.showToast('Mohon pilih dan lengkapi Pokok Bahasan / Topik soal terlebih dahulu!', true);
      return;
    }
    const val = this.aiGenForm.value;
    this.showToast(`Meng-generate ${val.jumlah} butir soal ${val.kurikulum} (${val.tingkatKesulitan})...`, false);

    this.cbtService.generateQuestionsAi(val as any).subscribe({
      next: res => {
        this.showToast(res.message, res.status !== 'success');
        this.closeAiGenerator();
        this.loadAdminData();
      },
      error: err => this.showToast('Gagal generate AI: ' + err.message, true)
    });
  }

  copyStructuredPrompt() {
    const v = this.aiGenForm.value;
    const promptStr = `Buatkan ${v.jumlah} butir soal olimpiade ${v.mataPelajaran} (${v.kategoriKelas} - ${v.jenisUjian}) standar kurikulum ${v.kurikulum || 'Kurikulum Merdeka'} tingkat kesulitan ${v.tingkatKesulitan || 'Sedang'} topik "${v.topik || 'Olimpiade'}" dalam format JSON Array murni. Setiap soal WAJIB UNIK dan BERBEDA tanpa kemiripan pola kalimat atau angka, batasan jenjang kelas ketat, dan cantumkan URL ilustrasi gambar yang cocok. Key: jenisUjian, mataPelajaran, kategoriKelas, jenisSoal ("PG"), teksStimulus, gambarStimulusUrl, teksSoal, pilihanA, pilihanB, pilihanC, pilihanD, kunciJawaban, pembahasan, bobot (5).`;
    if (navigator.clipboard) navigator.clipboard.writeText(promptStr);
    this.showToast('Prompt AI terstruktur berhasil disalin ke clipboard!', false);
  }

  importFromPastedJson() {
    try {
      const raw = this.aiPasteJsonControl.value || '';
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) throw new Error('Harus berupa JSON Array');
      this.cbtService.importQuestions(arr).subscribe({
        next: res => {
          this.showToast(res.message, false);
          this.closeAiGenerator();
          this.loadAdminData();
        },
        error: err => this.showToast('Gagal import JSON: ' + err.message, true)
      });
    } catch (e: any) {
      this.showToast('Format JSON tidak valid: ' + e.message, true);
    }
  }

  // -------------------------------------------------------------
  // Sub-Tab 4 & 5: Config & Meta Pixel
  // -------------------------------------------------------------
  saveSystemConfig() {
    const v = this.configForm.value;
    const payload: Partial<SystemConfig> = {
      ANTI_CHEAT_ENABLED: v.antiCheatEnabled ? 'TRUE' : 'FALSE',
      JADWAL_PENYISIHAN_MULAI: v.penyisihanMulai || '2026-01-01T00:00',
      JADWAL_PENYISIHAN_SELESAI: v.penyisihanSelesai || '2027-12-31T23:59',
      JADWAL_FINAL_MULAI: v.finalMulai || '2026-01-01T00:00',
      JADWAL_FINAL_SELESAI: v.finalSelesai || '2027-12-31T23:59',
      DURASI_UJIAN_MENIT: String(v.durasiMenit || 20),
      WA_ADMIN_FINAL: String(v.waAdmin || '6281234567890'),
      GEMINI_API_KEY: v.geminiApiKey || '',
      CERT_BG_SIMULASI: v.bgSimulasi || '',
      CERT_BG_PENYISIHAN: v.bgPenyisihan || '',
      CERT_BG_FINAL: v.bgFinal || ''
    };

    this.cbtService.saveConfig(payload).subscribe({
      next: res => {
        this.showToast(res.message, false);
        this.loadAdminData();
      },
      error: err => this.showToast('Gagal simpan konfigurasi: ' + err.message, true)
    });
  }

  saveExternalSyncConfig() {
    if (this.externalSyncForm.invalid) {
      this.showToast('URL Webhook dan URL Export wajib diisi dengan format HTTPS yang valid.', true);
      return;
    }
    const v = this.externalSyncForm.value;
    const typedToken = String(v.syncToken || '').trim();
    if (typedToken && typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('cbt_ext_sync_token', typedToken);
    }
    this.isSyncingExternal.set(true);
    this.cbtService
      .updateExternalSyncConfig({
        enabled: !!v.enabled,
        allowCompanionFullAccess: !!v.allowCompanionFullAccess,
        webhookUrl: String(v.webhookUrl || '').trim(),
        exportUrl: String(v.exportUrl || '').trim(),
        syncToken: typedToken || undefined
      })
      .subscribe({
        next: res => {
          this.isSyncingExternal.set(false);
          if (res.status === 'success') {
            this.externalSyncForm.patchValue({ syncToken: '' });
            this.showToast(res.message || 'Konfigurasi sinkronisasi tersimpan.', false);
            this.loadExternalSyncStatus();
          } else {
            this.showToast(res.message || 'Gagal menyimpan konfigurasi sinkronisasi.', true);
          }
        },
        error: err => {
          this.isSyncingExternal.set(false);
          this.showToast('Gagal simpan sinkronisasi: ' + err.message, true);
        }
      });
  }

  applyCloudRunBaseUrl() {
    const raw = String(this.externalSyncBaseUrlControl.value || '').trim();
    if (!raw) {
      this.showToast('Tempel URL publik Cloud Run milik OSN Bot & Command Center (App 57949ba7) terlebih dahulu.', true);
      return;
    }
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:') {
        this.showToast('URL publik wajib menggunakan https://', true);
        return;
      }
      const hostLower = parsed.hostname.toLowerCase();
      if (hostLower === 'ai.studio' || hostLower === 'aistudio.google.com') {
        this.showToast(
          'URL ai.studio/apps/... adalah link editor AI Studio, bukan URL server! Klik Deploy (Cloud Run) di App 57949ba7 lalu tempel URL publik *.run.app (tanpa ais-dev-).',
          true
        );
        return;
      }
      const origin = parsed.origin;
      this.externalSyncForm.patchValue({
        webhookUrl: `${origin}/api/external-app/webhook`,
        exportUrl: `${origin}/api/external-app/export`
      });
      this.externalSyncBaseUrlControl.setValue('');
      this.isSyncingExternal.set(true);
      const typedToken = String(this.externalSyncForm.value.syncToken || '').trim();
      this.cbtService
        .updateExternalSyncConfig({
          enabled: !!this.externalSyncForm.value.enabled,
          allowCompanionFullAccess: !!this.externalSyncForm.value.allowCompanionFullAccess,
          webhookUrl: `${origin}/api/external-app/webhook`,
          exportUrl: `${origin}/api/external-app/export`,
          syncToken: typedToken || undefined
        })
        .subscribe({
          next: res => {
            if (res.status === 'success') {
              this.runExternalSyncDiagnostic();
            } else {
              this.isSyncingExternal.set(false);
              this.showToast(res.message || 'URL tidak valid.', true);
            }
          },
          error: err => {
            this.isSyncingExternal.set(false);
            this.showToast('Gagal menerapkan URL Cloud Run: ' + err.message, true);
          }
        });
    } catch {
      this.showToast('Format URL tidak valid. Contoh: https://bot-wa-osn-xxxx.asia-east1.run.app', true);
    }
  }

  runExternalSyncDiagnostic() {
    this.isSyncingExternal.set(true);
    this.cbtService.testExternalSyncConnection().subscribe({
      next: res => {
        this.isSyncingExternal.set(false);
        if (res.diagnostic) {
          this.externalSyncDiagnostic.set(res.diagnostic);
          const isOk = res.diagnostic.status === 'connected';
          this.showToast(res.diagnostic.summary, !isOk);
        }
        this.loadExternalSyncStatus();
      },
      error: err => {
        this.isSyncingExternal.set(false);
        this.showToast('Gagal menjalankan tes koneksi: ' + err.message, true);
      }
    });
  }

  triggerManualSyncPush() {
    this.isSyncingExternal.set(true);
    this.cbtService.pushExternalSync().subscribe({
      next: async res => {
        if (res.authBridgeBlocked && res.webhookUrl && typeof window !== 'undefined') {
          // Server hit AI Studio Auth Bridge (HTTP 302) -> attempt browser-direct push using active user session
          const browserOk = await this.tryBrowserDirectPush(res.webhookUrl);
          this.isSyncingExternal.set(false);
          if (browserOk) {
            this.showToast('Berhasil mengirim data langsung dari browser ke Bot WA App 57949ba7!', false);
          } else {
            this.showToast(res.message || 'Target diblokir Google Auth Bridge AI Studio (mode preview).', true);
            this.runExternalSyncDiagnostic();
          }
          this.loadExternalSyncStatus();
          return;
        }
        this.isSyncingExternal.set(false);
        const isErr = res.status === 'error' || res.syncStatus === 'error';
        this.showToast(res.message || 'Sinkronisasi push selesai dijalankan.', isErr);
        this.loadExternalSyncStatus();
      },
      error: err => {
        this.isSyncingExternal.set(false);
        this.showToast('Gagal menjalankan push sinkronisasi: ' + err.message, true);
      }
    });
  }

  private async tryBrowserDirectPush(webhookUrl: string): Promise<boolean> {
    try {
      const payload = await new Promise<any>((resolve, reject) => {
        this.cbtService.getExternalSyncPayload().subscribe({ next: resolve, error: reject });
      });
      const sessionToken =
        (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('cbt_ext_sync_token') : '') ||
        String(this.externalSyncForm.value.syncToken || '').trim();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };
      if (sessionToken) {
        headers['x-sync-token'] = sessionToken;
      }
      const response = await fetch(webhookUrl, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify(payload)
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  triggerManualSyncPull() {
    this.isSyncingExternal.set(true);
    this.cbtService.pullExternalSync().subscribe({
      next: async res => {
        if (res.authBridgeBlocked && res.exportUrl && typeof window !== 'undefined') {
          // Server hit AI Studio Auth Bridge (HTTP 302) -> attempt browser-direct GET (no CORS preflight!)
          const pulled = await this.tryBrowserDirectPull(res.exportUrl);
          if (pulled) {
            this.cbtService.importExternalSyncSnapshot(pulled).subscribe({
              next: impRes => {
                this.isSyncingExternal.set(false);
                this.showToast(`Tarik data via Browser berhasil! ${impRes.message || ''}`, false);
                this.loadAdminData();
              },
              error: err => {
                this.isSyncingExternal.set(false);
                this.showToast('Data berhasil ditarik namun gagal disimpan: ' + err.message, true);
              }
            });
            return;
          }
          this.isSyncingExternal.set(false);
          this.showToast(res.message || 'Target diblokir Google Auth Bridge AI Studio (mode preview).', true);
          this.runExternalSyncDiagnostic();
          return;
        }
        this.isSyncingExternal.set(false);
        const isErr = res.status === 'error';
        this.showToast(res.message || 'Sinkronisasi pull selesai dijalankan.', isErr);
        this.loadAdminData();
      },
      error: err => {
        this.isSyncingExternal.set(false);
        this.showToast('Gagal menarik data dari aplikasi pendamping: ' + err.message, true);
      }
    });
  }

  private async tryBrowserDirectPull(exportUrl: string): Promise<any | null> {
    try {
      const response = await fetch(exportUrl, {
        method: 'GET',
        credentials: 'include'
      });
      if (!response.ok) return null;
      const ct = response.headers.get('content-type') || '';
      if (!ct.includes('application/json')) return null;
      return await response.json();
    } catch {
      return null;
    }
  }

  copySyncPayloadJson() {
    this.cbtService.getExternalSyncPayload().subscribe({
      next: payload => {
        const json = JSON.stringify(payload, null, 2);
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
          navigator.clipboard
            .writeText(json)
            .then(() =>
              this.showToast(
                `Payload JSON (${payload.participants?.length || 0} peserta, ${payload.infoItems?.length || 0} info) berhasil disalin!`,
                false
              )
            )
            .catch(() => this.showToast('Gagal menyalin JSON ke clipboard.', true));
        }
      },
      error: err => this.showToast('Gagal mengambil payload JSON: ' + err.message, true)
    });
  }

  downloadSyncSnapshotJson() {
    this.cbtService.getExternalSyncPayload().subscribe({
      next: payload => {
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `sync-snapshot-osn-8a591da2-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        this.showToast('File Snapshot Sinkronisasi JSON berhasil diunduh.', false);
      },
      error: err => this.showToast('Gagal mengunduh snapshot: ' + err.message, true)
    });
  }

  importSyncSnapshotFromPaste() {
    const raw = String(this.externalSyncPasteControl.value || '').trim();
    if (!raw) {
      this.showToast('Tempel JSON export dari OSN Bot & Command Center terlebih dahulu.', true);
      return;
    }
    try {
      const parsed = JSON.parse(raw);
      this.isSyncingExternal.set(true);
      this.cbtService.importExternalSyncSnapshot(parsed).subscribe({
        next: res => {
          this.isSyncingExternal.set(false);
          this.externalSyncPasteControl.setValue('');
          this.showSnapshotImportBox.set(false);
          this.showToast(res.message || 'Serah terima data JSON berhasil disinkronkan!', false);
          this.loadAdminData();
        },
        error: err => {
          this.isSyncingExternal.set(false);
          this.showToast('Gagal mengimpor snapshot: ' + err.message, true);
        }
      });
    } catch {
      this.showToast('Format JSON tidak valid. Pastikan menyalin seluruh isi JSON export.', true);
    }
  }

  uploadSyncSnapshotFile(event: Event) {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        this.isSyncingExternal.set(true);
        this.cbtService.importExternalSyncSnapshot(parsed).subscribe({
          next: res => {
            this.isSyncingExternal.set(false);
            if (input) input.value = '';
            this.showToast(res.message || 'File data OSN Bot & Command Center berhasil diserahkan & digabung!', false);
            this.loadAdminData();
          },
          error: err => {
            this.isSyncingExternal.set(false);
            if (input) input.value = '';
            this.showToast('Gagal menyerahkan data file JSON: ' + err.message, true);
          }
        });
      } catch {
        if (input) input.value = '';
        this.showToast('File bukan JSON yang valid.', true);
      }
    };
    reader.readAsText(file);
  }

  copyCompanionIntegrationSnippet() {
    const base =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : '';
    const snippet = [
      `// Koneksi & Serah Terima Data ke CBT ATMA OSN 2026 (App 8a591da2)`,
      `// 1) Baca semua data CBT (CORS terbuka):`,
      `const cbtData = await fetch('${base}/api/external-app/export').then(r => r.json());`,
      ``,
      `// 2) Serahkan data peserta, hasil, soal, info, atau jadwal dari OSN Bot & Command Center:`,
      `await fetch('${base}/api/external-app/handover', {`,
      `  method: 'POST',`,
      `  headers: { 'Content-Type': 'application/json' }, // Tambahkan 'x-sync-token' jika Secret diaktifkan`,
      `  body: JSON.stringify({`,
      `    participants: [...],`,
      `    results: [...],`,
      `    questions: [...],`,
      `    infoItems: [...]`,
      `  })`,
      `});`,
    ].join('\n');
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard
        .writeText(snippet)
        .then(() => this.showToast('Kode koneksi & endpoint serah terima data untuk OSN Bot disalin!', false))
        .catch(() => this.showToast('Gagal menyalin kode koneksi.', true));
    }
  }

  copyExternalExportUrl(pathSuffix = '') {
    const base =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : '';
    const fullUrl = pathSuffix ? `${base}${pathSuffix}` : this.externalExportFullUrl();
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard
        .writeText(fullUrl)
        .then(() => this.showToast(`URL Feed disalin: ${fullUrl}`, false))
        .catch(() => this.showToast('Gagal menyalin URL ke clipboard.', true));
    }
  }

  saveMetaConfig() {
    const v = this.metaConfigForm.value;
    const isEnabled = !!v.metaPixelEnabled;
    const pixelId = (v.metaPixelId || '').trim();
    const payload: Partial<SystemConfig> = {
      META_PIXEL_ENABLED: isEnabled ? 'TRUE' : 'FALSE',
      META_PIXEL_ID: pixelId,
      CUSTOM_HTML_META: v.customHtmlMeta || ''
    };

    this.cbtService.saveConfig(payload).subscribe({
      next: res => {
        this.showToast(res.message, false);
        this.metaPixelService.init(pixelId, isEnabled);
        this.loadAdminData();
      },
      error: err => this.showToast('Gagal simpan konfigurasi Meta: ' + err.message, true)
    });
  }

  testTriggerPixel(eventType: 'ViewContent' | 'CompleteRegistration' | 'InitiateCheckout' | 'AddToCart' | 'Purchase') {
    if (!this.metaPixelService.isEnabled()) {
      this.showToast('Meta Pixel sedang nonaktif! Centang "Aktifkan Meta Pixel Tracking" lalu klik Simpan terlebih dahulu.', true);
      return;
    }

    switch (eventType) {
      case 'ViewContent':
        this.metaPixelService.trackViewContent({ source: 'Simulasi Admin Test' });
        break;
      case 'CompleteRegistration':
        this.metaPixelService.trackCompleteRegistration({ source: 'Simulasi Admin Test', demo: true });
        break;
      case 'InitiateCheckout':
        this.metaPixelService.trackInitiateCheckout({ source: 'Simulasi Admin Test', demo: true });
        break;
      case 'AddToCart':
        this.metaPixelService.trackAddToCart({ source: 'Simulasi Admin Test', demo: true });
        break;
      case 'Purchase':
        this.metaPixelService.trackPurchase(FINAL_TICKET_PRICE_IDR, 'IDR', { source: 'Simulasi Admin Test', demo: true });
        break;
    }
    this.showToast(`[Meta Pixel] Event ${eventType} berhasil ditembakkan!`, false);
  }

  triggerResetDatabase() {
    this.deleteConfirmModal.set({
      title: 'Reset Database ke Default',
      subtitle: 'Kembalikan seluruh database ke data awal standar olimpiade OSN',
      badge: 'RESET MASTER DATA',
      itemDetails: [
        { label: 'Cakupan', value: 'Data peserta, soal, dan rekapitulasi ujian' },
        { label: 'Tindakan', value: 'Menimpa perubahan dengan preset bawaan sistem' }
      ],
      warningNote: 'PERINGATAN: Seluruh penambahan data manual akan digantikan dengan data master default.',
      confirmButtonText: 'Ya, Kembalikan ke Default',
      onConfirm: () => {
        this.deleteConfirmModal.set(null);
        this.cbtService.resetDatabase().subscribe({
          next: res => {
            this.showToast(res.message, false);
            this.loadAdminData();
          },
          error: err => this.showToast('Gagal reset database: ' + err.message, true)
        });
      }
    });
  }

  // -------------------------------------------------------------
  // E-Certificate & Export Generation
  // -------------------------------------------------------------
  async downloadCertificateForStudent(student: Student, stage: string) {
    const isAdmin = this.activeScreen() === 'ADMIN';
    const sudahLunas = this.isTicketFinalPaid(student);

    // 2. Validasi Pembayaran Ticket Final Sebelum Unduh PDF Sertifikat Peserta (Payment Guard)
    if (!isAdmin && !sudahLunas) {
      const msg = 'Maaf, Anda belum dapat mengunduh E-Sertifikat. Silakan selesaikan pembayaran/pelunasan Ticket Final terlebih dahulu.';
      this.showToast(msg, true);
      this.portalAlert.set({ text: msg, isError: true });
      this.openFinalLocked(student.namaAnak, student.tokenAkses);
      return;
    }

    const isFinal = (stage || '').toLowerCase().includes('final');
    const stuRecord = (student || {}) as Record<string, any>;
    const officialJuara = stuRecord['predikatJuaraAdmin'] || stuRecord['predikatJuara'] || (isFinal ? this.adminSelectedFinalAward() : '');

    // SISTEM DILARANG MENENTUKAN JUARA! Wajib ditentukan oleh Admin sebelum cetak PDF
    if (isFinal && (!officialJuara || !['JUARA 1', 'JUARA 2', 'JUARA 3'].includes(String(officialJuara).toUpperCase()))) {
      this.showToast('Sistem dilarang menentukan juara otomatis! Juara Babak Final wajib ditentukan oleh Admin terlebih dahulu (Pilih Juara 1, 2, atau 3).', true);
      this.portalAlert.set({
        text: 'Sistem dilarang menentukan juara otomatis. Silakan pilih Juara 1, 2, atau 3 di modal preview sebelum mengunduh sertifikat.',
        isError: true
      });
      this.openCertPreviewModal(student, stage);
      return;
    }

    this.activeCertStudent.set(student);
    this.activeCertStage.set(stage);
    await this.generateCertificateQr(student);
    this.showToast(`Menyiapkan E-Sertifikat resmi untuk ${student.namaAnak}...`, false);
    this.portalAlert.set({ text: `Menyiapkan E-Sertifikat resmi untuk ${student.namaAnak}...`, isError: false });

    // wait a tick for DOM to render with new student data
    setTimeout(async () => {
      const el = document.getElementById('certificateRenderer');
      if (!el) {
        this.showToast('Elemen renderer sertifikat tidak ditemukan.', true);
        this.portalAlert.set({ text: 'Elemen renderer sertifikat tidak ditemukan.', isError: true });
        return;
      }
      try {
        const canvas = await html2canvas(el, {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          backgroundColor: '#ffffff',
          width: 1123,
          height: 794,
          windowWidth: 1123,
          windowHeight: 794,
          onclone: (clonedDoc: Document) => {
            // Hapus stylesheet eksternal/Tailwind 4 yang berisi oklch agar tidak error saat diparsing
            const styles = clonedDoc.querySelectorAll('style, link[rel="stylesheet"]');
            styles.forEach(s => s.remove());

            if (clonedDoc.body) {
              clonedDoc.body.className = '';
              clonedDoc.body.style.backgroundColor = '#ffffff';
              clonedDoc.body.style.color = '#000000';
              clonedDoc.body.style.margin = '0';
              clonedDoc.body.style.padding = '0';
            }

            const safeStyle = clonedDoc.createElement('style');
            safeStyle.textContent = `
              @import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;800;900&family=Great+Vibes&family=Poppins:wght@400;500;600;700;800;900&family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&display=swap');
              * { box-sizing: border-box; }
              body { margin: 0; padding: 0; background: #ffffff; color: #000000; font-family: 'Poppins', 'Plus Jakarta Sans', Arial, sans-serif; }
            `;
            clonedDoc.head.appendChild(safeStyle);

            const cert = clonedDoc.getElementById('certificateRenderer');
            if (cert) {
              cert.style.position = 'static';
              cert.style.left = '0';
              cert.style.top = '0';
              cert.style.display = 'block';
              cert.style.visibility = 'visible';
            }
          }
        });
        const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [1123, 794] });
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.98), 'JPEG', 0, 0, 1123, 794);
        const filename = `E-Sertifikat_${student.namaAnak.replace(/\s+/g, '_')}_${stage.replace(/\s+/g, '_')}.pdf`;
        pdf.save(filename);
        this.showToast(`E-Sertifikat berhasil diunduh: ${filename}`, false);
        this.portalAlert.set({ text: `E-Sertifikat resmi berhasil diunduh: ${filename}`, isError: false });
      } catch (err: any) {
        this.showToast('Gagal membuat PDF sertifikat: ' + err.message, true);
        this.portalAlert.set({ text: 'Gagal membuat PDF sertifikat: ' + err.message, isError: true });
      }
    }, 200);
  }

  async downloadBatchCertificates() {
    const selected = this.selectedStudentRows();
    const students = this.adminStudents().filter(s =>
      selected.length > 0 ? selected.includes(s.rowIndex || 0) : true
    );

    if (!students.length) {
      this.showToast('Tidak ada peserta yang dipilih untuk dicetak!', true);
      return;
    }

    const stage = this.selectedCertStage();
    const isFinal = (stage || '').toLowerCase().includes('final');
    if (isFinal) {
      const unassigned = students.filter(s => {
        const rec = s as Record<string, any>;
        const j = rec['predikatJuaraAdmin'] || rec['predikatJuara'] || this.adminSelectedFinalAward();
        return !j || !['JUARA 1', 'JUARA 2', 'JUARA 3'].includes(String(j).toUpperCase());
      });
      if (unassigned.length > 0) {
        this.showToast(`Sistem dilarang menentukan juara otomatis! Terdapat ${unassigned.length} peserta babak final yang belum ditetapkan juaranya oleh Admin. Silakan pilih Juara 1, 2, atau 3 terlebih dahulu.`, true);
        return;
      }
    }

    const el = document.getElementById('certificateRenderer');
    if (!el) return;

    this.showToast(`Memproses batch sertifikat ${students.length} peserta...`, false);

    try {
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [1123, 794] });
      for (let i = 0; i < students.length; i++) {
        this.activeCertStudent.set(students[i]);
        this.activeCertStage.set(stage);
        await this.generateCertificateQr(students[i]);
        await new Promise(r => setTimeout(r, 150));
        const canvas = await html2canvas(el, {
          scale: 1.8,
          useCORS: true,
          allowTaint: true,
          backgroundColor: '#ffffff',
          width: 1123,
          height: 794,
          windowWidth: 1123,
          windowHeight: 794,
          onclone: (clonedDoc: Document) => {
            const styles = clonedDoc.querySelectorAll('style, link[rel="stylesheet"]');
            styles.forEach(s => s.remove());

            if (clonedDoc.body) {
              clonedDoc.body.className = '';
              clonedDoc.body.style.backgroundColor = '#ffffff';
              clonedDoc.body.style.color = '#000000';
              clonedDoc.body.style.margin = '0';
              clonedDoc.body.style.padding = '0';
            }

            const safeStyle = clonedDoc.createElement('style');
            safeStyle.textContent = `
              @import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;800;900&family=Great+Vibes&family=Poppins:wght@400;500;600;700;800;900&family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&display=swap');
              * { box-sizing: border-box; }
              body { margin: 0; padding: 0; background: #ffffff; color: #000000; font-family: 'Poppins', 'Plus Jakarta Sans', Arial, sans-serif; }
            `;
            clonedDoc.head.appendChild(safeStyle);

            const cert = clonedDoc.getElementById('certificateRenderer');
            if (cert) {
              cert.style.position = 'static';
              cert.style.left = '0';
              cert.style.top = '0';
              cert.style.display = 'block';
              cert.style.visibility = 'visible';
            }
          }
        });
        if (i > 0) pdf.addPage([1123, 794], 'landscape');
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, 1123, 794);
      }
      const filename = `Batch_Sertifikat_OSN_${students.length}_Peserta_${stage.replace(/\s+/g, '_')}.pdf`;
      pdf.save(filename);
      this.showToast(`Batch sertifikat ${students.length} peserta berhasil diunduh!`, false);
    } catch (err: any) {
      this.showToast('Gagal batch cetak sertifikat: ' + err.message, true);
    }
  }

  downloadCertificateFromResult(r: ExamResult) {
    const pseudoStudent: Student = {
      idSiswa: r.idHasil,
      timestampDaftar: r.timestamp,
      emailWali: '',
      namaWali: r.namaWali || 'WALI',
      noWa: r.noWa || '',
      namaAnak: r.namaAnak,
      namaSekolah: r.namaSekolah,
      alamat: '',
      kota: r.kota,
      kategoriKelas: r.kategoriKelas,
      pilihanMapel: r.mataPelajaran,
      tokenAkses: r.tokenAkses,
      kuotaTerpakai: 2,
      batasKuota: 2,
      statusTiketFinal: 'AKTIF_LUNAS'
    };
    if (r.jenisUjian?.toLowerCase().includes('final')) {
      this.openCertPreviewModal(pseudoStudent, r.jenisUjian);
    } else {
      this.downloadCertificateForStudent(pseudoStudent, r.jenisUjian);
    }
  }

  downloadOwnCertificateAsStudent() {
    const s = this.currentStudent();
    if (!s) return;
    const isAdmin = this.activeScreen() === 'ADMIN';
    const sudahLunas = this.isTicketFinalPaid(s);
    if (!isAdmin && !sudahLunas) {
      const msg = 'Maaf, Anda belum dapat mengunduh E-Sertifikat. Silakan selesaikan pembayaran/pelunasan Ticket Final terlebih dahulu.';
      this.portalAlert.set({ text: msg, isError: true });
      this.showToast(msg, true);
      this.openFinalLocked(s.namaAnak, s.tokenAkses);
      return;
    }
    this.downloadCertificateForStudent(s, s.jenisUjian || 'Babak Final');
  }

  buildExportRows(): any[] {
    const boost = Number(this.dataBoosterCount()) || 0;
    const real = [...this.filteredRekapList()];
    const fn = ['ADITYA', 'NAUFAL', 'ZAHRA', 'AISYAH', 'RAFAEL', 'KEVIN', 'NADIA', 'FARHAN', 'SYIFA', 'BAGAS', 'KIRANA', 'DEVAN'];
    const ln = ['PRATAMA', 'SAPUTRA', 'RAMADHANI', 'WULANDARI', 'HIDAYAT', 'KUSUMA', 'AZZAHRA', 'WIJAYA', 'SANTOSO'];
    const sc = [
      { s: 'SDN Menteng 01', k: 'JAKARTA' },
      { s: 'SMPN 1 Surabaya', k: 'SURABAYA' },
      { s: 'SD Al-Azhar 14', k: 'SEMARANG' },
      { s: 'MIN 1 Malang', k: 'MALANG' },
      { s: 'SMPN 5 Yogyakarta', k: 'YOGYAKARTA' }
    ];
    const scores = [95, 90, 85, 85, 80, 80, 75, 70];

    for (let i = 0; i < boost; i++) {
      const school = sc[i % sc.length];
      real.push({
        idHasil: `SIM-${1000 + i}`,
        rowIndex: real.length + 2,
        timestamp: '2026-10-21 16:30:00',
        tokenAkses: `OSN-SIM${String(i).padStart(3, '0')}`,
        namaAnak: `${fn[i % fn.length]} ${ln[(i * 3 + 1) % ln.length]}`,
        namaSekolah: school.s,
        kota: school.k,
        kategoriKelas: 'KATEGORI B (SD/MI)',
        jenisUjian: this.rekapSegment() === 'ALL' ? 'Babak Penyisihan' : this.rekapSegment(),
        mataPelajaran: 'Matematika',
        nilaiAkhir: scores[i % scores.length],
        totalBenar: Math.floor((scores[i % scores.length] / 100) * 20),
        totalSalah: 20 - Math.floor((scores[i % scores.length] / 100) * 20),
        waktuDetik: 720 + ((i * 23) % 400),
        pelanggaranTab: 0
      });
    }

    return real.sort((a, b) => b.nilaiAkhir - a.nilaiAkhir);
  }

  // -------------------------------------------------------------
  // Preview Modal & Report Helpers
  // -------------------------------------------------------------
  openReportPreview() {
    this.showReportPreviewModal.set(true);
  }

  closeReportPreview() {
    this.showReportPreviewModal.set(false);
  }

  printReportDirectly() {
    window.print();
  }

  getPredikatInfo(rank: number, score: number) {
    if (rank === 1 || score >= 95) {
      return {
        title: 'MEDALI EMAS',
        badgeClass: 'bg-amber-100 text-amber-900 border-amber-300 font-black',
        icon: 'fa-trophy',
        iconColor: 'text-amber-500'
      };
    } else if (rank <= 3 || score >= 85) {
      return {
        title: 'MEDALI PERAK',
        badgeClass: 'bg-slate-100 text-slate-800 border-slate-300 font-bold',
        icon: 'fa-medal',
        iconColor: 'text-slate-400'
      };
    } else if (rank <= 6 || score >= 75) {
      return {
        title: 'MEDALI PERUNGGU',
        badgeClass: 'bg-orange-100 text-orange-900 border-orange-300 font-bold',
        icon: 'fa-medal',
        iconColor: 'text-amber-700'
      };
    } else {
      return {
        title: 'PESERTA BERPRESTASI',
        badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200 font-medium',
        icon: 'fa-award',
        iconColor: 'text-emerald-600'
      };
    }
  }

  async svgToPngDataUrl(svgString: string, width = 200, height = 200): Promise<string> {
    return new Promise((resolve) => {
      try {
        if (typeof window === 'undefined') {
          resolve('');
          return;
        }
        const img = new Image();
        const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
        const URLObj = window.URL || (window as any).webkitURL || window;
        const blobURL = URLObj.createObjectURL(svgBlob);
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/png'));
          } else {
            resolve('');
          }
          URLObj.revokeObjectURL(blobURL);
        };
        img.onerror = () => {
          URLObj.revokeObjectURL(blobURL);
          resolve('');
        };
        img.src = blobURL;
      } catch {
        resolve('');
      }
    });
  }

  async loadBase64Image(src: string): Promise<string> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !src) {
        resolve('');
        return;
      }
      const img = new Image();
      img.crossOrigin = 'Anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width;
          canvas.height = img.naturalHeight || img.height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            resolve(canvas.toDataURL('image/png'));
          } else {
            resolve('');
          }
        } catch {
          resolve('');
        }
      };
      img.onerror = () => resolve('');
      img.src = src;
    });
  }

  // -------------------------------------------------------------
  // Professional Vector PDF Report Export (6 Logo Resmi + Stempel LKP)
  // -------------------------------------------------------------
  async exportPdfReport() {
    const rows = this.buildExportRows();
    if (!rows.length) {
      this.showToast('Tidak ada data hasil ujian untuk di-export!', true);
      return;
    }

    try {
      this.showToast('Memproses laporan resmi PDF berkualitas tinggi dengan 6 logo resmi...', false);

      // Create landscape A4 PDF: 297mm x 210mm
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4'
      });

      const pageWidth = 297;
      const pageHeight = 210;
      const margin = 12;
      const contentWidth = pageWidth - (margin * 2);

      // Load 6 Official Logos & Stempel LKP in parallel
      const [
        logoAtma,
        logoPuspresnas,
        logoTutWuri,
        logoOsnLoaded,
        logoLkpLoaded,
        logoRumahPendidikan,
        stampLoaded
      ] = await Promise.all([
        this.loadBase64Image('/assets/aistudio/ATMA_-_BIRU_KUNING_NO_BACKGROUND_28b88032.png'),
        this.loadBase64Image('/assets/aistudio/image_2348a868.png'),
        this.loadBase64Image('/assets/aistudio/images_557237bb.png'),
        this.loadBase64Image('/assets/aistudio/LOGO_OSN_2_transparent.png'),
        this.loadBase64Image('/assets/aistudio/LKP_logo_transparent_v3_548fda2d.png'),
        this.loadBase64Image('/assets/aistudio/rumah-pendidikan_4654675c.png'),
        this.loadBase64Image('/assets/aistudio/LKP_stempel_transparent_v3_d80e4841.png')
      ]);

      const logoOsn = logoOsnLoaded || (await this.svgToPngDataUrl(BRAND_LOGOS.osnMascotSVG, 160, 160));
      const logoLkp = logoLkpLoaded || (await this.svgToPngDataUrl(BRAND_LOGOS.lkpShieldSVG, 160, 160));
      const stampPng = stampLoaded || (await this.svgToPngDataUrl(BRAND_LOGOS.lkpStampSVG, 200, 200));

      // Draw 6 Official Logos Horizontally & Proportionally Across Kop Dokumen Header
      // 6 Slots across contentWidth = 273mm (slotWidth = 45.5mm)
      const slotW = contentWidth / 6;

      // Slot 1: ATMA
      if (logoAtma) {
        try {
          const c1 = margin + (0.5 * slotW);
          pdf.addImage(logoAtma, 'PNG', c1 - 11, 6.5, 22, 11);
        } catch (e) {
          console.debug('Logo ATMA embed skipped', e);
        }
      }

      // Slot 2: PUSPRESNAS
      if (logoPuspresnas) {
        try {
          const c2 = margin + (1.5 * slotW);
          pdf.addImage(logoPuspresnas, 'PNG', c2 - 14, 7.5, 28, 9);
        } catch (e) {
          console.debug('Logo Puspresnas embed skipped', e);
        }
      }

      // Slot 3: TUT WURI HANDAYANI
      if (logoTutWuri) {
        try {
          const c3 = margin + (2.5 * slotW);
          pdf.addImage(logoTutWuri, 'PNG', c3 - 5.5, 6.5, 11, 11);
        } catch (e) {
          console.debug('Logo Tut Wuri embed skipped', e);
        }
      }

      // Slot 4: OSN
      if (logoOsn) {
        try {
          const c4 = margin + (3.5 * slotW);
          pdf.addImage(logoOsn, 'PNG', c4 - 5.5, 6.5, 11, 11);
        } catch (e) {
          console.debug('Logo OSN embed skipped', e);
        }
      }

      // Slot 5: LKP PRESTASI NUSANTARA
      if (logoLkp) {
        try {
          const c5 = margin + (4.5 * slotW);
          pdf.addImage(logoLkp, 'PNG', c5 - 5.5, 6.5, 11, 11);
        } catch (e) {
          console.debug('Logo LKP embed skipped', e);
        }
      }

      // Slot 6: RUMAH PENDIDIKAN
      if (logoRumahPendidikan) {
        try {
          const c6 = margin + (5.5 * slotW);
          pdf.addImage(logoRumahPendidikan, 'PNG', c6 - 14, 7.5, 28, 9);
        } catch (e) {
          console.debug('Logo Rumah Pendidikan embed skipped', e);
        }
      }

      // Center Kop Surat Text (No Physical Address)
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(12);
      pdf.setTextColor(15, 23, 42); // slate-900
      pdf.text('LEMBAGA KURSUS DAN PELATIHAN (LKP) PRESTASI NUSANTARA', pageWidth / 2, 22.5, { align: 'center' });

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(15);
      pdf.setTextColor(30, 58, 138); // blue-900
      pdf.text('PANITIA PUSAT OLIMPIADE SISWA NASIONAL (OSN) 2026', pageWidth / 2, 27.5, { align: 'center' });

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.5);
      pdf.setTextColor(71, 85, 105); // slate-600
      pdf.text('Legalitas SK Kemenkumham RI No. AHU-0012891.AH.01.07.TAHUN 2024 | NPSN: K9987210', pageWidth / 2, 32, { align: 'center' });

      // Double divider line (Navy bold & Gold thin)
      pdf.setDrawColor(30, 58, 138);
      pdf.setLineWidth(0.7);
      pdf.line(margin, 34.5, pageWidth - margin, 34.5);

      pdf.setDrawColor(217, 119, 6); // amber-600
      pdf.setLineWidth(0.3);
      pdf.line(margin, 35.5, pageWidth - margin, 35.5);

      // Document Title Ribbon
      pdf.setFillColor(241, 245, 249); // slate-100
      pdf.roundedRect(margin, 38, contentWidth, 7.5, 1.5, 1.5, 'F');

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9.5);
      pdf.setTextColor(15, 23, 42);
      const stageText = this.rekapSegment() === 'ALL' ? 'SELURUH BABAK' : this.rekapSegment().toUpperCase();
      const mapelText = this.rekapFilterMapel() === 'ALL' ? 'SEMUA MAPEL' : this.rekapFilterMapel().toUpperCase();
      const katText = this.rekapFilterKategori() === 'ALL' ? 'SEMUA KATEGORI' : this.rekapFilterKategori().toUpperCase();
      pdf.text(`LAPORAN REKAPITULASI HASIL & PERINGKAT RESMI • ${stageText}`, pageWidth / 2, 43, { align: 'center' });

      // KPI Metric Ribbon (4 boxes)
      const totalCount = rows.length;
      const totalScoreSum = rows.reduce((acc, cur) => acc + (Number(cur.nilaiAkhir) || 0), 0);
      const avgScore = totalCount > 0 ? (totalScoreSum / totalCount).toFixed(1) : '0';
      const maxScore = totalCount > 0 ? Math.max(...rows.map(r => Number(r.nilaiAkhir) || 0)) : 0;

      const kpiBoxWidth = (contentWidth - 9) / 4;
      const kpiY = 48;
      const kpiH = 9.5;

      // Box 1: Total
      pdf.setFillColor(239, 246, 255); // blue-50
      pdf.setDrawColor(191, 219, 254);
      pdf.roundedRect(margin, kpiY, kpiBoxWidth, kpiH, 1.5, 1.5, 'FD');
      pdf.setFontSize(6.5);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(30, 64, 175);
      pdf.text('TOTAL PESERTA', margin + 3, kpiY + 3.5);
      pdf.setFontSize(9);
      pdf.setTextColor(15, 23, 42);
      pdf.text(`${totalCount} Siswa`, margin + 3, kpiY + 7.8);

      // Box 2: Rata-Rata
      const b2x = margin + kpiBoxWidth + 3;
      pdf.setFillColor(240, 253, 244); // emerald-50
      pdf.setDrawColor(187, 247, 208);
      pdf.roundedRect(b2x, kpiY, kpiBoxWidth, kpiH, 1.5, 1.5, 'FD');
      pdf.setFontSize(6.5);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(21, 128, 61);
      pdf.text('RATA-RATA NILAI', b2x + 3, kpiY + 3.5);
      pdf.setFontSize(9);
      pdf.setTextColor(15, 23, 42);
      pdf.text(`${avgScore} / 100`, b2x + 3, kpiY + 7.8);

      // Box 3: Tertinggi
      const b3x = b2x + kpiBoxWidth + 3;
      pdf.setFillColor(254, 252, 232); // amber-50
      pdf.setDrawColor(254, 240, 138);
      pdf.roundedRect(b3x, kpiY, kpiBoxWidth, kpiH, 1.5, 1.5, 'FD');
      pdf.setFontSize(6.5);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(180, 83, 9);
      pdf.text('SKOR TERTINGGI', b3x + 3, kpiY + 3.5);
      pdf.setFontSize(9);
      pdf.setTextColor(15, 23, 42);
      pdf.text(`${maxScore} Poin`, b3x + 3, kpiY + 7.8);

      // Box 4: Filter Info
      const b4x = b3x + kpiBoxWidth + 3;
      pdf.setFillColor(248, 250, 252);
      pdf.setDrawColor(226, 232, 240);
      pdf.roundedRect(b4x, kpiY, kpiBoxWidth, kpiH, 1.5, 1.5, 'FD');
      pdf.setFontSize(6.5);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(71, 85, 105);
      pdf.text('FILTER MAPEL & KELAS', b4x + 3, kpiY + 3.5);
      pdf.setFontSize(7.5);
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(15, 23, 42);
      pdf.text(`${mapelText.substring(0, 14)} | ${katText.substring(0, 12)}`, b4x + 3, kpiY + 7.8);

      // Prepare table rows (Mengacu TOTAL_SOAL_TAMPIL = 20)
      const tableData = rows.map((r, idx) => {
        const rank = idx + 1;
        const durasiMin = Math.floor(r.waktuDetik / 60);
        const durasiSec = r.waktuDetik % 60;
        const rekap = hitungRekapUjian(r.totalBenar);
        const benarVal = rekap.benar;
        const salahVal = rekap.salah;
        return [
          String(rank),
          r.namaAnak.toUpperCase(),
          `${r.namaSekolah}\n(${r.kota || 'INDONESIA'})`,
          r.kategoriKelas,
          `${r.jenisUjian}\n${r.mataPelajaran}`,
          `${durasiMin}m ${durasiSec}d`,
          `${benarVal}B / ${salahVal}S`,
          String(r.nilaiAkhir)
        ];
      });

      // Generate AutoTable
      autoTable(pdf, {
        startY: 60.5,
        margin: { left: margin, right: margin, bottom: 20 },
        head: [['Peringkat', 'Nama Peserta', 'Asal Sekolah & Kota', 'Kategori', 'Babak & Mapel', 'Waktu', 'Benar/Salah', 'Nilai']],
        body: tableData,
        theme: 'striped',
        styles: {
          font: 'helvetica',
          fontSize: 7.5,
          cellPadding: 2,
          valign: 'middle',
          lineColor: [226, 232, 240],
          lineWidth: 0.1
        },
        headStyles: {
          fillColor: [15, 23, 42], // Slate-900
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
          fontSize: 8
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 18, fontStyle: 'bold' },
          1: { fontStyle: 'bold', cellWidth: 52 },
          2: { cellWidth: 56 },
          3: { cellWidth: 38 },
          4: { cellWidth: 41 },
          5: { halign: 'center', cellWidth: 22 },
          6: { halign: 'center', cellWidth: 24 },
          7: { halign: 'center', fontStyle: 'bold', cellWidth: 18, textColor: [30, 58, 138] }
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252]
        },
        didDrawCell: (data) => {
          if (data.section === 'body' && data.column.index === 0) {
            const rankVal = Number(data.cell.raw);
            if (rankVal === 1) {
              data.cell.styles.fillColor = [254, 243, 199];
              data.cell.styles.textColor = [180, 83, 9];
            } else if (rankVal === 2) {
              data.cell.styles.fillColor = [241, 245, 249];
              data.cell.styles.textColor = [71, 85, 105];
            } else if (rankVal === 3) {
              data.cell.styles.fillColor = [255, 237, 213];
              data.cell.styles.textColor = [194, 65, 12];
            }
          }
        },
        didDrawPage: (_data) => {
          const currentPage = (pdf as any).internal.getNumberOfPages();

          if (currentPage > 1) {
            pdf.setFont('helvetica', 'normal');
            pdf.setFontSize(7.5);
            pdf.setTextColor(100, 116, 139);
            pdf.text('LKP PRESTASI NUSANTARA • Rekapitulasi Hasil Ujian Resmi OSN 2026', margin, 10);
            pdf.setDrawColor(203, 213, 225);
            pdf.setLineWidth(0.2);
            pdf.line(margin, 12, pageWidth - margin, 12);
          }

          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(7);
          pdf.setTextColor(148, 163, 184);
          const timestamp = new Date().toLocaleString('id-ID', {
            timeZone: 'Asia/Jakarta',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
          });
          pdf.text(`Dokumen Resmi Verifikasi Komite OSN • Dicetak pada: ${timestamp} WIB`, margin, pageHeight - 8);
          pdf.text(`Halaman ${currentPage}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
        }
      });

      // Signature & Official Stamp on Last Page
      let finalY = (pdf as any).lastAutoTable?.finalY || 140;
      if (finalY > pageHeight - 48) {
        pdf.addPage('a4', 'landscape');
        finalY = 25;
      }

      const sigX = pageWidth - margin - 65;
      const sigY = finalY + 6;

      // HAPUS KATA "JAKARTA" / "JAKARTA," SEHINGGA HANYA MENAMPILKAN TANGGAL PENGESAHAN
      const tglPengesahan = new Date().toLocaleDateString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8);
      pdf.setTextColor(30, 41, 59);
      pdf.text(tglPengesahan, sigX + 32.5, sigY, { align: 'center' });
      pdf.setFont('helvetica', 'bold');
      pdf.text('Mengetahui & Mengesahkan,', sigX + 32.5, sigY + 4, { align: 'center' });
      pdf.text('Ketua Panitia Pusat Olimpiade', sigX + 32.5, sigY + 8, { align: 'center' });

      // Embed Official Stamp Overlapping Proportionally with signature block
      if (stampPng) {
        try {
          pdf.addImage(stampPng, 'PNG', sigX + 18, sigY + 6, 26, 26);
        } catch (e) {
          console.debug('Stamp embed skipped', e);
        }
      }

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9);
      pdf.setTextColor(15, 23, 42);
      pdf.text('KETUA PANITIA PUSAT', sigX + 32.5, sigY + 36, { align: 'center' });
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.5);
      pdf.setTextColor(71, 85, 105);
      pdf.text('LKP PRESTASI NUSANTARA', sigX + 32.5, sigY + 41, { align: 'center' });

      const fileName = `Laporan_Resmi_OSN_${this.rekapSegment().replace(/\s+/g, '_')}_${totalCount}_Peserta.pdf`;
      pdf.save(fileName);

      this.showToast(`Laporan resmi berhasil di-export: ${fileName}`, false);
    } catch (err: any) {
      this.showToast('Gagal export PDF laporan resmi: ' + (err?.message || err), true);
    }
  }

  exportExcelReport() {
    const rows = this.buildExportRows();
    const aoa = [
      ['LEMBAGA KURSUS DAN PELATIHAN (LKP) PRESTASI NUSANTARA'],
      ['LAPORAN RESMI REKAPITULASI NILAI OLIMPIADE SISWA NASIONAL'],
      ['Total Peserta:', rows.length, 'Tanggal Cetak:', new Date().toLocaleString('id-ID')],
      [],
      ['Peringkat', 'Nama Anak', 'Asal Sekolah', 'Kota', 'Kategori Kelas', 'Babak Ujian', 'Mata Pelajaran', 'Waktu Pengerjaan', 'Nilai Akhir']
    ];
    rows.forEach((r, idx) => {
      const m = Math.floor(r.waktuDetik / 60);
      const s = r.waktuDetik % 60;
      aoa.push([
        idx + 1,
        r.namaAnak,
        r.namaSekolah,
        r.kota,
        r.kategoriKelas,
        r.jenisUjian,
        r.mataPelajaran,
        `${m}m ${s}d`,
        r.nilaiAkhir
      ]);
    });
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap_Hasil_OSN');
    XLSX.writeFile(wb, `Rekap_Nilai_OSN_${rows.length}_Peserta.xlsx`);
    this.showToast(`Berhasil mengekspor ${rows.length} hasil ujian ke Excel!`, false);
  }

  insertFictitiousResults(count: number) {
    this.showToast(`Memasukkan ${count} data fiktif peserta ke database...`, false);
    this.cbtService.seedFictitiousResults(count).subscribe({
      next: (res: any) => {
        if (res.status === 'success') {
          this.showToast(res.message || `Berhasil menambahkan ${count} data fiktif!`, false);
          this.loadAdminData();
        } else {
          this.showToast(res.message || 'Gagal menambahkan data fiktif peserta.', true);
        }
      },
      error: (err: any) => {
        this.showToast('Gagal memproses data fiktif: ' + (err?.error?.message || err.message), true);
      }
    });
  }

  exportStudentsExcel() {
    const students = this.filteredStudentsList();
    if (!students || students.length === 0) {
      this.showToast('Tidak ada data peserta untuk di-export ke Excel!', true);
      return;
    }
    const aoa = [
      ['LEMBAGA KURSUS DAN PELATIHAN (LKP) PRESTASI NUSANTARA'],
      ['PANITIA PUSAT OLIMPIADE SISWA NASIONAL (OSN) 2026'],
      ['DATABASE RESMI PESERTA OLIMPIADE SISWA NASIONAL'],
      ['Total Peserta:', students.length, 'Tanggal Export:', new Date().toLocaleString('id-ID')],
      [],
      [
        'No',
        'Tgl & Jam Daftar',
        'ID Siswa',
        'Nama Peserta',
        'Nama Wali / Ortu',
        'No. WhatsApp',
        'Asal Sekolah',
        'Alamat Lengkap',
        'Kota / Kabupaten',
        'Kategori Jenjang',
        'Pilihan Mapel',
        'Token Akses',
        'Kuota Terpakai',
        'Status Tiket Final'
      ]
    ];

    students.forEach((s, idx) => {
      aoa.push([
        idx + 1,
        this.formatTimestamp(s.timestampDaftar),
        s.idSiswa || '-',
        s.namaAnak || '-',
        s.namaWali || '-',
        s.noWa || '-',
        s.namaSekolah || '-',
        s.alamat || '-',
        s.kota || '-',
        s.kategoriKelas || '-',
        s.pilihanMapel || '-',
        s.tokenAkses || '-',
        `${s.kuotaTerpakai || 0} / ${s.batasKuota || 2}`,
        s.statusTiketFinal === 'AKTIF_LUNAS' ? 'LUNAS (AKTIF)' : 'TERKUNCI'
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Database_Peserta');
    XLSX.writeFile(wb, `Database_Peserta_OSN_${students.length}_Siswa.xlsx`);
    this.showToast(`Berhasil mengekspor ${students.length} data peserta ke Excel!`, false);
  }

  async exportStudentsPdf() {
    const students = this.filteredStudentsList();
    if (!students || students.length === 0) {
      this.showToast('Tidak ada data peserta untuk di-export ke PDF!', true);
      return;
    }

    try {
      this.showToast('Memproses file PDF data peserta dengan 6 logo resmi...', false);
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4'
      });

      const pageWidth = 297;
      const pageHeight = 210;
      const margin = 12;
      const contentWidth = pageWidth - (margin * 2);

      // Load 6 Official Logos & Stempel LKP in parallel
      const [
        logoAtma,
        logoPuspresnas,
        logoTutWuri,
        logoOsnLoaded,
        logoLkpLoaded,
        logoRumahPendidikan,
        stampLoaded
      ] = await Promise.all([
        this.loadBase64Image('/assets/aistudio/ATMA_-_BIRU_KUNING_NO_BACKGROUND_28b88032.png'),
        this.loadBase64Image('/assets/aistudio/image_2348a868.png'),
        this.loadBase64Image('/assets/aistudio/images_557237bb.png'),
        this.loadBase64Image('/assets/aistudio/LOGO_OSN_2_transparent.png'),
        this.loadBase64Image('/assets/aistudio/LKP_logo_transparent_v3_548fda2d.png'),
        this.loadBase64Image('/assets/aistudio/rumah-pendidikan_4654675c.png'),
        this.loadBase64Image('/assets/aistudio/LKP_stempel_transparent_v3_d80e4841.png')
      ]);

      const logoOsn = logoOsnLoaded || (await this.svgToPngDataUrl(BRAND_LOGOS.osnMascotSVG, 160, 160));
      const logoLkp = logoLkpLoaded || (await this.svgToPngDataUrl(BRAND_LOGOS.lkpShieldSVG, 160, 160));
      const stampPng = stampLoaded || (await this.svgToPngDataUrl(BRAND_LOGOS.lkpStampSVG, 200, 200));

      // Draw 6 Official Logos Horizontally & Proportionally Across Kop Dokumen Header
      const slotW = contentWidth / 6;

      if (logoAtma) {
        try {
          const c1 = margin + (0.5 * slotW);
          pdf.addImage(logoAtma, 'PNG', c1 - 11, 6.5, 22, 11);
        } catch (e) {
          console.debug('Logo ATMA embed skipped', e);
        }
      }
      if (logoPuspresnas) {
        try {
          const c2 = margin + (1.5 * slotW);
          pdf.addImage(logoPuspresnas, 'PNG', c2 - 14, 7.5, 28, 9);
        } catch (e) {
          console.debug('Logo Puspresnas embed skipped', e);
        }
      }
      if (logoTutWuri) {
        try {
          const c3 = margin + (2.5 * slotW);
          pdf.addImage(logoTutWuri, 'PNG', c3 - 5.5, 6.5, 11, 11);
        } catch (e) {
          console.debug('Logo Tut Wuri embed skipped', e);
        }
      }
      if (logoOsn) {
        try {
          const c4 = margin + (3.5 * slotW);
          pdf.addImage(logoOsn, 'PNG', c4 - 5.5, 6.5, 11, 11);
        } catch (e) {
          console.debug('Logo OSN embed skipped', e);
        }
      }
      if (logoLkp) {
        try {
          const c5 = margin + (4.5 * slotW);
          pdf.addImage(logoLkp, 'PNG', c5 - 5.5, 6.5, 11, 11);
        } catch (e) {
          console.debug('Logo LKP embed skipped', e);
        }
      }
      if (logoRumahPendidikan) {
        try {
          const c6 = margin + (5.5 * slotW);
          pdf.addImage(logoRumahPendidikan, 'PNG', c6 - 14, 7.5, 28, 9);
        } catch (e) {
          console.debug('Logo Rumah Pendidikan embed skipped', e);
        }
      }

      // Center Kop Surat Text (NO ADDRESS)
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(12);
      pdf.setTextColor(15, 23, 42);
      pdf.text('LEMBAGA KURSUS DAN PELATIHAN (LKP) PRESTASI NUSANTARA', pageWidth / 2, 22.5, { align: 'center' });

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(15);
      pdf.setTextColor(30, 58, 138);
      pdf.text('PANITIA PUSAT OLIMPIADE SISWA NASIONAL (OSN) 2026', pageWidth / 2, 27.5, { align: 'center' });

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.5);
      pdf.setTextColor(71, 85, 105);
      pdf.text('Legalitas SK Kemenkumham RI No. AHU-0012891.AH.01.07.TAHUN 2024 | NPSN: K9987210', pageWidth / 2, 32, { align: 'center' });

      // Double divider line
      pdf.setDrawColor(30, 58, 138);
      pdf.setLineWidth(0.7);
      pdf.line(margin, 34.5, pageWidth - margin, 34.5);

      pdf.setDrawColor(217, 119, 6);
      pdf.setLineWidth(0.3);
      pdf.line(margin, 35.5, pageWidth - margin, 35.5);

      // Title Ribbon
      pdf.setFillColor(241, 245, 249);
      pdf.roundedRect(margin, 38, contentWidth, 7.5, 1.5, 1.5, 'F');
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text('DATABASE RESMI PESERTA OLIMPIADE SISWA NASIONAL (OSN) 2026', pageWidth / 2, 43, { align: 'center' });

      // KPI Info boxes
      const totalCount = students.length;
      const lunasCount = students.filter(s => s.statusTiketFinal === 'AKTIF_LUNAS').length;
      const terkunciCount = totalCount - lunasCount;

      const kpiBoxWidth = (contentWidth - 6) / 3;
      const kpiY = 48;
      const kpiH = 9.5;

      // Box 1
      pdf.setFillColor(239, 246, 255);
      pdf.setDrawColor(191, 219, 254);
      pdf.roundedRect(margin, kpiY, kpiBoxWidth, kpiH, 1.5, 1.5, 'FD');
      pdf.setFontSize(6.5);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(30, 64, 175);
      pdf.text('TOTAL PESERTA (TERFILTER)', margin + 3, kpiY + 3.5);
      pdf.setFontSize(9);
      pdf.setTextColor(15, 23, 42);
      pdf.text(`${totalCount} Siswa Terdaftar`, margin + 3, kpiY + 7.8);

      // Box 2
      const b2x = margin + kpiBoxWidth + 3;
      pdf.setFillColor(240, 253, 244);
      pdf.setDrawColor(187, 247, 208);
      pdf.roundedRect(b2x, kpiY, kpiBoxWidth, kpiH, 1.5, 1.5, 'FD');
      pdf.setFontSize(6.5);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(21, 128, 61);
      pdf.text('STATUS TIKET FINAL LUNAS', b2x + 3, kpiY + 3.5);
      pdf.setFontSize(9);
      pdf.setTextColor(15, 23, 42);
      pdf.text(`${lunasCount} Peserta (Aktif)`, b2x + 3, kpiY + 7.8);

      // Box 3
      const b3x = b2x + kpiBoxWidth + 3;
      pdf.setFillColor(254, 242, 242);
      pdf.setDrawColor(254, 202, 202);
      pdf.roundedRect(b3x, kpiY, kpiBoxWidth, kpiH, 1.5, 1.5, 'FD');
      pdf.setFontSize(6.5);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(185, 28, 28);
      pdf.text('STATUS TIKET TERKUNCI', b3x + 3, kpiY + 3.5);
      pdf.setFontSize(9);
      pdf.setTextColor(15, 23, 42);
      pdf.text(`${terkunciCount} Peserta (Belum Lunas)`, b3x + 3, kpiY + 7.8);

      const tableData = students.map((s, idx) => {
        const tglStr = formatWaktuDaftar(s.timestampDaftar || s.registeredAt || s.waktuDaftar);
        const waliKontak = `${s.namaWali || '-'}\nWA: ${s.noWa || '-'}`;
        const sekolahKota = `${s.namaSekolah || '-'}\n(${s.kota || 'INDONESIA'})`;
        const katMapel = `${s.kategoriKelas || '-'}\n${s.pilihanMapel || '-'}`;
        const statusTiket = s.statusTiketFinal === 'AKTIF_LUNAS' ? 'LUNAS' : 'TERKUNCI';
        return [
          String(idx + 1),
          tglStr,
          s.namaAnak?.toUpperCase() || '-',
          waliKontak,
          sekolahKota,
          s.alamat || '-',
          katMapel,
          s.tokenAkses || '-',
          statusTiket
        ];
      });

      autoTable(pdf, {
        startY: 60.5,
        margin: { left: margin, right: margin, bottom: 18 },
        head: [['No', 'Tgl Daftar', 'Nama Peserta', 'Wali & Kontak', 'Asal Sekolah & Kota', 'Alamat Lengkap', 'Kategori & Mapel', 'Token Akses', 'Tiket Final']],
        body: tableData,
        theme: 'striped',
        styles: {
          font: 'helvetica',
          fontSize: 7,
          cellPadding: 1.8,
          valign: 'middle',
          lineColor: [226, 232, 240],
          lineWidth: 0.1
        },
        headStyles: {
          fillColor: [15, 23, 42],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
          fontSize: 7.5
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 10, fontStyle: 'bold' },
          1: { cellWidth: 26, fontStyle: 'normal' },
          2: { fontStyle: 'bold', cellWidth: 38 },
          3: { cellWidth: 36 },
          4: { cellWidth: 41 },
          5: { cellWidth: 41 },
          6: { cellWidth: 41 },
          7: { halign: 'center', fontStyle: 'bold', cellWidth: 20, textColor: [30, 58, 138] },
          8: { halign: 'center', fontStyle: 'bold', cellWidth: 20 }
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252]
        },
        didDrawCell: (data) => {
          if (data.section === 'body' && data.column.index === 8) {
            const val = String(data.cell.raw || '');
            if (val === 'LUNAS') {
              data.cell.styles.textColor = [21, 128, 61];
              data.cell.styles.fillColor = [240, 253, 244];
            } else {
              data.cell.styles.textColor = [185, 28, 28];
              data.cell.styles.fillColor = [254, 242, 242];
            }
          }
        },
        didDrawPage: () => {
          const currentPage = (pdf as any).internal.getNumberOfPages();
          if (currentPage > 1) {
            pdf.setFont('helvetica', 'normal');
            pdf.setFontSize(7);
            pdf.setTextColor(100, 116, 139);
            pdf.text('LKP PRESTASI NUSANTARA • Database Resmi Peserta OSN 2026', margin, 8);
            pdf.setDrawColor(203, 213, 225);
            pdf.setLineWidth(0.2);
            pdf.line(margin, 10, pageWidth - margin, 10);
          }

          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(7);
          pdf.setTextColor(148, 163, 184);
          const timestamp = new Date().toLocaleString('id-ID', {
            timeZone: 'Asia/Jakarta',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
          });
          pdf.text(`Dokumen Resmi Database Peserta OSN • Dicetak pada: ${timestamp} WIB`, margin, pageHeight - 6);
          pdf.text(`Halaman ${currentPage}`, pageWidth - margin, pageHeight - 6, { align: 'right' });
        }
      });

      let finalY = (pdf as any).lastAutoTable?.finalY || 140;
      if (finalY > pageHeight - 48) {
        pdf.addPage('a4', 'landscape');
        finalY = 25;
      }

      const sigX = pageWidth - margin - 65;
      const sigY = finalY + 6;

      // HAPUS KATA "JAKARTA" / "JAKARTA," SEHINGGA HANYA MENAMPILKAN TANGGAL PENGESAHAN
      const tglPengesahan = new Date().toLocaleDateString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8);
      pdf.setTextColor(30, 41, 59);
      pdf.text(tglPengesahan, sigX + 32.5, sigY, { align: 'center' });
      pdf.setFont('helvetica', 'bold');
      pdf.text('Mengetahui & Mengesahkan,', sigX + 32.5, sigY + 4, { align: 'center' });
      pdf.text('Ketua Panitia Pusat Olimpiade', sigX + 32.5, sigY + 8, { align: 'center' });

      // Embed Official Stamp Overlapping Proportionally with signature block
      if (stampPng) {
        try {
          pdf.addImage(stampPng, 'PNG', sigX + 18, sigY + 6, 26, 26);
        } catch (e) {
          console.debug('Stamp embed skipped', e);
        }
      }

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9);
      pdf.setTextColor(15, 23, 42);
      pdf.text('KETUA PANITIA PUSAT', sigX + 32.5, sigY + 36, { align: 'center' });
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.5);
      pdf.setTextColor(71, 85, 105);
      pdf.text('LKP PRESTASI NUSANTARA', sigX + 32.5, sigY + 41, { align: 'center' });

      const fileName = `Database_Peserta_OSN_${students.length}_Siswa.pdf`;
      pdf.save(fileName);
      this.showToast(`File ${fileName} berhasil diunduh!`, false);
    } catch (err: any) {
      this.showToast('Gagal export PDF peserta: ' + (err?.message || err), true);
    }
  }

  async downloadExamReceiptPdf() {
    const el = document.getElementById('printableReceiptArea');
    if (!el) return;
    try {
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        onclone: (clonedDoc: Document) => {
          const styles = clonedDoc.querySelectorAll('style, link[rel="stylesheet"]');
          styles.forEach(s => s.remove());
          if (clonedDoc.body) {
            clonedDoc.body.className = '';
            clonedDoc.body.style.backgroundColor = '#ffffff';
            clonedDoc.body.style.color = '#000000';
            clonedDoc.body.style.margin = '0';
            clonedDoc.body.style.padding = '0';
          }
          const safeStyle = clonedDoc.createElement('style');
          safeStyle.textContent = `
            * { box-sizing: border-box; }
            body { margin: 0; padding: 0; background: #ffffff; color: #000000; font-family: 'Plus Jakarta Sans', Arial, sans-serif; }
          `;
          clonedDoc.head.appendChild(safeStyle);
        }
      });
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a5' });
      const width = 210;
      const height = (canvas.height * width) / canvas.width;
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.98), 'JPEG', 0, 0, width, height);
      pdf.save(`Bukti_Ujian_OSN_${Date.now()}.pdf`);
    } catch (err: any) {
      this.showToast('Gagal unduh bukti ujian: ' + err.message, true);
    }
  }

  async downloadBatchCardsPdf() {
    const el = document.getElementById('batchCardsPrintArea');
    if (!el) return;
    try {
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        onclone: (clonedDoc: Document) => {
          const styles = clonedDoc.querySelectorAll('style, link[rel="stylesheet"]');
          styles.forEach(s => s.remove());
          if (clonedDoc.body) {
            clonedDoc.body.className = '';
            clonedDoc.body.style.backgroundColor = '#ffffff';
            clonedDoc.body.style.color = '#000000';
            clonedDoc.body.style.margin = '0';
            clonedDoc.body.style.padding = '0';
          }
          const safeStyle = clonedDoc.createElement('style');
          safeStyle.textContent = `
            * { box-sizing: border-box; }
            body { margin: 0; padding: 0; background: #ffffff; color: #000000; font-family: 'Plus Jakarta Sans', Arial, sans-serif; }
          `;
          clonedDoc.head.appendChild(safeStyle);
        }
      });
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const width = 210;
      const height = (canvas.height * width) / canvas.width;
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.98), 'JPEG', 0, 0, width, height);
      pdf.save(`Kartu_Peserta_OSN_${Date.now()}.pdf`);
    } catch (err: any) {
      this.showToast('Gagal cetak kartu: ' + err.message, true);
    }
  }

  formatSeconds(sec: number): string {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}m ${rem}d`;
  }
}
