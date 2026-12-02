import { and, eq, sql } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';
import { isExerciseCompletedSql } from '@db/queries/course/progression';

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

/**
 * The stored facts an exercise reward rests on: the organization owning the exercise's course, whether the exercise
 * now counts as complete for the person under its completion policy, and their best graded score in percent.
 */
export async function getOfficeExerciseSource(exerciseId: string, profileId: string, dbClient: DbOrTxClient = db) {
  const [row] = await dbClient
    .select({
      organizationId: schema.group.organizationId,
      courseId: schema.exercise.courseId,
      isComplete: isExerciseCompletedSql('exercise', { profileId }),
      bestPercent: sql<number | null>`(
        SELECT MAX(ROUND((s.total::numeric / NULLIF(points.total, 0)::numeric) * 100))::int
        FROM ${schema.submission} AS s
        JOIN ${schema.groupmember} AS gm ON gm.id = s.submitted_by AND gm.profile_id = ${profileId}
        CROSS JOIN (
          SELECT COALESCE(SUM(question.points), 0) AS total FROM ${schema.question} WHERE question.exercise_id = exercise.id
        ) AS points
        WHERE s.exercise_id = exercise.id AND s.grading_state = 'completed'
      )`
    })
    .from(schema.exercise)
    .innerJoin(schema.course, eq(schema.course.id, schema.exercise.courseId))
    .innerJoin(schema.group, eq(schema.group.id, schema.course.groupId))
    .where(eq(schema.exercise.id, exerciseId))
    .limit(1);

  return row ?? null;
}

/** Whether the person has a stored completion of the course, with the organization that owns the course. */
export async function getOfficeCourseCompletionSource(
  courseId: string,
  profileId: string,
  dbClient: DbOrTxClient = db
) {
  const [row] = await dbClient
    .select({ organizationId: schema.group.organizationId, completedAt: schema.courseCompletionRecord.completedAt })
    .from(schema.courseCompletionRecord)
    .innerJoin(schema.course, eq(schema.course.id, schema.courseCompletionRecord.courseId))
    .innerJoin(schema.group, eq(schema.group.id, schema.course.groupId))
    .where(
      and(eq(schema.courseCompletionRecord.courseId, courseId), eq(schema.courseCompletionRecord.profileId, profileId))
    )
    .limit(1);

  return row ?? null;
}

/** Whether the person is marked present at a live lesson, with the organization that owns the lesson's course. */
export async function getOfficeAttendanceSource(lessonId: string, profileId: string, dbClient: DbOrTxClient = db) {
  const [row] = await dbClient
    .select({ organizationId: schema.group.organizationId })
    .from(schema.groupAttendance)
    .innerJoin(schema.groupmember, eq(schema.groupmember.id, schema.groupAttendance.studentId))
    .innerJoin(schema.course, eq(schema.course.id, schema.groupAttendance.courseId))
    .innerJoin(schema.group, eq(schema.group.id, schema.course.groupId))
    .where(
      and(
        eq(schema.groupAttendance.lessonId, lessonId),
        eq(schema.groupmember.profileId, profileId),
        eq(schema.groupAttendance.isPresent, true)
      )
    )
    .limit(1);

  return row ?? null;
}
