import {
  listOnboardingPathItems,
  listOnboardingPathMembers,
  removeOnboardingPathMembers,
  upsertOnboardingPathMembers
} from '@cio/db/queries/onboarding-path';
import { isOnboardingOverdue, onboardingPathProgress } from '@cio/utils/functions/onboarding-path';
import type { TOnboardingPathMembersUpdate } from '@cio/utils/validation/onboarding-path';

import { resolveSkillScope } from '@api/services/skills/access';
import { assertOnboardingPathAssigner } from './access';
import { enrollOnboardingPathMembers } from './enrollment';
import { notifyPathAssigned } from './notify';
import { requireOnboardingPath } from './paths';
import { isLiveOnboardingItem, loadOnboardingStandings } from './progress';

/**
 * Members of a path with how far each is: required items done, percent, readiness and whether their due day has
 * passed. HR, L&D and admins see every member; a manager sees only their reporting line.
 */
export async function listOnboardingPathMemberProgress(orgId: string, actorId: string, pathId: string) {
  const scope = await resolveSkillScope(orgId, actorId);
  await requireOnboardingPath(orgId, pathId);

  const managerEmployeeId = scope.kind === 'reports' ? scope.managerEmployeeId : null;
  const [members, pathItems] = await Promise.all([
    listOnboardingPathMembers(pathId, managerEmployeeId),
    listOnboardingPathItems([pathId])
  ]);
  const items = pathItems.filter(isLiveOnboardingItem);
  const standingOf = await loadOnboardingStandings(orgId, items, members);

  return members.map((member) => {
    const standings = items.map((item) => ({ isRequired: item.isRequired, ...standingOf(member, item) }));
    const progress = onboardingPathProgress(standings);
    const isOverdue = isOnboardingOverdue(member.dueDate, progress.isReady);

    return {
      employeeId: member.employeeId,
      profileId: member.profileId,
      fullname: member.fullname,
      employeeCode: member.employeeCode,
      jobTitle: member.jobTitle,
      department: member.department,
      dueDate: member.dueDate,
      source: member.source,
      assignedAt: member.assignedAt,
      progress,
      isOverdue
    };
  });
}

/**
 * Removes and adds members; added members of an active path are enrolled in its courses with their due date.
 * Removing a member keeps their enrollments and progress.
 */
export async function updateOnboardingPathMembers(
  orgId: string,
  actorId: string,
  pathId: string,
  data: TOnboardingPathMembersUpdate
) {
  await assertOnboardingPathAssigner(orgId, actorId);
  const path = await requireOnboardingPath(orgId, pathId);

  const removed = await removeOnboardingPathMembers(pathId, data.remove);
  const saved = await upsertOnboardingPathMembers(orgId, pathId, data.add, actorId, data.dueDate);
  const enrolled =
    path.status === 'ACTIVE' && saved.length ? await enrollOnboardingPathMembers(orgId, actorId, pathId, saved) : 0;
  if (path.status === 'ACTIVE' && saved.length) await notifyPathAssigned(orgId, actorId, pathId, saved);

  return { saved: saved.length, removed, enrolled };
}
