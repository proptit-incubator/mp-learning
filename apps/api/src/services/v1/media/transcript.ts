import {
  PUBLIC_API_TRANSCRIPT_DEFAULT_LANGUAGE,
  type TPublicApiVideoTranscript
} from '@cio/utils/validation/public-api';
import {
  SCRIPT_TRANSCRIPT_MODEL,
  SCRIPT_TRANSCRIPT_PROVIDER,
  isScriptAwaitingAlignment,
  parseWebVtt
} from '@cio/utils/functions';

import { getMediaTranscriptByAsset, upsertMediaTranscript } from '@cio/db/queries';
import { startTranscriptionOnlyMediaJob } from '@cio/core/services/jobs/media-jobs';
import { AppError, ErrorCodes } from '@api/utils/errors';
import type { TMediaTranscript } from '@db/types';

export interface SuppliedTranscript {
  language: string;
  model: (typeof SCRIPT_TRANSCRIPT_MODEL)[keyof typeof SCRIPT_TRANSCRIPT_MODEL];
  text: string;
  segments: TMediaTranscript['segments'];
}

/**
 * Turns a caller-supplied script or VTT into transcript content. A script comes back
 * unaligned (no segments) for the transcribe worker to time; throws 400 for a VTT
 * without a single timed cue.
 */
export function prepareSuppliedTranscript(transcript: TPublicApiVideoTranscript): SuppliedTranscript {
  const language = transcript.language ?? PUBLIC_API_TRANSCRIPT_DEFAULT_LANGUAGE;

  if (transcript.script) {
    return { language, model: SCRIPT_TRANSCRIPT_MODEL.unaligned, text: transcript.script, segments: [] };
  }

  const segments = parseWebVtt(transcript.vtt ?? '');
  if (segments.length === 0) {
    throw new AppError('transcript.vtt has no timed cues', ErrorCodes.VALIDATION_ERROR, 400);
  }

  const text = segments.map((segment) => segment.text).join(' ');

  return { language, model: SCRIPT_TRANSCRIPT_MODEL.vtt, text, segments };
}

function isAlreadyStored(existing: TMediaTranscript, supplied: SuppliedTranscript): boolean {
  if (existing.provider !== SCRIPT_TRANSCRIPT_PROVIDER || existing.text !== supplied.text) {
    return false;
  }

  if (supplied.model === SCRIPT_TRANSCRIPT_MODEL.unaligned) {
    return existing.model !== SCRIPT_TRANSCRIPT_MODEL.vtt;
  }

  return existing.model === supplied.model && JSON.stringify(existing.segments) === JSON.stringify(supplied.segments);
}

/**
 * Stores the supplied transcript as the asset's transcript, replacing any other one; the
 * same script or VTT sent again is a no-op, so it is not re-timed. The VTT columns stay
 * empty because captions are rendered from `segments`. Returns true while the stored
 * transcript is a script still waiting to be timed.
 */
export async function saveSuppliedTranscript(
  orgId: string,
  assetId: string,
  transcript: SuppliedTranscript
): Promise<boolean> {
  const existing = await getMediaTranscriptByAsset(assetId, orgId);
  if (existing && isAlreadyStored(existing, transcript)) {
    return isScriptAwaitingAlignment(existing);
  }

  await upsertMediaTranscript({
    organizationId: orgId,
    assetId,
    mediaJobId: null,
    language: transcript.language,
    provider: SCRIPT_TRANSCRIPT_PROVIDER,
    model: transcript.model,
    text: transcript.text,
    segments: transcript.segments,
    vttStorageKey: '',
    vttBucket: '',
    durationSeconds: null,
    costCents: 0
  });

  return transcript.model === SCRIPT_TRANSCRIPT_MODEL.unaligned;
}

/**
 * Queues the transcribe worker to time a saved script against an already-processed
 * upload. Never throws: without a worker or an OpenAI key, or while another media job
 * holds the asset, the script stays unaligned until the asset is next transcribed.
 */
export async function queueScriptAlignment(orgId: string, actorId: string, assetId: string): Promise<void> {
  try {
    await startTranscriptionOnlyMediaJob({ organizationId: orgId, assetId, triggeredByProfileId: actorId });
  } catch (error) {
    console.warn('Narration script saved but not queued for alignment', { assetId, error });
  }
}
