import type { Group, Material, Mesh } from 'three';

import {
  PALETTE,
  at,
  ball,
  block,
  contactShadow,
  cylinder,
  decal,
  flat,
  glowing,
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
  vintage: '#c9a66b',
  steel: PALETTE.steel,
  gold: PALETTE.gold,
  walnut: PALETTE.walnut,
  violet: '#8b5cf6',
  crimson: '#c0392f',
  platinum: '#dfe3ea'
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

function glow(color: string, intensity = 0.9, roughness = 0.4): Material {
  return surface(color, { emissive: color, emissiveIntensity: intensity, roughness });
}

function polished(color: string): Material {
  return surface(color, { roughness: 0.3, metalness: 0.5 });
}

function shadowless(mesh: Mesh): Mesh {
  mesh.castShadow = false;

  return mesh;
}

/** A soft pool of coloured light on a plane; `color` must be a six-digit hex colour. */
function halo(color: string, size: [number, number]): Mesh {
  const texture = painted(`halo-${color}`, [128, 128], (context, width, height) => {
    const gradient = context.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width / 2);
    gradient.addColorStop(0, `${color}99`);
    gradient.addColorStop(0.55, `${color}33`);
    gradient.addColorStop(1, `${color}00`);
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  });
  const material = glowing(texture);
  material.transparent = true;
  material.depthWrite = false;
  const pool = decal(size, material);
  pool.renderOrder = 1;

  return pool;
}

function glowPool(color: string, width: number, depth: number): Mesh {
  return at(halo(color, [width, depth]), [0, 0.006, 0], [-Math.PI / 2, 0, 0]);
}

function starPath(context: CanvasRenderingContext2D, centreX: number, centreY: number, outerRadius: number): void {
  context.beginPath();
  for (let point = 0; point < 10; point += 1) {
    const radius = point % 2 ? outerRadius * 0.42 : outerRadius;
    const angle = (point / 10) * Math.PI * 2 - Math.PI / 2;
    context.lineTo(centreX + Math.cos(angle) * radius, centreY + Math.sin(angle) * radius);
  }
  context.closePath();
}

function newtonsCradle(variant: string | null): Group {
  const metal = polished(tint(variant, PALETTE.steel));
  const thread = surface(PALETTE.graphite, { roughness: 0.8 });
  const posts = [-0.075, 0.075].flatMap((x) =>
    [-0.035, 0.035].map((z) => cylinder(0.004, 0.004, 0.13, metal, [x, 0.079, z]))
  );
  const rails = [-0.035, 0.035].map((z) => block([0.158, 0.008, 0.008], metal, [0, 0.144, z], 0.003));
  const pendulums = [0, 1, 2, 3, 4].map((index) =>
    at(
      group(block([0.002, 0.07, 0.002], thread, [0, -0.035, 0], 0.0005), ball(0.013, metal, [0, -0.078, 0])),
      [(index - 2) * 0.026, 0.144, 0],
      [0, 0, index === 0 ? -0.38 : 0]
    )
  );

  return group(
    block([0.17, 0.014, 0.1], surface(PALETTE.walnut, { roughness: 0.5 }), [0, 0.007, 0], 0.005),
    ...posts,
    ...rails,
    ...pendulums,
    contactShadow(0.22, 0.16)
  );
}

function lavaLamp(variant: string | null): Group {
  const color = tint(variant, '#8b5cf6');
  const metal = polished(PALETTE.steel);
  const wax = glow(color, 1.1, 0.3);

  return group(
    glowPool(color, 0.2, 0.2),
    cylinder(0.034, 0.05, 0.06, metal, [0, 0.03, 0]),
    ball(0.02, wax, [0.004, 0.092, 0], [1, 1.3, 1]),
    ball(0.014, wax, [-0.008, 0.15, 0.004], [1, 1.5, 1]),
    ball(0.01, wax, [0.006, 0.2, -0.002]),
    shadowless(cylinder(0.026, 0.042, 0.17, flat(color, 0.38), [0, 0.145, 0])),
    cylinder(0.016, 0.026, 0.045, metal, [0, 0.252, 0]),
    contactShadow(0.18, 0.18)
  );
}

function bonsai(variant: string | null): Group {
  const bark = surface(PALETTE.walnut, { roughness: 0.9 });
  const pot = surface(tint(variant, PALETTE.terracotta), { roughness: 0.7 });
  const light = surface(PALETTE.leaf, { roughness: 0.9 });
  const dark = surface(PALETTE.leafDark, { roughness: 0.9 });

  return group(
    block([0.03, 0.012, 0.09], pot, [-0.05, 0.006, 0], 0.004),
    block([0.03, 0.012, 0.09], pot, [0.05, 0.006, 0], 0.004),
    block([0.15, 0.045, 0.1], pot, [0, 0.0335, 0], 0.012),
    block([0.13, 0.01, 0.085], surface('#6b4a34'), [0, 0.057, 0], 0.004),
    at(cylinder(0.012, 0.018, 0.07, bark), [-0.01, 0.09, 0], [0, 0, 0.35]),
    at(cylinder(0.009, 0.012, 0.07, bark), [-0.002, 0.152, 0], [0, 0, -0.6]),
    at(cylinder(0.006, 0.008, 0.06, bark), [-0.047, 0.137, 0], [0, 0, 1.1]),
    ball(0.04, light, [0.022, 0.195, 0], [1.3, 0.55, 1.1]),
    ball(0.028, dark, [-0.058, 0.162, 0.005], [1.3, 0.55, 1.1]),
    ball(0.028, dark, [0.05, 0.165, -0.012], [1.2, 0.5, 1]),
    ball(0.026, light, [-0.012, 0.218, 0.01], [1.2, 0.55, 1]),
    ball(0.018, surface('#7fb46a', { roughness: 1 }), [0.045, 0.062, 0.02], [1.3, 0.5, 1]),
    ball(0.012, surface(PALETTE.steel, { roughness: 0.9 }), [-0.05, 0.064, 0.02]),
    contactShadow(0.2, 0.16)
  );
}

function keyboardTexture(variant: string | null) {
  return painted(`keyboard-${variant ?? 'rainbow'}`, [384, 128], (context, width, height) => {
    const columns = 15;
    const rows = 5;
    const keyWidth = width / columns;
    const keyHeight = height / rows;
    context.fillStyle = '#12141a';
    context.fillRect(0, 0, width, height);
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const progress = column / columns;
        const hue =
          variant === 'brand' ? 195 + progress * 35 : variant === 'rose' ? 310 + progress * 40 : progress * 330;
        context.fillStyle = `hsl(${hue + row * 6}, 95%, ${54 + ((row + column) % 3) * 6}%)`;
        context.fillRect(column * keyWidth + 2, row * keyHeight + 2, keyWidth - 4, keyHeight - 4);
        context.fillStyle = 'rgba(18, 20, 26, 0.8)';
        context.fillRect(column * keyWidth + 5, row * keyHeight + 5, keyWidth - 10, keyHeight - 10);
      }
    }
  });
}

function mechanicalKeyboard(variant: string | null): Group {
  const underglow = variant === 'brand' ? PALETTE.brandCyan : variant === 'rose' ? PALETTE.brandPink : '#8b5cf6';
  const keys = at(decal([0.3, 0.105], glowing(keyboardTexture(variant))), [-0.018, 0.0235, 0], [-Math.PI / 2, 0, 0]);
  const board = at(
    group(
      block([0.372, 0.006, 0.136], glow(underglow, 1.1), [0, -0.006, 0], 0.002),
      block([0.36, 0.02, 0.13], surface(PALETTE.charcoal, { roughness: 0.5 }), [0, 0.006, 0], 0.008),
      block([0.31, 0.008, 0.113], surface('#12141a', { roughness: 0.6 }), [-0.018, 0.019, 0], 0.003),
      keys,
      cylinder(0.012, 0.012, 0.014, polished(PALETTE.steel), [0.155, 0.022, -0.04])
    ),
    [0, 0.017, 0],
    [0.09, 0, 0]
  );

  return group(glowPool(underglow, 0.4, 0.2), board, contactShadow(0.4, 0.2));
}

