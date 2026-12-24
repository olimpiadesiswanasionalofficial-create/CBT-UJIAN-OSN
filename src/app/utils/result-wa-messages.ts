export type ResultFollowUpType =
  | 'SIMULASI_TO_PENYISIHAN'
  | 'PENYISIHAN_TO_FINAL'
  | 'OFFER_FINAL_TICKET';

export interface ResultWaRecord {
  idHasil: string;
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
  namaWali?: string;
  noWa?: string;
  nisn?: string;
  statusTiketFinal?: string;
  predikatJuara?: string;
  predikatJuaraAdmin?: string;
}

export interface StudentWaRecord {
  namaWali?: string;
  noWa?: string;
  nisn?: string;
  tokenAkses?: string;
  namaSekolah?: string;
  kota?: string;
  kategoriKelas?: string;
}

export interface ResultWaMessageOptions {
  formattedTimestamp: string;
  formattedDuration: string;
  finalTicketStatus: 'AKTIF_LUNAS' | 'TERKUNCI' | string;
  rekeningPembayaran?: string;
  konfirmasiFormUrl?: string;
  portalUrl?: string;
  waGroupUrl?: string;
  waChannelUrl?: string;
}

const DEFAULT_REKENING = 'BCA 555-512-4926 A/N ATMA';
const DEFAULT_FORM_URL = 'https://forms.gle/rtYc4vscQ2vfKfpAA';
const DEFAULT_WA_GROUP_URL = 'https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2';
const DEFAULT_WA_CHANNEL_URL = 'https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m';

export function normalizeWaPhone(rawPhone?: string | null): string {
  let digits = String(rawPhone || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  }
  return digits.length >= 8 ? digits : '';
}

export function resolveResultWaPhone(
  result: ResultWaRecord,
  student?: StudentWaRecord | null
): string {
  return normalizeWaPhone(student?.noWa || result.noWa || '');
}

export function buildWhatsAppSendUrl(phone: string, message: string): string {
  const normalized = normalizeWaPhone(phone);
  return `https://api.whatsapp.com/send?phone=${normalized}&text=${encodeURIComponent(message)}`;
}

function resolveCommonFields(
  result: ResultWaRecord,
  student: StudentWaRecord | null | undefined,
  options: ResultWaMessageOptions
) {
  const namaWali = String(student?.namaWali || result.namaWali || 'Bapak/Ibu').trim() || 'Bapak/Ibu';
  const namaAnak = String(result.namaAnak || '-').trim();
  const sekolah = String(result.namaSekolah || student?.namaSekolah || '-').trim();
  const kota = String(result.kota || student?.kota || '').trim();
  const sekolahLabel = kota && kota !== '-' ? `${sekolah} (${kota})` : sekolah;
  const kategori = String(result.kategoriKelas || student?.kategoriKelas || '-').trim();
  const nisn = String(result.nisn || student?.nisn || '').trim();
  const token = String(result.tokenAkses || student?.tokenAkses || '-').trim();
  const jenisUjian = String(result.jenisUjian || '-').trim();
  const mataPelajaran = String(result.mataPelajaran || '-').trim();
  const nilaiAkhir = Number(result.nilaiAkhir ?? 0);
  const isLolos = nilaiAkhir >= 70;
  const statusKelulusan = isLolos ? 'LOLOS' : 'BELUM LOLOS (Nilai < 70)';
  const predikat = String(result.predikatJuaraAdmin || result.predikatJuara || '').trim();
  const isLunas = String(options.finalTicketStatus || '').toUpperCase() === 'AKTIF_LUNAS';
  const tiketLabel = isLunas ? 'AKTIF / LUNAS' : 'TERKUNCI (Belum Aktivasi)';
  const rekening = String(options.rekeningPembayaran || DEFAULT_REKENING).trim();
  const formUrl = String(options.konfirmasiFormUrl || DEFAULT_FORM_URL).trim();
  const groupUrl = String(options.waGroupUrl || DEFAULT_WA_GROUP_URL).trim();
  const channelUrl = String(options.waChannelUrl || DEFAULT_WA_CHANNEL_URL).trim();
  const portalUrl = String(options.portalUrl || '').trim();

  return {
    namaWali,
    namaAnak,
    sekolahLabel,
    kategori,
    nisn,
    token,
    jenisUjian,
    mataPelajaran,
    nilaiAkhir,
    isLolos,
    statusKelulusan,
    predikat,
    isLunas,
    tiketLabel,
    rekening,
    formUrl,
    groupUrl,
    channelUrl,
    portalUrl,
  };
}

