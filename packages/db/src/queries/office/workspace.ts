import { and, eq, sql } from 'drizzle-orm';

import type { OfficeLayout } from '@cio/utils/functions/office-workspace';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';
import type { TOfficeWorkspace } from '@db/types';

function ownedBy(organizationId: string, profileId: string) {
  return and(
    eq(schema.officeWorkspace.organizationId, organizationId),
    eq(schema.officeWorkspace.profileId, profileId)
  );
}

export async function getOfficeWorkspace(
  organizationId: string,
  profileId: string,
  dbClient: DbOrTxClient = db
): Promise<TOfficeWorkspace | null> {
  const [row] = await dbClient.select().from(schema.officeWorkspace).where(ownedBy(organizationId, profileId)).limit(1);

  return row ?? null;
}

/** Returns the person's workspace, creating it with `initialLayout` the first time. */
export async function ensureOfficeWorkspace(
  organizationId: string,
  profileId: string,
  initialLayout: OfficeLayout,
  dbClient: DbOrTxClient = db
): Promise<TOfficeWorkspace> {
  await dbClient
    .insert(schema.officeWorkspace)
    .values({ organizationId, profileId, layout: initialLayout })
    .onConflictDoNothing();

  const [row] = await dbClient.select().from(schema.officeWorkspace).where(ownedBy(organizationId, profileId)).limit(1);

  return row;
}

/** Saves a layout only when the stored revision still equals `expectedRevision`. Null means another save won. */
export async function updateOfficeWorkspaceLayout(
  target: { organizationId: string; profileId: string; expectedRevision: number },
  layout: OfficeLayout,
  dbClient: DbOrTxClient = db
): Promise<TOfficeWorkspace | null> {
  const [row] = await dbClient
    .update(schema.officeWorkspace)
    .set({
      layout,
      revision: sql`${schema.officeWorkspace.revision} + 1`,
      updatedAt: new Date().toISOString()
    })
    .where(
      and(
        ownedBy(target.organizationId, target.profileId),
        eq(schema.officeWorkspace.revision, target.expectedRevision)
      )
    )
    .returning();

  return row ?? null;
}
