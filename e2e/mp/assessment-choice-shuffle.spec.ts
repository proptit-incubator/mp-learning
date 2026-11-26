import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, signInAdmin } from '../helpers/mp';

type QuestionSnapshot = {
  id: number;
  questionTypeId: number;
  settings: Record<string, unknown>;
  options: { id: number; label: string; isCorrect: boolean }[];
};

type ExerciseSnapshot = {
  shuffleAnswerChoices: boolean;
  answersRevealed: boolean;
  questions: QuestionSnapshot[];
  sections: { questions: QuestionSnapshot[] }[];
};

function optionOrders(exercise: ExerciseSnapshot) {
  return exercise.questions.map((question) => question.options.map((option) => option.id));
}

test('optional answer choice shuffle persists and keeps learner selections tied to option IDs', async ({
  page,
  browser
}) => {
  const suffix = randomUUID().slice(0, 6).toUpperCase();
  const employeeCode = 'SHUF' + suffix;
  const password = 'E2e-shuffle-password-1';
  const admin = await signInAdmin();
  try {
    const learner = await createEmployee(admin, {
      code: employeeCode,
      name: 'Nhân viên kiểm thử xáo trộn',
      email: 'shuffle-' + suffix.toLowerCase() + '@e2e.test'
    });
    const courseId = await createCourse(admin, 'Kiểm tra xáo trộn ' + suffix);
    const lessons = await apiCall<{ data: { id: string }[] }>(
      admin,
      'get',
      '/course/' + courseId + '/lesson?courseId=' + courseId
    );
    const quiz = await apiCall<{ data: { id: string } }>(admin, 'post', '/course/' + courseId + '/exercise', {
      courseId,
      lessonId: lessons.data[0].id,
      order: 2,
      title: 'Kiểm tra lựa chọn ' + suffix
    });
    const quizApi = '/course/' + courseId + '/exercise/' + quiz.data.id;
    const quizPage = '/courses/' + courseId + '/exercises/' + quiz.data.id;
    const sectionId = randomUUID();
    await apiCall(admin, 'put', quizApi, {
      isUnlocked: true,
      answerVisibility: 'never',
      sectionDisplayMode: 'all_questions',
      sections: [{ id: sectionId, title: 'Kiểm tra', order: 1 }],
      questions: [
        {
          question: 'Choose one option',
          questionTypeId: 1,
          exerciseSectionId: sectionId,
          order: 1,
          points: 40,
          options: Array.from({ length: 10 }, (_, index) => ({
            label: 'Shuffle single option ' + (index + 1),
            isCorrect: index === 0
          }))
        },
        {
          question: 'Choose two options',
          questionTypeId: 2,
          exerciseSectionId: sectionId,
          order: 2,
          points: 40,
          options: Array.from({ length: 10 }, (_, index) => ({
            label: 'Shuffle multiple option ' + (index + 1),
            isCorrect: index === 0 || index === 2
          }))
        },
        {
          question: 'Is this statement true?',
          questionTypeId: 4,
          exerciseSectionId: sectionId,
          order: 3,
          points: 20,
          settings: { correctValue: true },
          options: [
            { label: 'True', isCorrect: true },
            { label: 'False', isCorrect: false }
          ]
        }
      ]
    });

    const staffExercise = async () => (await apiCall<{ data: ExerciseSnapshot }>(admin, 'get', quizApi)).data;
    const canonical = await staffExercise();
    expect(canonical.shuffleAnswerChoices).toBe(false);
    expect(canonical.questions.map((question) => question.questionTypeId)).toEqual([1, 2, 4]);

    const path = await apiCall<{ data: { id: string } }>(admin, 'post', '/learning-paths', {
      title: 'Lộ trình kiểm thử xáo trộn ' + suffix,
      courses: [{ courseId, required: true }]
    });
    await apiCall(admin, 'post', '/learning-paths/' + path.data.id + '/assign', { employeeIds: [learner.employeeId] });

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

    const learnerExercise = async () => {
      const response = await page.request.get('/proxy' + quizApi, {
        headers: { 'cio-org-id': admin.organizationId }
      });
      expect(response.ok()).toBe(true);
      return ((await response.json()) as { data: ExerciseSnapshot }).data;
    };
    const disabled = await learnerExercise();
    expect(disabled.shuffleAnswerChoices).toBe(false);
    expect(disabled.answersRevealed).toBe(false);
    expect(optionOrders(disabled)).toEqual(optionOrders(canonical));

    const author = await browser.newContext({ storageState: await admin.api.storageState() });
    try {
      const authorPage = await author.newPage();
      await authorPage.goto(BASE_URL + quizPage + '?tab=settings');
      const shuffle = authorPage.getByRole('switch', { name: /Xáo trộn lựa chọn đáp án|Shuffle answer choices/ });
      await expect(shuffle).not.toBeChecked();
      await shuffle.click();
      await authorPage.getByRole('button', { name: /Lưu cài đặt|Save settings/ }).click();
      await expect.poll(async () => (await staffExercise()).shuffleAnswerChoices).toBe(true);
      await authorPage.reload();
      await expect(shuffle).toBeChecked();
    } finally {
      await author.close();
    }

    const staffAfter = await staffExercise();
    expect(staffAfter.questions).toEqual(canonical.questions);
    expect(staffAfter.sections).toEqual(canonical.sections);
    expect(staffAfter.answersRevealed).toBe(true);

    await page.goto(quizPage);
    const shuffled = await learnerExercise();
    expect(shuffled).toMatchObject({ shuffleAnswerChoices: true, answersRevealed: false });
    expect(shuffled.questions.map((question) => question.id)).toEqual(canonical.questions.map((question) => question.id));
    expect(optionOrders(shuffled).slice(0, 2)).not.toEqual(optionOrders(canonical).slice(0, 2));
    expect(optionOrders(shuffled)[2]).toEqual(optionOrders(canonical)[2]);
    expect(shuffled.sections[0].questions).toEqual(shuffled.questions);
    for (const [index, question] of shuffled.questions.entries()) {
      expect(question.options.map((option) => option.id).sort((a, b) => a - b)).toEqual(
        canonical.questions[index].options.map((option) => option.id).sort((a, b) => a - b)
      );
      expect(question.options.every((option) => !option.isCorrect)).toBe(true);
      expect(question.settings).not.toHaveProperty('correctValue');
    }

    const start = page.getByTestId('exercise-start');
    const startSection = page.getByRole('button', { name: /^(Bắt đầu phần|Start section)$/ });
    const radioChoices = page.getByRole('radio', { name: /^Shuffle single option \d+$/ });
    const checkboxChoices = page.getByRole('checkbox', { name: /^Shuffle multiple option \d+$/ });
    const expectedRadioLabels = shuffled.questions[0].options.map((option) => option.label);
    const expectedCheckboxLabels = shuffled.questions[1].options.map((option) => option.label);
    const expectChoiceOrder = async () => {
      await expect(radioChoices).toHaveCount(expectedRadioLabels.length);
      await expect(checkboxChoices).toHaveCount(expectedCheckboxLabels.length);
      for (const [index, label] of expectedRadioLabels.entries()) {
        await expect(radioChoices.nth(index)).toHaveAccessibleName(label);
      }
      for (const [index, label] of expectedCheckboxLabels.entries()) {
        await expect(checkboxChoices.nth(index)).toHaveAccessibleName(label);
      }
    };
    await start.click();
    await startSection.click();
    await expectChoiceOrder();
    await page.reload();
    expect(optionOrders(await learnerExercise())).toEqual(optionOrders(shuffled));
    await start.click();
    await startSection.click();
    await expectChoiceOrder();

    await page.getByRole('radio', { name: 'Shuffle single option 1', exact: true }).click();
    await page.getByRole('checkbox', { name: 'Shuffle multiple option 1', exact: true }).click();
    await page.getByRole('checkbox', { name: 'Shuffle multiple option 3', exact: true }).click();
    await page.getByRole('radio', { name: /^(Đúng|True)$/ }).click();
    await expectChoiceOrder();

    const result = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith(quizApi + '/submission')
    );
    await page.getByRole('button', { name: /^(Hoàn tất|Finish)$/ }).click();
    const submission = await result;
    expect(submission.ok()).toBe(true);
    expect((await submission.json()).data).toMatchObject({
      total: 100,
      answers: [{ point: null }, { point: null }, { point: null }]
    });
    await expect(page.getByTestId('exercise-answers-hidden')).toBeVisible();
    const afterSubmit = await learnerExercise();
    expect(afterSubmit.answersRevealed).toBe(false);
    expect(optionOrders(afterSubmit)).toEqual(optionOrders(shuffled));
    expect(afterSubmit.questions.flatMap((question) => question.options).every((option) => !option.isCorrect)).toBe(true);
  } finally {
    await admin.api.dispose();
  }
});
