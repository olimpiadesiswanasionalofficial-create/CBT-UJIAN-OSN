import crypto from 'node:crypto';

export function normalizeIndonesianPhone(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62') && digits.length >= 9) {
    return '0' + digits.slice(2);
  }
  if (digits.startsWith('8')) {
    return '0' + digits;
  }
  return digits;
}

export function findStudentByNameAndPhone<T extends { namaAnak: string; noWa: string }>(
  students: readonly T[],
  nama: string,
  noWa: string
): T | undefined {
  const namaClean = String(nama || '').trim().toLowerCase();
  const phoneClean = normalizeIndonesianPhone(noWa);
  if (!namaClean || !phoneClean) return undefined;

  return students.find(
    (s) =>
      String(s.namaAnak || '').trim().toLowerCase() === namaClean &&
      normalizeIndonesianPhone(s.noWa) === phoneClean
  );
}

/**
 * Generates an interleaved boolean array of length `targetCount` where
 * `true` represents a failing ("gagal lolos") record and exact `Math.round(targetCount * 0.3)`
 * items (30%) are marked `true`.
 */
export function buildFictitiousOutcomePlan(targetCount: number): boolean[] {
  const count = Math.max(0, Math.floor(targetCount));
  const plan = new Array<boolean>(count).fill(false);
  if (count === 0) return plan;

  const failCount = Math.round(count * 0.3);
  let placed = 0;
  for (let i = 0; i < count; i++) {
    const expectedPlaced = Math.floor(((i + 1) * failCount) / count);
    if (expectedPlaced > placed) {
      plan[i] = true;
      placed++;
    }
  }
  return plan;
}

export interface FictitiousStudentLike {
  idSiswa: string;
  timestampDaftar: string;
  registeredAt: string;
  waktuDaftar: string;
  emailWali: string;
  namaWali: string;
  noWa: string;
  namaAnak: string;
  namaSekolah: string;
  alamat: string;
  kota: string;
  kategoriKelas: string;
  pilihanMapel: string;
  tokenAkses: string;
  kuotaTerpakai: number;
  batasKuota: number;
  kuotaPerMapel: Record<string, number>;
  statusTiketFinal: 'AKTIF_LUNAS' | 'TERKUNCI';
  tiketFinalPerMapel: Record<string, 'AKTIF_LUNAS' | 'TERKUNCI'>;
  rowIndex?: number;
  isFictitious?: boolean;
}

export interface FictitiousResultLike {
  idHasil: string;
  rowIndex: number;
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
  pelanggaranTab: number;
  namaWali?: string;
  noWa?: string;
  statusTiketFinal?: 'AKTIF_LUNAS' | 'TERKUNCI';
  isFictitious?: boolean;
}

export function isFictitiousStudentRecord(student: { idSiswa?: string; isFictitious?: boolean } | null | undefined): boolean {
  if (!student) return false;
  if (student.isFictitious === true) return true;
  const cleanId = String(student.idSiswa || '').trim().toUpperCase();
  return cleanId.startsWith('SISWA-');
}

export function isFictitiousResultRecord(
  result: { tokenAkses?: string; isFictitious?: boolean } | null | undefined,
  fictitiousTokens: ReadonlySet<string>
): boolean {
  if (!result) return false;
  if (result.isFictitious === true) return true;
  const cleanToken = String(result.tokenAkses || '').trim().toUpperCase();
  return Boolean(cleanToken && fictitiousTokens.has(cleanToken));
}

export function removeFictitiousRecordsOnly<
  S extends { idSiswa?: string; tokenAkses?: string; isFictitious?: boolean },
  R extends { tokenAkses?: string; rowIndex?: number; isFictitious?: boolean }
