import * as z from 'zod';
import {
  ZPublicApiCreateLearningPath,
  ZPublicApiEmployeeResponse,
  ZPublicApiEmployeesQuery,
  ZPublicApiLearningPathDetailResponse,
  ZPublicApiLearningPathMemberResponse,
  ZPublicApiLearningPathMembersUpdate,
  ZPublicApiLearningPathParam,
  ZPublicApiLearningPathResponse,
  ZPublicApiLearningPathStructure,
  ZPublicApiOfficeSettings,
  ZPublicApiOfficeSettingsResponse,
  ZPublicApiUpdateLearningPath
} from '@cio/utils/validation/public-api';
import {
  createPublicApiLearningPathService,
  deletePublicApiLearningPathService,
  getPublicApiLearningPathService,
  getPublicApiOfficeReportService,
  getPublicApiOfficeSettingsService,
  listPublicApiEmployeesService,
  listPublicApiLearningPathMembersService,
  listPublicApiLearningPathsService,
  retryPublicApiOfficeEventsService,
  savePublicApiLearningPathStructureService,
  updatePublicApiLearningPathMembersService,
  updatePublicApiLearningPathService,
  updatePublicApiOfficeSettingsService
} from '@api/services/v1/organization/learning-paths';

import { Hono } from '@api/utils/hono';
import { handlePublicApiError } from '@api/utils/errors';
import { describeRoute, validator } from 'hono-openapi';
import { errorResponses, itemResponse, jsonResponse, paginatedResponse } from '@api/utils/openapi/responses';
import { mcpRateLimitResponse } from '../courses/docs';
import { ORG_ADMIN_RULE, organizationForbiddenResponse } from './docs';

const LEARNING_PATHS_TAG = 'Learning Paths';
const OFFICE_TAG = 'MP Office';
const PATH_RIGHTS =
  'the key creator needs the same rights as in the dashboard: managing courses to build paths, assigning training to change members';

const readErrors = {
  401: errorResponses.unauthorized,
  403: organizationForbiddenResponse('organization:read'),
  429: mcpRateLimitResponse
};

const writeErrors = {
  400: errorResponses.badRequest,
  401: errorResponses.unauthorized,
  403: organizationForbiddenResponse('organization:write'),
  429: mcpRateLimitResponse
};

const notFound = { description: 'Learning path not found in this organization' };

