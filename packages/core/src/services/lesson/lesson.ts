import { AppError, ErrorCodes } from '@cio/utils/errors';
import { sanitizeHtml } from '../../utils/sanitize-html';
import type { TLesson, TLessonCompletion, TNewLessonComment } from '@cio/db/types';
import type { TLessonCreate, TLessonUpdate } from '@cio/utils/validation/lesson';
import {
  createLessonComment,
  createLessons,
  deleteLesson,
  deleteLessonComment,
  getLessonById,
  getLessonCommentsAvailability,
  getLessonCommentsAvailabilityByCommentId,
  getLessonCommentsByLessonId,
  getLessonCommentsByLessonIdPaginated,
  getLessonCompletion,
  getLessonVersionHistory,
  type TLessonVersionCursor,
  getLessonVideoProgress,
  getLessonVideoProgressForLesson,
  getLessonsByCourseId,
  getPaginatedLessonsByCourseId,
  updateLesson,
  updateLessonComment,
  upsertLessonCompletion,
  upsertLessonVideoProgress,
  type LessonById
} from '@cio/db/queries/lesson';
import type { TUpdateLessonWatchProgress } from '@cio/utils/validation/lesson';
import { getCourseById, skipActiveReminderDeliveriesForLesson, touchCourseUpdatedAt } from '@cio/db/queries/course';
import { deleteAssetUsagesByTarget } from '@cio/db/queries/assets';
import { db, type DbOrTxClient } from '@cio/db/drizzle';
import { enrichLessonWithPresignedUrls } from '../../utils/lesson-media';
import { resolveWatchEnforcedAssetIds } from '../../utils/lesson-watch-enforcement';
import { resolveItemSlug } from '../course/slug';
import { claimItemOrder } from '../course/root-order';
import { assertNoSubmittedWork } from '../course/content';
import { emitCourseWebhookEvent } from '../webhook/emit';
import { captureCourseEvent } from '../posthog';
import { recordOfficeEventSafely, recordOfficeLessonCompleted, requestOfficeEventProcessing } from '../office/events';
import {
  getPracticeScenario,
  getPracticeScenarioById,
  getPracticeScenarioProgressForProfile
} from '@cio/db/queries/practice';
import { getCourseOrganizationId } from '@cio/db/queries/tag';

export type LessonWriteOptions = {
  actorProfileId?: string | null;
  persistRelated?: (lesson: TLesson, client: DbOrTxClient) => Promise<void>;
};

/**
 * Creates a new lesson
 * @param courseId Course ID
 * @param data Lesson creation data
 * @returns Created lesson
 */
export async function createLesson(
  courseId: string,
  data: TLessonCreate,
  options: LessonWriteOptions = {}
): Promise<TLesson> {
  try {
    const slug = await resolveItemSlug({
      courseId,
      title: data.title,
      requestedSlug: data.slug
    });

    const [course] = await getCourseById(courseId);
    const courseWatchThreshold = (course?.metadata as { videoWatchThreshold?: number } | null)?.videoWatchThreshold;

    const lessonData = {
      ...data,
      courseId,
      slug,
      isUnlocked: data.isUnlocked ?? true,
      ...(typeof courseWatchThreshold === 'number' ? { videoWatchThreshold: courseWatchThreshold } : {})
    };

    const [lesson] = await db.transaction(async (tx) => {
      const order = await claimItemOrder(courseId, { sectionId: data.sectionId }, data.order, null, tx);
      const lessons = await createLessons([{ ...lessonData, order }], tx);
      const createdLesson = lessons[0];

      if (createdLesson && options.persistRelated) {
        await options.persistRelated(createdLesson, tx);
      }

      return lessons;
    });
    if (!lesson) {
      throw new AppError('Failed to create lesson', ErrorCodes.INTERNAL_ERROR, 500);
    }

    await touchCourseUpdatedAt(courseId);

    if (data.lessonAt) {
      await emitCourseWebhookEvent(courseId, 'lesson.session.scheduled', {
        lessonId: lesson.id,
        startsAt: lesson.lessonAt,
        previousStartsAt: null,
        callUrl: lesson.callUrl,
        actorProfileId: options.actorProfileId ?? null
      });
    }

    return lesson;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      error instanceof Error ? error.message : 'Failed to create lesson',
      ErrorCodes.INTERNAL_ERROR,
      500
    );
  }
}

