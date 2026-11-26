import { randomUUID } from 'node:crypto';
import { and, eq, sql, type SQL } from 'drizzle-orm';
import { ROLE } from '@cio/utils/constants';
import { db, type DbOrTxClient } from '@db/drizzle';
import { course, courseQuickReference, group } from '@db/schema';
import type {
  TCourseQuickReference,
  TCourseQuickReferenceAction,
  TQuickReferenceReviewQuery
} from '@cio/utils/validation/course';
import { foldVietnamese, VIETNAMESE_ACCENTED, VIETNAMESE_PLAIN } from '@cio/utils/functions/vietnamese';
import { enrollmentInForceSql } from './enrollment';

const QUICK_REFERENCE_LIBRARY_LIMIT = 100;
const QUICK_REFERENCE_SEARCH_LIMIT = 5;
const QUICK_REFERENCE_REVIEW_PAGE_SIZE = 20;

const publishedReviewFields = {
  publishedAt: courseQuickReference.publishedAt,
  reviewedAt: courseQuickReference.reviewedAt,
  reviewDueDate: courseQuickReference.reviewDueDate
};

const emptyReview = { publishedAt: null, reviewedAt: null, reviewDueDate: null };

export async function listQuickReferenceReviews(organizationId: string, query: TQuickReferenceReviewQuery) {
  const { filter, page } = query;
  const today = sql`(current_timestamp at time zone 'Asia/Ho_Chi_Minh')::date`;
  const due = sql`qr.review_due_date`;
  const filters = {
    work: sql`and ${due} <= ${today} + 30`,
    overdue: sql`and ${due} < ${today}`,
    unscheduled: sql`and ${due} is null`,
    all: sql``
  };
  const rows = await db.execute<{
    courseId: string;
    courseTitle: string;
    title: string;
    reviewDueDate: string | null;
    status: 'overdue' | 'today' | 'soon' | 'later' | 'unscheduled';
  }>(sql`
    select c.id "courseId", c.title "courseTitle", qr.published->>'title' title,
      ${due}::text "reviewDueDate",
      case when ${due} is null then 'unscheduled'
        when ${due} < ${today} then 'overdue'
        when ${due} = ${today} then 'today'
        when ${due} <= ${today} + 30 then 'soon'
        else 'later' end status
    from course c
    join "group" g on g.id = c.group_id
    join course_quick_reference qr on qr.course_id = c.id
    where g.organization_id = ${organizationId}
      and c.status = 'ACTIVE' and c.is_published and not c.is_template and not c.public_for_all
      and qr.published is not null
      and not exists (select 1 from course other where other.group_id = g.id and other.id <> c.id)
      ${filters[filter]}
    order by ${due} asc nulls last, lower(c.title), c.id
    limit ${QUICK_REFERENCE_REVIEW_PAGE_SIZE + 1}
    offset ${(page - 1) * QUICK_REFERENCE_REVIEW_PAGE_SIZE}
  `);

  return {
    items: rows.slice(0, QUICK_REFERENCE_REVIEW_PAGE_SIZE),
    hasMore: rows.length > QUICK_REFERENCE_REVIEW_PAGE_SIZE
  };
}

function serializeReview(row: {
  publishedAt: Date | string | null;
  reviewedAt: Date | string | null;
  reviewDueDate: string | null;
}) {
  return {
    publishedAt: row.publishedAt ? new Date(row.publishedAt).toISOString() : null,
    reviewedAt: row.reviewedAt ? new Date(row.reviewedAt).toISOString() : null,
    reviewDueDate: row.reviewDueDate
  };
}

function learnerQuickReferenceScope(organizationId: string, profileId: string, includeUnpublished = false) {
  return sql`
    from course c
    join "group" g on g.id = c.group_id
    ${includeUnpublished ? sql`left join` : sql`join`} course_quick_reference qr on qr.course_id = c.id
    where g.organization_id = ${organizationId}
      and c.status = 'ACTIVE' and c.is_published and not c.is_template and not c.public_for_all
      ${includeUnpublished ? sql`` : sql`and qr.published is not null`}
      and not exists (select 1 from course other where other.group_id = g.id and other.id <> c.id)
      and exists (
        select 1
        from groupmember gm
        join organizationmember om on om.organization_id = g.organization_id and om.profile_id = gm.profile_id
          and om.status = 'ACTIVE'
        join employee e on e.member_id = om.id and e.organization_id = g.organization_id and e.status = 'ACTIVE'
        join course_enrollment ce on ce.course_id = c.id and ce.employee_id = e.id and ${enrollmentInForceSql('ce')}
        where gm.group_id = g.id and gm.profile_id = ${profileId} and gm.role_id = ${ROLE.STUDENT}
      )
  `;
}

