import { db, type DbOrTxClient } from '@db/drizzle';
import { sql } from 'drizzle-orm';
import { ROLE } from '@cio/utils/constants';
import { enrollmentInForceSql } from '../course/enrollment';

type CourseFeedbackRow = {
  courseId: string;
  title: string;
  metrics: {
    eligible: number;
    answered: number;
    participation: number;
    meanUsefulness: number;
    meanConfidence: number;
  } | null;
  application: {
    eligible: number;
    answered: number;
    participation: number;
    appliedRate: number | null;
  } | null;
};

const COURSE_LIMIT = 500;

export async function readCourseFeedbackReport(
  organizationId: string,
  quarterOffset: number,
  client: DbOrTxClient = db
) {
  const [result] = await client.execute<{ year: number; quarter: number; courses: CourseFeedbackRow[] }>(sql`
    WITH quarter AS (
      SELECT date_trunc('quarter', now() AT TIME ZONE 'Asia/Ho_Chi_Minh')
        - ${quarterOffset}::int * interval '3 months' AS start_local
    ),
    quarter_completions AS (
      SELECT r.*, c.title, c.group_id, c.status AS course_status, c.is_published,
        (((r.completed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 14)::timestamp
          AT TIME ZONE 'Asia/Ho_Chi_Minh') AS window_start,
        (((r.completed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 46)::timestamp
          AT TIME ZONE 'Asia/Ho_Chi_Minh') AS window_end
      FROM course_completion_record r
      JOIN course c ON c.id = r.course_id
      JOIN "group" g ON g.id = c.group_id
      CROSS JOIN quarter q
      WHERE g.organization_id = ${organizationId} AND NOT c.is_template AND NOT c.public_for_all
        AND r.completed_at >= (q.start_local AT TIME ZONE 'Asia/Ho_Chi_Minh')
        AND r.completed_at < ((q.start_local + interval '3 months') AT TIME ZONE 'Asia/Ho_Chi_Minh')
        AND EXISTS (
          SELECT 1 FROM organizationmember om
          JOIN employee e ON e.member_id = om.id AND e.organization_id = g.organization_id
          WHERE om.organization_id = g.organization_id AND om.profile_id = r.profile_id
        )
    ),
    latest_completions AS (
      SELECT DISTINCT ON (r.course_id, r.profile_id) r.id, r.course_id, r.title
      FROM quarter_completions r
      WHERE r.reopened_at IS NULL
      ORDER BY r.course_id, r.profile_id, r.completed_at DESC, r.cycle_number DESC, r.id DESC
    ),
    latest_application_completions AS (
      SELECT DISTINCT ON (r.course_id, r.profile_id) r.*
      FROM quarter_completions r
      ORDER BY r.course_id, r.profile_id, r.cycle_number DESC, r.completed_at DESC, r.id DESC
    ),
    application_cohort AS (
      SELECT r.course_id, f.frequency
      FROM latest_application_completions r
      LEFT JOIN course_application_feedback f ON f.completion_id = r.id
      WHERE r.reopened_at IS NULL AND r.window_start <= now()
        AND (r.valid_until IS NULL OR r.valid_until > r.window_start)
        AND (f.completion_id IS NOT NULL OR (
          r.course_status = 'ACTIVE' AND r.is_published
          AND NOT EXISTS (SELECT 1 FROM course other WHERE other.group_id = r.group_id AND other.id <> r.course_id)
          AND EXISTS (
            SELECT 1 FROM groupmember gm
            JOIN organizationmember om ON om.organization_id = ${organizationId} AND om.profile_id = gm.profile_id
            JOIN employee e ON e.member_id = om.id AND e.organization_id = om.organization_id
            JOIN course_enrollment ce ON ce.employee_id = e.id AND ce.course_id = r.course_id
            WHERE gm.id = r.group_member_id AND gm.profile_id = r.profile_id AND gm.group_id = r.group_id
              AND gm.role_id = ${ROLE.STUDENT} AND om.status = 'ACTIVE' AND e.status = 'ACTIVE'
              AND ${enrollmentInForceSql('ce')} AND ce.created_at < r.window_end
          )
        ))
    ),
    application_metrics AS (
      SELECT course_id,
        CASE WHEN COUNT(frequency) >= 5 THEN json_build_object(
          'eligible', COUNT(*)::int,
          'answered', COUNT(frequency)::int,
          'participation', ROUND(COUNT(frequency) * 100.0 / COUNT(*), 1),
          'appliedRate', CASE WHEN COUNT(*) FILTER (WHERE frequency > 1) >= 5
            AND COUNT(*) FILTER (WHERE frequency <= 1) >= 5
            THEN ROUND(COUNT(*) FILTER (WHERE frequency > 1) * 100.0
              / NULLIF(COUNT(frequency), 0), 1) END
        ) END AS application
      FROM application_cohort
      GROUP BY course_id
    ),
    course_metrics AS (
      SELECT r.course_id AS "courseId", r.title,
        CASE WHEN COUNT(f.completion_id) >= 5 THEN json_build_object(
          'eligible', COUNT(*)::int,
          'answered', COUNT(f.completion_id)::int,
          'participation', ROUND(COUNT(f.completion_id) * 100.0 / COUNT(*), 1),
          'meanUsefulness', ROUND(AVG(f.usefulness), 1),
          'meanConfidence', ROUND(AVG(f.confidence), 1)
        ) END AS metrics
      FROM latest_completions r
      LEFT JOIN course_training_feedback f ON f.completion_id = r.id
      GROUP BY r.course_id, r.title
      ORDER BY r.title, r.course_id
      LIMIT ${COURSE_LIMIT + 1}
    )
    SELECT EXTRACT(YEAR FROM q.start_local)::int AS year,
      EXTRACT(QUARTER FROM q.start_local)::int AS quarter,
      COALESCE((SELECT json_agg(m ORDER BY m.title, m."courseId") FROM (
        SELECT c.*, a.application FROM course_metrics c
        LEFT JOIN application_metrics a ON a.course_id = c."courseId"
      ) m), '[]'::json) AS courses
    FROM quarter q
  `);
  if (!result) throw new Error('Course feedback report unavailable');

  return {
    year: result.year,
    quarter: result.quarter,
    courses: result.courses.slice(0, COURSE_LIMIT),
    truncated: result.courses.length > COURSE_LIMIT
  };
}
