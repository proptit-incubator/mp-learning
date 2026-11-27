import { and, eq } from 'drizzle-orm';
import type { TCoachDefinition } from '@cio/utils/validation/practice';
import { db } from '@db/drizzle';
import { learningCoachDefinition } from '@db/schema';

export async function getCoachDefinition(organizationId: string) {
  const [definition] = await db
    .select()
    .from(learningCoachDefinition)
    .where(eq(learningCoachDefinition.organizationId, organizationId))
    .limit(1);
  return definition;
}

export async function saveCoachDefinition(
  organizationId: string,
  revision: number,
  draft: TCoachDefinition,
  publish: boolean
) {
  const next = { revision: revision + 1, draft, ...(publish ? { published: draft } : {}) };
  const updated =
    revision === 0
      ? await db
          .insert(learningCoachDefinition)
          .values({ organizationId, ...next })
          .onConflictDoNothing()
          .returning()
      : await db
          .update(learningCoachDefinition)
          .set(next)
          .where(
            and(
              eq(learningCoachDefinition.organizationId, organizationId),
              eq(learningCoachDefinition.revision, revision)
            )
          )
          .returning();
  return updated[0] ?? null;
}
