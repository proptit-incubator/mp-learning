import { lessonApi } from '$features/course/api';
import { isHtmlValueEmpty } from '$lib/utils/functions/toHtml';
import { t } from '$lib/utils/functions/translations';
import type { LessonVideo } from '../video/video-card-utils';

/** Whether the lesson has a video the tutor can read a transcript of: an upload or a YouTube embed. */
export function hasTranscribableLessonVideo(videos: LessonVideo[] | null | undefined): boolean {
  return (videos ?? []).some((video) => {
    const assetId = (video as LessonVideo & { assetId?: string }).assetId;

    return (video.type === 'upload' || video.type === 'youtube') && Boolean(assetId);
  });
}

export function hasLessonNoteContentForLesson(lessonId: string): boolean {
  const rawNote = lessonApi.lesson?.note;
  const hasLegacyNote = typeof rawNote === 'string' && rawNote.trim().length > 0;

  if (hasLegacyNote) {
    return true;
  }

  const translations = Object.values(lessonApi.translations[lessonId] || {});

  return translations.some((content) => typeof content === 'string' && !isHtmlValueEmpty(content));
}

export function buildLessonSummarizePrompt(lessonId: string): string {
  const videos = lessonApi.lesson?.videos ?? [];
  const hasVideo = hasTranscribableLessonVideo(videos);
  const hasLessonNotes = hasLessonNoteContentForLesson(lessonId);

  if (!hasVideo) {
    return t.get('course.navItem.lessons.materials.summarize_lesson_prompt.lesson_only');
  }

  if (hasLessonNotes) {
    return t.get('course.navItem.lessons.materials.summarize_lesson_prompt.transcript_and_notes');
  }

  return t.get('course.navItem.lessons.materials.summarize_lesson_prompt.transcript_only');
}