export const v1LearningPathsRouter = new Hono()
  .get(
    '/',
    describeRoute({
      description: `List the organization's learning paths; ${PATH_RIGHTS}.`,
      tags: [LEARNING_PATHS_TAG],
      responses: {
        200: jsonResponse('Learning paths', itemResponse(z.array(ZPublicApiLearningPathResponse))),
        ...readErrors
      }
    }),
    async (c) => {
      try {
        const data = await listPublicApiLearningPathsService(c.get('orgId')!, c.get('actorId'));
        return c.json({ success: true, data }, 200);
      } catch (error) {
        return handlePublicApiError(c, error, 'Failed to list learning paths');
      }
    }
  )
  .post(
    '/',
    describeRoute({
      description: `Create a learning path with its kind's default stages; ${PATH_RIGHTS}.`,
      tags: [LEARNING_PATHS_TAG],
      responses: {
        201: jsonResponse('Learning path created', itemResponse(ZPublicApiLearningPathResponse)),
        ...writeErrors
      }
    }),
    validator('json', ZPublicApiCreateLearningPath),
    async (c) => {
      try {
        const data = await createPublicApiLearningPathService(c.get('orgId')!, c.get('actorId'), c.req.valid('json'));
        return c.json({ success: true, data }, 201);
      } catch (error) {
        return handlePublicApiError(c, error, 'Failed to create the learning path');
      }
    }
  )
  .get(
    '/:pathId',
    describeRoute({
      description: `Get a learning path with its stages and their courses and skills; ${PATH_RIGHTS}.`,
      tags: [LEARNING_PATHS_TAG],
      responses: {
        200: jsonResponse('Learning path', itemResponse(ZPublicApiLearningPathDetailResponse)),
        ...readErrors,
        404: notFound
      }
    }),
    validator('param', ZPublicApiLearningPathParam),
    async (c) => {
      try {
        const { pathId } = c.req.valid('param');
        const data = await getPublicApiLearningPathService(c.get('orgId')!, c.get('actorId'), pathId);
        return c.json({ success: true, data }, 200);
      } catch (error) {
        return handlePublicApiError(c, error, 'Failed to get the learning path');
      }
    }
  )
  .patch(
    '/:pathId',
    describeRoute({
      description: `Update a learning path's details; activating it enrolls its members in its courses and notifies them. ${PATH_RIGHTS}.`,
      tags: [LEARNING_PATHS_TAG],
      responses: {
        200: jsonResponse('Learning path updated', itemResponse(ZPublicApiLearningPathResponse)),
        ...writeErrors,
        404: notFound
      }
    }),
    validator('param', ZPublicApiLearningPathParam),
    validator('json', ZPublicApiUpdateLearningPath),
    async (c) => {
      try {
        const { pathId } = c.req.valid('param');
        const data = await updatePublicApiLearningPathService(
          c.get('orgId')!,
          c.get('actorId'),
          pathId,
          c.req.valid('json')
        );
        return c.json({ success: true, data }, 200);
      } catch (error) {
        return handlePublicApiError(c, error, 'Failed to update the learning path');
      }
    }
  )
  .delete(
    '/:pathId',
    describeRoute({
      description: `Delete a learning path; course enrollments and progress stay. ${PATH_RIGHTS}.`,
      tags: [LEARNING_PATHS_TAG],
      responses: {
        200: jsonResponse('Learning path deleted', itemResponse(z.object({ id: z.string() }))),
        ...writeErrors,
        404: notFound
      }
    }),
    validator('param', ZPublicApiLearningPathParam),
    async (c) => {
      try {
        const { pathId } = c.req.valid('param');
        const data = await deletePublicApiLearningPathService(c.get('orgId')!, c.get('actorId'), pathId);
        return c.json({ success: true, data }, 200);
      } catch (error) {
        return handlePublicApiError(c, error, 'Failed to delete the learning path');
      }
    }
  )
  .put(
    '/:pathId/structure',
    describeRoute({
      description: `Replace a learning path's stages and their course and skill items; array order is display order, and stages or items left out are deleted. Members of an active path are enrolled in new courses. ${PATH_RIGHTS}.`,
      tags: [LEARNING_PATHS_TAG],
      responses: {
        200: jsonResponse('Saved learning path', itemResponse(ZPublicApiLearningPathDetailResponse)),
        ...writeErrors,
        404: notFound
      }
    }),
    validator('param', ZPublicApiLearningPathParam),
    validator('json', ZPublicApiLearningPathStructure),
    async (c) => {
      try {
        const { pathId } = c.req.valid('param');
        const data = await savePublicApiLearningPathStructureService(
          c.get('orgId')!,
          c.get('actorId'),
          pathId,
          c.req.valid('json')
        );
        return c.json({ success: true, data }, 200);
      } catch (error) {
        return handlePublicApiError(c, error, 'Failed to save the learning path structure');
      }
    }
  )
  .get(
    '/:pathId/members',
    describeRoute({
      description: `List a learning path's members with their progress; a manager sees only their reporting line.`,
      tags: [LEARNING_PATHS_TAG],
      responses: {
        200: jsonResponse('Members and progress', itemResponse(z.array(ZPublicApiLearningPathMemberResponse))),
        ...readErrors,
        404: notFound
      }
    }),
    validator('param', ZPublicApiLearningPathParam),
    async (c) => {
      try {
        const { pathId } = c.req.valid('param');
        const data = await listPublicApiLearningPathMembersService(c.get('orgId')!, c.get('actorId'), pathId);
        return c.json({ success: true, data }, 200);
      } catch (error) {
        return handlePublicApiError(c, error, 'Failed to list learning path members');
      }
    }
  )
  .post(
    '/:pathId/members',
    describeRoute({
      description: `Add and remove employees on a learning path by employee id; added members of an active path are enrolled in its courses and notified. Removing keeps their progress. ${PATH_RIGHTS}.`,
      tags: [LEARNING_PATHS_TAG],
      responses: {
        200: jsonResponse(
          'Members changed',
          itemResponse(z.object({ saved: z.number(), removed: z.number(), enrolled: z.number() }))
        ),
        ...writeErrors,
        404: notFound
      }
    }),
    validator('param', ZPublicApiLearningPathParam),
    validator('json', ZPublicApiLearningPathMembersUpdate),
    async (c) => {
      try {
        const { pathId } = c.req.valid('param');
        const data = await updatePublicApiLearningPathMembersService(
          c.get('orgId')!,
          c.get('actorId'),
          pathId,
          c.req.valid('json')
        );
        return c.json({ success: true, data }, 200);
      } catch (error) {
        return handlePublicApiError(c, error, 'Failed to change learning path members');
      }
    }
  );

