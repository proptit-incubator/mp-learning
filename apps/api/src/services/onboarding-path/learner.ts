import {
  getOnboardingPath,
  insertSelfOnboardingPathMember,
  listEmployeeOnboardingPaths,
  listOnboardingPathItems,
  listOnboardingPathStages,
  listOpenOnboardingPaths,
  removeSelfOnboardingPathMember
} from '@cio/db/queries/onboarding-path';
import { findEmployeeByProfile } from '@cio/db/queries/course/enrollment';
import { getSkillEmployeeByProfile } from '@cio/db/queries/skills';
import type { TOnboardingPathStage } from '@cio/db/types';
import {
  isOnboardingOverdue,
  nextOnboardingItem,
  onboardingPathProgress,
  onboardingStageStatus
} from '@cio/utils/functions/onboarding-path';

import { AppError, ErrorCodes } from '@api/utils/errors';
import { enrollOnboardingPathMembers } from './enrollment';
import { onboardingPathNotFound } from './paths';
import {
  isLiveOnboardingItem,
  loadOnboardingStandings,
  type OnboardingItemStandingDetail,
  type OnboardingPathItemRow,
  type OnboardingPathLearner
} from './progress';

type EmployeePathRow = Awaited<ReturnType<typeof listEmployeeOnboardingPaths>>[number];

function toLearnerItem(item: OnboardingPathItemRow, standing: OnboardingItemStandingDetail) {
  const course =
    item.kind === 'COURSE'
      ? {
          id: item.courseId!,
          title: item.courseTitle ?? '',
          image: item.courseImage,
          state: standing.enrollmentState,
          progressPercent: standing.progressPercent
        }
      : null;
  const skill =
    item.kind === 'SKILL'
      ? {
          id: item.skillId!,
          name: item.skillName ?? '',
          icon: item.skillIcon ?? '',
          categoryName: item.skillCategoryName,
          targetLevel: item.targetLevel ?? 1,
          level: standing.level,
          status: standing.skillStatus
        }
      : null;

  return {
    id: item.id,
    kind: item.kind as 'COURSE' | 'SKILL',
    isRequired: item.isRequired,
    isDone: standing.isDone,
    isStarted: standing.isStarted,
    course,
    skill
  };
}

/** Stages that hold at least one live item, each with its items, status and required-item progress. */
function buildLearnerStages(
  stages: TOnboardingPathStage[],
  items: OnboardingPathItemRow[],
  standingOf: (item: OnboardingPathItemRow) => OnboardingItemStandingDetail
) {
  return stages
    .map((stage) => {
      const stageItems = items
        .filter((item) => item.stageId === stage.id)
        .map((item) => toLearnerItem(item, standingOf(item)));

      return {
        id: stage.id,
        kind: stage.kind,
        title: stage.title,
        description: stage.description,
        status: onboardingStageStatus(stageItems),
        progress: onboardingPathProgress(stageItems),
        items: stageItems
      };
    })
    .filter((stage) => stage.items.length > 0);
}

async function loadLearnerPaths(orgId: string, learner: OnboardingPathLearner, paths: EmployeePathRow[]) {
  const pathIds = paths.map((path) => path.id);
  const [stages, pathItems] = await Promise.all([listOnboardingPathStages(pathIds), listOnboardingPathItems(pathIds)]);
  const items = pathItems.filter(isLiveOnboardingItem);
  const standingOf = await loadOnboardingStandings(orgId, items, [learner]);

  return paths.map((path) => {
    const learnerStages = buildLearnerStages(
      stages.filter((stage) => stage.pathId === path.id),
      items.filter((item) => item.pathId === path.id),
      (item) => standingOf(learner, item)
    );
    const progress = onboardingPathProgress(learnerStages.flatMap((stage) => stage.items));
    const isOverdue = isOnboardingOverdue(path.dueDate, progress.isReady);

    return {
      id: path.id,
      title: path.title,
      description: path.description,
      jobRoleName: path.jobRoleName,
      kind: path.kind,
      source: path.source,
      targetDays: path.targetDays,
      dueDate: path.dueDate,
      assignedAt: path.assignedAt,
      progress,
      isOverdue,
      stages: learnerStages
    };
  });
}