/**
 * Gets a lesson by ID
 * @param lessonId Lesson ID
 * @returns Lesson or throws error if not found
 */
export async function getLesson(lessonId: string): Promise<LessonById> {
  try {
    const lesson = await getLessonById(lessonId);
    if (!lesson) {
      throw new AppError('Lesson not found', ErrorCodes.LESSON_NOT_FOUND, 404);
    }

    return enrichLessonWithPresignedUrls(lesson);
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    // Log error with context for debugging
    const errorMessage = error instanceof Error ? error.message : 'Failed to fetch lesson';
    console.error(`Error fetching lesson ${lessonId}:`, errorMessage, error);

    throw new AppError(errorMessage, ErrorCodes.LESSON_FETCH_FAILED, 500);
  }
}

function hasSessionMoved(
  before: Pick<TLesson, 'lessonAt' | 'callUrl'>,
  after: Pick<TLesson, 'lessonAt' | 'callUrl'>
): boolean {
  const beforeAt = before.lessonAt ? new Date(before.lessonAt).getTime() : null;
  const afterAt = after.lessonAt ? new Date(after.lessonAt).getTime() : null;

  return beforeAt !== afterAt || (before.callUrl ?? null) !== (after.callUrl ?? null);
}

const PRACTICE_PASS_POLICY = 'practice_pass';

/**
 * Practice fields the lesson must store after `payload` applies: both null unless the resulting policy is
 * `practice_pass`, which needs a pass score and a live scenario of the course's organization. Throws otherwise.
 */
async function resolvePracticeSettings(
  existing: LessonById,
  payload: TLessonUpdate
): Promise<Pick<TLesson, 'practiceScenarioId' | 'practicePassScore'>> {
  const completionPolicy = payload.completionPolicy ?? existing.completionPolicy;
  if (completionPolicy !== PRACTICE_PASS_POLICY) {
    return { practiceScenarioId: null, practicePassScore: null };
  }

  const practiceScenarioId =
    payload.practiceScenarioId === undefined ? existing.practiceScenarioId : payload.practiceScenarioId;
  const practicePassScore =
    payload.practicePassScore === undefined ? existing.practicePassScore : payload.practicePassScore;

  if (!practiceScenarioId) {
    throw new AppError('Choose a practice scenario', ErrorCodes.VALIDATION_ERROR, 400, 'practiceScenarioId');
  }
  if (practicePassScore === null) {
    throw new AppError('Enter a pass score', ErrorCodes.VALIDATION_ERROR, 400, 'practicePassScore');
  }

  const organizationId = await getCourseOrganizationId(existing.courseId);
  const scenario = organizationId ? await getPracticeScenario(organizationId, practiceScenarioId) : null;
  if (!scenario) {
    throw new AppError(
      'Practice scenario not found',
      ErrorCodes.PRACTICE_SCENARIO_NOT_FOUND,
      400,
      'practiceScenarioId'
    );
  }

  return { practiceScenarioId, practicePassScore };
}

/**
 * Updates a lesson
 * @param lessonId Lesson ID
 * @param data Partial lesson update data
 * @returns Updated lesson
 */
