import { randomUUID } from 'node:crypto';
import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, signInAdmin } from '../helpers/mp';

test('learners save only their own available quick references and remove them from Saved', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const clients: APIRequestContext[] = [];
  const headers = { 'cio-org-id': admin.organizationId };

  async function createLearner(prefix: string) {
    const code = `${prefix}-${suffix}`;
    const employee = await createEmployee(admin, {
      code,
      name: `Nhân viên kiểm thử ${code}`,
      email: `${code.toLowerCase()}@e2e.test`
    });
    const password = `${randomUUID()}Aa1!`;
    await apiCall(admin, 'post', '/employees/activation', { token: employee.token, password });
    const api = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
    clients.push(api);
    expect((await api.post('/api/auth/sign-in/email', { data: { email: code, password } })).ok()).toBe(true);
    const session = { api, organizationId: admin.organizationId };
    await apiCall(session, 'put', '/account/profile', { locale: 'vi' });
    return { employeeId: employee.employeeId, session };
  }

  const referencePath = (courseId: string) => `/course/${courseId}/quick-reference`;

  try {
    const learner = await createLearner('QR-FAV');
    const other = await createLearner('QR-OTHER');
    const courseId = await createCourse(admin, `Chăm sóc khách hàng ${suffix}`);
    const secondCourseId = await createCourse(admin, `Tư vấn khách hàng ${suffix}`);
    const outsideCourseId = await createCourse(admin, `Khóa ngoài phạm vi ${suffix}`);
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [courseId, secondCourseId],
      employeeIds: [learner.employeeId, other.employeeId],
      message: '',
      sendEmail: false
    });

    const card = { title: `Xác minh thông tin ${suffix}`, steps: ['Đọc lại thông tin khách hàng.'] };
    const secondCard = { title: `Hẹn gọi lại ${suffix}`, steps: ['Xác nhận thời gian phù hợp.'] };
    const outsideCard = { title: `Ngoài phạm vi ${suffix}`, steps: ['Nội dung khóa chưa đăng ký.'] };
    for (const [id, publishedCard] of [
      [courseId, card],
      [secondCourseId, secondCard],
      [outsideCourseId, outsideCard]
    ] as const) {
      await apiCall(admin, 'put', `${referencePath(id)}/author`, { action: 'publish', card: publishedCard });
    }

    async function savedCourses(api: APIRequestContext) {
      const response = await api.get('/proxy/organization/quick-reference', { headers, params: { saved: 'true' } });
      expect(response.ok()).toBe(true);
      expect(response.headers()['cache-control']).toContain('private, no-store');
      const { data } = await response.json();
      expect(data.limited).toBe(false);
      return data.items.map((item: { courseId: string; saved: boolean }) => ({
        courseId: item.courseId,
        saved: item.saved
      }));
    }

    await page.context().addCookies((await learner.session.api.storageState()).cookies);
    await page.context().addCookies([{ name: 'classroomio_locale', value: 'vi', url: new URL(BASE_URL).origin }]);
    await page.addInitScript(() => localStorage.setItem('classroomio_locale', 'vi'));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/lms/quick-reference');
    const library = page.getByTestId('quick-reference-library');
    const cards = library.getByTestId('quick-reference-library-card');
    const firstCard = cards.filter({ hasText: card.title });
    const favorite = firstCard.getByTestId('quick-reference-favorite');
    const savedFilter = library.getByTestId('quick-reference-filter-saved');
    const allFilter = library.getByTestId('quick-reference-filter-all');
    const empty = library.getByTestId('quick-reference-library-empty');

    await expect(cards).toHaveCount(2);
    const breadcrumb = page.getByRole('navigation', { name: /^(Đường dẫn trang|Breadcrumb)$/ });
    await expect(breadcrumb.getByRole('link', { name: 'Tra cứu nhanh', exact: true })).toHaveAttribute(
      'aria-current',
      'page'
    );
    await expect(savedFilter).toBeInViewport();
    expect(await cards.first().evaluate((element) => element.getBoundingClientRect().top)).toBeLessThan(400);
    const favoriteBounds = await favorite.boundingBox();
    expect(favoriteBounds?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(favoriteBounds?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expect(library.getByText(outsideCard.title, { exact: true })).toHaveCount(0);
    await expect(savedFilter).toHaveText('Đã lưu');
    await expect(favorite).toHaveAttribute('aria-pressed', 'false');
    await favorite.click();
    await expect(favorite).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => savedCourses(learner.session.api)).toEqual([{ courseId, saved: true }]);

    expect(await savedCourses(other.session.api)).toEqual([]);
    expect((await apiCall(other.session, 'get', referencePath(courseId))).data).toMatchObject({ saved: false });
    await apiCall(other.session, 'put', `${referencePath(secondCourseId)}/favorite`, { saved: true });
    expect(await savedCourses(other.session.api)).toEqual([{ courseId: secondCourseId, saved: true }]);
    expect(await savedCourses(learner.session.api)).toEqual([{ courseId, saved: true }]);
    expect((await learner.session.api.put(`/proxy${referencePath(outsideCourseId)}/favorite`, {
      headers,
      data: { saved: true }
    })).status()).toBe(404);

    await apiCall(admin, 'put', `${referencePath(secondCourseId)}/author`, { action: 'unpublish' });
    expect(await savedCourses(other.session.api)).toEqual([]);
    expect((await other.session.api.put(`/proxy${referencePath(secondCourseId)}/favorite`, {
      headers,
      data: { saved: true }
    })).status()).toBe(404);

    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(viewport);
      await page.reload();
      await expect(allFilter).toHaveAttribute('aria-pressed', 'true');
      await expect(cards).toHaveCount(1);
      await expect(favorite).toHaveAttribute('aria-pressed', 'true');
      await savedFilter.click();
      await expect(savedFilter).toHaveAttribute('aria-pressed', 'true');
      await expect(cards).toHaveCount(1);
      await expect(firstCard).toBeVisible();
      await expect(library.getByText(secondCard.title, { exact: true })).toHaveCount(0);
      await expect(library.getByText(outsideCard.title, { exact: true })).toHaveCount(0);
      expect(await firstCard.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
      await testInfo.attach(`quick-reference-saved-vi-${viewport.width}`, {
        body: await page.screenshot(),
        contentType: 'image/png'
      });
    }

    await favorite.click();
    await expect(empty).toHaveText('Chưa có thẻ đã lưu khả dụng. Hãy lưu thẻ để tìm lại tại đây.');
    await expect(cards).toHaveCount(0);
    expect(await savedCourses(learner.session.api)).toEqual([]);
    await allFilter.click();
    await expect(favorite).toHaveAttribute('aria-pressed', 'false');
    await page.reload();
    await expect(favorite).toHaveAttribute('aria-pressed', 'false');
    await savedFilter.click();
    await expect(empty).toBeVisible();
  } finally {
    await Promise.all(clients.map((client) => client.dispose()));
    await admin.api.dispose();
  }
});
