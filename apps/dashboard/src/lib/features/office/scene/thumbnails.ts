import {
  Box3,
  DirectionalLight,
  HemisphereLight,
  NeutralToneMapping,
  OrthographicCamera,
  SRGBColorSpace,
  Scene,
  Vector3,
  WebGLRenderer
} from 'three';

import type { OfficeZoneKey } from '@cio/utils/functions/office-workspace';

import { buildOfficeItem } from './items';

const THUMBNAIL_SIZE = 192;
const cache = new Map<string, string>();
let renderer: WebGLRenderer | null = null;
let isUnavailable = false;

function sharedRenderer(): WebGLRenderer | null {
  if (renderer || isUnavailable) return renderer;

  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, false);
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = NeutralToneMapping;
  } catch {
    isUnavailable = true;
  }

  return renderer;
}

/**
 * A small picture of a catalogue model as a data URL, drawn once per asset and variant. Returns null when WebGL is
 * unavailable or the asset has no model, so callers can fall back to an icon.
 */
export function renderOfficeThumbnail(assetKey: string, variant: string | null, zone: OfficeZoneKey): string | null {
  const cacheKey = `${assetKey}:${variant ?? ''}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const view = sharedRenderer();
  const model = buildOfficeItem(assetKey, variant);
  if (!view || !model) return null;

  const scene = new Scene();
  const key = new DirectionalLight('#fff1dc', 2.4);
  key.position.set(-3, 5, 4);
  scene.add(new HemisphereLight('#ffffff', '#cdbba2', 1.3), key, model);

  const bounds = new Box3().setFromObject(model);
  const centre = bounds.getCenter(new Vector3());
  const extent = bounds.getSize(new Vector3());
  const reach = Math.max(extent.x, extent.y, extent.z) * (zone === 'floor' ? 0.72 : 0.68) + 0.02;
  const camera = new OrthographicCamera(-reach, reach, reach, -reach, 0.1, 40);
  const direction = zone === 'wall' ? new Vector3(0.35, 0.18, 1) : new Vector3(1, 0.85, 1);
  camera.position.copy(centre).add(direction.normalize().multiplyScalar(10));
  camera.lookAt(centre);

  view.render(scene, camera);
  const dataUrl = view.domElement.toDataURL('image/png');
  cache.set(cacheKey, dataUrl);

  return dataUrl;
}
