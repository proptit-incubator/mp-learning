import { db, type DbOrTxClient, type TxClient } from '@cio/db/drizzle';
import { getCourseOfficeScope, getOrgOfficeSettings, insertOfficeEvent } from '@cio/db/queries/office';
import { enqueueOfficeEventProcessing } from '@cio/jobs';
import {
  OFFICE_EVENT_SCHEMA_VERSION,
  type OfficeLearningEvent,
  type OfficePracticeGradedPayload
} from '@cio/utils/functions/office-rewards';

interface OfficeEventTarget {
  organizationId: string;
  profileId: string;
  sourceType: string;
  sourceId: string;
}

async function recordEvent(
  target: OfficeEventTarget,
  event: OfficeLearningEvent,
  transaction: DbOrTxClient
): Promise<boolean> {
  const eventId = await insertOfficeEvent(
    {
      organizationId: target.organizationId,
      profileId: target.profileId,
      eventType: event.type,
      schemaVersion: OFFICE_EVENT_SCHEMA_VERSION,
      sourceType: target.sourceType,
      sourceId: target.sourceId,
      dedupeKey: `${event.type}:${target.profileId}:${target.sourceId}`,
      payload: { ...event.payload }
    },
    transaction
  );

  return eventId !== null;
}

/**
 * Records that a person completed a lesson, inside the transaction that stores the completion. Does nothing while
 * MP Office is off for the course's organization. Returns whether a new event was recorded.
 */
export async function recordOfficeLessonCompleted(
  completion: { lessonId: string; courseId: string; profileId: string },
  transaction: DbOrTxClient
): Promise<boolean> {
  const scope = await getCourseOfficeScope(completion.courseId, transaction);
  if (!scope?.office?.enabled) return false;

  return recordEvent(
    {
      organizationId: scope.organizationId,
      profileId: completion.profileId,
      sourceType: 'lesson',
      sourceId: completion.lessonId
    },
    {
      type: 'learning.lesson.completed',
      payload: { lessonId: completion.lessonId, courseId: completion.courseId }
    },
    transaction
  );
}

/**
 * Records the first grade of a practice call, inside the transaction that stores the grade. A later regrade of the
 * same call records nothing. Does nothing while MP Office is off for the organization.
 */
export async function recordOfficePracticeGraded(
  call: { organizationId: string; profileId: string } & OfficePracticeGradedPayload,
  transaction: DbOrTxClient
): Promise<boolean> {
  const office = await getOrgOfficeSettings(call.organizationId, transaction);
  if (!office?.enabled) return false;

  return recordEvent(
    {
      organizationId: call.organizationId,
      profileId: call.profileId,
      sourceType: 'practice_call',
      sourceId: call.callId
    },
    {
      type: 'practice.call.graded',
      payload: {
        callId: call.callId,
        scenarioId: call.scenarioId,
        difficulty: call.difficulty,
        passed: call.passed
      }
    },
    transaction
  );
}

/**
 * Records that an exercise became complete for a person under its completion policy. Called once, when it first
 * becomes complete; later attempts or regrades record nothing. Does nothing while MP Office is off.
 */
export async function recordOfficeExerciseCompleted(
  completion: { exerciseId: string; courseId: string; profileId: string },
  dbClient: DbOrTxClient
): Promise<boolean> {
  const scope = await getCourseOfficeScope(completion.courseId, dbClient);
  if (!scope?.office?.enabled) return false;

  return recordEvent(
    {
      organizationId: scope.organizationId,
      profileId: completion.profileId,
      sourceType: 'exercise',
      sourceId: completion.exerciseId
    },
    {
      type: 'learning.exercise.completed',
      payload: { exerciseId: completion.exerciseId, courseId: completion.courseId, scorePercent: null }
    },
    dbClient
  );
}

/** Records that a person completed a course, inside the transaction that stores the completion. Once per course. */
export async function recordOfficeCourseCompleted(
  completion: { courseId: string; profileId: string },
  dbClient: DbOrTxClient
): Promise<boolean> {
  const scope = await getCourseOfficeScope(completion.courseId, dbClient);
  if (!scope?.office?.enabled) return false;

  return recordEvent(
    {
      organizationId: scope.organizationId,
      profileId: completion.profileId,
      sourceType: 'course',
      sourceId: completion.courseId
    },
    { type: 'learning.course.completed', payload: { courseId: completion.courseId } },
    dbClient
  );
}

/** Records that a person was marked present at a live lesson. Once per lesson, even if marked again later. */
export async function recordOfficeLiveAttended(
  attendance: { lessonId: string; courseId: string; profileId: string },
  dbClient: DbOrTxClient
): Promise<boolean> {
  const scope = await getCourseOfficeScope(attendance.courseId, dbClient);
  if (!scope?.office?.enabled) return false;

  return recordEvent(
    {
      organizationId: scope.organizationId,
      profileId: attendance.profileId,
      sourceType: 'live_lesson',
      sourceId: attendance.lessonId
    },
    { type: 'learning.live.attended', payload: { lessonId: attendance.lessonId, courseId: attendance.courseId } },
    dbClient
  );
}

/** Records that a person finished the quick review of a business day, inside the transaction that finishes it. */
export async function recordOfficeReviewCompleted(
  review: { organizationId: string; profileId: string; businessDay: string },
  dbClient: DbOrTxClient
): Promise<boolean> {
  const office = await getOrgOfficeSettings(review.organizationId, dbClient);
  if (!office?.enabled) return false;

  return recordEvent(
    {
      organizationId: review.organizationId,
      profileId: review.profileId,
      sourceType: 'review',
      sourceId: review.businessDay
    },
    { type: 'learning.review.completed', payload: { businessDay: review.businessDay } },
    dbClient
  );
}

/**
 * Records a learning fact written outside any transaction, then wakes the worker. A failure is logged and never
 * reaches the learner, because the learning itself is already saved.
 */
export async function recordOfficeEventAfterWrite(record: (dbClient: DbOrTxClient) => Promise<boolean>): Promise<void> {
  try {
    if (await record(db)) await requestOfficeEventProcessing();
  } catch (error) {
    console.error('recordOfficeEventAfterWrite error:', error);
  }
}

/** Wakes the office worker after the recording transaction commits. A failure is logged; the scheduled sweep still runs. */
export async function requestOfficeEventProcessing(): Promise<void> {
  try {
    await enqueueOfficeEventProcessing();
  } catch (error) {
    console.error('requestOfficeEventProcessing error:', error);
  }
}

/**
 * Runs `record` in a savepoint of `transaction`, so a failure to record the event never undoes the learning write
 * around it. Returns false when nothing was recorded.
 */
export async function recordOfficeEventSafely(
  transaction: TxClient,
  record: (savepoint: DbOrTxClient) => Promise<boolean>
): Promise<boolean> {
  try {
    return await transaction.transaction((savepoint) => record(savepoint));
  } catch (error) {
    console.error('recordOfficeEventSafely error:', error);

    return false;
  }
}
