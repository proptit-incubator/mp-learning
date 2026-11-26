import { randomUUID } from 'node:crypto';
import { expect, request, test } from '@playwright/test';
import { apiCall, BASE_URL, createEmployee, database, signInAdmin, type AdminSession } from '../helpers/mp';

type Mark = 'ACHIEVED' | 'NEEDS_COACHING' | 'NOT_OBSERVED' | null;
type QaCriterion = {
  scenarioId: string;
  scenarioTitle: string;
  label: string;
  learnerCount: number;
  achievedCount: number;
  needsCoachingCount: number;
  notObservedCount: number;
  markedCount: number;
};

test('practice statistics show private human QA aggregates by saved criterion and review date', async ({ page }) => {
  test.setTimeout(150_000);
  const run = randomUUID().slice(0, 8).toUpperCase();
  const password = randomUUID() + 'Aa1!';
  const admin = await signInAdmin();
  const sessions = [admin.api];
  const sql = database();

  try {
    const createActiveEmployee = async (
      suffix: string,
      roles: ('LND' | 'HR')[] = [],
      managerId?: string
    ) => {
      const code = `QA${suffix}${run}`;
      const employee = await createEmployee(admin, {
        code,
        name: `QA test ${suffix} ${run}`,
        email: `${code.toLowerCase()}@e2e.test`,
        roles,
        managerId
      });
      await apiCall(admin, 'post', '/employees/activation', { token: employee.token, password });
      return { ...employee, code };
    };
    const signIn = async (code: string): Promise<AdminSession> => {
      const api = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
      sessions.push(api);
      const login = await api.post('/api/auth/sign-in/email', { data: { email: code, password } });
      expect(login.ok()).toBe(true);
      return { api, organizationId: admin.organizationId };
    };

    const manager = await createActiveEmployee('MANAGER');
    const learnerOne = await createActiveEmployee('ONE', [], manager.employeeId);
    const learnerTwo = await createActiveEmployee('TWO');
    const learnerThree = await createActiveEmployee('THREE');
    const lnd = await signIn((await createActiveEmployee('LND', ['LND'])).code);
    const hr = await signIn((await createActiveEmployee('HR', ['HR'])).code);
    const learner = await signIn(learnerOne.code);
    const managerSession = await signIn(manager.code);
    const label = `Xác nhận nhu cầu ${run}`;
    const thinLabel = `Giải thích lựa chọn ${run}`;
    const unmarkedLabel = `Kết thúc cuộc gọi ${run}`;
    const revisedLabel = `Tiêu chí mới ${run}`;
    const aiSkillName = `AI skill ${run}`;
    const { data: skill } = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills', { name: aiSkillName });
    const createScenario = async (title: string, evaluationCriteria: string, skillIds: string[] = []) =>
      (await apiCall<{ data: { id: string; title: string } }>(admin, 'post', '/practice/scenarios', {
        title,
        customerName: 'Khách hàng giả lập',
        persona: 'Khách muốn được tư vấn.',
        evaluationCriteria,
        skillIds
      })).data;

    const scenario = await createScenario(`QA hiện tại ${run}`, [label, thinLabel, unmarkedLabel].join('\n'), [skill.id]);
    const olderScenario = await createScenario(`QA trước đây ${run}`, label);
    const seedCall = async (scenarioId: string, employeeId: string, daysAgo: number) => {
      const [call] = await sql<{ id: string }[]>`
        insert into practice_call (organization_id, scenario_id, profile_id, status, score, passed, started_at, ended_at, duration_seconds)
        select e.organization_id, ${scenarioId}, m.profile_id, 'ENDED', 95, true,
          now() - ${daysAgo}::int * interval '1 day' - interval '1 minute',
          now() - ${daysAgo}::int * interval '1 day', 60
        from employee e join organizationmember m on m.id = e.member_id
        where e.id = ${employeeId} and e.organization_id = ${admin.organizationId}
        returning id
      `;
      expect(call?.id).toBeTruthy();
      return call.id;
    };
    const review = async (callId: string, checklist: { label: string; mark: Mark }[]) => {
      await apiCall(lnd, 'put', `/practice/calls/${callId}/review`, {
        score: null,
        comment: `Private reviewer note ${run}`,
        checklist
      });
    };
    const reviewCurrent = async (employeeId: string, mark: Mark, thinMark: Mark) => {
      const callId = await seedCall(scenario.id, employeeId, 40);
      await review(callId, [
        { label, mark },
        { label: thinLabel, mark: thinMark },
        { label: unmarkedLabel, mark: null }
      ]);
      return callId;
    };

    const firstCall = await reviewCurrent(learnerOne.employeeId, 'NEEDS_COACHING', 'NEEDS_COACHING');
    await reviewCurrent(learnerTwo.employeeId, 'ACHIEVED', 'ACHIEVED');
    await reviewCurrent(learnerThree.employeeId, 'NOT_OBSERVED', null);
    await reviewCurrent(learnerOne.employeeId, 'NEEDS_COACHING', 'NEEDS_COACHING');

    for (const employee of [learnerOne, learnerTwo, learnerThree]) {
      const callId = await seedCall(olderScenario.id, employee.employeeId, 40);
      await review(callId, [{ label, mark: 'NEEDS_COACHING' }]);
      await sql`update practice_call set reviewed_at = now() - interval '12 days' where id = ${callId}`;
    }

    await apiCall(admin, 'put', `/practice/scenarios/${scenario.id}`, { evaluationCriteria: revisedLabel });
    await review(firstCall, [
      { label, mark: 'NEEDS_COACHING' },
      { label: thinLabel, mark: 'NEEDS_COACHING' },
      { label: unmarkedLabel, mark: null }
    ]);

    const aiCall = await seedCall(scenario.id, learnerOne.employeeId, 0);
    await sql`
      insert into skill_rating (organization_id, profile_id, skill_id, level, source, practice_call_id)
      select organization_id, profile_id, ${skill.id}, 2, 'PRACTICE', id
      from practice_call where id = ${aiCall}
    `;

    const statsPath = '/practice/calls/results/stats';
    const getStats = async (session: AdminSession, range: string) =>
      (await apiCall<{ data: { qaCriteria: QaCriterion[]; criteria: { name: string }[] } }>(
        session, 'get', `${statsPath}?range=${range}`
      )).data;
    const currentRow: QaCriterion = {
      scenarioId: scenario.id,
      scenarioTitle: scenario.title,
      label,
      learnerCount: 3,
      achievedCount: 1,
      needsCoachingCount: 2,
      notObservedCount: 1,
      markedCount: 4
    };
    const olderRow: QaCriterion = {
      scenarioId: olderScenario.id,
      scenarioTitle: olderScenario.title,
      label,
      learnerCount: 3,
      achievedCount: 0,
      needsCoachingCount: 3,
      notObservedCount: 0,
      markedCount: 3
    };
    const runRows = (rows: QaCriterion[]) => rows.filter((row) => row.scenarioId === scenario.id || row.scenarioId === olderScenario.id);
    const recent = await getStats(lnd, '7d');
    expect(runRows(recent.qaCriteria)).toEqual([currentRow]);
    expect(recent.qaCriteria.length).toBeLessThanOrEqual(8);
    expect(recent.criteria.map((criterion) => criterion.name)).toContain(aiSkillName);
    expect(recent.criteria.map((criterion) => criterion.name)).not.toContain(label);
    expect(runRows((await getStats(admin, '30d')).qaCriteria)).toEqual([olderRow, currentRow]);
    expect(runRows((await getStats(lnd, 'all')).qaCriteria)).toEqual([olderRow, currentRow]);

    for (const session of [learner, managerSession, hr]) {
      const denied = await session.api.get(`/proxy${statsPath}?range=7d`, {
        headers: { 'cio-org-id': admin.organizationId }
      });
      expect(denied.status()).toBe(403);
    }
    const personal = await apiCall(learner, 'get', '/practice/calls/stats');
    expect(personal.data).not.toHaveProperty('qaCriteria');

    await page.context().addCookies((await lnd.api.storageState()).cookies);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/practice');
    await page.getByRole('tab', { name: /^(Statistics|Thống kê)$/ }).click();
    const section = page.getByTestId('practice-qa-criteria');
    const rows = section.getByTestId('practice-qa-criterion');
    const current = rows.filter({ hasText: scenario.title });
    const older = rows.filter({ hasText: olderScenario.title });
    await expect(current).toContainText(label);
    await expect(current).toContainText(/3 (employees|nhân viên) · 4 (marked reviews|lượt nhận xét có đánh dấu)/);
    await expect(older).toBeVisible();
    await expect(section.getByText(thinLabel, { exact: true })).toHaveCount(0);
    await expect(section.getByText(unmarkedLabel, { exact: true })).toHaveCount(0);
    await expect(section.getByText(revisedLabel, { exact: true })).toHaveCount(0);
    await expect(section.getByText(aiSkillName, { exact: true })).toHaveCount(0);
    await expect(section.getByRole('link')).toHaveCount(0);
    await page.getByRole('button', { name: /^(7 days|7 ngày)$/ }).click();
    await expect(current).toBeVisible();
    await expect(older).toHaveCount(0);
    expect(await section.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  } finally {
    await sql.end();
    await Promise.all(sessions.map((session) => session.dispose()));
  }
});
