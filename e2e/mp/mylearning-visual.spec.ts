import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { apiCall, BASE_URL, createEmployee, signInAdmin } from '../helpers/mp';

test('My Courses empty VI', async ({ page }, testInfo) => {
  test.skip(process.env.MP_UX_SCREENSHOTS !== '1', 'Visual capture only');
  test.setTimeout(120_000);

  const run = randomUUID().slice(0, 8).toUpperCase();
  const code = `MYCOURSES-${run}`;
  const password = 'E2e-learner-password-1';
  const admin = await signInAdmin();

  try {
    const employee = await createEmployee(admin, {
      code,
      name: 'Nguyễn Văn Kiểm',
      email: `mycourses-${run.toLowerCase()}@e2e.test`
    });

    await page.goto('/activate?token=' + employee.token);
    await page.locator('#activation-password').fill(password);
    await page.locator('#activation-confirm').fill(password);
    await page.getByTestId('employee-activate').click();
    await expect(page.getByTestId('employee-activation-done')).toBeVisible();

    await page.goto('/login');
    await page.getByTestId('auth-login-email').fill(code);
    await page.getByTestId('auth-login-password').fill(password);
    await page.getByTestId('auth-login-submit').click();
    await expect(page).toHaveURL(/\/lms$/);
    await expect(page.getByTestId('learning-home-focus')).toBeVisible();

    const learner = { api: page.request, organizationId: admin.organizationId };
    const updated = await apiCall<{ profile: { locale: string } }>(learner, 'put', '/account/profile', { locale: 'vi' });
    expect(updated.profile.locale).toBe('vi');
    await page.context().addCookies([{ name: 'classroomio_locale', value: 'vi', url: BASE_URL }]);
    await page.evaluate(() => localStorage.setItem('classroomio_locale', 'vi'));

    for (const viewport of [
      { width: 390, height: 844 },
      { width: 1440, height: 900 }
    ]) {
      await page.setViewportSize(viewport);
      const endpoints = [
        '/proxy/organization/courses/enrolled',
        '/proxy/learning-paths/mine',
        '/proxy/organization/lesson-bookmarks'
      ];
      const pendingResponses = endpoints.map((endpoint) =>
        page.waitForResponse(
          (response) =>
            new URL(response.url()).pathname.replace(/\/$/, '') === endpoint && response.request().method() === 'GET'
        )
      );
      const [[enrolled, paths, bookmarks]] = await Promise.all([
        Promise.all(pendingResponses),
        page.goto('/lms/mylearning?tab=todo')
      ]);

      for (const response of [enrolled, paths, bookmarks]) {
        expect(response.request().headers()['cio-org-id']).toBe(admin.organizationId);
        expect(response.status()).toBe(200);
      }
      expect(await enrolled.json()).toMatchObject({ success: true, data: [] });
      expect(await paths.json()).toMatchObject({ success: true, data: [] });
      expect(await bookmarks.json()).toEqual({ success: true, data: { items: [], hasMore: false } });

      const panel = page.getByRole('tabpanel');
      const library = panel.getByTestId('my-learning-open-library');
      const tools = page.getByRole('region', { name: 'Tiện ích học tập', exact: true });
      const savedLessons = tools.getByTestId('my-learning-saved-lessons');

      await expect(page).toHaveURL(/\/lms\/mylearning\?tab=todo$/);
      await expect(page.getByTestId('app-sidebar-trigger')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Khóa học của tôi', exact: true })).toBeVisible();
      await expect(page.getByRole('tab', { name: 'Cần hoàn thành', exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('tab', { name: 'Tự học', exact: true })).toBeVisible();
      await expect(page.getByRole('tab', { name: 'Đã hoàn thành', exact: true })).toBeVisible();
      await expect(panel.getByRole('status')).toHaveText('Hiện chưa có khóa học nào được giao');
      await expect(panel.getByRole('textbox')).toHaveCount(0);
      await expect(panel.getByRole('searchbox')).toHaveCount(0);
      await expect(panel.getByRole('combobox')).toHaveCount(0);
      await expect(library).toHaveText('Mở thư viện đào tạo');
      await expect(library).toHaveAttribute('href', '/lms/explore');
      await expect(library).toBeInViewport({ ratio: 1 });
      await expect(page.getByTestId('assigned-learning-path')).toHaveCount(0);
      await expect(tools).toBeVisible();
      expect((await tools.boundingBox())!.y).toBeGreaterThanOrEqual(
        (await library.boundingBox())!.y + (await library.boundingBox())!.height
      );

      for (const [testId, href] of [
        ['my-learning-saved', '/lms/explore?saved=1'],
        ['my-learning-quick-reference', '/lms/quick-reference'],
        ['my-learning-agenda', '/lms/agenda'],
        ['my-learning-training-record', '/lms/training-record']
      ]) {
        const shortcut = tools.getByTestId(testId);
        await expect(shortcut).toBeVisible();
        await expect(shortcut).toHaveAttribute('href', href);
      }

      await expect(savedLessons).toHaveAttribute('aria-busy', 'false');
      await expect(savedLessons.getByRole('status')).toHaveText('Bạn chưa lưu bài học nào');
      await expect(savedLessons.getByRole('alert')).toHaveCount(0);
      await expect(savedLessons.getByTestId('saved-lesson-row')).toHaveCount(0);
      await page.screenshot({
        path: testInfo.outputPath(`mylearning-empty-vi-${viewport.width}x${viewport.height}.png`),
        fullPage: false,
        animations: 'disabled',
        scale: 'css'
      });
    }
  } finally {
    await admin.api.dispose();
  }
});
