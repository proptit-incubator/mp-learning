import { db, type DbOrTxClient } from '@cio/db/drizzle';
import {
  findQuickReferenceCourse,
  listLearnerQuickReferences,
  listQuickReferenceReviews,
  readLearnerQuickReference,
  readQuickReferenceAuthor,
  removeLearnerQuickReference,
  saveLearnerQuickReference,
  writeQuickReference
} from '@cio/db/queries/course/quick-reference';
import { getEmployeeAccess } from '@cio/db/queries/organization';
import type { TCourseQuickReferenceAction, TQuickReferenceReviewQuery } from '@cio/utils/validation/course';
import { AppError, ErrorCodes } from '@api/utils/errors';

type QuickReferenceScope = { courseId: string; organizationId: string; profileId: string };

export async function getLearnerQuickReferenceLibrary(organizationId: string, profileId: string, savedOnly = false) {
  return listLearnerQuickReferences(organizationId, profileId, savedOnly);
}

function missing() {
  return new AppError('Course not found', ErrorCodes.COURSE_NOT_FOUND, 404);
}

async function assertQuickReferenceManager(organizationId: string, profileId: string, client: DbOrTxClient = db) {
  const access = await getEmployeeAccess(organizationId, profileId, client);
  if (!access?.canManageCourses) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);
}

export async function getQuickReferenceReviewQueue(
  organizationId: string,
  profileId: string,
  query: TQuickReferenceReviewQuery
) {
  await assertQuickReferenceManager(organizationId, profileId);
  return listQuickReferenceReviews(organizationId, query);
}

async function assertAuthorAccess(scope: QuickReferenceScope, client: DbOrTxClient, lock = false) {
  const course = await findQuickReferenceCourse(scope.courseId, scope.organizationId, client, lock);
  if (!course) throw missing();

  await assertQuickReferenceManager(scope.organizationId, scope.profileId, client);
}

export async function getQuickReferenceAuthor(scope: QuickReferenceScope) {
  await assertAuthorAccess(scope, db);
  return readQuickReferenceAuthor(scope.courseId);
}

export async function updateQuickReferenceAuthor(scope: QuickReferenceScope, action: TCourseQuickReferenceAction) {
  return db.transaction(async (transaction) => {
    await assertAuthorAccess(scope, transaction, true);
    if (action.action === 'review') {
      const current = await readQuickReferenceAuthor(scope.courseId, transaction);
      if (!current.published || current.publishedRevision !== action.expectedRevision) {
        throw new AppError('Published quick reference changed', ErrorCodes.CONFLICT, 409);
      }
    }

    return writeQuickReference(scope.courseId, action, transaction);
  });
}

export async function getLearnerQuickReference(scope: QuickReferenceScope) {
  const result = await readLearnerQuickReference(scope.organizationId, scope.profileId, scope.courseId);
  if (!result) throw missing();

  return result;
}

export async function setLearnerQuickReferenceFavorite(scope: QuickReferenceScope, saved: boolean) {
  const { organizationId, profileId, courseId } = scope;
  if (saved) {
    const eligible = await saveLearnerQuickReference(organizationId, profileId, courseId);
    if (!eligible) throw missing();
  } else {
    await removeLearnerQuickReference(organizationId, profileId, courseId);
  }

  return { courseId, saved };
}
