/** The title the API stores on a conversation nobody has titled yet. */
export const DEFAULT_CONVERSATION_TITLE = 'New conversation';

/** Whether a conversation still carries no real title, so the UI shows the localized "untitled" label. */
export function isDefaultConversationTitle(title: string | null | undefined): boolean {
  return !title || title === DEFAULT_CONVERSATION_TITLE;
}
