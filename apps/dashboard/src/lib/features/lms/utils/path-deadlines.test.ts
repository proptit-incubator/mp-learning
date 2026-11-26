import { describe, expect, it } from 'vitest';
import { learnerPathStatus, rankLearnerPaths } from './path-deadlines';

const now = Date.parse('2026-11-25T08:00:00Z');
const day = 86_400_000;
const dueIn = (days: number) => new Date(now + days * day).toISOString();
const item = { completed: false, requiredExpired: 0, overdue: false, dueDate: null };

describe('learner path deadlines', () => {
  it('reflects the 14-day report window without showing warnings on completed paths', () => {
    expect(learnerPathStatus({ ...item, dueDate: dueIn(-1) }, now)).toBe('overdue');
    expect(learnerPathStatus({ ...item, dueDate: dueIn(14) }, now)).toBe('dueSoon');
    expect(learnerPathStatus({ ...item, dueDate: dueIn(15) }, now)).toBe('active');
    expect(learnerPathStatus({ ...item, overdue: true, completed: true }, now)).toBe('completed');
    expect(learnerPathStatus({ ...item, overdue: true, requiredExpired: 1 }, now)).toBe('renewing');
  });

  it('prioritizes retakes and then the nearest deadlines without mutating the input', () => {
    const paths = [
      { ...item, id: 'undated' },
      { ...item, id: 'completed', completed: true, dueDate: dueIn(-6) },
      { ...item, id: 'soon', dueDate: dueIn(10) },
      { ...item, id: 'retake', requiredExpired: 1 },
      { ...item, id: 'overdue', dueDate: dueIn(-1) },
      { ...item, id: 'sooner', dueDate: dueIn(1) }
    ];
    expect(rankLearnerPaths(paths, now).map(({ path }) => path.id)).toEqual([
      'retake',
      'overdue',
      'sooner',
      'soon',
      'undated',
      'completed'
    ]);
    expect(paths[0].id).toBe('undated');
  });
});
