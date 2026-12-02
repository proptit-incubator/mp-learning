import { officeLevelForXp, officeLevelUpCoinReward, officeLevelsReached } from './office-level';
import {
  OFFICE_DEFAULT_REWARD_RULES,
  officeAwardsForEvent,
  officeDailyPlanAward,
  officeMissionAward,
  type OfficeLearningEvent,
  type OfficeRewardRules
} from './office-rewards';

/** What one kind of learner does on a working day, for an economy simulation. */
export interface OfficeLearnerDay {
  lessons: number;
  exercisesPassed: number;
  /** Of the exercises passed, how many scored high enough for the bonus. */
  exercisesHighScore: number;
  practiceCalls: number;
  /** Of the practice calls, how many passed; the first passes are on hard scenarios up to `hardPasses`. */
  practicePasses: number;
  hardPasses: number;
  missionsDone: number;
  missionsPlanned: number;
  liveClasses: number;
  coursesCompleted: number;
  /** 1 when the day's quick review was finished. */
  reviews: number;
}

export interface OfficeLearnerPersona {
  key: string;
  /** The working day `index` (0 is the first one), so a persona can do some things only every few days. */
  day: (index: number) => OfficeLearnerDay;
}

export interface OfficeEconomyDay {
  day: number;
  xp: number;
  level: number;
  coinEarned: number;
}

const NOTHING: OfficeLearnerDay = {
  lessons: 0,
  exercisesPassed: 0,
  exercisesHighScore: 0,
  practiceCalls: 0,
  practicePasses: 0,
  hardPasses: 0,
  missionsDone: 0,
  missionsPlanned: 0,
  liveClasses: 0,
  coursesCompleted: 0,
  reviews: 0
};

/** Three typical learners, from someone who learns a little most days to a very active one. */
export const OFFICE_LEARNER_PERSONAS: readonly OfficeLearnerPersona[] = [
  {
    key: 'light',
    day: (index) => ({
      ...NOTHING,
      lessons: 1,
      exercisesPassed: index % 2,
      missionsDone: 1,
      missionsPlanned: 3
    })
  },
  {
    key: 'steady',
    day: (index) => ({
      ...NOTHING,
      lessons: 2,
      exercisesPassed: 1,
      exercisesHighScore: index % 2,
      practiceCalls: 1,
      practicePasses: 1,
      missionsDone: 3,
      missionsPlanned: 3,
      reviews: 1,
      coursesCompleted: index % 10 === 9 ? 1 : 0
    })
  },
  {
    key: 'intense',
    day: (index) => ({
      ...NOTHING,
      lessons: 3,
      exercisesPassed: 2,
      exercisesHighScore: 1,
      practiceCalls: 3,
      practicePasses: 2,
      hardPasses: 1,
      missionsDone: 3,
      missionsPlanned: 3,
      liveClasses: index % 5 === 0 ? 1 : 0,
      reviews: 1,
      coursesCompleted: index % 5 === 4 ? 1 : 0
    })
  }
];

function eventsOf(day: OfficeLearnerDay, prefix: string, rules: OfficeRewardRules): OfficeLearningEvent[] {
  const events: OfficeLearningEvent[] = [];
  const id = (kind: string, index: number) => `${prefix}-${kind}-${index}`;

  for (let index = 0; index < day.lessons; index += 1) {
    events.push({ type: 'learning.lesson.completed', payload: { lessonId: id('lesson', index), courseId: null } });
  }
  for (let index = 0; index < day.exercisesPassed; index += 1) {
    const scorePercent = index < day.exercisesHighScore ? 95 : 75;
    events.push({
      type: 'learning.exercise.completed',
      payload: { exerciseId: id('exercise', index), courseId: 'course', scorePercent }
    });
  }
  for (let index = 0; index < Math.min(day.practiceCalls, rules.practiceDailyCap); index += 1) {
    events.push({
      type: 'practice.call.graded',
      payload: {
        callId: id('call', index),
        scenarioId: 'scenario',
        difficulty: index < day.hardPasses ? 'HARD' : 'MEDIUM',
        passed: index < day.practicePasses
      }
    });
  }
  for (let index = 0; index < day.liveClasses; index += 1) {
    events.push({ type: 'learning.live.attended', payload: { lessonId: id('live', index), courseId: 'course' } });
  }
  for (let index = 0; index < Math.min(day.reviews, 1); index += 1) {
    events.push({ type: 'learning.review.completed', payload: { businessDay: prefix } });
  }
  for (let index = 0; index < day.coursesCompleted; index += 1) {
    events.push({ type: 'learning.course.completed', payload: { courseId: id('course', index) } });
  }

  return events;
}

/**
 * Plays a learner's working days through the reward rules and returns where they stand after each day: total EXP,
 * level, and all Coin earned from learning, missions and level-ups. Weekends are left out, and nothing is spent.
 * Used to check that prices and rules keep the economy in balance.
 */
export function simulateOfficeEconomy(
  persona: OfficeLearnerPersona,
  workingDays: number,
  rules: OfficeRewardRules = OFFICE_DEFAULT_REWARD_RULES
): OfficeEconomyDay[] {
  const days: OfficeEconomyDay[] = [];
  let xp = 0;
  let coin = 0;

  for (let index = 0; index < workingDays; index += 1) {
    const day = persona.day(index);
    const awards = eventsOf(day, `${persona.key}-${index}`, rules).flatMap((event) =>
      officeAwardsForEvent(event, rules)
    );
    for (let mission = 0; mission < Math.min(day.missionsDone, day.missionsPlanned); mission += 1) {
      awards.push(officeMissionAward(`${index}-${mission}`, rules));
    }
    if (day.missionsPlanned > 0 && day.missionsDone >= day.missionsPlanned) {
      awards.push(officeDailyPlanAward(`${index}`, rules));
    }

    const earnedXp = awards.reduce((sum, award) => sum + award.xp, 0);
    const levelUpCoin = officeLevelsReached(xp, xp + earnedXp).reduce(
      (sum, level) => sum + officeLevelUpCoinReward(level, rules.levelUpCoinPerLevel),
      0
    );
    xp += earnedXp;
    coin += awards.reduce((sum, award) => sum + award.coin, 0) + levelUpCoin;
    days.push({ day: index + 1, xp, level: officeLevelForXp(xp), coinEarned: coin });
  }

  return days;
}
