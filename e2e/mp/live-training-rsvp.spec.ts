import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, signInAdmin, type AdminSession } from '../helpers/mp';

const password = 'E2e-rsvp-password-1';
const meetingHost = 'meet.example.invalid';

type RsvpUpdate = { startsAt: string; revision: string; response: 'attending' | 'unable' | null };
type Rsvp = RsvpUpdate & { capacity: number | null; fullyBooked: boolean };
type RsvpCounts = { attending: number; unable: number; noResponse: number };
type RosterRow = { name: string; employeeCode: string; status: 'attending' | 'unable' | 'no-response' };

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

async function readRsvp(session: AdminSession, path: string) {
  const { data } = await apiCall<{ data: Rsvp }>(session, 'get', path);
  return data;
}

function rsvpUpdate(session: Rsvp, response = session.response): RsvpUpdate {
  const { startsAt, revision } = session;
  return { startsAt, revision, response };
}

async function expectDenied(
  api: APIRequestContext,
  proxyPath: string,
  organizationId: string,
  data: Rsvp,
  status: number,
  code?: string
) {
  const headers = { 'cio-org-id': organizationId };
  const read = await api.get(proxyPath, { headers });
  expect(read.status(), await read.text()).toBe(status);
  const write = await api.put(proxyPath, { headers, data: rsvpUpdate(data) });
  expect(write.status(), await write.text()).toBe(status);
  if (code) {
    for (const result of [read, write]) {
      const body = await result.json();
      expect(body).toMatchObject({ success: false, code });
      expect(body).not.toHaveProperty('data');
    }
  }
}

async function openRsvp(page: Page, proxyPath: string, durationMinutes: number, navigate: () => Promise<unknown>) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) => new URL(response.url()).pathname === proxyPath && response.request().method() === 'GET'
    ),
    navigate()
  ]);
  expect(response.status()).toBe(200);
  expect(response.headers()['cache-control']).toBe('private, no-store');
  const { data } = (await response.json()) as { data: Rsvp };
  await expect(page.getByTestId('live-session-rsvp')).toBeVisible();
  const times = page.getByTestId('live-session-rsvp-window').locator('time');
  const start = new Date(data.startsAt);
  const end = new Date(start.getTime() + durationMinutes * 60_000);
  await expect(times).toHaveCount(2);
  await expect(times.first()).toBeVisible();
  await expect(times.first()).toHaveAttribute('datetime', start.toISOString());
  await expect(times.last()).toBeVisible();
  await expect(times.last()).toHaveAttribute('datetime', end.toISOString());
  return data;
}

async function submitResponse(page: Page, proxyPath: string, session: Rsvp, response: Rsvp['response']) {
  const control = page.getByTestId(`live-session-rsvp-${response ?? 'clear'}`);
  const [saved] = await Promise.all([
    page.waitForResponse(
      (result) => new URL(result.url()).pathname === proxyPath && result.request().method() === 'PUT'
    ),
    control.click()
  ]);
  expect(saved.request().postDataJSON()).toEqual(rsvpUpdate(session, response));
  return saved;
}

async function respond(
  page: Page,
  proxyPath: string,
  session: Rsvp,
  response: Rsvp['response'],
  fullyBooked = session.fullyBooked
) {
  const saved = await submitResponse(page, proxyPath, session, response);
  expect(saved.status(), await saved.text()).toBe(200);
  const data = { ...session, response, fullyBooked };
  expect(await saved.json()).toEqual({ success: true, data });
  await expectSelection(page, response);
  return data;
}

async function expectSelection(page: Page, response: Rsvp['response']) {
  await expect(page.getByTestId('live-session-rsvp-attending')).toHaveAttribute(
    'aria-pressed',
    String(response === 'attending')
  );
  await expect(page.getByTestId('live-session-rsvp-unable')).toHaveAttribute(
    'aria-pressed',
    String(response === 'unable')
  );
  const clear = page.getByTestId('live-session-rsvp-clear');
  if (response === null) {
    await expect(clear).toBeDisabled();
  } else {
    await expect(clear).toBeEnabled();
  }
}

