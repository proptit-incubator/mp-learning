import { PRACTICE_ASSIGNMENT_MAX_PEOPLE } from '@cio/utils/validation/practice';
import type { TeamSkillMember, TeamSkills } from './types';

export function getCoachingMembers(item: TeamSkills['actions']['weakSkills'][number], members: TeamSkillMember[]) {
  const memberById = new Map(members.map((member) => [member.profileId, member]));
  return [...new Set(item.belowProfileIds)].flatMap((profileId) => {
    const member = memberById.get(profileId);
    const cell = member?.cells[item.skillId];
    if (!member || !cell?.targetLevel || (cell.level ?? 0) >= cell.targetLevel) return [];

    return [member];
  });
}

export function isCoachingSelectionValid(selectedIds: ReadonlySet<string>, eligibleIds: ReadonlySet<string>) {
  return (
    selectedIds.size > 0 &&
    selectedIds.size <= PRACTICE_ASSIGNMENT_MAX_PEOPLE &&
    [...selectedIds].every((profileId) => eligibleIds.has(profileId))
  );
}