export const v1EmployeesRouter = new Hono().get(
  '/',
  describeRoute({
    description:
      'List employees, for example to find the employee ids learning path members take; a manager sees only their reporting line.',
    tags: [LEARNING_PATHS_TAG],
    responses: {
      200: jsonResponse('Employees by employee code', paginatedResponse(ZPublicApiEmployeeResponse)),
      400: errorResponses.badRequest,
      ...readErrors
    }
  }),
  validator('query', ZPublicApiEmployeesQuery),
  async (c) => {
    try {
      const result = await listPublicApiEmployeesService(c.get('orgId')!, c.get('actorId'), c.req.valid('query'));
      return c.json({ success: true, data: result.items, pagination: result.pagination }, 200);
    } catch (error) {
      return handlePublicApiError(c, error, 'Failed to list employees');
    }
  }
);

const officeReportResponse = z
  .object({
    days: z.number(),
    economy: z.unknown(),
    events: z.object({ pending: z.number(), processed: z.number(), skipped: z.number(), failed: z.number() }),
    failedEvents: z.array(z.unknown()),
    mismatches: z.array(z.unknown())
  })
  .loose();

export const v1OfficeRouter = new Hono()
  .get(
    '/settings',
    describeRoute({
      description: `Whether MP Office is switched on for the organization; ${ORG_ADMIN_RULE}.`,
      tags: [OFFICE_TAG],
      responses: {
        200: jsonResponse('MP Office settings', itemResponse(ZPublicApiOfficeSettingsResponse)),
        ...readErrors
      }
    }),
    async (c) => {
      try {
        const data = await getPublicApiOfficeSettingsService(c.get('orgId')!, c.get('actorId'));
        return c.json({ success: true, data }, 200);
      } catch (error) {
        return handlePublicApiError(c, error, 'Failed to get MP Office settings');
      }
    }
  )
  .put(
    '/settings',
    describeRoute({
      description: `Switch MP Office on or off. Switching on starts rewarding learning from now; switching off keeps balances, inventories and layouts. ${ORG_ADMIN_RULE}.`,
      tags: [OFFICE_TAG],
      responses: {
        200: jsonResponse('MP Office settings', itemResponse(ZPublicApiOfficeSettingsResponse)),
        ...writeErrors
      }
    }),
    validator('json', ZPublicApiOfficeSettings),
    async (c) => {
      try {
        const data = await updatePublicApiOfficeSettingsService(c.get('orgId')!, c.get('actorId'), c.req.valid('json'));
        return c.json({ success: true, data }, 200);
      } catch (error) {
        return handlePublicApiError(c, error, 'Failed to update MP Office settings');
      }
    }
  )
  .get(
    '/report',
    describeRoute({
      description: `The MP Office economy for the last 30 days, the reward queue, failed reward events and balance mismatches; ${ORG_ADMIN_RULE}.`,
      tags: [OFFICE_TAG],
      responses: { 200: jsonResponse('MP Office report', itemResponse(officeReportResponse)), ...readErrors }
    }),
    async (c) => {
      try {
        const data = await getPublicApiOfficeReportService(c.get('orgId')!, c.get('actorId'));
        return c.json({ success: true, data }, 200);
      } catch (error) {
        return handlePublicApiError(c, error, 'Failed to load the MP Office report');
      }
    }
  )
  .post(
    '/events/retry',
    describeRoute({
      description: `Put every failed MP Office reward event back in the queue; ${ORG_ADMIN_RULE}.`,
      tags: [OFFICE_TAG],
      responses: {
        200: jsonResponse('Events requeued', itemResponse(z.object({ requeued: z.number() }))),
        ...writeErrors
      }
    }),
    async (c) => {
      try {
        const data = await retryPublicApiOfficeEventsService(c.get('orgId')!, c.get('actorId'));
        return c.json({ success: true, data }, 200);
      } catch (error) {
        return handlePublicApiError(c, error, 'Failed to retry MP Office events');
      }
    }
  );
