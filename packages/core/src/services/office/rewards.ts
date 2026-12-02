import { db, type DbOrTxClient } from '@cio/db/drizzle';
import {
  claimPendingOfficeEvent,
  completeOfficeDailyMission,
  countOfficeAwardedSourcesOnDay,
  getOfficeAttendanceSource,
  getOfficeCourseCompletionSource,
  getOfficeExerciseSource,
  getOfficeLessonSource,
  getOfficeReviewSource,
  getOfficePracticeCallSource,
  getOrgOfficeSettings,
  insertOfficeCoinTransaction,
  insertOfficeInventory,
  insertOfficeXpEvent,
  listOfficeDailyMissions,
  listOfficeItemsGrantedAtLevels,
  listPendingOfficeEventIds,
  lockOfficeProfile,
  recordOfficeEventFailure,
  settleOfficeEvent,
  updateOfficeProfile
} from '@cio/db/queries/office';
import type { TOfficeEventOutbox, TOfficeProfile } from '@cio/db/types';
import { officeLevelForXp, officeLevelUpCoinReward, officeLevelsReached } from '@cio/utils/functions/office-level';
import { officeMissionMatches } from '@cio/utils/functions/office-journey';
import {
  OFFICE_DEFAULT_REWARD_RULES,
  officeAwardKey,
  officeAwardsForEvent,
  officeBusinessDay,
  officeDailyPlanAward,
  officeMissionAward,
  type OfficeLearningEvent,
  type OfficeRewardAward,
  type OfficeRewardRules
} from '@cio/utils/functions/office-rewards';

export const OFFICE_EVENT_MAX_ATTEMPTS = 5;

export type OfficeSkipReason =
  | 'OFFICE_DISABLED'
  | 'BEFORE_ENABLED'
  | 'UNKNOWN_EVENT'
  | 'SOURCE_MISSING'
  | 'SOURCE_MISMATCH'
  | 'SOURCE_NOT_GRADED'
  | 'DAILY_CAP';

export interface OfficeRewardResult {
  xp: number;
  coin: number;
  levelsReached: number[];
  grantedItemKeys: string[];
  missionsCompleted: number;
  isDailyPlanCompleted: boolean;
}

export type OfficeEventOutcome =
  | { status: 'PROCESSED'; result: OfficeRewardResult }
  | { status: 'SKIPPED'; reason: OfficeSkipReason }
  | { status: 'NOT_CLAIMED' }
  | { status: 'FAILED'; message: string };

function stringField(payload: Record<string, unknown>, key: string): string | null {
  const value = payload[key];

  return typeof value === 'string' ? value : null;
}

function toLearningEvent(event: TOfficeEventOutbox): OfficeLearningEvent | null {
  const payload = event.payload;
  const courseId = stringField(payload, 'courseId');

  if (event.eventType === 'learning.exercise.completed') {
    const exerciseId = stringField(payload, 'exerciseId');

    return exerciseId && courseId
      ? { type: 'learning.exercise.completed', payload: { exerciseId, courseId, scorePercent: null } }
      : null;
  }

  if (event.eventType === 'learning.course.completed') {
    return courseId ? { type: 'learning.course.completed', payload: { courseId } } : null;
  }

  if (event.eventType === 'learning.review.completed') {
    const businessDay = stringField(payload, 'businessDay');

    return businessDay ? { type: 'learning.review.completed', payload: { businessDay } } : null;
  }

  if (event.eventType === 'learning.live.attended') {
    const lessonId = stringField(payload, 'lessonId');

    return lessonId && courseId ? { type: 'learning.live.attended', payload: { lessonId, courseId } } : null;
  }

  if (event.eventType === 'learning.lesson.completed' && typeof payload.lessonId === 'string') {
    return { type: 'learning.lesson.completed', payload: { lessonId: payload.lessonId, courseId } };
  }

  const isPracticeGrade =
    event.eventType === 'practice.call.graded' &&
    typeof payload.callId === 'string' &&
    typeof payload.scenarioId === 'string' &&
    (payload.difficulty === 'EASY' || payload.difficulty === 'MEDIUM' || payload.difficulty === 'HARD');
  if (!isPracticeGrade) return null;

  return {
    type: 'practice.call.graded',
    payload: {
      callId: payload.callId as string,
      scenarioId: payload.scenarioId as string,
      difficulty: payload.difficulty as 'EASY' | 'MEDIUM' | 'HARD',
      passed: payload.passed === true
    }
  };
}

