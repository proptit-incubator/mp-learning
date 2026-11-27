import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  OmiAsrStreamError,
  type OmiAsrReply,
  type OmiAsrStream,
  type OmiAsrStreamCallbacks
} from '@cio/core/services/speech/omiasr';

import { OmiAsrSpeechStream } from './omiasr-stream';

const CONFIG = { address: 'asr.internal:9000', token: 'test-token' };

function reply(transcript: string, final: boolean): OmiAsrReply {
  return { status: 0, message: '', transcript, final, segmentStart: 0, segmentLength: 0 };
}

function fakeGrpc() {
  const stream: OmiAsrStream & { written: Buffer[] } = {
    written: [],
    write: vi.fn((pcm: Buffer) => {
      stream.written.push(pcm);
      return true;
    }),
    drained: vi.fn(async () => undefined),
    end: vi.fn(),
    cancel: vi.fn()
  };
  let callbacks: OmiAsrStreamCallbacks | null = null;
  const open = vi.fn((_config, _requestId: string, streamCallbacks: OmiAsrStreamCallbacks) => {
    callbacks = streamCallbacks;
    return stream;
  });

  return { stream, open, server: () => callbacks! };
}

function callbacks() {
  return { onPartial: vi.fn(), onUtterance: vi.fn(), onError: vi.fn(), onDisconnect: vi.fn() };
}

describe('OmiAsrSpeechStream', () => {
  let grpc: ReturnType<typeof fakeGrpc>;
  let events: ReturnType<typeof callbacks>;
  let stt: OmiAsrSpeechStream;

  beforeEach(() => {
    grpc = fakeGrpc();
    events = callbacks();
    stt = new OmiAsrSpeechStream(CONFIG, events, grpc.open);
    stt.start();
  });

  it("opens one OmiASR stream with a practice request id and the call agent's 1 s speech endpoint", () => {
    expect(grpc.open).toHaveBeenCalledWith(CONFIG, expect.stringMatching(/^lms_practice_/), expect.any(Object), {
      speechTimeoutSeconds: 1
    });
  });

  it('sends the 16 kHz microphone audio downsampled to 8 kHz', () => {
    stt.sendAudio(Buffer.alloc(3200));
    stt.sendAudio(Buffer.alloc(640));

    expect(grpc.stream.written.map((pcm) => pcm.length)).toEqual([1600, 320]);
  });

  it('shows non-final hypotheses as the live caption and finals as utterances', () => {
    grpc.server().onReply(reply('dạ em', false));
    grpc.server().onReply(reply('dạ em', false));
    grpc.server().onReply(reply('dạ em chào chị', false));
    grpc.server().onReply(reply('Dạ em chào chị ạ', true));
    grpc.server().onReply(reply('  ', true));

    expect(events.onPartial.mock.calls).toEqual([['dạ em'], ['dạ em chào chị'], ['']]);
    expect(events.onUtterance.mock.calls).toEqual([['Dạ em chào chị ạ']]);
  });

  it('reports a refused stream as a non-retryable error', () => {
    grpc.server().onClose(new OmiAsrStreamError('OmiASR status 401: invalid token', false));

    expect(events.onError).toHaveBeenCalledWith('OmiASR status 401: invalid token');
    expect(events.onDisconnect).not.toHaveBeenCalled();
  });

  it('reports a dropped stream as a disconnect so the next audio reopens it', () => {
    grpc.server().onClose(new OmiAsrStreamError('connection reset', true));

    expect(events.onDisconnect).toHaveBeenCalledWith('connection reset');
    expect(events.onError).not.toHaveBeenCalled();
  });

  it('treats the server ending the stream on its own as a disconnect', () => {
    grpc.server().onClose(null);

    expect(events.onDisconnect).toHaveBeenCalledOnce();
  });

  it('on finish, ends the stream, delivers the last final and a still-open hypothesis, and stays quiet', () => {
    grpc.server().onReply(reply('chị cần hỗ trợ gì', false));
    stt.finish();
    stt.sendAudio(Buffer.alloc(3200));
    grpc.server().onReply(reply('Chị cần hỗ trợ gì ạ', true));
    grpc.server().onReply(reply('em xin', false));
    grpc.server().onClose(null);

    expect(grpc.stream.end).toHaveBeenCalledOnce();
    expect(grpc.stream.write).not.toHaveBeenCalled();
    expect(events.onUtterance.mock.calls).toEqual([['Chị cần hỗ trợ gì ạ'], ['em xin']]);
    expect(events.onDisconnect).not.toHaveBeenCalled();
  });

  it('cancels the stream on close and ignores anything that arrives after', () => {
    stt.close();
    grpc.server().onReply(reply('muộn', true));
    grpc.server().onClose(new OmiAsrStreamError('cancelled', false));

    expect(grpc.stream.cancel).toHaveBeenCalledOnce();
    expect(events.onUtterance).not.toHaveBeenCalled();
    expect(events.onError).not.toHaveBeenCalled();
  });
});
