import { db, type DbOrTxClient } from '@cio/db/drizzle';
import { getEmployeeAccess } from '@cio/db/queries/organization';
import { countLessonBookmarks, getLessonBookmarkCandidates, lockLessonBookmarkOwner, writeLessonBookmark } from '@cio/db/queries/course/lesson-bookmarks';
import { ContentType } from '@cio/utils/constants';
import { LESSON_BOOKMARK_LIMIT, LESSON_BOOKMARK_PAGE_SIZE } from '@cio/utils/validation/course';
import { AppError, ErrorCodes } from '@api/utils/errors';
import { assertEnrolledStudentContentAccess } from './access';

async function assertBookmarkEmployee(organizationId: string, profileId: string, client?: DbOrTxClient) {
  const access = await getEmployeeAccess(organizationId, profileId, client);
  if (!access) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);

  if (!access.employeeId) throw new AppError('Unauthorized', ErrorCodes.LESSON_BOOKMARKS_UNAVAILABLE, 403);
}

async function canOpenBookmarkLesson(courseId: string, profileId: string, lessonId: string) {
  try {
    await assertEnrolledStudentContentAccess({ courseId, profileId, contentId: lessonId, type: ContentType.Lesson, requireStudent: true });
    return true;
  } catch (error) {
    if (error instanceof AppError && (error.statusCode === 403 || error.statusCode === 404)) return false;

    throw error;
  }
}

async function requireBookmarkLesson(organizationId: string, profileId: string, lessonId: string) {
  const [candidate] = await getLessonBookmarkCandidates(organizationId, profileId, 1, lessonId);
  if (!candidate || !(await canOpenBookmarkLesson(candidate.courseId, profileId, lessonId))) {
    throw new AppError('Lesson not found', ErrorCodes.NOT_FOUND, 404);
  }

  return candidate;
}

export async function getLessonBookmark(organizationId: string, profileId: string, lessonId: string) {
  await assertBookmarkEmployee(organizationId, profileId);
  const candidate = await requireBookmarkLesson(organizationId, profileId, lessonId);
  return { lessonId, saved: candidate.savedAt !== null };
}

export async function listLessonBookmarks(organizationId: string, profileId: string, page = 1) {
  await assertBookmarkEmployee(organizationId, profileId);
  const candidates = await getLessonBookmarkCandidates(organizationId, profileId, LESSON_BOOKMARK_LIMIT);
  const visible = [];
  const end = page * LESSON_BOOKMARK_PAGE_SIZE;
  for (const candidate of candidates) {
    if (await canOpenBookmarkLesson(candidate.courseId, profileId, candidate.lessonId)) {
      visible.push(candidate);
      if (visible.length > end) break;
    }
  }

  return { items: visible.slice(end - LESSON_BOOKMARK_PAGE_SIZE, end), hasMore: visible.length > end };
}

export async function setLessonBookmark(organizationId: string, profileId: string, lessonId: string, saved: boolean) {
  await assertBookmarkEmployee(organizationId, profileId);
  if (saved) await requireBookmarkLesson(organizationId, profileId, lessonId);

  await db.transaction(async (transaction) => {
    await lockLessonBookmarkOwner(profileId, transaction);
    await assertBookmarkEmployee(organizationId, profileId, transaction);
    if (saved) {
      const [candidate] = await getLessonBookmarkCandidates(organizationId, profileId, 1, lessonId, transaction);
      if (!candidate) throw new AppError('Lesson not found', ErrorCodes.NOT_FOUND, 404);

      if (candidate.savedAt === null) {
        const total = await countLessonBookmarks(organizationId, profileId, transaction);
        if (total >= LESSON_BOOKMARK_LIMIT) {
          throw new AppError('Saved lesson limit reached', ErrorCodes.VALIDATION_ERROR, 409);
        }
      }
    }

    await writeLessonBookmark(organizationId, profileId, lessonId, saved, transaction);
  });

  return { lessonId, saved };
}
