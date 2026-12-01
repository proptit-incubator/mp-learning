import { and, asc, desc, eq, gte, inArray, isNull, sql } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db } from '@db/drizzle';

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

/** Assigns a scenario to people who have no open assignment of it. Returns how many were assigned. */
export async function createPracticeAssignments(
  orgId: string,
  scenarioId: string,
  profileIds: string[],
  assignedBy: string,
  note: string,
  dueDate: string | null
) {
  if (!profileIds.length) return 0;

  const rows = await db
    .insert(schema.practiceAssignment)
    .values(
      profileIds.map((profileId) => ({ organizationId: orgId, scenarioId, profileId, assignedBy, note, dueDate }))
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
export async function completePracticeAssignment(scenarioId: string, profileId: string, callId: string) {
  await db
    .update(schema.practiceAssignment)
    .set({ completedAt: new Date().toISOString(), completedCallId: callId })
    .where(
      and(
        eq(schema.practiceAssignment.scenarioId, scenarioId),
        eq(schema.practiceAssignment.profileId, profileId),
        isNull(schema.practiceAssignment.completedAt)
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

/** One person's ended calls on one scenario: how many, and the best reviewed-or-AI score among them. */
export async function getPracticeScenarioProgressForProfile(scenarioId: string, profileId: string) {
  const [row] = await db
    .select({
      attempts: sql<number>`count(*)::int`,
      bestScore: sql<number | null>`max(coalesce(${schema.practiceCall.reviewScore}, ${schema.practiceCall.score}))`
    })
    .from(schema.practiceCall)
    .where(
      and(
        eq(schema.practiceCall.scenarioId, scenarioId),
        eq(schema.practiceCall.profileId, profileId),
        eq(schema.practiceCall.status, 'ENDED')
      )
    );

  return { attempts: row?.attempts ?? 0, bestScore: row?.bestScore ?? null };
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
