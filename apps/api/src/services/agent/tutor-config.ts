import {
  applyCourseAiTutorOverride,
  defaultAiTutorSettings,
  mergeAiTutorSettings,
  type AiTutorSettings
} from '@cio/ai-assistant/tutor-config';
import {
  getCourseAiTutorOverride,
  getOrgAiTutorSettings,
  updateCourseAiTutorOverride,
  updateOrgAiTutorSettings
} from '@cio/db/queries/agent';

import { AppError } from '@api/utils/errors';

/**
 * Resolved AI tutor settings for a given (org, course) pair: defaults, then org settings, then the course override.
 * The tutor is enabled only when both the workspace and the course allow it.
 */
export async function getEffectiveAiTutorSettings(orgId: string, courseId: string): Promise<AiTutorSettings> {
  const [orgSettings, courseOverride] = await Promise.all([
    getOrgAiTutorSettings(orgId),
    getCourseAiTutorOverride(courseId)
  ]);

  const orgResolved = mergeAiTutorSettings(defaultAiTutorSettings, orgSettings as Partial<AiTutorSettings> | null);

  return applyCourseAiTutorOverride(
    orgResolved,
    courseOverride as (Partial<AiTutorSettings> & { inheritFromOrg?: boolean }) | null
  );
}

export async function getResolvedOrgAiTutorSettings(orgId: string): Promise<AiTutorSettings> {
  const orgSettings = await getOrgAiTutorSettings(orgId);
  return mergeAiTutorSettings(defaultAiTutorSettings, orgSettings as Partial<AiTutorSettings> | null);
}

export async function updateOrgAiTutorSettingsService(
  orgId: string,
  patch: Partial<AiTutorSettings>
): Promise<AiTutorSettings> {
  const updated = await updateOrgAiTutorSettings(orgId, patch);

  if (!updated) {
    throw new AppError('Organization not found', 'ORGANIZATION_NOT_FOUND', 404);
  }

  return mergeAiTutorSettings(defaultAiTutorSettings, updated as Partial<AiTutorSettings>);
}

export interface CourseAiTutorSettingsView {
  org: AiTutorSettings;
  override: (Partial<AiTutorSettings> & { inheritFromOrg?: boolean }) | null;
  effective: AiTutorSettings;
}

export async function getCourseAiTutorSettingsView(
  orgId: string,
  courseId: string
): Promise<CourseAiTutorSettingsView> {
  const [org, override, effective] = await Promise.all([
    getResolvedOrgAiTutorSettings(orgId),
    getCourseAiTutorOverride(courseId),
    getEffectiveAiTutorSettings(orgId, courseId)
  ]);

  return {
    org,
    override: (override as (Partial<AiTutorSettings> & { inheritFromOrg?: boolean }) | null) ?? null,
    effective
  };
}

export async function updateCourseAiTutorOverrideService(
  courseId: string,
  patch: Partial<AiTutorSettings> & { inheritFromOrg?: boolean }
): Promise<Partial<AiTutorSettings> & { inheritFromOrg?: boolean }> {
  const updated = await updateCourseAiTutorOverride(courseId, patch);

  if (!updated) {
    throw new AppError('Course not found', 'COURSE_NOT_FOUND', 404);
  }

  return updated as Partial<AiTutorSettings> & { inheritFromOrg?: boolean };
}
