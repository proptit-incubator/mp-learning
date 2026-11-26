import { randomUUID } from 'node:crypto';
import { expect, request, test } from '@playwright/test';
import { apiCall, BASE_URL, createEmployee, database, signInAdmin } from '../helpers/mp';

type Mark = 'ACHIEVED' | 'NEEDS_COACHING' | 'NOT_OBSERVED' | null;
type Checklist = { label: string; mark: Mark }[];

test('a manager compares human QA on a completed coached retake using saved checklist criteria', async ({ page }) => {
  test.setTimeout(150_000);
  const run = randomUUID().slice(0, 8).toUpperCase();
  const password = randomUUID() + 'Aa1!';
  const admin = await signInAdmin();
  const sql = database();
  const nonManager = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
  const note = 'Targeted coaching ' + run;
  const privateComment = 'Private review ' + run;
  const originalChecklist: Checklist = [
    { label: 'Xác nhận nhu cầu', mark: 'NEEDS_COACHING' },
    { label: 'Giải thích phương án', mark: 'ACHIEVED' },
    { label: 'Kiểm tra lại thông tin', mark: 'NOT_OBSERVED' },
    { label: 'Tóm tắt nội dung và xác nhận khách hàng đã hiểu bước tiếp theo', mark: null },
    { label: 'Kết thúc cuộc gọi', mark: 'ACHIEVED' }
  ];
  const retakeChecklist: Checklist = [
    { label: 'Tóm tắt nội dung và xác nhận khách hàng đã hiểu bước tiếp theo', mark: 'NOT_OBSERVED' },
    { label: 'XÁC NHẬN NHU CẦU', mark: 'ACHIEVED' },
    { label: 'Kiểm tra lại thông tin', mark: 'ACHIEVED' },
    { label: 'Giải thích phương án', mark: 'NEEDS_COACHING' },
    { label: 'Kết thúc cuộc gọi và hẹn liên hệ lại', mark: 'ACHIEVED' }
  ];

  try {
    const activate = async (suffix: string, managerId?: string) => {
      const code = 'RETAKE' + suffix + run;
      const employee = await createEmployee(admin, {
        code,
        name: 'Retake QA ' + suffix + ' ' + run,
        email: code.toLowerCase() + '@e2e.test',
        managerId
      });
      await apiCall(admin, 'post', '/employees/activation', { token: employee.token, password });
      return { ...employee, code };
    };
    const manager = await activate('MANAGER');
    const learner = await activate('DIRECT', manager.employeeId);
    const indirect = await activate('INDIRECT', learner.employeeId);
    const scenarioTitle = 'CSKH retake ' + run;
    const { data: scenario } = await apiCall<{ data: { id: string } }>(admin, 'post', '/practice/scenarios', {
      title: scenarioTitle,
      customerName: 'Synthetic customer',
      persona: 'Customer needs help choosing a service.',
      evaluationCriteria: originalChecklist.map(({ label }) => label).join('\n')
    });
    const seedCall = async (employeeId: string, score: number, minutes: number) => {
      const [call] = await sql<{ id: string }[]>`
        insert into practice_call (organization_id, scenario_id, profile_id, status, score, passed,
          started_at, ended_at, duration_seconds)
        select e.organization_id, ${scenario.id}, m.profile_id, 'ENDED', ${score}, ${score >= 80},
          now() - ${minutes}::int * interval '1 minute', now(), ${minutes * 60}
        from employee e join organizationmember m on m.id = e.member_id
        where e.id = ${employeeId} and e.organization_id = ${admin.organizationId}
        returning id
      `;
      expect(call?.id).toBeTruthy();
      return call.id;
    };

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login');
    await page.getByTestId('auth-login-email').fill(manager.code);
    await page.getByTestId('auth-login-password').fill(password);
    await page.getByTestId('auth-login-submit').click();
    await expect(page).toHaveURL(/\/lms$/);
    const managerSession = { api: page.request, organizationId: admin.organizationId };
    const review = async (callId: string, score: number | null, checklist: Checklist) => {
      await apiCall(managerSession, 'put', `/practice/calls/${callId}/review`, {
        score,
        comment: privateComment,
        checklist
      });
    };
    const original = await seedCall(learner.employeeId, 45, 1);
    await review(original, 0, originalChecklist);
    const assigned = await apiCall<{ data: { assigned: number } }>(
      managerSession,
      'post',
      `/practice/calls/${original}/reassign`,
      { dueDate: null, note }
    );
    expect(assigned.data.assigned).toBe(1);
    const retake = await seedCall(learner.employeeId, 95, 0);
    const [assignment] = await sql<{ id: string }[]>`
      update practice_assignment set completed_call_id = ${retake}, completed_at = now()
      where source_call_id = ${original} and completed_at is null
      returning id
    `;
    expect(assignment?.id).toBeTruthy();

    const indirectOriginal = await seedCall(indirect.employeeId, 40, 1);
    const indirectRetake = await seedCall(indirect.employeeId, 95, 0);
    for (const callId of [indirectOriginal, indirectRetake]) {
      await apiCall(admin, 'put', `/practice/calls/${callId}/review`, {
        score: 70,
        comment: privateComment,
        checklist: originalChecklist
      });
    }
    const [indirectAssignment] = await sql<{ id: string }[]>`
      insert into practice_assignment (organization_id, scenario_id, profile_id, requires_fresh_attempt,
        source_call_id, completed_call_id, completed_at, note)
      select organization_id, scenario_id, profile_id, true, id, ${indirectRetake}, now(), 'Indirect retake'
      from practice_call where id = ${indirectOriginal}
      returning id
    `;
    const [invalidAssignment] = await sql<{ id: string }[]>`
      insert into practice_assignment (organization_id, scenario_id, profile_id, requires_fresh_attempt,
        source_call_id, completed_call_id, completed_at, note)
      select organization_id, scenario_id, profile_id, true, id, id, now(), 'Invalid same-call pair'
      from practice_call where id = ${original}
      returning id
    `;

    const completedPath = '/practice/home/assignments/follow-up?status=completed';
    const loadCompleted = async () =>
      (await apiCall<{ data: { rows: { id: string; qaComparison: unknown }[] } }>(
        managerSession, 'get', completedPath
      )).data.rows;
    const partial = await loadCompleted();
    expect(partial.map(({ id }) => id).sort()).toEqual([assignment.id, invalidAssignment.id].sort());
    expect(partial.map(({ id }) => id)).not.toContain(indirectAssignment.id);
    expect(partial.find(({ id }) => id === invalidAssignment.id)?.qaComparison).toBeNull();
    expect(partial.find(({ id }) => id === assignment.id)?.qaComparison).toEqual({
      originalReviewed: true, retakeReviewed: false, scores: null, checklist: null
    });

    await page.goto('/lms/skills/team');
    const followUp = page.getByTestId('team-practice-follow-up');
    await followUp.getByTestId('team-practice-filter-completed').click();
    const rows = followUp.getByTestId('team-practice-follow-up-row');
    const row = rows.filter({ hasText: note });
    const qa = row.getByTestId('team-practice-qa-comparison');
    await expect(rows).toHaveCount(2);
    await expect(qa.getByTestId('team-practice-qa-original')).toContainText(/Đã có nhận xét|Reviewed/);
    await expect(qa.getByTestId('team-practice-qa-retake')).toContainText(/Chờ nhận xét|Awaiting review/);
    await expect(qa.getByTestId('team-practice-qa-checklist')).toHaveCount(0);
    await expect(qa).not.toContainText('0/100');
    await expect(row.getByRole('link')).toHaveCount(2);
    await expect(row.getByText(/Điểm AI \(thang 100\)|AI scores \(out of 100\)/)).toBeVisible();

    await apiCall(admin, 'put', `/practice/scenarios/${scenario.id}`, {
      evaluationCriteria: retakeChecklist.map(({ label }) => label === 'XÁC NHẬN NHU CẦU'
        ? 'XÁC   NHẬN NHU CẦU' : label).join('\n')
    });
    await review(retake, 82, retakeChecklist);
    const readState = () => sql`
      select c.id, c.score, c.passed, c.review_score, c.review_checklist, c.reviewed_at, c.reviewed_by,
        c.feedback_seen_revision, a.completed_at, a.completed_call_id
      from practice_assignment a join practice_call c on c.id in (a.source_call_id, a.completed_call_id)
      where a.id = ${assignment.id}
      order by c.id
    `;
    const savedState = await readState();
    const completed = await loadCompleted();
    const comparison = {
      originalReviewed: true,
      retakeReviewed: true,
      scores: { original: 0, retake: 82 },
      checklist: {
        criteria: [
          { label: originalChecklist[0].label, originalMark: 'NEEDS_COACHING', retakeMark: 'ACHIEVED' },
          { label: originalChecklist[1].label, originalMark: 'ACHIEVED', retakeMark: 'NEEDS_COACHING' },
          { label: originalChecklist[2].label, originalMark: 'NOT_OBSERVED', retakeMark: 'ACHIEVED' },
          { label: originalChecklist[3].label, originalMark: null, retakeMark: 'NOT_OBSERVED' }
        ],
        unmatchedCount: 2
      }
    };
    const completedRow = completed.find(({ id }) => id === assignment.id);
    expect(completedRow).toMatchObject({ sourceCallId: original, completedCallId: retake, sourceCallScore: 45, completedCallScore: 95 });
    expect(completedRow?.qaComparison).toEqual(comparison);
    expect(JSON.stringify(completed)).not.toContain(privateComment);
    expect(completedRow).not.toHaveProperty('sourceReviewChecklist');
    expect(completedRow).not.toHaveProperty('completedReviewChecklist');

    await followUp.getByRole('button', { name: /^(Làm mới|Refresh)$/ }).click();
    await expect(qa.getByTestId('team-practice-qa-original')).toContainText('0/100');
    await expect(qa.getByTestId('team-practice-qa-retake')).toContainText('82/100');
    const details = qa.getByTestId('team-practice-qa-checklist');
    await details.locator('summary').press('Enter');
    await expect(details).toHaveAttribute('open', '');
    const criteria = details.getByTestId('team-practice-qa-criterion');
    await expect(criteria).toHaveCount(4);
    await expect(criteria.nth(0)).toContainText(/Đã cải thiện|Improved/);
    await expect(criteria.nth(1)).toContainText(/Cần hướng dẫn lại|Needs coaching again/);
    await expect(criteria.nth(2)).toContainText(/Chưa quan sát được|Not observed/);
    await expect(criteria.nth(2)).not.toContainText(/Đã cải thiện|Improved/);
    await expect(criteria.nth(3)).toContainText(/Chưa đánh dấu|Unmarked/);
    await expect(criteria.nth(3)).not.toContainText(/Đã cải thiện|Improved/);
    await expect(qa).toContainText(/Không so sánh các tiêu chí chỉ có ở một lần \(2\)|Criteria present in only one checklist are excluded \(2\)/);
    await expect(qa.getByText(originalChecklist[4].label, { exact: true })).toHaveCount(0);
    await expect(qa.getByText(retakeChecklist[4].label, { exact: true })).toHaveCount(0);
    expect(await qa.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
    expect(await readState()).toEqual(savedState);

    await review(retake, null, retakeChecklist);
    const withoutScore = (await loadCompleted()).find(({ id }) => id === assignment.id);
    expect(withoutScore?.qaComparison).toEqual({ ...comparison, scores: null });
    await followUp.getByRole('button', { name: /^(Làm mới|Refresh)$/ }).click();
    await expect(qa).toContainText(/Cần điểm đánh giá của cả hai lần|Both reviewer scores are needed/);
    await expect(qa).not.toContainText('0/100');
    await expect(qa.getByTestId('team-practice-qa-checklist')).toBeVisible();

    const login = await nonManager.post('/api/auth/sign-in/email', { data: { email: indirect.code, password } });
    expect(login.ok()).toBeTruthy();
    const forbidden = await nonManager.get('/proxy' + completedPath, { headers: { 'cio-org-id': admin.organizationId } });
    expect(forbidden.status()).toBe(403);
  } finally {
    await sql.end();
    await nonManager.dispose();
    await admin.api.dispose();
  }
});
