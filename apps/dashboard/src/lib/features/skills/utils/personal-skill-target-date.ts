import { getVietnamDate } from '../../lms/utils/learning-agenda';
import type { PersonalSkillPlan } from './types';

export function personalTargetDateStatus(targetDate: string, now: Date) {
  const today = getVietnamDate(now);
  if (targetDate < today) return 'passed';
  if (targetDate === today) return 'today';

  return 'upcoming';
}

export function formatPersonalTargetDate(targetDate: string, locale: string | null | undefined) {
  return new Intl.DateTimeFormat(locale || 'vi', { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${targetDate}T00:00:00Z`)
  );
}

export function datedPersonalSkills(plan: PersonalSkillPlan) {
  return plan.items
    .filter(
      (item): item is typeof item & { targetDate: string } =>
        item.status === 'ACTIVE' && typeof item.targetDate === 'string'
    )
    .sort((left, right) => left.targetDate.localeCompare(right.targetDate));
}