function favoriteExists(organizationId: string, profileId: string) {
  return sql`exists (
    select 1 from quick_reference_favorite f
    where f.organization_id = ${organizationId} and f.profile_id = ${profileId} and f.course_id = c.id
  )`;
}

export async function listLearnerQuickReferences(organizationId: string, profileId: string, savedOnly = false) {
  const saved = favoriteExists(organizationId, profileId);
  const rows = await db.execute<{
    courseId: string;
    courseTitle: string;
    card: TCourseQuickReference;
    saved: boolean;
    publishedAt: Date | string | null;
    reviewedAt: Date | string | null;
    reviewDueDate: string | null;
  }>(sql`
    select c.id "courseId", c.title "courseTitle", qr.published card, ${saved} saved,
      qr.published_at "publishedAt", qr.reviewed_at "reviewedAt", qr.review_due_date::text "reviewDueDate"
    ${learnerQuickReferenceScope(organizationId, profileId)}
      ${savedOnly ? sql`and ${saved}` : sql``}
    order by lower(qr.published->>'title'), lower(c.title), c.id
    limit ${QUICK_REFERENCE_LIBRARY_LIMIT + 1}
  `);
  return {
    items: rows.slice(0, QUICK_REFERENCE_LIBRARY_LIMIT).map(({ courseId, courseTitle, card, saved, ...review }) => ({
      courseId,
      courseTitle,
      card,
      saved,
      ...serializeReview(review)
    })),
    limited: rows.length > QUICK_REFERENCE_LIBRARY_LIMIT
  };
}

export async function readLearnerQuickReference(organizationId: string, profileId: string, courseId: string) {
  const saved = favoriteExists(organizationId, profileId);
  const [row] = await db.execute<{
    card: TCourseQuickReference | null;
    saved: boolean;
    publishedAt: Date | string | null;
    reviewedAt: Date | string | null;
    reviewDueDate: string | null;
  }>(sql`
    select qr.published card, (qr.published is not null and ${saved}) saved,
      qr.published_at "publishedAt", qr.reviewed_at "reviewedAt", qr.review_due_date::text "reviewDueDate"
    ${learnerQuickReferenceScope(organizationId, profileId, true)}
      and c.id = ${courseId}
    limit 1
  `);
  if (!row) return null;

  const { card, saved: isSaved, ...review } = row;
  return { card, saved: isSaved, ...(card ? serializeReview(review) : emptyReview) };
}

export async function saveLearnerQuickReference(organizationId: string, profileId: string, courseId: string) {
  const [row] = await db.execute<{ eligible: boolean }>(sql`
    with eligible as (
      select c.id
      ${learnerQuickReferenceScope(organizationId, profileId)}
        and c.id = ${courseId}
    ), inserted as (
      insert into quick_reference_favorite (organization_id, profile_id, course_id)
      select ${organizationId}, ${profileId}, id from eligible
      on conflict (organization_id, profile_id, course_id) do nothing
    )
    select exists (select 1 from eligible) eligible
  `);
  return row?.eligible === true;
}

export async function removeLearnerQuickReference(organizationId: string, profileId: string, courseId: string) {
  await db.execute(sql`
    delete from quick_reference_favorite
    where organization_id = ${organizationId} and profile_id = ${profileId} and course_id = ${courseId}
  `);
}

function folded(column: SQL) {
  return sql`lower(translate(normalize(coalesce(${column}, '')), ${VIETNAMESE_ACCENTED}, ${VIETNAMESE_PLAIN}))`;
}

