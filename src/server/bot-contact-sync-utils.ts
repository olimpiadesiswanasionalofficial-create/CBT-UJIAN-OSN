import type { ExamResult, Student } from './cbt-storage';
import { normalizeIndonesianPhone } from './student-login-and-fictitious-utils';
import {
  canonicalizeSubjectKey,
  getFinalTicketMapForStudent,
  getQuotaMapForStudent,
  parseStudentSubjects,
  type FinalTicketState,
} from './subject-policy-utils';

export const CANONICAL_CBT_DOMAIN = 'https://ujiancbt.ai.studio';

export type ParticipantRegistrationSource =
  | 'CBT_PORTAL'
  | 'MANUAL'
  | 'OTOMATIS'
  | 'KONTAK_TERSIMPAN';

export interface NormalizedBotParticipant {
  idPeserta?: string;
  idSiswa?: string;
  tokenAkses?: string;
  namaSiswa: string;
  namaAnak: string;
  namaWali?: string;
  nomorWa: string;
  noWa: string;
  emailWali?: string;
  sekolah?: string;
  namaSekolah?: string;
  alamat?: string;
  kota?: string;
  jenjangKelas?: string;
  kategoriKelas?: string;
  bidang?: string;
  pilihanMapel?: string;
  nisn?: string;
  waktuDaftar?: string;
  timestampDaftar?: string;
  statusTiketFinal?: string;
  statusPendaftaran?: string;
  ticketFinalLunas?: boolean;
  tiketFinalPerMapel?: Record<string, FinalTicketState>;
  predikatJuaraFinal?: string;
  statusPenyisihan?: 'AUTO' | 'LOLOS' | 'TIDAK_LOLOS';
  kuotaTerpakai?: number;
  batasKuota?: number;
  sumberDaftar: ParticipantRegistrationSource;
  catatanKontak?: string;
  _hasExplicitMapel?: boolean;
  _hasExplicitKategori?: boolean;
}

const MAX_PARSE_ITEMS = 25000;

const SCHOOL_REGEX =
  /\b(paud|kb|tk|tkn|tkit|tkb|ra|sd|sdn|sdit|sdi|sds|sdk|sdm|mi|min|mis|smp|smpn|smpit|smpi|smps|smpk|smpm|mts|mtsn|mtss|madrasah|sekolah|pkbm|homeschooling|sd\s+it|smp\s+it|tk\s+it|sd\s+negeri|smp\s+negeri)\b/i;

const PREFIX_NOISE_REGEX =
  /^(?:osn(?:\s*20\d{2})?|atma(?:\s*osn)?|cbt(?:\s*osn)?|peserta(?:\s*osn)?|pendaftar(?:\s*osn)?|daftar(?:\s*osn)?|finalis(?:\s*osn)?|reg(?:istrasi)?|manual|auto|otomatis|bot|wa|kontak|siswa|calon)\b[\s:._-]*/i;

const GENERIC_PLACEHOLDER_NAMES = new Set([
  '',
  '-',
  'peserta',
  'peserta baru',
  'siswa',
  'siswa baru',
  'unknown',
  'tanpa nama',
  'no name',
  'contact',
  'kontak',
]);

export function buildCanonicalCbtEndpoints(baseDomain = CANONICAL_CBT_DOMAIN) {
  const origin = String(baseDomain || CANONICAL_CBT_DOMAIN).trim().replace(/\/+$/, '');
  return {
    domain: origin,
    loginUrl: `${origin}/`,
    manifest: `${origin}/api/external-app/manifest`,
    health: `${origin}/api/external-app/health`,
    exportAll: `${origin}/api/external-app/export`,
    participants: `${origin}/api/external-app/participants`,
    unexamined: `${origin}/api/external-app/unexamined`,
    webhookPush: `${origin}/api/external-app/webhook`,
    handoverPush: `${origin}/api/external-app/handover`,
    contactsSync: `${origin}/api/external-app/contacts`,
    registrationsSync: `${origin}/api/external-app/registrations`,
    ticketFinal: `${origin}/api/external-app/ticket-final`,
  };
}

/**
 * Extracts and normalizes an Indonesian WhatsApp number from raw phone strings,
 * WhatsApp JIDs (`6281234567890@s.whatsapp.net`, `@c.us`, `:12@s.whatsapp.net`),
 * `tel:` URIs, or strings containing formatted digits.
 */
export function extractPhoneFromAnyField(raw: unknown): string {
  const str = String(raw ?? '').trim();
  if (!str) return '';
  // Strip WhatsApp JID suffix and device suffix (e.g. 6281234567890:12@s.whatsapp.net)
  let cleaned = str.replace(/^tel:/i, '').trim();
  if (cleaned.includes('@')) {
    cleaned = cleaned.split('@')[0];
  }
  if (cleaned.includes(':')) {
    cleaned = cleaned.split(':')[0];
  }
  const digits = cleaned.replace(/[^0-9]/g, '');
  if (digits.length < 8 || digits.length > 16) {
    return '';
  }
  const normalized = normalizeIndonesianPhone(digits);
  if (normalized.length < 9 || normalized.length > 15) {
    return '';
  }
  if (normalized.startsWith('0')) {
    return `62${normalized.slice(1)}`;
  }
  if (normalized.startsWith('8')) {
    return `62${normalized}`;
  }
  return normalized;
}

export function detectCategoryFromText(text: string): string | undefined {
  const s = String(text || '').trim();
  if (!s) return undefined;
  const low = s.toLowerCase();

  if (low === 'a') return 'KATEGORI A (PAUD/TK)';
  if (low === 'b') return 'KATEGORI B (SD/MI)';
  if (low === 'c') return 'KATEGORI C (SMP/MTs)';

  if (
    /\bkategori\s*a\b/i.test(low) ||
    /\bkat[\s._-]*a\b/i.test(low) ||
    /\b(paud|tk|tkn|tkit|tkb|ra\b|raudhatul|kelompok\s*bermain|kb\b|playgroup)\b/i.test(low)
  ) {
    return 'KATEGORI A (PAUD/TK)';
  }
  if (
    /\bkategori\s*c\b/i.test(low) ||
    /\bkat[\s._-]*c\b/i.test(low) ||
    /\b(smp|smpn|smpit|smpi|smps|smpk|smpm|mts|mtsn|mtss|sltp)\b/i.test(low) ||
    /\bkelas\s*[789]\b/i.test(low) ||
    /\b(vii|viii|ix)\b/i.test(low)
  ) {
    return 'KATEGORI C (SMP/MTs)';
  }
  if (
    /\bkategori\s*b\b/i.test(low) ||
    /\bkat[\s._-]*b\b/i.test(low) ||
    /\b(sd|sdn|sdit|sdi|sds|sdk|sdm|mi|min|mis|madrasah\s*ibtidaiyah)\b/i.test(low) ||
    /\bkelas\s*[1-6]\b/i.test(low)
  ) {
    return 'KATEGORI B (SD/MI)';
  }
  return undefined;
}

export function extractSubjectsFromText(text: string): string[] {
  const raw = String(text || '').trim();
  if (!raw) return [];
  const found: string[] = [];
  const add = (subj: string) => {
    const canon = canonicalizeSubjectKey(subj);
    if (!found.includes(canon)) found.push(canon);
  };

  // Check explicit subject tokens without false-matching inside arbitrary words
  if (/\b(matematika|mtk|math|mat)\b/i.test(raw)) {
    add('Matematika');
  }
  if (
    /\b(bahasa\s*indonesia|b\.?\s*indo(?:nesia)?|bhs\.?\s*indo(?:nesia)?|bindo|b\.?\s*ind)\b/i.test(raw)
  ) {
    add('Bahasa Indonesia');
  }
  if (
    /\b(bahasa\s*inggris|b\.?\s*ing(?:gris)?|bhs\.?\s*ing(?:gris)?|bing|english|eng)\b/i.test(raw)
  ) {
    add('Bahasa Inggris');
  }
  if (/\b(ipa|sains|science|ilmu\s*pengetahuan\s*alam)\b/i.test(raw)) {
    add('IPA');
  }
  return found;
}

export function isPureSubjectToken(segment: string): boolean {
  const s = String(segment || '').trim();
  if (!s) return false;
  const parts = s.split(/[,&+]+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return false;
  return parts.every((part) => {
    const stripped = part.replace(/^(?:mapel|bidang|lomba|subject)[\s:=]+/i, '').trim();
    return (
      /^(matematika|mtk|math|mat|ipa|sains|science|bahasa\s*indonesia|b\.?\s*indo(?:nesia)?|bhs\.?\s*indo(?:nesia)?|bindo|b\.?\s*ind|bahasa\s*inggris|b\.?\s*ing(?:gris)?|bhs\.?\s*ing(?:gris)?|bing|english|eng)$/i.test(
        stripped
      )
    );
  });
}

function isPureCategoryToken(segment: string): boolean {
  const s = String(segment || '').trim();
  if (!s) return false;
  const stripped = s.replace(/^(?:kategori|kat|jenjang|kelas|level)[\s:=]+/i, '').trim();
  return /^(kategori\s*[abc](?:\s*\([^)]+\))?|kat\s*[abc]|a|b|c|paud|tk|paud\/tk|sd|mi|sd\/mi|smp|mts|smp\/mts|kelas\s*[1-9])$/i.test(
    stripped
  );
}

