import { describe, expect, it } from 'vitest';

import {
  ZLearningPathAssignment,
  ZLearningPathCreate,
  ZLearningPathEvaluationInput
} from '../src/validation/learning-path';

const firstId = '9fabf7ae-0d6e-4bd3-b4f2-f0233f021b86';
const secondId = '5d60d461-2cf4-46a8-9908-dc32e9931b1a';

describe('learning path input', () => {
  it('preserves course order, trims the title and defaults to a sequential path', () => {
    const result = ZLearningPathCreate.parse({
      title: '  CSKH  ',
      courses: [{ courseId: secondId, required: false }, { courseId: firstId }]
    });

    expect(result).toEqual({
      title: 'CSKH',
      description: '',
      sequential: true,
      courses: [
        { courseId: secondId, required: false },
        { courseId: firstId, required: true }
      ]
    });
  });

  it('does not permit an empty or optional-only plan', () => {
    expect(ZLearningPathCreate.safeParse({ title: 'Test', courses: [] }).success).toBe(false);
    expect(
      ZLearningPathCreate.safeParse({ title: 'Test', courses: [{ courseId: firstId, required: false }] }).success
    ).toBe(false);
  });

  it('rejects repeated courses even when UUID capitalization differs', () => {
    const result = ZLearningPathCreate.safeParse({
      title: 'Test',
      courses: [{ courseId: firstId }, { courseId: firstId.toUpperCase() }]
    });

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0].path).toEqual(['courses', 1, 'courseId']);
  });

  it('deduplicates explicit assignment targets and preserves an offset deadline', () => {
    expect(
      ZLearningPathAssignment.parse({
        employeeIds: [firstId.toUpperCase(), firstId, secondId],
        dueDate: '2026-12-01T23:59:00+07:00'
      })
    ).toEqual({ employeeIds: [firstId, secondId], dueDate: '2026-12-01T23:59:00+07:00' });
  });

  it('rejects an empty assignment, an implicit broad target, and a deadline with no time zone', () => {
    expect(ZLearningPathAssignment.safeParse({ employeeIds: [] }).success).toBe(false);
    expect(ZLearningPathAssignment.safeParse({ employeeIds: [firstId], all: true }).success).toBe(false);
    expect(ZLearningPathAssignment.safeParse({ employeeIds: [firstId], dueDate: '2026-12-01T23:59:00' }).success).toBe(
      false
    );
  });

  it('only accepts no opportunity as an unscored follow-up answer', () => {
    const cycle = 'a'.repeat(32);
    const followUp = { cycle, phase: 'on_the_job', noOpportunity: true };
    expect(ZLearningPathEvaluationInput.parse(followUp)).toEqual(followUp);
    expect(ZLearningPathEvaluationInput.safeParse({ ...followUp, phase: 'after_learning' }).success).toBe(false);
    expect(ZLearningPathEvaluationInput.safeParse({ ...followUp, score: 1 }).success).toBe(false);
    expect(ZLearningPathEvaluationInput.safeParse({ ...followUp, noOpportunity: false }).success).toBe(false);
    expect(ZLearningPathEvaluationInput.safeParse({ cycle, phase: 'after_learning', score: 3 }).success).toBe(true);
  });
});
