import {
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Material,
  type Object3D
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const PALETTE = {
  brandBlue: '#1859f1',
  brandCyan: '#22c3e6',
  brandNavy: '#1e2b4e',
  brandPink: '#d82676',
  wallBack: '#f8f2e8',
  wallSide: '#f3ecdf',
  wallTrim: '#fbf8f2',
  floorLight: '#e0c39b',
  floorDark: '#d8b98e',
  floorEdge: '#a98458',
  oak: '#dcb98c',
  oakDark: '#b98f61',
  walnut: '#8a6243',
  white: '#f7f5f0',
  cream: '#efe6d6',
  sand: '#e2cfae',
  graphite: '#3a3f4b',
  charcoal: '#262a33',
  steel: '#aab2bf',
  cork: '#cfa574',
  leaf: '#5fa46a',
  leafDark: '#3f7f52',
  terracotta: '#c9764f',
  teal: '#3aa6a0',
  coral: '#ee7f6b',
  mustard: '#e3b341',
  rose: '#e3a3a8',
  sky: '#bfe3f7',
  skin: '#f0c7a3',
  hair: '#3b2a22',
  gold: '#e8b93c',
  paper: '#fffdf7'
} as const;

export type PaletteColor = keyof typeof PALETTE;

interface SurfaceOptions {
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
}

const materials = new Map<string, MeshStandardMaterial>();
const geometries = new Map<string, BufferGeometry>();

/** A shared matte material for a colour; identical requests reuse one instance so the scene stays cheap to draw. */
export function surface(color: string, options: SurfaceOptions = {}): MeshStandardMaterial {
  const key = `${color}|${options.roughness ?? 0.82}|${options.metalness ?? 0}|${options.emissive ?? ''}|${options.emissiveIntensity ?? 0}`;
  const cached = materials.get(key);
  if (cached) return cached;

  const material = new MeshStandardMaterial({
    color,
    roughness: options.roughness ?? 0.82,
    metalness: options.metalness ?? 0,
    emissive: options.emissive ?? '#000000',
    emissiveIntensity: options.emissiveIntensity ?? 0
  });
  materials.set(key, material);

  return material;
}

function sharedGeometry<TGeometry extends BufferGeometry>(key: string, create: () => TGeometry): TGeometry {
  const cached = geometries.get(key);
  if (cached) return cached as TGeometry;

  const geometry = create();
  geometries.set(key, geometry);

  return geometry;
}

function solid(geometry: BufferGeometry, material: Material, position: [number, number, number]): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  return mesh;
}

/** A box with softly rounded edges, centred on `position`. */
export function block(
  size: [number, number, number],
  material: Material,
  position: [number, number, number] = [0, 0, 0],
  radius = 0.02
): Mesh {
  const safeRadius = Math.min(radius, Math.min(...size) / 2 - 0.0005);
  const geometry = sharedGeometry(
    `box:${size.join(',')}:${safeRadius}`,
    () => new RoundedBoxGeometry(size[0], size[1], size[2], 3, Math.max(safeRadius, 0.001))
  );

  return solid(geometry, material, position);
}

export function cylinder(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  material: Material,
  position: [number, number, number] = [0, 0, 0],
  segments = 28
): Mesh {
  const geometry = sharedGeometry(
    `cyl:${radiusTop}:${radiusBottom}:${height}:${segments}`,
    () => new CylinderGeometry(radiusTop, radiusBottom, height, segments)
  );

  return solid(geometry, material, position);
}

export function ball(
  radius: number,
  material: Material,
  position: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1]
): Mesh {
  const geometry = sharedGeometry(`sphere:${radius}`, () => new SphereGeometry(radius, 28, 20));
  const mesh = solid(geometry, material, position);
  mesh.scale.set(...scale);

  return mesh;
}

export function ring(
  radius: number,
  tube: number,
  material: Material,
  position: [number, number, number] = [0, 0, 0],
  arc = Math.PI * 2
): Mesh {
  const geometry = sharedGeometry(`torus:${radius}:${tube}:${arc}`, () => new TorusGeometry(radius, tube, 12, 36, arc));

  return solid(geometry, material, position);
}

/** A flat, unlit, shadowless plane for screens, posters and painted details. */
export function decal(
  size: [number, number],
  material: Material,
  position: [number, number, number] = [0, 0, 0]
): Mesh {
  const geometry = sharedGeometry(`plane:${size.join(',')}`, () => new PlaneGeometry(size[0], size[1]));
  const mesh = new Mesh(geometry, material);
  mesh.position.set(...position);

  return mesh;
}

export function group(...children: Object3D[]): Group {
  const container = new Group();
  children.forEach((child) => container.add(child));

  return container;
}

export function at<TObject extends Object3D>(
  object: TObject,
  position: [number, number, number],
  rotation: [number, number, number] = [0, 0, 0]
): TObject {
  object.position.set(...position);
  object.rotation.set(...rotation);

  return object;
}

