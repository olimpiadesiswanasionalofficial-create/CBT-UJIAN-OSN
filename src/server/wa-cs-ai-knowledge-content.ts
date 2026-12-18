export interface KnowledgeDocConfigInput {
  rekeningPembayaran?: string;
  waAdminFinal?: string;
  durasiUjianMenit?: string;
  batasKuotaUjian?: string;
  jadwalPenyisihanMulai?: string;
  jadwalPenyisihanSelesai?: string;
  jadwalFinalMulai?: string;
  jadwalFinalSelesai?: string;
  appUrl?: string;
  generatedDateLabel?: string;
}

export type KnowledgeBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'subheading'; title: string }
  | { type: 'bullets'; title?: string; items: string[] }
  | { type: 'steps'; title?: string; steps: { stepTitle: string; detail: string }[] }
  | {
      type: 'callout';
      tone: 'info' | 'warning' | 'success' | 'rule';
      title: string;
      lines: string[];
    }
  | {
      type: 'table';
      title?: string;
      headers: string[];
      colWidths: number[]; // proportional weights summing to ~100
      rows: string[][];
    }
  | {
      type: 'qa';
      code: string;
      question: string;
      answer: string;
      aiNote?: string;
    }
  | {
      type: 'objection';
      code: string;
      customerSays: string;
      strategy: string;
      recommendedReply: string;
    }
  | {
      type: 'wa_template';
      code: string;
      title: string;
      triggerCondition: string;
      message: string;
    };

export interface KnowledgeChapter {
  number: string;
  title: string;
  summary: string;
  blocks: KnowledgeBlock[];
}

export interface KnowledgePdfDocument {
  id:
    | 'pendaftaran-final'
    | 'pembayaran-exclusive-puspresnas'
    | 'panduan-cek-lolos-juara'
    | 'panduan-pendaftaran-login-cbt-anticheat'
    | 'kemitraan-sekolah-esertifikat-bonus-privasi';
  fileName: string;
  docCode: string;
  version: string;
  issuedDate: string;
  badgeText: string;
  title: string;
  subtitle: string;
  audience: string;
  institution: string;
  legalLine: string;
  keyFacts: { label: string; value: string }[];
  chapters: KnowledgeChapter[];
}

const OFFICIAL_WA_GROUP = 'https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2';
const OFFICIAL_WA_CHANNEL = 'https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m';
const OFFICIAL_CONFIRM_FORM = 'https://forms.gle/rtYc4vscQ2vfKfpAA';
const OFFICIAL_SILABUS_URL = 'https://silabus-omega.vercel.app/';
const OFFICIAL_JUKNIS_URL = 'https://juknis-chi.vercel.app/';
const BONUS_PLAYBOOK_URL =
  'https://drive.google.com/drive/folders/1NOcl4hoPVUnQ6lwu4sYp5tnOhovY6JD6?usp=sharing';
const BONUS_BANKSOAL_URL =
  'https://drive.google.com/drive/folders/1XxF-kAjuYoOavKgIYO4zQ8-KmPyS2SLr?usp=sharing';

function formatWaDisplay(raw?: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '+62 812-3456-7890 (Sesuai WA Admin Pusat di Pengaturan Sistem)';
  const norm = digits.startsWith('0') ? `62${digits.slice(1)}` : digits.startsWith('8') ? `62${digits}` : digits;
  return `+${norm}`;
}

function formatDateId(raw?: string): string {
  if (raw && raw.trim()) return raw.trim();
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(new Date());
}

