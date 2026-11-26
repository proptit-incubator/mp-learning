import { randomUUID } from 'node:crypto';
import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { apiCall, BASE_URL, createCourse, createEmployee, signInAdmin } from '../helpers/mp';

test.skip(
  process.env.MP_E2E_VOICE_SMOKE !== '1',
  'The isolated API must be started with the synthetic provider loader'
);

const password = 'E2e-voice-password-1';
const markerSeconds = 1;

function silentWav(seconds: number) {
  const sampleRate = 8000;
  const dataBytes = seconds * sampleRate * 2;
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataBytes, 40);

  return wav;
}

async function routeSyntheticRecording(context: BrowserContext, callId: string) {
  const origin = new URL(BASE_URL).origin;
  const path = `/__mp_e2e_voice_recordings/${callId}.wav`;
  await context.route(
    (url) => url.origin === origin && url.pathname === path,
    async (route) => {
      const seconds = Number(new URL(route.request().url()).searchParams.get('seconds'));
      if (!Number.isInteger(seconds) || seconds < 1 || seconds > 120) {
        await route.fulfill({ status: 400 });
        return;
      }

      const wav = silentWav(seconds);
      const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range ?? '');
      if (!range) {
        await route.fulfill({ contentType: 'audio/wav', headers: { 'Accept-Ranges': 'bytes' }, body: wav });
        return;
      }

      const start = Number(range[1]);
      const end = Math.min(range[2] ? Number(range[2]) : wav.length - 1, wav.length - 1);
      if (start > end) {
        await route.fulfill({ status: 416, headers: { 'Content-Range': `bytes */${wav.length}` } });
        return;
      }

      await route.fulfill({
        status: 206,
        contentType: 'audio/wav',
        headers: { 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${wav.length}` },
        body: wav.subarray(start, end + 1)
      });
    }
  );
}

async function activate(page: Page, token: string) {
  await page.goto('/activate?token=' + token);
  await page.locator('#activation-password').fill(password);
  await page.locator('#activation-confirm').fill(password);
  await page.getByTestId('employee-activate').click();
  await expect(page.getByTestId('employee-activation-done')).toBeVisible();
}

async function signIn(page: Page, code: string) {
  await page.goto('/login');
  await page.getByTestId('auth-login-email').fill(code);
  await page.getByTestId('auth-login-password').fill(password);
  await page.getByTestId('auth-login-submit').click();
  await expect(page).toHaveURL(/\/lms$/);
}

test('a new telesales employee goes from automatic training to voice practice and human QA', async ({}, info) => {
  const run = randomUUID().slice(0, 6).toUpperCase();
  const browser = await chromium.launch({
    ...info.project.use.launchOptions,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
  });
  const admin = await signInAdmin();
  try {
    const context = await browser.newContext({
      baseURL: BASE_URL,
      permissions: ['microphone'],
      viewport: { width: 390, height: 844 }
    });
    await context.addInitScript(() => {
      const getMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      let first = true;
      navigator.mediaDevices.getUserMedia = (constraints) => {
        if (first) {
          first = false;
          return Promise.reject(new DOMException('Synthetic first denial', 'NotAllowedError'));
        }
        return getMedia(constraints);
      };
      const Socket = window.WebSocket;
      window.WebSocket = class extends Socket {
        constructor(url: string | URL, protocols?: string | string[]) {
          super(url, protocols);
          if (/\/practice\/calls\/[^/]+\/stream$/.test(new URL(url).pathname)) {
            window.addEventListener('e2e-drop-practice-socket', () => this.close(4100), { once: true });
          }
        }
      };
    });
    const employeeCode = 'SALES' + run;
    const managerCode = 'LEAD' + run;
    const employeeName = 'Nhân viên telesale thử nghiệm';
    const scenarioTitle = 'Khách cân nhắc gói dịch vụ ' + run;
    const criteria = ['Xác nhận nhu cầu', 'Giải thích lựa chọn', 'Xác nhận đồng ý', 'Kết thúc cuộc gọi'];
    const savedChecklist = [
      { label: criteria[0], mark: 'ACHIEVED' },
      { label: criteria[1], mark: 'NEEDS_COACHING' },
      { label: criteria[2], mark: 'NOT_OBSERVED' },
      { label: criteria[3], mark: null }
    ];
    const manager = await createEmployee(admin, {
      code: managerCode,
      name: 'Trưởng nhóm telesale thử nghiệm',
      email: 'sales-lead-' + run.toLowerCase() + '@e2e.test'
    });
    const activationPage = await context.newPage();
    try {
      await activate(activationPage, manager.token);
    } finally {
      await activationPage.close();
    }
    const employee = await createEmployee(admin, {
      code: employeeCode,
      name: employeeName,
      email: 'sales-agent-' + run.toLowerCase() + '@e2e.test',
      managerId: manager.employeeId
    });
    const course = await createCourse(admin, 'Tư vấn gói dịch vụ ' + run);
    const skill = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills', {
      name: 'Khai thác nhu cầu khách hàng ' + run
    });
    const roleTitle = 'Telesale ' + run;
    const role = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills/roles', {
      name: roleTitle,
      skills: [{ skillId: skill.data.id, targetLevel: 3, isCore: true }]
    });
    await apiCall(admin, 'put', '/skills/courses/' + course, { skills: [{ skillId: skill.data.id, level: 2 }] });
    const scenario = await apiCall<{ data: { id: string } }>(admin, 'post', '/practice/scenarios', {
      title: scenarioTitle,
      customerName: 'Chị Lan (giả lập)',
      persona: 'Quan tâm gói phù hợp ngân sách, muốn được tư vấn trước khi quyết định.',
      openingLine: 'Chào bạn, tôi muốn tìm hiểu gói dịch vụ phù hợp.',
      evaluationCriteria: ['  Xác nhận  nhu cầu  ', '', ...criteria].join('\n'),
      skillIds: [skill.data.id]
    });
    const title = 'Sẵn sàng tư vấn telesale ' + run;
    const path = await apiCall<{ data: { id: string } }>(admin, 'post', '/learning-paths', {
      title,
      practiceScenarioId: scenario.data.id,
      courses: [{ courseId: course }]
    });
    await apiCall(admin, 'put', '/learning-paths/' + path.data.id + '/role-rules', {
      roleId: role.data.id,
      enabled: true,
      dueDays: 14
    });
    const assigned = await apiCall<{ data: { pathsAssigned: number } }>(
      admin,
      'put',
      '/skills/roles/' + role.data.id + '/employees',
      { add: [employee.employeeId] }
    );
    expect(assigned.data.pathsAssigned).toBe(1);
    const page = await context.newPage();
    await activate(page, employee.token);
    await signIn(page, employeeCode);
    const pathCard = page.getByTestId('assigned-learning-path').filter({ hasText: title });
    const readiness = pathCard.getByTestId('learning-path-readiness');
    const skillTarget = page.getByTestId('role-skill-target').filter({ hasText: roleTitle });
    await page.goto('/lms/mylearning');
    await expect(readiness).toHaveAttribute('data-readiness', 'coursework');
    await page.goto('/lms/skills');
    await expect(skillTarget).toBeVisible();
    await expect(skillTarget).not.toHaveAttribute('data-attainment', 'READY');
    await page.goto('/lms');
    await expect(page.getByTestId('learning-continue')).toBeVisible();
    await page.getByTestId('learning-continue').click();
    await page.getByTestId('lesson-mark-complete').click();

    await page.goto('/lms/practice/' + scenario.data.id);
    const socketPromise = page.waitForEvent('websocket', {
      predicate: (socket) => /\/practice\/calls\/[^/]+\/stream$/.test(socket.url())
    });
    await page.getByTestId('practice-call-start').click();
    const firstSocket = await socketPromise;
    expect(new URL(firstSocket.url()).hostname).toBe(new URL(BASE_URL).hostname);
    const callId = new URL(firstSocket.url()).pathname.split('/').at(-2)!;
    const callPath = '/practice/calls/' + callId;
    const receiptPath = callPath + '/feedback-seen';
    const assignmentsPath = '/practice/home/assignments/mine';
    const learnerSession = { api: page.request, organizationId: admin.organizationId };
    await routeSyntheticRecording(context, callId);
    const { data: startedCall } = await apiCall<{ data: { startedAt: string; recordingUrl: string | null } }>(
      learnerSession,
      'get',
      callPath
    );
    expect(startedCall.recordingUrl).toBeNull();
    const notice = page.getByTestId('practice-call-notice');
    await expect(notice).toHaveAttribute('data-notice', 'MIC_DENIED');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
    await page.getByRole('button', { name: /Bật micro|Turn on microphone/i }).click();
    await expect(page.getByText('Chị ưu tiên ngân sách hay tính năng ạ?')).toBeVisible();
    await expect(notice).toHaveCount(0);
    await expect(page.getByText('Tôi ưu tiên ngân sách và muốn so sánh hai gói.')).toBeVisible();

    await page.evaluate(() => window.dispatchEvent(new Event('e2e-drop-practice-socket')));
    const reconnect = page.getByRole('button', { name: /Kết nối lại|Reconnect/i });
    await expect(reconnect).toBeVisible();
    const nextSocket = page.waitForEvent('websocket', { predicate: (socket) => socket.url() === firstSocket.url() });
    await reconnect.click();
    await nextSocket;
    await expect(page.getByText('Chị ưu tiên ngân sách hay tính năng ạ?').first()).toBeVisible();
    await expect.poll(() => Date.now() - Date.parse(startedCall.startedAt)).toBeGreaterThanOrEqual(3000);
    await page.getByTestId('practice-call-end').click();
    await expect(page.getByText('Phản hồi tổng hợp cho kiểm thử.')).toBeVisible();
    await page.getByTestId('practice-jump-feedback').click();
    await expect(page).toHaveURL(/#practice-feedback$/);
    await expect(page.getByTestId('practice-feedback')).toBeInViewport({ ratio: 0.8 });
    if (process.env.MP_UX_SCREENSHOTS) {
      await page.screenshot({ path: info.outputPath('voice-feedback-mobile.png') });
    }
    await page.goto('/lms' + callPath);
    await expect(page.getByTestId('practice-feedback')).toContainText('Phản hồi tổng hợp cho kiểm thử.');
    await expect(page.getByTestId('practice-assign-again')).toHaveCount(0);
    await page.goto('/lms/mylearning');
    await expect(readiness).toHaveAttribute('data-readiness', 'pending');
    await page.goto('/lms/skills');
    await expect(skillTarget).toBeVisible();
    await expect(skillTarget).not.toHaveAttribute('data-attainment', 'READY');

    const managerContext = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 390, height: 844 } });
    try {
      await routeSyntheticRecording(managerContext, callId);
      const managerPage = await managerContext.newPage();
      await signIn(managerPage, managerCode);
      await managerPage.goto('/lms/skills/team');
      const report = managerPage.getByTestId('team-learning-paths');
      await report.getByTestId('learning-path-report-select').selectOption(path.data.id);
      await report.getByTestId('learning-path-load-report').click();
      const row = report.getByTestId('learning-path-report-row').filter({ hasText: employeeCode });
      await expect(row.getByTestId('learning-path-qa-approve')).toHaveCount(0);
      await row.getByRole('link').click();

      const review = managerPage.getByTestId('practice-trainer-review');
      const reviewComment = 'Đã hỏi nhu cầu và so sánh các phương án theo ngân sách.';
      const reviewerSession = { api: managerPage.request, organizationId: admin.organizationId };
      const { data: recording } = await apiCall<{
        data: {
          durationSeconds: number;
          recordingUrl: string;
          recordingContentType: string;
          review: null;
          reviewChecklist: unknown;
        };
      }>(reviewerSession, 'get', callPath);
      expect(recording.durationSeconds).toBeGreaterThan(markerSeconds);
      expect(recording.recordingUrl).toBe(
        `/__mp_e2e_voice_recordings/${callId}.wav?seconds=${recording.durationSeconds}`
      );
      expect(recording.recordingContentType).toBe('audio/wav');
      expect(recording.review).toBeNull();
      expect(recording.reviewChecklist).toEqual({
        saved: false,
        items: criteria.map((label) => ({ label, mark: null }))
      });
      expect((await apiCall(learnerSession, 'get', callPath)).data).not.toHaveProperty('reviewChecklist');

      await review.getByTestId('practice-trainer-review-edit').click();
      const checklist = review.getByTestId('practice-review-checklist');
      await checklist
        .getByRole('group', { name: criteria[0] })
        .getByTestId('practice-review-checklist-achieved')
        .click();
      await checklist
        .getByRole('group', { name: criteria[1] })
        .getByTestId('practice-review-checklist-needs-coaching')
        .click();
      await checklist
        .getByRole('group', { name: criteria[2] })
        .getByTestId('practice-review-checklist-not-observed')
        .click();
      await expect(
        checklist.getByRole('group', { name: criteria[3] }).getByTestId('practice-review-checklist-unmarked')
      ).toHaveAttribute('aria-pressed', 'true');
      await review.locator('input[type="radio"][value="3"]').check();
      await review.locator('textarea').fill(reviewComment);
      const audio = managerPage.getByTestId('practice-call-recording').locator('audio');
      await expect
        .poll(() => audio.evaluate((media: HTMLAudioElement) => media.duration))
        .toBe(recording.durationSeconds);
      await audio.evaluate((media: HTMLAudioElement, seconds) => {
        media.pause();
        media.currentTime = seconds + 0.25;
      }, markerSeconds);
      await expect
        .poll(() => audio.evaluate((media: HTMLAudioElement) => !media.seeking && Math.floor(media.currentTime)))
        .toBe(markerSeconds);
      const attach = review.getByTestId('practice-review-playback-attach');
      const draft = review.getByTestId('practice-review-playback-draft');
      await expect(draft).toHaveCount(0);
      await expect(attach).toBeEnabled();
      await attach.click();
      await expect(draft).toHaveText('00:01');
      const saveRequest = managerPage.waitForRequest(
        (request) => request.method() === 'PUT' && new URL(request.url()).pathname === `/proxy${callPath}/review`
      );
      await review.getByTestId('practice-trainer-review-save').click();
      expect((await saveRequest).postDataJSON()).toMatchObject({
        playbackSeconds: markerSeconds,
        comment: reviewComment,
        checklist: savedChecklist
      });
      await expect(review).toContainText(reviewComment);
      await expect(review.getByTestId('practice-review-playback-marker')).toContainText('00:01');
      await expect(review.getByTestId('practice-review-playback-play')).toBeVisible();
      const reviewPayload = {
        score: null,
        comment: reviewComment,
        skillLevels: [{ skillId: skill.data.id, level: 3 }]
      };
      const { data: savedReview } = await apiCall<{
        data: { review: unknown; skills: unknown; reviewChecklist: unknown };
      }>(reviewerSession, 'get', callPath);
      expect(savedReview.review).toMatchObject({ comment: reviewComment, playbackSeconds: markerSeconds });
      expect(savedReview.skills).toMatchObject([{ skillId: skill.data.id, aiLevel: 2, reviewLevel: 3 }]);
      expect(savedReview.reviewChecklist).toEqual({ saved: true, items: savedChecklist });
      await managerPage.reload();
      await expect(review.getByTestId('practice-review-checklist-saved')).toContainText(criteria[0]);
      await apiCall(admin, 'put', '/practice/scenarios/' + scenario.data.id, {
        evaluationCriteria: 'Tiêu chí thay đổi sau nhận xét'
      });
      await managerPage.reload();
      await expect(review.getByTestId('practice-review-checklist-saved')).toContainText(criteria[0]);
      await expect(review.getByTestId('practice-review-checklist-saved')).not.toContainText(
        'Tiêu chí thay đổi sau nhận xét'
      );
      expect((await apiCall(reviewerSession, 'get', callPath)).data).toMatchObject({
        reviewChecklist: savedReview.reviewChecklist
      });
      const forged = await reviewerSession.api.put(`/proxy${callPath}/review`, {
        headers: { 'cio-org-id': reviewerSession.organizationId },
        data: { ...reviewPayload, checklist: [{ label: 'Tiêu chí thay đổi sau nhận xét', mark: 'ACHIEVED' }] }
      });
      expect(forged.status()).toBe(400);
      expect(await forged.json()).toMatchObject({ success: false, code: 'VALIDATION_ERROR', field: 'checklist' });
      const forbidden = await learnerSession.api.put(`/proxy${callPath}/review`, {
        headers: { 'cio-org-id': learnerSession.organizationId },
        data: { ...reviewPayload, checklist: savedChecklist }
      });
      expect(forbidden.status()).toBe(404);
      expect(savedReview).not.toHaveProperty('feedbackReceipt');
      expect(savedReview).not.toHaveProperty('feedbackSeenRevision');
      await expect(review.getByTestId('practice-feedback-receipt')).toHaveCount(0);

      const { data: firstFeedback } = await apiCall<{
        data: { feedbackReceipt: { reviewedAt: string; seen: boolean } };
      }>(learnerSession, 'get', callPath);
      const firstRevision = firstFeedback.feedbackReceipt.reviewedAt;
      expect(firstFeedback).not.toHaveProperty('reviewChecklist');
      expect(firstFeedback).not.toHaveProperty('scenario.evaluationCriteria');
      expect(firstFeedback).not.toHaveProperty('review.checklist');
      expect(firstFeedback.feedbackReceipt).toEqual({ reviewedAt: firstRevision, seen: false });
      await page.goto('/lms/practice/coaching-feedback');
      const firstRow = page.getByTestId('coaching-feedback-row').filter({ hasText: scenarioTitle });
      await expect(firstRow.getByTestId('coaching-feedback-seen-state')).toHaveAttribute('data-seen', 'false');
      await firstRow.getByTestId('coaching-feedback-open').click();
      const markSeen = page.getByTestId('practice-feedback-mark-seen');
      await expect(markSeen).toBeVisible();
      await expect(page.getByTestId('practice-review-checklist-saved')).toHaveCount(0);
      expect((await apiCall(learnerSession, 'get', callPath)).data).toMatchObject({
        feedbackReceipt: { reviewedAt: firstRevision, seen: false }
      });
      const markedResponse = page.waitForResponse(
        (response) =>
          response.request().method() === 'PUT' && new URL(response.url()).pathname === `/proxy${receiptPath}`
      );
      await markSeen.click();
      const marked = await markedResponse;
      expect(marked.status()).toBe(200);
      expect(marked.request().postDataJSON()).toEqual({ reviewedAt: firstRevision });
      expect(await marked.json()).toEqual({ success: true, data: { reviewedAt: firstRevision, seen: true } });
      await expect(page.getByTestId('practice-feedback-seen')).toBeVisible();
      expect((await apiCall(learnerSession, 'put', receiptPath, { reviewedAt: firstRevision })).data).toEqual({
        reviewedAt: firstRevision,
        seen: true
      });
      await page.reload();
      await expect(page.getByTestId('practice-feedback-seen')).toBeVisible();
      await page.goto('/lms/practice/coaching-feedback');
      await expect(firstRow.getByTestId('coaching-feedback-seen-state')).toHaveAttribute('data-seen', 'true');

      const invalid = await reviewerSession.api.put(`/proxy${callPath}/review`, {
        headers: { 'cio-org-id': reviewerSession.organizationId },
        data: {
          ...reviewPayload,
          comment: 'Rejected playback review',
          skillLevels: [{ skillId: skill.data.id, level: 1 }],
          playbackSeconds: recording.durationSeconds + 1
        }
      });
      expect(invalid.status()).toBe(400);
      expect(await invalid.json()).toMatchObject({
        success: false,
        code: 'VALIDATION_ERROR',
        field: 'playbackSeconds'
      });
      expect((await apiCall(reviewerSession, 'get', callPath)).data).toMatchObject(savedReview);

      await apiCall(reviewerSession, 'put', callPath + '/review', reviewPayload);
      const { data: beforeReassign } = await apiCall<{
        data: { score: number; review: unknown; skills: unknown; feedback: unknown; reviewChecklist: unknown };
      }>(reviewerSession, 'get', callPath);
      expect(beforeReassign.score).toEqual(expect.any(Number));
      expect(beforeReassign.review).toMatchObject({ comment: reviewComment, playbackSeconds: markerSeconds });
      expect(beforeReassign.skills).toEqual(savedReview.skills);
      expect(beforeReassign.reviewChecklist).toEqual(savedReview.reviewChecklist);
      expect(beforeReassign).not.toHaveProperty('feedbackReceipt');
      const { data: refreshedFeedback } = await apiCall<{
        data: { feedbackReceipt: { reviewedAt: string; seen: boolean } };
      }>(learnerSession, 'get', callPath);
      const refreshedRevision = refreshedFeedback.feedbackReceipt.reviewedAt;
      expect(refreshedRevision).not.toBe(firstRevision);
      expect(refreshedFeedback.feedbackReceipt).toEqual({ reviewedAt: refreshedRevision, seen: false });
      const stale = await learnerSession.api.put(`/proxy${receiptPath}`, {
        headers: { 'cio-org-id': learnerSession.organizationId },
        data: { reviewedAt: firstRevision }
      });
      expect(stale.status()).toBe(409);
      expect(await stale.json()).toMatchObject({ success: false, code: 'CONFLICT' });
      for (const session of [reviewerSession, admin]) {
        for (const reviewedAt of [firstRevision, refreshedRevision]) {
          const denied = await session.api.put(`/proxy${receiptPath}`, {
            headers: { 'cio-org-id': session.organizationId },
            data: { reviewedAt }
          });
          expect(denied.status()).toBe(404);
          expect(await denied.json()).toMatchObject({ success: false, code: 'PRACTICE_CALL_NOT_FOUND' });
        }
      }
      expect((await apiCall(learnerSession, 'get', callPath)).data).toMatchObject({
        feedbackReceipt: { reviewedAt: refreshedRevision, seen: false }
      });
      await page.reload();
      await expect(firstRow.getByTestId('coaching-feedback-seen-state')).toHaveAttribute('data-seen', 'false');

      const reassign = review.getByTestId('practice-assign-again');
      const dialog = managerPage.getByRole('dialog', { name: /^(Giao luyện lại|Assign again)$/ });
      const guidance = dialog.getByRole('textbox', { name: /^(Hướng dẫn \(không bắt buộc\)|Guidance \(optional\))$/ });
      const confirm = dialog.getByTestId('practice-assign-again-confirm');
      const close = dialog.locator('[data-slot="dialog-footer"]').getByRole('button', { name: /^(Đóng|Close)$/ });
      const note = 'Luyện thêm cách hỏi về ngân sách ' + run;
      await reassign.click();
      await expect(dialog.getByText(employeeName, { exact: true })).toBeVisible();
      await expect(dialog.getByText(scenarioTitle, { exact: true })).toBeVisible();
      await expect(guidance).toHaveValue('');
      await expect(dialog.getByLabel(/Hạn hoàn thành|Due date/)).toHaveValue('');
      expect((await apiCall(learnerSession, 'get', assignmentsPath)).data).toEqual([]);
      await guidance.fill(note);
      const reassignRequest = managerPage.waitForRequest(
        (request) => request.method() === 'POST' && new URL(request.url()).pathname === `/proxy${callPath}/reassign`
      );
      await confirm.click();
      expect((await reassignRequest).postDataJSON()).toEqual({ dueDate: null, note });
      await expect(dialog.getByRole('status')).toHaveText(/^(Đã giao bài luyện|Practice assigned)$/);
      await close.click();
      await expect(dialog).not.toBeVisible();
      const expectedAssignment = [{ scenarioId: scenario.data.id, scenarioTitle, dueDate: null, note }];
      expect((await apiCall(learnerSession, 'get', assignmentsPath)).data).toEqual(expectedAssignment);

      await reassign.click();
      await expect(guidance).toHaveValue('');
      await guidance.fill('Hướng dẫn khác ' + run);
      await confirm.click();
      await expect(dialog.getByRole('status')).toHaveText(
        /^(Học viên đã có lượt giao bài luyện này chưa hoàn thành|This learner already has an open assignment for this practice)$/
      );
      await close.click();
      await expect(dialog).not.toBeVisible();
      expect((await apiCall(learnerSession, 'get', assignmentsPath)).data).toEqual(expectedAssignment);
      expect((await apiCall(reviewerSession, 'get', callPath)).data).toMatchObject({
        score: beforeReassign.score,
        review: beforeReassign.review,
        skills: beforeReassign.skills,
        feedback: beforeReassign.feedback
      });
      await managerPage.reload();
      await expect(review).toContainText(reviewComment);
      await expect(review.getByTestId('practice-feedback-receipt')).toHaveCount(0);
      await review.getByTestId('practice-return-to-path-qa').click();
      await expect(row.getByTestId('learning-path-qa-actions')).toBeFocused();
      await row.getByTestId('learning-path-qa-note').fill('Có thể tư vấn dưới sự giám sát.');
      await row.getByTestId('learning-path-qa-approve').click();
      await expect(row.getByTestId('learning-path-report-readiness')).toHaveAttribute('data-readiness', 'approved');

      await managerPage.goto('/lms/skills/team');
      const followUp = managerPage.getByTestId('team-practice-follow-up');
      const retakeRow = followUp.getByTestId('team-practice-follow-up-row').filter({ hasText: note });
      const originalLink = retakeRow.getByRole('link', { name: /^(Xem lần luyện tập gốc|View original attempt)$/ });
      const retakeLink = retakeRow.getByRole('link', { name: /^(Xem lần luyện tập lại|View retake attempt)$/ });
      await expect(originalLink).toHaveAttribute('href', '/lms' + callPath);
      await expect(retakeLink).toHaveCount(0);
      await expect(retakeRow.getByText(/Điểm AI \(thang 100\)|AI scores \(out of 100\)/)).toHaveCount(0);
      await originalLink.click();
      await expect(managerPage).toHaveURL('/lms' + callPath);
      await expect(review).toContainText(reviewComment);

      await page.goto('/lms/practice/' + scenario.data.id);
      const freshSocketPromise = page.waitForEvent('websocket', {
        predicate: (socket) => /\/practice\/calls\/[^/]+\/stream$/.test(socket.url())
      });
      await page.getByTestId('practice-call-start').click();
      const freshSocket = await freshSocketPromise;
      const freshCallId = new URL(freshSocket.url()).pathname.split('/').at(-2)!;
      expect(freshCallId).not.toBe(callId);
      await routeSyntheticRecording(context, freshCallId);
      await routeSyntheticRecording(managerContext, freshCallId);
      await expect(notice).toHaveAttribute('data-notice', 'MIC_DENIED');
      await page.getByRole('button', { name: /Bật micro|Turn on microphone/i }).click();
      await expect(page.getByText('Chị ưu tiên ngân sách hay tính năng ạ?')).toBeVisible();
      const retakeResponse = 'Em sẽ xác nhận lại ngân sách và tóm tắt lựa chọn phù hợp.';
      const reply = page.getByRole('textbox');
      await reply.fill(retakeResponse);
      await reply.press('Enter');
      await expect(page.getByText(retakeResponse, { exact: true })).toBeVisible();
      await page.getByTestId('practice-call-end').click();
      await expect(page.getByText('Phản hồi tổng hợp cho kiểm thử.')).toBeVisible();
      expect((await apiCall(learnerSession, 'get', assignmentsPath)).data).toEqual([]);

      await managerPage.goto('/lms/skills/team');
      await followUp.getByTestId('team-practice-filter-completed').click();
      await expect(originalLink).toHaveAttribute('href', '/lms' + callPath);
      await expect(retakeLink).toHaveAttribute('href', '/lms/practice/calls/' + freshCallId);
      await expect(retakeRow).toContainText(
        /Điểm AI \(thang 100\): lần luyện tập gốc 88, lần luyện tập lại 96|AI scores \(out of 100\): original 88, retake 96/
      );
      expect(await managerPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
      await retakeLink.click();
      await expect(managerPage).toHaveURL('/lms/practice/calls/' + freshCallId);
      await expect(managerPage.getByTestId('practice-feedback')).toContainText('Phản hồi tổng hợp cho kiểm thử.');
      await expect(managerPage.getByTestId('practice-review-playback-marker')).toHaveCount(0);
    } finally {
      await managerContext.close();
    }

    await page.goto('/lms/skills');
    await expect(skillTarget).toHaveAttribute('data-attainment', 'READY');
    await page.goto('/lms/mylearning');
    await expect(readiness).toHaveAttribute('data-readiness', 'approved');
    await expect(readiness).toContainText('Có thể tư vấn dưới sự giám sát.');
    const report = await apiCall<{ data: { total: number; rows: object[] } }>(
      admin,
      'get',
      '/learning-paths/' + path.data.id + '/progress'
    );
    expect(report.data).toMatchObject({
      total: 1,
      rows: [{ employeeCode, automatic: true, completed: true, readiness: { status: 'approved' } }]
    });
    await page.goto('/lms/practice');
    await page.getByTestId('practice-coaching-feedback').click();
    await expect(page).toHaveURL('/lms/practice/coaching-feedback');
    const inbox = page.getByTestId('coaching-feedback-inbox');
    const reviewedCalls = inbox.getByTestId('coaching-feedback-row');
    await expect(reviewedCalls).toHaveCount(1);
    await expect(reviewedCalls.first()).toContainText(scenarioTitle);
    await expect(reviewedCalls.first().getByTestId('coaching-feedback-seen-state')).toHaveAttribute(
      'data-seen',
      'false'
    );
    await expect.poll(() => inbox.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    const openFeedback = reviewedCalls.first().getByTestId('coaching-feedback-open');
    await expect(openFeedback).toHaveAttribute('href', `/lms${callPath}?from=coaching-feedback`);
    await openFeedback.click();
    await expect(page).toHaveURL(`/lms${callPath}?from=coaching-feedback`);
    await expect(page.getByTestId('practice-review-playback-marker')).toContainText('00:01');
    await page.reload();
    await expect(page.getByTestId('practice-trainer-review')).toContainText(
      'Đã hỏi nhu cầu và so sánh các phương án theo ngân sách.'
    );
    await expect(page.getByTestId('practice-review-playback-marker')).toContainText('00:01');
    await expect(page.getByTestId('practice-review-playback-attach')).toHaveCount(0);
    const learnerAudio = page.getByTestId('practice-call-recording').locator('audio');
    const play = page.getByTestId('practice-review-playback-play');
    await expect(play).toBeVisible();
    await expect
      .poll(() => learnerAudio.evaluate((media: HTMLAudioElement) => media.readyState))
      .toBeGreaterThanOrEqual(1);
    await learnerAudio.evaluate((media: HTMLAudioElement) => {
      media.pause();
      media.currentTime = 0;
    });
    await expect
      .poll(() =>
        learnerAudio.evaluate((media: HTMLAudioElement) => media.paused && !media.seeking && media.currentTime === 0)
      )
      .toBe(true);
    await learnerAudio.evaluate((media: HTMLAudioElement) => {
      media.addEventListener('seeked', () => (media.dataset.e2eSeekedTime = String(media.currentTime)), { once: true });
    });
    await play.click();
    await expect
      .poll(() => learnerAudio.evaluate((media: HTMLAudioElement) => Number(media.dataset.e2eSeekedTime ?? -1)))
      .toBeCloseTo(markerSeconds, 0);
    await expect(page.getByTestId('practice-feedback')).toContainText('Phản hồi tổng hợp cho kiểm thử.');
    await expect(page.getByTestId('practice-assign-again')).toHaveCount(0);
    await page.getByTestId('practice-feedback-mark-seen').click();
    await expect(page.getByTestId('practice-feedback-seen')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('practice-feedback-seen')).toBeVisible();
    await page.goto('/lms/practice/coaching-feedback');
    await expect(reviewedCalls.first().getByTestId('coaching-feedback-seen-state')).toHaveAttribute(
      'data-seen',
      'true'
    );
    await page.goto('/lms/mylearning');
    await expect(readiness).toHaveAttribute('data-readiness', 'approved');
  } finally {
    await admin.api.dispose();
    await browser.close();
  }
});