function aquariumFish(material: Material, position: [number, number, number], heading: number): Group {
  return at(
    group(ball(0.016, material, [0, 0, 0], [1.5, 1, 0.6]), ball(0.011, material, [-0.026, 0, 0], [0.5, 1.3, 0.4])),
    position,
    [0, heading, 0]
  );
}

function miniAquarium(variant: string | null): Group {
  const frame = surface(PALETTE.charcoal, { roughness: 0.5 });
  const scales = glow(tint(variant, PALETTE.coral), 0.4, 0.5);
  const light = surface(PALETTE.leaf, { roughness: 0.9 });
  const dark = surface(PALETTE.leafDark, { roughness: 0.9 });
  const bubble = glow('#eafaff', 0.8, 0.2);

  return group(
    block([0.37, 0.03, 0.17], frame, [0, 0.015, 0], 0.008),
    block([0.33, 0.018, 0.13], surface(PALETTE.sand, { roughness: 1 }), [0, 0.039, 0], 0.006),
    ball(0.03, surface('#8d939e', { roughness: 0.9 }), [0.06, 0.055, -0.02], [1.3, 0.7, 1]),
    ball(0.014, light, [-0.12, 0.085, -0.02], [1, 3.2, 1]),
    ball(0.012, dark, [-0.09, 0.072, 0.01], [1, 2.4, 1]),
    ball(0.013, light, [0.13, 0.08, -0.01], [1, 2.8, 1]),
    aquariumFish(scales, [-0.04, 0.13, 0.02], 0),
    aquariumFish(scales, [0.09, 0.1, 0.03], Math.PI),
    aquariumFish(scales, [0.03, 0.155, -0.03], 0.4),
    ...[0.1, 0.13, 0.165].map((y, index) => ball(0.005, bubble, [-0.13 + index * 0.006, y, 0.03])),
    block([0.3, 0.004, 0.1], glow('#dff6ff', 1.2), [0, 0.188, 0], 0.0015),
    shadowless(block([0.34, 0.16, 0.14], flat('#7fd4f0', 0.32), [0, 0.11, 0], 0.006)),
    block([0.37, 0.02, 0.17], frame, [0, 0.2, 0], 0.008),
    contactShadow(0.44, 0.22)
  );
}

function espressoMachine(variant: string | null): Group {
  const shell = surface(tint(variant, PALETTE.steel), { roughness: 0.35, metalness: 0.35 });
  const chrome = polished(PALETTE.steel);
  const dark = surface(PALETTE.charcoal, { roughness: 0.6 });
  const porcelain = surface(PALETTE.white, { roughness: 0.4 });
  const dial = surface(PALETTE.paper, { roughness: 0.5 });
  const buttons = [PALETTE.brandCyan, PALETTE.mustard, PALETTE.brandPink].map((color, index) =>
    ball(0.009, glow(color, 1), [0.02 + index * 0.038, 0.3, 0.172])
  );

  return group(
    block([0.32, 0.03, 0.36], dark, [0, 0.015, 0], 0.01),
    block([0.3, 0.3, 0.2], shell, [0, 0.18, -0.07], 0.025),
    block([0.3, 0.09, 0.34], shell, [0, 0.3, 0], 0.025),
    block([0.26, 0.008, 0.26], chrome, [0, 0.348, 0], 0.003),
    block([0.24, 0.008, 0.12], chrome, [0, 0.034, 0.1], 0.003),
    cylinder(0.04, 0.04, 0.03, chrome, [0, 0.24, 0.09]),
    cylinder(0.034, 0.028, 0.025, chrome, [0, 0.213, 0.09]),
    at(cylinder(0.009, 0.009, 0.07, dark), [0, 0.213, 0.155], [Math.PI / 2, 0, 0]),
    cylinder(0.03, 0.022, 0.045, porcelain, [0, 0.0605, 0.09]),
    cylinder(0.026, 0.026, 0.004, surface('#4a2c1a', { roughness: 0.4 }), [0, 0.082, 0.09]),
    at(cylinder(0.005, 0.005, 0.14, chrome), [0.125, 0.19, 0.1], [0.25, 0, 0]),
    at(cylinder(0.026, 0.026, 0.008, dial), [-0.08, 0.3, 0.172], [Math.PI / 2, 0, 0]),
    at(block([0.004, 0.02, 0.003], surface(PALETTE.brandPink), [0, 0, 0], 0.001), [-0.076, 0.305, 0.177], [0, 0, -0.6]),
    ...buttons,
    cylinder(0.026, 0.02, 0.04, porcelain, [-0.06, 0.372, -0.06]),
    cylinder(0.026, 0.02, 0.04, porcelain, [0.06, 0.372, -0.06]),
    contactShadow(0.46, 0.46)
  );
}

function crystalShard(material: Material, radius: number, height: number): Group {
  return group(
    cylinder(radius * 0.75, radius, height, material, [0, height / 2, 0], 6),
    cylinder(0.002, radius * 0.75, height * 0.3, material, [0, height * 1.15, 0], 6)
  );
}

function crystalAward(variant: string | null): Group {
  const color = tint(variant, '#4a9bd8');
  const crystal = surface(color, { emissive: color, emissiveIntensity: 0.75, roughness: 0.15 });

  return group(
    glowPool(color, 0.2, 0.2),
    block([0.12, 0.03, 0.12], surface(PALETTE.charcoal, { roughness: 0.4 }), [0, 0.015, 0], 0.008),
    block([0.1, 0.008, 0.1], polished(PALETTE.gold), [0, 0.034, 0], 0.003),
    at(crystalShard(crystal, 0.04, 0.15), [0, 0.038, 0], [0, 0.4, 0]),
    at(crystalShard(crystal, 0.02, 0.06), [-0.036, 0.038, 0.02], [0, 0, 0.3]),
    at(crystalShard(crystal, 0.018, 0.05), [0.036, 0.038, -0.01], [0, 0, -0.3]),
    contactShadow(0.18, 0.18)
  );
}

function goldGlobe(variant: string | null): Group {
  const tone = tint(variant, PALETTE.gold);
  const metal = surface(tone, { roughness: 0.25, metalness: 0.55, emissive: tone, emissiveIntensity: 0.18 });
  const land = polished(variant === 'platinum' ? '#9aa3b2' : '#b8862b');
  const gem = glow(PALETTE.brandCyan, 1.1, 0.2);
  const gems = [-0.12, 0.12].flatMap((x) => [-0.12, 0.12].map((z) => ball(0.012, gem, [x, 0.038, z])));
  const globe = at(
    group(
      ball(0.125, metal),
      ball(0.055, land, [0.065, 0.055, 0.085], [1.2, 1, 0.5]),
      ball(0.048, land, [-0.085, -0.02, 0.075], [1, 1.4, 0.5]),
      ball(0.04, land, [0.02, -0.055, -0.105], [1.5, 1, 0.5]),
      ball(0.04, land, [-0.05, 0.07, -0.08], [1.3, 1, 0.5])
    ),
    [0, 0.29, 0],
    [0, 0, 0.35]
  );

  return group(
    glowPool(tone, 0.4, 0.4),
    block([0.3, 0.035, 0.3], surface(PALETTE.charcoal, { roughness: 0.4 }), [0, 0.0175, 0], 0.012),
    ...gems,
    cylinder(0.11, 0.13, 0.03, metal, [0, 0.05, 0]),
    cylinder(0.014, 0.02, 0.09, metal, [0, 0.11, 0]),
    at(ring(0.145, 0.008, metal, [0, 0, 0], Math.PI), [0, 0.29, 0], [0, 0, -1.2]),
    at(ring(0.175, 0.005, glow('#fff1c9', 0.9, 0.3)), [0, 0.29, 0], [1.25, 0.3, 0]),
    globe,
    contactShadow(0.44, 0.44)
  );
}

