import { randomUUID } from 'node:crypto';
import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, signInAdmin, type AdminSession } from '../helpers/mp';

test('L&D publishes a course quick reference separately from its draft for enrolled employees', async ({ page, browser }, testInfo) => {
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const authorPage = await browser.newPage({ baseURL: BASE_URL, viewport: { width: 390, height: 844 } });
  const clients: APIRequestContext[] = [];

  async function signInEmployee(prefix: string, roles: ('LND' | 'ADMIN' | 'HR')[] = []) {
    const code = `${prefix}-${suffix}`;
    const employee = await createEmployee(admin, {
      code,
      name: `Nhân viên kiểm thử ${code}`,
      email: `${code.toLowerCase()}@e2e.test`,
      roles
    });
    const password = `${randomUUID()}Aa1!`;
    await apiCall(admin, 'post', '/employees/activation', { token: employee.token, password });
    const api = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
    clients.push(api);
    const login = await api.post('/api/auth/sign-in/email', { data: { email: code, password } });
    expect(login.ok()).toBe(true);
    const session: AdminSession = { api, organizationId: admin.organizationId };
    return { employeeId: employee.employeeId, session };
  }

  try {
    const author = await signInEmployee('QR-LND', ['LND']);
    const learner = await signInEmployee('QR-EMP');
    const visitor = await signInEmployee('QR-BROWSE');
    const courseId = await createCourse(author.session, `Quy trình CSKH ${suffix}`);
    const coursePath = `/course/${courseId}`;
    const referencePath = `${coursePath}/quick-reference`;
    const learnerPath = `/courses/${courseId}/lessons`;
    const headers = { 'cio-org-id': admin.organizationId };
    const draft = {
      title: 'Xác minh yêu cầu hỗ trợ',
      context: 'Khi khách hàng cần kiểm tra yêu cầu.',
      steps: ['Xác minh danh tính khách hàng.', 'Ghi nhận nội dung cần hỗ trợ.', 'Chuyển yêu cầu cho nhóm phụ trách.']
    };
    const published = { ...draft, title: 'Quy trình tiếp nhận yêu cầu' };
    const revised = {
      title: 'Quy trình tiếp nhận và xử lý yêu cầu',
      context: 'Khi khách hàng cần kiểm tra yêu cầu hoặc cập nhật thông tin hỗ trợ.',
      steps: [
        published.steps[1],
        published.steps[0],
        'Chuyển yêu cầu cho trưởng nhóm sau khi kiểm tra đầy đủ thông tin liên hệ và nội dung cần hỗ trợ của khách hàng. Xác nhận lại thời gian phản hồi dự kiến để khách hàng chủ động theo dõi.'
      ]
    };
    const revisedReviewDate = '2099-12-31';

    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [courseId],
      employeeIds: [learner.employeeId],
      message: '',
      sendEmail: false
    });
    await authorPage.context().addCookies((await author.session.api.storageState()).cookies);
    await page.context().addCookies((await learner.session.api.storageState()).cookies);
    await page.setViewportSize({ width: 390, height: 844 });

    await authorPage.goto(`/courses/${courseId}/settings`);
    const editor = authorPage.getByTestId('quick-reference-author');
    const title = editor.getByRole('textbox', { name: /Tiêu đề thẻ|Card title/ });
    const context = editor.getByRole('textbox', { name: /Ngữ cảnh|Context/ });
    const firstStep = editor.getByRole('textbox', { name: /^(Bước|Step) 1/ });
    const secondStep = editor.getByRole('textbox', { name: /^(Bước|Step) 2/ });
    const thirdStep = editor.getByRole('textbox', { name: /^(Bước|Step) 3/ });
    const draftReviewDate = editor.locator('#quick-reference-draft-review-date');
    const changeReview = editor.getByTestId('quick-reference-change-review');
    const save = editor.getByTestId('quick-reference-save');
    const publish = editor.getByTestId('quick-reference-publish');
    const unpublish = editor.getByTestId('quick-reference-unpublish');
    await expect(editor).toBeVisible();
    await expect(publish).toBeDisabled();
    await title.fill(`  ${draft.title}  `);
    await context.fill(draft.context);
    await firstStep.fill(draft.steps[0]);
    await editor.getByRole('button', { name: /^(Thêm bước|Add step)$/ }).click();
    await secondStep.fill(draft.steps[1]);
    await editor.getByRole('button', { name: /^(Thêm bước|Add step)$/ }).click();
    await thirdStep.fill(draft.steps[2]);
    await save.click();
    await expect.poll(async () => (await apiCall(author.session, 'get', `${referencePath}/author`)).data).toEqual({
      draft,
      published: null,
      publishedAt: null, reviewedAt: null, reviewDueDate: null, draftReviewDueDate: null, publishedRevision: null
    });
    await expect(title).toHaveValue(draft.title);
    await expect(save).toBeDisabled();
    expect((await apiCall(learner.session, 'get', referencePath)).data).toEqual({ card: null, saved: false, publishedAt: null, reviewedAt: null, reviewDueDate: null });

    const card = page.getByTestId('course-quick-reference');
    await page.goto(learnerPath);
    await expect(page.getByTestId('quick-reference-empty')).toHaveCount(1);
    await expect(card).toHaveCount(0);

    await title.fill(published.title);
    await publish.click();
    await expect.poll(async () => (await apiCall(learner.session, 'get', referencePath)).data).toEqual({ card: published, saved: false, publishedAt: expect.any(String), reviewedAt: expect.any(String), reviewDueDate: null });
    await expect(unpublish).toBeVisible();
    await expect(changeReview).toHaveCount(0);
    await page.reload();
    await expect(card).toBeVisible();
    await expect(card.getByText(published.steps[0])).toBeHidden();
    await card.getByText(published.title, { exact: true }).click();
    await expect(card.getByRole('listitem')).toHaveText(published.steps);
    expect(await card.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);

    await title.fill(`  ${published.title}  `);
    await context.fill(` ${published.context} `);
    await firstStep.fill(` ${published.steps[0]} `);
    await expect(changeReview).toHaveCount(0);

    await title.fill(revised.title);
    await context.fill(revised.context);
    await firstStep.fill(revised.steps[0]);
    await secondStep.fill(revised.steps[1]);
    await thirdStep.fill(revised.steps[2]);
    await draftReviewDate.fill(revisedReviewDate);
    await editor.getByRole('button', { name: /^(Thêm bước|Add step)$/ }).click();
    await expect(changeReview).toHaveCount(0);
    await expect(publish).toBeDisabled();
    await editor.getByRole('button', { name: /^(Xóa bước|Remove step) 4$/ }).click();
    await expect(changeReview).toBeVisible();
    const beforeReview = (await apiCall(author.session, 'get', `${referencePath}/author`)).data;
    const summary = changeReview.locator('summary');
    const titleChange = changeReview.getByTestId('quick-reference-change-title');
    const contextChange = changeReview.getByTestId('quick-reference-change-context');
    const dateChange = changeReview.getByTestId('quick-reference-change-review-date');
    const stepChange = changeReview.getByTestId('quick-reference-change-step-changed');
    const reordered = changeReview.getByTestId('quick-reference-change-reordered');
    await expect(titleChange).toBeHidden();
    await summary.focus();
    await authorPage.keyboard.press('Enter');
    await expect(titleChange).toBeVisible();
    await expect(titleChange).toHaveCount(1);
    await expect(titleChange.getByText(published.title, { exact: true })).toBeVisible();
    await expect(titleChange.getByText(revised.title, { exact: true })).toBeVisible();
    await expect(contextChange).toHaveCount(1);
    await expect(contextChange.getByText(published.context, { exact: true })).toBeVisible();
    await expect(contextChange.getByText(revised.context, { exact: true })).toBeVisible();
    await expect(dateChange).toBeVisible();
    await expect(stepChange).toHaveCount(1);
    await expect(stepChange.getByText(published.steps[2], { exact: true })).toBeVisible();
    await expect(stepChange.getByText(revised.steps[2], { exact: true })).toBeVisible();
    await expect(reordered.getByRole('listitem')).toHaveCount(2);
    await expect(reordered.getByText(published.steps[0], { exact: true })).toBeVisible();
    await expect(reordered.getByText(published.steps[1], { exact: true })).toBeVisible();
    await expect(changeReview.getByTestId('quick-reference-change-step-added')).toHaveCount(0);
    await expect(changeReview.getByTestId('quick-reference-change-step-removed')).toHaveCount(0);

    for (const width of [390, 1440]) {
      await authorPage.setViewportSize({ width, height: 844 });
      expect(await changeReview.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
      expect(await editor.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
      await summary.evaluate((element) => element.scrollIntoView({ block: 'start' }));
      await testInfo.attach(`quick-reference-change-review-${width}-viewport`, {
        body: await authorPage.screenshot(),
        contentType: 'image/png'
      });
      await testInfo.attach(`quick-reference-change-review-${width}`, {
        body: await changeReview.screenshot(),
        contentType: 'image/png'
      });
    }
    await authorPage.setViewportSize({ width: 390, height: 844 });
    await summary.focus();
    await authorPage.keyboard.press('Enter');
    await expect(titleChange).toBeHidden();
    expect((await apiCall(author.session, 'get', `${referencePath}/author`)).data).toEqual(beforeReview);
    await page.reload();
    await expect(card).toBeVisible();
    await card.locator('summary').click();
    await expect(card.getByRole('listitem')).toHaveText(published.steps);

    await save.click();
    await expect.poll(async () => (await apiCall(author.session, 'get', `${referencePath}/author`)).data).toEqual({
      draft: revised,
      published,
      publishedAt: expect.any(String), reviewedAt: expect.any(String), reviewDueDate: null, draftReviewDueDate: revisedReviewDate, publishedRevision: expect.any(String)
    });
    await expect(changeReview).toBeVisible();
    const learnerResponse = await learner.session.api.get(`/proxy${referencePath}`, { headers });
    expect(learnerResponse.ok()).toBe(true);
    expect(learnerResponse.headers()['cache-control']).toContain('private, no-store');
    expect((await learnerResponse.json()).data).toEqual({ card: published, saved: false, publishedAt: expect.any(String), reviewedAt: expect.any(String), reviewDueDate: null });

    expect((await visitor.session.api.get(`/proxy${referencePath}`, { headers })).status()).toBe(404);
    expect((await learner.session.api.get(`/proxy${referencePath}/author`, { headers })).status()).toBe(403);
    const learnerWrite = await learner.session.api.put(`/proxy${referencePath}/author`, {
      headers,
      data: { action: 'publish', card: revised }
    });
    expect(learnerWrite.status()).toBe(403);
    const foreignOrganization = await author.session.api.get(`/proxy${referencePath}/author`, {
      headers: { 'cio-org-id': randomUUID() }
    });
    expect(foreignOrganization.status()).toBe(404);
    expect((await foreignOrganization.json()).code).toBe('ORGANIZATION_NOT_FOUND');
    const forgedCourse = await author.session.api.get(`/proxy/course/${randomUUID()}/quick-reference/author`, { headers });
    expect(forgedCourse.status()).toBe(404);
    await apiCall(author.session, 'put', coursePath, { isPublished: false });
    expect((await learner.session.api.get(`/proxy${referencePath}`, { headers })).status()).toBe(404);
    await apiCall(author.session, 'put', coursePath, { isPublished: true });
    expect((await apiCall(learner.session, 'get', referencePath)).data).toEqual({ card: published, saved: false, publishedAt: expect.any(String), reviewedAt: expect.any(String), reviewDueDate: null });

    for (const invalid of [
      { ...draft, title: '   ' },
      { ...draft, steps: [] },
      { ...draft, steps: [' '] },
      { ...draft, steps: ['\u200b'] },
      { ...draft, steps: ['<b>Markup</b>'] },
      { ...draft, steps: ['Open https://example.test'] },
      { ...draft, steps: ['example.test'] },
      { ...draft, steps: Array.from({ length: 9 }, () => 'Step') },
      { ...draft, title: 'a'.repeat(101) },
      { ...draft, context: 'a'.repeat(241) },
      { ...draft, steps: ['a'.repeat(251)] }
    ]) {
      const response = await author.session.api.put(`/proxy${referencePath}/author`, {
        headers,
        data: { action: 'publish', card: invalid }
      });
      expect(response.status()).toBe(400);
    }

    await publish.click();
    await expect(changeReview).toHaveCount(0);
    await expect.poll(async () => (await apiCall(learner.session, 'get', referencePath)).data).toEqual({
      card: revised, saved: false, publishedAt: expect.any(String), reviewedAt: expect.any(String), reviewDueDate: revisedReviewDate
    });
    await page.reload();
    await expect(card).toBeVisible();
    await card.locator('summary').click();
    await expect(card.getByRole('listitem')).toHaveText(revised.steps);
    await expect(card.getByText(revised.title, { exact: true })).toBeVisible();

    const unsavedStep = 'Kiểm tra lại thông tin trước khi chuyển.';
    await secondStep.fill(unsavedStep);
    await unpublish.click();
    await expect.poll(async () => (await apiCall(author.session, 'get', `${referencePath}/author`)).data).toEqual({
      draft: revised,
      published: null,
      publishedAt: null, reviewedAt: null, reviewDueDate: null, draftReviewDueDate: revisedReviewDate, publishedRevision: null
    });
    await expect(unpublish).toHaveCount(0);
    await expect(secondStep).toHaveValue(unsavedStep);
    await page.reload();
    await expect(page.getByTestId('quick-reference-empty')).toHaveCount(1);
    await expect(card).toHaveCount(0);
    expect((await apiCall(learner.session, 'get', referencePath)).data).toEqual({ card: null, saved: false, publishedAt: null, reviewedAt: null, reviewDueDate: null });
  } finally {
    await authorPage.close();
    await Promise.all(clients.map((client) => client.dispose()));
    await admin.api.dispose();
  }
});

