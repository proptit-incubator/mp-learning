import { describe, expect, it } from 'vitest';
import {
  officeBuddyCue,
  officeMissionMatches,
  officeStreak,
  officeStreakGap,
  planOfficeStreakFreezes,
  planOfficeMissions,
  type OfficeMissionCandidate
} from '../src/functions/office-journey';

function candidate(overrides: Partial<OfficeMissionCandidate>): OfficeMissionCandidate {
  return {
    kind: 'CONTINUE_COURSE',
    targetType: 'lesson',
    targetId: 'lesson-1',
    courseId: 'course-1',
    title: 'Lesson',
    skillName: null,
    estimatedMinutes: 5,
    ...overrides
  };
}

const assigned = candidate({ kind: 'ASSIGNED_PRACTICE', targetType: 'practice_scenario', targetId: 'scenario-a' });
const skill = candidate({ kind: 'SKILL_PRACTICE', targetType: 'practice_scenario', targetId: 'scenario-b' });
const lesson = candidate({ targetId: 'lesson-1' });
const secondLesson = candidate({ targetId: 'lesson-2' });
const thirdLesson = candidate({ targetId: 'lesson-3' });
const free = candidate({ kind: 'FREE_PRACTICE', targetType: 'practice_any', targetId: null });

describe('daily mission plan', () => {
  it('ranks a retry of a failed call above refreshing a proven skill, and both above lessons', () => {
    const retry = candidate({ kind: 'RETRY_CALL', targetType: 'practice_scenario', targetId: 'scenario-r' });
    const refresh = candidate({ kind: 'REFRESH_SKILL', targetType: 'practice_scenario', targetId: 'scenario-f' });
    const plan = planOfficeMissions([lesson, refresh, free, retry]);

    expect(plan.map((mission) => mission.kind)).toEqual(['RETRY_CALL', 'REFRESH_SKILL', 'CONTINUE_COURSE']);
  });

  it('puts assigned practice first, then skill practice, then the next lesson', () => {
    const plan = planOfficeMissions([lesson, free, skill, assigned]);

    expect(plan.map((mission) => mission.kind)).toEqual(['ASSIGNED_PRACTICE', 'SKILL_PRACTICE', 'CONTINUE_COURSE']);
  });

  it('never drops assigned practice in favour of anything else', () => {
    const assignments = ['a', 'b', 'c', 'd'].map((id) =>
      candidate({ kind: 'ASSIGNED_PRACTICE', targetType: 'practice_scenario', targetId: id })
    );

    expect(planOfficeMissions([lesson, skill, ...assignments]).map((mission) => mission.targetId)).toEqual([
      'a',
      'b',
      'c'
    ]);
  });

  it('mixes a practice call with lessons when the learner has no assignment', () => {
    const plan = planOfficeMissions([lesson, secondLesson, thirdLesson, free]);

    expect(plan.map((mission) => mission.targetType)).toEqual(['lesson', 'lesson', 'practice_any']);
  });

  it('does not offer the same lesson or scenario twice', () => {
    const duplicate = candidate({ kind: 'SKILL_PRACTICE', targetType: 'practice_scenario', targetId: 'scenario-a' });

    expect(planOfficeMissions([assigned, duplicate, lesson]).map((mission) => mission.targetId)).toEqual([
      'scenario-a',
      'lesson-1'
    ]);
  });

  it('returns a shorter plan when there is little to do, and an empty one when there is nothing', () => {
    expect(planOfficeMissions([lesson])).toHaveLength(1);
    expect(planOfficeMissions([])).toEqual([]);
  });
});

describe('mission completion', () => {
  it('completes a lesson mission only with that lesson', () => {
    const mission = { targetType: 'lesson', targetId: 'lesson-1' };

    expect(officeMissionMatches(mission, { type: 'lesson', lessonId: 'lesson-1' })).toBe(true);
    expect(officeMissionMatches(mission, { type: 'lesson', lessonId: 'lesson-2' })).toBe(false);
    expect(officeMissionMatches(mission, { type: 'practice', scenarioId: 'lesson-1' })).toBe(false);
  });

  it('completes a scenario mission with that scenario and a free practice mission with any call', () => {
    const scenario = { targetType: 'practice_scenario', targetId: 'scenario-a' };
    const any = { targetType: 'practice_any', targetId: null };

    expect(officeMissionMatches(scenario, { type: 'practice', scenarioId: 'scenario-a' })).toBe(true);
    expect(officeMissionMatches(scenario, { type: 'practice', scenarioId: 'scenario-b' })).toBe(false);
    expect(officeMissionMatches(any, { type: 'practice', scenarioId: 'scenario-b' })).toBe(true);
    expect(officeMissionMatches(any, { type: 'lesson', lessonId: 'lesson-1' })).toBe(false);
  });
});