export async function updateLessonService(
  lessonId: string,
  data: TLessonUpdate,
  options: LessonWriteOptions = {}
): Promise<TLesson> {
  try {
    const payload: TLessonUpdate = { ...data };
    const touchesSession = payload.lessonAt !== undefined || payload.callUrl !== undefined;
    const touchesPractice =
      payload.completionPolicy !== undefined ||
      payload.practiceScenarioId !== undefined ||
      payload.practicePassScore !== undefined;
    const needsExisting =
      payload.slug !== undefined || payload.order !== undefined || touchesSession || touchesPractice;
    const existing = needsExisting ? await getLessonById(lessonId) : null;

    if (touchesPractice) {
      if (!existing) {
        throw new AppError('Lesson not found', ErrorCodes.LESSON_NOT_FOUND, 404);
      }

      const practiceSettings = await resolvePracticeSettings(existing, payload);
      payload.practiceScenarioId = practiceSettings.practiceScenarioId;
      payload.practicePassScore = practiceSettings.practicePassScore;
    }

    if (payload.slug !== undefined) {
      if (!existing) {
        throw new AppError('Lesson not found', ErrorCodes.LESSON_NOT_FOUND, 404);
      }
      if (!existing.courseId) {
        throw new AppError('Lesson has no course', ErrorCodes.LESSON_NOT_FOUND, 404);
      }

      payload.slug = await resolveItemSlug({
        courseId: existing.courseId,
        title: payload.title ?? existing.title,
        requestedSlug: payload.slug,
        ignoreItemSlug: existing.slug ?? undefined
      });
    }

    const sectionId = payload.sectionId === undefined ? existing?.sectionId : payload.sectionId;
    const orderCourseId = payload.order !== undefined ? existing?.courseId : null;
    const updated =
      orderCourseId || options.persistRelated
        ? await db.transaction(async (tx) => {
            if (orderCourseId) {
              payload.order = await claimItemOrder(orderCourseId, { sectionId }, payload.order, lessonId, tx);
            }

            const updatedLesson = await updateLesson(lessonId, payload, tx);

            if (updatedLesson && options.persistRelated) {
              await options.persistRelated(updatedLesson, tx);
            }

            return updatedLesson;
          })
        : await updateLesson(lessonId, payload);
    if (!updated) {
      throw new AppError('Failed to update lesson', ErrorCodes.INTERNAL_ERROR, 500);
    }

    if (updated.courseId) {
      await touchCourseUpdatedAt(updated.courseId);
    }

    if (existing && hasSessionMoved(existing, updated)) {
      await skipActiveReminderDeliveriesForLesson(lessonId, 'lesson_rescheduled');

      if (updated.courseId) {
        await emitCourseWebhookEvent(updated.courseId, 'lesson.session.scheduled', {
          lessonId,
          startsAt: updated.lessonAt,
          previousStartsAt: existing.lessonAt,
          callUrl: updated.callUrl,
          actorProfileId: options.actorProfileId ?? null
        });
      }
    }

    return updated;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      error instanceof Error ? error.message : 'Failed to update lesson',
      ErrorCodes.INTERNAL_ERROR,
      500
    );
  }
}

/**
 * Deletes a lesson
 * @param lessonId Lesson ID
 * @returns Deleted lesson
 */
/**
 * Deletes a lesson. Unless `force` is set, throws 409 when learners submitted work for its exercises.
 */
export async function deleteLessonService(lessonId: string, options: { force?: boolean } = {}): Promise<TLesson> {
  try {
    const deleted = await db.transaction(async (tx) => {
      if (!options.force) await assertNoSubmittedWork([lessonId], [], tx);

      const lesson = await deleteLesson(lessonId, tx);
      if (!lesson) {
        return null;
      }

      // asset_usages.target_id has no FK to lesson, so the lesson delete does
      // not cascade here. Prune its usage rows in the same transaction to avoid
      // orphaned attachments that would otherwise block deleting those assets.
      await deleteAssetUsagesByTarget('lesson', lessonId, tx);

      return lesson;
    });

    if (!deleted) {
      throw new AppError('Failed to delete lesson', ErrorCodes.INTERNAL_ERROR, 500);
    }

    if (deleted.courseId) {
      await touchCourseUpdatedAt(deleted.courseId);
    }

    return deleted;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      error instanceof Error ? error.message : 'Failed to delete lesson',
      ErrorCodes.INTERNAL_ERROR,
      500
    );
  }
}

/**
 * Lists lessons for a course
 * @param courseId Course ID
 * @param sectionId Optional section ID filter
 * @returns Array of lessons
 */
export async function listLessons(courseId: string, sectionId?: string): Promise<TLesson[]> {
  try {
    const lessons = await getLessonsByCourseId(courseId);

    if (sectionId) {
      return lessons.filter((lesson) => lesson.sectionId === sectionId);
    }

    return lessons;
  } catch (error) {
    throw new AppError(
      error instanceof Error ? error.message : 'Failed to list lessons',
      ErrorCodes.INTERNAL_ERROR,
      500
    );
  }
}

/**
 * Lists one page of a course's lessons, in course order
 * @param courseId Course ID
 * @param options Section filter and page options
 * @returns Lessons on the page and the total count
 */
