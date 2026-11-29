import type { OfficeRankKey } from '@cio/utils/functions/office-level';

import { PALETTE } from './kit';

/** How a bay is furnished at one rank: the higher the rank, the richer the desk, chair, screen, wall and floor. */
export interface BayStyle {
  deskTop: string;
  deskTopRoughness: number;
  deskLeg: string;
  /** Colour of the metal edge along the front of the desk, if the rank has one. */
  deskTrim: string | null;
  chairFabric: string;
  chairFrame: string;
  hasHeadrest: boolean;
  hasArmrests: boolean;
  matOuter: string;
  matInner: string;
  monitorScale: number;
  /** Colour of the light strips under the desk and along the top of the wall, if the rank has them. */
  glow: string | null;
  wall: string;
  /** Colour of the rug under the desk and chair, if the rank has one. */
  rug: string | null;
  /** Colour of the thin vertical lines framing the wall, if the rank has them. */
  wallFrame: string | null;
}

const GOLD = '#d9a93a';

export const BAY_STYLES: Record<OfficeRankKey, BayStyle> = {
  ROOKIE: {
    deskTop: '#f1eee8',
    deskTopRoughness: 0.6,
    deskLeg: PALETTE.graphite,
    deskTrim: null,
    chairFabric: '#8d95a3',
    chairFrame: PALETTE.graphite,
    hasHeadrest: false,
    hasArmrests: false,
    matOuter: '#e3ded3',
    matInner: '#d6d0c3',
    monitorScale: 1,
    glow: null,
    wall: '#f1f0ec',
    rug: null,
    wallFrame: null
  },
  AGENT: {
    deskTop: PALETTE.oak,
    deskTopRoughness: 0.7,
    deskLeg: PALETTE.white,
    deskTrim: null,
    chairFabric: PALETTE.brandBlue,
    chairFrame: PALETTE.graphite,
    hasHeadrest: false,
    hasArmrests: false,
    matOuter: PALETTE.sand,
    matInner: '#d8c39c',
    monitorScale: 1,
    glow: null,
    wall: '#e2ecfa',
    rug: null,
    wallFrame: null
  },
  AGENT_SILVER: {
    deskTop: PALETTE.oak,
    deskTopRoughness: 0.5,
    deskLeg: PALETTE.steel,
    deskTrim: PALETTE.steel,
    chairFabric: '#2f8f8a',
    chairFrame: PALETTE.steel,
    hasHeadrest: true,
    hasArmrests: false,
    matOuter: '#c9d6e6',
    matInner: '#b7c7db',
    monitorScale: 1.2,
    glow: null,
    wall: '#d5e2f0',
    rug: '#c3d0e2',
    wallFrame: null
  },
  AGENT_GOLD: {
    deskTop: PALETTE.walnut,
    deskTopRoughness: 0.45,
    deskLeg: PALETTE.charcoal,
    deskTrim: GOLD,
    chairFabric: '#24386b',
    chairFrame: PALETTE.charcoal,
    hasHeadrest: true,
    hasArmrests: false,
    matOuter: '#ead9b5',
    matInner: '#dcc793',
    monitorScale: 1.2,
    glow: '#ffcf7a',
    wall: '#f2e2c4',
    rug: '#e3d0a6',
    wallFrame: null
  },
  SENIOR: {
    deskTop: '#553726',
    deskTopRoughness: 0.35,
    deskLeg: PALETTE.charcoal,
    deskTrim: GOLD,
    chairFabric: '#2a2e38',
    chairFrame: PALETTE.steel,
    hasHeadrest: true,
    hasArmrests: true,
    matOuter: '#3a4a72',
    matInner: '#2f3d61',
    monitorScale: 1.4,
    glow: '#5fe0f5',
    wall: '#2b3960',
    rug: '#34446c',
    wallFrame: PALETTE.oak
  },
  MASTER: {
    deskTop: '#23262e',
    deskTopRoughness: 0.25,
    deskLeg: GOLD,
    deskTrim: GOLD,
    chairFabric: '#16181e',
    chairFrame: GOLD,
    hasHeadrest: true,
    hasArmrests: true,
    matOuter: '#1d2440',
    matInner: '#151b33',
    monitorScale: 1.4,
    glow: '#ffc94d',
    wall: '#1a2038',
    rug: '#222a4a',
    wallFrame: GOLD
  }
};

export function bayStyleFor(rankKey: string): BayStyle {
  return BAY_STYLES[rankKey as OfficeRankKey] ?? BAY_STYLES.ROOKIE;
}
