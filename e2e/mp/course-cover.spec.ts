import { randomUUID } from 'node:crypto';
import { expect, request, test, type Locator } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, signInAdmin } from '../helpers/mp';

async function fallbackSignature(cover: Locator) {
  await expect(cover.locator('svg')).toHaveAttribute('viewBox', '0 0 160 90');
  await expect(cover.locator('svg circle')).toHaveCount(3);
  await expect(cover.locator('svg path')).toHaveCount(3);
  await expect(cover.getByText('KH', { exact: true })).toBeVisible();
  await expect(cover.locator('img')).toHaveCount(0);

  return cover.evaluate((element) => ({
    background: getComputedStyle(element.querySelector('div')!).backgroundColor,
    ink: getComputedStyle(element.querySelector('span')!).color,
    artwork: Array.from(element.querySelectorAll('svg > circle, svg > path'), (shape) => shape.outerHTML)
  }));
}

async function expectBanner(cover: Locator, bannerImage: string) {
  const image = cover.locator('img');
  await expect(image).toHaveAttribute('src', bannerImage);
  await expect(image).toHaveAttribute('alt', '');
  await expect(image).toHaveCSS('object-fit', 'cover');
  await expect(cover.locator('svg')).toHaveCount(0);
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
}

test('Staff courses and learner library share default covers and preserve custom banners', async ({
  browser,
  page
}) => {
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const courseTitle = `Khóa học kiểm thử ${suffix}`;
  const bannerTitle = `Khóa học có ảnh ${suffix}`;
  const bannerImage = '/images/learn-online.jpg';
  const admin = await signInAdmin();
  const learnerApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });

  try {
    const code = `COVER-${suffix}`;
    const employee = await createEmployee(admin, {
      code,
      name: `Nhân viên kiểm thử ${suffix}`,
      email: `${code.toLowerCase()}@e2e.test`
    });
    const password = `${randomUUID()}Aa1!`;
    await apiCall(admin, 'post', '/employees/activation', { token: employee.token, password });
    expect((await learnerApi.post('/api/auth/sign-in/email', { data: { email: code, password } })).ok()).toBe(true);

    const courseId = await createCourse(admin, courseTitle);
    const bannerCourseId = await createCourse(admin, bannerTitle);
    await apiCall(admin, 'put', `/course/${courseId}`, { metadata: { allowSelfEnrollment: true } });
    await apiCall(admin, 'put', `/course/${bannerCourseId}`, {
      bannerImage,
      metadata: { allowSelfEnrollment: true }
    });

    await page.context().addCookies((await admin.api.storageState()).cookies);
    await page.addInitScript(() => localStorage.setItem('courseView', 'grid'));
    await page.goto(`/courses?search=${suffix}`);
    const staffCards = page.getByTestId('course-card');
    const staffCover = staffCards
      .filter({ has: page.getByRole('heading', { name: courseTitle, exact: true }) })
      .getByTestId('course-cover');
    const staffSignature = await fallbackSignature(staffCover);
    await expectBanner(
      staffCards
        .filter({ has: page.getByRole('heading', { name: bannerTitle, exact: true }) })
        .getByTestId('course-cover'),
      bannerImage
    );

    const learnerContext = await browser.newContext({
      baseURL: BASE_URL,
      storageState: await learnerApi.storageState()
    });
    try {
      const learnerPage = await learnerContext.newPage();
      await learnerPage.goto(`/lms/explore?search=${suffix}`);
      const learnerCards = learnerPage.getByTestId('library-course-card');
      const learnerCover = learnerCards
        .filter({ has: learnerPage.getByRole('heading', { name: courseTitle, exact: true }) })
        .getByTestId('course-cover');
      expect(await fallbackSignature(learnerCover)).toEqual(staffSignature);
      await expectBanner(
        learnerCards
          .filter({ has: learnerPage.getByRole('heading', { name: bannerTitle, exact: true }) })
          .getByTestId('course-cover'),
        bannerImage
      );
    } finally {
      await learnerContext.close();
    }
  } finally {
    await learnerApi.dispose();
    await admin.api.dispose();
  }
});
