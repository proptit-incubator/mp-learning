import { randomUUID } from 'node:crypto';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, database, signInAdmin } from '../helpers/mp';

const password = 'E2e-home-application-password-1';
const suggestionPath = '/proxy/organization/application-feedback';
const suggestionFeed = /\/proxy\/organization\/application-feedback\/?(?:\?.*)?$/;
const viewports = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 }
];

async function activateLearner(page: Page, token: string, code: string, organizationId: string) {
  await page.goto(`/activate?token=${token}`);
  await page.locator('#activation-password').fill(password);
  await page.locator('#activation-confirm').fill(password);
  await page.getByTestId('employee-activate').click();
  await expect(page.getByTestId('employee-activation-done')).toBeVisible();
  await page.goto('/login?redirect=%2Flms');
  await page.getByTestId('auth-login-email').fill(code);
  await page.getByTestId('auth-login-password').fill(password);
  await page.getByTestId('auth-login-submit').click();
  await expect(page).toHaveURL(new URL('/lms', BASE_URL).href);
  await apiCall({ api: page.request, organizationId }, 'put', '/account/profile', { locale: 'vi' });
  await page.context().addCookies([{ name: 'classroomio_locale', value: 'vi', url: BASE_URL }]);
  await page.evaluate(() => localStorage.setItem('classroomio_locale', 'vi'));
}

async function capture(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
}

