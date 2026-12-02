export const OFFICE_REWARD_RULE_VERSION = 3;
export const OFFICE_BUSINESS_TIME_ZONE = 'Asia/Ho_Chi_Minh';
export const OFFICE_EVENT_SCHEMA_VERSION = 1;

export const OFFICE_EVENT_TYPES = [
  'learning.lesson.completed',
  'practice.call.graded',
  'learning.exercise.completed',
  'learning.course.completed',
  'learning.live.attended',
  'learning.review.completed'
] as const;
export type OfficeEventType = (typeof OFFICE_EVENT_TYPES)[number];

export const OFFICE_REWARD_RULE_KEYS = [
  'LESSON_COMPLETED',
  'PRACTICE_COMPLETED',
  'PRACTICE_PASSED',
  'PRACTICE_HARD_PASSED',
  'MISSION_COMPLETED',
  'DAILY_PLAN_COMPLETED',
  'EXERCISE_PASSED',
  'EXERCISE_HIGH_SCORE',
  'COURSE_COMPLETED',
  'LIVE_ATTENDED',
  'REVIEW_COMPLETED'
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
    MISSION_COMPLETED: 20,
    DAILY_PLAN_COMPLETED: 30,
    EXERCISE_PASSED: 30,
    EXERCISE_HIGH_SCORE: 10,
    COURSE_COMPLETED: 300,
    LIVE_ATTENDED: 50,
    REVIEW_COMPLETED: 10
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

export interface OfficeExerciseCompletedPayload {
  exerciseId: string;
  courseId: string;
  /** The best graded score in percent, filled in from the stored submissions when the event is settled. */
  scorePercent: number | null;
}

export interface OfficeCourseCompletedPayload {
  courseId: string;
}

export interface OfficeLiveAttendedPayload {
  lessonId: string;
  courseId: string;
}

export interface OfficeReviewCompletedPayload {
  /** The business day whose quick review was finished. */
  businessDay: string;
}

/** The score, in percent, from which a passed exercise also earns the high-score bonus. */
export const OFFICE_EXERCISE_HIGH_SCORE_PERCENT = 90;

export type OfficeLearningEvent =
  | { type: 'learning.lesson.completed'; payload: OfficeLessonCompletedPayload }
  | { type: 'practice.call.graded'; payload: OfficePracticeGradedPayload }
  | { type: 'learning.exercise.completed'; payload: OfficeExerciseCompletedPayload }
  | { type: 'learning.course.completed'; payload: OfficeCourseCompletedPayload }
  | { type: 'learning.live.attended'; payload: OfficeLiveAttendedPayload }
  | { type: 'learning.review.completed'; payload: OfficeReviewCompletedPayload };

export interface OfficeRewardAward {
  rule: OfficeRewardRuleKey;
  sourceType: 'lesson' | 'practice_call' | 'mission' | 'daily_plan' | 'exercise' | 'course' | 'live_lesson' | 'review';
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

  if (event.type === 'learning.exercise.completed') {
    const awards = [award('EXERCISE_PASSED', 'exercise', event.payload.exerciseId, rules)];
    const score = event.payload.scorePercent;
    if (score !== null && score >= OFFICE_EXERCISE_HIGH_SCORE_PERCENT) {
      awards.push(award('EXERCISE_HIGH_SCORE', 'exercise', event.payload.exerciseId, rules));
    }

    return awards;
  }

  if (event.type === 'learning.course.completed') {
    return [award('COURSE_COMPLETED', 'course', event.payload.courseId, rules)];
  }

  if (event.type === 'learning.live.attended') {
    return [award('LIVE_ATTENDED', 'live_lesson', event.payload.lessonId, rules)];
  }

  if (event.type === 'learning.review.completed') {
    return [award('REVIEW_COMPLETED', 'review', event.payload.businessDay, rules)];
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
