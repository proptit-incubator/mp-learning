import { randomUUID } from 'node:crypto';

import { AppError } from '@api/utils/errors';
import { ErrorCodes } from '@cio/utils/constants';
import { AgentRole } from '@cio/ai-assistant';
import { isCourseTeamMemberOrOrgAdmin } from '@cio/db/queries/group';
import { getChatConversation, saveChatMessages } from '@api/services/agent/chat-history';
import { summarizeConversation, type SummarizeOptions } from '@cio/core/services/agent/summarize';
import { enforceTokenBalance, recordModelUsage } from '@cio/core/services/agent/usage';

export async function compactConversation(
  conversationId: string,
  userId: string,
  orgId: string
): Promise<{ messages: unknown[] }> {
  const conversation = await getChatConversation(conversationId, userId);

  if (!conversation) {
    throw new AppError('Conversation not found', 'CONVERSATION_NOT_FOUND', 404);
  }

  const storedMessages = (conversation.messages ?? []) as unknown[];

  if (storedMessages.length === 0) {
    throw new AppError('No messages to compact', ErrorCodes.NO_MESSAGES_TO_COMPACT, 400);
  }

  await enforceTokenBalance(orgId);

  const isTeamMember = await isCourseTeamMemberOrOrgAdmin(conversation.courseId, userId);
  const role = isTeamMember ? AgentRole.TEACHER : AgentRole.STUDENT;
  const summary = await summarizeConversation({
    messages: storedMessages as SummarizeOptions['messages'],
    role
  });

  await recordModelUsage(orgId, userId, conversation.courseId, summary.usage, summary.modelName);

  const seed = {
    id: randomUUID(),
    role: 'user' as const,
    parts: [{ type: 'text' as const, text: summary.text }],
    metadata: {
      compaction: {
        compactedAt: new Date().toISOString(),
        originalMessageCount: storedMessages.length
      }
    }
  };

  await saveChatMessages(conversationId, userId, [seed]);

  return { messages: [seed] };
}