function isBefore(instant: string | null, boundary: string | null): boolean {
  if (!instant || !boundary) return false;

  return Date.parse(instant) < Date.parse(boundary);
}

async function lessonSkipReason(
  event: TOfficeEventOutbox,
  lessonId: string,
  enabledAt: string | null,
  transaction: DbOrTxClient
): Promise<OfficeSkipReason | null> {
  const source = await getOfficeLessonSource(lessonId, event.profileId, transaction);
  if (!source) return 'SOURCE_MISSING';
  if (source.organizationId !== event.organizationId) return 'SOURCE_MISMATCH';
  if (isBefore(source.firstRecordedAt, enabledAt)) return 'BEFORE_ENABLED';

  return null;
}

async function practiceSkipReason(
  event: TOfficeEventOutbox,
  callId: string,
  enabledAt: string | null,
  rules: OfficeRewardRules,
  transaction: DbOrTxClient
): Promise<OfficeSkipReason | null> {
  const source = await getOfficePracticeCallSource(callId, transaction);
  if (!source) return 'SOURCE_MISSING';
  if (source.organizationId !== event.organizationId || source.profileId !== event.profileId) return 'SOURCE_MISMATCH';
  if (source.status !== 'ENDED' || source.score === null) return 'SOURCE_NOT_GRADED';
  if (isBefore(source.endedAt, enabledAt)) return 'BEFORE_ENABLED';

  await lockOfficeProfile(event.organizationId, event.profileId, transaction);
  const callsAlreadyRewarded = await countOfficeAwardedSourcesOnDay(
    {
      organizationId: event.organizationId,
      profileId: event.profileId,
      rule: 'PRACTICE_COMPLETED',
      businessDay: officeBusinessDay(event.occurredAt),
      excludeSourceId: callId
    },
    transaction
  );

  return callsAlreadyRewarded >= rules.practiceDailyCap ? 'DAILY_CAP' : null;
}

/**
 * Checks an exercise reward against the stored submissions and fills in the best graded score, which decides the
 * high-score bonus. The exercise must still count as complete when the event is settled.
 */
async function exerciseSkipReason(
  event: TOfficeEventOutbox,
  learningEvent: Extract<OfficeLearningEvent, { type: 'learning.exercise.completed' }>,
  transaction: DbOrTxClient
): Promise<OfficeSkipReason | null> {
  const source = await getOfficeExerciseSource(learningEvent.payload.exerciseId, event.profileId, transaction);
  if (!source) return 'SOURCE_MISSING';
  if (source.organizationId !== event.organizationId || source.courseId !== learningEvent.payload.courseId) {
    return 'SOURCE_MISMATCH';
  }
  if (!source.isComplete) return 'SOURCE_MISSING';

  learningEvent.payload.scorePercent = source.bestPercent;

  return null;
}

async function courseSkipReason(
  event: TOfficeEventOutbox,
  courseId: string,
  transaction: DbOrTxClient
): Promise<OfficeSkipReason | null> {
  const source = await getOfficeCourseCompletionSource(courseId, event.profileId, transaction);
  if (!source) return 'SOURCE_MISSING';

  return source.organizationId === event.organizationId ? null : 'SOURCE_MISMATCH';
}

async function attendanceSkipReason(
  event: TOfficeEventOutbox,
  lessonId: string,
  transaction: DbOrTxClient
): Promise<OfficeSkipReason | null> {
  const source = await getOfficeAttendanceSource(lessonId, event.profileId, transaction);
  if (!source) return 'SOURCE_MISSING';

  return source.organizationId === event.organizationId ? null : 'SOURCE_MISMATCH';
}

async function sourceSkipReason(
  event: TOfficeEventOutbox,
  learningEvent: OfficeLearningEvent,
  enabledAt: string | null,
  rules: OfficeRewardRules,
  transaction: DbOrTxClient
): Promise<OfficeSkipReason | null> {
  if (learningEvent.type === 'learning.lesson.completed') {
    return lessonSkipReason(event, learningEvent.payload.lessonId, enabledAt, transaction);
  }

  if (learningEvent.type === 'learning.exercise.completed')
    return exerciseSkipReason(event, learningEvent, transaction);
  if (learningEvent.type === 'learning.course.completed') {
    return courseSkipReason(event, learningEvent.payload.courseId, transaction);
  }
  if (learningEvent.type === 'learning.live.attended') {
    return attendanceSkipReason(event, learningEvent.payload.lessonId, transaction);
  }
  if (learningEvent.type === 'learning.review.completed') {
    const source = await getOfficeReviewSource(
      event.organizationId,
      event.profileId,
      learningEvent.payload.businessDay,
      transaction
    );

    return source ? null : 'SOURCE_MISSING';
  }

  return practiceSkipReason(event, learningEvent.payload.callId, enabledAt, rules, transaction);
}