function cleanPrefixNoise(rawName: string): string {
  let out = String(rawName || '').trim();
  // Remove leading bracket tags like [OSN] [SD] (FINAL)
  out = out.replace(/^(?:\[[^\]]+\]|\([^)]+\))\s*/g, '').trim();
  // Iteratively strip prefix tags like "OSN - ", "PESERTA OSN: ", "MANUAL - "
  for (let i = 0; i < 3; i++) {
    const next = out.replace(PREFIX_NOISE_REGEX, '').trim();
    if (next === out || !next) break;
    out = next;
  }
  // Remove trailing punctuation artifacts
  out = out.replace(/^[-–—|:;/,\s]+|[-–—|:;/,\s]+$/g, '').trim();
  return out;
}

function inferRegistrationSource(
  obj: Record<string, unknown>,
  fallback: ParticipantRegistrationSource
): ParticipantRegistrationSource {
  const hint = String(
    obj['sumberDaftar'] ||
      obj['registrationSource'] ||
      obj['registrationType'] ||
      obj['tipePendaftaran'] ||
      obj['source'] ||
      obj['channel'] ||
      obj['origin'] ||
      obj['inputType'] ||
      obj['type'] ||
      ''
  )
    .trim()
    .toLowerCase();

  if (obj['isSavedContact'] === true || obj['fromSavedContact'] === true) {
    return 'KONTAK_TERSIMPAN';
  }
  if (obj['isManual'] === true || obj['manual'] === true) {
    return 'MANUAL';
  }
  if (obj['isAuto'] === true || obj['automatic'] === true || obj['fromBot'] === true) {
    return 'OTOMATIS';
  }

  if (hint) {
    if (
      hint.includes('kontak') ||
      hint.includes('contact') ||
      hint.includes('phonebook') ||
      hint.includes('vcard') ||
      hint.includes('saved')
    ) {
      return 'KONTAK_TERSIMPAN';
    }
    if (hint.includes('manual') || hint.includes('admin_input') || hint.includes('cs_input')) {
      return 'MANUAL';
    }
    if (
      hint.includes('otomatis') ||
      hint.includes('auto') ||
      hint.includes('bot') ||
      hint.includes('form') ||
      hint.includes('whatsapp') ||
      hint.includes('wa_bot')
    ) {
      return 'OTOMATIS';
    }
    if (hint.includes('cbt')) {
      return 'CBT_PORTAL';
    }
  }

  // If the object looks like a WhatsApp contact record (has jid/formattedName/savedName/pushName without explicit namaSiswa)
  if (
    !obj['namaSiswa'] &&
    !obj['namaAnak'] &&
    (obj['savedName'] || obj['formattedName'] || obj['contactName'] || obj['displayName'] || obj['pushName'] || obj['jid'])
  ) {
    return 'KONTAK_TERSIMPAN';
  }

  return fallback;
}

function parseKeyValueLines(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  const lines = text.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim().replace(/^[*•\-–—]+\s*/, '');
    const m = line.match(/^([a-zA-Z0-9\s._/()-]{2,30})\s*[:=]\s*(.+)$/);
    if (!m) continue;
    const key = m[1].trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    const val = m[2].trim();
    if (!val) continue;

    if (
      key === 'nama' ||
      key === 'namaanak' ||
      key === 'namasiswa' ||
      key === 'namapeserta' ||
      key === 'peserta' ||
      key === 'siswa' ||
      key === 'anak'
    ) {
      result['namaAnak'] = val;
    } else if (
      key === 'wali' ||
      key === 'namawali' ||
      key === 'orangtua' ||
      key === 'ortu' ||
      key === 'ibu' ||
      key === 'ayah' ||
      key === 'parent'
    ) {
      result['namaWali'] = val;
    } else if (
      key === 'wa' ||
      key === 'nowa' ||
      key === 'nomorwa' ||
      key === 'whatsapp' ||
      key === 'hp' ||
      key === 'nohp' ||
      key === 'telp' ||
      key === 'telepon' ||
      key === 'phone' ||
      key === 'nomor'
    ) {
      result['noWa'] = val;
    } else if (key === 'sekolah' || key === 'namasekolah' || key === 'asalsekolah' || key === 'school') {
      result['namaSekolah'] = val;
    } else if (key === 'kategori' || key === 'kategorikelas' || key === 'jenjang' || key === 'jenjangkelas' || key === 'kelas') {
      result['kategoriKelas'] = val;
    } else if (key === 'mapel' || key === 'pilihanmapel' || key === 'matapelajaran' || key === 'bidang' || key === 'bidanglomba' || key === 'lomba') {
      result['pilihanMapel'] = val;
    } else if (key === 'kota' || key === 'kotakab' || key === 'kabupaten' || key === 'domisili' || key === 'asalkota' || key === 'city') {
      result['kota'] = val;
    } else if (key === 'alamat' || key === 'address') {
      result['alamat'] = val;
    } else if (key === 'email' || key === 'emailwali') {
      result['emailWali'] = val;
    } else if (key === 'nisn' || key === 'nomorinduk' || key === 'noinduk') {
      result['nisn'] = val;
    } else if (key === 'token' || key === 'tokenakses') {
      result['tokenAkses'] = val;
    } else if (key === 'status' || key === 'tiket' || key === 'tiketfinal' || key === 'statustiketfinal') {
      result['statusTiketFinal'] = val;
    }
  }
  return result;
}

/**
 * Parses a structured saved contact string such as:
 * - `OSN - AISYAH PUTRI - SD IT NURUL FIKRI - MTK, IPA - DEPOK`
 * - `[SD] Budi Santoso | SDN 1 Malang | Matematika | 081234567890`
 * - `OSN_B_Raka Pratama_MI Al-Hidayah_IPA_Bekasi`
 * - Multi-line `Nama: ... \n WA: ... \n Sekolah: ... \n Mapel: ...`
 */
