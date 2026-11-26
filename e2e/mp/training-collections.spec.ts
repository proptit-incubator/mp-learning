import { randomUUID } from 'node:crypto';
import { expect, request, test, type APIRequestContext, type Page } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, signInAdmin, type AdminSession } from '../helpers/mp';

const collectionsPath = '/organization/training-collections';

async function activateEmployee(admin: AdminSession, api: APIRequestContext, code: string, roles: 'LND'[] = []) {
  const employee = await createEmployee(admin, {
    code,
    name: `Nhân viên kiểm thử ${code}`,
    email: `${code.toLowerCase()}@e2e.test`,
    roles
  });
  const password = `${randomUUID()}Aa1!`;
  await apiCall(admin, 'post', '/employees/activation', { token: employee.token, password });
  expect((await api.post('/api/auth/sign-in/email', { data: { email: code, password } })).ok()).toBe(true);
  return { api, organizationId: admin.organizationId };
}

function trackCollectionRequests(page: Page) {
  const paths: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname.replace(/^\/proxy(?=\/)/, '');
    if (path === collectionsPath || path.startsWith(`${collectionsPath}/`)) {
      paths.push(`${request.method()} ${path}`);
    }
  });
  return paths;
}

test('L&D can revise and publish training collections through the API with learner access restrictions', async () => {
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const authorApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
  const learnerApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });

  try {
    const lnd = await activateEmployee(admin, authorApi, `COL-LND-${suffix}`, ['LND']);
    const employee = await activateEmployee(admin, learnerApi, `COL-EMP-${suffix}`);
    const headers = { 'cio-org-id': admin.organizationId };
    expect((await apiCall(lnd, 'get', '/employees/access')).data).toMatchObject({ canManageCourses: true });
    expect((await apiCall(employee, 'get', '/employees/access')).data).toMatchObject({ canManageCourses: false });

    const firstTitle = `Kỹ năng giao tiếp ${suffix}`;
    const secondTitle = `Kỹ năng hỗ trợ ${suffix}`;
    const firstCourseId = await createCourse(lnd, firstTitle);
    const secondCourseId = await createCourse(lnd, secondTitle);
    for (const courseId of [firstCourseId, secondCourseId]) {
      await apiCall(lnd, 'put', `/course/${courseId}`, { metadata: { allowSelfEnrollment: true } });
    }

    const pickerPath = `${collectionsPath}/courses?search=${suffix}`;
    expect((await apiCall(lnd, 'get', pickerPath)).data).toMatchObject({
      courses: expect.arrayContaining([
        { id: firstCourseId, title: firstTitle },
        { id: secondCourseId, title: secondTitle }
      ])
    });
    const draft = {
      title: `Bộ sưu tập nháp ${suffix}`,
      description: `Các khóa học tự chọn ${suffix}`,
      courseIds: [firstCourseId, secondCourseId]
    };
    const { data: created } = await apiCall<{ data: { id: string } }>(lnd, 'post', `${collectionsPath}/author`, draft);
    const collectionId = created.id;
    const authorPath = `${collectionsPath}/author/${collectionId}`;
    const listAuthor = () => apiCall(lnd, 'get', `${collectionsPath}/author`);
    const listLearner = () => apiCall(employee, 'get', collectionsPath);
    expect((await listAuthor()).data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: collectionId,
          title: draft.title,
          published: false,
          revision: 1,
          courses: [
            { id: firstCourseId, title: firstTitle, eligible: true },
            { id: secondCourseId, title: secondTitle, eligible: true }
          ]
        })
      ])
    );
    expect((await listLearner()).data).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: collectionId })])
    );

    for (const path of [`${collectionsPath}/author`, pickerPath]) {
      expect((await learnerApi.get(`/proxy${path}`, { headers })).status()).toBe(403);
    }
    expect((await learnerApi.post(`/proxy${collectionsPath}/author`, { headers, data: draft })).status()).toBe(403);
    expect(
      (
        await learnerApi.put(`/proxy${authorPath}`, {
          headers,
          data: { action: 'publish', revision: 1, collection: draft }
        })
      ).status()
    ).toBe(403);

    const collection = {
      ...draft,
      title: `Bộ sưu tập kỹ năng ${suffix}`,
      courseIds: [secondCourseId, firstCourseId]
    };
    await apiCall(lnd, 'put', authorPath, { action: 'save', revision: 1, collection });
    const conflict = await authorApi.put(`/proxy${authorPath}`, {
      headers,
      data: { action: 'publish', revision: 1, collection: draft }
    });
    expect(conflict.status()).toBe(409);
    expect((await listAuthor()).data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: collectionId,
          title: collection.title,
          published: false,
          revision: 2,
          courses: [
            { id: secondCourseId, title: secondTitle, eligible: true },
            { id: firstCourseId, title: firstTitle, eligible: true }
          ]
        })
      ])
    );
    await apiCall(lnd, 'put', authorPath, { action: 'publish', revision: 2, collection });
    expect((await listLearner()).data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: collectionId,
          title: collection.title,
          description: collection.description,
          courses: [
            { id: secondCourseId, title: secondTitle },
            { id: firstCourseId, title: firstTitle }
          ]
        })
      ])
    );
    for (const courseId of [firstCourseId, secondCourseId]) {
      expect((await apiCall(employee, 'get', `/organization/courses/library/${courseId}`)).data).toMatchObject({
        isEnrolled: false,
        canSelfEnroll: true
      });
    }

    await apiCall(lnd, 'put', authorPath, { action: 'unpublish', revision: 3 });
    expect((await listLearner()).data).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: collectionId })])
    );

    await apiCall(lnd, 'put', authorPath, { action: 'publish', revision: 4, collection });
    await apiCall(lnd, 'put', `/course/${secondCourseId}`, { isPublished: false });
    expect((await listLearner()).data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: collectionId, courses: [{ id: firstCourseId, title: firstTitle }] })
      ])
    );
    await apiCall(lnd, 'put', `/course/${firstCourseId}`, { isPublished: false });
    expect((await listLearner()).data).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: collectionId })])
    );
  } finally {
    await authorApi.dispose();
    await learnerApi.dispose();
    await admin.api.dispose();
  }
});

