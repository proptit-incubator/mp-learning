import { randomUUID } from 'node:crypto';
import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, signInAdmin, type AdminSession } from '../helpers/mp';

test('course staff verify one community answer and enrolled learners see the current verification', async ({
  page,
  browser
}) => {
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const staffPage = await browser.newPage({ baseURL: BASE_URL, viewport: { width: 390, height: 844 } });
  const clients: APIRequestContext[] = [];

  async function signInEmployee(prefix: string, roles: ('LND' | 'ADMIN')[] = []) {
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
    expect((await api.post('/api/auth/sign-in/email', { data: { email: code, password } })).ok()).toBe(true);
    const accountResponse = await api.get('/proxy/account');
    expect(accountResponse.ok()).toBe(true);
    const account: { profile: { id: string } } = await accountResponse.json();
    const session: AdminSession = { api, organizationId: admin.organizationId };
    return { employeeId: employee.employeeId, profileId: account.profile.id, session };
  }

  try {
    const staff = await signInEmployee('COMM-LND', ['LND']);
    const learner = await signInEmployee('COMM-EMP');
    const courseId = await createCourse(staff.session, `Chia sẻ kiến thức ${suffix}`);
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [courseId],
      employeeIds: [learner.employeeId],
      message: '',
      sendEmail: false
    });

    const slug = `verified-answer-${suffix.toLowerCase()}`;
    const title = `Câu hỏi kiểm thử ${suffix}`;
    const question = await apiCall<{ data: { id: number } }>(learner.session, 'post', '/community', {
      slug,
      title,
      body: '<p>Quy trình ghi nhận yêu cầu như thế nào?</p>',
      courseId,
      organizationId: admin.organizationId,
      authorProfileId: learner.profileId,
      votes: 0
    });
    const questionId = question.data.id;
    const firstText = `Ghi nhận yêu cầu vào sổ theo dõi ${suffix}`;
    const secondText = `Cập nhật trạng thái sau khi xử lý ${suffix}`;
    const first = await apiCall<{ data: { id: string } }>(staff.session, 'post', `/community/${questionId}/comment`, {
      body: `<p>${firstText}</p>`,
      authorProfileId: staff.profileId,
      votes: 0
    });
    const second = await apiCall<{ data: { id: string } }>(learner.session, 'post', `/community/${questionId}/comment`, {
      body: `<p>${secondText}</p>`,
      authorProfileId: learner.profileId,
      votes: 0
    });

    const detailPath = `/community/${slug}`;
    const verificationPath = `/community/${questionId}/verified-answer`;
    const headers = { 'cio-org-id': admin.organizationId };
    const badge = 'community-verified-answer';
    const mark = 'community-verify-answer';
    const clear = 'community-unverify-answer';
    const staffFirst = staffPage.getByTestId('community-answer').filter({ hasText: firstText });
    const staffSecond = staffPage.getByTestId('community-answer').filter({ hasText: secondText });
    const learnerFirst = page.getByTestId('community-answer').filter({ hasText: firstText });
    const learnerSecond = page.getByTestId('community-answer').filter({ hasText: secondText });

    async function expectLearnerVerification(answerId: string | null) {
      const result = await apiCall<{ data: { acceptedAnswerId: string | null; canVerifyAnswer: boolean } }>(
        learner.session,
        'get',
        detailPath
      );
      expect(result.data).toMatchObject({ acceptedAnswerId: answerId, canVerifyAnswer: false });
      await page.reload();
      await expect(learnerFirst).toBeVisible();
      await expect(learnerSecond).toBeVisible();
      await expect(page.getByTestId(badge)).toHaveCount(answerId ? 1 : 0);
      await expect(learnerFirst.getByTestId(badge)).toHaveCount(answerId === first.data.id ? 1 : 0);
      await expect(learnerSecond.getByTestId(badge)).toHaveCount(answerId === second.data.id ? 1 : 0);
      await expect(page.getByTestId(mark)).toHaveCount(0);
      await expect(page.getByTestId(clear)).toHaveCount(0);
    }

    await staffPage.context().addCookies((await staff.session.api.storageState()).cookies);
    await page.context().addCookies((await learner.session.api.storageState()).cookies);
    await page.setViewportSize({ width: 390, height: 844 });
    await staffPage.goto(detailPath);
    await page.goto(`/lms${detailPath}`);
    await expect(staffFirst.getByTestId(mark)).toBeVisible();
    await expect(staffSecond.getByTestId(mark)).toBeVisible();
    await expectLearnerVerification(null);

    await staffFirst.getByTestId(mark).click();
    await expect(staffFirst.getByTestId(badge)).toBeVisible();
    await expect(staffPage.getByTestId(badge)).toHaveCount(1);
    await expectLearnerVerification(first.data.id);

    const denied = await learner.session.api.put(`/proxy${verificationPath}`, {
      headers,
      data: { answerId: second.data.id }
    });
    expect(denied.status()).toBe(403);
    await expectLearnerVerification(first.data.id);

    staffPage.once('dialog', (dialog) => dialog.accept());
    await staffSecond.getByTestId(mark).click();
    await expect(staffSecond.getByTestId(badge)).toBeVisible();
    await expect(staffFirst.getByTestId(badge)).toHaveCount(0);
    await expectLearnerVerification(second.data.id);

    staffPage.once('dialog', (dialog) => dialog.accept());
    await staffSecond.getByTestId(clear).click();
    await expect(staffPage.getByTestId(badge)).toHaveCount(0);
    await expectLearnerVerification(null);

    await staffSecond.getByTestId(mark).click();
    await expect(staffSecond.getByTestId(badge)).toBeVisible();
    await expectLearnerVerification(second.data.id);
    const deleted = await learner.session.api.delete(`/proxy/community/${second.data.id}/comment`, { headers });
    expect(deleted.ok()).toBe(true);
    await staffPage.reload();
    await page.reload();
    await expect(staffFirst).toBeVisible();
    await expect(learnerFirst).toBeVisible();
    await expect(staffSecond).toHaveCount(0);
    await expect(learnerSecond).toHaveCount(0);
    await expect(staffPage.getByTestId(badge)).toHaveCount(0);
    await expect(page.getByTestId(badge)).toHaveCount(0);
    expect((await apiCall(learner.session, 'get', detailPath)).data).toMatchObject({ acceptedAnswerId: null });
    expect(await learnerFirst.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  } finally {
    await Promise.all([...clients.map((client) => client.dispose()), staffPage.close(), admin.api.dispose()]);
  }
});
