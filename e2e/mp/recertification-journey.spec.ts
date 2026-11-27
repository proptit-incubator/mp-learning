import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, database, signInAdmin } from '../helpers/mp';

const password = 'E2e-renewal-password-1';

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

type CertificateRow = {
  id: string;
  code: string;
  employeeId: string;
  profileId: string;
  cycleNumber: number;
  state: 'valid' | 'expired' | 'expiring' | 'revoked';
};

test('a CSKH employee earns a new certificate by retaking required training on mobile', async ({
  page,
  browser
}, info) => {
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const employeeCode = `RENEW-${suffix}`;
  const reviewerCode = `LND-${suffix}`;
  const pathTitle = `Chuẩn nghiệp vụ CSKH ${suffix}`;
  const courseTitle = `Quy trình xác minh khách hàng ${suffix}`;
  const admin = await signInAdmin();
  const sql = database();
  const reviewer = await browser.newPage({ baseURL: BASE_URL, viewport: { width: 1280, height: 900 } });
  const verifier = await browser.newPage({ baseURL: BASE_URL });

  try {
    const learner = await createEmployee(admin, {
      code: employeeCode,
      name: 'Nhân viên CSKH thử nghiệm',
      email: `${employeeCode.toLowerCase()}@e2e.test`
    });
    const reviewerAccount = await createEmployee(admin, {
      code: reviewerCode,
      name: 'L&D thử nghiệm',
      email: `${reviewerCode.toLowerCase()}@e2e.test`,
      roles: ['LND']
    });
    const role = await apiCall<{ data: { id: string } }>(admin, 'post', '/employees/job-roles', {
      name: `CSKH ${suffix}`
    });
    await apiCall(admin, 'put', `/employees/job-roles/${role.data.id}/employees`, { add: [learner.employeeId] });
    const courseId = await createCourse(admin, courseTitle);
    await apiCall(admin, 'put', `/course/${courseId}`, { recertificationMonths: 12 });
    const path = await apiCall<{ data: { id: string } }>(admin, 'post', '/learning-paths', {
      title: pathTitle,
      courses: [{ courseId, required: true }]
    });
    await apiCall(admin, 'post', `/learning-paths/${path.data.id}/assign`, { employeeIds: [learner.employeeId] });

    await page.setViewportSize({ width: 390, height: 844 });
    await activateAndSignIn(page, learner.token, employeeCode, '/lms/mylearning');
    await apiCall(
      { api: page.request, organizationId: admin.organizationId },
      'put',
      '/organization/member/email-notifications',
      {
        courseCompletion: false,
        cohortReminder: false
      }
    );
    await activateAndSignIn(reviewer, reviewerAccount.token, reviewerCode, '/lms/employees');
    await reviewer.getByTestId('employee-tab-learning-paths').click();
    await reviewer.getByTestId('learning-path-report-select').selectOption({ value: path.data.id });

    const pathCard = page.getByTestId('assigned-learning-path').filter({ hasText: pathTitle });
    const reportRow = reviewer.getByTestId('learning-path-report-row').filter({ hasText: employeeCode });
    const markComplete = page.getByTestId('lesson-mark-complete');
    const verifyResult = verifier.getByTestId('certificate-verify-result');
    const expectReportState = async (state: 'active' | 'renewing' | 'completed') => {
      await reviewer.getByTestId('learning-path-load-report').click();
      await expect(reportRow).toHaveAttribute('data-state', state);
    };
    const listCertificates = async () => {
      const result = await apiCall<{ data: { rows: CertificateRow[] } }>(
        { api: reviewer.request, organizationId: admin.organizationId },
        'get',
        `/certificate/register?courseId=${courseId}&search=${encodeURIComponent(employeeCode)}`
      );
      return result.data.rows.sort((left, right) => left.cycleNumber - right.cycleNumber);
    };

    const firstCertificate = await test.step('Complete training and verify the first certificate', async () => {
      await expect(pathCard).toHaveAttribute('data-state', 'active');
      await expectReportState('active');
      // A readable legacy course may lack an eligible MPT employee enrollment.
      // Simulate the actual RPC's 404 and verify that regular learning still opens.
      const renewalUrl = `**/proxy/course/${courseId}/recertification`;
      await page.route(renewalUrl, (route) =>
        route.fulfill({
          status: 404,
          json: { success: false, code: 'COURSE_NOT_FOUND', error: 'Course not found' }
        })
      );
      await Promise.all([
        page.waitForResponse(
          (response) => response.url().endsWith(`/course/${courseId}/recertification`) && response.status() === 404
        ),
        pathCard.getByTestId('learning-path-continue').click()
      ]);
      await expect(markComplete).toBeVisible();
      await page.unroute(renewalUrl);
      await markComplete.click();
      await expect(markComplete).toHaveCount(0);
      await expect
        .poll(listCertificates)
        .toMatchObject([{ employeeId: learner.employeeId, cycleNumber: 1, state: 'valid' }]);
      const [certificate] = await listCertificates();

      await page.goto('/lms/mylearning');
      await expect(pathCard).toHaveAttribute('data-state', 'completed');
      await expectReportState('completed');
      await verifier.goto(`/verify/${certificate.code}`);
      await expect(verifyResult).toHaveAttribute('data-state', 'valid');
      await page.goto('/lms/certificates');
      await page.getByTestId('certificate-filter-valid').click();
      const walletCard = page.getByTestId('certificate-wallet-card').filter({ hasText: courseTitle });
      await expect(walletCard).toHaveAttribute('data-state', 'valid');
      await expect(walletCard.getByRole('link')).toHaveAttribute('href', `/courses/${courseId}/certificates`);
      await page.goto('/lms/mylearning');
      return certificate;
    });

    await test.step('Show the expiring certificate and reset wallet filters on mobile', async () => {
      const expiringIssues = await sql`
        update course_certificate_issue set expires_at = now() + interval '7 days'
        where id = ${firstCertificate.id} and course_id = ${courseId}
          and profile_id = ${firstCertificate.profileId} and cycle_number = 1
        returning id
      `;
      expect(expiringIssues).toHaveLength(1);

      await page.setViewportSize({ width: 360, height: 844 });
      await page.goto('/lms/certificates');
      const walletCard = page.getByTestId('certificate-wallet-card').filter({ hasText: courseTitle });
      const expiringFilter = page.getByTestId('certificate-filter-expiring');
      const resultCount = page.getByTestId('certificate-result-count');
      const search = page.getByTestId('certificate-search').getByRole('textbox');
      await expect(expiringFilter).toHaveText(/\(1\)$/);
      await expiringFilter.click();
      await search.fill('Quy trinh xac minh');
      await expect(resultCount).toHaveText(/^(Showing 1 of 1 certificates|Hiển thị 1 trên 1 chứng chỉ)$/);
      await expect(walletCard).toHaveAttribute('data-state', 'expiring');
      await expect(walletCard.getByTestId('certificate-expiring-next-step')).toBeVisible();
      await expect(walletCard.getByRole('link')).toHaveCount(1);
      await expect(walletCard.getByRole('link')).toHaveAttribute('href', `/courses/${courseId}/certificates`);
      expect(await walletCard.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
      expect(await expiringFilter.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(
        1
      );

      await search.fill('no-matching-certificate');
      await expect(resultCount).toHaveText(/^(Showing 0 of 1 certificates|Hiển thị 0 trên 1 chứng chỉ)$/);
      await expect(walletCard).toHaveCount(0);
      await page.getByTestId('certificate-reset-filters').click();
      await expect(search).toHaveValue('');
      await expect(page.getByTestId('certificate-filter-all')).toHaveAttribute('aria-pressed', 'true');
      await expect(walletCard).toHaveAttribute('data-state', 'expiring');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/lms/mylearning');
    });

    const expiredCycleId = await test.step('Expire the first cycle and certificate in the test DB', async () => {
      const expired = await sql.begin(async (transaction) => {
        const [cycle] = await transaction<{ id: string }[]>`
          update course_completion_record completion
          set valid_until = now() - interval '1 second'
          from course_certificate_issue issue
          where completion.id = issue.course_completion_record_id and issue.id = ${firstCertificate.id}
            and completion.course_id = ${courseId} and completion.profile_id = ${firstCertificate.profileId}
            and completion.cycle_number = 1
          returning completion.id
        `;
        expect(cycle).toBeDefined();
        const expiredIssues = await transaction`
          update course_certificate_issue set expires_at = now() - interval '1 second'
          where id = ${firstCertificate.id} and course_completion_record_id = ${cycle.id}
          returning id
        `;
        expect(expiredIssues).toHaveLength(1);
        return cycle;
      });

      await page.reload();
      await expect(pathCard).toHaveAttribute('data-state', 'renewing');
      await expectReportState('renewing');
      await verifier.reload();
      await expect(verifyResult).toHaveAttribute('data-state', 'expired');
      await page.goto('/lms/certificates');
      await page.getByTestId('certificate-filter-expired').click();
      const walletCard = page.getByTestId('certificate-wallet-card').filter({ hasText: courseTitle });
      await expect(walletCard).toHaveAttribute('data-state', 'expired');
      await expect(walletCard.getByRole('link')).toHaveAttribute('href', `/courses/${courseId}/lessons`);
      await walletCard.getByRole('link').click();
      await expect(page.getByTestId('course-recertification-panel')).toBeVisible();
      await expect(page.getByTestId('course-recertification-start')).toBeVisible();
      await page.goto('/lms/mylearning');
      return expired.id;
    });

    const listCycles = () => sql`
      select completion.id, completion.cycle_number as "cycleNumber",
        completion.valid_until > now() as "isValid", issue.code as "certificateCode"
      from course_completion_record completion
      left join course_certificate_issue issue on issue.course_completion_record_id = completion.id
      where completion.course_id = ${courseId} and completion.profile_id = ${firstCertificate.profileId}
      order by completion.cycle_number
    `;
    const oldCycle = { id: expiredCycleId, cycleNumber: 1, isValid: false, certificateCode: firstCertificate.code };

    const isReopened = async () => {
      const [record] = await sql`
        select reopened_at is not null as reopened
        from course_completion_record
        where id = ${expiredCycleId}
      `;
      return record?.reopened;
    };

    await test.step('Review the effect of starting again, then open required learning while the diagnostic stalls', async () => {
      await pathCard.getByTestId('learning-path-continue').click();
      const panel = page.getByTestId('course-recertification-panel');
      await expect(panel).toBeVisible();
      await expect(page).toHaveURL(new URL(`/courses/${courseId}/lessons?next=true`, BASE_URL).href);
      await expect(markComplete).toHaveCount(0);
      expect(await isReopened()).toBe(false);
      expect(await listCycles()).toEqual([oldCycle]);

      const start = page.getByTestId('course-recertification-start');
      expect((await start.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      expect(await panel.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
      if (process.env.MP_UX_SCREENSHOTS) await panel.screenshot({ path: info.outputPath('renewal-start-mobile.png') });
      const renewalPath = `/proxy/course/${courseId}/recertification`;
      const diagnosticUrl = `**${renewalPath}/diagnostic`;
      const diagnosticHold = Promise.withResolvers<void>();
      let diagnosticIntercepted = false;
      await page.route(diagnosticUrl, async (route) => {
        if (route.request().method() !== 'GET' || diagnosticIntercepted) {
          await route.fallback();
          return;
        }

        diagnosticIntercepted = true;
        await diagnosticHold.promise;
        await route.abort().catch(() => {});
      });

      try {
        const [renewalResponse] = await Promise.all([
          page.waitForResponse(
            (response) => response.url().endsWith(renewalPath) && response.request().method() === 'POST'
          ),
          start.click()
        ]);
        expect(renewalResponse.ok()).toBe(true);
        await expect.poll(() => diagnosticIntercepted).toBe(true);
        await expect(markComplete).toBeVisible();
      } finally {
        diagnosticHold.resolve();
        await page.unroute(diagnosticUrl);
      }
    });

    await test.step('Retake the course through My Learning and verify the renewed certificate', async () => {
      await expect(markComplete).toBeVisible();
      expect(await isReopened()).toBe(true);
      expect(await listCycles()).toEqual([oldCycle]);
      expect(await listCertificates()).toMatchObject([
        { code: firstCertificate.code, cycleNumber: 1, state: 'expired' }
      ]);

      await markComplete.click();
      await expect(markComplete).toHaveCount(0);
      await expect.poll(listCertificates).toMatchObject([
        { code: firstCertificate.code, cycleNumber: 1, state: 'expired' },
        { employeeId: learner.employeeId, cycleNumber: 2, state: 'valid' }
      ]);
      const [, renewedCertificate] = await listCertificates();
      expect(renewedCertificate.code).not.toBe(firstCertificate.code);
      const cycles = await listCycles();
      expect(cycles).toMatchObject([
        oldCycle,
        { cycleNumber: 2, isValid: true, certificateCode: renewedCertificate.code }
      ]);
      expect(cycles[1].id).not.toBe(expiredCycleId);

      await page.goto('/lms/mylearning');
      await expect(pathCard).toHaveAttribute('data-state', 'completed');
      await expectReportState('completed');
      await verifier.goto(`/verify/${renewedCertificate.code}`);
      await expect(verifyResult).toHaveAttribute('data-state', 'valid');
      await verifier.goto(`/verify/${firstCertificate.code}`);
      await expect(verifyResult).toHaveAttribute('data-state', 'expired');
      await page.goto('/lms/certificates');
      const walletCard = page.getByTestId('certificate-wallet-card').filter({ hasText: courseTitle });
      await expect(walletCard).toHaveCount(1);
      await expect(walletCard).toHaveAttribute('data-state', 'valid');
      await page.getByTestId('certificate-filter-expired').click();
      await expect(walletCard).toHaveCount(0);

      const revokedIssues = await sql`
        update course_certificate_issue set status = 'revoked', revoked_at = now()
        where id = ${renewedCertificate.id} and course_id = ${courseId}
          and profile_id = ${renewedCertificate.profileId} and cycle_number = 2
        returning id
      `;
      expect(revokedIssues).toHaveLength(1);
      await page.reload();
      const revokedFilter = page.getByTestId('certificate-filter-revoked');
      await expect(revokedFilter).toHaveText(/\(1\)$/);
      await revokedFilter.click();
      await expect(walletCard).toHaveAttribute('data-state', 'revoked');
      await expect(walletCard.getByRole('link')).toHaveCount(0);
    });
  } finally {
    await Promise.all([reviewer.close(), verifier.close(), sql.end(), admin.api.dispose()]);
  }
});

test('scoped L&D authors an optional renewal check and a mobile learner sees review guidance without earning credit', async ({
  page,
  browser
}, info) => {
  const suffix = randomUUID().slice(0, 8);
  const learnerCode = `DX-${suffix}`;
  const authorCode = `DLD-${suffix}`;
  const admin = await signInAdmin();
  const sql = database();
  const author = await browser.newPage({ baseURL: BASE_URL, viewport: { width: 1280, height: 900 } });
  const prompt = 'Bạn sẽ làm gì khi người gọi yêu cầu xác minh?';
  const right = 'Làm theo quy trình xác minh';
  const wrong = 'Đọc thông tin trước khi xác minh';
  const mandatory = 'Quy định bảo mật bắt buộc';
  const assessed = 'Xử lý tình huống thường gặp';
  try {
    const learner = await createEmployee(admin, {
      code: learnerCode,
      name: 'CSKH thử nghiệm',
      email: `${learnerCode}@e2e.test`
    });
    const owner = await createEmployee(admin, {
      code: authorCode,
      name: 'L&D thử nghiệm',
      email: `${authorCode}@e2e.test`,
      roles: ['LND']
    });
    await activateAndSignIn(author, owner.token, authorCode, '/lms/employees');
    const lnd = { api: author.request, organizationId: admin.organizationId };
    const courseId = await createCourse(lnd, `Ôn tập CSKH ${suffix}`);
    const courseRoot = `/courses/${courseId}`;
    const apiRoot = `/course/${courseId}`;
    await apiCall(lnd, 'put', apiRoot, { recertificationMonths: 12 });
    await apiCall(lnd, 'post', `${apiRoot}/section/promote-ungrouped`, { title: mandatory });
    const section = await apiCall<{ data: { id: string } }>(lnd, 'post', `${apiRoot}/section`, {
      title: assessed,
      courseId,
      order: 2
    });
    const path = await apiCall<{ data: { id: string } }>(admin, 'post', '/learning-paths', {
      title: `Lộ trình thử ${suffix}`,
      courses: [{ courseId, required: true }]
    });
    await apiCall(admin, 'post', `/learning-paths/${path.data.id}/assign`, { employeeIds: [learner.employeeId] });

    await author.goto(`${courseRoot}/settings`);
    const editor = author.getByTestId('renewal-diagnostic-author');
    await expect(editor).toBeVisible();
    await editor.getByTestId('renewal-diagnostic-author-add').click();
    await editor.getByRole('textbox', { name: /Nội dung câu hỏi|Question text/ }).fill(prompt);
    await editor
      .getByRole('combobox', { name: /Chương được đánh giá|Chapter to assess/ })
      .selectOption(section.data.id);
    await editor.getByRole('textbox', { name: /Lựa chọn 1|Option 1/ }).fill(right);
    await editor.getByRole('textbox', { name: /Lựa chọn 2|Option 2/ }).fill(wrong);
    await editor.getByRole('combobox', { name: /Đáp án đúng|Correct answer/ }).selectOption({ label: right });
    if (process.env.MP_UX_SCREENSHOTS)
      await editor.screenshot({ path: info.outputPath('renewal-diagnostic-author.png') });
    await editor.getByTestId('renewal-diagnostic-author-save').click();
    await expect(editor.getByText(/Đã lưu phiên bản mới|Saved a new version/)).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await activateAndSignIn(page, learner.token, learnerCode, '/lms/mylearning');
    const pathCard = page.getByTestId('assigned-learning-path').filter({ hasText: `Lộ trình thử ${suffix}` });
    const markComplete = page.getByTestId('lesson-mark-complete');
    await pathCard.getByTestId('learning-path-continue').click();
    await markComplete.click();
    await expect(markComplete).toHaveCount(0);
    const cycles = () => sql`
      select cycle_number, reopened_at is not null as reopened
      from course_completion_record
      where course_id = ${courseId}
      order by cycle_number
    `;
    await expect.poll(cycles).toEqual([{ cycle_number: 1, reopened: false }]);
    await sql`
      update course_completion_record set valid_until = now() - interval '1 minute'
      where course_id = ${courseId} and cycle_number = 1
    `;
    await page.goto('/lms/mylearning');
    await expect(pathCard).toHaveAttribute('data-state', 'renewing');
    await pathCard.getByTestId('learning-path-continue').click();
    await page.getByTestId('course-recertification-start').click();

    const diagnostic = page.getByTestId('renewal-diagnostic');
    await diagnostic.getByTestId('renewal-diagnostic-open').click();
    await expect(diagnostic.getByText(prompt)).toBeVisible();
    await expect(diagnostic.getByTestId('renewal-diagnostic-submit')).toBeDisabled();
    await diagnostic.getByRole('radio', { name: right }).check();
    await diagnostic.getByTestId('renewal-diagnostic-submit').click();
    const results = diagnostic.getByTestId('renewal-diagnostic-results');
    await expect(results.getByRole('listitem').filter({ hasText: assessed })).toHaveText(/Đã nắm|Understood/);
    await expect(results.getByRole('listitem').filter({ hasText: mandatory })).toHaveText(
      /Bắt buộc ôn|Required review/
    );
    expect(await diagnostic.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    if (process.env.MP_UX_SCREENSHOTS)
      await diagnostic.screenshot({ path: info.outputPath('renewal-diagnostic-mobile.png') });
    expect(await cycles()).toEqual([{ cycle_number: 1, reopened: true }]);
    await results.getByRole('link', { name: /Tiếp tục học|Continue learning/ }).click();
    await expect(markComplete).toBeVisible();
    await markComplete.click();
    await expect.poll(cycles).toEqual([
      { cycle_number: 1, reopened: true },
      { cycle_number: 2, reopened: false }
    ]);
  } finally {
    await Promise.all([author.close(), admin.api.dispose(), sql.end()]);
  }
});
