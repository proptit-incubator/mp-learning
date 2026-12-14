import {
  listMembersOfOnboardingPaths,
  listOnboardingPathItems,
  listOnboardingPaths,
  listOnboardingPathStages
} from '@cio/db/queries/onboarding-path';
import {
  isOnboardingOverdue,
  onboardingPathProgress,
  onboardingStageStatus,
  type OnboardingStageStatus
} from '@cio/utils/functions/onboarding-path';

import { resolveLearningAnalyticsScope } from '@api/services/learning-analytics';
import { resolveSkillScope } from '@api/services/skills/access';
import { requireOnboardingPath } from './paths';
import { isLiveOnboardingItem, loadOnboardingStandings, type OnboardingPathItemRow } from './progress';

type MemberRow = Awaited<ReturnType<typeof listMembersOfOnboardingPaths>>[number];
type StageRow = Awaited<ReturnType<typeof listOnboardingPathStages>>[number];
type StandingLookup = Awaited<ReturnType<typeof loadOnboardingStandings>>;

export type PathLearnerState = 'COMPLETED' | 'IN_PROGRESS' | 'NOT_STARTED';

const DUE_SOON_DAYS = 7;
const DAY_MS = 86_400_000;
const ATTENTION_LIMIT = 30;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysBetween(fromDay: string, toDay: string): number {
  return Math.round((Date.parse(toDay) - Date.parse(fromDay)) / DAY_MS);
}

function percentOf(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 100) : null;
}

function itemTitle(item: OnboardingPathItemRow): string {
  return (item.kind === 'COURSE' ? item.courseTitle : item.skillName) ?? '';
}

/** Where one member stands on one path: progress, state, deadline pressure and the stage they are on. */
function evaluateMember(
  member: MemberRow,
  stages: StageRow[],
  items: OnboardingPathItemRow[],
  standingOf: StandingLookup,
  today: string
) {
  const standings = items.map((item) => ({ item, isRequired: item.isRequired, ...standingOf(member, item) }));
  const progress = onboardingPathProgress(standings);
  const hasStarted = standings.some((standing) => standing.isDone || standing.isStarted);
  const state: PathLearnerState = progress.isReady ? 'COMPLETED' : hasStarted ? 'IN_PROGRESS' : 'NOT_STARTED';
  const isOverdue = isOnboardingOverdue(member.dueDate, progress.isReady);
  const daysLeft = member.dueDate && !progress.isReady ? daysBetween(today, member.dueDate) : null;
  const isDueSoon = daysLeft !== null && daysLeft >= 0 && daysLeft <= DUE_SOON_DAYS;
  const stageStates = stages.map((stage) => {
    const stageStandings = standings.filter((standing) => standing.item.stageId === stage.id);

    return { stageId: stage.id, status: onboardingStageStatus(stageStandings) };
  });
  const currentStage = stages.find((_, index) => stageStates[index].status !== 'DONE') ?? null;
  const nextItem = progress.isReady
    ? null
    : (standings.find((standing) => standing.isRequired && !standing.isDone)?.item ?? null);

  return { member, standings, progress, state, isOverdue, daysLeft, isDueSoon, stageStates, currentStage, nextItem };
}

type EvaluatedMember = ReturnType<typeof evaluateMember>;

/** Counts and averages shared by every slice of a report: a path, a department, the whole organization. */
function summarize(evaluated: EvaluatedMember[]) {
  const count = (predicate: (entry: EvaluatedMember) => boolean) => evaluated.filter(predicate).length;
  const completed = count((entry) => entry.state === 'COMPLETED');
  const percentTotal = evaluated.reduce((total, entry) => total + entry.progress.percent, 0);

  return {
    members: evaluated.length,
    completed,
    inProgress: count((entry) => entry.state === 'IN_PROGRESS'),
    notStarted: count((entry) => entry.state === 'NOT_STARTED'),
    overdue: count((entry) => entry.isOverdue),
    dueSoon: count((entry) => entry.isDueSoon),
    averagePercent: evaluated.length ? Math.round(percentTotal / evaluated.length) : null,
    completionRate: percentOf(completed, evaluated.length)
  };
}

function summarizeItems(items: OnboardingPathItemRow[], evaluated: EvaluatedMember[]) {
  return items.map((item, itemIndex) => {
    const standings = evaluated.map((entry) => entry.standings[itemIndex]);
    const done = standings.filter((standing) => standing.isDone).length;
    const inProgress = standings.filter((standing) => !standing.isDone && standing.isStarted).length;

    return {
      id: item.id,
      stageId: item.stageId,
      kind: item.kind as 'COURSE' | 'SKILL',
      title: itemTitle(item),
      courseId: item.courseId,
      skillId: item.skillId,
      targetLevel: item.targetLevel,
      isRequired: item.isRequired,
      done,
      inProgress,
      notStarted: standings.length - done - inProgress,
      completionRate: percentOf(done, standings.length)
    };
  });
}

