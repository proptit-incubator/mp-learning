import {
  HalfFloatType,
  Vector2,
  WebGLRenderTarget,
  type Camera,
  type Material,
  type Object3D,
  type Scene,
  type WebGLRenderer
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

interface VisibilityOverrides {
  _visibilityCache: Object3D[];
  _overrideVisibility: () => void;
}

function isSeeThrough(object: Object3D): boolean {
  const material = (object as Object3D & { material?: Material | Material[] }).material;
  if (!material) return false;

  return Array.isArray(material) ? material.some((part) => part.transparent) : material.transparent;
}

/**
 * The image pipeline of the walking view: ambient occlusion in the corners and under furniture, a soft glow around
 * lights and sunlit patches, then tone mapping. Glass, light shafts and painted shadows are left out of the
 * occlusion pass, which would otherwise treat them as solid walls.
 */
export class OfficePost {
  private readonly composer: EffectComposer;
  private readonly occlusion: GTAOPass;
  private readonly bloom: UnrealBloomPass;

  constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, target);
    this.occlusion = new GTAOPass(scene, camera, 1, 1);
    this.occlusion.blendIntensity = 0.9;
    this.occlusion.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 8 });
    this.occlusion.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });

    const overrides = this.occlusion as unknown as VisibilityOverrides;
    overrides._overrideVisibility = () => {
      scene.traverse((object) => {
        const isLine = 'isLine' in object || 'isPoints' in object;
        if (!object.visible || !(isLine || isSeeThrough(object))) return;

        object.visible = false;
        overrides._visibilityCache.push(object);
      });
    };

    this.bloom = new UnrealBloomPass(new Vector2(1, 1), 0.16, 0.5, 1.6);
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(this.occlusion);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
  }

  render(): void {
    this.composer.render();
  }

  dispose(): void {
    this.occlusion.dispose();
    this.bloom.dispose();
    this.composer.dispose();
  }
}
