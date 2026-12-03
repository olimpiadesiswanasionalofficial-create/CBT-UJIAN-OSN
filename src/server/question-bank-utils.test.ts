import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { OFFICIAL_PDF_QUESTIONS } from './official-questions';
import {
  buildCohortKey,
  buildQuestionContentSignature,
  deduplicateQuestions,
  filterQuestionsForExam,
  syncOfficialPdfQuestions,
  upsertQuestionNoDuplicate,
} from './question-bank-utils';
import { mergeIncomingQuestions } from './sync-mapper';
import type { Question } from './cbt-storage';

describe('OFFICIAL_PDF_QUESTIONS integrity (35 PDFs × 50 soal)', () => {
  it('contains exactly 1750 unique questions across 35 Babak × Mapel × Kategori cohorts', () => {
    assert.equal(OFFICIAL_PDF_QUESTIONS.length, 1750);

    const cohorts = new Map<string, Question[]>();
    for (const q of OFFICIAL_PDF_QUESTIONS) {
      const key = buildCohortKey(q.jenisUjian, q.mataPelajaran, q.kategoriKelas);
      const bucket = cohorts.get(key) || [];
      bucket.push(q);
      cohorts.set(key, bucket);
    }

    assert.equal(cohorts.size, 35);

    const expectedCohorts: [string, string, string][] = [];
    const kats = ['KATEGORI A (PAUD/TK)', 'KATEGORI B (SD/MI)', 'KATEGORI C (SMP/MTs)'];
    for (const stage of ['Simulasi Ujian', 'Babak Penyisihan']) {
      for (const mapel of ['Matematika', 'IPA', 'Bahasa Inggris', 'Bahasa Indonesia']) {
        for (const kat of kats) {
          expectedCohorts.push([stage, mapel, kat]);
        }
      }
    }
    for (const mapel of ['IPA', 'Bahasa Inggris', 'Bahasa Indonesia']) {
      for (const kat of kats) {
        expectedCohorts.push(['Babak Final', mapel, kat]);
      }
    }
    expectedCohorts.push(['Babak Final', 'Matematika', 'KATEGORI A (PAUD/TK)']);
    expectedCohorts.push(['Babak Final', 'Matematika', 'KATEGORI C (SMP/MTs)']);

    assert.equal(expectedCohorts.length, 35);

    for (const [stage, mapel, kat] of expectedCohorts) {
      const key = buildCohortKey(stage, mapel, kat);
      const list = cohorts.get(key) || [];
      assert.equal(list.length, 50, `Expected 50 questions for ${stage} | ${mapel} | ${kat}`);
      const nums = list.map((item) => item.nomorSoal).sort((a, b) => a - b);
      assert.deepEqual(
        nums,
        Array.from({ length: 50 }, (_, i) => i + 1),
        `Expected nomorSoal 1..50 for ${stage} | ${mapel} | ${kat}`
      );
    }
  });

  it('has zero duplicates, zero empty fields, valid keys, and no U+FFFD or ligature corruption', () => {
    const { questions: deduped, removedCount } = deduplicateQuestions(OFFICIAL_PDF_QUESTIONS);
    assert.equal(removedCount, 0);
    assert.equal(deduped.length, 1750);

    const ids = new Set<string>();
    const sigs = new Set<string>();
    for (const q of OFFICIAL_PDF_QUESTIONS) {
      assert.ok(q.idSoal.trim().length > 0);
      assert.ok(!ids.has(q.idSoal), `Duplicate idSoal: ${q.idSoal}`);
      ids.add(q.idSoal);

      const sig = buildQuestionContentSignature(q);
      assert.ok(!sigs.has(sig), `Duplicate content signature: ${q.idSoal}`);
      sigs.add(sig);

      assert.ok(q.teksSoal.trim().length > 0, `Empty teksSoal on ${q.idSoal}`);
      assert.ok(q.pilihanA.trim().length > 0, `Empty pilihanA on ${q.idSoal}`);
      assert.ok(q.pilihanB.trim().length > 0, `Empty pilihanB on ${q.idSoal}`);
      assert.ok(q.pilihanC.trim().length > 0, `Empty pilihanC on ${q.idSoal}`);
      assert.ok(q.pilihanD.trim().length > 0, `Empty pilihanD on ${q.idSoal}`);
      assert.ok(q.pembahasan.trim().length > 0, `Empty pembahasan on ${q.idSoal}`);
      if (q.jenisSoal === 'PG_Kompleks') {
        assert.match(q.kunciJawaban, /^[ABCD](,[ABCD])+$/, `Invalid PG_Kompleks key on ${q.idSoal}: ${q.kunciJawaban}`);
      } else {
        assert.match(q.kunciJawaban, /^[ABCD]$/, `Invalid PG key on ${q.idSoal}: ${q.kunciJawaban}`);
      }

      const joined = `${q.teksStimulus} ${q.teksSoal} ${q.pilihanA} ${q.pilihanB} ${q.pilihanC} ${q.pilihanD} ${q.pembahasan}`;
      assert.ok(!joined.includes('\ufffd'), `Replacement char U+FFFD found in ${q.idSoal}`);
      assert.doesNotMatch(
        joined,
        /\b(of ice|ef ect|af ord|traf ic|put of|call of|buf er|muf ins|stif|dif icult|dif erent|of ered|Anakanak|lumbalumba)\b/i,
        `OCR ligature corruption in ${q.idSoal}`
      );
    }
  });

  it('has all author-verified answer key and jenisSoal corrections applied', () => {
    const byId = new Map(OFFICIAL_PDF_QUESTIONS.map((q) => [q.idSoal, q]));
    assert.equal(byId.get('ATMA-PYS-MAT-B-01')?.kunciJawaban, 'B');
    assert.equal(byId.get('ATMA-PYS-MAT-B-08')?.kunciJawaban, 'B');
    assert.equal(byId.get('ATMA-PYS-MAT-C-04')?.kunciJawaban, 'C');
    assert.equal(byId.get('ATMA-PYS-MAT-C-31')?.kunciJawaban, 'D');
    assert.equal(byId.get('ATMA-PYS-MAT-C-42')?.kunciJawaban, 'B');
    assert.equal(byId.get('ATMA-PYS-IPA-C-03')?.kunciJawaban, 'B');
    assert.equal(byId.get('ATMA-SIM-IND-C-12')?.kunciJawaban, 'A');
    assert.equal(byId.get('ATMA-SIM-IND-C-42')?.kunciJawaban, 'A');
    assert.equal(byId.get('ATMA-SIM-IND-C-45')?.kunciJawaban, 'A');
    assert.equal(byId.get('ATMA-SIM-IND-C-48')?.kunciJawaban, 'A');
    assert.equal(byId.get('ATMA-PYS-IND-B-13')?.kunciJawaban, 'A');
    assert.equal(byId.get('ATMA-FIN-IND-A-20')?.jenisSoal, 'PG');
    assert.equal(byId.get('ATMA-FIN-IND-A-20')?.kunciJawaban, 'C');
    assert.equal(byId.get('ATMA-FIN-ING-C-15')?.kunciJawaban, 'B');
    assert.equal(byId.get('ATMA-FIN-ING-C-38')?.kunciJawaban, 'A');
    assert.equal(byId.get('ATMA-FIN-IPA-A-04')?.kunciJawaban, 'A');
    assert.equal(byId.get('ATMA-FIN-MAT-C-11')?.kunciJawaban, 'A');
  });
});

