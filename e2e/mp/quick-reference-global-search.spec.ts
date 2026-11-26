import { randomUUID } from 'node:crypto';
import { expect, request, test } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, signInAdmin } from '../helpers/mp';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('learner global search opens the authorized current quick reference at 390px', async ({ page }) => {
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const learnerApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });

  try {
    const code = `QR-SEARCH-${suffix}`;
    const employee = await createEmployee(admin, {
      code,
      name: `Nhân viên kiểm thử ${code}`,
      email: `${code.toLowerCase()}@e2e.test`
    });
    const password = `${randomUUID()}Aa1!`;
    await apiCall(admin, 'post', '/employees/activation', { token: employee.token, password });
    expect((await learnerApi.post('/api/auth/sign-in/email', { data: { email: code, password } })).ok()).toBe(true);

    const courseTitle = `Điện thoại CSKH ${suffix}`;
    const courseId = await createCourse(admin, courseTitle);
    const contextCourseTitle = `Telesale ${suffix}`;
    const contextCourseId = await createCourse(admin, contextCourseTitle);
    const draftCourseId = await createCourse(admin, `Khóa bản nháp ${suffix}`);
    const outsideCourseId = await createCourse(admin, `Khóa ngoài phạm vi ${suffix}`);
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [courseId, contextCourseId, draftCourseId],
      employeeIds: [employee.employeeId],
      message: '',
      sendEmail: false
    });

    const card = {
      title: `Đối chiếu thông tin ${suffix}`,
      context: 'Khi cần kiểm tra yêu cầu hỗ trợ.',
      steps: ['Xác minh danh tính khách hàng.', 'Đọc lại số điện thoại.']
    };
    const contextCard = {
      title: `Kịch bản bổ sung ${suffix}`,
      context: 'Đối chiếu thông tin khi cần.',
      steps: ['Ghi nhận yêu cầu.']
    };
    const draft = { title: `Đối chiếu bản nháp ${suffix}`, steps: ['Nội dung chưa xuất bản.'] };
    const revised = { title: `Đối chiếu bản sửa ${suffix}`, steps: [`Nội dung sửa riêng ${suffix}`] };
    const outside = { title: `Đối chiếu ngoài phạm vi ${suffix}`, steps: ['Nội dung khóa chưa đăng ký.'] };
    const authorPath = (id: string) => `/course/${id}/quick-reference/author`;
    await apiCall(admin, 'put', authorPath(courseId), { action: 'publish', card });
    await apiCall(admin, 'put', authorPath(courseId), { action: 'save', card: revised });
    await apiCall(admin, 'put', authorPath(contextCourseId), { action: 'publish', card: contextCard });
    await apiCall(admin, 'put', authorPath(draftCourseId), { action: 'save', card: draft });
    await apiCall(admin, 'put', authorPath(outsideCourseId), { action: 'publish', card: outside });

    const titleQuery = `doi chieu ${suffix}`;
    const stepQuery = `doc lai ${suffix}`;
    const headers = { 'cio-org-id': admin.organizationId };
    const search = async (q: string, limit = '20') => {
      const response = await learnerApi.get('/proxy/organization/search/lms', { headers, params: { q, limit } });
      expect(response.ok()).toBe(true);
      expect(response.headers()['cache-control']).toContain('private, no-store');
      return (await response.json()).data.quickReferences;
    };
    const expected = { courseId, courseTitle, title: card.title };
    expect(await search(titleQuery)).toEqual([
      expected,
      { courseId: contextCourseId, courseTitle: contextCourseTitle, title: contextCard.title }
    ]);
    expect(await search(titleQuery, '1')).toEqual([expected]);
    expect(await search(stepQuery)).toEqual([expected]);
    for (const query of [`ban nhap ${suffix}`, `noi dung sua rieng ${suffix}`, `ngoai pham vi ${suffix}`, `${suffix} %_`]) {
      expect(await search(query)).toEqual([]);
    }

    await page.context().addCookies((await learnerApi.storageState()).cookies);
    await page.goto('/lms/mylearning');
    const searchButton = page.getByTestId('lms-global-search');
    const dialog = page.getByRole('dialog');
    const input = dialog.getByRole('combobox');
    const selectedCard = dialog.getByRole('option').filter({ hasText: card.title });
    const recentStorage = () =>
      page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('cio:search:recents:')));
    const beforeRecents = await recentStorage();

    await searchButton.tap();
    await input.fill(titleQuery);
    await expect(selectedCard).toBeVisible();
    await expect(selectedCard).toHaveAttribute('aria-selected', 'true');
    await expect(selectedCard.getByText(courseTitle, { exact: true })).toBeVisible();
    await expect(dialog.getByText(contextCard.title, { exact: true })).toBeVisible();
    for (const hidden of [draft.title, revised.title, outside.title, ...card.steps]) {
      await expect(dialog.getByText(hidden, { exact: true })).toHaveCount(0);
    }

    await input.fill(stepQuery);
    await expect(dialog.getByText(contextCard.title, { exact: true })).toHaveCount(0);
    await expect(selectedCard).toBeVisible();
    await selectedCard.tap();
    const focusedUrl = `/lms/quick-reference?courseId=${courseId}`;
    await expect(page).toHaveURL(new URL(focusedUrl, BASE_URL).toString());
    const openedCard = page.getByTestId('course-quick-reference');
    await expect(openedCard).toBeVisible();
    await expect(openedCard.getByText(card.title, { exact: true })).toBeVisible();
    await expect(openedCard.getByRole('listitem')).toHaveText(card.steps);
    expect(await openedCard.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
    expect(await recentStorage()).toEqual(beforeRecents);
    const storage = await page.evaluate(() => JSON.stringify(Object.entries(localStorage)));
    for (const sensitive of [card.title, contextCard.title, revised.title, stepQuery, `quick-reference:${courseId}`]) {
      expect(storage).not.toContain(sensitive);
    }

    await searchButton.tap();
    await expect(input).toHaveValue('');
    await expect(dialog.getByText(card.title, { exact: true })).toHaveCount(0);
    await input.fill(stepQuery);
    await expect(selectedCard).toHaveAttribute('aria-selected', 'true');
    await apiCall(admin, 'put', authorPath(courseId), { action: 'unpublish' });
    await input.press('Enter');
    await expect(page.getByTestId('quick-reference-unavailable')).toBeVisible();
    await expect(openedCard).toHaveCount(0);
    expect(await search(stepQuery)).toEqual([]);

    await page.goto(`/lms/quick-reference?courseId=${outsideCourseId}`);
    await expect(page.getByTestId('quick-reference-unavailable')).toBeVisible();
    await expect(openedCard).toHaveCount(0);
    expect(await recentStorage()).toEqual(beforeRecents);
  } finally {
    await learnerApi.dispose();
    await admin.api.dispose();
  }
});
