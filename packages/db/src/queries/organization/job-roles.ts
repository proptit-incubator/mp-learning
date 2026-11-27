import { and, eq, inArray, isNull, ne, or } from 'drizzle-orm';
import type { DbOrTxClient } from '@db/drizzle';
import { ASSIGNABLE_EMPLOYEE_STATUSES } from '../course/enrollment';
import * as schema from '@db/schema';

export async function lockJobRole(orgId: string, jobRoleId: string, client: DbOrTxClient) {
  const [role] = await client
    .select({ id: schema.jobRole.id })
    .from(schema.jobRole)
    .where(and(eq(schema.jobRole.organizationId, orgId), eq(schema.jobRole.id, jobRoleId)))
    .for('share');

  return role;
}

export async function assignEmployeesToJobRole(
  orgId: string,
  jobRoleId: string,
  add: string[],
  remove: string[],
  tx: DbOrTxClient
) {
  let added = 0;
  let removed = 0;
  let entrants: string[] = [];

  if (add.length) {
    const removedIds = new Set(remove);
    const candidates = await tx
      .select({ id: schema.employee.id })
      .from(schema.employee)
      .where(
        and(
          eq(schema.employee.organizationId, orgId),
          inArray(schema.employee.id, add),
          inArray(schema.employee.status, ASSIGNABLE_EMPLOYEE_STATUSES),
          or(isNull(schema.employee.jobRoleId), ne(schema.employee.jobRoleId, jobRoleId))
        )
      )
      .for('update');
    entrants = candidates.map(({ id }) => id).filter((id) => !removedIds.has(id));
    const rows = await tx
      .update(schema.employee)
      .set({ jobRoleId })
      .where(and(eq(schema.employee.organizationId, orgId), inArray(schema.employee.id, add)))
      .returning({ id: schema.employee.id });
    added = rows.length;
  }

  if (remove.length) {
    const rows = await tx
      .update(schema.employee)
      .set({ jobRoleId: null })
      .where(
        and(
          eq(schema.employee.organizationId, orgId),
          eq(schema.employee.jobRoleId, jobRoleId),
          inArray(schema.employee.id, remove)
        )
      )
      .returning({ id: schema.employee.id });
    removed = rows.length;
  }

  return { added, removed, entrants };
}

/** Employees who hold `jobRoleId`, for the role's member list. */

export async function insertJobRole(orgId: string, name: string, client: DbOrTxClient) {
  const [role] = await client
    .insert(schema.jobRole)
    .values({ organizationId: orgId, name })
    .onConflictDoNothing()
    .returning({ id: schema.jobRole.id, name: schema.jobRole.name });

  return role;
}