describe('buddy cue', () => {
  const streak = { current: 0, hasLearnedToday: false };
  const open = { kind: 'CONTINUE_COURSE', status: 'OPEN' };
  const done = { kind: 'CONTINUE_COURSE', status: 'DONE' };

  it('follows the state of the day', () => {
    expect(officeBuddyCue([], streak)).toBe('FREE_DAY');
    expect(officeBuddyCue([done, done], streak)).toBe('PLAN_DONE');
    expect(officeBuddyCue([open, { kind: 'ASSIGNED_PRACTICE', status: 'OPEN' }], streak)).toBe('ASSIGNED_WAITING');
    expect(officeBuddyCue([open], { current: 4, hasLearnedToday: false })).toBe('STREAK_AT_RISK');
    expect(officeBuddyCue([open, done], { current: 4, hasLearnedToday: true })).toBe('KEEP_GOING');
    expect(officeBuddyCue([open, open], streak)).toBe('START');
  });
});

describe('learning streak', () => {
  it('is zero for someone who has never learned', () => {
    expect(officeStreak([], '2026-03-04')).toMatchObject({ current: 0, longest: 0, totalDays: 0, plantStage: 0 });
  });

  it('counts consecutive working days up to today', () => {
    const streak = officeStreak(['2026-03-02', '2026-03-03', '2026-03-04'], '2026-03-04');

    expect(streak).toMatchObject({ current: 3, longest: 3, daysThisWeek: 3, hasLearnedToday: true });
  });

  it('keeps yesterday’s streak alive until today is over', () => {
    const streak = officeStreak(['2026-03-02', '2026-03-03'], '2026-03-04');

    expect(streak).toMatchObject({ current: 2, hasLearnedToday: false });
  });

  it('breaks when a working day is missed, but remembers the longest run', () => {
    const streak = officeStreak(['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-06'], '2026-03-06');

    expect(streak).toMatchObject({ current: 1, longest: 3 });
  });

  it('does not break over a protected weekend', () => {
    const streak = officeStreak(['2026-03-05', '2026-03-06', '2026-03-09'], '2026-03-09');

    expect(streak).toMatchObject({ current: 3, longest: 3 });
  });

  it('counts learning on a rest day as a day of the streak', () => {
    const streak = officeStreak(['2026-03-06', '2026-03-07', '2026-03-09'], '2026-03-09');

    expect(streak.current).toBe(3);
  });

  it('honours a different set of rest days for shift workers', () => {
    const days = ['2026-03-05', '2026-03-06', '2026-03-09'];

    expect(officeStreak(days, '2026-03-09', [1, 2]).current).toBe(1);
    expect(officeStreak(['2026-03-08', '2026-03-11'], '2026-03-11', [1, 2]).current).toBe(2);
  });

  it('counts the days of the current week from Monday', () => {
    const streak = officeStreak(['2026-03-01', '2026-03-02', '2026-03-04'], '2026-03-05');

    expect(streak.daysThisWeek).toBe(2);
  });

  it('grows the plant with total learning days and never shrinks it after a break', () => {
    const fiveDays = ['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09'];

    expect(officeStreak(['2026-03-04'], '2026-03-04').plantStage).toBe(1);
    expect(officeStreak(fiveDays, '2026-03-04')).toMatchObject({ current: 0, plantStage: 2, totalDays: 5 });
  });
});

describe('streak freezes', () => {
  // 2026-03-02 is a Monday.
  it('finds the working days missed since the last learning day, skipping weekends and covered days', () => {
    expect(officeStreakGap(['2026-03-02'], [], '2026-03-05')).toEqual(['2026-03-03', '2026-03-04']);
    expect(officeStreakGap(['2026-03-06'], [], '2026-03-09')).toEqual([]);
    expect(officeStreakGap(['2026-03-02'], ['2026-03-03'], '2026-03-05')).toEqual(['2026-03-04']);
    expect(officeStreakGap(['2026-03-04'], [], '2026-03-05')).toEqual([]);
    expect(officeStreakGap([], [], '2026-03-05')).toEqual([]);
  });

  it('uses the free monthly freezes first, then bought ones, and refuses a gap it cannot cover', () => {
    expect(planOfficeStreakFreezes(['2026-03-03'], {}, 0)).toEqual([{ day: '2026-03-03', source: 'MONTHLY' }]);
    expect(planOfficeStreakFreezes(['2026-03-03', '2026-03-04'], { '2026-03': 1 }, 1)).toEqual([
      { day: '2026-03-03', source: 'MONTHLY' },
      { day: '2026-03-04', source: 'PURCHASED' }
    ]);
    expect(planOfficeStreakFreezes(['2026-03-03', '2026-03-04', '2026-03-05'], { '2026-03': 2 }, 2)).toBeNull();
    expect(planOfficeStreakFreezes([], {}, 0)).toEqual([]);
  });

  it('counts the free freezes per calendar month', () => {
    expect(planOfficeStreakFreezes(['2026-03-31', '2026-04-01'], { '2026-03': 2 }, 1)).toEqual([
      { day: '2026-03-31', source: 'PURCHASED' },
      { day: '2026-04-01', source: 'MONTHLY' }
    ]);
  });

  it('keeps a streak through a covered day without counting the day itself', () => {
    const days = ['2026-03-02', '2026-03-04'];

    expect(officeStreak(days, '2026-03-04').current).toBe(1);
    expect(officeStreak(days, '2026-03-04', [0, 6], ['2026-03-03']).current).toBe(2);
  });
});
