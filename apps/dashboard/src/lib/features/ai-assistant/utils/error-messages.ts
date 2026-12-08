import { t } from '$lib/utils/functions/translations';

const AI_ERROR_KEYS: Record<string, string> = {
  USER_AI_LIMIT_REACHED: 'ai_assistant.user_limit_reached',
  TOKEN_LIMIT_REACHED: 'ai_assistant.tokens_exhausted',
  AI_DISABLED: 'ai_assistant.error_ai_disabled',
  AI_NOT_CONFIGURED: 'ai_assistant.error_ai_not_configured',
  COURSE_ACCESS_DENIED: 'ai_assistant.error_course_access',
  NOT_COURSE_TEAM_MEMBER: 'ai_assistant.error_course_access',
  UPGRADE_REQUIRED: 'ai_assistant.error_upgrade_required',
  AI_TUTOR_DISABLED: 'aiTutor.takeABreak.disabled',
  LEARNER_CAP_REACHED: 'aiTutor.takeABreak.learnerCap',
  POOL_EXHAUSTED: 'aiTutor.takeABreak.poolExhausted',
  AGENT_RUN_RETRY_LIMIT_REACHED: 'ai_assistant.error_run_retry_limit',
  AGENT_RUN_CANCELED: 'ai_assistant.error_run_canceled',
  AGENT_RUN_ALREADY_COMPLETED: 'ai_assistant.error_run_completed',
  AGENT_RUN_ENQUEUE_FAILED: 'ai_assistant.error_run_enqueue_failed',
  'Content is locked': 'ai_assistant.error_content_locked'
};

function readJsonErrorCode(rawError: string): unknown {
  try {
    return (JSON.parse(rawError) as { code?: unknown } | null)?.code;
  } catch {
    return null;
  }
}

/** Reads the API error code from a raw error: a JSON error body, or text containing a known code. */
export function extractAiErrorCode(rawError: string): string | null {
  const jsonCode = readJsonErrorCode(rawError);

  if (typeof jsonCode === 'string' && jsonCode in AI_ERROR_KEYS) return jsonCode;

  return Object.keys(AI_ERROR_KEYS).find((code) => rawError.includes(code)) ?? null;
}

/** Turns a raw AI error (JSON body, provider text or code) into a translated message; unknown errors get a generic one. */
export function getAiErrorMessage(rawError: string | null | undefined): string {
  if (!rawError) return t.get('ai_assistant.error_generic');

  const code = extractAiErrorCode(rawError);

  if (code) return t.get(AI_ERROR_KEYS[code]);

  const lowerMessage = rawError.toLowerCase();

  if (lowerMessage.includes('quota exceeded') || lowerMessage.includes('rate limit')) {
    const retryMatch = rawError.match(/retry in (\d+(?:\.\d+)?)/i);
    const waitSeconds = retryMatch ? Math.ceil(parseFloat(retryMatch[1])) : null;

    return waitSeconds
      ? t.get('ai_assistant.error_rate_limit_with_wait', { seconds: waitSeconds })
      : t.get('ai_assistant.error_rate_limit');
  }

  if (lowerMessage.includes('context length') || lowerMessage.includes('too long')) {
    return t.get('ai_assistant.error_context_too_long');
  }

  if (lowerMessage.includes('network') || lowerMessage.includes('connection') || lowerMessage.includes('fetch')) {
    return t.get('ai_assistant.error_network');
  }

  return t.get('ai_assistant.error_generic');
}
