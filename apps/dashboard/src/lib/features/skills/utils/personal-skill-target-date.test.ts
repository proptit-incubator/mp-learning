import { describe, expect, it } from 'vitest';
import { datedPersonalSkills, formatPersonalTargetDate, personalTargetDateStatus } from './personal-skill-target-date';

describe('private personal goals', () => {
  it('changes the date status at Vietnam midnight', () => {
    const before = new Date('2026-11-25T16:59:59Z');
    const after = new Date('2026-11-25T17:00:00Z');
    expect(personalTargetDateStatus('2026-11-25', before)).toBe('today');
    expect(personalTargetDateStatus('2026-11-26', before)).toBe('upcoming');
    expect(personalTargetDateStatus('2026-11-25', after)).toBe('passed');
    expect(personalTargetDateStatus('2026-11-26', after)).toBe('today');
  });

  it('formats the calendar day independently of the browser timezone', () => {
    expect(formatPersonalTargetDate('2028-02-29', 'en')).toBe('Feb 29, 2028');
    expect(formatPersonalTargetDate('2028-02-29', 'vi')).toContain('29');
  });

  it('includes only active dated skills, earliest first', () => {
    const items = [
      { skillId: 'later', name: 'Later', icon: '', status: 'ACTIVE', targetDate: '2026-12-01' },
      { skillId: 'archived', name: 'Archived', icon: '', status: 'ARCHIVED', targetDate: '2026-11-01' },
      { skillId: 'undated', name: 'Undated', icon: '', status: 'ACTIVE', targetDate: null },
      { skillId: 'earlier', name: 'Earlier', icon: '', status: 'ACTIVE', targetDate: '2026-11-26' }
    ];
    expect(datedPersonalSkills({ items, limit: 5 }).map((item) => item.skillId)).toEqual(['earlier', 'later']);
  });
});
