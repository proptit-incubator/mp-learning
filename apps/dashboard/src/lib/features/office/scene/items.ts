import type { Group } from 'three';

import {
  PALETTE,
  at,
  ball,
  block,
  contactShadow,
  cylinder,
  decal,
  flat,
  group,
  painted,
  paintedSurface,
  ring,
  surface
} from './kit';

type ItemBuilder = (variant: string | null) => Group;

const VARIANT_COLORS: Record<string, string> = {
  sand: PALETTE.sand,
  teal: PALETTE.teal,
  coral: PALETTE.coral,
  terracotta: PALETTE.terracotta,
  white: PALETTE.white,
  oak: PALETTE.oak,
  black: PALETTE.charcoal,
  brand: PALETTE.brandBlue,
  graphite: PALETTE.graphite,
  sunny: PALETTE.mustard,
  mustard: PALETTE.mustard,
  rose: PALETTE.rose,
  ocean: '#4a9bd8',
  vintage: '#c9a66b'
};

function tint(variant: string | null, fallback: string): string {
  return (variant && VARIANT_COLORS[variant]) || fallback;
}

function leafCluster(radius: number, height: number): Group {
  const light = surface(PALETTE.leaf, { roughness: 0.9 });
  const dark = surface(PALETTE.leafDark, { roughness: 0.9 });
  const leaves = [0, 1, 2, 3, 4, 5].map((index) => {
    const angle = (index / 6) * Math.PI * 2;
    const reach = index % 2 ? radius : radius * 0.6;

    return ball(
      radius * 0.55,
      index % 2 ? dark : light,
      [Math.cos(angle) * reach, height * (0.55 + (index % 3) * 0.18), Math.sin(angle) * reach],
      [1, 1.7, 1]
    );
  });

  return group(...leaves, ball(radius * 0.6, light, [0, height, 0], [1, 1.8, 1]));
}

function penCup(variant: string | null): Group {
  const pens = [
    [PALETTE.brandBlue, -0.015, 0.2, 0.12],
    [PALETTE.brandPink, 0.018, -0.15, 0.1],
    [PALETTE.mustard, 0, 0.05, -0.14]
  ].map(([color, x, tiltZ, tiltX]) =>
    at(
      cylinder(0.007, 0.007, 0.16, surface(color as string, { roughness: 0.5 })),
      [x as number, 0.13, 0],
      [tiltX as number, 0, tiltZ as number]
    )
  );

  return group(
    cylinder(0.045, 0.04, 0.1, surface(tint(variant, PALETTE.sand)), [0, 0.05, 0]),
    ...pens,
    contactShadow(0.16, 0.16)
  );
}

function succulent(variant: string | null): Group {
  const leaf = surface('#7dbb8a', { roughness: 0.9 });
  const petals = [0, 1, 2, 3, 4, 5, 6, 7].map((index) => {
    const angle = (index / 8) * Math.PI * 2;

    return at(
      ball(0.026, leaf, [0, 0, 0], [0.8, 0.5, 1.7]),
      [Math.cos(angle) * 0.034, 0.1, Math.sin(angle) * 0.034],
      [0.5, -angle + Math.PI / 2, 0]
    );
  });

  return group(
    cylinder(0.055, 0.042, 0.075, surface(tint(variant, PALETTE.terracotta)), [0, 0.038, 0]),
    cylinder(0.048, 0.048, 0.01, surface('#6b4a34'), [0, 0.075, 0]),
    ...petals,
    ball(0.024, surface(PALETTE.leaf), [0, 0.11, 0]),
    contactShadow(0.18, 0.18)
  );
}

function bookStack(variant: string | null): Group {
  const colors =
    variant === 'cool'
      ? [PALETTE.brandNavy, PALETTE.teal, PALETTE.sky]
      : [PALETTE.coral, PALETTE.mustard, PALETTE.cream];
  const books = colors.map((color, index) =>
    at(
      block([0.17 - index * 0.012, 0.035, 0.125], surface(color, { roughness: 0.85 }), [0, 0, 0], 0.006),
      [0, 0.018 + index * 0.036, 0],
      [0, (index - 1) * 0.22, 0]
    )
  );

  return group(...books, contactShadow(0.24, 0.2));
}

