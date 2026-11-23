const ACCENT_PALETTE = ['#1859f1', '#22c3e6', '#f472b6', '#7c6cf0', '#f5a524', '#16b364'] as const;

/**
 * Colour for a course card: the course's first tag colour when it has one, otherwise a brand colour picked
 * deterministically from the course id so the same course keeps its colour between visits.
 */
export function getCourseAccentColor(courseId: string, tagColor?: string | null): string {
  if (tagColor) return tagColor;

  let hash = 0;
  for (const character of courseId) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }

  return ACCENT_PALETTE[hash % ACCENT_PALETTE.length];
}