async function expectScheduleCounts(
  page: Page,
  lessonId: string,
  lessonTitle: string,
  startsAt: string,
  counts: RsvpCounts | null,
  capacity: number | null = null,
  navigate = () => page.getByRole('button', { name: /^(Làm mới lịch|Refresh schedule)$/ }).click()
) {
  const [response] = await Promise.all([
    page.waitForResponse((response) => new URL(response.url()).pathname === '/proxy/organization/live-training'),
    navigate()
  ]);
  expect(response.status(), await response.text()).toBe(200);
  const { data } = await response.json();
  const session = data.find((item: { lessonId: string }) => item.lessonId === lessonId);
  expect(session).toMatchObject({
    lessonId,
    lessonTitle,
    startsAt,
    rsvpCounts: counts,
    sessionConfirmationCapacity: capacity
  });
  expect(session).not.toHaveProperty('callUrl');

  const row = page.getByTestId('live-training-schedule').getByRole('listitem').filter({ hasText: lessonTitle });
  await expect(row).toBeVisible();
  await expect(row.locator('time').first()).toHaveAttribute('datetime', startsAt);
  const chips = row.getByTestId('live-training-rsvp-counts');
  if (counts === null) {
    await expect(chips).toHaveCount(0);
  } else {
    const attending = capacity === null ? `${counts.attending}` : `${counts.attending}/${capacity}`;
    await expect(chips.getByText(new RegExp(`^(Sẽ tham gia|Will attend): ${attending}$`))).toBeVisible();
    await expect(
      chips.getByText(new RegExp(`^(Không thể tham gia|Unable to attend): ${counts.unable}$`))
    ).toBeVisible();
    await expect(chips.getByText(new RegExp(`^(Chưa phản hồi|No response): ${counts.noResponse}$`))).toBeVisible();
  }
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

async function expectRosterRows(sheet: Locator, expectedRows: RosterRow[]) {
  const labels = {
    attending: /Sẽ tham gia|Will attend/,
    unable: /Không thể tham gia|Unable to attend/,
    'no-response': /Chưa phản hồi|No response/
  };
  const rows = sheet.getByRole('listitem');
  await expect(rows).toHaveCount(expectedRows.length);
  for (const expectedRow of expectedRows) {
    const row = rows.filter({ hasText: expectedRow.employeeCode });
    await expect(row.getByText(expectedRow.name, { exact: true })).toBeVisible();
    await expect(row.getByText(expectedRow.employeeCode, { exact: true })).toBeVisible();
    await expect(row).toContainText(labels[expectedRow.status]);
  }
}

async function openRoster(page: Page, lessonTitle: string, expectedRows: RosterRow[]) {
  const row = page.getByTestId('live-training-schedule').getByRole('listitem').filter({ hasText: lessonTitle });
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/proxy/organization/live-training/roster' &&
        response.request().method() === 'GET'
    ),
    row.getByTestId('live-training-roster-open').click()
  ]);
  expect(response.status(), await response.text()).toBe(200);
  expect(response.headers()['cache-control']).toBe('private, no-store');
  const body = await response.json();
  expect(body.success).toBe(true);
  expect(body.data.rows).toHaveLength(expectedRows.length);
  for (const expectedRow of expectedRows) {
    expect(body.data.rows).toContainEqual(expectedRow);
  }
  const sheet = page.getByTestId('live-training-roster');
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText(lessonTitle, { exact: true })).toBeVisible();
  await expectRosterRows(sheet, expectedRows);
  return new URL(response.url());
}

async function closeRoster(page: Page) {
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('live-training-roster')).toBeHidden();
}

