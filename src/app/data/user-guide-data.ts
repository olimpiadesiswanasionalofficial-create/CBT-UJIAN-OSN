export interface UserGuideStep {
  stepNumber: number;
  title: string;
  description: string;
}

export interface UserGuideCallout {
  type: 'tip' | 'warning' | 'info';
  title: string;
  text: string;
}

export interface UserGuideSection {
  id: string;
  chapterNumber: number;
  shortTitle: string;
  title: string;
  subtitle: string;
  targetAudience: string;
  screenshotPath: string;
  screenshotFile: string;
  screenshotCaption: string;
  summary: string;
  steps: UserGuideStep[];
  uiHighlights: { element: string; functionDesc: string }[];
  callouts: UserGuideCallout[];
}

export const USER_GUIDE_META = {
  documentNumber: 'PEDOMAN-USER/ATMA-OSN/2026/001',
  title: 'BUKU PANDUAN PENGGUNA LENGKAP APLIKASI CBT ATMA',
  subtitle: 'Panduan Operasional Bertahap dengan Preview Tangkapan Layar Nyata untuk Peserta, Orang Tua/Wali & Perwakilan Sekolah',
  platform: 'ATMA — Asesmen Talenta Muda Akademik (Olimpiade Siswa Nasional 2026)',
  committee: 'PANITIA PUSAT OLIMPIADE SISWA NASIONAL (OSN 2026)',
  institution: 'LEMBAGA KURSUS DAN PELATIHAN PRESTASI NUSANTARA',
  legalLine1: 'Izin Operasional Resmi Kemendikbudristek · Terakreditasi Standar Nasional & Kemenkumham RI',
  legalLine2: 'No. 421.9/127/DISDIK/2023 · SK Kemenkumham AHU-051647.AH.01.30.Tahun 2023 · NPSN: K9997632',
  issuedDate: '4 Desember 2026',
  pdfDownloadUrl: '/api/user-guide.pdf',
  pdfFileName: 'Panduan_Pengguna_Resmi_ATMA_OSN_2026.pdf',
} as const;

