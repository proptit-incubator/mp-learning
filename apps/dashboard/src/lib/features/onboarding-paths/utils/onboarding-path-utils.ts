import type { TOnboardingPathStructure } from '@cio/utils/validation/onboarding-path';

import { getStudentCourseContinuePath } from '$features/course/utils/student-course-navigation';
import type {
  MyOnboardingPathItem,
  OnboardingItemDraft,
  OnboardingPathStage,
  OnboardingPathStageKind,
  OnboardingPathStatus,
  OnboardingStageDraft,
  OnboardingStageStatus
} from './types';

type BadgeVariant = 'default' | 'secondary' | 'success' | 'warning' | 'outline';

export const PATH_STATUS_VARIANT: Record<OnboardingPathStatus, BadgeVariant> = {
  DRAFT: 'warning',
  ACTIVE: 'success',
  ARCHIVED: 'outline'
};

export const STAGE_STATUS_VARIANT: Record<OnboardingStageStatus, BadgeVariant> = {
  DONE: 'success',
  IN_PROGRESS: 'warning',
  NOT_STARTED: 'outline'
};

/** Classes that color a status the same way wherever a path's publishing state shows. */
export const PATH_STATUS_TONE: Record<OnboardingPathStatus, { dot: string; soft: string; ring: string }> = {
  DRAFT: {
    dot: 'bg-amber-500',
    soft: 'ui:bg-warning-soft ui:text-warning-foreground',
    ring: 'border-amber-400/70 ring-amber-400/30'
  },
  ACTIVE: {
    dot: 'bg-emerald-500',
    soft: 'ui:bg-success-soft ui:text-success-foreground',
    ring: 'border-emerald-500/70 ring-emerald-500/30'
  },
  ARCHIVED: {
    dot: 'bg-slate-400',
    soft: 'ui:bg-muted ui:text-muted-foreground',
    ring: 'border-slate-400/70 ring-slate-400/30'
  }
};

/** Classes that tell stage kinds apart at a glance: the number bubble, the kind picker and the card's edge. */
export const STAGE_KIND_TONE: Record<
  OnboardingPathStageKind,
  { bubble: string; trigger: string; edge: string; dot: string }
> = {
  CULTURE: {
    bubble: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
    trigger:
      'border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-500/40 dark:bg-violet-500/10 dark:text-violet-200',
    edge: 'border-l-violet-500',
    dot: 'bg-violet-500'
  },
  INDUSTRY: {
    bubble: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    trigger: 'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-200',
    edge: 'border-l-sky-500',
    dot: 'bg-sky-500'
  },
  PROJECT: {
    bubble: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    trigger:
      'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200',
    edge: 'border-l-amber-500',
    dot: 'bg-amber-500'
  },
  STEP: {
    bubble: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    trigger:
      'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200',
    edge: 'border-l-emerald-500',
    dot: 'bg-emerald-500'
  }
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
