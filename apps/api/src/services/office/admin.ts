import { requestOfficeEventProcessing } from '@cio/core/services/office/events';
import {
  countOfficeEventsByStatus,
  getOfficeEconomySummary,
  listFailedOfficeEvents,
  listOfficeLedgerMismatches,
  requeueFailedOfficeEvents
} from '@cio/db/queries/office';
import { officeBusinessDay } from '@cio/utils/functions/office-rewards';

const REPORT_DAYS = 30;
const FAILED_EVENT_LIMIT = 20;
const DAY_MS = 86_400_000;

/**
 * What an administrator needs to run the game economy: the last 30 days in totals, the reward queue, the events that
 * failed for good, and anyone whose balance no longer matches their ledger.
 */
export async function getOfficeAdminReport(organizationId: string) {
  const sinceDay = officeBusinessDay(new Date(Date.now() - REPORT_DAYS * DAY_MS));
  const [economy, events, failedEvents, mismatches] = await Promise.all([
    getOfficeEconomySummary(organizationId, sinceDay),
    countOfficeEventsByStatus(organizationId),
    listFailedOfficeEvents(organizationId, FAILED_EVENT_LIMIT),
    listOfficeLedgerMismatches(organizationId)
  ]);

  return {
    days: REPORT_DAYS,
    economy,
    events: {
      pending: events.PENDING ?? 0,
      processed: events.PROCESSED ?? 0,
      skipped: events.SKIPPED ?? 0,
      failed: events.FAILED ?? 0
    },
    failedEvents,
    mismatches
  };
}

/** Puts every failed reward event of the organization back in the queue and asks the worker to settle them. */
export async function retryFailedOfficeEvents(organizationId: string) {
  const requeued = await requeueFailedOfficeEvents(organizationId);
  if (requeued > 0) void requestOfficeEventProcessing();

  return { requeued };
}