export const USER_GUIDE_SECTIONS: UserGuideSection[] = [
  {
    id: 'portal-dan-login-siswa',
    chapterNumber: 1,
    shortTitle: 'Portal & Login Siswa',
    title: 'Bab 1 — Mengenal Halaman Portal Utama & Cara Login Siswa',
    subtitle: 'Navigasi menu informasi resmi, tautan silabus/juknis, serta tata cara masuk ruang ujian menggunakan Nama & Nomor WhatsApp Terdaftar',
    targetAudience: 'Peserta & Orang Tua / Wali',
    screenshotPath: '/assets/guide/01-portal-login-siswa.png',
    screenshotFile: '01-portal-login-siswa.png',
    screenshotCaption: 'Gambar 1. Tampilan Portal Resmi ATMA OSN 2026 dengan Panel Informasi Publik (kiri) dan Formulir Login Siswa (kanan).',
    summary:
      'Halaman Portal Utama merupakan pintu masuk seluruh aktivitas Olimpiade Siswa Nasional (OSN 2026) pada platform ATMA. Di sisi kiri terdapat panel informasi & akses cepat dokumen resmi, sedangkan di sisi kanan terdapat 3 tab portal (Login Siswa, Daftar Baru, dan Guru/Admin).',
    steps: [
      {
        stepNumber: 1,
        title: 'Akses Tautan Informasi & Persiapan Peserta (Panel Kiri)',
        description:
          'Sebelum login, peserta maupun orang tua dapat mengakses tombol "Cek Data Peserta Lolos & Data Juara", membuka tautan resmi "Lihat Silabus, Kisi-Kisi & Materi" (https://silabus-omega.vercel.app/), membaca "Lihat Juknis Olimpiade" (https://juknis-chi.vercel.app/), atau mengunduh Panduan Pengguna Resmi dalam format PDF.'
      },
      {
        stepNumber: 2,
        title: 'Pilih Jenis / Babak Ujian',
        description:
          'Pada formulir Tab "Login Siswa" di sebelah kanan, pilih babak yang ingin diikuti: "Simulasi Ujian (Buka 24/7)" untuk latihan kapan saja, "Babak Penyisihan" sesuai jadwal resmi, atau "Babak Final (Khusus Tiket Lunas)" bagi finalis yang sudah mengaktifkan tiket.'
      },
      {
        stepNumber: 3,
        title: 'Pilih Mata Pelajaran & Kategori Kelas Sesuai Pendaftaran',
        description:
          'Pastikan Mata Pelajaran (Bahasa Indonesia, Matematika, IPA, atau Bahasa Inggris) serta Kategori Kelas — KATEGORI A (PAUD/TK), KATEGORI B (SD/MI), atau KATEGORI C (SMP/MTs) — cocok dengan data yang didaftarkan sebelumnya.'
      },
      {
        stepNumber: 4,
        title: 'Isi Nama Lengkap Anak & Nomor Telepon / WhatsApp Terdaftar',
        description:
          'Ketikkan "Nama Lengkap Anak" sesuai nama pada kartu peserta (huruf kapital otomatis). Selanjutnya isi kolom "Nomor Telepon / WhatsApp Terdaftar" memakai nomor aktif yang digunakan saat mendaftar (format 08xxxxxxxxxx maupun 628xxxxxxxxxx sama-sama diterima tanpa perlu memasukkan token terpisah).'
      },
      {
        stepNumber: 5,
        title: 'Klik "MASUK & MULAI UJIAN SEKARANG"',
        description:
          'Sistem langsung memverifikasi kecocokan Nama, Nomor WhatsApp, Kategori Kelas, Mapel, jadwal babak, dan batas kuota pengerjaan. Jika seluruh pemeriksaan valid, halaman otomatis berpindah ke Ruang Ujian ATMA CBT.'
      }
    ],
    uiHighlights: [
      { element: 'Panel Kiri — 5 Tombol Akses Cepat', functionDesc: 'Akses Pengumuman Kelulusan, Silabus/Kisi-kisi, Juknis Resmi, Unduh Panduan PDF, dan Pendaftaran Perwakilan Sekolah.' },
      { element: 'Switcher Tab Kanan (3 Tab)', functionDesc: 'Berpindah antara mode Login Siswa, Daftar Baru (Kolektif), atau login khusus Guru/Admin.' },
      { element: 'Kolom No. HP / WhatsApp Terdaftar', functionDesc: 'Pengganti token manual; sistem menormalisasi awalan 08 dan 628 secara otomatis.' },
      { element: 'Tombol Hijau "Daftar Peserta Sekarang"', functionDesc: 'Jalan pintas menuju formulir registrasi bagi peserta yang belum memiliki akun terdaftar.' }
    ],
    callouts: [
      {
        type: 'tip',
        title: 'Ketidaksesuaian Kategori / Mapel Otomatis Terbantu',
        text: 'Jika peserta keliru memilih Kategori atau Mata Pelajaran saat login, sistem akan menampilkan kotak dialog penyesuaian otomatis agar pilihan login langsung diselaraskan dengan data pendaftaran.'
      },
      {
        type: 'info',
        title: 'Sesi Tersimpan Otomatis (Anti-Refresh)',
        text: 'Apabila halaman tertutup atau ter-refresh tidak sengaja ketika waktu ujian masih tersisa, login kembali dengan data yang sama akan memulihkan nomor soal dan jawaban yang sudah terisi.'
      }
    ]
  },
  {
    id: 'pendaftaran-kolektif-peserta',
    chapterNumber: 2,
    shortTitle: 'Pendaftaran Kolektif',
    title: 'Bab 2 — Cara Mendaftar Peserta Baru (Kolektif Multi-Anak & Multi-Mapel)',
    subtitle: 'Registrasi cepat oleh Orang Tua atau Wali untuk satu maupun beberapa anak sekaligus dalam sekali pengisian data wali',
    targetAudience: 'Orang Tua / Wali & Peserta Mandiri',
    screenshotPath: '/assets/guide/02-daftar-baru-kolektif.png',
    screenshotFile: '02-daftar-baru-kolektif.png',
    screenshotCaption: 'Gambar 2. Formulir Pendaftaran Kolektif Bagian A (Data Wali) dan Bagian B (Data Peserta Repeater + Multi-Mapel).',
    summary:
      'Menu tab "Daftar Baru" dirancang khusus agar orang tua atau wali yang mendaftarkan lebih dari satu anak atau mengikuti lebih dari satu bidang studi tidak perlu mengulang pengisian alamat dan nomor kontak berkali-kali.',
    steps: [
      {
        stepNumber: 1,
        title: 'Buka Tab "Daftar Baru"',
        description:
          'Klik tombol tab hijau "Daftar Baru" di bagian atas kanan portal (atau klik tombol CTA "Daftar Peserta Sekarang" di bawah tombol login).'
      },
      {
        stepNumber: 2,
        title: 'Lengkapi Bagian A: Data Wali / Orang Tua (Diisi 1 Kali)',
        description:
          'Isi 5 kolom wajib: Email Aktif, Nama Lengkap Wali, Nomor WhatsApp Aktif (otomatis terformat ke awalan 62 saat keluar kolom), Kota/Kabupaten domisili, serta Alamat Lengkap.'
      },
      {
        stepNumber: 3,
        title: 'Isi Bagian B: Data Peserta #1',
        description:
          'Masukkan Nama Lengkap Anak (akan ditulis kapital rapi pada sertifikat), Nama Sekolah asal, serta pilih Kategori Kelas yang sesuai jenjang pendidikan anak (PAUD/TK, SD/MI, atau SMP/MTs).'
      },
      {
        stepNumber: 4,
        title: 'Centang Pilihan Mapel Olimpiade (Boleh Lebih dari 1 Mapel)',
        description:
          'Centang satu hingga seluruh mata pelajaran yang ingin diikuti oleh anak tersebut: B. Indonesia, Matematika, IPA, dan/atau B. Inggris.'
      },
      {
        stepNumber: 5,
        title: 'Tambah Anak Lainnya & Finalisasi Registrasi',
        description:
          'Jika ingin mendaftarkan adik/kakak dalam satu akun wali yang sama, tekan tombol "+ Tambah Anak Lainnya (Daftar Sekaligus)". Setelah semua blok lengkap, tekan tombol hijau "DAFTARKAN PESERTA & GENERATE TOKEN".'
      }
    ],
    uiHighlights: [
      { element: 'Bagian A (Biru Muda)', functionDesc: 'Data Orang Tua/Wali yang otomatis ditautkan ke seluruh kartu anak dalam satu pengajuan.' },
      { element: 'Nomor WhatsApp Aktif', functionDesc: 'Menjadi kredensial utama saat siswa hendak masuk ke ruang ujian.' },
      { element: 'Checkbox Multi-Mapel', functionDesc: 'Memungkinkan 1 anak mengikuti hingga 4 bidang studi Olimpiade sekaligus.' },
      { element: '+ Tambah Anak Lainnya', functionDesc: 'Menambahkan blok formulir Data Peserta #2, #3, dan seterusnya tanpa batas.' }
    ],
    callouts: [
      {
        type: 'warning',
        title: 'Periksa Ejaan Nama Lengkap Anak dengan Teliti',
        text: 'Nama yang diisikan pada kolom Nama Lengkap Anak akan dicetak langsung ke dalam Kartu Tanda Peserta, Bukti Tanda Terima Ujian, hingga E-Sertifikat Resmi.'
      }
    ]
  },
  {
    id: 'kartu-tanda-peserta-digital',
    chapterNumber: 3,
    shortTitle: 'Kartu Peserta Digital',
    title: 'Bab 3 — Kartu Tanda Peserta Digital & Fitur Auto-Fill Login',
    subtitle: 'Penyimpanan bukti pendaftaran resmi peserta beserta pintasan salin nomor WhatsApp untuk langsung masuk ujian',
    targetAudience: 'Orang Tua / Wali & Peserta',
    screenshotPath: '/assets/guide/03-kartu-peserta-digital.png',
    screenshotFile: '03-kartu-peserta-digital.png',
    screenshotCaption: 'Gambar 3. Modal Kartu Tanda Peserta Digital berisi ID Siswa, pilihan mapel, Nomor WhatsApp Login, dan tombol unduh PDF.',
    summary:
      'Sesaat setelah pendaftaran berhasil dikirimkan ke server, sistem langsung menerbitkan Kartu Tanda Peserta Digital untuk setiap anak yang didaftarkan lengkap dengan ID Peserta unik dan Nomor Telepon/WhatsApp login.',
    steps: [
      {
        stepNumber: 1,
        title: 'Verifikasi Detail pada Kartu Peserta Digital',
        description:
          'Periksa kembali kode ID Siswa (contoh: STU-xxxxxx), Kategori Kelas, Nama Anak, Asal Sekolah & Kota, serta daftar Pilihan Mapel yang tercantum.'
      },
      {
        stepNumber: 2,
        title: 'Catat Nomor Telepon / WhatsApp Login pada Kotak Kuning',
        description:
          'Kotak sorotan kuning di tengah kartu menampilkan Nomor Telepon/WhatsApp resmi berawalan 62 yang tercatat pada database panitia untuk digunakan saat masuk ke ruang ujian.'
      },
      {
        stepNumber: 3,
        title: 'Gunakan Tombol "Salin No. WA & Langsung Login"',
        description:
          'Klik tombol biru di kiri bawah modal agar sistem menyalin kredensial, otomatis memindahkan tampilan ke tab Login Siswa, serta mengisi Nama Anak, Nomor WhatsApp, Kategori, dan Mapel pertama secara instan.'
      },
      {
        stepNumber: 4,
        title: 'Simpan Arsip Fisik / Digital via "Cetak / Simpan Kartu (PDF)"',
        description:
          'Tekan tombol merah di kanan bawah apabila ingin mengunduh kartu peserta sebagai berkas PDF resmi untuk arsip orang tua maupun sekolah.'
      }
    ],
    uiHighlights: [
      { element: 'Nomor ID Siswa & Badge Kategori', functionDesc: 'Identitas resmi peserta yang terdaftar unik di database pusat ATMA OSN.' },
      { element: 'Kotak Nomor Telepon / WhatsApp', functionDesc: 'Menampilkan nomor format standar (628...) yang siap dipakai login ujian.' },
      { element: 'Tombol "Salin No. WA & Langsung Login"', functionDesc: 'Mengisi otomatis seluruh formulir Login Siswa dalam 1 kali klik.' },
      { element: 'Tombol "Cetak / Simpan Kartu (PDF)"', functionDesc: 'Menghasilkan dokumen PDF kartu tanda peserta siap cetak.' }
    ],
    callouts: [
      {
        type: 'tip',
        title: 'Bisa Langsung Mencoba Simulasi 24/7',
        text: 'Setelah menekan "Salin No. WA & Langsung Login", ubah Jenis Ujian menjadi "Simulasi Ujian (Buka 24/7)" apabila Anda ingin segera berlatih sebelum hari pelaksanaan Babak Penyisihan.'
      }
    ]
  },
  {
    id: 'pendaftaran-perwakilan-sekolah',
    chapterNumber: 4,
    shortTitle: 'Perwakilan Sekolah',
    title: 'Bab 4 — Pendaftaran Kolektif Perwakilan Sekolah & Benefit Khusus',
    subtitle: 'Fasilitas khusus bagi Guru Pembimbing / PIC Sekolah untuk mendaftarkan kontingen siswa secara massal beserta 4 benefit eksklusif',
    targetAudience: 'Guru Pembimbing, Operator Sekolah & Kepala Sekolah',
    screenshotPath: '/assets/guide/04-daftar-perwakilan-sekolah.png',
    screenshotFile: '04-daftar-perwakilan-sekolah.png',
    screenshotCaption: 'Gambar 4. Modal Pendaftaran Kolektif Perwakilan Sekolah lengkap dengan ringkasan 4 Benefit Eksklusif, Data PIC, dan tabel dinamis siswa.',
    summary:
      'Sekolah atau madrasah yang mengirimkan delegasi peserta dapat mendaftar melalui jalur khusus Perwakilan Sekolah di panel kiri Portal. Jalur ini memudahkan guru pembimbing mengelola banyak siswa sekaligus serta membuka 4 benefit kelembagaan.',
    steps: [
      {
        stepNumber: 1,
        title: 'Klik "Daftar Sebagai Perwakilan Sekolah & Dapatkan Benefit Khusus"',
        description:
          'Klik tombol ungu pada sisi kiri halaman Portal untuk membuka formulir Pendaftaran Kolektif Sekolah.'
      },
      {
        stepNumber: 2,
        title: 'Pahami 4 Benefit Eksklusif Perwakilan Sekolah',
        description:
          'Di bagian atas modal tercantum 4 fasilitas resmi: Laporan Hasil Kolektif satu berkas, E-Piagam Apresiasi Kepala Sekolah & Guru Pembimbing, Kuota Khusus & Diskon Kolektif, serta Priority Support Panitia Pusat via PIC.'
      },
      {
        stepNumber: 3,
        title: 'Lengkapi Identitas Sekolah & Guru Pembimbing (PIC)',
        description:
          'Isi Nama Asal Sekolah/Madrasah, Nama Lengkap Guru Pembimbing/PIC beserta gelar (untuk keperluan piagam), Nomor WhatsApp aktif PIC, dan Email resmi sekolah/PIC.'
      },
      {
        stepNumber: 4,
        title: 'Tambahkan Daftar Siswa Delegasi & Pilih Mapel',
        description:
          'Gunakan tombol "+ Tambah Siswa" untuk menambah baris siswa (#1, #2, #3, dst.), masukkan Nama Siswa, pilih Kategori Jenjang tiap siswa, dan centang mata pelajaran (Mat, IPA, Indo, Ing). Klik "Daftarkan Siswa Sekolah & Terbitkan Token" untuk menyelesaikan.'
      }
    ],
    uiHighlights: [
      { element: 'Panel Kuning 4 Benefit Eksklusif', functionDesc: 'Rincian hak penghargaan & fasilitas khusus bagi sekolah pengirim kontingen.' },
      { element: 'Blok Data Perwakilan & PIC', functionDesc: 'Identitas sekolah dan kontak koordinator untuk koordinasi hasil kolektif.' },
      { element: 'Tabel Dinamis Daftar Siswa + "+ Tambah Siswa"', functionDesc: 'Memungkinkan registrasi puluhan delegasi berbeda jenjang & mapel dalam 1 sesi.' }
    ],
    callouts: [
      {
        type: 'info',
        title: 'Penulisan Gelar Guru Pembimbing',
        text: 'Tuliskan nama lengkap Guru Pembimbing/PIC beserta gelar akademik yang benar pada kolom PIC agar pencetakan Piagam Apresiasi Guru Pembimbing akurat.'
      }
    ]
  },
  {
    id: 'cek-peserta-lolos-dan-juara',
    chapterNumber: 5,
    shortTitle: 'Cek Peserta Lolos',
    title: 'Bab 5 — Cara Mengecek Data Peserta Lolos & Pengumuman Juara Resmi',
    subtitle: 'Pencarian publik transparan untuk memantau kelulusan babak penyisihan, nilai akhir, dan peringkat juara tanpa login admin',
    targetAudience: 'Peserta, Orang Tua & Guru Pembimbing',
    screenshotPath: '/assets/guide/05-cek-peserta-lolos-juara.png',
    screenshotFile: '05-cek-peserta-lolos-juara.png',
    screenshotCaption: 'Gambar 5. Modal Pengumuman Resmi Publik "Data Peserta Lolos & Pengumuman Hasil Ujian" dengan 3 filter pencarian.',
    summary:
      'Setiap selesai babak ujian dan verifikasi nilai oleh Panitia Penilaian, masyarakat umum, peserta, maupun guru pembimbing dapat langsung mengecek status kelulusan dan nilai akhir melalui modal Pengumuman Resmi Publik.',
    steps: [
      {
        stepNumber: 1,
        title: 'Tekan Tombol "Cek Data Peserta Lolos & Data Juara"',
        description:
          'Pada halaman Portal Utama (panel sebelah kiri), klik tombol berwarna kuning emas paling atas bertuliskan "Cek Data Peserta Lolos & Data Juara".'
      },
      {
        stepNumber: 2,
        title: 'Gunakan Kotak Pencarian & Filter Jenjang / Mapel',
        description:
          'Ketik sebagian Nama Peserta atau Asal Sekolah pada kolom pencarian paling kiri, lalu kerucutkan tampilan menggunakan dropdown Filter Jenjang (A/B/C) dan Filter Mata Pelajaran sesuai bidang yang diikuti.'
      },
      {
        stepNumber: 3,
        title: 'Baca Kolom Nilai Akhir & Status Kelulusan',
        description:
          'Tabel menampilkan Nomor Urut, Nama Peserta, Asal Sekolah, Kategori Jenjang, Mata Pelajaran, Babak, Nilai Akhir (0–100), dan lencana Status Kelulusan (hijau jika LOLOS Passing Grade >= 70 atau merah jika belum memenuhi syarat).'
      }
    ],
    uiHighlights: [
      { element: 'Filter Pencarian Multi-Kriteria', functionDesc: 'Menyaring hasil secara real-time berdasarkan Nama/Sekolah, Jenjang, dan Mata Pelajaran.' },
      { element: 'Badge Status Kelulusan (Hijau/Merah)', functionDesc: 'Indikator jelas apakah peserta dinyatakan lolos menuju tahap berikutnya.' },
      { element: 'Privasi Terlindungi', functionDesc: 'Kolom sensitif pribadi (No. WA, Alamat, Email, Token) disembunyikan otomatis demi keamanan data anak.' }
    ],
    callouts: [
      {
        type: 'info',
        title: 'Standar Kelulusan Nasional (Passing Grade)',
        text: 'Peserta dinyatakan LOLOS Babak Penyisihan menuju Babak Final apabila mencapai nilai minimal sesuai ketentuan ambang batas panitia (standar Passing Grade >= 70).'
      }
    ]
  },
  {
    id: 'ruang-ujian-cbt-20-soal',
    chapterNumber: 6,
    shortTitle: 'Ruang Ujian (20 Soal)',
    title: 'Bab 6 — Tata Cara Mengerjakan Ujian di Ruang CBT (20 Soal Sekaligus)',
    subtitle: 'Penjelasan lengkap header timer, status tiket, daftar 20 soal sekaligus, fitur suara (TTS), penjelajah nomor, dan pengawasan Anti-Cheat',
    targetAudience: 'Peserta Ujian (Kategori A, B & C)',
    screenshotPath: '/assets/guide/06-ruang-ujian-20-soal.png',
    screenshotFile: '06-ruang-ujian-20-soal.png',
    screenshotCaption: 'Gambar 6. Tampilan Ruang Ujian ATMA CBT yang menampilkan langsung 20 soal sekaligus, timer mundur, TTS, dan Sidebar Penjelajah Soal.',
    summary:
      'Ruang Ujian ATMA CBT dirancang ramah anak dan bebas hambatan navigasi dengan menampilkan seluruh 20 soal sekaligus dalam satu halaman gulir, disertai Sidebar Penjelajah Soal di sebelah kanan agar peserta selalu memantau progres pengerjaan.',
    steps: [
      {
        stepNumber: 1,
        title: 'Perhatikan Header Identitas & Timer Hitung Mundur',
        description:
          'Bagian atas layar selalu menempel (sticky) menampilkan Babak Ujian, Mata Pelajaran, Nama Anak, Kategori, Asal Sekolah, serta kotak merah Stopwatch pengingat sisa waktu pengerjaan (standar 20 menit).'
      },
      {
        stepNumber: 2,
        title: 'Pahami Banner Status Tiket Babak Final di Atas Daftar Soal',
        description:
          'Banner hijau ("AKTIF / LUNAS") menandakan peserta telah melunasi Tiket Babak Final dan memiliki tombol Preview serta Unduh E-Sertifikat. Jika banner berwarna kuning ("TERKUNCI"), tersedia tombol "Info Pembayaran BCA" untuk melihat instruksi aktivasi tiket.'
      },
      {
        stepNumber: 3,
        title: 'Kerjakan Seluruh 20 Soal Sekaligus Tanpa Tombol Ragu-Ragu',
        description:
          'Semua butir dari Soal Nomor 1 hingga Soal Nomor 20 tampil berurutan langsung ke bawah. Untuk "Pilihan Ganda", klik satu opsi (A/B/C/D). Untuk "PG Kompleks (Pilih > 1)", klik lebih dari satu opsi jawaban yang benar; klik ulang opsi tersebut jika ingin membatalkan pilihan.'
      },
      {
        stepNumber: 4,
        title: 'Manfaatkan Fitur Suara "Dengarkan Soal" / "Listen to Question"',
        description:
          'Setiap kartu soal memiliki tombol oranye "Dengarkan Soal" (khusus Bahasa Inggris menjadi "Listen to Question") yang membacakan wacana, pertanyaan, dan opsi jawaban dengan suara ramah anak. Tekan "Hentikan Suara" kapan saja bila ingin menjeda.'
      },
      {
        stepNumber: 5,
        title: 'Navigasi Cepat Melalui Sidebar Penjelajah Soal (1–20)',
        description:
          'Kotak nomor 1 sampai 20 di panel kanan berubah warna biru otomatis begitu soal dijawab. Mengklik angka berapa pun akan menggulir layar seketika tepat ke posisi soal tersebut. Di bawahnya terdapat tombol hijau "KIRIM & SELESAI UJIAN".'
      },
      {
        stepNumber: 6,
        title: 'Patuhi Pengawasan Anti-Cheat Selama Ujian Berlangsung',
        description:
          'Jangan berpindah tab browser, mengecilkan jendela, atau membuka aplikasi lain saat ujian aktif. Sistem Anti-Cheat akan langsung mengaburkan soal dan mencatat hitungan "Pelanggaran Tab" beserta peringatan keras.'
      }
    ],
    uiHighlights: [
      { element: 'Header Timer (Merah)', functionDesc: 'Menampilkan sisa waktu real-time; ujian otomatis terkirim saat waktu mencapai 00:00.' },
      { element: 'Tampilan 20 Soal Sekaligus', functionDesc: 'Seluruh 20 soal termuat lengkap dalam 1 halaman tanpa perlu klik Next/Prev per nomor.' },
      { element: 'Tombol TTS "Dengarkan Soal"', functionDesc: 'Membacakan teks soal dan pilihan A–D dengan suara bahasa Indonesia atau Inggris yang jelas.' },
      { element: 'Grid Penjelajah Soal & Counter', functionDesc: 'Memantau jumlah soal Terjawab/20 serta memicu dialog selesai otomatis saat seluruh 20 soal terisi.' }
    ],
    callouts: [
      {
        type: 'tip',
        title: 'Popup Konfirmasi Otomatis Saat 20/20 Soal Terjawab',
        text: 'Begitu soal ke-20 selesai dijawab (status 20/20), sistem otomatis memunculkan kotak dialog "Selesaikan Ujian Sekarang?" agar peserta bisa langsung mengirim atau memilih "Periksa Lagi" untuk meneliti ulang.'
      },
      {
        type: 'warning',
        title: 'Hindari Berpindah Tab atau Layar Terbagi (Split Screen)',
        text: 'Setiap perpindahan fokus jendela (blur/tab switch) tercatat pada laporan pengawas admin. Pastikan notifikasi atau aplikasi lain dimatikan sementara selama 20 menit ujian.'
      }
    ]
  },
  {
    id: 'kirim-jawaban-dan-bukti-ujian',
    chapterNumber: 7,
    shortTitle: 'Bukti Tanda Terima',
    title: 'Bab 7 — Mengirim Jawaban & Mengunduh Bukti Tanda Terima Ujian',
    subtitle: 'Prosedur konfirmasi penyelesaian ujian, nomor referensi resmi server, serta unduhan Bukti Tanda Terima PDF',
    targetAudience: 'Peserta & Orang Tua / Wali',
    screenshotPath: '/assets/guide/07-bukti-tanda-terima.png',
    screenshotFile: '07-bukti-tanda-terima.png',
    screenshotCaption: 'Gambar 7. Modal Bukti Tanda Terima Ujian resmi lengkap dengan Nomor Referensi (RES-...), Waktu Selesai, dan tombol Unduh Bukti PDF.',
    summary:
      'Setelah menekan tombol "KIRIM & SELESAI UJIAN" dan mengonfirmasi "Kirim Sekarang", server langsung menyimpan jawaban peserta dan menerbitkan Bukti Tanda Terima Ujian resmi sebagai bukti sah keikutsertaan.',
    steps: [
      {
        stepNumber: 1,
        title: 'Tinjau Ringkasan pada Dialog Konfirmasi Kirim Jawaban',
        description:
          'Kotak konfirmasi menampilkan Total Soal (20), Sudah Dijawab, dan Belum Dijawab. Klik "Periksa Lagi" jika masih ingin mengecek soal yang terlewat, atau klik "Kirim Sekarang" untuk mengunci jawaban.'
      },
      {
        stepNumber: 2,
        title: 'Simpan Nomor Referensi pada Bukti Tanda Terima Ujian',
        description:
          'Setelah pengiriman sukses, layar menampilkan Nomor Referensi unik (misalnya RES-xxxxxxx), Waktu Selesai tercatat server, Nama Peserta, Kategori, serta Babak & Mata Pelajaran.'
      },
      {
        stepNumber: 3,
        title: 'Unduh "Bukti Ujian (PDF)" Sebagai Arsip Sah',
        description:
          'Klik tombol biru "Unduh Bukti Ujian (PDF)" untuk menyimpan bukti keikutsertaan resmi berlogo OSN. Apabila status tiket final peserta sudah lunas, tombol "Unduh E-Sertifikat (PDF)" juga dapat langsung digunakan dari jendela ini.'
      },
      {
        stepNumber: 4,
        title: 'Tekan "Kembali ke Beranda"',
        description:
          'Klik tombol gelap "Kembali ke Beranda" jika seluruh dokumen bukti sudah tersimpan dan Anda ingin mengakhiri sesi ujian atau berganti mata pelajaran/anak lain.'
      }
    ],
    uiHighlights: [
      { element: 'Nomor Referensi (RES-...)', functionDesc: 'Kode bukti otentik bahwa jawaban telah tersimpan aman di server panitia.' },
      { element: 'Kebijakan Penilaian Resmi', functionDesc: 'Skor diverifikasi resmi oleh Tim Panitia sebelum diumumkan pada portal pengumuman.' },
      { element: 'Tombol "Unduh Bukti Ujian (PDF)"', functionDesc: 'Mencetak file PDF Bukti Tanda Terima lengkap dengan stempel sistem.' }
    ],
    callouts: [
      {
        type: 'info',
        title: 'Selesai Ujian untuk Banyak Mata Pelajaran',
        text: 'Jika peserta mendaftar lebih dari 1 mata pelajaran (misalnya Matematika dan IPA), klik "Kembali ke Beranda" lalu login kembali dengan memilih mata pelajaran berikutnya.'
      }
    ]
  },
  {
    id: 'pembayaran-tiket-babak-final',
    chapterNumber: 8,
    shortTitle: 'Tiket Final & BCA',
    title: 'Bab 8 — Aktivasi Tiket Babak Final & Konfirmasi Pembayaran BCA',
    subtitle: 'Panduan lengkap membuka kunci Babak Final dan akses unduh mandiri E-Sertifikat Resmi melalui rekening panitia BCA ATMA',
    targetAudience: 'Peserta Lolos Penyisihan & Orang Tua / Wali',
    screenshotPath: '/assets/guide/08-info-tiket-final-bca.png',
    screenshotFile: '08-info-tiket-final-bca.png',
    screenshotCaption: 'Gambar 8. Modal Payment & Final Ticket Gatekeeping menampilkan rekening resmi BCA 555-512-4926 A/N ATMA nominal IDR 99.000.',
    summary:
      'Ujian Simulasi dan Babak Penyisihan dapat diikuti peserta terdaftar, sedangkan akses menuju Ujian Babak Final dan pengunduhan mandiri E-Sertifikat Resmi memerlukan aktivasi Tiket Babak Final berstatus AKTIF_LUNAS.',
    steps: [
      {
        stepNumber: 1,
        title: 'Kenali Status Terkunci saat Login Babak Final atau Banner Ujian',
        description:
          'Apabila status peserta masih TERKUNCI lalu mencoba masuk Babak Final (atau menekan tombol "Info Pembayaran BCA"), layar akan menampilkan jendela "Akses Babak Final Terkunci!".'
      },
      {
        stepNumber: 2,
        title: 'Salin Nomor Rekening Resmi Panitia (BANK BCA)',
        description:
          'Transfer sesuai nominal tertera sebesar IDR 99.000 ke rekening resmi BANK BCA Nomor 555-512-4926 atas nama ATMA. Tekan tombol "Salin No. Rek" agar nomor rekening tersalin akurat tanpa kesalahan ketik.'
      },
      {
        stepNumber: 3,
        title: 'Kirim Konfirmasi Bukti Transfer Melalui Tautan Resmi',
        description:
          'Setelah melakukan transfer, simpan struk/bukti transfer lalu klik tombol hijau "Konfirmasi Bukti Transfer". Anda akan diarahkan ke formulir konfirmasi resmi panitia (Google Forms) untuk mengunggah bukti pembayaran dan nama peserta.'
      },
      {
        stepNumber: 4,
        title: 'Tunggu Verifikasi Panitia Menjadi AKTIF / LUNAS',
        description:
          'Setelah admin memverifikasi pembayaran, status akun peserta otomatis berubah menjadi "AKTIF / LUNAS". Akses Ujian Babak Final dan tombol Unduh E-Sertifikat Resmi langsung terbuka saat login.'
      }
    ],
    uiHighlights: [
      { element: 'Rekening BCA 555-512-4926 A/N ATMA', functionDesc: 'Satu-satunya rekening resmi penerimaan administrasi Tiket Babak Final.' },
      { element: 'Biaya Administrasi IDR 99.000', functionDesc: 'Membuka sekaligus Akses Babak Final + Fitur Download E-Sertifikat Resmi.' },
      { element: 'Tombol "Salin No. Rek"', functionDesc: 'Menyalin angka rekening 5555124926 ke clipboard perangkat Anda.' },
      { element: 'Tombol "Konfirmasi Bukti Transfer"', functionDesc: 'Menghubungkan langsung ke formulir unggah bukti pembayaran resmi panitia.' }
    ],
    callouts: [
      {
        type: 'warning',
        title: 'Waspada Penipuan Atas Nama Panitia',
        text: 'Pastikan transfer HANYA ditujukan ke rekening BANK BCA 555-512-4926 A/N : ATMA dengan nominal IDR 99.000. Panitia tidak pernah meminta transfer ke rekening pribadi lain.'
      }
    ]
  },
  {
    id: 'e-sertifikat-resmi-dan-qr',
    chapterNumber: 9,
    shortTitle: 'E-Sertifikat Resmi',
    title: 'Bab 9 — Unduh & Verifikasi Keaslian E-Sertifikat Resmi Ber-QR Code',
    subtitle: 'Memahami anatomi sertifikat penghargaan resmi 6 logo, predikat kelulusan/juara, tanda tangan & stempel digital, serta verifikasi QR',
    targetAudience: 'Peserta, Orang Tua & Sekolah',
    screenshotPath: '/assets/guide/09-preview-e-sertifikat.png',
    screenshotFile: '09-preview-e-sertifikat.png',
    screenshotCaption: 'Gambar 9. Preview E-Sertifikat Resmi OSN 2026 lengkap dengan 6 logo kelembagaan, Tanda Tangan & Stempel Basah Digital, serta QR Verifikasi.',
    summary:
      'Setiap peserta yang telah memenuhi ketentuan tiket aktif berhak meninjau dan mengunduh E-Sertifikat Penghargaan Resmi berukuran A4 beresolusi tinggi (300 DPI) yang sah untuk portofolio prestasi sekolah maupun PPDB jalur prestasi.',
    steps: [
      {
        stepNumber: 1,
        title: 'Klik "Preview" atau "Unduh E-Sertifikat Resmi (PDF)"',
        description:
          'Bagi peserta berstatus Tiket AKTIF / LUNAS, tombol biru "Preview" dan tombol hijau "Unduh E-Sertifikat Resmi (PDF)" muncul di banner atas Ruang Ujian dan di jendela Bukti Tanda Terima setelah selesai ujian.'
      },
      {
        stepNumber: 2,
        title: 'Periksa Kelengkapan Kop 6 Logo & Legalitas Sertifikat',
        description:
          'Pada bagian atas sertifikat tercantum 6 logo resmi (Tut Wuri Handayani, Puspresnas, Rumah Pendidikan, ATMA, OSN, dan LKP Prestasi Nusantara) beserta Izin Operasional Kemendikbudristek, SK Kemenkumham RI, dan NPSN resmi.'
      },
      {
        stepNumber: 3,
        title: 'Cek Identitas, Bidang Lomba, Skor Akhir & Predikat',
        description:
          'Pastikan Nomor Sertifikat, Nama Lengkap Anak, Asal Sekolah, Nomor Peserta, Jenjang, Status Evaluasi/Juara, Bidang Lomba, Skor Akhir (/100), dan Grade sudah tepat sebelum menekan tombol "Unduh File PDF".'
      },
      {
        stepNumber: 4,
        title: 'Verifikasi Keaslian Melalui Stempel Ganda & QR Code',
        description:
          'Bagian kaki sertifikat memuat Tanda Tangan & Stempel Biru Ketua Panitia Olimpiade OSN, Stempel LKP Prestasi Nusantara, serta lencana "OSN 2026 VERIFIED" lengkap dengan QR Code unik untuk pemindaian keabsahan dokumen.'
      }
    ],
    uiHighlights: [
      { element: 'Header Resmi 6 Logo & Legalitas', functionDesc: 'Menampilkan identitas penyelenggara LKP Prestasi Nusantara, ATMA, dan OSN 2026.' },
      { element: 'Status Evaluasi & Grade Prestasi', functionDesc: 'Mencantumkan predikat kelulusan Simulasi/Penyisihan hingga penetapan Juara Babak Final.' },
      { element: 'QR Code "OSN 2026 VERIFIED"', functionDesc: 'Kode QR unik untuk memvalidasi keaslian nomor sertifikat, nama peserta, dan skor.' },
      { element: 'Tombol "Unduh File PDF"', functionDesc: 'Mengunduh sertifikat siap cetak kualitas tinggi berukuran A4 lanskap.' }
    ],
    callouts: [
      {
        type: 'info',
        title: 'Penetapan Juara Babak Final pada Sertifikat',
        text: 'Untuk sertifikat Babak Final, predikat Juara 1, Juara 2, atau Juara 3 ditetapkan secara resmi oleh Panitia/Admin Pusat setelah verifikasi peringkat nasional selesai dilakukan.'
      }
    ]
  }
];
