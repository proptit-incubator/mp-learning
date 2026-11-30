import { and, asc, desc, eq, sql } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';
import type { TNewOfficeEventOutbox, TOfficeEventOutbox } from '@db/types';

/** Records a learning fact once per `dedupeKey`. Returns the new event id, or null when the fact is already recorded. */
export async function insertOfficeEvent(
  data: TNewOfficeEventOutbox,
  dbClient: DbOrTxClient = db
): Promise<string | null> {
  const [row] = await dbClient
    .insert(schema.officeEventOutbox)
    .values(data)
    .onConflictDoNothing({ target: schema.officeEventOutbox.dedupeKey })
    .returning({ id: schema.officeEventOutbox.id });

  return row?.id ?? null;
}

export async function listPendingOfficeEventIds(limit: number, dbClient: DbOrTxClient = db): Promise<string[]> {
  const rows = await dbClient
    .select({ id: schema.officeEventOutbox.id })
    .from(schema.officeEventOutbox)
    .where(eq(schema.officeEventOutbox.status, 'PENDING'))
    .orderBy(asc(schema.officeEventOutbox.createdAt))
    .limit(limit);

  return rows.map((row) => row.id);
}

/** Locks one pending event for the caller's transaction. Null when it is already settled or another worker holds it. */
export async function claimPendingOfficeEvent(
  eventId: string,
  transaction: DbOrTxClient
): Promise<TOfficeEventOutbox | null> {
  const [row] = await transaction
    .select()
    .from(schema.officeEventOutbox)
    .where(and(eq(schema.officeEventOutbox.id, eventId), eq(schema.officeEventOutbox.status, 'PENDING')))
    .limit(1)
    .for('update', { skipLocked: true });

  return row ?? null;
}

export async function settleOfficeEvent(
  eventId: string,
  status: 'PROCESSED' | 'SKIPPED',
  result: Record<string, unknown>,
  transaction: DbOrTxClient
): Promise<void> {
  await transaction
    .update(schema.officeEventOutbox)
    .set({ status, result, lastError: null, processedAt: new Date().toISOString() })
    .where(eq(schema.officeEventOutbox.id, eventId));
}

/** Counts a failed attempt; the event stays pending until `maxAttempts`, then becomes FAILED for an operator to replay. */
export async function recordOfficeEventFailure(
  eventId: string,
  message: string,
  maxAttempts: number,
  dbClient: DbOrTxClient = db
): Promise<void> {
  await dbClient
    .update(schema.officeEventOutbox)
    .set({
      attempts: sql`${schema.officeEventOutbox.attempts} + 1`,
      lastError: message.slice(0, 2000),
      status: sql`CASE WHEN ${schema.officeEventOutbox.attempts} + 1 >= ${maxAttempts} THEN 'FAILED' ELSE 'PENDING' END`
    })
    .where(and(eq(schema.officeEventOutbox.id, eventId), eq(schema.officeEventOutbox.status, 'PENDING')));
}

/** How many of the organization's recorded learning events are in each status. */
export async function countOfficeEventsByStatus(
  organizationId: string,
  dbClient: DbOrTxClient = db
): Promise<Record<string, number>> {
  const rows = await dbClient
    .select({ status: schema.officeEventOutbox.status, total: sql<number>`count(*)::int` })
    .from(schema.officeEventOutbox)
    .where(eq(schema.officeEventOutbox.organizationId, organizationId))
    .groupBy(schema.officeEventOutbox.status);

  return Object.fromEntries(rows.map((row) => [row.status, row.total]));
}

/** The organization's events that ran out of attempts, newest first, with whose learning they record. */
export async function listFailedOfficeEvents(organizationId: string, limit: number, dbClient: DbOrTxClient = db) {
  return dbClient
    .select({
      id: schema.officeEventOutbox.id,
      eventType: schema.officeEventOutbox.eventType,
      fullname: schema.profile.fullname,
      attempts: schema.officeEventOutbox.attempts,
      lastError: schema.officeEventOutbox.lastError,
      occurredAt: schema.officeEventOutbox.occurredAt
    })
    .from(schema.officeEventOutbox)
    .innerJoin(schema.profile, eq(schema.profile.id, schema.officeEventOutbox.profileId))
    .where(
      and(eq(schema.officeEventOutbox.organizationId, organizationId), eq(schema.officeEventOutbox.status, 'FAILED'))
    )
    .orderBy(desc(schema.officeEventOutbox.occurredAt))
    .limit(limit);
}

/**
 * Puts the organization's FAILED events back in the queue with fresh attempts. Replaying is safe because every award
 * is keyed, so an event that partly paid before failing pays only what is missing. Returns how many were requeued.
 */
export async function requeueFailedOfficeEvents(organizationId: string, dbClient: DbOrTxClient = db): Promise<number> {
  const rows = await dbClient
    .update(schema.officeEventOutbox)
    .set({ status: 'PENDING', attempts: 0, lastError: null })
    .where(
      and(eq(schema.officeEventOutbox.organizationId, organizationId), eq(schema.officeEventOutbox.status, 'FAILED'))
    )
    .returning({ id: schema.officeEventOutbox.id });

  return rows.length;
}
