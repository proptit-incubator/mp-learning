import type { TPublicApiEmployeeResponse, TPublicApiEmployeesQuery } from '@cio/utils/validation/public-api';
import type {
  TOnboardingPathCreate,
  TOnboardingPathMembersUpdate,
  TOnboardingPathStructure,
  TOnboardingPathUpdate
} from '@cio/utils/validation/onboarding-path';
import type { TOfficeSettings } from '@cio/utils/validation/office';

import {
  createOnboardingPath,
  deleteOrganizationOnboardingPath,
  getOnboardingPathDetail,
  listOrganizationOnboardingPaths,
  saveOnboardingPathStructure,
  updateOrganizationOnboardingPath
} from '@api/services/onboarding-path/paths';
import { listOnboardingPathMemberProgress, updateOnboardingPathMembers } from '@api/services/onboarding-path/members';
import { getEmployees } from '@api/services/organization/employees';
import { getOfficeAdminReport, retryFailedOfficeEvents } from '@api/services/office/admin';
import { getOfficeSettings, updateOfficeSettings } from '@api/services/office/settings';
import { assertAutomationActor, assertOrgAdmin, toPublicApiPagination } from '../shared';

/**
 * Learning paths act as the key creator, with the same rights they have in the dashboard: L&D and admins build
 * paths, whoever assigns training changes members, and managers see their own reporting line.
 */
export async function listPublicApiLearningPathsService(orgId: string, actorId: string | null) {
  assertAutomationActor(actorId);
  return listOrganizationOnboardingPaths(orgId, actorId);
}

export async function getPublicApiLearningPathService(orgId: string, actorId: string | null, pathId: string) {
  assertAutomationActor(actorId);
  const { permissions: _permissions, ...path } = await getOnboardingPathDetail(orgId, actorId, pathId);

  return path;
}

export async function createPublicApiLearningPathService(
  orgId: string,
  actorId: string | null,
  payload: TOnboardingPathCreate
) {
  assertAutomationActor(actorId);
  return createOnboardingPath(orgId, actorId, payload);
}

export async function updatePublicApiLearningPathService(
  orgId: string,
  actorId: string | null,
  pathId: string,
  payload: TOnboardingPathUpdate
) {
  assertAutomationActor(actorId);
  return updateOrganizationOnboardingPath(orgId, actorId, pathId, payload);
}

export async function deletePublicApiLearningPathService(orgId: string, actorId: string | null, pathId: string) {
  assertAutomationActor(actorId);
  return deleteOrganizationOnboardingPath(orgId, actorId, pathId);
}

export async function savePublicApiLearningPathStructureService(
  orgId: string,
  actorId: string | null,
  pathId: string,
  payload: TOnboardingPathStructure
) {
  assertAutomationActor(actorId);
  const { permissions: _permissions, ...path } = await saveOnboardingPathStructure(orgId, actorId, pathId, payload);

  return path;
}

export async function listPublicApiLearningPathMembersService(orgId: string, actorId: string | null, pathId: string) {
  assertAutomationActor(actorId);
  return listOnboardingPathMemberProgress(orgId, actorId, pathId);
}

export async function updatePublicApiLearningPathMembersService(
  orgId: string,
  actorId: string | null,
  pathId: string,
  payload: TOnboardingPathMembersUpdate
) {
  assertAutomationActor(actorId);
  return updateOnboardingPathMembers(orgId, actorId, pathId, payload);
}

export async function listPublicApiEmployeesService(
  orgId: string,
  actorId: string | null,
  query: TPublicApiEmployeesQuery
) {
  assertAutomationActor(actorId);
  const roster = await getEmployees(orgId, actorId, query);
  const items: TPublicApiEmployeeResponse[] = roster.rows.map((row) => ({
    id: row.id,
    fullname: row.fullname,
    employeeCode: row.employeeCode ?? null,
    email: row.email ?? null,
    jobTitle: row.jobTitle ?? null,
    department: row.department,
    status: row.status
  }));

  return { items, pagination: toPublicApiPagination(roster.page, roster.limit, roster.total) };
}

export async function getPublicApiOfficeSettingsService(orgId: string, actorId: string | null) {
  assertAutomationActor(actorId);
  await assertOrgAdmin(orgId, actorId);
  return getOfficeSettings(orgId);
}

export async function updatePublicApiOfficeSettingsService(
  orgId: string,
  actorId: string | null,
  payload: TOfficeSettings
) {
  assertAutomationActor(actorId);
  await assertOrgAdmin(orgId, actorId);
  return updateOfficeSettings(orgId, payload);
}

export async function getPublicApiOfficeReportService(orgId: string, actorId: string | null) {
  assertAutomationActor(actorId);
  await assertOrgAdmin(orgId, actorId);
  return getOfficeAdminReport(orgId);
}

export async function retryPublicApiOfficeEventsService(orgId: string, actorId: string | null) {
  assertAutomationActor(actorId);
  await assertOrgAdmin(orgId, actorId);
  return retryFailedOfficeEvents(orgId);
}
