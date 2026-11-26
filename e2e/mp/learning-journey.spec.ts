import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  ADMIN,
  BASE_URL,
  apiCall,
  createCourse,
  createEmployee,
  database,
  signInAdmin,
  type AdminSession
} from '../helpers/mp';

/**
 * The path every employee takes: HR creates them, they activate the account, L&D assigns a course, they sign in
 * with their employee code and finish it, and the certificate shows up in the register and on its public page.
 */
test.describe.configure({ mode: 'serial' });

const RUN = randomUUID().slice(0, 6).toUpperCase();
const EMPLOYEE = { code: `E2E${RUN}`, name: 'Nguyễn Văn Kiểm', email: `e2e-${RUN.toLowerCase()}@e2e.test` };
const PASSWORD = 'E2e-learner-password-1';
const MANAGER = { code: 'LEAD' + RUN, name: 'CSKH Test Lead', email: 'lead-' + RUN.toLowerCase() + '@e2e.test' };
const COURSE_TITLE = `An toàn thông tin ${RUN}`;

const PATH_TITLE = 'E2E readiness ' + RUN;

let session: AdminSession;
let activationToken = '';
let employeeId = '';
let managerEmployeeId = '';
let jobRoleId = '';
let scenarioId = '';
let courseId = '';
let learnerStorage: Awaited<ReturnType<AdminSession['api']['storageState']>>;
const SCENARIO_TITLE = 'CSKH roleplay ' + RUN;
const DISCOVERY_SKILL = 'Customer verification ' + RUN;
const DISCOVERY_SCENARIO = 'Verify a caller ' + RUN;
const UNTAGGED_COURSE = 'Untagged library course ' + RUN;
const lessonBookmarksEndpoint = /\/proxy\/organization\/lesson-bookmarks\/?(?:\?.*)?$/;
let discoverySkillId = '';

/** Reuses the administrator's API session, since sign-in is rate limited per address. */
async function signInAdminPage(page: Page) {
  const { cookies } = await session.api.storageState();
  await page.context().addCookies(cookies);
}

async function activate(page: Page, token: string) {
  await page.goto('/activate?token=' + token);
  await page.locator('#activation-password').fill(PASSWORD);
  await page.locator('#activation-confirm').fill(PASSWORD);
  await page.getByTestId('employee-activate').click();
  await expect(page.getByTestId('employee-activation-done')).toBeVisible();
}

test.beforeAll(async ({ browser }) => {
  session = await signInAdmin();
  courseId = await createCourse(session, COURSE_TITLE);
  await apiCall(session, 'put', '/course/' + courseId, { recertificationMonths: 12 });
  const manager = await createEmployee(session, MANAGER);
  managerEmployeeId = manager.employeeId;
  const activationPage = await browser.newPage();
  try {
    await activate(activationPage, manager.token);
  } finally {
    await activationPage.close();
  }
  const employee = await createEmployee(session, { ...EMPLOYEE, managerId: manager.employeeId });
  employeeId = employee.employeeId;
  activationToken = employee.token;
  const skill = await apiCall<{ data: { id: string } }>(session, 'post', '/skills', { name: DISCOVERY_SKILL });
  discoverySkillId = skill.data.id;
  const role = await apiCall<{ data: { id: string } }>(session, 'post', '/skills/roles', {
    name: 'CSKH ' + RUN,
    skills: [{ skillId: discoverySkillId, targetLevel: 2, isCore: true }]
  });
  jobRoleId = role.data.id;
  await apiCall(session, 'put', '/skills/courses/' + courseId, { skills: [{ skillId: discoverySkillId, level: 2 }] });
  const untaggedCourseId = await createCourse(session, UNTAGGED_COURSE);
  await apiCall(session, 'put', '/course/' + untaggedCourseId, { metadata: { allowSelfEnrollment: true } });
  await apiCall(session, 'post', '/practice/scenarios', {
    title: DISCOVERY_SCENARIO,
    customerName: 'Synthetic caller',
    persona: 'Needs order verification.',
    skillIds: [discoverySkillId]
  });
  const scenario = await apiCall<{ data: { id: string } }>(session, 'post', '/practice/scenarios', {
    title: SCENARIO_TITLE,
    customerName: 'Synthetic customer',
    persona: 'Needs help checking an order.'
  });
  scenarioId = scenario.data.id;
  await apiCall(session, 'put', '/skills/roles/' + jobRoleId + '/employees', { add: [employeeId] });
  await apiCall(session, 'post', '/employees/assignments', {
    courseIds: [courseId],
    employeeIds: [employee.employeeId],
    message: '',
    sendEmail: false
  });
});

test.afterAll(async () => {
  await session?.api.dispose();
});

test('L&D creates and assigns a learning path through the workspace', async ({ page }) => {
  await signInAdminPage(page);
  await page.goto('/lms/employees');
  await page.getByTestId('employee-tab-learning-paths').click();
  await page.getByTestId('learning-path-title').fill(PATH_TITLE);
  await page.getByTestId('learning-path-course-search').fill(COURSE_TITLE);
  await page.getByTestId('learning-path-find-courses').click();
  await page.getByTestId('learning-path-course-option').filter({ hasText: COURSE_TITLE }).getByRole('button').click();
  await page.getByTestId('learning-path-qa-toggle').click();
  await page.getByTestId('learning-path-scenario-search').fill(SCENARIO_TITLE);
  await page.getByTestId('learning-path-scenario-search').press('Enter');
  await page.getByTestId('learning-path-practice-scenario').selectOption(scenarioId);
  await page.getByTestId('learning-path-create').click();
  await page.getByTestId('learning-path-continue-to-assignment').click();
  await page.getByTestId('learning-path-role').selectOption(jobRoleId);
  await page.getByTestId('learning-path-preview-role').click();
  await expect(page.getByTestId('learning-path-role-result')).toBeVisible();
  await page.getByTestId('learning-path-choose-role').click();
  const reviewTrigger = page.getByTestId('learning-path-assign');
  await reviewTrigger.click();
  const review = page.getByTestId('learning-path-assignment-review');
  await expect(review).toBeVisible();
  await expect(review.getByRole('heading')).toBeFocused();
  await expect(review.getByTestId('learning-path-review-path')).toHaveText(PATH_TITLE);
  await expect(review.getByTestId('learning-path-review-count')).toContainText('1');
  await expect(review.getByTestId('learning-path-review-people').getByRole('listitem')).toHaveText([
    EMPLOYEE.name + ' (' + EMPLOYEE.code + ')'
  ]);
  await expect(review.getByTestId('learning-path-review-due-date')).toHaveText(/No deadline|Không đặt hạn/);
  await review.getByTestId('learning-path-review-cancel').click();
  await expect(review).toHaveCount(0);
  await expect(reviewTrigger).toBeFocused();
  await expect(page.getByTestId('learning-path-selected-total')).toContainText('1');
  const selectedPathId = await page.getByTestId('learning-path-assignment-path').inputValue();
  const sql = database();
  try {
    const assignments = await sql`select employee_id from learning_path_assignment where path_id = ${selectedPathId}`;
    expect(assignments).toHaveLength(0);
  } finally {
    await sql.end();
  }
  await reviewTrigger.click();
  await expect(review.getByTestId('learning-path-review-path')).toHaveText(PATH_TITLE);
  await expect(review.getByTestId('learning-path-review-people').getByRole('listitem')).toHaveText([
    EMPLOYEE.name + ' (' + EMPLOYEE.code + ')'
  ]);
  const assignmentRoute = '**/proxy/learning-paths/' + selectedPathId + '/assign';
  let assignmentRequests = 0;
  let releaseAssignment!: () => void;
  const blockedAssignment = new Promise<void>((resolve) => {
    releaseAssignment = resolve;
  });
  await page.route(assignmentRoute, async (route) => {
    assignmentRequests += 1;
    await blockedAssignment;
    await route.continue();
  });
  try {
    const confirm = review.getByTestId('learning-path-assign-confirm');
    await confirm.click();
    await expect(confirm).toBeDisabled();
    await expect(review.getByTestId('learning-path-review-cancel')).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(review).toBeVisible();
  } finally {
    releaseAssignment();
  }
  await expect(page.getByTestId('learning-path-assignment-result')).toBeVisible();
  expect(assignmentRequests).toBe(1);
  await page.unroute(assignmentRoute);

  const plans = await apiCall<{ data: { id: string; title: string }[] }>(session, 'get', '/learning-paths');
  const path = plans.data.find((plan) => plan.title === PATH_TITLE);
  expect(path).toBeDefined();
  const repeat = await apiCall(session, 'post', '/learning-paths/' + path!.id + '/assign', {
    employeeIds: [employeeId]
  });
  expect(repeat.data).toEqual({ assigned: 0, existing: 1 });
});

