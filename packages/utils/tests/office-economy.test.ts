import { describe, expect, it } from 'vitest';
import { OFFICE_CATALOG_SEED } from '../src/constants/office-catalog';
import {
  OFFICE_LEARNER_PERSONAS,
  simulateOfficeEconomy,
  type OfficeLearnerPersona
} from '../src/functions/office-economy';

const WEEK = 5;
const MONTH = 22;
const QUARTER = 66;

const forSale = OFFICE_CATALOG_SEED.filter((item) => item.priceCoin !== null) as (typeof OFFICE_CATALOG_SEED)[number][];

function persona(key: string): OfficeLearnerPersona {
  return OFFICE_LEARNER_PERSONAS.find((candidate) => candidate.key === key)!;
}

function last(key: string, days: number) {
  return simulateOfficeEconomy(persona(key), days).at(-1)!;
}

/** How many items someone could buy with `coin` at `level`, cheapest first. */
function affordableCount(coin: number, level: number): number {
  const prices = forSale
    .filter((item) => item.levelRequired <= level)
    .map((item) => item.priceCoin!)
    .sort((a, b) => a - b);
  let left = coin;
  let count = 0;
  for (const price of prices) {
    if (price > left) break;

    left -= price;
    count += 1;
  }

  return count;
}

describe('office economy balance', () => {
  it('lets a newcomer buy a first item after one short session', () => {
    const shortSession: OfficeLearnerPersona = {
      key: 'newcomer',
      day: () => ({
        ...persona('steady').day(0),
        lessons: 1,
        exercisesPassed: 1,
        exercisesHighScore: 0,
        practiceCalls: 1,
        practicePasses: 1,
        missionsDone: 0,
        missionsPlanned: 0,
        coursesCompleted: 0
      })
    };
    const [day] = simulateOfficeEconomy(shortSession, 1);
    const cheapest = Math.min(...forSale.map((item) => item.priceCoin!));

    expect(day.coinEarned).toBeGreaterThanOrEqual(cheapest);
  });

  it('lets an occasional learner reach level 2 and its welcome item within the first week', () => {
    expect(last('light', WEEK).level).toBeGreaterThanOrEqual(2);
  });

  it('lets a steady learner give their desk a personal touch after the first week', () => {
    const week = last('steady', WEEK);

    expect(affordableCount(week.coinEarned, week.level)).toBeGreaterThanOrEqual(5);
  });

  it('keeps premium items a long-term goal even for the most active learners', () => {
    const firstLegendaryLevel = Math.min(
      ...forSale.filter((item) => item.rarity === 'LEGENDARY').map((item) => item.levelRequired)
    );
    const firstEpicLevel = Math.min(
      ...forSale.filter((item) => item.rarity === 'EPIC').map((item) => item.levelRequired)
    );

    expect(last('intense', QUARTER).level).toBeLessThan(firstLegendaryLevel);
    expect(last('steady', MONTH).level).toBeLessThan(firstEpicLevel);
  });

  it('does not let a whole quarter of learning buy out the catalogue', () => {
    const quarter = last('intense', QUARTER);
    const unlocked = forSale.filter((item) => item.levelRequired <= quarter.level);

    expect(affordableCount(quarter.coinEarned, quarter.level)).toBeLessThan(unlocked.length);
  });

  it('bounds the EXP of even a very active day, so learning cannot be farmed without limit', () => {
    const days = simulateOfficeEconomy(persona('intense'), QUARTER);
    const daily = days.map((day, index) => day.xp - (days[index - 1]?.xp ?? 0));

    expect(Math.max(...daily)).toBeLessThanOrEqual(800);
  });

  it('only ever grows', () => {
    for (const learner of OFFICE_LEARNER_PERSONAS) {
      const days = simulateOfficeEconomy(learner, QUARTER);

      days.slice(1).forEach((day, index) => {
        expect(day.xp).toBeGreaterThanOrEqual(days[index].xp);
        expect(day.coinEarned).toBeGreaterThanOrEqual(days[index].coinEarned);
      });
    }
  });
});
