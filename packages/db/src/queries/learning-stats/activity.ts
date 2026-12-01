import { sql, type SQL } from 'drizzle-orm';

import { OFFICE_BUSINESS_TIME_ZONE } from '@cio/utils/functions/office-rewards';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';

export function businessDaySql(instant: SQL): SQL {
  return sql`(${instant} AT TIME ZONE ${OFFICE_BUSINESS_TIME_ZONE})::date`;
}

export function businessDayStartSql(day: string): SQL {
  return sql`(${day}::date::timestamp AT TIME ZONE ${OFFICE_BUSINESS_TIME_ZONE})`;
}

/**
 * A `learning_event (profile_id, occurred_at)` CTE body: every lesson completed, exercise submitted, practice call
 * ended, lesson video watched and in-video question answered in the organization's courses, by the people that
 * `profileFilter` (a condition on a `profile_id` column) keeps.
 */
export function learningEventsSql(organizationId: string, profileFilter: (column: SQL) => SQL): SQL {
  return sql`
    SELECT lc.profile_id, lc.updated_at AS occurred_at
    FROM ${schema.lessonCompletion} lc
    JOIN ${schema.lesson} l ON l.id = lc.lesson_id
    JOIN ${schema.course} c ON c.id = l.course_id
    JOIN ${schema.group} g ON g.id = c.group_id
    WHERE lc.is_complete AND lc.updated_at IS NOT NULL AND g.organization_id = ${organizationId}
      AND ${profileFilter(sql`lc.profile_id`)}
    UNION ALL
    SELECT gm.profile_id, s.created_at
    FROM ${schema.submission} s
    JOIN ${schema.groupmember} gm ON gm.id = s.submitted_by
    JOIN ${schema.group} g ON g.id = gm.group_id
    WHERE s.created_at IS NOT NULL AND g.organization_id = ${organizationId}
      AND ${profileFilter(sql`gm.profile_id`)}
    UNION ALL
    SELECT pc.profile_id, pc.ended_at
    FROM ${schema.practiceCall} pc
    WHERE pc.status = 'ENDED' AND pc.ended_at IS NOT NULL AND pc.organization_id = ${organizationId}
      AND ${profileFilter(sql`pc.profile_id`)}
    UNION ALL
    SELECT vp.profile_id, vp.updated_at
    FROM ${schema.lessonVideoProgress} vp
    JOIN ${schema.lesson} l ON l.id = vp.lesson_id
    JOIN ${schema.course} c ON c.id = l.course_id
    JOIN ${schema.group} g ON g.id = c.group_id
    WHERE vp.watched_seconds > 0 AND g.organization_id = ${organizationId}
      AND ${profileFilter(sql`vp.profile_id`)}
    UNION ALL
    SELECT qr.profile_id, qr.updated_at
    FROM ${schema.lessonVideoQuestionResponse} qr
    JOIN ${schema.lessonVideoQuestion} q ON q.id = qr.question_id
    JOIN ${schema.lesson} l ON l.id = q.lesson_id
    JOIN ${schema.course} c ON c.id = l.course_id
    JOIN ${schema.group} g ON g.id = c.group_id
    WHERE qr.attempts > 0 AND g.organization_id = ${organizationId}
      AND ${profileFilter(sql`qr.profile_id`)}
  `;
}

/** Every business day on which the person did any learning in the organization, oldest first, with its count. */
export async function listLearningActivityDays(
  organizationId: string,
  profileId: string,
  dbClient: DbOrTxClient = db
): Promise<{ day: string; count: number }[]> {
  const rows = await dbClient.execute<{ day: string; count: number }>(sql`
    WITH learning_event AS (${learningEventsSql(organizationId, (column) => sql`${column} = ${profileId}`)})
    SELECT to_char(${businessDaySql(sql`occurred_at`)}, 'YYYY-MM-DD') AS day, count(*)::int AS count
    FROM learning_event
    GROUP BY 1
    ORDER BY 1
  `);

  return [...rows];
}

/** The business days since `sinceDay` on which each of the people did any learning in the organization. */
export async function listRecentLearningDays(
  organizationId: string,
  profileIds: string[],
  sinceDay: string,
  dbClient: DbOrTxClient = db
): Promise<{ profileId: string; day: string }[]> {
  if (!profileIds.length) return [];

  const rows = await dbClient.execute<{ profileId: string; day: string }>(sql`
    WITH learning_event AS (${learningEventsSql(organizationId, (column) => sql`${column} IN ${profileIds}`)})
    SELECT DISTINCT profile_id AS "profileId", to_char(${businessDaySql(sql`occurred_at`)}, 'YYYY-MM-DD') AS day
    FROM learning_event
    WHERE occurred_at >= ${businessDayStartSql(sinceDay)}
  `);

  return [...rows];
}

/** When the person entered the organization: the earlier of becoming a member and activating their employee account. */
export async function getLearningJoinedAt(
  organizationId: string,
  profileId: string,
  dbClient: DbOrTxClient = db
): Promise<string | null> {
  const [row] = await dbClient.execute<{ joinedAt: string | null }>(sql`
    SELECT min(least(e.activated_at, om.created_at)) AS "joinedAt"
    FROM ${schema.organizationmember} om
    LEFT JOIN ${schema.employee} e ON e.member_id = om.id
    WHERE om.organization_id = ${organizationId} AND om.profile_id = ${profileId}
  `);

  return row?.joinedAt ?? null;
}