export async function listLessonsPaginated(
  courseId: string,
  options: { sectionId?: string; page: number; limit: number }
): Promise<{ items: TLesson[]; total: number }> {
  try {
    return await getPaginatedLessonsByCourseId(courseId, options);
  } catch (error) {
    throw new AppError(
      error instanceof Error ? error.message : 'Failed to list lessons',
      ErrorCodes.INTERNAL_ERROR,
      500
    );
  }
}

async function assertLessonCommentsEnabled(lessonId: string) {
  const availability = await getLessonCommentsAvailability(lessonId);
  if (!availability) {
    throw new AppError('Lesson not found', ErrorCodes.LESSON_NOT_FOUND, 404);
  }

  if (
    !availability.organizationCommentsEnabled ||
    !availability.courseCommentsEnabled ||
    !availability.lessonCommentsEnabled
  ) {
    throw new AppError('Comments are disabled for this lesson', ErrorCodes.COMMENTS_DISABLED, 403);
  }
}

async function assertLessonCommentsEnabledForComment(commentId: number) {
  const availability = await getLessonCommentsAvailabilityByCommentId(commentId);
  if (!availability) {
    throw new AppError('Comment not found', ErrorCodes.COMMENT_NOT_FOUND, 404);
  }

  if (
    !availability.organizationCommentsEnabled ||
    !availability.courseCommentsEnabled ||
    !availability.lessonCommentsEnabled
  ) {
    throw new AppError('Comments are disabled for this lesson', ErrorCodes.COMMENTS_DISABLED, 403);
  }
}

/**
 * Gets comments for a lesson
 * @param lessonId Lesson ID
 * @returns Array of comments
 */
export async function getLessonComments(lessonId: string) {
  try {
    await assertLessonCommentsEnabled(lessonId);

    return getLessonCommentsByLessonId(lessonId);
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      error instanceof Error ? error.message : 'Failed to get lesson comments',
      ErrorCodes.INTERNAL_ERROR,
      500
    );
  }
}

/**
 * Gets paginated comments for a lesson
 * @param lessonId Lesson ID
 * @param options Pagination options (cursor, limit)
 * @returns Paginated comments with metadata
 */
export async function getLessonCommentsPaginated(lessonId: string, options: { cursor?: string; limit: number }) {
  try {
    await assertLessonCommentsEnabled(lessonId);

    return getLessonCommentsByLessonIdPaginated(lessonId, options);
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      error instanceof Error ? error.message : 'Failed to get paginated lesson comments',
      ErrorCodes.INTERNAL_ERROR,
      500
    );
  }
}

/**
 * Creates a lesson comment
 * @param lessonId Lesson ID
 * @param groupMemberId Group member ID (author)
 * @param comment Comment text
 * @returns Created comment
 */
export async function createLessonCommentService(lessonId: string, groupMemberId: string, comment: string) {
  try {
    await assertLessonCommentsEnabled(lessonId);

    const commentData: TNewLessonComment = {
      lessonId,
      groupmemberId: groupMemberId,
      comment: sanitizeHtml(comment)
    };

    return await createLessonComment(commentData);
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      error instanceof Error ? error.message : 'Failed to create lesson comment',
      ErrorCodes.INTERNAL_ERROR,
      500
    );
  }
}

/**
 * Updates a lesson comment
 * @param commentId Comment ID
 * @param comment Updated comment text
 * @returns Updated comment
 */
export async function updateLessonCommentService(commentId: number, comment: string) {
  try {
    await assertLessonCommentsEnabledForComment(commentId);

    const updated = await updateLessonComment(commentId, sanitizeHtml(comment));
    if (!updated) {
      throw new AppError('Comment not found', ErrorCodes.LESSON_COMMENT_UPDATE_FAILED, 404);
    }

    return updated;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      error instanceof Error ? error.message : 'Failed to update lesson comment',
      ErrorCodes.LESSON_COMMENT_UPDATE_FAILED,
      500
    );
  }
}

/**
 * Deletes a lesson comment
 * @param commentId Comment ID
 * @returns Deleted comment
 */
export async function deleteLessonCommentService(commentId: number) {
  try {
    await assertLessonCommentsEnabledForComment(commentId);

    const deleted = await deleteLessonComment(commentId);
    if (!deleted) {
      throw new AppError('Comment not found', ErrorCodes.COMMENT_NOT_FOUND, 404);
    }

    return deleted;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      error instanceof Error ? error.message : 'Failed to delete lesson comment',
      ErrorCodes.INTERNAL_ERROR,
      500
    );
  }
}

