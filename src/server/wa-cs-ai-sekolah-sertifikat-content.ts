import type { KnowledgeDocConfigInput, KnowledgePdfDocument } from './wa-cs-ai-knowledge-content';

const OFFICIAL_PORTAL_URL = 'https://ujiancbt.ai.studio/';
const OFFICIAL_PUSPRESNAS_URL = 'https://puspresnas-lovat.vercel.app/';
const OFFICIAL_WA_GROUP = 'https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2';
const OFFICIAL_WA_CHANNEL = 'https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m';
const OFFICIAL_CONFIRM_FORM = 'https://forms.gle/rtYc4vscQ2vfKfpAA';
const BONUS_PLAYBOOK_URL =
  'https://drive.google.com/drive/folders/1NOcl4hoPVUnQ6lwu4sYp5tnOhovY6JD6?usp=sharing';
const BONUS_BANKSOAL_URL =
  'https://drive.google.com/drive/folders/1XxF-kAjuYoOavKgIYO4zQ8-KmPyS2SLr?usp=sharing';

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

export function buildSekolahSertifikatPrivasiKnowledgeDoc(
  cfg: KnowledgeDocConfigInput = {}
): KnowledgePdfDocument {
  const rekening = String(cfg.rekeningPembayaran || 'BCA 555-512-4926 A/N ATMA').trim();
  const waAdmin = formatWaDisplay(cfg.waAdminFinal);
  const kuota = String(cfg.batasKuotaUjian || '2').trim();
  const portalUrl = String(cfg.appUrl || OFFICIAL_PORTAL_URL).trim() || OFFICIAL_PORTAL_URL;
  const issuedDate = formatDateId(cfg.generatedDateLabel);

  return {
    id: 'kemitraan-sekolah-esertifikat-bonus-privasi',
    fileName: 'Knowledge_Base_WA_CS_AI_Perwakilan_Sekolah_ESertifikat_Bonus_UUPDP_OSN_2026.pdf',
    docCode: 'KB-CSAI/OSN-SEKOLAH-SERTIFIKAT/2026/05',
    version: 'Versi 1.0 (Master SOP Kemitraan Sekolah, E-Sertifikat, Bonus Closing & UU PDP WA CS AI)',
    issuedDate,
    badgeText: 'DOKUMEN PENGETAHUAN RESMI WA CS AI - MODUL 05',
    title: 'KNOWLEDGE BASE WA CS AI: PENDAFTARAN PERWAKILAN SEKOLAH, E-SERTIFIKAT 3 BABAK, VERIFIKASI PUSPRESNAS, KLAIM BONUS CLOSING & PRIVASI UU PDP',
    subtitle:
      'Referensi Super Rinci Layanan Kolektif Guru/Sekolah, Legalitas & Cara Unduh E-Sertifikat, Klaim Bonus Rp 1 Juta Peserta Closing, serta Kepatuhan UU No. 27 Tahun 2022 (UU PDP) - ATMA OSN 2026',
    audience: 'WhatsApp CS AI Agent, Tim Kemitraan Sekolah, Kepala Sekolah, Guru Pembimbing (PIC) & Orang Tua',
    institution: 'LEMBAGA KURSUS DAN PELATIHAN (LKP) PRESTASI NUSANTARA - PLATFORM ATMA',
    legalLine:
      'Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023 | SK Kemenkumham AHU-051647.AH.01.30.Tahun 2023 | NPSN: K9997632',
    keyFacts: [
      { label: 'Program Perwakilan Sekolah', value: '4 Benefit Eksklusif PIC Sekolah + Pendaftaran Kolektif Multi-Siswa' },
      { label: 'E-Sertifikat Resmi 3 Babak', value: 'Simulasi, Penyisihan & Final (Terbuka saat AKTIF_LUNAS + Validasi)' },
      { label: 'Portal Verifikasi Sertifikat', value: OFFICIAL_PUSPRESNAS_URL },
      { label: '2 Bonus Eksklusif Closing', value: 'OSN Playbook (Rp 1 Juta Free) & Bank Soal Strategi Juara' },
      { label: 'Biaya Resmi (Per Siswa/Mapel)', value: 'Tiket Final Rp 99.000 | Exclusive Puspresnas Rp 199.000' },
      { label: 'Perlindungan Data (UU PDP)', value: 'UU No. 27/2022 | 7 Kolom Sensitif Publik Disembunyikan Ketat' },
    ],
    chapters: [
      // =========================================================================
      // BAB 1
      // =========================================================================
      {
        number: 'BAB 1',
        title: 'ATURAN EMAS WA CS AI & EKOSISTEM KEMITRAAN SEKOLAH, E-SERTIFIKAT, BONUS & UU PDP',
        summary:
          'Pedoman baku anti-halusinasi bagi WA CS AI saat melayani Kepala Sekolah, Guru Pembimbing (PIC), serta orang tua terkait pendaftaran kolektif sekolah, sertifikat resmi, bonus closing, dan keamanan data.',
        blocks: [
          {
            type: 'callout',
            tone: 'rule',
            title: 'GUARDRAILS MUTLAK WA CS AI (SEKOLAH, E-SERTIFIKAT, BONUS & PRIVASI UU PDP)',
            lines: [
              '1. DILARANG MENJANJIKAN DISKON PERSENTASE TERTENTU SECARA SEPIHAK. Untuk program "Kuota Khusus & Diskon Kolektif Rombongan Sekolah", WA CS AI wajib menjelaskan 4 benefit resmi perwakilan sekolah lalu mengarahkan Guru Pembimbing/PIC mengisi form kolektif di portal dan berkoordinasi dengan Admin Pusat (' + waAdmin + ') untuk penetapan skema kuota/diskon rombongan resmi.',
              '2. ATURAN KUNCI E-SERTIFIKAT FINAL WAJIB DIUCAPKAN PERSIS: Meskipun peserta sudah berstatus AKTIF_LUNAS (Rp 99.000/siswa/mapel) dan telah mengerjakan Babak Final, tombol unduh E-Sertifikat Final OTOMATIS TERKUNCI sampai Admin/Panitia Pusat menetapkan predikat juara resmi. Pesan sistem resminya adalah: "Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN)."',
              '3. BEDAKAN TEGAS 2 LAYANAN BERBAYAR (PER SISWA PER MAPEL): (a) Tiket Babak Final = Rp 99.000 per siswa per mapel (membuka akses Ujian Final, E-Sertifikat 3 Babak, dan 2 Bonus Eksklusif Closing), sedangkan (b) Paket Dokumen Resmi Puspresnas Exclusive = Rp 199.000 per siswa per mapel (Surat Keterangan Rekomendasi Kurasi 2 Hal. + Laporan Analisis Capaian Akademik 5 Hal. PDF resmi bersih tanpa watermark preview).',
              '4. DILARANG MEMBAGIKAN TAUTAN GOOGLE DRIVE BONUS CLOSING KEPADA PESERTA YANG BELUM AKTIF_LUNAS. Selalu arahkan peserta mengecek & mengklaim bonus secara resmi melalui tombol "Klaim Bonus Eksklusif Peserta Closing" di ' + portalUrl + '.',
              '5. PRIVASI DATA (UU PDP / UU No. 27 Tahun 2022): WA CS AI dilarang pernah membocorkan nomor WA, email, alamat, NISN, atau token akses milik peserta lain kepada pihak mana pun di luar wali/PIC resmi yang terverifikasi.',
            ],
          },
          {
            type: 'subheading',
            title: '1.1 Peta Lengkap Layanan Pasca-Pendaftaran & Kemitraan Institusi',
          },
          {
            type: 'table',
            title: 'Tabel 1.1 Ringkasan 4 Pilar Layanan pada Modul 05',
            headers: ['Pilar Layanan', 'Sasaran Utama', 'Akses di Portal Resmi', 'Syarat Utama'],
            colWidths: [22, 22, 28, 28],
            rows: [
              [
                'Perwakilan Sekolah (Kolektif PIC)',
                'Kepala Sekolah, Guru Pembimbing, Operator Sekolah/Madrasah',
                'Tombol "Daftar Sebagai Perwakilan Sekolah & Dapatkan Benefit Khusus"',
                'Data Sekolah + PIC Guru (Nama, No WA, Email) + Daftar Siswa Peserta.',
              ],
              [
                'E-Sertifikat Resmi 3 Babak',
                'Peserta Simulasi, Penyisihan & Final',
                'Dashboard Hasil Ujian Siswa & Portal Verifikasi Puspresnas',
                'Status AKTIF_LUNAS pada mapel terkait (+ validasi juara khusus Final).',
              ],
              [
                'Klaim 2 Bonus Eksklusif Closing',
                'Peserta Closing Tiket Final (AKTIF_LUNAS)',
                'Tombol "Klaim Bonus Eksklusif Peserta Closing" di Beranda Portal',
                'Verifikasi Nama/No WA/Token pada akun berstatus AKTIF_LUNAS.',
              ],
              [
                'Kebijakan Privasi (UU PDP)',
                'Orang Tua, Sekolah & Regulator Pendidikan',
                'Tautan footer "Kebijakan Privasi & Perlindungan Data Peserta (UU PDP)"',
                'Terbuka untuk publik; dokumen PDF resmi 3 halaman dapat diunduh bebas.',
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
        title: 'PANDUAN SUPER RINCI PENDAFTARAN PERWAKILAN SEKOLAH & 4 BENEFIT EKSKLUSIF PIC',
        summary:
          'Alur pendaftaran kolektif rombongan siswa oleh Guru Pembimbing/Kepala Sekolah, rincian 4 benefit eksklusif institusi, serta skema administrasi kolektif sekolah.',
        blocks: [
          {
            type: 'subheading',
            title: '2.1 4 Benefit Eksklusif Perwakilan Sekolah (Resmi Terdaftar di Sistem)',
          },
          {
            type: 'table',
            title: 'Tabel 2.1 Rincian 4 Benefit Eksklusif Program Perwakilan Sekolah ATMA OSN 2026',
            headers: ['No & Nama Benefit', 'Penjelasan Lengkap Manfaat bagi Sekolah', 'Nilai Tambah untuk Institusi'],
            colWidths: [28, 40, 32],
            rows: [
              [
                '1. Laporan Hasil Kolektif Sekolah',
                'Rekapitulasi nilai dan analisis performa kompetensi seluruh siswa perwakilan sekolah dalam satu berkas laporan terpadu.',
                'Memudahkan Kepala Sekolah & Guru memetakan mutu akademik siswa per bidang lomba.',
              ],
              [
                '2. Piagam Apresiasi Guru Pembimbing & Kepala Sekolah',
                'E-Piagam resmi penghargaan tingkat nasional bagi Kepala Sekolah dan Guru Pembimbing (PIC) yang telah membina delegasi sekolah.',
                'Berguna sebagai bukti kinerja/portofolio pembinaan prestasi sekolah & akreditasi.',
              ],
              [
                '3. Kuota Khusus & Diskon Kolektif Rombongan',
                'Jalur pendaftaran rombongan sekolah dengan fasilitas pengaturan kuota khusus serta koordinasi biaya kolektif bersama Panitia Pusat.',
                'Lebih efisien dan terkoordinasi bagi sekolah yang mengirim banyak delegasi sekaligus.',
              ],
              [
                '4. Priority Support Panitia Pusat',
                'Layanan verifikasi pendaftaran, kendala teknis login massal, dan pendampingan prioritas langsung melalui PIC Panitia Pusat OSN.',
                'Respons lebih cepat saat pelaksanaan ujian serentak di laboratorium komputer sekolah.',
              ],
            ],
          },
          {
            type: 'subheading',
            title: '2.2 Langkah-demi-Langkah Pendaftaran Kolektif oleh Guru Pembimbing (PIC)',
          },
          {
            type: 'steps',
            title: 'Prosedur 6 Langkah Pendaftaran Perwakilan Sekolah di Portal Resmi',
            steps: [
              {
                stepTitle: 'Buka Portal Resmi & Klik Tombol "Daftar Sebagai Perwakilan Sekolah"',
                detail:
                  'Guru Pembimbing/Operator membuka ' + portalUrl + ' lalu mengklik tombol "Daftar Sebagai Perwakilan Sekolah & Dapatkan Benefit Khusus" di panel kiri/atas beranda.',
              },
              {
                stepTitle: 'Isi Identitas Sekolah & Guru Pembimbing (PIC)',
                detail:
                  'Lengkapi 4 kolom wajib PIC: (1) Nama Asal Sekolah / Madrasah (misal: SMP Negeri 1 Surabaya), (2) Nama Lengkap Guru Pembimbing beserta gelar, (3) Nomor WhatsApp Aktif PIC, dan (4) Email Resmi PIC/Sekolah.',
              },
              {
                stepTitle: 'Input Daftar Siswa Delegasi Sekolah (Multi-Siswa & Multi-Mapel)',
                detail:
                  'Klik "+ Tambah Siswa" untuk menambah baris siswa sebanyak jumlah delegasi. Pada tiap baris, ketik Nama Lengkap Siswa (huruf kapital sesuai Dapodik), pilih Kategori Jenjang (A/B/C), dan centang Mata Pelajaran (Mat, IPA, Indo, Ing).',
              },
              {
                stepTitle: 'Kirim Pendaftaran Kolektif & Simpan Daftar Token Siswa',
                detail:
                  'Klik tombol kirim pendaftaran kolektif. Sistem secara otomatis mendaftarkan seluruh siswa delegasi ke database CBT sekaligus menerbitkan Token Akses unik masing-masing siswa di bawah koordinasi WA PIC Sekolah.',
              },
              {
                stepTitle: 'Koordinasi Pelaksanaan Ujian Serentak & Grup WA Resmi',
                detail:
                  'Guru Pembimbing (PIC) bergabung ke Grup WA resmi (' + OFFICIAL_WA_GROUP + ') dan Saluran WA (' + OFFICIAL_WA_CHANNEL + '). Siswa dapat mengerjakan ujian bersama-sama di ruang lab komputer sekolah maupun dari rumah masing-masing.',
              },
              {
                stepTitle: 'Skema Pembayaran Kolektif Tiket Final & Dokumen Puspresnas (Opsional)',
                detail:
                  'Bagi delegasi sekolah yang lolos Penyisihan (>= 70) dan ingin maju ke Babak Final secara kolektif, PIC Sekolah dapat mentransfer pembayaran gabungan ke rekening resmi ' + rekening + ' (dasar tarif Rp 99.000/siswa/mapel untuk Tiket Final dan Rp 199.000/siswa/mapel untuk Paket Exclusive Puspresnas) lalu menghubungi Admin Pusat (' + waAdmin + ') untuk verifikasi dan aktivasi massal.',
              },
            ],
          },
          {
            type: 'callout',
            tone: 'info',
            title: 'CATATAN PENTING UNTUK SEKOLAH YANG MENGIRIM > 20 SISWA (EXCEL / BULK)',
            lines: [
              '- Jika sekolah ingin mendaftarkan rombongan besar (misal 25, 50, atau 100 siswa sekaligus), Guru Pembimbing tetap disarankan mengisi data PIC terlebih dahulu lalu menghubungi WA Admin Pusat (' + waAdmin + ') untuk pendampingan impor massal agar tidak perlu mengetik satu per satu secara manual.',
              '- Setiap siswa delegasi sekolah tetap memiliki kuota ' + kuota + 'x per siswa per mapel secara independen.',
            ],
          },
        ],
      },

      // =========================================================================
      // BAB 3
      // =========================================================================
      {
        number: 'BAB 3',
        title: 'PANDUAN SUPER RINCI E-SERTIFIKAT RESMI 3 BABAK (SYARAT, LEGALITAS, KUNCI & CETAK)',
        summary:
          'Rincian lengkap E-Sertifikat Simulasi, Babak Penyisihan, dan Babak Final: elemen legalitas resmi, syarat buka kunci, aturan khusus kunci E-Sertifikat Final, dan panduan unduh serta cetak.',
        blocks: [
          {
            type: 'subheading',
            title: '3.1 Perbandingan E-Sertifikat pada 3 Babak Ujian',
          },
          {
            type: 'table',
            title: 'Tabel 3.1 Ketentuan E-Sertifikat Resmi ATMA OSN 2026 per Babak',
            headers: ['Jenis E-Sertifikat', 'Format Nomor Seri', 'Syarat Pembukaan Kunci Unduh', 'Informasi yang Tercantum'],
            colWidths: [20, 22, 28, 30],
            rows: [
              [
                'E-Sertifikat Babak Simulasi',
                'OSN/SIM/2026/XXXXX',
                'Peserta menyelesaikan Simulasi dan memiliki status Tiket Final AKTIF_LUNAS pada mapel terkait.',
                'Nama Anak, Sekolah, Kategori, Mapel, Skor Akhir, Grade, QR Verifikasi, Stempel LKP & OSN.',
              ],
              [
                'E-Sertifikat Babak Penyisihan',
                'OSN/PYS/2026/XXXXX',
                'Peserta menyelesaikan Babak Penyisihan dan telah melunasi Tiket Final (AKTIF_LUNAS) pada mapel terkait.',
                'Nama Anak, Sekolah, No Peserta, Status Kelulusan Penyisihan, Mapel, Skor/Grade, Legalitas & QR.',
              ],
              [
                'E-Sertifikat Babak Final (Juara / Finalis)',
                'OSN/FIN/2026/XXXXX',
                'WAJIB 2 SYARAT: (1) Status AKTIF_LUNAS pada mapel terkait, DAN (2) Predikat Juara Final telah ditetapkan & disahkan secara resmi oleh Panitia/Admin Pusat.',
                'Nama Anak, Sekolah, Predikat Juara Resmi (JUARA 1/2/3/FINALIS TERBAIK), Skor Final, Tanda Tangan Ketua Panitia & Direktur LKP, Stempel & QR.',
              ],
            ],
          },
          {
            type: 'callout',
            tone: 'warning',
            title: 'MENGAPA E-SERTIFIKAT FINAL TERKUNCI PADAHAL SUDAH LUNAS & SELESAI UJIAN?',
            lines: [
              '- Ini adalah prosedur pengamanan integritas resmi Panitia Pusat OSN 2026.',
              '- Setelah peserta menyelesaikan ujian Babak Final, sistem akan menahan sementara tombol unduhan E-Sertifikat Final dengan notifikasi resmi: "Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN)."',
              '- Panitia Pusat akan meninjau akurasi skor, waktu pengerjaan, dan catatan anti-cheat terlebih dahulu sebelum menetapkan predikat resmi (JUARA 1, JUARA 2, JUARA 3, atau FINALIS TERBAIK).',
              '- Begitu Admin Pusat mengesahkan predikat juara resmi pada akun siswa, tombol "Unduh E-Sertifikat Final" OTOMATIS TERBUKA tanpa biaya tambahan apa pun.',
            ],
          },
          {
            type: 'subheading',
            title: '3.2 Elemen Legalitas & Keaslian pada E-Sertifikat Resmi',
          },
          {
            type: 'bullets',
            title: '7 Komponen Keabsahan yang Tercetak pada Setiap E-Sertifikat ATMA OSN 2026',
            items: [
              'Kop Resmi Lembaga Penyelenggara: Lembaga Kursus dan Pelatihan (LKP) Prestasi Nusantara bersama emblem resmi ATMA, OSN, Kemendikdasmen/Puspresnas, dan Rumah Pendidikan.',
              'Nomor Legalitas Lengkap: Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023, SK Kemenkumham RI AHU-051647.AH.01.30.Tahun 2023, dan NPSN K9997632.',
              'Nomor Seri Sertifikat Unik per Peserta dan per Babak (tercatat dalam basis data verifikasi online).',
              'QR Code Verifikasi Digital yang dapat dipindai untuk mencocokkan keaslian identitas dan skor peserta.',
              'Tanda Tangan & Stempel Basah Digital Ketua Panitia Pelaksana OSN 2026.',
              'Pengesahan & Stempel Resmi Direktur LKP Prestasi Nusantara.',
              'Rincian Akademik Transparan: Nama Peserta, Asal Sekolah, Nomor Peserta, Kategori Jenjang, Bidang Lomba (Mata Pelajaran), Skor Akhir (0-100), dan Predikat/Grade.',
            ],
          },
          {
            type: 'subheading',
            title: '3.3 Cara Unduh & Tips Cetak Fisik E-Sertifikat Kualitas Terbaik',
          },
          {
            type: 'steps',
            title: 'Panduan 4 Langkah Mengunduh & Mencetak E-Sertifikat',
            steps: [
              {
                stepTitle: 'Pastikan Status Mapel Sudah AKTIF_LUNAS & Data Identitas Benar',
                detail:
                  'Cek ejaan Nama Lengkap Anak dan Asal Sekolah sebelum mengunduh. Jika ada salah ketik 1 huruf saja, minta Admin koreksi dulu agar piagam tercetak sempurna.',
              },
              {
                stepTitle: 'Buka Menu Unduh E-Sertifikat di Layar Hasil / Portal Verifikasi',
                detail:
                  'Klik tombol "Unduh E-Sertifikat Resmi" setelah menyelesaikan ujian atau cek ketersediaan sertifikat di portal verifikasi resmi ' + OFFICIAL_PUSPRESNAS_URL + '.',
              },
              {
                stepTitle: 'Simpan File Resolusi Tinggi di Google Drive / Penyimpanan Cloud',
                detail:
                  'Simpan salinan digital file sertifikat agar tidak hilang jika ganti HP di kemudian hari, sekaligus memudahkan unggah berkas PPDB/SPMB online.',
              },
              {
                stepTitle: 'Rekomendasi Cetak Fisik (Print)',
                detail:
                  'Cetak pada ukuran kertas A4 Landscape menggunakan kertas Linen, Art Carton 230-260 gsm, atau Concorde dengan setelan "Full Color / High Quality / Fit to Page" tanpa memotong margin.',
              },
            ],
          },
        ],
      },

      // =========================================================================
      // BAB 4
      // =========================================================================
      {
        number: 'BAB 4',
        title: 'VERIFIKASI SERTIFIKAT PUSPRESNAS, KURASI PPDB/SPMB & PERBEDAAN PAKET DOKUMEN',
        summary:
          'Cara memverifikasi keaslian sertifikat pada portal Pusat Prestasi Nasional terhubung, fungsi portofolio untuk jalur prestasi (PPDB/SPMB), dan perbandingan tegas Paket Rp 99.000 vs Rp 199.000.',
        blocks: [
          {
            type: 'subheading',
            title: '4.1 Cara Cek & Verifikasi Keaslian Sertifikat di Portal Puspresnas Terhubung',
          },
          {
            type: 'steps',
            title: 'Langkah Verifikasi Sertifikat Online (Untuk Orang Tua, Sekolah & Panitia PPDB)',
            steps: [
              {
                stepTitle: 'Buka Portal Verifikasi Resmi',
                detail:
                  'Klik tombol "Cek Sertifikat Puspresnas" di halaman utama ' + portalUrl + ' atau langsung kunjungi ' + OFFICIAL_PUSPRESNAS_URL + '.',
              },
              {
                stepTitle: 'Masukkan Kata Kunci Pencarian Sertifikat',
                detail:
                  'Cari menggunakan Nomor Sertifikat (misal OSN/PYS/2026/...), Nama Lengkap Peserta, ID Siswa, atau Token Akses. Data sertifikat tersinkron secara real-time dengan database pusat CBT ATMA OSN 2026.',
              },
              {
                stepTitle: 'Cocokkan Data Terverifikasi pada Layar',
                detail:
                  'Pastikan Nama Peserta, Asal Sekolah, Mata Pelajaran, Babak, Skor Akhir, dan Predikat yang tampil di portal online sama persis dengan sertifikat cetak/PDF yang dimiliki peserta.',
              },
            ],
          },
          {
            type: 'subheading',
            title: '4.2 Tabel Perbandingan Tegas: E-Sertifikat Tiket Final (Rp 99.000) vs Dokumen Exclusive Puspresnas (Rp 199.000)',
          },
          {
            type: 'table',
            title: 'Tabel 4.1 Perbandingan Detail Layanan Resmi Per Siswa Per Mapel',
            headers: ['Aspek Perbandingan', 'Tiket Babak Final (Rp 99.000 / siswa / mapel)', 'Dokumen Exclusive Puspresnas (Rp 199.000 / siswa / mapel)'],
            colWidths: [24, 38, 38],
            rows: [
              [
                'Biaya Resmi (Per Mapel)',
                'Rp 99.000 per siswa per mapel (transfer ke ' + rekening + ').',
                'Rp 199.000 per siswa per mapel (transfer ke ' + rekening + ').',
              ],
              [
                'Syarat Kepesertaan',
                'Terdaftar & lolos Babak Penyisihan (atau peserta yang mengaktifkan jalur Final sesuai ketentuan).',
                'Khusus peserta yang sudah berstatus AKTIF_LUNAS pada mapel terkait dan sudah melengkapi NISN.',
              ],
              [
                'Hak Akses Ujian & Bonus',
                'Membuka kunci Ujian Babak Final (kuota ' + kuota + 'x/mapel) + 2 Bonus Eksklusif Closing (OSN Playbook + Bank Soal).',
                'Fokus pada penerbitan 2 berkas resmi pengesahan & diagnostik akademik (bukan pengganti Tiket Final).',
              ],
              [
                'Dokumen yang Didapat',
                'E-Sertifikat Resmi 3 Babak (Simulasi, Penyisihan, dan Final setelah validasi juara Panitia OSN).',
                '2 File PDF Resmi Bersih (Total 7 Hal.): (1) Surat Keterangan & Rekomendasi Kurasi Prestasi (2 Hal.) + (2) Laporan Analisis Capaian Akademik 5 Bidang Studi (5 Hal.).',
              ],
              [
                'Mode Preview & Pengiriman',
                'Unduh langsung di Portal CBT / verifikasi di ' + OFFICIAL_PUSPRESNAS_URL + '.',
                'Preview layar ber-watermark Anti-Screenshot di Portal; file PDF resmi bersih diterbitkan & dikirim oleh Admin Pusat pasca verifikasi mutasi.',
              ],
              [
                'Manfaat Utama untuk Masa Depan Anak',
                'Piagam kompetisi nasional + latihan intensif menuju medali/juara Babak Final.',
                'Memperkuat berkas PPDB/SPMB Jalur Prestasi, verifikasi kurasi portofolio (SIMT/Puspresnas), pengajuan beasiswa, dan peta evaluasi belajar anak.',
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
        title: 'PANDUAN SUPER RINCI KLAIM 2 BONUS EKSKLUSIF PESERTA CLOSING (SENILAI RP 1 JUTA FREE)',
        summary:
          'Rincian dua bonus eksklusif khusus peserta closing Tiket Final (AKTIF_LUNAS), cara membuka aksesnya secara mandiri di portal resmi, serta solusi jika bonus masih terkunci.',
        blocks: [
          {
            type: 'subheading',
            title: '5.1 Daftar 2 Bonus Eksklusif Peserta Closing Tiket Final',
          },
          {
            type: 'table',
            title: 'Tabel 5.1 Katalog Resmi Bonus Eksklusif Peserta Closing ATMA OSN 2026',
            headers: ['Kode & Judul Bonus', 'Isi & Nilai Manfaat', 'Syarat Akses Resmi'],
            colWidths: [30, 44, 26],
            rows: [
              [
                'BONUS #1: OSN Playbook 1 Million Special Free',
                'Panduan strategi belajar intensif, teknik membedah soal olimpiade, manajemen waktu ujian, dan mindset juara Olimpiade Siswa Nasional (bernilai Rp 1.000.000, GRATIS khusus peserta closing).',
                'Status Tiket Final AKTIF_LUNAS pada minimal 1 mata pelajaran.',
              ],
              [
                'BONUS #2: Bank Soal Strategi Juara Olimpiade',
                'Koleksi bank soal latihan pilihan tingkat nasional beserta strategi pemecahan soal untuk mematangkan persiapan menghadapi Babak Final.',
                'Status Tiket Final AKTIF_LUNAS pada minimal 1 mata pelajaran.',
              ],
            ],
          },
          {
            type: 'subheading',
            title: '5.2 Cara Klaim Bonus Eksklusif Secara Mandiri di Portal CBT',
          },
          {
            type: 'steps',
            title: 'Prosedur 5 Langkah Klaim Bonus Eksklusif Peserta Closing',
            steps: [
              {
                stepTitle: 'Pastikan Status Tiket Final Sudah AKTIF_LUNAS',
                detail:
                  'Setelah transfer Rp 99.000/siswa/mapel ke ' + rekening + ' dan mengisi form konfirmasi (' + OFFICIAL_CONFIRM_FORM + '), tunggu verifikasi Admin hingga status akun berubah menjadi AKTIF_LUNAS.',
              },
              {
                stepTitle: 'Buka Beranda Portal Resmi & Klik "Klaim Bonus Eksklusif Peserta Closing"',
                detail:
                  'Kunjungi ' + portalUrl + ' lalu klik tombol emas/ungu bertuliskan "Klaim Bonus Eksklusif Peserta Closing".',
              },
              {
                stepTitle: 'Masukkan Identitas Peserta Terverifikasi',
                detail:
                  'Isikan Nama Lengkap Anak dan Nomor WhatsApp Terdaftar (atau Token Akses), lalu klik tombol cek/verifikasi status closing.',
              },
              {
                stepTitle: 'Klik Tautan Akses Google Drive Resmi untuk Kedua Bonus',
                detail:
                  'Setelah sistem memvalidasi status AKTIF_LUNAS, kedua tombol akses bonus langsung terbuka. Orang tua dapat membaca langsung di browser atau menyimpannya ke HP/Laptop.',
              },
              {
                stepTitle: 'Referensi Tautan Resmi (KHUSUS DIBERIKAN OLEH CS SETELAH VERIFIKASI AKTIF_LUNAS)',
                detail:
                  'Catatan internal WA CS AI (HANYA kirim jika status peserta terbukti AKTIF_LUNAS): Bonus #1 Playbook: ' + BONUS_PLAYBOOK_URL + ' | Bonus #2 Bank Soal: ' + BONUS_BANKSOAL_URL + '.',
              },
            ],
          },
          {
            type: 'callout',
            tone: 'warning',
            title: 'SOLUSI JIKA BONUS CLOSING MASIH TERKUNCI ATAU FILE GOOGLE DRIVE TIDAK TERBUKA',
            lines: [
              '- Jika portal menampilkan "Status Belum AKTIF_LUNAS": pastikan sudah mengisi Google Form konfirmasi bukti transfer (' + OFFICIAL_CONFIRM_FORM + ') dan beri waktu verifikasi Admin Pusat. Jika sudah > 15 menit pada jam kerja, kirim bukti transfer + Nama Anak ke WA CS.',
              '- Jika tautan Google Drive gagal dibuka di HP: pastikan HP sedang login ke akun Google/Gmail yang aktif, atau salin link Google Drive dan buka menggunakan aplikasi Google Chrome / Google Drive.',
            ],
          },
        ],
      },

      // =========================================================================
      // BAB 6
      // =========================================================================
      {
        number: 'BAB 6',
        title: 'KEBIJAKAN PRIVASI & PERLINDUNGAN DATA PESERTA (UU PDP - UU NO. 27 TAHUN 2022)',
        summary:
          'Penjelasan komprehensif kepatuhan sistem ATMA OSN 2026 terhadap Undang-Undang Perlindungan Data Pribadi, pembatasan data publik, proteksi anti-screenshot, dan hak subjek data.',
        blocks: [
          {
            type: 'subheading',
            title: '6.1 Komitmen Kepatuhan UU PDP (UU No. 27 Tahun 2022)',
          },
          {
            type: 'paragraph',
            text:
              'LKP Prestasi Nusantara selaku penyelenggara ATMA Olimpiade Siswa Nasional (OSN 2026) berkomitmen penuh melindungi data pribadi seluruh siswa (anak di bawah umur), orang tua/wali, serta guru pembimbing sesuai ketentuan Undang-Undang Republik Indonesia Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP). Dokumen resmi Kebijakan Privasi 3 halaman dapat dilihat dan diunduh bebas kapan saja melalui tautan footer "Kebijakan Privasi & Perlindungan Data Peserta (UU PDP)" di ' + portalUrl + '.',
          },
          {
            type: 'table',
            title: 'Tabel 6.1 Klasifikasi Data yang Diproses, Proteksi Teknis & Hak Orang Tua/Wali',
            headers: ['Aspek Perlindungan Data', 'Implementasi Nyata dalam Sistem CBT ATMA OSN 2026'],
            colWidths: [32, 68],
            rows: [
              [
                'Tujuan Pemrosesan Terbatas',
                'Data siswa dan wali HANYA digunakan untuk administrasi pendaftaran OSN, autentikasi login CBT, penilaian ujian, penerbitan E-Sertifikat/Dokumen Puspresnas, dan komunikasi informasi resmi OSN. TIDAK PERNAH diperjualbelikan atau dibagikan ke pihak ketiga untuk iklan komersial.',
              ],
              [
                'Penyembunyian 7 Kolom Sensitif di Publik',
                'Pada tabel publik "Cek Data Peserta Lolos & Data Juara", sistem secara ketat MENYEMBUNYIKAN 7 data sensitif: (1) Nomor WhatsApp Wali, (2) Email Wali, (3) Alamat Domisili, (4) Token Akses Login, (5) NISN, (6) Durasi Pengerjaan (detik), dan (7) Log Anti-Cheat.',
              ],
              [
                'Proteksi Preview Dokumen Puspresnas',
                'Mode Preview Layar Peserta untuk Dokumen Exclusive Puspresnas dilindungi Anti-Screenshot Shield (blokir klik kanan, PrintScreen, Ctrl+P/Ctrl+S, dan blur otomatis saat pindah tab) guna mencegah pemalsuan atau penyalahgunaan dokumen.',
              ],
              [
                'Keamanan Integrasi & API',
                'Sinkronisasi antar aplikasi resmi (OSN Bot & Portal Puspresnas) menyingkirkan seluruh kunci rahasia server serta hanya membuka data terotorisasi untuk verifikasi sertifikat dan follow-up jadwal resmi.',
              ],
              [
                'Hak Koreksi & Penghapusan Data',
                'Orang tua/wali atau PIC Sekolah berhak mengajukan koreksi ejaan data yang keliru maupun permohonan penghapusan data peserta pasca kompetisi melalui Admin Pusat resmi (' + waAdmin + ').',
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
        title: 'BANK 15 FAQ SUPER DETAIL BERKODE RAG & 6 PENANGANAN KEBERATAN SEKOLAH / ORANG TUA',
        summary:
          'Basis Tanya-Jawab berkode unik (FAQ-KS-01 s.d. FAQ-KS-15) dan skrip persuasi elegan menghadapi keberatan Kepala Sekolah, Guru, maupun Orang Tua (OBJ-KS-01 s.d. OBJ-KS-06).',
        blocks: [
          {
            type: 'subheading',
            title: '7.1 Bank 15 FAQ Kemitraan Sekolah, E-Sertifikat, Bonus & Privasi (FAQ-KS-01 s.d. FAQ-KS-15)',
          },
          {
            type: 'qa',
            code: 'FAQ-KS-01',
            question: 'Apakah sekolah atau madrasah bisa mendaftarkan siswa secara kolektif sekaligus?',
            answer:
              'Bisa sekali, Bapak/Ibu! Di beranda ' + portalUrl + ' tersedia menu khusus "Daftar Sebagai Perwakilan Sekolah & Dapatkan Benefit Khusus". Guru Pembimbing (PIC) cukup mengisi identitas sekolah lalu memasukkan seluruh nama siswa delegasi dalam satu formulir.',
          },
          {
            type: 'qa',
            code: 'FAQ-KS-02',
            question: 'Apa saja 4 benefit khusus jika mendaftar sebagai Perwakilan Sekolah?',
            answer:
              'Sekolah mendapatkan: (1) Laporan Hasil Kolektif Terpadu seluruh siswa delegasi, (2) E-Piagam Apresiasi tingkat nasional untuk Kepala Sekolah & Guru Pembimbing, (3) Fasilitas Kuota Khusus & Diskon Kolektif Rombongan, serta (4) Priority Support langsung dari PIC Panitia Pusat.',
          },
          {
            type: 'qa',
            code: 'FAQ-KS-03',
            question: 'Apakah Guru Pembimbing dan Kepala Sekolah juga mendapatkan piagam penghargaan?',
            answer:
              'Ya! Salah satu dari 4 benefit eksklusif jalur Perwakilan Sekolah adalah E-Piagam Apresiasi Resmi tingkat nasional bagi Kepala Sekolah dan Guru Pembimbing (PIC) yang membina peserta OSN 2026.',
          },
          {
            type: 'qa',
            code: 'FAQ-KS-04',
            question: 'Apakah E-Sertifikat ATMA OSN 2026 memiliki legalitas resmi untuk portofolio siswa dan PPDB/SPMB?',
            answer:
              'Ya. Kegiatan diselenggarakan resmi oleh LKP Prestasi Nusantara dengan Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023, SK Kemenkumham AHU-051647.AH.01.30.Tahun 2023, dan NPSN K9997632, dilengkapi Nomor Seri unik serta QR verifikasi online di ' + OFFICIAL_PUSPRESNAS_URL + '. Untuk penguatan berkas kurasi SIMT/PPDB/SPMB lebih lengkap, tersedia pula Paket Dokumen Exclusive Puspresnas (Rp 199.000/siswa/mapel).',
          },
          {
            type: 'qa',
            code: 'FAQ-KS-05',
            question: 'Apakah peserta yang baru ikut Penyisihan dan belum bayar Tiket Final sudah bisa mengunduh E-Sertifikat?',
            answer:
              'Pembukaan kunci unduhan E-Sertifikat Resmi (Simulasi, Penyisihan, dan Final) merupakan fasilitas khusus peserta yang mengaktifkan Tiket Babak Final (status AKTIF_LUNAS, Rp 99.000 per siswa per mapel).',
          },
          {
            type: 'qa',
            code: 'FAQ-KS-06',
            question: 'Mengapa E-Sertifikat Babak Final saya masih terkunci dengan tulisan menunggu pengesahan panitia?',
            answer:
              'Hal tersebut normal dan menandakan hasil ujian Babak Final ananda sedang dalam tahap validasi serta kurasi resmi Panitia Pusat OSN untuk menetapkan predikat juara (Juara 1, 2, 3, atau Finalis Terbaik). Setelah disahkan panitia, tombol unduhan E-Sertifikat Final akan terbuka otomatis tanpa biaya tambahan.',
          },
          {
            type: 'qa',
            code: 'FAQ-KS-07',
            question: 'Jika anak saya ikut 2 mata pelajaran (Matematika & IPA) dan lulus keduanya, apakah dapat 2 E-Sertifikat?',
            answer:
              'Benar! Setiap mata pelajaran diterbitkan E-Sertifikat secara terpisah sesuai bidang lomba dan skor masing-masing. Karena kebijakan berlaku per siswa per mapel, masing-masing mapel yang diaktifkan Tiket Finalnya (Rp 99.000/mapel) akan memperoleh E-Sertifikat resmi sendiri.',
          },
          {
            type: 'qa',
            code: 'FAQ-KS-08',
            question: 'Bagaimana cara mengecek keaslian sertifikat secara online?',
            answer:
              'Pindai QR Code pada E-Sertifikat atau buka ' + OFFICIAL_PUSPRESNAS_URL + ' (bisa juga lewat tombol "Cek Sertifikat Puspresnas" di portal CBT), lalu cari menggunakan Nomor Sertifikat, Nama Peserta, atau Token Akses.',
          },
          {
            type: 'qa',
            code: 'FAQ-KS-09',
            question: 'Apakah E-Sertifikat dikirim dalam bentuk cetak fisik lewat kurir atau file digital PDF?',
            answer:
              'Seluruh E-Sertifikat diterbitkan dalam format digital beresolusi tinggi sehingga bisa diunduh cepat dari seluruh Indonesia tanpa risiko rusak/hilang di pengiriman, mudah diunggah untuk berkas digital PPDB, dan siap dicetak di kertas A4 tebal (Linen/Art Carton 230-260 gsm).',
          },
          {
            type: 'qa',
            code: 'FAQ-KS-10',
            question: 'Apa saja Bonus Eksklusif yang didapat setelah melunasi Tiket Babak Final Rp 99.000?',
            answer:
              'Peserta closing langsung memperoleh 2 bonus eksklusif: (1) BONUS OSN Playbook 1 Million Special Free (panduan strategi & mindset juara senilai Rp 1.000.000 gratis) dan (2) BONUS Bank Soal Strategi Juara Olimpiade untuk persiapan menghadapi Babak Final.',
          },
          {
            type: 'qa',
            code: 'FAQ-KS-11',
            question: 'Bagaimana cara mengambil/mengklaim 2 Bonus Eksklusif setelah saya lunas Tiket Final?',
            answer:
              'Cukup buka ' + portalUrl + ', klik tombol "Klaim Bonus Eksklusif Peserta Closing", masukkan Nama Lengkap Anak dan Nomor WA terdaftar (atau Token Akses), lalu klik tautan Google Drive resmi kedua bonus yang langsung muncul.',
          },
          {
            type: 'qa',
            code: 'FAQ-KS-12',
            question: 'Apakah saya sudah bayar Rp 99.000 berarti sudah otomatis dapat Surat Keterangan Kurasi & Laporan Analisis 5 Halaman?',
            answer:
              'Berbeda layanan ya Ayah/Bunda. Biaya Rp 99.000/siswa/mapel adalah untuk Tiket Babak Final + E-Sertifikat 3 Babak + 2 Bonus Closing. Sedangkan Paket Dokumen Resmi Puspresnas Exclusive (Surat Keterangan Rekomendasi Kurasi 2 Hal. + Laporan Analisis Capaian Akademik 5 Hal. PDF bersih) adalah layanan tambahan opsional sebesar Rp 199.000/siswa/mapel.',
          },
          {
            type: 'qa',
            code: 'FAQ-KS-13',
            question: 'Apakah data pribadi anak saya (Nomor WA, Email, NISN, Alamat) aman dan tidak dipajang di internet?',
            answer:
              'Sangat aman! Sistem kami mematuhi UU No. 27 Tahun 2022 (UU PDP). Pada tabel pengumuman publik "Cek Data Peserta Lolos & Data Juara", 7 kolom sensitif (No WA, Email, Alamat, Token, NISN, Durasi Kerja, dan Log Anti-Cheat) disembunyikan secara ketat.',
          },
          {
            type: 'qa',
            code: 'FAQ-KS-14',
            question: 'Di mana saya bisa membaca dokumen resmi Kebijakan Privasi UU PDP penyelenggara?',
            answer:
              'Ayah/Bunda atau pihak sekolah dapat mengklik tautan "Kebijakan Privasi & Perlindungan Data Peserta (UU PDP)" di bagian paling bawah (footer) halaman ' + portalUrl + ' untuk membaca preview layar maupun mengunduh file PDF resminya secara gratis.',
          },
          {
            type: 'qa',
            code: 'FAQ-KS-15',
            question: 'Bolehkah sekolah meminta penghapusan atau perbaikan data siswa apabila ada kekeliruan penulisan?',
            answer:
              'Boleh sekali. Sesuai hak subjek data dalam UU PDP, orang tua atau Guru Pembimbing (PIC) berhak mengajukan koreksi ejaan maupun penghapusan data peserta melalui WA Admin Pusat resmi (' + waAdmin + ').',
          },
          {
            type: 'subheading',
            title: '7.2 Penanganan 6 Keberatan Kepala Sekolah, Guru & Orang Tua (OBJ-KS-01 s.d. OBJ-KS-06)',
          },
          {
            type: 'objection',
            code: 'OBJ-KS-01',
            customerSays: '"Sekolah kami mau kirim 30 siswa sekaligus, apakah ada diskon kolektif dan bagaimana cara daftarnya biar tidak ribet?"',
            strategy: 'Apresiasi antusiasme sekolah, jelaskan 4 benefit sekolah, jangan janji angka diskon sepihak, langsung arahkan ke PIC + Admin Pusat.',
            recommendedReply:
              'Luar biasa Bapak/Ibu! Kami sangat mengapresiasi dukungan sekolah terhadap prestasi siswa. Untuk rombongan 30 siswa, sekolah berhak masuk jalur *Perwakilan Sekolah* dengan 4 benefit eksklusif: Laporan Hasil Kolektif, Piagam Apresiasi Kepala Sekolah & Guru Pembimbing, Priority Support, serta fasilitas *Kuota Khusus & Diskon Kolektif Rombongan*. Bapak/Ibu cukup isi data PIC di menu "Daftar Sebagai Perwakilan Sekolah" di ' + portalUrl + ' atau kirimkan nama sekolah + perkiraan jumlah siswa di sini agar segera kami hubungkan dengan Admin Kemitraan Pusat (' + waAdmin + ') untuk skema kolektif terbaik dan bantuan input massal!',
          },
          {
            type: 'objection',
            code: 'OBJ-KS-02',
            customerSays: '"Apakah sertifikat ini benar-benar resmi dan bisa dipakai untuk portofolio sekolah / PPDB? Jangan sampai tidak diakui."',
            strategy: 'Sampaikan legalitas lengkap penyelenggara (Izin Kemendikbudristek, SK Kemenkumham, NPSN) + QR Verifikasi Online secara transparan tanpa klaim berlebihan.',
            recommendedReply:
              'Sangat wajar Bapak/Ibu memastikan legalitasnya. ATMA OSN 2026 diselenggarakan secara resmi oleh *LKP Prestasi Nusantara* yang terdaftar dengan Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023, SK Kemenkumham RI AHU-051647.AH.01.30.Tahun 2023, dan NPSN K9997632. Setiap E-Sertifikat dilengkapi Nomor Seri unik dan dapat diverifikasi langsung keasliannya secara online di ' + OFFICIAL_PUSPRESNAS_URL + '. Untuk penguatan portofolio kurasi & PPDB/SPMB Jalur Prestasi (menyesuaikan juknis tiap dinas daerah), tersedia pula Paket Dokumen Exclusive Puspresnas berisi Surat Keterangan Kurasi & Laporan Analisis Capaian Akademik.',
          },
          {
            type: 'objection',
            code: 'OBJ-KS-03',
            customerSays: '"Saya agak khawatir memasukkan NISN dan Nomor WA anak secara online, takut disalahgunakan."',
            strategy: 'Validasi kepedulian privasi orang tua, jelaskan kepatuhan UU PDP No. 27/2022 dan 7 kolom tersembunyi di publik.',
            recommendedReply:
              'Kami sangat menghargai kehati-hatian Ayah/Bunda dalam menjaga data anak. Sistem ATMA OSN 2026 patuh penuh pada *UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP)*. Data NISN dan Nomor WA TIDAK PERNAH ditampilkan pada halaman pengumuman publik maupun dibagikan ke pihak iklan mana pun—keduanya semata-mata digunakan untuk autentikasi ujian dan keabsahan identitas sertifikat/kurasi ananda. Ayah/Bunda juga dapat membaca dan mengunduh dokumen resmi Kebijakan Privasi UU PDP langsung di footer ' + portalUrl + '.',
          },
          {
            type: 'objection',
            code: 'OBJ-KS-04',
            customerSays: '"Kok E-Sertifikat Final anak saya belum bisa diunduh? Padahal saya sudah transfer Rp 99.000 dan anak sudah selesai ujian Final!"',
            strategy: 'Ucapkan selamat dulu, jelaskan alasan kurasi agar penetapan Juara 1/2/3 adil dan sah, lalu beri kepastian gratis setelah pengesahan.',
            recommendedReply:
              'Selamat atas tuntasnya ujian Babak Final ananda, Ayah/Bunda! Status pembayaran ananda sudah aman. Saat ini E-Sertifikat Final memang dikunci sementara oleh sistem dengan keterangan *"menunggu pengesahan proses validasi dan kurasi panitia OSN"* agar penetapan predikat Juara 1, 2, 3, maupun Finalis Terbaik benar-benar valid dan objektif. Begitu pengesahan panitia selesai, tombol unduh akan terbuka otomatis tanpa biaya tambahan apa pun, dan infonya langsung kami umumkan di Grup/Saluran WA resmi.',
          },
          {
            type: 'objection',
            code: 'OBJ-KS-05',
            customerSays: '"Saya tidak bisa membuka link bonus OSN Playbook, katanya akses belum terbuka."',
            strategy: 'Cek apakah status sudah AKTIF_LUNAS dan sudah memakai menu klaim resmi dengan ejaan nama yang cocok.',
            recommendedReply:
              'Mohon maaf atas kendalanya Ayah/Bunda, mari kita bantu cek ya. Akses 2 Bonus Eksklusif Closing (OSN Playbook & Bank Soal) otomatis terbuka setelah status Tiket Final berubah menjadi *AKTIF_LUNAS*. Boleh dibantu kirimkan Nama Lengkap Anak dan Nomor WA terdaftar agar kami cek apakah verifikasi transfernya sudah aktif di sistem?',
          },
          {
            type: 'objection',
            code: 'OBJ-KS-06',
            customerSays: '"Kenapa pas preview Dokumen Puspresnas di HP layarnya jadi gelap/tidak bisa di-screenshot?"',
            strategy: 'Jelaskan secara ramah bahwa itu proteksi Anti-Screenshot untuk menjaga eksklusivitas dokumen resmi sebelum pengesahan.',
            recommendedReply:
              'Betul Ayah/Bunda, halaman Preview Layar Dokumen Puspresnas memang dilengkapi pelindung *Anti-Screenshot* untuk menjaga keaslian dan keamanan data prestasi ananda agar tidak mudah dipalsukan. Jika Ayah/Bunda ingin memiliki versi *2 File PDF Resmi Bersih (7 Halaman tanpa watermark preview)* yang siap cetak dan dipakai untuk portofolio/PPDB, silakan lanjutkan pengesahan Paket Exclusive Puspresnas (Rp 199.000/siswa/mapel) ke ' + rekening + ' agar Admin Pusat segera menerbitkan dan mengirimkan file aslinya langsung ke WA ini.',
          },
        ],
      },

      // =========================================================================
      // BAB 8
      // =========================================================================
      {
        number: 'BAB 8',
        title: '9 TEMPLATE BALASAN WHATSAPP SIAP KIRIM & MATRIKS ESKALASI KEMITRAAN / SERTIFIKAT',
        summary:
          'Koleksi 9 pesan WhatsApp siap pakai (WA-KS-01 s.d. WA-KS-09) untuk Kepala Sekolah, Guru Pembimbing, klaim E-Sertifikat, klaim bonus closing, dan edukasi UU PDP.',
        blocks: [
          {
            type: 'subheading',
            title: '8.1 9 Template Balasan WhatsApp Resmi WA CS AI (WA-KS-01 s.d. WA-KS-09)',
          },
          {
            type: 'wa_template',
            code: 'WA-KS-01',
            title: 'Sambutan Khusus Kepala Sekolah / Guru Pembimbing (PIC)',
            triggerCondition: 'Pihak sekolah/guru menanyakan pendaftaran kolektif siswa',
            message:
              'Halo Bapak/Ibu Guru/Kepala Sekolah! Salam hormat dari *Panitia Pusat ATMA Olimpiade Siswa Nasional (OSN 2026) - LKP Prestasi Nusantara*.\n\nKami menyediakan jalur khusus *Perwakilan Sekolah* dengan *4 Benefit Eksklusif*:\n1. *Laporan Hasil Kolektif* nilai & performa seluruh siswa sekolah\n2. *Piagam Apresiasi Resmi* tingkat nasional bagi Kepala Sekolah & Guru Pembimbing\n3. *Kuota Khusus & Diskon Kolektif* untuk rombongan sekolah\n4. *Priority Support* langsung bersama PIC Panitia Pusat\n\nPendaftaran kolektif dapat dilakukan langsung di ' + portalUrl + ' melalui tombol *"Daftar Sebagai Perwakilan Sekolah"*. Boleh diinfokan nama sekolah serta perkiraan jumlah siswa delegasinya, Bapak/Ibu?',
          },
          {
            type: 'wa_template',
            code: 'WA-KS-02',
            title: 'Panduan Mengisi Form Perwakilan Sekolah (Kolektif)',
            triggerCondition: 'Guru Pembimbing siap mendaftarkan siswa delegasinya',
            message:
              'Berikut panduan singkat pendaftaran kolektif *Perwakilan Sekolah*:\n\n1. Buka ' + portalUrl + '\n2. Klik tombol *Daftar Sebagai Perwakilan Sekolah & Dapatkan Benefit Khusus*\n3. Isi *Nama Sekolah, Nama Guru PIC (dengan gelar), No WA PIC, dan Email PIC*\n4. Klik *+ Tambah Siswa* untuk memasukkan daftar siswa delegasi beserta Jenjang (A/B/C) & Mapel pilihan\n5. Klik Kirim — seluruh siswa otomatis terdaftar & mendapatkan Token Akses unik\n\nJika jumlah siswa > 20 anak dan Bapak/Ibu ingin dibantu input massal, silakan kirimkan daftar siswanya di sini agar kami koordinasikan dengan *Admin Kemitraan Pusat (' + waAdmin + ')*!',
          },
          {
            type: 'wa_template',
            code: 'WA-KS-03',
            title: 'Panduan Unduh E-Sertifikat Resmi (Simulasi & Penyisihan)',
            triggerCondition: 'Peserta AKTIF_LUNAS bertanya cara mengunduh E-Sertifikat',
            message:
              'Selamat Ayah/Bunda! Untuk mengunduh *E-Sertifikat Resmi ATMA OSN 2026*:\n\n1. Pastikan status Tiket Final pada mata pelajaran terkait sudah *AKTIF_LUNAS*\n2. Pastikan ejaan Nama Lengkap Anak & Asal Sekolah sudah tepat\n3. Buka portal ' + portalUrl + ' atau portal verifikasi ' + OFFICIAL_PUSPRESNAS_URL + '\n4. Klik tombol *Unduh E-Sertifikat Resmi* dan simpan filenya\n\n*Tips Cetak Fisik:* Cetak pada kertas A4 Landscape (Linen / Art Carton 230-260 gsm) warna penuh agar hasilnya tajam dan elegan!',
          },
          {
            type: 'wa_template',
            code: 'WA-KS-04',
            title: 'Penjelasan Kunci E-Sertifikat Babak Final (Menunggu Kurasi)',
            triggerCondition: 'Peserta Final bertanya kenapa E-Sertifikat Final belum bisa diunduh',
            message:
              'Halo Ayah/Bunda, selamat ananda telah menyelesaikan *Babak Final ATMA OSN 2026*!\n\nSaat ini tombol unduh *E-Sertifikat Final* memang terkunci otomatis oleh sistem dengan keterangan resmi:\n_"Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN)."_\n\nPanitia Pusat sedang memvalidasi rekap nilai dan menetapkan predikat resmi (*Juara 1, Juara 2, Juara 3, atau Finalis Terbaik*). Setelah disahkan, E-Sertifikat Final langsung terbuka otomatis tanpa biaya tambahan. Pantau pengumumannya di Saluran WA resmi ya: ' + OFFICIAL_WA_CHANNEL,
          },
          {
            type: 'wa_template',
            code: 'WA-KS-05',
            title: 'Panduan Verifikasi Keaslian Sertifikat di Portal Puspresnas',
            triggerCondition: 'Orang tua/sekolah ingin memverifikasi sertifikat secara online',
            message:
              'Untuk memverifikasi keaslian *E-Sertifikat ATMA OSN 2026* secara online:\n\n1. Buka portal verifikasi resmi: ' + OFFICIAL_PUSPRESNAS_URL + '\n2. Masukkan *Nomor Seri Sertifikat*, *Nama Lengkap Peserta*, atau *Token Akses*\n3. Data peserta, skor akhir, babak, dan status pengesahan akan tampil real-time sesuai database pusat CBT\n\nBapak/Ibu juga dapat langsung memindai *QR Code* yang tertera pada lembar E-Sertifikat.',
          },
          {
            type: 'wa_template',
            code: 'WA-KS-06',
            title: 'Panduan Klaim 2 Bonus Eksklusif Peserta Closing',
            triggerCondition: 'Peserta lunas Tiket Final menanyakan cara klaim bonus Rp 1 Juta',
            message:
              'Selamat atas status *AKTIF_LUNAS* Tiket Babak Final ananda, Ayah/Bunda!\n\nBerikut cara mengklaim *2 Bonus Eksklusif Peserta Closing*:\n1. Buka ' + portalUrl + '\n2. Klik tombol *Klaim Bonus Eksklusif Peserta Closing*\n3. Masukkan *Nama Lengkap Anak* & *Nomor WA Terdaftar*\n4. Akses langsung terbuka untuk:\n   - *BONUS OSN Playbook 1 Million Special Free* (senilai Rp 1.000.000 gratis)\n   - *BONUS Bank Soal Strategi Juara Olimpiade*\n\nJika masih muncul keterangan belum aktif, kirimkan Nama Anak & No WA agar kami bantu cek segera ya!',
          },
          {
            type: 'wa_template',
            code: 'WA-KS-07',
            title: 'Penjelasan Perbedaan Tiket Final (99K) vs Exclusive Puspresnas (199K)',
            triggerCondition: 'Orang tua bingung perbedaan Rp 99.000 dan Rp 199.000',
            message:
              'Berikut perbedaan jelas kedua layanan resmi *ATMA OSN 2026* (keduanya berlaku *per siswa per mapel*):\n\n1. *Tiket Babak Final — Rp 99.000 / siswa / mapel:*\n   - Akses Ujian Babak Final (kuota ' + kuota + 'x/mapel)\n   - E-Sertifikat Resmi 3 Babak (Simulasi, Penyisihan, & Final setelah kurasi)\n   - 2 Bonus Eksklusif Closing (OSN Playbook + Bank Soal)\n\n2. *Dokumen Exclusive Puspresnas — Rp 199.000 / siswa / mapel (Opsional, khusus peserta AKTIF_LUNAS):*\n   - Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa (2 Halaman PDF Resmi)\n   - Laporan Analisis Hasil & Pemetaan Capaian Akademik 5 Bidang Studi (5 Halaman PDF Resmi)\n\nRekening resmi tunggal panitia: *' + rekening + '*.',
          },
          {
            type: 'wa_template',
            code: 'WA-KS-08',
            title: 'Edukasi Perlindungan Data & Kebijakan Privasi (UU PDP)',
            triggerCondition: 'Orang tua atau pihak sekolah menanyakan keamanan data pribadi anak',
            message:
              'Ayah/Bunda/Bapak/Ibu tidak perlu khawatir terkait keamanan data ananda.\n\n*ATMA OSN 2026 (LKP Prestasi Nusantara)* mematuhi *UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP)*:\n- 7 data sensitif (*No WA, Email, Alamat, Token, NISN, Durasi Kerja, & Log Anti-Cheat*) disembunyikan ketat pada halaman pengumuman publik\n- Data hanya dipakai untuk keperluan ujian & keabsahan sertifikat/kurasi, tidak pernah dibagikan ke pihak iklan\n- Dokumen resmi *Kebijakan Privasi UU PDP (PDF)* dapat dibaca & diunduh bebas di bagian bawah portal: ' + portalUrl,
          },
          {
            type: 'wa_template',
            code: 'WA-KS-09',
            title: 'Eskalasi Permintaan Surat Undangan Resmi / Proposal Sekolah',
            triggerCondition: 'Kepala Sekolah / Guru meminta surat undangan formal atau kerja sama institusi',
            message:
              'Terima kasih atas ketertarikan sekolah Bapak/Ibu untuk berpartisipasi dalam *ATMA Olimpiade Siswa Nasional (OSN 2026)*.\n\nUntuk permintaan *Surat Undangan Resmi ber-Kop LKP Prestasi Nusantara*, *Proposal Kemitraan Sekolah*, maupun penetapan *Skema Diskon Kolektif Rombongan*, mohon kirimkan:\n- *Nama Sekolah / Madrasah:* ...\n- *Nama Kepala Sekolah / Guru PIC:* ...\n- *Perkiraan Jumlah Siswa:* ...\n- *Kota / Kabupaten:* ...\n\nData ini segera kami teruskan ke *Tim Kemitraan & Admin Pusat (' + waAdmin + ')* untuk layanan prioritas sekolah!',
          },
          {
            type: 'subheading',
            title: '8.2 Matriks Eskalasi Khusus Kemitraan Sekolah, Sertifikat & UU PDP',
          },
          {
            type: 'table',
            title: 'Tabel 8.1 Panduan Eskalasi Modul 05 ke Admin Manusia',
            headers: ['Kasus / Permintaan', 'Peran WA CS AI', 'Tindakan Admin Pusat (' + waAdmin + ')'],
            colWidths: [30, 26, 44],
            rows: [
              ['Penetapan Diskon Kolektif Rombongan & Impor Massal > 20 Siswa', 'Catat Nama Sekolah, PIC & Jumlah Siswa', 'Admin Kemitraan menetapkan skema kolektif & membantu impor rombongan.'],
              ['Penerbitan E-Piagam Kepala Sekolah & Guru Pembimbing', 'Catat Nama Lengkap + Gelar + Sekolah', 'Admin Pusat menerbitkan E-Piagam Apresiasi resmi institusi.'],
              ['Pengesahan Predikat Juara Final & Pembukaan Kunci E-Sertifikat Final', 'Jelaskan proses kurasi & validasi', 'Panitia Pusat mengesahkan predikat juara di Dashboard Admin.'],
              ['Penerbitan 2 File PDF Resmi Bersih Exclusive Puspresnas (Rp 199.000/mapel)', 'Verifikasi syarat AKTIF_LUNAS & NISN', 'Admin memverifikasi mutasi ' + rekening + ' & mengirim PDF bersih ke WA Wali.'],
              ['Permohonan Penghapusan Data Peserta sesuai UU PDP', 'Verifikasi identitas wali/PIC & catat', 'Admin Pusat menghapus data permanen & mengirim konfirmasi resmi.'],
            ],
          },
        ],
      },
    ],
  };
}
