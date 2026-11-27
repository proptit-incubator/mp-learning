import type { TNewPracticeCall, TNewPracticeScenario, TPracticeCall, TPracticeScenario } from '@db/types';
import { and, asc, avg, count, desc, eq, exists, isNotNull, isNull, lt, ne, or, sql } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db, type DbOrTxClient, type TxClient } from '@db/drizzle';

const learnerScenarioColumns = {
  id: schema.practiceScenario.id,
  title: schema.practiceScenario.title,
  summary: schema.practiceScenario.summary,
  topic: schema.practiceScenario.topic,
  difficulty: schema.practiceScenario.difficulty,
  customerName: schema.practiceScenario.customerName,
  persona: schema.practiceScenario.persona,
  objective: schema.practiceScenario.objective,
  tip: schema.practiceScenario.tip
};

const callSummaryColumns = {
  id: schema.practiceCall.id,
  scenarioId: schema.practiceCall.scenarioId,
  scenarioTitle: schema.practiceScenario.title,
  customerName: schema.practiceScenario.customerName,
  difficulty: schema.practiceScenario.difficulty,
  status: schema.practiceCall.status,
  score: schema.practiceCall.score,
  passed: schema.practiceCall.passed,
  reviewScore: schema.practiceCall.reviewScore,
  reviewedAt: schema.practiceCall.reviewedAt,
  startedAt: schema.practiceCall.startedAt,
  durationSeconds: schema.practiceCall.durationSeconds
};

const organizationCallSummaryColumns = {
  ...callSummaryColumns,
  profileId: schema.practiceCall.profileId,
  learnerName: schema.profile.fullname,
  learnerEmail: schema.profile.email
};

function activeScenario(orgId: string) {
  return and(eq(schema.practiceScenario.organizationId, orgId), isNull(schema.practiceScenario.deletedAt));
}

export async function listPublishedPracticeScenarios(orgId: string) {
  try {
    return await db
      .select(learnerScenarioColumns)
      .from(schema.practiceScenario)
      .where(and(activeScenario(orgId), eq(schema.practiceScenario.isPublished, true)))
      .orderBy(asc(schema.practiceScenario.createdAt));
  } catch (error) {
    console.error('listPublishedPracticeScenarios error:', error);
    throw new Error('Failed to list practice scenarios');
  }
}

/** Every scenario an organization has not deleted, with how often learners practised it and their average score. */
export async function listPracticeScenariosWithStats(orgId: string) {
  try {
    return await db
      .select({
        scenario: schema.practiceScenario,
        callCount: count(schema.practiceCall.id),
        averageScore: avg(schema.practiceCall.score)
      })
      .from(schema.practiceScenario)
      .leftJoin(schema.practiceCall, eq(schema.practiceCall.scenarioId, schema.practiceScenario.id))
      .where(activeScenario(orgId))
      .groupBy(schema.practiceScenario.id)
      .orderBy(asc(schema.practiceScenario.createdAt));
  } catch (error) {
    console.error('listPracticeScenariosWithStats error:', error);
    throw new Error('Failed to list practice scenarios');
  }
}

export async function getPracticeScenario(orgId: string, scenarioId: string): Promise<TPracticeScenario | null> {
  try {
    const [scenario] = await db
      .select()
      .from(schema.practiceScenario)
      .where(and(activeScenario(orgId), eq(schema.practiceScenario.id, scenarioId)))
      .limit(1);

    return scenario ?? null;
  } catch (error) {
    console.error('getPracticeScenario error:', error);
    throw new Error('Failed to get practice scenario');
  }
}

/** The scenario behind a call, even when it was deleted after the call took place. */
export async function getPracticeScenarioById(
  scenarioId: string,
  client: DbOrTxClient = db
): Promise<TPracticeScenario | null> {
  try {
    const [scenario] = await client
      .select()
      .from(schema.practiceScenario)
      .where(eq(schema.practiceScenario.id, scenarioId))
      .limit(1);

    return scenario ?? null;
  } catch (error) {
    console.error('getPracticeScenarioById error:', error);
    throw new Error('Failed to get practice scenario');
  }
}

export async function createPracticeScenario(data: TNewPracticeScenario): Promise<TPracticeScenario> {
  try {
    const [scenario] = await db.insert(schema.practiceScenario).values(data).returning();

    return scenario;
  } catch (error) {
    console.error('createPracticeScenario error:', error);
    throw new Error('Failed to create practice scenario');
  }
}

export async function createPracticeScenarios(rows: TNewPracticeScenario[]): Promise<TPracticeScenario[]> {
  if (rows.length === 0) return [];

  try {
    return await db.insert(schema.practiceScenario).values(rows).returning();
  } catch (error) {
    console.error('createPracticeScenarios error:', error);
    throw new Error('Failed to create practice scenarios');
  }
}

