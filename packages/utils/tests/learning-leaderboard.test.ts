import { describe, expect, it } from 'vitest';
import {
  learningDaysInclusive,
  learningPeriodStartDay,
  rankDepartments,
  rankLearners,
  shiftLearningDay,
  type LearnerXpFacts
} from '../src/functions/learning-leaderboard';
import { ZDepartmentLeaderboardQuery, ZLeaderboardQuery } from '../src/validation/learning-stats';

function learner(overrides: Partial<LearnerXpFacts> & { profileId: string }): LearnerXpFacts {
  return {
    fullname: overrides.profileId,
    xp: 0,
    lastEarnedAt: '2026-11-30T03:00:00Z',
    ...overrides
  };
}

describe('learningPeriodStartDay', () => {
  it('starts the week on Monday', () => {
    expect(learningPeriodStartDay('week', '2026-12-01')).toBe('2026-11-30');
    expect(learningPeriodStartDay('week', '2026-11-30')).toBe('2026-11-30');
    expect(learningPeriodStartDay('week', '2026-12-06')).toBe('2026-11-30');
  });

  it('starts the month on the first and has no start for all time', () => {
    expect(learningPeriodStartDay('month', '2026-12-17')).toBe('2026-12-01');
    expect(learningPeriodStartDay('all', '2026-12-17')).toBeNull();
  });
});

describe('day arithmetic', () => {
  it('shifts across months and counts both ends', () => {
    expect(shiftLearningDay('2026-12-01', -1)).toBe('2026-11-30');
    expect(learningDaysInclusive('2026-11-25', '2026-12-01')).toBe(7);
    expect(learningDaysInclusive('2026-12-01', '2026-12-01')).toBe(1);
    expect(learningDaysInclusive('2026-12-05', '2026-12-01')).toBe(1);
  });
});

describe('rankLearners', () => {
  it('drops learners without EXP and ranks by EXP', () => {
    const ranked = rankLearners([
      learner({ profileId: 'idle' }),
      learner({ profileId: 'low', xp: 20 }),
      learner({ profileId: 'high', xp: 60 })
    ]);

    expect(ranked.map((entry) => [entry.profileId, entry.rank, entry.xp])).toEqual([
      ['high', 1, 60],
      ['low', 2, 20]
    ]);
  });

  it('breaks ties by earlier last EXP, then name', () => {
    const ranked = rankLearners([
      learner({ profileId: 'late', fullname: 'An', xp: 100, lastEarnedAt: '2026-11-30T09:00:00Z' }),
      learner({ profileId: 'early', fullname: 'Bình', xp: 100, lastEarnedAt: '2026-11-30T08:00:00Z' }),
      learner({ profileId: 'same-b', fullname: 'Bảo', xp: 40 }),
      learner({ profileId: 'same-a', fullname: 'An', xp: 40 })
    ]);

    expect(ranked.map((entry) => entry.profileId)).toEqual(['early', 'late', 'same-a', 'same-b']);
  });
});

describe('ZLeaderboardQuery', () => {
  it('defaults to this week, top 10, and bounds the limit', () => {
    expect(ZLeaderboardQuery.parse({})).toEqual({ period: 'week', limit: 10 });
    expect(ZLeaderboardQuery.parse({ period: 'all', limit: '50' })).toEqual({ period: 'all', limit: 50 });
    expect(ZLeaderboardQuery.safeParse({ limit: '51' }).success).toBe(false);
    expect(ZLeaderboardQuery.safeParse({ period: 'year' }).success).toBe(false);
  });

  it('accepts an optional department id', () => {
    const departmentId = '0b6f3a52-6a4f-4f0e-9a51-0c2f8f1d2b7e';

    expect(ZLeaderboardQuery.parse({ departmentId }).departmentId).toBe(departmentId);
    expect(ZLeaderboardQuery.safeParse({ departmentId: 'sales' }).success).toBe(false);
    expect(ZDepartmentLeaderboardQuery.parse({})).toEqual({ period: 'week' });
  });
});

describe('rankDepartments', () => {
  const department = (departmentId: string, name: string, memberCount = 3) => ({
    departmentId,
    name,
    memberCount,
    isViewerDepartment: false
  });

  it('sums EXP per department, counts members with EXP and names the top member', () => {
    const ranked = rankDepartments(
      [department('sales', 'Kinh doanh'), department('care', 'Chăm sóc khách hàng'), department('idle', 'Đào tạo')],
      [
        { departmentId: 'care', fullname: 'An', xp: 60 },
        { departmentId: 'sales', fullname: 'Bình', xp: 40 },
        { departmentId: null, fullname: 'Chi', xp: 500 },
        { departmentId: 'sales', fullname: 'Dũng', xp: 30 },
        { departmentId: 'care', fullname: 'Giang', xp: 0 }
      ]
    );

    expect(ranked.map((entry) => [entry.rank, entry.departmentId, entry.xp, entry.rankedMembers])).toEqual([
      [1, 'sales', 70, 2],
      [2, 'care', 60, 1],
      [3, 'idle', 0, 0]
    ]);
    expect(ranked[0].topMember).toEqual({ fullname: 'Bình', xp: 40 });
    expect(ranked[2].topMember).toBeNull();
  });

  it('breaks ties by members with EXP, then by name', () => {
    const ranked = rankDepartments(
      [department('b', 'Telesales'), department('a', 'Kinh doanh'), department('c', 'Đào tạo')],
      [
        { departmentId: 'b', fullname: 'An', xp: 30 },
        { departmentId: 'a', fullname: 'Bình', xp: 20 },
        { departmentId: 'a', fullname: 'Chi', xp: 10 }
      ]
    );

    expect(ranked.map((entry) => entry.departmentId)).toEqual(['a', 'b', 'c']);
  });
});
