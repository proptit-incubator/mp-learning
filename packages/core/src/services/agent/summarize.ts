import { generateText, type LanguageModelUsage } from 'ai';
import { AgentRole } from '@cio/ai-assistant';
import { createModel, pickAnyConfiguredProvider } from '@cio/ai-assistant/providers';
import { AppError } from '@cio/utils/errors';

const SUMMARY_LANGUAGE_RULE = `Language: write the whole summary, section headings included, in the language the conversation is mostly written in (Vietnamese when the user writes Vietnamese). Keep tool names, URLs, ids and quoted course titles unchanged.`;

const TEACHER_SUMMARY_SYSTEM_PROMPT = `You are summarizing a multi-turn course-creation chat so the assistant can pick up exactly where it left off in a new conversation.

Write the summary as a handoff note addressed to the assistant. It must be DETAILED — assume the receiving assistant has zero prior context.

Required structure (these sections in this order, written in plain text without markdown):

1. Course context: course title, intended audience, primary outcomes, and the active template flow (Product 101, Product Onboarding, Expert on X, or other) if any.
2. Template form answers: every answered field by key and value, including the chosen depth tier (light / balanced / deep_doc) and any documentation URL provided.
3. Documentation fetched: list every URL that was fetched via fetch_documentation_url and a one-line note on what was learned from each (key product surface area, vocabulary, workflows). Do NOT skip this section if any docs were fetched.
4. Plan status: whether a course plan has been generated, the plan title and section count, and whether it was approved, edited, or still pending changes.
5. Implementation progress: which sections / lessons / exercises were already created (by title), and any tool errors hit.
6. Open decisions: anything the teacher said they still wanted to do, change, or get an answer on.
7. Continue by: an explicit next action for the assistant (e.g. "Fetch the remaining linked docs and then call generate_course_plan", or "Resume implementing from section 4").

Length target: at least 250 words; expand as needed to capture detail. Do not write a high-level paragraph; write the structured handoff above. Never abbreviate or omit sections — write "(none)" if a section is empty.

${SUMMARY_LANGUAGE_RULE}`;

const STUDENT_SUMMARY_SYSTEM_PROMPT = `You are summarizing a multi-turn tutoring chat between a learner and the course AI tutor so the tutor can continue helping without the earlier messages.

Write the summary as a handoff note addressed to the tutor. Assume the tutor has zero prior context.

Required structure (these sections in this order, written in plain text without markdown):

1. Learning context: the course, lesson or exercise the learner was working on.
2. Questions asked: each question the learner asked, in one line each.
3. What was explained: the key explanations, examples and hints the tutor gave.
4. Understanding: what the learner now understands and any misconceptions or difficulties that remain.
5. Exercise progress: which exercises were discussed and how far the learner got. Never record answers the tutor withheld.
6. Continue by: the next helpful step for the tutor.

Keep it under 300 words. Write "(none)" if a section is empty.

${SUMMARY_LANGUAGE_RULE}`;

interface InboundMessagePart {
  type: string;
  text?: string;
  toolName?: string;
  state?: string;
  input?: unknown;
  output?: unknown;
}

interface InboundMessage {
  role: string;
  content?: string;
  parts?: InboundMessagePart[];
  metadata?: Record<string, unknown> | null | undefined;
}

export interface SummarizeOptions {
  messages: InboundMessage[];
  /** Whose chat is summarized; learner tutoring chats get their own structure. Defaults to teacher. */
  role?: AgentRole;
}

export interface SummarizeDeltaOptions extends SummarizeOptions {
  existingSummary?: string | null;
}

export interface ConversationSummary {
  text: string;
  usage: LanguageModelUsage | undefined;
  modelName: string;
}

function truncate(input: string, max: number): string {
  if (input.length <= max) return input;

  return `${input.slice(0, max)}…`;
}

function stringifySafely(value: unknown): string {
  try {
    return typeof value === 'string' ? value : JSON.stringify(value);
  } catch {
    return '[unserializable]';
  }
}

