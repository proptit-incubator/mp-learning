import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { apiCall, BASE_URL, createEmployee, signInAdmin, type AdminSession } from '../helpers/mp';

const password = 'E2e-skill-history-password-1';
const historyPath = '/skills/history/me';
const emptyTitle = /^(No assessments found|Không có lượt đánh giá)$/;

type Rating = { id: string; skillId: string; level: number; source: string; createdAt: string };

async function activate(page: Page, token: string) {
  await page.goto('/activate?token=' + token);
  await page.locator('#activation-password').fill(password);
  await page.locator('#activation-confirm').fill(password);
  await page.getByTestId('employee-activate').click();
  await expect(page.getByTestId('employee-activation-done')).toBeVisible();
}

async function signIn(page: Page, employeeCode: string, organizationId: string) {
  await page.goto('/login');
  await page.getByTestId('auth-login-email').fill(employeeCode);
  await page.getByTestId('auth-login-password').fill(password);
  await page.getByTestId('auth-login-submit').click();
  await expect(page).toHaveURL(/\/lms$/);
  return { api: page.request, organizationId };
}

async function ownProfile(session: AdminSession) {
  const { data } = await apiCall<{ data: { employee: { profileId: string } } }>(session, 'get', '/skills/profile/me');
  return data.employee.profileId;
}

async function rate(session: AdminSession, profileId: string, skillId: string, level: number, comment: string) {
  const { data } = await apiCall<{ data: Rating }>(session, 'post', '/skills/ratings', {
    profileId,
    skillId,
    level,
    comment
  });
  return data;
}

function historyItem(rating: Rating, skillName: string) {
  return {
    id: rating.id,
    skillId: rating.skillId,
    skillName,
    skillStatus: 'ACTIVE',
    level: rating.level,
    source: rating.source,
    createdAt: rating.createdAt
  };
}

