import { Vector3, type Group, type Object3D, type PerspectiveCamera } from 'three';

import type { FloorRect, OfficeSpot } from './office-plan';
import { PLAYER_LOOK, seatedPerson, standingPerson } from './people';

export type OfficeViewpoint = 'first' | 'third';

export interface OfficePose extends OfficeSpot {
  pitch?: number;
}

export const EYE_HEIGHT = 1.62;

const SEATED_EYE_HEIGHT = 1.2;
const SEATED_PITCH = -0.14;
const STAND_UP_STEP = 0.75;
const EYE_EASE = 9;
const MAX_LOOK_STEP = 60;

const BODY_RADIUS = 0.3;
const WALK_SPEED = 2.6;
const BRISK_SPEED = 4.3;
const ROUTE_SPEED = 4;
const ROUTE_TURN_SPEED = 3.2;
const ROUTE_ARRIVAL = 0.06;
const TURN_SPEED = 1.9;
const LOOK_SENSITIVITY = 0.0042;
const PITCH_LIMIT = 1.05;
const REST_PITCH = -0.08;
const FOLLOW_DISTANCE = 2.3;
const FOLLOW_HEIGHT = 1.95;

const MOVE_KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  KeyD: [1, 0]
};
const TURN_KEYS: Record<string, number> = { ArrowLeft: 1, ArrowRight: -1 };
const BRISK_KEYS = ['ShiftLeft', 'ShiftRight'];

interface Glide {
  from: Required<OfficePose>;
  to: Required<OfficePose>;
  elapsed: number;
  duration: number;
}

