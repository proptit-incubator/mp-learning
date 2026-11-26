import { sql } from 'drizzle-orm';
import { db, type DbOrTxClient } from '../../drizzle';
import { enrollmentStateSql } from '../course/enrollment';

export const LEARNING_PATH_REMINDER_OFFSETS = [7, 0, -1] as const;

type Reminder = {
  assignmentId: string;
  pathId: string;
  title: string;
  organizationId: string;
  profileId: string;
  email: string;
  dueDate: string;
  daysUntilDue: number;
};

/** One row per actionable, opted-in assignment due on a notification milestone in Vietnam. */
export async function listLearningPathDeadlineReminders(
  now = new Date(),
  client: DbOrTxClient = db,
  assignmentId?: string
) {
  const date = now.toISOString();
  const offsets = sql.join(
    LEARNING_PATH_REMINDER_OFFSETS.map((offset) => sql`${offset}`),
    sql`, `
  );
  const rows = await client.execute<Reminder>(sql`
    with clock as (select (${date}::timestamptz at time zone 'Asia/Ho_Chi_Minh')::date today)
    select a.id "assignmentId", p.id "pathId", p.title, p.organization_id "organizationId",
      om.profile_id "profileId", e.email, a.due_date "dueDate", deadline.days "daysUntilDue"
    from learning_path_assignment a
    join learning_path p on p.id = a.path_id and p.deadline_reminders_enabled and p.archived_at is null
    join employee e on e.id = a.employee_id and e.organization_id = p.organization_id and e.status = 'ACTIVE'
    join organizationmember om on om.id = e.member_id and om.organization_id = e.organization_id and om.status = 'ACTIVE'
    join profile pr on pr.id = om.profile_id and pr.is_email_verified is true and lower(pr.email) = e.email
    cross join clock
    cross join lateral (
      select (a.due_date at time zone 'Asia/Ho_Chi_Minh')::date - clock.today days
    ) deadline
    cross join lateral (
      select count(*) required_count,
        bool_and(coalesce(g.organization_id = p.organization_id, false) and enrollment.state is not null) ready,
        bool_and(coalesce(enrollment.state in ('completed', 'waived'), false)) completed
      from learning_path_course item
      left join course c on c.id = item.course_id and c.status = 'ACTIVE' and c.is_published and not c.is_template
      left join "group" g on g.id = c.group_id
      left join lateral (
        select ${enrollmentStateSql('ce')} state
        from course_enrollment ce
        where ce.employee_id = e.id and ce.course_id = c.id and ce.status <> 'REVOKED'
        order by case ce.kind when 'ASSIGNED' then 0 else 1 end, ce.created_at desc
        limit 1
      ) enrollment on true
      where item.path_id = p.id and item.required
    ) progress
    where a.due_date >= ((clock.today - 1)::timestamp at time zone 'Asia/Ho_Chi_Minh')
      and a.due_date < ((clock.today + 8)::timestamp at time zone 'Asia/Ho_Chi_Minh')
      and deadline.days in (${offsets}) and progress.required_count > 0 and progress.ready and not progress.completed
      ${assignmentId ? sql`and a.id = ${assignmentId}` : sql``}
    order by a.due_date, a.id
  `);
  return rows.map((row) => ({ ...row, dueDate: new Date(row.dueDate).toISOString() }));
}
