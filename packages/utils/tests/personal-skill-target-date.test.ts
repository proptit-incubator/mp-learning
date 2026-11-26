import { describe, expect, it } from 'vitest';
import { ZPersonalSkillPlanTargetDate } from '../src/validation/skills';

describe('personal skill target date', () => {
  it.each(['0001-01-01', '2028-02-29', '9999-12-31', null])('accepts %s', (targetDate) => {
    expect(ZPersonalSkillPlanTargetDate.parse({ targetDate })).toEqual({ targetDate });
  });

  it.each([
    {},
    { targetDate: '' },
    { targetDate: '0000-01-01' },
    { targetDate: '2027-02-29' },
    { targetDate: '2028-2-29' },
    { targetDate: '2028-02-29T00:00:00Z' },
    { targetDate: null, profileId: 'other' },
    { targetDate: 20280229 }
  ])('rejects %j', (payload) => {
    expect(ZPersonalSkillPlanTargetDate.safeParse(payload).success).toBe(false);
  });
});
