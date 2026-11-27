import { db } from '@cio/db/drizzle';
import { getEmployeeAccess, lockEmployeeOrganization } from '@cio/db/queries/organization';
import { assignEmployeesToJobRole, insertJobRole, lockJobRole } from '@cio/db/queries/organization/job-roles';
import { applyTrainingPathRoleRules } from '@api/services/learning-paths';
import { AppError, ErrorCodes } from '@api/utils/errors';

export async function createJobRole(orgId: string, actorId: string, name: string) {
  return db.transaction(async (transaction) => {
    await lockEmployeeOrganization(orgId, transaction);
    const access = await getEmployeeAccess(orgId, actorId, transaction);
    if (!access?.canManageCourses) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);

    const role = await insertJobRole(orgId, name, transaction);
    if (!role)
      throw new AppError('A job role with this name already exists', ErrorCodes.JOB_ROLE_NAME_TAKEN, 409, 'name');

    return role;
  });
}

export async function setJobRoleEmployees(
  orgId: string,
  actorId: string,
  jobRoleId: string,
  data: { add: string[]; remove: string[] }
) {
  return db.transaction(async (transaction) => {
    await lockEmployeeOrganization(orgId, transaction);
    const access = await getEmployeeAccess(orgId, actorId, transaction);
    if (!access?.canManagePeople && !access?.canManageCourses) {
      throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);
    }

    const role = await lockJobRole(orgId, jobRoleId, transaction);
    if (!role) throw new AppError('Job role not found', ErrorCodes.JOB_ROLE_NOT_FOUND, 404);

    const { entrants, added, removed } = await assignEmployeesToJobRole(
      orgId,
      jobRoleId,
      data.add,
      data.remove,
      transaction
    );
    const pathsAssigned = await applyTrainingPathRoleRules(orgId, jobRoleId, entrants, transaction);
    return { added, removed, pathsAssigned };
  });
}
