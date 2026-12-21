import type { ExamResult, Student } from '../services/cbt';
import {
  getFinalTicketStatusForSubject,
  getQuotaMapForStudent,
  parseStudentSubjects,
} from '../../server/subject-policy-utils';

export const TOTAL_SOAL_TAMPIL = 20;

export function formatWaktuDaftar(dateInput: unknown): string {
  if (!dateInput) return '-';
  let normalized: string | number | Date = dateInput as string | number | Date;
  if (typeof dateInput === 'string') {
    const trimmed = dateInput.trim();
    if (!trimmed || trimmed === '-') return '-';
    if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(trimmed)) {
      normalized = `${trimmed.replace(/\s+/, 'T')}Z`;
    } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(trimmed)) {
      normalized = `${trimmed}Z`;
    } else {
      normalized = trimmed;
    }
  }
  const date = new Date(normalized);
  if (isNaN(date.getTime())) return String(dateInput);
  return (
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })
      .format(date)
      .replace(/\./g, ':') + ' WIB'
  );
}

export interface EnrichedRekapExportRow extends ExamResult {
  nisn: string;
  namaWali: string;
  noWa: string;
  emailWali: string;
  statusTiketFinal: 'AKTIF_LUNAS' | 'TERKUNCI';
  predikatFinal: string;
  isLolos: boolean;
  statusLolosLabel: string;
  durasiDetik: number;
  durasiLabel: string;
  waktuUjianWib: string;
  labelBS: string;
  pelanggaranTabCount: number;
}

export interface ExportFilterMeta {
  segment?: string;
  mapel?: string;
  kategori?: string;
  keyword?: string;
  startDate?: string;
  endDate?: string;
  examStage?: string;
  totalAll?: number;
  batasKuotaDefault?: number;
  printedAt?: Date;
}