export function buildPendaftaranFinalKnowledgeDoc(
  cfg: KnowledgeDocConfigInput = {}
): KnowledgePdfDocument {
  const rekening = String(cfg.rekeningPembayaran || 'BCA 555-512-4926 A/N ATMA').trim();
  const waAdmin = formatWaDisplay(cfg.waAdminFinal);
  const durasi = String(cfg.durasiUjianMenit || '20').trim();
  const kuota = String(cfg.batasKuotaUjian || '2').trim();
  const issuedDate = formatDateId(cfg.generatedDateLabel);

  return {
    id: 'pendaftaran-final',
    fileName: 'Knowledge_Base_WA_CS_AI_Pendaftaran_Final_OSN_2026.pdf',
    docCode: 'KB-CSAI/OSN-FINAL/2026/01',
    version: 'Versi 2.1 (Master RAG & SOP Operasional - Kebijakan Per Siswa Per Mapel)',
    issuedDate,
    badgeText: 'DOKUMEN PENGETAHUAN RESMI WA CS AI - MODUL 01',
    title: 'KNOWLEDGE BASE WA CS AI: PENDAFTARAN, PEMBAYARAN TIKET FINAL & KEUNTUNGAN BABAK FINAL',
    subtitle:
      'Panduan Super Lengkap, Super Rinci & Terstruktur (Kuota 2x & Tiket Final Rp 99.000 Per Siswa Per Mapel) untuk WA CS AI - ATMA OSN 2026',
    audience: 'WhatsApp CS AI Agent, Tim Customer Service, Admin Panitia Pusat & PIC Sekolah',
    institution: 'LEMBAGA KURSUS DAN PELATIHAN (LKP) PRESTASI NUSANTARA - PLATFORM ATMA',
    legalLine:
      'Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023 | SK Kemenkumham AHU-051647.AH.01.30.Tahun 2023 | NPSN: K9997632',
    keyFacts: [
      { label: 'Biaya Tiket Babak Final', value: 'Rp 99.000 / siswa / mapel (Berlaku per siswa per mapel)' },
      { label: 'Kuota Pengerjaan Ujian', value: `${kuota}x per siswa per mapel (Simulasi 24/7 bebas kuota)` },
      { label: 'Rekening Resmi Panitia', value: rekening },
      { label: 'Syarat Wajib Sebelum Closing', value: 'Input NISN / Nomor Induk Siswa (4-20 karakter)' },
      { label: 'Form Konfirmasi Transfer', value: OFFICIAL_CONFIRM_FORM },
      { label: 'Kontak WA Admin & Standar CBT', value: `${waAdmin} | 20 Soal | ${durasi} Menit` },
    ],
    chapters: [
      {
        number: 'BAB 1',
        title: 'ATURAN EMAS WA CS AI, PROFIL PENYELENGGARA & LEGALITAS RESMI',
        summary:
          'Fondasi identitas, legalitas resmi penyelenggara, ruang lingkup kompetisi, serta pedoman perilaku anti-halusinasi bagi WA CS AI dalam menjawab seluruh pertanyaan orang tua, siswa, dan guru pembimbing.',
        blocks: [
          {
            type: 'callout',
            tone: 'rule',
            title: 'INSTRUKSI MUTLAK UNTUK WA CS AI (ANTI-HALUSINASI & ZERO-ERROR)',
            lines: [
              '1. Gunakan HANYA data resmi yang tercantum dalam dokumen Knowledge Base ini. DILARANG mengarang harga, jadwal tambahan, nomor rekening alternatif, atau janji hadiah yang tidak tertulis.',
              '2. ATURAN PER SISWA PER MAPEL (WAJIB DIKUASAI): (a) Kuota pengerjaan ujian resmi adalah ' + kuota + 'x PER SISWA PER MAPEL (bukan gabungan semua mapel; Simulasi 24/7 bebas kuota). (b) Biaya Closing Tiket Babak Final adalah TEPAT Rp 99.000 PER SISWA PER MAPEL (1 anak 2 mapel = Rp 198.000). (c) Dokumen Resmi Puspresnas Exclusive Rp 199.000 juga berlaku PER SISWA PER MAPEL (rinci di Modul 02). Satu-satunya rekening resmi panitia adalah ' + rekening + '.',
              '3. SELALU ingatkan peserta bahwa sebelum melakukan konfirmasi closing Tiket Babak Final, peserta WAJIB mengisi NISN atau Nomor Induk Siswa dan mencantumkan Mata Pelajaran yang diaktifkan agar data tersinkronisasi untuk E-Sertifikat dan verifikasi kurasi.',
              '4. Bedakan dengan jelas antara Biaya Tiket Babak Final (Rp 99.000 / siswa / mapel) dengan Paket Dokumen Resmi Puspresnas Eksklusif (Rp 199.000 / siswa / mapel - dibahas rinci di Dokumen Knowledge Base Modul 02).',
              '5. Gunakan bahasa Indonesia yang ramah, sopan, hangat, terstruktur dengan poin pendek yang nyaman dibaca di layar WhatsApp HP, panggil orang tua dengan sapaan "Ayah/Bunda" atau "Bapak/Ibu" dan anak dengan "Ananda".',
            ],
          },
          {
            type: 'subheading',
            title: '1.1 Identitas Platform & Legalitas Resmi Penyelenggara',
          },
          {
            type: 'table',
            title: 'Tabel 1.1 Data Resmi Penyelenggara & Legalitas Hukum',
            headers: ['Komponen Identitas', 'Informasi Resmi Terverifikasi'],
            colWidths: [34, 66],
            rows: [
              ['Nama Platform Ujian', 'ATMA - Asesmen Talenta Muda Akademik (Tagline: "Mengukur Potensi, Meraih Prestasi")'],
              ['Nama Kompetisi', 'Olimpiade Siswa Nasional (OSN 2026) - Berbasis CBT Online Nasional'],
              ['Lembaga Penyelenggara', 'Lembaga Kursus dan Pelatihan (LKP) Prestasi Nusantara'],
              ['Izin Operasional Resmi', 'Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023'],
              ['Pengesahan Badan Hukum', 'SK Kemenkumham RI No. AHU-051647.AH.01.30.Tahun 2023'],
              ['NPSN Lembaga', 'K9997632 (Terakreditasi Standar Nasional & Kemenkumham RI)'],
              ['Perlindungan Data', 'Patuh terhadap Kebijakan Privasi & Perlindungan Data Peserta (UU PDP)'],
              ['Portal Silabus & Materi', OFFICIAL_SILABUS_URL],
              ['Portal Juknis Resmi', OFFICIAL_JUKNIS_URL],
              ['Grup WA Resmi (Wajib)', OFFICIAL_WA_GROUP],
              ['Saluran WA Resmi (Wajib)', OFFICIAL_WA_CHANNEL],
            ],
          },
          {
            type: 'subheading',
            title: '1.2 Kategori Jenjang, Bidang Mata Pelajaran & 3 Tahapan Babak',
          },
          {
            type: 'table',
            title: 'Tabel 1.2 Kategori Jenjang & Mata Pelajaran OSN 2026',
            headers: ['Aspek', 'Rincian Lengkap'],
            colWidths: [30, 70],
            rows: [
              ['Kategori A', 'PAUD / TK (Soal ramah anak, dilengkapi fitur suara Text-to-Speech "Dengarkan Soal")'],
              ['Kategori B', 'SD / MI (Seluruh tingkat kelas SD/MI dengan soal berbasis literasi & numerasi HOTS)'],
              ['Kategori C', 'SMP / MTs (Tingkat lanjutan berbasis penalaran analitis & pemecahan masalah)'],
              ['Mata Pelajaran (4 Bidang)', '1) Bahasa Indonesia  |  2) Matematika  |  3) IPA  |  4) Bahasa Inggris. Satu peserta BOLEH memilih 1 hingga seluruh 4 mata pelajaran sekaligus dalam satu pendaftaran; kuota ' + kuota + 'x & biaya Tiket Final Rp 99.000 berlaku terpisah per siswa per mapel.'],
              ['Babak 1: Simulasi Ujian', 'Buka 24/7 (Gratis & TIDAK mengurangi kuota ' + kuota + 'x per mapel). Tujuan: pengenalan sistem CBT, tombol suara, navigasi nomor soal, dan melatih kesiapan anak sebelum hari ujian resmi.'],
              ['Babak 2: Babak Penyisihan', 'Terjadwal sesuai pengumuman panitia dengan batas kuota ' + kuota + 'x PER SISWA PER MAPEL. Penilaian otomatis sistem server dengan standar kelulusan nasional (Passing Grade >= 70) untuk dinyatakan LOLOS ke Babak Final pada mapel terkait.'],
              ['Babak 3: Babak Final', 'Khusus peserta dengan status Tiket Final AKTIF_LUNAS pada mapel terkait (Rp 99.000 per siswa per mapel, kuota ' + kuota + 'x per siswa per mapel). Memperebutkan predikat Juara 1, Juara 2, dan Juara 3 Nasional + E-Sertifikat Resmi Ber-QR + Bonus Eksklusif Closing.'],
            ],
          },
        ],
      },
      {
        number: 'BAB 2',
        title: 'PANDUAN SUPER RINCI CARA MENDAFTAR PESERTA, LOGIN & UJIAN CBT',
        summary:
          'Alur teknis lengkap dari nol untuk pendaftaran mandiri/kolektif keluarga, pendaftaran kolektif perwakilan sekolah (PIC), login ujian tanpa ribet token, hingga tata tertib ruang ujian CBT 20 soal.',
        blocks: [
          {
            type: 'subheading',
            title: '2.1 Cara Mendaftar Jalur Mandiri / Kolektif Keluarga (Multi-Anak & Multi-Mapel)',
          },
          {
            type: 'paragraph',
            text: 'Pendaftaran peserta dilakukan secara online langsung di Portal Utama ATMA pada Tab "Daftar Baru". Formulir ini didesain super praktis: Orang Tua/Wali cukup mengisi data kontak satu kali, lalu dapat mendaftarkan 1 anak atau beberapa anak (kakak-beradik) sekaligus dengan pilihan 1 hingga 4 mata pelajaran.',
          },
          {
            type: 'steps',
            title: 'Langkah-Langkah Pendaftaran Jalur Mandiri / Keluarga (6 Langkah)',
            steps: [
              {
                stepTitle: 'Buka Portal Resmi ATMA & Pilih Tab "Daftar Baru"',
                detail:
                  'Akses halaman Portal Utama ATMA OSN 2026 melalui HP, tablet, atau laptop. Klik tab berwarna hijau "Daftar Baru" di bagian kanan atas formulir (atau klik tombol "Daftar Peserta Sekarang").',
              },
              {
                stepTitle: 'Lengkapi Bagian A - Data Wali / Orang Tua (Cukup Diisi 1 Kali)',
                detail:
                  'Isi 5 data wajib dengan akurat: (1) Email Aktif, (2) Nama Lengkap Orang Tua/Wali, (3) Nomor WhatsApp Aktif (format 08xxxx atau 628xxxx otomatis dinormalisasi ke awalan 62), (4) Kota/Kabupaten Domisili, dan (5) Alamat Lengkap tempat tinggal.',
              },
              {
                stepTitle: 'Lengkapi Bagian B - Data Peserta #1',
                detail:
                  'Ketik Nama Lengkap Anak secara teliti (ejaan ini akan tercetak langsung di Kartu Peserta, Bukti Ujian, dan E-Sertifikat Resmi). Isi Nama Sekolah/PAUD/TK/SD/SMP asal, lalu pilih Kategori Kelas yang sesuai: KATEGORI A (PAUD/TK), KATEGORI B (SD/MI), atau KATEGORI C (SMP/MTs).',
              },
              {
                stepTitle: 'Centang Pilihan Mata Pelajaran Olimpiade (Bisa Multi-Mapel)',
                detail:
                  'Centang minimal 1 mata pelajaran (Bahasa Indonesia, Matematika, IPA, dan/atau Bahasa Inggris). Satu anak diperbolehkan mengikuti lebih dari satu mata pelajaran sekaligus.',
              },
              {
                stepTitle: 'Tambah Anak Lainnya (Opsional) & Klik Tombol Daftar',
                detail:
                  'Jika ingin mendaftarkan adik atau kakak dalam akun wali yang sama, tekan tombol "+ Tambah Anak Lainnya (Daftar Sekaligus)". Setelah seluruh data diperiksa benar, klik tombol hijau "DAFTARKAN PESERTA & GENERATE TOKEN".',
              },
              {
                stepTitle: 'Simpan Kartu Tanda Peserta Digital & Wajib Gabung Grup/Saluran WA',
                detail:
                  'Layar langsung menerbitkan Kartu Tanda Peserta Digital berisi ID Siswa (STU-xxxxxx), Token Akses (OSN-xxxxxx), dan Nomor WA Login. Klik "Cetak / Simpan Kartu (PDF)" sebagai arsip, atau klik "Salin No. WA & Langsung Login" untuk langsung uji coba Simulasi 24/7. WAJIB bergabung ke Grup WA Resmi (' +
                  OFFICIAL_WA_GROUP +
                  ') dan mengikuti Saluran WA Resmi (' +
                  OFFICIAL_WA_CHANNEL +
                  ').',
              },
            ],
          },
          {
            type: 'subheading',
            title: '2.2 Cara Mendaftar Jalur Kolektif Perwakilan Sekolah (Guru Pembimbing / PIC)',
          },
          {
            type: 'paragraph',
            text: 'Sekolah, madrasah, atau lembaga bimbingan yang ingin mengirimkan kontingen banyak siswa sekaligus disarankan mendaftar lewat jalur khusus "Daftar Sebagai Perwakilan Sekolah & Dapatkan Benefit Khusus" pada panel sebelah kiri Portal Utama.',
          },
          {
            type: 'bullets',
            title: '4 Benefit Eksklusif Pendaftaran Perwakilan Sekolah:',
            items: [
              'Laporan Hasil Kolektif Sekolah: Rekapitulasi capaian seluruh siswa delegasi sekolah dalam satu dokumen terpadu.',
              'E-Piagam Apresiasi Resmi untuk Kepala Sekolah & Guru Pembimbing/PIC (pastikan nama PIC ditulis lengkap beserta gelar akademik yang benar).',
              'Kuota Khusus & Program Diskon Kolektif untuk pengiriman kontingen sekolah dalam jumlah banyak.',
              'Priority Support Panitia Pusat langsung melalui jalur koordinator PIC sekolah.',
            ],
          },
          {
            type: 'subheading',
            title: '2.3 Cara Login Siswa & Teknis Pengerjaan Ujian CBT (Simulasi, Penyisihan, Final)',
          },
          {
            type: 'steps',
            title: 'Alur Login & Mengerjakan Ujian di Ruang CBT ATMA',
            steps: [
              {
                stepTitle: 'Masuk Tab "Login Siswa" di Portal Utama',
                detail:
                  'Pilih Jenis/Babak Ujian (Simulasi Ujian 24/7, Babak Penyisihan, atau Babak Final), pilih Mata Pelajaran dan Kategori Kelas sesuai pendaftaran.',
              },
              {
                stepTitle: 'Masukkan Nama Lengkap Anak & Nomor WA Terdaftar',
                detail:
                  'Peserta TIDAK perlu menghafal token rumit saat login. Cukup ketik Nama Lengkap Anak dan Nomor Telepon/WhatsApp aktif yang digunakan saat mendaftar (awalan 08 atau 628 otomatis dikenali sistem). Jika salah pilih kategori/mapel, sistem otomatis memunculkan bantuan penyesuaian.',
              },
              {
                stepTitle: 'Kerjakan 20 Soal Sekaligus dalam Waktu ' + durasi + ' Menit',
                detail:
                  'Seluruh 20 soal (PG & PG Kompleks) tampil berurutan dalam satu halaman gulir dilengkapi Sidebar Penjelajah Soal 1-20. Tersedia tombol suara oranye "Dengarkan Soal" / "Listen to Question" (Text-to-Speech ramah anak). Jawaban tersimpan otomatis (Anti-Refresh) bila browser tidak sengaja tertutup.',
              },
              {
                stepTitle: 'Patuhi Sistem Anti-Cheat & Kirim Jawaban',
                detail:
                  'Dilarang berpindah tab browser, split screen, atau membuka aplikasi lain selama ujian berlangsung karena sistem Anti-Cheat akan mengaburkan layar dan mencatat pelanggaran tab. Setelah semua soal selesai dijawab, klik "KIRIM & SELESAI UJIAN" -> "Kirim Sekarang".',
              },
              {
                stepTitle: 'Simpan Bukti Tanda Terima Ujian (Blind Score Receipt)',
                detail:
                  'Server langsung menerbitkan Bukti Tanda Terima Ujian lengkap dengan Nomor Referensi unik (RES-xxxxxx). Klik "Unduh Bukti Ujian (PDF)". Skor diverifikasi tim panitia sebelum tampil di pengumuman publik "Cek Data Peserta Lolos & Data Juara".',
              },
            ],
          },
          {
            type: 'callout',
            tone: 'info',
            title: 'ATURAN KUOTA PENGERJAAN UJIAN: ' + kuota + 'x PER SISWA PER MAPEL',
            lines: [
              '1. Batas kuota pengerjaan ujian resmi (non-simulasi) adalah MAKSIMAL ' + kuota + 'x PER SISWA PER MAPEL (bukan gabungan seluruh mata pelajaran).',
              '2. Contoh Multi-Mapel: Jika Ananda terdaftar di 2 mapel (misalnya Bahasa Indonesia dan Matematika), maka Ananda mendapatkan kuota ' + kuota + 'x untuk Bahasa Indonesia DAN kuota ' + kuota + 'x terpisah untuk Matematika. Pemakaian kuota Matematika TIDAK mengurangi sisa kuota Bahasa Indonesia.',
              '3. Babak Simulasi Ujian (24/7) bersifat bebas latihan dan TIDAK memotong kuota ' + kuota + 'x per mapel.',
              '4. Jika kuota pada salah satu mapel telah habis (' + kuota + '/' + kuota + 'x) akibat kendala teknis berat (mati listrik/perangkat error), Admin Pusat dapat melakukan Reset Kuota khusus pada mapel tersebut atau semua mapel.',
            ],
          },
        ],
      },
      {
        number: 'BAB 3',
        title: 'PANDUAN SUPER RINCI PEMBAYARAN TIKET FINAL (RP 99.000 PER SISWA PER MAPEL)',
        summary:
          'Penjelasan komprehensif syarat mengikuti Babak Final, rincian biaya Rp 99.000 per siswa per mapel, simulasi perhitungan multi-mapel/multi-anak, rekening resmi tunggal panitia, kewajiban input NISN sebelum closing, tata cara konfirmasi bukti transfer, hingga verifikasi status AKTIF_LUNAS per mapel.',
        blocks: [
          {
            type: 'callout',
            tone: 'warning',
            title: 'RINGKASAN FAKTA PEMBAYARAN TIKET FINAL (WAJIB AKURAT 100%)',
            lines: [
              'Nominal Resmi Tiket Babak Final : Rp 99.000 PER SISWA PER MAPEL (IDR 99.000 / siswa / mapel).',
              'Batas Kuota Ujian Resmi         : ' + kuota + 'x PER SISWA PER MAPEL (terpisah per mata pelajaran).',
              'Satu-Satunya Rekening Resmi     : ' + rekening + '.',
              'Syarat Wajib Sebelum Closing    : Input NISN / Nomor Induk Siswa (4-20 karakter) + sebutkan Mata Pelajaran yang diaktifkan.',
              'Tautan Form Konfirmasi Transfer : ' + OFFICIAL_CONFIRM_FORM + '.',
              'Aktivasi Status Per Mapel       : Jika siswa terdaftar 2 mapel dan baru melunasi 1 mapel (Rp 99.000), maka hanya mapel yang dilunasi berstatus AKTIF_LUNAS; mapel lainnya tetap TERKUNCI sampai dilunasi.',
            ],
          },
          {
            type: 'table',
            title: 'Tabel 3.0 Simulasi Perhitungan Biaya Tiket Babak Final (Rp 99.000 Per Siswa Per Mapel)',
            headers: ['Skenario Pendaftaran Final', 'Rumus Perhitungan', 'Total Biaya Resmi', 'Cakupan Aktivasi Sistem'],
            colWidths: [28, 22, 18, 32],
            rows: [
              ['1 Siswa x 1 Mata Pelajaran', '1 x 1 x Rp 99.000', 'Rp 99.000', '1 mapel AKTIF_LUNAS (kuota ' + kuota + 'x mapel tsb)'],
              ['1 Siswa x 2 Mata Pelajaran', '1 x 2 x Rp 99.000', 'Rp 198.000', '2 mapel AKTIF_LUNAS (masing-masing ' + kuota + 'x kuota)'],
              ['1 Siswa x 3 Mata Pelajaran', '1 x 3 x Rp 99.000', 'Rp 297.000', '3 mapel AKTIF_LUNAS (masing-masing ' + kuota + 'x kuota)'],
              ['1 Siswa x 4 Mata Pelajaran', '1 x 4 x Rp 99.000', 'Rp 396.000', '4 mapel AKTIF_LUNAS (masing-masing ' + kuota + 'x kuota)'],
              ['2 Siswa (Kakak-Adik) x 1 Mapel', '2 x 1 x Rp 99.000', 'Rp 198.000', '1 mapel AKTIF_LUNAS per siswa'],
              ['2 Siswa (Kakak-Adik) x 2 Mapel', '2 x 2 x Rp 99.000', 'Rp 396.000', '2 mapel AKTIF_LUNAS per siswa'],
            ],
          },
          {
            type: 'subheading',
            title: '3.1 Siapa yang Wajib & Berhak Mengaktifkan Tiket Babak Final?',
          },
          {
            type: 'bullets',
            items: [
              'Peserta yang telah terdaftar di database resmi ATMA OSN 2026 (memiliki ID Siswa STU-xxx & Token Akses OSN-xxx).',
              'Peserta yang telah mengikuti Babak Penyisihan dan dinyatakan LOLOS (standar kelulusan nasional Passing Grade >= 70) pada mata pelajaran terkait.',
              'Peserta yang ingin membuka akses resmi ke Ujian Babak Final Nasional pada mata pelajaran pilihan, berhak atas E-Sertifikat Resmi Ber-QR Code Verifikasi per mapel, serta ingin mengklaim 2 Bonus Eksklusif Closing & Preview Dokumen Puspresnas.',
              'Apabila status Tiket Final pada mata pelajaran yang dipilih masih TERKUNCI saat peserta mencoba login ke Babak Final, sistem secara otomatis menampilkan layar "Akses Babak Final Terkunci!" khusus untuk mapel tersebut dengan keterangan biaya IDR 99.000 / siswa / mapel.',
            ],
          },
          {
            type: 'subheading',
            title: '3.2 Alur Lengkap Cara Pembayaran & Aktivasi Tiket Final (7 Langkah Super Rinci)',
          },
          {
            type: 'steps',
            title: 'Prosedur Resmi Pembayaran Tiket Babak Final (IDR 99.000)',
            steps: [
              {
                stepTitle: 'Langkah 1 - Cek Status Kelulusan & Identitas Peserta',
                detail:
                  'Pastikan nama lengkap anak, asal sekolah, kategori jenjang, dan nomor WhatsApp terdaftar sudah benar. Ayah/Bunda bisa mengecek status kelulusan di menu "Cek Data Peserta Lolos & Data Juara" pada Portal Utama.',
              },
              {
                stepTitle: 'Langkah 2 - Buka Jendela "Akses Babak Final Terkunci" / Info Pembayaran',
                detail:
                  'Saat mencoba login ke "Babak Final (Khusus Tiket Lunas)" atau menekan tombol "Info Pembayaran BCA" pada banner ruang ujian / modal Klaim Bonus, akan muncul kotak pembayaran resmi yang menampilkan rekening panitia dan nominal IDR 99.000.',
              },
              {
                stepTitle: 'Langkah 3 - Transfer Tepat Rp 99.000 ke Rekening Resmi Tunggal Panitia',
                detail:
                  'Lakukan transfer sebesar Rp 99.000 (IDR 99.000) ke ' +
                  rekening +
                  '. Klik tombol "Salin No. Rek" di layar agar angka rekening 5555124926 tersalin tepat tanpa salah ketik. Transfer dapat dilakukan dari Bank BCA (m-BCA, myBCA, ATM, KlikBCA) maupun dari bank lain (BRI, Mandiri, BNI, BSI, CIMB, dll.) dan e-wallet (DANA, OVO, GoPay, ShopeePay) melalui transfer antarbank/BI-FAST menuju Bank BCA 555-512-4926 A/N ATMA.',
              },
              {
                stepTitle: 'Langkah 4 - Simpan Struk / Screenshot Bukti Transfer yang Jelas',
                detail:
                  'Pastikan foto struk atau tangkapan layar bukti transfer menampilkan dengan jelas: Tanggal & Jam transfer, Nama Pengirim, Rekening Tujuan (555-512-4926 A/N ATMA), Nominal Rp 99.000, dan Status Berhasil.',
              },
              {
                stepTitle: 'Langkah 5 - WAJIB Input NISN / Nomor Induk Siswa Sebelum Closing',
                detail:
                  'Pada kolom "NISN / Nomor Induk Siswa (Wajib Diisi Sebelum Closing)" di modal Tiket Final, masukkan 10 digit NISN anak (atau Nomor Induk Siswa dari sekolah/PAUD/TK bila jenjang PAUD/TK belum memiliki NISN Kemendikbud). Format yang diterima sistem: 4-20 karakter angka/huruf tanpa simbol. Begitu menekan tombol konfirmasi, NISN otomatis tersimpan & tersinkronisasi ke database pusat untuk keperluan pencetakan E-Sertifikat dan kurasi Puspresnas.',
              },
              {
                stepTitle: 'Langkah 6 - Unggah Bukti Transfer di Form Konfirmasi Resmi &/atau WA Admin',
                detail:
                  'Klik tombol hijau "Konfirmasi Bukti Transfer" untuk membuka Google Form konfirmasi resmi panitia (' +
                  OFFICIAL_CONFIRM_FORM +
                  '), isi data peserta & unggah bukti transfer. Apabila membutuhkan percepatan verifikasi atau mengalami kendala unggah form, peserta juga dapat mengirimkan bukti transfer beserta Nama Lengkap Anak, NISN, Sekolah, dan No. WA Terdaftar ke WhatsApp Admin Pusat (' +
                  waAdmin +
                  ').',
              },
              {
                stepTitle: 'Langkah 7 - Verifikasi Admin Pusat & Cek Status AKTIF_LUNAS Real-Time',
                detail:
                  'Tim Keuangan & Admin Pusat memverifikasi mutasi masuk lalu mengaktifkan status akun peserta dari TERKUNCI menjadi AKTIF_LUNAS. Peserta akan menerima konfirmasi dan dapat langsung menekan tombol biru "Cek Status Tiket Sekarang" di modal pembayaran untuk memverifikasi pembukaan kunci secara instan. Setelah AKTIF_LUNAS, Ujian Babak Final, 2 Bonus Eksklusif Closing, dan Preview Dokumen Puspresnas langsung aktif!',
              },
            ],
          },
          {
            type: 'callout',
            tone: 'warning',
            title: 'PROTOKOL KEAMANAN ANTI-PENIPUAN PEMBAYARAN',
            lines: [
              'Satu-satunya rekening resmi penerimaan administrasi Tiket Babak Final adalah ' + rekening + '.',
              'Panitia Pusat OSN 2026 & LKP Prestasi Nusantara TIDAK PERNAH meminta transfer ke rekening pribadi atas nama perorangan lain di luar nama ATMA.',
              'Jika ada pihak tidak dikenal menghubungi lewat nomor pribadi meminta transfer ke rekening lain, segera abaikan dan laporkan ke WhatsApp Admin Pusat resmi.',
            ],
          },
          {
            type: 'subheading',
            title: '3.3 Panduan Penanganan Kendala Pembayaran & Input NISN',
          },
          {
            type: 'table',
            title: 'Tabel 3.1 Panduan Solusi Cepat Kendala Administrasi Tiket Final',
            headers: ['Situasi / Kendala Wali Murid', 'Solusi & Arahan Tepat oleh WA CS AI'],
            colWidths: [34, 66],
            rows: [
              [
                'Anak PAUD/TK belum memiliki NISN 10 digit dari Kemendikbud',
                'Tenang, Ayah/Bunda dapat memasukkan Nomor Induk Siswa lokal dari sekolah/PAUD/TK (minimal 4 hingga 20 karakter angka/huruf tanpa tanda baca). Jika belum tahu, bisa ditanyakan ke guru/tata usaha sekolah atau gunakan nomor registrasi siswa sekolah.',
              ],
              [
                'Format NISN ditolak sistem saat klik Konfirmasi',
                'Pastikan NISN/Nomor Induk hanya berisi 4-20 digit angka/huruf tanpa spasi berlebih atau tanda baca/simbol khusus (seperti /, #, @, atau ?).',
              ],
              [
                'Sudah transfer Rp 99.000 tetapi status masih TERKUNCI',
                'Pastikan bukti transfer sudah diunggah ke Form Konfirmasi (' +
                  OFFICIAL_CONFIRM_FORM +
                  ') dengan nama anak yang sama persis dengan data pendaftaran. Minta wali mengirim ulang foto bukti transfer + Nama Lengkap Anak + No. WA Terdaftar agar Admin segera melakukan cek mutasi dan aktivasi manual.',
              ],
              [
                'Nama pengirim di rekening bank berbeda dengan nama anak/wali',
                'Tidak masalah sama sekali! Cukup lampirkan bukti transfer yang jelas dan tulis keterangan Nama Lengkap Anak, Asal Sekolah, serta Nomor WA Terdaftar saat mengisi form konfirmasi/chat Admin.',
              ],
              [
                'Mendaftar 1 anak dengan 2 mapel atau 2 anak (kakak-adik), bagaimana cara transfernya?',
                'Biaya Tiket Final adalah Rp 99.000 PER SISWA PER MAPEL. Contoh: 1 anak ikut 2 mapel (Matematika & Bahasa Indonesia) -> total Rp 198.000; 2 anak masing-masing 1 mapel -> total Rp 198.000. Jika transfer digabung, WAJIB tuliskan rincian Nama Lengkap Anak, NISN, dan daftar Mata Pelajaran yang diaktifkan pada konfirmasi transfer. Jika baru ingin mengaktifkan 1 mapel dulu (Rp 99.000), juga boleh—cukup sebutkan mapel yang dipilih!',
              ],
              [
                'Ingin membayar pakai Bank BRI / Mandiri / BNI / DANA / OVO / GoPay',
                'Bisa! Gunakan fitur transfer antarbank / BI-FAST dari bank mana pun atau e-wallet ke BANK BCA No. Rekening 555-512-4926 A/N ATMA sesuai nominal jumlah siswa x jumlah mapel x Rp 99.000 (biaya admin transfer bank/BI-FAST ditanggung pengirim sesuai kebijakan bank masing-masing).',
              ],
            ],
          },
        ],
      },
      {
        number: 'BAB 4',
        title: 'KEUNTUNGAN, MANFAAT & FASILITAS LENGKAP MENGIKUTI BABAK FINAL',
        summary:
          'Rincian nilai tambah akademik, portofolio prestasi, E-Sertifikat Resmi Ber-QR, 2 Bonus Eksklusif Peserta Closing gratis, serta akses preview Dokumen Puspresnas yang diperoleh peserta Babak Final.',
        blocks: [
          {
            type: 'subheading',
            title: '4.1 Rincian 8 Keuntungan Utama Mengikuti Babak Final OSN 2026',
          },
          {
            type: 'table',
            title: 'Tabel 4.1 Paket Nilai & Keuntungan Peserta Babak Final (Hanya Rp 99.000)',
            headers: ['No', 'Fasilitas / Keuntungan', 'Penjelasan Rinci & Nilai Manfaat Bagi Siswa dan Orang Tua'],
            colWidths: [6, 30, 64],
            rows: [
              [
                '1',
                'Akses Resmi Bertanding di Babak Final Nasional',
                'Peserta berkesempatan berkompetisi di puncak seleksi nasional bersama para finalis terbaik dari seluruh Indonesia untuk memperebutkan predikat Juara 1, Juara 2, dan Juara 3 Nasional.',
              ],
              [
                '2',
                'E-Sertifikat Penghargaan Resmi Ber-QR Code Verifikasi',
                'Sertifikat digital A4 resolusi tinggi (300 DPI) berlogo resmi 6 instansi/komite, legalitas Izin Operasional Kemendikbudristek & SK Kemenkumham RI, Tanda Tangan & Stempel Digital LKP Prestasi Nusantara, serta QR Code verifikasi unik ("OSN 2026 VERIFIED").',
              ],
              [
                '3',
                'BONUS GRATIS #1: OSN Playbook 1 Million Special Free',
                'Panduan strategi belajar intensif & mindset juara Olimpiade Siswa Nasional senilai Rp 1.000.000 — langsung GRATIS terbuka di dashboard peserta begitu status menjadi AKTIF_LUNAS!',
              ],
              [
                '4',
                'BONUS GRATIS #2: Bank Soal Strategi Juara Olimpiade',
                'Koleksi lengkap bank soal latihan pilihan beserta strategi bedah soal tingkat nasional untuk mempersiapkan anak secara matang menghadapi soal HOTS Babak Final.',
              ],
              [
                '5',
                'Akses Eksklusif Mode Preview Dokumen Resmi Puspresnas',
                'Hanya peserta Closing (AKTIF_LUNAS) yang dapat membuka preview layar Surat Keterangan Kurasi & Laporan Analisis Capaian Akademik yang terisi otomatis data ujian anak.',
              ],
              [
                '6',
                'Penguatan Portofolio PPDB / SPMB Jalur Prestasi',
                'Sertifikat & rekam jejak finalis tingkat nasional menjadi nilai tambah portofolio prestasi siswa untuk pendaftaran jenjang sekolah berikutnya (SD ke SMP, SMP ke SMA/SMK) maupun seleksi kelas unggulan.',
              ],
              [
                '7',
                'Asesmen HOTS & Evaluasi Daya Saing Nasional',
                'Melatih keberanian, manajemen waktu 20 menit, ketelitian membaca soal PG & PG Kompleks, serta membiasakan anak dengan standar ujian berbasis komputer (CBT) modern.',
              ],
              [
                '8',
                'Verifikasi Keaslian Digital Terintegrasi',
                'Nomor sertifikat dan data peserta terintegrasi dengan portal verifikasi sertifikat sehingga mudah dibuktikan keasliannya oleh sekolah maupun panitia penerimaan siswa baru.',
              ],
            ],
          },
          {
            type: 'subheading',
            title: '4.2 Detail 2 Bonus Eksklusif Peserta Closing & Cara Klaimnya',
          },
          {
            type: 'paragraph',
            text: 'Begitu status peserta berubah menjadi AKTIF_LUNAS, peserta otomatis mendapatkan akses langsung ke 2 materi premium gratis berikut tanpa biaya tambahan:',
          },
          {
            type: 'bullets',
            title: 'Daftar Bonus Eksklusif Closing (Otomatis Terbuka Saat AKTIF_LUNAS):',
            items: [
              'EKSKLUSIF CLOSING #1 - BONUS OSN Playbook 1 Million Special Free: Panduan lengkap persiapan & strategi juara Olimpiade Siswa Nasional senilai Rp 1.000.000 (Link resmi terbuka di portal setelah verifikasi: ' +
                BONUS_PLAYBOOK_URL +
                ').',
              'EKSKLUSIF CLOSING #2 - BONUS Bank Soal Strategi Juara Olimpiade: Koleksi bank soal latihan pilihan & strategi bedah soal Babak Final (Link resmi terbuka di portal setelah verifikasi: ' +
                BONUS_BANKSOAL_URL +
                ').',
              'Cara Klaim di Portal: Buka Portal Utama ATMA -> klik tombol emas "Klaim Bonus Eksklusif Peserta Closing" di panel kiri -> masukkan Nama Lengkap Anak & Nomor WA Terdaftar -> klik "Cek & Buka Akses Bonus" -> kedua link Google Drive bonus langsung terbuka (juga muncul otomatis di Modal Bukti Ujian setelah selesai mengerjakan ujian).',
            ],
          },
          {
            type: 'subheading',
            title: '4.3 Aturan Penting E-Sertifikat Resmi & Penguncian Penetapan Juara',
          },
          {
            type: 'callout',
            tone: 'info',
            title: 'ATURAN WAJIB DIPAHAMI WA CS AI TENTANG E-SERTIFIKAT BABAK FINAL',
            lines: [
              '1. Peserta TIDAK DIIZINKAN mengganti atau mengedit predikat juara pada E-Sertifikat secara mandiri. Predikat Juara 1, Juara 2, atau Juara 3 ditetapkan sepenuhnya oleh Panitia / Admin Pusat melalui proses validasi dan kurasi resmi.',
              '2. Bagi peserta yang SUDAH CLOSING (AKTIF_LUNAS) tetapi predikat juaranya BELUM ditetapkan oleh Admin Pusat, tombol "Unduh E-Sertifikat (PDF)" akan berstatus TERKUNCI sementara dan menampilkan notifikasi resmi: "Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN)."',
              '3. Begitu Admin Pusat selesai melakukan validasi, kurasi peringkat, dan menetapkan status/juara resmi, tombol Unduh E-Sertifikat PDF otomatis terbuka dan dapat diunduh mandiri lengkap dengan QR Code "OSN 2026 VERIFIED".',
              '4. Pada tampilan sertifikat yang belum ditetapkan juara oleh admin, kolom predikat juara dikosongkan demi menjaga objektivitas dan keabsahan dokumen.',
            ],
          },
        ],
      },
      {
        number: 'BAB 5',
        title: 'MATRIX FAQ SUPER LENGKAP WA CS AI (PENDAFTARAN & TIKET FINAL)',
        summary:
          'Kumpulan 20+ pertanyaan yang paling sering diajukan orang tua, peserta, dan guru pembimbing di WhatsApp beserta jawaban baku yang akurat, empatik, dan konsisten.',
        blocks: [
          {
            type: 'qa',
            code: 'FAQ-01',
            question: 'Apakah pendaftaran awal OSN 2026 & Babak Simulasi / Penyisihan berbayar?',
            answer:
              'Pendaftaran peserta di Tab "Daftar Baru", akses Babak Simulasi Ujian (buka 24/7 tanpa potong kuota), dan Babak Penyisihan (kuota ' + kuota + 'x per siswa per mapel) dapat diikuti peserta terdaftar. Biaya administrasi sebesar Rp 99.000 PER SISWA PER MAPEL berlaku untuk aktivasi Tiket Babak Final (Closing) bagi peserta yang ingin lanjut bertanding di Babak Final, memperoleh E-Sertifikat Resmi Ber-QR, serta membuka 2 Bonus Eksklusif Closing.',
          },
          {
            type: 'qa',
            code: 'FAQ-02',
            question: 'Berapa biaya Tiket Babak Final, berlaku per anak atau per mapel, dan ke rekening mana?',
            answer:
              'Biaya resmi Tiket Babak Final adalah Rp 99.000 PER SISWA PER MAPEL (IDR 99.000 / siswa / mapel). Contoh: 1 anak 1 mapel = Rp 99.000; 1 anak 2 mapel = Rp 198.000; 2 anak 1 mapel = Rp 198.000. Pembayaran hanya dilakukan melalui satu-satunya rekening resmi panitia: ' +
              rekening +
              '. Pastikan tidak mentransfer ke rekening lain selain atas nama ATMA.',
          },
          {
            type: 'qa',
            code: 'FAQ-03',
            question: 'Bagaimana cara mendaftar jika saya ingin mendaftarkan 2 atau 3 anak sekaligus?',
            answer:
              'Sangat mudah! Buka Tab "Daftar Baru" di Portal ATMA, isi Data Wali di Bagian A cukup 1 kali, isi Data Anak #1, lalu klik tombol "+ Tambah Anak Lainnya (Daftar Sekaligus)" untuk menambahkan Anak #2, #3, dst. Semua kartu peserta dan token akan diterbitkan sekaligus dalam satu kali pendaftaran.',
          },
          {
            type: 'qa',
            code: 'FAQ-04',
            question: 'Apakah satu anak boleh mengikuti lebih dari 1 mata pelajaran? Bagaimana kuota dan tiket finalnya?',
            answer:
              'Boleh sekali! Saat mendaftar di Bagian B, Ayah/Bunda bisa mencentang 1 hingga 4 mata pelajaran sekaligus (Bahasa Indonesia, Matematika, IPA, dan Bahasa Inggris). Kuota ujian resmi diberikan ' + kuota + 'x PER SISWA PER MAPEL secara terpisah (misal ikut Matematika + IPA -> masing-masing punya kuota ' + kuota + 'x sendiri). Untuk Babak Final, Tiket Final Rp 99.000 juga berlaku PER SISWA PER MAPEL—Ayah/Bunda bebas mengaktifkan 1 mapel saja (Rp 99.000) atau semua mapel yang diikuti (misal 2 mapel = Rp 198.000).',
          },
          {
            type: 'qa',
            code: 'FAQ-05',
            question: 'Mengapa anak wajib mengisi NISN sebelum closing Tiket Babak Final?',
            answer:
              'Pengisian NISN / Nomor Induk Siswa sebelum closing wajib agar identitas akademik ananda tercatat sah dan langsung tersinkronisasi otomatis di database panitia, E-Sertifikat Resmi, serta data verifikasi kurasi Puspresnas sehingga tidak terjadi kesalahan data di kemudian hari.',
          },
          {
            type: 'qa',
            code: 'FAQ-06',
            question: 'Anak saya masih PAUD/TK dan belum punya NISN Kemendikbud, harus diisi apa?',
            answer:
              'Tidak masalah, Ayah/Bunda. Untuk jenjang PAUD/TK atau siswa yang belum memiliki NISN 10 digit, silakan isi dengan Nomor Induk Siswa (NIS) dari sekolah/TK/PAUD asal (format 4-20 digit angka/huruf tanpa simbol).',
          },
          {
            type: 'qa',
            code: 'FAQ-07',
            question: 'Saya sudah transfer Rp 99.000, langkah selanjutnya bagaimana?',
            answer:
              'Terima kasih Ayah/Bunda! Langkah selanjutnya: (1) Input NISN/Nomor Induk Siswa di modal Tiket Final, (2) Klik "Konfirmasi Bukti Transfer" untuk mengunggah foto bukti transfer ke Google Form resmi (' +
              OFFICIAL_CONFIRM_FORM +
              '), atau kirimkan foto bukti transfer + Nama Lengkap Anak + NISN + No. WA Terdaftar ke chat WA Admin ini agar segera diverifikasi menjadi AKTIF_LUNAS.',
          },
          {
            type: 'qa',
            code: 'FAQ-08',
            question: 'Berapa lama proses aktivasi status Tiket Final setelah konfirmasi bukti transfer?',
            answer:
              'Setelah bukti transfer valid diterima dan dicocokkan oleh Tim Verifikasi Keuangan Panitia, status akun akan segera diaktifkan menjadi AKTIF_LUNAS (umumnya dalam jam operasional verifikasi panitia). Ayah/Bunda dapat mengeceknya kapan saja secara real-time dengan menekan tombol "Cek Status Tiket Sekarang" di portal.',
          },
          {
            type: 'qa',
            code: 'FAQ-09',
            question: 'Saya sudah lunas (AKTIF_LUNAS), kenapa tombol Unduh E-Sertifikat masih terkunci?',
            answer:
              'Hal itu normal dan merupakan prosedur resmi menjaga keabsahan piagam. Tombol unduh E-Sertifikat Babak Final memang terkunci sementara dengan pemberitahuan: "Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN)." Begitu panitia selesai memvalidasi & mengesahkan predikat juara resmi, tombol unduh akan terbuka otomatis.',
          },
          {
            type: 'qa',
            code: 'FAQ-10',
            question: 'Apa saja yang didapat setelah membayar Tiket Babak Final Rp 99.000 per siswa per mapel?',
            answer:
              'Dengan Rp 99.000 per siswa per mapel, ananda mendapatkan: (1) Akses penuh Ujian Babak Final Nasional pada mapel yang diaktifkan (dengan kuota ' + kuota + 'x per siswa per mapel), (2) E-Sertifikat Resmi Ber-QR Code Verifikasi (setelah pengesahan kurasi panitia), (3) BONUS GRATIS OSN Playbook 1 Million Special Free (senilai Rp 1 juta), (4) BONUS GRATIS Bank Soal Strategi Juara Olimpiade, serta (5) Akses Mode Preview Dokumen Resmi Puspresnas di dashboard peserta.',
          },
          {
            type: 'qa',
            code: 'FAQ-11',
            question: 'Apa bedanya Tiket Babak Final (Rp 99.000) dengan Paket Dokumen Puspresnas (Rp 199.000)?',
            answer:
              'Keduanya berlaku PER SISWA PER MAPEL. Tiket Babak Final (Rp 99.000 / siswa / mapel) adalah tiket wajib untuk mengikuti Ujian Babak Final + mendapatkan E-Sertifikat Resmi + 2 Bonus Eksklusif Closing. Sedangkan Paket Exclusive Dokumen Puspresnas (Rp 199.000 / siswa / mapel) adalah layanan tambahan opsional khusus peserta yang sudah Closing pada mapel terkait untuk mendapatkan penerbitan resmi 2 dokumen PDF legalitas portofolio lengkap: Surat Keterangan & Rekomendasi Kurasi Puspresnas (2 halaman) + Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa (5 halaman).',
          },
          {
            type: 'qa',
            code: 'FAQ-12',
            question: 'Apakah anak saya lupa Token Akses saat mau login ujian, bagaimana solusinya?',
            answer:
              'Jangan khawatir! Untuk login siswa di Portal ATMA, peserta cukup memasukkan Nama Lengkap Anak dan Nomor WhatsApp yang digunakan saat mendaftar (format 08xxxx atau 628xxxx). Tidak wajib mengetik kode token secara manual.',
          },
          {
            type: 'qa',
            code: 'FAQ-13',
            question: 'Bagaimana jika saat mengerjakan ujian HP mati, sinyal putus, atau browser tertutup?',
            answer:
              'Sistem CBT ATMA dilengkapi fitur Auto-Save (Anti-Refresh). Selama sisa waktu ujian 20 menit masih tersedia, silakan login kembali menggunakan Nama & Nomor WA yang sama; jawaban yang sudah dipilih sebelumnya akan otomatis dipulihkan.',
          },
          {
            type: 'qa',
            code: 'FAQ-14',
            question: 'Bagaimana jika anak belum lancar membaca (khusus PAUD/TK atau SD kelas awal)?',
            answer:
              'Di setiap kartu soal dalam Ruang Ujian ATMA tersedia tombol oranye "Dengarkan Soal" (atau "Listen to Question" untuk Bahasa Inggris) yang akan membacakan teks wacana, pertanyaan, dan pilihan jawaban dengan suara ramah anak.',
          },
          {
            type: 'qa',
            code: 'FAQ-15',
            question: 'Apakah legalitas penyelenggara resmi dan sertifikatnya bisa untuk PPDB/SPMB?',
            answer:
              'Ya, OSN 2026 ATMA diselenggarakan secara resmi oleh LKP Prestasi Nusantara yang memiliki Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023, SK Kemenkumham RI AHU-051647.AH.01.30.Tahun 2023, dan NPSN K9997632. Sertifikat dilengkapi QR Code verifikasi dan dapat dijadikan dokumen pendukung portofolio prestasi PPDB/SPMB sesuai ketentuan jalur prestasi masing-masing daerah/sekolah tujuan.',
          },
          {
            type: 'qa',
            code: 'FAQ-16',
            question: 'Bagaimana cara mengecek apakah anak saya lolos Babak Penyisihan ke Babak Final?',
            answer:
              'Buka Portal Utama ATMA lalu klik tombol kuning emas "Cek Data Peserta Lolos & Data Juara" di panel sebelah kiri. Ketik nama ananda atau nama sekolah di kotak pencarian. Jika berstatus LOLOS (memenuhi standar Passing Grade >= 70), ananda berhak melangkah ke Babak Final.',
          },
          {
            type: 'qa',
            code: 'FAQ-17',
            question: 'Bagaimana cara mendaftar secara kolektif dari sekolah dan apa keuntungannya?',
            answer:
              'Guru pembimbing atau PIC sekolah cukup klik tombol ungu "Daftar Sebagai Perwakilan Sekolah & Dapatkan Benefit Khusus" di panel kiri portal. Sekolah berhak mendapatkan 4 benefit: Laporan Hasil Kolektif 1 berkas, E-Piagam Apresiasi Kepala Sekolah & Guru Pembimbing, Kuota & Diskon Kolektif, serta Priority Support Panitia Pusat.',
          },
          {
            type: 'qa',
            code: 'FAQ-18',
            question: 'Di mana saya bisa melihat Silabus, Kisi-Kisi, dan Juknis Olimpiade?',
            answer:
              'Ayah/Bunda dapat mengaksesnya langsung secara gratis melalui tautan resmi berikut: Silabus & Kisi-Kisi (' +
              OFFICIAL_SILABUS_URL +
              ') dan Juknis Olimpiade (' +
              OFFICIAL_JUKNIS_URL +
              '). Pastikan juga bergabung ke Grup WA (' +
              OFFICIAL_WA_GROUP +
              ') dan Saluran WA Resmi (' +
              OFFICIAL_WA_CHANNEL +
              ').',
          },
        ],
      },
      {
        number: 'BAB 6',
        title: 'PLAYBOOK OBJECTION HANDLING, SOP ESKALASI & TEMPLATE BALASAN WA CS AI',
        summary:
          'Skrip penanganan keberatan orang tua secara empatik & profesional, panduan eskalasi ke Admin Manusia, serta kumpulan template pesan WhatsApp siap kirim untuk WA CS AI.',
        blocks: [
          {
            type: 'subheading',
            title: '6.1 Penanganan Keberatan (Objection Handling) Wali Murid',
          },
          {
            type: 'objection',
            code: 'OBJ-01',
            customerSays: '"Kok bayar Rp 99.000 lagi? Bukannya olimpiade gratis?"',
            strategy:
              'Validasi perasaan orang tua dengan hangat -> jelaskan transparansi tahapan gratis vs final -> soroti nilai fasilitas & bonus Rp 1 juta yang jauh melampaui biaya administrasi Rp 99.000.',
            recommendedReply:
              'Terima kasih pertanyaannya, Ayah/Bunda. Betul sekali, untuk pendaftaran, Simulasi 24/7, dan Babak Penyisihan dapat diikuti gratis. Adapun biaya administrasi Rp 99.000 khusus bagi finalis yang ingin melangkah ke Babak Final Nasional. Dengan Rp 99.000 tersebut, ananda tidak hanya bertanding di Final, tetapi langsung mendapatkan E-Sertifikat Resmi Ber-QR Code Verifikasi, BONUS GRATIS OSN Playbook senilai Rp 1.000.000, serta BONUS Bank Soal Strategi Juara untuk bekal latihan di rumah. Sangat hemat dibandingkan nilai manfaat portofolio jangka panjang untuk ananda.',
          },
          {
            type: 'objection',
            code: 'OBJ-02',
            customerSays: '"Saya takut penipuan, apakah lembaga ini benar-benar resmi?"',
            strategy:
              'Bangun kepercayaan berbasis bukti legalitas konkret -> sebutkan nomor izin Kemendikbudristek, SK Kemenkumham, NPSN, rekening tunggal, dan kebijakan perlindungan data UU PDP.',
            recommendedReply:
              'Sangat wajar dan bagus sekali Ayah/Bunda berhati-hati. Sebagai jaminan keamanan, OSN 2026 ATMA diselenggarakan secara resmi oleh LKP Prestasi Nusantara dengan Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023, SK Kemenkumham RI AHU-051647.AH.01.30.Tahun 2023, dan NPSN K9997632. Kami hanya menggunakan 1 rekening resmi atas nama lembaga/platform yaitu ' +
              rekening +
              ', dan seluruh data peserta dilindungi kebijakan privasi UU PDP. Ayah/Bunda juga bisa mengecek Juknis, Silabus, dan daftar peserta lolos secara transparan langsung di portal resmi kami.',
          },
          {
            type: 'objection',
            code: 'OBJ-03',
            customerSays: '"Saya tidak punya rekening BCA, bisa bayar lewat BRI/Mandiri/DANA/QRIS?"',
            strategy:
              'Berikan kemudahan solusi transfer antarbank/BI-FAST -> pastikan tetap menuju 1 rekening tujuan resmi agar mutasi terverifikasi akurat.',
            recommendedReply:
              'Bisa sekali, Ayah/Bunda! Ayah/Bunda dapat melakukan transfer dari bank mana saja (BRI, Mandiri, BNI, BSI, dll.) maupun aplikasi e-wallet (DANA, GoPay, OVO, ShopeePay) melalui menu Transfer Antarbank / BI-FAST menuju rekening resmi kami: ' +
              rekening +
              ' dengan nominal Rp 99.000. Setelah berhasil, cukup simpan screenshot bukti transfernya lalu kirimkan melalui form konfirmasi resmi atau ke chat ini ya.',
          },
          {
            type: 'objection',
            code: 'OBJ-04',
            customerSays: '"Nanti dulu deh saya pikir-pikir dulu, masih lama kan Finalnya?"',
            strategy:
              'Jangan memaksa -> sampaikan manfaat mengaktifkan lebih awal (akses langsung 2 Bonus Playbook & Bank Soal untuk persiapan lebih matang sebelum jadwal Final ditutup).',
            recommendedReply:
              'Baik Ayah/Bunda, silakan didiskusikan terlebih dahulu bersama keluarga. Sebagai informasi tambahan, keuntungan mengaktifkan Tiket Final lebih awal adalah ananda bisa langsung membuka 2 Bonus Eksklusif Gratis (OSN Playbook & Bank Soal Strategi Juara) mulai hari ini untuk bahan belajar sebelum hari-H Babak Final. Jika nanti sudah siap atau ada hal yang ingin ditanyakan lagi, silakan hubungi kami kapan saja ya.',
          },
          {
            type: 'objection',
            code: 'OBJ-05',
            customerSays: '"Kalau sudah bayar Rp 99.000 tapi anak berhalangan ikut ujian, apakah bisa refund?"',
            strategy:
              'Sampaikan secara sopan & profesional bahwa biaya administrasi tiket yang telah diverifikasi & membuka akses bonus digital tidak dapat di-refund, namun sarankan koordinasi jadwal/kuota ke Admin Pusat.',
            recommendedReply:
              'Untuk biaya administrasi Tiket Final yang telah terverifikasi dan membuka akses fasilitas digital (termasuk 2 Bonus Eksklusif Closing), sesuai ketentuan panitia tidak dapat dilakukan pengembalian dana (refund). Namun apabila ananda mengalami kendala jadwal mendadak (misal sakit), Ayah/Bunda silakan sampaikan kepada Admin Pusat kami agar dapat dibantu pengecekan rentang jadwal pengerjaan Babak Final yang masih tersedia.',
          },
          {
            type: 'subheading',
            title: '6.2 Template Balasan WhatsApp Siap Kirim untuk WA CS AI',
          },
          {
            type: 'wa_template',
            code: 'TPL-F01',
            title: 'Template Sambutan & Panduan Cara Mendaftar Baru',
            triggerCondition: 'Saat calon peserta / orang tua bertanya "Cara daftar gimana?", "Mau daftar OSN"',
            message:
              'Halo Ayah/Bunda! Selamat datang di Layanan Informasi Resmi *ATMA - Olimpiade Siswa Nasional (OSN 2026)* oleh LKP Prestasi Nusantara.\n\nBerikut cara mendaftar yang sangat mudah (bisa daftar 1 atau beberapa anak sekaligus):\n1. Buka Portal Utama ATMA lalu pilih tab hijau *Daftar Baru*.\n2. Isi *Bagian A (Data Wali)*: Email, Nama Wali, No. WA Aktif, Kota & Alamat.\n3. Isi *Bagian B (Data Peserta)*: Nama Lengkap Anak, Sekolah, Kategori (PAUD/TK, SD/MI, atau SMP/MTs), lalu centang 1-4 Mata Pelajaran pilihan.\n4. Klik *DAFTARKAN PESERTA & GENERATE TOKEN* dan simpan Kartu Peserta Digitalnya.\n5. Wajib gabung Grup & Saluran WA Resmi:\n- Grup WA: ' +
              OFFICIAL_WA_GROUP +
              '\n- Saluran WA: ' +
              OFFICIAL_WA_CHANNEL +
              '\n\nApakah ananda jenjang PAUD/TK, SD/MI, atau SMP/MTs, Ayah/Bunda? Saya siap bantu pandu sampai berhasil!',
          },
          {
            type: 'wa_template',
            code: 'TPL-F02',
            title: 'Template Panduan Lengkap Pembayaran Tiket Babak Final (Rp 99.000 / siswa / mapel)',
            triggerCondition: 'Saat peserta lolos penyisihan bertanya cara bayar/aktivasi Tiket Final',
            message:
              'Selamat Ayah/Bunda atas pencapaian ananda menuju *Babak Final Nasional OSN 2026*!\n\nBerikut panduan resmi aktivasi *Tiket Babak Final (Rp 99.000 per siswa per mapel)*:\n1. Transfer sebesar *Rp 99.000 x jumlah mapel* (contoh: 1 mapel = Rp 99.000, 2 mapel = Rp 198.000) ke satu-satunya rekening resmi panitia:\n   *Rekening: ' +
              rekening +
              '*\n2. Buka Portal ATMA (menu Tiket Final) dan *WAJIB isi NISN / Nomor Induk Siswa* ananda terlebih dahulu agar tersinkron ke sistem sertifikat.\n3. Unggah bukti transfer pada Form Konfirmasi Resmi:\n   ' +
              OFFICIAL_CONFIRM_FORM +
              '\n4. Setelah diverifikasi Admin, status mapel terkait otomatis berubah menjadi *AKTIF_LUNAS* dan langsung membuka:\n   - Akses Ujian Babak Final Nasional (kuota ' + kuota + 'x per siswa per mapel)\n   - Hak E-Sertifikat Resmi Ber-QR Code Verifikasi\n   - *BONUS GRATIS* OSN Playbook (senilai Rp 1 Juta) & Bank Soal Strategi Juara!\n\nJika sudah transfer, Ayah/Bunda boleh kirimkan bukti transfer + Nama Lengkap Anak + NISN + Mata Pelajaran yang diaktifkan di chat ini agar kami bantu percepat pengecekannya ya.',
          },
          {
            type: 'wa_template',
            code: 'TPL-F03',
            title: 'Template Penjelasan E-Sertifikat Terkunci Menunggu Kurasi Panitia',
            triggerCondition: 'Saat peserta AKTIF_LUNAS bertanya kenapa sertifikat belum bisa diunduh',
            message:
              'Halo Ayah/Bunda, terima kasih telah mengonfirmasi. Status Tiket Final ananda sudah tercatat *AKTIF_LUNAS*.\n\nSaat ini tombol unduh E-Sertifikat Final masih terkunci sementara karena sedang dalam tahap:\n*"Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN)."*\n\nAturan ini diterapkan agar data nilai dan predikat juara yang tertera pada E-Sertifikat & QR Verifikasi benar-benar sah dan resmi dari Panitia Pusat. Begitu proses kurasi selesai disahkan Admin, tombol unduh akan terbuka otomatis dan kami infokan di Grup & Saluran WA Resmi ya, Ayah/Bunda.',
          },
          {
            type: 'wa_template',
            code: 'TPL-F04',
            title: 'Template Eskalasi ke Admin Pusat Manusia',
            triggerCondition: 'Saat ada kendala mutasi transfer, koreksi nama/NISN, reset kuota per mapel, atau komplain khusus',
            message:
              'Baik Ayah/Bunda, agar kendala ini dapat segera ditangani langsung di sistem database pusat, mohon bantu kirimkan data berikut dalam 1 pesan:\n- Nama Lengkap Anak:\n- NISN / Nomor Induk Siswa:\n- Mata Pelajaran Terkait:\n- Asal Sekolah & Kota:\n- No. WA Terdaftar:\n- Kendala / Lampiran Bukti Transfer:\n\nData ini segera saya teruskan ke *Tim Admin Pusat OSN 2026* untuk ditindaklanjuti secepatnya. Mohon ditunggu ya, Ayah/Bunda!',
          },
          {
            type: 'callout',
            tone: 'rule',
            title: 'SOP ESKALASI WA CS AI -> ADMIN MANUSIA (WAJIB DITERUSKAN)',
            lines: [
              'WAJIB ESKALASI KE ADMIN MANUSIA jika terjadi: (1) Verifikasi mutasi transfer / aktivasi manual AKTIF_LUNAS, (2) Koreksi salah ketik Nama Lengkap Anak, Sekolah, Kategori, atau NISN di database, (3) Permintaan Reset Kuota Ujian karena gangguan teknis berat/mati listrik, (4) Permintaan penawaran/diskon kolektif rombongan sekolah skala besar (>15 siswa), (5) Komplain bernada tinggi atau klaim transaksi ganda.',
              'DILARANG KERAS: Meminta PIN/OTP/Password mobile banking wali murid, memberikan rekening pribadi selain ' +
                rekening +
                ', atau menjanjikan Juara 1/2/3 sebelum penetapan resmi Admin Pusat.',
            ],
          },
        ],
      },
    ],
  };
}

