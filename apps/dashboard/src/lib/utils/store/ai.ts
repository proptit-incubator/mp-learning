import { derived, writable } from 'svelte/store';
import { currentOrg } from './org';

/**
 * Whether the server has an AI provider and has not been started with `AI_ENABLED=false`. `null` until the account
 * has loaded, so pages can wait instead of treating "not known yet" as "off".
 */
export const aiConfigured = writable<boolean | null>(null);

/**
 * Whether the course open right now offers its AI assistant to this person: always for course staff, and for a
 * learner only while the tutor is on with a non-zero allowance. `null` outside a course or until the status loads.
 */
export const courseAssistantAvailable = writable<boolean | null>(null);

/**
 * AI features show only when the server can run them, the organization has not turned them off, and, inside a
 * course, the assistant is available to this person.
 */
export const aiEnabled = derived(
  [aiConfigured, currentOrg, courseAssistantAvailable],
  ([$aiConfigured, $currentOrg, $courseAssistantAvailable]) =>
    $aiConfigured === null
      ? null
      : $aiConfigured && $currentOrg.settings?.ai?.enabled !== false && $courseAssistantAvailable !== false
);