function sceneryTexture(key: string, sky: string, hill: string) {
  return painted(`scenery-${key}`, [160, 120], (context, width, height) => {
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#fff3c4';
    context.beginPath();
    context.arc(width * 0.72, height * 0.32, 16, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = hill;
    context.beginPath();
    context.moveTo(0, height);
    context.lineTo(width * 0.3, height * 0.45);
    context.lineTo(width * 0.55, height * 0.78);
    context.lineTo(width * 0.78, height * 0.55);
    context.lineTo(width, height * 0.82);
    context.lineTo(width, height);
    context.fill();
  });
}

function photoFrame(variant: string | null): Group {
  const frame = at(
    group(
      block([0.15, 0.12, 0.014], surface(tint(variant, PALETTE.oak), { roughness: 0.6 })),
      decal([0.12, 0.09], paintedSurface(sceneryTexture('photo', '#bfe3f7', '#5fa46a')), [0, 0, 0.0075])
    ),
    [0, 0.064, 0],
    [-0.22, 0, 0]
  );

  return group(
    frame,
    at(block([0.02, 0.09, 0.008], surface(PALETTE.oakDark)), [0, 0.04, -0.03], [0.5, 0, 0]),
    contactShadow(0.2, 0.14)
  );
}

function deskLamp(variant: string | null): Group {
  const body = surface(tint(variant, PALETTE.brandBlue), { roughness: 0.45 });
  const bulb = surface('#fff1c9', { emissive: '#ffd98a', emissiveIntensity: 1.1 });
  const head = at(
    group(cylinder(0.035, 0.06, 0.09, body), ball(0.03, bulb, [0, -0.045, 0])),
    [0.06, 0.29, 0],
    [0, 0, 0.75]
  );

  return group(
    cylinder(0.062, 0.068, 0.018, body, [0, 0.009, 0]),
    at(cylinder(0.008, 0.008, 0.2, body), [-0.03, 0.11, 0], [0, 0, 0.3]),
    at(cylinder(0.008, 0.008, 0.16, body), [-0.01, 0.26, 0], [0, 0, -0.75]),
    ball(0.014, body, [-0.06, 0.2, 0]),
    head,
    contactShadow(0.2, 0.2)
  );
}

function miniSpeaker(variant: string | null): Group {
  return group(
    block([0.12, 0.14, 0.11], surface(tint(variant, PALETTE.graphite), { roughness: 0.7 }), [0, 0.07, 0], 0.03),
    cylinder(0.036, 0.036, 0.008, surface('#1a1d24', { roughness: 0.9 }), [0, 0.088, 0.056]).rotateX(Math.PI / 2),
    cylinder(0.018, 0.018, 0.008, surface('#1a1d24', { roughness: 0.9 }), [0, 0.035, 0.056]).rotateX(Math.PI / 2),
    ball(0.008, surface(PALETTE.brandCyan, { emissive: PALETTE.brandCyan, emissiveIntensity: 1 }), [0.04, 0.128, 0.05]),
    contactShadow(0.2, 0.18)
  );
}

function deskGlobe(variant: string | null): Group {
  const brass = surface(PALETTE.gold, { roughness: 0.35, metalness: 0.5 });
  const globe = at(
    group(
      ball(0.068, surface(tint(variant, '#4a9bd8'), { roughness: 0.6 })),
      ball(0.03, surface(PALETTE.leaf), [0.035, 0.03, 0.045], [1.2, 1, 0.5]),
      ball(0.026, surface(PALETTE.leaf), [-0.045, -0.01, 0.04], [1, 1.4, 0.5]),
      ball(0.022, surface(PALETTE.leaf), [0.01, -0.03, -0.058], [1.5, 1, 0.5])
    ),
    [0, 0.12, 0],
    [0, 0, 0.35]
  );

  return group(
    cylinder(0.05, 0.056, 0.014, brass, [0, 0.007, 0]),
    cylinder(0.008, 0.008, 0.05, brass, [0, 0.035, 0]),
    at(ring(0.078, 0.005, brass, [0, 0, 0], Math.PI), [0, 0.12, 0], [0, 0, -1.2]),
    globe,
    contactShadow(0.18, 0.18)
  );
}

function robotFigure(variant: string | null): Group {
  const shell = surface(tint(variant, PALETTE.brandBlue), { roughness: 0.5 });
  const trim = surface(PALETTE.white, { roughness: 0.5 });
  const eye = surface(PALETTE.brandCyan, { emissive: PALETTE.brandCyan, emissiveIntensity: 1 });

  return group(
    block([0.036, 0.04, 0.04], trim, [-0.026, 0.02, 0], 0.012),
    block([0.036, 0.04, 0.04], trim, [0.026, 0.02, 0], 0.012),
    block([0.1, 0.08, 0.07], shell, [0, 0.08, 0], 0.025),
    block([0.085, 0.07, 0.07], trim, [0, 0.156, 0], 0.025),
    ball(0.011, eye, [-0.02, 0.16, 0.035]),
    ball(0.011, eye, [0.02, 0.16, 0.035]),
    cylinder(0.004, 0.004, 0.03, shell, [0, 0.205, 0]),
    ball(0.01, eye, [0, 0.225, 0]),
    ball(0.02, shell, [-0.066, 0.085, 0], [0.8, 1.6, 0.8]),
    ball(0.02, shell, [0.066, 0.085, 0], [0.8, 1.6, 0.8]),
    contactShadow(0.16, 0.14)
  );
}

function terrarium(): Group {
  const glass = flat('#dff3f0', 0.28);
  const dome = ball(0.11, glass, [0, 0.09, 0], [1.5, 0.95, 0.8]);
  dome.castShadow = false;

  return group(
    block([0.34, 0.035, 0.16], surface(PALETTE.walnut, { roughness: 0.6 }), [0, 0.018, 0], 0.012),
    block([0.3, 0.03, 0.13], surface('#6b4a34'), [0, 0.045, 0], 0.012),
    ball(0.05, surface('#7fb46a', { roughness: 1 }), [-0.07, 0.06, 0], [1.3, 0.6, 1]),
    ball(0.04, surface('#5f9a5c', { roughness: 1 }), [0.06, 0.06, 0.01], [1.4, 0.6, 1]),
    at(leafCluster(0.03, 0.09), [0.02, 0.055, 0]),
    ball(0.016, surface(PALETTE.brandPink), [-0.09, 0.09, 0.02]),
    dome,
    contactShadow(0.42, 0.22)
  );
}

function wallClock(variant: string | null): Group {
  const hand = surface(PALETTE.brandNavy, { roughness: 0.5 });
  const ticks = [0, 1, 2, 3].map((index) => {
    const angle = (index / 4) * Math.PI * 2;

    return block([0.012, 0.03, 0.004], hand, [Math.sin(angle) * 0.125, Math.cos(angle) * 0.125, 0.034], 0.002).rotateZ(
      -angle
    );
  });

  return group(
    cylinder(0.17, 0.17, 0.03, surface(tint(variant, PALETTE.oak), { roughness: 0.6 }), [0, 0, 0.015], 40).rotateX(
      Math.PI / 2
    ),
    cylinder(0.148, 0.148, 0.004, surface(PALETTE.paper, { roughness: 0.9 }), [0, 0, 0.031], 40).rotateX(Math.PI / 2),
    ...ticks,
    at(block([0.014, 0.085, 0.005], hand, [0, 0.036, 0], 0.003), [0, 0, 0.037], [0, 0, -0.9]),
    at(block([0.01, 0.115, 0.005], hand, [0, 0.05, 0], 0.003), [0, 0, 0.04], [0, 0, 1.1]),
    ball(0.012, surface(PALETTE.brandPink), [0, 0, 0.042])
  );
}

function posterTexture(variant: string | null) {
  return painted(`poster-${variant ?? 'sunrise'}`, [160, 320], (context, width, height) => {
    if (variant === 'brand') {
      const backdrop = context.createLinearGradient(0, 0, width, height);
      backdrop.addColorStop(0, PALETTE.brandBlue);
      backdrop.addColorStop(1, PALETTE.brandCyan);
      context.fillStyle = backdrop;
      context.fillRect(0, 0, width, height);
      context.fillStyle = 'rgba(255, 255, 255, 0.92)';
      context.font = 'bold 76px sans-serif';
      context.textAlign = 'center';
      context.fillText('MP', width / 2, height * 0.5);
      context.fillRect(width * 0.3, height * 0.58, width * 0.4, 6);

      return;
    }

    const isMountain = variant === 'mountain';
    const sky = context.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, isMountain ? '#bfe3f7' : '#ffd9a0');
    sky.addColorStop(1, isMountain ? '#eaf6fd' : '#ff9f7a');
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);
    context.fillStyle = isMountain ? '#ffffff' : '#fff3c4';
    context.beginPath();
    context.arc(width / 2, height * 0.42, 34, 0, Math.PI * 2);
    context.fill();
    [
      [isMountain ? '#7fa7c9' : '#e2705a', 0.62],
      [isMountain ? '#4f7fa8' : '#b94f55', 0.74],
      [isMountain ? '#2f5b85' : '#7d3550', 0.86]
    ].forEach(([color, level], index) => {
      context.fillStyle = color as string;
      context.beginPath();
      context.moveTo(0, height);
      context.lineTo(0, height * (level as number));
      context.lineTo(width * (0.3 + index * 0.15), height * ((level as number) - 0.12));
      context.lineTo(width * (0.6 + index * 0.1), height * (level as number));
      context.lineTo(width, height * ((level as number) - 0.07));
      context.lineTo(width, height);
      context.fill();
    });
  });
}

