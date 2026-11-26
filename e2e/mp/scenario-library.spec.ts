import { randomUUID } from 'node:crypto';
import { expect, request, test } from '@playwright/test';
import { apiCall, BASE_URL, createEmployee, signInAdmin } from '../helpers/mp';

type Scenario = {
  id: string;
  title: string;
  isPublished: boolean;
};

const scenarioPath = '/practice/scenarios';
const managePath = `${scenarioPath}/manage`;

test('L&D discovers and manages scenarios using Vietnamese search and combined filters on mobile', async ({ page }) => {
  test.setTimeout(150_000);
  const run = randomUUID().slice(0, 8).toUpperCase();
  const password = randomUUID() + 'Aa1!';
  const authorCode = 'SLIB' + run;
  const admin = await signInAdmin();
  const authorApi = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });

  try {
    const author = await createEmployee(admin, {
      code: authorCode,
      name: 'Scenario librarian ' + run,
      email: `scenario-library-${run.toLowerCase()}@e2e.test`,
      roles: ['LND']
    });
    await apiCall(admin, 'post', '/employees/activation', { token: author.token, password });
    const login = await authorApi.post('/api/auth/sign-in/email', { data: { email: authorCode, password } });
    expect(login.ok()).toBe(true);
    const lnd = { api: authorApi, organizationId: admin.organizationId };
    expect((await apiCall(lnd, 'get', '/employees/access')).data).toMatchObject({ canManageCourses: true });

    const skillName = 'Lắng nghe chủ động ' + run;
    const otherSkillName = 'Giải quyết vấn đề ' + run;
    const { data: skill } = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills', { name: skillName });
    const { data: otherSkill } = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills', {
      name: otherSkillName
    });

    const source = {
      title: `Đổi gói dịch vụ ${run}`,
      summary: `Xử lý khiếu nại ${run}`,
      topic: `Hóa đơn điện tử ${run}`,
      customerName: `Đặng Thị Lan ${run}`,
      difficulty: 'HARD',
      persona: `Private persona ${run}`,
      objective: `Private objective ${run}`,
      tip: `Private tip ${run}`,
      hiddenContext: `Private context ${run}`,
      openingLine: `Private opening ${run}`,
      evaluationCriteria: `Private criteria ${run}`,
      voiceId: null,
      isPublished: true,
      skillIds: [skill.id]
    };
    const createScenario = async (fields: Partial<typeof source>) =>
      (await apiCall<{ data: Scenario }>(lnd, 'post', scenarioPath, { ...source, ...fields })).data;

    const published = await createScenario({});
    const draft = await createScenario({
      title: `Tình huống nháp ${run}`,
      summary: 'Mô tả bản nháp',
      topic: 'Chăm sóc khách hàng',
      customerName: 'Nguyễn Văn Nam',
      isPublished: false
    });
    const easy = await createScenario({
      title: `Tình huống dễ ${run}`,
      summary: 'Mô tả tình huống dễ',
      topic: 'Chăm sóc khách hàng',
      customerName: 'Nguyễn Văn Nam',
      difficulty: 'EASY'
    });
    const other = await createScenario({
      title: `Tình huống kỹ năng khác ${run}`,
      summary: 'Mô tả tình huống khác',
      topic: 'Chăm sóc khách hàng',
      customerName: 'Nguyễn Văn Nam',
      skillIds: [otherSkill.id]
    });
    const managed = async () => (await apiCall<{ data: Scenario[] }>(lnd, 'get', managePath)).data;
    const total = (await managed()).length;

    await page.context().addCookies((await authorApi.storageState()).cookies);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/practice');
    await expect(page).toHaveURL('/practice');

    const search = page.getByRole('searchbox', { name: /^(Search scenarios|Tìm tình huống)$/ });
    const publication = page.getByRole('button', { name: /^(Publication status|Trạng thái xuất bản)$/ });
    const difficulty = page.getByRole('button', { name: /^(Difficulty|Độ khó)$/ });
    const skillFilter = page.getByRole('button', { name: /^(Linked skill|Kỹ năng liên kết)$/ });
    const count = page.getByTestId('practice-scenario-count');
    const reset = page.getByTestId('practice-scenario-reset');
    const noMatches = page.getByTestId('practice-scenario-no-matches');
    const row = (scenario: Scenario) => page.getByRole('row').filter({ hasText: scenario.title });
    const expectCount = async (matching: number) => {
      await expect(count).toHaveText(
        new RegExp(`^(Showing ${matching} of ${total} scenarios|Hiển thị ${matching}/${total} tình huống)$`)
      );
      await expect(page.getByRole('row').filter({ has: page.getByRole('switch') })).toHaveCount(matching);
    };
    const select = async (control: ReturnType<typeof page.getByRole>, name: string | RegExp) => {
      await control.click();
      await page.getByRole('option', { name, exact: true }).click();
    };

    await expectCount(total);
    await expect(skillFilter).toBeEnabled();
    await expect(reset).toBeDisabled();
    for (const scenario of [published, draft, easy, other]) await expect(row(scenario)).toBeVisible();

    const listRequests: string[] = [];
    page.on('request', (req) => {
      if (req.method() === 'GET' && new URL(req.url()).pathname === `/proxy${managePath}`) {
        listRequests.push(req.url());
      }
    });

    for (const query of ['DOI GOI DICH VU', 'xu ly khieu nai', 'dang thi lan', 'hoa don dien tu']) {
      await search.fill(`${query} ${run.toLowerCase()}`);
      await expectCount(1);
      await expect(row(published)).toBeVisible();
    }
    await search.fill(`đổi gói dịch vụ ${run}`.normalize('NFD'));
    await expectCount(1);

    await search.evaluate((input, text) => {
      input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      (input as HTMLInputElement).value = text;
      input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, data: text }));
    }, `unmatched ${run}`);
    await expectCount(1);
    await search.dispatchEvent('compositionend');
    await expectCount(0);
    await expect(noMatches).toBeVisible();

    for (const query of ['Private persona', 'Private context', 'Private opening', 'Private criteria', 'Private tip']) {
      await search.fill(`${query} ${run}`);
      await expectCount(0);
    }
    await noMatches.getByRole('button', { name: /^(Reset filters|Xóa bộ lọc)$/ }).click();
    await expect(search).toHaveValue('');
    await expectCount(total);

    await search.fill(run);
    await expectCount(4);
    await select(publication, /^(Published|Đã xuất bản)$/);
    await expectCount(3);
    await select(difficulty, /^(Hard|Khó)$/);
    await expectCount(2);
    await select(skillFilter, skillName);
    await expectCount(1);
    await expect(row(published)).toBeVisible();
    await expect(row(draft)).toHaveCount(0);
    await expect(row(easy)).toHaveCount(0);
    await expect(row(other)).toHaveCount(0);
    expect(listRequests).toEqual([]);
    await expect(page).toHaveURL('/practice');

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(361);
    for (const control of [search, publication, difficulty, skillFilter, reset]) {
      const bounds = await control.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(361);
    }

    await row(published).getByRole('button').filter({ hasText: published.title }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByTestId('practice-scenario-title')).toHaveValue(published.title);
    await dialog.getByTestId('practice-scenario-preview-toggle').click();
    await expect(dialog.getByTestId('practice-scenario-preview')).toBeVisible();
    await dialog.getByTestId('practice-scenario-preview-toggle').click();
    await dialog.getByRole('button', { name: /^(Cancel|Hủy)$/ }).click();
    await expect(dialog).toHaveCount(0);
    await expectCount(1);

    await row(published).getByRole('switch').click();
    await expectCount(0);
    await expect(noMatches).toBeVisible();
    await expect(search).toHaveValue(run);
    await expect(skillFilter).toContainText(skillName);
    expect((await managed()).find((scenario) => scenario.id === published.id)?.isPublished).toBe(false);

    await select(publication, /^(Draft|Bản nháp)$/);
    await expectCount(2);
    await expect(row(published)).toBeVisible();
    await expect(row(draft)).toBeVisible();
    await reset.click();
    await expectCount(total);
    await expect(reset).toBeDisabled();
    await expect(noMatches).toHaveCount(0);
    await expect(search).toHaveValue('');
    await expect.poll(async () => (await publication.innerText()).trim()).toMatch(/^(All statuses|Mọi trạng thái)$/);
    await expect.poll(async () => (await difficulty.innerText()).trim()).toMatch(/^(All difficulties|Mọi độ khó)$/);
    await expect.poll(async () => (await skillFilter.innerText()).trim()).toMatch(/^(All skills|Mọi kỹ năng)$/);
  } finally {
    await authorApi.dispose();
    await admin.api.dispose();
  }
});
