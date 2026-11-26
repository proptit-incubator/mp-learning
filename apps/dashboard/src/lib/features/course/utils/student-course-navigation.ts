export const APPLICATION_FEEDBACK_HASH = '#application-feedback';

export function getStudentCourseContinuePath(courseId: string): string {
  return `/courses/${courseId}/lessons?next=true`;
}
