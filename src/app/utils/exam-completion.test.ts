import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { countAnsweredQuestions, shouldAutoPromptFinishExam } from './exam-completion';

const makeQuestions = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ idSoal: `Q-${i + 1}` }));

describe('exam-completion utilities', () => {
  it('triggers auto-prompt when transitioning from 19/20 to 20/20 answered', () => {
    const questions = makeQuestions(20);
    const prevAnswers: Record<string, string | string[]> = {};
    for (let i = 1; i <= 19; i++) {
      prevAnswers[`Q-${i}`] = 'A';
    }
    const nextAnswers = { ...prevAnswers, 'Q-20': 'C' };

    assert.equal(countAnsweredQuestions(questions, prevAnswers), 19);
    assert.equal(countAnsweredQuestions(questions, nextAnswers), 20);
    assert.equal(
      shouldAutoPromptFinishExam({ questions, prevAnswers, nextAnswers }),
      true
    );
  });

  it('triggers auto-prompt when final question is PG_Kompleks array answer', () => {
    const questions = makeQuestions(20);
    const prevAnswers: Record<string, string | string[]> = {};
    for (let i = 1; i <= 19; i++) {
      prevAnswers[`Q-${i}`] = 'B';
    }
    const nextAnswers = { ...prevAnswers, 'Q-20': ['A', 'C'] };

    assert.equal(
      shouldAutoPromptFinishExam({ questions, prevAnswers, nextAnswers }),
      true
    );
  });

  it('does not re-trigger when editing an existing answer after already reaching 20/20', () => {
    const questions = makeQuestions(20);
    const prevAnswers: Record<string, string | string[]> = {};
    for (let i = 1; i <= 20; i++) {
      prevAnswers[`Q-${i}`] = 'A';
    }
    const nextAnswers = { ...prevAnswers, 'Q-5': 'D' };

    assert.equal(
      shouldAutoPromptFinishExam({ questions, prevAnswers, nextAnswers }),
      false
    );
  });

  it('does not trigger when fewer than all 20 questions are answered or when question list is empty', () => {
    const questions = makeQuestions(20);
    const prevAnswers: Record<string, string | string[]> = { 'Q-1': 'A' };
    const nextAnswers: Record<string, string | string[]> = { 'Q-1': 'A', 'Q-2': 'B' };

    assert.equal(
      shouldAutoPromptFinishExam({ questions, prevAnswers, nextAnswers }),
      false
    );
    assert.equal(
      shouldAutoPromptFinishExam({ questions: [], prevAnswers: {}, nextAnswers: { 'Q-1': 'A' } }),
      false
    );
  });
});
