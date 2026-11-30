import {
  BoxGeometry,
  Color,
  Float32BufferAttribute,
  CanvasTexture,
  CylinderGeometry,
  LinearMipmapNearestFilter,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  SphereGeometry,
  TorusGeometry,
  Vector3,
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

export type KitDetail = 'full' | 'lite';
export type KitSurface = MeshStandardMaterial | MeshLambertMaterial;

const LITE_CYLINDER_SEGMENTS = 10;

let detail: KitDetail = 'full';

/**
 * Chooses how models are built from now on. `lite` is for a machine that draws on its CPU: square-edged boxes,
 * coarse curves, a cheap material and no painted shadows, which costs a fraction of the triangles and shading.
 * Call it before building a scene; models already built keep the detail they were built with.
 */
export function setKitDetail(next: KitDetail): void {
  detail = next;
}

/** Whether models are currently built in the cheap detail for machines that draw on their CPU. */
export function isLiteKit(): boolean {
  return detail === 'lite';
}

const materials = new Map<string, KitSurface>();
const geometries = new Map<string, BufferGeometry>();

/** A shared matte material for a colour; identical requests reuse one instance so the scene stays cheap to draw. */
export function surface(color: string, options: SurfaceOptions = {}): KitSurface {
  const shading = detail === 'lite' ? 'lite' : `${options.roughness ?? 0.82}|${options.metalness ?? 0}`;
  const key = `${color}|${shading}|${options.emissive ?? ''}|${options.emissiveIntensity ?? 0}`;
  const cached = materials.get(key);
  if (cached) return cached;

  const glow = { emissive: options.emissive ?? '#000000', emissiveIntensity: options.emissiveIntensity ?? 0 };
  const material =
    detail === 'lite'
      ? new MeshLambertMaterial({ color, ...glow })
      : new MeshStandardMaterial({
          color,
          roughness: options.roughness ?? 0.82,
          metalness: options.metalness ?? 0,
          ...glow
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
  const geometry =
    detail === 'lite'
      ? sharedGeometry(`plain-box:${size.join(',')}`, () => new BoxGeometry(size[0], size[1], size[2]))
      : sharedGeometry(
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
  const sides = detail === 'lite' ? Math.min(segments, LITE_CYLINDER_SEGMENTS) : segments;
  const geometry = sharedGeometry(
    `cyl:${radiusTop}:${radiusBottom}:${height}:${sides}`,
    () => new CylinderGeometry(radiusTop, radiusBottom, height, sides)
  );

  return solid(geometry, material, position);
}

export function ball(
  radius: number,
  material: Material,
  position: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1]
): Mesh {
  const [around, across] = detail === 'lite' ? [8, 6] : [28, 20];
  const geometry = sharedGeometry(`sphere:${radius}:${around}`, () => new SphereGeometry(radius, around, across));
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
  const [tubeSides, turns] = detail === 'lite' ? [5, 14] : [12, 36];
  const geometry = sharedGeometry(
    `torus:${radius}:${tube}:${arc}:${turns}`,
    () => new TorusGeometry(radius, tube, tubeSides, turns, arc)
  );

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
  texture.anisotropy = detail === 'lite' ? 1 : 4;
  if (detail === 'lite') texture.minFilter = LinearMipmapNearestFilter;
  paintedTextures.set(key, texture);

  return texture;
}

/** A surface showing a painted texture. In lite detail it is unlit, which is the cheapest way to fill a floor. */
export function paintedSurface(texture: CanvasTexture, roughness = 0.85): KitSurface | MeshBasicMaterial {
  return tracked(
    detail === 'lite'
      ? new MeshBasicMaterial({ map: texture, color: '#d9d4cc' })
      : new MeshStandardMaterial({ map: texture, roughness, metalness: 0 })
  );
}

export function glowing(texture: CanvasTexture, { transparent = false } = {}): MeshBasicMaterial {
  return tracked(new MeshBasicMaterial({ map: texture, toneMapped: false, transparent }));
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
  mesh.visible = detail !== 'lite';

  return mesh;
}

const bakedGeometries = new Set<BufferGeometry>();

/** The fixed lights of the lite office. Static models have them worked into their vertices instead of per pixel. */
export const LITE_LIGHTING = {
  sky: '#e6efff',
  ground: '#ead9bf',
  ambient: 1.5,
  sun: '#ffd3a0',
  sunIntensity: 1.6,
  sunFrom: [-16, 6.6, 1.5],
  sunTo: [5, 0, 4.6]
} as const;

const MAX_SHADE = 3;

let sharedShadedMaterial: MeshBasicMaterial | null = null;

function shadedMaterial(): MeshBasicMaterial {
  sharedShadedMaterial ??= tracked(new MeshBasicMaterial({ vertexColors: true }));

  return sharedShadedMaterial;
}

/**
 * Gives a world-space geometry a colour per vertex: what a matte surface of `material` shows under the lite lights.
 * A mesh drawn with these colours and no lighting looks the same as a lit one and costs far less per pixel.
 */
function shadeVertices(geometry: BufferGeometry, material: MeshLambertMaterial): void {
  const normals = geometry.getAttribute('normal');
  const sky = new Color(LITE_LIGHTING.sky);
  const ground = new Color(LITE_LIGHTING.ground);
  const sun = new Color(LITE_LIGHTING.sun).multiplyScalar(LITE_LIGHTING.sunIntensity);
  const towardSun = new Vector3(...LITE_LIGHTING.sunFrom).sub(new Vector3(...LITE_LIGHTING.sunTo)).normalize();
  const glow = material.emissive.clone().multiplyScalar(material.emissiveIntensity);
  const normal = new Vector3();
  const light = new Color();
  const colors = new Float32Array(normals.count * 3);
  for (let index = 0; index < normals.count; index += 1) {
    normal.fromBufferAttribute(normals, index).normalize();
    light
      .copy(ground)
      .lerp(sky, normal.y * 0.5 + 0.5)
      .multiplyScalar(LITE_LIGHTING.ambient)
      .add(sun.clone().multiplyScalar(Math.max(normal.dot(towardSun), 0)))
      .multiplyScalar(1 / Math.PI)
      .multiply(material.color)
      .add(glow);
    colors[index * 3] = Math.min(light.r, MAX_SHADE);
    colors[index * 3 + 1] = Math.min(light.g, MAX_SHADE);
    colors[index * 3 + 2] = Math.min(light.b, MAX_SHADE);
  }

  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
}

/**
 * Replaces the opaque meshes of a group that will never move by one mesh per material, so a furnished bay costs a
 * handful of draw calls instead of hundreds. See-through parts, hidden parts, and anything under an object for which
 * `isKept` answers true, stay as they are. With a `cellSize`, parts are also grouped by where they stand along X, in
 * strips that wide, and each merged mesh carries the centre of its strip in `userData.cellX`, so the caller can skip
 * strips that are far away while the renderer skips those outside the view. In lite detail, matte surfaces of every
 * colour merge into a single mesh with their lighting worked into the vertices. Returns the merged meshes.
 */
export function bake(root: Group, isKept: (object: Object3D) => boolean = () => false, cellSize = 0): Mesh[] {
  const batches = new Map<
    string,
    {
      material: Material;
      castShadow: boolean;
      receiveShadow: boolean;
      cellX: number | null;
      parts: BufferGeometry[];
    }
  >();
  const baked: Mesh[] = [];
  const replaced: Mesh[] = [];
  const collect = (object: Object3D) => {
    if (isKept(object) || !object.visible) return;

    const mesh = object as Mesh;
    const material = mesh.material;
    const isSolid = mesh.isMesh && !Array.isArray(material) && !material.transparent && mesh.renderOrder === 0;
    if (isSolid && !mesh.children.length && mesh.geometry.getAttribute('uv')) {
      const part = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(
        mesh.matrixWorld
      );
      part.computeBoundingBox();
      const bounds = part.boundingBox!;
      const isLocal = cellSize > 0 && bounds.max.x - bounds.min.x <= cellSize * 1.5;
      const cell = isLocal ? Math.floor((bounds.min.x + bounds.max.x) / 2 / cellSize) : null;
      const isShaded = material instanceof MeshLambertMaterial && !material.map;
      if (isShaded) shadeVertices(part, material);
      const look = isShaded ? 'shaded' : material.uuid;
      const key = `${look}|${mesh.castShadow}|${mesh.receiveShadow}|${cell}`;
      const batch = batches.get(key) ?? {
        material: isShaded ? shadedMaterial() : material,
        castShadow: mesh.castShadow,
        receiveShadow: mesh.receiveShadow,
        cellX: cell === null ? null : (cell + 0.5) * cellSize,
        parts: []
      };
      batch.parts.push(part);
      batches.set(key, batch);
      replaced.push(mesh);
    }

    object.children.forEach(collect);
  };

  root.updateWorldMatrix(true, true);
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
    mesh.receiveShadow = batch.receiveShadow;
    if (batch.cellX !== null) mesh.userData.cellX = batch.cellX;
    root.add(mesh);
    baked.push(mesh);
  }

  replaced.forEach((mesh) => mesh.removeFromParent());

  return baked;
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
  sharedShadedMaterial = null;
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
