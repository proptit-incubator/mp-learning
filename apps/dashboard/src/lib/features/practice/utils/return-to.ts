const SAME_ORIGIN_PATH = /^\/(?![/\\])[^\s\\]*$/;

/**
 * `value` when it is a same-origin path such as `/courses/1/lessons/2`, otherwise null. Rejects protocol-relative
 * (`//host`), backslash and whitespace forms that browsers may resolve to another origin.
 */
export function sanitizeReturnTo(value: string | null | undefined): string | null {
  if (!value || !SAME_ORIGIN_PATH.test(value)) return null;

  return value;
}

/** Practice call page for `scenarioId` that sends the learner back to `returnTo` when they are done. */
export function getPracticeCallHref(scenarioId: string, returnTo: string): string {
  const params = new URLSearchParams({ returnTo });

  return `/lms/practice/${scenarioId}?${params.toString()}`;
}
