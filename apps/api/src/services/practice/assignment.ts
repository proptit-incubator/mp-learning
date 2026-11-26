import {
  createPracticeAssignments,
  deletePracticeAssignment,
  getPracticeAssignment,
  getPracticeScenario,
  listTeamPracticeFollowUp,
  updateTeamPracticeAssignment
} from '@cio/db/queries/practice';
import { getEmployeeAccess, isInReportingLine } from '@cio/db/queries/organization';
import { getSkillEmployeeByProfile } from '@cio/db/queries/skills';
import type { TPracticeCall, TPracticeScenario } from '@cio/db/types';
import { ROLE } from '@cio/utils/constants';
import type {
  TPracticeAssignmentCreate,
  TPracticeAssignmentUpdate,
  TPracticeCallReassign,
  TPracticeFollowUpQuery
} from '@cio/utils/validation/practice';

import { AppError, ErrorCodes } from '@api/utils/errors';
import type { PracticeViewer } from './call';
import { compareReviewChecklists } from './review-checklist';

function forbidden(): never {
  throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);
}

function isTrainer(viewer: PracticeViewer, orgId: string): boolean {
  const role = viewer.orgRoles[orgId];

  return role === ROLE.ADMIN || role === ROLE.TUTOR;
}

const FOLLOW_UP_LIMIT = 20;

export async function getTeamPracticeFollowUp(orgId: string, actorId: string, query: TPracticeFollowUpQuery) {
  const result = await listTeamPracticeFollowUp(orgId, actorId, query.status, query.page, FOLLOW_UP_LIMIT);
  if (!result) forbidden();

  const rows = result.rows.map((assignment) => {
    const {
      sourceReviewed,
      completedReviewed,
      sourceReviewScore,
      completedReviewScore,
      sourceReviewChecklist,
      completedReviewChecklist,
      ...row
    } = assignment;
    if (sourceReviewed === null || completedReviewed === null) return { ...row, qaComparison: null };

    const bothReviewed = sourceReviewed && completedReviewed;
    const scores =
      bothReviewed && sourceReviewScore !== null && completedReviewScore !== null
        ? { original: sourceReviewScore, retake: completedReviewScore }
        : null;
    const checklist = bothReviewed ? compareReviewChecklists(sourceReviewChecklist, completedReviewChecklist) : null;

    return {
      ...row,
      qaComparison: { originalReviewed: sourceReviewed, retakeReviewed: completedReviewed, scores, checklist }
    };
  });

  return { ...result, rows };
}

export async function editTeamPracticeAssignment(
  orgId: string,
  actorId: string,
  assignmentId: string,
  data: TPracticeAssignmentUpdate
) {
  const updated = await updateTeamPracticeAssignment(orgId, actorId, assignmentId, data);
  if (!updated) throw new AppError('Assignment is no longer open or in your team', ErrorCodes.CONFLICT, 409);

  return updated;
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

export async function canReassignPracticeCall(
  call: Pick<TPracticeCall, 'status' | 'organizationId' | 'profileId' | 'scenarioId'>,
  scenario: Pick<TPracticeScenario, 'id' | 'organizationId' | 'isPublished' | 'deletedAt'>,
  viewer: PracticeViewer,
  canReview: boolean
) {
  const orgId = call.organizationId;
  if (
    !canReview ||
    call.status !== 'ENDED' ||
    call.profileId === viewer.userId ||
    viewer.orgRoles[orgId] === undefined ||
    scenario.id !== call.scenarioId ||
    scenario.organizationId !== orgId ||
    !scenario.isPublished ||
    scenario.deletedAt !== null
  )
    return false;

  const learnerAccess = await getEmployeeAccess(orgId, call.profileId);
  if (!learnerAccess?.employeeId) return false;

  return canAssignPracticeTo(orgId, viewer, call.profileId);
}

export async function assignPracticeRetake(
  call: TPracticeCall,
  scenario: TPracticeScenario,
  viewer: PracticeViewer,
  canReview: boolean,
  data: TPracticeCallReassign
) {
  if (!(await canReassignPracticeCall(call, scenario, viewer, canReview))) forbidden();

  const assigned = await createPracticeAssignments(
    call.organizationId,
    call.scenarioId,
    [call.profileId],
    viewer.userId,
    data.note,
    data.dueDate,
    true,
    call.id
  );

  return { assigned, requested: 1 };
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
