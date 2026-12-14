import { normalizeCourseProgressionMode, type CourseProgressionMode } from '@cio/utils/functions/course-progression';

import type { Course } from './types';

type CompletionRulesCourse = Pick<Course, 'metadata'>;

export const PROGRESSION_MODE_LABEL_KEYS: Record<CourseProgressionMode, string> = {
  free: 'course.navItem.settings.progression_mode_free',
  sequential: 'course.navItem.settings.progression_mode_sequential',
  section: 'course.navItem.settings.progression_mode_section'
};

export type CompletionRulesSummary = {
  progressionMode: CourseProgressionMode;
};

/** The completion rules as the API applies them, for read-only display outside the course Settings tab. */
export function getCompletionRulesSummary(course: CompletionRulesCourse | null): CompletionRulesSummary {
  return {
    progressionMode: normalizeCourseProgressionMode(course?.metadata?.progressionMode)
  };
}
