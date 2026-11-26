import { randomUUID } from 'node:crypto';
import { expect, test, type Locator } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, database, signInAdmin } from '../helpers/mp';

async function expectNoHorizontalOverflow(locator: Locator) {
  expect(await locator.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
}

test('L&D reviews rollout content and pauses blocked automatic assignments on mobile', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const sql = database();

  try {
    const staffCode = `ROLLOUT-LND-${suffix}`;
    const employeeCode = `ROLLOUT-EMP-${suffix}`;
    const employeeName = `Nhân viên CSKH ${suffix}`;
    const password = randomUUID() + 'Aa1!';
    const staff = await createEmployee(admin, {
      code: staffCode,
      name: `L&D ${suffix}`,
      email: `${staffCode}@e2e.test`,
      roles: ['LND']
    });
    const employee = await createEmployee(admin, {
      code: employeeCode,
      name: employeeName,
      email: `${employeeCode}@e2e.test`
    });
    await apiCall(admin, 'post', '/employees/activation', { token: staff.token, password });
    await apiCall(admin, 'post', '/employees/activation', { token: employee.token, password });

    const titles = [
      `Xác minh khách hàng ${suffix}`,
      `Lắng nghe nhu cầu ${suffix}`,
      `Tư vấn dịch vụ ${suffix}`,
      `Xử lý khiếu nại ${suffix}`,
      `Nội dung tự chọn nội bộ ${suffix}`
    ];
    const courses: string[] = [];
    for (const title of titles) courses.push(await createCourse(admin, title));
    const optionalCourse = courses[4];
    const scenarioTitle = `QA luyện gọi CSKH ${suffix}`;
    const { data: scenario } = await apiCall<{ data: { id: string } }>(admin, 'post', '/practice/scenarios', {
      title: scenarioTitle,
      customerName: 'Synthetic caller',
      persona: 'Needs help with an order.',
      voiceId: null,
      isPublished: true
    });
    const { data: manualPath } = await apiCall<{ data: { id: string } }>(admin, 'post', '/learning-paths', {
      title: `Lộ trình CSKH ${suffix}`,
      sequential: true,
      practiceScenarioId: scenario.id,
      courses: courses.map((courseId, index) => ({ courseId, required: index !== 4 }))
    });
    const { data: autoPath } = await apiCall<{ data: { id: string } }>(admin, 'post', '/learning-paths', {
      title: `Lộ trình telesale ${suffix}`,
      sequential: false,
      courses: [
        { courseId: courses[0], required: true },
        { courseId: optionalCourse, required: false }
      ]
    });
    const roleName = `Telesale mới ${suffix}`;
    const { data: role } = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills/roles', { name: roleName });
    const manualEndpoint = `/learning-paths/${manualPath.id}`;
    const ruleEndpoint = `/learning-paths/${autoPath.id}/role-rules`;
    const getRules = async () =>
      (await apiCall<{ data: { canAssign: boolean; rules: { roleId: string; dueDays: number | null; enabled: boolean }[] } }>(
        admin,
        'get',
        ruleEndpoint
      )).data;
    const assignments = async () =>
      sql`select employee_id, due_date from learning_path_assignment where path_id = ${manualPath.id}`;

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login?redirect=%2Flms%2Femployees');
    await page.getByTestId('auth-login-email').fill(staffCode);
    await page.getByTestId('auth-login-password').fill(password);
    await page.getByTestId('auth-login-submit').click();
    await expect(page).toHaveURL(new URL('/lms/employees', BASE_URL).href);
    await page.getByTestId('employee-tab-learning-paths').click();

    let assignmentRequests = 0;
    let ruleRequests = 0;
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (request.method() === 'POST' && path.endsWith(`${manualEndpoint}/assign`)) assignmentRequests++;
      if (request.method() === 'PUT' && path.endsWith(ruleEndpoint)) ruleRequests++;
    });

    const manual = page.locator('#path-assign');
    const automatic = page.locator('#path-rules');
    const selectEmployee = async () => {
      await manual.getByTestId('learning-path-employee-search').fill(employeeCode);
      await manual.getByTestId('learning-path-find-employees').click();
      await manual.getByTestId('learning-path-employee-option').filter({ hasText: employeeCode }).getByRole('button').click();
    };
    await selectEmployee();
    const pathSelect = manual.getByTestId('learning-path-assignment-path');
    await pathSelect.selectOption(manualPath.id);
    const manualPreview = manual.getByTestId('learning-path-rollout-preview');
    await expect(manualPreview.getByTestId('learning-path-rollout-status')).toHaveAttribute('data-state', 'available');
    await expect(manualPreview.getByTestId('learning-path-rollout-counts')).toContainText(/4 required|4 khóa bắt buộc/);
    await expect(manualPreview.getByTestId('learning-path-rollout-counts')).toContainText(/1 optional|1 khóa tự chọn/);
    await expect(manualPreview.getByTestId('learning-path-rollout-order')).toHaveAttribute('data-sequential', 'true');
    await expect(manualPreview.getByTestId('learning-path-rollout-qa')).toHaveAttribute('data-qa', 'required');
    await expect(manualPreview.getByTestId('learning-path-rollout-qa')).toContainText(scenarioTitle);
    const deadline = '2090-12-01T09:00';
    await manual.getByTestId('learning-path-assignment-due-date').fill(deadline);
    const expectedDeadline = await page.evaluate((value) => new Date(value).toISOString(), deadline);
    const reviewTrigger = manual.getByTestId('learning-path-assign');
    await reviewTrigger.click();
    const review = page.getByTestId('learning-path-assignment-review');
    await expect(review).toBeVisible();
    await expect(review.getByRole('heading')).toBeFocused();
    await expect(review.getByTestId('learning-path-review-people').getByRole('listitem')).toHaveText([
      `${employeeName} (${employeeCode})`
    ]);
    const reviewPreview = review.getByTestId('learning-path-rollout-preview');
    const toggle = reviewPreview.getByTestId('learning-path-rollout-courses-toggle');
    const list = reviewPreview.getByTestId('learning-path-rollout-courses');
    await expect(toggle).toHaveAccessibleName(/Courses in this path|Các khóa trong lộ trình/);
    await expect(list).toBeHidden();
    await toggle.focus();
    await toggle.press('Enter');
    await expect(toggle).toBeFocused();
    await expect(list).toBeVisible();
    const items = list.getByTestId('learning-path-rollout-course');
    await expect(items).toHaveCount(5);
    for (const [index, title] of titles.entries()) {
      await expect(items.nth(index)).toContainText(title);
      await expect(items.nth(index)).toHaveAttribute('data-required', String(index !== 4));
    }
    const qa = reviewPreview.getByTestId('learning-path-rollout-qa');
    await expect(qa).toContainText(scenarioTitle);
    await expect(qa).toContainText(/supervised work|làm việc có giám sát/);
    await expect(qa).toContainText(/AI pass alone is insufficient|Điểm đạt từ AI không thay/);
    await expectNoHorizontalOverflow(review);
    await expectNoHorizontalOverflow(review.getByRole('region'));
    await expectNoHorizontalOverflow(reviewPreview);
    await review.screenshot({ path: testInfo.outputPath('learning-path-rollout-manual-mobile.png') });
    expect(assignmentRequests).toBe(0);
    expect(await assignments()).toHaveLength(0);
    await review.getByTestId('learning-path-review-cancel').click();
    await expect(review).toHaveCount(0);
    await expect(reviewTrigger).toBeFocused();
    await reviewTrigger.click();
    await review.getByTestId('learning-path-assign-confirm').click();
    await expect(manual.getByTestId('learning-path-assignment-result')).toBeVisible();
    expect(assignmentRequests).toBe(1);
    const assigned = await assignments();
    expect(assigned).toHaveLength(1);
    expect(assigned[0].employee_id).toBe(employee.employeeId);
    expect(new Date(assigned[0].due_date).toISOString()).toBe(expectedDeadline);

    await automatic.getByTestId('learning-path-rule-path').selectOption(autoPath.id);
    const rulePreview = automatic.getByTestId('learning-path-rollout-preview');
    await expect(rulePreview.getByTestId('learning-path-rollout-status')).toHaveAttribute('data-state', 'available');
    await expect(rulePreview.getByTestId('learning-path-rollout-order')).toHaveAttribute('data-sequential', 'false');
    await expect(rulePreview.getByTestId('learning-path-rollout-qa')).toHaveAttribute('data-qa', 'none');
    await expect(rulePreview.getByTestId('learning-path-rollout-qa')).toContainText(/No QA requirement|Không yêu cầu QA xác nhận/);
    await expect(rulePreview.getByTestId('learning-path-rollout-course')).toHaveCount(2);
    const ruleRole = automatic.getByTestId('learning-path-rule-role');
    const ruleDue = automatic.getByTestId('learning-path-rule-due');
    const ruleEnabled = automatic.getByTestId('learning-path-rule-enabled');
    const ruleSave = automatic.getByTestId('learning-path-rule-save');
    await ruleRole.selectOption(role.id);
    await ruleDue.fill('14');
    await expect(automatic.getByTestId('learning-path-rule-target')).toContainText(roleName);
    await expect(automatic.getByTestId('learning-path-rule-target')).toContainText(/newly join|mới nhận vai trò/);
    await expect(ruleEnabled).toBeChecked();
    await expectNoHorizontalOverflow(rulePreview);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
    await rulePreview.screenshot({ path: testInfo.outputPath('learning-path-rollout-role-mobile.png') });
    expect(ruleRequests).toBe(0);
    expect(await getRules()).toMatchObject({ canAssign: true, rules: [] });
    await ruleSave.click();
    const ruleRow = automatic.getByTestId('learning-path-rule-row').filter({ hasText: roleName });
    await expect(ruleRow).toHaveAttribute('data-enabled', 'true');
    expect(ruleRequests).toBe(1);
    expect(await getRules()).toMatchObject({ rules: [{ roleId: role.id, dueDays: 14, enabled: true }] });

    await selectEmployee();
    await reviewTrigger.click();
    await expect(review).toBeVisible();
    await sql`update course set is_published = false where id = ${optionalCourse}`;
    await sql`update practice_scenario set is_published = false where id = ${scenario.id}`;
    const confirm = review.getByTestId('learning-path-assign-confirm');
    await confirm.click();
    await expect(reviewPreview.getByTestId('learning-path-rollout-status')).toHaveAttribute('data-state', 'blocked');
    await expect(confirm).toBeDisabled();
    await expect(reviewPreview.getByTestId('learning-path-rollout-qa')).toHaveAttribute('data-qa', 'unavailable');
    await expect(reviewPreview).toContainText(/Practice scenario unavailable|Tình huống luyện gọi không khả dụng/);
    await toggle.click();
    const unavailable = items.nth(4);
    await expect(unavailable).toHaveAttribute('data-required', 'false');
    await expect(unavailable).toHaveAttribute('data-available', 'false');
    await expect(unavailable).toContainText(/Unavailable course|Khóa học không khả dụng/);
    await expect(reviewPreview).not.toContainText(titles[4]);
    await expect(reviewPreview).not.toContainText(scenarioTitle);
    expect(await reviewPreview.innerHTML()).not.toContain(optionalCourse);
    expect(await reviewPreview.innerHTML()).not.toContain(scenario.id);
    expect(assignmentRequests).toBe(1);
    expect(await assignments()).toHaveLength(1);
    await review.getByTestId('learning-path-review-cancel').click();
    await expect(review).toHaveCount(0);
    await expect(reviewTrigger).toBeDisabled();
    await expect(pathSelect).toBeFocused();

    await automatic.getByTestId('learning-path-rollout-refresh').click();
    await ruleRole.selectOption(role.id);
    await expect(rulePreview.getByTestId('learning-path-rollout-status')).toHaveAttribute('data-state', 'blocked');
    await expect(rulePreview.getByTestId('learning-path-rollout-course').nth(1)).toHaveAttribute('data-available', 'false');
    await expect(rulePreview).not.toContainText(titles[4]);
    expect(await rulePreview.innerHTML()).not.toContain(optionalCourse);
    await expect(ruleDue).toHaveValue('14');
    await expect(ruleEnabled).toBeChecked();
    await expect(ruleSave).toBeDisabled();
    expect(await getRules()).toMatchObject({ canAssign: false, rules: [{ roleId: role.id, enabled: true }] });
    await ruleEnabled.uncheck();
    await expect(automatic.getByTestId('learning-path-rule-target')).toHaveAttribute('data-enabled', 'false');
    await expect(ruleSave).toBeEnabled();
    await expectNoHorizontalOverflow(rulePreview);
    await rulePreview.screenshot({ path: testInfo.outputPath('learning-path-rollout-blocked-mobile.png') });
    expect(ruleRequests).toBe(1);
    await ruleSave.click();
    await expect(ruleRow).toHaveAttribute('data-enabled', 'false');
    expect(ruleRequests).toBe(2);
    expect(await getRules()).toMatchObject({ canAssign: false, rules: [{ roleId: role.id, dueDays: 14, enabled: false }] });
    await ruleRole.selectOption(role.id);
    await ruleEnabled.check();
    await expect(ruleSave).toBeDisabled();
    expect(ruleRequests).toBe(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
  } finally {
    await Promise.all([sql.end(), admin.api.dispose()]);
  }
});