describe('syncOfficialPdfQuestions & duplicate prevention', () => {
  it('prunes legacy dummy Mat/IPA Simulasi/Penyisihan questions while keeping non-legacy questions', () => {
    const legacyStore: Question[] = [
      {
        idSoal: 'SOAL-SIM-MAT-1',
        nomorSoal: 1,
        jenisUjian: 'Simulasi Ujian',
        mataPelajaran: 'Matematika',
        kategoriKelas: 'KATEGORI A (PAUD/TK)',
        jenisSoal: 'PG',
        teksStimulus: '',
        gambarStimulusUrl: '',
        teksSoal: 'Dummy Mat Simulasi',
        gambarSoalUrl: '',
        pilihanA: '1',
        pilihanB: '2',
        pilihanC: '3',
        pilihanD: '4',
        kunciJawaban: 'A',
        pembahasan: 'Dummy',
        bobot: 5,
      },
      {
        idSoal: 'SOAL-PYS-BIND-1',
        nomorSoal: 1,
        jenisUjian: 'Babak Penyisihan',
        mataPelajaran: 'Bahasa Indonesia',
        kategoriKelas: 'KATEGORI B (SD/MI)',
        jenisSoal: 'PG',
        teksStimulus: '',
        gambarStimulusUrl: '',
        teksSoal: 'Soal Bahasa Indonesia Asli',
        gambarSoalUrl: '',
        pilihanA: 'A',
        pilihanB: 'B',
        pilihanC: 'C',
        pilihanD: 'D',
        kunciJawaban: 'A',
        pembahasan: 'Pembahasan',
        bobot: 5,
      },
      {
        idSoal: 'SOAL-BAB-MAT-01',
        nomorSoal: 1,
        jenisUjian: 'Babak Penyisihan',
        mataPelajaran: 'Matematika',
        kategoriKelas: 'KATEGORI B (SD/MI)',
        jenisSoal: 'PG',
        teksStimulus: '',
        gambarStimulusUrl: '',
        teksSoal: 'Dummy Babak Penyisihan Mat',
        gambarSoalUrl: '',
        pilihanA: '1',
        pilihanB: '2',
        pilihanC: '3',
        pilihanD: '4',
        kunciJawaban: 'A',
        pembahasan: 'Dummy',
        bobot: 5,
      },
      {
        idSoal: 'SOAL-SIM-BAH-01',
        nomorSoal: 1,
        jenisUjian: 'Simulasi Ujian',
        mataPelajaran: 'Bahasa Indonesia',
        kategoriKelas: 'KATEGORI B (SD/MI)',
        jenisSoal: 'PG',
        teksStimulus: '',
        gambarStimulusUrl: '',
        teksSoal: 'Unsur intrinsik cerita',
        gambarSoalUrl: '',
        pilihanA: 'A',
        pilihanB: 'B',
        pilihanC: 'C',
        pilihanD: 'D',
        kunciJawaban: 'A',
        pembahasan: 'Pembahasan',
        bobot: 5,
      },
      {
        idSoal: 'SOAL-SIM-BAH-02',
        nomorSoal: 2,
        jenisUjian: 'Simulasi Ujian',
        mataPelajaran: 'Bahasa Indonesia',
        kategoriKelas: 'KATEGORI B (SD/MI)',
        jenisSoal: 'PG',
        teksStimulus: '',
        gambarStimulusUrl: '',
        teksSoal: 'Unsur intrinsik cerita',
        gambarSoalUrl: '',
        pilihanA: 'A',
        pilihanB: 'B',
        pilihanC: 'C',
        pilihanD: 'D',
        kunciJawaban: 'A',
        pembahasan: 'Pembahasan',
        bobot: 5,
      },
      {
        idSoal: 'SOAL-BAB-BAH-02',
        nomorSoal: 2,
        jenisUjian: 'Babak Penyisihan',
        mataPelajaran: 'Bahasa Inggris',
        kategoriKelas: 'KATEGORI B (SD/MI)',
        jenisSoal: 'PG',
        teksStimulus: '',
        gambarStimulusUrl: '',
        teksSoal: 'What is the primary cause of global warming?',
        gambarSoalUrl: '',
        pilihanA: 'A',
        pilihanB: 'B',
        pilihanC: 'C',
        pilihanD: 'D',
        kunciJawaban: 'A',
        pembahasan: 'Pembahasan',
        bobot: 5,
      },
      {
        idSoal: 'SOAL-FIN-MAT-1',
        nomorSoal: 1,
        jenisUjian: 'Babak Final',
        mataPelajaran: 'Matematika',
        kategoriKelas: 'KATEGORI C (SMP/MTs)',
        jenisSoal: 'PG',
        teksStimulus: '',
        gambarStimulusUrl: '',
        teksSoal: 'Soal Babak Final',
        gambarSoalUrl: '',
        pilihanA: 'A',
        pilihanB: 'B',
        pilihanC: 'C',
        pilihanD: 'D',
        kunciJawaban: 'B',
        pembahasan: 'Pembahasan',
        bobot: 5,
      },
    ];

    const first = syncOfficialPdfQuestions(legacyStore, OFFICIAL_PDF_QUESTIONS);
    assert.equal(first.changed, true);
    assert.equal(first.prunedDummyCount, 3);
    assert.equal(first.questions.length, 1754);
    assert.ok(first.questions.some((q) => q.idSoal === 'SOAL-PYS-BIND-1'));
    assert.ok(first.questions.some((q) => q.idSoal === 'SOAL-SIM-BAH-01'));
    assert.ok(first.questions.some((q) => q.idSoal === 'SOAL-BAB-BAH-02'));
    assert.ok(!first.questions.some((q) => q.idSoal === 'SOAL-SIM-BAH-02'));
    assert.ok(first.questions.some((q) => q.idSoal === 'SOAL-FIN-MAT-1'));
    assert.ok(!first.questions.some((q) => q.idSoal === 'SOAL-SIM-MAT-1'));
    assert.ok(!first.questions.some((q) => q.idSoal === 'SOAL-BAB-MAT-01'));

    const second = syncOfficialPdfQuestions(first.questions, OFFICIAL_PDF_QUESTIONS);
    assert.equal(second.changed, false);
    assert.equal(second.questions.length, 1754);
  });

  it('prevents duplicate insertion on manual save and incoming sync merge', () => {
    const sample = OFFICIAL_PDF_QUESTIONS[0];
    const duplicateWithNewId: Question = {
      ...sample,
      idSoal: 'MANUAL-DUP-999',
      teksSoal: `  ${sample.teksSoal}  `,
    };

    const res = upsertQuestionNoDuplicate(OFFICIAL_PDF_QUESTIONS.slice(0, 5), duplicateWithNewId);
    assert.equal(res.action, 'duplicate_skipped');
    assert.equal(res.questions.length, 5);

    const mergeRes = mergeIncomingQuestions(OFFICIAL_PDF_QUESTIONS.slice(0, 5), [
      { ...sample, idSoal: 'SYNC-DUP-001' },
    ]);
    assert.equal(mergeRes.created, 0);
    assert.equal(mergeRes.questions.length, 5);
  });
});

