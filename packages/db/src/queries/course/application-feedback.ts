import { sql } from 'drizzle-orm';
import { db, type DbOrTxClient } from '@db/drizzle';
import { ROLE } from '@cio/utils/constants';
import { internalRecertificationCourseSql, learnerRecertificationEnrollmentFromSql } from './recertification';

const completionLocalDate = sql`(r.completed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;

const eligibleCompletion = sql`
  r.reopened_at IS NULL
  AND (r.valid_until IS NULL OR r.valid_until > statement_timestamp())
  AND ((statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
    - ${completionLocalDate}) BETWEEN 14 AND 45
`;

export async function findOwnApplicationFeedbackSuggestion(organizationId: string, profileId: string) {
  const [suggestion] = await db.execute<{ courseId: string; title: string }>(sql`
    SELECT c.id AS "courseId", c.title
    ${learnerRecertificationEnrollmentFromSql(profileId)}
    JOIN LATERAL (
      SELECT record.id, record.group_member_id, record.completed_at, record.valid_until, record.reopened_at
      FROM course_completion_record record
      WHERE record.course_id = c.id AND record.profile_id = gm.profile_id
      ORDER BY record.cycle_number DESC
      LIMIT 1
    ) r ON r.group_member_id = gm.id
    WHERE g.organization_id = ${organizationId} AND om.role_id = ${ROLE.STUDENT}
      AND ${internalRecertificationCourseSql}
      AND ${eligibleCompletion}
      AND NOT EXISTS (SELECT 1 FROM course_application_feedback f WHERE f.completion_id = r.id)
    ORDER BY LEAST(
      COALESCE(r.valid_until, 'infinity'::timestamptz),
      ((${completionLocalDate} + 46)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
    ), c.id
    LIMIT 1
  `);
  return suggestion ?? null;
}

export async function readCourseApplicationFeedback(completionId: string, client: DbOrTxClient = db) {
  const [result] = await client.execute<{ completionId: string; frequency: number | null }>(sql`
    SELECT r.id AS "completionId", f.frequency
    FROM course_completion_record r
    LEFT JOIN course_application_feedback f ON f.completion_id = r.id
    WHERE r.id = ${completionId} AND ${eligibleCompletion}
  `);
  return result ?? null;
}

export async function writeCourseApplicationFeedback(
  completionId: string,
  frequency: number,
  client: DbOrTxClient
) {
  const [saved] = await client.execute<{ completionId: string; frequency: number }>(sql`
    INSERT INTO course_application_feedback (completion_id, frequency, answered_at)
    SELECT r.id, ${frequency}, statement_timestamp()
    FROM course_completion_record r
    WHERE r.id = ${completionId} AND ${eligibleCompletion}
    ON CONFLICT (completion_id) DO NOTHING
    RETURNING completion_id AS "completionId", frequency
  `);
  return saved ?? null;
}