// Lesson Completion Services

/**
 * Gets lesson completion status
 * @param lessonId Lesson ID
 * @param profileId Profile ID
 * @returns Completion record or null
 */
export async function getLessonCompletionService(lessonId: string, profileId: string) {
  try {
    return await getLessonCompletion(lessonId, profileId);
  } catch (error) {
    throw new AppError(
      error instanceof Error ? error.message : 'Failed to get lesson completion',
      ErrorCodes.INTERNAL_ERROR,
      500
    );
  }
}

/**
 * Creates or updates lesson completion
 * @param lessonId Lesson ID
 * @param profileId Profile ID
 * @param isComplete Completion status
 * @returns Completion record
 */
function captureLessonCompleted(
  courseId: string,
  lessonId: string,
  profileId: string,
  completionMethod: 'manual' | 'video_watch' | 'practice' | 'admin'
) {
  captureCourseEvent(courseId, {
    event: 'lesson_completed',
    distinctId: profileId,
    properties: { lesson_id: lessonId, completion_method: completionMethod }
  });
}

/**
 * Stores a lesson completion. Completing the lesson also records its MP Office learning event in the same
 * transaction, so the event exists exactly when the completion does.
 */
async function storeLessonCompletion(
  lesson: { id: string; courseId: string },
  profileId: string,
  isComplete: boolean
): Promise<TLessonCompletion> {
  const stored = await db.transaction(async (transaction) => {
    const completion = await upsertLessonCompletion({ lessonId: lesson.id, profileId, isComplete }, transaction);
    const isEventRecorded = isComplete
      ? await recordOfficeEventSafely(transaction, (savepoint) =>
          recordOfficeLessonCompleted({ lessonId: lesson.id, courseId: lesson.courseId, profileId }, savepoint)
        )
      : false;

    return { completion, isEventRecorded };
  });

  if (stored.isEventRecorded) void requestOfficeEventProcessing();

  return stored.completion;
}

export async function upsertLessonCompletionService(
  lessonId: string,
  profileId: string,
  isComplete: boolean,
  completionMethod: 'manual' | 'admin' = 'manual'
) {
  try {
    const lesson = await getLessonById(lessonId);
    if (!lesson) {
      throw new AppError('Lesson not found', ErrorCodes.LESSON_NOT_FOUND, 404);
    }

    if (lesson.completionPolicy === 'video_watch' && isComplete) {
      throw new AppError(
        'This lesson completes automatically when the video watch requirement is met',
        ErrorCodes.VALIDATION_ERROR,
        400
      );
    }

    if (isComplete && lesson.completionPolicy === PRACTICE_PASS_POLICY) {
      throw new AppError(
        'This lesson completes automatically when the practice call pass score is reached',
        ErrorCodes.VALIDATION_ERROR,
        400
      );
    }

    const previous = isComplete ? await getLessonCompletion(lessonId, profileId) : null;
    const completion = await storeLessonCompletion(lesson, profileId, isComplete);

    await emitCourseWebhookEvent(lesson.courseId, 'lesson.completion.updated', { lessonId, profileId, isComplete });

    if (isComplete && !previous?.isComplete) {
      captureLessonCompleted(lesson.courseId, lessonId, profileId, completionMethod);
    }

    return completion;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      error instanceof Error ? error.message : 'Failed to update lesson completion',
      ErrorCodes.INTERNAL_ERROR,
      500
    );
  }
}

export type PracticeLessonStanding = {
  isComplete: boolean;
  bestScore: number | null;
  attempts: number;
};

export type PracticeLessonSyncResult = PracticeLessonStanding & { didJustComplete: boolean };

export type PracticeLessonStatus = PracticeLessonStanding & {
  scenario: { id: string; title: string; summary: string; customerName: string; difficulty: string } | null;
  passScore: number | null;
};

async function requireLesson(lessonId: string): Promise<LessonById> {
  const lesson = await getLessonById(lessonId);
  if (!lesson) {
    throw new AppError('Lesson not found', ErrorCodes.LESSON_NOT_FOUND, 404);
  }

  return lesson;
}

