import { and, eq } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';

/** The stored completion a lesson reward rests on, with the organization that owns the lesson's course. */
export async function getOfficeLessonSource(lessonId: string, profileId: string, dbClient: DbOrTxClient = db) {
  const [row] = await dbClient
    .select({
      isComplete: schema.lessonCompletion.isComplete,
      firstRecordedAt: schema.lessonCompletion.createdAt,
      courseId: schema.lesson.courseId,
      organizationId: schema.group.organizationId
    })
    .from(schema.lessonCompletion)
    .innerJoin(schema.lesson, eq(schema.lesson.id, schema.lessonCompletion.lessonId))
    .innerJoin(schema.course, eq(schema.course.id, schema.lesson.courseId))
    .innerJoin(schema.group, eq(schema.group.id, schema.course.groupId))
    .where(and(eq(schema.lessonCompletion.lessonId, lessonId), eq(schema.lessonCompletion.profileId, profileId)))
    .limit(1);

  return row ?? null;
}

/** The stored practice call a practice reward rests on, with its scenario's difficulty. */
export async function getOfficePracticeCallSource(callId: string, dbClient: DbOrTxClient = db) {
  const [row] = await dbClient
    .select({
      organizationId: schema.practiceCall.organizationId,
      profileId: schema.practiceCall.profileId,
      scenarioId: schema.practiceCall.scenarioId,
      status: schema.practiceCall.status,
      score: schema.practiceCall.score,
      endedAt: schema.practiceCall.endedAt,
      difficulty: schema.practiceScenario.difficulty
    })
    .from(schema.practiceCall)
    .innerJoin(schema.practiceScenario, eq(schema.practiceScenario.id, schema.practiceCall.scenarioId))
    .where(eq(schema.practiceCall.id, callId))
    .limit(1);

  return row ?? null;
}
