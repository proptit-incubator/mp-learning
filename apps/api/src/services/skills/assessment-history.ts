import { getPersonalSkillPlanActor, getSkill, listMySkillAssessmentHistory } from '@cio/db/queries/skills';
import type { TSkillAssessmentHistoryQuery } from '@cio/utils/validation/skills';
import { AppError, ErrorCodes } from '@api/utils/errors';

export async function getMySkillAssessmentHistory(orgId: string, actorId: string, filter: TSkillAssessmentHistoryQuery) {
  const actor = await getPersonalSkillPlanActor(orgId, actorId);
  if (!actor) throw new AppError('Assessment history requires active employee membership', ErrorCodes.FORBIDDEN, 403);

  if (filter.skillId && !(await getSkill(orgId, filter.skillId))) {
    throw new AppError('Skill not found', ErrorCodes.SKILL_NOT_FOUND, 404);
  }

  const history = await listMySkillAssessmentHistory(orgId, actorId, filter);
  if (!history) throw new AppError('Assessment history page is no longer available', ErrorCodes.VALIDATION_ERROR, 400);

  return history;
}