function championTrophy(): Group {
  const gold = surface(PALETTE.gold, {
    roughness: 0.25,
    metalness: 0.55,
    emissive: PALETTE.gold,
    emissiveIntensity: 0.2
  });

  return group(
    glowPool(PALETTE.gold, 0.2, 0.2),
    block([0.11, 0.035, 0.11], surface(PALETTE.walnut, { roughness: 0.5 }), [0, 0.0175, 0], 0.008),
    block([0.07, 0.02, 0.004], gold, [0, 0.018, 0.056], 0.0015),
    cylinder(0.03, 0.04, 0.02, gold, [0, 0.045, 0]),
    cylinder(0.01, 0.014, 0.06, gold, [0, 0.085, 0]),
    cylinder(0.055, 0.022, 0.09, gold, [0, 0.16, 0]),
    at(ring(0.03, 0.006, gold, [0, 0, 0], Math.PI), [0.05, 0.165, 0], [0, 0, -Math.PI / 2]),
    at(ring(0.03, 0.006, gold, [0, 0, 0], Math.PI), [-0.05, 0.165, 0], [0, 0, Math.PI / 2]),
    at(ring(0.056, 0.005, gold), [0, 0.205, 0], [Math.PI / 2, 0, 0]),
    ball(0.016, glow('#fff1c9', 1.1, 0.2), [0, 0.222, 0]),
    contactShadow(0.18, 0.18)
  );
}

function floatingShelf(variant: string | null): Group {
  const wood = surface(tint(variant, PALETTE.oak), { roughness: 0.6 });
  const bracket = surface(PALETTE.graphite, { roughness: 0.5 });
  const books = [
    [PALETTE.coral, 0.02, 0.16, 0],
    [PALETTE.brandNavy, 0.056, 0.14, 0],
    [PALETTE.mustard, 0.102, 0.15, -0.2]
  ].map(([color, x, height, lean]) =>
    at(
      block([0.032, height as number, 0.11], surface(color as string, { roughness: 0.85 }), [0, 0, 0], 0.005),
      [x as number, -0.105 + (height as number) / 2, 0.085],
      [0, 0, lean as number]
    )
  );

  return group(
    block([0.74, 0.03, 0.17], wood, [0, -0.12, 0.085], 0.008),
    block([0.03, 0.05, 0.12], bracket, [-0.28, -0.16, 0.06], 0.006),
    block([0.03, 0.05, 0.12], bracket, [0.28, -0.16, 0.06], 0.006),
    cylinder(0.055, 0.042, 0.08, surface(PALETTE.white, { roughness: 0.5 }), [-0.24, -0.065, 0.09]),
    at(leafCluster(0.05, 0.09), [-0.24, -0.03, 0.09]),
    ball(0.026, surface(PALETTE.leafDark, { roughness: 0.9 }), [-0.3, -0.125, 0.165], [1, 1.4, 0.7]),
    ball(0.022, surface(PALETTE.leaf, { roughness: 0.9 }), [-0.31, -0.165, 0.165], [1, 1.4, 0.7]),
    ...books,
    cylinder(0.035, 0.028, 0.045, surface(PALETTE.terracotta), [0.17, -0.0825, 0.1]),
    ball(0.03, surface('#7dbb8a', { roughness: 0.9 }), [0.17, -0.05, 0.1], [1, 0.8, 1]),
    cylinder(0.028, 0.028, 0.06, surface(PALETTE.cream, { roughness: 0.6 }), [0.27, -0.075, 0.09]),
    ball(0.01, glow('#ffd98a', 1.2), [0.27, -0.034, 0.09], [1, 1.6, 1])
  );
}

const MAP_CONTINENTS: [number, number][][] = [
  [
    [0.08, 0.2],
    [0.2, 0.14],
    [0.3, 0.18],
    [0.27, 0.32],
    [0.22, 0.42],
    [0.19, 0.5],
    [0.15, 0.42],
    [0.1, 0.34]
  ],
  [
    [0.22, 0.52],
    [0.29, 0.56],
    [0.31, 0.68],
    [0.26, 0.88],
    [0.23, 0.78],
    [0.2, 0.62]
  ],
  [
    [0.44, 0.2],
    [0.54, 0.16],
    [0.56, 0.28],
    [0.5, 0.34],
    [0.44, 0.32]
  ],
  [
    [0.45, 0.38],
    [0.55, 0.36],
    [0.6, 0.5],
    [0.55, 0.72],
    [0.51, 0.78],
    [0.48, 0.62],
    [0.43, 0.5]
  ],
  [
    [0.57, 0.16],
    [0.75, 0.12],
    [0.9, 0.18],
    [0.88, 0.3],
    [0.8, 0.42],
    [0.74, 0.5],
    [0.68, 0.42],
    [0.62, 0.44],
    [0.58, 0.32]
  ],
  [
    [0.8, 0.64],
    [0.89, 0.62],
    [0.91, 0.74],
    [0.83, 0.78],
    [0.79, 0.72]
  ],
  [
    [0.33, 0.1],
    [0.39, 0.09],
    [0.38, 0.18],
    [0.34, 0.17]
  ]
];

const MAP_PINS: [number, number][] = [
  [0.775, 0.47],
  [0.47, 0.25],
  [0.25, 0.3],
  [0.85, 0.7],
  [0.27, 0.68]
];

const MAP_SCHEMES: Record<string, { sea: string; land: string; grid: string; frame: string }> = {
  ocean: { sea: '#dceefb', land: '#4a9bd8', grid: 'rgba(30, 43, 78, 0.14)', frame: PALETTE.walnut },
  vintage: { sea: '#f1e2c2', land: '#b98f61', grid: 'rgba(90, 60, 30, 0.18)', frame: PALETTE.oakDark },
  black: { sea: '#1a1d24', land: PALETTE.gold, grid: 'rgba(232, 185, 60, 0.16)', frame: PALETTE.charcoal }
};

function worldMapTexture(schemeKey: string) {
  const scheme = MAP_SCHEMES[schemeKey];

  return painted(`world-map-${schemeKey}`, [512, 312], (context, width, height) => {
    context.fillStyle = scheme.sea;
    context.fillRect(0, 0, width, height);
    context.strokeStyle = scheme.grid;
    context.lineWidth = 1;
    for (let line = 1; line < 12; line += 1) {
      context.beginPath();
      context.moveTo((line / 12) * width, 0);
      context.lineTo((line / 12) * width, height);
      context.moveTo(0, (line / 12) * height);
      context.lineTo(width, (line / 12) * height);
      context.stroke();
    }

    context.fillStyle = scheme.land;
    context.strokeStyle = scheme.land;
    context.lineWidth = 14;
    context.lineJoin = 'round';
    for (const outline of MAP_CONTINENTS) {
      context.beginPath();
      outline.forEach(([u, v]) => context.lineTo(u * width, v * height));
      context.closePath();
      context.fill();
      context.stroke();
    }

    const [homeU, homeV] = MAP_PINS[0];
    context.strokeStyle = PALETTE.brandPink;
    context.lineWidth = 2.5;
    context.setLineDash([7, 6]);
    for (const [u, v] of MAP_PINS.slice(1)) {
      context.beginPath();
      context.moveTo(homeU * width, homeV * height);
      context.quadraticCurveTo(((homeU + u) / 2) * width, (Math.min(homeV, v) - 0.2) * height, u * width, v * height);
      context.stroke();
    }
  });
}

