import { afterEach, describe, expect, it, vi } from 'vitest';

import { decodeTextReply, encodeVoiceRequest, type OmiAsrReply } from '@cio/core/services/speech/omiasr-codec';
import { omiAsrRequestEntries, sendOmiAsrRecording, type OmiAsrStream } from '@cio/core/services/speech/omiasr';

import { omiAsrRepliesToSegments } from './segments';

function varint(value: number): number[] {
  const bytes: number[] = [];
  let remaining = value;
  while (remaining >= 0x80) {
    bytes.push(remaining % 0x80 | 0x80);
    remaining = Math.floor(remaining / 0x80);
  }
  bytes.push(remaining);

  return bytes;
}

function lengthDelimited(field: number, payload: Buffer): Buffer {
  return Buffer.from([...varint((field << 3) | 2), ...varint(payload.length), ...payload]);
}

function float(field: number, value: number): Buffer {
  const bytes = Buffer.alloc(4);
  bytes.writeFloatLE(value);

  return Buffer.concat([Buffer.from([(field << 3) | 5]), bytes]);
}

function textReply(options: { transcript: string; final: boolean; start: number; length: number }): Buffer {
  const hypothesis = Buffer.concat([
    lengthDelimited(1, Buffer.from(options.transcript, 'utf8')),
    lengthDelimited(2, Buffer.from('normalised', 'utf8')),
    float(5, 0.9)
  ]);
  const result = Buffer.concat([
    lengthDelimited(1, hypothesis),
    lengthDelimited(1, lengthDelimited(1, Buffer.from('second hypothesis', 'utf8'))),
    Buffer.from([(2 << 3) | 0, options.final ? 1 : 0])
  ]);

  return Buffer.concat([
    Buffer.from([(2 << 3) | 0, 3]),
    lengthDelimited(3, Buffer.from('request-id', 'utf8')),
    lengthDelimited(4, result),
    float(5, options.start),
    float(6, options.length),
    float(7, 99),
    lengthDelimited(9, Buffer.from('https://audio', 'utf8'))
  ]);
}

function reply(transcript: string, final: boolean, segmentStart: number, segmentLength: number): OmiAsrReply {
  return { status: 0, message: '', transcript, final, segmentStart, segmentLength };
}

describe('OmiASR codec', () => {
  it('encodes audio as VoiceRequest.byte_buff', () => {
    const audio = Buffer.alloc(3200, 7);
    const encoded = encodeVoiceRequest(audio);

    expect([...encoded.subarray(0, 3)]).toEqual([0x0a, 0x80, 0x19]);
    expect(encoded.subarray(3).equals(audio)).toBe(true);
  });

  it('decodes the first hypothesis, finality and segment timing of a TextReply', () => {
    const decoded = decodeTextReply(
      textReply({ transcript: 'nhắn tin qua Zalo', final: true, start: 12.5, length: 2.25 })
    );

    expect(decoded).toEqual({
      status: 0,
      message: '',
      final: true,
      transcript: 'nhắn tin qua Zalo',
      segmentStart: 12.5,
      segmentLength: 2.25
    });
  });

  it('decodes a negative int32 status, sent as a ten-byte varint, and its message', () => {
    const buffer = Buffer.concat([
      Buffer.from([(1 << 3) | 0, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01]),
      lengthDelimited(8, Buffer.from('invalid token', 'utf8'))
    ]);

    expect(decodeTextReply(buffer)).toMatchObject({ status: -1, message: 'invalid token' });
  });

  it('rejects a truncated message', () => {
    const buffer = textReply({ transcript: 'xin chào', final: true, start: 0, length: 1 });

    expect(() => decodeTextReply(buffer.subarray(0, buffer.length - 3))).toThrow(/Truncated/);
  });
});

