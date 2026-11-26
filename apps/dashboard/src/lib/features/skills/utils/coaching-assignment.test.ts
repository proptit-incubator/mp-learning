import { describe, expect, it } from 'vitest';
import { PRACTICE_ASSIGNMENT_MAX_PEOPLE, ZPracticeAssignmentCreate } from '@cio/utils/validation/practice';
import { getCoachingMembers, isCoachingSelectionValid } from './coaching-assignment';
import type { TeamSkillMember, TeamSkills } from './types';

function member(profileId: string, level: number | null, targetLevel: number | null): TeamSkillMember {
  return {
    profileId,
    fullname: `Employee ${profileId}`,
    employeeCode: '',
    isDirectReport: true,
    jobRoleId: null,
    jobRoleName: null,
    departmentId: null,
    readiness: null,
    cells: { skill: { level, targetLevel, source: null, isCore: true } }
  };
}

describe('team coaching eligibility', () => {
  it('uses only in-scope members with a target gap, including unrated employees, and removes duplicates', () => {
    const item: TeamSkills['actions']['weakSkills'][number] = {
      skillId: 'skill',
      name: 'Skill',
      total: 4,
      belowProfileIds: ['below', 'unrated', 'outside', 'below', 'at-target', 'no-target'],
      scenario: null
    };
    const members = [
      member('below', 2, 3),
      member('unrated', null, 3),
      member('at-target', 3, 3),
      member('no-target', 1, null)
    ];
    expect(getCoachingMembers(item, members).map((person) => person.profileId)).toEqual(['below', 'unrated']);
  });

  it('rejects empty selections, any out-of-scope recipient, and a recipient removed from the current gap', () => {
    const eligible = new Set(['first', 'second']);
    expect(isCoachingSelectionValid(new Set(), eligible)).toBe(false);
    expect(isCoachingSelectionValid(new Set(['first']), eligible)).toBe(true);
    expect(isCoachingSelectionValid(new Set(['first', 'outside']), eligible)).toBe(false);
    expect(isCoachingSelectionValid(new Set(['first', 'second']), new Set(['first']))).toBe(false);
  });

  it('enforces the existing assignment cap even when every recipient is eligible', () => {
    const eligible = new Set(Array.from({ length: PRACTICE_ASSIGNMENT_MAX_PEOPLE + 1 }, (_, index) => String(index)));
    const withinCap = new Set([...eligible].slice(0, PRACTICE_ASSIGNMENT_MAX_PEOPLE));
    expect(isCoachingSelectionValid(withinCap, eligible)).toBe(true);
    expect(isCoachingSelectionValid(eligible, eligible)).toBe(false);
  });

  it('uses the existing date-only and coaching guidance validation', () => {
    const assignment = {
      scenarioId: '11111111-1111-4111-8111-111111111111',
      profileIds: ['22222222-2222-4222-8222-222222222222'],
      dueDate: '2026-12-01',
      note: '  Practise the opening greeting.  '
    };
    expect(ZPracticeAssignmentCreate.parse(assignment)).toMatchObject({
      dueDate: '2026-12-01',
      note: 'Practise the opening greeting.'
    });
    expect(ZPracticeAssignmentCreate.safeParse({ ...assignment, dueDate: null, note: '' }).success).toBe(true);
    expect(ZPracticeAssignmentCreate.safeParse({ ...assignment, dueDate: '2026-12-01T00:00:00Z' }).success).toBe(false);
    expect(ZPracticeAssignmentCreate.safeParse({ ...assignment, note: 'x'.repeat(501) }).success).toBe(false);
  });
});
