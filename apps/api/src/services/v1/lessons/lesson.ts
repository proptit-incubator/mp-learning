import type {
  TPublicApiCreateLesson,
  TPublicApiCourseParam,
  TPublicApiLessonParam,
  TPublicApiUpdateLesson
} from '@cio/utils/validation/public-api';

import { createLesson, updateLessonService, type LessonWriteOptions } from '@cio/core/services/lesson/lesson';
import { createAssetUsage, deleteAssetUsagesByTargetSlots } from '@cio/db/queries/assets';
import type { DbOrTxClient } from '@cio/db/drizzle';
import { getLessonById } from '@cio/db/queries/lesson';
import {
  createSlideEmbed,
  isUploadedSlide,
  resolveLessonSlides,
  type LessonSlide,
  type UploadedSlide
} from '@cio/utils/functions/slide-embed';
import { getCourseOrganizationId } from '@cio/db/queries/tag';
import { assertAutomationActor } from '@api/services/v1/shared';
import { AppError, ErrorCodes } from '@api/utils/errors';
import { resolveLessonVideos, type ResolvedLessonVideo } from './videos';
import { resolveLessonDocuments, resolveLessonSlideFiles, type ResolvedLessonDocument } from './files';

async function assertCourseBelongsToOrganization(orgId: string, courseId: string): Promise<void> {
  const courseOrganizationId = await getCourseOrganizationId(courseId);
  if (!courseOrganizationId || courseOrganizationId !== orgId) {
    throw new AppError('Course not found', ErrorCodes.COURSE_NOT_FOUND, 404);
  }
}

/** A lesson id is caller-supplied, so it is checked against the course rather than trusted. */
async function assertLessonBelongsToCourse(courseId: string, lessonId: string): Promise<void> {
  const lesson = await getLessonById(lessonId);
  if (!lesson || lesson.courseId !== courseId) {
    throw new AppError('Lesson not found', ErrorCodes.LESSON_NOT_FOUND, 404);
  }
}

type LessonAssetSlot = 'lesson_video' | 'lesson_document' | 'lesson_slide';

async function recordLessonAssetUsage(
  orgId: string,
  actorId: string,
  lessonId: string,
  slotType: LessonAssetSlot,
  entries: { assetId?: string }[],
  client: DbOrTxClient
): Promise<void> {
  await deleteAssetUsagesByTargetSlots('lesson', lessonId, [slotType], client);

  for (const [position, entry] of entries.entries()) {
    if (!entry.assetId) continue;

    await createAssetUsage(
      {
        organizationId: orgId,
        assetId: entry.assetId,
        targetType: 'lesson',
        targetId: lessonId,
        slotType,
        slotKey: null,
        position,
        createdByProfileId: actorId
      },
      client
    );
  }
}

interface LessonAssetChanges {
  videos?: ResolvedLessonVideo[];
  documents?: ResolvedLessonDocument[];
  uploadedSlides?: UploadedSlide[];
}

function lessonWriteOptions(orgId: string, actorId: string, changes: LessonAssetChanges): LessonWriteOptions {
  const slots: [LessonAssetSlot, { assetId?: string }[] | undefined][] = [
    ['lesson_video', changes.videos],
    ['lesson_document', changes.documents],
    ['lesson_slide', changes.uploadedSlides]
  ];
  const changed = slots.filter((slot): slot is [LessonAssetSlot, { assetId?: string }[]] => Boolean(slot[1]));
  if (changed.length === 0) return { actorProfileId: actorId };

  const persistRelated: LessonWriteOptions['persistRelated'] = async (lesson, client) => {
    for (const [slotType, entries] of changed) {
      await recordLessonAssetUsage(orgId, actorId, lesson.id, slotType, entries, client);
    }
  };

  return { actorProfileId: actorId, persistRelated };
}

export async function createPublicApiLessonService(
  orgId: string,
  actorId: string | null,
  params: TPublicApiCourseParam,
  payload: TPublicApiCreateLesson
) {
  assertAutomationActor(actorId);
  await assertCourseBelongsToOrganization(orgId, params.courseId);

  const videos = payload.videos?.length ? await resolveLessonVideos(orgId, actorId, payload.videos) : undefined;

  const writeOptions = lessonWriteOptions(orgId, actorId, { videos });
  const lesson = await createLesson(
    params.courseId,
    {
      title: payload.title,
      courseId: params.courseId,
      order: payload.order,
      sectionId: payload.sectionId,
      isUnlocked: payload.isUnlocked,
      public: payload.public,
      ...(videos ? { videos } : {})
    },
    writeOptions
  );

  return lesson;
}

function resolveSlideLinks(slideUrls: string[]): LessonSlide[] {
  const linked = slideUrls.map((url) => ({ url, slide: createSlideEmbed(url) }));
  const unsupported = linked.filter((item) => !item.slide).map((item) => item.url);
  if (unsupported.length > 0) {
    throw new AppError(
      `These links are not from a supported slide platform: ${unsupported.join(', ')}`,
      ErrorCodes.VALIDATION_ERROR,
      400,
      'slideUrls'
    );
  }

  return linked.flatMap((item) => (item.slide ? [item.slide] : []));
}

/** Replaces the uploaded files, the linked decks, or both, keeping whichever the payload leaves out. */
async function resolvePublicApiLessonSlides(
  orgId: string,
  lessonId: string,
  payload: Pick<TPublicApiUpdateLesson, 'slideUrls' | 'slideFiles'>
): Promise<{ slides: LessonSlide[]; uploadedSlides?: UploadedSlide[] } | undefined> {
  if (!payload.slideUrls && !payload.slideFiles) return undefined;

  const lesson = await getLessonById(lessonId);
  const current = resolveLessonSlides(lesson?.slides, lesson?.slideUrl);
  const uploadedSlides = payload.slideFiles ? await resolveLessonSlideFiles(orgId, payload.slideFiles) : undefined;
  const linked = payload.slideUrls
    ? resolveSlideLinks(payload.slideUrls)
    : current.filter((slide) => !isUploadedSlide(slide));

  return {
    slides: [...(uploadedSlides ?? current.filter(isUploadedSlide)), ...linked],
    uploadedSlides
  };
}

export async function updatePublicApiLessonService(
  orgId: string,
  actorId: string | null,
  params: TPublicApiLessonParam,
  payload: TPublicApiUpdateLesson
) {
  assertAutomationActor(actorId);
  await assertCourseBelongsToOrganization(orgId, params.courseId);
  await assertLessonBelongsToCourse(params.courseId, params.lessonId);

  const videos = payload.videos ? await resolveLessonVideos(orgId, actorId, payload.videos) : undefined;

  const documents = payload.documents ? await resolveLessonDocuments(orgId, payload.documents) : undefined;
  const slideChange = await resolvePublicApiLessonSlides(orgId, params.lessonId, payload);

  const writeOptions = lessonWriteOptions(orgId, actorId, {
    videos,
    documents,
    uploadedSlides: slideChange?.uploadedSlides
  });
  const lesson = await updateLessonService(
    params.lessonId,
    {
      title: payload.title,
      order: payload.order,
      isUnlocked: payload.isUnlocked,
      public: payload.public,
      completionPolicy: payload.completionPolicy,
      videoWatchThreshold: payload.videoWatchThreshold,
      practiceScenarioId: payload.practiceScenarioId,
      practicePassScore: payload.practicePassScore,
      ...(videos ? { videos } : {}),
      ...(documents ? { documents } : {}),
      ...(slideChange ? { slides: slideChange.slides } : {})
    },
    writeOptions
  );

  return lesson;
}
