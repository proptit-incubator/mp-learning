import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { apiCall, BASE_URL, createEmployee, signInAdmin } from '../helpers/mp';

const password = 'E2e-follow-up-password-1';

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

test('a manager confirms targeted coaching and follows up with the selected learner', async ({ page, browser }) => {
  const run = randomUUID().slice(0, 8).toUpperCase();
  const managerCode = 'COACH' + run;
  const learnerCode = 'LEARN' + run;
  const peerCode = 'PEER' + run;
  const learnerName = 'Selected learner ' + run;
  const peerName = 'Unselected learner ' + run;
  const skillName = 'Coaching gap ' + run;
  const scenarioTitle = 'Coaching practice ' + run;
  const note = 'Focus on asking open questions ' + run;
  const dueDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const revisedNote = 'Practice summarizing the customer need ' + run;
  const revisedDueDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const admin = await signInAdmin();
  const learnerContext = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 390, height: 844 } });
  const peerContext = await browser.newContext({ baseURL: BASE_URL });

  try {
    const manager = await createEmployee(admin, {
      code: managerCode,
      name: 'Coaching manager ' + run,
      email: `coach-${run.toLowerCase()}@e2e.test`
    });
    await activate(page, manager.token);
    const learner = await createEmployee(admin, {
      code: learnerCode,
      name: learnerName,
      email: `learn-${run.toLowerCase()}@e2e.test`,
      managerId: manager.employeeId
    });
    const peer = await createEmployee(admin, {
      code: peerCode,
      name: peerName,
      email: `peer-coach-${run.toLowerCase()}@e2e.test`,
      managerId: manager.employeeId
    });
    const learnerPage = await learnerContext.newPage();
    const peerPage = await peerContext.newPage();
    await activate(learnerPage, learner.token);
    await activate(peerPage, peer.token);
    const skill = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills', { name: skillName });
    const role = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills/roles', {
      name: 'Coaching role ' + run,
      skills: [{ skillId: skill.data.id, targetLevel: 3, isCore: true }]
    });
    await apiCall(admin, 'put', `/skills/roles/${role.data.id}/employees`, {
      add: [learner.employeeId, peer.employeeId]
    });
    const scenario = await apiCall<{ data: { id: string } }>(admin, 'post', '/practice/scenarios', {
      title: scenarioTitle,
      customerName: 'Synthetic caller',
      persona: 'Needs help understanding a service.',
      skillIds: [skill.data.id]
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, managerCode);
    await page.goto('/lms/skills/team');
    const followUp = page.getByTestId('team-practice-follow-up');
    const rows = followUp.getByTestId('team-practice-follow-up-row');
    await expect(followUp.getByTestId('team-practice-filter-awaiting')).toContainText('0');
    const skillGap = page.getByTestId('team-actions').getByRole('listitem').filter({ hasText: skillName });
    await skillGap.getByTestId('team-coaching-open').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('checkbox', { name: new RegExp(learnerName) })).toBeChecked();
    const peerCheckbox = dialog.getByRole('checkbox', { name: new RegExp(peerName) });
    await expect(peerCheckbox).toBeChecked();
    await peerCheckbox.click();
    await expect(peerCheckbox).not.toBeChecked();
    await dialog.getByLabel(/Hạn hoàn thành|Due date/i).fill(dueDate);
    await dialog.getByRole('textbox', { name: /Hướng dẫn luyện tập|Practice guidance|Coaching note/i }).fill(note);
    await dialog.getByTestId('team-coaching-confirm').click();
    await expect(dialog.getByTestId('team-coaching-confirm')).toHaveCount(0);
    await dialog.locator('[data-dialog-close]').click();
    await expect(dialog).not.toBeVisible();

    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(learnerName);
    await expect(rows.first()).toContainText(scenarioTitle);
    await expect(rows.first()).toContainText(note);
    await expect(rows.first()).not.toContainText(peerName);
    await expect(followUp.getByTestId('team-practice-filter-awaiting')).toContainText('1');
    await followUp.getByTestId('team-practice-filter-overdue').click();
    await expect(
      followUp.getByText(/No practice assignments in this status|Không có lượt giao luyện tập ở trạng thái này/)
    ).toBeVisible();
    await followUp.getByTestId('team-practice-filter-completed').click();
    await expect(
      followUp.getByText(/No practice assignments in this status|Không có lượt giao luyện tập ở trạng thái này/)
    ).toBeVisible();
    await followUp.getByTestId('team-practice-filter-awaiting').click();
    await expect(rows).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);

    const initialFollowUp = await page.request.get('/proxy/practice/home/assignments/follow-up?status=awaiting', {
      headers: { 'cio-org-id': admin.organizationId }
    });
    expect(initialFollowUp.ok()).toBeTruthy();
    const originalAssignment = (await initialFollowUp.json()).data.rows[0];
    const assignmentId = originalAssignment.id;
    await rows.first().getByTestId('team-practice-edit').click();
    const editDialog = page.getByRole('dialog');
    await expect(editDialog).toContainText(learnerName);
    await expect(editDialog).toContainText(scenarioTitle);
    const editDate = editDialog.getByLabel(/Hạn hoàn thành|Due date/i);
    const editNote = editDialog.getByRole('textbox', { name: /Hướng dẫn luyện tập|Practice guidance|Coaching note/i });
    await expect(editDate).toHaveValue(dueDate);
    await expect(editNote).toHaveValue(note);
    await expect(editDialog.getByTestId('team-practice-edit-save')).toBeDisabled();
    await editDate.fill(revisedDueDate);
    await editNote.fill(revisedNote);
    await editDialog.getByRole('button', { name: /^(Hủy|Cancel)$/i }).click();
    await expect(editDialog).not.toBeVisible();
    await expect(rows.first()).toContainText(note);
    await rows.first().getByTestId('team-practice-edit').click();
    await expect(editDate).toHaveValue(dueDate);
    await expect(editNote).toHaveValue(note);
    await editDate.fill(revisedDueDate);
    await editNote.fill(revisedNote);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
    const [saved] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === 'PATCH' &&
          new URL(response.url()).pathname.endsWith(`/practice/home/assignments/${assignmentId}`)
      ),
      editDialog.getByTestId('team-practice-edit-save').click()
    ]);
    expect(saved.ok()).toBeTruthy();
    expect(await saved.json()).toEqual({
      success: true,
      data: { id: assignmentId, dueDate: revisedDueDate, note: revisedNote }
    });
    await expect(editDialog).not.toBeVisible();
    await expect(
      followUp.getByRole('status').filter({ hasText: /Đã cập nhật lượt giao luyện tập|Practice assignment updated/ })
    ).toBeVisible();
    await expect(rows).toHaveCount(0);
    await expect(followUp.getByTestId('team-practice-filter-overdue')).toContainText('1');
    await followUp.getByTestId('team-practice-filter-overdue').click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(revisedNote);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.reload();
    await expect(followUp.getByTestId('team-practice-filter-overdue')).toContainText('1');
    await followUp.getByTestId('team-practice-filter-overdue').click();
    await expect(rows.first()).toContainText(revisedNote);
    const overdueFollowUp = await page.request.get('/proxy/practice/home/assignments/follow-up?status=overdue', {
      headers: { 'cio-org-id': admin.organizationId }
    });
    expect(overdueFollowUp.ok()).toBeTruthy();
    expect((await overdueFollowUp.json()).data.rows[0]).toMatchObject({
      id: assignmentId,
      createdAt: originalAssignment.createdAt,
      dueDate: revisedDueDate,
      note: revisedNote
    });
    await signIn(learnerPage, learnerCode);
    const assignments = learnerPage.getByTestId('learning-home-practice-assignments');
    const assignment = assignments.getByRole('link', { name: new RegExp(scenarioTitle) });
    const formattedDueDate = new Intl.DateTimeFormat('vi', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Ho_Chi_Minh'
    }).format(new Date(revisedDueDate + 'T00:00:00Z'));
    await expect(assignments).toBeVisible();
    await expect(assignment).toContainText(revisedNote);
    await expect(assignment).toContainText('Quá hạn: ' + formattedDueDate);
    await expect(assignment).toHaveAttribute('href', '/lms/practice/' + scenario.data.id);
    await assignment.click();
    await expect(learnerPage).toHaveURL('/lms/practice/' + scenario.data.id);
    await expect(learnerPage.getByTestId('practice-call-start')).toBeVisible();
    await learnerPage.goto('/lms/practice');
    await expect(learnerPage.getByTestId('practice-next')).toContainText(revisedNote);

    const forbidden = await learnerPage.request.get('/proxy/practice/home/assignments/follow-up', {
      headers: { 'cio-org-id': admin.organizationId }
    });
    expect(forbidden.status()).toBe(403);
    const forbiddenEdit = await learnerPage.request.patch(`/proxy/practice/home/assignments/${assignmentId}`, {
      headers: { 'cio-org-id': admin.organizationId },
      data: { note: 'Unauthorized change' }
    });
    expect(forbiddenEdit.status()).toBe(409);

    const invalidEdit = await page.request.patch(`/proxy/practice/home/assignments/${assignmentId}`, {
      headers: { 'cio-org-id': admin.organizationId },
      data: { note: 'Invalid change', assignedBy: assignmentId }
    });
    expect(invalidEdit.status()).toBe(400);
    await rows.first().getByTestId('team-practice-edit').click();
    await expect(editDate).toHaveValue(revisedDueDate);
    await expect(editNote).toHaveValue(revisedNote);
    await editDialog.getByRole('button', { name: /Xóa hạn hoàn thành|Clear due date/ }).click();
    await editNote.fill('');
    await editDialog.getByTestId('team-practice-edit-save').click();
    await expect(editDialog).not.toBeVisible();
    await expect(followUp.getByTestId('team-practice-filter-awaiting')).toContainText('1');
    await followUp.getByTestId('team-practice-filter-awaiting').click();
    await expect(rows.first()).toContainText(/Không có hạn hoàn thành|No due date/);
    await expect(rows.first()).not.toContainText(revisedNote);

    const [peerAssignments] = await Promise.all([
      peerPage.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === '/proxy/practice/home/assignments/mine' &&
          response.request().method() === 'GET'
      ),
      signIn(peerPage, peerCode)
    ]);
    expect(peerAssignments.ok()).toBeTruthy();
    expect(await peerAssignments.json()).toEqual({ success: true, data: [] });
    await expect(peerPage.getByTestId('learning-home-focus')).toBeVisible();
    await expect(peerPage.getByRole('heading', { name: /^(Bài luyện được giao|Assigned practice)$/ })).toHaveCount(0);
  } finally {
    await learnerContext.close();
    await peerContext.close();
    await admin.api.dispose();
  }
});

