import { and, asc, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db, type DbOrTxClient } from '@db/drizzle';
import * as schema from '@db/schema';
import { TRAINING_COLLECTION_PICKER_PAGE_SIZE, type TTrainingCollection } from '@cio/utils/validation/course';
import { courseLearningMembershipSql, courseLibraryCatalogSql, courseLibraryVisibilitySql } from './library';

const collection = schema.trainingCollection;
const item = schema.trainingCollectionCourse;
const course = schema.course;
const group = schema.group;
const savedCollection = schema.trainingCollectionSave;

export async function getActiveCollectionEmployeeId(
  organizationId: string,
  profileId: string,
  client: DbOrTxClient = db
) {
  const [row] = await client
    .select({ id: schema.employee.id })
    .from(schema.employee)
    .innerJoin(schema.organizationmember, eq(schema.organizationmember.id, schema.employee.memberId))
    .where(
      and(
        eq(schema.employee.organizationId, organizationId),
        eq(schema.employee.status, 'ACTIVE'),
        eq(schema.organizationmember.organizationId, organizationId),
        eq(schema.organizationmember.profileId, profileId),
        eq(schema.organizationmember.status, 'ACTIVE')
      )
    )
    .limit(1);
  return row?.id ?? null;
}

export async function listPublishedTrainingCollections(
  organizationId: string,
  profileId: string,
  employeeId: string | null,
  client: DbOrTxClient = db,
  collectionId?: string
) {
  return client
    .select({
      id: collection.id,
      title: collection.title,
      description: collection.description,
      saved: sql<boolean>`${savedCollection.collectionId} is not null`,
      courseId: course.id,
      courseTitle: course.title
    })
    .from(collection)
    .innerJoin(item, eq(item.collectionId, collection.id))
    .innerJoin(course, eq(course.id, item.courseId))
    .innerJoin(group, eq(group.id, course.groupId))
    .leftJoin(
      savedCollection,
      and(eq(savedCollection.collectionId, collection.id), employeeId ? eq(savedCollection.employeeId, employeeId) : sql`false`)
    )
    .where(
      and(
        eq(collection.organizationId, organizationId),
        eq(collection.published, true),
        collectionId ? eq(collection.id, collectionId) : undefined,
        courseLibraryCatalogSql(organizationId),
        or(courseLibraryVisibilitySql(), courseLearningMembershipSql(profileId))
      )
    )
    .orderBy(desc(collection.createdAt), asc(collection.id), asc(item.position));
}

export async function setTrainingCollectionSave(
  employeeId: string,
  collectionId: string,
  saved: boolean,
  client: DbOrTxClient
) {
  if (saved) {
    await client.insert(savedCollection).values({ employeeId, collectionId }).onConflictDoNothing();
    return;
  }

  await client
    .delete(savedCollection)
    .where(and(eq(savedCollection.employeeId, employeeId), eq(savedCollection.collectionId, collectionId)));
}

export async function listAuthorTrainingCollections(organizationId: string) {
  const tenantCourses = db
    .select({
      id: course.id,
      title: course.title,
      eligible: sql<boolean>`(${courseLibraryCatalogSql(organizationId)} and ${courseLibraryVisibilitySql()})`.as(
        'eligible'
      )
    })
    .from(course)
    .innerJoin(group, eq(group.id, course.groupId))
    .where(eq(group.organizationId, organizationId))
    .as('tenant_collection_courses');

  return db
    .select({
      collection: {
        id: collection.id,
        title: collection.title,
        description: collection.description,
        published: collection.published,
        revision: collection.revision,
        createdAt: collection.createdAt,
        updatedAt: collection.updatedAt
      },
      courseId: tenantCourses.id,
      courseTitle: tenantCourses.title,
      eligible: tenantCourses.eligible
    })
    .from(collection)
    .leftJoin(item, eq(item.collectionId, collection.id))
    .leftJoin(tenantCourses, eq(tenantCourses.id, item.courseId))
    .where(eq(collection.organizationId, organizationId))
    .orderBy(desc(collection.createdAt), asc(collection.id), asc(item.position));
}

export async function searchTrainingCollectionCourses(organizationId: string, search: string, page: number) {
  const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
  const rows = await db
    .select({ id: course.id, title: course.title })
    .from(course)
    .innerJoin(group, eq(group.id, course.groupId))
    .where(and(courseLibraryCatalogSql(organizationId), courseLibraryVisibilitySql(), ilike(course.title, pattern)))
    .orderBy(asc(course.title), asc(course.id))
    .limit(TRAINING_COLLECTION_PICKER_PAGE_SIZE + 1)
    .offset((page - 1) * TRAINING_COLLECTION_PICKER_PAGE_SIZE);
  return {
    courses: rows.slice(0, TRAINING_COLLECTION_PICKER_PAGE_SIZE),
    hasMore: rows.length > TRAINING_COLLECTION_PICKER_PAGE_SIZE && page < 1000
  };
}

export async function countTrainingCollections(organizationId: string, client: DbOrTxClient) {
  const [row] = await client.select({ total: count() }).from(collection).where(eq(collection.organizationId, organizationId));
  return row?.total ?? 0;
}

export async function lockEligibleCollectionCourses(organizationId: string, courseIds: string[], client: DbOrTxClient) {
  return client
    .select({ id: course.id })
    .from(course)
    .innerJoin(group, eq(group.id, course.groupId))
    .where(and(courseLibraryCatalogSql(organizationId), courseLibraryVisibilitySql(), inArray(course.id, courseIds)))
    .orderBy(asc(course.id))
    .for('update');
}

export async function getTrainingCollectionForUpdate(organizationId: string, collectionId: string, client: DbOrTxClient) {
  const [row] = await client
    .select()
    .from(collection)
    .where(and(eq(collection.organizationId, organizationId), eq(collection.id, collectionId)))
    .for('update');
  return row ?? null;
}

export async function insertTrainingCollection(
  organizationId: string,
  actorId: string,
  fields: TTrainingCollection,
  client: DbOrTxClient
) {
  const [row] = await client
    .insert(collection)
    .values({ organizationId, title: fields.title, description: fields.description, updatedBy: actorId })
    .returning({ id: collection.id });
  return row.id;
}

export async function replaceTrainingCollectionCourses(collectionId: string, courseIds: string[], client: DbOrTxClient) {
  const values = courseIds.map((courseId, index) => ({ collectionId, courseId, position: index + 1 }));
  await client.delete(item).where(eq(item.collectionId, collectionId));
  await client.insert(item).values(values);
}

export async function updateTrainingCollection(
  organizationId: string,
  collectionId: string,
  actorId: string,
  published: boolean,
  fields: Pick<TTrainingCollection, 'title' | 'description'> | undefined,
  client: DbOrTxClient
) {
  const revision = sql`${collection.revision} + 1`;
  const updatedAt = sql`now()`;
  await client
    .update(collection)
    .set({ ...fields, published, revision, updatedAt, updatedBy: actorId })
    .where(and(eq(collection.organizationId, organizationId), eq(collection.id, collectionId)));
}
