import { randomUUID } from 'node:crypto';

import type { JobsOptions } from 'bullmq';

import { JOB_NAMES, QUEUE_NAMES } from '../queues/names';
import { QUEUE_DEFAULTS } from '../queues/defaults';
import { getQueue } from '../queues/factories';
import type { TAgentCourseGenerationPayload } from '../payloads/agent-course-generation';

/**
 * Returns a job id that is unique per enqueue, so BullMQ never dedups a resume or retry
 * against a completed job of the same run that is still retained.
 */
export function toAgentCourseGenerationJobId(runId: string, attempt: number): string {
  return `agent-course-generation-${runId}-${attempt}-${randomUUID()}`;
}

export async function enqueueAgentCourseGenerationRun(
  payload: TAgentCourseGenerationPayload,
  options: { attempt: number } & JobsOptions
): Promise<string | undefined> {
  const { attempt, ...jobOptions } = options;

  const job = await getQueue(QUEUE_NAMES.agentCourseGeneration).add(JOB_NAMES.agentCourseGeneration.run, payload, {
    ...QUEUE_DEFAULTS[QUEUE_NAMES.agentCourseGeneration],
    jobId: toAgentCourseGenerationJobId(payload.runId, attempt),
    ...jobOptions
  });

  return job.id;
}