async function findLearner(orgId: string, profileId: string): Promise<OnboardingPathLearner | null> {
  const employee = await getSkillEmployeeByProfile(orgId, profileId);
  if (!employee) return null;

  return { employeeId: employee.employeeId, profileId };
}

/** Active paths the signed-in person is on, with overall progress and how many stages are done. */
export async function listMyOnboardingPaths(orgId: string, profileId: string) {
  const learner = await findLearner(orgId, profileId);
  if (!learner) return [];

  const paths = await listEmployeeOnboardingPaths(orgId, learner.employeeId);
  const learnerPaths = await loadLearnerPaths(orgId, learner, paths);

  return learnerPaths.map(({ stages, ...path }) => {
    const stagesDone = stages.filter((stage) => stage.status === 'DONE').length;
    const currentStage = stages.find((stage) => stage.status !== 'DONE');

    return {
      ...path,
      stageCount: stages.length,
      stagesDone,
      currentStage: currentStage ? { kind: currentStage.kind, title: currentStage.title } : null
    };
  });
}

/**
 * One active path of the signed-in person with every stage and item and where they stand, plus the next required
 * item to work on. Throws 404 when they are not on it or it is not active.
 */
export async function getMyOnboardingPath(orgId: string, profileId: string, pathId: string) {
  const learner = await findLearner(orgId, profileId);
  if (!learner) onboardingPathNotFound();

  const paths = await listEmployeeOnboardingPaths(orgId, learner.employeeId, pathId);
  if (!paths.length) onboardingPathNotFound();

  const [path] = await loadLearnerPaths(orgId, learner, paths);
  const nextItem = nextOnboardingItem(path.stages);

  return { ...path, nextItemId: nextItem?.id ?? null };
}

/**
 * Open active paths the signed-in employee is not on yet. Paths that prepare for the job role they hold or aim for
 * come first and are marked recommended.
 */
export async function exploreOnboardingPaths(orgId: string, profileId: string) {
  const employee = await getSkillEmployeeByProfile(orgId, profileId);
  if (!employee) return [];

  const paths = await listOpenOnboardingPaths(orgId, employee.employeeId);
  const explored = paths.map((path) => ({
    ...path,
    isRecommended: Boolean(path.jobRoleId && path.jobRoleId === employee.jobRoleId)
  }));

  return explored.sort((left, right) => Number(right.isRecommended) - Number(left.isRecommended));
}

/**
 * Puts the signed-in active employee on an open active path and enrolls them in its courses as self enrollments.
 * Joining a path they are already on changes nothing. Throws 404 when the path is not open to them.
 */
export async function joinOnboardingPath(orgId: string, profileId: string, pathId: string) {
  const [employee, path] = await Promise.all([
    findEmployeeByProfile(orgId, profileId),
    getOnboardingPath(orgId, pathId)
  ]);
  if (!employee || employee.status !== 'ACTIVE') {
    throw new AppError('Only active employees can join a path', ErrorCodes.FORBIDDEN, 403);
  }
  if (!path || path.status !== 'ACTIVE' || !path.isOpen) onboardingPathNotFound();

  const joined = await insertSelfOnboardingPathMember(pathId, employee.id);
  if (joined) await enrollOnboardingPathMembers(orgId, profileId, pathId, [employee.id]);

  return getMyOnboardingPath(orgId, profileId, pathId);
}

/** Takes the signed-in employee off a path they joined themselves; their enrollments and progress stay. */
export async function leaveOnboardingPath(orgId: string, profileId: string, pathId: string) {
  const employee = await findEmployeeByProfile(orgId, profileId);
  if (!employee) onboardingPathNotFound();

  const left = await removeSelfOnboardingPathMember(pathId, employee.id);
  if (!left) {
    throw new AppError('Assigned paths cannot be left', ErrorCodes.ONBOARDING_PATH_ASSIGNED, 403);
  }

  return { id: pathId };
}
