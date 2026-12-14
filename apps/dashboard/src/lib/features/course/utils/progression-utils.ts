import {
  annotateContentItem,
  computeProgressionAccess,
  flattenNavigableItems,
  getProgressionSectionKeys,
  normalizeCourseProgressionMode
} from '@cio/utils/functions/course-progression';
import type { Course } from './types';

/** Recomputes student progression locks on in-memory course content after completion changes. */
export function syncProgressionAccessToCourse(course: Course): Course {
  if (!course.content) return course;

  const accessById = computeProgressionAccess({
    navigableItems: flattenNavigableItems(course.content),
    progressionMode: normalizeCourseProgressionMode(course.metadata?.progressionMode),
    sectionKeyById: getProgressionSectionKeys(course.content)
  });

  if (course.content.grouped) {
    return {
      ...course,
      content: {
        ...course.content,
        sections: course.content.sections.map((section) => ({
          ...section,
          items: section.items.map((item) => annotateContentItem(item, accessById))
        }))
      }
    };
  }

  return {
    ...course,
    content: {
      ...course.content,
      items: course.content.items.map((item) => annotateContentItem(item, accessById))
    }
  };
}
