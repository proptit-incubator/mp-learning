import type { Group } from 'three';

import { PALETTE, at, ball, block, cylinder, group, surface } from './kit';

export interface PersonLook {
  skin: string;
  hair: string;
  shirt: string;
  trousers: string;
  hasLongHair: boolean;
}

export const PLAYER_LOOK: PersonLook = {
  skin: PALETTE.skin,
  hair: PALETTE.hair,
  shirt: PALETTE.white,
  trousers: PALETTE.brandNavy,
  hasLongHair: false
};

const SKIN_TONES = ['#f0c7a3', '#e3b08a', '#c98f66', '#f5d3b8'];
const HAIR_TONES = ['#2a2018', '#3b2a22', '#5a3d2b', '#1c1c22'];
const SHIRT_TONES = ['#dfe7f5', '#f3d9c8', '#cfe6dc', '#e9e2f4', '#f7f5f0', '#c8d8f0', '#f1e3b4'];
const TROUSER_TONES = ['#2c3550', '#3a3f4b', '#4a4238', '#27303f'];

/** A stable colleague appearance for an index, so the same seat always holds the same person. */
export function colleagueLook(index: number): PersonLook {
  return {
    skin: SKIN_TONES[index % SKIN_TONES.length],
    hair: HAIR_TONES[(index * 3 + 1) % HAIR_TONES.length],
    shirt: SHIRT_TONES[(index * 5 + 2) % SHIRT_TONES.length],
    trousers: TROUSER_TONES[(index * 7) % TROUSER_TONES.length],
    hasLongHair: index % 3 === 1
  };
}

function head(look: PersonLook, y: number): Group {
  const skin = surface(look.skin, { roughness: 0.75 });
  const hair = surface(look.hair, { roughness: 0.9 });
  const longHair = look.hasLongHair ? [block([0.3, 0.34, 0.13], hair, [0, y - 0.1, 0.1], 0.06)] : [];

  return group(
    cylinder(0.05, 0.055, 0.07, skin, [0, y - 0.17, 0]),
    ball(0.16, skin, [0, y, 0]),
    ball(0.168, hair, [0, y + 0.04, 0.02], [1.02, 0.86, 1.04]),
    block([0.29, 0.18, 0.13], hair, [0, y - 0.03, 0.1], 0.06),
    ...longHair
  );
}

/** A person seated at a desk, facing -Z, with their seat surface at y = 0.52. */
export function seatedPerson(look: PersonLook): Group {
  const skin = surface(look.skin, { roughness: 0.75 });
  const shirt = surface(look.shirt, { roughness: 0.9 });
  const trousers = surface(look.trousers, { roughness: 0.95 });
  const shoe = surface(PALETTE.charcoal, { roughness: 0.7 });
  const arm = (side: number) =>
    group(
      at(block([0.085, 0.24, 0.085], shirt, [0, 0, 0], 0.035), [side * 0.2, 0.86, -0.07], [0.75, 0, 0]),
      at(block([0.07, 0.22, 0.07], skin, [0, 0, 0], 0.03), [side * 0.18, 0.79, -0.26], [1.45, 0, side * -0.25])
    );
  const leg = (side: number) =>
    group(
      block([0.13, 0.12, 0.38], trousers, [side * 0.09, 0.58, -0.17], 0.05),
      block([0.11, 0.42, 0.11], trousers, [side * 0.09, 0.34, -0.33], 0.04),
      block([0.12, 0.07, 0.2], shoe, [side * 0.09, 0.1, -0.37], 0.03)
    );

  return group(block([0.34, 0.4, 0.22], shirt, [0, 0.78, 0], 0.09), head(look, 1.16), arm(-1), arm(1), leg(-1), leg(1));
}

/** A person standing upright, facing -Z, feet on y = 0. The two legs are named so a walk cycle can swing them. */
export function standingPerson(look: PersonLook): Group {
  const skin = surface(look.skin, { roughness: 0.75 });
  const shirt = surface(look.shirt, { roughness: 0.9 });
  const trousers = surface(look.trousers, { roughness: 0.95 });
  const shoe = surface(PALETTE.charcoal, { roughness: 0.7 });
  const limb = (name: string, side: number, pivotY: number, parts: Group) => {
    const pivot = at(group(parts), [side, pivotY, 0]);
    pivot.name = name;

    return pivot;
  };
  const leg = () =>
    group(
      block([0.13, 0.74, 0.14], trousers, [0, -0.37, 0], 0.05),
      block([0.13, 0.07, 0.24], shoe, [0, -0.76, -0.04], 0.03)
    );
  const arm = () =>
    group(
      block([0.085, 0.34, 0.09], shirt, [0, -0.16, 0], 0.035),
      block([0.07, 0.26, 0.075], skin, [0, -0.44, 0], 0.03)
    );

  return group(
    block([0.36, 0.52, 0.22], shirt, [0, 1.1, 0], 0.09),
    block([0.34, 0.14, 0.2], trousers, [0, 0.82, 0], 0.06),
    head(look, 1.58),
    limb('leg-left', -0.09, 0.8, leg()),
    limb('leg-right', 0.09, 0.8, leg()),
    limb('arm-left', -0.23, 1.32, arm()),
    limb('arm-right', 0.23, 1.32, arm())
  );
}