export function parseFormattedContactString(
  formattedText: string,
  extraPhone = '',
  defaultSource: ParticipantRegistrationSource = 'KONTAK_TERSIMPAN'
): NormalizedBotParticipant | null {
  const raw = String(formattedText || '').trim();
  if (!raw && !extraPhone) return null;

  // 1) Check multi-line Key: Value format first
  const kv = parseKeyValueLines(raw);
  if (kv['namaAnak'] || (Object.keys(kv).length >= 2 && (kv['noWa'] || extraPhone))) {
    const phone = extractPhoneFromAnyField(kv['noWa'] || extraPhone);
    const nama = cleanPrefixNoise(kv['namaAnak'] || '').toUpperCase();
    if (!nama && !phone) return null;
    const subjects = kv['pilihanMapel']
      ? parseStudentSubjects(kv['pilihanMapel'])
      : extractSubjectsFromText(raw);
    const kategori =
      detectCategoryFromText(kv['kategoriKelas'] || '') ||
      detectCategoryFromText(kv['namaSekolah'] || '') ||
      detectCategoryFromText(raw);
    const nisnDigits = String(kv['nisn'] || '').replace(/[^0-9]/g, '');

    return {
      tokenAkses: kv['tokenAkses'] ? kv['tokenAkses'].trim().toUpperCase() : undefined,
      namaSiswa: nama || `PESERTA ${phone.slice(-4)}`,
      namaAnak: nama || `PESERTA ${phone.slice(-4)}`,
      namaWali: kv['namaWali'] ? kv['namaWali'].trim().toUpperCase() : undefined,
      nomorWa: phone,
      noWa: phone,
      emailWali: kv['emailWali'] || '',
      sekolah: kv['namaSekolah']?.trim(),
      namaSekolah: kv['namaSekolah']?.trim(),
      kota: kv['kota'] ? kv['kota'].trim().toUpperCase() : undefined,
      alamat: kv['alamat']?.trim(),
      jenjangKelas: kategori,
      kategoriKelas: kategori,
      bidang: subjects.length > 0 ? subjects.join(', ') : undefined,
      pilihanMapel: subjects.length > 0 ? subjects.join(', ') : undefined,
      nisn: nisnDigits || undefined,
      statusTiketFinal: kv['statusTiketFinal'] || undefined,
      sumberDaftar: defaultSource,
      catatanKontak: raw.slice(0, 300),
      _hasExplicitMapel: subjects.length > 0,
      _hasExplicitKategori: Boolean(kategori),
    };
  }

  // 2) Single-line structured contact format
  let working = raw;
  let detectedPhone = extractPhoneFromAnyField(extraPhone);
  let detectedKategori: string | undefined;
  const detectedSubjects: string[] = [];
  let detectedStatus: string | undefined;
  let detectedNisn: string | undefined;
  let detectedToken: string | undefined;

  // Extract bracketed tags like [OSN], [SD], [MTK], [LUNAS], [KATEGORI B]
  const bracketMatches = working.match(/\[[^\]]+\]/g) || [];
  for (const bm of bracketMatches) {
    const inner = bm.slice(1, -1).trim();
    const cat = detectCategoryFromText(inner);
    if (cat && !detectedKategori) detectedKategori = cat;
    for (const s of extractSubjectsFromText(inner)) {
      if (!detectedSubjects.includes(s)) detectedSubjects.push(s);
    }
    if (/\b(lunas|paid|final\s*aktif|aktif_lunas)\b/i.test(inner)) {
      detectedStatus = 'AKTIF_LUNAS';
    }
    if (/^OSN-[A-Z0-9]{4,10}$/i.test(inner)) {
      detectedToken = inner.toUpperCase();
    }
  }
  working = working
    .replace(/\[[^\]]+\]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—|:;/]+|[\s\-–—|:;/]+$/g, '')
    .trim();

  // Split by primary delimiter: |, ;, tab, ` - `, ` / `, or `_` (when >= 3 parts)
  let rawSegments: string[] = [];
  if (working.includes('|')) {
    rawSegments = working.split('|');
  } else if (working.includes(';')) {
    rawSegments = working.split(';');
  } else if (working.includes('\t')) {
    rawSegments = working.split('\t');
  } else if (/\s+[-–—]\s+/.test(working)) {
    rawSegments = working.split(/\s+[-–—]\s+/);
  } else if (/\s+\/\s+/.test(working)) {
    rawSegments = working.split(/\s+\/\s+/);
  } else if ((working.match(/_/g) || []).length >= 2) {
    rawSegments = working.split('_');
  } else if (working.includes(' -') || working.includes('- ')) {
    rawSegments = working.split(/\s*[-–—]\s*/);
  } else {
    rawSegments = [working];
  }

  const segments = rawSegments
    .map((seg) => seg.trim().replace(/^[-–—|:;/\s]+|[-–—|:;/\s]+$/g, '').trim())
    .filter(Boolean);
  let namaAnak = '';
  let namaWali = '';
  let namaSekolah = '';
  let kota = '';
  const unmatchedTextSegments: string[] = [];

  for (const seg of segments) {
    // Check inline key: value inside a segment (e.g. "Wali: Ibu Siti" or "NISN: 0012345678")
    const inlineKv = seg.match(/^([a-zA-Z\s.]{2,20})\s*[:=]\s*(.+)$/);
    if (inlineKv) {
      const k = inlineKv[1].trim().toLowerCase().replace(/[^a-z]/g, '');
      const v = inlineKv[2].trim();
      if (k === 'nama' || k === 'siswa' || k === 'anak' || k === 'peserta') {
        namaAnak = cleanPrefixNoise(v);
        continue;
      }
      if (k === 'wali' || k === 'ortu' || k === 'orangtua' || k === 'ibu' || k === 'ayah') {
        namaWali = v;
        continue;
      }
      if (k === 'sekolah' || k === 'asalsekolah') {
        namaSekolah = v;
        const cat = detectCategoryFromText(v);
        if (cat && !detectedKategori) detectedKategori = cat;
        continue;
      }
      if (k === 'kota' || k === 'kab' || k === 'kabupaten' || k === 'domisili') {
        kota = v;
        continue;
      }
      if (k === 'mapel' || k === 'bidang' || k === 'lomba') {
        for (const s of parseStudentSubjects(v)) {
          if (!detectedSubjects.includes(s)) detectedSubjects.push(s);
        }
        continue;
      }
      if (k === 'kategori' || k === 'jenjang' || k === 'kelas') {
        const cat = detectCategoryFromText(v);
        if (cat) detectedKategori = cat;
        continue;
      }
      if (k === 'wa' || k === 'nowa' || k === 'hp' || k === 'telp' || k === 'phone') {
        const ph = extractPhoneFromAnyField(v);
        if (ph) detectedPhone = ph;
        continue;
      }
      if (k === 'nisn' || k === 'noinduk') {
        const nd = v.replace(/[^0-9]/g, '');
        if (nd) detectedNisn = nd;
        continue;
      }
      if (k === 'token') {
        detectedToken = v.toUpperCase();
        continue;
      }
    }

    // Pure prefix noise segment like "OSN", "OSN 2026", "PESERTA OSN", "MANUAL", "BOT"
    if (
      /^(?:osn(?:\s*20\d{2})?|atma(?:\s*osn)?|cbt(?:\s*osn)?|peserta(?:\s*osn)?|pendaftar|daftar|finalis|reg|manual|auto|otomatis|bot|wa|kontak)$/i.test(
        seg
      )
    ) {
      continue;
    }

    // Token segment
    if (/^OSN-[A-Z0-9]{4,10}$/i.test(seg)) {
      detectedToken = seg.toUpperCase();
      continue;
    }

    // Payment status segment
    if (/^(?:lunas|aktif_lunas|tiket\s*final\s*lunas|paid|terkunci|belum\s*lunas)$/i.test(seg)) {
      if (/lunas|paid/i.test(seg) && !/belum/i.test(seg)) {
        detectedStatus = 'AKTIF_LUNAS';
      }
      continue;
    }

    // Phone segment (digits / +62 / 08 / WA JID)
    if (/^(?:\+?62|0?8|\d{2,4}[-\s])\d[\d\s\-()]{6,16}$/.test(seg) || seg.includes('@s.whatsapp.net') || seg.includes('@c.us')) {
      const ph = extractPhoneFromAnyField(seg);
      if (ph) {
        detectedPhone = ph;
        continue;
      }
    }

    // Pure subject segment (e.g. "MTK", "Matematika, IPA", "B.Inggris")
    if (isPureSubjectToken(seg)) {
      for (const s of extractSubjectsFromText(seg)) {
        if (!detectedSubjects.includes(s)) detectedSubjects.push(s);
      }
      continue;
    }

    // Pure category segment (e.g. "Kategori B", "SD/MI", "SMP", "B")
    if (isPureCategoryToken(seg)) {
      const cat = detectCategoryFromText(seg);
      if (cat && !detectedKategori) detectedKategori = cat;
      continue;
    }

    // School segment (contains SDN, SMPN, MI, TK, PAUD, Sekolah, etc.)
    if (!namaSekolah && SCHOOL_REGEX.test(seg)) {
      namaSekolah = seg;
      const cat = detectCategoryFromText(seg);
      if (cat && !detectedKategori) detectedKategori = cat;
      continue;
    }

    // Guardian hint segment (e.g. "Ibu Siti", "Bpk Ahmad", "Ortu Budi")
    if (!namaWali && /^(?:ibu|bpk|bapak|pak|bu|mama|papa|ayah|bunda|umi|abi|wali|ortu)\b/i.test(seg)) {
      namaWali = seg;
      continue;
    }

    unmatchedTextSegments.push(seg);
  }

  // Assign remaining unmatched segments in natural order: [Nama Siswa, (Sekolah if missing & >= 2), Kota]
  for (const seg of unmatchedTextSegments) {
    const cleaned = cleanPrefixNoise(seg);
    if (!cleaned) continue;
    if (!namaAnak) {
      namaAnak = cleaned;
    } else if (!kota && namaSekolah) {
      kota = cleaned;
    } else if (!namaSekolah && unmatchedTextSegments.length >= 3) {
      namaSekolah = cleaned;
    } else if (!kota) {
      kota = cleaned;
    }
  }

  // Also check if phone was embedded inside raw text when extraPhone was empty
  if (!detectedPhone) {
    const embeddedPhone = raw.match(/(?:\+?62|0)8[0-9\-\s]{7,14}/);
    if (embeddedPhone) {
      const ph = extractPhoneFromAnyField(embeddedPhone[0]);
      if (ph) detectedPhone = ph;
    }
  }

  // Clean final student name
  namaAnak = cleanPrefixNoise(namaAnak).toUpperCase();
  if (GENERIC_PLACEHOLDER_NAMES.has(namaAnak.toLowerCase())) {
    namaAnak = '';
  }

  if (!namaAnak && !detectedPhone) {
    return null;
  }

  const finalName = namaAnak || `PESERTA WA ${detectedPhone.slice(-4)}`;

  return {
    tokenAkses: detectedToken,
    namaSiswa: finalName,
    namaAnak: finalName,
    namaWali: namaWali ? namaWali.trim().toUpperCase() : undefined,
    nomorWa: detectedPhone,
    noWa: detectedPhone,
    sekolah: namaSekolah || undefined,
    namaSekolah: namaSekolah || undefined,
    kota: kota ? kota.trim().toUpperCase() : undefined,
    jenjangKelas: detectedKategori,
    kategoriKelas: detectedKategori,
    bidang: detectedSubjects.length > 0 ? detectedSubjects.join(', ') : undefined,
    pilihanMapel: detectedSubjects.length > 0 ? detectedSubjects.join(', ') : undefined,
    nisn: detectedNisn,
    statusTiketFinal: detectedStatus,
    sumberDaftar: defaultSource,
    catatanKontak: raw.slice(0, 300),
    _hasExplicitMapel: detectedSubjects.length > 0,
    _hasExplicitKategori: Boolean(detectedKategori),
  };
}

