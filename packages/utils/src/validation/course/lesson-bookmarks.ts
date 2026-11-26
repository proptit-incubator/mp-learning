import * as z from 'zod';

export const LESSON_BOOKMARK_LIMIT = 100;
export const LESSON_BOOKMARK_PAGE_SIZE = 12;

export const ZLessonBookmarkParam = z.object({ lessonId: z.uuid().toLowerCase() });
export const ZLessonBookmarkSave = z.strictObject({ saved: z.boolean() });
export const ZLessonBookmarkList = z.object({
  page: z.string().transform(Number).pipe(z.number().int().min(1).max(Math.ceil(LESSON_BOOKMARK_LIMIT / LESSON_BOOKMARK_PAGE_SIZE))).optional()
});
