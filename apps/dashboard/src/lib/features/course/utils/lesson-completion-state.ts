import { ContentType } from '@cio/utils/constants/content';
import { t } from '$lib/utils/functions/translations';

export type LessonCompletionState = {
  isLessonComplete: boolean;
  isLessonLocked: boolean;
  isVideoWatchLesson: boolean;
  isPracticeLesson: boolean;
  canMarkComplete: boolean;
};

type CompletionContentItem = {
  id: string;
  type: string;
  isComplete?: boolean;
  completionPolicy?: string | null;
};

type LoadedLessonPolicy = { id?: string | null; completionPolicy?: string | null };

function resolveCompletionPolicy(
  lessonId: string | null | undefined,
  loadedLesson: LoadedLessonPolicy | null | undefined,
  contentCompletionPolicy: string | null | undefined
): string | null {
  if (!lessonId) {
    return null;
  }

  if (loadedLesson?.id === lessonId) {
    return loadedLesson.completionPolicy ?? null;
  }

  return contentCompletionPolicy ?? null;
}

export function getLessonCompletionState(input: {
  contentItem: CompletionContentItem | null | undefined;
  isLearnerView: boolean;
  lockReason: string | null | undefined;
  loadedLesson?: LoadedLessonPolicy | null;
}): LessonCompletionState {
  const isLesson = input.contentItem?.type === ContentType.Lesson;
  const isLessonLocked = input.isLearnerView && input.lockReason != null;
  const completionPolicy = resolveCompletionPolicy(
    input.contentItem?.id,
    input.loadedLesson,
    input.contentItem?.completionPolicy
  );
  const isVideoWatchLesson = completionPolicy === 'video_watch';
  const isPracticeLesson = completionPolicy === 'practice_pass';

  const isLessonComplete = input.contentItem?.isComplete ?? false;

  return {
    isLessonComplete,
    isLessonLocked,
    isVideoWatchLesson,
    isPracticeLesson,
    canMarkComplete: Boolean(
      isLesson && !isLessonLocked && !isVideoWatchLesson && !isPracticeLesson && !isLessonComplete
    )
  };
}

type WatchProgressSnapshot = {
  isComplete?: boolean | null;
  watchedPercent?: number | null;
  watchedSeconds?: number | null;
  durationSeconds?: number | null;
};

/** Share of the required video the learner has watched, 0–100. */
export function getLessonWatchedPercent(progress: WatchProgressSnapshot | null | undefined): number {
  if (progress?.isComplete) return 100;

  if (typeof progress?.watchedPercent === 'number') {
    return progress.watchedPercent;
  }

  const durationSeconds = progress?.durationSeconds;
  if (durationSeconds && durationSeconds > 0) {
    return Math.min(100, ((progress?.watchedSeconds ?? 0) / durationSeconds) * 100);
  }

  return 0;
}

export function getMarkCompleteLabel(): string {
  return `${t.get('course.navItem.lessons.mark_as')} ${t.get('course.navItem.lessons.complete')}`;
}
