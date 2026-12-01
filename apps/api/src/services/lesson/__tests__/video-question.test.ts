import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getLessonVideoQuestionById: vi.fn(),
  recordLessonVideoQuestionAttempt: vi.fn(),
  listLessonVideoQuestions: vi.fn(),
  listLessonVideoQuestionResponses: vi.fn()
}));

vi.mock('@cio/db/queries/lesson', () => ({
  createLessonVideoQuestions: vi.fn(),
  deleteLessonVideoQuestionsByLessonId: vi.fn(),
  getLessonById: vi.fn(),
  getLessonVideoQuestionById: mocks.getLessonVideoQuestionById,
  listLessonVideoQuestionResponses: mocks.listLessonVideoQuestionResponses,
  listLessonVideoQuestions: mocks.listLessonVideoQuestions,
  listLessonVideoQuestionsByLessonIds: vi.fn(),
  recordLessonVideoQuestionAttempt: mocks.recordLessonVideoQuestionAttempt,
  replaceLessonVideoQuestionsForAsset: vi.fn()
}));

import {
  answerLessonVideoQuestionService,
  isCorrectVideoQuestionAnswer,
  listLearnerLessonVideoQuestions,
  toLearnerVideoQuestion
} from '../video-question';

function buildQuestion(correctIds: string[]) {
  return {
    id: 'question-1',
    lessonId: 'lesson-1',
    assetId: 'asset-1',
    atSeconds: 30,
    prompt: 'Pick the right ones',
    options: ['a', 'b', 'c'].map((id) => ({ id, label: `Option ${id}`, isCorrect: correctIds.includes(id) })),
    explanation: 'Because',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  };
}

describe('isCorrectVideoQuestionAnswer', () => {
  it('accepts the exact correct set in any order', () => {
    expect(isCorrectVideoQuestionAnswer(buildQuestion(['a', 'c']), ['c', 'a'])).toBe(true);
  });

  it('rejects a subset, a superset and a wrong pick', () => {
    const question = buildQuestion(['a', 'c']);

    expect(isCorrectVideoQuestionAnswer(question, ['a'])).toBe(false);
    expect(isCorrectVideoQuestionAnswer(question, ['a', 'b', 'c'])).toBe(false);
    expect(isCorrectVideoQuestionAnswer(question, ['a', 'b'])).toBe(false);
  });

  it('ignores duplicate selections', () => {
    expect(isCorrectVideoQuestionAnswer(buildQuestion(['b']), ['b', 'b'])).toBe(true);
  });
});

describe('toLearnerVideoQuestion', () => {
  it('drops the answer key and flags multiple-answer questions', () => {
    const learnerQuestion = toLearnerVideoQuestion(buildQuestion(['a', 'b']), true);

    expect(learnerQuestion.options).toEqual([
      { id: 'a', label: 'Option a' },
      { id: 'b', label: 'Option b' },
      { id: 'c', label: 'Option c' }
    ]);
    expect(JSON.stringify(learnerQuestion)).not.toContain('isCorrect');
    expect(JSON.stringify(learnerQuestion)).not.toContain('Because');
    expect(learnerQuestion.multiple).toBe(true);
    expect(learnerQuestion.passed).toBe(true);
  });

  it('marks single-answer questions as not multiple', () => {
    expect(toLearnerVideoQuestion(buildQuestion(['c']), false).multiple).toBe(false);
  });
});

describe('listLearnerLessonVideoQuestions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('marks only questions with a recorded pass as passed', async () => {
    mocks.listLessonVideoQuestions.mockResolvedValue([buildQuestion(['a']), { ...buildQuestion(['a']), id: 'q-2' }]);
    mocks.listLessonVideoQuestionResponses.mockResolvedValue([
      { questionId: 'question-1', profileId: 'p', attempts: 2, passedAt: '2026-01-02', updatedAt: '' },
      { questionId: 'q-2', profileId: 'p', attempts: 1, passedAt: null, updatedAt: '' }
    ]);

    const questions = await listLearnerLessonVideoQuestions('lesson-1', 'p');

    expect(mocks.listLessonVideoQuestionResponses).toHaveBeenCalledWith('p', ['question-1', 'q-2']);
    expect(questions.map((question) => question.passed)).toEqual([true, false]);
  });
});

describe('answerLessonVideoQuestionService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getLessonVideoQuestionById.mockResolvedValue(buildQuestion(['b']));
  });

  it('returns the explanation only for a correct answer and records the attempt', async () => {
    await expect(answerLessonVideoQuestionService('lesson-1', 'question-1', 'p', ['b'])).resolves.toEqual({
      correct: true,
      explanation: 'Because'
    });
    expect(mocks.recordLessonVideoQuestionAttempt).toHaveBeenCalledWith('question-1', 'p', true);

    await expect(answerLessonVideoQuestionService('lesson-1', 'question-1', 'p', ['a'])).resolves.toEqual({
      correct: false,
      explanation: ''
    });
    expect(mocks.recordLessonVideoQuestionAttempt).toHaveBeenLastCalledWith('question-1', 'p', false);
  });

  it('rejects a question from another lesson', async () => {
    await expect(answerLessonVideoQuestionService('lesson-2', 'question-1', 'p', ['b'])).rejects.toMatchObject({
      statusCode: 404
    });
    expect(mocks.recordLessonVideoQuestionAttempt).not.toHaveBeenCalled();
  });
});
