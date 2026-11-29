import { describe, expect, it } from 'vitest';
import {
  OFFICE_MAX_LEVEL,
  OFFICE_RANKS,
  officeLevelForXp,
  officeLevelProgress,
  officeLevelUpCoinReward,
  officeLevelsReached,
  officeRankForLevel,
  officeTotalXpForLevel,
  officeXpToNextLevel
} from '../src/functions/office-level';

describe('office level curve', () => {
  it('follows round(100 * L^1.25 / 10) * 10 for each step', () => {
    expect(officeXpToNextLevel(1)).toBe(100);
    expect(officeXpToNextLevel(2)).toBe(240);
    expect(officeXpToNextLevel(3)).toBe(390);
    expect(officeXpToNextLevel(10)).toBe(1780);

    for (let level = 1; level < OFFICE_MAX_LEVEL; level += 1) {
      expect(officeXpToNextLevel(level)).toBe(Math.round((100 * Math.pow(level, 1.25)) / 10) * 10);
      expect(officeXpToNextLevel(level) % 10).toBe(0);
    }
  });

  it('derives each level threshold from the sum of the steps before it', () => {
    expect(officeTotalXpForLevel(1)).toBe(0);
    expect(officeTotalXpForLevel(2)).toBe(100);
    expect(officeTotalXpForLevel(3)).toBe(340);
    expect(officeTotalXpForLevel(4)).toBe(730);

    for (let level = 2; level <= OFFICE_MAX_LEVEL; level += 1) {
      expect(officeTotalXpForLevel(level) - officeTotalXpForLevel(level - 1)).toBe(officeXpToNextLevel(level - 1));
    }
  });

  it('changes level exactly on the threshold', () => {
    expect(officeLevelForXp(0)).toBe(1);
    expect(officeLevelForXp(99)).toBe(1);
    expect(officeLevelForXp(100)).toBe(2);
    expect(officeLevelForXp(339)).toBe(2);
    expect(officeLevelForXp(340)).toBe(3);

    for (let level = 2; level <= OFFICE_MAX_LEVEL; level += 1) {
      const threshold = officeTotalXpForLevel(level);
      expect(officeLevelForXp(threshold - 1)).toBe(level - 1);
      expect(officeLevelForXp(threshold)).toBe(level);
    }
  });

  it('treats negative and fractional EXP as the whole EXP below it', () => {
    expect(officeLevelForXp(-50)).toBe(1);
    expect(officeLevelForXp(99.9)).toBe(1);
    expect(officeLevelProgress(-1).totalXp).toBe(0);
  });

  it('keeps counting EXP at the top level without a next threshold', () => {
    const top = officeTotalXpForLevel(OFFICE_MAX_LEVEL);
    const progress = officeLevelProgress(top + 5_000);

    expect(officeXpToNextLevel(OFFICE_MAX_LEVEL)).toBe(0);
    expect(officeLevelForXp(top + 1_000_000)).toBe(OFFICE_MAX_LEVEL);
    expect(progress).toMatchObject({
      level: OFFICE_MAX_LEVEL,
      isMaxLevel: true,
      xpForNextLevel: null,
      xpIntoLevel: 5_000,
      totalXp: top + 5_000
    });
  });

  it('reports progress inside a level', () => {
    expect(officeLevelProgress(150)).toEqual({
      level: 2,
      totalXp: 150,
      xpIntoLevel: 50,
      xpForNextLevel: 240,
      isMaxLevel: false
    });
  });

  it('lists every level crossed by one award, lowest first', () => {
    expect(officeLevelsReached(0, 99)).toEqual([]);
    expect(officeLevelsReached(90, 100)).toEqual([2]);
    expect(officeLevelsReached(0, 730)).toEqual([2, 3, 4]);
    expect(officeLevelsReached(730, 730)).toEqual([]);
  });

  it('never reports a level above the top level', () => {
    const top = officeTotalXpForLevel(OFFICE_MAX_LEVEL);

    expect(officeLevelsReached(top - 1, top + 999_999)).toEqual([OFFICE_MAX_LEVEL]);
    expect(officeLevelsReached(top, top + 999_999)).toEqual([]);
  });

  it('pays 50 Coin per new level by default and honours a configured rate', () => {
    expect(officeLevelUpCoinReward(2)).toBe(100);
    expect(officeLevelUpCoinReward(30)).toBe(1500);
    expect(officeLevelUpCoinReward(4, 10)).toBe(40);
    expect(officeLevelUpCoinReward(4, -5)).toBe(0);
  });
});

describe('office ranks', () => {
  it('covers levels 1 to 30 without gaps or overlaps', () => {
    for (let level = 1; level <= OFFICE_MAX_LEVEL; level += 1) {
      const matching = OFFICE_RANKS.filter((rank) => level >= rank.minLevel && level <= rank.maxLevel);
      expect(matching).toHaveLength(1);
    }
  });

  it('maps boundary levels to the documented rank and slot count', () => {
    expect(officeRankForLevel(1)).toMatchObject({ key: 'ROOKIE', decorSlots: 6 });
    expect(officeRankForLevel(5).key).toBe('ROOKIE');
    expect(officeRankForLevel(6)).toMatchObject({ key: 'AGENT', decorSlots: 10 });
    expect(officeRankForLevel(11).key).toBe('AGENT_SILVER');
    expect(officeRankForLevel(16).key).toBe('AGENT_GOLD');
    expect(officeRankForLevel(21).key).toBe('SENIOR');
    expect(officeRankForLevel(26)).toMatchObject({ key: 'MASTER', decorSlots: 26 });
    expect(officeRankForLevel(99).key).toBe('MASTER');
  });
});