function worldMap(variant: string | null): Group {
  const schemeKey = variant && MAP_SCHEMES[variant] ? variant : 'ocean';
  const pin = glow(PALETTE.brandPink, 1, 0.3);
  const pins = MAP_PINS.map(([u, v]) => ball(0.014, pin, [(u - 0.5) * 1.08, (0.5 - v) * 0.66, 0.036]));

  return group(
    block([1.14, 0.72, 0.03], surface(MAP_SCHEMES[schemeKey].frame, { roughness: 0.6 }), [0, 0, 0.015], 0.012),
    decal([1.08, 0.66], paintedSurface(worldMapTexture(schemeKey)), [0, 0, 0.031]),
    ...pins
  );
}

const HEX_LIGHT_TONES: Record<string, string[]> = {
  brand: ['#ffffff', PALETTE.brandBlue, PALETTE.brandCyan, '#7aa8ff', PALETTE.brandBlue, '#9be7f7', PALETTE.brandCyan],
  sunset: ['#fff1c9', PALETTE.brandPink, PALETTE.coral, PALETTE.mustard, '#ff7fb0', '#ffb36b', PALETTE.brandPink],
  aurora: ['#eafff4', '#3ddc97', PALETTE.teal, '#8b5cf6', '#5fe1ff', '#3ddc97', '#b79bff']
};

function hexLights(variant: string | null): Group {
  const tones = HEX_LIGHT_TONES[variant ?? 'brand'] ?? HEX_LIGHT_TONES.brand;
  const backing = surface(PALETTE.white, { roughness: 0.6 });
  const spacing = 0.215;
  const panels = tones.flatMap((tone, index) => {
    const angle = ((index - 1) / 6) * Math.PI * 2;
    const x = index ? Math.cos(angle) * spacing : 0;
    const y = index ? Math.sin(angle) * spacing : 0;

    return [
      at(cylinder(0.122, 0.122, 0.02, backing, [0, 0, 0], 6), [x, y, 0.01], [Math.PI / 2, 0, 0]),
      at(cylinder(0.11, 0.11, 0.012, glow(tone, 1, 0.5), [0, 0, 0], 6), [x, y, 0.026], [Math.PI / 2, 0, 0])
    ];
  });

  return group(at(halo(tones[1], [0.8, 0.8]), [0, 0, 0.003]), ...panels);
}

const NEON_TONES: Record<string, [string, string]> = {
  brand: [PALETTE.brandCyan, PALETTE.brandPink],
  rose: ['#ff5fa2', '#8b5cf6'],
  sunny: ['#ffd23f', PALETTE.brandCyan]
};

function neonTexture(toneKey: string) {
  const [tube, trim] = NEON_TONES[toneKey];

  return painted(`neon-${toneKey}`, [512, 208], (context, width, height) => {
    context.fillStyle = '#15171d';
    context.fillRect(0, 0, width, height);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = 'bold 84px sans-serif';
    context.lineJoin = 'round';
    context.shadowColor = tube;
    context.shadowBlur = 26;
    context.strokeStyle = tube;
    context.lineWidth = 7;
    context.strokeText('LEVEL UP', width / 2, height * 0.44, width * 0.84);
    context.strokeText('LEVEL UP', width / 2, height * 0.44, width * 0.84);
    context.shadowBlur = 0;
    context.strokeStyle = '#ffffff';
    context.lineWidth = 2;
    context.strokeText('LEVEL UP', width / 2, height * 0.44, width * 0.84);
    context.shadowColor = trim;
    context.shadowBlur = 18;
    context.strokeStyle = trim;
    context.lineWidth = 5;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(width * 0.2, height * 0.8);
    context.lineTo(width * 0.42, height * 0.8);
    context.moveTo(width * 0.58, height * 0.8);
    context.lineTo(width * 0.8, height * 0.8);
    context.stroke();
    starPath(context, width / 2, height * 0.8, 16);
    context.stroke();
  });
}

function neonSign(variant: string | null): Group {
  const toneKey = variant && NEON_TONES[variant] ? variant : 'brand';
  const [tube, trim] = NEON_TONES[toneKey];
  const border = glow(trim, 1.2, 0.3);

  return group(
    at(halo(tube, [0.8, 0.4]), [0, 0, 0.003]),
    block([0.76, 0.34, 0.02], surface('#15171d', { roughness: 0.6 }), [0, 0, 0.012], 0.008),
    decal([0.72, 0.3], glowing(neonTexture(toneKey)), [0, 0, 0.0225]),
    block([0.72, 0.012, 0.012], border, [0, 0.156, 0.03], 0.005),
    block([0.72, 0.012, 0.012], border, [0, -0.156, 0.03], 0.005),
    block([0.012, 0.32, 0.012], border, [-0.362, 0, 0.03], 0.005),
    block([0.012, 0.32, 0.012], border, [0.362, 0, 0.03], 0.005)
  );
}

