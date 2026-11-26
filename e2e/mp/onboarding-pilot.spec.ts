import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { apiCall, BASE_URL, createEmployee, database, signInAdmin, type AdminSession } from '../helpers/mp';

const DEMO = '[DEMO]';
const DISCLAIMER = 'Tình huống hư cấu để học thử, không phải quy trình nghiệp vụ.';
const journeys = [
  {
    role: 'CSKH',
    title: 'CSKH: tiếp nhận khiếu nại',
    lesson: 'Lắng nghe, xác minh và chuyển cấp',
    note: 'Khách giả định báo giao nhầm hàng. Lắng nghe, ghi nhận yêu cầu bằng mã giả. Khi chưa xác minh được danh tính, không tiết lộ dữ liệu; chuyển tình huống cho người phụ trách giả định.',
    question: 'Khách giả định yêu cầu xem thông tin tài khoản khi chưa xác minh. Bạn chọn gì?',
    correct: 'Ghi nhận và chuyển cấp để xác minh an toàn',
    incorrect: 'Tiết lộ thông tin ngay',
    jobAid: {
      title: `${DEMO} Nhắc nhanh CSKH`,
      context: DISCLAIMER,
      steps: ['Lắng nghe và ghi nhận bằng mã giả.', 'Không chia sẻ dữ liệu khi chưa xác minh.', 'Chuyển cấp giả định.']
    }
  },
  {
    role: 'SALE',
    title: 'Telesales: xử lý từ chối',
    lesson: 'Hiểu băn khoăn và thống nhất bước tiếp theo',
    note: 'Khách giả định cho biết chưa có ngân sách. Hỏi một câu để hiểu nhu cầu, tôn trọng quyết định và chỉ đề xuất bước tiếp theo khi khách đồng ý.',
    question: 'Khách giả định nói chưa có ngân sách. Bạn chọn gì?',
    correct: 'Hỏi về băn khoăn và xin phép hẹn lại nếu phù hợp',
    incorrect: 'Ép khách cam kết mua ngay'
  }
];

type Journey = (typeof journeys)[number];

function loopbackUrl(name: string, protocols: string[]) {
  const value = process.env[name];
  let url: URL;
  try {
    url = new URL(value ?? '');
  } catch {
    throw new Error(`${name} must be an explicit fixture URL`);
  }
  if (!protocols.includes(url.protocol) || url.hostname !== '127.0.0.1' || !url.port || url.search || url.hash) {
    throw new Error(`${name} must point to an explicit IPv4 loopback fixture port`);
  }

  return url;
}

async function requireDisposablePreview(baseURL: string | undefined) {
  if (process.platform !== 'linux') throw new Error('The onboarding pilot is for an isolated Linux runner only');

  const sentinelPath = process.env.MP_PILOT_SENTINEL;
  const password = process.env.MP_PILOT_PASSWORD;
  if (!sentinelPath || !isAbsolute(sentinelPath) || !password || password.length < 12) {
    throw new Error('A runner-owned disposable preview sentinel and synthetic password are required');
  }

  const dashboard = loopbackUrl('E2E_BASE_URL', ['http:']);
  const api = loopbackUrl('PRIVATE_SERVER_URL', ['http:']);
  const databaseUrl = loopbackUrl('E2E_DATABASE_URL', ['postgresql:', 'postgres:']);
  const redis = loopbackUrl('REDIS_URL', ['redis:']);
  for (const url of [dashboard, api]) {
    if (url.username || url.password || url.pathname !== '/') throw new Error('Expected a bare HTTP fixture origin');
  }
  if (
    databaseUrl.pathname !== '/mp_onboarding_pilot_e2e' ||
    !['/', '/0', ''].includes(redis.pathname) ||
    new Set([dashboard.port, api.port, databaseUrl.port, redis.port]).size !== 4 ||
    process.env.DATABASE_URL !== process.env.E2E_DATABASE_URL ||
    process.env.PGBOUNCER_DATABASE_URL ||
    BASE_URL !== dashboard.origin ||
    baseURL !== dashboard.origin ||
    process.env.PUBLIC_SERVER_URL !== api.origin ||
    process.env.DASHBOARD_ORIGIN !== dashboard.origin ||
    process.env.E2E_ADMIN_EMAIL !== 'admin@e2e.test'
  ) {
    throw new Error('Pilot fixture endpoints or database do not match the dedicated preview configuration');
  }

  let marker;
  try {
    marker = JSON.parse(await readFile(sentinelPath, 'utf8'));
  } catch {
    throw new Error('A valid runner-owned disposable preview sentinel is required');
  }
  const expectedMarker = {
    kind: 'mp-onboarding-pilot-disposable-seeded-v1',
    adminEmail: 'admin@e2e.test',
    dashboard: dashboard.origin,
    api: api.origin,
    database: `${databaseUrl.protocol}//${databaseUrl.host}${databaseUrl.pathname}`,
    redis: `${redis.protocol}//${redis.host}${redis.pathname}`
  };
  if (Object.entries(expectedMarker).some(([key, value]) => marker?.[key] !== value)) {
    throw new Error('Disposable seeded preview sentinel does not match the fixture endpoints');
  }

  const sql = database();
  try {
    const matches = await sql.begin('read only', async (transaction) => {
      const [identity] = await transaction<{ name: string; readOnly: string }[]>`
        select current_database() as name, current_setting('transaction_read_only') as "readOnly"
      `;
      return identity?.name === 'mp_onboarding_pilot_e2e' && identity.readOnly === 'on';
    });
    if (!matches) throw new Error('Database identity mismatch');
  } catch {
    throw new Error('Could not verify the dedicated pilot database in a read-only transaction');
  } finally {
    await sql.end();
  }

  return { password, origins: new Set([dashboard.origin, api.origin]) };
}

