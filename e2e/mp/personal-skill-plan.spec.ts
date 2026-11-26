import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { apiCall, BASE_URL, createEmployee, signInAdmin } from '../helpers/mp';

const PASSWORD = 'E2e-learner-password-1';

async function activateAndSignIn(page: Page, token: string, employeeCode: string) {
  await page.goto('/activate?token=' + token);
  await page.locator('#activation-password').fill(PASSWORD);
  await page.locator('#activation-confirm').fill(PASSWORD);
  await page.getByTestId('employee-activate').click();
  await expect(page.getByTestId('employee-activation-done')).toBeVisible();
  await page.goto('/login');
  await page.getByTestId('auth-login-email').fill(employeeCode);
  await page.getByTestId('auth-login-password').fill(PASSWORD);
  await page.getByTestId('auth-login-submit').click();
  await expect(page).toHaveURL(/\/lms$/);
  await page.goto('/lms/skills');
}

async function openAgenda(page: Page) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.replace(/\/$/, '') === '/proxy/skills/plan/me' &&
        response.request().method() === 'GET'
    ),
    page.goto('/lms/agenda')
  ]);
  expect(response.ok()).toBeTruthy();
  await expect(page.getByTestId('agenda-personal-goals-loading')).toHaveCount(0);
}

test('employees can manage private skill target dates and saved skills', async ({ page, browser }) => {
  test.setTimeout(150_000);
  const run = randomUUID().slice(0, 8).toUpperCase();
  const skillName = 'Personal plan skill ' + run;
  const scenarioTitle = 'Personal plan practice ' + run;
  const employeeCode = 'PLAN' + run;
  const otherCode = 'PEER' + run;
  const session = await signInAdmin();
  try {
    const employee = await createEmployee(session, {
      code: employeeCode,
      name: 'Personal plan learner',
      email: `plan-${run.toLowerCase()}@e2e.test`
    });
    const other = await createEmployee(session, {
      code: otherCode,
      name: 'Personal plan peer',
      email: `peer-${run.toLowerCase()}@e2e.test`
    });
    const skill = await apiCall<{ data: { id: string } }>(session, 'post', '/skills', { name: skillName });
    const role = await apiCall<{ data: { id: string } }>(session, 'post', '/skills/roles', {
      name: 'Personal plan role ' + run,
      skills: [{ skillId: skill.data.id, targetLevel: 2, isCore: true }]
    });
    await apiCall(session, 'put', '/skills/roles/' + role.data.id + '/employees', {
      add: [employee.employeeId, other.employeeId]
    });
    const scenario = await apiCall<{ data: { id: string } }>(session, 'post', '/practice/scenarios', {
      title: scenarioTitle,
      customerName: 'Synthetic caller',
      persona: 'Needs help verifying an order.',
      skillIds: [skill.data.id]
    });

    const addName = new RegExp(`^(Add ${skillName} to personal plan|Thêm ${skillName} vào kế hoạch cá nhân)$`);
    const removeName = new RegExp(`^(Remove ${skillName} from personal plan|Bỏ ${skillName} khỏi kế hoạch cá nhân)$`);
    const planName = /Personal skill plan|Kế hoạch phát triển kỹ năng cá nhân/;
    const emptyPlan = /What would you like to get better at\?|Bạn muốn cải thiện kỹ năng nào\?/;
    const initialDate = '2035-02-28';
    const nextDate = '2036-02-29';
    const planPath = `/skills/plan/me/${skill.data.id}`;

    await activateAndSignIn(page, employee.token, employeeCode);
    const plan = page.getByRole('region', { name: planName });
    const add = page.getByRole('button', { name: addName });
    await expect(plan.getByText(emptyPlan)).toBeVisible();
    const learner = { api: page.request, organizationId: session.organizationId };
    const headers = { 'cio-org-id': session.organizationId };
    const profile = await apiCall<{ profile: { id: string } }>(learner, 'get', '/account');
    const missing = await page.request.patch(`/proxy${planPath}`, { headers, data: { targetDate: initialDate } });
    expect(missing.status()).toBe(404);
    await add.click();
    const saved = plan.getByRole('listitem').filter({ hasText: skillName });
    await expect(saved).toBeVisible();
    await page.reload();
    await expect(saved).toBeVisible();
    await expect(
      saved.getByRole('link', { name: /Browse courses for this skill|Xem khóa học cho kỹ năng này/ })
    ).toHaveAttribute('href', '/lms/explore?skill=' + skill.data.id);
    await expect(saved.getByRole('link', { name: new RegExp(scenarioTitle) })).toHaveAttribute(
      'href',
      '/lms/practice/' + scenario.data.id
    );

    await saved.getByTestId('personal-skill-date-edit').click();
    const dateInput = saved.getByTestId('personal-skill-date-input');
    await expect(dateInput).toBeFocused();
    await dateInput.fill(initialDate);
    const dateEndpoint = (url: URL) => url.pathname.replace(/\/$/, '') === `/proxy${planPath}`;
    await page.route(dateEndpoint, (route) =>
      route.fulfill({ status: 503, json: { success: false, error: 'Temporary failure' } })
    );
    await saved.getByTestId('personal-skill-date-save').click();
    await expect(saved.getByRole('alert')).toBeVisible();
    await expect(dateInput).toHaveValue(initialDate);
    await expect(dateInput).toBeFocused();
    await page.unroute(dateEndpoint);
    await saved.getByTestId('personal-skill-date-save').click();
    const date = saved.getByTestId('personal-skill-saved-date');
    await expect(date).toHaveAttribute('datetime', initialDate);
    await page.reload();
    await expect(date).toHaveAttribute('datetime', initialDate);
    const planAfterPut = await apiCall<{ data: { items: { skillId: string; targetDate: string | null }[] } }>(
      learner,
      'put',
      planPath
    );
    expect(planAfterPut.data.items).toContainEqual(
      expect.objectContaining({ skillId: skill.data.id, targetDate: initialDate })
    );

    for (const data of [
      {},
      { targetDate: '2035-02-29' },
      { targetDate: '2035-2-28' },
      { targetDate: '2035-02-28T00:00:00Z' },
      { targetDate: nextDate, profileId: profile.profile.id }
    ]) {
      const invalid = await page.request.patch(`/proxy${planPath}`, { headers, data });
      expect(invalid.status()).toBe(400);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await saved.getByTestId('personal-skill-date-edit').click();
    await dateInput.fill(nextDate);
    await saved.getByTestId('personal-skill-date-save').click();
    await expect(date).toHaveAttribute('datetime', nextDate);

    await openAgenda(page);
    const personalGoals = page.getByTestId('agenda-personal-goals');
    const goal = personalGoals.getByTestId('agenda-item-personal-skill').filter({ hasText: skillName });
    await expect(goal).toBeVisible();
    await expect(goal.locator('time')).toHaveAttribute('datetime', nextDate);
    for (const group of ['overdue', 'today', 'upcoming']) {
      await expect(page.getByTestId(`agenda-${group}`).getByText(skillName, { exact: true })).toHaveCount(0);
    }
    await personalGoals.getByRole('link').click();
    await expect(saved).toBeVisible();
    await expect(date).toHaveAttribute('datetime', nextDate);

    const managerProfile = await apiCall(session, 'get', `/skills/profile/${profile.profile.id}`);
    const managerTeam = await apiCall(session, 'get', '/skills/team');
    const ownProfile = await apiCall(learner, 'get', '/skills/profile/me');
    const learnerHistory = await apiCall(learner, 'get', '/skills/history/me');
    for (const response of [managerProfile, managerTeam, ownProfile, learnerHistory]) {
      expect(JSON.stringify(response)).not.toContain('"targetDate"');
    }

    const otherPage = await browser.newPage({ baseURL: BASE_URL, locale: 'vi-VN' });
    try {
      await activateAndSignIn(otherPage, other.token, otherCode);
      await expect(otherPage.getByRole('region', { name: planName }).getByText(emptyPlan)).toBeVisible();
      await expect(otherPage.getByRole('button', { name: addName })).toBeEnabled();
      const peer = { api: otherPage.request, organizationId: session.organizationId };
      const peerMissing = await otherPage.request.patch(`/proxy${planPath}`, {
        headers,
        data: { targetDate: nextDate }
      });
      expect(peerMissing.status()).toBe(404);
      await otherPage.getByRole('button', { name: addName }).click();
      const peerSaved = otherPage
        .getByRole('region', { name: planName })
        .getByRole('listitem')
        .filter({ hasText: skillName });
      await expect(peerSaved.getByTestId('personal-skill-date-edit')).toBeVisible();
      await expect(peerSaved.getByTestId('personal-skill-saved-date')).toHaveCount(0);
      const peerPlan = await apiCall<{ data: { items: { skillId: string; targetDate: string | null }[] } }>(
        peer,
        'get',
        '/skills/plan/me'
      );
      expect(peerPlan.data.items).toContainEqual(expect.objectContaining({ skillId: skill.data.id, targetDate: null }));
      await openAgenda(otherPage);
      await expect(otherPage.getByTestId('agenda-personal-goals')).toHaveCount(0);
      await apiCall(peer, 'patch', planPath, { targetDate: initialDate });
      await otherPage.goto('/lms/skills');
      await expect(peerSaved.getByTestId('personal-skill-saved-date')).toHaveAttribute('datetime', initialDate);
    } finally {
      await otherPage.close();
    }

    await page.reload();
    await expect(date).toHaveAttribute('datetime', nextDate);
    await saved.getByTestId('personal-skill-date-edit').click();
    await saved.getByTestId('personal-skill-date-clear').click();
    await expect(saved.getByTestId('personal-skill-date-edit')).toBeVisible();
    await expect(date).toHaveCount(0);
    await expect(saved).toBeVisible();
    await page.reload();
    await expect(saved.getByTestId('personal-skill-date-edit')).toBeVisible();
    await expect(date).toHaveCount(0);
    await openAgenda(page);
    await expect(page.getByTestId('agenda-personal-goals')).toHaveCount(0);
    await page.goto('/lms/skills');

    await saved.getByRole('button', { name: removeName }).click();
    await expect(plan.getByText(emptyPlan)).toBeVisible();
    await page.reload();
    await expect(plan.getByText(emptyPlan)).toBeVisible();
    await expect(add).toBeEnabled();

    await add.click();
    await expect(saved).toBeVisible();
    await apiCall(session, 'put', `/skills/roles/${role.data.id}/employees`, { remove: [employee.employeeId] });
    await apiCall(learner, 'patch', planPath, { targetDate: nextDate });
    await apiCall(session, 'put', `/skills/${skill.data.id}`, { status: 'ARCHIVED' });
    const archivedPatch = await page.request.patch(`/proxy${planPath}`, { headers, data: { targetDate: null } });
    expect(archivedPatch.status()).toBe(404);
    await openAgenda(page);
    await expect(page.getByTestId('agenda-personal-goals')).toHaveCount(0);
    await page.goto('/lms/skills');
    await expect(saved).toBeVisible();
    await expect(saved.getByTestId('personal-skill-date-edit')).toHaveCount(0);
    await saved.getByRole('button', { name: removeName }).click();
    await expect(plan.getByText(emptyPlan)).toBeVisible();
  } finally {
    await session.api.dispose();
  }
});
