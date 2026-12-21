export interface SpeechQuestionLike {
  idSoal?: string;
  mataPelajaran?: string | null;
  teksStimulus?: string | null;
  teksSoal?: string | null;
  pilihanA?: string | null;
  pilihanB?: string | null;
  pilihanC?: string | null;
  pilihanD?: string | null;
}

export interface BuiltQuestionSpeech {
  isEnglish: boolean;
  lang: 'id-ID' | 'en-US';
  rate: number;
  pitch: number;
  chunks: string[];
}

export interface ExamReceiptLike {
  idHasil?: string | null;
  timestamp?: string | null;
  tokenAkses?: string | null;
  namaAnak?: string | null;
  namaSekolah?: string | null;
  kota?: string | null;
  kategoriKelas?: string | null;
  jenisUjian?: string | null;
  mataPelajaran?: string | null;
  waktuDetik?: number | null;
  statusTiketFinal?: string | null;
}

export function isEnglishQuestion(mataPelajaran?: string | null): boolean {
  const subject = String(mataPelajaran || '').toLowerCase();
  return subject.includes('inggris') || subject.includes('english');
}

function decodeCommonHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, ' & ')
    .replace(/&lt;/gi, ' < ')
    .replace(/&gt;/gi, ' > ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&times;/gi, '×')
    .replace(/&divide;/gi, '÷')
    .replace(/&minus;/gi, '−')
    .replace(/&plusmn;/gi, '±')
    .replace(/&le;/gi, '≤')
    .replace(/&ge;/gi, '≥')
    .replace(/&ne;/gi, '≠')
    .replace(/&deg;/gi, '°')
    .replace(/&pi;/gi, 'π')
    .replace(/&sup2;/gi, '²')
    .replace(/&sup3;/gi, '³')
    .replace(/&radic;/gi, '√')
    .replace(/&rarr;/gi, '→')
    .replace(/&mdash;|&ndash;/gi, ' ')
    .replace(/&hellip;/gi, '...')
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n >= 32 && n <= 126 ? String.fromCharCode(n) : ' ';
    });
}

export function normalizeTextForSpeech(raw: string | null | undefined, isEnglish: boolean): string {
  if (!raw) return '';

  let text = String(raw);

  // Convert line-breaking HTML tags to gentle pauses before stripping other tags
  text = text.replace(/<\s*(br|\/p|\/div|\/li|\/tr)\s*\/?>/gi, '. ');
  text = text.replace(/<[^>]+>/g, ' ');

  text = decodeCommonHtmlEntities(text);

  // Replace common fill-in-the-blank markers with spoken equivalents
  const blankWord = isEnglish ? 'blank' : 'titik-titik';
  text = text.replace(/_{2,}/g, ` ${blankWord} `);
  text = text.replace(/\.{3,}|…/g, ` ${blankWord} `);

  // Replace common math & science symbols with natural spoken phrases
  const replacements: [RegExp, string][] = isEnglish
    ? [
        [/≤/g, ' less than or equal to '],
        [/≥/g, ' greater than or equal to '],
        [/≠/g, ' not equal to '],
        [/±/g, ' plus or minus '],
        [/×/g, ' times '],
        [/÷/g, ' divided by '],
        [/−/g, ' minus '],
        [/°\s*C\b/gi, ' degrees Celsius '],
        [/°\s*F\b/gi, ' degrees Fahrenheit '],
        [/°/g, ' degrees '],
        [/√\s*\(([^)]+)\)/g, ' square root of $1 '],
        [/√\s*([a-zA-Z0-9]+)/g, ' square root of $1 '],
        [/√/g, ' square root '],
        [/π/g, ' pi '],
        [/²/g, ' squared '],
        [/³/g, ' cubed '],
        [/→|=>/g, ' leads to '],
        [/=/g, ' equals '],
        [/\+/g, ' plus '],
        [/(\d)\s*%/g, '$1 percent'],
        [/&/g, ' and '],
        [/\b1\/2\b/g, ' one half '],
        [/\b1\/4\b/g, ' one quarter '],
        [/\b3\/4\b/g, ' three quarters '],
        [/\b(\d+)\/(\d+)\b/g, ' $1 over $2 '],
        [/</g, ' less than '],
        [/>/g, ' greater than '],
      ]
    : [
        [/≤/g, ' kurang dari atau sama dengan '],
        [/≥/g, ' lebih dari atau sama dengan '],
        [/≠/g, ' tidak sama dengan '],
        [/±/g, ' plus minus '],
        [/×/g, ' kali '],
        [/÷/g, ' bagi '],
        [/−/g, ' kurang '],
        [/°\s*C\b/gi, ' derajat Celsius '],
        [/°\s*F\b/gi, ' derajat Fahrenheit '],
        [/°/g, ' derajat '],
        [/√\s*\(([^)]+)\)/g, ' akar dari $1 '],
        [/√\s*([a-zA-Z0-9]+)/g, ' akar $1 '],
        [/√/g, ' akar '],
        [/π/g, ' pi '],
        [/²/g, ' kuadrat '],
        [/³/g, ' pangkat tiga '],
        [/→|=>/g, ' menjadi '],
        [/=/g, ' sama dengan '],
        [/\+/g, ' tambah '],
        [/(\d)\s*%/g, '$1 persen'],
        [/&/g, ' dan '],
        [/\b1\/2\b/g, ' setengah '],
        [/\b1\/4\b/g, ' seperempat '],
        [/\b3\/4\b/g, ' tiga perempat '],
        [/\b(\d+)\/(\d+)\b/g, ' $1 per $2 '],
        [/</g, ' kurang dari '],
        [/>/g, ' lebih dari '],
      ];

  for (const [pattern, replacement] of replacements) {
    text = text.replace(pattern, replacement);
  }

  // Strip decorative symbols/emojis while preserving letters, numbers, accents, and punctuation
  text = text.replace(/[\u200B-\u200D\uFEFF]/g, '');
  text = text.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ');

  // Normalize punctuation spacing and collapse whitespace
  text = text
    .replace(/\r?\n+/g, '. ')
    .replace(/\s*\.\s*\./g, '.')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,.;:!?])([^\s0-9.,;:!?])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .replace(/^[.,;:\s-]+|[;\s]+$/g, '')
    .trim();

  return text;
}

