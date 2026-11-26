import { ContentType } from '@cio/utils/constants/content';
import { flattenNavigableItems } from '@cio/utils/functions/course-progression';
import { getLiveSessionPhase, getReleasedRecordingUrl } from '@cio/utils/functions/live-session';
import type { CourseContent, CourseContentItem } from './types';

function hasLearningContent(item: CourseContentItem, now: number): boolean {
  if (item.isUnlocked === false) return false;

  if (item.type === ContentType.Exercise) return (item.questionCount ?? 0) > 0;

  if (item.type !== ContentType.Lesson) return false;

  const sessionJoinable = Boolean(item.callUrl?.trim()) && getLiveSessionPhase(item, now) !== 'ended';
  return (
    item.hasNoteContent === true ||
    item.hasSlideContent === true ||
    (item.videosCount ?? 0) > 0 ||
    (item.documentsCount ?? 0) > 0 ||
    Boolean(getReleasedRecordingUrl(item, now)) ||
    sessionJoinable
  );
}

export function getCoursePublicationChecklist(
  title: string | null | undefined,
  summary: string | null | undefined,
  content: CourseContent | null | undefined,
  now: number
) {
  const shownContentCount = content
    ? flattenNavigableItems(content).filter((item) => hasLearningContent(item, now)).length
    : null;

  return {
    titlePresent: Boolean(title?.trim()),
    summaryPresent: Boolean(summary?.trim()),
    shownContentCount
  };
}
