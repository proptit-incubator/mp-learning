import { describe, expect, it } from 'vitest';
import { getVietnamDate, groupLearningAgenda } from './learning-agenda';
import type { AgendaSession } from './types';

const target = {
  id: 'required',
  courseId: 'course',
  title: 'Required course',
  required: true,
  state: 'not_started' as const
};
const path = {
  id: 'path',
  title: 'Required learning path',
  dueDate: '2026-11-25T17:00:00Z',
  completed: false,
  nextRequiredItemId: target.id,
  courses: [target]
};
const practice = { scenarioId: 'scenario', scenarioTitle: 'Practice', dueDate: '2026-11-26' };

function sessionCourse(id: string, lessonAt: string, sessionDurationMinutes = 60): AgendaSession {
  return {
    courseId: `course-${id}`,
    courseTitle: `Course ${id}`,
    lessonId: id,
    lessonTitle: `Session ${id}`,
    lessonAt,
    sessionDurationMinutes,
    response: null
  };
}

describe('learning agenda', () => {
  it('groups timestamps and date-only practice at Vietnam midnight', () => {
    const before = new Date('2026-11-25T16:59:59Z');
    const after = new Date('2026-11-25T17:00:00Z');
    expect(getVietnamDate(before)).toBe('2026-11-25');
    expect(getVietnamDate(after)).toBe('2026-11-26');
    expect(groupLearningAgenda([path], [practice], before).upcoming).toHaveLength(2);
    expect(groupLearningAgenda([path], [practice], after).today.map((item) => item.href)).toEqual([
      '/courses/course/lessons?next=true',
      '/lms/practice/scenario'
    ]);
    expect(groupLearningAgenda([{ ...path, dueDate: '2026-11-25 16:59:59+00' }], [], after).overdue).toHaveLength(1);
  });

  it('orders by date and stable identifier, skipping missing deadlines and inaccessible or finished paths', () => {
    const now = new Date('2026-11-26T05:00:00Z');
    const paths = [
      { ...path, id: 'z', dueDate: '2026-11-28T00:00:00Z' },
      { ...path, id: 'completed', completed: true },
      { ...path, id: 'undated', dueDate: null },
      { ...path, id: 'unavailable', courses: [{ ...target, courseId: null }] },
      { ...path, id: 'locked', courses: [{ ...target, state: 'locked' as const }] },
      { ...path, id: 'no-target', nextRequiredItemId: null },
      { ...path, id: 'a', dueDate: '2026-11-28T00:00:00Z' },
      { ...path, id: 'oldest', dueDate: '2026-11-20T00:00:00Z' }
    ];
    const assignments = [
      { ...practice, scenarioId: 'tomorrow', dueDate: '2026-11-27' },
      { ...practice, scenarioId: 'old', dueDate: '2026-11-25' },
      { ...practice, scenarioId: 'undated', dueDate: null },
      { ...practice, scenarioId: 'invalid', dueDate: '2026-11-31' }
    ];
    const groups = groupLearningAgenda(paths, assignments, now);
    expect(groups.overdue.map((item) => item.id)).toEqual(['path:oldest', 'practice:old']);
    expect(groups.today).toEqual([]);
    expect(groups.upcoming.map((item) => item.id)).toEqual(['practice:tomorrow', 'path:a', 'path:z']);
  });

  it('merges sessions by Vietnam date and chronological start time, keeping deadline behavior', () => {
    const now = new Date('2026-11-25T17:15:00Z');
    const courses = [
      sessionCourse('late', '2026-11-27T15:30:00+07:00'),
      sessionCourse('today', '2026-11-26 08:30:00+07'),
      sessionCourse('z-early', '2026-11-27T09:00:00+07:00'),
      sessionCourse('running', '2026-11-25T16:30:00Z', 90),
      sessionCourse('a-early', '2026-11-27T02:00:00Z')
    ];
    const groups = groupLearningAgenda([path], [practice], now, courses);
    expect(groups.overdue).toEqual([]);
    expect(groups.today.map((item) => item.id)).toEqual([
      'path:path',
      'practice:scenario',
      'session:running',
      'session:today'
    ]);
    expect(groups.upcoming.map((item) => item.id)).toEqual(['session:a-early', 'session:z-early', 'session:late']);
    expect(groups.today[2]).toEqual({
      id: 'session:running',
      kind: 'session',
      title: 'Session running',
      targetTitle: 'Course running',
      date: '2026-11-26',
      startsAt: '2026-11-25T16:30:00.000Z',
      sessionStatus: 'live',
      href: '/courses/course-running/lessons/running'
    });
  });

  it('omits missing, ended and invalid sessions without turning them into overdue tasks', () => {
    const now = new Date('2026-11-26T02:00:00Z');
    const courses = [
      sessionCourse('default-ended', '2026-11-26T01:00:00Z'),
      sessionCourse('short-ended', '2026-11-26T01:45:00Z', 15),
      sessionCourse('long-running', '2026-11-26T00:30:00Z', 120),
      sessionCourse('starting-now', '2026-11-26T02:00:00Z'),
      sessionCourse('invalid-duration', '2026-11-27T02:00:00Z', 0),
      sessionCourse('invalid-date', '2026-11-31T02:00:00Z'),
      sessionCourse('no-timezone', '2026-11-27T02:00:00'),
      sessionCourse('invalid-time', 'not-a-date'),
      sessionCourse('..', '2026-11-27T02:00:00Z'),
      { ...sessionCourse('locked', '2026-11-27T02:00:00Z'), lessonTitle: '' }
    ];
    const groups = groupLearningAgenda([], [], now, courses);
    expect(groups.overdue).toEqual([]);
    expect(groups.upcoming).toEqual([]);
    expect(groups.today.map((item) => item.id)).toEqual(['session:long-running', 'session:starting-now']);
    expect(groupLearningAgenda([], [], new Date('2026-11-26T03:00:00Z'), courses)).toEqual({
      overdue: [],
      today: [],
      upcoming: []
    });
  });
});
