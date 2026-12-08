import { generateText, generateObject, type LanguageModelUsage } from 'ai';
import { z } from 'zod';
import { AIProvider, type AIProviderConfig, type TokenUsage, createModel } from '@cio/ai-assistant';
import { pickAnyConfiguredProvider } from '@cio/ai-assistant/providers';
import { enforceTokenBalance, recordModelUsage } from '@cio/core/services/agent/usage';
import { AppError } from '@api/utils/errors';
import { getChatConversation, updateConversationTitle } from '@api/services/agent/chat-history';

/**
 * Cheap models used specifically for title generation to minimize token cost.
 */
const TITLE_MODELS: Record<AIProvider, string> = {
  [AIProvider.OPENAI]: 'gpt-4o-mini',
  [AIProvider.ANTHROPIC]: 'claude-haiku-4-5-20251001',
  [AIProvider.GOOGLE]: 'gemini-3.1-flash-lite',
  [AIProvider.MOONSHOT]: 'kimi-k2.6'
};

function createTitleModel(config: AIProviderConfig) {
  return createModel({ ...config, model: TITLE_MODELS[config.provider] });
}

export interface ConversationTitleResult {
  title: string;
  usage: LanguageModelUsage;
  modelName: string;
}

/**
 * Generates a short title from the user's first message with the provider's cheapest model.
 * The caller meters `usage`.
 */
export async function generateConversationTitle(
  firstMessageText: string,
  providerConfig: AIProviderConfig
): Promise<ConversationTitleResult> {
  const model = createTitleModel(providerConfig);

  const systemPrompt =
    "Generate a short, descriptive title (2–5 words) for a chat conversation based on the user's first message. The title must be at least 2 words — never a single word. Return ONLY the title, no quotes, no punctuation at the end.";

  const truncatedMessage = firstMessageText.slice(0, 1000);

  // Gemini 3.x counts thinking toward maxOutputTokens; disable thinking and allow headroom for the title text.
  const { text, usage } = await generateText(
    providerConfig.provider === AIProvider.GOOGLE
      ? {
          model,
          system: systemPrompt,
          prompt: truncatedMessage,
          maxOutputTokens: 256,
          maxRetries: 0,
          providerOptions: {
            google: { thinkingConfig: { thinkingBudget: 0 } }
          }
        }
      : {
          model,
          system: systemPrompt,
          prompt: truncatedMessage,
          maxOutputTokens: 96,
          maxRetries: 0
        }
  );

  return { title: text.trim().slice(0, 80), usage, modelName: TITLE_MODELS[providerConfig.provider] };
}

function buildFallbackTitle(firstMessageText: string): string {
  return firstMessageText.slice(0, 60).trim();
}

/**
 * Titles a conversation from its first message and saves the title. Uses the first message itself, unmetered,
 * when AI is not configured, the org pool is spent, or the model call fails. Throws if the conversation is not the user's.
 */
export async function titleConversation(input: {
  conversationId: string;
  userId: string;
  orgId: string;
  firstMessageText: string;
}): Promise<string> {
  const conversation = await getChatConversation(input.conversationId, input.userId);

  if (!conversation) {
    throw new AppError('Conversation not found', 'CONVERSATION_NOT_FOUND', 404);
  }

  const providerConfig = pickAnyConfiguredProvider();
  let title = buildFallbackTitle(input.firstMessageText);

  if (providerConfig) {
    try {
      await enforceTokenBalance(input.orgId);
      const generated = await generateConversationTitle(input.firstMessageText, providerConfig);

      await recordModelUsage(input.orgId, input.userId, conversation.courseId, generated.usage, generated.modelName);
      title = generated.title || title;
    } catch {
      title = buildFallbackTitle(input.firstMessageText);
    }
  }

  await updateConversationTitle(input.conversationId, input.userId, title);

  return title;
}

const CourseMeta = z.object({
  title: z.string().describe('3–6 word course title, no quotes, no trailing punctuation'),
  description: z.string().describe('20–30 word description of what students will learn')
});

export async function generateCourseMeta(
  prompt: string,
  providerConfig: AIProviderConfig
): Promise<{ title: string; description: string; usage: TokenUsage; modelName: string }> {
  const model = createTitleModel(providerConfig);

  const { object, usage } = await generateObject({
    model,
    schema: CourseMeta,
    system:
      "You are helping create an online course. Based on the user's course idea, generate a short title (3–6 words, no quotes, no trailing punctuation) and a concise description (20–30 words) explaining what students will learn.",
    prompt: prompt.slice(0, 1000),
    maxRetries: 0
  });

  return {
    title: object.title.trim().slice(0, 100),
    description: object.description.trim().slice(0, 300),
    usage: {
      promptTokens: usage.inputTokens ?? 0,
      completionTokens: usage.outputTokens ?? 0,
      totalTokens: usage.totalTokens ?? 0
    },
    modelName: TITLE_MODELS[providerConfig.provider]
  };
}
