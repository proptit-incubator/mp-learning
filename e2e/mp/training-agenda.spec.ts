import { randomUUID } from 'node:crypto';
import { expect, test, type Page, type Route } from '@playwright/test';
import {
  apiCall,
  BASE_URL,
  createCourse,
  createEmployee,
  database,
  signInAdmin,
  type AdminSession
} from '../helpers/mp';

const password = 'E2e-agenda-password-1';
const practiceFeed = /\/proxy\/practice\/home\/assignments\/mine\/?(?:\?.*)?$/;
const agendaPracticeFeed = (url: URL) =>
  url.pathname === '/proxy/practice/home/assignments/mine' && url.search === '?limit=25';
const pathFeed = /\/proxy\/learning-paths\/mine\/?(?:\?.*)?$/;
const sessionFeed = /\/proxy\/organization\/agenda-sessions\/?(?:\?.*)?$/;

function vietnamDate(offset: number) {
  const date = new Date(Date.now() + offset * 86_400_000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  return ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type)!.value).join('-');
}

async function activateAndSignIn(
  page: Page,
  token: string,
  code: string,
  organizationId: string,
  destination = '/lms'
) {
  await page.goto('/activate?token=' + token);
  await page.locator('#activation-password').fill(password);
  await page.locator('#activation-confirm').fill(password);
  await page.getByTestId('employee-activate').click();
  await expect(page.getByTestId('employee-activation-done')).toBeVisible();
  await page.goto(`/login?redirect=${encodeURIComponent(destination)}`);
  await page.getByTestId('auth-login-email').fill(code);
  await page.getByTestId('auth-login-password').fill(password);
  await page.getByTestId('auth-login-submit').click();
  await expect(page).toHaveURL(destination);
  const account = await apiCall<{ profile: { id: string } }>({ api: page.request, organizationId }, 'get', '/account');
  return account.profile.id;
}

async function assignPath(
  admin: AdminSession,
  title: string,
  courseId: string,
  employeeId: string,
  date: string | null
) {
  const { data: path } = await apiCall<{ data: { id: string } }>(admin, 'post', '/learning-paths', {
    title,
    courses: [{ courseId }]
  });
  const assignment = await apiCall(admin, 'post', `/learning-paths/${path.id}/assign`, {
    employeeIds: [employeeId],
    dueDate: date ? `${date}T00:30:00+07:00` : null
  });
  expect(assignment.data).toEqual({ assigned: 1, existing: 0 });
  return { id: path.id, title, date, href: `/courses/${courseId}/lessons?next=true` };
}

async function assignPractice(admin: AdminSession, title: string, profileId: string, date: string | null) {
  const { data: scenario } = await apiCall<{ data: { id: string } }>(admin, 'post', '/practice/scenarios', {
    title,
    customerName: 'Synthetic caller',
    persona: 'Needs help verifying an order.'
  });
  const assignment = await apiCall(admin, 'post', '/practice/home/assignments', {
    scenarioId: scenario.id,
    profileIds: [profileId],
    dueDate: date
  });
  expect(assignment.data).toEqual({ assigned: 1, requested: 1 });
  return { id: scenario.id, title, date, href: `/lms/practice/${scenario.id}` };
}

async function scheduleSession(
  admin: AdminSession,
  courseId: string,
  title: string,
  startsAt: string,
  isUnlocked: boolean,
  order = 2
) {
  const { data: lesson } = await apiCall<{ data: { id: string } }>(admin, 'post', `/course/${courseId}/lesson`, {
    title,
    courseId,
    order,
    isUnlocked,
    note: '<p>Synthetic training session</p>'
  });
  const callUrl = `https://meet.example.invalid/${lesson.id}`;
  await apiCall(admin, 'put', `/course/${courseId}/lesson/${lesson.id}`, {
    callUrl,
    lessonAt: startsAt,
    sessionDurationMinutes: 90
  });
  return { id: lesson.id, title, href: `/courses/${courseId}/lessons/${lesson.id}`, callUrl, startsAt };
}

