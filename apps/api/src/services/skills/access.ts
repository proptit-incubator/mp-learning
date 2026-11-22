import { getEmployeeAccess, isInReportingLine } from '@cio/db/queries/organization';
import { getSkillEmployeeByProfile } from '@cio/db/queries/skills';

import { AppError, ErrorCodes } from '@api/utils/errors';

export type SkillScope = { kind: 'organization' } | { kind: 'reports'; managerEmployeeId: string };

function forbidden(): never {
  throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);
}

/** Admins and L&D own the skills library, job roles and skill tags on content. */
export async function assertSkillManager(orgId: string, actorId: string) {
  const access = await getEmployeeAccess(orgId, actorId);
  if (!access?.canManageCourses) forbidden();
}

/** Admins, L&D and HR may put employees on a job role. */
export async function assertJobRoleAssigner(orgId: string, actorId: string) {
  const access = await getEmployeeAccess(orgId, actorId);
  if (!access?.canManageCourses && !access?.canManagePeople) forbidden();
}

/** Admins, L&D and HR see every employee's skills; a manager sees their reporting line. Throws 403 otherwise. */
export async function resolveSkillScope(orgId: string, actorId: string): Promise<SkillScope> {
  const access = await getEmployeeAccess(orgId, actorId);
  if (access?.canViewOrgReports) return { kind: 'organization' };
  if (access?.isManager && access.employeeId) return { kind: 'reports', managerEmployeeId: access.employeeId };

  forbidden();
}

/**
 * Whether `actorId` may see `profileId`'s skill profile, and whether they may rate it as the person's manager.
 * Throws 404 when the profile has no employee record, 403 when the actor may not see it.
 */
export async function resolveProfileAccess(orgId: string, actorId: string, profileId: string) {
  const employee = await getSkillEmployeeByProfile(orgId, profileId);
  if (!employee) throw new AppError('Skill profile not found', ErrorCodes.SKILL_PROFILE_NOT_FOUND, 404);

  if (actorId === profileId) return { employee, isSelf: true, canRateAsManager: false, canManageCourses: false };

  const access = await getEmployeeAccess(orgId, actorId);
  const isManager = Boolean(
    access?.isManager && access.employeeId && (await isInReportingLine(access.employeeId, employee.employeeId))
  );
  if (!isManager && !access?.canViewOrgReports) forbidden();

  return { employee, isSelf: false, canRateAsManager: isManager, canManageCourses: Boolean(access?.canManageCourses) };
}
