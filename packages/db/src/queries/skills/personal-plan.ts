import { and, asc, eq, exists, or } from 'drizzle-orm';
import { db, type DbOrTxClient } from '@db/drizzle';
import { employee, jobRoleSkill, organizationmember, personalSkillPlanItem, skill, skillRating } from '@db/schema';

export async function getPersonalSkillPlanActor(
  orgId: string,
  profileId: string,
  client: DbOrTxClient = db,
  lock = false
) {
  const query = client
    .select({ jobRoleId: employee.jobRoleId })
    .from(employee)
    .innerJoin(organizationmember, eq(employee.memberId, organizationmember.id))
    .where(
      and(
        eq(employee.organizationId, orgId),
        eq(employee.status, 'ACTIVE'),
        eq(organizationmember.organizationId, orgId),
        eq(organizationmember.profileId, profileId),
        eq(organizationmember.status, 'ACTIVE')
      )
    )
    .limit(1);
  const [actor] = await (lock ? query.for('update') : query);

  return actor ?? null;
}

export async function getEligiblePersonalPlanSkill(
  orgId: string,
  profileId: string,
  jobRoleId: string | null,
  skillId: string,
  client: DbOrTxClient
) {
  const roleRequirement = jobRoleId
    ? exists(
        client
          .select({ skillId: jobRoleSkill.skillId })
          .from(jobRoleSkill)
          .where(and(eq(jobRoleSkill.jobRoleId, jobRoleId), eq(jobRoleSkill.skillId, skillId)))
      )
    : undefined;
  const ratedSkill = exists(
    client
      .select({ id: skillRating.id })
      .from(skillRating)
      .where(
        and(
          eq(skillRating.organizationId, orgId),
          eq(skillRating.profileId, profileId),
          eq(skillRating.skillId, skillId)
        )
      )
  );
  const [eligible] = await client
    .select({ id: skill.id })
    .from(skill)
    .where(
      and(
        eq(skill.id, skillId),
        eq(skill.organizationId, orgId),
        eq(skill.status, 'ACTIVE'),
        or(roleRequirement, ratedSkill)
      )
    )
    .for('share')
    .limit(1);

  return eligible ?? null;
}

export async function listPersonalSkillPlan(orgId: string, profileId: string, client: DbOrTxClient = db) {
  return client
    .select({
      skillId: skill.id,
      name: skill.name,
      icon: skill.icon,
      status: skill.status,
      targetDate: personalSkillPlanItem.targetDate
    })
    .from(personalSkillPlanItem)
    .innerJoin(skill, eq(personalSkillPlanItem.skillId, skill.id))
    .where(
      and(
        eq(personalSkillPlanItem.organizationId, orgId),
        eq(personalSkillPlanItem.profileId, profileId),
        eq(skill.organizationId, orgId)
      )
    )
    .orderBy(asc(personalSkillPlanItem.addedAt), asc(personalSkillPlanItem.skillId));
}

export async function addPersonalSkillPlanItem(
  orgId: string,
  profileId: string,
  skillId: string,
  client: DbOrTxClient
) {
  await client
    .insert(personalSkillPlanItem)
    .values({ organizationId: orgId, profileId, skillId })
    .onConflictDoNothing();
}

export async function updatePersonalSkillPlanTargetDate(
  orgId: string,
  profileId: string,
  skillId: string,
  targetDate: string | null,
  client: DbOrTxClient
) {
  const itemScope = and(
    eq(personalSkillPlanItem.organizationId, orgId),
    eq(personalSkillPlanItem.profileId, profileId),
    eq(personalSkillPlanItem.skillId, skillId)
  );
  const [saved] = await client
    .select({ skillId: skill.id })
    .from(personalSkillPlanItem)
    .innerJoin(skill, eq(personalSkillPlanItem.skillId, skill.id))
    .where(and(itemScope, eq(skill.organizationId, orgId), eq(skill.status, 'ACTIVE')))
    .for('update')
    .limit(1);
  if (!saved) return false;

  await client.update(personalSkillPlanItem).set({ targetDate }).where(itemScope);
  return true;
}

export async function removePersonalSkillPlanItem(
  orgId: string,
  profileId: string,
  skillId: string,
  client: DbOrTxClient
) {
  await client
    .delete(personalSkillPlanItem)
    .where(
      and(
        eq(personalSkillPlanItem.organizationId, orgId),
        eq(personalSkillPlanItem.profileId, profileId),
        eq(personalSkillPlanItem.skillId, skillId)
      )
    );
}
