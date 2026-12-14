import {
  deleteJobPosting,
  getJobPosting,
  insertJobPosting,
  listJobPostings,
  listPostingApplications,
  updateJobApplicationStatus,
  updateJobPosting
} from '@cio/db/queries/job-postings';
import { getJobRole, listSkillRatings, listSkills } from '@cio/db/queries/skills';
import { jobPostingToday } from '@cio/utils/functions/job-posting';
import type {
  TJobApplicationStatus,
  TJobApplicationStatusUpdate,
  TJobPostingCreate,
  TJobPostingQuery,
  TJobPostingUpdate
} from '@cio/utils/validation/job-postings';

import { AppError, ErrorCodes } from '@api/utils/errors';
import { withPhase } from './shape';
import { roleStanding } from './standing';

export function postingNotFound(): never {
  throw new AppError('Job posting not found', ErrorCodes.JOB_POSTING_NOT_FOUND, 404);
}

async function requireJobRole(orgId: string, jobRoleId: string) {
  const role = await getJobRole(orgId, jobRoleId);
  if (!role) throw new AppError('Job role not found', ErrorCodes.JOB_ROLE_NOT_FOUND, 404, 'jobRoleId');

  return role;
}

function publishedAtFor(status: string | undefined, publishedAt: string | null): string | null {
  if (status === 'OPEN' && !publishedAt) return new Date().toISOString();

  return publishedAt;
}

/** Every posting of the organization with its phase and application counts. */
export async function listManagedJobPostings(orgId: string, query: TJobPostingQuery) {
  const postings = await listJobPostings(orgId, query.status);
  const today = jobPostingToday();

  return postings.map((posting) => withPhase(posting, today));
}

export async function createJobPosting(orgId: string, actorId: string, data: TJobPostingCreate) {
  await requireJobRole(orgId, data.jobRoleId);

  const publishedAt = publishedAtFor(data.status, null);

  return insertJobPosting(orgId, actorId, { ...data, publishedAt });
}

/** Updates a posting; opening it for the first time stamps when it was published. Throws 404 for an unknown posting. */
export async function editJobPosting(orgId: string, postingId: string, data: TJobPostingUpdate) {
  const existing = await getJobPosting(orgId, postingId);
  if (!existing) postingNotFound();
  if (data.jobRoleId && data.jobRoleId !== existing.jobRoleId) await requireJobRole(orgId, data.jobRoleId);

  const publishedAt = publishedAtFor(data.status, existing.publishedAt);
  const posting = await updateJobPosting(orgId, postingId, { ...data, publishedAt });
  if (!posting) postingNotFound();

  return posting;
}

export async function removeJobPosting(orgId: string, postingId: string) {
  if (!(await deleteJobPosting(orgId, postingId))) postingNotFound();

  return { id: postingId };
}

/**
 * A posting with the skills its job role asks for and every application, each applicant's readiness for the role
 * computed from their current ratings. Throws 404 for an unknown posting.
 */
export async function getPostingApplications(orgId: string, postingId: string) {
  const posting = await getJobPosting(orgId, postingId);
  if (!posting) postingNotFound();

  const [role, skills, applications] = await Promise.all([
    getJobRole(orgId, posting.jobRoleId),
    listSkills(orgId),
    listPostingApplications(orgId, postingId)
  ]);
  const skillById = new Map(skills.map((skill) => [skill.id, skill]));
  const roleSkills = (role?.skills ?? []).filter((roleSkill) => skillById.has(roleSkill.skillId));
  const applicantIds = applications.map((application) => application.profileId);
  const roleSkillIds = roleSkills.map((roleSkill) => roleSkill.skillId);
  const ratings = roleSkillIds.length ? await listSkillRatings(orgId, applicantIds, roleSkillIds) : [];
  const today = jobPostingToday();

  return {
    posting: withPhase(posting, today),
    skills: roleSkills.map((roleSkill) => {
      const skill = skillById.get(roleSkill.skillId)!;

      return { ...roleSkill, name: skill.name, icon: skill.icon };
    }),
    applications: applications.map((application) => {
      const applicantRatings = ratings.filter((rating) => rating.profileId === application.profileId);
      const standing = roleStanding(roleSkills, applicantRatings);

      return {
        ...application,
        status: application.status as TJobApplicationStatus,
        readiness: standing.readiness,
        requiredCount: standing.requiredCount,
        metCount: standing.metCount,
        skills: standing.skills.map(({ skillId, level, met }) => ({ skillId, level, met }))
      };
    })
  };
}

/** Records a reviewer's decision. Throws 404 for an unknown posting or a missing or withdrawn application. */
export async function reviewJobApplication(
  orgId: string,
  actorId: string,
  postingId: string,
  applicationId: string,
  data: TJobApplicationStatusUpdate
) {
  if (!(await getJobPosting(orgId, postingId))) postingNotFound();

  const application = await updateJobApplicationStatus(postingId, applicationId, data.status, actorId);
  if (!application) {
    throw new AppError('Job application not found', ErrorCodes.JOB_APPLICATION_NOT_FOUND, 404);
  }

  return application;
}
