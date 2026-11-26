import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, signInAdmin, type AdminSession } from '../helpers/mp';

const viewports = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 }
];
const enrolledFeed = /\/proxy\/organization\/courses\/enrolled\/?(?:\?.*)?$/;
const recommendedFeed = /\/proxy\/organization\/courses\/recommended\/?(?:\?.*)?$/;

async function expectFirstViewport(page: Page, action: Locator) {
  await expect(action).toBeVisible();
  await expect.poll(() => action.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const points = [
      [rect.left + rect.width / 2, rect.top + rect.height / 2],
      [rect.left + rect.width / 2, rect.top + 4],
      [rect.left + rect.width / 2, rect.bottom - 4]
    ];
    return {
      inViewport: rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth,
      unoccluded: points.every(([x, y]) => element.contains(document.elementFromPoint(x, y))),
      targetHeight: rect.height >= 44,
      atTop: window.scrollY === 0,
      noPageOverflow: document.documentElement.scrollWidth <= innerWidth + 1,
      noContentOverflow: Array.from(document.querySelectorAll('[data-slot="sidebar-inset"], [data-slot="page-body"]'))
        .every((container) => container.scrollWidth <= container.clientWidth + 1 && container.scrollTop === 0)
    };
  })).toEqual({
    inViewport: true,
    unoccluded: true,
    targetHeight: true,
    atTop: true,
    noPageOverflow: true,
    noContentOverflow: true
  });
  await expect(page.getByTestId('learning-home-focus').getByRole('link').first()).toBeVisible();
}

async function setLearnerLocale(page: Page, session: AdminSession, locale: 'vi' | 'en') {
  await apiCall(session, 'put', '/account/profile', { locale });
  await page.context().addCookies([{ name: 'classroomio_locale', value: locale, url: BASE_URL }]);
  await page.evaluate((value) => localStorage.setItem('classroomio_locale', value), locale);
}

async function enrollmentSnapshot(session: AdminSession) {
  const result = await apiCall<{
    data: {
      id: string;
      progressRate: number | null;
      exercisesCompleted: number | null;
      enrollment: { kind: string; state: string; dueDate: string | null } | null;
    }[];
  }>(session, 'get', '/organization/courses/enrolled');
  return result.data.map(({ id, progressRate, exercisesCompleted, enrollment }) => ({
    id,
    progressRate,
    exercisesCompleted,
    kind: enrollment?.kind,
    state: enrollment?.state,
    dueDate: enrollment?.dueDate
  })).sort((left, right) => left.id.localeCompare(right.id));
}