/**
 * Normalizes a single object or string record from OSN Bot & Command Center
 * (manual registration, automated registration, or formatted saved contact)
 * into a unified participant object ready for non-destructive CBT merge.
 */
export function parseFormattedSavedContact(
  rawInput: unknown,
  defaultSource: ParticipantRegistrationSource = 'OTOMATIS'
): NormalizedBotParticipant | null {
  if (typeof rawInput === 'string') {
    return parseFormattedContactString(rawInput, '', defaultSource);
  }
  if (!rawInput || typeof rawInput !== 'object') {
    return null;
  }

  const obj = rawInput as Record<string, unknown>;
  const inferredSource = inferRegistrationSource(obj, defaultSource);

  // Extract phone from any known phone / JID field
  const rawPhoneCandidates = [
    obj['noWa'],
    obj['nomorWa'],
    obj['nomorWaE164'],
    obj['whatsapp'],
    obj['wa'],
    obj['phone'],
    obj['phoneNumber'],
    obj['noHp'],
    obj['hp'],
    obj['telp'],
    obj['mobile'],
    obj['jid'],
    obj['waId'],
    obj['chatId'],
    obj['remoteJid'],
  ];
  let phone = '';
  for (const cand of rawPhoneCandidates) {
    const extracted = extractPhoneFromAnyField(cand);
    if (extracted) {
      phone = extracted;
      break;
    }
  }
  // Fallback: sometimes `id` itself is a WA JID like `6281234567890@s.whatsapp.net`
  if (!phone && typeof obj['id'] === 'string' && obj['id'].includes('@')) {
    phone = extractPhoneFromAnyField(obj['id']);
  }

  // Look for structured formatted label/contact name/note text to extract missing metadata
  const formattedCandidates = [
    obj['formattedName'],
    obj['savedName'],
    obj['contactName'],
    obj['displayName'],
    obj['namaKontak'],
    obj['label'],
    obj['name'],
    obj['fullName'],
    obj['pushName'],
    obj['notify'],
    obj['notes'],
    obj['note'],
    obj['catatan'],
    obj['rawText'],
    obj['description'],
  ]
    .map((v) => String(v ?? '').trim())
    .filter(Boolean);

  // Combine tags/labels array if present
  const tagsList = [
    ...(Array.isArray(obj['tags']) ? obj['tags'] : []),
    ...(Array.isArray(obj['labels']) ? obj['labels'] : []),
  ]
    .map((t) => (typeof t === 'string' ? t : typeof t === 'object' && t ? String((t as Record<string, unknown>)['name'] || (t as Record<string, unknown>)['label'] || '') : ''))
    .filter(Boolean);

  // Parse the richest formatted contact string if one contains delimiters or key-value fields
  const structuredCandidate =
    formattedCandidates.find((c) => /[|;_\n:]|\s+[-–—/]\s+|\[/.test(c)) ||
    formattedCandidates[0] ||
    '';

  const parsedFromFormat = structuredCandidate
    ? parseFormattedContactString(structuredCandidate, phone, inferredSource)
    : null;

  // Also parse notes separately if notes has key-value or delimiter details not in displayName
  const noteText = String(obj['notes'] || obj['note'] || obj['catatan'] || obj['description'] || '').trim();
  const parsedFromNotes =
    noteText && noteText !== structuredCandidate
      ? parseFormattedContactString(noteText, phone, inferredSource)
      : null;

  const explicitStudentName = String(
    obj['namaSiswa'] ||
      obj['namaAnak'] ||
      obj['studentName'] ||
      obj['childName'] ||
      obj['namaPeserta'] ||
      ''
  ).trim();

  // If explicit `nama` or `name` is provided without delimiters, treat it as student name
  const plainName = String(obj['nama'] || obj['name'] || obj['fullName'] || '').trim();
  const plainNameHasFormat = /[|;_\n:]|\s+[-–—/]\s+|\[/.test(plainName);

  const resolvedNameRaw =
    explicitStudentName ||
    (parsedFromFormat?.namaAnak && !GENERIC_PLACEHOLDER_NAMES.has(parsedFromFormat.namaAnak.toLowerCase())
      ? parsedFromFormat.namaAnak
      : '') ||
    (parsedFromNotes?.namaAnak && !GENERIC_PLACEHOLDER_NAMES.has(parsedFromNotes.namaAnak.toLowerCase())
      ? parsedFromNotes.namaAnak
      : '') ||
    (!plainNameHasFormat ? cleanPrefixNoise(plainName) : '');

  const idPeserta = String(
    obj['idPeserta'] ||
      obj['idSiswa'] ||
      (typeof obj['id'] === 'string' && !obj['id'].includes('@') ? obj['id'] : '') ||
      ''
  ).trim();
  const tokenAkses = String(obj['tokenAkses'] || obj['token'] || parsedFromFormat?.tokenAkses || '')
    .trim()
    .toUpperCase();

  const finalPhone = phone || parsedFromFormat?.noWa || parsedFromNotes?.noWa || '';
  const finalName = resolvedNameRaw.trim().toUpperCase();

  if (!finalName && !idPeserta && !tokenAkses && !finalPhone) {
    return null;
  }

  // Resolve explicit subjects (string or string[])
  const rawMapelField =
    obj['bidang'] ??
    obj['pilihanMapel'] ??
    obj['mataPelajaran'] ??
    obj['mapel'] ??
    obj['subjects'] ??
    obj['subject'] ??
    obj['bidangLomba'];
  let explicitSubjects: string[] = [];
  if (Array.isArray(rawMapelField)) {
    explicitSubjects = rawMapelField
      .flatMap((m) => parseStudentSubjects(String(m ?? '')))
      .filter(Boolean);
  } else if (typeof rawMapelField === 'string' && rawMapelField.trim()) {
    explicitSubjects = parseStudentSubjects(rawMapelField);
  }

  const allSubjects = Array.from(
    new Set([
      ...explicitSubjects,
      ...(parsedFromFormat?.pilihanMapel ? parseStudentSubjects(parsedFromFormat.pilihanMapel) : []),
      ...(parsedFromNotes?.pilihanMapel ? parseStudentSubjects(parsedFromNotes.pilihanMapel) : []),
      ...extractSubjectsFromText(tagsList.join(' ')),
    ])
  );

  // Resolve school
  const explicitSchool = String(
    obj['sekolah'] || obj['namaSekolah'] || obj['school'] || obj['asalSekolah'] || obj['instansi'] || ''
  ).trim();
  const resolvedSchool =
    explicitSchool || parsedFromFormat?.namaSekolah || parsedFromNotes?.namaSekolah || '';

  // Resolve category
  const rawKat = String(
    obj['jenjangKelas'] || obj['kategoriKelas'] || obj['kategori'] || obj['jenjang'] || obj['kelas'] || ''
  ).trim();
  const resolvedKategori =
    (rawKat ? detectCategoryFromText(rawKat) || rawKat : undefined) ||
    parsedFromFormat?.kategoriKelas ||
    parsedFromNotes?.kategoriKelas ||
    detectCategoryFromText(resolvedSchool) ||
    detectCategoryFromText(tagsList.join(' '));

  // Resolve guardian, city, address, email, nisn
  const resolvedWali = String(
    obj['namaWali'] ||
      obj['parentName'] ||
      obj['guardianName'] ||
      obj['wali'] ||
      obj['orangTua'] ||
      parsedFromFormat?.namaWali ||
      parsedFromNotes?.namaWali ||
      ''
  )
    .trim()
    .toUpperCase();

  const resolvedKota = String(
    obj['kota'] ||
      obj['city'] ||
      obj['kabupaten'] ||
      obj['asalKota'] ||
      obj['domisili'] ||
      parsedFromFormat?.kota ||
      parsedFromNotes?.kota ||
      ''
  )
    .trim()
    .toUpperCase();

  const resolvedAlamat = String(
    obj['alamat'] || obj['address'] || parsedFromFormat?.alamat || parsedFromNotes?.alamat || ''
  ).trim();

  const resolvedEmail = String(
    obj['emailWali'] || obj['email'] || parsedFromFormat?.emailWali || parsedFromNotes?.emailWali || ''
  ).trim();

  const resolvedNisn = String(
    obj['nisn'] || obj['nomorInduk'] || obj['noInduk'] || parsedFromFormat?.nisn || parsedFromNotes?.nisn || ''
  )
    .replace(/[^0-9]/g, '')
    .trim();

  const resolvedTimestamp = String(
    obj['waktuDaftar'] ||
      obj['timestampDaftar'] ||
      obj['registeredAt'] ||
      obj['createdAt'] ||
      obj['created_at'] ||
      ''
  ).trim();

  const rawTiketPerMapel =
    obj['tiketFinalPerMapel'] && typeof obj['tiketFinalPerMapel'] === 'object' && !Array.isArray(obj['tiketFinalPerMapel'])
      ? (obj['tiketFinalPerMapel'] as Record<string, FinalTicketState>)
      : undefined;

  const noteSummary =
    structuredCandidate && inferredSource === 'KONTAK_TERSIMPAN'
      ? structuredCandidate.slice(0, 300)
      : noteText
        ? noteText.slice(0, 300)
        : undefined;

  return {
    idPeserta: idPeserta || undefined,
    idSiswa: idPeserta || undefined,
    tokenAkses: tokenAkses || undefined,
    namaSiswa: finalName || (finalPhone ? `PESERTA WA ${finalPhone.slice(-4)}` : ''),
    namaAnak: finalName || (finalPhone ? `PESERTA WA ${finalPhone.slice(-4)}` : ''),
    namaWali: resolvedWali || undefined,
    nomorWa: finalPhone,
    noWa: finalPhone,
    emailWali: resolvedEmail || undefined,
    sekolah: resolvedSchool || undefined,
    namaSekolah: resolvedSchool || undefined,
    alamat: resolvedAlamat || undefined,
    kota: resolvedKota || undefined,
    jenjangKelas: resolvedKategori || undefined,
    kategoriKelas: resolvedKategori || undefined,
    bidang: allSubjects.length > 0 ? allSubjects.join(', ') : undefined,
    pilihanMapel: allSubjects.length > 0 ? allSubjects.join(', ') : undefined,
    nisn: resolvedNisn || undefined,
    waktuDaftar: resolvedTimestamp || undefined,
    timestampDaftar: resolvedTimestamp || undefined,
    statusTiketFinal:
      typeof obj['statusTiketFinal'] === 'string'
        ? obj['statusTiketFinal']
        : parsedFromFormat?.statusTiketFinal,
    statusPendaftaran:
      typeof obj['statusPendaftaran'] === 'string' ? obj['statusPendaftaran'] : undefined,
    ticketFinalLunas:
      typeof obj['ticketFinalLunas'] === 'boolean' ? obj['ticketFinalLunas'] : undefined,
    tiketFinalPerMapel: rawTiketPerMapel,
    kuotaTerpakai: Number.isFinite(Number(obj['kuotaTerpakai'])) ? Number(obj['kuotaTerpakai']) : undefined,
    batasKuota: Number.isFinite(Number(obj['batasKuota'])) ? Number(obj['batasKuota']) : undefined,
    sumberDaftar: inferredSource,
    catatanKontak: noteSummary,
    _hasExplicitMapel: allSubjects.length > 0,
    _hasExplicitKategori: Boolean(resolvedKategori),
  };
}

/**
 * Parses a plain-text batch of formatted saved contacts:
 * - vCard blocks (`BEGIN:VCARD` ... `END:VCARD`)
 * - Multi-line key-value blocks separated by blank lines (`Nama: ...\nWA: ...`)
 * - Line-by-line formatted contacts (`OSN - Nama - Sekolah - Mapel - 0812...`)
 */
export function parseFormattedContactsText(
  rawText: string,
  defaultSource: ParticipantRegistrationSource = 'KONTAK_TERSIMPAN'
): NormalizedBotParticipant[] {
  const text = String(rawText || '').trim();
  if (!text) return [];

  const results: NormalizedBotParticipant[] = [];

  // 1) vCard format support
  if (/BEGIN:VCARD/i.test(text)) {
    const cards = text.split(/END:VCARD/i);
    for (const card of cards) {
      if (results.length >= MAX_PARSE_ITEMS) break;
      const fnMatch = card.match(/^FN(?:;[^:]*)?:(.+)$/im);
      const telMatch = card.match(/^TEL(?:;[^:]*)?:(.+)$/im);
      const noteMatch = card.match(/^NOTE(?:;[^:]*)?:(.+)$/im);
      const fn = fnMatch ? fnMatch[1].trim() : '';
      const tel = telMatch ? telMatch[1].trim() : '';
      const note = noteMatch ? noteMatch[1].trim() : '';
      if (!fn && !tel) continue;
      const combined = note ? `${fn} | ${note}` : fn;
      const parsed = parseFormattedContactString(combined, tel, defaultSource);
      if (parsed) results.push(parsed);
    }
    return results;
  }

  // 2) Check if input consists of blank-line separated Key: Value blocks
  const blocks = text.split(/\r?\n\s*\r?\n+/).map((b) => b.trim()).filter(Boolean);
  const looksLikeKvBlocks =
    blocks.length > 0 &&
    blocks.some((b) => /^\s*(?:[*•-]\s*)?(?:nama|nama\s*anak|nama\s*siswa|peserta)\s*[:=]/im.test(b));

  if (looksLikeKvBlocks) {
    for (const block of blocks) {
      if (results.length >= MAX_PARSE_ITEMS) break;
      const parsed = parseFormattedContactString(block, '', defaultSource);
      if (parsed) results.push(parsed);
    }
    return results;
  }

  // 3) Line-by-line formatted contacts (skip CSV header lines)
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (let i = 0; i < lines.length && results.length < MAX_PARSE_ITEMS; i++) {
    const line = lines[i];
    // Skip obvious header line
    if (i === 0 && /^(?:no[,;\t|]\s*)?(?:nama|name|peserta)[,;\t|].*(?:wa|phone|sekolah|mapel)/i.test(line)) {
      continue;
    }
    // Strip leading numbering like "1. " or "12) "
    const cleanedLine = line.replace(/^\d{1,4}[.)]\s+/, '').trim();
    const parsed = parseFormattedContactString(cleanedLine, '', defaultSource);
    if (parsed) results.push(parsed);
  }
  return results;
}

/**
 * Extracts and combines ALL participant records from an inbound or pulled payload
 * coming from OSN Bot & Command Center — never dropping manual registrations,
 * automated registrations, or formatted saved contacts even when all coexist in one payload.
 */
export function extractAllBotParticipantsFromPayload(rawBody: unknown): {
  participants: NormalizedBotParticipant[];
  sourceCounts: {
    manual: number;
    otomatis: number;
    kontakTersimpan: number;
    cbtPortal: number;
  };
} {
  const collected: NormalizedBotParticipant[] = [];

  const pushRecord = (item: unknown, source: ParticipantRegistrationSource) => {
    if (collected.length >= MAX_PARSE_ITEMS) return;
    const parsed = parseFormattedSavedContact(item, source);
    if (parsed) {
      collected.push(parsed);
    }
  };

  const pushArray = (arr: unknown, source: ParticipantRegistrationSource) => {
    if (!Array.isArray(arr)) return;
    for (const item of arr) {
      if (collected.length >= MAX_PARSE_ITEMS) break;
      pushRecord(item, source);
    }
  };

  if (typeof rawBody === 'string') {
    const trimmed = rawBody.trim();
    if (trimmed) {
      try {
        const maybeJson = JSON.parse(trimmed);
        return extractAllBotParticipantsFromPayload(maybeJson);
      } catch {
        const parsedLines = parseFormattedContactsText(trimmed, 'KONTAK_TERSIMPAN');
        for (const p of parsedLines) collected.push(p);
      }
    }
  } else if (Array.isArray(rawBody)) {
    pushArray(rawBody, 'OTOMATIS');
  } else if (rawBody && typeof rawBody === 'object') {
    const root = rawBody as Record<string, unknown>;
    const containers: Record<string, unknown>[] = [root];

    for (const nestedKey of ['data', 'payload', 'database', 'state', 'syncData']) {
      const candidate = root[nestedKey];
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        containers.push(candidate as Record<string, unknown>);
      }
    }

    const manualKeys = [
      'manualParticipants',
      'manualRegistrations',
      'pendaftaranManual',
      'manual_registrations',
      'manualEntries',
      'manual',
    ];
    const autoKeys = [
      'autoParticipants',
      'autoRegistrations',
      'pendaftaranOtomatis',
      'auto_registrations',
      'botRegistrations',
      'botParticipants',
      'registrations',
      'pendaftaran',
      'pendaftar',
      'otomatis',
      'auto',
    ];
    const contactKeys = [
      'savedContacts',
      'saved_contacts',
      'formattedContacts',
      'kontakTersimpan',
      'waContacts',
      'whatsappContacts',
      'contacts',
      'kontak',
      'phonebook',
      'leads',
      'customers',
      'contactList',
    ];
    const generalKeys = [
      'participants',
      'students',
      'peserta',
      'allParticipants',
      'allStudents',
      'registeredParticipants',
      'pesertaTerdaftar',
      'examinedParticipants',
      'pesertaUjian',
      'pesertaSudahUjian',
      'sudahUjian',
      'unexaminedParticipants',
      'pesertaBelumUjian',
      'records',
      'items',
    ];
    const textKeys = ['formattedContactsText', 'contactsText', 'rawContacts', 'contactsRaw', 'rawText', 'text'];

    for (const box of containers) {
      for (const k of manualKeys) pushArray(box[k], 'MANUAL');
      for (const k of autoKeys) pushArray(box[k], 'OTOMATIS');
      for (const k of contactKeys) pushArray(box[k], 'KONTAK_TERSIMPAN');
      for (const k of generalKeys) pushArray(box[k], 'OTOMATIS');
      for (const tk of textKeys) {
        if (typeof box[tk] === 'string' && String(box[tk]).trim()) {
          for (const p of parseFormattedContactsText(String(box[tk]), 'KONTAK_TERSIMPAN')) {
            if (collected.length < MAX_PARSE_ITEMS) collected.push(p);
          }
        }
      }
    }

    // Single-object push fallback (e.g. single registration or single saved contact webhook)
    if (
      collected.length === 0 &&
      (root['namaSiswa'] ||
        root['namaAnak'] ||
        root['idPeserta'] ||
        root['tokenAkses'] ||
        root['savedName'] ||
        root['formattedName'] ||
        root['contactName'] ||
        root['displayName'] ||
        root['noWa'] ||
        root['nomorWa'] ||
        root['phone'] ||
        root['jid'])
    ) {
      pushRecord(root, 'OTOMATIS');
    }
  }

  const sourceCounts = {
    manual: 0,
    otomatis: 0,
    kontakTersimpan: 0,
    cbtPortal: 0,
  };
  for (const p of collected) {
    if (p.sumberDaftar === 'MANUAL') sourceCounts.manual++;
    else if (p.sumberDaftar === 'KONTAK_TERSIMPAN') sourceCounts.kontakTersimpan++;
    else if (p.sumberDaftar === 'CBT_PORTAL') sourceCounts.cbtPortal++;
    else sourceCounts.otomatis++;
  }

  return { participants: collected, sourceCounts };
}

