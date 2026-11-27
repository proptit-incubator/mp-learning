const FILTER_TAPS = 31;
const CUTOFF_HZ = 3600;
const INPUT_RATE = 16000;
const INT16_MIN = -32768;
const INT16_MAX = 32767;

function lowPassTaps(): Float64Array {
  const normalizedCutoff = CUTOFF_HZ / INPUT_RATE;
  const middle = (FILTER_TAPS - 1) / 2;
  const taps = new Float64Array(FILTER_TAPS);
  let sum = 0;

  for (let index = 0; index < FILTER_TAPS; index++) {
    const offset = index - middle;
    const sinc =
      offset === 0 ? 1 : Math.sin(2 * Math.PI * normalizedCutoff * offset) / (2 * Math.PI * normalizedCutoff * offset);
    const hamming = 0.54 - 0.46 * Math.cos((2 * Math.PI * index) / (FILTER_TAPS - 1));
    taps[index] = 2 * normalizedCutoff * sinc * hamming;
    sum += taps[index];
  }

  for (let index = 0; index < FILTER_TAPS; index++) {
    taps[index] /= sum;
  }

  return taps;
}

const TAPS = lowPassTaps();

/**
 * Streaming 16 kHz → 8 kHz converter for S16LE mono PCM: a windowed-sinc low-pass below the new
 * Nyquist, then every second sample. Chunks may split anywhere, even mid-sample; output is the
 * same as converting the whole stream at once.
 */
export class Pcm16kTo8kDownsampler {
  private history = new Float64Array(FILTER_TAPS - 1);
  private carryByte: number | null = null;
  private keepNextSample = true;

  push(chunk: Uint8Array): Buffer {
    const bytes = this.withCarry(chunk);
    const sampleCount = Math.floor(bytes.length / 2);
    this.carryByte = bytes.length % 2 === 1 ? bytes[bytes.length - 1] : null;

    const window = new Float64Array(this.history.length + sampleCount);
    window.set(this.history);
    for (let index = 0; index < sampleCount; index++) {
      window[this.history.length + index] = bytes.readInt16LE(index * 2);
    }

    const output: number[] = [];
    for (let index = 0; index < sampleCount; index++) {
      if (this.keepNextSample) {
        output.push(this.filteredSampleEndingAt(window, this.history.length + index));
      }
      this.keepNextSample = !this.keepNextSample;
    }

    this.history = window.slice(window.length - this.history.length);

    const pcm = Buffer.alloc(output.length * 2);
    output.forEach((sample, index) => pcm.writeInt16LE(sample, index * 2));

    return pcm;
  }

  private withCarry(chunk: Uint8Array): Buffer {
    const bytes = Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    if (this.carryByte === null) return bytes;

    return Buffer.concat([Buffer.from([this.carryByte]), bytes]);
  }

  private filteredSampleEndingAt(window: Float64Array, end: number): number {
    let sum = 0;
    for (let tap = 0; tap < FILTER_TAPS; tap++) {
      sum += TAPS[tap] * window[end - tap];
    }

    return Math.max(INT16_MIN, Math.min(INT16_MAX, Math.round(sum)));
  }
}