export function buildExclusivePuspresnasKnowledgeDoc(
  cfg: KnowledgeDocConfigInput = {}
): KnowledgePdfDocument {
  const rekening = String(cfg.rekeningPembayaran || 'BCA 555-512-4926 A/N ATMA').trim();
  const waAdmin = formatWaDisplay(cfg.waAdminFinal);
  const issuedDate = formatDateId(cfg.generatedDateLabel);

  return {
    id: 'pembayaran-exclusive-puspresnas',
    fileName: 'Knowledge_Base_WA_CS_AI_Pembayaran_Exclusive_Puspresnas_OSN_2026.pdf',
    docCode: 'KB-CSAI/PUSPRESNAS-EXC/2026/02',
    version: 'Versi 2.1 (Master RAG & SOP Layanan Exclusive - Per Siswa Per Mapel)',
    issuedDate,
    badgeText: 'DOKUMEN PENGETAHUAN RESMI WA CS AI - MODUL 02',
    title: 'KNOWLEDGE BASE WA CS AI: PEMBAYARAN EXCLUSIVE DOKUMEN RESMI PUSPRESNAS (RP 199.000 / SISWA / MAPEL)',
    subtitle:
      'Panduan Super Detail, Super Lengkap & Super Rinci Pengesahan Surat Keterangan Kurasi & Laporan Analisis Per Siswa Per Mapel - ATMA OSN 2026',
    audience: 'WhatsApp CS AI Agent, Tim Closing & Admin Penerbitan Dokumen Pusat',
    institution: 'LEMBAGA KURSUS DAN PELATIHAN (LKP) PRESTASI NUSANTARA - PLATFORM ATMA',
    legalLine:
      'Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023 | SK Kemenkumham AHU-051647.AH.01.30.Tahun 2023 | NPSN: K9997632',
    keyFacts: [
      { label: 'Harga Closing Exclusive', value: 'Rp 199.000 / siswa / mapel (Paket 2 Dokumen PDF)' },
      { label: 'Syarat Kelayakan Utama', value: 'Peserta AKTIF_LUNAS pada mapel terkait (Rp 99.000/siswa/mapel)' },
      { label: 'Syarat Data Wajib', value: 'Input & Sinkronisasi NISN (4-20 digit) + Pilih Mapel' },
      { label: 'Isi Paket Per Mapel (7 Hal.)', value: 'Surat Keterangan (2 Hal.) + Laporan Analisis (5 Hal.)' },
      { label: 'Rekening Resmi Pembayaran', value: rekening },
      { label: 'Jalur Konfirmasi & Pengiriman', value: `WhatsApp Admin Pusat (${waAdmin}) - PDF Bersih Per Mapel` },
    ],
    chapters: [
      {
        number: 'BAB 1',
        title: 'ATURAN EMAS WA CS AI & PENGENALAN LAYANAN EXCLUSIVE PUSPRESNAS (RP 199.000 / SISWA / MAPEL)',
        summary:
          'Memahami hakikat, syarat akses per siswa per mapel, kedudukan administratif, transparansi lembaga, dan batasan komunikasi mutlak bagi WA CS AI dalam menjelaskan Layanan Exclusive Dokumen Resmi Puspresnas.',
        blocks: [
          {
            type: 'callout',
            tone: 'rule',
            title: 'GUARDRAIL MUTLAK WA CS AI UNTUK LAYANAN EXCLUSIVE PUSPRESNAS',
            lines: [
              '1. Biaya Closing Layanan Exclusive Dokumen Resmi Puspresnas adalah TEPAT Rp 199.000 PER SISWA PER MAPEL (IDR 199.000 / siswa / mapel). Contoh: 1 siswa 1 mapel = Rp 199.000; 1 siswa 2 mapel = Rp 398.000. Pembayaran hanya ke ' +
                rekening +
                ' dengan konfirmasi langsung ke WhatsApp Admin Pusat (' +
                waAdmin +
                ').',
              '2. Layanan ini bersifat OPSIONAL & EKSKLUSIF khusus bagi peserta yang SUDAH berstatus AKTIF_LUNAS pada mata pelajaran terkait (sudah menyelesaikan Tiket Babak Final Rp 99.000 per siswa per mapel).',
              '3. Setiap dokumen PDF (Surat Keterangan 2 Hal. + Laporan Analisis 5 Hal.) diterbitkan KHUSUS PER SISWA PER MAPEL sesuai mata pelajaran yang dipilih pada Modal Preview & Form Konfirmasi Closing. Di Dashboard Peserta hanya tampil Preview Layar Non-Unduhan ber-Anti-Screenshot Shield & Watermark; file PDF bersih diterbitkan khusus oleh Admin Pusat setelah verifikasi Rp 199.000 per mapel.',
              '4. TRANSPARANSI & ETIKA: DILARANG memberikan klaim palsu seperti "pasti 100% langsung diterima sekolah negeri tanpa seleksi". Jelaskan secara jujur dan profesional bahwa dokumen ini adalah Surat Keterangan, Rekomendasi Kurasi Portofolio ke sistem SIMT/Puspresnas, dan Laporan Analisis Akademik resmi dari LKP Prestasi Nusantara (berizin Kemendikbudristek & SK Kemenkumham RI) yang memperkuat kelengkapan berkas PPDB/SPMB Jalur Prestasi & kurasi portofolio sesuai ketentuan instansi tujuan.',
              '5. SELALU pastikan peserta telah mengisi NISN / Nomor Induk Siswa (4-20 karakter) dan memilih Mata Pelajaran dengan benar sebelum konfirmasi closing karena NISN dan Mata Pelajaran langsung dicetak pada kedua dokumen PDF resmi.',
            ],
          },
          {
            type: 'subheading',
            title: '1.1 Mengapa Layanan Dokumen Exclusive Puspresnas Hadir untuk Peserta Closing?',
          },
          {
            type: 'paragraph',
            text: 'Banyak orang tua dan guru pembimbing membutuhkan bukti prestasi yang jauh lebih komprehensif daripada sekadar selembar E-Sertifikat biasa — terutama saat melengkapi berkas pendaftaran PPDB/SPMB Jalur Prestasi, mengajukan kurasi portofolio prestasi nasional (SIMT / Puspresnas), mengajukan beasiswa prestasi, ataupun melakukan pemetaan diagnostik kemampuan akademik anak secara terukur per bidang studi.',
          },
          {
            type: 'paragraph',
            text: 'Oleh karena itu, Panitia Pusat ATMA OSN 2026 & LKP Prestasi Nusantara menyediakan Layanan Exclusive Dokumen Resmi Puspresnas senilai Rp 199.000 PER SISWA PER MAPEL yang mencakup 2 dokumen terpersonalisasi otomatis dari data server CBT untuk mata pelajaran yang dipilih (total 7 halaman resmi): (1) Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa (2 halaman), dan (2) Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa (5 halaman).',
          },
          {
            type: 'table',
            title: 'Tabel 1.1 Ringkasan Identitas & Persyaratan Layanan Exclusive Puspresnas',
            headers: ['Parameter Layanan', 'Ketentuan Resmi Sistem ATMA OSN 2026'],
            colWidths: [34, 66],
            rows: [
              ['Nama Program', 'Layanan Exclusive Dokumen Resmi Puspresnas (Surat Keterangan + Laporan Analisis) - Per Siswa Per Mapel'],
              ['Harga Closing Resmi', 'Rp 199.000 PER SISWA PER MAPEL (IDR 199.000 / siswa / mapel)'],
              ['Syarat Status Akun', 'WAJIB sudah berstatus AKTIF_LUNAS pada mapel terkait (sudah Closing Tiket Babak Final Rp 99.000 / siswa / mapel)'],
              ['Syarat Identitas Wajib', 'NISN / Nomor Induk Siswa terisi valid (4-20 karakter) + Mata Pelajaran pilihan terverifikasi'],
              ['Mode di Dashboard Siswa', 'Preview Layar Non-Unduhan per mapel + Proteksi Anti-Screenshot Shield + Forensic Watermark'],
              ['Penerbitan File PDF Resmi', 'Eksklusif melalui Dashboard Admin Pusat (per siswa per mapel) -> dikirimkan file PDF bersih siap cetak ke WA Wali/Peserta'],
              ['Rekening Resmi Pembayaran', rekening],
              ['Jalur Konfirmasi Closing', 'Form Tab "Konfirmasi Closing" di Modal Preview (otomatis memuat Mata Pelajaran) -> WhatsApp Admin Pusat (' + waAdmin + ')'],
            ],
          },
        ],
      },
      {
        number: 'BAB 2',
        title: 'BEDAH SUPER RINCI ISI, FUNGSI & BENEFIT KEDUA DOKUMEN RESMI (TOTAL 7 HALAMAN)',
        summary:
          'Uraian mendalam halaman demi halaman mengenai isi data auto-fill, fungsi legal-akademik, tabel skala psikometri resmi, dan manfaat konkret dari Dokumen #1 (2 Halaman) dan Dokumen #2 (5 Halaman).',
        blocks: [
          {
            type: 'subheading',
            title: '2.1 DOKUMEN #1: Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa (2 Halaman)',
          },
          {
            type: 'paragraph',
            text: 'Dokumen #1 berfungsi sebagai dokumen legalitas keikutsertaan resmi, verifikasi identitas prestasi siswa, serta surat rekomendasi kurasi portofolio ke sistem Pusat Prestasi Nasional (Puspresnas / SIMT). Seluruh kolom identitas dan capaian pada dokumen ini terisi secara otomatis (auto-fill) langsung dari rekaman database server ATMA OSN 2026 sehingga terjamin akurasinya.',
          },
          {
            type: 'table',
            title: 'Tabel 2.1 Rincian Field Data Otomatis pada Dokumen #1 (Surat Keterangan - 2 Halaman)',
            headers: ['Kolom Data Resmi', 'Sumber & Format Pengisian Otomatis Sistem'],
            colWidths: [32, 68],
            rows: [
              ['Nama Lengkap Siswa', 'Tercetak huruf kapital penuh sesuai database resmi peserta (sinkron dengan E-Sertifikat).'],
              ['NISN / Nomor Induk Siswa', 'Diambil langsung dari input wajib NISN peserta yang telah divalidasi & disimpan di sistem.'],
              ['Asal Sekolah & Kota', 'Nama Sekolah lengkap disertai Kabupaten/Kota domisili sekolah.'],
              ['Kategori Jenjang', 'KATEGORI A (PAUD/TK), KATEGORI B (SD/MI), atau KATEGORI C (SMP/MTs).'],
              ['Kode Referensi / ID Peserta', 'Kombinasi resmi Token Akses & ID Siswa (contoh: OSN-XXXXXX / STU-XXXXXX).'],
              ['Bidang / Mata Pelajaran', 'Mata pelajaran olimpiade yang diikuti peserta (B. Indonesia, Matematika, IPA, B. Inggris).'],
              ['Capaian Skor & Predikat', 'Skor Akhir (Skala 0-100, rincian Jumlah Benar & Jumlah Salah) serta Predikat Juara resmi (JUARA 1 / JUARA 2 / JUARA 3 hanya bila telah ditetapkan Admin Pusat; bila belum, tertulis "-").'],
              ['Nomor Seri Sertifikat / Piagam', 'Kode seri resmi unik terstruktur: OSN/{KODE_BABAK}/{KODE_KATEGORI}/2026/{TOKEN}.'],
            ],
          },
          {
            type: 'bullets',
            title: '6 Benefit Konkret Dokumen #1 (Surat Keterangan & Rekomendasi Kurasi):',
            items: [
              'Memperkuat kelengkapan berkas pendaftaran PPDB / SPMB Jalur Prestasi saat mendaftar ke jenjang sekolah berikutnya (SD ke SMP, SMP ke SMA/SMK unggulan).',
              'Memudahkan proses verifikasi kurasi prestasi nasional pada sistem SIMT / Pusat Prestasi Nasional (Puspresnas) sesuai persyaratan data identitas (NISN, nomor seri piagam, dan skor terverifikasi).',
              'Mendukung pengajuan beasiswa prestasi akademik maupun penghargaan siswa berprestasi di sekolah/daerah.',
              'Menjadi bukti portofolio resmi tervalidasi yang meningkatkan kredibilitas rekam jejak akademik anak sejak dini.',
              'Menghindari penolakan administratif akibat dokumen prestasi yang tidak mencantumkan NISN, legalitas penyelenggara, atau nomor seri piagam.',
              'Dapat dicetak rapi untuk arsip fisik map prestasi siswa dan dilampirkan pada dokumen rapor/portofolio sekolah.',
            ],
          },
          {
            type: 'subheading',
            title: '2.2 DOKUMEN #2: Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa (5 Halaman)',
          },
          {
            type: 'paragraph',
            text: 'Dokumen #2 adalah laporan diagnostik akademik & psikometri terukur sepanjang 5 halaman yang memetakan performa siswa berdasarkan log pengerjaan ujian CBT secara objektif. Dokumen ini memuat profil identitas peserta, cohort babak ujian, tabel metrik psikometri 5 bidang studi (Matematika, IPA/Sains, Bahasa Indonesia, Bahasa Inggris, dan IPS), serta halaman transkrip predikat capaian akademik.',
          },
          {
            type: 'table',
            title: 'Tabel 2.2 Metrik Psikometri & Transkrip pada Dokumen #2 (5 Halaman)',
            headers: ['Indikator Analisis', 'Penjelasan & Manfaat Diagnostiknya'],
            colWidths: [28, 72],
            rows: [
              ['Jawaban Benar & Salah', 'Rincian objektif jumlah soal yang berhasil dijawab tepat dibandingkan soal yang masih keliru per mata pelajaran.'],
              ['Skor Neto (Skala 0-100)', 'Nilai akhir terukur hasil evaluasi CBT pada setiap bidang studi yang diikuti peserta.'],
              ['Durasi / Latensi Pengerjaan', 'Catatan waktu pengerjaan aktual siswa (menit & detik) untuk mengukur kelancaran, ketangkasan berpikir, serta manajemen waktu anak.'],
              ['Tingkat Presisi (%)', 'Persentase akurasi jawaban (Benar / Total Dijawab x 100%) guna membedakan antara anak yang menjawab teliti vs terburu-buru.'],
              ['Klasifikasi Kompetensi', 'Pengelompokan mutu capaian kognitif (A+, A, B+, B, C) berdasarkan standar rubrik evaluasi ATMA OSN 2026.'],
              ['Transkrip Predikat Akademik', 'Halaman transkrip resmi (Halaman 3) berisi ringkasan capaian & rekomendasi pembinaan per bidang studi.'],
            ],
          },
          {
            type: 'table',
            title: 'Tabel 2.3 Skala Klasifikasi Psikometri Resmi ATMA OSN 2026',
            headers: ['Rentang Skor', 'Klasifikasi Kompetensi', 'Predikat Transkrip Resmi', 'Makna Pedagogis'],
            colWidths: [16, 22, 26, 36],
            rows: [
              ['95 - 100', 'Istimewa (A+)', 'A+ | Sangat Memuaskan', 'Penguasaan konsep & penalaran HOTS sangat unggul, siap kompetisi tingkat lanjut.'],
              ['85 - 94', 'Sangat Baik (A)', 'A | Sangat Memuaskan', 'Pemahaman konsep sangat kuat dan stabil dengan presisi jawaban tinggi.'],
              ['70 - 84', 'Kompeten (B+)', 'B+ | Memenuhi Syarat Lolos', 'Melampaui ambang batas kelulusan nasional (Passing Grade >= 70).'],
              ['50 - 69', 'Cukup (B)', 'B | Perlu Penguatan Konsep', 'Memahami dasar materi, perlu latihan soal terstruktur pada topik menantang.'],
              ['< 50', 'Dasar (C)', 'C | Pembinaan Lanjutan', 'Memerlukan pendampingan belajar intensif & penguatan fondasi materi inti.'],
            ],
          },
          {
            type: 'bullets',
            title: '5 Benefit Konkret Dokumen #2 (Laporan Analisis Hasil & Pemetaan Capaian):',
            items: [
              'Membantu orang tua mengenali bakat unggulan anak serta bidang mata pelajaran yang paling potensial untuk dikembangkan.',
              'Memberikan peta diagnostik akurat bagi guru pembimbing/les untuk menentukan fokus materi pembinaan menuju kompetisi tingkat berikutnya.',
              'Mengukur kecepatan berpikir (latensi) dan ketelitian (presisi) anak dalam mengerjakan soal berbatas waktu (CBT).',
              'Menjadi dokumen transkrip capaian akademik pendukung portofolio belajar siswa yang sistematis dan berbasis data nyata.',
              'Meningkatkan motivasi belajar anak karena kemajuan akademik terlihat jelas dan terukur, bukan sekadar angka nilai tunggal.',
            ],
          },
        ],
      },
      {
        number: 'BAB 3',
        title: 'PILIHAN PAKET & PERBANDINGAN TIKET FINAL (RP 99.000) VS EXCLUSIVE PUSPRESNAS (RP 199.000)',
        summary:
          'Referensi cepat bagi WA CS AI agar tidak pernah salah membedakan fasilitas Tiket Final Rp 99.000 dengan Paket Exclusive Dokumen Puspresnas Rp 199.000.',
        blocks: [
          {
            type: 'subheading',
            title: '3.1 Pilihan Paket Resmi & Simulasi Perhitungan (Rp 199.000 Per Siswa Per Mapel)',
          },
          {
            type: 'bullets',
            title: '3 Pilihan Paket Per Siswa Per Mapel (Rekomendasi Utama: Paket Lengkap):',
            items: [
              'PAKET #1 (PALING DIREKOMENDASIKAN - NILAI TERBAIK): Paket Lengkap Dokumen Puspresnas Per Siswa Per Mapel (Surat Keterangan 2 Halaman + Laporan Analisis 5 Halaman = Total 7 Halaman Resmi khusus 1 mapel terpilih) - Biaya Closing Rp 199.000 / siswa / mapel.',
              'PAKET #2: Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa (2 Halaman - Per Siswa Per Mapel).',
              'PAKET #3: Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa (5 Halaman - Per Siswa Per Mapel).',
            ],
          },
          {
            type: 'table',
            title: 'Tabel 3.0 Simulasi Biaya Exclusive Puspresnas (Rp 199.000 Per Siswa Per Mapel)',
            headers: ['Skenario Pemesanan Dokumen', 'Rumus Biaya', 'Total Resmi', 'Jumlah File PDF Diterbitkan'],
            colWidths: [28, 22, 18, 32],
            rows: [
              ['1 Siswa x 1 Mata Pelajaran', '1 x 1 x Rp 199.000', 'Rp 199.000', '1 Set (2 file PDF / 7 hal.) utk 1 mapel'],
              ['1 Siswa x 2 Mata Pelajaran', '1 x 2 x Rp 199.000', 'Rp 398.000', '2 Set (4 file PDF / 14 hal.) terpisah per mapel'],
              ['2 Siswa x 1 Mata Pelajaran', '2 x 1 x Rp 199.000', 'Rp 398.000', '2 Set (1 set per siswa pada mapel pilihan)'],
              ['2 Siswa x 2 Mata Pelajaran', '2 x 2 x Rp 199.000', 'Rp 796.000', '4 Set (terpersonalisasi per siswa & per mapel)'],
            ],
          },
          {
            type: 'callout',
            tone: 'info',
            title: 'TIPS KOMUNIKASI WA CS AI SAAT MENJELASKAN PILIHAN PAKET',
            lines: [
              'Arahkan orang tua pada opsi Paket Lengkap (Surat Keterangan + Laporan Analisis) Rp 199.000 per siswa per mapel karena dalam satu kali pengesahan mapel sudah memperoleh kedua dokumen lengkap (total 7 halaman) yang saling melengkapi untuk keperluan PPDB/SPMB, kurasi portofolio, sekaligus evaluasi belajar anak. Jika anak ikut 2 mapel dan hanya ingin menerbitkan dokumen untuk 1 mapel terbaiknya saja (Rp 199.000), sangat diperbolehkan!',
            ],
          },
          {
            type: 'subheading',
            title: '3.2 Tabel Perbandingan Komprehensif: Tiket Final (Rp 99.000) vs Exclusive Puspresnas (Rp 199.000)',
          },
          {
            type: 'table',
            title: 'Tabel 3.1 Perbandingan Lengkap Kedua Layanan Resmi ATMA OSN 2026 (Per Siswa Per Mapel)',
            headers: ['Aspek Perbandingan', 'Tiket Babak Final (Rp 99.000)', 'Exclusive Puspresnas (Rp 199.000)'],
            colWidths: [26, 37, 37],
            rows: [
              ['Nominal & Satuan Resmi', 'Rp 99.000 PER SISWA PER MAPEL', 'Rp 199.000 PER SISWA PER MAPEL'],
              ['Sifat Program', 'Wajib bagi peserta yang ingin ikut Babak Final & unduh E-Sertifikat pada mapel terkait', 'Opsional & Eksklusif khusus peserta yang SUDAH Closing (AKTIF_LUNAS) pada mapel terkait'],
              ['Rekening Pembayaran', rekening, rekening],
              ['Syarat NISN & Mapel', 'Wajib input NISN + sebutkan mapel sebelum closing', 'Wajib input NISN + pilih mapel agar tercetak resmi pada kedua dokumen PDF'],
              ['Akses Ujian Babak Final', 'TERMASUK (Membuka Ujian Babak Final + kuota 2x/mapel)', 'Sudah terbuka dari tahap Tiket Final mapel terkait'],
              ['E-Sertifikat Ber-QR', 'TERMASUK (Terbuka setelah pengesahan juara/kurasi Admin)', 'Sudah termasuk di tahap Tiket Final'],
              ['2 Bonus Eksklusif Closing', 'TERMASUK GRATIS (OSN Playbook + Bank Soal Strategi Juara)', 'Sudah terbuka sejak status AKTIF_LUNAS'],
              ['Surat Keterangan Kurasi (2 Hal.)', 'Hanya Preview Layar (Non-Unduhan, ber-watermark & anti-screenshot)', 'TERMASUK FILE PDF RESMI BERSIH SIAP CETAK per siswa per mapel (Admin Pusat)'],
              ['Laporan Analisis Akademik (5 Hal.)', 'Hanya Preview Layar (Non-Unduhan, ber-watermark & anti-screenshot)', 'TERMASUK FILE PDF RESMI BERSIH SIAP CETAK per siswa per mapel (Admin Pusat)'],
              ['Jalur Konfirmasi Resmi', 'Form Google (' + OFFICIAL_CONFIRM_FORM + ') / WA Admin', 'Tab Konfirmasi Closing di Modal Preview -> langsung WhatsApp Admin Pusat'],
              ['Cara Pengiriman Dokumen', 'Akses & unduh mandiri di Portal (setelah kurasi)', 'Diverifikasi & dikirimkan langsung oleh Admin Pusat ke WA Wali/Peserta'],
            ],
          },
        ],
      },
      {
        number: 'BAB 4',
        title: 'PANDUAN PREVIEW LAYAR, PROTEKSI ANTI-SCREENSHOT & SOP PEMBAYARAN RP 199.000',
        summary:
          'Tata cara membuka preview dokumen di dashboard peserta, alasan teknis sistem Anti-Screenshot Shield, serta 7 langkah lengkap pengesahan dan pembayaran Exclusive Puspresnas.',
        blocks: [
          {
            type: 'subheading',
            title: '4.1 Cara Melihat Preview Dokumen Resmi Puspresnas di Dashboard Peserta',
          },
          {
            type: 'steps',
            title: 'Langkah Membuka Mode Preview Layar (Khusus Peserta AKTIF_LUNAS)',
            steps: [
              {
                stepTitle: 'Pastikan Status Akun Sudah AKTIF_LUNAS',
                detail:
                  'Buka Portal Utama ATMA -> klik tombol emas "Klaim Bonus Eksklusif Peserta Closing" (atau melalui Modal Bukti Ujian setelah menyelesaikan ujian) -> verifikasi Nama Anak & Nomor WA Terdaftar.',
              },
              {
                stepTitle: 'Klik Tombol "Dokumen Puspresnas (Rp 199.000)"',
                detail:
                  'Pilih salah satu tombol cepat: "Surat Keterangan (2 Hal.)" atau "Laporan Analisis (5 Hal.)" untuk langsung membuka Modal Preview Dokumen Resmi Puspresnas.',
              },
              {
                stepTitle: 'Gunakan Kontrol Baca & Pelajari Fungsi-Benefitnya',
                detail:
                  'Di panel kiri tersedia tombol pindah halaman (Per Halaman / Semua) dan pilihan zoom (Utuh / Nyaman / Besar). Di panel kanan tersedia 2 tab: Tab "Fungsi & Benefit" untuk membaca detail manfaat kedua dokumen, serta Tab "Konfirmasi Closing" untuk input NISN dan mengajukan pengesahan ke WA Admin.',
              },
            ],
          },
          {
            type: 'subheading',
            title: '4.2 Penjelasan Sistem Keamanan Anti-Screenshot & Forensic Watermark',
          },
          {
            type: 'callout',
            tone: 'warning',
            title: 'MENGAPA PREVIEW DOKUMEN TIDAK BISA DI-SCREENSHOT ATAU DIUNDUH PESERTA?',
            lines: [
              '1. Mode di dashboard peserta adalah "Preview Layar - Non-Unduhan" untuk memastikan orang tua dapat memeriksa terlebih dahulu kebenaran ejaan nama, NISN, sekolah, skor, dan struktur dokumen sebelum melakukan pembayaran pengesahan Rp 199.000.',
              '2. Layar preview dilindungi Proteksi Anti-Screenshot Shield dan Forensic Watermark otomatis. Jika sistem mendeteksi tombol PrintScreen, shortcut tangkapan layar (Cmd/Ctrl+Shift+3/4/5/S), Print/Save (Ctrl+P/Ctrl+S), DevTools (F12), atau perpindahan fokus jendela, tampilan dokumen otomatis ditutup tirai pelindung.',
              '3. Fitur pengunduhan PDF Resmi Bersih (tanpa watermark preview, resolusi cetak penuh) hanya dibuka khusus di Dashboard Admin Pusat agar setiap dokumen resmi yang beredar benar-benar terverifikasi lunas dan sah dikeluarkan oleh Panitia Pusat LKP Prestasi Nusantara.',
            ],
          },
          {
            type: 'subheading',
            title: '4.3 SOP 7 Langkah Pembayaran & Penerbitan Dokumen Exclusive Puspresnas (Rp 199.000)',
          },
          {
            type: 'steps',
            title: 'Alur Lengkap Pengesahan Exclusive Puspresnas (Rp 199.000)',
            steps: [
              {
                stepTitle: 'Langkah 1 - Periksa Kesesuaian Data pada Mode Preview',
                detail:
                  'Tinjau halaman Preview Surat Keterangan (2 Hal.) dan Laporan Analisis (5 Hal.). Pastikan Nama Lengkap Anak, Asal Sekolah, Kategori Jenjang, Bidang Lomba, dan Skor sudah akurat.',
              },
              {
                stepTitle: 'Langkah 2 - Buka Tab "Konfirmasi Closing" & Input NISN Wajib',
                detail:
                  'Klik tab "Konfirmasi Closing" di sisi kanan modal preview. Masukkan NISN / Nomor Induk Siswa (4-20 digit angka/huruf tanpa simbol) lalu tekan tombol simpan/terapkan NISN. Sistem otomatis menyimpan NISN ke database pusat dan langsung memperbarui isi preview dokumen.',
              },
              {
                stepTitle: 'Langkah 3 - Pilih Paket Dokumen (Rekomendasi: Paket Lengkap Rp 199.000)',
                detail:
                  'Pilih paket "Paket Lengkap Dokumen Puspresnas (Surat Keterangan + Laporan Analisis)" agar mendapatkan kedua dokumen (total 7 halaman resmi) dalam satu kali pembayaran.',
              },
              {
                stepTitle: 'Langkah 4 - Lakukan Transfer Resmi Rp 199.000 ke Rekening Panitia',
                detail:
                  'Transfer tepat sebesar Rp 199.000 (IDR 199.000) ke satu-satunya rekening resmi panitia: ' +
                  rekening +
                  ' (bisa dari BCA, bank lain via BI-FAST/transfer antarbank, maupun e-wallet). Simpan bukti transfer dengan jelas.',
              },
              {
                stepTitle: 'Langkah 5 - Klik Tombol "Konfirmasi Closing (Rp 199.000) -> WA"',
                detail:
                  'Sistem otomatis menyusun pesan konfirmasi resmi yang sudah berisi Nama Peserta, NISN/ID, Asal Sekolah, Kategori, Kode Token, No. WA Akun, Paket Pilihan, dan Nominal Closing Rp 199.000, lalu mengarahkan langsung ke WhatsApp Admin Pusat (' +
                  waAdmin +
                  ').',
              },
              {
                stepTitle: 'Langkah 6 - Lampirkan Bukti Transfer pada Chat WhatsApp Admin',
                detail:
                  'Kirim pesan otomatis tersebut bersama foto/screenshot bukti transfer Rp 199.000. Tambahkan catatan khusus bila ada permintaan koreksi kecil ejaan sekolah/kota sebelum dokumen diterbitkan.',
              },
              {
                stepTitle: 'Langkah 7 - Verifikasi Admin & Pengiriman File PDF Resmi Bersih',
                detail:
                  'Tim Admin Pusat memverifikasi mutasi pembayaran Rp 199.000 dan mengecek kelengkapan NISN serta hasil ujian. Setelah sah, Admin mengunduh file PDF resmi bersih (Surat Keterangan 2 Halaman + Laporan Analisis 5 Halaman tanpa watermark preview) dari Dashboard Admin Pusat dan mengirimkannya langsung ke WhatsApp Wali/Peserta siap cetak maupun arsip digital!',
              },
            ],
          },
        ],
      },
      {
        number: 'BAB 5',
        title: 'MATRIX FAQ SUPER LENGKAP PEMBAYARAN EXCLUSIVE PUSPRESNAS (20+ Q&A)',
        summary:
          'Jawaban standar WA CS AI untuk seluruh pertanyaan kritis orang tua seputar biaya Rp 199.000, kegunaan PPDB/SIMT, keamanan preview, NISN, waktu pengiriman, dan teknis penerbitan.',
        blocks: [
          {
            type: 'qa',
            code: 'FAQ-P01',
            question: 'Apakah pembayaran Exclusive Puspresnas Rp 199.000 ini WAJIB untuk semua peserta?',
            answer:
              'Tidak wajib, Ayah/Bunda. Layanan Exclusive Dokumen Resmi Puspresnas (Rp 199.000) bersifat OPSIONAL dan eksklusif bagi peserta yang sudah Closing (AKTIF_LUNAS) yang menginginkan dokumen legalitas portofolio lengkap: Surat Keterangan & Rekomendasi Kurasi Puspresnas (2 halaman) + Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa (5 halaman).',
          },
          {
            type: 'qa',
            code: 'FAQ-P02',
            question: 'Mengapa saya harus membayar Rp 99.000 dulu baru bisa mengambil paket Rp 199.000?',
            answer:
              'Karena Rp 99.000 adalah Tiket Babak Final (membuka akses Ujian Final, E-Sertifikat Resmi, dan 2 Bonus Closing senilai Rp 1 juta), sehingga akun ananda berstatus AKTIF_LUNAS dan memiliki rekam jejak finalis resmi. Paket Rp 199.000 adalah layanan penerbitan 2 dokumen lanjutan resmi (total 7 halaman) berdasarkan data resmi peserta Closing tersebut.',
          },
          {
            type: 'qa',
            code: 'FAQ-P03',
            question: 'Apa saja isi yang saya dapatkan dari pembayaran Rp 199.000?',
            answer:
              'Ayah/Bunda akan menerima 2 file PDF Resmi Bersih siap cetak & siap unggah portofolio (total 7 halaman): (1) Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa (2 halaman, memuat identitas, NISN, skor, nomor seri piagam & rekomendasi kurasi), dan (2) Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa (5 halaman, memuat analisis psikometri 5 bidang studi, latensi, presisi, klasifikasi A+ s.d. C & transkrip akademik).',
          },
          {
            type: 'qa',
            code: 'FAQ-P04',
            question: 'Kenapa di dashboard peserta tidak ada tombol download dan layarnya gelap saat mau di-screenshot?',
            answer:
              'Betul Ayah/Bunda, tampilan di dashboard peserta memang dirancang khusus sebagai "Preview Layar Non-Unduhan" dengan sistem Anti-Screenshot Shield & Watermark untuk melindungi keaslian dokumen resmi sebelum pengesahan. Setelah konfirmasi pembayaran Rp 199.000 diverifikasi, Admin Pusat akan mengirimkan langsung file PDF resmi yang bersih, tajam, dan siap cetak ke WhatsApp Ayah/Bunda.',
          },
          {
            type: 'qa',
            code: 'FAQ-P05',
            question: 'Apakah dokumen ini bisa digunakan untuk PPDB / SPMB Jalur Prestasi dan kurasi SIMT Puspresnas?',
            answer:
              'Ya! Surat Keterangan & Rekomendasi Kurasi dirancang khusus untuk memperkuat kelengkapan berkas PPDB/SPMB Jalur Prestasi serta mempermudah proses verifikasi kurasi portofolio prestasi ke sistem SIMT/Puspresnas karena memuat lengkap NISN, asal sekolah, nomor seri piagam, skor terverifikasi, serta legalitas LKP Prestasi Nusantara. Adapun penerimaan akhir tetap mengikuti persyaratan & kuota masing-masing sekolah/dinas pendidikan tujuan.',
          },
          {
            type: 'qa',
            code: 'FAQ-P06',
            question: 'Jika anak saya ikut 2 mata pelajaran (misal Matematika & Bahasa Indonesia), apakah Rp 199.000 mencakup keduanya?',
            answer:
              'Tidak, Ayah/Bunda. Biaya pengesahan Dokumen Resmi Puspresnas sebesar Rp 199.000 berlaku PER SISWA PER MAPEL karena Surat Keterangan (2 hal.) dan Laporan Analisis (5 hal.) diterbitkan spesifik per bidang mata pelajaran yang dipilih. Jika ingin menerbitkan dokumen untuk 1 mapel pilihan saja biayanya Rp 199.000 (mapel lain di luar paket ditandai "Di Luar Paket Mapel Ini"), sedangkan jika ingin kedua mapel sekaligus masing-masing mendapatkan 1 set dokumen resmi terpisah dengan total Rp 398.000.',
          },
          {
            type: 'qa',
            code: 'FAQ-P07',
            question: 'Apakah saya bisa memesan paket Rp 199.000 sebelum anak selesai mengerjakan Ujian Babak Final?',
            answer:
              'Ayah/Bunda dapat melihat preview-nya sejak status akun AKTIF_LUNAS. Namun agar skor & analisis pada Surat Keterangan dan Laporan Analisis mencerminkan hasil Babak Final terbaik ananda, kami sarankan penerbitan file PDF final dilakukan setelah ananda menyelesaikan Ujian Babak Final (dan bila memungkinkan setelah pengesahan kurasi panitia agar predikat juara resmi juga tercetak lengkap).',
          },
          {
            type: 'qa',
            code: 'FAQ-P08',
            question: 'Kenapa pada preview Surat Keterangan bagian "Predikat Juara" masih tertulis tanda strip (-)?',
            answer:
              'Tanda strip (-) muncul apabila Admin Pusat belum menetapkan predikat Juara 1, Juara 2, atau Juara 3 resmi pasca proses validasi dan kurasi peringkat nasional. Peserta tidak dapat mengubah predikat sendiri. Begitu Admin mengesahkan penetapan juara, dokumen otomatis terbarui mencantumkan predikat juara resmi.',
          },
          {
            type: 'qa',
            code: 'FAQ-P09',
            question: 'Bagaimana jika NISN yang saya masukkan sebelumnya salah ketik?',
            answer:
              'Sangat mudah diperbaiki sebelum dokumen diterbitkan! Ayah/Bunda dapat memperbarui NISN langsung di tab "Konfirmasi Closing" pada Modal Preview Dokumen Puspresnas lalu klik simpan/terapkan, atau informasikan NISN yang benar saat mengirim bukti transfer ke WhatsApp Admin Pusat agar langsung diperbaiki sebelum PDF resmi dicetak.',
          },
          {
            type: 'qa',
            code: 'FAQ-P10',
            question: 'Bagaimana bentuk pengiriman dokumen resminya? Apakah berupa file PDF atau dikirim lewat kurir fisik?',
            answer:
              'Dokumen resmi diterbitkan dan dikirimkan dalam format File PDF Resmi Resolusi Tinggi (siap cetak A4 maupun siap unggah digital untuk portal PPDB/SPMB dan kurasi online) langsung ke WhatsApp Wali/Peserta oleh Admin Pusat sehingga cepat, aman, tidak rusak di pengiriman, dan bisa dicetak kapan saja sesuai kebutuhan.',
          },
          {
            type: 'qa',
            code: 'FAQ-P11',
            question: 'Berapa lama file PDF resmi dikirimkan setelah saya transfer Rp 199.000?',
            answer:
              'Setelah pembayaran Rp 199.000 dan kelengkapan data (Nama Lengkap, NISN, Sekolah, Hasil Ujian) terverifikasi oleh Tim Admin Pusat, file PDF resmi akan segera diproses dan dikirimkan langsung melalui WhatsApp resmi panitia pada jam layanan verifikasi.',
          },
          {
            type: 'qa',
            code: 'FAQ-P12',
            question: 'Ke rekening mana pembayaran Rp 199.000 ditransfer?',
            answer:
              'Sama seperti Tiket Final, satu-satunya rekening resmi penerimaan pembayaran Exclusive Puspresnas adalah ' +
              rekening +
              ' dengan nominal Rp 199.000. Hindari mentransfer ke rekening pribadi lain di luar atas nama ATMA.',
          },
          {
            type: 'qa',
            code: 'FAQ-P13',
            question: 'Apakah anak saya yang masih PAUD/TK juga bermanfaat mengambil Laporan Analisis 5 halaman?',
            answer:
              'Sangat bermanfaat, Ayah/Bunda! Untuk usia dini (PAUD/TK) maupun SD awal, Laporan Analisis membantu orang tua memahami secara objektif tingkat ketelitian (presisi), kecepatan merespons soal (latensi), serta kecenderungan bakat literasi/numerasi anak sejak dini, sementara Surat Keterangannya menjadi arsip awal portofolio prestasi ananda.',
          },
          {
            type: 'qa',
            code: 'FAQ-P14',
            question: 'Bagaimana jika saya memiliki 2 anak atau 1 anak ikut 2 mapel yang ingin mengambil Paket Exclusive Puspresnas?',
            answer:
              'Biaya pengesahan Rp 199.000 berlaku PER SISWA PER MAPEL karena setiap set dokumen (2 halaman Surat Keterangan + 5 halaman Laporan Analisis) dipersonalisasi khusus untuk 1 nama siswa, 1 NISN, dan 1 mata pelajaran spesifik. Jadi 2 anak masing-masing 1 mapel = Rp 398.000, atau 1 anak untuk 2 mapel = Rp 398.000 (wajib mencantumkan rincian Nama, NISN & Mata Pelajaran saat konfirmasi ke WA Admin).',
          },
          {
            type: 'qa',
            code: 'FAQ-P15',
            question: 'Apakah data NISN dan nilai anak saya aman jika dimasukkan ke sistem?',
            answer:
              'Sangat aman. Seluruh pengelolaan data peserta mematuhi Kebijakan Privasi & Perlindungan Data Peserta (UU PDP). Pada halaman pengumuman publik, kolom sensitif pribadi seperti Nomor WA, Alamat, Email, dan Token selalu disembunyikan secara otomatis.',
          },
        ],
      },
      {
        number: 'BAB 6',
        title: 'PLAYBOOK KOMUNIKASI PERSUASIF, OBJECTION HANDLING & TEMPLATE WA CS AI',
        summary:
          'Strategi edukatif tanpa memaksa, penanganan 6 keberatan paling sering soal paket Rp 199.000, serta kumpulan template WhatsApp siap pakai untuk konversi closing yang elegan dan terpercaya.',
        blocks: [
          {
            type: 'subheading',
            title: '6.1 Penanganan Keberatan (Objection Handling) Pembayaran Exclusive Rp 199.000',
          },
          {
            type: 'objection',
            code: 'OBJ-P01',
            customerSays: '"Kemarin kan sudah bayar Rp 99.000, kok sekarang ada Rp 199.000 lagi?"',
            strategy:
              'Apresiasi kelunasan Tiket Final -> tegaskan paket Rp 199.000 OPSIONAL (tidak wajib) -> jelaskan perbedaan fungsi dokumen lanjutan 7 halaman.',
            recommendedReply:
              'Betul sekali Ayah/Bunda, terima kasih atas partisipasi ananda di Babak Final! Perlu kami sampaikan bahwa Paket Exclusive Dokumen Puspresnas (Rp 199.000) ini bersifat *opsional* (tidak wajib). Dengan Rp 99.000 kemarin, ananda sudah berhak penuh mengikuti Babak Final, mendapat E-Sertifikat Resmi Ber-QR, dan 2 Bonus Eksklusif. Adapun paket Rp 199.000 ini disediakan khusus bagi orang tua yang menginginkan 2 dokumen tambahan tingkat lanjut (total 7 halaman): *Surat Keterangan & Rekomendasi Kurasi Puspresnas (2 hal.)* untuk memperkuat berkas PPDB/SPMB & kurasi SIMT, plus *Laporan Analisis Psikometri Capaian Akademik (5 hal.)* untuk pemetaan potensi belajar ananda.',
          },
          {
            type: 'objection',
            code: 'OBJ-P02',
            customerSays: '"Kan sudah dapat E-Sertifikat, buat apa lagi Surat Keterangan & Laporan Analisis?"',
            strategy:
              'Bandingkan fungsi E-Sertifikat (bukti umum) vs 2 Dokumen Exclusive (verifikasi kurasi NISN + diagnostik psikometri detail 5 halaman).',
            recommendedReply:
              'E-Sertifikat memang sudah sangat baik sebagai piagam penghargaan, Ayah/Bunda. Bedanya, pada seleksi PPDB/SPMB Jalur Prestasi, pengajuan beasiswa, atau kurasi portofolio SIMT/Puspresnas, pihak verifikator sering membutuhkan kelengkapan pendukung resmi yang mencantumkan NISN, rincian skor & nomor seri piagam dalam bentuk Surat Keterangan & Rekomendasi Kurasi (2 halaman). Ditambah lagi, Laporan Analisis (5 halaman) memberikan data diagnostik ketelitian (presisi), kecepatan (latensi), dan klasifikasi kompetensi A+ sampai C yang tidak tercantum di sertifikat biasa — sangat berguna untuk menyusun strategi belajar ananda ke depan.',
          },
          {
            type: 'objection',
            code: 'OBJ-P03',
            customerSays: '"Boleh nggak saya screenshot saja dari tampilan preview?"',
            strategy:
              'Jawab dengan ramah, sopan, tanpa menghakimi -> jelaskan sistem proteksi otomatis dan keuntungan mendapatkan file PDF resmi bersih beresolusi cetak.',
            recommendedReply:
              'Mohon maaf Ayah/Bunda, tampilan preview di dashboard memang dilindungi otomatis oleh sistem Anti-Screenshot Shield dan Watermark Forensik agar dokumen resmi tidak disalahgunakan sebelum pengesahan. Selain itu, hasil tangkapan layar tidak memiliki kualitas cetak A4 yang rapi dan tetap ber-watermark. Dengan pengesahan Rp 199.000, Ayah/Bunda akan menerima file *PDF Resmi Bersih (tanpa watermark, tajam & siap cetak)* untuk kedua dokumen sekaligus (7 halaman) yang sah diverifikasi panitia.',
          },
          {
            type: 'objection',
            code: 'OBJ-P04',
            customerSays: '"Apakah kalau ambil paket Rp 199.000 dijamin pasti masuk sekolah negeri jalur prestasi?"',
            strategy:
              'WAJIB jujur & kredibel (JANGAN overclaim) -> jelaskan nilai kuat dokumen sebagai penguat berkas resmi yang tervalidasi.',
            recommendedReply:
              'Kami selalu berkomitmen jujur dan transparan kepada orang tua, Ayah/Bunda. Penerimaan akhir PPDB/SPMB Jalur Prestasi sepenuhnya merupakan kewenangan sekolah dan dinas pendidikan tujuan sesuai kuota serta aturan daerah masing-masing. Peran Surat Keterangan & Rekomendasi Kurasi dari LKP Prestasi Nusantara (berizin resmi Kemendikbudristek & SK Kemenkumham RI) adalah *memperkuat legalitas, kelengkapan NISN, dan kredibilitas portofolio prestasi ananda* agar memenuhi standar verifikasi administratif dengan jauh lebih meyakinkan.',
          },
          {
            type: 'objection',
            code: 'OBJ-P05',
            customerSays: '"Bisa minta diskon atau bayar salah satu dokumen saja yang lebih murah?"',
            strategy:
              'Tegaskan kebijakan harga resmi tunggal Rp 199.000 -> tekankan bahwa memilih Paket Lengkap adalah opsi paling menguntungkan karena langsung dapat 2 dokumen (7 halaman).',
            recommendedReply:
              'Untuk biaya pengesahan resmi Dokumen Exclusive Puspresnas ditetapkan secara seragam oleh Panitia Pusat sebesar *Rp 199.000* untuk menjaga standar layanan verifikasi. Karena biayanya sama, kami sangat merekomendasikan Ayah/Bunda memilih *Paket Lengkap (Surat Keterangan 2 Halaman + Laporan Analisis 5 Halaman)* sehingga dengan satu kali pembayaran Rp 199.000 langsung mendapatkan kedua dokumen resmi lengkap (total 7 halaman).',
          },
          {
            type: 'subheading',
            title: '6.2 Template Balasan WhatsApp Siap Kirim untuk WA CS AI (Exclusive Puspresnas)',
          },
          {
            type: 'wa_template',
            code: 'TPL-P01',
            title: 'Template Penjelasan Edukatif Layanan Exclusive Puspresnas (Rp 199.000 / siswa / mapel)',
            triggerCondition: 'Saat peserta Closing bertanya "Apa itu Dokumen Puspresnas Rp 199.000?" atau "Fungsinya buat apa?"',
            message:
              'Halo Ayah/Bunda! Khusus bagi peserta yang sudah *Closing (AKTIF_LUNAS)*, tersedia layanan opsional *Dokumen Resmi Puspresnas (Rp 199.000 per siswa per mapel)* berisi *2 Dokumen PDF Resmi Lengkap (Total 7 Halaman)* yang terisi otomatis data hasil ujian ananda pada mata pelajaran pilihan:\n\n1. *Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa (2 Halaman)*\n   - Memuat Nama, NISN, Sekolah, Mata Pelajaran, Skor, Nomor Seri Piagam & Rekomendasi Kurasi.\n   - Benefit: Memperkuat berkas PPDB/SPMB Jalur Prestasi, memudahkan verifikasi kurasi SIMT/Puspresnas & pengajuan beasiswa prestasi.\n\n2. *Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa (5 Halaman)*\n   - Memuat analisis psikometri bidang studi pilihan (Benar/Salah, Skor Neto, Latensi Waktu, Tingkat Presisi %, Klasifikasi A+ s.d. C & Transkrip).\n   - Benefit: Peta diagnostik akurat bagi orang tua & guru untuk mengetahui keunggulan dan strategi belajar ananda.\n\nAyah/Bunda bisa melihat dulu *Preview Layar*-nya per mata pelajaran di portal sebelum melakukan pengesahan. Ingin saya kirimkan panduan langkah konfirmasinya?',
          },
          {
            type: 'wa_template',
            code: 'TPL-P02',
            title: 'Template Panduan Transfer & Konfirmasi Closing Exclusive Rp 199.000 / siswa / mapel',
            triggerCondition: 'Saat orang tua menyatakan berminat memesan / membayar paket Rp 199.000',
            message:
              'Baik Ayah/Bunda, berikut langkah mudah pengesahan *Paket Lengkap Dokumen Resmi Puspresnas (Rp 199.000 per siswa per mapel)*:\n\n1. Pilih *Mata Pelajaran* dokumen dan pastikan *NISN / Nomor Induk Siswa* ananda sudah diinput pada tab *Konfirmasi Closing* di Modal Preview (atau tuliskan di chat ini).\n2. Lakukan transfer sebesar *Rp 199.000 x jumlah mapel* ke satu-satunya rekening resmi panitia:\n   *Rekening: ' +
              rekening +
              '*\n3. Kirimkan foto/screenshot bukti transfer ke chat WhatsApp Admin ini disertai data:\n   - Nama Lengkap Anak:\n   - NISN / Nomor Induk Siswa:\n   - Mata Pelajaran Dokumen:\n   - Asal Sekolah & Kota:\n   - Paket Pilihan: Paket Lengkap (Surat Keterangan + Laporan Analisis) - Per Siswa Per Mapel\n\nSetelah pembayaran terverifikasi, Admin Pusat segera menerbitkan dan mengirimkan *2 File PDF Resmi Bersih (7 Halaman per mapel, tanpa watermark & siap cetak)* langsung ke WhatsApp Ayah/Bunda!',
          },
          {
            type: 'wa_template',
            code: 'TPL-P03',
            title: 'Template Konfirmasi Penerimaan Bukti Transfer & Proses Penerbitan Admin',
            triggerCondition: 'Saat wali mengirim foto bukti transfer Rp 199.000 di chat WA',
            message:
              'Terima kasih banyak, Ayah/Bunda! Bukti transfer pengesahan *Dokumen Resmi Puspresnas (Rp 199.000 per siswa per mapel)* telah kami terima dengan baik.\n\nSaat ini data ananda beserta NISN dan Mata Pelajaran pilihan sedang kami teruskan ke *Tim Admin Pusat ATMA OSN 2026* untuk proses verifikasi mutasi serta pengecekan akurasi data hasil ujian. Setelah selesai diverifikasi, file *PDF Resmi Bersih (Surat Keterangan 2 Hal. + Laporan Analisis 5 Hal.)* akan segera kami kirimkan langsung ke nomor WhatsApp ini. Mohon ditunggu ya, Ayah/Bunda!',
          },
          {
            type: 'wa_template',
            code: 'TPL-P04',
            title: 'Template Penyerahan File PDF Resmi Final oleh Admin/CS',
            triggerCondition: 'Saat mengirimkan 2 file PDF resmi bersih ke WhatsApp Wali/Peserta',
            message:
              'Selamat Ayah/Bunda! Berikut kami kirimkan *2 File PDF Resmi Dokumen Puspresnas* atas nama ananda *{NAMA_ANAK}* (NISN: *{NISN}* | Mata Pelajaran: *{MATA_PELAJARAN}*):\n1. Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa (2 Halaman)\n2. Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa (5 Halaman)\n\nSilakan disimpan baik-baik sebagai arsip digital maupun dicetak pada kertas A4 untuk kelengkapan portofolio prestasi & evaluasi belajar ananda. Jika ada pertanyaan lanjutan, kami selalu siap membantu. Semoga ananda semakin berprestasi!',
          },
          {
            type: 'callout',
            tone: 'rule',
            title: 'SOP ESKALASI LAYANAN EXCLUSIVE PUSPRESNAS KE ADMIN MANUSIA',
            lines: [
              'WAJIB ESKALASI KE ADMIN MANUSIA untuk: (1) Verifikasi mutasi transfer Rp 199.000 & pengunduhan/pengiriman file PDF resmi bersih dari Dashboard Admin Pusat, (2) Permintaan revisi/koreksi ejaan Nama Anak, NISN, Sekolah, atau Kota sebelum/sesudah penerbitan PDF, (3) Kasus peserta yang belum status AKTIF_LUNAS namun sudah terlanjur transfer Rp 199.000, (4) Pertanyaan legalitas formal dari pihak sekolah/dinas pendidikan.',
              'PERINGATAN KERAS: WA CS AI tidak pernah memiliki tombol/link download langsung dokumen Puspresnas peserta; seluruh penerbitan file PDF resmi bersih WAJIB melalui Admin Pusat terautentikasi.',
            ],
          },
        ],
      },
    ],
  };
}

export { buildCekLolosJuaraKnowledgeDoc } from './wa-cs-ai-lolos-juara-content';
export { buildTeknisCbtAntiCheatKnowledgeDoc } from './wa-cs-ai-teknis-cbt-content';
export { buildSekolahSertifikatPrivasiKnowledgeDoc } from './wa-cs-ai-sekolah-sertifikat-content';