test('employees discover published quick references across their enrolled courses from My Learning', async ({ page }) => {
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const learnerApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });

  try {
    const code = `QR-LIB-${suffix}`;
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
    const secondCourseTitle = `Telesale ${suffix}`;
    const secondCourseId = await createCourse(admin, secondCourseTitle);
    const draftCourseId = await createCourse(admin, `Bản nháp ${suffix}`);
    const otherCourseId = await createCourse(admin, `Khóa chưa đăng ký ${suffix}`);
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [courseId, secondCourseId, draftCourseId],
      employeeIds: [employee.employeeId],
      message: '',
      sendEmail: false
    });

    const card = {
      title: `Đối chiếu thông tin ${suffix}`,
      context: 'Khi cần kiểm tra yêu cầu hỗ trợ.',
      steps: ['Xác minh danh tính khách hàng.', 'Đọc lại số điện thoại.']
    };
    const secondCard = { title: `Gọi lại khách hàng ${suffix}`, steps: ['Hẹn thời gian phù hợp.'] };
    const draftCard = { title: `Bản nháp riêng ${suffix}`, steps: ['Nội dung chưa xuất bản.'] };
    const otherCard = { title: `Kịch bản ngoài khóa học ${suffix}`, steps: ['Nội dung khóa chưa đăng ký.'] };
    const authorPath = (id: string) => `/course/${id}/quick-reference/author`;
    await apiCall(admin, 'put', authorPath(courseId), { action: 'save', card });
    await apiCall(admin, 'put', authorPath(draftCourseId), { action: 'save', card: draftCard });
    await apiCall(admin, 'put', authorPath(otherCourseId), { action: 'publish', card: otherCard });

    await page.context().addCookies((await learnerApi.storageState()).cookies);
    await page.setViewportSize({ width: 360, height: 844 });
    await page.goto('/lms/mylearning');
    await page.getByTestId('my-learning-quick-reference').click();
    await expect(page).toHaveURL(/\/lms\/quick-reference$/);
    const library = page.getByTestId('quick-reference-library');
    const cards = library.getByTestId('quick-reference-library-card');
    const empty = library.getByTestId('quick-reference-library-empty');
    const search = library.getByTestId('quick-reference-search');
    const clear = library.getByTestId('quick-reference-clear');
    const refresh = library.getByTestId('quick-reference-refresh');
    await expect(empty).toBeVisible();

    await apiCall(admin, 'put', authorPath(courseId), { action: 'publish', card });
    await apiCall(admin, 'put', authorPath(secondCourseId), { action: 'publish', card: secondCard });
    await refresh.click();
    await expect(cards).toHaveCount(2);
    await expect(library.getByText(draftCard.title, { exact: true })).toHaveCount(0);
    await expect(library.getByText(otherCard.title, { exact: true })).toHaveCount(0);

    const firstCard = cards.filter({ hasText: card.title });
    await expect(firstCard.getByText(courseTitle, { exact: true })).toBeVisible();
    await search.fill('DOI CHIEU');
    await expect(cards).toHaveCount(1);
    await expect(firstCard).toBeVisible();
    await expect(firstCard.getByText(card.steps[0])).toBeHidden();
    await firstCard.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(firstCard.getByRole('listitem')).toHaveText(card.steps);
    expect(await firstCard.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);

    for (const query of ['dien thoai cskh', 'kiem tra yeu cau', 'doc lai so dien thoai']) {
      await search.fill(query);
      await expect(cards).toHaveCount(1);
      await expect(firstCard).toBeVisible();
    }
    await search.fill('khong co ket qua');
    await expect(library.getByTestId('quick-reference-library-no-results')).toBeVisible();
    await clear.click();
    await expect(search).toHaveValue('');
    await expect(cards).toHaveCount(2);

    const response = await learnerApi.get('/proxy/organization/quick-reference', {
      headers: { 'cio-org-id': admin.organizationId }
    });
    expect(response.ok()).toBe(true);
    expect(response.headers()['cache-control']).toContain('private, no-store');
    const { data } = await response.json();
    expect(data.limited).toBe(false);
    expect(data.items).toHaveLength(2);
    expect(data.items).toEqual(expect.arrayContaining([
      { courseId, courseTitle, card, saved: false, publishedAt: expect.any(String), reviewedAt: expect.any(String), reviewDueDate: null },
      { courseId: secondCourseId, courseTitle: secondCourseTitle, card: secondCard, saved: false, publishedAt: expect.any(String), reviewedAt: expect.any(String), reviewDueDate: null }
    ]));

    await apiCall(admin, 'put', authorPath(courseId), { action: 'unpublish' });
    await page.reload();
    await expect(cards).toHaveCount(1);
    await expect(firstCard).toHaveCount(0);
    await expect(cards.getByText(secondCard.title, { exact: true })).toBeVisible();
    await apiCall(admin, 'put', authorPath(secondCourseId), { action: 'unpublish' });
    await refresh.click();
    await expect(empty).toBeVisible();
    await expect(cards).toHaveCount(0);
  } finally {
    await learnerApi.dispose();
    await admin.api.dispose();
  }
});
