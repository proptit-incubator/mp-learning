import type { TOfficeViewMode } from '@cio/utils/validation/office';

const VIEW_MODE_STORAGE_KEY = 'mp-office-view-mode';
const LANDING_SESSION_KEY = 'mp-office-landed';

export const OFFICE_3D_PATH = '/office';
export const OFFICE_2D_PATH = '/lms/office';

/** Mirrors the saved view mode in this browser so the landing page can be chosen before any request returns. */
export function rememberOfficeViewMode(viewMode: TOfficeViewMode): void {
  try {
    localStorage.setItem(VIEW_MODE_STORAGE_KEY, viewMode);
  } catch {
    return;
  }
}

function storedViewMode(): TOfficeViewMode | null {
  try {
    const stored = localStorage.getItem(VIEW_MODE_STORAGE_KEY);

    return stored === 'office' || stored === 'classic' ? stored : null;
  } catch {
    return null;
  }
}

/**
 * Whether opening the learner home should continue into the 3D office. True at most once per browser session, in
 * an organization that has MP Office on, unless the person chose the classic LMS: the 3D office is the default.
 */
export function shouldLandInOffice(isOfficeEnabled: boolean): boolean {
  if (!isOfficeEnabled || storedViewMode() === 'classic') return false;

  try {
    if (sessionStorage.getItem(LANDING_SESSION_KEY)) return false;

    sessionStorage.setItem(LANDING_SESSION_KEY, '1');

    return true;
  } catch {
    return false;
  }
}

/** Marks this session as landed, so going back to the 2D home does not bounce into the office again. */
export function markOfficeLanded(): void {
  try {
    sessionStorage.setItem(LANDING_SESSION_KEY, '1');
  } catch {
    return;
  }
}

const OFFICE_TRIP_SESSION_KEY = 'mp-office-trip';

/** Records whether the person stepped out of the 3D office to a learning page, so that page can offer the way back. */
export function setOfficeTrip(isOnTrip: boolean): void {
  try {
    if (isOnTrip) sessionStorage.setItem(OFFICE_TRIP_SESSION_KEY, '1');
    else sessionStorage.removeItem(OFFICE_TRIP_SESSION_KEY);
  } catch {
    return;
  }
}

export function isOnOfficeTrip(): boolean {
  try {
    return sessionStorage.getItem(OFFICE_TRIP_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}
