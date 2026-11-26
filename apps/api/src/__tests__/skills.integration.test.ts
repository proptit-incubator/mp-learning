import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';

const testDatabaseUrl = process.env.EMPLOYEE_TEST_DATABASE_URL;
const integration = testDatabaseUrl ? describe : describe.skip;

integration('skills layer on an isolated PostgreSQL database', () => {
  let database: typeof import('@cio/db/drizzle');
  let library: typeof import('@api/services/skills/library');
  let roles: typeof import('@api/services/skills/roles');
  let profile: typeof import('@api/services/skills/profile');
  let practice: typeof import('@api/services/skills/practice');
  let assignment: typeof import('@api/services/practice/assignment');
  let home: typeof import('@api/services/practice/home');
  let practiceQueries: typeof import('@cio/db/queries/practice');
  const organizationId = randomUUID();
  const people = {
    lnd: randomUUID(),
    manager: randomUUID(),
    agent: randomUUID(),
    peer: randomUUID(),
    outsider: randomUUID()
  };
  const employeeIds: Record<keyof typeof people, string> = {
    lnd: randomUUID(),
    manager: randomUUID(),
    agent: randomUUID(),
    peer: randomUUID(),
    outsider: randomUUID()
  };

  async function addPerson(key: keyof typeof people, managerKey: keyof typeof people | null, roles: string[]) {
    const id = people[key];
    const email = `${key}-${id}@example.com`;
    await database.db.insert(database.user).values({ id, email, name: key, emailVerified: true });
    await database.db.insert(database.profile).values({
      id,
      fullname: key,
      username: id,
      email,
      isEmailVerified: true
    });
    const [member] = await database.db
      .insert(database.organizationmember)
      .values({ organizationId, profileId: id, email, roleId: roles.includes('LND') ? 2 : 3, verified: true })
      .returning();
    await database.db.insert(database.employee).values({
      id: employeeIds[key],
      organizationId,
      memberId: member.id,
      employeeCode: `SK-${key.toUpperCase()}-${id.slice(0, 6).toUpperCase()}`,
      fullname: key,
      email,
      managerId: managerKey ? employeeIds[managerKey] : null,
      roles: roles as never,
      status: 'ACTIVE'
    });
  }

  beforeAll(async () => {
    const pathname = new URL(testDatabaseUrl!).pathname;
    if (!pathname.endsWith('_test')) throw new Error('Skills integration tests require a database ending in _test');

    process.env.DATABASE_URL = testDatabaseUrl;
    process.env.PGBOUNCER_DATABASE_URL = '';
    database = await import('@cio/db/drizzle');
    library = await import('@api/services/skills/library');
    roles = await import('@api/services/skills/roles');
    profile = await import('@api/services/skills/profile');
    practice = await import('@api/services/skills/practice');
    assignment = await import('@api/services/practice/assignment');
    home = await import('@api/services/practice/home');
    practiceQueries = await import('@cio/db/queries/practice');

    await database.db
      .insert(database.role)
      .values([
        { id: 1, type: 'ADMIN' },
        { id: 2, type: 'TUTOR' },
        { id: 3, type: 'STUDENT' }
      ])
      .onConflictDoNothing();
    await database.db.insert(database.organization).values({ id: organizationId, name: 'Skills integration' });
    await addPerson('lnd', null, ['LND']);
    await addPerson('manager', null, []);
    await addPerson('agent', 'manager', []);
    await addPerson('peer', 'manager', []);
    await addPerson('outsider', null, []);
  }, 30000);

  async function skillAndRole() {
    const listening = await library.createOrganizationSkill(organizationId, people.lnd, {
      name: `Lắng nghe ${randomUUID().slice(0, 6)}`,
      category: 'Giao tiếp',
      icon: 'ear',
      description: '',
      levelDescriptors: ['một', 'hai', 'ba', 'bốn']
    });
    const role = await roles.createOrganizationJobRole(organizationId, {
      name: `Tư vấn viên ${randomUUID().slice(0, 6)}`,
      description: '',
      imageUrl: '',
      salaryMin: 8_000_000,
      salaryMax: 12_000_000,
      jdFileKey: '',
      jdFileName: '',
      skills: [{ skillId: listening.id, targetLevel: 3, isCore: true }]
    });
    await roles.setJobRoleEmployees(organizationId, role!.id, {
      add: [employeeIds.agent, employeeIds.peer],
      remove: []
    });

    return { listening, role: role! };
  }

  it('rejects a second skill with the same name, ignoring case', async () => {
    const name = `Chốt đơn ${randomUUID().slice(0, 6)}`;
    await library.createOrganizationSkill(organizationId, people.lnd, {
      name,
      category: '',
      icon: '',
      description: '',
      levelDescriptors: ['', '', '', '']
    });

    await expect(
      library.createOrganizationSkill(organizationId, people.lnd, {
        name: name.toUpperCase(),
        category: '',
        icon: '',
        description: '',
        levelDescriptors: ['', '', '', '']
      })
    ).rejects.toMatchObject({ code: 'SKILL_NAME_TAKEN' });
  });

  it('records a self rating and lets only the manager rate as manager', async () => {
    const { listening } = await skillAndRole();

    const self = await profile.rateSkill(organizationId, people.agent, {
      profileId: people.agent,
      skillId: listening.id,
      level: 4,
      comment: ''
    });
    expect(self.source).toBe('SELF');

    const managerRating = await profile.rateSkill(organizationId, people.manager, {
      profileId: people.agent,
      skillId: listening.id,
      level: 2,
      comment: 'Còn ngắt lời khách'
    });
    expect(managerRating.source).toBe('MANAGER');

    await expect(
      profile.rateSkill(organizationId, people.peer, {
        profileId: people.agent,
        skillId: listening.id,
        level: 1,
        comment: ''
      })
    ).rejects.toMatchObject({ statusCode: 403 });

    const view = await profile.getSkillProfile(organizationId, people.agent, people.agent);
    const entry = view.skills.find((item) => item.skill.id === listening.id)!;
    expect(entry).toMatchObject({ inRole: true, targetLevel: 3, level: 2, source: 'MANAGER', gap: 1 });
    expect(entry.bySource.SELF?.level).toBe(4);
    expect(view.viewer).toEqual({ isSelf: true, canRateAsManager: false, canAssignPractice: false });
  });

  it('lets a manager see their reporting line but not other people', async () => {
    const { listening } = await skillAndRole();

    const team = await profile.getTeamSkills(organizationId, people.manager, {});
    expect(team.scope).toBe('reports');
    expect(team.members.map((member) => member.profileId).sort()).toEqual([people.agent, people.peer].sort());
    expect(team.columns.some((column) => column.id === listening.id)).toBe(true);

    await expect(profile.getSkillProfile(organizationId, people.manager, people.outsider)).rejects.toMatchObject({
      statusCode: 403
    });
    await expect(profile.getTeamSkills(organizationId, people.agent, {})).rejects.toMatchObject({ statusCode: 403 });
  });

  it('counts a person as ready for a job role only on call-based evidence', async () => {
    const { listening, role } = await skillAndRole();
    const { insertSkillRatings } = await import('@cio/db/queries/skills');
    const readinessOfRole = async () => {
      const team = await profile.getTeamSkills(organizationId, people.manager, { jobRoleId: role.id });

      return team.readiness;
    };

    await profile.rateSkill(organizationId, people.manager, {
      profileId: people.agent,
      skillId: listening.id,
      level: 3,
      comment: ''
    });
    expect(await readinessOfRole()).toEqual([
      { jobRoleId: role.id, name: role.name, total: 2, ready: 0, unverified: 1 }
    ]);

    await insertSkillRatings([
      { organizationId, profileId: people.agent, skillId: listening.id, level: 3, source: 'PRACTICE' }
    ]);
    expect(await readinessOfRole()).toEqual([
      { jobRoleId: role.id, name: role.name, total: 2, ready: 1, unverified: 0 }
    ]);
    const agentView = await profile.getSkillProfile(organizationId, people.agent, people.agent);
    expect(agentView.rolePaths.find((path) => path.id === role.id)).toMatchObject({
      targetEvidenceSources: ['PRACTICE'],
      unratedSkillIds: [],
      belowTargetSkillIds: []
    });

    const view = await profile.getSkillProfile(organizationId, people.peer, people.peer);
    expect(view.rolePaths.find((path) => path.id === role.id)).toMatchObject({
      salaryMin: 8_000_000,
      salaryMax: 12_000_000,
      isCurrent: true,
      readiness: 'NOT_READY',
      skillIds: [listening.id],
      missingSkillIds: [listening.id],
      unratedSkillIds: [listening.id],
      belowTargetSkillIds: [],
      targetEvidenceSources: []
    });

    await profile.rateSkill(organizationId, people.manager, {
      profileId: people.peer,
      skillId: listening.id,
      level: 1,
      comment: ''
    });
    const ratedPeer = await profile.getSkillProfile(organizationId, people.peer, people.peer);
    expect(ratedPeer.rolePaths.find((path) => path.id === role.id)).toMatchObject({
      missingSkillIds: [listening.id],
      unratedSkillIds: [],
      belowTargetSkillIds: [listening.id],
      targetEvidenceSources: []
    });

    const team = await profile.getTeamSkills(organizationId, people.manager, { jobRoleId: role.id });
    expect(team.columns.find((column) => column.id === listening.id)?.icon).toBe('ear');
    expect(team.members.find((member) => member.profileId === people.agent)?.readiness).toBe('READY');
    expect(team.members.find((member) => member.profileId === people.peer)?.readiness).toBe('NOT_READY');
  });

  it('caps AI practice grades by difficulty and lets a reviewer outrank them', async () => {
    const { listening } = await skillAndRole();
    const [scenario] = await database.db
      .insert(database.practiceScenario)
      .values({
        organizationId,
        title: 'Khách bức xúc',
        customerName: 'Chị Lan',
        persona: 'Bạn là chị Lan',
        difficulty: 'EASY'
      })
      .returning();
    await practice.saveScenarioSkills(scenario.id, [listening.id]);
    const [call] = await database.db
      .insert(database.practiceCall)
      .values({ organizationId, scenarioId: scenario.id, profileId: people.peer, status: 'ENDED' })
      .returning();

    await practice.recordPracticeSkillGrades(call, scenario, {
      score: 90,
      summary: '',
      strengths: [],
      improvements: [],
      criteria: [],
      skills: [{ skillId: listening.id, level: 4, evidence: 'Dạ em hiểu', comment: '' }]
    });
    await practice.recordPracticeSkillGrades(call, scenario, {
      score: 90,
      summary: '',
      strengths: [],
      improvements: [],
      criteria: [],
      skills: [{ skillId: listening.id, level: 4, evidence: 'Dạ em hiểu', comment: '' }]
    });

    let view = await profile.getSkillProfile(organizationId, people.lnd, people.peer);
    let entry = view.skills.find((item) => item.skill.id === listening.id)!;
    expect(entry).toMatchObject({ level: 2, source: 'PRACTICE' });
    expect(entry.bySource.PRACTICE?.count).toBe(1);

    await practice.recordReviewSkillLevels(call, scenario, people.lnd, [{ skillId: listening.id, level: 3 }], 'Tốt');
    view = await profile.getSkillProfile(organizationId, people.lnd, people.peer);
    entry = view.skills.find((item) => item.skill.id === listening.id)!;
    expect(entry).toMatchObject({ level: 3, source: 'REVIEW', gap: 0 });

    const callSkills = await practice.getCallSkillLevels(call, scenario);
    expect(callSkills).toEqual([expect.objectContaining({ skillId: listening.id, aiLevel: 2, reviewLevel: 3 })]);
    expect((await practice.getCallSkillAssessment({ ...call, reviewedBy: people.lnd }, scenario)).hasReviewSkillLevel).toBe(
      true
    );
    expect((await practice.getCallSkillAssessment({ ...call, reviewedBy: people.peer }, scenario)).hasReviewSkillLevel).toBe(
      false
    );
  });

  it('recommends published scenarios for skills below target', async () => {
    const { listening } = await skillAndRole();
    const [scenario] = await database.db
      .insert(database.practiceScenario)
      .values({ organizationId, title: 'Luyện lắng nghe', customerName: 'Anh Nam', persona: 'Bạn là anh Nam' })
      .returning();
    await practice.saveScenarioSkills(scenario.id, [listening.id]);

    const view = await profile.getSkillProfile(organizationId, people.agent, people.agent);
    const recommendation = view.recommendations.find((item) => item.skillId === listening.id);
    expect(recommendation?.scenarios.map((item) => item.id)).toContain(scenario.id);
  });

  it('lets a manager assign practice to reports only, shows it on the learner home and closes it on a pass', async () => {
    const { listening } = await skillAndRole();
    const [scenario] = await database.db
      .insert(database.practiceScenario)
      .values({ organizationId, title: 'Bài được giao', customerName: 'Chị Mai', persona: 'Bạn là chị Mai' })
      .returning();
    await practice.saveScenarioSkills(scenario.id, [listening.id]);
    const manager = { userId: people.manager, orgRoles: { [organizationId]: 3 } };

    await expect(
      assignment.assignPractice(organizationId, manager, {
        scenarioId: scenario.id,
        profileIds: [people.outsider],
        dueDate: null,
        note: ''
      })
    ).rejects.toMatchObject({ statusCode: 403 });

    const first = await assignment.assignPractice(organizationId, manager, {
      scenarioId: scenario.id,
      profileIds: [people.agent],
      dueDate: '2026-12-01',
      note: 'Luyện trước ca thứ Hai'
    });
    const again = await assignment.assignPractice(organizationId, manager, {
      scenarioId: scenario.id,
      profileIds: [people.agent],
      dueDate: null,
      note: ''
    });
    expect(first.assigned).toBe(1);
    expect(again.assigned).toBe(0);

    let learnerHome = await home.getPracticeHome(organizationId, people.agent);
    expect(learnerHome.assignments).toEqual([
      expect.objectContaining({ scenarioId: scenario.id, dueDate: '2026-12-01', note: 'Luyện trước ca thứ Hai' })
    ]);
    expect(learnerHome.recommendations.map((item) => item.scenarioId)).not.toContain(scenario.id);
    const listed = learnerHome.scenarios.find((item) => item.id === scenario.id)!;
    expect(listed).toMatchObject({ attempts: 0, passed: false, passLevel: 3 });
    expect(listed.skills).toEqual([{ id: listening.id, name: listening.name }]);

    const [ordinaryAssignment] = await practiceQueries.listOpenPracticeAssignments(organizationId, [people.agent]);
    const startedAt = new Date(Date.parse(ordinaryAssignment.createdAt) - 60_000).toISOString();
    const [call] = await database.db
      .insert(database.practiceCall)
      .values({
        organizationId,
        scenarioId: scenario.id,
        profileId: people.agent,
        status: 'ENDED',
        score: 100,
        passed: true,
        startedAt,
        endedAt: new Date().toISOString()
      })
      .returning();
    expect(
      await assignment.assignPracticeRetake(call, scenario, manager, true, { dueDate: null, note: 'QA duplicate' })
    ).toEqual({ assigned: 0, requested: 1 });
    expect(await practiceQueries.getPracticeAssignment(organizationId, ordinaryAssignment.id)).toMatchObject({
      requiresFreshAttempt: false,
      sourceCallId: null,
      note: 'Luyện trước ca thứ Hai'
    });
    await practiceQueries.completePracticeAssignment(scenario.id, people.agent, call.id);
    expect(await practiceQueries.getPracticeAssignment(organizationId, ordinaryAssignment.id)).toMatchObject({
      requiresFreshAttempt: false,
      sourceCallId: null,
      completedAt: expect.any(String),
      completedCallId: call.id
    });

    learnerHome = await home.getPracticeHome(organizationId, people.agent);
    expect(learnerHome.assignments).toEqual([]);
    expect(learnerHome.scenarios.find((item) => item.id === scenario.id)).toMatchObject({
      attempts: 1,
      bestScore: 100,
      passed: true
    });
  });

  it('only completes a QA reassignment with a fresh passing attempt', async () => {
    const [scenario] = await database.db
      .insert(database.practiceScenario)
      .values({ organizationId, title: 'QA retake', customerName: 'Customer', persona: 'Customer persona' })
      .returning();
    const manager = { userId: people.manager, orgRoles: { [organizationId]: 3 } };
    const callFields = { organizationId, scenarioId: scenario.id, profileId: people.agent };
    const sourceStart = Date.now() - 60 * 60_000;
    const [sourceCall] = await database.db
      .insert(database.practiceCall)
      .values({
        ...callFields,
        status: 'ENDED',
        startedAt: new Date(sourceStart).toISOString(),
        endedAt: new Date(sourceStart + 60_000).toISOString(),
        score: 40,
        passed: false,
        reviewScore: 65,
        reviewComment: 'Needs more practice',
        reviewedBy: people.manager,
        reviewedAt: new Date(sourceStart + 120_000).toISOString()
      })
      .returning();
    const [overlappingCall] = await database.db
      .insert(database.practiceCall)
      .values({ ...callFields, status: 'ACTIVE', startedAt: new Date(sourceStart + 180_000).toISOString() })
      .returning();

    expect(
      await assignment.assignPracticeRetake(sourceCall, scenario, manager, true, {
        dueDate: null,
        note: 'Try again after QA'
      })
    ).toEqual({ assigned: 1, requested: 1 });
    const [retake] = await practiceQueries.listOpenPracticeAssignments(organizationId, [people.agent]);
    expect(retake).toMatchObject({ scenarioId: scenario.id, profileId: people.agent, assignedBy: people.manager });
    const openRetake = {
      requiresFreshAttempt: true,
      sourceCallId: sourceCall.id,
      completedAt: null,
      completedCallId: null
    };
    expect(await practiceQueries.getPracticeAssignment(organizationId, retake.id)).toMatchObject(openRetake);
    expect(await practiceQueries.getPracticeCall(sourceCall.id)).toEqual(sourceCall);
    const followUp = async (status: 'awaiting' | 'completed') => {
      const result = await assignment.getTeamPracticeFollowUp(organizationId, people.manager, { status, page: 1 });
      return result.rows.find((row) => row.id === retake.id);
    };
    expect(await followUp('awaiting')).toMatchObject({
      sourceCallId: sourceCall.id,
      completedCallId: null,
      sourceCallScore: null,
      completedCallScore: null
    });
    await expect(
      assignment.getTeamPracticeFollowUp(organizationId, people.outsider, { status: 'awaiting', page: 1 })
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(await home.getMyPracticeAssignments(organizationId, people.agent)).toEqual([
      { scenarioId: scenario.id, scenarioTitle: scenario.title, dueDate: null, note: 'Try again after QA' }
    ]);
    expect((await home.getPracticeHome(organizationId, people.agent)).assignments[0]).not.toHaveProperty(
      'sourceCallId'
    );

    const assignmentTime = Date.parse(retake.createdAt);
    expect(Date.parse(sourceCall.endedAt!)).toBeLessThan(assignmentTime);
    expect(Date.parse(overlappingCall.startedAt)).toBeLessThan(assignmentTime);

    const regradedSource = await practiceQueries.updatePracticeCall(sourceCall.id, { score: 90, passed: true });
    expect(regradedSource).toEqual({ ...sourceCall, score: 90, passed: true });
    await practiceQueries.completePracticeAssignment(scenario.id, people.agent, sourceCall.id);
    expect(await practiceQueries.getPracticeAssignment(organizationId, retake.id)).toMatchObject(openRetake);

    const overlappingEnd = new Date(assignmentTime + 1).toISOString();
    const finishedOverlap = await practiceQueries.updatePracticeCall(overlappingCall.id, {
      status: 'ENDED',
      score: 90,
      passed: true,
      endedAt: overlappingEnd
    });
    expect(finishedOverlap).toMatchObject({ status: 'ENDED', passed: true, startedAt: overlappingCall.startedAt });
    expect(Date.parse(finishedOverlap!.endedAt!)).toBeGreaterThan(assignmentTime);
    await practiceQueries.completePracticeAssignment(scenario.id, people.agent, overlappingCall.id);
    expect(await practiceQueries.getPracticeAssignment(organizationId, retake.id)).toMatchObject(openRetake);
    expect(
      await assignment.assignPracticeRetake(finishedOverlap!, scenario, manager, true, {
        dueDate: null,
        note: 'Different source'
      })
    ).toEqual({ assigned: 0, requested: 1 });
    expect(await followUp('awaiting')).toMatchObject({ sourceCallId: sourceCall.id, note: 'Try again after QA' });

    const [freshCall] = await database.db
      .insert(database.practiceCall)
      .values({
        ...callFields,
        status: 'ENDED',
        score: 95,
        passed: true,
        startedAt: new Date(assignmentTime + 2).toISOString(),
        endedAt: new Date(assignmentTime + 3).toISOString()
      })
      .returning();
    await practiceQueries.completePracticeAssignment(scenario.id, people.agent, freshCall.id);
    expect(await practiceQueries.getPracticeAssignment(organizationId, retake.id)).toMatchObject({
      requiresFreshAttempt: true,
      sourceCallId: sourceCall.id,
      completedAt: expect.any(String),
      completedCallId: freshCall.id
    });
    expect(await practiceQueries.getPracticeCall(sourceCall.id)).toEqual(regradedSource);
    expect(await followUp('completed')).toMatchObject({
      sourceCallId: sourceCall.id,
      completedCallId: freshCall.id,
      sourceCallScore: 90,
      completedCallScore: 95
    });

    await practiceQueries.updatePracticeCall(sourceCall.id, { score: null });
    expect(await followUp('completed')).toMatchObject({
      sourceCallId: sourceCall.id,
      completedCallId: freshCall.id,
      sourceCallScore: null,
      completedCallScore: null
    });

    const [unrelatedCall] = await database.db
      .insert(database.practiceCall)
      .values({ ...callFields, profileId: people.peer, status: 'ENDED', score: 80 })
      .returning();
    await database.db
      .update(database.practiceAssignment)
      .set({ sourceCallId: unrelatedCall.id })
      .where(database.eq(database.practiceAssignment.id, retake.id));
    expect(await followUp('completed')).toMatchObject({
      sourceCallId: null,
      completedCallId: freshCall.id,
      sourceCallScore: null,
      completedCallScore: null
    });
    await database.db
      .update(database.practiceAssignment)
      .set({ sourceCallId: sourceCall.id })
      .where(database.eq(database.practiceAssignment.id, retake.id));
    await database.db.delete(database.practiceCall).where(database.eq(database.practiceCall.id, sourceCall.id));
    expect(await practiceQueries.getPracticeAssignment(organizationId, retake.id)).toMatchObject({
      sourceCallId: null,
      completedCallId: freshCall.id
    });
    expect(await followUp('completed')).toMatchObject({ sourceCallId: null, completedCallId: freshCall.id });
  });

  it('points a manager at skills most of the team lacks and calls nobody reviewed', async () => {
    const { listening } = await skillAndRole();
    const [scenario] = await database.db
      .insert(database.practiceScenario)
      .values({ organizationId, title: 'Chưa ai nghe lại', customerName: 'Anh Tú', persona: 'Bạn là anh Tú' })
      .returning();
    await practice.saveScenarioSkills(scenario.id, [listening.id]);
    const [call] = await database.db
      .insert(database.practiceCall)
      .values({
        organizationId,
        scenarioId: scenario.id,
        profileId: people.peer,
        status: 'ENDED',
        score: 50,
        passed: false,
        endedAt: new Date().toISOString()
      })
      .returning();

    const team = await profile.getTeamSkills(organizationId, people.manager, {});
    const weak = team.actions.weakSkills.find((item) => item.skillId === listening.id)!;
    expect(weak.total).toBe(2);
    expect(weak.belowProfileIds.sort()).toEqual([people.agent, people.peer].sort());
    expect(weak.scenario).not.toBeNull();
    expect(team.actions.unreviewedCalls.map((item) => item.id)).toContain(call.id);
  });
});
