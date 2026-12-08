import { QUESTION_TYPE_IDS } from '@cio/question-types';
import { AppError } from '@cio/utils/errors';

const FILL_BLANK_ID = QUESTION_TYPE_IDS.FILL_BLANK;
const SHORT_ANSWER_ID = QUESTION_TYPE_IDS.SHORT_ANSWER;

type TextAnswerQuestion = {
  questionTypeId?: number;
  question?: string;
  settings?: Record<string, unknown>;
  options?: Array<{ label?: string; isCorrect?: boolean }>;
};

function acceptedAnswersFrom(question: TextAnswerQuestion): string {
  const raw = question.settings?.acceptedAnswers;
  const fromSettings = Array.isArray(raw) ? raw.map(String) : typeof raw === 'string' ? raw.split(',') : [];
  const fromOptions = (question.options ?? []).filter((option) => option.isCorrect).map((option) => option.label ?? '');
  const answers = (fromSettings.length ? fromSettings : fromOptions).map((answer) => answer.trim()).filter(Boolean);

  return answers.join(', ');
}

/**
 * Fill-in-the-blank and short-answer questions keep their answer key in `settings.acceptedAnswers`, a
 * comma-separated string. The model often sends an array or marks a "correct option" instead, which would
 * leave the question ungraded, so both are folded into the stored string here.
 */
export function normalizeTextAnswerKeys<T extends TextAnswerQuestion>(
  questions: T[]
): Array<T & Pick<TextAnswerQuestion, 'settings'>> {
  return questions.map((question) => {
    if (question.questionTypeId !== FILL_BLANK_ID && question.questionTypeId !== SHORT_ANSWER_ID) return question;

    const acceptedAnswers = acceptedAnswersFrom(question);
    if (!acceptedAnswers && question.questionTypeId === FILL_BLANK_ID) {
      throw new AppError(
        `Fill-in-the-blank question "${question.question ?? ''}" has no answer key. Set settings.acceptedAnswers to the correct word for each blank, in order, separated by commas.`,
        'VALIDATION_ERROR',
        400
      );
    }

    return {
      ...question,
      settings: { ...(question.settings ?? {}), ...(acceptedAnswers ? { acceptedAnswers } : {}) },
      ...(question.options ? { options: [] } : {})
    };
  });
}
