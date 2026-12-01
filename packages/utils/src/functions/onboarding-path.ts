export type OnboardingStageStatus = 'DONE' | 'IN_PROGRESS' | 'NOT_STARTED';

export interface OnboardingItemStanding {
  isRequired: boolean;
  isDone: boolean;
  isStarted: boolean;
}

export interface OnboardingPathProgress {
  requiredCount: number;
  doneCount: number;
  percent: number;
  isReady: boolean;
}

/**
 * Required items done out of required items. A path is ready once it has required items and every one is done;
 * optional items never count.
 */
export function onboardingPathProgress(items: OnboardingItemStanding[]): OnboardingPathProgress {
  const required = items.filter((item) => item.isRequired);
  const doneCount = required.filter((item) => item.isDone).length;
  const percent = required.length ? Math.round((doneCount / required.length) * 100) : 0;

  return {
    requiredCount: required.length,
    doneCount,
    percent,
    isReady: required.length > 0 && doneCount === required.length
  };
}

/**
 * DONE when every required item is done (every item, for a stage with only optional ones), IN_PROGRESS once any
 * item is started or done, NOT_STARTED otherwise. An empty stage is DONE.
 */
export function onboardingStageStatus(items: OnboardingItemStanding[]): OnboardingStageStatus {
  const required = items.filter((item) => item.isRequired);
  const judged = required.length ? required : items;
  if (judged.every((item) => item.isDone)) return 'DONE';
  if (items.some((item) => item.isDone || item.isStarted)) return 'IN_PROGRESS';

  return 'NOT_STARTED';
}

/** The first required item not yet done, walking stages and items in order; null when none is left. */
export function nextOnboardingItem<TItem extends OnboardingItemStanding>(stages: { items: TItem[] }[]): TItem | null {
  for (const stage of stages) {
    const next = stage.items.find((item) => item.isRequired && !item.isDone);
    if (next) return next;
  }

  return null;
}

/** Whether a due day (`YYYY-MM-DD`) has passed for someone not yet ready. */
export function isOnboardingOverdue(dueDate: string | null, isReady: boolean, now: Date = new Date()): boolean {
  if (!dueDate || isReady) return false;

  return dueDate < now.toISOString().slice(0, 10);
}