describe('omiAsrRepliesToSegments', () => {
  it('keeps final utterances in order and drops superseded partials', () => {
    const segments = omiAsrRepliesToSegments(
      [
        reply('xin', false, 0.5, 0.4),
        reply('xin chào', true, 0.5, 1.5),
        reply('   ', true, 2.5, 0.5),
        reply('hôm nay', false, 3, 1),
        reply('hôm nay học', true, 3, 2)
      ],
      10
    );

    expect(segments).toEqual([
      { start: 0.5, end: 2, text: 'xin chào' },
      { start: 3, end: 5, text: 'hôm nay học' }
    ]);
  });

  it('runs a trailing partial to the end of the audio', () => {
    const segments = omiAsrRepliesToSegments([reply('xin chào', true, 0, 1), reply('tạm biệt', false, 8, 1)], 9.5);

    expect(segments.at(-1)).toEqual({ start: 8, end: 9.5, text: 'tạm biệt' });
  });

  it('reads timings far beyond the audio as milliseconds', () => {
    const segments = omiAsrRepliesToSegments([reply('xin chào', true, 1500, 2000), reply('bạn', true, 4000, 500)], 5);

    expect(segments).toEqual([
      { start: 1.5, end: 3.5, text: 'xin chào' },
      { start: 4, end: 4.5, text: 'bạn' }
    ]);
  });

  it('clamps an utterance to the end of the audio', () => {
    expect(omiAsrRepliesToSegments([reply('xin chào', true, 4, 3)], 5)).toEqual([
      { start: 4, end: 5, text: 'xin chào' }
    ]);
  });
});

describe('omiAsrRequestEntries', () => {
  it("keeps the call agent's settings and only varies the speech endpoint", () => {
    const callAgent = Object.fromEntries(omiAsrRequestEntries('', 'req-1'));
    const transcript = Object.fromEntries(omiAsrRequestEntries('', 'req-1', 0.3));

    expect(callAgent).toEqual({
      channels: '1',
      rate: '8000',
      format: 'S16LE',
      'single-sentence': 'False',
      token: '',
      id: 'req-1',
      silence_timeout: '60',
      speech_timeout: '1',
      speech_max: '70'
    });
    expect(transcript).toEqual({ ...callAgent, speech_timeout: '0.3' });
  });
});

describe('sendOmiAsrRecording', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function fakeStream(writeResults: boolean[] = []) {
    const writes: number[] = [];
    const stream: OmiAsrStream = {
      write: vi.fn((pcm: Buffer) => {
        writes.push(pcm.length);
        return writeResults.shift() ?? true;
      }),
      drained: vi.fn(async () => undefined),
      end: vi.fn(),
      cancel: vi.fn()
    };

    return { stream, writes };
  }

  it('sends one 200 ms chunk per 20 ms, then ends the stream', async () => {
    vi.useFakeTimers();
    const { stream, writes } = fakeStream();

    const sending = sendOmiAsrRecording(stream, Buffer.alloc(3200 * 3 + 800));
    await vi.advanceTimersByTimeAsync(0);
    expect(writes).toEqual([3200]);

    await vi.advanceTimersByTimeAsync(19);
    expect(writes).toEqual([3200]);

    await vi.advanceTimersByTimeAsync(1);
    expect(writes).toEqual([3200, 3200]);

    await vi.advanceTimersByTimeAsync(40);
    await sending;
    expect(writes).toEqual([3200, 3200, 3200, 800]);
    expect(stream.end).toHaveBeenCalledOnce();
  });

  it('waits for the transport to drain when it asks', async () => {
    vi.useFakeTimers();
    const { stream } = fakeStream([false, true]);

    const sending = sendOmiAsrRecording(stream, Buffer.alloc(6400));
    await vi.advanceTimersByTimeAsync(20);
    await sending;

    expect(stream.drained).toHaveBeenCalledOnce();
    expect(stream.write).toHaveBeenCalledTimes(2);
  });

  it('sends back to back without a pace', async () => {
    const { stream, writes } = fakeStream();

    await sendOmiAsrRecording(stream, Buffer.alloc(3200 * 4), 0);

    expect(writes).toEqual([3200, 3200, 3200, 3200]);
  });
});
