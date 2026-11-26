import { randomUUID } from 'node:crypto';
import { expect, request, test } from '@playwright/test';
import { apiCall, BASE_URL, createEmployee, database, signInAdmin } from '../helpers/mp';

type Queue = {
  calls: { id: string; scenarioId: string; passed: boolean | null; reviewedAt: string | null }[];
  total: number;
  page: number;
  totalPages: number;
  scenarioOptions: { id: string; title: string }[];
};

test('trainer filters the whole pending QA queue and returns to the same filtered page on a phone', async ({ page }) => {
  test.setTimeout(150_000);
  const run = randomUUID().slice(0, 8).toUpperCase();
  const password = randomUUID() + 'Aa1!';
  const admin = await signInAdmin();
  const sql = database();
  const trainerApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });

  try {
    const activate = async (suffix: string, roles: 'LND'[] = []) => {
      const code = `QUEUE${suffix}${run}`;
      const employee = await createEmployee(admin, {
        code,
        name: `Queue ${suffix} ${run}`,
        email: `${code.toLowerCase()}@e2e.test`,
        roles
      });
      await apiCall(admin, 'post', '/employees/activation', { token: employee.token, password });
      const [member] = await sql<{ profileId: string }[]>`
        select m.profile_id as "profileId" from employee e
        join organizationmember m on m.id = e.member_id
        where e.id = ${employee.employeeId} and e.organization_id = ${admin.organizationId}
      `;
      expect(member?.profileId).toBeTruthy();
      return { code, profileId: member.profileId };
    };
    const learner = await activate('LEARNER');
    const trainer = await activate('TRAINER', ['LND']);
    const login = await trainerApi.post('/api/auth/sign-in/email', { data: { email: trainer.code, password } });
    expect(login.ok()).toBeTruthy();
    const trainerSession = { api: trainerApi, organizationId: admin.organizationId };

    const createScenario = async (title: string) =>
      (await apiCall<{ data: { id: string; title: string } }>(admin, 'post', '/practice/scenarios', {
        title,
        customerName: 'Synthetic customer',
        persona: 'Customer needs help choosing a service.',
        evaluationCriteria: 'Xác nhận nhu cầu'
      })).data;
    const target = await createScenario(`Queue target ${run}`);
    const older = await createScenario(`Queue older ${run}`);
    const empty = await createScenario(`Queue empty ${run}`);

    const seedBatch = async (scenarioId: string, count: number, hoursAgo: number) =>
      sql<{ id: string }[]>`
        insert into practice_call (organization_id, scenario_id, profile_id, status, score, passed,
          started_at, ended_at, duration_seconds)
        select ${admin.organizationId}::uuid, ${scenarioId}::uuid, ${learner.profileId}::uuid,
          'ENDED', 95, true, now() - ${hoursAgo}::int * interval '1 hour' - n * interval '1 minute',
          now() - ${hoursAgo}::int * interval '1 hour' - (n - 1) * interval '1 minute', 60
        from generate_series(1, ${count}::int) as series(n)
        returning id
      `;
    await seedBatch(older.id, 30, 2160);
    const aged = await seedBatch(target.id, 25, 72);
    const cutoff = randomUUID();
    const younger = randomUUID();
    const unknownEnd = randomUUID();
    const reviewed = randomUUID();
    const active = randomUUID();
    await sql`
      insert into practice_call (id, organization_id, scenario_id, profile_id, status, score, passed,
        started_at, ended_at, duration_seconds, reviewed_at, reviewed_by)
      select fixture.id, ${admin.organizationId}::uuid, ${target.id}::uuid, ${learner.profileId}::uuid,
        fixture.status, 95, true, fixture.started_at, fixture.ended_at, fixture.duration_seconds,
        fixture.reviewed_at, fixture.reviewed_by
      from (values
        (${cutoff}::uuid, 'ENDED', now() - interval '48 hours 1 minute', now() - interval '48 hours', 60,
          null::timestamptz, null::uuid),
        (${younger}::uuid, 'ENDED', now() - interval '49 hours', now() - interval '47 hours 55 minutes', 3900,
          null, null),
        (${unknownEnd}::uuid, 'ENDED', now() - interval '50 hours', null, null, null, null),
        (${reviewed}::uuid, 'ENDED', now() - interval '80 hours 1 minute', now() - interval '80 hours', 60,
          now(), ${trainer.profileId}::uuid),
        (${active}::uuid, 'ACTIVE', now() - interval '80 hours', null, null, null, null)
      ) as fixture(id, status, started_at, ended_at, duration_seconds, reviewed_at, reviewed_by)
    `;
    await sql`update practice_scenario set is_published = false, deleted_at = now() where id = ${target.id}`;

    const queuePath = '/practice/calls/results/pending';
    const getQueue = async (query = '') =>
      (await apiCall<{ data: Queue }>(trainerSession, 'get', `${queuePath}${query ? `?${query}` : ''}`)).data;
    const unfiltered = await getQueue();
    expect(unfiltered.calls).toHaveLength(25);
    expect(unfiltered.calls.every((call) => call.scenarioId !== target.id)).toBe(true);
    expect(unfiltered.scenarioOptions).toContainEqual({ id: target.id, title: target.title });

    const scenarioQuery = `scenarioId=${target.id}`;
    const combinedQuery = `${scenarioQuery}&waiting48h=true`;
    const targetQueue = await getQueue(scenarioQuery);
    expect(targetQueue).toMatchObject({ total: 28, page: 1, totalPages: 2 });
    const first = await getQueue(combinedQuery);
    const second = await getQueue(`${combinedQuery}&page=2`);
    expect(first).toMatchObject({ total: 26, page: 1, totalPages: 2 });
    expect(second).toMatchObject({ total: 26, page: 2, totalPages: 2 });
    expect(first.calls.map((call) => call.id).sort()).toEqual(aged.map((call) => call.id).sort());
    expect(second.calls.map((call) => call.id)).toEqual([cutoff]);
    expect([...first.calls, ...second.calls].every((call) => call.passed && call.reviewedAt === null)).toBe(true);

    await page.context().addCookies((await trainerApi.storageState()).cookies);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/practice?practiceResults=pending&practicePage=2');
    const scenario = page.getByTestId('practice-results-scenario');
    const waiting = page.getByRole('checkbox', { name: /^(Waiting at least 48 hours|Chờ ít nhất 48 giờ)$/ });
    const count = page.getByTestId('practice-results-count');
    await expect(scenario).toBeEnabled();
    await expect(waiting).toBeVisible();
    const selectScenario = async (title: string) => {
      await scenario.click();
      await page.getByRole('option', { name: title, exact: true }).click();
    };
    await selectScenario(target.title);
    await expect(count).toContainText(/28 /);
    expect(new URL(page.url()).searchParams.has('practicePage')).toBe(false);
    await waiting.click();
    await expect(waiting).toBeChecked();
    await expect(count).toContainText(/26 /);
    await page.getByRole('button', { name: /^(Next|Tiếp)$/ }).first().click();
    const review = page.getByRole('link', { name: /^(Review|Nghe lại)$/ });
    await expect(review).toHaveCount(1);
    await expect(review).toHaveAttribute('href', new RegExp(`/practice/calls/${cutoff}\\?`));

    const expectedSelection = {
      practiceResults: 'pending',
      practicePage: '2',
      practiceScenario: target.id,
      practiceWaiting48h: 'true'
    };
    const selection = () => Object.fromEntries(new URL(page.url()).searchParams);
    await expect.poll(selection).toMatchObject(expectedSelection);
    await page.getByRole('button', { name: /^(Recent calls|Cuộc gọi gần đây)$/ }).click();
    await expect.poll(selection).toMatchObject({ ...expectedSelection, practiceResults: 'recent' });
    await page.getByRole('button', { name: /^(Waiting for review|Chờ nghe lại)/ }).click();
    await expect.poll(selection).toMatchObject(expectedSelection);
    await expect(review).toHaveCount(1);
    await test.info().attach('filtered-page-before-review', { body: await page.screenshot(), contentType: 'image/png' });

    await review.click();
    await expect(page).toHaveURL(new RegExp(`/practice/calls/${cutoff}\\?`));
    await expect.poll(selection).toMatchObject(expectedSelection);
    await expect(page.getByTestId('practice-trainer-review-edit')).toBeVisible();
    const back = page
      .getByRole('link', { name: /^(AI call practice|Luyện gọi AI)$/ })
      .and(page.locator('a[href*="practiceResults=pending"]'));
    await back.click();
    await expect.poll(selection).toMatchObject(expectedSelection);
    await expect(scenario).toContainText(target.title);
    await expect(waiting).toBeChecked();
    await expect(count).toContainText(/26 /);
    await expect(review).toHaveCount(1);
    await expect(review).toHaveAttribute('href', new RegExp(`/practice/calls/${cutoff}\\?`));
    await test.info().attach('filtered-page-after-return', { body: await page.screenshot(), contentType: 'image/png' });

    const failingRequest = (url: URL) =>
      url.pathname.endsWith(queuePath) && url.searchParams.get('scenarioId') === empty.id;
    await page.route(failingRequest, (route) =>
      route.fulfill({ status: 503, json: { success: false, error: 'Synthetic retry' } })
    );
    await selectScenario(empty.title);
    await expect(
      page.getByRole('alert').filter({
        hasText: /Could not load calls waiting for review|Không tải được danh sách cuộc gọi chờ nghe lại/
      })
    ).toBeVisible({ timeout: 20_000 });
    await expect(scenario).toContainText(empty.title);
    await expect(waiting).toBeChecked();
    await page.unroute(failingRequest);
    await page.getByRole('button', { name: /^(Try again|Thử lại)$/ }).click();
    const noMatches = page.getByTestId('practice-results-no-matches');
    await expect(noMatches).toBeVisible();
    await expect(count).toContainText(/0 /);
    expect(new URL(page.url()).searchParams.has('practicePage')).toBe(false);
    await noMatches.getByRole('button', { name: /^(Clear filters|Xóa bộ lọc)$/ }).click();
    await expect(noMatches).toHaveCount(0);
    await expect(waiting).not.toBeChecked();
    await expect(scenario).toHaveText(/^\s*(All scenarios|Tất cả tình huống)\s*$/);
    await expect(count).toContainText(new RegExp(`${unfiltered.total} `));
    await expect.poll(selection).toEqual({ practiceResults: 'pending' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
  } finally {
    await sql.end();
    await trainerApi.dispose();
    await admin.api.dispose();
  }
});
