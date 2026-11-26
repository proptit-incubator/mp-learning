import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, database, signInAdmin } from '../helpers/mp';

const password = 'E2e-path-detail-password-1';
const viewport = { width: 390, height: 844 };

async function signIn(page: Page, code: string, destination: string) {
  await page.goto(`/login?redirect=${encodeURIComponent(destination)}`);
  await page.getByTestId('auth-login-email').fill(code);
  await page.getByTestId('auth-login-password').fill(password);
  await page.getByTestId('auth-login-submit').click();
  await expect(page).toHaveURL(new URL(destination, BASE_URL).href);
}

test('staff and managers inspect required course blockers without changing learner or QA status', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const sql = database();
  const staff = await browser.newPage({ baseURL: BASE_URL, viewport });
  const manager = await browser.newPage({ baseURL: BASE_URL, viewport });
  const headers = { 'cio-org-id': admin.organizationId };

  try {
    const staffCode = `DETAIL-LND-${suffix}`;
    const managerCode = `DETAIL-MGR-${suffix}`;
    const learnerCode = `DETAIL-EMP-${suffix}`;
    const outsiderCode = `DETAIL-OTHER-${suffix}`;
    const learnerName = `Nhân viên kiểm thử ${suffix}`;
    const staffAccount = await createEmployee(admin, {
      code: staffCode,
      name: `L&D ${suffix}`,
      email: `${staffCode}@e2e.test`,
      roles: ['LND']
    });
    const managerAccount = await createEmployee(admin, {
      code: managerCode,
      name: `Quản lý ${suffix}`,
      email: `${managerCode}@e2e.test`
    });
    for (const account of [staffAccount, managerAccount]) {
      await apiCall(admin, 'post', '/employees/activation', { token: account.token, password });
    }
    const learner = await createEmployee(admin, {
      code: learnerCode,
      name: learnerName,
      email: `${learnerCode}@e2e.test`,
      managerId: managerAccount.employeeId
    });
    const outsider = await createEmployee(admin, {
      code: outsiderCode,
      name: `Nhân viên khác ${suffix}`,
      email: `${outsiderCode}@e2e.test`,
      managerId: staffAccount.employeeId
    });
    for (const account of [learner, outsider]) {
      await apiCall(admin, 'post', '/employees/activation', { token: account.token, password });
    }

    const titles = [
      `Hoàn thành ${suffix}`,
      `Miễn học ${suffix}`,
      `Học lại ${suffix}`,
      `Đang học ${suffix}`,
      `Chưa học ${suffix}`,
      `Nội dung riêng đã gỡ ${suffix}`,
      `Tự chọn ${suffix}`
    ];
    const courseIds: string[] = [];
    for (const title of titles) courseIds.push(await createCourse(admin, title));
    const [completedCourse, waivedCourse, expiredCourse, ongoingCourse, , unavailableCourse] = courseIds;
    const scenario = await apiCall<{ data: { id: string } }>(admin, 'post', '/practice/scenarios', {
      title: `QA ${suffix}`,
      customerName: 'Synthetic caller',
      persona: 'Needs help checking an order.'
    });
    const pathTitle = `Chi tiết khóa bắt buộc ${suffix}`;
    const qaPathTitle = `Chờ QA ${suffix}`;
    const path = await apiCall<{ data: { id: string } }>(admin, 'post', '/learning-paths', {
      title: pathTitle,
      sequential: false,
      courses: courseIds.map((courseId, index) => ({ courseId, required: index !== 6 }))
    });
    const qaPath = await apiCall<{ data: { id: string } }>(admin, 'post', '/learning-paths', {
      title: qaPathTitle,
      practiceScenarioId: scenario.data.id,
      courses: [completedCourse, waivedCourse].map((courseId) => ({ courseId, required: true }))
    });
    const [{ now }] = await sql<{ now: string }[]>`select now()::text as now`;
    const systemTime = new Date(now);
    const dueDate = (days: number) => new Date(systemTime.getTime() + days * 86_400_000).toISOString();
    await apiCall(admin, 'post', `/learning-paths/${path.data.id}/assign`, {
      employeeIds: [learner.employeeId, outsider.employeeId],
      dueDate: dueDate(5)
    });
    await apiCall(admin, 'post', `/learning-paths/${qaPath.data.id}/assign`, {
      employeeIds: [learner.employeeId],
      dueDate: dueDate(40)
    });

    await sql.begin(async (transaction) => {
      const completions = await transaction`
        insert into course_completion_record (course_id, group_member_id, profile_id, completed_at, valid_until)
        select c.id, gm.id, m.profile_id, now() - interval '2 months',
          case when c.id = ${expiredCourse} then now() - interval '1 day' end
        from course c join groupmember gm on gm.group_id = c.group_id
        join organizationmember m on m.profile_id = gm.profile_id
        join employee e on e.member_id = m.id
        where e.id = ${learner.employeeId} and m.organization_id = ${admin.organizationId}
          and c.id in (${completedCourse}, ${expiredCourse})
        returning id
      `;
      expect(completions).toHaveLength(2);
      await transaction`
        update course_enrollment set status = 'WAIVED', waiver_expires_at = now() + interval '30 days'
        where employee_id = ${learner.employeeId} and course_id = ${waivedCourse}
      `;
      await transaction`
        update course_enrollment set due_date = now() - interval '2 days'
        where employee_id = ${learner.employeeId} and course_id = ${expiredCourse}
      `;
      await transaction`
        insert into lesson_completion (lesson_id, profile_id, is_complete)
        select l.id, m.profile_id, true from lesson l
        join employee e on e.id = ${learner.employeeId}
        join organizationmember m on m.id = e.member_id
        where l.course_id = ${ongoingCourse}
      `;
      await transaction`update course set is_published = false where id = ${unavailableCourse}`;
      const transcript = [{ speaker: 'agent', text: 'I can help check your order.', at: systemTime.toISOString() }];
      await transaction`
        insert into practice_call (organization_id, scenario_id, profile_id, status, transcript, score, passed, ended_at)
        select e.organization_id, ${scenario.data.id}, m.profile_id, 'ENDED', ${transaction.json(transcript)}, 95, true, now()
        from employee e join organizationmember m on m.id = e.member_id
        where e.id = ${learner.employeeId} and e.organization_id = ${admin.organizationId}
      `;
    });
    await apiCall(admin, 'put', `/learning-paths/${qaPath.data.id}/lifecycle`, { archived: true });

    await page.setViewportSize(viewport);
    for (const viewer of [page, staff, manager]) await viewer.clock.setFixedTime(systemTime);
    await signIn(page, learnerCode, '/lms/mylearning');
    await signIn(staff, staffCode, '/lms/employees');
    const [teamActions] = await Promise.all([
      manager.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === '/proxy/learning-paths/team-actions' &&
          response.request().method() === 'GET',
        { timeout: 30_000 }
      ),
      signIn(manager, managerCode, '/lms/skills/team')
    ]);
    expect(teamActions.status()).toBe(200);
    expect(teamActions.headers()['cache-control']).toContain('private, no-store');
    expect(await teamActions.json()).toEqual({
      success: true,
      data: {
        summary: { assigned: 2, overdue: 0, renewing: 1, dueSoon: 0, pathCount: 2, attentionPaths: 1 },
        actions: [
          { id: path.data.id, title: pathTitle, archivedAt: null, assigned: 1, overdue: 0, renewing: 1, dueSoon: 0 }
        ]
      }
    });
    await expect(
      manager.getByTestId('team-learning-paths').getByRole('heading', { name: pathTitle, exact: true })
    ).toBeVisible();
    expect((await page.request.get('/proxy/learning-paths/team-actions', { headers })).status()).toBe(403);

    const detailUrl = (pathId: string, employeeId: string) => `/learning-paths/${pathId}/progress/${employeeId}/courses`;
    const pathId = path.data.id;
    const endpoint = detailUrl(pathId, learner.employeeId);
    const expected = ['completed', 'waived', 'expired', 'in_progress', 'not_started', 'unavailable'];
    const expectedDetails = expected.map((state, index) => ({
      position: index + 1,
      title: state === 'unavailable' ? null : titles[index],
      state
    }));
    for (const viewer of [staff, manager]) {
      const response = await viewer.request.get(`/proxy${endpoint}`, { headers });
      expect(response.status()).toBe(200);
      expect(response.headers()['cache-control']).toContain('private, no-store');
      expect(await response.json()).toEqual({ success: true, data: expectedDetails });
    }
    const denied = await manager.request.get(`/proxy${detailUrl(pathId, outsider.employeeId)}?team=1`, { headers });
    const missing = await manager.request.get(`/proxy${detailUrl(pathId, randomUUID())}?team=1`, { headers });
    expect(denied.status()).toBe(404);
    expect(missing.status()).toBe(404);
    expect(await denied.json()).toEqual(await missing.json());
    expect((await staff.request.get(`/proxy${endpoint}?team=1`, { headers })).status()).toBe(404);
    expect((await manager.request.get(`/proxy${detailUrl(pathId, outsider.employeeId)}`, { headers })).status()).toBe(404);
    expect((await page.request.get(`/proxy${endpoint}`, { headers })).status()).toBe(403);
    expect((await staff.request.get(`/proxy${detailUrl(pathId, 'invalid')}`, { headers })).status()).toBe(400);
    const outsiderDetails = await apiCall<{ data: { state: string }[] }>(
      { api: staff.request, organizationId: admin.organizationId },
      'get',
      detailUrl(pathId, outsider.employeeId)
    );
    expect(outsiderDetails.data.map(({ state }) => state)).toEqual([
      'not_started', 'not_started', 'not_started', 'not_started', 'not_started', 'unavailable'
    ]);

    const learnerPaths = await apiCall<{ data: { id: string; requiredSatisfied: number; requiredExpired: number; courses: { required: boolean; state: string }[] }[] }>(
      { api: page.request, organizationId: admin.organizationId },
      'get',
      '/learning-paths/mine'
    );
    const learnerPath = learnerPaths.data.find(({ id }) => id === pathId)!;
    expect(learnerPath.requiredSatisfied).toBe(2);
    expect(learnerPath.requiredExpired).toBe(1);
    expect(learnerPath.courses.filter(({ required }) => required).map(({ state }) => state)).toEqual(expected);
    await expect(page.getByTestId('assigned-learning-path').filter({ hasText: pathTitle })).toHaveAttribute('data-state', 'renewing');

    await staff.getByTestId('employee-tab-learning-paths').click();
    const report = staff.getByTestId('learning-path-report');
    let detailRequests = 0;
    staff.on('request', (request) => {
      if (new URL(request.url()).pathname.endsWith(endpoint)) detailRequests++;
    });
    await report.getByTestId('learning-path-report-select').selectOption(pathId);
    await report.getByTestId('learning-path-load-report').click();
    const row = report.getByTestId('learning-path-report-row').filter({ hasText: learnerCode });
    await expect(row).toHaveAttribute('data-state', 'renewing');
    await expect(row.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2');
    const toggle = row.getByTestId('learning-path-course-details-toggle');
    await expect(toggle).toHaveAccessibleName(new RegExp(learnerName));
    expect(detailRequests).toBe(0);
    await toggle.focus();
    await toggle.press('Enter');
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const details = row.getByTestId('learning-path-course-details');
    const items = details.getByTestId('learning-path-course-detail-item');
    await expect(items).toHaveCount(6);
    expect(detailRequests).toBe(1);
    for (const [index, state] of expected.entries()) {
      await expect(items.nth(index)).toHaveAttribute('data-state', state);
      if (state !== 'unavailable') await expect(items.nth(index)).toContainText(titles[index]);
    }
    await expect(details).not.toContainText(titles[5]);
    await expect(details).not.toContainText(titles[6]);
    await expect(details).not.toContainText(/Hạn hoàn thành|Due date/i);
    expect(await details.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
    expect(await staff.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);

    await report.getByTestId('learning-path-metric-renewing').click();
    await expect(row.getByTestId('learning-path-course-details-toggle')).toHaveAttribute('aria-expanded', 'false');
    await report.getByTestId('learning-path-report-select').selectOption(qaPath.data.id);
    await report.getByTestId('learning-path-load-report').click();
    await expect(row).toHaveAttribute('data-state', 'completed');
    await expect(row.getByTestId('learning-path-report-readiness')).toHaveAttribute('data-readiness', 'pending');
    await expect(row.getByTestId('learning-path-course-details-toggle')).toHaveAttribute('aria-expanded', 'false');
    await row.getByTestId('learning-path-course-details-toggle').click();
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toHaveAttribute('data-state', 'completed');
    await expect(items.nth(1)).toHaveAttribute('data-state', 'waived');
    await expect(details).not.toContainText(/Hạn hoàn thành|Due date|Ready for supervised work|Sẵn sàng làm việc/i);
    await expect(page.getByTestId('assigned-learning-path').filter({ hasText: qaPathTitle }).getByTestId('learning-path-readiness')).toHaveAttribute('data-readiness', 'pending');

    const teamReport = manager.getByTestId('team-learning-paths');
    await teamReport.getByTestId('learning-path-report-select').selectOption(pathId);
    await teamReport.getByTestId('learning-path-load-report').click();
    const directRow = teamReport.getByTestId('learning-path-report-row').filter({ hasText: learnerCode });
    await expect(directRow).toHaveAttribute('data-state', 'renewing');
    await expect(teamReport.getByTestId('learning-path-report-row')).toHaveCount(1);
    await directRow.getByTestId('learning-path-course-details-toggle').click();
    const directDetails = directRow.getByTestId('learning-path-course-details');
    await expect(directDetails.getByTestId('learning-path-course-detail-item')).toHaveCount(6);
    expect(await directDetails.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
    await teamReport.getByTestId('learning-path-report-select').selectOption(qaPath.data.id);
    await expect(directDetails).toBeHidden();
  } finally {
    await Promise.all([sql.end(), admin.api.dispose(), staff.close(), manager.close()]);
  }
});