>(students: readonly S[], results: readonly R[]) {
  const fictitiousTokens = new Set<string>();
  const keptStudents: S[] = [];
  let deletedStudentsCount = 0;

  for (const s of students) {
    if (isFictitiousStudentRecord(s)) {
      deletedStudentsCount++;
      const tok = String(s.tokenAkses || '').trim().toUpperCase();
      if (tok) fictitiousTokens.add(tok);
    } else {
      keptStudents.push(s);
    }
  }

  const keptResults: R[] = [];
  let deletedResultsCount = 0;
  for (const r of results) {
    if (isFictitiousResultRecord(r, fictitiousTokens)) {
      deletedResultsCount++;
    } else {
      keptResults.push(r);
    }
  }

  return {
    students: keptStudents,
    results: keptResults,
    deletedStudentsCount,
    deletedResultsCount,
  };
}

const FIRST_NAMES_MALE = [
  'Ahmad', 'Muhammad', 'Rizky', 'Dimas', 'Fajar', 'Bayu', 'Raditya', 'Arya', 'Kevin', 'Rafi',
  'Zaki', 'Aditya', 'Danu', 'Ilham', 'Bagas', 'Rian', 'Fikri', 'Galih', 'Satria', 'Rangga',
  'Farhan', 'Alif', 'Iqbal', 'Hafiz', 'Gilang', 'Aldi', 'Reza', 'Tegar', 'Naufal', 'Yusuf',
  'Arkan', 'Bima', 'Cakra', 'Daffa', 'Elang', 'Fathan', 'Gibran', 'Haikal', 'Irfan', 'Jovan',
  'Kaisar', 'Luthfi', 'Maulana', 'Nabil', 'Omar', 'Prabu', 'Qori', 'Rasyid', 'Sulthan', 'Thoriq',
  'Umar', 'Vino', 'Wildan', 'Xavier', 'Yoga', 'Zidan'
];

const FIRST_NAMES_FEMALE = [
  'Siti', 'Aisyah', 'Dinda', 'Putri', 'Anisa', 'Zahra', 'Nabila', 'Salma', 'Amanda', 'Syifa',
  'Tiara', 'Dewi', 'Kirana', 'Tasya', 'Kayla', 'Fitri', 'Laila', 'Safira', 'Nadine', 'Clarissa',
  'Cantika', 'Aurelia', 'Naura', 'Alyssa', 'Khairunnisa', 'Rania', 'Talitha', 'Sabrina', 'Fasya', 'Zalfa',
  'Adelia', 'Bilqis', 'Cinta', 'Delia', 'Erika', 'Fathia', 'Ghina', 'Hana', 'Inayah', 'Jihan',
  'Keisha', 'Latifa', 'Maheswari', 'Nayla', 'Olivia', 'Priska', 'Qonita', 'Raisa', 'Salsabila', 'Tania',
  'Ulfa', 'Vania', 'Wulan', 'Yasmine', 'Zaskia', 'Aziza'
];

const MIDDLE_NAMES_MALE = [
  'Adi', 'Agung', 'Akbar', 'Alvaro', 'Andika', 'Anugrah', 'Ardiansyah', 'Arief', 'Aska', 'Azhar',
  'Bagus', 'Bintang', 'Budi', 'Cahyo', 'Damar', 'Darmawan', 'Dharma', 'Dwi', 'Eka', 'Fadillah',
  'Faisal', 'Farid', 'Fauzi', 'Firman', 'Ganesha', 'Hadi', 'Haris', 'Hasan', 'Hendra', 'Imam',
  'Indra', 'Kamil', 'Kurnia', 'Malik', 'Panji', 'Putra', 'Raka', 'Rayhan', 'Surya', 'Tri'
];

const MIDDLE_NAMES_FEMALE = [
  'Adinda', 'Agustina', 'Amalia', 'Anggraini', 'Aprilia', 'Arum', 'Aulia', 'Ayu', 'Azalea', 'Cahya',
  'Citra', 'Damayanti', 'Dian', 'Dwi', 'Eka', 'Farah', 'Fatimah', 'Fauziah', 'Gita', 'Hasna',
  'Indah', 'Intan', 'Kartika', 'Khumaira', 'Lestari', 'Maharani', 'Mawar', 'Melati', 'Mutiara', 'Nadia',
  'Nur', 'Pertiwi', 'Puspita', 'Rahma', 'Ratna', 'Sari', 'Sekar', 'Suci', 'Tri', 'Wulandari'
];

