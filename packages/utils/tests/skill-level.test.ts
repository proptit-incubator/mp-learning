import { describe, expect, it } from 'vitest';

import {
  capLearningLevel,
  capPracticeLevel,
  summarizeSkillRatings,
  type SkillRatingInput
} from '../src/functions/skill-level';

const NOW = new Date('2026-11-20T00:00:00Z');

function daysAgo(days: number): string {
  return new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
}

function rating(source: SkillRatingInput['source'], level: number, ageDays: number): SkillRatingInput {
  return { source, level, createdAt: daysAgo(ageDays) };
}

describe('summarizeSkillRatings', () => {
  it('returns no level without ratings', () => {
    expect(summarizeSkillRatings([], NOW)).toEqual({ level: null, source: null, bySource: {} });
  });

  it('prefers a reviewer over AI practice, a manager and self ratings', () => {
    const summary = summarizeSkillRatings(
      [rating('SELF', 4, 1), rating('MANAGER', 3, 2), rating('PRACTICE', 2, 3), rating('REVIEW', 1, 30)],
      NOW
    );

    expect(summary.level).toBe(1);
    expect(summary.source).toBe('REVIEW');
    expect(summary.bySource.SELF?.level).toBe(4);
    expect(summary.bySource.MANAGER?.level).toBe(3);
  });

  it('uses the lower median of the five latest practice grades', () => {
    const summary = summarizeSkillRatings(
      [
        rating('PRACTICE', 1, 60),
        rating('PRACTICE', 4, 5),
        rating('PRACTICE', 3, 4),
        rating('PRACTICE', 2, 3),
        rating('PRACTICE', 3, 2),
        rating('PRACTICE', 2, 1)
      ],
      NOW
    );

    expect(summary.level).toBe(3);
    expect(summary.source).toBe('PRACTICE');
    expect(summary.bySource.PRACTICE).toEqual({ level: 3, count: 6, lastAt: daysAgo(1) });
  });

  it('takes the lower middle grade when an even number of grades counts', () => {
    const summary = summarizeSkillRatings([rating('PRACTICE', 2, 2), rating('PRACTICE', 4, 1)], NOW);

    expect(summary.level).toBe(2);
  });

  it('drops ratings older than their window, except self ratings', () => {
    const summary = summarizeSkillRatings(
      [rating('REVIEW', 4, 200), rating('PRACTICE', 4, 130), rating('MANAGER', 3, 190), rating('SELF', 2, 900)],
      NOW
    );

    expect(summary.level).toBe(2);
    expect(summary.source).toBe('SELF');
    expect(Object.keys(summary.bySource)).toEqual(['SELF']);
  });

  it('uses the latest rating of a single-rating source', () => {
    const summary = summarizeSkillRatings([rating('MANAGER', 2, 40), rating('MANAGER', 3, 10)], NOW);

    expect(summary.level).toBe(3);
    expect(summary.bySource.MANAGER?.count).toBe(2);
  });

  it('ranks exercise and course evidence below a manager and above self ratings', () => {
    const learning = [rating('SELF', 4, 1), rating('COURSE', 1, 3), rating('EXERCISE', 2, 2)];

    expect(summarizeSkillRatings(learning, NOW)).toMatchObject({ level: 2, source: 'EXERCISE' });
    expect(summarizeSkillRatings([...learning, rating('MANAGER', 3, 50)], NOW)).toMatchObject({
      level: 3,
      source: 'MANAGER'
    });
    expect(summarizeSkillRatings([rating('SELF', 4, 1), rating('COURSE', 1, 3)], NOW)).toMatchObject({
      level: 1,
      source: 'COURSE'
    });
  });

  it('keeps course and exercise evidence for a year', () => {
    const summary = summarizeSkillRatings([rating('COURSE', 2, 364), rating('EXERCISE', 2, 366)], NOW);

    expect(summary.source).toBe('COURSE');
    expect(Object.keys(summary.bySource)).toEqual(['COURSE']);
  });
});

describe('capLearningLevel', () => {
  it('caps course and exercise levels at the learning cap', () => {
    expect(capLearningLevel(4)).toBe(2);
    expect(capLearningLevel(2)).toBe(2);
    expect(capLearningLevel(1)).toBe(1);
  });
});

describe('capPracticeLevel', () => {
  it('caps grades by scenario difficulty', () => {
    expect(capPracticeLevel(4, 'EASY')).toBe(2);
    expect(capPracticeLevel(4, 'MEDIUM')).toBe(3);
    expect(capPracticeLevel(4, 'HARD')).toBe(4);
    expect(capPracticeLevel(1, 'EASY')).toBe(1);
  });
});
