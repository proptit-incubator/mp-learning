import * as schema from '@db/schema';

import type { TGroupAttendance, TNewGroupAttendance } from '@db/types';
import { and, db, eq, inArray, isNull, ne, sql, type DbOrTxClient, type TxClient } from '@db/drizzle';
import { ROLE } from '@cio/utils/constants';
import { DEFAULT_SESSION_DURATION_MINUTES } from '@cio/utils/functions/live-session';

/**
 * Gets attendance records by course ID
 * @param courseId Course ID
 * @param lessonId Optional lesson ID filter
 * @returns Array of attendance records
 */
export async function getAttendanceByCourseId(courseId: string, lessonId?: string): Promise<TGroupAttendance[]> {
  try {
    if (lessonId) {
      return db
        .select()
        .from(schema.groupAttendance)
        .where(and(eq(schema.groupAttendance.courseId, courseId), eq(schema.groupAttendance.lessonId, lessonId)));
    }
    return db.select().from(schema.groupAttendance).where(eq(schema.groupAttendance.courseId, courseId));
  } catch (error) {
    console.error('getAttendanceByCourseId error:', error);
    throw new Error(
      `Failed to get attendance by course ID "${courseId}": ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Gets attendance record for a specific student and lesson
 * @param courseId Course ID
 * @param lessonId Lesson ID
 * @param studentId Student (group member) ID
 * @returns Attendance record or null
 */
export async function getAttendanceByStudentAndLesson(
  courseId: string,
  lessonId: string,
  studentId: string,
  client: DbOrTxClient = db
): Promise<TGroupAttendance | null> {
  try {
    const [attendance] = await client
      .select()
      .from(schema.groupAttendance)
      .where(
        and(
          eq(schema.groupAttendance.courseId, courseId),
          eq(schema.groupAttendance.lessonId, lessonId),
          eq(schema.groupAttendance.studentId, studentId)
        )
      )
      .limit(1);
    return attendance || null;
  } catch (error) {
    console.error('getAttendanceByStudentAndLesson error:', error);
    throw new Error(`Failed to get attendance: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Creates or updates an attendance record
 * @param data Attendance data
 * @returns Created or updated attendance record
 */
export async function upsertAttendance(data: TNewGroupAttendance): Promise<TGroupAttendance> {
  try {
    return await db.transaction(async (tx) => {
      await lockAttendanceLesson(data.courseId!, data.lessonId, tx);
      const existing = await getAttendanceByStudentAndLesson(data.courseId!, data.lessonId, data.studentId!, tx);

      if (existing) {
        const [updated] = await tx
          .update(schema.groupAttendance)
          .set({
            isPresent: data.isPresent,
            updatedAt: new Date().toISOString()
          })
          .where(eq(schema.groupAttendance.id, existing.id))
          .returning();
        if (!updated) {
          throw new Error('Failed to update attendance');
        }
        return updated;
      }

      const [created] = await tx.insert(schema.groupAttendance).values(data).returning();
      if (!created) {
        throw new Error('Failed to create attendance');
      }
      return created;
    });
  } catch (error) {
    console.error('upsertAttendance error:', error);
    throw new Error(`Failed to upsert attendance: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/** Serializes attendance writes for one lesson until the transaction commits or rolls back. */
export async function lockAttendanceLesson(courseId: string, lessonId: string, tx: TxClient) {
  const lockKey = `attendance:${courseId.toLowerCase()}:${lessonId.toLowerCase()}`;
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${lockKey}))`);
}

export async function lockAttendanceActorMembership(orgId: string, courseId: string, actorId: string, tx: TxClient) {
  const orgMemberships = await tx
    .select({ id: schema.organizationmember.id })
    .from(schema.organizationmember)
    .where(
      and(
        eq(schema.organizationmember.organizationId, orgId),
        eq(schema.organizationmember.profileId, actorId),
        eq(schema.organizationmember.status, 'ACTIVE')
      )
    )
    .for('share');
  if (!orgMemberships.length) return false;

  await tx
    .select({ id: schema.groupmember.id })
    .from(schema.groupmember)
    .innerJoin(schema.course, eq(schema.groupmember.groupId, schema.course.groupId))
    .innerJoin(schema.group, eq(schema.groupmember.groupId, schema.group.id))
    .where(
      and(
        eq(schema.course.id, courseId),
        eq(schema.group.organizationId, orgId),
        eq(schema.groupmember.profileId, actorId)
      )
    )
    .for('share');
  return true;
}

export async function isEndedLiveAttendanceLesson(orgId: string, courseId: string, lessonId: string, tx: TxClient) {
  const [lesson] = await tx
    .select({ id: schema.lesson.id })
    .from(schema.lesson)
    .innerJoin(schema.course, eq(schema.lesson.courseId, schema.course.id))
    .innerJoin(schema.group, eq(schema.course.groupId, schema.group.id))
    .where(
      and(
        eq(schema.lesson.id, lessonId),
        eq(schema.course.id, courseId),
        eq(schema.group.organizationId, orgId),
        eq(schema.course.status, 'ACTIVE'),
        eq(schema.course.isTemplate, false),
        sql`length(trim(${schema.lesson.callUrl})) > 0`,
        sql`${schema.lesson.lessonAt} + make_interval(mins => coalesce(${schema.lesson.sessionDurationMinutes}, ${DEFAULT_SESSION_DURATION_MINUTES})::int) <= now()`
      )
    )
    .for('share');
  return !!lesson;
}

export async function getEligibleAttendanceStudentIds(orgId: string, courseId: string, studentIds: string[], tx: TxClient) {
  const rows = await tx
    .select({ id: schema.groupmember.id })
    .from(schema.course)
    .innerJoin(schema.group, eq(schema.course.groupId, schema.group.id))
    .innerJoin(schema.groupmember, eq(schema.groupmember.groupId, schema.group.id))
    .innerJoin(
      schema.organizationmember,
      and(
        eq(schema.organizationmember.profileId, schema.groupmember.profileId),
        eq(schema.organizationmember.organizationId, schema.group.organizationId),
        eq(schema.organizationmember.status, 'ACTIVE')
      )
    )
    .innerJoin(
      schema.employee,
      and(
        eq(schema.employee.memberId, schema.organizationmember.id),
        eq(schema.employee.organizationId, schema.group.organizationId),
        eq(schema.employee.status, 'ACTIVE')
      )
    )
    .innerJoin(
      schema.courseEnrollment,
      and(
        eq(schema.courseEnrollment.employeeId, schema.employee.id),
        eq(schema.courseEnrollment.courseId, schema.course.id),
        ne(schema.courseEnrollment.status, 'REVOKED')
      )
    )
    .where(
      and(
        eq(schema.course.id, courseId),
        eq(schema.group.organizationId, orgId),
        eq(schema.groupmember.roleId, ROLE.STUDENT),
        inArray(schema.groupmember.id, studentIds)
      )
    )
    .for('share');
  return new Set(rows.map((row) => row.id));
}

/** Requires the lesson attendance lock. Returns null on conflict; caller must roll back. */
export async function recordUnmarkedAttendance(courseId: string, lessonId: string, studentIds: string[], tx: TxClient) {
  const existing = await tx
    .select()
    .from(schema.groupAttendance)
    .where(
      and(
        eq(schema.groupAttendance.courseId, courseId),
        eq(schema.groupAttendance.lessonId, lessonId),
        inArray(schema.groupAttendance.studentId, studentIds)
      )
    )
    .for('update');

  const existingStudentIds = new Set(existing.map((row) => row.studentId));
  if (existingStudentIds.size !== existing.length || existing.some((row) => row.isPresent !== null)) return null;

  const existingIds = existing.map((row) => row.id);
  const updated = existing.length
    ? await tx
        .update(schema.groupAttendance)
        .set({ isPresent: true, updatedAt: new Date().toISOString() })
        .where(and(inArray(schema.groupAttendance.id, existingIds), isNull(schema.groupAttendance.isPresent)))
        .returning()
    : [];
  if (updated.length !== existing.length) return null;

  const missing = studentIds.filter((studentId) => !existingStudentIds.has(studentId));
  const newRecords = missing.map((studentId) => ({ courseId, lessonId, studentId, isPresent: true }));
  const inserted = missing.length
    ? await tx.insert(schema.groupAttendance).values(newRecords).returning()
    : [];
  const saved = [...updated, ...inserted];
  return saved.length === studentIds.length ? saved : null;
}
