import { describe, expect, it } from 'vitest';
import { normalizeTextAnswerKeys } from '@cio/core/services/agent/text-answer-keys';
import { getPublicApiRouteScope } from '@api/middlewares/public-api-scopes';
import { QUESTION_TYPE_IDS, scoreAnswerForQuestion } from '@cio/question-types';

const FILL_BLANK = QUESTION_TYPE_IDS.FILL_BLANK;
const SHORT_ANSWER = QUESTION_TYPE_IDS.SHORT_ANSWER;
const RADIO = QUESTION_TYPE_IDS.RADIO;

describe('normalizeTextAnswerKeys', () => {
  it('joins an array answer key into the comma-separated string the grader reads', () => {
    const [question] = normalizeTextAnswerKeys([
      {
        questionTypeId: FILL_BLANK,
        question: 'Thủ đô ___ được dời về năm ___',
        settings: { acceptedAnswers: ['Thăng Long', '1010'] },
        options: []
      }
    ]);

    expect(question.settings).toEqual({ acceptedAnswers: 'Thăng Long, 1010' });
    expect(
      scoreAnswerForQuestion(
        { title: question.question, questionType: 'FILL_BLANK', points: 2, settings: question.settings },
        { type: 'FILL_BLANK', values: ['thăng long', '1010'] }
      )
    ).toBe(2);
  });

  it('turns correct options into the answer key and drops the options', () => {
    const [question] = normalizeTextAnswerKeys([
      {
        questionTypeId: FILL_BLANK,
        question: '2 + 2 = ___',
        options: [
          { label: '4', isCorrect: true },
          { label: '5', isCorrect: false }
        ]
      }
    ]);

    expect(question.settings).toEqual({ acceptedAnswers: '4' });
    expect(question.options).toEqual([]);
  });

  it('refuses a fill-in-the-blank question without any answer key', () => {
    expect(() =>
      normalizeTextAnswerKeys([{ questionTypeId: FILL_BLANK, question: '___ là gì?', options: [] }])
    ).toThrow(/acceptedAnswers/);
  });

  it('keeps a short-answer question without model answers, since a person grades it', () => {
    const [question] = normalizeTextAnswerKeys([{ questionTypeId: SHORT_ANSWER, question: 'Giải thích', options: [] }]);

    expect(question.settings).toEqual({});
  });

  it('leaves other question types untouched', () => {
    const radio = { questionTypeId: RADIO, question: 'Q', options: [{ label: 'A', isCorrect: true }] };

    expect(normalizeTextAnswerKeys([radio])[0]).toBe(radio);
  });
});

describe('public API practice and skill routes', () => {
  it('need the organization read scope', () => {
    expect(getPublicApiRouteScope('GET', '/public-api/v1/organization/practice-scenarios')).toBe('organization:read');
    expect(getPublicApiRouteScope('GET', '/public-api/v1/organization/skills')).toBe('organization:read');
  });
});