/**
 * Non-destructively merges existing and incoming subjects so multi-mapel
 * registrations are always preserved and never wiped out by partial updates.
 */
export function mergeStudentSubjectsNonDestructive(
  existingPilihanMapel: string,
  incomingPilihanMapel?: string,
  hasExplicitIncomingMapel = true
): string {
  const existingSubjects = parseStudentSubjects(existingPilihanMapel);
  if (!incomingPilihanMapel || !incomingPilihanMapel.trim() || !hasExplicitIncomingMapel) {
    return existingSubjects.join(', ');
  }
  const incomingSubjects = parseStudentSubjects(incomingPilihanMapel);
  const merged: string[] = [...existingSubjects];
  for (const subj of incomingSubjects) {
    if (!merged.includes(subj)) {
      merged.push(subj);
    }
  }
  return merged.join(', ');
}

/**
 * Synchronizes per-mapel quota and final ticket maps for a student whenever
 * subjects or final ticket state changes during external sync.
 */
export function ensureStudentPerMapelMaps(student: Student): Student {
  const quotaMap = getQuotaMapForStudent(student);
  const ticketMap = getFinalTicketMapForStudent(student);
  return {
    ...student,
    kuotaPerMapel: quotaMap,
    tiketFinalPerMapel: ticketMap,
  };
}

