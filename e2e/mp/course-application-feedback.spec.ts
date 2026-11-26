import { randomUUID } from 'node:crypto';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, database, signInAdmin } from '../helpers/mp';

const password = 'E2e-application-password-1';
const reportPath = '/dash/learning-analytics/course-feedback';

type ApplicationReport = {
  data: {
    courses: Array<{
      courseId: string;
      metrics: { answered: number } | null;
      application: { eligible: number; answered: number; participation: number; appliedRate: number | null } | null;
    }>;
  };
};

async function activateAndSignIn(page: Page, token: string, code: string, destination: string) {
  await page.goto(`/activate?token=${token}`);
  await page.locator('#activation-password').fill(password);
  await page.locator('#activation-confirm').fill(password);
  await page.getByTestId('employee-activate').click();
  await expect(page.getByTestId('employee-activation-done')).toBeVisible();
  await page.goto(`/login?redirect=${encodeURIComponent(destination)}`);
  await page.getByTestId('auth-login-email').fill(code);
  await page.getByTestId('auth-login-password').fill(password);
  await page.getByTestId('auth-login-submit').click();
  await expect(page).toHaveURL(new URL(destination, BASE_URL).href);
}

async function capture(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
}

test('course application follow-up respects Vietnam days, completion cycles and independent report privacy', async ({
  page,
  browser
}, testInfo) => {
  test.setTimeout(180_000);
  const suffix = randomUUID().slice(0, 8);
  const admin = await signInAdmin();
  const sql = database();
  const reviewer = await browser.newPage({ baseURL: BASE_URL, viewport: { width: 1440, height: 900 } });
  const headers = { 'cio-org-id': admin.organizationId, Origin: BASE_URL };

  try {
    const title = `Áp dụng CSKH ${suffix}`;
    const smallTitle = `Áp dụng telesales ${suffix}`;
    const courseId = await createCourse(admin, title);
    const smallCourseId = await createCourse(admin, smallTitle);
    const code = `AP-${suffix}`;
    const reviewerCode = `AP-LND-${suffix}`;
    const learner = await createEmployee(admin, { code, name: 'Học viên kiểm thử', email: `${code}@e2e.test` });
    const lnd = await createEmployee(admin, {
      code: reviewerCode,
      name: 'L&D kiểm thử',
      email: `${reviewerCode}@e2e.test`,
      roles: ['LND']
    });
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [courseId],
      employeeIds: [learner.employeeId],
      message: '',
      sendEmail: false
    });

    const coursePage = `/courses/${courseId}/lessons`;
    const immediatePath = `/proxy/course/${courseId}/training-feedback`;
    const followUpPath = `${immediatePath}/follow-up`;
    const [lesson] = await sql<{ id: string }[]>`SELECT id FROM lesson WHERE course_id = ${courseId}`;
    await page.setViewportSize({ width: 390, height: 844 });
    await activateAndSignIn(page, learner.token, code, '/lms/mylearning');
    await page.goto(`${coursePage}/${lesson.id}`);
    await page.getByTestId('lesson-mark-complete').click();
    const completionRecords = () => sql<{ id: string; profile_id: string; group_member_id: string }[]>`
      SELECT r.id, r.profile_id, r.group_member_id
      FROM course_completion_record r
      JOIN organizationmember om ON om.profile_id = r.profile_id AND om.organization_id = ${admin.organizationId}
      JOIN employee e ON e.member_id = om.id
      WHERE r.course_id = ${courseId} AND e.id = ${learner.employeeId}
      ORDER BY r.cycle_number DESC
    `;
    await expect.poll(completionRecords).toHaveLength(1);
    const [completion] = await completionRecords();
    const getFollowUp = () => page.request.get(followUpPath, { headers });
    const submit = (frequency: number, completionId = completion.id) =>
      page.request.put(followUpPath, { headers, data: { completionId, frequency } });

    const immediate = await page.request.put(immediatePath, { headers, data: { usefulness: 4, confidence: 3 } });
    expect(immediate.ok()).toBe(true);
    const immediateBefore = await immediate.json();
    const [dates] = await sql<{ day13: string; day14: string; day45: string; day46: string; quarter_offset: number }[]>`
      WITH local_dates AS (
        SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today
      ), boundaries AS (
        SELECT today, ((today - 13)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') AS day13,
          ((today - 45)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') AS day45
        FROM local_dates
      )
      SELECT day13::text, (day13 - interval '1 second')::text AS day14,
        day45::text, (day45 - interval '1 second')::text AS day46,
        CASE WHEN date_trunc('quarter', today::timestamp) = date_trunc('quarter', (today - 14)::timestamp)
          THEN 0 ELSE 1 END AS quarter_offset
      FROM boundaries
    `;
    async function completionDate(completedAt: string) {
      await sql`UPDATE course_completion_record SET completed_at = ${completedAt}::timestamptz WHERE id = ${completion.id}`;
    }

    await completionDate(dates.day13);
    expect(await (await getFollowUp()).json()).toMatchObject({ data: { completionId: null, frequency: null } });
    expect((await submit(0)).status()).toBe(409);
    const initialRead = page.waitForResponse((response) => response.url().endsWith('/training-feedback/follow-up'));
    await page.goto(coursePage);
    await initialRead;
    await expect(page.getByTestId('course-application-feedback')).toHaveCount(0);

    await completionDate(dates.day45);
    expect(await (await getFollowUp()).json()).toMatchObject({ data: { completionId: completion.id, frequency: null } });
    await completionDate(dates.day46);
    expect(await (await getFollowUp()).json()).toMatchObject({ data: { completionId: null, frequency: null } });
    expect((await submit(5)).status()).toBe(409);
    await completionDate(dates.day14);
    expect(await (await getFollowUp()).json()).toMatchObject({ data: { completionId: completion.id, frequency: null } });
    expect((await submit(5, randomUUID())).status()).toBe(409);

    await sql`UPDATE course_completion_record SET valid_until = now() - interval '1 second' WHERE id = ${completion.id}`;
    expect(await (await getFollowUp()).json()).toMatchObject({ data: { completionId: null, frequency: null } });
    expect((await submit(5)).status()).toBe(409);
    await sql`UPDATE course_completion_record SET valid_until = NULL WHERE id = ${completion.id}`;
    const deniedStaff = await admin.api.put(followUpPath, { headers, data: { completionId: completion.id, frequency: 5 } });
    expect(deniedStaff.status()).toBe(404);
    expect((await page.request.get(`/proxy/course/${smallCourseId}/training-feedback/follow-up`, { headers })).status()).toBe(404);
    expect((await page.request.get(`/proxy${reportPath}?quarterOffset=0`, { headers })).status()).toBe(403);
    const foreignOrg = await page.request.get(followUpPath, { headers: { ...headers, 'cio-org-id': randomUUID() } });
    expect(foreignOrg.status()).toBe(404);
    expect(await foreignOrg.json()).toMatchObject({ success: false, code: 'ORGANIZATION_NOT_FOUND' });

    const progressPath = `/proxy/course/${courseId}/progress?profileId=${completion.profile_id}`;
    const progressBefore = await (await page.request.get(progressPath, { headers })).json();
    await page.reload();
    const prompt = page.getByTestId('course-application-feedback');
    await expect(prompt).toBeVisible();
    await prompt.getByTestId('application-feedback-open').click();
    const submitButton = prompt.getByTestId('application-feedback-submit');
    await expect(submitButton).toBeDisabled();
    const noOpportunity = prompt.getByTestId('application-frequency-0');
    const notApplied = prompt.getByTestId('application-frequency-1');
    await expect(noOpportunity).toHaveAccessibleName('Chưa có cơ hội áp dụng');
    await expect(notApplied).toHaveAccessibleName('Đã có cơ hội nhưng chưa áp dụng');
    await noOpportunity.click();
    await expect(noOpportunity).toBeChecked();
    await expect(submitButton).toBeEnabled();
    await prompt.scrollIntoViewIfNeeded();
    expect(await prompt.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await capture(page, testInfo, 'application-follow-up-phone-390x844');
    await page.setViewportSize({ width: 1440, height: 900 });
    await prompt.scrollIntoViewIfNeeded();
    await capture(page, testInfo, 'application-follow-up-desktop-1440x900');
    await submitButton.click();
    await expect(prompt.getByTestId('application-feedback-saved')).toBeVisible();
    const [same, different] = await Promise.all([submit(0), submit(5)]);
    expect(same.ok()).toBe(true);
    expect(await same.json()).toMatchObject({ data: { completionId: completion.id, frequency: 0 } });
    expect(different.status()).toBe(409);
    await page.reload();
    await expect(prompt.getByTestId('application-feedback-saved')).toBeVisible();
    expect(await (await page.request.get(immediatePath, { headers })).json()).toEqual(immediateBefore);
    expect(await (await page.request.get(progressPath, { headers })).json()).toEqual(progressBefore);
    expect(await sql`SELECT frequency FROM course_application_feedback WHERE completion_id = ${completion.id}`).toEqual([
      { frequency: 0 }
    ]);

    await sql.begin(async (transaction) => {
      for (let index = 0; index < 11; index++) {
        const profileId = randomUUID();
        const syntheticCode = `AP-${suffix}-${index}`.toUpperCase();
        const email = `${syntheticCode.toLowerCase()}@e2e.test`;
        await transaction`INSERT INTO "user" (id, name, email, email_verified) VALUES (${profileId}, ${syntheticCode}, ${email}, true)`;
        await transaction`INSERT INTO profile (id, fullname, username, email) VALUES (${profileId}, ${syntheticCode}, ${syntheticCode}, ${email})`;
        const [member] = await transaction<{ id: string }[]>`
          INSERT INTO organizationmember (organization_id, role_id, profile_id, email, status)
          VALUES (${admin.organizationId}, 3, ${profileId}, ${email}, 'ACTIVE') RETURNING id
        `;
        const [employee] = await transaction<{ id: string }[]>`
          INSERT INTO employee (organization_id, member_id, employee_code, fullname, email, status)
          VALUES (${admin.organizationId}, ${member.id}, ${syntheticCode}, ${syntheticCode}, ${email}, 'ACTIVE') RETURNING id
        `;
        for (const targetCourse of [courseId, smallCourseId]) {
          const [groupMember] = await transaction<{ id: string }[]>`
            INSERT INTO groupmember (group_id, role_id, profile_id)
            SELECT group_id, 3, ${profileId} FROM course WHERE id = ${targetCourse} RETURNING id
          `;
          await transaction`
            INSERT INTO course_enrollment (course_id, employee_id, kind, created_at)
            VALUES (${targetCourse}, ${employee.id}, 'ASSIGNED', ${dates.day14}::timestamptz)
          `;
          const [record] = await transaction<{ id: string }[]>`
            INSERT INTO course_completion_record (course_id, group_member_id, profile_id, cycle_number, completed_at)
            VALUES (${targetCourse}, ${groupMember.id}, ${profileId}, 1, ${dates.day14}::timestamptz) RETURNING id
          `;
          if (index < (targetCourse === courseId ? 3 : 5)) {
            await transaction`INSERT INTO course_training_feedback (completion_id, usefulness, confidence) VALUES (${record.id}, 4, 3)`;
          }
          if (index < (targetCourse === courseId ? 10 : 4)) {
            const frequency = index < 5 ? 4 : 1;
            await transaction`INSERT INTO course_application_feedback (completion_id, frequency) VALUES (${record.id}, ${frequency})`;
          }
        }
      }
    });

    const quarterOffset = dates.quarter_offset;
    const report = await apiCall<ApplicationReport>(admin, 'get', `${reportPath}?quarterOffset=${quarterOffset}`);
    expect(report.data.courses.find((row) => row.courseId === courseId)).toEqual({
      courseId,
      title,
      metrics: null,
      application: { eligible: 12, answered: 11, participation: 91.7, appliedRate: 45.5 }
    });
    expect(report.data.courses.find((row) => row.courseId === smallCourseId)).toMatchObject({
      metrics: { answered: 5 },
      application: null
    });
    await activateAndSignIn(reviewer, lnd.token, reviewerCode, '/lms/analytics');
    const panel = reviewer.getByTestId('course-feedback-report');
    await expect(panel).toBeVisible();
    if (quarterOffset !== 0) {
      await panel.getByTestId('course-feedback-quarter').click();
      await reviewer.getByTestId(`course-feedback-quarter-${quarterOffset}`).click();
    }
    const large = panel.getByTestId('course-feedback-row').filter({ hasText: title });
    const small = panel.getByTestId('course-feedback-row').filter({ hasText: smallTitle });
    await expect(large.getByTestId('course-feedback-suppressed')).toBeVisible();
    await expect(large.getByTestId('course-application-participation')).toContainText(/91[,.]7%/);
    await expect(large.getByTestId('course-application-rate')).toContainText(/45[,.]5%/);
    await expect(small.getByTestId('course-application-suppressed')).toBeVisible();
    await expect(small.getByTestId('course-feedback-answered')).toBeVisible();
    await large.scrollIntoViewIfNeeded();
    await capture(reviewer, testInfo, 'application-report-desktop-1440x900');
    await reviewer.setViewportSize({ width: 390, height: 844 });
    await large.scrollIntoViewIfNeeded();
    expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await capture(reviewer, testInfo, 'application-report-phone-390x844');

    await sql`UPDATE course_completion_record SET reopened_at = now() WHERE id = ${completion.id}`;
    expect(await (await getFollowUp()).json()).toMatchObject({ data: { completionId: null, frequency: null } });
    expect((await submit(0)).status()).toBe(409);
    const [renewal] = await sql<{ id: string }[]>`
      INSERT INTO course_completion_record (course_id, group_member_id, profile_id, cycle_number, completed_at)
      VALUES (${courseId}, ${completion.group_member_id}, ${completion.profile_id}, 2, ${dates.day14}::timestamptz) RETURNING id
    `;
    expect(await (await getFollowUp()).json()).toMatchObject({ data: { completionId: renewal.id, frequency: null } });
    expect((await submit(5)).status()).toBe(409);
    expect((await submit(5, renewal.id)).ok()).toBe(true);
    expect(await sql`SELECT frequency FROM course_application_feedback WHERE completion_id = ${completion.id}`).toEqual([
      { frequency: 0 }
    ]);
    const renewedReport = await apiCall<ApplicationReport>(admin, 'get', `${reportPath}?quarterOffset=${quarterOffset}`);
    expect(renewedReport.data.courses.find((row) => row.courseId === courseId)?.application).toEqual({
      eligible: 12,
      answered: 11,
      participation: 91.7,
      appliedRate: 54.5
    });
  } finally {
    await Promise.all([sql.end(), admin.api.dispose(), reviewer.close()]);
  }
});