function partsToText(message: InboundMessage): string {
  const lines: string[] = [];

  if (message.content && message.content.trim().length > 0) {
    lines.push(message.content.trim());
  }

  for (const part of message.parts ?? []) {
    if (part.type === 'text' && part.text) {
      lines.push(part.text.trim());
      continue;
    }

    if (part.type === 'tool-invocation' || part.type?.startsWith('tool-')) {
      const toolName = part.toolName ?? (part.type.startsWith('tool-') ? part.type.slice(5) : 'unknown_tool');

      const inputText = part.input !== undefined ? truncate(stringifySafely(part.input), 600) : '';
      const outputText = part.output !== undefined ? truncate(stringifySafely(part.output), 1500) : '';

      const segments: string[] = [`[tool:${toolName}]`];

      if (inputText) {
        segments.push(`input=${inputText}`);
      }

      if (outputText) {
        segments.push(`output=${outputText}`);
      }

      lines.push(segments.join(' '));
    }
  }

  const metadataTemplate = message.metadata?.template;

  if (metadataTemplate && typeof metadataTemplate === 'object') {
    lines.push(`[template-action] ${truncate(stringifySafely(metadataTemplate), 600)}`);
  }

  return lines.join('\n');
}

const MAX_CONVERSATION_CHARS = 60_000;
const MAX_OUTPUT_TOKENS = 2_000;

/** Builds the role's summary prompt (exported for tests). */
export function getSummarySystemPrompt(role: AgentRole | undefined): string {
  return role === AgentRole.STUDENT ? STUDENT_SUMMARY_SYSTEM_PROMPT : TEACHER_SUMMARY_SYSTEM_PROMPT;
}

function buildTranscriptTail(messages: InboundMessage[]): string {
  const conversationLines: string[] = [];

  for (const message of messages) {
    const speaker = message.role === 'user' ? 'User' : 'Assistant';
    const body = partsToText(message);

    if (!body.trim()) {
      continue;
    }

    conversationLines.push(`${speaker}: ${body}`);
  }

  const conversationText = conversationLines.join('\n\n');

  if (conversationText.length <= MAX_CONVERSATION_CHARS) return conversationText;

  return conversationText.slice(conversationText.length - MAX_CONVERSATION_CHARS);
}

async function generateSummary(role: AgentRole | undefined, prompt: string): Promise<ConversationSummary> {
  const providerConfig = pickAnyConfiguredProvider();

  if (!providerConfig) {
    throw new AppError('AI assistant is not configured', 'AI_NOT_CONFIGURED', 503);
  }

  const model = createModel(providerConfig);
  const result = await generateText({
    model,
    system: getSummarySystemPrompt(role),
    prompt,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    maxRetries: 0
  });

  return {
    text: result.text.trim(),
    usage: result.usage,
    modelName: providerConfig.model || providerConfig.provider
  };
}

/** Summarizes a chat into a handoff note in the conversation's language. The caller meters `usage`. */
export async function summarizeConversation(options: SummarizeOptions): Promise<ConversationSummary> {
  const transcript = buildTranscriptTail(options.messages ?? []);
  const prompt = `Here is the conversation to summarize. Tool calls appear as [tool:name] input=… output=… lines.\n\n${transcript}\n\nReturn the structured handoff note described in the system prompt.`;

  return generateSummary(options.role, prompt);
}

/** Merges new messages into an existing summary. The caller meters `usage`. */
export async function summarizeConversationDelta(options: SummarizeDeltaOptions): Promise<ConversationSummary> {
  if (!options.existingSummary?.trim()) {
    return summarizeConversation({ messages: options.messages, role: options.role });
  }

  const transcript = buildTranscriptTail(options.messages ?? []);
  const prompt = `Existing structured handoff summary:\n\n${options.existingSummary.trim()}\n\nNew conversation messages to merge into that summary:\n\n${transcript}\n\nReturn one updated structured handoff note with the same sections. Preserve every concrete detail the existing summary records (plan status, answers, fetched sources, created items, open decisions) and the next step.`;

  return generateSummary(options.role, prompt);
}
