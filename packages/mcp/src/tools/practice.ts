import type { ClassroomIoApiClient } from '../api-client';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';

const READ_ONLY: ToolAnnotations = { readOnlyHint: true, destructiveHint: false };

export function registerPracticeTools(server: McpServer, apiClient: ClassroomIoApiClient) {
  server.tool(
    'list_practice_scenarios',
    "List the organization's published practice call scenarios with the skills each one grades. Link one to a lesson with update_lesson, completionPolicy practice_pass and a practicePassScore.",
    {},
    READ_ONLY,
    async () => jsonContent(await apiClient.listPracticeScenarios())
  );

  server.tool(
    'list_skills',
    "List the organization's active skills with what each level looks like, to match courses and practice scenarios to them.",
    {},
    READ_ONLY,
    async () => jsonContent(await apiClient.listSkills())
  );
}

function jsonContent(data: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(data) }] };
}
