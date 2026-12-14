import {
  deleteOnboardingPath,
  getOnboardingPath,
  insertOnboardingPath,
  listOnboardingPathItems,
  listOnboardingPaths,
  listOnboardingPathStages,
  listOrganizationCoursesByIds,
  replaceOnboardingPathStructure,
  updateOnboardingPath,
  type OnboardingPathStageValues
} from '@cio/db/queries/onboarding-path';
import { getJobRole } from '@cio/db/queries/skills';
import {
  ONBOARDING_PATH_DEFAULT_STAGE_KINDS,
  type TOnboardingPathCreate,
  type TOnboardingPathStructure,
  type TOnboardingPathUpdate
} from '@cio/utils/validation/onboarding-path';

import { requireActiveSkills } from '@api/services/skills/library';
import { AppError, ErrorCodes } from '@api/utils/errors';
import { assertOnboardingPathManager, resolveOnboardingPathPermissions } from './access';
import { enrollOnboardingPathMembers } from './enrollment';
import { notifyPathAssigned } from './notify';
import { isLiveOnboardingItem, type OnboardingPathItemRow } from './progress';

export function onboardingPathNotFound(): never {
  throw new AppError('Onboarding path not found', ErrorCodes.ONBOARDING_PATH_NOT_FOUND, 404);
}

/** Throws 404 unless the path belongs to `orgId`; returns it otherwise. */
export async function requireOnboardingPath(orgId: string, pathId: string) {
  const path = await getOnboardingPath(orgId, pathId);
  if (!path) onboardingPathNotFound();

  return path;
}

async function requireJobRole(orgId: string, jobRoleId: string | null | undefined) {
  if (!jobRoleId) return;

  const role = await getJobRole(orgId, jobRoleId);
  if (!role) throw new AppError('Job role not found', ErrorCodes.JOB_ROLE_NOT_FOUND, 400, 'jobRoleId');
}

async function requirePathCourses(orgId: string, courseIds: string[]) {
  const courses = await listOrganizationCoursesByIds(orgId, courseIds);
  const usable = courses.filter((course) => course.status === 'ACTIVE' && !course.isTemplate);
  if (usable.length !== courseIds.length) {
    throw new AppError('Course unavailable', ErrorCodes.VALIDATION_ERROR, 400, 'courseIds');
  }
}

function toManagedItem(item: OnboardingPathItemRow) {
  const course =
    item.kind === 'COURSE'
      ? {
          id: item.courseId!,
          title: item.courseTitle ?? '',
          image: item.courseImage,
          isPublished: Boolean(item.courseIsPublished)
        }
      : null;
  const skill =
    item.kind === 'SKILL'
      ? {
          id: item.skillId!,
          name: item.skillName ?? '',
          icon: item.skillIcon ?? '',
          categoryName: item.skillCategoryName,
          levelDescriptors: (item.skillLevelDescriptors ?? []) as string[]
        }
      : null;

  return {
    id: item.id,
    kind: item.kind as 'COURSE' | 'SKILL',
    isRequired: item.isRequired,
    targetLevel: item.targetLevel,
    isAvailable: isLiveOnboardingItem(item),
    course,
    skill
  };
}

export async function listOrganizationOnboardingPaths(orgId: string, actorId: string) {
  await resolveOnboardingPathPermissions(orgId, actorId);

  return listOnboardingPaths(orgId);
}

/** A path with its stages and items as builders see them, and what the actor may do with it. */
export async function getOnboardingPathDetail(orgId: string, actorId: string, pathId: string) {
  const permissions = await resolveOnboardingPathPermissions(orgId, actorId);
  const path = await requireOnboardingPath(orgId, pathId);
  const [stages, items] = await Promise.all([listOnboardingPathStages([pathId]), listOnboardingPathItems([pathId])]);

  return {
    ...path,
    permissions,
    stages: stages.map((stage) => ({
      id: stage.id,
      kind: stage.kind,
      title: stage.title,
      description: stage.description,
      items: items.filter((item) => item.stageId === stage.id).map(toManagedItem)
    }))
  };
}

/** Creates a path with its kind's default stages: culture, industry and project for onboarding, one step otherwise. */
export async function createOnboardingPath(orgId: string, actorId: string, data: TOnboardingPathCreate) {
  await assertOnboardingPathManager(orgId, actorId);
  await requireJobRole(orgId, data.jobRoleId);

  const path = await insertOnboardingPath(orgId, actorId, data, ONBOARDING_PATH_DEFAULT_STAGE_KINDS[data.kind]);
  if (!path) onboardingPathNotFound();

  return path;
}

/** Updates a path's details; activating it enrolls its members in its courses. */
export async function updateOrganizationOnboardingPath(
  orgId: string,
  actorId: string,
  pathId: string,
  data: TOnboardingPathUpdate
) {
  await assertOnboardingPathManager(orgId, actorId);
  const previous = await requireOnboardingPath(orgId, pathId);
  await requireJobRole(orgId, data.jobRoleId);

  const path = await updateOnboardingPath(orgId, pathId, data);
  if (!path) onboardingPathNotFound();

  if (previous.status !== 'ACTIVE' && path.status === 'ACTIVE') {
    await enrollOnboardingPathMembers(orgId, actorId, pathId);
    await notifyPathAssigned(orgId, actorId, pathId);
  }

  return path;
}

export async function deleteOrganizationOnboardingPath(orgId: string, actorId: string, pathId: string) {
  await assertOnboardingPathManager(orgId, actorId);
  if (!(await deleteOnboardingPath(orgId, pathId))) onboardingPathNotFound();

  return { id: pathId };
}

/**
 * Replaces a path's stages and items after checking every course and skill belongs to the organization and is
 * usable, then enrolls members of an active path in any course they lack. Returns the saved path.
 */
export async function saveOnboardingPathStructure(
  orgId: string,
  actorId: string,
  pathId: string,
  data: TOnboardingPathStructure
) {
  await assertOnboardingPathManager(orgId, actorId);
  const path = await requireOnboardingPath(orgId, pathId);

  const items = data.stages.flatMap((stage) => stage.items);
  const courseIds = items.flatMap((item) => (item.kind === 'COURSE' ? [item.courseId] : []));
  const skillIds = items.flatMap((item) => (item.kind === 'SKILL' ? [item.skillId] : []));
  await requirePathCourses(orgId, courseIds);
  await requireActiveSkills(orgId, skillIds, 'skillIds');

  const stages: OnboardingPathStageValues[] = data.stages.map((stage) => ({
    id: stage.id,
    kind: stage.kind,
    title: stage.title,
    description: stage.description,
    items: stage.items.map((item) => ({
      id: item.id,
      kind: item.kind,
      courseId: item.kind === 'COURSE' ? item.courseId : null,
      skillId: item.kind === 'SKILL' ? item.skillId : null,
      targetLevel: item.kind === 'SKILL' ? item.targetLevel : null,
      isRequired: item.isRequired
    }))
  }));
  await replaceOnboardingPathStructure(pathId, stages);

  if (path.status === 'ACTIVE') await enrollOnboardingPathMembers(orgId, actorId, pathId);

  return getOnboardingPathDetail(orgId, actorId, pathId);
}
