import { randomUUID } from 'node:crypto';
import { expect, request, test } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, database, signInAdmin } from '../helpers/mp';

type ReviewDates = { publishedAt: string | null; reviewedAt: string | null; reviewDueDate: string | null };
type Card = { title: string; context?: string; steps: string[] };
type AuthorCard = ReviewDates & {
  draft: Card | null;
  published: Card | null;
  draftReviewDueDate: string | null;
  publishedRevision: string | null;
};

test('L&D verifies a published job aid independently of its draft at mobile width', async ({ page, browser }) => {
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const authorApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
  const learnerApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
  const authorPage = await browser.newPage({ baseURL: BASE_URL, viewport: { width: 390, height: 844 } });
  const noReview = { publishedAt: null, reviewedAt: null, reviewDueDate: null };
  const legacy = { title: `Tiếp nhận cuộc gọi ${suffix}`, steps: ['Xác minh danh tính khách hàng.'] };
  const published = { ...legacy, context: '', steps: ['Xác minh thông tin liên hệ của khách hàng.'] };
  const newer = { ...published, steps: ['Đọc lại thông tin liên hệ đã xác minh.'] };
  const unsavedStep = 'Nội dung chỉ có trong bản nháp chưa lưu.';
  const overdueDate = '2000-01-01';
  const futureDate = '2099-12-31';
  const draftDate = '2099-11-30';

  try {
    const authorCode = `QR-REVIEW-LND-${suffix}`;
    const learnerCode = `QR-REVIEW-EMP-${suffix}`;
    const author = await createEmployee(admin, {
      code: authorCode,
      name: `Điều phối viên ${suffix}`,
      email: `${authorCode.toLowerCase()}@e2e.test`,
      roles: ['LND']
    });
    const learner = await createEmployee(admin, {
      code: learnerCode,
      name: `Nhân viên ${suffix}`,
      email: `${learnerCode.toLowerCase()}@e2e.test`
    });
    const password = `${randomUUID()}Aa1!`;
    await apiCall(admin, 'post', '/employees/activation', { token: author.token, password });
    await apiCall(admin, 'post', '/employees/activation', { token: learner.token, password });
    expect((await authorApi.post('/api/auth/sign-in/email', { data: { email: authorCode, password } })).ok()).toBe(true);
    expect((await learnerApi.post('/api/auth/sign-in/email', { data: { email: learnerCode, password } })).ok()).toBe(true);
    const lnd = { api: authorApi, organizationId: admin.organizationId };
    const employee = { api: learnerApi, organizationId: admin.organizationId };
    const courseId = await createCourse(lnd, `Kịch bản CSKH ${suffix}`);
    const referencePath = `/course/${courseId}/quick-reference`;
    const authorPath = `${referencePath}/author`;
    const learnerPath = `/courses/${courseId}/lessons`;
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [courseId],
      employeeIds: [learner.employeeId],
      message: '',
      sendEmail: false
    });

    const sql = database();
    try {
      await sql`insert into course_quick_reference (course_id, draft, published)
        values (${courseId}, ${sql.json(legacy)}, ${sql.json(legacy)})`;
    } finally {
      await sql.end();
    }

    const readAuthor = async () => (await apiCall<{ data: AuthorCard }>(lnd, 'get', authorPath)).data;
    const readLearner = async () => (await apiCall<{ data: ReviewDates & { card: Card } }>(employee, 'get', referencePath)).data;
    expect(await readAuthor()).toEqual({ draft: legacy, published: legacy, draftReviewDueDate: null, publishedRevision: null, ...noReview });
    expect(await readLearner()).toEqual({ card: legacy, saved: false, ...noReview });

    await authorPage.context().addCookies((await authorApi.storageState()).cookies);
    await page.context().addCookies((await learnerApi.storageState()).cookies);
    await page.setViewportSize({ width: 390, height: 844 });
    const learnerCard = page.getByTestId('course-quick-reference');
    const libraryCard = page.getByTestId('quick-reference-library-card').filter({ hasText: legacy.title });
    const noReviewLabel = /Chưa có ngày rà soát được ghi nhận|No recorded review date/;
    const reviewedLabel = /^(Rà soát gần nhất:|Last reviewed:)\s+\S/;
    await page.goto(learnerPath);
    await expect(learnerCard.getByTestId('quick-reference-reviewed-date')).toHaveText(noReviewLabel);
    await expect(learnerCard.getByTestId('quick-reference-overdue')).toHaveCount(0);
    await page.goto('/lms/quick-reference');
    await expect(libraryCard.getByTestId('quick-reference-reviewed-date')).toHaveText(noReviewLabel);

    await authorPage.goto(`/courses/${courseId}/settings`);
    const editor = authorPage.getByTestId('quick-reference-author');
    const preview = editor.getByTestId('quick-reference-published-preview');
    const draftStep = editor.getByRole('textbox', { name: /^(Bước|Step) 1/ });
    const draftDue = editor.locator('#quick-reference-draft-review-date');
    const publishedDue = preview.locator('#quick-reference-review-date');
    const markReviewed = preview.getByTestId('quick-reference-mark-reviewed');
    const publish = editor.getByTestId('quick-reference-publish');
    await expect(preview.getByTestId('quick-reference-reviewed-date')).toHaveText(noReviewLabel);
    await expect(draftDue).toHaveValue('');
    await expect(publish).toBeDisabled();
    await draftStep.fill(published.steps[0]);
    await draftDue.fill(overdueDate);
    await publish.click();
    await expect(preview.getByTestId('quick-reference-reviewed-date')).toHaveText(reviewedLabel);
    await expect(preview.getByTestId('quick-reference-review-due-state')).toContainText(/Quá hạn rà soát|Review overdue/);
    const firstPublication = await readAuthor();
    expect(firstPublication).toEqual({
      draft: published,
      published,
      draftReviewDueDate: overdueDate,
      reviewDueDate: overdueDate,
      publishedAt: expect.any(String),
      reviewedAt: expect.any(String),
      publishedRevision: expect.any(String)
    });
    expect(firstPublication.reviewedAt).toBe(firstPublication.publishedAt);
    expect(await readLearner()).toEqual({ card: published, saved: false, publishedAt: firstPublication.publishedAt, reviewedAt: firstPublication.reviewedAt, reviewDueDate: overdueDate });

    await page.reload();
    await expect(libraryCard.getByTestId('quick-reference-reviewed-date')).toHaveText(reviewedLabel);
    await expect(libraryCard.getByTestId('quick-reference-overdue')).toBeVisible();
    await page.goto(learnerPath);
    await expect(learnerCard.getByTestId('quick-reference-reviewed-date')).toHaveText(reviewedLabel);
    await expect(learnerCard.getByTestId('quick-reference-overdue')).toBeVisible();
    await learnerCard.locator('summary').click();
    await expect(learnerCard.getByRole('listitem')).toHaveText(published.steps);
    expect(await learnerCard.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);

    await draftStep.fill(unsavedStep);
    await draftDue.fill(draftDate);
    await preview.locator('summary').click();
    await expect(preview.getByRole('listitem')).toHaveText(published.steps);
    await expect(publishedDue).toHaveValue(overdueDate);
    await publishedDue.fill(futureDate);
    await markReviewed.click();
    await expect(preview.getByTestId('quick-reference-review-due-state')).toContainText(/Ngày rà soát tiếp theo|Next review scheduled/);
    await expect(draftStep).toHaveValue(unsavedStep);
    await expect(draftDue).toHaveValue(draftDate);
    const reviewed = await readAuthor();
    expect(reviewed).toEqual({
      ...firstPublication,
      reviewedAt: expect.any(String),
      reviewDueDate: futureDate,
      publishedRevision: expect.any(String)
    });
    expect(reviewed.publishedRevision).not.toBe(firstPublication.publishedRevision);
    expect(Date.parse(reviewed.reviewedAt!)).toBeGreaterThanOrEqual(Date.parse(firstPublication.reviewedAt!));
    expect(await readLearner()).toEqual({ card: published, saved: false, publishedAt: firstPublication.publishedAt, reviewedAt: reviewed.reviewedAt, reviewDueDate: futureDate });
    expect(await editor.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);

    await page.reload();
    await expect(learnerCard.getByTestId('quick-reference-overdue')).toHaveCount(0);
    await learnerCard.locator('summary').click();
    await expect(learnerCard.getByRole('listitem')).toHaveText(published.steps);
    await page.goto('/lms/quick-reference');
    await expect(libraryCard.getByTestId('quick-reference-reviewed-date')).toHaveText(reviewedLabel);
    await expect(libraryCard.getByTestId('quick-reference-overdue')).toHaveCount(0);
    await libraryCard.locator('summary').click();
    await expect(libraryCard.getByRole('listitem')).toHaveText(published.steps);
    expect(await libraryCard.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);

    await apiCall(lnd, 'put', authorPath, { action: 'publish', card: newer, reviewDueDate: overdueDate });
    const concurrentPublication = await readAuthor();
    const conflictResponse = authorPage.waitForResponse((response) => response.url().endsWith(authorPath) && response.request().method() === 'PUT');
    await markReviewed.click();
    expect((await conflictResponse).status()).toBe(409);
    await expect(editor.getByTestId('quick-reference-review-stale')).toBeVisible();
    await expect(markReviewed).toBeDisabled();
    expect(await readAuthor()).toEqual(concurrentPublication);
    await editor.getByTestId('quick-reference-review-refresh').click();
    await expect(preview.getByRole('listitem')).toHaveText(newer.steps);
    await expect(publishedDue).toHaveValue(overdueDate);
    await expect(draftStep).toHaveValue(unsavedStep);
    await expect(draftDue).toHaveValue(draftDate);
    await expect(markReviewed).toBeEnabled();
  } finally {
    await authorPage.close();
    await Promise.all([authorApi.dispose(), learnerApi.dispose(), admin.api.dispose()]);
  }
});