export function buildSyncedSourceBreakdown(students: Student[]): {
  total: number;
  manual: number;
  otomatis: number;
  kontakTersimpan: number;
  cbtPortal: number;
} {
  let manual = 0;
  let otomatis = 0;
  let kontakTersimpan = 0;
  let cbtPortal = 0;
  for (const s of students) {
    if (s.sumberDaftar === 'MANUAL') manual++;
    else if (s.sumberDaftar === 'OTOMATIS') otomatis++;
    else if (s.sumberDaftar === 'KONTAK_TERSIMPAN') kontakTersimpan++;
    else cbtPortal++;
  }
  return {
    total: students.length,
    manual,
    otomatis,
    kontakTersimpan,
    cbtPortal,
  };
}

function normalizeExamStageName(raw: unknown): string {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'Babak Penyisihan';
  if (s.includes('simulasi') || s.includes('latihan') || s.includes('tryout')) return 'Simulasi Ujian';
  if (s.includes('final')) return 'Babak Final';
  if (s.includes('penyisihan') || s.includes('seleksi') || s.includes('prelim')) return 'Babak Penyisihan';
  return String(raw).trim();
}

function toFiniteScore(val: unknown): number | null {
  if (val === undefined || val === null || String(val).trim() === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  return Math.min(100, Math.max(0, Math.round(n)));
}

function normalizeInlineResultRecord(
  raw: Record<string, unknown>,
  fallbackParent?: Record<string, unknown>,
  fallbackStage?: string
): Record<string, unknown> | null {
  const parent = fallbackParent || {};
  const namaAnak = String(
    raw['namaAnak'] ||
      raw['namaSiswa'] ||
      raw['namaPeserta'] ||
      raw['nama'] ||
      raw['fullName'] ||
      raw['studentName'] ||
      parent['namaAnak'] ||
      parent['namaSiswa'] ||
      parent['namaPeserta'] ||
      parent['nama'] ||
      parent['fullName'] ||
      ''
  )
    .trim()
    .toUpperCase();
  const tokenAkses = String(
    raw['tokenAkses'] || raw['token'] || parent['tokenAkses'] || parent['token'] || ''
  )
    .trim()
    .toUpperCase();
  const phone = extractPhoneFromAnyField(
    raw['noWa'] ||
      raw['nomorWa'] ||
      raw['wa'] ||
      raw['phone'] ||
      raw['jid'] ||
      parent['noWa'] ||
      parent['nomorWa'] ||
      parent['wa'] ||
      parent['phone'] ||
      parent['jid']
  );

  if (!namaAnak && !tokenAkses && !phone) return null;

  const nilaiVal = toFiniteScore(
    raw['nilaiAkhir'] ?? raw['nilai'] ?? raw['skor'] ?? raw['score'] ?? raw['finalScore']
  );
  const rawBenar = raw['totalBenar'] ?? raw['benar'] ?? raw['correct'];
  const hasBenar = rawBenar !== undefined && rawBenar !== null && String(rawBenar).trim() !== '' && Number.isFinite(Number(rawBenar));
  const rawSalah = raw['totalSalah'] ?? raw['salah'] ?? raw['wrong'];
  const hasSalah = rawSalah !== undefined && rawSalah !== null && String(rawSalah).trim() !== '' && Number.isFinite(Number(rawSalah));

  if (nilaiVal === null && !hasBenar && !raw['sudahUjian'] && !raw['idHasil']) {
    return null;
  }

  const rawSekolah = String(
    raw['namaSekolah'] ||
      raw['sekolah'] ||
      raw['asalSekolah'] ||
      raw['school'] ||
      parent['namaSekolah'] ||
      parent['sekolah'] ||
      parent['asalSekolah'] ||
      parent['school'] ||
      'Sekolah Peserta'
  ).trim();
  const rawKat = String(
    raw['kategoriKelas'] ||
      raw['jenjangKelas'] ||
      raw['kategori'] ||
      raw['jenjang'] ||
      parent['kategoriKelas'] ||
      parent['jenjangKelas'] ||
      parent['kategori'] ||
      parent['jenjang'] ||
      ''
  ).trim();
  const kategoriKelas =
    detectCategoryFromText(rawKat) || detectCategoryFromText(rawSekolah) || rawKat || 'KATEGORI B (SD/MI)';

  const rawMapel = String(
    raw['mataPelajaran'] ||
      raw['mapel'] ||
      raw['bidang'] ||
      raw['subject'] ||
      parent['mataPelajaran'] ||
      parent['pilihanMapel'] ||
      parent['mapel'] ||
      parent['bidang'] ||
      'Matematika'
  ).trim();
  const parsedMapels = parseStudentSubjects(rawMapel);
  const mataPelajaran = parsedMapels[0] || canonicalizeSubjectKey(rawMapel);

  const jenisUjian = normalizeExamStageName(
    raw['jenisUjian'] || raw['babak'] || raw['stage'] || raw['tahap'] || fallbackStage || 'Babak Penyisihan'
  );
  const timestamp = String(
    raw['timestamp'] ||
      raw['waktuSelesai'] ||
      raw['submittedAt'] ||
      raw['completedAt'] ||
      raw['createdAt'] ||
      raw['waktu'] ||
      ''
  ).trim();

  const totalBenar = hasBenar
    ? Math.min(20, Math.max(0, Math.round(Number(rawBenar))))
    : nilaiVal !== null
      ? Math.min(20, Math.max(0, Math.round(nilaiVal / 5)))
      : 0;
  const totalSalah = hasSalah
    ? Math.max(0, Math.round(Number(rawSalah)))
    : Math.max(0, 20 - totalBenar);
  const nilaiAkhir = nilaiVal !== null ? nilaiVal : Math.round((totalBenar / 20) * 100);

  const predikatVal =
    String(
      raw['predikatJuaraFinal'] || raw['predikatJuara'] || raw['juara'] || parent['predikatJuaraFinal'] || ''
    ).trim() || undefined;

  return {
    idHasil: String(raw['idHasil'] || raw['resultId'] || raw['id'] || '').trim() || undefined,
    timestamp: timestamp || new Date().toISOString().replace('T', ' ').slice(0, 19),
    tokenAkses: tokenAkses || '',
    namaAnak: namaAnak || (phone ? `PESERTA ${phone.slice(-4)}` : ''),
    namaSekolah: rawSekolah || 'Sekolah Peserta',
    kota: String(raw['kota'] || parent['kota'] || 'INDONESIA').trim().toUpperCase(),
    kategoriKelas,
    jenisUjian,
    mataPelajaran,
    nilaiAkhir,
    totalBenar,
    totalSalah,
    waktuDetik: Number.isFinite(Number(raw['waktuDetik'] ?? raw['durasiDetik']))
      ? Number(raw['waktuDetik'] ?? raw['durasiDetik'])
      : 0,
    pelanggaranTab: Number.isFinite(Number(raw['pelanggaranTab']))
      ? Number(raw['pelanggaranTab'])
      : 0,
    namaWali: String(raw['namaWali'] || parent['namaWali'] || '').trim().toUpperCase() || undefined,
    noWa: phone || undefined,
    statusTiketFinal: String(raw['statusTiketFinal'] || parent['statusTiketFinal'] || '').trim() || undefined,
    predikatJuara: predikatVal,
    predikatJuaraFinal: predikatVal,
  };
}

/**
 * Extracts ALL exam results and examined participant scores from EVERY recognized
 * array and inline participant score field in an OSN Bot & Command Center payload
 * so zero exam-takers are ever missed.
 */
export function extractAllExamResultsFromPayload(rawBody: unknown): Record<string, unknown>[] {
  if (!rawBody || typeof rawBody !== 'object') return [];
  if (Array.isArray(rawBody)) {
    const fromArr: Record<string, unknown>[] = [];
    for (const item of rawBody) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const rec = normalizeInlineResultRecord(item as Record<string, unknown>);
        if (rec) fromArr.push(rec);
      }
    }
    return fromArr;
  }

  const root = rawBody as Record<string, unknown>;
  const containers: Record<string, unknown>[] = [root];
  for (const nestedKey of ['data', 'payload', 'database', 'state', 'syncData', 'export']) {
    const candidate = root[nestedKey];
    if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
      containers.push(candidate as Record<string, unknown>);
    }
  }

  const collected: Record<string, unknown>[] = [];
  const pushResultArray = (arr: unknown, fallbackStage?: string) => {
    if (!Array.isArray(arr)) return;
    for (const item of arr) {
      if (collected.length >= MAX_PARSE_ITEMS) break;
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const normalized = normalizeInlineResultRecord(item as Record<string, unknown>, undefined, fallbackStage);
      if (normalized) collected.push(normalized);
    }
  };

  const resultKeys: [string, string | undefined][] = [
    ['results', undefined],
    ['examResults', undefined],
    ['hasilUjian', undefined],
    ['hasil', undefined],
    ['rekapNilai', undefined],
    ['rekapitulasi', undefined],
    ['scores', undefined],
    ['examHistory', undefined],
    ['completedExams', undefined],
    ['examinedParticipants', undefined],
    ['pesertaUjian', undefined],
    ['pesertaSudahUjian', undefined],
    ['sudahUjian', undefined],
    ['leaderboard', undefined],
    ['winners', 'Babak Final'],
    ['juara', 'Babak Final'],
    ['simulasiResults', 'Simulasi Ujian'],
    ['penyisihanResults', 'Babak Penyisihan'],
    ['finalResults', 'Babak Final'],
  ];

  const participantArrayKeys = [
    'participants',
    'students',
    'peserta',
    'allParticipants',
    'allStudents',
    'registeredParticipants',
    'pesertaTerdaftar',
    'manualParticipants',
    'manualRegistrations',
    'autoParticipants',
    'autoRegistrations',
    'registrations',
  ];

  for (const box of containers) {
    for (const [k, stage] of resultKeys) {
      pushResultArray(box[k], stage);
    }

    // Also inspect inline exam history / inline scores inside participant records
    for (const pk of participantArrayKeys) {
      const arr = box[pk];
      if (!Array.isArray(arr)) continue;
      for (const rawItem of arr) {
        if (collected.length >= MAX_PARSE_ITEMS) break;
        if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) continue;
        const pObj = rawItem as Record<string, unknown>;

        // Inline nested arrays like participant.hasilUjian / participant.examResults / participant.riwayatUjian
        let foundNested = false;
        for (const subKey of ['hasilUjian', 'examResults', 'results', 'exams', 'riwayatUjian', 'scores']) {
          const subArr = pObj[subKey];
          if (Array.isArray(subArr) && subArr.length > 0) {
            foundNested = true;
            for (const sub of subArr) {
              if (sub && typeof sub === 'object' && !Array.isArray(sub)) {
                const normSub = normalizeInlineResultRecord(sub as Record<string, unknown>, pObj);
                if (normSub) collected.push(normSub);
              }
            }
          }
        }
        if (foundNested) continue;

        // Inline per-stage scores like nilaiSimulasi, nilaiPenyisihan, nilaiFinal
        const stageFields: [string, string][] = [
          ['nilaiSimulasi', 'Simulasi Ujian'],
          ['skorSimulasi', 'Simulasi Ujian'],
          ['nilaiPenyisihan', 'Babak Penyisihan'],
          ['skorPenyisihan', 'Babak Penyisihan'],
          ['nilaiFinal', 'Babak Final'],
          ['skorFinal', 'Babak Final'],
        ];
        let foundStageScore = false;
        for (const [field, stageLabel] of stageFields) {
          const sc = toFiniteScore(pObj[field]);
          if (sc !== null) {
            foundStageScore = true;
            const normStage = normalizeInlineResultRecord(
              { ...pObj, nilaiAkhir: sc, jenisUjian: stageLabel },
              pObj,
              stageLabel
            );
            if (normStage) collected.push(normStage);
          }
        }
        if (foundStageScore) continue;

        // Generic inline score (nilaiAkhir / nilai / skor) on a participant object
        const genericScore = toFiniteScore(pObj['nilaiAkhir'] ?? pObj['nilai'] ?? pObj['skor'] ?? pObj['score']);
        if (genericScore !== null) {
          const normGeneric = normalizeInlineResultRecord(
            { ...pObj, nilaiAkhir: genericScore },
            pObj,
            String(pObj['jenisUjian'] || pObj['babak'] || 'Babak Penyisihan')
          );
          if (normGeneric) collected.push(normGeneric);
        }
      }
    }
  }

  return collected;
}

