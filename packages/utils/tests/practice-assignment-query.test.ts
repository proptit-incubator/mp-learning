import { describe, expect, it } from 'vitest';
import { ZMyPracticeAssignmentsQuery } from '../src/validation/practice';

describe('own practice assignment limit', () => {
  it('accepts an omitted limit and bounded integer strings', () => {
    expect(ZMyPracticeAssignmentsQuery.parse({})).toEqual({});
    expect(ZMyPracticeAssignmentsQuery.parse({ limit: '1' })).toEqual({ limit: 1 });
    expect(ZMyPracticeAssignmentsQuery.parse({ limit: '25' })).toEqual({ limit: 25 });
  });

  it.each(['0', '26', '-1', '1.5', '1e1', '', '999999999999999999999999'])('rejects %s', (limit) => {
    expect(ZMyPracticeAssignmentsQuery.safeParse({ limit }).success).toBe(false);
  });
});
