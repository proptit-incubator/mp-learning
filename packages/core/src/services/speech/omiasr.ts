import { Client, Metadata, credentials, status as GrpcStatus, type ServiceError } from '@grpc/grpc-js';

import type { OmiAsrConfig } from '../../config/omiasr';
import { decodeTextReply, encodeVoiceRequest, type OmiAsrReply } from './omiasr-codec';

export type { OmiAsrReply } from './omiasr-codec';

const SEND_VOICE_PATH = '/streaming_voice.StreamVoice/SendVoice';
export const OMIASR_SAMPLE_RATE = 8000;
export const OMIASR_BYTES_PER_SECOND = OMIASR_SAMPLE_RATE * 2;
const CHUNK_BYTES = OMIASR_BYTES_PER_SECOND / 5;
const TAIL_SILENCE_BYTES = OMIASR_BYTES_PER_SECOND * 2;
const BATCH_DEADLINE_SLACK_SECONDS = 120;
/** 200 ms of audio every 20 ms, ten times real time. OmiASR's VAD endpoints on wall-clock time, so unpaced audio merges into one utterance. */
export const BATCH_CHUNK_PACE_MS = 20;
/** The call agent's endpoint: an utterance closes after 1 s without speech. */
export const CALL_AGENT_SPEECH_TIMEOUT_SECONDS = 1;
const NON_RETRYABLE_CODES = new Set<number>([
  GrpcStatus.UNAUTHENTICATED,
  GrpcStatus.PERMISSION_DENIED,
  GrpcStatus.INVALID_ARGUMENT,
  GrpcStatus.UNIMPLEMENTED
]);

export class OmiAsrStreamError extends Error {
  constructor(
    message: string,
    /** False when a new stream would fail the same way (bad token, rejected request). */
    readonly retryable: boolean
  ) {
    super(message);
    this.name = 'OmiAsrStreamError';
  }
}

export interface OmiAsrStreamCallbacks {
  onReply: (reply: OmiAsrReply) => void;
  /** Called once when the stream ends: null after a normal close, the failure otherwise. */
  onClose: (error: OmiAsrStreamError | null) => void;
}

export interface OmiAsrStream {
  /** Queues 8 kHz S16LE mono PCM, sent in 200 ms chunks. Returns false while the transport wants a drain. */
  write(pcm: Buffer): boolean;
  /** Resolves once the transport has room for more audio. */
  drained(): Promise<void>;
  /** Sends what is left plus trailing silence so the last utterance closes, then half-closes the stream. */
  end(): void;
  cancel(): void;
}

export interface OmiAsrStreamOptions {
  /** Silence in seconds that closes an utterance; defaults to the call agent's 1 s. */
  speechTimeoutSeconds?: number;
  /** Epoch milliseconds after which the call is aborted. */
  deadline?: number;
}

/** The call agent's request settings (multi-sentence, 60 s silence and 70 s utterance caps) with the given speech endpoint. */
export function omiAsrRequestEntries(
  token: string,
  requestId: string,
  speechTimeoutSeconds: number = CALL_AGENT_SPEECH_TIMEOUT_SECONDS
): Array<[string, string]> {
  return [
    ['channels', '1'],
    ['rate', String(OMIASR_SAMPLE_RATE)],
    ['format', 'S16LE'],
    ['single-sentence', 'False'],
    ['token', token],
    ['id', requestId],
    ['silence_timeout', '60'],
    ['speech_timeout', String(speechTimeoutSeconds)],
    ['speech_max', '70']
  ];
}

function requestMetadata(entries: Array<[string, string]>): Metadata {
  const metadata = new Metadata();
  for (const [key, value] of entries) {
    metadata.set(key, value);
  }

  return metadata;
}

/**
 * Opens a bidirectional `StreamVoice.SendVoice` call to OmiASR with the same settings the call
 * agent uses. A non-zero reply status before any good reply is not retryable; one after is.
 */
