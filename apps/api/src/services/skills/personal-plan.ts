import { db } from '@cio/db/drizzle';
import {
  addPersonalSkillPlanItem,
  getEligiblePersonalPlanSkill,
  getPersonalSkillPlanActor,
  listPersonalSkillPlan,
  removePersonalSkillPlanItem,
  updatePersonalSkillPlanTargetDate
} from '@cio/db/queries/skills';
import { PERSONAL_SKILL_PLAN_LIMIT } from '@cio/utils/validation/skills';
import { AppError, ErrorCodes } from '@api/utils/errors';

function planUnavailable(): never {
  throw new AppError('Personal skill plan requires active employee membership', ErrorCodes.FORBIDDEN, 403);
}

export async function getPersonalSkillPlan(orgId: string, actorId: string) {
  const actor = await getPersonalSkillPlanActor(orgId, actorId);
  if (!actor) planUnavailable();

  const items = await listPersonalSkillPlan(orgId, actorId);

  return { items, limit: PERSONAL_SKILL_PLAN_LIMIT };
}

export async function setPersonalSkillPlanTargetDate(
  orgId: string,
  actorId: string,
  skillId: string,
  targetDate: string | null
) {
  return db.transaction(async (transaction) => {
    const actor = await getPersonalSkillPlanActor(orgId, actorId, transaction, true);
    if (!actor) planUnavailable();

    const updated = await updatePersonalSkillPlanTargetDate(orgId, actorId, skillId, targetDate, transaction);
    if (!updated) {
      throw new AppError('Saved skill is unavailable', ErrorCodes.SKILL_PLAN_SKILL_UNAVAILABLE, 404);
    }

    const items = await listPersonalSkillPlan(orgId, actorId, transaction);
    return { items, limit: PERSONAL_SKILL_PLAN_LIMIT };
  });
}

export async function setPersonalSkillPlanItem(orgId: string, actorId: string, skillId: string, saved: boolean) {
  return db.transaction(async (transaction) => {
    const actor = await getPersonalSkillPlanActor(orgId, actorId, transaction, true);
    if (!actor) planUnavailable();

    if (!saved) {
      await removePersonalSkillPlanItem(orgId, actorId, skillId, transaction);
    } else {
      const current = await listPersonalSkillPlan(orgId, actorId, transaction);
      if (current.some((item) => item.skillId === skillId)) {
        return { items: current, limit: PERSONAL_SKILL_PLAN_LIMIT };
      }

      const eligible = await getEligiblePersonalPlanSkill(orgId, actorId, actor.jobRoleId, skillId, transaction);
      if (!eligible) {
        throw new AppError(
          'Skill is not available in your skill profile',
          ErrorCodes.SKILL_PLAN_SKILL_UNAVAILABLE,
          404
        );
      }

      if (current.length >= PERSONAL_SKILL_PLAN_LIMIT) {
        throw new AppError('Personal skill plan is full', ErrorCodes.SKILL_PLAN_LIMIT, 409);
      }

      await addPersonalSkillPlanItem(orgId, actorId, skillId, transaction);
    }

    const items = await listPersonalSkillPlan(orgId, actorId, transaction);

    return { items, limit: PERSONAL_SKILL_PLAN_LIMIT };
  });
}