export function formatDurationCompact(sec: unknown): string {
  const safe = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}m ${s}d`;
}

export function parseSortableExportTimeMs(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const str = String(raw || '').trim();
  if (!str || str === '-') return 0;
  let normalized = str;
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(str)) {
    normalized = `${str.replace(/\s+/, 'T')}Z`;
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(str)) {
    normalized = `${str}Z`;
  }
  const ms = new Date(normalized).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function normalizePhoneDigits(raw: unknown): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62') && digits.length >= 9) return '0' + digits.slice(2);
  if (digits.startsWith('8')) return '0' + digits;
  return digits;
}

function findMatchingStudent(
  result: ExamResult,
  byToken: ReadonlyMap<string, Student>,
  byNamePhone: ReadonlyMap<string, Student>,
  byName: ReadonlyMap<string, Student>
): Student | undefined {
  const tok = String(result.tokenAkses || '').trim().toUpperCase();
  if (tok && tok !== '-' && byToken.has(tok)) {
    return byToken.get(tok);
  }
  const nameKey = String(result.namaAnak || '').trim().toUpperCase();
  const phoneKey = normalizePhoneDigits(result.noWa);
  if (nameKey && phoneKey) {
    const found = byNamePhone.get(`${nameKey}::${phoneKey}`);
    if (found) return found;
  }
  if (nameKey && byName.has(nameKey)) {
    return byName.get(nameKey);
  }
  return undefined;
}

function buildStudentLookups(students: readonly Student[]) {
  const byToken = new Map<string, Student>();
  const byNamePhone = new Map<string, Student>();
  const byName = new Map<string, Student>();
  const nameCounts = new Map<string, number>();

  for (const s of students) {
    const tok = String(s.tokenAkses || '').trim().toUpperCase();
    if (tok && tok !== '-') byToken.set(tok, s);
    const nameKey = String(s.namaAnak || '').trim().toUpperCase();
    const phoneKey = normalizePhoneDigits(s.noWa);
    if (nameKey && phoneKey) byNamePhone.set(`${nameKey}::${phoneKey}`, s);
    if (nameKey) {
      nameCounts.set(nameKey, (nameCounts.get(nameKey) || 0) + 1);
      if ((nameCounts.get(nameKey) || 0) === 1) {
        byName.set(nameKey, s);
      } else {
        byName.delete(nameKey);
      }
    }
  }
  return { byToken, byNamePhone, byName };
}

export function normalizeExamScoreFields(r: Pick<ExamResult, 'totalBenar' | 'totalSalah' | 'nilaiAkhir'>) {
  const rawBenar = Number(r.totalBenar);
  const rawSalah = Number(r.totalSalah);
  const rawNilai = Number(r.nilaiAkhir);

  const hasValidBenar = Number.isFinite(rawBenar) && rawBenar >= 0 && rawBenar <= TOTAL_SOAL_TAMPIL;
  const hasValidSalah = Number.isFinite(rawSalah) && rawSalah >= 0 && rawSalah <= TOTAL_SOAL_TAMPIL;
  const hasValidNilai = Number.isFinite(rawNilai) && rawNilai >= 0 && rawNilai <= 100;

  if (hasValidBenar && hasValidSalah && rawBenar + rawSalah <= TOTAL_SOAL_TAMPIL && hasValidNilai) {
    const totalBenar = Math.round(rawBenar);
    const totalSalah = Math.round(rawSalah);
    const nilaiAkhir = Math.round(rawNilai);
    return { totalBenar, totalSalah, nilaiAkhir, labelBS: `${totalBenar}B / ${totalSalah}S` };
  }

  const totalBenar = hasValidBenar ? Math.round(rawBenar) : 0;
  const totalSalah = TOTAL_SOAL_TAMPIL - totalBenar;
  const nilaiAkhir = Math.round((totalBenar / TOTAL_SOAL_TAMPIL) * 100);
  return { totalBenar, totalSalah, nilaiAkhir, labelBS: `${totalBenar}B / ${totalSalah}S` };
}

export function buildEnrichedRekapExportRows(
  results: readonly ExamResult[],
  students: readonly Student[]
): EnrichedRekapExportRow[] {
  const { byToken, byNamePhone, byName } = buildStudentLookups(students);

  const enriched = results.map((r): EnrichedRekapExportRow => {
    const stu = findMatchingStudent(r, byToken, byNamePhone, byName);
    const norm = normalizeExamScoreFields(r);
    const durasiDetik = Math.max(0, Math.round(Number(r.waktuDetik) || 0));
    const pelanggaranTabCount = Math.max(0, Math.round(Number(r.pelanggaranTab) || 0));
    const ticketStatus: 'AKTIF_LUNAS' | 'TERKUNCI' = stu
      ? getFinalTicketStatusForSubject(stu, r.mataPelajaran)
      : r.statusTiketFinal === 'AKTIF_LUNAS'
        ? 'AKTIF_LUNAS'
        : 'TERKUNCI';
    const predikatFinal = String(
      r.predikatJuaraAdmin || r.predikatJuara || stu?.predikatJuaraAdmin || stu?.predikatJuara || ''
    ).trim();
    const isLolos = norm.nilaiAkhir >= 70;
    const statusLolosLabel = isLolos ? 'LOLOS' : 'GAGAL LOLOS';
    const tokenAkses = String(stu?.tokenAkses || r.tokenAkses || '-').trim() || '-';
    const namaAnak = String(stu?.namaAnak || r.namaAnak || '-').trim();
    const namaSekolah = String(stu?.namaSekolah || r.namaSekolah || '-').trim();
    const kota = String(stu?.kota || r.kota || 'INDONESIA').trim() || 'INDONESIA';
    const kategoriKelas = String(r.kategoriKelas || stu?.kategoriKelas || '-').trim();
    const nisn = String(stu?.nisn || r.nisn || '-').trim() || '-';
    const namaWali = String(stu?.namaWali || r.namaWali || '-').trim() || '-';
    const noWa = String(stu?.noWa || r.noWa || '-').trim() || '-';
    const emailWali = String(stu?.emailWali || '-').trim() || '-';

    return {
      ...r,
      tokenAkses,
      namaAnak,
      namaSekolah,
      kota,
      kategoriKelas,
      nisn,
      namaWali,
      noWa,
      emailWali,
      totalBenar: norm.totalBenar,
      totalSalah: norm.totalSalah,
      nilaiAkhir: norm.nilaiAkhir,
      labelBS: norm.labelBS,
      waktuDetik: durasiDetik,
      durasiDetik,
      durasiLabel: formatDurationCompact(durasiDetik),
      pelanggaranTab: pelanggaranTabCount,
      pelanggaranTabCount,
      waktuUjianWib: formatWaktuDaftar(r.timestamp),
      statusTiketFinal: ticketStatus,
      predikatFinal,
      isLolos,
      statusLolosLabel,
    };
  });

  // Deterministic ranking: highest score first, fastest time as tie-breaker, then latest timestamp
  return enriched.sort((a, b) => {
    if (b.nilaiAkhir !== a.nilaiAkhir) return b.nilaiAkhir - a.nilaiAkhir;
    if (a.durasiDetik !== b.durasiDetik) return a.durasiDetik - b.durasiDetik;
    return parseSortableExportTimeMs(b.timestamp) - parseSortableExportTimeMs(a.timestamp);
  });
}

export function buildFilterSummaryText(meta: ExportFilterMeta): string {
  const parts: string[] = [];
  if (meta.segment && meta.segment !== 'ALL') parts.push(`Babak: ${meta.segment}`);
  if (meta.examStage && meta.examStage !== 'ALL') parts.push(`Tahap: ${meta.examStage}`);
  if (meta.mapel && meta.mapel !== 'ALL') parts.push(`Mapel: ${meta.mapel}`);
  if (meta.kategori && meta.kategori !== 'ALL') parts.push(`Kategori: ${meta.kategori}`);
  if (meta.startDate || meta.endDate) {
    parts.push(`Periode: ${meta.startDate || 'Awal'} s/d ${meta.endDate || 'Sekarang'}`);
  }
  if (meta.keyword && meta.keyword.trim()) parts.push(`Cari: "${meta.keyword.trim()}"`);
  return parts.length > 0 ? parts.join(' | ') : 'Seluruh Data (Tanpa Filter)';
}

export function buildRekapExcelExportData(
  rows: readonly EnrichedRekapExportRow[],
  meta: ExportFilterMeta = {}
): { aoa: (string | number)[][]; colWidths: { wch: number }[] } {
  const printedStr = formatWaktuDaftar((meta.printedAt || new Date()).toISOString());
  const lolosCount = rows.filter((r) => r.isLolos).length;
  const failCount = rows.length - lolosCount;
  const avg = rows.length
    ? Number((rows.reduce((sum, r) => sum + r.nilaiAkhir, 0) / rows.length).toFixed(1))
    : 0;
  const totalInfo =
    typeof meta.totalAll === 'number' && meta.totalAll !== rows.length
      ? `${rows.length} (dari ${meta.totalAll} total)`
      : String(rows.length);

  const aoa: (string | number)[][] = [
    ['LEMBAGA KURSUS DAN PELATIHAN (LKP) PRESTASI NUSANTARA'],
    ['LAPORAN RESMI REKAPITULASI NILAI OLIMPIADE SISWA NASIONAL (OSN) 2026'],
    [
      'Total Data Export:',
      totalInfo,
      'Lolos / Gagal:',
      `${lolosCount} Lolos / ${failCount} Belum Lolos`,
      'Rata-Rata:',
      avg,
      'Tanggal Cetak:',
      printedStr,
    ],
    ['Filter Aktif:', buildFilterSummaryText(meta)],
    [],
    [
      'Peringkat',
      'ID Hasil',
      'Token Akses',
      'Tgl & Jam Ujian (WIB)',
      'Nama Peserta',
      'NISN',
      'Nama Wali / Ortu',
      'No. WhatsApp',
      'Asal Sekolah',
      'Kota / Kabupaten',
      'Kategori Kelas',
      'Babak Ujian',
      'Mata Pelajaran',
      'Jumlah Benar',
      'Jumlah Salah',
      'Ringkasan B/S',
      'Durasi (Detik)',
      'Waktu Pengerjaan',
      'Pelanggaran Tab',
      'Nilai Akhir',
      'Status Kelulusan',
      'Predikat Juara',
      'Status Tiket Final',
    ],
  ];

  rows.forEach((r, idx) => {
    aoa.push([
      idx + 1,
      String(r.idHasil || '-'),
      String(r.tokenAkses || '-'),
      r.waktuUjianWib,
      r.namaAnak || '-',
      String(r.nisn || '-'),
      r.namaWali || '-',
      String(r.noWa || '-'),
      r.namaSekolah || '-',
      r.kota || 'INDONESIA',
      r.kategoriKelas || '-',
      r.jenisUjian || '-',
      r.mataPelajaran || '-',
      r.totalBenar,
      r.totalSalah,
      r.labelBS,
      r.durasiDetik,
      r.durasiLabel,
      r.pelanggaranTabCount,
      r.nilaiAkhir,
      r.statusLolosLabel,
      r.predikatFinal || '-',
      r.statusTiketFinal === 'AKTIF_LUNAS' ? 'AKTIF / LUNAS' : 'TERKUNCI',
    ]);
  });

  const colWidths = [
    { wch: 10 }, // Peringkat
    { wch: 18 }, // ID Hasil
    { wch: 14 }, // Token
    { wch: 24 }, // Tgl Ujian WIB
    { wch: 28 }, // Nama Peserta
    { wch: 15 }, // NISN
    { wch: 24 }, // Nama Wali
    { wch: 17 }, // No WA
    { wch: 26 }, // Asal Sekolah
    { wch: 18 }, // Kota
    { wch: 22 }, // Kategori
    { wch: 18 }, // Babak
    { wch: 18 }, // Mapel
    { wch: 13 }, // Benar
    { wch: 13 }, // Salah
    { wch: 14 }, // B/S
    { wch: 14 }, // Durasi (Detik)
    { wch: 16 }, // Waktu Pengerjaan
    { wch: 16 }, // Pelanggaran Tab
    { wch: 12 }, // Nilai Akhir
    { wch: 16 }, // Status Lolos
    { wch: 16 }, // Predikat Juara
    { wch: 16 }, // Status Tiket Final
  ];

  return { aoa, colWidths };
}

function summarizeStudentResults(student: Student, results: readonly ExamResult[]) {
  const sTok = String(student.tokenAkses || '').trim().toUpperCase();
  const sName = String(student.namaAnak || '').trim().toUpperCase();
  const sPhone = normalizePhoneDigits(student.noWa);

  const matched = results.filter((r) => {
    const rTok = String(r.tokenAkses || '').trim().toUpperCase();
    if (sTok && sTok !== '-' && rTok && rTok !== '-' && sTok === rTok) return true;
    const rName = String(r.namaAnak || '').trim().toUpperCase();
    const rPhone = normalizePhoneDigits(r.noWa);
    return Boolean(sName && sPhone && rName === sName && rPhone === sPhone);
  });

  if (matched.length === 0) {
    return {
      completedStages: '-',
      scoreSummary: '-',
      bestScore: '' as string | number,
    };
  }

  const stageSet = new Set<string>();
  const scoreParts: string[] = [];
  let best = -1;

  for (const r of matched) {
    if (r.jenisUjian) stageSet.add(r.jenisUjian);
    const norm = normalizeExamScoreFields(r);
    if (norm.nilaiAkhir > best) best = norm.nilaiAkhir;
    scoreParts.push(`${r.jenisUjian} - ${r.mataPelajaran}: ${norm.nilaiAkhir} (${norm.labelBS})`);
  }

  return {
    completedStages: Array.from(stageSet).join(', ') || '-',
    scoreSummary: scoreParts.join(' | '),
    bestScore: best >= 0 ? best : '',
  };
}

function formatSumberDaftarLabel(src?: string): string {
  if (src === 'MANUAL') return 'Manual Admin/Bot';
  if (src === 'OTOMATIS') return 'Otomatis Bot';
  if (src === 'KONTAK_TERSIMPAN') return 'Kontak Tersimpan';
  return 'Portal CBT';
}

export function buildStudentsExcelExportData(
  students: readonly Student[],
  results: readonly ExamResult[],
  meta: ExportFilterMeta = {}
): { aoa: (string | number)[][]; colWidths: { wch: number }[] } {
  const printedStr = formatWaktuDaftar((meta.printedAt || new Date()).toISOString());
  const defaultLimit = Math.max(1, Number(meta.batasKuotaDefault) || 2);
  const lunasCount = students.filter((s) => s.statusTiketFinal === 'AKTIF_LUNAS').length;
  const terkunciCount = students.length - lunasCount;
  const totalInfo =
    typeof meta.totalAll === 'number' && meta.totalAll !== students.length
      ? `${students.length} (dari ${meta.totalAll} total)`
      : String(students.length);

  const aoa: (string | number)[][] = [
    ['LEMBAGA KURSUS DAN PELATIHAN (LKP) PRESTASI NUSANTARA'],
    ['PANITIA PUSAT OLIMPIADE SISWA NASIONAL (OSN) 2026'],
    ['DATABASE RESMI PESERTA OLIMPIADE SISWA NASIONAL'],
    [
      'Total Peserta Export:',
      totalInfo,
      'Tiket Final:',
      `${lunasCount} Lunas / ${terkunciCount} Terkunci`,
      'Tanggal Export:',
      printedStr,
    ],
    ['Filter Aktif:', buildFilterSummaryText(meta)],
    [],
    [
      'No',
      'ID Siswa',
      'Tgl & Jam Daftar (WIB)',
      'Nama Peserta',
      'NISN',
      'Nama Wali / Ortu',
      'No. WhatsApp',
      'Email Wali',
      'Asal Sekolah',
      'Alamat Lengkap',
      'Kota / Kabupaten',
      'Kategori Jenjang',
      'Pilihan Mapel Terdaftar',
      'Sumber Daftar',
      'Token Akses',
      'Kuota Global',
      'Rincian Kuota Per Mapel',
      'Status Tiket Final',
      'Tiket Final Per Mapel',
      'Babak Ujian Selesai',
      'Ringkasan Nilai Ujian',
      'Nilai Tertinggi',
      'Predikat Juara',
    ],
  ];

  students.forEach((s, idx) => {
    const limit = Math.max(1, Number(s.batasKuota) || defaultLimit);
    const subjects = parseStudentSubjects(s.pilihanMapel);
    const quotaMap = getQuotaMapForStudent(s);
    const quotaDetail = Object.entries(quotaMap)
      .map(([mapel, used]) => `${mapel}: ${used}/${limit}x`)
      .join(' | ');
    const ticketDetail = subjects
      .map(
        (mp) =>
          `${mp}: ${getFinalTicketStatusForSubject(s, mp) === 'AKTIF_LUNAS' ? 'LUNAS' : 'TERKUNCI'}`
      )
      .join(' | ');
    const summary = summarizeStudentResults(s, results);

    aoa.push([
      idx + 1,
      String(s.idSiswa || '-'),
      formatWaktuDaftar(s.timestampDaftar || s.registeredAt || s.waktuDaftar),
      s.namaAnak || '-',
      String(s.nisn || '-'),
      s.namaWali || '-',
      String(s.noWa || '-'),
      String(s.emailWali || '-'),
      s.namaSekolah || '-',
      s.alamat || '-',
      s.kota || 'INDONESIA',
      s.kategoriKelas || '-',
      s.pilihanMapel || '-',
      formatSumberDaftarLabel(s.sumberDaftar),
      String(s.tokenAkses || '-'),
      `${Number(s.kuotaTerpakai) || 0} / ${limit}`,
      quotaDetail || `${Number(s.kuotaTerpakai) || 0} / ${limit}`,
      s.statusTiketFinal === 'AKTIF_LUNAS' ? 'AKTIF / LUNAS' : 'TERKUNCI',
      ticketDetail || (s.statusTiketFinal === 'AKTIF_LUNAS' ? 'LUNAS' : 'TERKUNCI'),
      summary.completedStages,
      summary.scoreSummary,
      summary.bestScore,
      String(s.predikatJuaraAdmin || s.predikatJuara || '-'),
    ]);
  });

  const colWidths = [
    { wch: 6 },  // No
    { wch: 18 }, // ID Siswa
    { wch: 24 }, // Tgl Daftar WIB
    { wch: 26 }, // Nama Peserta
    { wch: 15 }, // NISN
    { wch: 24 }, // Nama Wali
    { wch: 17 }, // No WA
    { wch: 26 }, // Email Wali
    { wch: 26 }, // Asal Sekolah
    { wch: 32 }, // Alamat Lengkap
    { wch: 18 }, // Kota
    { wch: 22 }, // Kategori
    { wch: 24 }, // Pilihan Mapel
    { wch: 16 }, // Sumber Daftar
    { wch: 14 }, // Token
    { wch: 13 }, // Kuota Global
    { wch: 28 }, // Kuota Per Mapel
    { wch: 16 }, // Status Tiket Final
    { wch: 28 }, // Tiket Final Per Mapel
    { wch: 22 }, // Babak Selesai
    { wch: 36 }, // Ringkasan Nilai
    { wch: 14 }, // Nilai Tertinggi
    { wch: 16 }, // Predikat Juara
  ];

  return { aoa, colWidths };
}

export function buildRekapPdfTableData(rows: readonly EnrichedRekapExportRow[]): string[][] {
  return rows.map((r, idx) => {
    const rank = idx + 1;
    const idLines = [r.tokenAkses, r.waktuUjianWib];
    if (r.idHasil) idLines.push(r.idHasil);

    const studentLines = [r.namaAnak.toUpperCase()];
    if (r.nisn && r.nisn !== '-') studentLines.push(`NISN: ${r.nisn}`);
    if (r.namaWali && r.namaWali !== '-') studentLines.push(`Wali: ${r.namaWali}`);
    if (r.noWa && r.noWa !== '-') studentLines.push(`WA: ${r.noWa}`);

    const scoreLines = [String(r.nilaiAkhir), r.statusLolosLabel];
    if (r.predikatFinal) scoreLines.push(r.predikatFinal);

    const durasiLines = [r.durasiLabel];
    if (r.pelanggaranTabCount > 0) durasiLines.push(`Tab: ${r.pelanggaranTabCount}x`);

    return [
      String(rank),
      idLines.join('\n'),
      studentLines.join('\n'),
      `${r.namaSekolah}\n(${r.kota || 'INDONESIA'})`,
      r.kategoriKelas,
      `${r.jenisUjian}\n${r.mataPelajaran}`,
      durasiLines.join('\n'),
      r.labelBS,
      scoreLines.join('\n'),
      r.statusTiketFinal === 'AKTIF_LUNAS' ? 'LUNAS' : 'KUNCI',
    ];
  });
}

export function buildStudentsPdfTableData(
  students: readonly Student[],
  results: readonly ExamResult[],
  defaultLimit = 2
): string[][] {
  return students.map((s, idx) => {
    const limit = Math.max(1, Number(s.batasKuota) || defaultLimit);
    const tglStr = formatWaktuDaftar(s.timestampDaftar || s.registeredAt || s.waktuDaftar);
    const idAndDate = `${tglStr}\nID: ${s.idSiswa || '-'}\nSumber: ${formatSumberDaftarLabel(s.sumberDaftar)}`;

    const nameLines = [s.namaAnak?.toUpperCase() || '-'];
    if (s.nisn) nameLines.push(`NISN: ${s.nisn}`);
    if (s.predikatJuaraAdmin || s.predikatJuara) {
      nameLines.push(`Predikat: ${s.predikatJuaraAdmin || s.predikatJuara}`);
    }

    const waliLines = [s.namaWali || '-', `WA: ${s.noWa || '-'}`];
    if (s.emailWali) waliLines.push(s.emailWali);

    const quotaMap = getQuotaMapForStudent(s);
    const quotaText = Object.entries(quotaMap)
      .map(([mp, used]) => `${mp}: ${used}/${limit}x`)
      .join('\n');
    const summary = summarizeStudentResults(s, results);
    const tokenLines = [`Token: ${s.tokenAkses || '-'}`];
    if (quotaText) tokenLines.push(quotaText);
    if (summary.completedStages !== '-') tokenLines.push(`Selesai: ${summary.completedStages}`);

    const subjects = parseStudentSubjects(s.pilihanMapel);
    const ticketLines = [s.statusTiketFinal === 'AKTIF_LUNAS' ? 'LUNAS' : 'TERKUNCI'];
    if (subjects.length > 1) {
      for (const mp of subjects) {
        ticketLines.push(
          `${mp}: ${getFinalTicketStatusForSubject(s, mp) === 'AKTIF_LUNAS' ? 'LUNAS' : 'KUNCI'}`
        );
      }
    }

    return [
      String(idx + 1),
      idAndDate,
      nameLines.join('\n'),
      waliLines.join('\n'),
      `${s.namaSekolah || '-'}\n(${s.kota || 'INDONESIA'})`,
      s.alamat || '-',
      `${s.kategoriKelas || '-'}\n${s.pilihanMapel || '-'}`,
      tokenLines.join('\n'),
      ticketLines.join('\n'),
    ];
  });
}
