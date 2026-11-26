import { randomUUID } from 'node:crypto';
import { db, type DbOrTxClient } from '@cio/db/drizzle';
import * as schema from '@cio/db/schema';
import {
  getLatestRecertificationCycle,
  getLearnerRecertificationEnrollment
} from '@cio/db/queries/course/recertification';
import { getEmployeeAccess } from '@cio/db/queries/organization';
import { recommendRenewalStudyPlan } from '@cio/utils/functions/renewal-study-plan';
import type { RenewalDiagnosticConfig } from '@cio/utils/validation/course';
import { and, asc, eq } from 'drizzle-orm';
import { AppError, ErrorCodes } from '@api/utils/errors';

function missing() {
  return new AppError('Course not found', ErrorCodes.COURSE_NOT_FOUND, 404);
}

function conflict() {
  return new AppError('Diagnostic or renewal changed', ErrorCodes.CONFLICT, 409);
}

async function authorAccess(courseId: string, actorId: string, client: DbOrTxClient, lock: boolean) {
  const query = client
    .select({ id: schema.course.id, organizationId: schema.group.organizationId })
    .from(schema.course)
    .innerJoin(schema.group, eq(schema.group.id, schema.course.groupId))
    .where(
      and(
        eq(schema.course.id, courseId),
        eq(schema.course.isTemplate, false),
        eq(schema.course.publicForAll, false),
        eq(schema.course.status, 'ACTIVE')
      )
    );
  const [course] = lock ? await query.for('update', { of: schema.course }) : await query;
  if (!course?.organizationId) throw missing();
  const access = await getEmployeeAccess(course.organizationId, actorId, client);
  if (!access?.canManageCourses) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);
}

async function sections(courseId: string, client: DbOrTxClient, lock = false) {
  const query = client
    .select({ id: schema.courseSection.id, title: schema.courseSection.title })
    .from(schema.courseSection)
    .where(eq(schema.courseSection.courseId, courseId))
    .orderBy(asc(schema.courseSection.order), asc(schema.courseSection.id));
  return lock ? query.for('share') : query;
}

async function readConfig(courseId: string, client: DbOrTxClient, lock = false) {
  const query = client
    .select()
    .from(schema.renewalDiagnosticConfig)
    .where(eq(schema.renewalDiagnosticConfig.courseId, courseId));
  const [row] = lock ? await query.for('share') : await query;
  return row ?? null;
}

export async function readDiagnosticAuthor(courseId: string, actorId: string) {
  await authorAccess(courseId, actorId, db, false);
  const row = await readConfig(courseId, db);
  return { revision: row?.revision ?? null, config: row?.config ?? null };
}

export async function writeDiagnosticAuthor(courseId: string, actorId: string, config: RenewalDiagnosticConfig | null) {
  return db.transaction(async (tx) => {
    await authorAccess(courseId, actorId, tx, true);
    if (config) {
      const available = await sections(courseId, tx, true);
      const validIds = new Set(available.filter((item) => item.title?.trim()).map((item) => item.id));
      if (config.questions.some((question) => !validIds.has(question.sectionId))) {
        throw new AppError('Sections must be named and belong to the course', ErrorCodes.VALIDATION_ERROR, 400);
      }
    }
    const revision = randomUUID();
    await tx
      .insert(schema.renewalDiagnosticConfig)
      .values({ courseId, revision, config, updatedBy: actorId })
      .onConflictDoUpdate({
        target: schema.renewalDiagnosticConfig.courseId,
        set: { revision, config, updatedBy: actorId, updatedAt: new Date().toISOString() }
      });
    return { revision, config };
  });
}

async function learnerContext(courseId: string, actorId: string, tx: DbOrTxClient, lock: boolean) {
  const initial = await getLearnerRecertificationEnrollment(courseId, actorId, tx, lock ? 'course' : undefined);
  if (!initial) throw missing();
  const lockedOrObserved = await getLatestRecertificationCycle(courseId, actorId, tx, lock);
  // At READ COMMITTED a SELECT FOR UPDATE may have waited on the old latest row while
  // another transaction inserted a newer cycle. Validate freshness in a new statement.
  const cycle = lock ? await getLatestRecertificationCycle(courseId, actorId, tx) : lockedOrObserved;
  if (lockedOrObserved?.id !== cycle?.id) return null;
  const enrollment = lock ? await getLearnerRecertificationEnrollment(courseId, actorId, tx, 'learner') : initial;
  if (!enrollment) throw missing();
  if (
    !enrollment.recertificationMonths ||
    !cycle?.expiredAt ||
    !cycle.reopened ||
    cycle.groupMemberId !== enrollment.groupMemberId
  )
    return null;
  return cycle;
}