export async function searchLearnerQuickReferences(
  organizationId: string,
  profileId: string,
  search: string,
  limit: number
) {
  if (search.length > 200) return [];

  const terms = [...new Set(foldVietnamese(search.trim()).split(/\s+/).filter(Boolean))];
  if (!terms.length) return [];

  const patterns = terms.map((term) => `%${term.replace(/[\\%_]/g, '\\$&')}%`);
  const title = folded(sql`qr.published->>'title'`);
  const content = folded(sql`concat_ws(' ', qr.published->>'title', c.title, qr.published->>'context',
    (select string_agg(step, ' ') from jsonb_array_elements_text(qr.published->'steps') as steps(step))
  )`);
  const titleMatches = patterns.map((pattern) => sql`${title} like ${pattern}`);
  const contentMatches = patterns.map((pattern) => sql`${content} like ${pattern}`);

  const rows = await db.execute<{ courseId: string; courseTitle: string; title: string }>(sql`
    select c.id "courseId", c.title "courseTitle", qr.published->>'title' title
    ${learnerQuickReferenceScope(organizationId, profileId)}
      and (${sql.join(contentMatches, sql` and `)})
    order by case when (${sql.join(titleMatches, sql` and `)}) then 0
      when (${sql.join(titleMatches, sql` or `)}) then 1 else 2 end,
      ${title}, lower(c.title), c.id
    limit ${Math.min(limit, QUICK_REFERENCE_SEARCH_LIMIT)}
  `);
  return rows.map(({ courseId, courseTitle, title }) => ({ courseId, courseTitle, title }));
}

export async function findQuickReferenceCourse(
  courseId: string,
  organizationId: string,
  client: DbOrTxClient = db,
  lock = false
) {
  const query = client
    .select({ id: course.id })
    .from(course)
    .innerJoin(group, eq(group.id, course.groupId))
    .where(
      and(
        eq(course.id, courseId),
        eq(group.organizationId, organizationId),
        eq(course.status, 'ACTIVE'),
        eq(course.publicForAll, false),
        eq(course.isTemplate, false)
      )
    );
  const [row] = lock ? await query.for('update', { of: course }) : await query;
  return row ?? null;
}

export async function readQuickReferenceAuthor(courseId: string, client: DbOrTxClient = db) {
  const [row] = await client
    .select({
      draft: courseQuickReference.draft,
      published: courseQuickReference.published,
      draftReviewDueDate: courseQuickReference.draftReviewDueDate,
      publishedRevision: courseQuickReference.publishedRevision,
      ...publishedReviewFields
    })
    .from(courseQuickReference)
    .where(eq(courseQuickReference.courseId, courseId));
  if (!row) {
    return { draft: null, published: null, draftReviewDueDate: null, publishedRevision: null, ...emptyReview };
  }

  return { ...row, ...serializeReview(row) };
}

export async function readPublishedQuickReference(courseId: string, client: DbOrTxClient = db) {
  const [row] = await client
    .select({ published: courseQuickReference.published, ...publishedReviewFields })
    .from(courseQuickReference)
    .where(eq(courseQuickReference.courseId, courseId));
  return { card: row?.published ?? null, ...(row?.published ? serializeReview(row) : emptyReview) };
}

export async function writeQuickReference(
  courseId: string,
  action: TCourseQuickReferenceAction,
  client: DbOrTxClient
) {
  if (action.action === 'unpublish') {
    await client
      .update(courseQuickReference)
      .set({ published: null, publishedRevision: null, ...emptyReview })
      .where(eq(courseQuickReference.courseId, courseId));
    return readQuickReferenceAuthor(courseId, client);
  }

  if (action.action === 'review') {
    const reviewedAt = new Date();
    const publishedRevision = randomUUID();
    await client
      .update(courseQuickReference)
      .set({ reviewedAt, reviewDueDate: action.reviewDueDate, publishedRevision })
      .where(eq(courseQuickReference.courseId, courseId));
    return readQuickReferenceAuthor(courseId, client);
  }

  const draft = action.card;
  const draftReviewDueDate = action.reviewDueDate ?? null;
  const draftChanges = { draft, draftReviewDueDate };
  const now = new Date();
  const publicationChanges = action.action === 'publish'
    ? { published: draft, publishedAt: now, reviewedAt: now, reviewDueDate: draftReviewDueDate, publishedRevision: randomUUID() }
    : {};
  const changes = { ...draftChanges, ...publicationChanges };
  await client
    .insert(courseQuickReference)
    .values({ courseId, ...changes })
    .onConflictDoUpdate({ target: courseQuickReference.courseId, set: changes });
  return readQuickReferenceAuthor(courseId, client);
}
