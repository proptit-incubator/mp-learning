import { and, asc, desc, eq, exists, gte, inArray, isNull, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';
import type {
  TPracticeAssignmentUpdate,
  TPracticeFollowUpStatus,
  TPracticeReviewChecklistItem
} from '@cio/utils/validation/practice';

const assignmentColumns = {
  id: schema.practiceAssignment.id,
  profileId: schema.practiceAssignment.profileId,
  scenarioId: schema.practiceAssignment.scenarioId,
  scenarioTitle: schema.practiceScenario.title,
  customerName: schema.practiceScenario.customerName,
  difficulty: schema.practiceScenario.difficulty,
  note: schema.practiceAssignment.note,
  dueDate: schema.practiceAssignment.dueDate,
  createdAt: schema.practiceAssignment.createdAt,
  assignedBy: schema.practiceAssignment.assignedBy,
  assignedByName: schema.profile.fullname
};

function directPracticeReports(orgId: string, actorId: string, client: DbOrTxClient) {
  const { employee, organizationmember } = schema;
  const managerIds = client
    .select({ id: employee.id })
    .from(employee)
    .innerJoin(organizationmember, eq(organizationmember.id, employee.memberId))
    .where(
      and(
        eq(employee.organizationId, orgId),
        eq(employee.status, 'ACTIVE'),
        eq(organizationmember.organizationId, orgId),
        eq(organizationmember.status, 'ACTIVE'),
        eq(organizationmember.profileId, actorId)
      )
    );

  return client
    .select({ profileId: organizationmember.profileId, fullname: employee.fullname })
    .from(employee)
    .innerJoin(organizationmember, eq(organizationmember.id, employee.memberId))
    .where(
      and(
        eq(employee.organizationId, orgId),
        eq(employee.status, 'ACTIVE'),
        eq(organizationmember.organizationId, orgId),
        eq(organizationmember.status, 'ACTIVE'),
        sql`${organizationmember.profileId} <> ${actorId}`,
        inArray(employee.managerId, managerIds)
      )
    );
}

export async function updateTeamPracticeAssignment(
  orgId: string,
  actorId: string,
  assignmentId: string,
  data: TPracticeAssignmentUpdate
) {
  const { practiceAssignment, practiceScenario } = schema;
  const reports = db.$with('practice_direct_reports').as(directPracticeReports(orgId, actorId, db));
  const directProfileIds = db.select({ profileId: reports.profileId }).from(reports);
  const matchingScenario = db
    .select({ id: practiceScenario.id })
    .from(practiceScenario)
    .where(and(eq(practiceScenario.id, practiceAssignment.scenarioId), eq(practiceScenario.organizationId, orgId)));

  try {
    const [updated] = await db
      .with(reports)
      .update(practiceAssignment)
      .set({ dueDate: data.dueDate, note: data.note })
      .where(
        and(
          eq(practiceAssignment.id, assignmentId),
          eq(practiceAssignment.organizationId, orgId),
          isNull(practiceAssignment.completedAt),
          inArray(practiceAssignment.profileId, directProfileIds),
          exists(matchingScenario)
        )
      )
      .returning({ id: practiceAssignment.id, dueDate: practiceAssignment.dueDate, note: practiceAssignment.note });

    return updated ?? null;
  } catch (error) {
    console.error('updateTeamPracticeAssignment error:', error);
    throw new Error('Failed to update team practice assignment');
  }
}

export async function listTeamPracticeFollowUp(
  orgId: string,
  actorId: string,
  status: TPracticeFollowUpStatus,
  requestedPage: number,
  limit: number
) {
  const { practiceAssignment, practiceScenario, practiceCall } = schema;
  const sourceCall = alias(practiceCall, 'source_call');
  const completedCall = alias(practiceCall, 'completed_call');
  const comparableCalls = sql`${practiceAssignment.completedAt} is not null
    and ${sourceCall.id} <> ${completedCall.id}`;
  const comparableScores = sql`${comparableCalls}
    and ${sourceCall.score} is not null and ${completedCall.score} is not null`;
  const sourceHasReview = sql`${sourceCall.reviewedAt} is not null
    and ${sourceCall.reviewedBy} is not null and ${sourceCall.reviewedBy} <> ${sourceCall.profileId}`;
  const completedHasReview = sql`${completedCall.reviewedAt} is not null
    and ${completedCall.reviewedBy} is not null and ${completedCall.reviewedBy} <> ${completedCall.profileId}`;
  const comparableReviews = sql`${comparableCalls} and ${sourceHasReview} and ${completedHasReview}`;
  const assignmentStatus = sql<TPracticeFollowUpStatus>`case
    when ${practiceAssignment.completedAt} is not null then 'completed'
    when ${practiceAssignment.dueDate} < (now() at time zone 'Asia/Ho_Chi_Minh')::date then 'overdue'
    else 'awaiting' end`;

  try {
    return await db.transaction(
      async (tx) => {
        const reports = tx.$with('practice_direct_reports').as(directPracticeReports(orgId, actorId, tx));
        const [report] = await tx.with(reports).select({ profileId: reports.profileId }).from(reports).limit(1);
        if (!report) return null;

        const assignments = tx.$with('team_practice_assignments').as(
          tx
            .select({
              id: practiceAssignment.id,
              fullname: reports.fullname,
              scenarioTitle: practiceScenario.title,
              note: practiceAssignment.note,
              dueDate: practiceAssignment.dueDate,
              createdAt: practiceAssignment.createdAt,
              completedAt: practiceAssignment.completedAt,
              sourceCallId: sql<string | null>`${sourceCall.id}`.as('source_call_id'),
              completedCallId: sql<string | null>`${completedCall.id}`.as('completed_call_id'),
              sourceCallScore: sql<number | null>`case when ${comparableScores} then ${sourceCall.score} end`.as(
                'source_call_score'
              ),
              completedCallScore: sql<number | null>`case when ${comparableScores} then ${completedCall.score} end`.as(
                'completed_call_score'
              ),
              sourceReviewed: sql<boolean | null>`case when ${comparableCalls} then ${sourceHasReview} end`.as(
                'source_reviewed'
              ),
              completedReviewed: sql<boolean | null>`case when ${comparableCalls} then ${completedHasReview} end`.as(
                'completed_reviewed'
              ),
              sourceReviewScore: sql<
                number | null
              >`case when ${comparableReviews} then ${sourceCall.reviewScore} end`.as('source_review_score'),
              completedReviewScore: sql<
                number | null
              >`case when ${comparableReviews} then ${completedCall.reviewScore} end`.as('completed_review_score'),
              sourceReviewChecklist: sql<
                TPracticeReviewChecklistItem[] | null
              >`case when ${comparableReviews} then ${sourceCall.reviewChecklist} end`.as('source_review_checklist'),
              completedReviewChecklist: sql<
                TPracticeReviewChecklistItem[] | null
              >`case when ${comparableReviews} then ${completedCall.reviewChecklist} end`.as(
                'completed_review_checklist'
              ),
              status: assignmentStatus.as('assignment_status')
            })
            .from(practiceAssignment)
            .innerJoin(reports, eq(reports.profileId, practiceAssignment.profileId))
            .innerJoin(
              practiceScenario,
              and(eq(practiceScenario.id, practiceAssignment.scenarioId), eq(practiceScenario.organizationId, orgId))
            )
            .leftJoin(
              sourceCall,
              and(
                eq(practiceAssignment.requiresFreshAttempt, true),
                eq(sourceCall.id, practiceAssignment.sourceCallId),
                eq(sourceCall.organizationId, orgId),
                eq(sourceCall.profileId, practiceAssignment.profileId),
                eq(sourceCall.scenarioId, practiceAssignment.scenarioId),
                eq(sourceCall.status, 'ENDED')
              )
            )
            .leftJoin(
              completedCall,
              and(
                eq(completedCall.id, practiceAssignment.completedCallId),
                eq(completedCall.organizationId, orgId),
                eq(completedCall.profileId, practiceAssignment.profileId),
                eq(completedCall.scenarioId, practiceAssignment.scenarioId),
                eq(completedCall.status, 'ENDED')
              )
            )
            .where(eq(practiceAssignment.organizationId, orgId))
        );
        const [counts] = await tx
          .with(reports, assignments)
          .select({
            awaiting: sql<number>`count(*) filter (where ${assignments.status} = 'awaiting')::int`,
            overdue: sql<number>`count(*) filter (where ${assignments.status} = 'overdue')::int`,
            completed: sql<number>`count(*) filter (where ${assignments.status} = 'completed')::int`
          })
          .from(assignments);
        const total = counts[status];
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const page = Math.min(requestedPage, totalPages);
        const rows = await tx
          .with(reports, assignments)
          .select()
          .from(assignments)
          .where(eq(assignments.status, status))
          .orderBy(
            status === 'completed' ? desc(assignments.completedAt) : sql`${assignments.dueDate} asc nulls last`,
            desc(assignments.createdAt),
            asc(assignments.id)
          )
          .limit(limit)
          .offset((page - 1) * limit);

        return { counts, rows, page, totalPages, total };
      },
      { isolationLevel: 'repeatable read', accessMode: 'read only' }
    );
  } catch (error) {
    console.error('listTeamPracticeFollowUp error:', error);
    throw new Error('Failed to list team practice assignments');
  }
}

/** Open assignments of the given people whose scenario is still published, soonest due first. */
export async function listOpenPracticeAssignments(orgId: string, profileIds: string[]) {
  if (!profileIds.length) return [];

  return db
    .select(assignmentColumns)
    .from(schema.practiceAssignment)
    .innerJoin(schema.practiceScenario, eq(schema.practiceScenario.id, schema.practiceAssignment.scenarioId))
    .leftJoin(schema.profile, eq(schema.profile.id, schema.practiceAssignment.assignedBy))
    .where(
      and(
        eq(schema.practiceAssignment.organizationId, orgId),
        inArray(schema.practiceAssignment.profileId, profileIds),
        isNull(schema.practiceAssignment.completedAt),
        isNull(schema.practiceScenario.deletedAt),
        eq(schema.practiceScenario.isPublished, true)
      )
    )
    .orderBy(sql`${schema.practiceAssignment.dueDate} ASC NULLS LAST`, asc(schema.practiceAssignment.createdAt));
}

export async function listMyOpenPracticeAssignments(orgId: string, profileId: string, limit: number) {
  const { employee, organizationmember, practiceAssignment, practiceScenario } = schema;
  const activeEmployee = db
    .select({ id: employee.id })
    .from(employee)
    .innerJoin(organizationmember, eq(organizationmember.id, employee.memberId))
    .where(
      and(
        eq(employee.organizationId, orgId),
        eq(employee.status, 'ACTIVE'),
        eq(organizationmember.organizationId, orgId),
        eq(organizationmember.profileId, profileId),
        eq(organizationmember.status, 'ACTIVE')
      )
    );

  try {
    return await db
      .select({
        scenarioId: practiceAssignment.scenarioId,
        scenarioTitle: practiceScenario.title,
        dueDate: practiceAssignment.dueDate,
        note: practiceAssignment.note
      })
      .from(practiceAssignment)
      .innerJoin(
        practiceScenario,
        and(eq(practiceScenario.id, practiceAssignment.scenarioId), eq(practiceScenario.organizationId, orgId))
      )
      .where(
        and(
          eq(practiceAssignment.organizationId, orgId),
          eq(practiceAssignment.profileId, profileId),
          isNull(practiceAssignment.completedAt),
          isNull(practiceScenario.deletedAt),
          eq(practiceScenario.isPublished, true),
          exists(activeEmployee)
        )
      )
      .orderBy(
        sql`${practiceAssignment.dueDate} asc nulls last`,
        asc(practiceAssignment.createdAt),
        asc(practiceAssignment.id)
      )
      .limit(limit);
  } catch (error) {
    console.error('listMyOpenPracticeAssignments error:', error);
    throw new Error('Failed to list own practice assignments');
  }
}

/** Assigns a scenario to people who have no open assignment of it. Returns how many were assigned. */
export async function createPracticeAssignments(
  orgId: string,
  scenarioId: string,
  profileIds: string[],
  assignedBy: string,
  note: string,
  dueDate: string | null,
  requiresFreshAttempt = false,
  sourceCallId: string | null = null
) {
  if (!profileIds.length) return 0;

  const rows = await db
    .insert(schema.practiceAssignment)
    .values(
      profileIds.map((profileId) => ({
        organizationId: orgId,
        scenarioId,
        profileId,
        assignedBy,
        note,
        dueDate,
        requiresFreshAttempt,
        sourceCallId: requiresFreshAttempt ? sourceCallId : null
      }))
    )
    .onConflictDoNothing()
    .returning({ id: schema.practiceAssignment.id });

  return rows.length;
}

export async function getPracticeAssignment(orgId: string, assignmentId: string) {
  const [row] = await db
    .select()
    .from(schema.practiceAssignment)
    .where(and(eq(schema.practiceAssignment.organizationId, orgId), eq(schema.practiceAssignment.id, assignmentId)))
    .limit(1);

  return row ?? null;
}

export async function deletePracticeAssignment(assignmentId: string) {
  await db.delete(schema.practiceAssignment).where(eq(schema.practiceAssignment.id, assignmentId));
}

/** Closes the person's open assignment of the scenario with the call that passed it. */
export async function completePracticeAssignment(
  scenarioId: string,
  profileId: string,
  callId: string,
  client: DbOrTxClient = db
) {
  const { practiceAssignment, practiceCall } = schema;
  const passingCall = client
    .select({ id: practiceCall.id })
    .from(practiceCall)
    .where(
      and(
        eq(practiceCall.id, callId),
        eq(practiceCall.organizationId, practiceAssignment.organizationId),
        eq(practiceCall.scenarioId, practiceAssignment.scenarioId),
        eq(practiceCall.profileId, practiceAssignment.profileId),
        eq(practiceCall.status, 'ENDED'),
        eq(practiceCall.passed, true),
        or(
          eq(practiceAssignment.requiresFreshAttempt, false),
          gte(practiceCall.startedAt, practiceAssignment.createdAt)
        )
      )
    );

  await client
    .update(practiceAssignment)
    .set({ completedAt: new Date().toISOString(), completedCallId: callId })
    .where(
      and(
        eq(practiceAssignment.scenarioId, scenarioId),
        eq(practiceAssignment.profileId, profileId),
        isNull(practiceAssignment.completedAt),
        exists(passingCall)
      )
    );
}

/** One person's history with each scenario: attempts, best score, and when they last passed it. */
export async function listPracticeScenarioProgress(orgId: string, profileId: string) {
  return db
    .select({
      scenarioId: schema.practiceCall.scenarioId,
      attempts: sql<number>`count(*)::int`,
      bestScore: sql<number | null>`max(coalesce(${schema.practiceCall.reviewScore}, ${schema.practiceCall.score}))`,
      lastPassedAt: sql<string | null>`max(${schema.practiceCall.endedAt}) filter (where ${schema.practiceCall.passed})`
    })
    .from(schema.practiceCall)
    .where(
      and(
        eq(schema.practiceCall.organizationId, orgId),
        eq(schema.practiceCall.profileId, profileId),
        eq(schema.practiceCall.status, 'ENDED')
      )
    )
    .groupBy(schema.practiceCall.scenarioId);
}

/** Ended calls of the given people since `since` that nobody has reviewed yet, newest first. */
export async function listUnreviewedPracticeCalls(orgId: string, profileIds: string[], since: string, limit: number) {
  if (!profileIds.length) return [];

  return db
    .select({
      id: schema.practiceCall.id,
      profileId: schema.practiceCall.profileId,
      learnerName: schema.profile.fullname,
      scenarioTitle: schema.practiceScenario.title,
      score: schema.practiceCall.score,
      passed: schema.practiceCall.passed,
      endedAt: schema.practiceCall.endedAt
    })
    .from(schema.practiceCall)
    .innerJoin(schema.practiceScenario, eq(schema.practiceScenario.id, schema.practiceCall.scenarioId))
    .innerJoin(schema.profile, eq(schema.profile.id, schema.practiceCall.profileId))
    .where(
      and(
        eq(schema.practiceCall.organizationId, orgId),
        inArray(schema.practiceCall.profileId, profileIds),
        eq(schema.practiceCall.status, 'ENDED'),
        isNull(schema.practiceCall.reviewedAt),
        sql`${schema.practiceCall.score} IS NOT NULL`,
        gte(schema.practiceCall.endedAt, since)
      )
    )
    .orderBy(desc(schema.practiceCall.endedAt))
    .limit(limit);
}