async function readPracticeStanding(lesson: LessonById, profileId: string): Promise<PracticeLessonStanding> {
  const completion = await getLessonCompletion(lesson.id, profileId);
  const isComplete = completion?.isComplete ?? false;
  if (lesson.completionPolicy !== PRACTICE_PASS_POLICY || !lesson.practiceScenarioId) {
    return { isComplete, bestScore: null, attempts: 0 };
  }

  const progress = await getPracticeScenarioProgressForProfile(lesson.practiceScenarioId, profileId);

  return { isComplete, bestScore: progress.bestScore, attempts: progress.attempts };
}

/** The lesson's practice scenario, pass score and the learner's standing on it. */
export async function getPracticeLessonStatusService(
  lessonId: string,
  profileId: string
): Promise<PracticeLessonStatus> {
  try {
    const lesson = await requireLesson(lessonId);
    const standing = await readPracticeStanding(lesson, profileId);
    const scenarioRow =
      lesson.completionPolicy === PRACTICE_PASS_POLICY && lesson.practiceScenarioId
        ? await getPracticeScenarioById(lesson.practiceScenarioId)
        : null;
    const scenario =
      scenarioRow && !scenarioRow.deletedAt
        ? {
            id: scenarioRow.id,
            title: scenarioRow.title,
            summary: scenarioRow.summary,
            customerName: scenarioRow.customerName,
            difficulty: scenarioRow.difficulty
          }
        : null;

    return { ...standing, scenario, passScore: lesson.practicePassScore };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      error instanceof Error ? error.message : 'Failed to get practice lesson status',
      ErrorCodes.INTERNAL_ERROR,
      500
    );
  }
}

/**
 * Completes a `practice_pass` lesson for the learner once their best practice score on its scenario reaches the
 * pass score. Completions are never revoked. `didJustComplete` is true only when this call stored the completion,
 * in which case the caller must re-evaluate the course certificate.
 */
export async function syncPracticeLessonCompletion(
  lessonId: string,
  profileId: string
): Promise<PracticeLessonSyncResult> {
  try {
    const lesson = await requireLesson(lessonId);
    const standing = await readPracticeStanding(lesson, profileId);
    const passScore = lesson.practicePassScore;
    const hasPassed = standing.bestScore !== null && passScore !== null && standing.bestScore >= passScore;

    if (standing.isComplete || !hasPassed || lesson.completionPolicy !== PRACTICE_PASS_POLICY) {
      return { ...standing, didJustComplete: false };
    }

    await storeLessonCompletion(lesson, profileId, true);
    await emitCourseWebhookEvent(lesson.courseId, 'lesson.completion.updated', {
      lessonId,
      profileId,
      isComplete: true
    });
    captureLessonCompleted(lesson.courseId, lessonId, profileId, 'practice');

    return { ...standing, isComplete: true, didJustComplete: true };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      error instanceof Error ? error.message : 'Failed to sync practice lesson completion',
      ErrorCodes.INTERNAL_ERROR,
      500
    );
  }
}

const WATCH_PROGRESS_WALL_CLOCK_TOLERANCE = 1.5;

export type LessonWatchProgressAssetResult = {
  assetId: string;
  lastPositionSeconds: number;
  watchedSeconds: number;
  furthestSeconds: number;
  durationSeconds: number | null;
  watchedPercent: number;
  isComplete: boolean;
};

export type LessonWatchProgressResult = {
  lastPositionSeconds: number;
  watchedSeconds: number;
  furthestSeconds: number;
  durationSeconds: number | null;
  isComplete: boolean;
  didJustComplete: boolean;
  watchedPercent: number;
  videosComplete: number;
  videosRequired: number;
  assets: LessonWatchProgressAssetResult[];
};

function getWatchedPercent(watchedSeconds: number, durationSeconds: number | null | undefined): number {
  if (!durationSeconds || durationSeconds <= 0) return 0;

  return Math.min(100, Math.round((watchedSeconds / durationSeconds) * 100));
}

