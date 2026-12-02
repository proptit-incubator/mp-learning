import { randomUUID } from 'node:crypto';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { apiCall, createCourse, createEmployee, signInAdmin, type AdminSession } from '../helpers/mp';

/**
 * MP Office on an empty database, as CI runs it: L&D switches the office on and assigns a course, the employee opens
 * the office, learns the day's mission on the desk monitor without leaving the office and is paid for it, and the
 * administrator sees the economy. Needs the jobs worker running, since rewards are paid by it.
 */
test.describe.configure({ mode: 'serial' });

const RUN = randomUUID().slice(0, 6).toUpperCase();
const EMPLOYEE = { code: `OF${RUN}`, name: 'Trần Thị Văn Phòng', email: `office-${RUN.toLowerCase()}@e2e.test` };
const PASSWORD = 'E2e-office-password-1';
/** Sign-in is limited to a few attempts per address in a short window; the suite waits it out when it hits it. */
const SIGN_IN_WINDOW_MS = 11_000;
const COURSE_TITLE = `Kỹ năng giao tiếp ${RUN}`;

let session: AdminSession;
let activationToken = '';
let siteName = '';

let employeeCookies: Awaited<ReturnType<BrowserContext['cookies']>> = [];

/** Signs the employee in once and reuses the session afterwards, since sign-in is rate limited per address. */
async function signInEmployee(page: Page) {
  if (employeeCookies.length) {
    await page.context().addCookies(employeeCookies);

    return;
  }

  await page.goto('/login');
  await page.getByTestId('auth-login-email').fill(EMPLOYEE.code);
  await page.getByTestId('auth-login-password').fill(PASSWORD);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.getByTestId('auth-login-submit').click();
    const isSignedIn = await page
      .waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 8_000 })
      .then(() => true)
      .catch(() => false);
    if (isSignedIn) break;

    await page.waitForTimeout(SIGN_IN_WINDOW_MS);
  }
  await expect(page).not.toHaveURL(/\/login/);
  employeeCookies = await page.context().cookies();
}

async function openOffice(page: Page) {
  await page.goto('/office');
  await expect(page.getByTestId('office-stage')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  const levelUp = page.getByTestId('office-level-up-close');
  await levelUp
    .waitFor({ timeout: 3_000 })
    .then(() => levelUp.click())
    .catch(() => undefined);
  const skipTour = page.getByTestId('office-tour-skip');
  await skipTour.click({ timeout: 15_000 }).catch(() => undefined);
}

async function totalXp(page: Page): Promise<number> {
  return Number(await page.getByTestId('office-hud-xp').getAttribute('data-total-xp'));
}

test.beforeAll(async () => {
  session = await signInAdmin();
  await apiCall(session, 'put', '/office/settings', { enabled: true });
  const courseId = await createCourse(session, COURSE_TITLE);
  const employee = await createEmployee(session, EMPLOYEE);
  activationToken = employee.token;
  await apiCall(session, 'post', '/employees/assignments', {
    courseIds: [courseId],
    employeeIds: [employee.employeeId],
    message: '',
    sendEmail: false
  });
  const account = await session.api.get('/proxy/account');
  siteName = (await account.json()).organizations[0]?.siteName ?? '';
});

test.afterAll(async () => {
  await session?.api.dispose();
});

test('the employee activates their account', async ({ page }) => {
  await page.goto(`/activate?token=${activationToken}`);
  await page.locator('#activation-password').fill(PASSWORD);
  await page.locator('#activation-confirm').fill(PASSWORD);
  await page.getByTestId('employee-activate').click();

  await expect(page.getByTestId('employee-activation-done')).toBeVisible();
});

test('the office opens at the desk with a plan for the day', async ({ page }) => {
  await signInEmployee(page);
  await openOffice(page);

  await expect(page.getByTestId('office-hud')).toBeVisible();
  await page.getByTestId('office-open-today').click();
  await expect(page.getByTestId('office-today')).toBeVisible();
  await expect(page.getByTestId('office-mission').first()).toBeVisible();
});

test('a mission is learnt on the desk monitor without leaving the office, and pays EXP', async ({ page }) => {
  await signInEmployee(page);
  await openOffice(page);
  const before = await totalXp(page);

  await page.getByTestId('office-open-today').click();
  await page.locator('[data-testid="office-mission"][data-done="false"] a').first().click();
  await expect(page.getByTestId('office-monitor')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/office');

  const lesson = page.frameLocator('[data-testid="office-monitor-frame"]');
  await lesson.getByTestId('lesson-mark-complete').click({ timeout: 60_000 });
  await expect(lesson.getByTestId('lesson-mark-complete')).toHaveCount(0);
  await page.getByTestId('office-monitor-close').click();
  await expect(page.getByTestId('office-monitor')).toHaveCount(0);

  await expect(page.getByTestId('office-reward-toast')).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => totalXp(page), { timeout: 30_000 }).toBeGreaterThan(before);
});

test('a colleague sees the finished course in the feed, and their kudos reach the learner', async ({ page }) => {
  const feed = await apiCall<{ data: { items: Array<{ key: string; kind: string; fullname: string }> } }>(
    session,
    'get',
    '/office/feed'
  );
  const moment = feed.data.items.find((item) => item.kind === 'COURSE_COMPLETED' && item.fullname === EMPLOYEE.name);
  expect(moment, 'the finished course is in the feed').toBeTruthy();
  await apiCall(session, 'post', '/office/feed/kudos', { itemKey: moment!.key, emoji: 'clap' });

  await signInEmployee(page);
  await openOffice(page);
  await expect(page.getByTestId('office-kudos-badge')).toHaveText('1');
  await page.getByTestId('office-open-people').click();
  await expect(page.getByTestId('office-feed')).toBeVisible();
  await expect(page.getByTestId('office-feed-received').first()).toBeVisible();
  await expect(page.getByTestId('office-kudos-badge')).toHaveCount(0);
});

test('the learner buys a streak protection with the Coin they earned', async ({ page }) => {
  await signInEmployee(page);
  await openOffice(page);
  await page.getByTestId('office-open-today').click();
  const freezes = page.getByTestId('office-streak-freezes');
  await expect(freezes).toHaveAttribute('data-monthly-left', '2');
  await expect(freezes).toHaveAttribute('data-owned', '0');
  await page.screenshot({ path: test.info().outputPath('streak-freezes.png') });

  await page.getByTestId('office-buy-freeze').click();
  await expect(freezes).toHaveAttribute('data-owned', '1');
});

test('the bookshelf offers personal picks', async ({ page }) => {
  await signInEmployee(page);
  await openOffice(page);
  await page.getByTestId('office-quick-travel').click();
  await page.getByTestId('office-use-bookshelf').click();

  await expect(page.getByTestId('office-discover')).toBeVisible();
});

test('the administrator sees the economy and an empty reward queue', async ({ page }) => {
  const { cookies } = await session.api.storageState();
  await page.context().addCookies(cookies);
  await page.goto(`/org/${siteName}/settings/customize-lms`);

  const report = page.getByTestId('office-admin-report');
  await expect(report).toBeVisible();
  await expect(page.getByTestId('office-admin-mismatches')).toHaveCount(0);
});
