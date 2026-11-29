import { eq, sql } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';

type OrgSettings = NonNullable<typeof schema.organization.$inferSelect.settings>;
export type StoredOfficeSettings = NonNullable<OrgSettings['office']>;

export async function getOrgOfficeSettings(
  orgId: string,
  dbClient: DbOrTxClient = db
): Promise<StoredOfficeSettings | null> {
  const [row] = await dbClient
    .select({ settings: schema.organization.settings })
    .from(schema.organization)
    .where(eq(schema.organization.id, orgId))
    .limit(1);

  return row?.settings?.office ?? null;
}

/** Replaces `settings.office` without touching the other organization settings. */
export async function setOrgOfficeSettings(
  orgId: string,
  settings: StoredOfficeSettings,
  dbClient: DbOrTxClient = db
): Promise<StoredOfficeSettings | null> {
  const [row] = await dbClient
    .update(schema.organization)
    .set({
      settings: sql`COALESCE(${schema.organization.settings}, '{}'::jsonb) || jsonb_build_object('office', ${JSON.stringify(settings)}::jsonb)`
    })
    .where(eq(schema.organization.id, orgId))
    .returning({ settings: schema.organization.settings });

  return row?.settings?.office ?? null;
}

/** The organization that owns a course, with its MP Office settings; null for a course outside any organization. */
export async function getCourseOfficeScope(
  courseId: string,
  dbClient: DbOrTxClient = db
): Promise<{ organizationId: string; office: StoredOfficeSettings | null } | null> {
  const [row] = await dbClient
    .select({ organizationId: schema.organization.id, settings: schema.organization.settings })
    .from(schema.course)
    .innerJoin(schema.group, eq(schema.group.id, schema.course.groupId))
    .innerJoin(schema.organization, eq(schema.organization.id, schema.group.organizationId))
    .where(eq(schema.course.id, courseId))
    .limit(1);
  if (!row) return null;

  return { organizationId: row.organizationId, office: row.settings?.office ?? null };
}