test('employees see their own dated training and practice in the mobile agenda and can retry a failed feed', async ({
  page,
  browser
}) => {
  test.setTimeout(150_000);
  const run = randomUUID().slice(0, 8).toUpperCase();
  const learnerCode = 'AGENDA' + run;
  const peerCode = 'PEER' + run;
  const admin = await signInAdmin();
  const peerContext = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 390, height: 844 } });

  try {
    await page.setViewportSize({ width: 390, height: 844 });
    const learner = await createEmployee(admin, {
      code: learnerCode,
      name: 'Agenda learner ' + run,
      email: `agenda-${run.toLowerCase()}@e2e.test`
    });
    const peer = await createEmployee(admin, {
      code: peerCode,
      name: 'Agenda peer ' + run,
      email: `agenda-peer-${run.toLowerCase()}@e2e.test`
    });
    const skill = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills', { name: 'Agenda skill ' + run });
    const role = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills/roles', {
      name: 'Agenda role ' + run,
      skills: [{ skillId: skill.data.id, targetLevel: 2, isCore: true }]
    });
    await apiCall(admin, 'put', `/skills/roles/${role.data.id}/employees`, {
      add: [learner.employeeId, peer.employeeId]
    });
    const peerPage = await peerContext.newPage();
    const learnerProfileId = await activateAndSignIn(page, learner.token, learnerCode, admin.organizationId);
    const peerProfileId = await activateAndSignIn(peerPage, peer.token, peerCode, admin.organizationId);
    expect(learnerProfileId).not.toBe(peerProfileId);

    const courseTitle = 'Agenda required course ' + run;
    const courseId = await createCourse(admin, courseTitle);
    const completedCourseId = await createCourse(admin, 'Agenda completed course ' + run);
    const dates = { overdue: vietnamDate(-2), today: vietnamDate(0), upcoming: vietnamDate(3) };
    const dated = [];
    for (const [group, date] of Object.entries(dates)) {
      const path = await assignPath(admin, `Agenda path ${group} ${run}`, courseId, learner.employeeId, date);
      const practice = await assignPractice(admin, `Agenda practice ${group} ${run}`, learnerProfileId, date);
      dated.push({ group, date, path, practice });
    }
    const laterPractice = await assignPractice(admin, 'Agenda later practice ' + run, learnerProfileId, vietnamDate(7));
    const undatedPractice = await assignPractice(admin, 'Agenda undated practice ' + run, learnerProfileId, null);
    const undatedPath = await assignPath(admin, 'Agenda undated path ' + run, courseId, learner.employeeId, null);
    const completedPath = await assignPath(
      admin,
      'Agenda completed path ' + run,
      completedCourseId,
      learner.employeeId,
      dates.today
    );
    const peerPath = await assignPath(admin, 'Agenda peer path ' + run, courseId, peer.employeeId, dates.today);
    const peerPractice = await assignPractice(admin, 'Agenda peer practice ' + run, peerProfileId, dates.today);
    const sessionCourseTitle = 'Agenda session course ' + run;
    const sessionCourseId = await createCourse(admin, sessionCourseTitle);
    const session = await scheduleSession(
      admin,
      sessionCourseId,
      'Agenda scheduled session ' + run,
      new Date(`${dates.upcoming}T09:30:00+07:00`).toISOString(),
      true
    );
    const hiddenSession = await scheduleSession(
      admin,
      courseId,
      'Agenda hidden session ' + run,
      new Date(`${dates.upcoming}T08:30:00+07:00`).toISOString(),
      false
    );
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [sessionCourseId],
      employeeIds: [learner.employeeId],
      message: '',
      sendEmail: false
    });

    await page.goto(completedPath.href);
    await page.getByTestId('lesson-mark-complete').click();
    await expect(page.getByTestId('lesson-mark-complete')).toHaveCount(0);

    const homeFeed = page.waitForResponse((response) => practiceFeed.test(response.url()));
    await page.goto('/lms');
    const homeResponse = await homeFeed;
    expect(homeResponse.ok()).toBeTruthy();
    expect(new URL(homeResponse.url()).searchParams.has('limit')).toBe(false);
    expect((await homeResponse.json()).data.map((row: { scenarioId: string }) => row.scenarioId)).toEqual(
      dated.map(({ practice }) => practice.id)
    );
    await expect(page.getByTestId('learning-home-practice-assignments').getByRole('listitem')).toHaveCount(3);

    await page.goto('/lms/mylearning');
    await expect(page.getByTestId('assigned-learning-path').filter({ hasText: completedPath.title })).toHaveAttribute(
      'data-state',
      'completed'
    );
    const openAgenda = page.getByTestId('my-learning-agenda');
    await expect(openAgenda).toHaveAttribute('href', '/lms/agenda');
    let failedPracticeRequests = 0;
    const failAgendaPractice = async (route: Route) => {
      if (route.request().method() !== 'GET') return route.fallback();

      await route.fulfill({ status: 503, json: { success: false } });
      failedPracticeRequests++;
    };
    await page.route(agendaPracticeFeed, failAgendaPractice);
    const pathsLoaded = page.waitForResponse((response) => pathFeed.test(response.url()));
    const sessionsLoaded = page.waitForResponse((response) => sessionFeed.test(response.url()));
    await openAgenda.click();
    await expect(page).toHaveURL('/lms/agenda');
    const pathsResponse = await pathsLoaded;
    expect(pathsResponse.ok()).toBeTruthy();
    const { data: ownPaths } = await pathsResponse.json();
    expect(ownPaths.map((row: { id: string }) => row.id).sort()).toEqual(
      [...dated.map(({ path }) => path.id), undatedPath.id, completedPath.id].sort()
    );
    expect(ownPaths).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: completedPath.id, completed: true }),
        expect.objectContaining({ id: undatedPath.id, dueDate: null })
      ])
    );
    const sessionsResponse = await sessionsLoaded;
    expect(sessionsResponse.ok()).toBeTruthy();
    const { data: ownSessions } = await sessionsResponse.json();
    expect(ownSessions.items).toEqual([
      expect.objectContaining({ courseId: sessionCourseId, lessonId: session.id, sessionDurationMinutes: 90 })
    ]);

    const agenda = page.getByTestId('learning-agenda');
    const pathItems = agenda.getByTestId('agenda-item-path');
    const practiceItems = agenda.getByTestId('agenda-item-practice');
    const sessionItems = agenda.getByTestId('agenda-item-session');
    const sessionLink = agenda.getByTestId('agenda-upcoming').getByTestId('agenda-item-session');
    const error = agenda.getByRole('alert');
    await expect(error).toContainText(/Không tải được bài luyện được giao|Could not load your assigned practice/);
    await expect(pathItems).toHaveCount(3);
    await expect(practiceItems).toHaveCount(0);
    await expect(sessionItems).toHaveCount(1);
    await expect(sessionLink).toContainText(session.title);
    await expect(sessionLink).toContainText(sessionCourseTitle);
    await expect(sessionLink).toContainText(/Buổi học trực tuyến theo lịch|Scheduled live session/);
    await expect(sessionLink).toContainText(/0?9:30/);
    await expect(sessionLink).toHaveAttribute('href', session.href);
    await expect(sessionLink.locator('time')).toHaveAttribute('datetime', session.startsAt);
    await expect(agenda.getByText(hiddenSession.title, { exact: true })).toHaveCount(0);
    await expect(agenda.locator(`a[href="${session.callUrl}"]`)).toHaveCount(0);
    await expect(agenda.getByTestId('agenda-overdue').getByTestId('agenda-item-session')).toHaveCount(0);
    await expect(error).toBeVisible();
    expect(failedPracticeRequests).toBeGreaterThan(0);
    await page.unroute(agendaPracticeFeed, failAgendaPractice);
    const practiceLoaded = page.waitForResponse(
      (response) => response.request().method() === 'GET' && agendaPracticeFeed(new URL(response.url()))
    );
    await error.getByRole('button').click();
    const practiceResponse = await practiceLoaded;
    expect(practiceResponse.ok()).toBeTruthy();
    expect(new URL(practiceResponse.url()).searchParams.get('limit')).toBe('25');
    expect((await practiceResponse.json()).data).toEqual(
      [...dated.map(({ practice }) => practice), laterPractice, undatedPractice].map((practice) => ({
        scenarioId: practice.id,
        scenarioTitle: practice.title,
        dueDate: practice.date,
        note: ''
      }))
    );
    await expect(error).toHaveCount(0);
    await expect(pathItems).toHaveCount(3);
    await expect(practiceItems).toHaveCount(4);

    const failAgendaSessions = async (route: Route) => {
      if (route.request().method() !== 'GET') return route.fallback();

      await route.fulfill({ status: 503, json: { success: false } });
    };
    await page.route(sessionFeed, failAgendaSessions);
    await page.reload();
    await expect(error).toContainText(
      /Không tải được các buổi học trực tuyến|Could not load your upcoming live sessions/
    );
    await expect(pathItems).toHaveCount(3);
    await expect(practiceItems).toHaveCount(4);
    await expect(sessionItems).toHaveCount(0);
    await page.unroute(sessionFeed, failAgendaSessions);
    const sessionsRetried = page.waitForResponse((response) => sessionFeed.test(response.url()));
    await error.getByRole('button').click();
    expect((await sessionsRetried).ok()).toBeTruthy();
    await expect(error).toHaveCount(0);
    await expect(sessionLink).toHaveAttribute('href', session.href);

    for (const { group, date, path, practice } of dated) {
      const section = agenda.getByTestId('agenda-' + group);
      const pathLink = section.getByTestId('agenda-item-path').filter({ hasText: path.title });
      const practiceLink = section.getByTestId('agenda-item-practice').filter({ hasText: practice.title });
      await expect(pathLink).toBeVisible();
      await expect(pathLink).toContainText(courseTitle);
      await expect(pathLink).toHaveAttribute('href', path.href);
      await expect(pathLink.locator('time')).toHaveAttribute('datetime', date);
      await expect(practiceLink).toBeVisible();
      await expect(practiceLink).toHaveAttribute('href', practice.href);
      await expect(practiceLink.locator('time')).toHaveAttribute('datetime', date);
    }
    const laterLink = agenda.getByTestId('agenda-upcoming').getByTestId('agenda-item-practice').last();
    await expect(laterLink).toContainText(laterPractice.title);
    await expect(laterLink).toHaveAttribute('href', laterPractice.href);
    for (const excluded of [undatedPath, completedPath, undatedPractice, peerPath, peerPractice]) {
      await expect(agenda.getByText(excluded.title, { exact: true })).toHaveCount(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
    const invalidLimit = await page.request.get('/proxy/practice/home/assignments/mine?limit=26', {
      headers: { 'cio-org-id': admin.organizationId }
    });
    expect(invalidLimit.status()).toBe(400);

    const peerSessionsLoaded = peerPage.waitForResponse((response) => sessionFeed.test(response.url()));
    await peerPage.goto('/lms/agenda');
    const peerSessionsResponse = await peerSessionsLoaded;
    expect(peerSessionsResponse.ok()).toBeTruthy();
    expect((await peerSessionsResponse.json()).data.items).toEqual([]);
    const peerAgenda = peerPage.getByTestId('learning-agenda');
    await expect(peerAgenda.getByTestId('agenda-item-path')).toHaveCount(1);
    await expect(peerAgenda.getByTestId('agenda-item-path')).toContainText(peerPath.title);
    await expect(peerAgenda.getByTestId('agenda-item-practice')).toHaveCount(1);
    await expect(peerAgenda.getByTestId('agenda-item-practice')).toContainText(peerPractice.title);
    await expect(peerAgenda.getByTestId('agenda-item-session')).toHaveCount(0);
    await expect(peerAgenda.getByRole('alert')).toHaveCount(0);

    await sessionLink.click();
    await expect(page).toHaveURL(session.href);
    await expect(page.getByRole('heading', { level: 1, name: session.title, exact: true })).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 3, name: /^(?:Buổi học trực tuyến|Live Session)(?: live session)?$/ })
    ).toBeVisible();
    await page.goto('/lms/agenda');
    await laterLink.click();
    await expect(page).toHaveURL(laterPractice.href);
    await expect(page.getByTestId('practice-call-start')).toBeVisible();
    await page.goto('/lms/agenda');
    await pathItems.first().click();
    await expect(page).toHaveURL(new RegExp(`/courses/${courseId}/lessons`));
    await expect(page.getByTestId('lesson-mark-complete')).toBeVisible();
  } finally {
    await peerContext.close();
    await admin.api.dispose();
  }
});

