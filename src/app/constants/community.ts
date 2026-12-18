export const OFFICIAL_WA_GROUP_URL = 'https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2';
export const OFFICIAL_WA_CHANNEL_URL = 'https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m';
export const OFFICIAL_WA_CHANNEL_INVITE_TEXT =
  'Ikuti saluran OLIMPIADE SISWA NASIONAL - OSN di WhatsApp: https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m';

export const MANDATORY_WA_NOTICE_TEXT =
  'WAJIB BAGI SELURUH PESERTA TERDAFTAR: Semua peserta yang sudah terdaftar WAJIB bergabung ke Grup WhatsApp dan mengikuti Saluran (Channel) WhatsApp Resmi OLIMPIADE SISWA NASIONAL - OSN untuk memperoleh informasi jadwal ujian, pengumuman resmi, teknis babak final, dan distribusi E-Sertifikat.';

export interface ClosingBonusCatalogItem {
  id: string;
  title: string;
  badge: string;
  description: string;
}

export const CLOSING_BONUS_CATALOG: ClosingBonusCatalogItem[] = [
  {
    id: 'osn-playbook-1m',
    title: 'BONUS OSN Playbook 1 Million Special Free',
    badge: 'EKSKLUSIF CLOSING #1',
    description: 'Panduan strategi belajar intensif & mindset juara Olimpiade Siswa Nasional bernilai Rp 1.000.000 gratis khusus peserta yang sudah closing.'
  },
  {
    id: 'bank-soal-strategi-juara',
    title: 'BONUS Bank Soal Strategi Juara Olimpiade',
    badge: 'EKSKLUSIF CLOSING #2',
    description: 'Koleksi bank soal latihan pilihan + strategi bedah soal tingkat nasional untuk persiapan Babak Final.'
  }
];

export interface PuspresnasDocCatalogItem {
  docType: 'surat_keterangan' | 'laporan_analisis';
  badge: string;
  pageCountLabel: string;
  title: string;
  subtitle: string;
  fungsi: string;
  benefits: string[];
}

export const PUSPRESNAS_DOCS_CLOSING_META = {
  title: 'Dokumen Puspresnas Eksklusif (Mode Preview — Peserta Closing)',
  priceIdr: 199000,
  priceLabel: 'Rp 199.000',
  priceUnit: 'per siswa per mapel',
  priceFullLabel: 'Rp 199.000 / siswa / mapel',
  packages: [
    'Paket Lengkap Dokumen Puspresnas (Surat Keterangan + Laporan Analisis) - Per Siswa Per Mapel',
    'Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa (Per Siswa Per Mapel)',
    'Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa (Per Siswa Per Mapel)',
  ],
  documents: [
    {
      docType: 'surat_keterangan' as const,
      badge: 'DOKUMEN #1 • PREVIEW LAYAR',
      pageCountLabel: '2 Halaman',
      title: 'Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa',
      subtitle: 'Dokumen verifikasi dan rekomendasi resmi kurasi Puspresnas yang terisi otomatis data peserta.',
      fungsi:
        'Berfungsi sebagai dokumen legalitas keikutsertaan, verifikasi identitas prestasi siswa (NISN, sekolah, bidang lomba, skor, dan nomor seri piagam), serta surat rekomendasi kurasi portofolio ke sistem Pusat Prestasi Nasional (Puspresnas).',
      benefits: [
        'Memperkuat kelengkapan berkas PPDB / SPMB Jalur Prestasi di sekolah jenjang berikutnya.',
        'Memudahkan verifikasi kurasi prestasi nasional (SIMT / Puspresnas) dan pengajuan beasiswa prestasi.',
        'Menjadi bukti portofolio resmi tervalidasi yang meningkatkan kredibilitas rekam jejak akademik siswa.',
      ],
    },
    {
      docType: 'laporan_analisis' as const,
      badge: 'DOKUMEN #2 • PREVIEW LAYAR',
      pageCountLabel: '5 Halaman',
      title: 'Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa',
      subtitle: 'Laporan psikometri & transkrip pemetaan capaian 5 bidang studi berdasarkan hasil ujian CBT.',
      fungsi:
        'Berfungsi sebagai laporan diagnostik akademik terukur yang memetakan jumlah jawaban benar/salah, skor akhir, durasi pengerjaan (latensi), tingkat presisi, serta klasifikasi kompetensi siswa per bidang mata pelajaran.',
      benefits: [
        'Membantu orang tua dan guru pembimbing mengenali keunggulan potensi serta topik yang perlu diperkuat.',
        'Menyediakan evaluasi berbasis data CBT untuk merancang strategi belajar menuju kompetisi tingkat lanjut.',
        'Menjadi transkrip capaian akademik pendukung portofolio belajar siswa secara objektif dan sistematis.',
      ],
    },
  ] as PuspresnasDocCatalogItem[],
} as const;

export const PRIVACY_POLICY_META = {
  title: 'Kebijakan Privasi & Perlindungan Data Peserta (UU PDP)',
  pdfUrl: '/api/privacy-policy.pdf',
  fileName: 'Kebijakan_Privasi_Perlindungan_Data_Peserta_UU_PDP.pdf',
  pageImages: [
    '/assets/privacy/uu-pdp-page-1.png',
    '/assets/privacy/uu-pdp-page-2.png',
    '/assets/privacy/uu-pdp-page-3.png',
  ],
} as const;
