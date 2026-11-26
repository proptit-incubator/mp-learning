import { describe, expect, it } from 'vitest';

import { daysUntil, isSkillProven, skillJourneyStatus, skillLevelValidUntil } from '../src/functions/skill-journey';
import { summarizeSkillRatings, type SkillRatingInput } from '../src/functions/skill-level';

const NOW = new Date('2026-11-25T00:00:00Z');

function daysAgo(days: number): string {
  return new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
}

function summaryOf(...ratings: [SkillRatingInput['source'], number, number][]) {
  return summarizeSkillRatings(
    ratings.map(([source, level, ageDays]) => ({ source, level, createdAt: daysAgo(ageDays) })),
    NOW
  );
}

describe('skillLevelValidUntil', () => {
  it('is null without ratings', () => {
    expect(skillLevelValidUntil(summaryOf())).toBeNull();
  });

  it('never expires a self rating', () => {
    expect(skillLevelValidUntil(summaryOf(['SELF', 3, 400]))).toBeNull();
  });

  it('adds the practice window to the latest practice call', () => {
    const validUntil = skillLevelValidUntil(summaryOf(['PRACTICE', 3, 100], ['PRACTICE', 3, 20]));

    expect(daysUntil(validUntil!, NOW)).toBe(100);
  });

  it('follows the reviewer window when a reviewer rated the skill', () => {
    const validUntil = skillLevelValidUntil(summaryOf(['PRACTICE', 3, 1], ['REVIEW', 3, 30]));

    expect(daysUntil(validUntil!, NOW)).toBe(150);
  });
});

describe('daysUntil', () => {
  it('rounds a partial day up and never goes negative', () => {
    expect(daysUntil('2026-11-25T06:00:00Z', NOW)).toBe(1);
    expect(daysUntil('2026-11-20T00:00:00Z', NOW)).toBe(0);
  });
});

describe('skillJourneyStatus', () => {
  it('reports NONE without a level', () => {
    expect(skillJourneyStatus(summaryOf(), 3, NOW)).toBe('NONE');
  });

  it('reports BELOW under the target', () => {
    expect(skillJourneyStatus(summaryOf(['PRACTICE', 2, 3]), 3, NOW)).toBe('BELOW');
  });

  it('reports UNVERIFIED when only a manager or self rating reaches the target', () => {
    expect(skillJourneyStatus(summaryOf(['MANAGER', 3, 3]), 3, NOW)).toBe('UNVERIFIED');
    expect(skillJourneyStatus(summaryOf(['SELF', 4, 3]), 3, NOW)).toBe('UNVERIFIED');
  });

  it('reports PROVEN for a verified level at target with time left', () => {
    expect(skillJourneyStatus(summaryOf(['PRACTICE', 3, 10]), 3, NOW)).toBe('PROVEN');
  });

  it('reports EXPIRING inside the last two weeks of the window', () => {
    expect(skillJourneyStatus(summaryOf(['PRACTICE', 3, 108]), 3, NOW)).toBe('EXPIRING');
    expect(skillJourneyStatus(summaryOf(['PRACTICE', 3, 105]), 3, NOW)).toBe('PROVEN');
  });
});

describe('isSkillProven', () => {
  it('counts proven and expiring skills only', () => {
    expect(isSkillProven('PROVEN')).toBe(true);
    expect(isSkillProven('EXPIRING')).toBe(true);
    expect(isSkillProven('UNVERIFIED')).toBe(false);
    expect(isSkillProven('BELOW')).toBe(false);
    expect(isSkillProven('NONE')).toBe(false);
  });
});
