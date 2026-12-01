import { listLearnerPracticeLessonsByScenario } from '@cio/db/queries/lesson';
import type { TPracticeCall } from '@cio/db/types';
import { syncPracticeLessonCompletion } from '@api/services/lesson';
import { evaluateCourseCertification } from '@api/services/course/completion';

/**
 * Completes every practice lesson on the call's scenario that the caller is enrolled in and now passes, then
 * re-evaluates certification for the courses that changed. Logs failures instead of throwing.
 */
export async function syncPracticeLessonsForCall(call: Pick<TPracticeCall, 'scenarioId' | 'profileId'>) {
  try {
    const lessons = await listLearnerPracticeLessonsByScenario(call.scenarioId, call.profileId);

    for (const lesson of lessons) {
      const result = await syncPracticeLessonCompletion(lesson.id, call.profileId);
      if (!result.didJustComplete) continue;

      void evaluateCourseCertification(lesson.courseId, call.profileId).catch((certError) => {
        console.error('Failed to evaluate course certification after practice lesson completion:', certError);
      });
    }
  } catch (error) {
    console.error('practice lessons could not be synced:', error);
  }
}
