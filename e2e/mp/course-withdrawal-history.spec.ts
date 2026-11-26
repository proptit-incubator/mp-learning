import { randomUUID } from 'node:crypto';
import { expect, request, test } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, database, signInAdmin } from '../helpers/mp';

type Enrollment = { id: string; employeeId: string; kind: string; status: string };

test('L&D can consult read-only course withdrawal history after reassigning the same learner', async ({ page }, info) => {
  test.setTimeout(150_000);
  const suffix = randomUUID().slice(0, 8);
  const admin = await signInAdmin();
  const authorApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
  const learnerApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
  const sql = database();

  try {
    const authorCode = `HIST-LND-${suffix}`;
    const learnerCode = `HIST-EMP-${suffix}`;
    const learnerName = `Nhân viên kiểm thử ${suffix}`;
    const courseTitle = `Quy trình chăm sóc khách hàng ${suffix}`;
    const password = `${randomUUID()}Aa1!`;
    const author = await createEmployee(admin, {
      code: authorCode,
      name: `Điều phối viên đào tạo ${suffix}`,
      email: `withdrawal-lnd-${suffix}@e2e.test`,
      roles: ['LND']
    });
    const learner = await createEmployee(admin, {
      code: learnerCode,
      name: learnerName,
      email: `withdrawal-learner-${suffix}@e2e.test`
    });
    await apiCall(admin, 'post', '/employees/activation', { token: author.token, password });
    await apiCall(admin, 'post', '/employees/activation', { token: learner.token, password });
    expect((await authorApi.post('/api/auth/sign-in/email', { data: { email: authorCode, password } })).ok()).toBe(true);
    expect((await learnerApi.post('/api/auth/sign-in/email', { data: { email: learnerCode, password } })).ok()).toBe(true);

    const lnd = { api: authorApi, organizationId: admin.organizationId };
    const headers = { 'cio-org-id': lnd.organizationId };
    await apiCall(lnd, 'put', '/account/profile', { locale: 'vi' });
    const courseId = await createCourse(lnd, courseTitle);
    const enrollmentPath = `/course/${courseId}/members/enrollments`;
    const historyPath = `${enrollmentPath}/withdrawal-history`;
    const assignment = { employeeIds: [learner.employeeId], message: '', sendEmail: false };

    expect((await apiCall(lnd, 'post', enrollmentPath, assignment)).data).toEqual({ assigned: 1, existing: 0 });
    const { data: initialEnrollments } = await apiCall<{ data: Enrollment[] }>(lnd, 'get', enrollmentPath);
    expect(initialEnrollments).toEqual([
      expect.objectContaining({ employeeId: learner.employeeId, kind: 'ASSIGNED', status: 'ACTIVE' })
    ]);
    const [originalEnrollment] = initialEnrollments;
    expect((await apiCall(lnd, 'get', historyPath)).data).toEqual({ items: [], hasMore: false });

    await page.context().addCookies((await authorApi.storageState()).cookies);
    await page.context().addCookies([{ name: 'classroomio_locale', value: 'vi', url: BASE_URL }]);
    await page.addInitScript(() => localStorage.setItem('classroomio_locale', 'vi'));
    await page.setViewportSize({ width: 1440, height: 900 });

    const rosterParams = new URLSearchParams({ search: learnerName, roleId: '3', sortBy: 'name', sortOrder: 'desc' });
    const rosterPath = `/courses/${courseId}/people?${rosterParams}`;
    const historyRequests: string[] = [];
    const enrollmentMutations: string[] = [];
    page.on('request', (req) => {
      const pathname = new URL(req.url()).pathname;
      if (pathname === `/proxy${historyPath}`) historyRequests.push(req.method());
      if (pathname.startsWith(`/proxy${enrollmentPath}`) && req.method() !== 'GET') {
        enrollmentMutations.push(`${req.method()} ${pathname}`);
      }
    });

    await page.goto(rosterPath);
    const open = page.getByTestId('withdrawal-history-open');
    const panel = page.getByTestId('withdrawal-history-panel');
    const search = page.getByPlaceholder('Tìm thành viên');
    const learnerRow = page.getByRole('row').filter({ has: page.getByText(learnerName, { exact: true }) });

    async function expectRosterFilters() {
      await expect(page).toHaveURL(new URL(rosterPath, BASE_URL).href);
      await expect(search).toHaveValue(learnerName);
      await expect(page.getByRole('columnheader', { name: 'Tên', exact: true })).toHaveAttribute('aria-sort', 'descending');
      await expect(open).toHaveAccessibleName('Lịch sử thu hồi');
      await expect(panel).toHaveCount(0);
    }

    await expect(open).toBeVisible();
    await expect(learnerRow).toBeVisible();
    await expect(learnerRow.getByText('Được giao', { exact: true })).toBeVisible();
    await expectRosterFilters();
    expect(historyRequests).toEqual([]);

    await learnerRow.getByRole('button', { name: 'Cách tham gia' }).click();
    await page.getByRole('menuitem', { name: 'Thu hồi', exact: true }).click();
    const confirmation = page.getByRole('dialog', { name: 'Thu hồi', exact: true });
    await expect(confirmation).toContainText(learnerName);
    const revokePath = `/proxy${enrollmentPath}/${originalEnrollment.id}`;
    const [revoked] = await Promise.all([
      page.waitForResponse((response) => new URL(response.url()).pathname === revokePath && response.request().method() === 'DELETE'),
      confirmation.getByRole('button', { name: 'Thu hồi', exact: true }).click()
    ]);
    expect(revoked.ok(), await revoked.text()).toBe(true);
    expect(await revoked.json()).toEqual({ success: true, data: { revoked: true } });
    await expect(confirmation).toHaveCount(0);
    await expect(learnerRow).toHaveCount(0);
    expect((await apiCall(lnd, 'get', enrollmentPath)).data).toEqual([]);
    expect(historyRequests).toEqual([]);

    const [stored] = await sql<{ status: string; revoked_at: Date }[]>`
      select status, revoked_at from course_enrollment
      where id = ${originalEnrollment.id} and course_id = ${courseId} and employee_id = ${learner.employeeId}
    `;
    expect(stored.status).toBe('REVOKED');
    expect(stored.revoked_at).toBeTruthy();
    const revokedAt = new Date(stored.revoked_at).toISOString();
    const expectedHistory = {
      success: true,
      data: { items: [{ id: originalEnrollment.id, name: learnerName, kind: 'ASSIGNED', revokedAt }], hasMore: false }
    };

    async function openHistory() {
      const [response] = await Promise.all([
        page.waitForResponse((candidate) => new URL(candidate.url()).pathname === `/proxy${historyPath}` && candidate.request().method() === 'GET'),
        open.click()
      ]);
      expect(response.status()).toBe(200);
      expect(response.headers()['cache-control']).toContain('no-store');
      expect(new URL(response.url()).searchParams.get('page')).toBe('1');
      expect(await response.json()).toEqual(expectedHistory);
      await expect(panel).toBeVisible();
      await expect(page.getByRole('region', { name: 'Lịch sử thu hồi', exact: true })).toBeVisible();
      const heading = panel.getByRole('heading', { name: 'Lịch sử thu hồi', exact: true });
      await expect(heading).toBeFocused();
      await expect(panel).toContainText(courseTitle);
      await expect(panel).toContainText('Lịch sử này chỉ để tra cứu');
      await expect(search).toHaveCount(0);
      const row = panel.getByTestId('withdrawal-history-row');
      await expect(row).toHaveCount(1);
      await expect(row.getByText(learnerName, { exact: true })).toBeVisible();
      await expect(row.getByText('Được giao', { exact: true })).toBeVisible();
      const time = row.locator('time');
      const formattedTime = new Intl.DateTimeFormat('vi', {
        timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'medium'
      }).format(new Date(revokedAt));
      await expect(time).toHaveAttribute('datetime', revokedAt);
      await expect(time).toHaveText(formattedTime);
      await expect(panel.getByRole('button')).toHaveCount(1);
      await expect(panel.getByTestId('withdrawal-history-close')).toHaveAccessibleName('Về danh sách');
      await expect(panel.getByRole('link')).toHaveCount(0);
      await expect(panel.locator('input, select, textarea, [contenteditable="true"], [role="menuitem"]')).toHaveCount(0);
    }

    async function closeHistory() {
      await panel.getByTestId('withdrawal-history-close').click();
      await expectRosterFilters();
      await expect(open).toBeFocused();
    }

    await openHistory();
    await closeHistory();
    await expect(learnerRow).toHaveCount(0);
    expect(historyRequests).toEqual(['GET']);

    expect((await apiCall(lnd, 'post', enrollmentPath, assignment)).data).toEqual({ assigned: 1, existing: 0 });
    const { data: reassigned } = await apiCall<{ data: Enrollment[] }>(lnd, 'get', enrollmentPath);
    expect(reassigned).toEqual([
      expect.objectContaining({ employeeId: learner.employeeId, kind: 'ASSIGNED', status: 'ACTIVE' })
    ]);
    expect(reassigned[0].id).not.toBe(originalEnrollment.id);

    await page.reload();
    await expect(open).toBeVisible();
    await expect(learnerRow.getByText('Được giao', { exact: true })).toBeVisible();
    await expectRosterFilters();
    expect(historyRequests).toEqual(['GET']);

    await page.setViewportSize({ width: 390, height: 844 });
    await openHistory();
    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(viewport);
      await panel.scrollIntoViewIfNeeded();
      await expect(panel.getByTestId('withdrawal-history-row')).toBeVisible();
      expect(await panel.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width + 1);
      if (process.env.MP_UX_SCREENSHOTS) {
        const screenshot = `withdrawal-history-vi-${viewport.width}x${viewport.height}.png`;
        const path = info.outputPath(screenshot);
        await page.screenshot({ path, scale: 'css' });
        await info.attach(screenshot, { path, contentType: 'image/png' });
      }
    }
    await closeHistory();
    await expect(learnerRow.getByText('Được giao', { exact: true })).toBeVisible();
    expect(historyRequests).toEqual(['GET', 'GET']);
    expect(enrollmentMutations).toEqual([`DELETE ${revokePath}`]);
    expect((await apiCall(lnd, 'get', historyPath)).data).toEqual(expectedHistory.data);
    expect((await apiCall(lnd, 'get', enrollmentPath)).data).toEqual(reassigned);

    const denied = await learnerApi.get(`/proxy${historyPath}`, { headers });
    expect(denied.status()).toBe(403);
    expect(await denied.json()).toMatchObject({ success: false });
    expect(await denied.json()).not.toHaveProperty('data');

    const [foreignOrg] = await sql<{ id: string }[]>`
      insert into organization (name) values (${`Ngoài phạm vi ${suffix}`}) returning id
    `;
    const [foreignGroup] = await sql<{ id: string }[]>`
      insert into "group" (name, organization_id) values (${courseTitle}, ${foreignOrg.id}) returning id
    `;
    const [foreignCourse] = await sql<{ id: string }[]>`
      insert into course (title, description, group_id, is_published, status, is_template, public_for_all)
      values (${courseTitle}, 'Khóa kiểm thử', ${foreignGroup.id}, true, 'ACTIVE', false, false) returning id
    `;
    const foreign = await authorApi.get(`/proxy/course/${foreignCourse.id}/members/enrollments/withdrawal-history`, { headers });
    expect(foreign.status()).toBe(403);
    expect(await foreign.json()).not.toHaveProperty('data');

    for (const organizationId of [foreignOrg.id, randomUUID()]) {
      const wrongOrg = await authorApi.get(`/proxy${historyPath}`, { headers: { 'cio-org-id': organizationId } });
      expect(wrongOrg.status()).toBe(404);
      const body = await wrongOrg.json();
      expect(body).toMatchObject({ success: false, code: 'ORGANIZATION_NOT_FOUND' });
      expect(body).not.toHaveProperty('data');
    }
  } finally {
    await sql.end();
    await learnerApi.dispose();
    await authorApi.dispose();
    await admin.api.dispose();
  }
});
