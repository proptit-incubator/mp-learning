import { randomUUID } from 'node:crypto';
import { expect, request, test } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, signInAdmin } from '../helpers/mp';

test('L&D copies a published internal course as a private draft without its live data', async ({ page }) => {
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const authorApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
  const learnerApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });

  try {
    const authorCode = `COPY-LND-${suffix}`;
    const learnerCode = `COPY-EMP-${suffix}`;
    const author = await createEmployee(admin, {
      code: authorCode,
      name: `Điều phối viên đào tạo ${suffix}`,
      email: `${authorCode.toLowerCase()}@e2e.test`,
      roles: ['LND']
    });
    const learner = await createEmployee(admin, {
      code: learnerCode,
      name: `Nhân viên kiểm thử ${suffix}`,
      email: `${learnerCode.toLowerCase()}@e2e.test`
    });
    const password = `${randomUUID()}Aa1!`;
    await apiCall(admin, 'post', '/employees/activation', { token: author.token, password });
    await apiCall(admin, 'post', '/employees/activation', { token: learner.token, password });
    expect((await authorApi.post('/api/auth/sign-in/email', { data: { email: authorCode, password } })).ok()).toBe(true);
    expect((await learnerApi.post('/api/auth/sign-in/email', { data: { email: learnerCode, password } })).ok()).toBe(true);
    const organizationId = admin.organizationId;
    const lnd = { api: authorApi, organizationId };
    const employee = { api: learnerApi, organizationId };
    const headers = { 'cio-org-id': organizationId };
    expect((await apiCall(lnd, 'get', '/employees/access')).data).toMatchObject({ canManageCourses: true });

    const courseTitle = `Quy trình hỗ trợ ${suffix}`;
    const copyTitle = `Bản nháp quy trình hỗ trợ ${suffix}`;
    const courseId = await createCourse(lnd, courseTitle);
    const coursePath = `/course/${courseId}`;
    const { data: initialCourse } = await apiCall<{ data: { group: { members: { profileId: string }[] } } }>(
      lnd,
      'get',
      coursePath
    );
    const authorProfileId = initialCourse.group.members[0].profileId;
    const { data: lessons } = await apiCall<{ data: { id: string; title: string; note: string }[] }>(
      lnd,
      'get',
      `${coursePath}/lesson?courseId=${courseId}`
    );
    expect(lessons).toHaveLength(1);
    const [lesson] = lessons;
    const lessonPath = `${coursePath}/lesson/${lesson.id}`;
    const exerciseTitle = `Kiểm tra quy trình ${suffix}`;
    const questionTitle = 'Cần xác minh thông tin gì trước khi hỗ trợ?';
    const options = [
      { label: 'Danh tính khách hàng', isCorrect: true },
      { label: 'Thông tin không liên quan', isCorrect: false }
    ];
    const { data: exercise } = await apiCall<{ data: { id: string } }>(lnd, 'post', `${coursePath}/exercise`, {
      courseId,
      lessonId: lesson.id,
      order: 2,
      title: exerciseTitle,
      questions: [{ question: questionTitle, points: 1, options }]
    });
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [courseId],
      employeeIds: [learner.employeeId],
      message: '',
      sendEmail: false
    });
    const completionPath = `${lessonPath}/completion`;
    await apiCall(employee, 'put', completionPath, { isComplete: true });
    expect((await apiCall(employee, 'get', completionPath)).data).toMatchObject({ isComplete: true });

    const liveFields = {
      lessonAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
      callUrl: `https://meet.example.invalid/${suffix}`,
      recordingUrl: `https://recordings.example.invalid/${suffix}`,
      teacherId: authorProfileId,
      sessionDurationMinutes: 60,
      sessionConfirmationCapacity: 12,
      public: true,
      isComplete: true
    };
    const { data: sourceLesson } = await apiCall(lnd, 'put', lessonPath, liveFields);
    expect(sourceLesson).toMatchObject({ ...liveFields, lessonAt: expect.any(String) });
    const referencePath = `${coursePath}/quick-reference/author`;
    const published = { title: 'Quy trình tiếp nhận yêu cầu', steps: ['Xác minh danh tính khách hàng.'] };
    const revised = { ...published, steps: ['Nội dung đang chỉnh sửa.'] };
    await apiCall(lnd, 'put', referencePath, { action: 'publish', card: published });
    await apiCall(lnd, 'put', referencePath, { action: 'save', card: revised });
    const { data: sourceCourse } = await apiCall<{ data: { group: { members: { profileId: string }[] } } }>(
      lnd,
      'get',
      coursePath
    );
    expect(sourceCourse.group.members).toHaveLength(2);

    await page.context().addCookies((await authorApi.storageState()).cookies);
    await page.addInitScript(() => localStorage.setItem('courseView', 'list'));
    await page.goto(`/courses?search=${encodeURIComponent(courseTitle)}`);
    const row = page.getByRole('link').filter({ hasText: courseTitle });
    await row.getByRole('button', { name: /^(Thao tác với khóa học|Course actions)$/ }).click();
    await page.getByRole('menuitem', { name: /^(Nhân bản|Clone)$/ }).click();
    const dialog = page.getByRole('dialog', { name: /^(Sao chép khóa học thành bản nháp|Copy course as draft)$/ });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(/thẻ tra cứu nhanh đã xuất bản|published quick reference/);
    await expect(dialog).toContainText(/Cần xem lại bản nháp trước khi xuất bản|Review the draft before publishing/);
    const name = dialog.getByRole('textbox', { name: /^(Tên khóa học|Course name)$/ });
    await expect(name).toHaveValue(courseTitle);
    await name.fill(copyTitle);
    const [copied] = await Promise.all([
      page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === `/proxy${coursePath}/copy-draft` && response.request().method() === 'POST'
      ),
      dialog.getByRole('button', { name: /^(Sao chép thành bản nháp|Copy as draft)$/ }).click()
    ]);
    expect(copied.ok(), await copied.text()).toBe(true);
    const { course: clone } = await copied.json();
    expect(clone).toMatchObject({ title: copyTitle, isPublished: false, publicForAll: false, isTemplate: false });
    expect(clone.id).not.toBe(courseId);
    await expect(page).toHaveURL(new RegExp(`/courses/${clone.id}(?:/|$)`));

    const clonePath = `/course/${clone.id}`;
    expect((await apiCall(lnd, 'get', clonePath)).data).toMatchObject({
      title: copyTitle,
      isPublished: false,
      publicForAll: false,
      org: { id: organizationId },
      group: { members: [expect.objectContaining({ profileId: authorProfileId })] }
    });
    const { data: copiedLessons } = await apiCall<{ data: { id: string }[] }>(
      lnd,
      'get',
      `${clonePath}/lesson?courseId=${clone.id}`
    );
    expect(copiedLessons).toHaveLength(1);
    const [copiedLesson] = copiedLessons;
    expect(copiedLesson.id).not.toBe(lesson.id);
    expect(copiedLesson).toMatchObject({
      title: lesson.title,
      note: lesson.note,
      public: false,
      isComplete: false,
      lessonAt: null,
      callUrl: null,
      teacherId: null,
      recordingUrl: null,
      sessionDurationMinutes: null,
      sessionConfirmationCapacity: null
    });
    const { data: copiedExercises } = await apiCall<{ data: { id: string }[] }>(lnd, 'get', `${clonePath}/exercise`);
    expect(copiedExercises).toHaveLength(1);
    expect(copiedExercises[0].id).not.toBe(exercise.id);
    expect((await apiCall(lnd, 'get', `${clonePath}/exercise/${copiedExercises[0].id}`)).data).toMatchObject({
      title: exerciseTitle,
      lessonId: copiedLesson.id,
      questions: [{ title: questionTitle, options: expect.arrayContaining(options.map(expect.objectContaining)) }]
    });
    expect((await apiCall(lnd, 'get', `${clonePath}/quick-reference/author`)).data).toEqual({
      draft: published,
      published: null,
      publishedAt: null, reviewedAt: null, reviewDueDate: null, draftReviewDueDate: null, publishedRevision: null
    });

    expect((await apiCall(lnd, 'get', coursePath)).data).toMatchObject({
      title: courseTitle,
      isPublished: true,
      group: { members: sourceCourse.group.members }
    });
    expect((await apiCall(lnd, 'get', `${coursePath}/lesson?courseId=${courseId}`)).data).toEqual([sourceLesson]);
    expect((await apiCall(lnd, 'get', referencePath)).data).toEqual({ draft: revised, published, publishedAt: expect.any(String), reviewedAt: expect.any(String), reviewDueDate: null, draftReviewDueDate: null, publishedRevision: expect.any(String) });
    expect((await apiCall(employee, 'get', completionPath)).data).toMatchObject({ isComplete: true });
    expect((await apiCall(employee, 'get', `${coursePath}/quick-reference`)).data).toEqual({ card: published, saved: false, publishedAt: expect.any(String), reviewedAt: expect.any(String), reviewDueDate: null });
    expect((await learnerApi.get(`/proxy${clonePath}`, { headers })).status()).toBe(403);
    expect((await learnerApi.get(`/proxy${clonePath}/quick-reference`, { headers })).status()).toBe(404);

    const deniedCopy = { title: `Denied ${suffix}`, slug: `denied-${suffix.toLowerCase()}` };
    const denied = await learnerApi.post(`/proxy${coursePath}/copy-draft`, { headers, data: deniedCopy });
    expect(denied.status()).toBe(403);
    const foreign = await authorApi.post(`/proxy${coursePath}/copy-draft`, {
      headers: { 'cio-org-id': randomUUID() },
      data: deniedCopy
    });
    expect(foreign.status()).toBe(404);
    expect((await foreign.json()).code).toBe('ORGANIZATION_NOT_FOUND');
  } finally {
    await authorApi.dispose();
    await learnerApi.dispose();
    await admin.api.dispose();
  }
});