function splitLongSegment(segment: string, maxChunkLength: number): string[] {
  const clean = segment.trim();
  if (!clean) return [];
  if (clean.length <= maxChunkLength) return [clean];

  // Try splitting on comma/colon clauses first
  const clauseParts = clean.split(/(?<=[,:;])\s+/);
  if (clauseParts.length > 1) {
    const out: string[] = [];
    let current = '';
    for (const part of clauseParts) {
      const candidate = current ? `${current} ${part}` : part;
      if (candidate.length <= maxChunkLength) {
        current = candidate;
      } else {
        if (current) out.push(current.trim());
        if (part.length <= maxChunkLength) {
          current = part;
        } else {
          out.push(...splitByWords(part, maxChunkLength));
          current = '';
        }
      }
    }
    if (current) out.push(current.trim());
    return out;
  }

  return splitByWords(clean, maxChunkLength);
}

function splitByWords(segment: string, maxChunkLength: number): string[] {
  const words = segment.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChunkLength) {
      current = candidate;
    } else {
      if (current) out.push(current.trim());
      current = word;
    }
  }
  if (current) out.push(current.trim());
  return out;
}

export function splitTextIntoSpeechChunks(text: string, maxChunkLength = 180): string[] {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxChunkLength) return [clean];

  const sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length <= maxChunkLength) {
      current = candidate;
    } else {
      if (current) chunks.push(current.trim());
      if (sentence.length <= maxChunkLength) {
        current = sentence;
      } else {
        chunks.push(...splitLongSegment(sentence, maxChunkLength));
        current = '';
      }
    }
  }
  if (current) chunks.push(current.trim());
  return chunks.filter(Boolean);
}

