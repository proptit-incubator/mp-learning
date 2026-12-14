import { UNGROUPED_SECTION_KEY } from './course-content';
import { ContentType } from '../constants/content';

/** A certificate requires every lesson and exercise in the course to be complete. */
export const REQUIRED_COURSE_COMPLETION_PERCENT = 100;

export const COURSE_PROGRESSION_MODES = ['free', 'sequential', 'section'] as const;

export type CourseProgressionMode = (typeof COURSE_PROGRESSION_MODES)[number];

export type ProgressionLockReason = 'teacher_locked' | 'progression_blocked' | 'section_gate';

export function isCourseProgressionMode(value: unknown): value is CourseProgressionMode {
  return COURSE_PROGRESSION_MODES.some((mode) => mode === value);
}

/** Reads a stored progression mode; anything unrecognised reads as `'free'`. */
export function normalizeCourseProgressionMode(value: unknown): CourseProgressionMode {
  return isCourseProgressionMode(value) ? value : 'free';
}

export const SECTION_GATE_DEFAULT_PASS_THRESHOLD = 70;

/** Completion rules a newly created exercise starts with under the given course progression mode. */
export function getDefaultExerciseCompletionRules(
  progressionMode: CourseProgressionMode
): { completionPolicy: 'passed'; passThreshold: number } | null {
  if (progressionMode !== 'section') return null;

  return { completionPolicy: 'passed', passThreshold: SECTION_GATE_DEFAULT_PASS_THRESHOLD };
}

type NavigableCourseContent<T extends { order?: number | null }> = {
  grouped: boolean;
  sections: Array<{ id?: string; order?: number | null; items: T[] }>;
  items: T[];
};

/**
 * Flattens sectioned or flat course content into a single ordered array of items based on section and item orders.
 */
export function flattenNavigableItems<T extends { order?: number | null }>(content: NavigableCourseContent<T>): T[] {
  if (content.grouped) {
    const rootEntries = content.sections.flatMap((section, sectionIndex) => {
      const sortedItems = [...section.items].sort((left, right) => (left.order ?? 0) - (right.order ?? 0));
      if (section.id === UNGROUPED_SECTION_KEY) {
        return sortedItems.map((item) => ({ order: item.order ?? 0, items: [item] }));
      }

      return [{ order: section.order ?? sectionIndex + 1, items: sortedItems }];
    });
    rootEntries.push(...content.items.map((item) => ({ order: item.order ?? 0, items: [item] })));
    rootEntries.sort((left, right) => left.order - right.order);
    return rootEntries.flatMap((entry) => entry.items);
  }

  return [...content.items].sort((left, right) => (left.order ?? 0) - (right.order ?? 0));
}

/**
 * Maps each item to the section it gates with in `'section'` mode. Items outside a real section form a section of
 * their own, mirroring how `flattenNavigableItems` treats them as top-level entries.
 */
export function getProgressionSectionKeys<T extends { id: string; order?: number | null }>(
  content: NavigableCourseContent<T>
): Map<string, string> {
  const sectionKeyById = new Map<string, string>();
  if (!content.grouped) return sectionKeyById;

  content.sections.forEach((section, sectionIndex) => {
    if (section.id === UNGROUPED_SECTION_KEY) return;

    const sectionKey = `section:${section.id ?? sectionIndex}`;
    for (const item of section.items) {
      sectionKeyById.set(item.id, sectionKey);
    }
  });

  return sectionKeyById;
}

/**
 * Evaluates whether a lesson with a given completion policy blocks sequential progression.
 */
function lessonBlocksProgression(policy?: string | null): boolean {
  return policy !== 'none';
}

/**
 * Evaluates whether an exercise blocks sequential progression (always true).
 */
function exerciseBlocksProgression(): boolean {
  return true;
}

/**
 * Determines whether a course content item blocks sequential progression.
 */
