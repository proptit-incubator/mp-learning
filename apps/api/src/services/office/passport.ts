import { ensureOfficeCatalog } from '@cio/core/services/office/catalog';
import { db } from '@cio/db/drizzle';
import { getEnrolledCourses } from '@cio/db/queries/course/course';
import {
  getPublishedOfficeItemByKey,
  insertOfficeInventory,
  insertOfficeSkillAward,
  listOfficeSkillAwards
} from '@cio/db/queries/office';
import { listScenariosForSkills } from '@cio/db/queries/skills';
import {
  hasEarnedOfficeSkillItem,
  officeSkillItemFor,
  officeVerifiedSkillLevel
} from '@cio/utils/functions/office-skill-items';
import { isSkillProven, skillJourneyStatus, skillLevelValidUntil } from '@cio/utils/functions/skill-journey';

import { getSkillProfile } from '@api/services/skills/profile';
import { AppError, ErrorCodes } from '@api/utils/errors';

import { assertOfficeEnabled } from './settings';

const ROLE_LIMIT = 3;
const CERTIFICATE_LIMIT = 6;

type SkillProfile = Awaited<ReturnType<typeof getSkillProfile>>;
type SkillEntry = SkillProfile['skills'][number];

/** The person's own skill profile, or null when they have no employee record to hold one. */
export async function getOwnSkillProfile(organizationId: string, profileId: string): Promise<SkillProfile | null> {
  try {
    return await getSkillProfile(organizationId, profileId, profileId);
  } catch (error) {
    if (error instanceof AppError && error.code === ErrorCodes.SKILL_PROFILE_NOT_FOUND) return null;

    throw error;
  }
}

/** Where a skill stands: against its target when it has one, otherwise against its own current level. */
export function skillStandingOf(entry: SkillEntry) {
  const summary = { level: entry.level, source: entry.source, bySource: entry.bySource };
  const status = skillJourneyStatus(summary, entry.targetLevel ?? entry.level ?? 1);

  return { status, validUntil: skillLevelValidUntil(summary) };
}

/**
 * Grants the skill item of every skill a verified source rates at level 3 or above that has not earned one yet.
 * Each skill earns once and an item is never taken back. Returns the item keys newly put in the inventory.
 */
export async function syncOfficeSkillItems(
  organizationId: string,
  profileId: string,
  entries: SkillEntry[]
): Promise<string[]> {
  const awarded = new Set((await listOfficeSkillAwards(organizationId, profileId)).map((award) => award.skillId));
  const earning = entries.filter((entry) => !awarded.has(entry.skill.id) && hasEarnedOfficeSkillItem(entry.bySource));
  if (!earning.length) return [];

  await ensureOfficeCatalog(organizationId);

  return db.transaction(async (transaction) => {
    const grantedItemKeys: string[] = [];

    for (const entry of earning) {
      const itemKey = officeSkillItemFor(entry.skill.icon);
      const level = officeVerifiedSkillLevel(entry.bySource)!;
      const award = await insertOfficeSkillAward(
        { organizationId, profileId, skillId: entry.skill.id, itemKey, level },
        transaction
      );
      const item = award ? await getPublishedOfficeItemByKey(organizationId, itemKey, transaction) : null;
      if (!item) continue;

      const granted = await insertOfficeInventory(
        { organizationId, profileId, itemId: item.id, acquiredVia: 'SKILL_REWARD' },
        transaction
      );
      if (granted) grantedItemKeys.push(itemKey);
    }

    return grantedItemKeys;
  });
}

function nextActionFor(
  skillId: string,
  recommendations: SkillProfile['recommendations'],
  refreshScenarios: { id: string; title: string; skillId: string }[]
) {
  const picks = recommendations.find((recommendation) => recommendation.skillId === skillId);
  const scenario = picks?.scenarios[0] ?? refreshScenarios.find((candidate) => candidate.skillId === skillId);
  if (scenario) return { type: 'scenario' as const, id: scenario.id, title: scenario.title };

  const course = picks?.courses[0];

  return course ? { type: 'course' as const, id: course.id, title: course.title } : null;
}

