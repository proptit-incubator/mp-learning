export const OFFICE_REWARD_RULE_VERSION = 1;
export const OFFICE_BUSINESS_TIME_ZONE = 'Asia/Ho_Chi_Minh';
export const OFFICE_EVENT_SCHEMA_VERSION = 1;

export const OFFICE_EVENT_TYPES = ['learning.lesson.completed', 'practice.call.graded'] as const;
export type OfficeEventType = (typeof OFFICE_EVENT_TYPES)[number];

export const OFFICE_REWARD_RULE_KEYS = [
  'LESSON_COMPLETED',
  'PRACTICE_COMPLETED',
  'PRACTICE_PASSED',
  'PRACTICE_HARD_PASSED',
  'MISSION_COMPLETED',
  'DAILY_PLAN_COMPLETED'
] as const;
export type OfficeRewardRuleKey = (typeof OFFICE_REWARD_RULE_KEYS)[number];

export interface OfficeRewardRules {
  version: number;
  xp: Record<OfficeRewardRuleKey, number>;
  /** Share of eligible EXP paid out as Coin, rounded down per award. */
  coinRate: number;
  /** Practice calls per business day that can earn EXP. */
  practiceDailyCap: number;
  levelUpCoinPerLevel: number;
}

export const OFFICE_DEFAULT_REWARD_RULES: OfficeRewardRules = {
  version: OFFICE_REWARD_RULE_VERSION,
  xp: {
    LESSON_COMPLETED: 20,
    PRACTICE_COMPLETED: 40,
    PRACTICE_PASSED: 20,
    PRACTICE_HARD_PASSED: 40,
    MISSION_COMPLETED: 15,
    DAILY_PLAN_COMPLETED: 30
  },
  coinRate: 0.5,
  practiceDailyCap: 3,
  levelUpCoinPerLevel: 50
};

export interface OfficeLessonCompletedPayload {
  lessonId: string;
  courseId: string | null;
}

export interface OfficePracticeGradedPayload {
  callId: string;
  scenarioId: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  passed: boolean;
}

export type OfficeLearningEvent =
  | { type: 'learning.lesson.completed'; payload: OfficeLessonCompletedPayload }
  | { type: 'practice.call.graded'; payload: OfficePracticeGradedPayload };

export interface OfficeRewardAward {
  rule: OfficeRewardRuleKey;
  sourceType: 'lesson' | 'practice_call' | 'mission' | 'daily_plan';
  sourceId: string;
  xp: number;
  coin: number;
}

export function officeCoinForXp(xp: number, coinRate: number): number {
  return Math.max(0, Math.floor(xp * coinRate));
}

function award(
  rule: OfficeRewardRuleKey,
  sourceType: OfficeRewardAward['sourceType'],
  sourceId: string,
  rules: OfficeRewardRules
): OfficeRewardAward {
  const xp = rules.xp[rule];

  return { rule, sourceType, sourceId, xp, coin: officeCoinForXp(xp, rules.coinRate) };
}

/**
 * The awards one learning event is eligible for under `rules`, before idempotency and daily caps are applied.
 * A practice call always carries its completion award first; the pass bonuses follow only for a passed call.
 */
export function officeAwardsForEvent(event: OfficeLearningEvent, rules: OfficeRewardRules): OfficeRewardAward[] {
  if (event.type === 'learning.lesson.completed') {
    return [award('LESSON_COMPLETED', 'lesson', event.payload.lessonId, rules)];
  }

  const awards = [award('PRACTICE_COMPLETED', 'practice_call', event.payload.callId, rules)];
  if (!event.payload.passed) return awards;

  awards.push(award('PRACTICE_PASSED', 'practice_call', event.payload.callId, rules));
  if (event.payload.difficulty === 'HARD') {
    awards.push(award('PRACTICE_HARD_PASSED', 'practice_call', event.payload.callId, rules));
  }

  return awards;
}

/** The bonus for finishing one mission of the day's plan, on top of what the learning itself earned. */
export function officeMissionAward(missionId: string, rules: OfficeRewardRules): OfficeRewardAward {
  return award('MISSION_COMPLETED', 'mission', missionId, rules);
}

/** The bonus for finishing every mission of one business day's plan. */
export function officeDailyPlanAward(businessDay: string, rules: OfficeRewardRules): OfficeRewardAward {
  return award('DAILY_PLAN_COMPLETED', 'daily_plan', businessDay, rules);
}

/** The stable key that makes one award of one rule for one source unrepeatable for a person. */
export function officeAwardKey(award: Pick<OfficeRewardAward, 'rule' | 'sourceType' | 'sourceId'>): string {
  return `${award.rule}:${award.sourceType}:${award.sourceId}`;
}

/** The calendar day (`YYYY-MM-DD`) an instant falls on in the business time zone. */
export function officeBusinessDay(instant: Date | string, timeZone: string = OFFICE_BUSINESS_TIME_ZONE): string {
  const date = typeof instant === 'string' ? new Date(instant) : instant;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const lookup = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)!.value;

  return `${lookup('year')}-${lookup('month')}-${lookup('day')}`;
}
