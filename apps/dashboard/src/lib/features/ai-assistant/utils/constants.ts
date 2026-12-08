/** When set (e.g. to `1`), the streaming "don't reload" banner stays hidden across sessions */
export const AI_AGENT_RUNNING_WARNING_DISMISSED_KEY = 'classroomio-ai-agent-running-warning-dismissed';

export const AI_COURSE_CHAT_DEFAULT_WIDTH = 360;
export const AI_COURSE_CHAT_MIN_WIDTH = 280;
export const AI_COURSE_CHAT_MAX_WIDTH = 520;
export const AI_COURSE_CHAT_STORAGE_KEY = 'classroomio-ai-course-chat-width';
export const AI_CHAT_MODEL_STORAGE_KEY = 'classroomio-ai-chat-model';

/** Quick-action chips; the translated `key` is both the chip label and the message sent. */
export const AI_ASSISTANT_QUICK_ACTION_ENTRIES = [
  { key: 'ai_assistant.quick_action.upload_document_course' },
  { key: 'ai_assistant.quick_action.draft_lesson' },
  { key: 'ai_assistant.quick_action.generate_questions_from_lesson' },
  { key: 'ai_assistant.quick_action.summarize_lesson' },
  { key: 'ai_assistant.quick_action.publish_course' }
] as const;

/** Learner quick-action chips; the translated `key` is both the chip label and the message sent. */
export const STUDENT_QUICK_ACTION_ENTRIES = [
  { key: 'ai_assistant.student_quick_action.explain_lesson' },
  { key: 'ai_assistant.student_quick_action.quiz_me' },
  { key: 'ai_assistant.student_quick_action.summarize_section' },
  { key: 'ai_assistant.student_quick_action.what_to_review' }
] as const;

/** Document types the AI assistant can read: PDF, Word, PowerPoint and OpenDocument text. */
export const AI_DOCUMENT_ACCEPT =
  '.pdf,.docx,.pptx,.odt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.oasis.opendocument.text';
