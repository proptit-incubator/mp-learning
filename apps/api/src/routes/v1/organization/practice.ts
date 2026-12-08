import * as z from 'zod';
import { ZPublicApiPracticeScenarioResponse, ZPublicApiSkillResponse } from '@cio/utils/validation/public-api';
import {
  listPublicApiPracticeScenariosService,
  listPublicApiSkillsService
} from '@api/services/v1/organization/practice';

import { Hono } from '@api/utils/hono';
import { handlePublicApiError } from '@api/utils/errors';
import { describeRoute } from 'hono-openapi';
import { errorResponses, itemResponse, jsonResponse } from '@api/utils/openapi/responses';
import { mcpRateLimitResponse } from '../courses/docs';
import { organizationForbiddenResponse } from './docs';

const PRACTICE_TAG = 'Practice and Skills';

export const v1PracticeScenariosRouter = new Hono().get(
  '/',
  describeRoute({
    description:
      "List the organization's published practice call scenarios. A lesson links one with completionPolicy practice_pass.",
    tags: [PRACTICE_TAG],
    responses: {
      200: jsonResponse(
        'Published practice scenarios, oldest first',
        itemResponse(z.array(ZPublicApiPracticeScenarioResponse))
      ),
      401: errorResponses.unauthorized,
      403: organizationForbiddenResponse('organization:read'),
      429: mcpRateLimitResponse
    }
  }),
  async (c) => {
    try {
      const scenarios = await listPublicApiPracticeScenariosService(c.get('orgId')!);

      return c.json({ success: true, data: scenarios }, 200);
    } catch (error) {
      return handlePublicApiError(c, error, 'Failed to list practice scenarios');
    }
  }
);

export const v1SkillsRouter = new Hono().get(
  '/',
  describeRoute({
    description: "List the organization's active skills with what each level looks like.",
    tags: [PRACTICE_TAG],
    responses: {
      200: jsonResponse('Active skills by category and name', itemResponse(z.array(ZPublicApiSkillResponse))),
      401: errorResponses.unauthorized,
      403: organizationForbiddenResponse('organization:read'),
      429: mcpRateLimitResponse
    }
  }),
  async (c) => {
    try {
      const skills = await listPublicApiSkillsService(c.get('orgId')!);

      return c.json({ success: true, data: skills }, 200);
    } catch (error) {
      return handlePublicApiError(c, error, 'Failed to list skills');
    }
  }
);
