import { and, asc, desc, eq, exists, lt, or } from 'drizzle-orm';
import { db } from '@db/drizzle';
import { employee, organizationmember, skill, skillRating } from '@db/schema';
import {
  SKILL_ASSESSMENT_HISTORY_PAGE_SIZE,
  type TSkillAssessmentHistoryQuery,
  type TSkillRatingSource
} from '@cio/utils/validation/skills';

export async function listMySkillAssessmentHistory(orgId: string, profileId: string, filter: TSkillAssessmentHistoryQuery) {
  const activeEmployee = exists(
    db.select({ id: employee.id }).from(employee)
      .innerJoin(organizationmember, eq(organizationmember.id, employee.memberId))
      .where(and(
        eq(employee.organizationId, orgId),
        eq(employee.status, 'ACTIVE'),
        eq(organizationmember.organizationId, orgId),
        eq(organizationmember.status, 'ACTIVE'),
        eq(organizationmember.profileId, profileId)
      ))
  );
  const scope = and(
    eq(skillRating.organizationId, orgId),
    eq(skillRating.profileId, profileId),
    eq(skill.organizationId, orgId),
    activeEmployee
  );
  const filtered = and(
    scope,
    filter.skillId ? eq(skillRating.skillId, filter.skillId) : undefined,
    filter.source ? eq(skillRating.source, filter.source) : undefined
  );
  const [anchor] = filter.before
    ? await db.select({ id: skillRating.id, createdAt: skillRating.createdAt })
        .from(skillRating)
        .innerJoin(skill, eq(skill.id, skillRating.skillId))
        .where(and(filtered, eq(skillRating.id, filter.before)))
        .limit(1)
    : [];
  if (filter.before && !anchor) return null;

  const [ratings, skills] = await Promise.all([
    db.select({
      id: skillRating.id,
      skillId: skillRating.skillId,
      skillName: skill.name,
      skillStatus: skill.status,
      level: skillRating.level,
      source: skillRating.source,
      createdAt: skillRating.createdAt
    }).from(skillRating)
      .innerJoin(skill, eq(skill.id, skillRating.skillId))
      .where(and(filtered, anchor ? or(
        lt(skillRating.createdAt, anchor.createdAt),
        and(eq(skillRating.createdAt, anchor.createdAt), lt(skillRating.id, anchor.id))
      ) : undefined))
      .orderBy(desc(skillRating.createdAt), desc(skillRating.id))
      .limit(SKILL_ASSESSMENT_HISTORY_PAGE_SIZE + 1),
    db.selectDistinct({ id: skill.id, name: skill.name, status: skill.status })
      .from(skillRating)
      .innerJoin(skill, eq(skill.id, skillRating.skillId))
      .where(scope)
      .orderBy(asc(skill.name), asc(skill.id))
  ]);
  const items = ratings.slice(0, SKILL_ASSESSMENT_HISTORY_PAGE_SIZE).map((rating) => ({
    ...rating,
    source: rating.source as TSkillRatingSource
  }));
  const nextCursor = ratings.length > SKILL_ASSESSMENT_HISTORY_PAGE_SIZE ? items[items.length - 1]!.id : null;

  return { items, skills, nextCursor };
}