test('mobile learner RSVP is private, counted by L&D, independent of attendance and invalidated by interval changes', async ({
  page,
  browser,
  request
}) => {
  test.setTimeout(180_000);
  const run = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const staffPage = await browser.newPage({ baseURL: BASE_URL });
  const peerPage = await browser.newPage({ baseURL: BASE_URL });
  const outsiderPage = await browser.newPage({ baseURL: BASE_URL });
  const meetingRequests: string[] = [];

  try {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const actor of [page, staffPage, peerPage, outsiderPage]) {
      actor.context().on('request', (request) => {
        if (new URL(request.url()).hostname === meetingHost) meetingRequests.push(request.url());
      });
    }

    const staffCode = 'RSVP-LND-' + run;
    const learnerCode = 'RSVP-LEARN-' + run;
    const peerCode = 'RSVP-PEER-' + run;
    const outsiderCode = 'RSVP-OUT-' + run;
    const staff = await createEmployee(admin, {
      code: staffCode,
      name: 'RSVP L&D ' + run,
      email: `${staffCode.toLowerCase()}@e2e.test`,
      roles: ['LND']
    });
    const learner = await createEmployee(admin, {
      code: learnerCode,
      name: 'RSVP learner ' + run,
      email: `${learnerCode.toLowerCase()}@e2e.test`
    });
    const peer = await createEmployee(admin, {
      code: peerCode,
      name: 'RSVP peer ' + run,
      email: `${peerCode.toLowerCase()}@e2e.test`
    });
    const outsider = await createEmployee(admin, {
      code: outsiderCode,
      name: 'RSVP nonmember ' + run,
      email: `${outsiderCode.toLowerCase()}@e2e.test`
    });
    await activateAndSignIn(staffPage, staff.token, staffCode, '/courses');
    await activateAndSignIn(page, learner.token, learnerCode);
    await activateAndSignIn(peerPage, peer.token, peerCode);
    await activateAndSignIn(outsiderPage, outsider.token, outsiderCode);

    const organizationId = admin.organizationId;
    const lnd = { api: staffPage.request, organizationId };
    const learnerSession = { api: page.request, organizationId };
    const peerSession = { api: peerPage.request, organizationId };
    const headers = { 'cio-org-id': organizationId };
    const courseId = await createCourse(lnd, 'RSVP training course ' + run);
    const otherCourseId = await createCourse(lnd, 'RSVP other course ' + run);
    const lessonTitle = 'RSVP live session ' + run;
    const { data: lesson } = await apiCall<{ data: { id: string } }>(lnd, 'post', `/course/${courseId}/lesson`, {
      title: lessonTitle,
      courseId,
      order: 2,
      isUnlocked: true,
      note: '<p>Synthetic live training session</p>'
    });
    const lessonPath = `/course/${courseId}/lesson/${lesson.id}`;
    const lessonHref = `/courses/${courseId}/lessons/${lesson.id}`;
    const rsvpPath = `${lessonPath}/rsvp`;
    const proxyPath = `/proxy${rsvpPath}`;
    const startsAt = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const { data: scheduled } = await apiCall<{ data: { sessionDurationMinutes: number | null } }>(
      lnd,
      'put',
      lessonPath,
      {
        callUrl: `https://${meetingHost}/${lesson.id}`,
        lessonAt: startsAt,
        sessionDurationMinutes: null
      }
    );
    expect(scheduled.sessionDurationMinutes).toBeNull();
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [courseId, otherCourseId],
      employeeIds: [learner.employeeId, peer.employeeId],
      message: '',
      sendEmail: false
    });

    const initial = await openRsvp(page, proxyPath, 60, () => page.goto(lessonHref));
    expect(initial).toEqual({
      startsAt: expect.stringMatching(/\.\d{6}Z$/),
      revision: expect.any(String),
      response: null,
      capacity: null,
      fullyBooked: false
    });
    expect(Date.parse(initial.startsAt)).toBe(Date.parse(startsAt));
    await expectSelection(page, null);
    await expectNoAttendance(lnd, courseId, lesson.id);

    const menu = staffPage.getByTestId('org-nav-live-training');
    await expect(menu).toBeVisible();
    await expectScheduleCounts(
      staffPage,
      lesson.id,
      lessonTitle,
      startsAt,
      { attending: 0, unable: 0, noResponse: 2 },
      null,
      () => menu.click()
    );
    await expect(staffPage).toHaveURL('/live-training');

    const originalAttending = await respond(page, proxyPath, initial, 'attending');
    expect(await openRsvp(page, proxyPath, 60, () => page.reload())).toEqual(originalAttending);
    await expectSelection(page, 'attending');
    await expectScheduleCounts(staffPage, lesson.id, lessonTitle, startsAt, { attending: 1, unable: 0, noResponse: 1 });
    await expectNoAttendance(lnd, courseId, lesson.id);

    const { data: equivalent } = await apiCall<{ data: { sessionDurationMinutes: number | null } }>(
      lnd,
      'put',
      lessonPath,
      {
        sessionDurationMinutes: 60
      }
    );
    expect(equivalent.sessionDurationMinutes).toBe(60);
    expect(await openRsvp(page, proxyPath, 60, () => page.reload())).toEqual(originalAttending);
    await expectSelection(page, 'attending');
    await expectScheduleCounts(staffPage, lesson.id, lessonTitle, startsAt, { attending: 1, unable: 0, noResponse: 1 });

    await apiCall(lnd, 'put', lessonPath, { sessionDurationMinutes: 90 });
    const staleDuration = await page.request.put(proxyPath, { headers, data: rsvpUpdate(originalAttending) });
    expect(staleDuration.status(), await staleDuration.text()).toBe(409);
    const extended = await openRsvp(page, proxyPath, 90, () => page.reload());
    expect(extended).toEqual({ ...initial, revision: expect.any(String) });
    expect(extended.revision).not.toBe(initial.revision);
    await expectSelection(page, null);
    expect(await readRsvp(learnerSession, rsvpPath)).toEqual(extended);
    expect(await readRsvp(peerSession, rsvpPath)).toEqual(extended);
    await expectScheduleCounts(staffPage, lesson.id, lessonTitle, startsAt, { attending: 0, unable: 0, noResponse: 2 });
    await expectNoAttendance(lnd, courseId, lesson.id);

    const attending = await respond(page, proxyPath, extended, 'attending');
    await expectScheduleCounts(staffPage, lesson.id, lessonTitle, startsAt, { attending: 1, unable: 0, noResponse: 1 });
    const peerInitial = await readRsvp(peerSession, rsvpPath);
    expect(peerInitial).toEqual(extended);
    const override = await peerPage.request.put(proxyPath, {
      headers,
      data: { ...rsvpUpdate(peerInitial, 'unable'), employeeId: learner.employeeId }
    });
    expect(override.status(), await override.text()).toBe(400);
    expect(await readRsvp(peerSession, rsvpPath)).toEqual(peerInitial);
    expect(await readRsvp(learnerSession, rsvpPath)).toEqual(attending);

    await expectDenied(request, proxyPath, organizationId, attending, 401);
    await expectDenied(outsiderPage.request, proxyPath, organizationId, attending, 404);
    await expectDenied(page.request, proxyPath, randomUUID(), attending, 404, 'ORGANIZATION_NOT_FOUND');
    await expectDenied(
      page.request,
      `/proxy/course/${otherCourseId}/lesson/${lesson.id}/rsvp`,
      organizationId,
      attending,
      404
    );

    const unable = await respond(page, proxyPath, attending, 'unable');
    const peerAttending = { ...peerInitial, response: 'attending' };
    const peerSaved = await apiCall<{ data: Rsvp }>(peerSession, 'put', rsvpPath, rsvpUpdate(peerInitial, 'attending'));
    expect(peerSaved.data).toEqual(peerAttending);
    expect(await readRsvp(learnerSession, rsvpPath)).toEqual(unable);
    await expectScheduleCounts(staffPage, lesson.id, lessonTitle, startsAt, { attending: 1, unable: 1, noResponse: 0 });
    await expectNoAttendance(lnd, courseId, lesson.id);

    const learnerRow: RosterRow = { name: 'RSVP learner ' + run, employeeCode: learnerCode, status: 'unable' };
    const peerRow: RosterRow = { name: 'RSVP peer ' + run, employeeCode: peerCode, status: 'attending' };
    const rosterUrl = await openRoster(staffPage, lessonTitle, [learnerRow, peerRow]);
    expect(rosterUrl.searchParams.get('courseId')).toBe(courseId);
    expect(rosterUrl.searchParams.get('lessonId')).toBe(lesson.id);
    expect(Date.parse(rosterUrl.searchParams.get('startsAt') ?? '')).toBe(Date.parse(startsAt));
    expect(rosterUrl.searchParams.get('revision')).toBe(extended.revision);
    const rosterPath = rosterUrl.pathname + rosterUrl.search;
    const learnerDenied = await page.request.get(rosterPath, { headers });
    expect(learnerDenied.status(), await learnerDenied.text()).toBe(403);
    expect(await learnerDenied.json()).not.toHaveProperty('data');
    const unknownOrgDenied = await staffPage.request.get(rosterPath, { headers: { 'cio-org-id': randomUUID() } });
    expect(unknownOrgDenied.status(), await unknownOrgDenied.text()).toBe(404);
    expect(await unknownOrgDenied.json()).not.toHaveProperty('data');

    const rosterSheet = staffPage.getByTestId('live-training-roster');
    const rosterSearch = rosterSheet.getByTestId('live-training-roster-search');
    await rosterSearch.fill(learnerRow.name.toLowerCase());
    await expectRosterRows(rosterSheet, [learnerRow]);
    await rosterSearch.fill(peerCode.toLowerCase());
    await expectRosterRows(rosterSheet, [peerRow]);
    await rosterSearch.clear();
    await rosterSheet.getByTestId('live-training-roster-filter-attending').click();
    await expectRosterRows(rosterSheet, [peerRow]);
    await rosterSheet.getByTestId('live-training-roster-filter-unable').click();
    await expectRosterRows(rosterSheet, [learnerRow]);
    await rosterSheet.getByTestId('live-training-roster-filter-no-response').click();
    await expectRosterRows(rosterSheet, []);
    await rosterSheet.getByTestId('live-training-roster-filter-all').click();
    await expectRosterRows(rosterSheet, [learnerRow, peerRow]);
    await closeRoster(staffPage);

    const cleared = await respond(page, proxyPath, unable, null);
    expect(await readRsvp(learnerSession, rsvpPath)).toEqual(cleared);
    expect(await readRsvp(peerSession, rsvpPath)).toEqual(peerAttending);
    await expectScheduleCounts(staffPage, lesson.id, lessonTitle, startsAt, { attending: 1, unable: 0, noResponse: 1 });
    await expectNoAttendance(lnd, courseId, lesson.id);
    const learnerNoResponse: RosterRow = { ...learnerRow, status: 'no-response' };
    await openRoster(staffPage, lessonTitle, [learnerNoResponse, peerRow]);
    await rosterSheet.getByTestId('live-training-roster-filter-no-response').click();
    await expectRosterRows(rosterSheet, [learnerNoResponse]);
    await closeRoster(staffPage);

    const movedAt = new Date(Date.parse(startsAt) + 86_400_000).toISOString();
    await apiCall(lnd, 'put', lessonPath, { lessonAt: movedAt });
    const stale = await page.request.put(proxyPath, { headers, data: rsvpUpdate(attending) });
    expect(stale.status(), await stale.text()).toBe(409);
    const moved = await openRsvp(page, proxyPath, 90, () => page.reload());
    expect(Date.parse(moved.startsAt)).toBe(Date.parse(movedAt));
    expect(moved.revision).not.toBe(extended.revision);
    expect(moved.response).toBeNull();
    await expectSelection(page, null);
    const staleRevision = await page.request.put(proxyPath, {
      headers,
      data: { startsAt: moved.startsAt, revision: extended.revision, response: 'attending' }
    });
    expect(staleRevision.status(), await staleRevision.text()).toBe(409);
    expect(await readRsvp(learnerSession, rsvpPath)).toEqual(moved);
    expect(await readRsvp(peerSession, rsvpPath)).toEqual(moved);
    await expectScheduleCounts(staffPage, lesson.id, lessonTitle, movedAt, { attending: 0, unable: 0, noResponse: 2 });
    const peerNoResponse: RosterRow = { ...peerRow, status: 'no-response' };
    const movedRosterUrl = await openRoster(staffPage, lessonTitle, [learnerNoResponse, peerNoResponse]);
    expect(Date.parse(movedRosterUrl.searchParams.get('startsAt') ?? '')).toBe(Date.parse(movedAt));
    expect(movedRosterUrl.searchParams.get('revision')).toBe(moved.revision);
    const staleRoster = await staffPage.request.get(rosterPath, { headers });
    expect(staleRoster.status(), await staleRoster.text()).toBe(404);
    expect(await staleRoster.json()).not.toHaveProperty('data');
    await rosterSheet.getByTestId('live-training-roster-filter-attending').click();
    await expectRosterRows(rosterSheet, []);
    await closeRoster(staffPage);

    await apiCall(lnd, 'put', lessonPath, { sessionConfirmationCapacity: 1 });
    const limited = { ...moved, capacity: 1, fullyBooked: false };
    const [learnerLimited, peerLimited] = await Promise.all([
      openRsvp(page, proxyPath, 90, () => page.reload()),
      openRsvp(peerPage, proxyPath, 90, () => peerPage.goto(lessonHref))
    ]);
    expect(learnerLimited).toEqual(limited);
    expect(peerLimited).toEqual(limited);
    for (const actor of [page, peerPage]) {
      await expect(actor.getByTestId('live-session-rsvp-capacity')).toBeVisible();
      await expect(actor.getByTestId('live-session-rsvp-attending')).toBeEnabled();
    }

    const results = await Promise.all([
      submitResponse(page, proxyPath, learnerLimited, 'attending'),
      submitResponse(peerPage, proxyPath, peerLimited, 'attending')
    ]);
    expect(results.map((result) => result.status()).sort()).toEqual([200, 409]);
    const learnerWon = results[0].status() === 200;
    const winner = learnerWon ? page : peerPage;
    const loser = learnerWon ? peerPage : page;
    const success = learnerWon ? results[0] : results[1];
    const conflict = learnerWon ? results[1] : results[0];
    const booked: Rsvp = { ...limited, response: 'attending', fullyBooked: true };
    expect(await success.json()).toEqual({ success: true, data: booked });
    expect(await conflict.json()).toMatchObject({ success: false, code: 'LIVE_TRAINING_FULL' });
    expect(await readRsvp({ api: winner.request, organizationId }, rsvpPath)).toEqual(booked);
    expect(await readRsvp({ api: loser.request, organizationId }, rsvpPath)).toEqual({ ...booked, response: null });
    await expectSelection(winner, 'attending');
    await expectSelection(loser, null);
    await expect(winner.getByTestId('live-session-rsvp-full')).toBeVisible();
    await expect(loser.getByTestId('live-session-rsvp-full')).toBeVisible();
    await expect(loser.getByTestId('live-session-rsvp').getByRole('alert')).toBeVisible();
    await expect(loser.getByTestId('live-session-rsvp-attending')).toBeDisabled();
    await expect(winner.getByTestId('live-session-rsvp-attending')).toBeEnabled();
    await expectScheduleCounts(staffPage, lesson.id, lessonTitle, movedAt, { attending: 1, unable: 0, noResponse: 1 }, 1);

    await respond(winner, proxyPath, booked, 'attending');
    await respond(winner, proxyPath, booked, null, false);
    const available = await openRsvp(loser, proxyPath, 90, () =>
      loser.getByRole('button', { name: /^(Kiểm tra lượt còn trống|Check availability)$/ }).click()
    );
    expect(available).toEqual(limited);
    await expect(loser.getByTestId('live-session-rsvp-full')).toHaveCount(0);
    await respond(loser, proxyPath, available, 'attending', true);
    await expectScheduleCounts(staffPage, lesson.id, lessonTitle, movedAt, { attending: 1, unable: 0, noResponse: 1 }, 1);

    await apiCall(lnd, 'put', lessonPath, { sessionConfirmationCapacity: 2 });
    const [expandedWinner, expandedLoser] = await Promise.all([
      openRsvp(winner, proxyPath, 90, () => winner.reload()),
      openRsvp(loser, proxyPath, 90, () => loser.reload())
    ]);
    expect(expandedWinner).toEqual({ ...limited, capacity: 2 });
    expect(expandedLoser).toEqual({ ...booked, capacity: 2, fullyBooked: false });
    await respond(winner, proxyPath, expandedWinner, 'attending', true);

    await apiCall(lnd, 'put', lessonPath, { sessionConfirmationCapacity: 1 });
    const [retainedWinner, retainedLoser] = await Promise.all([
      openRsvp(winner, proxyPath, 90, () => winner.reload()),
      openRsvp(loser, proxyPath, 90, () => loser.reload())
    ]);
    expect(retainedWinner).toEqual(booked);
    expect(retainedLoser).toEqual(booked);
    await respond(winner, proxyPath, retainedWinner, 'attending');
    await expectScheduleCounts(staffPage, lesson.id, lessonTitle, movedAt, { attending: 2, unable: 0, noResponse: 0 }, 1);
    await expectNoAttendance(lnd, courseId, lesson.id);

    const startedAt = new Date(Date.now() - 10 * 60_000).toISOString();
    await apiCall(lnd, 'put', lessonPath, { lessonAt: startedAt });
    await expectDenied(page.request, proxyPath, organizationId, moved, 404);
    await expectScheduleCounts(staffPage, lesson.id, lessonTitle, startedAt, null, 1);
    await expectNoAttendance(lnd, courseId, lesson.id);
    await staffPage.goto(`/courses/${courseId}/attendance?lessonId=${lesson.id}`);
    await expect(staffPage.getByTestId('attendance-lesson-filter')).toContainText(lessonTitle);
    const cells = staffPage.getByTestId('attendance-cell');
    await expect(cells).toHaveCount(2);
    await expect(cells.locator('[data-state="not_recorded"]')).toHaveCount(2);
    expect(meetingRequests).toEqual([]);
  } finally {
    await outsiderPage.close();
    await peerPage.close();
    await staffPage.close();
    await admin.api.dispose();
  }
});
