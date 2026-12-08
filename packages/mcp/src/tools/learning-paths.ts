import type { ClassroomIoApiClient } from '../api-client';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ZodRawShapeCompat } from '@modelcontextprotocol/sdk/server/zod-compat.js';
import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import {
  ZOnboardingPathCreate,
  ZOnboardingPathMembersUpdate,
  ZOnboardingPathStructure,
  ZOnboardingPathUpdate
} from '@cio/utils/validation/onboarding-path';
import { ZPublicApiEmployeesQuery } from '@cio/utils/validation/public-api';
import * as z from 'zod';

const READ_ONLY: ToolAnnotations = { readOnlyHint: true, destructiveHint: false };
const WRITE: ToolAnnotations = { readOnlyHint: false, destructiveHint: false };
const DESTRUCTIVE: ToolAnnotations = { readOnlyHint: false, destructiveHint: true };

const ZPathId = z.string().uuid().describe('Learning path id from list_learning_paths.');

const ZPathInput = z.object({ pathId: ZPathId });

const ZUpdatePathInput = ZOnboardingPathUpdate.extend({ pathId: ZPathId });

const ZSavePathStructureInput = z.object({
  pathId: ZPathId,
  stages: ZOnboardingPathStructure.shape.stages.describe(
    'Every stage in display order, each with its items in order. Keep the ids from get_learning_path for stages and items that stay; leave them out for new ones. Stages and items left out are deleted. Items are { kind: "COURSE", courseId, isRequired } for an active, non-template course, or { kind: "SKILL", skillId, targetLevel 1-4, isRequired } for an active skill from list_skills.'
  )
});

const ZUpdatePathMembersInput = ZOnboardingPathMembersUpdate.extend({
  pathId: ZPathId,
  add: ZOnboardingPathMembersUpdate.shape.add.describe('Employee ids from list_employees to put on the path.'),
  remove: ZOnboardingPathMembersUpdate.shape.remove.describe(
    'Employee ids to take off the path; their progress stays.'
  ),
  dueDate: ZOnboardingPathMembersUpdate.shape.dueDate.describe(
    'Calendar day (YYYY-MM-DD) the added employees should finish by; omit to keep their current due date.'
  )
});

const ZDeletePathInput = z.object({
  pathId: ZPathId,
  confirmDelete: z.literal(true).describe('Must be true, and only when the user explicitly asked to delete the path.')
});

const ZOfficeSettingsInput = z.object({
  enabled: z
    .boolean()
    .describe('true switches MP Office on and starts rewarding learning from now; false switches it off.')
});

function shape(schema: z.ZodObject) {
  return schema.shape as unknown as ZodRawShapeCompat;
}

export function registerLearningPathTools(server: McpServer, apiClient: ClassroomIoApiClient) {
  server.tool(
    'list_learning_paths',
    "List the organization's learning paths (onboarding and development) with their status.",
    {},
    READ_ONLY,
    async () => jsonContent(await apiClient.listLearningPaths())
  );

  server.tool(
    'get_learning_path',
    'Get a learning path with its stages and the courses and skills in each, with the ids save_learning_path_structure needs.',
    shape(ZPathInput),
    READ_ONLY,
    async (args) => {
      const { pathId } = ZPathInput.parse(args);
      return jsonContent(await apiClient.getLearningPath(pathId));
    }
  );

  server.tool(
    'create_learning_path',
    'Create a learning path. kind ONBOARDING readies a new hire for a role and starts with Culture, Industry and Project stages; DEVELOPMENT grows people already in a role and starts with one step. It starts as DRAFT unless status says otherwise; fill it with save_learning_path_structure.',
    shape(ZOnboardingPathCreate),
    WRITE,
    async (args) => jsonContent(await apiClient.createLearningPath(ZOnboardingPathCreate.parse(args)))
  );

  server.tool(
    'update_learning_path',
    "Update a learning path's title, description, target days, job role, kind, whether anyone may join it (isOpen) or status. Setting status ACTIVE enrolls its members in its courses and notifies them.",
    shape(ZUpdatePathInput),
    WRITE,
    async (args) => {
      const { pathId, ...payload } = ZUpdatePathInput.parse(args);
      return jsonContent(await apiClient.updateLearningPath(pathId, payload));
    }
  );

  server.tool(
    'save_learning_path_structure',
    "Replace a learning path's stages and their course and skill items. Call get_learning_path first and send the whole tree back with your changes. Members of an active path are enrolled in new courses.",
    shape(ZSavePathStructureInput),
    WRITE,
    async (args) => {
      const { pathId, stages } = ZSavePathStructureInput.parse(args);
      return jsonContent(await apiClient.saveLearningPathStructure(pathId, { stages }));
    }
  );

  server.tool(
    'delete_learning_path',
    'Delete a learning path. Course enrollments and progress stay. Only when the user explicitly asks.',
    shape(ZDeletePathInput),
    DESTRUCTIVE,
    async (args) => {
      const { pathId } = ZDeletePathInput.parse(args);
      return jsonContent(await apiClient.deleteLearningPath(pathId));
    }
  );

  server.tool(
    'list_learning_path_members',
    "List a learning path's members with their progress, readiness, due date and whether they are overdue.",
    shape(ZPathInput),
    READ_ONLY,
    async (args) => {
      const { pathId } = ZPathInput.parse(args);
      return jsonContent(await apiClient.listLearningPathMembers(pathId));
    }
  );

  server.tool(
    'update_learning_path_members',
    'Add or remove employees on a learning path. Added members of an active path are enrolled in its courses and notified.',
    shape(ZUpdatePathMembersInput),
    WRITE,
    async (args) => {
      const { pathId, ...payload } = ZUpdatePathMembersInput.parse(args);
      return jsonContent(await apiClient.updateLearningPathMembers(pathId, payload));
    }
  );

  server.tool(
    'list_employees',
    'List employees by name, code, email, department or status, with the employee ids learning path members take.',
    shape(ZPublicApiEmployeesQuery),
    READ_ONLY,
    async (args) => jsonContent(await apiClient.listEmployees(ZPublicApiEmployeesQuery.parse(args)))
  );
}

export function registerOfficeTools(server: McpServer, apiClient: ClassroomIoApiClient) {
  server.tool(
    'get_office_settings',
    'Whether MP Office, the shared 3D office where learning earns coins and levels, is switched on for the organization.',
    {},
    READ_ONLY,
    async () => jsonContent(await apiClient.getOfficeSettings())
  );

  server.tool(
    'update_office_settings',
    'Switch MP Office on or off for the whole organization. Switching off keeps every balance, inventory and desk layout. Only when the user asks.',
    shape(ZOfficeSettingsInput),
    WRITE,
    async (args) => jsonContent(await apiClient.updateOfficeSettings(ZOfficeSettingsInput.parse(args)))
  );

  server.tool(
    'get_office_report',
    'The MP Office economy over the last 30 days: coins earned and spent, the reward queue, failed reward events and balances that no longer match their ledger.',
    {},
    READ_ONLY,
    async () => jsonContent(await apiClient.getOfficeReport())
  );

  server.tool(
    'retry_office_events',
    'Put every failed MP Office reward event back in the queue so learners get the rewards they missed.',
    {},
    WRITE,
    async () => jsonContent(await apiClient.retryOfficeEvents())
  );
}

function jsonContent(data: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(data) }] };
}
