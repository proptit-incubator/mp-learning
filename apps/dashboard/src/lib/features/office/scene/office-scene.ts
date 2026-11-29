import {
  Box3,
  BufferGeometry,
  CircleGeometry,
  DirectionalLight,
  Fog,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  OrthographicCamera,
  PCFSoftShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Raycaster,
  RingGeometry,
  SRGBColorSpace,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Camera,
  type Object3D,
  type Texture
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

import {
  placementRect,
  type OfficePlaceableItem,
  type OfficePlacement,
  type OfficeTemplate,
  type OfficeZoneKey
} from '@cio/utils/functions/office-workspace';

import { bayStyleFor, type BayStyle } from './bay-style';
import {
  bayBackdrop,
  bookshelf,
  buddy,
  chair,
  chairMat,
  coffeeCup,
  desk,
  deskCalendar,
  drawerCabinet,
  headset,
  monitor,
  pinboard,
  streakPlant,
  trophyShelf,
  workArea
} from './furniture';
import { DESK, ROOM, WALL, reservedSlotCentre, zonePointToCell, zoneRectCentre } from './geometry';
import { buildOfficeItem } from './items';
import { PALETTE, at, bake, clearBaked, disposeKit } from './kit';
import { OFFICE_SUN, bayPartition, buildOfficeFloor } from './office-floor';
import {
  OFFICE_AREAS,
  OFFICE_BAYS,
  OFFICE_BOUNDS,
  OFFICE_SPOTS,
  OFFICE_SPOT_KEYS,
  bayPoint,
  bayRect,
  bayVisitSpot,
  officeAreaAt,
  type FloorRect,
  type OfficeSpotKey
} from './office-plan';
import { colleagueLook, seatedPerson } from './people';
import { OfficePost } from './post';
import { EYE_HEIGHT, OfficePlayer, headingToward, type OfficePose, type OfficeViewpoint } from './player';

export const OFFICE_HOTSPOT_KEYS = [
  'monitor',
  'headset',
  'pinboard',
  'bookshelf',
  'trophyShelf',
  'buddy',
  'drawer'
] as const;
export type OfficeHotspotKey = (typeof OFFICE_HOTSPOT_KEYS)[number];
export type OfficeQuality = 'low' | 'medium' | 'high';
export type OfficeMarkerId = OfficeHotspotKey | `place:${OfficeSpotKey}` | `seat:${number}`;

/** Who works in one of the colleagues' bays, with the layout they saved for it. */
export interface OfficeSeatOccupant {
  seat: number;
  /** Any stable number for the person; it picks their appearance. */
  lookSeed: number;
  rankKey: string;
  placements: OfficePlacement[];
  items: Map<string, OfficeSceneItem>;
}
export type { OfficeSpotKey, OfficeViewpoint };

export interface OfficeMarkerView {
  id: OfficeMarkerId;
  /** Where the marker's anchor lands in the container, in CSS pixels. */
  x: number;
  y: number;
  /** Floor distance from the person to the anchor, in metres. */
  distance: number;
  isOnScreen: boolean;
}

export interface OfficeSceneView {
  markers: OfficeMarkerView[];
  player: { x: number; z: number; heading: number };
}

export interface OfficeSceneItem extends OfficePlaceableItem {
  assetKey: string;
}

export interface OfficeSceneCallbacks {
  onHotspotActivate(key: OfficeHotspotKey): void;
  /** The hotspot the person is pointing at, and whether they stand close enough to use it. */
  onHotspotHover(key: OfficeHotspotKey | null, isInReach: boolean): void;
  onItemSelect(inventoryId: string | null): void;
  onItemMove(inventoryId: string, cell: { x: number; y: number }): void;
  canPlace(inventoryId: string, cell: { x: number; y: number }): boolean;
  /** Called after every drawn walking frame with fresh marker positions; the object is reused between calls. */
  onView(view: OfficeSceneView): void;
  onAreaChange(area: OfficeSpotKey): void;
  /** The mouse was captured for game-style looking, or released again. */
  onLockChange(isLocked: boolean): void;
  /** The browser said it captured the mouse but the pointer still moves freely, so captured looking cannot work. */
  onLockUnsupported(): void;
  /** The colleague's bay the centre of the view points at while the mouse is captured, if any. */
  onSeatAim(seat: number | null): void;
  /** The person clicked while aiming at a colleague's bay. */
  onSeatUse(seat: number): void;
  /** Several frames in a row took too long at the current quality, as on a machine without a GPU. */
  onSlowFrames(): void;
  onContextLost(): void;
}

export interface OfficeSceneOptions {
  canvas: HTMLCanvasElement;
  container: HTMLElement;
  template: OfficeTemplate;
  /** The signed-in person's rank, which decides how their own bay is furnished. */
  rankKey: string;
  quality: OfficeQuality;
  isMotionReduced: boolean;
  callbacks: OfficeSceneCallbacks;
}

interface DragState {
  inventoryId: string;
  zone: OfficeZoneKey;
  origin: Vector3;
  cell: { x: number; y: number };
  hasMoved: boolean;
}

const EDIT_VIEW_HEIGHT = 5.6;
const EDIT_VIEW_WIDTH = 7.2;
const EDIT_TARGET = new Vector3(0.9, 1.15, 0);
const EDIT_OFFSET = new Vector3(0.55, 0.62, 0.56).normalize().multiplyScalar(22);
const INTERACTION_REACH = 3.4;
const WALK_CLICK_RANGE = 16;
const APPROACH_Z = 0.25;
const APPROACH_MIN_X = -1.9;
const APPROACH_MAX_X = 2;
const HOVER_SCALE = 1.06;
const SLOW_FRAME_MS = 90;
const SLOW_FRAMES_BEFORE_FALLBACK = 5;
const BAY_SIGN: [number, number, number] = [-0.2, 2.3, -1.4];
const BAY_PARTITION: FloorRect = { minX: 2.42, maxX: 2.62, minZ: -2, maxZ: 0.55 };
const SEAT_POSE: [[number, number, number], [number, number, number]] = [
  [DESK.minX + DESK.width / 2, 0, DESK.minZ + DESK.depth + 0.64],
  [0, 0, 0]
];
const MY_SEAT: OfficePose = { x: SEAT_POSE[0][0], z: SEAT_POSE[0][2], heading: 0 };
const MOUSE_SPIKE_PX = 150;
const MOUSE_REVERSAL_PX = 45;
const LOCK_DRIFT_PX = 3;
const EDGE_ZONE = 0.8;
const EDGE_LOOK_PX_PER_SECOND = 520;
const LOCK_SETTLE_EVENTS = 2;
const SEAT_AIM_X_PX = 110;
const SEAT_AIM_Y_PX = 80;
const SEAT_AIM_RANGE = 16;
const CLICK_SLOP_PX = 6;
const IDLE_FRAME_MS = 1000 / 30;
const QUALITY_PIXEL_RATIO: Record<OfficeQuality, number> = { low: 1, medium: 1.5, high: 2 };
const QUALITY_SHADOW_SIZE: Record<OfficeQuality, number> = { low: 0, medium: 2048, high: 4096 };
const BAY_OBSTACLES: FloorRect[] = [
  { minX: DESK.minX, maxX: DESK.minX + DESK.width, minZ: DESK.minZ, maxZ: DESK.minZ + DESK.depth },
  { minX: -2.4, maxX: -1.6, minZ: -2, maxZ: -1.55 },
  { minX: 0.8, maxX: 1.25, minZ: -2, maxZ: -1.2 },
  { minX: 1.55, maxX: 2.05, minZ: -1.65, maxZ: -1.15 },
  { minX: -0.45, maxX: 0.05, minZ: -0.73, maxZ: -0.23 }
];

function findTagged<TValue>(object: Object3D | null, tag: string): TValue | null {
  let current = object;
  while (current) {
    if (current.userData[tag] !== undefined) return current.userData[tag] as TValue;
    current = current.parent;
  }

  return null;
}

function gridLines(columns: number, rows: number, cellSize: number): LineSegments {
  const points: number[] = [];
  for (let column = 0; column <= columns; column += 1) {
    points.push(column * cellSize, 0, 0, column * cellSize, rows * cellSize, 0);
  }

  for (let row = 0; row <= rows; row += 1) {
    points.push(0, row * cellSize, 0, columns * cellSize, row * cellSize, 0);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));

  return new LineSegments(
    geometry,
    new LineBasicMaterial({ color: PALETTE.brandBlue, transparent: true, opacity: 0.4, depthWrite: false })
  );
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;

  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/**
 * Owns the WebGL view of the office. While exploring, the person walks it in first or third person and uses the
 * objects of their own bay; while decorating, an overhead camera frames the bay and items are dragged on its
 * grids. It renders only when something changed and reports intent through callbacks, never deciding game rules.
 */
export class OfficeScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly walkCamera = new PerspectiveCamera(64, 1, 0.08, 80);
  private readonly editCamera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
  private readonly controls: OrbitControls;
  private readonly player: OfficePlayer;
  private readonly raycaster = new Raycaster();
  private readonly pointer = new Vector2();
  private readonly sun = new DirectionalLight('#ffd3a0', 2.9);
  private readonly ambient = new HemisphereLight('#e6efff', '#ead9bf', 0.62);
  private readonly hotspots = new Map<OfficeHotspotKey, Group>();
  private readonly placedGroups = new Map<string, Group>();
  private readonly itemLayer = new Group();
  private readonly gridLayer = new Group();
  private readonly bayOccupants: Group[] = [];
  private readonly footprintMarker: Mesh;
  private readonly floorTarget = new Group();
  private readonly floorPlane = new Plane(new Vector3(0, 1, 0), 0);
  private readonly markerAnchors = new Map<OfficeMarkerId, Vector3>();
  private readonly hotspotCentres = new Map<OfficeHotspotKey, Vector3>();
  private readonly view: OfficeSceneView = { markers: [], player: { x: 0, z: 0, heading: 0 } };
  private readonly scratch = new Vector3();
  private readonly resizeObserver: ResizeObserver;
  private readonly options: OfficeSceneOptions;
  private readonly ceiling: Group;

  private environment: Texture | null = null;
  private post: OfficePost | null = null;
  private slowFrames = 0;
  private isLowQuality = false;
  private isMouseLook = true;
  private aimedSeat: number | null = null;
  private lockSettle = 0;
  private lastLockedMove = { x: 0, y: 0 };
  private lockAnchor: { x: number; y: number } | null = null;
  private isSoftLook = false;
  private softLast: { x: number; y: number } | null = null;
  private readonly edgePush = { x: 0, y: 0 };
  private didDrawLastFrame = false;
  private items = new Map<string, OfficeSceneItem>();
  private placements: OfficePlacement[] = [];
  private hoveredHotspot: OfficeHotspotKey | null = null;
  private isHoverInReach = false;
  private selectedInventoryId: string | null = null;
  private drag: DragState | null = null;
  private look: { x: number; y: number; travelled: number } | null = null;
  private isEditing = false;
  private isPaused = false;
  private isIdleAnimated: boolean;
  private isDisposed = false;
  private needsRender = true;
  private frameHandle = 0;
  private lastFrameAt = 0;
  private lastIdleFrameAt = 0;
  private buddyBody: Object3D | null = null;
  private pendingUse: OfficeHotspotKey | null = null;
  private isFloorTargetPinned = false;
  private area: OfficeSpotKey | null = null;

  constructor(options: OfficeSceneOptions) {
    this.options = options;
    this.isIdleAnimated = !options.isMotionReduced && options.quality !== 'low';

    this.renderer = new WebGLRenderer({
      canvas: options.canvas,
      antialias: options.quality !== 'low',
      alpha: false,
      powerPreference: options.quality === 'high' ? 'high-performance' : 'default'
    });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.scene.fog = new Fog('#f6e8d4', 20, 70);
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.setClearColor('#f6e8d4');

    const floor = buildOfficeFloor();
    this.ceiling = floor.ceiling;
    this.player = new OfficePlayer(this.walkCamera, OFFICE_BOUNDS, [
      ...floor.obstacles,
      ...BAY_OBSTACLES,
      ...OFFICE_BAYS.flatMap((bay) => [...BAY_OBSTACLES, BAY_PARTITION].map((rect) => bayRect(bay, rect)))
    ]);
    this.player.sit(MY_SEAT);

    this.controls = new OrbitControls(this.editCamera, options.canvas);
    this.controls.enabled = false;
    this.controls.enablePan = false;
    this.controls.minZoom = 0.85;
    this.controls.maxZoom = 2.4;
    this.controls.minAzimuthAngle = (15 * Math.PI) / 180;
    this.controls.maxAzimuthAngle = (75 * Math.PI) / 180;
    this.controls.minPolarAngle = (35 * Math.PI) / 180;
    this.controls.maxPolarAngle = (68 * Math.PI) / 180;
    this.controls.addEventListener('change', this.invalidate);
    this.controls.target.copy(EDIT_TARGET);
    this.editCamera.position.copy(EDIT_TARGET).add(EDIT_OFFSET);
    this.editCamera.lookAt(EDIT_TARGET);

    this.footprintMarker = new Mesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({ color: PALETTE.brandBlue, transparent: true, opacity: 0.32, depthWrite: false })
    );
    this.footprintMarker.visible = false;
    this.footprintMarker.renderOrder = 5;

    this.buildLights();
    bake(floor.model, (object) => object === floor.ceiling);
    this.scene.add(floor.model, this.player.avatar, this.player.seatedAvatar);
    this.buildBay();
    this.buildColleagueBays();
    this.buildGrids();
    this.buildMarkers();
    this.buildFloorTarget();
    this.scene.add(this.itemLayer, this.gridLayer, this.footprintMarker, this.floorTarget);
    this.applyQuality(options.quality);

    options.canvas.addEventListener('pointermove', this.handlePointerMove);
    options.canvas.addEventListener('pointerdown', this.handlePointerDown);
    options.canvas.addEventListener('pointerup', this.handlePointerUp);
    options.canvas.addEventListener('pointercancel', this.handlePointerUp);
    options.canvas.addEventListener('pointerleave', this.handlePointerLeave);
    options.canvas.addEventListener('webglcontextlost', this.handleContextLost);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibility);
    document.addEventListener('pointerlockchange', this.handleLockChange);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(options.container);
    this.resize();
    this.frameHandle = requestAnimationFrame(this.frame);
  }

  setLayout(placements: OfficePlacement[], items: Map<string, OfficeSceneItem>): void {
    this.placements = placements;
    this.items = items;
    this.itemLayer.clear();
    this.placedGroups.clear();

    for (const placement of placements) {
      const item = items.get(placement.inventoryId);
      const model = item ? buildOfficeItem(item.assetKey, placement.variant) : null;
      if (!item || !model) continue;

      model.userData.inventoryId = placement.inventoryId;
      this.poseItem(model, placement, item);
      this.itemLayer.add(model);
      this.placedGroups.set(placement.inventoryId, model);
    }

    this.refreshSelectionMarker();
    this.refreshShadows();
  }

  /** Puts each given colleague in their bay with the layout they saved; bays left out stay unoccupied. */
  setSeats(occupants: OfficeSeatOccupant[]): void {
    this.bayOccupants.forEach((layer, seat) => {
      const occupant = occupants.find((candidate) => candidate.seat === seat);
      const furniture = this.bayFurniture(bayStyleFor(occupant?.rankKey ?? 'ROOKIE'));
      clearBaked(layer);
      layer.add(...furniture.fixed, ...furniture.usable.map(([, model]) => model));
      if (occupant) {
        layer.add(at(seatedPerson(colleagueLook(occupant.lookSeed)), ...SEAT_POSE));
        for (const placement of occupant.placements) {
          const item = occupant.items.get(placement.inventoryId);
          const model = item ? buildOfficeItem(item.assetKey, placement.variant) : null;
          if (!item || !model) continue;

          this.poseItem(model, placement, item);
          layer.add(model);
        }
      }

      layer.traverse((part) => {
        part.castShadow = false;
      });
      bake(layer);
    });

    this.invalidate();
  }

  /** Stands the person in front of a colleague's bay. */
  teleportToBay(seat: number): void {
    const bay = OFFICE_BAYS[seat];
    if (!bay) return;

    this.pendingUse = null;
    this.hideFloorTarget();
    this.player.teleport(bayVisitSpot(bay));
    this.invalidate();
  }

  setEditMode(isEditing: boolean): void {
    this.isEditing = isEditing;
    this.gridLayer.visible = isEditing;
    this.ceiling.visible = !isEditing;
    this.controls.enabled = isEditing;
    this.player.releaseAll();
    this.player.setHidden(isEditing);
    if (isEditing) this.unlock();
    this.pendingUse = null;
    this.hideFloorTarget();
    this.setHover(null, false);
    if (!isEditing) this.select(null);
    this.refreshShadows();
  }

  select(inventoryId: string | null): void {
    this.selectedInventoryId = inventoryId;
    this.refreshSelectionMarker();
    this.invalidate();
  }

  setViewpoint(viewpoint: OfficeViewpoint): void {
    this.player.setViewpoint(viewpoint);
    this.refreshShadows();
  }

  teleport(spot: OfficeSpotKey): void {
    this.pendingUse = null;
    this.hideFloorTarget();
    if (spot === 'myDesk') this.player.sit(MY_SEAT);
    else this.player.teleport(OFFICE_SPOTS[spot]);
    this.refreshShadows();
  }

  /** Lets the view follow the mouse without a button held; dragging still works either way. */
  setMouseLook(isMouseLook: boolean): void {
    this.isMouseLook = isMouseLook;
    this.stopFollowingPointer();
    if (!isMouseLook) this.unlock();
  }

  /**
   * Looking for a browser that cannot hold the pointer: the view follows the visible pointer, and keeps turning
   * while the pointer rests near an edge of the scene, so the person never runs out of room to turn.
   */
  private followPointer(event: PointerEvent): void {
    if (this.softLast) this.player.look(event.clientX - this.softLast.x, event.clientY - this.softLast.y);
    this.softLast = { x: event.clientX, y: event.clientY };
    const push = (value: number) =>
      Math.abs(value) > EDGE_ZONE ? (Math.sign(value) * (Math.abs(value) - EDGE_ZONE)) / (1 - EDGE_ZONE) : 0;
    this.edgePush.x = push(this.pointer.x);
    this.edgePush.y = push(-this.pointer.y);
  }

  private stopFollowingPointer(): void {
    this.softLast = null;
    this.edgePush.x = 0;
    this.edgePush.y = 0;
  }

  private get isLocked(): boolean {
    return document.pointerLockElement === this.options.canvas;
  }

  private lock(): void {
    const canvas = this.options.canvas as HTMLCanvasElement & {
      requestPointerLock(options?: { unadjustedMovement: boolean }): Promise<void> | void;
    };
    void Promise.resolve(canvas.requestPointerLock({ unadjustedMovement: true }))
      .catch(() => canvas.requestPointerLock())
      .catch(() => undefined);
  }

  private unlock(): void {
    if (this.isLocked) document.exitPointerLock();
  }

  private readonly handleLockChange = (): void => {
    const isLocked = this.isLocked;
    this.player.isFreeLook = isLocked;
    this.lockSettle = LOCK_SETTLE_EVENTS;
    this.lockAnchor = null;
    if (!isLocked) {
      this.setAimedSeat(null);
      if (!this.isFloorTargetPinned) this.hideFloorTarget();
    }

    this.options.callbacks.onLockChange(isLocked);
    this.invalidate();
  };

  private setAimedSeat(seat: number | null): void {
    if (seat === this.aimedSeat) return;

    this.aimedSeat = seat;
    this.options.callbacks.onSeatAim(seat);
  }

  /**
   * Turns the view by a captured mouse movement. Browsers sometimes report one huge movement right after the capture
   * or when the hidden pointer reaches a screen edge and is re-centred, as a jump against the direction of travel;
   * those would spin the view, so they are dropped. A truly captured pointer reports a fixed position; if the
   * position drifts, the browser is not holding the pointer, and the capture is given up before it can run away.
   */
  private lookWithLockedMouse(event: PointerEvent): void {
    this.lockAnchor ??= { x: event.clientX, y: event.clientY };
    const drift = Math.max(Math.abs(event.clientX - this.lockAnchor.x), Math.abs(event.clientY - this.lockAnchor.y));
    if (drift > LOCK_DRIFT_PX) {
      this.isSoftLook = true;
      this.unlock();
      this.options.callbacks.onLockUnsupported();

      return;
    }

    const deltaX = event.movementX;
    const deltaY = event.movementY;
    if (this.lockSettle > 0) {
      this.lockSettle -= 1;

      return;
    }

    const previous = this.lastLockedMove;
    const isReversal = (delta: number, before: number) =>
      Math.abs(delta) > MOUSE_REVERSAL_PX &&
      Math.sign(delta) === -Math.sign(before) &&
      Math.abs(delta) > Math.abs(before) * 3;
    const isSpike = Math.abs(deltaX) > MOUSE_SPIKE_PX || Math.abs(deltaY) > MOUSE_SPIKE_PX;
    if (isSpike || isReversal(deltaX, previous.x) || isReversal(deltaY, previous.y)) return;

    this.lastLockedMove = { x: deltaX, y: deltaY };

    this.player.look(deltaX, deltaY);
    this.aimAtCentre();
  }

  /** Acts on whatever the centre of the view points at: a usable object, a colleague's bay, or a spot to walk to. */
  private useCentre(): void {
    this.aimAtCentre();
    if (this.hoveredHotspot) {
      this.useHotspot(this.hoveredHotspot);

      return;
    }

    if (this.aimedSeat !== null) {
      this.options.callbacks.onSeatUse(this.aimedSeat);

      return;
    }

    const point = this.floorPointUnderPointer();
    if (!point) return;

    this.pendingUse = null;
    this.player.walkTo(point.x, point.z);
    this.showFloorTarget(point, true);
  }

  /** Walks the person up to a bay object and uses it once they stand in front of it. */
  useHotspot(key: OfficeHotspotKey): void {
    const pose = this.approachPose(key);
    const distance = Math.hypot(pose.x - this.player.position.x, pose.z - this.player.position.z);
    this.hideFloorTarget();
    if (this.options.isMotionReduced) this.player.teleport(pose);
    else this.player.glideTo(pose, Math.min(0.4 + distance * 0.1, 1));
    this.pendingUse = key;
    this.invalidate();
  }

  setTouchMove(strafe: number, forward: number): void {
    this.player.setTouchMove(strafe, forward);
  }

  /** Stops reacting to movement keys while a dialog or panel has the person's attention. */
  setPaused(isPaused: boolean): void {
    this.isPaused = isPaused;
    if (!isPaused) return;

    this.player.releaseAll();
    this.unlock();
  }

  setQuality(quality: OfficeQuality, isMotionReduced: boolean): void {
    this.isIdleAnimated = !isMotionReduced && quality !== 'low';
    this.slowFrames = 0;
    this.applyQuality(quality);
    this.resize();
  }

  dispose(): void {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameHandle);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    const canvas = this.options.canvas;
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('pointercancel', this.handlePointerUp);
    canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    document.removeEventListener('pointerlockchange', this.handleLockChange);
    this.unlock();
    this.gridLayer.traverse((part) => {
      if (part instanceof LineSegments) {
        part.geometry.dispose();
        (part.material as LineBasicMaterial).dispose();
      }
    });
    this.footprintMarker.geometry.dispose();
    (this.footprintMarker.material as MeshBasicMaterial).dispose();
    this.floorTarget.traverse((part) => {
      if (part instanceof Mesh) {
        part.geometry.dispose();
        (part.material as MeshBasicMaterial).dispose();
      }
    });
    this.sun.shadow.map?.dispose();
    this.environment?.dispose();
    this.post?.dispose();
    disposeKit();
    this.renderer.dispose();
  }

  private get camera(): Camera {
    return this.isEditing ? this.editCamera : this.walkCamera;
  }

  private buildLights(): void {
    this.scene.add(this.ambient);

    this.sun.position.set(...OFFICE_SUN.from);
    this.sun.target.position.set(...OFFICE_SUN.to);
    this.sun.shadow.camera.left = -13;
    this.sun.shadow.camera.right = 13;
    this.sun.shadow.camera.top = 13;
    this.sun.shadow.camera.bottom = -13;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 60;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 5;
    this.scene.add(this.sun, this.sun.target);

    const fill = new DirectionalLight('#e4ecff', 0.35);
    fill.position.set(14, 6, 12);
    const bounce = new DirectionalLight('#ffe9cf', 0.4);
    bounce.position.set(4, 3, -12);
    this.scene.add(fill, bounce);
  }

  /** The furniture every bay starts with, in the bay's own coordinates: fixed pieces and the usable objects. */
  private bayFurniture(style: BayStyle): { fixed: Object3D[]; usable: [OfficeHotspotKey, Group][] } {
    const template = this.options.template;
    const deskSlot = (slot: string) => reservedSlotCentre(template, 'desk', slot);
    const floorSlot = (slot: string) => reservedSlotCentre(template, 'floor', slot);
    const wallSlot = (slot: string) => reservedSlotCentre(template, 'wall', slot);
    const monitorSpot = deskSlot('monitor');
    const workSpot = deskSlot('workArea');
    const headsetSpot = deskSlot('headset');
    const coffeeSpot = deskSlot('coffee');
    const calendarSpot = deskSlot('calendar');
    const plantSpot = deskSlot('plant');
    const shelfSpot = floorSlot('bookshelf');
    const drawerSpot = floorSlot('drawer');
    const buddySpot = floorSlot('buddy');
    const pinboardSpot = wallSlot('pinboard');
    const trophySpot = wallSlot('trophyShelf');

    return {
      fixed: [
        bayBackdrop(style),
        desk(style),
        at(workArea(), [workSpot.x, workSpot.y, workSpot.z]),
        at(coffeeCup(), [coffeeSpot.x, coffeeSpot.y, coffeeSpot.z]),
        at(deskCalendar(), [calendarSpot.x, calendarSpot.y, calendarSpot.z], [0, 0.35, 0]),
        at(streakPlant(), [plantSpot.x, plantSpot.y, plantSpot.z]),
        at(chairMat(style), [SEAT_POSE[0][0], 0, SEAT_POSE[0][2] + 0.08]),
        at(chair(style), ...SEAT_POSE)
      ],
      usable: [
        ['monitor', at(monitor(style.monitorScale), [monitorSpot.x, monitorSpot.y, monitorSpot.z + 0.02])],
        ['headset', at(headset(), [headsetSpot.x, headsetSpot.y, headsetSpot.z], [0, -0.5, 0])],
        ['pinboard', at(pinboard(), [pinboardSpot.x, pinboardSpot.y, WALL.surfaceZ])],
        ['trophyShelf', at(trophyShelf(), [trophySpot.x, trophySpot.y - 0.3, WALL.surfaceZ])],
        ['bookshelf', at(bookshelf(), [shelfSpot.x, 0, ROOM.minZ + 0.18])],
        ['drawer', at(drawerCabinet(), [drawerSpot.x + 0.02, 0, drawerSpot.z - 0.04])],
        ['buddy', at(buddy(), [buddySpot.x, 0, buddySpot.z], [0, -0.55, 0])]
      ]
    };
  }

  private buildBay(): void {
    const furniture = this.bayFurniture(bayStyleFor(this.options.rankKey));
    this.scene.add(...furniture.fixed);
    for (const [key, model] of furniture.usable) this.addHotspot(key, model);
    this.buddyBody = this.hotspots.get('buddy')?.getObjectByName('buddy-body') ?? null;
  }

  /** One bay per colleague seat; `setSeats` furnishes each for the rank of whoever works there. */
  private buildColleagueBays(): void {
    for (const bay of OFFICE_BAYS) {
      const occupants = new Group();
      const shell = at(new Group(), [bay.x, 0, bay.z], [0, bay.facing, 0]);
      shell.add(bayPartition());
      shell.traverse((part) => {
        part.castShadow = false;
      });
      this.scene.add(shell);
      bake(shell);
      shell.add(occupants);
      this.bayOccupants.push(occupants);
    }
  }

  private addHotspot(key: OfficeHotspotKey, model: Group): void {
    model.userData.hotspot = key;
    this.hotspots.set(key, model);
    this.scene.add(model);
  }

  private buildGrids(): void {
    const zones = this.options.template.zones;
    const deskGrid = gridLines(zones.desk.columns, zones.desk.rows, zones.desk.cellSize);
    deskGrid.rotation.x = Math.PI / 2;
    deskGrid.position.set(DESK.minX, DESK.topY + 0.004, DESK.minZ);
    const floorGrid = gridLines(zones.floor.columns, zones.floor.rows, zones.floor.cellSize);
    floorGrid.rotation.x = Math.PI / 2;
    floorGrid.position.set(ROOM.minX, 0.02, ROOM.minZ);
    const wallGrid = gridLines(zones.wall.columns, zones.wall.rows, zones.wall.cellSize);
    wallGrid.position.set(WALL.minX, WALL.topY - zones.wall.rows * zones.wall.cellSize, WALL.surfaceZ + 0.05);

    this.gridLayer.add(deskGrid, floorGrid, wallGrid);
    this.gridLayer.visible = false;
  }

  private buildMarkers(): void {
    const box = new Box3();
    for (const [key, model] of this.hotspots) {
      box.setFromObject(model);
      const centre = box.getCenter(new Vector3());
      this.hotspotCentres.set(key, centre);
      this.markerAnchors.set(key, new Vector3(centre.x, box.max.y + 0.1, centre.z));
    }

    for (const key of OFFICE_SPOT_KEYS) {
      this.markerAnchors.set(`place:${key}`, new Vector3(...OFFICE_AREAS[key].sign));
    }

    OFFICE_BAYS.forEach((bay, index) => {
      const sign = bayPoint(bay, BAY_SIGN[0], BAY_SIGN[2]);
      this.markerAnchors.set(`seat:${index}`, new Vector3(sign.x, BAY_SIGN[1], sign.z));
    });

    this.view.markers = [...this.markerAnchors.keys()].map((id) => ({
      id,
      x: 0,
      y: 0,
      distance: 0,
      isOnScreen: false
    }));
  }

  private buildFloorTarget(): void {
    const paint = (opacity: number) =>
      new MeshBasicMaterial({
        color: PALETTE.brandBlue,
        transparent: true,
        opacity,
        depthWrite: false,
        toneMapped: false
      });
    this.floorTarget.add(
      new Mesh(new RingGeometry(0.24, 0.3, 48), paint(0.9)),
      new Mesh(new CircleGeometry(0.24, 48), paint(0.16)),
      new Mesh(new CircleGeometry(0.05, 24), paint(0.9))
    );
    this.floorTarget.rotation.x = -Math.PI / 2;
    this.floorTarget.position.y = 0.03;
    this.floorTarget.renderOrder = 6;
    this.floorTarget.visible = false;
  }

  private showFloorTarget(point: { x: number; z: number }, isPinned: boolean): void {
    this.floorTarget.position.set(point.x, 0.03, point.z);
    this.floorTarget.scale.setScalar(isPinned ? 1 : 0.8);
    this.floorTarget.visible = true;
    this.isFloorTargetPinned = isPinned;
    this.invalidate();
  }

  private hideFloorTarget(): void {
    if (!this.floorTarget.visible) return;

    this.floorTarget.visible = false;
    this.isFloorTargetPinned = false;
    this.invalidate();
  }

  private approachPose(key: OfficeHotspotKey): OfficePose {
    const centre = this.hotspotCentres.get(key)!;
    const x = Math.min(Math.max(centre.x, APPROACH_MIN_X), APPROACH_MAX_X);
    const reach = Math.hypot(centre.x - x, centre.z - APPROACH_Z);

    return {
      x,
      z: APPROACH_Z,
      heading: headingToward(x, APPROACH_Z, centre.x, centre.z),
      pitch: Math.atan2(centre.y - EYE_HEIGHT, reach)
    };
  }

  private easeHotspots(deltaSeconds: number): void {
    const blend = this.options.isMotionReduced ? 1 : Math.min(deltaSeconds * 12, 1);
    for (const [key, model] of this.hotspots) {
      const target = key === this.hoveredHotspot ? HOVER_SCALE : 1;
      const scale = model.scale.x;
      if (Math.abs(scale - target) < 0.001) continue;

      model.scale.setScalar(scale + (target - scale) * blend);
      this.needsRender = true;
    }
  }

  private emitView(): void {
    const { clientWidth, clientHeight } = this.options.container;
    const position = this.player.position;
    for (const marker of this.view.markers) {
      const anchor = this.markerAnchors.get(marker.id)!;
      const isAhead = this.scratch.copy(anchor).applyMatrix4(this.walkCamera.matrixWorldInverse).z < -0.1;
      this.scratch.copy(anchor).project(this.walkCamera);
      marker.isOnScreen = isAhead && Math.abs(this.scratch.x) < 1 && Math.abs(this.scratch.y) < 1;
      marker.x = ((this.scratch.x + 1) / 2) * clientWidth;
      marker.y = ((1 - this.scratch.y) / 2) * clientHeight;
      marker.distance = Math.hypot(anchor.x - position.x, anchor.z - position.z);
    }

    let aimed: number | null = null;
    let nearest = SEAT_AIM_X_PX;
    for (const marker of this.isLocked ? this.view.markers : []) {
      const offsetX = Math.abs(marker.x - clientWidth / 2);
      const isAimed =
        marker.id.startsWith('seat:') &&
        marker.isOnScreen &&
        marker.distance <= SEAT_AIM_RANGE &&
        offsetX < nearest &&
        Math.abs(marker.y - clientHeight / 2) < SEAT_AIM_Y_PX;
      if (!isAimed) continue;

      nearest = offsetX;
      aimed = Number(marker.id.slice('seat:'.length));
    }

    this.setAimedSeat(aimed);
    this.view.player.x = position.x;
    this.view.player.z = position.z;
    this.view.player.heading = this.player.heading;
    this.options.callbacks.onView(this.view);

    const area = officeAreaAt(position.x, position.z);
    if (area === this.area) return;

    this.area = area;
    this.options.callbacks.onAreaChange(area);
  }

  private applyQuality(quality: OfficeQuality): void {
    const shadowSize = QUALITY_SHADOW_SIZE[quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALITY_PIXEL_RATIO[quality]));
    this.renderer.shadowMap.enabled = shadowSize > 0;
    this.sun.castShadow = shadowSize > 0;
    if (shadowSize > 0 && this.sun.shadow.mapSize.x !== shadowSize) {
      this.sun.shadow.mapSize.set(shadowSize, shadowSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }

    if (quality !== 'low' && !this.environment) {
      const generator = new PMREMGenerator(this.renderer);
      this.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
      generator.dispose();
    }

    this.scene.environment = quality === 'low' ? null : this.environment;
    this.scene.environmentIntensity = 0.5;
    this.isLowQuality = quality === 'low';
    this.ambient.intensity = this.isLowQuality ? 1.5 : 0.62;
    this.sun.intensity = this.isLowQuality ? 1.6 : 2.9;
    if (this.isLowQuality) {
      this.post?.dispose();
      this.post = null;
    } else {
      this.post ??= new OfficePost(this.renderer, this.scene, this.walkCamera);
    }

    this.renderer.shadowMap.needsUpdate = true;
    this.invalidate();
  }

  private resize(): void {
    const { clientWidth, clientHeight } = this.options.container;
    if (!clientWidth || !clientHeight) return;

    const aspect = clientWidth / clientHeight;
    const viewHeight = Math.max(EDIT_VIEW_HEIGHT, EDIT_VIEW_WIDTH / aspect);
    this.editCamera.top = viewHeight / 2;
    this.editCamera.bottom = -viewHeight / 2;
    this.editCamera.left = (-viewHeight * aspect) / 2;
    this.editCamera.right = (viewHeight * aspect) / 2;
    this.editCamera.updateProjectionMatrix();
    this.walkCamera.aspect = aspect;
    this.walkCamera.fov = aspect < 1 ? 78 : 64;
    this.walkCamera.updateProjectionMatrix();
    this.renderer.setSize(clientWidth, clientHeight, false);
    this.post?.setSize(clientWidth, clientHeight, this.renderer.getPixelRatio());
    this.invalidate();
  }

  private poseItem(model: Group, placement: OfficePlacement, item: OfficeSceneItem): void {
    const centre = zoneRectCentre(this.options.template, placement.zone, placementRect(placement, item));
    model.position.set(centre.x, centre.y, centre.z);
    model.rotation.y = placement.zone === 'wall' ? 0 : (-placement.rotation * Math.PI) / 180;
  }

  private refreshSelectionMarker(cell?: { x: number; y: number }, isValid = true): void {
    const placement = this.placements.find((candidate) => candidate.inventoryId === this.selectedInventoryId);
    const item = placement ? this.items.get(placement.inventoryId) : null;
    if (!placement || !item || !this.isEditing) {
      this.footprintMarker.visible = false;

      return;
    }

    const rect = placementRect({ ...placement, ...(cell ?? {}) }, item);
    const cellSize = this.options.template.zones[placement.zone].cellSize;
    const centre = zoneRectCentre(this.options.template, placement.zone, rect);
    this.footprintMarker.visible = true;
    this.footprintMarker.scale.set(rect.width * cellSize, rect.depth * cellSize, 1);
    (this.footprintMarker.material as MeshBasicMaterial).color.set(isValid ? PALETTE.brandBlue : PALETTE.brandPink);

    if (placement.zone === 'wall') {
      this.footprintMarker.rotation.set(0, 0, 0);
      this.footprintMarker.position.set(centre.x, centre.y, centre.z + 0.006);

      return;
    }

    this.footprintMarker.rotation.set(-Math.PI / 2, 0, 0);
    this.footprintMarker.position.set(centre.x, centre.y + 0.022, centre.z);
  }

  private readonly invalidate = (): void => {
    this.needsRender = true;
  };

  /** Redraws the sun's shadow map once. The office is static, so it is not redrawn while the person only walks. */
  private refreshShadows(): void {
    this.renderer.shadowMap.needsUpdate = true;
    this.invalidate();
  }

  private readonly frame = (now: number): void => {
    if (this.isDisposed) return;

    this.frameHandle = requestAnimationFrame(this.frame);
    this.watchFrameRate(now - (this.lastFrameAt || now));
    const deltaMs = Math.min(now - (this.lastFrameAt || now), 64);
    this.lastFrameAt = now;

    if (!this.isEditing) this.advanceWalk(deltaMs / 1000);

    const isIdleFrameDue = this.isIdleAnimated && !document.hidden && now - this.lastIdleFrameAt >= IDLE_FRAME_MS;
    if (isIdleFrameDue && this.buddyBody) {
      this.lastIdleFrameAt = now;
      this.buddyBody.position.y = 0.045 + Math.sin(now / 620) * 0.03;
      this.needsRender = true;
    }

    if (!this.needsRender) return;

    this.needsRender = false;
    if (this.post && !this.isEditing) this.post.render();
    else this.renderer.render(this.scene, this.camera);
    this.didDrawLastFrame = true;
    if (!this.isEditing) this.emitView();
  };

  /** Reports a run of slow frames once, so the page can step the quality down. */
  private watchFrameRate(sinceLastFrameMs: number): void {
    if (this.isLowQuality || !this.didDrawLastFrame) return;

    this.didDrawLastFrame = false;
    this.slowFrames = sinceLastFrameMs > SLOW_FRAME_MS ? this.slowFrames + 1 : 0;
    if (this.slowFrames < SLOW_FRAMES_BEFORE_FALLBACK) return;

    this.slowFrames = 0;
    this.options.callbacks.onSlowFrames();
  }

  private advanceWalk(deltaSeconds: number): void {
    if ((this.edgePush.x || this.edgePush.y) && !this.isPaused) {
      const step = EDGE_LOOK_PX_PER_SECOND * deltaSeconds;
      this.player.look(this.edgePush.x * step, this.edgePush.y * step);
    }

    if (this.player.update(deltaSeconds)) {
      this.needsRender = true;
      if (this.player.viewpoint === 'third') this.renderer.shadowMap.needsUpdate = true;
      if (this.player.isMoving && !this.pendingUse) this.aimAtCentre();
    }

    this.easeHotspots(deltaSeconds);
    if (this.isFloorTargetPinned && !this.player.destination) this.hideFloorTarget();
    if (!this.pendingUse || this.player.isMoving) return;

    const key = this.pendingUse;
    this.pendingUse = null;
    this.options.callbacks.onHotspotActivate(key);
  }

  private floorPointUnderPointer(): Vector3 | null {
    this.raycaster.setFromCamera(this.pointer, this.walkCamera);
    const point = this.raycaster.ray.intersectPlane(this.floorPlane, new Vector3());
    if (!point) return null;

    const position = this.player.position;
    const isInRange = Math.hypot(point.x - position.x, point.z - position.z) <= WALK_CLICK_RANGE;

    return isInRange && this.player.canStand(point.x, point.z) ? point : null;
  }

  private setPointer(event: PointerEvent): void {
    const bounds = this.options.canvas.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1
    );
  }

  private pick(targets: Object3D[]): Object3D | null {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const [hit] = this.raycaster.intersectObjects(targets, true);

    return hit?.object ?? null;
  }

  private hotspotUnderPointer(): OfficeHotspotKey | null {
    return findTagged<OfficeHotspotKey>(this.pick([...this.hotspots.values()]), 'hotspot');
  }

  private isInReach(key: OfficeHotspotKey): boolean {
    const model = this.hotspots.get(key)!;

    return (
      Math.hypot(model.position.x - this.player.position.x, model.position.z - this.player.position.z) <=
      INTERACTION_REACH
    );
  }

  private aimAtCentre(): void {
    this.pointer.set(0, 0);
    const key = this.hotspotUnderPointer();
    this.setHover(key, key ? this.isInReach(key) : false);
    if (!this.isLocked || this.isFloorTargetPinned) return;

    const point = key || this.aimedSeat !== null ? null : this.floorPointUnderPointer();
    if (point) this.showFloorTarget(point, false);
    else this.hideFloorTarget();
  }

  private setHover(key: OfficeHotspotKey | null, isInReach: boolean): void {
    if (key === this.hoveredHotspot && isInReach === this.isHoverInReach) return;

    this.hoveredHotspot = key;
    this.isHoverInReach = isInReach;
    this.options.canvas.style.cursor = key ? 'pointer' : '';
    this.options.callbacks.onHotspotHover(key, isInReach);
  }

  private zonePoint(zone: OfficeZoneKey): Vector3 | null {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const plane =
      zone === 'wall'
        ? new Plane(new Vector3(0, 0, 1), -WALL.surfaceZ)
        : new Plane(new Vector3(0, 1, 0), zone === 'desk' ? -DESK.topY : 0);

    return this.raycaster.ray.intersectPlane(plane, new Vector3());
  }

  private readonly handlePointerMove = (event: PointerEvent): void => {
    this.setPointer(event);
    if (this.drag) {
      this.dragTo();

      return;
    }

    if (this.isEditing) {
      const inventoryId = findTagged<string>(this.pick([this.itemLayer]), 'inventoryId');
      this.options.canvas.style.cursor = inventoryId ? 'grab' : '';

      return;
    }

    if (this.isLocked) {
      this.lookWithLockedMouse(event);

      return;
    }

    if (this.look) {
      const deltaX = event.clientX - this.look.x;
      const deltaY = event.clientY - this.look.y;
      this.look = {
        x: event.clientX,
        y: event.clientY,
        travelled: this.look.travelled + Math.abs(deltaX) + Math.abs(deltaY)
      };
      this.player.look(deltaX, deltaY);

      return;
    }

    const isFollowing = this.isSoftLook && this.isMouseLook && event.pointerType === 'mouse' && !this.isPaused;
    if (isFollowing) this.followPointer(event);

    const key = this.hotspotUnderPointer();
    this.setHover(key, key ? this.isInReach(key) : false);
    if (this.isFloorTargetPinned || event.pointerType !== 'mouse') return;

    const point = key ? null : this.floorPointUnderPointer();
    if (point) this.showFloorTarget(point, false);
    else this.hideFloorTarget();
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    this.setPointer(event);
    if (!this.isEditing && this.isLocked) {
      this.useCentre();

      return;
    }

    if (!this.isEditing && this.isMouseLook && !this.isSoftLook && event.pointerType === 'mouse') {
      this.lock();

      return;
    }

    if (!this.isEditing) {
      this.look = { x: event.clientX, y: event.clientY, travelled: 0 };
      this.options.canvas.setPointerCapture(event.pointerId);

      return;
    }

    const inventoryId = findTagged<string>(this.pick([this.itemLayer]), 'inventoryId');
    const placement = this.placements.find((candidate) => candidate.inventoryId === inventoryId);
    const model = inventoryId ? this.placedGroups.get(inventoryId) : null;
    if (!inventoryId || !placement || !model) {
      this.options.callbacks.onItemSelect(null);

      return;
    }

    this.controls.enabled = false;
    this.options.canvas.setPointerCapture(event.pointerId);
    this.options.canvas.style.cursor = 'grabbing';
    this.drag = {
      inventoryId,
      zone: placement.zone,
      origin: model.position.clone(),
      cell: { x: placement.x, y: placement.y },
      hasMoved: false
    };
    this.options.callbacks.onItemSelect(inventoryId);
  };

  private dragTo(): void {
    const drag = this.drag!;
    const placement = this.placements.find((candidate) => candidate.inventoryId === drag.inventoryId);
    const item = this.items.get(drag.inventoryId);
    const model = this.placedGroups.get(drag.inventoryId);
    const point = this.zonePoint(drag.zone);
    if (!placement || !item || !model || !point) return;

    const zone = this.options.template.zones[drag.zone];
    const rect = placementRect(placement, item);
    const raw = zonePointToCell(this.options.template, drag.zone, point);
    const cell = {
      x: Math.min(Math.max(Math.round(raw.x - rect.width / 2), 0), zone.columns - rect.width),
      y: Math.min(Math.max(Math.round(raw.y - rect.depth / 2), 0), zone.rows - rect.depth)
    };
    if (cell.x === drag.cell.x && cell.y === drag.cell.y) return;

    drag.cell = cell;
    drag.hasMoved = true;
    this.poseItem(model, { ...placement, ...cell }, item);
    this.renderer.shadowMap.needsUpdate = true;
    this.refreshSelectionMarker(cell, this.options.callbacks.canPlace(drag.inventoryId, cell));
    this.invalidate();
  }

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (this.options.canvas.hasPointerCapture(event.pointerId))
      this.options.canvas.releasePointerCapture(event.pointerId);

    if (this.drag) {
      const drag = this.drag;
      this.drag = null;
      this.controls.enabled = true;
      this.options.canvas.style.cursor = 'grab';
      const canDrop = drag.hasMoved && this.options.callbacks.canPlace(drag.inventoryId, drag.cell);
      if (canDrop) {
        this.options.callbacks.onItemMove(drag.inventoryId, drag.cell);

        return;
      }

      this.placedGroups.get(drag.inventoryId)?.position.copy(drag.origin);
      this.refreshSelectionMarker();
      this.invalidate();

      return;
    }

    const look = this.look;
    this.look = null;
    if (!look || look.travelled > CLICK_SLOP_PX || this.isEditing) return;

    this.setPointer(event);
    const key = this.hotspotUnderPointer();
    if (key) {
      this.useHotspot(key);

      return;
    }

    const point = this.floorPointUnderPointer();
    if (!point) return;

    this.pendingUse = null;
    this.player.walkTo(point.x, point.z);
    this.showFloorTarget(point, true);
  };

  private readonly handlePointerLeave = (): void => {
    this.stopFollowingPointer();
    if (this.drag || this.look || this.isLocked) return;

    this.setHover(null, false);
    if (!this.isFloorTargetPinned) this.hideFloorTarget();
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const hasModifier = event.ctrlKey || event.metaKey || event.altKey;
    if (this.isEditing || this.isPaused || hasModifier || isTypingTarget(event.target)) return;

    const isOnControl = event.target instanceof HTMLElement && ['BUTTON', 'A'].includes(event.target.tagName);
    if (event.code === 'KeyE' || (event.code === 'Enter' && !isOnControl)) {
      this.aimAtCentre();
      if (this.hoveredHotspot && this.isHoverInReach) this.useHotspot(this.hoveredHotspot);

      return;
    }

    if (isOnControl && event.code.startsWith('Arrow')) return;
    if (this.player.press(event.code)) event.preventDefault();
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.player.release(event.code);
  };

  private readonly handleBlur = (): void => {
    this.player.releaseAll();
  };

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.options.callbacks.onContextLost();
  };

  private readonly handleVisibility = (): void => {
    if (document.hidden) this.player.releaseAll();
    else this.invalidate();
  };
}

/** Whether this browser can create the WebGL context the office needs. */
export function isOfficeSceneSupported(): boolean {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}