async function payAwards(
  event: TOfficeEventOutbox,
  awards: OfficeRewardAward[],
  rules: OfficeRewardRules,
  transaction: DbOrTxClient
): Promise<{ xp: number; coin: number }> {
  const owner = { organizationId: event.organizationId, profileId: event.profileId };
  const businessDay = officeBusinessDay(event.occurredAt);
  let xp = 0;
  let coin = 0;

  for (const award of awards) {
    if (award.xp <= 0) continue;

    const awardKey = officeAwardKey(award);
    const xpEvent = await insertOfficeXpEvent(
      {
        ...owner,
        rule: award.rule,
        sourceType: award.sourceType,
        sourceId: award.sourceId,
        awardKey,
        xp: award.xp,
        ruleVersion: rules.version,
        outboxEventId: event.id,
        businessDay
      },
      transaction
    );
    if (!xpEvent) continue;

    xp += award.xp;
    if (award.coin <= 0) continue;

    const coinTransaction = await insertOfficeCoinTransaction(
      {
        ...owner,
        amount: award.coin,
        kind: 'EARN',
        idempotencyKey: `xp:${awardKey}`,
        referenceType: 'xp_event',
        referenceId: xpEvent.id,
        ruleVersion: rules.version
      },
      transaction
    );
    if (coinTransaction) coin += award.coin;
  }

  return { xp, coin };
}

/**
 * Marks the missions of the event's business day that this learning completes, and returns the bonuses they earn:
 * one per mission, plus one more when that closes the whole plan.
 */
async function completeMissions(
  event: TOfficeEventOutbox,
  learningEvent: OfficeLearningEvent,
  rules: OfficeRewardRules,
  transaction: DbOrTxClient
): Promise<{ awards: OfficeRewardAward[]; missionsCompleted: number; isDailyPlanCompleted: boolean }> {
  const businessDay = officeBusinessDay(event.occurredAt);
  const missions = await listOfficeDailyMissions(event.organizationId, event.profileId, businessDay, transaction);
  const done =
    learningEvent.type === 'learning.lesson.completed'
      ? ({ type: 'lesson', lessonId: learningEvent.payload.lessonId } as const)
      : learningEvent.type === 'practice.call.graded'
        ? ({ type: 'practice', scenarioId: learningEvent.payload.scenarioId } as const)
        : null;
  if (!done) return { awards: [], missionsCompleted: 0, isDailyPlanCompleted: false };
  const awards: OfficeRewardAward[] = [];
  let openLeft = 0;

  for (const mission of missions) {
    if (mission.status !== 'OPEN') continue;

    const completed = officeMissionMatches(mission, done)
      ? await completeOfficeDailyMission(mission.id, event.occurredAt, transaction)
      : null;
    if (completed) awards.push(officeMissionAward(mission.id, rules));
    else openLeft += 1;
  }

  const isDailyPlanCompleted = awards.length > 0 && openLeft === 0;
  if (isDailyPlanCompleted) awards.push(officeDailyPlanAward(businessDay, rules));

  return { awards, missionsCompleted: awards.length - (isDailyPlanCompleted ? 1 : 0), isDailyPlanCompleted };
}

async function payLevelUps(
  profile: TOfficeProfile,
  levels: number[],
  rules: OfficeRewardRules,
  transaction: DbOrTxClient
): Promise<{ coin: number; grantedItemKeys: string[] }> {
  const owner = { organizationId: profile.organizationId, profileId: profile.profileId };
  let coin = 0;

  for (const level of levels) {
    const amount = officeLevelUpCoinReward(level, rules.levelUpCoinPerLevel);
    if (amount <= 0) continue;

    const coinTransaction = await insertOfficeCoinTransaction(
      {
        ...owner,
        amount,
        kind: 'LEVEL_UP',
        idempotencyKey: `level:${level}`,
        referenceType: 'level',
        referenceId: String(level),
        ruleVersion: rules.version
      },
      transaction
    );
    if (coinTransaction) coin += amount;
  }

  const rewardItems = await listOfficeItemsGrantedAtLevels(profile.organizationId, levels, transaction);
  const grantedItemKeys: string[] = [];

  for (const item of rewardItems) {
    const granted = await insertOfficeInventory(
      { ...owner, itemId: item.id, acquiredVia: 'LEVEL_REWARD' },
      transaction
    );
    if (granted) grantedItemKeys.push(item.key);
  }

  return { coin, grantedItemKeys };
}

