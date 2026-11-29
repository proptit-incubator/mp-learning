import './../bootstrap';

import { Queue, Worker } from 'bullmq';

import { processPendingOfficeEvents } from '@cio/core/services/office/rewards';
import { JOB_NAMES, QUEUE_NAMES, createRedisConnection } from '@cio/jobs';

import { errorMessage } from '../utils/cancel';
import { log } from '../utils/logger';

const OFFICE_EVENT_BATCH_SIZE = 200;
const OFFICE_EVENT_SWEEP_INTERVAL_MS = 60_000;
const connection = createRedisConnection();

const worker = new Worker(
  QUEUE_NAMES.office,
  async (job) => {
    if (job.name !== JOB_NAMES.office.processEvents) {
      throw new Error(`Unknown office job: ${job.name}`);
    }

    const summary = await processPendingOfficeEvents(OFFICE_EVENT_BATCH_SIZE);
    if (summary.processed || summary.skipped || summary.failed) {
      log.info('office-events-settled', { bullmqJobId: job.id, ...summary });
    }

    return summary;
  },
  { connection, concurrency: 1 }
);

const schedulerConnection = createRedisConnection();
const officeQueue = new Queue(QUEUE_NAMES.office, { connection: schedulerConnection });

async function registerSchedulers(): Promise<void> {
  try {
    await officeQueue.upsertJobScheduler(
      'office-event-sweep-scheduler',
      { every: OFFICE_EVENT_SWEEP_INTERVAL_MS },
      { name: JOB_NAMES.office.processEvents, data: {} }
    );
    log.info('office-event-sweep-scheduler-registered', { everyMs: OFFICE_EVENT_SWEEP_INTERVAL_MS });
  } catch (error) {
    log.error('office-event-sweep-scheduler-register-failed', { error: errorMessage(error) });
  }
}

void registerSchedulers();

worker.on('failed', (job, error) => {
  log.error('office-job-failed', { jobName: job?.name, bullmqJobId: job?.id, error: errorMessage(error) });
});
worker.on('ready', () => log.info('office-worker-ready'));
worker.on('error', (error) => log.error('office-worker-error', { error: errorMessage(error) }));

const shutdown = async (signal: string) => {
  log.info('office-worker-shutdown', { signal });
  await worker.close();
  await officeQueue.close();
  await schedulerConnection.quit();
  await connection.quit();
  process.exit(0);
};

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
