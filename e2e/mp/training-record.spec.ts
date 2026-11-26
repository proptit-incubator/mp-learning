import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, request, test, type Locator, type Page } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, database, signInAdmin } from '../helpers/mp';

const trainingRecordFeed = /\/proxy\/organization\/training-record\/?(?:\?.*)?$/;

async function expectNoOverflow(page: Page, record: Locator) {
  expect(await record.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  for (const row of await record.getByRole('listitem').all()) {
    expect(await row.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  }
}

async function downloadCsv(page: Page, button: Locator, filename: string) {
  const initialUrl = page.url();
  const initialPages = page.context().pages().length;
  const popups: Page[] = [];
  const onPopup = (popup: Page) => popups.push(popup);
  page.on('popup', onPopup);
  try {
    const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
    expect(download.suggestedFilename()).toBe(filename);
    const path = await download.path();
    expect(path).toBeTruthy();
    const csv = await readFile(path!, 'utf8');
    expect(popups).toEqual([]);
    expect(page.context().pages()).toHaveLength(initialPages);
    expect(page.url()).toBe(initialUrl);
    return csv;
  } finally {
    page.off('popup', onPopup);
  }
}

test('learners find and download only their filtered personal training record in Vietnam time', async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const learnerCode = `RECORD-${suffix}`;
  const peerCode = `RECORD-PEER-${suffix}`;
  const password = `E2e-${randomUUID()}Aa1!`;
  const title = `=Đào tạo "Đón khách", xử lý khiếu nại và xác minh thông tin khách hàng qua điện thoại ${suffix}`;
  const oldTitle = `Đào tạo tư vấn ${suffix}`;
  const waiverTitle = `Đào tạo được miễn ${suffix}`;
  const peerTitle = `Đào tạo riêng của nhân viên khác ${suffix}`;
  const admin = await signInAdmin();
  const sql = database();
  const learnerApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
  const learnerSession = { api: learnerApi, organizationId: admin.organizationId };

  async function assign(employeeId: string, courseIds: string[]) {
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds,
      employeeIds: [employeeId],
      message: '',
      sendEmail: false
    });
  }

  async function complete(employeeId: string, courseId: string, completedAt: string) {
    const result = await sql`
      insert into course_completion_record (course_id, group_member_id, profile_id, completed_at)
      select c.id, gm.id, om.profile_id, ${completedAt}::timestamptz
      from course c join groupmember gm on gm.group_id = c.group_id
      join organizationmember om on om.profile_id = gm.profile_id
      join employee e on e.member_id = om.id
      where c.id = ${courseId} and e.id = ${employeeId} and om.organization_id = ${admin.organizationId}
      returning id
    `;
    expect(result).toHaveLength(1);
  }

  async function setLocale(locale: 'vi' | 'en') {
    await apiCall(learnerSession, 'put', '/account/profile', { locale });
    await page.context().addCookies([{ name: 'classroomio_locale', value: locale, url: BASE_URL }]);
    await page.evaluate((value) => localStorage.setItem('classroomio_locale', value), locale);
  }

  try {
    const learner = await createEmployee(admin, {
      code: learnerCode,
      name: `Nhân viên CSKH ${suffix}`,
      email: `${learnerCode.toLowerCase()}@e2e.test`
    });
    const peer = await createEmployee(admin, {
      code: peerCode,
      name: `Nhân viên khác ${suffix}`,
      email: `${peerCode.toLowerCase()}@e2e.test`
    });
    for (const employee of [learner, peer]) {
      await apiCall(admin, 'post', '/employees/activation', { token: employee.token, password });
    }
    expect((await learnerApi.post('/api/auth/sign-in/email', { data: { email: learnerCode, password } })).ok()).toBe(true);
    await apiCall(learnerSession, 'put', '/account/profile', { locale: 'vi' });
    await page.context().addCookies((await learnerApi.storageState()).cookies);
    await page.context().addCookies([{ name: 'classroomio_locale', value: 'vi', url: BASE_URL }]);
    await page.setViewportSize({ width: 1440, height: 900 });

    const peerCourse = await createCourse(admin, peerTitle);
    await assign(peer.employeeId, [peerCourse]);
    await complete(peer.employeeId, peerCourse, '2025-12-31T17:30:00Z');

    await page.goto('/lms/training-record');
    const record = page.getByTestId('training-record');
    const exportButton = record.getByTestId('training-record-export');
    const rows = record.getByRole('listitem');
    const search = record.getByTestId('training-record-search');
    const filters = record.getByTestId('training-record-more-filters-toggle');
    const status = record.locator('#training-record-status');
    const year = record.locator('#training-record-year');
    const all = record.getByTestId('training-record-filter-all');
    const coursework = record.getByTestId('training-record-filter-coursework');
    const certificates = record.getByTestId('training-record-filter-certificate');
    const count = record.getByTestId('training-record-result-count');
    const clear = record.getByTestId('training-record-clear');
    const noMatches = record.getByTestId('training-record-no-matches');

    await expect(record.getByTestId('training-record-empty')).toContainText('Chưa có kết quả đào tạo');
    await expect(exportButton).toHaveCount(0);
    await expect(rows).toHaveCount(0);
    await expect(noMatches).toHaveCount(0);

    const courseId = await createCourse(admin, title);
    const oldCourse = await createCourse(admin, oldTitle);
    const waivedCourse = await createCourse(admin, waiverTitle);
    await assign(learner.employeeId, [courseId, oldCourse, waivedCourse]);
    await complete(learner.employeeId, courseId, '2025-12-31T17:15:00Z');
    await complete(learner.employeeId, oldCourse, '2025-12-31T16:59:00Z');
    const issued = await sql`
      update groupmember gm set certificate_earned_at = '2026-01-01T17:00:00Z'::timestamptz
      from course c, organizationmember om, employee e
      where c.group_id = gm.group_id and c.id = ${courseId} and gm.profile_id = om.profile_id
        and e.member_id = om.id and e.id = ${learner.employeeId} and om.organization_id = ${admin.organizationId}
      returning gm.id
    `;
    expect(issued).toHaveLength(1);
    const waived = await sql`
      update course_enrollment set status = 'WAIVED', waiver_expires_at = null
      where employee_id = ${learner.employeeId} and course_id = ${waivedCourse}
      returning id
    `;
    expect(waived).toHaveLength(1);

    await page.route(trainingRecordFeed, (route) => route.fulfill({ status: 400, json: { success: false } }));
    await page.reload();
    await expect(record.getByRole('alert')).toContainText('Không tải được hồ sơ đào tạo');
    await expect(exportButton).toHaveCount(0);
    await page.unroute(trainingRecordFeed);
    await record.getByRole('alert').getByRole('button').click();
    await expect(rows).toHaveCount(4);
    await expect(count).toHaveText('Hiển thị 4 trên 4 kết quả');
    await expect(record.getByText(peerTitle, { exact: true })).toHaveCount(0);
    await expect(record.getByTestId('training-record-empty')).toHaveCount(0);
    await expect(filters).toHaveAttribute('aria-expanded', 'false');
    await expect(page).toHaveTitle(/Hồ sơ đào tạo/);
    const courseRow = record.getByTestId('training-record-row-coursework').filter({ hasText: title });
    const certificateRow = record.getByTestId('training-record-row-certificate').filter({ hasText: title });
    await expect(courseRow.getByRole('link')).toHaveAttribute('href', `/courses/${courseId}/lessons?next=true`);
    await expect(certificateRow.getByRole('link')).toHaveAttribute('href', `/courses/${courseId}/certificates`);
    await expect(certificateRow).toHaveAttribute('data-status', 'legacy');
    await expect(certificateRow.getByRole('link')).toHaveText('Xem chi tiết chứng chỉ cũ');
    await expectNoOverflow(page, record);
    await testInfo.attach('training-record-vi-desktop-1440x900', {
      body: await page.screenshot(),
      contentType: 'image/png'
    });

    await search.focus();
    await expect(search).toBeFocused();
    await search.fill('  DAO TAO  ');
    await filters.focus();
    await filters.press('Enter');
    await expect(filters).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Tab');
    await expect(status).toBeFocused();
    await expect(status).toHaveAccessibleName('Trạng thái');
    await expect(year).toHaveAccessibleName('Năm ghi nhận (giờ Việt Nam)');
    await expect(year.locator('option')).toHaveText(['Tất cả các năm', '2026', '2025']);
    await year.selectOption('2026');
    await expect(rows).toHaveCount(2);
    await expect(count).toHaveText('Hiển thị 2 trên 4 kết quả');

    const header = '\ufeff"Loại kết quả","Tên khóa học","Trạng thái","Ngày ghi nhận"\r\n';
    const safeTitle = `'${title.replaceAll('"', '""')}`;
    const completionLine = `"Khóa học","${safeTitle}","Hoàn thành","2026-01-01"\r\n`;
    const certificateLine = `"Chứng chỉ","${safeTitle}","Dấu ghi nhận chứng chỉ cũ","2026-01-02"\r\n`;
    expect(await downloadCsv(page, exportButton, 'ho-so-dao-tao.csv')).toBe(header + certificateLine + completionLine);

    await coursework.click();
    await status.selectOption('legacy');
    await expect(noMatches).toContainText('Không có kết quả phù hợp');
    await expect(exportButton).toHaveCount(0);
    await expect(rows).toHaveCount(0);
    await expect(status.locator('option')).toHaveText(['Tất cả trạng thái', 'Hoàn thành', 'Được miễn', 'Dấu ghi nhận chứng chỉ cũ']);
    await expect(year.locator('option')).toHaveText(['Tất cả các năm', '2026', '2025']);
    await clear.click();
    await expect(search).toHaveValue('');
    await expect(all).toHaveAttribute('aria-pressed', 'true');
    await expect(status).toHaveValue('all');
    await expect(year).toHaveValue('all');
    await expect(rows).toHaveCount(4);

    await page.setViewportSize({ width: 390, height: 844 });
    await search.fill('  DON KHACH  ');
    await coursework.click();
    await status.selectOption('completed');
    await year.selectOption('2026');
    await filters.click();
    await expect(filters).toHaveAttribute('aria-expanded', 'false');
    await expect(count).toHaveText('Hiển thị 1 trên 4 kết quả');
    await expect(rows).toHaveCount(1);
    await expect(courseRow.getByRole('heading')).toHaveText(title);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(courseRow.getByRole('heading')).toBeInViewport();
    await expectNoOverflow(page, record);
    await testInfo.attach('training-record-vi-mobile-filtered-390x844', {
      body: await page.screenshot(),
      contentType: 'image/png'
    });
    expect(await downloadCsv(page, exportButton, 'ho-so-dao-tao.csv')).toBe(header + completionLine);

    await search.fill('khong-co-ket-qua');
    await expect(noMatches).toBeVisible();
    await expect(exportButton).toHaveCount(0);
    await clear.click();
    await certificates.click();
    await expect(rows).toHaveCount(1);
    await expect(certificateRow.getByRole('link')).toHaveAttribute('href', `/courses/${courseId}/certificates`);
    await page.reload();
    await expect(search).toHaveValue('');
    await expect(all).toHaveAttribute('aria-pressed', 'true');
    await expect(rows).toHaveCount(4);

    await setLocale('en');
    await page.reload();
    await expect(page).toHaveTitle(/Training record/);
    await expect(search).toHaveAccessibleName('Search by course title');
    await expect(exportButton).toHaveText('Download shown records (CSV)');
    await certificates.click();
    await expect(rows).toHaveCount(1);
    expect(await downloadCsv(page, exportButton, 'training-record.csv')).toBe(
      '\ufeff"Category","Course title","Status","Evidence date"\r\n' +
      `"Certificates","${safeTitle}","Legacy certificate marker","2026-01-02"\r\n`
    );
  } finally {
    await Promise.all([learnerApi.dispose(), sql.end(), admin.api.dispose()]);
  }
});

