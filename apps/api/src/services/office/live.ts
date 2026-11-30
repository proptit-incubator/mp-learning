import { getOfficeMemberName, getOfficeProfile } from '@cio/db/queries/office';

import { AppError, ErrorCodes } from '@api/utils/errors';

import type { OfficeLiveIdentity } from './live-hub';
import { assertOfficeEnabled } from './settings';
import { toOfficeProfileView } from './utils';

/**
 * Who a person is in their organization's live office: the name, level and rank the others will see. Refuses anyone
 * who is not an active member of an organization that has MP Office on.
 */
export async function resolveOfficeLiveIdentity(
  organizationId: string,
  profileId: string
): Promise<OfficeLiveIdentity> {
  await assertOfficeEnabled(organizationId);

  const [name, profile] = await Promise.all([
    getOfficeMemberName(organizationId, profileId),
    getOfficeProfile(organizationId, profileId)
  ]);
  if (name === null) throw new AppError('Not a member of this organization', ErrorCodes.UNAUTHORIZED, 403);

  const view = toOfficeProfileView(profile);

  return { id: profileId, name, level: view.level, rankKey: view.rankKey };
}
