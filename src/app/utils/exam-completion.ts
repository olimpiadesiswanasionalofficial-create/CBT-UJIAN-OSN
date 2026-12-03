export interface ExamQuestionRef {
  idSoal: string;
}

export type ExamAnswerValue = string | string[] | undefined;

export function countAnsweredQuestions(
  questions: readonly ExamQuestionRef[],
  answers: Record<string, ExamAnswerValue>
): number {
  if (!questions.length) {
    let fallbackCount = 0;
    for (const key of Object.keys(answers)) {
      const val = answers[key];
      if (Array.isArray(val) ? val.length > 0 : Boolean(val)) {
        fallbackCount++;
      }
    }
    return fallbackCount;
  }

  let count = 0;
  for (const q of questions) {
    const val = answers[q.idSoal];
    if (Array.isArray(val) ? val.length > 0 : Boolean(val)) {
      count++;
    }
  }
  return count;
}

export function shouldAutoPromptFinishExam(params: {
  questions: readonly ExamQuestionRef[];
  prevAnswers: Record<string, ExamAnswerValue>;
  nextAnswers: Record<string, ExamAnswerValue>;
}): boolean {
  const total = params.questions.length;
  if (total === 0) return false;
  const prevCount = countAnsweredQuestions(params.questions, params.prevAnswers);
  const nextCount = countAnsweredQuestions(params.questions, params.nextAnswers);
  return prevCount < total && nextCount >= total;
}
