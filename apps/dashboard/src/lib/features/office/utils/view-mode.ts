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

/** Posted by a page opened on the office monitor to ask the office to turn the monitor off. */
export const OFFICE_MONITOR_CLOSE_MESSAGE = 'mp-office:monitor-close';

/** Added to the first page the monitor opens, so that page can drop the LMS frame already when rendered on the server. */
export const OFFICE_MONITOR_PARAM = 'office';
export const OFFICE_MONITOR_PARAM_VALUE = 'monitor';

/** The address of a learning page as the office monitor opens it. */
export function officeMonitorUrl(href: string): string {
  const url = new URL(href, window.location.origin);
  url.searchParams.set(OFFICE_MONITOR_PARAM, OFFICE_MONITOR_PARAM_VALUE);

  return `${url.pathname}${url.search}${url.hash}`;
}

/** Whether this page is shown on the monitor of the 3D office, inside its frame. */
export function isInOfficeMonitor(): boolean {
  try {
    return window.self !== window.top && window.top?.location.pathname === OFFICE_3D_PATH;
  } catch {
    return false;
  }
}

/** Whether a link leads to a learning page the office can show on its monitor instead of leaving the office. */
export function isOfficeLearningLink(href: string): boolean {
  try {
    const url = new URL(href, window.location.origin);
    if (url.origin !== window.location.origin) return false;

    const path = url.pathname;

    return path.startsWith('/courses/') || (path.startsWith('/lms') && !path.startsWith(OFFICE_2D_PATH));
  } catch {
    return false;
  }
}