async function seedJourney(
  lnd: AdminSession,
  journey: Journey,
  suffix: string,
  employeeId: string,
  dueDate: string | null,
  practiceScenarioId?: string
) {
  const courseTitle = `${DEMO} ${journey.title} ${suffix}`;
  const pathTitle = `${DEMO} Hội nhập ${journey.role} ${suffix}`;
  const course = await apiCall<{ data: { course: { id: string } } }>(lnd, 'post', '/course', {
    title: courseTitle,
    description: DISCLAIMER,
    organizationId: lnd.organizationId
  });
  const courseId = course.data.course.id;
  const courseApi = `/course/${courseId}`;
  await apiCall(lnd, 'post', `${courseApi}/lesson`, {
    title: `${DEMO} ${journey.lesson}`,
    courseId,
    order: 1,
    isUnlocked: true,
    note: `<p>${DISCLAIMER}</p><p>${journey.note}</p>`
  });
  const lessons = await apiCall<{ data: { id: string }[] }>(lnd, 'get', `${courseApi}/lesson?courseId=${courseId}`);
  expect(lessons.data).toHaveLength(1);
  const quiz = await apiCall<{ data: { id: string } }>(lnd, 'post', `${courseApi}/exercise`, {
    courseId,
    lessonId: lessons.data[0].id,
    order: 2,
    title: `${DEMO} Kiểm tra nhanh ${journey.role}`
  });
  const quizApi = `${courseApi}/exercise/${quiz.data.id}`;
  await apiCall(lnd, 'put', quizApi, {
    isUnlocked: true,
    completionPolicy: 'passed',
    passThreshold: 80,
    questions: [
      {
        question: journey.question,
        questionTypeId: 1,
        order: 1,
        points: 100,
        options: [
          { label: journey.correct, isCorrect: true },
          { label: journey.incorrect, isCorrect: false }
        ]
      }
    ]
  });
  await apiCall(lnd, 'put', courseApi, { isPublished: true });
  if (journey.jobAid) {
    await apiCall(lnd, 'put', `${courseApi}/quick-reference/author`, { action: 'publish', card: journey.jobAid });
  }

  const path = await apiCall<{ data: { id: string } }>(lnd, 'post', '/learning-paths', {
    title: pathTitle,
    description: DISCLAIMER,
    ...(practiceScenarioId ? { practiceScenarioId } : {}),
    courses: [{ courseId, required: true }]
  });
  const assignment = await apiCall(lnd, 'post', `/learning-paths/${path.data.id}/assign`, {
    employeeIds: [employeeId],
    dueDate
  });
  expect(assignment.data).toEqual({ assigned: 1, existing: 0 });
  return { courseId, courseTitle, pathId: path.data.id, pathTitle, quizId: quiz.data.id, quizApi };
}