function itemBlocksProgression(type?: ContentType, completionPolicy?: string | null): boolean {
  if (type === ContentType.Lesson) {
    return lessonBlocksProgression(completionPolicy ?? 'manual');
  }

  if (type === ContentType.Exercise) {
    return exerciseBlocksProgression();
  }

  return false;
}

/**
 * Whether an incomplete item keeps every later section locked in `'section'` mode: exercises and AI practice lessons.
 */
function itemGatesNextSection(type?: ContentType, completionPolicy?: string | null): boolean {
  if (type === ContentType.Exercise) return true;

  return type === ContentType.Lesson && completionPolicy === 'practice_pass';
}

type CourseProgressionItem = {
  id: string;
  type?: ContentType;
  order?: number | null;
  completionPolicy?: string | null;
  isUnlocked?: boolean | null;
  isComplete?: boolean | null;
  accessible?: boolean;
  lockReason?: ProgressionLockReason | null;
};

type ComputeProgressionAccessParams<T extends CourseProgressionItem> = {
  navigableItems: T[];
  progressionMode: CourseProgressionMode;
  isComplete?: (item: T) => boolean;
  getCompletionPolicy?: (item: T) => string | null | undefined;
  getIsUnlocked?: (item: T) => boolean;
  sectionKeyById?: Map<string, string>;
};

type AccessMap = Map<string, { accessible: boolean; lockReason: ProgressionLockReason | null }>;

function resolveLockReason(params: {
  progressionMode: CourseProgressionMode;
  teacherLocked: boolean;
  priorBlockingComplete: boolean;
  priorSectionsGateComplete: boolean;
}): ProgressionLockReason | null {
  if (params.teacherLocked) return 'teacher_locked';
  if (params.progressionMode === 'sequential' && !params.priorBlockingComplete) return 'progression_blocked';
  if (params.progressionMode === 'section' && !params.priorSectionsGateComplete) return 'section_gate';

  return null;
}

/**
 * Computes progression access (accessible flag and lockReason) across an ordered array of navigable items.
 * `'section'` mode needs `sectionKeyById` (see `getProgressionSectionKeys`); unmapped items count as their own section.
 */
export function computeProgressionAccess<T extends CourseProgressionItem>(
  params: ComputeProgressionAccessParams<T>
): AccessMap {
  const { navigableItems, progressionMode, isComplete, getCompletionPolicy, getIsUnlocked, sectionKeyById } = params;
  const accessById: AccessMap = new Map();
  let priorBlockingComplete = true;
  let priorSectionsGateComplete = true;
  let currentSectionKey: string | null = null;
  let currentSectionGateComplete = true;

  for (const item of navigableItems) {
    const sectionKey = sectionKeyById?.get(item.id) ?? `item:${item.id}`;
    if (sectionKey !== currentSectionKey) {
      priorSectionsGateComplete &&= currentSectionGateComplete;
      currentSectionKey = sectionKey;
      currentSectionGateComplete = true;
    }

    const isUnlocked = getIsUnlocked ? getIsUnlocked(item) : (item.isUnlocked ?? true);
    const lockReason = resolveLockReason({
      progressionMode,
      teacherLocked: !isUnlocked,
      priorBlockingComplete,
      priorSectionsGateComplete
    });

    accessById.set(item.id, { accessible: lockReason === null, lockReason });

    if (!isUnlocked) continue;

    const itemComplete = isComplete ? isComplete(item) : Boolean(item.isComplete);
    if (itemComplete) continue;

    const policy = getCompletionPolicy ? getCompletionPolicy(item) : item.completionPolicy;

    if (itemBlocksProgression(item.type, policy)) {
      priorBlockingComplete = false;
    }

    if (itemGatesNextSection(item.type, policy)) {
      currentSectionGateComplete = false;
    }
  }

  return accessById;
}

/**
 * Annotates a content item with its computed access and lock reason.
 */
export function annotateContentItem<T extends CourseProgressionItem>(item: T, accessById: AccessMap): T {
  const access = accessById.get(item.id);
  if (!access) return item;

  return {
    ...item,
    accessible: access.accessible,
    lockReason: access.lockReason
  };
}