export function buildResultScoreConfirmationMessage(
  result: ResultWaRecord,
  student: StudentWaRecord | null | undefined,
  options: ResultWaMessageOptions
): string {
  const f = resolveCommonFields(result, student, options);
  const lines: string[] = [
    '*KONFIRMASI RESMI NILAI UJIAN OSN 2026*',
    '*(ATMA - Asesmen Talenta Muda Akademik)*',
    '',
    `Halo Bapak/Ibu *${f.namaWali}*,`,
    '',
    `Berikut rincian resmi hasil ujian ananda *${f.namaAnak}* yang telah tercatat di sistem Panitia Pusat OSN 2026:`,
    '',
    `• Nama Peserta: *${f.namaAnak}*`,
    ...(f.nisn && f.nisn !== '-' ? [`• NISN: ${f.nisn}`] : []),
    `• Asal Sekolah: ${f.sekolahLabel}`,
    `• Kategori: ${f.kategori}`,
    `• Token Akses: *${f.token}*`,
    `• Babak Ujian: *${f.jenisUjian}*`,
    `• Mata Pelajaran: *${f.mataPelajaran}*`,
    `• Waktu Ujian: ${options.formattedTimestamp}`,
    `• Jawaban: *${result.totalBenar} Benar* / ${result.totalSalah} Salah`,
    `• Durasi Pengerjaan: ${options.formattedDuration}`,
    `• *Nilai Akhir: ${f.nilaiAkhir} / 100*`,
    `• *Status: ${f.statusKelulusan}*`,
    ...(f.predikat ? [`• Predikat: *${f.predikat}*`] : []),
    `• Status Tiket Final: *${f.tiketLabel}*`,
    '',
    'Mohon konfirmasi dengan membalas pesan ini apabila data dan nilai tersebut sudah sesuai. Jika ada ketidaksesuaian, silakan sampaikan agar segera kami bantu periksa.',
    '',
    'Terima kasih atas partisipasinya.',
    '*Panitia Pusat OSN 2026 — LKP Prestasi Nusantara*',
  ];
  return lines.join('\n');
}

