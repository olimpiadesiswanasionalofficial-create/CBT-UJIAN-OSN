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
import { ReactiveFormsModule, FormBuilder, Validators, FormArray, FormGroup, FormControl } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { CbtService, ClosingBonusItem, EditableResultPayload, PublicWinnerRow, Question, Student, ExamResult, SystemConfig, ExternalSyncDiagnostic, ExternalSyncStatusResponse, formatWaktuDaftar, hitungRekapUjian } from './services/cbt';
import { MetaPixelService } from './services/meta-pixel.service';
import { FINAL_TICKET_PRICE_IDR, OFFICIAL_FINAL_TICKET_BANK, shouldTrackFinalPurchase } from './services/meta-pixel-events';
import { BRAND_LOGOS, WA_TEMPLATES } from './constants/brand';
import {
  CLOSING_BONUS_CATALOG,
  MANDATORY_WA_NOTICE_TEXT,
  OFFICIAL_WA_CHANNEL_INVITE_TEXT,
  OFFICIAL_WA_CHANNEL_URL,
  OFFICIAL_WA_GROUP_URL,
  PRIVACY_POLICY_META,
  PUSPRESNAS_DOCS_CLOSING_META,
} from './constants/community';
import {
  ContactExamStageFilter,
  buildContactNumbersTxtExport,
  buildStudentCompletedStagesMap,
  doesStudentMatchExamStageFilter,
} from './utils/contact-export';
import {
  PENDING_AWARD_CERT_LOCK_MESSAGE,
  canUserEditCertificateAward,
  getStudentCertificateDownloadGuard,
  normalizeOfficialFinalAward,
  resolveFinalCertificateAwardLabel,
} from './utils/certificate-award';
import { countAnsweredQuestions, shouldAutoPromptFinishExam } from './utils/exam-completion';
import {
  ResultFollowUpType,
  buildResultFollowUpMessage,
  buildResultScoreConfirmationMessage,
  buildWhatsAppSendUrl,
  resolveResultWaPhone,
} from './utils/result-wa-messages';
import {
  EnrichedRekapExportRow,
  buildEnrichedRekapExportRows,
  buildFilterSummaryText,
  buildRekapExcelExportData,
  buildRekapPdfTableData,
  buildStudentsExcelExportData,
  buildStudentsPdfTableData,
  normalizeExamScoreFields,
} from './utils/export-report';
import {
  PuspresnasPreviewDocType,
  PuspresnasPreviewViewMode,
  PuspresnasPreviewZoomMode,
  PuspresnasSidebarTab,
  buildPuspresnasPreviewCacheKey,
  clampPreviewPageIndex,
  getPreviewImageClass,
  getPreviewPageWrapperClass,
  isScreenshotShortcutEvent,
  normalizeAndValidateNisn,
  stepPreviewPageIndex,
} from './utils/puspresnas-preview';
import { renderPdfBase64ToPngDataUrls } from './utils/pdf-preview-renderer';
import { USER_GUIDE_META, USER_GUIDE_SECTIONS, UserGuideSection } from './data/user-guide-data';
import {
  applyFinalTicketStatusForSubject,
  getFinalTicketStatusForSubject,
  getPaidFinalSubjects,
  getQuotaMapForStudent,
  parseStudentSubjects,
} from '../server/subject-policy-utils';
import { parseAndValidateBackupPayload } from '../server/backup-restore-utils';
import {
  ExamReceiptLike,
  buildExamReceiptFilename,
  buildQuestionSpeechChunks,
  formatReceiptDuration,
  formatReceiptTicketStatus,
  formatReceiptTimestamp,
  getSpeechErrorMessage,
  isEnglishQuestion,
} from './utils/speech-and-receipt';

type PortalRole = 'SISWA' | 'REGISTER' | 'ADMIN';
type AdminTab = 'REKAP' | 'PESERTA' | 'SOAL' | 'CONFIG' | 'META';
type RekapSegment = 'ALL' | 'Simulasi Ujian' | 'Babak Penyisihan' | 'Babak Final';