function dashboardTexture(isLight: boolean) {
  const ink = isLight ? PALETTE.brandNavy : '#ffffff';
  const card = isLight ? '#ffffff' : '#18223d';
  const accents = [PALETTE.brandCyan, PALETTE.mustard, PALETTE.brandPink];

  return painted(`dashboard-${isLight ? 'light' : 'dark'}`, [512, 296], (context, width, height) => {
    context.fillStyle = isLight ? '#eef3fb' : '#0d1426';
    context.fillRect(0, 0, width, height);
    context.fillStyle = PALETTE.brandBlue;
    context.fillRect(0, 0, width, 34);
    context.fillStyle = '#ffffff';
    context.font = 'bold 20px sans-serif';
    context.textBaseline = 'middle';
    context.fillText('MP', 16, 18);
    accents.forEach((color, index) => {
      context.fillStyle = color;
      context.beginPath();
      context.arc(width - 24 - index * 22, 17, 6, 0, Math.PI * 2);
      context.fill();
    });

    ['98%', '1,240', 'A+'].forEach((figure, index) => {
      const left = 16 + index * 164;
      context.fillStyle = card;
      context.fillRect(left, 48, 152, 70);
      context.fillStyle = accents[index];
      context.fillRect(left, 48, 6, 70);
      context.fillStyle = ink;
      context.font = 'bold 34px sans-serif';
      context.fillText(figure, left + 20, 86);
    });

    context.fillStyle = card;
    context.fillRect(16, 132, 300, 148);
    context.fillRect(332, 132, 164, 148);
    [0.35, 0.5, 0.42, 0.68, 0.6, 0.82, 0.95].forEach((level, index) => {
      const bar = context.createLinearGradient(0, 270 - level * 120, 0, 270);
      bar.addColorStop(0, PALETTE.brandCyan);
      bar.addColorStop(1, PALETTE.brandBlue);
      context.fillStyle = bar;
      context.fillRect(34 + index * 39, 270 - level * 120, 26, level * 120);
    });
    context.strokeStyle = PALETTE.brandPink;
    context.lineWidth = 4;
    context.lineJoin = 'round';
    context.beginPath();
    [0.3, 0.44, 0.4, 0.6, 0.56, 0.78, 0.9].forEach((level, index) => {
      context.lineTo(47 + index * 39, 262 - level * 120);
    });
    context.stroke();

    context.lineWidth = 20;
    context.strokeStyle = isLight ? '#dbe4f3' : '#26345c';
    context.beginPath();
    context.arc(414, 206, 46, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = PALETTE.brandCyan;
    context.beginPath();
    context.arc(414, 206, 46, -Math.PI / 2, Math.PI * 0.95);
    context.stroke();
    context.fillStyle = ink;
    context.font = 'bold 24px sans-serif';
    context.textAlign = 'center';
    context.fillText('72', 414, 208);
  });
}

function wallDashboard(variant: string | null): Group {
  const body = surface(PALETTE.charcoal, { roughness: 0.4 });

  return group(
    at(halo(PALETTE.brandCyan, [1.2, 0.8]), [0, 0, 0.003]),
    block([1.14, 0.68, 0.04], body, [0, 0.02, 0.02], 0.012),
    decal([1.08, 0.62], glowing(dashboardTexture(variant === 'white')), [0, 0.02, 0.041]),
    block([0.5, 0.03, 0.05], surface(PALETTE.graphite, { roughness: 0.6 }), [0, -0.35, 0.03], 0.01),
    ball(0.008, glow(PALETTE.brandCyan, 1.2), [0.54, -0.306, 0.04])
  );
}

function swordHilt(grip: Material, fitting: Material): Group {
  const alongBlade: [number, number, number] = [0, 0, Math.PI / 2];

  return group(
    at(cylinder(0.036, 0.036, 0.008, fitting), [0, 0, 0], alongBlade),
    at(cylinder(0.014, 0.015, 0.2, grip), [-0.105, 0, 0], alongBlade),
    at(cylinder(0.0165, 0.0165, 0.012, fitting), [-0.07, 0, 0], alongBlade),
    at(cylinder(0.0165, 0.0165, 0.012, fitting), [-0.14, 0, 0], alongBlade),
    at(cylinder(0.017, 0.017, 0.014, fitting), [-0.21, 0, 0], alongBlade)
  );
}

function katanaDisplay(variant: string | null): Group {
  const lacquer = surface(tint(variant, PALETTE.charcoal), { roughness: 0.3 });
  const stand = surface(PALETTE.walnut, { roughness: 0.5 });
  const fitting = surface(PALETTE.gold, {
    roughness: 0.3,
    metalness: 0.5,
    emissive: PALETTE.gold,
    emissiveIntensity: 0.15
  });
  const grip = surface(PALETTE.brandNavy, { roughness: 0.8 });
  const edge = surface('#e6edf5', { roughness: 0.15, metalness: 0.6, emissive: '#9fdcff', emissiveIntensity: 0.35 });
  const hooks = [-0.2, 0.34].flatMap((x) =>
    [0.066, -0.094].map((y) => block([0.03, 0.022, 0.09], fitting, [x, y, 0.06], 0.006))
  );

  return group(
    at(halo('#9fdcff', [1.16, 0.4]), [0, 0, 0.003]),
    block([0.05, 0.36, 0.03], stand, [-0.2, 0, 0.015], 0.008),
    block([0.05, 0.36, 0.03], stand, [0.34, 0, 0.015], 0.008),
    block([0.66, 0.03, 0.02], stand, [0.07, -0.165, 0.012], 0.006),
    at(cylinder(0.055, 0.055, 0.012, fitting), [0.07, 0.01, 0.006], [Math.PI / 2, 0, 0]),
    at(cylinder(0.036, 0.036, 0.014, lacquer), [0.07, 0.01, 0.007], [Math.PI / 2, 0, 0]),
    block([0.8, 0.008, 0.008], glow('#9fdcff', 1.2), [0.1, 0.09, 0.034], 0.003),
    ...hooks,
    at(swordHilt(grip, fitting), [-0.29, 0.09, 0.085]),
    block([0.78, 0.026, 0.006], edge, [0.1, 0.09, 0.085], 0.002),
    at(swordHilt(grip, fitting), [-0.29, -0.07, 0.085]),
    at(cylinder(0.017, 0.014, 0.74, lacquer), [0.084, -0.07, 0.085], [0, 0, Math.PI / 2]),
    at(cylinder(0.0155, 0.0155, 0.03, fitting), [0.455, -0.07, 0.085], [0, 0, Math.PI / 2]),
    ball(0.016, surface(PALETTE.brandPink, { roughness: 0.6 }), [-0.24, -0.11, 0.085], [0.8, 1.6, 0.8])
  );
}

function risingStarPlaque(): Group {
  const texture = painted('rising-star-plaque', [144, 176], (context, width, height) => {
    const sheen = context.createLinearGradient(0, 0, width, height);
    sheen.addColorStop(0, '#f2f5f9');
    sheen.addColorStop(1, '#c3cad6');
    context.fillStyle = sheen;
    context.fillRect(0, 0, width, height);
    context.fillStyle = PALETTE.gold;
    starPath(context, width / 2, 62, 44);
    context.fill();
    context.fillStyle = PALETTE.brandNavy;
    context.font = 'bold 34px sans-serif';
    context.textAlign = 'center';
    context.fillText('LV 12', width / 2, 148);
  });
  const rivet = polished(PALETTE.gold);

  return group(
    block([0.3, 0.36, 0.025], surface(PALETTE.walnut, { roughness: 0.5 }), [0, 0, 0.0125], 0.03),
    block([0.24, 0.3, 0.01], polished(PALETTE.steel), [0, 0, 0.03], 0.02),
    decal([0.2, 0.245], paintedSurface(texture, 0.4), [0, 0, 0.0355]),
    ...[-0.105, 0.105].flatMap((x) => [-0.135, 0.135].map((y) => ball(0.008, rivet, [x, y, 0.035])))
  );
}

function catBed(variant: string | null): Group {
  const fabric = surface(tint(variant, PALETTE.sand), { roughness: 1 });
  const fur = surface('#e59a4c', { roughness: 1 });
  const stripe = surface('#c97a30', { roughness: 1 });
  const closedEye = surface(PALETTE.charcoal, { roughness: 0.8 });

  return group(
    cylinder(0.27, 0.27, 0.07, surface(PALETTE.cream, { roughness: 1 }), [0, 0.05, 0], 36),
    at(ring(0.27, 0.085, fabric), [0, 0.085, 0], [Math.PI / 2, 0, 0]),
    ball(0.17, fur, [-0.02, 0.15, 0], [1.15, 0.55, 0.9]),
    ball(0.1, fur, [-0.12, 0.16, -0.02], [1, 0.8, 1]),
    ball(0.05, stripe, [-0.06, 0.236, 0], [0.35, 0.2, 1.6]),
    ball(0.05, stripe, [0.01, 0.238, 0], [0.35, 0.2, 1.6]),
    at(ring(0.165, 0.022, stripe, [0, 0, 0], Math.PI * 0.8), [-0.02, 0.115, 0], [Math.PI / 2, 0, 0]),
    ball(0.08, fur, [0.14, 0.17, 0.07], [1, 0.85, 1]),
    cylinder(0.001, 0.026, 0.045, stripe, [0.112, 0.245, 0.085]),
    cylinder(0.001, 0.026, 0.045, stripe, [0.17, 0.243, 0.062]),
    block([0.022, 0.004, 0.004], closedEye, [0.116, 0.18, 0.146], 0.0015),
    block([0.022, 0.004, 0.004], closedEye, [0.166, 0.18, 0.142], 0.0015),
    ball(0.008, surface(PALETTE.rose), [0.142, 0.163, 0.15]),
    contactShadow(0.9, 0.9)
  );
}

function monstera(variant: string | null): Group {
  const stem = surface(PALETTE.leafDark, { roughness: 0.9 });
  const leaf = surface(PALETTE.leaf, { roughness: 0.8 });
  const fronds = [0, 1, 2, 3, 4, 5, 6].map((index) => {
    const angle = (index / 7) * Math.PI * 2 + 0.3;
    const height = 0.35 + (index % 4) * 0.17;
    const reach = 0.12 + (index % 3) * 0.05;
    const lean = Math.atan(reach / height);

    return group(
      at(
        cylinder(0.009, 0.012, height, stem),
        [Math.cos(angle) * reach * 0.5, 0.36 + height / 2, Math.sin(angle) * reach * 0.5],
        [Math.sin(angle) * lean, 0, -Math.cos(angle) * lean]
      ),
      at(
        ball(0.11, index % 2 ? stem : leaf, [0, 0, 0], [1, 0.1, 1.25]),
        [Math.cos(angle) * (reach + 0.04), 0.37 + height, Math.sin(angle) * (reach + 0.04)],
        [0.55, -angle + Math.PI / 2, 0]
      )
    );
  });

  return group(
    cylinder(0.2, 0.15, 0.36, surface(tint(variant, PALETTE.terracotta), { roughness: 0.8 }), [0, 0.18, 0]),
    cylinder(0.185, 0.185, 0.02, surface('#6b4a34'), [0, 0.355, 0]),
    cylinder(0.025, 0.025, 0.7, surface(PALETTE.walnut, { roughness: 1 }), [0, 0.7, 0]),
    ...fronds,
    contactShadow(0.8, 0.8)
  );
}

function miniFridge(variant: string | null): Group {
  const shell = surface(tint(variant, PALETTE.white), { roughness: 0.35 });
  const chrome = polished(PALETTE.steel);
  const feet = [-0.13, 0.13].flatMap((x) =>
    [-0.13, 0.11].map((z) => cylinder(0.02, 0.02, 0.03, surface(PALETTE.charcoal), [x, 0.015, z]))
  );

  return group(
    ...feet,
    block([0.36, 0.7, 0.3], shell, [0, 0.38, -0.03], 0.03),
    block([0.36, 0.7, 0.05], shell, [0, 0.38, 0.15], 0.02),
    block([0.022, 0.24, 0.022], chrome, [-0.13, 0.5, 0.186], 0.008),
    block([0.07, 0.022, 0.004], chrome, [0.09, 0.67, 0.176], 0.0015),
    block([0.3, 0.008, 0.01], glow(PALETTE.brandCyan, 1.1), [0, 0.034, 0.165], 0.003),
    block([0.06, 0.07, 0.003], surface(PALETTE.paper), [0.07, 0.45, 0.1765], 0.001),
    block([0.03, 0.03, 0.004], surface(PALETTE.brandPink), [0.07, 0.49, 0.178], 0.0015),
    block([0.03, 0.03, 0.004], surface(PALETTE.mustard), [0, 0.3, 0.177], 0.0015),
    cylinder(0.03, 0.03, 0.1, surface(PALETTE.coral, { roughness: 0.4 }), [-0.09, 0.78, -0.04]),
    cylinder(0.03, 0.03, 0.1, surface(PALETTE.brandCyan, { roughness: 0.4 }), [-0.02, 0.78, -0.08]),
    cylinder(0.045, 0.035, 0.06, surface(PALETTE.terracotta), [0.09, 0.76, -0.03]),
    ball(0.045, surface(PALETTE.leaf, { roughness: 0.9 }), [0.09, 0.82, -0.03], [1, 0.9, 1]),
    contactShadow(0.5, 0.5)
  );
}

function guitarStand(variant: string | null): Group {
  const finish = surface(tint(variant, PALETTE.coral), { roughness: 0.25 });
  const dark = surface(PALETTE.charcoal, { roughness: 0.6 });
  const chrome = polished(PALETTE.steel);
  const knob = polished(PALETTE.gold);
  const guitar = at(
    group(
      ball(0.16, finish, [0, 0.16, 0], [1, 1, 0.16]),
      ball(0.12, finish, [0, 0.34, 0], [1, 1, 0.2]),
      ball(0.075, surface(PALETTE.white, { roughness: 0.4 }), [0.03, 0.2, 0.02], [1, 1.4, 0.1]),
      block([0.09, 0.022, 0.012], dark, [0, 0.3, 0.026], 0.004),
      block([0.09, 0.022, 0.012], dark, [0, 0.21, 0.028], 0.004),
      block([0.08, 0.018, 0.014], chrome, [0, 0.13, 0.028], 0.004),
      block([0.045, 0.52, 0.022], surface(PALETTE.walnut, { roughness: 0.5 }), [0, 0.66, 0.012], 0.008),
      block([0.036, 0.5, 0.004], dark, [0, 0.66, 0.025], 0.0015),
      block([0.07, 0.13, 0.02], finish, [0, 0.975, 0.008], 0.008),
      block([0.095, 0.012, 0.012], chrome, [0, 0.95, 0.008], 0.004),
      block([0.095, 0.012, 0.012], chrome, [0, 1, 0.008], 0.004),
      block([0.022, 0.82, 0.002], glow('#dfe3ea', 0.3, 0.2), [0, 0.54, 0.03], 0.0005),
      at(cylinder(0.012, 0.012, 0.01, knob), [0.09, 0.1, 0.027], [Math.PI / 2, 0, 0]),
      at(cylinder(0.012, 0.012, 0.01, knob), [0.11, 0.15, 0.025], [Math.PI / 2, 0, 0])
    ),
    [0, 0.08, 0.03],
    [-0.16, 0, 0]
  );

  return group(
    block([0.3, 0.025, 0.05], dark, [0, 0.0125, 0.1], 0.01),
    block([0.05, 0.025, 0.3], dark, [0, 0.0125, -0.02], 0.01),
    at(cylinder(0.012, 0.012, 0.74, chrome), [0, 0.38, -0.07], [-0.16, 0, 0]),
    block([0.03, 0.02, 0.09], dark, [-0.07, 0.07, 0.04], 0.006),
    block([0.03, 0.02, 0.09], dark, [0.07, 0.07, 0.04], 0.006),
    block([0.09, 0.02, 0.05], dark, [0, 0.74, -0.1], 0.006),
    guitar,
    contactShadow(0.5, 0.5)
  );
}

function telescope(variant: string | null): Group {
  const tube = surface(tint(variant, PALETTE.white), { roughness: 0.3 });
  const dark = surface(PALETTE.charcoal, { roughness: 0.5 });
  const brass = polished(PALETTE.gold);
  const legs = [0, 1, 2].map((index) =>
    at(
      group(
        at(cylinder(0.014, 0.018, 0.9, dark), [0.15, 0.432, 0], [0, 0, 0.339]),
        ball(0.025, dark, [0.3, 0.018, 0], [1, 0.6, 1])
      ),
      [0, 0, 0],
      [0, (index / 3) * Math.PI * 2 + 0.5, 0]
    )
  );
  const scope = at(
    group(
      cylinder(0.06, 0.055, 0.62, tube, [0, 0.05, 0]),
      cylinder(0.068, 0.068, 0.07, dark, [0, 0.38, 0]),
      cylinder(0.058, 0.058, 0.006, glow('#8fdcff', 0.8, 0.1), [0, 0.417, 0]),
      ...[0.3, -0.1, -0.24].map((y) => cylinder(0.063, 0.063, 0.02, brass, [0, y, 0])),
      cylinder(0.022, 0.028, 0.09, dark, [0, -0.3, 0]),
      cylinder(0.016, 0.016, 0.2, brass, [0, 0.1, 0.08])
    ),
    [0, 0.98, 0],
    [0, 0, -0.95]
  );

  return group(
    ...legs,
    cylinder(0.045, 0.05, 0.07, dark, [0, 0.86, 0]),
    ball(0.04, brass, [0, 0.92, 0]),
    scope,
    contactShadow(0.8, 0.8)
  );
}

function arcadeScreenTexture() {
  return painted('arcade-screen', [256, 208], (context, width, height) => {
    context.fillStyle = '#05060f';
    context.fillRect(0, 0, width, height);
    context.fillStyle = 'rgba(255, 255, 255, 0.7)';
    for (let star = 0; star < 26; star += 1) {
      context.fillRect((star * 97) % width, (star * 53) % height, 2, 2);
    }

    ['#7cff6b', '#ff5fa2', '#5fe1ff'].forEach((color, row) => {
      context.fillStyle = color;
      for (let column = 0; column < 6; column += 1) {
        const left = 34 + column * 34;
        const top = 44 + row * 30;
        context.fillRect(left, top, 20, 10);
        context.fillRect(left + 4, top - 5, 12, 5);
        context.fillRect(left, top + 10, 5, 5);
        context.fillRect(left + 15, top + 10, 5, 5);
      }
    });
    context.fillStyle = PALETTE.mustard;
    context.fillRect(112, 178, 32, 10);
    context.fillRect(124, 168, 8, 10);
    context.fillStyle = '#ffffff';
    context.fillRect(127, 136, 3, 22);
    context.font = 'bold 16px monospace';
    context.fillText('HI 99990', 12, 22);
    context.textAlign = 'right';
    context.fillText('1UP', width - 12, 22);
  });
}

function arcadeMarqueeTexture(key: string, shell: string, accent: string) {
  return painted(`arcade-marquee-${key}`, [256, 60], (context, width, height) => {
    const backdrop = context.createLinearGradient(0, 0, width, 0);
    backdrop.addColorStop(0, accent);
    backdrop.addColorStop(1, shell);
    context.fillStyle = backdrop;
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#ffffff';
    context.shadowColor = '#ffffff';
    context.shadowBlur = 10;
    context.font = 'bold 38px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('MP ARCADE', width / 2, height / 2 + 2, width * 0.9);
  });
}

function arcadeCabinet(variant: string | null): Group {
  const shellColor = tint(variant, PALETTE.brandBlue);
  const accent = variant === 'crimson' ? PALETTE.mustard : variant === 'violet' ? PALETTE.brandCyan : PALETTE.brandPink;
  const shell = surface(shellColor, { roughness: 0.45 });
  const dark = surface('#15171d', { roughness: 0.6 });
  const trim = glow(accent, 1.2, 0.3);
  const marquee = glowing(arcadeMarqueeTexture(variant ?? 'brand', shellColor, accent));
  const buttons = ['#ff4d4d', '#ffd23f', '#3ddc97', '#5fe1ff'].map((color, index) =>
    cylinder(0.02, 0.02, 0.012, glow(color, 0.9, 0.3), [0.02 + index * 0.06, 0.031, index % 2 ? -0.02 : 0.03])
  );
  const deck = at(
    group(
      block([0.57, 0.05, 0.26], dark, [0, 0, 0], 0.01),
      cylinder(0.008, 0.008, 0.07, polished(PALETTE.steel), [-0.15, 0.06, 0]),
      ball(0.024, glow('#ff4d4d', 0.6, 0.3), [-0.15, 0.105, 0]),
      ...buttons
    ),
    [0, 0.82, 0.16],
    [0.18, 0, 0]
  );
  const screen = at(
    group(
      block([0.53, 0.46, 0.03], dark, [0, 0, 0], 0.01),
      decal([0.46, 0.38], glowing(arcadeScreenTexture()), [0, 0, 0.0165])
    ),
    [0, 1.2, 0.07],
    [-0.2, 0, 0]
  );

  return group(
    glowPool(accent, 0.8, 0.8),
    block([0.035, 1.62, 0.6], dark, [-0.3, 0.81, 0], 0.015),
    block([0.035, 1.62, 0.6], dark, [0.3, 0.81, 0], 0.015),
    block([0.012, 1.5, 0.012], trim, [-0.322, 0.8, 0.29], 0.005),
    block([0.012, 1.5, 0.012], trim, [0.322, 0.8, 0.29], 0.005),
    block([0.57, 0.78, 0.52], shell, [0, 0.39, 0], 0.01),
    block([0.57, 0.84, 0.34], shell, [0, 1.2, -0.11], 0.01),
    deck,
    screen,
    block([0.57, 0.15, 0.06], dark, [0, 1.53, 0.08], 0.01),
    decal([0.53, 0.12], marquee, [0, 1.53, 0.111]),
    block([0.2, 0.26, 0.01], dark, [0, 0.4, 0.262], 0.004),
    block([0.03, 0.05, 0.008], glow('#ffb347', 1), [-0.04, 0.44, 0.268], 0.003),
    block([0.03, 0.05, 0.008], glow('#ffb347', 1), [0.04, 0.44, 0.268], 0.003),
    contactShadow(0.9, 0.9)
  );
}

function zenFountain(variant: string | null): Group {
  const stone = surface(tint(variant, PALETTE.graphite), { roughness: 0.9 });
  const water = surface('#8fdcf0', { emissive: '#3ab7d8', emissiveIntensity: 0.55, roughness: 0.12 });
  const gold = surface(PALETTE.gold, {
    roughness: 0.3,
    metalness: 0.5,
    emissive: PALETTE.gold,
    emissiveIntensity: 0.15
  });
  const falling = flat('#c8f2ff', 0.5);
  const upperStreams = [0.6, 3.7].map((angle) =>
    shadowless(cylinder(0.008, 0.012, 0.2, falling, [Math.cos(angle) * 0.108, 0.535, Math.sin(angle) * 0.108]))
  );
  const lowerStreams = [1.6, 4.9].map((angle) =>
    shadowless(cylinder(0.01, 0.014, 0.29, falling, [Math.cos(angle) * 0.198, 0.29, Math.sin(angle) * 0.198]))
  );
  const leafPad = surface(PALETTE.leaf, { roughness: 0.8 });

  return group(
    glowPool('#7fe0ff', 0.8, 0.8),
    cylinder(0.37, 0.33, 0.15, stone, [0, 0.075, 0], 40),
    cylinder(0.33, 0.33, 0.012, water, [0, 0.148, 0], 40),
    at(ring(0.35, 0.012, gold), [0, 0.152, 0], [Math.PI / 2, 0, 0]),
    cylinder(0.07, 0.1, 0.2, stone, [0, 0.25, 0]),
    cylinder(0.2, 0.12, 0.09, stone, [0, 0.39, 0]),
    cylinder(0.175, 0.175, 0.01, water, [0, 0.434, 0]),
    at(ring(0.19, 0.008, gold), [0, 0.436, 0], [Math.PI / 2, 0, 0]),
    cylinder(0.04, 0.06, 0.14, stone, [0, 0.5, 0]),
    cylinder(0.11, 0.06, 0.07, stone, [0, 0.6, 0]),
    cylinder(0.095, 0.095, 0.008, water, [0, 0.634, 0]),
    ball(0.06, surface('#eafaff', { emissive: '#7fe0ff', emissiveIntensity: 1, roughness: 0.1 }), [0, 0.72, 0]),
    at(ring(0.085, 0.005, gold), [0, 0.72, 0], [1.1, 0.4, 0]),
    ...upperStreams,
    ...lowerStreams,
    cylinder(0.05, 0.05, 0.004, leafPad, [0.22, 0.156, 0.14]),
    ball(0.03, surface('#f4a6c0', { roughness: 0.6 }), [0.22, 0.168, 0.14], [1, 0.5, 1]),
    cylinder(0.04, 0.04, 0.004, leafPad, [-0.2, 0.156, -0.16]),
    contactShadow(0.9, 0.9)
  );
}

function skillPedestal(trim: string): Group {
  return group(
    block([0.13, 0.03, 0.13], surface(PALETTE.brandNavy, { roughness: 0.45 }), [0, 0.015, 0], 0.01),
    block([0.11, 0.006, 0.004], polished(trim), [0, 0.016, 0.066], 0.002)
  );
}

function goldenHeadset(): Group {
  const gold = surface(PALETTE.gold, {
    roughness: 0.25,
    metalness: 0.6,
    emissive: PALETTE.gold,
    emissiveIntensity: 0.15
  });
  const cushion = surface(PALETTE.charcoal, { roughness: 0.8 });
  const cup = (side: number) =>
    at(
      group(cylinder(0.034, 0.034, 0.024, gold), cylinder(0.028, 0.028, 0.012, cushion, [0, -0.016, 0])),
      [side * 0.058, 0.15, 0],
      [0, 0, side * (Math.PI / 2)]
    );

  return group(
    glowPool(PALETTE.gold, 0.2, 0.2),
    skillPedestal(PALETTE.gold),
    cylinder(0.008, 0.012, 0.14, polished(PALETTE.steel), [0, 0.1, 0]),
    at(ring(0.07, 0.008, gold, [0, 0, 0], Math.PI), [0, 0.17, 0]),
    cup(-1),
    cup(1),
    at(cylinder(0.003, 0.003, 0.07, gold), [-0.04, 0.13, 0.03], [0.4, 0, -1.1]),
    ball(0.008, cushion, [-0.012, 0.115, 0.05]),
    contactShadow(0.16, 0.16)
  );
}

function empathyCrystal(): Group {
  const color = '#f472b6';
  const crystal = surface(color, { emissive: color, emissiveIntensity: 0.8, roughness: 0.15 });

  return group(
    glowPool(color, 0.2, 0.2),
    skillPedestal(PALETTE.rose),
    at(crystalShard(crystal, 0.036, 0.13), [0, 0.03, 0], [0, 0.5, 0]),
    at(crystalShard(crystal, 0.02, 0.07), [-0.034, 0.03, 0.018], [0, 0, 0.35]),
    at(crystalShard(crystal, 0.018, 0.06), [0.034, 0.03, -0.012], [0, 0, -0.35]),
    ball(0.014, glow('#ffe4f1', 1.1, 0.2), [0, 0.2, 0]),
    contactShadow(0.16, 0.16)
  );
}

function salesCompass(): Group {
  const brass = surface('#c9a14a', { roughness: 0.3, metalness: 0.6 });
  const face = surface('#f8f4e8', { roughness: 0.6 });
  const needle = group(
    block([0.012, 0.004, 0.07], surface(PALETTE.coral, { roughness: 0.4 }), [0, 0, 0.034], 0.002),
    block([0.012, 0.004, 0.07], surface(PALETTE.white, { roughness: 0.4 }), [0, 0, -0.034], 0.002),
    ball(0.008, brass)
  );

  return group(
    glowPool('#c9a14a', 0.18, 0.18),
    cylinder(0.075, 0.08, 0.026, brass, [0, 0.013, 0]),
    cylinder(0.066, 0.066, 0.004, face, [0, 0.028, 0]),
    at(ring(0.068, 0.006, brass), [0, 0.03, 0], [Math.PI / 2, 0, 0]),
    at(needle, [0, 0.034, 0], [0, 0.6, 0]),
    ...[0, 1, 2, 3].map((index) =>
      ball(0.005, polished(PALETTE.brandNavy), [
        Math.cos((index * Math.PI) / 2) * 0.055,
        0.032,
        Math.sin((index * Math.PI) / 2) * 0.055
      ])
    ),
    cylinder(0.064, 0.066, 0.02, surface('#dff3ff', { roughness: 0.05, metalness: 0.1 }), [0, 0.04, 0]),
    contactShadow(0.17, 0.17)
  );
}

function negotiationTrophy(): Group {
  const silver = surface('#dfe3ea', { roughness: 0.2, metalness: 0.7 });
  const band = surface(PALETTE.brandBlue, { roughness: 0.35, metalness: 0.3 });

  return group(
    glowPool(PALETTE.brandBlue, 0.2, 0.2),
    skillPedestal(PALETTE.steel),
    cylinder(0.026, 0.034, 0.018, silver, [0, 0.039, 0]),
    cylinder(0.009, 0.012, 0.05, silver, [0, 0.072, 0]),
    cylinder(0.05, 0.024, 0.085, silver, [0, 0.14, 0]),
    cylinder(0.046, 0.042, 0.016, band, [0, 0.15, 0]),
    at(ring(0.026, 0.005, silver, [0, 0, 0], Math.PI), [0.046, 0.145, 0], [0, 0, -Math.PI / 2]),
    at(ring(0.026, 0.005, silver, [0, 0, 0], Math.PI), [-0.046, 0.145, 0], [0, 0, Math.PI / 2]),
    at(ring(0.05, 0.004, silver), [0, 0.183, 0], [Math.PI / 2, 0, 0]),
    contactShadow(0.16, 0.16)
  );
}

function knowledgeOrb(): Group {
  const core = glow(PALETTE.brandCyan, 1, 0.15);
  const orbit = surface(PALETTE.gold, { roughness: 0.3, metalness: 0.6 });

  return group(
    glowPool(PALETTE.brandCyan, 0.2, 0.2),
    skillPedestal(PALETTE.brandCyan),
    cylinder(0.02, 0.03, 0.03, polished(PALETTE.steel), [0, 0.045, 0]),
    ball(0.05, core, [0, 0.11, 0]),
    ball(0.034, glow('#e0fbff', 1.2, 0.1), [0, 0.11, 0]),
    at(ring(0.07, 0.003, orbit), [0, 0.11, 0], [1.2, 0.3, 0]),
    at(ring(0.066, 0.003, orbit), [0, 0.11, 0], [0.4, 1.1, 0.5]),
    contactShadow(0.16, 0.16)
  );
}

function qualityShield(): Group {
  const texture = painted('quality-shield', [160, 192], (context, width, height) => {
    context.clearRect(0, 0, width, height);
    const metal = context.createLinearGradient(0, 0, width, height);
    metal.addColorStop(0, '#34d399');
    metal.addColorStop(1, '#047857');
    context.fillStyle = metal;
    context.beginPath();
    context.moveTo(width / 2, 8);
    context.lineTo(width - 10, 34);
    context.quadraticCurveTo(width - 14, height * 0.72, width / 2, height - 8);
    context.quadraticCurveTo(14, height * 0.72, 10, 34);
    context.closePath();
    context.fill();
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 8;
    context.stroke();
    context.strokeStyle = '#ffffff';
    context.lineWidth = 16;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.beginPath();
    context.moveTo(width * 0.3, height * 0.5);
    context.lineTo(width * 0.45, height * 0.64);
    context.lineTo(width * 0.72, height * 0.36);
    context.stroke();
  });
  const material = flat('#ffffff', 0.999);
  material.map = texture;

  return group(
    block([0.27, 0.32, 0.02], surface(PALETTE.walnut, { roughness: 0.5 }), [0, 0, 0.01], 0.03),
    decal([0.23, 0.276], material, [0, 0, 0.0215])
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
  'rank-nameplate': rankNameplate,
  'newtons-cradle': newtonsCradle,
  'floating-shelf': floatingShelf,
  'lava-lamp': lavaLamp,
  'cat-bed': catBed,
  bonsai,
  'world-map': worldMap,
  monstera,
  'mechanical-keyboard': mechanicalKeyboard,
  'hex-lights': hexLights,
  'mini-aquarium': miniAquarium,
  'mini-fridge': miniFridge,
  'espresso-machine': espressoMachine,
  'neon-sign': neonSign,
  'guitar-stand': guitarStand,
  'crystal-award': crystalAward,
  'wall-dashboard': wallDashboard,
  telescope,
  'arcade-cabinet': arcadeCabinet,
  'gold-globe': goldGlobe,
  'katana-display': katanaDisplay,
  'zen-fountain': zenFountain,
  'rising-star-plaque': risingStarPlaque,
  'champion-trophy': championTrophy,
  'golden-headset': goldenHeadset,
  'empathy-crystal': empathyCrystal,
  'sales-compass': salesCompass,
  'negotiation-trophy': negotiationTrophy,
  'knowledge-orb': knowledgeOrb,
  'quality-shield': qualityShield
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
