import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it, vi } from 'vitest';

const testDatabaseUrl = process.env.EMPLOYEE_TEST_DATABASE_URL;
const integration = testDatabaseUrl ? describe : describe.skip;
const enqueueOfficeEventProcessing = vi.fn(async () => 'test-job');
const generateObject = vi.fn();

vi.mock('ai', async (importOriginal) => ({ ...(await importOriginal<typeof import('ai')>()), generateObject }));
vi.mock('@api/services/practice/customer-agent', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api/services/practice/customer-agent')>()),
  isPracticeModelConfigured: () => true,
  createPracticeModel: () => ({})
}));

vi.mock('@cio/jobs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cio/jobs')>()),
  enqueueOfficeEventProcessing
}));

integration('MP Office on an isolated PostgreSQL database', () => {
  let database: typeof import('@cio/db/drizzle');
  let officeQueries: typeof import('@cio/db/queries/office');
  let lessonService: typeof import('@cio/core/services/lesson/lesson');
  let events: typeof import('@cio/core/services/office/events');
  let rewards: typeof import('@cio/core/services/office/rewards');
  let settings: typeof import('@api/services/office/settings');
  let overview: typeof import('@api/services/office/overview');
  let shop: typeof import('@api/services/office/shop');
  let workspace: typeof import('@api/services/office/workspace');
  let colleagues: typeof import('@api/services/office/colleagues');
  let today: typeof import('@api/services/office/today');
  let admin: typeof import('@api/services/office/admin');
  let review: typeof import('@api/services/office/review');
  let reviewAi: typeof import('@api/services/office/review-ai');
  let feed: typeof import('@api/services/office/feed');
  let streak: typeof import('@api/services/office/streak');
  let passport: typeof import('@api/services/office/passport');
  let journey: typeof import('@cio/utils/functions/office-journey');
  let rules: typeof import('@cio/utils/functions/office-rewards');

  const organizationId = randomUUID();
  const groupId = randomUUID();
  const courseId = randomUUID();
  const scenarioIds = { medium: randomUUID(), hard: randomUUID() };
  const noMissions = { missionsCompleted: 0, isDailyPlanCompleted: false };
  let lessonOrder = 0;

  async function addPerson(label: string): Promise<string> {
    const id = randomUUID();
    const email = `${label}-${id}@example.com`;
    await database.db.insert(database.user).values({ id, email, name: label, emailVerified: true });
    await database.db
      .insert(database.profile)
      .values({ id, fullname: label, username: id, email, isEmailVerified: true });
    await database.db
      .insert(database.organizationmember)
      .values({ organizationId, profileId: id, email, roleId: 3, verified: true });

    return id;
  }

  async function addLesson(): Promise<string> {
    lessonOrder += 1;
    const [lesson] = await database.db
      .insert(database.lesson)
      .values({ courseId, title: `Lesson ${lessonOrder}`, order: lessonOrder, slug: `lesson-${randomUUID()}` })
      .returning({ id: database.lesson.id });

    return lesson.id;
  }

  async function completeLessons(profileId: string, count: number): Promise<string[]> {
    const lessonIds: string[] = [];
    for (let index = 0; index < count; index += 1) {
      const lessonId = await addLesson();
      await lessonService.upsertLessonCompletionService(lessonId, profileId, true);
      lessonIds.push(lessonId);
    }

    return lessonIds;
  }

  async function addGradedCall(
    profileId: string,
    difficulty: keyof typeof scenarioIds,
    grade: { score: number | null; passed: boolean | null }
  ): Promise<string> {
    const [call] = await database.db
      .insert(database.practiceCall)
      .values({
        organizationId,
        scenarioId: scenarioIds[difficulty],
        profileId,
        status: 'ENDED',
        score: grade.score,
        passed: grade.passed,
        endedAt: new Date().toISOString()
      })
      .returning({ id: database.practiceCall.id });

    return call.id;
  }

  async function recordPracticeGrade(
    profileId: string,
    callId: string,
    difficulty: 'MEDIUM' | 'HARD',
    passed: boolean
  ) {
    return database.db.transaction((transaction) =>
      events.recordOfficePracticeGraded(
        {
          organizationId,
          profileId,
          callId,
          scenarioId: scenarioIds[difficulty === 'HARD' ? 'hard' : 'medium'],
          difficulty,
          passed
        },
        transaction
      )
    );
  }

  const DAY_MS = 86_400_000;

  /** Makes someone an active employee on a new job role that targets each given skill as a core skill. */
  async function addEmployeeWithRole(profileId: string, targets: { skillId: string; targetLevel: number }[]) {
    const [member] = await database.db
      .select({ id: database.organizationmember.id, email: database.organizationmember.email })
      .from(database.organizationmember)
      .where(database.eq(database.organizationmember.profileId, profileId));
    const [role] = await database.db
      .insert(database.jobRole)
      .values({ organizationId, name: `Role ${randomUUID()}` })
      .returning({ id: database.jobRole.id });
    await database.db
      .insert(database.jobRoleSkill)
      .values(targets.map((target) => ({ jobRoleId: role.id, ...target })));
    await database.db.insert(database.employee).values({
      organizationId,
      memberId: member.id,
      employeeCode: randomUUID().slice(0, 12).toUpperCase(),
      fullname: 'Employee',
      email: member.email!,
      jobRoleId: role.id,
      status: 'ACTIVE'
    });
  }

  async function addSkill(name: string, icon: string): Promise<string> {
    const [row] = await database.db
      .insert(database.skill)
      .values({ organizationId, name: `${name} ${randomUUID()}`, icon })
      .returning({ id: database.skill.id });

    return row.id;
  }

  async function rateSkill(profileId: string, skillId: string, level: number, source: string, daysAgo = 0) {
    const createdAt = new Date(Date.now() - daysAgo * DAY_MS).toISOString();
    await database.db
      .insert(database.skillRating)
      .values({ organizationId, profileId, skillId, level, source, createdAt });
  }

  async function pendingEventIds(profileId: string): Promise<string[]> {
    const rows = await database.db
      .select({ id: database.officeEventOutbox.id })
      .from(database.officeEventOutbox)
      .where(
        database.and(
          database.eq(database.officeEventOutbox.profileId, profileId),
          database.eq(database.officeEventOutbox.status, 'PENDING')
        )
      );

    return rows.map((row) => row.id);
  }

  async function settlePending(profileId: string) {
    const outcomes = [];
    for (const eventId of await pendingEventIds(profileId)) {
      outcomes.push(await rewards.processOfficeEvent(eventId));
    }

    return outcomes;
  }

  async function profileOf(profileId: string) {
    return officeQueries.getOfficeProfile(organizationId, profileId);
  }

  async function expectLedgersMatchProfile(profileId: string) {
    const profile = await profileOf(profileId);
    const sums = await officeQueries.sumOfficeLedgers(organizationId, profileId);

    expect(sums).toEqual({ totalXp: profile?.totalXp ?? 0, coinBalance: profile?.coinBalance ?? 0 });
  }

  beforeAll(async () => {
    const pathname = new URL(testDatabaseUrl!).pathname;
    if (!pathname.endsWith('_test')) throw new Error('MP Office integration tests require a database ending in _test');

    process.env.DATABASE_URL = testDatabaseUrl;
    process.env.PGBOUNCER_DATABASE_URL = '';
    database = await import('@cio/db/drizzle');
    officeQueries = await import('@cio/db/queries/office');
    lessonService = await import('@cio/core/services/lesson/lesson');
    events = await import('@cio/core/services/office/events');
    rewards = await import('@cio/core/services/office/rewards');
    settings = await import('@api/services/office/settings');
    overview = await import('@api/services/office/overview');
    shop = await import('@api/services/office/shop');
    workspace = await import('@api/services/office/workspace');
    colleagues = await import('@api/services/office/colleagues');
    today = await import('@api/services/office/today');
    admin = await import('@api/services/office/admin');
    review = await import('@api/services/office/review');
    reviewAi = await import('@api/services/office/review-ai');
    feed = await import('@api/services/office/feed');
    streak = await import('@api/services/office/streak');
    passport = await import('@api/services/office/passport');
    journey = await import('@cio/utils/functions/office-journey');
    rules = await import('@cio/utils/functions/office-rewards');

    await database.db
      .insert(database.role)
      .values([
        { id: 1, type: 'ADMIN' },
        { id: 2, type: 'TUTOR' },
        { id: 3, type: 'STUDENT' }
      ])
      .onConflictDoNothing();
    await database.db.insert(database.organization).values({ id: organizationId, name: 'Office integration' });
    await database.db.insert(database.group).values({ id: groupId, name: 'Office group', organizationId });
    await database.db
      .insert(database.course)
      .values({ id: courseId, title: 'Office course', description: 'Integration', groupId });
    await database.db.insert(database.practiceScenario).values([
      {
        id: scenarioIds.medium,
        organizationId,
        title: 'Medium scenario',
        difficulty: 'MEDIUM',
        customerName: 'An',
        persona: 'Calm'
      },
      {
        id: scenarioIds.hard,
        organizationId,
        title: 'Hard scenario',
        difficulty: 'HARD',
        customerName: 'Binh',
        persona: 'Upset'
      }
    ]);
  }, 30000);

  it('is off by default and rewards nothing until an admin turns it on', async () => {
    const learner = await addPerson('before-enable');

    expect(await settings.getOfficeSettings(organizationId)).toEqual({ enabled: false, enabledAt: null });

    const [lessonId] = await completeLessons(learner, 1);
    const [completion] = await database.db
      .select()
      .from(database.lessonCompletion)
      .where(database.eq(database.lessonCompletion.lessonId, lessonId));

    expect(completion.isComplete).toBe(true);
    expect(await pendingEventIds(learner)).toEqual([]);
    await expect(overview.getOfficeOverview(organizationId, learner)).rejects.toMatchObject({
      code: 'OFFICE_DISABLED'
    });
    await expect(
      shop.purchaseOfficeItem(organizationId, learner, { itemKey: 'pen-cup', idempotencyKey: randomUUID() })
    ).rejects.toMatchObject({ code: 'OFFICE_DISABLED' });
  });

  it('seeds the catalogue once when switched on', async () => {
    const enabled = await settings.updateOfficeSettings(organizationId, { enabled: true });
    const again = await settings.updateOfficeSettings(organizationId, { enabled: true });
    const items = await officeQueries.listPublishedOfficeItems(organizationId);

    expect(enabled.enabled).toBe(true);
    expect(again.enabledAt).toBe(enabled.enabledAt);
    expect(items.length).toBeGreaterThanOrEqual(12);
    expect(new Set(items.map((item) => item.key)).size).toBe(items.length);
  });

  it('does not backfill a lesson first completed before the switch', async () => {
    const learner = await addPerson('no-backfill');
    const lessonId = await addLesson();
    await database.db.insert(database.lessonCompletion).values({
      lessonId,
      profileId: learner,
      isComplete: false,
      createdAt: '2020-01-01T00:00:00.000Z'
    });

    await lessonService.upsertLessonCompletionService(lessonId, learner, true);
    const outcomes = await settlePending(learner);

    expect(outcomes).toEqual([{ status: 'SKIPPED', reason: 'BEFORE_ENABLED' }]);
    expect(await profileOf(learner)).toBeNull();
  });

  it('pays one lesson exactly once through the outbox', async () => {
    const learner = await addPerson('lesson');
    const [lessonId] = await completeLessons(learner, 1);

    expect(enqueueOfficeEventProcessing).toHaveBeenCalled();
    expect(await pendingEventIds(learner)).toHaveLength(1);

    const [outcome] = await settlePending(learner);

    expect(outcome).toEqual({
      status: 'PROCESSED',
      result: {
        xp: 20,
        coin: 10,
        levelsReached: [],
        grantedItemKeys: [],
        missionsCompleted: 0,
        isDailyPlanCompleted: false
      }
    });
    expect(await profileOf(learner)).toMatchObject({ totalXp: 20, level: 1, coinBalance: 10 });

    await lessonService.upsertLessonCompletionService(lessonId, learner, false);
    await lessonService.upsertLessonCompletionService(lessonId, learner, true);

    expect(await pendingEventIds(learner)).toEqual([]);
    expect(await profileOf(learner)).toMatchObject({ totalXp: 20, coinBalance: 10 });
    await expectLedgersMatchProfile(learner);
  });

  it('pays nothing extra when the same event is delivered again', async () => {
    const learner = await addPerson('retry');
    await completeLessons(learner, 1);
    const [eventId] = await pendingEventIds(learner);

    const [first, second] = await Promise.all([
      rewards.processOfficeEvent(eventId),
      rewards.processOfficeEvent(eventId)
    ]);
    const statuses = [first.status, second.status].sort();

    expect(statuses).toEqual(['NOT_CLAIMED', 'PROCESSED']);

    await database.db
      .update(database.officeEventOutbox)
      .set({ status: 'PENDING' })
      .where(database.eq(database.officeEventOutbox.id, eventId));
    const replay = await rewards.processOfficeEvent(eventId);

    expect(replay).toEqual({
      status: 'PROCESSED',
      result: { xp: 0, coin: 0, levelsReached: [], grantedItemKeys: [], ...noMissions }
    });
    expect(await profileOf(learner)).toMatchObject({ totalXp: 20, coinBalance: 10 });
    await expectLedgersMatchProfile(learner);
  });

  it('keeps a failed event pending for a retry, then parks it as FAILED', async () => {
    const learner = await addPerson('failure');
    await completeLessons(learner, 1);
    const [eventId] = await pendingEventIds(learner);
    const brokenRules = { ...rules.OFFICE_DEFAULT_REWARD_RULES, version: Number.NaN };

    const failed = await rewards.processOfficeEvent(eventId, brokenRules);

    expect(failed.status).toBe('FAILED');
    expect(await pendingEventIds(learner)).toEqual([eventId]);
    expect(await profileOf(learner)).toBeNull();

    const recovered = await rewards.processOfficeEvent(eventId);

    expect(recovered.status).toBe('PROCESSED');
    expect(await profileOf(learner)).toMatchObject({ totalXp: 20, coinBalance: 10 });

    const parked = await addPerson('parked');
    await completeLessons(parked, 1);
    const [parkedEventId] = await pendingEventIds(parked);
    for (let attempt = 0; attempt < rewards.OFFICE_EVENT_MAX_ATTEMPTS; attempt += 1) {
      await rewards.processOfficeEvent(parkedEventId, brokenRules);
    }
    const [parkedEvent] = await database.db
      .select()
      .from(database.officeEventOutbox)
      .where(database.eq(database.officeEventOutbox.id, parkedEventId));

    expect(parkedEvent).toMatchObject({ status: 'FAILED', attempts: rewards.OFFICE_EVENT_MAX_ATTEMPTS });
  });

  it('levels up once at the threshold with the level Coin and the level item', async () => {
    const learner = await addPerson('level-up');
    await completeLessons(learner, 5);
    const outcomes = await settlePending(learner);
    const last = outcomes.at(-1);
    const state = await overview.getOfficeOverview(organizationId, learner);

    expect(last).toEqual({
      status: 'PROCESSED',
      result: { xp: 20, coin: 110, levelsReached: [2], grantedItemKeys: ['welcome-pennant'], ...noMissions }
    });
    expect(state.profile).toMatchObject({
      level: 2,
      totalXp: 100,
      xpIntoLevel: 0,
      xpForNextLevel: 240,
      coinBalance: 150,
      rankKey: 'ROOKIE',
      uncelebratedLevel: 2
    });
    expect(state.inventory.map((item) => item.key)).toEqual(['welcome-pennant']);
    expect(state.indicators).toMatchObject({ newItems: 1, unplacedItems: 1 });

    const acknowledged = await overview.acknowledgeOfficeLevelUp(organizationId, learner);

    expect(acknowledged.uncelebratedLevel).toBeNull();
    await expectLedgersMatchProfile(learner);
  });

  it('pays every level crossed by one large award without skipping or repeating', async () => {
    const learner = await addPerson('multi-level');
    await completeLessons(learner, 1);
    const [eventId] = await pendingEventIds(learner);
    const generousRules = {
      ...rules.OFFICE_DEFAULT_REWARD_RULES,
      xp: { ...rules.OFFICE_DEFAULT_REWARD_RULES.xp, LESSON_COMPLETED: 730 }
    };

    const outcome = await rewards.processOfficeEvent(eventId, generousRules);

    expect(outcome).toEqual({
      status: 'PROCESSED',
      result: {
        xp: 730,
        coin: 365 + 100 + 150 + 200,
        levelsReached: [2, 3, 4],
        grantedItemKeys: ['welcome-pennant'],
        ...noMissions
      }
    });
    expect(await profileOf(learner)).toMatchObject({ totalXp: 730, level: 4, coinBalance: 815 });
    await expectLedgersMatchProfile(learner);
  });

  it('pays no pass bonus before a practice call has a grade', async () => {
    const learner = await addPerson('ungraded');
    const callId = await addGradedCall(learner, 'hard', { score: null, passed: null });
    await recordPracticeGrade(learner, callId, 'HARD', true);

    expect(await settlePending(learner)).toEqual([{ status: 'SKIPPED', reason: 'SOURCE_NOT_GRADED' }]);
    expect(await profileOf(learner)).toBeNull();
  });

  it('pays a graded call once and ignores a regrade of it', async () => {
    const learner = await addPerson('practice');
    const callId = await addGradedCall(learner, 'hard', { score: 55, passed: false });

    expect(await recordPracticeGrade(learner, callId, 'HARD', false)).toBe(true);
    expect(await settlePending(learner)).toEqual([
      { status: 'PROCESSED', result: { xp: 40, coin: 20, levelsReached: [], grantedItemKeys: [], ...noMissions } }
    ]);

    await database.db
      .update(database.practiceCall)
      .set({ score: 95, passed: true })
      .where(database.eq(database.practiceCall.id, callId));

    expect(await recordPracticeGrade(learner, callId, 'HARD', true)).toBe(false);
    expect(await pendingEventIds(learner)).toEqual([]);
    expect(await profileOf(learner)).toMatchObject({ totalXp: 40, coinBalance: 20 });
  });

  it("refuses to reward a call that belongs to someone else's profile", async () => {
    const owner = await addPerson('call-owner');
    const intruder = await addPerson('call-intruder');
    const callId = await addGradedCall(owner, 'medium', { score: 90, passed: true });
    await recordPracticeGrade(intruder, callId, 'MEDIUM', true);

    expect(await settlePending(intruder)).toEqual([{ status: 'SKIPPED', reason: 'SOURCE_MISMATCH' }]);
    expect(await profileOf(intruder)).toBeNull();
  });

  it('stops paying practice calls past the daily cap', async () => {
    const learner = await addPerson('daily-cap');
    const cap = rules.OFFICE_DEFAULT_REWARD_RULES.practiceDailyCap;
    const outcomes = [];

    for (let index = 0; index < cap + 1; index += 1) {
      const callId = await addGradedCall(learner, 'medium', { score: 80, passed: true });
      await recordPracticeGrade(learner, callId, 'MEDIUM', true);
      outcomes.push(...(await settlePending(learner)));
    }

    expect(outcomes.slice(0, cap).every((outcome) => outcome.status === 'PROCESSED')).toBe(true);
    expect(outcomes[cap]).toEqual({ status: 'SKIPPED', reason: 'DAILY_CAP' });
    expect((await profileOf(learner))?.totalXp).toBe(cap * 60);
    await expectLedgersMatchProfile(learner);
  });

  it('buys an item in one transaction and replays the same request without charging twice', async () => {
    const learner = await addPerson('buyer');
    await completeLessons(learner, 5);
    await settlePending(learner);
    const idempotencyKey = randomUUID();

    const first = await shop.purchaseOfficeItem(organizationId, learner, { itemKey: 'pen-cup', idempotencyKey });
    const replay = await shop.purchaseOfficeItem(organizationId, learner, { itemKey: 'pen-cup', idempotencyKey });

    expect(first).toMatchObject({ itemKey: 'pen-cup', priceCoin: 50, coinBalance: 100, isReplay: false });
    expect(replay).toMatchObject({ purchaseId: first.purchaseId, coinBalance: 100, isReplay: true });
    expect((await profileOf(learner))?.coinBalance).toBe(100);
    await expect(
      shop.purchaseOfficeItem(organizationId, learner, { itemKey: 'pen-cup', idempotencyKey: randomUUID() })
    ).rejects.toMatchObject({ code: 'OFFICE_ITEM_OWNED' });
    expect((await profileOf(learner))?.coinBalance).toBe(100);

    const listing = await shop.listOfficeShop(organizationId, learner);

    await expect(
      shop.purchaseOfficeItem(organizationId, learner, { itemKey: 'desk-lamp', idempotencyKey })
    ).rejects.toMatchObject({ code: 'OFFICE_ITEM_OWNED' });
    expect((await profileOf(learner))?.coinBalance).toBe(100);

    expect(listing.find((item) => item.key === 'pen-cup')?.state).toBe('OWNED');
    expect(listing.find((item) => item.key === 'desk-lamp')).toMatchObject({ state: 'AVAILABLE', coinShort: 20 });
    expect(listing.find((item) => item.key === 'terrarium')?.state).toBe('LOCKED');
    expect(listing.find((item) => item.key === 'rank-nameplate')?.state).toBe('REWARD_ONLY');
    await expectLedgersMatchProfile(learner);
  });

  it('never lets concurrent purchases overspend the balance', async () => {
    const learner = await addPerson('racer');
    await completeLessons(learner, 5);
    await settlePending(learner);

    const attempts = await Promise.allSettled(
      ['desk-lamp', 'wall-clock', 'rug', 'poster'].map((itemKey) =>
        shop.purchaseOfficeItem(organizationId, learner, { itemKey, idempotencyKey: randomUUID() })
      )
    );
    const bought = attempts.filter((attempt) => attempt.status === 'fulfilled');
    const refused = attempts.filter((attempt) => attempt.status === 'rejected');
    const profile = await profileOf(learner);

    expect(bought.length).toBeGreaterThanOrEqual(1);
    expect(refused.length).toBeGreaterThanOrEqual(1);
    expect(refused.every((attempt) => attempt.reason.code === 'OFFICE_INSUFFICIENT_COINS')).toBe(true);
    expect(profile!.coinBalance).toBeGreaterThanOrEqual(0);
    await expectLedgersMatchProfile(learner);
  });

  it('rolls the whole purchase back when it cannot complete', async () => {
    const learner = await addPerson('refused');
    await completeLessons(learner, 1);
    await settlePending(learner);

    await expect(
      shop.purchaseOfficeItem(organizationId, learner, { itemKey: 'pen-cup', idempotencyKey: randomUUID() })
    ).rejects.toMatchObject({ code: 'OFFICE_INSUFFICIENT_COINS' });
    await expect(
      shop.purchaseOfficeItem(organizationId, learner, { itemKey: 'terrarium', idempotencyKey: randomUUID() })
    ).rejects.toMatchObject({ code: 'OFFICE_ITEM_LOCKED' });
    await expect(
      shop.purchaseOfficeItem(organizationId, learner, { itemKey: 'welcome-pennant', idempotencyKey: randomUUID() })
    ).rejects.toMatchObject({ code: 'OFFICE_ITEM_NOT_FOR_SALE' });
    await expect(
      shop.purchaseOfficeItem(organizationId, learner, { itemKey: 'no-such-item', idempotencyKey: randomUUID() })
    ).rejects.toMatchObject({ code: 'OFFICE_ITEM_NOT_FOUND' });

    const state = await overview.getOfficeOverview(organizationId, learner);

    expect(state.profile.coinBalance).toBe(10);
    expect(state.inventory).toEqual([]);
    await expectLedgersMatchProfile(learner);
  });

  it('saves a layout only for owned items, valid cells and the current revision', async () => {
    const learner = await addPerson('decorator');
    const neighbour = await addPerson('neighbour');
    for (const person of [learner, neighbour]) {
      await completeLessons(person, 5);
      await settlePending(person);
      await shop.purchaseOfficeItem(organizationId, person, { itemKey: 'pen-cup', idempotencyKey: randomUUID() });
    }
    const mine = (await overview.getOfficeOverview(organizationId, learner)).inventory;
    const theirs = (await overview.getOfficeOverview(organizationId, neighbour)).inventory;
    const penCup = mine.find((item) => item.key === 'pen-cup')!;
    const placement = {
      inventoryId: penCup.id,
      zone: 'desk' as const,
      x: 0,
      y: 3,
      rotation: 90 as const,
      variant: 'teal'
    };
    const update = { revision: 0, templateKey: 'starter-desk', placements: [placement] };

    await expect(
      workspace.saveOfficeLayout(organizationId, learner, {
        ...update,
        placements: [{ ...placement, inventoryId: theirs.find((item) => item.key === 'pen-cup')!.id }]
      })
    ).rejects.toMatchObject({ code: 'OFFICE_LAYOUT_INVALID' });
    await expect(
      workspace.saveOfficeLayout(organizationId, learner, { ...update, placements: [{ ...placement, x: 4, y: 0 }] })
    ).rejects.toMatchObject({ code: 'OFFICE_LAYOUT_INVALID' });

    const saved = await workspace.saveOfficeLayout(organizationId, learner, update);

    expect(saved.revision).toBe(1);
    await expect(workspace.saveOfficeLayout(organizationId, learner, update)).rejects.toMatchObject({
      code: 'OFFICE_LAYOUT_CONFLICT'
    });

    const reloaded = await overview.getOfficeOverview(organizationId, learner);

    expect(reloaded.workspace).toEqual({
      revision: 1,
      layout: { schemaVersion: 1, templateKey: 'starter-desk', placements: [placement] }
    });
    expect(reloaded.indicators.unplacedItems).toBe(1);
  });

  it('seats everyone in the same order and shows each desk without private numbers', async () => {
    const decorator = await addPerson('seat-decorator');
    const newcomer = await addPerson('seat-newcomer');
    await completeLessons(decorator, 5);
    await settlePending(decorator);
    await shop.purchaseOfficeItem(organizationId, decorator, { itemKey: 'pen-cup', idempotencyKey: randomUUID() });
    const owned = (await overview.getOfficeOverview(organizationId, decorator)).inventory;
    const penCup = owned.find((item) => item.key === 'pen-cup')!;
    const placement = {
      inventoryId: penCup.id,
      zone: 'desk' as const,
      x: 0,
      y: 0,
      rotation: 0 as const,
      variant: null
    };
    await workspace.saveOfficeLayout(organizationId, decorator, {
      revision: 0,
      templateKey: 'starter-desk',
      placements: [placement]
    });

    const seenByNewcomer = await colleagues.getOfficeColleagues(organizationId, newcomer);
    const seenByDecorator = await colleagues.getOfficeColleagues(organizationId, decorator);
    const desk = seenByNewcomer.find((person) => person.profileId === decorator)!;
    const emptyDesk = seenByNewcomer.find((person) => person.profileId === newcomer)!;

    expect(seenByNewcomer.map((person) => [person.profileId, person.seat])).toEqual(
      seenByDecorator.map((person) => [person.profileId, person.seat])
    );
    expect(seenByNewcomer.map((person) => person.seat)).toEqual(seenByNewcomer.map((_, index) => index));
    expect(desk).toMatchObject({ isMe: false, fullname: 'seat-decorator', level: 2, totalXp: 100, rankKey: 'ROOKIE' });
    expect(desk.layout.placements).toEqual([placement]);
    expect(desk.items).toEqual([expect.objectContaining({ id: penCup.id, key: 'pen-cup', zone: 'desk' })]);
    expect(Object.keys(desk)).not.toEqual(expect.arrayContaining(['coinBalance', 'email']));
    expect(emptyDesk).toMatchObject({ isMe: true, level: 1, totalXp: 0, items: [] });
    expect(emptyDesk.layout.placements).toEqual([]);
  });

  it('remembers Classic mode without changing any balance', async () => {
    const learner = await addPerson('classic');
    await completeLessons(learner, 1);
    await settlePending(learner);

    const updated = await overview.updateOfficePreferences(organizationId, learner, { viewMode: 'classic' });

    expect(updated).toMatchObject({ viewMode: 'classic', totalXp: 20, coinBalance: 10 });
    expect((await overview.getOfficeOverview(organizationId, learner)).profile.viewMode).toBe('classic');
  });

  it('plans the day once, completes a mission from real practice and pays its bonus once', async () => {
    const learner = await addPerson('missions');
    const first = await today.getOfficeToday(organizationId, learner);
    const again = await today.getOfficeToday(organizationId, learner);

    expect(first.missions).toMatchObject([{ kind: 'FREE_PRACTICE', targetType: 'practice_any', isDone: false }]);
    expect(again.missions.map((mission) => mission.id)).toEqual(first.missions.map((mission) => mission.id));
    expect(first).toMatchObject({ cue: 'START', streak: { current: 0, hasLearnedToday: false } });

    const callId = await addGradedCall(learner, 'medium', { score: 80, passed: true });
    await recordPracticeGrade(learner, callId, 'MEDIUM', true);
    const [outcome] = await settlePending(learner);

    expect(outcome).toMatchObject({
      status: 'PROCESSED',
      result: { xp: 60 + 20 + 30, missionsCompleted: 1, isDailyPlanCompleted: true }
    });

    const secondCallId = await addGradedCall(learner, 'medium', { score: 80, passed: true });
    await recordPracticeGrade(learner, secondCallId, 'MEDIUM', true);
    const [repeat] = await settlePending(learner);
    const after = await today.getOfficeToday(organizationId, learner);

    expect(repeat).toMatchObject({ result: { xp: 60, missionsCompleted: 0, isDailyPlanCompleted: false } });
    expect(after).toMatchObject({
      cue: 'PLAN_DONE',
      streak: { current: 1, hasLearnedToday: true, plantStage: 1 },
      missions: [{ isDone: true }],
      planReward: { isEarned: true }
    });
    await expectLedgersMatchProfile(learner);
  });

  it('completes a lesson mission only with its own lesson and leaves the plan open', async () => {
    const learner = await addPerson('lesson-mission');
    const targetLessonId = await addLesson();
    const businessDay = rules.officeBusinessDay(new Date());
    const mission = { organizationId, profileId: learner, businessDay, kind: 'CONTINUE_COURSE', estimatedMinutes: 10 };
    await officeQueries.insertOfficeDailyMissions([
      { ...mission, slot: 0, targetType: 'lesson', targetId: targetLessonId, courseId, title: 'Target' },
      { ...mission, slot: 1, targetType: 'lesson', targetId: randomUUID(), courseId, title: 'Other' }
    ]);

    await completeLessons(learner, 1);
    const [unrelated] = await settlePending(learner);
    await lessonService.upsertLessonCompletionService(targetLessonId, learner, true);
    const [matching] = await settlePending(learner);
    const after = await today.getOfficeToday(organizationId, learner);

    expect(unrelated).toMatchObject({ result: { xp: 20, missionsCompleted: 0 } });
    expect(matching).toMatchObject({ result: { xp: 40, missionsCompleted: 1, isDailyPlanCompleted: false } });
    expect(after.missions.map((item) => item.isDone)).toEqual([true, false]);
    expect(after.cue).toBe('KEEP_GOING');
    await expectLedgersMatchProfile(learner);
  });

  it("lets MP Buddy quote the grader's first improvement from the latest call", async () => {
    const learner = await addPerson('coach');

    expect((await today.getOfficeToday(organizationId, learner)).lastCall).toBeNull();

    const callId = await addGradedCall(learner, 'hard', { score: 55, passed: false });
    await database.db
      .update(database.practiceCall)
      .set({
        feedback: {
          score: 55,
          summary: 'Close',
          strengths: [],
          improvements: ['Ask about the budget first'],
          criteria: []
        }
      })
      .where(database.eq(database.practiceCall.id, callId));

    expect((await today.getOfficeToday(organizationId, learner)).lastCall).toEqual({
      callId,
      scenarioId: scenarioIds.hard,
      scenarioTitle: 'Hard scenario',
      score: 55,
      passed: false,
      improvement: 'Ask about the budget first'
    });
  });

  it('shows failed events and ledger mismatches to the admin and replays failed events safely', async () => {
    const learner = await addPerson('admin-report');
    await completeLessons(learner, 1);
    const [eventId] = await pendingEventIds(learner);
    await database.db
      .update(database.officeEventOutbox)
      .set({ status: 'FAILED', attempts: 5, lastError: 'boom' })
      .where(database.eq(database.officeEventOutbox.id, eventId));

    const report = await admin.getOfficeAdminReport(organizationId);

    expect(report.events.failed).toBeGreaterThanOrEqual(1);
    expect(report.failedEvents.map((event) => event.id)).toContain(eventId);
    expect(report.mismatches).toEqual([]);

    expect((await admin.retryFailedOfficeEvents(organizationId)).requeued).toBeGreaterThanOrEqual(1);
    expect(await settlePending(learner)).toMatchObject([{ status: 'PROCESSED', result: { xp: 20 } }]);
    expect((await admin.getOfficeAdminReport(organizationId)).events.failed).toBe(0);

    await database.db
      .update(database.officeProfile)
      .set({ coinBalance: 999 })
      .where(database.eq(database.officeProfile.profileId, learner));

    expect((await admin.getOfficeAdminReport(organizationId)).mismatches).toEqual([
      { profileId: learner, fullname: 'admin-report', storedXp: 20, ledgerXp: 20, storedCoin: 999, ledgerCoin: 10 }
    ]);

    await database.db
      .update(database.officeProfile)
      .set({ coinBalance: 10 })
      .where(database.eq(database.officeProfile.profileId, learner));
  });

  it('still completes the assigned practice mission on a call past the daily practice cap', async () => {
    const learner = await addPerson('cap-mission');
    const cap = rules.OFFICE_DEFAULT_REWARD_RULES.practiceDailyCap;
    for (let index = 0; index < cap; index += 1) {
      const callId = await addGradedCall(learner, 'medium', { score: 80, passed: true });
      await recordPracticeGrade(learner, callId, 'MEDIUM', true);
      await settlePending(learner);
    }

    await officeQueries.insertOfficeDailyMissions([
      {
        organizationId,
        profileId: learner,
        businessDay: rules.officeBusinessDay(new Date()),
        slot: 0,
        kind: 'ASSIGNED_PRACTICE',
        targetType: 'practice_scenario',
        targetId: scenarioIds.hard,
        title: 'Hard scenario',
        estimatedMinutes: 8
      }
    ]);
    const callId = await addGradedCall(learner, 'hard', { score: 90, passed: true });
    await recordPracticeGrade(learner, callId, 'HARD', true);
    const [outcome] = await settlePending(learner);

    expect(outcome).toMatchObject({
      status: 'PROCESSED',
      result: { xp: 20 + 30, missionsCompleted: 1, isDailyPlanCompleted: true }
    });
    expect((await today.getOfficeToday(organizationId, learner)).missions).toMatchObject([{ isDone: true }]);
    await expectLedgersMatchProfile(learner);
  });

  async function joinCourse(profileId: string): Promise<string> {
    const [member] = await database.db
      .insert(database.groupmember)
      .values({ groupId, profileId, roleId: 3, email: `${profileId}@example.com` })
      .returning({ id: database.groupmember.id });

    return member.id;
  }

  async function addExercise(policy: 'submitted' | 'passed'): Promise<string> {
    await database.db.insert(database.questionType).values({ id: 1, label: 'Single answer' }).onConflictDoNothing();
    const [exercise] = await database.db
      .insert(database.exercise)
      .values({
        courseId,
        title: 'Quiz',
        order: 1,
        slug: `quiz-${randomUUID()}`,
        completionPolicy: policy,
        passThreshold: 70
      })
      .returning({ id: database.exercise.id });
    await database.db
      .insert(database.question)
      .values({ exerciseId: exercise.id, questionTypeId: 1, title: 'Q', points: 100 });

    return exercise.id;
  }

  async function submit(exerciseId: string, memberId: string, total: number) {
    await database.db
      .insert(database.submission)
      .values({ exerciseId, courseId, submittedBy: memberId, total, gradingState: 'completed' });
  }

  it('pays a passed exercise once, with the high-score bonus only from 90%', async () => {
    const strong = await addPerson('quiz-strong');
    const average = await addPerson('quiz-average');
    const failing = await addPerson('quiz-failing');
    const exerciseId = await addExercise('passed');
    const record = (profileId: string) =>
      events.recordOfficeExerciseCompleted({ exerciseId, courseId, profileId }, database.db);

    await submit(exerciseId, await joinCourse(strong), 95);
    await submit(exerciseId, await joinCourse(average), 80);
    await submit(exerciseId, await joinCourse(failing), 40);
    await Promise.all([record(strong), record(average), record(failing)]);

    expect(await record(strong)).toBe(false);
    expect(await settlePending(strong)).toMatchObject([{ status: 'PROCESSED', result: { xp: 40 } }]);
    expect(await settlePending(average)).toMatchObject([{ status: 'PROCESSED', result: { xp: 30 } }]);
    expect(await settlePending(failing)).toEqual([{ status: 'SKIPPED', reason: 'SOURCE_MISSING' }]);
    await expectLedgersMatchProfile(strong);
  });

  it('pays a completed course once, however many completion cycles follow', async () => {
    const learner = await addPerson('course-done');
    const memberId = await joinCourse(learner);
    await database.db.insert(database.courseCompletionRecord).values({
      courseId,
      groupMemberId: memberId,
      profileId: learner,
      completedAt: new Date().toISOString()
    });

    expect(await events.recordOfficeCourseCompleted({ courseId, profileId: learner }, database.db)).toBe(true);
    expect(await events.recordOfficeCourseCompleted({ courseId, profileId: learner }, database.db)).toBe(false);
    expect(await settlePending(learner)).toMatchObject([{ status: 'PROCESSED', result: { xp: 300 } }]);

    const stranger = await addPerson('course-not-done');
    await events.recordOfficeCourseCompleted({ courseId, profileId: stranger }, database.db);

    expect(await settlePending(stranger)).toEqual([{ status: 'SKIPPED', reason: 'SOURCE_MISSING' }]);
    await expectLedgersMatchProfile(learner);
  });

  it('pays live attendance only for someone marked present', async () => {
    const present = await addPerson('live-present');
    const absent = await addPerson('live-absent');
    const lessonId = await addLesson();
    await database.db.insert(database.groupAttendance).values([
      { courseId, lessonId, studentId: await joinCourse(present), isPresent: true },
      { courseId, lessonId, studentId: await joinCourse(absent), isPresent: false }
    ]);
    await events.recordOfficeLiveAttended({ lessonId, courseId, profileId: present }, database.db);
    await events.recordOfficeLiveAttended({ lessonId, courseId, profileId: absent }, database.db);

    expect(await settlePending(present)).toMatchObject([{ status: 'PROCESSED', result: { xp: 50 } }]);
    expect(await settlePending(absent)).toEqual([{ status: 'SKIPPED', reason: 'SOURCE_MISSING' }]);
  });

  async function addReviewQuiz(questionCount: number): Promise<{ exerciseId: string; correct: Map<number, number> }> {
    const exerciseId = await addExercise('submitted');
    await database.db.delete(database.question).where(database.eq(database.question.exerciseId, exerciseId));
    const correct = new Map<number, number>();
    for (let index = 0; index < questionCount; index += 1) {
      const [question] = await database.db
        .insert(database.question)
        .values({ exerciseId, questionTypeId: 1, title: `Question ${index + 1}`, points: 10 })
        .returning({ id: database.question.id });
      const options = await database.db
        .insert(database.option)
        .values([
          { questionId: question.id, label: 'Right', isCorrect: true },
          { questionId: question.id, label: 'Wrong', isCorrect: false }
        ])
        .returning({ id: database.option.id, isCorrect: database.option.isCorrect });
      correct.set(question.id, options.find((option) => option.isCorrect)!.id);
    }

    return { exerciseId, correct };
  }

  it('reviews three questions from done exercises once a day, without revealing answers early', async () => {
    const learner = await addPerson('reviewer');
    const stranger = await addPerson('no-exercises');
    const { exerciseId, correct } = await addReviewQuiz(4);
    await submit(exerciseId, await joinCourse(learner), 10);

    expect((await review.getOfficeReview(organizationId, stranger)).items).toEqual([]);

    const idOf = (key: string) => Number(key.slice(2));
    const first = await review.getOfficeReview(organizationId, learner);
    const again = await review.getOfficeReview(organizationId, learner);

    expect(first.items).toHaveLength(3);
    expect(again.items.map((item) => idOf(item.key))).toEqual(first.items.map((item) => idOf(item.key)));
    expect(
      first.items.every((item) => item.answer === null && item.options.every((option) => !('isCorrect' in option)))
    ).toBe(true);

    const [one, two, three] = first.items;
    const wrongOf = (questionId: number) =>
      one.options.length &&
      first.items
        .find((item) => idOf(item.key) === questionId)!
        .options.find((option) => option.id !== correct.get(questionId))!.id;
    const afterOne = await review.answerOfficeReview(organizationId, learner, {
      itemKey: one.key,
      optionIds: [correct.get(idOf(one.key))!]
    });

    expect(afterOne.items[0].answer).toMatchObject({
      isCorrect: true,
      correctOptionIds: [correct.get(idOf(one.key))]
    });
    expect(afterOne.items[1].answer).toBeNull();
    await expect(
      review.answerOfficeReview(organizationId, learner, { itemKey: one.key, optionIds: [1] })
    ).rejects.toMatchObject({ code: 'CONFLICT' });

    await review.answerOfficeReview(organizationId, learner, {
      itemKey: two.key,
      optionIds: [wrongOf(idOf(two.key))]
    });
    expect(await pendingEventIds(learner)).toEqual([]);
    const done = await review.answerOfficeReview(organizationId, learner, {
      itemKey: three.key,
      optionIds: [correct.get(idOf(three.key))!]
    });

    expect(done.isCompleted).toBe(true);
    expect(await settlePending(learner)).toMatchObject([{ status: 'PROCESSED', result: { xp: 10, coin: 5 } }]);

    const cards = await database.db
      .select()
      .from(database.officeReviewCard)
      .where(database.eq(database.officeReviewCard.profileId, learner));
    const today = rules.officeBusinessDay(new Date());
    const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

    expect(cards).toHaveLength(3);
    expect(cards.find((card) => card.questionId === idOf(two.key))).toMatchObject({
      box: 0,
      wrongCount: 1,
      dueDay: tomorrow
    });
    expect(cards.find((card) => card.questionId === idOf(one.key))).toMatchObject({
      box: 0,
      correctCount: 1,
      dueDay: tomorrow
    });
    await expectLedgersMatchProfile(learner);
  });

  it('adds questions AI wrote once for a completed lesson, shared by everyone who completed it', async () => {
    const reader = await addPerson('ai-reader');
    const other = await addPerson('ai-other');
    const lessonId = await addLesson();
    await database.db.insert(database.lessonLanguage).values({
      lessonId,
      locale: 'vi',
      content: `<p>${'Lắng nghe chủ động giúp hiểu đúng nhu cầu của khách hàng. '.repeat(10)}</p>`
    });
    for (const profileId of [reader, other]) {
      await database.db.insert(database.lessonCompletion).values({ lessonId, profileId, isComplete: true });
    }
    generateObject.mockResolvedValue({
      object: {
        questions: [
          {
            question: 'Lắng nghe chủ động giúp gì?',
            options: ['Hiểu nhu cầu', 'Nói nhanh hơn', 'Bán thêm', 'Kết thúc sớm'],
            correctIndex: 0
          },
          {
            question: 'Khi nào nên tóm tắt lại?',
            options: ['Sau khi khách nói xong', 'Không bao giờ', 'Trước khi chào', 'Khi cúp máy'],
            correctIndex: 0
          }
        ]
      }
    });

    expect(await reviewAi.writeOfficeReviewAiQuestions(organizationId, reader)).toBe(2);
    expect(await reviewAi.writeOfficeReviewAiQuestions(organizationId, other)).toBe(0);
    expect(generateObject).toHaveBeenCalledTimes(1);

    const today = await review.getOfficeReview(organizationId, other);

    expect(today.items).toHaveLength(2);
    expect(today.items.every((item) => item.isAiWritten && item.key.startsWith('ai:'))).toBe(true);
    expect(today.items[0].options.every((option) => !('isCorrect' in option))).toBe(true);

    const [first, second] = today.items;
    const answered = await review.answerOfficeReview(organizationId, other, { itemKey: first.key, optionIds: [1] });

    expect(answered.items[0].answer).toMatchObject({ isCorrect: true, correctOptionIds: [1] });
    const done = await review.answerOfficeReview(organizationId, other, { itemKey: second.key, optionIds: [2] });

    expect(done.isCompleted).toBe(true);
    expect(done.items[1].answer).toMatchObject({ isCorrect: false, correctOptionIds: [1] });
  });

  it('marks a lesson with too little text instead of asking AI about it', async () => {
    const learner = await addPerson('ai-short');
    const lessonId = await addLesson();
    await database.db.insert(database.lessonCompletion).values({ lessonId, profileId: learner, isComplete: true });
    generateObject.mockClear();

    expect(await reviewAi.writeOfficeReviewAiQuestions(organizationId, learner)).toBe(0);
    expect(generateObject).not.toHaveBeenCalled();
    const [set] = await database.db
      .select()
      .from(database.officeReviewAiSet)
      .where(database.eq(database.officeReviewAiSet.lessonId, lessonId));

    expect(set.status).toBe('EMPTY');
  });

  it('shows a colleague’s finished course in the feed and lets others give kudos, never to themselves', async () => {
    const achiever = await addPerson('feed-achiever');
    const cheerer = await addPerson('feed-cheerer');
    const memberId = await joinCourse(achiever);
    await database.db.insert(database.courseCompletionRecord).values({
      courseId,
      groupMemberId: memberId,
      profileId: achiever,
      completedAt: new Date().toISOString()
    });
    await events.recordOfficeCourseCompleted({ courseId, profileId: achiever }, database.db);
    await settlePending(achiever);

    const seen = await feed.getOfficeFeed(organizationId, cheerer);
    const moment = seen.items.find((item) => item.profileId === achiever && item.kind === 'COURSE_COMPLETED');

    expect(moment).toMatchObject({ detail: 'Office course', isMine: false, kudos: { total: 0, mine: null } });
    await expect(
      feed.giveOfficeKudos(organizationId, achiever, { itemKey: moment!.key, emoji: 'clap' })
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    await feed.giveOfficeKudos(organizationId, cheerer, { itemKey: moment!.key, emoji: 'clap' });
    const changed = await feed.giveOfficeKudos(organizationId, cheerer, { itemKey: moment!.key, emoji: 'fire' });
    const after = changed.items.find((item) => item.key === moment!.key)!;

    expect(after.kudos).toMatchObject({
      total: 1,
      mine: 'fire',
      byEmoji: { fire: 1, clap: 0 },
      from: ['feed-cheerer']
    });
    expect((await feed.getOfficeFeed(organizationId, achiever)).unseenKudos).toBe(1);
    await feed.markOfficeKudosAsSeen(organizationId, achiever);
    expect((await feed.getOfficeFeed(organizationId, achiever)).unseenKudos).toBe(0);

    const hidden = await feed.updateOfficeFeedPreferences(organizationId, achiever, { shareActivity: false });

    expect(hidden.shareActivity).toBe(false);
    expect((await feed.getOfficeFeed(organizationId, cheerer)).items.some((item) => item.profileId === achiever)).toBe(
      false
    );
    await expect(
      feed.giveOfficeKudos(organizationId, cheerer, {
        itemKey: 'xp:00000000-0000-0000-0000-000000000000',
        emoji: 'star'
      })
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expectLedgersMatchProfile(achiever);
  });

  /** A day after `today` whose gap since `today` holds exactly `missed` working days, so the test does not depend on weekdays. */
  function dayWithGap(learnedOn: string, missed: number): string {
    for (let offset = 2; offset < 14; offset += 1) {
      const candidate = new Date(Date.parse(`${learnedOn}T12:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
      if (journey.officeStreakGap([learnedOn], [], candidate).length === missed) return candidate;
    }
    throw new Error('no such day');
  }

  async function protectionsOf(profileId: string) {
    return database.db
      .select()
      .from(database.officeStreakProtection)
      .where(database.eq(database.officeStreakProtection.profileId, profileId));
  }

  async function giveCoin(profileId: string, amount: number) {
    await officeQueries.insertOfficeCoinTransaction({
      organizationId,
      profileId,
      amount,
      kind: 'CORRECTION',
      idempotencyKey: `grant:${randomUUID()}`,
      referenceType: 'test',
      referenceId: 'test',
      ruleVersion: 1
    });
    await database.db
      .update(database.officeProfile)
      .set({ coinBalance: amount })
      .where(database.eq(database.officeProfile.profileId, profileId));
  }

  it('covers a missed working day with a free monthly freeze, once, and keeps the streak going', async () => {
    const learner = await addPerson('freeze-monthly');
    await completeLessons(learner, 1);
    const learnedOn = rules.officeBusinessDay(new Date());
    const later = dayWithGap(learnedOn, 1);

    await streak.protectOfficeStreak(organizationId, learner, later);
    await streak.protectOfficeStreak(organizationId, learner, later);
    const covered = await protectionsOf(learner);

    expect(covered).toHaveLength(1);
    expect(covered[0]).toMatchObject({ source: 'MONTHLY' });
    expect(
      journey.officeStreak(
        [learnedOn],
        later,
        [0, 6],
        covered.map((row) => row.businessDay)
      ).current
    ).toBe(1);
  });

  it('spends no freeze when the gap is longer than the freezes left', async () => {
    const learner = await addPerson('freeze-too-long');
    await completeLessons(learner, 1);
    const later = dayWithGap(rules.officeBusinessDay(new Date()), 3);

    await streak.protectOfficeStreak(organizationId, learner, later);

    expect(await protectionsOf(learner)).toEqual([]);
  });

  it('sells freezes for Coin once per request, up to the limit, and uses them after the free ones', async () => {
    const learner = await addPerson('freeze-buyer');
    await completeLessons(learner, 1);
    await database.db.transaction((transaction) =>
      officeQueries.lockOfficeProfile(organizationId, learner, transaction)
    );
    await giveCoin(learner, 250);
    const key = randomUUID();

    expect(await streak.buyOfficeStreakFreeze(organizationId, learner, { idempotencyKey: key })).toMatchObject({
      owned: 1,
      coinBalance: 150,
      isReplay: false
    });
    expect(await streak.buyOfficeStreakFreeze(organizationId, learner, { idempotencyKey: key })).toMatchObject({
      owned: 1,
      isReplay: true
    });
    await streak.buyOfficeStreakFreeze(organizationId, learner, { idempotencyKey: randomUUID() });
    await expect(
      streak.buyOfficeStreakFreeze(organizationId, learner, { idempotencyKey: randomUUID() })
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await profileOf(learner)).toMatchObject({ coinBalance: 50, streakFreezes: 2 });

    const learnedOn = rules.officeBusinessDay(new Date());
    const later = dayWithGap(learnedOn, 1);
    const month = later.slice(0, 7);
    const otherDays = Array.from({ length: 28 }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`)
      .filter((day) => day < learnedOn || day > later)
      .slice(0, 2);
    await officeQueries.insertOfficeStreakProtections(
      otherDays.map((businessDay) => ({ organizationId, profileId: learner, businessDay, source: 'MONTHLY' }))
    );

    await streak.protectOfficeStreak(organizationId, learner, later);
    const bought = (await protectionsOf(learner)).filter((row) => row.source === 'PURCHASED');

    expect(bought).toHaveLength(1);
    expect((await profileOf(learner))?.streakFreezes).toBe(1);
    await expectLedgersMatchProfile(learner);
  });

  it('grants a skill item once from a verified level 3, never from a manager rating, and never takes it back', async () => {
    const learner = await addPerson('passport');
    const objections = await addSkill('Objections', 'handshake');
    const empathy = await addSkill('Empathy', 'smile');
    await addEmployeeWithRole(learner, [
      { skillId: objections, targetLevel: 3 },
      { skillId: empathy, targetLevel: 2 }
    ]);
    await rateSkill(learner, empathy, 4, 'MANAGER');
    await rateSkill(learner, objections, 3, 'PRACTICE');

    const first = await passport.getOfficePassport(organizationId, learner);
    const again = await passport.getOfficePassport(organizationId, learner);

    expect(first.newItemKeys).toEqual(['negotiation-trophy']);
    expect(again.newItemKeys).toEqual([]);
    expect(first.items).toMatchObject([{ key: 'negotiation-trophy', skillId: objections, level: 3 }]);
    expect(first.roles[0]).toMatchObject({ isCurrent: true, readiness: 'UNVERIFIED', total: 2, proven: 1, missing: 0 });

    const nodeOf = (result: typeof first, skillId: string) => result.skills.find((node) => node.skillId === skillId)!;

    expect(nodeOf(first, objections)).toMatchObject({
      status: 'PROVEN',
      verifiedLevel: 3,
      earnedItem: { key: 'negotiation-trophy' }
    });
    expect(nodeOf(first, empathy)).toMatchObject({ status: 'UNVERIFIED', verifiedLevel: null, earnedItem: null });

    const inventory = await officeQueries.listOfficeInventory(organizationId, learner);
    const shopItems = await shop.listOfficeShop(organizationId, learner);

    expect(inventory.filter((row) => row.acquiredVia === 'SKILL_REWARD').map((row) => row.key)).toEqual([
      'negotiation-trophy'
    ]);
    expect(shopItems.find((item) => item.key === 'negotiation-trophy')?.state).toBe('OWNED');
    expect(shopItems.find((item) => item.key === 'empathy-crystal')?.state).toBe('SKILL_REWARD');

    await rateSkill(learner, objections, 1, 'PRACTICE');
    await rateSkill(learner, objections, 1, 'PRACTICE');
    const lapsed = await passport.getOfficePassport(organizationId, learner);

    expect(nodeOf(lapsed, objections)).toMatchObject({ status: 'BELOW', earnedItem: { key: 'negotiation-trophy' } });
    expect(lapsed.items).toHaveLength(1);
  });

  it('plans a retry of a call that just failed, and practice for a proven skill about to lapse', async () => {
    const retrier = await addPerson('retry');
    await addGradedCall(retrier, 'medium', { score: 40, passed: false });

    expect((await today.getOfficeToday(organizationId, retrier)).missions[0]).toMatchObject({
      kind: 'RETRY_CALL',
      targetType: 'practice_scenario',
      targetId: scenarioIds.medium
    });

    const refresher = await addPerson('refresh');
    const closing = await addSkill('Closing', 'target');
    await addEmployeeWithRole(refresher, [{ skillId: closing, targetLevel: 3 }]);
    await database.db.insert(database.practiceScenarioSkill).values([
      { scenarioId: scenarioIds.medium, skillId: closing },
      { scenarioId: scenarioIds.hard, skillId: closing }
    ]);
    await rateSkill(refresher, closing, 3, 'PRACTICE', 110);

    expect((await today.getOfficeToday(organizationId, refresher)).missions[0]).toMatchObject({
      kind: 'REFRESH_SKILL',
      targetId: scenarioIds.medium,
      skillName: expect.stringContaining('Closing')
    });
  });

  it('keeps balances and inventory when switched off, and stops new rewards', async () => {
    const learner = await addPerson('switch-off');
    await completeLessons(learner, 5);
    await settlePending(learner);
    await completeLessons(learner, 1);

    await settings.updateOfficeSettings(organizationId, { enabled: false });

    expect(await settlePending(learner)).toEqual([{ status: 'SKIPPED', reason: 'OFFICE_DISABLED' }]);

    await completeLessons(learner, 1);

    expect(await pendingEventIds(learner)).toEqual([]);
    expect(await profileOf(learner)).toMatchObject({ totalXp: 100, level: 2, coinBalance: 150 });
    expect(await officeQueries.listOfficeInventory(organizationId, learner)).toHaveLength(1);

    const reenabled = await settings.updateOfficeSettings(organizationId, { enabled: true });

    expect(reenabled.enabled).toBe(true);
    expect((await overview.getOfficeOverview(organizationId, learner)).profile.coinBalance).toBe(150);
  });
});