test('learner Home puts the real next action in the first viewport on mobile and desktop', async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  const run = randomUUID().slice(0, 8).toUpperCase();
  const code = `HOME-${run}`;
  const password = 'E2e-home-password-1';
  const admin = await signInAdmin();

  try {
    const employee = await createEmployee(admin, {
      code,
      name: 'Nhân viên ca sáng',
      email: `home-${run.toLowerCase()}@e2e.test`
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
    const learner = { api: page.request, organizationId: admin.organizationId };
    const focus = page.getByTestId('learning-home-focus');
    const browse = focus.getByTestId('learning-browse');
    const next = focus.getByTestId('learning-continue');
    const body = page.locator('[data-slot="page-body"]');
    const assignmentHint = body.getByTestId('learning-home-assignment-hint');
    const snapshot = body.getByRole('region', { name: 'Tổng quan học tập' });

    await setLearnerLocale(page, learner, 'vi');
    expect(await enrollmentSnapshot(learner)).toEqual([]);

    let releaseEnrollment!: () => void;
    const heldEnrollment = new Promise<void>((resolve) => {
      releaseEnrollment = resolve;
    });
    await page.route(enrolledFeed, async (route) => {
      await heldEnrollment;
      await route.fulfill({ status: 503, json: { success: false, error: 'Enrollment temporarily unavailable' } });
    });
    const enrollmentRequested = page.waitForRequest(enrolledFeed);
    try {
      await page.goto('/lms');
      await enrollmentRequested;
      await expect(snapshot).toBeVisible();
      await expect(focus).toHaveCount(0);
      await expect(assignmentHint).toHaveCount(0);
    } finally {
      releaseEnrollment();
    }
    const loadError = body.getByRole('alert');
    await expect(loadError).toContainText('Chưa tải được dữ liệu mới nhất');
    await expect(focus).toHaveCount(0);
    await expect(assignmentHint).toHaveCount(0);
    await page.unroute(enrolledFeed);
    const retryLoaded = page.waitForResponse(enrolledFeed);
    await loadError.getByRole('button').click();
    const retryResponse = await retryLoaded;
    expect(retryResponse.ok()).toBeTruthy();
    expect(await retryResponse.json()).toEqual({ success: true, data: [] });
    await expect(loadError).toHaveCount(0);
    await expect(assignmentHint).toBeVisible();

    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      const enrolledLoaded = page.waitForResponse(enrolledFeed);
      const recommendedLoaded = page.waitForResponse(recommendedFeed);
      await page.goto('/lms');
      const enrolledResponse = await enrolledLoaded;
      expect(enrolledResponse.ok()).toBeTruthy();
      expect(await enrolledResponse.json()).toEqual({ success: true, data: [] });
      const recommendedResponse = await recommendedLoaded;
      expect(recommendedResponse.ok()).toBeTruthy();
      const { data: recommendations } = await recommendedResponse.json();
      await expect(focus.getByRole('heading')).toHaveText('Bạn chưa được giao khóa học nào');
      await expect(browse).toHaveText('Khám phá thư viện đào tạo');
      await expect(next).toHaveCount(0);
      await expect(body.locator('a[href="/lms/explore"]')).toHaveCount(1);
      await expect(snapshot).toHaveCount(0);
      await expect(body.getByRole('heading', { name: 'Đang học', exact: true })).toHaveCount(0);
      await expect(body.getByRole('heading', { name: 'Đào tạo bắt buộc', exact: true })).toHaveCount(0);
      await expect(assignmentHint).toHaveAttribute('href', '/lms/mylearning');
      await expect(assignmentHint).toHaveText('Theo dõi khóa học được giao trong mục Khóa học của tôi.');
      await expect(body.getByTestId('library-course-card')).toHaveCount(recommendations.length);
      await expectFirstViewport(page, browse);
      await testInfo.attach(`home-empty-vi-${viewport.width}`, {
        body: await page.screenshot({ fullPage: false }),
        contentType: 'image/png'
      });
    }
    await setLearnerLocale(page, learner, 'en');
    await page.setViewportSize(viewports[0]);
    await page.goto('/lms');
    await expect(browse).toHaveText('Browse training library');
    await expect(assignmentHint).toHaveText('Find future assigned courses in My courses.');
    await expect(body.locator('a[href="/lms/explore"]')).toHaveCount(1);
    await expectFirstViewport(page, browse);
    await browse.focus();
    await expect(browse).toBeFocused();
    await browse.press('Enter');
    await expect(page).toHaveURL(/\/lms\/explore$/);
    await expect(page.getByTestId('library-filter-all')).toBeVisible();
    expect(await enrollmentSnapshot(learner)).toEqual([]);

    const title = `An toàn trước ca làm ${run}`;
    const pathTitle = `Đào tạo đầu ca ${run}`;
    const courseId = await createCourse(admin, title);
    const overdueCourseId = await createCourse(admin, `Khóa học quá hạn ${run}`);
    const { data: path } = await apiCall<{ data: { id: string } }>(admin, 'post', '/learning-paths', {
      title: pathTitle,
      courses: [{ courseId }]
    });
    const dueDate = new Date(Date.now() + 3 * 86_400_000).toISOString();
    await apiCall(admin, 'post', `/learning-paths/${path.id}/assign`, {
      employeeIds: [employee.employeeId],
      dueDate
    });
    await apiCall(admin, 'post', '/employees/assignments', {
      employeeIds: [employee.employeeId],
      courseIds: [overdueCourseId],
      dueDate: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      message: '',
      sendEmail: false
    });
    const before = await enrollmentSnapshot(learner);
    expect(before.map(({ id }) => id)).toEqual([courseId, overdueCourseId].sort());

    await setLearnerLocale(page, learner, 'vi');
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      await page.goto('/lms');
      await expect(focus.getByRole('heading')).toHaveText(title);
      await expect(focus).toContainText(pathTitle);
      await expect(focus).toContainText('1 khóa học bắt buộc đã quá hạn');
      await expect(focus.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
      await expect(next).toHaveText('Học tiếp');
      await expect(next).toHaveAttribute('href', `/courses/${courseId}/lessons?next=true`);
      await expect(browse).toHaveCount(0);
      await expect(snapshot).toBeVisible();
      await expect(assignmentHint).toHaveCount(0);
      await expectFirstViewport(page, next);
      await testInfo.attach(`home-populated-vi-${viewport.width}`, {
        body: await page.screenshot({ fullPage: false }),
        contentType: 'image/png'
      });
    }
    await setLearnerLocale(page, learner, 'en');
    await page.setViewportSize(viewports[0]);
    await page.goto('/lms');
    await expect(next).toHaveText('Continue Learning');
    await expect(focus).toContainText('1 required courses overdue');
    await expectFirstViewport(page, next);
    expect(await enrollmentSnapshot(learner)).toEqual(before);

    await next.focus();
    await expect(next).toBeFocused();
    await next.press('Tab');
    await expect(focus.getByRole('link', { name: /required courses overdue/ })).toBeFocused();
    await next.focus();
    await next.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/courses/${courseId}/lessons/[^/?]+$`));
    await expect(page.getByTestId('lesson-mark-complete')).toBeVisible();
  } finally {
    await admin.api.dispose();
  }
});