test.skip(process.env.MP_ONBOARDING_PILOT !== '1', 'Opt-in disposable synthetic onboarding pilot only');
test.use({ screenshot: 'off', trace: 'off', video: 'off', serviceWorkers: 'block' });

test('seed two demo onboarding journeys and inspect essential surfaces', async ({ page, browser, baseURL }) => {
  test.setTimeout(150_000);
  const { password, origins } = await requireDisposablePreview(baseURL);

  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const clients: APIRequestContext[] = [];
  const admin = await signInAdmin();
  clients.push(admin.api);

  async function actor(role: string, name: string, roles: ('LND' | 'ADMIN' | 'HR')[] = [], managerId?: string) {
    const code = `DEMO-${role}-${suffix}`;
    const employee = await createEmployee(admin, {
      code,
      name: `${DEMO} ${name} ${suffix}`,
      email: `${code.toLowerCase()}@e2e.test`,
      roles,
      managerId
    });
    await apiCall(admin, 'post', '/employees/activation', { token: employee.token, password });
    const api = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
    clients.push(api);
    const login = await api.post('/api/auth/sign-in/email', { data: { email: code, password } });
    expect(login.ok()).toBe(true);
    return { code, employeeId: employee.employeeId, session: { api, organizationId: admin.organizationId } };
  }

  try {
    const lnd = await actor('LND', 'Điều phối đào tạo', ['LND']);
    const manager = await actor('MGR', 'Quản lý CSKH');
    const cskh = await actor('CSKH', 'Học viên CSKH', [], manager.employeeId);
    const sales = await actor('SALE', 'Học viên Telesales');
    expect((await apiCall(lnd.session, 'get', '/employees/access')).data).toMatchObject({
      canManageCourses: true,
      canAssignTraining: true,
      canManagePeople: false,
      canGrantRoles: false
    });

    const dueDate = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const first = await seedJourney(lnd.session, journeys[0], suffix, cskh.employeeId, null);
    const second = await seedJourney(lnd.session, journeys[1], suffix, sales.employeeId, dueDate);

    const mine = (session: AdminSession) => apiCall<{ data: { id: string }[] }>(session, 'get', '/learning-paths/mine');
    expect((await mine(cskh.session)).data.map(({ id }) => id)).toEqual([first.pathId]);
    expect((await mine(sales.session)).data.map(({ id }) => id)).toEqual([second.pathId]);

    const report = (pathId: string) =>
      apiCall<{ data: { rows: { employeeId: string; completed: boolean; dueDate: string | null }[] } }>(
        lnd.session,
        'get',
        `/learning-paths/${pathId}/progress`
      );
    const salesReport = await report(second.pathId);
    expect(salesReport.data.rows).toMatchObject([{ employeeId: sales.employeeId, completed: false }]);
    expect(Date.parse(salesReport.data.rows[0].dueDate ?? '')).toBe(Date.parse(dueDate));

    const firstDetail = `/learning-paths/${first.pathId}/progress/${cskh.employeeId}/courses`;
    const secondDetail = `/learning-paths/${second.pathId}/progress/${sales.employeeId}/courses`;
    const headers = { 'cio-org-id': admin.organizationId };
    expect((await manager.session.api.get(`/proxy${firstDetail}`, { headers })).status()).toBe(200);
    expect((await manager.session.api.get(`/proxy${secondDetail}`, { headers })).status()).toBe(404);
    expect((await cskh.session.api.get(`/proxy${firstDetail}`, { headers })).status()).toBe(403);
    expect((await apiCall(cskh.session, 'get', `/course/${first.courseId}/quick-reference`)).data).toMatchObject({
      card: journeys[0].jobAid
    });
    expect((await sales.session.api.get(`/proxy/course/${first.courseId}/quick-reference`, { headers })).status()).toBe(404);

    await page.context().route('**/*', (route) =>
      origins.has(new URL(route.request().url()).origin) ? route.continue() : route.abort()
    );
    await page.context().addCookies((await cskh.session.api.storageState()).cookies);
    await page.goto('/lms/mylearning');
    const firstCard = page.getByTestId('assigned-learning-path').filter({ hasText: first.pathTitle });
    await expect(firstCard.getByRole('link', { name: first.courseTitle })).toBeVisible();
    await firstCard.getByRole('link', { name: first.courseTitle }).click();
    await page.getByTestId('lesson-mark-complete').click();
    await expect(page.getByTestId('lesson-mark-complete')).toHaveCount(0);
    await page.goto(`/courses/${first.courseId}/exercises/${first.quizId}`);
    await page.getByTestId('exercise-start').click();
    await page.getByText(journeys[0].correct, { exact: true }).click();
    await page.getByRole('button', { name: /^(Hoàn tất|Finish)$/ }).click();
    await expect.poll(async () => (await report(first.pathId)).data.rows).toMatchObject([
      { employeeId: cskh.employeeId, completed: true, dueDate: null }
    ]);
    await page.goto('/lms/mylearning');
    await expect(firstCard).toHaveAttribute('data-state', 'completed');
    await page.getByTestId('my-learning-training-record').click();
    await expect(page).toHaveURL(/\/lms\/training-record$/);
    const history = page.getByTestId('training-record-row-coursework').filter({ hasText: first.courseTitle });
    await expect(history).toHaveAttribute('data-status', 'completed');
    await expect(history.locator('time')).toHaveAttribute('datetime', /\d{4}-\d{2}-\d{2}T/);

    const salesContext = await browser.newContext({
      baseURL: BASE_URL,
      storageState: await sales.session.api.storageState(),
      serviceWorkers: 'block'
    });
    try {
      await salesContext.route('**/*', (route) =>
        origins.has(new URL(route.request().url()).origin) ? route.continue() : route.abort()
      );
      const salesPage = await salesContext.newPage();
      await salesPage.goto('/lms/mylearning');
      const salesCard = salesPage.getByTestId('assigned-learning-path').filter({ hasText: second.pathTitle });
      await expect(salesCard.getByRole('link', { name: second.courseTitle })).toBeVisible();
      await expect(salesPage.getByTestId('assigned-learning-path').filter({ hasText: first.pathTitle })).toHaveCount(0);
    } finally {
      await salesContext.close();
    }

    console.log(`Demo pilot ${suffix}: ${lnd.code}, ${manager.code}, ${cskh.code}, ${sales.code}`);
  } finally {
    await Promise.all(clients.map((client) => client.dispose()));
  }
});

