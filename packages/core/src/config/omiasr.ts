import { env } from './env';

export interface OmiAsrConfig {
  address: string;
  /** Empty when the server needs none. */
  token: string;
}

/** The OmiASR endpoint when `OMIASR_ADDR` is set (with `OMIASR_TOKEN` if given), else null. */
export function getOmiAsrConfig(): OmiAsrConfig | null {
  if (!env.OMIASR_ADDR) {
    return null;
  }

  return { address: env.OMIASR_ADDR, token: env.OMIASR_TOKEN ?? '' };
}