function poster(variant: string | null): Group {
  return group(
    block([0.34, 0.72, 0.016], surface(PALETTE.white, { roughness: 0.7 }), [0, 0, 0.008], 0.006),
    decal([0.3, 0.68], paintedSurface(posterTexture(variant)), [0, 0, 0.017])
  );
}

function framedArt(variant: string | null): Group {
  const art =
    variant === 'abstract'
      ? painted('art-abstract', [200, 100], (context, width, height) => {
          context.fillStyle = PALETTE.cream;
          context.fillRect(0, 0, width, height);
          [
            [PALETTE.brandBlue, 50, 52, 30],
            [PALETTE.coral, 104, 44, 24],
            [PALETTE.mustard, 150, 58, 28]
          ].forEach(([color, x, y, radius]) => {
            context.fillStyle = color as string;
            context.beginPath();
            context.arc(x as number, y as number, radius as number, 0, Math.PI * 2);
            context.fill();
          });
        })
      : sceneryTexture('framed', '#ffe3b8', '#3f7f52');

  return group(
    block([0.74, 0.36, 0.03], surface(PALETTE.walnut, { roughness: 0.6 }), [0, 0, 0.015], 0.012),
    block([0.68, 0.3, 0.008], surface(PALETTE.paper), [0, 0, 0.031], 0.004),
    decal([0.6, 0.24], paintedSurface(art), [0, 0, 0.036])
  );
}