test('Library and staff courses hide collections without requests and retain bookmarks', async ({ browser, page }) => {
  test.setTimeout(120_000);
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const authorApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
  const learnerApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });

  try {
    const lnd = await activateEmployee(admin, authorApi, `COL-UI-LND-${suffix}`, ['LND']);
    const employee = await activateEmployee(admin, learnerApi, `COL-UI-EMP-${suffix}`);
    const courseTitle = `Khóa học thư viện ${suffix}`;
    const courseId = await createCourse(lnd, courseTitle);
    await apiCall(lnd, 'put', `/course/${courseId}`, { metadata: { allowSelfEnrollment: true } });
    const collection = {
      title: `Bộ sưu tập kiểm thử ${suffix}`,
      description: '',
      courseIds: [courseId]
    };
    const { data: created } = await apiCall<{ data: { id: string } }>(lnd, 'post', `${collectionsPath}/author`, collection);
    await apiCall(lnd, 'put', `${collectionsPath}/author/${created.id}`, {
      action: 'publish',
      revision: 1,
      collection
    });
    await apiCall(employee, 'put', `${collectionsPath}/${created.id}/saved`, { saved: true });
    expect((await apiCall(employee, 'get', collectionsPath)).data).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: created.id, saved: true })])
    );

    await page.context().addCookies((await authorApi.storageState()).cookies);
    await page.addInitScript(() => localStorage.setItem('courseView', 'grid'));
    const staffRequests = trackCollectionRequests(page);
    await page.goto('/courses');
    const staffCourse = page.getByTestId('course-card').filter({ hasText: courseTitle });
    await expect(staffCourse).toBeVisible();
    await expect(page.getByTestId('quick-reference-review-queue-link')).toBeVisible();
    await page.getByRole('textbox').fill(courseTitle);
    await expect(page).toHaveURL((url) => url.searchParams.get('search') === courseTitle);
    await expect(staffCourse).toBeVisible();
    await expect(page.getByTestId('collection-author')).toHaveCount(0);
    await expect(page.getByTestId('learner-collections')).toHaveCount(0);
    await expect(page.getByText(collection.title, { exact: true })).toHaveCount(0);

    const learnerContext = await browser.newContext({
      baseURL: BASE_URL,
      storageState: await learnerApi.storageState(),
      viewport: { width: 390, height: 844 }
    });
    try {
      const learnerPage = await learnerContext.newPage();
      const learnerRequests = trackCollectionRequests(learnerPage);
      await learnerPage.goto('/lms/explore');
      const learnerCourse = learnerPage.getByTestId('library-course-card').filter({ hasText: courseTitle });
      const save = learnerCourse.getByTestId('library-save-course');
      await expect(learnerCourse).toBeVisible();
      await expect(learnerCourse.getByRole('link')).toHaveAttribute('href', `/lms/explore/${courseId}`);
      await expect(learnerPage.getByTestId('library-filter-all')).toHaveAttribute('aria-pressed', 'true');
      await expect(save).toHaveAttribute('aria-pressed', 'false');
      await expect(learnerPage.getByTestId('learner-collections')).toHaveCount(0);
      await expect(learnerPage.getByTestId('collection-author')).toHaveCount(0);
      await expect(learnerPage.getByText(collection.title, { exact: true })).toHaveCount(0);

      await save.click();
      await expect(save).toHaveAttribute('aria-pressed', 'true');
      await learnerPage.getByTestId('library-filter-saved').click();
      await expect(learnerPage).toHaveURL((url) => url.searchParams.get('saved') === '1');
      await learnerPage.reload();
      await expect(learnerCourse).toBeVisible();
      await expect(save).toHaveAttribute('aria-pressed', 'true');
      await save.click();
      await expect(learnerCourse).toHaveCount(0);
      await learnerPage.getByTestId('library-filter-all').click();
      await expect(learnerPage).toHaveURL((url) => !url.searchParams.has('saved'));
      await expect(learnerCourse).toBeVisible();
      await expect(save).toHaveAttribute('aria-pressed', 'false');
      await expect(learnerPage.getByTestId('learner-collections')).toHaveCount(0);
      expect(learnerRequests).toEqual([]);
      expect(staffRequests).toEqual([]);
      expect((await apiCall(employee, 'get', collectionsPath)).data).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: created.id, saved: true })])
      );
      expect((await apiCall(employee, 'get', `/organization/courses/library/${courseId}`)).data).toMatchObject({
        saved: false,
        isEnrolled: false,
        canSelfEnroll: true
      });
    } finally {
      await learnerContext.close();
    }
  } finally {
    await authorApi.dispose();
    await learnerApi.dispose();
    await admin.api.dispose();
  }
});
