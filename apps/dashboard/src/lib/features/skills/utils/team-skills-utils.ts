import { skillGapTone } from './skill-levels';
import type { TeamSkillMember, TeamSkills } from './types';

function isAtTarget(member: TeamSkillMember, skillId: string): boolean {
  const cell = member.cells[skillId];

  return skillGapTone(cell.level, cell.targetLevel) === 'met';
}

/** How many of the skills their role requires a member has at target. */
export function memberTargetStats(team: TeamSkills, member: TeamSkillMember) {
  const targeted = team.columns.filter((column) => member.cells[column.id]?.targetLevel);

  return { met: targeted.filter((column) => isAtTarget(member, column.id)).length, total: targeted.length };
}

/** Per skill column: how many of the members whose role requires it are at target. */
export function summarizeSkillColumns(team: TeamSkills) {
  return team.columns.map((column) => {
    const targeted = team.members.filter((member) => member.cells[column.id]?.targetLevel);

    return {
      id: column.id,
      name: column.name,
      icon: column.icon,
      met: targeted.filter((member) => isAtTarget(member, column.id)).length,
      total: targeted.length
    };
  });
}

function percent(part: number, whole: number): number {
  return whole ? Math.round((part / whole) * 100) : 0;
}

/** Team-wide numbers: people ready for their role, required skill cells at target and rated, and the weakest skill. */
export function summarizeTeam(team: TeamSkills) {
  const columns = summarizeSkillColumns(team);
  const judged = team.members.filter((member) => member.readiness !== null);
  const ready = judged.filter((member) => member.readiness === 'READY').length;
  const cells = columns.reduce((sum, column) => sum + column.total, 0);
  const metCells = columns.reduce((sum, column) => sum + column.met, 0);
  const ratedCells = team.members.reduce(
    (sum, member) =>
      sum +
      team.columns.filter((column) => member.cells[column.id]?.targetLevel && member.cells[column.id].level !== null)
        .length,
    0
  );
  const [weakest] = columns.filter((column) => column.total > 0).sort((a, b) => a.met / a.total - b.met / b.total);

  return {
    people: judged.length,
    ready,
    readyRate: percent(ready, judged.length),
    cells,
    metCells,
    metRate: percent(metCells, cells),
    ratedCells,
    ratedRate: percent(ratedCells, cells),
    weakest: weakest && weakest.met < weakest.total ? weakest : null
  };
}

/** Consecutive skill columns that share a category, for a spanning header above the skill names. */
export function groupColumnsByCategory(team: TeamSkills) {
  const groups: { categoryId: string | null; categoryName: string | null; span: number }[] = [];
  for (const column of team.columns) {
    const last = groups.at(-1);
    if (last && last.categoryId === column.categoryId) {
      last.span += 1;
      continue;
    }

    groups.push({ categoryId: column.categoryId, categoryName: column.categoryName, span: 1 });
  }

  return groups;
}

/**
 * Members grouped by job role, roles in alphabetical order and people without a role last. Inside a group the people
 * furthest from their targets come first.
 */
export function groupMembersByRole(team: TeamSkills) {
  const toRow = (member: TeamSkillMember) => ({ member, stats: memberTargetStats(team, member) });
  const groups = new Map<string, { jobRoleId: string | null; name: string | null; rows: ReturnType<typeof toRow>[] }>();

  for (const member of team.members) {
    const key = member.jobRoleId ?? '';
    const group = groups.get(key) ?? { jobRoleId: member.jobRoleId, name: member.jobRoleName, rows: [] };
    group.rows.push(toRow(member));
    groups.set(key, group);
  }

  return [...groups.values()]
    .map((group) => ({
      ...group,
      ready: group.rows.filter((row) => row.member.readiness === 'READY').length,
      judged: group.rows.filter((row) => row.member.readiness !== null).length,
      rows: group.rows.sort(
        (a, b) =>
          a.stats.met / (a.stats.total || 1) - b.stats.met / (b.stats.total || 1) ||
          a.member.fullname.localeCompare(b.member.fullname, 'vi')
      )
    }))
    .sort((a, b) => {
      if (a.name === null || b.name === null) return Number(a.name === null) - Number(b.name === null);

      return a.name.localeCompare(b.name, 'vi');
    });
}