test('learner agenda lists all accessible live lessons and only current own responses', async ({ page, browser }, testInfo) => {
  test.setTimeout(150_000);
  const run = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const peerContext = await browser.newContext({ baseURL: BASE_URL });
  try {
    const learner = await createEmployee(admin, {
      code: `SHIFT-${run}`, name: 'Nhân viên ca sáng', email: `shift-${run}@e2e.test`
    });
    const peer = await createEmployee(admin, {
      code: `SHIFT-PEER-${run}`, name: `Synthetic peer ${run}`, email: `shift-peer-${run}@e2e.test`
    });
    const peerPage = await peerContext.newPage();
    await activateAndSignIn(page, learner.token, `SHIFT-${run}`, admin.organizationId);
    await activateAndSignIn(peerPage, peer.token, `SHIFT-PEER-${run}`, admin.organizationId);
    const own = { api: page.request, organizationId: admin.organizationId };
    const other = { api: peerPage.request, organizationId: admin.organizationId };
    await apiCall(own, 'put', '/account/profile', { locale: 'vi' });
    await page.context().addCookies([{ name: 'classroomio_locale', value: 'vi', url: BASE_URL }]);
    await page.addInitScript(() => localStorage.setItem('classroomio_locale', 'vi'));

    const courseTitle = `Chăm sóc khách hàng ${run}`;
    const courseId = await createCourse(admin, courseTitle);
    const privateCourse = await createCourse(admin, `Khóa riêng ${run}`);
    const sequentialCourse = await createCourse(admin, `Khóa tuần tự ${run}`);
    await apiCall(admin, 'put', `/course/${sequentialCourse}`, { metadata: { progressionMode: 'sequential' } });
    const date = vietnamDate(2);
    const at = (time: string, day = date) => new Date(`${day}T${time}:00+07:00`).toISOString();
    const confirmed = await scheduleSession(admin, courseId, 'Xử lý yêu cầu đổi trả', at('09:30'), true, 2);
    const waiting = await scheduleSession(admin, courseId, 'Thực hành xử lý khiếu nại', at('14:00'), true, 3);
    const revised = await scheduleSession(admin, courseId, 'Tư vấn qua điện thoại', at('16:00'), true, 4);
    const hidden = await scheduleSession(admin, courseId, 'Hidden lesson', at('08:00'), false, 5);
    const outsider = await scheduleSession(admin, privateCourse, 'Private lesson', at('08:00'), true);
    const locked = await scheduleSession(admin, sequentialCourse, 'Sequential locked lesson', at('08:00'), true);
    const ended = await scheduleSession(admin, courseId, 'Ended lesson', at('09:00', vietnamDate(-1)), true, 6);
    const outside = await scheduleSession(admin, courseId, 'Outside horizon', at('00:00', vietnamDate(14)), true, 7);
    await apiCall(admin, 'put', `/course/${courseId}/lesson/${waiting.id}`, { sessionConfirmationCapacity: 1 });
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [courseId, sequentialCourse], employeeIds: [learner.employeeId], message: '', sendEmail: false
    });
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [courseId, privateCourse], employeeIds: [peer.employeeId], message: '', sendEmail: false
    });

    type Rsvp = { startsAt: string; revision: string; response: string | null };
    async function respond(actor: AdminSession, lessonId: string, response: 'attending' | 'waiting' | 'unable') {
      const path = `/course/${courseId}/lesson/${lessonId}/rsvp`;
      const { data: current } = await apiCall<{ data: Rsvp }>(actor, 'get', path);
      const { startsAt, revision } = current;
      const { data } = await apiCall<{ data: Rsvp }>(actor, 'put', path, { startsAt, revision, response });
      expect(data.response).toBe(response);
      return data;
    }
    await respond(own, confirmed.id, 'attending');
    await respond(other, confirmed.id, 'unable');
    await respond(other, waiting.id, 'attending');
    await respond(own, waiting.id, 'waiting');
    const prior = await respond(own, revised.id, 'attending');
    await apiCall(admin, 'put', `/course/${courseId}/lesson/${revised.id}`, { sessionDurationMinutes: 60 });
    const { data: current } = await apiCall<{ data: Rsvp }>(own, 'get', `/course/${courseId}/lesson/${revised.id}/rsvp`);
    expect(current.revision).not.toBe(prior.revision);
    expect(current.response).toBeNull();

    await page.setViewportSize({ width: 390, height: 844 });
    const loaded = page.waitForResponse((response) => sessionFeed.test(response.url()));
    const pathsLoaded = page.waitForResponse((response) => pathFeed.test(response.url()));
    const practiceLoaded = page.waitForResponse((response) => agendaPracticeFeed(new URL(response.url())));
    await page.goto('/lms/agenda');
    const response = await loaded;
    expect(response.ok()).toBeTruthy();
    expect(response.headers()['cache-control']).toBe('private, no-store');
    const expected = [confirmed, waiting, revised].map((lesson, index) => ({
      courseId, courseTitle, lessonId: lesson.id, lessonTitle: lesson.title, lessonAt: lesson.startsAt,
      sessionDurationMinutes: index === 2 ? 60 : 90, response: ['attending', 'waiting', null][index]
    }));
    expect(await response.json()).toEqual({ success: true, data: { items: expected, limit: 60, truncated: false } });
    for (const feed of [await pathsLoaded, await practiceLoaded]) {
      expect(feed.ok()).toBeTruthy();
      expect(await feed.json()).toEqual({ success: true, data: [] });
    }
    const agenda = page.getByTestId('learning-agenda');
    const rows = agenda.getByTestId('agenda-item-session');
    await expect(rows).toHaveCount(3);
    await expect(agenda.getByText(/Đang tải (lộ trình học|bài luyện được giao|các buổi học trực tuyến)/)).toHaveCount(0);
    await expect(agenda.getByTestId('agenda-overdue')).toHaveCount(0);
    await expect(agenda.getByTestId('agenda-today')).toHaveCount(0);
    await expect(agenda.getByTestId('agenda-upcoming').getByTestId('agenda-item-session')).toHaveCount(3);
    await expect(agenda.getByText('Không có mục nào trong nhóm này.', { exact: true })).toHaveCount(0);
    await expect(rows.nth(0).getByTestId('agenda-session-status')).toHaveText('Đã xác nhận');
    await expect(rows.nth(1).getByTestId('agenda-session-status')).toHaveText('Đang chờ chỗ');
    await expect(rows.nth(2).getByTestId('agenda-session-status')).toHaveCount(0);
    for (const [index, lesson] of [confirmed, waiting, revised].entries()) {
      await expect(rows.nth(index)).toHaveAttribute('href', lesson.href);
      await expect(rows.nth(index).locator('time')).toHaveAttribute('datetime', lesson.startsAt);
      await expect(rows.nth(index)).toContainText(['09:30', '14:00', '16:00'][index]);
      await expect(rows.nth(index)).toContainText('Mở bài học');
      await expect(rows.nth(index).getByRole('button')).toHaveCount(0);
    }
    for (const lesson of [hidden, outsider, locked, ended, outside]) {
      await expect(agenda.getByText(lesson.title, { exact: true })).toHaveCount(0);
    }
    await expect(page.getByRole('heading', { name: 'Lịch học của tôi' })).toBeVisible();
    await expect(page.getByText(/14 ngày, tính cả hôm nay/)).toBeVisible();
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      await expect(rows.first()).toBeVisible();
      await expect.poll(() => rows.first().evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const center = rect.left + rect.width / 2;
        return rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth &&
          [rect.top + 4, rect.top + rect.height / 2, rect.bottom - 4].every((y) =>
            element.contains(document.elementFromPoint(center, y))
          );
      })).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await testInfo.attach(`agenda-vi-${width}`, { body: await page.screenshot({ fullPage: false }), contentType: 'image/png' });
    }
    await rows.nth(1).click();
    await expect(page).toHaveURL(waiting.href);
    await expect(page.getByTestId('live-session-rsvp-waiting')).toHaveAttribute('aria-pressed', 'true');
  } finally {
    await peerContext.close();
    await admin.api.dispose();
  }
});

