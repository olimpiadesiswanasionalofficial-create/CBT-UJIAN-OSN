import type { KnowledgeDocConfigInput, KnowledgePdfDocument } from './wa-cs-ai-knowledge-content';

const OFFICIAL_PORTAL_URL = 'https://ujiancbt.ai.studio/';
const OFFICIAL_SILABUS_URL = 'https://silabus-omega.vercel.app/';
const OFFICIAL_JUKNIS_URL = 'https://juknis-chi.vercel.app/';
const OFFICIAL_PUSPRESNAS_URL = 'https://puspresnas-lovat.vercel.app/';
const OFFICIAL_WA_GROUP = 'https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2';
const OFFICIAL_WA_CHANNEL = 'https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m';
const OFFICIAL_CONFIRM_FORM = 'https://forms.gle/rtYc4vscQ2vfKfpAA';

function formatWaDisplay(raw?: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '+62 812-3456-7890 (Sesuai WA Admin Pusat di Pengaturan Sistem)';
  const norm = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('8')
      ? `62${digits}`
      : digits;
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

export function buildTeknisCbtAntiCheatKnowledgeDoc(
  cfg: KnowledgeDocConfigInput = {}
): KnowledgePdfDocument {
  const rekening = String(cfg.rekeningPembayaran || 'BCA 555-512-4926 A/N ATMA').trim();
  const waAdmin = formatWaDisplay(cfg.waAdminFinal);
  const durasi = String(cfg.durasiUjianMenit || '20').trim();
  const kuota = String(cfg.batasKuotaUjian || '2').trim();
  const portalUrl = String(cfg.appUrl || OFFICIAL_PORTAL_URL).trim() || OFFICIAL_PORTAL_URL;
  const jadwalPenyisihan =
    cfg.jadwalPenyisihanMulai && cfg.jadwalPenyisihanSelesai
      ? `${cfg.jadwalPenyisihanMulai} s.d. ${cfg.jadwalPenyisihanSelesai} WIB`
      : 'Mengikuti jadwal resmi aktif pada sistem CBT & Grup WA OSN';
  const jadwalFinal =
    cfg.jadwalFinalMulai && cfg.jadwalFinalSelesai
      ? `${cfg.jadwalFinalMulai} s.d. ${cfg.jadwalFinalSelesai} WIB`
      : 'Mengikuti jadwal resmi Babak Final pada sistem CBT & Grup WA OSN';
  const issuedDate = formatDateId(cfg.generatedDateLabel);

  return {
    id: 'panduan-pendaftaran-login-cbt-anticheat',
    fileName: 'Knowledge_Base_WA_CS_AI_Pendaftaran_Login_CBT_AntiCheat_Troubleshooting_OSN_2026.pdf',
    docCode: 'KB-CSAI/OSN-CBT-TEKNIS/2026/04',
    version: 'Versi 1.0 (Master SOP Teknis CBT, Pendaftaran, Anti-Cheat & Troubleshooting WA CS AI)',
    issuedDate,
    badgeText: 'DOKUMEN PENGETAHUAN RESMI WA CS AI - MODUL 04',
    title: 'KNOWLEDGE BASE WA CS AI: PENDAFTARAN PESERTA BARU, LOGIN CBT, ATURAN ANTI-CHEAT, KUOTA 2X/MAPEL & PEMECAHAN MASALAH TEKNIS',
    subtitle:
      'Panduan Operasional Super Rinci Pendaftaran Multi-Anak & Multi-Mapel, Mekanisme Ujian CBT 3 Babak, Sistem Pengawasan Anti-Curang, serta 14 Solusi Error Nyata - ATMA OSN 2026',
    audience: 'WhatsApp CS AI Agent, Tim Helpdesk Ujian, Orang Tua/Wali, Peserta & Guru Pembimbing',
    institution: 'LEMBAGA KURSUS DAN PELATIHAN (LKP) PRESTASI NUSANTARA - PLATFORM ATMA',
    legalLine:
      'Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023 | SK Kemenkumham AHU-051647.AH.01.30.Tahun 2023 | NPSN: K9997632',
    keyFacts: [
      { label: 'Portal Login & Daftar Resmi', value: `${portalUrl} (Tanpa Install Aplikasi)` },
      { label: 'Cara Login Siswa CBT', value: 'Nama Lengkap Anak + No WA Terdaftar + Pilih Babak/Mapel/Jenjang' },
      { label: 'Format Ujian & Durasi', value: `20 Soal Acak Pilihan Ganda | Durasi ${durasi} Menit / Sesi` },
      { label: 'Kuota Pengerjaan Resmi', value: `${kuota}x PER SISWA PER MAPEL (Simulasi 24/7 Bebas Kuota)` },
      { label: 'Sistem Anti-Cheat CBT', value: 'Deteksi Pindah Tab, Blur Layar, Blokir Klik Kanan & DevTools' },
      { label: 'Silabus & Juknis Resmi', value: 'silabus-omega.vercel.app & juknis-chi.vercel.app' },
    ],
    chapters: [
      // =========================================================================
      // BAB 1
      // =========================================================================
      {
        number: 'BAB 1',
        title: 'ATURAN EMAS WA CS AI, PROFIL KOMPETISI, 3 JENJANG, 4 MAPEL & 3 BABAK UJIAN',
        summary:
          'Fondasi mutlak WA CS AI untuk menjawab semua pertanyaan umum maupun teknis tentang pendaftaran awal, klasifikasi jenjang, mata pelajaran yang diujikan, serta perbedaan tiga babak ujian ATMA OSN 2026.',
        blocks: [
          {
            type: 'callout',
            tone: 'rule',
            title: 'GUARDRAILS MUTLAK WA CS AI (ZERO-HALLUCINATION - TEKNIS CBT & PENDAFTARAN)',
            lines: [
              '1. LOGIN SISWA TIDAK MENGGUNAKAN PASSWORD ATAU EMAIL. Sistem CBT ATMA OSN 2026 memverifikasi login siswa menggunakan kombinasi: (a) Jenis/Babak Ujian, (b) Mata Pelajaran, (c) Kategori Kelas, (d) Nama Lengkap Anak sesuai pendaftaran, dan (e) Nomor Telepon/WhatsApp terdaftar (format 08... maupun 628... keduanya diterima otomatis oleh sistem).',
              '2. TIDAK PERLU DOWNLOAD/INSTALL APLIKASI PLAY STORE ATAU APP STORE. Seluruh pendaftaran dan pengerjaan ujian CBT diakses langsung melalui browser (Google Chrome, Safari, Microsoft Edge, atau Firefox) pada alamat resmi: ' + portalUrl + '.',
              '3. KEBIJAKAN KUOTA WAJIB AKURAT: Kuota ujian resmi (Babak Penyisihan & Babak Final) adalah ' + kuota + 'x PER SISWA PER MATA PELAJARAN. Pengerjaan pada mapel Matematika TIDAK mengurangi kuota mapel IPA, Bahasa Indonesia, atau Bahasa Inggris. Babak Simulasi Ujian dibuka 24/7 dan TIDAK mengurangi kuota resmi.',
              '4. DILARANG MEMINTA PIN/OTP BANK ATAU PASSWORD AKUN PRIBADI ORANG TUA. Untuk bantuan pengecekan data peserta, WA CS AI cukup meminta Nama Lengkap Anak, Nomor WA Terdaftar, Asal Sekolah, dan Mata Pelajaran yang bermasalah.',
              '5. SEMUA BIAYA WAJIB KONSISTEN PER SISWA PER MAPEL: Pendaftaran awal & Babak Simulasi serta Babak Penyisihan tersedia sesuai program resmi OSN; peningkatan akses Babak Final dikenakan Tiket Final Rp 99.000 per siswa per mapel, dan Paket Dokumen Resmi Puspresnas Exclusive Rp 199.000 per siswa per mapel ke rekening resmi tunggal ' + rekening + '.',
            ],
          },
          {
            type: 'subheading',
            title: '1.1 Profil Penyelenggara & Identitas Resmi Program',
          },
          {
            type: 'table',
            title: 'Tabel 1.1 Identitas Resmi Penyelenggara ATMA OSN 2026',
            headers: ['Komponen Identitas', 'Data Resmi Terverifikasi'],
            colWidths: [34, 66],
            rows: [
              ['Nama Platform Ujian', 'ATMA - Asesmen Talenta Muda Akademik (CBT Olimpiade Siswa Nasional / OSN 2026)'],
              ['Moto Kompetisi', 'Mengukur Potensi, Meraih Prestasi | Berani Mencoba Untuk Masa Depan Gemilang'],
              ['Lembaga Penyelenggara', 'Lembaga Kursus dan Pelatihan (LKP) Prestasi Nusantara'],
              ['Izin Operasional', 'Kemendikbudristek No. 421.9/127/DISDIK/2023'],
              ['Legalitas Kemenkumham', 'SK Kemenkumham RI AHU-051647.AH.01.30.Tahun 2023'],
              ['NPSN Resmi', 'K9997632'],
              ['Portal CBT Resmi', portalUrl],
              ['Portal Verifikasi Puspresnas', OFFICIAL_PUSPRESNAS_URL],
              ['WA Admin Pusat', waAdmin],
            ],
          },
          {
            type: 'subheading',
            title: '1.2 Matriks 3 Kategori Jenjang & 4 Mata Pelajaran Resmi',
          },
          {
            type: 'table',
            title: 'Tabel 1.2 Klasifikasi Kategori Jenjang Peserta OSN 2026',
            headers: ['Kode Kategori', 'Sasaran Jenjang Pendidikan', 'Rentang Usia / Kelas', 'Keterangan Validasi Sistem'],
            colWidths: [24, 26, 22, 28],
            rows: [
              [
                'KATEGORI A (PAUD/TK)',
                'PAUD / TK / RA / Sederajat',
                'Usia 4 - 6 Tahun',
                'Soal bergambar & literasi-numerasi dasar ramah anak usia dini.',
              ],
              [
                'KATEGORI B (SD/MI)',
                'SD / MI / Sederajat',
                'Kelas 1 - 6 (Usia 7 - 12 Tahun)',
                'Bank soal olimpiade tingkat dasar terkalibrasi sesuai silabus OSN.',
              ],
              [
                'KATEGORI C (SMP/MTs)',
                'SMP / MTs / Sederajat',
                'Kelas 7 - 9 (Usia 12 - 15 Tahun)',
                'Bank soal penalaran HOTS tingkat menengah pertama.',
              ],
            ],
          },
          {
            type: 'table',
            title: 'Tabel 1.3 Daftar 4 Mata Pelajaran Resmi & Perbedaan 3 Babak Ujian',
            headers: ['Dimensi', 'Pilihan Resmi dalam Sistem', 'Ketentuan Teknis Penting'],
            colWidths: [22, 34, 44],
            rows: [
              [
                '4 Mata Pelajaran Resmi',
                '1. Bahasa Indonesia\n2. Matematika\n3. IPA (Ilmu Pengetahuan Alam)\n4. Bahasa Inggris',
                'Satu siswa boleh mendaftar 1, 2, 3, hingga 4 mata pelajaran sekaligus. Setiap mapel memiliki kuota pengerjaan 2x sendiri dan status Tiket Final sendiri.',
              ],
              [
                'Babak 1: Simulasi Ujian',
                'Buka 24/7 (Kapan Saja)',
                'Untuk latihan membiasakan diri dengan tampilan CBT, timer, navigasi nomor soal, dan tombol Ragu-Ragu. BEBAS KUOTA (tidak memotong jatah 2x/mapel).',
              ],
              [
                'Babak 2: Babak Penyisihan',
                jadwalPenyisihan,
                '20 soal acak dalam ' + durasi + ' menit. Kuota maksimal ' + kuota + 'x per siswa per mapel. Syarat lolos ke Babak Final adalah Nilai Akhir >= 70.',
              ],
              [
                'Babak 3: Babak Final',
                jadwalFinal,
                'Khusus peserta yang telah menyelesaikan Tiket Final (status AKTIF_LUNAS pada mapel terkait, Rp 99.000/siswa/mapel). 20 soal acak, durasi ' + durasi + ' menit, kuota ' + kuota + 'x per mapel.',
              ],
            ],
          },
        ],
      },

      // =========================================================================
      // BAB 2
      // =========================================================================
      {
        number: 'BAB 2',
        title: 'PANDUAN SUPER RINCI PENDAFTARAN PESERTA BARU (INDIVIDU, MULTI-ANAK & SINKRONISASI BOT)',
        summary:
          'Alur detail pendaftaran mandiri melalui portal web resmi, pendaftaran beberapa anak sekaligus dalam satu nomor WhatsApp wali, standar pengisian NISN & ejaan nama, serta integrasi otomatis dari OSN Bot.',
        blocks: [
          {
            type: 'subheading',
            title: '2.1 Langkah-demi-Langkah Pendaftaran Mandiri di Portal CBT',
          },
          {
            type: 'steps',
            title: 'Prosedur 7 Langkah Pendaftaran Peserta Baru (Individu maupun Multi-Anak)',
            steps: [
              {
                stepTitle: 'Buka Portal Resmi ATMA OSN 2026 di Browser',
                detail:
                  'Buka ' + portalUrl + ' melalui Google Chrome (Android/Laptop) atau Safari (iPhone/iPad). Tidak perlu mengunduh aplikasi tambahan.',
              },
              {
                stepTitle: 'Klik Tab "Daftar Baru" atau Tombol "DAFTAR PESERTA SEKARANG"',
                detail:
                  'Pada panel login sebelah kanan (atau bagian bawah di layar HP), klik tab "Daftar Baru" atau tombol besar "DAFTAR PESERTA SEKARANG" berwarna biru/emerald.',
              },
              {
                stepTitle: 'Isi Data Orang Tua / Wali Murid Secara Akurat',
                detail:
                  'Masukkan: (1) Nama Lengkap Wali/Orang Tua, (2) Nomor WhatsApp Aktif (format 08xxxxxxxxxx atau 628xxxxxxxxxx tanpa spasi/tanda baca berlebih), (3) Alamat Email aktif wali, serta (4) Alamat & Kota Domisili. Nomor WA ini menjadi kunci utama login ujian anak dan pengiriman info resmi.',
              },
              {
                stepTitle: 'Isi Identitas Anak Peserta (Bisa Tambah Lebih dari 1 Anak!)',
                detail:
                  'Masukkan Nama Lengkap Anak (ketik huruf kapital/ejaan resmi sesuai ijazah atau akta karena nama ini akan tercetak langsung pada E-Sertifikat dan Dokumen Puspresnas), Asal Sekolah/Madrasah, NISN (4-20 digit, sangat disarankan diisi sejak awal untuk kelengkapan sertifikat & kurasi Puspresnas), Kategori Jenjang (A/B/C), dan centang Mata Pelajaran pilihan (boleh lebih dari 1 mapel). Klik "+ Tambah Anak Lain" jika ingin mendaftarkan kakak-adik sekaligus dalam 1 transaksi pendaftaran.',
              },
              {
                stepTitle: 'Periksa Ulang Ejaan Nama, Nomor WA & Mapel Pilihan',
                detail:
                  'Pastikan tidak ada salah ketik pada Nama Anak dan Nomor WhatsApp. Kesalahan 1 digit pada Nomor WA akan membuat login gagal ("Data tidak ditemukan") sebelum diperbaiki Admin.',
              },
              {
                stepTitle: 'Klik Tombol Submit Pendaftaran & Catat Token Akses',
                detail:
                  'Setelah berhasil tersimpan, sistem langsung menampilkan Kartu Konfirmasi Pendaftaran berisi ID Siswa dan TOKEN AKSES unik untuk setiap anak (contoh: OSN-XXXXXX). Simpan tangkapan layar (screenshot) kartu tersebut.',
              },
              {
                stepTitle: 'WAJIB Bergabung ke Grup WhatsApp & Saluran WhatsApp Resmi OSN',
                detail:
                  'Klik tautan Grup WA resmi (' + OFFICIAL_WA_GROUP + ') dan ikuti Saluran WhatsApp resmi (' + OFFICIAL_WA_CHANNEL + '). Seluruh update jadwal penyisihan, link pengumuman lolos, teknis babak final, dan distribusi E-Sertifikat dibagikan melalui kedua kanal resmi tersebut.',
              },
            ],
          },
          {
            type: 'subheading',
            title: '2.2 Pendaftaran via OSN Bot & Command Center (Otomatis Sinkron 2 Arah)',
          },
          {
            type: 'paragraph',
            text:
              'Selain mendaftar langsung di portal web ' + portalUrl + ', peserta yang mendaftar melalui sistem OSN Bot & Command Center (baik pendaftaran manual oleh admin WA, pendaftaran otomatis melalui formulir bot, maupun kontak WA tersimpan berformat resmi) akan secara otomatis tersinkronisasi ke dalam database DASHBOARD LOGIN CBT OSN. Dengan demikian, orang tua TIDAK PERLU mendaftar ulang dua kali bila sudah mendapat konfirmasi resmi dari CS/Bot OSN.',
          },
          {
            type: 'table',
            title: 'Tabel 2.1 Standar Pengisian Kolom Pendaftaran & Dampaknya ke Sertifikat',
            headers: ['Kolom Formulir', 'Aturan Pengisian Tepat', 'Contoh Benar', 'Dampak Jika Salah Isi'],
            colWidths: [20, 30, 24, 26],
            rows: [
              [
                'Nama Lengkap Anak',
                'Nama lengkap resmi tanpa singkatan/panggilan akrab, tanpa emoji',
                'MUHAMMAD RAYYAN ALFATIH',
                'Ejaan di E-Sertifikat & Dokumen Puspresnas ikut salah; login gagal jika berbeda.',
              ],
              [
                'Nomor WhatsApp',
                'Nomor WA aktif format 08... atau 628... (min 10 digit)',
                '081234567890 atau 6281234567890',
                'Tidak bisa login CBT dan tidak menerima notifikasi penting dari panitia.',
              ],
              [
                'Asal Sekolah',
                'Nama resmi sekolah lengkap dengan jenjang (TK/SD/MI/SMP/MTs)',
                'SD Islam Terpadu Nurul Fikri',
                'Tercetak tidak lengkap pada piagam dan rekap pengumuman publik.',
              ],
              [
                'Kategori Jenjang',
                'Pilih sesuai jenjang aktif siswa saat ini (A=PAUD/TK, B=SD/MI, C=SMP/MTs)',
                'KATEGORI B (SD/MI)',
                'Soal tidak sesuai usia atau login ditolak karena jenjang tidak cocok.',
              ],
              [
                'Pilihan Mapel',
                'Centang minimal 1 mapel; boleh centang beberapa mapel sekaligus',
                'Matematika, IPA',
                'Hanya mapel yang dicentang yang bisa dibuka saat login ujian.',
              ],
              [
                'NISN (Nomor Induk Siswa Nasional)',
                '4 s.d. 20 karakter (umumnya 10 digit angka Kemendikbudristek)',
                '0134567890',
                'Wajib dilengkapi sebelum closing Tiket Final & Dokumen Puspresnas.',
              ],
            ],
          },
        ],
      },

      // =========================================================================
      // BAB 3
      // =========================================================================
      {
        number: 'BAB 3',
        title: 'PANDUAN SUPER RINCI LOGIN SISWA & ALUR PENGERJAAN UJIAN CBT (SIMULASI, PENYISIHAN & FINAL)',
        summary:
          'Penjelasan komprehensif dari halaman login hingga layar skor akhir: cara memilih babak & mapel, aturan timer mundur 20 menit, navigasi soal, tombol Ragu-Ragu, hingga pengiriman jawaban aman.',
        blocks: [
          {
            type: 'subheading',
            title: '3.1 Panduan 6 Langkah Login & Memulai Sesi Ujian CBT',
          },
          {
            type: 'steps',
            title: 'Cara Login Siswa ke Ruang Ujian CBT ATMA OSN 2026',
            steps: [
              {
                stepTitle: 'Buka Portal Resmi & Pastikan Berada di Tab "Login Siswa"',
                detail:
                  'Akses ' + portalUrl + '. Secara bawaan (default), halaman langsung menampilkan tab "Login Siswa" di sebelah kanan (desktop) atau bawah (HP).',
              },
              {
                stepTitle: 'Pilih "Jenis / Babak Ujian" yang Akan Dikerjakan',
                detail:
                  'Pilih salah satu: (1) "Simulasi Ujian (Buka 24/7)" untuk latihan bebas kuota, (2) "Babak Penyisihan" saat jadwal penyisihan dibuka, atau (3) "Babak Final (Khusus Tiket Lunas)" bagi peserta berstatus AKTIF_LUNAS pada mapel terkait.',
              },
              {
                stepTitle: 'Pilih "Mata Pelajaran" & "Kategori Kelas" Sesuai Pendaftaran',
                detail:
                  'Pastikan Mata Pelajaran (Bahasa Indonesia / Matematika / IPA / Bahasa Inggris) dan Kategori Kelas (A / B / C) sama persis dengan data yang didaftarkan.',
              },
              {
                stepTitle: 'Ketik "Nama Lengkap Anak" & "Nomor Telepon / WhatsApp Terdaftar"',
                detail:
                  'Isikan Nama Lengkap Anak sesuai saat daftar (tidak sensitif huruf besar/kecil, namun ejaan huruf dan spasi harus cocok) serta Nomor WhatsApp yang dipakai saat pendaftaran (boleh ketik 08... maupun 628...).',
              },
              {
                stepTitle: 'Klik Tombol "MASUK & MULAI UJIAN SEKARANG"',
                detail:
                  'Sistem akan memverifikasi identitas, jadwal babak, ketersediaan kuota per mapel, dan status Tiket Final (khusus Final). Jika valid, layar konfirmasi / ruang ujian langsung terbuka.',
              },
              {
                stepTitle: 'Kerjakan 20 Soal Acak dalam ' + durasi + ' Menit & Klik "Selesai Ujian"',
                detail:
                  'Setiap sesi memuat tepat 20 soal pilihan ganda (A/B/C/D) yang diacak oleh server dari bank soal resmi. Setelah soal ke-20 dijawab, sistem otomatis menampilkan popup konfirmasi penyelesaian ujian (atau peserta dapat klik tombol "Selesai & Kumpulkan Jawaban" kapan saja setelah mengecek ulang).',
              },
            ],
          },
          {
            type: 'subheading',
            title: '3.2 Fitur Navigasi di Dalam Ruang Ujian CBT',
          },
          {
            type: 'table',
            title: 'Tabel 3.1 Panduan Elemen Layar Ruang Ujian CBT Siswa',
            headers: ['Elemen Layar CBT', 'Fungsi Operasional', 'Tips Penting untuk Orang Tua / Siswa'],
            colWidths: [24, 38, 38],
            rows: [
              [
                'Timer Hitung Mundur (' + durasi + ':00)',
                'Menghitung sisa waktu pengerjaan dari ' + durasi + ' menit hingga 00:00. Jika waktu habis, sistem OTOMATIS mengumpulkan seluruh jawaban yang sudah dipilih.',
                'Latih manajemen waktu: rata-rata 1 menit per soal. Jangan terlalu lama berhenti di 1 soal sulit.',
              ],
              [
                'Panel Nomor Soal (1 s.d. 20)',
                'Menampilkan status setiap nomor soal dengan warna berbeda: belum dijawab (putih/abu), sudah dijawab (hijau/biru), dan ditandai Ragu-Ragu (kuning/amber).',
                'Klik angka nomor mana saja untuk melompat cepat ke soal tertentu sebelum mengumpulkan ujian.',
              ],
              [
                'Tombol "Ragu-Ragu"',
                'Menandai soal yang masih ingin diperiksa ulang sebelum ujian diakhiri.',
                'Sangat berguna agar siswa bisa menyelesaikan soal mudah dulu, lalu kembali meninjau nomor berwarna kuning.',
              ],
              [
                'Stimulus Teks & Gambar Ilustrasi',
                'Sebagian soal dilengkapi bacaan/cerita pendek atau ilustrasi diagram/tabel di atas teks soal.',
                'Tunggu 1-2 detik jika sinyal lambat agar gambar termuat sempurna sebelum memilih opsi A/B/C/D.',
              ],
              [
                'Auto-Prompt Selesai (20/20)',
                'Saat seluruh 20 soal telah terisi jawaban, sistem memunculkan pengingat ramah untuk meninjau ulang atau langsung mengumpulkan jawaban.',
                'Pastikan menekan tombol konfirmasi pengumpulan hingga layar "Hasil Ujian & Nilai Akhir" muncul.',
              ],
              [
                'Layar Hasil Instan (Skor 0-100)',
                'Menampilkan jumlah Benar/Salah (dari 20 soal), Nilai Akhir (Benar x 5), status Lolos (>= 70) / Gagal (< 70), tombol Pembahasan/Evaluasi, dan status Tiket Final/Sertifikat.',
                'Screenshot layar hasil akhir sebagai arsip pribadi; data juga otomatis tersimpan permanen di database pusat.',
              ],
            ],
          },
          {
            type: 'callout',
            tone: 'info',
            title: 'RUMUS PENILAIAN RESMI CBT ATMA OSN 2026 (TRANSPARAN & OTOMATIS)',
            lines: [
              '- Total Soal Ditampilkan per Sesi: Tepat 20 soal acak pilihan ganda (A, B, C, D).',
              '- Bobot Nilai per Jawaban Benar: +5 poin. Tidak ada pengurangan nilai (minus) untuk jawaban salah maupun kosong (0 poin).',
              '- Rumus Skor Akhir: Nilai Akhir = (Jumlah Benar / 20) x 100. Contoh: 14 Benar = 70 (LOLOS); 17 Benar = 85; 19 Benar = 95; 20 Benar = 100.',
              '- Karena tidak ada sistem nilai minus, WA CS AI boleh menyarankan siswa agar SELALU mengisi seluruh 20 soal sebelum waktu habis.',
            ],
          },
        ],
      },

      // =========================================================================
      // BAB 4
      // =========================================================================
      {
        number: 'BAB 4',
        title: 'ATURAN LENGKAP SISTEM ANTI-CHEAT (ANTI-CURANG) & KEBIJAKAN KUOTA 2X PER SISWA PER MAPEL',
        summary:
          'Detail mekanisme proteksi integritas ujian CBT (pindah tab, blur layar, klik kanan, DevTools) beserta aturan baku kuota 2x per siswa per mata pelajaran dan cara kerjanya pada peserta multi-mapel.',
        blocks: [
          {
            type: 'subheading',
            title: '4.1 Cara Kerja Sistem Pengawasan Anti-Curang (Anti-Cheat)',
          },
          {
            type: 'paragraph',
            text:
              'Untuk menjaga kejujuran, objektivitas, dan kredibilitas prestasi tingkat nasional, ruang ujian CBT ATMA OSN 2026 dilengkapi Sistem Pengawasan Anti-Curang (Anti-Cheat) aktif secara real-time. Ketika mode Anti-Cheat aktif di pengaturan pusat, sistem memantau beberapa aktivitas browser secara otomatis:',
          },
          {
            type: 'table',
            title: 'Tabel 4.1 Daftar Sensor Anti-Cheat & Reaksi Sistem Saat Ujian Berlangsung',
            headers: ['Aktivitas Terdeteksi', 'Reaksi Otomatis Sistem CBT', 'Pencegahan Bagi Peserta / Orang Tua'],
            colWidths: [26, 37, 37],
            rows: [
              [
                'Pindah Tab Browser / Minimize / Buka Aplikasi Lain (visibilitychange)',
                'Sistem mencatat 1 pelanggaran tab (pelanggaranTab +1) pada log hasil ujian dan menampilkan popup peringatan pelanggaran.',
                'Tutup semua tab lain dan aktifkan mode "Jangan Ganggu / Do Not Disturb (DND)" di HP agar tidak terklik notifikasi WhatsApp/telepon.',
              ],
              [
                'Kehilangan Fokus Jendela (Window Blur / Split Screen / Pop-up)',
                'Layar soal otomatis diburamkan (blur shield) hingga peserta mengembalikan fokus penuh ke jendela ujian.',
                'Jangan gunakan mode split-screen, floating chat bubble (Messenger/WA pop-up), atau aplikasi kalkulator melayang saat ujian.',
              ],
              [
                'Klik Kanan (Context Menu)',
                'Diblokir otomatis untuk mencegah penyalinan soal atau pencarian instan ke mesin pencari.',
                'Gunakan klik kiri / sentuh layar secara normal pada opsi jawaban A, B, C, atau D.',
              ],
              [
                'Tombol Inspect / DevTools (F12, Ctrl+Shift+I / C / J)',
                'Diblokir dan langsung dicatat sebagai pelanggaran integritas pada rekap ujian.',
                'Gunakan browser secara wajar tanpa menekan pintasan pengembang (developer tools).',
              ],
            ],
          },
          {
            type: 'callout',
            tone: 'warning',
            title: 'PENTING UNTUK ORANG TUA: PERINGATAN TAB KARENA TELEPON / NOTIFIKASI WA',
            lines: [
              '- Jika saat anak mengerjakan ujian di HP tiba-tiba muncul panggilan masuk atau anak tidak sengaja mengetuk banner notifikasi WA sehingga keluar sejenak dari browser, sistem mencatatnya sebagai perpindahan fokus/tab.',
              '- Solusi Terbaik Sebelum Ujian: Aktifkan fitur "Jangan Ganggu (Do Not Disturb)" pada HP Android/iPhone, matikan pop-up notifikasi chat, pastikan baterai di atas 30%, dan gunakan koneksi Wi-Fi atau sinyal 4G/5G stabil.',
              '- Log pelanggaran tab TIDAK ditampilkan pada tabel pengumuman publik (dilindungi UU PDP), namun terlihat oleh Tim Panitia Validasi Pusat saat proses kurasi juara Babak Final.',
            ],
          },
          {
            type: 'subheading',
            title: '4.2 Kebijakan Kuota Pengerjaan: 2x PER SISWA PER MATA PELAJARAN',
          },
          {
            type: 'paragraph',
            text:
              'Sistem CBT menerapkan perhitungan kuota yang adil dan terisolasi secara ketat per siswa per mata pelajaran (kuotaPerMapel). Artinya, setiap mata pelajaran yang diikuti seorang peserta memiliki batas maksimal ' + kuota + 'x kesempatan pengerjaan pada babak resmi (Penyisihan/Final). Simulasi Ujian (24/7) TIDAK pernah memotong kuota ini.',
          },
          {
            type: 'table',
            title: 'Tabel 4.2 Simulasi Kasus Nyata Perhitungan Kuota 2x Per Siswa Per Mapel',
            headers: ['Skenario Peserta', 'Pemakaian Kuota Tercatat di Sistem', 'Sisa Kuota & Hak Pengerjaan'],
            colWidths: [34, 33, 33],
            rows: [
              [
                'Siti ikut 1 mapel (Matematika). Sudah coba Simulasi 5x dan Penyisihan Matematika 1x (skor 65).',
                'Matematika: 1/2 terpakai (5x Simulasi tidak dihitung).',
                'Masih memiliki 1x sisa kesempatan Penyisihan Matematika untuk memperbaiki nilai agar >= 70.',
              ],
              [
                'Budi ikut 2 mapel (Matematika & IPA). Sudah mengerjakan Penyisihan Matematika 2x (skor 60 dan 85). Belum mengerjakan IPA.',
                'Matematika: 2/2 (habis).\nIPA: 0/2 (masih utuh penuh).',
                'Matematika sudah mencapai batas kuota; Budi tetap bisa mengerjakan Penyisihan IPA sebanyak 2x penuh!',
              ],
              [
                'Alya sudah mengerjakan Penyisihan Bahasa Inggris 2x, lalu gagal sinyal total di percobaan ke-2 sehingga skor 0 dan belum lolos.',
                'Bahasa Inggris: 2/2 terpakai.',
                'Wali menghubungi WA Admin Pusat (' + waAdmin + ') untuk evaluasi & permohonan Reset Kuota khusus mapel Bahasa Inggris.',
              ],
              [
                'Kakak (SMP) dan Adik (SD) terdaftar memakai 1 Nomor WA Ibu yang sama pada mapel Matematika.',
                'Kuota dipisah per ID Siswa: Kakak punya 2x sendiri, Adik punya 2x sendiri.',
                'Pengerjaan oleh Kakak tidak pernah memotong kuota milik Adik (cukup pastikan Nama Anak saat login benar).',
              ],
            ],
          },
        ],
      },

      // =========================================================================
      // BAB 5
      // =========================================================================
      {
        number: 'BAB 5',
        title: 'AKSES SILABUS & JUKNIS RESMI, SPESIFIKASI PERANGKAT & CHECKLIST PERSIAPAN UJIAN',
        summary:
          'Rujukan resmi silabus, kisi-kisi materi, petunjuk teknis (Juknis), rekomendasi perangkat/browser optimal, dan daftar periksa 10 menit sebelum ujian dimulai.',
        blocks: [
          {
            type: 'subheading',
            title: '5.1 Tautan Resmi Materi Belajar, Silabus & Juknis Olimpiade',
          },
          {
            type: 'table',
            title: 'Tabel 5.1 Direktori Tautan Resmi Persiapan Peserta ATMA OSN 2026',
            headers: ['Kebutuhan Peserta', 'Tautan Resmi Terverifikasi', 'Cara Mengakses'],
            colWidths: [28, 38, 34],
            rows: [
              [
                'Portal Login, Daftar & Simulasi 24/7',
                portalUrl,
                'Langsung buka di Chrome/Safari; tersedia menu Login, Daftar Baru, dan tombol pengumuman.',
              ],
              [
                'Silabus, Kisi-Kisi & Materi Belajar',
                OFFICIAL_SILABUS_URL,
                'Klik tombol "Lihat Silabus, Kisi-Kisi & Materi" di beranda portal atau buka tautan langsung.',
              ],
              [
                'Petunjuk Teknis (Juknis) Olimpiade',
                OFFICIAL_JUKNIS_URL,
                'Klik tombol "Lihat Juknis Olimpiade" di beranda portal untuk aturan lengkap kompetisi.',
              ],
              [
                'Grup WhatsApp Resmi Peserta (WAJIB)',
                OFFICIAL_WA_GROUP,
                'Wajib bergabung untuk info jadwal, pembukaan sesi, dan koordinasi teknis.',
              ],
              [
                'Saluran (Channel) WhatsApp OSN (WAJIB)',
                OFFICIAL_WA_CHANNEL,
                'Wajib diikuti agar pengumuman resmi tidak tenggelam oleh chat grup.',
              ],
              [
                'Form Konfirmasi Bukti Transfer Final',
                OFFICIAL_CONFIRM_FORM,
                'Khusus setelah transfer Tiket Final Rp 99.000/siswa/mapel ke ' + rekening + '.',
              ],
            ],
          },
          {
            type: 'subheading',
            title: '5.2 Spesifikasi Perangkat & Browser yang Direkomendasikan',
          },
          {
            type: 'bullets',
            title: 'Standar Teknis Perangkat Optimal untuk Ujian CBT Tanpa Kendala',
            items: [
              'Smartphone Android (versi Android 9 ke atas) dengan browser Google Chrome versi terbaru. Hindari membuka link langsung dari browser bawaan dalam aplikasi WhatsApp/Instagram/TikTok — selalu pilih titik tiga -> "Buka di Chrome".',
              'iPhone / iPad (iOS 14 ke atas) dengan browser Safari atau Google Chrome versi terbaru.',
              'Laptop / Komputer PC (Windows 10/11, macOS, Chromebook) dengan Google Chrome, Microsoft Edge, atau Mozilla Firefox terbaru (sangat direkomendasikan untuk kenyamanan membaca soal bacaan panjang).',
              'Koneksi internet stabil minimal 4G/Wi-Fi (kecepatan >= 2 Mbps sudah sangat cukup karena halaman CBT ringan).',
              'Hindari mode "Private/Incognito" berlebihan jika sering berpindah aplikasi, serta nonaktifkan VPN atau ad-blocker agresif yang dapat memblokir pemuatan gambar soal.',
            ],
          },
          {
            type: 'callout',
            tone: 'success',
            title: 'CHECKLIST 10 MENIT SEBELUM ANAK MULAI UJIAN (BERIKAN KE ORANG TUA)',
            lines: [
              '1. Sudah pernah mencoba Babak Simulasi Ujian (24/7) minimal 1 kali agar anak terbiasa dengan tombol navigasi.',
              '2. Baterai HP/Laptop minimal 40% atau tersambung charger.',
              '3. Mode "Jangan Ganggu / Do Not Disturb (DND)" sudah dinyalakan agar panggilan/notifikasi WA tidak memicu deteksi pindah tab.',
              '4. Buka portal resmi ' + portalUrl + ' langsung di Google Chrome/Safari (bukan in-app browser).',
              '5. Siapkan kertas buram dan pensil/bolpoin untuk coret-coretan hitung Matematika/IPA.',
              '6. Pastikan ruangan tenang agar anak fokus penuh selama ' + durasi + ' menit.',
            ],
          },
        ],
      },

      // =========================================================================
      // BAB 6
      // =========================================================================
      {
        number: 'BAB 6',
        title: 'MATRIKS TROUBLESHOOTING TEKNIS SUPER LENGKAP (14 SKENARIO ERROR NYATA & SOLUSI)',
        summary:
          'Panduan diagnostik langkah-demi-langkah bagi WA CS AI untuk menyelesaikan 14 kendala teknis paling sering dialami peserta dan orang tua saat mendaftar maupun mengerjakan ujian CBT.',
        blocks: [
          {
            type: 'table',
            title: 'Tabel 6.1 Matriks 14 Kendala Teknis CBT & Tindakan Solusi Cepat WA CS AI',
            headers: ['No & Gejala / Pesan Error', 'Akar Penyebab Utama', 'Solusi Mandiri / Tindakan WA CS AI'],
            colWidths: [25, 30, 45],
            rows: [
              [
                '1. "Data Siswa Tidak Ditemukan" saat Login',
                'Salah ketik ejaan Nama Anak, beda 1 digit Nomor WA, spasi berlebih, atau memakai nomor WA lain (bukan nomor WA saat daftar).',
                'Minta wali cek ulang Nama Lengkap persis seperti saat daftar dan pastikan memakai Nomor WA yang didaftarkan (08/628 sama saja). Jika masih gagal, minta Nama + No WA untuk dicek Admin di Tab Peserta.',
              ],
              [
                '2. "Mata Pelajaran Tidak Terdaftar pada Akun Siswa"',
                'Siswa hanya mendaftar misal Matematika, tetapi saat login memilih IPA atau Bahasa Inggris.',
                'Arahkan login pada mapel yang terdaftar. Jika memang ingin menambah mapel baru, arahkan wali menghubungi Admin untuk penambahan mapel pada akun siswa.',
              ],
              [
                '3. "Kategori Kelas Tidak Sesuai"',
                'Siswa terdaftar di Kategori B (SD/MI) namun memilih Kategori A atau C di layar login.',
                'Minta memilih Kategori Kelas yang sesuai saat pendaftaran. Jika salah pilih kategori saat mendaftar awal, eskalasi ke Admin untuk koreksi profil siswa.',
              ],
              [
                '4. "Kuota Ujian Habis (2/2 Terpakai)"',
                'Peserta sudah menggunakan 2x kesempatan resmi pada mata pelajaran tersebut.',
                'Jelaskan aturan kuota 2x per siswa per mapel. Cek apakah peserta masih punya kuota di mapel lain. Jika percobaan gagal karena kendala force majeure (mati lampu/jaringan putus total), eskalasi ke Admin untuk pertimbangan Reset Kuota per mapel.',
              ],
              [
                '5. "Jadwal Babak Penyisihan/Final Belum Dibuka atau Sudah Ditutup"',
                'Peserta mencoba login ke Penyisihan/Final di luar rentang waktu jadwal resmi atau jam HP/Laptop tidak otomatis.',
                'Arahkan cek jadwal resmi di Grup/Saluran WA OSN dan pastikan pengaturan Tanggal & Jam perangkat disetel "Otomatis (WIB/WITA/WIT)". Sambil menunggu jadwal, arahkan latihan di Simulasi Ujian (24/7).',
              ],
              [
                '6. "Tiket Babak Final Masih Terkunci (TERKUNCI)"',
                'Belum membayar Tiket Final Rp 99.000/siswa/mapel, belum mengisi form konfirmasi, atau baru transfer dan sedang dalam antrean verifikasi Admin (atau sudah lunas mapel A tetapi membuka mapel B).',
                'Tanyakan untuk mapel apa dan apakah sudah transfer ke ' + rekening + ' + isi ' + OFFICIAL_CONFIRM_FORM + '. Ingatkan Tiket Final berlaku PER SISWA PER MAPEL. Jika sudah transfer > 15 menit belum aktif, eskalasi ke Admin dengan bukti transfer.',
              ],
              [
                '7. Muncul Popup "Peringatan Pelanggaran Pindah Tab"',
                'Anak menekan notifikasi WA, mengangkat telepon, split screen, atau keluar sejenak dari browser saat ujian berlangsung.',
                'Tenangkan orang tua: klik "Lanjutkan Ujian" dan lanjutkan mengerjakan dengan jujur hingga selesai. Ingatkan menyalakan mode Jangan Ganggu (DND) agar tidak terulang.',
              ],
              [
                '8. Layar Soal Menjadi Buram (Blur) Tiba-Tiba',
                'Jendela browser kehilangan fokus (ada pop-up aplikasi lain, chat bubble WA, atau klik di luar jendela browser).',
                'Ketuk/klik langsung area halaman soal ujian CBT dan tutup aplikasi melayang (floating bubble); tampilan soal akan langsung jernih kembali.',
              ],
              [
                '9. Sinyal Internet Putus / HP Mati di Tengah Ujian',
                'Koneksi seluler/Wi-Fi terputus sementara atau baterai perangkat habis sebelum menekan tombol Selesai.',
                'Minta segera sambungkan ulang internet dan coba submit jika sesi masih terbuka. Jika sesi terputus total dan kuota masih tersisa 1/2, gunakan kesempatan ke-2 dengan jaringan stabil. Jika kuota sudah 2/2, eskalasi ke Admin.',
              ],
              [
                '10. Gambar Ilustrasi Soal Tidak Muncul / Loading Lama',
                'Sinyal lemah, ad-blocker/VPN aktif, atau browser lawas/in-app browser WA.',
                'Matikan VPN/ad-blocker, beralih ke jaringan lebih stabil, dan selalu buka ' + portalUrl + ' menggunakan Google Chrome atau Safari versi terbaru.',
              ],
              [
                '11. Halaman Putih (Blank) / Tombol Tidak Bisa Diklik',
                'Cache browser korup atau membuka tautan lewat browser internal aplikasi media sosial.',
                'Tutup browser dalam aplikasi, buka Google Chrome/Safari langsung, bersihkan cache atau buka tab normal baru, lalu akses ulang ' + portalUrl + '.',
              ],
              [
                '12. Lupa Token Akses Pendaftaran',
                'Screenshot pendaftaran awal terhapus atau lupa menyimpan ID/Token.',
                'Tenangkan wali: untuk LOGIN UJIAN CBT TIDAK WAJIB TOKEN (cukup Nama Lengkap Anak + No WA Terdaftar). Jika butuh nomor Token untuk keperluan administrasi, Admin dapat mengeceknya.',
              ],
              [
                '13. Salah Ketik Nama Anak / Sekolah / NISN Setelah Daftar',
                'Typo saat pengisian formulir pendaftaran mandiri.',
                'Jangan mendaftar akun ganda! Minta wali kirimkan Nama Salah, Nama Benar, Sekolah Benar, NISN, dan No WA Terdaftar untuk diteruskan ke Admin guna koreksi 1 kali pada akun asli.',
              ],
              [
                '14. Sudah Daftar di OSN Bot WA Tapi Belum Muncul di Portal',
                'Data baru saja masuk di OSN Bot dan sedang menunggu siklus sinkronisasi (tiap 45 detik) atau ada perbedaan penulisan nama.',
                'Minta tunggu 1 menit lalu coba login ulang menggunakan Nama Lengkap dan No WA yang dikirim ke Bot. Jika tetap belum ditemukan setelah 2 menit, eskalasi ke Admin untuk Tarik Data (Pull) instan.',
              ],
            ],
          },
        ],
      },

      // =========================================================================
      // BAB 7
      // =========================================================================
      {
        number: 'BAB 7',
        title: 'BANK 16 FAQ SUPER DETAIL BERKODE RAG & 6 PENANGANAN KEBERATAN / KEPANIKAN ORANG TUA',
        summary:
          'Basis Tanya-Jawab terstruktur kode unik (FAQ-TK-01 s.d. FAQ-TK-16) dan skrip empatik meredakan kepanikan orang tua saat menghadapi kendala teknis ujian (OBJ-TK-01 s.d. OBJ-TK-06).',
        blocks: [
          {
            type: 'subheading',
            title: '7.1 Bank 16 FAQ Teknis Pendaftaran, Login CBT & Anti-Cheat (FAQ-TK-01 s.d. FAQ-TK-16)',
          },
          {
            type: 'qa',
            code: 'FAQ-TK-01',
            question: 'Apakah harus mengunduh aplikasi di Play Store atau App Store untuk ikut ujian OSN 2026?',
            answer:
              'Tidak perlu, Ayah/Bunda. Ujian CBT ATMA OSN 2026 sepenuhnya berbasis web modern yang ringan. Cukup buka alamat resmi ' + portalUrl + ' melalui Google Chrome (Android/Laptop) atau Safari (iPhone/iPad) tanpa install aplikasi apa pun.',
          },
          {
            type: 'qa',
            code: 'FAQ-TK-02',
            question: 'Mengapa tidak ada kolom Password saat Login Siswa? Lalu bagaimana cara masuknya?',
            answer:
              'Agar mudah bagi siswa PAUD/TK, SD, dan SMP, sistem CBT tidak memakai password yang mudah lupa. Login cukup memilih Jenis Ujian, Mata Pelajaran, dan Kategori Kelas, lalu mengetik Nama Lengkap Anak dan Nomor WhatsApp yang digunakan saat pendaftaran.',
          },
          {
            type: 'qa',
            code: 'FAQ-TK-03',
            question: 'Saat mendaftar saya pakai awalan 0812..., apakah saat login boleh mengetik 62812... (atau sebaliknya)?',
            answer:
              'Boleh! Sistem CBT otomatis menormalisasi format 08..., 628..., maupun +628... sebagai nomor WhatsApp yang sama. Pastikan saja urutan angkanya persis sama dengan nomor WA yang didaftarkan.',
          },
          {
            type: 'qa',
            code: 'FAQ-TK-04',
            question: 'Saya punya 2 atau 3 anak (misalnya kakak SMP dan adik SD), apakah bisa mendaftar memakai 1 nomor WhatsApp yang sama?',
            answer:
              'Sangat bisa! Pada halaman "Daftar Baru" terdapat fitur pendaftaran kolektif multi-anak ("+ Tambah Anak Lain") dengan 1 nomor WA orang tua. Masing-masing anak akan mendapatkan ID Siswa, Token Akses, serta kuota ujian 2x per mapel secara terpisah.',
          },
          {
            type: 'qa',
            code: 'FAQ-TK-05',
            question: 'Apakah anak boleh mengikuti lebih dari 1 mata pelajaran, misalnya Matematika sekaligus IPA dan Bahasa Inggris?',
            answer:
              'Boleh sekali. Pada formulir pendaftaran tinggal mencentang semua mata pelajaran yang diinginkan. Setiap mata pelajaran diujikan dalam sesi terpisah (20 soal, ' + durasi + ' menit) dan memiliki jatah kuota ' + kuota + 'x per mapel secara independen.',
          },
          {
            type: 'qa',
            code: 'FAQ-TK-06',
            question: 'Apa bedanya Babak Simulasi, Babak Penyisihan, dan Babak Final?',
            answer:
              'Simulasi Ujian adalah latihan 24/7 bebas kuota agar anak mengenal tampilan CBT. Babak Penyisihan adalah seleksi resmi sesuai jadwal dengan syarat nilai >= 70 untuk lolos. Babak Final adalah penentuan Juara Nasional (Juara 1, 2, 3, Finalis Terbaik) khusus peserta yang mengaktifkan Tiket Final (Rp 99.000/siswa/mapel).',
          },
          {
            type: 'qa',
            code: 'FAQ-TK-07',
            question: 'Jika anak saya sudah mengerjakan Simulasi 5 kali, apakah kuota 2x Babak Penyisihan berkurang?',
            answer:
              'Tidak berkurang sama sekali! Babak Simulasi dibuka 24/7 tanpa batas dan tidak pernah memotong kuota ' + kuota + 'x per siswa per mapel untuk ujian resmi.',
          },
          {
            type: 'qa',
            code: 'FAQ-TK-08',
            question: 'Berapa jumlah soal, lama waktu pengerjaan, dan apakah ada pengurangan nilai jika jawaban salah?',
            answer:
              'Setiap sesi ujian menampilkan tepat 20 soal pilihan ganda acak dengan waktu pengerjaan ' + durasi + ' menit. Setiap jawaban benar bernilai 5 poin (maksimal 100), dan TIDAK ADA pengurangan nilai (minus) untuk jawaban salah. Sebaiknya seluruh 20 soal diisi sebelum dikumpulkan.',
          },
          {
            type: 'qa',
            code: 'FAQ-TK-09',
            question: 'Apakah anak saya sudah mengerjakan 1x Penyisihan dan dapat nilai 65, masih boleh mengulang lagi?',
            answer:
              'Masih bisa! Karena kuota resmi adalah ' + kuota + 'x per siswa per mapel, ananda masih memiliki 1x kesempatan lagi pada mapel tersebut untuk meraih nilai >= 70 (LOLOS). Sistem akan mengambil/mencatat hasil terbaik ananda pada rekap.',
          },
          {
            type: 'qa',
            code: 'FAQ-TK-10',
            question: 'Apakah anak PAUD/TK atau SD kelas 1 boleh didampingi orang tua saat mengoperasikan HP/membacakan tombol?',
            answer:
              'Untuk kategori PAUD/TK dan SD kelas awal, orang tua boleh membantu mengoperasikan teknis perangkat (klik login/scroll/klik selesai) tanpa membantu memberikan kunci jawaban, agar kemampuan asli anak terukur dengan jujur dan objektif.',
          },
          {
            type: 'qa',
            code: 'FAQ-TK-11',
            question: 'Kenapa saat mengerjakan ujian tiba-tiba layar soal jadi buram atau muncul peringatan pindah tab?',
            answer:
              'Itu adalah Sistem Anti-Cheat otomatis yang aktif jika layar browser kehilangan fokus (misalnya ada notifikasi WA terklik, panggilan telepon masuk, atau pindah tab). Cukup ketuk kembali layar soal, klik Lanjutkan, dan aktifkan mode Jangan Ganggu (DND) agar tidak terulang.',
          },
          {
            type: 'qa',
            code: 'FAQ-TK-12',
            question: 'Apakah kalau muncul 1x peringatan pindah tab karena telepon masuk, anak saya langsung didiskualifikasi?',
            answer:
              'Tidak otomatis didiskualifikasi, Ayah/Bunda. Anak tetap bisa melanjutkan ujian hingga selesai dan nilai tetap tersimpan. Namun pastikan tidak berpindah tab lagi karena jumlah pelanggaran terekam sebagai bahan evaluasi integritas oleh Tim Panitia Pusat.',
          },
          {
            type: 'qa',
            code: 'FAQ-TK-13',
            question: 'Di mana saya bisa melihat Silabus, Kisi-Kisi Materi, dan Juknis resmi sebelum anak ujian?',
            answer:
              'Silabus & kisi-kisi resmi dapat dibuka di ' + OFFICIAL_SILABUS_URL + ' dan Juknis lengkap Olimpiade di ' + OFFICIAL_JUKNIS_URL + '. Keduanya juga tersedia sebagai tombol langsung di halaman utama ' + portalUrl + '.',
          },
          {
            type: 'qa',
            code: 'FAQ-TK-14',
            question: 'Anak saya ingin menambah 1 mata pelajaran lagi setelah terlanjur mendaftar 1 mapel. Harus daftar akun baru?',
            answer:
              'Tidak perlu membuat akun ganda agar data nilai ananda tetap rapi dalam 1 profil. Cukup kirimkan Nama Lengkap Anak, Nomor WA Terdaftar, dan Mata Pelajaran yang ingin ditambahkan agar Admin Pusat langsung menambahkan mapel tersebut ke akun ananda.',
          },
          {
            type: 'qa',
            code: 'FAQ-TK-15',
            question: 'Apakah pengerjaan ujian boleh dilakukan di waktu fleksibel selama rentang jadwal masih dibuka?',
            answer:
              'Benar! Selama berada di dalam rentang waktu jadwal Babak Penyisihan atau Babak Final yang diumumkan panitia, peserta bebas memulai sesi ' + durasi + ' menit kapan saja di jam yang paling kondusif bagi anak.',
          },
          {
            type: 'qa',
            code: 'FAQ-TK-16',
            question: 'Mengapa semua peserta wajib bergabung ke Grup WhatsApp dan mengikuti Saluran WhatsApp OSN?',
            answer:
              'Karena informasi pembukaan jadwal babak resmi, pembaruan teknis mendadak, tautan pengumuman peserta lolos, serta informasi penerbitan E-Sertifikat dan jadwal Final disiarkan secara serentak dan cepat melalui Grup WA (' + OFFICIAL_WA_GROUP + ') dan Saluran WA (' + OFFICIAL_WA_CHANNEL + ').',
          },
          {
            type: 'subheading',
            title: '7.2 Penanganan 6 Kepanikan & Keberatan Teknis Orang Tua (OBJ-TK-01 s.d. OBJ-TK-06)',
          },
          {
            type: 'objection',
            code: 'OBJ-TK-01',
            customerSays: '"Aduh Mbak, anak saya tidak bisa login! Tulisannya Data Siswa Tidak Ditemukan, padahal sudah daftar!"',
            strategy: 'Tenangkan dulu, minta 3 data kunci untuk verifikasi cepat, dan cek 3 penyebab paling umum (ejaan nama, nomor WA, mapel/jenjang).',
            recommendedReply:
              'Tenang Ayah/Bunda, jangan panik ya, data ananda aman dan segera kita bantu cek. Biasanya pesan tersebut muncul karena perbedaan 1 huruf pada Nama Anak, perbedaan nomor WA yang dipakai saat daftar, atau pilihan Mapel/Kategori Kelas belum sesuai. Mohon kirimkan: (1) Nama Lengkap Anak, (2) Nomor WA saat daftar, dan (3) Jenjang + Mapel yang dipilih saat login agar kami cek dan bantu sekarang juga.',
          },
          {
            type: 'objection',
            code: 'OBJ-TK-02',
            customerSays: '"Ya ampun, tadi ada telepon masuk pas anak lagi ujian terus muncul peringatan Anti-Cheat! Apa nilai anak saya hangus?"',
            strategy: 'Segera redakan rasa cemas orang tua, pastikan nilai tetap aman, dan beri tips DND praktis.',
            recommendedReply:
              'Jangan khawatir Ayah/Bunda, nilai ananda TIDAK hangus dan tetap tersimpan dengan aman selama ananda menyelesaikan ujian hingga tombol Selesai. Peringatan tersebut adalah sensor otomatis saat layar berpindah karena telepon masuk. Untuk sesi berikutnya atau mapel lain, silakan aktifkan mode "Jangan Ganggu (Do Not Disturb)" di HP agar notifikasi dan telepon tidak mengganggu konsentrasi ananda ya.',
          },
          {
            type: 'objection',
            code: 'OBJ-TK-03',
            customerSays: '"HP anak saya tiba-tiba mati/sinyal hilang pas baru nomor 10, terus pas dibuka lagi kuotanya berkurang!"',
            strategy: 'Empati tinggi, jelaskan pemanfaatan sisa kuota ke-2 per mapel, dan tawarkan eskalasi reset jika kuota sudah 2/2.',
            recommendedReply:
              'Mohon maaf atas kendala jaringan yang dialami ananda, Ayah/Bunda. Karena setiap mata pelajaran memiliki kuota ' + kuota + 'x pengerjaan, jika tadi baru percobaan ke-1 ananda masih bisa langsung mengulang 1x lagi menggunakan koneksi yang lebih stabil. Namun apabila kuota mapel tersebut sudah terpakai 2/2 karena gangguan teknis total, silakan kirim Nama Anak, No WA, dan Mapelnya agar kami bantu ajukan evaluasi Reset Kuota ke Admin Pusat.',
          },
          {
            type: 'objection',
            code: 'OBJ-TK-04',
            customerSays: '"Kok saya bingung mau mulai dari mana? Saya kurang paham teknologi, takut salah pencet."',
            strategy: 'Gunakan bahasa super sederhana, hangat, step-by-step maksimal 4 langkah, dan sarankan coba Simulasi dulu.',
            recommendedReply:
              'Tidak perlu khawatir sama sekali Ayah/Bunda, caranya sangat mudah dan kami siap pandu pelan-pelan. Cukup: (1) Klik ' + portalUrl + ' di Google Chrome, (2) Pilih "Simulasi Ujian (Buka 24/7)" dulu supaya bebas latihan tanpa batas, (3) Pilih Mapel & Jenjang ananda, lalu (4) Ketik Nama Lengkap Anak + No WA terdaftar dan klik "MASUK & MULAI UJIAN". Kalau di tengah jalan ada yang bingung, kirim saja foto layarnya ke sini ya!',
          },
          {
            type: 'objection',
            code: 'OBJ-TK-05',
            customerSays: '"Kenapa waktu cuma 20 menit untuk 20 soal? Terlalu cepat buat anak SD!"',
            strategy: 'Jelaskan standar desain kalibrasi soal olimpiade + tips latihan Simulasi 24/7 tanpa batas.',
            recommendedReply:
              'Pertanyaan yang sangat bagus Ayah/Bunda. Soal-soal ATMA OSN 2026 memang dirancang khusus agar rata-rata dapat diselesaikan dalam 45-60 detik per soal sehingga durasi ' + durasi + ' menit untuk 20 soal sudah dikalibrasi sesuai jenjang (PAUD/TK, SD/MI, SMP/MTs). Tips terbaiknya, ajak ananda latihan dulu di menu Simulasi Ujian (24/7 bebas kuota) dan pelajari kisi-kisi di ' + OFFICIAL_SILABUS_URL + ' agar lebih tenang dan terbiasa dengan timer.',
          },
          {
            type: 'objection',
            code: 'OBJ-TK-06',
            customerSays: '"Saya tadi salah ketik nama anak / salah pilih sekolah waktu daftar, apakah harus bayar atau daftar ulang?"',
            strategy: 'Tegaskan tidak perlu daftar ulang dan perbaikan ejaan gratis melalui Admin Pusat.',
            recommendedReply:
              'Tidak perlu mendaftar ulang dan tidak ada biaya perbaikan data ya Ayah/Bunda. Cukup kirimkan ke sini: Nama yang salah (saat daftar), Ejaan Nama/Sekolah yang benar, Nomor WA terdaftar, dan NISN ananda. Tim Admin Pusat kami akan langsung memperbarui data pada akun asli ananda agar tercetak rapi di E-Sertifikat.',
          },
        ],
      },

      // =========================================================================
      // BAB 8
      // =========================================================================
      {
        number: 'BAB 8',
        title: '9 TEMPLATE BALASAN WHATSAPP SIAP KIRIM & MATRIKS ESKALASI TEKNIS KE ADMIN PUSAT',
        summary:
          'Koleksi 9 pesan WhatsApp siap copy-paste / otomatisasi bot WA CS AI (WA-TK-01 s.d. WA-TK-09) serta batas tegas eskalasi ke Admin Manusia.',
        blocks: [
          {
            type: 'subheading',
            title: '8.1 9 Template Balasan WhatsApp Resmi WA CS AI (WA-TK-01 s.d. WA-TK-09)',
          },
          {
            type: 'wa_template',
            code: 'WA-TK-01',
            title: 'Sambutan & Panduan Cepat Pendaftaran Peserta Baru',
            triggerCondition: 'Calon peserta/orang tua bertanya "Cara daftar OSN bagaimana?"',
            message:
              'Halo Ayah/Bunda! Terima kasih telah menghubungi CS Resmi *ATMA Olimpiade Siswa Nasional (OSN 2026)*.\n\nPendaftaran sangat mudah (langsung via browser tanpa install aplikasi):\n1. Buka portal resmi: ' + portalUrl + '\n2. Klik tombol *DAFTAR PESERTA SEKARANG* (tab Daftar Baru)\n3. Isi data Orang Tua/Wali + No WA aktif\n4. Isi data Anak (bisa daftar lebih dari 1 anak & lebih dari 1 mapel sekaligus!)\n5. Klik Daftar & screenshot *Token Akses* ananda\n\n*WAJIB JOIN kanal informasi resmi OSN:*\n- Grup WA: ' + OFFICIAL_WA_GROUP + '\n- Saluran WA: ' + OFFICIAL_WA_CHANNEL + '\n\nJika butuh bantuan saat mengisi formulir, silakan chat di sini ya!',
          },
          {
            type: 'wa_template',
            code: 'WA-TK-02',
            title: 'Panduan Login Siswa & Mulai Ujian CBT',
            triggerCondition: 'Peserta sudah terdaftar dan bertanya cara masuk ke ruang ujian',
            message:
              'Halo Ayah/Bunda! Berikut panduan cepat *Login & Mulai Ujian CBT*:\n\n1. Buka ' + portalUrl + ' lewat *Google Chrome / Safari*\n2. Pastikan di tab *Login Siswa*\n3. Pilih *Jenis Ujian* (Simulasi 24/7 / Penyisihan / Final), *Mata Pelajaran*, dan *Kategori Kelas* sesuai pendaftaran\n4. Ketik *Nama Lengkap Anak* & *Nomor WA Terdaftar* (format 08... atau 628... keduanya bisa)\n5. Klik *MASUK & MULAI UJIAN SEKARANG*\n\nTips: Coba *Simulasi Ujian (24/7)* dulu ya (bebas kuota, tidak memotong jatah ' + kuota + 'x per mapel). Semoga ananda lancar dan meraih nilai terbaik!',
          },
          {
            type: 'wa_template',
            code: 'WA-TK-03',
            title: 'Pengiriman Link Silabus, Kisi-Kisi & Juknis Resmi',
            triggerCondition: 'Orang tua meminta materi belajar, silabus, kisi-kisi soal, atau Juknis',
            message:
              'Berikut tautan resmi persiapan belajar ananda untuk *ATMA OSN 2026*:\n\n1. *Silabus, Kisi-Kisi & Materi:*\n' + OFFICIAL_SILABUS_URL + '\n2. *Petunjuk Teknis (Juknis) Olimpiade:*\n' + OFFICIAL_JUKNIS_URL + '\n3. *Latihan Simulasi CBT 24/7 (Gratis & Bebas Kuota):*\n' + portalUrl + '\n\nSilakan dipelajari bersama ananda ya, Ayah/Bunda. Semangat berprestasi!',
          },
          {
            type: 'wa_template',
            code: 'WA-TK-04',
            title: 'Bantuan Error "Data Siswa Tidak Ditemukan"',
            triggerCondition: 'Orang tua melapor gagal login / nama tidak ditemukan',
            message:
              'Halo Ayah/Bunda, mohon jangan khawatir, kami bantu cek datanya sekarang ya.\n\nAgar cepat kami temukan di sistem CBT, mohon balas dengan format berikut:\n- *Nama Lengkap Anak:* ...\n- *Nomor WA saat daftar:* ...\n- *Asal Sekolah:* ...\n- *Jenjang & Mapel yang dicoba:* ...\n\nCatatan: Pastikan membuka ' + portalUrl + ' melalui Google Chrome/Safari dan ejaan nama sesuai saat mendaftar. Kami tunggu datanya ya!',
          },
          {
            type: 'wa_template',
            code: 'WA-TK-05',
            title: 'Penjelasan Kuota 2x Per Siswa Per Mapel',
            triggerCondition: 'Orang tua bertanya tentang kuota ujian atau takut kuota mapel lain ikut habis',
            message:
              'Informasi resmi kebijakan kuota ujian *ATMA OSN 2026*:\n\n- Kuota ujian resmi (Penyisihan/Final) adalah *' + kuota + 'x PER SISWA PER MATA PELAJARAN*.\n- Jika ananda mengikuti Matematika dan IPA, maka Matematika punya jatah *' + kuota + 'x sendiri* dan IPA juga punya jatah *' + kuota + 'x sendiri* (tidak saling memotong).\n- Khusus *Simulasi Ujian (24/7)* bersifat *BEBAS KUOTA* (boleh latihan berkali-kali).\n\nApabila ada kendala sinyal/gangguan teknis yang menghabiskan kuota, silakan infokan ke kami agar dibantu pengecekan oleh Admin Pusat.',
          },
          {
            type: 'wa_template',
            code: 'WA-TK-06',
            title: 'Penjelasan & Solusi Peringatan Anti-Cheat / Layar Buram',
            triggerCondition: 'Orang tua melapor muncul peringatan pindah tab atau layar soal buram',
            message:
              'Tenang Ayah/Bunda, itu adalah fitur *Sistem Anti-Cheat* otomatis saat browser sempat berpindah fokus (misalnya karena telepon masuk atau notifikasi WA).\n\nLangkah cepat agar ujian kembali lancar:\n1. Ketuk kembali area layar soal ujian CBT (klik *Lanjutkan* jika muncul popup)\n2. Aktifkan mode *Jangan Ganggu (Do Not Disturb / DND)* di HP\n3. Tutup aplikasi melayang (pop-up chat) dan jangan berpindah tab sampai tombol *Selesai Ujian* ditekan\n\nJawaban ananda tetap terekam aman selama diselesaikan sampai akhir. Semangat untuk ananda!',
          },
          {
            type: 'wa_template',
            code: 'WA-TK-07',
            title: 'Format Permohonan Koreksi Data / Tambah Mapel ke Admin',
            triggerCondition: 'Peserta salah ketik nama/sekolah/jenjang/NISN atau ingin tambah mapel',
            message:
              'Baik Ayah/Bunda, tidak perlu mendaftar akun baru ya agar data nilai ananda tetap rapi dalam 1 profil.\n\nMohon lengkapi format pembaruan data berikut:\n- *Nama Terdaftar Saat Ini:* ...\n- *No WA Terdaftar:* ...\n- *Data yang Ingin Diubah / Mapel Tambahan:* ...\n- *NISN Ananda (jika ada):* ...\n\nSetelah Anda kirimkan, kami teruskan segera ke *Admin Pusat (' + waAdmin + ')* untuk pembaruan data di sistem CBT.',
          },
          {
            type: 'wa_template',
            code: 'WA-TK-08',
            title: 'Format Pengajuan Evaluasi Reset Kuota Per Mapel',
            triggerCondition: 'Kuota 2/2 habis akibat force majeure (HP mati / jaringan terputus total)',
            message:
              'Kami turut prihatin atas kendala teknis yang dialami ananda. Untuk pengajuan evaluasi *Reset Kuota Per Mapel* ke Admin Pusat, mohon kirimkan data berikut:\n- *Nama Lengkap Anak:* ...\n- *No WA Terdaftar:* ...\n- *Babak & Mata Pelajaran:* ...\n- *Kronologi Singkat Kendala:* (misal: listrik padam / sinyal terputus di nomor 8)\n\nTim Admin Pusat akan segera meninjau log pengerjaan ananda dan mengabari kembali setelah kuota dibuka.',
          },
          {
            type: 'wa_template',
            code: 'WA-TK-09',
            title: 'Reminder Wajib Join Grup & Saluran WhatsApp Resmi',
            triggerCondition: 'Menutup percakapan pendaftaran baru atau peserta yang belum tahu jadwal',
            message:
              'Sebagai pengingat penting, seluruh peserta terdaftar *WAJIB* bergabung ke 2 kanal resmi berikut agar tidak tertinggal jadwal Penyisihan, pengumuman lolos, teknis Babak Final, dan distribusi E-Sertifikat:\n\n1. *Grup WhatsApp Resmi OSN:*\n' + OFFICIAL_WA_GROUP + '\n2. *Saluran (Channel) WhatsApp Resmi OSN:*\n' + OFFICIAL_WA_CHANNEL + '\n\nJika masih ada hal lain yang ingin ditanyakan, kami siap membantu kapan saja!',
          },
          {
            type: 'subheading',
            title: '8.2 Matriks Eskalasi Teknis ke Admin Manusia',
          },
          {
            type: 'table',
            title: 'Tabel 8.1 Batas Wewenang WA CS AI vs Eskalasi Wajib ke Admin Pusat',
            headers: ['Jenis Permintaan', 'Ditangani WA CS AI?', 'Tindakan Eskalasi ke Admin (' + waAdmin + ')'],
            colWidths: [30, 22, 48],
            rows: [
              ['Panduan daftar, login, simulasi, silabus, juknis, tips anti-cheat', 'YA (100% Mandiri)', 'Tidak perlu eskalasi kecuali kendala belum teratasi setelah 2 langkah panduan.'],
              ['Koreksi Nama, Sekolah, Jenjang, Nomor WA, atau NISN', 'Kumpulkan Data Saja', 'WAJIB eskalasi ke Admin Pusat agar diperbarui langsung di Dashboard Admin Tab 2.'],
              ['Penambahan Mata Pelajaran baru pada akun terdaftar', 'Kumpulkan Data Saja', 'WAJIB eskalasi ke Admin Pusat untuk update pilihanMapel akun siswa.'],
              ['Permintaan Reset Kuota 2x pada mapel tertentu', 'Kumpulkan Kronologi', 'WAJIB eskalasi ke Admin Pusat untuk verifikasi log dan klik Reset Kuota Per Mapel.'],
              ['Aktivasi status AKTIF_LUNAS Tiket Final / Puspresnas', 'Arahkan Form & Cek', 'WAJIB eskalasi ke Admin Pusat untuk verifikasi mutasi ' + rekening + '.'],
            ],
          },
        ],
      },
    ],
  };
}
