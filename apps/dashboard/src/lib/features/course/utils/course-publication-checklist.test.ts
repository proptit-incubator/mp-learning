import { expect, it } from 'vitest';
import { ContentType } from '@cio/utils/constants/content';
import { getCoursePublicationChecklist } from './course-publication-checklist';
import type { CourseContentItem } from './types';

function makeItem(id: string, overrides: Partial<CourseContentItem> = {}): CourseContentItem {
  return {
    id,
    title: id,
    type: ContentType.Lesson,
    order: 1,
    createdAt: null,
    sectionId: null,
    isUnlocked: true,
    isComplete: false,
    lessonAt: null,
    callUrl: null,
    sessionDurationMinutes: null,
    recordingUrl: null,
    hasNoteContent: false,
    hasSlideContent: false,
    videosCount: 0,
    documentsCount: 0,
    questionCount: null,
    dueBy: null,
    ...overrides
  };
}

it('checks current text and counts only shown items with learning content', () => {
  const now = Date.parse('2026-11-26T12:00:00Z');
  expect(getCoursePublicationChecklist(' ', null, undefined, now)).toEqual({
    titlePresent: false,
    summaryPresent: false,
    shownContentCount: null
  });

  const hidden = makeItem('hidden', { isUnlocked: false, videosCount: 1 });
  const emptyLesson = makeItem('empty');
  const emptyExercise = makeItem('empty-exercise', { type: ContentType.Exercise, questionCount: 0 });
  const endedSession = makeItem('ended', { callUrl: 'https://example.test/meeting', lessonAt: '2026-11-25T12:00:00Z' });
  const unavailable = [hidden, emptyLesson, emptyExercise, endedSession];
  expect(
    getCoursePublicationChecklist('Safety training', ' ', { grouped: false, sections: [], items: unavailable }, now)
  ).toEqual({ titlePresent: true, summaryPresent: false, shownContentCount: 0 });

  const lesson = makeItem('lesson', { isUnlocked: null, hasNoteContent: true });
  const exercise = makeItem('exercise', { type: ContentType.Exercise, questionCount: 2 });
  const session = makeItem('session', { callUrl: 'https://example.test/meeting', lessonAt: '2026-11-27T12:00:00Z' });
  const recording = makeItem('recording', {
    ...endedSession,
    id: 'recording',
    recordingUrl: 'https://example.test/video'
  });
  const content = {
    grouped: true,
    sections: [{ id: 'section', title: 'Section', order: 1, items: [...unavailable, lesson, exercise] }],
    items: [session, recording]
  };
  expect(getCoursePublicationChecklist('Safety training', 'Workplace safety', content, now)).toEqual({
    titlePresent: true,
    summaryPresent: true,
    shownContentCount: 4
  });
});