test('an employee sees only their recorded skill assessments and can filter on a phone', async ({ page, browser }) => {
  test.setTimeout(150_000);
  const run = randomUUID().slice(0, 8).toUpperCase();
  const listeningName = 'History listening ' + run;
  const closingName = 'History closing ' + run;
  const peerSkillName = 'History peer only ' + run;
  const privateComment = 'Synthetic private assessment note ' + run;
  const admin = await signInAdmin();
  const learnerContext = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 360, height: 800 } });
  const peerContext = await browser.newContext({ baseURL: BASE_URL });

  try {
    const managerCode = 'HISTM' + run;
    const learnerCode = 'HISTL' + run;
    const peerCode = 'HISTP' + run;
    const manager = await createEmployee(admin, {
      code: managerCode,
      name: 'History manager ' + run,
      email: `history-manager-${run.toLowerCase()}@e2e.test`
    });
    await activate(page, manager.token);
    const learner = await createEmployee(admin, {
      code: learnerCode,
      name: 'History learner ' + run,
      email: `history-learner-${run.toLowerCase()}@e2e.test`,
      managerId: manager.employeeId
    });
    const peer = await createEmployee(admin, {
      code: peerCode,
      name: 'History peer ' + run,
      email: `history-peer-${run.toLowerCase()}@e2e.test`,
      managerId: manager.employeeId
    });
    const learnerPage = await learnerContext.newPage();
    const peerPage = await peerContext.newPage();
    await activate(learnerPage, learner.token);
    await activate(peerPage, peer.token);

    const { data: listening } = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills', {
      name: listeningName
    });
    const { data: closing } = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills', { name: closingName });
    const { data: peerSkill } = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills', {
      name: peerSkillName
    });
    const { data: role } = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills/roles', {
      name: 'History role ' + run,
      skills: [
        { skillId: listening.id, targetLevel: 3, isCore: true },
        { skillId: closing.id, targetLevel: 3, isCore: true }
      ]
    });
    await apiCall(admin, 'put', `/skills/roles/${role.id}/employees`, { add: [learner.employeeId, peer.employeeId] });

    const learnerSession = await signIn(learnerPage, learnerCode, admin.organizationId);
    const peerSession = await signIn(peerPage, peerCode, admin.organizationId);
    const managerSession = await signIn(page, managerCode, admin.organizationId);
    const learnerProfileId = await ownProfile(learnerSession);
    const peerProfileId = await ownProfile(peerSession);

    await learnerPage.goto('/lms/skills');
    const historyLink = learnerPage.getByTestId('my-skills-assessment-history');
    await expect(historyLink).toHaveAttribute('href', '/lms/skills/history');
    await historyLink.click();
    await expect(learnerPage).toHaveURL('/lms/skills/history');
    const history = learnerPage.getByTestId('skill-assessment-history');
    const rows = history.getByTestId('assessment-history-row');
    await expect(history.getByRole('heading', { name: emptyTitle })).toBeVisible();
    expect(await apiCall(learnerSession, 'get', historyPath)).toEqual({
      success: true,
      data: { items: [], skills: [], nextCursor: null }
    });

    const selfRating = await rate(learnerSession, learnerProfileId, listening.id, 1, privateComment);
    const closingRating = await rate(learnerSession, learnerProfileId, closing.id, 2, privateComment);
    const managerRating = await rate(managerSession, learnerProfileId, listening.id, 3, privateComment);
    const peerRating = await rate(peerSession, peerProfileId, peerSkill.id, 4, privateComment);
    expect(selfRating.source).toBe('SELF');
    expect(closingRating.source).toBe('SELF');
    expect(managerRating.source).toBe('MANAGER');
    expect(peerRating.source).toBe('SELF');

    const expectedItems = [
      historyItem(managerRating, listeningName),
      historyItem(closingRating, closingName),
      historyItem(selfRating, listeningName)
    ];
    const expectedSkills = [
      { id: closing.id, name: closingName, status: 'ACTIVE' },
      { id: listening.id, name: listeningName, status: 'ACTIVE' }
    ];
    expect(await apiCall(learnerSession, 'get', historyPath)).toEqual({
      success: true,
      data: { items: expectedItems, skills: expectedSkills, nextCursor: null }
    });
    expect(await apiCall(peerSession, 'get', historyPath)).toEqual({
      success: true,
      data: {
        items: [historyItem(peerRating, peerSkillName)],
        skills: [{ id: peerSkill.id, name: peerSkillName, status: 'ACTIVE' }],
        nextCursor: null
      }
    });
    expect(await apiCall(learnerSession, 'get', `${historyPath}?skillId=${peerSkill.id}`)).toEqual({
      success: true,
      data: { items: [], skills: expectedSkills, nextCursor: null }
    });
    const headers = { 'cio-org-id': admin.organizationId };
    const foreignCursor = await learnerPage.request.get(`/proxy${historyPath}?before=${peerRating.id}`, { headers });
    expect(foreignCursor.status()).toBe(400);
    const foreignProfile = await learnerPage.request.get(`/proxy${historyPath}?profileId=${peerProfileId}`, {
      headers
    });
    expect(foreignProfile.status()).toBe(400);
    const foreignOrg = await learnerPage.request.get(`/proxy${historyPath}`, {
      headers: { 'cio-org-id': randomUUID() }
    });
    expect(foreignOrg.status()).toBe(404);
    const foreignOrgBody = await foreignOrg.json();
    expect(foreignOrgBody).toMatchObject({ success: false, code: 'ORGANIZATION_NOT_FOUND' });
    expect(foreignOrgBody).not.toHaveProperty('data');

    await learnerPage.reload();
    await expect(rows).toHaveCount(3);
    for (const [index, item] of expectedItems.entries()) {
      const row = rows.nth(index);
      await expect(row).toHaveAttribute('data-rating-id', item.id);
      await expect(row).toHaveAttribute('data-source', item.source);
      await expect(row.getByRole('heading', { name: item.skillName })).toBeVisible();
      await expect(row).toContainText(new RegExp(`(?:Level|Mức) ${item.level} ·`));
      await expect(row).toContainText(
        item.source === 'SELF' ? /Self rating|Tự đánh giá/ : /Manager rating|Quản lý đánh giá/
      );
      const date = new Date(item.createdAt);
      const time = row.locator('time');
      await expect(time).toHaveAttribute('datetime', date.toISOString());
      const formattedDates = ['vi', 'en'].map((locale) =>
        new Intl.DateTimeFormat(locale, {
          dateStyle: 'medium',
          timeStyle: 'medium',
          timeZone: 'Asia/Ho_Chi_Minh'
        }).format(date)
      );
      expect(formattedDates).toContain(await time.innerText());
    }
    await expect(history).not.toContainText(privateComment);
    await expect(history).not.toContainText(peerSkillName);
    const skillSelect = history.getByTestId('assessment-history-skill');
    const sourceSelect = history.getByTestId('assessment-history-source');
    await skillSelect.click();
    await expect(learnerPage.getByRole('option', { name: peerSkillName })).toHaveCount(0);
    await learnerPage.getByRole('option', { name: listeningName }).click();
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toHaveAttribute('data-rating-id', managerRating.id);
    await expect(rows.nth(1)).toHaveAttribute('data-rating-id', selfRating.id);
    await sourceSelect.click();
    await learnerPage.getByTestId('assessment-history-source-MANAGER').click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toHaveAttribute('data-rating-id', managerRating.id);
    await sourceSelect.click();
    await learnerPage.getByTestId('assessment-history-source-PRACTICE').click();
    await expect(history.getByRole('heading', { name: emptyTitle })).toBeVisible();
    await expect(rows).toHaveCount(0);
    await history.getByRole('button', { name: /^(Clear filters|Xóa bộ lọc)$/ }).click();
    await expect(rows).toHaveCount(3);
    expect(await learnerPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(361);
    await history.getByRole('link', { name: /^(My skills|Kỹ năng của tôi)$/ }).click();
    await expect(learnerPage).toHaveURL('/lms/skills');
    await expect(historyLink).toBeVisible();
    await historyLink.click();
    await expect(learnerPage).toHaveURL('/lms/skills/history');
    await expect(rows).toHaveCount(3);

    await peerPage.goto('/lms/skills/history');
    const peerHistory = peerPage.getByTestId('skill-assessment-history');
    const peerRows = peerHistory.getByTestId('assessment-history-row');
    await expect(peerRows).toHaveCount(1);
    await expect(peerRows.first()).toHaveAttribute('data-rating-id', peerRating.id);
    await expect(peerRows.first()).toContainText(peerSkillName);
    await expect(peerHistory).not.toContainText(listeningName);
    await expect(peerHistory).not.toContainText(closingName);
  } finally {
    await learnerContext.close();
    await peerContext.close();
    await admin.api.dispose();
  }
});
