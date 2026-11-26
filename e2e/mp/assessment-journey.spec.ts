import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, signInAdmin } from '../helpers/mp';

test('a required knowledge check only credits a passing attempt and issues a certificate', async ({
  page,
  browser
}, info) => {
  const suffix = randomUUID().slice(0, 6).toUpperCase();
  const employeeCode = 'QUIZ' + suffix;
  const courseTitle = 'Xác minh thông tin khách hàng ' + suffix;
  const quizTitle = 'Kiểm tra quy trình xác minh ' + suffix;
  const pathTitle = 'Chuẩn nghiệp vụ CSKH ' + suffix;
  const correct = 'Dùng đúng quy trình xác minh đã được phê duyệt';
  const incorrect = 'Đọc thông tin tài khoản ngay cho người gọi';
  const secondCorrect = 'Ghi nhận và chuyển yêu cầu theo quy trình';
  const secondIncorrect = 'Chuyển dữ liệu sang hộp thư cá nhân';
  const password = 'E2e-quiz-password-1';
  const admin = await signInAdmin();
  try {
    const learner = await createEmployee(admin, {
      code: employeeCode,
      name: 'Nhân viên CSKH thử nghiệm',
      email: 'quiz-' + suffix.toLowerCase() + '@e2e.test'
    });
    const courseId = await createCourse(admin, courseTitle);
    const lessons = await apiCall<{ data: { id: string }[] }>(
      admin,
      'get',
      '/course/' + courseId + '/lesson?courseId=' + courseId
    );
    const quiz = await apiCall<{ data: { id: string } }>(admin, 'post', '/course/' + courseId + '/exercise', {
      courseId,
      lessonId: lessons.data[0].id,
      order: 2,
      title: quizTitle,
      questions: [
        {
          question: 'Cần làm gì trước khi tiết lộ thông tin tài khoản?',
          points: 159,
          options: [
            { label: correct, isCorrect: true },
            { label: incorrect, isCorrect: false }
          ]
        },
        {
          question: 'Cần làm gì nếu khách yêu cầu xử lý ngoài phạm vi?',
          points: 41,
          order: 2,
          options: [
            { label: secondCorrect, isCorrect: true },
            { label: secondIncorrect, isCorrect: false }
          ]
        }
      ]
    });
    const quizApi = '/course/' + courseId + '/exercise/' + quiz.data.id;
    const quizPage = '/courses/' + courseId + '/exercises/' + quiz.data.id;
    await apiCall(admin, 'put', quizApi, { isUnlocked: true });
    const author = await browser.newContext({ storageState: await admin.api.storageState() });
    try {
      const authorPage = await author.newPage();
      await authorPage.goto(BASE_URL + quizPage + '?tab=settings');
      const multiple = authorPage.getByRole('switch', { name: /Cho phép làm nhiều lần|Allow multiple attempts/ });
      if (!(await multiple.isChecked())) await multiple.click();
      await authorPage.getByRole('spinbutton', { name: /Số lần làm tối đa|Maximum attempts/ }).fill('2');
      await authorPage.getByRole('button', { name: /mọi bài nộp|any submission/i }).click();
      await authorPage.getByRole('option', { name: /cần đạt điểm tối thiểu|minimum score required/i }).click();
      const threshold = authorPage.getByRole('spinbutton', { name: /Ngưỡng đạt|Pass threshold/ });
      await threshold.fill('80');
      await threshold.press('Tab');
      const summary = authorPage
        .getByRole('heading', { name: /Tóm tắt cài đặt trước khi lưu|Settings summary before saving/ })
        .locator('..');
      await expect(summary).toContainText(/80\s*%/);
      await expect(summary).toContainText(/Tối đa 2 lượt|Up to 2 attempts/);
      await expect(summary).toContainText(/Khi đạt hoặc hết lượt làm|After passing or using all attempts/);
      await expect(summary).toContainText(/làm tròn đến số nguyên|rounded to the nearest whole number/);
      await authorPage.setViewportSize({ width: 390, height: 844 });
      expect(await summary.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
      if (process.env.MP_UX_SCREENSHOTS)
        await summary.screenshot({ path: info.outputPath('knowledge-check-author-policy-mobile.png') });
      await authorPage.getByRole('button', { name: /Lưu cài đặt|Save settings/ }).click();
      await expect
        .poll(async () => (await apiCall(admin, 'get', quizApi)).data)
        .toMatchObject({
          completionPolicy: 'passed',
          passThreshold: 80,
          allowMultipleAttempts: true,
          maxAttempts: 2,
          answerVisibility: 'after_completion'
        });
    } finally {
      await author.close();
    }
    const path = await apiCall<{ data: { id: string } }>(admin, 'post', '/learning-paths', {
      title: pathTitle,
      courses: [{ courseId, required: true }]
    });
    await apiCall(admin, 'post', '/learning-paths/' + path.data.id + '/assign', { employeeIds: [learner.employeeId] });
    const report = () =>
      apiCall<{ data: { rows: { completed: boolean }[] } }>(
        admin,
        'get',
        '/learning-paths/' + path.data.id + '/progress'
      );
    const certificates = () =>
      apiCall<{ data: { rows: { state: string }[] } }>(
        admin,
        'get',
        '/certificate/register?search=' + encodeURIComponent(employeeCode)
      );

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/activate?token=' + learner.token);
    await page.locator('#activation-password').fill(password);
    await page.locator('#activation-confirm').fill(password);
    await page.getByTestId('employee-activate').click();
    await expect(page.getByTestId('employee-activation-done')).toBeVisible();
    await page.goto('/login');
    await page.getByTestId('auth-login-email').fill(employeeCode);
    await page.getByTestId('auth-login-password').fill(password);
    await page.getByTestId('auth-login-submit').click();
    await page.getByTestId('learning-continue').click();
    await page.getByTestId('lesson-mark-complete').click();
    await expect(page.getByTestId('lesson-mark-complete')).toHaveCount(0);
    expect((await report()).data.rows).toMatchObject([{ completed: false }]);
    expect((await certificates()).data.rows).toHaveLength(0);

    await page.goto(quizPage);
    const requirements = page.getByTestId('exercise-start-requirements');
    await expect(requirements).toContainText(/80\s*%/);
    await expect(requirements.getByText('2', { exact: true })).toBeVisible();
    const start = page.getByTestId('exercise-start');
    expect((await start.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    if (process.env.MP_UX_SCREENSHOTS)
      await page.screenshot({ path: info.outputPath('knowledge-check-intro-mobile.png') });
    await start.click();
    await page.getByText(incorrect, { exact: true }).click();
    await page.getByRole('button', { name: /^(Tiếp theo|Next)$/ }).click();
    await page.getByText(secondCorrect, { exact: true }).click();
    const firstResult = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith(quizApi + '/submission')
    );
    await page.getByRole('button', { name: /^(Hoàn tất|Finish)$/ }).click();
    const graded = (await (await firstResult).json()).data;
    expect(graded).toMatchObject({ total: 41, answers: [{ point: null }, { point: null }] });
    await expect(page.getByTestId('exercise-answers-hidden')).toBeVisible();
    await expect(page.getByText(/^41\s*\/\s*200$/)).toBeVisible();
    await expect(page.getByTestId('exercise-attempts-left')).toContainText(/1\s*\/\s*2/);
    const afterFail = await page.request.get('/proxy' + quizApi, {
      headers: { 'cio-org-id': admin.organizationId }
    });
    expect(afterFail.ok()).toBe(true);
    expect((await afterFail.json()).data).toMatchObject({
      isComplete: false,
      answersRevealed: false,
      attemptsRemaining: 1
    });
    const history = await page.request.get('/proxy' + quizApi + '/submissions', {
      headers: { 'cio-org-id': admin.organizationId }
    });
    expect(history.ok()).toBe(true);
    expect((await history.json()).data.mySubmission).toMatchObject([
      { total: 41, answers: [{ point: null }, { point: null }] }
    ]);
    const staffHistory = await apiCall(admin, 'get', quizApi + '/submissions');
    expect(staffHistory.data).toMatchObject({
      canGrade: true,
      allSubmissions: [
        {
          total: 41,
          answers: expect.arrayContaining([
            expect.objectContaining({ point: 0 }),
            expect.objectContaining({ point: 41 })
          ])
        }
      ]
    });
    expect((await report()).data.rows).toMatchObject([{ completed: false }]);
    expect((await certificates()).data.rows).toHaveLength(0);

    await page.getByRole('button', { name: /^(Làm lại|Try again)$/i }).click();
    await start.click();
    await page.getByText(correct, { exact: true }).click();
    await page.getByRole('button', { name: /^(Tiếp theo|Next)$/ }).click();
    await page.getByText(secondIncorrect, { exact: true }).click();
    await page.getByRole('button', { name: /^(Hoàn tất|Finish)$/ }).click();
    await expect(page.getByText(/Bạn đạt 80%|You scored 80%/)).toBeVisible();
    await expect.poll(async () => (await report()).data.rows).toMatchObject([{ completed: true }]);
    await expect.poll(async () => (await certificates()).data.rows).toMatchObject([{ state: 'valid' }]);
    if (process.env.MP_UX_SCREENSHOTS)
      await page.screenshot({ path: info.outputPath('passed-knowledge-check-mobile.png') });
  } finally {
    await admin.api.dispose();
  }
});

test('course team reviews submissions from the Vietnamese list at mobile and desktop widths', async ({
  page,
  browser
}, info) => {
  const suffix = randomUUID().slice(0, 6).toUpperCase();
  const password = 'E2e-review-password-1';
  const learners = [
    { code: 'REVIEWA' + suffix, name: 'Nguyễn Thị Mai - Nhân viên CSKH ' + suffix },
    { code: 'REVIEWB' + suffix, name: 'Trần Minh An ' + suffix }
  ];
  const admin = await signInAdmin();
  let previousLocale: string | null = null;
  try {
    const courseId = await createCourse(admin, 'Thực hành xử lý yêu cầu khách hàng ' + suffix);
    const courseApi = '/course/' + courseId;
    const submissionsApi = courseApi + '/submission';
    const submissionsPage = '/courses/' + courseId + '/submissions';
    const lessons = await apiCall<{ data: { id: string }[] }>(admin, 'get', courseApi + '/lesson?courseId=' + courseId);
    const lessonId = lessons.data[0].id;

    async function createManualExercise(title: string, order: number) {
      const exercise = await apiCall<{ data: { id: string; questions: { id: number }[] } }>(
        admin,
        'post',
        courseApi + '/exercise',
        {
          courseId,
          lessonId,
          order,
          title,
          questions: [{ question: 'Mô tả cách xử lý tình huống theo quy trình.', questionTypeId: 3, points: 10 }]
        }
      );
      await apiCall(admin, 'put', courseApi + '/exercise/' + exercise.data.id, { isUnlocked: true });
      return { id: exercise.data.id, title, questionId: exercise.data.questions[0].id };
    }

    const firstExercise = await createManualExercise('Xử lý yêu cầu xác minh thông tin ' + suffix, 2);
    const secondExercise = await createManualExercise('Phản hồi khiếu nại dịch vụ ' + suffix, 3);
    const submittedIds: string[] = [];
    for (const [index, learner] of learners.entries()) {
      const employee = await createEmployee(admin, { ...learner, email: learner.code.toLowerCase() + '@e2e.test' });
      await apiCall(admin, 'post', '/employees/assignments', {
        courseIds: [courseId],
        employeeIds: [employee.employeeId],
        message: '',
        sendEmail: false
      });
      const context = await browser.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
      try {
        const learnerPage = await context.newPage();
        await learnerPage.goto('/activate?token=' + employee.token);
        await learnerPage.locator('#activation-password').fill(password);
        await learnerPage.locator('#activation-confirm').fill(password);
        await learnerPage.getByTestId('employee-activate').click();
        await expect(learnerPage.getByTestId('employee-activation-done')).toBeVisible();
        await learnerPage.goto('/login');
        await learnerPage.getByTestId('auth-login-email').fill(learner.code);
        await learnerPage.getByTestId('auth-login-password').fill(password);
        await learnerPage.getByTestId('auth-login-submit').click();
        await learnerPage.getByTestId('learning-continue').click();
        await learnerPage.getByTestId('lesson-mark-complete').click();
        await expect(learnerPage.getByTestId('lesson-mark-complete')).toHaveCount(0);

        const learnerSession = { api: learnerPage.request, organizationId: admin.organizationId };
        for (const exercise of index === 0 ? [firstExercise, secondExercise] : [firstExercise]) {
          const submitted = await apiCall<{ data: { id: string; statusId: number; gradingState: string } }>(
            learnerSession,
            'post',
            courseApi + '/exercise/' + exercise.id + '/submission',
            {
              exerciseId: exercise.id,
              answers: [{ questionId: exercise.questionId, answer: 'Ghi nhận thông tin và xử lý đúng quy trình.' }]
            }
          );
          expect(submitted.data).toMatchObject({ statusId: 2, gradingState: 'awaiting_manual' });
          submittedIds.push(submitted.data.id);
        }

        const denied = await learnerPage.request.get('/proxy' + submissionsApi + '/for-grading', {
          headers: { 'cio-org-id': admin.organizationId }
        });
        expect(denied.status()).toBe(403);
      } finally {
        await context.close();
      }
    }

    const [firstSubmissionId, secondSubmissionId, gradedSubmissionId] = submittedIds;
    const graded = await apiCall(admin, 'put', submissionsApi + '/' + gradedSubmissionId + '/grades', {
      answers: [{ questionId: firstExercise.questionId, points: 8 }],
      total: 8,
      statusId: 3
    });
    expect(graded.data).toMatchObject({ statusId: 3, gradingState: 'completed' });

    type GradingItem = {
      id: string;
      statusId: number;
      gradingState: string;
      student: { id: string; fullname: string };
      exercise: { id: string; title: string };
    };
    async function snapshot() {
      const result = await apiCall<{ data: { sections: { items: GradingItem[] }[] } }>(
        admin,
        'get',
        submissionsApi + '/for-grading'
      );
      return result.data.sections.flatMap((section) => section.items).sort((left, right) => left.id.localeCompare(right.id));
    }

    const before = await snapshot();
    expect(before).toHaveLength(3);
    expect(before).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: firstSubmissionId, statusId: 2, gradingState: 'awaiting_manual' }),
        expect.objectContaining({ id: secondSubmissionId, statusId: 2, gradingState: 'awaiting_manual' }),
        expect.objectContaining({ id: gradedSubmissionId, statusId: 3, gradingState: 'completed' })
      ])
    );
    const studentId = before.find((item) => item.id === firstSubmissionId)!.student.id;
    const secondStudentId = before.find((item) => item.id === gradedSubmissionId)!.student.id;
    expect(studentId).not.toBe(secondStudentId);

    const { profile } = await apiCall<{ profile: { locale: string | null } }>(admin, 'get', '/account/profile');
    previousLocale = profile.locale;
    await apiCall(admin, 'put', '/account/profile', { locale: 'vi' });
    await page.context().addCookies((await admin.api.storageState()).cookies);
    await page.context().addCookies([{ name: 'classroomio_locale', value: 'vi', url: BASE_URL }]);
    await page.setViewportSize({ width: 390, height: 844 });
    const submissionWrites: string[] = [];
    page.on('request', (request) => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method()) && new URL(request.url()).pathname.includes(submissionsApi)) {
        submissionWrites.push(request.url());
      }
    });
    await page.goto(submissionsPage);

    const list = page.getByTestId('submissions-list');
    const listButton = page.getByTestId('submissions-view-list');
    const boardButton = page.getByTestId('submissions-view-board');
    const rows = list.getByTestId('submissions-list-item');

    async function expectListLayout(width: number, height: number) {
      await expect(rows).toHaveCount(3);
      await expect(listButton).toHaveText('Danh sách');
      await expect(listButton).toHaveAttribute('aria-pressed', 'true');
      await expect(boardButton).toHaveText('Bảng');
      await expect(list.getByRole('heading').first()).toContainText('Cần xem và chấm');
      await expect(rows.first()).toContainText('Cần chấm thủ công');
      await expect(rows.first()).toContainText('Đang chấm');
      await expect(rows.first()).toContainText(learners[0].name);
      await expect(rows.last()).toContainText('Đã chấm điểm');
      const action = rows.first().getByRole('link');
      await expect(action).toHaveText('Xem bài nộp');
      for (const control of [listButton, boardButton, action]) {
        expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      const rowBox = (await rows.first().boundingBox())!;
      expect(rowBox.x).toBeGreaterThanOrEqual(0);
      expect(rowBox.x + rowBox.width).toBeLessThanOrEqual(width + 1);
      expect(rowBox.y + rowBox.height).toBeLessThanOrEqual(height);
      expect(await list.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    }

    await expectListLayout(390, 844);
    if (process.env.MP_UX_SCREENSHOTS)
      await page.screenshot({ path: info.outputPath('course-submissions-list-mobile.png') });

    async function chooseFilter(testId: string, label: string) {
      await page.getByTestId(testId).click();
      await page.getByRole('checkbox', { name: label, exact: true }).click();
      await page.keyboard.press('Escape');
    }

    await chooseFilter('submissions-filter-students', learners[0].name);
    await expect(rows).toHaveCount(2);
    await expect.poll(() => new URL(page.url()).searchParams.get('students')).toBe(studentId);
    await chooseFilter('submissions-filter-exercises', firstExercise.title);
    await expect(rows).toHaveCount(1);
    await expect.poll(() => new URL(page.url()).searchParams.get('exercises')).toBe(firstExercise.id);
    await expect(rows.first()).toContainText(firstExercise.title);
    const action = rows.first().getByRole('link');
    await action.focus();
    await expect(action).toBeFocused();
    await action.press('Enter');
    const modal = page.getByRole('dialog');
    await expect(modal.getByRole('heading', { name: firstExercise.title })).toBeVisible();
    await expect(modal).toContainText(learners[0].name);
    await expect(modal).toContainText('Gửi điểm');
    await expect.poll(() => new URL(page.url()).searchParams.get('submissionId')).toBe(firstSubmissionId);
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
    await expect.poll(() => new URL(page.url()).searchParams.get('submissionId')).toBeNull();
    await expect(listButton).toHaveAttribute('aria-pressed', 'true');
    await expect(rows).toHaveCount(1);
    expect(new URL(page.url()).searchParams.get('students')).toBe(studentId);
    expect(new URL(page.url()).searchParams.get('exercises')).toBe(firstExercise.id);

    await page.setViewportSize({ width: 1440, height: 900 });
    await boardButton.click();
    await expect(list).toHaveCount(0);
    await expect(page.getByTestId('submissions-board-card')).toContainText(firstExercise.title);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(boardButton).toHaveAttribute('aria-pressed', 'true');
    await listButton.click();
    await expect(rows).toHaveCount(1);
    expect(new URL(page.url()).searchParams.get('students')).toBe(studentId);
    expect(new URL(page.url()).searchParams.get('exercises')).toBe(firstExercise.id);
    await page.getByTestId('submissions-filter-reset').click();
    await expect(rows).toHaveCount(3);
    await expect.poll(() => new URL(page.url()).searchParams.has('students')).toBe(false);
    await expect.poll(() => new URL(page.url()).searchParams.has('exercises')).toBe(false);

    await chooseFilter('submissions-filter-students', learners[1].name);
    await expect(rows).toHaveCount(1);
    await chooseFilter('submissions-filter-exercises', secondExercise.title);
    await expect(rows).toHaveCount(0);
    await expect(list).toContainText('Không có kết quả phù hợp');
    await page.getByTestId('submissions-filter-reset').click();
    await page.setViewportSize({ width: 1440, height: 900 });
    await expectListLayout(1440, 900);
    if (process.env.MP_UX_SCREENSHOTS)
      await page.screenshot({ path: info.outputPath('course-submissions-list-desktop.png') });

    expect(submissionWrites).toEqual([]);
    expect(await snapshot()).toEqual(before);
  } finally {
    try {
      if (previousLocale && previousLocale !== 'vi') {
        await apiCall(admin, 'put', '/account/profile', { locale: previousLocale });
      }
    } finally {
      await admin.api.dispose();
    }
  }
});