const paintedTextures = new Map<string, CanvasTexture>();
const looseMaterials = new Set<Material>();

function tracked<TMaterial extends Material>(material: TMaterial): TMaterial {
  looseMaterials.add(material);

  return material;
}

/** A texture painted once on a 2D canvas and cached by key, for wood grain, screens and artwork. */
export function painted(
  key: string,
  size: [number, number],
  paint: (context: CanvasRenderingContext2D, width: number, height: number) => void
): CanvasTexture {
  const cached = paintedTextures.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = size[0];
  canvas.height = size[1];
  const context = canvas.getContext('2d')!;
  paint(context, size[0], size[1]);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  paintedTextures.set(key, texture);

  return texture;
}

export function paintedSurface(texture: CanvasTexture, roughness = 0.85): MeshStandardMaterial {
  return tracked(new MeshStandardMaterial({ map: texture, roughness, metalness: 0 }));
}

export function glowing(texture: CanvasTexture): MeshBasicMaterial {
  return tracked(new MeshBasicMaterial({ map: texture, toneMapped: false }));
}

const contactShadowTexture = () =>
  painted('contact-shadow', [128, 128], (context, width, height) => {
    const gradient = context.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width / 2);
    gradient.addColorStop(0, 'rgba(40, 28, 16, 0.42)');
    gradient.addColorStop(0.55, 'rgba(40, 28, 16, 0.16)');
    gradient.addColorStop(1, 'rgba(40, 28, 16, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  });

let sharedContactShadowMaterial: MeshBasicMaterial | null = null;

function contactShadowMaterial(): MeshBasicMaterial {
  sharedContactShadowMaterial ??= tracked(
    new MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, depthWrite: false, toneMapped: false })
  );

  return sharedContactShadowMaterial;
}

/** A soft dark blob laid just above a surface, grounding the object that stands on it. */
export function contactShadow(width: number, depth: number, height = 0.004): Mesh {
  const mesh = decal([width, depth], contactShadowMaterial(), [0, height, 0]);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 1;

  return mesh;
}

const bakedGeometries = new Set<BufferGeometry>();

/**
 * Replaces the solid meshes of a group that will never move by one mesh per material, so a furnished bay costs a
 * handful of draw calls instead of hundreds. See-through and unlit parts, and anything under an object for which
 * `isKept` answers true, stay as they are.
 */
export function bake(root: Group, isKept: (object: Object3D) => boolean = () => false): void {
  const batches = new Map<string, { material: Material; castShadow: boolean; parts: BufferGeometry[] }>();
  const replaced: Mesh[] = [];
  const collect = (object: Object3D) => {
    if (isKept(object)) return;

    const mesh = object as Mesh;
    const material = mesh.material;
    const isSolid = mesh.isMesh && material instanceof MeshStandardMaterial && !material.transparent;
    if (isSolid && !mesh.children.length && mesh.geometry.getAttribute('uv')) {
      const key = `${material.uuid}|${mesh.castShadow}`;
      const batch = batches.get(key) ?? { material, castShadow: mesh.castShadow, parts: [] };
      const part = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      batch.parts.push(part.applyMatrix4(mesh.matrixWorld));
      batches.set(key, batch);
      replaced.push(mesh);
    }

    object.children.forEach(collect);
  };

  root.updateMatrixWorld(true);
  const toLocal = root.matrixWorld.clone().invert();
  collect(root);
  for (const batch of batches.values()) {
    const merged = mergeGeometries(batch.parts);
    batch.parts.forEach((part) => part.dispose());
    if (!merged) continue;

    merged.applyMatrix4(toLocal);
    bakedGeometries.add(merged);
    const mesh = new Mesh(merged, batch.material);
    mesh.castShadow = batch.castShadow;
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  replaced.forEach((mesh) => mesh.removeFromParent());
}

/** Empties a group and frees the merged geometry `bake` made for it. */
export function clearBaked(root: Group): void {
  for (const child of root.children) {
    const geometry = (child as Mesh).geometry;
    if (geometry && bakedGeometries.delete(geometry)) geometry.dispose();
  }

  root.clear();
}

/** Frees every cached material, geometry and texture. Call once when the last scene using the kit is destroyed. */
export function disposeKit(): void {
  materials.forEach((material) => material.dispose());
  geometries.forEach((geometry) => geometry.dispose());
  paintedTextures.forEach((texture) => texture.dispose());
  looseMaterials.forEach((material) => material.dispose());
  bakedGeometries.forEach((geometry) => geometry.dispose());
  bakedGeometries.clear();
  looseMaterials.clear();
  sharedContactShadowMaterial = null;
  materials.clear();
  geometries.clear();
  paintedTextures.clear();
}

/** An unlit, optionally see-through colour for glass, light shafts and glow. */
export function flat(color: string, opacity = 1): MeshBasicMaterial {
  return tracked(
    new MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, toneMapped: false })
  );
}