export async function listPracticeScenarioTitles(orgId: string): Promise<string[]> {
  try {
    const rows = await db
      .select({ title: schema.practiceScenario.title })
      .from(schema.practiceScenario)
      .where(activeScenario(orgId));

    return rows.map((row) => row.title);
  } catch (error) {
    console.error('listPracticeScenarioTitles error:', error);
    throw new Error('Failed to list practice scenario titles');
  }
}

export async function updatePracticeScenario(
  orgId: string,
  scenarioId: string,
  data: Partial<TNewPracticeScenario>
): Promise<TPracticeScenario | null> {
  try {
    const [scenario] = await db
      .update(schema.practiceScenario)
      .set({ ...data, updatedAt: new Date().toISOString() })
      .where(and(activeScenario(orgId), eq(schema.practiceScenario.id, scenarioId)))
      .returning();

    return scenario ?? null;
  } catch (error) {
    console.error('updatePracticeScenario error:', error);
    throw new Error('Failed to update practice scenario');
  }
}

export async function softDeletePracticeScenario(orgId: string, scenarioId: string): Promise<boolean> {
  try {
    const deleted = await db
      .update(schema.practiceScenario)
      .set({ deletedAt: new Date().toISOString() })
      .where(and(activeScenario(orgId), eq(schema.practiceScenario.id, scenarioId)))
      .returning({ id: schema.practiceScenario.id });

    return deleted.length > 0;
  } catch (error) {
    console.error('softDeletePracticeScenario error:', error);
    throw new Error('Failed to delete practice scenario');
  }
}

export async function createPracticeCall(data: TNewPracticeCall): Promise<TPracticeCall> {
  try {
    const [call] = await db.insert(schema.practiceCall).values(data).returning();

    return call;
  } catch (error) {
    console.error('createPracticeCall error:', error);
    throw new Error('Failed to create practice call');
  }
}

export async function getPracticeCall(callId: string, transaction?: TxClient): Promise<TPracticeCall | null> {
  try {
    const client = transaction ?? db;
    const query = client.select().from(schema.practiceCall).where(eq(schema.practiceCall.id, callId)).limit(1);
    const [call] = await (transaction ? query.for('update') : query);

    return call ?? null;
  } catch (error) {
    console.error('getPracticeCall error:', error);
    throw new Error('Failed to get practice call');
  }
}

export async function updatePracticeCall(
  callId: string,
  data: Partial<TNewPracticeCall>,
  options?: { client?: DbOrTxClient; activeOnly?: boolean }
): Promise<TPracticeCall | null> {
  try {
    const client = options?.client ?? db;
    const [call] = await client
      .update(schema.practiceCall)
      .set(data)
      .where(
        and(
          eq(schema.practiceCall.id, callId),
          options?.activeOnly ? eq(schema.practiceCall.status, 'ACTIVE') : undefined
        )
      )
      .returning();

    return call ?? null;
  } catch (error) {
    console.error('updatePracticeCall error:', error);
    throw new Error('Failed to update practice call');
  }
}

/** Calls that still hold a recording and ended before `endedBefore`, oldest first. */
export async function listPracticeRecordingsEndedBefore(endedBefore: string, limit: number) {
  try {
    return await db
      .select({
        id: schema.practiceCall.id,
        organizationId: schema.practiceCall.organizationId,
        recordingKey: schema.practiceCall.recordingKey,
        endedAt: schema.practiceCall.endedAt
      })
      .from(schema.practiceCall)
      .where(and(isNotNull(schema.practiceCall.recordingKey), lt(schema.practiceCall.endedAt, endedBefore)))
      .orderBy(asc(schema.practiceCall.endedAt))
      .limit(limit);
  } catch (error) {
    console.error('listPracticeRecordingsEndedBefore error:', error);
    throw new Error('Failed to list practice recordings');
  }
}

/** Swaps the stored recording only if the call still points at `currentKey`. Returns whether it changed. */
export async function replacePracticeRecording(
  callId: string,
  currentKey: string,
  next: { recordingKey: string | null; recordingContentType: string | null; recordingDeletedAt?: string }
): Promise<boolean> {
  try {
    const updated = await db
      .update(schema.practiceCall)
      .set(next)
      .where(and(eq(schema.practiceCall.id, callId), eq(schema.practiceCall.recordingKey, currentKey)))
      .returning({ id: schema.practiceCall.id });

    return updated.length > 0;
  } catch (error) {
    console.error('replacePracticeRecording error:', error);
    throw new Error('Failed to replace practice recording');
  }
}

