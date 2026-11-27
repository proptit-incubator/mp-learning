import { env } from './env';

export interface OmiAsrConfig {
  address: string;
  token: string;
}

/** The OmiASR endpoint when both `OMIASR_ADDR` and `OMIASR_TOKEN` are set, else null. */
export function getOmiAsrConfig(): OmiAsrConfig | null {
  if (!env.OMIASR_ADDR || !env.OMIASR_TOKEN) {
    return null;
  }

  return { address: env.OMIASR_ADDR, token: env.OMIASR_TOKEN };
}
