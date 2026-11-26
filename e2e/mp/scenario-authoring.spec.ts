import { randomUUID } from 'node:crypto';
import { expect, request, test } from '@playwright/test';
import { apiCall, BASE_URL, createEmployee, signInAdmin } from '../helpers/mp';

type Scenario = {
  id: string;
  title: string;
  isPublished: boolean;
  skillIds: string[];
  callCount: number;
  averageScore: number | null;
  createdBy: string;
};

const managePath = '/practice/scenarios/manage';
const scenarioPath = '/practice/scenarios';

test('L&D previews unsaved learner briefs and saves an independent unpublished scenario copy', async ({
  page,
  browser
}) => {
  test.setTimeout(150_000);
  const run = randomUUID().slice(0, 8).toUpperCase();
  const password = randomUUID() + 'Aa1!';
  const authorCode = 'SCENA' + run;
  const learnerCode = 'SCENL' + run;
  const admin = await signInAdmin();
  const authorApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
  const learnerContext = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 360, height: 800 } });

  try {
    const author = await createEmployee(admin, {
      code: authorCode,
      name: 'Scenario author ' + run,
      email: `scenario-author-${run.toLowerCase()}@e2e.test`,
      roles: ['LND']
    });
    const learner = await createEmployee(admin, {
      code: learnerCode,
      name: 'Scenario learner ' + run,
      email: `scenario-learner-${run.toLowerCase()}@e2e.test`
    });
    await apiCall(admin, 'post', '/employees/activation', { token: author.token, password });
    await apiCall(admin, 'post', '/employees/activation', { token: learner.token, password });
    const login = await authorApi.post('/api/auth/sign-in/email', { data: { email: authorCode, password } });
    expect(login.ok()).toBe(true);
    const lnd = { api: authorApi, organizationId: admin.organizationId };
    expect((await apiCall(lnd, 'get', '/employees/access')).data).toMatchObject({ canManageCourses: true });

    const skillName = 'Active listening ' + run;
    const { data: skill } = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills', { name: skillName });
    const source = {
      title: 'Customer care scenario ' + run,
      summary: 'Catalog summary ' + run,
      topic: 'CSKH ' + run,
      difficulty: 'HARD',
      customerName: 'Customer Lan ' + run,
      persona: 'Needs help choosing a suitable service ' + run,
      objective: 'Confirm customer needs ' + run,
      tip: 'Ask one question at a time ' + run,
      hiddenContext: 'Private customer detail ' + run,
      openingLine: 'Private opening line ' + run,
      evaluationCriteria: 'Private grading instruction ' + run,
      voiceId: null,
      isPublished: true,
      skillIds: [skill.id]
    };
    const { data: created } = await apiCall<{ data: Scenario }>(admin, 'post', scenarioPath, source);
    const managed = async () => (await apiCall<{ data: Scenario[] }>(lnd, 'get', managePath)).data;
    const original = (await managed()).find((item) => item.id === created.id);
    expect(original).toMatchObject({ ...source, callCount: 0, averageScore: null });
    const callsBefore = await apiCall(lnd, 'get', '/practice/calls');
    const writes: string[] = [];
    const callSockets: string[] = [];
    page.on('request', (req) => {
      const path = new URL(req.url()).pathname;
      if (path.includes('/practice/') && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
        writes.push(`${req.method()} ${path}`);
      }
    });
    page.on('websocket', (socket) => {
      if (/\/practice\/calls\/[^/]+\/stream$/.test(new URL(socket.url()).pathname)) callSockets.push(socket.url());
    });

    await page.context().addCookies((await authorApi.storageState()).cookies);
    const desktop = page.viewportSize() ?? { width: 1280, height: 900 };
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/practice');
    await expect(page).toHaveURL('/practice');
    const dialog = page.getByRole('dialog');
    const preview = dialog.getByTestId('practice-scenario-preview');
    const toggle = dialog.getByTestId('practice-scenario-preview-toggle');
    const title = dialog.getByTestId('practice-scenario-title');
    const save = dialog.getByTestId('practice-scenario-save');
    const cancel = dialog.getByRole('button', { name: /^(Cancel|Hủy)$/ });
    const publication = dialog.getByRole('switch', { name: /^(Visible to employees|Hiển thị cho nhân viên)$/ });
    const row = page.getByRole('row').filter({ hasText: source.title });

    await page.getByTestId('practice-scenario-create').click();
    await toggle.click();
    await expect(
      preview.getByRole('heading', { name: /Scenario name not entered|Chưa nhập tên tình huống/ })
    ).toBeVisible();
    await expect(preview).toContainText(/Role-play script not entered yet|Chưa nhập kịch bản nhập vai/);
    await toggle.click();
    await expect(title).toHaveValue('');
    await cancel.click();
    await expect(dialog).toHaveCount(0);

    await row.getByRole('button').filter({ hasText: source.title }).click();
    await expect(title).toHaveValue(source.title);
    await expect(dialog.getByText(skillName, { exact: true })).toBeVisible();
    await toggle.click();
    await expect(preview).toContainText(/On save: published|Khi lưu: đã xuất bản/);
    await toggle.click();
    await publication.click();

    const unsaved = {
      title: 'Unsaved title ' + run,
      customer: 'Unsaved customer ' + run,
      persona: 'Unsaved persona ' + run,
      objective: 'Unsaved objective ' + run,
      tip: 'Unsaved tip ' + run,
      'hidden-context': 'Unsaved private details ' + run,
      'opening-line': 'Unsaved opening ' + run,
      criteria: 'Unsaved answer key ' + run
    };
    for (const [field, value] of Object.entries(unsaved)) {
      await dialog.getByTestId(`practice-scenario-${field}`).fill(value);
    }
    const body = dialog.locator('#practice-scenario-dialog-body');
    const scrollTop = await body.evaluate((element) => element.scrollTop);
    expect(scrollTop).toBeGreaterThan(0);
    await toggle.click();
    await expect(preview.getByRole('heading', { name: /^(Learner brief|Kịch bản dành cho học viên)$/ })).toBeVisible();
    await expect(preview.getByRole('heading', { name: unsaved.title })).toBeVisible();
    await expect(preview).toContainText(/On save: unpublished draft|Khi lưu: bản nháp chưa xuất bản/);
    for (const value of [unsaved.customer, unsaved.persona, unsaved.objective, unsaved.tip, skillName]) {
      await expect(preview).toContainText(value);
    }
    await expect(preview).toContainText(/^(?:[\s\S]*\bHard\b[\s\S]*|[\s\S]*Khó[\s\S]*)$/);
    for (const value of [
      unsaved['hidden-context'],
      unsaved['opening-line'],
      unsaved.criteria,
      source.hiddenContext,
      source.openingLine,
      source.evaluationCriteria,
      source.summary,
      source.topic,
      created.id
    ]) {
      await expect(preview).not.toContainText(value);
    }
    await expect(preview).not.toContainText(/Passes when every skill|Đạt khi mọi kỹ năng/);
    await expect(preview.getByRole('button')).toHaveCount(0);
    await expect(preview.getByRole('link')).toHaveCount(0);
    await expect(dialog.locator('input, textarea')).toHaveCount(0);
    await expect(save).toHaveCount(0);
    await expect(page.getByTestId('practice-call-start')).toHaveCount(0);
    await expect(page).toHaveURL('/practice');
    expect(await body.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    expect(await dialog.evaluate((element) => element.getBoundingClientRect().width)).toBeLessThanOrEqual(360);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(361);

    await toggle.click();
    await expect(toggle).toBeFocused();
    await expect.poll(() => body.evaluate((element) => element.scrollTop)).toBe(scrollTop);
    for (const [field, value] of Object.entries(unsaved)) {
      await expect(dialog.getByTestId(`practice-scenario-${field}`)).toHaveValue(value);
    }
    await expect(publication).not.toBeChecked();
    await cancel.click();
    await expect(dialog).toHaveCount(0);
    expect((await managed()).find((item) => item.id === created.id)).toEqual(original);
    expect(writes).toEqual([]);

    await page.setViewportSize(desktop);
    const openCopy = async () => {
      await row.getByRole('button', { name: /^(Scenario actions|Thao tác tình huống)$/ }).click();
      await expect(page.getByRole('menuitem', { name: /^(Try a call|Gọi thử)$/ })).toBeVisible();
      await page.getByRole('menuitem', { name: /^(Copy as draft|Sao chép thành bản nháp)$/ }).click();
      await expect(dialog).toBeVisible();
      expect([`Copy of ${source.title}`, `Bản sao: ${source.title}`]).toContain(await title.inputValue());
      await expect(publication).toBeDisabled();
      await expect(publication).not.toBeChecked();
      await expect(dialog.getByText(skillName, { exact: true })).toBeVisible();
    };
    await openCopy();
    await cancel.click();
    await expect(dialog).toHaveCount(0);
    expect((await managed()).filter((item) => item.title.includes(run))).toEqual([original]);
    expect(writes).toEqual([]);

    await openCopy();
    const copyTitle = 'Independent unpublished copy ' + run;
    await title.fill(copyTitle);
    await expect(dialog.getByTestId('practice-scenario-hidden-context')).toHaveValue(source.hiddenContext);
    await expect(dialog.getByTestId('practice-scenario-opening-line')).toHaveValue(source.openingLine);
    await expect(dialog.getByTestId('practice-scenario-criteria')).toHaveValue(source.evaluationCriteria);
    await toggle.click();
    await expect(preview.getByRole('heading', { name: copyTitle })).toBeVisible();
    await expect(preview).toContainText(/On save: unpublished draft|Khi lưu: bản nháp chưa xuất bản/);
    await expect(preview).toContainText(source.persona);
    await expect(preview).not.toContainText(source.hiddenContext);
    await toggle.click();
    await expect(title).toHaveValue(copyTitle);
    const responsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' && new URL(response.url()).pathname === `/proxy${scenarioPath}`
    );
    await save.click();
    const response = await responsePromise;
    expect(response.status()).toBe(201);
    const payload = response.request().postDataJSON();
    expect(payload).toEqual({ ...source, title: copyTitle, isPublished: false });
    const { data: copy } = (await response.json()) as { data: Scenario };
    expect(copy.id).not.toBe(created.id);
    expect(copy.createdBy).not.toBe(created.createdBy);
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('row').filter({ hasText: copyTitle }).getByRole('switch')).not.toBeChecked();
    const saved = await managed();
    expect(saved.find((item) => item.id === copy.id)).toMatchObject({
      ...source,
      id: copy.id,
      title: copyTitle,
      isPublished: false,
      callCount: 0,
      averageScore: null
    });
    expect(saved.find((item) => item.id === created.id)).toEqual(original);
    expect(writes).toEqual([`POST /proxy${scenarioPath}`]);
    expect(callSockets).toEqual([]);
    expect(await apiCall(lnd, 'get', '/practice/calls')).toEqual(callsBefore);

    const learnerPage = await learnerContext.newPage();
    await learnerPage.goto('/login');
    await learnerPage.getByTestId('auth-login-email').fill(learnerCode);
    await learnerPage.getByTestId('auth-login-password').fill(password);
    await learnerPage.getByTestId('auth-login-submit').click();
    await expect(learnerPage).toHaveURL('/lms');
    const learnerSession = { api: learnerPage.request, organizationId: admin.organizationId };
    const { data: catalog } = await apiCall<{ data: Scenario[] }>(learnerSession, 'get', scenarioPath);
    expect(catalog.map((item) => item.id)).toContain(created.id);
    expect(catalog.map((item) => item.id)).not.toContain(copy.id);
    const { data: home } = await apiCall<{ data: { scenarios: Scenario[] } }>(learnerSession, 'get', '/practice/home');
    expect(home.scenarios.map((item) => item.id)).toContain(created.id);
    expect(home.scenarios.map((item) => item.id)).not.toContain(copy.id);
    const forbidden = await learnerPage.request.get(`/proxy${managePath}`, {
      headers: { 'cio-org-id': admin.organizationId }
    });
    expect(forbidden.status()).toBe(403);

    await learnerPage.goto('/lms/practice');
    await expect(learnerPage.locator(`a[href="/lms/practice/${created.id}"]`).first()).toBeVisible();
    await expect(learnerPage.locator(`a[href="/lms/practice/${copy.id}"]`)).toHaveCount(0);
    await learnerPage.goto(`/lms/practice/${copy.id}`);
    await expect(
      learnerPage.getByText(
        /This scenario does not exist or is hidden|Không tìm thấy tình huống này hoặc tình huống đã bị ẩn/
      )
    ).toBeVisible();
    await expect(learnerPage.getByTestId('practice-call-start')).toHaveCount(0);
  } finally {
    await learnerContext.close();
    await authorApi.dispose();
    await admin.api.dispose();
  }
});