test('L&D opens upcoming sessions and follows up recently ended attendance at phone width', async ({
  page,
  browser
}) => {
  test.setTimeout(150_000);
  const run = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const staffPage = await browser.newPage({ baseURL: BASE_URL, timezoneId: 'UTC' });

  try {
    const staffCode = 'LIVE-LND-' + run;
    const learnerCode = 'LIVE-LEARN-' + run;
    const staff = await createEmployee(admin, {
      code: staffCode,
      name: 'Live training L&D ' + run,
      email: `${staffCode.toLowerCase()}@e2e.test`,
      roles: ['LND']
    });
    const learner = await createEmployee(admin, {
      code: learnerCode,
      name: 'Live training learner ' + run,
      email: `${learnerCode.toLowerCase()}@e2e.test`
    });
    await activateAndSignIn(staffPage, staff.token, staffCode, admin.organizationId, '/courses');
    const lnd = { api: staffPage.request, organizationId: admin.organizationId };
    const courseTitle = 'Live training course ' + run;
    const courseId = await createCourse(lnd, courseTitle);
    const session = await scheduleSession(
      lnd,
      courseId,
      'Upcoming live training ' + run,
      new Date(`${vietnamDate(3)}T09:30:00+07:00`).toISOString(),
      true
    );
    const ended = await scheduleSession(
      lnd,
      courseId,
      'Ended live training ' + run,
      new Date(`${vietnamDate(-2)}T09:30:00+07:00`).toISOString(),
      true,
      3
    );
    const running = await scheduleSession(
      lnd,
      courseId,
      'Running live training ' + run,
      new Date(Date.now() - 30 * 60_000).toISOString(),
      true,
      4
    );
    const boundary = await scheduleSession(
      lnd,
      courseId,
      'Recently ended across cutoff ' + run,
      new Date(Date.now() - 7 * 86_400_000 - 30 * 60_000).toISOString(),
      true,
      5
    );
    const old = await scheduleSession(
      lnd,
      courseId,
      'Old live training ' + run,
      new Date(Date.now() - 9 * 86_400_000).toISOString(),
      true,
      6
    );
    await activateAndSignIn(page, learner.token, learnerCode, admin.organizationId);
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [courseId],
      employeeIds: [learner.employeeId],
      message: '',
      sendEmail: false
    });

    const feed = staffPage.waitForResponse(
      (response) => new URL(response.url()).pathname === '/proxy/organization/live-training'
    );
    const menu = staffPage.getByTestId('org-nav-live-training');
    await expect(menu).toBeVisible();
    await menu.click();
    await expect(staffPage).toHaveURL('/live-training');
    const response = await feed;
    expect(response.ok()).toBeTruthy();
    const { data: sessions } = await response.json();
    const upcoming = sessions.find((row: { lessonId: string }) => row.lessonId === session.id);
    expect(upcoming).toMatchObject({
      courseId,
      lessonTitle: session.title,
      startsAt: session.startsAt,
      sessionDurationMinutes: 90
    });
    expect(upcoming).not.toHaveProperty('callUrl');
    expect(sessions).toEqual(expect.arrayContaining([expect.objectContaining({ lessonId: running.id })]));
    for (const excluded of [ended, boundary, old]) {
      expect(sessions).not.toEqual(expect.arrayContaining([expect.objectContaining({ lessonId: excluded.id })]));
    }

    const schedule = staffPage.getByTestId('live-training-schedule');
    const row = schedule.getByRole('listitem').filter({ hasText: session.title });
    await expect(row).toContainText(courseTitle);
    await expect(row).toContainText(/Sắp diễn ra|Upcoming/);
    await expect(row.locator('time').first()).toHaveAttribute('datetime', session.startsAt);
    await expect(row.locator('time').first()).toContainText(/0?9:30/);
    await expect(schedule.getByText(ended.title, { exact: true })).toHaveCount(0);
    const editor = row.getByRole('link', { name: /Sửa bài học|Edit lesson/ });
    await expect(editor).toHaveAttribute('href', `${session.href}?mode=edit`);
    await editor.click();
    await expect(staffPage).toHaveURL(`${session.href}?mode=edit`);
    await expect(staffPage.getByPlaceholder(/Tiêu đề bài học|Lesson Title/)).toHaveValue(session.title);

    await staffPage.setViewportSize({ width: 390, height: 844 });
    await staffPage.goto('/live-training');
    const recentFeed = staffPage.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === '/proxy/organization/live-training' && url.searchParams.get('mode') === 'recently-ended';
    });
    const recentFilter = schedule.getByTestId('live-training-recently-ended');
    await recentFilter.focus();
    await recentFilter.press('Enter');
    const recentResponse = await recentFeed;
    expect(recentResponse.ok()).toBeTruthy();
    const { data: recentSessions } = await recentResponse.json();
    const endedAt = new Date(Date.parse(ended.startsAt) + 90 * 60_000).toISOString();
    expect(recentSessions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ courseId, lessonId: ended.id, startsAt: ended.startsAt, endsAt: endedAt }),
        expect.objectContaining({ courseId, lessonId: boundary.id })
      ])
    );
    for (const excluded of [session, running, old]) {
      expect(recentSessions).not.toEqual(expect.arrayContaining([expect.objectContaining({ lessonId: excluded.id })]));
    }
    expect(recentSessions.find((item: { lessonId: string }) => item.lessonId === ended.id)).not.toHaveProperty(
      'callUrl'
    );
    await expect(recentFilter).toHaveAttribute('aria-current', 'page');
    const endedRow = schedule.getByRole('listitem').filter({ hasText: ended.title });
    await expect(endedRow).toContainText(/Đã kết thúc|Ended/);
    await expect(endedRow.locator('time').last()).toHaveAttribute('datetime', endedAt);
    await expect(endedRow.locator('time').last()).toContainText(/11:00/);
    await expect(schedule.getByText(session.title, { exact: true })).toHaveCount(0);
    await expect(schedule.getByText(old.title, { exact: true })).toHaveCount(0);
    expect(await staffPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);

    const attendancePath = `/courses/${courseId}/attendance`;
    const attendanceLink = endedRow.getByRole('link', { name: /Mở điểm danh|Open attendance/ });
    await expect(attendanceLink).toHaveAttribute('href', `${attendancePath}?lessonId=${ended.id}`);
    await attendanceLink.click();
    await expect(staffPage).toHaveURL(`${attendancePath}?lessonId=${ended.id}`);
    const lessonFilter = staffPage.getByTestId('attendance-lesson-filter');
    await expect(lessonFilter).toContainText(ended.title);
    const cells = staffPage.getByTestId('attendance-cell');
    await expect(cells).toHaveCount(1);
    await expect(cells.first()).toHaveAttribute('data-lesson-id', ended.id);
    await expect(cells.first().locator('[data-state]')).toHaveAttribute('data-state', 'not_recorded');
    const summary = staffPage.getByTestId('attendance-summary');
    const filter = (status: string) => summary.getByTestId(`attendance-filter-${status}`);
    const count = (status: string) => filter(status).getByTestId('attendance-filter-count');
    await expect(count('all')).toHaveText('1');
    await expect(count('present')).toHaveText('0');
    await expect(count('absent')).toHaveText('0');
    await expect(count('not_recorded')).toHaveText('1');
    await filter('absent').click();
    await expect(cells).toHaveCount(0);
    await expect(staffPage.getByTestId('attendance-no-matches')).toBeVisible();
    await filter('absent').click();
    await expect(filter('all')).toHaveAttribute('aria-pressed', 'true');
    await expect(cells).toHaveCount(1);
    await filter('not_recorded').click();
    const markPresent = cells.first().getByRole('button', { name: /^(Có mặt|Present)$/ });
    await markPresent.focus();
    await markPresent.press('Enter');
    await expect(cells).toHaveCount(0);
    await expect(count('present')).toHaveText('1');
    await expect(count('not_recorded')).toHaveText('0');
    await expect(filter('not_recorded')).toBeFocused();
    await expect(staffPage.getByTestId('attendance-save-feedback')).toBeVisible();
    await filter('present').click();
    await expect(cells).toHaveCount(1);
    const search = staffPage.getByTestId('attendance-student-search').getByRole('textbox');
    await search.fill('no-such-learner-' + run);
    await expect(cells).toHaveCount(0);
    await expect(count('present')).toHaveText('1');
    await search.clear();
    await expect(cells).toHaveCount(1);
    expect(await staffPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
    await staffPage.getByTestId('attendance-show-all').click();
    await expect(staffPage).toHaveURL(attendancePath);
    await expect(summary).toHaveCount(0);
    await expect(cells).toHaveCount(6);
    await staffPage.goBack();
    await expect(filter('all')).toHaveAttribute('aria-pressed', 'true');
    await expect(cells).toHaveCount(1);
    await staffPage.goto(`${attendancePath}?lessonId=${randomUUID()}`);
    await expect(lessonFilter).toContainText(/Không tìm thấy bài học này|This lesson is unavailable/);
    await expect(summary).toHaveCount(0);
    await expect(cells).toHaveCount(6);

    const invalidMode = await staffPage.request.get('/proxy/organization/live-training?mode=all', {
      headers: { 'cio-org-id': admin.organizationId }
    });
    expect(invalidMode.status()).toBe(400);
    await page.goto('/lms/mylearning');
    await expect(page.getByTestId('my-learning-agenda')).toBeVisible();
    await expect(page.getByTestId('org-nav-live-training')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Lịch đào tạo trực tuyến|Live training/ })).toHaveCount(0);
    const denied = await page.request.get('/proxy/organization/live-training?mode=recently-ended', {
      headers: { 'cio-org-id': admin.organizationId }
    });
    expect(denied.status()).toBe(403);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${attendancePath}?lessonId=${ended.id}`);
    await expect(page.getByTestId('attendance-lesson-filter')).toHaveCount(0);
    await expect(page.getByTestId('attendance-summary')).toHaveCount(0);
    await expect(page.getByTestId('attendance-cell')).toHaveCount(6);
    await expect(page.getByTestId('attendance-cell').getByRole('button')).toHaveCount(0);
  } finally {
    await staffPage.close();
    await admin.api.dispose();
  }
});

test('staff save attendance and an enrolled learner sees only their own three-state attendance', async ({
  page,
  browser
}) => {
  const run = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const staffPage = await browser.newPage({ baseURL: BASE_URL });

  try {
    const learnerCode = 'ATTEND-' + run;
    const learnerName = 'Attendance learner ' + run;
    const peerName = 'Attendance peer ' + run;
    const learner = await createEmployee(admin, {
      code: learnerCode,
      name: learnerName,
      email: `${learnerCode.toLowerCase()}@e2e.test`
    });
    const peer = await createEmployee(admin, {
      code: 'ATTEND-PEER-' + run,
      name: peerName,
      email: `attendance-peer-${run.toLowerCase()}@e2e.test`
    });
    await activateAndSignIn(page, learner.token, learnerCode, admin.organizationId);
    await apiCall(admin, 'post', '/employees/activation', { token: peer.token, password });
    const courseId = await createCourse(admin, 'Attendance course ' + run);
    const date = vietnamDate(-1);
    const present = await scheduleSession(admin, courseId, 'Attendance present ' + run, `${date}T09:30:00+07:00`, true);
    const absent = await scheduleSession(
      admin,
      courseId,
      'Attendance absent ' + run,
      `${date}T11:30:00+07:00`,
      true,
      3
    );
    const legacy = await scheduleSession(
      admin,
      courseId,
      'Attendance legacy ' + run,
      `${date}T14:30:00+07:00`,
      true,
      4
    );
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [courseId],
      employeeIds: [learner.employeeId, peer.employeeId],
      message: '',
      sendEmail: false
    });

    await staffPage.context().addCookies((await admin.api.storageState()).cookies);
    const attendancePath = `/courses/${courseId}/attendance`;
    await staffPage.goto(attendancePath);
    const learnerRow = staffPage.getByRole('row').filter({ hasText: learnerName });
    const peerRow = staffPage.getByRole('row').filter({ hasText: peerName });
    const staffCells = learnerRow.getByTestId('attendance-cell');
    await expect(staffCells).toHaveCount(4);
    const studentId = (await staffCells.first().getAttribute('data-student-id'))!;
    const sql = database();
    try {
      await sql`insert into group_attendance (course_id, student_id, lesson_id, is_present)
        values (${courseId}, ${studentId}, ${legacy.id}, null)`;
    } finally {
      await sql.end();
    }
    await staffPage.reload();
    await expect(staffCells.locator('[data-state="not_recorded"]')).toHaveCount(4);
    const presentCell = learnerRow.locator(`[data-testid="attendance-cell"][data-lesson-id="${present.id}"]`);
    const absentCell = learnerRow.locator(`[data-testid="attendance-cell"][data-lesson-id="${absent.id}"]`);
    const peerCell = peerRow.locator(`[data-testid="attendance-cell"][data-lesson-id="${present.id}"]`);
    await presentCell.getByRole('button', { name: /^(Có mặt|Present)$/ }).click();
    await expect(presentCell.locator('[data-state]')).toHaveAttribute('data-state', 'present');
    await absentCell.getByRole('button', { name: /^(Vắng mặt|Absent)$/ }).click();
    await expect(absentCell.locator('[data-state]')).toHaveAttribute('data-state', 'absent');
    await peerCell.getByRole('button', { name: /^(Vắng mặt|Absent)$/ }).click();
    await expect(peerCell.locator('[data-state]')).toHaveAttribute('data-state', 'absent');
    await staffPage.reload();
    await expect(presentCell.locator('[data-state]')).toHaveAttribute('data-state', 'present');
    await expect(absentCell.locator('[data-state]')).toHaveAttribute('data-state', 'absent');
    await expect(peerCell.locator('[data-state]')).toHaveAttribute('data-state', 'absent');
    await expect(staffCells.locator('[data-state="not_recorded"]')).toHaveCount(2);

    await page.goto(attendancePath);
    const cells = page.getByTestId('attendance-cell');
    await expect(cells).toHaveCount(4);
    await expect(page.getByRole('row').filter({ hasText: learnerName })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: peerName })).toHaveCount(0);
    await expect(cells.locator('[data-state="present"]')).toHaveText(/^(Có mặt|Present)$/);
    await expect(cells.locator('[data-state="absent"]')).toHaveText(/^(Vắng mặt|Absent)$/);
    await expect(cells.locator('[data-state="not_recorded"]')).toHaveCount(2);
    await expect(cells.getByRole('button')).toHaveCount(0);
    const { data: projection } = await apiCall<{ data: { canManageAttendance: boolean; attendance: unknown[] } }>(
      { api: page.request, organizationId: admin.organizationId },
      'get',
      `/course/${courseId}`
    );
    expect(projection.canManageAttendance).toBe(false);
    expect(projection.attendance).toHaveLength(3);
    expect(projection.attendance).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ studentId, lessonId: present.id, isPresent: true }),
        expect.objectContaining({ studentId, lessonId: absent.id, isPresent: false }),
        expect.objectContaining({ studentId, lessonId: legacy.id, isPresent: null })
      ])
    );
  } finally {
    await staffPage.close();
    await admin.api.dispose();
  }
});

test('L&D reviews and records only selected unmarked live-session learners, with atomic conflict rejection', async ({
  page,
  browser
}, testInfo) => {
  test.setTimeout(150_000);
  const run = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const staffPage = await browser.newPage({ baseURL: BASE_URL, viewport: { width: 390, height: 844 } });

  try {
    const staffCode = `BULK-LND-${run}`;
    const staff = await createEmployee(admin, {
      code: staffCode,
      name: `Attendance L&D ${run}`,
      email: `${staffCode.toLowerCase()}@e2e.test`,
      roles: ['LND']
    });
    await activateAndSignIn(staffPage, staff.token, staffCode, admin.organizationId, '/courses');
    const facilitator = { api: staffPage.request, organizationId: admin.organizationId };
    const learners = [];
    for (const label of ['A', 'B', 'C', 'D']) {
      const code = `BULK-${label}-${run}`;
      const name = `Attendance learner ${label} ${run}`;
      const learner = await createEmployee(admin, { code, name, email: `${code.toLowerCase()}@e2e.test` });
      learners.push({ ...learner, code, name });
    }
    await activateAndSignIn(page, learners[0].token, learners[0].code, admin.organizationId);
    for (const learner of learners.slice(1)) {
      await apiCall(admin, 'post', '/employees/activation', { token: learner.token, password });
    }

    const courseId = await createCourse(facilitator, `Selected attendance ${run}`);
    const ended = await scheduleSession(facilitator, courseId, `Ended training ${run}`, `${vietnamDate(-1)}T09:30:00+07:00`, true);
    const raceLesson = await scheduleSession(facilitator, courseId, `Concurrent attendance ${run}`, `${vietnamDate(-1)}T13:30:00+07:00`, true, 3);
    const upcoming = await scheduleSession(facilitator, courseId, `Upcoming training ${run}`, `${vietnamDate(2)}T09:30:00+07:00`, true, 4);
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [courseId],
      employeeIds: learners.map((learner) => learner.employeeId),
      message: '',
      sendEmail: false
    });

    const readCourse = async () => {
      const { data } = await apiCall<{
        data: {
          group: { members: { id: string; profile: { fullname: string } | null }[] };
          attendance: { studentId: string; lessonId: string; isPresent: boolean | null }[];
        };
      }>(facilitator, 'get', `/course/${courseId}`);
      return data;
    };
    const readMarks = async (lessonId = ended.id) => (await readCourse()).attendance.filter((record) => record.lessonId === lessonId);
    const initialCourse = await readCourse();
    const studentIds = learners.map((learner) => initialCourse.group.members.find((member) => member.profile?.fullname === learner.name)?.id);
    expect(studentIds.every(Boolean)).toBe(true);
    const [firstId, secondId, thirdId, fourthId] = studentIds as string[];
    const endpoint = `/proxy/course/${courseId}/attendance/present-selection`;
    const headers = { 'cio-org-id': admin.organizationId };
    const denied = await page.request.post(endpoint, { headers, data: { lessonId: ended.id, studentIds: [firstId] } });
    expect(denied.status()).toBe(403);
    const future = await staffPage.request.post(endpoint, { headers, data: { lessonId: upcoming.id, studentIds: [firstId] } });
    expect(future.status()).toBe(404);
    expect(await readMarks(upcoming.id)).toEqual([]);

    const attendancePath = `/courses/${courseId}/attendance`;
    const focusedPath = `${attendancePath}?lessonId=${ended.id}`;
    const toggle = staffPage.getByTestId('attendance-selection-toggle');
    await staffPage.goto(`${attendancePath}?lessonId=${upcoming.id}`);
    await expect(staffPage.getByTestId('attendance-lesson-filter')).toContainText(upcoming.title);
    await expect(toggle).toHaveCount(0);
    await staffPage.goto(focusedPath);
    await expect(staffPage.getByTestId('attendance-lesson-filter')).toContainText(ended.title);
    await expect(staffPage.getByTestId('attendance-cell')).toHaveCount(4);
    expect(await readMarks()).toEqual([]);
    const checkbox = (index: number) => staffPage.getByRole('checkbox', { name: new RegExp(learners[index].name) });
    const reviewAction = staffPage.getByTestId('attendance-selection-review');
    const confirm = staffPage.getByTestId('attendance-selection-confirm');
    const dialog = staffPage.getByRole('dialog');
    const reviewNames = staffPage.getByTestId('attendance-selection-names');
    const cell = (id: string) => staffPage.locator(`[data-testid="attendance-cell"][data-student-id="${id}"] [data-state]`);
    const feedback = staffPage.getByTestId('attendance-selection-feedback');

    await expect(staffPage.getByRole('checkbox')).toHaveCount(0);
    await toggle.click();
    await expect(staffPage.getByRole('checkbox')).toHaveCount(4);
    await checkbox(0).focus();
    await checkbox(0).press('Space');
    await expect(checkbox(0)).toHaveAttribute('aria-checked', 'true');
    const search = staffPage.getByTestId('attendance-student-search').getByRole('textbox');
    await search.fill(learners[2].name);
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(reviewAction).toHaveCount(0);
    await search.clear();
    await toggle.click();
    await expect(checkbox(0)).toHaveAttribute('aria-checked', 'false');
    await checkbox(0).click();
    await checkbox(1).click();
    await reviewAction.click();
    await expect(dialog).toBeVisible();
    await expect(reviewNames.getByRole('listitem')).toHaveCount(2);
    await expect(reviewNames).toContainText(learners[0].name);
    await expect(reviewNames).toContainText(learners[1].name);
    await expect(dialog).toContainText(ended.title);
    await expect(dialog).toContainText(/chỉ ghi nhận điểm danh|records attendance only/);
    expect(await readMarks()).toEqual([]);
    await dialog.getByRole('button', { name: /^(Hủy|Cancel)$/ }).click();
    await expect(dialog).toHaveCount(0);
    await expect(reviewAction).toBeFocused();
    expect(await readMarks()).toEqual([]);

    await reviewAction.click();
    await apiCall(admin, 'post', `/course/${courseId}/attendance`, {
      courseId, lessonId: ended.id, studentId: secondId, isPresent: false
    });
    const conflictResponse = staffPage.waitForResponse((response) => new URL(response.url()).pathname.endsWith('/attendance/present-selection'));
    await confirm.click();
    const conflict = await conflictResponse;
    expect(conflict.status()).toBe(409);
    expect(await conflict.json()).toMatchObject({ success: false, code: 'CONFLICT' });
    await expect(feedback).toContainText(/Điểm danh đã thay đổi|Attendance has changed/);
    await expect(cell(firstId)).toHaveAttribute('data-state', 'not_recorded');
    await expect(cell(secondId)).toHaveAttribute('data-state', 'absent');
    expect(await readMarks()).toEqual([expect.objectContaining({ studentId: secondId, isPresent: false })]);

    await toggle.click();
    await expect(checkbox(1)).toHaveCount(0);
    await checkbox(0).click();
    await checkbox(2).click();
    await reviewAction.click();
    await expect(reviewNames.getByRole('listitem')).toHaveCount(2);
    await expect(reviewNames).toContainText(learners[0].name);
    await expect(reviewNames).toContainText(learners[2].name);
    await expect(reviewNames).not.toContainText(learners[3].name);
    expect(await readMarks()).toHaveLength(1);

    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      await staffPage.setViewportSize(viewport);
      await expect(confirm).toBeInViewport();
      await expect(dialog.getByRole('button', { name: /^(Hủy|Cancel)$/ })).toBeInViewport();
      expect(await staffPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width + 1);
      if (process.env.MP_UX_SCREENSHOTS) {
        await staffPage.screenshot({ path: testInfo.outputPath(`attendance-review-${viewport.width}.png`) });
      }
    }

    const successResponse = staffPage.waitForResponse((response) => new URL(response.url()).pathname.endsWith('/attendance/present-selection'));
    await confirm.click();
    expect((await successResponse).status()).toBe(201);
    await expect(feedback).toContainText(/Đã ghi nhận có mặt cho 2 học viên|Recorded 2 learners as present/);
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(cell(firstId)).toHaveAttribute('data-state', 'present');
    await expect(cell(thirdId)).toHaveAttribute('data-state', 'present');
    await expect(cell(secondId)).toHaveAttribute('data-state', 'absent');
    await expect(cell(fourthId)).toHaveAttribute('data-state', 'not_recorded');
    await staffPage.reload();
    await expect(cell(firstId)).toHaveAttribute('data-state', 'present');
    await expect(cell(thirdId)).toHaveAttribute('data-state', 'present');
    await expect(cell(secondId)).toHaveAttribute('data-state', 'absent');
    await expect(cell(fourthId)).toHaveAttribute('data-state', 'not_recorded');
    const records = await readMarks();
    expect(records).toHaveLength(3);
    expect(records).toEqual(expect.arrayContaining([
      expect.objectContaining({ studentId: firstId, isPresent: true }),
      expect.objectContaining({ studentId: thirdId, isPresent: true }),
      expect.objectContaining({ studentId: secondId, isPresent: false })
    ]));
    expect(records.some((record) => record.studentId === fourthId)).toBe(false);

    const [batch, single] = await Promise.all([
      staffPage.request.post(endpoint, { headers, data: { lessonId: raceLesson.id, studentIds: [firstId, secondId] } }),
      admin.api.post(`/proxy/course/${courseId}/attendance`, {
        headers, data: { courseId, lessonId: raceLesson.id, studentId: secondId, isPresent: false }
      })
    ]);
    expect(single.status()).toBe(201);
    expect([201, 409]).toContain(batch.status());
    const raceMarks = await readMarks(raceLesson.id);
    expect(raceMarks.filter((record) => record.studentId === secondId)).toEqual([
      expect.objectContaining({ studentId: secondId, isPresent: false })
    ]);
    expect(raceMarks).toHaveLength(batch.status() === 201 ? 2 : 1);
    if (batch.status() === 201) {
      expect(raceMarks).toContainEqual(expect.objectContaining({ studentId: firstId, isPresent: true }));
    } else {
      expect(await batch.json()).toMatchObject({ success: false, code: 'CONFLICT' });
      expect(raceMarks.some((record) => record.studentId === firstId)).toBe(false);
    }
  } finally {
    await staffPage.close();
    await admin.api.dispose();
  }
});
