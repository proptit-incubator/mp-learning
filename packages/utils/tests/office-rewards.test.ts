import { describe, expect, it } from 'vitest';
import { OFFICE_CATALOG_SEED } from '../src/constants/office-catalog';
import { officeLevelForXp, officeLevelUpCoinReward, officeLevelsReached } from '../src/functions/office-level';
import {
  OFFICE_DEFAULT_REWARD_RULES,
  officeAwardKey,
  officeAwardsForEvent,
  officeBusinessDay,
  officeCoinForXp,
  type OfficeLearningEvent,
  type OfficeRewardRules
} from '../src/functions/office-rewards';

const rules = OFFICE_DEFAULT_REWARD_RULES;

function practiceEvent(difficulty: 'EASY' | 'MEDIUM' | 'HARD', passed: boolean): OfficeLearningEvent {
  return { type: 'practice.call.graded', payload: { callId: 'call-1', scenarioId: 'scenario-1', difficulty, passed } };
}

describe('office reward rules', () => {
  it('pays 20 EXP and 10 Coin for a completed lesson', () => {
    const awards = officeAwardsForEvent(
      { type: 'learning.lesson.completed', payload: { lessonId: 'lesson-1', courseId: 'course-1' } },
      rules
    );

    expect(awards).toEqual([
      { rule: 'LESSON_COMPLETED', sourceType: 'lesson', sourceId: 'lesson-1', xp: 20, coin: 10 }
    ]);
  });

  it('pays only the completion award for a failed practice call', () => {
    const awards = officeAwardsForEvent(practiceEvent('HARD', false), rules);

    expect(awards.map((award) => award.rule)).toEqual(['PRACTICE_COMPLETED']);
    expect(awards[0].xp).toBe(40);
  });

  it('adds the pass bonus for a passed call and the hard bonus only on a hard scenario', () => {
    const medium = officeAwardsForEvent(practiceEvent('MEDIUM', true), rules);
    const hard = officeAwardsForEvent(practiceEvent('HARD', true), rules);

    expect(medium.map((award) => award.rule)).toEqual(['PRACTICE_COMPLETED', 'PRACTICE_PASSED']);
    expect(medium.reduce((sum, award) => sum + award.xp, 0)).toBe(60);
    expect(hard.map((award) => award.rule)).toEqual(['PRACTICE_COMPLETED', 'PRACTICE_PASSED', 'PRACTICE_HARD_PASSED']);
    expect(hard.reduce((sum, award) => sum + award.xp, 0)).toBe(100);
  });

  it('rounds Coin down per award and never goes negative', () => {
    expect(officeCoinForXp(20, 0.5)).toBe(10);
    expect(officeCoinForXp(25, 0.5)).toBe(12);
    expect(officeCoinForXp(1, 0.5)).toBe(0);
    expect(officeCoinForXp(20, -1)).toBe(0);
  });

  it('applies edited EXP values and Coin rate from the rule set', () => {
    const edited: OfficeRewardRules = { ...rules, coinRate: 1, xp: { ...rules.xp, LESSON_COMPLETED: 35 } };
    const [award] = officeAwardsForEvent(
      { type: 'learning.lesson.completed', payload: { lessonId: 'lesson-1', courseId: null } },
      edited
    );

    expect(award).toMatchObject({ xp: 35, coin: 35 });
  });

  it('pays a passed exercise, and its high-score bonus only from 90%', () => {
    const exercise = (scorePercent: number | null) =>
      officeAwardsForEvent(
        { type: 'learning.exercise.completed', payload: { exerciseId: 'quiz-1', courseId: 'course-1', scorePercent } },
        rules
      ).map((award) => award.rule);

    expect(exercise(95)).toEqual(['EXERCISE_PASSED', 'EXERCISE_HIGH_SCORE']);
    expect(exercise(90)).toEqual(['EXERCISE_PASSED', 'EXERCISE_HIGH_SCORE']);
    expect(exercise(89)).toEqual(['EXERCISE_PASSED']);
    expect(exercise(null)).toEqual(['EXERCISE_PASSED']);
  });

  it('pays a completed course and an attended live class once per source', () => {
    const [course] = officeAwardsForEvent({ type: 'learning.course.completed', payload: { courseId: 'c-1' } }, rules);
    const [live] = officeAwardsForEvent(
      { type: 'learning.live.attended', payload: { lessonId: 'l-1', courseId: 'c-1' } },
      rules
    );

    expect(course).toMatchObject({ rule: 'COURSE_COMPLETED', sourceType: 'course', xp: 300, coin: 150 });
    expect(live).toMatchObject({ rule: 'LIVE_ATTENDED', sourceType: 'live_lesson', xp: 50, coin: 25 });
    expect(officeAwardKey(course)).toBe('COURSE_COMPLETED:course:c-1');
  });

  it('builds one stable key per rule and source', () => {
    const [first, second] = officeAwardsForEvent(practiceEvent('EASY', true), rules);

    expect(officeAwardKey(first)).toBe('PRACTICE_COMPLETED:practice_call:call-1');
    expect(officeAwardKey(second)).toBe('PRACTICE_PASSED:practice_call:call-1');
    expect(officeAwardKey(first)).toBe(officeAwardKey({ ...first }));
  });
});

describe('office business day', () => {
  it('uses the Vietnam calendar day, not the UTC one', () => {
    expect(officeBusinessDay('2026-03-01T16:59:59Z')).toBe('2026-03-01');
    expect(officeBusinessDay('2026-03-01T17:00:00Z')).toBe('2026-03-02');
    expect(officeBusinessDay(new Date('2026-12-31T17:30:00Z'))).toBe('2027-01-01');
  });

  it('accepts another business time zone', () => {
    expect(officeBusinessDay('2026-03-01T17:00:00Z', 'UTC')).toBe('2026-03-01');
  });
});

