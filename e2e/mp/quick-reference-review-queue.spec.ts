import { randomUUID } from 'node:crypto';
import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, database, signInAdmin } from '../helpers/mp';

type ReviewRow = {
  courseId: string;
  courseTitle: string;
  title: string;
  reviewDueDate: string | null;
  status: 'overdue' | 'today' | 'soon' | 'later' | 'unscheduled';
};

type Queue = { items: ReviewRow[]; hasMore: boolean };

function vietnamDate(offset: number) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' }).format(new Date());
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

test('L&D reviews published quick-reference deadlines from Courses in Vietnam time', async ({ page, browser }, testInfo) => {
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const createSession = () => request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
  const lndApi = await createSession();
  const learnerApi = await createSession();
  const hrApi = await createSession();
  const anonymousApi = await createSession();
  const headers = { 'cio-org-id': admin.organizationId };
  const queuePath = '/organization/quick-reference/review-queue';
  const queueUrl = '/courses/quick-reference-review';
  const date = Object.fromEntries([-1, 0, 1, 30, 31].map((offset) => [offset, vietnamDate(offset)]));
  const card = { title: `Xác minh khách hàng ${suffix}`, steps: ['Xác minh danh tính trước khi hỗ trợ.'] };
  const draft = { title: `Bản nháp riêng ${suffix}`, steps: ['Nội dung riêng của bản nháp.'] };
  const courseTitle = `CSKH kiểm tra thông tin ${suffix}`;

  async function activate(api: APIRequestContext, role: 'LND' | 'HR' | 'EMP') {
    const code = `QR-QUEUE-${role}-${suffix}`;
    const employee = await createEmployee(admin, {
      code,
      name: `Nhân viên kiểm thử ${code}`,
      email: `${code.toLowerCase()}@e2e.test`,
      roles: role === 'EMP' ? [] : [role]
    });
    const password = `${randomUUID()}Aa1!`;
    await apiCall(admin, 'post', '/employees/activation', { token: employee.token, password });
    expect((await api.post('/api/auth/sign-in/email', { data: { email: code, password } })).ok()).toBe(true);
    return employee;
  }

  async function readQueue(filter?: string, pageNumber = 1): Promise<Queue> {
    const params = { page: String(pageNumber), ...(filter ? { filter } : {}) };
    const response = await lndApi.get(`/proxy${queuePath}`, { headers, params });
    expect(response.ok()).toBe(true);
    expect(response.headers()['cache-control']).toContain('private, no-store');
    return (await response.json()).data;
  }

  async function allRows(filter: string) {
    const items: ReviewRow[] = [];
    for (let pageNumber = 1; ; pageNumber++) {
      const result = await readQueue(filter, pageNumber);
      expect(result.items.length).toBeLessThanOrEqual(20);
      items.push(...result.items);
      if (!result.hasMore) return items;
    }
  }

  try {
    await activate(lndApi, 'LND');
    const learner = await activate(learnerApi, 'EMP');
    await activate(hrApi, 'HR');
    const lnd = { api: lndApi, organizationId: admin.organizationId };
    const employee = { api: learnerApi, organizationId: admin.organizationId };
    const courseId = await createCourse(lnd, courseTitle);
    const authorPath = `/course/${courseId}/quick-reference/author`;
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [courseId],
      employeeIds: [learner.employeeId],
      message: '',
      sendEmail: false
    });
    await apiCall(lnd, 'put', authorPath, { action: 'publish', card, reviewDueDate: date[-1] });
    await apiCall(lnd, 'put', authorPath, { action: 'save', card: draft, reviewDueDate: date[31] });
    const originalAuthor = await apiCall(lnd, 'get', authorPath);

    const sql = database();
    let foreignOrgId: string;
    const mainRow: ReviewRow = {
      courseId,
      courseTitle,
      title: card.title,
      reviewDueDate: date[-1],
      status: 'overdue'
    };
    const expectedWork = [mainRow];
    const excludedIds: string[] = [];
    let unscheduled: ReviewRow;
    let later: ReviewRow;
    try {
      const [foreignOrg] = await sql<{ id: string }[]>`
        insert into organization (name) values (${`Ngoài phạm vi ${suffix}`}) returning id
      `;
      foreignOrgId = foreignOrg.id;

      async function seedCard(
        name: string,
        due: string | null,
        options: {
          organizationId?: string;
          publishedCourse?: boolean;
          publishedCard?: boolean;
          status?: string;
          template?: boolean;
          publicForAll?: boolean;
          sharedGroup?: boolean;
          courseTitle?: string;
        } = {}
      ) {
        const title = `${name} ${suffix}`;
        const seedCourseTitle = options.courseTitle ?? `Telesales ${title}`;
        const [group] = await sql<{ id: string }[]>`
          insert into "group" (name, organization_id)
          values (${seedCourseTitle}, ${options.organizationId ?? admin.organizationId}) returning id
        `;
        const [course] = await sql<{ id: string }[]>`
          insert into course (title, description, group_id, is_published, status, is_template, public_for_all)
          values (${seedCourseTitle}, 'Khóa kiểm thử', ${group.id}, ${options.publishedCourse ?? true},
            ${options.status ?? 'ACTIVE'}, ${options.template ?? false}, ${options.publicForAll ?? false})
          returning id
        `;
        if (options.sharedGroup) {
          await sql`insert into course (title, description, group_id) values ('Khóa trùng nhóm', 'Kiểm thử', ${group.id})`;
        }
        const published = { title, steps: ['Ghi nhận yêu cầu của khách hàng.'] };
        await sql`insert into course_quick_reference (course_id, draft, published, review_due_date)
          values (${course.id}, ${sql.json(draft)}, ${options.publishedCard === false ? null : sql.json(published)}, ${due})`;
        return { courseId: course.id, courseTitle: seedCourseTitle, title, reviewDueDate: due };
      }

      const todayTitle = `Telesales hôm nay ${suffix}`;
      const todayRows = await Promise.all([
        seedCard('Kiểm tra hôm nay A', date[0], { courseTitle: todayTitle }),
        seedCard('Kiểm tra hôm nay B', date[0], { courseTitle: todayTitle })
      ]);
      expectedWork.push(
        ...todayRows.sort((left, right) => left.courseId.localeCompare(right.courseId)).map((row) => ({ ...row, status: 'today' as const })),
        { ...(await seedCard('Hạn ngày mai', date[1])), status: 'soon' },
        { ...(await seedCard('Hạn ngày thứ 30', date[30])), status: 'soon' }
      );
      later = { ...(await seedCard('Hạn ngày thứ 31', date[31])), status: 'later' };
      unscheduled = { ...(await seedCard('Chưa có lịch', null)), status: 'unscheduled' };
      for (let index = 0; index < 20; index++) {
        await seedCard(`Z Lịch xa ${String(index).padStart(2, '0')}`, date[31], { courseTitle: `Z Telesales ${index} ${suffix}` });
      }
      const exclusions = await Promise.all([
        seedCard('Đã lưu trữ', date[-1], { status: 'ARCHIVED' }),
        seedCard('Khóa chưa xuất bản', date[-1], { publishedCourse: false }),
        seedCard('Thẻ bản nháp', date[-1], { publishedCard: false }),
        seedCard('Khóa mẫu', date[-1], { template: true }),
        seedCard('Khóa công khai', date[-1], { publicForAll: true }),
        seedCard('Khóa trùng nhóm', date[-1], { sharedGroup: true }),
        seedCard('Ngoài tổ chức', date[-1], { organizationId: foreignOrgId })
      ]);
      excludedIds.push(...exclusions.map((row) => row.courseId));
    } finally {
      await sql.end();
    }

    const onlyFixture = (rows: ReviewRow[]) => rows.filter((row) => row.title.endsWith(suffix));
    expect(onlyFixture((await readQueue()).items)).toEqual(expectedWork);
    expect(onlyFixture(await allRows('overdue'))).toEqual([mainRow]);
    expect(onlyFixture(await allRows('unscheduled'))).toEqual([unscheduled]);
    const firstPage = await readQueue('all');
    expect(firstPage.items).toHaveLength(20);
    expect(firstPage.hasMore).toBe(true);
    expect(firstPage.items.map((row) => row.courseId)).not.toContain(unscheduled.courseId);
    const all = await allRows('all');
    expect(new Set(all.map((row) => row.courseId)).size).toBe(all.length);
    expect(onlyFixture(all).slice(0, expectedWork.length)).toEqual(expectedWork);
    expect(all).toContainEqual(later);
    expect(all).toContainEqual(unscheduled);
    expect(onlyFixture(all).at(-1)).toEqual(unscheduled);
    expect(all.map((row) => row.courseId)).not.toEqual(expect.arrayContaining(excludedIds));
    for (const excludedId of excludedIds) expect(all.map((row) => row.courseId)).not.toContain(excludedId);
    for (const row of all) expect(Object.keys(row).sort()).toEqual(Object.keys(mainRow).sort());
    expect(JSON.stringify(all)).not.toContain(draft.title);
    expect(JSON.stringify(all)).not.toContain(card.steps[0]);
    expect((await anonymousApi.get(`/proxy${queuePath}`, { headers })).status()).toBe(401);
    expect((await learnerApi.get(`/proxy${queuePath}`, { headers })).status()).toBe(403);
    expect((await hrApi.get(`/proxy${queuePath}`, { headers })).status()).toBe(403);
    const foreignOrgResponse = await lndApi.get(`/proxy${queuePath}`, { headers: { 'cio-org-id': foreignOrgId } });
    expect(foreignOrgResponse.status()).toBe(404);
    expect((await foreignOrgResponse.json()).code).toBe('ORGANIZATION_NOT_FOUND');

    await page.context().addCookies([
      ...(await lndApi.storageState()).cookies,
      { name: 'classroomio_locale', value: 'vi', url: BASE_URL }
    ]);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/courses');
    await page.getByTestId('quick-reference-review-queue-link').click();
    await expect(page).toHaveURL(new URL(queueUrl, BASE_URL).toString());
    await expect(page.getByRole('heading', { name: 'Rà soát tra cứu nhanh' })).toBeVisible();
    const rows = page.getByTestId('quick-reference-review-row');
    const row = rows.filter({ hasText: card.title });
    await expect(row.getByTestId('quick-reference-review-status')).toHaveText('Quá hạn');
    await expect(row.locator('time')).toHaveAttribute('datetime', date[-1]);
    await expect(row.getByRole('link', { name: 'Mở để rà soát' })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    await testInfo.attach('quick-reference-review-queue-vi-390x844', { body: await page.screenshot(), contentType: 'image/png' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(row.getByRole('link', { name: 'Mở để rà soát' })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    await testInfo.attach('quick-reference-review-queue-vi-1440x900', { body: await page.screenshot(), contentType: 'image/png' });

    await page.getByTestId('quick-reference-review-filter-unscheduled').click();
    await expect(rows.filter({ hasText: unscheduled.title }).getByTestId('quick-reference-review-status')).toHaveText('Chưa có lịch');
    await expect(rows.filter({ hasText: unscheduled.title }).locator('time')).toHaveCount(0);
    await expect(row).toHaveCount(0);
    await page.getByTestId('quick-reference-review-filter-work').click();
    await expect(row).toBeVisible();
    await row.getByRole('link', { name: 'Mở để rà soát' }).click();
    await expect(page).toHaveURL(new URL(`/courses/${courseId}/settings#quick-reference`, BASE_URL).toString());
    const author = page.getByTestId('quick-reference-author');
    await expect(author.getByTestId('quick-reference-published-preview')).toBeVisible();
    await expect(page.locator('#quick-reference h2').first()).toBeInViewport();
    const reviewDate = author.locator('#quick-reference-review-date');
    await expect(reviewDate).toBeVisible();
    expect(await apiCall(lnd, 'get', authorPath)).toEqual(originalAuthor);
    await reviewDate.fill(date[1]);
    await author.getByTestId('quick-reference-mark-reviewed').click();
    await expect(author.getByText('Đã ghi nhận lượt rà soát thẻ đang xuất bản.')).toBeVisible();
    await page.goto(queueUrl);
    await expect(row.getByTestId('quick-reference-review-status')).toHaveText('Sắp đến hạn');
    await expect(row.locator('time')).toHaveAttribute('datetime', date[1]);

    const learnerPath = `/course/${courseId}/quick-reference`;
    await apiCall(employee, 'put', `${learnerPath}/favorite`, { saved: true });
    const learnerCard = await apiCall(employee, 'get', learnerPath);
    expect(learnerCard.data).toMatchObject({ card, saved: true, reviewDueDate: date[1] });
    const learnerPage = await browser.newPage({ baseURL: BASE_URL, viewport: { width: 390, height: 844 } });
    try {
      await learnerPage.context().addCookies((await learnerApi.storageState()).cookies);
      await learnerPage.goto('/lms/quick-reference');
      await expect(learnerPage.getByTestId('quick-reference-library-card').filter({ hasText: card.title })).toBeVisible();
      await expect(learnerPage.getByTestId('quick-reference-review-queue-link')).toHaveCount(0);
      await learnerPage.goto(queueUrl);
      await expect(learnerPage.getByTestId('quick-reference-review-queue')).toHaveCount(0);
    } finally {
      await learnerPage.close();
    }
  } finally {
    await Promise.all([lndApi.dispose(), learnerApi.dispose(), hrApi.dispose(), anonymousApi.dispose(), admin.api.dispose()]);
  }
});