test('seed one demo onboarding learner with scoped human QA sign-off', async ({ page, browser, baseURL }) => {
  test.skip(process.env.MP_ONBOARDING_PILOT_QA !== '1', 'Opt-in synthetic human QA extension only');
  test.setTimeout(150_000);
  const { password, origins } = await requireDisposablePreview(baseURL);

  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const clients: APIRequestContext[] = [admin.api];
  const sql = database();

  async function actor(role: string, name: string, roles: ('LND' | 'ADMIN' | 'HR')[] = [], managerId?: string) {
    const code = `DEMO-${role}-${suffix}`;
    const employee = await createEmployee(admin, {
      code,
      name: `${DEMO} ${name} ${suffix}`,
      email: `${code.toLowerCase()}@e2e.test`,
      roles,
      managerId
    });
    await apiCall(admin, 'post', '/employees/activation', { token: employee.token, password });
    const api = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
    clients.push(api);
    const login = await api.post('/api/auth/sign-in/email', { data: { email: code, password } });
    expect(login.ok()).toBe(true);
    return { code, employeeId: employee.employeeId, session: { api, organizationId: admin.organizationId } };
  }

  try {
    const lnd = await actor('LND', 'Điều phối đào tạo', ['LND']);
    const manager = await actor('MGR', 'Quản lý CSKH');
    const cskh = await actor('CSKH', 'Học viên CSKH', [], manager.employeeId);
    const sales = await actor('SALE', 'Học viên Telesales');
    expect((await apiCall(manager.session, 'get', '/employees/access')).data).toMatchObject({
      employeeId: manager.employeeId,
      roles: [],
      isManager: true,
      canManageCourses: false
    });
    expect((await apiCall(sales.session, 'get', '/employees/access')).data).toMatchObject({
      employeeId: sales.employeeId,
      roles: [],
      isManager: false,
      canManageCourses: false
    });

    const scenario = await apiCall<{ data: { id: string } }>(admin, 'post', '/practice/scenarios', {
      title: `${DEMO} QA CSKH ${suffix}`,
      customerName: 'Khách giả định',
      persona: DISCLAIMER,
      objective: journeys[0].note
    });
    const scenarioId = scenario.data.id;
    const dueDate = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const first = await seedJourney(lnd.session, journeys[0], suffix, cskh.employeeId, null, scenarioId);
    const second = await seedJourney(lnd.session, journeys[1], suffix, sales.employeeId, dueDate);

    const mine = (session: AdminSession) => apiCall(session, 'get', '/learning-paths/mine');
    const report = (session: AdminSession, pathId: string, team = false) =>
      apiCall<{
        data: {
          rows: {
            employeeId: string;
            completed: boolean;
            readiness: { status: string; callId: string | null; callReviewedAt: string | null } | null;
          }[];
        };
      }>(session, 'get', `/learning-paths/${pathId}/progress${team ? '?team=1' : ''}`);
    const teamReport = () => report(manager.session, first.pathId, true);
    const decisions = () => sql`
      select d.id, d.assignment_id, a.path_id, a.employee_id, p.organization_id,
        d.call_id, d.reviewer_id, d.decision, d.note, d.created_at::text as created_at,
        to_char(d.call_reviewed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as call_reviewed_at,
        c.profile_id as learner_profile_id, c.scenario_id, c.reviewed_by, c.review_score,
        c.score, c.passed, c.status, c.recording_key,
        d.created_at >= d.call_reviewed_at as after_review
      from learning_path_qa_decision d
      join learning_path_assignment a on a.id = d.assignment_id
      join learning_path p on p.id = a.path_id
      join practice_call c on c.id = d.call_id
      where a.path_id in (${first.pathId}, ${second.pathId})
      order by d.id
    `;
    const assigned = await sql`
      select a.id, m.profile_id, e.manager_id
      from learning_path_assignment a
      join employee e on e.id = a.employee_id
      join organizationmember m on m.id = e.member_id and m.organization_id = e.organization_id
      join learning_path p on p.id = a.path_id and p.organization_id = e.organization_id
      where a.path_id = ${first.pathId} and a.employee_id = ${cskh.employeeId}
        and p.organization_id = ${admin.organizationId} and p.practice_scenario_id = ${scenarioId}
    `;
    expect(assigned).toHaveLength(1);
    expect(assigned[0]).toMatchObject({ manager_id: manager.employeeId });
    const reviewers = await sql`
      select m.profile_id from employee e
      join organizationmember m on m.id = e.member_id and m.organization_id = e.organization_id
      where e.id = ${manager.employeeId} and e.organization_id = ${admin.organizationId}
    `;
    expect(reviewers).toHaveLength(1);

    expect((await mine(cskh.session)).data).toMatchObject([
      { id: first.pathId, completed: false, readiness: { status: 'coursework' } }
    ]);
    expect((await mine(sales.session)).data).toMatchObject([
      { id: second.pathId, completed: false, readiness: null }
    ]);
    expect((await teamReport()).data.rows).toMatchObject([
      { employeeId: cskh.employeeId, completed: false, readiness: { status: 'coursework', callId: null } }
    ]);
    expect(await decisions()).toHaveLength(0);

    await page.context().route('**/*', (route) =>
      origins.has(new URL(route.request().url()).origin) ? route.continue() : route.abort()
    );
    await page.context().addCookies((await cskh.session.api.storageState()).cookies);
    await page.goto('/lms/mylearning');
    const card = page.getByTestId('assigned-learning-path').filter({ hasText: first.pathTitle });
    const readiness = card.getByTestId('learning-path-readiness');
    await expect(readiness).toHaveAttribute('data-readiness', 'coursework');
    await card.getByRole('link', { name: first.courseTitle }).click();
    await page.getByTestId('lesson-mark-complete').click();
    await expect(page.getByTestId('lesson-mark-complete')).toHaveCount(0);
    expect((await teamReport()).data.rows).toMatchObject([{ completed: false, readiness: { status: 'coursework' } }]);
    await page.goto(`/courses/${first.courseId}/exercises/${first.quizId}`);
    await page.getByTestId('exercise-start').click();
    await page.getByText(journeys[0].correct, { exact: true }).click();
    await page.getByRole('button', { name: /^(Hoàn tất|Finish)$/ }).click();
    await expect.poll(async () => (await teamReport()).data.rows).toMatchObject([
      { employeeId: cskh.employeeId, completed: true, readiness: { status: 'practice', callId: null } }
    ]);
    await page.goto('/lms/mylearning');
    await expect(card).toHaveAttribute('data-state', 'completed');
    await expect(readiness).toHaveAttribute('data-readiness', 'practice');
    expect(await decisions()).toHaveLength(0);

    const attemptedAt = new Date().toISOString();
    const transcript = [{ speaker: 'agent', text: `${DEMO} Tôi ghi nhận yêu cầu giả định.`, at: attemptedAt }];
    const calls = await sql<{ id: string }[]>`
      insert into practice_call (organization_id, scenario_id, profile_id, status, transcript, score, passed, ended_at)
      select e.organization_id, ${scenarioId}, m.profile_id, 'ENDED', ${sql.json(transcript)}, 95, true, now()
      from employee e join organizationmember m on m.id = e.member_id and m.organization_id = e.organization_id
      where e.id = ${cskh.employeeId} and e.organization_id = ${admin.organizationId}
      returning id
    `;
    expect(calls).toHaveLength(1);
    const callId = calls[0].id;
    const note = `${DEMO} Duyệt QA cho tình huống hư cấu. ${DISCLAIMER}`;
    const qaPath = `/learning-paths/${first.pathId}/qa/${cskh.employeeId}`;
    const approval = { callId, callReviewedAt: attemptedAt, decision: 'approved', note };
    const submit = (session: AdminSession, path = qaPath, organizationId = session.organizationId) =>
      session.api.post(`/proxy${path}`, { headers: { 'cio-org-id': organizationId }, data: approval });
    async function expectDenied(response: Awaited<ReturnType<typeof submit>>, status: number, code: string) {
      expect(response.status()).toBe(status);
      expect(await response.json()).toMatchObject({ success: false, code });
    }

    expect((await teamReport()).data.rows).toMatchObject([
      { employeeId: cskh.employeeId, completed: true, readiness: { status: 'pending', callId, callReviewedAt: null } }
    ]);
    await page.reload();
    await expect(readiness).toHaveAttribute('data-readiness', 'pending');
    await expectDenied(await submit(manager.session), 409, 'VALIDATION_ERROR');
    expect(await decisions()).toHaveLength(0);

    const reviewPath = `/practice/calls/${callId}/review`;
    const reviewInput = {
      score: 88,
      comment: `${DEMO} Ghi nhận và chuyển cấp giả định.`
    };
    const deniedReview = await sales.session.api.put(`/proxy${reviewPath}`, {
      headers: { 'cio-org-id': admin.organizationId },
      data: reviewInput
    });
    await expectDenied(deniedReview, 404, 'PRACTICE_CALL_NOT_FOUND');
    const review = await apiCall(manager.session, 'put', reviewPath, reviewInput);
    expect(review.data).toMatchObject({
      id: callId,
      score: 95,
      passed: true,
      hasQaReviewEvidence: true,
      review: reviewInput
    });
    const reviewed = await teamReport();
    expect(reviewed.data.rows).toMatchObject([
      {
        employeeId: cskh.employeeId,
        completed: true,
        readiness: { status: 'pending', callId, callReviewedAt: expect.any(String) }
      }
    ]);
    const reviewedAt = reviewed.data.rows[0].readiness?.callReviewedAt;
    expect(reviewedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/);
    approval.callReviewedAt = reviewedAt!;
    expect((await mine(cskh.session)).data).toMatchObject([
      { id: first.pathId, completed: true, readiness: { status: 'pending', note: null } }
    ]);

    await expectDenied(await submit(cskh.session), 403, 'FORBIDDEN');
    await expectDenied(await submit(sales.session), 403, 'FORBIDDEN');
    await expectDenied(
      await submit(manager.session, `/learning-paths/${second.pathId}/qa/${sales.employeeId}`),
      404,
      'NOT_FOUND'
    );
    await expectDenied(
      await submit(manager.session, `/learning-paths/${second.pathId}/qa/${cskh.employeeId}`),
      404,
      'NOT_FOUND'
    );
    await expectDenied(await submit(manager.session, qaPath, randomUUID()), 404, 'ORGANIZATION_NOT_FOUND');
    expect(await decisions()).toHaveLength(0);

    const approved = await submit(manager.session);
    expect(approved.status()).toBe(201);
    expect(await approved.json()).toEqual({ success: true, data: { decision: 'approved' } });
    const stored = await decisions();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      id: expect.any(String),
      assignment_id: assigned[0].id,
      path_id: first.pathId,
      employee_id: cskh.employeeId,
      organization_id: admin.organizationId,
      call_id: callId,
      learner_profile_id: assigned[0].profile_id,
      scenario_id: scenarioId,
      reviewer_id: reviewers[0].profile_id,
      reviewed_by: reviewers[0].profile_id,
      review_score: 88,
      score: 95,
      passed: true,
      status: 'ENDED',
      recording_key: null,
      decision: 'approved',
      note,
      call_reviewed_at: reviewedAt,
      created_at: expect.any(String),
      after_review: true
    });
    await expectDenied(await submit(manager.session), 409, 'VALIDATION_ERROR');
    await expectDenied(await submit(sales.session), 403, 'FORBIDDEN');

    expect((await teamReport()).data.rows).toMatchObject([
      { employeeId: cskh.employeeId, completed: true, readiness: { status: 'approved', callId: null } }
    ]);
    expect((await report(lnd.session, first.pathId)).data.rows).toMatchObject([
      { employeeId: cskh.employeeId, completed: true, readiness: { status: 'approved' } }
    ]);
    expect((await mine(cskh.session)).data).toMatchObject([
      { id: first.pathId, completed: true, requiredTotal: 1, requiredSatisfied: 1, readiness: { status: 'approved', note } }
    ]);
    expect((await mine(sales.session)).data).toMatchObject([
      { id: second.pathId, completed: false, readiness: null }
    ]);
    const otherReport = await manager.session.api.get(`/proxy/learning-paths/${second.pathId}/progress?team=1`, {
      headers: { 'cio-org-id': admin.organizationId }
    });
    await expectDenied(otherReport, 404, 'NOT_FOUND');

    await page.reload();
    await expect(card).toHaveAttribute('data-state', 'completed');
    await expect(readiness).toHaveAttribute('data-readiness', 'approved');
    await expect(readiness).toContainText(note);
    await page.getByTestId('my-learning-training-record').click();
    await expect(page).toHaveURL(/\/lms\/training-record$/);
    const history = page.getByTestId('training-record-row-coursework').filter({ hasText: first.courseTitle });
    await expect(history).toHaveAttribute('data-status', 'completed');
    await expect(history.locator('time')).toHaveAttribute('datetime', /\d{4}-\d{2}-\d{2}T/);

    const managerContext = await browser.newContext({
      baseURL: BASE_URL,
      storageState: await manager.session.api.storageState(),
      serviceWorkers: 'block'
    });
    try {
      await managerContext.route('**/*', (route) =>
        origins.has(new URL(route.request().url()).origin) ? route.continue() : route.abort()
      );
      const managerPage = await managerContext.newPage();
      await managerPage.goto('/lms/skills/team');
      const panel = managerPage.getByTestId('team-learning-paths');
      await panel.getByTestId('learning-path-report-select').selectOption(first.pathId);
      await panel.getByTestId('learning-path-load-report').click();
      const row = panel.getByTestId('learning-path-report-row');
      await expect(row).toHaveCount(1);
      await expect(row).toContainText(cskh.code);
      await expect(row).toHaveAttribute('data-state', 'completed');
      await expect(row.getByTestId('learning-path-report-readiness')).toHaveAttribute('data-readiness', 'approved');
      await expect(row.getByTestId('learning-path-qa-approve')).toHaveCount(0);
    } finally {
      await managerContext.close();
    }
    expect(await decisions()).toEqual(stored);

    console.log(`Demo QA pilot ${suffix}: ${lnd.code}, ${manager.code}, ${cskh.code}, ${sales.code}`);
  } finally {
    await sql.end();
    await Promise.all(clients.map((client) => client.dispose()));
  }
});