function summarizeStages(stages: StageRow[], items: OnboardingPathItemRow[], evaluated: EvaluatedMember[]) {
  return stages.map((stage, stageIndex) => {
    const statuses = evaluated.map((entry) => entry.stageStates[stageIndex].status);
    const tally = (status: OnboardingStageStatus) => statuses.filter((value) => value === status).length;
    const stageItems = items.filter((item) => item.stageId === stage.id);
    const done = tally('DONE');

    return {
      id: stage.id,
      kind: stage.kind,
      title: stage.title,
      itemCount: stageItems.length,
      requiredCount: stageItems.filter((item) => item.isRequired).length,
      done,
      inProgress: tally('IN_PROGRESS'),
      notStarted: tally('NOT_STARTED'),
      completionRate: percentOf(done, statuses.length)
    };
  });
}

function groupByDepartment(evaluated: EvaluatedMember[]) {
  const groups = new Map<string, { departmentId: string | null; department: string; entries: EvaluatedMember[] }>();
  for (const entry of evaluated) {
    const key = entry.member.departmentId ?? 'none';
    const group = groups.get(key) ?? {
      departmentId: entry.member.departmentId,
      department: entry.member.department,
      entries: []
    };
    group.entries.push(entry);
    groups.set(key, group);
  }

  return [...groups.values()];
}

function toLearnerRow(entry: EvaluatedMember) {
  const { member } = entry;

  return {
    employeeId: member.employeeId,
    profileId: member.profileId,
    fullname: member.fullname,
    employeeCode: member.employeeCode,
    jobTitle: member.jobTitle,
    departmentId: member.departmentId,
    department: member.department,
    dueDate: member.dueDate,
    source: member.source,
    assignedAt: member.assignedAt,
    state: entry.state,
    percent: entry.progress.percent,
    doneCount: entry.progress.doneCount,
    requiredCount: entry.progress.requiredCount,
    isOverdue: entry.isOverdue,
    isDueSoon: entry.isDueSoon,
    daysLeft: entry.daysLeft,
    currentStage: entry.currentStage
      ? { id: entry.currentStage.id, kind: entry.currentStage.kind, title: entry.currentStage.title }
      : null,
    nextItem: entry.nextItem
      ? { kind: entry.nextItem.kind as 'COURSE' | 'SKILL', title: itemTitle(entry.nextItem) }
      : null
  };
}

/** Lower is more urgent: overdue, then due soon, then not started, then in progress, then completed. */
function urgencyRank(entry: EvaluatedMember): number {
  if (entry.isOverdue) return 0;
  if (entry.isDueSoon) return 1;
  if (entry.state === 'NOT_STARTED') return 2;
  if (entry.state === 'IN_PROGRESS') return 3;

  return 4;
}

function byUrgency(left: EvaluatedMember, right: EvaluatedMember): number {
  const rankGap = urgencyRank(left) - urgencyRank(right);
  if (rankGap !== 0) return rankGap;

  return (left.daysLeft ?? Number.MAX_SAFE_INTEGER) - (right.daysLeft ?? Number.MAX_SAFE_INTEGER);
}

/**
 * One path's report for admins and managers: overall standing, how members move through stages, which items hold
 * them back, departments and every member ordered by urgency. Managers see only their reporting line.
 */
export async function getOnboardingPathReport(orgId: string, actorId: string, pathId: string) {
  const scope = await resolveSkillScope(orgId, actorId);
  const path = await requireOnboardingPath(orgId, pathId);
  const managerEmployeeId = scope.kind === 'reports' ? scope.managerEmployeeId : null;

  const [members, stages, itemRows] = await Promise.all([
    listMembersOfOnboardingPaths([pathId], managerEmployeeId),
    listOnboardingPathStages([pathId]),
    listOnboardingPathItems([pathId])
  ]);
  const items = itemRows.filter(isLiveOnboardingItem);
  const standingOf = await loadOnboardingStandings(orgId, items, members);
  const today = todayIso();
  const evaluated = members.map((member) => evaluateMember(member, stages, items, standingOf, today));
  const departments = groupByDepartment(evaluated).map((group) => {
    const slice = summarize(group.entries);

    return { departmentId: group.departmentId, department: group.department, ...slice };
  });
  const overall = summarize(evaluated);
  const selfJoined = evaluated.filter((entry) => entry.member.source === 'SELF').length;
  const stageSummaries = summarizeStages(stages, items, evaluated);
  const itemSummaries = summarizeItems(items, evaluated);
  const learnerRows = [...evaluated].sort(byUrgency).map(toLearnerRow);
  const generatedAt = new Date().toISOString();

  return {
    generatedAt,
    scope: scope.kind,
    path: { id: path.id, title: path.title, status: path.status, targetDays: path.targetDays },
    summary: { ...overall, selfJoined },
    stages: stageSummaries,
    items: itemSummaries,
    departments,
    learners: learnerRows
  };
}