export function buildResultFollowUpMessage(
  result: ResultWaRecord,
  student: StudentWaRecord | null | undefined,
  type: ResultFollowUpType,
  options: ResultWaMessageOptions
): string {
  const f = resolveCommonFields(result, student, options);

  if (type === 'SIMULASI_TO_PENYISIHAN') {
    const lines: string[] = [
      '*FOLLOW UP: BERHASIL MENYELESAIKAN BABAK SIMULASI*',
      '*(Lanjut ke Babak Penyisihan OSN 2026)*',
      '',
      `Halo Bapak/Ibu *${f.namaWali}*,`,
      '',
      `Selamat! Ananda *${f.namaAnak}* (${f.sekolahLabel}) telah *berhasil menyelesaikan Babak Simulasi* dengan hasil:`,
      `• Kategori: ${f.kategori}`,
      `• Mata Pelajaran: *${f.mataPelajaran}*`,
      `• Nilai Simulasi: *${f.nilaiAkhir} / 100* (${result.totalBenar}B / ${result.totalSalah}S)`,
      `• Token Akses: *${f.token}*`,
      '',
      'Kini ananda sudah *bisa melanjutkan untuk mengerjakan Babak Penyisihan* menggunakan Token Akses yang sama (*' + f.token + '*).',
      '• Durasi pengerjaan: 20 menit (kuota 2x kesempatan).',
      ...(f.portalUrl ? [`• Link Portal CBT: ${f.portalUrl}`] : []),
      '',
      'Pastikan tetap terhubung di Grup & Saluran WhatsApp resmi peserta:',
      `• Grup WA: ${f.groupUrl}`,
      `• Saluran WA: ${f.channelUrl}`,
      '',
      'Semangat dan sukses untuk Babak Penyisihan!',
      '*Panitia Pusat OSN 2026 — LKP Prestasi Nusantara*',
    ];
    return lines.join('\n');
  }

  if (type === 'PENYISIHAN_TO_FINAL') {
    const lines: string[] = [
      '*FOLLOW UP: BERHASIL MENYELESAIKAN BABAK PENYISIHAN*',
      '*(Lanjut ke Babak Final OSN 2026)*',
      '',
      `Halo Bapak/Ibu *${f.namaWali}*,`,
      '',
      `Selamat! Ananda *${f.namaAnak}* (${f.sekolahLabel}) telah *berhasil menyelesaikan Babak Penyisihan* dengan hasil:`,
      `• Kategori: ${f.kategori}`,
      `• Mata Pelajaran: *${f.mataPelajaran}*`,
      `• Nilai Penyisihan: *${f.nilaiAkhir} / 100* (${result.totalBenar}B / ${result.totalSalah}S)`,
      `• Status: *${f.statusKelulusan}*`,
      `• Token Akses: *${f.token}*`,
      '',
    ];

    if (f.isLunas) {
      lines.push(
        'Status Tiket Babak Final ananda sudah *AKTIF / LUNAS*. Ananda sudah *bisa langsung lanjut mengerjakan Babak Final* serta mengunduh E-Sertifikat Resmi di Portal Siswa.',
        ...(f.portalUrl ? [`• Link Portal CBT: ${f.portalUrl}`] : [])
      );
    } else {
      lines.push(
        'Ananda kini *bisa melanjutkan ke Babak Final OSN 2026*. Untuk membuka akses Ujian Babak Final & unduh E-Sertifikat Resmi, silakan selesaikan aktivasi Tiket Babak Final (*IDR 99.000 / siswa / mapel*):',
        `• Rekening Resmi: *${f.rekening}*`,
        `• Konfirmasi Bukti Transfer: ${f.formUrl}`,
        ...(f.portalUrl ? [`• Link Portal CBT: ${f.portalUrl}`] : [])
      );
    }

    lines.push(
      '',
      'Jika ada pertanyaan atau butuh panduan menuju Babak Final, silakan balas pesan ini. Terima kasih.',
      '*Panitia Pusat OSN 2026 — LKP Prestasi Nusantara*'
    );
    return lines.join('\n');
  }

  // OFFER_FINAL_TICKET
  const lines: string[] = [
    '*PENAWARAN BANTUAN PENDAFTARAN TIKET BABAK FINAL OSN 2026*',
    '',
    `Halo Bapak/Ibu *${f.namaWali}*,`,
    '',
    `Kami dari Panitia Pusat OSN 2026 ingin *membantu proses pendaftaran & aktivasi Tiket Babak Final* untuk ananda:`,
    `• Nama Peserta: *${f.namaAnak}*`,
    ...(f.nisn && f.nisn !== '-' ? [`• NISN: ${f.nisn}`] : []),
    `• Asal Sekolah: ${f.sekolahLabel}`,
    `• Kategori: ${f.kategori}`,
    `• Mata Pelajaran: *${f.mataPelajaran}*`,
    `• Nilai Tercatat: *${f.nilaiAkhir} / 100* (${f.jenisUjian})`,
    `• Token Akses: *${f.token}*`,
    `• Status Tiket Saat Ini: *${f.tiketLabel}*`,
    '',
  ];

  if (f.isLunas) {
    lines.push(
      'Catatan: Tiket Babak Final untuk mapel ini sudah tercatat *AKTIF / LUNAS*. Apabila Bapak/Ibu ingin mendaftarkan *mapel tambahan* atau membutuhkan bantuan teknis akses Babak Final, silakan balas pesan ini.',
      ...(f.portalUrl ? [`• Link Portal CBT: ${f.portalUrl}`] : [])
    );
  } else {
    lines.push(
      'Dengan mengaktifkan Tiket Babak Final (*IDR 99.000 / siswa / mapel*), ananda akan mendapatkan:',
      '1. Akses resmi Ujian *Babak Final OSN 2026*',
      '2. Fitur unduh *E-Sertifikat Resmi* atas nama peserta',
      '3. *Bonus Eksklusif Peserta Closing* (OSN Playbook & Bank Soal Strategi Juara)',
      '',
      `• Rekening Resmi: *${f.rekening}*`,
      `• Form Konfirmasi Transfer: ${f.formUrl}`,
      '',
      'Ingin kami bantu proses pendaftarannya dari awal sampai tiket aktif? Cukup balas pesan ini dengan ketik *SAYA MAU DIBANTU* beserta *NISN ananda*, tim kami siap membantu sampai tuntas!'
    );
  }

  lines.push('', 'Terima kasih.', '*Panitia Pusat OSN 2026 — LKP Prestasi Nusantara*');
  return lines.join('\n');
}