test('a manager reviews one skill for direct reports in the current role scope', async ({ page }) => {
  test.setTimeout(150_000);
  const run = randomUUID().slice(0, 8).toUpperCase();
  const admin = await signInAdmin();
  const managerCode = 'MATRIX' + run;
  const skillName = 'A Listening ' + run;
  const otherSkillName = 'Z Closing ' + run;
  const otherRoleName = 'Closing role ' + run;
  const belowName = 'Nguyễn Below ' + run;
  const unassessedName = 'Unassessed ' + run;
  const meetsName = 'Meets ' + run;
  const noTargetName = 'No target ' + run;
  const indirectName = 'Indirect report ' + run;
  const outsiderName = 'Outside team ' + run;

  async function employee(prefix: string, name: string, managerId?: string) {
    const record = await createEmployee(admin, {
      code: prefix + run,
      name,
      email: `${prefix.toLowerCase()}-${run.toLowerCase()}@e2e.test`,
      managerId
    });
    await activate(page, record.token);
    return record.employeeId;
  }

  try {
    const managerId = await employee('MATRIX', 'Matrix manager ' + run);
    const belowId = await employee('BELOW', belowName, managerId);
    const unassessedId = await employee('UNRATED', unassessedName, managerId);
    const meetsId = await employee('MEETS', meetsName, managerId);
    const noTargetId = await employee('NOTARGET', noTargetName, managerId);
    const indirectId = await employee('INDIRECT', indirectName, belowId);
    const outsiderId = await employee('OUTSIDE', outsiderName);
    const skill = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills', { name: skillName });
    const otherSkill = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills', { name: otherSkillName });
    const role = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills/roles', {
      name: 'Listening role ' + run,
      skills: [{ skillId: skill.data.id, targetLevel: 3, isCore: true }]
    });
    const otherRole = await apiCall<{ data: { id: string } }>(admin, 'post', '/skills/roles', {
      name: otherRoleName,
      skills: [{ skillId: otherSkill.data.id, targetLevel: 2, isCore: true }]
    });
    await apiCall(admin, 'put', `/skills/roles/${role.data.id}/employees`, {
      add: [belowId, unassessedId, meetsId, indirectId, outsiderId]
    });
    await apiCall(admin, 'put', `/skills/roles/${otherRole.data.id}/employees`, { add: [noTargetId] });

    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, managerCode);
    const manager = { api: page.request, organizationId: admin.organizationId };
    const { data: team } = await apiCall<{
      data: { scope: string; members: { profileId: string; fullname: string; isDirectReport: boolean }[] };
    }>(manager, 'get', '/skills/team');
    expect(team.scope).toBe('reports');
    expect(team.members.map((member) => member.fullname).sort()).toEqual(
      [belowName, unassessedName, meetsName, noTargetName, indirectName].sort()
    );
    expect(
      team.members
        .filter((member) => member.isDirectReport)
        .map((member) => member.fullname)
        .sort()
    ).toEqual([belowName, unassessedName, meetsName, noTargetName].sort());
    for (const [name, level] of [
      [belowName, 2],
      [meetsName, 3],
      [noTargetName, 4]
    ] as const) {
      const member = team.members.find((person) => person.fullname === name)!;
      await apiCall(manager, 'post', '/skills/ratings', { profileId: member.profileId, skillId: skill.data.id, level });
    }

    await page.goto('/lms/skills/team');
    const focus = page.getByTestId('team-skill-focus');
    const rows = focus.getByTestId('team-skill-focus-row');
    const skillSelect = focus.getByTestId('team-skill-focus-skill');
    const statusSelect = focus.getByTestId('team-skill-focus-status');
    const search = focus.getByTestId('team-skill-focus-search');
    const overview = page.getByTestId('skill-overview');
    await expect(skillSelect).toContainText(skillName);
    await expect(rows).toHaveCount(4);
    await expect(page.getByTestId('team-skill-matrix')).toHaveCount(0);
    await expect(rows.filter({ hasText: noTargetName })).toContainText('4/–');
    await expect(rows.filter({ hasText: indirectName })).toHaveCount(0);
    const summary = (await overview.textContent()) ?? '';

    await statusSelect.press('Enter');
    await expect(page.getByTestId('team-skill-status-below_target')).toBeVisible();
    await page.keyboard.press('Escape');
    for (const [status, name, value] of [
      ['below_target', belowName, '2/3'],
      ['unassessed', unassessedName, '–/3'],
      ['meets_target', meetsName, '3/3']
    ]) {
      await statusSelect.click();
      await page.getByTestId(`team-skill-status-${status}`).click();
      await expect(rows).toHaveCount(1);
      await expect(rows.first()).toContainText(name);
      await expect(rows.first()).toContainText(value);
      await expect(overview).toHaveText(summary);
    }
    await search.fill('nguyen');
    await expect(rows).toHaveCount(0);
    await statusSelect.click();
    await page.getByTestId('team-skill-status-all').click();
    await expect(rows).toHaveCount(1);
    const belowProfile = team.members.find((member) => member.fullname === belowName)!;
    await expect(rows.first().getByRole('link', { name: belowName })).toHaveAttribute(
      'href',
      `/lms/skills/${belowProfile.profileId}`
    );
    await search.fill('no match');
    await expect(focus.getByTestId('team-skill-focus-empty')).toBeVisible();
    await focus.getByTestId('team-skill-focus-reset').click();
    await expect(rows).toHaveCount(4);
    await expect(overview).toHaveText(summary);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.reload();
    const matrix = page.getByTestId('team-skill-matrix');
    await expect(matrix).toBeVisible();
    await expect(matrix.getByRole('link', { name: indirectName })).toBeVisible();
    await expect(matrix.getByRole('link', { name: outsiderName })).toHaveCount(0);
    await skillSelect.click();
    await page.getByRole('option', { name: skillName }).click();
    await expect(rows).toHaveCount(4);
    await skillSelect.click();
    await page.getByTestId('team-skill-focus-matrix-option').click();
    await expect(matrix).toBeVisible();
    await skillSelect.click();
    await page.getByRole('option', { name: skillName }).click();
    await search.fill('nguyen');

    let releaseRequest = () => {};
    const pending = new Promise<void>((resolve) => {
      releaseRequest = resolve;
    });
    await page.route(
      (url) => url.pathname.endsWith('/proxy/skills/team') && url.searchParams.get('jobRoleId') === otherRole.data.id,
      async (route) => {
        await pending;
        await route.continue();
      },
      { times: 1 }
    );
    try {
      await page.getByTestId('team-skills-role').click();
      await page.getByRole('option', { name: otherRoleName }).click();
      await expect(focus).toHaveCount(0);
      await expect(overview).toHaveCount(0);
    } finally {
      releaseRequest();
    }
    await expect(matrix).toBeVisible();
    await skillSelect.click();
    await page.getByRole('option', { name: otherSkillName }).click();
    await expect(skillSelect).toContainText(otherSkillName);
    await expect(search).toHaveValue('');
    await expect(focus.getByTestId('team-skill-focus-reset')).toBeDisabled();
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(noTargetName);
    await expect(rows.first()).toContainText('–/2');
    const noTargetProfile = team.members.find((member) => member.fullname === noTargetName)!;
    await rows.first().getByRole('link', { name: noTargetName }).click();
    await expect(page).toHaveURL(`/lms/skills/${noTargetProfile.profileId}`);
  } finally {
    await admin.api.dispose();
  }
});
