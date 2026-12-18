import type { KnowledgeDocConfigInput, KnowledgePdfDocument } from './wa-cs-ai-knowledge-content';

const OFFICIAL_PORTAL_URL = 'https://ujiancbt.ai.studio/';
const OFFICIAL_PUSPRESNAS_URL = 'https://puspresnas-lovat.vercel.app/';
const OFFICIAL_SILABUS_URL = 'https://silabus-omega.vercel.app/';
const OFFICIAL_JUKNIS_URL = 'https://juknis-chi.vercel.app/';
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

export function buildCekLolosJuaraKnowledgeDoc(
  cfg: KnowledgeDocConfigInput = {}
): KnowledgePdfDocument {
  const rekening = String(cfg.rekeningPembayaran || 'BCA 555-512-4926 A/N ATMA').trim();
  const waAdmin = formatWaDisplay(cfg.waAdminFinal);
  const durasi = String(cfg.durasiUjianMenit || '20').trim();
  const kuota = String(cfg.batasKuotaUjian || '2').trim();
  const portalUrl = String(cfg.appUrl || OFFICIAL_PORTAL_URL).trim() || OFFICIAL_PORTAL_URL;
  const issuedDate = formatDateId(cfg.generatedDateLabel);

  return {
    id: 'panduan-cek-lolos-juara',
    fileName: 'Knowledge_Base_WA_CS_AI_Panduan_Cek_Lolos_Penyisihan_Juara_OSN_2026.pdf',
    docCode: 'KB-CSAI/OSN-LOLOS-JUARA/2026/03',
    version: 'Versi 1.0 (Panduan Resmi Peserta & Master RAG Knowledge Base WA CS AI)',
    issuedDate,
    badgeText: 'PANDUAN RESMI & KNOWLEDGE BASE WA CS AI - MODUL 03',
    title: 'PANDUAN SUPER RINCI CEK DATA PESERTA LOLOS BABAK PENYISIHAN & DATA JUARA + PENGETAHUAN WA CS AI',
    subtitle:
      'Referensi Operasional Terlengkap untuk Peserta, Orang Tua, Guru Pembimbing, serta Basis Pengetahuan Anti-Halusinasi WhatsApp CS AI - ATMA OSN 2026',
    audience: 'Peserta OSN, Orang Tua/Wali, Guru Pembimbing, WhatsApp CS AI Agent & Tim Admin Pusat',
    institution: 'LEMBAGA KURSUS DAN PELATIHAN (LKP) PRESTASI NUSANTARA - PLATFORM ATMA',
    legalLine:
      'Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023 | SK Kemenkumham AHU-051647.AH.01.30.Tahun 2023 | NPSN: K9997632',
    keyFacts: [
      { label: 'Portal Resmi Cek Lolos & Juara', value: `${portalUrl} (Tanpa Login)` },
      { label: 'Ambang Batas Lolos Penyisihan', value: 'Nilai >= 70 (LOLOS) | Nilai < 70 (GAGAL LOLOS)' },
      { label: 'Standar Predikat Juara Final', value: 'Juara 1 (>=95), Juara 2 (85-94), Juara 3 (70-84), Finalis (<70)' },
      { label: 'Aturan Kunci E-Sertifikat Final', value: 'Terkunci sampai validasi & penetapan juara Panitia OSN' },
      { label: 'Portal Verifikasi Puspresnas', value: OFFICIAL_PUSPRESNAS_URL },
      { label: 'Kuota & Tiket Final (Per Mapel)', value: `${kuota}x / siswa / mapel | Rp 99.000 / siswa / mapel` },
    ],
    chapters: [
      // =========================================================================
      // BAB 1
      // =========================================================================
      {
        number: 'BAB 1',
        title: 'ATURAN EMAS WA CS AI, ARSITEKTUR DATA PENGUMUMAN & PRIVASI PUBLIK (UU PDP)',
        summary:
          'Pedoman baku bagi WA CS AI dalam menjawab seluruh pertanyaan terkait pengumuman kelulusan Babak Penyisihan, penetapan Juara Babak Final, aturan perlindungan data pribadi (UU PDP), serta sumber sinkronisasi data real-time.',
        blocks: [
          {
            type: 'callout',
            tone: 'rule',
            title: 'INSTRUKSI MUTLAK WA CS AI (ZERO-HALLUCINATION GUARDRAILS - LOLOS & JUARA)',
            lines: [
              '1. WA CS AI DILARANG MENGARANG status kelulusan, skor ujian, peringkat, atau predikat juara peserta yang belum tercatat di sistem CBT resmi (' + portalUrl + '). Selalu arahkan orang tua/peserta mengecek secara mandiri melalui tombol "Cek Data Peserta Lolos & Data Juara" di portal resmi.',
              '2. AMBANG BATAS KELULUSAN BABAK PENYISIHAN bersifat tegas: Nilai Akhir >= 70 berstatus "LOLOS (MEMENUHI SYARAT)", sedangkan Nilai Akhir < 70 berstatus "GAGAL LOLOS (NILAI < 70)". WA CS AI tidak boleh menjanjikan keringanan batas nilai atau perubahan nilai secara manual.',
              '3. PENETAPAN JUARA BABAK FINAL wajib melalui proses validasi dan kurasi resmi Panitia Pusat OSN. Selama Admin/Panitia belum menetapkan predikat juara resmi pada akun peserta closing (AKTIF_LUNAS), tombol unduhan E-Sertifikat Final OTOMATIS TERKUNCI dengan notifikasi resmi: "Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN)."',
              '4. KEBIJAKAN PER SISWA PER MAPEL WAJIB KONSISTEN: Kuota pengerjaan ujian resmi adalah ' + kuota + 'x PER SISWA PER MAPEL (Simulasi 24/7 bebas kuota); Tiket Babak Final adalah Rp 99.000 PER SISWA PER MAPEL; Paket Dokumen Resmi Puspresnas Exclusive adalah Rp 199.000 PER SISWA PER MAPEL. Satu-satunya rekening resmi panitia adalah ' + rekening + '.',
              '5. PRIVASI DATA (UU PDP): Jelaskan dengan tenang dan profesional bahwa 7 kolom sensitif (No WA, Email Wali, Alamat, Token Akses, NISN, Durasi Kerja, dan Log Anti-Cheat) sengaja DISEMBUNYIKAN pada tabel pengumuman publik demi melindungi keamanan data anak.',
            ],
          },
          {
            type: 'subheading',
            title: '1.1 Ekosistem Portal Resmi & Sinkronisasi Data Real-Time',
          },
          {
            type: 'paragraph',
            text: 'Seluruh data peserta yang mendaftar melalui Portal CBT ATMA, pendaftaran manual Admin, pendaftaran otomatis WhatsApp Bot (OSN Bot & Command Center), maupun kontak tersimpan berformat resmi disinkronkan secara otomatis ke database terpusat DASHBOARD LOGIN CBT OSN (' + portalUrl + '). Setiap kali peserta menyelesaikan ujian dan menekan tombol "Selesai & Kirim Jawaban", hasil ujian langsung tercatat ke Rekapitulasi Nilai dan terhubung secara real-time dengan Portal Pengumuman Publik serta Portal Verifikasi Sertifikat Puspresnas (' + OFFICIAL_PUSPRESNAS_URL + ').',
          },
          {
            type: 'table',
            title: 'Tabel 1.1 Perbandingan 8 Kolom Publik vs 7 Kolom Sensitif Dilindungi (UU PDP)',
            headers: ['Kategori Kolom', 'Daftar Kolom Data', 'Alasan & Fungsi Operasional'],
            colWidths: [24, 38, 38],
            rows: [
              [
                '8 Kolom Publik (TAMPIL di Portal Pengumuman)',
                '1. No\n2. Nama Peserta\n3. Asal Sekolah\n4. Kategori Jenjang\n5. Mata Pelajaran\n6. Babak (Simulasi / Penyisihan / Final)\n7. Nilai Akhir (0-100)\n8. Status Kelulusan (LOLOS / GAGAL LOLOS)',
                'Memudahkan orang tua, peserta, dan guru pembimbing memverifikasi status kelulusan Babak Penyisihan dan capaian nilai secara transparan tanpa perlu login.',
              ],
              [
                '7 Kolom Sensitif (DILARANG TAMPIL / TERSEMBUNYI)',
                '1. Nomor WhatsApp / Telepon\n2. Email Orang Tua / Wali\n3. Alamat Lengkap Rumah\n4. Token Akses Ujian (OSN-XXXXXX)\n5. NISN / Nomor Induk Siswa\n6. Durasi / Waktu Pengerjaan (detik)\n7. Jumlah Pelanggaran Tab / Log Anti-Cheat',
                'Dilindungi penuh sesuai Kebijakan Privasi & Perlindungan Data Peserta (UU PDP) agar identitas pribadi anak, kredensial login, dan kontak orang tua aman dari penyalahgunaan publik.',
              ],
            ],
          },
          {
            type: 'table',
            title: 'Tabel 1.2 Direktori Tautan Resmi Ekosistem ATMA OSN 2026',
            headers: ['Nama Layanan / Portal', 'Alamat Tautan Resmi', 'Kegunaan Utama'],
            colWidths: [28, 38, 34],
            rows: [
              ['Portal Utama CBT & Cek Lolos', portalUrl, 'Login ujian CBT, pendaftaran peserta baru, dan tombol Cek Data Peserta Lolos & Data Juara.'],
              ['Portal Sertifikat Puspresnas', OFFICIAL_PUSPRESNAS_URL, 'Verifikasi sertifikat digital, pemindaian QR Code keaslian dokumen, dan cek kurasi.'],
              ['Silabus, Kisi-Kisi & Materi', OFFICIAL_SILABUS_URL, 'Persiapan belajar per jenjang (PAUD/TK, SD/MI, SMP/MTs) dan per mata pelajaran.'],
              ['Juknis Resmi Olimpiade', OFFICIAL_JUKNIS_URL, 'Petunjuk teknis pelaksanaan 3 babak, tata tertib, dan ketentuan lomba.'],
              ['Form Konfirmasi Pembayaran', OFFICIAL_CONFIRM_FORM, 'Pengiriman bukti transfer Tiket Final Rp 99.000/mapel disertai data NISN siswa.'],
              ['Grup WA Resmi (Wajib)', OFFICIAL_WA_GROUP, 'Pengumuman jadwal resmi, info pengesahan juara, dan teknis pelaksanaan final.'],
              ['Saluran WA Resmi (Wajib)', OFFICIAL_WA_CHANNEL, 'Siaran satu arah terverifikasi untuk update jadwal, rilis juara, & distribusi E-Sertifikat.'],
              ['WhatsApp Admin Pusat', waAdmin, 'Layanan eskalasi manusia, validasi bukti transfer, koreksi data & penerbitan dokumen resmi.'],
            ],
          },
        ],
      },

      // =========================================================================
      // BAB 2
      // =========================================================================
      {
        number: 'BAB 2',
        title: 'PANDUAN STEP-BY-STEP CARA CEK DATA PESERTA LOLOS BABAK PENYISIHAN & DATA JUARA',
        summary:
          'Tutorial visual langkah demi langkah yang super mudah diikuti oleh orang tua, siswa, maupun guru baik melalui HP (Android/iPhone) maupun Laptop/PC, tanpa perlu login akun.',
        blocks: [
          {
            type: 'callout',
            tone: 'info',
            title: 'KEUNGGULAN PORTAL PENGUMUMAN PUBLIK: TANPA LOGIN & BISA DIAKSES 24/7',
            lines: [
              'Orang tua, peserta, maupun guru pembimbing TIDAK PERLU memasukkan password atau login siswa hanya untuk mengecek status kelulusan Babak Penyisihan dan capaian nilai. Cukup buka ' + portalUrl + ' dan klik tombol kuning emas "Cek Data Peserta Lolos & Data Juara".',
              'Data tabel dimuat langsung secara live dari server database CBT pusat (no-cache), sehingga setiap update nilai, sinkronisasi peserta dari OSN Bot, maupun validasi hasil dari Admin langsung tampil otomatis.',
            ],
          },
          {
            type: 'subheading',
            title: '2.1 Langkah Lengkap Cek Data Peserta Lolos & Hasil Ujian (7 Langkah Pasti)',
          },
          {
            type: 'steps',
            title: 'Prosedur Resmi Cek Status Kelulusan di HP maupun Laptop',
            steps: [
              {
                stepTitle: 'Buka Portal Resmi CBT ATMA OSN 2026',
                detail:
                  'Buka browser Chrome, Safari, atau Edge di HP/Laptop lalu kunjungi alamat resmi: ' + portalUrl + '. Pastikan koneksi internet stabil dan alamat URL benar.',
              },
              {
                stepTitle: 'Tekan Tombol Kuning Emas "Cek Data Peserta Lolos & Data Juara"',
                detail:
                  'Pada halaman Portal Utama (panel informasi sebelah kiri pada tampilan Laptop, atau di bagian atas pada layar HP), klik tombol kuning emas paling atas berikon piala bertuliskan "Cek Data Peserta Lolos & Data Juara". Jendela "Portal Pengumuman Resmi - Data Peserta Lolos & Pengumuman Hasil Ujian" akan langsung terbuka.',
              },
              {
                stepTitle: 'Gunakan Kotak Pencarian "Cari Nama Peserta / Asal Sekolah"',
                detail:
                  'Ketik sebagian nama lengkap anak (disarankan cukup 1 kata unik, misalnya "AISYAH" atau "FELICIA") atau ketik nama sekolah (misalnya "NURUL FIKRI" atau "SMPN 18"). Pencarian tidak membedakan huruf besar/kecil (case-insensitive) dan langsung menyaring tabel secara instan.',
              },
              {
                stepTitle: 'Atur "Filter Jenjang" (Opsional untuk Mempersempit Daftar)',
                detail:
                  'Jika ada banyak nama serupa, pilih kategori jenjang yang sesuai: "Semua Jenjang", "KATEGORI A (PAUD/TK)", "KATEGORI B (SD/MI)", atau "KATEGORI C (SMP/MTs)". Jika nama belum terlihat, kembalikan filter ini ke "Semua Jenjang".',
              },
              {
                stepTitle: 'Atur "Filter Mata Pelajaran" (Opsional untuk Multi-Mapel)',
                detail:
                  'Pilih salah satu dari: "Semua Mata Pelajaran", "Matematika", "IPA", "Bahasa Indonesia", atau "Bahasa Inggris". Bagi peserta yang mengikuti lebih dari 1 mapel, biarkan pada "Semua Mata Pelajaran" agar seluruh hasil ujian tiap mapel tampil sekaligus.',
              },
              {
                stepTitle: 'Periksa Kolom Babak, Nilai Akhir, dan Badge Status Kelulusan',
                detail:
                  'Cocokkan baris Nama Peserta, Asal Sekolah, Kategori Jenjang, Mata Pelajaran, dan Babak (pastikan membaca baris "Babak Penyisihan" untuk kelulusan ke Final, atau "Babak Final" untuk capaian final). Perhatikan Nilai Akhir (0-100) serta badge warna pada kolom Status Kelulusan: HIJAU "LOLOS (MEMENUHI SYARAT)" jika nilai >= 70, atau MERAH "GAGAL LOLOS (NILAI < 70)" jika nilai < 70.',
              },
              {
                stepTitle: 'Verifikasi Sertifikat & Status Juara Resmi (Langkah Lanjutan)',
                detail:
                  'Untuk mengecek keaslian sertifikat dan status kurasi juara, klik tombol hijau toska "Cek Sertifikat Puspresnas" di bagian kanan bawah modal pengumuman (membuka ' + OFFICIAL_PUSPRESNAS_URL + '), atau login ke Dashboard Peserta di ' + portalUrl + ' untuk melihat hasil pribadi, status penetapan Juara Final, dan tombol E-Sertifikat.',
              },
            ],
          },
          {
            type: 'subheading',
            title: '2.2 Cara Cek Data Juara Babak Final secara Khusus (2 Kanal Resmi)',
          },
          {
            type: 'table',
            title: 'Tabel 2.1 Dua Kanal Resmi Pengecekan Data Juara Babak Final OSN 2026',
            headers: ['Kanal Pengecekan', 'Langkah Akses', 'Informasi yang Diperoleh'],
            colWidths: [25, 40, 35],
            rows: [
              [
                'Kanal 1: Dashboard Peserta di Portal CBT (' + portalUrl + ')',
                '1. Login sebagai Siswa menggunakan Nama Lengkap Anak & Nomor WA terdaftar.\n2. Pilih Babak Final, Mata Pelajaran, dan Kategori Kelas yang diikuti.\n3. Buka kartu hasil ujian & panel E-Sertifikat Babak Final.',
                'Menampilkan skor Babak Final, status validasi juara (apakah sudah disahkan Panitia atau masih menunggu kurasi), predikat resmi (Juara 1/2/3/Finalis Terbaik), tombol unduh E-Sertifikat Final ber-QR Code, serta akses Preview Dokumen Resmi Puspresnas.',
              ],
              [
                'Kanal 2: Portal Pengumuman & Verifikasi Puspresnas (' + OFFICIAL_PUSPRESNAS_URL + ')',
                '1. Klik tombol "Cek Sertifikat Puspresnas" di Portal Utama atau di dalam modal Pengumuman.\n2. Cari berdasarkan Nama Peserta / Nomor Seri Sertifikat atau pindai QR Code pada E-Sertifikat.\n3. Periksa halaman verifikasi resmi.',
                'Memverifikasi keabsahan sertifikat digital, predikat prestasi terkurasi, kesesuaian nama/sekolah/mapel, serta status sinkronisasi portofolio prestasi peserta.',
              ],
            ],
          },
          {
            type: 'callout',
            tone: 'success',
            title: 'TIPS PENCARIAN ANTI-GAGAL UNTUK ORANG TUA & GURU PEMBIMBING',
            lines: [
              '1. Cukup ketik 1 kata kunci unik dari nama anak (contoh: ketik "ZAHWA" daripada mengetik 4 kata lengkap yang rawan salah ketik spasi atau huruf).',
              '2. Pada layar HP yang sempit, geser (scroll) tabel pengumuman ke arah kanan dengan jari untuk melihat kolom "Babak", "Nilai Akhir", dan "Status Kelulusan".',
              '3. Jika sekolah mendaftarkan banyak siswa kolektif, ketik saja nama sekolah di kotak pencarian (misalnya "SDN 1" atau "INSAN NURUL FIKRI") untuk langsung melihat seluruh daftar siswa sekolah tersebut dalam satu tampilan.',
            ],
          },
        ],
      },

      // =========================================================================
      // BAB 3
      // =========================================================================
      {
        number: 'BAB 3',
        title: 'KRITERIA KELULUSAN BABAK PENYISIHAN, RUMUS PENILAIAN & ATURAN KUOTA 2X PER MAPEL',
        summary:
          'Penjelasan matematis dan operasional yang transparan mengenai sistem penilaian 20 soal CBT, batas kelulusan 70, perbedaan 3 babak ujian, serta mekanisme kuota 2x per siswa per mata pelajaran.',
        blocks: [
          {
            type: 'subheading',
            title: '3.1 Rumus Penilaian Resmi CBT ATMA OSN 2026',
          },
          {
            type: 'table',
            title: 'Tabel 3.1 Parameter Standar Penilaian Ujian CBT',
            headers: ['Parameter Evaluasi', 'Ketentuan Resmi Sistem', 'Penjelasan Detail'],
            colWidths: [28, 30, 42],
            rows: [
              ['Jumlah Soal per Sesi', '20 Soal Pilihan Ganda (A/B/C/D)', 'Diambil otomatis sesuai Babak, Mata Pelajaran, dan Kategori Jenjang (isolasi ketat antar jenjang).'],
              ['Bobot Nilai per Soal Benar', '5 Poin / Soal Benar', 'Tidak ada sistem pengurangan nilai (minus) untuk jawaban salah maupun tidak dijawab.'],
              ['Rumus Nilai Akhir', '(Total Benar / 20) x 100', 'Skala 0 hingga 100. Contoh: 14 benar = 70 (LOLOS), 16 benar = 80, 19 benar = 95, 20 benar = 100.'],
              ['Durasi Pengerjaan', durasi + ' Menit / Sesi Ujian', 'Timer berjalan otomatis; jika waktu habis, jawaban yang sudah dipilih otomatis tersimpan dan dinilai.'],
              ['Ambang Batas Kelulusan Penyisihan', 'Minimal Skor 70 (>= 14 Benar)', 'Skor >= 70 tampil HIJAU "LOLOS (MEMENUHI SYARAT)". Skor < 70 tampil MERAH "GAGAL LOLOS (NILAI < 70)".'],
              ['Sistem Pengawasan (Anti-Cheat)', 'Deteksi Pindah Tab / Jendela', 'Tercatat internal untuk integritas kurasi panitia (disembunyikan dari tabel publik demi privasi).'],
            ],
          },
          {
            type: 'subheading',
            title: '3.2 Perbedaan 3 Babak Ujian & Hubungannya dengan Pengumuman Lolos/Juara',
          },
          {
            type: 'table',
            title: 'Tabel 3.2 Matriks Perbedaan Simulasi, Babak Penyisihan, dan Babak Final',
            headers: ['Aspek', '1. Simulasi Ujian', '2. Babak Penyisihan', '3. Babak Final'],
            colWidths: [20, 26, 27, 27],
            rows: [
              ['Jadwal Akses', 'Buka 24/7 (Kapan saja)', 'Sesuai Jadwal Penyisihan Resmi', 'Sesuai Jadwal Babak Final Resmi'],
              ['Syarat Tiket', 'Gratis / Peserta Terdaftar', 'Gratis / Peserta Terdaftar', 'WAJIB Tiket Final AKTIF_LUNAS (Rp 99.000/siswa/mapel)'],
              ['Pemakaian Kuota', 'BEBAS KUOTA (Tidak memotong kuota 2x)', 'Memotong kuota resmi (Maks ' + kuota + 'x / siswa / mapel)', 'Memotong kuota resmi (Maks ' + kuota + 'x / siswa / mapel)'],
              ['Fungsi di Pengumuman', 'Latihan adaptasi CBT & pemetaan awal', 'Penentuan KELULUSAN ke Babak Final (Nilai >= 70 LOLOS)', 'Penentuan JUARA 1, 2, 3, & FINALIS TERBAIK (via Kurasi Panitia)'],
              ['Status E-Sertifikat', 'E-Sertifikat Simulasi / Partisipasi', 'E-Sertifikat Babak Penyisihan (Status Lolos / Peserta)', 'E-Sertifikat Babak Final TERKUNCI sampai Juara disahkan Panitia OSN'],
            ],
          },
          {
            type: 'subheading',
            title: '3.3 Aturan Kuota ' + kuota + 'x Per Siswa Per Mata Pelajaran (Peluang Perbaikan Nilai)',
          },
          {
            type: 'bullets',
            title: 'Poin Penting Aturan Kuota yang Wajib Dijelaskan WA CS AI:',
            items: [
              'Kuota pengerjaan ujian resmi adalah ' + kuota + 'x PER SISWA PER MATA PELAJARAN (independen antar mapel). Contoh: Jika Ananda mendaftar Matematika DAN IPA, maka Ananda mendapat kuota ' + kuota + 'x untuk Matematika DAN ' + kuota + 'x terpisah untuk IPA.',
              'Jika pada percobaan Babak Penyisihan ke-1 Ananda memperoleh nilai < 70 (misalnya 60 atau 65), status pada baris percobaan tersebut memang bertuliskan "GAGAL LOLOS (NILAI < 70)", NAMUN Ananda MASIH memiliki kesempatan percobaan ke-2 pada mata pelajaran yang sama selama jadwal Babak Penyisihan masih dibuka!',
              'Sebelum mengulang percobaan ke-2, arahkan orang tua dan Ananda untuk berlatih terlebih dahulu di menu "Simulasi Ujian (Buka 24/7)" (bebas kuota) dan mempelajari kisi-kisi resmi di ' + OFFICIAL_SILABUS_URL + '.',
              'Jika kuota 2/2 pada suatu mapel telah habis, tombol masuk ujian mapel tersebut otomatis terkunci. Reset kuota hanya dapat dilakukan oleh Admin Pusat apabila terdapat kendala teknis jaringan/perangkat yang terverifikasi.',
            ],
          },
        ],
      },

      // =========================================================================
      // BAB 4
      // =========================================================================
      {
        number: 'BAB 4',
        title: 'MEKANISME PENENTUAN JUARA BABAK FINAL, VALIDASI KURASI PANITIA & ATURAN KUNCI E-SERTIFIKAT',
        summary:
          'Penjelasan super rinci mengenai acuan predikat juara Babak Final, tahapan validasi & kurasi komite panitia OSN, alasan tombol unduh E-Sertifikat Final terkunci sebelum pengesahan juara, serta prosedur verifikasi QR Code.',
        blocks: [
          {
            type: 'subheading',
            title: '4.1 Tabel Acuan Rekomendasi Predikat Juara & Klasifikasi Grade Akademik',
          },
          {
            type: 'table',
            title: 'Tabel 4.1 Standar Acuan Predikat Juara Babak Final ATMA OSN 2026',
            headers: ['Rentang Nilai Final', 'Grade Akademik', 'Rekomendasi Predikat Sistem', 'Status Penetapan Akhir'],
            colWidths: [20, 24, 24, 32],
            rows: [
              ['95 - 100', 'Grade A+ (Sangat Memuaskan / Istimewa)', 'JUARA 1', 'Disahkan melalui validasi & kurasi resmi Panitia Pusat OSN'],
              ['85 - 94', 'Grade A (Sangat Baik)', 'JUARA 2', 'Disahkan melalui validasi & kurasi resmi Panitia Pusat OSN'],
              ['70 - 84', 'Grade B+ (Baik / Kompeten)', 'JUARA 3', 'Disahkan melalui validasi & kurasi resmi Panitia Pusat OSN'],
              ['< 70 (0 - 69)', 'Grade B / C (Partisipasi Finalis)', 'FINALIS TERBAIK', 'Disahkan melalui validasi & kurasi resmi Panitia Pusat OSN'],
            ],
          },
          {
            type: 'callout',
            tone: 'warning',
            title: 'ATURAN KRITIS: NOTIFIKASI KUNCI E-SERTIFIKAT PESERTA CLOSING SEBELUM PENENTUAN JUARA',
            lines: [
              'Bagi peserta yang SUDAH CLOSING (Tiket Final AKTIF_LUNAS) dan sudah mengerjakan ujian, NAMUN Admin/Panitia Pusat BELUM menetapkan predikat juara resmi pada data peserta tersebut:',
              '-> Tombol unduhan E-Sertifikat PDF Babak Final akan OTOMATIS TERKUNCI di Dashboard Peserta.',
              '-> Saat diklik atau dilihat, sistem menampilkan notifikasi resmi persis berbunyi:',
              '   "Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN)."',
              'WA CS AI WAJIB menegaskan kepada orang tua/wali bahwa status terkunci tersebut BUKAN error aplikasi dan BUKAN masalah pembayaran, melainkan prosedur baku penjaminan mutu agar E-Sertifikat Final yang terbit sudah memuat predikat juara final resmi yang sah secara nasional.',
            ],
          },
          {
            type: 'subheading',
            title: '4.2 Empat Tahapan Validasi & Kurasi Panitia Sebelum Pengesahan Juara',
          },
          {
            type: 'steps',
            title: 'Alur Kerja Komite Kurasi OSN 2026 (LKP Prestasi Nusantara)',
            steps: [
              {
                stepTitle: 'Tahap 1 - Rekapitulasi & Sinkronisasi Nilai Nasional',
                detail:
                  'Sistem menghimpun seluruh lembar jawaban Babak Final dari seluruh peserta closing per jenjang (Kategori A PAUD/TK, Kategori B SD/MI, Kategori C SMP/MTs) dan per mata pelajaran secara serentak.',
              },
              {
                stepTitle: 'Tahap 2 - Audit Integritas Ujian & Verifikasi Identitas (NISN)',
                detail:
                  'Panitia memeriksa catatan log integritas CBT (anti-cheat, anomali durasi pengerjaan, kesesuaian jenjang kelas), serta memverifikasi kelengkapan identitas peserta termasuk Nama Lengkap, Asal Sekolah, dan NISN / Nomor Induk Siswa.',
              },
              {
                stepTitle: 'Tahap 3 - Penetapan Resmi Predikat Juara oleh Panitia Pusat',
                detail:
                  'Admin Pusat mengesahkan predikat juara resmi (JUARA 1, JUARA 2, JUARA 3, atau FINALIS TERBAIK beserta perinciannya) ke akun masing-masing peserta di database CBT.',
              },
              {
                stepTitle: 'Tahap 4 - Pembukaan Kunci E-Sertifikat Final & Sinkronisasi Puspresnas',
                detail:
                  'Begitu predikat juara disahkan oleh Panitia Pusat, tombol unduhan E-Sertifikat PDF Babak Final di Dashboard Peserta langsung TERBUKA otomatis, dilengkapi Nomor Seri Sertifikat, Stempel Resmi OSN & LKP Prestasi Nusantara, Tanda Tangan Ketua Panitia, dan QR Code Verifikasi yang tersinkron ke ' + OFFICIAL_PUSPRESNAS_URL + '.',
              },
            ],
          },
          {
            type: 'subheading',
            title: '4.3 Verifikasi Keaslian E-Sertifikat melalui QR Code & Portal Puspresnas',
          },
          {
            type: 'bullets',
            title: 'Unsur Keamanan pada Setiap E-Sertifikat Resmi ATMA OSN 2026:',
            items: [
              'Header resmi "LEMBAGA KURSUS DAN PELATIHAN PRESTASI NUSANTARA" dengan Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023, SK Kemenkumham AHU-051647.AH.01.30.Tahun 2023, dan NPSN: K9997632.',
              'Nomor Sertifikat unik (format: OSN/PYS/2026/XXXXX untuk Penyisihan atau OSN/FIN/2026/XXXXX untuk Final) serta Nomor Peserta unik (OSN-2026-X-XXXXX).',
              'QR Code Verifikasi Sertifikat ("Pindai untuk Verifikasi Dokumen") yang terhubung langsung ke Portal Verifikasi Puspresnas (' + OFFICIAL_PUSPRESNAS_URL + ') sehingga sekolah, panitia PPDB/SPMB, maupun orang tua dapat memvalidasi keaslian piagam dalam hitungan detik.',
              'Pengesahan ganda: Ketua Panitia Olimpiade OSN (dengan stempel biru resmi OSN) dan Direktur LKP Prestasi Nusantara (dengan stempel resmi LKP).',
            ],
          },
        ],
      },

      // =========================================================================
      // BAB 5
      // =========================================================================
      {
        number: 'BAB 5',
        title: 'ALUR TINDAK LANJUT SETELAH CEK HASIL (LOLOS PENYISIHAN, NILAI < 70, & JUARA FINAL)',
        summary:
          'Panduan aksi yang jelas untuk setiap kategori hasil peserta agar orang tua dan siswa tidak bingung langkah berikutnya, sekaligus menjadi alur konversi & pelayanan utama bagi WA CS AI.',
        blocks: [
          {
            type: 'subheading',
            title: '5.1 Jalur A - Peserta Berstatus LOLOS BABAK PENYISIHAN (Nilai >= 70)',
          },
          {
            type: 'steps',
            title: '5 Langkah Resmi Melanjutkan dari Lolos Penyisihan ke Babak Final',
            steps: [
              {
                stepTitle: 'Siapkan & Input NISN / Nomor Induk Siswa (WAJIB Sebelum Closing)',
                detail:
                  'Sebelum mengonfirmasi closing Tiket Babak Final, peserta/orang tua WAJIB mengisi NISN atau Nomor Induk Siswa (4-20 digit/karakter) agar otomatis tercatat & tersinkron ke data peserta, E-Sertifikat Final, dan rekomendasi kurasi Puspresnas.',
              },
              {
                stepTitle: 'Pahami Biaya Tiket Final Per Siswa Per Mata Pelajaran (Rp 99.000)',
                detail:
                  'Biaya aktivasi Tiket Babak Final adalah Rp 99.000 PER SISWA PER MATA PELAJARAN. Contoh: 1 siswa lolos 1 mapel = Rp 99.000; 1 siswa lolos dan ikut Final 2 mapel = Rp 198.000.',
              },
              {
                stepTitle: 'Transfer ke Satu-Satunya Rekening Resmi Panitia',
                detail:
                  'Lakukan transfer sesuai jumlah mata pelajaran Final yang diikuti ke rekening resmi: ' + rekening + '. Dilarang mentransfer ke rekening pribadi lain di luar rekening resmi tersebut.',
              },
              {
                stepTitle: 'Kirim Konfirmasi Pembayaran via Google Form & WhatsApp Admin',
                detail:
                  'Isi formulir konfirmasi di ' + OFFICIAL_CONFIRM_FORM + ' dan/atau kirim foto bukti transfer ke WA Admin Pusat (' + waAdmin + ') dengan menyertakan: Nama Lengkap Anak, NISN, Asal Sekolah, Mata Pelajaran yang diaktifkan, dan Nomor WA terdaftar.',
              },
              {
                stepTitle: 'Tiket Final Aktif (AKTIF_LUNAS) + Klaim Bonus Eksklusif Peserta Closing',
                detail:
                  'Setelah Admin memverifikasi pembayaran, status mapel terkait berubah menjadi AKTIF_LUNAS. Peserta langsung dapat mengikuti Babak Final sesuai jadwal serta mengakses tombol "Klaim Bonus Eksklusif Peserta Closing" (OSN Playbook 1 Million Special Free & Bank Soal Strategi Juara Olimpiade).',
              },
            ],
          },
          {
            type: 'subheading',
            title: '5.2 Jalur B - Peserta Berstatus GAGAL LOLOS BABAK PENYISIHAN (Nilai < 70)',
          },
          {
            type: 'bullets',
            title: 'Langkah Pendampingan Edukatif bagi Peserta Nilai < 70:',
            items: [
              'Berikan apresiasi hangat atas keberanian dan usaha Ananda terlebih dahulu (jangan membuat orang tua atau anak berkecil hati).',
              'Cek sisa kuota pengerjaan pada mata pelajaran tersebut: setiap peserta memiliki kuota ' + kuota + 'x PER SISWA PER MAPEL. Jika baru 1x mengerjakan (kuota 1/' + kuota + '), Ananda MASIH BISA mengulang 1x lagi di Babak Penyisihan selama jadwal masih aktif!',
              'Sarankan Ananda berlatih dulu melalui "Simulasi Ujian (Buka 24/7)" yang tidak mengurangi kuota serta membaca "Silabus, Kisi-Kisi & Materi" di ' + OFFICIAL_SILABUS_URL + '.',
              'Jika Ananda mendaftar lebih dari 1 mata pelajaran, ingatkan bahwa kuota dan kelulusan tiap mapel bersifat terpisah (gagal di 1 mapel tidak menghalangi kelulusan di mapel lain).',
              'Jika kuota sudah terpakai penuh (2/2) namun sempat terjadi mati lampu/gangguan jaringan berat saat ujian berlangsung, eskalasikan ke Admin Pusat (' + waAdmin + ') untuk pengecekan log sistem.',
            ],
          },
          {
            type: 'subheading',
            title: '5.3 Jalur C - Peserta Finalis & JUARA BABAK FINAL',
          },
          {
            type: 'table',
            title: 'Tabel 5.1 Tindak Lanjut & Layanan Lanjutan untuk Finalis & Juara Babak Final',
            headers: ['Langkah / Layanan', 'Biaya / Status', 'Rincian Manfaat & Akses'],
            colWidths: [28, 22, 50],
            rows: [
              [
                'Unduh E-Sertifikat Resmi Babak Final',
                'Sudah Termasuk Tiket Final (Gratis setelah Juara disahkan)',
                'Terbuka otomatis di Dashboard Peserta setelah Panitia OSN menyelesaikan validasi & kurasi juara. Memuat Predikat Juara Resmi, Stempel OSN & LKP, dan QR Code Verifikasi.',
              ],
              [
                'Verifikasi di Portal Puspresnas',
                'Gratis (Akses Publik 24/7)',
                'Cek keabsahan nomor seri sertifikat dan data prestasi melalui ' + OFFICIAL_PUSPRESNAS_URL + ' atau pindai QR Code pada E-Sertifikat.',
              ],
              [
                'Upgrade Paket Dokumen Resmi Puspresnas Exclusive (Opsional)',
                'Rp 199.000 / siswa / mapel (Khusus Peserta Closing)',
                'Mencakup 2 dokumen resmi lengkap (total 7 halaman) per mapel: (1) Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa (2 hal.) untuk berkas PPDB/SPMB Jalur Prestasi & kurasi SIMT/Puspresnas, serta (2) Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa (5 hal.). Preview layar tersedia non-screenshot di Dashboard Peserta; file PDF resmi bersih diterbitkan khusus oleh Admin Pusat setelah pembayaran terverifikasi (rincian lengkap ada di Knowledge Base Modul 02).',
              ],
            ],
          },
        ],
      },

      // =========================================================================
      // BAB 6
      // =========================================================================
      {
        number: 'BAB 6',
        title: 'TROUBLESHOOTING SUPER LENGKAP: 10 KENDALA CEK DATA LOLOS & JUARA + SOLUSI INSTAN',
        summary:
          'Panduan diagnostik 10 masalah lapangan yang paling sering dilaporkan orang tua dan peserta beserta akar penyebab serta langkah penyelesaian cepat yang dapat dipandu langsung oleh WA CS AI.',
        blocks: [
          {
            type: 'table',
            title: 'Tabel 6.1 Matriks Troubleshooting 10 Kendala Cek Data Peserta Lolos & Juara',
            headers: ['No & Kendala Dilaporkan', 'Penyebab Paling Umum', 'Solusi Cepat & Langkah Panduan WA CS AI'],
            colWidths: [26, 32, 42],
            rows: [
              [
                '1. Nama anak tidak muncul sama sekali di tabel pengumuman',
                'Peserta baru mendaftar namun BELUM mengerjakan ujian, ATAU salah ketik spasi/ejaan nama, ATAU masih ada filter Jenjang/Mapel yang terpasang.',
                'Minta reset Filter Jenjang ke "Semua Jenjang" dan Filter Mapel ke "Semua Mata Pelajaran", lalu ketik 1 kata kunci saja dari nama anak atau nama sekolah. Pastikan juga Ananda sudah benar-benar mengerjakan ujian hingga menekan tombol "Selesai & Kirim Jawaban".',
              ],
              [
                '2. Sudah mengerjakan Simulasi tapi nama tidak lolos ke Babak Final',
                'Peserta baru mengerjakan "Simulasi Ujian" (latihan 24/7), bukan "Babak Penyisihan".',
                'Cek kolom "Babak" di tabel pengumuman. Jelaskan bahwa Simulasi Ujian hanya latihan bebas kuota; untuk lolos ke Babak Final, Ananda wajib login dan memilih jenis ujian "Babak Penyisihan" hingga mendapat nilai >= 70.',
              ],
              [
                '3. Sudah mengerjakan ujian, tapi tombol "Selesai" belum sempat diklik saat HP mati',
                'Koneksi terputus sebelum pengiriman jawaban selesai atau timer belum habis terkirim ke server.',
                'Cek apakah data sudah masuk di tabel pengumuman setelah refresh halaman. Jika belum masuk dan kuota masih tersisa (kuota 2x/mapel), peserta bisa login ulang. Jika kuota tercatat penuh tanpa nilai, eskalasikan ke Admin Pusat (' + waAdmin + ').',
              ],
              [
                '4. Nilai 65 atau 60 tapi orang tua mengira sudah lulus',
                'Salah paham batas kelulusan (mengira batas 60, padahal standar resmi sistem ATMA OSN adalah >= 70).',
                'Jelaskan sopan bahwa standar kelulusan resmi Babak Penyisihan adalah minimal 70 (14 soal benar dari 20 soal). Cek sisa kuota 2x/mapel agar Ananda bisa memanfaatkan percobaan ke-2 setelah berlatih Simulasi 24/7.',
              ],
              [
                '5. Mengikuti 2 mapel, tapi yang tampil baru 1 mapel',
                'Ananda baru menyelesaikan ujian pada 1 mapel, ATAU dropdown "Filter Mata Pelajaran" sedang terkunci di 1 mapel tertentu.',
                'Ubah "Filter Mata Pelajaran" menjadi "Semua Mata Pelajaran". Jika mapel kedua memang belum dikerjakan, arahkan Ananda login ulang dan memilih mapel kedua tersebut (kuota 2x terpisah untuk setiap mapel).',
              ],
              [
                '6. Sudah closing Tiket Final (AKTIF_LUNAS) & selesai Final, tapi tombol unduh E-Sertifikat Final terkunci',
                'Panitia Pusat OSN masih melakukan proses rekapitulasi, validasi, dan kurasi resmi penetapan juara.',
                'Sampaikan dengan tenang bahwa sistem memang mengunci sementara tombol unduh dengan pesan "Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN)." Pantau pengumuman resmi di Grup & Saluran WA OSN; begitu disahkan, tombol langsung terbuka.',
              ],
              [
                '7. Nilai Final >= 95 tetapi belum muncul tulisan "JUARA 1" di sertifikat',
                'Nilai mentah baru terekam otomatis, sedangkan predikat JUARA 1/2/3 resmi baru terbit setelah disahkan komite kurasi Panitia OSN.',
                'Jelaskan bahwa rentang >= 95 adalah acuan rekomendasi sistem untuk Juara 1, namun status resminya tetap menunggu pengesahan validasi kurasi Panitia Pusat agar akurat dan tidak ada kendala integritas/identitas.',
              ],
              [
                '8. Ejaan nama anak atau asal sekolah di tabel pengumuman keliru / typo',
                'Kesalahan pengetikan saat pendaftaran awal atau format kontak WA sebelum diperbarui.',
                'Jangan menjanjikan perubahan otomatis oleh bot. Minta data perbaikan (Nama Benar, Asal Sekolah Benar, NISN, Nomor WA terdaftar) lalu eskalasikan ke Admin Pusat untuk diperbarui di database (otomatis tersinkron ke tabel pengumuman & sertifikat).',
              ],
              [
                '9. Kolom Nilai Akhir / Status Kelulusan tidak terlihat di layar HP',
                'Tabel pengumuman memiliki 8 kolom sehingga di layar HP portrait sebagian kolom kanan berada di luar lebar layar awal.',
                'Pandu orang tua untuk menggeser (swipe/scroll) area tabel ke arah kiri/kanan dengan jari, atau memiringkan HP ke posisi landscape (mendatar).',
              ],
              [
                '10. Daftar tidak terbarui / muncul tampilan lama setelah selesai ujian',
                'Cache browser HP atau halaman pengumuman dibuka sebelum ujian disubmit.',
                'Tutup jendela Pengumuman lalu klik ulang tombol "Cek Data Peserta Lolos & Data Juara" (atau tekan Muat Ulang / Refresh browser). Data langsung mengambil rekaman terbaru dari server.',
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
        title: 'BANK 15 FAQ SUPER RINCI & PENANGANAN 6 KEBERATAN UMUM UNTUK WHATSAPP CS AI',
        summary:
          'Kumpulan pasangan Tanya-Jawab (FAQ) terindeks kode dan strategi penanganan keberatan (Objection Handling) yang dirancang khusus untuk akurasi pencarian RAG WhatsApp CS AI.',
        blocks: [
          {
            type: 'subheading',
            title: '7.1 Bank 15 FAQ Terindeks (FAQ-LJ-01 s.d. FAQ-LJ-15)',
          },
          {
            type: 'qa',
            code: 'FAQ-LJ-01',
            question: 'Di mana dan bagaimana cara mengecek apakah anak saya lolos Babak Penyisihan OSN 2026?',
            answer:
              'Ayah/Bunda dapat mengecek langsung secara gratis dan tanpa login melalui portal resmi ' + portalUrl + '. Pada halaman utama, klik tombol kuning emas bertuliskan "Cek Data Peserta Lolos & Data Juara", lalu ketik nama lengkap anak atau nama sekolah pada kotak pencarian. Status kelulusan langsung tampil pada kolom paling kanan.',
            aiNote: 'Selalu sertakan URL portal resmi dan nama tombol persis: "Cek Data Peserta Lolos & Data Juara".',
          },
          {
            type: 'qa',
            code: 'FAQ-LJ-02',
            question: 'Apakah untuk cek daftar peserta lolos dan juara harus login dulu atau pakai token?',
            answer:
              'Tidak perlu login dan tidak perlu memasukkan token. Portal Pengumuman Publik di ' + portalUrl + ' dapat diakses langsung oleh orang tua, siswa, maupun guru pembimbing selama 24 jam. Login siswa hanya diperlukan saat akan mengerjakan ujian CBT, melihat detail nilai pribadi, atau mengunduh E-Sertifikat.',
            aiNote: 'Bedakan dengan jelas: Cek Pengumuman Publik = tanpa login; Unduh E-Sertifikat / Ujian = login siswa.',
          },
          {
            type: 'qa',
            code: 'FAQ-LJ-03',
            question: 'Berapa nilai minimal agar dinyatakan LOLOS Babak Penyisihan OSN 2026?',
            answer:
              'Ambang batas kelulusan resmi Babak Penyisihan adalah Nilai Akhir minimal 70 (setara minimal 14 jawaban benar dari total 20 soal). Peserta dengan nilai >= 70 otomatis berstatus hijau "LOLOS (MEMENUHI SYARAT)", sedangkan nilai < 70 berstatus merah "GAGAL LOLOS (NILAI < 70)".',
            aiNote: 'Angka ambang batas wajib tepat 70 (>= 70 LOLOS, < 70 GAGAL LOLOS).',
          },
          {
            type: 'qa',
            code: 'FAQ-LJ-04',
            question: 'Anak saya baru mengerjakan 1 kali dan nilainya di bawah 70, apakah masih bisa mengulang?',
            answer:
              'Masih bisa, Ayah/Bunda! Setiap peserta mendapatkan kuota pengerjaan ujian resmi sebanyak ' + kuota + 'x PER SISWA PER MATA PELAJARAN. Jika baru 1 kali mengerjakan (kuota 1/' + kuota + '), Ananda masih memiliki 1 kesempatan perbaikan nilai pada mapel tersebut selama jadwal Babak Penyisihan masih dibuka. Sebelum mengulang, sangat disarankan berlatih terlebih dahulu di menu Simulasi Ujian (24/7, bebas kuota) dan mempelajari kisi-kisi di ' + OFFICIAL_SILABUS_URL + '.',
            aiNote: 'Tegaskan aturan kuota 2x per siswa per mapel dan Simulasi 24/7 tidak memotong kuota.',
          },
          {
            type: 'qa',
            code: 'FAQ-LJ-05',
            question: 'Setelah dinyatakan LOLOS Babak Penyisihan, apa yang harus dilakukan agar bisa ikut Babak Final?',
            answer:
              'Selamat atas kelulusan Ananda! Langkah berikutnya: (1) Pastikan NISN atau Nomor Induk Siswa sudah diisi sebelum closing, (2) Lakukan pembayaran Tiket Babak Final sebesar Rp 99.000 PER SISWA PER MATA PELAJARAN ke rekening resmi ' + rekening + ', (3) Kirim bukti transfer melalui form ' + OFFICIAL_CONFIRM_FORM + ' atau ke WA Admin Pusat (' + waAdmin + ') dengan mencantumkan Nama Anak, NISN, Sekolah, dan Mata Pelajaran yang diaktifkan. Setelah terverifikasi (status AKTIF_LUNAS), akses Babak Final dan Bonus Eksklusif langsung terbuka.',
            aiNote: 'Jangan lupa syarat wajib input NISN dan harga Rp 99.000 per siswa per mapel.',
          },
          {
            type: 'qa',
            code: 'FAQ-LJ-06',
            question: 'Anak saya ikut 2 mata pelajaran dan keduanya lolos penyisihan. Berapa biaya Tiket Finalnya?',
            answer:
              'Kebijakan Tiket Babak Final adalah Rp 99.000 per siswa per mata pelajaran. Jadi jika Ananda mengikuti Babak Final untuk 2 mata pelajaran sekaligus, total biayanya adalah 2 x Rp 99.000 = Rp 198.000. Namun jika Ayah/Bunda hanya ingin mengikutsertakan 1 mapel saja di Final, cukup Rp 99.000 untuk mapel yang dipilih tersebut.',
            aiNote: 'Berikan simulasi hitungan konkret per siswa per mapel agar orang tua langsung paham.',
          },
          {
            type: 'qa',
            code: 'FAQ-LJ-07',
            question: 'Bagaimana kriteria penentuan Juara 1, Juara 2, Juara 3, dan Finalis Terbaik pada Babak Final?',
            answer:
              'Sebagai acuan sistem evaluasi Babak Final: Nilai 95-100 direkomendasikan sebagai JUARA 1 (Grade A+), Nilai 85-94 sebagai JUARA 2 (Grade A), Nilai 70-84 sebagai JUARA 3 (Grade B+), dan Nilai < 70 sebagai FINALIS TERBAIK. Penetapan juara resmi tetap disahkan melalui proses validasi integritas ujian dan kurasi Komite Panitia Pusat OSN.',
            aiNote: 'Selalu sebutkan bahwa skor adalah acuan sistem dan penetapan akhir melalui validasi & kurasi Panitia OSN.',
          },
          {
            type: 'qa',
            code: 'FAQ-LJ-08',
            question: 'Kenapa tombol unduh E-Sertifikat Final di akun anak saya terkunci padahal sudah lunas closing?',
            answer:
              'Hal tersebut normal dan BUKAN kendala pembayaran maupun error sistem, Ayah/Bunda. Pada peserta yang sudah closing (AKTIF_LUNAS) tetapi predikat juaranya belum ditetapkan secara resmi oleh Admin/Panitia, tombol unduhan E-Sertifikat Final memang dikunci otomatis dengan pemberitahuan: "Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN)." Begitu kurasi selesai dan juara ditetapkan, tombol unduh akan langsung terbuka otomatis.',
            aiNote: 'Kutip kalimat notifikasi resmi secara akurat agar orang tua merasa yakin dan tenang.',
          },
          {
            type: 'qa',
            code: 'FAQ-LJ-09',
            question: 'Kapan hasil penentuan juara Babak Final diumumkan dan di mana memantaunya?',
            answer:
              'Pengumuman resmi pengesahan rekapitulasi nilai dan penetapan juara Babak Final akan diinformasikan serentak melalui Grup WhatsApp Resmi (' + OFFICIAL_WA_GROUP + ') dan Saluran WhatsApp Resmi OSN (' + OFFICIAL_WA_CHANNEL + '). Begitu diumumkan, peserta dapat langsung mengecek di portal ' + portalUrl + ' maupun di Portal Verifikasi Sertifikat Puspresnas (' + OFFICIAL_PUSPRESNAS_URL + ').',
            aiNote: 'Arahkan orang tua untuk wajib bergabung ke Grup WA dan mengikuti Saluran WA Resmi.',
          },
          {
            type: 'qa',
            code: 'FAQ-LJ-10',
            question: 'Mengapa Nomor WA, Alamat, Token, dan NISN anak saya tidak muncul di tabel pengumuman publik?',
            answer:
              'Demi mematuhi Kebijakan Privasi & Perlindungan Data Peserta (UU PDP), sistem secara sengaja menyembunyikan 7 kolom data sensitif (Nomor WA, Email Wali, Alamat, Token Akses, NISN, Durasi Kerja, dan Log Anti-Cheat) dari halaman pengumuman publik. Data tersebut tetap tersimpan aman di database pusat dan hanya muncul pada dokumen resmi terverifikasi sesuai peruntukannya.',
            aiNote: 'Tekankan bahwa penyembunyian 7 kolom sensitif adalah fitur keamanan perlindungan anak.',
          },
          {
            type: 'qa',
            code: 'FAQ-LJ-11',
            question: 'Apakah anak yang didaftarkan manual oleh CS / lewat Bot WA juga otomatis muncul di daftar pengumuman?',
            answer:
              'Ya, benar sekali! Seluruh peserta yang mendaftar langsung melalui Portal CBT, didaftarkan manual oleh Admin/CS, didaftarkan otomatis lewat Bot WhatsApp (OSN Bot & Command Center), maupun kontak tersimpan berformat resmi semuanya tersinkronisasi penuh ke database DASHBOARD LOGIN CBT OSN. Begitu Ananda menyelesaikan ujian, nilainya otomatis tampil di tabel pengumuman.',
            aiNote: 'Konfirmasikan sinkronisasi penuh lintas saluran pendaftaran (Portal, Manual, Bot Otomatis, Kontak Tersimpan).',
          },
          {
            type: 'qa',
            code: 'FAQ-LJ-12',
            question: 'Bagaimana cara memverifikasi keaslian E-Sertifikat OSN 2026 untuk keperluan sekolah atau PPDB/SPMB?',
            answer:
              'Setiap E-Sertifikat resmi ATMA OSN 2026 dilengkapi Nomor Seri Sertifikat unik dan QR Code Verifikasi di bagian bawah tengah sertifikat. Pihak sekolah, orang tua, atau panitia PPDB cukup memindai QR Code tersebut atau membuka ' + OFFICIAL_PUSPRESNAS_URL + ' untuk mengecek kecocokan data prestasi peserta secara online.',
            aiNote: 'Sertakan tautan portal verifikasi resmi ' + OFFICIAL_PUSPRESNAS_URL + '.',
          },
          {
            type: 'qa',
            code: 'FAQ-LJ-13',
            question: 'Apa beda E-Sertifikat Final dengan Dokumen Resmi Puspresnas Exclusive Rp 199.000?',
            answer:
              'E-Sertifikat Final sudah termasuk dalam Tiket Babak Final (Rp 99.000/siswa/mapel) dan langsung dapat diunduh setelah juara disahkan. Sedangkan Paket Dokumen Resmi Puspresnas Exclusive (Rp 199.000/siswa/mapel, opsional khusus peserta closing) berisi 2 dokumen tambahan setebal 7 halaman: (1) Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa (2 halaman) dan (2) Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa (5 halaman) yang diterbitkan bersih oleh Admin Pusat.',
            aiNote: 'Jaga pembedaan nominal Rp 99.000 (Tiket Final) vs Rp 199.000 (Dokumen Puspresnas Exclusive) per siswa per mapel.',
          },
          {
            type: 'qa',
            code: 'FAQ-LJ-14',
            question: 'Bagaimana jika nama anak atau nama sekolah tertulis salah ketik (typo) pada tabel pengumuman?',
            answer:
              'Jangan khawatir, Ayah/Bunda. Silakan kirimkan pesan perbaikan data ke WhatsApp Admin Pusat (' + waAdmin + ') berisi: Nama Salah (saat ini), Nama Benar sesuai Akta/Rapor, Asal Sekolah Benar, NISN, dan Nomor WA terdaftar. Setelah Admin memperbarui database peserta, tabel pengumuman dan E-Sertifikat akan otomatis tersinkron dengan ejaan yang benar.',
            aiNote: 'Revisi data identitas wajib dieskalasi ke Admin Manusia.',
          },
          {
            type: 'qa',
            code: 'FAQ-LJ-15',
            question: 'Bisakah guru pembimbing mengecek kelulusan seluruh siswa dari satu sekolah secara sekaligus?',
            answer:
              'Bisa sekali, Bapak/Ibu Guru! Cukup buka tombol "Cek Data Peserta Lolos & Data Juara" di ' + portalUrl + ', pastikan Filter Jenjang dan Filter Mapel pada posisi "Semua", lalu ketik nama sekolah pada kolom pencarian "Cari Nama Peserta / Asal Sekolah". Seluruh siswa dari sekolah tersebut yang telah mengerjakan ujian akan langsung tampil berurutan beserta nilai dan status kelulusannya.',
            aiNote: 'Berikan tips praktis pencarian kolektif berdasarkan nama sekolah untuk guru/PIC sekolah.',
          },
          {
            type: 'subheading',
            title: '7.2 Strategi Penanganan 6 Keberatan Umum (Objection Handling WA CS AI)',
          },
          {
            type: 'objection',
            code: 'OBJ-LJ-01',
            customerSays: '"Kok nama anak saya tidak ada di daftar lolos padahal kemarin sudah daftar lewat WA?!"',
            strategy:
              'Validasi perasaan orang tua -> bedakan antara "sudah terdaftar" dengan "sudah menyelesaikan ujian" -> bantu cek filter & status pengerjaan.',
            recommendedReply:
              'Mohon tenang ya Ayah/Bunda, mari kita cek bersama. Tabel "Cek Data Peserta Lolos & Data Juara" menampilkan peserta yang *sudah menyelesaikan ujian CBT* hingga menekan tombol "Selesai & Kirim Jawaban". Boleh dibantu info: (1) Nama lengkap Ananda, (2) Asal sekolah, dan (3) Apakah Ananda sudah sempat login dan menyelesaikan Babak Penyisihan di ' + portalUrl + '? Jika sudah, coba kosongkan Filter Jenjang & Mapel lalu ketik 1 kata saja dari nama Ananda.',
          },
          {
            type: 'objection',
            code: 'OBJ-LJ-02',
            customerSays: '"Nilai anak saya 65 kok tidak diloloskan? Kurang 5 poin saja tolong dibantu luluskan!"',
            strategy:
              'Apresiasi usaha anak -> jelaskan standar objektivitas nasional (>= 70) -> arahkan ke solusi nyata: cek sisa kuota 2x/mapel & latihan Simulasi.',
            recommendedReply:
              'Kami sangat mengapresiasi semangat dan usaha Ananda meraih nilai 65, Ayah/Bunda! Untuk menjaga objektivitas dan kredibilitas olimpiade tingkat nasional, sistem CBT menetapkan batas kelulusan Babak Penyisihan secara otomatis pada minimal *nilai 70*. Kabar baiknya, setiap peserta mendapat kuota *' + kuota + 'x per siswa per mapel*. Jika Ananda baru mengerjakan 1 kali, Ananda masih punya 1 kesempatan lagi untuk memperbaiki nilai setelah berlatih di *Simulasi Ujian 24/7 (bebas kuota)* dan kisi-kisi di ' + OFFICIAL_SILABUS_URL + '. Apakah Ananda baru mengerjakan 1 kali pada mapel tersebut?',
          },
          {
            type: 'objection',
            code: 'OBJ-LJ-03',
            customerSays: '"Saya sudah bayar Tiket Final Rp 99.000 tapi kenapa sertifikat Final masih terkunci? Jangan-jangan penipuan!"',
            strategy:
              'Tetap tenang & empatik -> tampilkan legalitas resmi LKP Prestasi Nusantara -> jelaskan mekanisme kunci kurasi panitia agar sertifikat resmi dan sah.',
            recommendedReply:
              'Terima kasih sudah menyampaikan kekhawatiran Ayah/Bunda, kami pastikan data dan pembayaran Ananda aman 100%. ATMA OSN 2026 diselenggarakan resmi oleh *LKP Prestasi Nusantara* (Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023, SK Kemenkumham AHU-051647.AH.01.30.Tahun 2023, NPSN K9997632). Tombol unduh E-Sertifikat Final memang dikunci otomatis oleh sistem dengan keterangan *"Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN)"* semata-mata agar sertifikat yang terbit sudah memuat *predikat juara resmi tervalidasi*. Begitu Panitia mengesahkan hasil kurasi, tombol unduh langsung terbuka otomatis di dashboard Ananda.',
          },
          {
            type: 'objection',
            code: 'OBJ-LJ-04',
            customerSays: '"Anak saya dapat skor 95 di Final, kenapa belum langsung muncul tulisan JUARA 1?"',
            strategy:
              'Beri ucapan selamat atas skor tinggi -> jelaskan perbedaan skor otomatis CBT dengan pengesahan predikat juara hasil kurasi Panitia.',
            recommendedReply:
              'Luar biasa sekali capaian nilai 95 Ananda di Babak Final, selamat Ayah/Bunda! Sesuai standar penilaian kami, rentang skor *95-100* memang masuk rekomendasi *JUARA 1 (Grade A+)*. Namun agar penetapan juara sah secara nasional dan terverifikasi untuk portofolio Puspresnas, seluruh hasil Final tetap melewati tahap *validasi & kurasi resmi Komite Panitia OSN* terlebih dahulu. Setelah disahkan, predikat Juara resmi akan otomatis tampil pada E-Sertifikat Final Ananda.',
          },
          {
            type: 'objection',
            code: 'OBJ-LJ-05',
            customerSays: '"Kenapa nomor WA atau NISN anak saya tidak muncul di pengumuman? Apa datanya hilang?"',
            strategy:
              'Tenangkan orang tua -> jelaskan fitur perlindungan privasi 7 kolom sensitif sesuai UU PDP.',
            recommendedReply:
              'Data Ananda sama sekali tidak hilang, Ayah/Bunda. Sesuai *Kebijakan Privasi & Perlindungan Data Peserta (UU PDP)*, halaman pengumuman publik sengaja hanya menampilkan 8 kolom aman (Nama, Sekolah, Jenjang, Mapel, Babak, Nilai, Status Kelulusan) dan menyembunyikan 7 data pribadi sensitif (Nomor WA, Email, Alamat, Token, NISN, Durasi, dan Log Sistem) agar privasi anak dan orang tua terlindungi penuh.',
          },
          {
            type: 'objection',
            code: 'OBJ-LJ-06',
            customerSays: '"Nama sekolah anak saya salah tulis di daftar lolos, nanti sertifikatnya ikut salah dong?"',
            strategy:
              'Jamin bisa diperbaiki sebelum/sesudah terbit -> kumpulkan data koreksi lengkap -> eskalasi ke Admin Pusat.',
            recommendedReply:
              'Jangan khawatir Ayah/Bunda, ejaan nama maupun asal sekolah dapat kami bantu perbaiki melalui Admin Pusat sehingga otomatis tersinkron ke daftar pengumuman dan E-Sertifikat. Mohon kirimkan data berikut di chat ini:\n- Nama Lengkap Benar:\n- Asal Sekolah Benar:\n- NISN / Nomor Induk Siswa:\n- Nomor WA Terdaftar:\nData akan segera kami teruskan ke Admin Pusat untuk pembaruan.',
          },
        ],
      },

      // =========================================================================
      // BAB 8
      // =========================================================================
      {
        number: 'BAB 8',
        title: '8 TEMPLATE SKRIP BALASAN WHATSAPP CS AI SIAP KIRIM & MATRIKS ESKALASI ADMIN',
        summary:
          'Template balasan WhatsApp berformat rapi, hangat, siap salin/kirim otomatis oleh WA CS AI untuk seluruh skenario pengecekan kelulusan dan juara, dilengkapi matriks batas eskalasi ke Admin Manusia.',
        blocks: [
          {
            type: 'subheading',
            title: '8.1 Delapan Template Balasan WhatsApp CS AI (WA-LJ-01 s.d. WA-LJ-08)',
          },
          {
            type: 'wa_template',
            code: 'WA-LJ-01',
            title: 'Panduan Cepat Cara Cek Data Peserta Lolos & Data Juara',
            triggerCondition: 'Saat orang tua/peserta bertanya "Cara cek pengumuman lolos / hasil ujian / juara di mana?"',
            message:
              'Halo Ayah/Bunda! Berikut panduan mudah mengecek *Data Peserta Lolos Babak Penyisihan & Data Juara OSN 2026* (tanpa perlu login):\n\n1. Buka portal resmi: ' + portalUrl + '\n2. Klik tombol kuning emas *"Cek Data Peserta Lolos & Data Juara"*.\n3. Ketik *1 kata kunci* nama Ananda atau nama sekolah di kotak pencarian.\n4. (Opsional) Pilih *Filter Jenjang* dan *Filter Mata Pelajaran*, atau biarkan di posisi *"Semua"*.\n5. Geser tabel ke kanan (jika via HP) untuk melihat *Babak, Nilai Akhir, dan Status Kelulusan*.\n\nStandar Kelulusan Babak Penyisihan: *Nilai >= 70 (LOLOS)*.\nJika nama belum muncul atau butuh bantuan pengecekan, silakan tulis *Nama Lengkap Anak & Asal Sekolah* di sini ya, Ayah/Bunda!',
          },
          {
            type: 'wa_template',
            code: 'WA-LJ-02',
            title: 'Ucapan Selamat Lolos Penyisihan + Panduan Input NISN & Tiket Final Rp 99.000/mapel',
            triggerCondition: 'Saat peserta melapor anaknya LOLOS Babak Penyisihan (Nilai >= 70) dan menanyakan langkah lanjut ke Final',
            message:
              'Alhamdulillah, selamat atas kelulusan Ananda di *Babak Penyisihan OSN 2026*! Hebat sekali!\n\nBerikut langkah resmi untuk mengaktifkan *Tiket Babak Final*:\n1. Siapkan & input *NISN / Nomor Induk Siswa* Ananda (wajib sebelum closing agar tersinkron ke E-Sertifikat & kurasi).\n2. Biaya Tiket Babak Final: *Rp 99.000 per siswa per mata pelajaran*.\n3. Transfer ke satu-satunya rekening resmi panitia:\n   *' + rekening + '*\n4. Kirim bukti transfer melalui Form Konfirmasi (' + OFFICIAL_CONFIRM_FORM + ') atau langsung balas di chat ini dengan format:\n   - Nama Lengkap Anak:\n   - NISN:\n   - Asal Sekolah:\n   - Mata Pelajaran Final:\n   - No WA Terdaftar:\n\nSetelah terverifikasi (*AKTIF_LUNAS*), akses Babak Final beserta *Bonus Eksklusif Peserta Closing (Playbook & Bank Soal Strategi Juara)* langsung aktif!',
          },
          {
            type: 'wa_template',
            code: 'WA-LJ-03',
            title: 'Pendampingan Peserta Nilai < 70 (Cek Sisa Kuota 2x/Mapel & Latihan Simulasi)',
            triggerCondition: 'Saat orang tua melapor nilai anak di bawah 70 / GAGAL LOLOS',
            message:
              'Tetap semangat ya Ayah/Bunda dan Ananda! Keberanian mencoba olimpiade nasional saja sudah merupakan prestasi luar biasa.\n\nSebagai info penting:\n- Batas kelulusan Babak Penyisihan adalah *minimal nilai 70*.\n- Setiap peserta memiliki kuota *' + kuota + 'x per siswa per mata pelajaran*.\n- Jika Ananda baru mengerjakan *1 kali*, Ananda *MASIH PUNYA 1 KESEMPATAN LAGI* untuk memperbaiki nilai selama jadwal Babak Penyisihan masih aktif!\n\nSebelum mengulang percobaan ke-2, yuk ajak Ananda berlatih dulu di:\n- *Simulasi Ujian (Buka 24/7, bebas kuota)* di ' + portalUrl + '\n- *Silabus & Kisi-Kisi Resmi*: ' + OFFICIAL_SILABUS_URL + '\n\nApakah Ananda baru mengerjakan 1 kali pada mata pelajaran tersebut?',
          },
          {
            type: 'wa_template',
            code: 'WA-LJ-04',
            title: 'Penjelasan Resmi Tombol E-Sertifikat Final Terkunci (Menunggu Kurasi Panitia)',
            triggerCondition: 'Saat peserta closing bertanya kenapa tombol unduh E-Sertifikat Final masih terkunci',
            message:
              'Halo Ayah/Bunda, terima kasih sudah menghubungi kami. Status tombol unduhan E-Sertifikat Final yang terkunci dengan keterangan *"Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN)"* adalah kondisi normal dan *BUKAN kendala pembayaran maupun error sistem*.\n\nSaat ini Komite Panitia Pusat OSN sedang melakukan proses validasi hasil, pengecekan integritas, dan kurasi penetapan *Juara 1, 2, 3, & Finalis Terbaik* secara nasional agar sertifikat yang terbit benar-benar resmi dan akurat.\n\nBegitu pengesahan selesai diumumkan di Grup WA (' + OFFICIAL_WA_GROUP + ') & Saluran WA (' + OFFICIAL_WA_CHANNEL + '), tombol unduh E-Sertifikat Final di akun Ananda akan *otomatis terbuka*!',
          },
          {
            type: 'wa_template',
            code: 'WA-LJ-05',
            title: 'Panduan Cek Data Juara & Verifikasi QR Code / Portal Puspresnas',
            triggerCondition: 'Saat peserta/wali menanyakan cara cek data juara resmi dan verifikasi sertifikat di Puspresnas',
            message:
              'Halo Ayah/Bunda! Untuk mengecek *Data Juara Babak Final* & memverifikasi keaslian E-Sertifikat OSN 2026:\n\n1. *Cek Status Juara & Unduh E-Sertifikat*: Login siswa di ' + portalUrl + ' (menggunakan Nama Anak & No WA terdaftar) untuk melihat predikat resmi yang disahkan Panitia dan mengunduh E-Sertifikat Final ber-QR Code.\n2. *Verifikasi Keaslian & Kurasi Puspresnas*: Pindai *QR Code* pada E-Sertifikat atau kunjungi langsung portal verifikasi di ' + OFFICIAL_PUSPRESNAS_URL + '.\n\nPastikan juga Ayah/Bunda sudah mengikuti Saluran WA Resmi OSN (' + OFFICIAL_WA_CHANNEL + ') agar tidak ketinggalan informasi pengesahan juara terbaru.',
          },
          {
            type: 'wa_template',
            code: 'WA-LJ-06',
            title: 'Bantu Penelusuran Jika Nama Anak Tidak Muncul di Daftar Pengumuman',
            triggerCondition: 'Saat orang tua melapor nama anaknya tidak ditemukan di tabel Cek Data Peserta Lolos',
            message:
              'Baik Ayah/Bunda, mari kami bantu telusuri agar jelas. Sebelumnya boleh dicoba 2 hal cepat ini di modal *"Cek Data Peserta Lolos & Data Juara"* (' + portalUrl + '):\n1. Pastikan Filter Jenjang = *"Semua Jenjang"* dan Filter Mapel = *"Semua Mata Pelajaran"*.\n2. Ketik *1 kata kunci* saja dari nama Ananda atau nama sekolah.\n\nJika masih belum muncul, mohon balas dengan data berikut agar kami bantu periksa:\n- Nama Lengkap Anak:\n- Asal Sekolah:\n- Mata Pelajaran & Babak yang dikerjakan (Simulasi / Penyisihan / Final):\n- Nomor WA Terdaftar:\n- Perkiraan waktu selesai ujian:',
          },
          {
            type: 'wa_template',
            code: 'WA-LJ-07',
            title: 'Penawaran Layanan Dokumen Resmi Puspresnas Exclusive (Rp 199.000/mapel) untuk Finalis/Juara',
            triggerCondition: 'Saat peserta closing / juara bertanya tentang dokumen resmi untuk PPDB/SPMB Jalur Prestasi atau laporan analisis nilai',
            message:
              'Bagi Ananda yang sudah berstatus *Closing (AKTIF_LUNAS)* dan ingin melengkapi berkas *PPDB/SPMB Jalur Prestasi, beasiswa, atau kurasi SIMT/Puspresnas*, tersedia layanan opsional *Dokumen Resmi Puspresnas Exclusive (Rp 199.000 per siswa per mapel)* berisi 2 dokumen resmi (total 7 halaman):\n\n1. *Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa (2 Hal.)*\n2. *Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa (5 Hal.)*\n\nAyah/Bunda dapat melihat *Preview Layar*-nya terlebih dahulu di Dashboard Peserta. Jika berminat melakukan pengesahan, silakan informasikan *Mata Pelajaran* & pastikan *NISN* sudah tercatat agar kami kirimkan panduan konfirmasinya!',
          },
          {
            type: 'wa_template',
            code: 'WA-LJ-08',
            title: 'Eskalasi Koreksi Data Identitas (Nama / Sekolah / NISN) ke Admin Pusat',
            triggerCondition: 'Saat orang tua melaporkan salah ejaan nama, asal sekolah, jenjang, atau NISN pada daftar/sertifikat',
            message:
              'Terima kasih sudah menginformasikan, Ayah/Bunda. Permintaan perbaikan data identitas akan langsung kami teruskan ke *Tim Admin Pusat ATMA OSN 2026* agar daftar pengumuman dan E-Sertifikat Ananda sesuai dokumen resmi.\n\nMohon kirimkan rincian berikut:\n- Data Saat Ini (yang keliru):\n- Data Benar (sesuai Akta/Rapor):\n- NISN / Nomor Induk Siswa:\n- Nomor WA Terdaftar:\n\nSetelah diperbarui oleh Admin Pusat, seluruh data pengumuman & sertifikat otomatis tersinkronisasi. Mohon ditunggu ya, Ayah/Bunda!',
          },
          {
            type: 'subheading',
            title: '8.2 Matriks Eskalasi: Batas Kewenangan WA CS AI vs Admin Manusia',
          },
          {
            type: 'table',
            title: 'Tabel 8.1 Matriks Eskalasi Penanganan Pertanyaan Cek Lolos & Data Juara',
            headers: ['Jenis Permintaan / Kasus', 'Penanggung Jawab', 'Tindakan Standar'],
            colWidths: [38, 22, 40],
            rows: [
              ['Cara cek pengumuman lolos & juara, fungsi filter, baca status >= 70 vs < 70', 'WA CS AI (Mandiri)', 'Jawab langsung menggunakan panduan Bab 2 & Template WA-LJ-01.'],
              ['Penjelasan kuota 2x/mapel, latihan Simulasi 24/7, & arahkan ke Tiket Final Rp 99.000/mapel', 'WA CS AI (Mandiri)', 'Jawab menggunakan Template WA-LJ-02 / WA-LJ-03 + cantumkan rekening resmi.'],
              ['Penjelasan kenapa tombol E-Sertifikat Final terkunci menunggu validasi & kurasi', 'WA CS AI (Mandiri)', 'Jawab tenang menggunakan Template WA-LJ-04 & kutip notifikasi resmi sistem.'],
              ['Cara cek QR Code & Portal Verifikasi Puspresnas', 'WA CS AI (Mandiri)', 'Jawab menggunakan Template WA-LJ-05 + tautan ' + OFFICIAL_PUSPRESNAS_URL + '.'],
              ['Revisi ejaan Nama Anak, Asal Sekolah, Kategori Jenjang, Mapel, atau NISN', 'WAJIB Eskalasi Admin Manusia', 'Kumpulkan data perbaikan (Template WA-LJ-08), teruskan ke Admin Pusat (' + waAdmin + ').'],
              ['Verifikasi mutasi bukti transfer Tiket Final Rp 99.000 / Puspresnas Rp 199.000 & aktivasi akun', 'WAJIB Eskalasi Admin Manusia', 'Konfirmasi bukti diterima, serahkan ke Admin Pusat untuk aktivasi AKTIF_LUNAS / penerbitan PDF bersih.'],
              ['Komplain kuota 2/2 habis karena gangguan teknis (mati lampu / server putus) tanpa nilai terekam', 'WAJIB Eskalasi Admin Manusia', 'Minta Nama, No WA, Mapel, & kronologi singkat lalu eskalasikan ke Admin untuk cek log & reset kuota.'],
              ['Konfirmasi jadwal persis rilis pengesahan juara apabila belum diumumkan di Saluran WA', 'WAJIB Eskalasi Admin Manusia', 'DILARANG menebak tanggal sendiri; arahkan pantau Saluran WA Resmi & eskalasikan jika mendesak untuk tenggat PPDB.'],
            ],
          },
        ],
      },
    ],
  };
}
