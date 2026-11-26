import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, signInAdmin } from '../helpers/mp';

test.use({ timezoneId: 'America/Los_Angeles' });

test('learner Home opens only overdue assigned courses and can return to all assignments', async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  const run = randomUUID().slice(0, 8).toUpperCase();
  const code = `OVERDUE-${run}`;
  const password = 'E2e-overdue-password-1';
  const admin = await signInAdmin();
  const overdueTitle = `An toàn ca làm ${run}`;
  const futureTitle = `Đào tạo sắp tới ${run}`;
  const undatedTitle = `Đào tạo không đặt hạn ${run}`;
  const selfTitle = `Tự học nghiệp vụ ${run}`;
  const waivedTitle = `Đào tạo được miễn ${run}`;
  const pastDate = new Date(Date.now() - 3 * 86_400_000);
  pastDate.setUTCHours(17, 30, 0, 0);
  const overdueDeadline = pastDate.toISOString();
  const futureDeadline = new Date(Date.now() + 5 * 86_400_000).toISOString();

  try {
    const employee = await createEmployee(admin, {
      code,
      name: 'Nhân viên ca sáng',
      email: `overdue-${run.toLowerCase()}@e2e.test`
    });
    const overdueId = await createCourse(admin, overdueTitle);
    const futureId = await createCourse(admin, futureTitle);
    const undatedId = await createCourse(admin, undatedTitle);
    const selfId = await createCourse(admin, selfTitle);
    const waivedId = await createCourse(admin, waivedTitle);
    await apiCall(admin, 'put', `/course/${selfId}`, { metadata: { allowSelfEnrollment: true } });

    for (const [courseIds, dueDate] of [
      [[overdueId, waivedId], overdueDeadline],
      [[futureId], futureDeadline],
      [[undatedId], null]
    ] as const) {
      await apiCall(admin, 'post', '/employees/assignments', {
        courseIds,
        employeeIds: [employee.employeeId],
        dueDate,
        message: '',
        sendEmail: false
      });
    }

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
    await apiCall(learner, 'post', `/course/${selfId}/enroll`, {});

    const getEnrollments = async () => {
      const response = await apiCall<{
        data: { id: string; enrollment: { enrollmentId: string; state: string; dueDate: string | null; kind: string } }[];
      }>(learner, 'get', '/organization/courses/enrolled');
      return response.data;
    };
    const enrollments = await getEnrollments();
    const waivedEnrollment = enrollments.find((course) => course.id === waivedId)?.enrollment;
    expect(waivedEnrollment).toBeDefined();
    await apiCall(admin, 'post', `/course/${waivedId}/members/enrollments/${waivedEnrollment!.enrollmentId}/waive`, {
      reason: 'Synthetic exemption'
    });
    const seeded = await getEnrollments();
    expect(seeded.map((course) => course.id).sort()).toEqual([overdueId, futureId, undatedId, selfId, waivedId].sort());
    expect(seeded.find((course) => course.id === overdueId)?.enrollment).toMatchObject({
      kind: 'ASSIGNED',
      state: 'overdue',
      dueDate: overdueDeadline
    });
    expect(seeded.find((course) => course.id === selfId)?.enrollment.kind).toBe('SELF');
    expect(seeded.find((course) => course.id === waivedId)?.enrollment.state).toBe('waived');

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/lms');
    const notice = page.getByTestId('learning-home-overdue');
    await expect(notice).toHaveText('1 khóa học bắt buộc đã quá hạn');
    await expect(notice).toHaveAttribute('href', '/lms/mylearning?tab=todo&status=overdue');
    await notice.click();
    await expect(page).toHaveURL(/\/lms\/mylearning\?tab=todo&status=overdue$/);

    const panel = page.getByRole('tabpanel');
    const cards = panel.locator('a[href^="/courses/"][href$="/lessons?next=true"]');
    const clear = panel.getByTestId('my-learning-clear-overdue');
    const filter = panel.getByTestId('my-learning-filter-overdue');
    const search = panel.getByRole('textbox');
    const courseCard = (id: string) => panel.locator(`a[href="/courses/${id}/lessons?next=true"]`);

    await expect(panel.getByRole('status')).toHaveText('Đang xem: Quá hạn (1)');
    await expect(cards).toHaveCount(1);
    await expect(courseCard(overdueId)).toContainText(overdueTitle);
    await expect(courseCard(overdueId)).toContainText('Quá hạn:');
    const vietnamDeadline = await page.evaluate(
      (value) =>
        new Intl.DateTimeFormat('vi', {
          dateStyle: 'medium',
          timeStyle: 'short',
          hourCycle: 'h23',
          timeZone: 'Asia/Ho_Chi_Minh'
        }).format(new Date(value)),
      overdueDeadline
    );
    await expect(courseCard(overdueId).locator('time')).toHaveAttribute('datetime', overdueDeadline);
    await expect(courseCard(overdueId).locator('time')).toHaveText(`${vietnamDeadline} (giờ VN)`);
    await expect(filter).toHaveCount(0);
    await expect(clear).toHaveText('Xem tất cả khóa được giao');
    await expect(panel.getByRole('button', { name: 'Ngày tạo', exact: true })).toBeVisible();

    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 }
    ]) {
      await page.setViewportSize(viewport);
      await expect(clear).toBeVisible();
      expect((await clear.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await panel.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
      if (process.env.MP_UX_SCREENSHOTS === '1') {
        await page.screenshot({
          path: testInfo.outputPath(`overdue-assignments-vi-${viewport.width}x${viewport.height}.png`),
          fullPage: false,
          animations: 'disabled',
          scale: 'css'
        });
      }
    }

    await search.fill('dao tao sap toi');
    await expect(cards).toHaveCount(0);
    await expect(clear).toBeVisible();
    await search.fill('an toan');
    await expect(cards).toHaveCount(1);
    await search.fill('');
    await clear.click();
    await expect(page).toHaveURL(/\/lms\/mylearning\?tab=todo$/);
    await expect(cards).toHaveCount(3);
    await expect(cards.first()).toContainText(overdueTitle);
    await expect(cards.nth(1)).toContainText(futureTitle);
    await expect(cards.nth(2)).toContainText(undatedTitle);
    await expect(courseCard(futureId)).not.toContainText('Quá hạn');
    await expect(courseCard(undatedId).locator('time')).toHaveCount(0);
    await expect(clear).toHaveCount(0);
    await expect(filter).toBeVisible();
    await page.goBack();
    await expect(cards).toHaveCount(1);
    await expect(clear).toBeVisible();
    await page.goForward();
    await expect(cards).toHaveCount(3);

    await page.goto('/lms/mylearning?tab=todo&status=overdue&source=qa');
    await expect(cards).toHaveCount(1);
    await page.getByRole('tab', { name: /^Tự học/ }).click();
    await expect(page).toHaveURL(/\/lms\/mylearning\?tab=self&source=qa$/);
    await expect(cards).toHaveCount(1);
    await expect(courseCard(selfId)).toContainText(selfTitle);
    await expect(courseCard(selfId).locator('time')).toHaveCount(0);
    await expect(filter).toHaveCount(0);
    await expect(clear).toHaveCount(0);

    await page.goto('/lms/mylearning?tab=completed&status=overdue');
    await expect(cards).toHaveCount(1);
    await expect(courseCard(waivedId)).toContainText(waivedTitle);
    await expect(courseCard(waivedId)).not.toContainText('Quá hạn');
    await expect(filter).toHaveCount(0);
    await expect(clear).toHaveCount(0);
    await page.getByRole('tab', { name: /^Cần hoàn thành/ }).click();
    await expect(page).toHaveURL(/\/lms\/mylearning\?tab=todo$/);
    await expect(cards).toHaveCount(3);
    await filter.click();
    await expect(cards).toHaveCount(1);

    await courseCard(overdueId).click();
    await expect(page).toHaveURL(new RegExp(`/courses/${overdueId}/lessons/[^/?]+$`));
    await page.getByTestId('lesson-mark-complete').click();
    await expect(page.getByTestId('lesson-mark-complete')).toHaveCount(0);
    await expect.poll(async () => (await getEnrollments()).find((course) => course.id === overdueId)?.enrollment.state)
      .toBe('completed');

    await page.goto('/lms/mylearning?tab=todo&status=overdue');
    await expect(panel.getByRole('status')).toHaveText('Không có khóa học được giao nào quá hạn');
    await expect(cards).toHaveCount(0);
    await expect(panel.getByTestId('my-learning-open-library')).toHaveCount(0);
    await expect(search).toHaveCount(0);
    await expect(clear).toHaveAttribute('href', '/lms/mylearning?tab=todo');
    await clear.click();
    await expect(cards).toHaveCount(2);
    await expect(filter).toHaveCount(0);
    await expect(clear).toHaveCount(0);

    await page.getByRole('tab', { name: /^Đã hoàn thành/ }).click();
    await expect(cards).toHaveCount(2);
    await expect(courseCard(overdueId)).not.toContainText('Quá hạn');
    await expect(courseCard(waivedId)).not.toContainText('Quá hạn');
    await expect(filter).toHaveCount(0);
    await expect(clear).toHaveCount(0);
    await page.goto('/lms');
    await expect(page.getByTestId('learning-home-focus')).toBeVisible();
    await expect(notice).toHaveCount(0);
  } finally {
    await admin.api.dispose();
  }
});
