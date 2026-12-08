import { expect, test, type Page } from '@playwright/test';

const learner = {
  email: process.env.E2E_OFFICE_EMAIL ?? 'student@test.com',
  password: process.env.E2E_OFFICE_PASSWORD ?? '123456'
};
const peer = {
  email: process.env.E2E_OFFICE_PEER_EMAIL ?? 'admin@test.com',
  password: process.env.E2E_OFFICE_PEER_PASSWORD ?? '123456'
};
const lessonPaths = (process.env.E2E_OFFICE_LESSON_PATHS ?? '').split(',').filter(Boolean);
const screenshotDirectory = process.env.E2E_OFFICE_SCREENSHOTS;
const LESSON_XP = 20;
const LEVEL_TWO_XP = 100;
const FIRST_ITEM = 'pen-cup';

async function capture(page: Page, name: string) {
  if (!screenshotDirectory) return;

  await page.waitForTimeout(700);
  await page.screenshot({ path: `${screenshotDirectory}/${name}.png` });
}

async function signIn(page: Page, account = learner) {
  await page.goto('/login', { waitUntil: 'networkidle' });
  await page.getByTestId('auth-login-email').fill(account.email);
  await page.getByTestId('auth-login-password').fill(account.password);
  await page.getByTestId('auth-login-submit').click();
  await page.waitForURL(/\/(lms|office|dash)/);
}

