import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, database, signInAdmin } from '../helpers/mp';

type FeedbackMetrics = {
  eligible: number;
  answered: number;
  participation: number;
  meanUsefulness: number;
  meanConfidence: number;
};

type FeedbackReport = {
  data: {
    year: number;
    quarter: number;
    courses: Array<{ courseId: string; title: string; metrics: FeedbackMetrics | null }>;
  };
};

const reportPath = '/dash/learning-analytics/course-feedback';
const password = 'E2e-feedback-password-1';

async function activateAndSignIn(page: Page, token: string, employeeCode: string, destination: string) {
  await page.goto(`/activate?token=${token}`);
  await page.locator('#activation-password').fill(password);
  await page.locator('#activation-confirm').fill(password);
  await page.getByTestId('employee-activate').click();
  await expect(page.getByTestId('employee-activation-done')).toBeVisible();

  await page.goto(`/login?redirect=${encodeURIComponent(destination)}`);
  await page.getByTestId('auth-login-email').fill(employeeCode);
  await page.getByTestId('auth-login-password').fill(password);
  await page.getByTestId('auth-login-submit').click();
  await expect(page).toHaveURL(new URL(destination, BASE_URL).href);
}

async function expectNoIntroduction(panel: Locator) {
  await expect(panel.getByTestId('course-feedback-methodology')).toHaveCount(0);
  for (const text of [
    'Toàn tổ chức · Theo quý dương lịch tại Việt Nam',
    'Kết quả phản hồi sau đào tạo và phản hồi về áp dụng được ẩn độc lập',
    'Cách tính kết quả',
    'Chỉ tính lần hoàn thành hợp lệ gần nhất',
    'Phản hồi về việc áp dụng tính theo lần hoàn thành gần nhất'
  ]) {
    await expect(panel).not.toContainText(text);
  }
}