function buildAggregateWatchProgress(
  rows: Awaited<ReturnType<typeof getLessonVideoProgressForLesson>>,
  requiredAssetIds: string[]
): LessonWatchProgressResult | null {
  if (requiredAssetIds.length === 0) return null;

  const rowByAssetId = new Map(rows.map((row) => [row.assetId, row]));
  const assets: LessonWatchProgressAssetResult[] = requiredAssetIds.map((assetId) => {
    const row = rowByAssetId.get(assetId);

    const isAssetComplete = row?.isComplete ?? false;

    return {
      assetId,
      lastPositionSeconds: row?.lastPositionSeconds ?? 0,
      watchedSeconds: row?.watchedSeconds ?? 0,
      furthestSeconds: row?.furthestSeconds ?? 0,
      durationSeconds: row?.durationSeconds ?? null,
      watchedPercent: isAssetComplete ? 100 : getWatchedPercent(row?.watchedSeconds ?? 0, row?.durationSeconds),
      isComplete: isAssetComplete
    };
  });

  const videosComplete = assets.filter((asset) => asset.isComplete).length;
  const videosRequired = requiredAssetIds.length;
  const isComplete = videosRequired > 0 && videosComplete === videosRequired;
  const watchedPercent = isComplete
    ? 100
    : assets.length > 0
      ? Math.min(...assets.map((asset) => asset.watchedPercent))
      : 0;
  const primaryAsset = assets[0];

  return {
    lastPositionSeconds: primaryAsset?.lastPositionSeconds ?? 0,
    watchedSeconds: primaryAsset?.watchedSeconds ?? 0,
    furthestSeconds: primaryAsset?.furthestSeconds ?? 0,
    durationSeconds: primaryAsset?.durationSeconds ?? null,
    isComplete,
    didJustComplete: false,
    watchedPercent,
    videosComplete,
    videosRequired,
    assets
  };
}

export async function getLessonWatchProgressService(
  lessonId: string,
  profileId: string
): Promise<LessonWatchProgressResult | null> {
  try {
    const lesson = await getLessonById(lessonId);
    if (!lesson || lesson.completionPolicy !== 'video_watch') return null;

    const requiredAssetIds = resolveWatchEnforcedAssetIds(lesson.videos, lesson.completionPolicy);
    if (requiredAssetIds.length === 0) return null;

    const progressRows = await getLessonVideoProgressForLesson(lessonId, profileId);
    const filteredRows = progressRows.filter((row) => requiredAssetIds.includes(row.assetId));

    return buildAggregateWatchProgress(filteredRows, requiredAssetIds);
  } catch (error) {
    throw new AppError(
      error instanceof Error ? error.message : 'Failed to get lesson watch progress',
      ErrorCodes.INTERNAL_ERROR,
      500
    );
  }
}

