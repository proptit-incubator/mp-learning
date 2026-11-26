import type { Context, Next } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError, ErrorCodes } from '@api/utils/errors';
import { learningPathsRouter } from './learning-paths';

const mocks = vi.hoisted(() => ({
  assignTrainingPath: vi.fn(),
  changeTrainingPathDeadline: vi.fn(),
  getTrainingPathDeadlineHistory: vi.fn(),
  createTrainingPath: vi.fn(),
  setTrainingPathLifecycle: vi.fn(),
  setTrainingPathReminders: vi.fn(),
  decideTrainingPathQa: vi.fn(),
  getTrainingPathProgress: vi.fn(),
  getTrainingPathCourseDetails: vi.fn(),
  exportTrainingPathProgress: vi.fn(),
  listMyTrainingPaths: vi.fn(),
  listTeamTrainingPaths: vi.fn(),
  getTeamTrainingActionCenter: vi.fn(),
  listTrainingPathRoles: vi.fn(),
  listTrainingPathRoleRules: vi.fn(),
  saveTrainingPathRoleRule: vi.fn(),
  listTrainingPaths: vi.fn(),
  previewTrainingPathRoleTargets: vi.fn(),
  searchTrainingPathCourses: vi.fn(),
  searchTrainingPathScenarios: vi.fn()
}));

vi.mock('@api/services/learning-paths', () => mocks);
const evaluations = vi.hoisted(() => ({
  getPathEvaluationSummary: vi.fn(),
  listMyPathEvaluations: vi.fn(),
  setPathEvaluationEnabled: vi.fn(),
  submitPathEvaluation: vi.fn()
}));
vi.mock('@api/services/learning-path-evaluations', () => evaluations);
vi.mock('@api/middlewares/auth', () => ({
  authMiddleware: async (context: Context, next: Next) => {
    if (context.req.header('x-test-actor')) {
      context.set('user', { id: 'actor-1' });
      context.set('orgRoles', { 'org-1': 2 });
    }
    await next();
  }
}));

const pathId = '9fabf7ae-0d6e-4bd3-b4f2-f0233f021b86';
const employeeId = '5d60d461-2cf4-46a8-9908-dc32e9931b1a';

function request(path: string, input?: unknown, orgId = 'org-1', authenticated = true) {
  return learningPathsRouter.request(path, {
    method: input === undefined ? 'GET' : 'POST',
    headers: {
      'cio-org-id': orgId,
      'content-type': 'application/json',
      ...(authenticated ? { 'x-test-actor': '1' } : {})
    },
    body: input === undefined ? undefined : JSON.stringify(input)
  });
}