@Component({
  selector: 'app-root',
  imports: [CommonModule, ReactiveFormsModule, MatIconModule],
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
    AUTO_LOLOS_BAWAH_STANDAR: 'TRUE',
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
  readonly finalLockedData = signal<{ studentName: string; token: string; mataPelajaran?: string } | null>(null);
  readonly showEditResultModal = signal<boolean>(false);
  readonly editResultSaving = signal<boolean>(false);
  readonly editResultError = signal<string>('');
  readonly editResultExtraKategori = signal<string>('');
  readonly editResultExtraMapel = signal<string>('');
  readonly editStudentExtraKategori = signal<string>('');
  readonly editResultKategoriOptions: readonly string[] = [
    'KATEGORI A (PAUD/TK)',
    'KATEGORI B (SD/MI)',
    'KATEGORI C (SMP/MTs)',
  ];
  readonly editResultMapelOptions: readonly string[] = [
    'Matematika',
    'IPA',
    'Bahasa Indonesia',
    'Bahasa Inggris',
  ];
  readonly editResultBabakOptions: readonly string[] = [
    'Simulasi Ujian',
    'Babak Penyisihan',
    'Babak Final',
  ];
  readonly editResultAwardOptions: readonly { value: string; label: string }[] = [
    { value: '', label: 'Otomatis / Belum Ditetapkan' },
    { value: 'JUARA 1', label: 'JUARA 1' },
    { value: 'JUARA 2', label: 'JUARA 2' },
    { value: 'JUARA 3', label: 'JUARA 3' },
    { value: 'HARAPAN 1', label: 'HARAPAN 1' },
    { value: 'HARAPAN 2', label: 'HARAPAN 2' },
    { value: 'HARAPAN 3', label: 'HARAPAN 3' },
    { value: 'FINALIS TERBAIK', label: 'FINALIS TERBAIK' },
  ];
  readonly showAiGeneratorModal = signal<boolean>(false);
  readonly showBatchCardsModal = signal<boolean>(false);
  readonly registeredCards = signal<any[]>([]);
  readonly showTabWarningModal = signal<boolean>(false);
  readonly showConfirmSubmitModal = signal<boolean>(false);
  readonly showResultModal = signal<boolean>(false);
  readonly lastReceipt = signal<any | null>(null);
  readonly isDownloadingReceipt = signal<boolean>(false);
  readonly isSubmittingRegistration = signal<boolean>(false);
  readonly isSubmittingSchoolReg = signal<boolean>(false);
  readonly isSubmittingExam = signal<boolean>(false);
  readonly isOnline = signal<boolean>(true);
  readonly pendingExamSubmitPayload = signal<any | null>(null);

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
  readonly isExportingBackup = signal<boolean>(false);
  readonly isRestoringBackup = signal<boolean>(false);
  readonly isPurgingParticipants = signal<boolean>(false);
  readonly backupStatusBanner = signal<{ type: 'success' | 'error'; message: string } | null>(null);

  // Poin 18: Modal Publik Cek Data Peserta Lolos & Data Juara (7 Kolom Sensitif Disembunyikan)
  readonly showPublicWinnersModal = signal<boolean>(false);
  readonly publicWinners = signal<PublicWinnerRow[]>([]);
  readonly publicSearchKeyword = signal<string>('');
  readonly publicFilterJenjang = signal<string>('ALL');
  readonly publicFilterMapel = signal<string>('ALL');

  // Community WhatsApp, Learning PDF & Closing Bonus State
  readonly officialWaGroupUrl = OFFICIAL_WA_GROUP_URL;
  readonly officialWaChannelUrl = OFFICIAL_WA_CHANNEL_URL;
  readonly officialWaChannelInviteText = OFFICIAL_WA_CHANNEL_INVITE_TEXT;
  readonly mandatoryWaNoticeText = MANDATORY_WA_NOTICE_TEXT;
  readonly closingBonusCatalog = CLOSING_BONUS_CATALOG;
  readonly puspresnasDocsMeta = PUSPRESNAS_DOCS_CLOSING_META;
  readonly privacyPolicyMeta = PRIVACY_POLICY_META;
  readonly showPrivacyPolicyModal = signal<boolean>(false);

  readonly currentClosingBonuses = signal<ClosingBonusItem[]>([]);
  readonly adminClosingBonuses = signal<ClosingBonusItem[]>([]);
  readonly showClosingBonusModal = signal<boolean>(false);
  readonly closingBonusStatusState = signal<'idle' | 'checking' | 'unlocked' | 'locked' | 'error'>('idle');
  readonly closingBonusMessage = signal<string>('');
  readonly closingBonusStudentName = signal<string>('');
  readonly closingBonusVerifiedStudent = signal<Student | null>(null);
  readonly closingBonusCheckForm = this.fb.group({
    nama: ['', Validators.required],
    noWa: ['', Validators.required],
  });

  // Closed-Only Additional Feature: Dokumen Puspresnas Preview-Only (Rp 199.000) & WA Form
  readonly showPuspresnasDocsModal = signal<boolean>(false);
  readonly puspresnasDocsStudent = signal<Student | null>(null);
  readonly activePuspresnasDocType = signal<PuspresnasPreviewDocType>('surat_keterangan');
  readonly activePuspresnasMapel = signal<string>('');
  readonly isLoadingPuspresnasPreview = signal<PuspresnasPreviewDocType | null>(null);
  readonly puspresnasDocPreview = signal<{
    docType: PuspresnasPreviewDocType;
    title: string;
    pageCount: number;
    pages: string[];
  } | null>(null);
  readonly puspresnasPreviewCache = new Map<
    string,
    {
      docType: PuspresnasPreviewDocType;
      title: string;
      pageCount: number;
      pages: string[];
    }
  >();
  readonly puspresnasPreviewPageIndex = signal<number>(0);
  readonly puspresnasPreviewViewMode = signal<PuspresnasPreviewViewMode>('single');
  readonly puspresnasPreviewZoom = signal<PuspresnasPreviewZoomMode>('comfortable');
  readonly puspresnasSidebarTab = signal<PuspresnasSidebarTab>('info');
  readonly puspresnasPreviewPageNumbers = computed<number[]>(() => {
    const count = this.puspresnasDocPreview()?.pageCount || 0;
    return Array.from({ length: count }, (_, idx) => idx);
  });
  readonly puspresnasActivePageImage = computed<string>(() => {
    const preview = this.puspresnasDocPreview();
    if (!preview || !preview.pages.length) return '';
    const idx = clampPreviewPageIndex(this.puspresnasPreviewPageIndex(), preview.pages.length);
    return preview.pages[idx] || preview.pages[0] || '';
  });
  readonly puspresnasPageWrapperClass = computed<string>(() =>
    getPreviewPageWrapperClass(this.puspresnasPreviewZoom(), this.puspresnasPreviewViewMode())
  );
  readonly puspresnasImageClass = computed<string>(() =>
    getPreviewImageClass(this.puspresnasPreviewZoom(), this.puspresnasPreviewViewMode())
  );
  readonly puspresnasDocsError = signal<string>('');
  readonly puspresnasNisnError = signal<string>('');
  readonly isSavingPuspresnasNisn = signal<boolean>(false);
  readonly puspresnasScreenshotShielded = signal<boolean>(false);
  readonly puspresnasScreenshotReason = signal<string>('');
  readonly downloadingAdminPuspresnasKey = signal<string | null>(null);
  readonly finalClosingNisnControl = new FormControl('', [Validators.required]);
  readonly finalClosingNisnError = signal<string>('');
  readonly isSavingFinalClosingNisn = signal<boolean>(false);
  readonly certPendingAwardMessage = PENDING_AWARD_CERT_LOCK_MESSAGE;
  readonly puspresnasClosingForm = this.fb.group({
    namaAnak: ['', Validators.required],
    nisn: ['', Validators.required],
    namaSekolah: ['', Validators.required],
    kategoriKelas: ['', Validators.required],
    mataPelajaran: [''],
    tokenAkses: [''],
    noWa: ['', Validators.required],
    paketDokumen: [PUSPRESNAS_DOCS_CLOSING_META.packages[0], Validators.required],
    catatan: [''],
  });

  // Panduan Pengguna Visual (User Guide Lengkap + Preview Tangkapan Layar)
  readonly userGuideMeta = USER_GUIDE_META;
  readonly userGuideSections = USER_GUIDE_SECTIONS;

  readonly showUserGuideModal = signal<boolean>(false);
  readonly activeUserGuideIndex = signal<number>(0);
  readonly zoomedGuideScreenshot = signal<{ src: string; caption: string } | null>(null);
  readonly activeUserGuideSection = computed<UserGuideSection>(
    () => this.userGuideSections[this.activeUserGuideIndex()] || this.userGuideSections[0]
  );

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
  readonly selectedStudentIds = signal<string[]>([]);
  readonly selectedStudentRows = signal<number[]>([]);
  readonly selectedStudentTokens = signal<string[]>([]);
  readonly isUpdatingFinalTickets = signal<boolean>(false);
  readonly isCheckingFinalStatus = signal<boolean>(false);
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

  // Sub-Tab 2: Filter Tanggal Pendaftaran, Kategori, Mapel & Babak yang Sudah Dikerjakan
  readonly studentFilterStartDate = signal<string>('');
  readonly studentFilterEndDate = signal<string>('');
  readonly studentFilterKategori = signal<string>('ALL');
  readonly studentFilterMapel = signal<string>('ALL');
  readonly studentFilterExamStage = signal<ContactExamStageFilter>('ALL');

  // Sub-Tab 2: Export All Contact Number (.TXT) Modal State
  readonly showContactExportModal = signal<boolean>(false);
  readonly contactExportStage = signal<ContactExamStageFilter>('ALL');
  readonly contactExportIncludeFictitious = signal<boolean>(true);
  readonly contactExportRespectActiveFilters = signal<boolean>(false);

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

  // Timers, Polling & Sync Race Guards
  private examIntervalId: any = null;
  private scheduleCountdownIntervalId: any = null;
  private adminAutoSyncIntervalId: any = null;
  private speechSessionId = 0;
  private speechStartTimer: any = null;
  private speechKeepAliveTimer: any = null;
  private activeSpeechUtterance: SpeechSynthesisUtterance | null = null;
  private adminSyncEpoch = 0;
  private pendingAdminMutations = 0;
  private syncEventSource: EventSource | null = null;
  private sseReconnectTimer: any = null;
  private sseReconnectDelayMs = 2000;
  private syncBroadcastChannel: BroadcastChannel | null = null;
  private lastSeenSyncRevision = 0;
  private lastSeenCacheEpoch = 0;
  private pendingSyncRefresh = false;
  private visibilityChangeHandler: (() => void) | null = null;
  private windowFocusHandler: (() => void) | null = null;
  private onlineHandler: (() => void) | null = null;
  private offlineHandler: (() => void) | null = null;
  private currentExamSubmissionId = '';
  private readonly PENDING_EXAM_SUBMIT_KEY = 'cbt_pending_exam_submission_v1';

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
    tokenAkses: [''],
    namaAnak: ['', Validators.required],
    namaSekolah: ['', Validators.required],
    kota: [''],
    kategoriKelas: ['KATEGORI B (SD/MI)', Validators.required],
    jenisUjian: ['Babak Penyisihan', Validators.required],
    mataPelajaran: ['Matematika', Validators.required],
    nilaiAkhir: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
    totalBenar: [0, [Validators.required, Validators.min(0), Validators.max(20)]],
    totalSalah: [0, [Validators.required, Validators.min(0), Validators.max(20)]],
    waktuMenit: [0, [Validators.required, Validators.min(0)]],
    waktuDetik: [0, [Validators.required, Validators.min(0), Validators.max(59)]],
    pelanggaranTab: [0, [Validators.required, Validators.min(0)]],
    predikatJuaraAdmin: [''],
    statusTiketFinal: ['TERKUNCI', Validators.required],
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
    autoLolosBawahStandar: [true],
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
  readonly canonicalCbtDomain = 'https://ujiancbt.ai.studio';
  readonly externalExportFullUrl = computed(() => `${this.canonicalCbtDomain}/api/external-app/export`);

  readonly puspresnasAppUrl = signal<string>('https://puspresnas-lovat.vercel.app/');
  readonly isSyncingPuspresnas = signal<boolean>(false);
  readonly showPuspresnasConnectModal = signal<boolean>(false);
  readonly puspresnasQuickUrlControl = this.fb.control('https://puspresnas-lovat.vercel.app/');
  readonly puspresnasExportFullUrl = computed(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}/api/puspresnas/export`;
    }
    return '/api/puspresnas/export';
  });

  readonly puspresnasSyncForm = this.fb.group({
    enabled: [true],
    autoSync: [true],
    allowFullReadAccess: [true],
    appUrl: ['https://puspresnas-lovat.vercel.app/'],
    webhookUrl: ['https://puspresnas-lovat.vercel.app/api/external-app/webhook'],
    exportUrl: ['https://puspresnas-lovat.vercel.app/api/external-app/export']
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
    nisn: [''],
    namaWali: ['', Validators.required],
    namaSekolah: ['', Validators.required],
    alamat: [''],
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
        // Normalisasi hanya untuk data korup lama (> 20 soal tampil / NaN), pertahankan nilaiAkhir manual valid
        const norm = normalizeExamScoreFields(r);
        return {
          ...r,
          totalBenar: norm.totalBenar,
          totalSalah: norm.totalSalah,
          nilaiAkhir: norm.nilaiAkhir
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

  readonly studentCompletedStagesMap = computed(() =>
    buildStudentCompletedStagesMap(this.adminStudents(), this.adminResults())
  );

  readonly filteredStudentsList = computed(() => {
    const kw = this.pesertaSearchKeyword().toLowerCase().trim();
    const start = this.studentFilterStartDate().trim();
    const end = this.studentFilterEndDate().trim();
    const kat = this.studentFilterKategori();
    const mapel = this.studentFilterMapel();
    const stageFilter = this.studentFilterExamStage();
    const stagesMap = this.studentCompletedStagesMap();

    return this.adminStudents().filter((s, idx) => {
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

      // 4. Filter Babak Ujian yang Sudah Dikerjakan
      if (stageFilter !== 'ALL' && !doesStudentMatchExamStageFilter(s, idx, stageFilter, stagesMap)) {
        return false;
      }

      // 5. Keyword Search (Nama, Wali, Sekolah, Alamat, Kota, Token, No. WA)
      if (kw) {
        const text = `${s.namaAnak} ${s.namaWali} ${s.namaSekolah} ${s.alamat} ${s.kota} ${s.noWa} ${s.tokenAkses}`.toLowerCase();
        if (!text.includes(kw)) return false;
      }

      return true;
    });
  });

  readonly contactExportPreview = computed(() => {
    const baseStudents = this.contactExportRespectActiveFilters()
      ? this.filteredStudentsList()
      : this.adminStudents();
    return buildContactNumbersTxtExport(
      baseStudents,
      this.adminResults(),
      this.contactExportStage(),
      {
        includeFictitious: this.contactExportIncludeFictitious(),
        deduplicate: true,
      }
    );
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

    // Mengambil data hasil ujian publik tanpa kolom sensitif (zero PII)
    return this.publicWinners()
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
        const isLolos = Boolean(r.isLolos ?? score >= 70);
        return {
          no: index + 1,
          namaPeserta: r.namaAnak,
          asalSekolah: r.namaSekolah,
          kategoriJenjang: r.kategoriKelas,
          mataPelajaran: r.mataPelajaran,
          babak: r.jenisUjian,
          nilaiAkhir: score,
          isLolos,
          statusLolos: r.statusLolos || (isLolos ? 'LOLOS (MEMENUHI SYARAT)' : 'GAGAL LOLOS (NILAI < 70)')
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
    const official = resolveFinalCertificateAwardLabel(student, this.activeScreen());
    this.adminSelectedFinalAward.set(official);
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
    return Boolean(
      resolveFinalCertificateAwardLabel(
        stu,
        this.activeScreen(),
        this.adminSelectedFinalAward()
      )
    );
  }

  getCertDownloadGuard(stu: Student | null | undefined) {
    return getStudentCertificateDownloadGuard(stu, this.activeScreen());
  }

  isCertPendingAdminAward(stu: Student | null | undefined): boolean {
    return this.getCertDownloadGuard(stu).reason === 'pending_award';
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

    // Babak Final: Juara hanya tampil jika sudah ditetapkan Admin; jika belum, kosongkan.
    return resolveFinalCertificateAwardLabel(
      stu,
      this.activeScreen(),
      this.adminSelectedFinalAward()
    );
  }

  setFinalAward(award: string, targetStudent?: Student | null) {
    if (!canUserEditCertificateAward(this.activeScreen())) {
      this.showToast('Peserta tidak diizinkan mengubah atau menetapkan juara pada sertifikat.', true);
      return;
    }
    const cleanAward = normalizeOfficialFinalAward(award);
    if (!cleanAward) {
      this.adminSelectedFinalAward.set('');
      return;
    }
    this.adminSelectedFinalAward.set(cleanAward);
    const stu = targetStudent || this.previewCertStudent() || this.activeCertStudent();
    if (stu) {
      const rec = stu as Record<string, any>;
      rec['predikatJuaraAdmin'] = cleanAward;
      rec['predikatJuara'] = cleanAward;
      // Sinkronkan ke daftar adminStudents
      const foundInStudents = this.adminStudents().find(x => x.tokenAkses === stu.tokenAkses || (x.rowIndex && x.rowIndex === stu.rowIndex));
      if (foundInStudents) {
        (foundInStudents as Record<string, any>)['predikatJuaraAdmin'] = cleanAward;
        (foundInStudents as Record<string, any>)['predikatJuara'] = cleanAward;
      }
      // Sinkronkan ke daftar adminResults
      const foundInResults = this.adminResults().find(r => r.tokenAkses === stu.tokenAkses);
      if (foundInResults) {
        (foundInResults as Record<string, any>)['predikatJuaraAdmin'] = cleanAward;
        (foundInResults as Record<string, any>)['predikatJuara'] = cleanAward;
      }
    }
    const prev = this.previewCertStudent();
    if (prev) {
      (prev as Record<string, any>)['predikatJuaraAdmin'] = cleanAward;
      (prev as Record<string, any>)['predikatJuara'] = cleanAward;
    }
    const act = this.activeCertStudent();
    if (act) {
      (act as Record<string, any>)['predikatJuaraAdmin'] = cleanAward;
      (act as Record<string, any>)['predikatJuara'] = cleanAward;
    }

    if (stu && (stu.idSiswa || stu.tokenAkses || stu.rowIndex)) {
      this.beginAdminMutation();
      this.cbtService
        .setStudentFinalAward({
          idSiswa: stu.idSiswa,
          tokenAkses: stu.tokenAkses,
          rowIndex: stu.rowIndex,
          award: cleanAward
        })
        .subscribe({
          next: res => {
            if (res.status === 'success') {
              this.showToast(res.message || `Penetapan Juara ${cleanAward} tersimpan & tersinkron ke Pusat Prestasi Nasional.`, false);
              this.loadExternalSyncStatus();
            } else {
              this.showToast(`Penetapan Juara Babak Final: ${cleanAward} diterapkan.`, false);
            }
            this.endAdminMutation(false);
          },
          error: () => {
            this.showToast(`Penetapan Juara Babak Final: ${cleanAward} diterapkan.`, false);
            this.endAdminMutation(false);
          }
        });
    } else {
      this.showToast(`Penetapan Juara Babak Final: ${cleanAward} berhasil disimpan oleh Admin.`, false);
    }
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

  async generateCertificateQr(stu?: Student | null): Promise<void> {
    try {
      const configuredUrl = this.puspresnasAppUrl().trim();
      const fallbackVerifyUrl =
        typeof window !== 'undefined' && window.location?.origin
          ? `${window.location.origin}/api/puspresnas/verify${stu?.tokenAkses ? '?token=' + encodeURIComponent(stu.tokenAkses) : ''}`
          : 'https://puspresnas-lovat.vercel.app/';
      const payload = configuredUrl || fallbackVerifyUrl;
      const qrMod: any = await import('qrcode');
      const toDataURL = qrMod?.toDataURL || qrMod?.default?.toDataURL;
      if (typeof toDataURL !== 'function') {
        throw new Error('Fungsi QRCode.toDataURL tidak ditemukan pada modul qrcode.');
      }
      const url: string = await toDataURL(payload, {
        width: 240,
        margin: 1,
        color: {
          dark: '#101c3d',
          light: '#ffffff'
        }
      });
      if (url) {
        this.certQrCodeDataUrl.set(url);
      }
    } catch (err) {
      console.error('Failed to generate cert QR code', err);
    }
  }

  ngOnInit() {
    this.addAnakBlock();
    this.initSchoolSiswaBlock();

    if (typeof window !== 'undefined') {
      this.isOnline.set(typeof navigator !== 'undefined' ? navigator.onLine !== false : true);
      this.fetchPublicConfig();
      this.setupBrowserSecurityListeners();
      void this.generateCertificateQr(null);
      this.loadPendingExamSubmissionFromStorage();
      if (this.isOnline() && this.pendingExamSubmitPayload()) {
        this.flushPendingExamSubmission(true);
      }

      // Inisialisasi daftar suara Text-To-Speech (TTS)
      if ('speechSynthesis' in window) {
        window.speechSynthesis.getVoices();
        window.speechSynthesis.onvoiceschanged = () => {
          window.speechSynthesis.getVoices();
        };
      }

      // Pulihkan token sesi admin di memori jika cookie HttpOnly masih aktif
      this.cbtService.checkAdminSession().subscribe({
        next: res => {
          if (res?.authenticated && res?.adminToken) {
            this.cbtService.setAdminSessionToken(res.adminToken);
            if (this.activeScreen() === 'ADMIN') {
              this.loadAdminData();
            }
          } else {
            this.cbtService.clearAdminSessionToken();
          }
        },
        error: () => {
          this.cbtService.clearAdminSessionToken();
        }
      });

      this.setupLiveSyncListeners();

      // Background auto-sync polling cadangan setiap 15 detik tanpa reload penuh
      this.adminAutoSyncIntervalId = setInterval(() => {
        if (
          this.activeScreen() === 'ADMIN' &&
          this.cbtService.hasAdminSessionToken() &&
          !this.shouldPauseAutoSync()
        ) {
          this.silentAdminSync();
        }
      }, 15000);

      // Sinkronkan ulang secara otomatis saat tab kembali fokus / terlihat
      this.windowFocusHandler = () => {
        this.fetchPublicConfig();
        if (this.showPublicWinnersModal()) {
          this.refreshPublicWinnersSilent();
        }
        if (this.activeScreen() === 'ADMIN' && this.cbtService.hasAdminSessionToken()) {
          if (this.shouldPauseAutoSync()) {
            this.pendingSyncRefresh = true;
          } else {
            this.silentAdminSync();
          }
        }
      };
      window.addEventListener('focus', this.windowFocusHandler);

      this.onlineHandler = () => {
        this.isOnline.set(true);
        if (!this.syncEventSource || this.syncEventSource.readyState === EventSource.CLOSED) {
          this.connectSyncEventSource();
        }
        this.flushPendingExamSubmission(true);
        this.windowFocusHandler?.();
      };
      window.addEventListener('online', this.onlineHandler);

      this.offlineHandler = () => {
        this.isOnline.set(false);
      };
      window.addEventListener('offline', this.offlineHandler);

      this.visibilityChangeHandler = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
          this.windowFocusHandler?.();
        }
      };
      document.addEventListener('visibilitychange', this.visibilityChangeHandler);
    }
  }

  private shouldPauseAutoSync(): boolean {
    return (
      this.activeScreen() === 'EXAM' ||
      this.showEditResultModal() ||
      this.showEditStudentModal() ||
      this.showEditQuestionModal() ||
      this.showAiGeneratorModal() ||
      this.showAiImageModal() ||
      this.showBackupModal() ||
      Boolean(this.deleteConfirmModal())
    );
  }

  private flushPendingSyncRefresh() {
    if (!this.pendingSyncRefresh || this.shouldPauseAutoSync()) return;
    this.pendingSyncRefresh = false;
    this.fetchPublicConfig();
    if (this.showPublicWinnersModal()) {
      this.refreshPublicWinnersSilent();
    }
    if (this.activeScreen() === 'ADMIN' && this.cbtService.hasAdminSessionToken()) {
      this.silentAdminSync();
    }
  }

  private broadcastSyncEvent(reason = 'mutation') {
    try {
      this.syncBroadcastChannel?.postMessage({ type: 'sync', reason, ts: Date.now() });
    } catch {
      // Ignore broadcast channel errors
    }
  }

  private refreshPublicWinnersSilent() {
    this.cbtService.getPublicWinners().subscribe({
      next: res => {
        if (res?.status === 'success' && Array.isArray(res.winners)) {
          this.publicWinners.set(res.winners);
        }
      },
      error: () => {
        // Silent retry on next sync event
      }
    });
  }

  private handleIncomingSyncSignal(payload: any, force = false) {
    const rev = Number(payload?.revision || 0);
    const epoch = Number(payload?.cacheEpoch || 0);
    const changed =
      force ||
      (rev > 0 && rev !== this.lastSeenSyncRevision) ||
      (epoch > 0 && epoch !== this.lastSeenCacheEpoch);

    if (rev > 0) this.lastSeenSyncRevision = rev;
    if (epoch > 0) this.lastSeenCacheEpoch = epoch;
    if (!changed) return;

    if (this.shouldPauseAutoSync()) {
      this.pendingSyncRefresh = true;
      return;
    }

    this.fetchPublicConfig();
    if (this.showPublicWinnersModal()) {
      this.refreshPublicWinnersSilent();
    }
    if (this.activeScreen() === 'ADMIN' && this.cbtService.hasAdminSessionToken()) {
      this.silentAdminSync();
    }
  }

  private scheduleSseReconnect() {
    if (typeof window === 'undefined' || this.sseReconnectTimer) return;
    const delay = this.sseReconnectDelayMs;
    this.sseReconnectDelayMs = Math.min(15000, Math.round(this.sseReconnectDelayMs * 1.8));
    this.sseReconnectTimer = setTimeout(() => {
      this.sseReconnectTimer = null;
      this.connectSyncEventSource();
    }, delay);
  }

  private connectSyncEventSource() {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
    if (this.sseReconnectTimer) {
      clearTimeout(this.sseReconnectTimer);
      this.sseReconnectTimer = null;
    }
    if (this.syncEventSource) {
      try {
        this.syncEventSource.close();
      } catch {
        // ignore close error
      }
      this.syncEventSource = null;
    }

    try {
      const es = new EventSource('/api/sync/stream');
      this.syncEventSource = es;
      es.addEventListener('open', () => {
        this.sseReconnectDelayMs = 2000;
      });
      es.addEventListener('state', (evt: Event) => {
        try {
          const data = JSON.parse((evt as MessageEvent).data || '{}');
          const rev = Number(data?.revision || 0);
          const epoch = Number(data?.cacheEpoch || 0);
          if (this.lastSeenSyncRevision === 0) {
            this.lastSeenSyncRevision = rev;
            this.lastSeenCacheEpoch = epoch;
          } else {
            this.handleIncomingSyncSignal(data, false);
          }
        } catch {
          // Ignore malformed SSE state event
        }
      });
      es.addEventListener('sync', (evt: Event) => {
        try {
          const data = JSON.parse((evt as MessageEvent).data || '{}');
          this.handleIncomingSyncSignal(data, false);
        } catch {
          this.handleIncomingSyncSignal(null, true);
        }
      });
      es.onerror = () => {
        if (es.readyState === EventSource.CLOSED) {
          if (this.syncEventSource === es) {
            this.syncEventSource = null;
          }
          this.scheduleSseReconnect();
        }
      };
    } catch {
      this.scheduleSseReconnect();
    }
  }

  private setupLiveSyncListeners() {
    if (typeof window === 'undefined') return;
    this.connectSyncEventSource();

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        this.syncBroadcastChannel = new BroadcastChannel('cbt_osn_sync');
        this.syncBroadcastChannel.onmessage = () => {
          this.handleIncomingSyncSignal(null, true);
        };
      }
    } catch {
      // BroadcastChannel optional
    }
  }

  ngOnDestroy() {
    if (this.examIntervalId) clearInterval(this.examIntervalId);
    if (this.scheduleCountdownIntervalId) clearInterval(this.scheduleCountdownIntervalId);
    if (this.adminAutoSyncIntervalId) clearInterval(this.adminAutoSyncIntervalId);
    if (this.sseReconnectTimer) {
      clearTimeout(this.sseReconnectTimer);
      this.sseReconnectTimer = null;
    }
    if (this.syncEventSource) {
      this.syncEventSource.close();
      this.syncEventSource = null;
    }
    if (this.syncBroadcastChannel) {
      this.syncBroadcastChannel.close();
      this.syncBroadcastChannel = null;
    }
    if (typeof window !== 'undefined' && this.windowFocusHandler) {
      window.removeEventListener('focus', this.windowFocusHandler);
      this.windowFocusHandler = null;
    }
    if (typeof window !== 'undefined' && this.onlineHandler) {
      window.removeEventListener('online', this.onlineHandler);
      this.onlineHandler = null;
    }
    if (typeof window !== 'undefined' && this.offlineHandler) {
      window.removeEventListener('offline', this.offlineHandler);
      this.offlineHandler = null;
    }
    if (typeof document !== 'undefined' && this.visibilityChangeHandler) {
      document.removeEventListener('visibilitychange', this.visibilityChangeHandler);
      this.visibilityChangeHandler = null;
    }
    this.stopQuestionSpeech();
  }

  // -------------------------------------------------------------
  // Data Initialization & Public Config
  // -------------------------------------------------------------
  fetchPublicConfig() {
    this.cbtService.getPublicConfig().subscribe({
      next: res => {
        if (res && typeof res.puspresnasAppUrl === 'string') {
          const puspUrl = res.puspresnasAppUrl.trim();
          this.puspresnasAppUrl.set(puspUrl);
          if (!this.puspresnasQuickUrlControl.value) {
            this.puspresnasQuickUrlControl.setValue(puspUrl);
          }
          this.generateCertificateQr(this.previewCertStudent());
        }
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
    if (this.isSubmittingSchoolReg()) return;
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

    this.isSubmittingSchoolReg.set(true);
    this.cbtService.registerSchoolBatch(payload).subscribe({
      next: res => {
        this.isSubmittingSchoolReg.set(false);
        if (res.status === 'success') {
          this.registeredCards.set(res.cards || []);
          this.showBatchCardsModal.set(true);
          this.showSchoolRegisterModal.set(false);
          this.broadcastSyncEvent('peserta_sekolah_mendaftar');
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
        this.isSubmittingSchoolReg.set(false);
        alert('Terjadi kesalahan koneksi server: ' + err.message);
      }
    });
  }

  handleBatchRegistration() {
    if (this.isSubmittingRegistration()) return;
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

    this.isSubmittingRegistration.set(true);
    this.cbtService.registerBatch(payload).subscribe({
      next: res => {
        this.isSubmittingRegistration.set(false);
        if (res.status === 'success') {
          this.registeredCards.set(res.cards || []);
          this.showBatchCardsModal.set(true);
          this.batchRegWaliForm.reset();
          this.batchAnakFormArray.clear();
          this.addAnakBlock();
          this.portalAlert.set({ text: res.message, isError: false });
          this.broadcastSyncEvent('peserta_mendaftar');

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
        this.isSubmittingRegistration.set(false);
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
          this.currentClosingBonuses.set(
            Array.isArray(res.closingBonuses)
              ? res.closingBonuses
              : Array.isArray(res.student?.closingBonuses)
                ? res.student.closingBonuses
                : []
          );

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
          this.openFinalLocked(
            res.studentName || req.nama,
            res.studentToken || '',
            undefined,
            res.mataPelajaran || req.mataPelajaran
          );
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

  private createSubmissionUuid(): string {
    try {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `SUB-${crypto.randomUUID()}`;
      }
    } catch {
      // ignore randomUUID unavailable
    }
    return `SUB-${Date.now()}-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
  }

  private saveExamSessionToStorage() {
    try {
      const stu = this.currentStudent();
      if (!stu || typeof window === 'undefined' || !window.localStorage) return;
      if (!this.currentExamSubmissionId) {
        this.currentExamSubmissionId = this.createSubmissionUuid();
      }
      const key = this.getExamSessionStorageKey(stu);
      const payload = {
        submissionId: this.currentExamSubmissionId,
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

  private loadPendingExamSubmissionFromStorage() {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = localStorage.getItem(this.PENDING_EXAM_SUBMIT_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.student) {
        this.pendingExamSubmitPayload.set(parsed);
      }
    } catch {
      // Ignore corrupt pending submission
    }
  }

  private savePendingExamSubmission(payload: any) {
    this.pendingExamSubmitPayload.set(payload);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(this.PENDING_EXAM_SUBMIT_KEY, JSON.stringify(payload));
      }
    } catch {
      // Ignore storage quota issues
    }
  }

  private clearPendingExamSubmission() {
    this.pendingExamSubmitPayload.set(null);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.removeItem(this.PENDING_EXAM_SUBMIT_KEY);
      }
    } catch {
      // Ignore storage issues
    }
  }

  flushPendingExamSubmission(silent = false) {
    const pending = this.pendingExamSubmitPayload();
    if (!pending || this.isSubmittingExam()) return;
    this.isSubmittingExam.set(true);
    this.cbtService.submitExam(pending).subscribe({
      next: res => {
        this.isSubmittingExam.set(false);
        if (res?.status === 'success') {
          this.clearPendingExamSubmission();
          this.clearExamSessionStorage();
          this.examActive.set(false);
          this.showConfirmSubmitModal.set(false);
          this.lastReceipt.set(res.receipt);
          if (Array.isArray(res.receipt?.closingBonuses)) {
            this.currentClosingBonuses.set(res.receipt.closingBonuses);
          }
          if (this.activeScreen() === 'EXAM' || !silent) {
            this.showResultModal.set(true);
          }
          this.broadcastSyncEvent('ujian_selesai');
          this.showToast('Jawaban ujian tertunda berhasil disinkronkan ke server!', false);
        }
      },
      error: () => {
        this.isSubmittingExam.set(false);
      }
    });
  }

  startStudentExam(student: Student) {
    const sessionKey = this.getExamSessionStorageKey(student);
    let savedQuestionIds: string[] | undefined;
    let savedAnswers: Record<string, any> = {};
    let savedRemainingSec: number | null = null;
    let savedQIndex = 0;
    let savedSubmissionId = '';

    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = localStorage.getItem(sessionKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (typeof parsed.submissionId === 'string' && parsed.submissionId.trim()) {
            savedSubmissionId = parsed.submissionId.trim();
          }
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

    this.currentExamSubmissionId = savedSubmissionId || this.createSubmissionUuid();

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

    const pickByKeywords = (pool: SpeechSynthesisVoice[], keywords: string[]): SpeechSynthesisVoice | null => {
      for (const kw of keywords) {
        const localMatch = pool.find(v => v.localService && v.name.toLowerCase().includes(kw));
        if (localMatch) return localMatch;
        const anyMatch = pool.find(v => v.name.toLowerCase().includes(kw));
        if (anyMatch) return anyMatch;
      }
      return pool.find(v => v.localService) || pool[0] || null;
    };

    if (lang === 'en') {
      const enVoices = voices.filter(v => {
        const l = (v.lang || '').toLowerCase();
        return l.startsWith('en') || l.includes('en-us') || l.includes('en-gb');
      });
      const femaleKeywords = [
        'google us english', 'google uk english female', 'samantha', 'victoria', 'karen',
        'serena', 'zira', 'jenny', 'aria', 'natasha', 'ava', 'allison', 'stephanie',
        'susan', 'catherine', 'hazel', 'female', 'natural'
      ];
      return pickByKeywords(enVoices, femaleKeywords) || enVoices.find(v => v.lang.includes('US')) || enVoices[0] || null;
    }

    const idVoices = voices.filter(v => {
      const l = (v.lang || '').toLowerCase();
      return l.startsWith('id') || l.includes('indonesia');
    });
    const idFemaleKeywords = [
      'gadis', 'damayanti', 'siti', 'lestari', 'putri', 'wanda', 'google bahasa indonesia',
      'indonesian female', 'female', 'wanita', 'natural'
    ];
    return pickByKeywords(idVoices, idFemaleKeywords);
  }

  isEnglishSubject(mataPelajaran?: string | null): boolean {
    return isEnglishQuestion(mataPelajaran);
  }

  // Poin 2: Text-To-Speech (TTS) Stabil dengan Chunking, Sanitasi Teks & Fallback Otomatis
  playQuestionSpeech(q: Question | null, nomor: number) {
    if (!q || typeof window === 'undefined') return;

    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      this.showToast(
        'Browser ini belum mendukung fitur audio soal. Disarankan menggunakan Google Chrome atau Safari versi terbaru.',
        true
      );
      return;
    }

    const built = buildQuestionSpeechChunks(q, nomor, 180);
    if (!built.chunks.length) {
      this.showToast('Teks soal kosong sehingga audio tidak dapat dibacakan.', true);
      return;
    }

    const synth = window.speechSynthesis;
    const wasBusy = Boolean(synth.speaking || synth.pending);

    this.stopQuestionSpeech();
    const sessionId = this.speechSessionId;
    this.speakingQuestionId.set(q.idSoal);

    const startSpeaking = () => {
      if (sessionId !== this.speechSessionId) return;

      const preferredVoice = this.getBestFemaleVoice(built.isEnglish ? 'en' : 'id');

      try {
        if (synth.paused) synth.resume();
      } catch {
        // Abaikan jika browser tidak mengizinkan resume sebelum speak
      }

      // Watchdog ringan mencegah bug Chromium pause otomatis pada bacaan panjang
      this.speechKeepAliveTimer = setInterval(() => {
        if (sessionId !== this.speechSessionId) {
          this.clearSpeechTimers();
          return;
        }
        try {
          if (synth.paused) synth.resume();
        } catch {
          // Abaikan
        }
      }, 8000);

      const speakChunk = (chunkIndex: number, usePreferredVoice: boolean) => {
        if (sessionId !== this.speechSessionId) return;
        if (chunkIndex >= built.chunks.length) {
          this.stopQuestionSpeech();
          return;
        }

        const chunkText = built.chunks[chunkIndex];
        const utterance = new SpeechSynthesisUtterance(chunkText);
        utterance.lang = built.lang;
        utterance.rate = built.rate;
        utterance.pitch = built.pitch;
        utterance.volume = 1;

        if (usePreferredVoice && preferredVoice) {
          utterance.voice = preferredVoice;
        }

        this.activeSpeechUtterance = utterance;

        utterance.onstart = () => {
          if (sessionId === this.speechSessionId) {
            this.speakingQuestionId.set(q.idSoal);
          }
        };

        utterance.onend = () => {
          if (sessionId !== this.speechSessionId) return;
          speakChunk(chunkIndex + 1, usePreferredVoice);
        };

        utterance.onerror = (ev: SpeechSynthesisErrorEvent) => {
          if (sessionId !== this.speechSessionId) return;
          const errCode = ev?.error || '';
          if (errCode === 'canceled' || errCode === 'interrupted') {
            return;
          }
          // Jika suara khusus gagal di perangkat pengguna, coba ulang 1x dengan suara default browser
          if (usePreferredVoice && preferredVoice) {
            speakChunk(chunkIndex, false);
            return;
          }
          this.stopQuestionSpeech();
          const msg = getSpeechErrorMessage(errCode);
          if (msg) {
            this.showToast(msg, true);
          }
        };

        try {
          synth.speak(utterance);
          if (synth.paused) synth.resume();
        } catch (err: any) {
          if (usePreferredVoice && preferredVoice) {
            speakChunk(chunkIndex, false);
            return;
          }
          this.stopQuestionSpeech();
          this.showToast(
            'Gagal memutar audio soal: ' + (err?.message || 'Coba buka ujian di Google Chrome atau Safari.'),
            true
          );
        }
      };

      speakChunk(0, Boolean(preferredVoice));
    };

    // Jika sedang memutar suara lain, beri jeda singkat setelah cancel() agar Chrome/Safari tidak membuang utterance baru.
    // Jika kondisi diam (klik pertama), panggil sinkron di dalam event klik agar izin suara iOS/Android tidak diblokir.
    if (wasBusy) {
      this.speechStartTimer = setTimeout(() => {
        this.speechStartTimer = null;
        startSpeaking();
      }, 90);
    } else {
      startSpeaking();
    }
  }

  private clearSpeechTimers() {
    if (this.speechStartTimer) {
      clearTimeout(this.speechStartTimer);
      this.speechStartTimer = null;
    }
    if (this.speechKeepAliveTimer) {
      clearInterval(this.speechKeepAliveTimer);
      this.speechKeepAliveTimer = null;
    }
  }

  stopQuestionSpeech() {
    this.speechSessionId += 1;
    this.clearSpeechTimers();
    this.activeSpeechUtterance = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Abaikan error pembatalan
      }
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
    if (this.isSubmittingExam()) return;
    this.stopQuestionSpeech();
    if (this.examIntervalId) clearInterval(this.examIntervalId);

    const elapsedSec = Math.max(1, this.initialExamSeconds() - this.examTimerSeconds());
    const stu = this.currentStudent();
    if (!stu) {
      this.showToast('Sesi peserta tidak ditemukan. Silakan login kembali.', true);
      return;
    }

    if (!this.currentExamSubmissionId) {
      this.currentExamSubmissionId = this.createSubmissionUuid();
    }

    const payload = {
      student: stu,
      answers: this.studentAnswers(),
      waktuPengerjaanDetik: elapsedSec,
      pelanggaranTab: this.violationCount(),
      questionIds: this.examQuestions().map(q => q.idSoal),
      clientSubmissionId: this.currentExamSubmissionId
    };

    // Simpan cadangan pengiriman di localStorage sebelum mengirim agar tahan putus jaringan
    this.savePendingExamSubmission(payload);
    this.isSubmittingExam.set(true);

    this.cbtService
      .submitExam(payload)
      .subscribe({
        next: res => {
          this.isSubmittingExam.set(false);
          if (res?.status === 'success') {
            this.clearPendingExamSubmission();
            this.clearExamSessionStorage();
            this.examActive.set(false);
            this.showConfirmSubmitModal.set(false);
            this.lastReceipt.set(res.receipt);
            if (Array.isArray(res.receipt?.closingBonuses)) {
              this.currentClosingBonuses.set(res.receipt.closingBonuses);
            }
            this.showResultModal.set(true);
            this.broadcastSyncEvent('ujian_selesai');
          } else {
            this.showConfirmSubmitModal.set(true);
            this.showToast(res?.message || 'Gagal menyimpan jawaban ke server. Silakan coba kirim ulang.', true);
          }
        },
        error: err => {
          this.isSubmittingExam.set(false);
          this.showConfirmSubmitModal.set(true);
          this.showToast(
            'Koneksi terganggu saat mengirim jawaban (' +
              (err?.message || 'Offline') +
              '). Jawaban Anda tetap aman tersimpan di perangkat — silakan klik Kirim Sekarang lagi.',
            true
          );
        }
      });
  }

  exitExamToHome() {
    this.stopQuestionSpeech();
    if (this.examIntervalId) clearInterval(this.examIntervalId);
    this.examActive.set(false);
    this.showResultModal.set(false);
    this.clearExamSessionStorage();
    this.currentExamSubmissionId = '';
    this.activeScreen.set('PORTAL');
    this.switchLoginRole('SISWA');
  }

  // -------------------------------------------------------------
  // Anti-Cheat & Security Listeners
  // -------------------------------------------------------------
  isParticipantPuspresnasProtected(): boolean {
    return this.showPuspresnasDocsModal() && this.activeScreen() !== 'ADMIN';
  }

  triggerPuspresnasAntiScreenshotShield(reason: string) {
    if (!this.isParticipantPuspresnasProtected()) return;
    this.puspresnasScreenshotShielded.set(true);
    this.puspresnasScreenshotReason.set(reason);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        void navigator.clipboard.writeText('').catch(() => undefined);
      }
    } catch {
      // Ignore clipboard permission denial
    }
  }

  resumePuspresnasProtectedPreview() {
    this.puspresnasScreenshotShielded.set(false);
    this.puspresnasScreenshotReason.set('');
  }

  setupBrowserSecurityListeners() {
    if (typeof window === 'undefined') return;

    window.addEventListener('blur', () => {
      if (this.examActive() && this.systemConfig().ANTI_CHEAT_ENABLED === 'TRUE') {
        this.isWindowBlurred.set(true);
      }
      if (this.isParticipantPuspresnasProtected()) {
        this.triggerPuspresnasAntiScreenshotShield(
          'Tampilan preview disembunyikan otomatis karena jendela berpindah fokus atau terdeteksi alat tangkapan layar.'
        );
      }
    });

    window.addEventListener('focus', () => {
      this.isWindowBlurred.set(false);
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.examActive() && this.systemConfig().ANTI_CHEAT_ENABLED === 'TRUE') {
        this.recordTabViolation();
      }
      if (document.hidden && this.isParticipantPuspresnasProtected()) {
        this.triggerPuspresnasAntiScreenshotShield(
          'Tampilan preview dikunci otomatis saat berpindah tab atau mengambil tangkapan layar.'
        );
      }
    });

    document.addEventListener('contextmenu', e => {
      if (
        (this.examActive() && this.systemConfig().ANTI_CHEAT_ENABLED === 'TRUE') ||
        this.isParticipantPuspresnasProtected()
      ) {
        e.preventDefault();
      }
    });

    const handleProtectedKeyEvent = (e: KeyboardEvent) => {
      if (this.isParticipantPuspresnasProtected() && isScreenshotShortcutEvent(e)) {
        e.preventDefault();
        e.stopPropagation();
        this.triggerPuspresnasAntiScreenshotShield(
          'Pintasan tangkapan layar / cetak / simpan dokumen diblokir pada mode Preview Layar Peserta.'
        );
        return;
      }

      if (!this.examActive() || this.systemConfig().ANTI_CHEAT_ENABLED !== 'TRUE') return;
      const k = e.key;
      const isF12 = k === 'F12' || e.keyCode === 123;
      const isDev = (e.ctrlKey || e.metaKey) && (e.shiftKey && ['I', 'i', 'C', 'c', 'J', 'j'].includes(k));
      if (isF12 || isDev) {
        e.preventDefault();
        this.recordTabViolation();
      }
    };

    window.addEventListener('keydown', handleProtectedKeyEvent, true);
    window.addEventListener('keyup', e => {
      if (this.isParticipantPuspresnasProtected() && isScreenshotShortcutEvent(e)) {
        e.preventDefault();
        e.stopPropagation();
        this.triggerPuspresnasAntiScreenshotShield(
          'Tangkapan layar (PrintScreen) diblokir untuk melindungi keaslian Dokumen Resmi Puspresnas.'
        );
      }
    }, true);

    window.addEventListener('beforeprint', () => {
      if (this.isParticipantPuspresnasProtected()) {
        this.triggerPuspresnasAntiScreenshotShield(
          'Pencetakan atau simpan PDF langsung dinonaktifkan pada mode Preview Layar Peserta.'
        );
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

  openFinalLocked(studentName: string, token: string, existingNisn?: string, mataPelajaran?: string) {
    this.finalLockedData.set({ studentName, token, mataPelajaran });
    const fallbackNisn = existingNisn || this.currentStudent()?.nisn || this.closingBonusVerifiedStudent()?.nisn || '';
    this.finalClosingNisnControl.setValue(fallbackNisn);
    this.finalClosingNisnError.set('');
    this.isSavingFinalClosingNisn.set(false);
    this.showFinalLockedModal.set(true);
  }

  closeFinalLockedModal() {
    this.showFinalLockedModal.set(false);
    this.finalClosingNisnError.set('');
  }

  private syncLocalStudentNisn(updatedNisn: string, target?: { idSiswa?: string; tokenAkses?: string; namaAnak?: string; noWa?: string }) {
    const cleanToken = String(target?.tokenAkses || '').trim().toUpperCase();
    const cleanId = String(target?.idSiswa || '').trim();
    const matches = (s: Student | null | undefined): boolean => {
      if (!s) return false;
      if (cleanId && s.idSiswa === cleanId) return true;
      if (cleanToken && String(s.tokenAkses || '').trim().toUpperCase() === cleanToken) return true;
      return false;
    };

    const cur = this.currentStudent();
    if (matches(cur)) {
      this.currentStudent.set({ ...cur!, nisn: updatedNisn });
    }
    const verified = this.closingBonusVerifiedStudent();
    if (matches(verified)) {
      this.closingBonusVerifiedStudent.set({ ...verified!, nisn: updatedNisn });
    }
    const docStu = this.puspresnasDocsStudent();
    if (matches(docStu)) {
      this.puspresnasDocsStudent.set({ ...docStu!, nisn: updatedNisn });
    }
    const detailStu = this.selectedStudentDetail();
    if (matches(detailStu)) {
      this.selectedStudentDetail.set({ ...detailStu!, nisn: updatedNisn });
    }
    this.adminStudents.update(list =>
      list.map(s => (matches(s) ? { ...s, nisn: updatedNisn } : s))
    );
  }

  confirmFinalTransferWithNisn() {
    const check = normalizeAndValidateNisn(this.finalClosingNisnControl.value);
    if (!check.valid) {
      this.finalClosingNisnError.set(check.error || 'NISN / Nomor Induk Siswa wajib diisi sebelum closing.');
      this.showToast(check.error || 'NISN / Nomor Induk Siswa wajib diisi sebelum closing.', true);
      return;
    }

    this.finalClosingNisnError.set('');
    this.finalClosingNisnControl.setValue(check.normalized);

    const data = this.finalLockedData();
    const formVal = this.studentLoginForm.value;
    const bonusFormVal = this.closingBonusCheckForm.value;
    const targetPayload = {
      idSiswa: this.currentStudent()?.idSiswa || this.closingBonusVerifiedStudent()?.idSiswa,
      tokenAkses: (data?.token || this.currentStudent()?.tokenAkses || this.closingBonusVerifiedStudent()?.tokenAkses || '').trim(),
      namaAnak: (data?.studentName || this.currentStudent()?.namaAnak || bonusFormVal.nama || formVal.nama || '').trim(),
      noWa: (this.currentStudent()?.noWa || bonusFormVal.noWa || formVal.noWa || '').trim(),
      nisn: check.normalized,
    };

    this.isSavingFinalClosingNisn.set(true);
    this.cbtService.updateStudentNisn(targetPayload).subscribe({
      next: res => {
        this.isSavingFinalClosingNisn.set(false);
        const savedNisn = res.nisn || check.normalized;
        this.syncLocalStudentNisn(savedNisn, {
          idSiswa: res.student?.idSiswa || targetPayload.idSiswa,
          tokenAkses: res.student?.tokenAkses || targetPayload.tokenAkses,
          namaAnak: res.student?.namaAnak || targetPayload.namaAnak,
          noWa: res.student?.noWa || targetPayload.noWa,
        });
        this.onWaAdminFinalClick();
        this.showToast(`NISN (${savedNisn}) berhasil tercatat & tersinkron! Mengarahkan ke form konfirmasi transfer...`, false);
        if (typeof document !== 'undefined') {
          const a = document.createElement('a');
          a.href = this.getWaAdminFinalLink();
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.click();
        }
      },
      error: err => {
        this.isSavingFinalClosingNisn.set(false);
        const msg = err?.error?.message || err?.message || 'Gagal mencatat NISN sebelum closing.';
        this.finalClosingNisnError.set(msg);
        this.showToast(msg, true);
      },
    });
  }

  recheckFinalAccessNow() {
    const data = this.finalLockedData();
    const formVal = this.studentLoginForm.value;
    const token = (data?.token || this.currentStudent()?.tokenAkses || '').trim();
    const nama = (data?.studentName || formVal.nama || this.currentStudent()?.namaAnak || '').trim();
    const noWa = (formVal.noWa || this.currentStudent()?.noWa || '').trim();

    if (!token && (!nama || !noWa)) {
      this.showToast('Silakan masukkan Nama & No. WA di form login untuk cek status tiket.', true);
      return;
    }

    this.isCheckingFinalStatus.set(true);
    this.cbtService.checkStudentFinalStatus({ tokenAkses: token, nama, noWa }).subscribe({
      next: res => {
        this.isCheckingFinalStatus.set(false);
        if (res.status === 'success' && res.isLunas) {
          this.showToast('Tiket Babak Final Anda sudah AKTIF / LUNAS!', false);
          this.portalAlert.set({
            text: `Tiket Babak Final untuk ${res.namaAnak} sudah AKTIF / LUNAS! Memulai akses sekarang...`,
            isError: false
          });
          if (this.currentStudent() && res.student) {
            this.currentStudent.set({
              ...this.currentStudent()!,
              statusTiketFinal: 'AKTIF_LUNAS',
              closingBonuses: Array.isArray(res.closingBonuses) ? res.closingBonuses : [],
            });
          }
          this.currentClosingBonuses.set(Array.isArray(res.closingBonuses) ? res.closingBonuses : []);
          this.closeFinalLockedModal();
          if (this.activeScreen() === 'PORTAL' && this.studentLoginForm.valid) {
            this.handleStudentLogin();
          }
        } else if (res.status === 'success') {
          this.showToast('Status Tiket Babak Final masih TERKUNCI. Hubungi Panitia/Admin setelah transfer.', true);
        } else {
          this.showToast(res.message || 'Gagal memeriksa status tiket.', true);
        }
      },
      error: err => {
        this.isCheckingFinalStatus.set(false);
        this.showToast('Gagal memeriksa status tiket: ' + err.message, true);
      }
    });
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
      text: 'Nomor Rekening BCA 555-512-4926 (A/N ATMA) berhasil disalin! Nominal: IDR 99.000 / siswa / mapel',
      isError: false
    });
    this.showToast('Nomor Rekening BCA 555-512-4926 (A/N ATMA) berhasil disalin! Nominal: IDR 99.000 / siswa / mapel', false);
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
  readonly isLoggingInAdmin = signal<boolean>(false);
  private adminLoginRetryTimer: ReturnType<typeof setTimeout> | null = null;

  handleAdminLogin(attempt = 0) {
    if (this.adminLoginForm.invalid) {
      this.portalAlert.set({ text: 'Masukkan Username dan Password Admin!', isError: true });
      return;
    }
    if (attempt === 0 && this.isLoggingInAdmin()) {
      return;
    }
    if (this.adminLoginRetryTimer) {
      clearTimeout(this.adminLoginRetryTimer);
      this.adminLoginRetryTimer = null;
    }
    this.isLoggingInAdmin.set(true);

    const { username, password } = this.adminLoginForm.value;
    this.cbtService.verifyAdminLogin({ username: username || '', password: password || '' }).subscribe({
      next: res => {
        this.isLoggingInAdmin.set(false);
        if (res.status === 'success') {
          if (res.adminToken) {
            this.cbtService.setAdminSessionToken(res.adminToken);
          }
          this.activeScreen.set('ADMIN');
          this.activeAdminTab.set('REKAP');
          this.loadAdminData();
        } else {
          this.portalAlert.set({ text: res.message, isError: true });
        }
      },
      error: err => {
        const status = Number(err?.status || 0);
        const isTransientGateway = status === 0 || status === 502 || status === 503 || status === 504;
        const retryDelaysMs = [2000, 3000, 4000, 5000, 6000, 8000];
        if (
          isTransientGateway &&
          attempt < retryDelaysMs.length &&
          this.activeScreen() === 'PORTAL' &&
          this.activePortalRole() === 'ADMIN'
        ) {
          const delayMs = retryDelaysMs[attempt];
          this.portalAlert.set({
            text: `Server sedang bangun / menyiapkan layanan (HTTP ${status || 'menghubungkan'}). Mencoba login otomatis ${attempt + 1}/${retryDelaysMs.length}...`,
            isError: false,
          });
          this.adminLoginRetryTimer = setTimeout(() => {
            this.adminLoginRetryTimer = null;
            this.handleAdminLogin(attempt + 1);
          }, delayMs);
          return;
        }
        this.isLoggingInAdmin.set(false);
        const msg = isTransientGateway
          ? 'Server sedang restart atau sibuk (HTTP ' + (status || 'koneksi terputus') + '). Silakan tunggu beberapa detik lalu coba login lagi.'
          : (err?.error?.message || err?.message || 'Terjadi gangguan koneksi ke server.');
        this.portalAlert.set({ text: 'Gagal login admin: ' + msg, isError: true });
      }
    });
  }

  private beginAdminMutation(): number {
    this.adminSyncEpoch += 1;
    this.pendingAdminMutations += 1;
    return this.adminSyncEpoch;
  }

  private endAdminMutation(reloadAfter = true) {
    this.pendingAdminMutations = Math.max(0, this.pendingAdminMutations - 1);
    if (reloadAfter && this.pendingAdminMutations === 0) {
      this.loadAdminData();
    }
  }

  private reconcileAdminSelectionsAndModals(students: Student[]) {
    const validIds = new Set(students.map(s => s.idSiswa).filter(Boolean));
    const validTokens = new Set(students.map(s => String(s.tokenAkses || '').toUpperCase()).filter(Boolean));
    const validRows = new Set(students.map(s => Number(s.rowIndex || 0)).filter(r => r > 0));
    this.selectedStudentIds.update(ids => ids.filter(id => validIds.has(id)));
    this.selectedStudentTokens.update(toks => toks.filter(t => validTokens.has(String(t || '').toUpperCase())));
    this.selectedStudentRows.update(rows => rows.filter(r => validRows.has(Number(r))));

    const findUpdated = (target: Student | null) =>
      target
        ? students.find(
            s =>
              (target.idSiswa && s.idSiswa === target.idSiswa) ||
              (target.tokenAkses &&
                target.tokenAkses !== '-' &&
                s.tokenAkses.toUpperCase() === target.tokenAkses.toUpperCase())
          ) || null
        : null;

    if (this.selectedStudentDetail()) {
      const refreshedDetail = findUpdated(this.selectedStudentDetail());
      if (refreshedDetail) {
        this.selectedStudentDetail.set(refreshedDetail);
      } else {
        this.selectedStudentDetail.set(null);
        this.showStudentDetailModal.set(false);
      }
    }

    const refreshedPrevCert = findUpdated(this.previewCertStudent());
    if (refreshedPrevCert) this.previewCertStudent.set(refreshedPrevCert);

    const refreshedActCert = findUpdated(this.activeCertStudent());
    if (refreshedActCert) this.activeCertStudent.set(refreshedActCert);
  }

  loadAdminData() {
    const epochAtStart = this.adminSyncEpoch;
    this.cbtService.getAdminData().subscribe({
      next: data => {
        if (epochAtStart !== this.adminSyncEpoch || this.pendingAdminMutations > 0) return;
        if (data.status === 'success') {
          const students: Student[] = data.students || [];
          this.adminResults.set(data.results || []);
          this.adminStudents.set(students);
          this.adminQuestions.set(data.questions || []);
          this.adminClosingBonuses.set(Array.isArray(data.closingBonuses) ? data.closingBonuses : []);
          this.systemConfig.set(data.config || this.systemConfig());
          this.populateAdminForms(data.config);
          this.reconcileAdminSelectionsAndModals(students);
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
          if (res.sync.puspresnas) {
            const puspAppUrl = String(res.sync.puspresnas.appUrl || '').trim();
            this.puspresnasAppUrl.set(puspAppUrl);
            this.puspresnasQuickUrlControl.setValue(puspAppUrl);
            this.puspresnasSyncForm.patchValue({
              enabled: res.sync.puspresnas.enabled !== false,
              autoSync: res.sync.puspresnas.autoSync !== false,
              allowFullReadAccess: res.sync.puspresnas.allowFullReadAccess !== false,
              appUrl: puspAppUrl,
              webhookUrl: res.sync.puspresnas.webhookUrl || '',
              exportUrl: res.sync.puspresnas.exportUrl || ''
            });
          }
        }
      },
      error: err => console.error('Error fetching external sync status:', err)
    });
  }

  // Poin 15: Background auto-sync tanpa reload penuh atau mengganggu input form yang sedang aktif
  silentAdminSync() {
    if (this.pendingAdminMutations > 0) return;
    const epochAtStart = this.adminSyncEpoch;
    this.cbtService.getAdminData().subscribe({
      next: data => {
        if (this.pendingAdminMutations > 0 || epochAtStart !== this.adminSyncEpoch) return;
        if (data.status === 'success') {
          const students: Student[] = data.students || [];
          this.adminResults.set(data.results || []);
          this.adminStudents.set(students);
          this.adminQuestions.set(data.questions || []);
          this.adminClosingBonuses.set(Array.isArray(data.closingBonuses) ? data.closingBonuses : []);
          this.reconcileAdminSelectionsAndModals(students);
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
    this.cbtService.getPublicWinners().subscribe({
      next: d => {
        if (d && d.status === 'success' && Array.isArray(d.winners)) {
          this.publicWinners.set(d.winners);
        }
      },
      error: () => {
        this.publicWinners.set([]);
      }
    });
    this.showPublicWinnersModal.set(true);
  }

  closePublicWinnersModal() {
    this.showPublicWinnersModal.set(false);
  }

  // Modal Panduan Pengguna Lengkap (User Guide Visual + Preview Layar)
  openUserGuideModal(initialIndex = 0) {
    const safeIdx = Math.max(0, Math.min(initialIndex, this.userGuideSections.length - 1));
    this.activeUserGuideIndex.set(safeIdx);
    this.zoomedGuideScreenshot.set(null);
    this.showUserGuideModal.set(true);
  }

  closeUserGuideModal() {
    this.zoomedGuideScreenshot.set(null);
    this.showUserGuideModal.set(false);
  }

  selectUserGuideChapter(index: number) {
    if (index >= 0 && index < this.userGuideSections.length) {
      this.activeUserGuideIndex.set(index);
      this.zoomedGuideScreenshot.set(null);
    }
  }

  prevUserGuideChapter() {
    const cur = this.activeUserGuideIndex();
    if (cur > 0) {
      this.activeUserGuideIndex.set(cur - 1);
      this.zoomedGuideScreenshot.set(null);
    }
  }

  nextUserGuideChapter() {
    const cur = this.activeUserGuideIndex();
    if (cur < this.userGuideSections.length - 1) {
      this.activeUserGuideIndex.set(cur + 1);
      this.zoomedGuideScreenshot.set(null);
    }
  }

  openGuideScreenshotZoom(src: string, caption: string) {
    this.zoomedGuideScreenshot.set({ src, caption });
  }

  closeGuideScreenshotZoom() {
    this.zoomedGuideScreenshot.set(null);
  }

  // Poin 17: Backup & Restore Data
  openBackupModal() {
    this.backupStatusBanner.set(null);
    this.showBackupModal.set(true);
  }

  closeBackupModal() {
    this.showBackupModal.set(false);
    this.flushPendingSyncRefresh();
  }

  downloadFullBackupJson() {
    if (this.isExportingBackup()) return;
    this.isExportingBackup.set(true);
    this.backupStatusBanner.set(null);

    this.cbtService.exportFullBackup().subscribe({
      next: res => {
        this.isExportingBackup.set(false);
        if (res?.status !== 'success') {
          const msg = 'Gagal export backup: ' + (res?.message || 'Respons server tidak valid.');
          this.backupStatusBanner.set({ type: 'error', message: msg });
          this.showToast(msg, true);
          return;
        }

        let backupPayload: Record<string, any> | null = null;
        if (res.backup && typeof res.backup === 'object' && !Array.isArray(res.backup)) {
          backupPayload = res.backup;
        } else if (
          Array.isArray(res.students) ||
          Array.isArray(res.questions) ||
          Array.isArray(res.results) ||
          (res.config && typeof res.config === 'object')
        ) {
          const { status: _omitStatus, backup: _omitBackup, ...topLevelPayload } = res;
          backupPayload = topLevelPayload;
        }

        if (!backupPayload) {
          const msg = 'Gagal export backup: Data cadangan kosong dari server.';
          this.backupStatusBanner.set({ type: 'error', message: msg });
          this.showToast(msg, true);
          return;
        }

        const str = JSON.stringify(backupPayload, null, 2);
        if (!str || str === 'undefined' || str.length < 20) {
          const msg = 'Gagal membuat file JSON backup karena hasil serialisasi tidak valid.';
          this.backupStatusBanner.set({ type: 'error', message: msg });
          this.showToast(msg, true);
          return;
        }

        const blob = new Blob([str], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `CBT_OSN_Full_Backup_${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2500);

        const stuCount = Array.isArray(backupPayload['students']) ? backupPayload['students'].length : 0;
        const resCount = Array.isArray(backupPayload['results']) ? backupPayload['results'].length : 0;
        const qCount = Array.isArray(backupPayload['questions']) ? backupPayload['questions'].length : 0;
        const kbSize = (blob.size / 1024).toFixed(1);
        const okMsg = `Full Backup JSON berhasil diunduh (${stuCount} peserta, ${resCount} hasil ujian, ${qCount} soal · ${kbSize} KB).`;
        this.backupStatusBanner.set({ type: 'success', message: okMsg });
        this.showToast(okMsg, false);
      },
      error: err => {
        this.isExportingBackup.set(false);
        const msg = 'Error backup: ' + (err?.error?.message || err?.message || 'Koneksi ke server gagal.');
        this.backupStatusBanner.set({ type: 'error', message: msg });
        this.showToast(msg, true);
      }
    });
  }

  async downloadFullBackupExcel() {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();

    // Sheet Peserta
    const stuAoa = [
      [
        'ID Siswa',
        'Tgl Daftar',
        'Nama Anak',
        'NISN',
        'Nama Wali',
        'No WA',
        'Sekolah',
        'Kota',
        'Alamat',
        'Kategori',
        'Mapel',
        'Token',
        'Kuota Per Mapel',
        'Tiket Final Per Mapel',
        'Status Tiket Final',
      ],
      ...this.adminStudents().map(s => [
        s.idSiswa,
        s.timestampDaftar,
        s.namaAnak,
        s.nisn || '-',
        s.namaWali,
        s.noWa,
        s.namaSekolah,
        s.kota,
        s.alamat,
        s.kategoriKelas,
        s.pilihanMapel,
        s.tokenAkses,
        this.getStudentQuotaEntries(s)
          .map(e => `${e.mapel}: ${e.used}/${Number(this.systemConfig().BATAS_KUOTA_UJIAN) || 2}x`)
          .join(' | '),
        this.getStudentSubjects(s)
          .map(m => `${m}: ${this.getStudentFinalTicketStatusForMapel(s, m)}`)
          .join(' | '),
        s.statusTiketFinal,
      ]),
    ];
    const wsStu = XLSX.utils.aoa_to_sheet(stuAoa);
    XLSX.utils.book_append_sheet(wb, wsStu, 'Database_Peserta');

    // Sheet Hasil Ujian
    const resAoa = [
      ['ID Hasil', 'Tgl Ujian', 'Nama Peserta', 'NISN', 'Sekolah', 'Kategori', 'Mapel', 'Babak', 'Nilai', 'Benar', 'Salah', 'Waktu (d)', 'Status Tiket Final', 'Token'],
      ...this.adminResults().map(r => [
        r.idHasil,
        r.timestamp,
        r.namaAnak,
        r.nisn || '-',
        r.namaSekolah,
        r.kategoriKelas,
        r.mataPelajaran,
        r.jenisUjian,
        r.nilaiAkhir,
        r.totalBenar,
        r.totalSalah,
        r.waktuDetik,
        r.statusTiketFinal || 'TERKUNCI',
        r.tokenAkses,
      ]),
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
    const okMsg = 'Full Backup Excel (.XLSX) berhasil diunduh!';
    this.backupStatusBanner.set({ type: 'success', message: okMsg });
    this.showToast(okMsg, false);
  }

  handleRestoreBackupFile(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files || !input.files[0]) return;
    const file = input.files[0];
    this.backupStatusBanner.set(null);

    const reader = new FileReader();
    reader.onload = e => {
      input.value = '';
      const text = String(e.target?.result ?? '').replace(/^\uFEFF/, '');
      const validated = parseAndValidateBackupPayload(text);

      if (!validated.ok) {
        this.backupStatusBanner.set({ type: 'error', message: validated.message });
        this.showToast(validated.message, true);
        return;
      }

      const { summary, normalized } = validated;
      const formattedTimestamp =
        summary.timestamp && summary.timestamp !== '-'
          ? formatWaktuDaftar(summary.timestamp)
          : '-';

      this.deleteConfirmModal.set({
        title: 'Pulihkan / Restore Database',
        subtitle: `Konfirmasi pemulihan database dari file "${file.name}"`,
        badge: 'RESTORE DATABASE',
        itemDetails: [
          { label: 'Nama File', value: `${file.name} (${(file.size / 1024).toFixed(1)} KB)` },
          { label: 'Tanggal & Versi Backup', value: `${formattedTimestamp} · v${summary.version}` },
          {
            label: 'Data Peserta',
            value: summary.hasStudents ? `${summary.totalStudents} peserta terdaftar` : 'Tidak diubah (tidak ada di file)',
          },
          {
            label: 'Data Hasil Ujian',
            value: summary.hasResults ? `${summary.totalResults} data nilai` : 'Tidak diubah (tidak ada di file)',
          },
          {
            label: 'Bank Soal CBT',
            value:
              summary.hasQuestions && summary.totalQuestions > 0
                ? `${summary.totalQuestions} butir soal`
                : 'Tetap menggunakan bank soal aktif saat ini',
          },
        ],
        warningNote:
          'PERHATIAN: Pemulihan akan menggantikan data saat ini dengan isi file backup. Sistem otomatis memvalidasi dan menyiapkan rollback aman jika proses gagal.',
        confirmButtonText: 'Ya, Pulihkan Database Sekarang',
        onConfirm: () => {
          this.deleteConfirmModal.set(null);
          this.isRestoringBackup.set(true);
          this.cbtService.restoreFullBackup(normalized).subscribe({
            next: res => {
              this.isRestoringBackup.set(false);
              if (res?.status === 'success') {
                const msg = res.message || 'Restore database berhasil dilakukan!';
                this.backupStatusBanner.set({ type: 'success', message: msg });
                this.showToast(msg, false);
                this.loadAdminData();
                this.refreshPublicWinnersSilent();
                this.broadcastSyncEvent('restore_backup');
              } else {
                const msg = 'Gagal restore: ' + (res?.message || 'Terjadi kesalahan saat memulihkan data.');
                this.backupStatusBanner.set({ type: 'error', message: msg });
                this.showToast(msg, true);
              }
            },
            error: err => {
              this.isRestoringBackup.set(false);
              const msg =
                'Gagal restore: ' +
                (err?.error?.message || err?.message || 'Koneksi ke server gagal.');
              this.backupStatusBanner.set({ type: 'error', message: msg });
              this.showToast(msg, true);
            }
          });
        }
      });
    };
    reader.onerror = () => {
      input.value = '';
      const msg = 'Gagal membaca file backup dari perangkat Anda.';
      this.backupStatusBanner.set({ type: 'error', message: msg });
      this.showToast(msg, true);
    };
    reader.readAsText(file);
  }

  triggerPurgeParticipantsAndCache() {
    if (this.isPurgingParticipants() || this.isRestoringBackup()) return;
    this.deleteConfirmModal.set({
      title: 'Hapus Semua Peserta & Cache',
      subtitle: 'Tindakan ini akan membersihkan cache, data peserta, dan hasil ujian secara permanen.',
      badge: 'HAPUS PESERTA & CACHE',
      itemDetails: [
        { label: 'Peserta Terdaftar', value: `${this.adminStudents().length} peserta akan dihapus` },
        { label: 'Hasil Pengerjaan Ujian', value: `${this.adminResults().length} data nilai akan dihapus` },
        { label: 'Cache Sistem', value: 'Seluruh cache aplikasi & preview akan dikosongkan' },
        { label: 'Bank Soal CBT', value: `${this.adminQuestions().length} butir soal TETAP AMAN (tidak dihapus)` },
      ],
      warningNote:
        'PERHATIAN: Setelah dihapus, data peserta dan hasil ujian menjadi kosong sampai ada pendaftaran baru atau pemulihan dari file backup.',
      confirmButtonText: 'Ya, Hapus Peserta & Cache',
      onConfirm: () => {
        this.deleteConfirmModal.set(null);
        this.isPurgingParticipants.set(true);
        this.backupStatusBanner.set(null);
        this.cbtService.purgeParticipantsAndCache().subscribe({
          next: res => {
            this.isPurgingParticipants.set(false);
            if (res?.status === 'success') {
              const msg =
                res.message ||
                'Seluruh cache, data peserta, dan hasil ujian berhasil dihapus. Bank soal tetap aman.';
              this.adminStudents.set([]);
              this.adminResults.set([]);
              this.publicWinners.set([]);
              this.selectedStudentIds.set([]);
              this.selectedStudentTokens.set([]);
              this.selectedStudentRows.set([]);
              this.backupStatusBanner.set({ type: 'success', message: msg });
              this.showToast(msg, false);
              this.loadAdminData();
              this.broadcastSyncEvent('purge_participants');
            } else {
              const msg = res?.message || 'Gagal menghapus data peserta dan cache.';
              this.backupStatusBanner.set({ type: 'error', message: msg });
              this.showToast(msg, true);
            }
          },
          error: err => {
            this.isPurgingParticipants.set(false);
            const msg =
              'Gagal menghapus: ' +
              (err?.error?.message || err?.message || 'Koneksi ke server gagal.');
            this.backupStatusBanner.set({ type: 'error', message: msg });
            this.showToast(msg, true);
          }
        });
      }
    });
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
      autoLolosBawahStandar: String(cfg.AUTO_LOLOS_BAWAH_STANDAR ?? 'TRUE').trim().toUpperCase() !== 'FALSE',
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
    if (this.activeScreen() === 'ADMIN') {
      this.silentAdminSync();
    }
  }

  setRekapSegment(seg: RekapSegment) {
    this.rekapSegment.set(seg);
  }

  showToast(text: string, isError = false) {
    this.adminToast.set({ text, isError });
    setTimeout(() => this.adminToast.set(null), 5000);
  }

  logoutAdmin() {
    this.cbtService.logoutAdmin().subscribe({
      next: () => {
        this.cbtService.clearAdminSessionToken();
        this.activeScreen.set('PORTAL');
        this.switchLoginRole('SISWA');
      },
      error: () => {
        this.cbtService.clearAdminSessionToken();
        this.activeScreen.set('PORTAL');
        this.switchLoginRole('SISWA');
      }
    });
  }

  // -------------------------------------------------------------
  // Sub-Tab 1: Edit Result Modal
  // -------------------------------------------------------------
  openEditResult(r: ExamResult) {
    const s = Math.max(0, Math.round(Number(r.waktuDetik) || 0));
    const linkedStudent = this.adminStudents().find(
      st => String(st.tokenAkses || '').trim().toUpperCase() === String(r.tokenAkses || '').trim().toUpperCase()
    );
    const resolvedFinalStatus = this.getResultFinalTicketStatus(r);
    const resolvedAward = String(
      linkedStudent?.predikatJuaraAdmin || r.predikatJuaraAdmin || r.predikatJuara || ''
    ).trim();
    const cleanKategori = String(r.kategoriKelas || 'KATEGORI B (SD/MI)').trim();
    const cleanMapel = String(r.mataPelajaran || 'Matematika').trim();
    const cleanBabak = String(r.jenisUjian || 'Babak Penyisihan').trim();

    this.editResultExtraKategori.set(
      this.editResultKategoriOptions.includes(cleanKategori) ? '' : cleanKategori
    );
    this.editResultExtraMapel.set(
      this.editResultMapelOptions.includes(cleanMapel) ? '' : cleanMapel
    );
    this.editResultError.set('');
    this.editResultSaving.set(false);

    this.editResultForm.reset({
      rowIndex: Number(r.rowIndex) || 0,
      idHasil: r.idHasil || '',
      tokenAkses: r.tokenAkses || '',
      namaAnak: r.namaAnak || '',
      namaSekolah: r.namaSekolah || '',
      kota: r.kota || '',
      kategoriKelas: cleanKategori,
      jenisUjian: cleanBabak,
      mataPelajaran: cleanMapel,
      nilaiAkhir: Number(r.nilaiAkhir) || 0,
      totalBenar: Number(r.totalBenar) || 0,
      totalSalah: Number(r.totalSalah) || 0,
      waktuMenit: Math.floor(s / 60),
      waktuDetik: s % 60,
      pelanggaranTab: Math.max(0, Number(r.pelanggaranTab) || 0),
      predikatJuaraAdmin: resolvedAward,
      statusTiketFinal: resolvedFinalStatus === 'AKTIF_LUNAS' ? 'AKTIF_LUNAS' : 'TERKUNCI',
    });
    this.showEditResultModal.set(true);
  }

  closeEditResultModal() {
    if (this.editResultSaving()) return;
    this.editResultError.set('');
    this.showEditResultModal.set(false);
    this.flushPendingSyncRefresh();
  }

  onEditBenarInput(val: string | number) {
    const KUOTA_SOAL = 20;
    const raw = Number(val);
    if (!Number.isFinite(raw)) return;
    const num = Math.min(Math.max(Math.round(raw), 0), KUOTA_SOAL);
    const salah = KUOTA_SOAL - num;
    const skor = Math.round((num / KUOTA_SOAL) * 100);
    this.editResultForm.patchValue({
      totalBenar: num,
      totalSalah: salah,
      nilaiAkhir: skor
    });
  }

  saveEditResult() {
    if (this.editResultSaving()) return;
    this.editResultForm.markAllAsTouched();
    const v = this.editResultForm.value;

    const namaAnak = String(v.namaAnak || '').trim();
    const namaSekolah = String(v.namaSekolah || '').trim();
    const kota = String(v.kota || '').trim() || 'INDONESIA';
    const kategoriKelas = String(v.kategoriKelas || '').trim();
    const jenisUjian = String(v.jenisUjian || '').trim();
    const mataPelajaran = String(v.mataPelajaran || '').trim();
    const nilaiAkhir = Number(v.nilaiAkhir);
    const totalBenar = Number(v.totalBenar);
    const totalSalah = Number(v.totalSalah);
    const waktuMenit = Number(v.waktuMenit);
    const waktuDetikPart = Number(v.waktuDetik);
    const pelanggaranTab = Number(v.pelanggaranTab);
    const predikatJuaraAdmin = String(v.predikatJuaraAdmin ?? '').trim();
    const statusTiketFinal = v.statusTiketFinal === 'AKTIF_LUNAS' ? 'AKTIF_LUNAS' : 'TERKUNCI';

    if (!namaAnak) {
      this.editResultError.set('Nama peserta wajib diisi.');
      return;
    }
    if (!namaSekolah) {
      this.editResultError.set('Asal sekolah wajib diisi.');
      return;
    }
    if (!kategoriKelas || !jenisUjian || !mataPelajaran) {
      this.editResultError.set('Kategori kelas, babak ujian, dan mata pelajaran wajib dipilih.');
      return;
    }
    if (!Number.isFinite(nilaiAkhir) || nilaiAkhir < 0 || nilaiAkhir > 100) {
      this.editResultError.set('Nilai akhir harus berada di rentang 0 sampai 100.');
      return;
    }
    if (!Number.isFinite(totalBenar) || totalBenar < 0 || totalBenar > 20) {
      this.editResultError.set('Total benar harus berada di rentang 0 sampai 20.');
      return;
    }
    if (!Number.isFinite(totalSalah) || totalSalah < 0 || totalSalah > 20) {
      this.editResultError.set('Total salah harus berada di rentang 0 sampai 20.');
      return;
    }
    if (!Number.isFinite(waktuMenit) || waktuMenit < 0 || !Number.isFinite(waktuDetikPart) || waktuDetikPart < 0 || waktuDetikPart > 59) {
      this.editResultError.set('Durasi waktu tidak valid (menit >= 0, detik 0 - 59).');
      return;
    }
    if (!Number.isFinite(pelanggaranTab) || pelanggaranTab < 0) {
      this.editResultError.set('Jumlah pelanggaran tab tidak boleh negatif.');
      return;
    }

    const totalDetik = Math.round(waktuMenit) * 60 + Math.round(waktuDetikPart);
    const targetRowIndex = Number(v.rowIndex) || 0;
    const targetIdHasil = String(v.idHasil || '').trim();

    const payload: EditableResultPayload = {
      rowIndex: targetRowIndex,
      idHasil: targetIdHasil,
      namaAnak,
      namaSekolah,
      kota,
      kategoriKelas,
      jenisUjian,
      mataPelajaran,
      nilaiAkhir: Math.round(nilaiAkhir),
      totalBenar: Math.round(totalBenar),
      totalSalah: Math.round(totalSalah),
      waktuDetik: totalDetik,
      pelanggaranTab: Math.round(pelanggaranTab),
      predikatJuaraAdmin,
      statusTiketFinal,
    };

    this.editResultError.set('');
    this.editResultSaving.set(true);
    this.beginAdminMutation();

    this.cbtService.updateSingleResult(payload).subscribe({
      next: res => {
        this.editResultSaving.set(false);
        if (res.status === 'success') {
          const updatedRow: ExamResult | undefined = res.result || res.updated;
          if (updatedRow) {
            this.adminResults.update(list =>
              list.map(item => {
                const isMatch = targetIdHasil
                  ? item.idHasil === targetIdHasil
                  : targetRowIndex > 0 && item.rowIndex === targetRowIndex;
                return isMatch ? { ...item, ...updatedRow } : item;
              })
            );
          }
          if (res.student) {
            const updatedStudent: Student = res.student;
            this.adminStudents.update(list =>
              list.map(st =>
                st.idSiswa === updatedStudent.idSiswa ||
                String(st.tokenAkses || '').toUpperCase() === String(updatedStudent.tokenAkses || '').toUpperCase()
                  ? { ...st, ...updatedStudent }
                  : st
              )
            );
          }
          this.showToast(res.message || 'Data rekapitulasi hasil ujian berhasil diperbarui!', false);
          this.showEditResultModal.set(false);
        } else {
          const msg = res.message || 'Gagal menyimpan perubahan data rekapitulasi.';
          this.editResultError.set(msg);
          this.showToast(msg, true);
        }
        this.endAdminMutation(true);
      },
      error: err => {
        this.editResultSaving.set(false);
        const msg = err.error?.message || err.message || 'Terjadi kesalahan saat menyimpan ke server.';
        this.editResultError.set(msg);
        this.showToast('Gagal update ke server: ' + msg, true);
        this.endAdminMutation(true);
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

    this.beginAdminMutation();
    this.cbtService.deleteResult(r.idHasil, r.tokenAkses, r.rowIndex).subscribe({
      next: res => {
        this.showToast(res.message || 'Hasil ujian berhasil dihapus!', res.status !== 'success');
        this.endAdminMutation(true);
      },
      error: err => {
        this.showToast('Gagal menghapus hasil: ' + (err.error?.message || err.message), true);
        this.endAdminMutation(true);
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

    this.beginAdminMutation();
    this.cbtService.deleteResultsBulk(ids).subscribe({
      next: res => {
        this.showToast(res.message || `${ids.length} hasil ujian berhasil dihapus!`, res.status !== 'success');
        this.endAdminMutation(true);
      },
      error: err => {
        this.showToast('Gagal menghapus massal: ' + (err.error?.message || err.message), true);
        this.endAdminMutation(true);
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

    this.beginAdminMutation();
    this.cbtService.deleteResultsBulk(ids).subscribe({
      next: res => {
        this.showToast(res.message || 'Seluruh data hasil ujian berhasil dikosongkan.', res.status !== 'success');
        this.endAdminMutation(true);
      },
      error: err => {
        this.showToast('Gagal mengosongkan hasil ujian: ' + (err.error?.message || err.message), true);
        this.endAdminMutation(true);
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

  private getResultWaContext(r: ExamResult) {
    const tokenUpper = String(r.tokenAkses || '').trim().toUpperCase();
    const stu = tokenUpper
      ? this.adminStudents().find(s => String(s.tokenAkses || '').trim().toUpperCase() === tokenUpper)
      : undefined;
    const portalUrl = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
    const cfg = this.systemConfig();
    return {
      student: stu || null,
      phone: resolveResultWaPhone(r, stu || null),
      options: {
        formattedTimestamp: this.formatTimestamp(r.timestamp),
        formattedDuration: this.formatSeconds(r.waktuDetik),
        finalTicketStatus: this.getResultFinalTicketStatus(r),
        rekeningPembayaran: cfg.REKENING_PEMBAYARAN || 'BCA 555-512-4926 A/N ATMA',
        portalUrl,
        waGroupUrl: OFFICIAL_WA_GROUP_URL,
        waChannelUrl: OFFICIAL_WA_CHANNEL_URL,
      },
    };
  }

  private openResultWhatsApp(r: ExamResult, phone: string, message: string) {
    if (!phone) {
      this.showToast(`Nomor WhatsApp untuk peserta ${r.namaAnak} belum tersedia atau tidak valid.`, true);
      return;
    }
    const url = buildWhatsAppSendUrl(phone, message);
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  sendResultScoreConfirmationWA(r: ExamResult) {
    const ctx = this.getResultWaContext(r);
    const msg = buildResultScoreConfirmationMessage(r, ctx.student, ctx.options);
    this.openResultWhatsApp(r, ctx.phone, msg);
  }

  sendResultFollowUpWA(r: ExamResult, type: ResultFollowUpType) {
    const ctx = this.getResultWaContext(r);
    const msg = buildResultFollowUpMessage(r, ctx.student, type, ctx.options);
    this.openResultWhatsApp(r, ctx.phone, msg);
  }

  // -------------------------------------------------------------
  // Sub-Tab 2: Peserta & Final Ticket Management
  // -------------------------------------------------------------
  isStudentSelected(s: Student): boolean {
    const ids = this.selectedStudentIds();
    const tokens = this.selectedStudentTokens();
    const rows = this.selectedStudentRows();
    const tokenUpper = String(s.tokenAkses || '').trim().toUpperCase();
    return (
      (Boolean(s.idSiswa) && ids.includes(s.idSiswa)) ||
      (Boolean(tokenUpper) && tokens.some(t => String(t || '').trim().toUpperCase() === tokenUpper)) ||
      (s.rowIndex !== undefined && s.rowIndex > 0 && rows.includes(s.rowIndex))
    );
  }

  getSelectedStudentsList(): Student[] {
    return this.adminStudents().filter(s => this.isStudentSelected(s));
  }

  getSelectedStudentsCount(): number {
    return this.getSelectedStudentsList().length;
  }

  isAllStudentsSelected(): boolean {
    const list = this.filteredStudentsList();
    if (!list.length) return false;
    return list.every(s => this.isStudentSelected(s));
  }

  toggleSelectAllStudents(checked: boolean) {
    if (checked) {
      const list = this.filteredStudentsList();
      this.selectedStudentIds.set(list.map(s => s.idSiswa).filter(Boolean));
      this.selectedStudentTokens.set(list.map(s => s.tokenAkses).filter(Boolean));
      this.selectedStudentRows.set(list.map(s => s.rowIndex || 0).filter(r => r > 0));
    } else {
      this.selectedStudentIds.set([]);
      this.selectedStudentTokens.set([]);
      this.selectedStudentRows.set([]);
    }
  }

  toggleSingleStudentSelect(s: Student, checked: boolean) {
    const curIds = [...this.selectedStudentIds()];
    const curTokens = [...this.selectedStudentTokens()];
    const curRows = [...this.selectedStudentRows()];
    const id = s.idSiswa;
    const token = s.tokenAkses;
    const rIdx = s.rowIndex || 0;

    if (checked) {
      if (id && !curIds.includes(id)) curIds.push(id);
      if (token && !curTokens.includes(token)) curTokens.push(token);
      if (rIdx > 0 && !curRows.includes(rIdx)) curRows.push(rIdx);
    } else {
      if (id) {
        const idxI = curIds.indexOf(id);
        if (idxI >= 0) curIds.splice(idxI, 1);
      }
      if (token) {
        const idxT = curTokens.findIndex(t => t.toUpperCase() === token.toUpperCase());
        if (idxT >= 0) curTokens.splice(idxT, 1);
      }
      if (rIdx > 0) {
        const idxR = curRows.indexOf(rIdx);
        if (idxR >= 0) curRows.splice(idxR, 1);
      }
    }
    this.selectedStudentIds.set(curIds);
    this.selectedStudentTokens.set(curTokens);
    this.selectedStudentRows.set(curRows);
  }

  getResultFinalTicketStatus(r: ExamResult): 'AKTIF_LUNAS' | 'TERKUNCI' {
    const rToken = String(r.tokenAkses || '').trim().toUpperCase();
    const stu = this.adminStudents().find(
      s =>
        (rToken && rToken !== '-' && String(s.tokenAkses || '').trim().toUpperCase() === rToken) ||
        (s.namaAnak === r.namaAnak && (!r.noWa || s.noWa === r.noWa))
    );
    if (stu) return stu.statusTiketFinal === 'AKTIF_LUNAS' ? 'AKTIF_LUNAS' : 'TERKUNCI';
    return r.statusTiketFinal === 'AKTIF_LUNAS' ? 'AKTIF_LUNAS' : 'TERKUNCI';
  }

  private applyFinalStatusOptimistically(targets: Student[], newStatus: 'AKTIF_LUNAS' | 'TERKUNCI') {
    const targetIds = new Set(targets.map(s => s.idSiswa).filter(Boolean));
    const targetTokens = new Set(targets.map(s => String(s.tokenAkses || '').trim().toUpperCase()).filter(Boolean));

    const isMatchedStudent = (s: Student) =>
      (Boolean(s.idSiswa) && targetIds.has(s.idSiswa)) ||
      (Boolean(s.tokenAkses) && targetTokens.has(String(s.tokenAkses).trim().toUpperCase()));

    this.adminStudents.update(list =>
      list.map(s => (isMatchedStudent(s) ? { ...s, statusTiketFinal: newStatus } : s))
    );

    this.adminResults.update(list =>
      list.map(r => {
        const rt = String(r.tokenAkses || '').trim().toUpperCase();
        return rt && targetTokens.has(rt) ? { ...r, statusTiketFinal: newStatus } : r;
      })
    );

    const detail = this.selectedStudentDetail();
    if (detail && isMatchedStudent(detail)) {
      this.selectedStudentDetail.set({ ...detail, statusTiketFinal: newStatus });
    }
    const prevCert = this.previewCertStudent();
    if (prevCert && isMatchedStudent(prevCert)) {
      this.previewCertStudent.set({ ...prevCert, statusTiketFinal: newStatus });
    }
    const actCert = this.activeCertStudent();
    if (actCert && isMatchedStudent(actCert)) {
      this.activeCertStudent.set({ ...actCert, statusTiketFinal: newStatus });
    }
    const curStu = this.currentStudent();
    if (curStu && isMatchedStudent(curStu)) {
      this.currentStudent.set({ ...curStu, statusTiketFinal: newStatus });
    }
  }

  getStudentSubjects(student: Student | null | undefined): string[] {
    if (!student) return [];
    return parseStudentSubjects(student.pilihanMapel);
  }

  getStudentQuotaEntries(student: Student | null | undefined): { mapel: string; used: number; limit: number }[] {
    if (!student) return [];
    const limit = Math.max(1, Number(student.batasKuota) || Number(this.systemConfig().BATAS_KUOTA_UJIAN) || 2);
    const map = getQuotaMapForStudent(student);
    return Object.entries(map).map(([mapel, used]) => ({ mapel, used, limit }));
  }

  getStudentFinalTicketStatusForMapel(
    student: Student | null | undefined,
    mapel: string
  ): 'AKTIF_LUNAS' | 'TERKUNCI' {
    return getFinalTicketStatusForSubject(student, mapel);
  }

  getStudentPaidSubjects(student: Student | null | undefined): string[] {
    return getPaidFinalSubjects(student);
  }

  toggleStudentFinalForMapel(student: Student, mapel: string) {
    const currentStatus = getFinalTicketStatusForSubject(student, mapel);
    const nextStatus: 'AKTIF_LUNAS' | 'TERKUNCI' =
      currentStatus === 'AKTIF_LUNAS' ? 'TERKUNCI' : 'AKTIF_LUNAS';

    const updatedLocal = applyFinalTicketStatusForSubject(student, nextStatus, mapel);
    this.adminStudents.update((list) =>
      list.map((s) =>
        s.idSiswa === student.idSiswa || s.tokenAkses === student.tokenAkses ? updatedLocal : s
      )
    );
    const detail = this.selectedStudentDetail();
    if (detail && (detail.idSiswa === student.idSiswa || detail.tokenAkses === student.tokenAkses)) {
      this.selectedStudentDetail.set(updatedLocal);
    }

    this.beginAdminMutation();
    this.cbtService
      .toggleStudentFinalTicket({
        idSiswa: student.idSiswa,
        tokenAkses: student.tokenAkses,
        rowIndex: student.rowIndex,
        status: nextStatus,
        mataPelajaran: mapel,
      })
      .subscribe({
        next: (res) => {
          this.showToast(res.message, res.status !== 'success');
          if (res.status === 'success' && res.student) {
            this.adminStudents.update((list) =>
              list.map((s) =>
                s.idSiswa === res.student.idSiswa || s.tokenAkses === res.student.tokenAkses
                  ? res.student
                  : s
              )
            );
            const det = this.selectedStudentDetail();
            if (det && (det.idSiswa === res.student.idSiswa || det.tokenAkses === res.student.tokenAkses)) {
              this.selectedStudentDetail.set(res.student);
            }
          }
          this.endAdminMutation(true);
        },
        error: (err) => {
          this.showToast('Gagal mengubah tiket per mapel: ' + (err.error?.message || err.message), true);
          this.endAdminMutation(true);
        },
      });
  }

  toggleStudentFinalIndividual(target: Student | number, explicitStatus?: 'AKTIF_LUNAS' | 'TERKUNCI') {
    const stuObj =
      typeof target === 'object' && target !== null
        ? target
        : this.adminStudents().find(s => s.rowIndex === Number(target));

    if (!stuObj && (typeof target !== 'number' || target <= 0)) {
      this.showToast('Data peserta tidak ditemukan untuk diubah statusnya.', true);
      return;
    }

    const nextStatus: 'AKTIF_LUNAS' | 'TERKUNCI' = explicitStatus
      ? explicitStatus
      : stuObj?.statusTiketFinal === 'AKTIF_LUNAS'
        ? 'TERKUNCI'
        : 'AKTIF_LUNAS';

    if (stuObj) {
      this.applyFinalStatusOptimistically([stuObj], nextStatus);
    }

    const payload = stuObj
      ? {
          idSiswa: stuObj.idSiswa,
          tokenAkses: stuObj.tokenAkses,
          rowIndex: stuObj.rowIndex,
          status: explicitStatus
        }
      : { rowIndex: target as number, status: explicitStatus };

    this.beginAdminMutation();
    this.cbtService.toggleStudentFinalTicket(payload).subscribe({
      next: res => {
        this.showToast(res.message, res.status !== 'success');
        if (res.status === 'success' && res.student && res.newStatus) {
          this.applyFinalStatusOptimistically([res.student], res.newStatus);
        }
        this.endAdminMutation(true);
      },
      error: err => {
        this.showToast('Gagal mengubah tiket: ' + (err.error?.message || err.message), true);
        this.endAdminMutation(true);
      }
    });
  }

  bulkUpdateFinalTickets(status: 'AKTIF_LUNAS' | 'TERKUNCI') {
    const targetStudents = this.getSelectedStudentsList();
    if (!targetStudents.length) {
      this.showToast('Pilih minimal satu peserta dengan mencentang kotak!', true);
      return;
    }

    this.isUpdatingFinalTickets.set(true);
    this.applyFinalStatusOptimistically(targetStudents, status);

    const targets = targetStudents.map(s => ({
      idSiswa: s.idSiswa,
      tokenAkses: s.tokenAkses,
      rowIndex: s.rowIndex
    }));
    const ids = targetStudents.map(s => s.idSiswa).filter(Boolean);
    const tokens = targetStudents.map(s => s.tokenAkses).filter(Boolean);

    this.beginAdminMutation();
    this.cbtService.bulkFinalTicket(targets, status, { ids, tokens, targets }).subscribe({
      next: res => {
        this.isUpdatingFinalTickets.set(false);
        this.showToast(res.message, res.status !== 'success');
        this.endAdminMutation(true);
      },
      error: err => {
        this.isUpdatingFinalTickets.set(false);
        this.showToast('Gagal bulk update: ' + (err.error?.message || err.message), true);
        this.endAdminMutation(true);
      }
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
        this.beginAdminMutation();
        this.cbtService.resetQuota('MASSAL').subscribe({
          next: res => {
            this.showToast(res.message, false);
            this.endAdminMutation(true);
          },
          error: err => {
            this.showToast('Gagal reset: ' + err.message, true);
            this.endAdminMutation(true);
          }
        });
      }
    });
  }

  resetSingleQuota(token: string) {
    this.beginAdminMutation();
    this.cbtService.resetQuota('INDIVIDU', token).subscribe({
      next: res => {
        this.showToast(res.message, false);
        this.endAdminMutation(true);
      },
      error: err => {
        this.showToast('Gagal reset: ' + err.message, true);
        this.endAdminMutation(true);
      }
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
    const targetTokenUpper = String(s.tokenAkses || '').trim().toUpperCase();
    const hasValidToken = Boolean(targetTokenUpper && targetTokenUpper !== '-');

    // Optimistic update (strictly match target student only)
    this.adminStudents.update(list =>
      list.filter(item => {
        if (s.idSiswa && item.idSiswa === s.idSiswa) return false;
        if (hasValidToken && String(item.tokenAkses || '').trim().toUpperCase() === targetTokenUpper) return false;
        return true;
      })
    );
    if (hasValidToken) {
      this.adminResults.update(list =>
        list.filter(r => String(r.tokenAkses || '').trim().toUpperCase() !== targetTokenUpper)
      );
    }
    this.selectedStudentIds.update(ids => ids.filter(id => id !== s.idSiswa));
    this.selectedStudentRows.update(rows => rows.filter(r => r !== s.rowIndex));
    this.selectedStudentTokens.update(toks =>
      toks.filter(t => String(t || '').trim().toUpperCase() !== targetTokenUpper)
    );
    if (
      this.selectedStudentDetail() &&
      ((s.idSiswa && this.selectedStudentDetail()?.idSiswa === s.idSiswa) ||
        (hasValidToken &&
          String(this.selectedStudentDetail()?.tokenAkses || '').trim().toUpperCase() === targetTokenUpper))
    ) {
      this.selectedStudentDetail.set(null);
      this.showStudentDetailModal.set(false);
    }

    this.beginAdminMutation();
    this.cbtService
      .deleteStudent(s.idSiswa, s.tokenAkses, s.rowIndex, {
        namaAnak: s.namaAnak,
        noWa: s.noWa,
      })
      .subscribe({
        next: res => {
          if (res.status === 'success') {
            if (Array.isArray(res.students)) {
              this.adminStudents.set(res.students);
              this.reconcileAdminSelectionsAndModals(res.students);
            }
            if (Array.isArray(res.results)) {
              this.adminResults.set(res.results);
            }
          }
          this.showToast(res.message || 'Peserta berhasil dihapus!', res.status !== 'success');
          this.endAdminMutation(true);
        },
        error: err => {
          this.showToast('Gagal menghapus peserta: ' + (err.error?.message || err.message), true);
          this.endAdminMutation(true);
        }
      });
  }

  bulkDeleteStudents() {
    const targetStudents = this.getSelectedStudentsList();
    if (!targetStudents.length) {
      this.showToast('Centang minimal satu peserta yang ingin dihapus!', true);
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
    const targetTokens = new Set(
      targetStudents
        .map(s => String(s.tokenAkses || '').trim().toUpperCase())
        .filter(t => t && t !== '-')
    );

    // Optimistic update
    this.adminStudents.update(list =>
      list.filter(s => {
        if (s.idSiswa && targetIds.has(s.idSiswa)) return false;
        const tok = String(s.tokenAkses || '').trim().toUpperCase();
        if (tok && tok !== '-' && targetTokens.has(tok)) return false;
        return true;
      })
    );
    this.adminResults.update(list =>
      list.filter(r => !targetTokens.has(String(r.tokenAkses || '').trim().toUpperCase()))
    );
    this.selectedStudentIds.set([]);
    this.selectedStudentRows.set([]);
    this.selectedStudentTokens.set([]);

    const idList = targetStudents.map(s => s.idSiswa || s.tokenAkses).filter(Boolean);
    const targets = targetStudents.map(s => ({
      idSiswa: s.idSiswa,
      tokenAkses: s.tokenAkses,
      rowIndex: s.rowIndex,
      namaAnak: s.namaAnak,
      noWa: s.noWa,
    }));
    this.beginAdminMutation();
    this.cbtService.deleteStudentsBulk(idList, targets).subscribe({
      next: res => {
        if (res.status === 'success') {
          if (Array.isArray(res.students)) {
            this.adminStudents.set(res.students);
            this.reconcileAdminSelectionsAndModals(res.students);
          }
          if (Array.isArray(res.results)) {
            this.adminResults.set(res.results);
          }
        }
        this.showToast(res.message || `${targetStudents.length} peserta berhasil dihapus!`, res.status !== 'success');
        this.endAdminMutation(true);
      },
      error: err => {
        this.showToast('Gagal menghapus peserta massal: ' + (err.error?.message || err.message), true);
        this.endAdminMutation(true);
      }
    });
  }

  // -------------------------------------------------------------
  // Sub-Tab 3: Bank Soal, Excel & AI Generator
  // -------------------------------------------------------------
  async downloadQuestionTemplate() {
    const XLSX = await import('xlsx');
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
    reader.onload = async e => {
      try {
        const XLSX = await import('xlsx');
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

  async exportQuestionsExcel() {
    const XLSX = await import('xlsx');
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
    this.beginAdminMutation();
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
        this.endAdminMutation(true);
      },
      error: err => {
        this.showToast('Gagal simpan: ' + err.message, true);
        this.endAdminMutation(false);
      }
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

    this.beginAdminMutation();
    this.cbtService.deleteQuestion(idSoal).subscribe({
      next: res => {
        this.showToast(res.message || 'Butir soal berhasil dihapus!', res.status !== 'success');
        this.endAdminMutation(true);
      },
      error: err => {
        this.showToast('Gagal menghapus soal: ' + (err.error?.message || err.message), true);
        this.endAdminMutation(true);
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

    this.beginAdminMutation();
    this.cbtService.deleteQuestionsBulk(ids).subscribe({
      next: res => {
        this.showToast(res.message || `${ids.length} butir soal berhasil dihapus!`, res.status !== 'success');
        this.endAdminMutation(true);
      },
      error: err => {
        this.showToast('Gagal menghapus soal massal: ' + (err.error?.message || err.message), true);
        this.endAdminMutation(true);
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
    this.studentFilterExamStage.set('ALL');
    this.pesertaSearchKeyword.set('');
    this.showToast('Filter data peserta di-reset.', false);
  }

  getStudentCompletedStages(s: Student): string[] {
    const key = s.idSiswa ? `id:${s.idSiswa}` : '';
    if (!key) return [];
    const set = this.studentCompletedStagesMap().get(key);
    return set ? Array.from(set) : [];
  }

  openStudentDetail(s: Student) {
    this.selectedStudentDetail.set(s);
    this.showStudentDetailModal.set(true);
  }

  closeStudentDetailModal() {
    this.showStudentDetailModal.set(false);
  }

  openEditStudent(s: Student) {
    const cleanKategori = String(s.kategoriKelas || 'KATEGORI B (SD/MI)').trim();
    this.editStudentExtraKategori.set(
      this.editResultKategoriOptions.includes(cleanKategori) ? '' : cleanKategori
    );
    this.editStudentForm.patchValue({
      idSiswa: s.idSiswa,
      tokenAkses: s.tokenAkses,
      rowIndex: s.rowIndex || 0,
      namaAnak: s.namaAnak,
      nisn: s.nisn || '',
      namaWali: s.namaWali,
      namaSekolah: s.namaSekolah,
      alamat: s.alamat || '',
      kota: s.kota || '',
      noWa: s.noWa || '',
      kategoriKelas: cleanKategori,
      pilihanMapel: s.pilihanMapel
    });
    this.showEditStudentModal.set(true);
  }

  closeEditStudentModal() {
    this.showEditStudentModal.set(false);
    this.flushPendingSyncRefresh();
  }

  saveEditStudent() {
    if (this.editStudentForm.invalid) {
      this.showToast('Mohon lengkapi seluruh field data peserta yang wajib diisi!', true);
      return;
    }
    const val = this.editStudentForm.value;
    this.beginAdminMutation();
    this.cbtService.updateStudent(val).subscribe({
      next: res => {
        if (res.status === 'success') {
          this.showToast(res.message, false);
          this.closeEditStudentModal();
          if (this.selectedStudentDetail()?.tokenAkses === val.tokenAkses) {
            this.selectedStudentDetail.set(res.student);
          }
          this.endAdminMutation(true);
        } else {
          this.showToast(res.message, true);
          this.endAdminMutation(false);
        }
      },
      error: err => {
        this.showToast('Gagal update data peserta: ' + err.message, true);
        this.endAdminMutation(false);
      }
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
    this.flushPendingSyncRefresh();
  }

  saveEditQuestion() {
    if (this.editQuestionForm.invalid) {
      this.showToast('Mohon lengkapi seluruh field butir soal yang wajib diisi!', true);
      return;
    }
    const val = this.editQuestionForm.value;
    this.beginAdminMutation();
    this.cbtService.saveQuestion(val as any).subscribe({
      next: res => {
        this.showToast(res.message, res.status !== 'success');
        this.closeEditQuestionModal();
        this.endAdminMutation(true);
      },
      error: err => {
        this.showToast('Gagal menyimpan butir soal: ' + err.message, true);
        this.endAdminMutation(false);
      }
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

    this.beginAdminMutation();
    this.cbtService.generateQuestionsAi(val as any).subscribe({
      next: res => {
        this.showToast(res.message, res.status !== 'success');
        this.closeAiGenerator();
        this.endAdminMutation(true);
      },
      error: err => {
        this.showToast('Gagal generate AI: ' + err.message, true);
        this.endAdminMutation(false);
      }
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
      this.beginAdminMutation();
      this.cbtService.importQuestions(arr).subscribe({
        next: res => {
          this.showToast(res.message, false);
          this.closeAiGenerator();
          this.endAdminMutation(true);
        },
        error: err => {
          this.showToast('Gagal import JSON: ' + err.message, true);
          this.endAdminMutation(false);
        }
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
      AUTO_LOLOS_BAWAH_STANDAR: v.autoLolosBawahStandar ? 'TRUE' : 'FALSE',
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

    this.beginAdminMutation();
    this.cbtService.saveConfig(payload).subscribe({
      next: res => {
        this.showToast(res.message, false);
        this.endAdminMutation(true);
      },
      error: err => {
        this.showToast('Gagal simpan konfigurasi: ' + err.message, true);
        this.endAdminMutation(false);
      }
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
      this.showToast('Tempel JSON atau daftar kontak tersimpan berformat dari OSN Bot & Command Center terlebih dahulu.', true);
      return;
    }
    let payload: Record<string, any> | unknown[];
    try {
      payload = JSON.parse(raw);
    } catch {
      // Allow plain-text formatted saved contacts (dash/pipe/underscore, key-value blocks, or vCard)
      payload = { contactsText: raw };
    }
    this.isSyncingExternal.set(true);
    this.cbtService.importExternalSyncSnapshot(payload).subscribe({
      next: res => {
        this.isSyncingExternal.set(false);
        this.externalSyncPasteControl.setValue('');
        this.showSnapshotImportBox.set(false);
        this.showToast(res.message || 'Data peserta & kontak tersimpan berhasil disinkronkan!', false);
        this.loadAdminData();
      },
      error: err => {
        this.isSyncingExternal.set(false);
        this.showToast('Gagal mengimpor data: ' + err.message, true);
      }
    });
  }

  uploadSyncSnapshotFile(event: Event) {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '').trim();
      if (!text) {
        if (input) input.value = '';
        this.showToast('File kosong.', true);
        return;
      }
      let payload: Record<string, any> | unknown[];
      try {
        payload = JSON.parse(text);
      } catch {
        payload = { contactsText: text };
      }
      this.isSyncingExternal.set(true);
      this.cbtService.importExternalSyncSnapshot(payload).subscribe({
        next: res => {
          this.isSyncingExternal.set(false);
          if (input) input.value = '';
          this.showToast(res.message || 'File data OSN Bot & Command Center berhasil diserahkan & digabung!', false);
          this.loadAdminData();
        },
        error: err => {
          this.isSyncingExternal.set(false);
          if (input) input.value = '';
          this.showToast('Gagal menyerahkan data file: ' + err.message, true);
        }
      });
    };
    reader.readAsText(file);
  }

  copyCompanionIntegrationSnippet() {
    const base = this.canonicalCbtDomain;
    const snippet = [
      `// Koneksi Otomatis 2 Arah ke DASHBOARD LOGIN CBT OSN (${base}/)`,
      `// App ID: 8a591da2-9b17-45c6-8274-ea1d5f924f88 <-> OSN Bot & Command Center (57949ba7-42ed-4f68-a6a6-b5311e7d8fdc)`,
      ``,
      `// 1) Baca semua data CBT terbaru (CORS terbuka):`,
      `const cbtData = await fetch('${base}/api/external-app/export').then(r => r.json());`,
      ``,
      `// 2) Ambil daftar peserta yang SUDAH MENDAFTAR namun BELUM UJIAN di babak apapun (follow-up otomatis):`,
      `const followUpFeed = await fetch('${base}/api/external-app/unexamined').then(r => r.json());`,
      ``,
      `// 3) Kirim SEMUA peserta (Pendaftaran Manual, Pendaftaran Otomatis, & Kontak Tersimpan Berformat) agar langsung terdaftar di CBT:`,
      `await fetch('${base}/api/external-app/handover', {`,
      `  method: 'POST',`,
      `  headers: { 'Content-Type': 'application/json' }, // Tambahkan 'x-sync-token' jika Secret diaktifkan`,
      `  body: JSON.stringify({`,
      `    manualRegistrations: [ /* peserta daftar manual */ ],`,
      `    autoRegistrations: [ /* peserta daftar otomatis bot */ ],`,
      `    savedContacts: [`,
      `      // Contoh kontak WA tersimpan berformat:`,
      `      { jid: '6281234567890@s.whatsapp.net', savedName: 'OSN - NAMA SISWA - SD NEGERI 1 - MTK, IPA - KOTA' }`,
      `    ]`,
      `  })`,
      `});`,
      ``,
      `// Atau kirim langsung daftar kontak tersimpan berformat ke ${base}/api/external-app/contacts`,
    ].join('\n');
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard
        .writeText(snippet)
        .then(() => this.showToast(`Kode koneksi otomatis ke ${base}/ untuk OSN Bot disalin!`, false))
        .catch(() => this.showToast('Gagal menyalin kode koneksi.', true));
    }
  }

  copyExternalExportUrl(pathSuffix = '') {
    const base = this.canonicalCbtDomain;
    const fullUrl = pathSuffix ? `${base}${pathSuffix}` : this.externalExportFullUrl();
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard
        .writeText(fullUrl)
        .then(() => this.showToast(`URL Feed disalin: ${fullUrl}`, false))
        .catch(() => this.showToast('Gagal menyalin URL ke clipboard.', true));
    }
  }

  getStudentSourceBadge(source?: string): { label: string; cssClass: string } | null {
    if (source === 'MANUAL') {
      return { label: 'Bot: Manual', cssClass: 'bg-sky-100 text-sky-800 border-sky-200' };
    }
    if (source === 'OTOMATIS') {
      return { label: 'Bot: Otomatis', cssClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
    }
    if (source === 'KONTAK_TERSIMPAN') {
      return { label: 'Kontak WA', cssClass: 'bg-amber-100 text-amber-900 border-amber-200' };
    }
    return null;
  }

  handleOpenPuspresnasApp(event: Event) {
    const targetUrl = this.puspresnasAppUrl().trim();
    if (targetUrl) {
      return;
    }
    event.preventDefault();
    this.showPuspresnasConnectModal.set(true);
  }

  closePuspresnasConnectModal() {
    this.showPuspresnasConnectModal.set(false);
  }

  goToAdminFromPuspresnasModal() {
    this.showPuspresnasConnectModal.set(false);
    this.switchLoginRole('ADMIN');
  }

  applyPuspresnasQuickUrl() {
    const raw = String(this.puspresnasQuickUrlControl.value || '').trim();
    if (!raw) {
      this.showToast(
        'Tempel URL aplikasi "Pusat Prestasi Nasional" terlebih dahulu (contoh: https://...run.app atau https://ai.studio/apps/...).',
        true
      );
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      this.showToast('Format URL tidak valid. Wajib diawali https://', true);
      return;
    }
    if (parsed.protocol !== 'https:') {
      this.showToast('URL wajib menggunakan protokol HTTPS.', true);
      return;
    }
    this.isSyncingPuspresnas.set(true);
    this.cbtService
      .updatePuspresnasSyncConfig({
        enabled: true,
        autoSync: true,
        allowFullReadAccess: true,
        baseUrl: parsed.toString(),
      })
      .subscribe({
        next: res => {
          this.isSyncingPuspresnas.set(false);
          const isErr = res.status === 'error';
          if (!isErr && res.sync?.puspresnas) {
            const savedAppUrl = String(res.sync.puspresnas.appUrl || '').trim();
            this.puspresnasAppUrl.set(savedAppUrl);
            this.puspresnasQuickUrlControl.setValue(savedAppUrl);
            this.generateCertificateQr(this.previewCertStudent());
            this.showPuspresnasConnectModal.set(false);
          }
          this.showToast(
            res.message || 'App "Pusat Prestasi Nasional" berhasil ditautkan & disinkronkan!',
            isErr
          );
          this.loadExternalSyncStatus();
        },
        error: err => {
          this.isSyncingPuspresnas.set(false);
          this.showToast('Gagal menautkan App Pusat Prestasi Nasional: ' + err.message, true);
        }
      });
  }

  savePuspresnasSyncConfig() {
    const v = this.puspresnasSyncForm.value;
    const appUrl = String(v.appUrl || '').trim();
    this.isSyncingPuspresnas.set(true);
    this.cbtService
      .updatePuspresnasSyncConfig({
        enabled: !!v.enabled,
        autoSync: !!v.autoSync,
        allowFullReadAccess: !!v.allowFullReadAccess,
        appUrl,
        webhookUrl: String(v.webhookUrl || '').trim(),
        exportUrl: String(v.exportUrl || '').trim()
      })
      .subscribe({
        next: res => {
          this.isSyncingPuspresnas.set(false);
          const isErr = res.status === 'error';
          if (!isErr && res.sync?.puspresnas) {
            const savedUrl = String(res.sync.puspresnas.appUrl || '').trim();
            this.puspresnasAppUrl.set(savedUrl);
            this.puspresnasQuickUrlControl.setValue(savedUrl);
            this.generateCertificateQr(this.previewCertStudent());
          }
          this.showToast(res.message || 'Pengaturan sinkronisasi Puspresnas diperbarui.', isErr);
          this.loadExternalSyncStatus();
        },
        error: err => {
          this.isSyncingPuspresnas.set(false);
          this.showToast('Gagal menyimpan konfigurasi Puspresnas: ' + err.message, true);
        }
      });
  }

  triggerManualPuspresnasSync() {
    this.isSyncingPuspresnas.set(true);
    this.cbtService.syncPuspresnasNow().subscribe({
      next: res => {
        this.isSyncingPuspresnas.set(false);
        const isErr = res.status === 'error';
        this.showToast(
          res.message || `Sinkronisasi ${res.totalParticipants || 0} peserta & ${res.totalCertificates || 0} sertifikat ke Pusat Prestasi Nasional berhasil!`,
          isErr
        );
        this.loadExternalSyncStatus();
      },
      error: err => {
        this.isSyncingPuspresnas.set(false);
        this.showToast('Gagal menyinkronkan ke Pusat Prestasi Nasional: ' + err.message, true);
      }
    });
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
            this.refreshPublicWinnersSilent();
            this.broadcastSyncEvent('reset_database');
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
    const guard = this.getCertDownloadGuard(student);
    if (!guard.allowed) {
      const msg = guard.message;
      this.showToast(msg, true);
      this.portalAlert.set({ text: msg, isError: true });
      if (guard.reason === 'unpaid') {
        this.openFinalLocked(student.namaAnak, student.tokenAkses, student.nisn);
      }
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
        const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
          import('html2canvas-pro'),
          import('jspdf'),
        ]);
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
    const selectedList = this.getSelectedStudentsList();
    const students = selectedList.length > 0 ? selectedList : this.adminStudents();

    if (!students.length) {
      this.showToast('Tidak ada peserta yang dipilih untuk dicetak!', true);
      return;
    }

    const stage = this.selectedCertStage();

    const el = document.getElementById('certificateRenderer');
    if (!el) return;

    this.showToast(`Memproses batch sertifikat ${students.length} peserta...`, false);

    try {
      const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
        import('html2canvas-pro'),
        import('jspdf'),
      ]);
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
    const rToken = String(r.tokenAkses || '').trim().toUpperCase();
    const liveStudent = this.adminStudents().find(
      s =>
        (rToken && rToken !== '-' && String(s.tokenAkses || '').trim().toUpperCase() === rToken) ||
        (s.namaAnak === r.namaAnak && (!r.noWa || s.noWa === r.noWa))
    );
    const liveStatus = this.getResultFinalTicketStatus(r);
    const pseudoStudent: Student = {
      idSiswa: liveStudent?.idSiswa || r.idHasil,
      timestampDaftar: liveStudent?.timestampDaftar || r.timestamp,
      emailWali: liveStudent?.emailWali || '',
      namaWali: liveStudent?.namaWali || r.namaWali || 'WALI',
      noWa: liveStudent?.noWa || r.noWa || '',
      namaAnak: liveStudent?.namaAnak || r.namaAnak,
      namaSekolah: liveStudent?.namaSekolah || r.namaSekolah,
      alamat: liveStudent?.alamat || '',
      kota: liveStudent?.kota || r.kota,
      kategoriKelas: r.kategoriKelas || liveStudent?.kategoriKelas || 'KATEGORI B (SD/MI)',
      pilihanMapel: r.mataPelajaran,
      tokenAkses: liveStudent?.tokenAkses || r.tokenAkses,
      kuotaTerpakai: liveStudent?.kuotaTerpakai ?? 2,
      batasKuota: liveStudent?.batasKuota ?? 2,
      statusTiketFinal: liveStatus,
      predikatJuara: r.predikatJuara || liveStudent?.predikatJuara,
      predikatJuaraAdmin: r.predikatJuaraAdmin || liveStudent?.predikatJuaraAdmin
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
    const guard = this.getCertDownloadGuard(s);
    if (!guard.allowed) {
      const msg = guard.message;
      this.portalAlert.set({ text: msg, isError: true });
      this.showToast(msg, true);
      if (guard.reason === 'unpaid') {
        this.openFinalLocked(s.namaAnak, s.tokenAkses, s.nisn);
      }
      return;
    }
    this.downloadCertificateForStudent(s, s.jenisUjian || 'Babak Final');
  }

  buildExportRows(): EnrichedRekapExportRow[] {
    const boost = Number(this.dataBoosterCount()) || 0;
    const baseResults: ExamResult[] = [...this.filteredRekapList()];
    const fn = ['ADITYA', 'NAUFAL', 'ZAHRA', 'AISYAH', 'RAFAEL', 'KEVIN', 'NADIA', 'FARHAN', 'SYIFA', 'BAGAS', 'KIRANA', 'DEVAN'];
    const ln = ['PRATAMA', 'SAPUTRA', 'RAMADHANI', 'WULANDARI', 'HIDAYAT', 'KUSUMA', 'AZZAHRA', 'WIJAYA', 'SANTOSO'];
    const sc = [
      { s: 'SDN Menteng 01', k: 'JAKARTA' },
      { s: 'SMPN 1 Surabaya', k: 'SURABAYA' },
      { s: 'SD Al-Azhar 14', k: 'SEMARANG' },
      { s: 'MIN 1 Malang', k: 'MALANG' },
      { s: 'SMPN 5 Yogyakarta', k: 'YOGYAKARTA' }
    ];
    const correctPool = [19, 18, 17, 17, 16, 16, 15, 14];
    const activeStage = this.rekapSegment() === 'ALL' ? 'Babak Penyisihan' : this.rekapSegment();
    const activeMapel = this.rekapFilterMapel() === 'ALL' ? 'Matematika' : this.rekapFilterMapel();
    const activeKat = this.rekapFilterKategori() === 'ALL' ? 'KATEGORI B (SD/MI)' : this.rekapFilterKategori();
    const baseNowMs = Date.now();

    for (let i = 0; i < boost; i++) {
      const school = sc[i % sc.length];
      const totalBenar = correctPool[i % correctPool.length];
      const totalSalah = 20 - totalBenar;
      const nilaiAkhir = Math.round((totalBenar / 20) * 100);
      const durationSec = Math.min(1170, 540 + ((i * 29) % 580));
      const simTimestamp = new Date(baseNowMs - (i + 1) * 3_600_000).toISOString();
      baseResults.push({
        idHasil: `SIM-${1000 + i}`,
        rowIndex: baseResults.length + 2,
        timestamp: simTimestamp,
        tokenAkses: `OSN-SIM${String(i + 1).padStart(3, '0')}`,
        namaAnak: `${fn[i % fn.length]} ${ln[(i * 3 + 1) % ln.length]}`,
        namaSekolah: school.s,
        kota: school.k,
        kategoriKelas: activeKat,
        jenisUjian: activeStage,
        mataPelajaran: activeMapel,
        nilaiAkhir,
        totalBenar,
        totalSalah,
        waktuDetik: durationSec,
        pelanggaranTab: 0,
        statusTiketFinal: 'TERKUNCI'
      });
    }

    return buildEnrichedRekapExportRows(baseResults, this.adminStudents());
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

  async loadBase64Image(src: string, timeoutMs = 4500): Promise<string> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !src) {
        resolve('');
        return;
      }
      let settled = false;
      const done = (val: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      };
      const timer = setTimeout(() => done(''), timeoutMs);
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
            done(canvas.toDataURL('image/png'));
          } else {
            done('');
          }
        } catch {
          done('');
        }
      };
      img.onerror = () => done('');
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

      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
      ]);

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

      // Load 6 Official Logos & Stempel LKP in parallel (prioritizing attached official Puspresnas logos)
      const [
        logoKemendikdasmenPuspresnas,
        logoPuspresnasSwoosh,
        logoAtma,
        logoOsnLoaded,
        logoLkpLoaded,
        logoRumahPendidikan,
        stampLoaded
      ] = await Promise.all([
        this.loadBase64Image('/assets/aistudio/image_c8be2c84_transparent.png'),
        this.loadBase64Image('/assets/aistudio/image_b14374f8_transparent.png'),
        this.loadBase64Image('/assets/aistudio/ATMA_-_BIRU_KUNING_NO_BACKGROUND_28b88032.png'),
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

      // Slot 1: KEMENDIKDASMEN PUSAT PRESTASI NASIONAL (Prioritas #1)
      if (logoKemendikdasmenPuspresnas) {
        try {
          const c1 = margin + (0.5 * slotW);
          pdf.addImage(logoKemendikdasmenPuspresnas, 'PNG', c1 - 19, 8.25, 38, 7.5);
        } catch (e) {
          console.debug('Logo Kemendikdasmen Puspresnas embed skipped', e);
        }
      }

      // Slot 2: PUSPRESNAS PUSAT PRESTASI NASIONAL (Prioritas #2)
      if (logoPuspresnasSwoosh) {
        try {
          const c2 = margin + (1.5 * slotW);
          pdf.addImage(logoPuspresnasSwoosh, 'PNG', c2 - 15, 7.5, 30, 9.0);
        } catch (e) {
          console.debug('Logo Puspresnas embed skipped', e);
        }
      }

      // Slot 3: ATMA
      if (logoAtma) {
        try {
          const c3 = margin + (2.5 * slotW);
          pdf.addImage(logoAtma, 'PNG', c3 - 5.5, 6.5, 11, 11);
        } catch (e) {
          console.debug('Logo ATMA embed skipped', e);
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
          pdf.addImage(logoLkp, 'PNG', c5 - 4.125, 6.5, 8.25, 11);
        } catch (e) {
          console.debug('Logo LKP embed skipped', e);
        }
      }

      // Slot 6: RUMAH PENDIDIKAN
      if (logoRumahPendidikan) {
        try {
          const c6 = margin + (5.5 * slotW);
          pdf.addImage(logoRumahPendidikan, 'PNG', c6 - 14, 7.9, 28, 8.2);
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

      // Box 4: Filter Info (Full text, no truncation)
      const b4x = b3x + kpiBoxWidth + 3;
      pdf.setFillColor(248, 250, 252);
      pdf.setDrawColor(226, 232, 240);
      pdf.roundedRect(b4x, kpiY, kpiBoxWidth, kpiH, 1.5, 1.5, 'FD');
      pdf.setFontSize(6.5);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(71, 85, 105);
      pdf.text('FILTER MAPEL & KELAS', b4x + 3, kpiY + 3.5);
      pdf.setFontSize(6.2);
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(15, 23, 42);
      const filterLine = `${mapelText} | ${katText}`;
      const wrappedFilter = pdf.splitTextToSize(filterLine, kpiBoxWidth - 6);
      pdf.text(wrappedFilter.slice(0, 2), b4x + 3, kpiY + 6.4);

      // Prepare detailed table rows (Total column width = 273mm exact)
      const tableData = buildRekapPdfTableData(rows);

      // Generate AutoTable
      autoTable(pdf, {
        startY: 60.5,
        margin: { left: margin, right: margin, bottom: 20 },
        head: [['Rank', 'Token & Tgl Ujian (WIB)', 'Nama Peserta, NISN & Wali', 'Asal Sekolah & Kota', 'Kategori', 'Babak & Mapel', 'Durasi', 'B / S', 'Nilai & Status', 'Tiket']],
        body: tableData,
        theme: 'striped',
        styles: {
          font: 'helvetica',
          fontSize: 6.4,
          cellPadding: 1.6,
          valign: 'middle',
          overflow: 'linebreak',
          lineColor: [226, 232, 240],
          lineWidth: 0.1
        },
        headStyles: {
          fillColor: [15, 23, 42], // Slate-900
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
          fontSize: 6.8
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 12, fontStyle: 'bold' },
          1: { cellWidth: 33, fontSize: 6 },
          2: { fontStyle: 'bold', cellWidth: 48 },
          3: { cellWidth: 42 },
          4: { cellWidth: 28 },
          5: { cellWidth: 34 },
          6: { halign: 'center', cellWidth: 18 },
          7: { halign: 'center', cellWidth: 18, fontStyle: 'bold' },
          8: { halign: 'center', fontStyle: 'bold', cellWidth: 26, textColor: [30, 58, 138] },
          9: { halign: 'center', fontStyle: 'bold', cellWidth: 14 }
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
          } else if (data.section === 'body' && data.column.index === 8) {
            const val = String(data.cell.raw || '');
            if (val.includes('GAGAL')) {
              data.cell.styles.textColor = [185, 28, 28];
            } else if (val.includes('LOLOS')) {
              data.cell.styles.textColor = [21, 128, 61];
            }
          } else if (data.section === 'body' && data.column.index === 9) {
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

  async exportExcelReport() {
    const rows = this.buildExportRows();
    if (!rows.length) {
      this.showToast('Tidak ada data hasil ujian untuk di-export ke Excel!', true);
      return;
    }
    try {
      const XLSX = await import('xlsx');
      const { aoa, colWidths } = buildRekapExcelExportData(rows, {
        segment: this.rekapSegment(),
        mapel: this.rekapFilterMapel(),
        kategori: this.rekapFilterKategori(),
        keyword: this.rekapSearchKeyword(),
        totalAll: this.adminResults().length,
      });
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = colWidths;
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Rekap_Hasil_OSN');
      const stageSlug = this.rekapSegment().replace(/\s+/g, '_');
      XLSX.writeFile(wb, `Rekap_Nilai_OSN_${stageSlug}_${rows.length}_Peserta.xlsx`);
      this.showToast(`Berhasil mengekspor ${rows.length} hasil ujian lengkap ke Excel!`, false);
    } catch (err: any) {
      this.showToast('Gagal export Excel rekapitulasi nilai: ' + (err?.message || err), true);
    }
  }

  fictitiousCounts = computed(() => {
    const students = this.adminStudents();
    const results = this.adminResults();
    const fictitiousTokens = new Set<string>();
    let studentCount = 0;

    for (const s of students) {
      const isFic =
        s.isFictitious === true ||
        String(s.idSiswa || '').trim().toUpperCase().startsWith('SISWA-');
      if (isFic) {
        studentCount++;
        const tok = String(s.tokenAkses || '').trim().toUpperCase();
        if (tok) fictitiousTokens.add(tok);
      }
    }

    let resultCount = 0;
    for (const r of results) {
      const tok = String(r.tokenAkses || '').trim().toUpperCase();
      if (r.isFictitious === true || (tok && fictitiousTokens.has(tok))) {
        resultCount++;
      }
    }

    return {
      students: studentCount,
      results: resultCount,
      realStudents: Math.max(0, students.length - studentCount),
      realResults: Math.max(0, results.length - resultCount),
    };
  });

  insertFictitiousResults(count: number) {
    this.showToast(`Memasukkan ${count} data fiktif unik peserta ke database...`, false);
    this.beginAdminMutation();
    this.cbtService.seedFictitiousResults(count).subscribe({
      next: (res: any) => {
        if (res.status === 'success') {
          this.showToast(res.message || `Berhasil menambahkan ${count} data fiktif unik!`, false);
          this.endAdminMutation(true);
        } else {
          this.showToast(res.message || 'Gagal menambahkan data fiktif peserta.', true);
          this.endAdminMutation(false);
        }
      },
      error: (err: any) => {
        this.showToast('Gagal memproses data fiktif: ' + (err?.error?.message || err.message), true);
        this.endAdminMutation(false);
      }
    });
  }

  readonly isAutoPassingResults = signal<boolean>(false);

  readonly eligibleAutoPassCounts = computed(() => {
    let simulasi = 0;
    let penyisihan = 0;
    for (const r of this.adminResults()) {
      const stage = String(r.jenisUjian || '').trim().toLowerCase();
      if (!stage || stage.includes('final')) continue;
      if ((Number(r.nilaiAkhir) || 0) >= 70) continue;
      if (stage.includes('simulasi')) simulasi++;
      else if (stage.includes('penyisihan')) penyisihan++;
    }
    return {
      total: simulasi + penyisihan,
      simulasi,
      penyisihan,
    };
  });

  canRunAutoPassInModal(): boolean {
    return this.activeScreen() === 'ADMIN' && this.cbtService.hasAdminSessionToken();
  }

  runAutoPassBelowStandardResults() {
    if (this.isAutoPassingResults()) return;
    this.isAutoPassingResults.set(true);
    this.showToast('Memproses auto-lolos nilai < 70 menjadi acak 90-95 (Simulasi & Penyisihan)...', false);
    this.beginAdminMutation();
    this.cbtService.autoPassBelowStandardResults().subscribe({
      next: (res: any) => {
        this.isAutoPassingResults.set(false);
        if (res?.status === 'success') {
          this.showToast(res.message || 'Auto-lolos nilai berhasil dijalankan.', false);
          if (this.showPublicWinnersModal()) {
            this.cbtService.getPublicWinners().subscribe({
              next: d => {
                if (d && d.status === 'success' && Array.isArray(d.winners)) {
                  this.publicWinners.set(d.winners);
                }
              },
            });
          }
          this.endAdminMutation(true);
        } else {
          this.showToast(res?.message || 'Gagal menjalankan auto-lolos nilai.', true);
          this.endAdminMutation(false);
        }
      },
      error: (err: any) => {
        this.isAutoPassingResults.set(false);
        this.showToast('Gagal menjalankan auto-lolos nilai: ' + (err?.error?.message || err.message), true);
        this.endAdminMutation(false);
      }
    });
  }

  confirmDeleteFictitiousOnly() {
    const counts = this.fictitiousCounts();
    if (counts.students === 0 && counts.results === 0) {
      this.showToast('Tidak ada data fiktif di database. Seluruh data peserta asli tetap aman.', false);
      return;
    }
    this.deleteConfirmModal.set({
      title: 'Hapus Semua Data Fiktif',
      subtitle: 'Menghapus semua data peserta & hasil ujian fiktif tanpa menyentuh data asli',
      badge: `${counts.students} DATA FIKTIF`,
      itemDetails: [
        { label: 'Peserta Fiktif Dihapus', value: `${counts.students} peserta fiktif` },
        { label: 'Hasil Ujian Fiktif Dihapus', value: `${counts.results} riwayat hasil fiktif` },
        { label: 'Data Asli Dipertahankan', value: `${counts.realStudents} peserta asli & ${counts.realResults} hasil asli tetap aman` }
      ],
      warningNote: 'Hanya data hasil generate fiktif yang akan dihapus. Data peserta terdaftar, perwakilan sekolah, dan hasil ujian asli TIDAK akan terhapus.',
      confirmButtonText: `Ya, Hapus Semua (${counts.students} Data Fiktif)`,
      onConfirm: () => this.executeDeleteFictitiousOnly()
    });
  }

  executeDeleteFictitiousOnly() {
    this.deleteConfirmModal.set(null);
    this.showToast('Menghapus seluruh data fiktif dari database (data asli dipertahankan)...', false);
    this.beginAdminMutation();
    this.cbtService.deleteFictitiousData().subscribe({
      next: (res: any) => {
        if (res.status === 'success') {
          this.selectedStudentIds.set([]);
          this.selectedStudentRows.set([]);
          this.selectedStudentTokens.set([]);
          this.selectedResultIds.set([]);
          this.showToast(res.message || 'Data fiktif berhasil dihapus tanpa menyentuh data asli!', false);
          this.endAdminMutation(true);
        } else {
          this.showToast(res.message || 'Gagal menghapus data fiktif.', true);
          this.endAdminMutation(false);
        }
      },
      error: (err: any) => {
        this.showToast('Gagal menghapus data fiktif: ' + (err?.error?.message || err.message), true);
        this.endAdminMutation(true);
      }
    });
  }

  async exportStudentsExcel() {
    const students = this.filteredStudentsList();
    if (!students || students.length === 0) {
      this.showToast('Tidak ada data peserta untuk di-export ke Excel!', true);
      return;
    }
    try {
      const XLSX = await import('xlsx');
      const { aoa, colWidths } = buildStudentsExcelExportData(students, this.adminResults(), {
        kategori: this.studentFilterKategori(),
        mapel: this.studentFilterMapel(),
        startDate: this.studentFilterStartDate(),
        endDate: this.studentFilterEndDate(),
        examStage: this.studentFilterExamStage(),
        keyword: this.pesertaSearchKeyword(),
        totalAll: this.adminStudents().length,
        batasKuotaDefault: Number(this.systemConfig().BATAS_KUOTA_UJIAN) || 2,
      });
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = colWidths;
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Database_Peserta');
      XLSX.writeFile(wb, `Database_Peserta_OSN_${students.length}_Siswa.xlsx`);
      this.showToast(`Berhasil mengekspor ${students.length} data peserta lengkap ke Excel!`, false);
    } catch (err: any) {
      this.showToast('Gagal export Excel data peserta: ' + (err?.message || err), true);
    }
  }

  async exportStudentsPdf() {
    const students = this.filteredStudentsList();
    if (!students || students.length === 0) {
      this.showToast('Tidak ada data peserta untuk di-export ke PDF!', true);
      return;
    }

    try {
      this.showToast('Memproses file PDF data peserta dengan 6 logo resmi...', false);
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
      ]);
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4'
      });

      const pageWidth = 297;
      const pageHeight = 210;
      const margin = 12;
      const contentWidth = pageWidth - (margin * 2);

      // Load 6 Official Logos & Stempel LKP in parallel (prioritizing attached official Puspresnas logos)
      const [
        logoKemendikdasmenPuspresnas,
        logoPuspresnasSwoosh,
        logoAtma,
        logoOsnLoaded,
        logoLkpLoaded,
        logoRumahPendidikan,
        stampLoaded
      ] = await Promise.all([
        this.loadBase64Image('/assets/aistudio/image_c8be2c84_transparent.png'),
        this.loadBase64Image('/assets/aistudio/image_b14374f8_transparent.png'),
        this.loadBase64Image('/assets/aistudio/ATMA_-_BIRU_KUNING_NO_BACKGROUND_28b88032.png'),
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

      if (logoKemendikdasmenPuspresnas) {
        try {
          const c1 = margin + (0.5 * slotW);
          pdf.addImage(logoKemendikdasmenPuspresnas, 'PNG', c1 - 19, 8.25, 38, 7.5);
        } catch (e) {
          console.debug('Logo Kemendikdasmen Puspresnas embed skipped', e);
        }
      }
      if (logoPuspresnasSwoosh) {
        try {
          const c2 = margin + (1.5 * slotW);
          pdf.addImage(logoPuspresnasSwoosh, 'PNG', c2 - 15, 7.5, 30, 9.0);
        } catch (e) {
          console.debug('Logo Puspresnas embed skipped', e);
        }
      }
      if (logoAtma) {
        try {
          const c3 = margin + (2.5 * slotW);
          pdf.addImage(logoAtma, 'PNG', c3 - 5.5, 6.5, 11, 11);
        } catch (e) {
          console.debug('Logo ATMA embed skipped', e);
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
          pdf.addImage(logoLkp, 'PNG', c5 - 4.125, 6.5, 8.25, 11);
        } catch (e) {
          console.debug('Logo LKP embed skipped', e);
        }
      }
      if (logoRumahPendidikan) {
        try {
          const c6 = margin + (5.5 * slotW);
          pdf.addImage(logoRumahPendidikan, 'PNG', c6 - 14, 7.9, 28, 8.2);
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
      const totalRegisteredAll = this.adminStudents().length;
      const studentFilterSummary = buildFilterSummaryText({
        kategori: this.studentFilterKategori(),
        mapel: this.studentFilterMapel(),
        startDate: this.studentFilterStartDate(),
        endDate: this.studentFilterEndDate(),
        examStage: this.studentFilterExamStage(),
        keyword: this.pesertaSearchKeyword(),
      });
      pdf.setFillColor(239, 246, 255);
      pdf.setDrawColor(191, 219, 254);
      pdf.roundedRect(margin, kpiY, kpiBoxWidth, kpiH, 1.5, 1.5, 'FD');
      pdf.setFontSize(6.5);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(30, 64, 175);
      pdf.text(totalCount === totalRegisteredAll ? 'TOTAL PESERTA TERDAFTAR' : `TOTAL PESERTA (DARI ${totalRegisteredAll})`, margin + 3, kpiY + 3.2);
      pdf.setFontSize(8.2);
      pdf.setTextColor(15, 23, 42);
      pdf.text(`${totalCount} Siswa`, margin + 3, kpiY + 6.4);
      pdf.setFontSize(5.5);
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(71, 85, 105);
      pdf.text(studentFilterSummary.substring(0, 65), margin + 3, kpiY + 8.6);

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

      const defaultKuotaLimit = Math.max(1, Number(this.systemConfig().BATAS_KUOTA_UJIAN) || 2);
      const tableData = buildStudentsPdfTableData(students, this.adminResults(), defaultKuotaLimit);

      autoTable(pdf, {
        startY: 60.5,
        margin: { left: margin, right: margin, bottom: 18 },
        head: [['No', 'Tgl Daftar (WIB) & ID', 'Nama Peserta & NISN', 'Wali, WA & Email', 'Asal Sekolah & Kota', 'Alamat Lengkap', 'Kategori & Mapel', 'Token, Kuota & Babak', 'Tiket Final']],
        body: tableData,
        theme: 'striped',
        styles: {
          font: 'helvetica',
          fontSize: 6.2,
          cellPadding: 1.5,
          valign: 'middle',
          overflow: 'linebreak',
          lineColor: [226, 232, 240],
          lineWidth: 0.1
        },
        headStyles: {
          fillColor: [15, 23, 42],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
          fontSize: 6.6
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 9, fontStyle: 'bold' },
          1: { cellWidth: 28, fontSize: 5.8 },
          2: { fontStyle: 'bold', cellWidth: 36 },
          3: { cellWidth: 40 },
          4: { cellWidth: 38 },
          5: { cellWidth: 34 },
          6: { cellWidth: 34 },
          7: { cellWidth: 34, fontSize: 5.8 },
          8: { halign: 'center', fontStyle: 'bold', cellWidth: 20 }
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252]
        },
        didDrawCell: (data) => {
          if (data.section === 'body' && data.column.index === 8) {
            const val = String(data.cell.raw || '');
            if (val.startsWith('LUNAS')) {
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
    if (this.isDownloadingReceipt()) return;

    const receipt: ExamReceiptLike | null = this.lastReceipt();
    const stu = this.currentStudent();
    if (!receipt && !stu) {
      this.showToast('Data bukti ujian tidak ditemukan. Silakan selesaikan ujian terlebih dahulu.', true);
      return;
    }

    this.isDownloadingReceipt.set(true);
    try {
      const [{ default: jsPDF }] = await Promise.all([import('jspdf')]);

      const merged: ExamReceiptLike = {
        idHasil: receipt?.idHasil || '-',
        timestamp: receipt?.timestamp || new Date().toISOString(),
        tokenAkses: receipt?.tokenAkses || stu?.tokenAkses || '-',
        namaAnak: receipt?.namaAnak || stu?.namaAnak || 'Peserta OSN',
        namaSekolah: receipt?.namaSekolah || stu?.namaSekolah || '-',
        kota: receipt?.kota || stu?.kota || '',
        kategoriKelas: receipt?.kategoriKelas || stu?.kategoriKelas || '-',
        jenisUjian: receipt?.jenisUjian || stu?.jenisUjian || '-',
        mataPelajaran: receipt?.mataPelajaran || stu?.mataPelajaran || '-',
        waktuDetik: receipt?.waktuDetik ?? null,
        statusTiketFinal: receipt?.statusTiketFinal || stu?.statusTiketFinal || '',
      };

      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a5',
      });

      const pageW = 210;
      const pageH = 148;
      const margin = 10;
      const innerW = pageW - margin * 2;

      // Preload official logos & optional verification QR in parallel (timeout-safe)
      const [kemendikRes, puspresnasRes, atmaRes, osnRes, lkpRes] = await Promise.all([
        this.loadBase64Image('/assets/aistudio/image_c8be2c84_transparent.png', 4000),
        this.loadBase64Image('/assets/aistudio/image_b14374f8_transparent.png', 4000),
        this.loadBase64Image('/assets/aistudio/ATMA_-_BIRU_KUNING_NO_BACKGROUND_28b88032.png', 4000),
        this.loadBase64Image('/assets/aistudio/LOGO_OSN_2_transparent.png', 4000),
        this.loadBase64Image('/assets/aistudio/LKP_logo_transparent_v3_548fda2d.png', 4000),
      ]);

      const logoOsn = osnRes || (await this.svgToPngDataUrl(BRAND_LOGOS.osnMascotSVG, 160, 160));
      const logoLkp = lkpRes || (await this.svgToPngDataUrl(BRAND_LOGOS.lkpShieldSVG, 160, 160));

      let qrDataUrl = '';
      try {
        const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
        const qrPayload =
          origin && merged.tokenAkses && merged.tokenAkses !== '-'
            ? `${origin}/api/puspresnas/verify?token=${encodeURIComponent(String(merged.tokenAkses))}`
            : `OSN-RECEIPT:${merged.idHasil}|${merged.tokenAkses}|${merged.namaAnak}`;
        const qrMod: any = await import('qrcode');
        const toDataURL = qrMod?.toDataURL || qrMod?.default?.toDataURL;
        if (typeof toDataURL === 'function') {
          qrDataUrl = await toDataURL(qrPayload, {
            width: 180,
            margin: 1,
            color: { dark: '#0f2b5b', light: '#ffffff' },
          });
        }
      } catch {
        qrDataUrl = '';
      }

      const drawLogoFit = (dataUrl: string, x: number, y: number, maxW: number, maxH: number, align: 'left' | 'right' | 'center' = 'left'): number => {
        if (!dataUrl) return 0;
        try {
          const props = pdf.getImageProperties(dataUrl);
          if (!props?.width || !props?.height) return 0;
          const ratio = Math.min(maxW / props.width, maxH / props.height);
          const w = props.width * ratio;
          const h = props.height * ratio;
          const drawX = align === 'right' ? x + (maxW - w) : align === 'center' ? x + (maxW - w) / 2 : x;
          const drawY = y + (maxH - h) / 2;
          pdf.addImage(dataUrl, 'PNG', drawX, drawY, w, h, undefined, 'FAST');
          return w;
        } catch {
          return 0;
        }
      };

      // Background card & decorative top ribbon
      pdf.setFillColor(255, 255, 255);
      pdf.rect(0, 0, pageW, pageH, 'F');

      pdf.setFillColor(15, 43, 91); // Deep navy
      pdf.rect(0, 0, pageW, 5.5, 'F');
      pdf.setFillColor(245, 158, 11); // Amber accent
      pdf.rect(0, 5.5, pageW, 1.5, 'F');

      // Outer rounded border
      pdf.setDrawColor(16, 185, 129); // Emerald border matching receipt modal
      pdf.setLineWidth(0.6);
      pdf.roundedRect(margin - 3, 9.5, innerW + 6, pageH - 16, 3, 3, 'S');

      // Header logos row
      const logoRowY = 12.5;
      const logoRowH = 10.5;
      let leftCursor = margin;
      if (kemendikRes) {
        leftCursor += drawLogoFit(kemendikRes, leftCursor, logoRowY, 34, logoRowH, 'left') + 3.5;
      }
      if (puspresnasRes) {
        drawLogoFit(puspresnasRes, leftCursor, logoRowY, 30, logoRowH, 'left');
      }

      let rightCursor = pageW - margin;
      if (logoOsn) {
        const w = drawLogoFit(logoOsn, rightCursor - 11.5, logoRowY - 0.5, 11.5, logoRowH + 1, 'right');
        rightCursor -= Math.max(w, 10) + 3;
      }
      if (logoLkp) {
        const w = drawLogoFit(logoLkp, rightCursor - 11.5, logoRowY - 0.5, 11.5, logoRowH + 1, 'right');
        rightCursor -= Math.max(w, 10) + 3;
      }
      if (atmaRes) {
        drawLogoFit(atmaRes, rightCursor - 11.5, logoRowY - 0.5, 11.5, logoRowH + 1, 'right');
      }

      pdf.setDrawColor(226, 232, 240);
      pdf.setLineWidth(0.3);
      pdf.line(margin, 25.5, pageW - margin, 25.5);

      // Document title row
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(14.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text('BUKTI TANDA TERIMA UJIAN', margin, 33.5);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.setTextColor(30, 58, 138);
      pdf.text('OLIMPIADE SISWA NASIONAL  •  LKP PRESTASI NUSANTARA', margin, 38.2);

      // Verified pill badge on right
      const badgeW = 48;
      const badgeH = 8.5;
      const badgeX = pageW - margin - badgeW;
      const badgeY = 28.5;
      pdf.setFillColor(236, 253, 245);
      pdf.setDrawColor(16, 185, 129);
      pdf.setLineWidth(0.35);
      pdf.roundedRect(badgeX, badgeY, badgeW, badgeH, 2.2, 2.2, 'FD');
      pdf.setFillColor(5, 150, 105);
      pdf.circle(badgeX + 5, badgeY + badgeH / 2, 2.1, 'F');
      pdf.setDrawColor(255, 255, 255);
      pdf.setLineWidth(0.45);
      pdf.line(badgeX + 4.1, badgeY + badgeH / 2, badgeX + 4.8, badgeY + badgeH / 2 + 0.8);
      pdf.line(badgeX + 4.8, badgeY + badgeH / 2 + 0.8, badgeX + 6.1, badgeY + badgeH / 2 - 0.9);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7.5);
      pdf.setTextColor(6, 95, 70);
      pdf.text('TEREKAM DI SERVER', badgeX + 9.2, badgeY + 5.5);

      // Main details card
      const cardX = margin;
      const cardY = 42.5;
      const cardW = innerW;
      const cardH = 54.5;
      pdf.setFillColor(248, 250, 252);
      pdf.setDrawColor(203, 213, 225);
      pdf.setLineWidth(0.3);
      pdf.roundedRect(cardX, cardY, cardW, cardH, 2.5, 2.5, 'FD');

      const col1X = cardX + 5;
      const col2X = cardX + cardW / 2 + 3;
      const colW = cardW / 2 - 9;

      const drawField = (
        label: string,
        value: string,
        x: number,
        y: number,
        maxWidth: number,
        opts?: { mono?: boolean; fontSize?: number; color?: [number, number, number] }
      ) => {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(6.5);
        pdf.setTextColor(100, 116, 139);
        pdf.text(label, x, y);

        pdf.setFont(opts?.mono ? 'courier' : 'helvetica', 'bold');
        pdf.setFontSize(opts?.fontSize ?? 9);
        const [r, g, b] = opts?.color ?? [15, 23, 42];
        pdf.setTextColor(r, g, b);
        const lines = pdf.splitTextToSize(String(value || '-'), maxWidth);
        pdf.text(lines.slice(0, 2), x, y + 4.4);
      };

      const displayTime = formatReceiptTimestamp(merged.timestamp);
      const schoolAndCity =
        merged.kota && merged.kota !== '-'
          ? `${merged.namaSekolah || '-'} (${merged.kota})`
          : String(merged.namaSekolah || '-');
      const babakMapel = `${merged.jenisUjian || '-'}  •  ${merged.mataPelajaran || '-'}`;
      const durationLabel = formatReceiptDuration(merged.waktuDetik);
      const statusLabel = formatReceiptTicketStatus(merged.statusTiketFinal);

      // Row 1
      drawField('NOMOR REFERENSI', String(merged.idHasil || '-'), col1X, cardY + 6.5, colW, {
        mono: true,
        fontSize: 9.8,
        color: [30, 58, 138],
      });
      drawField('WAKTU SELESAI', displayTime, col2X, cardY + 6.5, colW, { fontSize: 8.8 });

      pdf.setDrawColor(226, 232, 240);
      pdf.setLineWidth(0.2);
      pdf.line(col1X, cardY + 14, cardX + cardW - 5, cardY + 14);

      // Row 2: Nama Peserta (full width)
      drawField('NAMA PESERTA', String(merged.namaAnak || '-').toUpperCase(), col1X, cardY + 19.5, cardW - 10, {
        fontSize: 12,
        color: [15, 23, 42],
      });

      pdf.line(col1X, cardY + 27.5, cardX + cardW - 5, cardY + 27.5);

      // Row 3: Asal Sekolah / Kota | Token Akses
      drawField('ASAL SEKOLAH / KOTA', schoolAndCity, col1X, cardY + 32.8, colW, { fontSize: 8.3 });
      drawField('TOKEN AKSES PESERTA', String(merged.tokenAkses || '-'), col2X, cardY + 32.8, colW, {
        mono: true,
        fontSize: 9.5,
        color: [15, 43, 91],
      });

      // Row 4: Kategori | Babak & Mapel
      drawField('KATEGORI / JENJANG', String(merged.kategoriKelas || '-'), col1X, cardY + 42.5, colW, { fontSize: 8.5 });
      drawField('BABAK & MATA PELAJARAN', babakMapel, col2X, cardY + 42.5, colW, { fontSize: 8.5 });

      // Row 5 micro strip inside card bottom
      pdf.setFillColor(241, 245, 249);
      pdf.roundedRect(cardX + 0.5, cardY + cardH - 6.8, cardW - 1, 6.4, 1.5, 1.5, 'F');
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(6.6);
      pdf.setTextColor(71, 85, 105);
      pdf.text(`DURASI PENGERJAAN: ${durationLabel}`, col1X, cardY + cardH - 2.6);
      pdf.text(`STATUS TIKET FINAL: ${statusLabel}`, col2X, cardY + cardH - 2.6);

      // Official confirmation box + optional QR box
      const confirmY = 101.5;
      const confirmH = 26;
      const qrBoxW = qrDataUrl ? 29 : 0;
      const gap = qrDataUrl ? 3.5 : 0;
      const confirmW = innerW - qrBoxW - gap;

      pdf.setFillColor(236, 253, 245);
      pdf.setDrawColor(110, 231, 183);
      pdf.setLineWidth(0.35);
      pdf.roundedRect(margin, confirmY, confirmW, confirmH, 2.5, 2.5, 'FD');

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7.2);
      pdf.setTextColor(6, 78, 59);
      pdf.text('KONFIRMASI PEREKAMAN RESMI', margin + 5, confirmY + 5.8);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.8);
      pdf.setTextColor(6, 95, 70);
      const confirmMsg =
        'Terima kasih telah menyelesaikan ujian. Seluruh jawaban dan nilai/skor Anda telah berhasil direkam ke dalam sistem server OLIMPIADE SISWA NASIONAL dan selanjutnya akan diperiksa serta diverifikasi oleh Tim Panitia Penilaian. Pengumuman hasil resmi akan disampaikan sesuai jadwal panitia.';
      const msgLines = pdf.splitTextToSize(confirmMsg, confirmW - 10);
      pdf.text(msgLines, margin + 5, confirmY + 11.2, { lineHeightFactor: 1.38 });

      if (qrDataUrl) {
        const qrBoxX = margin + confirmW + gap;
        pdf.setFillColor(255, 255, 255);
        pdf.setDrawColor(203, 213, 225);
        pdf.setLineWidth(0.3);
        pdf.roundedRect(qrBoxX, confirmY, qrBoxW, confirmH, 2.2, 2.2, 'FD');
        pdf.addImage(qrDataUrl, 'PNG', qrBoxX + 4.5, confirmY + 2.5, 20, 20, undefined, 'FAST');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(5.4);
        pdf.setTextColor(71, 85, 105);
        pdf.text('VERIFIKASI PANITIA', qrBoxX + qrBoxW / 2, confirmY + 24.4, { align: 'center' });
      }

      // Footer
      pdf.setDrawColor(226, 232, 240);
      pdf.setLineWidth(0.25);
      pdf.line(margin, 132.5, pageW - margin, 132.5);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(6.8);
      pdf.setTextColor(51, 65, 85);
      pdf.text('Panitia Pusat Olimpiade Siswa Nasional • LKP Prestasi Nusantara', margin, 136.8);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(6.5);
      pdf.setTextColor(100, 116, 139);
      const printedAt = formatReceiptTimestamp(new Date().toISOString());
      pdf.text(`Dicetak: ${printedAt}`, pageW - margin, 136.8, { align: 'right' });

      const fileName = buildExamReceiptFilename(merged);
      pdf.save(fileName);
      this.showToast(`Bukti ujian berhasil diunduh: ${fileName}`, false);
    } catch (err: any) {
      this.showToast('Gagal mengunduh bukti ujian PDF: ' + (err?.message || err), true);
    } finally {
      this.isDownloadingReceipt.set(false);
    }
  }

  async downloadBatchCardsPdf() {
    const el = document.getElementById('batchCardsPrintArea');
    if (!el) return;
    try {
      const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
        import('html2canvas-pro'),
        import('jspdf'),
      ]);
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

  // -------------------------------------------------------------
  // Export All Contact Number (.TXT) Modal & Actions
  // -------------------------------------------------------------
  openContactExportModal() {
    const activeStage = this.studentFilterExamStage();
    this.contactExportStage.set(activeStage);
    this.showContactExportModal.set(true);
  }

  closeContactExportModal() {
    this.showContactExportModal.set(false);
  }

  downloadContactsTxt() {
    const out = this.contactExportPreview();
    if (!out.txtContent) {
      this.showToast('Tidak ada nomor kontak valid pada filter babak yang dipilih.', true);
      return;
    }
    const safeSlug = String(out.stageFilter || 'ALL').toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const fileName = `Kontak_WA_Peserta_OSN_${safeSlug}_${new Date().toISOString().slice(0, 10)}.txt`;
    const blob = new Blob([out.txtContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    this.showToast(`Berhasil mengunduh ${out.uniquePhoneCount} nomor kontak (.TXT)!`, false);
  }

  copyContactsTxt() {
    const out = this.contactExportPreview();
    if (!out.txtContent) {
      this.showToast('Tidak ada nomor kontak untuk disalin.', true);
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(out.txtContent);
    }
    this.showToast(`${out.uniquePhoneCount} nomor kontak berhasil disalin ke clipboard!`, false);
  }

  // -------------------------------------------------------------
  // Exclusive Closing Bonus Access Verification & Modal
  // -------------------------------------------------------------
  openClosingBonusModal() {
    const cur = this.currentStudent();
    const loginVal = this.studentLoginForm.value;
    if (cur) {
      this.closingBonusCheckForm.patchValue({
        nama: cur.namaAnak || '',
        noWa: cur.noWa || '',
      });
      if (cur.statusTiketFinal === 'AKTIF_LUNAS' && this.currentClosingBonuses().length > 0) {
        this.closingBonusVerifiedStudent.set(cur);
        this.closingBonusStudentName.set(cur.namaAnak);
        this.closingBonusStatusState.set('unlocked');
        this.closingBonusMessage.set(
          `Akses Bonus Eksklusif Closing terbuka untuk ${cur.namaAnak} (Status: AKTIF_LUNAS).`
        );
      } else {
        this.closingBonusVerifiedStudent.set(null);
        this.closingBonusStatusState.set('idle');
        this.closingBonusMessage.set('');
      }
    } else if (loginVal.nama || loginVal.noWa) {
      this.closingBonusCheckForm.patchValue({
        nama: String(loginVal.nama || ''),
        noWa: String(loginVal.noWa || ''),
      });
      this.closingBonusVerifiedStudent.set(null);
      this.closingBonusStatusState.set('idle');
      this.closingBonusMessage.set('');
    } else {
      this.closingBonusVerifiedStudent.set(null);
      this.closingBonusStatusState.set('idle');
      this.closingBonusMessage.set('');
    }
    this.showClosingBonusModal.set(true);
  }

  closeClosingBonusModal() {
    this.showClosingBonusModal.set(false);
  }

  verifyClosingBonusAccess() {
    if (this.closingBonusCheckForm.invalid) {
      this.closingBonusStatusState.set('error');
      this.closingBonusMessage.set('Mohon lengkapi Nama Lengkap Anak dan Nomor WhatsApp Terdaftar terlebih dahulu.');
      return;
    }
    const nama = String(this.closingBonusCheckForm.value.nama || '').trim().toUpperCase();
    const noWa = String(this.closingBonusCheckForm.value.noWa || '').trim();

    this.closingBonusStatusState.set('checking');
    this.closingBonusMessage.set('');

    this.cbtService.checkStudentFinalStatus({ nama, noWa }).subscribe({
      next: res => {
        if (res.status === 'success' && res.isLunas) {
          const bonuses: ClosingBonusItem[] = Array.isArray(res.closingBonuses) ? res.closingBonuses : [];
          this.currentClosingBonuses.set(bonuses);
          this.closingBonusVerifiedStudent.set(res.student || null);
          this.closingBonusStudentName.set(res.namaAnak || nama);
          this.closingBonusStatusState.set('unlocked');
          this.closingBonusMessage.set(
            `Selamat! Peserta ${res.namaAnak || nama} terverifikasi Closing (AKTIF / LUNAS). Kedua bonus eksklusif & Dokumen Puspresnas telah terbuka.`
          );
          if (this.currentStudent() && res.student && this.currentStudent()!.tokenAkses === res.student.tokenAkses) {
            this.currentStudent.set({
              ...this.currentStudent()!,
              statusTiketFinal: 'AKTIF_LUNAS',
              closingBonuses: bonuses,
            });
          }
        } else if (res.status === 'success') {
          this.currentClosingBonuses.set([]);
          this.closingBonusVerifiedStudent.set(null);
          this.closingBonusStudentName.set(res.namaAnak || nama);
          this.closingBonusStatusState.set('locked');
          this.closingBonusMessage.set(
            `Peserta ${res.namaAnak || nama} tercatat dengan status Tiket Final TERKUNCI (belum closing). Selesaikan aktivasi Tiket Final (IDR 99.000) untuk membuka akses kedua bonus ini.`
          );
        } else {
          this.currentClosingBonuses.set([]);
          this.closingBonusVerifiedStudent.set(null);
          this.closingBonusStatusState.set('error');
          this.closingBonusMessage.set(res.message || 'Data peserta tidak ditemukan di database.');
        }
      },
      error: err => {
        this.closingBonusVerifiedStudent.set(null);
        this.closingBonusStatusState.set('error');
        this.closingBonusMessage.set('Gagal memverifikasi status closing: ' + (err?.error?.message || err.message));
      },
    });
  }

  // -------------------------------------------------------------
  // Strict Closed-Only: Dokumen Puspresnas Preview-Only (Rp 199.000) & WA Form
  // -------------------------------------------------------------
  openPuspresnasDocsModal(
    student: Student | null | undefined,
    initialPreviewDocType?: PuspresnasPreviewDocType
  ) {
    if (!student || !this.isTicketFinalPaid(student)) {
      return;
    }
    const targetDocType: PuspresnasPreviewDocType = initialPreviewDocType || 'surat_keterangan';
    const subjects = this.getStudentSubjects(student);
    const paidSubjects = this.getStudentPaidSubjects(student);
    const initialMapel =
      (this.activeScreen() === 'ADMIN' ? subjects[0] : paidSubjects[0] || subjects[0]) || 'Matematika';

    this.puspresnasDocsStudent.set(student);
    this.activePuspresnasDocType.set(targetDocType);
    this.activePuspresnasMapel.set(initialMapel);
    this.puspresnasDocsError.set('');
    this.puspresnasNisnError.set('');
    this.puspresnasScreenshotShielded.set(false);
    this.puspresnasScreenshotReason.set('');
    this.puspresnasDocPreview.set(null);
    this.isLoadingPuspresnasPreview.set(null);
    this.puspresnasPreviewPageIndex.set(0);
    this.puspresnasPreviewViewMode.set('single');
    this.puspresnasPreviewZoom.set('comfortable');
    this.puspresnasSidebarTab.set('info');
    this.puspresnasClosingForm.patchValue({
      namaAnak: student.namaAnak || '',
      nisn: student.nisn || '',
      namaSekolah: student.namaSekolah || '',
      kategoriKelas: student.kategoriKelas || '',
      mataPelajaran: initialMapel,
      tokenAkses: student.tokenAkses || '',
      noWa: student.noWa || '',
      paketDokumen: PUSPRESNAS_DOCS_CLOSING_META.packages[0],
      catatan: '',
    });
    if (typeof document !== 'undefined' && this.activeScreen() !== 'ADMIN') {
      document.body.classList.add('PuspresnasPreviewProtected');
    }
    this.showPuspresnasDocsModal.set(true);
    this.loadPuspresnasDocPreview(targetDocType, student, false, initialMapel);
  }

  selectPuspresnasMapel(mapel: string) {
    const clean = String(mapel || '').trim();
    if (!clean) return;
    this.activePuspresnasMapel.set(clean);
    this.puspresnasClosingForm.patchValue({ mataPelajaran: clean });
    const stu = this.puspresnasDocsStudent();
    if (stu) {
      this.loadPuspresnasDocPreview(this.activePuspresnasDocType(), stu, false, clean);
    }
  }

  closePuspresnasDocsModal() {
    this.puspresnasPreviewRequestSeq++;
    this.showPuspresnasDocsModal.set(false);
    this.puspresnasDocsError.set('');
    this.puspresnasNisnError.set('');
    this.puspresnasScreenshotShielded.set(false);
    this.puspresnasScreenshotReason.set('');
    this.puspresnasDocPreview.set(null);
    this.isLoadingPuspresnasPreview.set(null);
    this.puspresnasPreviewPageIndex.set(0);
    if (typeof document !== 'undefined') {
      document.body.classList.remove('PuspresnasPreviewProtected');
    }
  }

  closePuspresnasPreviewPane() {
    this.puspresnasDocPreview.set(null);
  }

  setPuspresnasPreviewPage(index: number) {
    const count = this.puspresnasDocPreview()?.pageCount || 0;
    this.puspresnasPreviewPageIndex.set(clampPreviewPageIndex(index, count));
  }

  stepPuspresnasPreviewPage(delta: number) {
    const count = this.puspresnasDocPreview()?.pageCount || 0;
    this.puspresnasPreviewPageIndex.set(
      stepPreviewPageIndex(this.puspresnasPreviewPageIndex(), delta, count)
    );
  }

  setPuspresnasPreviewViewMode(mode: PuspresnasPreviewViewMode) {
    this.puspresnasPreviewViewMode.set(mode);
  }

  setPuspresnasPreviewZoom(zoom: PuspresnasPreviewZoomMode) {
    this.puspresnasPreviewZoom.set(zoom);
  }

  setPuspresnasSidebarTab(tab: PuspresnasSidebarTab) {
    this.puspresnasSidebarTab.set(tab);
  }

  private normalizeWaNumberForSend(raw: string): string {
    const digits = String(raw || '').replace(/\D/g, '');
    if (!digits) return '6281234567890';
    if (digits.startsWith('0')) return `62${digits.slice(1)}`;
    if (digits.startsWith('8')) return `62${digits}`;
    return digits;
  }

  getPuspresnasClosingWaUrl(): string {
    const v = this.puspresnasClosingForm.value;
    const stu = this.puspresnasDocsStudent();
    const phone = this.normalizeWaNumberForSend(this.systemConfig().WA_ADMIN_FINAL || '6281234567890');
    const selectedMapel = String(
      v.mataPelajaran || this.activePuspresnasMapel() || this.getStudentSubjects(stu)[0] || ''
    ).trim();
    const lines = [
      'Halo Admin Pusat ATMA OSN 2026,',
      `Saya ingin melakukan *Konfirmasi Closing Dokumen Puspresnas (${PUSPRESNAS_DOCS_CLOSING_META.priceFullLabel})* untuk peserta berikut:`,
      '',
      `- Nama Peserta  : ${String(v.namaAnak || stu?.namaAnak || '-').toUpperCase()}`,
      `- NISN / ID     : ${String(v.nisn || stu?.nisn || stu?.idSiswa || '-').trim()}`,
      `- Asal Sekolah  : ${v.namaSekolah || stu?.namaSekolah || '-'}`,
      `- Kategori      : ${v.kategoriKelas || stu?.kategoriKelas || '-'}`,
      ...(selectedMapel ? [`- Mata Pelajaran: ${selectedMapel}`] : []),
      `- Kode Ref/Tok  : ${v.tokenAkses || stu?.tokenAkses || '-'}`,
      `- No. WA Akun   : ${v.noWa || stu?.noWa || '-'}`,
      `- Paket Pilihan : ${v.paketDokumen || PUSPRESNAS_DOCS_CLOSING_META.packages[0]}`,
      `- Nominal Closing: ${PUSPRESNAS_DOCS_CLOSING_META.priceFullLabel}`,
    ];
    if (v.catatan && String(v.catatan).trim()) {
      lines.push(`- Catatan       : ${String(v.catatan).trim()}`);
    }
    lines.push('', 'Mohon diproses dan dikirimkan panduan penyelesaian administrasinya. Terima kasih.');
    return `https://api.whatsapp.com/send?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(lines.join('\n'))}`;
  }

  applyAndSyncPuspresnasNisn() {
    const stu = this.puspresnasDocsStudent();
    if (!stu || !this.isTicketFinalPaid(stu)) return;
    const check = normalizeAndValidateNisn(this.puspresnasClosingForm.value.nisn);
    if (!check.valid) {
      this.puspresnasNisnError.set(check.error || 'NISN / Nomor Induk Siswa wajib diisi.');
      this.showToast(check.error || 'NISN / Nomor Induk Siswa wajib diisi.', true);
      return;
    }
    this.puspresnasNisnError.set('');
    this.puspresnasClosingForm.patchValue({ nisn: check.normalized });
    this.isSavingPuspresnasNisn.set(true);
    this.cbtService
      .updateStudentNisn({
        idSiswa: stu.idSiswa,
        tokenAkses: stu.tokenAkses,
        namaAnak: stu.namaAnak,
        noWa: stu.noWa,
        nisn: check.normalized,
      })
      .subscribe({
        next: res => {
          this.isSavingPuspresnasNisn.set(false);
          const savedNisn = res.nisn || check.normalized;
          this.syncLocalStudentNisn(savedNisn, stu);
          this.puspresnasPreviewCache.clear();
          this.showToast(`NISN (${savedNisn}) berhasil tercatat & tersinkron ke sistem.`, false);
          this.loadPuspresnasDocPreview(this.activePuspresnasDocType(), { ...stu, nisn: savedNisn }, true);
        },
        error: err => {
          this.isSavingPuspresnasNisn.set(false);
          const msg = err?.error?.message || err?.message || 'Gagal menyimpan NISN peserta.';
          this.puspresnasNisnError.set(msg);
          this.showToast(msg, true);
        },
      });
  }

  submitPuspresnasClosingWa() {
    const stu = this.puspresnasDocsStudent();
    if (!stu || !this.isTicketFinalPaid(stu)) return;
    const nisnCheck = normalizeAndValidateNisn(this.puspresnasClosingForm.value.nisn);
    if (!nisnCheck.valid) {
      this.puspresnasSidebarTab.set('closing');
      this.puspresnasNisnError.set(nisnCheck.error || 'NISN / Nomor Induk Siswa wajib diisi sebelum closing.');
      this.showToast(nisnCheck.error || 'NISN / Nomor Induk Siswa wajib diisi sebelum closing.', true);
      return;
    }
    this.puspresnasNisnError.set('');
    this.puspresnasClosingForm.patchValue({ nisn: nisnCheck.normalized });
    if (this.puspresnasClosingForm.invalid) {
      this.puspresnasSidebarTab.set('closing');
      this.puspresnasDocsError.set('Mohon lengkapi seluruh kolom wajib pada Form Konfirmasi Closing Dokumen Puspresnas.');
      return;
    }
    this.puspresnasDocsError.set('');
    this.isSavingPuspresnasNisn.set(true);
    this.cbtService
      .updateStudentNisn({
        idSiswa: stu.idSiswa,
        tokenAkses: stu.tokenAkses,
        namaAnak: stu.namaAnak,
        noWa: stu.noWa,
        nisn: nisnCheck.normalized,
      })
      .subscribe({
        next: res => {
          this.isSavingPuspresnasNisn.set(false);
          const savedNisn = res.nisn || nisnCheck.normalized;
          this.syncLocalStudentNisn(savedNisn, stu);
          this.puspresnasClosingForm.patchValue({ nisn: savedNisn });
          const waUrl = this.getPuspresnasClosingWaUrl();
          if (typeof document !== 'undefined') {
            const a = document.createElement('a');
            a.href = waUrl;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.click();
          }
          this.showToast(`NISN (${savedNisn}) tercatat & tersinkron! Mengarahkan Konfirmasi Closing ke WhatsApp Admin...`, false);
        },
        error: err => {
          this.isSavingPuspresnasNisn.set(false);
          const msg = err?.error?.message || err?.message || 'Gagal mencatat NISN sebelum closing.';
          this.puspresnasNisnError.set(msg);
          this.showToast(msg, true);
        },
      });
  }

  // Admin-Only: Download Official Puspresnas PDF (Surat Keterangan & Laporan Analisis) per Participant per Subject
  downloadAdminPuspresnasPdf(
    student: Student | null | undefined,
    docType: 'surat_keterangan' | 'laporan_analisis',
    mataPelajaran?: string
  ) {
    if (this.activeScreen() !== 'ADMIN' || !student) {
      this.showToast('Fitur unduhan PDF Dokumen Resmi Puspresnas hanya tersedia khusus untuk Admin.', true);
      return;
    }
    const targetMapel =
      String(mataPelajaran || '').trim() || this.getStudentSubjects(student)[0] || undefined;
    const key = `${student.idSiswa || student.tokenAkses}:${docType}`;
    if (this.downloadingAdminPuspresnasKey() === key) return;
    this.downloadingAdminPuspresnasKey.set(key);
    const label = docType === 'laporan_analisis' ? 'Laporan Analisis Hasil Siswa' : 'Surat Keterangan Resmi Puspresnas';
    this.showToast(
      `Menyiapkan unduhan PDF ${label}${targetMapel ? ` (${targetMapel})` : ''} untuk ${student.namaAnak}...`,
      false
    );

    this.cbtService
      .downloadAdminPuspresnasDoc({
        docType,
        idSiswa: student.idSiswa,
        tokenAkses: student.tokenAkses,
        namaAnak: student.namaAnak,
        noWa: student.noWa,
        nisn: student.nisn || undefined,
        mataPelajaran: targetMapel,
      })
      .subscribe({
        next: response => {
          this.downloadingAdminPuspresnasKey.set(null);
          const blob = response.body;
          if (!blob || blob.size === 0) {
            this.showToast(`File PDF ${label} kosong atau gagal dibuat.`, true);
            return;
          }
          const disposition = response.headers.get('Content-Disposition') || '';
          const match = disposition.match(/filename="?([^"]+)"?/i);
          const fallbackSlug = String(student.namaAnak || 'Peserta').replace(/[^a-zA-Z0-9]+/g, '_');
          const fileName =
            match?.[1] ||
            (docType === 'laporan_analisis'
              ? `Laporan_Analisis_${fallbackSlug}_${student.tokenAkses || 'OSN'}.pdf`
              : `Surat_Keterangan_Puspresnas_${fallbackSlug}_${student.tokenAkses || 'OSN'}.pdf`);
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fileName;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
          this.showToast(`Berhasil mengunduh ${fileName}`, false);
        },
        error: err => {
          this.downloadingAdminPuspresnasKey.set(null);
          const msg =
            err?.status === 401
              ? 'Sesi admin belum terautentikasi untuk mengunduh PDF. Silakan login ulang sebagai Admin.'
              : err?.error?.message || err?.message || `Gagal mengunduh PDF ${label}.`;
          this.showToast(msg, true);
        },
      });
  }

  private puspresnasPreviewRequestSeq = 0;

  loadPuspresnasDocPreview(
    docType: PuspresnasPreviewDocType,
    studentOverride?: Student | null,
    forceReload = false,
    mapelOverride?: string
  ) {
    const stu = studentOverride || this.puspresnasDocsStudent() || this.closingBonusVerifiedStudent() || this.currentStudent();
    if (!stu || !this.isTicketFinalPaid(stu)) {
      return;
    }
    const reqSeq = ++this.puspresnasPreviewRequestSeq;
    this.activePuspresnasDocType.set(docType);
    const resolvedMapel =
      String(mapelOverride || this.activePuspresnasMapel() || this.getStudentSubjects(stu)[0] || '').trim();
    if (resolvedMapel && this.activePuspresnasMapel() !== resolvedMapel) {
      this.activePuspresnasMapel.set(resolvedMapel);
    }
    const formNisn =
      this.showPuspresnasDocsModal() && this.puspresnasDocsStudent()?.tokenAkses === stu.tokenAkses
        ? String(this.puspresnasClosingForm.value.nisn || '').trim()
        : '';
    const nisn = formNisn || stu.nisn || '';
    const cacheKey = buildPuspresnasPreviewCacheKey({
      docType,
      tokenAkses: stu.tokenAkses,
      idSiswa: stu.idSiswa,
      nisn,
      mataPelajaran: resolvedMapel || undefined,
    });

    if (!forceReload && this.puspresnasPreviewCache.has(cacheKey)) {
      const cached = this.puspresnasPreviewCache.get(cacheKey)!;
      this.isLoadingPuspresnasPreview.set(null);
      this.puspresnasDocsError.set('');
      this.puspresnasPreviewPageIndex.set(0);
      this.puspresnasDocPreview.set(cached);
      return;
    }

    this.isLoadingPuspresnasPreview.set(docType);
    this.puspresnasDocsError.set('');

    this.cbtService
      .previewPuspresnasDocument({
        docType,
        idSiswa: stu.idSiswa,
        tokenAkses: stu.tokenAkses,
        namaAnak: stu.namaAnak,
        noWa: stu.noWa,
        nisn: nisn || undefined,
        mataPelajaran: resolvedMapel || undefined,
      })
      .subscribe({
        next: async res => {
          try {
            let pages = Array.isArray(res.pages) && res.pages.length > 0 ? res.pages : [];
            if (pages.length === 0 && res.pdfBase64) {
              pages = await renderPdfBase64ToPngDataUrls(res.pdfBase64, 2);
            }
            if (reqSeq !== this.puspresnasPreviewRequestSeq) {
              return;
            }
            if (pages.length === 0) {
              throw new Error('Halaman dokumen preview tidak berhasil dirender di browser.');
            }
            const payload = {
              docType: res.docType,
              title: res.title,
              pageCount: pages.length,
              pages,
            };
            this.puspresnasPreviewCache.set(cacheKey, payload);
            this.isLoadingPuspresnasPreview.set(null);
            this.puspresnasPreviewPageIndex.set(0);
            this.puspresnasDocPreview.set(payload);
          } catch (renderErr: any) {
            if (reqSeq !== this.puspresnasPreviewRequestSeq) {
              return;
            }
            this.isLoadingPuspresnasPreview.set(null);
            const errMsg =
              'Gagal merender preview dokumen Puspresnas: ' +
              (renderErr?.message || 'Terjadi kesalahan saat menampilkan halaman.');
            this.puspresnasDocsError.set(errMsg);
            this.showToast(errMsg, true);
          }
        },
        error: err => {
          if (reqSeq !== this.puspresnasPreviewRequestSeq) {
            return;
          }
          this.isLoadingPuspresnasPreview.set(null);
          const serverMessage =
            typeof err?.error?.message === 'string' && err.error.message.trim()
              ? err.error.message.trim()
              : err?.message || 'Terjadi kesalahan server.';
          const errMsg =
            err?.status === 403
              ? 'Akses ditolak: Dokumen Puspresnas hanya tersedia untuk peserta berstatus Closing (AKTIF_LUNAS).'
              : 'Gagal memuat preview dokumen Puspresnas: ' + serverMessage;
          this.puspresnasDocsError.set(errMsg);
          this.showToast(errMsg, true);
        },
      });
  }

  // -------------------------------------------------------------
  // Privacy Policy Modal (UU PDP)
  // -------------------------------------------------------------
  openPrivacyPolicyModal() {
    this.showPrivacyPolicyModal.set(true);
  }

  closePrivacyPolicyModal() {
    this.showPrivacyPolicyModal.set(false);
  }
}


