import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, signInAdmin, type AdminSession } from '../helpers/mp';

const password = 'E2e-waitlist-password-1';
const meetingHost = 'meet.example.invalid';

type Response = 'attending' | 'waiting' | 'unable' | null;
type Rsvp = { startsAt: string; revision: string; response: Response; capacity: number | null; fullyBooked: boolean };

async function activateAndSignIn(page: Page, token: string, code: string, destination = '/lms') {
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
}

function update(session: Rsvp, response: Response) {
  const { startsAt, revision } = session;
  return { startsAt, revision, response };
}

async function readRsvp(session: AdminSession, path: string) {
  const { data } = await apiCall<{ data: Rsvp }>(session, 'get', path);
  return data;
}

async function submit(page: Page, path: string, session: Rsvp, response: Response) {
  const control = page.getByTestId(`live-session-rsvp-${response ?? 'clear'}`);
  const [result] = await Promise.all([
    page.waitForResponse(
      (result) => new URL(result.url()).pathname === `/proxy${path}` && result.request().method() === 'PUT'
    ),
    control.click()
  ]);
  expect(result.request().postDataJSON()).toEqual(update(session, response));
  return result;
}

async function respond(page: Page, path: string, session: Rsvp, response: Response, fullyBooked = true) {
  const result = await submit(page, path, session, response);
  expect(result.status(), await result.text()).toBe(200);
  const expected = { ...session, response, fullyBooked };
  expect(await result.json()).toEqual({ success: true, data: expected });
  await expect(page.getByTestId('live-session-rsvp-attending')).toHaveAttribute('aria-pressed', String(response === 'attending'));
  if (response === 'waiting') {
    await expect(page.getByTestId('live-session-rsvp-waiting')).toHaveAttribute('aria-pressed', 'true');
  }
  return expected;
}

async function openRsvp(page: Page, path: string, navigate: () => Promise<unknown>) {
  const [result] = await Promise.all([
    page.waitForResponse(
      (result) => new URL(result.url()).pathname === `/proxy${path}` && result.request().method() === 'GET'
    ),
    navigate()
  ]);
  expect(result.status(), await result.text()).toBe(200);
  expect(result.headers()['cache-control']).toBe('private, no-store');
  const { data } = (await result.json()) as { data: Rsvp };
  await expect(page.getByTestId('live-session-rsvp-attending')).toHaveAttribute('aria-pressed', String(data.response === 'attending'));
  if (data.response === 'waiting') {
    await expect(page.getByTestId('live-session-rsvp-waiting')).toHaveAttribute('aria-pressed', 'true');
  }
  return data;
}

async function expectNoAttendance(staff: AdminSession, courseId: string, lessonId: string) {
  const { data } = await apiCall<{ data: { canManageAttendance: boolean; attendance: { lessonId: string }[] } }>(
    staff,
    'get',
    `/course/${courseId}`
  );
  expect(data.canManageAttendance).toBe(true);
  expect(data.attendance.filter((entry) => entry.lessonId === lessonId)).toEqual([]);
}

