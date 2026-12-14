import type { TJobPosting } from '@db/types';
import { and, asc, desc, eq, gte, inArray, isNull, or, sql } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db } from '@db/drizzle';

export type JobPostingValues = Pick<
  TJobPosting,
  | 'jobRoleId'
  | 'title'
  | 'description'
  | 'department'
  | 'location'
  | 'employmentType'
  | 'openings'
  | 'closesAt'
  | 'status'
  | 'publishedAt'
>;

const postingColumns = {
  id: schema.jobPosting.id,
  jobRoleId: schema.jobPosting.jobRoleId,
  title: schema.jobPosting.title,
  description: schema.jobPosting.description,
  department: schema.jobPosting.department,
  location: schema.jobPosting.location,
  employmentType: schema.jobPosting.employmentType,
  openings: schema.jobPosting.openings,
  closesAt: schema.jobPosting.closesAt,
  status: schema.jobPosting.status,
  publishedAt: schema.jobPosting.publishedAt,
  createdAt: schema.jobPosting.createdAt,
  updatedAt: schema.jobPosting.updatedAt,
  roleName: schema.jobRole.name,
  roleImageUrl: schema.jobRole.imageUrl,
  salaryMin: schema.jobRole.salaryMin,
  salaryMax: schema.jobRole.salaryMax
};

const activeApplicationCount = sql<number>`count(${schema.jobApplication.id}) filter (where ${schema.jobApplication.status} <> 'WITHDRAWN')::int`;
const pendingApplicationCount = sql<number>`count(${schema.jobApplication.id}) filter (where ${schema.jobApplication.status} in ('SUBMITTED', 'REVIEWING'))::int`;

/** Every posting of the organization with its role and how many live and undecided applications it has, newest first. */
export async function listJobPostings(orgId: string, status?: string) {
  return db
    .select({
      ...postingColumns,
      applicationCount: activeApplicationCount,
      pendingApplicationCount
    })
    .from(schema.jobPosting)
    .innerJoin(schema.jobRole, eq(schema.jobRole.id, schema.jobPosting.jobRoleId))
    .leftJoin(schema.jobApplication, eq(schema.jobApplication.postingId, schema.jobPosting.id))
    .where(and(eq(schema.jobPosting.organizationId, orgId), status ? eq(schema.jobPosting.status, status) : undefined))
    .groupBy(schema.jobPosting.id, schema.jobRole.id)
    .orderBy(desc(schema.jobPosting.createdAt));
}

/** OPEN postings whose closing date is `today` or later (or unset), most recently published first. */
export async function listOpenJobPostings(orgId: string, today: string) {
  return db
    .select(postingColumns)
    .from(schema.jobPosting)
    .innerJoin(schema.jobRole, eq(schema.jobRole.id, schema.jobPosting.jobRoleId))
    .where(
      and(
        eq(schema.jobPosting.organizationId, orgId),
        eq(schema.jobPosting.status, 'OPEN'),
        or(isNull(schema.jobPosting.closesAt), gte(schema.jobPosting.closesAt, today))
      )
    )
    .orderBy(desc(schema.jobPosting.publishedAt), asc(schema.jobPosting.title));
}

export async function getJobPosting(orgId: string, postingId: string) {
  const [row] = await db
    .select(postingColumns)
    .from(schema.jobPosting)
    .innerJoin(schema.jobRole, eq(schema.jobRole.id, schema.jobPosting.jobRoleId))
    .where(and(eq(schema.jobPosting.organizationId, orgId), eq(schema.jobPosting.id, postingId)))
    .limit(1);

  return row ?? null;
}

export async function insertJobPosting(orgId: string, createdBy: string, values: JobPostingValues) {
  const [row] = await db
    .insert(schema.jobPosting)
    .values({ organizationId: orgId, createdBy, ...values })
    .returning();

  return row;
}

export async function updateJobPosting(orgId: string, postingId: string, values: Partial<JobPostingValues>) {
  const [row] = await db
    .update(schema.jobPosting)
    .set({ ...values, updatedAt: new Date().toISOString() })
    .where(and(eq(schema.jobPosting.organizationId, orgId), eq(schema.jobPosting.id, postingId)))
    .returning();

  return row ?? null;
}