test('My Courses omits Saved Lessons for a bootstrap member without an employee record', async ({ page }) => {
  const { profile } = await apiCall<{ profile: { locale: string | null } }>(session, 'get', '/account/profile');
  try {
    const updated = await apiCall<{ profile: { locale: string } }>(session, 'put', '/account/profile', { locale: 'vi' });
    expect(updated.profile.locale).toBe('vi');
    await signInAdminPage(page);
    await page.context().addCookies([{ name: 'classroomio_locale', value: 'vi', url: BASE_URL }]);
    await page.setViewportSize({ width: 390, height: 844 });

    const pendingResponse = page.waitForResponse(
      (response) => lessonBookmarksEndpoint.test(response.url()) && response.request().method() === 'GET'
    );
    await page.goto('/lms/mylearning');
    const response = await pendingResponse;
    expect(response.request().headers()['cio-org-id']).toBe(session.organizationId);
    expect(response.status()).toBe(403);
    expect(await response.json()).toMatchObject({ success: false, code: 'LESSON_BOOKMARKS_UNAVAILABLE' });

    await expect(page.getByRole('heading', { name: 'Khóa học của tôi', exact: true })).toBeVisible();
    await expect(page.getByTestId('my-learning-saved-lessons')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Bài học đã lưu', exact: true })).toHaveCount(0);
    await expect(
      page.getByText('Quay lại các bài học bạn đã lưu gần đây trong các khóa học.', { exact: true })
    ).toHaveCount(0);
    await expect(page.getByText('Không tải được bài học đã lưu. Vui lòng thử lại.', { exact: true })).toHaveCount(0);
    for (const [testId, href] of [
      ['my-learning-saved', '/lms/explore?saved=1'],
      ['my-learning-quick-reference', '/lms/quick-reference'],
      ['my-learning-agenda', '/lms/agenda'],
      ['my-learning-training-record', '/lms/training-record']
    ]) {
      const shortcut = page.getByTestId(testId);
      await expect(shortcut).toBeVisible();
      await expect(shortcut).toHaveAttribute('href', href);
    }
  } finally {
    if (profile.locale && profile.locale !== 'vi') {
      await apiCall(session, 'put', '/account/profile', { locale: profile.locale });
    }
  }
});

test('the employee activates their account from the link HR sent', async ({ page }) => {
  await activate(page, activationToken);
});

test('the employee signs in with their employee code and finishes the assigned course', async ({ page }) => {
  let signOutRequests = 0;
  let accountAvailable = false;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/auth/sign-out') signOutRequests += 1;
  });
  await page.route('**/proxy/account', (route) =>
    accountAvailable ? route.continue() : route.abort('internetdisconnected')
  );
  await page.goto('/login');
  await page.getByTestId('auth-login-email').fill(EMPLOYEE.code);
  await page.getByTestId('auth-login-password').fill(PASSWORD);
  await page.getByTestId('auth-login-submit').click();

  const loadError = page.getByTestId('account-load-error');
  await expect(loadError).toBeVisible();
  await expect(page).toHaveURL(/\/lms$/);
  accountAvailable = true;
  await page.getByRole('button', { name: /Thử lại|Try again/ }).click();
  await expect(loadError).toHaveCount(0);
  await expect(page.getByTestId('learning-continue')).toBeVisible();
  expect(signOutRequests).toBe(0);
  const focus = page.getByTestId('learning-home-focus');
  await expect(focus).toContainText(PATH_TITLE);
  await expect(focus.getByRole('heading')).toHaveText(COURSE_TITLE);
  const updated = await apiCall<{ profile: { locale: string } }>(
    { api: page.request, organizationId: session.organizationId },
    'put',
    '/account/profile',
    { locale: 'vi' }
  );
  expect(updated.profile.locale).toBe('vi');
  await page.context().addCookies([{ name: 'classroomio_locale', value: 'vi', url: BASE_URL }]);
  await page.evaluate(() => localStorage.setItem('classroomio_locale', 'vi'));
  await page.route(lessonBookmarksEndpoint, (route) => route.abort('internetdisconnected'));
  await page.goto('/lms/mylearning');
  const savedLessons = page.getByTestId('my-learning-saved-lessons');
  await expect(savedLessons.getByRole('alert')).toContainText('Không tải được bài học đã lưu. Vui lòng thử lại.');
  await expect(savedLessons.getByRole('status')).toHaveCount(0);
  await page.unroute(lessonBookmarksEndpoint);
  const emptyResponse = page.waitForResponse(
    (response) => lessonBookmarksEndpoint.test(response.url()) && response.request().method() === 'GET'
  );
  await savedLessons.getByRole('button', { name: 'Thử lại', exact: true }).click();
  const response = await emptyResponse;
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ success: true, data: { items: [], hasMore: false } });
  await expect(savedLessons.getByRole('status')).toHaveText('Bạn chưa lưu bài học nào');
  await expect(savedLessons.getByRole('alert')).toHaveCount(0);
  await expect(savedLessons.getByTestId('saved-lesson-row')).toHaveCount(0);
  const pathCard = page.getByTestId('assigned-learning-path').filter({ hasText: PATH_TITLE });
  await expect(pathCard).toHaveAttribute('data-state', 'active');
  await expect(pathCard.getByTestId('learning-path-readiness')).toHaveAttribute('data-readiness', 'coursework');
  await page.getByTestId('my-learning-training-record').click();
  await expect(page).toHaveURL(/\/lms\/training-record$/);
  await expect(page.getByTestId('training-record-empty')).toBeVisible();
  await page.goto('/lms/mylearning');
  await pathCard.getByRole('link', { name: COURSE_TITLE }).click();
  await test.step('save, reopen and remove a lesson at mobile width', async () => {
    const viewport = page.viewportSize();
    await page.setViewportSize({ width: 390, height: 844 });
    const toggle = page.getByTestId('lesson-bookmark-toggle');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    const lessonPath = new URL(page.url()).pathname;
    await toggle.focus();
    await toggle.press('Space');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await page.route(lessonBookmarksEndpoint, (route) =>
      route.fulfill({ status: 403, json: { success: false, code: 'FORBIDDEN' } })
    );
    await page.goto('/lms/mylearning');
    await expect(savedLessons.getByRole('alert')).toContainText('Không tải được bài học đã lưu. Vui lòng thử lại.');
    await page.unroute(lessonBookmarksEndpoint);
    await savedLessons.getByRole('button', { name: 'Thử lại', exact: true }).click();
    const savedLesson = savedLessons.getByTestId('saved-lesson-row').filter({ hasText: COURSE_TITLE });
    await expect(savedLesson).toContainText('Bài 1: Giới thiệu');
    const open = savedLesson.getByTestId('saved-lesson-open');
    await expect(open).toHaveAttribute('href', lessonPath);
    await open.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await page.goto('/lms/mylearning');
    await savedLesson.getByTestId('saved-lesson-remove').click();
    await expect(savedLessons.getByRole('status')).toHaveText('Bạn chưa lưu bài học nào');
    await expect(savedLesson).toHaveCount(0);
    await page.goto(lessonPath);
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    if (viewport) await page.setViewportSize(viewport);
  });
  await test.step('keep feedback unavailable before completion', async () => {
    const lessonUrl = page.url();
    const response = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.replace(/\/$/, '').endsWith(`/course/${courseId}/training-feedback`) &&
        response.request().method() === 'GET'
    );
    await page.goto(`/courses/${courseId}/lessons`);
    expect(await (await response).json()).toMatchObject({ success: true, data: { available: false, rating: null } });
    await expect(page.getByTestId('course-training-feedback')).toHaveCount(0);
    await page.goto(lessonUrl);
  });
  await page.getByTestId('lesson-mark-complete').click();
  await expect(page.getByTestId('lesson-mark-complete')).toHaveCount(0);
  await page.goto('/lms/mylearning');
  await expect(pathCard).toHaveAttribute('data-state', 'completed');
  await test.step('submit optional post-training feedback and reopen it at mobile width', async () => {
    const viewport = page.viewportSize();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/courses/${courseId}/lessons`);
    const feedback = page.getByTestId('course-training-feedback');
    await expect(feedback).toBeVisible();
    const usefulness = feedback.getByTestId('training-feedback-usefulness');
    const confidence = feedback.getByTestId('training-feedback-confidence');
    const submit = feedback.getByTestId('training-feedback-submit');
    await expect(feedback.getByRole('radio', { checked: true })).toHaveCount(0);
    await expect(submit).toBeDisabled();
    await usefulness.getByRole('radio', { name: '4', exact: true }).check();
    await expect(submit).toBeDisabled();
    await confidence.getByRole('radio', { name: '5', exact: true }).check();
    await submit.click();
    await expect(feedback.getByTestId('training-feedback-status')).toContainText(/Feedback saved|Đã lưu phản hồi/);
    await page.reload();
    await expect(usefulness.getByRole('radio', { name: '4', exact: true })).toBeChecked();
    await expect(confidence.getByRole('radio', { name: '5', exact: true })).toBeChecked();
    await expect(submit).toBeDisabled();
    expect(await feedback.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
    await confidence.getByRole('radio', { name: '3', exact: true }).check();
    await submit.click();
    await expect(feedback.getByTestId('training-feedback-status')).toContainText(/Feedback saved|Đã lưu phản hồi/);
    await page.reload();
    await expect(confidence.getByRole('radio', { name: '3', exact: true })).toBeChecked();
    if (viewport) await page.setViewportSize(viewport);
    await page.goto('/lms/mylearning');
    await expect(pathCard).toHaveAttribute('data-state', 'completed');
  });
  const readiness = pathCard.getByTestId('learning-path-readiness');
  await expect(readiness).toHaveAttribute('data-readiness', 'practice');
  await expect(readiness.getByRole('link')).toHaveAttribute('href', '/lms/practice/' + scenarioId);
  await test.step('show completion and the issued certificate in the private record on a phone', async () => {
    const viewport = page.viewportSize();
    await page.setViewportSize({ width: 390, height: 844 });
    const recordEndpoint = /\/proxy\/organization\/training-record\/?(?:\?.*)?$/;
    await page.route(recordEndpoint, (route) => route.fulfill({ status: 400, json: { success: false } }));
    await page.getByTestId('my-learning-training-record').click();
    const record = page.getByTestId('training-record');
    await expect(record.getByRole('alert')).toBeVisible();
    await page.unroute(recordEndpoint);
    await record.getByRole('alert').getByRole('button').click();
    const coursework = record.getByTestId('training-record-row-coursework').filter({ hasText: COURSE_TITLE });
    const certificate = record.getByTestId('training-record-row-certificate').filter({ hasText: COURSE_TITLE });
    await expect(coursework).toHaveAttribute('data-status', 'completed');
    await expect(coursework.locator('time')).toHaveAttribute('datetime', /\d{4}-\d{2}-\d{2}T/);
    await expect(certificate).toHaveAttribute('data-status', 'issued');
    await expect(certificate.locator('time')).toHaveAttribute('datetime', /\d{4}-\d{2}-\d{2}/);
    await expect(certificate.getByRole('link')).toHaveAttribute('href', `/courses/${courseId}/certificates`);
    await record.getByTestId('training-record-filter-certificate').click();
    await expect(coursework).toHaveCount(0);
    await expect(certificate).toBeVisible();
    await record.getByTestId('training-record-filter-coursework').click();
    await expect(coursework).toBeVisible();
    await expect(certificate).toHaveCount(0);
    expect(await record.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
    if (viewport) await page.setViewportSize(viewport);
  });
  await page.goto('/lms');
  await expect(page.getByTestId('learning-home-focus').getByRole('heading')).toHaveText(SCENARIO_TITLE);
  await expect(page.getByTestId('learning-continue')).toHaveAttribute('href', '/lms/practice/' + scenarioId);

  learnerStorage = await page.context().storageState();
});

test('My Courses keeps the library action above secondary learning tools in Vietnamese', async ({ page }) => {
  await page.context().addCookies(learnerStorage.cookies);
  await page.context().addCookies([{ name: 'classroomio_locale', value: 'vi', url: BASE_URL }]);

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 }
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/lms/mylearning?tab=todo');
    const panel = page.getByRole('tabpanel');
    const library = panel.getByTestId('my-learning-open-library');
    const tools = page.getByRole('region', { name: 'Tiện ích học tập', exact: true });

    await expect(page.getByRole('heading', { name: 'Khóa học của tôi', exact: true })).toBeVisible();
    await expect(library).toHaveAttribute('href', '/lms/explore');
    await expect(library).toBeInViewport({ ratio: 1 });
    await expect(panel.getByRole('status')).toHaveText('Hiện chưa có khóa học nào được giao');
    await expect(panel.getByRole('textbox')).toHaveCount(0);
    await expect(panel.getByRole('combobox')).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Cần hoàn thành', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Tự học', exact: true })).toBeVisible();
    await expect(tools).toBeVisible();
    expect((await tools.boundingBox())!.y).toBeGreaterThan((await library.boundingBox())!.y);
    for (const [testId, href] of [
      ['my-learning-saved', '/lms/explore?saved=1'],
      ['my-learning-quick-reference', '/lms/quick-reference'],
      ['my-learning-agenda', '/lms/agenda'],
      ['my-learning-training-record', '/lms/training-record']
    ]) {
      const shortcut = tools.getByTestId(testId);
      await expect(shortcut).toHaveAttribute('href', href);
      expect((await shortcut.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await expect(tools.getByTestId('my-learning-saved-lessons').getByRole('status')).toHaveText(
      'Bạn chưa lưu bài học nào'
    );

    await page.getByRole('tab', { name: 'Tự học', exact: true }).click();
    await expect(page).toHaveURL(/tab=self/);
    await expect(library).toBeInViewport({ ratio: 1 });
    await expect(panel.getByRole('status')).toHaveText('Chưa có khóa tự đăng ký nào đang học');
    await expect(panel.getByRole('textbox')).toHaveCount(0);
    await expect(panel.getByRole('combobox')).toHaveCount(0);

    await page.getByRole('tab', { name: /^Đã hoàn thành/ }).click();
    await expect(page).toHaveURL(/tab=completed/);
    const course = panel.getByRole('link').filter({ hasText: COURSE_TITLE });
    const search = panel.getByRole('textbox');
    await expect(course).toBeVisible();
    await expect(search).toBeVisible();
    await expect(panel.getByRole('combobox')).toBeVisible();
    await search.fill('no-matching-course-' + RUN);
    await expect(course).toHaveCount(0);
    await expect(search).toBeVisible();
    await search.clear();
    await expect(course).toBeVisible();
  }
});

test('the employee browses courses and matching call practice by skill', async ({ page }) => {
  await page.context().addCookies(learnerStorage.cookies);
  await page.goto('/lms/explore');
  await expect(page.getByText(UNTAGGED_COURSE, { exact: true })).toBeVisible();
  const filter = page.getByTestId('explore-skill-filter');
  await filter.selectOption({ label: DISCOVERY_SKILL });
  await expect(page).toHaveURL(new RegExp('skill=' + discoverySkillId));
  await expect(page.getByText(COURSE_TITLE, { exact: true })).toBeVisible();
  await expect(page.getByText(UNTAGGED_COURSE, { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(filter).toHaveValue(discoverySkillId);
  await page.getByTestId('explore-practice-link').click();
  await expect(page).toHaveURL(new RegExp('/lms/practice\\?skill=' + discoverySkillId));
  const results = page.getByTestId('practice-catalog-results');
  await expect(results.getByText(DISCOVERY_SCENARIO, { exact: true })).toBeVisible();
  await expect(results.getByText(SCENARIO_TITLE, { exact: true })).toHaveCount(0);
});

test('catalog discovery survives course navigation and resets filters on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.context().addCookies(learnerStorage.cookies);
  await page.goto('/lms/explore?sort=lessons&source=discovery');

  const search = page.getByTestId('explore-search');
  const skill = page.getByTestId('explore-skill-filter');
  const clear = page.getByTestId('explore-clear-filters');
  const card = page.getByTestId('library-course-card').filter({ hasText: COURSE_TITLE });
  await expect(skill.getByRole('option', { name: DISCOVERY_SKILL })).toBeAttached();
  await search.fill(COURSE_TITLE);
  await skill.selectOption(discoverySkillId);
  await expect(page).toHaveURL(
    (url) =>
      url.searchParams.get('search') === COURSE_TITLE &&
      url.searchParams.get('skill') === discoverySkillId &&
      url.searchParams.get('sort') === 'lessons' &&
      url.searchParams.get('source') === 'discovery'
  );
  await expect(card).toBeVisible();
  await expect(page.getByTestId('library-course-card')).toHaveCount(1);
  const catalogUrl = new URL(page.url());

  await card.getByRole('link').click();
  await expect(page).toHaveURL(
    (url) => url.pathname === `/lms/explore/${courseId}` && url.search === catalogUrl.search
  );
  await page.goBack();
  await expect(page).toHaveURL(catalogUrl.href);
  await expect(search).toHaveValue(COURSE_TITLE);
  await expect(skill).toHaveValue(discoverySkillId);

  await card.getByRole('link').click();
  await page.getByTestId('library-back-to-catalog').click();
  await expect(page).toHaveURL(catalogUrl.href);
  await expect(search).toHaveValue(COURSE_TITLE);

  const outOfRange = new URL(catalogUrl);
  outOfRange.searchParams.set('page', '2');
  await page.goto(outOfRange.href);
  await expect(page).toHaveURL(catalogUrl.href);
  await expect(card).toBeVisible();

  await page.getByTestId('library-filter-saved').click();
  await expect(page).toHaveURL(
    (url) =>
      url.searchParams.get('saved') === '1' &&
      !url.searchParams.has('sort') &&
      url.searchParams.get('search') === COURSE_TITLE
  );
  await expect(page.getByTestId('explore-sort')).toHaveCount(0);
  await search.fill(`no-match-${RUN}`);
  await expect(page).toHaveURL((url) => url.searchParams.get('search') === `no-match-${RUN}`);
  await expect(page.getByTestId('library-course-card')).toHaveCount(0);
  const bounds = await clear.boundingBox();
  expect(bounds?.x).toBeGreaterThanOrEqual(0);
  expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(390);
  await clear.click();
  await expect(page).toHaveURL((url) => url.searchParams.toString() === 'source=discovery&saved=1');
  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();
  await expect(skill).toHaveValue('');
  await expect(page.getByTestId('library-filter-saved')).toHaveAttribute('aria-pressed', 'true');
});

test('the employee saves a course for later without enrolling and can remove it on a phone', async ({
  page
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.context().addCookies(learnerStorage.cookies);
  await page.goto('/lms/explore');
  const card = page.getByTestId('library-course-card').filter({ hasText: UNTAGGED_COURSE });
  const save = card.getByTestId('library-save-course');
  await expect(save).toHaveAttribute('aria-pressed', 'false');
  await save.click();
  await expect(save).toHaveAttribute('aria-pressed', 'true');
  await card.getByRole('link').click();
  await expect(page).toHaveURL(/\/lms\/explore\/[a-f0-9-]+$/);
  await expect(page.getByRole('heading', { level: 1, name: UNTAGGED_COURSE })).toBeVisible();
  await expect(page.getByTestId('library-save-course')).toHaveAttribute('aria-pressed', 'true');
  const sql = database();
  try {
    const [row] = await sql<{ count: number }[]>`
      select count(*)::int count from course_enrollment ce join course c on c.id = ce.course_id
      where ce.employee_id = ${employeeId} and c.title = ${UNTAGGED_COURSE}
    `;
    expect(row.count).toBe(0);
  } finally {
    await sql.end();
  }
  await page.goto('/lms/mylearning');
  await page.getByTestId('my-learning-saved').click();
  await expect(page).toHaveURL(/\/lms\/explore\?saved=1$/);
  await expect(page.getByTestId('library-filter-saved')).toHaveAttribute('aria-pressed', 'true');
  await expect(card).toBeVisible();
  expect(await card.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  if (process.env.MP_UX_SCREENSHOTS) {
    await card.screenshot({ path: testInfo.outputPath('saved-course-mobile.png') });
  }
  await save.click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('library-filter-saved')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/Bạn chưa lưu khóa học nào|You have not saved any courses yet/i)).toBeVisible();
  await expect(card).toHaveCount(0);
});

test('the certificate is in the register and verifies publicly', async ({ page, browser }) => {
  await signInAdminPage(page);
  await page.goto('/lms/certificate-register');
  const row = page.getByTestId('certificate-register-row').filter({ hasText: EMPLOYEE.code });
  await expect(row).toBeVisible();

  const register = await apiCall<{ data: { rows: Array<{ code: string; fullname: string; state: string }> } }>(
    session,
    'get',
    `/certificate/register?search=${encodeURIComponent(EMPLOYEE.code)}`
  );
  const certificate = register.data.rows[0];
  expect(certificate).toMatchObject({ fullname: EMPLOYEE.name, state: 'valid' });

  const visitor = await browser.newContext();
  const publicPage = await visitor.newPage();
  await publicPage.goto(`${BASE_URL}/verify/${certificate.code}`);
  await expect(publicPage.getByTestId('certificate-verify-result')).toHaveAttribute('data-state', 'valid');
  await visitor.close();
});

test('L&D sees the completed learning path and the training report counts the completion', async ({ page }) => {
  await signInAdminPage(page);
  const report = await apiCall<{
    data: { snapshot: { completed: number; courses: Array<{ title: string; completed: number }> } };
  }>(session, 'get', '/dash/learning-analytics?days=30');
  expect(report.data.snapshot.courses.find((course) => course.title === COURSE_TITLE)?.completed).toBe(1);

  await page.goto('/lms/employees');
  await page.getByTestId('employee-tab-learning-paths').click();
  await page.getByTestId('learning-path-report-select').selectOption({ label: PATH_TITLE });
  await page.getByTestId('learning-path-load-report').click();
  const completed = page.getByTestId('learning-path-report-row').filter({ hasText: EMPLOYEE.code });
  await expect(completed).toHaveAttribute('data-state', 'completed');

  await page.goto('/lms/analytics');
  await expect(page.getByTestId('learning-report-department')).toBeVisible();
});

async function seedSimulatedCall(skillEvidence = false) {
  const sql = database();
  try {
    const transcript = [{ speaker: 'agent', text: 'I can help check your order.', at: new Date().toISOString() }];
    const [call] = await sql<{ id: string }[]>`
      insert into practice_call (organization_id, scenario_id, profile_id, status, transcript, score, passed, ended_at)
      select e.organization_id, ${scenarioId}, m.profile_id, 'ENDED', ${sql.json(transcript)}, 95, true, now()
      from employee e join organizationmember m on m.id = e.member_id
      where e.id = ${employeeId} and e.organization_id = ${session.organizationId}
      returning id
    `;
    if (skillEvidence) {
      await sql`
        insert into skill_rating (organization_id, profile_id, skill_id, level, source, practice_call_id)
        select organization_id, profile_id, ${discoverySkillId}, 2, 'PRACTICE', id
        from practice_call where id = ${call.id}
      `;
    }
    return call.id;
  } finally {
    await sql.end();
  }
}

test('course completion and AI scores cannot bypass an explicit human QA decision', async ({
  page,
  browser
}, testInfo) => {
  const callId = await seedSimulatedCall(true);
  const ratedLearner = await browser.newContext({
    storageState: learnerStorage,
    viewport: { width: 390, height: 844 }
  });
  try {
    const learnerPage = await ratedLearner.newPage();
    await learnerPage.goto('/lms/skills');
    const skillTarget = learnerPage.getByTestId('role-skill-target').filter({ hasText: 'CSKH ' + RUN });
    await expect(skillTarget).toHaveAttribute('data-attainment', 'READY');
    await expect(skillTarget.getByTestId('role-skill-evidence')).toContainText(/AI/);
    await learnerPage.goto('/lms/mylearning');
    await expect(
      learnerPage
        .getByTestId('assigned-learning-path')
        .filter({ hasText: PATH_TITLE })
        .getByTestId('learning-path-readiness')
    ).toHaveAttribute('data-readiness', 'pending');
  } finally {
    await ratedLearner.close();
  }
  await signInAdminPage(page);
  await page.goto('/lms/employees');
  await page.getByTestId('employee-tab-learning-paths').click();
  await page.getByTestId('learning-path-report-select').selectOption({ label: PATH_TITLE });
  const reload = page.getByTestId('learning-path-load-report');
  await reload.click();
  const row = page.getByTestId('learning-path-report-row').filter({ hasText: EMPLOYEE.code });
  const readiness = row.getByTestId('learning-path-report-readiness');
  await expect(row).toHaveAttribute('data-state', 'completed');
  await expect(readiness).toHaveAttribute('data-readiness', 'pending');
  await expect(row.getByTestId('learning-path-qa-approve')).toHaveCount(0);
  const callLink = row.getByRole('link');
  await expect(callLink).toHaveAttribute('href', new RegExp('/practice/calls/' + callId + '\\?qaPath='));
  await callLink.click();
  const adminReview = page.getByTestId('practice-trainer-review');
  await adminReview.getByTestId('practice-trainer-review-edit').click();
  await adminReview.locator('textarea').fill('Comment only: clarify next steps.');
  await adminReview.getByTestId('practice-trainer-review-save').click();
  await expect(adminReview.getByTestId('practice-review-not-ready-for-qa')).toBeVisible();
  await expect(adminReview.getByTestId('practice-return-to-path-qa')).toHaveCount(0);
  await adminReview.getByTestId('practice-trainer-review-edit').click();
  await adminReview.getByRole('spinbutton').fill('62');
  await adminReview.locator('textarea').fill('Clarify the next steps.');
  await adminReview.getByTestId('practice-trainer-review-save').click();
  await adminReview.getByTestId('practice-return-to-path-qa').click();

  await expect(page).toHaveURL(/\/lms\/employees\?qaPath=/);
  await expect(page.getByTestId('learning-path-report-row')).toHaveCount(1);
  await expect(row.getByTestId('learning-path-qa-actions')).toBeFocused();
  await row.getByTestId('learning-path-qa-note').fill('Explain when to follow up.');
  await row.getByTestId('learning-path-qa-retry').click();
  await expect(readiness).toHaveAttribute('data-readiness', 'retry');

  const learner = await browser.newContext({ storageState: learnerStorage });
  const manager = await browser.newContext();
  try {
    const learnerPage = await learner.newPage();
    await learnerPage.goto('/lms/mylearning');
    const learnerReadiness = learnerPage
      .getByTestId('assigned-learning-path')
      .filter({ hasText: PATH_TITLE })
      .getByTestId('learning-path-readiness');
    await expect(learnerReadiness).toHaveAttribute('data-readiness', 'retry');
    await expect(learnerReadiness).toContainText('Explain when to follow up.');

    const hrCallId = await seedSimulatedCall();
    const roleDb = database();
    const hr = await browser.newContext();
    try {
      await roleDb`update employee set roles = array['HR'] where id = ${managerEmployeeId}`;
      const hrPage = await hr.newPage();
      await hrPage.goto('/login');
      await hrPage.getByTestId('auth-login-email').fill(MANAGER.code);
      await hrPage.getByTestId('auth-login-password').fill(PASSWORD);
      await hrPage.getByTestId('auth-login-submit').click();
      await expect(hrPage).not.toHaveURL(/\/login$/);
      await hrPage.goto('/lms/employees');
      await hrPage.getByTestId('employee-tab-learning-paths').click();
      await hrPage.getByTestId('learning-path-report-select').selectOption({ label: PATH_TITLE });
      await hrPage.getByTestId('learning-path-load-report').click();
      const hrRow = hrPage.getByTestId('learning-path-report-row').filter({ hasText: EMPLOYEE.code });
      const hrCall = hrRow.getByRole('link');
      await expect(hrCall).toHaveAttribute('href', new RegExp('/lms/practice/calls/' + hrCallId + '\\?qaPath='));
      await hrCall.click();
      const hrReview = hrPage.getByTestId('practice-trainer-review');
      await hrReview.getByTestId('practice-trainer-review-edit').click();
      await hrReview.getByRole('spinbutton').fill('81');
      await hrReview.locator('textarea').fill('HR reviewed the employee practice.');
      await hrReview.getByTestId('practice-trainer-review-save').click();
      await hrReview.getByTestId('practice-return-to-path-qa').click();
      await expect(hrPage).toHaveURL(/\/lms\/employees\?qaPath=/);
      await expect(hrRow.getByTestId('learning-path-qa-actions')).toBeFocused();
    } finally {
      await hr.close();
      await roleDb`update employee set roles = array[]::text[] where id = ${managerEmployeeId}`;
      await roleDb.end();
    }

    const nextCallId = await seedSimulatedCall();
    const managerPage = await manager.newPage();
    await managerPage.goto('/login');
    await managerPage.getByTestId('auth-login-email').fill(MANAGER.code);
    await managerPage.getByTestId('auth-login-password').fill(PASSWORD);
    await managerPage.getByTestId('auth-login-submit').click();
    await expect(managerPage.getByTestId('team-skills-navigation')).toBeVisible();
    await managerPage.getByTestId('team-skills-navigation').click();

    const panel = managerPage.getByTestId('team-learning-paths');
    await panel.getByTestId('learning-path-report-select').selectOption({ label: PATH_TITLE });
    await panel.getByTestId('learning-path-load-report').click();
    const qaStage = panel.getByTestId('learning-path-report-qa-filter');
    await qaStage.selectOption('call_review');
    const directReport = panel.getByTestId('learning-path-report-row').filter({ hasText: EMPLOYEE.code });
    const teamCall = directReport.getByRole('link');
    await expect(teamCall).toHaveAttribute('href', new RegExp('/lms/practice/calls/' + nextCallId + '\\?qaPath='));
    await teamCall.click();
    const review = managerPage.getByTestId('practice-trainer-review');
    await review.getByTestId('practice-trainer-review-edit').click();
    await review.getByRole('spinbutton').fill('88');
    await review.locator('textarea').fill('Sets an explicit time and next steps.');
    await review.getByTestId('practice-trainer-review-save').click();
    await managerPage.setViewportSize({ width: 390, height: 844 });
    const returnToQa = review.getByTestId('practice-return-to-path-qa');
    await expect(returnToQa).toBeVisible();
    expect((await returnToQa.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    await returnToQa.click();
    await expect(managerPage).toHaveURL(/\/lms\/skills\/team\?qaPath=/);
    await expect(panel.getByTestId('learning-path-report-row')).toHaveCount(1);
    await expect(directReport.getByTestId('learning-path-qa-actions')).toBeFocused();
    await expect(directReport.getByTestId('learning-path-qa-actions')).toBeInViewport({ ratio: 0.5 });
    if (process.env.MP_UX_SCREENSHOTS) {
      await managerPage.screenshot({ path: testInfo.outputPath('qa-return-viewport.png') });
    }
    await directReport.getByTestId('learning-path-qa-note').fill('Can now take calls with supervision.');
    const approval = directReport.getByTestId('learning-path-qa-approve');
    expect((await approval.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    expect(await directReport.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
    if (process.env.MP_UX_SCREENSHOTS) {
      await directReport.screenshot({ path: testInfo.outputPath('qa-mobile.png') });
    }
    const latestCall = await seedSimulatedCall();
    const staleResponse = managerPage.waitForResponse(
      (response) => new URL(response.url()).pathname.includes('/qa/') && response.status() === 409
    );
    await approval.click();
    await staleResponse;
    await expect(directReport.getByTestId('learning-path-qa-approve')).toHaveCount(0);
    await expect(directReport.getByRole('link')).toHaveAttribute('href', new RegExp('/calls/' + latestCall));
    await directReport.getByRole('link').click();
    await review.getByTestId('practice-trainer-review-edit').click();
    await review.getByRole('spinbutton').fill('91');
    await review.locator('textarea').fill('Confirms the follow-up commitment.');
    await review.getByTestId('practice-trainer-review-save').click();
    await expect(returnToQa).toBeVisible();
    const alreadyReviewedCall = await seedSimulatedCall();
    await apiCall(session, 'put', '/practice/calls/' + alreadyReviewedCall + '/review', {
      score: 92,
      comment: 'L&D finished reviewing the newest attempt.'
    });
    await returnToQa.click();
    await expect(directReport.getByTestId('learning-path-qa-actions')).toBeFocused();
    await expect(directReport.getByRole('link')).toHaveAttribute('href', new RegExp('/calls/' + alreadyReviewedCall));
    await expect(approval).toHaveCount(0);
    await directReport.getByRole('link').click();
    await returnToQa.click();
    await expect(directReport.getByTestId('learning-path-qa-actions')).toBeFocused();
    await directReport.getByTestId('learning-path-qa-note').fill('Can now take calls with supervision.');
    await approval.click();
    await expect(directReport.getByTestId('learning-path-report-readiness')).toHaveAttribute(
      'data-readiness',
      'approved'
    );
    await panel.getByTestId('learning-path-qa-show-all').click();
    await qaStage.selectOption('signoff');
    await expect(directReport).toHaveCount(0);
    await qaStage.selectOption('');
    await expect(directReport.getByTestId('learning-path-report-readiness')).toHaveAttribute(
      'data-readiness',
      'approved'
    );

    await reload.click();
    await expect(readiness).toHaveAttribute('data-readiness', 'approved');

    await learnerPage.reload();
    await expect(learnerReadiness).toHaveAttribute('data-readiness', 'approved');
    await expect(learnerReadiness).toContainText('Can now take calls with supervision.');
  } finally {
    await learner.close();
    await manager.close();
  }
});

test('L&D enables automatic assignment and a new role member receives the path', async ({ page, browser }) => {
  const title = 'Automatic CSKH path ' + RUN;
  const roleTitle = 'Future hires ' + RUN;
  const path = await apiCall<{ data: { id: string } }>(session, 'post', '/learning-paths', {
    title,
    courses: [{ courseId }]
  });
  const pathId = path.data.id;
  const newRole = await apiCall<{ data: { id: string } }>(session, 'post', '/skills/roles', { name: roleTitle });
  const role = newRole.data.id;

  await signInAdminPage(page);
  await page.goto('/lms/employees');
  await page.getByTestId('employee-tab-learning-paths').click();
  await page.getByTestId('learning-path-rule-path').selectOption(pathId);
  await page.getByTestId('learning-path-rule-role').selectOption(role);
  await page.getByTestId('learning-path-rule-due').fill('14');
  await page.getByTestId('learning-path-rule-save').click();
  const rule = page.getByTestId('learning-path-rule-row').filter({ hasText: roleTitle });
  await expect(rule).toHaveAttribute('data-enabled', 'true');

  const roleChange = await apiCall<{ data: { pathsAssigned: number } }>(
    session,
    'put',
    '/skills/roles/' + role + '/employees',
    {
      add: [employeeId]
    }
  );
  expect(roleChange.data.pathsAssigned).toBe(1);
  const learner = await browser.newContext({ storageState: learnerStorage });
  try {
    const learnerPage = await learner.newPage();
    await learnerPage.goto('/lms/mylearning');
    await expect(learnerPage.getByTestId('assigned-learning-path').filter({ hasText: title })).toBeVisible();
  } finally {
    await learner.close();
  }
  const report = await apiCall<{ data: { rows: { automatic: boolean; dueDate: string }[] } }>(
    session,
    'get',
    '/learning-paths/' + pathId + '/progress'
  );
  expect(report.data.rows).toMatchObject([{ automatic: true, dueDate: expect.any(String) }]);

  await page.getByTestId('learning-path-rule-role').selectOption(role);
  await page.getByTestId('learning-path-rule-enabled').uncheck();
  await page.getByTestId('learning-path-rule-save').click();
  await expect(rule).toHaveAttribute('data-enabled', 'false');
});

test('expired required training is visible in the learner and L&D views', async ({ page, browser }) => {
  const sql = database();
  try {
    const expired = await sql`
      update course_completion_record ccr set valid_until = now() - interval '1 second'
      where ccr.course_id = ${courseId} and ccr.profile_id in (
        select m.profile_id from employee e join organizationmember m on m.id = e.member_id
        where e.id = ${employeeId} and e.organization_id = ${session.organizationId}
      )
      returning ccr.id
    `;
    expect(expired).toHaveLength(1);
  } finally {
    await sql.end();
  }

  const learner = await browser.newContext({ storageState: learnerStorage });
  try {
    const learnerPage = await learner.newPage();
    await learnerPage.goto('/lms/mylearning');
    const path = learnerPage.getByTestId('assigned-learning-path').filter({ hasText: PATH_TITLE });
    await expect(path).toHaveAttribute('data-state', 'renewing');
    await expect(path.getByTestId('learning-path-readiness')).toHaveAttribute('data-readiness', 'coursework');
    await expect(path.getByRole('link', { name: COURSE_TITLE })).toBeVisible();

    await signInAdminPage(page);
    await page.goto('/lms/employees');
    await page.getByTestId('employee-tab-learning-paths').click();
    await page.getByTestId('learning-path-report-select').selectOption({ label: PATH_TITLE });
    await page.getByTestId('learning-path-load-report').click();
    const row = page.getByTestId('learning-path-report-row').filter({ hasText: EMPLOYEE.code });
    await expect(row).toHaveAttribute('data-state', 'renewing');
    await expect(row.getByTestId('learning-path-qa-approve')).toHaveCount(0);
  } finally {
    await learner.close();
  }
});

test('learning paths and reviewer controls fit a phone viewport', async ({ page, browser }, testInfo) => {
  const deadlineCourse = await createCourse(session, 'Time-sensitive training ' + RUN);
  const deadlineTitles = { overdue: 'Overdue path ' + RUN, dueSoon: 'Upcoming path ' + RUN };
  for (const [key, offset] of [
    ['overdue', -1],
    ['dueSoon', 3]
  ] as const) {
    const deadlinePath = await apiCall<{ data: { id: string } }>(session, 'post', '/learning-paths', {
      title: deadlineTitles[key],
      courses: [{ courseId: deadlineCourse }]
    });
    await apiCall(session, 'post', '/learning-paths/' + deadlinePath.data.id + '/assign', {
      employeeIds: [employeeId],
      dueDate: new Date(Date.now() + offset * 86_400_000).toISOString()
    });
  }
  const learner = await browser.newContext({
    storageState: learnerStorage,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true
  });
  try {
    const learnerPage = await learner.newPage();
    await learnerPage.goto('/lms/mylearning');
    const path = learnerPage.getByTestId('assigned-learning-path').filter({ hasText: PATH_TITLE });
    const allAssigned = learnerPage.getByTestId('assigned-learning-path');
    const overduePath = allAssigned.filter({ hasText: deadlineTitles.overdue });
    const dueSoonPath = allAssigned.filter({ hasText: deadlineTitles.dueSoon });
    await expect(overduePath).toHaveAttribute('data-state', 'overdue');
    await expect(dueSoonPath).toHaveAttribute('data-state', 'dueSoon');
    expect((await allAssigned.locator('h3').allTextContents()).indexOf(deadlineTitles.overdue)).toBeLessThan(
      (await allAssigned.locator('h3').allTextContents()).indexOf(deadlineTitles.dueSoon)
    );
    const dueSoonFilter = learnerPage.getByTestId('learning-path-deadline-dueSoon');
    await dueSoonFilter.focus();
    await learnerPage.keyboard.press('Enter');
    await expect(dueSoonFilter).toHaveAttribute('aria-pressed', 'true');
    await expect(dueSoonPath).toBeVisible();
    await expect(overduePath).toHaveCount(0);
    const deadlineFilters = learnerPage.getByRole('group').filter({ has: dueSoonFilter });
    expect(await deadlineFilters.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(
      1
    );
    if (process.env.MP_UX_SCREENSHOTS) {
      await deadlineFilters.screenshot({ path: testInfo.outputPath('deadline-filters-mobile.png') });
    }
    await learnerPage.getByTestId('learning-path-deadline-all').click();
    await expect(path.getByRole('progressbar')).toBeVisible();
    const primaryAction = path.getByTestId('learning-path-continue');
    await expect(primaryAction).toBeVisible();
    await expect(path.getByTestId('learning-path-readiness')).not.toContainText('Can now take calls with supervision.');
    expect((await primaryAction.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    expect(await path.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
    const pathBox = (await path.boundingBox())!;
    expect(pathBox.x + pathBox.width).toBeLessThanOrEqual(391);
    if (process.env.MP_UX_SCREENSHOTS) await path.screenshot({ path: testInfo.outputPath('learner-mobile.png') });

    await page.setViewportSize({ width: 390, height: 844 });
    await signInAdminPage(page);
    await page.goto('/lms/employees');
    await page.getByTestId('employee-tab-learning-paths').click();
    const report = page.getByTestId('learning-path-report');
    const select = report.getByTestId('learning-path-report-select');
    await select.selectOption({ label: PATH_TITLE });
    await select.focus();
    await page.keyboard.press('Tab');
    await expect(report.getByTestId('learning-path-report-search')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(report.getByTestId('learning-path-load-report')).toBeFocused();
    await page.keyboard.press('Enter');
    const row = report.getByTestId('learning-path-report-row').filter({ hasText: EMPLOYEE.code });
    await expect(row.getByRole('progressbar')).toBeVisible();
    expect(await report.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
    const reportBox = (await report.boundingBox())!;
    expect(reportBox.x + reportBox.width).toBeLessThanOrEqual(391);
    const renewing = report.getByTestId('learning-path-metric-renewing');
    await expect(renewing).toContainText('1');
    await report.getByTestId('learning-path-metric-completed').click();
    await expect(row).toHaveCount(0);
    await renewing.focus();
    await page.keyboard.press('Enter');
    await expect(renewing).toHaveAttribute('aria-pressed', 'true');
    await expect(row).toHaveAttribute('data-state', 'renewing');
    const employeeSearch = report.getByTestId('learning-path-report-search');
    await employeeSearch.fill('no-employee-with-this-name');
    await employeeSearch.press('Enter');
    await expect(row).toHaveCount(0);
    await employeeSearch.fill(EMPLOYEE.code);
    await employeeSearch.press('Enter');
    await expect(row).toBeVisible();
    const downloadEvent = page.waitForEvent('download');
    await report.getByTestId('learning-path-report-export').click();
    const file = await downloadEvent;
    expect(file.suggestedFilename()).toBe('learning-path-report.csv');
    const bytes = await file.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of bytes) chunks.push(Buffer.from(chunk));
    const csv = Buffer.concat(chunks).toString('utf8');
    expect(csv).toContain('employee_code');
    expect(csv).toContain(EMPLOYEE.code);
    expect(csv).toContain('renewing');
    expect(csv).not.toContain('Can now take calls with supervision.');
    if (process.env.MP_UX_SCREENSHOTS) await report.screenshot({ path: testInfo.outputPath('report-mobile.png') });

    await page.setViewportSize({ width: 1440, height: 1000 });
    await expect(row.getByRole('progressbar')).toBeVisible();
    if (process.env.MP_UX_SCREENSHOTS) await report.screenshot({ path: testInfo.outputPath('report-desktop.png') });
  } finally {
    await learner.close();
  }
});

test('L&D can change a learner deadline in Vietnam time and see the reason history on a phone', async ({
  page,
  browser
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTimezoneOverride', { timezoneId: 'America/Los_Angeles' });
  const editorName = 'E2E Deadline Editor';
  const adminDb = database();
  try {
    await adminDb`update profile set locale = 'vi', fullname = ${editorName} where email = ${ADMIN.email}`;
  } finally {
    await adminDb.end();
  }
  await signInAdminPage(page);
  await page.goto('/lms/employees');
  await page.getByTestId('employee-tab-learning-paths').click();
  await page.getByTestId('learning-path-report-select').selectOption({ label: PATH_TITLE });
  await page.getByTestId('learning-path-load-report').click();
  const row = page.getByTestId('learning-path-report-row').filter({ hasText: EMPLOYEE.code });
  const edit = row.getByTestId('learning-path-edit-deadline');
  await edit.click();
  const editor = page.getByRole('dialog');
  await expect(editor).toBeVisible();
  const save = editor.getByTestId('learning-path-deadline-save');
  await expect(save).toBeDisabled();
  await editor.getByTestId('learning-path-deadline-date').fill('2090-12-01T00:30');
  await editor.getByTestId('learning-path-deadline-reason').fill('Synthetic shift exception');
  await save.click();
  await expect(editor).toHaveCount(0);
  await expect(row).toHaveAttribute('data-state', 'renewing');
  await expect(row.getByText(/00:30|12:30\s?AM/)).toBeVisible();
  const list = await apiCall<{ data: { id: string; title: string }[] }>(session, 'get', '/learning-paths');
  const pathId = list.data.find(({ title }) => title === PATH_TITLE)!.id;
  const report = await apiCall<{ data: { rows: { employeeId: string; dueDate: string | null }[] } }>(
    session,
    'get',
    '/learning-paths/' + pathId + '/progress'
  );
  expect(Date.parse(report.data.rows.find((item) => item.employeeId === employeeId)!.dueDate!)).toBe(
    Date.parse('2090-11-30T17:30:00Z')
  );
  const learner = await browser.newContext({ storageState: learnerStorage, timezoneId: 'America/Los_Angeles' });
  try {
    const learnerPage = await learner.newPage();
    await learnerPage.goto('/lms/mylearning');
    const assigned = learnerPage.getByTestId('assigned-learning-path').filter({ hasText: PATH_TITLE });
    await expect(assigned.getByText(/00:30|12:30\s?AM/)).toBeVisible();
    await expect(assigned.getByText('Synthetic shift exception')).toHaveCount(0);
  } finally {
    await learner.close();
  }

  await edit.click();
  await expect(editor.getByText('Synthetic shift exception')).toBeVisible();
  await expect(editor.getByText(`Người sửa: ${editorName}`, { exact: true })).toBeVisible();
  await expect(editor.getByTestId('learning-path-deadline-date')).toHaveValue('2090-12-01T00:30');
  expect(await editor.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  if (process.env.MP_UX_SCREENSHOTS)
    await editor.screenshot({ path: testInfo.outputPath('deadline-editor-mobile.png') });
  await editor.getByTestId('learning-path-deadline-remove').check();
  await editor.getByTestId('learning-path-deadline-reason').fill('Restore original unbounded schedule');
  await save.click();
  await expect(editor).toHaveCount(0);
  const cleared = await apiCall<{ data: { rows: { employeeId: string; dueDate: string | null }[] } }>(
    session,
    'get',
    '/learning-paths/' + pathId + '/progress'
  );
  expect(cleared.data.rows.find((item) => item.employeeId === employeeId)?.dueDate).toBeNull();
});

test('L&D archives a path without removing it from learners or reports, then restores it', async ({
  page,
  browser
}, testInfo) => {
  const list = await apiCall<{ data: { id: string; title: string }[] }>(session, 'get', '/learning-paths');
  const pathId = list.data.find((path) => path.title === PATH_TITLE)!.id;
  await page.setViewportSize({ width: 390, height: 844 });
  await signInAdminPage(page);
  await page.goto('/lms/employees');
  await page.getByTestId('employee-tab-learning-paths').click();
  await page.locator('a[href="#path-manage"]').click();
  await expect(page).toHaveURL(/#path-manage$/);
  const select = page.getByTestId('learning-path-lifecycle-select');
  await select.selectOption(pathId);
  const reminder = page.getByTestId('learning-path-reminder-toggle');
  await expect(reminder).toHaveAttribute('data-enabled', 'false');
  const reminderCard = reminder.locator('..');
  expect(await reminderCard.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  if (process.env.MP_UX_SCREENSHOTS) {
    await reminderCard.screenshot({ path: testInfo.outputPath('reminder-settings-mobile.png') });
  }
  await reminder.click();
  await expect(reminder).toHaveAttribute('data-enabled', 'true');
  const change = page.getByTestId('learning-path-lifecycle-open');
  const state = page.getByTestId('learning-path-lifecycle-state');
  await change.click();
  const confirm = page.getByRole('dialog');
  await expect(confirm).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(confirm).toHaveCount(0);
  await expect(change).toBeFocused();
  await expect(state).toHaveAttribute('data-archived', 'false');

  await change.click();
  await confirm.getByTestId('learning-path-lifecycle-confirm').click();
  await expect(state).toHaveAttribute('data-archived', 'true');
  await expect(reminder).toHaveCount(0);
  await expect(page.locator('#path-assign select option[value="' + pathId + '"]')).toHaveCount(0);
  await expect(page.getByTestId('learning-path-report-select').locator('option[value="' + pathId + '"]')).toHaveCount(
    1
  );
  const report = await apiCall<{ data: { rows: { employeeId: string }[] } }>(
    session,
    'get',
    '/learning-paths/' + pathId + '/progress'
  );
  expect(report.data.rows[0].employeeId).toBe(employeeId);

  const learner = await browser.newContext({ storageState: learnerStorage });
  try {
    const learnerPage = await learner.newPage();
    await learnerPage.goto('/lms/mylearning');
    await expect(learnerPage.getByTestId('assigned-learning-path').filter({ hasText: PATH_TITLE })).toBeVisible();
  } finally {
    await learner.close();
  }

  await change.click();
  await confirm.getByTestId('learning-path-lifecycle-confirm').click();
  await expect(state).toHaveAttribute('data-archived', 'false');
  await expect(reminder).toHaveAttribute('data-enabled', 'false');
  await expect(page.locator('#path-assign select option[value="' + pathId + '"]')).toHaveCount(1);
});

test('L&D opens an independent new version with editable courses and keeps the old learner assignment', async ({
  page
}) => {
  const old = await apiCall<{ data: { id: string; title: string }[] }>(session, 'get', '/learning-paths');
  const source = old.data.find((path) => path.title === PATH_TITLE)!;
  await signInAdminPage(page);
  await page.goto('/lms/employees');
  await page.getByTestId('employee-tab-learning-paths').click();
  await page.locator('a[href="#path-manage"]').click();
  await page.getByTestId('learning-path-lifecycle-select').selectOption(source.id);
  await page.getByTestId('learning-path-template-open').click();
  await page.getByTestId('learning-path-template-confirm').click();
  await expect(page.getByTestId('learning-path-version-source')).toContainText(PATH_TITLE);
  await expect(page.getByTestId('learning-path-title')).toBeFocused();
  await expect(page.getByTestId('learning-path-practice-scenario')).toHaveValue(scenarioId);
  const title = 'Version two ' + RUN;
  await page.getByTestId('learning-path-title').fill(title);
  await page.getByTestId('learning-path-create').click();
  await expect(page.getByTestId('learning-path-version-source')).toHaveCount(0);
  const plans = await apiCall<{ data: { id: string; title: string; basedOnPathId: string | null }[] }>(
    session,
    'get',
    '/learning-paths'
  );
  const revised = plans.data.find((path) => path.title === title)!;
  expect(revised.basedOnPathId).toBe(source.id);
  await page.getByTestId('learning-path-employee-search').fill(EMPLOYEE.code);
  await page.getByTestId('learning-path-find-employees').click();
  await page
    .getByTestId('learning-path-employee-option')
    .filter({ hasText: EMPLOYEE.name + ' (' + EMPLOYEE.code + ')' })
    .getByRole('button')
    .click();
  await page.getByTestId('learning-path-assignment-path').selectOption(revised.id);
  await page.getByTestId('learning-path-assign').click();
  const review = page.getByTestId('learning-path-assignment-review');
  await expect(review.getByTestId('learning-path-review-path')).toHaveText(title);
  await expect(review).toContainText(PATH_TITLE);
  await page.keyboard.press('Escape');
  await expect(review).toHaveCount(0);
  const newReport = await apiCall<{ data: { rows: unknown[] } }>(
    session,
    'get',
    '/learning-paths/' + revised.id + '/progress'
  );
  expect(newReport.data.rows).toHaveLength(0);
  const oldReport = await apiCall<{ data: { rows: { employeeId: string }[] } }>(
    session,
    'get',
    '/learning-paths/' + source.id + '/progress'
  );
  expect(oldReport.data.rows[0].employeeId).toBe(employeeId);
});

test('L&D opts in and a learner submits feedback without exposing a small cohort average', async ({
  page,
  browser
}, testInfo) => {
  const title = 'Evaluation path ' + RUN;
  const evaluationCourse = 'Evaluation training ' + RUN;
  const course = await createCourse(session, evaluationCourse);
  const program = await apiCall<{ data: { id: string } }>(session, 'post', '/learning-paths', {
    title,
    courses: [{ courseId: course }]
  });
  const pathId = program.data.id;
  await apiCall(session, 'post', '/learning-paths/' + pathId + '/assign', { employeeIds: [employeeId] });
  await signInAdminPage(page);
  await page.goto('/lms/employees');
  await page.getByTestId('employee-tab-learning-paths').click();
  await page.locator('a[href="#path-evaluation"]').click();
  const select = page.getByTestId('learning-path-evaluation-select');
  await select.selectOption(pathId);
  await page.getByTestId('learning-path-evaluation-enabled').check();
  await page.getByTestId('learning-path-evaluation-save').click();
  await expect(page.getByTestId('learning-path-evaluation-save')).toBeDisabled();

  const learner = await browser.newContext({ storageState: learnerStorage, viewport: { width: 390, height: 844 } });
  try {
    const learnerPage = await learner.newPage();
    await learnerPage.goto('/lms/mylearning');
    const path = learnerPage.getByTestId('assigned-learning-path').filter({ hasText: title });
    await expect(path.getByTestId('learning-path-evaluation')).toHaveCount(0);
    await path.getByRole('link', { name: evaluationCourse }).click();
    await learnerPage.getByTestId('lesson-mark-complete').click();
    await expect(learnerPage.getByTestId('lesson-mark-complete')).toHaveCount(0);
    await learnerPage.goto('/lms/mylearning');
    const survey = path.getByTestId('learning-path-survey-after_learning');
    await survey.getByText('5', { exact: true }).click();
    await expect(survey.getByRole('radio', { name: '5', exact: true })).toBeChecked();
    await survey.getByTestId('learning-path-survey-submit-after_learning').click();
    await expect(survey.getByRole('status')).toBeVisible();
    await expect(path.getByTestId('learning-path-survey-submit-on_the_job')).toHaveCount(0);

    const sql = database();
    try {
      await sql`
        update learning_path_assignment set created_at = now() - interval '15 days'
        where path_id = ${pathId} and employee_id = ${employeeId}
      `;
      await sql`
        update course_completion_record ccr set completed_at = now() - interval '15 days'
        where ccr.course_id = ${course} and ccr.profile_id in (
          select m.profile_id from employee e join organizationmember m on m.id = e.member_id
          where e.id = ${employeeId} and e.organization_id = ${session.organizationId}
        )
      `;
    } finally {
      await sql.end();
    }
    await learnerPage.reload();
    const followUp = path.getByTestId('learning-path-survey-on_the_job');
    const noOpportunity = followUp.getByTestId('learning-path-survey-no-opportunity');
    await noOpportunity.check();
    await expect(noOpportunity).toBeChecked();
    expect(await followUp.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
    if (process.env.MP_UX_SCREENSHOTS) {
      await followUp.screenshot({ path: testInfo.outputPath('evaluation-mobile.png') });
    }
    await followUp.getByTestId('learning-path-survey-submit-on_the_job').click();
    await expect(followUp.getByRole('status')).toBeVisible();
  } finally {
    await learner.close();
  }

  await page.reload();
  await page.getByTestId('employee-tab-learning-paths').click();
  await select.selectOption(pathId);
  const summary = page.getByTestId('learning-path-evaluation-summary-after_learning');
  await expect(summary).toContainText('1');
  await expect(summary).not.toContainText('5 / 5');
  const followUpSummary = page.getByTestId('learning-path-evaluation-summary-on_the_job');
  await expect(followUpSummary).toContainText('1');
  await expect(followUpSummary).not.toContainText('/ 5');
});

test('L&D can select and assign an employee from the last role preview page on a phone', async ({ page }, testInfo) => {
  const longName = `PAGE-101-${RUN}-${'X'.repeat(90)}`;
  const role = await apiCall<{ data: { id: string } }>(session, 'post', '/skills/roles', {
    name: 'Paged cohort ' + RUN
  });
  const roleId = role.data.id;
  const sql = database();
  try {
    await sql`update profile set locale = 'vi' where email = ${ADMIN.email}`;
    await sql`
      with new_members as (
        insert into organizationmember (organization_id, role_id, email, status)
          select ${session.organizationId}, 3, 'page-' || lpad(n::text,3,'0') || '-' || ${RUN.toLowerCase()} || '@e2e.test', 'DEACTIVATED'
          from generate_series(1,101) as n returning id, email
      )
      insert into employee (organization_id, member_id, employee_code, fullname, email, job_role_id, status)
        select ${session.organizationId}, id, upper(split_part(email, '@', 1)),
          case when email like 'page-101-%' then ${longName} else upper(split_part(email, '@', 1)) end,
          email, ${roleId}, 'DRAFT' from new_members
    `;
  } finally {
    await sql.end();
  }
  const plan = await apiCall<{ data: { id: string } }>(session, 'post', '/learning-paths', {
    title: 'Paged assignment ' + RUN,
    courses: [{ courseId }]
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.context().addCookies([{ name: 'classroomio_locale', value: 'vi', url: BASE_URL }]);
  await signInAdminPage(page);
  await page.goto('/lms/employees');
  await page.getByTestId('employee-tab-learning-paths').click();
  await page.getByTestId('learning-path-role').selectOption(roleId);
  await page.getByTestId('learning-path-preview-role').click();
  await expect(page.getByTestId('learning-path-role-result')).toContainText('101');
  const next = page.getByTestId('learning-path-role-next');
  await expect(next).toBeEnabled();
  const previous = page.getByTestId('learning-path-role-previous');
  await expect(previous).toBeDisabled();
  await next.click();
  await expect(previous).toBeEnabled();
  await expect(next).toBeDisabled();
  await expect(page.getByTestId('learning-path-role-page')).toHaveText('Trang 2/2');
  const paginator = page.getByTestId('learning-path-role-pagination');
  expect(await paginator.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  if (process.env.MP_UX_SCREENSHOTS) {
    await paginator.screenshot({ path: testInfo.outputPath('role-pagination-mobile.png') });
  }
  await page.getByTestId('learning-path-choose-role').click();
  await expect(page.getByTestId('learning-path-choose-role')).toBeDisabled();
  await expect(page.getByTestId('learning-path-selected-total')).toContainText('1');
  await page.getByTestId('learning-path-assignment-path').selectOption(plan.data.id);
  const dateInput = '2090-12-01T00:30';
  await page.getByTestId('learning-path-assignment-due-date').fill(dateInput);
  const deadline = await page.evaluate((value) => new Date(value).toISOString(), dateInput);
  const vietnamDeadline = await page.evaluate(
    (value) =>
      new Intl.DateTimeFormat('vi', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Ho_Chi_Minh'
      }).format(new Date(value)),
    deadline
  );
  await page.getByTestId('learning-path-assign').click();
  const review = page.getByTestId('learning-path-assignment-review');
  await expect(review.getByTestId('learning-path-review-path')).toHaveText('Paged assignment ' + RUN);
  await expect(review.getByTestId('learning-path-review-count')).toContainText('1');
  await expect(review.getByTestId('learning-path-review-people').getByRole('listitem')).toHaveText([
    `${longName} (PAGE-101-${RUN})`
  ]);
  await expect(review.getByTestId('learning-path-review-due-date')).toHaveText(vietnamDeadline);
  expect(await review.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  expect(
    await review.getByRole('region').evaluate((element) => element.scrollWidth - element.clientWidth)
  ).toBeLessThanOrEqual(1);
  await review.getByTestId('learning-path-review-cancel').click();
  await expect(page.getByTestId('learning-path-assignment-due-date')).toHaveValue(dateInput);
  await page.getByTestId('learning-path-assign').click();
  await expect(review.getByTestId('learning-path-review-due-date')).toHaveText(vietnamDeadline);
  await review.getByTestId('learning-path-assign-confirm').click();
  await expect(page.getByTestId('learning-path-assignment-result')).toBeVisible();
  const report = await apiCall<{ data: { total: number; rows: { employeeCode: string; dueDate: string }[] } }>(
    session,
    'get',
    '/learning-paths/' + plan.data.id + '/progress'
  );
  expect(report.data.total).toBe(1);
  expect(report.data.rows[0].employeeCode).toBe('PAGE-101-' + RUN);
  expect(Date.parse(report.data.rows[0].dueDate)).toBe(Date.parse(deadline));
});

test('routes MP Learning does not serve answer 404', async () => {
  for (const path of ['/proxy/unsplash', '/proxy/dash/track', '/api/auth/token-exchange']) {
    const response = await session.api.post(path, { headers: { 'cio-org-id': session.organizationId } });
    expect(response.status(), path).toBe(404);
  }
});

test('a rejected account session returns to login instead of offering a connection retry', async ({ page }) => {
  await page.context().addCookies(learnerStorage.cookies);
  await page.route('**/proxy/account', (route) =>
    route.fulfill({ status: 401, json: { success: false, message: 'Unauthorized' } })
  );

  const signedOut = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/auth/sign-out' && response.ok()
  );
  await page.goto('/lms');
  await signedOut;
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByTestId('auth-login-email')).toBeVisible();
  await expect(page.getByTestId('account-load-error')).toHaveCount(0);
});
