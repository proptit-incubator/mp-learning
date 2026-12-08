import type { TOnboardingPathStructure } from '@cio/utils/validation/onboarding-path';

import { getStudentCourseContinuePath } from '$features/course/utils/student-course-navigation';
import type {
  MyOnboardingPathItem,
  OnboardingItemDraft,
  OnboardingPathStage,
  OnboardingPathStatus,
  OnboardingStageDraft,
  OnboardingStageStatus
} from './types';

type BadgeVariant = 'default' | 'secondary' | 'success' | 'warning' | 'outline';

export const PATH_STATUS_VARIANT: Record<OnboardingPathStatus, BadgeVariant> = {
  DRAFT: 'secondary',
  ACTIVE: 'success',
  ARCHIVED: 'outline'
};

export const STAGE_STATUS_VARIANT: Record<OnboardingStageStatus, BadgeVariant> = {
  DONE: 'success',
  IN_PROGRESS: 'warning',
  NOT_STARTED: 'outline'
};

/** Translation key of the label a stage shows when its title is empty. */
export function stageKindKey(kind: string): string {
  return `onboarding_paths.stage_kinds.${kind}`;
}

/** Where a learner's path item leads: the course to continue, or the skill opened on My skills. */
export function learnerItemHref(item: MyOnboardingPathItem): string | null {
  if (item.course) return item.course.state ? getStudentCourseContinuePath(item.course.id) : null;
  if (item.skill) return `/lms/skills?skill=${item.skill.id}`;

  return null;
}

/** Translation key of the badge a learner earns by finishing every required item: ready for work, or path complete. */
export function readyLabelKey(kind: string): string {
  return kind === 'DEVELOPMENT' ? 'onboarding_paths.progress.completed' : 'onboarding_paths.progress.ready';
}

/** The stage's own title, or the translated label of its kind for default stages. */
export function stageDisplayTitle(stage: { kind: string; title: string }, translate: (key: string) => string): string {
  return stage.title.trim() || translate(stageKindKey(stage.kind));
}

/** `YYYY-MM-DD` as `DD/MM/YYYY`. */
export function formatDueDay(dueDay: string): string {
  const [year, month, day] = dueDay.split('-');

  return `${day}/${month}/${year}`;
}

export function toStageDrafts(stages: OnboardingPathStage[]): OnboardingStageDraft[] {
  return stages.map((stage) => ({
    key: stage.id,
    id: stage.id,
    kind: stage.kind as OnboardingStageDraft['kind'],
    title: stage.title,
    description: stage.description,
    items: stage.items.map((item): OnboardingItemDraft => {
      if (item.course) {
        return {
          key: item.id,
          id: item.id,
          kind: 'COURSE',
          courseId: item.course.id,
          title: item.course.title,
          image: item.course.image,
          isAvailable: item.isAvailable,
          isRequired: item.isRequired
        };
      }

      return {
        key: item.id,
        id: item.id,
        kind: 'SKILL',
        skillId: item.skill?.id ?? '',
        name: item.skill?.name ?? '',
        icon: item.skill?.icon ?? '',
        targetLevel: item.targetLevel ?? 1,
        isAvailable: item.isAvailable,
        isRequired: item.isRequired
      };
    })
  }));
}

export function toStructurePayload(stages: OnboardingStageDraft[]): TOnboardingPathStructure {
  return {
    stages: stages.map((stage) => ({
      id: stage.id,
      kind: stage.kind,
      title: stage.title.trim(),
      description: stage.description.trim(),
      items: stage.items.map((item) =>
        item.kind === 'COURSE'
          ? { id: item.id, kind: 'COURSE' as const, courseId: item.courseId, isRequired: item.isRequired }
          : {
              id: item.id,
              kind: 'SKILL' as const,
              skillId: item.skillId,
              targetLevel: item.targetLevel,
              isRequired: item.isRequired
            }
      )
    }))
  };
}

/** A copy of `list` with the entry at `index` moved by `offset`; unchanged when that leaves the list. */
export function moveEntry<TEntry>(list: TEntry[], index: number, offset: number): TEntry[] {
  const target = index + offset;
  if (target < 0 || target >= list.length) return list;

  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];

  return next;
}
