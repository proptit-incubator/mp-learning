import { listOnboardingPathMembers } from '@cio/db/queries/onboarding-path';

import { notify } from '@api/services/notification/in-app';

/** Tells assigned employees (all, or those in `employeeIds`) in the bell that they are on an active path; repeats for the same person and path are dropped. */
export async function notifyPathAssigned(orgId: string, actorId: string, pathId: string, employeeIds?: string[]) {
  const assigned = employeeIds ? new Set(employeeIds) : null;
  const members = await listOnboardingPathMembers(pathId);
  await notify(
    members
      .filter((member) => (!assigned || assigned.has(member.employeeId)) && member.source === 'ASSIGNED')
      .map((member) => ({
        organizationId: orgId,
        profileId: member.profileId,
        type: 'PATH_ASSIGNED' as const,
        actorProfileId: actorId,
        subjectId: pathId,
        dedupeKey: `path-assigned:${pathId}`
      }))
  );
}
