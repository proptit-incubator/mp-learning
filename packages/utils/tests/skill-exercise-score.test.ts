import { describe, expect, it } from 'vitest';

import { gradeChoiceQuestions, scoreChoiceAnswer, scoreSkillExercise } from '../src/functions/skill-exercise-score';
import type { TSkillExerciseQuestion } from '../src/validation/skills/exercise';

function question(overrides: Partial<TSkillExerciseQuestion> & Pick<TSkillExerciseQuestion, 'id' | 'type'>) {
  return {
    prompt: 'Câu hỏi',
    points: 1,
    options: [
      { id: 'a', text: 'A' },
      { id: 'b', text: 'B' },
      { id: 'c', text: 'C' }
    ],
    correctOptionIds: [],
    rubric: '',
    ...overrides
  } satisfies TSkillExerciseQuestion;
}

describe('scoreChoiceAnswer', () => {
  it('awards a SINGLE question only for the correct option', () => {
    const single = question({ id: 'q1', type: 'SINGLE', correctOptionIds: ['b'] });

    expect(scoreChoiceAnswer(single, ['b'])).toBe(1);
    expect(scoreChoiceAnswer(single, ['a'])).toBe(0);
    expect(scoreChoiceAnswer(single, ['a', 'b'])).toBe(0);
    expect(scoreChoiceAnswer(single, undefined)).toBe(0);
  });

  it('scores MULTIPLE all-or-nothing, ignoring order and duplicates', () => {
    const multiple = question({ id: 'q1', type: 'MULTIPLE', correctOptionIds: ['a', 'c'] });

    expect(scoreChoiceAnswer(multiple, ['c', 'a'])).toBe(1);
    expect(scoreChoiceAnswer(multiple, ['a', 'a', 'c'])).toBe(1);
    expect(scoreChoiceAnswer(multiple, ['a'])).toBe(0);
    expect(scoreChoiceAnswer(multiple, ['a', 'b', 'c'])).toBe(0);
  });

  it('treats a text answer to a choice question as wrong', () => {
    expect(scoreChoiceAnswer(question({ id: 'q1', type: 'SINGLE', correctOptionIds: ['a'] }), 'a')).toBe(0);
  });
});

describe('gradeChoiceQuestions', () => {
  it('grades choice questions and leaves essays for the AI grader', () => {
    const feedback = gradeChoiceQuestions(
      [
        question({ id: 'q1', type: 'SINGLE', correctOptionIds: ['a'] }),
        question({ id: 'q2', type: 'ESSAY', options: [], rubric: 'Nêu đủ 3 bước' })
      ],
      { q1: ['a'], q2: 'Bài viết' }
    );

    expect(feedback).toEqual({ q1: { score: 1, comment: '' } });
  });
});

describe('scoreSkillExercise', () => {
  const questions = [
    { id: 'q1', points: 1 },
    { id: 'q2', points: 3 }
  ];

  it('weights each question by its points', () => {
    const result = scoreSkillExercise(
      questions,
      {
        q1: { score: 1, comment: '' },
        q2: { score: 0.5, comment: '' }
      },
      70
    );

    expect(result).toEqual({ score: 63, passed: false });
  });

  it('passes exactly at the pass percent', () => {
    const result = scoreSkillExercise(questions, { q1: { score: 0, comment: '' }, q2: { score: 1, comment: '' } }, 75);

    expect(result).toEqual({ score: 75, passed: true });
  });

  it('gives nothing for questions without feedback', () => {
    expect(scoreSkillExercise(questions, { q1: { score: 1, comment: '' } }, 20)).toEqual({ score: 25, passed: true });
  });

  it('fails an exercise without points', () => {
    expect(scoreSkillExercise([], {}, 0)).toEqual({ score: 0, passed: false });
  });
});