async function settle(
  event: TOfficeEventOutbox,
  rules: OfficeRewardRules,
  transaction: DbOrTxClient
): Promise<Extract<OfficeEventOutcome, { status: 'PROCESSED' | 'SKIPPED' }>> {
  const office = await getOrgOfficeSettings(event.organizationId, transaction);
  if (!office?.enabled) return { status: 'SKIPPED', reason: 'OFFICE_DISABLED' };

  const enabledAt = office.enabledAt ?? null;
  if (isBefore(event.occurredAt, enabledAt)) return { status: 'SKIPPED', reason: 'BEFORE_ENABLED' };

  const learningEvent = toLearningEvent(event);
  if (!learningEvent) return { status: 'SKIPPED', reason: 'UNKNOWN_EVENT' };

  const skipReason = await sourceSkipReason(event, learningEvent, enabledAt, rules, transaction);
  const isOverDailyCap = skipReason === 'DAILY_CAP';
  if (skipReason && !isOverDailyCap) return { status: 'SKIPPED', reason: skipReason };

  const profile = await lockOfficeProfile(event.organizationId, event.profileId, transaction);
  const learned = isOverDailyCap
    ? { xp: 0, coin: 0 }
    : await payAwards(event, officeAwardsForEvent(learningEvent, rules), rules, transaction);
  const missions = await completeMissions(event, learningEvent, rules, transaction);
  const bonus = await payAwards(event, missions.awards, rules, transaction);
  const paid = { xp: learned.xp + bonus.xp, coin: learned.coin + bonus.coin };
  if (paid.xp === 0) {
    if (isOverDailyCap) return { status: 'SKIPPED', reason: 'DAILY_CAP' };

    return {
      status: 'PROCESSED',
      result: {
        xp: 0,
        coin: 0,
        levelsReached: [],
        grantedItemKeys: [],
        missionsCompleted: 0,
        isDailyPlanCompleted: false
      }
    };
  }

  const totalXp = profile.totalXp + paid.xp;
  const levelsReached = officeLevelsReached(profile.totalXp, totalXp);
  const levelUps = await payLevelUps(profile, levelsReached, rules, transaction);
  const coin = paid.coin + levelUps.coin;
  const level = Math.max(profile.level, officeLevelForXp(totalXp));

  await updateOfficeProfile(profile.id, { totalXp, level, coinBalance: profile.coinBalance + coin }, transaction);

  return {
    status: 'PROCESSED',
    result: {
      xp: paid.xp,
      coin,
      levelsReached,
      grantedItemKeys: levelUps.grantedItemKeys,
      missionsCompleted: missions.missionsCompleted,
      isDailyPlanCompleted: missions.isDailyPlanCompleted
    }
  };
}

/**
 * Settles one recorded learning event: pays its EXP, Coin, level-ups and level items exactly once, or marks why it
 * earns nothing. Safe to call again for the same event; a thrown error is counted as a failed attempt and reported.
 */
export async function processOfficeEvent(
  eventId: string,
  rules: OfficeRewardRules = OFFICE_DEFAULT_REWARD_RULES
): Promise<OfficeEventOutcome> {
  try {
    return await db.transaction(async (transaction) => {
      const event = await claimPendingOfficeEvent(eventId, transaction);
      if (!event) return { status: 'NOT_CLAIMED' } as const;

      const outcome = await settle(event, rules, transaction);
      const stored = outcome.status === 'PROCESSED' ? { ...outcome.result } : { reason: outcome.reason };
      await settleOfficeEvent(event.id, outcome.status, stored, transaction);

      return outcome;
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('processOfficeEvent error:', error);
    await recordOfficeEventFailure(eventId, message, OFFICE_EVENT_MAX_ATTEMPTS);

    return { status: 'FAILED', message };
  }
}

/** Settles up to `limit` pending events, oldest first, and reports how each batch ended. */
export async function processPendingOfficeEvents(
  limit = 100
): Promise<{ processed: number; skipped: number; failed: number }> {
  const eventIds = await listPendingOfficeEventIds(limit);
  const summary = { processed: 0, skipped: 0, failed: 0 };

  for (const eventId of eventIds) {
    const outcome = await processOfficeEvent(eventId);
    if (outcome.status === 'PROCESSED') summary.processed += 1;
    if (outcome.status === 'SKIPPED') summary.skipped += 1;
    if (outcome.status === 'FAILED') summary.failed += 1;
  }

  return summary;
}
