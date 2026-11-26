import { db } from '@db/drizzle';
import { sql } from 'drizzle-orm';
import { enrollmentInForceSql } from './enrollment';

export async function readCourseUnpublishImpact(organizationId: string, courseId: string) {
  const [impact] = await db.execute<{ activeLearners: number; requiredPaths: number }>(sql`
    select (
      select count(distinct ce.employee_id)::int
      from course_enrollment ce
      join employee e on e.id = ce.employee_id and e.organization_id = g.organization_id
      join organizationmember om on om.id = e.member_id and om.organization_id = g.organization_id
      where ce.course_id = c.id and e.status = 'ACTIVE' and om.status = 'ACTIVE'
        and ${enrollmentInForceSql('ce')}
    ) "activeLearners", (
      select count(distinct p.id)::int
      from learning_path_course item
      join learning_path p on p.id = item.path_id and p.organization_id = g.organization_id
      where item.course_id = c.id and item.required and p.archived_at is null
    ) "requiredPaths"
    from course c
    join "group" g on g.id = c.group_id
    where c.id = ${courseId} and g.organization_id = ${organizationId}
      and c.status = 'ACTIVE' and c.is_published and not c.public_for_all and not c.is_template
  `);
  return impact ?? null;
}