function stringLights(): Group {
  const bulbColors = ['#ffd98a', '#ffc4d8', '#bdeef7', '#ffe08a', '#bfeccf', '#ffd98a', '#ffc4d8'];
  const cord = surface(PALETTE.graphite, { roughness: 0.8 });
  const span = 1.1;
  const parts = bulbColors.flatMap((color, index) => {
    const progress = index / (bulbColors.length - 1);
    const x = -span / 2 + progress * span;
    const sag = -Math.sin(progress * Math.PI) * 0.12;

    return [
      ball(0.03, surface(color, { emissive: color, emissiveIntensity: 0.9, roughness: 0.4 }), [x, sag + 0.08, 0.04]),
      block([0.012, 0.03, 0.012], cord, [x, sag + 0.115, 0.04], 0.004)
    ];
  });
  const segments = bulbColors.slice(1).map((_, index) => {
    const from = index / (bulbColors.length - 1);
    const to = (index + 1) / (bulbColors.length - 1);
    const fromY = -Math.sin(from * Math.PI) * 0.12 + 0.13;
    const toY = -Math.sin(to * Math.PI) * 0.12 + 0.13;
    const length = Math.hypot((to - from) * span, toY - fromY);

    return at(
      block([length, 0.008, 0.008], cord, [0, 0, 0], 0.003),
      [-span / 2 + ((from + to) / 2) * span, (fromY + toY) / 2, 0.04],
      [0, 0, Math.atan2(toY - fromY, (to - from) * span)]
    );
  });

  return group(...segments, ...parts);
}