/** Deletes a posting with its applications. Resolves false when the posting does not exist. */
export async function deleteJobPosting(orgId: string, postingId: string) {
  const rows = await db
    .delete(schema.jobPosting)
    .where(and(eq(schema.jobPosting.organizationId, orgId), eq(schema.jobPosting.id, postingId)))
    .returning({ id: schema.jobPosting.id });

  return rows.length > 0;
}

/** One person's applications to the given postings. */
export async function listProfileJobApplications(profileId: string, postingIds: string[]) {
  if (!postingIds.length) return [];

  return db
    .select()
    .from(schema.jobApplication)
    .where(and(eq(schema.jobApplication.profileId, profileId), inArray(schema.jobApplication.postingId, postingIds)));
}

/**
 * Submits an application, or resubmits one the person withdrew. Resolves null when the person already has an
 * application in any other status.
 */
export async function submitJobApplication(postingId: string, profileId: string, note: string) {
  const now = new Date().toISOString();
  const [row] = await db
    .insert(schema.jobApplication)
    .values({ postingId, profileId, note })
    .onConflictDoUpdate({
      target: [schema.jobApplication.postingId, schema.jobApplication.profileId],
      set: { note, status: 'SUBMITTED', reviewedBy: null, createdAt: now, updatedAt: now },
      setWhere: eq(schema.jobApplication.status, 'WITHDRAWN')
    })
    .returning();

  return row ?? null;
}

/** Withdraws a person's undecided application. Resolves null when there is none to withdraw. */
export async function withdrawJobApplication(postingId: string, profileId: string) {
  const [row] = await db
    .update(schema.jobApplication)
    .set({ status: 'WITHDRAWN', updatedAt: new Date().toISOString() })
    .where(
      and(
        eq(schema.jobApplication.postingId, postingId),
        eq(schema.jobApplication.profileId, profileId),
        inArray(schema.jobApplication.status, ['SUBMITTED', 'REVIEWING'])
      )
    )
    .returning();

  return row ?? null;
}

/** A posting's applications with who applied and the job they hold now, oldest first. */
export async function listPostingApplications(orgId: string, postingId: string) {
  return db
    .select({
      id: schema.jobApplication.id,
      profileId: schema.jobApplication.profileId,
      note: schema.jobApplication.note,
      status: schema.jobApplication.status,
      createdAt: schema.jobApplication.createdAt,
      updatedAt: schema.jobApplication.updatedAt,
      fullname: sql<string>`coalesce(${schema.employee.fullname}, ${schema.profile.fullname})`,
      email: sql<string | null>`coalesce(${schema.employee.email}, ${schema.profile.email})`,
      avatarUrl: schema.profile.avatarUrl,
      employeeCode: schema.employee.employeeCode,
      jobTitle: schema.employee.jobTitle,
      currentRoleName: schema.jobRole.name
    })
    .from(schema.jobApplication)
    .innerJoin(schema.profile, eq(schema.profile.id, schema.jobApplication.profileId))
    .leftJoin(
      schema.organizationmember,
      and(
        eq(schema.organizationmember.profileId, schema.jobApplication.profileId),
        eq(schema.organizationmember.organizationId, orgId)
      )
    )
    .leftJoin(schema.employee, eq(schema.employee.memberId, schema.organizationmember.id))
    .leftJoin(schema.jobRole, eq(schema.jobRole.id, schema.employee.jobRoleId))
    .where(eq(schema.jobApplication.postingId, postingId))
    .orderBy(asc(schema.jobApplication.createdAt));
}

/** Records a reviewer's decision on a live application. Resolves null when it is missing or withdrawn. */
export async function updateJobApplicationStatus(
  postingId: string,
  applicationId: string,
  status: string,
  reviewedBy: string
) {
  const [row] = await db
    .update(schema.jobApplication)
    .set({ status, reviewedBy, updatedAt: new Date().toISOString() })
    .where(
      and(
        eq(schema.jobApplication.postingId, postingId),
        eq(schema.jobApplication.id, applicationId),
        sql`${schema.jobApplication.status} <> 'WITHDRAWN'`
      )
    )
    .returning();

  return row ?? null;
}