/** The required item fewest members have finished, among items at least one member could have finished. */
function findBottleneck(items: ReturnType<typeof summarizeItems>) {
  const candidates = items.filter((item) => item.isRequired && item.completionRate !== null);
  if (!candidates.length) return null;

  const [lowest] = [...candidates].sort((left, right) => (left.completionRate ?? 0) - (right.completionRate ?? 0));

  return { id: lowest.id, kind: lowest.kind, title: lowest.title, completionRate: lowest.completionRate };
}

function matchesDepartment(member: MemberRow, departmentId: string | undefined): boolean {
  if (!departmentId) return true;
  if (departmentId === 'none') return member.departmentId === null;

  return member.departmentId === departmentId;
}

/**
 * Every path's standing side by side for the training analytics page, with departments across paths and the
 * members who most need a nudge. Managers see only their reporting line; `departmentId` narrows to one department.
 */
export async function getOnboardingPathsAnalytics(orgId: string, actorId: string, departmentId?: string) {
  const scope = await resolveLearningAnalyticsScope(orgId, actorId);
  const managerEmployeeId = scope.kind === 'reports' ? scope.managerEmployeeId : null;
  const paths = await listOnboardingPaths(orgId);
  const pathIds = paths.map((path) => path.id);

  const [memberRows, stages, itemRows] = await Promise.all([
    listMembersOfOnboardingPaths(pathIds, managerEmployeeId),
    listOnboardingPathStages(pathIds),
    listOnboardingPathItems(pathIds)
  ]);
  const members = memberRows.filter((member) => matchesDepartment(member, departmentId));
  const items = itemRows.filter(isLiveOnboardingItem);
  const learners = [...new Map(members.map((member) => [member.employeeId, member])).values()];
  const standingOf = await loadOnboardingStandings(orgId, items, learners);
  const today = todayIso();

  const pathReports = paths.map((path) => {
    const pathStages = stages.filter((stage) => stage.pathId === path.id);
    const pathItems = items.filter((item) => item.pathId === path.id);
    const evaluated = members
      .filter((member) => member.pathId === path.id)
      .map((member) => evaluateMember(member, pathStages, pathItems, standingOf, today));

    const itemSummaries = summarizeItems(pathItems, evaluated);

    return { path, evaluated, items: itemSummaries };
  });
  const everyone = pathReports.flatMap((report) => report.evaluated);
  const pathTitleById = new Map(paths.map((path) => [path.id, path.title]));

  const departments = groupByDepartment(everyone).map((group) => {
    const learnerCount = new Set(group.entries.map((entry) => entry.member.employeeId)).size;
    const slice = summarize(group.entries);
    const pathSlices = pathReports.flatMap((report) => {
      const entries = group.entries.filter((entry) => entry.member.pathId === report.path.id);
      if (!entries.length) return [];

      const pathSlice = summarize(entries);

      return [
        {
          pathId: report.path.id,
          members: pathSlice.members,
          completed: pathSlice.completed,
          overdue: pathSlice.overdue,
          averagePercent: pathSlice.averagePercent
        }
      ];
    });

    return {
      departmentId: group.departmentId,
      department: group.department,
      learners: learnerCount,
      ...slice,
      paths: pathSlices
    };
  });

  const attention = everyone
    .filter((entry) => entry.isOverdue || entry.isDueSoon || entry.state === 'NOT_STARTED')
    .sort(byUrgency)
    .slice(0, ATTENTION_LIMIT)
    .map((entry) => ({
      ...toLearnerRow(entry),
      pathId: entry.member.pathId,
      pathTitle: pathTitleById.get(entry.member.pathId) ?? ''
    }));

  const overall = summarize(everyone);
  const activePaths = paths.filter((path) => path.status === 'ACTIVE').length;
  const pathRows = pathReports.map((report) => {
    const slice = summarize(report.evaluated);
    const bottleneck = findBottleneck(report.items);

    return {
      id: report.path.id,
      title: report.path.title,
      status: report.path.status,
      jobRoleName: report.path.jobRoleName,
      targetDays: report.path.targetDays,
      stageCount: report.path.stageCount,
      courseCount: report.path.courseCount,
      skillCount: report.path.skillCount,
      ...slice,
      bottleneck
    };
  });
  const generatedAt = new Date().toISOString();

  return {
    generatedAt,
    scope: scope.kind,
    departmentId: departmentId ?? null,
    totals: { ...overall, learners: learners.length, paths: paths.length, activePaths },
    paths: pathRows,
    departments,
    attention
  };
}
