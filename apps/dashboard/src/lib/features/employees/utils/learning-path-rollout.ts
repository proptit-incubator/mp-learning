import type { LearningPath } from './types';

export function isRolloutBlocked(path: LearningPath) {
  return (
    Boolean(path.archivedAt) ||
    !path.courses.length ||
    path.courses.some(({ courseId, title }) => !courseId || title === null)
  );
}

export function rolloutSignature(path: LearningPath) {
  return JSON.stringify([
    path.title,
    path.basedOnTitle,
    path.archivedAt,
    path.sequential,
    path.courses.map(({ courseId, title, required }) => [courseId, title, required])
  ]);
}