export async function updateLessonWatchProgressService(
  lessonId: string,
  profileId: string,
  beat: TUpdateLessonWatchProgress
): Promise<LessonWatchProgressResult> {
  try {
    const lesson = await getLessonById(lessonId);
    if (!lesson) {
      throw new AppError('Lesson not found', ErrorCodes.LESSON_NOT_FOUND, 404);
    }

    if (lesson.completionPolicy !== 'video_watch') {
      throw new AppError('This lesson does not require video watch tracking', ErrorCodes.VALIDATION_ERROR, 400);
    }

    if (!beat.assetId) {
      throw new AppError('Video asset is required for watch progress', ErrorCodes.VALIDATION_ERROR, 400);
    }

    const requiredAssetIds = resolveWatchEnforcedAssetIds(lesson.videos, lesson.completionPolicy);
    if (!requiredAssetIds.includes(beat.assetId)) {
      throw new AppError('This video is not configured for watch enforcement', ErrorCodes.VALIDATION_ERROR, 400);
    }

    const existing = await getLessonVideoProgress(lessonId, profileId, beat.assetId);
    const threshold = lesson.videoWatchThreshold ?? 95;
    const now = Date.now();

    if (existing?.isComplete) {
      const aggregate = buildAggregateWatchProgress(
        await getLessonVideoProgressForLesson(lessonId, profileId),
        requiredAssetIds
      );

      return {
        ...(aggregate ?? {
          lastPositionSeconds: existing.lastPositionSeconds ?? beat.positionSeconds,
          watchedSeconds: existing.watchedSeconds ?? 0,
          furthestSeconds: existing.furthestSeconds ?? 0,
          durationSeconds: existing.durationSeconds ?? beat.durationSeconds,
          isComplete: true,
          didJustComplete: false,
          watchedPercent: 100,
          videosComplete: requiredAssetIds.length,
          videosRequired: requiredAssetIds.length,
          assets: []
        }),
        didJustComplete: false
      };
    }

    const positionSeconds = Math.floor(beat.positionSeconds);

    if (existing?.updatedAt) {
      const elapsedSeconds = (now - new Date(existing.updatedAt).getTime()) / 1000;
      const maxAllowedDelta = Math.max(5, elapsedSeconds * WATCH_PROGRESS_WALL_CLOCK_TOLERANCE);

      if (beat.playedDeltaSeconds > maxAllowedDelta) {
        throw new AppError('Invalid watch progress update', ErrorCodes.VALIDATION_ERROR, 400);
      }
    }

    const previousFurthest = existing?.furthestSeconds ?? 0;
    const playedDeltaSeconds = Math.max(0, Math.round(beat.playedDeltaSeconds));
    const reachedEnd = positionSeconds >= beat.durationSeconds - 1;
    let watchedSeconds = Math.min(beat.durationSeconds, (existing?.watchedSeconds ?? 0) + playedDeltaSeconds);

    if (reachedEnd) {
      watchedSeconds = beat.durationSeconds;
    }

    const furthestSeconds = Math.max(previousFurthest, positionSeconds, reachedEnd ? beat.durationSeconds : 0);
    const watchPercent = (watchedSeconds / beat.durationSeconds) * 100;
    const assetComplete = watchPercent >= threshold;

    const rowsBeforeUpdate = await getLessonVideoProgressForLesson(lessonId, profileId);
    const priorAggregate = buildAggregateWatchProgress(rowsBeforeUpdate, requiredAssetIds);
    const wasLessonComplete = priorAggregate?.isComplete ?? false;

    await upsertLessonVideoProgress({
      lessonId,
      profileId,
      assetId: beat.assetId,
      durationSeconds: beat.durationSeconds,
      watchedSeconds,
      furthestSeconds,
      lastPositionSeconds: reachedEnd ? beat.durationSeconds : positionSeconds,
      isComplete: assetComplete,
      completedAt: assetComplete ? new Date().toISOString() : null
    });

    const allRows = await getLessonVideoProgressForLesson(lessonId, profileId);
    const aggregate = buildAggregateWatchProgress(allRows, requiredAssetIds);
    const didJustComplete = (aggregate?.isComplete ?? false) && !wasLessonComplete;

    if (didJustComplete) {
      await storeLessonCompletion(lesson, profileId, true);
      await emitCourseWebhookEvent(lesson.courseId, 'lesson.completion.updated', {
        lessonId,
        profileId,
        isComplete: true
      });
      captureLessonCompleted(lesson.courseId, lessonId, profileId, 'video_watch');
    }

    if (!aggregate) {
      throw new AppError('Failed to aggregate lesson watch progress', ErrorCodes.INTERNAL_ERROR, 500);
    }

    return {
      ...aggregate,
      didJustComplete
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      error instanceof Error ? error.message : 'Failed to update lesson watch progress',
      ErrorCodes.INTERNAL_ERROR,
      500
    );
  }
}

function parseLessonVersionCursor(cursor?: string): TLessonVersionCursor | undefined {
  if (!cursor) return undefined;

  const separatorIndex = cursor.lastIndexOf('|');
  if (separatorIndex <= 0) return undefined;

  const timestamp = cursor.slice(0, separatorIndex);
  const id = Number(cursor.slice(separatorIndex + 1));

  if (!timestamp || !Number.isInteger(id)) return undefined;

  // The timestamp is interpolated into a Postgres timestamp comparison, so it has to be a
  // real date here. Without this check a cursor like `garbage|5` reaches the driver and
  // fails the query with a 500 instead of restarting at the newest page.
  if (Number.isNaN(new Date(timestamp).getTime())) return undefined;

  return { timestamp, id };
}

/**
 * Gets one keyset page of lesson version history.
 *
 * @param cursor Serialized `<iso timestamp>|<id>` from the previous page's `nextCursor`.
 *   Malformed input is treated as absent so a hand-edited URL restarts at the newest page
 *   rather than erroring.
 */
export async function getLessonHistoryService(lessonId: string, locale: string, limit: number, cursor?: string) {
  try {
    return getLessonVersionHistory(lessonId, locale, limit, parseLessonVersionCursor(cursor));
  } catch (error) {
    throw new AppError(
      error instanceof Error ? error.message : 'Failed to get lesson history',
      ErrorCodes.INTERNAL_ERROR,
      500
    );
  }
}
