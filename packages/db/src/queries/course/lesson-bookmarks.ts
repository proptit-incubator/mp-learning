import { and, asc, count, desc, eq, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { db, type DbOrTxClient } from '@db/drizzle';
import * as schema from '@db/schema';
import { ROLE } from '@cio/utils/constants';
import { learnerAccessSql } from './enrollment';

export async function getLessonBookmarkCandidates(
  organizationId: string,
  profileId: string,
  limit: number,
  lessonId?: string,
  client: DbOrTxClient = db
) {
  const bookmark = schema.lessonBookmark;
  return client
    .select({
      lessonId: schema.lesson.id,
      lessonTitle: schema.lesson.title,
      courseId: schema.course.id,
      courseTitle: schema.course.title,
      savedAt: bookmark.savedAt
    })
    .from(schema.lesson)
    .innerJoin(schema.course, eq(schema.course.id, schema.lesson.courseId))
    .innerJoin(schema.group, eq(schema.group.id, schema.course.groupId))
    .innerJoin(schema.groupmember, and(
      eq(schema.groupmember.groupId, schema.group.id),
      eq(schema.groupmember.profileId, profileId),
      eq(schema.groupmember.roleId, ROLE.STUDENT)
    ))
    .leftJoin(bookmark, and(
      eq(bookmark.lessonId, schema.lesson.id),
      eq(bookmark.organizationId, organizationId),
      eq(bookmark.profileId, profileId)
    ))
    .where(and(
      eq(schema.group.organizationId, organizationId),
      eq(schema.course.status, 'ACTIVE'),
      eq(schema.course.isPublished, true),
      eq(schema.course.isTemplate, false),
      or(eq(schema.lesson.isUnlocked, true), isNull(schema.lesson.isUnlocked)),
      learnerAccessSql(sql`${schema.course.id}`, profileId),
      lessonId ? eq(schema.lesson.id, lessonId) : isNotNull(bookmark.lessonId)
    ))
    .orderBy(desc(bookmark.savedAt), asc(schema.lesson.id))
    .limit(limit);
}

export async function lockLessonBookmarkOwner(profileId: string, client: DbOrTxClient) {
  await client.select({ id: schema.profile.id }).from(schema.profile).where(eq(schema.profile.id, profileId)).for('update');
}

export async function countLessonBookmarks(organizationId: string, profileId: string, client: DbOrTxClient) {
  const table = schema.lessonBookmark;
  const [row] = await client.select({ total: count() }).from(table).where(and(
    eq(table.organizationId, organizationId), eq(table.profileId, profileId)
  ));
  return row?.total ?? 0;
}

export async function writeLessonBookmark(
  organizationId: string,
  profileId: string,
  lessonId: string,
  saved: boolean,
  client: DbOrTxClient
) {
  const table = schema.lessonBookmark;
  if (saved) {
    await client.insert(table).values({ organizationId, profileId, lessonId }).onConflictDoNothing();
  } else {
    await client.delete(table).where(and(
      eq(table.organizationId, organizationId), eq(table.profileId, profileId), eq(table.lessonId, lessonId)
    ));
  }
}