async function readResult(cycleId: string, revision: string, actorId: string, client: DbOrTxClient) {
  const [row] = await client
    .select({ recommendations: schema.renewalDiagnosticResult.recommendations })
    .from(schema.renewalDiagnosticResult)
    .where(
      and(
        eq(schema.renewalDiagnosticResult.cycleId, cycleId),
        eq(schema.renewalDiagnosticResult.revision, revision),
        eq(schema.renewalDiagnosticResult.profileId, actorId)
      )
    );
  return row ?? null;
}

export async function readLearnerDiagnostic(courseId: string, actorId: string) {
  const cycle = await learnerContext(courseId, actorId, db, false);
  if (!cycle) return { status: 'unavailable' as const };
  const row = await readConfig(courseId, db);
  if (!row?.config) return { status: 'unavailable' as const };
  const result = await readResult(cycle.id, row.revision, actorId, db);
  if (result) return { status: 'submitted' as const, revision: row.revision, recommendations: result.recommendations };
  const validSections = new Set(
    (await sections(courseId, db)).filter((section) => section.title?.trim()).map((section) => section.id)
  );
  if (row.config.questions.some((question) => !validSections.has(question.sectionId)))
    return { status: 'unavailable' as const };
  const questions = row.config.questions.map(({ id, sectionId, text, options }) => ({ id, sectionId, text, options }));
  return { status: 'ready' as const, revision: row.revision, questions };
}

export async function submitLearnerDiagnostic(
  courseId: string,
  actorId: string,
  input: { revision: string; answers: { questionId: string; optionId: string }[] }
) {
  return db.transaction(async (tx) => {
    const cycle = await learnerContext(courseId, actorId, tx, true);
    if (!cycle) throw conflict();
    const row = await readConfig(courseId, tx, true);
    if (!row?.config || row.revision !== input.revision) throw conflict();
    const previous = await readResult(cycle.id, row.revision, actorId, tx);
    if (previous)
      return { status: 'submitted' as const, revision: row.revision, recommendations: previous.recommendations };
    const answers = new Map(input.answers.map((answer) => [answer.questionId, answer.optionId]));
    if (
      answers.size !== row.config.questions.length ||
      input.answers.length !== answers.size ||
      row.config.questions.some(
        (question) => !question.options.some((option) => option.id === answers.get(question.id))
      )
    ) {
      throw new AppError('One valid answer per question is required', ErrorCodes.VALIDATION_ERROR, 400);
    }
    const courseSections = await sections(courseId, tx, true);
    const validSections = new Set(
      courseSections.filter((section) => section.title?.trim()).map((section) => section.id)
    );
    if (row.config.questions.some((question) => !validSections.has(question.sectionId))) throw conflict();
    const configured = new Set(row.config.questions.map((question) => question.sectionId));
    const evidence = courseSections
      .filter((section) => configured.has(section.id) && section.title?.trim())
      .map((section) => {
        const questions = row.config!.questions.filter((question) => question.sectionId === section.id);
        return {
          sectionId: section.id,
          cycleId: cycle.id,
          assessmentRevision: row.revision,
          scorePercent: questions.every((question) => answers.get(question.id) === question.correctOptionId) ? 100 : 0,
          passThresholdPercent: 100
        };
      });
    const recommendations = recommendRenewalStudyPlan({
      sections: courseSections.map((section) => ({
        id: section.id,
        mandatoryReview: !configured.has(section.id) || !section.title?.trim()
      })),
      cycleId: cycle.id,
      assessmentRevision: row.revision,
      evidence
    });
    await tx
      .insert(schema.renewalDiagnosticResult)
      .values({ courseId, profileId: actorId, cycleId: cycle.id, revision: row.revision, recommendations });
    return { status: 'submitted' as const, revision: row.revision, recommendations };
  });
}