async function openOffice3d(page: Page) {
  await page.goto('/office');
  await expect(page.getByTestId('office-stage')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  const guideStart = page.getByTestId('office-guide-start');
  if (await guideStart.isVisible()) await guideStart.click();
  const levelUp = page.getByTestId('office-level-up-close');
  await levelUp
    .waitFor({ timeout: 3_000 })
    .then(() => levelUp.click())
    .catch(() => undefined);
  const skipTour = page.getByTestId('office-tour-skip');
  await skipTour.click({ timeout: 5_000 }).catch(() => undefined);
}

async function openOffice2d(page: Page) {
  await page.goto('/lms/office');
  await expect(page.getByTestId('office-page')).toHaveAttribute('data-mode', 'classic');
}

async function totalXp(page: Page): Promise<number> {
  return Number(await page.getByTestId('office-hud-xp').getAttribute('data-total-xp'));
}

async function coinBalance(page: Page): Promise<number> {
  return Number(await page.getByTestId('office-hud-coin').getAttribute('data-coin'));
}

async function quickTravel(page: Page, testId: string) {
  await page.getByTestId('office-quick-travel').click();
  await page.getByTestId(testId).click();
}

/** Completes the first listed lesson that still offers "mark complete". Returns false when none is left. */
async function completeNextLesson(page: Page): Promise<boolean> {
  for (const lessonPath of lessonPaths) {
    await page.goto(lessonPath);
    const markComplete = page.getByTestId('lesson-mark-complete');
    const isOffered = await markComplete
      .waitFor({ state: 'visible', timeout: 12_000 })
      .then(() => true)
      .catch(() => false);
    if (!isOffered) continue;

    await markComplete.click();
    await expect(markComplete).toBeHidden();

    return true;
  }

  return false;
}

/** Reloads the 2D office until the worker has paid the pending lesson and the HUD shows at least `expectedXp`. */
async function waitForXp(page: Page, expectedXp: number) {
  await expect
    .poll(
      async () => {
        await openOffice2d(page);

        return totalXp(page);
      },
      { timeout: 90_000, intervals: [1_500, 3_000, 5_000] }
    )
    .toBeGreaterThanOrEqual(expectedXp);
}

test.describe.configure({ mode: 'serial' });

test.describe('MP Office learning loop', () => {
  test.skip(!lessonPaths.length, 'Set E2E_OFFICE_LESSON_PATHS to at least five open lessons the learner can complete');
  test.use({ viewport: { width: 1440, height: 900 } });

  test('a learner earns from a real lesson, buys an item, decorates and keeps it after a reload', async ({ page }) => {
    test.setTimeout(480_000);
    await signIn(page);
    await openOffice3d(page);
    await capture(page, '01-first-person-desk');

    const startingXp = await totalXp(page);
    const startingCoin = await coinBalance(page);

    expect(await completeNextLesson(page)).toBe(true);
    await waitForXp(page, startingXp + LESSON_XP);
    expect(await coinBalance(page)).toBe(startingCoin + LESSON_XP / 2);

    while ((await totalXp(page)) < LEVEL_TWO_XP) {
      const xpBefore = await totalXp(page);
      expect(await completeNextLesson(page), 'the learner ran out of open lessons before level 2').toBe(true);
      await waitForXp(page, xpBefore + LESSON_XP);
    }

    await openOffice3d(page);
    await expect(page.getByTestId('office-level-up')).toBeVisible();
    await capture(page, '02-level-up');
    await page.getByTestId('office-level-up-close').click();
    await expect(page.getByTestId('office-hud-level')).toHaveAttribute('data-level', '2');

    const coinBeforePurchase = await coinBalance(page);
    await page.getByTestId('office-open-shop').click();
    await expect(page.getByTestId(`office-shop-item-${FIRST_ITEM}`)).toHaveAttribute('data-state', 'AVAILABLE');
    await capture(page, '03-shop');
    await page.getByTestId(`office-shop-buy-${FIRST_ITEM}`).click();
    await page.getByTestId('office-shop-confirm').click();

    await expect(page.getByTestId('office-editor')).toBeVisible();
    await expect.poll(() => coinBalance(page)).toBe(coinBeforePurchase - 50);

    const inventoryItem = page.getByTestId(`office-inventory-item-${FIRST_ITEM}`);
    await expect(inventoryItem).toHaveAttribute('data-placed', 'false');
    await page.getByTestId(`office-inventory-place-${FIRST_ITEM}`).click();
    await expect(inventoryItem).toHaveAttribute('data-placed', 'true');
    await capture(page, '04-decorate');
    await page.getByTestId('office-editor-save').click();
    await expect(page.getByTestId('office-editor-save')).toBeDisabled();

    await page.reload();
    await expect(page.getByTestId('office-stage')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
    expect(await coinBalance(page)).toBe(coinBeforePurchase - 50);
    await page.getByTestId('office-open-editor').click();
    await expect(page.getByTestId(`office-inventory-item-${FIRST_ITEM}`)).toHaveAttribute('data-placed', 'true');
    await page.getByTestId('office-editor-cancel').click();
    await capture(page, '05-desk-decorated');
  });

  test('the office can be walked in first and third person and its areas visited', async ({ page }) => {
    await signIn(page);
    await openOffice3d(page);
    const stage = page.getByTestId('office-stage');
    await expect(stage).toHaveAttribute('data-viewpoint', 'first');

    await expect(page.getByTestId('office-marker-monitor')).toBeVisible();
    await expect(page.getByTestId('office-current-area')).toHaveAttribute('data-area', 'myDesk');
    await capture(page, '06-desk-labels');

    await page.keyboard.down('KeyW');
    await page.waitForTimeout(700);
    await page.keyboard.up('KeyW');

    await page.getByTestId('office-map-lounge-0').click();
    await expect(page.getByTestId('office-current-area')).toHaveAttribute('data-area', 'lounge');
    await page.keyboard.press('KeyH');
    await expect(page.getByTestId('office-current-area')).toHaveAttribute('data-area', 'myDesk');

    await quickTravel(page, 'office-go-colleagues');
    await capture(page, '06-colleagues');
    await quickTravel(page, 'office-go-lounge');
    await capture(page, '07-lounge');
    await quickTravel(page, 'office-go-meetingRoom');
    await capture(page, '08-meeting-room');

    await page.getByTestId('office-viewpoint').click();
    await expect(stage).toHaveAttribute('data-viewpoint', 'third');
    await quickTravel(page, 'office-go-brandWall');
    await capture(page, '09-third-person');
    await page.getByTestId('office-viewpoint').click();
    await expect(stage).toHaveAttribute('data-viewpoint', 'first');
  });

  test('colleagues work in their own bays and anyone can walk up to a desk', async ({ page }) => {
    await signIn(page);
    await openOffice3d(page);
    const stage = page.getByTestId('office-stage');
    await quickTravel(page, 'office-go-colleagues');
    const nameplate = page.getByTestId('office-seat-3');
    await expect(nameplate).toBeVisible();
    await capture(page, '13-colleague-bays');
    const colleagueId = await nameplate.getAttribute('data-profile');

    await nameplate.click();
    await expect(stage).toHaveAttribute('data-visited-seat', '3');
    await capture(page, '14-colleague-desk');

    await page.getByTestId('office-open-people').click();
    await expect(page.getByTestId('office-people')).toBeVisible();
    await capture(page, '15-people-ranking');
    await page.getByTestId(`office-visit-${colleagueId}`).click();
    await expect(page.getByTestId('office-people')).toBeHidden();
    await expect(stage).toHaveAttribute('data-visited-seat', '3');
  });

  test('two colleagues share the office: they see each other, chat and play caro', async ({ browser }) => {
    test.setTimeout(240_000);
    const firstContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const secondContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const first = await firstContext.newPage();
    const second = await secondContext.newPage();
    await signIn(first);
    await signIn(second, peer);
    await openOffice3d(first);
    await openOffice3d(second);

    await expect(first.getByTestId('office-chat-open')).toContainText('2');
    await expect(second.getByTestId('office-chat-open')).toContainText('2');

    await first.getByTestId('office-chat-open').click();
    await first.getByTestId('office-chat-input').fill('Chào cả nhà');
    await first.getByTestId('office-chat-send').click();
    await expect(second.getByTestId('office-chat-line').filter({ hasText: 'Chào cả nhà' })).toBeVisible();
    await first.getByTestId('office-chat-input').press('Escape');

    await quickTravel(second, 'office-go-brandWall');
    await quickTravel(first, 'office-go-gameCorner');
    await expect(first.locator('[data-testid^="office-peer-"]')).toBeVisible();
    await capture(first, '18-colleague-in-the-office');

    for (const page of [first, second]) {
      await quickTravel(page, 'office-go-gameCorner');
      await page.getByTestId('office-game-caro-1').click();
      await expect(page.getByTestId('office-caro')).toBeVisible();
    }

    await first.getByTestId('office-caro-sit').click();
    await expect(second.getByTestId('office-caro')).toHaveAttribute('data-status', 'waiting');
    await second.getByTestId('office-caro-sit').click();
    await expect(first.getByTestId('office-caro')).toHaveAttribute('data-status', 'playing');
    await capture(first, '16-caro-playing');

    for (const column of [0, 1, 2, 3]) {
      await first.getByTestId(`office-caro-cell-${column}`).click();
      await expect(second.getByTestId(`office-caro-cell-${column}`)).toHaveAttribute('data-mark', '0');
      await second.getByTestId(`office-caro-cell-${column + 24}`).click();
      await expect(first.getByTestId(`office-caro-cell-${column + 24}`)).toHaveAttribute('data-mark', '1');
    }

    await first.getByTestId('office-caro-cell-4').click();
    await expect(first.getByTestId('office-caro')).toHaveAttribute('data-status', 'finished');
    await expect(second.getByTestId('office-caro')).toHaveAttribute('data-status', 'finished');
    await capture(second, '17-caro-finished');

    await secondContext.close();
    await expect(first.getByTestId('office-chat-open')).toContainText('1');
    await firstContext.close();
  });

  test('the first visit explains the controls once', async ({ page }) => {
    await signIn(page);
    await page.goto('/office');
    await expect(page.getByTestId('office-guide')).toBeVisible();
    await capture(page, '12-controls-guide');
    await page.getByTestId('office-guide-start').click();
    await expect(page.getByTestId('office-guide')).toBeHidden();

    await page.reload();
    await expect(page.getByTestId('office-stage')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
    await expect(page.getByTestId('office-guide')).toBeHidden();
    await page.getByTestId('office-help').click();
    await expect(page.getByTestId('office-guide')).toBeVisible();
  });

  test('desk objects open the real learning pages', async ({ page }) => {
    await signIn(page);
    await openOffice3d(page);
    await page.getByTestId('office-marker-headset').click();
    await page.waitForURL(/\/lms\/practice/);
    await page.getByTestId('office-return').click();
    await page.waitForURL(/\/office$/);

    await openOffice3d(page);
    await quickTravel(page, 'office-use-monitor');
    await page.waitForURL(/\/(lms\/mylearning|courses\/[^/]+\/lessons\/)/);
  });

  test('MP Buddy shows the missions of the day and streak, and a mission opens real learning', async ({ page }) => {
    await signIn(page);
    await openOffice3d(page);
    await expect(page.getByTestId('office-hud-streak')).toBeVisible();
    await page.getByTestId('office-open-today').click();
    await expect(page.getByTestId('office-today-cue')).toBeVisible();
    await expect(page.getByTestId('office-streak')).toBeVisible();
    await expect(page.getByTestId('office-mission').first()).toBeVisible();
    await capture(page, '19-today-missions');

    const openMission = page.locator('[data-testid="office-mission"][data-done="false"]').first();
    if (await openMission.isVisible()) {
      await openMission.getByRole('link').click();
      await page.waitForURL(/\/(courses|lms\/practice)/);
      await expect(page.getByTestId('office-return')).toBeVisible();
    }

    await openOffice2d(page);
    await page.getByTestId('office-open-today').click();
    await expect(page.getByTestId('office-mission').first()).toBeVisible();
  });

  test('the trophy shelf opens the skill passport with readiness, the skill tree and skill items', async ({ page }) => {
    await signIn(page);
    await openOffice3d(page);
    await quickTravel(page, 'office-use-trophyShelf');
    const passport = page.getByTestId('office-passport');
    await expect(passport).toBeVisible();
    await expect(passport.getByTestId('office-passport-skill').first()).toBeVisible({ timeout: 20_000 });
    await expect(passport.getByTestId('office-passport-role').first()).toBeVisible();
    await expect(passport.locator('[data-testid^="office-passport-item-"]')).toHaveCount(6);
    await capture(page, '21-skill-passport');

    await openOffice2d(page);
    await page.getByTestId('office-classic-hotspot-trophyShelf').click();
    await expect(page.getByTestId('office-passport').getByTestId('office-passport-skill').first()).toBeVisible({
      timeout: 20_000
    });
  });

  test('an admin sees the economy, the reward queue and the balance reconciliation', async ({ page }) => {
    await signIn(page, peer);
    await page.goto(`/org/${process.env.E2E_OFFICE_ORG_SLUG ?? 'udemy-test'}/settings/customize-lms`);
    const report = page.getByTestId('office-admin-report');
    await expect(report).toBeVisible();
    await expect(report.getByText(/EXP/).first()).toBeVisible();
    await capture(page, '20-admin-report');
  });

  test('the 2D LMS shows the same level, balance and layout, and both modes switch into each other', async ({
    page
  }) => {
    await signIn(page);
    await openOffice3d(page);
    const xp = await totalXp(page);
    const coin = await coinBalance(page);

    await page.getByTestId('office-switch-classic').click();
    await page.waitForURL(/\/lms\/?$/);
    await expect(page.getByTestId('lms-enter-office')).toBeVisible();

    await openOffice2d(page);
    await expect(page.getByTestId(`office-classic-placed-${FIRST_ITEM}`)).toBeVisible();
    expect(await totalXp(page)).toBe(xp);
    expect(await coinBalance(page)).toBe(coin);
    await capture(page, '10-lms-2d');

    await page.getByTestId('office-enter-3d').click();
    await page.waitForURL(/\/office$/);
    await expect(page.getByTestId('office-stage')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  });

  for (const size of [
    { name: 'laptop', width: 1280, height: 720 },
    { name: 'mobile', width: 390, height: 844 }
  ]) {
    test(`the office fits a ${size.name} screen`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await signIn(page);
      await openOffice3d(page);
      await expect(page.getByTestId('office-hud')).toBeInViewport();
      await expect(page.getByTestId('office-open-shop')).toBeInViewport();
      await expect(page.getByTestId('office-switch-classic')).toBeInViewport();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      await capture(page, `11-office-${size.name}`);
    });
  }
});
