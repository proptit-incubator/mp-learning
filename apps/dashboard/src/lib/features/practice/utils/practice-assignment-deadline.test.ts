import { describe, expect, it } from 'vitest';
import { isPracticeAssignmentOverdue } from './practice-assignment-deadline';

describe('practice assignment deadline', () => {
  it('becomes overdue at midnight in Vietnam, even while the UTC date is unchanged', () => {
    const beforeMidnight = new Date('2026-11-25T16:59:59Z');
    const midnight = new Date('2026-11-25T17:00:00Z');

    expect(isPracticeAssignmentOverdue('2026-11-25', beforeMidnight)).toBe(false);
    expect(isPracticeAssignmentOverdue('2026-11-25', midnight)).toBe(true);
    expect(isPracticeAssignmentOverdue('2026-11-26', midnight)).toBe(false);
    expect(isPracticeAssignmentOverdue(null, midnight)).toBe(false);
  });
});