function shortestTurn(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** The heading that faces from one floor point toward another. */
export function headingToward(fromX: number, fromZ: number, toX: number, toZ: number): number {
  return Math.atan2(-(toX - fromX), -(toZ - fromZ));
}

/**
 * The person walking the office: keyboard and on-screen movement, drag-to-look, walking to a clicked floor point,
 * gliding to a pose, collision with walls and furniture, and the first- or third-person camera that follows them.
 */
export class OfficePlayer {
  readonly avatar: Group;
  /** The same person sitting down, shown instead of `avatar` while they are in their chair. */
  readonly seatedAvatar: Group;
  readonly position = new Vector3();
  heading = 0;
  pitch = REST_PITCH;
  viewpoint: OfficeViewpoint = 'first';
  /** True while the mouse steers the view, so a walk to a clicked point must not turn the person by itself. */
  isFreeLook = false;

  private readonly pressed = new Set<string>();
  private readonly limbs: Object3D[];
  private touchMove = { strafe: 0, forward: 0 };
  private route: { x: number; z: number } | null = null;
  private glide: Glide | null = null;
  private stride = 0;
  private eyeHeight = EYE_HEIGHT;
  private isSeated = false;
  private isHidden = false;
  private isDirty = true;

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly bounds: FloorRect,
    private readonly obstacles: FloorRect[]
  ) {
    this.avatar = standingPerson(PLAYER_LOOK);
    this.avatar.visible = false;
    this.seatedAvatar = seatedPerson(PLAYER_LOOK);
    this.seatedAvatar.visible = false;
    this.limbs = ['leg-left', 'leg-right', 'arm-left', 'arm-right'].map((name) => this.avatar.getObjectByName(name)!);
    this.camera.rotation.order = 'YXZ';
  }

  get forward(): Vector3 {
    return new Vector3(-Math.sin(this.heading), 0, -Math.cos(this.heading));
  }

  get isMoving(): boolean {
    return this.hasManualInput || this.route !== null || this.glide !== null;
  }

  /** Whether the person is sitting in their chair. */
  get seated(): boolean {
    return this.isSeated;
  }

  /** The floor point the person is walking to after a click, if any. */
  get destination(): { x: number; z: number } | null {
    return this.route;
  }

  private get hasManualInput(): boolean {
    const hasKey = [...this.pressed].some((code) => !BRISK_KEYS.includes(code));

    return hasKey || this.touchMove.strafe !== 0 || this.touchMove.forward !== 0;
  }

  /** Whether a person can stand on this floor point without touching a wall or furniture. */
  canStand(x: number, z: number): boolean {
    const isOutside =
      x < this.bounds.minX + BODY_RADIUS ||
      x > this.bounds.maxX - BODY_RADIUS ||
      z < this.bounds.minZ + BODY_RADIUS ||
      z > this.bounds.maxZ - BODY_RADIUS;
    if (isOutside) return false;

    return !this.obstacles.some(
      (rect) =>
        x > rect.minX - BODY_RADIUS &&
        x < rect.maxX + BODY_RADIUS &&
        z > rect.minZ - BODY_RADIUS &&
        z < rect.maxZ + BODY_RADIUS
    );
  }

  press(code: string): boolean {
    if (!(code in MOVE_KEYS) && !(code in TURN_KEYS) && !BRISK_KEYS.includes(code)) return false;

    this.pressed.add(code);

    return true;
  }

  release(code: string): void {
    this.pressed.delete(code);
  }

  releaseAll(): void {
    this.pressed.clear();
    this.touchMove = { strafe: 0, forward: 0 };
  }

  setTouchMove(strafe: number, forward: number): void {
    this.touchMove = { strafe, forward };
  }

  look(deltaX: number, deltaY: number): void {
    const stepX = Math.min(Math.max(deltaX, -MAX_LOOK_STEP), MAX_LOOK_STEP);
    const stepY = Math.min(Math.max(deltaY, -MAX_LOOK_STEP), MAX_LOOK_STEP);
    this.heading -= stepX * LOOK_SENSITIVITY;
    this.pitch = Math.min(Math.max(this.pitch - stepY * LOOK_SENSITIVITY, -PITCH_LIMIT), PITCH_LIMIT);
    this.isDirty = true;
  }

  setViewpoint(viewpoint: OfficeViewpoint): void {
    this.viewpoint = viewpoint;
    this.showAvatars();
    this.isDirty = true;
  }

  /** Hides the person's body altogether, as while an overhead camera frames the desk. */
  setHidden(isHidden: boolean): void {
    this.isHidden = isHidden;
    this.showAvatars();
  }

  /** Sits the person in a chair at `pose`, looking where it faces. They stand up as soon as they move. */
  sit(pose: OfficePose): void {
    this.teleport({ ...pose, pitch: pose.pitch ?? SEATED_PITCH });
    this.isSeated = true;
    this.seatedAvatar.position.set(pose.x, 0, pose.z);
    this.seatedAvatar.rotation.y = pose.heading;
    this.showAvatars();
  }

  private showAvatars(): void {
    const isBodyShown = !this.isHidden && this.viewpoint === 'third';
    this.avatar.visible = isBodyShown && !this.isSeated;
    this.seatedAvatar.visible = isBodyShown && this.isSeated;
  }

  /** Gets the person out of the chair, one step back from the desk. */
  private standUp(): void {
    if (!this.isSeated) return;

    const seatHeading = this.seatedAvatar.rotation.y;
    this.isSeated = false;
    this.position.x += Math.sin(seatHeading) * STAND_UP_STEP;
    this.position.z += Math.cos(seatHeading) * STAND_UP_STEP;
    this.showAvatars();
    this.isDirty = true;
  }

  teleport(pose: OfficePose): void {
    this.isSeated = false;
    this.showAvatars();
    this.route = null;
    this.glide = null;
    this.position.set(pose.x, 0, pose.z);
    this.heading = pose.heading;
    this.pitch = pose.pitch ?? REST_PITCH;
    this.isDirty = true;
  }

  /** Walks to a floor point, around nothing: the walk ends early if furniture is in the way. */
  walkTo(x: number, z: number): void {
    this.standUp();
    this.glide = null;
    this.route = { x, z };
  }

  /** Moves smoothly to a pose over `duration` seconds, ignoring furniture on the way. */
  glideTo(pose: OfficePose, duration: number): void {
    this.standUp();
    this.route = null;
    this.glide = {
      from: { x: this.position.x, z: this.position.z, heading: this.heading, pitch: this.pitch },
      to: { ...pose, pitch: pose.pitch ?? REST_PITCH },
      elapsed: 0,
      duration
    };
  }

  /** Advances movement by `deltaSeconds` and places the camera. Returns whether anything visible changed. */
  update(deltaSeconds: number): boolean {
    let isWalking = false;
    if (this.glide) {
      this.advanceGlide(deltaSeconds);
    } else {
      if (this.route && this.hasManualInput) this.route = null;
      isWalking = this.route ? this.advanceRoute(deltaSeconds) : this.advanceManual(deltaSeconds);
    }

    const eyeTarget = this.isSeated ? SEATED_EYE_HEIGHT : EYE_HEIGHT;
    if (Math.abs(this.eyeHeight - eyeTarget) > 0.002) {
      this.eyeHeight += (eyeTarget - this.eyeHeight) * Math.min(deltaSeconds * EYE_EASE, 1);
      this.isDirty = true;
    }

    if (!this.isDirty) return false;

    this.isDirty = false;
    this.poseAvatar(isWalking);
    this.poseCamera(isWalking);

    return true;
  }

  private step(stepX: number, stepZ: number): number {
    const startX = this.position.x;
    const startZ = this.position.z;
    if (this.canStand(startX + stepX, startZ)) this.position.x += stepX;
    if (this.canStand(this.position.x, startZ + stepZ)) this.position.z += stepZ;

    return Math.hypot(this.position.x - startX, this.position.z - startZ);
  }

  private advanceGlide(deltaSeconds: number): void {
    const glide = this.glide!;
    glide.elapsed = Math.min(glide.elapsed + deltaSeconds, glide.duration);
    const progress = glide.elapsed / glide.duration;
    const eased = progress * progress * (3 - 2 * progress);
    this.position.set(
      glide.from.x + (glide.to.x - glide.from.x) * eased,
      0,
      glide.from.z + (glide.to.z - glide.from.z) * eased
    );
    this.heading = glide.from.heading + shortestTurn(glide.from.heading, glide.to.heading) * eased;
    this.pitch = glide.from.pitch + (glide.to.pitch - glide.from.pitch) * eased;
    this.isDirty = true;
    if (progress >= 1) this.glide = null;
  }

  private advanceRoute(deltaSeconds: number): boolean {
    const route = this.route!;
    const remaining = Math.hypot(route.x - this.position.x, route.z - this.position.z);
    if (remaining <= ROUTE_ARRIVAL) {
      this.route = null;

      return false;
    }

    const distance = Math.min(ROUTE_SPEED * deltaSeconds, remaining);
    const moved = this.step(
      ((route.x - this.position.x) / remaining) * distance,
      ((route.z - this.position.z) / remaining) * distance
    );
    const turn = shortestTurn(this.heading, headingToward(this.position.x, this.position.z, route.x, route.z));
    const maxTurn = ROUTE_TURN_SPEED * deltaSeconds;
    if (remaining > 0.6 && !this.isFreeLook) this.heading += Math.min(Math.max(turn, -maxTurn), maxTurn);
    if (!this.isFreeLook) this.pitch += (REST_PITCH - this.pitch) * Math.min(deltaSeconds * 3, 1);
    this.stride += moved * 3.2;
    this.isDirty = true;
    if (moved < distance * 0.2) this.route = null;

    return true;
  }

  private advanceManual(deltaSeconds: number): boolean {
    let strafe = this.touchMove.strafe;
    let forward = this.touchMove.forward;
    let turn = 0;
    for (const code of this.pressed) {
      strafe += MOVE_KEYS[code]?.[0] ?? 0;
      forward += MOVE_KEYS[code]?.[1] ?? 0;
      turn += TURN_KEYS[code] ?? 0;
    }

    if (turn) {
      this.heading += turn * TURN_SPEED * deltaSeconds;
      this.isDirty = true;
    }

    const length = Math.hypot(strafe, forward);
    if (length <= 0.01) return false;

    this.standUp();

    const isBrisk = BRISK_KEYS.some((code) => this.pressed.has(code));
    const distance = (isBrisk ? BRISK_SPEED : WALK_SPEED) * deltaSeconds * Math.min(length, 1);
    const ahead = this.forward;
    this.stride +=
      this.step(
        ((ahead.x * forward - ahead.z * strafe) / length) * distance,
        ((ahead.z * forward + ahead.x * strafe) / length) * distance
      ) * 3.2;
    this.isDirty = true;

    return true;
  }

  private poseAvatar(isWalking: boolean): void {
    const swing = isWalking ? Math.sin(this.stride) * 0.55 : 0;
    this.avatar.position.copy(this.position);
    this.avatar.rotation.y = this.heading;
    this.limbs[0].rotation.x = swing;
    this.limbs[1].rotation.x = -swing;
    this.limbs[2].rotation.x = -swing * 0.7;
    this.limbs[3].rotation.x = swing * 0.7;
  }

  private poseCamera(isWalking: boolean): void {
    const bob = isWalking && this.viewpoint === 'first' ? Math.abs(Math.sin(this.stride)) * 0.022 : 0;
    if (this.viewpoint === 'first') {
      this.camera.position.set(this.position.x, this.eyeHeight + bob, this.position.z);
      this.camera.rotation.set(this.pitch, this.heading, 0);

      return;
    }

    const behind = this.forward.multiplyScalar(-FOLLOW_DISTANCE);
    const margin = 0.25;
    const room = (offset: number, from: number, low: number, high: number) =>
      offset > 0 ? (high - margin - from) / offset : offset < 0 ? (low + margin - from) / offset : 1;
    const reach = Math.max(
      0.15,
      Math.min(
        1,
        room(behind.x, this.position.x, this.bounds.minX, this.bounds.maxX),
        room(behind.z, this.position.z, this.bounds.minZ, this.bounds.maxZ)
      )
    );
    this.camera.position.set(
      this.position.x + behind.x * reach,
      FOLLOW_HEIGHT - (EYE_HEIGHT - this.eyeHeight) - this.pitch * 0.9,
      this.position.z + behind.z * reach
    );
    this.camera.lookAt(this.position.x, 1.35 - (EYE_HEIGHT - this.eyeHeight), this.position.z);
  }
}