test('retained training evidence stays private and link-free after unpublish and renewal', async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const learnerCode = `HISTORY-${suffix}`;
  const password = `E2e-${randomUUID()}Aa1!`;
  const archivedTitle = `Đào tạo nghiệp vụ đã lưu trữ ${suffix}`;
  const renewalTitle = `Đào tạo tái đào tạo CSKH ${suffix}`;
  const staffTitle = `Khóa học của giảng viên ${suffix}`;
  const admin = await signInAdmin();
  const sql = database();
  const learnerApi = await request.newContext({
    baseURL: BASE_URL,
    extraHTTPHeaders: { Origin: BASE_URL, 'Sec-Fetch-Site': 'same-origin' }
  });
  const session = { api: learnerApi, organizationId: admin.organizationId };
  const headers = { 'cio-org-id': admin.organizationId };
  const feedPath = '/proxy/organization/training-record';

  type Evidence = {
    id: string;
    title: string;
    category: 'coursework' | 'certificate';
    status: string;
    date: string | null;
    history: 'past' | 'unavailable' | null;
    href: string | null;
  };

  async function loadEvidence(query = '') {
    const response = await learnerApi.get(`${feedPath}${query}`, { headers });
    expect(response.status()).toBe(200);
    expect(response.headers()['cache-control']).toBe('private, no-store');
    const { data } = (await response.json()) as { data: { items: Evidence[]; limit: number; truncated: boolean } };
    expect(data.limit).toBe(1000);
    expect(data.truncated).toBe(false);
    for (const item of data.items) {
      expect(Object.keys(item).sort()).toEqual(['category', 'date', 'history', 'href', 'id', 'status', 'title']);
    }
    return data.items;
  }

  async function complete(courseId: string, title: string, expectedCount: number) {
    await page.goto(`/courses/${courseId}/lessons?next=true`);
    const markComplete = page.getByTestId('lesson-mark-complete');
    await expect(markComplete).toBeVisible();
    await markComplete.click();
    await expect(markComplete).toHaveCount(0);
    await expect.poll(async () => (await loadEvidence()).filter((row) => row.title === title).length).toBe(expectedCount);
  }

  try {
    const learner = await createEmployee(admin, {
      code: learnerCode,
      name: `Nhân viên thử nghiệm ${suffix}`,
      email: `${learnerCode.toLowerCase()}@e2e.test`
    });
    await apiCall(admin, 'post', '/employees/activation', { token: learner.token, password });
    expect((await learnerApi.post('/api/auth/sign-in/email', { data: { email: learnerCode, password } })).ok()).toBe(true);
    await apiCall(session, 'put', '/account/profile', { locale: 'vi' });
    await page.context().addCookies((await learnerApi.storageState()).cookies);
    await page.context().addCookies([{ name: 'classroomio_locale', value: 'vi', url: BASE_URL }]);
    await page.setViewportSize({ width: 1440, height: 900 });

    const archivedCourse = await createCourse(admin, archivedTitle);
    const renewalCourse = await createCourse(admin, renewalTitle);
    const staffCourse = await createCourse(admin, staffTitle);
    for (const courseId of [archivedCourse, renewalCourse]) {
      await apiCall(admin, 'put', `/course/${courseId}`, {
        recertificationMonths: 12,
        certificate: { isDownloadable: true }
      });
    }
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [archivedCourse, renewalCourse],
      employeeIds: [learner.employeeId],
      message: '',
      sendEmail: false
    });
    const [member] = await sql<{ profileId: string }[]>`
      select om.profile_id "profileId" from organizationmember om join employee e on e.member_id = om.id
      where e.id = ${learner.employeeId} and om.organization_id = ${admin.organizationId}
    `;
    expect(member).toBeDefined();
    const staffEvidence = await sql`
      with staff_member as (
        insert into groupmember (group_id, profile_id, role_id)
        select group_id, ${member.profileId}, 2 from course where id = ${staffCourse} returning id
      )
      insert into course_completion_record (course_id, group_member_id, profile_id, completed_at)
      select ${staffCourse}, id, ${member.profileId}, now() from staff_member returning id
    `;
    expect(staffEvidence).toHaveLength(1);

    await complete(archivedCourse, archivedTitle, 2);
    await complete(renewalCourse, renewalTitle, 2);
    const initial = await loadEvidence();
    expect(initial).toHaveLength(4);
    expect(initial.every((row) => row.history === null && row.href !== null)).toBe(true);
    expect(initial.map((row) => row.title)).not.toContain(staffTitle);
    expect(await loadEvidence(`?profileId=${randomUUID()}&organizationId=${randomUUID()}&courseId=${staffCourse}`)).toEqual(initial);
    const wrongOrg = await learnerApi.get(feedPath, { headers: { 'cio-org-id': randomUUID() } });
    expect(wrongOrg.status()).toBe(404);
    expect(await wrongOrg.json()).toMatchObject({ success: false, code: 'ORGANIZATION_NOT_FOUND' });
    const staffRead = await apiCall<{ data: { items: Evidence[] } }>(
      admin, 'get', `/organization/training-record?profileId=${member.profileId}`
    );
    expect(staffRead.data.items.map((row) => row.title)).not.toContain(renewalTitle);
    expect(staffRead.data.items.map((row) => row.title)).not.toContain(archivedTitle);

    await apiCall(admin, 'put', `/course/${archivedCourse}`, { isPublished: false });
    expect((await learnerApi.get(`/proxy/course/${archivedCourse}`, { headers })).status()).toBe(404);
    const archivedLessons = await learnerApi.get(`/proxy/course/${archivedCourse}/lesson`, {
      headers,
      params: { courseId: archivedCourse }
    });
    expect(archivedLessons.status()).toBe(404);
    expect(await archivedLessons.json()).toMatchObject({ success: false, code: 'COURSE_NOT_FOUND' });
    expect((await learnerApi.post(`/proxy/course/${archivedCourse}/recertification`, { headers, data: {} })).status()).toBe(404);
    const archived = (await loadEvidence()).filter((row) => row.title === archivedTitle);
    expect(archived).toHaveLength(2);
    expect(archived.every((row) => row.history === 'unavailable' && row.href === null)).toBe(true);
    const revoked = await sql`
      update course_enrollment set status = 'REVOKED', revoked_at = now()
      where course_id = ${archivedCourse} and employee_id = ${learner.employeeId} returning id
    `;
    expect(revoked).toHaveLength(1);
    expect((await learnerApi.post(`/proxy/course/${archivedCourse}/download/certificate`, { headers, data: {} })).status()).toBe(403);

    await sql.begin(async (transaction) => {
      const expired = await transaction`
        update course_completion_record set valid_until = now() - interval '1 second'
        where course_id = ${renewalCourse} and profile_id = ${member.profileId} and cycle_number = 1 returning id
      `;
      expect(expired).toHaveLength(1);
      const issue = await transaction`
        update course_certificate_issue set expires_at = now() - interval '1 second'
        where course_id = ${renewalCourse} and profile_id = ${member.profileId} and cycle_number = 1 returning id
      `;
      expect(issue).toHaveLength(1);
    });
    await apiCall(session, 'post', `/course/${renewalCourse}/recertification`, {});
    const reopened = (await loadEvidence()).filter((row) => row.title === renewalTitle);
    expect(reopened).toHaveLength(2);
    expect(reopened.every((row) => row.status === 'reopened' && row.history === 'past' && row.href === null)).toBe(true);
    const denied = await learnerApi.post(`/proxy/course/${renewalCourse}/download/certificate`, { headers, data: {} });
    expect(denied.status()).toBe(403);
    expect(await denied.json()).toMatchObject({ code: 'VALIDATION_ERROR' });
    await complete(renewalCourse, renewalTitle, 4);

    const finalEvidence = await loadEvidence();
    expect(finalEvidence).toHaveLength(6);
    expect(finalEvidence.filter((row) => row.history === null)).toEqual([
      expect.objectContaining({ title: renewalTitle, status: 'issued', href: `/courses/${renewalCourse}/certificates` }),
      expect.objectContaining({ title: renewalTitle, status: 'completed', href: `/courses/${renewalCourse}/lessons?next=true` })
    ]);
    expect(finalEvidence.filter((row) => row.title === renewalTitle && row.history === 'past')).toEqual([
      expect.objectContaining({ status: 'superseded', href: null }),
      expect.objectContaining({ status: 'superseded', href: null })
    ]);

    await page.goto('/lms/training-record');
    const record = page.getByTestId('training-record');
    const rows = record.getByRole('listitem');
    const history = record.getByTestId('training-record-history');
    const current = record.getByTestId('training-record-current');
    const search = record.getByTestId('training-record-search');
    await expect(page).toHaveTitle(/Hồ sơ đào tạo/);
    await expect(current).toHaveAttribute('aria-pressed', 'true');
    await expect(rows).toHaveCount(2);
    await search.fill(renewalTitle);
    await history.click();
    await expect(search).toHaveValue('');
    await expect(rows).toHaveCount(4);
    await expect(rows.getByRole('link')).toHaveCount(0);
    await expect(record.getByTestId('training-record-result-count')).toHaveText('Hiển thị 4 trên 4 kết quả');
    await expect(record.getByText('Khóa học không còn truy cập được', { exact: true })).toHaveCount(2);
    await expectNoOverflow(page, record);
    await testInfo.attach('training-record-history-vi-desktop-1440x900', { body: await page.screenshot(), contentType: 'image/png' });

    await page.setViewportSize({ width: 390, height: 844 });
    await search.fill(archivedTitle);
    await record.getByTestId('training-record-filter-coursework').click();
    await expect(rows).toHaveCount(1);
    await expect(rows.getByRole('heading')).toHaveText(archivedTitle);
    await expect(rows.getByRole('link')).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectNoOverflow(page, record);
    await testInfo.attach('training-record-history-vi-mobile-390x844', { body: await page.screenshot(), contentType: 'image/png' });
    const csv = await downloadCsv(page, record.getByTestId('training-record-export'), 'ho-so-dao-tao.csv');
    expect(csv).toContain(`"Khóa học","${archivedTitle}","Hoàn thành — Khóa học không còn truy cập được"`);
    expect(csv).not.toContain(renewalTitle);
    expect(csv.trimEnd().split('\r\n')).toHaveLength(2);
    await current.click();
    await expect(search).toHaveValue('');
    await expect(rows).toHaveCount(2);
  } finally {
    await Promise.all([learnerApi.dispose(), sql.end(), admin.api.dispose()]);
  }
});
