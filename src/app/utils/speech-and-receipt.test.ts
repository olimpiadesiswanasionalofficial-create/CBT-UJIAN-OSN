import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExamReceiptFilename,
  buildQuestionSpeechChunks,
  formatReceiptDuration,
  formatReceiptTicketStatus,
  formatReceiptTimestamp,
  isEnglishQuestion,
  normalizeTextForSpeech,
  splitTextIntoSpeechChunks,
  getSpeechErrorMessage,
} from './speech-and-receipt';

test('isEnglishQuestion detects Bahasa Inggris and English subjects', () => {
  assert.equal(isEnglishQuestion('Bahasa Inggris'), true);
  assert.equal(isEnglishQuestion('ENGLISH'), true);
  assert.equal(isEnglishQuestion('Matematika'), false);
  assert.equal(isEnglishQuestion('Bahasa Indonesia'), false);
  assert.equal(isEnglishQuestion(null), false);
});

test('normalizeTextForSpeech converts HTML, entities, blanks, math symbols, and removes emojis', () => {
  const idResult = normalizeTextForSpeech(
    '<p>Hasil dari <b>3 × 4 ÷ 2</b> + 5² &amp; √16 = ____ pada suhu 25°C adalah 1/2 dari 100% 🎉</p>',
    false
  );
  assert.equal(idResult.includes('<p>'), false);
  assert.equal(idResult.includes('&amp;'), false);
  assert.equal(idResult.includes('🎉'), false);
  assert.ok(idResult.includes('kali'));
  assert.ok(idResult.includes('bagi'));
  assert.ok(idResult.includes('kuadrat'));
  assert.ok(idResult.includes('akar 16'));
  assert.ok(idResult.includes('titik-titik'));
  assert.ok(idResult.includes('derajat Celsius'));
  assert.ok(idResult.includes('setengah'));
  assert.ok(idResult.includes('100 persen'));

  const enResult = normalizeTextForSpeech('Choose ____: 2 × 3 ≤ 10 (50%) & 1/4', true);
  assert.ok(enResult.includes('blank'));
  assert.ok(enResult.includes('times'));
  assert.ok(enResult.includes('less than or equal to'));
  assert.ok(enResult.includes('50 percent'));
  assert.ok(enResult.includes('one quarter'));
});

test('splitTextIntoSpeechChunks keeps long passages within chunk length without dropping words', () => {
  const longText =
    'Pada pagi hari yang cerah, Rani pergi ke taman kota bersama adiknya. ' +
    'Di sana mereka melihat banyak burung terbang bebas di atas pohon rindang, serta anak-anak bermain sepeda di jalur khusus. ' +
    'Setelah dua jam berjalan santai, mereka membeli roti hangat dan kembali ke rumah sebelum matahari terlalu tinggi.';
  const chunks = splitTextIntoSpeechChunks(longText, 120);
  assert.ok(chunks.length >= 3);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 120, `chunk too long: ${chunk.length}`);
  }
  assert.equal(chunks.join(' '), longText);
});

test('buildQuestionSpeechChunks builds structured Indonesian and English chunks', () => {
  const idBuilt = buildQuestionSpeechChunks(
    {
      idSoal: 'Q1',
      mataPelajaran: 'Matematika',
      teksStimulus: 'Ani mempunyai 12 apel dan membaginya rata.',
      teksSoal: 'Berapa hasil 12 ÷ 3 = ____?',
      pilihanA: '3',
      pilihanB: '4',
      pilihanC: '5',
      pilihanD: '6',
    },
    1,
    180
  );
  assert.equal(idBuilt.isEnglish, false);
  assert.equal(idBuilt.lang, 'id-ID');
  assert.ok(idBuilt.chunks.join(' ').includes('Soal nomor 1.'));
  assert.ok(idBuilt.chunks.join(' ').includes('Stimulus bacaan:'));
  assert.ok(idBuilt.chunks.join(' ').includes('Pilihan D: 6.'));

  const enBuilt = buildQuestionSpeechChunks(
    {
      idSoal: 'Q2',
      mataPelajaran: 'Bahasa Inggris',
      teksStimulus: '',
      teksSoal: 'What is the opposite of big?',
      pilihanA: 'Small',
      pilihanB: 'Large',
      pilihanC: 'Tall',
      pilihanD: 'Wide',
    },
    7,
    180
  );
  assert.equal(enBuilt.isEnglish, true);
  assert.equal(enBuilt.lang, 'en-US');
  assert.ok(enBuilt.chunks.join(' ').includes('Question number 7.'));
  assert.ok(enBuilt.chunks.join(' ').includes('Option A: Small.'));
});

test('getSpeechErrorMessage ignores cancellations and explains real failures in Indonesian', () => {
  assert.equal(getSpeechErrorMessage('canceled'), null);
  assert.equal(getSpeechErrorMessage('interrupted'), null);
  assert.ok((getSpeechErrorMessage('not-allowed') || '').includes('izin suara'));
  assert.ok((getSpeechErrorMessage('audio-busy') || '').includes('sibuk'));
  assert.ok((getSpeechErrorMessage('network') || '').includes('internet'));
  assert.ok((getSpeechErrorMessage('synthesis-unavailable') || '').includes('Google Chrome'));
});

test('receipt helpers build safe filenames, durations, timestamps, and ticket statuses', () => {
  assert.equal(
    buildExamReceiptFilename({ namaAnak: 'Devan Luthfi / Alvaro!', idHasil: 'RES-62915421' }),
    'Bukti_Ujian_OSN_Devan_Luthfi_Alvaro_RES-62915421.pdf'
  );
  assert.equal(formatReceiptDuration(755), '12 menit 35 detik');
  assert.equal(formatReceiptDuration(120), '2 menit');
  assert.equal(formatReceiptDuration(45), '45 detik');
  assert.equal(formatReceiptDuration(0), '-');
  assert.ok(formatReceiptTimestamp('2026-12-20T07:30:00.000Z').includes('WIB'));
  assert.equal(formatReceiptTimestamp('20 Des 2026, 14.30 WIB'), '20 Des 2026, 14.30 WIB');
  assert.equal(formatReceiptTicketStatus('LUNAS'), 'LUNAS / TERVERIFIKASI');
  assert.equal(formatReceiptTicketStatus('TERKUNCI'), 'TERKUNCI (PENYISIHAN)');
});
