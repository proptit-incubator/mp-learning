import {
  getJobPosting,
  listOpenJobPostings,
  listProfileJobApplications,
  submitJobApplication,
  withdrawJobApplication
} from '@cio/db/queries/job-postings';
import {
  getJobRole,
  getSkillEmployeeByProfile,
  listJobRoles,
  listSkillRatings,
  listSkills
} from '@cio/db/queries/skills';
import {
  canApplyToJobPosting,
  canWithdrawJobApplication,
  jobPostingPhase,
  jobPostingToday
} from '@cio/utils/functions/job-posting';
import type { TJobApplicationCreate, TJobApplicationStatus } from '@cio/utils/validation/job-postings';

import { publicSkill } from '@api/services/skills/profile';
import { AppError, ErrorCodes } from '@api/utils/errors';
import { postingNotFound } from './manage';
import { withPhase } from './shape';
import { roleStanding } from './standing';

function toApplication(application: { id: string; status: string; note: string; createdAt: string } | undefined) {
  if (!application) return null;

  return {
    id: application.id,
    status: application.status as TJobApplicationStatus,
    note: application.note,
    createdAt: application.createdAt
  };
}

/** A posting a learner may see: anything already published. Throws 404 for drafts and unknown postings. */
async function requirePublishedPosting(orgId: string, postingId: string) {
  const posting = await getJobPosting(orgId, postingId);
  if (!posting || posting.status === 'DRAFT') postingNotFound();

  return posting;
}

/** Open postings with the caller's readiness for each posting's job role and their application, if any. */
export async function listOpenPostingsForProfile(orgId: string, profileId: string) {
  const today = jobPostingToday();
  const postings = await listOpenJobPostings(orgId, today);
  const postingIds = postings.map((posting) => posting.id);

  const [roles, applications, employee] = await Promise.all([
    listJobRoles(orgId),
    listProfileJobApplications(profileId, postingIds),
    getSkillEmployeeByProfile(orgId, profileId)
  ]);
  const roleById = new Map(roles.map((role) => [role.id, role]));
  const skillIds = [
    ...new Set(
      postings.flatMap((posting) => roleById.get(posting.jobRoleId)?.skills.map((skill) => skill.skillId) ?? [])
    )
  ];
  const ratings = skillIds.length ? await listSkillRatings(orgId, [profileId], skillIds) : [];

  return postings.map((posting) => {
    const standing = roleStanding(roleById.get(posting.jobRoleId)?.skills ?? [], ratings);
    const application = toApplication(applications.find((row) => row.postingId === posting.id));
    const { description: _description, ...summary } = withPhase(posting, today);

    return {
      ...summary,
      isCurrentRole: employee?.jobRoleId === posting.jobRoleId,
      readiness: standing.readiness,
      requiredCount: standing.requiredCount,
      metCount: standing.metCount,
      application,
      canApply: canApplyToJobPosting(summary.phase, application?.status ?? null)
    };
  });
}

/**
 * One published posting with its job role, every role skill with the caller's level against the target, and what the
 * caller may do with their application. Throws 404 for drafts and unknown postings.
 */
export async function getPostingForProfile(orgId: string, profileId: string, postingId: string) {
  const posting = await requirePublishedPosting(orgId, postingId);

  const [role, skills, applications, employee] = await Promise.all([
    getJobRole(orgId, posting.jobRoleId),
    listSkills(orgId),
    listProfileJobApplications(profileId, [postingId]),
    getSkillEmployeeByProfile(orgId, profileId)
  ]);
  const skillById = new Map(skills.map((skill) => [skill.id, skill]));
  const roleSkills = (role?.skills ?? []).filter((roleSkill) => skillById.has(roleSkill.skillId));
  const roleSkillIds = roleSkills.map((roleSkill) => roleSkill.skillId);
  const ratings = roleSkillIds.length ? await listSkillRatings(orgId, [profileId], roleSkillIds) : [];
  const standing = roleStanding(roleSkills, ratings);
  const application = toApplication(applications[0]);
  const typed = withPhase(posting, jobPostingToday());

  return {
    ...typed,
    roleDescription: role?.description ?? '',
    isCurrentRole: employee?.jobRoleId === posting.jobRoleId,
    readiness: standing.readiness,
    requiredCount: standing.requiredCount,
    metCount: standing.metCount,
    skills: standing.skills.map(({ skillId, ...entry }) => ({ ...entry, skill: publicSkill(skillById.get(skillId)!) })),
    application,
    canApply: canApplyToJobPosting(typed.phase, application?.status ?? null),
    canWithdraw: application ? canWithdrawJobApplication(application.status) : false
  };
}

/**
 * Applies to an open posting, or reapplies after withdrawing. Throws 404 for drafts and unknown postings, 409 when
 * the posting is closed or past its closing date, or when the caller already has a live or decided application.
 */
export async function applyToPosting(orgId: string, profileId: string, postingId: string, data: TJobApplicationCreate) {
  const posting = await requirePublishedPosting(orgId, postingId);
  if (jobPostingPhase(posting, jobPostingToday()) !== 'OPEN') {
    throw new AppError('This job posting is no longer open', ErrorCodes.JOB_POSTING_NOT_OPEN, 409);
  }

  const application = await submitJobApplication(postingId, profileId, data.note);
  if (!application) {
    throw new AppError('You have already applied to this job posting', ErrorCodes.JOB_APPLICATION_EXISTS, 409);
  }

  return toApplication(application)!;
}

/** Withdraws the caller's undecided application. Throws 404 when there is none to withdraw. */
export async function withdrawFromPosting(orgId: string, profileId: string, postingId: string) {
  await requirePublishedPosting(orgId, postingId);

  const application = await withdrawJobApplication(postingId, profileId);
  if (!application) {
    throw new AppError('Job application not found', ErrorCodes.JOB_APPLICATION_NOT_FOUND, 404);
  }

  return toApplication(application)!;
}
