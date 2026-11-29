import { db } from '@cio/db/drizzle';
import {
  ensureOfficeWorkspace,
  getOfficeProfile,
  listOfficeInventory,
  updateOfficeWorkspaceLayout
} from '@cio/db/queries/office';
import { officeRankForLevel } from '@cio/utils/functions/office-level';
import {
  OFFICE_LAYOUT_SCHEMA_VERSION,
  emptyOfficeLayout,
  validateOfficeLayout,
  type OfficeLayout
} from '@cio/utils/functions/office-workspace';
import type { TOfficeLayoutUpdate } from '@cio/utils/validation/office';

import { AppError, ErrorCodes } from '@api/utils/errors';

import { assertOfficeEnabled } from './settings';
import { toPlaceableItems } from './utils';

/**
 * Saves a person's desk layout after re-checking every placement on the server against what they own, the
 * template's zones and reserved slots, and their rank's slot limit. Throws 409 when the layout was saved from
 * another tab since `revision` was read.
 */
export async function saveOfficeLayout(organizationId: string, profileId: string, input: TOfficeLayoutUpdate) {
  await assertOfficeEnabled(organizationId);

  const layout: OfficeLayout = {
    schemaVersion: OFFICE_LAYOUT_SCHEMA_VERSION,
    templateKey: input.templateKey,
    placements: input.placements
  };

  return db.transaction(async (transaction) => {
    const [inventory, profile] = await Promise.all([
      listOfficeInventory(organizationId, profileId, transaction),
      getOfficeProfile(organizationId, profileId, transaction)
    ]);
    const slotLimit = officeRankForLevel(profile?.level ?? 1).decorSlots;
    const issues = validateOfficeLayout(layout, toPlaceableItems(inventory), slotLimit);
    if (issues.length) {
      throw new AppError(
        `Layout is not valid: ${issues.map((issue) => issue.code).join(', ')}`,
        ErrorCodes.OFFICE_LAYOUT_INVALID,
        422
      );
    }

    await ensureOfficeWorkspace(organizationId, profileId, emptyOfficeLayout(input.templateKey), transaction);

    const saved = await updateOfficeWorkspaceLayout(
      { organizationId, profileId, expectedRevision: input.revision },
      layout,
      transaction
    );
    if (!saved) {
      throw new AppError('Layout was changed elsewhere', ErrorCodes.OFFICE_LAYOUT_CONFLICT, 409);
    }

    return { revision: saved.revision, layout: saved.layout };
  });
}
