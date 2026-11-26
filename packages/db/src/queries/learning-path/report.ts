import { and, eq, ne, sql, type SQL } from 'drizzle-orm';
import { db } from '@db/drizzle';
import * as schema from '@db/schema';
import { enrollmentStateSql, enrollmentValidUntilSql } from '../course/enrollment';

export function directReportFilter(orgId: string, managerId: string) {
  return and(
    eq(schema.employee.organizationId, orgId),
    eq(schema.employee.managerId, managerId),
    ne(schema.employee.id, managerId),
    eq(schema.employee.status, 'ACTIVE')
  );
}

function requiredPathCoursesSql(orgId: string) {
  return sql`required as (
      select item.path_id, item.course_id, item.position, c.title,
        c.id is not null and c.status = 'ACTIVE' and c.is_published and not c.is_template
          and g.organization_id = ${orgId} as available
      from learning_path_course item
      left join course c on c.id = item.course_id
      left join "group" g on g.id = c.group_id
      where item.required and item.path_id in (select path_id from cohort)
    )`;
}

function pathCourseEnrollmentSql(includeDueDate = true) {
  return sql`left join lateral (
    select ${enrollmentStateSql('ce', includeDueDate)} state, ${enrollmentValidUntilSql('ce')} valid_until
    from course_enrollment ce
    where required.available and ce.employee_id = cohort.employee_id
      and ce.course_id = required.course_id and ce.status <> 'REVOKED'
    order by case ce.kind when 'ASSIGNED' then 0 else 1 end, ce.created_at desc
    limit 1
  ) enrollment on true`;
}

/** Status CTEs for a scoped cohort containing path_id, employee_id and due_date. */
export function learningPathStatusCtes(orgId: string) {
  return sql`${requiredPathCoursesSql(orgId)}, progress as (
      select cohort.*, coursework.*
      from cohort
      cross join lateral (
        select count(*)::int required_total,
          count(*) filter (where enrollment.state in ('completed','waived'))::int required_satisfied,
          count(*) filter (where enrollment.state not in ('completed','waived') and
            (enrollment.state = 'expired' or enrollment.valid_until <= now()))::int required_expired
        from required
        ${pathCourseEnrollmentSql()}
        where required.path_id = cohort.path_id
      ) coursework
    ), status as (
      select progress.*, case
        when required_total > 0 and required_total = required_satisfied then 'completed'
        when required_expired > 0 then 'renewing'
        when due_date < now() then 'overdue'
        when due_date <= now() + interval '14 days' then 'dueSoon'
        else 'active'
      end path_status
      from progress
    )`;
}

type RequiredCourseDetail = {
  position: number;
  title: string | null;
  state: 'completed' | 'waived' | 'expired' | 'in_progress' | 'not_started' | 'unavailable';
};

export async function getRequiredPathCourseDetails(
  orgId: string,
  pathId: string,
  employeeId: string,
  directReports: SQL | undefined
) {
  const [result] = await db.execute<{ courses: RequiredCourseDetail[] }>(sql`
    with cohort as (
      select a.path_id, a.employee_id
      from learning_path_assignment a
      join learning_path p on p.id = a.path_id and p.organization_id = ${orgId}
      join employee on employee.id = a.employee_id and employee.organization_id = p.organization_id
      where a.path_id = ${pathId} and a.employee_id = ${employeeId} and ${directReports ?? sql`true`}
    ), ${requiredPathCoursesSql(orgId)}
    select coalesce((
      select jsonb_agg(jsonb_build_object(
        'position', required.position,
        'title', case when required.available then required.title end,
        'state', case
          when required.available is not true then 'unavailable'
          when enrollment.state in ('completed', 'waived') then enrollment.state
          when enrollment.state = 'expired' or enrollment.valid_until <= now() then 'expired'
          when enrollment.state = 'in_progress' then 'in_progress'
          else 'not_started' end
      ) order by required.position)
      from required
      ${pathCourseEnrollmentSql(false)}
      where required.path_id = cohort.path_id
    ), '[]') courses
    from cohort
  `);
  return result?.courses ?? null;
}

type TeamTrainingCounts = { assigned: number; overdue: number; renewing: number; dueSoon: number };

export async function getDirectTeamTrainingSummary(orgId: string, managerId: string) {
  const directReports = directReportFilter(orgId, managerId);
  const [result] = await db.execute<{
    summary: TeamTrainingCounts & { pathCount: number; attentionPaths: number };
    actions: (TeamTrainingCounts & { id: string; title: string; archivedAt: string | null })[];
  }>(sql`
    with cohort as (
      select a.path_id, a.employee_id, a.due_date
      from learning_path_assignment a
      join learning_path p on p.id = a.path_id and p.organization_id = ${orgId}
      join employee on employee.id = a.employee_id
      where ${directReports}
    ), ${learningPathStatusCtes(orgId)}, counts as (
      select path_id, count(*)::int assigned,
        count(*) filter (where path_status = 'overdue')::int overdue,
        count(*) filter (where path_status = 'renewing')::int renewing,
        count(*) filter (where path_status = 'dueSoon')::int "dueSoon"
      from status group by path_id
    ), prioritized as (
      select p.id, p.title, p.archived_at "archivedAt", counts.assigned, counts.overdue, counts.renewing, counts."dueSoon"
      from counts join learning_path p on p.id = counts.path_id and p.organization_id = ${orgId}
      where overdue + renewing + "dueSoon" > 0
      order by overdue desc, renewing desc, "dueSoon" desc, p.title, p.id
      limit 6
    )
    select (select jsonb_build_object(
      'assigned', coalesce(sum(assigned), 0),
      'overdue', coalesce(sum(overdue), 0),
      'renewing', coalesce(sum(renewing), 0),
      'dueSoon', coalesce(sum("dueSoon"), 0),
      'pathCount', count(*),
      'attentionPaths', count(*) filter (where overdue + renewing + "dueSoon" > 0)
    ) from counts) summary,
    coalesce((select jsonb_agg(to_jsonb(prioritized) order by overdue desc, renewing desc, "dueSoon" desc, title, id)
      from prioritized), '[]') actions
  `);
  return result;
}
