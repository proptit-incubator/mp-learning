import { listOnboardingPathItems, listOnboardingPathMembers } from '@cio/db/queries/onboarding-path';

import { assignCourses } from '@api/services/course/enrollment';
import { isLiveOnboardingItem } from './progress';

const ENROLLABLE_EMPLOYEE_STATUSES = ['DRAFT', 'INVITED', 'ACTIVE'];

/** End of the due day in Vietnam time, as the course assignment due timestamp. */
function dueDayToDeadline(dueDay: string): string {
  return new Date(`${dueDay}T23:59:00+07:00`).toISOString();
}

/**
 * Enrolls members of a path in every live course on it through the course assignment flow, with each member's due
 * date; members already enrolled are skipped. Limited to `employeeIds` when given. Returns the enrollments created.
 */
export async function enrollOnboardingPathMembers(
  orgId: string,
  actorId: string,
  pathId: string,
  employeeIds?: string[]
) {
  const [items, members] = await Promise.all([listOnboardingPathItems([pathId]), listOnboardingPathMembers(pathId)]);
  const courseIds = [
    ...new Set(
      items.filter((item) => item.kind === 'COURSE' && isLiveOnboardingItem(item)).map((item) => item.courseId!)
    )
  ];
  const targets = members.filter(
    (member) =>
      ENROLLABLE_EMPLOYEE_STATUSES.includes(member.status) && (!employeeIds || employeeIds.includes(member.employeeId))
  );
  if (!courseIds.length || !targets.length) return 0;

  const employeeIdsByDueDay = new Map<string, string[]>();
  for (const member of targets) {
    const dueDay = member.dueDate ?? '';
    employeeIdsByDueDay.set(dueDay, [...(employeeIdsByDueDay.get(dueDay) ?? []), member.employeeId]);
  }

  let created = 0;
  for (const [dueDay, groupEmployeeIds] of employeeIdsByDueDay) {
    const dueDate = dueDay ? dueDayToDeadline(dueDay) : null;
    const result = await assignCourses(orgId, actorId, {
      courseIds,
      employeeIds: groupEmployeeIds,
      dueDate,
      message: '',
      sendEmail: true
    });
    created += result.assigned;
  }

  return created;
}