/**
 * The person's Skill Passport: how ready they are for their job role and the closest other roles, every skill with
 * a target or a level as a node of the skill tree, the skill items earned, and their certificates. Opening it grants
 * any skill item newly earned. Office Level plays no part in any of it.
 */
export async function getOfficePassport(organizationId: string, profileId: string) {
  await assertOfficeEnabled(organizationId);

  const [skillProfile, enrolled] = await Promise.all([
    getOwnSkillProfile(organizationId, profileId),
    getEnrolledCourses({ orgId: organizationId, profileId })
  ]);
  const certificates = enrolled
    .filter(
      (course) =>
        course.certificateEarnedAt && !course.certificateRevoked && course.certificate?.isDownloadable !== false
    )
    .sort((left, right) => (right.certificateEarnedAt ?? '').localeCompare(left.certificateEarnedAt ?? ''))
    .map((course) => ({ courseId: course.id, title: course.title, earnedAt: course.certificateEarnedAt! }));

  if (!skillProfile) {
    return {
      hasSkillProfile: false,
      jobRole: null,
      roles: [],
      skills: [],
      items: [],
      newItemKeys: [],
      certificates: certificates.slice(0, CERTIFICATE_LIMIT),
      certificateCount: certificates.length
    };
  }

  const entries = skillProfile.skills.filter((entry) => entry.targetLevel !== null || entry.level !== null);
  const newItemKeys = await syncOfficeSkillItems(organizationId, profileId, skillProfile.skills);
  const awards = await listOfficeSkillAwards(organizationId, profileId);
  const awardBySkill = new Map(awards.map((award) => [award.skillId, award]));
  const standings = new Map(entries.map((entry) => [entry.skill.id, skillStandingOf(entry)]));
  const expiringIds = entries
    .filter((entry) => standings.get(entry.skill.id)!.status === 'EXPIRING')
    .map((entry) => entry.skill.id);
  const refreshScenarios = await listScenariosForSkills(organizationId, expiringIds);
  const skillNameById = new Map(skillProfile.skills.map((entry) => [entry.skill.id, entry.skill.name]));

  return {
    hasSkillProfile: true,
    jobRole: skillProfile.jobRole ? { id: skillProfile.jobRole.id, name: skillProfile.jobRole.name } : null,
    roles: skillProfile.rolePaths.slice(0, ROLE_LIMIT).map((role) => ({
      id: role.id,
      name: role.name,
      isCurrent: role.isCurrent,
      readiness: role.readiness,
      total: role.skillIds.length,
      proven: role.provenSkillIds.length,
      missing: role.missingSkillIds.length
    })),
    skills: entries.map((entry) => {
      const { status, validUntil } = standings.get(entry.skill.id)!;
      const evidence = entry.source ? entry.bySource[entry.source] : undefined;
      const award = awardBySkill.get(entry.skill.id);

      return {
        skillId: entry.skill.id,
        name: entry.skill.name,
        category: entry.skill.categoryName ?? '',
        icon: entry.skill.icon,
        inRole: entry.inRole,
        isCore: entry.isCore,
        level: entry.level,
        targetLevel: entry.targetLevel,
        source: entry.source,
        verifiedLevel: officeVerifiedSkillLevel(entry.bySource),
        status,
        isProven: isSkillProven(status),
        evidenceAt: evidence?.lastAt ?? null,
        validUntil,
        itemKey: officeSkillItemFor(entry.skill.icon),
        earnedItem: award ? { key: award.itemKey, earnedAt: award.createdAt } : null,
        next:
          (entry.gap ?? 0) > 0 || status === 'EXPIRING'
            ? nextActionFor(entry.skill.id, skillProfile.recommendations, refreshScenarios)
            : null
      };
    }),
    items: awards.map((award) => ({
      key: award.itemKey,
      skillId: award.skillId,
      skillName: skillNameById.get(award.skillId) ?? '',
      level: award.level,
      earnedAt: award.createdAt
    })),
    newItemKeys,
    certificates: certificates.slice(0, CERTIFICATE_LIMIT),
    certificateCount: certificates.length
  };
}
