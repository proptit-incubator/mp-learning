import { db, type DbOrTxClient } from '@cio/db/drizzle';
import { getEmployeeAccess, lockEmployeeOrganization } from '@cio/db/queries/organization';
import {
  countTrainingCollections,
  getActiveCollectionEmployeeId,
  getTrainingCollectionForUpdate,
  insertTrainingCollection,
  listAuthorTrainingCollections,
  listPublishedTrainingCollections,
  lockEligibleCollectionCourses,
  replaceTrainingCollectionCourses,
  searchTrainingCollectionCourses,
  setTrainingCollectionSave,
  updateTrainingCollection
} from '@cio/db/queries/course/training-collection';
import {
  TRAINING_COLLECTION_LIMIT,
  type TTrainingCollection,
  type TTrainingCollectionUpdate
} from '@cio/utils/validation/course';
import { AppError, ErrorCodes } from '@api/utils/errors';

async function requireCollectionCurator(organizationId: string, actorId: string, client: DbOrTxClient = db) {
  const access = await getEmployeeAccess(organizationId, actorId, client);
  if (!access?.canManageCourses) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);
}

async function validateCollectionCourses(organizationId: string, courseIds: string[], client: DbOrTxClient) {
  const eligible = await lockEligibleCollectionCourses(organizationId, courseIds, client);
  if (eligible.length !== courseIds.length) {
    throw new AppError('Choose available courses', ErrorCodes.VALIDATION_ERROR, 400);
  }
}

export async function getPublishedCollections(organizationId: string, actorId: string) {
  const access = await getEmployeeAccess(organizationId, actorId);
  if (!access) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);

  const employeeId = await getActiveCollectionEmployeeId(organizationId, actorId);
  const rows = await listPublishedTrainingCollections(organizationId, actorId, employeeId);
  const canSave = employeeId !== null;
  const collections = new Map<
    string,
    { id: string; title: string; description: string; saved: boolean; canSave: boolean; courses: { id: string; title: string }[] }
  >();
  for (const { id, title, description, saved, courseId, courseTitle } of rows) {
    const entry = collections.get(id) ?? { id, title, description, saved, canSave, courses: [] };
    entry.courses.push({ id: courseId, title: courseTitle });
    collections.set(id, entry);
  }
  return Array.from(collections.values());
}

export async function setLearnerCollectionSaved(
  organizationId: string,
  actorId: string,
  collectionId: string,
  saved: boolean
) {
  return db.transaction(async (tx) => {
    await lockEmployeeOrganization(organizationId, tx);
    const employeeId = await getActiveCollectionEmployeeId(organizationId, actorId, tx);
    if (!employeeId) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);

    const current = await getTrainingCollectionForUpdate(organizationId, collectionId, tx);
    if (saved) {
      const visible = current?.published
        ? await listPublishedTrainingCollections(organizationId, actorId, employeeId, tx, collectionId)
        : [];
      if (!visible.length) throw new AppError('Collection not found', ErrorCodes.NOT_FOUND, 404);
    }

    if (current) await setTrainingCollectionSave(employeeId, collectionId, saved, tx);
    return { saved };
  });
}

export async function getAuthorCollections(organizationId: string, actorId: string) {
  await requireCollectionCurator(organizationId, actorId);
  const rows = await listAuthorTrainingCollections(organizationId);
  type Collection = (typeof rows)[number]['collection'];
  const collections = new Map<string, Collection & { courses: { id: string; title: string; eligible: boolean }[] }>();
  for (const { collection, courseId, courseTitle, eligible } of rows) {
    const entry = collections.get(collection.id) ?? { ...collection, courses: [] };
    if (courseId && courseTitle !== null) {
      entry.courses.push({ id: courseId, title: courseTitle, eligible: eligible === true });
    }
    collections.set(collection.id, entry);
  }
  return Array.from(collections.values());
}

export async function getCollectionCoursePicker(organizationId: string, actorId: string, search = '', page = 1) {
  await requireCollectionCurator(organizationId, actorId);
  return searchTrainingCollectionCourses(organizationId, search, page);
}

export async function createTrainingCollection(organizationId: string, actorId: string, fields: TTrainingCollection) {
  return db.transaction(async (tx) => {
    await requireCollectionCurator(organizationId, actorId, tx);
    await lockEmployeeOrganization(organizationId, tx);
    await requireCollectionCurator(organizationId, actorId, tx);
    const total = await countTrainingCollections(organizationId, tx);
    if (total >= TRAINING_COLLECTION_LIMIT) {
      throw new AppError('Collection limit reached', ErrorCodes.CONFLICT, 409);
    }

    await validateCollectionCourses(organizationId, fields.courseIds, tx);
    const id = await insertTrainingCollection(organizationId, actorId, fields, tx);
    await replaceTrainingCollectionCourses(id, fields.courseIds, tx);
    return { id };
  });
}

export async function changeTrainingCollection(
  organizationId: string,
  actorId: string,
  collectionId: string,
  update: TTrainingCollectionUpdate
) {
  return db.transaction(async (tx) => {
    await requireCollectionCurator(organizationId, actorId, tx);
    await lockEmployeeOrganization(organizationId, tx);
    await requireCollectionCurator(organizationId, actorId, tx);
    const current = await getTrainingCollectionForUpdate(organizationId, collectionId, tx);
    if (!current) throw new AppError('Collection not found', ErrorCodes.NOT_FOUND, 404);
    if (current.revision !== update.revision) {
      throw new AppError('Collection has changed', ErrorCodes.CONFLICT, 409);
    }

    if (update.action === 'unpublish') {
      await updateTrainingCollection(organizationId, collectionId, actorId, false, undefined, tx);
    } else {
      const { courseIds, title, description } = update.collection;
      await validateCollectionCourses(organizationId, courseIds, tx);
      await replaceTrainingCollectionCourses(collectionId, courseIds, tx);
      const published = update.action === 'publish' || current.published;
      await updateTrainingCollection(organizationId, collectionId, actorId, published, { title, description }, tx);
    }
    return { id: collectionId };
  });
}