const LAST_NAMES = [
  'Pratama', 'Saputra', 'Hidayat', 'Santoso', 'Wijaya', 'Kusuma', 'Ramadhan', 'Firmansyah', 'Setiawan', 'Nugroho',
  'Wibowo', 'Permana', 'Siregar', 'Nasution', 'Lubis', 'Tanjung', 'Pasaribu', 'Simanjuntak', 'Utomo', 'Prasetyo',
  'Hakim', 'Wardhana', 'Mahendra', 'Wicaksono', 'Alamsyah', 'Kurniawan', 'Sudrajat', 'Suryanto', 'Gunawan', 'Hartono',
  'Arifin', 'Budiman', 'Cahyadi', 'Darma', 'Effendi', 'Firdaus', 'Ghozali', 'Harahap', 'Iskandar', 'Jatmiko',
  'Kartawijaya', 'Laksmana', 'Mulyadi', 'Nuryadin', 'Oktavian', 'Pambudi', 'Qomar', 'Rachman', 'Subagyo', 'Taufik',
  'Utama', 'Wahyudi', 'Yulianto', 'Zulkarnain', 'Purnomo', 'Hermawan', 'Sanjaya', 'Lesmana', 'Baskoro', 'Handoko'
];

const WALI_FIRST_NAMES = [
  'Budi', 'Rahmat', 'Hendra', 'Agus', 'Bambang', 'Joko', 'Eko', 'Didik', 'Heru', 'Asep',
  'Dadang', 'Sri', 'Siti', 'Endang', 'Ratna', 'Yuni', 'Dewi', 'Tri', 'Made', 'Wayan',
  'Slamet', 'Haryanto', 'Sutrisno', 'Andi', 'Rudi', 'Feri', 'Taufan', 'Dedi', 'Iwan', 'Darmawan',
  'Rina', 'Lilis', 'Nani', 'Wati', 'Ani', 'Tuti', 'Nining', 'Kurnia', 'Suharto', 'Supriyadi',
  'Mulyono', 'Purnama', 'Subhan', 'Hamzah', 'Ridwan'
];

const WALI_LAST_NAMES = [
  'Santoso', 'Hidayat', 'Wijaya', 'Prasetyo', 'Irawan', 'Susilo', 'Wahyudi', 'Kurniawan', 'Purwanto', 'Saepudin',
  'Sudrajat', 'Wahyuningsih', 'Aminah', 'Rahayu', 'Sari', 'Astuti', 'Lestari', 'Utami', 'Suardana', 'Suteja',
  'Pratama', 'Hartono', 'Gunawan', 'Setiawan', 'Nugroho', 'Wibowo', 'Permana', 'Hakim', 'Mulyadi', 'Pambudi',
  'Rachman', 'Budiman', 'Arifin', 'Hermawan', 'Sanjaya', 'Handoko', 'Firdaus', 'Iskandar', 'Siregar', 'Harahap'
];