interface LearnerPersona {
  lessonsPerDay: number;
  practiceCallsPerDay: number;
  passRate: number;
  activeDaysPerWeek: number;
}

/** Plays a persona forward day by day and returns the day each balance milestone was first reached. */
function simulateEconomy(persona: LearnerPersona, days: number) {
  let totalXp = 0;
  let coinEarned = 0;
  let firstPurchaseDay: number | null = null;
  const cheapestPrice = Math.min(...OFFICE_CATALOG_SEED.flatMap((item) => (item.priceCoin ? [item.priceCoin] : [])));

  for (let day = 1; day <= days; day += 1) {
    const isActiveDay = (day - 1) % 7 < persona.activeDaysPerWeek;
    if (!isActiveDay) continue;

    const rewardedCalls = Math.min(persona.practiceCallsPerDay, rules.practiceDailyCap);
    const passedCalls = Math.round(rewardedCalls * persona.passRate);
    const dayXp =
      persona.lessonsPerDay * rules.xp.LESSON_COMPLETED +
      rewardedCalls * rules.xp.PRACTICE_COMPLETED +
      passedCalls * rules.xp.PRACTICE_PASSED;
    const levelCoin = officeLevelsReached(totalXp, totalXp + dayXp).reduce(
      (sum, level) => sum + officeLevelUpCoinReward(level, rules.levelUpCoinPerLevel),
      0
    );

    totalXp += dayXp;
    coinEarned += officeCoinForXp(dayXp, rules.coinRate) + levelCoin;
    if (firstPurchaseDay === null && coinEarned >= cheapestPrice) firstPurchaseDay = day;
  }

  return { totalXp, coinEarned, level: officeLevelForXp(totalXp), firstPurchaseDay };
}

describe('office economy simulation', () => {
  const casual: LearnerPersona = { lessonsPerDay: 1, practiceCallsPerDay: 0, passRate: 0, activeDaysPerWeek: 3 };
  const steady: LearnerPersona = { lessonsPerDay: 2, practiceCallsPerDay: 1, passRate: 1, activeDaysPerWeek: 5 };
  const grinder: LearnerPersona = { lessonsPerDay: 3, practiceCallsPerDay: 20, passRate: 1, activeDaysPerWeek: 7 };

  it('lets a steady learner afford a first item in the first session', () => {
    expect(simulateEconomy(steady, 7).firstPurchaseDay).toBe(1);
  });

  it('lets a casual learner afford a first item within two weeks', () => {
    const result = simulateEconomy(casual, 14);

    expect(result.firstPurchaseDay).not.toBeNull();
    expect(result.firstPurchaseDay!).toBeLessThanOrEqual(14);
  });

  it('gives a steady learner a personalised desk after one week', () => {
    const commonPrices = OFFICE_CATALOG_SEED.filter((item) => item.rarity === 'COMMON').map((item) => item.priceCoin!);
    const threeCheapest = [...commonPrices].sort((a, b) => a - b).slice(0, 3);

    expect(simulateEconomy(steady, 7).coinEarned).toBeGreaterThanOrEqual(
      threeCheapest.reduce((sum, price) => sum + price, 0)
    );
  });

  it('keeps rare items a longer-term goal for a steady learner', () => {
    const rarePrices = OFFICE_CATALOG_SEED.filter((item) => item.rarity === 'RARE').map((item) => item.priceCoin!);
    const everythingForSale = OFFICE_CATALOG_SEED.reduce((sum, item) => sum + (item.priceCoin ?? 0), 0);

    expect(simulateEconomy(steady, 7).coinEarned).toBeLessThan(Math.min(...rarePrices) * 2);
    expect(simulateEconomy(steady, 30).coinEarned).toBeLessThan(everythingForSale);
  });

  it('caps what repeating practice calls all day can earn', () => {
    const capped = simulateEconomy(grinder, 30);
    const atCap = simulateEconomy({ ...grinder, practiceCallsPerDay: rules.practiceDailyCap }, 30);

    expect(capped.totalXp).toBe(atCap.totalXp);
    expect(capped.coinEarned).toBe(atCap.coinEarned);
  });

  it('does not hit the top level inside 90 days of steady learning', () => {
    expect(simulateEconomy(steady, 90).level).toBeLessThan(30);
  });
});

describe('office catalogue seed', () => {
  it('uses unique keys and prices inside each rarity band', () => {
    const bands: Record<string, [number, number]> = {
      COMMON: [50, 150],
      UNCOMMON: [200, 500],
      RARE: [600, 1500],
      EPIC: [1500, 3000],
      LEGENDARY: [3000, 5000]
    };
    const keys = OFFICE_CATALOG_SEED.map((item) => item.key);

    expect(new Set(keys).size).toBe(keys.length);

    for (const item of OFFICE_CATALOG_SEED) {
      if (item.rarity === 'ACHIEVEMENT' || item.rarity === 'SKILL') {
        expect(item.priceCoin).toBeNull();
        continue;
      }

      const [low, high] = bands[item.rarity];
      expect(item.priceCoin).toBeGreaterThanOrEqual(low);
      expect(item.priceCoin).toBeLessThanOrEqual(high);
    }
  });

  it('always offers something a level 1 learner can buy', () => {
    const starterItems = OFFICE_CATALOG_SEED.filter((item) => item.levelRequired === 1 && item.priceCoin !== null);

    expect(starterItems.length).toBeGreaterThanOrEqual(5);
  });
});