export function buildQuestionSpeechChunks(
  q: SpeechQuestionLike,
  nomor: number,
  maxChunkLength = 180
): BuiltQuestionSpeech {
  const isEnglish = isEnglishQuestion(q.mataPelajaran);
  const lang: 'id-ID' | 'en-US' = isEnglish ? 'en-US' : 'id-ID';
  const rate = isEnglish ? 0.98 : 1.02;
  const pitch = isEnglish ? 1.02 : 1.06;

  const segments: string[] = [];
  segments.push(isEnglish ? `Question number ${nomor}.` : `Soal nomor ${nomor}.`);

  const stimulus = normalizeTextForSpeech(q.teksStimulus, isEnglish);
  if (stimulus) {
    segments.push(isEnglish ? `Reading passage: ${stimulus}.` : `Stimulus bacaan: ${stimulus}.`);
  }

  const soalText = normalizeTextForSpeech(q.teksSoal, isEnglish);
  if (soalText) {
    segments.push(isEnglish ? `Question: ${soalText}.` : `Pertanyaan: ${soalText}.`);
  }

  const optionEntries: [string, string | null | undefined][] = [
    ['A', q.pilihanA],
    ['B', q.pilihanB],
    ['C', q.pilihanC],
    ['D', q.pilihanD],
  ];

  for (const [label, rawOpt] of optionEntries) {
    const optText = normalizeTextForSpeech(rawOpt, isEnglish);
    if (optText) {
      segments.push(isEnglish ? `Option ${label}: ${optText}.` : `Pilihan ${label}: ${optText}.`);
    }
  }

  const chunks: string[] = [];
  for (const seg of segments) {
    chunks.push(...splitTextIntoSpeechChunks(seg, maxChunkLength));
  }

  return { isEnglish, lang, rate, pitch, chunks };
}

export function getSpeechErrorMessage(errorCode?: string | null): string | null {
  const code = String(errorCode || '').toLowerCase();
  if (code === 'canceled' || code === 'interrupted') {
    return null;
  }
  if (code === 'not-allowed') {
    return 'Browser memblokir pemutaran audio otomatis. Pastikan izin suara aktif lalu klik Dengarkan Soal lagi.';
  }
  if (code === 'audio-busy') {
    return 'Perangkat audio sedang sibuk. Hentikan pemutaran lain lalu coba kembali.';
  }
  if (code === 'network') {
    return 'Suara audio membutuhkan koneksi internet pada browser ini. Periksa jaringan lalu coba lagi.';
  }
  if (code === 'synthesis-unavailable' || code === 'voice-unavailable' || code === 'language-unavailable') {
    return 'Suara baca soal belum tersedia di perangkat ini. Disarankan membuka ujian melalui Google Chrome atau Safari versi terbaru.';
  }
  return 'Fitur audio soal gagal memutar suara. Silakan coba lagi atau buka ujian di Google Chrome/Safari.';
}

export function sanitizeReceiptFilePart(raw: string | null | undefined, fallback: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

export function buildExamReceiptFilename(receipt: ExamReceiptLike | null | undefined): string {
  const safeName = sanitizeReceiptFilePart(receipt?.namaAnak, 'Peserta');
  const safeId = sanitizeReceiptFilePart(receipt?.idHasil, String(Date.now()));
  return `Bukti_Ujian_OSN_${safeName}_${safeId}.pdf`;
}

export function formatReceiptDuration(seconds?: number | null): string {
  const total = Number(seconds);
  if (!Number.isFinite(total) || total <= 0) return '-';
  const rounded = Math.round(total);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  if (mins <= 0) return `${secs} detik`;
  if (secs === 0) return `${mins} menit`;
  return `${mins} menit ${secs} detik`;
}

export function formatReceiptTimestamp(raw?: string | null): string {
  const text = String(raw || '').trim();
  if (!text) return '-';

  // Parse ISO-like timestamps into readable Indonesian WIB format
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
    const dt = new Date(text);
    if (!Number.isNaN(dt.getTime())) {
      try {
        const formatted = new Intl.DateTimeFormat('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: 'Asia/Jakarta',
        }).format(dt);
        return `${formatted} WIB`;
      } catch {
        return text;
      }
    }
  }
  return text;
}

export function formatReceiptTicketStatus(raw?: string | null): string {
  const status = String(raw || '').trim().toUpperCase();
  if (status === 'LUNAS' || status === 'VERIFIED' || status === 'AKTIF') {
    return 'LUNAS / TERVERIFIKASI';
  }
  if (status === 'MENUNGGU_VERIFIKASI' || status === 'PENDING') {
    return 'MENUNGGU VERIFIKASI PANITIA';
  }
  if (status === 'TERKUNCI') {
    return 'TERKUNCI (PENYISIHAN)';
  }
  return status || 'TEREKAM DI SERVER';
}
