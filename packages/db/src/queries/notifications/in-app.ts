import { and, count, eq, inArray, isNull, sql } from 'drizzle-orm';

import type { NotificationData, NotificationType } from '@cio/utils/validation/notifications';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';
import type { TNewNotification } from '@db/types';

export type NotificationRow = {
  id: string;
  type: NotificationType;
  courseId: string | null;
  courseTitle: string | null;
  actorName: string | null;
  actorAvatarUrl: string | null;
  subjectId: string | null;
  /** The exercise, lesson or path title, or the first words of a newsfeed post. */
  subjectTitle: string | null;
  data: NotificationData;
  readAt: string | null;
  createdAt: string;
};

/** Inserts notifications, skipping any whose recipient already has one with the same dedupe key. */
export async function insertNotifications(rows: TNewNotification[], dbClient: DbOrTxClient = db): Promise<number> {
  if (!rows.length) return 0;

  const inserted = await dbClient
    .insert(schema.notification)
    .values(rows)
    .onConflictDoNothing()
    .returning({ id: schema.notification.id });

  return inserted.length;
}

/** A person's notifications in one organization, newest first, created before `beforeIso` when given. */
export async function listNotifications(
  organizationId: string,
  profileId: string,
  options: { beforeIso?: string; limit: number },
  dbClient: DbOrTxClient = db
): Promise<NotificationRow[]> {
  const beforeFilter = options.beforeIso ? sql`AND n.created_at < ${options.beforeIso}` : sql``;
  const rows = await dbClient.execute<NotificationRow>(sql`
    SELECT n.id, n.type, n.course_id AS "courseId", c.title AS "courseTitle",
      actor.fullname AS "actorName", actor.avatar_url AS "actorAvatarUrl",
      n.subject_id AS "subjectId",
      CASE
        WHEN n.type IN ('EXERCISE_PUBLISHED','SUBMISSION_GRADED','SUBMISSION_RECEIVED')
          THEN (SELECT e.title FROM ${schema.exercise} e WHERE e.id = n.subject_id)
        WHEN n.type IN ('LIVE_SESSION_REMINDER','LIVE_SESSION_UPDATED')
          THEN (SELECT l.title FROM ${schema.lesson} l WHERE l.id = n.subject_id)
        WHEN n.type = 'PATH_ASSIGNED'
          THEN (SELECT p.title FROM ${schema.onboardingPath} p WHERE p.id = n.subject_id)
        WHEN n.type IN ('NEWSFEED_POST','NEWSFEED_COMMENT')
          THEN (
            SELECT left(regexp_replace(f.content, '<[^>]*>', '', 'g'), 120)
            FROM ${schema.courseNewsfeed} f WHERE f.id = n.subject_id
          )
        ELSE NULL
      END AS "subjectTitle",
      n.data, n.read_at AS "readAt", n.created_at AS "createdAt"
    FROM ${schema.notification} n
    LEFT JOIN ${schema.course} c ON c.id = n.course_id
    LEFT JOIN ${schema.profile} actor ON actor.id = n.actor_profile_id
    WHERE n.organization_id = ${organizationId} AND n.profile_id = ${profileId} ${beforeFilter}
    ORDER BY n.created_at DESC, n.id DESC
    LIMIT ${options.limit}
  `);

  return [...rows];
}

export async function countUnreadNotifications(
  organizationId: string,
  profileId: string,
  dbClient: DbOrTxClient = db
): Promise<number> {
  const [row] = await dbClient
    .select({ unread: count() })
    .from(schema.notification)
    .where(
      and(
        eq(schema.notification.organizationId, organizationId),
        eq(schema.notification.profileId, profileId),
        isNull(schema.notification.readAt)
      )
    );

  return row?.unread ?? 0;
}

/** Marks the given notifications of a person as read, or all of them when `ids` is omitted. Returns how many changed. */
export async function markNotificationsRead(
  organizationId: string,
  profileId: string,
  ids?: string[],
  dbClient: DbOrTxClient = db
): Promise<number> {
  const updated = await dbClient
    .update(schema.notification)
    .set({ readAt: sql`now()` })
    .where(
      and(
        eq(schema.notification.organizationId, organizationId),
        eq(schema.notification.profileId, profileId),
        isNull(schema.notification.readAt),
        ids ? inArray(schema.notification.id, ids) : undefined
      )
    )
    .returning({ id: schema.notification.id });

  return updated.length;
}