test('Home offers only the earliest eligible optional application follow-up below required learning', async ({
  page,
  browser
}, testInfo) => {
  test.setTimeout(180_000);
  const run = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const sql = database();
  const recentPage = await browser.newPage({ baseURL: BASE_URL, locale: 'vi-VN', viewport: viewports[0] });
  const headers = { 'cio-org-id': admin.organizationId, Origin: BASE_URL };

  try {
    const eligibleCode = `HOME-AP-${run}`;
    const recentCode = `HOME-NEW-${run}`;
    const eligible = await createEmployee(admin, {
      code: eligibleCode,
      name: 'Nhân viên phản hồi',
      email: `${eligibleCode.toLowerCase()}@e2e.test`
    });
    const recent = await createEmployee(admin, {
      code: recentCode,
      name: 'Nhân viên mới hoàn thành',
      email: `${recentCode.toLowerCase()}@e2e.test`
    });
    const urgentTitle = `An toàn trước ca làm ${run}`;
    const earlierTitle = `Chăm sóc khách hàng ${run}`;
    const laterTitle = `Kỹ năng phục vụ ${run}`;
    const revokedTitle = `Quy trình cũ ${run}`;
    const urgentCourse = await createCourse(admin, urgentTitle);
    const earlierCourse = await createCourse(admin, earlierTitle);
    const laterCourse = await createCourse(admin, laterTitle);
    const revokedCourse = await createCourse(admin, revokedTitle);
    await apiCall(admin, 'post', '/employees/assignments', {
      employeeIds: [eligible.employeeId],
      courseIds: [earlierCourse, laterCourse, revokedCourse],
      message: '',
      sendEmail: false
    });
    await apiCall(admin, 'post', '/employees/assignments', {
      employeeIds: [recent.employeeId],
      courseIds: [earlierCourse],
      message: '',
      sendEmail: false
    });
    await apiCall(admin, 'post', '/employees/assignments', {
      employeeIds: [eligible.employeeId],
      courseIds: [urgentCourse],
      dueDate: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      message: '',
      sendEmail: false
    });

    async function completeCourse(actor: Page, courseId: string, employeeId: string, daysAgo: number) {
      const [lesson] = await sql<{ id: string }[]>`SELECT id FROM lesson WHERE course_id = ${courseId}`;
      await actor.goto(`/courses/${courseId}/lessons/${lesson.id}`);
      await actor.getByTestId('lesson-mark-complete').click();
      const records = () => sql<{ id: string }[]>`
        SELECT r.id FROM course_completion_record r
        JOIN organizationmember om ON om.profile_id = r.profile_id AND om.organization_id = ${admin.organizationId}
        JOIN employee e ON e.member_id = om.id AND e.organization_id = om.organization_id
        WHERE r.course_id = ${courseId} AND e.id = ${employeeId}
      `;
      await expect.poll(records).toHaveLength(1);
      const [record] = await records();
      await sql`
        UPDATE course_completion_record
        SET completed_at = (((statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - ${daysAgo}::int)::timestamp
          AT TIME ZONE 'Asia/Ho_Chi_Minh')
        WHERE id = ${record.id}
      `;
      return record.id;
    }

    await activateLearner(page, eligible.token, eligibleCode, admin.organizationId);
    await activateLearner(recentPage, recent.token, recentCode, admin.organizationId);
    const earlierCompletion = await completeCourse(page, earlierCourse, eligible.employeeId, 20);
    await completeCourse(page, laterCourse, eligible.employeeId, 40);
    const revokedCompletion = await completeCourse(page, revokedCourse, eligible.employeeId, 45);
    await completeCourse(recentPage, earlierCourse, recent.employeeId, 13);
    await sql`UPDATE course_completion_record SET valid_until = statement_timestamp() + interval '1 day' WHERE id = ${earlierCompletion}`;
    await sql`
      INSERT INTO course_completion_record (course_id, group_member_id, profile_id, cycle_number, completed_at, reopened_at)
      SELECT course_id, group_member_id, profile_id, 2, completed_at, statement_timestamp()
      FROM course_completion_record WHERE id = ${revokedCompletion}
    `;

    const suggestion = page.getByTestId('learning-home-application-feedback');
    const recentResponse = recentPage.waitForResponse(suggestionFeed);
    await recentPage.goto('/lms');
    expect(await (await recentResponse).json()).toEqual({ success: true, data: null });
    await expect(recentPage.getByTestId('learning-home-focus')).toBeVisible();
    await expect(recentPage.getByTestId('learning-home-application-feedback')).toHaveCount(0);
    const spoofed = await recentPage.request.get(`${suggestionPath}?employeeId=${eligible.employeeId}`, { headers });
    expect(await spoofed.json()).toEqual({ success: true, data: null });

    const followUp = `/courses/${earlierCourse}/lessons#application-feedback`;
    const unavailable = recentPage.waitForResponse((response) => response.url().endsWith('/training-feedback/follow-up'));
    await recentPage.goto(followUp);
    expect(await (await unavailable).json()).toMatchObject({ data: { completionId: null, frequency: null } });
    await expect(recentPage.getByTestId('course-application-feedback')).toHaveCount(0);

    await page.goto(`${followUp}-invalid`);
    await expect(page.getByTestId('application-feedback-open')).toBeVisible();
    await expect(page.getByTestId('application-feedback-submit')).toHaveCount(0);

    const focus = page.getByTestId('learning-home-focus');
    const mandatoryHeading = page.getByRole('heading', { name: 'Đào tạo bắt buộc', exact: true });
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      const loaded = page.waitForResponse(suggestionFeed);
      await page.goto('/lms');
      const response = await loaded;
      expect(response.headers()['cache-control']).toContain('private, no-store');
      expect(await response.json()).toEqual({ success: true, data: { courseId: earlierCourse, title: earlierTitle } });
      await expect(focus.getByRole('heading')).toHaveText(urgentTitle);
      const next = focus.getByTestId('learning-continue');
      await expect(next).toHaveAttribute('href', `/courses/${urgentCourse}/lessons?next=true`);
      await expect(next).toHaveText('Học tiếp');
      await expect(suggestion).toHaveCount(1);
      await expect(suggestion).toContainText('Phản hồi về áp dụng kiến thức (tự nguyện)');
      await expect(suggestion).toContainText(earlierTitle);
      await expect(suggestion).toHaveAttribute('href', followUp);
      await expect(mandatoryHeading).toBeVisible();
      expect(await mandatoryHeading.evaluate((heading) => {
        const optional = document.querySelector('[data-testid="learning-home-application-feedback"]');
        return Boolean(optional && (heading.compareDocumentPosition(optional) & Node.DOCUMENT_POSITION_FOLLOWING));
      })).toBe(true);
      await expect.poll(() => next.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth &&
          element.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
      })).toBe(true);
      await capture(page, testInfo, `home-required-first-vi-${viewport.width}x${viewport.height}`);
      await suggestion.scrollIntoViewIfNeeded();
      expect(await suggestion.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
      await capture(page, testInfo, `home-application-follow-up-vi-${viewport.width}x${viewport.height}`);
    }

    await suggestion.click();
    await expect(page).toHaveURL(new URL(followUp, BASE_URL).href);
    const prompt = page.getByTestId('course-application-feedback');
    const submit = prompt.getByTestId('application-feedback-submit');
    await expect(prompt.getByText('Từ khi hoàn thành khóa học, khi có cơ hội, bạn đã áp dụng kiến thức vào công việc thường xuyên đến mức nào?')).toBeVisible();
    await expect(submit).toBeDisabled();
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      await prompt.scrollIntoViewIfNeeded();
      expect(await prompt.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
      await capture(page, testInfo, `home-opened-application-prompt-vi-${viewport.width}x${viewport.height}`);
    }
    await prompt.getByTestId('application-frequency-0').click();
    await submit.click();
    await expect(prompt.getByTestId('application-feedback-saved')).toBeVisible();

    const returned = page.waitForResponse(suggestionFeed);
    await page.goBack();
    expect(await (await returned).json()).toEqual({ success: true, data: { courseId: laterCourse, title: laterTitle } });
    await expect(page).toHaveURL(new URL('/lms', BASE_URL).href);
    await expect(suggestion).toHaveAttribute('href', `/courses/${laterCourse}/lessons#application-feedback`);
    await expect(focus.getByRole('heading')).toHaveText(urgentTitle);
    await suggestion.click();
    await expect(submit).toBeDisabled();
    await prompt.getByTestId('application-frequency-4').click();
    await submit.click();
    await expect(prompt.getByTestId('application-feedback-saved')).toBeVisible();

    const finished = page.waitForResponse(suggestionFeed);
    await page.goBack();
    expect(await (await finished).json()).toEqual({ success: true, data: null });
    await expect(suggestion).toHaveCount(0);
    await expect(focus.getByRole('heading')).toHaveText(urgentTitle);
  } finally {
    await Promise.all([sql.end(), admin.api.dispose(), recentPage.close()]);
  }
});
