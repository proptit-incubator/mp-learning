import { ContentType, ROLE } from '@cio/utils/constants';
import {
  annotateCourseContentWithProgression,
  assertStudentCanAccessContent
} from '@cio/core/services/course/progression';
import { getCourseById, getCourseProgress } from '@cio/db/queries/course/course';
import { getCourseContentItems } from '@cio/db/queries/course/content';
import { areCourseContentRefsInCourse, type TCourseContentRefs } from '@cio/db/queries/course/content-scope';
import { AppError, ErrorCodes } from '@api/utils/errors';
import type { DbOrTxClient } from '@cio/db/drizzle';

const DEFAULT_CONTENT_GROUPING = true;

/**
 * Blocks a STUDENT-role member from reading an unpublished course at all
 * (individual content, listings, everything). Non-student roles (tutor/admin
 * authoring the course) and courses that don't resolve are left untouched.
 */
export async function assertEnrolledStudentCourseAccess(params: {
  courseId: string;
  profileId: string;
}): Promise<void> {
  const [courseRow, progress] = await Promise.all([
    getCourseById(params.courseId),
    getCourseProgress(params.courseId, params.profileId)
  ]);

  const course = courseRow[0];
  if (!course) return;

  if (progress.roleId === ROLE.STUDENT && !course.isPublished) {
    throw new AppError('Course not found', ErrorCodes.COURSE_NOT_FOUND, 404);
  }
}

/**
 * Throws 404 unless every referenced lesson, section, exercise, newsfeed item and group member belongs to `courseId`.
 */
export async function assertContentRefsInCourse(courseId: string, refs: TCourseContentRefs): Promise<void> {
  const isInCourse = await areCourseContentRefsInCourse(courseId, refs);
  if (!isInCourse) {
    throw new AppError('Content not found in this course', ErrorCodes.NOT_FOUND, 404);
  }
}

export async function assertEnrolledStudentContentAccess(params: {
  courseId: string;
  profileId: string;
  contentId: string;
  type: ContentType.Lesson | ContentType.Exercise;
  requireStudent?: boolean;
  client?: DbOrTxClient;
}): Promise<void> {
  const [courseRow, progress, contentItems] = await Promise.all([
    getCourseById(params.courseId, params.client),
    getCourseProgress(params.courseId, params.profileId, params.client),
    getCourseContentItems(params.courseId, params.profileId, params.client)
  ]);

  const course = courseRow[0];
  if (params.requireStudent && (!course || progress.roleId !== ROLE.STUDENT)) {
    throw new AppError('Content not found', ErrorCodes.NOT_FOUND, 404);
  }

  if (!course) return;

  if (progress.roleId === ROLE.STUDENT && !course.isPublished) {
    throw new AppError('Course not found', ErrorCodes.COURSE_NOT_FOUND, 404);
  }

  const progressionMode = course.metadata?.progressionMode ?? 'free';

  await assertStudentCanAccessContent({
    courseId: params.courseId,
    profileId: params.profileId,
    roleId: progress.roleId,
    contentId: params.contentId,
    type: params.type,
    progressionMode,
    contentRows: contentItems,
    isContentGroupingEnabled: DEFAULT_CONTENT_GROUPING,
    client: params.client
  });
}

/**
 * Ids of the lessons and exercises `profileId` cannot open yet in `courseId`, because staff hid them or they sit
 * behind sequential progression. Empty for anyone who is not a learner in the course.
 */
export async function getLockedContentIds(courseId: string, profileId: string): Promise<Set<string>> {
  const [courseRow, progress, contentRows] = await Promise.all([
    getCourseById(courseId),
    getCourseProgress(courseId, profileId),
    getCourseContentItems(courseId, profileId)
  ]);
  const course = courseRow[0];
  if (!course || progress.roleId !== ROLE.STUDENT) return new Set();

  const annotated = await annotateCourseContentWithProgression({
    courseId,
    profileId,
    roleId: progress.roleId,
    progressionMode: course.metadata?.progressionMode ?? 'free',
    contentRows,
    isContentGroupingEnabled: DEFAULT_CONTENT_GROUPING
  });
  const items = annotated.grouped ? annotated.sections.flatMap((section) => section.items) : annotated.items;
  const lockedItemIds = items.filter((item) => item.accessible === false).map((item) => item.id);
  const hiddenItemIds = contentRows.filter((row) => row.isUnlocked === false).map((row) => row.id);

  return new Set([...lockedItemIds, ...hiddenItemIds]);
}

export async function getEnrolledStudentAccessibleLessonIds(
  courseId: string,
  profileId: string,
  client: DbOrTxClient
): Promise<Set<string>> {
  const [courseRow, progress, contentRows] = await Promise.all([
    getCourseById(courseId, client),
    getCourseProgress(courseId, profileId, client),
    getCourseContentItems(courseId, profileId, client)
  ]);
  const course = courseRow[0];
  if (!course?.isPublished || progress.roleId !== ROLE.STUDENT) return new Set();

  const annotated = await annotateCourseContentWithProgression({
    courseId,
    profileId,
    roleId: progress.roleId,
    progressionMode: course.metadata?.progressionMode ?? 'free',
    contentRows,
    isContentGroupingEnabled: DEFAULT_CONTENT_GROUPING,
    client
  });
  const items = annotated.grouped ? annotated.sections.flatMap((section) => section.items) : annotated.items;
  return new Set(items.filter((item) => item.type === ContentType.Lesson && item.accessible !== false).map((item) => item.id));
}