describe('filterQuestionsForExam strict Kategori isolation', () => {
  it('returns only matching Babak, Mapel, and Kategori questions across Simulasi, Penyisihan, and Final', () => {
    const simMatA = filterQuestionsForExam(OFFICIAL_PDF_QUESTIONS, {
      jenisUjian: 'Simulasi Ujian',
      mataPelajaran: 'Matematika',
      kategoriKelas: 'KATEGORI A (PAUD/TK)',
    });
    assert.equal(simMatA.length, 50);
    assert.ok(simMatA.every((q) => q.idSoal.startsWith('ATMA-SIM-MAT-A-')));

    const pysIpaC = filterQuestionsForExam(OFFICIAL_PDF_QUESTIONS, {
      jenisUjian: 'Babak Penyisihan',
      mataPelajaran: 'IPA',
      kategoriKelas: 'KATEGORI C (SMP/MTs)',
    });
    assert.equal(pysIpaC.length, 50);
    assert.ok(pysIpaC.every((q) => q.idSoal.startsWith('ATMA-PYS-IPA-C-')));

    const pysIndB = filterQuestionsForExam(OFFICIAL_PDF_QUESTIONS, {
      jenisUjian: 'Babak Penyisihan',
      mataPelajaran: 'Bahasa Indonesia',
      kategoriKelas: 'KATEGORI B (SD/MI)',
    });
    assert.equal(pysIndB.length, 50);
    assert.ok(pysIndB.every((q) => q.idSoal.startsWith('ATMA-PYS-IND-B-')));

    const finIngC = filterQuestionsForExam(OFFICIAL_PDF_QUESTIONS, {
      jenisUjian: 'Babak Final',
      mataPelajaran: 'Bahasa Inggris',
      kategoriKelas: 'KATEGORI C (SMP/MTs)',
    });
    assert.equal(finIngC.length, 50);
    assert.ok(finIngC.every((q) => q.idSoal.startsWith('ATMA-FIN-ING-C-')));

    const finIpaA = filterQuestionsForExam(OFFICIAL_PDF_QUESTIONS, {
      jenisUjian: 'Babak Final',
      mataPelajaran: 'IPA',
      kategoriKelas: 'KATEGORI A (PAUD/TK)',
    });
    assert.equal(finIpaA.length, 50);
    assert.ok(finIpaA.every((q) => q.idSoal.startsWith('ATMA-FIN-IPA-A-')));

    const finMatC = filterQuestionsForExam(OFFICIAL_PDF_QUESTIONS, {
      jenisUjian: 'Babak Final',
      mataPelajaran: 'Matematika',
      kategoriKelas: 'KATEGORI C (SMP/MTs)',
    });
    assert.equal(finMatC.length, 50);
    assert.ok(finMatC.every((q) => q.idSoal.startsWith('ATMA-FIN-MAT-C-')));
  });
});
