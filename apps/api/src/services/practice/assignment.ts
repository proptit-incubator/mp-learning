import {
  createPracticeAssignments,
  deletePracticeAssignment,
  getPracticeAssignment,
  getPracticeScenario
} from '@cio/db/queries/practice';
import { getEmployeeAccess, isInReportingLine } from '@cio/db/queries/organization';
import { getSkillEmployeeByProfile } from '@cio/db/queries/skills';
import { ROLE } from '@cio/utils/constants';
import type { TPracticeAssignmentCreate } from '@cio/utils/validation/practice';

import { AppError, ErrorCodes } from '@api/utils/errors';
import type { PracticeViewer } from './call';

function forbidden(): never {
  throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);
}

function isTrainer(viewer: PracticeViewer, orgId: string): boolean {
  const role = viewer.orgRoles[orgId];

  return role === ROLE.ADMIN || role === ROLE.TUTOR;
}

/** Whether `viewer` may assign practice to `profileId`: L&D and admins to anyone, a manager to their reporting line. */
export async function canAssignPracticeTo(orgId: string, viewer: PracticeViewer, profileId: string) {
  const employee = await getSkillEmployeeByProfile(orgId, profileId);
  if (!employee) return false;
  if (isTrainer(viewer, orgId)) return true;

  const access = await getEmployeeAccess(orgId, viewer.userId);

  return Boolean(
    access?.isManager && access.employeeId && (await isInReportingLine(access.employeeId, employee.employeeId))
  );
}

/** Assigns a published scenario to people the viewer may assign to. Returns how many new assignments were made. */
export async function assignPractice(orgId: string, viewer: PracticeViewer, data: TPracticeAssignmentCreate) {
  const scenario = await getPracticeScenario(orgId, data.scenarioId);
  if (!scenario || !scenario.isPublished) {
    throw new AppError('Practice scenario not found', ErrorCodes.PRACTICE_SCENARIO_NOT_FOUND, 404);
  }

  const profileIds = [...new Set(data.profileIds)];
  for (const profileId of profileIds) {
    if (!(await canAssignPracticeTo(orgId, viewer, profileId))) forbidden();
  }

  const assigned = await createPracticeAssignments(
    orgId,
    scenario.id,
    profileIds,
    viewer.userId,
    data.note,
    data.dueDate
  );

  return { assigned, requested: profileIds.length };
}

/** Withdraws an open assignment the viewer could have made. */
export async function cancelPracticeAssignment(orgId: string, viewer: PracticeViewer, assignmentId: string) {
  const assignment = await getPracticeAssignment(orgId, assignmentId);
  if (!assignment) throw new AppError('Assignment not found', ErrorCodes.NOT_FOUND, 404);
  if (!(await canAssignPracticeTo(orgId, viewer, assignment.profileId))) forbidden();

  await deletePracticeAssignment(assignmentId);

  return { id: assignmentId };
}
