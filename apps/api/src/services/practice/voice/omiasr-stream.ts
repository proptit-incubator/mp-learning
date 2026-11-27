import { randomUUID } from 'node:crypto';

import type { OmiAsrConfig } from '@cio/core/config/omiasr';
import {
  CALL_AGENT_SPEECH_TIMEOUT_SECONDS,
  openOmiAsrStream,
  type OmiAsrReply,
  type OmiAsrStream,
  type OmiAsrStreamError
} from '@cio/core/services/speech/omiasr';
import { Pcm16kTo8kDownsampler } from '@cio/core/services/speech/pcm-downsample';

import type { SpeechToTextCallbacks, SpeechToTextStream } from './speech-to-text';

/**
 * One OmiASR stream for a practice call, with the call agent's settings. Takes the browser's 16 kHz
 * S16LE mono audio, sends it at 8 kHz, and reports non-final hypotheses as the live caption and
 * final ones as utterances.
 */
export class OmiAsrSpeechStream implements SpeechToTextStream {
  private stream: OmiAsrStream | null = null;
  private readonly downsampler = new Pcm16kTo8kDownsampler();
  private lastPartial = '';
  private openPartial = '';
  private finishing = false;
  private stopped = false;

  constructor(
    private readonly config: OmiAsrConfig,
    private readonly callbacks: SpeechToTextCallbacks,
    private readonly open: typeof openOmiAsrStream = openOmiAsrStream
  ) {}

  start() {
    this.stream = this.open(
      this.config,
      `lms_practice_${randomUUID()}`,
      { onReply: (reply) => this.handleReply(reply), onClose: (error) => this.handleClose(error) },
      { speechTimeoutSeconds: CALL_AGENT_SPEECH_TIMEOUT_SECONDS }
    );
  }

  sendAudio(chunk: Buffer) {
    if (this.stopped || this.finishing || !this.stream) return;

    this.stream.write(this.downsampler.push(chunk));
  }

  /** Sends trailing silence so OmiASR closes the last utterance, reports it, then lets the stream end. */
  finish() {
    if (this.stopped || this.finishing) return;

    this.finishing = true;
    this.stream?.end();
  }

  close() {
    this.stopped = true;
    this.stream?.cancel();
    this.stream = null;
  }

  private handleReply(reply: OmiAsrReply) {
    if (this.stopped) return;

    const text = reply.transcript.trim();
    if (!reply.final) {
      this.openPartial = text;
      this.reportPartial(text);
      return;
    }

    this.openPartial = '';
    if (text) this.callbacks.onUtterance(text);
    this.reportPartial('');
  }

  private handleClose(error: OmiAsrStreamError | null) {
    this.stream = null;
    if (this.stopped) return;

    this.stopped = true;

    if (error && !error.retryable) {
      this.callbacks.onError(error.message);
      return;
    }

    if (this.finishing) {
      if (!error && this.openPartial) this.callbacks.onUtterance(this.openPartial);
      return;
    }

    this.callbacks.onDisconnect(error?.message ?? 'OmiASR closed the stream');
  }

  private reportPartial(text: string) {
    if (text === this.lastPartial) return;

    this.lastPartial = text;
    this.callbacks.onPartial(text);
  }
}
