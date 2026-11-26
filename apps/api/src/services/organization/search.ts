import { searchLmsCourses, searchOrgAudience, searchOrgCourses, searchOrgTagsAndGroups } from '@cio/db/queries';
import { searchLearnerQuickReferences } from '@cio/db/queries/course/quick-reference';

export async function searchOrganization(orgId: string, search: string, limit: number, includeAudience: boolean) {
  const audiencePromise = includeAudience ? searchOrgAudience(orgId, search, limit) : Promise.resolve([]);
  const [courses, tags, audience] = await Promise.all([
    searchOrgCourses(orgId, search, limit),
    searchOrgTagsAndGroups(orgId, search, limit),
    audiencePromise
  ]);

  return {
    courses,
    tags,
    audience
  };
}

export async function searchLmsOrganization(orgId: string, profileId: string, search: string, limit: number) {
  const [courses, quickReferences] = await Promise.all([
    searchLmsCourses(orgId, profileId, search, limit),
    searchLearnerQuickReferences(orgId, profileId, search, limit)
  ]);

  return {
    courses,
    quickReferences
  };
}
