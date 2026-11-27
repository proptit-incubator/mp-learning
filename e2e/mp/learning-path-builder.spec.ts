import { randomUUID } from 'node:crypto';
import { expect, test, type Locator } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, signInAdmin } from '../helpers/mp';

async function expectNoHorizontalOverflow(locator: Locator) {
  expect(await locator.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
}

test('L&D builds a learning path and chooses when to proceed to assignment on mobile and desktop', async ({
  page
}, testInfo) => {
  test.setTimeout(180_000);
  const admin = await signInAdmin();
  const suffix = randomUUID().slice(0, 8);
  const firstTitle = `Bảo mật ${suffix}`;
  const secondTitle = `Chăm sóc ${suffix}`;
  let previousLocale: string | null = null;

  try {
    const { profile } = await apiCall<{ profile: { locale: string | null } }>(admin, 'get', '/account/profile');
    previousLocale = profile.locale;
    await apiCall(admin, 'put', '/account/profile', { locale: 'vi' });
    const firstId = await createCourse(admin, firstTitle);
    const secondId = await createCourse(admin, secondTitle);
    const { cookies } = await admin.api.storageState();
    await page.context().addCookies(cookies);
    await page.context().addCookies([{ name: 'classroomio_locale', value: 'vi', url: BASE_URL }]);
    await page.addInitScript(() => localStorage.setItem('classroomio_locale', 'vi'));
    const createPayloads: unknown[] = [];
    let assignmentRequests = 0;
    let previousPathId = '';
    page.on('request', (request) => {
      const pathname = new URL(request.url()).pathname;
      if (request.method() !== 'POST') return;

      if (pathname.endsWith('/proxy/learning-paths')) createPayloads.push(request.postDataJSON());
      if (/\/proxy\/learning-paths\/[^/]+\/assign$/.test(pathname)) assignmentRequests++;
    });

    for (const viewport of [
      { name: 'mobile', width: 390, height: 844 },
      { name: 'desktop', width: 1440, height: 900 }
    ]) {
      await test.step(viewport.name, async () => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto('/lms/employees');
        await page.getByTestId('employee-tab-learning-paths').click();
        const builder = page.locator('#path-create');
        const search = builder.getByTestId('learning-path-course-search');
        const title = builder.getByTestId('learning-path-title');
        const save = builder.getByTestId('learning-path-create');
        const status = builder.getByTestId('learning-path-create-status');
        const assignmentPath = page.getByTestId('learning-path-assignment-path');
        const pathTitle = `Lộ trình hội nhập ${suffix} ${viewport.name}`;
        const initialCreateCount = createPayloads.length;

        await expect(builder.getByRole('heading', { name: 'Tạo lộ trình học', exact: true })).toBeVisible();
        await expect(builder.getByRole('heading', { name: 'Tìm khóa học', exact: true })).toBeVisible();
        await expect(builder.getByRole('heading', { name: 'Thứ tự khóa học', exact: true })).toBeVisible();
        await expect(status).toHaveText('Nhập tên lộ trình học.');
        if (previousPathId) await assignmentPath.selectOption(previousPathId);
        const assignmentDueDate = page.getByTestId('learning-path-assignment-due-date');
        const draftDueDate = '2027-01-15T09:00';
        await assignmentDueDate.fill(draftDueDate);
        await expect(save).toBeDisabled();
        await title.fill(pathTitle);
        await expect(status).toHaveText('Thêm ít nhất một khóa học vào lộ trình.');

        await search.fill(suffix);
        await search.press('Enter');
        const firstOption = builder.getByTestId('learning-path-course-option').filter({ hasText: firstTitle });
        const secondOption = builder.getByTestId('learning-path-course-option').filter({ hasText: secondTitle });
        await expect(firstOption).toBeVisible();
        await expect(secondOption).toBeVisible();
        await firstOption.getByRole('button').click();
        await expect(firstOption.getByRole('button')).toHaveAttribute('aria-disabled', 'true');
        await secondOption.getByRole('button').click();

        const curriculum = builder.getByTestId('learning-path-builder-curriculum');
        const courses = curriculum.getByTestId('learning-path-builder-course');
        await expect(courses).toHaveCount(2);
        await expect(courses.first()).toContainText(firstTitle);
        for (const row of await courses.all()) {
          const controls = row.getByRole('button');
          await expect(controls).toHaveCount(4);
          for (const control of await controls.all()) {
            const box = await control.boundingBox();
            expect(box!.width).toBeGreaterThanOrEqual(44);
            expect(box!.height).toBeGreaterThanOrEqual(44);
          }
        }
        const firstAction = page.getByTestId('learning-path-course-first');
        const lastAction = page.getByTestId('learning-path-course-last');
        const removeAction = page.getByTestId('learning-path-course-remove');
        await expect(firstAction).toBeHidden();
        await expect(lastAction).toBeHidden();
        await expect(removeAction).toBeHidden();
        await expect(courses.first().getByTestId('learning-path-course-up')).toBeDisabled();
        await expect(courses.last().getByTestId('learning-path-course-down')).toBeDisabled();
        await expect(courses.first().getByTestId('learning-path-course-down')).toBeEnabled();
        await expect(courses.last().getByTestId('learning-path-course-up')).toBeEnabled();

        const firstActions = courses.filter({ hasText: firstTitle }).getByTestId('learning-path-course-actions');
        await expect(firstActions).toHaveAccessibleName(`Thao tác khác với ${firstTitle}`);
        await firstActions.focus();
        await firstActions.press('Enter');
        await expect(firstAction).toBeDisabled();
        await expect(lastAction).toBeEnabled();
        await expect(removeAction).toBeEnabled();
        await expect(lastAction).toHaveAccessibleName(`Chuyển ${firstTitle} xuống cuối`);
        await testInfo.attach(`${viewport.name}-course-actions`, {
          body: await page.screenshot(),
          contentType: 'image/png'
        });
        await page.keyboard.press('Escape');
        await expect(firstActions).toBeFocused();
        await firstActions.click();
        await lastAction.click();
        await expect(courses.last()).toContainText(firstTitle);
        await expect(courses.last().getByTestId('learning-path-course-actions')).toBeFocused();

        await firstActions.click();
        await expect(firstAction).toBeEnabled();
        await expect(lastAction).toBeDisabled();
        await expect(firstAction).toHaveAccessibleName(`Chuyển ${firstTitle} lên đầu`);
        await firstAction.press('Enter');
        await expect(courses.first()).toContainText(firstTitle);
        await expect(courses.first().getByTestId('learning-path-course-actions')).toBeFocused();

        const moveUp = courses.last().getByTestId('learning-path-course-up');
        await expect(moveUp).toHaveAccessibleName(`Chuyển ${secondTitle} lên`);
        await moveUp.focus();
        await moveUp.press('Enter');
        await expect(courses.first()).toContainText(secondTitle);
        await expect(courses.last()).toContainText(firstTitle);
        await expect(courses.first().getByTestId('learning-path-course-down')).toBeFocused();

        await courses.first().getByTestId('learning-path-course-actions').click();
        await expect(removeAction).toHaveAccessibleName(`Bỏ ${secondTitle}`);
        await removeAction.click();
        await expect(courses).toHaveCount(1);
        await expect(courses.first()).toContainText(firstTitle);
        await expect(courses.first().getByTestId('learning-path-course-required')).toBeFocused();
        await firstActions.click();
        await expect(firstAction).toBeDisabled();
        await expect(lastAction).toBeDisabled();
        await removeAction.click();
        await expect(courses).toHaveCount(0);
        await expect(search).toBeFocused();
        await secondOption.getByRole('button').click();
        await firstOption.getByRole('button').click();
        await expect(courses).toHaveCount(2);
        await expect(courses.first()).toContainText(secondTitle);
        await expect(courses.last()).toContainText(firstTitle);

        await courses.last().getByTestId('learning-path-course-required').click();
        await expect(courses.last().getByTestId('learning-path-course-required')).toHaveAttribute(
          'aria-pressed',
          'false'
        );
        await expect(builder.getByTestId('learning-path-builder-counts')).toContainText('1 khóa bắt buộc');
        await expect(builder.getByTestId('learning-path-builder-counts')).toContainText('1 khóa tự chọn');
        await courses.first().getByTestId('learning-path-course-required').click();
        await expect(save).toBeDisabled();
        await expect(status).toHaveText('Chọn ít nhất một khóa học bắt buộc.');
        await courses.first().getByTestId('learning-path-course-required').click();
        await builder.getByRole('radio', { name: 'Học linh hoạt' }).click();
        await expect(save).toBeEnabled();

        await search.fill(firstTitle);
        await search.press('Enter');
        await expect(firstOption).toBeVisible();
        await expect(secondOption).toHaveCount(0);
        await expect(builder.getByText('Tìm thấy 1 khóa học', { exact: true })).toBeVisible();
        expect(createPayloads).toHaveLength(initialCreateCount);
        await expect(courses).toHaveCount(2);
        await expectNoHorizontalOverflow(builder);
        await expectNoHorizontalOverflow(page.locator('html'));
        const discovery = await builder.locator('section[aria-labelledby="path-discovery-heading"]').boundingBox();
        const ordered = await builder.locator('section[aria-labelledby="path-curriculum"]').boundingBox();
        expect(discovery).not.toBeNull();
        expect(ordered).not.toBeNull();
        const jump = builder.getByTestId('learning-path-view-selection');
        if (viewport.name === 'desktop') {
          expect(ordered!.x).toBeGreaterThan(discovery!.x + discovery!.width - 1);
          await expect(jump).toBeHidden();
        } else {
          expect(ordered!.y).toBeGreaterThan(discovery!.y + discovery!.height - 1);
          await expect(jump).toBeVisible();
        }
        await testInfo.attach(`${viewport.name}-builder`, {
          body: await builder.screenshot(),
          contentType: 'image/png'
        });

        await expect(assignmentPath).toHaveValue(previousPathId);
        await save.click();
        const success = builder.getByTestId('learning-path-create-success');
        await expect(success).toBeVisible();
        await expect(success).toContainText(pathTitle);
        await expect(success.getByRole('heading')).toBeFocused();
        expect(createPayloads).toHaveLength(initialCreateCount + 1);
        const expectedCourses = [
          { courseId: secondId, required: true },
          { courseId: firstId, required: false }
        ];
        expect(createPayloads.at(-1)).toMatchObject({
          title: pathTitle,
          sequential: false,
          courses: expectedCourses
        });
        expect(assignmentRequests).toBe(0);
        await expect(assignmentPath).toHaveValue(previousPathId);
        await expect(assignmentDueDate).toHaveValue(draftDueDate);
        const paths = await apiCall<{
          data: { id: string; title: string; sequential: boolean; courses: typeof expectedCourses }[];
        }>(admin, 'get', '/learning-paths');
        const saved = paths.data.find((path) => path.title === pathTitle);
        expect(saved).toBeDefined();
        expect(saved!.sequential).toBe(false);
        expect(saved!.courses.map(({ courseId, required }) => ({ courseId, required }))).toEqual(expectedCourses);
        const report = await apiCall<{ data: { rows: unknown[] } }>(
          admin,
          'get',
          `/learning-paths/${saved!.id}/progress`
        );
        expect(report.data.rows).toHaveLength(0);
        await testInfo.attach(`${viewport.name}-created`, {
          body: await builder.screenshot(),
          contentType: 'image/png'
        });

        await builder.getByTestId('learning-path-continue-to-assignment').click();
        await expect(assignmentPath).toHaveValue(saved!.id);
        await expect(assignmentPath).toBeFocused();
        await expect(assignmentPath).toBeInViewport({ ratio: 1 });
        await expect
          .poll(() =>
            assignmentPath.evaluate((element) => {
              const rect = element.getBoundingClientRect();
              const viewport = window.visualViewport;
              const top = viewport?.offsetTop ?? 0;
              const bottom = top + (viewport?.height ?? window.innerHeight);
              const visibleControl = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
              return rect.top >= top + 80 && rect.bottom <= bottom - 80 && visibleControl === element;
            })
          )
          .toBe(true);
        await expect(assignmentDueDate).toHaveValue(draftDueDate);
        await expect(page.getByTestId('learning-path-assign')).toBeDisabled();
        expect(assignmentRequests).toBe(0);
        await expectNoHorizontalOverflow(page.locator('html'));
        await testInfo.attach(`${viewport.name}-assignment`, {
          body: await page.screenshot(),
          contentType: 'image/png'
        });
        previousPathId = saved!.id;
      });
    }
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
