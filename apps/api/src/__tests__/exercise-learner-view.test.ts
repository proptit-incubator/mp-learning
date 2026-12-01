import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  canAccessCourseSubmissions: vi.fn(),
  getGroupMemberIdByCourseAndProfile: vi.fn(),
  countSubmissionAttempts: vi.fn()
}));

vi.mock('@cio/db/queries/group', () => ({
  canAccessCourseSubmissions: mocks.canAccessCourseSubmissions,
  getGroupMemberIdByCourseAndProfile: mocks.getGroupMemberIdByCourseAndProfile
}));
vi.mock('@cio/db/queries/submission', () => ({ countSubmissionAttempts: mocks.countSubmissionAttempts }));

import { canRevealAnswers, prepareExerciseForViewer } from '@api/services/exercise/learner-view';

const rules = {
  answerVisibility: 'after_completion' as const,
  allowMultipleAttempts: true,
  maxAttempts: null as number | null,
  completionPolicy: 'passed',
  isComplete: false
};

const question = () => ({
  id: 1,
  settings: { correctValue: true },
  options: [
    { id: 1, label: 'Đúng', isCorrect: true },
    { id: 2, label: 'Sai', isCorrect: false }
  ]
});

const exercise = (overrides: Partial<typeof rules> = {}) => ({
  id: 'exercise-1',
  ...rules,
  ...overrides,
  questions: [question()],
  sections: [{ id: 'section-1', questions: [question()] }]
});

describe('canRevealAnswers', () => {
  it.each([
    ['before any submission', {}, 0, false],
    ['never, even after passing', { answerVisibility: 'never', isComplete: true }, 3, false],
    ['right after a submission', { answerVisibility: 'after_submit' }, 1, true],
    ['a passed exercise', { isComplete: true }, 1, true],
    ['a failed attempt with retakes left', {}, 1, false],
    ['the last allowed attempt', { maxAttempts: 2 }, 2, true],
    ['a single-attempt exercise', { allowMultipleAttempts: false }, 1, true],
    [
      'a submitted-policy exercise with retakes left',
      { completionPolicy: 'submitted', isComplete: true, maxAttempts: 3 },
      1,
      false
    ],
    [
      'a submitted-policy exercise with unlimited retakes',
      { completionPolicy: 'submitted', isComplete: true },
      1,
      true
    ],
    ['an unlimited exercise not yet complete', { completionPolicy: 'submitted' }, 1, false]
  ] as const)('handles %s', (_label, overrides, attemptsUsed, expected) => {
    expect(canRevealAnswers({ ...rules, ...overrides }, attemptsUsed)).toBe(expected);
  });
});

