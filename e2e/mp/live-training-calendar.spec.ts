import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, signInAdmin } from '../helpers/mp';

test.use({ timezoneId: 'UTC' });

test('internal learner downloads a private, portal-only live training calendar in both locales', async ({
  page
}, testInfo) => {
  test.setTimeout(120_000);
  const run = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const organizationId = admin.organizationId;
  const learnerCode = `CALENDAR-${run}`;
  const learnerEmail = `${learnerCode.toLowerCase()}@e2e.test`;
  const password = 'E2e-calendar-password-1';
  const privateToken = `private-calendar-${run}`;
  const callUrl = `https://meet.example.invalid/session?token=${privateToken}`;
  const origin = new URL(BASE_URL).origin;
  const externalRequests: string[] = [];
  const openedPages: string[] = [];
  const context = page.context();

  await context.route(
    (url) =>
      url.hostname === 'meet.example.invalid' ||
      ['calendar.google.com', 'outlook.live.com', 'outlook.office.com', 'calendar.yahoo.com'].includes(url.hostname),
    (route) => {
      externalRequests.push(route.request().url());
      return route.abort();
    }
  );
  context.on('request', (request) => {
    if (request.isNavigationRequest() && new URL(request.url()).origin !== origin) {
      externalRequests.push(request.url());
    }
  });
  context.on('page', (openedPage) => openedPages.push(openedPage.url()));

  try {
    const learner = await createEmployee(admin, {
      code: learnerCode,
      name: `Calendar learner ${run}`,
      email: learnerEmail
    });
    const courseId = await createCourse(admin, `Đào tạo kỹ năng ${run}`);
    await apiCall(admin, 'put', `/course/${courseId}`, { metadata: { sessionTimezone: 'Asia/Ho_Chi_Minh' } });
    const lessonTitle = 'Thực hành tư vấn khách hàng';
    const { data: lesson } = await apiCall<{ data: { id: string } }>(admin, 'post', `/course/${courseId}/lesson`, {
      title: lessonTitle,
      courseId,
      order: 2,
      isUnlocked: true,
      note: '<p>Chuẩn bị cho buổi học trực tuyến.</p>'
    });
    const lessonPath = `/course/${courseId}/lesson/${lesson.id}`;
    const lessonHref = `/courses/${courseId}/lessons/${lesson.id}`;
    const portalUrl = new URL(lessonHref, origin).href;
    const start = new Date(Date.now() + 3 * 86_400_000);
    start.setUTCHours(2, 15, 0, 0);
    const utcDay = start.toISOString().slice(0, 10).replace(/-/g, '');
    const fixtureNow = new Date(start.getTime() - (2 * 24 * 60 + 22 * 60 + 19) * 60_000);
    await apiCall(admin, 'put', lessonPath, {
      callUrl,
      lessonAt: start.toISOString(),
      sessionDurationMinutes: 90
    });
    await apiCall(admin, 'post', '/employees/assignments', {
      courseIds: [courseId],
      employeeIds: [learner.employeeId],
      message: '',
      sendEmail: false
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/activate?token=' + learner.token);
    await page.locator('#activation-password').fill(password);
    await page.locator('#activation-confirm').fill(password);
    await page.getByTestId('employee-activate').click();
    await expect(page.getByTestId('employee-activation-done')).toBeVisible();
    await page.goto('/login?redirect=%2Flms');
    await page.getByTestId('auth-login-email').fill(learnerCode);
    await page.getByTestId('auth-login-password').fill(password);
    await page.getByTestId('auth-login-submit').click();
    await expect(page).toHaveURL('/lms');

    const learnerSession = { api: page.request, organizationId };
    const account = await apiCall<{ profile: { id: string } }>(learnerSession, 'get', '/account');
    const rsvpPath = `${lessonPath}/rsvp`;
    const initialRsvp = await apiCall<{ data: { revision: string; response: string | null } }>(
      learnerSession,
      'get',
      rsvpPath
    );
    expect(initialRsvp.data.response).toBeNull();

    const cases = [
      {
        locale: 'vi',
        width: 390,
        height: 844,
        date: start.toLocaleDateString('vi-VN', {
          timeZone: 'UTC',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric'
        }),
        time: '09:15',
        countdown: '2 ngày 22 giờ 19 phút',
        label: 'Tải lịch (.ics)',
        summary: 'MP Learning: Buổi học trực tuyến',
        help: 'Đăng nhập để mở bài học. Không tự động gửi lời mời.'
      },
      {
        locale: 'en',
        width: 1440,
        height: 900,
        date: start.toLocaleDateString('en-US', {
          timeZone: 'UTC',
          month: 'short',
          day: 'numeric',
          year: 'numeric'
        }),
        time: '9:15 AM',
        countdown: '2d 22h 19m',
        label: 'Download calendar (.ics)',
        summary: 'MP Learning: Live training',
        help: 'Sign in to open the lesson. No automatic invitations are sent.'
      }
    ];

    const expectedUid = `UID:mp-learning-live-${courseId.toLowerCase()}-${lesson.id.toLowerCase()}@mp-learning`;
    await page.clock.setFixedTime(fixtureNow);
    for (const { locale, width, height, date, time, countdown, label, summary, help } of cases) {
      await apiCall(learnerSession, 'put', '/account/profile', { locale });
      await context.addCookies([{ name: 'classroomio_locale', value: locale, url: origin }]);
      await page.setViewportSize({ width, height });
      await page.goto(lessonHref);
      await expect(page).toHaveURL(portalUrl);
      await expect(page.getByRole('heading', { name: lessonTitle, exact: true })).toBeVisible();
      const sessionDate = page.getByTestId('live-session-date');
      await expect(sessionDate).toBeVisible();
      await expect(sessionDate).toContainText(date);
      await expect(sessionDate).toContainText(time);
      await expect(sessionDate).toContainText('GMT+7');
      if (locale === 'vi') await expect(sessionDate).not.toContainText(/\b(?:AM|PM)\b/);
      const sessionCountdown = page.getByTestId('live-session-countdown');
      await expect(sessionCountdown).toBeVisible();
      await expect(sessionCountdown).toHaveText(countdown);
      const rsvp = page.getByTestId('live-session-rsvp');
      const attending = rsvp.getByTestId('live-session-rsvp-attending');
      await expect(attending).toBeEnabled();
      await expect(attending).toHaveAttribute('aria-pressed', 'false');
      const calendar = page.getByTestId('live-session-calendar-download');
      await expect(calendar).toHaveAccessibleName(label);
      await expect(calendar).toBeEnabled();
      await expect(page.getByRole('button', { name: /^(Add to calendar|Thêm vào lịch)$/ })).toHaveCount(0);
      await expect(page.getByText(help, { exact: true })).toBeVisible();
      await attending.scrollIntoViewIfNeeded();
      await expect(calendar).toBeInViewport();
      await expect(attending).toBeInViewport();
      await testInfo.attach(`learner-calendar-${width}-${locale}`, {
        body: await page.screenshot(),
        contentType: 'image/png'
      });

      const [download] = await Promise.all([page.waitForEvent('download'), calendar.click()]);
      expect(download.suggestedFilename()).toBe('session.ics');
      expect(await download.failure()).toBeNull();
      const ics = await readFile(await download.path(), 'utf8');
      expect(ics.endsWith('\r\n')).toBe(true);
      expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
      for (const line of ics.split('\r\n')) {
        expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(75);
      }
      const lines = ics.replace(/\r\n[ \t]/g, '').trimEnd().split('\r\n');
      expect(lines).toEqual([
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//MP Learning//Live Session//EN',
        'BEGIN:VEVENT',
        expectedUid,
        expect.stringMatching(/^DTSTAMP:\d{8}T\d{6}Z$/),
        `DTSTART:${utcDay}T021500Z`,
        `DTEND:${utcDay}T034500Z`,
        `SUMMARY:${summary}`,
        `DESCRIPTION:${help}\\n${portalUrl}`,
        `URL:${portalUrl}`,
        'END:VEVENT',
        'END:VCALENDAR'
      ]);
      for (const privateValue of [
        callUrl,
        privateToken,
        'meet.example.invalid',
        learnerEmail,
        learnerCode,
        learner.employeeId,
        account.profile.id,
        organizationId,
        initialRsvp.data.revision
      ]) {
        expect(lines.join('\n')).not.toContain(privateValue);
      }
      expect(await apiCall(learnerSession, 'get', rsvpPath)).toEqual(initialRsvp);
      await expect(attending).toHaveAttribute('aria-pressed', 'false');
      await expect(page).toHaveURL(portalUrl);
    }

    await apiCall(admin, 'put', lessonPath, { lessonAt: new Date(Date.now() - 60_000).toISOString() });
    await page.clock.setFixedTime(new Date());
    await page.reload();
    await expect(page.getByRole('link').filter({ has: page.getByRole('button', { name: 'Join now' }) })).toHaveAttribute(
      'href',
      callUrl
    );
    await expect(page.getByTestId('live-session-calendar-download')).toHaveCount(0);
    expect(openedPages).toEqual([]);
    expect(externalRequests).toEqual([]);
  } finally {
    await admin.api.dispose();
  }
});
