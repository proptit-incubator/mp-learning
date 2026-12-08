import type { AgentStatusData } from './types';

/** Whether a learner's tutor is switched on with a non-zero monthly allowance. */
export function isLearnerTutorOn(tutor: AgentStatusData['tutor'] | null | undefined): boolean {
  if (!tutor?.enabled) return false;

  return tutor.cap == null || tutor.cap > 0;
}

/** Whether the course's AI assistant should be offered to this person: staff always, learners while their tutor is on. */
export function isCourseAssistantAvailable(status: AgentStatusData): boolean {
  if (!status.enabled) return false;

  if (status.role !== 'student') return true;

  return isLearnerTutorOn(status.tutor);
}