describe('prepareExerciseForViewer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canAccessCourseSubmissions.mockResolvedValue(false);
    mocks.getGroupMemberIdByCourseAndProfile.mockResolvedValue('member-1');
    mocks.countSubmissionAttempts.mockResolvedValue(1);
  });

  it('gives the course team the full answer key', async () => {
    mocks.canAccessCourseSubmissions.mockResolvedValue(true);

    const prepared = await prepareExerciseForViewer(exercise(), 'course-1', 'tutor');

    expect(prepared.answersRevealed).toBe(true);
    expect(prepared.questions?.[0]?.options[0]?.isCorrect).toBe(true);
    expect(mocks.countSubmissionAttempts).not.toHaveBeenCalled();
  });

  it('removes answer keys from questions and section questions while a learner can still retake', async () => {
    const prepared = await prepareExerciseForViewer(exercise({ maxAttempts: 3 }), 'course-1', 'learner');

    expect(prepared).toMatchObject({ answersRevealed: false, attemptsUsed: 1, attemptsRemaining: 2 });
    for (const shown of [prepared.questions?.[0], prepared.sections?.[0]?.questions[0]]) {
      expect(shown?.options.every((option) => option.isCorrect === false)).toBe(true);
      expect(shown?.settings).not.toHaveProperty('correctValue');
    }
  });

  it('reveals answers to a learner once they have passed', async () => {
    const prepared = await prepareExerciseForViewer(exercise({ isComplete: true }), 'course-1', 'learner');

    expect(prepared.answersRevealed).toBe(true);
    expect(prepared.questions?.[0]?.options[0]?.isCorrect).toBe(true);
  });

  describe('shuffle', () => {
    const choice = (id: number, order: number, exerciseSectionId: string | null, questionTypeId = 1) => ({
      id,
      order,
      exerciseSectionId,
      questionTypeId,
      settings: {},
      options: Array.from({ length: 6 }, (_, index) => ({
        id: id * 10 + index,
        label: `${index}`,
        isCorrect: index === 0
      }))
    });

    const shuffledExercise = () => {
      const questions = [
        ...Array.from({ length: 6 }, (_, index) => choice(index + 1, index + 1, 'section-a')),
        ...Array.from({ length: 6 }, (_, index) => choice(index + 11, index + 1, 'section-b', index === 0 ? 3 : 1))
      ];

      return {
        ...exercise({ maxAttempts: 3 }),
        shuffleQuestions: true,
        shuffleOptions: true,
        questions,
        sections: ['section-a', 'section-b'].map((id) => ({
          id,
          questions: questions.filter((question) => question.exerciseSectionId === id)
        }))
      };
    };

    const orderOf = (questions: Array<{ id: number; order: number | null | undefined }> = []) =>
      [...questions].sort((left, right) => (left.order ?? 0) - (right.order ?? 0)).map((question) => question.id);

    it('gives a learner the same order on reload and keeps both question lists consistent', async () => {
      const first = await prepareExerciseForViewer(shuffledExercise(), 'course-1', 'learner');
      const second = await prepareExerciseForViewer(shuffledExercise(), 'course-1', 'learner');

      expect(first.questions).toEqual(second.questions);
      for (const section of first.sections ?? []) {
        const flatSectionQuestions = first.questions?.filter((question) => question.exerciseSectionId === section.id);

        expect(orderOf(section.questions)).toEqual(orderOf(flatSectionQuestions));
        expect(section.questions.map((question) => question.order).sort()).toEqual([1, 2, 3, 4, 5, 6]);
        expect(section.questions.every((question) => question.exerciseSectionId === section.id)).toBe(true);
      }
      const shuffledSomething =
        orderOf(first.sections?.[0]?.questions).join() !== '1,2,3,4,5,6' ||
        orderOf(first.sections?.[1]?.questions).join() !== '11,12,13,14,15,16';
      expect(shuffledSomething).toBe(true);
    });

    it('reshuffles for a new attempt', async () => {
      const first = await prepareExerciseForViewer(shuffledExercise(), 'course-1', 'learner');
      mocks.countSubmissionAttempts.mockResolvedValue(2);
      const next = await prepareExerciseForViewer(shuffledExercise(), 'course-1', 'learner');

      expect(next.questions).not.toEqual(first.questions);
    });

    it('shuffles choice options but leaves true/false options in authored order', async () => {
      const prepared = await prepareExerciseForViewer(shuffledExercise(), 'course-1', 'learner');
      const trueFalse = prepared.questions?.find((question) => question.id === 11);
      const choices = prepared.questions?.filter((question) => question.id !== 11) ?? [];

      expect(trueFalse?.options.map((option) => option.id)).toEqual([110, 111, 112, 113, 114, 115]);
      expect(choices.some((question) => question.options[0]?.id !== question.id * 10)).toBe(true);
    });

    it('shows the course team the authored order', async () => {
      mocks.canAccessCourseSubmissions.mockResolvedValue(true);
      const authored = shuffledExercise();

      const prepared = await prepareExerciseForViewer(authored, 'course-1', 'tutor');

      expect(prepared.questions).toEqual(authored.questions);
      expect(prepared.sections).toEqual(authored.sections);
    });
  });
});