test('one-seat live training waitlist promotes eligible learners in FIFO order and resets on session changes', async ({
  page,
  browser
}) => {
  test.setTimeout(240_000);
  const run = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const staffPage = await browser.newPage({ baseURL: BASE_URL });
  const firstWaiterPage = await browser.newPage({ baseURL: BASE_URL });
  const secondWaiterPage = await browser.newPage({ baseURL: BASE_URL });
  const outsiderPage = await browser.newPage({ baseURL: BASE_URL });
  const meetingRequests: string[] = [];

  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await firstWaiterPage.setViewportSize({ width: 390, height: 844 });
    await staffPage.setViewportSize({ width: 390, height: 844 });
    for (const actor of [page, firstWaiterPage, secondWaiterPage, outsiderPage, staffPage]) {
      actor.context().on('request', (request) => {
        if (new URL(request.url()).hostname === meetingHost) meetingRequests.push(request.url());
      });
    }

    const actors = [
      { page: staffPage, code: `WL-LND-${run}`, name: `Waitlist L&D ${run}`, roles: ['LND'] as ('LND')[] },
      { page, code: `WL-HOLDER-${run}`, name: `Waitlist holder ${run}`, roles: [] },
      { page: firstWaiterPage, code: `WL-FIRST-${run}`, name: `Waitlist first ${run}`, roles: [] },
      { page: secondWaiterPage, code: `WL-SECOND-${run}`, name: `Waitlist second ${run}`, roles: [] },
      { page: outsiderPage, code: `WL-OUT-${run}`, name: `Waitlist outsider ${run}`, roles: [] }
    ];
    const employeeIds: string[] = [];
    for (const actor of actors) {
      const employee = await createEmployee(admin, {
        code: actor.code,
        name: actor.name,
        email: `${actor.code.toLowerCase()}@e2e.test`,
        roles: actor.roles
      });
      await activateAndSignIn(actor.page, employee.token, actor.code, actor.page === staffPage ? '/courses' : '/lms');
      employeeIds.push(employee.employeeId);
    }

    const organizationId = admin.organizationId;
    const headers = { 'cio-org-id': organizationId };
    const staff = { api: staffPage.request, organizationId };
    const holder = { api: page.request, organizationId };
    const first = { api: firstWaiterPage.request, organizationId };
    const second = { api: secondWaiterPage.request, organizationId };
    const courseId = await createCourse(staff, `Waitlist course ${run}`);
    const lessonTitle = `Waitlist live session ${run}`;
    const { data: lesson } = await apiCall<{ data: { id: string } }>(staff, 'post', `/course/${courseId}/lesson`, {
      title: lessonTitle,
      courseId,
      order: 2,
      isUnlocked: true,
      note: '<p>Synthetic waitlist session</p>'
    });
    const lessonPath = `/course/${courseId}/lesson/${lesson.id}`;
    const lessonHref = `/courses/${courseId}/lessons/${lesson.id}`;
    const rsvpPath = `${lessonPath}/rsvp`;
    const proxyPath = `/proxy${rsvpPath}`;
    const callUrl = `https://${meetingHost}/${lesson.id}`;
    const startsAt = new Date(Date.now() + 3 * 86_400_000).toISOString();
    await apiCall(staff, 'put', lessonPath, {
      callUrl,
      lessonAt: startsAt,
      sessionDurationMinutes: 60,
      sessionConfirmationCapacity: 1
    });
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [courseId],
      employeeIds: employeeIds.slice(1, 4),
      message: '',
      sendEmail: false
    });

    await page.goto('/lms/agenda');
    const agendaItem = page.getByTestId('agenda-item-session').filter({ hasText: lessonTitle });
    await expect(agendaItem).toHaveAttribute('href', lessonHref);
    const initial = await openRsvp(page, rsvpPath, () => agendaItem.click());
    expect(initial).toEqual({
      startsAt: expect.stringMatching(/\.\d{6}Z$/),
      revision: expect.any(String),
      response: null,
      capacity: 1,
      fullyBooked: false
    });
    expect(Date.parse(initial.startsAt)).toBe(Date.parse(startsAt));
    await expect(page.getByTestId('live-session-rsvp-waiting')).toHaveCount(0);
    expect(await openRsvp(firstWaiterPage, rsvpPath, () => firstWaiterPage.goto(lessonHref))).toEqual(initial);
    const booked = await respond(page, rsvpPath, initial, 'attending');

    const fullConflict = await submit(firstWaiterPage, rsvpPath, initial, 'attending');
    expect(fullConflict.status(), await fullConflict.text()).toBe(409);
    expect(await fullConflict.json()).toMatchObject({ code: 'LIVE_TRAINING_FULL' });
    await expect(firstWaiterPage.getByTestId('live-session-rsvp-waiting')).toBeEnabled();
    await expect(firstWaiterPage.getByTestId('live-session-rsvp').getByRole('alert')).toBeVisible();
    await expect(firstWaiterPage.getByTestId('live-session-rsvp-attending')).toBeDisabled();
    await expect(firstWaiterPage.getByTestId('live-session-rsvp')).toContainText(
      /Nếu có chỗ trống, hệ thống sẽ tự giữ chỗ cho bạn|If a place becomes available, the system will automatically reserve it for you/
    );
    const full = { ...initial, fullyBooked: true };
    const waiting = await respond(firstWaiterPage, rsvpPath, full, 'waiting');
    expect(await openRsvp(secondWaiterPage, rsvpPath, () => secondWaiterPage.goto(lessonHref))).toEqual(full);
    await respond(secondWaiterPage, rsvpPath, full, 'waiting');
    await respond(firstWaiterPage, rsvpPath, waiting, 'waiting');

    for (const learner of [first, second]) {
      const bypass = await learner.api.put(proxyPath, { headers, data: update(waiting, 'attending') });
      expect(bypass.status(), await bypass.text()).toBe(409);
      expect(await bypass.json()).toMatchObject({ code: 'LIVE_TRAINING_FULL' });
      expect(await readRsvp(learner, rsvpPath)).toEqual(waiting);
      const { data } = await apiCall<{ data: { callUrl: string } }>(learner, 'get', lessonPath);
      expect(data.callUrl).toBe(callUrl);
    }
    const denied = await outsiderPage.request.put(proxyPath, { headers, data: update(waiting, 'waiting') });
    expect(denied.status(), await denied.text()).toBe(404);
    expect(await denied.json()).not.toHaveProperty('data');
    expect((await outsiderPage.request.get(proxyPath, { headers })).status()).toBe(404);
    expect(await readRsvp(holder, rsvpPath)).toEqual(booked);
    await expectNoAttendance(staff, courseId, lesson.id);

    await staffPage.goto('/live-training', { timeout: 30_000 });
    const row = staffPage.getByTestId('live-training-schedule').getByRole('listitem').filter({ hasText: lessonTitle });
    await expect(row).toBeVisible({ timeout: 20_000 });
    await expect(row.getByTestId('live-training-rsvp-counts')).toContainText(/Đang chờ chỗ: 2|Waiting: 2/);
    const [rosterResponse] = await Promise.all([
      staffPage.waitForResponse((result) => new URL(result.url()).pathname === '/proxy/organization/live-training/roster'),
      row.getByTestId('live-training-roster-open').click()
    ]);
    expect(rosterResponse.status(), await rosterResponse.text()).toBe(200);
    const roster = await rosterResponse.json();
    expect(roster.data.counts).toEqual({ attending: 1, waiting: 2, unable: 0, noResponse: 0 });
    expect(roster.data.rows).toEqual(expect.arrayContaining([
      { name: actors[1].name, employeeCode: actors[1].code, status: 'attending' },
      { name: actors[2].name, employeeCode: actors[2].code, status: 'waiting' },
      { name: actors[3].name, employeeCode: actors[3].code, status: 'waiting' }
    ]));
    expect(roster.data.rows).toHaveLength(3);
    const rosterUrl = new URL(rosterResponse.url());
    expect((await firstWaiterPage.request.get(rosterUrl.pathname + rosterUrl.search, { headers })).status()).toBe(403);
    const sheet = staffPage.getByTestId('live-training-roster');
    await sheet.getByTestId('live-training-roster-filter-waiting').click();
    await expect(sheet.getByRole('listitem')).toHaveCount(2);
    await expect(sheet.getByText(actors[2].code, { exact: true })).toBeVisible();
    await expect(sheet.getByText(actors[3].code, { exact: true })).toBeVisible();
    await expect(sheet.getByText(actors[1].code, { exact: true })).toHaveCount(0);
    const bounds = await sheet.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(391);
    await staffPage.keyboard.press('Escape');

    await respond(page, rsvpPath, booked, null);
    expect(await readRsvp(first, rsvpPath)).toEqual(booked);
    expect(await readRsvp(second, rsvpPath)).toEqual(waiting);
    expect(await openRsvp(firstWaiterPage, rsvpPath, () => firstWaiterPage.getByTestId('live-session-rsvp-refresh').click())).toEqual(booked);
    await expect(firstWaiterPage.getByTestId('live-session-rsvp-waiting')).toHaveCount(0);
    await respond(firstWaiterPage, rsvpPath, booked, 'unable');
    expect(await openRsvp(secondWaiterPage, rsvpPath, () => secondWaiterPage.getByTestId('live-session-rsvp-refresh').click())).toEqual(booked);
    await expectNoAttendance(staff, courseId, lesson.id);

    await respond(page, rsvpPath, full, 'waiting');
    await expect(page.getByTestId('live-session-rsvp-clear')).toHaveText(/Rời danh sách chờ|Leave waitlist/);
    await respond(page, rsvpPath, waiting, null);
    await respond(secondWaiterPage, rsvpPath, booked, null, false);
    expect(await readRsvp(holder, rsvpPath)).toEqual(initial);
    expect(await readRsvp(first, rsvpPath)).toEqual({ ...initial, response: 'unable' });

    const unavailable = await submit(page, rsvpPath, full, 'waiting');
    expect(unavailable.status(), await unavailable.text()).toBe(409);
    expect(await unavailable.json()).toMatchObject({ code: 'LIVE_TRAINING_WAITLIST_UNAVAILABLE' });
    await expect(page.getByTestId('live-session-rsvp').getByRole('alert')).toBeVisible();
    await expect(page.getByTestId('live-session-rsvp-waiting')).toHaveCount(0);
    await expect(page.getByTestId('live-session-rsvp-attending')).toBeEnabled();
    await respond(page, rsvpPath, initial, 'attending');
    expect(await openRsvp(firstWaiterPage, rsvpPath, () => firstWaiterPage.reload())).toEqual({ ...full, response: 'unable' });
    await respond(firstWaiterPage, rsvpPath, full, 'waiting');

    const movedAt = new Date(Date.parse(startsAt) + 86_400_000).toISOString();
    await apiCall(staff, 'put', lessonPath, { lessonAt: movedAt });
    const stale = await submit(firstWaiterPage, rsvpPath, waiting, null);
    expect(stale.status(), await stale.text()).toBe(409);
    await expect(firstWaiterPage.getByTestId('live-session-rsvp').getByRole('alert')).toBeVisible();
    await expect(firstWaiterPage.getByTestId('live-session-rsvp-waiting')).toHaveCount(0);
    const moved = await openRsvp(firstWaiterPage, rsvpPath, () => firstWaiterPage.getByRole('button', { name: /Làm mới bài học|Refresh lesson/ }).click());
    expect(moved.revision).not.toBe(initial.revision);
    expect(Date.parse(moved.startsAt)).toBe(Date.parse(movedAt));
    expect(moved).toEqual({ ...initial, revision: moved.revision, startsAt: moved.startsAt });
    expect(await readRsvp(holder, rsvpPath)).toEqual(moved);
    await respond(firstWaiterPage, rsvpPath, moved, 'attending');
    const delayed = await firstWaiterPage.request.put(proxyPath, { headers, data: update(waiting, 'waiting') });
    expect(delayed.status(), await delayed.text()).toBe(409);
    expect(await readRsvp(first, rsvpPath)).toEqual({ ...moved, response: 'attending', fullyBooked: true });

    const movedFull = { ...moved, fullyBooked: true };
    expect(await openRsvp(secondWaiterPage, rsvpPath, () => secondWaiterPage.reload())).toEqual(movedFull);
    await respond(secondWaiterPage, rsvpPath, movedFull, 'waiting');
    await apiCall(staff, 'put', lessonPath, { sessionConfirmationCapacity: 2 });
    expect(await readRsvp(second, rsvpPath)).toEqual({ ...moved, capacity: 2, response: 'attending', fullyBooked: true });
    await apiCall(staff, 'put', lessonPath, { sessionConfirmationCapacity: null });
    expect(await openRsvp(page, rsvpPath, () => page.reload())).toEqual({ ...moved, capacity: null });
    await expect(page.getByTestId('live-session-rsvp-waiting')).toHaveCount(0);

    await apiCall(staff, 'put', lessonPath, { lessonAt: new Date(Date.now() - 10 * 60_000).toISOString() });
    for (const actor of [page, firstWaiterPage, secondWaiterPage]) {
      await actor.reload();
      await expect(actor.getByRole('link').and(actor.locator(`a[href="${callUrl}"]`))).toBeVisible();
      await expect(actor.getByTestId('live-session-rsvp')).toHaveCount(0);
    }
    await expectNoAttendance(staff, courseId, lesson.id);
    expect(meetingRequests).toEqual([]);
  } finally {
    await outsiderPage.close();
    await secondWaiterPage.close();
    await firstWaiterPage.close();
    await staffPage.close();
    await admin.api.dispose();
  }
});