describe('learning path router', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('blocks anonymous and non-member requests before reading employee progress', async () => {
    expect((await request('/mine', undefined, 'org-1', false)).status).toBe(401);
    expect((await request('/mine', undefined, 'org-elsewhere')).status).toBe(403);
    expect(mocks.listMyTrainingPaths).not.toHaveBeenCalled();
  });

  it('uses the current actor for the learner view', async () => {
    mocks.listMyTrainingPaths.mockResolvedValue([]);
    const response = await request('/mine');

    expect(response.status).toBe(200);
    expect(mocks.listMyTrainingPaths).toHaveBeenCalledWith('org-1', 'actor-1');
  });

  it('rejects unbounded assignment requests and normalizes explicit targets', async () => {
    mocks.assignTrainingPath.mockResolvedValue({ assigned: 1, existing: 0 });

    expect((await request('/' + pathId + '/assign', { employeeIds: [employeeId], all: true })).status).toBe(400);
    expect(mocks.assignTrainingPath).not.toHaveBeenCalled();

    const response = await request('/' + pathId + '/assign', { employeeIds: [employeeId, employeeId] });
    expect(response.status).toBe(200);
    expect(mocks.assignTrainingPath).toHaveBeenCalledWith('org-1', 'actor-1', pathId, {
      employeeIds: [employeeId],
      dueDate: null
    });
  });

  it('passes course searches to the authorized service and preserves a denial', async () => {
    mocks.searchTrainingPathCourses.mockRejectedValue(new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403));

    const response = await request('/courses?search=%20Agent%20');
    expect(response.status).toBe(403);
    expect(mocks.searchTrainingPathCourses).toHaveBeenCalledWith('org-1', 'actor-1', 'Agent');
  });

  it('validates a role preview and scopes it to the current organization', async () => {
    mocks.previewTrainingPathRoleTargets.mockResolvedValue({
      role: { id: pathId, name: 'CSKH' },
      employees: [],
      truncated: false
    });
    expect((await request('/role-targets?roleId=unknown')).status).toBe(400);
    expect(mocks.previewTrainingPathRoleTargets).not.toHaveBeenCalled();

    expect((await request('/role-targets?roleId=' + pathId)).status).toBe(200);
    expect(mocks.previewTrainingPathRoleTargets).toHaveBeenCalledWith('org-1', 'actor-1', pathId, undefined);
    expect((await request('/role-targets?roleId=' + pathId + '&page=0')).status).toBe(400);
    expect((await request('/role-targets?roleId=' + pathId + '&page=2')).status).toBe(200);
    expect(mocks.previewTrainingPathRoleTargets).toHaveBeenCalledWith('org-1', 'actor-1', pathId, 2);
  });

  it('validates and forwards the report page with the actor and organization', async () => {
    mocks.getTrainingPathProgress.mockResolvedValue({ rows: [], page: 2, hasMore: false });
    expect((await request('/' + pathId + '/progress?page=0')).status).toBe(400);
    expect(mocks.getTrainingPathProgress).not.toHaveBeenCalled();
    expect((await request('/' + pathId + '/progress?page=2')).status).toBe(200);
    expect(mocks.getTrainingPathProgress).toHaveBeenCalledWith('org-1', 'actor-1', pathId, 2, false, {
      search: undefined,
      status: undefined
    });
    expect((await request('/' + pathId + '/progress?team=admin')).status).toBe(400);
    expect((await request('/' + pathId + '/progress?team=1')).status).toBe(200);
    expect(mocks.getTrainingPathProgress).toHaveBeenCalledWith('org-1', 'actor-1', pathId, 1, true, {
      search: undefined,
      status: undefined
    });
    const reportUrl = '/' + pathId + '/progress';
    expect((await request(reportUrl + '?status=unknown')).status).toBe(400);
    expect((await request(reportUrl + '?qa=unknown')).status).toBe(400);
    expect((await request(reportUrl + '?employeeId=unknown')).status).toBe(400);
    expect(
      (await request(reportUrl + '?search=Nguyen&status=renewing&qa=signoff&employeeId=' + employeeId)).status
    ).toBe(200);
    expect(mocks.getTrainingPathProgress).toHaveBeenCalledWith('org-1', 'actor-1', pathId, 1, false, {
      employeeId,
      search: 'Nguyen',
      status: 'renewing',
      qa: 'signoff'
    });
  });

  it('validates required course detail scope and returns a private response', async () => {
    const endpoint = '/' + pathId + '/progress/' + employeeId + '/courses';
    expect((await request(endpoint, undefined, 'org-1', false)).status).toBe(401);
    expect((await request(endpoint, undefined, 'org-elsewhere')).status).toBe(403);
    expect((await request('/invalid/progress/' + employeeId + '/courses')).status).toBe(400);
    expect((await request('/' + pathId + '/progress/invalid/courses')).status).toBe(400);
    expect((await request(endpoint + '?team=0')).status).toBe(400);
    expect(mocks.getTrainingPathCourseDetails).not.toHaveBeenCalled();

    const data = [{ position: 1, title: null, state: 'unavailable' }];
    mocks.getTrainingPathCourseDetails.mockResolvedValue(data);
    const response = await request(endpoint + '?team=1');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(await response.json()).toEqual({ success: true, data });
    expect(mocks.getTrainingPathCourseDetails).toHaveBeenCalledWith('org-1', 'actor-1', pathId, employeeId, true);

    mocks.getTrainingPathCourseDetails.mockRejectedValue(new AppError('Learning path assignment not found', ErrorCodes.NOT_FOUND, 404));
    expect((await request(endpoint)).status).toBe(404);
    expect(mocks.getTrainingPathCourseDetails).toHaveBeenLastCalledWith('org-1', 'actor-1', pathId, employeeId, false);
    mocks.getTrainingPathCourseDetails.mockRejectedValue(new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403));
    expect((await request(endpoint)).status).toBe(403);
  });

  it('lists team paths with no caller-controlled scope', async () => {
    mocks.listTeamTrainingPaths.mockResolvedValue([]);
    expect((await request('/team?managerId=' + employeeId)).status).toBe(200);
    expect(mocks.listTeamTrainingPaths).toHaveBeenCalledWith('org-1', 'actor-1');
  });

  it('loads team training actions only for the authenticated organization and actor', async () => {
    expect((await request('/team-actions', undefined, 'org-1', false)).status).toBe(401);
    expect((await request('/team-actions', undefined, 'org-other')).status).toBe(403);
    expect(mocks.getTeamTrainingActionCenter).not.toHaveBeenCalled();
    const data = {
      summary: { assigned: 0, overdue: 0, renewing: 0, dueSoon: 0, pathCount: 0, attentionPaths: 0 },
      actions: []
    };
    mocks.getTeamTrainingActionCenter.mockResolvedValue(data);
    const response = await request('/team-actions?managerId=' + employeeId);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(await response.json()).toEqual({ success: true, data });
    expect(mocks.getTeamTrainingActionCenter).toHaveBeenCalledWith('org-1', 'actor-1');
    mocks.getTeamTrainingActionCenter.mockRejectedValue(new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403));
    expect((await request('/team-actions')).status).toBe(403);
  });

  it('validates evaluation phase, current cycle and score before using the caller identity', async () => {
    const endpoint = '/' + pathId + '/evaluation';
    const input = { phase: 'after_learning', cycle: 'a'.repeat(32), score: 4 };
    expect((await request(endpoint, { ...input, score: 6 })).status).toBe(400);
    expect(evaluations.submitPathEvaluation).not.toHaveBeenCalled();
    evaluations.submitPathEvaluation.mockResolvedValue({ submitted: true, alreadySubmitted: false });
    expect((await request(endpoint, input)).status).toBe(200);
    expect(evaluations.submitPathEvaluation).toHaveBeenCalledWith('org-1', 'actor-1', pathId, input);
  });

  it('exports only authorized matching rows as a noncached CSV attachment', async () => {
    mocks.exportTrainingPathProgress.mockResolvedValue('csv rows');
    const endpoint =
      '/' + pathId + '/progress-export?team=1&search=Nguyen&status=renewing&qa=call_review&employeeId=' + employeeId;
    expect((await request(endpoint, undefined, 'org-1', false)).status).toBe(401);
    expect(mocks.exportTrainingPathProgress).not.toHaveBeenCalled();
    const response = await request(endpoint);
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('text/csv');
    expect(response.headers.get('Cache-Control')).toContain('no-store');
    expect(await response.text()).toBe('csv rows');
    expect(mocks.exportTrainingPathProgress).toHaveBeenCalledWith('org-1', 'actor-1', pathId, true, {
      employeeId,
      search: 'Nguyen',
      status: 'renewing',
      qa: 'call_review'
    });
  });

  it('requires explicit lifecycle state and propagates caller scope', async () => {
    const endpoint = '/' + pathId + '/lifecycle';
    const change = (body: unknown) =>
      learningPathsRouter.request(endpoint, {
        method: 'PUT',
        headers: { 'cio-org-id': 'org-1', 'content-type': 'application/json', 'x-test-actor': '1' },
        body: JSON.stringify(body)
      });
    expect((await change({ archived: 'yes' })).status).toBe(400);
    expect(mocks.setTrainingPathLifecycle).not.toHaveBeenCalled();
    mocks.setTrainingPathLifecycle.mockResolvedValue({ id: pathId, archivedAt: null });
    expect((await change({ archived: false })).status).toBe(200);
    expect(mocks.setTrainingPathLifecycle).toHaveBeenCalledWith('org-1', 'actor-1', pathId, false);
  });

  it('requires a literal boolean to enable path emails and checks the authenticated scope', async () => {
    const change = (body: unknown, org = 'org-1') =>
      learningPathsRouter.request('/' + pathId + '/reminders', {
        method: 'PUT',
        headers: { 'cio-org-id': org, 'content-type': 'application/json', 'x-test-actor': '1' },
        body: JSON.stringify(body)
      });
    expect((await change({ enabled: 'true' })).status).toBe(400);
    expect((await change({ enabled: true }, 'org-other')).status).toBe(403);
    expect(mocks.setTrainingPathReminders).not.toHaveBeenCalled();
    mocks.setTrainingPathReminders.mockResolvedValue({ id: pathId, enabled: true });
    expect((await change({ enabled: true })).status).toBe(200);
    expect(mocks.setTrainingPathReminders).toHaveBeenCalledWith('org-1', 'actor-1', pathId, true);
  });

  it('validates deadline updates, forwards explicit scope, and keeps private history uncached', async () => {
    const endpoint = '/' + pathId + '/deadline/' + employeeId;
    const update = (body: unknown) =>
      learningPathsRouter.request(endpoint, {
        method: 'PUT',
        headers: { 'cio-org-id': 'org-1', 'content-type': 'application/json', 'x-test-actor': '1' },
        body: JSON.stringify(body)
      });
    const body = {
      expectedDueDate: null,
      expectedRevision: 0,
      dueDate: '2090-12-01T10:00:00+07:00',
      reason: 'Shift change'
    };
    expect((await update({ ...body, dueDate: '2090-12-01T10:00:00' })).status).toBe(400);
    expect((await update({ ...body, reason: '   ' })).status).toBe(400);
    expect((await update({ ...body, expectedRevision: -1 })).status).toBe(400);
    expect(mocks.changeTrainingPathDeadline).not.toHaveBeenCalled();
    mocks.changeTrainingPathDeadline.mockResolvedValue({ dueDate: '2090-12-01T03:00:00.000Z', changed: true });
    expect((await update(body)).status).toBe(200);
    expect(mocks.changeTrainingPathDeadline).toHaveBeenCalledWith('org-1', 'actor-1', pathId, employeeId, body);
    expect((await request(endpoint, undefined, 'org-2')).status).toBe(403);
    expect(mocks.getTrainingPathDeadlineHistory).not.toHaveBeenCalled();
    mocks.getTrainingPathDeadlineHistory.mockResolvedValue([]);
    const history = await request(endpoint);
    expect(history.status).toBe(200);
    expect(history.headers.get('cache-control')).toBe('private, no-store');
  });

  it('enforces rule opt-in fields and bounds relative deadlines', async () => {
    const endpoint = '/' + pathId + '/role-rules';
    const save = (body: unknown) =>
      learningPathsRouter.request(endpoint, {
        method: 'PUT',
        headers: { 'cio-org-id': 'org-1', 'content-type': 'application/json', 'x-test-actor': '1' },
        body: JSON.stringify(body)
      });
    expect((await save({ roleId: employeeId, enabled: true, dueDays: 0 })).status).toBe(400);
    expect((await save({ roleId: employeeId, enabled: true, dueDays: 366 })).status).toBe(400);
    expect(mocks.saveTrainingPathRoleRule).not.toHaveBeenCalled();
    mocks.saveTrainingPathRoleRule.mockResolvedValue({ id: employeeId });
    const body = { roleId: employeeId, enabled: true, dueDays: 14 };
    expect((await save(body)).status).toBe(200);
    expect(mocks.saveTrainingPathRoleRule).toHaveBeenCalledWith('org-1', 'actor-1', pathId, body);
  });

  it('validates explicit sign-off and forwards the current actor and exact attempt', async () => {
    mocks.decideTrainingPathQa.mockResolvedValue({ decision: 'approved' });
    const path = '/' + pathId + '/qa/' + employeeId;
    const body = {
      callId: pathId,
      callReviewedAt: '2026-12-02T04:20:10.123456Z',
      decision: 'approved',
      note: ' Clear follow-up. '
    };
    expect((await request(path, { ...body, note: '  ' })).status).toBe(400);
    expect((await request(path, { ...body, reviewerId: employeeId })).status).toBe(400);
    expect(mocks.decideTrainingPathQa).not.toHaveBeenCalled();

    expect((await request(path, body)).status).toBe(201);
    expect(mocks.decideTrainingPathQa).toHaveBeenCalledWith('org-1', 'actor-1', pathId, employeeId, {
      ...body,
      note: 'Clear follow-up.'
    });
  });

  it('rejects a path without required courses before creating data', async () => {
    const response = await request('/', { title: 'CSKH', courses: [{ courseId: pathId, required: false }] });

    expect(response.status).toBe(400);
    expect(mocks.createTrainingPath).not.toHaveBeenCalled();
  });
});