export function openOmiAsrStream(
  config: OmiAsrConfig,
  requestId: string,
  callbacks: OmiAsrStreamCallbacks,
  options: OmiAsrStreamOptions = {}
): OmiAsrStream {
  const client = new Client(config.address, credentials.createInsecure());
  const entries = omiAsrRequestEntries(config.token, requestId, options.speechTimeoutSeconds);
  const metadata = requestMetadata(entries);
  const callOptions = options.deadline ? { deadline: options.deadline } : {};
  const call = client.makeBidiStreamRequest<Buffer, OmiAsrReply>(
    SEND_VOICE_PATH,
    encodeVoiceRequest,
    decodeTextReply,
    metadata,
    callOptions
  );
  let pending = Buffer.alloc(0);
  let goodReplies = 0;
  let closed = false;

  const close = (error: OmiAsrStreamError | null) => {
    if (closed) return;

    closed = true;
    client.close();
    callbacks.onClose(error);
  };

  call.on('data', (reply: OmiAsrReply) => {
    if (closed) return;

    if (reply.status !== 0) {
      const error = new OmiAsrStreamError(`OmiASR status ${reply.status}: ${reply.message}`, goodReplies > 0);
      call.cancel();
      close(error);
      return;
    }

    goodReplies++;
    callbacks.onReply(reply);
  });
  call.on('error', (error: ServiceError) => {
    close(new OmiAsrStreamError(error.details || error.message, !NON_RETRYABLE_CODES.has(error.code)));
  });
  call.on('end', () => close(null));

  const writeChunks = (flushAll: boolean): boolean => {
    let ready = true;
    while (pending.length >= CHUNK_BYTES || (flushAll && pending.length > 0)) {
      const chunk = pending.subarray(0, CHUNK_BYTES);
      pending = pending.subarray(chunk.length);
      ready = call.write(chunk);
    }

    return ready;
  };

  return {
    write(pcm) {
      if (closed) return true;

      pending = Buffer.concat([pending, pcm]);

      return writeChunks(false);
    },
    drained() {
      if (closed || !call.writableNeedDrain) return Promise.resolve();

      return new Promise((resolve) => call.once('drain', () => resolve()));
    },
    end() {
      if (closed) return;

      pending = Buffer.concat([pending, Buffer.alloc(TAIL_SILENCE_BYTES)]);
      writeChunks(true);
      call.end();
    },
    cancel() {
      if (closed) return;

      closed = true;
      call.cancel();
      client.close();
    }
  };
}

function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * Writes a whole recording in 200 ms chunks, waiting `paceMs` between chunks and for the transport
 * to drain when it asks, then ends the stream.
 */
export async function sendOmiAsrRecording(
  stream: OmiAsrStream,
  pcm: Buffer,
  paceMs: number = BATCH_CHUNK_PACE_MS
): Promise<void> {
  for (let offset = 0; offset < pcm.length; offset += CHUNK_BYTES) {
    if (offset > 0 && paceMs > 0) {
      await pause(paceMs);
    }

    if (!stream.write(pcm.subarray(offset, offset + CHUNK_BYTES))) {
      await stream.drained();
    }
  }
  stream.end();
}

/**
 * Streams a whole 8 kHz S16LE mono recording to OmiASR at ten times real time and resolves with
 * every reply. Rejects on a failed stream or when it outlives the audio by two minutes.
 */
export function recognizeOmiAsrPcm(
  config: OmiAsrConfig,
  pcm: Buffer,
  requestId: string,
  options: Pick<OmiAsrStreamOptions, 'speechTimeoutSeconds'> = {}
): Promise<OmiAsrReply[]> {
  const audioSeconds = pcm.length / OMIASR_BYTES_PER_SECOND;
  const deadline = Date.now() + (audioSeconds + BATCH_DEADLINE_SLACK_SECONDS) * 1000;

  return new Promise((resolve, reject) => {
    const replies: OmiAsrReply[] = [];
    const stream = openOmiAsrStream(
      config,
      requestId,
      {
        onReply: (reply) => replies.push(reply),
        onClose: (error) => (error ? reject(error) : resolve(replies))
      },
      { deadline, speechTimeoutSeconds: options.speechTimeoutSeconds }
    );

    sendOmiAsrRecording(stream, pcm).catch((error: unknown) => {
      stream.cancel();
      reject(error);
    });
  });
}
