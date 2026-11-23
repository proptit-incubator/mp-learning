import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { snackbar } from '$features/ui/snackbar/store';
import { studentPreviewCourseId } from '$lib/utils/store/org';
import { closeAiAssistant } from '$features/ai-assistant/utils/store';
import { getCourseShareUrl } from './course-share-url';

/** Opens the course as learners see it in a new tab. Client-only. */
export function openCoursePreview({ courseId }: { courseId: string }) {
  if (!courseId || typeof window === 'undefined') return false;

  window.open(resolve(`/courses/${courseId}/lessons`, {}), '_blank', 'noopener,noreferrer');
  return true;
}

/** Switches the current tab to the learner view of a course, keeping the staff session. */
export async function startStudentPreview(courseId: string) {
  closeAiAssistant();
  studentPreviewCourseId.set(courseId);
  await goto(resolve(`/courses/${courseId}/lessons`, {}));
}

/** Leaves the learner view and returns to the course as staff see it. */
export async function stopStudentPreview(courseId: string) {
  studentPreviewCourseId.set(null);
  await goto(resolve(`/courses/${courseId}`, {}));
}

export async function copyCourseShareUrl(courseId: string) {
  if (typeof window === 'undefined') {
    return false;
  }

  const url = getCourseShareUrl(courseId, window.location.origin);

  try {
    await navigator.clipboard.writeText(url);
    snackbar.success('snackbar.public_course.url_copied');

    return true;
  } catch (error) {
    console.error('copyCourseShareUrl error:', error);
    snackbar.error('snackbar.public_course.url_copy_failed');

    return false;
  }
}