test('organization course feedback protects small cohorts and uses the latest completion in each Vietnam quarter', async ({
  page,
  browser
}) => {
  const suffix = randomUUID().slice(0, 8);
  const admin = await signInAdmin();
  const sql = database();
  const reviewer = await browser.newPage({ baseURL: BASE_URL, locale: 'vi-VN', viewport: { width: 390, height: 844 } });
  const employee = await browser.newPage({ baseURL: BASE_URL, viewport: { width: 390, height: 844 } });
  const headers = { 'cio-org-id': admin.organizationId };

  try {
    const smallTitle = `Đào tạo bốn ${suffix}`;
    const largeTitle = `Đào tạo năm ${suffix}`;
    const smallCourse = await createCourse(admin, smallTitle);
    const largeCourse = await createCourse(admin, largeTitle);
    const lndCode = `FB-LND-${suffix}`;
    const employeeCode = `FB-EMP-${suffix}`;
    const lndAccount = await createEmployee(admin, {
      code: lndCode,
      name: 'Feedback L&D',
      email: `${lndCode}@e2e.test`,
      roles: ['LND']
    });
    const employeeAccount = await createEmployee(admin, {
      code: employeeCode,
      name: 'Feedback employee',
      email: `${employeeCode}@e2e.test`
    });

    const [boundary] = await sql<{ start: string; end: string; year: number; quarter: number }[]>`
      WITH q AS (SELECT date_trunc('quarter', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AS end_local)
      SELECT ((end_local - interval '3 months') AT TIME ZONE 'Asia/Ho_Chi_Minh')::text AS start,
        (end_local AT TIME ZONE 'Asia/Ho_Chi_Minh')::text AS end,
        EXTRACT(YEAR FROM end_local - interval '3 months')::int AS year,
        EXTRACT(QUARTER FROM end_local - interval '3 months')::int AS quarter
      FROM q
    `;

    await sql.begin(async (transaction) => {
      const profiles: string[] = [];
      for (let index = 0; index < 8; index++) {
        const profileId = randomUUID();
        const code = `FB-${suffix}-${index}`.toUpperCase();
        const email = `${code}@e2e.test`.toLowerCase();
        profiles.push(profileId);
        await transaction`INSERT INTO "user" (id, name, email, email_verified) VALUES (${profileId}, ${code}, ${email}, true)`;
        await transaction`INSERT INTO profile (id, fullname, username, email) VALUES (${profileId}, ${code}, ${code}, ${email})`;
        const [member] = await transaction<{ id: string }[]>`
          INSERT INTO organizationmember (organization_id, role_id, profile_id, email, status)
          VALUES (${admin.organizationId}, 3, ${profileId}, ${email}, 'ACTIVE') RETURNING id
        `;
        await transaction`
          INSERT INTO employee (organization_id, member_id, employee_code, fullname, email, status)
          VALUES (${admin.organizationId}, ${member.id}, ${code}, ${code}, ${email}, 'ACTIVE')
        `;
      }

      async function completion(
        courseId: string,
        profileId: string,
        cycle: number,
        completedAt: string,
        rating: [number, number] | null,
        reopened = false
      ) {
        const [record] = await transaction<{ id: string }[]>`
          INSERT INTO course_completion_record (course_id, group_member_id, profile_id, cycle_number, completed_at, reopened_at)
          SELECT c.id, gm.id, ${profileId}, ${cycle}, ${completedAt}::timestamptz,
            CASE WHEN ${reopened} THEN ${completedAt}::timestamptz END
          FROM course c JOIN groupmember gm ON gm.group_id = c.group_id AND gm.profile_id = ${profileId}
          WHERE c.id = ${courseId} RETURNING id
        `;
        if (rating) {
          await transaction`
            INSERT INTO course_training_feedback (completion_id, usefulness, confidence)
            VALUES (${record.id}, ${rating[0]}, ${rating[1]})
          `;
        }
      }

      const later = new Date(new Date(boundary.start).getTime() + 86_400_000).toISOString();
      for (const courseId of [smallCourse, largeCourse]) {
        for (const profileId of profiles) {
          await transaction`
            INSERT INTO groupmember (group_id, role_id, profile_id)
            SELECT group_id, 3, ${profileId} FROM course WHERE id = ${courseId}
          `;
        }
        const answered = courseId === smallCourse ? 4 : 5;
        for (const profileId of profiles.slice(0, answered)) {
          await completion(courseId, profileId, 1, boundary.start, [4, 2]);
        }
        await completion(courseId, profiles[5], 1, boundary.start, [1, 5]);
        await completion(courseId, profiles[5], 2, later, null);
        await completion(courseId, profiles[6], 1, boundary.start, [1, 5], true);
        await completion(courseId, profiles[7], 1, boundary.end, [1, 5]);
      }
    });

    const response = await admin.api.get(`/proxy${reportPath}?quarterOffset=1`, { headers });
    expect(response.ok()).toBe(true);
    expect(response.headers()['cache-control']).toContain('private, no-store');
    const report: FeedbackReport = await response.json();
    expect(report.data).toMatchObject({ year: boundary.year, quarter: boundary.quarter });
    expect(report.data.courses.find((course) => course.courseId === smallCourse)).toEqual({
      courseId: smallCourse,
      title: smallTitle,
      metrics: null,
      application: null
    });
    expect(report.data.courses.find((course) => course.courseId === largeCourse)).toEqual({
      courseId: largeCourse,
      title: largeTitle,
      metrics: { eligible: 6, answered: 5, participation: 83.3, meanUsefulness: 4, meanConfidence: 2 },
      application: null
    });

    const current = await apiCall<FeedbackReport>(admin, 'get', `${reportPath}?quarterOffset=0`);
    expect(current.data.courses.find((course) => course.courseId === largeCourse)?.metrics).toBeNull();
    const emptyQuarter = await apiCall<FeedbackReport>(admin, 'get', `${reportPath}?quarterOffset=3`);
    expect(emptyQuarter.data.courses).toHaveLength(0);
    for (const query of ['quarterOffset=4', 'quarterOffset=1&departmentId=none', `quarterOffset=1&courseId=${largeCourse}`]) {
      const invalid = await admin.api.get(`/proxy${reportPath}?${query}`, { headers });
      expect(invalid.status()).toBe(400);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    const { cookies } = await admin.api.storageState();
    await page.context().addCookies(cookies);
    await page.goto('/lms/analytics');
    await activateAndSignIn(reviewer, lndAccount.token, lndCode, '/lms/analytics');
    await apiCall({ api: reviewer.request, organizationId: admin.organizationId }, 'put', '/account/profile', { locale: 'vi' });
    await reviewer.context().addCookies([{ name: 'classroomio_locale', value: 'vi', url: BASE_URL }]);
    await reviewer.evaluate(() => localStorage.setItem('classroomio_locale', 'vi'));
    await reviewer.reload();

    for (const viewer of [page, reviewer]) {
      const panel = viewer.getByTestId('course-feedback-report');
      await expect(panel).toBeVisible();
      await panel.getByTestId('course-feedback-quarter').click();
      await viewer.getByTestId('course-feedback-quarter-1').click();
      const small = panel.getByTestId('course-feedback-row').filter({ hasText: smallTitle });
      const large = panel.getByTestId('course-feedback-row').filter({ hasText: largeTitle });
      await expect(small.getByTestId('course-feedback-suppressed')).toBeVisible();
      await expect(small.getByTestId('course-feedback-eligible')).toHaveCount(0);
      await expect(small.getByTestId('course-feedback-participation')).toHaveCount(0);
      await expect(small.getByTestId('course-feedback-usefulness')).toHaveCount(0);
      await expect(large.getByTestId('course-feedback-eligible')).toHaveText('6');
      await expect(large.getByTestId('course-feedback-answered')).toHaveText('(5/6)');
      await expect(large.getByTestId('course-feedback-participation')).toContainText(/83[,.]3%/);
      await expect(large.getByTestId('course-feedback-usefulness')).toHaveText('4/5');
      await expect(large.getByTestId('course-feedback-confidence')).toHaveText('2/5');
      expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    }

    const panel = reviewer.getByTestId('course-feedback-report');
    const search = panel.getByTestId('course-feedback-search');
    const rows = panel.getByTestId('course-feedback-row');
    const small = rows.filter({ hasText: smallTitle });
    const large = rows.filter({ hasText: largeTitle });
    const quarter = panel.getByTestId('course-feedback-quarter');
    const refresh = panel.getByRole('button', { name: 'Làm mới phản hồi', exact: true });
    const searchCount = panel.getByTestId('course-feedback-search-count');
    const largeQuery = `DAO TAO NAM ${suffix}`;

    await expect(panel.getByRole('heading', { name: 'Phản hồi sau đào tạo', exact: true })).toBeVisible();
    await expect(quarter).toHaveText('Quý trước');
    await expect(quarter).toHaveAccessibleName('Quý phản hồi');
    await expect(refresh).toBeEnabled();
    await expect(search).toHaveAccessibleName('Tìm theo tên khóa học');
    await expectNoIntroduction(panel);

    await search.fill(largeQuery);
    await expect(rows).toHaveCount(1);
    await expect(searchCount).toHaveText(/^1 \/ \d+/);
    await expect(large.getByTestId('course-feedback-answered')).toHaveText('(5/6)');
    await expect(small).toHaveCount(0);

    await panel.getByTestId('course-feedback-quarter').click();
    await reviewer.getByTestId('course-feedback-quarter-0').click();
    await expect(panel.getByTestId('course-feedback-period')).toContainText(`${current.data.quarter} / ${current.data.year}`);
    await expect(search).toHaveValue(largeQuery);
    await expect(rows).toHaveCount(1);
    await expect(large.getByTestId('course-feedback-suppressed')).toBeVisible();
    await expect(large.getByTestId('course-feedback-eligible')).toHaveCount(0);

    await panel.getByTestId('course-feedback-quarter').click();
    await reviewer.getByTestId('course-feedback-quarter-1').click();
    await expect(panel.getByTestId('course-feedback-period')).toContainText(`${boundary.quarter} / ${boundary.year}`);
    await expect(search).toHaveValue(largeQuery);
    await expect(large.getByTestId('course-feedback-answered')).toHaveText('(5/6)');

    await search.fill(`no-matching-course-${suffix}`);
    await expect(rows).toHaveCount(0);
    await expect(searchCount).toHaveText(/^0 \/ \d+/);
    await expect(panel.getByTestId('course-feedback-no-matches')).toBeVisible();
    await expect(panel.getByTestId('course-feedback-empty')).toHaveCount(0);
    await panel.getByTestId('course-feedback-search-clear').press('Enter');
    await expect(search).toHaveValue('');
    await expect(search).toBeFocused();
    await expect(small).toBeVisible();
    await expect(large).toBeVisible();

    await search.fill(`DAO TAO BON ${suffix}`);
    await expect(rows).toHaveCount(1);
    await expect(small.getByTestId('course-feedback-suppressed')).toHaveText(
      'Ẩn kết quả để bảo vệ quyền riêng tư (chưa đủ năm học viên phản hồi).'
    );
    await expect(small.getByTestId('course-application-suppressed')).toHaveText('Ẩn kết quả cho đến khi có năm học viên phản hồi.');
    await expect(small.getByTestId('course-feedback-eligible')).toHaveCount(0);
    await expect(small.getByTestId('course-application-participation')).toHaveCount(0);
    expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);

    await reviewer.setViewportSize({ width: 1440, height: 900 });
    await search.fill(suffix);
    await expect(rows).toHaveCount(2);
    await expect(small.getByTestId('course-feedback-suppressed')).toBeVisible();
    await expect(large.getByTestId('course-feedback-answered')).toHaveText('(5/6)');
    expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await expectNoIntroduction(panel);

    await quarter.click();
    await reviewer.getByTestId('course-feedback-quarter-3').click();
    const empty = panel.getByTestId('course-feedback-empty');
    await expect(quarter).toHaveText('Ba quý trước');
    await expect(panel.getByTestId('course-feedback-period')).toHaveText(`Quý ${emptyQuarter.data.quarter} / ${emptyQuarter.data.year}`);
    await expect(empty).toHaveText('Không có lượt hoàn thành khóa học hợp lệ trong quý này.');
    await expect(rows).toHaveCount(0);
    await expect(search).toHaveCount(0);
    await expect(panel.getByTestId('course-feedback-no-matches')).toHaveCount(0);
    await expect(panel.getByTestId('course-feedback-suppressed')).toHaveCount(0);
    await expect(panel.getByTestId('course-application-suppressed')).toHaveCount(0);

    const refreshed = reviewer.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === `/proxy${reportPath}` && url.searchParams.get('quarterOffset') === '3';
    });
    await refresh.click();
    expect((await refreshed).ok()).toBe(true);
    await expect(empty).toBeVisible();

    for (const viewport of [
      { width: 390, height: 844 },
      { width: 1440, height: 900 }
    ]) {
      await reviewer.setViewportSize(viewport);
      await expectNoIntroduction(panel);
      expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
      await panel.scrollIntoViewIfNeeded();
      await expect(panel).toBeInViewport({ ratio: 1 });
      await expect(quarter).toBeInViewport({ ratio: 1 });
      await expect(refresh).toBeInViewport({ ratio: 1 });
      await expect(empty).toBeInViewport({ ratio: 1 });
      if (process.env.MP_UX_SCREENSHOTS === '1') {
        await test.info().attach(`course-feedback-empty-${viewport.width}x${viewport.height}`, {
          body: await reviewer.screenshot({ animations: 'disabled' }),
          contentType: 'image/png'
        });
      }
    }

    await activateAndSignIn(employee, employeeAccount.token, employeeCode, '/lms/mylearning');
    const denied = await employee.request.get(`/proxy${reportPath}?quarterOffset=1`, { headers });
    expect(denied.status()).toBe(403);
  } finally {
    await Promise.all([sql.end(), admin.api.dispose(), reviewer.close(), employee.close()]);
  }
});
