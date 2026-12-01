import { ZLessonVideoQuestionsReplace, type TLessonVideoQuestionInput } from '@cio/utils/validation/lesson';
import type {
  ManagedVideoQuestion,
  VideoQuestionDraft,
  VideoQuestionDraftError,
  VideoQuestionOptionDraft
} from '$features/course/utils/types';

type TimedQuestion = { atSeconds: number; passed: boolean };

/**
 * The earliest unpassed question at or before `currentSeconds`, so a forward seek past several checkpoints stops at
 * the first one skipped.
 */
export function findDueVideoQuestion<TQuestion extends TimedQuestion>(
  questions: TQuestion[],
  currentSeconds: number
): TQuestion | null {
  let due: TQuestion | null = null;
  for (const question of questions) {
    if (question.passed || question.atSeconds > currentSeconds) continue;
    if (!due || question.atSeconds < due.atSeconds) due = question;
  }

  return due;
}

/** Start of the segment leading up to `atSeconds`: the latest earlier checkpoint, or 0. */
export function getPreviousCheckpointSeconds(questions: { atSeconds: number }[], atSeconds: number): number {
  return questions.reduce(
    (latest, question) => (question.atSeconds < atSeconds && question.atSeconds > latest ? question.atSeconds : latest),
    0
  );
}

/** Parses `ss`, `m:ss` or `h:mm:ss` into whole seconds; undefined when the text is not a timestamp. */
export function parseVideoTimestamp(text: string): number | undefined {
  const trimmed = text.trim();
  if (!/^\d+(:\d{1,2}){0,2}$/.test(trimmed)) return undefined;

  const parts = trimmed.split(':').map((part) => Number.parseInt(part, 10));
  const [leading, ...rest] = parts;
  if (rest.some((part) => part >= 60)) return undefined;

  return rest.reduce((total, part) => total * 60 + part, leading);
}

export function createVideoQuestionOptionDraft(): VideoQuestionOptionDraft {
  return { id: crypto.randomUUID(), label: '', isCorrect: false };
}

export function createVideoQuestionDraft(atSeconds: number): VideoQuestionDraft {
  const options = [createVideoQuestionOptionDraft(), createVideoQuestionOptionDraft()];

  return { key: crypto.randomUUID(), atSeconds, prompt: '', options, explanation: '' };
}

export function toVideoQuestionDrafts(questions: ManagedVideoQuestion[]): VideoQuestionDraft[] {
  return questions
    .map((question) => ({
      key: question.id,
      id: question.id,
      atSeconds: question.atSeconds,
      prompt: question.prompt,
      options: question.options.map((option) => ({ ...option })),
      explanation: question.explanation
    }))
    .sort((left, right) => left.atSeconds - right.atSeconds);
}

export function toVideoQuestionInputs(drafts: VideoQuestionDraft[]): TLessonVideoQuestionInput[] {
  return drafts.map((draft) => ({
    id: draft.id,
    atSeconds: draft.atSeconds,
    prompt: draft.prompt,
    options: draft.options,
    explanation: draft.explanation
  }));
}

function toDraftError(path: PropertyKey[], code: string): VideoQuestionDraftError | null {
  const [field, , optionField] = path;
  if (field === 'atSeconds') return 'time_invalid';
  if (field === 'prompt') return 'prompt_required';
  if (field === 'options' && optionField === 'label') return 'option_label_required';
  if (field === 'options' && (code === 'too_small' || code === 'too_big')) return 'options_count';
  if (field === 'options') return 'correct_required';

  return null;
}

/**
 * Validates drafts against the API contract plus the video's known duration.
 * @returns error codes keyed by draft `key`; empty when every draft is valid.
 */
export function getVideoQuestionDraftErrors(
  drafts: VideoQuestionDraft[],
  durationSeconds: number | null
): Map<string, VideoQuestionDraftError[]> {
  const errors = new Map<string, VideoQuestionDraftError[]>();
  const addError = (draftKey: string, error: VideoQuestionDraftError) => {
    const current = errors.get(draftKey) ?? [];
    if (!current.includes(error)) errors.set(draftKey, [...current, error]);
  };

  const parsed = ZLessonVideoQuestionsReplace.safeParse({ questions: toVideoQuestionInputs(drafts) });
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const [, draftIndex, ...fieldPath] = issue.path;
      const draft = typeof draftIndex === 'number' ? drafts[draftIndex] : undefined;
      const error = draft ? toDraftError(fieldPath, issue.code) : null;
      if (draft && error) addError(draft.key, error);
    }
  }

  if (durationSeconds && durationSeconds > 0) {
    for (const draft of drafts) {
      if (draft.atSeconds > durationSeconds) addError(draft.key, 'time_past_end');
    }
  }

  return errors;
}