export async function listPracticeCallsForProfile(orgId: string, profileId: string, limit: number) {
  try {
    return await db
      .select(callSummaryColumns)
      .from(schema.practiceCall)
      .innerJoin(schema.practiceScenario, eq(schema.practiceScenario.id, schema.practiceCall.scenarioId))
      .where(and(eq(schema.practiceCall.organizationId, orgId), eq(schema.practiceCall.profileId, profileId)))
      .orderBy(desc(schema.practiceCall.startedAt))
      .limit(limit);
  } catch (error) {
    console.error('listPracticeCallsForProfile error:', error);
    throw new Error('Failed to list practice calls');
  }
}

export async function markPracticeFeedbackSeen(orgId: string, profileId: string, callId: string, reviewedAt: string) {
  const call = schema.practiceCall;
  const member = schema.organizationmember;
  const employee = schema.employee;
  const scenario = schema.practiceScenario;
  const eligible = and(
    eq(call.id, callId),
    eq(call.organizationId, orgId),
    eq(call.profileId, profileId),
    eq(call.status, 'ENDED'),
    isNotNull(call.reviewedAt),
    isNotNull(call.reviewedBy),
    ne(call.reviewedBy, call.profileId),
    sql`exists (select 1 from ${scenario} where ${scenario.id} = ${call.scenarioId} and ${scenario.organizationId} = ${call.organizationId})`,
    sql`exists (select 1 from ${member} where ${member.organizationId} = ${call.organizationId} and ${member.profileId} = ${call.profileId} and ${member.status} = 'ACTIVE' and not exists (select 1 from ${employee} where ${employee.memberId} = ${member.id} and ${employee.status} <> 'ACTIVE'))`
  );
  try {
    const [updated] = await db
      .update(call)
      .set({ feedbackSeenRevision: sql`${call.reviewedAt}` })
      .where(and(eligible, eq(call.reviewedAt, reviewedAt)))
      .returning({ reviewedAt: call.reviewedAt });
    if (updated) return { status: 'saved' as const, reviewedAt: updated.reviewedAt! };

    const [current] = await db.select({ id: call.id }).from(call).where(eligible).limit(1);
    return { status: current ? ('conflict' as const) : ('missing' as const) };
  } catch (error) {
    console.error('markPracticeFeedbackSeen error:', error);
    throw new Error('Failed to mark coaching feedback seen');
  }
}

export async function savePracticeCallReview(
  callId: string,
  data: Partial<TNewPracticeCall>,
  client: DbOrTxClient = db
) {
  const call = schema.practiceCall;
  try {
    const [updated] = await client
      .update(call)
      .set({
        ...data,
        reviewedAt: sql`greatest(date_trunc('milliseconds', clock_timestamp()), ${call.reviewedAt} + interval '1 millisecond')`
      })
      .where(eq(call.id, callId))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('savePracticeCallReview error:', error);
    throw new Error('Failed to save practice call review');
  }
}

export async function listReviewedPracticeCallsForProfile(
  orgId: string,
  profileId: string,
  requestedPage: number,
  limit: number
) {
  try {
    const reviewed = and(
      eq(schema.practiceCall.organizationId, orgId),
      eq(schema.practiceCall.profileId, profileId),
      eq(schema.practiceCall.status, 'ENDED'),
      eq(schema.practiceScenario.organizationId, orgId),
      isNotNull(schema.practiceCall.reviewedAt),
      isNotNull(schema.practiceCall.reviewedBy),
      ne(schema.practiceCall.reviewedBy, schema.practiceCall.profileId)
    );

    return await db.transaction(
      async (tx) => {
        const [summary] = await tx
          .select({ total: count() })
          .from(schema.practiceCall)
          .innerJoin(schema.practiceScenario, eq(schema.practiceCall.scenarioId, schema.practiceScenario.id))
          .where(reviewed);

        const total = summary.total;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const page = Math.min(requestedPage, totalPages);
        const calls = await tx
          .select({
            id: schema.practiceCall.id,
            scenarioTitle: schema.practiceScenario.title,
            reviewedAt: schema.practiceCall.reviewedAt,
            reviewScore: schema.practiceCall.reviewScore,
            seen: sql<boolean>`coalesce(${schema.practiceCall.feedbackSeenRevision} = ${schema.practiceCall.reviewedAt}, false)`
          })
          .from(schema.practiceCall)
          .innerJoin(schema.practiceScenario, eq(schema.practiceCall.scenarioId, schema.practiceScenario.id))
          .where(reviewed)
          .orderBy(desc(schema.practiceCall.reviewedAt), desc(schema.practiceCall.id))
          .limit(limit)
          .offset((page - 1) * limit);

        return { calls, total, page, totalPages };
      },
      { isolationLevel: 'repeatable read', accessMode: 'read only' }
    );
  } catch (error) {
    console.error('listReviewedPracticeCallsForProfile error:', error);
    throw new Error('Failed to list coaching feedback');
  }
}

