import { randomUUID } from 'node:crypto';
import { expect, request, test, type Route } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, database, signInAdmin } from '../helpers/mp';

test('L&D previews the impact of unpublishing a course before explicitly saving', async ({ page }, info) => {
  test.setTimeout(180_000);
  const admin = await signInAdmin();
  const authorApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
  const learnerApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
  const sql = database();
  const suffix = randomUUID().slice(0, 8);

  try {
    const password = randomUUID() + 'Aa1!';
    const authorCode = `LND-${suffix}`;
    const learnerCode = `LEARN-${suffix}`;
    const author = await createEmployee(admin, {
      code: authorCode,
      name: 'Điều phối viên đào tạo kiểm thử',
      email: `lnd-impact-${suffix}@e2e.test`,
      roles: ['LND']
    });
    const learner = await createEmployee(admin, {
      code: learnerCode,
      name: 'Nhân viên kiểm thử',
      email: `learner-impact-${suffix}@e2e.test`
    });
    await apiCall(admin, 'post', '/employees/activation', { token: author.token, password });
    await apiCall(admin, 'post', '/employees/activation', { token: learner.token, password });
    expect((await authorApi.post('/api/auth/sign-in/email', { data: { email: authorCode, password } })).ok()).toBe(true);
    expect((await learnerApi.post('/api/auth/sign-in/email', { data: { email: learnerCode, password } })).ok()).toBe(true);

    const lnd = { api: authorApi, organizationId: admin.organizationId };
    await apiCall(lnd, 'put', '/account/profile', { locale: 'vi' });
    const courseId = await createCourse(lnd, `Quy trình phục vụ khách hàng ${suffix}`);
    const coursePath = `/course/${courseId}`;
    const impactPath = `${coursePath}/unpublish-impact`;
    const headers = { 'cio-org-id': lnd.organizationId };
    expect((await apiCall(lnd, 'get', impactPath)).data).toEqual({ activeLearners: 0, requiredPaths: 0 });

    const requiredPath = await apiCall<{ data: { id: string } }>(lnd, 'post', '/learning-paths', {
      title: `Lộ trình bắt buộc ${suffix}`,
      courses: [{ courseId, required: true }]
    });
    await apiCall(lnd, 'post', `/learning-paths/${requiredPath.data.id}/assign`, { employeeIds: [learner.employeeId] });
    const otherCourseId = await createCourse(lnd, `Khóa học bổ sung ${suffix}`);
    await apiCall(lnd, 'post', '/learning-paths', {
      title: `Lộ trình có khóa tự chọn ${suffix}`,
      courses: [{ courseId: otherCourseId, required: true }, { courseId, required: false }]
    });
    const archivedPath = await apiCall<{ data: { id: string } }>(lnd, 'post', '/learning-paths', {
      title: `Lộ trình đã lưu trữ ${suffix}`,
      courses: [{ courseId, required: true }]
    });
    await apiCall(lnd, 'put', `/learning-paths/${archivedPath.data.id}/lifecycle`, { archived: true });

    const response = await authorApi.get(`/proxy${impactPath}`, { headers });
    expect(response.status()).toBe(200);
    expect(response.headers()['cache-control']).toContain('no-store');
    expect(await response.json()).toEqual({ success: true, data: { activeLearners: 1, requiredPaths: 1 } });
    const denied = await learnerApi.get(`/proxy${impactPath}`, { headers });
    expect(denied.status()).toBe(403);
    expect(await denied.json()).not.toHaveProperty('data');
    const wrongOrg = await authorApi.get(`/proxy${impactPath}`, { headers: { 'cio-org-id': randomUUID() } });
    expect(wrongOrg.status()).toBe(404);
    const wrongOrgBody = await wrongOrg.json();
    expect(wrongOrgBody).toMatchObject({ success: false, code: 'ORGANIZATION_NOT_FOUND' });
    expect(wrongOrgBody).not.toHaveProperty('data');

    async function readStoredState() {
      const [state] = await sql`select c.is_published, (
        select count(*)::int from course_enrollment ce where ce.course_id = c.id and ce.employee_id = ${learner.employeeId}
          and ce.status = 'ACTIVE'
      ) as enrollments from course c where c.id = ${courseId}`;
      return state;
    }

    expect(await readStoredState()).toEqual({ is_published: true, enrollments: 1 });
    await page.context().addCookies((await authorApi.storageState()).cookies);
    await page.context().addCookies([{ name: 'classroomio_locale', value: 'vi', url: BASE_URL }]);
    await page.addInitScript(() => localStorage.setItem('classroomio_locale', 'vi'));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/courses/${courseId}/settings#publish`);
    const publish = page.locator('#is-published');
    const preview = page.getByRole('region', { name: 'Ảnh hưởng khi gỡ xuất bản' });
    const checklist = page.getByRole('region', { name: 'Danh sách kiểm tra trước khi xuất bản' });
    const save = page.getByTestId('page-settings-save');
    await expect(publish).toBeChecked();
    await expect(checklist).toBeVisible();
    await expect(preview).toHaveCount(0);

    const impactRoute = new URL(`/proxy${impactPath}`, BASE_URL).href;
    const failImpactRequest = async (route: Route) => {
      await route.fulfill({ status: 503, json: { success: false, error: 'Unavailable' } });
    };
    await page.route(impactRoute, failImpactRequest);
    await publish.focus();
    await publish.press('Space');
    await expect(publish).not.toBeChecked();
    await expect(preview).toBeVisible();
    await expect(checklist).toHaveCount(0);
    await expect(preview.getByRole('alert')).toContainText('Số liệu chưa xác định');
    await expect(preview.getByRole('definition')).toHaveCount(0);
    await expect(save).toBeEnabled();
    await page.unroute(impactRoute, failImpactRequest);
    await preview.getByRole('button', { name: 'Thử lại' }).click();
    await expect(preview.getByRole('definition')).toHaveText(['1', '1']);
    await expect(preview).toContainText('Khóa học vẫn đang được xuất bản.');
    await expect(preview).toContainText('Gỡ xuất bản không xóa kết quả đào tạo đã ghi nhận.');
    await expect(preview.getByRole('link')).toHaveAttribute('target', '_blank');
    expect(await readStoredState()).toEqual({ is_published: true, enrollments: 1 });

    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(viewport);
      await preview.scrollIntoViewIfNeeded();
      expect(await preview.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width + 1);
      await info.attach(`unpublish-impact-vi-${viewport.width}`, {
        body: await page.screenshot(),
        contentType: 'image/png'
      });
    }

    await publish.focus();
    await publish.press('Space');
    await expect(publish).toBeChecked();
    await expect(preview).toHaveCount(0);
    expect(await readStoredState()).toEqual({ is_published: true, enrollments: 1 });

    await publish.click();
    await expect(preview.getByRole('definition')).toHaveText(['1', '1']);
    await page.getByTestId('page-settings-discard').click();
    await expect(publish).toBeChecked();
    await expect(preview).toHaveCount(0);
    expect(await readStoredState()).toEqual({ is_published: true, enrollments: 1 });

    await publish.click();
    await expect(preview.getByRole('definition')).toHaveText(['1', '1']);
    expect(await readStoredState()).toEqual({ is_published: true, enrollments: 1 });
    await save.click();
    await expect.poll(readStoredState).toEqual({ is_published: false, enrollments: 1 });
    await expect(preview).toHaveCount(0);
    await expect(checklist).toBeVisible();
    expect((await authorApi.get(`/proxy${impactPath}`, { headers })).status()).toBe(404);

    await publish.click();
    await expect(checklist).toContainText('Khóa học sẽ được xuất bản khi bạn lưu.');
    await expect(preview).toHaveCount(0);
    await page.getByTestId('page-settings-discard').click();
    expect(await readStoredState()).toEqual({ is_published: false, enrollments: 1 });
  } finally {
    await sql.end();
    await learnerApi.dispose();
    await authorApi.dispose();
    await admin.api.dispose();
  }
});
