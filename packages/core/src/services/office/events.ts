import type { DbOrTxClient, TxClient } from '@cio/db/drizzle';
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
