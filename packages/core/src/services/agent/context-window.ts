import { TOOLS_WITH_FULL_OUTPUT } from '@cio/ai-assistant';

const MAX_MESSAGES = 20;
const KEEP_RECENT = 16;
const MAX_TOOL_OUTPUT_CHARS = 2000;
const UNTRUSTED_DOCUMENT_OPEN = '<external_untrusted_document';
const UNTRUSTED_DOCUMENT_CLOSE = '</external_untrusted_document>';
const TRUNCATION_MARKER = '…[truncated]';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getToolName(part: any): string | null {
  if (typeof part.toolName === 'string') return part.toolName;

  if (typeof part.type === 'string' && part.type.startsWith('tool-')) return part.type.slice(5);

  return null;
}

/**
 * Cuts serialized tool output to the context budget. A cut that lands inside an untrusted-document
 * wrapper closes the wrapper, so the truncated remainder still reads as untrusted to the model.
 */
export function truncateToolOutput(serialized: string): string {
  if (serialized.length <= MAX_TOOL_OUTPUT_CHARS) return serialized;

  const head = serialized.slice(0, MAX_TOOL_OUTPUT_CHARS);
  const lastOpenIndex = head.lastIndexOf(UNTRUSTED_DOCUMENT_OPEN);
  const lastCloseIndex = head.lastIndexOf(UNTRUSTED_DOCUMENT_CLOSE);
  const isInsideUntrustedDocument = lastOpenIndex > lastCloseIndex;

  if (!isInsideUntrustedDocument) return head + TRUNCATION_MARKER;

  return head + TRUNCATION_MARKER + UNTRUSTED_DOCUMENT_CLOSE;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function trimToolOutputs(messages: any[]): any[] {
  return messages.map((message) => {
    if (!Array.isArray(message.parts)) return message;

    const trimmedParts = message.parts.map((part: any) => {
      if (part.state !== 'output-available' || part.output == null) return part;

      const toolName = getToolName(part);

      if (toolName && TOOLS_WITH_FULL_OUTPUT.has(toolName)) return part;

      const serialized = typeof part.output === 'string' ? part.output : JSON.stringify(part.output);

      if (serialized.length <= MAX_TOOL_OUTPUT_CHARS) return part;

      return { ...part, output: truncateToolOutput(serialized) };
    });

    return { ...message, parts: trimmedParts };
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function trimMessageHistory(messages: any[]): any[] {
  const countTrimmed = messages.length <= MAX_MESSAGES ? messages : [messages[0], ...messages.slice(-KEEP_RECENT)];

  return trimToolOutputs(countTrimmed);
}