const SCHOOLS_BY_CATEGORY: Record<string, string[]> = {
  'KATEGORI A (PAUD/TK)': [
    'TK Pertiwi 1', 'TK Pembina Negeri', 'TK Al-Azhar Pusat', 'TK IT Insan Kamil',
    'TK Tarakanita 2', 'TK Aisyiyah Bustanul Athfal 02', 'TK Santa Maria', 'TK Bhayangkari 1',
    'TK Cendrawasih Emas', 'TK Kartika Chandra', 'TK Bintang Prestasi', 'TK Cita Bangsa Mandiri',
    'TK Negeri Pembina 2', 'TK Islam Al-Falah', 'TK Kristen Petra', 'TK Muhammadiyah 04',
    'TK Tunas Harapan', 'TK Mutiara Bunda', 'TK Bina Nusantara', 'TK Cahaya Ilmu',
    'TK Nurul Iman', 'TK Harapan Jaya', 'TK Pelita Kasih', 'TK Dewi Sartika'
  ],
  'KATEGORI B (SD/MI)': [
    'SDN 1 Menteng', 'SDN Percobaan 2', 'SDN 01 Rawamangun', 'SDN 2 Wonokromo',
    'SDN 5 Denpasar', 'MI Al-Hikmah', 'MI Nurul Huda', 'SD Tarakanita 3',
    'SD Al-Azhar 1 Pusat', 'SD Katolik Santo Yusuf', 'SD Kristen Gloria', 'SDN Sukajadi 1 Bandung',
    'SDN Karanganyar 3', 'SD Unggulan Magelang', 'SD Muhammadiyah 1 Surakarta', 'MIN 1 Kota Malang',
    'SDIT Nurul Fikri', 'SDN Kaliasin 1 Surabaya', 'SD Labschool Kebayoran', 'SDN Polisi 1 Bogor',
    'SDN Tukangan Yogyakarta', 'MIN 2 Jakarta Selatan', 'SD Santa Angela Bandung', 'SD Pembangunan Jaya'
  ],
  'KATEGORI C (SMP/MTs)': [
    'SMPN 1 Jakarta', 'SMPN 2 Surabaya', 'SMPN 1 Medan', 'SMPN 3 Bandung',
    'SMPN 5 Semarang', 'SMPN 1 Yogyakarta', 'MTsN 1 Malang', 'MTsN 2 Surakarta',
    'SMP Al-Azhar 9', 'SMP Kanisius', 'SMP Santa Ursula', 'SMP Labschool Jakarta',
    'SMPN 1 Denpasar', 'SMPN 1 Makassar', 'SMPN 1 Palembang', 'SMP Kristen Petra 1',
    'SMPN 2 Purwokerto', 'SMPN 1 Balikpapan', 'MTsN 1 Kediri', 'SMPN 4 Bogor',
    'SMP Tarakanita 4', 'SMP Muhammadiyah 2 Yogyakarta', 'SMPN 1 Padang', 'SMPN 8 Tangerang'
  ]
};

const STREETS = [
  'Jl. Merdeka', 'Jl. Diponegoro', 'Jl. Sudirman', 'Jl. Gatot Subroto',
  'Jl. Ahmad Yani', 'Jl. Pahlawan', 'Jl. Gajah Mada', 'Jl. Veteran',
  'Jl. Hayam Wuruk', 'Jl. Imam Bonjol', 'Jl. Pemuda', 'Jl. Cendrawasih',
  'Jl. Kartini', 'Jl. Cut Nyak Dien', 'Jl. Teuku Umar', 'Jl. Hasanuddin',
  'Jl. Pattimura', 'Jl. Antasari', 'Jl. Sisingamangaraja', 'Jl. Soekarno-Hatta',
  'Jl. Ki Hajar Dewantara', 'Jl. Raden Saleh', 'Jl. M.H. Thamrin', 'Jl. Kebon Sirih'
];

const CITIES = [
  'JAKARTA PUSAT', 'JAKARTA SELATAN', 'JAKARTA TIMUR', 'JAKARTA BARAT', 'SURABAYA',
  'BANDUNG', 'MEDAN', 'SEMARANG', 'YOGYAKARTA', 'MALANG',
  'SURAKARTA', 'DENPASAR', 'MAKASSAR', 'PALEMBANG', 'BALIKPAPAN',
  'SAMARINDA', 'BANJARMASIN', 'PEKANBARU', 'BANDAR LAMPUNG', 'BOGOR',
  'DEPOK', 'TANGERANG', 'BEKASI', 'CIREBON', 'SERANG',
  'PADANG', 'MAGELANG', 'KEDIRI', 'SIDOARJO', 'GRESIK',
  'SLEMAN', 'MATARAM', 'PONTIANAK', 'MANADO', 'BATAM'
];