function hangingPlanter(): Group {
  const vines = [-0.08, 0, 0.08].map((x, index) =>
    group(
      ...[0, 1, 2, 3].map((step) =>
        ball(
          0.034,
          surface(step % 2 ? PALETTE.leafDark : PALETTE.leaf, { roughness: 0.9 }),
          [x + (step % 2 ? 0.02 : -0.02), -0.06 - step * 0.075 - index * 0.02, 0.15],
          [1, 1.3, 0.7]
        )
      )
    )
  );

  return group(
    block([0.3, 0.03, 0.2], surface(PALETTE.oak, { roughness: 0.7 }), [0, 0.2, 0.1], 0.01),
    cylinder(0.085, 0.065, 0.13, surface(PALETTE.white, { roughness: 0.5 }), [0, 0.28, 0.11]),
    at(leafCluster(0.07, 0.12), [0, 0.33, 0.11]),
    ...vines.map((vine) => at(vine, [0, 0.28, 0]))
  );
}

function rug(variant: string | null): Group {
  const base = cylinder(1, 1, 0.016, surface(tint(variant, PALETTE.sand), { roughness: 1 }), [0, 0.008, 0], 56);
  base.scale.set(0.76, 1, 0.56);
  base.castShadow = false;
  const inner = cylinder(1, 1, 0.018, surface(PALETTE.cream, { roughness: 1 }), [0, 0.008, 0], 56);
  inner.scale.set(0.62, 1, 0.43);
  inner.castShadow = false;
  const core = cylinder(1, 1, 0.02, surface(tint(variant, PALETTE.sand), { roughness: 1 }), [0, 0.008, 0], 56);
  core.scale.set(0.46, 1, 0.3);
  core.castShadow = false;

  return group(base, inner, core);
}

function floorPlant(variant: string | null): Group {
  const stem = surface(PALETTE.leafDark, { roughness: 0.9 });
  const leaf = surface(PALETTE.leaf, { roughness: 0.9 });
  const fronds = [0, 1, 2, 3, 4, 5, 6].map((index) => {
    const angle = (index / 7) * Math.PI * 2;
    const height = 0.62 + (index % 3) * 0.14;
    const reach = 0.16 + (index % 2) * 0.07;

    return group(
      at(
        cylinder(0.008, 0.01, height, stem),
        [Math.cos(angle) * reach * 0.5, 0.3 + height / 2, Math.sin(angle) * reach * 0.5],
        [Math.sin(angle) * 0.3, 0, -Math.cos(angle) * 0.3]
      ),
      at(
        ball(0.1, index % 2 ? leaf : stem, [0, 0, 0], [1, 0.16, 1.5]),
        [Math.cos(angle) * reach, 0.32 + height, Math.sin(angle) * reach],
        [0.5, -angle + Math.PI / 2, 0]
      )
    );
  });

  return group(
    cylinder(0.16, 0.12, 0.3, surface(tint(variant, PALETTE.terracotta), { roughness: 0.8 }), [0, 0.15, 0]),
    cylinder(0.145, 0.145, 0.02, surface('#6b4a34'), [0, 0.295, 0]),
    ...fronds,
    contactShadow(0.6, 0.6)
  );
}

