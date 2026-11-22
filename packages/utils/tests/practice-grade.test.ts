import { describe, expect, it } from 'vitest';

import {
  gradePracticeSkills,
  pickPracticeRecommendations,
  practiceDifficultyForLevel
} from '../src/functions/practice-grade';

describe('gradePracticeSkills', () => {
  it('returns null without skill levels', () => {
    expect(gradePracticeSkills([], 'MEDIUM')).toBeNull();
  });

  it('scores against what the difficulty can show', () => {
    expect(gradePracticeSkills([4, 4], 'EASY')).toEqual({ score: 100, passed: true });
    expect(gradePracticeSkills([3, 2], 'MEDIUM')).toEqual({ score: 83, passed: false });
    expect(gradePracticeSkills([3, 3], 'MEDIUM')).toEqual({ score: 100, passed: true });
    expect(gradePracticeSkills([3, 4], 'HARD')).toEqual({ score: 88, passed: true });
    expect(gradePracticeSkills([1, 2], 'EASY')).toEqual({ score: 75, passed: false });
  });
});

describe('practiceDifficultyForLevel', () => {
  it('raises difficulty with the level', () => {
    expect(practiceDifficultyForLevel(null)).toBe('EASY');
    expect(practiceDifficultyForLevel(1)).toBe('EASY');
    expect(practiceDifficultyForLevel(2)).toBe('MEDIUM');
    expect(practiceDifficultyForLevel(3)).toBe('HARD');
  });
});

describe('pickPracticeRecommendations', () => {
  const scenarios = [
    { id: 'easy-listen', difficulty: 'EASY' as const, skillIds: ['listen'] },
    { id: 'medium-listen', difficulty: 'MEDIUM' as const, skillIds: ['listen', 'retain'] },
    { id: 'hard-retain', difficulty: 'HARD' as const, skillIds: ['retain'] }
  ];

  it('takes the widest gap first and fits difficulty to the level', () => {
    const picks = pickPracticeRecommendations(
      [
        { skillId: 'listen', level: 2, targetLevel: 3 },
        { skillId: 'retain', level: null, targetLevel: 3 }
      ],
      scenarios,
      new Set(),
      3
    );

    expect(picks).toEqual([
      { scenarioId: 'medium-listen', skillId: 'retain' },
      { scenarioId: 'easy-listen', skillId: 'listen' }
    ]);
  });

  it('skips met targets, excluded scenarios and skills without a scenario', () => {
    const picks = pickPracticeRecommendations(
      [
        { skillId: 'listen', level: 3, targetLevel: 3 },
        { skillId: 'retain', level: 3, targetLevel: 4 },
        { skillId: 'upsell', level: 1, targetLevel: 3 }
      ],
      scenarios,
      new Set(['hard-retain']),
      3
    );

    expect(picks).toEqual([{ scenarioId: 'medium-listen', skillId: 'retain' }]);
  });

  it('stops at the limit', () => {
    const picks = pickPracticeRecommendations(
      [
        { skillId: 'listen', level: 1, targetLevel: 3 },
        { skillId: 'retain', level: 1, targetLevel: 3 }
      ],
      scenarios,
      new Set(),
      1
    );

    expect(picks).toHaveLength(1);
  });
});
