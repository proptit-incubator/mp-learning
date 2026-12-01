import { sql } from 'drizzle-orm';

import type { OfficeRewardRuleKey } from '@cio/utils/functions/office-rewards';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';

export type LearnerXpRow = {
  profileId: string;
  fullname: string;
  avatarUrl: string | null;
  departmentId: string | null;
  department: string | null;
  xp: number;
  lessonsCompleted: number;
  practiceCalls: number;
  missionsCompleted: number;
  lastEarnedAt: string | null;
};

const LESSON_RULE: OfficeRewardRuleKey = 'LESSON_COMPLETED';
const PRACTICE_RULE: OfficeRewardRuleKey = 'PRACTICE_COMPLETED';
const MISSION_RULE: OfficeRewardRuleKey = 'MISSION_COMPLETED';

/**
 * The MP Office EXP each active employee of the organization, or of one department when `departmentId` is given,
 * earned from business day `sinceDay` on (all time when null), with how many lessons, practice calls and daily
 * missions earned it. People without EXP in the period are left out.
 */
export async function listLearnerXp(
  organizationId: string,
  sinceDay: string | null,
  departmentId: string | null = null,
  dbClient: DbOrTxClient = db
): Promise<LearnerXpRow[]> {
  const departmentFilter = departmentId ? sql`AND e.department_id = ${departmentId}` : sql``;
  const periodFilter = sinceDay ? sql`AND xe.business_day >= ${sinceDay}::date` : sql``;
  const rows = await dbClient.execute<LearnerXpRow>(sql`
    WITH learner AS (
      SELECT om.profile_id, p.fullname, p.avatar_url, e.department_id, d.name AS department
      FROM ${schema.organizationmember} om
      JOIN ${schema.employee} e ON e.member_id = om.id AND e.status = 'ACTIVE'
      JOIN ${schema.profile} p ON p.id = om.profile_id
      LEFT JOIN ${schema.department} d ON d.id = e.department_id
      WHERE om.organization_id = ${organizationId} AND om.status = 'ACTIVE' ${departmentFilter}
    ),
    earned AS (
      SELECT xe.profile_id,
        sum(xe.xp)::int AS xp,
        (count(*) FILTER (WHERE xe.rule = ${LESSON_RULE}))::int AS lessons,
        (count(*) FILTER (WHERE xe.rule = ${PRACTICE_RULE}))::int AS practice_calls,
        (count(*) FILTER (WHERE xe.rule = ${MISSION_RULE}))::int AS missions,
        max(xe.created_at) AS last_at
      FROM ${schema.officeXpEvent} xe
      WHERE xe.organization_id = ${organizationId} ${periodFilter}
      GROUP BY xe.profile_id
    )
    SELECT learner.profile_id AS "profileId",
      learner.fullname,
      learner.avatar_url AS "avatarUrl",
      learner.department_id AS "departmentId",
      learner.department,
      earned.xp,
      earned.lessons AS "lessonsCompleted",
      earned.practice_calls AS "practiceCalls",
      earned.missions AS "missionsCompleted",
      earned.last_at AS "lastEarnedAt"
    FROM learner
    JOIN earned ON earned.profile_id = learner.profile_id
  `);

  return [...rows];
}

export type LearningDepartmentRow = {
  departmentId: string;
  name: string;
  memberCount: number;
  isViewerDepartment: boolean;
};

/** The organization's departments that have active employees, with how many, and whether the viewer works in one. */
export async function listLearningDepartments(
  organizationId: string,
  viewerProfileId: string,
  dbClient: DbOrTxClient = db
): Promise<LearningDepartmentRow[]> {
  const rows = await dbClient.execute<LearningDepartmentRow>(sql`
    SELECT d.id AS "departmentId",
      d.name,
      count(*)::int AS "memberCount",
      coalesce(bool_or(om.profile_id = ${viewerProfileId}), false) AS "isViewerDepartment"
    FROM ${schema.department} d
    JOIN ${schema.employee} e ON e.department_id = d.id AND e.status = 'ACTIVE'
    JOIN ${schema.organizationmember} om ON om.id = e.member_id AND om.status = 'ACTIVE'
    WHERE d.organization_id = ${organizationId}
    GROUP BY d.id, d.name
  `);

  return [...rows];
}