/**
 * Synthesizes registered participant entries from every exam result record so
 * any student who already completed an exam in OSN Bot & Command Center is
 * guaranteed to be registered in the CBT student database without exception.
 */
export function synthesizeParticipantsFromExamResults(
  results: unknown[]
): NormalizedBotParticipant[] {
  const dedupMap = new Map<string, NormalizedBotParticipant>();

  for (const raw of results) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const r = raw as Record<string, unknown>;
    const namaAnak = String(
      r['namaAnak'] || r['namaSiswa'] || r['namaPeserta'] || r['nama'] || ''
    )
      .trim()
      .toUpperCase();
    const tokenAkses = String(r['tokenAkses'] || r['token'] || '').trim().toUpperCase();
    const phone = extractPhoneFromAnyField(r['noWa'] || r['nomorWa'] || r['wa'] || r['phone']);

    // Require at least a real participant name or WA number so anonymous token-only result stubs
    // never fabricate phantom nameless student rows
    const isPlaceholderName = !namaAnak || namaAnak === 'PESERTA BOT' || namaAnak === 'PESERTA UJIAN';
    if (isPlaceholderName && !phone) continue;

    const rawSekolah = String(r['namaSekolah'] || r['sekolah'] || r['asalSekolah'] || 'Sekolah Peserta').trim();
    const rawKat = String(r['kategoriKelas'] || r['jenjangKelas'] || r['kategori'] || '').trim();
    const kategori =
      detectCategoryFromText(rawKat) ||
      detectCategoryFromText(rawSekolah) ||
      rawKat ||
      'KATEGORI B (SD/MI)';
    const rawMapel = String(r['mataPelajaran'] || r['mapel'] || r['bidang'] || '').trim();
    const subjects = rawMapel ? parseStudentSubjects(rawMapel) : [];
    const predikat = String(r['predikatJuaraFinal'] || r['predikatJuara'] || '').trim();

    const dedupKey =
      tokenAkses && tokenAkses !== '-'
        ? `tok:${tokenAkses}`
        : phone
          ? `wa:${phone}:${namaAnak || 'anon'}`
          : `name:${namaAnak}:${rawSekolah.toLowerCase()}`;

    const existing = dedupMap.get(dedupKey);
    if (existing) {
      if (subjects.length > 0) {
        const mergedMapel = mergeStudentSubjectsNonDestructive(
          existing.pilihanMapel || existing.bidang || '',
          subjects.join(', '),
          true
        );
        existing.pilihanMapel = mergedMapel;
        existing.bidang = mergedMapel;
        existing._hasExplicitMapel = true;
      }
      if (predikat && !existing.predikatJuaraFinal) {
        existing.predikatJuaraFinal = predikat;
      }
      if (!existing.tokenAkses && tokenAkses && tokenAkses !== '-') {
        existing.tokenAkses = tokenAkses;
      }
      continue;
    }

    dedupMap.set(dedupKey, {
      tokenAkses: tokenAkses && tokenAkses !== '-' ? tokenAkses : undefined,
      namaSiswa: namaAnak || `PESERTA ${phone.slice(-4) || 'UJIAN'}`,
      namaAnak: namaAnak || `PESERTA ${phone.slice(-4) || 'UJIAN'}`,
      namaWali: r['namaWali'] ? String(r['namaWali']).trim().toUpperCase() : undefined,
      nomorWa: phone,
      noWa: phone,
      sekolah: rawSekolah,
      namaSekolah: rawSekolah,
      kota: r['kota'] ? String(r['kota']).trim().toUpperCase() : 'INDONESIA',
      jenjangKelas: kategori,
      kategoriKelas: kategori,
      bidang: subjects.length > 0 ? subjects.join(', ') : undefined,
      pilihanMapel: subjects.length > 0 ? subjects.join(', ') : undefined,
      statusTiketFinal: r['statusTiketFinal'] ? String(r['statusTiketFinal']).trim() : undefined,
      ...(predikat ? { predikatJuaraFinal: predikat } : {}),
      sumberDaftar: 'OTOMATIS',
      _hasExplicitMapel: subjects.length > 0,
      _hasExplicitKategori: Boolean(rawKat || detectCategoryFromText(rawSekolah)),
    });
  }
  return Array.from(dedupMap.values());
}