function floorLamp(variant: string | null): Group {
  const body = surface(tint(variant, PALETTE.brandBlue), { roughness: 0.5 });
  const shade = surface('#fff1c9', { emissive: '#ffd98a', emissiveIntensity: 0.55, roughness: 0.9 });

  return group(
    cylinder(0.15, 0.16, 0.03, body, [0, 0.015, 0]),
    cylinder(0.014, 0.014, 1.35, body, [0, 0.7, 0]),
    cylinder(0.11, 0.17, 0.26, shade, [0, 1.48, 0]),
    contactShadow(0.5, 0.5)
  );
}

function beanBag(variant: string | null): Group {
  const fabric = surface(tint(variant, PALETTE.mustard), { roughness: 1 });

  return group(
    ball(0.36, fabric, [0, 0.2, 0], [1.05, 0.6, 1.05]),
    ball(0.26, fabric, [0, 0.36, -0.1], [1.1, 0.8, 0.8]),
    ball(0.1, surface(PALETTE.cream, { roughness: 1 }), [0.14, 0.42, 0.12], [1.3, 0.7, 1]),
    contactShadow(0.9, 0.9)
  );
}

function welcomePennant(): Group {
  const texture = painted('pennant', [128, 128], (context, width, height) => {
    context.clearRect(0, 0, width, height);
    context.fillStyle = PALETTE.brandBlue;
    context.beginPath();
    context.moveTo(8, 8);
    context.lineTo(width - 8, 8);
    context.lineTo(width / 2, height - 8);
    context.fill();
    context.fillStyle = '#ffffff';
    context.font = 'bold 34px sans-serif';
    context.textAlign = 'center';
    context.fillText('MP', width / 2, 52);
  });
  const material = flat('#ffffff', 0.999);
  material.map = texture;

  return group(
    block([0.34, 0.02, 0.02], surface(PALETTE.oakDark), [0, 0.15, 0.012], 0.006),
    decal([0.32, 0.32], material, [0, -0.01, 0.014])
  );
}

function rankNameplate(): Group {
  const texture = painted('nameplate', [256, 64], (context, width, height) => {
    context.fillStyle = PALETTE.brandNavy;
    context.fillRect(0, 0, width, height);
    context.fillStyle = PALETTE.gold;
    context.font = 'bold 34px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('AGENT', width / 2, height / 2 + 2);
  });

  return group(
    block([0.32, 0.02, 0.09], surface(PALETTE.walnut, { roughness: 0.5 }), [0, 0.01, 0], 0.006),
    at(
      group(
        block([0.3, 0.075, 0.012], surface(PALETTE.gold, { roughness: 0.3, metalness: 0.5 })),
        decal([0.28, 0.06], paintedSurface(texture, 0.5), [0, 0, 0.0065])
      ),
      [0, 0.06, 0],
      [-0.3, 0, 0]
    ),
    contactShadow(0.4, 0.16)
  );
}

const ITEM_BUILDERS: Record<string, ItemBuilder> = {
  'pen-cup': penCup,
  succulent,
  'book-stack': bookStack,
  'photo-frame': photoFrame,
  'desk-lamp': deskLamp,
  'mini-speaker': miniSpeaker,
  'desk-globe': deskGlobe,
  'robot-figure': robotFigure,
  terrarium,
  'wall-clock': wallClock,
  poster,
  'framed-art': framedArt,
  'string-lights': stringLights,
  'hanging-planter': hangingPlanter,
  rug,
  'floor-plant': floorPlant,
  'floor-lamp': floorLamp,
  'bean-bag': beanBag,
  'welcome-pennant': welcomePennant,
  'rank-nameplate': rankNameplate
};

export const OFFICE_ASSET_KEYS = Object.keys(ITEM_BUILDERS);

/**
 * Builds the model for a catalogue asset. Desk and floor models stand on their footprint centre; wall models hang
 * with their back on the wall plane, centred on their footprint. Returns null for an asset this client cannot draw.
 */
export function buildOfficeItem(assetKey: string, variant: string | null): Group | null {
  const builder = ITEM_BUILDERS[assetKey];

  return builder ? builder(variant) : null;
}