export async function listPracticeCallsForOrganization(orgId: string, limit: number) {
  try {
    return await db
      .select(organizationCallSummaryColumns)
      .from(schema.practiceCall)
      .innerJoin(schema.practiceScenario, eq(schema.practiceScenario.id, schema.practiceCall.scenarioId))
      .innerJoin(schema.profile, eq(schema.profile.id, schema.practiceCall.profileId))
      .where(eq(schema.practiceCall.organizationId, orgId))
      .orderBy(desc(schema.practiceCall.startedAt))
      .limit(limit);
  } catch (error) {
    console.error('listPracticeCallsForOrganization error:', error);
    throw new Error('Failed to list practice calls');
  }
}

export async function listPendingPracticeCallsForOrganization(
  orgId: string,
  requestedPage: number,
  limit: number,
  filters: { scenarioId?: string; waiting48h?: boolean } = {}
) {
  try {
    const pending = and(
      eq(schema.practiceCall.organizationId, orgId),
      eq(schema.practiceCall.status, 'ENDED'),
      isNull(schema.practiceCall.reviewedAt),
      eq(schema.practiceScenario.organizationId, orgId),
      filters.scenarioId ? eq(schema.practiceCall.scenarioId, filters.scenarioId) : undefined,
      filters.waiting48h ? sql`${schema.practiceCall.endedAt} <= current_timestamp - interval '48 hours'` : undefined
    );

    return await db.transaction(
      async (tx) => {
        const [summary] = await tx
          .select({ total: count() })
          .from(schema.practiceCall)
          .innerJoin(schema.practiceScenario, eq(schema.practiceScenario.id, schema.practiceCall.scenarioId))
          .innerJoin(schema.profile, eq(schema.profile.id, schema.practiceCall.profileId))
          .where(pending);

        const total = summary.total;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const page = Math.min(requestedPage, totalPages);
        const calls = await tx
          .select(organizationCallSummaryColumns)
          .from(schema.practiceCall)
          .innerJoin(schema.practiceScenario, eq(schema.practiceScenario.id, schema.practiceCall.scenarioId))
          .innerJoin(schema.profile, eq(schema.profile.id, schema.practiceCall.profileId))
          .where(pending)
          .orderBy(asc(schema.practiceCall.startedAt), asc(schema.practiceCall.id))
          .limit(limit)
          .offset((page - 1) * limit);

        const historicalCalls = tx
          .select({ id: schema.practiceCall.id })
          .from(schema.practiceCall)
          .where(
            and(
              eq(schema.practiceCall.scenarioId, schema.practiceScenario.id),
              eq(schema.practiceCall.organizationId, schema.practiceScenario.organizationId)
            )
          );
        const scenarioOptions = await tx
          .select({ id: schema.practiceScenario.id, title: schema.practiceScenario.title })
          .from(schema.practiceScenario)
          .where(
            and(
              eq(schema.practiceScenario.organizationId, orgId),
              or(isNull(schema.practiceScenario.deletedAt), exists(historicalCalls))
            )
          )
          .orderBy(asc(schema.practiceScenario.title), asc(schema.practiceScenario.id));

        return { calls, total, page, totalPages, scenarioOptions };
      },
      { isolationLevel: 'repeatable read', accessMode: 'read only' }
    );
  } catch (error) {
    console.error('listPendingPracticeCallsForOrganization error:', error);
    throw new Error('Failed to list pending practice calls');
  }
}

export async function getPracticeLearner(
  profileId: string
): Promise<{ name: string | null; email: string | null; avatarUrl: string | null } | null> {
  try {
    const [learner] = await db
      .select({ name: schema.profile.fullname, email: schema.profile.email, avatarUrl: schema.profile.avatarUrl })
      .from(schema.profile)
      .where(eq(schema.profile.id, profileId))
      .limit(1);

    return learner ?? null;
  } catch (error) {
    console.error('getPracticeLearner error:', error);
    throw new Error('Failed to get practice learner');
  }
}

export async function getPracticeReviewerName(profileId: string): Promise<string | null> {
  try {
    const [reviewer] = await db
      .select({ fullname: schema.profile.fullname })
      .from(schema.profile)
      .where(eq(schema.profile.id, profileId))
      .limit(1);

    return reviewer?.fullname ?? null;
  } catch (error) {
    console.error('getPracticeReviewerName error:', error);
    throw new Error('Failed to get practice reviewer');
  }
}
