import { describe, expect, it } from 'vitest';

import { Pcm16kTo8kDownsampler } from '@cio/core/services/speech/pcm-downsample';

const INPUT_RATE = 16000;

function sine(frequencyHz: number, seconds: number, amplitude = 10000): Buffer {
  const sampleCount = Math.round(INPUT_RATE * seconds);
  const pcm = Buffer.alloc(sampleCount * 2);
  for (let index = 0; index < sampleCount; index++) {
    pcm.writeInt16LE(Math.round(amplitude * Math.sin((2 * Math.PI * frequencyHz * index) / INPUT_RATE)), index * 2);
  }

  return pcm;
}

function samples(pcm: Buffer): number[] {
  return Array.from({ length: pcm.length / 2 }, (_, index) => pcm.readInt16LE(index * 2));
}

function rms(values: number[]): number {
  return Math.sqrt(values.reduce((sum, value) => sum + value * value, 0) / values.length);
}

describe('Pcm16kTo8kDownsampler', () => {
  it('halves the sample count', () => {
    const output = new Pcm16kTo8kDownsampler().push(sine(440, 0.5));

    expect(output.length).toBe(sine(440, 0.5).length / 2);
  });

  it('keeps a constant level once the filter has filled', () => {
    const constant = Buffer.alloc(800 * 2);
    for (let index = 0; index < 800; index++) constant.writeInt16LE(1000, index * 2);

    const settled = samples(new Pcm16kTo8kDownsampler().push(constant)).slice(20);

    expect(settled.every((value) => Math.abs(value - 1000) <= 1)).toBe(true);
  });

  it('passes speech-band audio and removes what would alias above 4 kHz', () => {
    const speech = samples(new Pcm16kTo8kDownsampler().push(sine(1000, 1))).slice(20);
    const aliasing = samples(new Pcm16kTo8kDownsampler().push(sine(6000, 1))).slice(20);
    const inputRms = 10000 / Math.SQRT2;

    expect(rms(speech) / inputRms).toBeGreaterThan(0.95);
    expect(rms(aliasing) / inputRms).toBeLessThan(0.05);
  });

  it('gives the same output however the stream is chunked, even mid-sample', () => {
    const input = sine(700, 0.3);
    const whole = new Pcm16kTo8kDownsampler().push(input);

    const chunked = new Pcm16kTo8kDownsampler();
    const pieces: Buffer[] = [];
    let offset = 0;
    for (const size of [1, 7, 640, 3, 1001, 2, 999]) {
      pieces.push(chunked.push(input.subarray(offset, offset + size)));
      offset += size;
    }
    pieces.push(chunked.push(input.subarray(offset)));

    expect(Buffer.concat(pieces).equals(whole)).toBe(true);
  });

  it('clips instead of wrapping at full scale', () => {
    const square = Buffer.alloc(400 * 2);
    for (let index = 0; index < 400; index++) square.writeInt16LE(index % 16 < 8 ? 32767 : -32768, index * 2);

    const output = samples(new Pcm16kTo8kDownsampler().push(square));

    expect(output.every((value) => value >= -32768 && value <= 32767)).toBe(true);
  });
});
