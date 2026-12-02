import { ensureOfficeCatalog } from '@cio/core/services/office/catalog';
import { requestOfficeEventProcessing } from '@cio/core/services/office/events';
import { db } from '@cio/db/drizzle';
import { getOrgOfficeSettings, setOrgOfficeSettings } from '@cio/db/queries/office';
import type { TOfficeSettings } from '@cio/utils/validation/office';

import { AppError, ErrorCodes } from '@api/utils/errors';

import { closeOfficeLiveRoom } from './live-hub';

export interface OfficeSettingsView {
  enabled: boolean;
  enabledAt: string | null;
}

export async function getOfficeSettings(organizationId: string): Promise<OfficeSettingsView> {
  const stored = await getOrgOfficeSettings(organizationId);

  return { enabled: stored?.enabled === true, enabledAt: stored?.enabledAt ?? null };
}

/**
 * Switches MP Office on or off for an organization. Switching it on stamps a new start instant, so nothing learned
 * before it is rewarded, and makes sure the built-in catalogue exists. Switching it off keeps every balance,
 * inventory and layout.
 */
export async function updateOfficeSettings(
  organizationId: string,
  input: TOfficeSettings
): Promise<OfficeSettingsView> {
  const updated = await db.transaction(async (transaction) => {
    const current = await getOrgOfficeSettings(organizationId, transaction);
    const wasEnabled = current?.enabled === true;
    if (wasEnabled === input.enabled) return current;

    if (!input.enabled) {
      return setOrgOfficeSettings(organizationId, { ...current, enabled: false }, transaction);
    }

    await ensureOfficeCatalog(organizationId, transaction);

    return setOrgOfficeSettings(organizationId, { enabled: true, enabledAt: new Date().toISOString() }, transaction);
  });

  if (input.enabled) void requestOfficeEventProcessing();
  else closeOfficeLiveRoom(organizationId);

  return { enabled: updated?.enabled === true, enabledAt: updated?.enabledAt ?? null };
}

export async function assertOfficeEnabled(organizationId: string): Promise<void> {
  const settings = await getOfficeSettings(organizationId);
  if (settings.enabled) return;

  throw new AppError('MP Office is not enabled for this organization', ErrorCodes.OFFICE_DISABLED, 403);
}
