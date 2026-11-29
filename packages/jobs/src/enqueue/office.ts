import { JOB_NAMES, QUEUE_NAMES } from '../queues/names';
import { QUEUE_DEFAULTS } from '../queues/defaults';
import { getQueue } from '../queues/factories';

/** Asks the office worker to settle pending learning events now instead of waiting for its next scheduled sweep. */
export async function enqueueOfficeEventProcessing(): Promise<string> {
  const job = await getQueue(QUEUE_NAMES.office).add(
    JOB_NAMES.office.processEvents,
    {},
    QUEUE_DEFAULTS[QUEUE_NAMES.office]
  );

  return job.id ?? '';
}
