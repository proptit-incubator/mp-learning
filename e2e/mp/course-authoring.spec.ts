import { randomUUID } from 'node:crypto';
import { expect, request, test } from '@playwright/test';
import { apiCall, BASE_URL, createEmployee, signInAdmin } from '../helpers/mp';

test('L&D authors a chapter, exercise and auto-graded question in the course builder', async ({ page }, info) => {
  page.setDefaultTimeout(12_000);
  const suffix = randomUUID().slice(0, 6).toUpperCase();
  const courseTitle = 'Thực hành quy trình CSKH ' + suffix;
  const chapterTitle = 'Xác minh chủ tài khoản ' + suffix;
  const quizTitle = 'Bài kiểm tra của L&D ' + suffix;
  const prompt = 'Nên làm gì trước khi tiếp tục hỗ trợ?';
  const correct = 'Xác minh danh tính trước';
  const wrong = 'Tiết lộ thông tin trước';
  const admin = await signInAdmin();
  const authorApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
  try {
    const authorCode = 'LND-' + suffix;
    const author = await createEmployee(admin, {
      code: authorCode,
      name: 'Điều phối viên đào tạo kiểm thử',
      email: 'lnd-' + suffix.toLowerCase() + '@e2e.test',
      roles: ['LND']
    });
    const learner = await createEmployee(admin, {
      code: 'LEARN-' + suffix,
      name: 'Nhân viên kiểm thử',
      email: 'learner-author-' + suffix.toLowerCase() + '@e2e.test'
    });
    const password = randomUUID() + 'Aa1!';
    await apiCall(admin, 'post', '/employees/activation', { token: author.token, password });
    await apiCall(admin, 'post', '/employees/activation', { token: learner.token, password });
    const signedIn = await authorApi.post('/api/auth/sign-in/email', { data: { email: authorCode, password } });
    expect(signedIn.ok()).toBe(true);
    const lnd = { api: authorApi, organizationId: admin.organizationId };
    expect((await apiCall(lnd, 'get', '/employees/access')).data).toMatchObject({
      canManageCourses: true,
      canAssignTraining: true,
      canViewOrgReports: true,
      canManagePeople: false,
      canGrantRoles: false
    });
    const course = await apiCall<{ data: { course: { id: string } } }>(lnd, 'post', '/course', {
      title: courseTitle,
      description: 'Khóa học kiểm thử end-to-end',
      organizationId: lnd.organizationId
    });
    const courseId = course.data.course.id;
    const coursePath = '/course/' + courseId;
    const builderPath = '/courses/' + courseId + '/lessons';
    await page.context().addCookies((await authorApi.storageState()).cookies);
    const originalViewport = page.viewportSize() ?? { width: 1280, height: 900 };
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/courses/' + courseId + '/settings#publish');
    const checklist = page.getByRole('region', {
      name: /^(Danh sách kiểm tra trước khi xuất bản|Publication checklist)$/
    });
    const contentLabel =
      /^(Ít nhất một bài học hoặc bài tập có nội dung và không bị ẩn|At least one shown lesson or exercise with learning content)$/;
    const contentCheck = checklist.getByRole('listitem').filter({ has: page.getByRole('link', { name: contentLabel }) });
    const contentLink = contentCheck.getByRole('link', { name: contentLabel });
    const savedDraft = /Trạng thái xuất bản đã lưu: Chưa xuất bản\.|Saved publication status: Unpublished\./;
    const pendingPublish = /Khóa học sẽ được xuất bản khi bạn lưu\.|The course will be published when you save\./;
    const savedPublished = /Trạng thái xuất bản đã lưu: Đã xuất bản\.|Saved publication status: Published\./;
    await expect(checklist).toBeVisible();
    await expect(contentLink).toHaveAttribute('href', builderPath);
    await expect(contentCheck).toContainText(
      /Số mục có nội dung học tập đã xác định và không bị ẩn: 0\.|Shown items with confirmed learning content: 0\./
    );
    await expect(contentCheck.getByText(/^(Cần xem lại|Review)$/)).toBeVisible();
    await expect(contentCheck).toContainText(
      /Thêm tài liệu, câu hỏi hoặc buổi học trực tuyến|Add materials, questions or a live session/
    );
    await expect(checklist).toContainText(savedDraft);
    const publish = page.locator('#is-published');
    await expect(publish).not.toBeChecked();
    await publish.click();
    await expect(publish).toBeChecked();
    await expect(checklist).toContainText(savedDraft);
    await expect(checklist).toContainText(pendingPublish);
    expect((await apiCall(lnd, 'get', coursePath)).data).toMatchObject({ isPublished: false });
    await page.getByTestId('page-settings-save').click();
    await expect.poll(async () => (await apiCall(lnd, 'get', coursePath)).data).toMatchObject({ isPublished: true });
    await expect(checklist).toContainText(savedPublished);
    await expect(checklist).not.toContainText(pendingPublish);

    await apiCall(lnd, 'post', coursePath + '/lesson', {
      title: 'Bài 1: Giới thiệu',
      courseId,
      order: 1,
      isUnlocked: true,
      note: '<p>Nội dung bài học</p>'
    });
    await page.reload();
    await expect(contentCheck).toContainText(
      /Số mục có nội dung học tập đã xác định và không bị ẩn: 1\.|Shown items with confirmed learning content: 1\./
    );
    await expect(contentCheck.getByText(/^(Đạt|Met)$/)).toBeVisible();
    await expect(checklist).toContainText(savedPublished);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
    await page.setViewportSize(originalViewport);
    await contentLink.click();
    await expect(page).toHaveURL(builderPath);
    const add = page.getByRole('main').getByRole('button', { name: /^(Thêm nội dung|Add content)$/ });
    await add.click();
    const dialog = page.getByRole('dialog', { name: /Thêm nội dung|Add content/ });
    await dialog.getByRole('radio', { name: /^(Chương|Section)/ }).click();
    await dialog.getByRole('textbox', { name: /Tiêu đề chương|Section title/i }).fill(chapterTitle);
    await dialog.getByRole('button', { name: /^(Tạo chương|Create section|Tạo|Create)$/ }).click();
    await expect(dialog.getByText(chapterTitle, { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: /^(Thêm nội dung|Add content)$/ }).click();
    await dialog.getByRole('radio', { name: /^(Bài tập|Exercise)/ }).click();
    await dialog.getByPlaceholder(/Tên bài tập|Exercise name/).fill(quizTitle);
    await dialog.getByRole('button', { name: /^(Hoàn tất|Finish)$/ }).click();
    await expect(dialog.getByText(quizTitle, { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: /Mở ngay|Open now/ }).click();

    await expect(page).toHaveURL(/\/exercises\/[0-9a-f-]+$/);
    const exerciseId = new URL(page.url()).pathname.split('/').at(-1)!;
    const exerciseApi = '/course/' + courseId + '/exercise/' + exerciseId;
    const questions = page.getByRole('tabpanel', { name: /Câu hỏi|Questions/ });
    const editors = questions.locator('[id^="exercise-question-"]');
    await expect(editors).toHaveCount(1);
    await page.getByRole('button', { name: /^(Thêm câu hỏi|Add question)$/i }).click();
    await expect(editors).toHaveCount(2);
    const followUp = 'Khi nào cần chuyển yêu cầu cho trưởng nhóm?';
    for (const [index, title] of [prompt, followUp].entries()) {
      const editor = editors.nth(index);
      await editor.getByPlaceholder(/Nội dung câu hỏi|Question prompt/).fill(title);
      await editor.getByPlaceholder(/^(Lựa chọn|Option) 1$/).fill(correct);
      await editor.getByRole('button', { name: /^(Thêm lựa chọn|Add option)$/i }).click();
      await editor.getByPlaceholder(/^(Lựa chọn|Option) 2$/).fill(wrong);
      await editor
        .getByRole('button', { name: /Đánh dấu lựa chọn là đáp án đúng|Mark option as correct/ })
        .first()
        .click();
    }
    await page.getByRole('button', { name: /^(Lưu|Save)$/ }).click();

    await expect
      .poll(async () => (await apiCall(lnd, 'get', exerciseApi)).data)
      .toMatchObject({
        title: quizTitle,
        sectionId: expect.any(String),
        questions: [prompt, followUp].map((title) => ({
          title,
          options: expect.arrayContaining([
            expect.objectContaining({ label: correct, isCorrect: true }),
            expect.objectContaining({ label: wrong, isCorrect: false })
          ])
        }))
      });
    await page.reload();
    const prompts = questions.getByPlaceholder(/Nội dung câu hỏi|Question prompt/);
    await expect(prompts).toHaveCount(2);
    await expect(prompts.first()).toHaveValue(prompt);
    await expect(prompts.last()).toHaveValue(followUp);
    if (process.env.MP_UX_SCREENSHOTS)
      await page.screenshot({ path: info.outputPath('authored-knowledge-check-desktop.png') });

    const pathTitle = 'Lộ trình của điều phối viên ' + suffix;
    const trainingPath = await apiCall<{ data: { id: string } }>(lnd, 'post', '/learning-paths', {
      title: pathTitle,
      courses: [{ courseId }]
    });
    await apiCall(lnd, 'post', '/learning-paths/' + trainingPath.data.id + '/assign', {
      employeeIds: [learner.employeeId]
    });
    await page.goto('/lms/employees');
    await page.getByTestId('employee-tab-learning-paths').click();
    await page.getByTestId('learning-path-report-select').selectOption(trainingPath.data.id);
    await page.getByTestId('learning-path-load-report').click();
    await expect(page.getByTestId('learning-path-report-row').filter({ hasText: 'LEARN-' + suffix })).toBeVisible();
  } finally {
    await authorApi.dispose();
    await admin.api.dispose();
  }
});
