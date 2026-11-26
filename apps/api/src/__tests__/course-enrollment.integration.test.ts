import { randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const ORGANIZATION_SCOPE = { kind: 'organization' } as const;

const mocks = vi.hoisted(() => ({ email: vi.fn(), emit: vi.fn() }));
vi.mock('@api/services/jobs', () => ({ enqueueTransactionalEmail: mocks.email }));
vi.mock('@cio/core/utils/redis/org-stats-cache', () => ({ invalidateOrgStats: vi.fn() }));
vi.mock('@cio/core/services/webhook/emit', () => ({
  buildMemberSource: (method: string) => ({ method }),
  emitCourseMemberAddedWebhookEvent: mocks.emit,
  emitCourseWebhookEvent: vi.fn()
}));
vi.mock('@api/services/product-events', () => ({ captureLearnersEnrolled: vi.fn() }));

const databaseUrl = process.env.COURSE_LIBRARY_TEST_DATABASE_URL;
const integration = databaseUrl ? describe : describe.skip;

integration('course enrollment on isolated PostgreSQL', () => {
  let database: typeof import('@cio/db/drizzle');
  let service: typeof import('@api/services/course/enrollment');
  let enrollment: typeof import('@cio/db/queries/course/enrollment');
  let courseQueries: typeof import('@cio/db/queries/course');
  let employeeQueries: typeof import('@cio/db/queries/organization');
  let analytics: typeof import('@cio/db/queries/dash/learning-analytics');
  let updateCourse: (typeof import('@cio/core/services/course/course'))['updateCourse'];
  let organizationId: string;
  let learnerId: string;
  let actorId: string;
  let employeeId: string;
  let email: string;

  beforeAll(async () => {
    const databaseName = new URL(databaseUrl!).pathname.slice(1);
    if (!databaseName.endsWith('_test')) throw new Error('An isolated test database is required');

    process.env.DATABASE_URL = databaseUrl;
    process.env.PGBOUNCER_DATABASE_URL = '';
    database = await import('@cio/db/drizzle');
    const [connection] = await database.db.execute(database.sql`select current_database() as name`);
    if (connection.name !== databaseName) throw new Error('Unexpected database');

    service = await import('@api/services/course/enrollment');
    enrollment = await import('@cio/db/queries/course/enrollment');
    courseQueries = await import('@cio/db/queries/course');
    employeeQueries = await import('@cio/db/queries/organization');
    analytics = await import('@cio/db/queries/dash/learning-analytics');
    updateCourse = (await import('@cio/core/services/course/course')).updateCourse;
    await database.db
      .insert(database.role)
      .values([
        { id: 1, type: 'ADMIN' },
        { id: 2, type: 'TUTOR' },
        { id: 3, type: 'STUDENT' }
      ])
      .onConflictDoNothing();
  }, 30000);

  async function createProfile(profileId: string) {
    const userEmail = `${profileId}@example.com`;
    await database.db
      .insert(database.user)
      .values({ id: profileId, name: profileId, email: userEmail, emailVerified: true });
    await database.db
      .insert(database.profile)
      .values({ id: profileId, username: profileId, fullname: profileId, email: userEmail });
  }

  async function createEmployee(
    profileId: string | null,
    overrides: Partial<typeof database.employee.$inferInsert> = {}
  ) {
    const employeeEmail = `${randomUUID()}@example.com`;
    const [member] = await database.db
      .insert(database.organizationmember)
      .values({
        organizationId,
        profileId,
        email: employeeEmail,
        roleId: 3,
        status: profileId ? 'ACTIVE' : 'DEACTIVATED'
      })
      .returning();
    await database.db
      .insert(database.department)
      .values({ organizationId, name: 'Sales', nameKey: 'sales' })
      .onConflictDoNothing();
    const [sales] = await database.db
      .select({ id: database.department.id })
      .from(database.department)
      .where(
        database.and(
          database.eq(database.department.organizationId, organizationId),
          database.eq(database.department.nameKey, 'sales')
        )
      );
    const [row] = await database.db
      .insert(database.employee)
      .values({
        organizationId,
        memberId: member.id,
        fullname: 'Learner',
        email: employeeEmail,
        employeeCode: randomUUID().slice(0, 12).toUpperCase(),
        departmentId: sales.id,
        jobTitle: 'Rep',
        status: profileId ? 'ACTIVE' : 'DRAFT',
        activatedAt: profileId ? new Date().toISOString() : null,
        ...overrides
      })
      .returning();
    return { employee: row, member, email: employeeEmail };
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    mocks.email.mockResolvedValue({ jobIds: ['job'] });
    organizationId = randomUUID();
    learnerId = randomUUID();
    actorId = randomUUID();
    await database.db.insert(database.organization).values({ id: organizationId, name: 'Enrollment tests' });
    await createProfile(actorId);
    await createProfile(learnerId);
    await database.db
      .insert(database.organizationmember)
      .values({ organizationId, profileId: actorId, roleId: 1, status: 'ACTIVE' });
    const learner = await createEmployee(learnerId);
    employeeId = learner.employee.id;
    email = learner.email;
  });

  async function createCourse(overrides: Partial<typeof database.course.$inferInsert> = {}) {
    const [group] = await database.db.insert(database.group).values({ organizationId, name: 'Group' }).returning();
    const [course] = await database.db
      .insert(database.course)
      .values({
        title: 'Training',
        description: 'Training',
        groupId: group.id,
        isPublished: true,
        metadata: { allowSelfEnrollment: true },
        ...overrides
      })
      .returning();
    await database.db
      .insert(database.lesson)
      .values({ courseId: course.id, title: 'Lesson', slug: 'lesson', order: 1 });
    return course;
  }

  async function hasAccess(courseId: string, profileId = learnerId) {
    const [row] = await database.db.execute<{ allowed: boolean }>(
      database.sql`select ${enrollment.learnerAccessSql(courseId, profileId)} as allowed`
    );
    return row.allowed;
  }

  async function stateOf(enrollmentId: string) {
    const [row] = await database.db.execute<{ state: string }>(
      database.sql`select ${enrollment.enrollmentStateSql('ce')} as state from course_enrollment ce where ce.id = ${enrollmentId}`
    );
    return row.state;
  }

  it('assigns an ordered path once, records its due state, and counts a waiver without optional work', async () => {
    const paths = await import('@api/services/learning-paths');
    const required = await createCourse();
    const optional = await createCourse();
    const path = await paths.createTrainingPath(organizationId, actorId, {
      title: 'CSKH onboarding',
      description: '',
      sequential: true,
      courses: [
        { courseId: required.id, required: true },
        { courseId: optional.id, required: false }
      ]
    });
    const options = { employeeIds: [employeeId], dueDate: '2020-01-01T00:00:00.000Z' };
    const attempts = await Promise.all([
      paths.assignTrainingPath(organizationId, actorId, path.id, options),
      paths.assignTrainingPath(organizationId, actorId, path.id, options)
    ]);
    expect(attempts.map(({ assigned }) => assigned).sort()).toEqual([0, 1]);
    const [before] = await paths.listMyTrainingPaths(organizationId, learnerId);
    expect(before).toMatchObject({
      id: path.id,
      overdue: true,
      completed: false,
      requiredTotal: 1,
      requiredSatisfied: 0,
      courses: [
        { courseId: required.id, state: 'not_started' },
        { courseId: optional.id, state: 'locked' }
      ]
    });
    expect(await hasAccess(optional.id)).toBe(true);
    const reportBefore = await paths.getTrainingPathProgress(organizationId, actorId, path.id, 1);
    expect(reportBefore.rows).toMatchObject([{ employeeId, overdue: true, completed: false, requiredSatisfied: 0 }]);
    await expect(paths.getTrainingPathProgress(organizationId, learnerId, path.id, 1)).rejects.toMatchObject({
      statusCode: 403
    });

    const [row] = await database.db
      .select()
      .from(database.courseEnrollment)
      .where(
        database.and(
          database.eq(database.courseEnrollment.courseId, required.id),
          database.eq(database.courseEnrollment.employeeId, employeeId)
        )
      );
    await enrollment.waiveEnrollment(row.id, { actorId, reason: 'Previously verified training' });
    const [after] = await paths.listMyTrainingPaths(organizationId, learnerId);
    const reportAfter = await paths.getTrainingPathProgress(organizationId, actorId, path.id, 1);
    expect(reportAfter.rows).toMatchObject([{ employeeId, overdue: false, completed: true, requiredSatisfied: 1 }]);
    expect(await paths.getTrainingPathProgress(organizationId, actorId, path.id, 2)).toMatchObject({
      rows: [],
      page: 2,
      hasMore: false
    });
    expect(after).toMatchObject({
      id: path.id,
      overdue: false,
      completed: true,
      requiredSatisfied: 1,
      courses: [{ state: 'waived' }, { state: 'not_started' }]
    });
  });

  it('binds training readiness to reviewed, same-tenant calls and retains audit decisions across retries', async () => {
    const paths = await import('@api/services/learning-paths');
    const course = await createCourse();
    const foreignOrg = randomUUID();
    await database.db.insert(database.organization).values({ id: foreignOrg, name: 'Other test tenant' });
    const scenarioData = {
      organizationId,
      title: 'CSKH returns',
      customerName: 'Test customer',
      persona: 'Asked for a refund'
    };
    const [scenario, other, draft, foreign] = await database.db
      .insert(database.practiceScenario)
      .values([
        scenarioData,
        { ...scenarioData, title: 'Other call' },
        { ...scenarioData, isPublished: false },
        { ...scenarioData, organizationId: foreignOrg }
      ])
      .returning();
    const definition = {
      title: 'CSKH QA',
      description: '',
      sequential: true,
      courses: [{ courseId: course.id, required: true }]
    };

    for (const practiceScenarioId of [draft.id, foreign.id]) {
      await expect(
        paths.createTrainingPath(organizationId, actorId, { ...definition, practiceScenarioId })
      ).rejects.toMatchObject({ statusCode: 400 });
    }
    expect(await paths.searchTrainingPathScenarios(organizationId, actorId, 'CSKH')).toEqual([
      { id: scenario.id, title: scenario.title }
    ]);
    const path = await paths.createTrainingPath(organizationId, actorId, {
      ...definition,
      practiceScenarioId: scenario.id
    });
    await paths.assignTrainingPath(organizationId, actorId, path.id, { employeeIds: [employeeId], dueDate: null });

    async function insertCall(overrides: Partial<typeof database.practiceCall.$inferInsert> = {}) {
      const [call] = await database.db
        .insert(database.practiceCall)
        .values({
          organizationId,
          scenarioId: scenario.id,
          profileId: learnerId,
          status: 'ENDED',
          transcript: [{ speaker: 'agent', text: 'How can I help?', at: new Date().toISOString() }],
          endedAt: database.sql`now()`,
          passed: true,
          score: 99,
          ...overrides
        })
        .returning();
      return call;
    }

    const readyState = async () => (await paths.listMyTrainingPaths(organizationId, learnerId))[0].readiness;
    const reportRow = async () => (await paths.getTrainingPathProgress(organizationId, actorId, path.id, 1)).rows[0];
    const decide = (reviewer: string, callId: string, callReviewedAt: string, decision: 'retry' | 'approved') =>
      paths.decideTrainingPathQa(organizationId, reviewer, path.id, employeeId, {
        callId,
        callReviewedAt,
        decision,
        note: decision === 'retry' ? 'Improve verification.' : 'Safe for supervised practice.'
      });

    const reviewedAt = '2090-01-01T00:00:00.000000Z';
    const human = { reviewScore: 85, reviewedBy: actorId, reviewedAt };
    const startedBeforeAssignment = '2020-01-01T00:00:00.000Z';
    await insertCall({ ...human, startedAt: startedBeforeAssignment });
    await insertCall({ ...human, scenarioId: other.id });
    await insertCall({ ...human, organizationId: foreignOrg, scenarioId: foreign.id });
    await insertCall({ ...human, profileId: actorId });
    await insertCall({ ...human, status: 'ACTIVE' });
    await insertCall({ ...human, transcript: [] });
    expect(await readyState()).toMatchObject({ status: 'coursework' });

    const attemptedEarly = await insertCall(human);
    await expect(decide(actorId, attemptedEarly.id, reviewedAt, 'approved')).rejects.toMatchObject({ statusCode: 409 });
    const [assignedCourse] = await database.db
      .select()
      .from(database.courseEnrollment)
      .where(database.eq(database.courseEnrollment.courseId, course.id));
    await enrollment.waiveEnrollment(assignedCourse.id, { actorId, reason: 'Verified coursework' });
    expect(await readyState()).toMatchObject({ status: 'pending' });

    const first = await insertCall();
    expect((await reportRow()).readiness).toEqual({
      status: 'pending',
      callId: first.id,
      callReviewedAt: null,
      useTeamReview: false
    });
    await expect(decide(actorId, first.id, reviewedAt, 'approved')).rejects.toMatchObject({ statusCode: 409 });
    await expect(decide(actorId, attemptedEarly.id, reviewedAt, 'approved')).rejects.toMatchObject({ statusCode: 409 });

    await database.db
      .update(database.practiceCall)
      .set({ ...human, reviewedBy: learnerId })
      .where(database.eq(database.practiceCall.id, first.id));
    expect((await reportRow()).readiness?.callReviewedAt).toBeNull();
    await database.db
      .update(database.employee)
      .set({ roles: ['ADMIN'] })
      .where(database.eq(database.employee.id, employeeId));
    await expect(decide(learnerId, first.id, reviewedAt, 'approved')).rejects.toMatchObject({ statusCode: 403 });
    await database.db.update(database.employee).set({ roles: [] }).where(database.eq(database.employee.id, employeeId));

    await database.db.update(database.practiceCall).set(human).where(database.eq(database.practiceCall.id, first.id));
    expect((await reportRow()).readiness).toEqual({
      status: 'pending',
      callId: first.id,
      callReviewedAt: reviewedAt,
      useTeamReview: false
    });
    await expect(decide(actorId, first.id, '2091-01-01T00:00:00.000000Z', 'retry')).rejects.toMatchObject({
      statusCode: 409
    });
    await decide(actorId, first.id, reviewedAt, 'retry');
    expect(await readyState()).toMatchObject({ status: 'retry', note: 'Improve verification.' });
    await expect(decide(actorId, first.id, reviewedAt, 'approved')).rejects.toMatchObject({ statusCode: 409 });

    const next = await insertCall(human);
    await decide(actorId, next.id, reviewedAt, 'approved');
    expect(await readyState()).toMatchObject({ status: 'approved', note: 'Safe for supervised practice.' });
    await database.db
      .update(database.practiceCall)
      .set({ passed: false, score: 1 })
      .where(database.eq(database.practiceCall.id, next.id));
    expect(await readyState()).toMatchObject({ status: 'approved' });
    const decisions = await database.db.select().from(database.learningPathQaDecision);
    expect(decisions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ callId: first.id, decision: 'retry', reviewerId: actorId }),
        expect.objectContaining({ callId: next.id, decision: 'approved', reviewerId: actorId })
      ])
    );
  });

  it('limits team learning paths and QA approval to current active direct reports', async () => {
    const paths = await import('@api/services/learning-paths');
    const addEmployee = async (overrides: Parameters<typeof createEmployee>[1] = {}) => {
      const profileId = randomUUID();
      await createProfile(profileId);
      return { profileId, ...(await createEmployee(profileId, overrides)) };
    };
    const manager = await addEmployee({ fullname: 'Team lead' });
    const outside = await addEmployee({ fullname: 'Outside team' });
    const indirect = await addEmployee({ fullname: 'Indirect report', managerId: employeeId });
    await database.db
      .update(database.employee)
      .set({ managerId: manager.employee.id })
      .where(database.eq(database.employee.id, employeeId));
    const lesson = await createCourse();
    const [scenario] = await database.db
      .insert(database.practiceScenario)
      .values({
        organizationId,
        title: 'Service simulation',
        customerName: 'Test caller',
        persona: 'Synthetic caller'
      })
      .returning();
    async function makePath(title: string, employeeIds: string[]) {
      const path = await paths.createTrainingPath(organizationId, actorId, {
        title,
        description: '',
        sequential: true,
        practiceScenarioId: scenario.id,
        courses: [{ courseId: lesson.id, required: true }]
      });
      await paths.assignTrainingPath(organizationId, actorId, path.id, { employeeIds, dueDate: null });
      return path;
    }
    const shared = await makePath('Shared path', [employeeId, outside.employee.id, indirect.employee.id]);
    const privatePath = await makePath('Outside team only', [outside.employee.id]);
    expect(await paths.listTeamTrainingPaths(organizationId, manager.profileId)).toEqual([
      { id: shared.id, title: 'Shared path' }
    ]);
    await expect(paths.listTeamTrainingPaths(organizationId, outside.profileId)).rejects.toMatchObject({
      statusCode: 403
    });
    await expect(
      paths.getTrainingPathProgress(organizationId, manager.profileId, privatePath.id, 1, true)
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(
      paths.getTrainingPathProgress(organizationId, manager.profileId, privatePath.id, 1)
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(
      (await paths.getTrainingPathProgress(organizationId, manager.profileId, shared.id, 1)).rows.map(
        ({ employeeId }) => employeeId
      )
    ).toEqual([employeeId]);
    expect((await paths.getTrainingPathProgress(organizationId, actorId, shared.id, 1)).rows).toHaveLength(3);
    const exactProgress = (reviewerId: string, requestedEmployee: string, team: boolean) =>
      paths.getTrainingPathProgress(organizationId, reviewerId, shared.id, 1, team, { employeeId: requestedEmployee });
    expect(await exactProgress(manager.profileId, employeeId, true)).toMatchObject({
      total: 1,
      rows: [{ employeeId }]
    });
    expect(await exactProgress(manager.profileId, outside.employee.id, true)).toMatchObject({ total: 0, rows: [] });
    expect(await exactProgress(actorId, outside.employee.id, false)).toMatchObject({
      total: 1,
      rows: [{ employeeId: outside.employee.id }]
    });

    const [enrollmentRow] = await database.db
      .select()
      .from(database.courseEnrollment)
      .where(database.eq(database.courseEnrollment.employeeId, employeeId));
    await enrollment.waiveEnrollment(enrollmentRow.id, { actorId, reason: 'Course completion verified' });
    const reviewedAt = '2090-01-01T00:00:00.000000Z';
    const [call] = await database.db
      .insert(database.practiceCall)
      .values({
        organizationId,
        scenarioId: scenario.id,
        profileId: learnerId,
        status: 'ENDED',
        endedAt: database.sql`now()`,
        reviewedAt,
        reviewedBy: manager.profileId,
        transcript: [{ speaker: 'agent', text: 'Synthetic call', at: new Date().toISOString() }]
      })
      .returning();
    const QA = {
      callId: call.id,
      callReviewedAt: reviewedAt,
      decision: 'approved' as const,
      note: 'Ready for supervised calls.'
    };
    const [skill] = await database.db
      .insert(database.skill)
      .values({
        organizationId,
        name: 'Customer verification'
      })
      .returning();
    await database.db.insert(database.practiceScenarioSkill).values({ skillId: skill.id, scenarioId: scenario.id });
    const rating = { organizationId, skillId: skill.id, profileId: learnerId, practiceCallId: call.id, level: 4 };
    await database.db.insert(database.skillRating).values({ ...rating, source: 'PRACTICE' });
    const filteredTeam = (qa: 'call_review' | 'signoff') =>
      paths.getTrainingPathProgress(organizationId, manager.profileId, shared.id, 1, true, { qa });
    expect(await filteredTeam('call_review')).toMatchObject({ total: 1, rows: [{ employeeId }] });
    expect(await filteredTeam('signoff')).toMatchObject({ total: 0, rows: [] });
    await expect(
      paths.decideTrainingPathQa(organizationId, manager.profileId, shared.id, employeeId, QA)
    ).rejects.toMatchObject({ statusCode: 409 });
    await database.db.insert(database.skillRating).values({ ...rating, source: 'REVIEW', ratedBy: manager.profileId });
    expect(await filteredTeam('call_review')).toMatchObject({ total: 0, rows: [] });
    expect(await filteredTeam('signoff')).toMatchObject({ total: 1, rows: [{ employeeId }] });
    const qaCsv = await paths.exportTrainingPathProgress(organizationId, manager.profileId, shared.id, true, {
      qa: 'signoff'
    });
    expect(qaCsv.trimEnd().split('\r\n')).toHaveLength(2);
    expect(qaCsv).not.toContain('Synthetic call');
    const [current] = (await paths.getTrainingPathProgress(organizationId, manager.profileId, shared.id, 1, true)).rows;
    expect(current.readiness).toEqual({
      status: 'pending',
      callId: call.id,
      callReviewedAt: reviewedAt,
      useTeamReview: true
    });
    await expect(
      paths.decideTrainingPathQa(organizationId, manager.profileId, shared.id, indirect.employee.id, QA)
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(
      paths.decideTrainingPathQa(organizationId, manager.profileId, shared.id, outside.employee.id, QA)
    ).rejects.toMatchObject({ statusCode: 404 });

    await paths.decideTrainingPathQa(organizationId, manager.profileId, shared.id, employeeId, QA);
    expect(await filteredTeam('signoff')).toMatchObject({ total: 0, rows: [] });
    expect((await paths.listMyTrainingPaths(organizationId, learnerId))[0].readiness?.status).toBe('approved');
    await database.db
      .update(database.employee)
      .set({ managerId: outside.employee.id })
      .where(database.eq(database.employee.id, employeeId));
    await expect(
      paths.decideTrainingPathQa(organizationId, manager.profileId, shared.id, employeeId, QA)
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(
      (await paths.getTrainingPathProgress(organizationId, outside.profileId, shared.id, 1, true)).rows
    ).toMatchObject([{ employeeId, readiness: { status: 'approved' } }]);
  });

  it('retains historical QA decisions but requires new practice after required coursework is renewed', async () => {
    const paths = await import('@api/services/learning-paths');
    const { reopenExpiredCompletionCycle } = await import('@cio/db/queries/course/reset-progress');
    const required = await createCourse({ recertificationMonths: 1 });
    const optional = await createCourse({ recertificationMonths: 1 });
    const [scenario] = await database.db
      .insert(database.practiceScenario)
      .values({
        organizationId,
        title: 'Recurring CSKH call',
        customerName: 'Test caller',
        persona: 'Synthetic caller'
      })
      .returning();
    const path = await paths.createTrainingPath(organizationId, actorId, {
      title: 'Annual QA',
      description: '',
      sequential: true,
      practiceScenarioId: scenario.id,
      courses: [
        { courseId: required.id, required: true },
        { courseId: optional.id, required: false }
      ]
    });
    await paths.assignTrainingPath(organizationId, actorId, path.id, { employeeIds: [employeeId], dueDate: null });

    function readPath() {
      return paths.listMyTrainingPaths(organizationId, learnerId).then((entries) => entries[0]);
    }
    async function complete(courseId: string) {
      const [courseGroup] = await database.db
        .select({ groupId: database.course.groupId })
        .from(database.course)
        .where(database.eq(database.course.id, courseId));
      const [member] = await database.db
        .select({ id: database.groupmember.id })
        .from(database.groupmember)
        .where(
          database.and(
            database.eq(database.groupmember.groupId, courseGroup.groupId!),
            database.eq(database.groupmember.profileId, learnerId)
          )
        );
      const identity = { courseId, groupMemberId: member.id, profileId: learnerId };
      const completion = await enrollment.recordCourseCompletion({
        ...identity,
        completedAt: new Date().toISOString(),
        recertificationMonths: 1
      });
      if (!completion) throw new Error('Expected to record a new completion');
      return { identity, completion };
    }
    async function expire(id: string) {
      await database.db
        .update(database.courseCompletionRecord)
        .set({ validUntil: '2020-01-01T00:00:00Z' })
        .where(database.eq(database.courseCompletionRecord.id, id));
    }
    async function openRenewal(identity: Parameters<typeof reopenExpiredCompletionCycle>[1]) {
      expect(await database.db.transaction((tx) => reopenExpiredCompletionCycle(tx, identity))).toBe(1);
    }
    const callReviewedAt = '2090-01-01T00:00:00.000000Z';
    async function practiceAndApprove() {
      const [call] = await database.db
        .insert(database.practiceCall)
        .values({
          organizationId,
          scenarioId: scenario.id,
          profileId: learnerId,
          status: 'ENDED',
          endedAt: database.sql`now()`,
          reviewedAt: callReviewedAt,
          reviewedBy: actorId,
          reviewScore: 90,
          transcript: [{ speaker: 'agent', text: 'I can help check your request.', at: new Date().toISOString() }]
        })
        .returning();
      await paths.decideTrainingPathQa(organizationId, actorId, path.id, employeeId, {
        callId: call.id,
        callReviewedAt,
        decision: 'approved',
        note: 'Procedure correctly applied.'
      });
      return call.id;
    }

    const first = await complete(required.id);
    const nonRequired = await complete(optional.id);
    const firstCall = await practiceAndApprove();
    expect(await readPath()).toMatchObject({ completed: true, requiredExpired: 0, readiness: { status: 'approved' } });

    await expire(nonRequired.completion.id);
    await openRenewal(nonRequired.identity);
    expect(await readPath()).toMatchObject({ completed: true, requiredExpired: 0, readiness: { status: 'approved' } });

    await expire(first.completion.id);
    expect(await readPath()).toMatchObject({
      completed: false,
      requiredExpired: 1,
      readiness: { status: 'coursework' }
    });
    expect((await paths.getTrainingPathProgress(organizationId, actorId, path.id, 1)).rows[0]).toMatchObject({
      completed: false,
      requiredExpired: 1
    });

    await openRenewal(first.identity);
    expect((await complete(required.id)).completion.cycle_number).toBe(2);
    expect(await readPath()).toMatchObject({
      completed: true,
      requiredExpired: 0,
      readiness: { status: 'practice', note: null }
    });
    await expect(
      paths.decideTrainingPathQa(organizationId, actorId, path.id, employeeId, {
        callId: firstCall,
        callReviewedAt,
        decision: 'approved',
        note: 'Prior attempt'
      })
    ).rejects.toMatchObject({ statusCode: 409 });

    const renewedCall = await practiceAndApprove();
    expect(await readPath()).toMatchObject({ completed: true, readiness: { status: 'approved' } });
    const history = await database.db
      .select({ callId: database.learningPathQaDecision.callId })
      .from(database.learningPathQaDecision)
      .innerJoin(
        database.learningPathAssignment,
        database.eq(database.learningPathQaDecision.assignmentId, database.learningPathAssignment.id)
      )
      .where(database.eq(database.learningPathAssignment.pathId, path.id));
    expect(history.map(({ callId }) => callId).sort()).toEqual([firstCall, renewedCall].sort());
  });

  it('applies automatic path rules only for eligible future role changes and preserves earlier assignments', async () => {
    const paths = await import('@api/services/learning-paths');
    const roles = await import('@api/services/skills/roles');
    const course = await createCourse();
    const [role, other] = await database.db
      .insert(database.jobRole)
      .values([
        { organizationId, name: 'CSKH' },
        { organizationId, name: 'Telesales' }
      ])
      .returning();
    const foreignOrgId = randomUUID();
    await database.db.insert(database.organization).values({ id: foreignOrgId, name: 'Other organization' });
    const [foreignRole] = await database.db
      .insert(database.jobRole)
      .values({ organizationId: foreignOrgId, name: 'CSKH' })
      .returning();
    const path = await paths.createTrainingPath(organizationId, actorId, {
      title: 'CSKH induction',
      description: '',
      sequential: true,
      courses: [{ courseId: course.id, required: true }]
    });

    const add = (ids: string[]) => roles.setJobRoleEmployees(organizationId, role.id, { add: ids, remove: [] });
    await add([employeeId]);

    const enable = { roleId: role.id, enabled: true, dueDays: 14 };
    await expect(paths.saveTrainingPathRoleRule(organizationId, learnerId, path.id, enable)).rejects.toMatchObject({
      statusCode: 403
    });
    await expect(
      paths.saveTrainingPathRoleRule(organizationId, actorId, path.id, { ...enable, roleId: foreignRole.id })
    ).rejects.toMatchObject({ statusCode: 404 });
    const { id: ruleId } = await paths.saveTrainingPathRoleRule(organizationId, actorId, path.id, enable);
    expect(await paths.listTrainingPathRoleRules(organizationId, actorId, path.id)).toEqual({
      canAssign: true,
      rules: [{ roleId: role.id, roleName: 'CSKH', enabled: true, dueDays: 14 }]
    });

    const draft = (await createEmployee(null)).employee;
    const pausedEmployee = (await createEmployee(null)).employee;
    const suspendedId = randomUUID();
    await createProfile(suspendedId);
    const suspended = (await createEmployee(suspendedId, { status: 'SUSPENDED' })).employee;
    const result = await add([employeeId, draft.id, suspended.id]);
    expect(result.pathsAssigned).toBe(1);
    const report = await paths.getTrainingPathProgress(organizationId, actorId, path.id, 1);
    expect(report.rows).toMatchObject([{ employeeId: draft.id, automatic: true }]);
    const [assignment] = await database.db
      .select()
      .from(database.learningPathAssignment)
      .where(
        database.eq(
          database.learningPathAssignment.id,
          database.sql`(
        select id from learning_path_assignment where path_id = ${path.id} and employee_id = ${draft.id}
      )`
        )
      );
    expect(assignment.roleRuleId).toBe(ruleId);
    const elapsed = Date.parse(assignment.dueDate!) - Date.parse(assignment.createdAt);
    expect(Math.abs(elapsed - 14 * 86_400_000)).toBeLessThan(5000);
    expect(await add([draft.id])).toMatchObject({ pathsAssigned: 0 });
    const [courseAssignment] = await database.db
      .select()
      .from(database.courseEnrollment)
      .where(database.eq(database.courseEnrollment.employeeId, draft.id));
    expect(courseAssignment).toMatchObject({ courseId: course.id, kind: 'ASSIGNED' });

    await paths.saveTrainingPathRoleRule(organizationId, actorId, path.id, { ...enable, enabled: false });
    expect(await add([pausedEmployee.id])).toMatchObject({ pathsAssigned: 0 });
    expect(await paths.saveTrainingPathRoleRule(organizationId, actorId, path.id, enable)).toEqual({ id: ruleId });
    expect(await add([pausedEmployee.id])).toMatchObject({ pathsAssigned: 0 });
    const another = (await createEmployee(null)).employee;
    await database.db
      .update(database.course)
      .set({ isPublished: false })
      .where(database.eq(database.course.id, course.id));
    expect(await add([another.id])).toMatchObject({ pathsAssigned: 0 });
    expect((await paths.listTrainingPathRoleRules(organizationId, actorId, path.id)).canAssign).toBe(false);

    await roles.setJobRoleEmployees(organizationId, other.id, { add: [draft.id], remove: [] });
    expect((await paths.getTrainingPathProgress(organizationId, actorId, path.id, 1)).rows).toMatchObject([
      { employeeId: draft.id, automatic: true }
    ]);
  });

  it('archives and restores paths without revoking existing learning or silently re-enabling automatic rules', async () => {
    const paths = await import('@api/services/learning-paths');
    const roles = await import('@api/services/skills/roles');
    const required = await createCourse();
    const [role] = await database.db
      .insert(database.jobRole)
      .values({ organizationId, name: 'CSKH operations' })
      .returning();
    const path = await paths.createTrainingPath(organizationId, actorId, {
      title: 'Operational certification',
      description: '',
      sequential: true,
      courses: [{ courseId: required.id, required: true }]
    });
    await paths.assignTrainingPath(organizationId, actorId, path.id, { employeeIds: [employeeId], dueDate: null });
    const rule = { roleId: role.id, enabled: true, dueDays: 10 };
    await paths.saveTrainingPathRoleRule(organizationId, actorId, path.id, rule);
    await expect(paths.setTrainingPathLifecycle(organizationId, learnerId, path.id, true)).rejects.toMatchObject({
      statusCode: 403
    });
    const archived = await paths.setTrainingPathLifecycle(organizationId, actorId, path.id, true);
    expect(archived.archivedAt).not.toBeNull();
    expect(await paths.setTrainingPathLifecycle(organizationId, actorId, path.id, true)).toEqual(archived);
    expect((await paths.listTrainingPaths(organizationId, actorId))[0].archivedAt).not.toBeNull();
    expect((await paths.listMyTrainingPaths(organizationId, learnerId))[0].id).toBe(path.id);
    expect(await hasAccess(required.id)).toBe(true);
    expect((await paths.getTrainingPathProgress(organizationId, actorId, path.id, 1)).rows).toMatchObject([
      { employeeId, automatic: false }
    ]);
    expect(await paths.listTrainingPathRoleRules(organizationId, actorId, path.id)).toMatchObject({
      canAssign: false,
      rules: [{ roleId: role.id, enabled: false }]
    });

    const first = (await createEmployee(null)).employee;
    await expect(
      paths.assignTrainingPath(organizationId, actorId, path.id, { employeeIds: [first.id], dueDate: null })
    ).rejects.toMatchObject({ statusCode: 409 });
    await expect(paths.saveTrainingPathRoleRule(organizationId, actorId, path.id, rule)).rejects.toMatchObject({
      statusCode: 409
    });
    expect(await roles.setJobRoleEmployees(organizationId, role.id, { add: [first.id], remove: [] })).toMatchObject({
      pathsAssigned: 0
    });

    await database.db
      .update(database.course)
      .set({ isPublished: false })
      .where(database.eq(database.course.id, required.id));
    await expect(paths.setTrainingPathLifecycle(organizationId, actorId, path.id, false)).rejects.toMatchObject({
      statusCode: 400
    });
    await database.db
      .update(database.course)
      .set({ isPublished: true })
      .where(database.eq(database.course.id, required.id));
    expect(await paths.setTrainingPathLifecycle(organizationId, actorId, path.id, false)).toEqual({
      id: path.id,
      archivedAt: null
    });
    const second = (await createEmployee(null)).employee;
    expect(await roles.setJobRoleEmployees(organizationId, role.id, { add: [second.id], remove: [] })).toMatchObject({
      pathsAssigned: 0
    });
    expect((await paths.getTrainingPathProgress(organizationId, actorId, path.id, 1)).rows).toHaveLength(1);
    expect(
      await paths.assignTrainingPath(organizationId, actorId, path.id, { employeeIds: [first.id], dueDate: null })
    ).toMatchObject({ assigned: 1 });
  });

  it('records a new version from an accessible path without copying assignments, QA rules or the old definition', async () => {
    const paths = await import('@api/services/learning-paths');
    const required = await createCourse({ title: 'Initial procedure' });
    const revised = await createCourse({ title: 'Revised procedure' });
    const [role] = await database.db
      .insert(database.jobRole)
      .values({ organizationId, name: 'Versioned path team' })
      .returning();
    const originalInput = {
      title: 'Original path',
      description: '',
      sequential: true,
      courses: [{ courseId: required.id, required: true }]
    };
    const original = await paths.createTrainingPath(organizationId, actorId, originalInput);
    await paths.assignTrainingPath(organizationId, actorId, original.id, { employeeIds: [employeeId], dueDate: null });
    await paths.saveTrainingPathRoleRule(organizationId, actorId, original.id, {
      roleId: role.id,
      enabled: true,
      dueDays: 14
    });

    const copy = await paths.createTrainingPath(organizationId, actorId, {
      ...originalInput,
      title: 'New procedure path',
      basedOnPathId: original.id,
      courses: [{ courseId: revised.id, required: true }]
    });
    const pathsList = await paths.listTrainingPaths(organizationId, actorId);
    expect(pathsList.find((row) => row.id === copy.id)).toMatchObject({
      basedOnPathId: original.id,
      basedOnTitle: 'Original path',
      courses: [{ courseId: revised.id }]
    });
    expect(pathsList.find((row) => row.id === original.id)).toMatchObject({
      basedOnPathId: null,
      courses: [{ courseId: required.id }]
    });
    expect((await paths.listMyTrainingPaths(organizationId, learnerId)).map(({ id }) => id)).toEqual([original.id]);
    expect((await paths.getTrainingPathProgress(organizationId, actorId, copy.id, 1)).rows).toEqual([]);
    expect((await paths.listTrainingPathRoleRules(organizationId, actorId, copy.id)).rules).toEqual([]);
    const foreignOrg = randomUUID();
    await database.db.insert(database.organization).values({ id: foreignOrg, name: 'Other tenant' });
    const [foreignPath] = await database.db
      .insert(database.learningPath)
      .values({
        organizationId: foreignOrg,
        title: 'Private foreign path'
      })
      .returning();
    await expect(
      paths.createTrainingPath(organizationId, actorId, {
        ...originalInput,
        basedOnPathId: foreignPath.id
      })
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(
      database.db.insert(database.learningPath).values({
        organizationId,
        title: 'Invalid cross-tenant lineage',
        basedOnPathId: foreignPath.id
      })
    ).rejects.toMatchObject({ cause: { code: '23503', constraint_name: 'learning_path_based_on_org_fk' } });
  });

  it('summarizes every matching assignment before pagination and keeps team report totals scoped', async () => {
    const paths = await import('@api/services/learning-paths');
    const required = await createCourse();
    const path = await paths.createTrainingPath(organizationId, actorId, {
      title: 'QA reporting',
      description: '',
      sequential: true,
      courses: [{ courseId: required.id, required: true }]
    });
    const overdue: string[] = [];
    for (let index = 0; index < 26; index++) {
      const { employee } = await createEmployee(null, { fullname: 'Operations ' + (index + 1) });
      overdue.push(employee.id);
    }
    await paths.assignTrainingPath(organizationId, actorId, path.id, {
      employeeIds: overdue,
      dueDate: '2020-01-01T00:00:00Z'
    });
    const directProfile = randomUUID();
    await createProfile(directProfile);
    const { employee: direct } = await createEmployee(directProfile, {
      fullname: 'Nguyễn Văn M%_',
      managerId: employeeId
    });
    await paths.assignTrainingPath(organizationId, actorId, path.id, {
      employeeIds: [direct.id],
      dueDate: new Date(Date.now() + 3 * 86_400_000).toISOString()
    });
    const report = await paths.getTrainingPathProgress(organizationId, actorId, path.id, 1);
    expect(report.rows).toHaveLength(25);
    expect(report).toMatchObject({
      summary: { assigned: 27, overdue: 26, dueSoon: 1, active: 0 },
      total: 27,
      hasMore: true
    });
    const overdueTail = await paths.getTrainingPathProgress(organizationId, actorId, path.id, 2, false, {
      status: 'overdue'
    });
    expect(overdueTail).toMatchObject({ summary: { assigned: 27, overdue: 26 }, total: 26, hasMore: false });
    expect(overdueTail.rows).toHaveLength(1);
    const scoped = await paths.getTrainingPathProgress(organizationId, learnerId, path.id, 1, true, {
      search: 'Nguyen',
      status: 'dueSoon'
    });
    expect(scoped).toMatchObject({
      summary: { assigned: 1, overdue: 0, dueSoon: 1 },
      total: 1,
      rows: [{ employeeId: direct.id }]
    });
    const punctuation = await paths.getTrainingPathProgress(organizationId, actorId, path.id, 1, false, {
      search: '%_'
    });
    expect(punctuation).toMatchObject({ total: 1, rows: [{ employeeId: direct.id }] });
    const csv = await paths.exportTrainingPathProgress(organizationId, learnerId, path.id, true, {});
    expect(csv).toContain(direct.employeeCode);
    expect(csv).toContain('Nguyễn Văn M%_');
    expect(csv).not.toContain('Operations');
    expect(csv.split('\r\n')).toHaveLength(3);
    const all = await paths.exportTrainingPathProgress(organizationId, actorId, path.id, false, { status: 'overdue' });
    expect(all.split('\r\n')).toHaveLength(28);
    expect(all).not.toContain(direct.employeeCode);
  });

  it('keeps assignment, reporting and team export correct for a 500-person cohort', async () => {
    const paths = await import('@api/services/learning-paths');
    const [role] = await database.db
      .insert(database.jobRole)
      .values({ organizationId, name: '2026 telesales intake' })
      .returning({ id: database.jobRole.id });
    const prefix = organizationId.slice(0, 8);
    const fixtures = Array.from({ length: 501 }, (_, index) => {
      const code = 'SCALE' + String(index + 1).padStart(4, '0');
      return { id: randomUUID(), code, email: `${prefix}-${index}@example.test`, direct: index < 400 };
    });
    const fixtureByProfile = new Map<string, (typeof fixtures)[number]>(
      fixtures.map((fixture) => [fixture.id, fixture])
    );
    await database.db
      .insert(database.user)
      .values(fixtures.map(({ id, code, email }) => ({ id, name: code, email, emailVerified: true })));
    await database.db
      .insert(database.profile)
      .values(fixtures.map(({ id, code, email }) => ({ id, username: code + prefix, fullname: code, email })));
    const members = await database.db
      .insert(database.organizationmember)
      .values(
        fixtures.map(({ id, email }) => ({
          organizationId,
          profileId: id,
          email,
          roleId: 3,
          status: 'ACTIVE' as const
        }))
      )
      .returning({ id: database.organizationmember.id, profileId: database.organizationmember.profileId });
    await database.db.insert(database.employee).values(
      members.map((member) => {
        const fixture = fixtureByProfile.get(member.profileId!)!;
        return {
          organizationId,
          memberId: member.id,
          employeeCode: fixture.code,
          fullname: fixture.code,
          email: fixture.email,
          jobRoleId: role.id,
          managerId: fixture.direct ? employeeId : null,
          status: 'ACTIVE'
        };
      })
    );
    const preview = await paths.previewTrainingPathRoleTargets(organizationId, actorId, role.id);
    expect(preview.truncated).toBe(true);
    expect(preview.employees).toHaveLength(500);
    expect(preview.employees.at(-1)?.employeeCode).toBe('SCALE0500');
    const openingPage = await paths.previewTrainingPathRoleTargets(organizationId, actorId, role.id, 1);
    expect(openingPage).toMatchObject({ page: 1, pageSize: 100, total: 501, hasMore: true });
    expect(openingPage.employees).toHaveLength(100);
    expect(openingPage.employees[0]?.employeeCode).toBe('SCALE0001');
    const closingPage = await paths.previewTrainingPathRoleTargets(organizationId, actorId, role.id, 6);
    expect(closingPage).toMatchObject({ page: 6, total: 501, hasMore: false });
    expect(closingPage.employees.map(({ employeeCode }) => employeeCode)).toEqual(['SCALE0501']);

    const courses = await Promise.all(Array.from({ length: 3 }, () => createCourse()));
    const path = await paths.createTrainingPath(organizationId, actorId, {
      title: 'Telesales at scale',
      description: '',
      sequential: true,
      courses: courses.map(({ id }) => ({ courseId: id, required: true }))
    });
    const targets = {
      employeeIds: preview.employees.map(({ id }) => id),
      dueDate: new Date(Date.now() + 3 * 86_400_000).toISOString()
    };
    const start = performance.now();
    expect(await paths.assignTrainingPath(organizationId, actorId, path.id, targets)).toEqual({
      assigned: 500,
      existing: 0
    });
    const assignedAt = performance.now();
    expect(await paths.assignTrainingPath(organizationId, actorId, path.id, targets)).toEqual({
      assigned: 0,
      existing: 500
    });
    const [enrollments] = await database.db
      .select({ count: database.sql<number>`count(*)::int` })
      .from(database.courseEnrollment)
      .where(
        database.inArray(
          database.courseEnrollment.courseId,
          courses.map(({ id }) => id)
        )
      );
    expect(enrollments.count).toBe(1500);

    const first = await paths.getTrainingPathProgress(organizationId, actorId, path.id, 1);
    expect(first).toMatchObject({ total: 500, hasMore: true, summary: { assigned: 500, dueSoon: 500 } });
    expect(first.rows).toHaveLength(25);
    const last = await paths.getTrainingPathProgress(organizationId, actorId, path.id, 20);
    expect(last).toMatchObject({ total: 500, hasMore: false });
    expect(last.rows.at(-1)?.employeeCode).toBe('SCALE0500');
    const team = await paths.getTrainingPathProgress(organizationId, learnerId, path.id, 1, true);
    expect(team).toMatchObject({ total: 400, summary: { assigned: 400, dueSoon: 400 } });
    const filtered = await paths.getTrainingPathProgress(organizationId, actorId, path.id, 1, false, {
      search: 'scale0500'
    });
    expect(filtered.rows.map(({ employeeCode }) => employeeCode)).toEqual(['SCALE0500']);

    const organizationCsv = await paths.exportTrainingPathProgress(organizationId, actorId, path.id, false, {});
    const teamCsv = await paths.exportTrainingPathProgress(organizationId, learnerId, path.id, true, {});
    expect(organizationCsv.trimEnd().split('\r\n')).toHaveLength(501);
    expect(teamCsv.trimEnd().split('\r\n')).toHaveLength(401);
    expect(teamCsv).not.toContain('SCALE0401');
    expect(mocks.email).not.toHaveBeenCalled();
    console.info(
      `500 learners, 3 courses: assigned in ${Math.round(assignedAt - start)}ms; assignments, reports and exports verified in ${Math.round(performance.now() - start)}ms`
    );
  }, 45000);

  it('audits a deadline change without touching enrollments and blocks unauthorized or stale changes', async () => {
    const paths = await import('@api/services/learning-paths');
    const course = await createCourse();
    const path = await paths.createTrainingPath(organizationId, actorId, {
      title: 'Deadline adjustment',
      description: '',
      sequential: true,
      courses: [{ courseId: course.id, required: true }]
    });
    const initial = '2026-11-24T03:00:00.000Z';
    const extended = '2026-12-01T03:00:00.000Z';
    await paths.assignTrainingPath(organizationId, actorId, path.id, { employeeIds: [employeeId], dueDate: initial });
    const memberships = () =>
      database.db
        .select()
        .from(database.courseEnrollment)
        .where(database.eq(database.courseEnrollment.courseId, course.id));
    const previousEnrollments = await memberships();
    const change = {
      expectedDueDate: initial,
      expectedRevision: 0,
      dueDate: '2026-12-01T10:00:00+07:00',
      reason: 'Different shift'
    };
    await expect(
      paths.changeTrainingPathDeadline(organizationId, learnerId, path.id, employeeId, change)
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      paths.getTrainingPathDeadlineHistory(organizationId, learnerId, path.id, employeeId)
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(await paths.changeTrainingPathDeadline(organizationId, actorId, path.id, employeeId, change)).toEqual({
      dueDate: extended,
      dueRevision: 1,
      changed: true
    });
    expect(await memberships()).toEqual(previousEnrollments);
    await expect(
      paths.changeTrainingPathDeadline(organizationId, actorId, path.id, employeeId, change)
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(
      await paths.changeTrainingPathDeadline(organizationId, actorId, path.id, employeeId, {
        ...change,
        expectedDueDate: extended,
        expectedRevision: 1
      })
    ).toEqual({ dueDate: extended, dueRevision: 1, changed: false });
    expect(await paths.getTrainingPathDeadlineHistory(organizationId, actorId, path.id, employeeId)).toMatchObject([
      { previousDueDate: initial, dueDate: extended, reason: 'Different shift', changedByName: actorId }
    ]);
    await paths.changeTrainingPathDeadline(organizationId, actorId, path.id, employeeId, {
      expectedDueDate: extended,
      expectedRevision: 1,
      dueDate: initial,
      reason: 'Return to the original date'
    });
    await expect(
      paths.changeTrainingPathDeadline(organizationId, actorId, path.id, employeeId, change)
    ).rejects.toMatchObject({ statusCode: 409 });
    await paths.changeTrainingPathDeadline(organizationId, actorId, path.id, employeeId, {
      expectedDueDate: initial,
      expectedRevision: 2,
      dueDate: null,
      reason: 'No deadline for this role'
    });
    expect((await paths.listMyTrainingPaths(organizationId, learnerId))[0].dueDate).toBeNull();
    const simultaneous = await Promise.allSettled(
      [initial, extended].map((dueDate) =>
        paths.changeTrainingPathDeadline(organizationId, actorId, path.id, employeeId, {
          expectedDueDate: null,
          expectedRevision: 3,
          dueDate,
          reason: 'Concurrent synthetic change'
        })
      )
    );
    expect(simultaneous.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(simultaneous.find((result) => result.status === 'rejected')).toMatchObject({
      reason: { statusCode: 409 }
    });
    await paths.setTrainingPathLifecycle(organizationId, actorId, path.id, true);
    await expect(
      paths.changeTrainingPathDeadline(organizationId, actorId, path.id, employeeId, {
        ...change,
        expectedDueDate: null,
        expectedRevision: 3
      })
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('selects only verified, unfinished, active learners for explicitly enabled path reminders', async () => {
    const paths = await import('@api/services/learning-paths');
    const { listLearningPathDeadlineReminders } = await import('@cio/db/queries/notifications');
    const course = await createCourse();
    const path = await paths.createTrainingPath(organizationId, actorId, {
      title: 'Training with email reminders',
      description: '',
      sequential: true,
      courses: [{ courseId: course.id, required: true }]
    });
    const dueDate = '2026-12-01T05:00:00.000Z'; // Dec 1, 12:00 in Vietnam.
    await paths.assignTrainingPath(organizationId, actorId, path.id, { employeeIds: [employeeId], dueDate });
    await database.db
      .update(database.profile)
      .set({ email, isEmailVerified: true })
      .where(database.eq(database.profile.id, learnerId));
    const rows = async (date: string) =>
      (await listLearningPathDeadlineReminders(new Date(date))).filter((row) => row.pathId === path.id);
    const oneWeekBefore = '2026-11-23T18:00:00.000Z'; // Nov 24, 01:00 in Vietnam.
    expect(await rows(oneWeekBefore)).toEqual([]);
    await expect(paths.setTrainingPathReminders(organizationId, learnerId, path.id, true)).rejects.toMatchObject({
      statusCode: 403
    });
    await paths.setTrainingPathReminders(organizationId, actorId, path.id, true);
    expect(await rows(oneWeekBefore)).toMatchObject([{ email, profileId: learnerId, dueDate, daysUntilDue: 7 }]);
    expect(await rows('2026-11-30T18:00:00.000Z')).toMatchObject([{ daysUntilDue: 0 }]);
    expect(await rows('2026-12-01T18:00:00.000Z')).toMatchObject([{ daysUntilDue: -1 }]);
    expect(await rows('2026-12-02T18:00:00.000Z')).toEqual([]);
    await database.db
      .update(database.profile)
      .set({ isEmailVerified: false })
      .where(database.eq(database.profile.id, learnerId));
    expect(await rows(oneWeekBefore)).toEqual([]);
    await database.db
      .update(database.profile)
      .set({ isEmailVerified: true })
      .where(database.eq(database.profile.id, learnerId));

    await paths.setTrainingPathLifecycle(organizationId, actorId, path.id, true);
    expect(await rows(oneWeekBefore)).toEqual([]);
    await expect(paths.setTrainingPathReminders(organizationId, actorId, path.id, true)).rejects.toMatchObject({
      statusCode: 409
    });
    await paths.setTrainingPathLifecycle(organizationId, actorId, path.id, false);
    expect(await rows(oneWeekBefore)).toEqual([]);
    await paths.setTrainingPathReminders(organizationId, actorId, path.id, true);
    const [courseEnrollment] = await database.db
      .select({ id: database.courseEnrollment.id })
      .from(database.courseEnrollment)
      .where(database.eq(database.courseEnrollment.courseId, course.id));
    await enrollment.waiveEnrollment(courseEnrollment.id, { actorId, reason: 'Already qualified' });
    expect(await rows(oneWeekBefore)).toEqual([]);
    expect(mocks.email).not.toHaveBeenCalled();
  });

  it('offers voluntary evaluations per cycle and withholds averages for small cohorts', async () => {
    const paths = await import('@api/services/learning-paths');
    const evaluation = await import('@api/services/learning-path-evaluations');
    const training = await createCourse({ recertificationMonths: 1 });
    const path = await paths.createTrainingPath(organizationId, actorId, {
      title: 'Evaluated path',
      description: '',
      sequential: true,
      courses: [{ courseId: training.id, required: true }]
    });
    await paths.assignTrainingPath(organizationId, actorId, path.id, { employeeIds: [employeeId], dueDate: null });
    await expect(evaluation.setPathEvaluationEnabled(organizationId, learnerId, path.id, true)).rejects.toMatchObject({
      statusCode: 403
    });
    expect(await evaluation.listMyPathEvaluations(organizationId, learnerId)).toEqual([]);
    await evaluation.setPathEvaluationEnabled(organizationId, actorId, path.id, true);
    expect(await evaluation.listMyPathEvaluations(organizationId, learnerId)).toEqual([]);

    const [member] = await database.db
      .select({ id: database.groupmember.id })
      .from(database.groupmember)
      .where(
        database.and(
          database.eq(database.groupmember.profileId, learnerId),
          database.eq(database.groupmember.groupId, training.groupId!)
        )
      );
    const completion = await enrollment.recordCourseCompletion({
      courseId: training.id,
      groupMemberId: member.id,
      profileId: learnerId,
      completedAt: new Date().toISOString(),
      recertificationMonths: 1
    });
    const [active] = await evaluation.listMyPathEvaluations(organizationId, learnerId);
    expect(active.phases).toMatchObject([
      { phase: 'after_learning', available: true },
      { phase: 'on_the_job', available: false }
    ]);

    const input = { cycle: active.cycle, phase: 'after_learning' as const, score: 5 };
    await expect(
      evaluation.submitPathEvaluation(organizationId, learnerId, path.id, { ...input, phase: 'on_the_job' })
    ).rejects.toMatchObject({ statusCode: 409 });
    await expect(
      evaluation.submitPathEvaluation(organizationId, learnerId, path.id, {
        ...input,
        cycle: '00000000000000000000000000000000'
      })
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(await evaluation.submitPathEvaluation(organizationId, learnerId, path.id, input)).toMatchObject({
      alreadySubmitted: false
    });
    expect(
      await evaluation.submitPathEvaluation(organizationId, learnerId, path.id, { ...input, score: 1 })
    ).toMatchObject({ alreadySubmitted: true });
    const summary = await evaluation.getPathEvaluationSummary(organizationId, actorId, path.id);
    expect(summary).toMatchObject({
      minimum: 5,
      phases: [
        { phase: 'after_learning', count: 1, average: null },
        { phase: 'on_the_job', count: 0, average: null }
      ]
    });
    await expect(evaluation.getPathEvaluationSummary(organizationId, learnerId, path.id)).rejects.toMatchObject({
      statusCode: 403
    });

    const earlier = new Date(Date.now() - 16 * 86_400_000).toISOString();
    await database.db
      .update(database.learningPathAssignment)
      .set({ createdAt: earlier })
      .where(database.eq(database.learningPathAssignment.pathId, path.id));
    await database.db
      .update(database.courseCompletionRecord)
      .set({ completedAt: earlier })
      .where(database.eq(database.courseCompletionRecord.id, completion!.id));
    expect(
      await evaluation.submitPathEvaluation(organizationId, learnerId, path.id, {
        cycle: active.cycle,
        phase: 'on_the_job',
        noOpportunity: true
      })
    ).toMatchObject({ submitted: true, alreadySubmitted: false });
    expect(
      await evaluation.submitPathEvaluation(organizationId, learnerId, path.id, {
        ...input,
        phase: 'on_the_job'
      })
    ).toMatchObject({ submitted: true, alreadySubmitted: true });

    const others = [];
    for (let index = 0; index < 5; index++) others.push((await createEmployee(null)).employee.id);
    await paths.assignTrainingPath(organizationId, actorId, path.id, { employeeIds: others, dueDate: null });
    const assignments = await database.db
      .select()
      .from(database.learningPathAssignment)
      .where(
        database.and(
          database.eq(database.learningPathAssignment.pathId, path.id),
          database.inArray(database.learningPathAssignment.employeeId, others)
        )
      );
    const [extra, ...cohort] = assignments;
    const cohortResponses = cohort.map(({ id }) => ({
      assignmentId: id,
      cycleKey: '11111111111111111111111111111111',
      phase: 'after_learning' as const,
      score: 4
    }));
    await expect(
      database.db.insert(database.learningPathEvaluation).values({
        ...cohortResponses[0],
        score: null
      })
    ).rejects.toThrow();
    await database.db
      .insert(database.learningPathEvaluation)
      .values([
        ...cohortResponses,
        ...cohortResponses.map((response) => ({ ...response, phase: 'on_the_job' as const }))
      ]);
    expect((await evaluation.getPathEvaluationSummary(organizationId, actorId, path.id)).phases).toMatchObject([
      { phase: 'after_learning', count: 5, average: 4.2 },
      { phase: 'on_the_job', count: 5, notApplied: 1, average: null }
    ]);
    await database.db.insert(database.learningPathEvaluation).values({
      ...cohortResponses[0],
      assignmentId: extra.id,
      phase: 'on_the_job',
      score: 5
    });
    expect((await evaluation.getPathEvaluationSummary(organizationId, actorId, path.id)).phases).toMatchObject([
      { phase: 'after_learning', count: 5, average: 4.2 },
      { phase: 'on_the_job', count: 6, notApplied: 1, average: 4.2 }
    ]);
    await evaluation.setPathEvaluationEnabled(organizationId, actorId, path.id, false);
    expect(await evaluation.listMyPathEvaluations(organizationId, learnerId)).toEqual([]);
  });

  it('rejects unavailable course and mixed employee IDs without assigning anyone', async () => {
    const paths = await import('@api/services/learning-paths');
    const course = await createCourse();
    const hidden = await createCourse({ isPublished: false });
    const input = { title: 'Telesales onboarding', description: '', sequential: false };
    await expect(
      paths.createTrainingPath(organizationId, actorId, {
        ...input,
        courses: [{ courseId: hidden.id, required: true }]
      })
    ).rejects.toMatchObject({ statusCode: 400 });

    const path = await paths.createTrainingPath(organizationId, actorId, {
      ...input,
      courses: [{ courseId: course.id, required: true }]
    });
    const assignment = { employeeIds: [employeeId, randomUUID()], dueDate: null };
    await expect(paths.assignTrainingPath(organizationId, actorId, path.id, assignment)).rejects.toMatchObject({
      statusCode: 400
    });
    await expect(paths.listTrainingPaths(organizationId, learnerId)).rejects.toMatchObject({ statusCode: 403 });
    expect(await paths.listMyTrainingPaths(organizationId, learnerId)).toEqual([]);
    expect(await hasAccess(course.id)).toBe(false);
  });

  it('scopes path role previews to eligible members and searches literal course titles', async () => {
    const paths = await import('@api/services/learning-paths');
    const otherOrg = randomUUID();
    await database.db.insert(database.organization).values({ id: otherOrg, name: 'Other path organization' });
    const [role, foreignRole] = await database.db
      .insert(database.jobRole)
      .values([
        { organizationId, name: 'Telesales' },
        { organizationId: otherOrg, name: 'Telesales elsewhere' }
      ])
      .returning();
    const eligible = await createEmployee(null, { status: 'INVITED', jobRoleId: role.id });
    await createEmployee(null, { status: 'SUSPENDED', jobRoleId: role.id });
    await createEmployee(null, { status: 'LEFT', jobRoleId: role.id });

    expect(await paths.listTrainingPathRoles(organizationId, actorId)).toEqual([{ id: role.id, name: role.name }]);
    await expect(paths.previewTrainingPathRoleTargets(organizationId, learnerId, role.id)).rejects.toMatchObject({
      statusCode: 403
    });
    await expect(paths.previewTrainingPathRoleTargets(organizationId, actorId, foreignRole.id)).rejects.toMatchObject({
      statusCode: 404
    });
    const preview = await paths.previewTrainingPathRoleTargets(organizationId, actorId, role.id);
    expect(preview.employees.map(({ id }) => id)).toEqual([eligible.employee.id]);
    expect(preview.truncated).toBe(false);

    const exact = await createCourse({ title: 'Attainment 100%' });
    await createCourse({ title: 'Attainment 1000' });
    expect(await paths.searchTrainingPathCourses(organizationId, actorId, '100%')).toEqual([
      { id: exact.id, title: exact.title }
    ]);
  });

  it('self-enrolls an active employee and reports a self-paced course', async () => {
    const course = await createCourse();
    const result = await service.selfEnroll(organizationId, course.id, { id: learnerId, email });
    expect(result.alreadyJoined).toBe(false);
    expect(await hasAccess(course.id)).toBe(true);

    const learning = await courseQueries.getEnrolledCourses({ orgId: organizationId, profileId: learnerId });
    expect(learning).toHaveLength(1);
    expect(learning[0].enrollment).toMatchObject({ kind: 'SELF', state: 'not_started', dueDate: null });
    expect((await service.selfEnroll(organizationId, course.id, { id: learnerId, email })).alreadyJoined).toBe(true);
  });

  it('assigns courses by department, keeps existing rows on repeat and prefers the assignment for the learner', async () => {
    const course = await createCourse();
    await service.selfEnroll(organizationId, course.id, { id: learnerId, email });
    const input = {
      courseIds: [course.id],
      filter: { departments: ['Sales'] },
      dueDate: '2030-01-01T00:00:00.000Z',
      batchLabel: 'Onboarding 11/2026',
      message: 'Welcome',
      sendEmail: true
    };
    expect(await service.assignCourses(organizationId, actorId, input)).toEqual({ assigned: 1, existing: 0 });
    expect(await service.assignCourses(organizationId, actorId, input)).toEqual({ assigned: 0, existing: 1 });
    expect(mocks.email).toHaveBeenCalledTimes(2);

    const learning = await courseQueries.getEnrolledCourses({ orgId: organizationId, profileId: learnerId });
    expect(learning[0].enrollment).toMatchObject({
      kind: 'ASSIGNED',
      batchLabel: 'Onboarding 11/2026',
      dueDate: '2030-01-01T00:00:00.000Z'
    });
  });

  it('assigns a draft employee and materializes the course membership on activation', async () => {
    const course = await createCourse({ isPublished: false });
    const draft = await createEmployee(null);
    await service.assignCourses(organizationId, actorId, {
      courseIds: [course.id],
      employeeIds: [draft.employee.id],
      message: '',
      sendEmail: false
    });
    const rows = await enrollment.listEmployeeEnrollments(draft.employee.id);
    expect(rows).toHaveLength(1);

    const profileId = randomUUID();
    await createProfile(profileId);
    await database.db
      .update(database.organizationmember)
      .set({ profileId, status: 'ACTIVE' })
      .where(database.eq(database.organizationmember.id, draft.member.id));
    await database.db
      .update(database.employee)
      .set({ status: 'ACTIVE', activatedAt: new Date().toISOString() })
      .where(database.eq(database.employee.id, draft.employee.id));
    await employeeQueries.enrollEmployee(draft.employee.id);
    const members = await database.db
      .select()
      .from(database.groupmember)
      .where(database.eq(database.groupmember.profileId, profileId));
    expect(members).toHaveLength(1);
    expect(await hasAccess(course.id, profileId)).toBe(true);
  });

  it('computes overdue, waived, completed and expired states', async () => {
    const course = await createCourse({ recertificationMonths: 12 });
    await service.assignCourses(organizationId, actorId, {
      courseIds: [course.id],
      employeeIds: [employeeId],
      dueDate: '2020-01-01T00:00:00.000Z',
      message: '',
      sendEmail: false
    });
    const [row] = await enrollment.listCourseEnrollments(course.id);
    expect(row.state).toBe('overdue');

    await service.waiveEnrollment(course.id, row.id, actorId, { reason: 'Certified elsewhere' });
    expect(await stateOf(row.id)).toBe('waived');
    await database.db
      .update(database.courseEnrollment)
      .set({ status: 'ACTIVE', dueDate: '2030-01-01T00:00:00.000Z' })
      .where(database.eq(database.courseEnrollment.id, row.id));

    const [member] = await database.db
      .select()
      .from(database.groupmember)
      .where(database.eq(database.groupmember.profileId, learnerId));
    const completedAt = new Date().toISOString();
    const cycle = {
      courseId: course.id,
      groupMemberId: member.id,
      profileId: learnerId,
      completedAt,
      recertificationMonths: 12
    };
    expect(await enrollment.recordCourseCompletion(cycle)).not.toBeNull();
    expect(await enrollment.recordCourseCompletion(cycle)).toBeNull();
    expect(await stateOf(row.id)).toBe('completed');

    await database.db
      .update(database.courseCompletionRecord)
      .set({ validUntil: '2020-06-01T00:00:00.000Z' })
      .where(database.eq(database.courseCompletionRecord.profileId, learnerId));
    expect(await stateOf(row.id)).toBe('expired');
    await enrollment.updateEnrollmentDueDate(row.id, '2031-01-01T00:00:00.000Z');
    const expired = await enrollment.listEnrollmentsToReopen();
    expect(expired.map((item) => item.enrollmentId)).toContain(row.id);
  });

  describe('recertification cycles', () => {
    async function completeExpiredCycle(courseId: string) {
      const [member] = await database.db
        .select()
        .from(database.groupmember)
        .where(database.eq(database.groupmember.profileId, learnerId));
      const [lesson] = await database.db
        .select()
        .from(database.lesson)
        .where(database.eq(database.lesson.courseId, courseId));
      const [exercise] = await database.db
        .insert(database.exercise)
        .values({ courseId, title: 'Final quiz', slug: randomUUID(), order: 2 })
        .returning();
      await database.db
        .insert(database.lessonCompletion)
        .values({ lessonId: lesson.id, profileId: learnerId, isComplete: true });
      await database.db
        .insert(database.submission)
        .values({ exerciseId: exercise.id, submittedBy: member.id, courseId, total: 8 });
      const cycle = {
        courseId,
        groupMemberId: member.id,
        profileId: learnerId,
        completedAt: '2024-01-01T00:00:00.000Z',
        recertificationMonths: 12
      };
      expect(await enrollment.recordCourseCompletion(cycle)).not.toBeNull();
      await database.db
        .update(database.groupmember)
        .set({ completedAt: cycle.completedAt })
        .where(database.eq(database.groupmember.id, member.id));
      return { member, cycle };
    }

    it('keeps renewal diagnostic recommendations scoped to a reopened cycle without changing progress', async () => {
      const diagnostic = await import('@api/services/course/renewal-diagnostic');
      const recertification = await import('@api/services/course/recertification');
      const { getLatestRecertificationCycle } = await import('@cio/db/queries/course/recertification');
      const course = await createCourse({ recertificationMonths: 12 });
      await service.assignCourses(organizationId, actorId, {
        courseIds: [course.id],
        employeeIds: [employeeId],
        message: '',
        sendEmail: false
      });
      const { member, cycle } = await completeExpiredCycle(course.id);
      const [section] = await database.db
        .insert(database.courseSection)
        .values({ courseId: course.id, title: 'Customer verification', order: 1 })
        .returning();
      const [mandatory] = await database.db
        .insert(database.courseSection)
        .values({ courseId: course.id, title: 'Required review', order: 2 })
        .returning();
      const trainerId = randomUUID();
      await createProfile(trainerId);
      await createEmployee(trainerId, { roles: ['LND'] });
      const first = randomUUID();
      const second = randomUUID();
      const questionId = randomUUID();
      const config = {
        questions: [
          {
            id: questionId,
            sectionId: section.id,
            text: 'Identify the caller?',
            options: [
              { id: first, text: 'Verify' },
              { id: second, text: 'Skip' }
            ],
            correctOptionId: first
          }
        ]
      };
      await expect(diagnostic.writeDiagnosticAuthor(course.id, learnerId, config)).rejects.toMatchObject({
        statusCode: 403
      });
      const author = await diagnostic.writeDiagnosticAuthor(course.id, trainerId, config);
      expect(await diagnostic.readLearnerDiagnostic(course.id, learnerId)).toEqual({ status: 'unavailable' });
      await expect(
        diagnostic.submitLearnerDiagnostic(course.id, learnerId, {
          revision: author.revision,
          answers: [{ questionId, optionId: first }]
        })
      ).rejects.toMatchObject({ statusCode: 409 });
      await recertification.startCourseRecertification(course.id, learnerId);
      const ready = await diagnostic.readLearnerDiagnostic(course.id, learnerId);
      expect(ready).toMatchObject({ status: 'ready', revision: author.revision, questions: [{ id: questionId }] });
      expect(JSON.stringify(ready)).not.toContain('correctOptionId');
      const before = await database.db
        .select()
        .from(database.groupmember)
        .where(database.eq(database.groupmember.id, member.id));
      const input = { revision: author.revision, answers: [{ questionId, optionId: first }] };
      const results = await Promise.all([
        diagnostic.submitLearnerDiagnostic(course.id, learnerId, input),
        diagnostic.submitLearnerDiagnostic(course.id, learnerId, input)
      ]);
      expect(results[0]).toEqual(results[1]);
      expect(results[0].recommendations).toMatchObject([
        { sectionId: section.id, recommendation: 'mastered' },
        { sectionId: mandatory.id, recommendation: 'review', reason: 'mandatory' }
      ]);
      expect(
        await database.db.select().from(database.groupmember).where(database.eq(database.groupmember.id, member.id))
      ).toEqual(before);
      expect(
        await database.db
          .select()
          .from(database.courseCompletionRecord)
          .where(database.eq(database.courseCompletionRecord.courseId, course.id))
      ).toHaveLength(1);
      expect(
        await database.db
          .select()
          .from(database.courseCertificateIssue)
          .where(database.eq(database.courseCertificateIssue.courseId, course.id))
      ).toHaveLength(0);
      const changed = await diagnostic.writeDiagnosticAuthor(course.id, trainerId, config);
      expect(changed.revision).not.toBe(author.revision);
      await expect(diagnostic.submitLearnerDiagnostic(course.id, learnerId, input)).rejects.toMatchObject({
        statusCode: 409
      });
      const otherCourse = await createCourse({ recertificationMonths: 12 });
      await expect(diagnostic.writeDiagnosticAuthor(otherCourse.id, trainerId, config)).rejects.toMatchObject({
        statusCode: 400
      });

      // Course completion takes the same cycle lock. Hold it until the learner request is
      // waiting on that row, then commit a newer completion record before releasing the lock.
      let delayedSubmission: Promise<unknown> | undefined;
      await database.db.transaction(async (tx) => {
        expect(await getLatestRecertificationCycle(course.id, learnerId, tx, true)).toMatchObject({ reopened: true });
        delayedSubmission = diagnostic
          .submitLearnerDiagnostic(course.id, learnerId, {
            ...input,
            revision: changed.revision
          })
          .then(
            (value) => value,
            (error: unknown) => error
          );
        await vi.waitFor(
          async () => {
            await tx.execute(database.sql`select pg_stat_clear_snapshot()`);
            const [blocked] = await tx.execute<{ waiting: boolean }>(database.sql`
            select exists (
              select 1 from pg_stat_activity
              where pg_backend_pid() = any(pg_blocking_pids(pid))
                and query like ${'%from course_completion_record%for update%'}
            ) waiting
          `);
            expect(blocked?.waiting).toBe(true);
          },
          { timeout: 3000 }
        );
        expect(
          await enrollment.recordCourseCompletion({ ...cycle, completedAt: new Date().toISOString() }, tx)
        ).toMatchObject({ cycle_number: 2 });
      });
      expect(await delayedSubmission).toMatchObject({ statusCode: 409 });
      expect(
        await database.db
          .select()
          .from(database.renewalDiagnosticResult)
          .where(database.eq(database.renewalDiagnosticResult.revision, changed.revision))
      ).toHaveLength(0);
      expect(await diagnostic.readLearnerDiagnostic(course.id, learnerId)).toEqual({ status: 'unavailable' });

      await diagnostic.writeDiagnosticAuthor(course.id, trainerId, null);
      expect(await diagnostic.readLearnerDiagnostic(course.id, learnerId)).toEqual({ status: 'unavailable' });
    });

    it('reads renewal eligibility without writes and starts the same expired assignment at most once', async () => {
      const recertification = await import('@api/services/course/recertification');
      const certificates = await import('@api/services/course/certificate');
      const course = await createCourse({ recertificationMonths: 12 });
      await service.assignCourses(organizationId, actorId, {
        courseIds: [course.id],
        employeeIds: [employeeId],
        message: '',
        sendEmail: false
      });
      await enrollment.createEnrollments({ courseIds: [course.id], employeeIds: [employeeId], kind: 'SELF' });
      const { member, cycle } = await completeExpiredCycle(course.id);
      const certificate = await certificates.issueCourseCertificate(course.id, learnerId, cycle.completedAt);
      await database.db
        .update(database.groupmember)
        .set({ certificateEarnedAt: cycle.completedAt, certificationEmailSentAt: cycle.completedAt })
        .where(database.eq(database.groupmember.id, member.id));
      const history = () =>
        database.db
          .select()
          .from(database.courseCompletionRecord)
          .where(database.eq(database.courseCompletionRecord.courseId, course.id));
      const progress = () =>
        database.db.select().from(database.groupmember).where(database.eq(database.groupmember.id, member.id));
      const [originalCycle] = await history();
      const expiredAt = new Date(originalCycle.validUntil!).toISOString();
      expect(await recertification.getCourseRecertification(course.id, learnerId)).toEqual({
        status: 'ready_to_start',
        expiredAt
      });
      expect(await history()).toEqual([originalCycle]);
      expect((await progress())[0]).toMatchObject({
        completedAt: expect.any(String),
        certificateEarnedAt: expect.any(String)
      });

      const startedAt = Date.now();
      const result = { status: 'in_progress', expiredAt };
      expect(
        await Promise.all([
          recertification.startCourseRecertification(course.id, learnerId),
          recertification.startCourseRecertification(course.id, learnerId)
        ])
      ).toEqual([result, result]);
      expect(await recertification.getCourseRecertification(course.id, learnerId)).toEqual(result);
      expect(await history()).toMatchObject([{ id: originalCycle.id, cycleNumber: 1, reopenedAt: expect.any(String) }]);
      expect(await progress()).toMatchObject([
        { completedAt: null, certificateEarnedAt: null, certificationEmailSentAt: null }
      ]);
      const archive = await database.db
        .select()
        .from(database.courseCycleArchive)
        .where(database.eq(database.courseCycleArchive.courseId, course.id));
      expect(archive).toMatchObject([{ cycleNumber: 1, submissions: [{ total: 8 }] }]);
      const enrollments = await database.db
        .select()
        .from(database.courseEnrollment)
        .where(database.eq(database.courseEnrollment.courseId, course.id));
      const assigned = enrollments.find((row) => row.kind === 'ASSIGNED');
      expect(enrollments.find((row) => row.kind === 'SELF')).toMatchObject({ dueDate: null });
      const graceMs = 30 * 24 * 60 * 60 * 1000;
      expect(Date.parse(assigned!.dueDate!)).toBeGreaterThanOrEqual(startedAt + graceMs);
      expect(Date.parse(assigned!.dueDate!)).toBeLessThanOrEqual(Date.now() + graceMs);
      expect(await certificates.verifyCertificate(certificate!.code)).toMatchObject({ state: 'expired' });
      expect(
        await database.db
          .select()
          .from(database.courseCertificateIssue)
          .where(database.eq(database.courseCertificateIssue.courseId, course.id))
      ).toHaveLength(1);
      expect(mocks.email).not.toHaveBeenCalled();
    });

    it('leaves a current completion, disallowed enrollments, and a cycle already reopened by the worker alone', async () => {
      const recertification = await import('@api/services/course/recertification');
      const { reopenExpiredCompletionCycle } = await import('@cio/db/queries/course/reset-progress');
      const course = await createCourse({ recertificationMonths: 12 });
      await service.assignCourses(organizationId, actorId, {
        courseIds: [course.id],
        employeeIds: [employeeId],
        message: '',
        sendEmail: false
      });
      const { member } = await completeExpiredCycle(course.id);
      const [assigned] = await database.db
        .select()
        .from(database.courseEnrollment)
        .where(database.eq(database.courseEnrollment.courseId, course.id));
      const cycleFilter = database.eq(database.courseCompletionRecord.courseId, course.id);
      const memberFilter = database.eq(database.groupmember.id, member.id);
      const future = new Date(Date.now() + 86_400_000).toISOString();
      await database.db.update(database.courseCompletionRecord).set({ validUntil: future }).where(cycleFilter);
      expect(await recertification.getCourseRecertification(course.id, learnerId)).toEqual({
        status: 'not_due',
        expiredAt: null
      });
      await expect(recertification.startCourseRecertification(course.id, learnerId)).rejects.toMatchObject({
        statusCode: 409
      });
      await expect(recertification.startCourseRecertification(course.id, actorId)).rejects.toMatchObject({
        statusCode: 404
      });

      const expiredAt = '2025-01-01T00:00:00.000Z';
      await database.db.update(database.courseCompletionRecord).set({ validUntil: expiredAt }).where(cycleFilter);
      await enrollment.waiveEnrollment(assigned.id, { actorId, reason: 'Current waiver', expiresAt: future });
      await expect(recertification.startCourseRecertification(course.id, learnerId)).rejects.toMatchObject({
        statusCode: 404
      });
      await enrollment.cancelEnrollmentWaiver(assigned.id);
      await database.db.update(database.groupmember).set({ roleId: 2 }).where(memberFilter);
      await expect(recertification.startCourseRecertification(course.id, learnerId)).rejects.toMatchObject({
        statusCode: 404
      });
      await database.db.update(database.groupmember).set({ roleId: 3 }).where(memberFilter);
      await database.db
        .update(database.course)
        .set({ isPublished: false })
        .where(database.eq(database.course.id, course.id));
      await expect(recertification.startCourseRecertification(course.id, learnerId)).rejects.toMatchObject({
        statusCode: 404
      });
      await database.db
        .update(database.course)
        .set({ isPublished: true })
        .where(database.eq(database.course.id, course.id));

      const workerDueDate = new Date(Date.now() + 29 * 86_400_000).toISOString();
      await database.db.transaction(async (transaction) => {
        expect(
          await reopenExpiredCompletionCycle(transaction, {
            courseId: course.id,
            profileId: learnerId,
            groupMemberId: member.id
          })
        ).toBe(1);
        await enrollment.updateEnrollmentDueDate(assigned.id, workerDueDate, transaction);
      });
      expect(await recertification.startCourseRecertification(course.id, learnerId)).toEqual({
        status: 'in_progress',
        expiredAt
      });
      const current = await enrollment.getEnrollmentById(assigned.id);
      expect(new Date(current!.dueDate!).toISOString()).toBe(workerDueDate);
    });

    it('reopens an expired cycle without losing its history and lets the learner earn the next one', async () => {
      const course = await createCourse({ recertificationMonths: 12 });
      await service.assignCourses(organizationId, actorId, {
        courseIds: [course.id],
        employeeIds: [employeeId],
        message: '',
        sendEmail: false
      });
      const { member, cycle } = await completeExpiredCycle(course.id);
      const { reopenExpiredCompletionCycle } = await import('@cio/db/queries/course/reset-progress');

      const renewedWithStaleProgress = await enrollment.recordCourseCompletion({
        ...cycle,
        completedAt: new Date().toISOString()
      });
      const toReopen = await enrollment.listEnrollmentsToReopen();
      const reopenedCycle = await database.db.transaction((tx) =>
        reopenExpiredCompletionCycle(tx, { courseId: course.id, groupMemberId: member.id, profileId: learnerId })
      );
      const reopenedTwice = await database.db.transaction((tx) =>
        reopenExpiredCompletionCycle(tx, { courseId: course.id, groupMemberId: member.id, profileId: learnerId })
      );

      expect(renewedWithStaleProgress).toBeNull();
      expect(toReopen.filter((row) => row.courseId === course.id)).toEqual([
        expect.objectContaining({ kind: 'ASSIGNED', groupMemberId: member.id })
      ]);
      expect(reopenedCycle).toBe(1);
      expect(reopenedTwice).toBeNull();

      const history = await database.db
        .select()
        .from(database.courseCompletionRecord)
        .where(database.eq(database.courseCompletionRecord.courseId, course.id));
      const [archive] = await database.db
        .select()
        .from(database.courseCycleArchive)
        .where(database.eq(database.courseCycleArchive.courseId, course.id));
      const submissions = await database.db
        .select()
        .from(database.submission)
        .where(database.eq(database.submission.submittedBy, member.id));
      const lessonProgress = await database.db
        .select()
        .from(database.lessonCompletion)
        .where(database.eq(database.lessonCompletion.profileId, learnerId));
      const [memberAfter] = await database.db
        .select()
        .from(database.groupmember)
        .where(database.eq(database.groupmember.id, member.id));

      expect(history).toEqual([expect.objectContaining({ cycleNumber: 1, reopenedAt: expect.any(String) })]);
      expect(archive).toMatchObject({ cycleNumber: 1, profileId: learnerId });
      expect(archive.submissions).toEqual([expect.objectContaining({ total: 8, answers: [] })]);
      expect(submissions).toEqual([]);
      expect(lessonProgress).toEqual([]);
      expect(memberAfter.completedAt).toBeNull();
      expect((await enrollment.listEnrollmentsToReopen()).some((row) => row.courseId === course.id)).toBe(false);

      const nextCycle = await enrollment.recordCourseCompletion({ ...cycle, completedAt: new Date().toISOString() });
      expect(nextCycle).toMatchObject({ cycle_number: 2 });
    });

    it('issues one verifiable certificate per completion cycle', async () => {
      const certificates = await import('@api/services/course/certificate');
      const course = await createCourse({ recertificationMonths: 12 });
      await service.assignCourses(organizationId, actorId, {
        courseIds: [course.id],
        employeeIds: [employeeId],
        message: '',
        sendEmail: false
      });
      const { member, cycle } = await completeExpiredCycle(course.id);

      const expiredIssue = await certificates.issueCourseCertificate(course.id, learnerId, cycle.completedAt);
      const repeatedIssue = await certificates.issueCourseCertificate(course.id, learnerId, new Date().toISOString());
      const expiredCheck = await certificates.verifyCertificate(expiredIssue!.code.toLowerCase());

      const { reopenExpiredCompletionCycle } = await import('@cio/db/queries/course/reset-progress');
      await database.db.transaction((tx) =>
        reopenExpiredCompletionCycle(tx, { courseId: course.id, groupMemberId: member.id, profileId: learnerId })
      );
      await enrollment.recordCourseCompletion({ ...cycle, completedAt: new Date().toISOString() });
      const renewedIssue = await certificates.issueCourseCertificate(course.id, learnerId, new Date().toISOString());
      const renewedCheck = await certificates.verifyCertificate(renewedIssue!.code);
      const stillStored = await certificates.verifyCertificate(expiredIssue!.code);

      expect(repeatedIssue?.code).toBe(expiredIssue?.code);
      expect(expiredCheck).toMatchObject({ state: 'expired', recipientName: 'Learner', courseTitle: course.title });
      expect(renewedIssue).toMatchObject({ cycleNumber: 2 });
      expect(renewedIssue?.code).not.toBe(expiredIssue?.code);
      expect(renewedCheck.state).toBe('valid');
      expect(stillStored.state).toBe('expired');
    });

    it('makes the latest completion permanent when recertification is turned off', async () => {
      const course = await createCourse({ recertificationMonths: 12 });
      await service.assignCourses(organizationId, actorId, {
        courseIds: [course.id],
        employeeIds: [employeeId],
        message: '',
        sendEmail: false
      });
      const { cycle } = await completeExpiredCycle(course.id);
      const { issueCourseCertificate, verifyCertificate } = await import('@api/services/course/certificate');
      const certificate = await issueCourseCertificate(course.id, learnerId, cycle.completedAt);
      const [row] = await enrollment.listCourseEnrollments(course.id);
      const stateBefore = await stateOf(row.id);

      await updateCourse(course.id, { recertificationMonths: null });

      expect(stateBefore).toBe('expired');
      expect(await stateOf(row.id)).toBe('completed');
      expect((await verifyCertificate(certificate!.code)).state).toBe('valid');
      expect((await enrollment.listEnrollmentsToReopen()).some((item) => item.courseId === course.id)).toBe(false);
    });

    it('also reopens expired completions of self-enrolled learners', async () => {
      const course = await createCourse({ recertificationMonths: 12 });
      await service.selfEnroll(organizationId, course.id, { id: learnerId, email });
      await completeExpiredCycle(course.id);

      const toReopen = await enrollment.listEnrollmentsToReopen();

      expect(toReopen.filter((row) => row.courseId === course.id)).toEqual([expect.objectContaining({ kind: 'SELF' })]);
    });
  });

  it('reminds again once a waiver has ended and restores a cancelled waiver', async () => {
    const course = await createCourse();
    await service.assignCourses(organizationId, actorId, {
      courseIds: [course.id],
      employeeIds: [employeeId],
      dueDate: '2020-01-01T00:00:00.000Z',
      message: '',
      sendEmail: false
    });
    const [row] = await enrollment.listCourseEnrollments(course.id);
    const remindedIds = async () =>
      (await enrollment.listAssignedEnrollmentsForReminder({ daysBefore: [7], includeOverdue: true })).map(
        (item) => item.enrollmentId
      );

    await service.waiveEnrollment(course.id, row.id, actorId, {
      reason: 'Short leave',
      expiresAt: '2099-01-01T00:00:00.000Z'
    });
    const remindedDuringWaiver = await remindedIds();
    await database.db
      .update(database.courseEnrollment)
      .set({ waiverExpiresAt: '2021-01-01T00:00:00.000Z' })
      .where(database.eq(database.courseEnrollment.id, row.id));
    const remindedAfterWaiver = await remindedIds();
    const stateAfterWaiver = await stateOf(row.id);

    expect(remindedDuringWaiver).not.toContain(row.id);
    expect(remindedAfterWaiver).toContain(row.id);
    expect(stateAfterWaiver).toBe('overdue');

    const restored = await service.cancelEnrollmentWaiver(course.id, row.id, actorId);

    expect(restored).toMatchObject({ status: 'ACTIVE', waiverReason: null, waiverExpiresAt: null, waivedBy: null });
    await expect(service.cancelEnrollmentWaiver(course.id, row.id, actorId)).rejects.toMatchObject({
      statusCode: 409
    });
    expect(await stateOf(row.id)).toBe('overdue');
  });

  it('revokes access without deleting the membership and counts assignments in analytics', async () => {
    const course = await createCourse();
    await service.assignCourses(organizationId, actorId, {
      courseIds: [course.id],
      employeeIds: [employeeId],
      batchLabel: 'Q4',
      message: '',
      sendEmail: false
    });
    const snapshot = await analytics.getLearningAnalyticsSnapshot(organizationId, ORGANIZATION_SCOPE);
    expect(snapshot).toMatchObject({ assignments: 1, not_started: 1, enrolledEmployees: 1 });
    expect(snapshot.batches).toEqual([expect.objectContaining({ batchLabel: 'Q4', assigned: 1 })]);

    const [row] = await enrollment.listCourseEnrollments(course.id);
    await service.revokeEnrollment(course.id, row.id, actorId);
    expect(await hasAccess(course.id)).toBe(false);
    const members = await database.db
      .select()
      .from(database.groupmember)
      .where(database.eq(database.groupmember.profileId, learnerId));
    expect(members).toHaveLength(1);
  });

  describe('training roles', () => {
    async function createStaff(roles: Array<'ADMIN' | 'LND' | 'HR'>) {
      const profileId = randomUUID();
      await createProfile(profileId);
      const staff = await createEmployee(profileId, { roles });
      return { profileId, employeeId: staff.employee.id };
    }

    async function createLearner(overrides: Partial<typeof database.employee.$inferInsert> = {}) {
      const profileId = randomUUID();
      await createProfile(profileId);
      return createEmployee(profileId, overrides);
    }

    it('lets HR assign courses and manage the assignment without joining the course team', async () => {
      const course = await createCourse();
      const hr = await createStaff(['HR']);

      const result = await service.assignCourses(organizationId, hr.profileId, {
        courseIds: [course.id],
        employeeIds: [employeeId],
        message: '',
        sendEmail: false
      });
      const [row] = await enrollment.listCourseEnrollments(course.id);
      const updated = await service.changeEnrollmentDueDate(
        course.id,
        row.id,
        hr.profileId,
        '2031-01-01T00:00:00.000Z'
      );

      expect(result.assigned).toBe(1);
      expect(updated).toBeTruthy();
    });

    it('keeps managers and plain employees from assigning or managing assignments', async () => {
      const course = await createCourse();
      const manager = await createStaff([]);
      await service.assignCourses(organizationId, actorId, {
        courseIds: [course.id],
        employeeIds: [employeeId],
        message: '',
        sendEmail: false
      });
      const [row] = await enrollment.listCourseEnrollments(course.id);
      const input = { courseIds: [course.id], employeeIds: [employeeId], message: '', sendEmail: false };

      await expect(service.assignCourses(organizationId, manager.profileId, input)).rejects.toMatchObject({
        statusCode: 403
      });
      await expect(service.revokeEnrollment(course.id, row.id, learnerId)).rejects.toMatchObject({ statusCode: 403 });
    });

    it('limits a manager report to their whole reporting line', async () => {
      const course = await createCourse();
      const manager = await createStaff([]);
      const lead = await createLearner({ managerId: manager.employeeId });
      const outsider = await createLearner();
      await database.db
        .update(database.employee)
        .set({ managerId: lead.employee.id })
        .where(database.eq(database.employee.id, employeeId));
      await service.assignCourses(organizationId, actorId, {
        courseIds: [course.id],
        employeeIds: [employeeId, outsider.employee.id],
        message: '',
        sendEmail: false
      });

      const snapshot = await analytics.getLearningAnalyticsSnapshot(organizationId, {
        kind: 'reports',
        managerEmployeeId: manager.employeeId
      });
      const assignments = await analytics.getLearningAssignments(
        organizationId,
        { kind: 'reports', managerEmployeeId: manager.employeeId },
        {},
        { page: 1, limit: 25 }
      );
      const reportedEmployees = assignments.rows.map((row) => row.employeeId);

      expect(snapshot.employees).toBe(2);
      expect(reportedEmployees).toEqual([employeeId]);
    });
  });
});