/**
 * Synchronizes each student's subjects & per-subject official exam quota usage
 * with all merged exam results, and backfills missing tokens on synced results.
 */
export function syncStudentExamUsageFromResults(
  students: Student[],
  results: ExamResult[]
): { students: Student[]; results: ExamResult[] } {
  const normText = (v: unknown) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const normPhone = (v: unknown) => normalizeIndonesianPhone(String(v || ''));

  const nextStudents = students.map((s) => ensureStudentPerMapelMaps({ ...s }));
  const nextResults = results.map((r) => ({ ...r }));

  const findStudentIdx = (r: ExamResult): number => {
    const rTok = String(r.tokenAkses || '').trim().toUpperCase();
    if (rTok && rTok !== '-') {
      const byTok = nextStudents.findIndex((s) => s.tokenAkses.toUpperCase() === rTok);
      if (byTok >= 0) return byTok;
    }
    const rName = normText(r.namaAnak);
    const rPhone = normPhone(r.noWa);
    if (rName && rPhone) {
      const byNamePhone = nextStudents.findIndex(
        (s) => normText(s.namaAnak) === rName && normPhone(s.noWa) === rPhone
      );
      if (byNamePhone >= 0) return byNamePhone;
    }
    if (rName) {
      const rSchool = normText(r.namaSekolah);
      const byNameSchool = nextStudents.findIndex(
        (s) =>
          normText(s.namaAnak) === rName &&
          (rSchool === '' || rSchool === 'sekolah peserta' || normText(s.namaSekolah) === rSchool)
      );
      if (byNameSchool >= 0) return byNameSchool;
    }
    return -1;
  };

  // Count official (non-Simulasi) exam attempts per student per subject
  const usageCounts = new Map<number, Map<string, number>>();
  const seenSubjects = new Map<number, Set<string>>();

  for (let i = 0; i < nextResults.length; i++) {
    const r = nextResults[i];
    const stuIdx = findStudentIdx(r);
    if (stuIdx < 0) continue;

    const stu = nextStudents[stuIdx];
    if (!r.tokenAkses || r.tokenAkses === '-') {
      nextResults[i] = { ...r, tokenAkses: stu.tokenAkses };
    }

    const subj = canonicalizeSubjectKey(r.mataPelajaran || 'Matematika');
    if (!seenSubjects.has(stuIdx)) seenSubjects.set(stuIdx, new Set());
    seenSubjects.get(stuIdx)!.add(subj);

    const isSimulasi = String(r.jenisUjian || '').toLowerCase().includes('simulasi');
    if (!isSimulasi) {
      if (!usageCounts.has(stuIdx)) usageCounts.set(stuIdx, new Map());
      const mapForStu = usageCounts.get(stuIdx)!;
      mapForStu.set(subj, (mapForStu.get(subj) || 0) + 1);
    }
  }

  for (let idx = 0; idx < nextStudents.length; idx++) {
    let stu = nextStudents[idx];
    const extraSubjs = seenSubjects.get(idx);
    if (extraSubjs && extraSubjs.size > 0) {
      const mergedMapel = mergeStudentSubjectsNonDestructive(
        stu.pilihanMapel,
        Array.from(extraSubjs).join(', '),
        true
      );
      if (mergedMapel !== stu.pilihanMapel) {
        stu = ensureStudentPerMapelMaps({ ...stu, pilihanMapel: mergedMapel });
      }
    }

    const counts = usageCounts.get(idx);
    if (counts && counts.size > 0) {
      const quotaMap = { ...getQuotaMapForStudent(stu) };
      for (const [subj, cnt] of counts.entries()) {
        quotaMap[subj] = Math.max(Number(quotaMap[subj]) || 0, cnt);
      }
      const maxUsed = Math.max(
        Number(stu.kuotaTerpakai) || 0,
        ...Object.values(quotaMap).map((v) => Number(v) || 0)
      );
      stu = {
        ...stu,
        kuotaPerMapel: quotaMap,
        kuotaTerpakai: maxUsed,
      };
    }
    nextStudents[idx] = stu;
  }

  return { students: nextStudents, results: nextResults };
}

export function buildExaminedSummary(
  students: Student[],
  results: ExamResult[]
): {
  totalStudents: number;
  totalExamined: number;
  totalUnexamined: number;
  totalResults: number;
} {
  const examinedTokens = new Set<string>();
  const examinedNameKeys = new Set<string>();
  for (const r of results) {
    const tok = String(r.tokenAkses || '').trim().toUpperCase();
    if (tok && tok !== '-') examinedTokens.add(tok);
    const nk = String(r.namaAnak || '').trim().toLowerCase();
    if (nk) examinedNameKeys.add(nk);
  }
  let totalExamined = 0;
  for (const s of students) {
    const tok = String(s.tokenAkses || '').trim().toUpperCase();
    const nk = String(s.namaAnak || '').trim().toLowerCase();
    const hasUsedQuota = Number(s.kuotaTerpakai || 0) > 0;
    if ((tok && examinedTokens.has(tok)) || (nk && examinedNameKeys.has(nk)) || hasUsedQuota) {
      totalExamined++;
    }
  }
  return {
    totalStudents: students.length,
    totalExamined,
    totalUnexamined: Math.max(0, students.length - totalExamined),
    totalResults: results.length,
  };
}

