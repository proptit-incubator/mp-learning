import { randomUUID } from 'node:crypto';
import { expect, request, test } from '@playwright/test';
import { apiCall, BASE_URL, createEmployee, signInAdmin } from '../helpers/mp';

test('enrolled Vietnamese learner finds visible course content by title without bypassing locks', async ({ page }, testInfo) => {
  const suffix = randomUUID().slice(0, 8);
  const admin = await signInAdmin();
  const learnerApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });

  try {
    const employeeCode = `FIND-${suffix}`;
    const password = `${randomUUID()}Aa1!`;
    const learner = await createEmployee(admin, {
      code: employeeCode,
      name: `Nhân viên kiểm thử ${suffix}`,
      email: `find-${suffix}@e2e.test`
    });
    await apiCall(admin, 'post', '/employees/activation', { token: learner.token, password });
    const login = await learnerApi.post('/api/auth/sign-in/email', { data: { email: employeeCode, password } });
    expect(login.ok()).toBe(true);
    const learnerSession = { api: learnerApi, organizationId: admin.organizationId };
    await apiCall(learnerSession, 'put', '/account/profile', { locale: 'vi' });

    const createdCourse = await apiCall<{ data: { course: { id: string } } }>(admin, 'post', '/course', {
      title: `Chăm sóc khách hàng ${suffix}`,
      description: 'Khóa học kiểm thử end-to-end',
      organizationId: admin.organizationId
    });
    const courseId = createdCourse.data.course.id;
    const coursePath = `/course/${courseId}`;
    const contentsPath = `/courses/${courseId}/lessons`;
    const sectionTitle = 'Tiếp nhận phản hồi';
    const lessonTitle = 'Đối thoại với khách hàng';
    const exerciseTitle = 'Bài tập đối thoại';
    const lockedTitle = 'Đối thoại nâng cao';
    const hiddenTitle = 'Đối thoại nội bộ';
    const otherTitle = 'Giới thiệu quy trình';
    const { data: section } = await apiCall<{ data: { id: string } }>(admin, 'post', `${coursePath}/section`, {
      courseId,
      title: sectionTitle,
      order: 1
    });

    async function addLesson(title: string, order: number, isUnlocked: boolean, optional = false) {
      const { data: lesson } = await apiCall<{ data: { id: string } }>(admin, 'post', `${coursePath}/lesson`, {
        courseId,
        sectionId: section.id,
        title,
        order,
        isUnlocked,
        note: '<p>Nội dung bài học kiểm thử</p>'
      });
      if (optional) {
        await apiCall(admin, 'put', `${coursePath}/lesson/${lesson.id}`, { completionPolicy: 'none' });
      }
      return lesson.id;
    }

    await addLesson(otherTitle, 1, true, true);
    const lessonId = await addLesson(lessonTitle, 2, true, true);
    const { data: exercise } = await apiCall<{ data: { id: string } }>(admin, 'post', `${coursePath}/exercise`, {
      courseId,
      sectionId: section.id,
      title: exerciseTitle,
      order: 3,
      questions: [
        {
          question: 'Nên làm gì khi khách hàng phản hồi?',
          questionTypeId: 1,
          points: 1,
          options: [
            { label: 'Lắng nghe', isCorrect: true },
            { label: 'Ngắt lời', isCorrect: false }
          ]
        }
      ]
    });
    await apiCall(admin, 'put', `${coursePath}/exercise/${exercise.id}`, { isUnlocked: true });
    const lockedId = await addLesson(lockedTitle, 4, true);
    await addLesson(hiddenTitle, 5, false);
    await apiCall(admin, 'put', coursePath, { isPublished: true, metadata: { progressionMode: 'sequential' } });
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [courseId],
      employeeIds: [learner.employeeId],
      message: '',
      sendEmail: false
    });

    const { data: learnerCourse } = await apiCall<{
      data: { content: { sections: { id: string; items: { id: string; title: string; accessible: boolean }[] }[] } };
    }>(learnerSession, 'get', coursePath);
    const items = learnerCourse.content.sections.find((entry) => entry.id === section.id)?.items;
    expect(items).toEqual([
      expect.objectContaining({ title: otherTitle, accessible: true }),
      expect.objectContaining({ id: lessonId, title: lessonTitle, accessible: true }),
      expect.objectContaining({ id: exercise.id, title: exerciseTitle, accessible: true }),
      expect.objectContaining({ id: lockedId, title: lockedTitle, accessible: false })
    ]);

    await page.context().addCookies((await learnerApi.storageState()).cookies);
    await page.context().addCookies([{ name: 'classroomio_locale', value: 'vi', url: BASE_URL }]);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(contentsPath);

    const search = page.getByTestId('course-content-search');
    const clear = page.getByTestId('course-content-search-clear');
    const results = page.getByTestId('course-content-search-results');
    const outline = page.locator(`#section-${section.id}`);
    const lessonPath = `${contentsPath}/${lessonId}`;
    const exercisePath = `/courses/${courseId}/exercises/${exercise.id}`;

    await expect(search).toHaveAccessibleName('Tìm bài học hoặc bài tập');
    await expect(search).toHaveValue('');
    await expect(outline.getByRole('link', { name: lessonTitle, exact: true })).toHaveAttribute('href', lessonPath);
    await expect(outline.getByRole('link', { name: exerciseTitle, exact: true })).toHaveAttribute('href', exercisePath);
    await expect(outline.getByRole('link', { name: lockedTitle, exact: true })).toHaveAttribute('href', contentsPath);
    await expect(page.getByText(hiddenTitle, { exact: true })).toHaveCount(0);

    await search.fill('  DOI THOAI  ');
    await expect(results.getByRole('link')).toHaveText([lessonTitle, exerciseTitle]);
    await expect(results.getByRole('listitem')).toHaveCount(3);
    await expect(results.getByRole('listitem').nth(0)).toContainText(sectionTitle);
    await expect(results.getByRole('listitem').nth(2)).toContainText(lockedTitle);
    await expect(results.getByRole('listitem').nth(2).getByRole('link')).toHaveCount(0);
    await expect(results.getByRole('listitem').nth(2)).toContainText('Nội dung này đang bị khóa');
    await expect(results.getByText(hiddenTitle, { exact: true })).toHaveCount(0);
    await expect(outline).toHaveCount(0);
    await expect(page).toHaveURL(new URL(contentsPath, BASE_URL).href);

    for (const viewport of [
      { width: 390, height: 844, name: 'mobile' },
      { width: 1440, height: 900, name: 'desktop' }
    ]) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      expect(await results.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
      expect(await search.evaluate((element) => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
      const { textLeft, iconRight, iconWidth, iconHeight } = await search.evaluate((element) => {
        const icon = element.parentElement?.querySelector('svg');
        if (!icon) throw new Error('Missing search icon');

        const inputBounds = element.getBoundingClientRect();
        const iconBounds = icon.getBoundingClientRect();
        const { borderLeftWidth, paddingLeft } = getComputedStyle(element);
        const textLeft = inputBounds.left + parseFloat(borderLeftWidth) + parseFloat(paddingLeft);
        return { textLeft, iconRight: iconBounds.right, iconWidth: iconBounds.width, iconHeight: iconBounds.height };
      });
      expect(iconWidth).toBeGreaterThan(0);
      expect(iconHeight).toBeGreaterThan(0);
      expect(textLeft - iconRight).toBeGreaterThanOrEqual(4);
      await search.evaluate((element) => element.scrollIntoView({ block: 'center' }));
      if (process.env.MP_UX_SCREENSHOTS === '1') {
        await page.screenshot({ path: testInfo.outputPath(`course-content-search-${viewport.name}.png`) });
      }
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await search.fill('noi bo');
    await expect(results.getByRole('status')).toHaveText('Không tìm thấy bài học hoặc bài tập phù hợp');
    await expect(results.getByRole('link')).toHaveCount(0);
    await search.fill('Nội dung bài học kiểm thử');
    await expect(results.getByRole('status')).toHaveText('Không tìm thấy bài học hoặc bài tập phù hợp');
    await clear.click();
    await expect(search).toHaveValue('');
    await expect(search).toBeFocused();
    await expect(results).toHaveCount(0);
    await expect(outline.getByText(otherTitle, { exact: true })).toBeVisible();
    await expect(outline.getByRole('link', { name: lockedTitle, exact: true })).toHaveAttribute('href', contentsPath);

    await search.fill('doi thoai');
    const lessonLink = results.getByRole('link', { name: lessonTitle, exact: true });
    await expect(lessonLink).toHaveAttribute('href', lessonPath);
    await lessonLink.click();
    await expect(page).toHaveURL(new URL(lessonPath, BASE_URL).href);
    await page.goBack();
    await expect(search).toHaveValue('');
    await expect(outline.getByText(otherTitle, { exact: true })).toBeVisible();
    await search.fill('bai tap doi thoai');
    const exerciseLink = results.getByRole('link', { name: exerciseTitle, exact: true });
    await expect(exerciseLink).toHaveAttribute('href', exercisePath);
    await exerciseLink.click();
    await expect(page).toHaveURL(new URL(exercisePath, BASE_URL).href);
    await expect(page.getByTestId('exercise-start')).toBeVisible();
  } finally {
    await learnerApi.dispose();
    await admin.api.dispose();
  }
});
