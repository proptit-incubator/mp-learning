import {
  assignEmployeesToJobRole,
  deleteJobRole,
  getJobRole,
  getSkillEmployeeByProfile,
  insertJobRole,
  isJobRoleNameTaken,
  listJobRoleEmployees,
  listJobRoles,
  setEmployeeJobRole,
  updateJobRole
} from '@cio/db/queries/skills';
import type {
  TJobRoleCreate,
  TJobRoleEmployeesUpdate,
  TJobRoleSkillInput,
  TJobRoleUpdate,
  TMyJobRoleUpdate
} from '@cio/utils/validation/skills';

import { AppError, ErrorCodes } from '@api/utils/errors';
import { requireActiveSkills } from './library';

function notFound(): never {
  throw new AppError('Job role not found', ErrorCodes.JOB_ROLE_NOT_FOUND, 404);
}

function nameTaken(): never {
  throw new AppError('A job role with this name already exists', ErrorCodes.JOB_ROLE_NAME_TAKEN, 409, 'name');
}

async function validateRoleSkills(orgId: string, skills: TJobRoleSkillInput[]) {
  const unique = new Map(skills.map((skill) => [skill.skillId, skill]));
  await requireActiveSkills(orgId, [...unique.keys()], 'skills');

  return [...unique.values()];
}

export async function listOrganizationJobRoles(orgId: string) {
  return listJobRoles(orgId);
}

export async function getOrganizationJobRole(orgId: string, jobRoleId: string) {
  const role = await getJobRole(orgId, jobRoleId);
  if (!role) notFound();

  const employees = await listJobRoleEmployees(orgId, jobRoleId);

  return { ...role, employees };
}

export async function createOrganizationJobRole(orgId: string, data: TJobRoleCreate) {
  if (await isJobRoleNameTaken(orgId, data.name)) nameTaken();

  const skills = await validateRoleSkills(orgId, data.skills);

  const { skills: _skills, ...values } = data;

  return insertJobRole(orgId, values, skills);
}

export async function updateOrganizationJobRole(orgId: string, jobRoleId: string, data: TJobRoleUpdate) {
  if (data.name && (await isJobRoleNameTaken(orgId, data.name, jobRoleId))) nameTaken();

  const skills = data.skills ? await validateRoleSkills(orgId, data.skills) : undefined;
  const { skills: _skills, ...values } = data;
  const role = await updateJobRole(orgId, jobRoleId, values, skills);
  if (!role) notFound();

  return role;
}

export async function deleteOrganizationJobRole(orgId: string, jobRoleId: string) {
  if (!(await deleteJobRole(orgId, jobRoleId))) notFound();

  return { id: jobRoleId };
}

export async function setJobRoleEmployees(orgId: string, jobRoleId: string, data: TJobRoleEmployeesUpdate) {
  if (!(await getJobRole(orgId, jobRoleId))) notFound();

  return assignEmployeesToJobRole(orgId, jobRoleId, data.add, data.remove);
}

/**
 * Sets the job role a person works toward, or clears it with a null `jobRoleId`. Ratings and calls are left alone.
 * Throws 404 for a person without an employee record or for an unknown role.
 */
export async function setMyJobRole(orgId: string, profileId: string, data: TMyJobRoleUpdate) {
  const employee = await getSkillEmployeeByProfile(orgId, profileId);
  if (!employee) throw new AppError('Skill profile not found', ErrorCodes.SKILL_PROFILE_NOT_FOUND, 404);
  if (data.jobRoleId && !(await getJobRole(orgId, data.jobRoleId))) notFound();

  await setEmployeeJobRole(orgId, employee.employeeId, data.jobRoleId);

  return { jobRoleId: data.jobRoleId };
}
