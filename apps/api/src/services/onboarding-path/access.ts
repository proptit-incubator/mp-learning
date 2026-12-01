import { getEmployeeAccess } from '@cio/db/queries/organization';

import { AppError, ErrorCodes } from '@api/utils/errors';

function forbidden(): never {
  throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);
}

/**
 * What `actorId` may do with onboarding paths: L&D and admins build them, anyone who assigns training puts people on
 * them. Throws 403 for someone who may neither build, assign nor follow anyone's progress.
 */
export async function resolveOnboardingPathPermissions(orgId: string, actorId: string) {
  const access = await getEmployeeAccess(orgId, actorId);
  const canManage = Boolean(access?.canManageCourses);
  const canAssign = Boolean(access?.canAssignTraining);
  const canViewProgress = Boolean(access?.canViewOrgReports || access?.isManager);
  if (!canManage && !canAssign && !canViewProgress) forbidden();

  return { canManage, canAssign, canViewProgress };
}

export async function assertOnboardingPathManager(orgId: string, actorId: string) {
  const access = await getEmployeeAccess(orgId, actorId);
  if (!access?.canManageCourses) forbidden();
}

export async function assertOnboardingPathAssigner(orgId: string, actorId: string) {
  const access = await getEmployeeAccess(orgId, actorId);
  if (!access?.canAssignTraining) forbidden();
}