const EMAIL_DOMAINS = ['gmail.com', 'yahoo.co.id', 'outlook.com', 'mail.id'];
const PHONE_PREFIXES = ['62811', '62812', '62813', '62821', '62822', '62852', '62853', '62856', '62857', '62877', '62878', '62896'];
const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function slugifyNamePart(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function generateUniqueFictitiousBatch(params: {
  count: number;
  existingStudents: readonly {
    idSiswa?: string;
    namaAnak?: string;
    tokenAkses?: string;
    noWa?: string;
    emailWali?: string;
  }[];
  existingResults: readonly {
    idHasil?: string;
    tokenAkses?: string;
    namaAnak?: string;
    noWa?: string;
  }[];
  existingResultCount?: number;
  now?: number;
  durasiUjianMenit?: number;
  batasKuota?: number;
}): {
  students: FictitiousStudentLike[];
  results: FictitiousResultLike[];
  passCount: number;
  failCount: number;
} {
  const TOTAL_SOAL_TAMPIL = 20;
  const targetCount = Math.min(500, Math.max(1, Math.floor(Number(params.count) || 100)));
  const now = typeof params.now === 'number' && Number.isFinite(params.now) ? params.now : Date.now();
  const maxDurationSec = Math.max(300, (Number(params.durasiUjianMenit) || 20) * 60);
  const minDurationSec = Math.min(360, Math.max(120, Math.floor(maxDurationSec * 0.25)));
  const safeMaxDurationSec = Math.max(minDurationSec + 60, maxDurationSec - 30);
  const batasKuota = Math.max(1, Number(params.batasKuota) || 2);
  const baseResultIndex = typeof params.existingResultCount === 'number' ? params.existingResultCount : params.existingResults.length;

  const usedNames = new Set<string>();
  const usedTokens = new Set<string>();
  const usedNormalizedPhones = new Set<string>();
  const usedEmails = new Set<string>();
  const usedStudentIds = new Set<string>();
  const usedResultIds = new Set<string>();

  for (const s of params.existingStudents) {
    if (s.namaAnak) usedNames.add(String(s.namaAnak).trim().toUpperCase());
    if (s.tokenAkses) usedTokens.add(String(s.tokenAkses).trim().toUpperCase());
    const normPhone = normalizeIndonesianPhone(s.noWa || '');
    if (normPhone) usedNormalizedPhones.add(normPhone);
    if (s.emailWali) usedEmails.add(String(s.emailWali).trim().toLowerCase());
    if (s.idSiswa) usedStudentIds.add(String(s.idSiswa).trim().toUpperCase());
  }

  for (const r of params.existingResults) {
    if (r.namaAnak) usedNames.add(String(r.namaAnak).trim().toUpperCase());
    if (r.tokenAkses) usedTokens.add(String(r.tokenAkses).trim().toUpperCase());
    const normPhone = normalizeIndonesianPhone(r.noWa || '');
    if (normPhone) usedNormalizedPhones.add(normPhone);
    if (r.idHasil) usedResultIds.add(String(r.idHasil).trim().toUpperCase());
  }

  const pickUniqueStudentName = (preferMale: boolean): { namaAnak: string; slug: string } => {
    const fnPool = preferMale ? FIRST_NAMES_MALE : FIRST_NAMES_FEMALE;
    const midPool = preferMale ? MIDDLE_NAMES_MALE : MIDDLE_NAMES_FEMALE;

    // Pass 1: natural 2-word names sampled randomly
    for (let attempt = 0; attempt < 40; attempt++) {
      const fn = fnPool[crypto.randomInt(fnPool.length)];
      const ln = LAST_NAMES[crypto.randomInt(LAST_NAMES.length)];
      if (fn.toUpperCase() === ln.toUpperCase()) continue;
      const candidate = `${fn} ${ln}`.toUpperCase();
      if (!usedNames.has(candidate)) {
        usedNames.add(candidate);
        return { namaAnak: candidate, slug: `${slugifyNamePart(fn)}.${slugifyNamePart(ln)}` };
      }
    }

    // Pass 2: natural 3-word names (first + middle + last)
    for (let attempt = 0; attempt < 400; attempt++) {
      const fn = fnPool[crypto.randomInt(fnPool.length)];
      const mn = midPool[crypto.randomInt(midPool.length)];
      const ln = LAST_NAMES[crypto.randomInt(LAST_NAMES.length)];
      if (fn.toUpperCase() === mn.toUpperCase() || mn.toUpperCase() === ln.toUpperCase() || fn.toUpperCase() === ln.toUpperCase()) {
        continue;
      }
      const candidate = `${fn} ${mn} ${ln}`.toUpperCase();
      if (!usedNames.has(candidate)) {
        usedNames.add(candidate);
        return { namaAnak: candidate, slug: `${slugifyNamePart(fn)}.${slugifyNamePart(mn)}.${slugifyNamePart(ln)}` };
      }
    }

    // Pass 3: deterministic scan over 3-word combinations
    for (const fn of fnPool) {
      for (const mn of midPool) {
        if (fn === mn) continue;
        for (const ln of LAST_NAMES) {
          if (ln === fn || ln === mn) continue;
          const candidate = `${fn} ${mn} ${ln}`.toUpperCase();
          if (!usedNames.has(candidate)) {
            usedNames.add(candidate);
            return { namaAnak: candidate, slug: `${slugifyNamePart(fn)}.${slugifyNamePart(mn)}.${slugifyNamePart(ln)}` };
          }
        }
      }
    }

    // Pass 4: rare fallback combining two distinct surnames
    for (const fn of fnPool) {
      for (const mn of midPool) {
        for (const ln1 of LAST_NAMES) {
          for (const ln2 of LAST_NAMES) {
            if (ln1 === ln2) continue;
            const candidate = `${fn} ${mn} ${ln1} ${ln2}`.toUpperCase();
            if (!usedNames.has(candidate)) {
              usedNames.add(candidate);
              return { namaAnak: candidate, slug: `${slugifyNamePart(fn)}.${slugifyNamePart(mn)}.${slugifyNamePart(ln1)}` };
            }
          }
        }
      }
    }

    const ultimate = `${fnPool[0]} ${midPool[0]} ${LAST_NAMES[0]} ${crypto.randomBytes(2).toString('hex')}`.toUpperCase();
    usedNames.add(ultimate);
    return { namaAnak: ultimate, slug: slugifyNamePart(ultimate) };
  };

  const pickUniqueToken = (): string => {
    for (let attempt = 0; attempt < 500; attempt++) {
      let suffix = '';
      for (let c = 0; c < 4; c++) {
        suffix += TOKEN_ALPHABET[crypto.randomInt(TOKEN_ALPHABET.length)];
      }
      const candidate = `OSN-26${suffix}`;
      if (!usedTokens.has(candidate)) {
        usedTokens.add(candidate);
        return candidate;
      }
    }
    while (true) {
      let suffix = '';
      for (let c = 0; c < 5; c++) {
        suffix += TOKEN_ALPHABET[crypto.randomInt(TOKEN_ALPHABET.length)];
      }
      const candidate = `OSN-26${suffix}`;
      if (!usedTokens.has(candidate)) {
        usedTokens.add(candidate);
        return candidate;
      }
    }
  };

  const pickUniquePhone = (): string => {
    while (true) {
      const prefix = PHONE_PREFIXES[crypto.randomInt(PHONE_PREFIXES.length)];
      const randDigits = String(10000000 + crypto.randomInt(90000000));
      const candidate = `${prefix}${randDigits}`;
      const normalized = normalizeIndonesianPhone(candidate);
      if (normalized && !usedNormalizedPhones.has(normalized)) {
        usedNormalizedPhones.add(normalized);
        return candidate;
      }
    }
  };

  const pickUniqueEmail = (slug: string, index: number): string => {
    const cleanSlug = slug.replace(/\.+/g, '.').replace(/^\.+|\.+$/g, '') || `peserta.${index + 1}`;
    for (let attempt = 0; attempt < 50; attempt++) {
      const domain = EMAIL_DOMAINS[crypto.randomInt(EMAIL_DOMAINS.length)];
      const tag = attempt === 0 ? `${crypto.randomInt(10, 999)}` : `${crypto.randomInt(1000, 99999)}`;
      const candidate = `wali.${cleanSlug}.${tag}@${domain}`.toLowerCase();
      if (!usedEmails.has(candidate)) {
        usedEmails.add(candidate);
        return candidate;
      }
    }
    const fallback = `wali.${cleanSlug}.${crypto.randomBytes(3).toString('hex')}@gmail.com`.toLowerCase();
    usedEmails.add(fallback);
    return fallback;
  };

  const batchRunTag = `${String(now).slice(-5)}${crypto.randomInt(10, 99)}`;
  const pickUniqueStudentId = (index: number): string => {
    let seq = index + 1;
    while (true) {
      const candidate = `SISWA-${batchRunTag}${String(seq).padStart(3, '0')}`;
      if (!usedStudentIds.has(candidate)) {
        usedStudentIds.add(candidate);
        return candidate;
      }
      seq++;
    }
  };

  const pickUniqueResultId = (index: number): string => {
    let seq = index + 1;
    while (true) {
      const candidate = `RES-${batchRunTag}${String(seq).padStart(3, '0')}`;
      if (!usedResultIds.has(candidate)) {
        usedResultIds.add(candidate);
        return candidate;
      }
      seq++;
    }
  };

  const categories = ['KATEGORI A (PAUD/TK)', 'KATEGORI B (SD/MI)', 'KATEGORI C (SMP/MTs)'];
  const subjects = ['Matematika', 'IPA', 'Bahasa Indonesia', 'Bahasa Inggris'];
  const examTypes = ['Babak Penyisihan', 'Babak Penyisihan', 'Babak Penyisihan', 'Babak Final', 'Simulasi Ujian'];
  // Exact 20-question correct answer counts (score = totalBenar * 5, totalSalah = 20 - totalBenar)
  const passCorrectPool = [20, 19, 19, 18, 18, 17, 17, 16, 16, 15, 15, 14]; // 70..100
  const failCorrectPool = [8, 9, 10, 11, 12, 13]; // 40..65

  // Exact 30% fail / 70% pass plan, shuffled cleanly so distribution isn't robotic
  const failPlan = shuffleInPlace(buildFictitiousOutcomePlan(targetCount));

  const newStudents: FictitiousStudentLike[] = [];
  const newResults: FictitiousResultLike[] = [];
  let actualFailCount = 0;
  let actualPassCount = 0;

  for (let i = 0; i < targetCount; i++) {
    const preferMale = (i % 2 === 0);
    const { namaAnak, slug } = pickUniqueStudentName(preferMale);
    const wf = WALI_FIRST_NAMES[crypto.randomInt(WALI_FIRST_NAMES.length)];
    const wl = WALI_LAST_NAMES[crypto.randomInt(WALI_LAST_NAMES.length)];
    const namaWali = `${wf} ${wl}`.toUpperCase();

    const kategori = categories[(i + crypto.randomInt(categories.length)) % categories.length];
    const primaryIdx = crypto.randomInt(subjects.length);
    const primaryMapel = subjects[primaryIdx];
    // 1:1 exact match between registered subject (pilihanMapel) and tested exam subject (mataPelajaran)
    const registeredMapel = primaryMapel;

    const schoolList = SCHOOLS_BY_CATEGORY[kategori] || SCHOOLS_BY_CATEGORY['KATEGORI B (SD/MI)'];
    const namaSekolah = schoolList[crypto.randomInt(schoolList.length)];
    const kota = CITIES[crypto.randomInt(CITIES.length)];
    const streetName = STREETS[crypto.randomInt(STREETS.length)];
    const houseNo = 1 + crypto.randomInt(198);
    const rt = String(1 + crypto.randomInt(12)).padStart(2, '0');
    const rw = String(1 + crypto.randomInt(9)).padStart(2, '0');
    const alamat = `${streetName} No. ${houseNo}, RT ${rt}/RW ${rw}, ${kota}`;

    const durationSeconds =
      minDurationSec + crypto.randomInt(Math.max(1, safeMaxDurationSec - minDurationSec + 1));

    // Realistic WIB daytime (08:00–20:00 WIB = 01:00–13:00 UTC) and guaranteed <= now
    const daysAgo = 1 + crypto.randomInt(14);
    const wibHour = 8 + crypto.randomInt(12); // 08..19 WIB
    const utcHour = wibHour - 7; // 01..12 UTC
    const examMinute = crypto.randomInt(60);
    const examSecond = crypto.randomInt(60);
    const examDate = new Date(now - daysAgo * 86400000);
    examDate.setUTCHours(utcHour, examMinute, examSecond, 0);
    const examFinishMs = Math.min(examDate.getTime(), now - 60_000);
    const examStartMs = examFinishMs - durationSeconds * 1000;
    // Registration MUST precede exam start (between 15 minutes and 36 hours earlier)
    const regLeadMs = (900 + crypto.randomInt(128_700)) * 1000;
    const regMs = examStartMs - regLeadMs;

    const regIso = new Date(regMs).toISOString();
    const examFinishIso = new Date(examFinishMs).toISOString();

    const tokenAkses = pickUniqueToken();
    const idSiswa = pickUniqueStudentId(i);
    const idHasil = pickUniqueResultId(i);
    const noWa = pickUniquePhone();
    const emailWali = pickUniqueEmail(slug, i);

    const isFail = failPlan[i];
    const jenisUjian = isFail
      ? (i % 4 === 0 ? 'Simulasi Ujian' : 'Babak Penyisihan')
      : examTypes[crypto.randomInt(examTypes.length)];
    const isSimulation = jenisUjian.toLowerCase().includes('simulasi');
    const isFinalStage = !isFail && jenisUjian === 'Babak Final';
    const statusTiketFinal: 'AKTIF_LUNAS' | 'TERKUNCI' = isFail
      ? 'TERKUNCI'
      : (isFinalStage || i % 2 === 0 ? 'AKTIF_LUNAS' : 'TERKUNCI');

    // Simulasi Ujian does not consume 2x quota; Penyisihan uses 1; Final uses 2 (clamped to batasKuota)
    const usedQuota = isSimulation ? 0 : isFinalStage ? Math.min(2, batasKuota) : 1;

    // Derive score strictly from TOTAL_SOAL_TAMPIL = 20 so B + S === 20 and nilai === B * 5
    const totalBenar = isFail
      ? failCorrectPool[crypto.randomInt(failCorrectPool.length)]
      : passCorrectPool[crypto.randomInt(passCorrectPool.length)];
    const totalSalah = TOTAL_SOAL_TAMPIL - totalBenar;
    const score = Math.round((totalBenar / TOTAL_SOAL_TAMPIL) * 100);

    if (isFail) actualFailCount++;
    else actualPassCount++;

    newStudents.push({
      idSiswa,
      timestampDaftar: regIso,
      registeredAt: regIso,
      waktuDaftar: regIso,
      emailWali,
      namaWali,
      noWa,
      namaAnak,
      namaSekolah,
      alamat,
      kota,
      kategoriKelas: kategori,
      pilihanMapel: registeredMapel,
      tokenAkses,
      kuotaTerpakai: usedQuota,
      batasKuota,
      kuotaPerMapel: { [registeredMapel]: usedQuota },
      statusTiketFinal,
      tiketFinalPerMapel: { [registeredMapel]: statusTiketFinal },
      isFictitious: true,
    });

    newResults.push({
      idHasil,
      rowIndex: baseResultIndex + i + 2,
      timestamp: examFinishIso,
      tokenAkses,
      namaAnak,
      namaSekolah,
      kota,
      kategoriKelas: kategori,
      jenisUjian,
      mataPelajaran: registeredMapel,
      nilaiAkhir: score,
      totalBenar,
      totalSalah,
      waktuDetik: durationSeconds,
      pelanggaranTab: (i % 19 === 0) ? 1 : 0,
      namaWali,
      noWa,
      statusTiketFinal,
      isFictitious: true,
    });
  }

  return {
    students: newStudents,
    results: newResults,
    passCount: actualPassCount,
    failCount: actualFailCount,
  };
}
