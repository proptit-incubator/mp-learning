import { describe, expect, it } from 'vitest';
import { getPathFocus } from './path-focus';

const now = Date.parse('2026-12-01T12:00:00Z');
const path = {
  id: 'path-1',
  title: 'CSKH',
  completed: false,
  dueDate: null,
  requiredSatisfied: 0,
  requiredTotal: 1,
  nextRequiredItemId: 'required',
  courses: [{ id: 'required', courseId: 'course-1', title: 'Verify caller', state: 'not_started' }],
  readiness: null
};
const available = new Set(['course-1', 'course-2']);

describe('learner next action', () => {
  it('prioritizes required training that must be renewed over even an overdue ordinary path', () => {
    const renewal = { ...path, id: 'renewal', courses: [{ ...path.courses[0], state: 'expired' }] };
    const overdue = { ...path, id: 'overdue', dueDate: '2026-11-01T00:00:00Z' };
    expect(getPathFocus([overdue, renewal], available, now)).toMatchObject({ pathId: 'renewal', itemId: 'course-1' });
  });

  it('shows the earliest deadline and skips locked or unavailable next courses', () => {
    const urgent = { ...path, id: 'urgent', dueDate: '2026-12-02T00:00:00Z' };
    const locked = {
      ...path,
      id: 'locked',
      dueDate: '2026-11-01T00:00:00Z',
      courses: [{ ...path.courses[0], state: 'locked' }]
    };
    expect(getPathFocus([locked, path, urgent], available, now)?.pathId).toBe('urgent');
    expect(getPathFocus([path], new Set(), now)).toBeNull();
  });

  it('offers a mandatory retry but never offers optional practice or a duplicate pending QA action', () => {
    const qa = {
      ...path,
      completed: true,
      readiness: { status: 'retry', scenarioId: 'scenario-1', scenarioTitle: 'Handle the call' }
    };
    expect(getPathFocus([path, qa], available, now)).toMatchObject({
      kind: 'practice',
      state: 'retry',
      itemId: 'scenario-1'
    });
    expect(getPathFocus([{ ...qa, readiness: { ...qa.readiness, status: 'pending' } }], available, now)).toBeNull();
  });
});
